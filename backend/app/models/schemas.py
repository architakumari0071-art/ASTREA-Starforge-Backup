from __future__ import annotations
from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class BreakupType(str, Enum):
    EXPLOSION = "explosion"
    COLLISION = "collision"
    ASAT_KINETIC = "asat_kinetic"
    CUSTOM = "custom"

class BreakupEvent(BaseModel):
    id: str
    name: str
    year: int
    norad_id: int
    intl_designator: str
    event_type: BreakupType
    epoch_utc: str
    altitude_km: float
    inclination_deg: float
    estimated_mass_kg: float
    parent_tle_line1: str
    parent_tle_line2: str
    default_fragments: int = 1500
    description: str
    is_historical: bool = True
    is_custom: bool = False

class CustomEventCreate(BaseModel):
    name: str
    parent_norad_id: Optional[int] = None
    epoch_utc: str
    event_type: BreakupType = BreakupType.EXPLOSION
    estimated_mass_kg: float = 1200.0
    num_fragments: int = Field(default=500, ge=50, le=5000)
    parent_tle_line1: Optional[str] = None
    parent_tle_line2: Optional[str] = None
    description: Optional[str] = "User-defined custom breakup event"

class RunStatus(str, Enum):
    PENDING = "pending"
    SIMULATING = "simulating"
    PROPAGATING = "propagating"
    SCREENING = "screening"
    COMPLETED = "completed"
    FAILED = "failed"

class RunParams(BaseModel):
    event_id: str
    num_fragments: int = Field(default=1000, ge=50, le=5000)
    propagation_days: int = Field(default=5, ge=1, le=10)
    time_step_seconds: int = Field(default=60, ge=30, le=300)
    baseline_threshold_km: float = Field(default=25.0, ge=5.0, le=100.0)
    screening_threshold_km: float = Field(default=100.0, ge=20.0, le=250.0)

class RunMetadata(BaseModel):
    run_id: str
    event_id: str
    status: RunStatus
    created_at_utc: str
    completed_at_utc: Optional[str] = None
    duration_seconds: Optional[float] = None
    fragment_count: int
    active_satellites_screened: int
    at_risk_count: int
    baseline_flagged_count: int
    params: RunParams
    model_used: str = "NASA Standard Breakup Model (SBM 2001)"
    is_standin: bool = False
    disclaimer: str = "Illustrative simulation output. Not for operational decision-making."

class SatelliteRiskScore(BaseModel):
    rank: int
    norad_id: int
    name: str
    intl_designator: Optional[str] = None
    orbit_type: str  # LEO, SSO, MEO, GEO
    min_distance_km: float
    tca_utc: str
    hours_from_epoch: float
    fragments_in_proximity: int
    risk_score: float  # 0 to 100
    baseline_flagged: bool  # True if within baseline threshold
    threat_tier: str  # CRITICAL, HIGH, MODERATE, NOMINAL
    # Decision Clock & Ensemble confidence additions
    threat_probability: Optional[float] = None  # Fraction of ensemble runs with d_min < 25km (0.0 to 1.0)
    d_min_median: Optional[float] = None
    d_min_p90: Optional[float] = None
    ensemble_runs: Optional[int] = None
    ensemble_threat_count: Optional[int] = None
    last_safe_burn_utc: Optional[str] = None
    recommended_burn_utc: Optional[str] = None
    dv_cost_ms: Optional[float] = None
    # ML Breakup-Risk Classifier & Anomaly Detector enrichments
    breakup_probability_90d: Optional[float] = None
    ml_risk_level: Optional[str] = None
    anomaly_score: Optional[float] = None
    anomaly_flag: Optional[bool] = None
    top_reasons: Optional[List[str]] = None
    shap_contributions: Optional[List[Dict[str, Any]]] = None
    adr_priority_score: Optional[float] = None
    model_available: Optional[bool] = None

