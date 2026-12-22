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
  getSupabaseStatus,
  loadStoreState,
  mutateStoreState,
  sanitizeCustomerForApi,
  sanitizeTeamForApi,
  type StoreDatabaseState,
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
import { buildCarrierTrackingUrl } from './src/data/cmsSeeds.ts';
import { INITIAL_EMAIL_TEMPLATES } from './src/data/emailTemplatesSeed.ts';
import { getVariantStock, makeVariantKey } from './src/utils/inventory.ts';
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
  CustomerAddress,
  DiscountCode,
  EmailBroadcast,
  EmailTemplateId,
  EmailTemplateRecord,
  ExitPopupConfig,
  FeaturedBrandItem,
  FooterConfig,
  MarketingCampaign,
  NewsletterSubscriber,
  OrderRecord,
  Product,
  ReturnRequest,
  ReturnStatus,
  ReviewItem,
  StorePageRecord,
  StoreSettings,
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

function buildSafeCustomerAccountPayload(
  state: StoreDatabaseState,
  customerId: string
) {
  const cust = state.customers.find((c) => c.id === customerId);
  if (!cust) return null;
  const emailLower = cust.email.toLowerCase();
  const orders = state.orders.filter((o) => o.email.toLowerCase() === emailLower);
  const returns = state.returns.filter((r) => r.email.toLowerCase() === emailLower);
  return {
    user: sanitizeCustomerForApi(cust),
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
            const expectedAmount = orderTotalToStripeMinorUnits(order.total, state.settings.currency);
            if (
              typeof session.amount_total !== 'number' ||
              session.amount_total !== expectedAmount
            ) {
              return { status: 'amount_mismatch' as const };
            }
            const transitioned = order.paymentStatus !== 'Paid';
            if (transitioned) {
              order.paymentStatus = 'Paid';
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
  const adminMediaJson = express.json({ limit: '5mb' });
  app.use((req, res, next) => {
    if (
      (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') &&
      /^\/api\/admin\/(products|collections|brands|blog|pages|exit-popup|email-templates)(\/|$)/.test(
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

  // ==================== PUBLIC HEALTH & BOOTSTRAP ====================

  app.get('/favicon.ico', (_req: Request, res: Response) => {
    res.status(204).end();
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
        stripeConfigured: isStripeConfigured(),
        stripeMode: getStripeMode(),
        products: state.products,
        collections: state.collections,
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
      body.paymentMethod === 'card' || body.paymentMethod === 'paypal' || body.paymentMethod === 'bank'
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

        const total = Number((afterDiscount + shipping).toFixed(2));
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
            paymentMethod === 'paypal'
              ? 'PayPal Checkout'
              : paymentMethod === 'bank'
                ? 'Bank Transfer'
                : 'Card Payment',
          paymentStatus: 'Unpaid',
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
        for (const item of lineItems) {
          const prod = state.products.find((p) => p.id === item.productId);
          if (!prod) continue;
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
        }

        state.orders = [order, ...state.orders];

        const existingCustomer = state.customers.find((c) => c.email.toLowerCase() === email);
        if (existingCustomer) {
          existingCustomer.ordersCount += 1;
          existingCustomer.totalSpend = Number((existingCustomer.totalSpend + order.total).toFixed(2));
          existingCustomer.notifications = [
            {
              id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
              title: `Order #${order.orderNumber} received`,
              message: `Your order has been reserved and is awaiting payment confirmation.`,
              type: 'order',
              timestamp: nowLabel(),
              read: false,
            },
            ...existingCustomer.notifications,
          ];
        }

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
          settings: state.settings,
          templates: state.emailTemplates,
          products: state.products,
        };
      });

      const baseUrl = getAppBaseUrl(req);
      const rendered = renderTransactionalOrderEmail({
        templateId: 'order_confirmation',
        templates: result.templates,
        settings: result.settings,
        products: result.products,
        order: result.order,
        baseUrl,
      });

      let emailDelivery: {
        sent: boolean;
        provider: 'resend' | 'unconfigured';
        messageId?: string;
        error?: string;
      } = { sent: false, provider: isResendConfigured() ? 'resend' : 'unconfigured' };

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

      const session = await createStripeCheckoutSession({
        order,
        currency: state.settings.currency,
        storeName: state.settings.storeName,
        baseUrl: getAppBaseUrl(req),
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
        const expectedAmount = orderTotalToStripeMinorUnits(order.total, state.settings.currency);
        if (typeof session.amount_total !== 'number' || session.amount_total !== expectedAmount) {
          throw new Error('AMOUNT_MISMATCH');
        }
        const transitioned = order.paymentStatus !== 'Paid';
        if (transitioned) {
          order.paymentStatus = 'Paid';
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

  // ==================== CUSTOMER AUTH (EMAIL OTP PRIMARY + BACKUP PASSWORD) ====================

  const MAX_OTP_CHALLENGES = 5000;
  const customerOtpChallenges = new Map<
    string,
    {
      codeHash: string;
      expiresAt: number;
      attempts: number;
      lastSentAt: number;
    }
  >();

  function pruneOtpChallenges(now: number): void {
    for (const [k, v] of customerOtpChallenges) {
      if (v.expiresAt < now) customerOtpChallenges.delete(k);
    }
    while (customerOtpChallenges.size >= MAX_OTP_CHALLENGES) {
      const oldestKey = customerOtpChallenges.keys().next().value;
      if (!oldestKey) break;
      customerOtpChallenges.delete(oldestKey);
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
    pruneOtpChallenges(now);
    const existingChallenge = customerOtpChallenges.get(email);
    if (existingChallenge && now - existingChallenge.lastSentAt < 45_000) {
      const waitSec = Math.ceil((45_000 - (now - existingChallenge.lastSentAt)) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSec}s before requesting another verification code.`,
      });
      return;
    }

    const state = await loadStoreState();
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
    customerOtpChallenges.set(email, {
      codeHash,
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
      lastSentAt: now,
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
      customerOtpChallenges.delete(email);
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

    const challenge = customerOtpChallenges.get(email);
    if (!challenge || Date.now() > challenge.expiresAt) {
      if (challenge) customerOtpChallenges.delete(email);
      res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      return;
    }

    if (challenge.attempts >= 5) {
      customerOtpChallenges.delete(email);
      recordSecurityEvent('otp_max_attempts', req, { email: maskEmailForLog(email) });
      res.status(429).json({ error: 'Too many failed attempts. Please request a new code.' });
      return;
    }

    const candidateHash = hashOtpCode(email, code);
    if (!constantTimeStringEqual(candidateHash, challenge.codeHash)) {
      challenge.attempts += 1;
      recordSecurityEvent('otp_invalid_code', req, {
        email: maskEmailForLog(email),
        attempts: challenge.attempts,
      });
      res.status(401).json({ error: 'Invalid verification code.' });
      return;
    }

    // Consume OTP single-use
    customerOtpChallenges.delete(email);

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

  app.get('/api/admin/bootstrap', requireStaff, async (req: AuthenticatedRequest, res: Response) => {
    const state = await loadStoreState();
    const role = req.authUser!.role ?? 'Manager';
    const isAdmin = role === 'Admin';
    const canSeeMarketing = isAdmin || role === 'Manager' || role === 'Marketing Manager';
    const canSeeOrders = isAdmin || role === 'Manager' || role === 'Order Manager';
    const activeEngine = getSupabaseStatus().schemaReady ? 'supabase' : 'local-store';
    res.json({
      dbEngine: activeEngine,
      resendConfigured: isResendConfigured(),
      stripeConfigured: isStripeConfigured(),
      stripeMode: getStripeMode(),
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
    const updated = await mutateStoreState((state) => {
      state.products = state.products.map((p) => (p.id === id ? { ...p, ...safePatch, id: p.id } : p));
      if (safePatch.title || safePatch.status) {
        appendActivity(state, `Updated product ${safePatch.title ?? id}`, 'product', req.authUser!.name);
      }
      return state.products.find((p) => p.id === id) ?? null;
    });
    res.json({ product: updated });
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
    'trackingEvents',
  ];

  app.patch('/api/admin/orders/:orderNumber', requireOrdersRole, async (req: AuthenticatedRequest, res: Response) => {
    const orderNumber = req.params.orderNumber;
    const patch = pickAllowedFields<OrderRecord>(req.body, ORDER_PATCH_FIELDS);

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

        const cust = state.customers.find(
          (c) => c.email.toLowerCase() === updated.email.toLowerCase()
        );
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
            ...cust.notifications,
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
    const bc = req.body as EmailBroadcast;
    const state = await mutateStoreState((s) => {
      s.broadcasts = [bc, ...s.broadcasts];
      appendActivity(s, `Sent email broadcast "${bc.subject}"`, 'marketing', req.authUser!.name);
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

  // Store Settings & Email Templates
  const SETTINGS_FIELDS: ReadonlyArray<keyof StoreSettings> = [
    'storeName', 'storeEmail', 'storePhone', 'storeAddress', 'storeActive',
    'currency', 'taxRatePercent', 'taxIncludedInPrices', 'promoBannerText',
    'promoCode', 'promoDiscountPercent', 'freeDeliveryThreshold',
    'standardShippingFee', 'expressShippingFee', 'shippingZones',
    'paymentProvider', 'allowCardPayments', 'allowPayPal', 'allowBankTransfer',
    'requireAccountCheckout', 'requirePhoneCheckout', 'twoFactorEnabled',
    'sessionTimeoutHours', 'storefrontAnnouncementEnabled',
    'socialInstagram', 'socialTiktok', 'socialFacebook', 'metaPixelId',
    'googleAnalyticsId', 'googleAdsId', 'notifyOnNewOrder', 'notifyOnLowStock',
    'notifyCustomerOnShip', 'featuredColumns', 'featuredProductCount',
    'recommendedColumns', 'recommendedProductCount', 'minProductPhotos',
    'videoAutoplay', 'videoMaxDurationSec', 'enableFitPairing',
    'fitPairingCount', 'hideHeaderInAdmin', 'hideFooterInAdmin',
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
    const updated = await mutateStoreState((state) => {
      state.settings = {
        ...state.settings,
        ...patch,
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
