import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Download,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Trash2,
  Undo2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  CrmCustomerSummary,
  CrmFollowUpTask,
  CrmHighIntentLead,
  CrmSegmentId,
  CrmTimelineEvent,
  DiscountCode,
  StoreSettings,
} from '../../types';
import { api } from '../../utils/api';
import { formatMoney } from '../../utils/layout';

const PRESET_TAGS = [
  'VIP',
  'Stylist',
  'Wholesale',
  'Frequent Returner',
  'Prefers Express',
  'Size M/L',
  'Local Pickup',
];

const SEGMENT_META: Array<{
  id: CrmSegmentId;
  label: string;
  desc: string;
}> = [
  { id: 'vip', label: 'VIP Customers', desc: 'VIP tier, 3+ orders, or high spend' },
  { id: 'repeat', label: 'Repeat Buyers', desc: '2+ orders placed' },
  { id: 'first_time', label: 'First-Time Buyers', desc: 'Exactly 1 order — ready to win back' },
  { id: 'at_risk', label: 'At-Risk (60d+)', desc: 'Ordered before, no order in 60+ days' },
  { id: 'leads', label: 'High-Intent Leads', desc: 'Newsletter, cart, or restock signups (0 orders)' },
];

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function eventIcon(kind: CrmTimelineEvent['kind']) {
  switch (kind) {
    case 'order':
      return <ShoppingBag className="w-3.5 h-3.5 text-neutral-900" />;
    case 'return':
      return <Undo2 className="w-3.5 h-3.5 text-amber-700" />;
    case 'support':
      return <MessageCircle className="w-3.5 h-3.5 text-blue-700" />;
    case 'cart':
      return <ShoppingCart className="w-3.5 h-3.5 text-rose-700" />;
    case 'restock':
      return <Bell className="w-3.5 h-3.5 text-purple-700" />;
    case 'newsletter':
      return <Mail className="w-3.5 h-3.5 text-[#018849]" />;
    case 'task':
      return <CalendarClock className="w-3.5 h-3.5 text-neutral-700" />;
  }
}

