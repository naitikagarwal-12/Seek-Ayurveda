import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Users,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  UtensilsCrossed,
  BookOpen,
  RefreshCw,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { adminApi } from '../../api/endpoints';
import { useTheme } from '../../context/ThemeContext';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { formatDate } from '../../utils/format';

const DOSHA_COLORS = {
  Vata: '#14533B',
  Pitta: '#C67D1A',
  Kapha: '#4E9A75',
  Unassessed: '#94A39B',
};

const GRADE_COLORS = {
  safe: '#1B704E',
  moderate: '#D99B43',
  caution: '#D96B2B',
  high_risk: '#B83232',
};

export default function AdminOverview() {
  const { isDark } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.overview();
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} lines={2} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CardSkeleton lines={6} />
          <CardSkeleton lines={6} />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        tone="risk"
        title="Unable to load overview KPIs"
        description={error || 'No overview data returned from the backend.'}
        action={
          <button type="button" onClick={load} className="btn-secondary">
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        }
      />
    );
  }

  const doshaData = [
    { name: 'Vata', count: data.dosha_distribution?.Vata ?? 0 },
    { name: 'Pitta', count: data.dosha_distribution?.Pitta ?? 0 },
    { name: 'Kapha', count: data.dosha_distribution?.Kapha ?? 0 },
    { name: 'Unassessed', count: data.dosha_distribution?.Unassessed ?? 0 },
  ];

  const gradeData = [
    { name: 'Safe', key: 'safe', value: data.safety_grade_distribution?.safe ?? 0 },
    { name: 'Moderate', key: 'moderate', value: data.safety_grade_distribution?.moderate ?? 0 },
    { name: 'Caution', key: 'caution', value: data.safety_grade_distribution?.caution ?? 0 },
    { name: 'High Risk', key: 'high_risk', value: data.safety_grade_distribution?.high_risk ?? 0 },
  ].filter((d) => d.value > 0);

  const kpis = [
    {
      label: 'Total Users',
      value: data.total_users,
      meta: `+${data.new_users_7d} (7d) • +${data.new_users_30d} (30d)`,
      icon: Users,
    },
    {
      label: 'Product Scans',
      value: data.total_scans,
      meta: `${data.blocked_scans} non-Ayurvedic blocked`,
      icon: ScanLine,
    },
    {
      label: 'Avg Safety Score',
      value: data.avg_safety_score !== null ? `${data.avg_safety_score}` : '—',
      meta: 'Deterministic 0–100 mean',
      icon: ShieldCheck,
    },
    {
      label: 'Pending Vaidyas',
      value: data.pending_vaidyas,
      meta: `${data.verified_vaidyas} verified clinics`,
      icon: Stethoscope,
    },
    {
      label: 'Saved Pantry Meals',
      value: data.total_saved_pantry_meals,
      meta: `${data.api_cache_entries} cache entries`,
      icon: UtensilsCrossed,
    },
    {
      label: 'Research Articles',
      value: data.total_articles,
      meta: data.last_info_hub_sync ? `Last sync ${formatDate(data.last_info_hub_sync)}` : 'No sync yet',
      icon: BookOpen,
    },
  ];

  const tickColor = isDark ? '#A6B5AD' : '#4D6158';
  const gridColor = isDark ? '#2D4138' : '#E2EAE4';
  const tooltipStyle = {
    backgroundColor: isDark ? '#1F2D27' : '#FFFFFF',
    borderColor: isDark ? '#354940' : '#D4DFD7',
    borderRadius: '10px',
    color: isDark ? '#F2F4F1' : '#12201B',
    fontSize: '12px',
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Quick Action Banner */}
      <div className="card-flat p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={data.pending_vaidyas > 0 ? 'moderate' : 'safe'}>
            {data.pending_vaidyas} Pending Vaidyas
          </Badge>
          <Badge tone={data.unverified_ingredients > 0 ? 'caution' : 'safe'}>
            {data.unverified_ingredients} Unverified Ingredients
          </Badge>
          <Badge tone="neutral" mono>
            Cache: {data.cache_backend === 'redis' ? 'Redis' : 'MongoDB'}
            {data.cached_hit ? ' (hit)' : ''}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={load} className="btn-secondary py-1.5 px-3 text-xs">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <Link to="/admin/vaidyas" className="btn-primary py-1.5 px-3.5 text-xs">
            <span>Review Queue</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.label} className="card-flat p-5 flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1 min-w-0">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-on-surface-muted">
                  {item.label}
                </span>
                <span className="font-headline text-3xl sm:text-4xl font-medium text-on-surface tabular-nums">
                  {item.value}
                </span>
                <span className="font-body text-xs text-on-surface-muted truncate">{item.meta}</span>
              </div>
              <span className="w-10 h-10 rounded-xl bg-surface-subtle text-primary flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" strokeWidth={1.8} />
              </span>
            </article>
          );
        })}
      </section>

      {/* Responsive Botanical Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <article className="card-flat p-5 sm:p-6 flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <div>
              <h2 className="font-title text-base font-semibold text-on-surface">
                Dosha Distribution
              </h2>
              <p className="font-body text-xs text-on-surface-muted">
                Primary Prakriti across registered users
              </p>
            </div>
          </header>
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={doshaData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {doshaData.map((entry) => (
                    <Cell key={entry.name} fill={DOSHA_COLORS[entry.name] || '#14533B'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="card-flat p-5 sm:p-6 flex flex-col gap-4">
          <header>
            <h2 className="font-title text-base font-semibold text-on-surface">
              Scan Safety Grades
            </h2>
            <p className="font-body text-xs text-on-surface-muted">
              Distribution of scored Ayurvedic product scans
            </p>
          </header>
          {gradeData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-on-surface-muted font-body">
              No scored product scans yet.
            </div>
          ) : (
            <div className="w-full h-64 flex flex-col sm:flex-row items-center gap-4">
              <div className="w-full sm:w-2/3 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={gradeData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {gradeData.map((entry) => (
                        <Cell key={entry.key} fill={GRADE_COLORS[entry.key]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="flex flex-wrap sm:flex-col gap-2 sm:gap-2.5 text-xs font-mono shrink-0">
                {gradeData.map((g) => (
                  <li key={g.key} className="flex items-center gap-2 text-on-surface">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: GRADE_COLORS[g.key] }} />
                    <span>
                      {g.name}: {g.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
