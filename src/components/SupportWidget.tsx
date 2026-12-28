import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { SupportInquiry, SupportInquiryStatus } from '../types';
import { api, getSupportGuestTokens } from '../utils/api';

const DOCK_Y_STORAGE_KEY = 'ovaii_support_dock_y';
const HANDLE_PEEK_PX = 12;
const PULL_OPEN_THRESHOLD_PX = 36;

interface SupportWidgetProps {
  label?: string;
  defaultName?: string;
  defaultEmail?: string;
  hidden?: boolean;
  bottomOffsetClassName?: string;
  isSignedIn?: boolean;
  customerSupportInquiries?: SupportInquiry[];
  onSupportUpdated?: (next: SupportInquiry[]) => void;
  onOpenAccountMessages?: () => void;
}

type WidgetView = 'threads' | 'chat' | 'new';

function isResolvedStatus(status: SupportInquiryStatus): boolean {
  return status === 'Resolved' || status === 'Closed';
}

function statusPillClass(status: SupportInquiryStatus): string {
  if (isResolvedStatus(status)) {
    return 'bg-neutral-950 text-white border-neutral-950';
  }
  if (status === 'Waiting on Customer' || status === 'Replied') {
    return 'bg-[#018849] text-white border-[#018849]';
  }
  if (status === 'In Progress') {
    return 'bg-neutral-200 text-neutral-950 border-neutral-300';
  }
  return 'bg-white text-neutral-950 border-neutral-950';
}

