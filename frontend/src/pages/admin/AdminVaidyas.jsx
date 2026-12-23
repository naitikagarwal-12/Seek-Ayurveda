import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  CheckCircle2,
  XCircle,
  Trash2,
  X,
  Stethoscope,
  MapPin,
  Phone,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { adminApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { extractPagination, formatLabel } from '../../utils/format';

const TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'verified', label: 'Verified' },
  { id: 'all', label: 'All' },
];

export default function AdminVaidyas() {
  const toast = useToast();
  const [statusTab, setStatusTab] = useState('pending');
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selected, setSelected] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (targetPage = 1) => {
    setLoading(true);
    try {
      const res = await adminApi.vaidyas({ status: statusTab, q: q || undefined, page: targetPage, limit: 15 });
      setItems(res.data?.items || []);
      const pg = extractPagination(res.data, targetPage);
      setPage(pg.page);
      setTotalPages(pg.totalPages);
    } catch (err) {
      toast.error(err.message || 'Failed to load Vaidya queue.');
    } finally {
      setLoading(false);
    }
  }, [statusTab, q, toast]);

  useEffect(() => {
    load(1);
  }, [load]);

  const handleVerify = async (vaidya, nextVerified) => {
    setBusyId(vaidya.id);
    try {
      await adminApi.verifyVaidya(vaidya.id, { verified: nextVerified });
      toast.success(nextVerified ? `Approved ${vaidya.name}.` : `Revoked verification for ${vaidya.name}.`);
      setSelected(null);
      load(page);
    } catch (err) {
      toast.error(err.message || 'Verification update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (vaidya) => {
    setBusyId(vaidya.id);
    try {
      await adminApi.deleteVaidya(vaidya.id);
      toast.success(`Deleted ${vaidya.name}.`);
      setConfirmDelete(null);
      setSelected(null);
      load(page);
    } catch (err) {
      toast.error(err.message || 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="card-flat p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-full bg-surface-subtle border border-outline self-start">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusTab(t.id)}
              className={`px-3.5 py-1.5 rounded-full font-label text-xs transition-all ${
                statusTab === t.id
                  ? 'bg-surface-card text-on-surface shadow-sm font-semibold'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQ(searchInput.trim());
          }}
          className="flex items-center gap-2 w-full md:w-80"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, city, NCISM no..."
              className="input-clinical pl-9 pr-3 py-1.5 text-sm"
            />
          </div>
          <button type="submit" className="btn-primary py-1.5 px-3.5 text-xs shrink-0">
            Search
          </button>
        </form>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Stethoscope}
          title={`No ${statusTab === 'all' ? '' : statusTab + ' '}Vaidya listings`}
          description="Practitioner registrations submitted from Vaidya-Locator appear here for review."
        />
      ) : (
        <div className="card-flat overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-surface-subtle border-b border-outline text-xs font-label text-on-surface-muted">
                  <th className="px-4 py-3">Practitioner / Clinic</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Reg. No</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline text-sm">
                {items.map((v) => (
                  <tr key={v.id} className="hover:bg-surface/60 transition-colors">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelected(v)}
                        className="text-left group"
                      >
                        <span className="font-title font-medium text-on-surface group-hover:text-primary block">
                          {v.name}
                        </span>
                        <span className="text-xs text-on-surface-muted">
                          {formatLabel(v.facility_type)} • {(v.qualifications || []).join(', ')}
                        </span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-on-surface-muted">
                      {[v.address?.city, v.address?.state].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-on-surface-muted">
                      {v.registration_number || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={v.verified ? 'safe' : 'moderate'}>
                        {v.verified ? 'Verified' : 'Pending'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {!v.verified ? (
                          <button
                            type="button"
                            disabled={busyId === v.id}
                            onClick={() => handleVerify(v, true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-safe-tint text-safe text-xs font-label hover:opacity-85"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === v.id}
                            onClick={() => handleVerify(v, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-moderate-tint text-moderate text-xs font-label hover:opacity-85"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(v)}
                          aria-label={`Delete ${v.name}`}
                          className="p-1.5 rounded-full text-on-surface-muted hover:text-risk hover:bg-risk-tint transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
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

      {/* Detail Preview Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div
            className="w-full max-w-md bg-surface-card border-l border-outline h-full overflow-y-auto p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-outline pb-4">
              <div>
                <Badge tone={selected.verified ? 'safe' : 'moderate'}>
                  {selected.verified ? 'Verified' : 'Pending Review'}
                </Badge>
                <h2 className="font-headline text-2xl text-on-surface mt-2">{selected.name}</h2>
                <p className="font-mono text-xs text-on-surface-muted">{selected.registration_number || 'No reg number'}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1.5 rounded border border-outline text-on-surface-muted">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-sm">
              <div className="flex items-start gap-2 text-on-surface-muted">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
                <span>
                  {[selected.address?.line1, selected.address?.city, selected.address?.state, selected.address?.pincode]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </div>
              {Array.isArray(selected.location?.coordinates) && (
                <p className="font-mono text-xs text-on-surface-muted">
                  Coordinates: {selected.location.coordinates[1]}, {selected.location.coordinates[0]}
                </p>
              )}
              {selected.contact?.phone && (
                <div className="flex items-center gap-2 text-on-surface-muted font-mono text-xs">
                  <Phone className="w-4 h-4 text-primary" />
                  <span>{selected.contact.phone}</span>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 pt-2">
                {(selected.specializations || []).map((s) => (
                  <Badge key={s} tone="neutral">{s}</Badge>
                ))}
              </div>
            </div>

            <div className="mt-auto pt-4 border-t border-outline flex flex-wrap gap-2">
              {!selected.verified ? (
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => handleVerify(selected, true)}
                  className="btn-primary flex-1"
                >
                  Approve Clinic
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => handleVerify(selected, false)}
                  className="btn-secondary flex-1"
                >
                  Revoke Verification
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDelete(selected)}
                className="btn-secondary text-risk hover:border-risk/40"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={() => setConfirmDelete(null)}>
          <div className="card-flat w-full max-w-sm p-6 flex flex-col gap-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-headline text-xl text-on-surface">Delete listing?</h3>
            <p className="font-body text-sm text-on-surface-muted">
              Permanently remove <strong>{confirmDelete.name}</strong> from the Vaidya directory.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={() => handleDelete(confirmDelete)}
                className="px-4 py-2 rounded-full bg-risk text-white font-label text-xs font-medium"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
