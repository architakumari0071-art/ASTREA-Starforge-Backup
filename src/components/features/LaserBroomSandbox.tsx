import { useState, useEffect, type FC } from 'react';
import { fetchTopRiskObjects, ObjectRiskResponse } from '../../services/mlApi';

interface LaserBroomSandboxProps {
  eventName: string;
  totalFragments: number;
  isOpen: boolean;
  onClose: () => void;
}

export const LaserBroomSandbox: FC<LaserBroomSandboxProps> = ({
  eventName,
  totalFragments,
  isOpen,
  onClose,
}) => {
  const [stationType, setStationType] = useState<'GROUND_LASER' | 'ORBITAL_TUG'>('GROUND_LASER');
  const [laserPowerKw, setLaserPowerKw] = useState<number>(100);
  const [isFiring, setIsFiring] = useState<boolean>(false);
  const [deorbitedCount, setDeorbitedCount] = useState<number>(0);
  const [riskReductionPct, setRiskReductionPct] = useState<number>(0);
  const [adrTargets, setAdrTargets] = useState<ObjectRiskResponse[]>([]);
  const [adrLoading, setAdrLoading] = useState<boolean>(false);
  const [adrError, setAdrError] = useState<string | null>(null);
  const [firingLog, setFiringLog] = useState<string[]>([
    'ADR SYSTEM READY. PRIORITY QUEUE WEIGHTED BY P(BREAKUP) × MASS × SHELL_DENSITY.',
  ]);

  // Fetch ML-ranked ADR candidates sorted by breakup_probability_90d * mass * shell_density
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setAdrLoading(true);
    setAdrError(null);
    fetchTopRiskObjects(8, 'adr')
      .then((res) => {
        if (active) setAdrTargets(res.objects || []);
      })
      .catch((err) => {
        if (active) setAdrError(err.message || 'Failed to load ADR priority queue');
      })
      .finally(() => {
        if (active) setAdrLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Simulate Laser Pulse Shot against top ML-prioritized ADR target
  const handleFireShot = () => {
    if (isFiring) return;
    setIsFiring(true);

    const priorityTarget = adrTargets[deorbitedCount % Math.max(1, adrTargets.length)];
    const targetNorad = priorityTarget ? priorityTarget.norad_id : 25407;
    const targetName = priorityTarget ? priorityTarget.name : 'HIGH-RISK R/B';
    const dvApplied = (12.5 + (laserPowerKw / 100) * 8.0).toFixed(1);
    const newPerigeeKm = (72 + Math.random() * 15).toFixed(0);

    setTimeout(() => {
      setIsFiring(false);
      setDeorbitedCount((prev) => prev + 1);
      setRiskReductionPct((prev) => Math.min(94, prev + 8));

      setFiringLog((prev) => [
        `[T+${Date.now().toString().slice(-4)}s] 🎯 PULSE HIT: ${targetName} (#${targetNorad}) · Δv: -${dvApplied} m/s · Perigee: ${newPerigeeKm} km`,
        ...prev.slice(0, 5),
      ]);
    }, 1000);
  };

  // Simulate Salvo Strike on Top ML-prioritized Threats
  const handleAutoSalvo = () => {
    if (isFiring) return;
    setIsFiring(true);

    setTimeout(() => {
      setIsFiring(false);
      setDeorbitedCount((prev) => prev + Math.max(5, adrTargets.length));
      setRiskReductionPct((prev) => Math.min(98, prev + 45));

      setFiringLog((prev) => [
        `[SALVO COMPLETE] 💥 Top ML-Ranked ADR Objects Neutralized · Perigee lowered below 90 km corridor.`,
        ...prev.slice(0, 5),
      ]);
    }, 1400);
  };

  const handleReset = () => {
    setDeorbitedCount(0);
    setRiskReductionPct(0);
    setFiringLog(['SYSTEM RECALIBRATED. ML ADR QUEUE READY.']);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-[#081224] border border-white/15 rounded-xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden font-body my-4">
        {/* Header Bar */}
        <div className="flex items-center justify-between p-4 bg-[#0B1730] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="text-lg">⚡</span>
            <h3 className="font-display font-bold text-base text-[#F8FAFC]">
              ACTIVE DEBRIS REMOVAL (ADR) // ML PRIORITY RANKING
            </h3>
            <span className="font-mono text-[9px] text-[#38bdf8] bg-[#38bdf8]/10 border border-[#38bdf8]/20 px-2 py-0.5 rounded-xs">
              P(BREAKUP) × MASS × DENSITY
            </span>
          </div>

          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center text-[#94A3B8] hover:text-white rounded-sm hover:bg-white/10 transition-colors cursor-pointer text-sm font-bold"
          >
            ✕
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Station Selection Switcher & Power Slider */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="flex-1 w-full flex items-center gap-2 bg-[#050B16] p-1 rounded-sm border border-white/10 font-mono text-xs">
              <button
                onClick={() => setStationType('GROUND_LASER')}
                className={`flex-1 py-1.5 rounded-xs font-bold transition-all cursor-pointer ${
                  stationType === 'GROUND_LASER'
                    ? 'bg-gradient-to-r from-[#D95247] to-[#E23821] text-white shadow-xs'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                🏔️ GROUND LASER (MOUNT STROMLO)
              </button>
              <button
                onClick={() => setStationType('ORBITAL_TUG')}
                className={`flex-1 py-1.5 rounded-xs font-bold transition-all cursor-pointer ${
                  stationType === 'ORBITAL_TUG'
                    ? 'bg-gradient-to-r from-[#0284c7] to-[#38bdf8] text-[#070B16] font-bold shadow-xs'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                🛰️ ORBITAL ADR SHEPHERD TUG
              </button>
            </div>
            <div className="flex items-center gap-2 font-mono text-[10px] text-[#94A3B8] bg-[#050B16] px-3 py-1.5 rounded-sm border border-white/10">
              <span>POWER:</span>
              <input
                type="range"
                min={50}
                max={250}
                step={25}
                value={laserPowerKw}
                onChange={(e) => setLaserPowerKw(Number(e.target.value))}
                className="w-20 accent-[#38bdf8]"
              />
              <span className="text-[#38bdf8] font-bold">{laserPowerKw} kW</span>
            </div>
          </div>

          {/* Real-Time Impact Counters Grid */}
          <div className="grid grid-cols-3 gap-3 font-mono text-center">
            <div className="bg-[#050B16] p-3 rounded-lg border border-white/10">
              <span className="text-[10px] text-[#94A3B8] block">TARGETS MITIGATED</span>
              <span className="text-2xl font-display font-extrabold text-[#38bdf8]">
                {deorbitedCount}
              </span>
            </div>
            <div className="bg-[#050B16] p-3 rounded-lg border border-white/10">
              <span className="text-[10px] text-[#94A3B8] block">RISK REDUCTION</span>
              <span className="text-2xl font-display font-extrabold text-[#10B981]">
                -{riskReductionPct}%
              </span>
            </div>
            <div className="bg-[#050B16] p-3 rounded-lg border border-white/10">
              <span className="text-[10px] text-[#94A3B8] block">EVENT CONTEXT</span>
              <span className="text-xs font-bold text-[#E5AC44] truncate block mt-1">
                {eventName.split(' ')[0]} ({totalFragments} frags)
              </span>
            </div>
          </div>

          {/* Learned ML ADR Priority Table: breakup_probability_90d * mass * shell_density */}
          <div className="bg-[#050B16] border border-white/10 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-[#0B1730] border-b border-white/10 flex items-center justify-between font-mono text-[10px]">
              <span className="text-[#F8FAFC] font-bold uppercase">
                ML ADR TARGET PRIORITY QUEUE (breakup_probability_90d × mass × shell_density)
              </span>
              <span className="text-[#38bdf8]">TOP {adrTargets.length}</span>
            </div>

            {adrLoading ? (
              <div className="p-4 text-center font-mono text-xs text-[#94A3B8]">
                Scoring ADR candidates with XGBoost + SHAP...
              </div>
            ) : adrError ? (
              <div className="p-4 text-center font-mono text-xs text-[#E23821]">
                {adrError}
              </div>
            ) : adrTargets.length === 0 ? (
              <div className="p-4 text-center font-mono text-xs text-[#94A3B8]">
                No ADR candidates returned.
              </div>
            ) : (
              <div className="max-h-44 overflow-y-auto divide-y divide-white/[0.06] font-mono text-[11px]">
                {adrTargets.map((t, idx) => (
                  <div key={t.norad_id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[#E5AC44] font-bold mr-2">#{idx + 1}</span>
                      <span className="text-white font-bold">{t.name}</span>
                      <span className="text-[#64748B] ml-2 text-[10px]">
                        ({t.object_type} · {t.mass_kg.toLocaleString()} kg · ρ={t.shell_density})
                      </span>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="text-[10px] text-[#94A3B8]">
                        P={(t.breakup_probability_90d * 100).toFixed(1)}%
                      </span>
                      <span className="px-2 py-0.5 rounded-xs bg-[#E23821]/20 border border-[#E23821]/40 text-[#FCA5A5] font-bold text-[10px]">
                        ADR: {t.adr_priority_score.toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Laser Targeting Animation & Controls */}
          <div className="bg-[#050B18] border border-white/10 rounded-lg p-4 relative overflow-hidden">
            {isFiring && (
              <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
                <div className="w-full h-1 bg-gradient-to-r from-transparent via-[#E23821] to-[#38bdf8] shadow-[0_0_20px_#E23821] animate-pulse" />
                <div className="absolute w-8 h-8 rounded-full bg-[#38bdf8] shadow-[0_0_30px_#38bdf8] animate-ping" />
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-xs">
              <div className="space-y-1">
                <div className="text-[#F8FAFC] font-bold">
                  {stationType === 'GROUND_LASER'
                    ? `${laserPowerKw} kW PULSED Yb:YAG LASER ABLATION`
                    : 'KINETIC RETROGRADE ION HARPOON TUG'}
                </div>
                <div className="text-[10px] text-[#94A3B8]">
                  Prioritizes objects with highest P(breakup_90d) × mass × shell density.
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleFireShot}
                  disabled={isFiring}
                  className="px-4 py-2.5 bg-gradient-to-r from-[#D95247] to-[#E23821] hover:from-[#E23821] hover:to-[#C82D18] text-white font-bold uppercase rounded-sm shadow-[0_0_15px_rgba(226,56,33,0.5)] cursor-pointer transition-all active:scale-95 disabled:opacity-50"
                >
                  {isFiring ? '⚡ FIRING BEAM...' : '🎯 FIRE TOP PRIORITY'}
                </button>

                <button
                  onClick={handleAutoSalvo}
                  disabled={isFiring}
                  className="px-3.5 py-2.5 bg-[#101D36] hover:bg-[#162A4E] border border-white/20 text-[#38bdf8] font-bold uppercase rounded-sm cursor-pointer transition-all disabled:opacity-50"
                >
                  🚀 SALVO QUEUE
                </button>
              </div>
            </div>
          </div>

          {/* Telemetry Firing Log Console */}
          <div className="bg-[#050B16] p-3.5 rounded-lg border border-white/10 font-mono text-[10px] space-y-1">
            <div className="text-[#94A3B8] font-bold text-[9px] border-b border-white/10 pb-1 mb-1.5 flex justify-between">
              <span>ACTIVE TARGETING CONSOLE LOG</span>
              <button onClick={handleReset} className="text-[#E5AC44] hover:underline cursor-pointer">
                RESET MITIGATION
              </button>
            </div>
            {firingLog.map((log, idx) => (
              <div key={idx} className={idx === 0 ? 'text-[#10B981]' : 'text-[#64748B]'}>
                {log}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10 font-mono text-[10px] text-[#64748B]">
            <span>ADR FORMULA: breakup_probability_90d × mass_kg × shell_density</span>
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-white/5 hover:bg-white/10 text-white rounded-xs cursor-pointer transition-colors"
            >
              CLOSE SANDBOX
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
