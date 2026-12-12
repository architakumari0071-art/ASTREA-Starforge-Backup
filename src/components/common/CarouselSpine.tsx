import { type FC } from 'react';
import { motion } from 'framer-motion';

interface CarouselSpineProps {
  total: number;
  current: number; // 0-indexed
  onPrev: () => void;
  onNext: () => void;
  onSelectIndex: (idx: number) => void;
  className?: string;
}

export const CarouselSpine: FC<CarouselSpineProps> = ({
  total,
  current,
  onPrev,
  onNext,
  onSelectIndex,
  className = ''
}) => {
  const spineColors = ['#5E9E6B', '#DCAC58', '#5B8FD0', '#3D4F6E', '#2D3A52'];

  return (
    <div className={`flex items-end gap-5 select-none ${className}`}>
      {/* Prev / Next Circular Arrows */}
      <div className="flex items-center gap-2">
        <button
          onClick={onPrev}
          aria-label="Previous item"
          className="
            w-8 h-8 rounded-full bg-[#12233F] border border-[#2A3F66]
            text-[#F4F1EA] hover:bg-[#1B2F52] hover:border-[#5B8FD0]
            flex items-center justify-center transition-all duration-150
            cursor-pointer text-[12px] font-mono shadow-sm
          "
        >
          ←
        </button>
        <button
          onClick={onNext}
          aria-label="Next item"
          className="
            w-8 h-8 rounded-full bg-[#12233F] border border-[#2A3F66]
            text-[#F4F1EA] hover:bg-[#1B2F52] hover:border-[#5B8FD0]
            flex items-center justify-center transition-all duration-150
            cursor-pointer text-[12px] font-mono shadow-sm
          "
        >
          →
        </button>
      </div>

      {/* Book Spines Bar */}
      <div className="flex items-end gap-1.5 h-10 pb-1">
        {Array.from({ length: total }).map((_, idx) => {
          const isActive = idx === current;
          const color = spineColors[idx % spineColors.length];

          return (
            <motion.button
              key={idx}
              onClick={() => onSelectIndex(idx)}
              aria-label={`Select item 0${idx + 1}`}
              initial={false}
              animate={{
                height: isActive ? 34 : 22,
                opacity: isActive ? 1 : 0.65,
                transition: { type: 'spring', stiffness: 400, damping: 25 }
              }}
              whileHover={{ opacity: 1 }}
              className="w-3 rounded-t-xs cursor-pointer relative shadow-sm"
              style={{ backgroundColor: color }}
            >
              <span className="sr-only">0{idx + 1}</span>
            </motion.button>
          );
        })}
      </div>

      {/* Numerical Counter 01 / 05 */}
      <div className="font-mono text-[12px] font-bold text-[#A9AEBB] tracking-widest pb-1">
        <span className="text-[#F4F1EA]">0{current + 1}</span>
        <span className="mx-1 text-[#606775]">/</span>
        <span>0{total}</span>
      </div>
    </div>
  );
};
