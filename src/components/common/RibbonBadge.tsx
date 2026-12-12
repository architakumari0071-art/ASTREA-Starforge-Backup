import { type FC } from 'react';

interface RibbonBadgeProps {
  number?: string;
  label: string;
  className?: string;
  tilt?: number;
}

export const RibbonBadge: FC<RibbonBadgeProps> = ({
  number,
  label,
  className = '',
  tilt = -2.5
}) => {
  return (
    <div
      className={`inline-block relative select-none ${className}`}
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      {/* 3D Paper Underfold Shadow */}
      <div 
        className="absolute -bottom-1 left-2 right-2 h-2 bg-black/40 blur-[3px] -z-10" 
      />

      <div className="relative flex items-center bg-[#D95247] text-[#F4F1EA] px-4 py-1.5 shadow-[0_4px_12px_rgba(0,0,0,0.35)] font-mono text-[11px] sm:text-[12px] font-bold tracking-widest uppercase">
        {/* Left swallowtail notch */}
        <span
          className="absolute -left-2 top-0 bottom-0 w-2 bg-[#D95247]"
          style={{ clipPath: 'polygon(100% 0, 0 50%, 100% 100%)' }}
        />

        {/* Content */}
        {number && (
          <>
            <span className="text-[#FFD0CC] font-semibold">{number}</span>
            <span className="mx-2 text-[#FF9E98] opacity-75">|</span>
          </>
        )}
        <span className="tracking-wider">{label}</span>

        {/* Right swallowtail notch */}
        <span
          className="absolute -right-2 top-0 bottom-0 w-2 bg-[#D95247]"
          style={{ clipPath: 'polygon(0 0, 100% 50%, 0 100%)' }}
        />
      </div>
    </div>
  );
};
