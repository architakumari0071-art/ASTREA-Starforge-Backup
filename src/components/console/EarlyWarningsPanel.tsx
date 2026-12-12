import { useEffect, useState, type FC } from 'react';
import { AlertTriangle, RefreshCw, Crosshair, Activity } from 'lucide-react';
import { fetchTopRiskObjects, ObjectRiskResponse } from '../../services/mlApi';

interface EarlyWarningsPanelProps {
  selectedNoradId: number | null;
  onFocusOnGlobe: (noradId: number, name: string) => void;
  onInspectWhy?: (obj: ObjectRiskResponse) => void;
}

export const EarlyWarningsPanel: FC<EarlyWarningsPanelProps> = ({
  selectedNoradId,
  onFocusOnGlobe,
  onInspectWhy
}) => {
  const [items, setItems] = useState<ObjectRiskResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [modelAvailable, setModelAvailable] = useState<boolean>(true);

  const loadAnomalies = () => {
    setLoading(true);
    setError(null);
    fetchTopRiskObjects(10, 'anomaly')
      .then((res) => {
        setItems(res.objects || []);
        setModelAvailable(res.model_available);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load anomaly detector results');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadAnomalies();
  }, []);

  const flaggedCount = items.filter((i) => i.anomaly_flag).length;

  return (
    <div className="bg-[#081224]/85 backdrop-blur-xl border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.65)] rounded-xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="p-3.5 border-b border-white/[0.08] bg-[#0A162C]/80 flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-[#E5AC44]" />
            <h3 className="font-display font-extrabold text-sm text-[#F8FAFC]">
              EARLY WARNINGS · TLE ANOMALY DETECTOR
            </h3>
            {flaggedCount > 0 && (
              <span className="px-2 py-0.5 rounded-xs font-mono text-[9px] font-bold bg-[#E23821]/20 border border-[#E23821]/40 text-[#FCA5A5] animate-pulse">
                {flaggedCount} FLAGGED (&gt;0.80)
              </span>
            )}
          </div>
          <p className="font-mono text-[9px] text-[#94A3B8] uppercase tracking-wider mt-0.5">
            Top 10 by IsolationForest anomaly score · Click object to focus on 3D globe
          </p>
        </div>

        <button
          onClick={loadAnomalies}
          disabled={loading}
          title="Refresh anomaly scan"
          className="p-1.5 rounded-xs bg-[#101D36] hover:bg-[#162A4E] border border-white/10 text-[#94A3B8] hover:text-white cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#38bdf8]' : ''}`} />
        </button>
      </div>

      {/* Body States */}
      {loading ? (
        <div className="p-6 text-center font-mono text-xs text-[#94A3B8] flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-[#38bdf8]" />
          <span>Running IsolationForest anomaly scan...</span>
        </div>
      ) : error ? (
        <div className="p-5 text-center font-mono text-xs text-[#FCA5A5] space-y-2">
          <div className="flex items-center justify-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-[#E23821]" />
            <span>{error}</span>
          </div>
          <button
            onClick={loadAnomalies}
            className="px-3 py-1 bg-[#E23821] text-white text-[10px] font-bold uppercase rounded-xs cursor-pointer"
          >
            Retry Scan
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="p-6 text-center font-mono text-xs text-[#7A8293]">
          No TLE anomaly candidates detected in the active catalog.
        </div>
      ) : (
        <div className="divide-y divide-[#16233B] max-h-64 overflow-y-auto">
          {items.map((obj, idx) => {
            const isSelected = selectedNoradId === obj.norad_id;
            const anomPct = Math.round(obj.anomaly_score * 100);
            const probPct = (obj.breakup_probability_90d * 100).toFixed(1);

            return (
              <div
                key={obj.norad_id}
                onClick={() => onFocusOnGlobe(obj.norad_id, obj.name)}
                className={`px-3.5 py-2.5 cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-[#162540] border-l-4 border-l-[#E5AC44]'
                    : 'hover:bg-[#122038]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#64748B]">
                      #{idx + 1}
                    </span>
                    <span className="font-display font-bold text-xs text-[#F4F1EA] truncate">
                      {obj.name}
                    </span>
                    {obj.anomaly_flag && (
                      <span className="px-1.5 py-0.5 rounded-xs font-mono text-[8px] font-bold uppercase bg-[#E23821]/25 border border-[#E23821] text-[#FCA5A5] animate-pulse whitespace-nowrap">
                        Anomaly detected
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[9px] text-[#94A3B8] mt-0.5 truncate">
                    NORAD {obj.norad_id} · {obj.altitude_km} km · Breakup risk: {probPct}%
                  </div>
                </div>

                <div className="flex items-center gap-2.5 flex-shrink-0">
                  <div className="w-20 text-right">
                    <span
                      className={`font-mono text-[10px] font-bold block ${
                        obj.anomaly_flag
                          ? 'text-[#E23821]'
                          : obj.anomaly_score > 0.55
                          ? 'text-[#E5AC44]'
                          : 'text-[#38bdf8]'
                      }`}
                    >
                      {obj.anomaly_score.toFixed(2)}
                    </span>
                    <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden mt-0.5">
                      <div
                        className={`h-full rounded-full ${
                          obj.anomaly_flag
                            ? 'bg-[#E23821]'
                            : obj.anomaly_score > 0.55
                            ? 'bg-[#E5AC44]'
                            : 'bg-[#38bdf8]'
                        }`}
                        style={{ width: `${Math.max(8, anomPct)}%` }}
                      />
                    </div>
                  </div>

                  {onInspectWhy && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectWhy(obj);
                      }}
                      title="Inspect SHAP drivers"
                      className="px-2 py-1 rounded-xs bg-[#101D36] hover:bg-[#1B2F54] border border-white/10 font-mono text-[9px] text-[#38bdf8] cursor-pointer"
                    >
                      WHY
                    </button>
                  )}

                  <Crosshair
                    className={`w-3.5 h-3.5 ${isSelected ? 'text-[#E5AC44]' : 'text-[#64748B]'}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!modelAvailable && !loading && !error && (
        <div className="px-3.5 py-1.5 bg-[#E5AC44]/10 border-t border-[#E5AC44]/20 font-mono text-[9px] text-[#E5AC44]">
          Model artifacts unavailable; showing heuristic fallback anomaly signal.
        </div>
      )}
    </div>
  );
};
