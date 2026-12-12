import { useState, useEffect, type FC } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine
} from 'recharts';
import { fetchDecisionClock, DecisionClockResponse } from '../../services/api';

interface DecisionClockSectionProps {
  noradId: number;
  satelliteName: string;
  runId?: string;
  onJumpToBurnTime?: (burnHours: number) => void;
}

export const DecisionClockSection: FC<DecisionClockSectionProps> = ({
  noradId,
  satelliteName,
  runId,
  onJumpToBurnTime
}) => {
  const [target, setTarget] = useState<'dmin_25km' | 'pc_1e-5'>('dmin_25km');
  const [annualBudget, setAnnualBudget] = useState<number>(15.0);
  const [clockData, setClockData] = useState<DecisionClockResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    setLoading(true);
    setError(null);

    fetchDecisionClock(noradId, target, runId, annualBudget)
      .then((data) => {
        if (!isCancelled) {
          setClockData(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.error('Error fetching decision clock:', err);
          setError(err.message || 'Failed to compute maneuver curve');
          setLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [noradId, target, runId, annualBudget]);

  if (loading) {
    return (
      <div className="p-6 bg-[#E5DFD3] rounded-xs border border-[#C5BCAC] flex flex-col items-center justify-center min-h-[220px] text-center">
        <div className="w-6 h-6 border-2 border-[#1B273D] border-t-transparent rounded-full animate-spin mb-3" />
        <span className="font-mono text-xs text-[#1B273D] font-bold tracking-wider">
          CALCULATING SGP4 ALONG-TRACK MANEUVER ENVELOPE...
        </span>
        <span className="font-mono text-[10px] text-[#7A7569] mt-1">
          Screening lead times from TCA-48h to TCA-1h (30m steps)
        </span>
      </div>
    );
  }

  if (error || !clockData) {
    return (
      <div className="p-5 bg-[#FCE8E6] border border-[#E23821]/30 rounded-xs text-[#E23821] font-mono text-xs">
        <div className="font-bold mb-1 flex items-center gap-2">
          <span>⚠️</span>
          <span>MANEUVER CALCULATION ERROR</span>
        </div>
        <p className="text-[11px] text-[#A82B1B] mb-3">{error || 'Unknown calculation error'}</p>
        <button
          onClick={() => {
            setLoading(true);
            setError(null);
            fetchDecisionClock(noradId, target, runId, annualBudget)
              .then(setClockData)
              .catch((e) => setError(e.message))
              .finally(() => setLoading(false));
          }}
          className="px-3 py-1 bg-[#E23821] text-white text-[10px] font-bold rounded-xs cursor-pointer hover:bg-[#B91C1C] transition-colors"
        >
          RETRY CALCULATION
        </button>
      </div>
    );
  }

  // Filter curve data for chart display (every hour for clear ticks, reversed so 48h lead is on left, 1h lead on right)
  const chartData = clockData.curve
    .filter((_, idx) => idx % 2 === 0)
    .map((pt) => ({
      lead_hours: pt.lead_hours,
      min_dv_ms: pt.min_dv_ms,
      display_lead: `${pt.lead_hours}h`
    }));

  const recommendedHours = clockData.recommended_burn_hours ?? 24.0;
  const ponrHours = clockData.point_of_no_return_hours ?? 1.0;
  const annualPct = clockData.annual_budget_pct ?? ((clockData.dv_cost_ms ?? 0.1) / annualBudget) * 100;

  return (
    <div className="space-y-4">
      {/* Controls Bar: Target & Annual Station-Keeping Budget */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#E5DFD3] rounded-xs border border-[#C5BCAC] text-[10px] font-mono">
        <div className="flex items-center gap-1.5">
          <span className="text-[#7A7569] font-bold uppercase">TARGET:</span>
          <div className="flex items-center gap-1 bg-[#D8D2C4] p-0.5 rounded-xs border border-[#B8B0A0]">
            <button
              onClick={() => setTarget('dmin_25km')}
              className={`px-2 py-0.5 rounded-2xs cursor-pointer transition-colors ${
                target === 'dmin_25km'
                  ? 'bg-[#1B273D] text-[#F4F1EA] font-bold shadow-xs'
                  : 'text-[#554E44] hover:text-[#1B1F2A]'
              }`}
            >
              d_min &ge; 25 km
            </button>
            <button
              onClick={() => setTarget('pc_1e-5')}
              className={`px-2 py-0.5 rounded-2xs cursor-pointer transition-colors ${
                target === 'pc_1e-5'
                  ? 'bg-[#1B273D] text-[#F4F1EA] font-bold shadow-xs'
                  : 'text-[#554E44] hover:text-[#1B1F2A]'
              }`}
            >
              Pc &le; 10⁻⁵
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[#7A7569] font-bold uppercase">ANNUAL BUDGET:</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={100}
              step={1}
              value={annualBudget}
              onChange={(e) => setAnnualBudget(Math.max(1, parseFloat(e.target.value) || 15))}
              className="w-12 px-1.5 py-0.5 bg-[#F4F1EA] text-[#1B1F2A] border border-[#B8B0A0] rounded-xs text-center font-bold"
            />
            <span className="text-[#554E44]">m/s/yr</span>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono">
        {/* Recommended Burn */}
        <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#C5BCAC] flex flex-col justify-between">
          <span className="text-[#7A7569] block text-[9px] uppercase">RECOMMENDED BURN</span>
          <div className="my-1">
            <span className="font-bold text-[#1B1F2A] text-xs block">
              T - {recommendedHours.toFixed(1)}h
            </span>
            <span className="text-[9px] text-[#7A7569] truncate block">
              {clockData.recommended_burn_utc?.split('T')[1]?.replace('Z', ' UTC') || 'TCA-24h'}
            </span>
          </div>
          {onJumpToBurnTime && (
            <button
              onClick={() => onJumpToBurnTime(Math.max(0, 48 - recommendedHours))}
              className="mt-1 px-1.5 py-0.5 bg-[#1B273D] text-[#F4F1EA] hover:bg-[#2C3E5E] text-[8px] font-bold rounded-2xs cursor-pointer transition-colors text-center w-full shadow-xs"
            >
              ⏱️ JUMP TO BURN
            </button>
          )}
        </div>

        {/* Point of No Return */}
        <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#C5BCAC] flex flex-col justify-between">
          <span className="text-[#7A7569] block text-[9px] uppercase">POINT OF NO RETURN</span>
          <div className="my-1">
            <span className="font-bold text-[#D95247] text-xs block">
              T - {ponrHours.toFixed(1)}h
            </span>
            <span className="text-[9px] text-[#7A7569] truncate block">
              {clockData.point_of_no_return_utc?.split('T')[1]?.replace('Z', ' UTC') || 'TCA-1h'}
            </span>
          </div>
          <span className="text-[8px] text-[#D95247] font-semibold">
            {clockData.is_feasible ? 'FEASIBLE &le; 5 m/s' : 'NO SAFE BURN'}
          </span>
        </div>

        {/* Delta-V Cost */}
        <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#C5BCAC] flex flex-col justify-between">
          <span className="text-[#7A7569] block text-[9px] uppercase">MIN Δv COST</span>
          <div className="my-1">
            <span className="font-bold text-[#10B981] text-base block">
              {clockData.dv_cost_ms?.toFixed(3) ?? '0.050'} <span className="text-[10px]">m/s</span>
            </span>
            <span className="text-[9px] text-[#7A7569]">along-track</span>
          </div>
          <span className="text-[8px] text-[#554E44]">prograde / retrograde</span>
        </div>

        {/* Annual Budget Share */}
        <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#C5BCAC] flex flex-col justify-between">
          <span className="text-[#7A7569] block text-[9px] uppercase">ANNUAL BUDGET</span>
          <div className="my-1">
            <span className="font-bold text-[#DCAC58] text-base block">
              {annualPct.toFixed(1)}%
            </span>
            <span className="text-[9px] text-[#7A7569]">of {annualBudget} m/s/yr</span>
          </div>
          <div className="w-full bg-[#D4CEBF] h-1.5 rounded-full overflow-hidden mt-1">
            <div
              className={`h-full rounded-full ${
                annualPct > 50 ? 'bg-[#D95247]' : annualPct > 20 ? 'bg-[#DCAC58]' : 'bg-[#10B981]'
              }`}
              style={{ width: `${Math.min(100, Math.max(5, annualPct))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Recharts Area Chart: Min Δv vs Lead Hours Before TCA */}
      <div className="p-3 bg-[#E5DFD3] rounded-xs border border-[#C5BCAC]">
        <div className="flex items-center justify-between mb-2">
          <span className="font-mono text-[10px] text-[#1B1F2A] font-bold uppercase tracking-wider flex items-center gap-1.5">
            <span>📈</span>
            <span>DECISION CLOCK // MIN Δv VS LEAD TIME (HOURS BEFORE TCA)</span>
          </span>
          <span className="font-mono text-[9px] text-[#7A7569]">
            Target: {target === 'dmin_25km' ? 'd_min ≥ 25km' : 'Pc ≤ 10⁻⁵'}
          </span>
        </div>

        <div className="w-full h-[180px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="dvGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D95247" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="lead_hours"
                reversed={true}
                domain={[1, 48]}
                tick={{ fontSize: 9, fill: '#7A7569', fontFamily: 'monospace' }}
                tickFormatter={(val) => `${val}h`}
                label={{ value: '← Time to TCA (lead hours)', position: 'insideBottom', offset: -2, fill: '#7A7569', fontSize: 9, fontFamily: 'monospace' }}
              />
              <YAxis
                domain={[0, (dataMax: number) => Math.max(2.0, Math.min(6.0, Math.ceil(dataMax)))]}
                tick={{ fontSize: 9, fill: '#7A7569', fontFamily: 'monospace' }}
                tickFormatter={(val) => `${val}m/s`}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-[#1B273D] text-[#F4F1EA] p-2 rounded-xs font-mono text-[10px] shadow-lg border border-white/10">
                        <p className="font-bold text-[#DCAC58]">LEAD TIME: T - {data.lead_hours}h</p>
                        <p className="text-white">MIN Δv: <span className="font-bold text-[#10B981]">{data.min_dv_ms} m/s</span></p>
                        <p className="text-[#A9AEBB] text-[9px]">
                          Annual Budget: {((data.min_dv_ms / annualBudget) * 100).toFixed(1)}%
                        </p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              {/* Point of No Return vertical line */}
              <ReferenceLine
                x={ponrHours}
                stroke="#D95247"
                strokeDasharray="3 3"
                strokeWidth={1.5}
                label={{
                  value: 'POINT OF NO RETURN',
                  position: 'insideTopLeft',
                  fill: '#D95247',
                  fontSize: 8,
                  fontFamily: 'monospace',
                  fontWeight: 'bold'
                }}
              />
              {/* Recommended Burn vertical line */}
              <ReferenceLine
                x={recommendedHours}
                stroke="#10B981"
                strokeDasharray="3 3"
                strokeWidth={1.5}
                label={{
                  value: 'RECOMMENDED',
                  position: 'insideTopRight',
                  fill: '#10B981',
                  fontSize: 8,
                  fontFamily: 'monospace',
                  fontWeight: 'bold'
                }}
              />
              {/* Safe Thrust Limit horizontal reference */}
              <ReferenceLine
                y={5.0}
                stroke="#D95247"
                strokeWidth={1}
                strokeDasharray="2 2"
                label={{
                  value: 'MAX FEASIBLE THRUST (5.0 m/s)',
                  position: 'insideTopRight',
                  fill: '#D95247',
                  fontSize: 7,
                  fontFamily: 'monospace'
                }}
              />
              <Area
                type="monotone"
                dataKey="min_dv_ms"
                stroke="#D95247"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#dvGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
