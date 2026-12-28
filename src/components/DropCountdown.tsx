import React, { useEffect, useState } from 'react';
import { Bell, Clock, Check } from 'lucide-react';
import { api } from '../utils/api';

interface DropCountdownProps {
  productId: string;
  dropDateIso: string;
  dropLabel?: string;
  isPreOrder?: boolean;
  compact?: boolean;
  showWaitlist?: boolean;
  defaultEmail?: string;
}

function getTimeParts(targetMs: number, nowMs: number) {
  const diff = Math.max(0, targetMs - nowMs);
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const seconds = Math.floor((diff % 60_000) / 1000);
  return { diff, days, hours, minutes, seconds };
}

export const DropCountdown: React.FC<DropCountdownProps> = ({
  productId,
  dropDateIso,
  dropLabel,
  isPreOrder = false,
  compact = false,
  showWaitlist = false,
  defaultEmail = '',
}) => {
  const targetMs = Date.parse(dropDateIso);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [email, setEmail] = useState(defaultEmail);
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!Number.isFinite(targetMs)) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [targetMs]);

  if (!Number.isFinite(targetMs)) return null;
  const { diff, days, hours, minutes, seconds } = getTimeParts(targetMs, nowMs);
  if (diff <= 0) return null;

  const pad = (n: number) => String(n).padStart(2, '0');
  const label = dropLabel || (isPreOrder ? 'Pre-order closes in' : 'Drops in');

  const handleWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setError('Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      await api.subscribeDropWaitlist({ productId, email: trimmed });
      setSubscribed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join waitlist.');
    } finally {
      setSubmitting(false);
    }
  };

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 bg-neutral-950/90 text-white px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] tabular-nums">
        <Clock className="w-3 h-3 shrink-0" />
        <span>
          {days > 0 ? `${days}d ` : ''}
          {pad(hours)}:{pad(minutes)}:{pad(seconds)}
        </span>
      </div>
    );
  }

  return (
    <div className="border border-neutral-950 bg-neutral-50 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-neutral-950">
          <Clock className="w-3.5 h-3.5" />
          <span>{label}</span>
        </div>
        {isPreOrder && (
          <span className="bg-neutral-950 text-white px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em]">
            Pre-Order
          </span>
        )}
      </div>

      <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
        {[
          { v: pad(days), l: 'Days' },
          { v: pad(hours), l: 'Hrs' },
          { v: pad(minutes), l: 'Min' },
          { v: pad(seconds), l: 'Sec' },
        ].map((unit) => (
          <div key={unit.l} className="bg-white border border-neutral-200 py-2">
            <div className="text-lg font-extrabold text-neutral-950 leading-none">{unit.v}</div>
            <div className="text-[9px] font-bold uppercase tracking-[0.1em] text-neutral-500 mt-1">
              {unit.l}
            </div>
          </div>
        ))}
      </div>

      {showWaitlist && (
        <div className="pt-1 border-t border-neutral-200">
          {subscribed ? (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0c5d37]">
              <Check className="w-4 h-4 shrink-0" />
              You&apos;re on the drop alert list. We&apos;ll email you when it goes live.
            </p>
          ) : (
            <form onSubmit={handleWaitlist} className="space-y-2">
              <p className="text-[11px] font-semibold text-neutral-600 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5" />
                Get notified the moment this drop goes live
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="flex-1 min-w-0 border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-neutral-950 focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-neutral-950 text-white px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.1em] hover:bg-neutral-800 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {submitting ? 'Saving...' : 'Notify Me'}
                </button>
              </div>
              {error && <p className="text-[11px] text-rose-700 font-medium">{error}</p>}
            </form>
          )}
        </div>
      )}
    </div>
  );
};