export function AdminCrmSegmentsView({
  customers,
  leads,
  settings,
  loading,
  error,
  onRefresh,
  onOpenCustomer,
  onFlash,
}: {
  customers: CrmCustomerSummary[];
  leads: CrmHighIntentLead[];
  settings: StoreSettings;
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onOpenCustomer: (customerId: string) => void;
  onFlash: (msg: string) => void;
}) {
  const [activeSeg, setActiveSeg] = useState<CrmSegmentId>('vip');

  const counts = useMemo(() => {
    const segCustomers = (id: CrmSegmentId) =>
      customers.filter((c) => c.segments.includes(id));
    return {
      vip: { list: segCustomers('vip'), revenue: segCustomers('vip').reduce((s, c) => s + c.totalSpend, 0) },
      repeat: { list: segCustomers('repeat'), revenue: segCustomers('repeat').reduce((s, c) => s + c.totalSpend, 0) },
      first_time: { list: segCustomers('first_time'), revenue: segCustomers('first_time').reduce((s, c) => s + c.totalSpend, 0) },
      at_risk: { list: segCustomers('at_risk'), revenue: segCustomers('at_risk').reduce((s, c) => s + c.totalSpend, 0) },
      leads: { list: leads, revenue: 0 },
    };
  }, [customers, leads]);

  const handleExportSegment = () => {
    if (activeSeg === 'leads') {
      const rows = [
        ['Email', 'Sources', 'Last Activity'],
        ...leads.map((l) => [l.email, l.sources.join(' | '), l.lastActivityAt]),
      ];
      const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ovaii-crm-leads-${todayIso()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      onFlash(`Exported ${leads.length} high-intent leads`);
      return;
    }

    const rowsList = counts[activeSeg].list as CrmCustomerSummary[];
    const rows = [
      ['Name', 'Email', 'Phone', 'Tier', 'Orders', 'Total Spend (USD)', 'Tags', 'Days Since Last Order'],
      ...rowsList.map((c) => [
        c.name,
        c.email,
        c.phone ?? '',
        c.tier,
        String(c.ordersCount),
        c.totalSpend.toFixed(2),
        c.crmTags.join(' | '),
        c.daysSinceLastOrder !== undefined ? String(c.daysSinceLastOrder) : '',
      ]),
    ];
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ovaii-crm-${activeSeg}-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onFlash(`Exported ${rowsList.length} customers from ${activeSeg}`);
  };

  if (loading) {
    return (
      <div className="bg-white border border-neutral-200 p-10 text-center text-xs text-neutral-500">
        Loading customer segments...
      </div>
    );
  }
  if (error) {
    return (
      <div className="bg-white border border-rose-200 p-8 text-center text-xs font-semibold text-rose-600">
        {error}
      </div>
    );
  }

  const activeList = counts[activeSeg].list;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {SEGMENT_META.map((seg) => {
          const isSelected = activeSeg === seg.id;
          const count = counts[seg.id].list.length;
          const rev = counts[seg.id].revenue;
          return (
            <button
              key={seg.id}
              type="button"
              onClick={() => setActiveSeg(seg.id)}
              className={`p-4 text-left border transition-colors ${
                isSelected
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-white text-neutral-950 border-neutral-200 hover:border-neutral-950'
              }`}
            >
              <p className={`text-[10px] font-extrabold uppercase tracking-[0.06em] ${isSelected ? 'text-neutral-300' : 'text-neutral-500'}`}>
                {seg.label}
              </p>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums">{count}</p>
              <p className={`text-[11px] mt-0.5 tabular-nums ${isSelected ? 'text-emerald-400' : 'text-[#018849]'} font-bold`}>
                {seg.id === 'leads' ? 'Potential buyers' : formatMoney(rev, settings.currency, settings.exchangeRates)}
              </p>
              <p className={`text-[10px] mt-1 leading-snug ${isSelected ? 'text-neutral-400' : 'text-neutral-500'}`}>
                {seg.desc}
              </p>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-neutral-200">
        <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-900">
            {SEGMENT_META.find((s) => s.id === activeSeg)?.label} ({activeList.length})
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="h-8 px-3 border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              disabled={activeList.length === 0}
              onClick={handleExportSegment}
              className="h-8 px-3 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-40 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {activeList.length === 0 ? (
          <div className="py-10 text-center text-xs text-neutral-500">
            No contacts currently match this segment.
          </div>
        ) : activeSeg === 'leads' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-neutral-50 text-[10px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Intent Signals</th>
                  <th className="px-4 py-2.5">Last Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-bold text-neutral-950">{lead.email}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {lead.sources.map((src) => (
                          <span
                            key={src}
                            className="px-2 py-0.5 bg-neutral-100 border border-neutral-200 text-[10px] font-bold uppercase text-neutral-700"
                          >
                            {src.replace('_', ' ')}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-neutral-500">{lead.lastActivityAt || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-neutral-50 text-[10px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Orders</th>
                  <th className="px-4 py-2.5">Total Spend</th>
                  <th className="px-4 py-2.5">Tags</th>
                  <th className="px-4 py-2.5">Last Order</th>
                  <th className="px-4 py-2.5 text-right">CRM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {(activeList as CrmCustomerSummary[]).map((c) => (
                  <tr key={c.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3">
                      <p className="font-bold text-neutral-950">{c.name}</p>
                      <p className="text-[11px] text-neutral-500">{c.email || c.phone}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{c.ordersCount}</td>
                    <td className="px-4 py-3 font-bold tabular-nums">
                      {formatMoney(c.totalSpend, settings.currency, settings.exchangeRates)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {c.crmTags.length === 0 ? (
                          <span className="text-neutral-400">—</span>
                        ) : (
                          c.crmTags.map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.5 bg-neutral-100 border border-neutral-200 text-[10px] font-bold text-neutral-700"
                            >
                              {t}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-neutral-500">
                      {c.daysSinceLastOrder !== undefined ? `${c.daysSinceLastOrder}d ago` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(c.id)}
                        className="h-7 px-3 border border-neutral-300 hover:border-neutral-950 bg-white text-[10px] font-extrabold uppercase tracking-[0.04em]"
                      >
                        360° Profile
                      </button>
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

export function AdminCrmFollowUpsView({
  tasks,
  customers,
  teamNames,
  loading,
  onCreated,
  onUpdated,
  onDeleted,
  onOpenCustomer,
  onFlash,
}: {
  tasks: CrmFollowUpTask[];
  customers: CrmCustomerSummary[];
  teamNames: string[];
  loading: boolean;
  onCreated: (task: CrmFollowUpTask) => void;
  onUpdated: (task: CrmFollowUpTask) => void;
  onDeleted: (taskId: string) => void;
  onOpenCustomer: (customerId: string) => void;
  onFlash: (msg: string) => void;
}) {
  const [customerId, setCustomerId] = useState('');
  const [note, setNote] = useState('');
  const [dueDate, setDueDate] = useState(todayIso());
  const [assignedTo, setAssignedTo] = useState(teamNames[0] || '');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');

  useEffect(() => {
    if (!assignedTo && teamNames.length > 0) setAssignedTo(teamNames[0]);
  }, [assignedTo, teamNames]);

  const today = todayIso();

  const filtered = useMemo(
    () =>
      tasks.filter((t) => {
        if (filter === 'open') return !t.done;
        if (filter === 'done') return t.done;
        return true;
      }),
    [filter, tasks]
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerId || !note.trim()) return;
    setSaving(true);
    try {
      const res = await api.createAdminCrmTask({
        customerId,
        note: note.trim(),
        dueDate,
        assignedTo: assignedTo || 'Team',
      });
      onCreated(res.task);
      setNote('');
      onFlash('Added follow-up reminder');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to add follow-up');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDone = async (task: CrmFollowUpTask) => {
    try {
      const res = await api.updateAdminCrmTask(task.id, { done: !task.done });
      onUpdated(res.task);
      onFlash(res.task.done ? 'Marked follow-up complete' : 'Reopened follow-up');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to update task');
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      await api.deleteAdminCrmTask(taskId);
      onDeleted(taskId);
      onFlash('Removed follow-up task');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to delete task');
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreate}
        className="bg-white border border-neutral-200 p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end text-xs"
      >
        <label className="md:col-span-3 block">
          <span className="font-bold text-neutral-600">Customer</span>
          <select
            required
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
          >
            <option value="">Select customer...</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.email || c.phone})
              </option>
            ))}
          </select>
        </label>
        <label className="md:col-span-4 block">
          <span className="font-bold text-neutral-600">Follow-up note</span>
          <input
            required
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Check if exchange arrived safely"
            className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
          />
        </label>
        <label className="md:col-span-2 block">
          <span className="font-bold text-neutral-600">Due date</span>
          <input
            required
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
          />
        </label>
        <label className="md:col-span-2 block">
          <span className="font-bold text-neutral-600">Assigned to</span>
          <input
            type="text"
            list="crm-team-names"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            placeholder="Staff name"
            className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
          />
          <datalist id="crm-team-names">
            {teamNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </label>
        <button
          type="submit"
          disabled={saving || customers.length === 0}
          className="md:col-span-1 h-9 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-50 text-white font-extrabold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </form>

      <div className="bg-white border border-neutral-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex border border-neutral-300">
            {([
              { id: 'open', label: `Open (${tasks.filter((t) => !t.done).length})` },
              { id: 'done', label: `Done (${tasks.filter((t) => t.done).length})` },
              { id: 'all', label: `All (${tasks.length})` },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-8 px-3 text-[11px] font-bold ${
                  filter === tab.id ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-neutral-500">Loading follow-ups...</p>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-neutral-300 text-xs text-neutral-500">
            No follow-up tasks in this view.
          </div>
        ) : (
          <div className="divide-y divide-neutral-200 border border-neutral-200">
            {filtered.map((task) => {
              const isOverdue = !task.done && task.dueDate < today;
              const isToday = !task.done && task.dueDate === today;
              return (
                <div key={task.id} className="p-3.5 flex items-start justify-between gap-3 hover:bg-neutral-50">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleDone(task)}
                      aria-label={task.done ? 'Mark task open' : 'Mark task done'}
                      className={`mt-0.5 w-4 h-4 border flex items-center justify-center shrink-0 ${
                        task.done
                          ? 'bg-[#018849] border-[#018849] text-white'
                          : 'border-neutral-400 bg-white hover:border-neutral-950'
                      }`}
                    >
                      {task.done && <CheckCircle2 className="w-3 h-3" />}
                    </button>
                    <div className="min-w-0 text-xs space-y-0.5">
                      <p className={`font-semibold ${task.done ? 'line-through text-neutral-400' : 'text-neutral-950'}`}>
                        {task.note}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
                        <button
                          type="button"
                          onClick={() => onOpenCustomer(task.customerId)}
                          className="font-bold text-neutral-800 hover:underline"
                        >
                          {task.customerName}
                        </button>
                        <span>· Assigned to {task.assignedTo}</span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            task.done
                              ? 'bg-emerald-50 text-[#018849]'
                              : isOverdue
                                ? 'bg-rose-50 text-rose-700'
                                : isToday
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-neutral-100 text-neutral-600'
                          }`}
                        >
                          {task.done ? 'Done' : isOverdue ? `Overdue · ${task.dueDate}` : isToday ? 'Due Today' : task.dueDate}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete follow-up"
                    onClick={() => void handleDelete(task.id)}
                    className="p-1.5 text-neutral-400 hover:text-rose-600 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminCrmCustomerDrawer({
  customerId,
  settings,
  discounts,
  teamNames,
  onClose,
  onCustomerUpdated,
  onTaskCreated,
  onFlash,
}: {
  customerId: string;
  settings: StoreSettings;
  discounts: DiscountCode[];
  teamNames: string[];
  onClose: () => void;
  onCustomerUpdated: (customerId: string, patch: { crmTags?: string[]; notes?: string; tier?: 'Standard' | 'VIP' }) => void;
  onTaskCreated: (task: CrmFollowUpTask) => void;
  onFlash: (msg: string) => void;
}) {
  const [customer, setCustomer] = useState<CrmCustomerSummary | null>(null);
  const [events, setEvents] = useState<CrmTimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [notesDraft, setNotesDraft] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  const [actionTab, setActionTab] = useState<'none' | 'email' | 'task'>('none');
  const [emailSubject, setEmailSubject] = useState('A special thank-you from OVAII');
  const [emailBody, setEmailBody] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const [taskNote, setTaskNote] = useState('');
  const [taskDue, setTaskDue] = useState(todayIso());
  const [taskOwner, setTaskOwner] = useState(teamNames[0] || '');

  const activeDiscounts = useMemo(
    () => discounts.filter((d) => d.active),
    [discounts]
  );

  const loadTimeline = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminCrmTimeline(customerId);
      setCustomer(res.customer);
      setEvents(res.events ?? []);
      setNotesDraft(res.customer.notes ?? '');
      setEmailBody(`Hi ${res.customer.name.split(' ')[0] || 'there'},\n\nThank you for shopping with ${settings.storeName}. We wanted to share a little thank-you for your next order.`);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to load customer profile');
    } finally {
      setLoading(false);
    }
  }, [customerId, onFlash, settings.storeName]);

  useEffect(() => {
    void loadTimeline();
  }, [loadTimeline]);

  const persistTags = async (nextTags: string[]) => {
    if (!customer) return;
    setSavingMeta(true);
    try {
      await api.updateAdminCrmCustomer(customer.id, { crmTags: nextTags });
      setCustomer((prev) => (prev ? { ...prev, crmTags: nextTags } : prev));
      onCustomerUpdated(customer.id, { crmTags: nextTags });
      onFlash('Updated customer tags');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to update tags');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!customer) return;
    setSavingMeta(true);
    try {
      await api.updateAdminCrmCustomer(customer.id, { notes: notesDraft });
      setCustomer((prev) => (prev ? { ...prev, notes: notesDraft } : prev));
      onCustomerUpdated(customer.id, { notes: notesDraft });
      onFlash('Saved private customer notes');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to save notes');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleToggleVip = async () => {
    if (!customer) return;
    const nextTier: 'Standard' | 'VIP' = customer.tier === 'VIP' ? 'Standard' : 'VIP';
    try {
      await api.updateAdminCrmCustomer(customer.id, { tier: nextTier });
      setCustomer((prev) => (prev ? { ...prev, tier: nextTier } : prev));
      onCustomerUpdated(customer.id, { tier: nextTier });
      onFlash(`Marked customer as ${nextTier}`);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to update tier');
    }
  };

  const handleSendEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer || !emailSubject.trim() || !emailBody.trim()) return;
    setSendingEmail(true);
    try {
      const res = await api.sendAdminCrmEmail(customer.id, {
        subject: emailSubject.trim(),
        message: emailBody.trim(),
        promoCode: promoCode || undefined,
      });
      if (res.sent) {
        onFlash(`Sent email to ${customer.email}`);
      } else {
        onFlash('Logged email (configure RESEND_API_KEY to send live)');
      }
      setActionTab('none');
      void loadTimeline();
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to send email');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer || !taskNote.trim()) return;
    try {
      const res = await api.createAdminCrmTask({
        customerId: customer.id,
        note: taskNote.trim(),
        dueDate: taskDue,
        assignedTo: taskOwner || 'Team',
      });
      onTaskCreated(res.task);
      setTaskNote('');
      setActionTab('none');
      onFlash('Added follow-up reminder');
      void loadTimeline();
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Unable to add follow-up');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex justify-end anim-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Customer 360° CRM Profile"
    >
      <div className="bg-white w-full max-w-xl h-full flex flex-col shadow-2xl border-l border-neutral-200 anim-drawer-right">
        {/* Header */}
        <div className="px-5 py-4 bg-neutral-950 text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#018849] shrink-0" />
              <h2 className="text-base font-extrabold truncate">
                {customer?.name ?? 'Loading profile...'}
              </h2>
              {customer?.tier === 'VIP' && (
                <span className="px-1.5 py-0.5 bg-[#018849] text-white text-[9px] font-extrabold uppercase">
                  VIP
                </span>
              )}
            </div>
            {customer && (
              <p className="text-[11px] text-neutral-300 truncate mt-0.5">
                {customer.email} {customer.phone ? `· ${customer.phone}` : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CRM drawer"
            className="p-1 text-neutral-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading || !customer ? (
            <p className="py-16 text-center text-xs text-neutral-500">Loading 360° customer profile...</p>
          ) : (
            <>
              {/* Stats */}
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="bg-neutral-50 border border-neutral-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-neutral-500">Total Spend</p>
                  <p className="text-base font-extrabold tabular-nums mt-0.5">
                    {formatMoney(customer.totalSpend, settings.currency, settings.exchangeRates)}
                  </p>
                </div>
                <div className="bg-neutral-50 border border-neutral-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-neutral-500">Orders</p>
                  <p className="text-base font-extrabold tabular-nums mt-0.5">{customer.ordersCount}</p>
                </div>
                <div className="bg-neutral-50 border border-neutral-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-neutral-500">Avg Order</p>
                  <p className="text-base font-extrabold tabular-nums mt-0.5">
                    {formatMoney(customer.avgOrderValue, settings.currency, settings.exchangeRates)}
                  </p>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActionTab(actionTab === 'email' ? 'none' : 'email')}
                  className={`h-8 px-3 text-[11px] font-bold border inline-flex items-center gap-1.5 ${
                    actionTab === 'email' ? 'bg-neutral-950 text-white border-neutral-950' : 'border-neutral-300 hover:border-neutral-950'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Email / Promo
                </button>
                <button
                  type="button"
                  onClick={() => setActionTab(actionTab === 'task' ? 'none' : 'task')}
                  className={`h-8 px-3 text-[11px] font-bold border inline-flex items-center gap-1.5 ${
                    actionTab === 'task' ? 'bg-neutral-950 text-white border-neutral-950' : 'border-neutral-300 hover:border-neutral-950'
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  Add Follow-Up
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleVip()}
                  className="h-8 px-3 text-[11px] font-bold border border-neutral-300 hover:border-neutral-950 inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {customer.tier === 'VIP' ? 'Remove VIP' : 'Mark VIP'}
                </button>
              </div>

              {actionTab === 'email' && (
                <form onSubmit={handleSendEmail} className="bg-neutral-50 border border-neutral-200 p-4 space-y-2.5 text-xs">
                  <p className="font-extrabold uppercase tracking-[0.04em] text-neutral-900">
                    Send Direct Email to {customer.name}
                  </p>
                  <input
                    required
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Email subject"
                    className="w-full h-9 px-3 bg-white border border-neutral-300"
                  />
                  <textarea
                    required
                    rows={4}
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    className="w-full p-2.5 bg-white border border-neutral-300"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      className="h-9 px-2.5 bg-white border border-neutral-300 text-xs"
                    >
                      <option value="">No promo code</option>
                      {activeDiscounts.map((d) => (
                        <option key={d.id} value={d.code}>
                          Attach {d.code} ({d.type === 'percent' ? `${d.value}% off` : `$${d.value} off`})
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={sendingEmail}
                      className="h-9 px-4 bg-[#018849] hover:bg-[#006d3a] text-white font-extrabold uppercase tracking-[0.04em]"
                    >
                      {sendingEmail ? 'Sending...' : 'Send Email'}
                    </button>
                  </div>
                </form>
              )}

              {actionTab === 'task' && (
                <form onSubmit={handleAddTask} className="bg-neutral-50 border border-neutral-200 p-4 space-y-2.5 text-xs">
                  <p className="font-extrabold uppercase tracking-[0.04em] text-neutral-900">
                    New Follow-Up Reminder
                  </p>
                  <input
                    required
                    type="text"
                    value={taskNote}
                    onChange={(e) => setTaskNote(e.target.value)}
                    placeholder="e.g. Confirm jacket fit after delivery"
                    className="w-full h-9 px-3 bg-white border border-neutral-300"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      type="date"
                      value={taskDue}
                      onChange={(e) => setTaskDue(e.target.value)}
                      className="h-9 px-2.5 bg-white border border-neutral-300"
                    />
                    <input
                      type="text"
                      value={taskOwner}
                      onChange={(e) => setTaskOwner(e.target.value)}
                      placeholder="Assigned staff"
                      className="h-9 px-2.5 bg-white border border-neutral-300"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 px-4 bg-neutral-950 text-white font-extrabold uppercase tracking-[0.04em]"
                  >
                    Save Follow-Up
                  </button>
                </form>
              )}

              {/* Tags */}
              <div className="space-y-2 text-xs">
                <p className="font-extrabold uppercase tracking-[0.05em] text-neutral-500 inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  Customer Tags (Team Only)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {customer.crmTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-1 bg-neutral-950 text-white text-[10px] font-bold uppercase"
                    >
                      {tag}
                      <button
                        type="button"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => void persistTags(customer.crmTags.filter((t) => t !== tag))}
                        className="hover:text-rose-300"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  {PRESET_TAGS.filter((t) => !customer.crmTags.includes(t)).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={savingMeta}
                      onClick={() => void persistTags([...customer.crmTags, preset])}
                      className="px-2 py-1 border border-dashed border-neutral-300 hover:border-neutral-950 text-[10px] font-semibold text-neutral-600"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = tagDraft.trim();
                    if (!clean || customer.crmTags.includes(clean)) return;
                    void persistTags([...customer.crmTags, clean]);
                    setTagDraft('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    placeholder="Add custom tag..."
                    className="flex-1 h-8 px-2.5 border border-neutral-300 text-xs"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold"
                  >
                    Add
                  </button>
                </form>
              </div>

              {/* Private Notes */}
              <div className="bg-amber-50/60 border border-amber-200 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold uppercase tracking-[0.04em] text-amber-900">
                    Private Team Notes
                  </span>
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={() => void handleSaveNotes()}
                    className="h-7 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-[10px] font-extrabold uppercase"
                  >
                    Save notes
                  </button>
                </div>
                <textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  rows={3}
                  placeholder="Fit preferences, sizing notes, or private context (never visible to the customer)..."
                  className="w-full p-2.5 bg-white border border-amber-300 text-xs focus:border-neutral-950 focus:outline-none"
                />
              </div>

              {/* Unified Activity Timeline */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-neutral-500">
                  Unified Timeline ({events.length})
                </p>
                {events.length === 0 ? (
                  <p className="text-xs text-neutral-500 border border-dashed border-neutral-300 p-5 text-center">
                    No recorded activity yet for this customer.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-200 border border-neutral-200">
                    {events.map((ev) => (
                      <div key={ev.id} className="p-3 flex items-start gap-3 text-xs">
                        <div className="w-7 h-7 bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0 mt-0.5">
                          {eventIcon(ev.kind)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold text-neutral-950">{ev.title}</p>
                            {ev.status && (
                              <span className="px-1.5 py-0.5 bg-neutral-100 text-[10px] font-bold uppercase text-neutral-700">
                                {ev.status}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-neutral-600 mt-0.5">{ev.detail}</p>
                          <p className="text-[10px] text-neutral-400 mt-0.5">{ev.dateLabel}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
