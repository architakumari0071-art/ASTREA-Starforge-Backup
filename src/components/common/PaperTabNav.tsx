import { type FC } from 'react';
import { motion } from 'framer-motion';
import { navTabs } from '../../content/copy';

interface PaperTabNavProps {
  activeSection: string;
  onSelectTab: (id: string) => void;
  className?: string;
}

export const PaperTabNav: FC<PaperTabNavProps> = ({
  activeSection,
  onSelectTab,
  className = ''
}) => {
  // Rotations for the slight paper tilt per tab (-1° to +1.2°)
  const tilts = [-0.8, 0.6, -0.4, 0.9, -0.7, 0.5, -0.6, 0.8];

  return (
    <nav
      aria-label="Section Navigation"
      className={`inline-flex items-start gap-1 sm:gap-1.5 p-1 overflow-x-auto max-w-full no-scrollbar ${className}`}
    >
      {navTabs.map((tab, idx) => {
        const isActive = activeSection === tab.id;
        const tilt = tilts[idx % tilts.length];

        return (
          <motion.button
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            aria-current={isActive ? 'true' : undefined}
            initial={false}
            animate={{
              y: isActive ? 8 : 0,
              rotate: isActive ? 0 : tilt,
              transition: {
                type: 'spring',
                stiffness: 450,
                damping: 24
              }
            }}
            whileHover={{
              y: isActive ? 8 : -2,
              transition: { duration: 0.15 }
            }}
            className={`
              relative px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-[12px] font-mono tracking-wider uppercase font-semibold
              select-none cursor-pointer transition-colors duration-200
              ${isActive 
                ? 'bg-[#D95247] text-[#F4F1EA] shadow-[0_8px_16px_rgba(217,82,71,0.45)] z-20 rounded-b-sm' 
                : 'bg-[#EDE9E0] text-[#1B1F2A] hover:bg-[#F5F2EA] shadow-[0_2px_6px_rgba(3,6,14,0.35)] z-10 rounded-t-sm'
              }
            `}
            style={{
              clipPath: isActive
                ? 'polygon(0 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%)'
                : 'polygon(0 0, calc(100% - 6px) 0, 100% 6px, 100% 100%, 0 100%)'
            }}
          >
            {/* Subtle paper fold top-right indicator on inactive tab */}
            {!isActive && (
              <span
                className="absolute top-0 right-0 w-[6px] height-[6px] bg-[#D4CEBF] pointer-events-none"
                style={{ clipPath: 'polygon(0 0, 100% 100%, 0 100%)' }}
              />
            )}

            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className={`text-[10px] ${isActive ? 'text-[#FDE8E7]' : 'text-[#7A7569]'}`}>
                {tab.number}
              </span>
              <span>{tab.label}</span>
            </span>
          </motion.button>
        );
      })}
    </nav>
  );
};
