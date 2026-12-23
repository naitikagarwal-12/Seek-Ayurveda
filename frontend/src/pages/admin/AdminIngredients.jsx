import React, { useCallback, useEffect, useState } from 'react';
import { Search, FlaskConical, CheckCircle2, X, ChevronLeft, ChevronRight, Edit3 } from 'lucide-react';
import { adminApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { extractPagination, getSafetyTone, RISK_LEVEL_LABEL } from '../../utils/format';

export default function AdminIngredients() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (targetPage = 1) => {
    setLoading(true);
    try {
      const res = await adminApi.ingredients({
        q: q || undefined,
        risk_level: riskFilter || undefined,
        verified: verifiedFilter === '' ? undefined : verifiedFilter === 'true',
        page: targetPage,
        limit: 20,
      });
      setItems(res.data?.items || []);
      const pg = extractPagination(res.data, targetPage);
      setPage(pg.page);
      setTotalPages(pg.totalPages);
    } catch (err) {
      toast.error(err.message || 'Failed to load ingredients.');
    } finally {
      setLoading(false);
    }
  }, [q, riskFilter, verifiedFilter, toast]);

  useEffect(() => {
    load(1);
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await adminApi.moderateIngredient(editing.id, {
        verified: Boolean(editing.verified),
        risk_level: editing.risk_level,
        score_penalty: Number(editing.score_penalty),
        reason: editing.reason || '',
      });
      toast.success(`Updated ${editing.canonical_name}.`);
      setEditing(null);
      load(page);
    } catch (err) {
      toast.error(err.message || 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="card-flat p-4 flex flex-col md:flex-row md:flex-wrap md:items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQ(searchInput.trim());
          }}
          className="flex items-center gap-2 flex-1 min-w-0 md:min-w-[220px]"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search canonical name or alias..."
              className="input-clinical pl-9 pr-3 py-1.5 text-sm"
            />
          </div>
          <button type="submit" className="btn-primary py-1.5 px-3.5 text-xs shrink-0">
            Search
          </button>
        </form>

        <div className="grid grid-cols-2 md:flex gap-2">
          <select value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} className="input-clinical px-3 py-1.5 text-xs">
            <option value="">All Risks</option>
            <option value="safe">Safe</option>
            <option value="caution">Caution</option>
            <option value="harmful">Harmful</option>
            <option value="medical_supervision_required">Medical Supervision</option>
          </select>
          <select value={verifiedFilter} onChange={(e) => setVerifiedFilter(e.target.value)} className="input-clinical px-3 py-1.5 text-xs">
            <option value="">All Status</option>
            <option value="false">Unverified</option>
            <option value="true">Verified</option>
          </select>
        </div>
      </div>

      {loading ? (
        <CardSkeleton lines={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title="No ingredients matched"
          description="Try clearing filters or searching by a different botanical or chemical name."
        />
      ) : (
        <div className="card-flat overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-surface-subtle border-b border-outline text-xs font-label text-on-surface-muted">
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3">Risk Level</th>
                  <th className="px-4 py-3">Penalty</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Verified</th>
                  <th className="px-4 py-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline text-sm">
                {items.map((ing) => (
                  <tr
                    key={ing.id}
                    className={`hover:bg-surface/60 transition-colors ${!ing.verified ? 'bg-moderate-tint/20' : ''}`}
                  >
                    <td className="px-4 py-3">
                      <span className="font-label font-medium text-on-surface block">{ing.canonical_name}</span>
                      {ing.display_name && <span className="text-xs text-on-surface-muted">{ing.display_name}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={getSafetyTone(ing.risk_level)}>
                        {RISK_LEVEL_LABEL[ing.risk_level] || ing.risk_level}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">-{ing.score_penalty}</td>
                    <td className="px-4 py-3 font-mono text-xs text-on-surface-muted">{ing.source}</td>
                    <td className="px-4 py-3">
                      {ing.verified ? (
                        <Badge tone="safe"><CheckCircle2 className="w-3 h-3" /> Yes</Badge>
                      ) : (
                        <Badge tone="moderate">Needs Review</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...ing })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline bg-surface-card text-xs font-label hover:border-primary hover:text-primary"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Moderate</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button type="button" disabled={page <= 1} onClick={() => load(page - 1)} className="btn-secondary py-1.5 px-3 text-xs">
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          <span className="font-mono text-xs text-on-surface-muted tabular-nums">
            Page {page} of {totalPages}
          </span>
          <button type="button" disabled={page >= totalPages} onClick={() => load(page + 1)} className="btn-secondary py-1.5 px-3 text-xs">
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm" onClick={() => setEditing(null)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-surface-card border-l border-outline h-full overflow-y-auto p-6 flex flex-col gap-5"
          >
            <div className="flex items-start justify-between border-b border-outline pb-3">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-primary">Moderate KB</span>
                <h2 className="font-headline text-xl text-on-surface">{editing.canonical_name}</h2>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="p-1.5 rounded border border-outline text-on-surface-muted">
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-xs text-on-surface">Risk Level</span>
              <select
                value={editing.risk_level}
                onChange={(e) => setEditing({ ...editing, risk_level: e.target.value })}
                className="input-clinical px-3 py-2 text-sm"
              >
                <option value="safe">Safe</option>
                <option value="caution">Caution</option>
                <option value="harmful">Harmful</option>
                <option value="medical_supervision_required">Medical Supervision Required</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-xs text-on-surface">Score Penalty (0–50)</span>
              <input
                type="number"
                min={0}
                max={50}
                value={editing.score_penalty}
                onChange={(e) => setEditing({ ...editing, score_penalty: e.target.value })}
                className="input-clinical px-3 py-2 text-sm font-mono"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-xs text-on-surface">Clinical Reason / Note</span>
              <textarea
                rows={4}
                value={editing.reason || ''}
                onChange={(e) => setEditing({ ...editing, reason: e.target.value })}
                className="input-clinical px-3 py-2 text-sm"
              />
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-surface-subtle border border-outline cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(editing.verified)}
                onChange={(e) => setEditing({ ...editing, verified: e.target.checked })}
                className="rounded text-primary border-outline focus:ring-primary"
              />
              <span className="font-label text-sm text-on-surface">Mark as Admin Verified</span>
            </label>

            <div className="mt-auto pt-4 border-t border-outline flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary px-5">
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
