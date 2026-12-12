import { useEffect, useState, type FC } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell
} from 'recharts';
import { X, Sparkles, AlertTriangle, RefreshCw } from 'lucide-react';
import { fetchObjectRisk, ObjectRiskResponse } from '../../services/mlApi';

interface WhyRiskModalProps {
  noradId: number | null;
  satelliteName?: string;
  initialRisk?: ObjectRiskResponse | null;
  onClose: () => void;
}

export const WhyRiskModal: FC<WhyRiskModalProps> = ({
  noradId,
  satelliteName,
  initialRisk,
  onClose
}) => {
  const [data, setData] = useState<ObjectRiskResponse | null>(initialRisk || null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadExplanation = () => {
    if (!noradId) return;
    setLoading(true);
    setError(null);
    fetchObjectRisk(noradId)
      .then((res) => setData(res))
      .catch((err) => setError(err.message || 'Failed to fetch SHAP explanation'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!noradId) {
      setData(null);
      return;
    }
    if (initialRisk && initialRisk.norad_id === noradId && initialRisk.shap_contributions.length > 0) {
      setData(initialRisk);
      return;
    }
    loadExplanation();
  }, [noradId]);

  if (!noradId) return null;

  const chartData = (data?.shap_contributions || []).slice(0, 6).map((c) => ({
    name: c.label.length > 22 ? `${c.label.slice(0, 20)}…` : c.label,
    shap: Number(c.shap_value.toFixed(3)),
    fullLabel: c.label,
    rawValue: c.value
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg bg-[#EDE9E0] text-[#1B1F2A] border border-[#C5BCAC] rounded-sm shadow-[0_24px_60px_rgba(0,0,0,0.75)] p-5 sm:p-6"
        style={{
          clipPath: 'polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 0 100%)'
        }}
      >
        <span
          className="absolute top-0 right-0 w-3.5 h-3.5 bg-[#D4CEBF] pointer-events-none"
          style={{ clipPath: 'polygon(0 0, 100% 100%, 0 100%)' }}
        />

        <div className="flex items-start justify-between border-b border-[#C5BCAC] pb-3 mb-4">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#7A7569] flex items-center gap-1.5 font-bold">
              <Sparkles className="w-3 h-3 text-[#D95247]" />
              WHY THIS SCORE · SHAP EXPLANATION
            </span>
            <h3 className="font-display font-extrabold text-lg text-[#1B1F2A] mt-0.5">
              {data?.name || satelliteName || `NORAD ${noradId}`}{' '}
              <span className="font-mono text-xs text-[#7A7569]">(#{noradId})</span>
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close explanation"
            className="p-1 text-[#7A7569] hover:text-[#1B1F2A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center font-mono text-xs text-[#7A7569] gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-[#D95247]" />
            <span>Computing SHAP feature attributions...</span>
          </div>
        ) : error ? (
          <div className="p-4 bg-[#D95247]/15 border border-[#D95247] rounded-xs font-mono text-xs text-[#991B1B] space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="w-4 h-4" />
              <span>{error}</span>
            </div>
            <button
              onClick={loadExplanation}
              className="px-3 py-1 bg-[#D95247] text-white text-[10px] font-bold uppercase rounded-xs cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !data ? (
          <div className="py-8 text-center font-mono text-xs text-[#7A7569]">
            No SHAP explanation available for this satellite.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Probability & Anomaly Summary Strip */}
            <div className="grid grid-cols-3 gap-2.5 p-3 bg-[#E2DBD0] rounded-xs border border-[#C5BCAC] font-mono text-xs">
              <div>
                <span className="text-[9px] text-[#7A7569] block">90D BREAKUP RISK</span>
                <span className="font-bold text-base text-[#D95247]">
                  {(data.breakup_probability_90d * 100).toFixed(1)}%
                </span>
                <span className="ml-1.5 text-[9px] uppercase font-bold text-[#555A68]">
                  ({data.risk_level})
                </span>
              </div>
              <div>
                <span className="text-[9px] text-[#7A7569] block">ANOMALY SCORE</span>
                <span className={`font-bold text-base ${data.anomaly_flag ? 'text-[#B91C1C]' : 'text-[#1B273D]'}`}>
                  {data.anomaly_score.toFixed(2)}
                </span>
                {data.anomaly_flag && (
                  <span className="ml-1 text-[9px] font-bold text-[#B91C1C]">FLAGGED</span>
                )}
              </div>
              <div>
                <span className="text-[9px] text-[#7A7569] block">ADR SCORE</span>
                <span className="font-bold text-sm text-[#1B273D]">
                  {data.adr_priority_score.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Top 3 Plain-Language SHAP Reasons */}
            <div>
              <h4 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#555A68] mb-2">
                TOP 3 RISK DRIVERS (SHAP)
              </h4>
              <ul className="space-y-1.5">
                {data.top_reasons.map((reason, idx) => (
                  <li
                    key={idx}
                    className="p-2 bg-[#F5F2EA] border border-[#D4CEBF] rounded-xs text-xs font-sans text-[#1B1F2A] flex items-start gap-2"
                  >
                    <span className="font-mono text-[10px] font-bold text-[#D95247] mt-0.5">
                      0{idx + 1}
                    </span>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Small SHAP Bar Chart */}
            <div>
              <div className="flex items-center justify-between font-mono text-[10px] text-[#555A68] mb-1">
                <span className="font-bold uppercase">SHAP LOG-ODDS IMPACT</span>
                <span>Red = increases risk · Green = lowers risk</span>
              </div>
              <div className="h-44 w-full bg-[#F5F2EA] border border-[#D4CEBF] rounded-xs p-2">
                {chartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center font-mono text-[11px] text-[#7A7569]">
                    No feature breakdown available.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                    >
                      <XAxis type="number" tick={{ fontSize: 9, fill: '#555A68' }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={125}
                        tick={{ fontSize: 9, fill: '#1B1F2A', fontFamily: 'monospace' }}
                      />
                      <Tooltip
                        formatter={(val: any) => [`${Number(val) >= 0 ? '+' : ''}${val}`, 'SHAP']}
                        contentStyle={{
                          backgroundColor: '#1B273D',
                          color: '#F4F1EA',
                          fontSize: '10px',
                          fontFamily: 'monospace',
                          border: 'none'
                        }}
                      />
                      <ReferenceLine x={0} stroke="#7A7569" />
                      <Bar dataKey="shap" radius={[2, 2, 2, 2]}>
                        {chartData.map((entry, idx) => (
                          <Cell
                            key={`cell-${idx}`}
                            fill={entry.shap >= 0 ? '#D95247' : '#10B981'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#C5BCAC] font-mono text-[9px] text-[#7A7569]">
              <span>MODEL: {data.model_version}</span>
              <span>{data.model_available ? 'XGBOOST + TREE SHAP' : 'HEURISTIC FALLBACK'}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
