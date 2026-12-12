from __future__ import annotations
import math
import time
import uuid
import numpy as np
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from sgp4.api import Satrec

from ..models.schemas import (
    BreakupType,
    ScenarioLabRequest,
    ScenarioLabResult,
    ScenarioCloudStats,
    GabbardSamplePoint,
    ScenarioSatelliteMitigation,
    ScenarioMitigationSummary,
    ScenarioPreset,
)
from ..models.breakup import NASABreakupModel
from ..models.sgp4_converter import (
    MU_EARTH,
    R_EARTH_KM,
    cartesian_to_keplerian,
    create_fragment_satrec,
    propagate_satrec,
)
from ..pipeline.screener import screen_active_satellites
from ..pipeline.decision_clock import compute_decision_clock_data, compute_fleet_triage
from ..core.celestrak import ACTIVE_SATELLITES_SEED

# Representative additional operational assets across LEO / SSO / VLEO corridors
# so Scenario Lab screening responds meaningfully across 250 km - 1,300 km altitudes.
SCENARIO_LAB_EXTENDED_CATALOG = [
    {"name": "CSS (TIANHE)", "norad_id": 48274, "orbit_type": "LEO", "alt_km": 390.0, "inc_deg": 41.47, "raan_deg": 118.0, "u_deg": 18.0},
    {"name": "HST (HUBBLE)", "norad_id": 20580, "orbit_type": "LEO", "alt_km": 528.0, "inc_deg": 28.47, "raan_deg": 122.0, "u_deg": 5.0},
    {"name": "STARLINK-31696", "norad_id": 59435, "orbit_type": "LEO", "alt_km": 550.0, "inc_deg": 53.05, "raan_deg": 120.5, "u_deg": 12.0},
    {"name": "STARLINK-4421", "norad_id": 53112, "orbit_type": "LEO", "alt_km": 540.0, "inc_deg": 53.20, "raan_deg": 119.0, "u_deg": 340.0},
    {"name": "ICEYE-X48", "norad_id": 62140, "orbit_type": "SSO", "alt_km": 570.0, "inc_deg": 97.40, "raan_deg": 121.0, "u_deg": 8.0},
    {"name": "NOAA-20", "norad_id": 43013, "orbit_type": "SSO", "alt_km": 824.0, "inc_deg": 98.74, "raan_deg": 120.0, "u_deg": 355.0},
    {"name": "METOP-C", "norad_id": 43689, "orbit_type": "SSO", "alt_km": 817.0, "inc_deg": 98.70, "raan_deg": 123.0, "u_deg": 22.0},
    {"name": "COSMOS-2550", "norad_id": 49044, "orbit_type": "SSO", "alt_km": 720.0, "inc_deg": 98.20, "raan_deg": 118.5, "u_deg": 14.0},
    {"name": "SWOT", "norad_id": 54754, "orbit_type": "LEO", "alt_km": 891.0, "inc_deg": 77.60, "raan_deg": 121.5, "u_deg": 10.0},
    {"name": "JASON-3", "norad_id": 41240, "orbit_type": "LEO", "alt_km": 1336.0, "inc_deg": 66.04, "raan_deg": 120.0, "u_deg": 350.0},
    {"name": "ONEWEB-0412", "norad_id": 51634, "orbit_type": "LEO", "alt_km": 1200.0, "inc_deg": 87.90, "raan_deg": 120.0, "u_deg": 6.0},
    {"name": "GRACE-FO 1", "norad_id": 43476, "orbit_type": "LEO", "alt_km": 490.0, "inc_deg": 89.00, "raan_deg": 119.5, "u_deg": 356.0},
    {"name": "CRYOSAT-2", "norad_id": 36508, "orbit_type": "LEO", "alt_km": 717.0, "inc_deg": 92.00, "raan_deg": 120.2, "u_deg": 16.0},
    {"name": "CAPELLA-14", "norad_id": 59445, "orbit_type": "LEO", "alt_km": 505.0, "inc_deg": 45.00, "raan_deg": 121.0, "u_deg": 4.0},
    {"name": "VLEO-TESTSAT", "norad_id": 58101, "orbit_type": "LEO", "alt_km": 310.0, "inc_deg": 53.00, "raan_deg": 120.0, "u_deg": 358.0},
]

# In-memory store for quick scenario listing & comparison (persisted per session)
_SCENARIO_STORE: Dict[str, ScenarioLabResult] = {}


