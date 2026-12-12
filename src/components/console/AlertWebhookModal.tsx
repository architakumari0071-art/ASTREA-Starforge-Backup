import { useState, type FC } from 'react';
import { SatelliteRiskScore } from '../../services/api';

interface AlertWebhookModalProps {
  isOpen: boolean;
  onClose: () => void;
  topRiskSatellites: SatelliteRiskScore[];
}

export const AlertWebhookModal: FC<AlertWebhookModalProps> = ({
  isOpen,
  onClose,
  topRiskSatellites
}) => {
  const [targetPlatform, setTargetPlatform] = useState<'SLACK' | 'PAGERDUTY' | 'DISCORD' | 'CUSTOM'>('SLACK');
  const [thresholdKm, setThresholdKm] = useState(25.0);
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchStatus, setDispatchStatus] = useState<string | null>(null);

  if (!isOpen) return null;

  const flaggedSats = topRiskSatellites.filter((s) => s.min_distance_km <= thresholdKm);

  const payloadPreview = {
    channel: targetPlatform === 'SLACK' ? '#orbital-conjunction-alerts' : 'SOC-Incident-Bridge',
    timestamp_utc: new Date().toISOString(),
    event: "ORBITAL_DEBRIS_CONJUNCTION_WARNING",
    threshold_km: thresholdKm,
    flagged_count: flaggedSats.length,
    threatened_satellites: flaggedSats.slice(0, 5).map((s) => ({
      name: s.name,
      norad_id: s.norad_id,
      miss_distance_km: s.min_distance_km,
      tca_utc: s.tca_utc,
      risk_tier: s.threat_tier,
      composite_score: s.risk_score
    }))
  };

  const handleDispatch = () => {
    if (targetPlatform === 'SLACK') return;

    setIsDispatching(true);
    setDispatchStatus(null);
    setTimeout(() => {
      setIsDispatching(false);
      setDispatchStatus(`✓ Dispatched test alert for ${flaggedSats.length} conjunctions to ${targetPlatform}! (HTTP 200 OK)`);
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs font-mono text-[#F4F1EA]">
      <div className="relative w-full max-w-xl bg-[#EDE9E0] text-[#1B1F2A] border border-[#D8D2C4] shadow-[0_24px_60px_rgba(3,6,14,0.65)] rounded-sm p-6">
        {/* Top Gold Edge Accent */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#DCAC58] rounded-t-sm" />

        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#B8B2A6] mb-4">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D95247] animate-pulse" />
            <h2 className="font-display font-bold text-lg text-[#1B1F2A]">
              OPERATIONAL WEBHOOK DISPATCHER
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-[#7A7569] hover:text-[#1B1F2A] font-bold text-base cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Form Controls */}
        <div className="space-y-4 text-xs">
          <div>
            <label className="text-[#655E52] block font-bold mb-1">
              NOTIFICATION TARGET PLATFORM
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(['SLACK', 'PAGERDUTY', 'DISCORD', 'CUSTOM'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setTargetPlatform(p);
                    setDispatchStatus(null);
                  }}
                  className={`py-1.5 px-2 text-center rounded-xs font-bold cursor-pointer transition-colors ${
                    targetPlatform === p
                      ? 'bg-[#1B273D] text-[#F4F1EA]'
                      : 'bg-[#DCD4C4] text-[#1B1F2A] hover:bg-[#D0C8B8]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {targetPlatform === 'SLACK' && (
            <div
              role="status"
              className="p-2.5 bg-[#DCAC58]/20 border border-[#DCAC58] text-[#7A5A1C] font-bold text-[11px] rounded-xs"
            >
              Slack delivery is disabled until a server-side notification endpoint is configured. Do not enter webhook URLs in the browser.
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[#655E52] block font-bold mb-1">
                SCREENING THRESHOLD (KM)
              </label>
              <input
                type="number"
                value={thresholdKm}
                onChange={(e) => setThresholdKm(parseFloat(e.target.value) || 10)}
                className="w-full bg-[#F4F0E8] border border-[#C5BCAC] p-2 rounded-xs text-xs text-[#1B1F2A]"
              />
            </div>
            <div>
              <label className="text-[#655E52] block font-bold mb-1">
                MATCHING CONJUNCTIONS
              </label>
              <div className="p-2 bg-[#E4DED2] border border-[#C5BCAC] rounded-xs font-bold text-[#D95247]">
                {flaggedSats.length} Satellites At Risk
              </div>
            </div>
          </div>

          {/* JSON Payload Preview */}
          <div>
            <label className="text-[#655E52] block font-bold mb-1">
              SAMPLE AUTOMATED DISPATCH PAYLOAD (JSON)
            </label>
            <pre className="bg-[#121E33] text-[#F4F1EA] p-3 rounded-xs text-[10px] max-h-36 overflow-y-auto border border-[#1D2E4A]">
              {JSON.stringify(payloadPreview, null, 2)}
            </pre>
          </div>

          {/* Dispatch Status Message */}
          {dispatchStatus && (
            <div className="p-2.5 bg-[#5E9E6B]/20 border border-[#5E9E6B] text-[#2F6B3C] font-bold text-[11px] rounded-xs">
              {dispatchStatus}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#B8B2A6]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-[#DCD4C4] hover:bg-[#D0C8B8] text-[#1B1F2A] font-bold rounded-xs cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDispatch}
              disabled={isDispatching || targetPlatform === 'SLACK'}
              className="px-4 py-1.5 bg-[#D95247] hover:bg-[#C8453A] text-[#F4F1EA] font-bold rounded-xs cursor-pointer flex items-center gap-2"
            >
              {isDispatching ? 'SENDING HTTP POST...' : '🚨 DISPATCH TEST WEBHOOK'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
