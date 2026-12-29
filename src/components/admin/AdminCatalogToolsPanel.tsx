import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Download, RefreshCw, Search, Star, Trash2 } from 'lucide-react';
import { api } from '../../utils/api';

interface RestockAlertItem {
  id: string;
  productId: string;
  productTitle: string;
  size?: string;
  email: string;
  createdAtIso: string;
  notified: boolean;
  notifiedAtIso?: string;
}

interface AdminReviewItem {
  id: string;
  productId: string;
  productTitle: string;
  author: string;
  rating: number;
  title: string;
  comment: string;
  fitFeedback: string;
  date: string;
  verified: boolean;
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AdminRestockAlertsPanel({
  onFlash,
}: {
  onFlash: (msg: string) => void;
}) {
  const [alerts, setAlerts] = useState<RestockAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'waiting' | 'notified'>('all');

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminRestockAlerts();
      setAlerts(res.alerts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load restock alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const demandSummary = useMemo(() => {
    const map = new Map<string, { label: string; size: string; count: number; waiting: number }>();
    for (const a of alerts) {
      const sizeLabel = a.size || 'Any';
      const key = `${a.productId}__${sizeLabel}`;
      const prev = map.get(key) ?? { label: a.productTitle, size: sizeLabel, count: 0, waiting: 0 };
      prev.count += 1;
      if (!a.notified) prev.waiting += 1;
      map.set(key, prev);
    }
    return Array.from(map.values())
      .sort((a, b) => b.waiting - a.waiting || b.count - a.count)
      .slice(0, 6);
  }, [alerts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alerts.filter((a) => {
      if (statusFilter === 'waiting' && a.notified) return false;
      if (statusFilter === 'notified' && !a.notified) return false;
      if (!q) return true;
      return (
        a.productTitle.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.size ?? '').toLowerCase().includes(q)
      );
    });
  }, [alerts, query, statusFilter]);

  const handleToggleNotified = async (item: RestockAlertItem) => {
    try {
      const res = await api.updateAdminRestockAlert(item.id, !item.notified);
      setAlerts((prev) => prev.map((a) => (a.id === item.id ? res.alert : a)));
      onFlash(res.alert.notified ? 'Marked alert as notified' : 'Reopened restock alert');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to update alert');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteAdminRestockAlert(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      onFlash('Removed restock alert');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to delete alert');
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['Product', 'Size', 'Email', 'Status', 'Requested At'],
      ...filtered.map((a) => [
        a.productTitle,
        a.size || 'Any',
        a.email,
        a.notified ? 'Notified' : 'Waiting',
        a.createdAtIso,
      ]),
    ];
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ovaii-restock-demand-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onFlash(`Exported ${filtered.length} restock alert${filtered.length === 1 ? '' : 's'}`);
  };

