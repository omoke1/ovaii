import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Mail,
  Monitor,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  X,
} from 'lucide-react';
import {
  EMAIL_HERO_PRESETS,
  EMAIL_MERGE_TOKENS,
  INITIAL_EMAIL_TEMPLATES,
} from '../../data/emailTemplatesSeed';
import { api } from '../../utils/api';
import {
  buildEmailMergeContext,
  interpolateEmailTokens,
  renderEmailHtml,
  renderEmailPlainText,
  resolveTemplateFields,
} from '../../utils/emailRenderer';
import { formatMoney } from '../../utils/layout';
import type {
  CollectionItem,
  EmailTemplateCategory,
  EmailTemplateId,
  EmailTemplateRecord,
  NotificationDispatch,
  OrderRecord,
  Product,
  ReturnRequest,
  StoreSettings,
} from '../../types';

interface AdminEmailTemplatesEditorProps {
  templates: EmailTemplateRecord[];
  settings: StoreSettings;
  orders: OrderRecord[];
  returns: ReturnRequest[];
  collections: CollectionItem[];
  products: Product[];
  resendConfigured?: boolean;
  onUpdateTemplate: (id: EmailTemplateId, patch: Partial<EmailTemplateRecord>) => void;
  onResetTemplate: (id: EmailTemplateId) => void;
  onDispatchesUpdated?: (dispatches: NotificationDispatch[]) => void;
  onSendTestEmail?: (payload: {
    template: EmailTemplateRecord;
    recipientEmail: string;
    subject: string;
    plainBody: string;
    htmlBody: string;
    orderNumber?: string;
  }) => void;
  flashSaved: (msg: string) => void;
}

type CategoryFilter = 'All' | EmailTemplateCategory;
type EditorTab = 'content' | 'branding' | 'test';
type PreviewMode = 'visual' | 'html';
type ViewportSize = 'desktop' | 'mobile';

const CATEGORY_FILTERS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'All', label: 'All (15)' },
  { id: 'Account & Auth', label: 'Account' },
  { id: 'Orders & Payments', label: 'Orders & Pay' },
  { id: 'Shipping & Returns', label: 'Shipping & Returns' },
  { id: 'Lifecycle & Marketing', label: 'Marketing' },
];

const ACCENT_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Atelier Emerald', hex: '#018849' },
  { label: 'Obsidian Black', hex: '#000000' },
  { label: 'Studio Charcoal', hex: '#2d2d2d' },
  { label: 'Sale Crimson', hex: '#d01345' },
  { label: 'Editorial Navy', hex: '#0b2f76' },
];

