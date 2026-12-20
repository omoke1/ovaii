import { useMemo, useState } from 'react';
import { Copy, Download, Eye, Mail, Search, Trash2 } from 'lucide-react';
import type { CmsLinkType, ExitPopupConfig, NewsletterSubscriber } from '../../types';
import { OvaiiSpinner } from '../OvaiiSpinner';

interface AdminExitPopupNewsletterProps {
  config: ExitPopupConfig;
  subscribers: NewsletterSubscriber[];
  onSaveConfig: (next: ExitPopupConfig) => Promise<void>;
  onDeleteSubscriber: (id: string) => Promise<void>;
  flashSaved: (msg: string) => void;
}

const PRESETS: Array<{
  label: string;
  patch: Partial<ExitPopupConfig>;
}> = [
  {
    label: 'Newsletter + 15% Off',
    patch: {
      mode: 'newsletter',
      eyebrow: 'Before you go',
      headline: 'Unlock 15% off your first order',
      bodyText:
        'Join the OVAII newsletter for early access to seasonal drops, private sales, and subscriber-only bonuses.',
      promoCode: 'OVAII15',
      showEmailInput: true,
      ctaLabel: 'Join & Claim 15% Off',
      dismissLabel: 'No thanks, continue browsing',
      accentColor: '#018849',
    },
  },
  {
    label: 'Flash Sale Reminder',
    patch: {
      mode: 'sale',
      eyebrow: 'Limited Time',
      headline: 'Up to 30% off ends soon',
      bodyText:
        'Don’t miss our seasonal edit. Shop selected outerwear, tailoring, and footwear before stock runs out.',
      promoCode: 'OVAII15',
      showEmailInput: false,
      ctaLabel: 'Shop the Sale',
      ctaLinkType: 'route',
      ctaTarget: 'sale',
      dismissLabel: 'Maybe later',
      accentColor: '#d01345',
    },
  },
  {
    label: 'VIP Bonus Offer',
    patch: {
      mode: 'bonus',
      eyebrow: 'Member Bonus',
      headline: 'Claim free express shipping',
      bodyText:
        'Drop your email to unlock your complimentary shipping bonus and early access to new collections.',
      promoCode: 'SHIPFREE',
      showEmailInput: true,
      ctaLabel: 'Unlock My Bonus',
      dismissLabel: 'No thanks, I’ll skip this bonus',
      accentColor: '#111111',
    },
  },
  {
    label: 'Announcement',
    patch: {
      mode: 'announcement',
      eyebrow: 'New Drop',
      headline: 'New-Season London Edit is live',
      bodyText:
        'Explore fresh contemporary silhouettes crafted in limited quantities — restocks are not guaranteed.',
      promoCode: '',
      showEmailInput: false,
      ctaLabel: 'Explore New In',
      ctaLinkType: 'route',
      ctaTarget: 'new',
      dismissLabel: 'Close',
      accentColor: '#0b2f76',
    },
  },
];

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AdminExitPopupNewsletter({
  config,
  subscribers,
  onSaveConfig,
  onDeleteSubscriber,
  flashSaved,
}: AdminExitPopupNewsletterProps) {
  const [draft, setDraft] = useState<ExitPopupConfig>(config);
  const [saving, setSaving] = useState(false);
  const [subQuery, setSubQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const patchDraft = (patch: Partial<ExitPopupConfig>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveConfig(draft);
      flashSaved('Exit-intent popup saved');
    } catch (err) {
      flashSaved(err instanceof Error ? err.message : 'Failed to save popup settings');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewLive = async () => {
    await onSaveConfig(draft).catch(() => {});
    window.dispatchEvent(new CustomEvent('ovaii:preview-exit-popup'));
  };

  const filteredSubscribers = useMemo(() => {
    const q = subQuery.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter(
      (s) =>
        s.email.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q) ||
        s.status.toLowerCase().includes(q)
    );
  }, [subscribers, subQuery]);

  const footerCount = subscribers.filter((s) => s.source === 'footer').length;
  const popupCount = subscribers.filter((s) => s.source === 'exit_popup').length;

  const handleExportCsv = () => {
    const rows = [
      ['Email', 'Source', 'Status', 'Subscribed At'],
      ...subscribers.map((s) => [s.email, s.source, s.status, s.subscribedAt]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ovaii-newsletter-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flashSaved('Exported newsletter CSV');
  };

  return (
    <div className="space-y-6">
      {/* Exit-Intent Popup Manager */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 bg-white border border-neutral-200 p-5 sm:p-6 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                Exit-Intent Popup Controls
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Remind leaving visitors to join your newsletter, grab a sale, or claim a bonus.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-bold text-neutral-950 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => patchDraft({ enabled: e.target.checked })}
                className="w-4 h-4 accent-neutral-950"
              />
              {draft.enabled ? 'Enabled' : 'Disabled'}
            </label>
          </div>

          <div className="space-y-2">
            <span className="font-bold text-neutral-600 uppercase tracking-[0.06em] text-[10px]">
              Quick Templates
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    patchDraft(p.patch);
                    flashSaved(`Applied "${p.label}" preset`);
                  }}
                  className="h-8 px-3 border border-neutral-300 bg-neutral-50 hover:border-neutral-950 hover:bg-white font-bold text-neutral-800 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="font-bold text-neutral-700">Popup Type</span>
              <select
                value={draft.mode}
                onChange={(e) =>
                  patchDraft({ mode: e.target.value as ExitPopupConfig['mode'] })
                }
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
              >
                <option value="newsletter">Newsletter Reminder</option>
                <option value="sale">Sale Reminder</option>
                <option value="bonus">Bonus / Free Shipping</option>
                <option value="announcement">Custom Announcement</option>
              </select>
            </label>
            <label className="block">
              <span className="font-bold text-neutral-700">Eyebrow Label</span>
              <input
                type="text"
                value={draft.eyebrow}
                onChange={(e) => patchDraft({ eyebrow: e.target.value })}
                placeholder="Before you go"
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-bold text-neutral-700">Headline</span>
            <input
              type="text"
              value={draft.headline}
              onChange={(e) => patchDraft({ headline: e.target.value })}
              className="mt-1 w-full h-10 px-3 border border-neutral-300 font-semibold text-sm"
            />
          </label>

          <label className="block">
            <span className="font-bold text-neutral-700">Message / Description</span>
            <textarea
              rows={2}
              value={draft.bodyText}
              onChange={(e) => patchDraft({ bodyText: e.target.value })}
              className="mt-1 w-full p-2.5 border border-neutral-300"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="font-bold text-neutral-700">Promo / Bonus Code (Optional)</span>
              <input
                type="text"
                value={draft.promoCode}
                onChange={(e) => patchDraft({ promoCode: e.target.value.toUpperCase() })}
                placeholder="OVAII15"
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300 font-mono uppercase"
              />
            </label>
            <label className="block">
              <span className="font-bold text-neutral-700">Accent Color</span>
              <div className="mt-1 flex items-center gap-2">
                {['#018849', '#111111', '#d01345', '#0b2f76'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => patchDraft({ accentColor: hex })}
                    aria-label={`Select color ${hex}`}
                    className={`w-7 h-7 border-2 ${
                      draft.accentColor === hex ? 'border-neutral-950 scale-105' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="text"
                  value={draft.accentColor}
                  onChange={(e) => patchDraft({ accentColor: e.target.value })}
                  className="flex-1 h-9 px-2 border border-neutral-300 font-mono"
                />
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="font-bold text-neutral-700">Button Label</span>
              <input
                type="text"
                value={draft.ctaLabel}
                onChange={(e) => patchDraft({ ctaLabel: e.target.value })}
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
              />
            </label>
            <label className="block">
              <span className="font-bold text-neutral-700">Dismiss Text</span>
              <input
                type="text"
                value={draft.dismissLabel}
                onChange={(e) => patchDraft({ dismissLabel: e.target.value })}
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="font-bold text-neutral-700">Side Image URL (Optional)</span>
              <input
                type="text"
                value={draft.imageUrl ?? ''}
                onChange={(e) => patchDraft({ imageUrl: e.target.value })}
                placeholder="/assets/... or https://..."
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
              />
            </label>
            <label className="block">
              <span className="font-bold text-neutral-700">Email Input Placeholder</span>
              <input
                type="text"
                value={draft.emailPlaceholder}
                onChange={(e) => patchDraft({ emailPlaceholder: e.target.value })}
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 font-bold text-neutral-900">
            <input
              type="checkbox"
              checked={draft.showEmailInput}
              onChange={(e) => patchDraft({ showEmailInput: e.target.checked })}
              className="w-4 h-4 accent-neutral-950"
            />
            Show email input box to capture newsletter subscribers
          </label>

          {!draft.showEmailInput && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3 bg-neutral-50 border border-neutral-200">
              <label className="block">
                <span className="font-bold text-neutral-700">Button Link Type</span>
                <select
                  value={draft.ctaLinkType}
                  onChange={(e) =>
                    patchDraft({ ctaLinkType: e.target.value as CmsLinkType })
                  }
                  className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                >
                  <option value="route">Store Route</option>
                  <option value="page">CMS Page</option>
                  <option value="blog">Blog</option>
                  <option value="url">External URL</option>
                </select>
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Link Target</span>
                <input
                  type="text"
                  value={draft.ctaTarget}
                  onChange={(e) => patchDraft({ ctaTarget: e.target.value })}
                  placeholder="sale, new, women, https://..."
                  className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-neutral-200">
            <label className="block">
              <span className="font-bold text-neutral-700">Min delay before trigger (seconds)</span>
              <input
                type="number"
                min={0}
                max={120}
                value={draft.delaySeconds}
                onChange={(e) =>
                  patchDraft({ delaySeconds: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-bold text-neutral-700">Cooldown after close (hours)</span>
              <input
                type="number"
                min={0}
                max={720}
                value={draft.frequencyHours}
                onChange={(e) =>
                  patchDraft({ frequencyHours: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-1 w-full h-9 px-2.5 border border-neutral-300 tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2 font-semibold text-neutral-800">
              <input
                type="checkbox"
                checked={draft.enableMobileTrigger}
                onChange={(e) => patchDraft({ enableMobileTrigger: e.target.checked })}
                className="w-4 h-4 accent-neutral-950"
              />
              Enable mobile exit trigger
            </label>
            <label className="flex items-center gap-2 font-semibold text-neutral-800">
              <input
                type="checkbox"
                checked={draft.hideForSubscribed}
                onChange={(e) => patchDraft({ hideForSubscribed: e.target.checked })}
                className="w-4 h-4 accent-neutral-950"
              />
              Hide once visitor subscribes
            </label>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="h-10 px-5 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-70 text-white text-xs font-extrabold uppercase tracking-[0.06em] inline-flex items-center gap-2"
            >
              {saving && <OvaiiSpinner size="xs" tone="light" />}
              <span>{saving ? 'Saving…' : 'Save Popup Settings'}</span>
            </button>
            <button
              type="button"
              onClick={handlePreviewLive}
              className="h-10 px-4 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              Test Live Popup
            </button>
          </div>
        </div>

        {/* Inline Live Preview Card */}
        <div className="xl:col-span-5 bg-neutral-100 border border-neutral-200 p-5 space-y-3">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-neutral-500">
            Live Card Preview
          </p>
          <div className="bg-white border border-neutral-200 shadow-lg overflow-hidden">
            {draft.imageUrl?.trim() && (
              <div className="h-40 bg-neutral-200 overflow-hidden">
                <img
                  src={draft.imageUrl}
                  alt=""
                  className="w-full h-full object-cover object-top"
                />
              </div>
            )}
            <div className="p-5 space-y-3.5">
              <div className="space-y-1">
                {draft.eyebrow && (
                  <p
                    className="text-[10px] font-extrabold uppercase tracking-[0.14em]"
                    style={{ color: draft.accentColor || '#018849' }}
                  >
                    {draft.eyebrow}
                  </p>
                )}
                <p className="text-lg font-extrabold tracking-[-0.02em] leading-snug text-neutral-950">
                  {draft.headline || 'Headline preview'}
                </p>
                <p className="text-xs text-neutral-600 leading-relaxed">{draft.bodyText}</p>
              </div>
              {draft.promoCode?.trim() && (
                <div className="border border-dashed border-neutral-400 bg-neutral-50 px-3 py-2 flex items-center justify-between">
                  <span className="font-mono text-xs font-extrabold tracking-[0.08em]">
                    {draft.promoCode.trim()}
                  </span>
                  <span className="text-[10px] font-bold inline-flex items-center gap-1 text-neutral-600">
                    <Copy className="w-3 h-3" /> Copy
                  </span>
                </div>
              )}
              {draft.showEmailInput && (
                <div className="h-9 px-3 border border-neutral-300 bg-white flex items-center gap-2 text-xs text-neutral-400">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{draft.emailPlaceholder}</span>
                </div>
              )}
              <div
                className="h-9 text-white text-[11px] font-extrabold uppercase tracking-[0.08em] flex items-center justify-center"
                style={{ backgroundColor: draft.accentColor || '#018849' }}
              >
                {draft.ctaLabel || 'Join Now'}
              </div>
              {draft.dismissLabel && (
                <p className="text-[10px] text-center text-neutral-500 underline underline-offset-4">
                  {draft.dismissLabel}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Newsletter Subscribers Table */}
      <div className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
              Newsletter Subscribers
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
              {subscribers.length} total · {footerCount} from footer · {popupCount} from exit popup
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={subQuery}
                onChange={(e) => setSubQuery(e.target.value)}
                placeholder="Search email..."
                className="h-9 pl-8 pr-3 border border-neutral-300 text-xs w-48"
              />
            </div>
            <button
              type="button"
              disabled={subscribers.length === 0}
              onClick={handleExportCsv}
              className="h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {filteredSubscribers.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-neutral-300 text-xs text-neutral-500">
            No newsletter subscribers yet. Signups from the footer and exit-intent popup appear here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto border border-neutral-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-neutral-50 text-[10px] uppercase tracking-[0.06em] text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Source</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Joined</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filteredSubscribers.map((sub) => (
                  <tr key={sub.id}>
                    <td className="px-4 py-3 font-semibold text-neutral-950">{sub.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                          sub.source === 'exit_popup'
                            ? 'bg-neutral-950 text-white'
                            : 'bg-neutral-100 text-neutral-700'
                        }`}
                      >
                        {sub.source === 'exit_popup' ? 'Exit Popup' : 'Footer'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-[#e6f4ec] text-[#0c5d37]">
                        {sub.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-neutral-500 tabular-nums">{sub.subscribedAt}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={deletingId === sub.id}
                        onClick={async () => {
                          setDeletingId(sub.id);
                          try {
                            await onDeleteSubscriber(sub.id);
                            flashSaved('Subscriber removed');
                          } finally {
                            setDeletingId(null);
                          }
                        }}
                        aria-label={`Remove ${sub.email}`}
                        className="p-1.5 text-neutral-400 hover:text-rose-600 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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
