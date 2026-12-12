import { useState, useMemo, type FC } from 'react';

interface GroundTrackMapProps {
  timeDay: number;
  eventIndex: number;
  selectedSatelliteName?: string;
  selectedNoradId?: number | null;
  className?: string;
}

interface GroundStation {
  name: string;
  lat: number;
  lon: number;
  network: string;
}

const GROUND_STATIONS: GroundStation[] = [
  { name: 'Svalbard (SGS)', lat: 78.22, lon: 15.4, network: 'KSAT Polar' },
  { name: 'Goldstone (GDS)', lat: 35.42, lon: -116.89, network: 'NASA DSN' },
  { name: 'Madrid (MDS)', lat: 40.43, lon: -4.25, network: 'NASA DSN' },
  { name: 'Canberra (CDS)', lat: -35.4, lon: 148.98, network: 'NASA DSN' },
  { name: 'Kourou (KRU)', lat: 5.25, lon: -52.8, network: 'ESA ESTRACK' },
  { name: 'Kiruna (KRN)', lat: 67.85, lon: 20.96, network: 'ESA ESTRACK' }
];

export const GroundTrackMap: FC<GroundTrackMapProps> = ({
  timeDay,
  eventIndex,
  selectedSatelliteName = 'STARLINK-31696',
  selectedNoradId = 59435,
  className = ''
}) => {
  const [hoveredStation, setHoveredStation] = useState<GroundStation | null>(null);

  // SVG coordinate transformation: lon [-180, 180] -> [0, 800], lat [-90, 90] -> [400, 0]
  const width = 800;
  const height = 400;

  const lonToX = (lon: number) => ((lon + 180) / 360) * width;
  const latToY = (lat: number) => ((90 - lat) / 180) * height;

  // Compute sinusoidal ground track for selected satellite
  // Starlink inclination ~ 53.0 deg, Cosmos ~ 82.57 deg
  const isCosmos = eventIndex === 0;
  const satInc = selectedSatelliteName.includes('COSMOS') ? 82.57 : 53.05;
  const meanMotion = 15.06; // rev/day
  const earthRotRate = 360.0; // deg/day

  // Generate ground track path points over 1.5 orbits around current time
  const groundTrackPoints = useMemo(() => {
    const pts: { x: number; y: number }[] = [];
    const tStart = timeDay - 0.04;
    const tEnd = timeDay + 0.04;
    const steps = 140;

    for (let i = 0; i <= steps; i++) {
      const t = tStart + (i / steps) * (tEnd - tStart);
      const revs = t * meanMotion;
      const u = revs * 2 * Math.PI; // argument of latitude

      const lat = (Math.asin(Math.sin((satInc * Math.PI) / 180) * Math.sin(u)) * 180) / Math.PI;
      const lonAsc = -t * earthRotRate + (selectedNoradId ? (selectedNoradId % 360) : 45);
      const dLon = (Math.atan2(Math.cos((satInc * Math.PI) / 180) * Math.sin(u), Math.cos(u)) * 180) / Math.PI;
      let lon = (lonAsc + dLon) % 360;
      if (lon > 180) lon -= 360;
      if (lon < -180) lon += 360;

      pts.push({ x: lonToX(lon), y: latToY(lat) });
    }
    return pts;
  }, [timeDay, satInc, meanMotion, earthRotRate, selectedNoradId]);

  // Current Sub-satellite Point
  const currentSubSat = useMemo(() => {
    const revs = timeDay * meanMotion;
    const u = revs * 2 * Math.PI;
    const lat = (Math.asin(Math.sin((satInc * Math.PI) / 180) * Math.sin(u)) * 180) / Math.PI;
    const lonAsc = -timeDay * earthRotRate + (selectedNoradId ? (selectedNoradId % 360) : 45);
    const dLon = (Math.atan2(Math.cos((satInc * Math.PI) / 180) * Math.sin(u), Math.cos(u)) * 180) / Math.PI;
    let lon = (lonAsc + dLon) % 360;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    return { lat, lon, x: lonToX(lon), y: latToY(lat) };
  }, [timeDay, satInc, meanMotion, earthRotRate, selectedNoradId]);

  // Debris Cloud Ground Swath Center
  const debrisSwathLat = (Math.sin(timeDay * 15.3 * Math.PI * 2) * 82.57);
  const debrisSwathLon = ((-timeDay * earthRotRate * 1.05 + 120) % 360) - 180;

  return (
    <div className={`relative w-full bg-[#0B1426] border border-[#1B273D] rounded-sm p-3 font-mono text-[#F4F1EA] ${className}`}>
      {/* Top Header Telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#16233B] pb-2 mb-2 text-[10px]">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#38bdf8] animate-pulse" />
          <span className="font-bold text-xs tracking-wider text-[#38bdf8]">
            2D MERCATOR GROUND TRACK & FOOTPRINT
          </span>
          <span className="text-[#A9AEBB]">
            // {selectedSatelliteName}
          </span>
        </div>
        <div className="flex items-center gap-4 text-[9px] text-[#A9AEBB]">
          <span>LAT: <span className="text-[#F4F1EA] font-bold">{currentSubSat.lat.toFixed(2)}°</span></span>
          <span>LON: <span className="text-[#F4F1EA] font-bold">{currentSubSat.lon.toFixed(2)}°</span></span>
          <span>ALT: <span className="text-[#DCAC58] font-bold">540 km</span></span>
          <span>GROUND SPEED: <span className="text-[#5E9E6B] font-bold">7.59 km/s</span></span>
        </div>
      </div>

      {/* SVG Map Canvas */}
      <div className="relative overflow-x-auto bg-[#070B16] rounded-xs border border-[#16233B]">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
          {/* Deep Navy Ocean Base */}
          <rect x="0" y="0" width={width} height={height} fill="#0A1220" />

          {/* Latitude & Longitude Grids */}
          {[-120, -60, 0, 60, 120].map((lon) => (
            <line
              key={`grid-lon-${lon}`}
              x1={lonToX(lon)}
              y1="0"
              x2={lonToX(lon)}
              y2={height}
              stroke="#16233B"
              strokeWidth="0.8"
              strokeDasharray="2 3"
            />
          ))}
          {[-60, -30, 0, 30, 60].map((lat) => (
            <line
              key={`grid-lat-${lat}`}
              x1="0"
              y1={latToY(lat)}
              x2={width}
              y2={latToY(lat)}
              stroke="#16233B"
              strokeWidth="0.8"
              strokeDasharray="2 3"
            />
          ))}

          {/* Equator & Prime Meridian Highlights */}
          <line x1="0" y1={latToY(0)} x2={width} y2={latToY(0)} stroke="#2A3F66" strokeWidth="1" />
          <line x1={lonToX(0)} y1="0" x2={lonToX(0)} y2={height} stroke="#2A3F66" strokeWidth="1" />

          {/* Continent Silhouettes (Simplified Vector Outlines) */}
          {/* North America */}
          <path
            d="M 120,80 L 190,70 L 260,110 L 270,170 L 220,210 L 180,240 L 140,210 L 100,140 Z"
            fill="#12233F"
            stroke="#1E3A66"
            strokeWidth="0.8"
          />
          {/* South America */}
          <path
            d="M 220,240 L 270,250 L 300,310 L 260,370 L 220,350 L 200,280 Z"
            fill="#12233F"
            stroke="#1E3A66"
            strokeWidth="0.8"
          />
          {/* Europe & Africa */}
          <path
            d="M 390,90 L 480,80 L 520,130 L 460,160 L 430,130 Z"
            fill="#12233F"
            stroke="#1E3A66"
            strokeWidth="0.8"
          />
          <path
            d="M 420,170 L 500,180 L 530,260 L 480,340 L 430,300 L 400,230 Z"
            fill="#12233F"
            stroke="#1E3A66"
            strokeWidth="0.8"
          />
          {/* Asia & Australia */}
          <path
            d="M 520,80 L 710,90 L 750,180 L 680,220 L 580,210 L 530,140 Z"
            fill="#12233F"
            stroke="#1E3A66"
            strokeWidth="0.8"
          />
          <path
            d="M 670,280 L 740,280 L 760,340 L 700,360 L 660,320 Z"
            fill="#12233F"
            stroke="#1E3A66"
            strokeWidth="0.8"
          />

          {/* Debris Cloud Hazardous Swath Footprint */}
          <ellipse
            cx={lonToX(debrisSwathLon)}
            cy={latToY(debrisSwathLat)}
            rx="55"
            ry="30"
            fill="#ff3b30"
            fillOpacity="0.22"
            stroke="#ff3b30"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
          <text
            x={lonToX(debrisSwathLon)}
            y={latToY(debrisSwathLat) - 18}
            fill="#ff4d2e"
            fontSize="8"
            fontWeight="bold"
            textAnchor="middle"
          >
            DEBRIS CLOUD SWATH
          </text>

          {/* Ground Track Polyline */}
          {groundTrackPoints.map((pt, idx) => {
            if (idx === 0) return null;
            const prev = groundTrackPoints[idx - 1];
            // Don't draw line crossing edge from +180 to -180
            if (Math.abs(pt.x - prev.x) > width / 2) return null;
            return (
              <line
                key={`gt-${idx}`}
                x1={prev.x}
                y1={prev.y}
                x2={pt.x}
                y2={pt.y}
                stroke="#38bdf8"
                strokeWidth="1.6"
                strokeOpacity="0.75"
              />
            );
          })}

          {/* Ground Station Markers with Visibility Cones */}
          {GROUND_STATIONS.map((gs) => {
            const gx = lonToX(gs.lon);
            const gy = latToY(gs.lat);
            return (
              <g key={gs.name} onMouseEnter={() => setHoveredStation(gs)} onMouseLeave={() => setHoveredStation(null)}>
                <circle cx={gx} cy={gy} r="18" fill="#5E9E6B" fillOpacity="0.12" stroke="#5E9E6B" strokeWidth="0.8" strokeDasharray="2 2" />
                <circle cx={gx} cy={gy} r="3" fill="#5E9E6B" />
                <text x={gx + 5} y={gy - 4} fill="#5E9E6B" fontSize="7" fontWeight="bold">
                  {gs.name.split(' ')[0]}
                </text>
              </g>
            );
          })}

          {/* Current Sub-Satellite Point Indicator */}
          <circle cx={currentSubSat.x} cy={currentSubSat.y} r="12" fill="none" stroke="#DCAC58" strokeWidth="1.2" strokeDasharray="2 2" />
          <circle cx={currentSubSat.x} cy={currentSubSat.y} r="4.5" fill="#DCAC58" />
          <text x={currentSubSat.x + 8} y={currentSubSat.y - 8} fill="#DCAC58" fontSize="8" fontWeight="bold">
            {selectedSatelliteName.slice(0, 12)}
          </text>
        </svg>

        {/* Hovered Station Tooltip */}
        {hoveredStation && (
          <div className="absolute bottom-2 left-2 bg-[#EDE9E0] text-[#1B1F2A] px-2 py-1 rounded-xs border border-[#D8D2C4] text-[9px] pointer-events-none">
            <span className="font-bold">{hoveredStation.name}</span> ({hoveredStation.network}) · Lat: {hoveredStation.lat}°, Lon: {hoveredStation.lon}°
          </div>
        )}
      </div>

      {/* Footer Legend */}
      <div className="flex flex-wrap justify-between items-center text-[9px] text-[#A9AEBB] mt-2 pt-1 border-t border-[#16233B]">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#38bdf8]" /> Ground Track</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#ff3b30]" /> Debris Footprint</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#5E9E6B]" /> Ground Station Cone</span>
          <span className="flex items-center gap-1 text-[#DCAC58]">● Target Satellite</span>
        </div>
        <span>SYNCHRONIZED SGP4 SUBSATELLITE PROJECTION</span>
      </div>
    </div>
  );
};

