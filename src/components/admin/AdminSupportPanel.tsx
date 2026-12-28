import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  Package,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  OrderRecord,
  StoreCurrency,
  SupportAssigneeOption,
  SupportInquiry,
  SupportInquiryStatus,
} from '../../types';
import { api } from '../../utils/api';
import { formatMoney, normalizeOrderStatus } from '../../utils/layout';

interface AdminSupportPanelProps {
  inquiries: SupportInquiry[];
  assignees?: SupportAssigneeOption[];
  orders?: OrderRecord[];
  currentStaffId?: string;
  currentStaffName?: string;
  currency?: StoreCurrency;
  resendConfigured: boolean;
  onInquiriesChange: (next: SupportInquiry[]) => void;
  onToast: (msg: string) => void;
}

const CANNED_MACROS: Array<{ label: string; text: string }> = [
  {
    label: 'Shipping Update',
    text: 'Thanks for reaching out. Your order is being prepared for dispatch — once scanned by the courier, live tracking will appear automatically in your Account and Track Order page.',
  },
  {
    label: 'Size & Fit',
    text: 'This piece is cut to a relaxed tailored fit. If you prefer a closer silhouette we recommend sizing down; for effortless layering, stick with your usual OVAII size.',
  },
  {
    label: 'Return Steps',
    text: 'You can initiate a free 28-day return or instant size exchange straight from your OVAII Account under Returns & Exchanges — no need to wait for a manual label.',
  },
];

function isResolved(status: SupportInquiryStatus): boolean {
  return status === 'Resolved' || status === 'Closed';
}

function normalizeDisplayStatus(status: SupportInquiryStatus): SupportInquiryStatus {
  if (status === 'Closed') return 'Resolved';
  if (status === 'Replied') return 'Waiting on Customer';
  return status;
}

