import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Database, Server, CheckCircle2, AlertTriangle, Loader2, ScanLine } from 'lucide-react';
import { adminApi, healthApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { formatDate, getSafetyTone } from '../../utils/format';

export default function AdminInfoHub() {
  const toast = useToast();
  const [statusData, setStatusData] = useState(null);
  const [scansData, setScansData] = useState(null);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, scansRes, healthRes] = await Promise.allSettled([
        adminApi.infoHubStatus(),
        adminApi.recentScans({ limit: 12 }),
        healthApi.check(),
      ]);
      if (statusRes.status === 'fulfilled') setStatusData(statusRes.value.data);
      if (scansRes.status === 'fulfilled') setScansData(scansRes.value.data);
      if (healthRes.status === 'fulfilled') setHealth(healthRes.value.data);
    } catch {
      toast.error('Unable to refresh system health.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const res = await adminApi.triggerInfoHubSync({ max_papers: 5, max_news: 5, max_pib: 5 });
      setLastSyncResult(res.data);
      toast.success(`Sync complete: ${res.data?.newly_inserted ?? 0} new articles inserted.`);
      load();
    } catch (err) {
      toast.error(err.message || 'Manual sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  if (loading && !statusData) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
      </div>
    );
  }

  const redisConnected = (statusData?.redis_status || health?.redis) === 'connected';
  const mongoConnected = (statusData?.mongodb_status || health?.database) === 'connected';

  return (
    <div className="flex flex-col gap-6">
      {/* System Health Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <article className="card-flat p-5 flex items-center justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-widest text-on-surface-muted">Backend API</span>
            <p className="font-title text-base font-semibold text-on-surface mt-1">
              {health?.status === 'ok' ? 'Healthy' : 'Degraded'}
            </p>
          </div>
          <Badge tone={health?.status === 'ok' ? 'safe' : 'moderate'}>
            <Server className="w-3.5 h-3.5" />
            <span>{health?.environment || 'live'}</span>
          </Badge>
        </article>

        <article className="card-flat p-5 flex items-center justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-widest text-on-surface-muted">MongoDB Atlas</span>
            <p className="font-title text-base font-semibold text-on-surface mt-1">
              {mongoConnected ? 'Connected' : 'Disconnected'}
            </p>
          </div>
          <Badge tone={mongoConnected ? 'safe' : 'risk'}>
            <Database className="w-3.5 h-3.5" />
            <span>{mongoConnected ? 'OK' : 'Down'}</span>
          </Badge>
        </article>

        <article className="card-flat p-5 flex items-center justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-widest text-on-surface-muted">Cache Layer</span>
            <p className="font-title text-base font-semibold text-on-surface mt-1">
              {redisConnected ? 'Redis Connected' : 'Fallback: MongoDB'}
            </p>
          </div>
          <Badge tone={redisConnected ? 'safe' : 'neutral'}>
            {redisConnected ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            <span>{redisConnected ? 'Redis' : 'api_cache'}</span>
          </Badge>
        </article>
      </section>

      {/* Info Hub Sync Panel */}
      <section className="card-flat p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline pb-4">
          <div>
            <h2 className="font-headline text-xl text-on-surface">Information Hub Sync</h2>
            <p className="font-body text-xs text-on-surface-muted">
              Europe PMC, OpenAlex, Daily Authentic News, and PIB Ayush RSS ingestion.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={load} className="btn-secondary py-2 px-3.5 text-xs">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={handleManualSync}
              className="btn-primary py-2 px-4 text-xs"
            >
              {syncing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Syncing...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Run Manual Sync</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-surface border border-outline">
            <span className="font-mono text-[10px] uppercase text-on-surface-muted">Total Articles</span>
            <p className="font-headline text-2xl text-on-surface tabular-nums">{statusData?.total_articles ?? 0}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface border border-outline">
            <span className="font-mono text-[10px] uppercase text-on-surface-muted">Daily News</span>
            <p className="font-headline text-2xl text-on-surface tabular-nums">{statusData?.daily_news_count ?? 0}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface border border-outline">
            <span className="font-mono text-[10px] uppercase text-on-surface-muted">Research Papers</span>
            <p className="font-headline text-2xl text-on-surface tabular-nums">{statusData?.research_paper_count ?? 0}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface border border-outline">
            <span className="font-mono text-[10px] uppercase text-on-surface-muted">PIB Advisories</span>
            <p className="font-headline text-2xl text-on-surface tabular-nums">{statusData?.govt_news_count ?? 0}</p>
          </div>
        </div>

        <p className="font-mono text-xs text-on-surface-muted">
          Latest ingestion:{' '}
          {statusData?.last_article_created_at ? formatDate(statusData.last_article_created_at) : 'No articles synced yet'}
        </p>

        {lastSyncResult && (
          <div className="p-3.5 rounded-lg bg-safe-tint text-safe font-mono text-xs">
            Inserted {lastSyncResult.newly_inserted} new • Skipped {lastSyncResult.skipped_existing} existing •
            Papers: {lastSyncResult.papers_fetched}, News: {lastSyncResult.daily_news_fetched}, PIB: {lastSyncResult.pib_items_fetched}
          </div>
        )}
      </section>

      {/* Safety Monitoring Recent Scans */}
      <section className="card-flat p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ScanLine className="w-4 h-4 text-primary" />
            <h2 className="font-title text-base font-semibold text-on-surface">
              Recent Scan Monitoring (Anonymized)
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="risk" mono>{scansData?.high_risk_count ?? 0} High Risk</Badge>
            <Badge tone="caution" mono>{scansData?.caution_count ?? 0} Caution</Badge>
            <Badge tone="moderate" mono>Blur Rate: {scansData?.blur_warning_rate_pct ?? 0}%</Badge>
          </div>
        </div>

        {!scansData?.recent?.length ? (
          <p className="text-sm text-on-surface-muted font-body py-4">No scans recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-surface-subtle border-b border-outline text-xs font-label text-on-surface-muted">
                  <th className="px-3.5 py-2.5">Product</th>
                  <th className="px-3.5 py-2.5">Category</th>
                  <th className="px-3.5 py-2.5">Score</th>
                  <th className="px-3.5 py-2.5">Flags</th>
                  <th className="px-3.5 py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline text-xs sm:text-sm">
                {scansData.recent.map((s) => (
                  <tr key={s.scan_id} className="hover:bg-surface/60">
                    <td className="px-3.5 py-2.5 font-label text-on-surface">{s.product_name}</td>
                    <td className="px-3.5 py-2.5 font-mono text-xs text-on-surface-muted">{s.product_category}</td>
                    <td className="px-3.5 py-2.5">
                      {s.analysis_blocked ? (
                        <Badge tone="caution">Blocked</Badge>
                      ) : (
                        <Badge tone={getSafetyTone(s.safety_score ?? s.safety_grade)} mono>
                          {s.safety_score ?? '—'}/100
                        </Badge>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs text-on-surface-muted">
                      {s.blur_warning ? 'blur_warning' : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs text-on-surface-muted">
                      {formatDate(s.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
