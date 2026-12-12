from __future__ import annotations
import json
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException, BackgroundTasks
from ..models.schemas import (
    RunMetadata, RunParams, SatelliteRiskScore, PlainLanguageBrief,
    DecisionClockRequest, DecisionClockResponse, TriageRequest, TriageResponse
)
from ..pipeline.engine import run_pipeline
from ..pipeline.brief_generator import generate_plain_language_brief
from ..pipeline.decision_clock import (
    run_ensemble_simulation, compute_decision_clock_data, compute_fleet_triage,
    get_cached_ensemble
)
from .events import get_event
from ..db.database import get_db
from ..ml.service import get_object_risk, get_objects_risk_batch

router = APIRouter(tags=["runs"])


async def _recover_run_if_missing(run_id: str) -> Optional[str]:
    """
    On stateless serverless platforms (Vercel), GET /runs/{run_id}/ranking may hit a different
    ephemeral container than POST /events/{id}/run. Recover the run cleanly if event_id is encoded.
    """
    if not run_id.startswith("run--"):
        return None
    parts = run_id.split("--")
    if len(parts) < 3:
        return None
    event_id = "--".join(parts[1:-1])
    try:
        ev = await get_event(event_id)
    except Exception:
        return None
    params = RunParams(
        event_id=event_id,
        num_fragments=min(ev.default_fragments, 500),
        propagation_days=5,
        time_step_seconds=60,
        baseline_threshold_km=25.0,
        screening_threshold_km=100.0
    )
    await run_pipeline(ev, params, override_run_id=run_id)
    return event_id

@router.post("/events/{event_id}/run", response_model=RunMetadata)
async def create_run(
    event_id: str,
    params: Optional[RunParams] = None
):
    ev = await get_event(event_id)
    if params is None:
        params = RunParams(
            event_id=event_id,
            num_fragments=ev.default_fragments,
            propagation_days=5,
            time_step_seconds=60,
            baseline_threshold_km=25.0,
            screening_threshold_km=100.0
        )
    else:
        params.event_id = event_id

    # Execute simulation, propagation, and screening
    meta = await run_pipeline(ev, params)
    return meta

async def _fetch_run_row(run_id: str) -> Optional[dict]:
    async for db in get_db():
        async with db.execute("SELECT * FROM runs WHERE run_id = ?", (run_id,)) as cursor:
            row = await cursor.fetchone()
            return dict(row) if row else None
    return None

@router.get("/runs/{run_id}", response_model=RunMetadata)
async def get_run_status(run_id: str):
    row = await _fetch_run_row(run_id)
    if not row and await _recover_run_if_missing(run_id):
        row = await _fetch_run_row(run_id)
    if not row:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found")

    params_dict = json.loads(row["params_json"])
    return RunMetadata(
        run_id=row["run_id"],
        event_id=row["event_id"],
        status=row["status"],
        created_at_utc=row["created_at_utc"],
        completed_at_utc=row["completed_at_utc"],
        duration_seconds=row["duration_seconds"],
        fragment_count=row["fragment_count"],
        active_satellites_screened=row["active_satellites_screened"],
        at_risk_count=row["at_risk_count"],
        baseline_flagged_count=row["baseline_flagged_count"],
        params=RunParams(**params_dict),
        model_used=row["model_used"],
        is_standin=bool(row["is_standin"]),
        disclaimer="Illustrative simulation output. Not for operational decision-making."
    )

