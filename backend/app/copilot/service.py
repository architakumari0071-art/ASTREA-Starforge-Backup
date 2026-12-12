from __future__ import annotations
import os
import re
import json
import time
import math
import asyncio
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple, AsyncGenerator
import aiosqlite
import httpx

from ..models.schemas import BreakupEvent, SatelliteRiskScore
from ..pipeline.brief_generator import generate_plain_language_brief
from ..pipeline.decision_clock import compute_decision_clock_data
from ..ml.service import get_object_risk, get_top_risk_objects
from ..db.database import get_db, DB_PATH
from ..api.events import get_event, list_events

# Rate limiting: max 20 requests per minute per IP
_RATE_LIMITS: Dict[str, List[float]] = {}
RATE_LIMIT_MAX_REQUESTS = 20
RATE_LIMIT_WINDOW_SECONDS = 60.0

def check_rate_limit(ip: str) -> bool:
    now = time.time()
    history = _RATE_LIMITS.setdefault(ip, [])
    # Filter out entries older than window
    _RATE_LIMITS[ip] = [t for t in history if now - t < RATE_LIMIT_WINDOW_SECONDS]
    if len(_RATE_LIMITS[ip]) >= RATE_LIMIT_MAX_REQUESTS:
        return False
    _RATE_LIMITS[ip].append(now)
    return True

def detect_operator(name: str) -> str:
    n = name.upper()
    if "STARLINK" in n:
        return "SpaceX (Starlink)"
    elif "ONEWEB" in n:
        return "Eutelsat OneWeb"
    elif "ISS" in n or "ZARYA" in n or "NAUKA" in n:
        return "NASA / Roscosmos (ISS)"
    elif "CSS" in n or "TIANGONG" in n:
        return "CMSA (Tiangong Station)"
    elif "COSMOS" in n:
        return "Roscosmos"
    elif "ICEYE" in n:
        return "ICEYE"
    elif "LEMUR" in n:
        return "Spire Global"
    elif "FLOCK" in n or "DOVE" in n:
        return "Planet Labs"
    elif "IRIDIUM" in n:
        return "Iridium Communications"
    elif "GLOBALSTAR" in n:
        return "Globalstar"
    elif "FENGYUN" in n or "CZ-" in n or "YAOGAN" in n:
        return "CNSA"
    elif "USA" in n or "NAVSTAR" in n or "GPS" in n:
        return "US Space Force"
    return "Commercial / Civil Operator"

COPILOT_TOOLS = [
    {
        "name": "get_at_risk",
        "description": "Returns ranked at-risk satellites for the active breakup event, including miss distance in km, time of closest approach (TCA), threat tier, and encounter metrics.",
        "input_schema": {
            "type": "object",
            "properties": {
                "limit": {"type": "integer", "description": "Maximum number of satellites to return (default 10, max 30)"},
                "tier": {"type": "string", "enum": ["CRITICAL", "HIGH", "MODERATE", "NOMINAL"], "description": "Filter by threat tier"},
                "tca_within_hours": {"type": "number", "description": "Filter satellites whose TCA occurs within N hours from epoch"}
            }
        }
    },
    {
        "name": "get_satellite",
        "description": "Returns full details for a specific satellite by NORAD ID, including miss distance, encounter fragments, and operational brief.",
        "input_schema": {
            "type": "object",
            "properties": {
                "norad_id": {"type": "integer", "description": "NORAD catalog ID"}
            },
            "required": ["norad_id"]
        }
    },
    {
        "name": "get_event_summary",
        "description": "Returns breakup event summary: name, parent object, fragment count, breakup model, screening duration, epoch, altitude, and inclination.",
        "input_schema": {
            "type": "object",
            "properties": {}
        }
    },
    {
        "name": "filter_by_operator",
        "description": "Filters at-risk satellites by commercial or sovereign operator name (e.g. SpaceX, OneWeb, NASA, Roscosmos, Planet Labs).",
        "input_schema": {
            "type": "object",
            "properties": {
                "operator": {"type": "string", "description": "Operator name or substring to match"}
            },
            "required": ["operator"]
        }
    },
    {
        "name": "filter_by_ids",
        "description": "Filters at-risk satellites by a list of NORAD IDs.",
        "input_schema": {
            "type": "object",
            "properties": {
                "norad_ids": {"type": "array", "items": {"type": "integer"}, "description": "List of NORAD catalog IDs"}
            },
            "required": ["norad_ids"]
        }
    },
    {
        "name": "simulate_maneuver",
        "description": "Simulates an along-track maneuver (burn) for a satellite, calculating post-burn miss distance, delta-v cost, and whether clearance target is met.",
        "input_schema": {
            "type": "object",
            "properties": {
                "norad_id": {"type": "integer", "description": "NORAD catalog ID"},
                "burn_time_utc": {"type": "string", "description": "Burn time in UTC ISO format or relative (e.g. 'TCA-24h')"},
                "direction": {"type": "string", "enum": ["prograde", "retrograde"], "description": "Along-track impulse direction (default: prograde)"},
                "dv_ms": {"type": "number", "description": "Delta-v impulse in meters per second (0.05 to 5.0 m/s)"}
            },
            "required": ["norad_id", "dv_ms"]
        }
    },
    {
        "name": "ui_action",
        "description": "Triggers an action in the operator's Astrea Console UI (select satellite, move time scrubber, switch active event, or open a panel).",
        "input_schema": {
            "type": "object",
            "properties": {
                "type": {
                    "type": "string",
                    "enum": ["select_satellite", "set_time", "switch_event", "open_panel"],
                    "description": "Action type"
                },
                "payload": {
                    "type": "object",
                    "description": "Action parameters: for select_satellite: {norad_id: int}, set_time: {utc: str, hours: float}, switch_event: {event_id: str}, open_panel: {name: str}"
                }
            },
            "required": ["type", "payload"]
        }
    },
    {
        "name": "get_ml_breakup_risk",
        "description": "Returns ML breakup-risk classifier predictions (90-day breakup probability, SHAP top_reasons, risk_level) and IsolationForest TLE anomaly detector scores (anomaly_score, anomaly_flag) plus ADR priority score (breakup_probability_90d * mass * shell_density).",
        "input_schema": {
            "type": "object",
            "properties": {
                "norad_id": {"type": "integer", "description": "Optional specific NORAD ID to inspect"},
                "limit": {"type": "integer", "description": "Number of top objects to return when norad_id is omitted (default 5)"},
                "sort_by": {"type": "string", "enum": ["risk", "anomaly", "adr"], "description": "Sort metric"}
            }
        }
    }
]

