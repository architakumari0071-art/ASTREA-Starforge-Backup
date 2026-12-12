import { type FC } from 'react';
import { PaperCutSatellite } from './PaperCutSatellite';
import { PaperTabNav } from './PaperTabNav';

interface HeaderBarProps {
  activeSection: string;
  onSelectTab: (id: string) => void;
  onCtaClick?: () => void;
}

export const HeaderBar: FC<HeaderBarProps> = ({
  activeSection,
  onSelectTab,
  onCtaClick
}) => {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[#070B16]/80 backdrop-blur-xl border-b border-white/[0.08] px-4 sm:px-8 py-3 flex items-center justify-between shadow-[0_4px_24px_rgba(0,0,0,0.6)]">
      {/* Top Left: Logo mark + wordmark */}
      <div 
        onClick={() => onSelectTab('hero')}
        className="flex items-center gap-3 cursor-pointer group"
      >
        <div className="relative">
          <div className="absolute -inset-1 rounded-full bg-[#38bdf8]/20 blur-xs opacity-0 group-hover:opacity-100 transition-opacity" />
          <div className="relative transition-transform duration-300 group-hover:rotate-6 group-hover:scale-105">
            <PaperCutSatellite size={32} variant="detailed" />
          </div>
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="font-display font-extrabold text-[16px] sm:text-[18px] tracking-tight text-[#F8FAFC]">
              ASTREA
            </span>
            <span className="text-[9px] font-mono font-bold tracking-widest text-[#38bdf8] uppercase px-1.5 py-0.5 bg-[#38bdf8]/10 border border-[#38bdf8]/25 rounded-xs">
              v2.4 ORBITAL
            </span>
          </div>
          <span className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            Debris Breakup Risk Monitor
          </span>
        </div>
      </div>

      {/* Top Center: Paper Tabs Navigation */}
      <div className="hidden md:block">
        <PaperTabNav activeSection={activeSection} onSelectTab={onSelectTab} />
      </div>

      {/* Top Right: CTA Button */}
      <div className="flex items-center gap-3">
        <button
          onClick={onCtaClick || (() => onSelectTab('console'))}
          className="
            relative group flex items-center gap-2 px-3.5 sm:px-4 py-2
            bg-gradient-to-r from-[#D95247] to-[#E23821] hover:from-[#E23821] hover:to-[#C82D18]
            text-[#F8FAFC] font-mono text-[11px] sm:text-[12px] font-bold tracking-wider uppercase
            rounded-xs border border-white/15
            shadow-[0_4px_16px_rgba(226,56,33,0.35)] hover:shadow-[0_6px_24px_rgba(226,56,33,0.55)]
            transition-all duration-200 hover:-translate-y-0.5
            cursor-pointer
          "
        >
          <span className="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_#ffffff] group-hover:scale-125 transition-transform" />
          <span>MISSION CONSOLE</span>
          <span className="group-hover:translate-x-1 transition-transform font-sans">→</span>
        </button>
      </div>
    </header>
  );
};
