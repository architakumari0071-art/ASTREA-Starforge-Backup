import { type FC } from 'react';
import { motion } from 'framer-motion';

interface InfoCardProps {
  tabTitle: string;
  counter: string;
  metaHeading?: string;
  mainTitle: string;
  description?: string;
  bullets: string[];
  statLine?: string;
  className?: string;
  showConnector?: boolean;
}

export const InfoCard: FC<InfoCardProps> = ({
  tabTitle,
  counter,
  metaHeading,
  mainTitle,
  description,
  bullets,
  statLine,
  className = '',
  showConnector = false
}) => {
  return (
    <div className={`relative ${className}`}>
      {/* Optional Gold Leader Connector Line */}
      {showConnector && (
        <div className="hidden lg:block absolute -left-16 top-6 w-16 h-px pointer-events-none">
          <div className="relative w-full h-full bg-[#DCAC58]">
            <span className="absolute -left-1.5 -top-1 w-2.5 h-2.5 rounded-full bg-[#DCAC58] shadow-[0_0_8px_#DCAC58]" />
          </div>
        </div>
      )}

      {/* Main Cream Card */}
      <motion.div
        whileHover={{ y: -4, transition: { duration: 0.2 } }}
        className="
          relative bg-[#EDE9E0] text-[#1B1F2A] p-5 sm:p-6
          border border-[#D8D2C4] shadow-[0_12px_32px_rgba(3,6,14,0.45)]
          rounded-sm max-w-md w-full
        "
      >
        {/* Top Gold Edge Accent */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#DCAC58] rounded-t-sm" />

        {/* Overlapping Rotated Washi Tab */}
        <div className="absolute -top-3.5 left-4 z-10">
          <div
            className="bg-[#DCAC58] text-[#1B1F2A] px-3.5 py-1 font-display font-bold text-[13px] tracking-wide shadow-[0_2px_6px_rgba(0,0,0,0.2)]"
            style={{ transform: 'rotate(-2deg)' }}
          >
            {tabTitle}
          </div>
        </div>

        {/* Counter Top Right */}
        <div className="flex justify-end mb-3">
          <span className="font-mono text-[11px] font-bold tracking-widest text-[#7A7569]">
            {counter}
          </span>
        </div>

        {/* Meta Heading */}
        {metaHeading && (
          <p className="font-mono text-[10px] tracking-widest uppercase text-[#7A7569] mb-1 font-semibold">
            {metaHeading}
          </p>
        )}

        {/* Main Title */}
        <h3 className="font-display font-bold text-[20px] sm:text-[22px] text-[#1B1F2A] leading-tight mb-2">
          {mainTitle}
        </h3>

        {/* Description */}
        {description && (
          <p className="text-[14px] text-[#424754] leading-relaxed mb-4">
            {description}
          </p>
        )}

        {/* Bullet list with gold paper-flag bullets */}
        <ul className="space-y-2 mb-4">
          {bullets.map((bullet, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-[13px] text-[#1B1F2A] leading-snug">
              {/* Gold paper flag bullet */}
              <span
                className="inline-block w-2.5 h-2.5 bg-[#DCAC58] mt-1 flex-shrink-0 shadow-sm"
                style={{ clipPath: 'polygon(0 0, 100% 0, 75% 50%, 100% 100%, 0 100%)' }}
              />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>

        {/* Dashed separator */}
        <div className="border-t border-dashed border-[#B8B2A6] my-3.5" />

        {/* Bold stat / callout line */}
        {statLine && (
          <div className="font-mono text-[11px] font-bold tracking-wider text-[#1B1F2A] uppercase flex items-center justify-between">
            <span>{statLine}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#5E9E6B]" />
          </div>
        )}
      </motion.div>
    </div>
  );
};
