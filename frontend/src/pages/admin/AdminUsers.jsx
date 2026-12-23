import React, { useCallback, useEffect, useState } from 'react';
import { Search, Users as UsersIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { adminApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { extractPagination, formatDate } from '../../utils/format';

export default function AdminUsers() {
  const { user: actingAdmin } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [updatingId, setUpdatingId] = useState(null);

  const load = useCallback(async (targetPage = 1) => {
    setLoading(true);
    try {
      const res = await adminApi.users({
        q: q || undefined,
        role: roleFilter || undefined,
        page: targetPage,
        limit: 20,
      });
      setItems(res.data?.items || []);
      const pg = extractPagination(res.data, targetPage);
      setPage(pg.page);
      setTotalPages(pg.totalPages);
    } catch (err) {
      toast.error(err.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, toast]);

  useEffect(() => {
    load(1);
  }, [load]);

  const handleRoleChange = async (targetUser, newRole) => {
    if (targetUser.role === newRole) return;
    setUpdatingId(targetUser.id);
    try {
      await adminApi.updateUserRole(targetUser.id, newRole);
      toast.success(`Updated ${targetUser.email} to ${newRole}.`);
      setItems((prev) => prev.map((u) => (u.id === targetUser.id ? { ...u, role: newRole } : u)));
    } catch (err) {
      toast.error(err.message || 'Role update failed.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="card-flat p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQ(searchInput.trim());
          }}
          className="flex items-center gap-2 flex-1 min-w-0 sm:max-w-md"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name or email..."
              className="input-clinical pl-9 pr-3 py-1.5 text-sm"
            />
          </div>
          <button type="submit" className="btn-primary py-1.5 px-3.5 text-xs shrink-0">
            Search
          </button>
        </form>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="input-clinical px-3 py-1.5 text-xs w-full sm:w-40"
        >
          <option value="">All Roles</option>
          <option value="user">User</option>
          <option value="vaidya">Vaidya</option>
          <option value="admin">Admin</option>
        </select>
      </div>

      {loading ? (
        <CardSkeleton lines={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="No users found"
          description="Try clearing the search query or role filter."
        />
      ) : (
        <div className="card-flat overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-surface-subtle border-b border-outline text-xs font-label text-on-surface-muted">
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Dosha</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline text-sm">
                {items.map((u) => {
                  const isSelf = actingAdmin?.id === u.id;
                  const doshaText = u.dosha_primary
                    ? u.dosha_secondary
                      ? `${u.dosha_primary}-${u.dosha_secondary}`
                      : u.dosha_primary
                    : 'Unassessed';
                  return (
                    <tr key={u.id} className="hover:bg-surface/60 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-label font-medium text-on-surface block">
                          {u.full_name} {isSelf && <span className="text-xs text-primary">(You)</span>}
                        </span>
                        <span className="font-mono text-xs text-on-surface-muted">{u.email}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={u.dosha_primary ? 'safe' : 'neutral'}>{doshaText}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-on-surface-muted">
                        {formatDate(u.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          disabled={isSelf || updatingId === u.id}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          aria-label={`Change role for ${u.email}`}
                          className="input-clinical px-2.5 py-1 text-xs w-28 disabled:opacity-60"
                        >
                          <option value="user">user</option>
                          <option value="vaidya">vaidya</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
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
    </div>
  );
}