  return (
    <div className="space-y-4">
      {demandSummary.length > 0 && (
        <div className="bg-white border border-neutral-200 p-4">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-neutral-500 mb-3">
            Most Requested Out-of-Stock Items
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {demandSummary.map((d) => (
              <div
                key={`${d.label}-${d.size}`}
                className="border border-neutral-200 bg-neutral-50 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-neutral-950 truncate">{d.label}</p>
                  <p className="text-[11px] text-neutral-500">Size: {d.size}</p>
                </div>
                <span className="px-2 py-0.5 bg-neutral-950 text-white font-extrabold tabular-nums shrink-0">
                  {d.waiting} waiting
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-neutral-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search product, size, or email..."
                className="h-9 pl-8 pr-3 border border-neutral-300 text-xs w-56 sm:w-64"
              />
            </div>
            <div className="inline-flex border border-neutral-300">
              {([
                { id: 'all', label: `All (${alerts.length})` },
                { id: 'waiting', label: `Waiting (${alerts.filter((a) => !a.notified).length})` },
                { id: 'notified', label: `Notified (${alerts.filter((a) => a.notified).length})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`h-9 px-3 text-[11px] font-bold ${
                    statusFilter === tab.id
                      ? 'bg-neutral-950 text-white'
                      : 'bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAlerts()}
              className="h-9 px-3 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV ({filtered.length})
            </button>
          </div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-xs text-neutral-500">Loading restock alerts...</p>
        ) : error ? (
          <p className="py-8 text-center text-xs font-semibold text-rose-600">{error}</p>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-neutral-300 text-xs text-neutral-500">
            {alerts.length === 0
              ? 'No restock alert signups yet. When shoppers request alerts on sold-out sizes, they appear here.'
              : 'No restock alerts match this filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto border border-neutral-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-neutral-50 text-[10px] uppercase tracking-[0.06em] text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Size</th>
                  <th className="px-4 py-2.5">Shopper Email</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Requested</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-semibold text-neutral-950">{item.productTitle}</td>
                    <td className="px-4 py-3 font-bold text-neutral-700">{item.size || 'Any'}</td>
                    <td className="px-4 py-3 text-neutral-700">{item.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase ${
                          item.notified
                            ? 'bg-emerald-50 text-[#018849] border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {item.notified ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Bell className="w-3 h-3" />
                        )}
                        {item.notified ? 'Notified' : 'Waiting'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-neutral-500 whitespace-nowrap">
                      {new Date(item.createdAtIso).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleNotified(item)}
                          className="h-7 px-2.5 border border-neutral-300 hover:border-neutral-950 text-[10px] font-bold uppercase"
                        >
                          {item.notified ? 'Reopen' : 'Mark Notified'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete alert for ${item.email}`}
                          onClick={() => void handleDelete(item.id)}
                          className="h-7 w-7 border border-neutral-200 text-neutral-400 hover:text-rose-600 hover:border-rose-300 inline-flex items-center justify-center"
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
        )}
      </div>
    </div>
  );
}

export function AdminReviewsModerationPanel({
  onFlash,
}: {
  onFlash: (msg: string) => void;
}) {
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminReviews();
      setReviews(res.reviews ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer reviews.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return reviews;
    return reviews.filter(
      (r) =>
        r.productTitle.toLowerCase().includes(q) ||
        r.author.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
    );
  }, [query, reviews]);

  const handleDelete = async (review: AdminReviewItem) => {
    try {
      await api.deleteAdminReview(review.productId, review.id);
      setReviews((prev) => prev.filter((r) => !(r.productId === review.productId && r.id === review.id)));
      setConfirmDeleteId(null);
      onFlash('Deleted review from storefront');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to delete review');
    }
  };

  return (
    <div className="bg-white border border-neutral-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search product, author, or review text..."
            className="h-9 pl-8 pr-3 border border-neutral-300 text-xs w-64 sm:w-80"
          />
        </div>
        <button
          type="button"
          onClick={() => void loadReviews()}
          className="h-9 px-3 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh ({reviews.length})
        </button>
      </div>

      {loading ? (
        <p className="py-10 text-center text-xs text-neutral-500">Loading customer reviews...</p>
      ) : error ? (
        <p className="py-8 text-center text-xs font-semibold text-rose-600">{error}</p>
      ) : filtered.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-neutral-300 text-xs text-neutral-500">
          {reviews.length === 0
            ? 'No customer-submitted reviews yet. Reviews submitted on product pages appear here for moderation.'
            : 'No reviews match your search.'}
        </div>
      ) : (
        <div className="divide-y divide-neutral-200 border border-neutral-200">
          {filtered.map((rev) => (
            <article key={`${rev.productId}-${rev.id}`} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-neutral-50">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-extrabold text-neutral-950">{rev.productTitle}</span>
                  <span className="inline-flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= rev.rating ? 'fill-neutral-950 text-neutral-950' : 'text-neutral-300'
                        }`}
                      />
                    ))}
                  </span>
                  {rev.verified && (
                    <span className="px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 text-[#018849] text-[10px] font-bold uppercase">
                      Verified Buyer
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 bg-neutral-100 text-neutral-600 text-[10px] font-semibold">
                    {rev.fitFeedback}
                  </span>
                </div>
                <p className="text-sm font-bold text-neutral-900">{rev.title}</p>
                <p className="text-xs text-neutral-700 leading-relaxed">{rev.comment}</p>
                <p className="text-[11px] text-neutral-500">
                  By <strong className="text-neutral-800">{rev.author}</strong> · {rev.date}
                </p>
              </div>

              <div className="shrink-0 flex items-center gap-2">
                {confirmDeleteId === rev.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleDelete(rev)}
                      className="h-8 px-3 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold uppercase"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 px-2.5 border border-neutral-300 text-[11px] font-bold"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(rev.id)}
                    className="h-8 px-3 border border-neutral-200 text-neutral-500 hover:text-rose-600 hover:border-rose-300 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
