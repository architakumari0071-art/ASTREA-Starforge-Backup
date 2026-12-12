/**
 * Frontend REST API client and telemetry utilities for Orbital Debris Breakup Risk Monitor.
 */

export interface BreakupEvent {
  id: string;
  name: string;
  year: number;
  norad_id: number;
  intl_designator: string;
  event_type: string;
  epoch_utc: string;
  altitude_km: number;
  inclination_deg: number;
  estimated_mass_kg: number;
  parent_tle_line1: string;
  parent_tle_line2: string;
  default_fragments: number;
  estimated_fragments?: number;
  description: string;
  is_historical: boolean;
  is_custom: boolean;
}

export interface RunMetadata {
  run_id: string;
  event_id: string;
  status: string;
  created_at_utc: string;
  completed_at_utc: string | null;
  duration_seconds: number | null;
  fragment_count: number;
  active_satellites_screened: number;
  at_risk_count: number;
  baseline_flagged_count: number;
  model_used: string;
  is_standin: boolean;
  disclaimer: string;
}

export interface SatelliteRiskScore {
  rank: number;
  norad_id: number;
  name: string;
  intl_designator?: string;
  orbit_type: string;
  min_distance_km: number;
  tca_utc: string;
  hours_from_epoch: number;
  fragments_in_proximity: number;
  risk_score: number;
  baseline_flagged: boolean;
  threat_tier: string;
  threat_probability?: number;
  d_min_median?: number;
  d_min_p90?: number;
  ensemble_runs?: number;
  ensemble_threat_count?: number;
  last_safe_burn_utc?: string | null;
  recommended_burn_utc?: string | null;
  dv_cost_ms?: number | null;
  breakup_probability_90d?: number;
  ml_risk_level?: 'low' | 'medium' | 'high' | 'critical' | string;
  anomaly_score?: number;
  anomaly_flag?: boolean;
  top_reasons?: string[];
  shap_contributions?: { feature: string; label: string; value: number; shap_value: number }[];
  adr_priority_score?: number;
  model_available?: boolean;
}

export interface DecisionClockPoint {
  lead_hours: number;
  min_dv_ms: number;
}

export interface DecisionClockResponse {
  norad_id: number;
  satellite_name: string;
  target: string;
  tca_utc: string;
  curve: DecisionClockPoint[];
  last_safe_burn_utc: string | null;
  recommended_burn_utc: string | null;
  recommended_burn_hours?: number | null;
  dv_cost_ms: number | null;
  annual_budget_pct?: number | null;
  point_of_no_return_utc: string | null;
  point_of_no_return_hours?: number | null;
  is_feasible: boolean;
  disclaimer: string;
}

export interface TriageSatellite {
  norad_id: number;
  name: string;
  orbit_type: string;
  risk_score: number;
  min_distance_km: number;
  dv_cost_ms: number;
  risk_reduced: number;
  efficiency: number;
  burn_time_utc: string;
  burn_hours: number;
  target_cleared: boolean;
}

export interface TriageUnprotectedSatellite {
  norad_id: number;
  name: string;
  orbit_type: string;
  risk_score: number;
  min_distance_km: number;
  dv_needed_ms: number | null;
  reason: string;
}

export interface TriageResponse {
  dv_budget_ms: number;
  total_dv_used_ms: number;
  total_risk_reduced: number;
  fleet_count: number;
  selected: TriageSatellite[];
  unprotected: TriageUnprotectedSatellite[];
  generated_at_utc: string;
}

export interface PlainLanguageBrief {
  norad_id: number;
  satellite_name: string;
  rank: number;
  risk_score: number;
  threat_tier: string;
  min_distance_km: number;
  tca_utc: string;
  hours_from_breakup: number;
  fragment_density: number;
  baseline_status: string;
  operational_posture: string;
  brief_text: string;
  generated_at_utc: string;
  disclaimer: string;
}

const API_BASE = (import.meta as any).env?.VITE_API_BASE || (
  typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1"
    ? ""
    : "http://localhost:8000"
);

export async function fetchEvents(): Promise<BreakupEvent[]> {
  try {
    const res = await fetch(`${API_BASE}/events`);
    if (!res.ok) throw new Error("Failed to fetch events from backend");
    return await res.json();
  } catch (err) {
    console.warn("Backend unavailable, using local event seed:", err);
    return [
      {
        id: "cosmos-1408",
        name: "COSMOS 1408",
        year: 2021,
        norad_id: 13552,
        intl_designator: "1982-092A",
        event_type: "asat_kinetic",
        epoch_utc: "2021-11-15T02:50:00Z",
        altitude_km: 485.0,
        inclination_deg: 82.57,
        estimated_mass_kg: 1750.0,
        parent_tle_line1: "1 13552U 82092A   21319.26189950  .00000411  00000-0  18239-4 0  9997",
        parent_tle_line2: "2 13552  82.5694 191.1398 0039757 325.7516  34.1953 15.30825310168393",
        default_fragments: 1500,
        description: "Russian electronic intelligence satellite destroyed in ASAT missile test.",
        is_historical: true,
        is_custom: false
      },
      {
        id: "fengyun-1c",
        name: "FENGYUN 1C",
        year: 2007,
        norad_id: 25730,
        intl_designator: "1999-025A",
        event_type: "asat_kinetic",
        epoch_utc: "2007-01-11T22:28:00Z",
        altitude_km: 865.0,
        inclination_deg: 98.62,
        estimated_mass_kg: 958.0,
        parent_tle_line1: "1 25730U 99025A   07010.91689815  .00000095  00000-0  34416-4 0  7827",
        parent_tle_line2: "2 25730  98.6186 114.7352 0015509 253.2524 106.6780 14.10398603395984",
        default_fragments: 2200,
        description: "Chinese meteorological satellite destroyed in kinetic ASAT intercept.",
        is_historical: true,
        is_custom: false
      }
    ];
  }
}

