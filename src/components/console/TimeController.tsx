import { useEffect, type FC } from 'react';

interface TimeControllerProps {
  currentHours: number; // 0 to 120 (5 days)
  maxHours?: number;
  isPlaying: boolean;
  speedMultiplier: number;
  onSeek: (updater: number | ((prev: number) => number)) => void;
  onTogglePlay: () => void;
  onSetSpeed: (speed: number) => void;
  epochUtc?: string;
}

export const TimeController: FC<TimeControllerProps> = ({
  currentHours,
  maxHours = 120,
  isPlaying,
  speedMultiplier,
  onSeek,
  onTogglePlay,
  onSetSpeed,
  epochUtc
}) => {
  // Clock advancement effect
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      onSeek((prev) => {
        const next = prev + 0.1 * speedMultiplier;
        return next >= maxHours ? 0 : next;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [isPlaying, speedMultiplier, maxHours, onSeek]);

  const days = (currentHours / 24).toFixed(1);

  return (
    <div className="w-full bg-[#081020]/95 backdrop-blur-xl border-t border-white/[0.08] px-4 py-3 shadow-[0_-8px_30px_rgba(0,0,0,0.6)] select-none">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Play/Pause & Speed Buttons */}
        <div className="flex items-center gap-3">
          <button
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause simulation" : "Play simulation"}
            className="
              relative w-9 h-9 rounded-full bg-gradient-to-tr from-[#D95247] to-[#E23821] hover:from-[#E23821] hover:to-[#C82D18]
              text-[#F8FAFC] flex items-center justify-center font-bold text-sm
              shadow-[0_0_15px_rgba(226,56,33,0.5)] hover:shadow-[0_0_22px_rgba(226,56,33,0.7)]
              border border-white/20 cursor-pointer transition-all hover:scale-105
            "
          >
            {isPlaying ? (
              <span className="text-xs">❚❚</span>
            ) : (
              <span className="text-xs pl-0.5">▶</span>
            )}
          </button>

          {/* Speed Presets */}
          <div className="flex items-center gap-1 bg-[#0E1A33] p-1 rounded-xs border border-white/10">
            {[1, 5, 20].map((s) => (
              <button
                key={s}
                onClick={() => onSetSpeed(s)}
                className={`
                  px-2 py-0.5 font-mono text-[10px] font-bold uppercase rounded-xs transition-all cursor-pointer
                  ${speedMultiplier === s
                    ? "bg-[#38bdf8] text-[#070B16] shadow-[0_0_8px_rgba(56,189,248,0.5)]"
                    : "text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5"
                  }
                `}
              >
                {s}x
              </button>
            ))}
          </div>

          <div className="font-mono text-xs text-[#F8FAFC] font-semibold flex items-center gap-2 pl-3 border-l border-white/10">
            <span className="text-[#E5AC44] font-bold">T + {currentHours.toFixed(1)}h</span>
            <span className="text-[#94A3B8] text-[10px]">({days} / 5.0 DAYS)</span>
          </div>
        </div>

        {/* Timeline Range Slider */}
        <div className="flex-1 w-full max-w-2xl px-2">
          <input
            type="range"
            min="0"
            max={maxHours}
            step="0.1"
            value={currentHours}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            className="w-full tactical-slider"
          />
          <div className="flex justify-between font-mono text-[9px] text-[#94A3B8] mt-1">
            <span className="text-[#E23821] font-semibold">T+0h (BREAKUP)</span>
            <span>T+24h (DAY 1)</span>
            <span>T+48h (DAY 2)</span>
            <span>T+72h (DAY 3)</span>
            <span>T+120h (DAY 5)</span>
          </div>
        </div>

        {/* Reset / Loop indicator */}
        <div className="flex items-center gap-2 text-right">
          <button
            onClick={() => onSeek(0)}
            title="Reset simulation to T+0h"
            className="px-2.5 py-1 bg-[#0E1A33] hover:bg-[#15274D] border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] font-mono text-[10px] font-bold uppercase rounded-xs transition-colors cursor-pointer"
          >
            ↺ RESET T+0
          </button>
          <span className="hidden lg:inline-block font-mono text-[9px] text-[#64748B]">
            60s TIME-GRID
          </span>
        </div>
      </div>
    </div>
  );
};
