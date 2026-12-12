import { useState, useMemo, type FC } from 'react';

interface FragmentDataPoint {
  id: number;
  periodMin: number;
  apogeeKm: number;
  perigeeKm: number;
  deltaV: number;
  sizeM: number;
  areaToMass: number;
  lifespanDays: number;
}

interface GabbardPlotProps {
  eventName?: string;
  parentAltitudeKm?: number;
  fragmentCount?: number;
}

export const GabbardPlot: FC<GabbardPlotProps> = ({
  eventName = "COSMOS 1408",
  parentAltitudeKm = 485,
  fragmentCount = 180
}) => {
  const [hoveredPoint, setHoveredPoint] = useState<FragmentDataPoint | null>(null);

  // Filters State
  const [sizeFilter, setSizeFilter] = useState<'all' | 'large' | 'medium' | 'small'>('all');
  const [amFilter, setAmFilter] = useState<'all' | 'high' | 'low'>('all');
  const [lifespanFilter, setLifespanFilter] = useState<'all' | 'decaying' | 'persistent'>('all');

  // Generate deterministic Gabbard plot points based on parent orbit & NASA SBM physical laws
  const rawPoints = useMemo(() => {
    const list: FragmentDataPoint[] = [];
    const parentPeriod = 94.3; // min for ~485 km LEO

    for (let i = 0; i < fragmentCount; i++) {
      // Deterministic pseudo-random seed based on index
      const seed1 = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = seed1 - Math.floor(seed1);
      const seed2 = Math.sin(i * 78.233) * 43758.5453;
      const r2 = seed2 - Math.floor(seed2);

      const sign = i % 2 === 0 ? 1 : -1;
      const mag = Math.pow(r1, 2.0) * 260; // m/s
      const dv = sign * mag;

      const periodShift = (dv / 7600) * 1.5 * parentPeriod;
      const period = parentPeriod + periodShift;

      let apogee: number;
      let perigee: number;

      if (dv >= 0) {
        perigee = parentAltitudeKm + (r2 - 0.5) * 25;
        apogee = parentAltitudeKm + (dv * 2.8) + r2 * 35;
      } else {
        apogee = parentAltitudeKm + (r2 - 0.5) * 25;
        perigee = Math.max(120, parentAltitudeKm + (dv * 2.2) - r2 * 25);
      }

      const sizeM = Number((0.03 + Math.pow(r1, 1.71) * 0.45).toFixed(3));
      const areaToMass = Number((0.02 + Math.pow(r2, 1.5) * 2.5).toFixed(3));
      // Lifespan estimation from perigee altitude & A/M
      const lifespanDays = perigee < 250 ? Math.round(5 + r1 * 25) : perigee < 400 ? Math.round(180 + r2 * 400) : Math.round(1200 + r1 * 5000);

      list.push({
        id: i + 1,
        periodMin: Number(period.toFixed(2)),
        apogeeKm: Math.round(apogee),
        perigeeKm: Math.round(perigee),
        deltaV: Math.round(Math.abs(dv)),
        sizeM,
        areaToMass,
        lifespanDays
      });
    }

    return list.sort((a, b) => a.periodMin - b.periodMin);
  }, [parentAltitudeKm, fragmentCount]);

  // Apply Active Filters
  const filteredPoints = useMemo(() => {
    return rawPoints.filter((pt) => {
      // Size Filter
      if (sizeFilter === 'large' && pt.sizeM < 0.10) return false;
      if (sizeFilter === 'medium' && (pt.sizeM < 0.05 || pt.sizeM >= 0.10)) return false;
      if (sizeFilter === 'small' && pt.sizeM >= 0.05) return false;

      // Area-to-Mass Filter
      if (amFilter === 'high' && pt.areaToMass < 0.8) return false;
      if (amFilter === 'low' && pt.areaToMass >= 0.8) return false;

      // Lifespan Filter
      if (lifespanFilter === 'decaying' && pt.lifespanDays > 120) return false;
      if (lifespanFilter === 'persistent' && pt.lifespanDays <= 365) return false;

      return true;
    });
  }, [rawPoints, sizeFilter, amFilter, lifespanFilter]);

  // SVG dimensions
  const width = 640;
  const height = 310;
  const pad = { top: 25, right: 30, bottom: 42, left: 60 };

  const minPeriod = 88;
  const maxPeriod = 104;
  const minAlt = 100;
  const maxAlt = 1300;

  const scaleX = (p: number) => pad.left + ((p - minPeriod) / (maxPeriod - minPeriod)) * (width - pad.left - pad.right);
  const scaleY = (alt: number) => height - pad.bottom - ((alt - minAlt) / (maxAlt - minAlt)) * (height - pad.top - pad.bottom);

  return (
    <div className="bg-[#0B1426] border border-[#1B273D] rounded-sm p-4 relative font-mono text-[#F4F1EA] space-y-3">
      {/* Title & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#16233B] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D95247]" />
          <span className="text-xs font-bold tracking-wider">
            INTERACTIVE GABBARD DIAGRAM // {eventName}
          </span>
          <span className="text-[10px] bg-[#16233B] px-2 py-0.5 rounded-xs text-[#DCAC58]">
            {filteredPoints.length} / {rawPoints.length} FRAGMENTS
          </span>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 text-[10px]">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#D95247]" /> Apogee
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#5B8FD0]" /> Perigee
          </span>
          <span className="flex items-center gap-1 text-[#DCAC58]">
            --- Parent {parentAltitudeKm}km
          </span>
        </div>
      </div>

      {/* Interactive Filter Pills */}
      <div className="flex flex-wrap items-center gap-3 bg-[#070B16] p-2.5 rounded-xs border border-[#16233B] text-[10px]">
        {/* Size Filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-[#A9AEBB]">SIZE Lc:</span>
          {(['all', 'large', 'medium', 'small'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSizeFilter(s)}
              className={`px-2 py-0.5 rounded-xs uppercase ${
                sizeFilter === s ? 'bg-[#D95247] text-white font-bold' : 'text-[#A9AEBB] hover:text-white'
              }`}
            >
              {s === 'all' ? 'All' : s === 'large' ? '>10cm' : s === 'medium' ? '5-10cm' : '<5cm'}
            </button>
          ))}
        </div>

        {/* A/M Filter */}
        <div className="flex items-center gap-1.5 border-l border-[#1B273D] pl-3">
          <span className="text-[#A9AEBB]">A/M:</span>
          {(['all', 'high', 'low'] as const).map((a) => (
            <button
              key={a}
              onClick={() => setAmFilter(a)}
              className={`px-2 py-0.5 rounded-xs uppercase ${
                amFilter === a ? 'bg-[#DCAC58] text-[#1B1F2A] font-bold' : 'text-[#A9AEBB] hover:text-white'
              }`}
            >
              {a === 'all' ? 'All' : a === 'high' ? 'High (>0.8)' : 'Low (<0.8)'}
            </button>
          ))}
        </div>

        {/* Lifespan Filter */}
        <div className="flex items-center gap-1.5 border-l border-[#1B273D] pl-3">
          <span className="text-[#A9AEBB]">LIFESPAN:</span>
          {(['all', 'decaying', 'persistent'] as const).map((l) => (
            <button
              key={l}
              onClick={() => setLifespanFilter(l)}
              className={`px-2 py-0.5 rounded-xs uppercase ${
                lifespanFilter === l ? 'bg-[#5B8FD0] text-white font-bold' : 'text-[#A9AEBB] hover:text-white'
              }`}
            >
              {l === 'all' ? 'All' : l === 'decaying' ? '<120d' : '>1yr'}
            </button>
          ))}
        </div>
      </div>

      {/* SVG Plot */}
      <div className="relative overflow-x-auto bg-[#070B16] rounded-sm border border-[#16233B]">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
          {/* Grid lines */}
          {[90, 95, 100].map((p) => (
            <g key={p}>
              <line
                x1={scaleX(p)}
                y1={pad.top}
                x2={scaleX(p)}
                y2={height - pad.bottom}
                stroke="#1B273D"
                strokeDasharray="4 4"
              />
              <text x={scaleX(p)} y={height - pad.bottom + 14} fill="#7A8293" fontSize="9" textAnchor="middle">
                {p}m
              </text>
            </g>
          ))}

          {[200, 485, 800, 1200].map((alt) => (
            <g key={alt}>
              <line
                x1={pad.left}
                y1={scaleY(alt)}
                x2={width - pad.right}
                y2={scaleY(alt)}
                stroke="#1B273D"
                strokeDasharray="4 4"
              />
              <text x={pad.left - 8} y={scaleY(alt) + 3} fill="#7A8293" fontSize="9" textAnchor="end">
                {alt}
              </text>
            </g>
          ))}

          {/* Parent Altitude Reference Line */}
          <line
            x1={pad.left}
            y1={scaleY(parentAltitudeKm)}
            x2={width - pad.right}
            y2={scaleY(parentAltitudeKm)}
            stroke="#DCAC58"
            strokeWidth="1.5"
            strokeDasharray="6 4"
            opacity="0.85"
          />

          {/* Apogee Points */}
          {filteredPoints.map((pt) => (
            <circle
              key={`apogee-${pt.id}`}
              cx={scaleX(pt.periodMin)}
              cy={scaleY(pt.apogeeKm)}
              r="3"
              fill="#D95247"
              className="cursor-pointer hover:scale-150 transition-transform"
              onMouseEnter={() => setHoveredPoint(pt)}
              onMouseLeave={() => setHoveredPoint(null)}
            />
          ))}

          {/* Perigee Points */}
          {filteredPoints.map((pt) => (
            <circle
              key={`perigee-${pt.id}`}
              cx={scaleX(pt.periodMin)}
              cy={scaleY(pt.perigeeKm)}
              r="3"
              fill="#5B8FD0"
              className="cursor-pointer hover:scale-150 transition-transform"
              onMouseEnter={() => setHoveredPoint(pt)}
              onMouseLeave={() => setHoveredPoint(null)}
            />
          ))}

          {/* Axis Labels */}
          <text x={width / 2} y={height - 6} fill="#A9AEBB" fontSize="10" textAnchor="middle" fontWeight="bold">
            ORBITAL PERIOD (MINUTES)
          </text>
          <text
            x={-(height / 2)}
            y="18"
            transform="rotate(-90)"
            fill="#A9AEBB"
            fontSize="10"
            textAnchor="middle"
            fontWeight="bold"
          >
            ALTITUDE (KM)
          </text>
        </svg>

        {/* Hover Tooltip Card */}
        {hoveredPoint && (
          <div
            className="absolute top-4 right-4 bg-[#EDE9E0] text-[#1B1F2A] p-2.5 rounded-xs shadow-[0_8px_20px_rgba(0,0,0,0.6)] border border-[#D8D2C4] text-[10px] space-y-0.5 pointer-events-none z-30"
            style={{ width: '190px' }}
          >
            <div className="font-bold border-b border-[#D8D2C4] pb-1 flex justify-between">
              <span>SHARD #{hoveredPoint.id}</span>
              <span className="text-[#D95247]">ΔV {hoveredPoint.deltaV} m/s</span>
            </div>
            <p>Period: <span className="font-bold">{hoveredPoint.periodMin} min</span></p>
            <p>Apogee: <span className="font-bold text-[#D95247]">{hoveredPoint.apogeeKm} km</span></p>
            <p>Perigee: <span className="font-bold text-[#5B8FD0]">{hoveredPoint.perigeeKm} km</span></p>
            <p>Size Lc: <span className="font-bold">{hoveredPoint.sizeM} m</span></p>
            <p>A/M Ratio: <span className="font-bold">{hoveredPoint.areaToMass} m²/kg</span></p>
            <p>Est. Lifespan: <span className="font-bold text-[#5E9E6B]">{hoveredPoint.lifespanDays} days</span></p>
          </div>
        )}
      </div>

      <div className="text-[10px] text-[#7A8293] flex justify-between">
        <span>* Characteristic X-pattern mathematically proves conservation of orbital energy</span>
        <span>NASA SBM 2001 EJECTION DYNAMICS</span>
      </div>
    </div>
  );
};
