const API_BASE =
  (import.meta as any).env?.VITE_API_BASE ||
  (typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? ''
    : 'http://localhost:8000');

export interface HistoricalSummary {
  total_records: number;
  total_catalogued: number;
  total_on_orbit: number;
  total_decayed: number;
  unique_parent_objects: number;
}

export interface HistoricalTopRecord {
  parent_object_id: string;
  parent_norad_id: number | null;
  parent_name: string;
  launch_year: number | null;
  debris_cataloged: number;
  debris_on_orbit: number;
  debris_decayed: number;
  orbit_type: string;
}

export interface OrbitDistribution {
  orbit_type: string;
  record_count: number;
}

export interface LaunchYearRecord {
  launch_year: number;
  record_count: number;
}

export interface HistoricalRecord {
  parent_object_id: string;
  parent_norad_id: number | null;
  parent_name: string;
  parent_object_type: string | null;
  country_code: string | null;
  launch_date: string | null;
  launch_year: number | null;
  launch_site: string | null;
  debris_cataloged: number;
  debris_on_orbit: number;
  debris_decayed: number;
  decay_pct: number | null;
  altitude_km: number | null;
  inclination_deg: number | null;
  orbit_type: string | null;
}

export interface HistoricalAnalytics {
  summary: HistoricalSummary;
  top_records: HistoricalTopRecord[];
  orbit_distribution: OrbitDistribution[];
  launch_year_distribution: LaunchYearRecord[];
}

async function fetchHistorical<T>(endpoint: string): Promise<T> {
  const response = await fetch(`${API_BASE}/api/historical/${endpoint}`);

  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      message || `Historical analytics request failed (${response.status})`
    );
  }

  return response.json();
}

export function fetchHistoricalSummary(): Promise<HistoricalSummary> {
  return fetchHistorical('summary');
}

export function fetchHistoricalTop(
  limit = 10
): Promise<HistoricalTopRecord[]> {
  return fetchHistorical(`top?limit=${limit}`);
}

export function fetchOrbitDistribution(): Promise<OrbitDistribution[]> {
  return fetchHistorical('orbits');
}

export function fetchLaunchYearDistribution(): Promise<LaunchYearRecord[]> {
  return fetchHistorical('launch-years');
}

export function searchHistoricalRecords(
  search = '',
  limit = 50
): Promise<HistoricalRecord[]> {
  return fetchHistorical(
    `records?search=${encodeURIComponent(search)}&limit=${limit}`
  );
}

export function fetchHistoricalAnalytics(): Promise<HistoricalAnalytics> {
  return fetchHistorical('analytics');
}
