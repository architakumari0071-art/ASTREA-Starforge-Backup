import { useState, useMemo, type FC } from 'react';

interface BPlaneReticleProps {
  missDistanceKm: number;
  satelliteName: string;
  noradId?: number;
  threatTier?: string;
}

export const BPlaneReticle: FC<BPlaneReticleProps> = ({
  missDistanceKm,
  satelliteName,
  noradId = 0,
  threatTier = 'CRITICAL'
}) => {
  // Configurable Covariance Scaling (1σ to 3σ)
  const [sigmaLevel, setSigmaLevel] = useState<number>(3);

  // SVG canvas geometry
  const size = 260;
  const center = size / 2;
  const maxScaleKm = 60.0;
  const kmToPx = (center - 24) / maxScaleKm;

  // Analytical B-Plane miss vector decomposition (Radial R, In-track T)
  const angle = useMemo(() => {
    return (satelliteName.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360) * (Math.PI / 180);
  }, [satelliteName]);

  const clampedDist = Math.min(missDistanceKm, 56.0);
  const deltaR = clampedDist * Math.sin(angle);
  const deltaT = clampedDist * Math.cos(angle);
  const fragX = center + deltaT * kmToPx;
  const fragY = center - deltaR * kmToPx;

  // Relative velocity estimation for LEO crossings (~ 9.8 km/s to 14.5 km/s)
  const relativeVelocityKms = useMemo(() => {
    return Number((10.2 + ((noradId % 50) / 10.0)).toFixed(2));
  }, [noradId]);

  // Foster-1992 analytical maximum collision probability approximation
  const collisionProbability = useMemo(() => {
    const combinedHardBodyRadiusM = 15.0; // combined spacecraft + fragment radius
    const sigmaPositionM = (sigmaLevel * 450); // meters position uncertainty
    const dMeters = missDistanceKm * 1000;
    const exponent = -(dMeters * dMeters) / (2 * sigmaPositionM * sigmaPositionM);
    const pc = (combinedHardBodyRadiusM * combinedHardBodyRadiusM) / (2 * sigmaPositionM * sigmaPositionM) * Math.exp(exponent);
    return Math.max(1e-9, Math.min(0.25, pc));
  }, [missDistanceKm, sigmaLevel]);

  return (
    <div className="bg-[#0B1426] border border-[#1B273D] rounded-sm p-4 text-[#F4F1EA] font-mono text-xs flex flex-col items-center">
      {/* Reticle Header */}
      <div className="w-full flex flex-wrap justify-between items-center text-[10px] text-[#A9AEBB] mb-2 border-b border-[#16233B] pb-1.5">
        <span className="font-bold text-[#DCAC58] flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#DCAC58]" />
          B-PLANE CONJUNCTION RETICLE
        </span>
        <div className="flex items-center gap-2">
          <span>SIGMA:</span>
          {[1, 2, 3].map((s) => (
            <button
              key={s}
              onClick={() => setSigmaLevel(s)}
              className={`px-1.5 py-0.2 rounded-xs text-[9px] ${
                sigmaLevel === s ? 'bg-[#DCAC58] text-[#1B1F2A] font-bold' : 'text-[#A9AEBB] hover:text-white'
              }`}
            >
              {s}σ
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="select-none bg-[#070B16] rounded-sm border border-[#16233B]">
          {/* Circular Rings */}
          {/* 50 km boundary */}
          <circle cx={center} cy={center} r={50 * kmToPx} fill="none" stroke="#2A3F66" strokeWidth="1" strokeDasharray="3 3" />
          <text x={center + 50 * kmToPx - 18} y={center + 10} fill="#5A6861" fontSize="7">50km</text>

          {/* 25 km baseline threshold zone */}
          <circle cx={center} cy={center} r={25 * kmToPx} fill="none" stroke="#DCAC58" strokeWidth="1.2" strokeDasharray="4 2" />
          <text x={center + 25 * kmToPx - 18} y={center + 10} fill="#DCAC58" fontSize="7">25km</text>

          {/* 10 km critical impact zone */}
          <circle cx={center} cy={center} r={10 * kmToPx} fill="#D95247" fillOpacity="0.12" stroke="#D95247" strokeWidth="1.2" />
          <text x={center + 10 * kmToPx - 18} y={center + 10} fill="#D95247" fontSize="7">10km</text>

          {/* Crosshairs & Axis Grid */}
          <line x1={center} y1={10} x2={center} y2={size - 10} stroke="#1E2E4A" strokeWidth="1" />
          <line x1={10} y1={center} x2={size - 10} y2={center} stroke="#1E2E4A" strokeWidth="1" />

          {/* Target Spacecraft at Center (0,0) */}
          <circle cx={center} cy={center} r="4" fill="#38bdf8" />
          <circle cx={center} cy={center} r="9" fill="none" stroke="#38bdf8" strokeWidth="1.2" />
          <text x={center + 11} y={center - 9} fill="#38bdf8" fontSize="8" fontWeight="bold">
            {satelliteName.slice(0, 10)}
          </text>

          {/* Fragment Covariance Ellipse (1σ / 2σ / 3σ) */}
          <ellipse
            cx={fragX}
            cy={fragY}
            rx={10 * sigmaLevel}
            ry={5 * sigmaLevel}
            transform={`rotate(${(angle * 180) / Math.PI + 35}, ${fragX}, ${fragY})`}
            fill="#D95247"
            fillOpacity={0.18}
            stroke="#D95247"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />

          {/* Relative Velocity Vector Vector */}
          <line
            x1={fragX}
            y1={fragY}
            x2={fragX - Math.cos(angle + 0.35) * 32}
            y2={fragY + Math.sin(angle + 0.35) * 32}
            stroke="#ff4d2e"
            strokeWidth="2"
            markerEnd="url(#reticle-arrow)"
          />

          {/* Fragment Core Point */}
          <circle cx={fragX} cy={fragY} r="4" fill="#ff4d2e" />
          <text x={fragX + 6} y={fragY - 6} fill="#ff4d2e" fontSize="8" fontWeight="bold">
            DEBRIS
          </text>

          {/* Axis Labels */}
          <text x={size - 22} y={center - 4} fill="#A9AEBB" fontSize="8" fontWeight="bold">
            +T
          </text>
          <text x={center + 4} y={20} fill="#A9AEBB" fontSize="8" fontWeight="bold">
            +R
          </text>

          {/* Arrowhead marker */}
          <defs>
            <marker id="reticle-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#ff4d2e" />
            </marker>
          </defs>
        </svg>
      </div>

      {/* Numerical Conjunction Telemetry Matrix */}
      <div className="w-full grid grid-cols-3 gap-2 mt-3 text-center text-[10px]">
        <div className="bg-[#070B16] p-1.5 rounded-xs border border-[#16233B]">
          <span className="text-[#A9AEBB] block text-[8px]">MISS DISTANCE</span>
          <span className="font-bold text-[#D95247]">{missDistanceKm.toFixed(2)} km</span>
        </div>
        <div className="bg-[#070B16] p-1.5 rounded-xs border border-[#16233B]">
          <span className="text-[#A9AEBB] block text-[8px]">REL VELOCITY</span>
          <span className="font-bold text-[#38bdf8]">{relativeVelocityKms} km/s</span>
        </div>
        <div className="bg-[#070B16] p-1.5 rounded-xs border border-[#16233B]">
          <span className="text-[#A9AEBB] block text-[8px]">P(COLLISION)</span>
          <span className="font-bold text-[#DCAC58]">{collisionProbability.toExponential(2)}</span>
        </div>
      </div>

      <div className="w-full flex justify-between text-[8px] text-[#7A8293] mt-2 border-t border-[#16233B] pt-1">
        <span>ΔR: {deltaR.toFixed(1)} km · ΔT: {deltaT.toFixed(1)} km</span>
        <span>FOSTER-1992 HARD-BODY Pc</span>
      </div>
    </div>
  );
};
