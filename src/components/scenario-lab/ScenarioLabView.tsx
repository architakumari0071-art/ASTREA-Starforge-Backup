import { useState, useEffect, useMemo, type FC } from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  BarChart,
  Bar,
  Legend
} from 'recharts';
import {
  FlaskConical,
  Play,
  GitCompare,
  Plus,
  Trash2,
  Zap,
  ShieldCheck,
  ShieldAlert,
  Gauge,
  Activity,
  Download,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { RibbonBadge } from '../common/RibbonBadge';
import {
  ScenarioLabRequest,
  ScenarioLabResult,
  ScenarioPreset,
  ScenarioBreakupType,
  FALLBACK_PRESETS,
  fetchScenarioPresets,
  runScenarioLab,
  exportComparisonJson
} from '../../services/scenarioLabApi';

interface ScenarioLabViewProps {
  onOpenConsole?: () => void;
}

const R_EARTH_KM = 6378.137;
const MU_EARTH = 398600.4418;

export const ScenarioLabView: FC<ScenarioLabViewProps> = ({ onOpenConsole }) => {
  const [presets, setPresets] = useState<ScenarioPreset[]>(FALLBACK_PRESETS);
  const [params, setParams] = useState<ScenarioLabRequest>(FALLBACK_PRESETS[0].params);

  const [activeResult, setActiveResult] = useState<ScenarioLabResult | null>(null);
  const [pinnedScenarios, setPinnedScenarios] = useState<ScenarioLabResult[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'ranking' | 'gabbard' | 'compare'>('ranking');

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isComparingPair, setIsComparingPair] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Derived real-time physics indicators as sliders move
  const liveOrbitalSpeedKms = useMemo(() => {
    return Math.sqrt(MU_EARTH / (R_EARTH_KM + params.altitude_km));
  }, [params.altitude_km]);

  const liveSpecificEnergyJg = useMemo(() => {
    return (params.impact_energy_mj * 1000.0) / Math.max(params.mass_kg, 1.0);
  }, [params.impact_energy_mj, params.mass_kg]);

  const liveRegime = liveSpecificEnergyJg >= 40.0 ? 'CATASTROPHIC' : 'NON_CATASTROPHIC';

  const altitudeCorridorLabel = useMemo(() => {
    if (params.altitude_km < 350) return 'VLEO · HIGH DRAG';
    if (params.altitude_km <= 450) return 'ISS / HABITAT CORRIDOR';
    if (params.altitude_km <= 600) return 'COMMERCIAL LEO (STARLINK)';
    if (params.altitude_km <= 950) return 'POLAR SSO / EO CORRIDOR';
    return 'UPPER LEO / MEO TRANSITION';
  }, [params.altitude_km]);

  // Load presets and execute initial baseline run on mount
  useEffect(() => {
    let mounted = true;
    fetchScenarioPresets().then((list) => {
      if (mounted && list.length > 0) {
        setPresets(list);
      }
    });

    // Run default preset immediately so judges see real physics right away
    setIsRunning(true);
    runScenarioLab(FALLBACK_PRESETS[0].params)
      .then((res) => {
        if (!mounted) return;
        setActiveResult(res);
        setPinnedScenarios([res]);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Failed to initialize Scenario Lab');
      })
      .finally(() => {
        if (mounted) setIsRunning(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleRunScenario = async (autoPin: boolean = true) => {
    setIsRunning(true);
    setError(null);
    try {
      const res = await runScenarioLab(params);
      setActiveResult(res);
      if (autoPin) {
        setPinnedScenarios((prev) => [res, ...prev.slice(0, 5)]);
      }
    } catch (err: any) {
      setError(err.message || 'Scenario simulation failed');
    } finally {
      setIsRunning(false);
    }
  };

  // Instant A vs B comparison demo for judges
  const handleRunComparisonPair = async () => {
    setIsComparingPair(true);
    setError(null);
    try {
      const issPreset = presets[0]?.params || FALLBACK_PRESETS[0].params;
      const ssoPreset = presets[2]?.params || FALLBACK_PRESETS[2].params;
      const explPreset = presets[1]?.params || FALLBACK_PRESETS[1].params;

      const [resA, resB, resC] = await Promise.all([
        runScenarioLab(issPreset),
        runScenarioLab(explPreset),
        runScenarioLab(ssoPreset)
      ]);
      setActiveResult(resA);
      setPinnedScenarios([resA, resB, resC]);
      setActiveSubTab('compare');
    } catch (err: any) {
      setError(err.message || 'Comparison benchmark failed');
    } finally {
      setIsComparingPair(false);
    }
  };

  const handleSyncKineticEnergy = () => {
    // Classic kinetic energy E = 0.5 * m_imp * v^2 (assuming ~10% projectile mass fraction or 100 kg impactor)
    const impactorMassKg = Math.max(25, Math.min(500, params.mass_kg * 0.1));
    const energyJ = 0.5 * impactorMassKg * Math.pow(params.velocity_kms * 1000, 2);
    const energyMj = Math.round(energyJ / 1e6);
    setParams((prev) => ({
      ...prev,
      impact_energy_mj: Math.max(10, Math.min(50000, energyMj))
    }));
  };

  const handleApplyPreset = (preset: ScenarioPreset) => {
    setParams({ ...preset.params });
  };

  const handleRemovePinned = (scenarioId: string) => {
    setPinnedScenarios((prev) => prev.filter((s) => s.scenario_id !== scenarioId));
  };

  // Prepare comparison bar chart data
  const comparisonChartData = useMemo(() => {
    return pinnedScenarios.map((sc, idx) => ({
      label: `#${idx + 1} ${sc.params.name.slice(0, 18)}`,
      AtRisk: sc.mitigation_summary.at_risk_count,
      Mitigated: sc.mitigation_summary.mitigated_count,
      TopRisk: Math.round(sc.top_threat_risk_score),
      RiskReducedPct: sc.mitigation_summary.risk_reduction_pct,
      OrbitingFragsDiv10: Math.round(sc.cloud_stats.valid_orbiting_fragments / 10)
    }));
  }, [pinnedScenarios]);

  // Baseline for delta calculation in comparison matrix
  const baselineScenario = pinnedScenarios[0] || null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 w-full flex flex-col gap-6 text-[#F4F1EA]">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/10 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <RibbonBadge number="04" label="INTERACTIVE SCENARIO LAB" tilt={-1.5} />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#38bdf8]/15 text-[#38bdf8] border border-[#38bdf8]/30">
              <FlaskConical className="w-3 h-3" />
              NASA SBM + SGP4 SANDBOX
            </span>
          </div>

          <h1 className="font-display font-extrabold text-3xl sm:text-5xl text-[#F4F1EA] tracking-tight mt-4">
            Hypothetical Breakup <span className="text-[#E5AC44]">Scenario Lab</span>
          </h1>
          <p className="text-[#A9AEBB] text-sm sm:text-base max-w-3xl mt-2 leading-relaxed">
            Configure impact energy, parent mass, orbital altitude, velocity, inclination, and fragment count to synthesize hypothetical debris breakups, execute real SGP4 + cKDTree screening, and compare mitigation outcomes side by side.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleRunComparisonPair}
            disabled={isComparingPair || isRunning}
            className="px-4 py-2.5 bg-[#0C172E] hover:bg-[#132347] border border-[#38bdf8]/50 hover:border-[#38bdf8] text-[#38bdf8] font-mono text-xs font-bold rounded-xs transition-all flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
          >
            <GitCompare className={`w-4 h-4 ${isComparingPair ? 'animate-spin' : ''}`} />
            {isComparingPair ? 'RUNNING 3-SCENARIO BENCHMARK...' : 'BENCHMARK 3 PRESETS SIDE-BY-SIDE'}
          </button>

          {onOpenConsole && (
            <button
              onClick={onOpenConsole}
              className="px-4 py-2.5 bg-[#0E1A33] hover:bg-[#162A4E] border border-white/15 text-[#F4F1EA] font-mono text-xs font-bold rounded-xs transition-colors cursor-pointer"
            >
              LIVE CONSOLE →
            </button>
          )}
        </div>
      </div>

      {/* Quick Presets Bar */}
      <div className="bg-[#081224]/85 border border-white/10 rounded-xl p-4 shadow-lg">
        <div className="flex items-center justify-between mb-2.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
            QUICK HYPOTHETICAL PRESETS (CLICK TO LOAD PARAMETERS):
          </span>
          <span className="font-mono text-[10px] text-[#64748B]">
            PINNED FOR COMPARISON: <strong className="text-[#38bdf8]">{pinnedScenarios.length}</strong>
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {presets.map((preset) => {
            const isActivePreset = params.name === preset.params.name;
            return (
              <button
                key={preset.preset_id}
                onClick={() => handleApplyPreset(preset)}
                className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                  isActivePreset
                    ? 'bg-[#E5AC44]/15 border-[#E5AC44] shadow-[0_0_14px_rgba(229,172,68,0.2)]'
                    : 'bg-[#050B14]/70 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="font-mono text-xs font-bold text-[#F4F1EA] truncate">
                  {preset.title}
                </div>
                <div className="font-mono text-[10px] text-[#94A3B8] mt-1 truncate">
                  {preset.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="bg-[#7F1D1D]/80 border border-[#E23821] text-[#FECACA] p-3.5 rounded-lg flex items-center gap-3 font-mono text-xs">
          <AlertTriangle className="w-4 h-4 text-[#E23821] flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split Grid: Left Controls (4 cols) + Right Analysis & Comparison (8 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PANEL: Breakup Parameter Synthesizer */}
        <div className="lg:col-span-4 bg-[#EDE9E0] text-[#1B1F2A] rounded-sm border border-[#D8D2C4] shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-5 relative"
          style={{
            clipPath: 'polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 0 100%)'
          }}
        >
          {/* Paper fold corner */}
          <span
            className="absolute top-0 right-0 w-3.5 h-3.5 bg-[#D4CEBF] pointer-events-none"
            style={{ clipPath: 'polygon(0 0, 100% 100%, 0 100%)' }}
          />

          <div className="flex items-center justify-between border-b border-[#C5BCAC] pb-3 mb-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#7A7569] font-bold">
                BREAKUP SYNTHESIZER
              </span>
              <h2 className="font-display font-extrabold text-xl text-[#1B1F2A]">
                Event Parameters
              </h2>
            </div>
            <span
              className={`px-2 py-0.5 rounded-xs font-mono text-[10px] font-bold border ${
                liveRegime === 'CATASTROPHIC'
                  ? 'bg-[#D95247]/15 border-[#D95247] text-[#B91C1C]'
                  : 'bg-[#E5AC44]/20 border-[#B45309] text-[#92400E]'
              }`}
            >
              {liveRegime}
            </span>
          </div>

          <div className="space-y-4 font-mono text-xs">
            {/* Scenario Name */}
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#555A68] mb-1">
                Scenario Label
              </label>
              <input
                type="text"
                value={params.name}
                onChange={(e) => setParams({ ...params, name: e.target.value })}
                className="w-full bg-[#E2DBD0] border border-[#C5BCAC] px-3 py-1.5 rounded-xs text-[#1B1F2A] font-bold focus:outline-none focus:border-[#D95247]"
              />
            </div>

            {/* Breakup Mechanism */}
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#555A68] mb-1">
                Breakup Mechanism
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['collision', 'explosion', 'asat_kinetic'] as ScenarioBreakupType[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setParams({ ...params, event_type: mode })}
                    className={`py-1.5 px-2 rounded-xs text-[10px] font-bold uppercase border cursor-pointer transition-colors ${
                      params.event_type === mode
                        ? 'bg-[#1B273D] text-[#F4F1EA] border-[#1B273D]'
                        : 'bg-[#E2DBD0] text-[#555A68] border-[#C5BCAC] hover:bg-[#D8D0C3]'
                    }`}
                  >
                    {mode === 'asat_kinetic' ? 'ASAT' : mode}
                  </button>
                ))}
              </div>
            </div>

            {/* 1. Impact Energy (MJ) */}
            <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#CFC7B8]">
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#1B1F2A] uppercase text-[11px]">
                  1. Impact Energy (MJ)
                </label>
                <span className="font-bold text-[#B91C1C]">
                  {params.impact_energy_mj.toLocaleString()} MJ
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={30000}
                step={50}
                value={params.impact_energy_mj}
                onChange={(e) => setParams({ ...params, impact_energy_mj: Number(e.target.value) })}
                className="w-full accent-[#D95247] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#7A7569] mt-0.5">
                <span>EMR: {liveSpecificEnergyJg.toFixed(0)} J/g</span>
                <span>Threshold: 40 J/g</span>
              </div>
            </div>

            {/* 2. Parent Mass (kg) */}
            <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#CFC7B8]">
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#1B1F2A] uppercase text-[11px]">
                  2. Parent Mass (kg)
                </label>
                <span className="font-bold text-[#1B273D]">
                  {params.mass_kg.toLocaleString()} kg
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={8000}
                step={50}
                value={params.mass_kg}
                onChange={(e) => setParams({ ...params, mass_kg: Number(e.target.value) })}
                className="w-full accent-[#1B273D] cursor-pointer"
              />
            </div>

            {/* 3. Breakup Altitude (km) */}
            <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#CFC7B8]">
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#1B1F2A] uppercase text-[11px]">
                  3. Breakup Altitude (km)
                </label>
                <span className="font-bold text-[#0284C7]">
                  {params.altitude_km} km
                </span>
              </div>
              <input
                type="range"
                min={200}
                max={1350}
                step={10}
                value={params.altitude_km}
                onChange={(e) => setParams({ ...params, altitude_km: Number(e.target.value) })}
                className="w-full accent-[#0284C7] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#7A7569] mt-0.5">
                <span>{altitudeCorridorLabel}</span>
                <span>v_orb: {liveOrbitalSpeedKms.toFixed(2)} km/s</span>
              </div>
            </div>

            {/* 4. Impact / Ejecta Velocity (km/s) */}
            <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#CFC7B8]">
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#1B1F2A] uppercase text-[11px]">
                  4. Impact Velocity (km/s)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSyncKineticEnergy}
                    title="Auto-calculate kinetic energy E = ½mv² from velocity and mass"
                    className="px-1.5 py-0.5 bg-[#D4CEBF] hover:bg-[#C6BFAE] text-[9px] font-bold rounded-xs text-[#1B1F2A] cursor-pointer"
                  >
                    SYNC E=½mv²
                  </button>
                  <span className="font-bold text-[#B45309]">
                    {params.velocity_kms.toFixed(1)} km/s
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={0.5}
                max={16.0}
                step={0.1}
                value={params.velocity_kms}
                onChange={(e) => setParams({ ...params, velocity_kms: Number(e.target.value) })}
                className="w-full accent-[#D97706] cursor-pointer"
              />
            </div>

            {/* 5. Fragment Count */}
            <div className="p-2.5 bg-[#E5DFD3] rounded-xs border border-[#CFC7B8]">
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#1B1F2A] uppercase text-[11px]">
                  5. Fragment Count
                </label>
                <span className="font-bold text-[#1B273D]">
                  {params.num_fragments} shards
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={1200}
                step={25}
                value={params.num_fragments}
                onChange={(e) => setParams({ ...params, num_fragments: Number(e.target.value) })}
                className="w-full accent-[#1B273D] cursor-pointer"
              />
            </div>

            {/* Secondary Tuning: Inclination & Mitigation Budget */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2 bg-[#E5DFD3] rounded-xs border border-[#CFC7B8]">
                <label className="block text-[10px] font-bold text-[#555A68] uppercase mb-1">
                  Inclination ({params.inclination_deg.toFixed(1)}°)
                </label>
                <input
                  type="range"
                  min={5}
                  max={105}
                  step={0.5}
                  value={params.inclination_deg}
                  onChange={(e) => setParams({ ...params, inclination_deg: Number(e.target.value) })}
                  className="w-full accent-[#1B273D] cursor-pointer"
                />
              </div>

              <div className="p-2 bg-[#E5DFD3] rounded-xs border border-[#CFC7B8]">
                <label className="block text-[10px] font-bold text-[#555A68] uppercase mb-1">
                  Fleet Δv Budget ({params.dv_budget_ms.toFixed(1)} m/s)
                </label>
                <input
                  type="range"
                  min={0.5}
                  max={15.0}
                  step={0.5}
                  value={params.dv_budget_ms}
                  onChange={(e) => setParams({ ...params, dv_budget_ms: Number(e.target.value) })}
                  className="w-full accent-[#059669] cursor-pointer"
                />
              </div>
            </div>

            {/* Execute Button */}
            <div className="pt-2 flex flex-col gap-2">
              <button
                onClick={() => handleRunScenario(true)}
                disabled={isRunning}
                className="w-full py-3 px-4 bg-gradient-to-r from-[#D95247] to-[#B91C1C] hover:from-[#E23821] hover:to-[#991B1B] text-[#F4F1EA] font-mono font-extrabold text-xs tracking-wider uppercase rounded-xs shadow-lg flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
              >
                {isRunning ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>PROPAGATING SGP4 & SCREENING...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>RUN GENERATION, SCREENING & PIN</span>
                  </>
                )}
              </button>
              <span className="text-[10px] text-center text-[#7A7569]">
                Runs NASA SBM + SGP4 ({params.propagation_days}d) + cKDTree + Fleet Triage
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Simulation Output, Gabbard Cloud, Risk Ranking & Comparison */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* Active KPI Strip */}
          {activeResult && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#081224]/90 border border-white/10 rounded-xl p-4 shadow-lg">
                <div className="flex items-center justify-between text-[#94A3B8] font-mono text-[10px] uppercase">
                  <span>ORBITING CLOUD</span>
                  <Zap className="w-3.5 h-3.5 text-[#E5AC44]" />
                </div>
                <div className="font-display font-extrabold text-2xl text-[#F4F1EA] mt-1">
                  {activeResult.cloud_stats.valid_orbiting_fragments}
                  <span className="text-xs font-mono text-[#64748B] ml-1">
                    / {activeResult.cloud_stats.requested_fragments}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-[#E5AC44] mt-0.5">
                  {activeResult.cloud_stats.reentered_immediately} re-entered (&lt;120 km)
                </div>
              </div>

              <div className="bg-[#081224]/90 border border-white/10 rounded-xl p-4 shadow-lg">
                <div className="flex items-center justify-between text-[#94A3B8] font-mono text-[10px] uppercase">
                  <span>DISPERSION (P90 Δv)</span>
                  <Gauge className="w-3.5 h-3.5 text-[#38bdf8]" />
                </div>
                <div className="font-display font-extrabold text-2xl text-[#38bdf8] mt-1">
                  {activeResult.cloud_stats.dv_p90_ms}
                  <span className="text-xs font-mono text-[#94A3B8] ml-1">m/s</span>
                </div>
                <div className="font-mono text-[10px] text-[#94A3B8] mt-0.5">
                  Median: {activeResult.cloud_stats.dv_median_ms} m/s
                </div>
              </div>

              <div className="bg-[#081224]/90 border border-white/10 rounded-xl p-4 shadow-lg">
                <div className="flex items-center justify-between text-[#94A3B8] font-mono text-[10px] uppercase">
                  <span>TOP THREAT SCORE</span>
                  <ShieldAlert className="w-3.5 h-3.5 text-[#E23821]" />
                </div>
                <div className="font-display font-extrabold text-2xl text-[#E23821] mt-1">
                  {activeResult.top_threat_risk_score.toFixed(1)}
                  <span className="text-xs font-mono text-[#94A3B8] ml-1">/ 100</span>
                </div>
                <div className="font-mono text-[10px] text-[#F4F1EA] mt-0.5 truncate">
                  {activeResult.top_threat_name || 'N/A'} ({activeResult.top_threat_dmin_km ?? '--'} km)
                </div>
              </div>

              <div className="bg-[#081224]/90 border border-[#10B981]/30 rounded-xl p-4 shadow-lg">
                <div className="flex items-center justify-between text-[#94A3B8] font-mono text-[10px] uppercase">
                  <span>MITIGATION OUTCOME</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                </div>
                <div className="font-display font-extrabold text-2xl text-[#10B981] mt-1">
                  {activeResult.mitigation_summary.risk_reduction_pct}%
                  <span className="text-xs font-mono text-[#94A3B8] ml-1">reduced</span>
                </div>
                <div className="font-mono text-[10px] text-[#A7F3D0] mt-0.5">
                  {activeResult.mitigation_summary.mitigated_count} cleared ·{' '}
                  {activeResult.mitigation_summary.total_dv_used_ms.toFixed(2)} m/s used
                </div>
              </div>
            </div>
          )}

          {/* Sub-Navigation Bar */}
          <div className="bg-[#081224]/90 border border-white/10 rounded-xl overflow-hidden shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#0C172E] border-b border-white/10">
              <div className="flex items-center gap-2 font-mono text-xs">
                <button
                  onClick={() => setActiveSubTab('ranking')}
                  className={`px-3.5 py-1.5 rounded-xs font-bold uppercase cursor-pointer transition-colors ${
                    activeSubTab === 'ranking'
                      ? 'bg-[#D95247] text-white'
                      : 'bg-[#081224] text-[#94A3B8] hover:text-white border border-white/10'
                  }`}
                >
                  1. Risk Ranking & Mitigation
                </button>
                <button
                  onClick={() => setActiveSubTab('gabbard')}
                  className={`px-3.5 py-1.5 rounded-xs font-bold uppercase cursor-pointer transition-colors ${
                    activeSubTab === 'gabbard'
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-[#081224] text-[#94A3B8] hover:text-white border border-white/10'
                  }`}
                >
                  2. Cloud Gabbard Envelope
                </button>
                <button
                  onClick={() => setActiveSubTab('compare')}
                  className={`px-3.5 py-1.5 rounded-xs font-bold uppercase cursor-pointer transition-colors flex items-center gap-1.5 ${
                    activeSubTab === 'compare'
                      ? 'bg-[#10B981] text-[#050B14]'
                      : 'bg-[#081224] text-[#94A3B8] hover:text-white border border-white/10'
                  }`}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>3. Compare Scenarios ({pinnedScenarios.length})</span>
                </button>
              </div>

              {activeResult && (
                <span className="font-mono text-[10px] text-[#64748B]">
                  Runtime: {activeResult.runtime_seconds}s · Active Screened: {activeResult.mitigation_summary.active_satellites_screened}
                </span>
              )}
            </div>

            {/* SUB-TAB 1: SCREENED RISK RANKING & MITIGATION OUTCOMES */}
            {activeSubTab === 'ranking' && activeResult && (
              <div className="p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#050B14]/70 border border-white/10 rounded-lg p-3.5 font-mono text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-[#94A3B8]">
                      SCENARIO: <strong className="text-white">{activeResult.params.name}</strong>
                    </span>
                    <span className="text-[#E23821]">
                      AT-RISK (&lt;25 km / HIGH): <strong>{activeResult.mitigation_summary.at_risk_count}</strong>
                    </span>
                    <span className="text-[#10B981]">
                      PROTECTED: <strong>{activeResult.mitigation_summary.mitigated_count}</strong>
                    </span>
                    <span className="text-[#E5AC44]">
                      UNPROTECTED: <strong>{activeResult.mitigation_summary.unprotected_count}</strong>
                    </span>
                  </div>
                  <div className="text-[#38bdf8]">
                    BUDGET USED: <strong>{activeResult.mitigation_summary.total_dv_used_ms.toFixed(2)}</strong> / {activeResult.mitigation_summary.dv_budget_ms} m/s
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[460px]">
                  <table className="w-full text-left font-mono text-xs">
                    <thead className="sticky top-0 bg-[#0C172E] text-[#94A3B8] border-b border-white/10">
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">SATELLITE</th>
                        <th className="py-2.5 px-3">MIN DIST</th>
                        <th className="py-2.5 px-3">TCA</th>
                        <th className="py-2.5 px-3">FRAGS</th>
                        <th className="py-2.5 px-3">SCORE</th>
                        <th className="py-2.5 px-3">TIER</th>
                        <th className="py-2.5 px-3">MITIGATION</th>
                        <th className="py-2.5 px-3">Δv COST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {activeResult.rankings.slice(0, 18).map((sat, idx) => (
                        <tr key={sat.norad_id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="py-2.5 px-3 text-[#64748B]">{idx + 1}</td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-[#F4F1EA]">{sat.name}</div>
                            <div className="text-[10px] text-[#64748B]">
                              NORAD {sat.norad_id} · {sat.orbit_type}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[#F4F1EA]">
                            {sat.min_distance_km.toFixed(2)} km
                          </td>
                          <td className="py-2.5 px-3 text-[#94A3B8]">
                            T+{sat.hours_from_epoch.toFixed(1)}h
                          </td>
                          <td className="py-2.5 px-3 text-[#38bdf8]">
                            {sat.fragments_in_proximity}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-white">
                            {sat.risk_score.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-xs text-[10px] font-bold border ${
                                sat.threat_tier === 'CRITICAL'
                                  ? 'bg-[#E23821]/20 border-[#E23821]/40 text-[#FCA5A5]'
                                  : sat.threat_tier === 'HIGH'
                                  ? 'bg-[#E5AC44]/20 border-[#E5AC44]/40 text-[#FDE68A]'
                                  : sat.threat_tier === 'MODERATE'
                                  ? 'bg-[#38bdf8]/15 border-[#38bdf8]/30 text-[#BAE6FD]'
                                  : 'bg-white/5 border-white/10 text-[#94A3B8]'
                              }`}
                            >
                              {sat.threat_tier}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-xs text-[10px] font-bold border ${
                                sat.mitigation_status === 'CLEARED'
                                  ? 'bg-[#10B981]/20 border-[#10B981]/40 text-[#A7F3D0]'
                                  : sat.mitigation_status === 'NO_SAFE_BURN'
                                  ? 'bg-[#E23821]/25 border-[#E23821] text-[#FCA5A5]'
                                  : sat.mitigation_status === 'UNPROTECTED'
                                  ? 'bg-[#E5AC44]/20 border-[#E5AC44] text-[#FDE68A]'
                                  : 'bg-white/5 border-white/10 text-[#94A3B8]'
                              }`}
                            >
                              {sat.mitigation_status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[#CBD5E1]">
                            {sat.dv_needed_ms != null ? `${sat.dv_needed_ms.toFixed(2)} m/s` : '--'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-TAB 2: CLOUD GABBARD DIAGRAM */}
            {activeSubTab === 'gabbard' && activeResult && (
              <div className="p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-lg text-[#F4F1EA]">
                      Fragment Cloud Gabbard Diagram (Apogee / Perigee vs Orbital Period)
                    </h3>
                    <p className="font-mono text-xs text-[#94A3B8]">
                      Spread across orbital regimes under {activeResult.params.impact_energy_mj.toLocaleString()} MJ energy &amp; {activeResult.params.velocity_kms} km/s velocity.
                    </p>
                  </div>
                  <div className="font-mono text-[11px] flex items-center gap-4">
                    <span className="text-[#E23821]">● Apogee (km)</span>
                    <span className="text-[#38bdf8]">● Perigee (km)</span>
                  </div>
                </div>

                <div className="h-[340px] w-full bg-[#050B14] border border-white/10 rounded-lg p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 15, right: 20, bottom: 20, left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis
                        type="number"
                        dataKey="period_min"
                        name="Period"
                        unit=" min"
                        stroke="#94A3B8"
                        tick={{ fontSize: 10 }}
                        label={{ value: 'Orbital Period (min)', position: 'bottom', fill: '#94A3B8', fontSize: 10 }}
                      />
                      <YAxis
                        type="number"
                        name="Altitude"
                        unit=" km"
                        stroke="#94A3B8"
                        tick={{ fontSize: 10 }}
                        domain={[100, 'auto']}
                      />
                      <Tooltip
                        cursor={{ strokeDasharray: '3 3' }}
                        contentStyle={{
                          backgroundColor: '#081224',
                          border: '1px solid rgba(255,255,255,0.15)',
                          fontSize: '11px',
                          fontFamily: 'monospace'
                        }}
                      />
                      <ReferenceLine
                        y={120}
                        stroke="#E5AC44"
                        strokeDasharray="4 4"
                        label={{ value: 'Atmospheric Decay Threshold (120 km)', fill: '#E5AC44', fontSize: 10, position: 'insideTopRight' }}
                      />
                      <ReferenceLine
                        y={activeResult.params.altitude_km}
                        stroke="#10B981"
                        strokeDasharray="2 2"
                      />
                      <Scatter
                        name="Apogee (km)"
                        data={activeResult.cloud_stats.gabbard_samples.map((p) => ({
                          period_min: p.period_min,
                          alt: p.apogee_km,
                          dv_ms: p.dv_ms
                        }))}
                        dataKey="alt"
                        fill="#E23821"
                        fillOpacity={0.75}
                      />
                      <Scatter
                        name="Perigee (km)"
                        data={activeResult.cloud_stats.gabbard_samples.map((p) => ({
                          period_min: p.period_min,
                          alt: p.perigee_km,
                          dv_ms: p.dv_ms
                        }))}
                        dataKey="alt"
                        fill="#38bdf8"
                        fillOpacity={0.75}
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                  <div className="bg-[#050B14] border border-white/10 p-3 rounded-lg">
                    <div className="text-[10px] text-[#64748B]">P90 APOGEE ALTITUDE</div>
                    <div className="text-sm font-bold text-[#E23821] mt-0.5">
                      {activeResult.cloud_stats.apogee_p90_km} km
                    </div>
                  </div>
                  <div className="bg-[#050B14] border border-white/10 p-3 rounded-lg">
                    <div className="text-[10px] text-[#64748B]">P10 PERIGEE ALTITUDE</div>
                    <div className="text-sm font-bold text-[#38bdf8] mt-0.5">
                      {activeResult.cloud_stats.perigee_p10_km} km
                    </div>
                  </div>
                  <div className="bg-[#050B14] border border-white/10 p-3 rounded-lg">
                    <div className="text-[10px] text-[#64748B]">INCLINATION SPREAD</div>
                    <div className="text-sm font-bold text-[#F4F1EA] mt-0.5">
                      ±{activeResult.cloud_stats.inclination_spread_deg}°
                    </div>
                  </div>
                  <div className="bg-[#050B14] border border-white/10 p-3 rounded-lg">
                    <div className="text-[10px] text-[#64748B]">SPECIFIC ENERGY (EMR)</div>
                    <div className="text-sm font-bold text-[#E5AC44] mt-0.5">
                      {activeResult.cloud_stats.specific_energy_jg} J/g
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 3: MULTI-SCENARIO COMPARISON MATRIX */}
            {activeSubTab === 'compare' && (
              <div className="p-5 flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-lg text-[#F4F1EA]">
                      Scenario Comparison &amp; Mitigation Outcomes
                    </h3>
                    <p className="font-mono text-xs text-[#94A3B8]">
                      Compare debris lethality, close-approach volume, and fleet mitigation coverage across pinned hypothetical scenarios.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeResult && !pinnedScenarios.some((s) => s.scenario_id === activeResult.scenario_id) && (
                      <button
                        onClick={() => setPinnedScenarios((prev) => [activeResult, ...prev])}
                        className="px-3 py-1.5 bg-[#0C172E] border border-[#38bdf8]/40 text-[#38bdf8] font-mono text-xs font-bold rounded-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        PIN ACTIVE
                      </button>
                    )}
                    {pinnedScenarios.length > 0 && (
                      <button
                        onClick={() => exportComparisonJson(pinnedScenarios)}
                        className="px-3 py-1.5 bg-[#0C172E] hover:bg-[#162A4E] border border-white/20 text-[#F4F1EA] font-mono text-xs font-bold rounded-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#10B981]" />
                        EXPORT JSON
                      </button>
                    )}
                  </div>
                </div>

                {pinnedScenarios.length === 0 ? (
                  <div className="p-10 text-center border border-dashed border-white/15 rounded-xl font-mono text-xs text-[#94A3B8]">
                    Run two or more scenarios or click <strong>BENCHMARK 3 PRESETS SIDE-BY-SIDE</strong> above to compare outcomes.
                  </div>
                ) : (
                  <>
                    {/* Grouped Comparison Bar Chart */}
                    <div className="h-[260px] w-full bg-[#050B14] border border-white/10 rounded-lg p-3">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={comparisonChartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                          <XAxis dataKey="label" stroke="#94A3B8" tick={{ fontSize: 10 }} />
                          <YAxis stroke="#94A3B8" tick={{ fontSize: 10 }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#081224',
                              border: '1px solid rgba(255,255,255,0.15)',
                              fontSize: '11px',
                              fontFamily: 'monospace'
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'monospace' }} />
                          <Bar dataKey="TopRisk" name="Peak Risk Score (0-100)" fill="#E23821" radius={[2, 2, 0, 0]} />
                          <Bar dataKey="RiskReducedPct" name="Fleet Risk Reduced (%)" fill="#10B981" radius={[2, 2, 0, 0]} />
                          <Bar dataKey="AtRisk" name="At-Risk Satellites" fill="#E5AC44" radius={[2, 2, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Side-by-Side Comparison Matrix Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-mono text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-[#94A3B8] bg-[#0C172E]">
                            <th className="py-2.5 px-3">SCENARIO</th>
                            <th className="py-2.5 px-3">INPUTS (ALT · E · m · v)</th>
                            <th className="py-2.5 px-3">ORBITING SHARDS</th>
                            <th className="py-2.5 px-3">AT-RISK</th>
                            <th className="py-2.5 px-3">TOP RISK</th>
                            <th className="py-2.5 px-3">MITIGATION</th>
                            <th className="py-2.5 px-3">Δv USED</th>
                            <th className="py-2.5 px-3"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {pinnedScenarios.map((sc, idx) => {
                            const deltaRisk =
                              baselineScenario && idx > 0
                                ? sc.top_threat_risk_score - baselineScenario.top_threat_risk_score
                                : null;
                            return (
                              <tr
                                key={sc.scenario_id}
                                onClick={() => setActiveResult(sc)}
                                className={`cursor-pointer transition-colors ${
                                  activeResult?.scenario_id === sc.scenario_id
                                    ? 'bg-[#38bdf8]/10'
                                    : 'hover:bg-white/[0.03]'
                                }`}
                              >
                                <td className="py-3 px-3">
                                  <div className="font-bold text-white flex items-center gap-1.5">
                                    <span className="text-[#38bdf8]">#{idx + 1}</span>
                                    <span>{sc.params.name}</span>
                                  </div>
                                  <div className="text-[10px] text-[#64748B] uppercase">
                                    {sc.params.event_type} · {sc.cloud_stats.breakup_regime}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-[#CBD5E1] text-[11px]">
                                  {sc.params.altitude_km} km · {sc.params.impact_energy_mj.toLocaleString()} MJ · {sc.params.mass_kg} kg · {sc.params.velocity_kms} km/s
                                </td>
                                <td className="py-3 px-3">
                                  <span className="text-white font-bold">{sc.cloud_stats.valid_orbiting_fragments}</span>
                                  <span className="text-[#64748B]">/{sc.cloud_stats.requested_fragments}</span>
                                  <div className="text-[10px] text-[#E5AC44]">
                                    P90 Δv {sc.cloud_stats.dv_p90_ms} m/s
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="font-bold text-[#E5AC44]">
                                    {sc.mitigation_summary.at_risk_count}
                                  </span>
                                  <div className="text-[10px] text-[#64748B]">
                                    {sc.mitigation_summary.critical_count} crit / {sc.mitigation_summary.high_count} high
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="font-bold text-[#E23821]">
                                    {sc.top_threat_risk_score.toFixed(1)}
                                  </span>
                                  {deltaRisk !== null && (
                                    <span
                                      className={`ml-1.5 text-[10px] ${
                                        deltaRisk > 0 ? 'text-[#FCA5A5]' : 'text-[#A7F3D0]'
                                      }`}
                                    >
                                      ({deltaRisk >= 0 ? '+' : ''}{deltaRisk.toFixed(1)})
                                    </span>
                                  )}
                                  <div className="text-[10px] text-[#94A3B8] truncate max-w-[120px]">
                                    {sc.top_threat_name} ({sc.top_threat_dmin_km} km)
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="font-bold text-[#10B981]">
                                    {sc.mitigation_summary.risk_reduction_pct}% reduced
                                  </span>
                                  <div className="text-[10px] text-[#A7F3D0]">
                                    {sc.mitigation_summary.mitigated_count} cleared · {sc.mitigation_summary.unprotected_count} unprot
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-[#38bdf8]">
                                  {sc.mitigation_summary.total_dv_used_ms.toFixed(2)} / {sc.mitigation_summary.dv_budget_ms} m/s
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemovePinned(sc.scenario_id);
                                    }}
                                    className="p-1 text-[#64748B] hover:text-[#E23821] cursor-pointer"
                                    title="Remove scenario"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="font-mono text-[10px] text-[#94A3B8] flex items-center justify-between px-1">
            <span>
              <Activity className="w-3 h-3 inline mr-1 text-[#38bdf8]" />
              Physics Engine: NASA SBM + Keplerian Osculating Conversion + SGP4 + cKDTree Screening
            </span>
            <span className="text-[#E5AC44]">
              Decision support only; not an operational flight-safety tool.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
