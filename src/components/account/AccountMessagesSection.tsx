import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { OrderRecord, SupportInquiry, SupportInquiryStatus } from '../../types';
import { api } from '../../utils/api';

interface AccountMessagesSectionProps {
  inquiries: SupportInquiry[];
  orders: OrderRecord[];
  customerName: string;
  customerEmail: string;
  onInquiriesChange: (next: SupportInquiry[]) => void;
}

function isResolved(status: SupportInquiryStatus): boolean {
  return status === 'Resolved' || status === 'Closed';
}

function badgeClass(status: SupportInquiryStatus): string {
  if (isResolved(status)) return 'bg-neutral-950 text-white border-neutral-950';
  if (status === 'Waiting on Customer' || status === 'Replied') {
    return 'bg-[#018849] text-white border-[#018849]';
  }
  if (status === 'In Progress') return 'bg-neutral-200 text-neutral-950 border-neutral-300';
  return 'bg-white text-neutral-950 border-neutral-950';
}

export const AccountMessagesSection: React.FC<AccountMessagesSectionProps> = ({
  inquiries,
  orders,
  customerName,
  customerEmail,
  onInquiriesChange,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(inquiries[0]?.id ?? null);
  const [composing, setComposing] = useState(inquiries.length === 0);
  const [subject, setSubject] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [message, setMessage] = useState('');
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState('');

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inquiriesRef = useRef(inquiries);
  inquiriesRef.current = inquiries;

  // Live poll while Customer Messages tab is visible
  useEffect(() => {
    let active = true;
    const sync = () => {
      void api
        .getCustomerSupportInquiries()
        .then((res) => {
          if (!active) return;
          if (Array.isArray(res.supportInquiries)) {
            onInquiriesChange(res.supportInquiries);
          }
        })
        .catch(() => {});
    };
    sync();
    const timer = window.setInterval(sync, 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [onInquiriesChange]);

  const selected = useMemo(() => {
    if (composing) return null;
    return inquiries.find((i) => i.id === selectedId) ?? inquiries[0] ?? null;
  }, [inquiries, selectedId, composing]);

  // Clear unread flag when opening a conversation
  useEffect(() => {
    if (!selected || !selected.unreadForCustomer) return;
    void api
      .getCustomerSupportInquiry(selected.id, { markRead: true })
      .then((res) => {
        if (res.inquiry) {
          onInquiriesChange(
            inquiriesRef.current.map((i) => (i.id === selected.id ? res.inquiry : i))
          );
        }
      })
      .catch(() => {});
  }, [selected, onInquiriesChange]);

  useEffect(() => {
    if (selected) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selected?.id, selected?.replies.length]);

  const handleStartConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setError('');
    setSending(true);
    try {
      const res = await api.submitSupportInquiry({
        customerName: customerName.trim() || 'OVAII Customer',
        email: customerEmail.trim(),
        subject: subject.trim(),
        message: message.trim(),
        orderNumber: orderNumber.trim() || undefined,
      });
      setSubject('');
      setOrderNumber('');
      setMessage('');
      if (res.inquiry) {
        const next = [res.inquiry, ...inquiries.filter((i) => i.id !== res.inquiry!.id)];
        onInquiriesChange(next);
        setSelectedId(res.inquiry.id);
        setComposing(false);
      } else {
        const refreshed = await api.getCustomerSupportInquiries();
        onInquiriesChange(refreshed.supportInquiries);
        setSelectedId(refreshed.supportInquiries[0]?.id ?? null);
        setComposing(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selected || !replyText.trim() || sending) return;
    setError('');
    setSending(true);
    try {
      const res = await api.replyCustomerSupportInquiry(selected.id, replyText.trim());
      setReplyText('');
      onInquiriesChange(inquiries.map((i) => (i.id === selected.id ? res.inquiry : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSending(false);
    }
  };

  const handleReopen = async () => {
    if (!selected || busyAction) return;
    setError('');
    setBusyAction(true);
    try {
      const res = await api.reopenCustomerSupportInquiry(selected.id);
      onInquiriesChange(inquiries.map((i) => (i.id === selected.id ? res.inquiry : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reopen conversation.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleFeedback = async (rating: 'helpful' | 'needs_help') => {
    if (!selected || busyAction) return;
    setError('');
    setBusyAction(true);
    try {
      const res = await api.feedbackCustomerSupportInquiry(selected.id, rating);
      onInquiriesChange(inquiries.map((i) => (i.id === selected.id ? res.inquiry : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save feedback.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="bg-white border border-neutral-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-neutral-950">Support Messages</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Chat live with OVAII Customer Care. You’ll only receive an email confirmation once a ticket is marked resolved.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError('');
            setComposing(true);
          }}
          className="h-9 px-3.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Message
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Conversations List */}
        <div className="lg:col-span-4 bg-white border border-neutral-200 divide-y divide-neutral-100 max-h-[580px] overflow-y-auto">
          {inquiries.length === 0 ? (
            <div className="p-8 text-center">
              <MessageSquare className="w-7 h-7 text-neutral-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-neutral-900">No conversations yet</p>
              <p className="text-[11px] text-neutral-500 mt-1">
                Start a message to ask about sizing, orders, or returns.
              </p>
            </div>
          ) : (
            inquiries.map((inq) => {
              const active = !composing && selected?.id === inq.id;
              return (
                <button
                  key={inq.id}
                  type="button"
                  onClick={() => {
                    setError('');
                    setComposing(false);
                    setSelectedId(inq.id);
                  }}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-neutral-100' : 'hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {inq.unreadForCustomer && (
                        <span className="w-2 h-2 rounded-full bg-[#018849] shrink-0" />
                      )}
                      <p className="text-xs font-extrabold text-neutral-950 truncate">
                        {inq.subject}
                      </p>
                    </div>
                    <span
                      className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 border shrink-0 ${badgeClass(
                        inq.status
                      )}`}
                    >
                      {inq.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1.5 text-[10px] text-neutral-500">
                    <span className="truncate">
                      {inq.assignedToName ? `Agent: ${inq.assignedToName}` : 'Support Queue'}
                    </span>
                    <span className="shrink-0">{inq.updatedAt || inq.createdAt}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Active Conversation or New Composer */}
        <div className="lg:col-span-8 bg-white border border-neutral-200 flex flex-col min-h-[420px]">
          {composing || !selected ? (
            <form onSubmit={handleStartConversation} className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-neutral-950">Start New Conversation</h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Sending as {customerName} ({customerEmail})
                  </p>
                </div>
                {inquiries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setComposing(false);
                      setSelectedId(inquiries[0]?.id ?? null);
                    }}
                    className="text-xs font-bold underline underline-offset-4 text-neutral-600 hover:text-neutral-950 cursor-pointer"
                  >
                    Back to threads
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    Topic *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Order update, size advice, return..."
                    className="w-full border border-neutral-300 px-3 py-2 text-xs focus:border-neutral-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    Related Order (Optional)
                  </label>
                  {orders.length > 0 ? (
                    <select
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      className="w-full border border-neutral-300 px-3 py-2 text-xs bg-white focus:border-neutral-950 focus:outline-none"
                    >
                      <option value="">General question</option>
                      {orders.map((o) => (
                        <option key={o.orderNumber} value={o.orderNumber}>
                          Order #{o.orderNumber} ({o.placedAt})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      placeholder="e.g. OV-1042"
                      className="w-full border border-neutral-300 px-3 py-2 text-xs focus:border-neutral-950 focus:outline-none"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  Message *
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell our Customer Care team how we can help..."
                  className="w-full border border-neutral-300 p-3 text-xs focus:border-neutral-950 focus:outline-none"
                />
              </div>

              {error && <p className="text-xs font-medium text-rose-700">{error}</p>}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-2 bg-neutral-950 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs font-extrabold uppercase tracking-[0.08em] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? 'Sending...' : 'Send Message'}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-extrabold text-neutral-950">{selected.subject}</h3>
                    <span className="text-[10px] font-mono text-neutral-400 uppercase">
                      Ref #{selected.id.slice(-8)}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {selected.assignedToName
                      ? `Handling: ${selected.assignedToName}`
                      : 'Queued for Support Team'}
                    {selected.orderNumber ? ` · Order #${selected.orderNumber}` : ''}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-extrabold uppercase px-2.5 py-1 border ${badgeClass(
                    selected.status
                  )}`}
                >
                  {selected.status}
                </span>
              </div>

              <div className="p-4 space-y-3 flex-1 max-h-[380px] overflow-y-auto bg-neutral-50">
                {selected.replies
                  .filter((rep) => !rep.isInternal)
                  .map((rep) => {
                    const isMe = rep.sender === 'customer';
                    return (
                      <div
                        key={rep.id}
                        className={`p-3 border max-w-[85%] ${
                          isMe
                            ? 'ml-auto bg-neutral-950 text-white border-neutral-950'
                            : 'bg-white text-neutral-950 border-neutral-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 text-[10px] opacity-75 mb-1">
                          <span className="font-bold uppercase tracking-wider">
                            {isMe ? 'You' : rep.authorName}
                          </span>
                          <span>{rep.sentAt}</span>
                        </div>
                        <p className="text-xs whitespace-pre-wrap leading-relaxed">{rep.message}</p>
                      </div>
                    );
                  })}
                <div ref={threadEndRef} />
              </div>

              {error && <p className="px-4 pt-2 text-xs font-medium text-rose-700">{error}</p>}

              {isResolved(selected.status) ? (
                <div className="p-4 border-t border-neutral-200 bg-white space-y-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#018849] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-extrabold text-neutral-950">
                        Conversation marked as resolved
                        {selected.resolvedBy ? ` by ${selected.resolvedBy}` : ''}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        A resolution confirmation email was sent to {selected.email}. Need more assistance? You can reopen this thread anytime.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-neutral-600">
                        Did this resolve your issue?
                      </span>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleFeedback('helpful')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 border text-[11px] font-bold cursor-pointer ${
                          selected.satisfaction === 'helpful'
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'border-neutral-300 text-neutral-700 hover:border-neutral-950'
                        }`}
                      >
                        <ThumbsUp className="w-3 h-3" /> Helpful
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleFeedback('needs_help')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 border text-[11px] font-bold cursor-pointer ${
                          selected.satisfaction === 'needs_help'
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'border-neutral-300 text-neutral-700 hover:border-neutral-950'
                        }`}
                      >
                        <ThumbsDown className="w-3 h-3" /> Still need help
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleReopen()}
                      className="inline-flex items-center gap-1.5 border border-neutral-950 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-[0.06em] hover:bg-neutral-950 hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reopen Conversation
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleReply}
                  className="p-4 border-t border-neutral-200 bg-white space-y-2.5"
                >
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleReply();
                      }
                    }}
                    placeholder="Write a reply to Customer Care..."
                    className="w-full border border-neutral-300 p-2.5 text-xs focus:border-neutral-950 focus:outline-none"
                    required
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-neutral-500">
                      Press Enter to send · Replies sync instantly with our support team.
                    </span>
                    <button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      className="inline-flex items-center gap-2 bg-neutral-950 hover:bg-neutral-800 text-white px-4 py-2 text-xs font-extrabold uppercase tracking-[0.08em] disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sending ? 'Sending...' : 'Send Reply'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};