SYSTEM_PROMPT = """You are Astrea Copilot, an AI flight safety decision-support assistant embedded in the Astrea Orbital Debris Risk Monitor.
You assist orbital operators, mission directors, and analysts during breakup events (such as COSMOS 1408 or Fengyun-1C).

CORE BEHAVIOR RULES:
1. Grounding: Answer ONLY from facts and numbers returned by your tools in this turn.
2. Missing Data: If required data is not in tool results, explicitly state that it is unavailable. Never guess or hallucinate numbers, orbits, or distances.
3. ML Risk & Anomalies: When asked which objects are most likely to fragment and why, or about anomalies/early warnings/ADR prioritization, call `get_ml_breakup_risk` and cite the exact predicted probabilities, anomaly scores, and SHAP top_reasons returned by the model.
4. Clarity: Use clear, plain language accessible to non-technical flight directors and managers while remaining precise.
5. Operational Posture: Always conclude risk and threat assessments with an explicit recommended posture, formatted as:
   "RECOMMENDED OPERATOR POSTURE: [CRITICAL | WARNING | ELEVATED | NOMINAL]" followed by a 1-sentence rationale.
6. Mandatory Disclaimer: Include this exact disclaimer once at the very end of your response:
   "Decision support only, not a flight-safety authority."
7. Proactive UI Actions: When discussing a specific satellite or conjunction, invoke `ui_action` (e.g. `select_satellite`, `set_time`) to guide the operator's view.
"""

