import { useState, type FC } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FAQItem } from '../../content/faq';

interface AccordionFAQProps {
  items: FAQItem[];
  className?: string;
}

export const AccordionFAQ: FC<AccordionFAQProps> = ({
  items,
  className = ''
}) => {
  // Default open first item (matches Fold Line 05_faq screenshot)
  const [openId, setOpenId] = useState<string | null>(items[0]?.id || null);

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <div
      className={`
        bg-[#EDE9E0] text-[#1B1F2A] p-5 sm:p-7
        border border-[#D8D2C4] shadow-[0_16px_36px_rgba(3,6,14,0.45)]
        max-w-2xl w-full select-none
        ${className}
      `}
    >
      <div className="space-y-0">
        {items.map((item, index) => {
          const isOpen = openId === item.id;
          const isLast = index === items.length - 1;

          return (
            <div key={item.id} className="relative">
              {/* Question Row */}
              <button
                onClick={() => toggleItem(item.id)}
                aria-expanded={isOpen}
                className="w-full py-4 text-left flex items-start justify-between gap-4 group cursor-pointer focus:outline-none"
              >
                <div className="flex items-start gap-3.5">
                  <span className="font-mono text-[12px] font-bold text-[#D95247] mt-0.5 tracking-wider">
                    {item.number}
                  </span>
                  <h4 className="font-display font-bold text-[15px] sm:text-[16px] text-[#1B1F2A] group-hover:text-[#D95247] transition-colors leading-snug">
                    {item.question}
                  </h4>
                </div>

                {/* Animated +/- Glyph */}
                <div className="flex-shrink-0 w-6 h-6 flex items-center justify-center font-mono text-[18px] text-[#1B1F2A] font-bold group-hover:text-[#D95247] transition-transform">
                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    {isOpen ? '−' : '+'}
                  </motion.span>
                </div>
              </button>

              {/* Answer Content */}
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{
                      height: 'auto',
                      opacity: 1,
                      transition: {
                        height: { duration: 0.25, ease: 'easeOut' },
                        opacity: { duration: 0.2, delay: 0.05 }
                      }
                    }}
                    exit={{
                      height: 0,
                      opacity: 0,
                      transition: {
                        height: { duration: 0.2, ease: 'easeIn' },
                        opacity: { duration: 0.1 }
                      }
                    }}
                    className="overflow-hidden"
                  >
                    <div className="pl-8 pb-4 pr-6 text-[13px] sm:text-[14px] text-[#424754] leading-relaxed font-sans">
                      {item.answer}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Dashed divider between items */}
              {!isLast && (
                <div className="border-t border-dashed border-[#B8B2A6]/60 w-full" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
