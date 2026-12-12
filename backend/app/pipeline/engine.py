from __future__ import annotations
import time
import json
import math
import uuid
import numpy as np
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from sgp4.api import Satrec, SatrecArray

from ..models.schemas import (
    BreakupEvent, RunParams, RunStatus, RunMetadata, SatelliteRiskScore
)
from ..models.breakup import NASABreakupModel
from ..models.sgp4_converter import (
    cartesian_to_keplerian, create_fragment_satrec, propagate_satrec, MU_EARTH, R_EARTH_KM
)
from .screener import screen_active_satellites
from ..core.celestrak import CelesTrakClient
from ..db.database import get_db

celestrak_client = CelesTrakClient()

async def run_pipeline(
    event: BreakupEvent,
    params: RunParams,
    override_run_id: Optional[str] = None
) -> RunMetadata:
    # Encode event.id in run_id so stateless serverless instances can recover cleanly across cold starts
    run_id = override_run_id or f"run--{event.id}--{uuid.uuid4().hex[:8]}"
    start_time = time.time()
    created_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    # 1. Initialize parent Satrec from event TLE
    parent_satrec = Satrec.twoline2rv(event.parent_tle_line1, event.parent_tle_line2)

    # Get parent position and velocity at epoch 0
    err_code, parent_r, parent_v = parent_satrec.sgp4(parent_satrec.jdsatepoch, parent_satrec.jdsatepochF)
    if err_code != 0 or parent_r is None:
        raise ValueError(f"Failed to propagate parent satellite at epoch (error code {err_code})")

    parent_r_np = np.array(parent_r, dtype=np.float64)
    parent_v_np = np.array(parent_v, dtype=np.float64)

    # 2. Simulate Fragment Cloud via NASA SBM
    model = NASABreakupModel(min_char_length_m=0.05, seed=42)
    raw_fragments = model.simulate(
        parent_r_eci_km=parent_r_np,
        parent_v_eci_kms=parent_v_np,
        mass_kg=event.estimated_mass_kg,
        num_fragments=params.num_fragments,
        event_type=event.event_type
    )

    # 3. Convert Fragments to SGP4 Satrecs
    fragment_satrecs: List[Satrec] = []
    valid_fragments: List[Dict[str, Any]] = []

    epoch_dt = datetime.fromisoformat(event.epoch_utc.replace("Z", "+00:00"))

    for frag in raw_fragments:
        r_frag = np.array(frag.pos_eci_km, dtype=np.float64)
        v_frag = np.array(frag.vel_eci_kms, dtype=np.float64)
        kep = cartesian_to_keplerian(r_frag, v_frag)
        if kep is None:
            continue

        bstar = 0.5 * 0.157 * 2.2 * frag.area_to_mass / R_EARTH_KM
        bstar = float(np.clip(bstar, 1e-6, 0.05))

        satrec = create_fragment_satrec(
            keplerian=kep,
            satnum=90000 + frag.id,
            bstar=bstar,
            epoch=epoch_dt
        )
        fragment_satrecs.append(satrec)
        valid_fragments.append({
            "id": frag.id,
            "char_length_m": frag.char_length_m,
            "area_to_mass": frag.area_to_mass,
            "delta_v_kms": frag.delta_v_mag_kms,
            "a_km": kep["a_km"],
            "e": kep["e"],
            "inc_deg": math.degrees(kep["inc_rad"])
        })

    num_valid_frags = len(fragment_satrecs)

    # 4. Define Propagation Time Grid
    # To optimize processing speed, sample time grid
    step_sec = params.time_step_seconds
    total_seconds = params.propagation_days * 86400
    # For screening, evaluate up to 300 sample time steps
    max_steps = 150
    step_stride = max(1, int(total_seconds / (step_sec * max_steps)))
    effective_step_sec = step_sec * step_stride
    num_steps = min(max_steps, int(total_seconds / effective_step_sec))

    time_minutes = np.array([i * (effective_step_sec / 60.0) for i in range(num_steps)])

    # 5. Propagate Fragments in C++ via SatrecArray (M_frags, K_steps, 3)
    if num_valid_frags > 0:
        jd_base = fragment_satrecs[0].jdsatepoch
        jd_arr = np.full(num_steps, jd_base, dtype=np.float64)
        fr_arr = fragment_satrecs[0].jdsatepochF + (time_minutes / 1440.0)
        frag_arr = SatrecArray(fragment_satrecs)
        err_f, r_f, _ = frag_arr.sgp4(jd_arr, fr_arr)
        frag_trajectories = r_f.astype(np.float32)
        # Mask failed steps cleanly with previous valid coordinates
        if np.any(err_f != 0):
            for i in range(num_valid_frags):
                for k in range(num_steps):
                    if err_f[i, k] != 0:
                        frag_trajectories[i, k, :] = frag_trajectories[i, max(0, k - 1), :]
    else:
        frag_trajectories = np.zeros((0, num_steps, 3), dtype=np.float32)

    # Determine cloud radial bounds for fast geometric pre-filtering of unreachable MEO/GEO objects
    frag_radii = np.linalg.norm(frag_trajectories, axis=-1) if num_valid_frags > 0 else np.array([R_EARTH_KM + 500.0])
    min_cloud_r = float(np.min(frag_radii)) - (params.screening_threshold_km + 250.0)
    max_cloud_r = float(np.max(frag_radii)) + (params.screening_threshold_km + 250.0)

    # 6. Fetch Active Satellites & Propagate Reachable Objects via fast C++ sgp4_array
    active_sats = await celestrak_client.get_active_satellites()
    sat_trajectories: Dict[int, Dict[str, Any]] = {}
    day_offsets = time_minutes / 1440.0
    total_valid_active = 0
    import os as _os
    is_serverless = bool(_os.getenv("VERCEL") or _os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
    max_propagated = 1200 if is_serverless else len(active_sats)

    for sat in active_sats:
        try:
            line1 = sat["line1"]
            line2 = sat["line2"]
            satrec = Satrec.twoline2rv(line1, line2)
            norad_id = int(line1[2:7])
            total_valid_active += 1

            # Analytical perigee/apogee radial filter so GEO/MEO objects don't waste propagation cycles
            n_rad_s = satrec.no_kozai / 60.0
            if n_rad_s > 0:
                a_km = (MU_EARTH / (n_rad_s ** 2)) ** (1.0 / 3.0)
                r_per = a_km * (1.0 - satrec.ecco)
                r_apo = a_km * (1.0 + satrec.ecco)
                if r_per > max_cloud_r or r_apo < min_cloud_r:
                    continue

            if len(sat_trajectories) >= max_propagated:
                continue

            jd_vec = np.full(num_steps, satrec.jdsatepoch, dtype=np.float64)
            fr_vec = satrec.jdsatepochF + day_offsets
            err_s, r_s, _ = satrec.sgp4_array(jd_vec, fr_vec)
            if err_s[0] != 0:
                continue
            pos_k = r_s.astype(np.float32)
            if np.any(err_s != 0):
                for k in range(1, num_steps):
                    if err_s[k] != 0:
                        pos_k[k, :] = pos_k[k - 1, :]

            sat_trajectories[norad_id] = {
                "name": sat.get("name", f"SAT-{norad_id}"),
                "intl": sat.get("intl_designator", "N/A"),
                "orbit": sat.get("orbit_type", "LEO"),
                "positions": pos_k
            }
        except Exception:
            continue

    # 7. Screen Active Satellites using cKDTree
    ranked_results = screen_active_satellites(
        sat_trajectories=sat_trajectories,
        frag_trajectories=frag_trajectories,
        time_step_seconds=effective_step_sec,
        epoch_datetime=epoch_dt,
        screening_threshold_km=params.screening_threshold_km,
        baseline_threshold_km=params.baseline_threshold_km
    )

    duration = round(time.time() - start_time, 2)
    completed_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    at_risk_count = len([s for s in ranked_results if s["risk_score"] > 0])
    baseline_flagged_count = len([s for s in ranked_results if s["baseline_flagged"]])

    meta = RunMetadata(
        run_id=run_id,
        event_id=event.id,
        status=RunStatus.COMPLETED,
        created_at_utc=created_at,
        completed_at_utc=completed_at,
        duration_seconds=duration,
        fragment_count=num_valid_frags,
        active_satellites_screened=max(total_valid_active, len(sat_trajectories)),
        at_risk_count=at_risk_count,
        baseline_flagged_count=baseline_flagged_count,
        params=params,
        model_used="NASA Standard Breakup Model (SBM 2001)",
        is_standin=False,
        disclaimer="Illustrative simulation output. Not for operational decision-making."
    )

    # Keep top 250 + any baseline-flagged objects for fast SQLite persistence & Console display
    to_persist = ranked_results[:250]
    if len(ranked_results) > 250:
        flagged_extra = [s for s in ranked_results[250:] if s["baseline_flagged"]]
        to_persist = to_persist + flagged_extra

    # 8. Persist Run Metadata, Rankings & Cloud to SQLite (batch executemany)
    async for db in get_db():
        await db.execute(
            """INSERT INTO runs (
                run_id, event_id, status, created_at_utc, completed_at_utc,
                duration_seconds, fragment_count, active_satellites_screened,
                at_risk_count, baseline_flagged_count, params_json, model_used,
                is_standin, error_message
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                meta.run_id, meta.event_id, meta.status.value, meta.created_at_utc,
                meta.completed_at_utc, meta.duration_seconds, meta.fragment_count,
                meta.active_satellites_screened, meta.at_risk_count, meta.baseline_flagged_count,
                json.dumps(params.model_dump()), meta.model_used, 0, None
            )
        )

        # Batch insert rankings
        await db.executemany(
            """INSERT INTO run_rankings (
                run_id, rank, norad_id, name, intl_designator, orbit_type,
                min_distance_km, tca_utc, hours_from_epoch, fragments_in_proximity,
                risk_score, baseline_flagged, threat_tier
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                (
                    meta.run_id, s["rank"], s["norad_id"], s["name"], s.get("intl_designator"),
                    s["orbit_type"], s["min_distance_km"], s["tca_utc"], s["hours_from_epoch"],
                    s["fragments_in_proximity"], s["risk_score"], 1 if s["baseline_flagged"] else 0,
                    s["threat_tier"]
                )
                for s in to_persist
            ]
        )

        # Store compact cloud summary for 3D globe visualization
        # Sample 250 fragments with orbital parameters
        cloud_payload = {
            "run_id": meta.run_id,
            "event_id": event.id,
            "epoch_utc": event.epoch_utc,
            "total_fragments": num_valid_frags,
            "samples": valid_fragments[:300]
        }
        await db.execute(
            "INSERT INTO run_clouds (run_id, event_id, cloud_data_json) VALUES (?, ?, ?)",
            (meta.run_id, event.id, json.dumps(cloud_payload))
        )
        await db.commit()

    return meta