export const AdminSupportPanel: React.FC<AdminSupportPanelProps> = ({
  inquiries,
  assignees: propAssignees = [],
  orders = [],
  currentStaffId,
  currency = 'USD',
  resendConfigured,
  onInquiriesChange,
  onToast,
}) => {
  const [filter, setFilter] = useState<
    'All' | 'Open' | 'In Progress' | 'Waiting on Customer' | 'Resolved'
  >('All');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(inquiries[0]?.id ?? null);
  const [replyText, setReplyText] = useState('');
  const [noteMode, setNoteMode] = useState<'public' | 'internal'>('public');
  const [sending, setSending] = useState(false);
  const [localAssignees, setLocalAssignees] = useState<SupportAssigneeOption[]>(propAssignees);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inquiriesRef = useRef(inquiries);
  inquiriesRef.current = inquiries;

  useEffect(() => {
    if (propAssignees.length > 0) setLocalAssignees(propAssignees);
  }, [propAssignees]);

  // Live poll every 10 seconds while Admin Support Inbox is open
  useEffect(() => {
    let active = true;
    const sync = () => {
      void api
        .getAdminSupportInquiries()
        .then((res) => {
          if (!active) return;
          if (Array.isArray(res.supportInquiries)) onInquiriesChange(res.supportInquiries);
          if (Array.isArray(res.assignees)) setLocalAssignees(res.assignees);
        })
        .catch(() => {});
    };
    sync();
    const timer = window.setInterval(sync, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [onInquiriesChange]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((i) => {
      const disp = normalizeDisplayStatus(i.status);
      if (filter !== 'All' && disp !== filter) return false;
      if (assigneeFilter === 'unassigned' && i.assignedToId) return false;
      if (assigneeFilter === 'mine' && currentStaffId && i.assignedToId !== currentStaffId) {
        return false;
      }
      if (
        assigneeFilter !== 'all' &&
        assigneeFilter !== 'unassigned' &&
        assigneeFilter !== 'mine' &&
        i.assignedToId !== assigneeFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${i.subject} ${i.customerName} ${i.email} ${i.orderNumber ?? ''} ${i.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inquiries, filter, assigneeFilter, search, currentStaffId]);

  const selected = useMemo(
    () => inquiries.find((i) => i.id === selectedId) ?? filtered[0] ?? null,
    [inquiries, selectedId, filtered]
  );

  // Mark thread read when selected
  useEffect(() => {
    if (!selected || !selected.unreadForAdmin) return;
    void api
      .updateAdminSupportInquiry(selected.id, { markRead: true })
      .then((res) => {
        onInquiriesChange(
          inquiriesRef.current.map((i) => (i.id === selected.id ? res.inquiry : i))
        );
      })
      .catch(() => {});
  }, [selected, onInquiriesChange]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selected?.id, selected?.replies.length]);

  const linkedOrder = useMemo(() => {
    if (!selected) return null;
    if (selected.orderNumber) {
      const cleanRef = selected.orderNumber.replace(/^#/, '').trim().toLowerCase();
      const exact = orders.find(
        (o) => o.orderNumber.replace(/^#/, '').trim().toLowerCase() === cleanRef
      );
      if (exact) return exact;
    }
    const cleanEmail = selected.email.trim().toLowerCase();
    return orders.find((o) => o.email.trim().toLowerCase() === cleanEmail) ?? null;
  }, [selected, orders]);

  const handleAssign = async (inq: SupportInquiry, nextAssigneeId: string) => {
    try {
      const res = await api.updateAdminSupportInquiry(inq.id, {
        assignedToId: nextAssigneeId ? nextAssigneeId : null,
      });
      onInquiriesChange(inquiries.map((i) => (i.id === inq.id ? res.inquiry : i)));
      onToast(
        res.inquiry.assignedToName
          ? `Assigned to ${res.inquiry.assignedToName}`
          : 'Unassigned conversation'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to assign conversation.');
    }
  };

  const handleStatus = async (inq: SupportInquiry, status: SupportInquiryStatus) => {
    try {
      const res = await api.updateAdminSupportInquiry(inq.id, { status });
      onInquiriesChange(inquiries.map((i) => (i.id === inq.id ? res.inquiry : i)));
      if (status === 'Resolved') {
        onToast(
          res.emailDelivery?.sent
            ? `Marked Resolved · Confirmation email sent to ${inq.email}`
            : 'Marked Resolved (email provider not configured)'
        );
      } else {
        onToast(`Status updated to ${status}`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const submitReply = async (resolveAfter = false) => {
    if (!selected || !replyText.trim()) return;
    const isInternal = noteMode === 'internal' && !resolveAfter;
    setSending(true);
    try {
      const res = await api.replySupportInquiry(selected.id, replyText.trim(), {
        isInternal,
        ...(resolveAfter ? { nextStatus: 'Resolved' } : {}),
      });
      onInquiriesChange(inquiries.map((i) => (i.id === selected.id ? res.inquiry : i)));
      setReplyText('');
      if (isInternal) {
        onToast('Internal staff note saved');
      } else if (resolveAfter) {
        onToast(
          res.emailDelivery.sent
            ? `Reply sent & ticket resolved · Confirmation emailed to ${selected.email}`
            : 'Reply saved & ticket marked Resolved'
        );
      } else {
        onToast('Reply sent to live chat & customer dashboard');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (inq: SupportInquiry) => {
    try {
      await api.deleteSupportInquiry(inq.id);
      const next = inquiries.filter((i) => i.id !== inq.id);
      onInquiriesChange(next);
      if (selectedId === inq.id) setSelectedId(next[0]?.id ?? null);
      onToast('Conversation deleted');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  const badgeClass = (status: SupportInquiryStatus) => {
    const s = normalizeDisplayStatus(status);
    if (s === 'Resolved') return 'bg-neutral-950 text-white border-neutral-950';
    if (s === 'Waiting on Customer') return 'bg-[#018849] text-white border-[#018849]';
    if (s === 'In Progress') return 'bg-neutral-200 text-neutral-950 border-neutral-300';
    return 'bg-white text-neutral-950 border-neutral-950';
  };

  return (
    <div className="space-y-5">
      {/* Header + Status Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-neutral-950">
            Customer Support Inbox
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Live two-way replies sync to the storefront widget and Customer Dashboard. Confirmation emails send automatically when marked Resolved.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['All', 'Open', 'In Progress', 'Waiting on Customer', 'Resolved'] as const).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider border cursor-pointer ${
                  filter === tab
                    ? 'bg-neutral-950 text-white border-neutral-950'
                    : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
                }`}
              >
                {tab}
              </button>
            )
          )}
        </div>
      </div>

      {/* Team Filter & Search Bar */}
      <div className="bg-white border border-neutral-200 p-3 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, subject, email, order #..."
            className="w-full pl-8 pr-3 py-1.5 border border-neutral-300 text-xs focus:border-neutral-950 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <UserCheck className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            aria-label="Filter by assigned team member"
            className="border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold bg-white focus:border-neutral-950 focus:outline-none"
          >
            <option value="all">All team members</option>
            {currentStaffId && <option value="mine">Assigned to me</option>}
            <option value="unassigned">Unassigned only</option>
            {localAssignees.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.role})
              </option>
            ))}
          </select>
        </div>
      </div>

      {!resendConfigured && (
        <div className="border border-neutral-300 bg-white px-4 py-2.5 text-xs text-neutral-700">
          Note: <strong>RESEND_API_KEY</strong> is not configured, so live replies work inside chat & Customer Account, while resolution confirmation emails stay disabled.
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="border border-dashed border-neutral-300 bg-white p-12 text-center">
          <MessageSquare className="w-8 h-8 text-neutral-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-neutral-900">No support conversations match</p>
          <p className="text-xs text-neutral-500 mt-1">
            Shopper messages from the storefront widget or Account Messages will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Conversation List */}
          <div className="lg:col-span-5 bg-white border border-neutral-200 divide-y divide-neutral-100 max-h-[680px] overflow-y-auto">
            {filtered.map((inq) => {
              const active = selected?.id === inq.id;
              return (
                <button
                  key={inq.id}
                  type="button"
                  onClick={() => setSelectedId(inq.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-neutral-100' : 'hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {inq.unreadForAdmin && (
                        <span
                          className="w-2 h-2 rounded-full bg-[#018849] shrink-0"
                          title="Unread customer message"
                        />
                      )}
                      <p className="text-xs font-extrabold text-neutral-950 truncate">
                        {inq.subject}
                      </p>
                    </div>
                    <span
                      className={`text-[9px] font-extrabold uppercase px-2 py-0.5 border shrink-0 ${badgeClass(
                        inq.status
                      )}`}
                    >
                      {normalizeDisplayStatus(inq.status)}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-600 mt-1 truncate">
                    {inq.customerName} · {inq.email}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-1.5 text-[10px] text-neutral-500">
                    <span className="truncate">
                      {inq.assignedToName
                        ? `Assigned: ${inq.assignedToName}`
                        : 'Unassigned'}
                      {inq.orderNumber ? ` · #${inq.orderNumber}` : ''}
                    </span>
                    <span className="shrink-0">{inq.updatedAt || inq.createdAt}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Thread */}
          <div className="lg:col-span-7 bg-white border border-neutral-200 flex flex-col">
            {selected && (
              <>
                <div className="p-4 border-b border-neutral-200 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-extrabold text-neutral-950">
                          {selected.subject}
                        </h3>
                        <span className="text-[10px] font-mono text-neutral-400 uppercase">
                          #{selected.id.slice(-8)}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        {selected.customerName} ({selected.email})
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isResolved(selected.status) ? (
                        <button
                          type="button"
                          onClick={() => void handleStatus(selected, 'Resolved')}
                          className="inline-flex items-center gap-1 bg-neutral-950 text-white px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider hover:bg-neutral-800 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Resolve
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleStatus(selected, 'Open')}
                          className="inline-flex items-center gap-1 border border-neutral-950 px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider hover:bg-neutral-950 hover:text-white cursor-pointer"
                        >
                          <Clock className="w-3 h-3" /> Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(selected)}
                        className="p-1.5 border border-neutral-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                        title="Delete conversation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Team Assignment + Status + Linked Order Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <label className="flex items-center gap-2 border border-neutral-200 px-2.5 py-1.5 bg-neutral-50 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-neutral-500 shrink-0">
                        Assignee:
                      </span>
                      <select
                        value={selected.assignedToId ?? ''}
                        onChange={(e) => void handleAssign(selected, e.target.value)}
                        className="flex-1 bg-transparent font-semibold text-neutral-950 focus:outline-none min-w-0"
                      >
                        <option value="">Unassigned</option>
                        {localAssignees.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.role})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex items-center gap-2 border border-neutral-200 px-2.5 py-1.5 bg-neutral-50 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-neutral-500 shrink-0">
                        Status:
                      </span>
                      <select
                        value={normalizeDisplayStatus(selected.status)}
                        onChange={(e) =>
                          void handleStatus(selected, e.target.value as SupportInquiryStatus)
                        }
                        className="flex-1 bg-transparent font-semibold text-neutral-950 focus:outline-none min-w-0"
                      >
                        <option value="Open">Open</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Waiting on Customer">Waiting on Customer</option>
                        <option value="Resolved">Resolved (sends email)</option>
                      </select>
                    </label>
                  </div>

                  {/* Linked Order Context & Satisfaction */}
                  {(linkedOrder || selected.satisfaction || selected.resolvedAt) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-neutral-50 border border-neutral-200 px-3 py-2">
                      {linkedOrder ? (
                        <div className="flex items-center gap-2 text-neutral-800">
                          <Package className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                          <span>
                            Order <strong>#{linkedOrder.orderNumber}</strong> ·{' '}
                            {normalizeOrderStatus(linkedOrder.status)} ·{' '}
                            {formatMoney(linkedOrder.total, currency)} ({linkedOrder.items.length}{' '}
                            {linkedOrder.items.length === 1 ? 'item' : 'items'})
                          </span>
                        </div>
                      ) : (
                        <span className="text-neutral-500">
                          {selected.resolvedAt
                            ? `Resolved ${selected.resolvedAt}${
                                selected.resolvedBy ? ` by ${selected.resolvedBy}` : ''
                              }`
                            : 'No matching order found'}
                        </span>
                      )}

                      {selected.satisfaction && (
                        <span className="inline-flex items-center gap-1 font-bold uppercase text-[10px] px-2 py-0.5 border border-neutral-950 bg-white text-neutral-950">
                          {selected.satisfaction === 'helpful' ? (
                            <>
                              <ThumbsUp className="w-3 h-3 text-[#018849]" /> Helpful
                            </>
                          ) : (
                            <>
                              <ThumbsDown className="w-3 h-3" /> Needs more help
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Message Timeline */}
                <div className="p-4 space-y-3 flex-1 min-h-[260px] max-h-[380px] overflow-y-auto bg-neutral-50">
                  {selected.replies.map((rep) => {
                    if (rep.isInternal) {
                      return (
                        <div
                          key={rep.id}
                          className="ml-auto max-w-[88%] p-3 border border-dashed border-neutral-400 bg-neutral-100 text-neutral-900"
                        >
                          <div className="flex items-center justify-between gap-4 text-[10px] text-neutral-600 mb-1">
                            <span className="inline-flex items-center gap-1 font-extrabold uppercase tracking-wider">
                              <Lock className="w-3 h-3" /> Internal Note · {rep.authorName}
                            </span>
                            <span>{rep.sentAt}</span>
                          </div>
                          <p className="text-xs whitespace-pre-wrap leading-relaxed">
                            {rep.message}
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={rep.id}
                        className={`p-3 border max-w-[88%] ${
                          rep.sender === 'admin'
                            ? 'ml-auto bg-neutral-950 text-white border-neutral-950'
                            : 'bg-white text-neutral-900 border-neutral-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 text-[10px] opacity-75 mb-1">
                          <span className="font-bold uppercase tracking-wider">
                            {rep.authorName}
                          </span>
                          <span>{rep.sentAt}</span>
                        </div>
                        <p className="text-xs whitespace-pre-wrap leading-relaxed">
                          {rep.message}
                        </p>
                      </div>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>

                {/* Composer */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitReply(false);
                  }}
                  className="p-4 border-t border-neutral-200 space-y-2.5 bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex border border-neutral-300">
                      <button
                        type="button"
                        onClick={() => setNoteMode('public')}
                        className={`px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider cursor-pointer ${
                          noteMode === 'public'
                            ? 'bg-neutral-950 text-white'
                            : 'bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        Public Reply
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoteMode('internal')}
                        className={`px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer ${
                          noteMode === 'internal'
                            ? 'bg-neutral-950 text-white'
                            : 'bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        <Lock className="w-3 h-3" /> Internal Note
                      </button>
                    </div>

                    {noteMode === 'public' && (
                      <div className="flex flex-wrap items-center gap-1">
                        {CANNED_MACROS.map((macro) => (
                          <button
                            key={macro.label}
                            type="button"
                            onClick={() =>
                              setReplyText((prev) =>
                                prev.trim() ? `${prev.trim()}\n\n${macro.text}` : macro.text
                              )
                            }
                            className="px-2 py-1 border border-neutral-200 hover:border-neutral-950 text-[10px] font-bold text-neutral-700 cursor-pointer"
                          >
                            + {macro.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      noteMode === 'internal'
                        ? 'Write an internal staff-only note (hidden from customer)...'
                        : `Reply live to ${selected.customerName} (visible in chat & Customer Account)...`
                    }
                    className={`w-full border p-2.5 text-xs focus:outline-none ${
                      noteMode === 'internal'
                        ? 'border-dashed border-neutral-400 bg-neutral-50 focus:border-neutral-950'
                        : 'border-neutral-300 focus:border-neutral-950'
                    }`}
                    required
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-neutral-500">
                      {noteMode === 'internal'
                        ? 'Staff only — never sent or shown to customers.'
                        : 'Replies sync live without sending an email until marked Resolved.'}
                    </span>
                    <div className="flex items-center gap-2 ml-auto">
                      {noteMode === 'public' && !isResolved(selected.status) && (
                        <button
                          type="button"
                          disabled={sending || !replyText.trim()}
                          onClick={() => void submitReply(true)}
                          className="inline-flex items-center gap-1.5 border border-neutral-950 px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-[0.08em] text-neutral-950 hover:bg-neutral-100 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Reply &amp; Resolve
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={sending || !replyText.trim()}
                        className="inline-flex items-center gap-2 bg-neutral-950 text-white px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.1em] hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                      >
                        {noteMode === 'internal' ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        {sending
                          ? 'Saving...'
                          : noteMode === 'internal'
                            ? 'Save Note'
                            : 'Send Reply'}
                      </button>
                    </div>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
