import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, X, Send, CheckCircle2 } from 'lucide-react';
import { api } from '../utils/api';

const DOCK_Y_STORAGE_KEY = 'ovaii_support_dock_y';
const HANDLE_PEEK_PX = 12;
const PULL_OPEN_THRESHOLD_PX = 36;

interface SupportWidgetProps {
  label?: string;
  defaultName?: string;
  defaultEmail?: string;
  hidden?: boolean;
  bottomOffsetClassName?: string;
}

export const SupportWidget: React.FC<SupportWidgetProps> = ({
  label = 'Need help?',
  defaultName = '',
  defaultEmail = '',
  hidden = false,
}) => {
  const [open, setOpen] = useState(false);
  const [customerName, setCustomerName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [orderNumber, setOrderNumber] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [ticketId, setTicketId] = useState<string | null>(null);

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

  const openChatPanel = () => {
    if (!customerName && defaultName) setCustomerName(defaultName);
    if (!email && defaultEmail) setEmail(defaultEmail);
    setPullPx(0);
    setIsDragging(false);
    setOpen(true);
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

  const handleSubmit = async (e: React.FormEvent) => {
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
      setTicketId(res.inquiryId);
      setOrderNumber('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message. Please try again.');
    } finally {
      setSubmitting(false);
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
            aria-label={label}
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
              const dx = d.startX - e.clientX; // positive when sliding left out from edge
              const dy = e.clientY - d.startY;
              if (!d.moved && Math.hypot(dx, dy) > 6) {
                d.moved = true;
                setIsDragging(true);
              }
              if (!d.moved) return;

              const nextPull = Math.min(d.maxWidth - HANDLE_PEEK_PX, Math.max(0, d.startPullPx + dx));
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

              const slidOpen = d.pullPx - d.startPullPx >= PULL_OPEN_THRESHOLD_PX || d.pullPx >= d.maxWidth - HANDLE_PEEK_PX - 16;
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
              // Keyboard activation (Enter / Space) has detail === 0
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
              className="w-[3px] h-5 bg-white/75 group-hover:bg-[#018849] rounded-full shrink-0 transition-colors"
              aria-hidden="true"
            />
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap text-[11px] font-extrabold uppercase tracking-[0.09em]">
              {label}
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
            className="fixed bottom-3 left-3 right-3 sm:left-auto sm:bottom-4 sm:right-4 z-[105] ml-auto w-auto max-w-[300px] sm:w-[308px] sm:max-w-[308px] bg-white border border-neutral-950 shadow-2xl flex flex-col max-h-[72dvh] anim-drawer-right"
            role="dialog"
            aria-modal="true"
            aria-label="Customer support"
          >
            <div className="bg-neutral-950 text-white px-3.5 py-2.5 flex items-center justify-between shrink-0">
              <div className="min-w-0 pr-2">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em]">Customer Care</p>
                <p className="text-[10px] text-neutral-300 truncate">Ask about sizing, shipping, or an order.</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close support widget"
                className="p-1 text-neutral-300 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 overflow-y-auto">
              {ticketId ? (
                <div className="py-4 text-center space-y-2.5">
                  <CheckCircle2 className="w-8 h-8 text-[#0c5d37] mx-auto" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-950">Message received</h3>
                  <p className="text-[11px] text-neutral-600 leading-relaxed">
                    Our team will reply directly to your email address shortly.
                  </p>
                <p className="text-[10px] font-mono text-neutral-500 uppercase">
                  Ref: {ticketId.slice(-8)}
                </p>
                <button
                  type="button"
                  onClick={() => setTicketId(null)}
                  className="mt-1 border border-neutral-950 px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.1em] hover:bg-neutral-950 hover:text-white cursor-pointer"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-2">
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
                  {submitting ? 'Sending...' : 'Send message'}
                </button>
              </form>
            )}
          </div>
        </div>
        </>
      )}
    </>
  );
};