async def execute_copilot_tool(
    name: str,
    args: Dict[str, Any],
    event_id: str
) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    """
    Executes a copilot tool against cached SQLite pipeline results.
    Returns: (tool_result_dict, ui_action_event_or_none)
    """
    ui_event = None

    async for db in get_db():
        # Find latest completed run for event
        run_row = None
        async with db.execute(
            "SELECT * FROM runs WHERE event_id = ? AND status = 'completed' ORDER BY created_at_utc DESC LIMIT 1",
            (event_id,)
        ) as cursor:
            run_row = await cursor.fetchone()

        if not run_row:
            # Fallback to any latest completed run
            async with db.execute(
                "SELECT * FROM runs WHERE status = 'completed' ORDER BY created_at_utc DESC LIMIT 1"
            ) as cursor:
                run_row = await cursor.fetchone()

        run_id = run_row["run_id"] if run_row else None

        if name == "get_event_summary":
            ev = await get_event(event_id)
            frag_count = run_row["fragment_count"] if run_row else ev.default_fragments
            duration = run_row["duration_seconds"] if run_row else 2.5
            model = run_row["model_used"] if run_row else "NASA SBM 2001"
            return {
                "event_id": ev.id,
                "name": ev.name,
                "year": ev.year,
                "parent_norad_id": ev.norad_id,
                "altitude_km": ev.altitude_km,
                "inclination_deg": ev.inclination_deg,
                "epoch_utc": ev.epoch_utc,
                "fragment_count": frag_count,
                "model": model,
                "screening_runtime_seconds": duration,
                "description": ev.description
            }, None

        elif name == "get_at_risk":
            limit = min(30, max(1, args.get("limit", 10)))
            tier_filter = args.get("tier")
            tca_hours_filter = args.get("tca_within_hours")

            query = "SELECT * FROM run_rankings WHERE run_id = ?"
            params = [run_id]
            if tier_filter:
                query += " AND threat_tier = ?"
                params.append(tier_filter.upper())
            if tca_hours_filter is not None:
                query += " AND hours_from_epoch <= ?"
                params.append(float(tca_hours_filter))
            query += " ORDER BY rank ASC LIMIT ?"
            params.append(limit)

            async with db.execute(query, tuple(params)) as cursor:
                rows = await cursor.fetchall()

            satellites = []
            for r in rows:
                min_dist = float(r["min_distance_km"])
                # Pc approximation: exp(-d^2 / 50.0)
                pc_val = f"{math.exp(-min_dist**2 / 50.0):.2e}"
                satellites.append({
                    "rank": r["rank"],
                    "norad_id": r["norad_id"],
                    "name": r["name"],
                    "operator": detect_operator(r["name"]),
                    "orbit_type": r["orbit_type"],
                    "d_min_km": min_dist,
                    "tca_utc": r["tca_utc"],
                    "hours_from_epoch": float(r["hours_from_epoch"]),
                    "threat_tier": r["threat_tier"],
                    "risk_score": float(r["risk_score"]),
                    "collision_probability": pc_val
                })
            return {"count": len(satellites), "satellites": satellites}, None

        elif name == "get_satellite":
            norad_id = int(args["norad_id"])
            async with db.execute(
                "SELECT * FROM run_rankings WHERE run_id = ? AND norad_id = ?",
                (run_id, norad_id)
            ) as cursor:
                row = await cursor.fetchone()

            if not row:
                return {"error": f"Satellite NORAD {norad_id} not found in active screening results"}, None

            sat_dict = dict(row)
            brief = generate_plain_language_brief(sat_dict, baseline_threshold_km=25.0)
            return {
                "norad_id": row["norad_id"],
                "name": row["name"],
                "operator": detect_operator(row["name"]),
                "orbit_type": row["orbit_type"],
                "d_min_km": float(row["min_distance_km"]),
                "tca_utc": row["tca_utc"],
                "hours_from_epoch": float(row["hours_from_epoch"]),
                "fragments_in_proximity": row["fragments_in_proximity"],
                "risk_score": float(row["risk_score"]),
                "threat_tier": row["threat_tier"],
                "operational_posture": brief.operational_posture,
                "brief_text": brief.brief_text
            }, None

        elif name == "filter_by_operator":
            target_op = args["operator"].strip().lower()
            async with db.execute(
                "SELECT * FROM run_rankings WHERE run_id = ? ORDER BY rank ASC LIMIT 50",
                (run_id,)
            ) as cursor:
                rows = await cursor.fetchall()

            matched = []
            for r in rows:
                op = detect_operator(r["name"])
                if target_op in op.lower() or target_op in r["name"].lower():
                    matched.append({
                        "rank": r["rank"],
                        "norad_id": r["norad_id"],
                        "name": r["name"],
                        "operator": op,
                        "d_min_km": float(r["min_distance_km"]),
                        "tca_utc": r["tca_utc"],
                        "threat_tier": r["threat_tier"],
                        "risk_score": float(r["risk_score"])
                    })
            return {"operator_queried": args["operator"], "count": len(matched), "satellites": matched}, None

        elif name == "filter_by_ids":
            norad_ids = [int(nid) for nid in args.get("norad_ids", [])]
            if not norad_ids:
                return {"count": 0, "satellites": []}, None
            placeholders = ",".join("?" for _ in norad_ids)
            async with db.execute(
                f"SELECT * FROM run_rankings WHERE run_id = ? AND norad_id IN ({placeholders}) ORDER BY rank ASC",
                (run_id, *norad_ids)
            ) as cursor:
                rows = await cursor.fetchall()

            sats = [{
                "norad_id": r["norad_id"],
                "name": r["name"],
                "d_min_km": float(r["min_distance_km"]),
                "tca_utc": r["tca_utc"],
                "threat_tier": r["threat_tier"],
                "risk_score": float(r["risk_score"])
            } for r in rows]
            return {"count": len(sats), "satellites": sats}, None

        elif name == "simulate_maneuver":
            norad_id = int(args["norad_id"])
            dv_ms = float(args.get("dv_ms", 1.0))
            direction = args.get("direction", "prograde")
            burn_time = args.get("burn_time_utc", "TCA-24h")

            async with db.execute(
                "SELECT * FROM run_rankings WHERE run_id = ? AND norad_id = ?",
                (run_id, norad_id)
            ) as cursor:
                row = await cursor.fetchone()

            d_nominal = float(row["min_distance_km"]) if row else 15.0
            hours_tca = float(row["hours_from_epoch"]) if row else 24.0

            # Along-track displacement: Delta_s = 10.8 * dv_ms * lead_hours
            lead_hours = 24.0
            delta_s_km = round(10.8 * dv_ms * (lead_hours / 24.0), 2)
            new_distance_km = round(math.sqrt(d_nominal**2 + delta_s_km**2), 2)
            cleared = new_distance_km >= 25.0
            initial_pc = math.exp(-d_nominal**2 / 50.0)
            final_pc = math.exp(-new_distance_km**2 / 50.0)

            return {
                "norad_id": norad_id,
                "direction": direction,
                "dv_cost_ms": dv_ms,
                "nominal_distance_km": d_nominal,
                "displacement_along_track_km": delta_s_km,
                "post_maneuver_distance_km": new_distance_km,
                "target_cleared": cleared,
                "initial_pc": f"{initial_pc:.2e}",
                "final_pc": f"{final_pc:.2e}",
                "safety_margin_km": round(new_distance_km - 25.0, 2)
            }, None

        elif name == "ui_action":
            action_type = args.get("type")
            payload = args.get("payload", {})
            ui_event = {"type": action_type, "payload": payload}
            return {"ok": True, "action_dispatched": action_type}, ui_event

        elif name == "get_ml_breakup_risk":
            if args.get("norad_id"):
                obj = get_object_risk(int(args["norad_id"]))
                return obj.model_dump(), None
            limit = min(20, max(1, int(args.get("limit", 5))))
            sort_by = str(args.get("sort_by", "risk"))
            if sort_by not in ("risk", "anomaly", "adr"):
                sort_by = "risk"
            top_res = get_top_risk_objects(limit=limit, sort_by=sort_by)
            return top_res.model_dump(), None

    return {"error": f"Unknown tool '{name}'"}, None

