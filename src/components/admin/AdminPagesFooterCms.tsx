import { useState, type FormEvent } from 'react';
import { Eye, FileEdit, LayoutTemplate, Plus, Trash2, X } from 'lucide-react';
import { DEFAULT_FOOTER_NEWSLETTER } from '../../data/cmsSeeds';
import type {
  CmsLinkType,
  FooterConfig,
  FooterLinkItem,
  FooterNewsletterConfig,
  StorePageRecord,
  TopBarUtilityLink,
  TopUtilityBarConfig,
} from '../../types';

interface AdminPagesFooterCmsProps {
  topUtilityBar: TopUtilityBarConfig;
  footerConfig: FooterConfig;
  storePages: StorePageRecord[];
  onUpdateTopUtilityBar: (next: TopUtilityBarConfig) => void;
  onUpdateFooterConfig: (next: FooterConfig) => void;
  onAddStorePage: (page: StorePageRecord) => void;
  onUpdateStorePage: (id: string, patch: Partial<StorePageRecord>) => void;
  onDeleteStorePage: (id: string) => void;
  onPreviewPage: (slug: string) => void;
  flashSaved: (msg: string) => void;
}

const ROUTE_TARGETS = [
  { value: 'women', label: 'Women Storefront' },
  { value: 'men', label: 'Men Storefront' },
  { value: 'new', label: 'New In' },
  { value: 'sale', label: 'Sale Outlet' },
  { value: 'brands', label: 'Brands Directory' },
  { value: 'collections', label: 'Collections' },
  { value: 'track', label: 'Track Order' },
  { value: 'account', label: 'My Account' },
  { value: 'saved', label: 'Saved Items' },
  { value: 'bag', label: 'Shopping Bag' },
  { value: 'admin', label: 'Admin Portal' },
];

const HIGHLIGHT_SWATCHES = [
  { hex: '#0b2f76', label: 'Deep Navy (ASOS Blue)' },
  { hex: '#111111', label: 'Studio Black' },
  { hex: '#018849', label: 'OVAII Emerald' },
  { hex: '#d01345', label: 'Sale Crimson' },
];