class DecisionClockPoint(BaseModel):
    lead_hours: float
    min_dv_ms: float

class DecisionClockRequest(BaseModel):
    norad_id: int
    target: str = Field(default="dmin_25km", description="'pc_1e-5' or 'dmin_25km'")
    run_id: Optional[str] = None
    event_id: Optional[str] = None
    annual_budget_ms: float = Field(default=15.0, description="Annual station-keeping budget in m/s")

class DecisionClockResponse(BaseModel):
    norad_id: int
    satellite_name: str
    target: str
    tca_utc: str
    curve: List[DecisionClockPoint]
    last_safe_burn_utc: Optional[str] = None
    recommended_burn_utc: Optional[str] = None
    recommended_burn_hours: Optional[float] = None
    dv_cost_ms: Optional[float] = None
    annual_budget_pct: Optional[float] = None
    point_of_no_return_utc: Optional[str] = None
    point_of_no_return_hours: Optional[float] = None
    is_feasible: bool = True
    disclaimer: str = "Illustrative maneuver calculation. Not for operational flight dynamics."

class TriageRequest(BaseModel):
    dv_budget_ms: float = Field(..., ge=0.0, description="Total fleet delta-v budget in m/s")
    run_id: Optional[str] = None
    event_id: Optional[str] = None
    target: str = Field(default="dmin_25km", description="'pc_1e-5' or 'dmin_25km'")
    annual_budget_ms: float = Field(default=15.0, description="Annual budget per satellite in m/s")

class TriageSatellite(BaseModel):
    norad_id: int
    name: str
    orbit_type: str
    risk_score: float
    min_distance_km: float
    dv_cost_ms: float
    risk_reduced: float
    efficiency: float  # Risk reduction per m/s
    burn_time_utc: str
    burn_hours: float
    target_cleared: bool = True

class TriageUnprotectedSatellite(BaseModel):
    norad_id: int
    name: str
    orbit_type: str
    risk_score: float
    min_distance_km: float
    dv_needed_ms: Optional[float] = None
    reason: str

class TriageResponse(BaseModel):
    dv_budget_ms: float
    total_dv_used_ms: float
    total_risk_reduced: float
    fleet_count: int
    selected: List[TriageSatellite]
    unprotected: List[TriageUnprotectedSatellite]
    generated_at_utc: str

class PlainLanguageBrief(BaseModel):
    norad_id: int
    satellite_name: str
    rank: int
    risk_score: float
    threat_tier: str
    min_distance_km: float
    tca_utc: str
    hours_from_breakup: float
    fragment_density: int
    baseline_status: str
    operational_posture: str
    brief_text: str
    generated_at_utc: str
    disclaimer: str

class CopilotMessage(BaseModel):
    role: str
    content: str

class CopilotChatRequest(BaseModel):
    messages: List[CopilotMessage]
    event_id: Optional[str] = None


# ----------------------------------------------------------------------
# Interactive Scenario Lab Schemas
# ----------------------------------------------------------------------

class ScenarioLabRequest(BaseModel):
    name: str = Field(default="Hypothetical LEO Breakup", min_length=1, max_length=120)
    event_type: BreakupType = BreakupType.COLLISION
    impact_energy_mj: float = Field(default=5000.0, ge=1.0, le=200000.0)
    mass_kg: float = Field(default=1500.0, ge=10.0, le=50000.0)
    altitude_km: float = Field(default=520.0, ge=180.0, le=2000.0)
    velocity_kms: float = Field(default=10.0, ge=0.1, le=20.0)
    inclination_deg: float = Field(default=53.0, ge=0.0, le=120.0)
    num_fragments: int = Field(default=350, ge=50, le=2000)
    propagation_days: int = Field(default=3, ge=1, le=7)
    screening_threshold_km: float = Field(default=100.0, ge=25.0, le=250.0)
    baseline_threshold_km: float = Field(default=25.0, ge=5.0, le=100.0)
    dv_budget_ms: float = Field(default=5.0, ge=0.1, le=50.0)
    seed: int = Field(default=42, ge=1, le=999999)

