/**
 * Interactive Scenario Lab API Client & Types
 * Allows hypothetical breakup parameter tuning, real SGP4 screening,
 * mitigation outcome evaluation, and multi-scenario comparison.
 */

const API_BASE =
  (import.meta as any).env?.VITE_API_BASE ||
  (typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? ''
    : 'http://localhost:8000');

export type ScenarioBreakupType = 'collision' | 'explosion' | 'asat_kinetic' | 'custom';

export interface ScenarioLabRequest {
  name: string;
  event_type: ScenarioBreakupType;
  impact_energy_mj: number;
  mass_kg: number;
  altitude_km: number;
  velocity_kms: number;
  inclination_deg: number;
  num_fragments: number;
  propagation_days: number;
  screening_threshold_km: number;
  baseline_threshold_km: number;
  dv_budget_ms: number;
  seed: number;
}

export interface GabbardSamplePoint {
  id: number;
  period_min: number;
  apogee_km: number;
  perigee_km: number;
  dv_ms: number;
  char_length_m: number;
}

export interface ScenarioCloudStats {
  requested_fragments: number;
  valid_orbiting_fragments: number;
  reentered_immediately: number;
  orbital_velocity_kms: number;
  specific_energy_jg: number;
  breakup_regime: 'CATASTROPHIC' | 'NON_CATASTROPHIC' | string;
  dv_median_ms: number;
  dv_p90_ms: number;
  dv_max_ms: number;
  apogee_p90_km: number;
  perigee_p10_km: number;
  inclination_spread_deg: number;
  gabbard_samples: GabbardSamplePoint[];
}

export interface ScenarioSatelliteMitigation {
  norad_id: number;
  name: string;
  orbit_type: string;
  min_distance_km: number;
  tca_utc: string;
  hours_from_epoch: number;
  fragments_in_proximity: number;
  risk_score: number;
  baseline_flagged: boolean;
  threat_tier: string;
  mitigation_status: 'CLEARED' | 'UNPROTECTED' | 'NO_SAFE_BURN' | 'MONITORING' | string;
  dv_needed_ms: number | null;
  recommended_burn_utc: string | null;
  last_safe_burn_utc: string | null;
  risk_reduced: number;
}

export interface ScenarioMitigationSummary {
  dv_budget_ms: number;
  total_dv_used_ms: number;
  active_satellites_screened: number;
  at_risk_count: number;
  critical_count: number;
  high_count: number;
  baseline_flagged_count: number;
  mitigated_count: number;
  unprotected_count: number;
  no_safe_burn_count: number;
  total_risk_score_before: number;
  total_risk_score_after: number;
  total_risk_reduced: number;
  risk_reduction_pct: number;
  mitigation_coverage_pct: number;
}

export interface ScenarioLabResult {
  scenario_id: string;
  created_at_utc: string;
  runtime_seconds: number;
  params: ScenarioLabRequest;
  cloud_stats: ScenarioCloudStats;
  rankings: ScenarioSatelliteMitigation[];
  mitigation_summary: ScenarioMitigationSummary;
  top_threat_name: string | null;
  top_threat_dmin_km: number | null;
  top_threat_risk_score: number;
  disclaimer: string;
}

export interface ScenarioPreset {
  preset_id: string;
  title: string;
  subtitle: string;
  params: ScenarioLabRequest;
}

export const FALLBACK_PRESETS: ScenarioPreset[] = [
  {
    preset_id: 'iss-shell-collision',
    title: 'ISS Corridor Hypervelocity Collision',
    subtitle: '420 km · 51.6° · 1,800 kg · 11.2 km/s · 8,500 MJ',
    params: {
      name: 'ISS Corridor Collision (420 km)',
      event_type: 'collision',
      impact_energy_mj: 8500,
      mass_kg: 1800,
      altitude_km: 420,
      velocity_kms: 11.2,
      inclination_deg: 51.64,
      num_fragments: 350,
      propagation_days: 3,
      screening_threshold_km: 100,
      baseline_threshold_km: 25,
      dv_budget_ms: 4.0,
      seed: 42
    }
  },
  {
    preset_id: 'starlink-shell-explosion',
    title: 'Upper Stage Passivation Explosion',
    subtitle: '550 km · 53.0° · 2,400 kg · 2.8 km/s · 950 MJ',
    params: {
      name: 'Starlink Shell Explosion (550 km)',
      event_type: 'explosion',
      impact_energy_mj: 950,
      mass_kg: 2400,
      altitude_km: 550,
      velocity_kms: 2.8,
      inclination_deg: 53.05,
      num_fragments: 350,
      propagation_days: 3,
      screening_threshold_km: 100,
      baseline_threshold_km: 25,
      dv_budget_ms: 4.0,
      seed: 108
    }
  },
  {
    preset_id: 'sso-asat-intercept',
    title: 'Polar SSO Kinetic ASAT Intercept',
    subtitle: '825 km · 98.4° · 1,100 kg · 14.1 km/s · 15,000 MJ',
    params: {
      name: 'SSO Polar ASAT (825 km)',
      event_type: 'asat_kinetic',
      impact_energy_mj: 15000,
      mass_kg: 1100,
      altitude_km: 825,
      velocity_kms: 14.1,
      inclination_deg: 98.4,
      num_fragments: 400,
      propagation_days: 3,
      screening_threshold_km: 100,
      baseline_threshold_km: 25,
      dv_budget_ms: 4.0,
      seed: 77
    }
  },
  {
    preset_id: 'vleo-drag-limited',
    title: 'VLEO Drag-Limited Breakup',
    subtitle: '280 km · 53.0° · 900 kg · 7.8 km/s · 2,200 MJ',
    params: {
      name: 'VLEO Low-Alt Breakup (280 km)',
      event_type: 'collision',
      impact_energy_mj: 2200,
      mass_kg: 900,
      altitude_km: 280,
      velocity_kms: 7.8,
      inclination_deg: 53.0,
      num_fragments: 300,
      propagation_days: 3,
      screening_threshold_km: 100,
      baseline_threshold_km: 25,
      dv_budget_ms: 4.0,
      seed: 19
    }
  }
];

export async function fetchScenarioPresets(): Promise<ScenarioPreset[]> {
  try {
    const res = await fetch(`${API_BASE}/api/scenario-lab/presets`);
    if (!res.ok) throw new Error('Failed to fetch presets');
    return await res.json();
  } catch {
    return FALLBACK_PRESETS;
  }
}

export async function runScenarioLab(req: ScenarioLabRequest): Promise<ScenarioLabResult> {
  const res = await fetch(`${API_BASE}/api/scenario-lab/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Scenario simulation failed (${res.status})`);
  }
  return await res.json();
}

export function exportComparisonJson(scenarios: ScenarioLabResult[]): void {
  const blob = new Blob([JSON.stringify(scenarios, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `astrea_scenario_comparison_${scenarios.length}runs.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
