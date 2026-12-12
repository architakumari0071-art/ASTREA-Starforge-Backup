import { useState, useMemo, type FC } from 'react';

interface ISSThreatRadarProps {
  timeHours: number;
  eventAltitudeKm: number;
  eventName: string;
  isOpen: boolean;
  onClose: () => void;
}

export const ISSThreatRadar: FC<ISSThreatRadarProps> = ({
  timeHours,
  eventAltitudeKm,
  eventName,
  isOpen,
  onClose,
}) => {
  const [selectedStation, setSelectedStation] = useState<'ISS' | 'TIANGONG'>('ISS');
  const [dispatchedAlert, setDispatchedAlert] = useState<boolean>(false);

  // Orbital parameters of crewed stations
  const stationData = useMemo(() => {
    if (selectedStation === 'ISS') {
      return {
        name: 'INTERNATIONAL SPACE STATION (ISS)',
        noradId: 25544,
        crewCount: 7,
        crewExpedition: 'Expedition 72',
        altitudeKm: 420,
        inclinationDeg: 51.64,
        orbitalPeriodMin: 92.8,
        keepOutBoxKm: '4.0 x 50.0 x 50.0 km',
        shelterVessels: ['Crew Dragon Freedom', 'Soyuz MS-26'],
      };
    } else {
      return {
        name: 'TIANGONG SPACE STATION (CSS)',
        noradId: 48274,
        crewCount: 3,
        crewExpedition: 'Shenzhou-19',
        altitudeKm: 388,
        inclinationDeg: 41.47,
        orbitalPeriodMin: 92.2,
        keepOutBoxKm: '3.0 x 30.0 x 30.0 km',
        shelterVessels: ['Shenzhou-19 Lifeboat'],
      };
    }
  }, [selectedStation]);

  // Compute dynamic distance based on orbital period and altitude difference
  const { missDistanceKm, threatLevel, shelterTriggered, relativeVelocityKms } = useMemo(() => {
    const deltaAlt = Math.abs(eventAltitudeKm - stationData.altitudeKm);
    
    // Orbital phase modulation: every ~93 minutes stations pass near the debris plane
    const periodHours = stationData.orbitalPeriodMin / 60.0;
    const orbitalPhase = ((timeHours % periodHours) / periodHours) * Math.PI * 2;
    
    // Cloud dispersion expansion over time
    const dispersionSpread = Math.min(60.0, timeHours * 0.5);
    const minPossibleDistance = Math.max(2.8, deltaAlt - dispersionSpread);
    
    // Current sinusoidal distance modulation
    const missDist = Number(
      (minPossibleDistance + Math.abs(Math.sin(orbitalPhase * 1.5)) * (deltaAlt + 120)).toFixed(1)
    );

    const relVel = Number((14.2 + Math.cos(orbitalPhase) * 1.1).toFixed(2));

    let level: 'NOMINAL' | 'ELEVATED' | 'CRITICAL';
    let shelter = false;

    if (missDist < 8.0) {
      level = 'CRITICAL';
      shelter = true;
    } else if (missDist < 25.0) {
      level = 'ELEVATED';
    } else {
      level = 'NOMINAL';
    }

    return {
      missDistanceKm: missDist,
      threatLevel: level,
      shelterTriggered: shelter,
      relativeVelocityKms: relVel,
    };
  }, [timeHours, eventAltitudeKm, stationData]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-2xl bg-[#081224] border border-white/15 rounded-xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden font-body">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between p-4 bg-[#0B1730] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E23821] animate-ping" />
            <h3 className="font-display font-bold text-base text-[#F8FAFC]">
              HUMAN SPACEFLIGHT THREAT RADAR
            </h3>
            <span className="font-mono text-[9px] text-[#38bdf8] bg-[#38bdf8]/10 border border-[#38bdf8]/20 px-2 py-0.5 rounded-xs">
              CREW DEFENSE
            </span>
          </div>

          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center text-[#94A3B8] hover:text-white rounded-sm hover:bg-white/10 transition-colors cursor-pointer text-sm font-bold"
          >
            ✕
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Station Selection Switcher */}
          <div className="flex items-center gap-2 bg-[#050B16] p-1 rounded-sm border border-white/10 font-mono text-xs">
            <button
              onClick={() => setSelectedStation('ISS')}
              className={`flex-1 py-1.5 rounded-xs font-bold transition-all cursor-pointer ${
                selectedStation === 'ISS'
                  ? 'bg-gradient-to-r from-[#D95247] to-[#E23821] text-white shadow-xs'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              🛸 ISS (NORAD 25544) · 7 CREW
            </button>
            <button
              onClick={() => setSelectedStation('TIANGONG')}
              className={`flex-1 py-1.5 rounded-xs font-bold transition-all cursor-pointer ${
                selectedStation === 'TIANGONG'
                  ? 'bg-gradient-to-r from-[#0284c7] to-[#38bdf8] text-[#070B16] font-bold shadow-xs'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              🚀 TIANGONG CSS (NORAD 48274) · 3 CREW
            </button>
          </div>

          {/* Radar Sweep Dial & Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            {/* Visual Circular Radar */}
            <div className="sm:col-span-5 flex flex-col items-center justify-center">
              <div className="relative w-44 h-44 rounded-full border border-[#38bdf8]/30 bg-[#050B18] flex items-center justify-center overflow-hidden shadow-[inset_0_0_25px_rgba(56,189,248,0.15)]">
                {/* Radar Grid Rings */}
                <div className="absolute inset-4 rounded-full border border-[#38bdf8]/20" />
                <div className="absolute inset-10 rounded-full border border-[#38bdf8]/25" />
                <div className="absolute inset-16 rounded-full border border-dashed border-[#E23821]/40" />

                {/* Crosshairs */}
                <div className="absolute w-full h-[1px] bg-[#38bdf8]/20" />
                <div className="absolute h-full w-[1px] bg-[#38bdf8]/20" />

                {/* Spinning Radar Sweep */}
                <div
                  className="absolute inset-0 origin-center rounded-full pointer-events-none"
                  style={{
                    background: 'conic-gradient(from 0deg, rgba(56,189,248,0.35) 0deg, transparent 60deg)',
                    animation: 'spin 3s linear infinite',
                  }}
                />

                {/* Target Blip (ISS / CSS Center) */}
                <div className="relative z-10 w-3 h-3 rounded-full bg-[#38bdf8] shadow-[0_0_10px_#38bdf8]" />

                {/* Incoming Debris Shards Blip */}
                <div
                  className="absolute z-10 w-2.5 h-2.5 rounded-full bg-[#E23821] shadow-[0_0_10px_#E23821] animate-ping"
                  style={{
                    top: `${Math.max(15, Math.min(85, 50 - missDistanceKm * 0.3))}%`,
                    left: `${Math.max(15, Math.min(85, 50 + missDistanceKm * 0.3))}%`,
                  }}
                />
              </div>
              <span className="font-mono text-[9px] text-[#64748B] mt-2">
                POLAR SCAN · RANGE: 100 KM
              </span>
            </div>

            {/* Readouts & Threat Meter */}
            <div className="sm:col-span-7 space-y-3 font-mono">
              <div className="bg-[#050B16] p-3.5 rounded-lg border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#94A3B8]">CURRENT CONJUNCTION:</span>
                  <span className="font-bold text-[#F8FAFC]">{stationData.name.split(' ')[0]} vs {eventName}</span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] text-[#94A3B8]">MISS DISTANCE:</span>
                  <span className={`text-2xl font-display font-extrabold ${
                    threatLevel === 'CRITICAL' ? 'text-[#E23821] animate-pulse' : threatLevel === 'ELEVATED' ? 'text-[#E5AC44]' : 'text-[#10B981]'
                  }`}>
                    {missDistanceKm} <span className="text-xs font-mono">km</span>
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                  <span>RELATIVE VELOCITY:</span>
                  <span className="text-[#38bdf8] font-bold">{relativeVelocityKms} km/s</span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                  <span>EXPEDITION CREW:</span>
                  <span className="text-[#F8FAFC] font-semibold">{stationData.crewCount} Astronauts ({stationData.crewExpedition})</span>
                </div>
              </div>

              {/* Status Threat Banner */}
              <div className={`p-3 rounded-lg border flex items-center gap-3 ${
                threatLevel === 'CRITICAL'
                  ? 'bg-[#E23821]/15 border-[#E23821]/50 text-[#F8FAFC]'
                  : threatLevel === 'ELEVATED'
                  ? 'bg-[#E5AC44]/15 border-[#E5AC44]/40 text-[#F8FAFC]'
                  : 'bg-[#10B981]/15 border-[#10B981]/40 text-[#F8FAFC]'
              }`}>
                <span className="text-xl">
                  {threatLevel === 'CRITICAL' ? '🚨' : threatLevel === 'ELEVATED' ? '⚠️' : '✅'}
                </span>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider">
                    {threatLevel === 'CRITICAL'
                      ? 'RED CONJUNCTION: CREW SHELTER ADVISORY'
                      : threatLevel === 'ELEVATED'
                      ? 'AMBER CONJUNCTION: ELEVATED VIGILANCE'
                      : 'GREEN: NOMINAL TRAJECTORY'}
                  </div>
                  <div className="text-[10px] text-[#94A3B8] font-sans mt-0.5">
                    {threatLevel === 'CRITICAL'
                      ? 'Debris cloud intersects keep-out zone. Crew ordered to retreat to return capsules and close module hatches.'
                      : threatLevel === 'ELEVATED'
                      ? 'Close orbital pass expected within 2 orbits. Flight dynamics tracking trajectory updates.'
                      : 'Clear corridor. Debris swath maintains safe distance outside keep-out sphere.'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Emergency Procedure Card */}
          {shelterTriggered && (
            <div className="bg-[#1C0D12] border border-[#E23821]/40 p-3.5 rounded-lg font-mono text-xs space-y-2">
              <div className="flex items-center justify-between text-[#E23821] font-bold">
                <span>⚠️ FLIGHT CONTROLLER ADVISORY PROTOCOL // FORM-408</span>
                <span>STATUS: RED</span>
              </div>
              <ul className="text-[11px] text-[#CBD5E1] list-disc list-inside space-y-1">
                <li>Order Expedition {stationData.crewExpedition} crew to ingress return spacecraft ({stationData.shelterVessels.join(' & ')}).</li>
                <li>Close internal hatches between US OS, Columbus, Kibo, and Russian SM modules.</li>
                <li>Prepare for rapid undocking / emergency deorbit sequence if impact causes depressurization.</li>
              </ul>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <span className="font-mono text-[9px] text-[#64748B]">
              NASA CARA / ROSCOSMOS TSUP PROTOCOL EMULATOR
            </span>

            <button
              onClick={() => setDispatchedAlert(true)}
              disabled={dispatchedAlert}
              className={`px-4 py-2 font-mono text-xs font-bold uppercase rounded-sm transition-all cursor-pointer ${
                dispatchedAlert
                  ? 'bg-[#10B981] text-white cursor-default'
                  : 'bg-gradient-to-r from-[#D95247] to-[#E23821] hover:from-[#E23821] hover:to-[#C82D18] text-white shadow-md'
              }`}
            >
              {dispatchedAlert ? '✓ CAPCOM ADVISORY DISPATCHED' : '📡 DISPATCH CAPCOM ADVISORY'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