class GabbardSamplePoint(BaseModel):
    id: int
    period_min: float
    apogee_km: float
    perigee_km: float
    dv_ms: float
    char_length_m: float

class ScenarioCloudStats(BaseModel):
    requested_fragments: int
    valid_orbiting_fragments: int
    reentered_immediately: int
    orbital_velocity_kms: float
    specific_energy_jg: float
    breakup_regime: str  # "CATASTROPHIC" | "NON_CATASTROPHIC"
    dv_median_ms: float
    dv_p90_ms: float
    dv_max_ms: float
    apogee_p90_km: float
    perigee_p10_km: float
    inclination_spread_deg: float
    gabbard_samples: List[GabbardSamplePoint]

class ScenarioSatelliteMitigation(BaseModel):
    norad_id: int
    name: str
    orbit_type: str
    min_distance_km: float
    tca_utc: str
    hours_from_epoch: float
    fragments_in_proximity: int
    risk_score: float
    baseline_flagged: bool
    threat_tier: str
    mitigation_status: str  # "CLEARED" | "UNPROTECTED" | "NO_SAFE_BURN" | "MONITORING"
    dv_needed_ms: Optional[float] = None
    recommended_burn_utc: Optional[str] = None
    last_safe_burn_utc: Optional[str] = None
    risk_reduced: float = 0.0

class ScenarioMitigationSummary(BaseModel):
    dv_budget_ms: float
    total_dv_used_ms: float
    active_satellites_screened: int
    at_risk_count: int
    critical_count: int
    high_count: int
    baseline_flagged_count: int
    mitigated_count: int
    unprotected_count: int
    no_safe_burn_count: int
    total_risk_score_before: float
    total_risk_score_after: float
    total_risk_reduced: float
    risk_reduction_pct: float
    mitigation_coverage_pct: float

class ScenarioLabResult(BaseModel):
    scenario_id: str
    created_at_utc: str
    runtime_seconds: float
    params: ScenarioLabRequest
    cloud_stats: ScenarioCloudStats
    rankings: List[ScenarioSatelliteMitigation]
    mitigation_summary: ScenarioMitigationSummary
    top_threat_name: Optional[str] = None
    top_threat_dmin_km: Optional[float] = None
    top_threat_risk_score: float = 0.0
    disclaimer: str = "Hypothetical Scenario Lab simulation output. Decision support only; not an operational flight-safety tool."

class ScenarioPreset(BaseModel):
    preset_id: str
    title: str
    subtitle: str
    params: ScenarioLabRequest


# ----------------------------------------------------------------------
# ML Risk & Anomaly Detection Schemas
# ----------------------------------------------------------------------

class ShapContribution(BaseModel):
    feature: str
    label: str
    value: float
    shap_value: float

class ObjectRiskResponse(BaseModel):
    norad_id: int
    name: str
    breakup_probability_90d: float
    risk_level: str  # "low" | "medium" | "high" | "critical"
    anomaly_score: float
    anomaly_flag: bool
    top_reasons: List[str]
    shap_contributions: List[ShapContribution] = Field(default_factory=list)
    adr_priority_score: float = 0.0
    mass_kg: float = 1000.0
    shell_density: int = 1
    altitude_km: float = 500.0
    inclination: float = 53.0
    object_type: str = "PAYLOAD"
    model_version: str
    model_available: bool = True

class TopRiskObjectsResponse(BaseModel):
    count: int
    sort_by: str = "risk"
    model_version: str
    model_available: bool
    cached: bool = False
    objects: List[ObjectRiskResponse]

class ModelCardResponse(BaseModel):
    model_available: bool
    model_version: str
    metrics: Dict[str, Any]
    dataset_meta: Dict[str, Any]
    data_sources: List[str]
    limitations: str