function slugifyPage(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function AdminPagesFooterCms({
  topUtilityBar,
  footerConfig,
  storePages,
  onUpdateTopUtilityBar,
  onUpdateFooterConfig,
  onAddStorePage,
  onUpdateStorePage,
  onDeleteStorePage,
  onPreviewPage,
  flashSaved,
}: AdminPagesFooterCmsProps) {
  const [sub, setSub] = useState<'topbar' | 'footer' | 'pages'>('topbar');

  // Top Bar add link state
  const [tbLabel, setTbLabel] = useState('');
  const [tbType, setTbType] = useState<CmsLinkType>('route');
  const [tbTarget, setTbTarget] = useState('track');

  // Page editor modal state
  const [pageModalOpen, setPageModalOpen] = useState(false);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [pgTitle, setPgTitle] = useState('');
  const [pgSlug, setPgSlug] = useState('');
  const [pgEyebrow, setPgEyebrow] = useState('');
  const [pgMetaDesc, setPgMetaDesc] = useState('');
  const [pgBody, setPgBody] = useState('');
  const [pgFaqs, setPgFaqs] = useState<Array<{ q: string; a: string }>>([]);
  const [pgStatus, setPgStatus] = useState<'Published' | 'Hidden'>('Published');

  const handleAddTopBarLink = (e: FormEvent) => {
    e.preventDefault();
    if (!tbLabel.trim()) return;
    const item: TopBarUtilityLink = {
      id: `tb-${Date.now()}`,
      label: tbLabel.trim(),
      linkType: tbType,
      target: tbType === 'blog' ? '' : tbTarget.trim() || 'home',
      active: true,
    };
    onUpdateTopUtilityBar({
      ...topUtilityBar,
      links: [...topUtilityBar.links, item],
    });
    setTbLabel('');
    flashSaved('Added top utility bar link');
  };

  const handleUpdateFooterColHeading = (colId: string, heading: string) => {
    onUpdateFooterConfig({
      ...footerConfig,
      columns: footerConfig.columns.map((c) => (c.id === colId ? { ...c, heading } : c)),
    });
  };

  const handleUpdateFooterLink = (
    colId: string,
    linkId: string,
    patch: Partial<FooterLinkItem>
  ) => {
    onUpdateFooterConfig({
      ...footerConfig,
      columns: footerConfig.columns.map((c) =>
        c.id === colId
          ? {
              ...c,
              links: c.links.map((l) => (l.id === linkId ? { ...l, ...patch } : l)),
            }
          : c
      ),
    });
  };

  const handleAddFooterLink = (colId: string) => {
    const newLink: FooterLinkItem = {
      id: `fl-${Date.now()}`,
      label: 'New Link',
      linkType: 'page',
      target: storePages[0]?.slug ?? 'faq',
    };
    onUpdateFooterConfig({
      ...footerConfig,
      columns: footerConfig.columns.map((c) =>
        c.id === colId ? { ...c, links: [...c.links, newLink] } : c
      ),
    });
    flashSaved('Added footer link');
  };

  const handleDeleteFooterLink = (colId: string, linkId: string) => {
    onUpdateFooterConfig({
      ...footerConfig,
      columns: footerConfig.columns.map((c) =>
        c.id === colId ? { ...c, links: c.links.filter((l) => l.id !== linkId) } : c
      ),
    });
    flashSaved('Removed footer link');
  };

  const openNewPage = () => {
    setEditingPageId(null);
    setPgTitle('');
    setPgSlug('');
    setPgEyebrow('Information');
    setPgMetaDesc('');
    setPgBody('');
    setPgFaqs([]);
    setPgStatus('Published');
    setPageModalOpen(true);
  };

  const openEditPage = (pg: StorePageRecord) => {
    setEditingPageId(pg.id);
    setPgTitle(pg.title);
    setPgSlug(pg.slug);
    setPgEyebrow(pg.eyebrow);
    setPgMetaDesc(pg.metaDescription);
    setPgBody(pg.bodyParagraphs.join('\n\n'));
    setPgFaqs(pg.faqs ? pg.faqs.map((f) => ({ ...f })) : []);
    setPgStatus(pg.status);
    setPageModalOpen(true);
  };

  const handlePageSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!pgTitle.trim()) return;
    const today = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const cleanParagraphs = pgBody
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const cleanFaqs = pgFaqs
      .map((f) => ({ q: f.q.trim(), a: f.a.trim() }))
      .filter((f) => f.q && f.a);

    const payload: Omit<StorePageRecord, 'id'> = {
      slug: pgSlug.trim() || slugifyPage(pgTitle) || `page-${Date.now()}`,
      eyebrow: pgEyebrow.trim(),
      title: pgTitle.trim(),
      metaDescription: pgMetaDesc.trim() || cleanParagraphs[0] || pgTitle.trim(),
      bodyParagraphs: cleanParagraphs,
      faqs: cleanFaqs.length > 0 ? cleanFaqs : undefined,
      status: pgStatus,
      updatedAt: today,
    };

    if (editingPageId) {
      onUpdateStorePage(editingPageId, payload);
      flashSaved(`Updated page "${payload.title}"`);
    } else {
      onAddStorePage({ id: `pg-${Date.now()}`, ...payload });
      flashSaved(`Created page "${payload.title}"`);
    }
    setPageModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-neutral-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
            Top Bar, Footer &amp; Store Pages CMS
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Customize the top utility strip above the navigation, manage footer columns and links, and edit storefront pages.
          </p>
        </div>
        <div className="inline-flex border border-neutral-300 bg-white">
          {(
            [
              { id: 'topbar', label: 'Top Utility Bar' },
              { id: 'footer', label: 'Footer Builder' },
              { id: 'pages', label: 'Store Pages' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSub(t.id)}
              className={`px-3.5 py-2 text-xs font-bold transition-colors ${
                sub === t.id ? 'bg-neutral-950 text-white' : 'text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================= 1. TOP UTILITY BAR ================= */}
      {sub === 'topbar' && (
        <div className="space-y-5">
          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                  Top Utility Strip Settings
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Slim white bar above the header with your highlight CTA button, utility links, and currency selector.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={topUtilityBar.enabled}
                  onChange={(e) => {
                    onUpdateTopUtilityBar({ ...topUtilityBar, enabled: e.target.checked });
                    flashSaved(e.target.checked ? 'Top utility bar enabled' : 'Top utility bar hidden');
                  }}
                  className="w-4 h-4 accent-neutral-950"
                />
                Show top utility bar
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <label className="md:col-span-2 block">
                <span className="font-bold text-neutral-700">Left Side Micro Notice (Optional)</span>
                <input
                  type="text"
                  value={topUtilityBar.leftNotice}
                  onChange={(e) =>
                    onUpdateTopUtilityBar({ ...topUtilityBar, leftNotice: e.target.value })
                  }
                  placeholder="Free Worldwide Delivery Over $50"
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>

              <div className="md:col-span-2 border border-neutral-200 p-4 bg-neutral-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                    Highlighted CTA Button (e.g. Download our new app)
                  </span>
                  <label className="inline-flex items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={topUtilityBar.highlightEnabled}
                      onChange={(e) =>
                        onUpdateTopUtilityBar({
                          ...topUtilityBar,
                          highlightEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Enabled
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block">
                    <span className="font-bold text-neutral-600">Button Label</span>
                    <input
                      type="text"
                      value={topUtilityBar.highlightLabel}
                      onChange={(e) =>
                        onUpdateTopUtilityBar({
                          ...topUtilityBar,
                          highlightLabel: e.target.value,
                        })
                      }
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-600">Button Colour</span>
                    <select
                      value={topUtilityBar.highlightBg}
                      onChange={(e) =>
                        onUpdateTopUtilityBar({ ...topUtilityBar, highlightBg: e.target.value })
                      }
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    >
                      {HIGHLIGHT_SWATCHES.map((s) => (
                        <option key={s.hex} value={s.hex}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-600">Click Action</span>
                    <select
                      value={topUtilityBar.highlightAction}
                      onChange={(e) =>
                        onUpdateTopUtilityBar({
                          ...topUtilityBar,
                          highlightAction: e.target.value as TopUtilityBarConfig['highlightAction'],
                        })
                      }
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    >
                      <option value="app-modal">Open App Download Modal</option>
                      <option value="blog">Open Journal &amp; Blog</option>
                      <option value="route">Navigate to Store Route</option>
                      <option value="page">Open CMS Page</option>
                    </select>
                  </label>
                </div>

                {(topUtilityBar.highlightAction === 'route' ||
                  topUtilityBar.highlightAction === 'page') && (
                  <label className="block max-w-xs">
                    <span className="font-bold text-neutral-600">Target Slug / Route</span>
                    <input
                      type="text"
                      value={topUtilityBar.highlightTarget}
                      onChange={(e) =>
                        onUpdateTopUtilityBar({
                          ...topUtilityBar,
                          highlightTarget: e.target.value,
                        })
                      }
                      placeholder={topUtilityBar.highlightAction === 'page' ? 'faq' : 'new'}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    />
                  </label>
                )}
              </div>

              <label className="md:col-span-2 flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={topUtilityBar.showCurrencySelector}
                  onChange={(e) => {
                    onUpdateTopUtilityBar({
                      ...topUtilityBar,
                      showCurrencySelector: e.target.checked,
                    });
                    flashSaved('Updated top bar currency selector');
                  }}
                  className="w-4 h-4 accent-neutral-950"
                />
                Show Region &amp; Currency Selector Flag (USD / GBP / NGN)
              </label>
            </div>
          </section>

          <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
            <h3 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
              Top Bar Right Utility Links
            </h3>

            <div className="divide-y divide-neutral-200 border border-neutral-200 text-xs">
              {topUtilityBar.links.map((link) => (
                <div key={link.id} className="p-3 flex flex-wrap items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={link.active}
                    onChange={(e) =>
                      onUpdateTopUtilityBar({
                        ...topUtilityBar,
                        links: topUtilityBar.links.map((l) =>
                          l.id === link.id ? { ...l, active: e.target.checked } : l
                        ),
                      })
                    }
                    className="w-4 h-4 accent-neutral-950"
                  />
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) =>
                      onUpdateTopUtilityBar({
                        ...topUtilityBar,
                        links: topUtilityBar.links.map((l) =>
                          l.id === link.id ? { ...l, label: e.target.value } : l
                        ),
                      })
                    }
                    className="flex-1 min-w-[140px] h-8 px-2.5 border border-neutral-300 font-semibold"
                  />
                  <select
                    value={link.linkType}
                    onChange={(e) =>
                      onUpdateTopUtilityBar({
                        ...topUtilityBar,
                        links: topUtilityBar.links.map((l) =>
                          l.id === link.id
                            ? { ...l, linkType: e.target.value as CmsLinkType }
                            : l
                        ),
                      })
                    }
                    className="h-8 px-2 border border-neutral-300 bg-white"
                  >
                    <option value="route">Store Route</option>
                    <option value="page">CMS Page</option>
                    <option value="blog">Blog</option>
                    <option value="url">External URL</option>
                  </select>
                  {link.linkType !== 'blog' && (
                    <input
                      type="text"
                      value={link.target}
                      onChange={(e) =>
                        onUpdateTopUtilityBar({
                          ...topUtilityBar,
                          links: topUtilityBar.links.map((l) =>
                            l.id === link.id ? { ...l, target: e.target.value } : l
                          ),
                        })
                      }
                      placeholder="Target slug or route"
                      className="w-36 h-8 px-2.5 border border-neutral-300"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTopUtilityBar({
                        ...topUtilityBar,
                        links: topUtilityBar.links.filter((l) => l.id !== link.id),
                      })
                    }
                    className="p-1.5 border border-neutral-300 text-rose-600 hover:border-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddTopBarLink} className="flex flex-wrap gap-2 text-xs">
              <input
                type="text"
                value={tbLabel}
                onChange={(e) => setTbLabel(e.target.value)}
                placeholder="New link label (e.g. Style Guide, Student Discount)"
                className="flex-1 min-w-[180px] h-9 px-3 border border-neutral-300"
              />
              <select
                value={tbType}
                onChange={(e) => setTbType(e.target.value as CmsLinkType)}
                className="h-9 px-2.5 border border-neutral-300 bg-white"
              >
                <option value="route">Route</option>
                <option value="page">CMS Page</option>
                <option value="blog">Blog</option>
                <option value="url">URL</option>
              </select>
              {tbType !== 'blog' && (
                <input
                  type="text"
                  value={tbTarget}
                  onChange={(e) => setTbTarget(e.target.value)}
                  placeholder="faq / track / https://..."
                  className="w-36 h-9 px-2.5 border border-neutral-300"
                />
              )}
              <button
                type="submit"
                className="h-9 px-4 bg-neutral-950 text-white font-extrabold uppercase tracking-[0.05em]"
              >
                + Add Link
              </button>
            </form>
          </section>
        </div>
      )}

      {/* ================= 2. FOOTER BUILDER ================= */}
      {sub === 'footer' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {footerConfig.columns.map((col) => (
              <section key={col.id} className="bg-white border border-neutral-200 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={col.heading}
                    onChange={(e) => handleUpdateFooterColHeading(col.id, e.target.value)}
                    className="flex-1 h-9 px-2.5 border border-neutral-300 font-extrabold uppercase tracking-[0.05em] text-neutral-950"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddFooterLink(col.id)}
                    className="h-9 px-2.5 bg-neutral-950 text-white font-bold shrink-0"
                  >
                    + Link
                  </button>
                </div>

                <div className="space-y-2">
                  {col.links.map((link) => (
                    <div key={link.id} className="p-2.5 border border-neutral-200 bg-neutral-50/50 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={link.label}
                          onChange={(e) =>
                            handleUpdateFooterLink(col.id, link.id, { label: e.target.value })
                          }
                          className="flex-1 h-8 px-2 border border-neutral-300 bg-white font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteFooterLink(col.id, link.id)}
                          aria-label={`Delete ${link.label}`}
                          className="p-1.5 border border-neutral-300 bg-white text-rose-600 hover:border-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={link.linkType}
                          onChange={(e) =>
                            handleUpdateFooterLink(col.id, link.id, {
                              linkType: e.target.value as CmsLinkType,
                            })
                          }
                          className="h-7 px-1.5 border border-neutral-300 bg-white text-[11px]"
                        >
                          <option value="route">Route</option>
                          <option value="page">CMS Page</option>
                          <option value="blog">Blog</option>
                          <option value="url">External URL</option>
                        </select>

                        {link.linkType === 'route' && (
                          <select
                            value={link.target}
                            onChange={(e) =>
                              handleUpdateFooterLink(col.id, link.id, { target: e.target.value })
                            }
                            className="flex-1 h-7 px-1.5 border border-neutral-300 bg-white text-[11px]"
                          >
                            {ROUTE_TARGETS.map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        )}

                        {link.linkType === 'page' && (
                          <select
                            value={link.target}
                            onChange={(e) =>
                              handleUpdateFooterLink(col.id, link.id, { target: e.target.value })
                            }
                            className="flex-1 h-7 px-1.5 border border-neutral-300 bg-white text-[11px]"
                          >
                            {storePages.map((p) => (
                              <option key={p.id} value={p.slug}>
                                /p/{p.slug} ({p.title})
                              </option>
                            ))}
                          </select>
                        )}

                        {link.linkType === 'url' && (
                          <input
                            type="text"
                            value={link.target}
                            onChange={(e) =>
                              handleUpdateFooterLink(col.id, link.id, { target: e.target.value })
                            }
                            placeholder="https://..."
                            className="flex-1 h-7 px-2 border border-neutral-300 bg-white text-[11px]"
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <section className="bg-white border border-neutral-200 p-5 space-y-4 text-xs">
            <h3 className="font-extrabold uppercase tracking-[0.06em] text-neutral-950">
              Footer Brand Summary &amp; Legal Bottom Bar
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block">
                <span className="font-bold text-neutral-700">Footer Brand Description</span>
                <textarea
                  rows={2}
                  value={footerConfig.brandBlurb}
                  onChange={(e) =>
                    onUpdateFooterConfig({ ...footerConfig, brandBlurb: e.target.value })
                  }
                  className="mt-1 w-full p-2.5 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Copyright Text</span>
                <input
                  type="text"
                  value={footerConfig.copyrightText}
                  onChange={(e) =>
                    onUpdateFooterConfig({ ...footerConfig, copyrightText: e.target.value })
                  }
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>
            </div>
          </section>

          {(() => {
            const nl: FooterNewsletterConfig = {
              ...DEFAULT_FOOTER_NEWSLETTER,
              ...(footerConfig.newsletter ?? {}),
            };
            const updateNl = (patch: Partial<FooterNewsletterConfig>) => {
              onUpdateFooterConfig({
                ...footerConfig,
                newsletter: { ...nl, ...patch },
              });
            };
            return (
              <section className="bg-white border border-neutral-200 p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                      Footer Newsletter Signup Band
                    </h3>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Control the newsletter input box shown across the top of the storefront footer.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 font-bold text-neutral-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={nl.enabled}
                      onChange={(e) => {
                        updateNl({ enabled: e.target.checked });
                        flashSaved(
                          e.target.checked
                            ? 'Footer newsletter enabled'
                            : 'Footer newsletter hidden'
                        );
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    {nl.enabled ? 'Visible' : 'Hidden'}
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <label className="block">
                    <span className="font-bold text-neutral-700">Eyebrow Label</span>
                    <input
                      type="text"
                      value={nl.eyebrow}
                      onChange={(e) => updateNl({ eyebrow: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Heading</span>
                    <input
                      type="text"
                      value={nl.heading}
                      onChange={(e) => updateNl({ heading: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>
                  <label className="block md:col-span-2">
                    <span className="font-bold text-neutral-700">Subtext</span>
                    <input
                      type="text"
                      value={nl.subtext}
                      onChange={(e) => updateNl({ subtext: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Input Placeholder</span>
                    <input
                      type="text"
                      value={nl.placeholder}
                      onChange={(e) => updateNl({ placeholder: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Button Label</span>
                    <input
                      type="text"
                      value={nl.buttonLabel}
                      onChange={(e) => updateNl({ buttonLabel: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Success Message</span>
                    <input
                      type="text"
                      value={nl.successMessage}
                      onChange={(e) => updateNl({ successMessage: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Small Privacy Note</span>
                    <input
                      type="text"
                      value={nl.privacyNote}
                      onChange={(e) => updateNl({ privacyNote: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300"
                    />
                  </label>
                </div>
              </section>
            );
          })()}
        </div>
      )}

      {/* ================= 3. STORE PAGES CMS ================= */}
      {sub === 'pages' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewPage}
              className="h-9 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Custom Page
            </button>
          </div>

          <div className="bg-white border border-neutral-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-[10px] font-extrabold uppercase tracking-[0.08em] text-neutral-500">
                  <th className="py-3 px-4">Page Title</th>
                  <th className="py-3 px-3">URL Slug</th>
                  <th className="py-3 px-3">Updated</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {storePages.map((pg) => (
                  <tr key={pg.id} className="hover:bg-neutral-50">
                    <td className="py-3 px-4">
                      <p className="font-extrabold text-neutral-950">{pg.title}</p>
                      <p className="text-[11px] text-neutral-500 line-clamp-1">{pg.metaDescription}</p>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-neutral-600">/p/{pg.slug}</td>
                    <td className="py-3 px-3 text-neutral-500">{pg.updatedAt}</td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => {
                          const next = pg.status === 'Published' ? 'Hidden' : 'Published';
                          onUpdateStorePage(pg.id, { status: next });
                          flashSaved(`${pg.title} set to ${next}`);
                        }}
                        className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          pg.status === 'Published'
                            ? 'bg-[#e6f4ec] text-[#0c5d37]'
                            : 'bg-neutral-100 text-neutral-500'
                        }`}
                      >
                        {pg.status}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => onPreviewPage(pg.slug)}
                        title="Preview page"
                        className="p-1.5 border border-neutral-300 hover:border-neutral-950 inline-flex items-center"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditPage(pg)}
                        title="Edit page content & SEO"
                        className="p-1.5 border border-neutral-300 hover:border-neutral-950 inline-flex items-center"
                      >
                        <FileEdit className="w-3.5 h-3.5" />
                      </button>
                      {!pg.isSystem && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteStorePage(pg.id);
                            flashSaved(`Deleted page "${pg.title}"`);
                          }}
                          title="Delete page"
                          className="p-1.5 border border-neutral-300 hover:border-rose-500 text-rose-600 inline-flex items-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Page Editor Modal */}
      {pageModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setPageModalOpen(false)}
        >
          <form
            onSubmit={handlePageSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-[#018849]" />
                <h3 className="text-base font-extrabold text-neutral-950">
                  {editingPageId ? 'Edit Store Page' : 'Create Custom Store Page'}
                </h3>
              </div>
              <button type="button" onClick={() => setPageModalOpen(false)} className="p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-bold text-neutral-700">Page Title *</span>
                  <input
                    required
                    type="text"
                    value={pgTitle}
                    onChange={(e) => {
                      setPgTitle(e.target.value);
                      if (!editingPageId && !pgSlug) setPgSlug(slugifyPage(e.target.value));
                    }}
                    className="mt-1 w-full h-9 px-3 border border-neutral-300 font-semibold"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-neutral-700">URL Slug</span>
                  <input
                    type="text"
                    value={pgSlug}
                    onChange={(e) => setPgSlug(slugifyPage(e.target.value))}
                    className="mt-1 w-full h-9 px-3 border border-neutral-300 font-mono text-[11px]"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-neutral-700">Eyebrow Label</span>
                  <input
                    type="text"
                    value={pgEyebrow}
                    onChange={(e) => setPgEyebrow(e.target.value)}
                    placeholder="e.g. Help Centre, Legal"
                    className="mt-1 w-full h-9 px-3 border border-neutral-300"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-neutral-700">Status</span>
                  <select
                    value={pgStatus}
                    onChange={(e) => setPgStatus(e.target.value as 'Published' | 'Hidden')}
                    className="mt-1 w-full h-9 px-3 border border-neutral-300 bg-white"
                  >
                    <option value="Published">Published</option>
                    <option value="Hidden">Hidden</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="font-bold text-neutral-700">SEO Meta Description</span>
                <input
                  type="text"
                  value={pgMetaDesc}
                  onChange={(e) => setPgMetaDesc(e.target.value)}
                  className="mt-1 w-full h-9 px-3 border border-neutral-300"
                />
              </label>

              <label className="block">
                <span className="font-bold text-neutral-700">
                  Page Copy (separate paragraphs with a blank line)
                </span>
                <textarea
                  rows={5}
                  value={pgBody}
                  onChange={(e) => setPgBody(e.target.value)}
                  className="mt-1 w-full p-3 border border-neutral-300 leading-relaxed"
                />
              </label>

              {/* Optional FAQ Accordion Items */}
              <div className="border border-neutral-200 p-3.5 bg-neutral-50/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-neutral-900">
                    FAQ Accordion Questions ({pgFaqs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setPgFaqs((prev) => [...prev, { q: '', a: '' }])}
                    className="px-2.5 py-1 bg-white border border-neutral-300 hover:border-neutral-950 font-bold"
                  >
                    + Add Question
                  </button>
                </div>
                {pgFaqs.map((item, idx) => (
                  <div key={idx} className="p-2.5 bg-white border border-neutral-200 space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={item.q}
                        onChange={(e) =>
                          setPgFaqs((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, q: e.target.value } : row))
                          )
                        }
                        placeholder="Question..."
                        className="flex-1 h-8 px-2 border border-neutral-300 font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => setPgFaqs((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 border border-neutral-300 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={item.a}
                      onChange={(e) =>
                        setPgFaqs((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, a: e.target.value } : row))
                        )
                      }
                      placeholder="Answer..."
                      className="w-full p-2 border border-neutral-300"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-neutral-200 bg-neutral-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPageModalOpen(false)}
                className="h-9 px-4 border border-neutral-300 bg-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.05em]"
              >
                Save Page
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
