import { useState, type FC } from 'react';
import { PlainLanguageBrief, exportBriefText } from '../../services/api';
import { BPlaneReticle } from './BPlaneReticle';
import { ManeuverCalculator } from './ManeuverCalculator';
import { DecisionClockSection } from './DecisionClockSection';
import { WhyRiskModal } from './WhyRiskModal';

interface SatelliteBriefCardProps {
  brief: PlainLanguageBrief | null;
  loading: boolean;
  runId?: string;
  onJumpToBurnTime?: (burnHours: number) => void;
}

export const SatelliteBriefCard: FC<SatelliteBriefCardProps> = ({
  brief,
  loading,
  runId,
  onJumpToBurnTime
}) => {
  // Tab view within the brief card: 'brief' | 'clock' | 'bplane' | 'maneuver'
  const [activeTab, setActiveTab] = useState<'brief' | 'clock' | 'bplane' | 'maneuver'>('brief');
  const [isWhyOpen, setIsWhyOpen] = useState<boolean>(false);

  const playAudioCue = (freq: number = 520) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Audio context may be restricted by autoplay policy
    }
  };

  if (loading) {
    return (
      <div className="bg-[#EDE9E0] text-[#1B1F2A] p-6 border border-[#D8D2C4] shadow-md rounded-sm min-h-[220px] flex items-center justify-center">
        <span className="font-mono text-xs text-[#7A7569] flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full border-2 border-[#1B1F2A] border-t-transparent animate-spin" />
          GENERATING PLAIN-LANGUAGE BRIEF...
        </span>
      </div>
    );
  }

  if (!brief) {
    return (
      <div className="bg-[#EDE9E0] text-[#1B1F2A] p-6 border border-[#D8D2C4] shadow-[0_12px_32px_rgba(0,0,0,0.45)] rounded-xl min-h-[220px] flex items-center justify-center">
        <p className="font-mono text-xs text-[#7A7569] text-center leading-relaxed">
          Select a satellite row above to inspect its plain-language operational brief, B-plane reticle, and maneuver calculator.
        </p>
      </div>
    );
  }

  return (
    <div className="relative bg-[#EDE9E0] text-[#1B1F2A] p-5 sm:p-6 border border-[#D8D2C4] shadow-[0_20px_50px_rgba(0,0,0,0.5)] rounded-xl overflow-hidden">
      {/* Top Gold Edge Accent */}
      <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#DCAC58] via-[#E5AC44] to-[#DCAC58]" />

      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-[#B8B2A6]/60 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 bg-[#DCAC58] text-[#1B1F2A] font-mono text-[9px] font-bold uppercase rounded-xs shadow-xs">
            {brief.threat_tier} PRIORITY
          </span>
          <span className="font-mono text-[10px] text-[#7A7569] uppercase tracking-wider font-semibold">
            NORAD {brief.norad_id} · {brief.satellite_name}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsWhyOpen(true)}
            title="Inspect SHAP feature drivers for this object"
            className="px-2.5 py-1 bg-[#1B273D] hover:bg-[#273856] text-[#38bdf8] font-mono text-[9px] font-bold rounded-xs cursor-pointer transition-colors shadow-xs"
          >
            WHY THIS SCORE
          </button>

          <button
            onClick={() => {
              playAudioCue(680);
              exportBriefText(brief);
            }}
            title="Download formatted brief text"
            className="px-2.5 py-1 bg-[#D4CEBF] hover:bg-[#C8C0B2] text-[#1B1F2A] font-mono text-[9px] font-bold rounded-xs cursor-pointer border border-[#B8B0A0] transition-colors shadow-xs"
          >
            📋 DOWNLOAD .TXT
          </button>
        </div>
      </div>

      {/* Tactical Mode Selector Tabs: Brief / Decision Clock / B-Plane / Maneuver */}
      <div className="flex items-center gap-1.5 mb-4 bg-[#DCD4C4] p-1 rounded-sm border border-[#C5BCAC] text-[10px] font-mono shadow-inner">
        <button
          onClick={() => setActiveTab('brief')}
          className={`flex-1 py-1.5 rounded-xs text-center cursor-pointer transition-all ${
            activeTab === 'brief'
              ? 'bg-[#1B273D] text-[#F4F1EA] font-bold shadow-sm'
              : 'text-[#554E44] hover:text-[#1B1F2A] hover:bg-white/20'
          }`}
        >
          📄 OPERATIONAL BRIEF
        </button>
        <button
          onClick={() => setActiveTab('clock')}
          className={`flex-1 py-1.5 rounded-xs text-center cursor-pointer transition-all ${
            activeTab === 'clock'
              ? 'bg-[#E23821] text-white font-bold shadow-sm'
              : 'text-[#554E44] hover:text-[#1B1F2A] hover:bg-white/20'
          }`}
        >
          ⏰ DECISION CLOCK
        </button>
        <button
          onClick={() => setActiveTab('bplane')}
          className={`flex-1 py-1.5 rounded-xs text-center cursor-pointer transition-all ${
            activeTab === 'bplane'
              ? 'bg-[#DCAC58] text-[#1B1F2A] font-bold shadow-sm'
              : 'text-[#554E44] hover:text-[#1B1F2A] hover:bg-white/20'
          }`}
        >
          🎯 B-PLANE RETICLE
        </button>
        <button
          onClick={() => setActiveTab('maneuver')}
          className={`flex-1 py-1.5 rounded-xs text-center cursor-pointer transition-all ${
            activeTab === 'maneuver'
              ? 'bg-[#D95247] text-white font-bold shadow-sm'
              : 'text-[#554E44] hover:text-[#1B1F2A] hover:bg-white/20'
          }`}
        >
          🚀 Δv BURN
        </button>
      </div>

      {/* ==================== TAB 1: OPERATIONAL BRIEF ==================== */}
      {activeTab === 'brief' && (
        <div className="space-y-4">
          {/* Headline Conjunction Window */}
          <div className="flex items-baseline justify-between">
            <div>
              <span className="font-mono text-[9px] uppercase tracking-wider text-[#7A7569] block">
                TIME OF CLOSEST APPROACH (TCA)
              </span>
              <span className="font-display font-bold text-lg text-[#1B1F2A]">
                {brief.tca_utc}
              </span>
            </div>
            <div className="text-right">
              <span className="font-mono text-[9px] uppercase tracking-wider text-[#7A7569] block">
                POST-BREAKUP
              </span>
              <span className="font-mono font-bold text-xs text-[#DCAC58]">
                T + {brief.hours_from_breakup}h
              </span>
            </div>
          </div>

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 gap-3 p-3 bg-[#E5DFD3] rounded-xs border border-[#C5BCAC] font-mono">
            <div>
              <span className="text-[#7A7569] block text-[9px]">MINIMUM MISS DISTANCE</span>
              <span className="font-bold text-[#D95247] text-base">{brief.min_distance_km.toFixed(2)} km</span>
            </div>
            <div>
              <span className="text-[#7A7569] block text-[9px]">PROXIMITY FRAGMENTS</span>
              <span className="font-bold text-[#1B1F2A] text-base">{brief.fragment_density} cataloged</span>
            </div>
          </div>

          {/* Operational posture recommendation */}
          <div className="text-xs text-[#2A2E3B] leading-relaxed space-y-1">
            <p className="font-mono text-[10px] text-[#7A7569] uppercase font-bold">
              RECOMMENDED OPERATOR ACTION:
            </p>
            <p className="font-sans font-medium text-[13px]">
              {brief.operational_posture}
            </p>
          </div>

          {/* Baseline status line & caveat */}
          <div className="pt-2.5 border-t border-dashed border-[#B8B2A6] flex flex-col gap-1 text-[10px] font-mono text-[#7A7569]">
            <div className="flex justify-between items-center">
              <span>BASELINE THRESHOLD:</span>
              <span className="font-bold text-[#1B1F2A]">{brief.baseline_status}</span>
            </div>
            <p className="italic text-[9px] text-[#8A857A]">
              {brief.disclaimer}
            </p>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DECISION CLOCK ==================== */}
      {activeTab === 'clock' && (
        <DecisionClockSection
          noradId={brief.norad_id}
          satelliteName={brief.satellite_name}
          runId={runId}
          onJumpToBurnTime={onJumpToBurnTime}
        />
      )}

      {/* ==================== TAB 2: B-PLANE ENCOUNTER RETICLE ==================== */}
      {activeTab === 'bplane' && (
        <div>
          <BPlaneReticle
            missDistanceKm={brief.min_distance_km}
            satelliteName={brief.satellite_name}
            noradId={brief.norad_id}
            threatTier={brief.threat_tier}
          />
        </div>
      )}

      {/* ==================== TAB 3: MANEUVER CALCULATOR ==================== */}
      {activeTab === 'maneuver' && (
        <div>
          <ManeuverCalculator
            satelliteName={brief.satellite_name}
            noradId={brief.norad_id}
            currentMissDistanceKm={brief.min_distance_km}
            hoursToTca={brief.hours_from_breakup}
          />
        </div>
      )}

      <WhyRiskModal
        noradId={isWhyOpen ? brief.norad_id : null}
        satelliteName={brief.satellite_name}
        onClose={() => setIsWhyOpen(false)}
      />
    </div>
  );
};
