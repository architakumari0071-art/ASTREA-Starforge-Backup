import { type FC } from 'react';
import { RibbonBadge } from '../common/RibbonBadge';

interface ModulesDeckViewProps {
  onOpenThreatRadar: () => void;
  onOpenDecayHeatmap: () => void;
  onOpenLaserBroom: () => void;
  eventName: string;
  eventAltitudeKm: number;
}

export const ModulesDeckView: FC<ModulesDeckViewProps> = ({
  onOpenThreatRadar,
  onOpenDecayHeatmap,
  onOpenLaserBroom,
  eventName,
  eventAltitudeKm
}) => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 w-full">
      {/* Top Header */}
      <div className="mb-10">
        <RibbonBadge label="INDEPENDENT MODULES" tilt={-1.5} />
        <h2 className="font-display font-extrabold text-3xl sm:text-5xl text-[#F4F1EA] tracking-tight mt-4">
          Tactical Spaceflight <span className="text-[#D95247]">Operations & Sandbox</span>
        </h2>
        <p className="text-[#A9AEBB] text-sm sm:text-base max-w-3xl mt-2 leading-relaxed">
          Three independent astrodynamic testbeds operating outside the primary screening pipeline. Run crewed habitat proximity warnings, thermospheric drag lifespans, and active laser debris ablation.
        </p>

        {/* Current Target Orbit Context */}
        <div className="mt-4 flex flex-wrap items-center gap-3 font-mono text-xs">
          <span className="text-[#64748B]">ACTIVE TARGET CONTEXT:</span>
          <span className="px-2.5 py-1 bg-[#0E1A33] border border-white/10 rounded-xs text-[#38bdf8] font-bold">
            {eventName}
          </span>
          <span className="px-2.5 py-1 bg-[#0E1A33] border border-white/10 rounded-xs text-[#E5AC44] font-bold">
            ALTITUDE: {eventAltitudeKm} KM
          </span>
          <span className="px-2.5 py-1 bg-[#10B981]/15 border border-[#10B981]/30 rounded-xs text-[#10B981] font-bold">
            3 TESTBEDS READY
          </span>
        </div>
      </div>

      {/* 3-Column Responsive Tactical Modules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Human Spaceflight Threat Radar */}
        <div className="relative bg-[#081224]/90 backdrop-blur-xl border border-white/10 rounded-xl p-6 shadow-xl hover:border-[#E23821]/50 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#E23821]" />
                <span className="font-mono text-xs font-bold text-[#E23821] uppercase tracking-wider">
                  CREWED HABITAT RISK
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#94A3B8] bg-white/[0.04] px-2 py-0.5 rounded-xs">
                RADIAL SWEEP RADAR
              </span>
            </div>

            <h3 className="font-display font-bold text-lg sm:text-xl text-[#F8FAFC] mb-2">
              Human Spaceflight Threat Radar
            </h3>

            <p className="text-xs text-[#94A3B8] leading-relaxed mb-5">
              Real-time polar radial radar dial tracking proximity of the <strong>International Space Station (ISS)</strong> and <strong>Tiangong Space Station (CSS)</strong> against the active breakup altitude. Evaluates NASA 25 km keep-out box (KOZ) incursions and triggers automated CAPCOM crew shelter advisories.
            </p>

            {/* Spec Matrix */}
            <div className="grid grid-cols-2 gap-2.5 font-mono text-[10px] bg-[#050B16] p-3 rounded-lg border border-white/10 mb-6">
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">ISS Orbit</span>
                <span className="text-[#38bdf8] font-bold">418 km</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Tiangong Orbit</span>
                <span className="text-[#38bdf8] font-bold">390 km</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Keep-Out Zone</span>
                <span className="text-[#E5AC44] font-bold">25 km Box</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Sweep Rate</span>
                <span className="text-[#10B981] font-bold">3.5s Scan</span>
              </div>
            </div>
          </div>

          <button
            onClick={onOpenThreatRadar}
            className="w-full py-2.5 bg-gradient-to-r from-[#D95247] to-[#E23821] hover:from-[#E23821] hover:to-[#B91C1C] text-white font-mono text-xs font-bold uppercase tracking-wider rounded-sm transition-all cursor-pointer flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
          >
            <span>LAUNCH CREW RADAR</span>
            <span>→</span>
          </button>
        </div>

        {/* Orbital Decay & Atmospheric Re-entry Heatmap */}
        <div className="relative bg-[#081224]/90 backdrop-blur-xl border border-white/10 rounded-xl p-6 shadow-xl hover:border-[#E5AC44]/50 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#E5AC44]" />
                <span className="font-mono text-xs font-bold text-[#E5AC44] uppercase tracking-wider">
                  ATMOSPHERIC RE-ENTRY
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#94A3B8] bg-white/[0.04] px-2 py-0.5 rounded-xs">
                NRLMSISE-00
              </span>
            </div>

            <h3 className="font-display font-bold text-lg sm:text-xl text-[#F8FAFC] mb-2">
              Orbital Decay & Atmospheric Re-entry
            </h3>

            <p className="text-xs text-[#94A3B8] leading-relaxed mb-5">
              Simulates drag-induced orbital decay over decades using fragment area-to-mass ($A/M$) ballistic coefficients ($B^*$). Features an interactive <strong>Solar Radio Flux Index ($F_{10.7}$)</strong> slider to model how solar expansion accelerates natural re-entry burnup.
            </p>

            {/* Spec Matrix */}
            <div className="grid grid-cols-2 gap-2.5 font-mono text-[10px] bg-[#050B16] p-3 rounded-lg border border-white/10 mb-6">
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Solar Flux Range</span>
                <span className="text-[#E5AC44] font-bold">70 – 250 sfu</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Decay Categories</span>
                <span className="text-[#38bdf8] font-bold">&lt;90d / 1-5y / &gt;25y</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Atmosphere</span>
                <span className="text-[#F8FAFC] font-bold">NRLMSISE-00</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Drag Acceleration</span>
                <span className="text-[#10B981] font-bold">Up to 2.4x</span>
              </div>
            </div>
          </div>

          <button
            onClick={onOpenDecayHeatmap}
            className="w-full py-2.5 bg-[#101D36] hover:bg-[#162A4E] border border-white/15 text-[#E5AC44] hover:text-white font-mono text-xs font-bold uppercase tracking-wider rounded-sm transition-all cursor-pointer flex items-center justify-center gap-2 shadow-sm hover:shadow-md"
          >
            <span>LAUNCH RE-ENTRY HEATMAP</span>
            <span>→</span>
          </button>
        </div>

        {/* Active Debris Removal Laser Broom Sandbox */}
        <div className="relative bg-[#081224]/90 backdrop-blur-xl border border-white/10 rounded-xl p-6 shadow-xl hover:border-[#10B981]/50 transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span className="font-mono text-xs font-bold text-[#10B981] uppercase tracking-wider">
                  ACTIVE DEBRIS REMOVAL
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#94A3B8] bg-white/[0.04] px-2 py-0.5 rounded-xs">
                POINT NEMO
              </span>
            </div>

            <h3 className="font-display font-bold text-lg sm:text-xl text-[#F8FAFC] mb-2">
              Active Debris Removal Laser Broom
            </h3>

            <p className="text-xs text-[#94A3B8] leading-relaxed mb-5">
              Simulates directed-energy laser ablation impulses and orbital capture tugs. Focuses high-energy laser pulses onto leading shard surfaces to vaporize an ablation jet, applying retrograde $\Delta V$ that lowers perigee safely into Point Nemo.
            </p>

            {/* Spec Matrix */}
            <div className="grid grid-cols-2 gap-2.5 font-mono text-[10px] bg-[#050B16] p-3 rounded-lg border border-white/10 mb-6">
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Remediation Mode</span>
                <span className="text-[#10B981] font-bold">100 kW / Tug</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Delta-V Impulse</span>
                <span className="text-[#38bdf8] font-bold">0.45 m/s Retro</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Target Perigee</span>
                <span className="text-[#E23821] font-bold">&lt; 120 km</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[9px] uppercase">Firing Modes</span>
                <span className="text-[#F8FAFC] font-bold">Single & Salvo</span>
              </div>
            </div>
          </div>

          <button
            onClick={onOpenLaserBroom}
            className="w-full py-2.5 bg-[#101D36] hover:bg-[#162A4E] border border-white/15 text-[#10B981] hover:text-white font-mono text-xs font-bold uppercase tracking-wider rounded-sm transition-all cursor-pointer flex items-center justify-center gap-2 shadow-sm hover:shadow-md"
          >
            <span>LAUNCH LASER BROOM</span>
            <span>→</span>
          </button>
        </div>
      </div>
    </div>
  );
};
