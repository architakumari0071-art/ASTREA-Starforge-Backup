import { type FC } from 'react';
import { motion } from 'framer-motion';

interface PolaroidCardProps {
  stepNumber: string;
  tag: string;
  tagColor?: 'gold' | 'green' | 'blue' | 'red';
  title: string;
  meta: string;
  description: string;
  tilt?: number;
  className?: string;
}

export const PolaroidCard: FC<PolaroidCardProps> = ({
  stepNumber,
  tag,
  tagColor = 'green',
  title,
  meta,
  description,
  tilt = 0,
  className = ''
}) => {
  const tagColorStyles = {
    gold: 'bg-[#DCAC58] text-[#1B1F2A]',
    green: 'bg-[#5E9E6B] text-[#F4F1EA]',
    blue: 'bg-[#5B8FD0] text-[#F4F1EA]',
    red: 'bg-[#D95247] text-[#F4F1EA]',
  };

  return (
    <motion.div
      initial={{ rotate: tilt }}
      whileHover={{
        y: -8,
        rotate: 0,
        scale: 1.02,
        transition: { duration: 0.2, ease: 'easeOut' }
      }}
      className={`relative select-none ${className}`}
    >
      {/* Washi tape strip across top center */}
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 w-20 h-5 bg-[#EDE8DB]/85 shadow-sm backdrop-blur-[0.5px] border-t border-b border-black/5" />

      {/* Main Polaroid Body */}
      <div className="bg-[#EDE9E0] text-[#1B1F2A] p-3.5 pb-4 border border-[#D8D2C4] shadow-[0_12px_28px_rgba(3,6,14,0.45)] w-full max-w-[280px]">
        {/* Photo graphic frame */}
        <div className="relative aspect-[4/3] bg-[#0E172A] border border-[#232F46] p-3 flex flex-col justify-between overflow-hidden">
          {/* Subtle grid pattern background */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(#5B8FD0 1px, transparent 1px)',
              backgroundSize: '12px 12px'
            }}
          />

          {/* Top tag & step number */}
          <div className="relative z-10 flex items-center justify-between">
            <span className={`px-2 py-0.5 text-[9px] font-mono font-bold tracking-wider uppercase rounded-xs ${tagColorStyles[tagColor]}`}>
              ● {tag}
            </span>
            <span className="font-mono text-[10px] text-[#A9AEBB] tracking-wider font-semibold">
              {stepNumber}
            </span>
          </div>

          {/* Center Paper Orbit graphic */}
          <div className="relative z-10 my-auto flex justify-center items-center">
            <div className="w-16 h-16 rounded-full border border-dashed border-[#5B8FD0]/60 flex items-center justify-center relative">
              <div className="w-8 h-8 rounded-full bg-[#12233F] border border-[#3E5C8A] flex items-center justify-center">
                <span className="w-2.5 h-2.5 rounded-full bg-[#5E9E6B] animate-pulse" />
              </div>
              <span className="absolute -top-1 right-2 w-2 h-2 bg-[#D95247] rotate-45" />
              <span className="absolute -bottom-1 left-3 w-1.5 h-1.5 bg-[#DCAC58] rounded-full" />
            </div>
          </div>

          {/* Meta line */}
          <div className="relative z-10 font-mono text-[9px] text-[#A9AEBB] tracking-widest uppercase truncate">
            {meta}
          </div>
        </div>

        {/* Hand-set name line */}
        <div className="mt-3">
          <h4 className="font-display font-bold text-[17px] text-[#1B1F2A] tracking-tight">
            {title}
          </h4>
        </div>

        {/* Mono Caption & description */}
        <div className="mt-1.5">
          <p className="text-[12px] text-[#424754] leading-relaxed line-clamp-3">
            {description}
          </p>
        </div>

        {/* Bottom dashed line & micro stats */}
        <div className="mt-3 pt-2 border-t border-dashed border-[#B8B2A6]/60 flex justify-between items-center font-mono text-[9px] text-[#7A7569]">
          <span>PIPELINE STAGE {stepNumber}</span>
          <span className="text-[#D95247] font-semibold">READY</span>
        </div>
      </div>
    </motion.div>
  );
};
