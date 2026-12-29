import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, Mail, X } from 'lucide-react';
import type { CmsLinkType, ExitPopupConfig, NewsletterSubscriber, RoutePath } from '../types';
import { api } from '../utils/api';
import { OvaiiSpinner } from './OvaiiSpinner';

const DISMISS_STORAGE_KEY = 'ovaii_exit_popup_dismissed_at';
const SUBSCRIBED_STORAGE_KEY = 'ovaii_newsletter_subscribed_v1';

interface ExitIntentPopupProps {
  config: ExitPopupConfig;
  route: RoutePath;
  onNavigate: (route: RoutePath) => void;
  onOpenCmsLink?: (linkType: CmsLinkType, target: string) => void;
  onSubscribed?: (email: string, subscriber?: NewsletterSubscriber) => void;
}

export function ExitIntentPopup({
  config,
  route,
  onNavigate,
  onOpenCmsLink,
  onSubscribed,
}: ExitIntentPopupProps) {
  const [open, setOpen] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscribedState, setSubscribedState] = useState<'idle' | 'done' | 'already'>('idle');
  const [copiedCode, setCopiedCode] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);

  const mountedAtRef = useRef<number>(Date.now());
  const triggeredInSessionRef = useRef<boolean>(false);
  const maxScrollYRef = useRef<number>(0);
  const lastMouseYRef = useRef<number | null>(null);

  useEffect(() => {
    setImageBroken(false);
  }, [config.imageUrl, open]);

  const canAutoTrigger = useCallback((): boolean => {
    if (!config.enabled) return false;
    if (triggeredInSessionRef.current) return false;
    if (route === 'admin' || route === 'docs' || route === 'checkout') return false;
    const minReadyAt = mountedAtRef.current + Math.max(0, config.delaySeconds) * 1000;
    if (Date.now() < minReadyAt) return false;

    try {
      if (config.hideForSubscribed && localStorage.getItem(SUBSCRIBED_STORAGE_KEY) === '1') {
        return false;
      }
      const lastDismissed = Number(localStorage.getItem(DISMISS_STORAGE_KEY) || '0');
      const cooldownMs = Math.max(0, config.frequencyHours) * 60 * 60 * 1000;
      if (lastDismissed > 0 && cooldownMs > 0 && Date.now() - lastDismissed < cooldownMs) {
        return false;
      }
    } catch {}
    return true;
  }, [config.enabled, config.delaySeconds, config.hideForSubscribed, config.frequencyHours, route]);

  const triggerPopup = useCallback(() => {
    if (!canAutoTrigger()) return;
    triggeredInSessionRef.current = true;
    setIsPreview(false);
    setSubscribedState('idle');
    setError(null);
    setOpen(true);
  }, [canAutoTrigger]);

  // Listen for Admin live preview & cooldown reset events
  useEffect(() => {
    const onPreview = () => {
      setIsPreview(true);
      setSubscribedState('idle');
      setError(null);
      setOpen(true);
    };
    const onResetSession = () => {
      triggeredInSessionRef.current = false;
      mountedAtRef.current = Date.now() - Math.max(0, config.delaySeconds) * 1000;
      maxScrollYRef.current = 0;
      try {
        localStorage.removeItem(DISMISS_STORAGE_KEY);
        localStorage.removeItem(SUBSCRIBED_STORAGE_KEY);
      } catch {}
    };
    window.addEventListener('ovaii:preview-exit-popup', onPreview);
    window.addEventListener('ovaii:reset-exit-popup-session', onResetSession);
    return () => {
      window.removeEventListener('ovaii:preview-exit-popup', onPreview);
      window.removeEventListener('ovaii:reset-exit-popup-session', onResetSession);
    };
  }, [config.delaySeconds]);

  // Desktop exit-intent detection (top-edge mouseleave, mouseout, & rapid upward move toward tabs/address bar)
  useEffect(() => {
    if (!config.enabled) return;

    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 48 && !e.relatedTarget) {
        triggerPopup();
      }
    };

    const handleMouseOut = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const isRootBoundary =
        target === document.documentElement || target === document.body || !e.relatedTarget;
      if (!e.relatedTarget && isRootBoundary && e.clientY <= 48) {
        triggerPopup();
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      const prevY = lastMouseYRef.current;
      lastMouseYRef.current = e.clientY;
      if (prevY !== null && prevY > 36 && e.clientY <= 6 && prevY - e.clientY >= 8) {
        triggerPopup();
      }
    };

    document.addEventListener('mouseleave', handleMouseLeave);
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('mouseout', handleMouseOut);
    document.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('mouseout', handleMouseOut);
      document.removeEventListener('mousemove', handleMouseMove);
    };
  }, [config.enabled, triggerPopup]);

  // Mobile & tab-switch exit intent: scrolling back up toward top bar after browsing, or returning after hiding tab
  useEffect(() => {
    if (!config.enabled || !config.enableMobileTrigger) return;
    let hiddenAt = 0;

    const handleScroll = () => {
      const y = window.scrollY || 0;
      if (y > maxScrollYRef.current) {
        maxScrollYRef.current = y;
      } else if (maxScrollYRef.current >= 320 && maxScrollYRef.current - y >= 180 && y <= 220) {
        triggerPopup();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (document.visibilityState === 'visible' && hiddenAt > 0) {
        const awayMs = Date.now() - hiddenAt;
        if (awayMs >= 8000) {
          triggerPopup();
        }
        hiddenAt = 0;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [config.enabled, config.enableMobileTrigger, triggerPopup]);

  const closePopup = useCallback(
    (persistCooldown = true) => {
      setOpen(false);
      if (persistCooldown && !isPreview) {
        try {
          localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
        } catch {}
      }
    },
    [isPreview]
  );

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopup(true);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, closePopup]);

  const handleCopyCode = async () => {
    const code = config.promoCode.trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleSubmitEmail = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.subscribeNewsletter({ email: cleaned, source: 'exit_popup' });
      try {
        localStorage.setItem(SUBSCRIBED_STORAGE_KEY, '1');
        localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
      } catch {}
      setSubscribedState(res.alreadySubscribed ? 'already' : 'done');
      setEmail('');
      onSubscribed?.(cleaned, res.subscriber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your email right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCtaNavigate = () => {
    closePopup(true);
    if (onOpenCmsLink) {
      onOpenCmsLink(config.ctaLinkType, config.ctaTarget);
      return;
    }
    if (config.ctaLinkType === 'blog') {
      onNavigate('blog');
    } else if (config.ctaLinkType === 'url' && /^https?:\/\//i.test(config.ctaTarget)) {
      window.open(config.ctaTarget, '_blank', 'noopener,noreferrer');
    } else if (config.ctaLinkType === 'route') {
      onNavigate((config.ctaTarget as RoutePath) || 'sale');
    }
  };

  if (!open) return null;

  const hasImage = Boolean(config.imageUrl?.trim()) && !imageBroken;
  const accent = config.accentColor?.trim() || '#018849';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={config.headline || 'Special offer'}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={() => closePopup(true)}
    >
      <div
        className={`relative w-full bg-white text-neutral-950 shadow-2xl border border-neutral-200 overflow-hidden ${
          hasImage ? 'max-w-[740px] grid grid-cols-1 md:grid-cols-12' : 'max-w-[460px]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => closePopup(true)}
          aria-label="Close popup"
          className="absolute top-3 right-3 z-10 w-9 h-9 bg-white/95 hover:bg-neutral-950 hover:text-white text-neutral-800 border border-neutral-200 flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {isPreview && (
          <div className="absolute top-3 left-3 z-10 px-2 py-0.5 bg-neutral-950 text-white text-[10px] font-extrabold uppercase tracking-[0.08em]">
            Admin Preview
          </div>
        )}

        {hasImage && (
          <div className="hidden md:block md:col-span-5 bg-neutral-100 relative min-h-[380px]">
            <img
              src={config.imageUrl}
              alt=""
              onError={() => setImageBroken(true)}
              className="w-full h-full object-cover object-top"
            />
          </div>
        )}

        <div className={`${hasImage ? 'md:col-span-7' : ''} p-6 sm:p-8 flex flex-col justify-center space-y-5`}>
          <div className="space-y-2 pr-6">
            {config.eyebrow && (
              <p
                className="text-[11px] font-extrabold uppercase tracking-[0.14em]"
                style={{ color: accent }}
              >
                {config.eyebrow}
              </p>
            )}
            <h2 className="text-2xl sm:text-[26px] font-extrabold tracking-[-0.03em] leading-[1.12] text-neutral-950">
              {config.headline}
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
              {config.bodyText}
            </p>
          </div>

          {config.promoCode?.trim() && (
            <div className="border border-dashed border-neutral-400 bg-neutral-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  Offer Code
                </p>
                <p className="font-mono text-base font-extrabold tracking-[0.1em] text-neutral-950">
                  {config.promoCode.trim()}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="h-8 px-3 bg-white border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#018849]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          )}

          {subscribedState !== 'idle' ? (
            <div className="border border-[#018849]/40 bg-[#f0faf4] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[#0c5d37]">
                <Check className="w-4 h-4 shrink-0" />
                <p className="text-xs font-extrabold uppercase tracking-[0.05em]">
                  {subscribedState === 'already' ? 'You’re already on the list' : 'Welcome to OVAII'}
                </p>
              </div>
              <p className="text-xs text-neutral-700 leading-relaxed">
                {config.promoCode?.trim()
                  ? `Use code ${config.promoCode.trim()} at checkout to claim your offer.`
                  : 'You’ll be first to know about new drops, sales, and exclusive bonuses.'}
              </p>
              <button
                type="button"
                onClick={() => closePopup(true)}
                className="w-full h-10 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.08em]"
              >
                Continue shopping
              </button>
            </div>
          ) : config.showEmailInput ? (
            <form onSubmit={handleSubmitEmail} className="space-y-2.5" noValidate>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={config.emailPlaceholder || 'Enter your email address'}
                  className="w-full h-11 pl-10 pr-3.5 border border-neutral-300 bg-white text-neutral-950 placeholder:text-neutral-400 text-sm focus:border-neutral-950 focus:outline-none"
                />
              </div>
              {error && <p className="text-[11px] font-semibold text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 text-white text-xs font-extrabold uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-70"
                style={{ backgroundColor: accent }}
              >
                {submitting && <OvaiiSpinner size="xs" tone="light" />}
                <span>{submitting ? 'Saving…' : config.ctaLabel || 'Join Now'}</span>
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={handleCtaNavigate}
              className="w-full h-11 text-white text-xs font-extrabold uppercase tracking-[0.08em] transition-opacity hover:opacity-90"
              style={{ backgroundColor: accent }}
            >
              {config.ctaLabel || 'Shop Now'}
            </button>
          )}

          {subscribedState === 'idle' && config.dismissLabel && (
            <button
              type="button"
              onClick={() => closePopup(true)}
              className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-950 underline underline-offset-4 text-center"
            >
              {config.dismissLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
