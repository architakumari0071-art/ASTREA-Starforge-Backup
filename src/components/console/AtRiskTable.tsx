import { useState, useMemo, useEffect, type FC } from 'react';
import { SatelliteRiskScore, exportRankingsCSV } from '../../services/api';
import { fetchTopRiskObjects, ObjectRiskResponse } from '../../services/mlApi';
import { AlertWebhookModal } from './AlertWebhookModal';
import { WhyRiskModal } from './WhyRiskModal';

interface AtRiskTableProps {
  rankings: SatelliteRiskScore[];
  selectedNoradId: number | null;
  onSelectSatellite: (noradId: number) => void;
  baselineThresholdKm?: number;
  eventName?: string;
}

export const AtRiskTable: FC<AtRiskTableProps> = ({
  rankings,
  selectedNoradId,
  onSelectSatellite,
  baselineThresholdKm = 25.0,
  eventName = "Breakup_Event"
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MODERATE'>('ALL');
  const [baselineFilter, setBaselineFilter] = useState<'ALL' | 'FLAGGED' | 'CLEAR'>('ALL');
  const [constellationFilter, setConstellationFilter] = useState<string>('ALL');
  const [isWebhookModalOpen, setIsWebhookModalOpen] = useState(false);
  const [now, setNow] = useState<number>(Date.now());

  // ML risk cache hydrated from /api/risk/top for live breakup probability & anomaly flags
  const [mlRiskMap, setMlRiskMap] = useState<Record<number, ObjectRiskResponse>>({});
  const [mlLoading, setMlLoading] = useState<boolean>(false);
  const [mlError, setMlError] = useState<string | null>(null);
  const [whyTarget, setWhyTarget] = useState<{ noradId: number; name: string; initial?: ObjectRiskResponse | null } | null>(null);

  useEffect(() => {
    let active = true;
    setMlLoading(true);
    setMlError(null);
    fetchTopRiskObjects(40, 'risk')
      .then((res) => {
        if (!active) return;
        const map: Record<number, ObjectRiskResponse> = {};
        for (const obj of res.objects || []) {
          map[obj.norad_id] = obj;
        }
        setMlRiskMap(map);
      })
      .catch((err) => {
        if (active) setMlError(err.message || 'ML risk service unavailable');
      })
      .finally(() => {
        if (active) setMlLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep live countdown updated every 10 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Filter rankings according to search and dropdowns
  const filteredRankings = useMemo(() => {
    return rankings.filter((sat) => {
      // Search
      const matchSearch =
        sat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sat.norad_id.toString().includes(searchQuery);
      if (!matchSearch) return false;

      // Tier
      if (tierFilter !== 'ALL' && sat.threat_tier !== tierFilter) return false;

      // Baseline
      if (baselineFilter === 'FLAGGED' && !sat.baseline_flagged) return false;
      if (baselineFilter === 'CLEAR' && sat.baseline_flagged) return false;

      // Constellation
      if (constellationFilter === 'STARLINK' && !sat.name.toUpperCase().includes('STARLINK')) return false;
      if (constellationFilter === 'ONEWEB' && !sat.name.toUpperCase().includes('ONEWEB')) return false;
      if (constellationFilter === 'ISS' && !sat.name.toUpperCase().includes('ISS')) return false;
      if (constellationFilter === 'SSO' && sat.orbit_type !== 'SSO') return false;

      return true;
    });
  }, [rankings, searchQuery, tierFilter, baselineFilter, constellationFilter]);

  // Format "Decide In" countdown to last_safe_burn_utc
  const getDecideInInfo = (sat: SatelliteRiskScore) => {
    if (!sat.last_safe_burn_utc) {
      // If min distance is already above baseline threshold or no safe burn exists
      if (sat.min_distance_km > baselineThresholdKm) {
        return { text: "CLEAR", colorClass: "text-[#10B981] bg-[#10B981]/15 border-[#10B981]/30" };
      }
      return { text: "NO SAFE BURN", colorClass: "text-[#E23821] bg-[#E23821]/20 border-[#E23821]/40 font-bold tracking-tight" };
    }

    const burnMs = new Date(sat.last_safe_burn_utc).getTime();
    const diffMs = burnMs - now;

    if (diffMs <= 0) {
      return { text: "NO SAFE BURN", colorClass: "text-[#E23821] bg-[#E23821]/20 border-[#E23821]/40 font-bold" };
    }

    const totalHours = diffMs / (1000 * 60 * 60);
    const h = Math.floor(totalHours);
    const m = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    const formatted = `${h}h ${m.toString().padStart(2, '0')}m`;

    if (totalHours > 12) {
      // > 12h: Green
      return { text: formatted, colorClass: "text-[#10B981] bg-[#10B981]/15 border-[#10B981]/30 font-semibold" };
    } else if (totalHours >= 3) {
      // 3-12h: Amber
      return { text: formatted, colorClass: "text-[#E5AC44] bg-[#E5AC44]/15 border-[#E5AC44]/30 font-semibold" };
    } else {
      // < 3h: Red
      return { text: formatted, colorClass: "text-[#E23821] bg-[#E23821]/20 border-[#E23821]/40 font-bold animate-pulse" };
    }
  };

  return (
    <div className="bg-[#081224]/85 backdrop-blur-xl border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.7)] rounded-xl flex flex-col h-full max-h-[500px] overflow-hidden">
      {/* Header bar */}
      <div className="p-3.5 border-b border-white/[0.08] flex items-center justify-between bg-[#0A162C]/70">
        <div>
          <h3 className="font-display font-extrabold text-sm text-[#F8FAFC] flex items-center gap-2">
            <span>RANKED AT-RISK SATELLITES</span>
            <span className="text-[10px] font-mono text-[#E23821] px-2 py-0.5 bg-[#E23821]/15 border border-[#E23821]/30 rounded-xs font-bold">
              {filteredRankings.length} / {rankings.length} CANDIDATES
            </span>
          </h3>
          <p className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-wider mt-0.5">
            cKDTree Screening vs Baseline ({baselineThresholdKm} km) · Decision Clock Enabled
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5">
          {rankings.length > 0 && (
            <button
              onClick={() => setIsWebhookModalOpen(true)}
              title="Configure Slack / PagerDuty webhook dispatch"
              className="
                px-2.5 py-1 bg-[#101D36] hover:bg-[#162A4E] border border-white/15
                text-[#E23821] font-mono text-[10px] font-bold uppercase rounded-xs cursor-pointer transition-colors
                flex items-center gap-1.5 shadow-sm
              "
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#E23821] animate-ping" />
              <span>ALERTS</span>
            </button>
          )}

          {rankings.length > 0 && (
            <button
              onClick={() => exportRankingsCSV(filteredRankings, eventName)}
              title="Download CSV table"
              className="
                px-2.5 py-1 bg-[#101D36] hover:bg-[#162A4E] border border-white/15
                text-[#E5AC44] font-mono text-[10px] font-bold uppercase rounded-xs cursor-pointer transition-colors
                flex items-center gap-1.5 shadow-sm
              "
            >
              <span>📥</span>
              <span>CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-2.5 bg-[#060D1E]/60 border-b border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px]">
        {/* Search */}
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search name / NORAD..."
          className="col-span-2 sm:col-span-1 bg-[#101D36] border border-white/10 text-[#F8FAFC] px-2.5 py-1 rounded-xs focus:outline-none focus:border-[#38bdf8] placeholder:text-[#64748B]"
        />

        {/* Constellation Selector */}
        <select
          value={constellationFilter}
          onChange={(e) => setConstellationFilter(e.target.value)}
          className="bg-[#101D36] border border-white/10 text-[#F8FAFC] px-2 py-1 rounded-xs focus:outline-none focus:border-[#38bdf8] cursor-pointer"
        >
          <option value="ALL">Fleet: ALL</option>
          <option value="STARLINK">Starlink</option>
          <option value="ONEWEB">OneWeb</option>
          <option value="ISS">ISS / Stations</option>
          <option value="SSO">SSO / EO</option>
        </select>

        {/* Threat Tier Selector */}
        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as any)}
          className="bg-[#101D36] border border-white/10 text-[#F8FAFC] px-2 py-1 rounded-xs focus:outline-none focus:border-[#38bdf8] cursor-pointer"
        >
          <option value="ALL">Tier: ALL</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MODERATE">Moderate</option>
        </select>

        {/* Baseline Flag Selector */}
        <select
          value={baselineFilter}
          onChange={(e) => setBaselineFilter(e.target.value as any)}
          className="bg-[#12233F] border border-[#223554] text-[#F4F1EA] px-1.5 py-1 rounded-xs focus:outline-none focus:border-[#D95247] cursor-pointer"
        >
          <option value="ALL">Baseline: ALL</option>
          <option value="FLAGGED">Flagged (&le;25km)</option>
          <option value="CLEAR">Clear (&gt;25km)</option>
        </select>
      </div>

      {/* Table Column Subheaders */}
      <div className="px-3 py-1.5 bg-[#09152C]/90 border-b border-white/[0.04] text-[9px] font-mono text-[#64748B] flex items-center justify-between uppercase tracking-wider">
        <div className="flex items-center gap-2">
          <span>RANK & VEHICLE</span>
          {mlLoading && <span className="text-[#38bdf8]">· ML SCORING...</span>}
          {mlError && <span className="text-[#E5AC44]">· HEURISTIC</span>}
        </div>
        <div className="flex items-center gap-3 text-right">
          <span className="w-16 text-center">DECIDE IN</span>
          <span className="w-16 text-right">CONF</span>
          <span className="w-14 text-right">MISS</span>
          <span className="w-24 text-center">ML RISK SCORE</span>
        </div>
      </div>

      {/* Scrollable Rows Table */}
      <div className="overflow-y-auto flex-1 divide-y divide-[#16233B]">
        {filteredRankings.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-[#7A8293]">
            {rankings.length === 0
              ? 'No simulation runs yet. Click "RUN PIPELINE" to screen satellites.'
              : 'No satellites match the active filter criteria.'}
          </div>
        ) : (
          filteredRankings.slice(0, 100).map((sat) => {
            const isSelected = selectedNoradId === sat.norad_id;
            const decideIn = getDecideInInfo(sat);
            const threatProb = sat.threat_probability !== undefined
              ? sat.threat_probability
              : Math.min(1.0, Math.max(0.05, sat.risk_score / 100));
            const threatRuns = sat.ensemble_threat_count !== undefined
              ? sat.ensemble_threat_count
              : Math.round(threatProb * 20);
            const totalRuns = sat.ensemble_runs || 20;

            const cachedMl = mlRiskMap[sat.norad_id];
            const breakupProb =
              sat.breakup_probability_90d !== undefined
                ? sat.breakup_probability_90d
                : cachedMl?.breakup_probability_90d ?? Math.min(0.95, Math.max(0.02, sat.risk_score / 120));
            const mlLevel = (
              sat.ml_risk_level ||
              cachedMl?.risk_level ||
              (breakupProb >= 0.7 ? 'critical' : breakupProb >= 0.4 ? 'high' : breakupProb >= 0.15 ? 'medium' : 'low')
            ).toUpperCase();
            const isAnomalous = Boolean(sat.anomaly_flag ?? cachedMl?.anomaly_flag);

            const chipColor =
              mlLevel === 'CRITICAL'
                ? 'bg-[#D95247] text-[#F4F1EA] border-[#E23821]'
                : mlLevel === 'HIGH'
                ? 'bg-[#DCAC58] text-[#1B1F2A] border-[#E5AC44]'
                : mlLevel === 'MEDIUM'
                ? 'bg-[#0284C7]/25 text-[#38bdf8] border-[#38bdf8]/40'
                : 'bg-[#10B981]/20 text-[#10B981] border-[#10B981]/30';

            return (
              <div
                key={sat.norad_id}
                onClick={() => onSelectSatellite(sat.norad_id)}
                className={`
                  p-3 cursor-pointer transition-colors flex items-center justify-between gap-2
                  ${isSelected
                    ? "bg-[#162540] border-l-4 border-l-[#D95247]"
                    : "hover:bg-[#122038]"
                  }
                `}
              >
                {/* Left: Rank & Satellite Name */}
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-bold text-[#D95247] w-6 flex-shrink-0">
                    #{sat.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-display font-bold text-xs text-[#F4F1EA] truncate">
                        {sat.name}
                      </span>
                      {isAnomalous && (
                        <span className="px-1.5 py-0.5 rounded-xs font-mono text-[8px] font-bold uppercase bg-[#E23821]/25 border border-[#E23821] text-[#FCA5A5] animate-pulse">
                          Anomaly detected
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[9px] text-[#A9AEBB] block truncate">
                      NORAD {sat.norad_id} · {sat.orbit_type}
                    </span>
                  </div>
                </div>

                {/* Right Columns: Decide In, Confidence, Miss Dist, ML Risk Score + Why Button */}
                <div className="flex items-center gap-2.5 flex-shrink-0 text-right">
                  {/* Decide In Countdown Column */}
                  <div className="w-16 text-center">
                    <span className={`px-1 py-0.5 rounded-xs font-mono text-[9px] border inline-block ${decideIn.colorClass}`}>
                      {decideIn.text}
                    </span>
                  </div>

                  {/* Confidence Column: fraction + bar */}
                  <div className="w-16 flex flex-col items-end gap-1">
                    <span className="font-mono text-[9px] text-[#94A3B8]">
                      {threatRuns}/{totalRuns}
                    </span>
                    <div className="w-12 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          threatProb > 0.7
                            ? "bg-[#E23821]"
                            : threatProb > 0.3
                            ? "bg-[#E5AC44]"
                            : "bg-[#10B981]"
                        }`}
                        style={{ width: `${Math.min(100, Math.max(8, threatProb * 100))}%` }}
                      />
                    </div>
                  </div>

                  {/* Min Distance & TCA */}
                  <div className="w-14 text-right">
                    <span className="font-display font-bold text-xs text-[#F4F1EA] block">
                      {sat.min_distance_km} km
                    </span>
                    <span className="font-mono text-[9px] text-[#A9AEBB]">
                      T+{sat.hours_from_epoch}h
                    </span>
                  </div>

                  {/* Learned ML Risk Chip + % + Why this score button */}
                  <div className="w-24 flex flex-col items-end gap-1">
                    <span className={`px-1.5 py-0.5 font-mono text-[9px] font-bold rounded-xs border whitespace-nowrap ${chipColor}`}>
                      {mlLevel} {(breakupProb * 100).toFixed(1)}%
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setWhyTarget({
                          noradId: sat.norad_id,
                          name: sat.name,
                          initial: cachedMl || (sat.top_reasons ? {
                            norad_id: sat.norad_id,
                            name: sat.name,
                            breakup_probability_90d: breakupProb,
                            risk_level: mlLevel.toLowerCase(),
                            anomaly_score: sat.anomaly_score ?? 0.2,
                            anomaly_flag: isAnomalous,
                            top_reasons: sat.top_reasons || [],
                            shap_contributions: sat.shap_contributions || [],
                            adr_priority_score: sat.adr_priority_score ?? 0,
                            mass_kg: 1200,
                            shell_density: 1,
                            altitude_km: 550,
                            inclination: 53,
                            object_type: 'PAYLOAD',
                            model_version: 'astrea-xgb-if-v1.0',
                            model_available: sat.model_available ?? true
                          } : null)
                        });
                      }}
                      className="font-mono text-[9px] text-[#38bdf8] hover:text-white underline decoration-[#38bdf8]/40 cursor-pointer"
                    >
                      Why this score?
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Webhook Dispatch Modal */}
      <AlertWebhookModal
        isOpen={isWebhookModalOpen}
        onClose={() => setIsWebhookModalOpen(false)}
        topRiskSatellites={filteredRankings}
      />

      {/* SHAP "Why this score" Modal */}
      <WhyRiskModal
        noradId={whyTarget?.noradId ?? null}
        satelliteName={whyTarget?.name}
        initialRisk={whyTarget?.initial}
        onClose={() => setWhyTarget(null)}
      />
    </div>
  );
};