export const SupportWidget: React.FC<SupportWidgetProps> = ({
  label = 'Need help?',
  defaultName = '',
  defaultEmail = '',
  hidden = false,
  isSignedIn = false,
  customerSupportInquiries,
  onSupportUpdated,
  onOpenAccountMessages,
}) => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<WidgetView>('new');
  const [threads, setThreads] = useState<SupportInquiry[]>(customerSupportInquiries ?? []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loadingThreads, setLoadingThreads] = useState(false);

  // New inquiry form
  const [customerName, setCustomerName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [orderNumber, setOrderNumber] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Live chat reply state
  const [replyText, setReplyText] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Side dock position & drag state
  const [dockY, setDockY] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(DOCK_Y_STORAGE_KEY);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  });
  const [isDragging, setIsDragging] = useState(false);
  const [pullPx, setPullPx] = useState(0);
  const [dockWidth, setDockWidth] = useState(148);
  const dockBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startDockY: number;
    startPullPx: number;
    maxWidth: number;
    moved: boolean;
    pullPx: number;
    dockY: number;
  } | null>(null);

  // Keep synced with App-level customerSupportInquiries
  useEffect(() => {
    if (Array.isArray(customerSupportInquiries)) {
      setThreads(customerSupportInquiries);
    }
  }, [customerSupportInquiries]);

  const syncThreads = useCallback(
    (next: SupportInquiry[]) => {
      setThreads(next);
      onSupportUpdated?.(next);
    },
    [onSupportUpdated]
  );

  const upsertThread = useCallback(
    (updated: SupportInquiry) => {
      setThreads((prev) => {
        const exists = prev.some((t) => t.id === updated.id);
        const next = exists
          ? prev.map((t) => (t.id === updated.id ? updated : t))
          : [updated, ...prev];
        onSupportUpdated?.(next);
        return next;
      });
    },
    [onSupportUpdated]
  );

  const refreshThreads = useCallback(
    async (markActiveRead = false): Promise<SupportInquiry[]> => {
      const hasGuestTokens = Object.keys(getSupportGuestTokens()).length > 0;
      if (!isSignedIn && !hasGuestTokens) {
        return threads;
      }
      try {
        const res = await api.getCustomerSupportInquiries();
        const list = res.supportInquiries ?? [];
        if (markActiveRead && activeId) {
          const target = list.find((i) => i.id === activeId);
          if (target?.unreadForCustomer) {
            const readRes = await api
              .getCustomerSupportInquiry(activeId, { markRead: true })
              .catch(() => null);
            if (readRes?.inquiry) {
              const patched = list.map((i) => (i.id === activeId ? readRes.inquiry : i));
              syncThreads(patched);
              return patched;
            }
          }
        }
        syncThreads(list);
        return list;
      } catch {
        return threads;
      }
    },
    [activeId, isSignedIn, syncThreads, threads]
  );

  // Initial lightweight sync when signed in or guest has saved conversation tokens
  useEffect(() => {
    if (hidden) return;
    const hasGuestTokens = Object.keys(getSupportGuestTokens()).length > 0;
    if (!isSignedIn && !hasGuestTokens) return;
    void refreshThreads(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden, isSignedIn]);

  // Live poll every 6s while widget is open
  useEffect(() => {
    if (!open || hidden) return;
    const id = window.setInterval(() => {
      void refreshThreads(view === 'chat');
    }, 6000);
    return () => window.clearInterval(id);
  }, [open, hidden, view, refreshThreads]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) ?? null,
    [threads, activeId]
  );

  // Mark active thread as read when opened in chat view
  useEffect(() => {
    if (!open || view !== 'chat' || !activeThread || !activeThread.unreadForCustomer) return;
    void api
      .getCustomerSupportInquiry(activeThread.id, { markRead: true })
      .then((res) => {
        if (res.inquiry) upsertThread(res.inquiry);
      })
      .catch(() => {});
  }, [open, view, activeThread, upsertThread]);

  // Auto-scroll chat thread to bottom on new messages
  useEffect(() => {
    if (open && view === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, view, activeThread?.replies.length]);

  const unreadCount = useMemo(
    () => threads.filter((t) => t.unreadForCustomer).length,
    [threads]
  );

  const openChatPanel = () => {
    if (!customerName && defaultName) setCustomerName(defaultName);
    if (!email && defaultEmail) setEmail(defaultEmail);
    setPullPx(0);
    setIsDragging(false);
    setError('');
    setOpen(true);
    setLoadingThreads(true);
    void refreshThreads(false)
      .then((list) => {
        if (list.length === 0) {
          setView('new');
          setActiveId(null);
        } else {
          const unread = list.find((t) => t.unreadForCustomer);
          const openTicket = list.find((t) => !isResolvedStatus(t.status));
          const target = unread ?? openTicket ?? list[0];
          setActiveId(target.id);
          setView('chat');
        }
      })
      .finally(() => setLoadingThreads(false));
  };

  useEffect(() => {
    const clampY = () => {
      if (dockY === null) return;
      const min = 72;
      const max = Math.max(min, window.innerHeight - 72);
      if (dockY < min || dockY > max) {
        setDockY(Math.min(max, Math.max(min, dockY)));
      }
    };
    window.addEventListener('resize', clampY);
    return () => window.removeEventListener('resize', clampY);
  }, [dockY]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (hidden) return null;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.submitSupportInquiry({
        customerName: customerName.trim(),
        email: email.trim(),
        orderNumber: orderNumber.trim() || undefined,
        subject: subject.trim(),
        message: message.trim(),
      });
      setOrderNumber('');
      setSubject('');
      setMessage('');
      if (res.inquiry) {
        upsertThread(res.inquiry);
        setActiveId(res.inquiry.id);
        setView('chat');
      } else {
        const list = await refreshThreads(false);
        if (list[0]) {
          setActiveId(list[0].id);
          setView('chat');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeThread || !replyText.trim() || replySending) return;
    setError('');
    setReplySending(true);
    try {
      const res = await api.replyCustomerSupportInquiry(activeThread.id, replyText.trim());
      setReplyText('');
      upsertThread(res.inquiry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setReplySending(false);
    }
  };

  const handleReopen = async () => {
    if (!activeThread || actionBusy) return;
    setError('');
    setActionBusy(true);
    try {
      const res = await api.reopenCustomerSupportInquiry(activeThread.id);
      upsertThread(res.inquiry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reopen conversation.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleFeedback = async (rating: 'helpful' | 'needs_help') => {
    if (!activeThread || actionBusy) return;
    setError('');
    setActionBusy(true);
    try {
      const res = await api.feedbackCustomerSupportInquiry(activeThread.id, rating);
      upsertThread(res.inquiry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setActionBusy(false);
    }
  };

  const restHidePx = Math.max(0, dockWidth - HANDLE_PEEK_PX);
  const dragTranslateX = Math.max(0, restHidePx - pullPx);

  return (
    <>
      {!open && (
        <div
          className="fixed right-0 z-[95] overflow-hidden select-none"
          style={{
            top: dockY !== null ? `${dockY}px` : '58%',
            transform: 'translateY(-50%)',
          }}
        >
          <button
            ref={dockBtnRef}
            type="button"
            aria-label={unreadCount > 0 ? `${label} (${unreadCount} new reply)` : label}
            title="Slide left or click for support, drag up/down to move"
            onPointerDown={(e) => {
              if (e.button !== 0 && e.pointerType === 'mouse') return;
              const btn = dockBtnRef.current;
              const measuredWidth = btn ? btn.offsetWidth : dockWidth;
              setDockWidth(measuredWidth);
              const rect = btn?.getBoundingClientRect();
              const currentCenterY =
                dockY ?? (rect ? rect.top + rect.height / 2 : window.innerHeight * 0.58);
              const initialPull = rect
                ? Math.min(
                    Math.max(0, measuredWidth - HANDLE_PEEK_PX),
                    Math.max(0, window.innerWidth - rect.left - HANDLE_PEEK_PX)
                  )
                : 0;
              dragRef.current = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                startDockY: currentCenterY,
                startPullPx: initialPull,
                maxWidth: measuredWidth,
                moved: false,
                pullPx: initialPull,
                dockY: currentCenterY,
              };
              setPullPx(initialPull);
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {}
            }}
            onPointerMove={(e) => {
              const d = dragRef.current;
              if (!d || d.pointerId !== e.pointerId) return;
              const dx = d.startX - e.clientX;
              const dy = e.clientY - d.startY;
              if (!d.moved && Math.hypot(dx, dy) > 6) {
                d.moved = true;
                setIsDragging(true);
              }
              if (!d.moved) return;

              const nextPull = Math.min(
                d.maxWidth - HANDLE_PEEK_PX,
                Math.max(0, d.startPullPx + dx)
              );
              d.pullPx = nextPull;
              setPullPx(nextPull);

              const min = 72;
              const max = Math.max(min, window.innerHeight - 72);
              const nextY = Math.min(max, Math.max(min, d.startDockY + dy));
              d.dockY = nextY;
              setDockY(nextY);
            }}
            onPointerUp={(e) => {
              const d = dragRef.current;
              if (!d || d.pointerId !== e.pointerId) return;
              dragRef.current = null;
              try {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              } catch {}

              const slidOpen =
                d.pullPx - d.startPullPx >= PULL_OPEN_THRESHOLD_PX ||
                d.pullPx >= d.maxWidth - HANDLE_PEEK_PX - 16;
              const shouldOpen = !d.moved || (d.startX - e.clientX >= 18 && slidOpen);
              if (d.moved && d.dockY) {
                try {
                  localStorage.setItem(DOCK_Y_STORAGE_KEY, String(Math.round(d.dockY)));
                } catch {}
              }
              setIsDragging(false);
              setPullPx(0);
              if (shouldOpen) {
                openChatPanel();
              }
            }}
            onPointerCancel={() => {
              dragRef.current = null;
              setIsDragging(false);
              setPullPx(0);
            }}
            onClick={(e) => {
              if (e.detail === 0) {
                openChatPanel();
              }
            }}
            style={
              isDragging
                ? { transform: `translateX(${dragTranslateX}px)`, transition: 'none' }
                : undefined
            }
            className={`group flex items-center gap-2 bg-neutral-950/85 hover:bg-neutral-950 focus-visible:bg-neutral-950 backdrop-blur-sm text-white py-2.5 pl-1.5 pr-3.5 rounded-l-md border border-r-0 border-white/20 shadow-lg cursor-grab active:cursor-grabbing touch-none ${
              isDragging
                ? ''
                : 'translate-x-[calc(100%-12px)] hover:translate-x-0 focus-visible:translate-x-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
            }`}
          >
            <span
              className={`w-[3px] h-5 rounded-full shrink-0 transition-colors ${
                unreadCount > 0
                  ? 'bg-[#018849]'
                  : 'bg-white/75 group-hover:bg-[#018849]'
              }`}
              aria-hidden="true"
            />
            <span className="relative shrink-0">
              <MessageSquare className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#018849] ring-2 ring-neutral-950" />
              )}
            </span>
            <span className="whitespace-nowrap text-[11px] font-extrabold uppercase tracking-[0.09em]">
              {unreadCount > 0 ? `New Reply (${unreadCount})` : label}
            </span>
          </button>
        </div>
      )}

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[104] bg-black/25 anim-backdrop"
          />
          <div
            className="fixed bottom-3 left-3 right-3 sm:left-auto sm:bottom-4 sm:right-4 z-[105] ml-auto w-auto max-w-[300px] sm:w-[308px] sm:max-w-[308px] bg-white border border-neutral-950 shadow-2xl flex flex-col max-h-[76dvh] anim-drawer-right"
            role="dialog"
            aria-modal="true"
            aria-label="Customer support"
          >
            {/* Header */}
            <div className="bg-neutral-950 text-white px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {(view === 'chat' || (view === 'new' && threads.length > 0)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setView('threads');
                    }}
                    aria-label="All conversations"
                    className="p-1 -ml-1 text-neutral-300 hover:text-white cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] truncate">
                    {view === 'chat' && activeThread
                      ? activeThread.subject
                      : view === 'threads'
                        ? `Your Chats (${threads.length})`
                        : 'Customer Care'}
                  </p>
                  <p className="text-[10px] text-neutral-300 truncate">
                    {view === 'chat' && activeThread
                      ? activeThread.assignedToName
                        ? `Handling: ${activeThread.assignedToName}`
                        : `Ref #${activeThread.id.slice(-6).toUpperCase()}`
                      : 'Ask about sizing, shipping, or an order.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {view !== 'new' && (
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setView('new');
                    }}
                    title="Start new conversation"
                    aria-label="Start new conversation"
                    className="p-1 text-neutral-300 hover:text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close support widget"
                  className="p-1 text-neutral-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            {loadingThreads && threads.length === 0 ? (
              <div className="p-6 text-center text-[11px] text-neutral-500">
                Loading conversations...
              </div>
            ) : view === 'threads' ? (
              <div className="flex-1 overflow-y-auto divide-y divide-neutral-100">
                <div className="p-2.5 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setView('new');
                    }}
                    className="inline-flex items-center gap-1 bg-neutral-950 text-white px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.08em] hover:bg-neutral-800 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> New chat
                  </button>
                  {isSignedIn && onOpenAccountMessages && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onOpenAccountMessages();
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-neutral-700 hover:text-neutral-950 underline underline-offset-2 cursor-pointer"
                    >
                      View in Account <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {threads.map((t) => {
                  const lastMsg = t.replies.filter((r) => !r.isInternal).slice(-1)[0];
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setError('');
                        setActiveId(t.id);
                        setView('chat');
                      }}
                      className="w-full text-left p-3 hover:bg-neutral-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {t.unreadForCustomer && (
                            <span className="w-2 h-2 rounded-full bg-[#018849] shrink-0" />
                          )}
                          <span className="text-xs font-extrabold text-neutral-950 truncate">
                            {t.subject}
                          </span>
                        </div>
                        <span
                          className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 border shrink-0 ${statusPillClass(
                            t.status
                          )}`}
                        >
                          {t.status}
                        </span>
                      </div>
                      {lastMsg && (
                        <p className="text-[11px] text-neutral-600 truncate mt-1">
                          {lastMsg.sender === 'admin' ? `${lastMsg.authorName}: ` : 'You: '}
                          {lastMsg.message}
                        </p>
                      )}
                      <div className="flex items-center justify-between text-[10px] text-neutral-400 mt-1">
                        <span>{t.assignedToName ? `Agent: ${t.assignedToName}` : 'Support Queue'}</span>
                        <span>{t.updatedAt || t.createdAt}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : view === 'chat' && activeThread ? (
              <div className="flex flex-col flex-1 min-h-0">
                {/* Status + link strip */}
                <div className="px-3 py-2 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between gap-2 shrink-0">
                  <span
                    className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 border ${statusPillClass(
                      activeThread.status
                    )}`}
                  >
                    {activeThread.status}
                  </span>
                  <div className="flex items-center gap-2 text-[10px] text-neutral-500">
                    {activeThread.orderNumber && <span>#{activeThread.orderNumber}</span>}
                    {isSignedIn && onOpenAccountMessages && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenAccountMessages();
                        }}
                        className="font-bold text-neutral-800 hover:text-neutral-950 underline underline-offset-2 cursor-pointer"
                      >
                        Full view
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Messages */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-neutral-50/70 min-h-[180px] max-h-[300px]">
                  {activeThread.replies
                    .filter((rep) => !rep.isInternal)
                    .map((rep) => {
                      const isMe = rep.sender === 'customer';
                      return (
                        <div
                          key={rep.id}
                          className={`p-2.5 border max-w-[88%] ${
                            isMe
                              ? 'ml-auto bg-neutral-950 text-white border-neutral-950'
                              : 'bg-white text-neutral-950 border-neutral-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[9px] opacity-75 mb-1">
                            <span className="font-bold uppercase tracking-wider">
                              {isMe ? 'You' : rep.authorName}
                            </span>
                            <span>{rep.sentAt}</span>
                          </div>
                          <p className="text-[11px] whitespace-pre-wrap leading-relaxed">
                            {rep.message}
                          </p>
                        </div>
                      );
                    })}
                  <div ref={messagesEndRef} />
                </div>

                {error && (
                  <p className="px-3 pt-2 text-[11px] font-medium text-rose-700 bg-white">
                    {error}
                  </p>
                )}

                {/* Resolved Banner OR Reply Input */}
                {isResolvedStatus(activeThread.status) ? (
                  <div className="p-3 bg-white border-t border-neutral-200 space-y-2 shrink-0">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#018849] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-extrabold text-neutral-950">
                          Marked as resolved
                        </p>
                        <p className="text-[10px] text-neutral-500">
                          A confirmation summary was sent to {activeThread.email}.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-neutral-500 mr-1">Helpful?</span>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleFeedback('helpful')}
                          aria-label="Yes, helpful"
                          className={`p-1.5 border text-[10px] cursor-pointer ${
                            activeThread.satisfaction === 'helpful'
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'border-neutral-300 text-neutral-700 hover:border-neutral-950'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleFeedback('needs_help')}
                          aria-label="No, still need help"
                          className={`p-1.5 border text-[10px] cursor-pointer ${
                            activeThread.satisfaction === 'needs_help'
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'border-neutral-300 text-neutral-700 hover:border-neutral-950'
                          }`}
                        >
                          <ThumbsDown className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleReopen()}
                        className="inline-flex items-center gap-1 border border-neutral-950 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em] hover:bg-neutral-950 hover:text-white cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" /> Reopen
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSendReply}
                    className="p-2.5 bg-white border-t border-neutral-200 flex items-end gap-1.5 shrink-0"
                  >
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendReply();
                        }
                      }}
                      placeholder="Write a reply..."
                      className="flex-1 border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-neutral-950 focus:outline-none resize-none"
                      required
                    />
                    <button
                      type="submit"
                      disabled={replySending || !replyText.trim()}
                      aria-label="Send reply"
                      className="h-[50px] px-3 bg-neutral-950 text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer flex items-center justify-center shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div className="p-3.5 overflow-y-auto">
                <form onSubmit={handleCreateSubmit} className="space-y-2">
                  <div className="grid grid-cols-1 min-[320px]:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                        Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Your name"
                        className="w-full border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-neutral-950 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                        Order # (optional)
                      </label>
                      <input
                        type="text"
                        value={orderNumber}
                        onChange={(e) => setOrderNumber(e.target.value)}
                        placeholder="e.g. OV-1042"
                        className="w-full border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-neutral-950 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-neutral-950 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                      Topic *
                    </label>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Size advice, order update..."
                      className="w-full border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-neutral-950 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                      Message *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can we help?"
                      className="w-full border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-neutral-950 focus:outline-none resize-none"
                    />
                  </div>

                  {error && <p className="text-[11px] font-medium text-rose-700">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full flex items-center justify-center gap-2 bg-neutral-950 text-white py-2 text-[11px] font-extrabold uppercase tracking-[0.12em] hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submitting ? 'Starting chat...' : 'Start conversation'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
};