export async function executeRun(
  eventId: string,
  numFragments: number = 500,
  propagationDays: number = 5,
  baselineKm: number = 25.0
): Promise<RunMetadata> {
  const res = await fetch(`${API_BASE}/events/${eventId}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event_id: eventId,
      num_fragments: numFragments,
      propagation_days: propagationDays,
      time_step_seconds: 60,
      baseline_threshold_km: baselineKm,
      screening_threshold_km: 100.0
    })
  });
  if (!res.ok) throw new Error("Failed to execute run on backend");
  return await res.json();
}

export async function fetchRankings(runId: string, limit: number = 100): Promise<SatelliteRiskScore[]> {
  const res = await fetch(`${API_BASE}/runs/${runId}/ranking?limit=${limit}`);
  if (!res.ok) throw new Error("Failed to fetch rankings");
  return await res.json();
}

export async function fetchCloud(runId: string): Promise<any> {
  const res = await fetch(`${API_BASE}/runs/${runId}/cloud`);
  if (!res.ok) throw new Error("Failed to fetch debris cloud");
  return await res.json();
}

export async function fetchBrief(runId: string, noradId: number): Promise<PlainLanguageBrief> {
  const res = await fetch(`${API_BASE}/runs/${runId}/satellites/${noradId}/brief`);
  if (!res.ok) throw new Error("Failed to fetch satellite brief");
  return await res.json();
}

export async function createCustomEvent(payload: {
  name: string;
  parent_norad_id?: number;
  epoch_utc: string;
  estimated_mass_kg: number;
  num_fragments: number;
  description?: string;
}): Promise<BreakupEvent> {
  const res = await fetch(`${API_BASE}/events/custom`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error("Failed to create custom event");
  return await res.json();
}

export async function deleteCustomEvent(eventId: string): Promise<{ deleted_id: string; status: string }> {
  const res = await fetch(`${API_BASE}/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE"
  });
  if (!res.ok) {
    let msg = "Failed to remove custom breakup event";
    try {
      const body = await res.json();
      if (body?.detail) msg = body.detail;
    } catch {
      // ignore non-json body
    }
    throw new Error(msg);
  }
  return await res.json();
}

// --------------------------------------------------------------------------
// Export & Telemetry Download Utilities
// --------------------------------------------------------------------------
export function exportRankingsCSV(rankings: SatelliteRiskScore[], eventName: string) {
  const headers = [
    "Rank",
    "NORAD_ID",
    "Satellite_Name",
    "Intl_Designator",
    "Orbit_Type",
    "Min_Distance_KM",
    "TCA_UTC",
    "Hours_From_Epoch",
    "Proximity_Fragments",
    "Risk_Score",
    "Baseline_Flagged",
    "Threat_Tier"
  ];

  const rows = rankings.map((r) => [
    r.rank,
    r.norad_id,
    `"${r.name}"`,
    r.intl_designator || "N/A",
    r.orbit_type,
    r.min_distance_km,
    r.tca_utc,
    r.hours_from_epoch,
    r.fragments_in_proximity,
    r.risk_score,
    r.baseline_flagged ? "TRUE" : "FALSE",
    r.threat_tier
  ]);

  const csvContent = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `conjunction_ranking_${eventName.toLowerCase().replace(/\s+/g, "_")}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function fetchDecisionClock(
  noradId: number,
  target: 'dmin_25km' | 'pc_1e-5' = 'dmin_25km',
  runId?: string,
  annualBudgetMs: number = 15.0
): Promise<DecisionClockResponse> {
  const url = `${API_BASE}/api/decision-clock`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      norad_id: noradId,
      target,
      run_id: runId,
      annual_budget_ms: annualBudgetMs
    })
  });
  if (!res.ok) {
    // Try fallback without /api prefix
    const resFallback = await fetch(`${API_BASE}/decision-clock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        norad_id: noradId,
        target,
        run_id: runId,
        annual_budget_ms: annualBudgetMs
      })
    });
    if (!resFallback.ok) {
      throw new Error(`Failed to calculate Decision Clock for satellite ${noradId}`);
    }
    return await resFallback.json();
  }
  return await res.json();
}

export async function fetchFleetTriage(
  dvBudgetMs: number,
  runId?: string,
  target: 'dmin_25km' | 'pc_1e-5' = 'dmin_25km',
  annualBudgetMs: number = 15.0
): Promise<TriageResponse> {
  const url = `${API_BASE}/api/triage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dv_budget_ms: dvBudgetMs,
      run_id: runId,
      target,
      annual_budget_ms: annualBudgetMs
    })
  });
  if (!res.ok) {
    const resFallback = await fetch(`${API_BASE}/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dv_budget_ms: dvBudgetMs,
        run_id: runId,
        target,
        annual_budget_ms: annualBudgetMs
      })
    });
    if (!resFallback.ok) {
      throw new Error(`Failed to calculate Fleet Triage with budget ${dvBudgetMs} m/s`);
    }
    return await resFallback.json();
  }
  return await res.json();
}


export function exportBriefText(brief: PlainLanguageBrief) {
  const blob = new Blob([brief.brief_text], { type: "text/plain;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `brief_NORAD_${brief.norad_id}.txt`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

