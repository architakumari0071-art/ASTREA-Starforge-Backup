import { useEffect, useState, type FC } from 'react';
import { X, ShieldAlert, Cpu, RefreshCw, AlertTriangle, Database } from 'lucide-react';
import { fetchModelCard, ModelCardResponse } from '../../services/mlApi';

interface ModelCardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ModelCardModal: FC<ModelCardModalProps> = ({ isOpen, onClose }) => {
  const [card, setCard] = useState<ModelCardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadCard = () => {
    setLoading(true);
    setError(null);
    fetchModelCard()
      .then((res) => setCard(res))
      .catch((err) => setError(err.message || 'Failed to load model card'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (isOpen) {
      loadCard();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const m = card?.metrics || {};
  const dm = card?.dataset_meta || {};
  const cm = m.confusion_matrix;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-[#081224] border border-white/15 rounded-xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden text-[#F4F1EA] my-6"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 bg-[#0B1730] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-[#38bdf8]" />
            <div>
              <h3 className="font-display font-bold text-base sm:text-lg text-[#F8FAFC]">
                ASTREA ML MODEL CARD
              </h3>
              <p className="font-mono text-[10px] text-[#94A3B8]">
                Breakup Classifier (XGBoost + SHAP) &amp; TLE Anomaly Detector (IsolationForest)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close model card"
            className="w-8 h-8 flex items-center justify-center text-[#94A3B8] hover:text-white rounded-sm hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center font-mono text-xs text-[#94A3B8] gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-[#38bdf8]" />
              <span>Loading Model Card &amp; Evaluation Metrics...</span>
            </div>
          ) : error ? (
            <div className="p-4 bg-[#7F1D1D]/60 border border-[#E23821] rounded-lg font-mono text-xs text-[#FECACA] space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-[#E23821]" />
                <span>{error}</span>
              </div>
              <button
                onClick={loadCard}
                className="px-3 py-1 bg-[#E23821] text-white text-[10px] font-bold uppercase rounded-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : !card ? (
            <div className="py-10 text-center font-mono text-xs text-[#94A3B8]">
              No model metadata available.
            </div>
          ) : (
            <>
              {/* Status Badges */}
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                <span
                  className={`px-2.5 py-1 rounded-xs font-bold border ${
                    card.model_available
                      ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                      : 'bg-[#E5AC44]/15 border-[#E5AC44]/40 text-[#E5AC44]'
                  }`}
                >
                  {card.model_available ? 'MODEL ARTIFACTS LOADED' : 'HEURISTIC FALLBACK MODE'}
                </span>
                <span className="px-2.5 py-1 rounded-xs bg-[#0E1A33] border border-white/10 text-[#38bdf8] font-bold">
                  VERSION: {card.model_version}
                </span>
                {dm.reduced && (
                  <span className="px-2.5 py-1 rounded-xs bg-[#E5AC44]/15 border border-[#E5AC44]/30 text-[#E5AC44]">
                    DATASET: REDUCED (CELESTRAK + HISTORICAL SEEDS)
                  </span>
                )}
              </div>

              {/* Primary Evaluation Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="bg-[#050B16] border border-white/10 rounded-lg p-3">
                  <span className="text-[10px] text-[#94A3B8] block">PR-AUC (TEST)</span>
                  <span className="font-display font-extrabold text-2xl text-[#10B981]">
                    {m.pr_auc !== undefined ? m.pr_auc.toFixed(3) : '--'}
                  </span>
                </div>
                <div className="bg-[#050B16] border border-white/10 rounded-lg p-3">
                  <span className="text-[10px] text-[#94A3B8] block">RECALL @ TOP 5%</span>
                  <span className="font-display font-extrabold text-2xl text-[#38bdf8]">
                    {m.recall_at_top_5pct !== undefined ? `${(m.recall_at_top_5pct * 100).toFixed(1)}%` : '--'}
                  </span>
                </div>
                <div className="bg-[#050B16] border border-white/10 rounded-lg p-3">
                  <span className="text-[10px] text-[#94A3B8] block">ROC-AUC (TEST)</span>
                  <span className="font-display font-extrabold text-2xl text-[#F4F1EA]">
                    {m.roc_auc !== undefined ? m.roc_auc.toFixed(3) : '--'}
                  </span>
                </div>
                <div className="bg-[#050B16] border border-white/10 rounded-lg p-3">
                  <span className="text-[10px] text-[#94A3B8] block">POSITIVE EVENTS</span>
                  <span className="font-display font-extrabold text-xl text-[#E5AC44]">
                    {m.train_positives ?? '--'} <span className="text-xs text-[#64748B]">train</span> / {m.test_positives ?? '--'} <span className="text-xs text-[#64748B]">test</span>
                  </span>
                </div>
              </div>

              {/* Time-Based Split & Confusion Matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-xs">
                <div className="bg-[#050B16] border border-white/10 rounded-lg p-4 space-y-2">
                  <div className="text-[10px] font-bold text-[#38bdf8] uppercase flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" />
                    <span>CHRONOLOGICAL SPLIT SETUP (NO LEAKAGE)</span>
                  </div>
                  <p className="text-[11px] text-[#CBD5E1]">
                    {m.split_strategy || 'train < 2020-01-01, test >= 2020-01-01'}
                  </p>
                  <div className="text-[10px] text-[#94A3B8] space-y-1 pt-1 border-t border-white/10">
                    <div>
                      Train: <strong className="text-white">{m.train_rows ?? '--'}</strong> rows ({m.train_positives ?? '--'} positives)
                    </div>
                    <div>
                      Test: <strong className="text-white">{m.test_rows ?? '--'}</strong> rows ({m.test_positives ?? '--'} positives)
                    </div>
                    <div>
                      Threshold: <strong className="text-[#E5AC44]">{m.chosen_threshold ?? '--'}</strong> · scale_pos_weight: {m.scale_pos_weight ?? '--'}
                    </div>
                  </div>
                </div>

                <div className="bg-[#050B16] border border-white/10 rounded-lg p-4">
                  <div className="text-[10px] font-bold text-[#E5AC44] uppercase mb-2">
                    TEST CONFUSION MATRIX (THRESHOLD {m.chosen_threshold ?? '--'})
                  </div>
                  {cm ? (
                    <div className="grid grid-cols-2 gap-2 text-center text-[11px]">
                      <div className="bg-[#0C172E] p-2 rounded-xs border border-white/10">
                        <span className="text-[9px] text-[#64748B] block">TN (No Breakup)</span>
                        <span className="font-bold text-[#10B981] text-base">{cm.tn}</span>
                      </div>
                      <div className="bg-[#0C172E] p-2 rounded-xs border border-white/10">
                        <span className="text-[9px] text-[#64748B] block">FP (False Alarm)</span>
                        <span className="font-bold text-[#E5AC44] text-base">{cm.fp}</span>
                      </div>
                      <div className="bg-[#0C172E] p-2 rounded-xs border border-white/10">
                        <span className="text-[9px] text-[#64748B] block">FN (Missed)</span>
                        <span className="font-bold text-[#E23821] text-base">{cm.fn}</span>
                      </div>
                      <div className="bg-[#0C172E] p-2 rounded-xs border border-[#10B981]/30">
                        <span className="text-[9px] text-[#64748B] block">TP (Detected)</span>
                        <span className="font-bold text-[#10B981] text-base">{cm.tp}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[#64748B] text-[11px]">Confusion matrix unavailable.</div>
                  )}
                </div>
              </div>

              {/* Data Sources */}
              <div className="bg-[#050B16] border border-white/10 rounded-lg p-4 font-mono text-[11px] space-y-1.5">
                <div className="text-[10px] font-bold text-[#94A3B8] uppercase">
                  TRAINING DATA SOURCES
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[#CBD5E1]">
                  {card.data_sources.map((src, i) => (
                    <li key={i}>{src}</li>
                  ))}
                </ul>
              </div>

              {/* Mandatory Limitations Banner */}
              <div className="p-3.5 bg-[#E5AC44]/15 border border-[#E5AC44]/40 rounded-lg flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#E5AC44] flex-shrink-0 mt-0.5" />
                <div className="font-mono text-[11px] text-[#FDE68A] leading-relaxed">
                  <strong className="uppercase block text-[10px] text-[#E5AC44] mb-0.5">
                    LIMITATIONS NOTE
                  </strong>
                  {card.limitations}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
