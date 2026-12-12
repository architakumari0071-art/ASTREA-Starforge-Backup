import { type FC } from 'react';
import { BreakupEvent } from '../../services/api';

interface TacticalTopBarProps {
  events: BreakupEvent[];
  selectedEventId: string;
  onSelectEvent: (id: string) => void;
  onOpenCustomModal: () => void;
  onDeleteCustomEvent?: (id: string) => void;
  onRunPipeline: () => void;
  isRunning: boolean;
  isDeletingEvent?: boolean;
  runDurationSeconds: number | null;
  modelName: string;
  isStandin: boolean;
}

export const TacticalTopBar: FC<TacticalTopBarProps> = ({
  events,
  selectedEventId,
  onSelectEvent,
  onOpenCustomModal,
  onDeleteCustomEvent,
  onRunPipeline,
  isRunning,
  isDeletingEvent = false,
  runDurationSeconds,
  modelName,
  isStandin
}) => {
  const currentEvent = events.find((e) => e.id === selectedEventId) || events[0];

  return (
    <div className="w-full bg-[#081020]/95 backdrop-blur-md border-b border-white/[0.08] px-4 py-3 shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
      <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        {/* Left: Event Selection & TLE Epoch Info */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-[#0E1A33] px-2.5 py-1 rounded-xs border border-white/10">
            <span className="w-2 h-2 rounded-full bg-[#E23821] animate-ping" />
            <span className="font-mono text-xs uppercase tracking-widest text-[#F8FAFC] font-bold">
              EVENT:
            </span>
          </div>

          {/* Event Dropdown / Selector */}
          <div className="relative">
            <select
              value={selectedEventId}
              onChange={(e) => onSelectEvent(e.target.value)}
              disabled={isRunning}
              className="
                bg-[#11213D] hover:bg-[#162A4E] text-[#F8FAFC] font-mono text-xs font-semibold px-3 py-1.5
                border border-[#263E69] rounded-xs focus:outline-none focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/50
                cursor-pointer transition-colors pr-8 appearance-none
              "
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.year}) {ev.is_custom ? "[CUSTOM]" : ""}
                </option>
              ))}
            </select>
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#94A3B8] text-[10px]">
              ▼
            </div>
          </div>

          {/* Custom Event Trigger Button */}
          <button
            onClick={onOpenCustomModal}
            disabled={isRunning || isDeletingEvent}
            className="
              px-2.5 py-1.5 bg-[#EDE9E0] text-[#1B1F2A] hover:bg-white
              font-mono text-[10px] font-bold uppercase tracking-wider rounded-xs
              border border-[#D8D2C4] shadow-xs cursor-pointer transition-all hover:-translate-y-0.5
              flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed
            "
          >
            <span className="text-[#E23821] font-extrabold">+</span>
            <span>CUSTOM BREAKUP</span>
          </button>

          {/* Remove Selected Custom Breakup Button */}
          {currentEvent?.is_custom && onDeleteCustomEvent && (
            <button
              onClick={() => onDeleteCustomEvent(currentEvent.id)}
              disabled={isRunning || isDeletingEvent}
              title={`Remove custom breakup "${currentEvent.name}"`}
              className="
                px-2.5 py-1.5 bg-[#2A1215] hover:bg-[#D95247] text-[#F8B4AE] hover:text-white
                font-mono text-[10px] font-bold uppercase tracking-wider rounded-xs
                border border-[#D95247]/60 shadow-xs cursor-pointer transition-all hover:-translate-y-0.5
                flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              <span>✕</span>
              <span>{isDeletingEvent ? 'REMOVING...' : 'REMOVE CUSTOM'}</span>
            </button>
          )}

          {/* TLE Metadata Chip */}
          {currentEvent && (
            <div className="hidden sm:flex items-center gap-2.5 text-[10px] font-mono text-[#94A3B8] pl-3 border-l border-white/10">
              <span className="text-[#38bdf8] font-semibold">NORAD {currentEvent.norad_id}</span>
              <span>·</span>
              <span>EPOCH {currentEvent.epoch_utc.replace("T", " ").replace("Z", "")} UTC</span>
            </div>
          )}
        </div>

        {/* Center: Model & Calibration Badges */}
        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase rounded-xs border ${
            isStandin
              ? "bg-[#E5AC44]/15 border-[#E5AC44]/40 text-[#E5AC44]"
              : "bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]"
          }`}>
            {isStandin ? "STAND-IN MODEL" : modelName}
          </span>
          <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 bg-[#101D36] text-[#94A3B8] border border-white/10 font-mono text-[9px] uppercase rounded-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" />
            SGP4 / cKDTree 100km
          </span>
        </div>

        {/* Right: Run Pipeline CTA & Timing */}
        <div className="flex items-center gap-3">
          {runDurationSeconds !== null && (
            <span className="font-mono text-xs text-[#10B981] font-semibold flex items-center gap-1">
              <span>⚡</span> {runDurationSeconds}s RUNTIME
            </span>
          )}

          <button
            onClick={onRunPipeline}
            disabled={isRunning}
            className={`
              relative px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider rounded-xs transition-all duration-200
              flex items-center gap-2.5 shadow-md
              ${isRunning
                ? "bg-[#1B273D] text-[#7A8293] cursor-not-allowed border border-white/10"
                : "bg-gradient-to-r from-[#D95247] to-[#E23821] hover:from-[#E23821] hover:to-[#C82D18] text-white cursor-pointer hover:shadow-[0_0_20px_rgba(226,56,33,0.5)] border border-white/20 hover:-translate-y-0.5"
              }
            `}
          >
            {isRunning ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full border-2 border-[#7A8293] border-t-transparent animate-spin" />
                <span>PROPAGATING...</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-white shadow-[0_0_6px_#ffffff] animate-pulse" />
                <span>EXECUTE 5-DAY SCREENING</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