@router.get("/runs/{run_id}/ranking", response_model=List[SatelliteRiskScore])
async def get_run_ranking(run_id: str, limit: int = 100):
    rankings = []
    event_id = None
    bounded_limit = max(1, min(limit, 500))
    async for db in get_db():
        async with db.execute("SELECT event_id FROM runs WHERE run_id = ?", (run_id,)) as cursor:
            run_row = await cursor.fetchone()
            if run_row:
                event_id = run_row["event_id"]

        async with db.execute(
            "SELECT * FROM run_rankings WHERE run_id = ? ORDER BY rank ASC LIMIT ?",
            (run_id, bounded_limit)
        ) as cursor:
            rows = await cursor.fetchall()
            raw_sats = [dict(r) for r in rows]

    if not raw_sats:
        recovered_ev = await _recover_run_if_missing(run_id)
        if recovered_ev:
            event_id = recovered_ev
            async for db in get_db():
                async with db.execute(
                    "SELECT * FROM run_rankings WHERE run_id = ? ORDER BY rank ASC LIMIT ?",
                    (run_id, bounded_limit)
                ) as cursor:
                    rows = await cursor.fetchall()
                    raw_sats = [dict(r) for r in rows]

    if not raw_sats:
        raise HTTPException(status_code=404, detail=f"Rankings for run '{run_id}' not found")

    # Run / retrieve ensemble stats
    ensemble_stats = {}
    if event_id:
        try:
            ev = await get_event(event_id)
            ensemble_stats = run_ensemble_simulation(
                event=ev,
                sat_norad_list=[s["norad_id"] for s in raw_sats],
                nominal_rankings=raw_sats,
                n_runs=20
            )
        except Exception as e:
            ensemble_stats = {}

    ml_risk_batch = get_objects_risk_batch([(r["norad_id"], r["name"]) for r in raw_sats])

    for r in raw_sats:
        norad_id = r["norad_id"]
        ens = ensemble_stats.get(norad_id, {})
        threat_prob = ens.get("threat_probability")
        d_median = ens.get("d_min_median")
        d_p90 = ens.get("d_min_p90")
        ens_runs = ens.get("runs_count", 20)
        ens_threat_count = ens.get("runs_under_25km")

        # Fast decision clock stats
        clock = compute_decision_clock_data(
            norad_id=norad_id,
            satellite_name=r["name"],
            target="dmin_25km",
            min_distance_km=float(r["min_distance_km"]),
            tca_utc=r["tca_utc"],
            hours_from_epoch=float(r["hours_from_epoch"])
        )

        # Learned ML breakup-risk & anomaly enrichment (from vectorized batch call)
        ml_risk = ml_risk_batch.get(norad_id) or get_object_risk(norad_id=norad_id, fallback_name=r["name"])

        rankings.append(SatelliteRiskScore(
            rank=r["rank"],
            norad_id=r["norad_id"],
            name=r["name"],
            intl_designator=r["intl_designator"],
            orbit_type=r["orbit_type"],
            min_distance_km=r["min_distance_km"],
            tca_utc=r["tca_utc"],
            hours_from_epoch=r["hours_from_epoch"],
            fragments_in_proximity=r["fragments_in_proximity"],
            risk_score=r["risk_score"],
            baseline_flagged=bool(r["baseline_flagged"]),
            threat_tier=r["threat_tier"],
            threat_probability=threat_prob,
            d_min_median=d_median,
            d_min_p90=d_p90,
            ensemble_runs=ens_runs,
            ensemble_threat_count=ens_threat_count,
            last_safe_burn_utc=clock.last_safe_burn_utc,
            recommended_burn_utc=clock.recommended_burn_utc,
            dv_cost_ms=clock.dv_cost_ms,
            breakup_probability_90d=ml_risk.breakup_probability_90d,
            ml_risk_level=ml_risk.risk_level,
            anomaly_score=ml_risk.anomaly_score,
            anomaly_flag=ml_risk.anomaly_flag,
            top_reasons=ml_risk.top_reasons,
            shap_contributions=[c.model_dump() for c in ml_risk.shap_contributions],
            adr_priority_score=ml_risk.adr_priority_score,
            model_available=ml_risk.model_available
        ))

    return rankings

async def _fetch_cloud_data(run_id: str) -> Optional[dict]:
    async for db in get_db():
        async with db.execute(
            "SELECT cloud_data_json FROM run_clouds WHERE run_id = ?",
            (run_id,)
        ) as cursor:
            row = await cursor.fetchone()
            if row:
                return json.loads(row["cloud_data_json"])
    return None

@router.get("/runs/{run_id}/cloud")
async def get_run_cloud(run_id: str):
    cloud = await _fetch_cloud_data(run_id)
    if cloud is None and await _recover_run_if_missing(run_id):
        cloud = await _fetch_cloud_data(run_id)
    if cloud is not None:
        return cloud
    raise HTTPException(status_code=404, detail=f"Debris cloud for run '{run_id}' not found")