export function AdminEmailTemplatesEditor({
  templates,
  settings,
  orders,
  returns,
  collections,
  products,
  resendConfigured = false,
  onUpdateTemplate,
  onResetTemplate,
  onDispatchesUpdated,
  onSendTestEmail,
  flashSaved,
}: AdminEmailTemplatesEditorProps) {
  const [selectedId, setSelectedId] = useState<EmailTemplateId>(
    templates[3]?.id ?? templates[0]?.id ?? 'order_confirmation'
  );
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [editorTab, setEditorTab] = useState<EditorTab>('content');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('visual');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');

  // Return Approved/Rejected outcome preview/edit toggle
  const [returnOutcome, setReturnOutcome] = useState<'Approved' | 'Rejected'>('Approved');

  // Live store test-data bindings
  const [sampleOrderNum, setSampleOrderNum] = useState<string>(orders[0]?.orderNumber ?? '');
  const [sampleReturnId, setSampleReturnId] = useState<string>(returns[0]?.id ?? '');
  const [sampleCollectionId, setSampleCollectionId] = useState<string>(collections[0]?.id ?? '');
  const [sampleCustomerName, setSampleCustomerName] = useState('Valued Customer');
  const [testEmailTo, setTestEmailTo] = useState('fredrickomoke@gmail.com');
  const [testSentBanner, setTestSentBanner] = useState<string | null>(null);
  const [testErrorBanner, setTestErrorBanner] = useState<string | null>(null);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [copiedOtp, setCopiedOtp] = useState(false);

  // Resend transactional dispatch state
  const [isSendingResend, setIsSendingResend] = useState(false);
  const [isSendingBatch, setIsSendingBatch] = useState(false);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);

  // Merge target cursor indicator
  const [activeTokenTarget, setActiveTokenTarget] = useState<'subject' | 'headline' | 'bodyText'>(
    'bodyText'
  );

  const activeTemplate = useMemo(
    () =>
      templates.find((t) => t.id === selectedId) ??
      templates[0] ??
      INITIAL_EMAIL_TEMPLATES[0],
    [templates, selectedId]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return `${t.name} ${t.category} ${t.description} ${t.subject}`
        .toLowerCase()
        .includes(q);
    });
  }, [templates, categoryFilter, searchQuery]);

  const boundOrder = useMemo(
    () => orders.find((o) => o.orderNumber === sampleOrderNum) ?? orders[0] ?? null,
    [orders, sampleOrderNum]
  );
  const boundReturn = useMemo(
    () => returns.find((r) => r.id === sampleReturnId) ?? returns[0] ?? null,
    [returns, sampleReturnId]
  );
  const boundCollection = useMemo(
    () => collections.find((c) => c.id === sampleCollectionId) ?? collections[0] ?? null,
    [collections, sampleCollectionId]
  );

  const mergeContext = useMemo(
    () =>
      buildEmailMergeContext({
        settings,
        products,
        templateId: activeTemplate.id,
        order: boundOrder,
        returnRequest: boundReturn,
        collection: boundCollection,
        customerName: sampleCustomerName,
        customerEmail: testEmailTo,
        outcome: returnOutcome,
      }),
    [
      settings,
      products,
      activeTemplate.id,
      boundOrder,
      boundReturn,
      boundCollection,
      sampleCustomerName,
      testEmailTo,
      returnOutcome,
    ]
  );

  const resolvedFields = useMemo(
    () => resolveTemplateFields(activeTemplate, returnOutcome),
    [activeTemplate, returnOutcome]
  );

  const renderedSubject = useMemo(
    () => interpolateEmailTokens(resolvedFields.subject, mergeContext.vars),
    [resolvedFields.subject, mergeContext.vars]
  );
  const renderedPreheader = useMemo(
    () => interpolateEmailTokens(activeTemplate.preheader, mergeContext.vars),
    [activeTemplate.preheader, mergeContext.vars]
  );
  const renderedHtml = useMemo(
    () => renderEmailHtml(activeTemplate, mergeContext, settings, returnOutcome),
    [activeTemplate, mergeContext, settings, returnOutcome]
  );
  const renderedPlain = useMemo(
    () => renderEmailPlainText(activeTemplate, mergeContext, settings, returnOutcome),
    [activeTemplate, mergeContext, settings, returnOutcome]
  );

  const isEditingRejectedVariant =
    activeTemplate.id === 'return_decision' && returnOutcome === 'Rejected';

  const patchActiveCopy = (
    field:
      | 'subject'
      | 'eyebrow'
      | 'headline'
      | 'bodyText'
      | 'highlightBoxTitle'
      | 'highlightBoxBody'
      | 'ctaLabel'
      | 'accentColor',
    value: string
  ) => {
    const stamp = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    if (isEditingRejectedVariant) {
      const base =
        activeTemplate.returnRejectedVariant ??
        INITIAL_EMAIL_TEMPLATES.find((t) => t.id === 'return_decision')!.returnRejectedVariant!;
      onUpdateTemplate(activeTemplate.id, {
        returnRejectedVariant: { ...base, [field]: value },
        updatedAt: stamp,
      });
    } else {
      onUpdateTemplate(activeTemplate.id, {
        [field]: value,
        updatedAt: stamp,
      });
    }
  };

  const insertToken = (token: string) => {
    const current =
      activeTokenTarget === 'subject'
        ? resolvedFields.subject
        : activeTokenTarget === 'headline'
          ? resolvedFields.headline
          : resolvedFields.bodyText;
    const spacer = current && !current.endsWith(' ') && !current.endsWith('\n') ? ' ' : '';
    patchActiveCopy(activeTokenTarget, `${current}${spacer}${token}`);
    flashSaved(`Inserted ${token}`);
  };

  const handleCopyHtml = () => {
    try {
      navigator.clipboard.writeText(renderedHtml);
    } catch {}
    setCopiedHtml(true);
    window.setTimeout(() => setCopiedHtml(false), 1800);
    flashSaved('Copied HTML email markup');
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([renderedHtml], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ovaii-email-${activeTemplate.id}.html`;
    a.click();
    URL.revokeObjectURL(url);
    flashSaved(`Downloaded ${activeTemplate.id}.html`);
  };

  const handleCopyOtpCode = () => {
    try {
      navigator.clipboard.writeText(mergeContext.otpCode);
      setCopiedOtp(true);
      window.setTimeout(() => setCopiedOtp(false), 1800);
      flashSaved(`Copied code ${mergeContext.otpCode}`);
    } catch {}
  };

  const handleRequestTestSend = (e?: FormEvent) => {
    e?.preventDefault();
    const cleanTo = testEmailTo.trim();
    if (!cleanTo) return;
    setTestErrorBanner(null);
    setConfirmSendOpen(true);
  };

  const executeConfirmedResendSend = async () => {
    const cleanTo = testEmailTo.trim();
    if (!cleanTo) return;
    setIsSendingResend(true);
    setTestErrorBanner(null);
    try {
      const sent = await api.sendEmailViaResend({
        to: cleanTo,
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        orderNumber: boundOrder?.orderNumber,
        returnId: boundReturn?.id,
        customerName: sampleCustomerName,
        outcome: returnOutcome,
      });
      onDispatchesUpdated?.(sent.dispatches);
      onSendTestEmail?.({
        template: activeTemplate,
        recipientEmail: cleanTo,
        subject: renderedSubject,
        plainBody: renderedPlain,
        htmlBody: renderedHtml,
        orderNumber: mergeContext.vars.order_number,
      });
      setTestSentBanner(
        `Email delivered to ${cleanTo} via Resend${sent.messageId ? ` (Message ID: ${sent.messageId})` : ''}.`
      );
      setConfirmSendOpen(false);
      flashSaved(`Delivered to ${cleanTo} via Resend`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send via Resend.';
      setTestErrorBanner(msg);
      setConfirmSendOpen(false);
    } finally {
      setIsSendingResend(false);
    }
  };

  const handleSendThreeSamples = async () => {
    const cleanTo = testEmailTo.trim();
    if (!cleanTo) return;
    setIsSendingBatch(true);
    setTestErrorBanner(null);
    setTestSentBanner(null);

    const sampleIds: EmailTemplateId[] = ['welcome', 'order_confirmation', 'order_shipped'];
    const delivered: string[] = [];

    try {
      for (const tplId of sampleIds) {
        const tpl =
          templates.find((t) => t.id === tplId) ??
          INITIAL_EMAIL_TEMPLATES.find((t) => t.id === tplId);
        if (!tpl) continue;
        const ctx = buildEmailMergeContext({
          settings,
          products,
          templateId: tpl.id,
          order: boundOrder,
          returnRequest: boundReturn,
          collection: boundCollection,
          customerName: sampleCustomerName,
          customerEmail: cleanTo,
          outcome: 'Approved',
        });
        const fields = resolveTemplateFields(tpl, 'Approved');
        const subject = interpolateEmailTokens(fields.subject, ctx.vars);
        const htmlBody = renderEmailHtml(tpl, ctx, settings, 'Approved', window.location.origin);
        const textBody = renderEmailPlainText(tpl, ctx, settings, 'Approved');
        const sent = await api.sendEmailViaResend({
          to: cleanTo,
          templateId: tpl.id,
          templateName: tpl.name,
          orderNumber: boundOrder?.orderNumber,
          returnId: boundReturn?.id,
          customerName: sampleCustomerName,
          outcome: 'Approved',
        });
        onDispatchesUpdated?.(sent.dispatches);
        delivered.push(tpl.name);
      }
      setTestSentBanner(
        `Sent ${delivered.length} sample emails to ${cleanTo}: ${delivered.join(', ')}.`
      );
      flashSaved(`Sent ${delivered.length} templates to ${cleanTo}`);
    } catch (err) {
      const partial = delivered.length > 0 ? ` (Sent so far: ${delivered.join(', ')})` : '';
      setTestErrorBanner(
        `${err instanceof Error ? err.message : 'Unable to send sample emails.'}${partial}`
      );
    } finally {
      setIsSendingBatch(false);
    }
  };

  const activeCount = templates.filter((t) => t.enabled).length;

  return (
    <div className="space-y-5">
      {/* Studio Overview Bar */}
      <div className="bg-white border border-neutral-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#018849]">
            Automated Messaging &amp; Brand Studio
          </p>
          <h2 className="text-lg font-extrabold tracking-[-0.02em] text-neutral-950 mt-0.5">
            Transactional &amp; Lifecycle Email Templates
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            {activeCount} of {templates.length} automated triggers active · Dispatched automatically via Resend on real orders &amp; status updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className={`h-9 px-3 border text-xs inline-flex items-center gap-2 ${
              resendConfigured
                ? 'bg-[#e6f4ec]/60 border-[#018849]/35 text-[#0c5d37]'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span className="font-bold">
              {resendConfigured ? 'Resend Ready' : 'RESEND_API_KEY needed in Secrets'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onUpdateTemplate(activeTemplate.id, { enabled: !activeTemplate.enabled });
              flashSaved(
                `${activeTemplate.name} ${activeTemplate.enabled ? 'paused' : 'activated'}`
              );
            }}
            className={`h-9 px-3.5 text-xs font-extrabold uppercase tracking-[0.04em] border whitespace-nowrap ${
              activeTemplate.enabled
                ? 'bg-[#e6f4ec] border-[#018849]/40 text-[#0c5d37]'
                : 'bg-neutral-100 border-neutral-300 text-neutral-600'
            }`}
          >
            {activeTemplate.enabled ? 'Automation Active' : 'Automation Paused'}
          </button>
          <button
            type="button"
            onClick={() => {
              onResetTemplate(activeTemplate.id);
              flashSaved(`Restored "${activeTemplate.name}" defaults`);
            }}
            className="h-9 px-3.5 bg-white border border-neutral-300 hover:border-neutral-950 text-xs font-bold text-neutral-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
        </div>
      </div>

      {/* Main 3-Pane Visual Editor Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* 1. LEFT: 15-Template Directory */}
        <aside className="xl:col-span-3 bg-white border border-neutral-200 overflow-hidden">
          <div className="p-3.5 border-b border-neutral-200 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find email template..."
                className="w-full h-9 pl-8 pr-3 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-950"
              />
            </div>
            <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0.5">
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 border transition-colors ${
                    categoryFilter === cat.id
                      ? 'bg-neutral-950 text-white border-neutral-950'
                      : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:border-neutral-950'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[680px] overflow-y-auto divide-y divide-neutral-200">
            {filteredTemplates.length === 0 ? (
              <div className="p-6 text-center text-xs text-neutral-500">
                No email templates match "{searchQuery}".
              </div>
            ) : (
              filteredTemplates.map((tpl) => {
                const selected = tpl.id === activeTemplate.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(tpl.id);
                      setTestSentBanner(null);
                    }}
                    className={`w-full text-left px-4 py-3 transition-colors block ${
                      selected ? 'bg-neutral-950 text-white' : 'hover:bg-neutral-50 text-neutral-950'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold truncate">{tpl.name}</span>
                      <span
                        className={`text-[10px] font-bold uppercase shrink-0 ${
                          selected
                            ? tpl.enabled
                              ? 'text-[#4ade80]'
                              : 'text-neutral-400'
                            : tpl.enabled
                              ? 'text-[#018849]'
                              : 'text-neutral-400'
                        }`}
                      >
                        {tpl.enabled ? 'On' : 'Off'}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] mt-0.5 truncate ${
                        selected ? 'text-neutral-300' : 'text-neutral-500'
                      }`}
                    >
                      {tpl.category} · Updated {tpl.updatedAt}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* 2. CENTER: Content, Brand & Test Controls */}
        <section className="xl:col-span-4 bg-white border border-neutral-200">
          <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50">
            <p className="text-xs font-extrabold text-neutral-950">{activeTemplate.name}</p>
            <p className="text-[11px] text-neutral-500 mt-0.5">{activeTemplate.triggerLabel}</p>
          </div>

          {/* Segmented Editor Tabs */}
          <div className="grid grid-cols-3 border-b border-neutral-200 text-xs font-extrabold">
            {(
              [
                { id: 'content', label: 'Copy & Merge' },
                { id: 'branding', label: 'Brand & Blocks' },
                { id: 'test', label: 'Live Data & Test' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEditorTab(tab.id)}
                className={`h-10 px-2 border-b-2 transition-colors whitespace-nowrap ${
                  editorTab === tab.id
                    ? 'border-neutral-950 text-neutral-950 bg-white'
                    : 'border-transparent text-neutral-500 bg-neutral-50 hover:text-neutral-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4 max-h-[650px] overflow-y-auto text-xs">
            {activeTemplate.id === 'return_decision' && (
              <div className="bg-neutral-50 border border-neutral-200 p-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-neutral-700">Decision Outcome:</span>
                <div className="flex border border-neutral-300 bg-white">
                  {(['Approved', 'Rejected'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setReturnOutcome(mode)}
                      className={`px-3 py-1 text-[11px] font-extrabold ${
                        returnOutcome === mode
                          ? mode === 'Approved'
                            ? 'bg-[#018849] text-white'
                            : 'bg-[#d01345] text-white'
                          : 'text-neutral-600 hover:bg-neutral-100'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {editorTab === 'content' && (
              <>
                <label className="block">
                  <span className="font-bold text-neutral-700">Email Subject Line</span>
                  <input
                    type="text"
                    value={resolvedFields.subject}
                    onFocus={() => setActiveTokenTarget('subject')}
                    onChange={(e) => patchActiveCopy('subject', e.target.value)}
                    className="mt-1 w-full h-9 px-3 border border-neutral-300 font-semibold focus:outline-none focus:border-neutral-950"
                  />
                </label>

                <label className="block">
                  <span className="font-bold text-neutral-700">Inbox Preheader Snippet</span>
                  <input
                    type="text"
                    value={activeTemplate.preheader}
                    onChange={(e) =>
                      onUpdateTemplate(activeTemplate.id, { preheader: e.target.value })
                    }
                    className="mt-1 w-full h-9 px-3 border border-neutral-300 focus:outline-none focus:border-neutral-950"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-bold text-neutral-700">Section Eyebrow</span>
                    <input
                      type="text"
                      value={resolvedFields.eyebrow}
                      onChange={(e) => patchActiveCopy('eyebrow', e.target.value)}
                      className="mt-1 w-full h-9 px-3 border border-neutral-300 uppercase font-bold text-[11px]"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Greeting</span>
                    <input
                      type="text"
                      value={activeTemplate.greeting}
                      onChange={(e) =>
                        onUpdateTemplate(activeTemplate.id, { greeting: e.target.value })
                      }
                      className="mt-1 w-full h-9 px-3 border border-neutral-300"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="font-bold text-neutral-700">Headline</span>
                  <input
                    type="text"
                    value={resolvedFields.headline}
                    onFocus={() => setActiveTokenTarget('headline')}
                    onChange={(e) => patchActiveCopy('headline', e.target.value)}
                    className="mt-1 w-full h-9 px-3 border border-neutral-300 font-bold"
                  />
                </label>

                <label className="block">
                  <span className="font-bold text-neutral-700">Message Body (blank line = new paragraph)</span>
                  <textarea
                    rows={5}
                    value={resolvedFields.bodyText}
                    onFocus={() => setActiveTokenTarget('bodyText')}
                    onChange={(e) => patchActiveCopy('bodyText', e.target.value)}
                    className="mt-1 w-full p-2.5 border border-neutral-300 leading-relaxed focus:outline-none focus:border-neutral-950"
                  />
                </label>

                {/* Merge Token Quick-Inserter */}
                <div className="bg-neutral-50 border border-neutral-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-neutral-700">
                      Click to insert variable into {activeTokenTarget === 'bodyText' ? 'Body' : activeTokenTarget}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {EMAIL_MERGE_TOKENS.map((item) => (
                      <button
                        key={item.token}
                        type="button"
                        onClick={() => insertToken(item.token)}
                        title={`Sample: ${item.sample}`}
                        className="px-2 py-1 bg-white border border-neutral-300 hover:border-neutral-950 font-mono text-[10px] font-bold text-neutral-800"
                      >
                        {item.token}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-bold text-neutral-700">Primary CTA Label</span>
                    <input
                      type="text"
                      value={resolvedFields.ctaLabel}
                      onChange={(e) => patchActiveCopy('ctaLabel', e.target.value)}
                      className="mt-1 w-full h-9 px-3 border border-neutral-300 font-semibold"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">CTA Target Link</span>
                    <input
                      type="text"
                      value={activeTemplate.ctaUrl}
                      onChange={(e) =>
                        onUpdateTemplate(activeTemplate.id, { ctaUrl: e.target.value })
                      }
                      className="mt-1 w-full h-9 px-3 border border-neutral-300 font-mono text-[11px]"
                    />
                  </label>
                </div>

                <div className="space-y-2 border-t border-neutral-200 pt-3">
                  <label className="block">
                    <span className="font-bold text-neutral-700">Callout Box Title (Optional)</span>
                    <input
                      type="text"
                      value={resolvedFields.highlightBoxTitle ?? ''}
                      onChange={(e) => patchActiveCopy('highlightBoxTitle', e.target.value)}
                      className="mt-1 w-full h-9 px-3 border border-neutral-300"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Callout Box Message</span>
                    <textarea
                      rows={2}
                      value={resolvedFields.highlightBoxBody ?? ''}
                      onChange={(e) => patchActiveCopy('highlightBoxBody', e.target.value)}
                      className="mt-1 w-full p-2.5 border border-neutral-300"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-neutral-700">Brand Footer Note</span>
                    <input
                      type="text"
                      value={activeTemplate.footerNote}
                      onChange={(e) =>
                        onUpdateTemplate(activeTemplate.id, { footerNote: e.target.value })
                      }
                      className="mt-1 w-full h-9 px-3 border border-neutral-300"
                    />
                  </label>
                </div>
              </>
            )}

            {editorTab === 'branding' && (
              <>
                <div className="space-y-2">
                  <p className="font-bold text-neutral-800">OVAII Header Style</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'obsidian', label: 'Obsidian Black', swatch: 'bg-neutral-950 text-white' },
                        { id: 'minimal', label: 'Minimal Light', swatch: 'bg-white text-neutral-950 border border-neutral-300' },
                        { id: 'emerald', label: 'Atelier Emerald', swatch: 'bg-[#018849] text-white' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateTemplate(activeTemplate.id, { headerTheme: opt.id })
                        }
                        className={`p-2.5 text-center border transition-all ${
                          activeTemplate.headerTheme === opt.id
                            ? 'border-neutral-950 ring-1 ring-neutral-950'
                            : 'border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        <div className={`h-6 flex items-center justify-center text-[10px] font-extrabold lowercase tracking-[0.14em] ${opt.swatch}`}>
                          ovaii
                        </div>
                        <span className="block text-[10px] font-bold text-neutral-700 mt-1.5">
                          {opt.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-200">
                  <p className="font-bold text-neutral-800">Button &amp; Eyebrow Accent Color</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_PRESETS.map((preset) => (
                      <button
                        key={preset.hex}
                        type="button"
                        title={preset.label}
                        onClick={() => patchActiveCopy('accentColor', preset.hex)}
                        className={`w-8 h-8 border flex items-center justify-center ${
                          resolvedFields.accentColor.toLowerCase() === preset.hex.toLowerCase()
                            ? 'border-neutral-950 ring-2 ring-offset-1 ring-neutral-950'
                            : 'border-neutral-300'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      >
                        {resolvedFields.accentColor.toLowerCase() === preset.hex.toLowerCase() && (
                          <Check className="w-3.5 h-3.5 text-white" />
                        )}
                      </button>
                    ))}
                    <input
                      type="text"
                      value={resolvedFields.accentColor}
                      onChange={(e) => patchActiveCopy('accentColor', e.target.value)}
                      className="h-8 w-24 px-2 border border-neutral-300 font-mono text-[11px]"
                      aria-label="Custom hex accent color"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-200">
                  <p className="font-bold text-neutral-800">Modular Content Blocks</p>
                  {(
                    [
                      {
                        key: 'showHeroBanner',
                        label: 'Editorial Hero Banner Image',
                        desc: 'Displays widescreen OVAII studio lookbook photography.',
                      },
                      {
                        key: 'showVerificationCode',
                        label: 'One-Time Security / OTP Box',
                        desc: 'Centered monospace passcode block for verification or reset.',
                      },
                      {
                        key: 'showOrderSummary',
                        label: 'Itemised Bag / Order Summary',
                        desc: 'Garment thumbnails, colourway, size, quantity, and total.',
                      },
                      {
                        key: 'showTrackingTimeline',
                        label: 'Courier & Live Tracking Stepper',
                        desc: 'Displays assigned carrier, waybill number, ETA, and 5-step progress.',
                      },
                      {
                        key: 'showRecommendations',
                        label: 'Complete the Look Product Strip',
                        desc: 'Cross-sells tailored catalog pieces beneath the main CTA.',
                      },
                    ] as const
                  ).map((blk) => (
                    <label
                      key={blk.key}
                      className="flex items-start gap-3 p-2.5 border border-neutral-200 hover:bg-neutral-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(activeTemplate[blk.key])}
                        onChange={(e) =>
                          onUpdateTemplate(activeTemplate.id, { [blk.key]: e.target.checked })
                        }
                        className="mt-0.5 w-4 h-4 accent-neutral-950"
                      />
                      <div>
                        <span className="font-bold text-neutral-950 block">{blk.label}</span>
                        <span className="text-[11px] text-neutral-500">{blk.desc}</span>
                      </div>
                    </label>
                  ))}
                </div>

                {activeTemplate.showHeroBanner && (
                  <div className="space-y-2 pt-2 border-t border-neutral-200">
                    <label className="block">
                      <span className="font-bold text-neutral-800">Hero Image Preset or URL</span>
                      <select
                        value={
                          EMAIL_HERO_PRESETS.some((p) => p.url === activeTemplate.heroImageUrl)
                            ? activeTemplate.heroImageUrl
                            : ''
                        }
                        onChange={(e) => {
                          if (e.target.value) {
                            onUpdateTemplate(activeTemplate.id, { heroImageUrl: e.target.value });
                          }
                        }}
                        className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                      >
                        <option value="">Select OVAII studio banner...</option>
                        {EMAIL_HERO_PRESETS.map((p) => (
                          <option key={p.url} value={p.url}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <input
                      type="text"
                      value={activeTemplate.heroImageUrl ?? ''}
                      onChange={(e) =>
                        onUpdateTemplate(activeTemplate.id, { heroImageUrl: e.target.value })
                      }
                      placeholder="/src/assets/images/..."
                      className="w-full h-9 px-3 border border-neutral-300 font-mono text-[11px]"
                    />
                  </div>
                )}
              </>
            )}

            {editorTab === 'test' && (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <p className="font-bold text-neutral-950">Bind Real Store Data to Preview</p>
                  <label className="block">
                    <span className="font-semibold text-neutral-700">Sample Store Order</span>
                    <select
                      value={boundOrder?.orderNumber ?? ''}
                      onChange={(e) => setSampleOrderNum(e.target.value)}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    >
                      {orders.length === 0 ? (
                        <option value="">No live orders yet (using preview catalog items)</option>
                      ) : (
                        orders.map((o) => (
                          <option key={o.orderNumber} value={o.orderNumber}>
                            #{o.orderNumber} · {o.customerName} ({formatMoney(o.total, settings.currency)})
                          </option>
                        ))
                      )}
                    </select>
                  </label>

                  <label className="block">
                    <span className="font-semibold text-neutral-700">Sample Return Request</span>
                    <select
                      value={boundReturn?.id ?? ''}
                      onChange={(e) => setSampleReturnId(e.target.value)}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    >
                      {returns.length === 0 ? (
                        <option value="">No return requests submitted yet</option>
                      ) : (
                        returns.map((r) => (
                          <option key={r.id} value={r.id}>
                            #{r.id} · {r.customerName} ({r.status})
                          </option>
                        ))
                      )}
                    </select>
                  </label>

                  <label className="block">
                    <span className="font-semibold text-neutral-700">Featured Collection</span>
                    <select
                      value={boundCollection?.id ?? ''}
                      onChange={(e) => setSampleCollectionId(e.target.value)}
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white"
                    >
                      {collections.length === 0 ? (
                        <option value="">No collections available</option>
                      ) : (
                        collections.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))
                      )}
                    </select>
                  </label>

                  <label className="block">
                    <span className="font-semibold text-neutral-700">Fallback Customer Name</span>
                    <input
                      type="text"
                      value={sampleCustomerName}
                      onChange={(e) => setSampleCustomerName(e.target.value)}
                      className="mt-1 w-full h-9 px-3 border border-neutral-300"
                    />
                  </label>
                </div>

                <form onSubmit={handleRequestTestSend} className="pt-3 border-t border-neutral-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-neutral-950">Send Real Test Email via Resend</p>
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        resendConfigured ? 'text-[#018849]' : 'text-amber-700'
                      }`}
                    >
                      {resendConfigured ? 'Resend Connected' : 'Key Required'}
                    </span>
                  </div>

                  {!resendConfigured && (
                    <div className="bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 leading-relaxed">
                      Add <span className="font-mono font-bold">RESEND_API_KEY</span> and{' '}
                      <span className="font-mono font-bold">RESEND_FROM_EMAIL</span> in Settings → Secrets on your server to deliver real emails to{' '}
                      <span className="font-bold">fredrickomoke@gmail.com</span> and customers.
                    </div>
                  )}

                  <label className="block">
                    <span className="font-semibold text-neutral-700">Test Recipient Address</span>
                    <input
                      required
                      type="email"
                      value={testEmailTo}
                      onChange={(e) => setTestEmailTo(e.target.value)}
                      placeholder="fredrickomoke@gmail.com"
                      className="mt-1 w-full h-9 px-3 border border-neutral-300"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={isSendingResend || isSendingBatch}
                    className="w-full h-10 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-60 text-white font-extrabold uppercase tracking-[0.06em] inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send via Resend
                  </button>
                  <button
                    type="button"
                    disabled={isSendingResend || isSendingBatch}
                    onClick={handleSendThreeSamples}
                    className="w-full h-9 border border-neutral-950 hover:bg-neutral-950 hover:text-white disabled:opacity-60 text-neutral-950 font-extrabold uppercase tracking-[0.05em] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {isSendingBatch
                      ? 'Sending 3 sample emails...'
                      : 'Send 3 Samples (Welcome, Order, Shipped)'}
                  </button>
                  {testSentBanner && (
                    <div className="bg-[#e6f4ec] border border-[#018849]/30 p-2.5 text-[11px] font-semibold text-[#0c5d37]">
                      {testSentBanner}
                    </div>
                  )}
                  {testErrorBanner && (
                    <div className="bg-rose-50 border border-rose-200 p-2.5 text-[11px] font-semibold text-rose-700">
                      {testErrorBanner}
                    </div>
                  )}
                </form>
              </div>
            )}
          </div>
        </section>

        {/* 3. RIGHT: Live Branded Email Preview Frame */}
        <section className="xl:col-span-5 bg-white border border-neutral-200 flex flex-col">
          {/* Preview Toolbar */}
          <div className="px-4 py-2.5 border-b border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewMode('visual')}
                className={`h-8 px-2.5 text-[11px] font-bold inline-flex items-center gap-1 border whitespace-nowrap ${
                  previewMode === 'visual'
                    ? 'bg-neutral-950 text-white border-neutral-950'
                    : 'bg-white text-neutral-700 border-neutral-300'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Visual
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('html')}
                className={`h-8 px-2.5 text-[11px] font-bold inline-flex items-center gap-1 border whitespace-nowrap ${
                  previewMode === 'html'
                    ? 'bg-neutral-950 text-white border-neutral-950'
                    : 'bg-white text-neutral-700 border-neutral-300'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                HTML
              </button>
              {previewMode === 'visual' && (
                <div className="flex border border-neutral-300 bg-white ml-1">
                  <button
                    type="button"
                    onClick={() => setViewport('desktop')}
                    aria-label="Desktop email preview"
                    className={`h-8 w-8 flex items-center justify-center ${
                      viewport === 'desktop'
                        ? 'bg-neutral-950 text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewport('mobile')}
                    aria-label="Mobile email preview"
                    className={`h-8 w-8 flex items-center justify-center ${
                      viewport === 'mobile'
                        ? 'bg-neutral-950 text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {activeTemplate.showVerificationCode && (
                <button
                  type="button"
                  onClick={handleCopyOtpCode}
                  className="h-8 px-2.5 bg-white border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  {copiedOtp ? (
                    <Check className="w-3.5 h-3.5 text-[#018849]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedOtp ? 'Copied' : 'Copy Code'}
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyHtml}
                className="h-8 px-2.5 bg-white border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
              >
                {copiedHtml ? (
                  <Check className="w-3.5 h-3.5 text-[#018849]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copy HTML
              </button>
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="h-8 px-2.5 bg-white border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                .html
              </button>
              <button
                type="button"
                onClick={() => handleRequestTestSend()}
                className="h-8 px-2.5 bg-[#018849] hover:bg-[#006d3a] text-white text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                Send Test
              </button>
            </div>
          </div>

          {/* Simulated Inbox Metadata Header */}
          <div className="px-4 py-3 border-b border-neutral-200 bg-white space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-500">
                From: <span className="font-bold text-neutral-900">{settings.storeName}</span>{' '}
                &lt;{settings.storeEmail}&gt;
              </span>
              <span className="text-[11px] text-neutral-400">Just now</span>
            </div>
            <p className="font-extrabold text-neutral-950 leading-snug">{renderedSubject}</p>
            <p className="text-[11px] text-neutral-500 truncate">{renderedPreheader}</p>
          </div>

          {/* Canvas Area */}
          {previewMode === 'html' ? (
            <div className="p-4 bg-neutral-950 text-neutral-100 max-h-[600px] overflow-auto">
              <pre className="text-[11px] font-mono leading-relaxed whitespace-pre-wrap break-all">
                {renderedHtml}
              </pre>
            </div>
          ) : (
            <div className="bg-[#efefef] p-3 sm:p-4 flex justify-center">
              <div
                className={`w-full bg-white border border-neutral-200 shadow-sm transition-all overflow-hidden ${
                  viewport === 'mobile' ? 'max-w-[375px]' : 'max-w-[620px]'
                }`}
              >
                <iframe
                  title={`Email Preview — ${activeTemplate.name}`}
                  srcDoc={renderedHtml}
                  sandbox=""
                  className="w-full h-[640px] border-0 bg-white block"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Explicit Confirmation Modal Before Server-Side Resend Delivery */}
      {confirmSendOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => !isSendingResend && setConfirmSendOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-neutral-200 p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-neutral-200">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#018849]">
                  Confirm Resend Dispatch
                </p>
                <h3 className="text-base font-extrabold text-neutral-950 mt-0.5">
                  Send &ldquo;{activeTemplate.name}&rdquo;?
                </h3>
              </div>
              <button
                type="button"
                disabled={isSendingResend}
                onClick={() => setConfirmSendOpen(false)}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-neutral-50 border border-neutral-200 p-3.5 space-y-1.5">
              <p>
                <span className="font-bold text-neutral-600">To:</span>{' '}
                <span className="font-extrabold text-neutral-950">{testEmailTo.trim()}</span>
              </p>
              <p>
                <span className="font-bold text-neutral-600">Provider:</span>{' '}
                <span>Resend ({settings.storeEmail})</span>
              </p>
              <p className="pt-1 border-t border-neutral-200">
                <span className="font-bold text-neutral-600">Subject:</span>{' '}
                <span className="font-semibold text-neutral-950">{renderedSubject}</span>
              </p>
            </div>

            {!resendConfigured && (
              <div className="bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 leading-relaxed">
                Note: If <span className="font-mono font-bold">RESEND_API_KEY</span> is not yet saved in Settings → Secrets, the server will return a configuration notice instead of sending.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSendingResend}
                onClick={() => setConfirmSendOpen(false)}
                className="h-9 px-4 border border-neutral-300 font-bold disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSendingResend}
                onClick={executeConfirmedResendSend}
                className="h-9 px-5 bg-[#018849] hover:bg-[#006d3a] text-white font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {isSendingResend ? 'Sending...' : 'Confirm & Send via Resend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
