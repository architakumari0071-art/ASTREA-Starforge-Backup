import { type FC } from 'react';

interface WashiTagProps {
  label: string;
  className?: string;
  tilt?: number;
  active?: boolean;
}

export const WashiTag: FC<WashiTagProps> = ({
  label,
  className = '',
  tilt = 1.0,
  active = false
}) => {
  return (
    <div
      className={`
        inline-flex items-center px-2.5 py-1 text-[10px] sm:text-[11px] font-mono tracking-widest uppercase font-semibold
        transition-all duration-200 select-none
        ${active
          ? 'bg-[#DCAC58] text-[#1B1F2A] shadow-[0_3px_8px_rgba(220,172,88,0.4)]'
          : 'bg-[#EDE9E0] text-[#1B1F2A] hover:bg-[#F5F2EA] shadow-[0_2px_6px_rgba(3,6,14,0.3)]'
        }
        ${className}
      `}
      style={{
        transform: `rotate(${tilt}deg)`,
        clipPath: 'polygon(3px 0%, 100% 0%, calc(100% - 3px) 100%, 0% 100%)'
      }}
    >
      <span>{label}</span>
    </div>
  );
};
