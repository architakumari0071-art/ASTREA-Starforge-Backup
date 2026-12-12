import { useEffect, useState, type FormEvent } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Search, RefreshCw, Database, Orbit, Activity, TrendingDown } from 'lucide-react';
import {
  fetchHistoricalAnalytics,
  searchHistoricalRecords,
  type HistoricalAnalytics as HistoricalAnalyticsData,
  type HistoricalRecord,
} from '../../services/historicalApi';

const numberFormat = new Intl.NumberFormat('en-IN');

const orbitColors = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185'];

function StatCard({
  label,
  value,
  icon,
  description,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.035] p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-widest text-slate-400">
          {label}
        </p>
        <span className="text-sky-400">{icon}</span>
      </div>
      <p className="mt-4 text-2xl font-semibold text-white">
        {numberFormat.format(value)}
      </p>
      <p className="mt-2 text-xs text-slate-500">{description}</p>
    </div>
  );
}

export function HistoricalAnalytics() {
  const [analytics, setAnalytics] = useState<HistoricalAnalyticsData | null>(null);
  const [records, setRecords] = useState<HistoricalRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  async function loadAnalytics() {
    setLoading(true);
    setError('');

    try {
      const [analyticsData, recordData] = await Promise.all([
        fetchHistoricalAnalytics(),
        searchHistoricalRecords('', 50),
      ]);

      setAnalytics(analyticsData);
      setRecords(recordData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load historical analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAnalytics();
  }, []);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearching(true);

    try {
      const result = await searchHistoricalRecords(search.trim(), 50);
      setRecords(result);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  }

  if (loading) {
    return (
      <section className="min-h-[60vh] px-6 py-16 text-center text-slate-300">
        <RefreshCw className="mx-auto mb-4 animate-spin text-sky-400" size={28} />
        Loading historical orbital data...
      </section>
    );
  }

  if (error && !analytics) {
    return (
      <section className="min-h-[60vh] px-6 py-16 text-center">
        <p className="mb-4 text-sm text-rose-400">{error}</p>
        <button
          onClick={() => void loadAnalytics()}
          className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/10"
        >
          Try again
        </button>
      </section>
    );
  }

  if (!analytics) return null;

  const { summary, top_records, orbit_distribution, launch_year_distribution } = analytics;

  const debrisComposition = [
    { name: 'On orbit (dataset field)', value: summary.total_on_orbit },
    { name: 'Decayed (dataset field)', value: summary.total_decayed },
  ];

  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-5 py-10 text-slate-100 md:px-8">
      <header className="space-y-3">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-sky-400">
          <Database size={15} />
          Supplementary data module
        </div>
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
          Historical Orbital Fragmentation Analytics
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-slate-400">
          Explore historical parent-object records, catalogued debris counts,
          orbital distributions, and debris status using a separate
          fragmentation-events dataset.
        </p>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Parent objects"
          value={summary.unique_parent_objects}
          icon={<Database size={19} />}
          description="Unique records in the dataset"
        />
        <StatCard
          label="Catalogued debris"
          value={summary.total_catalogued}
          icon={<Activity size={19} />}
          description="Total catalogued debris records"
        />
        <StatCard
          label="On orbit"
          value={summary.total_on_orbit}
          icon={<Orbit size={19} />}
          description="As reported in the dataset"
        />
        <StatCard
          label="Decayed"
          value={summary.total_decayed}
          icon={<TrendingDown size={19} />}
          description="As reported in the dataset"
        />
      </section>

      {error && (
        <p className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-300">
          {error}
        </p>
      )}

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.035] p-5">
          <h2 className="mb-1 text-base font-semibold">Orbital distribution</h2>
          <p className="mb-5 text-xs text-slate-500">
            Number of parent-object records by orbit type
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={orbit_distribution}
                  dataKey="record_count"
                  nameKey="orbit_type"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  paddingAngle={3}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {orbit_distribution.map((entry, index) => (
                    <Cell
                      key={entry.orbit_type}
                      fill={orbitColors[index % orbitColors.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => numberFormat.format(Number(value))}
                  contentStyle={{
                    backgroundColor: '#101827',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.035] p-5">
          <h2 className="mb-1 text-base font-semibold">Debris status composition</h2>
          <p className="mb-5 text-xs text-slate-500">
            On-orbit and decayed totals reported by the dataset
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={debrisComposition}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  paddingAngle={3}
                >
                  <Cell fill="#38bdf8" />
                  <Cell fill="#a78bfa" />
                </Pie>
                <Tooltip
                  formatter={(value) => numberFormat.format(Number(value))}
                  contentStyle={{
                    backgroundColor: '#101827',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-white/10 bg-white/[0.035] p-5">
        <h2 className="mb-1 text-base font-semibold">Largest fragmentation records</h2>
        <p className="mb-5 text-xs text-slate-500">
          Top parent objects ranked by catalogued debris
        </p>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={top_records}
              margin={{ top: 10, right: 15, left: 5, bottom: 45 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis
                dataKey="parent_name"
                angle={-25}
                textAnchor="end"
                interval={0}
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                height={75}
              />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(value) => numberFormat.format(value)}
              />
              <Tooltip
                formatter={(value) => numberFormat.format(Number(value))}
                contentStyle={{
                  backgroundColor: '#101827',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                }}
              />
              <Bar
                dataKey="debris_cataloged"
                name="Catalogued debris"
                fill="#38bdf8"
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-xl border border-white/10 bg-white/[0.035] p-5">
        <h2 className="mb-1 text-base font-semibold">Parent-object launch year distribution</h2>
        <p className="mb-5 text-xs text-slate-500">
          Number of records by the launch year of the parent object. This is not
          a timeline of fragmentation dates.
        </p>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={launch_year_distribution}
              margin={{ top: 10, right: 15, left: 5, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis
                dataKey="launch_year"
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip
                formatter={(value) => numberFormat.format(Number(value))}
                contentStyle={{
                  backgroundColor: '#101827',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                }}
              />
              <Bar
                dataKey="record_count"
                name="Parent-object records"
                fill="#a78bfa"
                radius={[3, 3, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-xl border border-white/10 bg-white/[0.035] p-5">
        <div className="mb-5">
          <h2 className="text-base font-semibold">Historical records explorer</h2>
          <p className="mt-1 text-xs text-slate-500">
            Search parent-object names and inspect their recorded debris counts.
          </p>
        </div>

        <form onSubmit={handleSearch} className="mb-5 flex flex-col gap-3 sm:flex-row">
          <div className="flex flex-1 items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-3">
            <Search size={17} className="shrink-0 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search e.g. COSMOS, FENGYUN..."
              className="w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-600"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-lg bg-sky-500 px-5 py-3 text-sm font-medium text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            {searching ? 'Searching...' : 'Search records'}
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-500">
                <th className="px-3 py-3">Parent object</th>
                <th className="px-3 py-3">Launch year</th>
                <th className="px-3 py-3">Orbit</th>
                <th className="px-3 py-3 text-right">Catalogued</th>
                <th className="px-3 py-3 text-right">On orbit</th>
                <th className="px-3 py-3 text-right">Decayed</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr
                  key={record.parent_object_id}
                  className="border-b border-white/5 text-slate-300 hover:bg-white/[0.025]"
                >
                  <td className="px-3 py-3">
                    <div className="font-medium text-white">{record.parent_name}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      NORAD: {record.parent_norad_id ?? 'N/A'}
                    </div>
                  </td>
                  <td className="px-3 py-3">{record.launch_year ?? 'N/A'}</td>
                  <td className="px-3 py-3">{record.orbit_type ?? 'Unknown'}</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {numberFormat.format(record.debris_cataloged)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {numberFormat.format(record.debris_on_orbit)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {numberFormat.format(record.debris_decayed)}
                  </td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                    No matching records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Showing up to 50 matching records.
        </p>
      </section>

      <footer className="border-t border-white/10 pt-5 text-xs leading-6 text-slate-500">
        Source: juliensimon/orbital-fragmentation-events dataset on Hugging Face.
        This is a supplementary historical dataset, separate from ASTREA's
        primary ML training dataset. Values are presented as reported by the source.
      </footer>
    </main>
  );
}
