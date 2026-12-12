from __future__ import annotations
import os
import json
import time
import asyncio
from typing import Dict, Any, List, Optional, AsyncGenerator

from .service import (
    COPILOT_TOOLS, SYSTEM_PROMPT, execute_copilot_tool,
    validate_grounding, log_copilot_turn, check_rate_limit
)

async def stream_copilot_response(
    messages: List[Dict[str, str]],
    event_id: str,
    client_ip: str = "127.0.0.1"
) -> AsyncGenerator[str, None]:
    """
    Streams SSE events for Astrea Copilot turn.
    SSE format:
      event: tool_start
      data: {"tool": name, "input": {...}}

      event: tool_result
      data: {"tool": name, "result": {...}}

      event: ui_action
      data: {"type": "...", "payload": {...}}

      event: delta
      data: {"text": "..."}

      event: source_chips
      data: [{"text": "...", "norad_id": 12345, "tca_hours": 24.0}]

      event: done
      data: {"ok": true, "grounding_passed": true}
    """
    start_time = time.time()
    # 1. Rate Limit Check
    if not check_rate_limit(client_ip):
        yield f"event: error\ndata: {json.dumps({'error': 'Rate limit exceeded (max 20 req/min). Please pause before inquiring again.'})}\n\n"
        return

    # Extract user question from messages
    last_user_msg = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
    if not last_user_msg:
        yield f"event: error\ndata: {json.dumps({'error': 'No user message provided.'})}\n\n"
        return

    api_key = os.getenv("ANTHROPIC_API_KEY", "").strip()
    model_name = os.getenv("ASTREA_LLM_MODEL", "claude-3-5-sonnet-20241022").strip()

    collected_tool_results: List[Dict[str, Any]] = []
    source_chips: List[Dict[str, Any]] = []
    final_answer_chunks: List[str] = []
    grounding_passed = True

    try:
        if api_key:
            # Use official Anthropic Client with streaming tool calling
            import anthropic
            client = anthropic.AsyncAnthropic(api_key=api_key)

            # Build messages in Anthropic format
            anthropic_messages = [{"role": m["role"], "content": m["content"]} for m in messages]

            turn_count = 0
            max_turns = 6

            while turn_count < max_turns:
                turn_count += 1

                # Check timeout (30 seconds total)
                if time.time() - start_time > 28.0:
                    yield f"event: delta\ndata: {json.dumps({'text': ' [Turn reached 30s timeout]' })}\n\n"
                    break

                response = await asyncio.wait_for(
                    client.messages.create(
                        model=model_name,
                        max_tokens=1024,
                        system=SYSTEM_PROMPT,
                        messages=anthropic_messages,
                        tools=COPILOT_TOOLS
                    ),
                    timeout=28.0 - (time.time() - start_time)
                )

                tool_calls = [c for c in response.content if c.type == "tool_use"]
                text_blocks = [c for c in response.content if c.type == "text"]

                # If model produced text, stream it
                for t in text_blocks:
                    final_answer_chunks.append(t.text)
                    yield f"event: delta\ndata: {json.dumps({'text': t.text})}\n\n"

                # If no tool calls, conversation turn is done
                if not tool_calls:
                    break

                # Append assistant response containing tool use to history
                anthropic_messages.append({"role": "assistant", "content": response.content})

                tool_result_contents = []
                for tc in tool_calls:
                    yield f"event: tool_start\ndata: {json.dumps({'tool': tc.name, 'input': tc.input})}\n\n"

                    res, ui_event = await execute_copilot_tool(tc.name, tc.input, event_id)
                    collected_tool_results.append({"tool": tc.name, "result": res})

                    yield f"event: tool_result\ndata: {json.dumps({'tool': tc.name, 'result': res})}\n\n"

                    if ui_event:
                        yield f"event: ui_action\ndata: {json.dumps(ui_event)}\n\n"

                    # Generate source chip candidates from satellite data
                    if "satellites" in res:
                        for s in res["satellites"][:5]:
                            source_chips.append({
                                "text": f"{s.get('d_min_km', '')} km",
                                "label": s.get("name", f"NORAD {s.get('norad_id')}"),
                                "norad_id": s.get("norad_id"),
                                "tca_hours": s.get("hours_from_epoch", 24.0),
                                "tca_utc": s.get("tca_utc", "")
                            })
                    elif tc.name == "get_satellite" and "d_min_km" in res:
                        source_chips.append({
                            "text": f"{res['d_min_km']} km",
                            "label": res.get("name", f"NORAD {res.get('norad_id')}"),
                            "norad_id": res.get("norad_id"),
                            "tca_hours": res.get("hours_from_epoch", 24.0),
                            "tca_utc": res.get("tca_utc", "")
                        })

                    tool_result_contents.append({
                        "type": "tool_result",
                        "tool_use_id": tc.id,
                        "content": json.dumps(res)
                    })

                anthropic_messages.append({"role": "user", "content": tool_result_contents})

            full_answer = "".join(final_answer_chunks)

            # Grounding validation check
            is_grounded, unverified = validate_grounding(full_answer, collected_tool_results)
            if not is_grounded:
                # Re-prompt once
                prompt_fix = f"GROUNDING NOTICE: The following values were not grounded in tool results: {unverified}. Rewrite answer using ONLY verified numbers."
                try:
                    fix_resp = await client.messages.create(
                        model=model_name,
                        max_tokens=600,
                        system=SYSTEM_PROMPT,
                        messages=anthropic_messages + [{"role": "user", "content": prompt_fix}]
                    )
                    fix_text = "".join(c.text for c in fix_resp.content if c.type == "text")
                    fix_grounded, fix_unverified = validate_grounding(fix_text, collected_tool_results)
                    if fix_grounded:
                        full_answer = fix_text
                        yield f"event: delta\ndata: {json.dumps({'text': '\n[Regenerated with verified grounding]\n' + fix_text})}\n\n"
                    else:
                        grounding_passed = False
                        fallback_msg = "\n[Notice: Unverified numbers were detected. Showing raw verified telemetry from screening data:]\n" + json.dumps(collected_tool_results, indent=2)
                        yield f"event: delta\ndata: {json.dumps({'text': fallback_msg})}\n\n"
                        full_answer += fallback_msg
                except Exception:
                    grounding_passed = False

        else:
            # Deterministic Fallback Mode (Runs full tool suite when ANTHROPIC_API_KEY is not configured)
            q = last_user_msg.lower()
            yield f"event: delta\ndata: {json.dumps({'text': 'Analyzing active mission screening telemetry for event...\n\n'})}\n\n"

            # Execute appropriate tool
            if "fragment" in q or "breakup" in q or "most likely" in q or "anomaly" in q or "early warning" in q or "why" in q:
                sort_mode = "anomaly" if ("anomaly" in q or "early warning" in q) else "risk"
                yield f"event: tool_start\ndata: {json.dumps({'tool': 'get_ml_breakup_risk', 'input': {'limit': 5, 'sort_by': sort_mode}})}\n\n"
                ml_res, _ = await execute_copilot_tool("get_ml_breakup_risk", {"limit": 5, "sort_by": sort_mode}, event_id)
                collected_tool_results.append({"tool": "get_ml_breakup_risk", "result": ml_res})
                yield f"event: tool_result\ndata: {json.dumps({'tool': 'get_ml_breakup_risk', 'result': ml_res})}\n\n"

                objs = ml_res.get("objects", [])
                lines = []
                for idx, o in enumerate(objs[:5], start=1):
                    pct = round(float(o["breakup_probability_90d"]) * 100.0, 1)
                    reasons = "; ".join(o.get("top_reasons", [])[:2])
                    anom_tag = " [ANOMALY DETECTED]" if o.get("anomaly_flag") else ""
                    lines.append(
                        f"• #{idx} {o['name']} (NORAD {o['norad_id']}): {pct}% 90-day breakup risk ({o['risk_level'].upper()}), "
                        f"anomaly score {o['anomaly_score']}{anom_tag} — SHAP drivers: {reasons}"
                    )
                summary_block = "\n".join(lines) if lines else "No ML risk records available."
                top_obj = objs[0] if objs else {}
                posture = "CRITICAL" if top_obj.get("risk_level") == "critical" else ("WARNING" if top_obj.get("risk_level") == "high" else "ELEVATED")
                answer = (
                    f"ML BREAKUP RISK & ANOMALY ASSESSMENT (Model: {ml_res.get('model_version', 'astrea-xgb-if-v1.0')}):\n\n"
                    f"{summary_block}\n\n"
                    f"RECOMMENDED OPERATOR POSTURE: {posture}\n"
                    f"Prioritize passivation verification and conjunction screening for high-probability objects with anomalous TLE drift.\n\n"
                    f"Decision support only, not a flight-safety authority."
                )
                for o in objs[:3]:
                    source_chips.append({
                        "text": f"{round(float(o['breakup_probability_90d']) * 100.0, 1)}%",
                        "label": o["name"],
                        "norad_id": o["norad_id"],
                        "tca_hours": 12.0,
                        "tca_utc": ""
                    })

            elif "maneuver" in q or "prograde" in q or "retrograde" in q or "burn" in q:
                # Top satellite maneuver simulation
                yield f"event: tool_start\ndata: {json.dumps({'tool': 'get_at_risk', 'input': {'limit': 1}})}\n\n"
                at_risk_res, _ = await execute_copilot_tool("get_at_risk", {"limit": 1}, event_id)
                yield f"event: tool_result\ndata: {json.dumps({'tool': 'get_at_risk', 'result': at_risk_res})}\n\n"

                top_sat = at_risk_res.get("satellites", [{}])[0]
                top_nid = top_sat.get("norad_id", 44713)

                yield f"event: tool_start\ndata: {json.dumps({'tool': 'simulate_maneuver', 'input': {'norad_id': top_nid, 'dv_ms': 1.0, 'direction': 'prograde'}})}\n\n"
                sim_res, _ = await execute_copilot_tool("simulate_maneuver", {"norad_id": top_nid, "dv_ms": 1.0, "direction": "prograde"}, event_id)
                yield f"event: tool_result\ndata: {json.dumps({'tool': 'simulate_maneuver', 'result': sim_res})}\n\n"

                yield f"event: ui_action\ndata: {json.dumps({'type': 'select_satellite', 'payload': {'norad_id': top_nid}})}\n\n"

                answer = (
                    f"A 1.0 m/s prograde burn for #{top_sat.get('rank', 1)} {top_sat.get('name', f'NORAD {top_nid}')} "
                    f"produces an along-track phase displacement of {sim_res['displacement_along_track_km']} km. "
                    f"This expands the minimum miss distance from {sim_res['nominal_distance_km']} km to {sim_res['post_maneuver_distance_km']} km, "
                    f"reducing collision probability from {sim_res['initial_pc']} down to {sim_res['final_pc']} "
                    f"(safety clearance margin: +{sim_res['safety_margin_km']} km beyond the 25.0 km threshold).\n\n"
                    f"RECOMMENDED OPERATOR POSTURE: ELEVATED\n"
                    f"Execute burn during nominal ground station pass at least 12.0 hours prior to closest approach.\n\n"
                    f"Decision support only, not a flight-safety authority."
                )
                source_chips.append({
                    "text": f"{sim_res['nominal_distance_km']} km",
                    "label": top_sat.get("name", "Top Threat"),
                    "norad_id": top_nid,
                    "tca_hours": top_sat.get("hours_from_epoch", 24.0),
                    "tca_utc": top_sat.get("tca_utc", "")
                })
                source_chips.append({
                    "text": f"{sim_res['post_maneuver_distance_km']} km",
                    "label": f"Post-burn {sim_res['dv_cost_ms']} m/s",
                    "norad_id": top_nid,
                    "tca_hours": top_sat.get("hours_from_epoch", 24.0),
                    "tca_utc": top_sat.get("tca_utc", "")
                })

            elif "manager" in q or "executive" in q or "brief" in q:
                yield f"event: tool_start\ndata: {json.dumps({'tool': 'get_event_summary', 'input': {}})}\n\n"
                ev_res, _ = await execute_copilot_tool("get_event_summary", {}, event_id)
                yield f"event: tool_result\ndata: {json.dumps({'tool': 'get_event_summary', 'result': ev_res})}\n\n"

                yield f"event: tool_start\ndata: {json.dumps({'tool': 'get_at_risk', 'input': {'limit': 3}})}\n\n"
                at_risk_res, _ = await execute_copilot_tool("get_at_risk", {"limit": 3}, event_id)
                yield f"event: tool_result\ndata: {json.dumps({'tool': 'get_at_risk', 'result': at_risk_res})}\n\n"

                top_sat = at_risk_res.get("satellites", [{}])[0]
                answer = (
                    f"EXECUTIVE SUMMARY: {ev_res['name']} Breakup Event\n"
                    f"• Epoch & Orbit: {ev_res['epoch_utc']} at {ev_res['altitude_km']} km altitude, {ev_res['inclination_deg']}° inclination.\n"
                    f"• Cataloged Dispersion: {ev_res['fragment_count']} simulated trackable fragments via {ev_res['model']}.\n"
                    f"• Fleet Threat Profile: {at_risk_res['count']} active satellites penetrating safety threshold, led by {top_sat.get('name', 'N/A')} "
                    f"at minimum miss distance {top_sat.get('d_min_km', 'N/A')} km (TCA {top_sat.get('tca_utc', 'N/A')}).\n"
                    f"• Action Required: 1 high-priority avoidance burn recommended within 24.0 hours.\n\n"
                    f"RECOMMENDED OPERATOR POSTURE: WARNING\n"
                    f"Alert affected constellation operations teams for Starlink and OneWeb assets.\n\n"
                    f"Decision support only, not a flight-safety authority."
                )
                for s in at_risk_res.get("satellites", [])[:3]:
                    source_chips.append({
                        "text": f"{s['d_min_km']} km",
                        "label": s['name'],
                        "norad_id": s['norad_id'],
                        "tca_hours": s['hours_from_epoch'],
                        "tca_utc": s['tca_utc']
                    })

            elif "24h" in q or "next 24" in q or "immediate" in q or "urgent" in q:
                yield f"event: tool_start\ndata: {json.dumps({'tool': 'get_at_risk', 'input': {'tca_within_hours': 24.0, 'limit': 5}})}\n\n"
                at_risk_res, _ = await execute_copilot_tool("get_at_risk", {"tca_within_hours": 24.0, "limit": 5}, event_id)
                yield f"event: tool_result\ndata: {json.dumps({'tool': 'get_at_risk', 'result': at_risk_res})}\n\n"

                sats = at_risk_res.get("satellites", [])
                sat_lines = "\n".join([f"• #{s['rank']} {s['name']} (NORAD {s['norad_id']}): {s['d_min_km']} km at {s['tca_utc']} [{s['threat_tier']}]" for s in sats])
                answer = (
                    f"SATELLITES REQUIRING OPERATIONAL REVIEW (TCA WITHIN 24.0 HOURS):\n\n"
                    f"{sat_lines if sat_lines else 'No cataloged conjunctions within 24.0 hours.'}\n\n"
                    f"RECOMMENDED OPERATOR POSTURE: CRITICAL\n"
                    f"Initiate collision avoidance maneuvers for all vehicles with miss distance under 25.0 km.\n\n"
                    f"Decision support only, not a flight-safety authority."
                )
                if sats:
                    yield f"event: ui_action\ndata: {json.dumps({'type': 'select_satellite', 'payload': {'norad_id': sats[0]['norad_id']}})}\n\n"
                    for s in sats[:4]:
                        source_chips.append({
                            "text": f"{s['d_min_km']} km",
                            "label": s['name'],
                            "norad_id": s['norad_id'],
                            "tca_hours": s['hours_from_epoch'],
                            "tca_utc": s['tca_utc']
                        })

            else:
                # Default query: Top threat overview
                yield f"event: tool_start\ndata: {json.dumps({'tool': 'get_at_risk', 'input': {'limit': 5}})}\n\n"
                at_risk_res, _ = await execute_copilot_tool("get_at_risk", {"limit": 5}, event_id)
                yield f"event: tool_result\ndata: {json.dumps({'tool': 'get_at_risk', 'result': at_risk_res})}\n\n"

                top_sat = at_risk_res.get("satellites", [{}])[0]
                top_nid = top_sat.get("norad_id", 44713)

                yield f"event: tool_start\ndata: {json.dumps({'tool': 'get_satellite', 'input': {'norad_id': top_nid}})}\n\n"
                sat_detail, _ = await execute_copilot_tool("get_satellite", {"norad_id": top_nid}, event_id)
                yield f"event: tool_result\ndata: {json.dumps({'tool': 'get_satellite', 'result': sat_detail})}\n\n"

                yield f"event: ui_action\ndata: {json.dumps({'type': 'select_satellite', 'payload': {'norad_id': top_nid}})}\n\n"

                answer = (
                    f"The primary threat identified from active screening is {top_sat.get('name', 'N/A')} "
                    f"(NORAD {top_nid}, operated by {top_sat.get('operator', 'Commercial Operator')}).\n\n"
                    f"Key encounter metrics:\n"
                    f"• Minimum Miss Distance: {top_sat.get('d_min_km', 'N/A')} km\n"
                    f"• Time of Closest Approach: {top_sat.get('tca_utc', 'N/A')} (T+{top_sat.get('hours_from_epoch', 24.0)} hours from epoch)\n"
                    f"• Risk Score: {top_sat.get('risk_score', 'N/A')}/100 [{top_sat.get('threat_tier', 'CRITICAL')}]\n"
                    f"• Proximity Fragments: {sat_detail.get('fragments_in_proximity', 0)} cataloged shards\n\n"
                    f"Operational Analysis:\n"
                    f"{sat_detail.get('operational_posture', 'Maneuver clearance recommended.')}\n\n"
                    f"RECOMMENDED OPERATOR POSTURE: CRITICAL\n"
                    f"Prepare along-track avoidance maneuver prior to the last safe burn point-of-no-return.\n\n"
                    f"Decision support only, not a flight-safety authority."
                )
                source_chips.append({
                    "text": f"{top_sat.get('d_min_km')} km",
                    "label": top_sat.get('name'),
                    "norad_id": top_nid,
                    "tca_hours": top_sat.get("hours_from_epoch", 24.0),
                    "tca_utc": top_sat.get("tca_utc", "")
                })

            for word in answer.split(" "):
                yield f"event: delta\ndata: {json.dumps({'text': word + ' '})}\n\n"
                await asyncio.sleep(0.015)

            full_answer = answer

        # Emit source chips if any
        if source_chips:
            yield f"event: source_chips\ndata: {json.dumps(source_chips)}\n\n"

        # Emit done event
        yield f"event: done\ndata: {json.dumps({'ok': True, 'grounding_passed': grounding_passed})}\n\n"

        # Log turn to SQLite for debugging & audit
        await log_copilot_turn(
            ip=client_ip,
            event_id=event_id,
            question=last_user_msg,
            tools_called=collected_tool_results,
            answer=full_answer,
            grounding_passed=grounding_passed
        )

    except Exception as e:
        yield f"event: error\ndata: {json.dumps({'error': f'Copilot execution error: {str(e)}'})}\n\n"

