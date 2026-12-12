import { useState, useMemo, type FC } from 'react';

interface ManeuverCalculatorProps {
  satelliteName: string;
  noradId: number;
  currentMissDistanceKm: number;
  hoursToTca: number;
  orbitType?: string;
}

export const ManeuverCalculator: FC<ManeuverCalculatorProps> = ({
  satelliteName,
  noradId,
  currentMissDistanceKm,
  hoursToTca,
  orbitType = 'LEO'
}) => {
  // Configurable Parameters
  const [targetMarginKm, setTargetMarginKm] = useState<number>(25.0);
  const [leadTimeHours, setLeadTimeHours] = useState<number>(Math.max(2, Math.min(12, Math.round(hoursToTca * 0.7))));
  const [propulsionType, setPropulsionType] = useState<'chemical' | 'electric'>('chemical');
  const [dryMassKg, setDryMassKg] = useState<number>(260); // standard smallsat / Starlink scale

  // Delta-V Calculations
  const calculation = useMemo(() => {
    const deltaDistKm = Math.max(0, targetMarginKm - currentMissDistanceKm);
    const leadSec = leadTimeHours * 3600;

    // Linearized orbital phasing along-track displacement: delta_x = 3 * delta_t * delta_v
    // Therefore delta_v = delta_x / (3 * lead_sec)
    const requiredDeltaVMs = leadSec > 0 ? (deltaDistKm * 1000) / (3 * leadSec) : 0;
    const clampedDeltaV = Math.max(0.02, Math.min(15.0, requiredDeltaVMs));

    // Specific impulse: Chemical ~ 285s, Electric ~ 1650s
    const isp = propulsionType === 'chemical' ? 285 : 1650;
    const g0 = 9.80665;

    // Tsiolkovsky rocket equation: delta_m = m0 * (1 - exp(-delta_v / (isp * g0)))
    const fuelMassKg = dryMassKg * (1 - Math.exp(-clampedDeltaV / (isp * g0)));

    // Collision probability estimate before and after
    const pCollisionBefore = Math.min(0.08, 0.05 * Math.exp(-currentMissDistanceKm / 6.0));
    const pCollisionAfter = Math.min(1e-4, 0.05 * Math.exp(-(currentMissDistanceKm + deltaDistKm) / 6.0));

    // Simulated telecommand script
    const uplinkTimestamp = new Date(Date.now() + (hoursToTca - leadTimeHours) * 3600 * 1000).toISOString();
    const telecommandScript = `CMD:EXECUTE_ORBITAL_MANEUVER\nTARGET_NORAD:${noradId}\nBURN_EPOCH:${uplinkTimestamp}\nDELTA_V_INTRACK_MS:${clampedDeltaV.toFixed(3)}\nDIRECTION:PROGRADE\nPROPULSION:${propulsionType.toUpperCase()}\nEST_FUEL_KG:${fuelMassKg.toFixed(4)}\nCHECKSUM:0x${Math.abs(Math.round(clampedDeltaV * 10000)).toString(16).toUpperCase()}`;

    return {
      deltaDistKm,
      deltaVMs: clampedDeltaV,
      fuelGrams: Math.round(fuelMassKg * 1000),
      burnDurationSec: propulsionType === 'chemical' ? (clampedDeltaV / 0.15).toFixed(1) : (clampedDeltaV / 0.005).toFixed(0),
      pCollisionBefore: pCollisionBefore.toExponential(2),
      pCollisionAfter: pCollisionAfter.toExponential(2),
      telecommandScript
    };
  }, [targetMarginKm, leadTimeHours, propulsionType, dryMassKg, currentMissDistanceKm, hoursToTca, noradId]);

  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(calculation.telecommandScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-[#0B1426] border border-[#1B273D] rounded-sm p-4 text-[#F4F1EA] font-mono text-xs space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#16233B] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#38bdf8] animate-pulse" />
          <span className="font-bold text-xs tracking-wider text-[#38bdf8]">
            Δv MANEUVER BURN CALCULATOR // {satelliteName}
          </span>
        </div>
        <span className="text-[10px] text-[#A9AEBB]">NORAD {noradId} · {orbitType}</span>
      </div>

      {/* Sliders Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
        {/* Target Clearance Margin */}
        <div className="bg-[#070B16] p-2.5 rounded-xs border border-[#16233B]">
          <div className="flex justify-between text-[#A9AEBB] mb-1">
            <span>TARGET MARGIN:</span>
            <span className="text-[#DCAC58] font-bold">{targetMarginKm} KM</span>
          </div>
          <input
            type="range"
            min="10"
            max="60"
            step="5"
            value={targetMarginKm}
            onChange={(e) => setTargetMarginKm(Number(e.target.value))}
            className="w-full accent-[#DCAC58] cursor-pointer"
          />
          <div className="flex justify-between text-[9px] text-[#5A6861] mt-0.5">
            <span>10 km</span>
            <span>25 km (Baseline)</span>
            <span>60 km</span>
          </div>
        </div>

        {/* Burn Lead Time */}
        <div className="bg-[#070B16] p-2.5 rounded-xs border border-[#16233B]">
          <div className="flex justify-between text-[#A9AEBB] mb-1">
            <span>BURN LEAD TIME:</span>
            <span className="text-[#38bdf8] font-bold">T - {leadTimeHours}H</span>
          </div>
          <input
            type="range"
            min="1"
            max={Math.max(2, Math.round(hoursToTca))}
            step="1"
            value={leadTimeHours}
            onChange={(e) => setLeadTimeHours(Number(e.target.value))}
            className="w-full accent-[#38bdf8] cursor-pointer"
          />
          <div className="flex justify-between text-[9px] text-[#5A6861] mt-0.5">
            <span>T - 1h</span>
            <span>TCA: {hoursToTca}h</span>
          </div>
        </div>
      </div>

      {/* Propulsion & Mass Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#070B16] p-2.5 rounded-xs border border-[#16233B] text-[10px]">
        <div className="flex items-center gap-2">
          <span className="text-[#A9AEBB]">PROPULSION:</span>
          <button
            onClick={() => setPropulsionType('chemical')}
            className={`px-2 py-0.5 rounded-xs transition-colors ${
              propulsionType === 'chemical' ? 'bg-[#D95247] text-white font-bold' : 'text-[#A9AEBB] hover:text-white'
            }`}
          >
            Chemical (Isp 285s)
          </button>
          <button
            onClick={() => setPropulsionType('electric')}
            className={`px-2 py-0.5 rounded-xs transition-colors ${
              propulsionType === 'electric' ? 'bg-[#38bdf8] text-[#070B16] font-bold' : 'text-[#A9AEBB] hover:text-white'
            }`}
          >
            Electric / Hall (Isp 1650s)
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[#A9AEBB]">SPACECRAFT MASS:</span>
          <select
            value={dryMassKg}
            onChange={(e) => setDryMassKg(Number(e.target.value))}
            className="bg-[#0B1426] text-[#F4F1EA] border border-[#1B273D] rounded-xs px-2 py-0.5"
          >
            <option value={12}>12 kg (CubeSat 6U)</option>
            <option value={150}>150 kg (MicroSat)</option>
            <option value={260}>260 kg (Starlink v1.5)</option>
            <option value={800}>800 kg (SmallSat ESPA)</option>
            <option value={2200}>2200 kg (Sentinel-1)</option>
          </select>
        </div>
      </div>

      {/* Solution Metrics Display */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
        <div className="bg-[#0F192C] p-2 rounded-xs border border-[#1B273D]">
          <span className="text-[9px] text-[#A9AEBB] block">REQUIRED Δv</span>
          <span className="text-base font-bold text-[#DCAC58]">{calculation.deltaVMs.toFixed(3)} m/s</span>
        </div>
        <div className="bg-[#0F192C] p-2 rounded-xs border border-[#1B273D]">
          <span className="text-[9px] text-[#A9AEBB] block">FUEL CONSUMPTION</span>
          <span className="text-base font-bold text-[#5E9E6B]">{calculation.fuelGrams} g</span>
        </div>
        <div className="bg-[#0F192C] p-2 rounded-xs border border-[#1B273D]">
          <span className="text-[9px] text-[#A9AEBB] block">EST. BURN TIME</span>
          <span className="text-base font-bold text-[#F4F1EA]">{calculation.burnDurationSec} s</span>
        </div>
        <div className="bg-[#0F192C] p-2 rounded-xs border border-[#1B273D]">
          <span className="text-[9px] text-[#A9AEBB] block">P(COLLISION) REDUCTION</span>
          <span className="text-xs font-bold text-[#38bdf8] block mt-0.5">
            {calculation.pCollisionBefore} &rarr; {calculation.pCollisionAfter}
          </span>
        </div>
      </div>

      {/* Telecommand Script Output */}
      <div className="bg-[#070B16] p-2.5 rounded-xs border border-[#16233B]">
        <div className="flex justify-between items-center text-[10px] text-[#A9AEBB] mb-1.5">
          <span>UPLINK TELECOMMAND SCRIPT:</span>
          <button
            onClick={handleCopy}
            className="text-[#38bdf8] hover:text-white px-2 py-0.5 bg-[#101724] rounded-xs border border-[#1B273D] text-[9px] cursor-pointer"
          >
            {copied ? '✓ COPIED TO CLIPBOARD' : '📋 COPY SCRIPT'}
          </button>
        </div>
        <pre className="text-[9px] text-[#5E9E6B] overflow-x-auto p-1.5 bg-[#05070A] rounded-xs border border-[#121E33] leading-relaxed">
          {calculation.telecommandScript}
        </pre>
      </div>
    </div>
  );
};

