import { useState, type FC, type FormEvent } from 'react';
import { createCustomEvent, BreakupEvent } from '../../services/api';

interface CustomEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEventCreated: (ev: BreakupEvent) => void;
  customEvents?: BreakupEvent[];
  onDeleteCustomEvent?: (id: string) => Promise<void> | void;
  isDeletingEvent?: boolean;
}

export const CustomEventModal: FC<CustomEventModalProps> = ({
  isOpen,
  onClose,
  onEventCreated,
  customEvents = [],
  onDeleteCustomEvent,
  isDeletingEvent = false
}) => {
  const [name, setName] = useState('');
  const [noradId, setNoradId] = useState('');
  const [epochUtc, setEpochUtc] = useState(new Date().toISOString().slice(0, 19) + 'Z');
  const [massKg, setMassKg] = useState('1500');
  const [numFragments, setNumFragments] = useState('500');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Event name is required');
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const created = await createCustomEvent({
        name: name.trim(),
        parent_norad_id: noradId ? parseInt(noradId, 10) : undefined,
        epoch_utc: epochUtc,
        estimated_mass_kg: parseFloat(massKg) || 1200.0,
        num_fragments: parseInt(numFragments, 10) || 500,
        description: description.trim() || 'User-defined custom breakup'
      });
      onEventCreated(created);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to register custom event');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs select-none">
      <div
        className="
          relative bg-[#EDE9E0] text-[#1B1F2A] p-6 sm:p-8
          border border-[#D8D2C4] shadow-[0_20px_50px_rgba(0,0,0,0.6)]
          max-w-lg w-full rounded-sm
        "
        style={{
          clipPath: 'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%)'
        }}
      >
        {/* Folded paper dog-ear */}
        <span
          className="absolute top-0 right-0 w-3 h-3 bg-[#D4CEBF] pointer-events-none"
          style={{ clipPath: 'polygon(0 0, 100% 100%, 0 100%)' }}
        />

        <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#B8B2A6]">
          <h3 className="font-display font-bold text-xl text-[#1B1F2A]">
            Register Custom Breakup Event
          </h3>
          <button
            onClick={onClose}
            className="text-lg font-mono text-[#7A7569] hover:text-[#1B1F2A] cursor-pointer"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mb-4 p-2.5 bg-[#D95247]/15 border border-[#D95247] text-[#D95247] font-mono text-xs rounded-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono">
          <div>
            <label className="block text-[#555A68] uppercase mb-1 font-semibold">
              Event Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. UPPER STAGE DEFLAGRATION 2024"
              className="w-full bg-[#E2DBD0] border border-[#C8C0B2] text-[#1B1F2A] px-3 py-2 rounded-xs focus:outline-none focus:border-[#D95247]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#555A68] uppercase mb-1 font-semibold">
                Parent NORAD ID (Optional)
              </label>
              <input
                type="number"
                value={noradId}
                onChange={(e) => setNoradId(e.target.value)}
                placeholder="e.g. 40000"
                className="w-full bg-[#E2DBD0] border border-[#C8C0B2] text-[#1B1F2A] px-3 py-2 rounded-xs focus:outline-none focus:border-[#D95247]"
              />
            </div>
            <div>
              <label className="block text-[#555A68] uppercase mb-1 font-semibold">
                Parent Mass (kg)
              </label>
              <input
                type="number"
                value={massKg}
                onChange={(e) => setMassKg(e.target.value)}
                className="w-full bg-[#E2DBD0] border border-[#C8C0B2] text-[#1B1F2A] px-3 py-2 rounded-xs focus:outline-none focus:border-[#D95247]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#555A68] uppercase mb-1 font-semibold">
                Breakup Epoch (UTC)
              </label>
              <input
                type="text"
                value={epochUtc}
                onChange={(e) => setEpochUtc(e.target.value)}
                className="w-full bg-[#E2DBD0] border border-[#C8C0B2] text-[#1B1F2A] px-3 py-2 rounded-xs focus:outline-none focus:border-[#D95247]"
              />
            </div>
            <div>
              <label className="block text-[#555A68] uppercase mb-1 font-semibold">
                Fragments to Simulate
              </label>
              <input
                type="number"
                min="50"
                max="5000"
                value={numFragments}
                onChange={(e) => setNumFragments(e.target.value)}
                className="w-full bg-[#E2DBD0] border border-[#C8C0B2] text-[#1B1F2A] px-3 py-2 rounded-xs focus:outline-none focus:border-[#D95247]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[#555A68] uppercase mb-1 font-semibold">
              Description / Context
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Operational details, failure mode..."
              className="w-full bg-[#E2DBD0] border border-[#C8C0B2] text-[#1B1F2A] px-3 py-2 rounded-xs focus:outline-none focus:border-[#D95247]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-[#B8B2A6]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#D4CEBF] text-[#1B1F2A] rounded-xs uppercase tracking-wider font-semibold hover:bg-[#C8C2B4] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-[#D95247] text-[#F4F1EA] rounded-xs uppercase tracking-wider font-bold hover:bg-[#C8453A] cursor-pointer shadow-sm"
            >
              {submitting ? 'Registering...' : 'Register Event'}
            </button>
          </div>
        </form>

        {onDeleteCustomEvent && customEvents.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#B8B2A6]">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#555A68] mb-2">
              Registered Custom Breakups ({customEvents.length})
            </div>
            <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
              {customEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 bg-[#E2DBD0] border border-[#C8C0B2] px-2.5 py-1.5 rounded-xs font-mono text-[11px]"
                >
                  <div className="truncate">
                    <span className="font-bold text-[#1B1F2A]">{ev.name}</span>
                    <span className="text-[#555A68] ml-1.5">({ev.year})</span>
                  </div>
                  <button
                    type="button"
                    disabled={isDeletingEvent}
                    onClick={() => onDeleteCustomEvent(ev.id)}
                    className="shrink-0 px-2 py-0.5 bg-[#D95247]/15 hover:bg-[#D95247] text-[#B83227] hover:text-white border border-[#D95247]/40 rounded-xs text-[10px] font-bold uppercase cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {isDeletingEvent ? '...' : 'Remove'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

