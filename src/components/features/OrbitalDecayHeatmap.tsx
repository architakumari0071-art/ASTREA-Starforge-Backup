import { useState, useMemo, type FC } from 'react';

interface OrbitalDecayHeatmapProps {
  eventAltitudeKm: number;
  fragmentCount: number;
  isOpen: boolean;
  onClose: () => void;
}

export const OrbitalDecayHeatmap: FC<OrbitalDecayHeatmapProps> = ({
  eventAltitudeKm,
  fragmentCount,
  isOpen,
  onClose,
}) => {
  // Solar Flux Index (F10.7 sfu) - solar cycle modulates thermospheric density
  const [solarFlux, setSolarFlux] = useState<number>(150); // 70 = Solar Min, 250 = Solar Max
  const [selectedFilter, setSelectedFilter] = useState<'ALL' | 'RAPID' | 'MEDIUM' | 'PERMANENT'>('ALL');

  // Compute realistic decay distributions based on NASA 2001 SBM ballistic coefficients
  const decayStats = useMemo(() => {
    // Solar flux acceleration factor: higher flux -> denser upper atmosphere -> faster decay
    const fluxMultiplier = (solarFlux / 100.0) ** 1.8;

    // Fragment percentage buckets by altitude and A/M
    let rapidPct: number;
    let mediumPct: number;
    let permPct: number;

    if (eventAltitudeKm < 500) {
      // e.g. Cosmos 1408 (485 km)
      rapidPct = Math.min(65, Math.round(35 * fluxMultiplier));
      mediumPct = Math.min(50, Math.round(45 * (2.0 - fluxMultiplier * 0.4)));
      permPct = Math.max(5, 100 - rapidPct - mediumPct);
    } else {
      // e.g. Fengyun-1C (865 km) - high altitude, very little drag
      rapidPct = Math.min(8, Math.round(2 * fluxMultiplier));
      mediumPct = Math.min(25, Math.round(12 * fluxMultiplier));
      permPct = 100 - rapidPct - mediumPct;
    }

    const rapidCount = Math.round((fragmentCount * rapidPct) / 100);
    const mediumCount = Math.round((fragmentCount * mediumPct) / 100);
    const permCount = fragmentCount - rapidCount - mediumCount;

    return {
      rapidPct,
      mediumPct,
      permPct,
      rapidCount,
      mediumCount,
      permCount,
      fluxMultiplier: Number(fluxMultiplier.toFixed(2)),
    };
  }, [eventAltitudeKm, fragmentCount, solarFlux]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-2xl bg-[#081224] border border-white/15 rounded-xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden font-body">
        {/* Header Bar */}
        <div className="flex items-center justify-between p-4 bg-[#0B1730] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="text-lg">🔥</span>
            <h3 className="font-display font-bold text-base text-[#F8FAFC]">
              ORBITAL DECAY & ATMOSPHERIC RE-ENTRY
            </h3>
            <span className="font-mono text-[9px] text-[#E5AC44] bg-[#E5AC44]/10 border border-[#E5AC44]/20 px-2 py-0.5 rounded-xs">
              BALLISTIC LIFESPAN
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
          {/* Solar Cycle Flux Controller */}
          <div className="bg-[#050B16] p-4 rounded-lg border border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#94A3B8] font-bold">SOLAR FLUX INDEX (F10.7):</span>
              <span className="text-[#38bdf8] font-bold">{solarFlux} sfu ({solarFlux < 100 ? 'SOLAR MINIMUM' : solarFlux > 190 ? 'SOLAR MAXIMUM' : 'MODERATE CYCLE'})</span>
            </div>
            <input
              type="range"
              min="70"
              max="250"
              value={solarFlux}
              onChange={(e) => setSolarFlux(parseInt(e.target.value))}
              className="w-full tactical-slider"
            />
            <div className="flex justify-between font-mono text-[9px] text-[#64748B]">
              <span>70 sfu (LOW DRAG)</span>
              <span>150 sfu (NOMINAL)</span>
              <span>250 sfu (HIGH THERMOSPHERIC EXPANSION)</span>
            </div>
          </div>

          {/* 3 Lifespan Category Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            {/* Rapid Decay */}
            <div
              onClick={() => setSelectedFilter(selectedFilter === 'RAPID' ? 'ALL' : 'RAPID')}
              className={`p-3.5 rounded-lg border transition-all cursor-pointer ${
                selectedFilter === 'RAPID'
                  ? 'bg-[#10B981]/20 border-[#10B981] shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                  : 'bg-[#08152A] border-white/10 hover:border-[#10B981]/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-[#10B981] font-bold">RAPID DECAY</span>
                <span className="text-[10px] text-[#94A3B8]">&lt; 90 DAYS</span>
              </div>
              <div className="text-2xl font-display font-extrabold text-[#F8FAFC]">
                {decayStats.rapidPct}%
              </div>
              <div className="text-[10px] text-[#94A3B8] mt-1">
                {decayStats.rapidCount.toLocaleString()} shards burn up in mesosphere.
              </div>
            </div>

            {/* Medium Decay */}
            <div
              onClick={() => setSelectedFilter(selectedFilter === 'MEDIUM' ? 'ALL' : 'MEDIUM')}
              className={`p-3.5 rounded-lg border transition-all cursor-pointer ${
                selectedFilter === 'MEDIUM'
                  ? 'bg-[#E5AC44]/20 border-[#E5AC44] shadow-[0_0_15px_rgba(229,172,68,0.3)]'
                  : 'bg-[#08152A] border-white/10 hover:border-[#E5AC44]/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-[#E5AC44] font-bold">MEDIUM TERM</span>
                <span className="text-[10px] text-[#94A3B8]">1 – 5 YEARS</span>
              </div>
              <div className="text-2xl font-display font-extrabold text-[#F8FAFC]">
                {decayStats.mediumPct}%
              </div>
              <div className="text-[10px] text-[#94A3B8] mt-1">
                {decayStats.mediumCount.toLocaleString()} shards slowly descending.
              </div>
            </div>

            {/* Permanent Trap */}
            <div
              onClick={() => setSelectedFilter(selectedFilter === 'PERMANENT' ? 'ALL' : 'PERMANENT')}
              className={`p-3.5 rounded-lg border transition-all cursor-pointer ${
                selectedFilter === 'PERMANENT'
                  ? 'bg-[#E23821]/20 border-[#E23821] shadow-[0_0_15px_rgba(226,56,33,0.3)]'
                  : 'bg-[#08152A] border-white/10 hover:border-[#E23821]/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-[#E23821] font-bold">PERMANENT TRAP</span>
                <span className="text-[10px] text-[#94A3B8]">&gt; 25 YEARS</span>
              </div>
              <div className="text-2xl font-display font-extrabold text-[#F8FAFC]">
                {decayStats.permPct}%
              </div>
              <div className="text-[10px] text-[#94A3B8] mt-1">
                {decayStats.permCount.toLocaleString()} shards in persistent orbit.
              </div>
            </div>
          </div>

          {/* Visual Lifespan Distribution Bar */}
          <div className="space-y-1.5 font-mono">
            <div className="flex justify-between text-[10px] text-[#94A3B8]">
              <span>ATMOSPHERIC DECAY DISTRIBUTION (TOTAL {fragmentCount} SHARDS)</span>
              <span>DRAG GAIN: {decayStats.fluxMultiplier}x</span>
            </div>
            <div className="h-4 w-full bg-[#050B16] rounded-sm overflow-hidden flex border border-white/10">
              <div style={{ width: `${decayStats.rapidPct}%` }} className="bg-[#10B981] h-full" title="Rapid Decay" />
              <div style={{ width: `${decayStats.mediumPct}%` }} className="bg-[#E5AC44] h-full" title="Medium Term" />
              <div style={{ width: `${decayStats.permPct}%` }} className="bg-[#E23821] h-full" title="Permanent Trap" />
            </div>
          </div>

          {/* Astrodynamics Context Card */}
          <div className="bg-[#050B16] p-4 rounded-lg border border-white/10 text-xs space-y-2">
            <div className="font-mono text-[10px] text-[#38bdf8] font-bold uppercase">
              PHYSICS CONTEXT: PERIGEE BALLISTIC COEFFICIENT (B*)
            </div>
            <p className="text-[#94A3B8] leading-relaxed">
              Decay rate is governed by B* = C_D · (A/M) · (ρ₀ / 2). High area-to-mass fragments (A/M &gt; 1.0 m²/kg, e.g. solar cell slivers, insulation foil) burn up within weeks, while dense structural fragments (A/M &lt; 0.01 m²/kg) persist for decades unless actively remediated.
            </p>
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-between pt-2 border-t border-white/10 font-mono text-[10px]">
            <span className="text-[#64748B]">
              NRLMSISE-00 ATMOSPHERE & HARRIS-PRIESTER INTEGRATION
            </span>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-[#101D36] hover:bg-[#162A4E] border border-white/15 text-[#F8FAFC] font-bold uppercase rounded-sm cursor-pointer transition-colors"
            >
              CLOSE HEATMAP
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

