from __future__ import annotations
from datetime import datetime, timezone
from typing import Dict, Any
from ..models.schemas import PlainLanguageBrief

BRIEF_TEMPLATE = """OPERATIONAL CONJUNCTION BRIEF // ORBITAL DEBRIS MONITOR
TARGET: {satellite_name} (NORAD {norad_id} · {intl_designator})
ORBITAL REGIME: {orbit_type}
CONJUNCTION WINDOW: {tca_utc} (T + {hours_from_epoch}h post-breakup)

ASSESSMENT:
- Closest Approach Distance: {min_distance_km:.2f} km
- Fragment Cloud Encounters: {fragments_in_proximity} cataloged fragments within 100 km screening shell
- Risk Score: {risk_score:.1f} / 100 ({threat_tier} PRIORITY)
- Baseline Threshold Comparison: {baseline_status}

OPERATIONAL RECOMMENDATION:
{operational_posture}

CAVEAT:
This brief is automatically computed from SGP4 mean element propagation and NASA Standard Breakup Model fragment distributions. Illustrative simulation output; not certified for real-world collision avoidance maneuver execution without calibrated covariance screening."""

def generate_plain_language_brief(
    sat_risk: Dict[str, Any],
    baseline_threshold_km: float = 25.0
) -> PlainLanguageBrief:
    threat_tier = sat_risk["threat_tier"]
    min_dist = sat_risk["min_distance_km"]
    num_enc = sat_risk["fragments_in_proximity"]

    if sat_risk["baseline_flagged"]:
        baseline_status = f"FLAGGED (within {baseline_threshold_km} km baseline rule)"
    else:
        baseline_status = f"CLEAR (outside {baseline_threshold_km} km baseline rule)"

    # Formulate deterministic operational posture
    if threat_tier == "CRITICAL":
        posture = "IMMEDIATE MANEUVER EVALUATION. High conjunction risk with fragment cloud core. Verify sensor tasking with 18th SDS and assess radial/in-track burn options."
    elif threat_tier == "HIGH":
        posture = "ELEVATED CONJUNCTION WATCH. Orbit intersects fragment dispersion shell. Monitor nodal regression and prepare contingency thruster arming 24 hours prior to TCA."
    elif threat_tier == "MODERATE":
        posture = "ROUTINE TRACKING. Fragment cloud passes within monitoring perimeter. Maintain telemetry logging and re-screen at next TLE refresh epoch."
    else:
        posture = "NOMINAL OPERATIONAL STATUS. Safe clearance margin observed across multi-day screening window."

    brief_text = BRIEF_TEMPLATE.format(
        satellite_name=sat_risk["name"],
        norad_id=sat_risk["norad_id"],
        intl_designator=sat_risk.get("intl_designator", "N/A"),
        orbit_type=sat_risk["orbit_type"],
        tca_utc=sat_risk["tca_utc"],
        hours_from_epoch=sat_risk["hours_from_epoch"],
        min_distance_km=min_dist,
        fragments_in_proximity=num_enc,
        risk_score=sat_risk["risk_score"],
        threat_tier=threat_tier,
        baseline_status=baseline_status,
        operational_posture=posture
    )

    return PlainLanguageBrief(
        norad_id=sat_risk["norad_id"],
        satellite_name=sat_risk["name"],
        rank=sat_risk["rank"],
        risk_score=sat_risk["risk_score"],
        threat_tier=threat_tier,
        min_distance_km=min_dist,
        tca_utc=sat_risk["tca_utc"],
        hours_from_breakup=sat_risk["hours_from_epoch"],
        fragment_density=num_enc,
        baseline_status=baseline_status,
        operational_posture=posture,
        brief_text=brief_text,
        generated_at_utc=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        disclaimer="Illustrative simulation output. Not for operational decision-making."
    )