async def _fetch_satellite_brief_inputs(run_id: str, norad_id: int):
    async for db in get_db():
        async with db.execute("SELECT params_json FROM runs WHERE run_id = ?", (run_id,)) as cursor:
            run_row = await cursor.fetchone()
            if not run_row:
                return None, None
            params_dict = json.loads(run_row["params_json"])
            baseline_km = params_dict.get("baseline_threshold_km", 25.0)
        async with db.execute(
            "SELECT * FROM run_rankings WHERE run_id = ? AND norad_id = ?",
            (run_id, norad_id)
        ) as cursor:
            sat_row = await cursor.fetchone()
            return baseline_km, (dict(sat_row) if sat_row else None)
    return None, None

@router.get("/runs/{run_id}/satellites/{norad_id}/brief", response_model=PlainLanguageBrief)
async def get_satellite_brief(run_id: str, norad_id: int):
    baseline_km, sat_dict = await _fetch_satellite_brief_inputs(run_id, norad_id)
    if baseline_km is None and await _recover_run_if_missing(run_id):
        baseline_km, sat_dict = await _fetch_satellite_brief_inputs(run_id, norad_id)
    if baseline_km is None:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found")
    if not sat_dict:
        raise HTTPException(status_code=404, detail=f"Satellite {norad_id} not found in run {run_id}")
    return generate_plain_language_brief(sat_dict, baseline_threshold_km=baseline_km)


@router.post("/decision-clock", response_model=DecisionClockResponse)
@router.post("/api/decision-clock", response_model=DecisionClockResponse)
async def get_decision_clock(request: DecisionClockRequest):
    """
    Computes along-track delta-v vs lead time curve for the requested satellite.
    Supports target = 'pc_1e-5' or 'dmin_25km'.
    """
    sat_dict = None
    async for db in get_db():
        if request.run_id:
            async with db.execute(
                "SELECT * FROM run_rankings WHERE run_id = ? AND norad_id = ?",
                (request.run_id, request.norad_id)
            ) as cursor:
                row = await cursor.fetchone()
                if row:
                    sat_dict = dict(row)
        else:
            # Look up latest run for this satellite
            async with db.execute(
                """SELECT r.* FROM run_rankings r
                   JOIN runs m ON r.run_id = m.run_id
                   WHERE r.norad_id = ?
                   ORDER BY m.created_at_utc DESC LIMIT 1""",
                (request.norad_id,)
            ) as cursor:
                row = await cursor.fetchone()
                if row:
                    sat_dict = dict(row)

    if request.run_id and not sat_dict:
        if await _recover_run_if_missing(request.run_id):
            async for db in get_db():
                async with db.execute(
                    "SELECT * FROM run_rankings WHERE run_id = ? AND norad_id = ?",
                    (request.run_id, request.norad_id)
                ) as cursor:
                    row = await cursor.fetchone()
                    if row:
                        sat_dict = dict(row)

    if not sat_dict:
        # Fallback if not found in db: synthetic or default based on norad_id
        sat_dict = {
            "norad_id": request.norad_id,
            "name": f"SAT-{request.norad_id}",
            "min_distance_km": 18.4,
            "tca_utc": "2026-11-26T12:00:00Z",
            "hours_from_epoch": 14.5
        }

    clock_resp = compute_decision_clock_data(
        norad_id=request.norad_id,
        satellite_name=sat_dict.get("name", f"SAT-{request.norad_id}"),
        target=request.target,
        min_distance_km=float(sat_dict.get("min_distance_km", 18.4)),
        tca_utc=sat_dict.get("tca_utc", "2026-11-26T12:00:00Z"),
        hours_from_epoch=float(sat_dict.get("hours_from_epoch", 14.5)),
        annual_budget_ms=request.annual_budget_ms
    )
    return clock_resp


