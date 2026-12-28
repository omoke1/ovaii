import React, { useState } from 'react';
import { MessageSquare, Send, Trash2, CheckCircle2, Clock } from 'lucide-react';
import type { SupportInquiry } from '../../types';
import { api } from '../../utils/api';

interface AdminSupportPanelProps {
  inquiries: SupportInquiry[];
  resendConfigured: boolean;
  onInquiriesChange: (next: SupportInquiry[]) => void;
  onToast: (msg: string) => void;
}

export const AdminSupportPanel: React.FC<AdminSupportPanelProps> = ({
  inquiries,
  resendConfigured,
  onInquiriesChange,
  onToast,
}) => {
  const [filter, setFilter] = useState<'All' | SupportInquiry['status']>('All');
  const [selectedId, setSelectedId] = useState<string | null>(inquiries[0]?.id ?? null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const filtered = inquiries.filter((i) => filter === 'All' || i.status === filter);
  const selected = inquiries.find((i) => i.id === selectedId) ?? filtered[0] ?? null;

  const handleStatus = async (inq: SupportInquiry, status: SupportInquiry['status']) => {
    try {
      const res = await api.updateSupportInquiryStatus(inq.id, status);
      onInquiriesChange(inquiries.map((i) => (i.id === inq.id ? res.inquiry : i)));
      onToast(`Marked inquiry as ${status}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    setSending(true);
    try {
      const res = await api.replySupportInquiry(selected.id, replyText.trim());
      onInquiriesChange(inquiries.map((i) => (i.id === selected.id ? res.inquiry : i)));
      setReplyText('');
      onToast(
        res.emailDelivery.sent
          ? `Reply emailed to ${selected.email}`
          : 'Reply saved to thread (email provider not configured)'
      );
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
      onToast('Inquiry deleted');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete inquiry.');
    }
  };

  const badgeClass = (status: SupportInquiry['status']) =>
    status === 'Open'
      ? 'bg-amber-50 text-amber-800'
      : status === 'Replied'
        ? 'bg-[#e6f4ec] text-[#0c5d37]'
        : 'bg-neutral-100 text-neutral-600';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-neutral-950">
            Customer Support Inbox
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Messages submitted via the storefront help widget. Replies send directly via Resend email.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['All', 'Open', 'Replied', 'Closed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                filter === tab
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {!resendConfigured && (
        <div className="border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          Note: <strong>RESEND_API_KEY</strong> is not configured, so replies will be saved internally without emailing the customer.
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="border border-dashed border-neutral-300 bg-white p-12 text-center">
          <MessageSquare className="w-8 h-8 text-neutral-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-neutral-900">No support inquiries</p>
          <p className="text-xs text-neutral-500 mt-1">
            Shopper messages sent from the floating support widget will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white border border-neutral-200 divide-y divide-neutral-100 max-h-[600px] overflow-y-auto">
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
                    <p className="text-xs font-extrabold text-neutral-950 truncate">{inq.subject}</p>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 shrink-0 ${badgeClass(inq.status)}`}>
                      {inq.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-600 mt-1 truncate">
                    {inq.customerName} · {inq.email}
                  </p>
                  <div className="flex items-center justify-between mt-1.5 text-[10px] text-neutral-400">
                    <span>{inq.orderNumber ? `Order #${inq.orderNumber}` : 'General inquiry'}</span>
                    <span>{inq.createdAt}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 bg-white border border-neutral-200 flex flex-col">
            {selected && (
              <>
                <div className="p-4 border-b border-neutral-200 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-neutral-950">{selected.subject}</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {selected.customerName} ({selected.email})
                      {selected.orderNumber ? ` · Order #${selected.orderNumber}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {selected.status !== 'Closed' ? (
                      <button
                        type="button"
                        onClick={() => void handleStatus(selected, 'Closed')}
                        className="inline-flex items-center gap-1 border border-neutral-300 px-2.5 py-1 text-[10px] font-bold uppercase hover:border-neutral-950 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Close
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStatus(selected, 'Open')}
                        className="inline-flex items-center gap-1 border border-neutral-300 px-2.5 py-1 text-[10px] font-bold uppercase hover:border-neutral-950 cursor-pointer"
                      >
                        <Clock className="w-3 h-3" /> Reopen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(selected)}
                      className="p-1.5 border border-neutral-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                      title="Delete inquiry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-3 flex-1 max-h-[380px] overflow-y-auto bg-neutral-50">
                  {selected.replies.map((rep) => (
                    <div
                      key={rep.id}
                      className={`p-3 border max-w-[88%] ${
                        rep.sender === 'admin'
                          ? 'ml-auto bg-neutral-950 text-white border-neutral-950'
                          : 'bg-white text-neutral-900 border-neutral-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-[10px] opacity-75 mb-1">
                        <span className="font-bold uppercase tracking-wider">{rep.authorName}</span>
                        <span>{rep.sentAt}</span>
                      </div>
                      <p className="text-xs whitespace-pre-wrap leading-relaxed">{rep.message}</p>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleReply} className="p-4 border-t border-neutral-200 space-y-2.5">
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Write a reply to ${selected.customerName}...`}
                    className="w-full border border-neutral-300 p-2.5 text-xs focus:border-neutral-950 focus:outline-none"
                    required
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center gap-2 bg-neutral-950 text-white px-4 py-2 text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sending ? 'Sending...' : 'Send Email Reply'}
                    </button>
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
