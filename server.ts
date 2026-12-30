import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import {
  constantTimeStringEqual,
  createRequireAdminRole,
  createRequireCustomer,
  extractBearerToken,
  hashOtpCode,
  hashPassword,
  maskEmailForLog,
  sanitizeExternalUrl,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  createCleanInitialState,
  getDatabaseEngine,
  getSupabaseClient,
  getSupabaseStatus,
  loadStoreState,
  mutateStoreState,
  sanitizeCustomerForApi,
  sanitizeTeamForApi,
  type StoreDatabaseState,
  type StoredCustomerAccount,
} from './server/db.ts';
import {
  isResendConfigured,
  renderTransactionalOrderEmail,
  sendEmailViaResend,
} from './server/emailService.ts';
import {
  classifyStripeError,
  createStripeCheckoutSession,
  getStripeMode,
  isStripeConfigured,
  orderTotalToStripeMinorUnits,
  retrieveStripeCheckoutSession,
  verifyStripeWebhookEvent,
} from './server/stripeService.ts';
import {
  getPaystackMode,
  initializePaystackTransaction,
  isPaystackConfigured,
  orderTotalToPaystackMinorUnits,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
} from './server/paystackService.ts';
import {
  analyzeProductSearchImage,
  isGeminiConfigured,
  rankProductsByImageAttributes,
} from './server/geminiService.ts';
import { buildCarrierTrackingUrl } from './src/data/cmsSeeds.ts';
import { INITIAL_EMAIL_TEMPLATES } from './src/data/emailTemplatesSeed.ts';
import { getTotalVariantStock, getVariantStock, makeVariantKey } from './src/utils/inventory.ts';
import { normalizeOrderStatus, normalizeTeamRole, type TeamRole } from './src/utils/layout.ts';
import {
  createOrderDispatches,
  createReturnDispatches,
  createTestEmailDispatch,
} from './src/utils/notifications.ts';
import type {
  ActivityEntry,
  BlogPost,
  CategoryRecord,
  CollectionItem,
  CourierPartner,
  CrmCustomerSummary,
  CrmFollowUpTask,
  CrmHighIntentLead,
  CrmSegmentId,
  CrmTimelineEvent,
  CustomerAddress,
  Department,
  DiscountCode,
  DropWaitlistRecord,
  EmailBroadcast,
  EmailTemplateId,
  EmailTemplateRecord,
  ExitPopupConfig,
  FeaturedBrandItem,
  FooterConfig,
  LookbookItem,
  MarketingCampaign,
  NewsletterSubscriber,
  OrderRecord,
  Product,
  RestockAlertRecord,
  ReturnRequest,
  ReturnStatus,
  ReviewItem,
  StorePageRecord,
  StoreSettings,
  SupportAssigneeOption,
  SupportInquiry,
  SupportInquiryStatus,
  TeamMember,
  TopUtilityBarConfig,
} from './src/types.ts';

function getAppBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (process.env.NODE_ENV === 'production') {
    throw new Error('APP_URL must be configured in production.');
  }
  const rawHost = req.get('host') || 'localhost:3000';
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : 'localhost:3000';
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${safeHost}`;
}

function recordSecurityEvent(event: string, req: Request, meta?: Record<string, unknown>): void {
  const entry = {
    ts: new Date().toISOString(),
    event,
    ip: req.ip || 'unknown',
    ...(meta ?? {}),
  };
  console.warn('[security]', JSON.stringify(entry));
}

function maskEmailsInText(text: string): string {
  return text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, (match) =>
    maskEmailForLog(match)
  );
}

function isDiscountWithinDateWindow(dc: DiscountCode): boolean {
  const now = Date.now();
  if (dc.startDate) {
    const startMs = Date.parse(dc.startDate);
    if (Number.isFinite(startMs) && now < startMs) return false;
  }
  if (dc.expiresAt) {
    const expMs = Date.parse(dc.expiresAt);
    if (Number.isFinite(expMs) && now > expMs + 86_400_000) return false;
  }
  return true;
}

function pickAllowedFields<T extends object>(
  input: unknown,
  allowedKeys: ReadonlyArray<keyof T>
): Partial<T> {
  const out: Partial<T> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  const src = input as Record<string, unknown>;
  for (const key of allowedKeys) {
    const k = key as string;
    if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined) {
      out[key] = src[k] as T[keyof T];
    }
  }
  return out;
}

function nowLabel(): string {
  return new Date().toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function todayLabel(): string {
  return new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function appendActivity(
  state: StoreDatabaseState,
  action: string,
  category: ActivityEntry['category'],
  actor: string
): void {
  state.activityLog = [
    {
      id: `act-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      actor,
      action: maskEmailsInText(action),
      category,
      timestamp: nowLabel(),
    },
    ...state.activityLog,
  ].slice(0, 60);
}

function normalizePhoneDigits(phone?: string): string {
  return (phone ?? '').replace(/\D+/g, '');
}

function orderMatchesCustomer(
  order: OrderRecord,
  emailLower: string,
  phoneDigits: string
): boolean {
  const orderEmail = (order.email ?? '').trim().toLowerCase();
  if (emailLower && orderEmail === emailLower) return true;
  if (phoneDigits.length >= 7) {
    const orderPhoneDigits = normalizePhoneDigits(order.phone);
    if (orderPhoneDigits.length >= 7 && orderPhoneDigits === phoneDigits) return true;
  }
  return false;
}

function findCustomerByEmailOrPhone(
  state: StoreDatabaseState,
  email?: string,
  phone?: string
): StoredCustomerAccount | undefined {
  const emailLower = (email ?? '').trim().toLowerCase();
  if (emailLower) {
    const byEmail = state.customers.find(
      (c) => (c.email ?? '').trim().toLowerCase() === emailLower
    );
    if (byEmail) return byEmail;
  }
  const phoneDigits = normalizePhoneDigits(phone);
  if (phoneDigits.length >= 7) {
    return state.customers.find((c) => {
      const custDigits = normalizePhoneDigits(c.phone);
      return custDigits.length >= 7 && custDigits === phoneDigits;
    });
  }
  return undefined;
}

function syncCustomerOrderStats(state: StoreDatabaseState, cust: StoredCustomerAccount): void {
  const emailLower = (cust.email ?? '').trim().toLowerCase();
  const phoneDigits = normalizePhoneDigits(cust.phone);
  const matching = state.orders.filter((o) => orderMatchesCustomer(o, emailLower, phoneDigits));
  cust.ordersCount = matching.length;
  cust.totalSpend = Number(
    matching.reduce((sum, o) => sum + (Number.isFinite(o.total) ? o.total : 0), 0).toFixed(2)
  );
}