@router.post("/triage", response_model=TriageResponse)
@router.post("/api/triage", response_model=TriageResponse)
async def get_fleet_triage(request: TriageRequest):
    """
    Fleet Triage optimizer:
    Greedily selects satellites by risk reduction per m/s until dv_budget_ms is consumed.
    """
    sat_rows = []
    async for db in get_db():
        if request.run_id:
            async with db.execute(
                "SELECT * FROM run_rankings WHERE run_id = ? ORDER BY rank ASC LIMIT 100",
                (request.run_id,)
            ) as cursor:
                rows = await cursor.fetchall()
                sat_rows = [dict(r) for r in rows]
        else:
            # Get latest completed run
            async with db.execute(
                "SELECT run_id FROM runs WHERE status = 'completed' ORDER BY created_at_utc DESC LIMIT 1"
            ) as cursor:
                latest_run = await cursor.fetchone()
                if latest_run:
                    async with db.execute(
                        "SELECT * FROM run_rankings WHERE run_id = ? ORDER BY rank ASC LIMIT 100",
                        (latest_run["run_id"],)
                    ) as c2:
                        rows = await c2.fetchall()
                        sat_rows = [dict(r) for r in rows]

    if request.run_id and not sat_rows:
        if await _recover_run_if_missing(request.run_id):
            async for db in get_db():
                async with db.execute(
                    "SELECT * FROM run_rankings WHERE run_id = ? ORDER BY rank ASC LIMIT 100",
                    (request.run_id,)
                ) as cursor:
                    rows = await cursor.fetchall()
                    sat_rows = [dict(r) for r in rows]

    if not sat_rows:
        # Default active satellites fallback
        sat_rows = [
            {"norad_id": 44713, "name": "STARLINK-1007", "orbit_type": "LEO", "min_distance_km": 8.4, "risk_score": 94.2, "hours_from_epoch": 12.0, "tca_utc": "2026-11-26T10:00:00Z"},
            {"norad_id": 44714, "name": "STARLINK-1008", "orbit_type": "LEO", "min_distance_km": 14.2, "risk_score": 82.5, "hours_from_epoch": 15.5, "tca_utc": "2026-11-26T13:30:00Z"},
            {"norad_id": 44238, "name": "ONEWEB-0012", "orbit_type": "LEO", "min_distance_km": 19.8, "risk_score": 68.1, "hours_from_epoch": 18.0, "tca_utc": "2026-11-26T16:00:00Z"},
            {"norad_id": 25544, "name": "ISS (ZARYA)", "orbit_type": "LEO", "min_distance_km": 28.5, "risk_score": 42.0, "hours_from_epoch": 22.0, "tca_utc": "2026-11-26T20:00:00Z"}
        ]

    return compute_fleet_triage(
        at_risk_satellites=sat_rows,
        dv_budget_ms=request.dv_budget_ms,
        target=request.target,
        annual_budget_ms=request.annual_budget_ms
    )


@router.get("/runs/{run_id}/ensemble")
@router.get("/api/runs/{run_id}/ensemble")
async def get_run_ensemble(run_id: str, n_runs: int = 20):
    """
    Returns ensemble confidence statistics for all satellites in a run.
    """
    raw_sats = []
    event_id = None
    async for db in get_db():
        async with db.execute("SELECT event_id FROM runs WHERE run_id = ?", (run_id,)) as cursor:
            run_row = await cursor.fetchone()
            if run_row:
                event_id = run_row["event_id"]

        async with db.execute(
            "SELECT * FROM run_rankings WHERE run_id = ? ORDER BY rank ASC",
            (run_id,)
        ) as cursor:
            rows = await cursor.fetchall()
            raw_sats = [dict(r) for r in rows]

    if not raw_sats or not event_id:
        recovered_ev = await _recover_run_if_missing(run_id)
        if recovered_ev:
            event_id = recovered_ev
            async for db in get_db():
                async with db.execute(
                    "SELECT * FROM run_rankings WHERE run_id = ? ORDER BY rank ASC",
                    (run_id,)
                ) as cursor:
                    rows = await cursor.fetchall()
                    raw_sats = [dict(r) for r in rows]

    if not raw_sats or not event_id:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found")

    ev = await get_event(event_id)
    ensemble_results = run_ensemble_simulation(
        event=ev,
        sat_norad_list=[s["norad_id"] for s in raw_sats],
        nominal_rankings=raw_sats,
        n_runs=n_runs
    )
    return {
        "run_id": run_id,
        "event_id": event_id,
        "ensemble_runs": n_runs,
        "satellites": ensemble_results
    }


