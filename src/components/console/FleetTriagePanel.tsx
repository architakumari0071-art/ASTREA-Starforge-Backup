import { useState, useEffect, type FC } from 'react';
import { fetchFleetTriage, TriageResponse, TriageSatellite, TriageUnprotectedSatellite } from '../../services/api';

interface FleetTriagePanelProps {
  runId?: string;
  onJumpToBurnTime?: (burnHours: number) => void;
  baselineThresholdKm?: number;
}

export const FleetTriagePanel: FC<FleetTriagePanelProps> = ({
  runId,
  onJumpToBurnTime,
  baselineThresholdKm = 25.0
}) => {
  const [dvBudget, setDvBudget] = useState<number>(2.0);
  const [target, setTarget] = useState<'dmin_25km' | 'pc_1e-5'>('dmin_25km');
  const [triageData, setTriageData] = useState<TriageResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'selected' | 'unprotected'>('selected');

  const runOptimization = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFleetTriage(dvBudget, runId, target, 15.0);
      setTriageData(data);
    } catch (err: any) {
      console.error('Triage optimization error:', err);
      setError(err.message || 'Failed to optimize fleet allocation');
    } finally {
      setLoading(false);
    }
  };

  // Run initial triage when runId or initial mount occurs
  useEffect(() => {
    runOptimization();
  }, [runId]);

  const budgetUsedPct = triageData
    ? Math.min(100, Math.round((triageData.total_dv_used_ms / Math.max(0.1, triageData.dv_budget_ms)) * 100))
    : 0;

  return (
    <div className="bg-[#081224]/85 backdrop-blur-xl border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.7)] rounded-xl flex flex-col overflow-hidden">
      {/* Header bar */}
      <div className="p-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-[#0A162C]/70">
        <div>
          <h3 className="font-display font-extrabold text-sm text-[#F8FAFC] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
            <span>FLEET TRIAGE OPTIMIZER</span>
            <span className="text-[10px] font-mono text-[#38bdf8] px-2 py-0.5 bg-[#38bdf8]/15 border border-[#38bdf8]/30 rounded-xs font-bold">
              GREEDY KNAPSACK
            </span>
          </h3>
          <p className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-wider mt-0.5">
            Optimal along-track burn allocation by max Pc reduction per m/s Δv
          </p>
        </div>

        {/* Δv Budget input & Optimize button */}
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <div className="flex items-center gap-1.5 bg-[#050B16] px-2.5 py-1 rounded-xs border border-white/10">
            <span className="text-[#94A3B8] font-bold">BUDGET:</span>
            <input
              type="number"
              min={0.1}
              max={100}
              step={0.5}
              value={dvBudget}
              onChange={(e) => setDvBudget(Math.max(0.1, parseFloat(e.target.value) || 1.0))}
              className="w-14 px-1.5 py-0.5 bg-[#101D36] text-[#F8FAFC] border border-white/20 rounded-xs text-center font-bold focus:outline-none focus:border-[#38bdf8]"
            />
            <span className="text-[#64748B]">m/s</span>
          </div>

          <button
            onClick={runOptimization}
            disabled={loading}
            className="
              px-3.5 py-1 bg-gradient-to-r from-[#0284c7] to-[#38bdf8] hover:from-[#38bdf8] hover:to-[#0284c7]
              disabled:opacity-50 text-[#070B16] font-bold uppercase rounded-xs transition-all cursor-pointer
              shadow-[0_0_12px_rgba(56,189,248,0.4)] flex items-center gap-1.5
            "
          >
            {loading ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full border-2 border-[#070B16] border-t-transparent animate-spin" />
                <span>OPTIMIZING...</span>
              </>
            ) : (
              <>
                <span>⚡</span>
                <span>OPTIMIZE</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Target Strategy & Mode Selector */}
      <div className="px-3.5 py-2 bg-[#060D1E]/60 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
        <div className="flex items-center gap-2">
          <span className="text-[#94A3B8]">CLEARANCE TARGET:</span>
          <div className="flex items-center gap-1 bg-[#09152C] p-0.5 rounded-xs border border-white/10">
            <button
              onClick={() => setTarget('dmin_25km')}
              className={`px-2 py-0.5 rounded-2xs cursor-pointer transition-colors ${
                target === 'dmin_25km'
                  ? 'bg-[#38bdf8] text-[#070B16] font-bold shadow-xs'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              d_min &ge; {baselineThresholdKm} km
            </button>
            <button
              onClick={() => setTarget('pc_1e-5')}
              className={`px-2 py-0.5 rounded-2xs cursor-pointer transition-colors ${
                target === 'pc_1e-5'
                  ? 'bg-[#38bdf8] text-[#070B16] font-bold shadow-xs'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Pc &le; 10⁻⁵
            </button>
          </div>
        </div>

        {/* Tab switch between Protected and Unprotected */}
        {triageData && (
          <div className="flex items-center gap-1 bg-[#09152C] p-0.5 rounded-xs border border-white/10">
            <button
              onClick={() => setActiveTab('selected')}
              className={`px-2.5 py-0.5 rounded-2xs cursor-pointer transition-colors ${
                activeTab === 'selected'
                  ? 'bg-[#10B981] text-[#070B16] font-bold shadow-xs'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              PROTECTED ({triageData.selected.length})
            </button>
            <button
              onClick={() => setActiveTab('unprotected')}
              className={`px-2.5 py-0.5 rounded-2xs cursor-pointer transition-colors ${
                activeTab === 'unprotected'
                  ? 'bg-[#E23821] text-white font-bold shadow-xs'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              UNPROTECTED ({triageData.unprotected.length})
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards: Budget used, Risk Reduced, Fleet coverage */}
      {triageData && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-[#070E1E]/80 border-b border-white/[0.06] text-[10px] font-mono">
          {/* Δv Used */}
          <div className="p-2 bg-[#0C1933] border border-white/10 rounded-xs">
            <span className="text-[#94A3B8] block text-[9px] uppercase">Δv BUDGET USED</span>
            <span className="text-base font-bold text-[#38bdf8] block my-0.5">
              {triageData.total_dv_used_ms.toFixed(2)} <span className="text-xs text-[#94A3B8]">/ {triageData.dv_budget_ms.toFixed(1)} m/s</span>
            </span>
            <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  budgetUsedPct > 90 ? 'bg-[#E23821]' : budgetUsedPct > 60 ? 'bg-[#E5AC44]' : 'bg-[#10B981]'
                }`}
                style={{ width: `${budgetUsedPct}%` }}
              />
            </div>
          </div>

          {/* Risk Reduced */}
          <div className="p-2 bg-[#0C1933] border border-white/10 rounded-xs">
            <span className="text-[#94A3B8] block text-[9px] uppercase">TOTAL RISK MITIGATED</span>
            <span className="text-base font-bold text-[#10B981] block my-0.5">
              +{triageData.total_risk_reduced.toFixed(1)} <span className="text-xs text-[#94A3B8]">pts</span>
            </span>
            <span className="text-[9px] text-[#94A3B8]">Greedy optimal reduction</span>
          </div>

          {/* Protected Count */}
          <div className="p-2 bg-[#0C1933] border border-white/10 rounded-xs">
            <span className="text-[#94A3B8] block text-[9px] uppercase">VEHICLES CLEARED</span>
            <span className="text-base font-bold text-[#10B981] block my-0.5">
              {triageData.selected.length} <span className="text-xs text-[#94A3B8]">satellites</span>
            </span>
            <span className="text-[9px] text-[#10B981] font-semibold">Targets cleared to safe orbit</span>
          </div>

          {/* Unprotected Count */}
          <div className="p-2 bg-[#0C1933] border border-white/10 rounded-xs">
            <span className="text-[#94A3B8] block text-[9px] uppercase">LEFT UNPROTECTED</span>
            <span className={`text-base font-bold block my-0.5 ${triageData.unprotected.length > 0 ? 'text-[#E23821]' : 'text-[#10B981]'}`}>
              {triageData.unprotected.length} <span className="text-xs text-[#94A3B8]">satellites</span>
            </span>
            <span className="text-[9px] text-[#94A3B8]">
              {triageData.unprotected.length > 0 ? 'Require budget expansion' : 'All at-risk sats cleared'}
            </span>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="p-4 m-3 bg-[#E23821]/15 border border-[#E23821]/30 rounded-xs text-[#E23821] font-mono text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
          <button
            onClick={runOptimization}
            className="px-2.5 py-1 bg-[#E23821] text-white font-bold rounded-2xs text-[10px] cursor-pointer hover:bg-[#B91C1C]"
          >
            RETRY
          </button>
        </div>
      )}

      {/* Main List Container */}
      <div className="overflow-y-auto max-h-[320px] divide-y divide-white/[0.06]">
        {loading ? (
          <div className="p-8 text-center text-xs font-mono text-[#94A3B8] flex flex-col items-center justify-center">
            <div className="w-6 h-6 border-2 border-[#38bdf8] border-t-transparent rounded-full animate-spin mb-3" />
            <span>SOLVING MULTI-SATELLITE TRIAGE KNAPSACK...</span>
          </div>
        ) : !triageData ? (
          <div className="p-8 text-center text-xs font-mono text-[#64748B]">
            Click "OPTIMIZE" to compute fleet maneuver triage.
          </div>
        ) : activeTab === 'selected' ? (
          triageData.selected.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-[#94A3B8]">
              No satellites could be cleared within the {dvBudget} m/s budget. Increase the budget to enable maneuvers.
            </div>
          ) : (
            triageData.selected.map((sat: TriageSatellite, idx: number) => (
              <div
                key={sat.norad_id}
                className="p-3 hover:bg-white/[0.03] transition-colors flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                {/* Left vehicle details */}
                <div className="flex items-center gap-2.5 min-w-[180px]">
                  <span className="font-mono text-xs font-bold text-[#10B981] w-5">
                    #{idx + 1}
                  </span>
                  <div>
                    <span className="font-display font-bold text-xs text-[#F8FAFC] block">
                      {sat.name}
                    </span>
                    <span className="font-mono text-[9px] text-[#94A3B8]">
                      NORAD {sat.norad_id} · {sat.orbit_type}
                    </span>
                  </div>
                </div>

                {/* Metrics */}
                <div className="flex items-center gap-4 font-mono text-[10px] text-right flex-shrink-0">
                  <div>
                    <span className="text-[#94A3B8] block text-[9px]">Δv COST</span>
                    <span className="font-bold text-[#38bdf8]">{sat.dv_cost_ms.toFixed(3)} m/s</span>
                  </div>

                  <div>
                    <span className="text-[#94A3B8] block text-[9px]">RISK REDUCED</span>
                    <span className="font-bold text-[#10B981]">+{sat.risk_reduced.toFixed(1)}</span>
                  </div>

                  <div>
                    <span className="text-[#94A3B8] block text-[9px]">EFFICIENCY</span>
                    <span className="font-bold text-[#E5AC44]">{sat.efficiency.toFixed(1)}/ms</span>
                  </div>

                  {/* Jump Scrubber button */}
                  {onJumpToBurnTime && (
                    <button
                      onClick={() => onJumpToBurnTime(sat.burn_hours)}
                      title={`Jump time scrubber to burn time (${sat.burn_time_utc})`}
                      className="px-2.5 py-1 bg-[#101D36] hover:bg-[#162A4E] border border-white/15 text-[#38bdf8] font-mono text-[9px] font-bold rounded-xs cursor-pointer transition-colors shadow-xs"
                    >
                      ⏱️ JUMP {sat.burn_hours.toFixed(1)}h
                    </button>
                  )}
                </div>
              </div>
            ))
          )
        ) : (
          /* Unprotected List */
          triageData.unprotected.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-[#10B981]">
              🎉 All at-risk satellites are protected within the current budget!
            </div>
          ) : (
            triageData.unprotected.map((sat: TriageUnprotectedSatellite, idx: number) => (
              <div
                key={sat.norad_id}
                className="p-3 hover:bg-white/[0.03] transition-colors flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                {/* Left */}
                <div className="flex items-center gap-2.5 min-w-[180px]">
                  <span className="font-mono text-xs font-bold text-[#E23821] w-5">
                    !
                  </span>
                  <div>
                    <span className="font-display font-bold text-xs text-[#F8FAFC] block">
                      {sat.name}
                    </span>
                    <span className="font-mono text-[9px] text-[#94A3B8]">
                      NORAD {sat.norad_id} · {sat.orbit_type}
                    </span>
                  </div>
                </div>

                {/* Right */}
                <div className="flex items-center gap-3 font-mono text-[10px] text-right">
                  <div>
                    <span className="text-[#94A3B8] block text-[9px]">INITIAL RISK</span>
                    <span className="font-bold text-[#E23821]">{sat.risk_score}</span>
                  </div>

                  <div className="max-w-[200px] text-left">
                    <span className="text-[9px] text-[#E23821] bg-[#E23821]/15 border border-[#E23821]/30 px-2 py-0.5 rounded-xs block truncate" title={sat.reason}>
                      {sat.reason}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )
        )}
      </div>
    </div>
  );
};