def get_scenario_presets() -> List[ScenarioPreset]:
    return [
        ScenarioPreset(
            preset_id="iss-shell-collision",
            title="ISS Corridor Hypervelocity Collision",
            subtitle="420 km · 51.6° · 1,800 kg · 11.2 km/s · 8,500 MJ",
            params=ScenarioLabRequest(
                name="ISS Corridor Collision (420 km)",
                event_type=BreakupType.COLLISION,
                impact_energy_mj=8500.0,
                mass_kg=1800.0,
                altitude_km=420.0,
                velocity_kms=11.2,
                inclination_deg=51.64,
                num_fragments=350,
                propagation_days=3,
                dv_budget_ms=4.0,
                seed=42,
            ),
        ),
        ScenarioPreset(
            preset_id="starlink-shell-explosion",
            title="Upper Stage Passivation Explosion",
            subtitle="550 km · 53.0° · 2,400 kg · 2.8 km/s · 950 MJ",
            params=ScenarioLabRequest(
                name="Starlink Shell Explosion (550 km)",
                event_type=BreakupType.EXPLOSION,
                impact_energy_mj=950.0,
                mass_kg=2400.0,
                altitude_km=550.0,
                velocity_kms=2.8,
                inclination_deg=53.05,
                num_fragments=350,
                propagation_days=3,
                dv_budget_ms=4.0,
                seed=108,
            ),
        ),
        ScenarioPreset(
            preset_id="sso-asat-intercept",
            title="Polar SSO Kinetic ASAT Intercept",
            subtitle="825 km · 98.4° · 1,100 kg · 14.1 km/s · 15,000 MJ",
            params=ScenarioLabRequest(
                name="SSO Polar ASAT (825 km)",
                event_type=BreakupType.ASAT_KINETIC,
                impact_energy_mj=15000.0,
                mass_kg=1100.0,
                altitude_km=825.0,
                velocity_kms=14.1,
                inclination_deg=98.4,
                num_fragments=400,
                propagation_days=3,
                dv_budget_ms=4.0,
                seed=77,
            ),
        ),
        ScenarioPreset(
            preset_id="vleo-drag-limited",
            title="VLEO Drag-Limited Breakup",
            subtitle="280 km · 53.0° · 900 kg · 7.8 km/s · 2,200 MJ",
            params=ScenarioLabRequest(
                name="VLEO Low-Alt Breakup (280 km)",
                event_type=BreakupType.COLLISION,
                impact_energy_mj=2200.0,
                mass_kg=900.0,
                altitude_km=280.0,
                velocity_kms=7.8,
                inclination_deg=53.0,
                num_fragments=300,
                propagation_days=3,
                dv_budget_ms=4.0,
                seed=19,
            ),
        ),
    ]


def _circular_eci_state(
    altitude_km: float,
    inclination_deg: float,
    raan_deg: float = 120.0,
    arg_lat_deg: float = 0.0
) -> tuple[np.ndarray, np.ndarray, float]:
    """Constructs Cartesian ECI (r, v) state for a circular orbit at (alt, inc, raan, u)."""
    r_mag = R_EARTH_KM + altitude_km
    v_orb = math.sqrt(MU_EARTH / r_mag)

    inc = math.radians(inclination_deg)
    raan = math.radians(raan_deg)
    u = math.radians(arg_lat_deg)

    # Position in perifocal / node-aligned frame transformed to ECI
    cos_o, sin_o = math.cos(raan), math.sin(raan)
    cos_i, sin_i = math.cos(inc), math.sin(inc)
    cos_u, sin_u = math.cos(u), math.sin(u)

    rx = r_mag * (cos_o * cos_u - sin_o * sin_u * cos_i)
    ry = r_mag * (sin_o * cos_u + cos_o * sin_u * cos_i)
    rz = r_mag * (sin_u * sin_i)

    vx = v_orb * (-cos_o * sin_u - sin_o * cos_u * cos_i)
    vy = v_orb * (-sin_o * sin_u + cos_o * cos_u * cos_i)
    vz = v_orb * (cos_u * sin_i)

    return (
        np.array([rx, ry, rz], dtype=np.float64),
        np.array([vx, vy, vz], dtype=np.float64),
        v_orb,
    )