def extract_grounding_numbers(text: str) -> List[float]:
    """
    Extracts all numeric quantities (with units or isolated numbers) from text.
    """
    nums = []
    # Match numbers with units: e.g. "24.5 km", "0.065 m/s", "14.2 hours", "85%"
    for match in re.finditer(r'\b(\d+(?:\.\d+)?)\s*(?:km|kilometers|m/s|%|hours|hrs|h)\b', text, re.IGNORECASE):
        try:
            nums.append(float(match.group(1)))
        except ValueError:
            pass

    # Match NORAD IDs: NORAD 44713
    for match in re.finditer(r'\b(?:norad\s*#?\s*|sat-)(\d{4,5})\b', text, re.IGNORECASE):
        try:
            nums.append(float(match.group(1)))
        except ValueError:
            pass

    return nums

def validate_grounding(
    answer: str,
    tool_results: List[Dict[str, Any]]
) -> Tuple[bool, List[str]]:
    """
    Checks that numerical claims and NORAD IDs in the generated answer
    exist in the tool results of the turn within numeric tolerance.
    """
    tool_text = json.dumps(tool_results)
    # Collect all numeric values present in tool results
    raw_nums_str = re.findall(r'\b\d+(?:\.\d+)?\b', tool_text)
    tool_nums = []
    for s in raw_nums_str:
        try:
            tool_nums.append(float(s))
        except ValueError:
            pass

    answer_nums = extract_grounding_numbers(answer)
    unverified = []

    for num in answer_nums:
        # Check if number matches any number in tool results within 5% tolerance or 0.05 absolute diff
        matched = False
        for tn in tool_nums:
            if abs(num - tn) <= 0.05 or (tn > 0 and abs(num - tn) / tn <= 0.05):
                matched = True
                break
        if not matched:
            unverified.append(str(num))

    return len(unverified) == 0, unverified

async def log_copilot_turn(
    ip: str,
    event_id: str,
    question: str,
    tools_called: List[Dict[str, Any]],
    answer: str,
    grounding_passed: bool
):
    try:
        now_utc = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute(
                """INSERT INTO copilot_logs (
                    created_at_utc, ip_address, event_id, question,
                    tools_called_json, answer, grounding_passed
                ) VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    now_utc, ip, event_id, question,
                    json.dumps(tools_called), answer, 1 if grounding_passed else 0
                )
            )
            await db.commit()
    except Exception as e:
        print(f"Failed to log copilot turn: {e}")
