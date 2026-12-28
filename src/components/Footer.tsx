import { useState, type FormEvent } from 'react';
import { Check, Mail } from 'lucide-react';
import { DEFAULT_FOOTER_CONFIG, DEFAULT_FOOTER_NEWSLETTER } from '../data/cmsSeeds';
import type { CmsLinkType, FooterConfig, NewsletterSubscriber, RoutePath, StoreSettings } from '../types';
import { api } from '../utils/api';
import { OvaiiSpinner } from './OvaiiSpinner';

interface FooterProps {
  footerConfig?: FooterConfig;
  settings?: StoreSettings;
  onNavigate: (route: RoutePath) => void;
  onOpenCmsLink?: (linkType: CmsLinkType, target: string) => void;
  onNewsletterSubscribed?: (email: string, subscriber?: NewsletterSubscriber) => void;
}

export function Footer({
  footerConfig = DEFAULT_FOOTER_CONFIG,
  settings,
  onNavigate,
  onOpenCmsLink,
  onNewsletterSubscribed,
}: FooterProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'subscribed' | 'already'>('idle');

  const newsletter = {
    ...DEFAULT_FOOTER_NEWSLETTER,
    ...(footerConfig.newsletter ?? {}),
  };

  const triggerLink = (linkType: CmsLinkType, target: string) => {
    if (onOpenCmsLink) {
      onOpenCmsLink(linkType, target);
      return;
    }
    if (linkType === 'blog') {
      onNavigate('blog');
    } else if (linkType === 'url' && /^https?:\/\//i.test(target)) {
      window.open(target, '_blank', 'noopener,noreferrer');
    } else if (linkType === 'route') {
      onNavigate((target as RoutePath) || 'home');
    }
  };

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.subscribeNewsletter({ email: cleaned, source: 'footer' });
      try {
        localStorage.setItem('ovaii_newsletter_subscribed_v1', '1');
      } catch {}
      setStatus(res.alreadySubscribed ? 'already' : 'subscribed');
      setEmail('');
      onNewsletterSubscribed?.(cleaned, res.subscriber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to subscribe right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const storeNameLower = (settings?.storeName || 'ovaii').toLowerCase();
  const currencyLabel =
    settings?.currency === 'GBP'
      ? 'United Kingdom (GBP £)'
      : settings?.currency === 'NGN'
        ? 'Nigeria (NGN ₦)'
        : 'United States (USD $)';

  return (
    <footer className="border-t border-neutral-200 bg-[#eeeeee] text-neutral-700 mt-20">
      {newsletter.enabled && (
        <div className="bg-[#111111] text-white border-b border-neutral-800">
          <div className="w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-lg space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#3fd18b]">
                {newsletter.eyebrow}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-[-0.03em] leading-tight text-white">
                {newsletter.heading}
              </h2>
              <p className="text-xs sm:text-[13px] text-neutral-300 leading-relaxed">
                {newsletter.subtext}
              </p>
            </div>

            <div className="w-full lg:w-auto lg:min-w-[420px] max-w-md">
              {status !== 'idle' ? (
                <div className="border border-[#018849]/70 bg-[#018849]/15 px-4 py-3.5 flex items-start gap-3">
                  <Check className="w-4 h-4 text-[#3fd18b] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-extrabold text-white">
                      {status === 'already' ? 'You’re already subscribed' : 'Subscribed!'}
                    </p>
                    <p className="text-[11px] text-neutral-200 mt-0.5">
                      {status === 'already'
                        ? 'Your email is already on the OVAII list for upcoming drops and offers.'
                        : newsletter.successMessage}
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubscribe} className="space-y-2" noValidate>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label htmlFor="ovaii-footer-newsletter-email" className="sr-only">
                      Email address for newsletter
                    </label>
                    <div className="relative flex-1">
                      <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="ovaii-footer-newsletter-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={newsletter.placeholder}
                        className="w-full h-11 pl-10 pr-3.5 bg-white text-neutral-950 placeholder:text-neutral-500 text-xs sm:text-sm focus:outline-2 focus:outline-[#018849]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-11 px-6 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-70 text-white text-xs font-extrabold uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
                    >
                      {submitting && <OvaiiSpinner size="xs" tone="light" />}
                      <span>{submitting ? 'Joining…' : newsletter.buttonLabel}</span>
                    </button>
                  </div>
                  {error ? (
                    <p className="text-[11px] font-semibold text-rose-400">{error}</p>
                  ) : (
                    newsletter.privacyNote && (
                      <p className="text-[11px] text-neutral-400">{newsletter.privacyNote}</p>
                    )
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="w-full px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-2 md:grid-cols-4 gap-10">
        {footerConfig.columns.map((col) => (
          <div key={col.id}>
            <h3 className="text-xs font-extrabold tracking-[0.06em] uppercase text-neutral-950 mb-4">
              {col.heading}
            </h3>
            <ul className="space-y-2 text-xs text-neutral-600">
              {col.links.map((link) => (
                <li key={link.id}>
                  {link.linkType === 'url' ? (
                    <a
                      href={
                        /^https?:\/\//i.test(link.target) || (link.target.startsWith('/') && !link.target.startsWith('//'))
                          ? link.target
                          : '#'
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`hover:underline underline-offset-4 transition-colors ${
                        link.highlight
                          ? 'text-[#018849] font-semibold'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      {link.label}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerLink(link.linkType, link.target)}
                      className={`text-left hover:underline underline-offset-4 transition-colors ${
                        link.highlight
                          ? 'text-[#018849] font-semibold'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      {link.label}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div>
          <p className="text-2xl font-extrabold tracking-[-0.07em] text-neutral-950 leading-none mb-3">
            {storeNameLower}
          </p>
          <p className="text-xs text-neutral-600 leading-relaxed max-w-xs">
            {footerConfig.brandBlurb}
          </p>
          <p className="mt-2.5 text-[11px] font-semibold text-neutral-700">
            Shopping in: {currencyLabel}
          </p>
        </div>
      </div>

      <div className="bg-[#dddddd]">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-neutral-600">
          <span>{footerConfig.copyrightText}</span>
          <div className="flex flex-wrap items-center gap-3">
            {footerConfig.bottomLinks.map((link, idx) => (
              <span key={link.id} className="inline-flex items-center gap-3">
                {idx > 0 && <span aria-hidden="true">|</span>}
                <button
                  type="button"
                  onClick={() => triggerLink(link.linkType, link.target)}
                  className="hover:text-neutral-950 hover:underline underline-offset-4"
                >
                  {link.label}
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
