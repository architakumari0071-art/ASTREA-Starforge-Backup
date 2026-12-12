import { useState, type FC } from 'react';
import { HeaderBar } from '../components/common/HeaderBar';
import { RibbonBadge } from '../components/common/RibbonBadge';
import { WashiTag } from '../components/common/WashiTag';
import { InfoCard } from '../components/common/InfoCard';
import { PolaroidCard } from '../components/common/PolaroidCard';
import { AccordionFAQ } from '../components/common/AccordionFAQ';
import { CarouselSpine } from '../components/common/CarouselSpine';
import { PaperCutSatellite } from '../components/common/PaperCutSatellite';
import { featuresContent } from '../content/copy';
import { faqList } from '../content/faq';

export const StyleguidePage: FC<{ onReturnToLanding?: () => void }> = ({
  onReturnToLanding
}) => {
  const [activeTab, setActiveTab] = useState('hero');
  const [carouselIndex, setCarouselIndex] = useState(0);

  return (
    <div className="min-h-screen bg-[#070B16] text-[#F4F1EA] pt-24 pb-20 px-4 sm:px-8 max-w-7xl mx-auto selection:bg-[#D95247]">
      {/* Header Bar Preview */}
      <HeaderBar
        activeSection={activeTab}
        onSelectTab={setActiveTab}
      />

      {/* Styleguide Meta Header */}
      <div className="mb-12 border-b border-[#1B273D] pb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-[#5E9E6B]" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#A9AEBB]">
              PHASE 2 DESIGN SYSTEM & STYLEGUIDE
            </span>
          </div>
          <h1 className="font-display font-bold text-3xl sm:text-4xl text-[#F4F1EA]">
            Fold Line Paper-Craft <span className="text-[#D95247]">Component Kit</span>
          </h1>
          <p className="text-[#A9AEBB] text-sm mt-1 max-w-2xl">
            Faithful reverse-engineered paper-craft design tokens, typography, and interactive components sampled from Fold Line reference screenshots.
          </p>
        </div>

        {onReturnToLanding && (
          <button
            onClick={onReturnToLanding}
            className="px-4 py-2 bg-[#12233F] hover:bg-[#1B2F52] border border-[#2A3F66] text-[#F4F1EA] font-mono text-xs uppercase tracking-wider rounded cursor-pointer transition-colors"
          >
            ← View Main Landing Page
          </button>
        )}
      </div>

      {/* 1. Color Palette Tokens */}
      <section className="mb-14">
        <h2 className="font-mono text-xs uppercase tracking-widest text-[#A9AEBB] mb-4 flex items-center gap-2">
          <span className="text-[#D95247]">01</span> Color System Tokens
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { name: '--bg-deep', hex: '#070B16', role: 'Page Base' },
            { name: '--bg-navy', hex: '#0B1426', role: 'Table Vignette' },
            { name: '--navy-map', hex: '#12233F', role: '3D Ocean Plane' },
            { name: '--paper', hex: '#EDE9E0', role: 'Cream Stock', textDark: true },
            { name: '--accent-red', hex: '#D95247', role: 'Active Vermilion' },
            { name: '--accent-gold', hex: '#DCAC58', role: 'Ochre Tab', textDark: true },
            { name: '--accent-green', hex: '#5E9E6B', role: 'Atmosphere / Live' },
            { name: '--accent-blue', hex: '#5B8FD0', role: 'Map Altitude Pin' }
          ].map((c) => (
            <div key={c.name} className="bg-[#0B1426] border border-[#1B273D] p-3 rounded-sm flex flex-col justify-between">
              <div
                className="w-full h-14 rounded-xs mb-2 border border-black/20"
                style={{ backgroundColor: c.hex }}
              />
              <span className="font-mono text-[10px] text-[#A9AEBB] truncate">{c.name}</span>
              <span className="font-mono text-[11px] font-bold text-[#F4F1EA]">{c.hex}</span>
              <span className="text-[10px] text-[#6E7584] mt-0.5">{c.role}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Typography Hierarchy */}
      <section className="mb-14 bg-[#0B1426]/70 border border-[#1B273D] p-6 rounded-sm">
        <h2 className="font-mono text-xs uppercase tracking-widest text-[#A9AEBB] mb-6 flex items-center gap-2">
          <span className="text-[#D95247]">02</span> Typography Hierarchy & Treatment
        </h2>
        <div className="space-y-6">
          <div>
            <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-1">
              Display Headline (Syne Bold 700 with --accent-red trailing words)
            </span>
            <h1 className="font-display font-bold text-4xl sm:text-5xl text-[#F4F1EA] tracking-tight">
              Every breakup folds into a <span className="text-[#D95247]">list.</span>
            </h1>
          </div>

          <div>
            <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-1">
              H2 Section Title (Syne 700)
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#F4F1EA] tracking-tight">
              A breakup scatters a cloud. <span className="text-[#D95247]">Operators see a research paper.</span>
            </h2>
          </div>

          <div>
            <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-1">
              Body Large (Inter 18px / line-height 1.55 / --text-mid)
            </span>
            <p className="text-[#A9AEBB] text-[18px] max-w-3xl leading-relaxed">
              An open, end-to-end pipeline that turns a live satellite breakup into a ranked list of at-risk satellites, on an interactive web globe.
            </p>
          </div>

          <div>
            <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-1">
              Monospace Labels & Stats (JetBrains Mono Uppercase Wide-Tracking)
            </span>
            <div className="flex flex-wrap gap-4 items-center">
              <span className="font-mono text-xs tracking-widest uppercase text-[#F4F1EA]">
                ● 01 | FIRST STEP
              </span>
              <span className="font-mono text-xs tracking-widest uppercase text-[#5E9E6B]">
                ● LIVE TLE INGEST
              </span>
              <span className="font-mono text-xs tracking-widest uppercase text-[#DCAC58]">
                01 / 05 SPINES
              </span>
              <span className="font-display font-bold text-3xl text-[#F4F1EA] tracking-tight">
                2 291 m
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Navigation, Ribbons & Washi Chips */}
      <section className="mb-14">
        <h2 className="font-mono text-xs uppercase tracking-widest text-[#A9AEBB] mb-6 flex items-center gap-2">
          <span className="text-[#D95247]">03</span> Ribbons, Washi Chips & Paper Marks
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Ribbon badges */}
          <div className="bg-[#0B1426] border border-[#1B273D] p-5 rounded-sm">
            <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-4">
              Ribbon Flag Badges
            </span>
            <div className="space-y-4">
              <div>
                <RibbonBadge number="01" label="FIRST STEP" />
              </div>
              <div>
                <RibbonBadge number="03" label="WHO WALKS WITH YOU" tilt={2} />
              </div>
              <div>
                <RibbonBadge number="05" label="READY FOR IT?" tilt={-3} />
              </div>
            </div>
          </div>

          {/* Washi tags */}
          <div className="bg-[#0B1426] border border-[#1B273D] p-5 rounded-sm">
            <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-4">
              Mono Washi Tag Chips
            </span>
            <div className="flex flex-wrap gap-2.5">
              <WashiTag label="CELESTRAK TLE" tilt={-1.5} />
              <WashiTag label="NASA SBM" tilt={1.2} />
              <WashiTag label="SGP4 PROPAGATION" tilt={-0.8} />
              <WashiTag label="FASTAPI BACKEND" tilt={2.0} />
              <WashiTag label="THREE.JS GLOBE" tilt={-1.0} active={true} />
              <WashiTag label="OPERATOR BRIEF" tilt={1.5} />
            </div>
          </div>

          {/* Paper-cut Satellite */}
          <div className="bg-[#0B1426] border border-[#1B273D] p-5 rounded-sm flex flex-col justify-between">
            <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-2">
              Paper-Cut Satellite Mark
            </span>
            <div className="flex items-center justify-around py-2">
              <div className="text-center">
                <PaperCutSatellite size={48} variant="detailed" />
                <span className="font-mono text-[10px] text-[#A9AEBB] block mt-1">Detailed Logo</span>
              </div>
              <div className="text-center text-[#D95247]">
                <PaperCutSatellite size={40} variant="silhouette" />
                <span className="font-mono text-[10px] text-[#A9AEBB] block mt-1">Trail Traveler</span>
              </div>
            </div>
            <p className="text-[11px] text-[#7A8293] font-mono mt-2">
              Replaces the mountain peak logo with faceted satellite shards and solar panels.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Cream Info Card & Carousel Spines */}
      <section className="mb-14">
        <h2 className="font-mono text-xs uppercase tracking-widest text-[#A9AEBB] mb-6 flex items-center gap-2">
          <span className="text-[#D95247]">04</span> Cream Info Card & Carousel Spine Controls
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          <div>
            <InfoCard
              tabTitle="Multi-day"
              counter="02 / 03"
              metaHeading="2 TO 4 DAYS"
              mainTitle="5 treks to pick from"
              description="A few days on the trail, a camp or a hut each night."
              bullets={[
                "2 to 4 days, camps or huts each night",
                "Porters carry 7 kg of your things",
                "Passes up to 4 215 m"
              ]}
              statLine="From USD 835 per person"
              showConnector={true}
            />
          </div>

          <div className="bg-[#0B1426] border border-[#1B273D] p-6 rounded-sm space-y-6">
            <div>
              <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-2">
                Carousel Spine Indicator (Interactive)
              </span>
              <p className="text-xs text-[#A9AEBB] mb-4">
                Click arrows or spines to test the active height spring animation and counter:
              </p>
              <CarouselSpine
                total={5}
                current={carouselIndex}
                onPrev={() => setCarouselIndex((i) => (i === 0 ? 4 : i - 1))}
                onNext={() => setCarouselIndex((i) => (i === 4 ? 0 : i + 1))}
                onSelectIndex={setCarouselIndex}
              />
            </div>

            <div className="border-t border-[#1B273D] pt-4">
              <span className="font-mono text-[10px] text-[#7A8293] uppercase tracking-wider block mb-2">
                Current Active Selection
              </span>
              <div className="font-mono text-xs text-[#F4F1EA] bg-[#070B16] p-3 rounded border border-[#16233B]">
                SPINE 0{carouselIndex + 1} ACTIVE · ALTITUDE PIN 1 886 m · COSMOS 1408
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Polaroid Cards (6 Features) */}
      <section className="mb-14">
        <h2 className="font-mono text-xs uppercase tracking-widest text-[#A9AEBB] mb-6 flex items-center gap-2">
          <span className="text-[#D95247]">05</span> Six Feature Polaroid Cards (Washi Tape & Hover Lift)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 justify-items-center">
          {featuresContent.map((feat) => (
            <PolaroidCard
              key={feat.id}
              stepNumber={feat.stepNumber}
              tag={feat.tag}
              tagColor={feat.tagColor}
              title={feat.title}
              meta={feat.meta}
              description={feat.description}
              tilt={feat.tilt}
            />
          ))}
        </div>
      </section>

      {/* 6. Accordion FAQ */}
      <section className="mb-14">
        <h2 className="font-mono text-xs uppercase tracking-widest text-[#A9AEBB] mb-6 flex items-center gap-2">
          <span className="text-[#D95247]">06</span> Cream Accordion FAQ Component
        </h2>
        <div className="flex justify-center">
          <AccordionFAQ items={faqList} />
        </div>
      </section>
    </div>
  );
};