def _build_synchronized_active_catalog(epoch_dt: datetime) -> List[Dict[str, Any]]:
    """
    Builds synchronized Satrec instances at epoch_dt for both the core active seeds
    and extended orbital shell assets so hypothetical altitudes/inclinations intersect cleanly.
    """
    catalog: List[Dict[str, Any]] = []
    seen_ids = set()

    # 1. Core active seed TLEs anchored cleanly to epoch_dt
    for sat in ACTIVE_SATELLITES_SEED:
        try:
            raw_satrec = Satrec.twoline2rv(sat["line1"], sat["line2"])
            err, r, v = raw_satrec.sgp4(raw_satrec.jdsatepoch, raw_satrec.jdsatepochF)
            if err != 0 or r is None:
                continue
            kep = cartesian_to_keplerian(np.array(r, dtype=np.float64), np.array(v, dtype=np.float64))
            if kep is None:
                continue
            nid = int(sat["norad_id"])
            seen_ids.add(nid)
            synced = create_fragment_satrec(kep, satnum=nid, bstar=1e-4, epoch=epoch_dt)
            catalog.append({
                "norad_id": nid,
                "name": sat["name"],
                "intl_designator": sat.get("intl_designator", "SEED"),
                "orbit_type": sat.get("orbit_type", "LEO"),
                "satrec": synced,
            })
        except Exception:
            continue

    # 2. Extended orbital shell catalog
    for item in SCENARIO_LAB_EXTENDED_CATALOG:
        nid = int(item["norad_id"])
        if nid in seen_ids:
            continue
        r_vec, v_vec, _ = _circular_eci_state(
            altitude_km=item["alt_km"],
            inclination_deg=item["inc_deg"],
            raan_deg=item["raan_deg"],
            arg_lat_deg=item["u_deg"],
        )
        kep = cartesian_to_keplerian(r_vec, v_vec)
        if kep is None:
            continue
        synced = create_fragment_satrec(kep, satnum=nid, bstar=1e-4, epoch=epoch_dt)
        seen_ids.add(nid)
        catalog.append({
            "norad_id": nid,
            "name": item["name"],
            "intl_designator": f"CAT-{nid}",
            "orbit_type": item["orbit_type"],
            "satrec": synced,
        })

    return catalog


