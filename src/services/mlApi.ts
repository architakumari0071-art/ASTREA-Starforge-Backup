/**
 * Frontend API client & TypeScript types for Astrea ML Risk Engine:
 * - XGBoost 90-day breakup classifier + SHAP explanations
 * - IsolationForest TLE anomaly detector
 * - Model Card metadata
 */

const API_BASE =
  (import.meta as any).env?.VITE_API_BASE ||
  (typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? ''
    : 'http://localhost:8000');

export interface ShapContribution {
  feature: string;
  label: string;
  value: number;
  shap_value: number;
}

export interface ObjectRiskResponse {
  norad_id: number;
  name: string;
  breakup_probability_90d: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical' | string;
  anomaly_score: number;
  anomaly_flag: boolean;
  top_reasons: string[];
  shap_contributions: ShapContribution[];
  adr_priority_score: number;
  mass_kg: number;
  shell_density: number;
  altitude_km: number;
  inclination: number;
  object_type: string;
  model_version: string;
  model_available: boolean;
}

export interface TopRiskObjectsResponse {
  count: number;
  sort_by: string;
  model_version: string;
  model_available: boolean;
  cached: boolean;
  objects: ObjectRiskResponse[];
}

export interface ModelCardResponse {
  model_available: boolean;
  model_version: string;
  metrics: {
    model_version?: string;
    trained_at_utc?: string;
    split_strategy?: string;
    train_date_range?: { min: string; max: string };
    test_date_range?: { min: string; max: string };
    train_rows?: number;
    test_rows?: number;
    train_positives?: number;
    train_negatives?: number;
    test_positives?: number;
    test_negatives?: number;
    scale_pos_weight?: number;
    pr_auc?: number;
    roc_auc?: number;
    recall_at_top_5pct?: number;
    chosen_threshold?: number;
    confusion_matrix?: {
      labels: string[];
      matrix: number[][];
      tn: number;
      fp: number;
      fn: number;
      tp: number;
    };
    anomaly_detector?: {
      algorithm: string;
      trained_on: string;
      test_flagged_gt_0_8: number;
    };
    features?: string[];
    global_shap_importance?: { feature: string; mean_abs_shap: number }[];
  };
  dataset_meta: {
    dataset_mode?: string;
    reduced?: boolean;
    source_note?: string;
    total_rows?: number;
    positive_rows?: number;
    negative_rows?: number;
    positive_rate?: number;
    unique_objects?: number;
    breakup_events_in_csv?: number;
    date_range?: { min: string; max: string };
  };
  data_sources: string[];
  limitations: string;
}

export async function fetchObjectRisk(noradId: number): Promise<ObjectRiskResponse> {
  const res = await fetch(`${API_BASE}/api/risk/${noradId}`);
  if (!res.ok) {
    throw new Error(`Failed to load ML risk for NORAD ${noradId}`);
  }
  return await res.json();
}

export async function fetchTopRiskObjects(
  limit: number = 20,
  sortBy: 'risk' | 'anomaly' | 'adr' = 'risk'
): Promise<TopRiskObjectsResponse> {
  const res = await fetch(`${API_BASE}/api/risk/top?limit=${limit}&sort_by=${sortBy}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch top ML risk objects (${res.status})`);
  }
  return await res.json();
}

export async function fetchModelCard(): Promise<ModelCardResponse> {
  const res = await fetch(`${API_BASE}/api/model-card`);
  if (!res.ok) {
    throw new Error(`Failed to fetch model card (${res.status})`);
  }
  return await res.json();
}