function ensureCustomerFromOrder(
  state: StoreDatabaseState,
  order: OrderRecord,
  opts?: {
    reason?: 'guest_checkout' | 'payment_confirmed' | 'backfill';
    notification?: { title: string; message: string };
    clearSavedItems?: boolean;
  }
): StoredCustomerAccount | null {
  const email = (order.email ?? '').trim().toLowerCase();
  const phone = (order.phone ?? '').trim();
  const phoneDigits = normalizePhoneDigits(phone);
  if (!email && phoneDigits.length < 7) return null;

  const existing = findCustomerByEmailOrPhone(state, email, phone);
  if (existing) {
    if (!existing.email && email) existing.email = email;
    if (!existing.phone && phone) existing.phone = phone;
    if (!existing.address && order.address) existing.address = order.address;
    if (!existing.city && order.city) existing.city = order.city;
    if (!existing.postalCode && order.postalCode) existing.postalCode = order.postalCode;
    if ((!existing.addresses || existing.addresses.length === 0) && order.address) {
      existing.addresses = [
        {
          id: `addr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          fullName: (order.customerName || existing.name || 'Customer').slice(0, 80),
          phone: phone || existing.phone || '',
          street: order.address,
          city: order.city || '',
          state: '',
          country: '',
          ...(order.postalCode ? { postalCode: order.postalCode } : {}),
          isDefault: true,
        },
      ];
    }
    syncCustomerOrderStats(state, existing);
    const shouldClearSaved =
      state.settings.autoRemoveSavedOnPurchase !== false &&
      (opts?.clearSavedItems ?? opts?.reason === 'payment_confirmed');
    if (shouldClearSaved && Array.isArray(existing.savedIds) && existing.savedIds.length > 0) {
      const purchasedIds = new Set(
        (order.items ?? []).map((it) => it.productId).filter(Boolean)
      );
      if (purchasedIds.size > 0) {
        const nextSaved = existing.savedIds.filter((pid) => !purchasedIds.has(pid));
        if (nextSaved.length !== existing.savedIds.length) {
          existing.savedIds = nextSaved;
        }
      }
    }
    if (opts?.notification) {
      const list = Array.isArray(existing.notifications) ? existing.notifications : [];
      if (list[0]?.title !== opts.notification.title) {
        existing.notifications = [
          {
            id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            title: opts.notification.title,
            message: opts.notification.message,
            type: 'order',
            timestamp: nowLabel(),
            read: false,
          },
          ...list,
        ];
      }
    }
    return existing;
  }

  const firstItemProdId = order.items?.[0]?.productId;
  const matchedProduct = firstItemProdId
    ? state.products.find((p) => p.id === firstItemProdId)
    : undefined;
  const preferredDept: Department = matchedProduct?.department ?? 'women';
  const fallbackNameFromEmail = email
    ? email
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
    : '';
  const resolvedName = (order.customerName?.trim() || fallbackNameFromEmail || 'Guest Customer').slice(
    0,
    80
  );
  const reason = opts?.reason ?? 'guest_checkout';
  const notes =
    reason === 'payment_confirmed'
      ? 'Auto-created from paid order'
      : reason === 'backfill'
        ? 'Auto-created from existing order'
        : 'Auto-created from guest checkout';

  const created: StoredCustomerAccount = {
    id: `cust-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    name: resolvedName,
    email,
    ...(phone ? { phone } : {}),
    ...(order.address ? { address: order.address } : {}),
    ...(order.city ? { city: order.city } : {}),
    ...(order.postalCode ? { postalCode: order.postalCode } : {}),
    tier: 'Standard',
    status: 'Active',
    ordersCount: 0,
    totalSpend: 0,
    joinedAt: reason === 'backfill' && order.placedAt ? order.placedAt : todayLabel(),
    preferredDept,
    preferredSize: order.items?.[0]?.size || 'S - UK 8-10',
    emailVerified: false,
    passwordHash: '',
    tokenVersion: 0,
    marketingOptIn: false,
    notes,
    addresses: order.address
      ? [
          {
            id: `addr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            fullName: resolvedName,
            phone,
            street: order.address,
            city: order.city || '',
            state: '',
            country: '',
            ...(order.postalCode ? { postalCode: order.postalCode } : {}),
            isDefault: true,
          },
        ]
      : [],
    savedIds: [],
    notifications: opts?.notification
      ? [
          {
            id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            title: opts.notification.title,
            message: opts.notification.message,
            type: 'order',
            timestamp: nowLabel(),
            read: false,
          },
        ]
      : [],
  };

  state.customers = [created, ...state.customers];
  syncCustomerOrderStats(state, created);
  if (reason !== 'backfill') {
    appendActivity(
      state,
      `Customer record created for ${created.name} (#${order.orderNumber})`,
      'order',
      'System'
    );
  }
  return created;
}

function normalizeSupportStatus(raw?: string): SupportInquiryStatus {
  if (raw === 'In Progress') return 'In Progress';
  if (raw === 'Waiting on Customer' || raw === 'Replied') return 'Waiting on Customer';
  if (raw === 'Resolved' || raw === 'Closed') return 'Resolved';
  return 'Open';
}

function isSupportResolved(status?: string): boolean {
  return status === 'Resolved' || status === 'Closed';
}

function sanitizeSupportForCustomer(inq: SupportInquiry): SupportInquiry {
  const { accessToken: _tok, ...rest } = inq;
  return {
    ...rest,
    status: normalizeSupportStatus(inq.status),
    replies: (inq.replies ?? []).filter((r) => !r.isInternal),
  };
}

function sanitizeOrderForCustomer(order: OrderRecord): OrderRecord {
  const { internalNotes: _internalNotes, ...publicOrder } = order;
  return publicOrder;
}

function sanitizeSupportForAdmin(inq: SupportInquiry): SupportInquiry {
  const { accessToken: _tok, ...rest } = inq;
  return {
    ...rest,
    status: normalizeSupportStatus(inq.status),
  };
}

function getActiveSupportAssignees(state: StoreDatabaseState): SupportAssigneeOption[] {
  return state.team
    .filter((m) => m.status === 'Active')
    .map((m) => ({
      id: m.id,
      name: m.name,
      role: normalizeTeamRole(m.role),
    }));
}

function addCustomerSupportNotification(
  state: StoreDatabaseState,
  email: string,
  title: string,
  message: string
): void {
  const cust = findCustomerByEmailOrPhone(state, email);
  if (!cust) return;
  const list = Array.isArray(cust.notifications) ? cust.notifications : [];
  cust.notifications = [
    {
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      message,
      type: 'order' as const,
      timestamp: nowLabel(),
      read: false,
    },
    ...list,
  ].slice(0, 50);
}

function escapeHtmlForEmail(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendSupportResolvedEmail(
  settings: StoreSettings,
  inquiry: SupportInquiry,
  baseUrl?: string
) {
  const storeName = settings.storeName || 'OVAII';
  const safeStore = escapeHtmlForEmail(storeName);
  const safeName = escapeHtmlForEmail(inquiry.customerName);
  const safeSubject = escapeHtmlForEmail(inquiry.subject);
  const ref = inquiry.id.slice(-8).toUpperCase();
  const publicReplies = (inquiry.replies ?? []).filter((r) => !r.isInternal);
  const lastAdminReply = [...publicReplies].reverse().find((r) => r.sender === 'admin');
  const noteHtml = lastAdminReply
    ? `<div style="border-left:3px solid #111;padding:10px 14px;background:#f7f7f7;margin:16px 0;font-size:13px;line-height:1.55;color:#222">${escapeHtmlForEmail(lastAdminReply.message).replace(/\n/g, '<br/>')}</div>`
    : '';
  const accountLink = baseUrl ? `${baseUrl}/account` : '';
  const ctaHtml = accountLink
    ? `<p style="margin:22px 0 0"><a href="${escapeHtmlForEmail(accountLink)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;padding:11px 18px">View in Your Account</a></p>`
    : '';
  const orderLine = inquiry.orderNumber
    ? `<p style="font-size:12px;color:#555;margin:4px 0">Order reference: <strong>${escapeHtmlForEmail(inquiry.orderNumber)}</strong></p>`
    : '';

  return sendEmailViaResend({
    to: inquiry.email,
    subject: `Resolved: ${inquiry.subject} [Ref #${ref}]`,
    storeName,
    replyTo: settings.storeEmail,
    text: `Hi ${inquiry.customerName},\n\nYour support conversation "${inquiry.subject}" (Ref #${ref}) has been marked as resolved.${
      lastAdminReply ? `\n\nLatest response:\n${lastAdminReply.message}` : ''
    }\n\nNeed anything else? You can reopen the conversation anytime from your ${storeName} account dashboard.\n\n— ${storeName} Customer Care`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111;border:1px solid #e5e5e5">
      <p style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.6px;color:#111;margin:0 0 12px">${safeStore} · Support Resolved</p>
      <h2 style="font-size:18px;margin:0 0 12px;font-weight:800">Your support inquiry has been resolved</h2>
      <p style="font-size:13px;line-height:1.6;color:#333">Hi ${safeName},</p>
      <p style="font-size:13px;line-height:1.6;color:#333">Your conversation regarding <strong>${safeSubject}</strong> (Ref <strong>#${ref}</strong>) has been marked as resolved by ${escapeHtmlForEmail(inquiry.resolvedBy || `${storeName} Support`)}.</p>
      ${orderLine}
      ${noteHtml}
      <p style="font-size:12px;line-height:1.55;color:#555">If you still need help, simply sign in to your account Messages tab or reply to reopen the thread.</p>
      ${ctaHtml}
      <p style="font-size:11px;color:#777;margin-top:24px;border-top:1px solid #eee;padding-top:14px">— ${safeStore} Customer Care</p>
    </div>`,
  });
}

function buildSafeCustomerAccountPayload(
  state: StoreDatabaseState,
  customerId: string
) {
  const cust = state.customers.find((c) => c.id === customerId);
  if (!cust) return null;
  const emailLower = (cust.email ?? '').trim().toLowerCase();
  const phoneDigits = normalizePhoneDigits(cust.phone);
  const orders = state.orders
    .filter((o) => orderMatchesCustomer(o, emailLower, phoneDigits))
    .map(sanitizeOrderForCustomer);
  const returns = emailLower
    ? state.returns.filter((r) => (r.email ?? '').trim().toLowerCase() === emailLower)
    : [];
  const supportInquiries = emailLower
    ? (state.supportInquiries ?? [])
        .filter((i) => (i.email ?? '').trim().toLowerCase() === emailLower)
        .map(sanitizeSupportForCustomer)
    : [];
  const { crmTags: _crmTags, notes: _privateNotes, ...publicUser } = sanitizeCustomerForApi(cust);
  return {
    user: publicUser,
    profile: {
      name: cust.name,
      email: cust.email,
      phone: cust.phone ?? '',
      address: cust.address ?? '',
      city: cust.city ?? '',
      postalCode: cust.postalCode ?? '',
      preferredDept: cust.preferredDept,
      preferredSize: cust.preferredSize ?? 'S - UK 8-10',
      marketingOptIn: cust.marketingOptIn ?? true,
      hasPassword: Boolean(cust.passwordHash),
    },
    addresses: cust.addresses ?? [],
    savedIds: cust.savedIds ?? [],
    notifications: cust.notifications ?? [],
    orders,
    returns,
    supportInquiries,
  };
}

const ALL_STAFF_ROLES: TeamRole[] = [
  'Admin',
  'Manager',
  'Inventory Manager',
  'Order Manager',
  'Marketing Manager',
];

async function startServer(): Promise<void> {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      hsts: isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: isProd
        ? {
            directives: {
              defaultSrc: ["'self'"],
              imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
              mediaSrc: ["'self'", 'data:', 'blob:', 'https:'],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
              connectSrc: ["'self'", 'https:'],
              frameSrc: [
                'https://www.youtube.com',
                'https://www.youtube-nocookie.com',
                'https://player.vimeo.com',
                'https://drive.google.com',
              ],
            },
          }
        : false,
    })
  );

  // Strict opt-in CORS for separately hosted frontends (e.g., Vercel with VITE_API_BASE_URL)
  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (allowedOrigins.length > 0) {
    app.use('/api', (req: Request, res: Response, next: express.NextFunction) => {
      const origin = String(req.headers.origin ?? '').replace(/\/+$/, '');
      if (origin && allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      }
      next();
    });
  }

  // Stripe webhook (must use raw body BEFORE express.json())
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req: Request, res: Response) => {
      const sig = String(req.headers['stripe-signature'] ?? '').trim();
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      if (!sig) {
        res.status(400).json({ error: 'Missing Stripe signature header.' });
        return;
      }

      let event;
      try {
        event = verifyStripeWebhookEvent(rawBody, sig);
      } catch (err) {
        recordSecurityEvent('stripe_webhook_invalid_signature', req);
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid Stripe webhook signature.',
        });
        return;
      }

      if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        const orderNumber = String(session.metadata?.orderNumber ?? session.client_reference_id ?? '').trim();
        if (orderNumber && session.payment_status === 'paid') {
          const outcome = await mutateStoreState((state) => {
            const seen = state.processedWebhookIds ?? [];
            if (seen.includes(event.id)) return { status: 'duplicate' as const };
            const order = state.orders.find((o) => o.orderNumber === orderNumber);
            if (!order) return { status: 'not_found' as const };
            const lockedCurrency = order.currency ?? state.settings.currency;
            if (
              session.currency &&
              session.currency.toLowerCase() !== lockedCurrency.toLowerCase()
            ) {
              return { status: 'amount_mismatch' as const };
            }
            const expectedAmount =
              typeof order.expectedMinorAmount === 'number' && order.expectedMinorAmount > 0
                ? order.expectedMinorAmount
                : orderTotalToStripeMinorUnits(
                    order.total,
                    lockedCurrency,
                    state.settings.exchangeRates
                  );
            if (
              typeof session.amount_total !== 'number' ||
              session.amount_total !== expectedAmount
            ) {
              return { status: 'amount_mismatch' as const };
            }
            const transitioned = order.paymentStatus !== 'Paid';
            if (transitioned) {
              order.paymentStatus = 'Paid';
              order.expiresAtIso = undefined;
              order.paymentSessionId = session.id;
              if (order.status === 'Pending payment') {
                order.status = 'Paid';
              }
              order.trackingEvents = [
                {
                  label: `Payment confirmed via Stripe (${session.livemode ? 'Live' : 'Test'} mode)`,
                  timestamp: nowLabel(),
                  location: 'Stripe Checkout',
                },
                ...(order.trackingEvents ?? []),
              ];
              ensureCustomerFromOrder(state, order, {
                reason: 'payment_confirmed',
                notification: {
                  title: `Payment confirmed for Order #${order.orderNumber}`,
                  message: `Your payment via Stripe has been verified and your order is now being prepared.`,
                },
              });
              appendActivity(state, `Stripe verified payment for #${order.orderNumber}`, 'order', 'Stripe Webhook');
            }
            state.processedWebhookIds = [event.id, ...seen].slice(0, 500);
            return {
              status: 'processed' as const,
              transitioned,
              order,
              settings: state.settings,
              templates: state.emailTemplates,
              products: state.products,
            };
          });

          if (outcome.status === 'amount_mismatch') {
            recordSecurityEvent('stripe_webhook_amount_mismatch', req, { eventId: event.id, orderNumber });
            res.status(400).json({ error: 'Stripe payment amount mismatch.' });
            return;
          }

          if (outcome.status === 'processed' && outcome.transitioned && isResendConfigured()) {
            try {
              const rendered = renderTransactionalOrderEmail({
                templateId: 'payment_confirmation',
                templates: outcome.templates,
                settings: outcome.settings,
                products: outcome.products,
                order: outcome.order,
                baseUrl: getAppBaseUrl(req),
              });
              if (rendered.enabled) {
                void sendEmailViaResend({
                  to: outcome.order.email,
                  subject: rendered.subject,
                  html: rendered.html,
                  text: rendered.text,
                  storeName: outcome.settings.storeName,
                  replyTo: outcome.settings.storeEmail,
                });
              }
            } catch {
              // Non-blocking receipt email
            }
          }
        }
      }

      res.json({ received: true });
    }
  );

  // Paystack webhook (HMAC-SHA512 on raw body BEFORE express.json())
  app.post(
    '/api/webhooks/paystack',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req: Request, res: Response) => {
      if (!isPaystackConfigured()) {
        res.status(503).json({ error: 'Paystack webhook is not configured.' });
        return;
      }
      const sig = String(req.headers['x-paystack-signature'] ?? '').trim();
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      if (!sig || !verifyPaystackWebhookSignature(rawBody, sig)) {
        recordSecurityEvent('paystack_webhook_invalid_signature', req);
        res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
        return;
      }

      try {
        const event = JSON.parse(rawBody.toString('utf8')) as {
          event?: string;
          data?: {
            id?: number | string;
            reference?: string;
            status?: string;
            amount?: number;
            currency?: string;
            metadata?: { orderNumber?: string };
          };
        };

        if (event.event === 'charge.success' && event.data?.status === 'success') {
          const eventId = `paystack:${event.data.id ?? event.data.reference ?? ''}`;
          const orderNumber = String(event.data.metadata?.orderNumber ?? '').trim();
          const reference = String(event.data.reference ?? '').trim();
          if (orderNumber && reference) {
            const outcome = await mutateStoreState((state) => {
              const seen = state.processedWebhookIds ?? [];
              if (seen.includes(eventId)) return { status: 'duplicate' as const };
              const order = state.orders.find(
                (o) => o.orderNumber.toLowerCase() === orderNumber.toLowerCase()
              );
              if (!order) return { status: 'not_found' as const };
              const lockedCurrency = order.currency ?? state.settings.currency;
              if (
                event.data?.currency &&
                event.data.currency.toUpperCase() !== lockedCurrency.toUpperCase()
              ) {
                return { status: 'amount_mismatch' as const };
              }
              const expectedAmount =
                typeof order.expectedMinorAmount === 'number' && order.expectedMinorAmount > 0
                  ? order.expectedMinorAmount
                  : orderTotalToPaystackMinorUnits(
                      order.total,
                      lockedCurrency,
                      state.settings.exchangeRates
                    );
              if (
                typeof event.data?.amount !== 'number' ||
                Math.round(event.data.amount) !== Math.round(expectedAmount)
              ) {
                return { status: 'amount_mismatch' as const };
              }
              const transitioned = order.paymentStatus !== 'Paid';
              if (transitioned) {
                order.paymentStatus = 'Paid';
                order.expiresAtIso = undefined;
                order.paymentSessionId = reference;
                if (order.status === 'Pending payment') {
                  order.status = 'Paid';
                }
                order.trackingEvents = [
                  {
                    label: `Payment confirmed via Paystack (${getPaystackMode() === 'live' ? 'Live' : 'Test'} mode)`,
                    timestamp: nowLabel(),
                    location: 'Paystack',
                  },
                  ...(order.trackingEvents ?? []),
                ];
                ensureCustomerFromOrder(state, order, {
                  reason: 'payment_confirmed',
                  notification: {
                    title: `Payment confirmed for Order #${order.orderNumber}`,
                    message: `Your payment via Paystack has been verified and your order is now being prepared.`,
                  },
                });
                appendActivity(state, `Paystack verified payment for #${order.orderNumber}`, 'order', 'Paystack Webhook');
              }
              state.processedWebhookIds = [eventId, ...seen].slice(0, 500);
              return {
                status: 'processed' as const,
                transitioned,
                order,
                settings: state.settings,
                templates: state.emailTemplates,
                products: state.products,
              };
            });

            if (outcome.status === 'amount_mismatch') {
              recordSecurityEvent('paystack_webhook_amount_mismatch', req, { eventId, orderNumber });
              res.status(400).json({ error: 'Paystack payment amount mismatch.' });
              return;
            }

            if (outcome.status === 'processed' && outcome.transitioned && isResendConfigured()) {
              try {
                const rendered = renderTransactionalOrderEmail({
                  templateId: 'payment_confirmation',
                  templates: outcome.templates,
                  settings: outcome.settings,
                  products: outcome.products,
                  order: outcome.order,
                  baseUrl: getAppBaseUrl(req),
                });
                if (rendered.enabled) {
                  void sendEmailViaResend({
                    to: outcome.order.email,
                    subject: rendered.subject,
                    html: rendered.html,
                    text: rendered.text,
                    storeName: outcome.settings.storeName,
                    replyTo: outcome.settings.storeEmail,
                  });
                }
              } catch {
                // Non-blocking receipt email
              }
            }
          }
        }

        res.json({ received: true });
      } catch {
        res.status(400).json({ error: 'Invalid Paystack webhook payload.' });
      }
    }
  );

  // Payment webhook (must use raw body BEFORE express.json())
  app.post(
    '/api/webhooks/payment',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req: Request, res: Response) => {
      const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
      if (!secret) {
        res.status(503).json({ error: 'Payment webhook is not configured.' });
        return;
      }
      const providedSig = String(req.headers['x-webhook-signature'] ?? '').trim();
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      const expectedSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      if (!providedSig || !constantTimeStringEqual(providedSig, expectedSig)) {
        recordSecurityEvent('webhook_invalid_signature', req);
        res.status(401).json({ error: 'Invalid webhook signature.' });
        return;
      }
      try {
        const event = JSON.parse(rawBody.toString('utf8')) as {
          id?: string;
          type?: string;
          orderNumber?: string;
          amount?: number;
        };
        const eventId = String(event.id ?? '').trim();
        const orderNumber = String(event.orderNumber ?? '').trim();
        if (!eventId || !orderNumber || event.type !== 'payment.succeeded') {
          res.status(400).json({ error: 'Unsupported webhook payload.' });
          return;
        }
        const outcome = await mutateStoreState((state) => {
          const seen = state.processedWebhookIds ?? [];
          if (seen.includes(eventId)) return 'duplicate';
          const order = state.orders.find((o) => o.orderNumber === orderNumber);
          if (!order) return 'not_found';
          const expectedCents = Math.round(order.total * 100);
          if (typeof event.amount !== 'number' || Math.round(event.amount) !== expectedCents) {
            return 'amount_mismatch';
          }
          if (order.paymentStatus !== 'Paid') {
            order.paymentStatus = 'Paid';
            if (order.status === 'Pending payment') {
              order.status = 'Paid';
            }
            order.trackingEvents = [
              {
                label: 'Payment verified by provider webhook',
                timestamp: nowLabel(),
                location: 'Online Store',
              },
              ...(order.trackingEvents ?? []),
            ];
            ensureCustomerFromOrder(state, order, {
              reason: 'payment_confirmed',
              notification: {
                title: `Payment confirmed for Order #${order.orderNumber}`,
                message: `Your payment has been verified and your order is now being prepared.`,
              },
            });
            appendActivity(state, `Verified payment for #${order.orderNumber}`, 'order', 'Payment Webhook');
          }
          state.processedWebhookIds = [eventId, ...seen].slice(0, 500);
          return 'processed';
        });
        if (outcome === 'amount_mismatch') {
          recordSecurityEvent('webhook_amount_mismatch', req, { eventId, orderNumber });
          res.status(400).json({ error: 'Payment amount mismatch.' });
          return;
        }
        res.json({ received: true, outcome });
      } catch {
        res.status(400).json({ error: 'Invalid webhook body.' });
      }
    }
  );

  const standardJson = express.json({ limit: '256kb' });
  const adminMediaJson = express.json({ limit: '8mb' });
  const imageSearchJson = express.json({ limit: '6mb' });
  app.use((req, res, next) => {
    if (req.method === 'POST' && req.path === '/api/search/image') {
      imageSearchJson(req, res, next);
      return;
    }
    if (
      (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') &&
      /^\/api\/admin\/(products|collections|lookbooks|brands|blog|pages|exit-popup|email-templates|media)(\/|$)/.test(
        req.path
      ) &&
      req.headers.authorization?.startsWith('Bearer ')
    ) {
      adminMediaJson(req, res, next);
      return;
    }
    standardJson(req, res, next);
  });

  // Rate limiters
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again shortly.' },
  });
  const otpRequestLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 6,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many verification code requests. Please wait before trying again.' },
  });
  const orderLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many order submissions. Please wait a few minutes.' },
  });
  const publicLookupLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again.' },
  });
  const imageSearchLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many visual searches. Please wait a few minutes and try again.' },
  });
  const supportLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many support messages submitted. Please try again shortly.' },
  });
  const analyticsLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Live DB-backed RBAC & Customer session lookup middleware
  const lookupAdminSubject = async (sub: string) => {
    if (sub === 'env-admin' && process.env.ADMIN_PASSCODE?.trim()) {
      return { role: 'Admin' as TeamRole, status: 'Active', tokenVersion: 0 };
    }
    const state = await loadStoreState();
    const member = state.team.find((m) => m.id === sub);
    if (!member) return null;
    return {
      role: normalizeTeamRole(member.role),
      status: member.status,
      tokenVersion: member.tokenVersion ?? 0,
    };
  };
  const lookupCustomerSubject = async (sub: string) => {
    const state = await loadStoreState();
    const cust = state.customers.find((c) => c.id === sub);
    if (!cust) return null;
    return { status: cust.status, tokenVersion: cust.tokenVersion ?? 0 };
  };

  const requireCustomer = createRequireCustomer(lookupCustomerSubject);
  const requireStaff = createRequireAdminRole(lookupAdminSubject, ALL_STAFF_ROLES);
  const requireOwner = createRequireAdminRole(lookupAdminSubject, ['Admin']);
  const requireOrdersRole = createRequireAdminRole(lookupAdminSubject, ['Admin', 'Manager', 'Order Manager']);
  const requireInventoryRole = createRequireAdminRole(lookupAdminSubject, ['Admin', 'Manager', 'Inventory Manager']);
  const requireMarketingRole = createRequireAdminRole(lookupAdminSubject, ['Admin', 'Manager', 'Marketing Manager']);
  const requireEmailsRole = createRequireAdminRole(lookupAdminSubject, [
    'Admin',
    'Manager',
    'Order Manager',
    'Marketing Manager',
  ]);

  const requireMediaRole = createRequireAdminRole(lookupAdminSubject, [
    'Admin',
    'Manager',
    'Inventory Manager',
    'Marketing Manager',
  ]);

  // ==================== PUBLIC HEALTH, SEO & BOOTSTRAP ====================

  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  app.use(
    '/uploads',
    (_req: Request, res: Response, next: express.NextFunction) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(uploadsDir, { index: false, dotfiles: 'ignore', fallthrough: true })
  );

  app.get('/favicon.ico', (_req: Request, res: Response) => {
    res.status(204).end();
  });

  app.get('/robots.txt', (req: Request, res: Response) => {
    let sitemapLine = '';
    try {
      const base = getAppBaseUrl(req);
      sitemapLine = `\nSitemap: ${base}/sitemap.xml`;
    } catch {
      sitemapLine = '';
    }
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /docs\nDisallow: /account\nDisallow: /checkout\nDisallow: /api/${sitemapLine}\n`
    );
  });

  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    try {
      const state = await loadStoreState();
      const base = getAppBaseUrl(req).replace(/\/+$/, '');
      const escapeXml = (s: string) =>
        s
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;');

      const urls = new Set<string>([
        `${base}/`,
        `${base}/shop`,
        `${base}/collections`,
        `${base}/blog`,
      ]);
      for (const p of state.products) {
        if (p.status !== 'Draft' && p.status !== 'Archived') {
          urls.add(`${base}/product/${encodeURIComponent(p.id)}`);
        }
      }
      for (const c of state.collections) {
        if (c.status !== 'Hidden' && c.slug) {
          urls.add(`${base}/collections/${encodeURIComponent(c.slug)}`);
        }
      }
      for (const post of state.blogPosts) {
        if (post.status === 'Published' && post.slug) {
          urls.add(`${base}/blog/${encodeURIComponent(post.slug)}`);
        }
      }
      for (const page of state.storePages) {
        if (page.status === 'Published' && page.slug) {
          urls.add(`${base}/pages/${encodeURIComponent(page.slug)}`);
        }
      }

      const xml =
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        Array.from(urls)
          .map((u) => `  <url><loc>${escapeXml(u)}</loc></url>`)
          .join('\n') +
        `\n</urlset>\n`;
      res.type('application/xml').send(xml);
    } catch {
      res.status(500).type('text/plain').send('Unable to generate sitemap.');
    }
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    if (getDatabaseEngine() === 'supabase') {
      await loadStoreState().catch(() => null);
    }
    const sbStatus = getSupabaseStatus();
    res.json({
      ok: true,
      dbEngine: sbStatus.configured && sbStatus.schemaReady ? 'supabase' : 'local-store',
    });
  });

  app.get('/api/bootstrap', async (_req: Request, res: Response) => {
    try {
      const state = await loadStoreState();
      const activeEngine = getSupabaseStatus().schemaReady ? 'supabase' : 'local-store';
      res.json({
        dbEngine: activeEngine,
        resendConfigured: isResendConfigured(),
        geminiConfigured: isGeminiConfigured(),
        stripeConfigured: isStripeConfigured(),
        stripeMode: getStripeMode(),
        paystackConfigured: isPaystackConfigured(),
        paystackMode: getPaystackMode(),
        products: state.products,
        collections: state.collections,
        lookbooks: state.lookbooks ?? [],
        categories: state.categories,
        featuredBrands: state.featuredBrands,
        blogPosts: state.blogPosts,
        blogCategories: state.blogCategories,
        topUtilityBar: state.topUtilityBar,
        footerConfig: state.footerConfig,
        exitPopupConfig: state.exitPopupConfig,
        storePages: state.storePages,
        couriers: state.couriers,
        settings: state.settings,
        customReviews: state.customReviews,
        activePromoCodes: state.discounts
          .filter((d) => d.active && d.isPublic === true && isDiscountWithinDateWindow(d))
          .map((d) => ({
            code: d.code,
            type: d.type,
            value: d.value,
            minOrder: d.minOrder,
          })),
      });
    } catch {
      res.status(500).json({ error: 'Unable to load storefront state.' });
    }
  });

  // ==================== REAL ANALYTICS EVENTS ====================

  const ALLOWED_ANALYTICS_EVENTS = new Set([
    'visitor',
    'page_view',
    'product_click',
    'add_to_bag',
    'checkout_start',
    'search',
  ]);

  app.post('/api/analytics/event', analyticsLimiter, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      type?: string;
      productId?: string;
      device?: 'mobile' | 'desktop' | 'tablet';
      source?: string;
    };
    const eventType = String(body.type ?? '');
    if (!ALLOWED_ANALYTICS_EVENTS.has(eventType)) {
      res.status(400).json({ error: 'Invalid analytics event type.' });
      return;
    }

    try {
      await mutateStoreState((state) => {
        if (eventType === 'visitor') {
          state.analytics.visitors += 1;
          state.analytics.pageViews += 1;
          if (body.device === 'mobile' || body.device === 'desktop' || body.device === 'tablet') {
            state.analytics.devices[body.device] += 1;
          }
          const srcKey = String(body.source || 'Direct').replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 40) || 'Direct';
          if (
            Object.prototype.hasOwnProperty.call(state.analytics.sources, srcKey) ||
            Object.keys(state.analytics.sources).length < 100
          ) {
            const prevSrc = state.analytics.sources[srcKey] ?? { visitors: 0, clicks: 0 };
            state.analytics.sources[srcKey] = {
              visitors: prevSrc.visitors + 1,
              clicks: prevSrc.clicks,
            };
          }
        } else if (eventType === 'page_view') {
          state.analytics.pageViews += 1;
        } else if (eventType === 'product_click') {
          state.analytics.productClicks += 1;
          if (typeof body.productId === 'string' && body.productId.trim()) {
            const pid = body.productId.trim().slice(0, 64);
            if (state.products.some((p) => p.id === pid)) {
              state.analytics.productClickMap[pid] =
                (state.analytics.productClickMap[pid] ?? 0) + 1;
            }
          }
          const srcKey = String(body.source || 'Direct').replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 40) || 'Direct';
          if (
            Object.prototype.hasOwnProperty.call(state.analytics.sources, srcKey) ||
            Object.keys(state.analytics.sources).length < 100
          ) {
            const prevSrc = state.analytics.sources[srcKey] ?? { visitors: 0, clicks: 0 };
            state.analytics.sources[srcKey] = {
              visitors: prevSrc.visitors,
              clicks: prevSrc.clicks + 1,
            };
          }
        } else if (eventType === 'add_to_bag') {
          state.analytics.addToBagClicks += 1;
        } else if (eventType === 'checkout_start') {
          state.analytics.checkoutStarts += 1;
        } else if (eventType === 'search') {
          state.analytics.searchCount += 1;
        }
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to record event.' });
    }
  });

  // ==================== DISCOUNT VALIDATION & REVIEWS ====================

  app.post('/api/discounts/validate', publicLookupLimiter, async (req: Request, res: Response) => {
    const code = String(req.body?.code ?? '').trim().toUpperCase().slice(0, 40);
    const rawSubtotal = Number(req.body?.subtotal ?? 0);
    const subtotal = Number.isFinite(rawSubtotal) && rawSubtotal >= 0 ? rawSubtotal : -1;
    if (!code) {
      res.status(400).json({ valid: false, error: 'Enter a promo code.' });
      return;
    }
    if (subtotal < 0) {
      res.status(400).json({ valid: false, error: 'Invalid subtotal amount.' });
      return;
    }

    const state = await loadStoreState();
    const matched = state.discounts.find(
      (d) => d.active && d.code.trim().toUpperCase() === code
    );
    if (matched) {
      if (!isDiscountWithinDateWindow(matched)) {
        res.json({ valid: false, error: 'This promo code is not currently active.' });
        return;
      }
      if (matched.usedCount >= matched.usageLimit) {
        res.json({ valid: false, error: 'This promo code has reached its usage limit.' });
        return;
      }
      if (subtotal < matched.minOrder) {
        res.json({
          valid: false,
          error: `Minimum order of ${matched.minOrder} required for ${matched.code}.`,
        });
        return;
      }
      const value = Math.max(0, Number(matched.value) || 0);
      const discountAmount =
        matched.type === 'percent'
          ? subtotal * (Math.min(100, value) / 100)
          : Math.min(subtotal, value);
      res.json({
        valid: true,
        code: matched.code,
        type: matched.type,
        value,
        discountAmount: Number(discountAmount.toFixed(2)),
      });
      return;
    }

    if (
      state.settings.promoCode &&
      state.settings.promoCode.trim().toUpperCase() === code &&
      state.settings.promoDiscountPercent > 0
    ) {
      const pct = Math.min(100, Math.max(0, Number(state.settings.promoDiscountPercent) || 0));
      const discountAmount = subtotal * (pct / 100);
      res.json({
        valid: true,
        code: state.settings.promoCode.trim().toUpperCase(),
        type: 'percent',
        value: pct,
        discountAmount: Number(discountAmount.toFixed(2)),
      });
      return;
    }

    res.json({ valid: false, error: 'Invalid or inactive promo code.' });
  });

  app.post('/api/products/:id/reviews', publicLookupLimiter, async (req: Request, res: Response) => {
    const productId = String(req.params.id ?? '').trim();
    const body = (req.body ?? {}) as Partial<ReviewItem>;
    const author = String(body.author ?? '').trim();
    const title = String(body.title ?? '').trim();
    const comment = String(body.comment ?? '').trim();
    const rawRating = Number(body.rating ?? 5);
    const rating = Number.isFinite(rawRating) ? Math.min(5, Math.max(1, Math.round(rawRating))) : 5;
    if (!productId || !author || !comment) {
      res.status(400).json({ error: 'Author and review comment are required.' });
      return;
    }

    // Only mark review verified when signed-in buyer has a matching order containing this product
    const bearer = extractBearerToken(req);
    const tokenPayload = bearer ? verifyAuthToken(bearer) : null;
    const customerEmail =
      tokenPayload && tokenPayload.kind === 'customer' ? tokenPayload.email.toLowerCase() : null;

    try {
      const result = await mutateStoreState((state) => {
        if (!state.products.some((p) => p.id === productId)) {
          return null;
        }
        const verifiedPurchase = Boolean(
          customerEmail &&
            state.orders.some(
              (o) =>
                o.email.toLowerCase() === customerEmail &&
                o.items.some((it) => it.productId === productId)
            )
        );
        const review: ReviewItem = {
          id: `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          author: author.slice(0, 80),
          rating,
          title: (title || 'Customer Review').slice(0, 120),
          comment: comment.slice(0, 1000),
          fitFeedback:
            body.fitFeedback === 'Runs small' || body.fitFeedback === 'Runs large'
              ? body.fitFeedback
              : 'True to size',
          date: todayLabel(),
          verified: verifiedPurchase,
        };
        const prev = state.customReviews[productId] ?? [];
        state.customReviews[productId] = [review, ...prev].slice(0, 100);
        return { review, reviews: state.customReviews[productId] };
      });
      if (!result) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.status(201).json(result);
    } catch {
      res.status(500).json({ error: 'Unable to submit review.' });
    }
  });

  // ==================== ORDERS & RESEND CONFIRMATION EMAIL ====================

  app.get('/api/orders/track', publicLookupLimiter, async (req: Request, res: Response) => {
    const rawQuery = String(req.query.order ?? '').trim().toLowerCase();
    const emailQuery = String(req.query.email ?? '').trim().toLowerCase();
    if (!rawQuery || !emailQuery || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailQuery)) {
      res.status(400).json({
        error: 'Order or tracking number and matching email address are required.',
      });
      return;
    }

    const normalized = rawQuery.replace(/^#/, '');
    const state = await loadStoreState();
    const match = state.orders.find(
      (o) =>
        (o.orderNumber.toLowerCase() === normalized ||
          (o.trackingNumber && o.trackingNumber.toLowerCase() === normalized)) &&
        o.email.toLowerCase() === emailQuery
    );

    if (!match) {
      res.status(404).json({ error: 'No matching order found.' });
      return;
    }

    // Safe public tracking view (omits street address, phone, email)
    res.json({
      order: {
        orderNumber: match.orderNumber,
        customerFirstName: match.customerName.split(' ')[0] || 'Customer',
        city: match.city,
        deliveryMethod: match.deliveryMethod,
        status: match.status,
        paymentStatus: match.paymentStatus ?? 'Unpaid',
        placedAt: match.placedAt,
        subtotal: match.subtotal,
        discount: match.discount,
        shipping: match.shipping,
        total: match.total,
        courier: match.courier,
        courierId: match.courierId,
        trackingNumber: match.trackingNumber,
        courierTrackingUrl: match.courierTrackingUrl,
        estimatedDelivery: match.estimatedDelivery,
        dispatchNote: match.dispatchNote,
        trackingEvents: match.trackingEvents ?? [],
        items: match.items,
      },
    });
  });

  app.post('/api/orders', orderLimiter, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      customerName?: string;
      email?: string;
      phone?: string;
      address?: string;
      city?: string;
      postalCode?: string;
      courierId?: string;
      paymentMethod?: string;
      promoCode?: string;
      lookbookIds?: string[];
      notes?: string;
      items?: Array<{
        productId: string;
        colourId?: string;
        colourName: string;
        size: string;
        quantity: number;
      }>;
    };

    const customerName = String(body.customerName ?? '').trim().slice(0, 120);
    const email = String(body.email ?? '').trim().toLowerCase().slice(0, 254);
    const address = String(body.address ?? '').trim().slice(0, 300);
    const city = String(body.city ?? '').trim().slice(0, 100);
    const postalCode = String(body.postalCode ?? '').trim().toUpperCase().slice(0, 24);
    const paymentMethod =
      body.paymentMethod === 'card' ||
      body.paymentMethod === 'paypal' ||
      body.paymentMethod === 'bank' ||
      body.paymentMethod === 'paystack'
        ? body.paymentMethod
        : null;
    const requestedItems = Array.isArray(body.items) ? body.items : [];

    if (
      !customerName ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
      !address ||
      !city ||
      !paymentMethod ||
      requestedItems.length === 0 ||
      requestedItems.length > 50
    ) {
      res.status(400).json({ error: 'Please complete all required checkout fields, payment method, and items.' });
      return;
    }

    // Validate positive integer quantities and aggregate duplicate variant lines
    const aggregatedItems = new Map<
      string,
      { productId: string; colourId?: string; colourName: string; size: string; quantity: number }
    >();
    for (const reqItem of requestedItems) {
      const qty = Number(reqItem?.quantity);
      const productId = String(reqItem?.productId ?? '').trim();
      if (!productId || !Number.isInteger(qty) || qty <= 0 || qty > 50) {
        res.status(400).json({ error: 'Each item must have a valid product and quantity (1–50).' });
        return;
      }
      const colourKey = String(reqItem.colourId ?? reqItem.colourName ?? '').trim().toLowerCase();
      const sizeKey = String(reqItem.size ?? '').trim();
      const dedupeKey = `${productId}::${colourKey}::${sizeKey}`;
      const existingLine = aggregatedItems.get(dedupeKey);
      if (existingLine) {
        existingLine.quantity += qty;
      } else {
        aggregatedItems.set(dedupeKey, {
          productId,
          colourId: typeof reqItem.colourId === 'string' ? reqItem.colourId : undefined,
          colourName: String(reqItem.colourName ?? '').trim(),
          size: sizeKey,
          quantity: qty,
        });
      }
    }

    try {
      const result = await mutateStoreState((state) => {
        const lineItems: OrderRecord['items'] = [];
        let subtotal = 0;

        for (const reqItem of aggregatedItems.values()) {
          const prod = state.products.find((p) => p.id === reqItem.productId);
          if (!prod || prod.status === 'Archived' || prod.status === 'Draft') {
            throw new Error(`Product ${reqItem.productId} is no longer available.`);
          }
          const unitPrice = Number(prod.price);
          if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
            throw new Error(`Product ${prod.title} has an invalid price.`);
          }
          const cw =
            prod.colourways.find(
              (c) =>
                c.id === reqItem.colourId ||
                c.name.toLowerCase() === reqItem.colourName.toLowerCase()
            ) ?? prod.colourways[0];

          const available = cw ? getVariantStock(prod, cw.id, reqItem.size) : prod.stock;
          if (available < reqItem.quantity) {
            throw new Error(
              `Only ${available} left for ${prod.title} (${reqItem.size}).`
            );
          }

          subtotal += unitPrice * reqItem.quantity;
          lineItems.push({
            productId: prod.id,
            title: prod.title,
            brand: prod.brand,
            colourName: cw?.name ?? reqItem.colourName,
            size: reqItem.size,
            quantity: reqItem.quantity,
            unitPrice,
            image: cw?.image ?? prod.image,
          });
        }

        // Server-side promo verification (checks active status, date window, minOrder, usageLimit)
        const promoUpper = String(body.promoCode ?? '').trim().toUpperCase();
        let discount = 0;
        if (promoUpper) {
          const matchedDiscount = state.discounts.find(
            (d) =>
              d.active &&
              d.code.trim().toUpperCase() === promoUpper &&
              isDiscountWithinDateWindow(d) &&
              subtotal >= d.minOrder &&
              d.usedCount < d.usageLimit
          );
          if (matchedDiscount) {
            const val = Math.max(0, Number(matchedDiscount.value) || 0);
            discount =
              matchedDiscount.type === 'percent'
                ? subtotal * (Math.min(100, val) / 100)
                : Math.min(subtotal, val);
            matchedDiscount.usedCount += 1;
          } else if (
            state.settings.promoCode &&
            state.settings.promoCode.trim().toUpperCase() === promoUpper &&
            state.settings.promoDiscountPercent > 0
          ) {
            const pct = Math.min(100, Math.max(0, Number(state.settings.promoDiscountPercent) || 0));
            discount = subtotal * (pct / 100);
          }
        }

        // Server-side lookbook bundle discount verification (never trusts client amounts)
        const cartProductIds = new Set(lineItems.map((i) => i.productId));
        let bundleDiscount = 0;
        const requestedLookbookIds = Array.isArray(body.lookbookIds)
          ? Array.from(new Set(body.lookbookIds.map((v) => String(v).trim()).filter(Boolean)))
          : [];
        const lookbooksToCheck = (state.lookbooks ?? []).filter(
          (lb) =>
            lb.status === 'Active' &&
            lb.bundleDiscountPercent > 0 &&
            lb.productIds.length > 0 &&
            (requestedLookbookIds.length === 0 || requestedLookbookIds.includes(lb.id))
        );
        for (const lb of lookbooksToCheck) {
          if (lb.productIds.every((pid) => cartProductIds.has(pid))) {
            const lookSum = lb.productIds.reduce((sum, pid) => {
              const li = lineItems.find((item) => item.productId === pid);
              return sum + (li ? li.unitPrice : 0);
            }, 0);
            const pct = Math.min(50, Math.max(0, Number(lb.bundleDiscountPercent) || 0));
            const candidate = Number((lookSum * (pct / 100)).toFixed(2));
            if (candidate > bundleDiscount) bundleDiscount = candidate;
          }
        }
        discount = Math.min(subtotal, Math.max(discount, bundleDiscount));

        const afterDiscount = Math.max(0, subtotal - discount);
        const activeCouriers = state.couriers.filter((c) => c.active);
        const courier =
          activeCouriers.find((c) => c.id === body.courierId) ??
          activeCouriers.find((c) => c.isDefaultStandard) ??
          activeCouriers[0];

        const isFreeStandard =
          courier && !courier.supportsExpress && afterDiscount >= state.settings.freeDeliveryThreshold;
        const shipping = courier
          ? isFreeStandard
            ? 0
            : Math.max(0, Number(courier.rate) || 0)
          : afterDiscount >= state.settings.freeDeliveryThreshold
            ? 0
            : Math.max(0, Number(state.settings.standardShippingFee) || 0);

        // Enforce enabled payment methods from store settings
        if (paymentMethod === 'card' && state.settings.allowCardPayments === false) {
          throw new Error('Card payments are currently disabled. Choose another payment method.');
        }
        if (paymentMethod === 'paystack' && state.settings.allowPaystack === false) {
          throw new Error('Paystack checkout is currently disabled. Choose another payment method.');
        }
        if (paymentMethod === 'paypal' && state.settings.allowPayPal === false) {
          throw new Error('PayPal checkout is currently disabled. Choose another payment method.');
        }
        if (paymentMethod === 'bank' && state.settings.allowBankTransfer === false) {
          throw new Error('Bank transfer is currently disabled. Choose another payment method.');
        }

        const total = Number((afterDiscount + shipping).toFixed(2));
        const lockedCurrency = state.settings.currency || 'GBP';
        const expectedMinorAmount = orderTotalToStripeMinorUnits(
          total,
          lockedCurrency,
          state.settings.exchangeRates
        );
        const holdMinutes = Math.min(
          1440,
          Math.max(10, Number(state.settings.unpaidOrderHoldMinutes) || 45)
        );
        const hostedCardFlow =
          (paymentMethod === 'card' && isStripeConfigured()) ||
          (paymentMethod === 'paystack' && isPaystackConfigured());
        const createdAtIso = new Date().toISOString();
        const expiresAtIso = hostedCardFlow
          ? new Date(Date.now() + holdMinutes * 60_000).toISOString()
          : undefined;
        const courierCode = courier?.code || 'OVX';
        const trackingNumber = `${courierCode}-${crypto.randomInt(10000000, 99999999)}`;
        const orderNumber = `OV-${crypto.randomInt(10000000, 99999999)}`;
        const carrierUrl = buildCarrierTrackingUrl(courier?.trackingUrlTemplate, trackingNumber);

        // Orders always start Unpaid / Pending payment until confirmed by a signed payment webhook or admin verification
        const order: OrderRecord = {
          orderNumber,
          customerName,
          email,
          phone: body.phone?.trim().slice(0, 40) || undefined,
          address,
          city,
          postalCode,
          deliveryMethod: courier
            ? `${courier.name} — ${courier.serviceLevel} (${courier.etaText})`
            : 'Standard Delivery',
          paymentLabel:
            paymentMethod === 'paystack'
              ? 'Paystack (Card / Bank / Transfer)'
              : paymentMethod === 'paypal'
                ? 'PayPal Checkout'
                : paymentMethod === 'bank'
                  ? 'Bank Transfer'
                  : 'Card Payment',
          paymentMethod,
          paymentStatus: 'Unpaid',
          currency: lockedCurrency,
          expectedMinorAmount,
          createdAtIso,
          expiresAtIso,
          subtotal: Number(subtotal.toFixed(2)),
          discount: Number(discount.toFixed(2)),
          shipping: Number(shipping.toFixed(2)),
          total,
          items: lineItems,
          placedAt: todayLabel(),
          status: 'Pending payment',
          trackingNumber,
          courierId: courier?.id,
          courier: courier?.name ?? 'Standard Courier',
          courierTrackingUrl: carrierUrl ?? undefined,
          estimatedDelivery: courier?.etaText ?? '3–5 working days',
          notes: body.notes?.trim().slice(0, 500) || undefined,
          trackingEvents: [
            {
              label: `Order placed — awaiting payment confirmation (${courier?.name ?? 'Courier'})`,
              timestamp: nowLabel(),
              location: 'Online Store',
            },
          ],
        };

        // Reserve variant & total product stock
        const lowStockTriggered: Array<{ title: string; sku: string; stock: number }> = [];
        const lowThreshold = Math.min(50, Math.max(1, Math.round(Number(state.settings.lowStockThreshold) || 5)));
        const seenLowIds = new Set<string>();
        for (const item of lineItems) {
          const prod = state.products.find((p) => p.id === item.productId);
          if (!prod) continue;
          const prevStock = prod.stock;
          const nextVariantStock = { ...(prod.variantStock ?? {}) };
          const cw =
            prod.colourways.find((c) => c.name.toLowerCase() === item.colourName.toLowerCase()) ??
            prod.colourways[0];
          if (cw) {
            const curr = getVariantStock(prod, cw.id, item.size);
            nextVariantStock[makeVariantKey(cw.id, item.size)] = Math.max(0, curr - item.quantity);
          }
          prod.variantStock = nextVariantStock;
          prod.stock = Math.max(0, prod.stock - item.quantity);
          if (
            state.settings.notifyOnLowStock &&
            !seenLowIds.has(prod.id) &&
            prevStock > lowThreshold &&
            prod.stock <= lowThreshold
          ) {
            seenLowIds.add(prod.id);
            lowStockTriggered.push({
              title: prod.title,
              sku: prod.sku || prod.id,
              stock: prod.stock,
            });
          }
        }

        state.orders = [order, ...state.orders];

        ensureCustomerFromOrder(state, order, {
          reason: 'guest_checkout',
          clearSavedItems: !hostedCardFlow,
          notification: {
            title: `Order #${order.orderNumber} received`,
            message: `Your order has been reserved and is awaiting payment confirmation.`,
          },
        });

        const newDispatches = createOrderDispatches(
          order,
          state.settings,
          'order_confirmed',
          state.emailTemplates
        );
        state.dispatches = [...newDispatches, ...state.dispatches].slice(0, 80);
        appendActivity(
          state,
          `Order #${order.orderNumber} placed (${lineItems.length} item${lineItems.length === 1 ? '' : 's'})`,
          'order',
          customerName
        );

        return {
          order,
          deferEmail: hostedCardFlow,
          settings: state.settings,
          templates: state.emailTemplates,
          products: state.products,
          lowStockTriggered,
          lowThreshold,
        };
      });

      let emailDelivery: {
        sent: boolean;
        provider: 'resend' | 'unconfigured';
        messageId?: string;
        error?: string;
      } = { sent: false, provider: isResendConfigured() ? 'resend' : 'unconfigured' };

      // For Stripe card checkout, defer order_confirmation until Stripe confirms payment
      if (!result.deferEmail) {
        const baseUrl = getAppBaseUrl(req);
        const rendered = renderTransactionalOrderEmail({
          templateId: 'order_confirmation',
          templates: result.templates,
          settings: result.settings,
          products: result.products,
          order: result.order,
          baseUrl,
        });

        if (rendered.enabled) {
          emailDelivery = await sendEmailViaResend({
            to: result.order.email,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
            storeName: result.settings.storeName,
            replyTo: result.settings.storeEmail,
          });
        }
      }

      if (
        result.lowStockTriggered.length > 0 &&
        result.settings.notifyOnLowStock &&
        result.settings.storeEmail &&
        isResendConfigured()
      ) {
        const safeStore = escapeHtmlForEmail(result.settings.storeName || 'OVAII');
        const safeRows = result.lowStockTriggered
          .map(
            (item) =>
              `<li><strong>${escapeHtmlForEmail(item.title)}</strong> (${escapeHtmlForEmail(item.sku)}) — ${item.stock} left</li>`
          )
          .join('');
        void sendEmailViaResend({
          to: result.settings.storeEmail,
          subject: `[Low Stock] ${result.lowStockTriggered.length} item${result.lowStockTriggered.length === 1 ? '' : 's'} at or below ${result.lowThreshold} units`,
          storeName: result.settings.storeName,
          text: `Low stock alert after order #${result.order.orderNumber}:\n${result.lowStockTriggered.map((i) => `- ${i.title} (${i.sku}): ${i.stock} left`).join('\n')}`,
          html: `<div style="font-family:Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;color:#111"><p style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#b45309">${safeStore} · Automatic Inventory Alert</p><h1 style="font-size:20px;margin:8px 0 12px">Low-stock threshold reached (&le; ${result.lowThreshold})</h1><p style="font-size:13px;color:#333">Triggered by order #${escapeHtmlForEmail(result.order.orderNumber)}:</p><ul style="font-size:13px;line-height:1.7;color:#111">${safeRows}</ul></div>`,
        }).catch(() => {});
      }

      res.status(201).json({
        order: result.order,
        emailDelivery,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to place order.',
      });
    }
  });

  // ==================== STRIPE CHECKOUT (TEST / LIVE MODE) ====================

  app.post('/api/payments/stripe/checkout-session', orderLimiter, async (req: Request, res: Response) => {
    if (!isStripeConfigured()) {
      res.status(503).json({
        error: 'Stripe is not configured yet. Add STRIPE_SECRET_KEY (sk_test_...) in Settings -> Secrets.',
      });
      return;
    }
    const orderNumber = String(req.body?.orderNumber ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!orderNumber || !email) {
      res.status(400).json({ error: 'Order number and email are required.' });
      return;
    }

    try {
      const state = await loadStoreState();
      const order = state.orders.find(
        (o) =>
          o.orderNumber.toLowerCase() === orderNumber.toLowerCase() &&
          o.email.toLowerCase() === email
      );
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (order.paymentStatus === 'Paid') {
        res.status(409).json({ error: 'This order is already paid.' });
        return;
      }
      if (order.status === 'Cancelled' || order.stockReleased) {
        res.status(409).json({ error: 'This order hold has expired. Please place a new order.' });
        return;
      }

      const lockedCurrency = order.currency ?? state.settings.currency;
      const session = await createStripeCheckoutSession({
        order,
        currency: lockedCurrency,
        expectedMinorAmount: order.expectedMinorAmount,
        rates: state.settings.exchangeRates,
        storeName: state.settings.storeName,
        baseUrl: getAppBaseUrl(req),
      });

      await mutateStoreState((mutable) => {
        const target = mutable.orders.find(
          (o) => o.orderNumber.toLowerCase() === order.orderNumber.toLowerCase()
        );
        if (target) {
          target.paymentSessionId = session.id;
        }
      });

      res.json({
        url: session.url,
        sessionId: session.id,
        mode: getStripeMode(),
      });
    } catch (err) {
      const classified = classifyStripeError(err, 'Unable to initialize Stripe Checkout right now.');
      res.status(classified.status).json({ error: classified.message });
    }
  });

  app.post('/api/payments/stripe/confirm', publicLookupLimiter, async (req: Request, res: Response) => {
    if (!isStripeConfigured()) {
      res.status(503).json({ error: 'Stripe is not configured.' });
      return;
    }
    const sessionId = String(req.body?.sessionId ?? '').trim();
    const orderNumber = String(req.body?.orderNumber ?? '').trim();
    if (!sessionId.startsWith('cs_') || !orderNumber) {
      res.status(400).json({ error: 'Valid Stripe sessionId and orderNumber are required.' });
      return;
    }

    try {
      const session = await retrieveStripeCheckoutSession(sessionId);
      const metaOrder = String(session.metadata?.orderNumber ?? session.client_reference_id ?? '').trim();
      if (metaOrder.toLowerCase() !== orderNumber.toLowerCase()) {
        recordSecurityEvent('stripe_confirm_order_mismatch', req, { orderNumber, metaOrder });
        res.status(403).json({ error: 'Session does not match this order.' });
        return;
      }
      if (session.payment_status !== 'paid') {
        res.status(402).json({ error: 'Payment has not completed yet.', paymentStatus: session.payment_status });
        return;
      }

      const result = await mutateStoreState((state) => {
        const order = state.orders.find((o) => o.orderNumber.toLowerCase() === orderNumber.toLowerCase());
        if (!order) return null;
        const lockedCurrency = order.currency ?? state.settings.currency;
        if (
          session.currency &&
          session.currency.toLowerCase() !== lockedCurrency.toLowerCase()
        ) {
          throw new Error('AMOUNT_MISMATCH');
        }
        const expectedAmount =
          typeof order.expectedMinorAmount === 'number' && order.expectedMinorAmount > 0
            ? order.expectedMinorAmount
            : orderTotalToStripeMinorUnits(
                order.total,
                lockedCurrency,
                state.settings.exchangeRates
              );
        if (typeof session.amount_total !== 'number' || session.amount_total !== expectedAmount) {
          throw new Error('AMOUNT_MISMATCH');
        }
        const transitioned = order.paymentStatus !== 'Paid';
        if (transitioned) {
          order.paymentStatus = 'Paid';
          order.expiresAtIso = undefined;
          order.paymentSessionId = session.id;
          if (order.status === 'Pending payment') {
            order.status = 'Paid';
          }
          order.trackingEvents = [
            {
              label: `Payment verified via Stripe (${session.livemode ? 'Live' : 'Test'} mode)`,
              timestamp: nowLabel(),
              location: 'Stripe Checkout',
            },
            ...(order.trackingEvents ?? []),
          ];
          ensureCustomerFromOrder(state, order, {
            reason: 'payment_confirmed',
            notification: {
              title: `Payment confirmed for Order #${order.orderNumber}`,
              message: `Your payment via Stripe has been verified and your order is now being prepared.`,
            },
          });
          appendActivity(state, `Stripe confirmed payment for #${order.orderNumber}`, 'order', 'Stripe Checkout');
        }
        return {
          order,
          transitioned,
          settings: state.settings,
          templates: state.emailTemplates,
          products: state.products,
        };
      });

      if (!result) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const resendReady = isResendConfigured();
      let emailDelivery: {
        sent: boolean;
        provider: 'resend' | 'unconfigured';
        error?: string;
      } = { sent: false, provider: resendReady ? 'resend' : 'unconfigured' };

      if (result.transitioned && resendReady) {
        try {
          const rendered = renderTransactionalOrderEmail({
            templateId: 'payment_confirmation',
            templates: result.templates,
            settings: result.settings,
            products: result.products,
            order: result.order,
            baseUrl: getAppBaseUrl(req),
          });
          if (rendered.enabled) {
            const sentResult = await sendEmailViaResend({
              to: result.order.email,
              subject: rendered.subject,
              html: rendered.html,
              text: rendered.text,
              storeName: result.settings.storeName,
              replyTo: result.settings.storeEmail,
            });
            emailDelivery = {
              sent: sentResult.sent,
              provider: sentResult.provider,
              error: sentResult.error,
            };
          }
        } catch {
          // Non-blocking email
        }
      }

      res.json({
        verified: true,
        order: result.order,
        mode: session.livemode ? 'live' : 'test',
        emailDelivery,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'AMOUNT_MISMATCH') {
        recordSecurityEvent('stripe_confirm_amount_mismatch', req, { orderNumber, sessionId });
        res.status(400).json({ error: 'Payment amount does not match order total.' });
        return;
      }
      const classified = classifyStripeError(err, 'Unable to verify Stripe payment status.');
      res.status(classified.status).json({ error: classified.message });
    }
  });

  // ==================== PAYSTACK CHECKOUT (TEST / LIVE MODE) ====================

  app.post('/api/payments/paystack/initialize', orderLimiter, async (req: Request, res: Response) => {
    if (!isPaystackConfigured()) {
      res.status(503).json({
        error: 'Paystack is not configured yet. Add PAYSTACK_SECRET_KEY in Settings -> Secrets.',
      });
      return;
    }
    const orderNumber = String(req.body?.orderNumber ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!orderNumber || !email) {
      res.status(400).json({ error: 'Order number and email are required.' });
      return;
    }

    try {
      const state = await loadStoreState();
      const order = state.orders.find(
        (o) =>
          o.orderNumber.toLowerCase() === orderNumber.toLowerCase() &&
          o.email.toLowerCase() === email
      );
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (order.paymentStatus === 'Paid') {
        res.status(409).json({ error: 'This order is already paid.' });
        return;
      }
      if (order.status === 'Cancelled' || order.stockReleased) {
        res.status(409).json({ error: 'This order hold has expired. Please place a new order.' });
        return;
      }

      const lockedCurrency = order.currency ?? state.settings.currency;
      const expectedMinorAmount =
        typeof order.expectedMinorAmount === 'number' && order.expectedMinorAmount > 0
          ? order.expectedMinorAmount
          : orderTotalToPaystackMinorUnits(
              order.total,
              lockedCurrency,
              state.settings.exchangeRates
            );

      const initialized = await initializePaystackTransaction({
        order,
        currency: lockedCurrency,
        expectedMinorAmount,
        baseUrl: getAppBaseUrl(req),
      });

      await mutateStoreState((mutable) => {
        const target = mutable.orders.find(
          (o) => o.orderNumber.toLowerCase() === order.orderNumber.toLowerCase()
        );
        if (target) {
          target.paymentSessionId = initialized.reference;
        }
      });

      res.json({
        ...initialized,
        mode: getPaystackMode(),
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to initialize Paystack checkout.',
      });
    }
  });

  app.post('/api/payments/paystack/confirm', publicLookupLimiter, async (req: Request, res: Response) => {
    if (!isPaystackConfigured()) {
      res.status(503).json({ error: 'Paystack is not configured.' });
      return;
    }
    const reference = String(req.body?.reference ?? '').trim();
    const orderNumber = String(req.body?.orderNumber ?? '').trim();
    if (!reference || reference.length > 160 || !orderNumber) {
      res.status(400).json({ error: 'Valid Paystack reference and orderNumber are required.' });
      return;
    }

    try {
      const tx = await verifyPaystackTransaction(reference);
      const metaOrder = String(tx.metadata?.orderNumber ?? '').trim();
      if (metaOrder && metaOrder.toLowerCase() !== orderNumber.toLowerCase()) {
        recordSecurityEvent('paystack_confirm_order_mismatch', req, { orderNumber, metaOrder });
        res.status(403).json({ error: 'Payment reference does not match this order.' });
        return;
      }
      if (tx.status !== 'success') {
        res.status(402).json({ error: 'Payment has not completed yet.', paymentStatus: tx.status });
        return;
      }

      const result = await mutateStoreState((state) => {
        const order = state.orders.find((o) => o.orderNumber.toLowerCase() === orderNumber.toLowerCase());
        if (!order) return null;
        const lockedCurrency = order.currency ?? state.settings.currency;
        if (tx.currency && tx.currency.toUpperCase() !== lockedCurrency.toUpperCase()) {
          throw new Error('AMOUNT_MISMATCH');
        }
        const expectedAmount =
          typeof order.expectedMinorAmount === 'number' && order.expectedMinorAmount > 0
            ? order.expectedMinorAmount
            : orderTotalToPaystackMinorUnits(
                order.total,
                lockedCurrency,
                state.settings.exchangeRates
              );
        if (typeof tx.amount !== 'number' || Math.round(tx.amount) !== Math.round(expectedAmount)) {
          throw new Error('AMOUNT_MISMATCH');
        }
        const transitioned = order.paymentStatus !== 'Paid';
        if (transitioned) {
          order.paymentStatus = 'Paid';
          order.expiresAtIso = undefined;
          order.paymentSessionId = tx.reference;
          if (order.status === 'Pending payment') {
            order.status = 'Paid';
          }
          order.trackingEvents = [
            {
              label: `Payment verified via Paystack (${getPaystackMode() === 'live' ? 'Live' : 'Test'} mode)`,
              timestamp: nowLabel(),
              location: 'Paystack',
            },
            ...(order.trackingEvents ?? []),
          ];
          ensureCustomerFromOrder(state, order, {
            reason: 'payment_confirmed',
            notification: {
              title: `Payment confirmed for Order #${order.orderNumber}`,
              message: `Your payment via Paystack has been verified and your order is now being prepared.`,
            },
          });
          appendActivity(state, `Paystack confirmed payment for #${order.orderNumber}`, 'order', 'Paystack Checkout');
        }
        return {
          order,
          transitioned,
          settings: state.settings,
          templates: state.emailTemplates,
          products: state.products,
        };
      });

      if (!result) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const resendReady = isResendConfigured();
      let emailDelivery: {
        sent: boolean;
        provider: 'resend' | 'unconfigured';
        error?: string;
      } = { sent: false, provider: resendReady ? 'resend' : 'unconfigured' };

      if (result.transitioned && resendReady) {
        try {
          const rendered = renderTransactionalOrderEmail({
            templateId: 'payment_confirmation',
            templates: result.templates,
            settings: result.settings,
            products: result.products,
            order: result.order,
            baseUrl: getAppBaseUrl(req),
          });
          if (rendered.enabled) {
            const sentResult = await sendEmailViaResend({
              to: result.order.email,
              subject: rendered.subject,
              html: rendered.html,
              text: rendered.text,
              storeName: result.settings.storeName,
              replyTo: result.settings.storeEmail,
            });
            emailDelivery = {
              sent: sentResult.sent,
              provider: sentResult.provider,
              error: sentResult.error,
            };
          }
        } catch {
          // Non-blocking email
        }
      }

      res.json({
        verified: true,
        order: result.order,
        mode: getPaystackMode(),
        emailDelivery,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'AMOUNT_MISMATCH') {
        recordSecurityEvent('paystack_confirm_amount_mismatch', req, { orderNumber, reference });
        res.status(400).json({ error: 'Payment amount does not match order total.' });
        return;
      }
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to verify Paystack payment.',
      });
    }
  });

  // ==================== CUSTOMER AUTH (EMAIL OTP PRIMARY + BACKUP PASSWORD) ====================

  const MAX_OTP_CHALLENGES = 5000;

  function pruneOtpRecord(
    record: Record<string, { email: string; codeHash: string; name?: string; expiresAt: number; resendAfter: number; attempts: number }>,
    now: number
  ): void {
    for (const [k, v] of Object.entries(record)) {
      if (!v || Number(v.expiresAt) < now) delete record[k];
    }
    const keys = Object.keys(record);
    if (keys.length > MAX_OTP_CHALLENGES) {
      keys
        .sort((a, b) => (record[a]?.expiresAt ?? 0) - (record[b]?.expiresAt ?? 0))
        .slice(0, keys.length - MAX_OTP_CHALLENGES)
        .forEach((k) => delete record[k]);
    }
  }

  app.post('/api/auth/otp/request', otpRequestLimiter, async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const nameInput = String(req.body?.name ?? '').trim().slice(0, 80);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const now = Date.now();
    const state = await loadStoreState();
    if (state.settings.enableEmailOtp === false) {
      res.status(403).json({
        error: 'Email OTP sign-in is currently disabled. Please sign in with your email and password.',
      });
      return;
    }
    const existingChallenge = state.otpChallenges?.[email];
    if (existingChallenge && existingChallenge.resendAfter > now) {
      const waitSec = Math.ceil((existingChallenge.resendAfter - now) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSec}s before requesting another verification code.`,
      });
      return;
    }

    const existingAccount = state.customers.find((c) => c.email.toLowerCase() === email);
    if (existingAccount && existingAccount.status === 'Suspended') {
      res.status(403).json({ error: 'This customer account is suspended.' });
      return;
    }

    if (!isResendConfigured()) {
      res.status(503).json({
        error: 'Email verification delivery is not configured yet. Set RESEND_API_KEY in server environment.',
      });
      return;
    }

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const codeHash = hashOtpCode(email, otpCode);
    await mutateStoreState((mutable) => {
      if (!mutable.otpChallenges || typeof mutable.otpChallenges !== 'object') {
        mutable.otpChallenges = {};
      }
      pruneOtpRecord(mutable.otpChallenges, now);
      mutable.otpChallenges[email] = {
        email,
        codeHash,
        name: nameInput || undefined,
        expiresAt: now + 10 * 60 * 1000,
        resendAfter: now + 45_000,
        attempts: 0,
      };
    });

    const recipientName =
      existingAccount?.name || nameInput || email.split('@')[0] || 'Valued Customer';
    const rendered = renderTransactionalOrderEmail({
      templateId: 'email_verification',
      templates: state.emailTemplates,
      settings: state.settings,
      products: state.products,
      customerName: recipientName,
      customerEmail: email,
      otpCode,
      baseUrl: getAppBaseUrl(req),
    });

    const subject =
      rendered.subject || `Your ${state.settings.storeName || 'OVAII'} sign-in code (${otpCode})`;
    const html =
      rendered.html ||
      `<p>Your verification code is <strong>${otpCode}</strong>. It expires in 10 minutes.</p>`;
    const text =
      rendered.text ||
      `Your ${state.settings.storeName || 'OVAII'} verification code is ${otpCode}. It expires in 10 minutes.`;

    const sent = await sendEmailViaResend({
      to: email,
      subject,
      html,
      text,
      storeName: state.settings.storeName,
      replyTo: state.settings.storeEmail,
    });

    if (!sent.sent) {
      await mutateStoreState((mutable) => {
        if (mutable.otpChallenges) delete mutable.otpChallenges[email];
      });
      res.status(502).json({
        error: sent.error || 'Unable to send verification code email right now.',
      });
      return;
    }

    res.json({
      ok: true,
      requiresName: !existingAccount,
      cooldownSeconds: 45,
    });
  });

  app.post('/api/auth/otp/verify', authLimiter, async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const code = String(req.body?.code ?? '').replace(/\s+/g, '').trim();
    const nameInput = String(req.body?.name ?? '').trim().slice(0, 80);

    if (!email || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter your email and the 6-digit verification code.' });
      return;
    }

    const state = await loadStoreState();
    if (state.settings.enableEmailOtp === false) {
      res.status(403).json({
        error: 'Email OTP sign-in is currently disabled. Please sign in with your email and password.',
      });
      return;
    }

    const candidateHash = hashOtpCode(email, code);
    const verifyResult = await mutateStoreState((mutable) => {
      if (!mutable.otpChallenges || typeof mutable.otpChallenges !== 'object') {
        mutable.otpChallenges = {};
      }
      const challenge = mutable.otpChallenges[email];
      if (!challenge || Date.now() > Number(challenge.expiresAt)) {
        if (challenge) delete mutable.otpChallenges[email];
        return { status: 'expired' as const };
      }
      if (challenge.attempts >= 5) {
        delete mutable.otpChallenges[email];
        return { status: 'max_attempts' as const };
      }
      if (!constantTimeStringEqual(candidateHash, challenge.codeHash)) {
        challenge.attempts += 1;
        return { status: 'invalid' as const, attempts: challenge.attempts };
      }
      delete mutable.otpChallenges[email];
      return { status: 'ok' as const };
    });

    if (verifyResult.status === 'expired') {
      res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      return;
    }
    if (verifyResult.status === 'max_attempts') {
      recordSecurityEvent('otp_max_attempts', req, { email: maskEmailForLog(email) });
      res.status(429).json({ error: 'Too many failed attempts. Please request a new code.' });
      return;
    }
    if (verifyResult.status === 'invalid') {
      recordSecurityEvent('otp_invalid_code', req, {
        email: maskEmailForLog(email),
        attempts: verifyResult.attempts,
      });
      res.status(401).json({ error: 'Invalid verification code.' });
      return;
    }

    try {
      let isNewCustomer = false;
      const accountPayload = await mutateStoreState((state) => {
        const existing = state.customers.find((c) => c.email.toLowerCase() === email);
        if (existing) {
          if (existing.status === 'Suspended') {
            throw new Error('This customer account is suspended.');
          }
          existing.emailVerified = true;
          return {
            payload: buildSafeCustomerAccountPayload(state, existing.id)!,
            tokenVersion: existing.tokenVersion ?? 0,
          };
        }

        isNewCustomer = true;
        const resolvedName =
          nameInput ||
          email
            .split('@')[0]
            .replace(/[._-]+/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase()) ||
          'Customer';

        const existingOrders = state.orders.filter((o) => o.email.toLowerCase() === email);
        const totalSpend = existingOrders.reduce((sum, o) => sum + o.total, 0);
        const account = {
          id: `cust-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          name: resolvedName.slice(0, 80),
          email,
          tier: 'Standard' as const,
          status: 'Active' as const,
          ordersCount: existingOrders.length,
          totalSpend: Number(totalSpend.toFixed(2)),
          joinedAt: todayLabel(),
          preferredDept: 'women' as const,
          preferredSize: 'S - UK 8-10',
          marketingOptIn: true,
          emailVerified: true,
          tokenVersion: 0,
          addresses: [],
          savedIds: [],
          notifications: [],
        };
        state.customers = [account, ...state.customers];
        appendActivity(state, `Customer joined via email verification: ${email}`, 'team', account.name);
        return { payload: buildSafeCustomerAccountPayload(state, account.id)!, tokenVersion: 0 };
      });

      const token = signAuthToken({
        kind: 'customer',
        sub: accountPayload.payload.user.id,
        email: accountPayload.payload.user.email,
        name: accountPayload.payload.user.name,
        ver: accountPayload.tokenVersion,
      });

      if (isNewCustomer) {
        const state = await loadStoreState();
        const welcomeRendered = renderTransactionalOrderEmail({
          templateId: 'welcome',
          templates: state.emailTemplates,
          settings: state.settings,
          products: state.products,
          customerName: accountPayload.payload.user.name,
          customerEmail: accountPayload.payload.user.email,
          baseUrl: getAppBaseUrl(req),
        });
        if (welcomeRendered.enabled && isResendConfigured()) {
          void sendEmailViaResend({
            to: accountPayload.payload.user.email,
            subject: welcomeRendered.subject,
            html: welcomeRendered.html,
            text: welcomeRendered.text,
            storeName: state.settings.storeName,
            replyTo: state.settings.storeEmail,
          });
        }
      }

      res.json({ token, ...accountPayload.payload });
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Unable to complete verification.',
      });
    }
  });

  // Password-only registration is disabled to prevent unverified account/order claiming.
  app.post('/api/auth/register', authLimiter, (_req: Request, res: Response) => {
    res.status(410).json({
      error:
        'Please sign in with email OTP verification first. You can set a backup password inside your account dashboard.',
    });
  });

  app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const state = await loadStoreState();
    const account = state.customers.find((c) => c.email.toLowerCase() === email);
    if (!account || !account.passwordHash) {
      recordSecurityEvent('customer_login_failed', req, { email: maskEmailForLog(email) });
      res.status(401).json({
        error: 'Invalid email or backup password. You can also sign in using your email OTP code.',
      });
      return;
    }
    if (account.status === 'Suspended') {
      recordSecurityEvent('customer_login_suspended', req, { email: maskEmailForLog(email) });
      res.status(403).json({ error: 'This customer account is suspended.' });
      return;
    }

    const ok = await verifyPassword(password, account.passwordHash);
    if (!ok) {
      recordSecurityEvent('customer_login_failed', req, { email: maskEmailForLog(email) });
      res.status(401).json({
        error: 'Invalid email or backup password. You can also sign in using your email OTP code.',
      });
      return;
    }

    const payload = buildSafeCustomerAccountPayload(state, account.id)!;
    const token = signAuthToken({
      kind: 'customer',
      sub: account.id,
      email: account.email,
      name: account.name,
      ver: account.tokenVersion ?? 0,
    });
    res.json({ token, ...payload });
  });

  app.get('/api/auth/me', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const state = await loadStoreState();
    const payload = buildSafeCustomerAccountPayload(state, req.authUser!.sub);
    if (!payload) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json(payload);
  });

  app.patch('/api/account/profile', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const patch = (req.body ?? {}) as Record<string, unknown>;
    const updated = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      if (typeof patch.name === 'string' && patch.name.trim()) cust.name = patch.name.trim();
      if (typeof patch.phone === 'string') cust.phone = patch.phone.trim();
      if (typeof patch.address === 'string') cust.address = patch.address.trim();
      if (typeof patch.city === 'string') cust.city = patch.city.trim();
      if (typeof patch.postalCode === 'string') cust.postalCode = patch.postalCode.trim();
      if (patch.preferredDept === 'women' || patch.preferredDept === 'men') {
        cust.preferredDept = patch.preferredDept;
      }
      if (typeof patch.preferredSize === 'string') cust.preferredSize = patch.preferredSize;
      if (typeof patch.marketingOptIn === 'boolean') cust.marketingOptIn = patch.marketingOptIn;
      return buildSafeCustomerAccountPayload(state, cust.id)!;
    });
    res.json(updated);
  });

  app.post('/api/account/password', requireCustomer, authLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'Backup password must be between 8 and 128 characters.' });
      return;
    }

    try {
      const state = await loadStoreState();
      const existing = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!existing) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      if (existing.passwordHash) {
        if (!currentPassword) {
          res.status(400).json({ error: 'Enter your current backup password to change it.' });
          return;
        }
        const matches = await verifyPassword(currentPassword, existing.passwordHash);
        if (!matches) {
          recordSecurityEvent('customer_password_change_failed', req, { sub: existing.id });
          res.status(401).json({ error: 'Current backup password is incorrect.' });
          return;
        }
      }

      const nextHash = await hashPassword(newPassword);
      const updatedInfo = await mutateStoreState((mutable) => {
        const cust = mutable.customers.find((c) => c.id === req.authUser!.sub);
        if (!cust) throw new Error('Account not found.');
        cust.passwordHash = nextHash;
        cust.tokenVersion = (cust.tokenVersion ?? 0) + 1;
        return {
          id: cust.id,
          email: cust.email,
          name: cust.name,
          tokenVersion: cust.tokenVersion,
        };
      });

      recordSecurityEvent('customer_password_changed', req, { sub: updatedInfo.id });
      const refreshedToken = signAuthToken({
        kind: 'customer',
        sub: updatedInfo.id,
        email: updatedInfo.email,
        name: updatedInfo.name,
        ver: updatedInfo.tokenVersion,
      });

      res.json({ ok: true, hasPassword: true, token: refreshedToken });
    } catch {
      res.status(500).json({ error: 'Unable to save backup password.' });
    }
  });

  const ADDRESS_FIELDS: ReadonlyArray<keyof CustomerAddress> = [
    'fullName',
    'phone',
    'street',
    'city',
    'state',
    'country',
    'postalCode',
    'instructions',
    'isDefault',
  ];

  app.post('/api/account/addresses', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const safeFields = pickAllowedFields<CustomerAddress>(req.body, ADDRESS_FIELDS);
    const updated = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      const addr: CustomerAddress = {
        id: `addr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        fullName: String(safeFields.fullName ?? cust.name).slice(0, 120),
        phone: String(safeFields.phone ?? '').slice(0, 40),
        street: String(safeFields.street ?? '').slice(0, 200),
        city: String(safeFields.city ?? '').slice(0, 100),
        state: String(safeFields.state ?? '').slice(0, 100),
        country: String(safeFields.country ?? 'United Kingdom').slice(0, 80),
        postalCode: safeFields.postalCode ? String(safeFields.postalCode).slice(0, 24) : undefined,
        instructions: safeFields.instructions ? String(safeFields.instructions).slice(0, 300) : undefined,
        isDefault: Boolean(safeFields.isDefault),
      };
      if (addr.isDefault) {
        cust.addresses = cust.addresses.map((a) => ({ ...a, isDefault: false }));
      }
      cust.addresses = [addr, ...cust.addresses].slice(0, 20);
      return cust.addresses;
    });
    res.status(201).json({ addresses: updated });
  });

  app.patch('/api/account/addresses/:id', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const addrId = req.params.id;
    const safePatch = pickAllowedFields<CustomerAddress>(req.body, ADDRESS_FIELDS);
    const updated = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      cust.addresses = cust.addresses.map((a) => (a.id === addrId ? { ...a, ...safePatch, id: a.id } : a));
      return cust.addresses;
    });
    res.json({ addresses: updated });
  });

  app.delete('/api/account/addresses/:id', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const addrId = req.params.id;
    const updated = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      const next = cust.addresses.filter((a) => a.id !== addrId);
      if (next.length > 0 && !next.some((a) => a.isDefault)) {
        next[0] = { ...next[0], isDefault: true };
      }
      cust.addresses = next;
      return cust.addresses;
    });
    res.json({ addresses: updated });
  });

  app.post('/api/account/addresses/:id/default', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const addrId = req.params.id;
    const updated = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      cust.addresses = cust.addresses.map((a) => ({ ...a, isDefault: a.id === addrId }));
      return cust.addresses;
    });
    res.json({ addresses: updated });
  });

  app.post('/api/account/returns', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const orderNumber = String(raw.orderNumber ?? '').trim().replace(/^#/, '');
    const productId = String(raw.productId ?? '').trim();
    const reason = String(raw.reason ?? '').trim().slice(0, 300);
    if (!orderNumber || !reason) {
      res.status(400).json({ error: 'Order number and return reason are required.' });
      return;
    }

    try {
      const updated = await mutateStoreState((state) => {
        const cust = state.customers.find((c) => c.id === req.authUser!.sub);
        if (!cust) throw new Error('Account not found.');
        const ownedOrder = state.orders.find(
          (o) =>
            o.orderNumber.toLowerCase() === orderNumber.toLowerCase() &&
            o.email.toLowerCase() === cust.email.toLowerCase()
        );
        if (!ownedOrder) {
          throw new Error('Order not found for this account.');
        }
        const matchedItem = productId
          ? ownedOrder.items.find((it) => it.productId === productId)
          : ownedOrder.items[0];
        const ret: ReturnRequest = {
          id: `RET-${crypto.randomInt(100000, 999999)}`,
          orderNumber: ownedOrder.orderNumber,
          productId: matchedItem?.productId ?? productId,
          productTitle: String(matchedItem?.title ?? raw.productTitle ?? 'Order item').slice(0, 140),
          productImage: matchedItem?.image ?? ownedOrder.items[0]?.image ?? { src: '' },
          type: raw.type === 'Exchange' ? 'Exchange' : 'Return',
          reason,
          notes: raw.notes ? String(raw.notes).trim().slice(0, 1000) : undefined,
          photoUrl: sanitizeExternalUrl(typeof raw.photoUrl === 'string' ? raw.photoUrl : undefined),
          customerName: cust.name,
          email: cust.email,
          status: 'Pending',
          requestedAt: todayLabel(),
        };
        state.returns = [ret, ...state.returns];
        cust.notifications = [
          {
            id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            title: `${ret.type} request #${ret.id} submitted`,
            message: `We received your ${ret.type.toLowerCase()} request for Order #${ret.orderNumber}.`,
            type: 'return',
            timestamp: nowLabel(),
            read: false,
          },
          ...cust.notifications,
        ];
        appendActivity(state, `Submitted ${ret.type} request ${ret.id} (#${ret.orderNumber})`, 'order', cust.name);
        return {
          ret,
          returns: state.returns.filter((r) => r.email.toLowerCase() === cust.email.toLowerCase()),
          notifications: cust.notifications,
          templates: state.emailTemplates,
          settings: state.settings,
          products: state.products,
        };
      });

      const rendered = renderTransactionalOrderEmail({
        templateId: 'return_received',
        templates: updated.templates,
        settings: updated.settings,
        products: updated.products,
        returnRequest: updated.ret,
        customerName: updated.ret.customerName,
        customerEmail: updated.ret.email,
        baseUrl: getAppBaseUrl(req),
      });
      if (rendered.enabled && isResendConfigured()) {
        void sendEmailViaResend({
          to: updated.ret.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          storeName: updated.settings.storeName,
          replyTo: updated.settings.storeEmail,
        });
      }

      res.status(201).json({
        ret: updated.ret,
        returns: updated.returns,
        notifications: updated.notifications,
      });
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Unable to submit return request.',
      });
    }
  });

  app.patch('/api/account/orders/:orderNumber/address', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const orderNumber = String(req.params.orderNumber ?? '').trim();
    const address = String(req.body?.address ?? '').trim().slice(0, 300);
    const city = String(req.body?.city ?? '').trim().slice(0, 100);
    const postalCode = String(req.body?.postalCode ?? '').trim().toUpperCase().slice(0, 24);
    const hasNotes = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'notes');
    const notes = hasNotes ? String(req.body?.notes ?? '').trim().slice(0, 500) : undefined;

    if (address.length < 3 || city.length < 2 || postalCode.length < 2) {
      res.status(400).json({ error: 'Please provide a valid street address, city, and postal code.' });
      return;
    }

    const result = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) return { status: 404 as const, error: 'Account not found.' };
      const order = state.orders.find(
        (o) =>
          o.orderNumber.toLowerCase() === orderNumber.toLowerCase() &&
          o.email.toLowerCase() === cust.email.toLowerCase()
      );
      if (!order) return { status: 404 as const, error: 'Order not found for this account.' };

      const norm = normalizeOrderStatus(order.status);
      if (norm !== 'Pending payment' && norm !== 'Processing') {
        return {
          status: 409 as const,
          error: `Order #${order.orderNumber} is already ${norm} and cannot have its address edited.`,
        };
      }

      order.address = address;
      order.city = city;
      order.postalCode = postalCode;
      if (hasNotes) {
        order.notes = notes || undefined;
      }
      order.trackingEvents = [
        {
          label: 'Delivery address updated by customer',
          timestamp: nowLabel(),
          location: 'Account Portal',
        },
        ...(order.trackingEvents ?? []),
      ];
      appendActivity(
        state,
        `Customer updated delivery address on Order #${order.orderNumber}`,
        'order',
        cust.name
      );
      return { status: 200 as const, order };
    });

    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ order: sanitizeOrderForCustomer(result.order) });
  });

  app.post('/api/account/orders/:orderNumber/cancel', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const orderNumber = String(req.params.orderNumber ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim().slice(0, 200);

    const result = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) return { status: 404 as const, error: 'Account not found.' };
      const order = state.orders.find(
        (o) =>
          o.orderNumber.toLowerCase() === orderNumber.toLowerCase() &&
          o.email.toLowerCase() === cust.email.toLowerCase()
      );
      if (!order) return { status: 404 as const, error: 'Order not found for this account.' };

      const norm = normalizeOrderStatus(order.status);
      if (norm !== 'Pending payment' && norm !== 'Processing') {
        return {
          status: 409 as const,
          error: `Order #${order.orderNumber} is already ${norm}. Please request a return once delivered.`,
        };
      }

      if (!order.stockReleased) {
        for (const item of order.items) {
          const prod = state.products.find((p) => p.id === item.productId);
          if (!prod) continue;
          const nextVariantStock = { ...(prod.variantStock ?? {}) };
          const cw =
            prod.colourways.find((c) => c.name.toLowerCase() === item.colourName.toLowerCase()) ??
            prod.colourways[0];
          if (cw) {
            const curr = getVariantStock(prod, cw.id, item.size);
            nextVariantStock[makeVariantKey(cw.id, item.size)] = curr + item.quantity;
          }
          prod.variantStock = nextVariantStock;
          prod.stock = Math.max(0, prod.stock) + item.quantity;
        }
        order.stockReleased = true;
      }

      order.status = 'Cancelled';
      if (order.paymentStatus === 'Paid') {
        order.paymentStatus = 'Refunded';
      }
      order.trackingEvents = [
        {
          label: reason
            ? `Order cancelled by customer before dispatch (${reason})`
            : 'Order cancelled by customer before dispatch',
          timestamp: nowLabel(),
          location: 'Account Portal',
        },
        ...(order.trackingEvents ?? []),
      ];

      cust.notifications = [
        {
          id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          title: `Order #${order.orderNumber} cancelled`,
          message:
            order.paymentStatus === 'Refunded'
              ? 'Your order was cancelled before dispatch and marked for refund.'
              : 'Your order reservation has been cancelled before dispatch.',
          type: 'order' as const,
          timestamp: nowLabel(),
          read: false,
        },
        ...(Array.isArray(cust.notifications) ? cust.notifications : []),
      ].slice(0, 50);

      const newDispatches = createOrderDispatches(
        order,
        state.settings,
        'status_update',
        state.emailTemplates
      );
      state.dispatches = [...newDispatches, ...state.dispatches].slice(0, 80);
      appendActivity(state, `Customer cancelled Order #${order.orderNumber} before dispatch`, 'order', cust.name);

      return {
        status: 200 as const,
        order,
        notifications: cust.notifications,
        settings: state.settings,
        templates: state.emailTemplates,
        products: state.products,
      };
    });

    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const rendered = renderTransactionalOrderEmail({
      templateId: 'order_cancelled',
      templates: result.templates,
      settings: result.settings,
      products: result.products,
      order: result.order,
      baseUrl: getAppBaseUrl(req),
    });
    if (rendered.enabled && isResendConfigured()) {
      void sendEmailViaResend({
        to: result.order.email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        storeName: result.settings.storeName,
        replyTo: result.settings.storeEmail,
      });
    }

    res.json({
      order: sanitizeOrderForCustomer(result.order),
      notifications: result.notifications,
    });
  });

  app.post('/api/account/notifications/read', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const id = typeof req.body?.id === 'string' ? req.body.id : null;
    const notifications = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      cust.notifications = cust.notifications.map((n) =>
        id ? (n.id === id ? { ...n, read: true } : n) : { ...n, read: true }
      );
      return cust.notifications;
    });
    res.json({ notifications });
  });

  app.put('/api/account/saved', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const rawIds = Array.isArray(req.body?.savedIds) ? req.body.savedIds : null;
    if (!rawIds) {
      res.status(400).json({ error: 'savedIds array is required.' });
      return;
    }
    const savedIds = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      const validIds = new Set(state.products.map((p) => p.id));
      const deduped: string[] = [];
      for (const item of rawIds) {
        if (typeof item !== 'string') continue;
        const clean = item.trim();
        if (validIds.has(clean) && !deduped.includes(clean)) {
          deduped.push(clean);
        }
        if (deduped.length >= 200) break;
      }
      cust.savedIds = deduped;
      return deduped;
    });
    res.json({ savedIds });
  });

  // ==================== ADMIN AUTH & FIRST-RUN CLAIM ====================

  app.get('/api/admin/auth/status', async (_req: Request, res: Response) => {
    try {
      const state = await loadStoreState();
      const passcodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
      const hasOwnerHash = Boolean(state.adminOwnerPasswordHash);
      res.json({
        passcodeConfigured,
        needsSetup: !passcodeConfigured && !hasOwnerHash && state.team.length === 0,
        hasTeamMembers: state.team.length > 0,
      });
    } catch {
      res.status(500).json({ error: 'Unable to verify admin auth status.' });
    }
  });

  app.post('/api/admin/auth/claim', authLimiter, async (req: Request, res: Response) => {
    const passcodeEnv = process.env.ADMIN_PASSCODE?.trim();
    if (passcodeEnv) {
      res.status(403).json({
        error: 'ADMIN_PASSCODE is already configured on the server. Use Admin Sign In.',
      });
      return;
    }

    const name = String(req.body?.name ?? '').trim().slice(0, 80);
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const password = String(req.body?.password ?? '');
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || password.length < 8 || password.length > 128) {
      res.status(400).json({
        error: 'Provide full name, valid email, and a password of 8–128 characters.',
      });
      return;
    }

    try {
      const passwordHash = await hashPassword(password);
      const claimed = await mutateStoreState((state) => {
        if (state.adminOwnerPasswordHash || state.team.length > 0) {
          throw new Error('An admin account has already been configured. Please sign in.');
        }
        state.adminOwnerPasswordHash = passwordHash;
        const adminAccount = {
          id: `tm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          name,
          email,
          role: 'Admin' as const,
          status: 'Active' as const,
          joinedAt: todayLabel(),
          lastActive: 'Online now',
          permissionsNote: 'Primary Administrator — full administrative access',
          passwordHash,
          tokenVersion: 0,
        };
        state.team = [adminAccount];
        appendActivity(state, `Created initial Admin account (${email})`, 'team', name);
        return sanitizeTeamForApi(adminAccount);
      });

      recordSecurityEvent('admin_owner_claimed', req, { email: maskEmailForLog(email) });
      const token = signAuthToken({
        kind: 'admin',
        sub: claimed.id,
        email: claimed.email,
        name: claimed.name,
        role: claimed.role,
        ver: 0,
      });

      res.status(201).json({
        token,
        session: { email: claimed.email, name: claimed.name, role: claimed.role },
      });
    } catch (err) {
      res.status(409).json({
        error: err instanceof Error ? err.message : 'Unable to claim admin account.',
      });
    }
  });

  app.post('/api/admin/auth/login', authLimiter, async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Staff email and password are required.' });
      return;
    }

    const state = await loadStoreState();
    const passcodeEnv = process.env.ADMIN_PASSCODE?.trim();

    if (passcodeEnv) {
      if (!constantTimeStringEqual(password, passcodeEnv)) {
        recordSecurityEvent('admin_login_failed', req, { email: maskEmailForLog(email) });
        res.status(401).json({ error: 'Invalid admin credentials.' });
        return;
      }
      const member = state.team.find((m) => m.email.toLowerCase() === email);
      if (state.team.length > 0 && !member) {
        recordSecurityEvent('admin_login_unlisted_email', req, { email: maskEmailForLog(email) });
        res.status(403).json({ error: 'No active team member matches this email.' });
        return;
      }
      if (member && member.status === 'Suspended') {
        recordSecurityEvent('admin_login_suspended', req, { email: maskEmailForLog(email) });
        res.status(403).json({ error: 'This team account is suspended.' });
        return;
      }
      const session = {
        email,
        name: member?.name ?? email.split('@')[0] ?? 'Store Admin',
        role: normalizeTeamRole(member?.role ?? 'Admin'),
      };
      const token = signAuthToken({
        kind: 'admin',
        sub: member?.id ?? 'env-admin',
        email: session.email,
        name: session.name,
        role: session.role,
        ver: member?.tokenVersion ?? 0,
      });
      res.json({ token, session });
      return;
    }

    const member = state.team.find((m) => m.email.toLowerCase() === email);
    if (!member) {
      recordSecurityEvent('admin_login_failed', req, { email: maskEmailForLog(email) });
      res.status(401).json({ error: 'Invalid staff email or password.' });
      return;
    }
    if (member.status === 'Suspended') {
      recordSecurityEvent('admin_login_suspended', req, { email: maskEmailForLog(email) });
      res.status(403).json({ error: 'This team account is suspended.' });
      return;
    }
    const hashToCheck = member.passwordHash ?? state.adminOwnerPasswordHash;
    if (!hashToCheck || !(await verifyPassword(password, hashToCheck))) {
      recordSecurityEvent('admin_login_failed', req, { email: maskEmailForLog(email) });
      res.status(401).json({ error: 'Invalid staff email or password.' });
      return;
    }

    const role = normalizeTeamRole(member.role);
    const token = signAuthToken({
      kind: 'admin',
      sub: member.id,
      email: member.email,
      name: member.name,
      role,
      ver: member.tokenVersion ?? 0,
    });
    res.json({
      token,
      session: { email: member.email, name: member.name, role },
    });
  });

  // ==================== PROTECTED ADMIN APIs (LIVE RBAC ENFORCED) ====================

  app.get('/api/admin/docs', requireStaff, async (_req: AuthenticatedRequest, res: Response) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const state = await loadStoreState();
      if (typeof state.teamDocsMarkdown === 'string' && state.teamDocsMarkdown.trim().length > 0) {
        res.json({
          title: 'OVAII Owner & Team Handbook',
          updatedAt: state.teamDocsUpdatedAt || new Date().toISOString(),
          markdown: state.teamDocsMarkdown,
        });
        return;
      }
      const rootDir = path.resolve(process.cwd());
      const docPath = path.resolve(rootDir, 'HANDOVER.md');
      if (!docPath.startsWith(rootDir + path.sep) || !fs.existsSync(docPath)) {
        res.status(404).json({ error: 'Handover documentation file not found.' });
        return;
      }
      const stat = fs.statSync(docPath);
      const markdown = fs.readFileSync(docPath, 'utf8');
      res.json({
        title: 'OVAII Owner & Team Handbook',
        updatedAt: stat.mtime.toISOString(),
        markdown,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load handover documentation.' });
    }
  });

  app.put('/api/admin/docs', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'private, no-store');
    const rawMarkdown = typeof req.body?.markdown === 'string' ? req.body.markdown : '';
    if (!rawMarkdown.trim() || rawMarkdown.length > 200_000) {
      res.status(400).json({ error: 'Handbook content must be between 1 and 200,000 characters.' });
      return;
    }
    const updatedAt = new Date().toISOString();
    try {
      await mutateStoreState((state) => {
        state.teamDocsMarkdown = rawMarkdown;
        state.teamDocsUpdatedAt = updatedAt;
        appendActivity(state, 'Updated private team handbook (/docs)', 'settings', req.authUser!.name);
        return true;
      });
      // Best-effort sync to HANDOVER.md inside workspace root
      try {
        const rootDir = path.resolve(process.cwd());
        const docPath = path.resolve(rootDir, 'HANDOVER.md');
        if (docPath.startsWith(rootDir + path.sep)) {
          fs.writeFileSync(docPath, rawMarkdown, 'utf8');
        }
      } catch {
        // Store state remains source of truth on read-only filesystems
      }
      res.json({ ok: true, updatedAt, markdown: rawMarkdown });
    } catch {
      res.status(500).json({ error: 'Unable to save handbook changes.' });
    }
  });

  // Admin Restock Alerts (demand list)
  app.get('/api/admin/restock-alerts', requireInventoryRole, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await loadStoreState();
      const alerts = [...(state.restockAlerts ?? [])].sort((a, b) =>
        String(b.createdAtIso).localeCompare(String(a.createdAtIso))
      );
      res.json({ alerts });
    } catch {
      res.status(500).json({ error: 'Unable to load restock alerts.' });
    }
  });

  app.patch('/api/admin/restock-alerts/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const notified = Boolean(req.body?.notified);
    try {
      const updated = await mutateStoreState((state) => {
        const alerts = state.restockAlerts ?? [];
        const target = alerts.find((a) => a.id === id);
        if (!target) return null;
        target.notified = notified;
        target.notifiedAtIso = notified ? new Date().toISOString() : undefined;
        state.restockAlerts = [...alerts];
        return target;
      });
      if (!updated) {
        res.status(404).json({ error: 'Restock alert not found.' });
        return;
      }
      res.json({ alert: updated });
    } catch {
      res.status(500).json({ error: 'Unable to update restock alert.' });
    }
  });

  app.delete('/api/admin/restock-alerts/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    try {
      await mutateStoreState((state) => {
        state.restockAlerts = (state.restockAlerts ?? []).filter((a) => a.id !== id);
        return true;
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to delete restock alert.' });
    }
  });

  // Admin Review Moderation
  app.get('/api/admin/reviews', requireInventoryRole, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await loadStoreState();
      const productMap = new Map(state.products.map((p) => [p.id, p.title]));
      const flat = Object.entries(state.customReviews ?? {}).flatMap(([productId, list]) =>
        (Array.isArray(list) ? list : []).map((r) => ({
          ...r,
          productId,
          productTitle: productMap.get(productId) ?? productId,
        }))
      );
      res.json({ reviews: flat });
    } catch {
      res.status(500).json({ error: 'Unable to load customer reviews.' });
    }
  });

  app.delete('/api/admin/reviews/:productId/:reviewId', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const productId = String(req.params.productId ?? '').trim();
    const reviewId = String(req.params.reviewId ?? '').trim();
    if (!productId || !reviewId) {
      res.status(400).json({ error: 'Product ID and review ID are required.' });
      return;
    }
    try {
      const remaining = await mutateStoreState((state) => {
        const list = state.customReviews[productId] ?? [];
        const next = list.filter((r) => r.id !== reviewId);
        state.customReviews[productId] = next;
        if (next.length !== list.length) {
          appendActivity(
            state,
            `Moderated review on product ${productId}`,
            'product',
            req.authUser!.name
          );
        }
        return next;
      });
      res.json({ ok: true, reviews: remaining });
    } catch {
      res.status(500).json({ error: 'Unable to delete review.' });
    }
  });

  // ==================== ADMIN CRM (SEGMENTS, 360° TIMELINE, TAGS, NOTES, FOLLOW-UPS, QUICK EMAIL) ====================

  function escapeEmailHtml(input: string): string {
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildCrmCustomerSummary(
    cust: Awaited<ReturnType<typeof loadStoreState>>['customers'][number],
    state: Awaited<ReturnType<typeof loadStoreState>>
  ): CrmCustomerSummary {
    const emailLower = (cust.email ?? '').trim().toLowerCase();
    const phoneDigits = normalizePhoneDigits(cust.phone);
    const matchingOrders = state.orders.filter((o) => orderMatchesCustomer(o, emailLower, phoneDigits));
    const ordersCount = matchingOrders.length > 0 ? matchingOrders.length : cust.ordersCount ?? 0;
    const totalSpend =
      matchingOrders.length > 0
        ? matchingOrders.reduce((s, o) => s + (Number(o.total) || 0), 0)
        : Number(cust.totalSpend) || 0;
    const avgOrderValue = ordersCount > 0 ? totalSpend / ordersCount : 0;

    let latestTs = 0;
    let lastOrderAtIso: string | undefined;
    for (const o of matchingOrders) {
      const parsed = Date.parse(o.createdAtIso || o.placedAt || '');
      if (Number.isFinite(parsed) && parsed > latestTs) {
        latestTs = parsed;
        lastOrderAtIso = o.createdAtIso || new Date(parsed).toISOString();
      }
    }
    const daysSinceLastOrder =
      latestTs > 0 ? Math.max(0, Math.floor((Date.now() - latestTs) / 86_400_000)) : undefined;

    const segments: CrmSegmentId[] = [];
    if (cust.tier === 'VIP' || ordersCount >= 3 || totalSpend >= 250) {
      segments.push('vip');
    }
    if (ordersCount >= 2) {
      segments.push('repeat');
    }
    if (ordersCount === 1) {
      segments.push('first_time');
    }
    if (ordersCount >= 1 && typeof daysSinceLastOrder === 'number' && daysSinceLastOrder >= 60) {
      segments.push('at_risk');
    }

    const openTasksCount = (state.crmTasks ?? []).filter(
      (t) => t.customerId === cust.id && !t.done
    ).length;

    return {
      id: cust.id,
      name: cust.name,
      email: cust.email,
      phone: cust.phone,
      tier: cust.tier,
      status: cust.status,
      ordersCount,
      totalSpend: Number(totalSpend.toFixed(2)),
      avgOrderValue: Number(avgOrderValue.toFixed(2)),
      joinedAt: cust.joinedAt,
      lastOrderAtIso,
      daysSinceLastOrder,
      preferredDept: cust.preferredDept,
      emailVerified: cust.emailVerified,
      crmTags: Array.isArray(cust.crmTags) ? cust.crmTags : [],
      notes: cust.notes ?? '',
      segments,
      openTasksCount,
    };
  }

  app.get('/api/admin/crm/overview', requireOrdersRole, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await loadStoreState();
      const customers = state.customers.map((c) => buildCrmCustomerSummary(c, state));

      const customerEmailsWithOrders = new Set(
        customers.filter((c) => c.ordersCount > 0 && c.email).map((c) => c.email.toLowerCase())
      );

      const leadMap = new Map<string, CrmHighIntentLead>();
      const addLead = (
        emailRaw: string,
        source: 'newsletter' | 'abandoned_cart' | 'restock_alert',
        dateStr: string
      ) => {
        const email = emailRaw.trim().toLowerCase();
        if (!email || !email.includes('@') || customerEmailsWithOrders.has(email)) return;
        const existing = leadMap.get(email);
        if (existing) {
          if (!existing.sources.includes(source)) existing.sources.push(source);
          if (dateStr && (!existing.lastActivityAt || dateStr > existing.lastActivityAt)) {
            existing.lastActivityAt = dateStr;
          }
        } else {
          leadMap.set(email, {
            id: `lead-${email}`,
            email,
            sources: [source],
            lastActivityAt: dateStr || '',
          });
        }
      };

      for (const sub of state.newsletterSubscribers ?? []) {
        if (sub.status === 'Active') addLead(sub.email, 'newsletter', sub.subscribedAt);
      }
      for (const cart of state.abandonedCarts ?? []) {
        addLead(cart.email, 'abandoned_cart', cart.leftAtIso || cart.leftAt);
      }
      for (const alert of state.restockAlerts ?? []) {
        addLead(alert.email, 'restock_alert', alert.createdAtIso);
      }

      const tasks = [...(state.crmTasks ?? [])].sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return String(a.dueDate).localeCompare(String(b.dueDate));
      });

      const teamNames = Array.from(
        new Set(state.team.filter((m) => m.status === 'Active').map((m) => m.name))
      );

      res.json({
        customers,
        leads: Array.from(leadMap.values()),
        tasks,
        teamNames,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load CRM overview.' });
    }
  });

  app.get('/api/admin/crm/customers/:id/timeline', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    try {
      const state = await loadStoreState();
      const cust = state.customers.find((c) => c.id === id);
      if (!cust) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }

      const emailLower = (cust.email ?? '').trim().toLowerCase();
      const phoneDigits = normalizePhoneDigits(cust.phone);
      const events: CrmTimelineEvent[] = [];

      const safeTs = (raw?: string) => {
        const t = Date.parse(raw || '');
        return Number.isFinite(t) ? t : 0;
      };

      for (const o of state.orders.filter((ord) => orderMatchesCustomer(ord, emailLower, phoneDigits))) {
        events.push({
          id: `ord-${o.orderNumber}`,
          kind: 'order',
          title: `Order #${o.orderNumber} (${o.items.length} item${o.items.length === 1 ? '' : 's'})`,
          detail: `${o.currency || state.settings.currency} ${o.total.toFixed(2)} · ${o.paymentStatus ?? 'Unpaid'}`,
          dateLabel: o.placedAt,
          status: o.status,
          sortTs: safeTs(o.createdAtIso || o.placedAt),
        });
      }

      if (emailLower) {
        for (const r of state.returns.filter((ret) => ret.email.toLowerCase() === emailLower)) {
          events.push({
            id: `ret-${r.id}`,
            kind: 'return',
            title: `Return request for #${r.orderNumber}`,
            detail: r.reason || 'Customer requested a return.',
            dateLabel: r.requestedAt,
            status: r.status,
            sortTs: safeTs(r.requestedAt),
          });
        }
        for (const s of (state.supportInquiries ?? []).filter((inq) => (inq.email ?? '').toLowerCase() === emailLower)) {
          events.push({
            id: `sup-${s.id}`,
            kind: 'support',
            title: s.subject || 'Support message',
            detail: s.message.slice(0, 140),
            dateLabel: s.createdAt,
            status: s.status,
            sortTs: safeTs(s.createdAt),
          });
        }
        for (const c of state.abandonedCarts.filter((cart) => cart.email.toLowerCase() === emailLower)) {
          events.push({
            id: `cart-${c.id}`,
            kind: 'cart',
            title: `Abandoned cart: ${c.itemsSummary}`,
            detail: `Estimated value: ${state.settings.currency} ${c.value.toFixed(2)}`,
            dateLabel: c.leftAt,
            status: c.reminded ? 'Reminded' : 'Open',
            sortTs: safeTs(c.leftAtIso || c.leftAt),
          });
        }
        for (const a of (state.restockAlerts ?? []).filter((al) => al.email.toLowerCase() === emailLower)) {
          events.push({
            id: `restock-${a.id}`,
            kind: 'restock',
            title: `Restock alert: ${a.productTitle}`,
            detail: `Size: ${a.size || 'Any'}`,
            dateLabel: new Date(a.createdAtIso).toLocaleDateString(),
            status: a.notified ? 'Notified' : 'Waiting',
            sortTs: safeTs(a.createdAtIso),
          });
        }
        for (const nl of state.newsletterSubscribers.filter((sub) => sub.email.toLowerCase() === emailLower)) {
          events.push({
            id: `nl-${nl.id}`,
            kind: 'newsletter',
            title: `Newsletter (${nl.source === 'exit_popup' ? 'Exit Popup' : 'Footer'})`,
            detail: `Subscribed via ${nl.source === 'exit_popup' ? 'leave-page popup' : 'footer signup'}`,
            dateLabel: nl.subscribedAt,
            status: nl.status,
            sortTs: safeTs(nl.subscribedAt),
          });
        }
      }

      const tasks = (state.crmTasks ?? []).filter((t) => t.customerId === cust.id);
      for (const t of tasks) {
        events.push({
          id: `task-${t.id}`,
          kind: 'task',
          title: `Follow-up (${t.assignedTo || 'Team'})`,
          detail: t.note,
          dateLabel: `Due ${t.dueDate}`,
          status: t.done ? 'Done' : 'Open',
          sortTs: safeTs(t.createdAtIso),
        });
      }

      events.sort((a, b) => b.sortTs - a.sortTs);

      res.json({
        customer: buildCrmCustomerSummary(cust, state),
        events,
        tasks,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load customer timeline.' });
    }
  });

  app.patch('/api/admin/crm/customers/:id', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const body = (req.body ?? {}) as { crmTags?: unknown; notes?: unknown; tier?: unknown };
    try {
      const updated = await mutateStoreState((state) => {
        const cust = state.customers.find((c) => c.id === id);
        if (!cust) return null;
        if (Array.isArray(body.crmTags)) {
          cust.crmTags = Array.from(
            new Set(
              body.crmTags
                .map((t) => String(t ?? '').trim().slice(0, 32))
                .filter(Boolean)
            )
          ).slice(0, 12);
        }
        if (typeof body.notes === 'string') {
          cust.notes = body.notes.slice(0, 2000);
        }
        if (body.tier === 'VIP' || body.tier === 'Standard') {
          cust.tier = body.tier;
        }
        return sanitizeCustomerForApi(cust);
      });
      if (!updated) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      res.json({ customer: updated });
    } catch {
      res.status(500).json({ error: 'Unable to update customer CRM details.' });
    }
  });

  app.post('/api/admin/crm/tasks', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const customerId = String(req.body?.customerId ?? '').trim();
    const note = String(req.body?.note ?? '').trim().slice(0, 500);
    const dueDate = String(req.body?.dueDate ?? '').trim().slice(0, 10);
    const assignedTo = String(req.body?.assignedTo ?? '').trim().slice(0, 80) || req.authUser!.name;

    if (!customerId || !note || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      res.status(400).json({ error: 'Customer, task note, and due date (YYYY-MM-DD) are required.' });
      return;
    }

    try {
      const task = await mutateStoreState((state) => {
        const cust = state.customers.find((c) => c.id === customerId);
        if (!cust) return null;
        const created: CrmFollowUpTask = {
          id: `crmt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          customerId: cust.id,
          customerName: cust.name,
          customerEmail: cust.email,
          note,
          dueDate,
          assignedTo,
          done: false,
          createdAtIso: new Date().toISOString(),
        };
        state.crmTasks = [created, ...(state.crmTasks ?? [])].slice(0, 500);
        appendActivity(state, `Added CRM follow-up for ${cust.name}`, 'support', req.authUser!.name);
        return created;
      });
      if (!task) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      res.status(201).json({ task });
    } catch {
      res.status(500).json({ error: 'Unable to create follow-up task.' });
    }
  });

  app.patch('/api/admin/crm/tasks/:id', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const body = (req.body ?? {}) as { done?: unknown; note?: unknown; dueDate?: unknown; assignedTo?: unknown };
    try {
      const task = await mutateStoreState((state) => {
        const list = state.crmTasks ?? [];
        const target = list.find((t) => t.id === id);
        if (!target) return null;
        if (typeof body.done === 'boolean') {
          target.done = body.done;
          target.completedAtIso = body.done ? new Date().toISOString() : undefined;
        }
        if (typeof body.note === 'string' && body.note.trim()) {
          target.note = body.note.trim().slice(0, 500);
        }
        if (typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate.trim())) {
          target.dueDate = body.dueDate.trim();
        }
        if (typeof body.assignedTo === 'string' && body.assignedTo.trim()) {
          target.assignedTo = body.assignedTo.trim().slice(0, 80);
        }
        state.crmTasks = [...list];
        return target;
      });
      if (!task) {
        res.status(404).json({ error: 'Follow-up task not found.' });
        return;
      }
      res.json({ task });
    } catch {
      res.status(500).json({ error: 'Unable to update follow-up task.' });
    }
  });

  app.delete('/api/admin/crm/tasks/:id', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    try {
      await mutateStoreState((state) => {
        state.crmTasks = (state.crmTasks ?? []).filter((t) => t.id !== id);
        return true;
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to delete follow-up task.' });
    }
  });

  app.post('/api/admin/crm/customers/:id/email', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const subject = String(req.body?.subject ?? '').trim().slice(0, 160);
    const message = String(req.body?.message ?? '').trim().slice(0, 4000);
    const promoCode = String(req.body?.promoCode ?? '').trim().slice(0, 40);

    if (!subject || !message) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }

    try {
      const state = await loadStoreState();
      const cust = state.customers.find((c) => c.id === id);
      if (!cust || !cust.email || !cust.email.includes('@')) {
        res.status(404).json({ error: 'Customer with a valid email address not found.' });
        return;
      }

      const fullText = promoCode
        ? `${message}\n\nUse promo code: ${promoCode}\n\n— ${state.settings.storeName}`
        : `${message}\n\n— ${state.settings.storeName}`;

      const safeBody = escapeEmailHtml(message).replace(/\n/g, '<br />');
      const safeStore = escapeEmailHtml(state.settings.storeName || 'OVAII');
      const safePromo = promoCode
        ? `<div style="margin:20px 0;padding:14px 18px;border:2px dashed #000;background:#f4f4f4;font-weight:800;letter-spacing:0.08em;display:inline-block;">CODE: ${escapeEmailHtml(promoCode)}</div>`
        : '';
      const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#111;padding:24px;">
        <p style="font-size:12px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;margin:0 0 16px;">${safeStore}</p>
        <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">${safeBody}</p>
        ${safePromo}
        <p style="font-size:12px;color:#666;margin-top:24px;border-top:1px solid #e5e5e5;padding-top:12px;">Sent by ${safeStore} Team</p>
      </div>`;

      const sendResult = await sendEmailViaResend({
        to: cust.email,
        subject,
        html,
        text: fullText,
        storeName: state.settings.storeName,
        replyTo: state.settings.storeEmail,
      });

      await mutateStoreState((s) => {
        s.dispatches = [
          {
            id: `disp-crm-${Date.now()}`,
            event: 'crm_email' as const,
            channel: 'email' as const,
            recipientName: cust.name,
            recipientEmail: cust.email,
            subject,
            body: fullText,
            actionUrl: `mailto:${cust.email}`,
            createdAt: nowLabel(),
          },
          ...s.dispatches,
        ].slice(0, 80);
        appendActivity(
          s,
          `Sent CRM email to ${cust.name}${promoCode ? ` (code ${promoCode})` : ''}`,
          'support',
          req.authUser!.name
        );
        return true;
      });

      res.json(sendResult);
    } catch {
      res.status(500).json({ error: 'Unable to send CRM email.' });
    }
  });

  app.get('/api/admin/bootstrap', requireStaff, async (req: AuthenticatedRequest, res: Response) => {
    let state = await loadStoreState();
    const needsCustomerBackfill = state.orders.some((o) => {
      const email = (o.email ?? '').trim().toLowerCase();
      const phoneDigits = normalizePhoneDigits(o.phone);
      if (!email && phoneDigits.length < 7) return false;
      return !findCustomerByEmailOrPhone(state, email, o.phone);
    });
    if (needsCustomerBackfill) {
      state = await mutateStoreState((s) => {
        // Iterate oldest-to-newest so newer customers appear first and stats stay accurate.
        for (let i = s.orders.length - 1; i >= 0; i -= 1) {
          ensureCustomerFromOrder(s, s.orders[i], { reason: 'backfill' });
        }
        return s;
      });
    }
    const role = req.authUser!.role ?? 'Manager';
    const isAdmin = role === 'Admin';
    const canSeeMarketing = isAdmin || role === 'Manager' || role === 'Marketing Manager';
    const canSeeOrders = isAdmin || role === 'Manager' || role === 'Order Manager';
    const activeEngine = getSupabaseStatus().schemaReady ? 'supabase' : 'local-store';
    res.json({
      dbEngine: activeEngine,
      resendConfigured: isResendConfigured(),
      geminiConfigured: isGeminiConfigured(),
      stripeConfigured: isStripeConfigured(),
      stripeMode: getStripeMode(),
      paystackConfigured: isPaystackConfigured(),
      paystackMode: getPaystackMode(),
      orders: canSeeOrders
        ? state.orders.map((o) => ({ ...o, status: normalizeOrderStatus(o.status) }))
        : [],
      returns: canSeeOrders ? state.returns : [],
      dispatches: canSeeOrders || canSeeMarketing ? state.dispatches : [],
      analytics: state.analytics,
      discounts: canSeeMarketing ? state.discounts : [],
      campaigns: canSeeMarketing ? state.campaigns : [],
      broadcasts: canSeeMarketing ? state.broadcasts : [],
      abandonedCarts: canSeeMarketing ? state.abandonedCarts : [],
      activityLog: state.activityLog,
      team: isAdmin
        ? state.team.map((m) => ({
            ...sanitizeTeamForApi(m),
            role: normalizeTeamRole(m.role),
          }))
        : state.team
            .filter((m) => m.id === req.authUser!.sub)
            .map((m) => ({
              ...sanitizeTeamForApi(m),
              role: normalizeTeamRole(m.role),
            })),
      customers: canSeeOrders ? state.customers.map(sanitizeCustomerForApi) : [],
      emailTemplates: state.emailTemplates,
      newsletterSubscribers: canSeeMarketing ? state.newsletterSubscribers : [],
      supportInquiries: (canSeeOrders
        ? (state.supportInquiries ?? [])
        : (state.supportInquiries ?? []).filter((i) => i.assignedToId === req.authUser!.sub)
      ).map(sanitizeSupportForAdmin),
      supportAssignees: getActiveSupportAssignees(state),
      dropWaitlist: canSeeMarketing ? (state.dropWaitlist ?? []) : [],
    });
  });

  // Products CRUD
  const PRODUCT_FIELDS: ReadonlyArray<keyof Product> = [
    'sku', 'status', 'department', 'brand', 'title', 'category', 'collectionName',
    'fit', 'price', 'originalPrice', 'stock', 'variantStock', 'weightKg', 'tags',
    'color', 'colourways', 'tag', 'sizes', 'isNew', 'featured', 'image', 'gallery',
    'alt', 'description', 'sizeAndFit', 'productDetails', 'composition', 'care',
    'aboutMe', 'modelNote', 'lookProductIds', 'pairProductIds', 'shippingRestriction',
    'hasVideo', 'videoUrl', 'videoStartSec', 'videoEndSec',
    'isPreOrder', 'dropDateIso', 'dropLabel', 'earlyAccessOnly',
  ];

  app.post('/api/admin/products', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const safeProduct = pickAllowedFields<Product>(req.body, PRODUCT_FIELDS);
    if (!safeProduct.title || typeof safeProduct.title !== 'string') {
      res.status(400).json({ error: 'Product title is required.' });
      return;
    }
    const price = Number(safeProduct.price);
    if (!Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Valid non-negative product price is required.' });
      return;
    }
    const saved = await mutateStoreState((state) => {
      const next: Product = {
        ...(safeProduct as Product),
        id: `prod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        price,
        stock: Math.max(0, Math.floor(Number(safeProduct.stock) || 0)),
        rating: 0,
        reviewCount: 0,
        reviews: [],
      };
      state.products = [next, ...state.products];
      appendActivity(state, `Published product "${next.title}"`, 'product', req.authUser!.name);
      return next;
    });
    res.status(201).json({ product: saved });
  });

  app.patch('/api/admin/products/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const safePatch = pickAllowedFields<Product>(req.body, PRODUCT_FIELDS);
    if (safePatch.price !== undefined) {
      const price = Number(safePatch.price);
      if (!Number.isFinite(price) || price < 0) {
        res.status(400).json({ error: 'Price must be a valid non-negative number.' });
        return;
      }
      safePatch.price = price;
    }
    if (safePatch.stock !== undefined) {
      safePatch.stock = Math.max(0, Math.floor(Number(safePatch.stock) || 0));
    }
    const result = await mutateStoreState((state) => {
      const prevProduct = state.products.find((p) => p.id === id) ?? null;
      const prevTotalStock = prevProduct ? getTotalVariantStock(prevProduct) : 0;
      state.products = state.products.map((p) => (p.id === id ? { ...p, ...safePatch, id: p.id } : p));
      const nextProduct = state.products.find((p) => p.id === id) ?? null;
      if (safePatch.title || safePatch.status) {
        appendActivity(state, `Updated product ${safePatch.title ?? id}`, 'product', req.authUser!.name);
      }

      const pendingAlerts: RestockAlertRecord[] = [];
      if (nextProduct) {
        const nextTotalStock = getTotalVariantStock(nextProduct);
        const nowIso = new Date().toISOString();
        const alerts = state.restockAlerts ?? [];
        for (const alert of alerts) {
          if (alert.notified || alert.productId !== nextProduct.id) continue;
          const totalRestocked = prevTotalStock === 0 && nextTotalStock > 0;
          const sizeKeyMatch = alert.size
            ? Object.entries(nextProduct.variantStock ?? {}).some(
                ([k, qty]) =>
                  k.endsWith(`::${alert.size}`) &&
                  Number(qty) > 0 &&
                  Number(prevProduct?.variantStock?.[k] ?? 0) === 0
              )
            : false;
          if (totalRestocked || sizeKeyMatch) {
            alert.notified = true;
            alert.notifiedAtIso = nowIso;
            pendingAlerts.push({ ...alert });
          }
        }
        state.restockAlerts = alerts;
      }

      return { updated: nextProduct, pendingAlerts, settings: state.settings };
    });

    if (result.updated && result.pendingAlerts.length > 0 && isResendConfigured()) {
      const baseUrl = (() => {
        try {
          return getAppBaseUrl(req);
        } catch {
          return '';
        }
      })();
      const prod = result.updated;
      const storeName = result.settings.storeName || 'OVAII';
      const safeTitle = prod.title.replace(/[<>&"']/g, (c) =>
        ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c] ?? c)
      );
      const productUrl = baseUrl ? `${baseUrl}/product/${encodeURIComponent(prod.id)}` : '';
      void Promise.allSettled(
        result.pendingAlerts.slice(0, 40).map((alert) => {
          const sizeNote = alert.size ? ` (Size: ${alert.size})` : '';
          const safeSizeNote = sizeNote.replace(/[<>&"']/g, (c) =>
            ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c] ?? c)
          );
          return sendEmailViaResend({
            to: alert.email,
            subject: `Back in stock: ${prod.title}${sizeNote}`,
            text: `${prod.title}${sizeNote} is back in stock at ${storeName}.${productUrl ? ` Shop now: ${productUrl}` : ''}`,
            html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#111"><p style="font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#666;margin:0 0 12px">Back in stock</p><h1 style="font-size:22px;font-weight:700;margin:0 0 12px">${safeTitle}${safeSizeNote}</h1><p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 20px">Good news — the piece you saved at ${storeName} is available again. Quantities are limited.</p>${productUrl ? `<a href="${productUrl}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:12px 22px">Shop now</a>` : ''}</div>`,
            storeName,
            replyTo: result.settings.storeEmail,
          });
        })
      );
    }

    res.json({ product: result.updated });
  });

  app.delete('/api/admin/products/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.products = state.products.filter((p) => p.id !== id);
      appendActivity(state, `Deleted product #${id.slice(-5)}`, 'product', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // Orders update + automated Resend email dispatch
  const ORDER_PATCH_FIELDS: ReadonlyArray<keyof OrderRecord> = [
    'status',
    'paymentStatus',
    'trackingNumber',
    'courier',
    'courierId',
    'courierTrackingUrl',
    'estimatedDelivery',
    'packageWeightKg',
    'dispatchNote',
    'notes',
    'internalNotes',
    'trackingEvents',
  ];

  app.patch('/api/admin/orders/:orderNumber', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const orderNumber = req.params.orderNumber;
    const patch = pickAllowedFields<OrderRecord>(req.body, ORDER_PATCH_FIELDS);
    if (patch.internalNotes !== undefined) {
      patch.internalNotes = String(patch.internalNotes ?? '').slice(0, 2000);
    }

    const result = await mutateStoreState((state) => {
      const existing = state.orders.find((o) => o.orderNumber === orderNumber);
      if (!existing) throw new Error('Order not found.');

      const nextCourierId = patch.courierId ?? existing.courierId;
      const nextCourierName = patch.courier ?? existing.courier;
      const nextTrackingNumber = patch.trackingNumber ?? existing.trackingNumber;
      const matchedPartner =
        state.couriers.find((c) => c.id === nextCourierId) ??
        state.couriers.find(
          (c) => nextCourierName && c.name.toLowerCase() === nextCourierName.toLowerCase()
        );
      const autoTrackingUrl =
        patch.courierTrackingUrl !== undefined
          ? sanitizeExternalUrl(patch.courierTrackingUrl)
          : (patch.trackingNumber !== undefined || patch.courierId !== undefined || patch.courier !== undefined) &&
              matchedPartner &&
              nextTrackingNumber
            ? (buildCarrierTrackingUrl(matchedPartner.trackingUrlTemplate, nextTrackingNumber) ?? undefined)
            : existing.courierTrackingUrl;

      const updated: OrderRecord = {
        ...existing,
        ...patch,
        orderNumber: existing.orderNumber,
        ...(autoTrackingUrl !== undefined ? { courierTrackingUrl: autoTrackingUrl } : {}),
      };
      state.orders = state.orders.map((o) => (o.orderNumber === orderNumber ? updated : o));

      let triggerEvent: 'status_update' | 'shipped' | 'delivered' | null = null;
      if (patch.status && patch.status !== existing.status) {
        triggerEvent =
          patch.status === 'Shipped'
            ? 'shipped'
            : patch.status === 'Delivered'
              ? 'delivered'
              : 'status_update';
        const newDispatches = createOrderDispatches(
          updated,
          state.settings,
          triggerEvent,
          state.emailTemplates
        );
        state.dispatches = [...newDispatches, ...state.dispatches].slice(0, 80);
        appendActivity(
          state,
          `Order #${orderNumber} updated to ${patch.status}`,
          'order',
          req.authUser!.name
        );

        const cust = findCustomerByEmailOrPhone(state, updated.email, updated.phone);
        if (cust) {
          cust.notifications = [
            {
              id: `notif-${Date.now()}`,
              title: `Order #${orderNumber}: ${updated.status}`,
              message: `Your order status is now ${updated.status}${updated.trackingNumber ? ` (Tracking: ${updated.trackingNumber})` : ''}.`,
              type: updated.status === 'Delivered' ? 'delivery' : 'shipping',
              timestamp: nowLabel(),
              read: false,
            },
            ...(Array.isArray(cust.notifications) ? cust.notifications : []),
          ];
        }
      } else if (patch.paymentStatus) {
        appendActivity(
          state,
          `Order #${orderNumber} payment marked ${patch.paymentStatus}`,
          'order',
          req.authUser!.name
        );
      }

      if (patch.paymentStatus === 'Paid') {
        ensureCustomerFromOrder(state, updated, {
          reason: 'payment_confirmed',
          notification: {
            title: `Payment confirmed for Order #${orderNumber}`,
            message: `Your payment has been confirmed and your order is now being processed.`,
          },
        });
      }

      return {
        updated,
        triggerEvent,
        dispatches: state.dispatches,
        settings: state.settings,
        templates: state.emailTemplates,
        products: state.products,
      };
    });

    let emailDelivery: {
      sent: boolean;
      provider: 'resend' | 'unconfigured';
      messageId?: string;
      error?: string;
    } | null = null;

    if (result.triggerEvent) {
      const tplId: EmailTemplateId =
        result.triggerEvent === 'shipped'
          ? 'order_shipped'
          : result.triggerEvent === 'delivered'
            ? 'order_delivered'
            : result.updated.status === 'Paid'
              ? 'payment_confirmation'
              : result.updated.status === 'Cancelled'
                ? 'order_cancelled'
                : result.updated.status === 'Refunded'
                  ? 'refund_confirmation'
                  : 'order_processing';

      const rendered = renderTransactionalOrderEmail({
        templateId: tplId,
        templates: result.templates,
        settings: result.settings,
        products: result.products,
        order: result.updated,
        baseUrl: getAppBaseUrl(req),
      });
      if (rendered.enabled) {
        emailDelivery = await sendEmailViaResend({
          to: result.updated.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          storeName: result.settings.storeName,
          replyTo: result.settings.storeEmail,
        });
      }
    }

    res.json({
      order: result.updated,
      dispatches: result.dispatches,
      emailDelivery,
    });
  });

  // Returns review + Resend decision email
  app.patch('/api/admin/returns/:id', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const status = req.body?.status as ReturnStatus;
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined;
    if (!status) {
      res.status(400).json({ error: 'Return status is required.' });
      return;
    }

    const result = await mutateStoreState((state) => {
      const existing = state.returns.find((r) => r.id === id);
      if (!existing) throw new Error('Return request not found.');
      const updatedReq: ReturnRequest = {
        ...existing,
        status,
        adminNote: adminNote ?? existing.adminNote,
      };
      state.returns = state.returns.map((r) => (r.id === id ? updatedReq : r));
      const newDispatches = createReturnDispatches(
        updatedReq,
        state.settings,
        state.emailTemplates
      );
      state.dispatches = [...newDispatches, ...state.dispatches].slice(0, 80);
      appendActivity(state, `Marked return request #${id} as ${status}`, 'order', req.authUser!.name);

      const cust = state.customers.find(
        (c) => c.email.toLowerCase() === updatedReq.email.toLowerCase()
      );
      if (cust) {
        cust.notifications = [
          {
            id: `notif-${Date.now()}`,
            title: `Return update: #${id} ${status}`,
            message: adminNote ?? `Your request #${id} has been marked as ${status}.`,
            type: 'return',
            timestamp: nowLabel(),
            read: false,
          },
          ...cust.notifications,
        ];
      }

      return {
        updatedReq,
        dispatches: state.dispatches,
        settings: state.settings,
        templates: state.emailTemplates,
        products: state.products,
      };
    });

    const outcome = result.updatedReq.status === 'Declined' ? 'Rejected' : 'Approved';
    const rendered = renderTransactionalOrderEmail({
      templateId: 'return_decision',
      templates: result.templates,
      settings: result.settings,
      products: result.products,
      returnRequest: result.updatedReq,
      outcome,
      baseUrl: getAppBaseUrl(req),
    });

    let emailDelivery = null;
    if (rendered.enabled) {
      emailDelivery = await sendEmailViaResend({
        to: result.updatedReq.email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        storeName: result.settings.storeName,
        replyTo: result.settings.storeEmail,
      });
    }

    res.json({
      returnRequest: result.updatedReq,
      dispatches: result.dispatches,
      emailDelivery,
    });
  });

  // Collections CRUD
  app.post('/api/admin/collections', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const col = req.body as CollectionItem;
    await mutateStoreState((state) => {
      state.collections = [col, ...state.collections];
      appendActivity(state, `Created collection "${col.name}"`, 'collection', req.authUser!.name);
    });
    res.status(201).json({ collection: col });
  });
  app.patch('/api/admin/collections/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<CollectionItem>;
    await mutateStoreState((state) => {
      state.collections = state.collections.map((c) => (c.id === id ? { ...c, ...patch, id: c.id } : c));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/collections/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.collections = state.collections.filter((c) => c.id !== id);
      appendActivity(state, 'Deleted a collection', 'collection', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const cat = req.body as CategoryRecord;
    await mutateStoreState((state) => {
      state.categories = [...state.categories, cat];
      appendActivity(state, `Created category "${cat.name}"`, 'category', req.authUser!.name);
    });
    res.status(201).json({ category: cat });
  });
  app.patch('/api/admin/categories/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<CategoryRecord>;
    await mutateStoreState((state) => {
      const current = state.categories.find((c) => c.id === id);
      if (current && patch.name && patch.name !== current.name) {
        state.products = state.products.map((p) =>
          p.category === current.name ? { ...p, category: patch.name! } : p
        );
      }
      state.categories = state.categories.map((c) => (c.id === id ? { ...c, ...patch, id: c.id } : c));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/categories/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.categories = state.categories.filter((c) => c.id !== id);
      appendActivity(state, 'Deleted a category', 'category', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // Couriers CRUD
  app.post('/api/admin/couriers', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const raw = req.body as CourierPartner;
    const safeCourier: CourierPartner = {
      ...raw,
      rate: Math.max(0, Number(raw.rate) || 0),
      trackingUrlTemplate: sanitizeExternalUrl(raw.trackingUrlTemplate) ?? '',
    };
    await mutateStoreState((state) => {
      state.couriers = [safeCourier, ...state.couriers];
      appendActivity(state, `Added courier partner "${safeCourier.name}"`, 'order', req.authUser!.name);
    });
    res.status(201).json({ courier: safeCourier });
  });
  app.patch('/api/admin/couriers/:id', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<CourierPartner>;
    if (patch.rate !== undefined) patch.rate = Math.max(0, Number(patch.rate) || 0);
    if (patch.trackingUrlTemplate !== undefined) {
      patch.trackingUrlTemplate = sanitizeExternalUrl(patch.trackingUrlTemplate) ?? '';
    }
    await mutateStoreState((state) => {
      state.couriers = state.couriers.map((c) => (c.id === id ? { ...c, ...patch, id: c.id } : c));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/couriers/:id', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.couriers = state.couriers.filter((c) => c.id !== id);
      appendActivity(state, 'Removed courier partner', 'order', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // Brands, Blog, Pages, TopBar, Footer
  app.post('/api/admin/brands', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const brand = req.body as FeaturedBrandItem;
    await mutateStoreState((state) => {
      state.featuredBrands = [brand, ...state.featuredBrands];
      appendActivity(state, `Added featured brand "${brand.name}"`, 'cms', req.authUser!.name);
    });
    res.status(201).json({ brand });
  });
  app.patch('/api/admin/brands/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<FeaturedBrandItem>;
    await mutateStoreState((state) => {
      state.featuredBrands = state.featuredBrands.map((b) => (b.id === id ? { ...b, ...patch, id: b.id } : b));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/brands/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.featuredBrands = state.featuredBrands.filter((b) => b.id !== id);
      appendActivity(state, 'Removed featured brand', 'cms', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/blog', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const post = req.body as BlogPost;
    await mutateStoreState((state) => {
      state.blogPosts = [post, ...state.blogPosts];
      appendActivity(state, `Published blog post "${post.title}"`, 'cms', req.authUser!.name);
    });
    res.status(201).json({ post });
  });
  app.patch('/api/admin/blog/:id', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<BlogPost>;
    await mutateStoreState((state) => {
      state.blogPosts = state.blogPosts.map((p) => (p.id === id ? { ...p, ...patch, id: p.id } : p));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/blog/:id', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.blogPosts = state.blogPosts.filter((p) => p.id !== id);
      appendActivity(state, 'Deleted blog post', 'cms', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/blog-categories', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const name = String(req.body?.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name required.' });
      return;
    }
    const categories = await mutateStoreState((state) => {
      if (!state.blogCategories.some((c) => c.toLowerCase() === name.toLowerCase())) {
        state.blogCategories = [...state.blogCategories, name];
        appendActivity(state, `Created blog category "${name}"`, 'cms', req.authUser!.name);
      }
      return state.blogCategories;
    });
    res.json({ blogCategories: categories });
  });
  app.delete('/api/admin/blog-categories/:name', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const name = req.params.name;
    await mutateStoreState((state) => {
      state.blogCategories = state.blogCategories.filter((c) => c !== name);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/pages', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const page = req.body as StorePageRecord;
    await mutateStoreState((state) => {
      state.storePages = [...state.storePages, page];
      appendActivity(state, `Created storefront page "${page.title}"`, 'cms', req.authUser!.name);
    });
    res.status(201).json({ page });
  });
  app.patch('/api/admin/pages/:id', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<StorePageRecord>;
    await mutateStoreState((state) => {
      state.storePages = state.storePages.map((p) => (p.id === id ? { ...p, ...patch, id: p.id } : p));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/pages/:id', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.storePages = state.storePages.filter((p) => p.id !== id);
    });
    res.json({ ok: true });
  });

  app.put('/api/admin/top-bar', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    const next = req.body as TopUtilityBarConfig;
    await mutateStoreState((state) => {
      state.topUtilityBar = next;
      appendActivity(state, 'Updated top utility bar settings', 'cms', req.authUser!.name);
    });
    res.json({ topUtilityBar: next });
  });

  app.put('/api/admin/footer', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    const raw = req.body as FooterConfig;
    const sanitizedColumns = Array.isArray(raw.columns)
      ? raw.columns.map((col) => ({
          ...col,
          links: Array.isArray(col.links)
            ? col.links.map((link) => ({
                ...link,
                target:
                  link.linkType === 'url'
                    ? (sanitizeExternalUrl(link.target) ?? '')
                    : String(link.target ?? ''),
              }))
            : [],
        }))
      : [];
    const next: FooterConfig = { ...raw, columns: sanitizedColumns };
    await mutateStoreState((state) => {
      state.footerConfig = next;
      appendActivity(state, 'Updated storefront footer layout', 'cms', req.authUser!.name);
    });
    res.json({ footerConfig: next });
  });

  // Public Newsletter Subscription
  app.post('/api/newsletter/subscribe', publicLookupLimiter, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { email?: string; source?: string };
    const email = (body.email ?? '').trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const source: NewsletterSubscriber['source'] =
      body.source === 'exit_popup' ? 'exit_popup' : 'footer';

    try {
      const result = await mutateStoreState((state) => {
        const existing = state.newsletterSubscribers.find(
          (sub) => sub.email.toLowerCase() === email
        );
        if (existing) {
          const wasUnsub = existing.status !== 'Active';
          existing.status = 'Active';
          return {
            subscriber: existing,
            alreadySubscribed: !wasUnsub,
            templates: state.emailTemplates,
            products: state.products,
            settings: state.settings,
          };
        }
        const subscriber: NewsletterSubscriber = {
          id: `nl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          email,
          source,
          subscribedAt: nowLabel(),
          status: 'Active',
        };
        state.newsletterSubscribers = [subscriber, ...state.newsletterSubscribers];
        appendActivity(
          state,
          `New newsletter subscriber (${source === 'exit_popup' ? 'Exit popup' : 'Footer'}): ${email}`,
          'marketing',
          'Storefront'
        );
        return {
          subscriber,
          alreadySubscribed: false,
          templates: state.emailTemplates,
          products: state.products,
          settings: state.settings,
        };
      });

      if (!result.alreadySubscribed && isResendConfigured()) {
        const baseUrl = getAppBaseUrl(req);
        try {
          const rendered = renderTransactionalOrderEmail({
            templateId: 'welcome',
            templates: result.templates,
            settings: result.settings,
            products: result.products,
            customerName: email.split('@')[0] || 'there',
            customerEmail: email,
            baseUrl,
          });
          if (rendered.enabled && rendered.subject) {
            void sendEmailViaResend({
              to: email,
              subject: rendered.subject,
              html: rendered.html,
              text: rendered.text,
              storeName: result.settings.storeName,
              replyTo: result.settings.storeEmail,
            }).catch(() => {});
          }
        } catch {
          // Non-blocking welcome email
        }
      }

      res.status(result.alreadySubscribed ? 200 : 201).json({
        ok: true,
        alreadySubscribed: result.alreadySubscribed,
        subscriber: result.subscriber,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not save subscription right now.',
      });
    }
  });

  app.put('/api/admin/exit-popup', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const raw = (req.body ?? {}) as Partial<ExitPopupConfig>;
    const safeUrl = (val?: string): string => {
      const trimmed = (val ?? '').trim();
      if (!trimmed) return '';
      return sanitizeExternalUrl(trimmed) ?? '';
    };
    const next = await mutateStoreState((state) => {
      const prev = state.exitPopupConfig;
      const merged: ExitPopupConfig = {
        ...prev,
        ...raw,
        delaySeconds: Math.max(0, Math.min(120, Number(raw.delaySeconds ?? prev.delaySeconds) || 0)),
        frequencyHours: Math.max(0, Math.min(720, Number(raw.frequencyHours ?? prev.frequencyHours) || 0)),
        imageUrl: raw.imageUrl !== undefined ? safeUrl(raw.imageUrl) : prev.imageUrl,
        ctaTarget:
          (raw.ctaLinkType ?? prev.ctaLinkType) === 'url'
            ? safeUrl(raw.ctaTarget ?? prev.ctaTarget)
            : (raw.ctaTarget ?? prev.ctaTarget).trim(),
      };
      state.exitPopupConfig = merged;
      appendActivity(state, 'Updated exit-intent popup settings', 'marketing', req.authUser!.name);
      return merged;
    });
    res.json({ exitPopupConfig: next });
  });

  app.post('/api/admin/newsletter', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as { email?: string; source?: string };
    const email = (body.email ?? '').trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const source: NewsletterSubscriber['source'] =
      body.source === 'exit_popup' ? 'exit_popup' : 'footer';

    const result = await mutateStoreState((state) => {
      const existing = state.newsletterSubscribers.find(
        (sub) => sub.email.toLowerCase() === email
      );
      if (existing) {
        existing.status = 'Active';
        return { subscriber: existing, created: false };
      }
      const subscriber: NewsletterSubscriber = {
        id: `nl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        email,
        source,
        subscribedAt: nowLabel(),
        status: 'Active',
      };
      state.newsletterSubscribers = [subscriber, ...state.newsletterSubscribers];
      appendActivity(state, `Added newsletter subscriber: ${email}`, 'marketing', req.authUser!.name);
      return { subscriber, created: true };
    });

    res.status(result.created ? 201 : 200).json({ subscriber: result.subscriber });
  });

  app.patch('/api/admin/newsletter/:id', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const rawStatus = req.body?.status;
    if (rawStatus !== 'Active' && rawStatus !== 'Unsubscribed') {
      res.status(400).json({ error: 'Status must be Active or Unsubscribed.' });
      return;
    }
    const updated = await mutateStoreState((state) => {
      const target = state.newsletterSubscribers.find((s) => s.id === id);
      if (!target) return null;
      target.status = rawStatus;
      appendActivity(
        state,
        `Marked newsletter subscriber ${target.email} as ${rawStatus}`,
        'marketing',
        req.authUser!.name
      );
      return target;
    });
    if (!updated) {
      res.status(404).json({ error: 'Subscriber not found.' });
      return;
    }
    res.json({ subscriber: updated });
  });

  app.delete('/api/admin/newsletter/:id', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.newsletterSubscribers = state.newsletterSubscribers.filter((s) => s.id !== id);
    });
    res.json({ ok: true });
  });

  // Discounts & Marketing
  app.post('/api/admin/discounts', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const raw = (req.body ?? {}) as Partial<DiscountCode>;
    const code = String(raw.code ?? '').trim().toUpperCase().slice(0, 40);
    if (!code) {
      res.status(400).json({ error: 'Discount code is required.' });
      return;
    }
    const dc: DiscountCode = {
      id: `disc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      code,
      type: raw.type === 'fixed' ? 'fixed' : 'percent',
      value: Math.max(0, Number(raw.value) || 0),
      minOrder: Math.max(0, Number(raw.minOrder) || 0),
      usageLimit: Math.max(1, Math.floor(Number(raw.usageLimit) || 100)),
      usedCount: 0,
      startDate: raw.startDate ? String(raw.startDate).slice(0, 40) : undefined,
      expiresAt: String(raw.expiresAt ?? '').slice(0, 40),
      appliesTo: raw.appliesTo ? String(raw.appliesTo).slice(0, 80) : undefined,
      active: Boolean(raw.active ?? true),
      isPublic: Boolean(raw.isPublic ?? false),
    };
    await mutateStoreState((state) => {
      state.discounts = [dc, ...state.discounts];
      appendActivity(state, `Created discount code ${dc.code}`, 'marketing', req.authUser!.name);
    });
    res.status(201).json({ discount: dc });
  });
  app.patch('/api/admin/discounts/:id/toggle', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.discounts = state.discounts.map((d) => (d.id === id ? { ...d, active: !d.active } : d));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/discounts/:id', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.discounts = state.discounts.filter((d) => d.id !== id);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/campaigns', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const cmp = req.body as MarketingCampaign;
    await mutateStoreState((state) => {
      state.campaigns = [cmp, ...state.campaigns];
      appendActivity(state, `Launched campaign "${cmp.name}"`, 'marketing', req.authUser!.name);
    });
    res.status(201).json({ campaign: cmp });
  });
  app.delete('/api/admin/campaigns/:id', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.campaigns = state.campaigns.filter((c) => c.id !== id);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/broadcasts', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const raw = (req.body ?? {}) as Partial<EmailBroadcast>;
    const subject = String(raw.subject ?? '').trim().slice(0, 140);
    const bodyText = String(raw.body ?? '').trim().slice(0, 4000);
    const audience: EmailBroadcast['audience'] =
      raw.audience === 'VIP Customers' || raw.audience === 'Abandoned Carts'
        ? raw.audience
        : 'All Subscribers';

    if (!subject) {
      res.status(400).json({ error: 'Broadcast subject is required.' });
      return;
    }

    const loaded = await loadStoreState();
    const recipientsSet = new Set<string>();
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (audience === 'All Subscribers') {
      for (const sub of loaded.newsletterSubscribers) {
        if (sub.status === 'Active' && emailRe.test(sub.email)) {
          recipientsSet.add(sub.email.trim().toLowerCase());
        }
      }
      for (const c of loaded.customers) {
        if (c.status === 'Active' && c.marketingOptIn !== false && emailRe.test(c.email)) {
          recipientsSet.add(c.email.trim().toLowerCase());
        }
      }
    } else if (audience === 'VIP Customers') {
      for (const c of loaded.customers) {
        if (c.tier === 'VIP' && c.status === 'Active' && emailRe.test(c.email)) {
          recipientsSet.add(c.email.trim().toLowerCase());
        }
      }
    } else if (audience === 'Abandoned Carts') {
      for (const ac of loaded.abandonedCarts) {
        if (emailRe.test(ac.email)) {
          recipientsSet.add(ac.email.trim().toLowerCase());
        }
      }
    }

    const recipientList = Array.from(recipientsSet).slice(0, 50);
    const resendReady = isResendConfigured();
    let sentCount = 0;
    let failedCount = 0;

    if (resendReady && recipientList.length > 0) {
      const storeName = loaded.settings.storeName || 'OVAII';
      const esc = (s: string) =>
        s.replace(/[<>&"']/g, (c) =>
          ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c] ?? c)
        );
      const baseUrl = (() => {
        try {
          return getAppBaseUrl(req);
        } catch {
          return '';
        }
      })();
      const messageBody =
        bodyText ||
        `Discover the latest arrivals and seasonal edits now live at ${storeName}.`;
      const htmlBody = messageBody
        .split(/\n{2,}/)
        .map((p) => `<p style="font-size:14px;line-height:1.65;color:#333;margin:0 0 14px">${esc(p).replace(/\n/g, '<br/>')}</p>`)
        .join('');
      const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:580px;margin:0 auto;padding:32px 24px;color:#111"><p style="font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#666;margin:0 0 10px">${esc(storeName)}</p><h1 style="font-size:22px;font-weight:700;margin:0 0 18px">${esc(subject)}</h1>${htmlBody}${baseUrl ? `<div style="margin-top:24px"><a href="${baseUrl}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:12px 22px">Visit store</a></div>` : ''}</div>`;

      const settled = await Promise.allSettled(
        recipientList.map((to) =>
          sendEmailViaResend({
            to,
            subject,
            text: `${subject}\n\n${messageBody}${baseUrl ? `\n\n${baseUrl}` : ''}`,
            html,
            storeName,
            replyTo: loaded.settings.storeEmail,
          })
        )
      );
      for (const r of settled) {
        if (r.status === 'fulfilled' && r.value.sent) sentCount += 1;
        else failedCount += 1;
      }
    }

    const bc: EmailBroadcast = {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `bc-${Date.now()}`,
      subject,
      body: bodyText || undefined,
      audience,
      sentAt: nowLabel(),
      recipients: recipientList.length,
      sentCount,
      failedCount,
      deliveryProvider: resendReady ? 'resend' : 'unconfigured',
      openRate: resendReady ? `${sentCount}/${recipientList.length} sent` : 'Draft (no email key)',
    };

    const state = await mutateStoreState((s) => {
      s.broadcasts = [bc, ...s.broadcasts];
      appendActivity(
        s,
        `Broadcast "${bc.subject}" (${resendReady ? `${sentCount} sent` : 'recorded'})`,
        'marketing',
        req.authUser!.name
      );
      return s;
    });
    res.status(201).json({ broadcast: bc, broadcasts: state.broadcasts });
  });

  // Team & Customers (Admin-only for Team management & customer deletion)
  app.post('/api/admin/team', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const name = String(raw.name ?? '').trim().slice(0, 80);
    const email = String(raw.email ?? '').trim().toLowerCase().slice(0, 254);
    const rawPassword = typeof raw.password === 'string' ? raw.password.trim() : '';
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Valid name and email are required.' });
      return;
    }
    if (rawPassword && (rawPassword.length < 8 || rawPassword.length > 128)) {
      res.status(400).json({ error: 'Staff password must be 8–128 characters.' });
      return;
    }
    const passwordHash = rawPassword ? await hashPassword(rawPassword) : undefined;
    const role = normalizeTeamRole(String(raw.role ?? 'Manager'));
    const saved = await mutateStoreState((state) => {
      const next = {
        id: `tm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name,
        email,
        role,
        status: raw.status === 'Suspended' ? ('Suspended' as const) : ('Active' as const),
        joinedAt: todayLabel(),
        lastActive: 'Invited',
        permissionsNote: typeof raw.permissionsNote === 'string' ? raw.permissionsNote.slice(0, 200) : undefined,
        passwordHash,
        tokenVersion: 0,
      };
      state.team = [next, ...state.team];
      appendActivity(state, `Invited ${next.name} (${next.role})`, 'team', req.authUser!.name);
      return sanitizeTeamForApi(next);
    });
    recordSecurityEvent('admin_team_member_created', req, { actor: req.authUser!.sub, role });
    res.status(201).json({ member: saved });
  });

  app.patch('/api/admin/team/:id', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const rawPatch = (req.body ?? {}) as Record<string, unknown>;
    await mutateStoreState((state) => {
      state.team = state.team.map((m) => {
        if (m.id !== id) return m;
        const nextRole = rawPatch.role ? normalizeTeamRole(String(rawPatch.role)) : m.role;
        const nextStatus =
          rawPatch.status === 'Suspended' || rawPatch.status === 'Active'
            ? rawPatch.status
            : m.status;
        const revokeTokens = nextRole !== m.role || nextStatus === 'Suspended';
        return {
          ...m,
          name: typeof rawPatch.name === 'string' && rawPatch.name.trim() ? rawPatch.name.trim().slice(0, 80) : m.name,
          role: nextRole,
          status: nextStatus,
          permissionsNote:
            typeof rawPatch.permissionsNote === 'string'
              ? rawPatch.permissionsNote.slice(0, 200)
              : m.permissionsNote,
          tokenVersion: revokeTokens ? (m.tokenVersion ?? 0) + 1 : m.tokenVersion ?? 0,
        };
      });
    });
    recordSecurityEvent('admin_team_member_updated', req, { actor: req.authUser!.sub, targetId: id });
    res.json({ ok: true });
  });

  app.delete('/api/admin/team/:id', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    if (id === req.authUser!.sub) {
      res.status(400).json({ error: 'You cannot delete your own active admin account.' });
      return;
    }
    await mutateStoreState((state) => {
      state.team = state.team.filter((m) => m.id !== id);
    });
    recordSecurityEvent('admin_team_member_deleted', req, { actor: req.authUser!.sub, targetId: id });
    res.json({ ok: true });
  });

  app.post('/api/admin/customers', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Partial<{ name: string; email: string; tier: 'Standard' | 'VIP'; preferredDept: 'women' | 'men' }>;
    if (!body.name || !body.email?.includes('@')) {
      res.status(400).json({ error: 'Name and valid email are required.' });
      return;
    }
    const saved = await mutateStoreState((state) => {
      const cust = {
        id: `cust-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name: body.name!.trim().slice(0, 80),
        email: body.email!.trim().toLowerCase().slice(0, 254),
        tier: body.tier === 'VIP' ? ('VIP' as const) : ('Standard' as const),
        status: 'Active' as const,
        ordersCount: 0,
        totalSpend: 0,
        joinedAt: todayLabel(),
        preferredDept: body.preferredDept === 'men' ? ('men' as const) : ('women' as const),
        tokenVersion: 0,
        addresses: [],
        savedIds: [],
        notifications: [],
      };
      state.customers = [cust, ...state.customers];
      return sanitizeCustomerForApi(cust);
    });
    res.status(201).json({ customer: saved });
  });

  app.patch('/api/admin/customers/:id', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const rawPatch = (req.body ?? {}) as Record<string, unknown>;
    await mutateStoreState((state) => {
      state.customers = state.customers.map((u) => {
        if (u.id !== id) return u;
        const nextStatus =
          rawPatch.status === 'Suspended' || rawPatch.status === 'Active'
            ? rawPatch.status
            : u.status;
        return {
          ...u,
          name: typeof rawPatch.name === 'string' && rawPatch.name.trim() ? rawPatch.name.trim().slice(0, 80) : u.name,
          phone: typeof rawPatch.phone === 'string' ? rawPatch.phone.slice(0, 40) : u.phone,
          address: typeof rawPatch.address === 'string' ? rawPatch.address.slice(0, 300) : u.address,
          notes: typeof rawPatch.notes === 'string' ? rawPatch.notes.slice(0, 500) : u.notes,
          tier: rawPatch.tier === 'VIP' || rawPatch.tier === 'Standard' ? rawPatch.tier : u.tier,
          status: nextStatus,
          tokenVersion: nextStatus === 'Suspended' ? (u.tokenVersion ?? 0) + 1 : u.tokenVersion ?? 0,
        };
      });
    });
    res.json({ ok: true });
  });

  app.delete('/api/admin/customers/:id', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.customers = state.customers.filter((u) => u.id !== id);
    });
    recordSecurityEvent('admin_customer_deleted', req, { actor: req.authUser!.sub, targetId: id });
    res.json({ ok: true });
  });

  app.post('/api/admin/customers/merge', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as { primaryId?: unknown; secondaryId?: unknown };
    const primaryId = typeof body.primaryId === 'string' ? body.primaryId.trim() : '';
    const secondaryId = typeof body.secondaryId === 'string' ? body.secondaryId.trim() : '';
    if (!primaryId || !secondaryId || primaryId === secondaryId) {
      res.status(400).json({ error: 'Select two different customers to merge.' });
      return;
    }

    try {
      const merged = await mutateStoreState((state) => {
        const primary = state.customers.find((c) => c.id === primaryId);
        const secondary = state.customers.find((c) => c.id === secondaryId);
        if (!primary || !secondary) {
          throw new Error('One or both customer records were not found.');
        }

        const primaryEmail = (primary.email ?? '').trim().toLowerCase();
        const secondaryEmail = (secondary.email ?? '').trim().toLowerCase();

        // Preserve verified login credentials if either record has them.
        if (!primary.passwordHash && secondary.passwordHash) {
          primary.passwordHash = secondary.passwordHash;
          primary.tokenVersion = Math.max(primary.tokenVersion ?? 0, secondary.tokenVersion ?? 0);
        }
        primary.emailVerified = Boolean(primary.emailVerified || secondary.emailVerified);
        if (!primaryEmail && secondaryEmail) primary.email = secondaryEmail;
        if (!primary.phone && secondary.phone) primary.phone = secondary.phone;
        if (!primary.address && secondary.address) primary.address = secondary.address;
        if (!primary.city && secondary.city) primary.city = secondary.city;
        if (!primary.postalCode && secondary.postalCode) primary.postalCode = secondary.postalCode;
        if (secondary.tier === 'VIP') primary.tier = 'VIP';
        if (secondary.notes) {
          primary.notes = primary.notes
            ? `${primary.notes}\nMerged note (${secondary.email || secondary.phone || secondary.name}): ${secondary.notes}`.slice(0, 500)
            : secondary.notes.slice(0, 500);
        }

        // Deduplicate addresses by street+city.
        const existingAddrs = Array.isArray(primary.addresses) ? primary.addresses : [];
        const secondaryAddrs = Array.isArray(secondary.addresses) ? secondary.addresses : [];
        const addrKeys = new Set(
          existingAddrs.map((a) => `${(a.street ?? '').toLowerCase()}|${(a.city ?? '').toLowerCase()}`)
        );
        const combinedAddrs = [...existingAddrs];
        for (const a of secondaryAddrs) {
          const key = `${(a.street ?? '').toLowerCase()}|${(a.city ?? '').toLowerCase()}`;
          if (!addrKeys.has(key)) {
            addrKeys.add(key);
            combinedAddrs.push({ ...a, isDefault: combinedAddrs.length === 0 });
          }
        }
        primary.addresses = combinedAddrs;

        // Union saved IDs & notifications.
        primary.savedIds = Array.from(
          new Set([...(primary.savedIds ?? []), ...(secondary.savedIds ?? [])])
        );
        const seenNotifs = new Set((primary.notifications ?? []).map((n) => n.id));
        primary.notifications = [
          ...(primary.notifications ?? []),
          ...(secondary.notifications ?? []).filter((n) => !seenNotifs.has(n.id)),
        ].slice(0, 50);

        // Re-link orders & returns belonging to secondary email onto primary email (if primary has email).
        const resolvedPrimaryEmail = (primary.email ?? '').trim().toLowerCase();
        if (resolvedPrimaryEmail && secondaryEmail && secondaryEmail !== resolvedPrimaryEmail) {
          state.orders = state.orders.map((o) =>
            (o.email ?? '').trim().toLowerCase() === secondaryEmail
              ? { ...o, email: resolvedPrimaryEmail }
              : o
          );
          state.returns = state.returns.map((r) =>
            (r.email ?? '').trim().toLowerCase() === secondaryEmail
              ? { ...r, email: resolvedPrimaryEmail }
              : r
          );
        }

        state.customers = state.customers.filter((c) => c.id !== secondaryId);
        syncCustomerOrderStats(state, primary);
        appendActivity(
          state,
          `Merged duplicate customer ${secondary.name} into ${primary.name}`,
          'order',
          req.authUser!.name
        );
        return sanitizeCustomerForApi(primary);
      });

      res.json({ customer: merged, removedId: secondaryId });
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Unable to merge customers.',
      });
    }
  });

  // Store Settings & Email Templates
  const SETTINGS_FIELDS: ReadonlyArray<keyof StoreSettings> = [
    'storeName', 'storeEmail', 'storePhone', 'storeAddress', 'storeActive',
    'currency', 'exchangeRates', 'unpaidOrderHoldMinutes', 'bankTransferInstructions',
    'abandonedCartAutoEmailEnabled', 'abandonedCartDelayHours',
    'taxRatePercent', 'taxIncludedInPrices', 'promoBannerText',
    'promoCode', 'promoDiscountPercent', 'freeDeliveryThreshold',
    'standardShippingFee', 'expressShippingFee', 'shippingZones',
    'paymentProvider', 'allowCardPayments', 'allowPaystack', 'allowPayPal', 'allowBankTransfer',
    'requireAccountCheckout', 'requirePhoneCheckout', 'twoFactorEnabled',
    'sessionTimeoutHours', 'storefrontAnnouncementEnabled',
    'socialInstagram', 'socialTiktok', 'socialFacebook', 'metaPixelId',
    'googleAnalyticsId', 'googleAdsId', 'notifyOnNewOrder', 'notifyOnLowStock',
    'notifyCustomerOnShip', 'featuredColumns', 'featuredProductCount',
    'recommendedColumns', 'recommendedProductCount', 'minProductPhotos',
    'videoAutoplay', 'videoMaxDurationSec', 'enableFitPairing',
    'fitPairingCount', 'enableQuickView', 'enableImageSearch',
    'autoDetectCurrency', 'enableSupportWidget', 'supportWidgetLabel',
    'enablePwaBanner', 'pwaPromptHeadline', 'pwaPromptSubtext',
    'lookbookDefaultDiscountPercent', 'showFreeShippingBar', 'showLowStockBadges',
    'lowStockThreshold', 'enableFlyAnimations', 'enableStickyMobileAddToBag',
    'enableShareWishlist', 'autoRemoveSavedOnPurchase', 'enableEmailOtp',
    'whatsappEnabled', 'whatsappNumber', 'whatsappDefaultGreeting',
    'hideHeaderInAdmin', 'hideFooterInAdmin',
    'hideHeaderInAccount', 'hideFooterInAccount', 'stickyMobileAccountHeader',
    'pageWidths',
  ];

  app.put('/api/admin/settings', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    const patch = pickAllowedFields<StoreSettings>(req.body, SETTINGS_FIELDS);
    if (patch.socialInstagram !== undefined) {
      patch.socialInstagram = sanitizeExternalUrl(patch.socialInstagram) ?? '';
    }
    if (patch.socialTiktok !== undefined) {
      patch.socialTiktok = sanitizeExternalUrl(patch.socialTiktok) ?? '';
    }
    if (patch.socialFacebook !== undefined) {
      patch.socialFacebook = sanitizeExternalUrl(patch.socialFacebook) ?? '';
    }
    if (patch.promoDiscountPercent !== undefined) {
      patch.promoDiscountPercent = Math.min(100, Math.max(0, Number(patch.promoDiscountPercent) || 0));
    }
    if (patch.standardShippingFee !== undefined) {
      patch.standardShippingFee = Math.max(0, Number(patch.standardShippingFee) || 0);
    }
    if (patch.freeDeliveryThreshold !== undefined) {
      patch.freeDeliveryThreshold = Math.max(0, Number(patch.freeDeliveryThreshold) || 0);
    }
    if (patch.lowStockThreshold !== undefined) {
      patch.lowStockThreshold = Math.min(50, Math.max(1, Math.round(Number(patch.lowStockThreshold) || 5)));
    }
    if (patch.unpaidOrderHoldMinutes !== undefined) {
      patch.unpaidOrderHoldMinutes = Math.min(
        1440,
        Math.max(10, Math.round(Number(patch.unpaidOrderHoldMinutes) || 45))
      );
    }
    if (patch.abandonedCartDelayHours !== undefined) {
      patch.abandonedCartDelayHours = Math.min(
        168,
        Math.max(0.25, Number(patch.abandonedCartDelayHours) || 2)
      );
    }
    if (patch.bankTransferInstructions !== undefined) {
      patch.bankTransferInstructions = String(patch.bankTransferInstructions ?? '').slice(0, 1000);
    }
    const updated = await mutateStoreState((state) => {
      const prevRates = state.settings.exchangeRates ?? { GBP: 0.79, NGN: 1600 };
      const rawRates = patch.exchangeRates;
      const nextGbp =
        rawRates && Number.isFinite(Number(rawRates.GBP)) && Number(rawRates.GBP) > 0
          ? Number(rawRates.GBP)
          : prevRates.GBP;
      const nextNgn =
        rawRates && Number.isFinite(Number(rawRates.NGN)) && Number(rawRates.NGN) > 0
          ? Number(rawRates.NGN)
          : prevRates.NGN;

      state.settings = {
        ...state.settings,
        ...patch,
        exchangeRates: { GBP: nextGbp, NGN: nextNgn },
        pageWidths: {
          ...state.settings.pageWidths,
          ...(patch.pageWidths ?? {}),
        },
      };
      appendActivity(state, 'Updated store settings', 'settings', req.authUser!.name);
      return state.settings;
    });
    res.json({ settings: updated });
  });

  const EMAIL_TEMPLATE_FIELDS: ReadonlyArray<keyof EmailTemplateRecord> = [
    'enabled', 'headerTheme', 'accentColor', 'subject', 'preheader', 'eyebrow',
    'headline', 'greeting', 'bodyText', 'highlightBoxTitle', 'highlightBoxBody',
    'ctaLabel', 'ctaUrl', 'secondaryCtaLabel', 'secondaryCtaUrl', 'footerNote',
    'heroImageUrl', 'showHeroBanner', 'showOrderSummary', 'showTrackingTimeline',
    'showVerificationCode', 'showRecommendations', 'returnRejectedVariant', 'updatedAt',
  ];

  app.patch('/api/admin/email-templates/:id', requireEmailsRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id as EmailTemplateId;
    const patch = pickAllowedFields<EmailTemplateRecord>(req.body, EMAIL_TEMPLATE_FIELDS);
    if (patch.ctaUrl !== undefined) {
      patch.ctaUrl = sanitizeExternalUrl(patch.ctaUrl) ?? '';
    }
    if (patch.secondaryCtaUrl !== undefined) {
      patch.secondaryCtaUrl = sanitizeExternalUrl(patch.secondaryCtaUrl) ?? '';
    }
    if (patch.heroImageUrl !== undefined) {
      patch.heroImageUrl = sanitizeExternalUrl(patch.heroImageUrl) ?? '';
    }
    await mutateStoreState((state) => {
      state.emailTemplates = state.emailTemplates.map((tpl) =>
        tpl.id === id ? { ...tpl, ...patch, id: tpl.id } : tpl
      );
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/email-templates/:id/reset', requireEmailsRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id as EmailTemplateId;
    const seed = INITIAL_EMAIL_TEMPLATES.find((t) => t.id === id);
    if (!seed) {
      res.status(404).json({ error: 'Template not found.' });
      return;
    }
    await mutateStoreState((state) => {
      state.emailTemplates = state.emailTemplates.map((tpl) => (tpl.id === id ? seed : tpl));
      appendActivity(state, `Reset email template "${seed.name}" to default`, 'cms', req.authUser!.name);
    });
    res.json({ template: seed });
  });

  // Server-rendered Resend Email Endpoint (never accepts raw arbitrary HTML from clients)
  app.post('/api/admin/emails/send', requireEmailsRole, authLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as {
      to?: string;
      templateId?: EmailTemplateId;
      templateName?: string;
      orderNumber?: string;
      returnId?: string;
      customerName?: string;
      outcome?: 'Approved' | 'Rejected';
    };

    const to = String(body.to ?? '').trim().toLowerCase().slice(0, 254);
    const templateId = String(body.templateId ?? '').trim() as EmailTemplateId;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) || !templateId) {
      res.status(400).json({ error: 'Valid recipient email and templateId are required.' });
      return;
    }

    const state = await loadStoreState();
    const tplExists = state.emailTemplates.some((t) => t.id === templateId);
    if (!tplExists) {
      res.status(400).json({ error: 'Unknown email template.' });
      return;
    }

    const matchedOrder = body.orderNumber
      ? state.orders.find((o) => o.orderNumber === body.orderNumber)
      : undefined;
    const matchedReturn = body.returnId
      ? state.returns.find((r) => r.id === body.returnId)
      : undefined;

    const rendered = renderTransactionalOrderEmail({
      templateId,
      templates: state.emailTemplates,
      settings: state.settings,
      products: state.products,
      order: matchedOrder,
      returnRequest: matchedReturn,
      customerName: typeof body.customerName === 'string' ? body.customerName.slice(0, 80) : undefined,
      customerEmail: to,
      outcome: body.outcome === 'Rejected' ? 'Rejected' : 'Approved',
      baseUrl: getAppBaseUrl(req),
    });

    const delivery = await sendEmailViaResend({
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      storeName: state.settings.storeName,
      replyTo: state.settings.storeEmail,
    });

    if (!delivery.sent) {
      res.status(delivery.provider === 'unconfigured' ? 503 : 502).json({
        error: delivery.error || 'Resend email failed.',
        provider: delivery.provider,
      });
      return;
    }

    const dispatches = await mutateStoreState((s) => {
      const entry = createTestEmailDispatch({
        recipientEmail: to,
        subject: rendered.subject,
        body: rendered.text,
        orderNumber: matchedOrder?.orderNumber,
      });
      s.dispatches = [entry, ...s.dispatches].slice(0, 80);
      appendActivity(
        s,
        `Sent "${body.templateName || rendered.subject}" via Resend to ${to}`,
        'marketing',
        req.authUser!.name
      );
      return s.dispatches;
    });

    res.json({
      ok: true,
      provider: 'resend',
      messageId: delivery.messageId,
      dispatches,
    });
  });

  // Migrate / Reset clean catalog & CMS data into active database (Admin-only)
  app.post('/api/admin/migrate-catalog', requireOwner, async (req: AuthenticatedRequest, res: Response) => {
    const clean = createCleanInitialState();
    const result = await mutateStoreState((state) => {
      state.products = clean.products;
      state.categories = clean.categories;
      state.collections = clean.collections;
      state.couriers = clean.couriers;
      state.featuredBrands = clean.featuredBrands;
      state.storePages = clean.storePages;
      state.blogPosts = clean.blogPosts;
      state.emailTemplates = clean.emailTemplates;
      const activeEngine = getSupabaseStatus().schemaReady ? 'supabase' : 'local-store';
      appendActivity(
        state,
        `Migrated catalog & CMS (${clean.products.length} products) to ${activeEngine}`,
        'settings',
        req.authUser!.name
      );
      return {
        dbEngine: activeEngine,
        productsCount: state.products.length,
        categoriesCount: state.categories.length,
        collectionsCount: state.collections.length,
      };
    });
    recordSecurityEvent('admin_migrate_catalog', req, { actor: req.authUser!.sub });
    res.json({ ok: true, ...result });
  });

  // ==================== ABANDONED CARTS & MEDIA UPLOADS ====================

  app.post('/api/abandoned-carts/capture', publicLookupLimiter, async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const customerName = String(req.body?.customerName ?? '').trim().slice(0, 100);
    const itemsSummary = String(req.body?.itemsSummary ?? '').trim().slice(0, 240);
    const rawVal = Number(req.body?.value ?? 0);
    const value = Number.isFinite(rawVal) && rawVal >= 0 ? Number(rawVal.toFixed(2)) : 0;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !itemsSummary) {
      res.status(400).json({ error: 'Valid email and cart summary are required.' });
      return;
    }

    await mutateStoreState((state) => {
      const existing = state.abandonedCarts.find((c) => c.email.toLowerCase() === email);
      if (existing) {
        existing.customerName = customerName || existing.customerName;
        existing.itemsSummary = itemsSummary;
        existing.value = value;
        existing.leftAt = nowLabel();
        existing.leftAtIso = new Date().toISOString();
      } else {
        state.abandonedCarts = [
          {
            id: `ac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            customerName: customerName || email.split('@')[0] || 'Shopper',
            email,
            itemsSummary,
            value,
            leftAt: nowLabel(),
            leftAtIso: new Date().toISOString(),
            reminded: false,
          },
          ...state.abandonedCarts,
        ].slice(0, 200);
      }
    });
    res.json({ ok: true });
  });

  // Public rate-limited restock alert subscription
  app.post('/api/restock-alerts', publicLookupLimiter, async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const productId = String(req.body?.productId ?? '').trim().slice(0, 120);
    const size = typeof req.body?.size === 'string' ? req.body.size.trim().slice(0, 40) : undefined;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !productId) {
      res.status(400).json({ error: 'Valid email and productId are required.' });
      return;
    }

    try {
      const outcome = await mutateStoreState((state) => {
        const product = state.products.find((p) => p.id === productId);
        if (!product) {
          throw new Error('PRODUCT_NOT_FOUND');
        }
        const alerts = state.restockAlerts ?? [];
        const duplicate = alerts.some(
          (a) =>
            !a.notified &&
            a.productId === productId &&
            a.email.toLowerCase() === email &&
            (a.size ?? '') === (size ?? '')
        );
        if (duplicate) {
          return { alreadySubscribed: true };
        }
        alerts.unshift({
          id: `rs-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          productId: product.id,
          productTitle: product.title,
          size: size || undefined,
          email,
          createdAtIso: new Date().toISOString(),
          notified: false,
        });
        state.restockAlerts = alerts.slice(0, 500);
        return { alreadySubscribed: false };
      });
      res.status(201).json({ ok: true, alreadySubscribed: outcome.alreadySubscribed });
    } catch (err) {
      if (err instanceof Error && err.message === 'PRODUCT_NOT_FOUND') {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.status(500).json({ error: 'Unable to save restock alert right now.' });
    }
  });

  app.post('/api/admin/abandoned-carts/remind', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.body?.id ?? '').trim();
    if (!id) {
      res.status(400).json({ error: 'Cart ID is required.' });
      return;
    }

    const state = await loadStoreState();
    const cart = state.abandonedCarts.find((c) => c.id === id);
    if (!cart) {
      res.status(404).json({ error: 'Abandoned cart not found.' });
      return;
    }

    let emailDelivery: {
      sent: boolean;
      provider: 'resend' | 'unconfigured';
      messageId?: string;
      error?: string;
    } = { sent: false, provider: isResendConfigured() ? 'resend' : 'unconfigured' };

    if (isResendConfigured()) {
      const rendered = renderTransactionalOrderEmail({
        templateId: 'abandoned_cart',
        templates: state.emailTemplates,
        settings: state.settings,
        products: state.products,
        customerName: cart.customerName,
        customerEmail: cart.email,
        baseUrl: getAppBaseUrl(req),
      });
      if (rendered.enabled) {
        emailDelivery = await sendEmailViaResend({
          to: cart.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          storeName: state.settings.storeName,
          replyTo: state.settings.storeEmail,
        });
      }
    }

    const updatedCart = await mutateStoreState((mutable) => {
      const target = mutable.abandonedCarts.find((c) => c.id === id);
      if (target) {
        target.reminded = emailDelivery.sent || target.reminded;
        if (emailDelivery.sent) {
          target.remindedAtIso = new Date().toISOString();
          appendActivity(
            mutable,
            `Sent abandoned cart reminder to ${target.email}`,
            'marketing',
            req.authUser!.name
          );
        }
      }
      return target ?? cart;
    });

    res.json({ ok: true, cart: updatedCart, emailDelivery });
  });

  function hasValidMediaSignature(buf: Buffer, mimeType: string): boolean {
    if (buf.length < 12) return false;
    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (mimeType === 'image/gif') {
      return buf.subarray(0, 4).toString('ascii') === 'GIF8';
    }
    if (mimeType === 'image/webp') {
      return (
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') {
      return buf.subarray(4, 8).toString('ascii') === 'ftyp';
    }
    if (mimeType === 'video/webm') {
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    }
    return false;
  }

  const MIME_TO_EXT: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  };

  app.post('/api/admin/media/upload', requireMediaRole, async (req: AuthenticatedRequest, res: Response) => {
    const dataUrl = String(req.body?.dataUrl ?? '').trim();
    const rawFolder = String(req.body?.folder ?? 'products').trim().toLowerCase();
    const folder = /^[a-z0-9_-]{1,32}$/.test(rawFolder) ? rawFolder : 'products';

    const match = /^data:(image\/(?:jpeg|jpg|png|webp|gif)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=\s]+)$/.exec(
      dataUrl
    );
    if (!match) {
      res.status(400).json({
        error: 'Unsupported media format. Upload JPG, PNG, WEBP, GIF, MP4, WEBM, or MOV files only (no SVG).',
      });
      return;
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const ext = MIME_TO_EXT[mimeType];
    if (!ext) {
      res.status(400).json({ error: 'Unsupported media MIME type.' });
      return;
    }

    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    const maxBytes = 4 * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > maxBytes) {
      res.status(400).json({ error: 'Media file must be between 1 byte and 4 MB.' });
      return;
    }
    if (!hasValidMediaSignature(buffer, mimeType)) {
      res.status(400).json({ error: 'File contents do not match the declared image/video type.' });
      return;
    }

    const objectName = `${folder}/${crypto.randomUUID()}.${ext}`;
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { error: uploadErr } = await sb.storage
          .from('store-media')
          .upload(objectName, buffer, {
            contentType: mimeType,
            cacheControl: '31536000',
            upsert: false,
          });
        if (!uploadErr) {
          const { data: pubData } = sb.storage.from('store-media').getPublicUrl(objectName);
          if (pubData?.publicUrl) {
            res.status(201).json({
              url: pubData.publicUrl,
              storage: 'supabase',
              mimeType,
              sizeBytes: buffer.length,
            });
            return;
          }
        }
      } catch {
        // Fallback to local uploads directory when store-media bucket is unavailable
      }
    }

    const baseDir = path.resolve(process.cwd(), 'public', 'uploads');
    const targetPath = path.resolve(baseDir, objectName);
    if (!targetPath.startsWith(baseDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination path.' });
      return;
    }
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({
      url: `/uploads/${objectName}`,
      storage: 'local',
      mimeType,
      sizeBytes: buffer.length,
    });
  });

  // ==================== VISUAL IMAGE SEARCH (GEMINI) ====================

  const sanitizeSafeImageUrl = (raw?: string): string => {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/')) return trimmed;
    const ext = sanitizeExternalUrl(trimmed);
    return ext ?? '';
  };

  app.post('/api/search/image', imageSearchLimiter, async (req: Request, res: Response) => {
    const dataUrl = String(req.body?.dataUrl ?? '').trim();
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Please upload a valid JPG, PNG, or WEBP product photo.',
      });
      return;
    }

    const mimeType = (match[1] === 'image/jpg' ? 'image/jpeg' : match[1]) as
      | 'image/jpeg'
      | 'image/png'
      | 'image/webp';
    const cleanBase64 = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    const maxBytes = 4 * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > maxBytes) {
      res.status(400).json({ error: 'Search image must be between 1 byte and 4 MB.' });
      return;
    }
    if (!hasValidMediaSignature(buffer, mimeType)) {
      res.status(400).json({ error: 'Uploaded file does not match a valid JPG, PNG, or WEBP image.' });
      return;
    }

    const stateCheck = await loadStoreState();
    if (stateCheck.settings.enableImageSearch === false) {
      res.status(403).json({ error: 'Visual image search is currently turned off by the store admin.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'Visual image search is not configured yet (missing GEMINI_API_KEY on server).',
      });
      return;
    }

    try {
      const attributes = await analyzeProductSearchImage(cleanBase64, mimeType);
      const updated = await mutateStoreState((state) => {
        state.analytics.imageSearchCount = (state.analytics.imageSearchCount ?? 0) + 1;
        state.analytics.searchCount = (state.analytics.searchCount ?? 0) + 1;
        return {
          results: rankProductsByImageAttributes(state.products, attributes),
          imageSearchCount: state.analytics.imageSearchCount,
        };
      });
      res.json({
        attributes,
        results: updated.results,
        imageSearchCount: updated.imageSearchCount,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze search image.';
      if (msg === 'GEMINI_NOT_CONFIGURED') {
        res.status(503).json({ error: 'Visual image search is not configured yet.' });
        return;
      }
      console.error('[image-search] failed:', msg);
      res.status(502).json({
        error: 'Could not analyze that photo right now. Please try again with a clearer image.',
      });
    }
  });

  // ==================== ADMIN CSV PRODUCT IMPORT ====================

  app.post('/api/admin/products/import', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const rawList = Array.isArray(req.body?.products) ? req.body.products : [];
    if (rawList.length === 0 || rawList.length > 200) {
      res.status(400).json({ error: 'Provide between 1 and 200 product rows to import.' });
      return;
    }

    const result = await mutateStoreState((state) => {
      let created = 0;
      let updated = 0;
      let skipped = 0;
      const errors: string[] = [];

      rawList.forEach((raw: Record<string, unknown>, idx: number) => {
        const title = String(raw?.title ?? '').trim().slice(0, 140);
        const price = Number(raw?.price);
        if (!title || !Number.isFinite(price) || price < 0) {
          skipped++;
          errors.push(`Row ${idx + 1}: missing valid title or price.`);
          return;
        }
        const sku = String(raw?.sku ?? '').trim().slice(0, 64);
        const id = String(raw?.id ?? '').trim().slice(0, 64);
        const deptRaw = String(raw?.department ?? 'women').trim().toLowerCase();
        const department: Product['department'] = deptRaw === 'men' ? 'men' : 'women';
        const stock = Math.max(0, Math.floor(Number(raw?.stock) || 0));
        const originalPriceNum = raw?.originalPrice !== undefined && raw?.originalPrice !== '' ? Number(raw.originalPrice) : undefined;
        const originalPrice = originalPriceNum && Number.isFinite(originalPriceNum) && originalPriceNum > 0 ? originalPriceNum : undefined;
        const brand = String(raw?.brand ?? 'OVAII').trim().slice(0, 80) || 'OVAII';
        const category = String(raw?.category ?? 'Tops & Knitwear').trim().slice(0, 60) || 'Tops & Knitwear';
        const color = String(raw?.color ?? 'Black').trim().slice(0, 40) || 'Black';
        const statusRaw = String(raw?.status ?? 'Published').trim();
        const status: Product['status'] =
          statusRaw === 'Draft' || statusRaw === 'Archived' ? statusRaw : 'Published';
        const imgUrl = sanitizeSafeImageUrl(
          typeof raw?.image === 'string'
            ? raw.image
            : (raw?.image as { src?: string } | undefined)?.src
        );
        const sizes = Array.isArray(raw?.sizes)
          ? raw.sizes.map((s) => String(s).trim()).filter(Boolean).slice(0, 15)
          : String(raw?.sizes ?? 'XS,S,M,L,XL')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 15);
        const isPreOrder = raw?.isPreOrder === true || String(raw?.isPreOrder ?? '').toLowerCase() === 'true';
        const dropDateIso = String(raw?.dropDateIso ?? '').trim();
        const dropLabel = String(raw?.dropLabel ?? '').trim().slice(0, 60);

        const existing = state.products.find(
          (p) => (id && p.id === id) || (sku && p.sku && p.sku.toLowerCase() === sku.toLowerCase())
        );
        if (existing) {
          existing.title = title;
          existing.price = price;
          existing.stock = stock;
          existing.brand = brand;
          existing.category = category;
          existing.department = department;
          existing.status = status;
          existing.color = color;
          if (originalPrice !== undefined) existing.originalPrice = originalPrice;
          if (sku) existing.sku = sku;
          if (sizes.length > 0) existing.sizes = sizes;
          if (imgUrl) {
            existing.image = { ...existing.image, src: imgUrl };
          }
          existing.isPreOrder = isPreOrder;
          existing.dropDateIso = dropDateIso && Number.isFinite(Date.parse(dropDateIso)) ? dropDateIso : undefined;
          existing.dropLabel = dropLabel || undefined;
          updated++;
        } else {
          const defaultImg = imgUrl || '/assets/products/sneaker_adidas_falcon.jpg';
          const nextProd: Product = {
            id: id || `prod-csv-${Date.now()}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
            sku: sku || `SKU-${Date.now().toString().slice(-5)}-${idx}`,
            status,
            department,
            brand,
            title,
            category,
            fit: 'Regular',
            price,
            originalPrice,
            stock,
            color,
            colourways: [
              {
                id: `cw-${Date.now()}-${idx}`,
                name: color,
                image: { src: defaultImg },
              },
            ],
            sizes: sizes.length > 0 ? sizes : ['XS', 'S', 'M', 'L', 'XL'],
            isNew: true,
            featured: false,
            image: { src: defaultImg },
            gallery: [{ src: defaultImg }],
            alt: title,
            description: String(raw?.description ?? `${brand} ${title}`).trim().slice(0, 800),
            sizeAndFit: ['Relaxed everyday fit'],
            productDetails: [`Category: ${category}`],
            composition: 'See garment care label',
            care: 'Follow care label instructions',
            aboutMe: `${brand} seasonal wardrobe piece.`,
            modelNote: 'Model wears size M',
            rating: 0,
            reviewCount: 0,
            reviews: [],
            lookProductIds: [],
            isPreOrder,
            dropDateIso: dropDateIso && Number.isFinite(Date.parse(dropDateIso)) ? dropDateIso : undefined,
            dropLabel: dropLabel || undefined,
          };
          state.products = [nextProd, ...state.products];
          created++;
        }
      });

      appendActivity(
        state,
        `CSV imported ${created} new & updated ${updated} products`,
        'product',
        req.authUser!.name
      );
      return { created, updated, skipped, errors, products: state.products };
    });

    res.json({ ok: true, ...result });
  });

  // ==================== SHOPPABLE LOOKBOOKS CRUD ====================

  const LOOKBOOK_FIELDS: ReadonlyArray<keyof LookbookItem> = [
    'title',
    'subtitle',
    'description',
    'coverImage',
    'department',
    'productIds',
    'bundleDiscountPercent',
    'featured',
    'status',
  ];

  app.post('/api/admin/lookbooks', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const safe = pickAllowedFields<LookbookItem>(req.body, LOOKBOOK_FIELDS);
    const title = String(safe.title ?? '').trim().slice(0, 100);
    if (!title) {
      res.status(400).json({ error: 'Lookbook title is required.' });
      return;
    }
    const lookbooksRes = await mutateStoreState((state) => {
      const next: LookbookItem = {
        id: `look-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        title,
        subtitle: String(safe.subtitle ?? '').trim().slice(0, 140),
        description: String(safe.description ?? '').trim().slice(0, 400) || undefined,
        coverImage: sanitizeSafeImageUrl(safe.coverImage) || '/assets/products/sneaker_adidas_falcon.jpg',
        department: safe.department === 'women' || safe.department === 'men' ? safe.department : 'all',
        productIds: Array.isArray(safe.productIds)
          ? Array.from(new Set(safe.productIds.map((v) => String(v).trim()).filter(Boolean))).slice(0, 12)
          : [],
        bundleDiscountPercent: Math.min(50, Math.max(0, Number(safe.bundleDiscountPercent) || 0)),
        featured: Boolean(safe.featured),
        status: safe.status === 'Hidden' ? 'Hidden' : 'Active',
      };
      state.lookbooks = [next, ...(state.lookbooks ?? [])];
      appendActivity(state, `Created lookbook "${next.title}"`, 'lookbook', req.authUser!.name);
      return { lookbook: next, lookbooks: state.lookbooks };
    });
    res.status(201).json(lookbooksRes);
  });

  app.patch('/api/admin/lookbooks/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const safe = pickAllowedFields<LookbookItem>(req.body, LOOKBOOK_FIELDS);
    const updated = await mutateStoreState((state) => {
      const list = state.lookbooks ?? [];
      const idx = list.findIndex((lb) => lb.id === req.params.id);
      if (idx === -1) return null;
      const existing = list[idx];
      const next: LookbookItem = {
        ...existing,
        ...safe,
        title: safe.title !== undefined ? String(safe.title).trim().slice(0, 100) || existing.title : existing.title,
        subtitle: safe.subtitle !== undefined ? String(safe.subtitle).trim().slice(0, 140) : existing.subtitle,
        coverImage: safe.coverImage !== undefined ? sanitizeSafeImageUrl(safe.coverImage) || existing.coverImage : existing.coverImage,
        productIds: Array.isArray(safe.productIds)
          ? Array.from(new Set(safe.productIds.map((v) => String(v).trim()).filter(Boolean))).slice(0, 12)
          : existing.productIds,
        bundleDiscountPercent:
          safe.bundleDiscountPercent !== undefined
            ? Math.min(50, Math.max(0, Number(safe.bundleDiscountPercent) || 0))
            : existing.bundleDiscountPercent,
      };
      list[idx] = next;
      state.lookbooks = list;
      appendActivity(state, `Updated lookbook "${next.title}"`, 'lookbook', req.authUser!.name);
      return { lookbook: next, lookbooks: list };
    });
    if (!updated) {
      res.status(404).json({ error: 'Lookbook not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/lookbooks/:id', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const lookbooks = await mutateStoreState((state) => {
      const next = (state.lookbooks ?? []).filter((lb) => lb.id !== req.params.id);
      state.lookbooks = next;
      appendActivity(state, 'Deleted a shoppable lookbook', 'lookbook', req.authUser!.name);
      return next;
    });
    res.json({ ok: true, lookbooks });
  });

  // ==================== DROP WAITLIST ====================

  app.post('/api/drops/waitlist', publicLookupLimiter, async (req: Request, res: Response) => {
    const productId = String(req.body?.productId ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    if (!productId || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Valid product ID and email address are required.' });
      return;
    }
    const outcome = await mutateStoreState((state) => {
      const product = state.products.find((p) => p.id === productId);
      if (!product) return { notFound: true as const };
      const list = state.dropWaitlist ?? [];
      const existing = list.find(
        (w) => w.productId === productId && w.email.toLowerCase() === email && !w.notified
      );
      if (existing) return { notFound: false as const, alreadySubscribed: true };
      const next: DropWaitlistRecord = {
        id: `dw-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        productId,
        productTitle: product.title,
        email,
        createdAtIso: new Date().toISOString(),
        notified: false,
      };
      state.dropWaitlist = [next, ...list].slice(0, 1000);
      return { notFound: false as const, alreadySubscribed: false };
    });
    if (outcome.notFound) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.status(201).json({ ok: true, alreadySubscribed: outcome.alreadySubscribed });
  });

  app.get('/api/admin/drops/waitlist', requireMarketingRole, async (_req: AuthenticatedRequest, res: Response) => {
    const state = await loadStoreState();
    res.json({ dropWaitlist: state.dropWaitlist ?? [] });
  });

  app.post('/api/admin/drops/notify', requireMarketingRole, async (req: AuthenticatedRequest, res: Response) => {
    const productId = String(req.body?.productId ?? '').trim();
    if (!productId) {
      res.status(400).json({ error: 'Product ID is required.' });
      return;
    }
    if (!isResendConfigured()) {
      res.status(503).json({ error: 'RESEND_API_KEY is not configured to send drop notifications.' });
      return;
    }
    const state = await loadStoreState();
    const product = state.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const targets = (state.dropWaitlist ?? []).filter((w) => w.productId === productId && !w.notified);
    let sentCount = 0;
    let failedCount = 0;
    const notifiedIds = new Set<string>();
    const safeTitle = escapeHtmlForEmail(product.title);
    const safeBrand = escapeHtmlForEmail(product.brand);
    const safeStore = escapeHtmlForEmail(state.settings.storeName || 'OVAII');
    const baseUrl = process.env.APP_URL?.trim().replace(/\/+$/, '') || 'http://localhost:3000';
    const link = `${baseUrl}/?route=product&id=${encodeURIComponent(product.id)}`;
    for (const sub of targets) {
      const sendRes = await sendEmailViaResend({
        to: sub.email,
        subject: `It's live: ${product.title} at ${state.settings.storeName || 'OVAII'}`,
        storeName: state.settings.storeName,
        replyTo: state.settings.storeEmail,
        text: `${product.title} by ${product.brand} is now live! Shop it here: ${link}`,
        html: `<div style="font-family:Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;color:#111"><p style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#666">${safeStore} · Drop Live</p><h1 style="font-size:22px;margin:8px 0 12px">${safeTitle} is live</h1><p style="font-size:14px;line-height:1.5;color:#333">${safeBrand} is now available to shop. Quantities are limited.</p><p style="margin-top:20px"><a href="${escapeHtmlForEmail(link)}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;text-decoration:none;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">Shop Now</a></p></div>`,
      });
      if (sendRes.sent) {
        sentCount++;
        notifiedIds.add(sub.id);
      } else {
        failedCount++;
      }
    }
    const updatedList = await mutateStoreState((s) => {
      const nowIso = new Date().toISOString();
      s.dropWaitlist = (s.dropWaitlist ?? []).map((w) =>
        notifiedIds.has(w.id) ? { ...w, notified: true, notifiedAtIso: nowIso } : w
      );
      appendActivity(
        s,
        `Sent drop alert for "${product.title}" (${sentCount} delivered)`,
        'marketing',
        req.authUser!.name
      );
      return s.dropWaitlist;
    });
    res.json({ ok: true, sentCount, failedCount, dropWaitlist: updatedList });
  });

  app.post('/api/admin/inventory/low-stock-alert', requireInventoryRole, async (req: AuthenticatedRequest, res: Response) => {
    const state = await loadStoreState();
    const threshold = Math.min(50, Math.max(1, Math.round(Number(state.settings.lowStockThreshold) || 5)));
    const lowItems = state.products
      .filter((p) => p.stock <= threshold)
      .sort((a, b) => a.stock - b.stock);

    if (lowItems.length === 0) {
      res.json({
        ok: true,
        count: 0,
        threshold,
        emailDelivery: { sent: false, provider: isResendConfigured() ? 'resend' : 'unconfigured' },
      });
      return;
    }

    const recipient = state.settings.storeEmail?.trim();
    if (!recipient) {
      res.status(400).json({ error: 'Set a Store Email in Settings before sending inventory alerts.' });
      return;
    }

    const safeStore = escapeHtmlForEmail(state.settings.storeName || 'OVAII');
    const safeRows = lowItems
      .map(
        (p) =>
          `<tr><td style="padding:8px 6px;border-bottom:1px solid #eee">${escapeHtmlForEmail(p.title)}</td><td style="padding:8px 6px;border-bottom:1px solid #eee;color:#666">${escapeHtmlForEmail(p.sku || p.id)}</td><td style="padding:8px 6px;border-bottom:1px solid #eee;font-weight:bold;color:${p.stock <= 0 ? '#d01345' : '#b45309'};text-align:right">${p.stock <= 0 ? 'Out of stock' : `${p.stock} left`}</td></tr>`
      )
      .join('');
    const emailDelivery = await sendEmailViaResend({
      to: recipient,
      subject: `[Low Stock Report] ${lowItems.length} item${lowItems.length === 1 ? '' : 's'} at or below ${threshold} units`,
      storeName: state.settings.storeName,
      text: lowItems.map((p) => `${p.title} (${p.sku || p.id}): ${p.stock} left`).join('\n'),
      html: `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;color:#111"><p style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#b45309">${safeStore} · Inventory Alert</p><h1 style="font-size:20px;margin:8px 0 12px">${lowItems.length} low-stock product${lowItems.length === 1 ? '' : 's'} (&le; ${threshold} units)</h1><table style="width:100%;border-collapse:collapse;font-size:13px">${safeRows}</table></div>`,
    });

    await mutateStoreState((s) => {
      appendActivity(
        s,
        `Sent low-stock alert (${lowItems.length} items ≤ ${threshold})`,
        'product',
        req.authUser!.name
      );
    });

    res.json({ ok: true, count: lowItems.length, threshold, emailDelivery });
  });

  // ==================== CUSTOMER SUPPORT INBOX (TWO-WAY LIVE + TEAM ASSIGNMENT) ====================

  function resolveOptionalCustomerFromReq(req: Request, state: StoreDatabaseState) {
    const token = extractBearerToken(req);
    if (!token) return null;
    const payload = verifyAuthToken(token);
    if (!payload || payload.kind !== 'customer') return null;
    const cust = state.customers.find(
      (c) =>
        c.id === payload.sub &&
        c.status !== 'Suspended' &&
        (c.tokenVersion ?? 0) === (payload.ver ?? 0)
    );
    return cust ?? null;
  }

  function parseSupportGuestTokens(rawHeader: unknown): Record<string, string> {
    if (typeof rawHeader !== 'string' || !rawHeader.trim()) return {};
    try {
      const parsed = JSON.parse(rawHeader);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
          out[k] = v.trim();
        }
      }
      return out;
    } catch {
      return {};
    }
  }

  function customerCanAccessInquiry(
    req: Request,
    state: StoreDatabaseState,
    inq: SupportInquiry
  ): boolean {
    const signedCustomer = resolveOptionalCustomerFromReq(req, state);
    if (
      signedCustomer &&
      (signedCustomer.email ?? '').trim().toLowerCase() === (inq.email ?? '').trim().toLowerCase()
    ) {
      return true;
    }
    const singleToken = String(req.headers['x-support-token'] ?? '').trim();
    if (singleToken && inq.accessToken && constantTimeStringEqual(singleToken, inq.accessToken)) {
      return true;
    }
    const tokenMap = parseSupportGuestTokens(req.headers['x-support-tokens']);
    const mapped = tokenMap[inq.id];
    if (mapped && inq.accessToken && constantTimeStringEqual(mapped, inq.accessToken)) {
      return true;
    }
    return false;
  }

  function staffCanAccessSupportInquiry(req: AuthenticatedRequest, inq: SupportInquiry): boolean {
    const role = req.authUser?.role ?? 'Manager';
    if (role === 'Admin' || role === 'Manager' || role === 'Order Manager') return true;
    return inq.assignedToId === req.authUser?.sub;
  }

  app.post('/api/support/inquiries', supportLimiter, async (req: Request, res: Response) => {
    const customerName = String(req.body?.customerName ?? '').trim().slice(0, 120);
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const subject = String(req.body?.subject ?? '').trim().slice(0, 140);
    const message = String(req.body?.message ?? '').trim().slice(0, 2000);
    const orderNumber = String(req.body?.orderNumber ?? '').trim().slice(0, 48);

    if (!customerName || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !subject || !message) {
      res.status(400).json({ error: 'Please complete name, valid email, subject, and message.' });
      return;
    }

    const accessToken = crypto.randomBytes(16).toString('hex');
    const inquiry = await mutateStoreState((state) => {
      const nowIso = new Date().toISOString();
      const nowText = nowLabel();
      const next: SupportInquiry = {
        id: `sup-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        orderNumber: orderNumber || undefined,
        customerName,
        email,
        subject,
        message,
        status: 'Open',
        createdAt: nowText,
        createdAtIso: nowIso,
        updatedAt: nowText,
        updatedAtIso: nowIso,
        unreadForAdmin: true,
        unreadForCustomer: false,
        accessToken,
        replies: [
          {
            id: `rep-${Date.now()}`,
            sender: 'customer',
            authorName: customerName,
            message,
            sentAt: nowText,
            sentAtIso: nowIso,
          },
        ],
      };
      state.supportInquiries = [next, ...(state.supportInquiries ?? [])].slice(0, 500);
      appendActivity(state, `New support chat "${subject}" from ${customerName}`, 'support', customerName);
      return next;
    });

    res.status(201).json({
      ok: true,
      inquiryId: inquiry.id,
      accessToken,
      inquiry: sanitizeSupportForCustomer(inquiry),
    });
  });

  app.get('/api/support/inquiries', async (req: Request, res: Response) => {
    const state = await loadStoreState();
    const signedCustomer = resolveOptionalCustomerFromReq(req, state);
    const customerEmail = (signedCustomer?.email ?? '').trim().toLowerCase();
    const tokenMap = parseSupportGuestTokens(req.headers['x-support-tokens']);

    if (!customerEmail && Object.keys(tokenMap).length === 0) {
      res.json({ supportInquiries: [] });
      return;
    }

    const matching = (state.supportInquiries ?? [])
      .filter((inq) => {
        if (customerEmail && (inq.email ?? '').trim().toLowerCase() === customerEmail) return true;
        const tok = tokenMap[inq.id];
        return Boolean(tok && inq.accessToken && constantTimeStringEqual(tok, inq.accessToken));
      })
      .map(sanitizeSupportForCustomer)
      .sort((a, b) =>
        (b.updatedAtIso ?? b.createdAtIso).localeCompare(a.updatedAtIso ?? a.createdAtIso)
      );

    res.json({ supportInquiries: matching });
  });

  app.get('/api/support/inquiries/:id', async (req: Request, res: Response) => {
    const markRead = req.query.markRead === '1' || req.query.markRead === 'true';
    const state = await loadStoreState();
    const found = (state.supportInquiries ?? []).find((i) => i.id === req.params.id);
    if (!found || !customerCanAccessInquiry(req, state, found)) {
      res.status(404).json({ error: 'Support conversation not found.' });
      return;
    }

    if (markRead && found.unreadForCustomer) {
      const updated = await mutateStoreState((s) => {
        const target = (s.supportInquiries ?? []).find((i) => i.id === req.params.id);
        if (!target) return null;
        target.unreadForCustomer = false;
        return sanitizeSupportForCustomer(target);
      });
      if (updated) {
        res.json({ inquiry: updated });
        return;
      }
    }

    res.json({ inquiry: sanitizeSupportForCustomer(found) });
  });

  app.post('/api/support/inquiries/:id/reply', supportLimiter, async (req: Request, res: Response) => {
    const message = String(req.body?.message ?? '').trim().slice(0, 2000);
    const reopen = Boolean(req.body?.reopen);
    if (!message) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const result = await mutateStoreState((state) => {
      const item = (state.supportInquiries ?? []).find((i) => i.id === req.params.id);
      if (!item || !customerCanAccessInquiry(req, state, item)) {
        return { errorStatus: 404 as const, error: 'Support conversation not found.' };
      }
      if (isSupportResolved(item.status) && !reopen) {
        return {
          errorStatus: 400 as const,
          error: 'This conversation is marked resolved. Reopen it to send another message.',
        };
      }
      const nowIso = new Date().toISOString();
      const nowText = nowLabel();
      item.replies = [
        ...(item.replies ?? []),
        {
          id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          sender: 'customer',
          authorName: item.customerName,
          message,
          sentAt: nowText,
          sentAtIso: nowIso,
        },
      ];
      item.status = item.assignedToId ? 'In Progress' : 'Open';
      item.resolvedAt = undefined;
      item.resolvedBy = undefined;
      item.unreadForAdmin = true;
      item.unreadForCustomer = false;
      item.updatedAt = nowText;
      item.updatedAtIso = nowIso;
      appendActivity(state, `Customer reply on "${item.subject}"`, 'support', item.customerName);
      return { inquiry: sanitizeSupportForCustomer(item) };
    });

    if ('errorStatus' in result && result.errorStatus) {
      res.status(result.errorStatus).json({ error: result.error });
      return;
    }
    res.json({ inquiry: (result as { inquiry: SupportInquiry }).inquiry });
  });

  app.post('/api/support/inquiries/:id/reopen', supportLimiter, async (req: Request, res: Response) => {
    const updated = await mutateStoreState((state) => {
      const item = (state.supportInquiries ?? []).find((i) => i.id === req.params.id);
      if (!item || !customerCanAccessInquiry(req, state, item)) return null;
      const nowIso = new Date().toISOString();
      const nowText = nowLabel();
      item.status = item.assignedToId ? 'In Progress' : 'Open';
      item.resolvedAt = undefined;
      item.resolvedBy = undefined;
      item.satisfaction = null;
      item.unreadForAdmin = true;
      item.updatedAt = nowText;
      item.updatedAtIso = nowIso;
      appendActivity(state, `Customer reopened chat "${item.subject}"`, 'support', item.customerName);
      return sanitizeSupportForCustomer(item);
    });

    if (!updated) {
      res.status(404).json({ error: 'Support conversation not found.' });
      return;
    }
    res.json({ inquiry: updated });
  });

  app.post('/api/support/inquiries/:id/feedback', supportLimiter, async (req: Request, res: Response) => {
    const rating = req.body?.rating;
    if (rating !== 'helpful' && rating !== 'needs_help') {
      res.status(400).json({ error: 'Invalid feedback rating.' });
      return;
    }
    const updated = await mutateStoreState((state) => {
      const item = (state.supportInquiries ?? []).find((i) => i.id === req.params.id);
      if (!item || !customerCanAccessInquiry(req, state, item)) return null;
      item.satisfaction = rating;
      return sanitizeSupportForCustomer(item);
    });
    if (!updated) {
      res.status(404).json({ error: 'Support conversation not found.' });
      return;
    }
    res.json({ inquiry: updated });
  });

  app.get('/api/admin/support', requireStaff, async (req: AuthenticatedRequest, res: Response) => {
    const state = await loadStoreState();
    const role = req.authUser?.role ?? 'Manager';
    const canSeeAll = role === 'Admin' || role === 'Manager' || role === 'Order Manager';
    const list = (state.supportInquiries ?? [])
      .filter((i) => canSeeAll || i.assignedToId === req.authUser!.sub)
      .map(sanitizeSupportForAdmin);
    res.json({
      supportInquiries: list,
      assignees: getActiveSupportAssignees(state),
    });
  });

  app.patch('/api/admin/support/:id', requireStaff, async (req: AuthenticatedRequest, res: Response) => {
    const rawStatus = req.body?.status !== undefined ? String(req.body.status) : undefined;
    const validStatuses: SupportInquiryStatus[] = [
      'Open',
      'In Progress',
      'Waiting on Customer',
      'Resolved',
      'Replied',
      'Closed',
    ];
    if (rawStatus !== undefined && !validStatuses.includes(rawStatus as SupportInquiryStatus)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const hasAssignedField = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'assignedToId');
    const requestedAssigneeId =
      req.body?.assignedToId === null || req.body?.assignedToId === ''
        ? null
        : typeof req.body?.assignedToId === 'string'
          ? req.body.assignedToId.trim()
          : undefined;
    const markRead = req.body?.markRead === true;

    const outcome = await mutateStoreState((state) => {
      const list = state.supportInquiries ?? [];
      const item = list.find((i) => i.id === req.params.id);
      if (!item || !staffCanAccessSupportInquiry(req, item)) return null;

      const nowIso = new Date().toISOString();
      const nowText = nowLabel();
      let resolvedNow = false;

      if (hasAssignedField) {
        if (requestedAssigneeId === null) {
          item.assignedToId = undefined;
          item.assignedToName = undefined;
          item.assignedToRole = undefined;
          appendActivity(state, `Unassigned chat "${item.subject}"`, 'support', req.authUser!.name);
        } else if (requestedAssigneeId) {
          const member = state.team.find((m) => m.id === requestedAssigneeId && m.status === 'Active');
          if (member) {
            item.assignedToId = member.id;
            item.assignedToName = member.name;
            item.assignedToRole = normalizeTeamRole(member.role);
            if (normalizeSupportStatus(item.status) === 'Open' && !rawStatus) {
              item.status = 'In Progress';
            }
            appendActivity(
              state,
              `Assigned chat "${item.subject}" to ${member.name}`,
              'support',
              req.authUser!.name
            );
          }
        }
      }

      if (rawStatus !== undefined) {
        const nextNormalized = normalizeSupportStatus(rawStatus);
        const wasResolved = isSupportResolved(item.status);
        item.status = nextNormalized;
        if (nextNormalized === 'Resolved' && !wasResolved) {
          resolvedNow = true;
          item.resolvedAt = nowText;
          item.resolvedBy = req.authUser!.name;
          item.unreadForAdmin = false;
          item.unreadForCustomer = true;
          addCustomerSupportNotification(
            state,
            item.email,
            `Support chat resolved: ${item.subject}`,
            `Your conversation (Ref #${item.id.slice(-8).toUpperCase()}) was marked resolved by ${req.authUser!.name}.`
          );
          appendActivity(
            state,
            `Resolved support inquiry "${item.subject}"`,
            'support',
            req.authUser!.name
          );
        } else {
          if (nextNormalized !== 'Resolved') {
            item.resolvedAt = undefined;
            item.resolvedBy = undefined;
          }
          appendActivity(
            state,
            `Updated support chat "${item.subject}" to ${nextNormalized}`,
            'support',
            req.authUser!.name
          );
        }
      }

      if (markRead) {
        item.unreadForAdmin = false;
      }

      item.updatedAt = nowText;
      item.updatedAtIso = nowIso;
      return {
        inquiry: sanitizeSupportForAdmin(item),
        resolvedNow,
        settings: state.settings,
      };
    });

    if (!outcome) {
      res.status(404).json({ error: 'Support inquiry not found.' });
      return;
    }

    let emailDelivery: { sent: boolean; provider: 'resend' | 'unconfigured'; error?: string } | undefined;
    if (outcome.resolvedNow) {
      let baseUrl: string | undefined;
      try {
        baseUrl = getAppBaseUrl(req);
      } catch {}
      emailDelivery = await sendSupportResolvedEmail(outcome.settings, outcome.inquiry, baseUrl);
    }

    res.json({ inquiry: outcome.inquiry, ...(emailDelivery ? { emailDelivery } : {}) });
  });

  app.post('/api/admin/support/:id/reply', requireStaff, async (req: AuthenticatedRequest, res: Response) => {
    const message = String(req.body?.message ?? '').trim().slice(0, 3000);
    const isInternal = Boolean(req.body?.isInternal);
    const rawNextStatus = req.body?.nextStatus !== undefined ? String(req.body.nextStatus) : undefined;
    if (!message) {
      res.status(400).json({ error: 'Reply message is required.' });
      return;
    }

    const updated = await mutateStoreState((state) => {
      const list = state.supportInquiries ?? [];
      const item = list.find((i) => i.id === req.params.id);
      if (!item || !staffCanAccessSupportInquiry(req, item)) return null;

      const nowIso = new Date().toISOString();
      const nowText = nowLabel();

      item.replies = [
        ...(item.replies ?? []),
        {
          id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          sender: 'admin',
          authorName: req.authUser!.name,
          message,
          sentAt: nowText,
          sentAtIso: nowIso,
          ...(isInternal ? { isInternal: true } : {}),
        },
      ];

      let resolvedNow = false;
      if (!isInternal) {
        if (!item.assignedToId) {
          const selfMember = state.team.find((m) => m.id === req.authUser!.sub && m.status === 'Active');
          item.assignedToId = req.authUser!.sub;
          item.assignedToName = req.authUser!.name;
          item.assignedToRole = normalizeTeamRole(selfMember?.role ?? req.authUser!.role ?? 'Manager');
        }
        const targetStatus = rawNextStatus
          ? normalizeSupportStatus(rawNextStatus)
          : 'Waiting on Customer';
        const wasResolved = isSupportResolved(item.status);
        item.status = targetStatus;
        item.unreadForAdmin = false;
        item.unreadForCustomer = true;

        if (targetStatus === 'Resolved' && !wasResolved) {
          resolvedNow = true;
          item.resolvedAt = nowText;
          item.resolvedBy = req.authUser!.name;
          addCustomerSupportNotification(
            state,
            item.email,
            `Support chat resolved: ${item.subject}`,
            `${req.authUser!.name} replied and resolved "${item.subject}".`
          );
        } else {
          addCustomerSupportNotification(
            state,
            item.email,
            `New support reply: ${item.subject}`,
            `${req.authUser!.name}: ${message.slice(0, 110)}${message.length > 110 ? '...' : ''}`
          );
        }
        appendActivity(state, `Replied in chat "${item.subject}"`, 'support', req.authUser!.name);
      } else {
        appendActivity(state, `Added team note on "${item.subject}"`, 'support', req.authUser!.name);
      }

      item.updatedAt = nowText;
      item.updatedAtIso = nowIso;
      return { inquiry: sanitizeSupportForAdmin(item), resolvedNow, settings: state.settings };
    });

    if (!updated) {
      res.status(404).json({ error: 'Support inquiry not found.' });
      return;
    }

    let emailDelivery: { sent: boolean; provider: 'resend' | 'unconfigured'; error?: string } = {
      sent: false,
      provider: isResendConfigured() ? 'resend' : 'unconfigured',
    };
    if (!isInternal && updated.resolvedNow) {
      let baseUrl: string | undefined;
      try {
        baseUrl = getAppBaseUrl(req);
      } catch {}
      emailDelivery = await sendSupportResolvedEmail(updated.settings, updated.inquiry, baseUrl);
    }

    res.json({ inquiry: updated.inquiry, emailDelivery });
  });

  app.delete('/api/admin/support/:id', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    await mutateStoreState((state) => {
      state.supportInquiries = (state.supportInquiries ?? []).filter((i) => i.id !== req.params.id);
      appendActivity(state, 'Deleted a support inquiry', 'support', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // ==================== VITE DEV / PRODUCTION STATIC ====================

  // Unknown API routes always return JSON 404 (never HTML SPA fallback)
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use('/api', (err: unknown, req: Request, res: Response, _next: express.NextFunction) => {
    console.error('[api-error]', req.method, req.path, err instanceof Error ? err.message : 'Unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  // Background maintenance sweeps: expire unpaid card holds & send abandoned-cart reminders
  const runMaintenanceSweeps = async () => {
    try {
      const nowMs = Date.now();
      const cartReminders = await mutateStoreState((state) => {
        // 1. Release stock for expired unpaid card orders (idempotent via stockReleased)
        for (const order of state.orders) {
          if (
            order.status === 'Pending payment' &&
            order.paymentStatus !== 'Paid' &&
            order.paymentMethod === 'card' &&
            !order.stockReleased &&
            order.expiresAtIso &&
            Number.isFinite(Date.parse(order.expiresAtIso)) &&
            nowMs > Date.parse(order.expiresAtIso)
          ) {
            for (const item of order.items) {
              const prod = state.products.find((p) => p.id === item.productId);
              if (!prod) continue;
              const nextVariantStock = { ...(prod.variantStock ?? {}) };
              const cw =
                prod.colourways.find((c) => c.name.toLowerCase() === item.colourName.toLowerCase()) ??
                prod.colourways[0];
              if (cw) {
                const curr = getVariantStock(prod, cw.id, item.size);
                nextVariantStock[makeVariantKey(cw.id, item.size)] = curr + item.quantity;
              }
              prod.variantStock = nextVariantStock;
              prod.stock = Math.max(0, prod.stock) + item.quantity;
            }
            order.status = 'Cancelled';
            order.stockReleased = true;
            order.trackingEvents = [
              {
                label: 'Order hold expired — reserved stock released',
                timestamp: nowLabel(),
                location: 'Automated System',
              },
              ...(order.trackingEvents ?? []),
            ];
            appendActivity(
              state,
              `Released stock for expired unpaid order #${order.orderNumber}`,
              'order',
              'System'
            );
          }
        }

        // 2. Identify abandoned carts eligible for automatic recovery email
        const pending: Array<{ id: string; email: string; customerName: string }> = [];
        if (state.settings.abandonedCartAutoEmailEnabled && isResendConfigured()) {
          const delayMs = Math.max(0.25, Number(state.settings.abandonedCartDelayHours) || 2) * 3_600_000;
          for (const cart of state.abandonedCarts) {
            if (!cart.reminded && cart.leftAtIso) {
              const leftMs = Date.parse(cart.leftAtIso);
              if (Number.isFinite(leftMs) && nowMs - leftMs >= delayMs) {
                cart.reminded = true;
                cart.remindedAtIso = new Date().toISOString();
                pending.push({
                  id: cart.id,
                  email: cart.email,
                  customerName: cart.customerName,
                });
              }
            }
          }
        }
        return {
          pending,
          settings: state.settings,
          templates: state.emailTemplates,
          products: state.products,
        };
      });

      if (cartReminders.pending.length > 0 && isResendConfigured()) {
        const baseUrl = process.env.APP_URL?.trim().replace(/\/+$/, '') || 'http://localhost:3000';
        for (const item of cartReminders.pending.slice(0, 10)) {
          try {
            const rendered = renderTransactionalOrderEmail({
              templateId: 'abandoned_cart',
              templates: cartReminders.templates,
              settings: cartReminders.settings,
              products: cartReminders.products,
              customerName: item.customerName,
              customerEmail: item.email,
              baseUrl,
            });
            if (rendered.enabled) {
              await sendEmailViaResend({
                to: item.email,
                subject: rendered.subject,
                html: rendered.html,
                text: rendered.text,
                storeName: cartReminders.settings.storeName,
                replyTo: cartReminders.settings.storeEmail,
              });
            }
          } catch {
            // Non-blocking sweep email
          }
        }
      }
    } catch {
      // Never crash the server from background sweep
    }
  };

  setInterval(() => {
    void runMaintenanceSweeps();
  }, 5 * 60 * 1000).unref();

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`OVAII server running on port ${port} (${getDatabaseEngine()})`);
  });
}

process.on('unhandledRejection', (err) => {
  console.error('Unhandled promise rejection:', err);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