def run_hypothetical_scenario(req: ScenarioLabRequest) -> ScenarioLabResult:
    """
    Executes end-to-end hypothetical breakup generation, SGP4 propagation,
    cKDTree proximity screening, risk ranking, and fleet mitigation simulation.
    """
    t0 = time.time()
    scenario_id = f"lab-{uuid.uuid4().hex[:8]}"
    epoch_dt = datetime.now(timezone.utc).replace(microsecond=0)
    created_at_utc = epoch_dt.isoformat().replace("+00:00", "Z")

    # 1. Construct parent ECI state at chosen altitude and inclination (RAAN=120 deg nominal corridor)
    parent_r, parent_v, orb_vel_kms = _circular_eci_state(
        altitude_km=req.altitude_km,
        inclination_deg=req.inclination_deg,
        raan_deg=120.0,
        arg_lat_deg=0.0,
    )

    # Specific Energy-to-Mass Ratio (J/g): 1 MJ / 1 kg = 1,000 J/g
    specific_energy_jg = round((req.impact_energy_mj * 1000.0) / max(req.mass_kg, 1.0), 2)
    breakup_regime = "CATASTROPHIC" if specific_energy_jg >= 40.0 else "NON_CATASTROPHIC"

    # 2. Simulate Fragment Cloud via Physics-Coupled NASA SBM
    model = NASABreakupModel(min_char_length_m=0.05, seed=req.seed)
    raw_fragments = model.simulate(
        parent_r_eci_km=parent_r,
        parent_v_eci_kms=parent_v,
        mass_kg=req.mass_kg,
        num_fragments=req.num_fragments,
        event_type=req.event_type,
        impact_energy_mj=req.impact_energy_mj,
        velocity_kms=req.velocity_kms,
    )

    # 3. Convert Fragments to SGP4 Satrecs & Collect Gabbard / Cloud Statistics
    fragment_satrecs: List[Satrec] = []
    reentered_count = 0
    dv_list_ms: List[float] = []
    apogees_km: List[float] = []
    perigees_km: List[float] = []
    incs_deg: List[float] = []
    gabbard_samples: List[GabbardSamplePoint] = []

    for frag in raw_fragments:
        r_frag = np.array(frag.pos_eci_km, dtype=np.float64)
        v_frag = np.array(frag.vel_eci_kms, dtype=np.float64)
        dv_ms = frag.delta_v_mag_kms * 1000.0
        dv_list_ms.append(dv_ms)

        kep = cartesian_to_keplerian(r_frag, v_frag)
        if kep is None:
            reentered_count += 1
            continue

        bstar = 0.5 * 0.157 * 2.2 * frag.area_to_mass / R_EARTH_KM
        bstar = float(np.clip(bstar, 1e-6, 0.05))
        satrec = create_fragment_satrec(
            keplerian=kep,
            satnum=95000 + frag.id,
            bstar=bstar,
            epoch=epoch_dt,
        )
        fragment_satrecs.append(satrec)

        apogee_km = kep["a_km"] * (1.0 + kep["e"]) - R_EARTH_KM
        perigee_km = kep["perigee_altitude_km"]
        period_min = 1440.0 / max(kep["mean_motion_rev_day"], 0.1)
        inc_d = math.degrees(kep["inc_rad"])

        apogees_km.append(apogee_km)
        perigees_km.append(perigee_km)
        incs_deg.append(inc_d)

        if len(gabbard_samples) < 200:
            gabbard_samples.append(
                GabbardSamplePoint(
                    id=frag.id,
                    period_min=round(period_min, 2),
                    apogee_km=round(min(apogee_km, 4500.0), 1),
                    perigee_km=round(perigee_km, 1),
                    dv_ms=round(dv_ms, 1),
                    char_length_m=frag.char_length_m,
                )
            )

    valid_count = len(fragment_satrecs)

    # 4. SGP4 Multi-Day Propagation Grid (90 time steps across propagation_days for fast interactive turn-around)
    num_steps = 90
    total_seconds = req.propagation_days * 86400.0
    effective_step_sec = total_seconds / num_steps
    time_minutes = np.array([i * (effective_step_sec / 60.0) for i in range(num_steps)], dtype=np.float64)

    frag_trajectories = np.zeros((valid_count, num_steps, 3), dtype=np.float32)
    for i, satrec in enumerate(fragment_satrecs):
        for k, t_min in enumerate(time_minutes):
            ok, pos = propagate_satrec(satrec, float(t_min))
            if ok and pos is not None:
                frag_trajectories[i, k, :] = pos
            else:
                frag_trajectories[i, k, :] = frag_trajectories[i, max(0, k - 1), :]

    # 5. Propagate Synchronized Active Catalog
    catalog = _build_synchronized_active_catalog(epoch_dt)
    sat_trajectories: Dict[int, Dict[str, Any]] = {}
    for sat in catalog:
        pos_k = np.zeros((num_steps, 3), dtype=np.float32)
        valid_sat = True
        for k, t_min in enumerate(time_minutes):
            ok, pos = propagate_satrec(sat["satrec"], float(t_min))
            if ok and pos is not None:
                pos_k[k, :] = pos
            else:
                if k == 0:
                    valid_sat = False
                    break
                pos_k[k, :] = pos_k[k - 1, :]
        if valid_sat:
            sat_trajectories[sat["norad_id"]] = {
                "name": sat["name"],
                "intl": sat["intl_designator"],
                "orbit": sat["orbit_type"],
                "positions": pos_k,
            }

    # 6. Screen & Rank with cKDTree / Vectorized NumPy
    if valid_count > 0 and sat_trajectories:
        ranked_raw = screen_active_satellites(
            sat_trajectories=sat_trajectories,
            frag_trajectories=frag_trajectories,
            time_step_seconds=effective_step_sec,
            epoch_datetime=epoch_dt,
            screening_threshold_km=req.screening_threshold_km,
            baseline_threshold_km=req.baseline_threshold_km,
        )
    else:
        ranked_raw = []

    # 7. Evaluate Mitigation Outcomes (Decision Clock + Fleet Triage under dv_budget_ms)
    triage_resp = compute_fleet_triage(
        at_risk_satellites=ranked_raw,
        dv_budget_ms=req.dv_budget_ms,
        target="dmin_25km",
        annual_budget_ms=15.0,
    )

    selected_map = {s.norad_id: s for s in triage_resp.selected}
    unprotected_map = {s.norad_id: s for s in triage_resp.unprotected}

    mitigation_rankings: List[ScenarioSatelliteMitigation] = []
    critical_count = 0
    high_count = 0
    no_safe_burn_count = 0

    for row in ranked_raw:
        nid = row["norad_id"]
        if row["threat_tier"] == "CRITICAL":
            critical_count += 1
        elif row["threat_tier"] == "HIGH":
            high_count += 1

        clock = compute_decision_clock_data(
            norad_id=nid,
            satellite_name=row["name"],
            target="dmin_25km",
            min_distance_km=float(row["min_distance_km"]),
            tca_utc=row["tca_utc"],
            hours_from_epoch=float(row["hours_from_epoch"]),
            annual_budget_ms=15.0,
        )

        if nid in selected_map:
            sel = selected_map[nid]
            m_status = "CLEARED"
            dv_needed = sel.dv_cost_ms
            risk_red = sel.risk_reduced
        elif nid in unprotected_map:
            unp = unprotected_map[nid]
            if not clock.is_feasible:
                m_status = "NO_SAFE_BURN"
                no_safe_burn_count += 1
            else:
                m_status = "UNPROTECTED"
            dv_needed = unp.dv_needed_ms
            risk_red = 0.0
        else:
            m_status = "MONITORING" if row["min_distance_km"] < 25.0 else "CLEARED"
            dv_needed = clock.dv_cost_ms
            risk_red = 0.0

        mitigation_rankings.append(
            ScenarioSatelliteMitigation(
                norad_id=nid,
                name=row["name"],
                orbit_type=row["orbit_type"],
                min_distance_km=row["min_distance_km"],
                tca_utc=row["tca_utc"],
                hours_from_epoch=row["hours_from_epoch"],
                fragments_in_proximity=row["fragments_in_proximity"],
                risk_score=row["risk_score"],
                baseline_flagged=row["baseline_flagged"],
                threat_tier=row["threat_tier"],
                mitigation_status=m_status,
                dv_needed_ms=dv_needed,
                recommended_burn_utc=clock.recommended_burn_utc,
                last_safe_burn_utc=clock.last_safe_burn_utc,
                risk_reduced=round(risk_red, 2),
            )
        )

    at_risk_list = [r for r in ranked_raw if r["min_distance_km"] < 25.0 or r["risk_score"] >= 25.0]
    total_risk_before = round(sum(float(r["risk_score"]) for r in at_risk_list), 2)
    total_risk_reduced = round(triage_resp.total_risk_reduced, 2)
    total_risk_after = round(max(0.0, total_risk_before - total_risk_reduced), 2)
    risk_reduction_pct = (
        round((total_risk_reduced / total_risk_before) * 100.0, 1)
        if total_risk_before > 0
        else 100.0
    )

    need_mitigation_total = len(triage_resp.selected) + len(triage_resp.unprotected)
    mitigation_coverage_pct = (
        round((len(triage_resp.selected) / need_mitigation_total) * 100.0, 1)
        if need_mitigation_total > 0
        else 100.0
    )

    cloud_stats = ScenarioCloudStats(
        requested_fragments=req.num_fragments,
        valid_orbiting_fragments=valid_count,
        reentered_immediately=reentered_count,
        orbital_velocity_kms=round(orb_vel_kms, 3),
        specific_energy_jg=specific_energy_jg,
        breakup_regime=breakup_regime,
        dv_median_ms=round(float(np.median(dv_list_ms)), 1) if dv_list_ms else 0.0,
        dv_p90_ms=round(float(np.percentile(dv_list_ms, 90)), 1) if dv_list_ms else 0.0,
        dv_max_ms=round(float(max(dv_list_ms)), 1) if dv_list_ms else 0.0,
        apogee_p90_km=round(float(np.percentile(apogees_km, 90)), 1) if apogees_km else req.altitude_km,
        perigee_p10_km=round(float(np.percentile(perigees_km, 10)), 1) if perigees_km else 120.0,
        inclination_spread_deg=round(float(max(incs_deg) - min(incs_deg)), 2) if incs_deg else 0.0,
        gabbard_samples=gabbard_samples,
    )

    mitigation_summary = ScenarioMitigationSummary(
        dv_budget_ms=req.dv_budget_ms,
        total_dv_used_ms=triage_resp.total_dv_used_ms,
        active_satellites_screened=len(sat_trajectories),
        at_risk_count=len(at_risk_list),
        critical_count=critical_count,
        high_count=high_count,
        baseline_flagged_count=len([r for r in ranked_raw if r["baseline_flagged"]]),
        mitigated_count=len(triage_resp.selected),
        unprotected_count=len(triage_resp.unprotected),
        no_safe_burn_count=no_safe_burn_count,
        total_risk_score_before=total_risk_before,
        total_risk_score_after=total_risk_after,
        total_risk_reduced=total_risk_reduced,
        risk_reduction_pct=risk_reduction_pct,
        mitigation_coverage_pct=mitigation_coverage_pct,
    )

    top_sat = mitigation_rankings[0] if mitigation_rankings else None
    runtime_sec = round(time.time() - t0, 3)

    result = ScenarioLabResult(
        scenario_id=scenario_id,
        created_at_utc=created_at_utc,
        runtime_seconds=runtime_sec,
        params=req,
        cloud_stats=cloud_stats,
        rankings=mitigation_rankings,
        mitigation_summary=mitigation_summary,
        top_threat_name=top_sat.name if top_sat else None,
        top_threat_dmin_km=top_sat.min_distance_km if top_sat else None,
        top_threat_risk_score=top_sat.risk_score if top_sat else 0.0,
    )

    _SCENARIO_STORE[scenario_id] = result
    return result


def list_stored_scenarios() -> List[ScenarioLabResult]:
    return list(reversed(list(_SCENARIO_STORE.values())))
