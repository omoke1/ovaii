import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  constantTimeStringEqual,
  hashOtpCode,
  hashPassword,
  requireAdmin,
  requireCustomer,
  sanitizeExternalUrl,
  signAuthToken,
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
import { buildCarrierTrackingUrl } from './src/data/cmsSeeds.ts';
import { INITIAL_EMAIL_TEMPLATES } from './src/data/emailTemplatesSeed.ts';
import { getVariantStock, makeVariantKey } from './src/utils/inventory.ts';
import { normalizeOrderStatus, normalizeTeamRole } from './src/utils/layout.ts';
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
  const proto = req.headers['x-forwarded-proto']?.toString().split(',')[0] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host']?.toString().split(',')[0] || req.get('host');
  return host ? `${proto}://${host}` : 'http://localhost:3000';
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
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actor,
      action,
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

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '6mb' }));

  // ==================== PUBLIC HEALTH & BOOTSTRAP ====================

  app.get('/api/health', async (_req: Request, res: Response) => {
    if (getDatabaseEngine() === 'supabase') {
      await loadStoreState().catch(() => null);
    }
    const sbStatus = getSupabaseStatus();
    res.json({
      ok: true,
      dbEngine: sbStatus.configured && sbStatus.schemaReady ? 'supabase' : 'local-store',
      supabaseConfigured: sbStatus.configured,
      supabaseSchemaReady: sbStatus.schemaReady,
      supabaseError: sbStatus.error,
      resendConfigured: isResendConfigured(),
      adminPasscodeEnvConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
    });
  });

  app.get('/api/bootstrap', async (_req: Request, res: Response) => {
    try {
      const state = await loadStoreState();
      const activeEngine = getSupabaseStatus().schemaReady ? 'supabase' : 'local-store';
      res.json({
        dbEngine: activeEngine,
        resendConfigured: isResendConfigured(),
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
          .filter((d) => d.active)
          .map((d) => ({
            code: d.code,
            type: d.type,
            value: d.value,
            minOrder: d.minOrder,
          })),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load storefront state.',
      });
    }
  });

  // ==================== REAL ANALYTICS EVENTS ====================

  app.post('/api/analytics/event', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      type?: 'visitor' | 'page_view' | 'product_click' | 'add_to_bag' | 'checkout_start' | 'search';
      productId?: string;
      device?: 'mobile' | 'desktop' | 'tablet';
      source?: string;
    };
    const eventType = body.type;
    if (!eventType) {
      res.status(400).json({ error: 'Missing analytics event type.' });
      return;
    }

    try {
      const updated = await mutateStoreState((state) => {
        if (eventType === 'visitor') {
          state.analytics.visitors += 1;
          state.analytics.pageViews += 1;
          if (body.device === 'mobile' || body.device === 'desktop' || body.device === 'tablet') {
            state.analytics.devices[body.device] += 1;
          }
          const srcKey = (body.source || 'Direct').slice(0, 40);
          const prevSrc = state.analytics.sources[srcKey] ?? { visitors: 0, clicks: 0 };
          state.analytics.sources[srcKey] = {
            visitors: prevSrc.visitors + 1,
            clicks: prevSrc.clicks,
          };
        } else if (eventType === 'page_view') {
          state.analytics.pageViews += 1;
        } else if (eventType === 'product_click') {
          state.analytics.productClicks += 1;
          if (typeof body.productId === 'string' && body.productId.trim()) {
            const pid = body.productId.trim();
            state.analytics.productClickMap[pid] =
              (state.analytics.productClickMap[pid] ?? 0) + 1;
          }
          const srcKey = (body.source || 'Direct').slice(0, 40);
          const prevSrc = state.analytics.sources[srcKey] ?? { visitors: 0, clicks: 0 };
          state.analytics.sources[srcKey] = {
            visitors: prevSrc.visitors,
            clicks: prevSrc.clicks + 1,
          };
        } else if (eventType === 'add_to_bag') {
          state.analytics.addToBagClicks += 1;
        } else if (eventType === 'checkout_start') {
          state.analytics.checkoutStarts += 1;
        } else if (eventType === 'search') {
          state.analytics.searchCount += 1;
        }
        return state.analytics;
      });
      res.json({ analytics: updated });
    } catch {
      res.status(500).json({ error: 'Unable to record event.' });
    }
  });

  // ==================== DISCOUNT VALIDATION & REVIEWS ====================

  app.post('/api/discounts/validate', async (req: Request, res: Response) => {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const subtotal = Number(req.body?.subtotal ?? 0);
    if (!code) {
      res.status(400).json({ valid: false, error: 'Enter a promo code.' });
      return;
    }

    const state = await loadStoreState();
    const matched = state.discounts.find(
      (d) => d.active && d.code.trim().toUpperCase() === code
    );
    if (matched) {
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
      const discountAmount =
        matched.type === 'percent'
          ? subtotal * (matched.value / 100)
          : Math.min(subtotal, matched.value);
      res.json({
        valid: true,
        code: matched.code,
        type: matched.type,
        value: matched.value,
        discountAmount: Number(discountAmount.toFixed(2)),
      });
      return;
    }

    if (
      state.settings.promoCode &&
      state.settings.promoCode.trim().toUpperCase() === code &&
      state.settings.promoDiscountPercent > 0
    ) {
      const discountAmount = subtotal * (state.settings.promoDiscountPercent / 100);
      res.json({
        valid: true,
        code: state.settings.promoCode.trim().toUpperCase(),
        type: 'percent',
        value: state.settings.promoDiscountPercent,
        discountAmount: Number(discountAmount.toFixed(2)),
      });
      return;
    }

    res.json({ valid: false, error: 'Invalid or inactive promo code.' });
  });

  app.post('/api/products/:id/reviews', async (req: Request, res: Response) => {
    const productId = String(req.params.id ?? '').trim();
    const body = (req.body ?? {}) as Partial<ReviewItem>;
    const author = String(body.author ?? '').trim();
    const title = String(body.title ?? '').trim();
    const comment = String(body.comment ?? '').trim();
    const rating = Math.min(5, Math.max(1, Number(body.rating ?? 5)));
    if (!productId || !author || !comment) {
      res.status(400).json({ error: 'Author and review comment are required.' });
      return;
    }

    const review: ReviewItem = {
      id: `rev-${Date.now()}`,
      author: author.slice(0, 80),
      rating,
      title: (title || 'Customer Review').slice(0, 120),
      comment: comment.slice(0, 1000),
      fitFeedback:
        body.fitFeedback === 'Runs small' || body.fitFeedback === 'Runs large'
          ? body.fitFeedback
          : 'True to size',
      date: todayLabel(),
      verified: true,
    };

    const nextReviews = await mutateStoreState((state) => {
      const prev = state.customReviews[productId] ?? [];
      state.customReviews[productId] = [review, ...prev];
      return state.customReviews[productId];
    });
    res.status(201).json({ review, reviews: nextReviews });
  });

  // ==================== ORDERS & RESEND CONFIRMATION EMAIL ====================

  app.get('/api/orders/track', async (req: Request, res: Response) => {
    const rawQuery = String(req.query.order ?? '').trim().toLowerCase();
    const emailQuery = String(req.query.email ?? '').trim().toLowerCase();
    if (!rawQuery) {
      res.status(400).json({ error: 'Order number or tracking number is required.' });
      return;
    }

    const normalized = rawQuery.replace(/^#/, '');
    const state = await loadStoreState();
    const match = state.orders.find(
      (o) =>
        (o.orderNumber.toLowerCase() === normalized ||
          (o.trackingNumber && o.trackingNumber.toLowerCase() === normalized)) &&
        (!emailQuery || o.email.toLowerCase() === emailQuery)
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
        paymentStatus: match.paymentStatus ?? 'Paid',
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

  app.post('/api/orders', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      customerName?: string;
      email?: string;
      phone?: string;
      address?: string;
      city?: string;
      postalCode?: string;
      courierId?: string;
      paymentMethod?: 'card' | 'paypal' | 'bank';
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

    const customerName = String(body.customerName ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const address = String(body.address ?? '').trim();
    const city = String(body.city ?? '').trim();
    const postalCode = String(body.postalCode ?? '').trim().toUpperCase();
    const requestedItems = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !email.includes('@') || !address || !city || requestedItems.length === 0) {
      res.status(400).json({ error: 'Please complete all required checkout fields and items.' });
      return;
    }

    try {
      const result = await mutateStoreState((state) => {
        const lineItems: OrderRecord['items'] = [];
        let subtotal = 0;

        for (const reqItem of requestedItems) {
          const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 0));
          const prod = state.products.find((p) => p.id === reqItem.productId);
          if (!prod) {
            throw new Error(`Product ${reqItem.productId} is no longer available.`);
          }
          const cw =
            prod.colourways.find(
              (c) =>
                c.id === reqItem.colourId ||
                c.name.toLowerCase() === String(reqItem.colourName ?? '').toLowerCase()
            ) ?? prod.colourways[0];

          const available = cw ? getVariantStock(prod, cw.id, reqItem.size) : prod.stock;
          if (available < qty) {
            throw new Error(
              `Only ${available} left for ${prod.title} (${reqItem.size}).`
            );
          }

          subtotal += prod.price * qty;
          lineItems.push({
            productId: prod.id,
            title: prod.title,
            brand: prod.brand,
            colourName: cw?.name ?? reqItem.colourName,
            size: reqItem.size,
            quantity: qty,
            unitPrice: prod.price,
            image: cw?.image ?? prod.image,
          });
        }

        // Server-side promo verification
        const promoUpper = String(body.promoCode ?? '').trim().toUpperCase();
        let discount = 0;
        if (promoUpper) {
          const matchedDiscount = state.discounts.find(
            (d) => d.active && d.code.toUpperCase() === promoUpper && subtotal >= d.minOrder && d.usedCount < d.usageLimit
          );
          if (matchedDiscount) {
            discount =
              matchedDiscount.type === 'percent'
                ? subtotal * (matchedDiscount.value / 100)
                : Math.min(subtotal, matchedDiscount.value);
            matchedDiscount.usedCount += 1;
          } else if (
            state.settings.promoCode &&
            state.settings.promoCode.trim().toUpperCase() === promoUpper
          ) {
            discount = subtotal * (state.settings.promoDiscountPercent / 100);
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
            : courier.rate
          : afterDiscount >= state.settings.freeDeliveryThreshold
            ? 0
            : state.settings.standardShippingFee;

        const total = Number((afterDiscount + shipping).toFixed(2));
        const courierCode = courier?.code || 'OVX';
        const trackingNumber = `${courierCode}-${Math.floor(10000000 + Math.random() * 89999999)}`;
        const carrierUrl = buildCarrierTrackingUrl(courier?.trackingUrlTemplate, trackingNumber);

        const order: OrderRecord = {
          orderNumber: `OV-${Math.floor(100000 + Math.random() * 900000)}`,
          customerName,
          email,
          phone: body.phone?.trim() || undefined,
          address,
          city,
          postalCode,
          deliveryMethod: courier
            ? `${courier.name} — ${courier.serviceLevel} (${courier.etaText})`
            : 'Standard Delivery',
          paymentLabel:
            body.paymentMethod === 'paypal'
              ? 'PayPal Checkout'
              : body.paymentMethod === 'bank'
                ? 'Bank Transfer'
                : 'Card Payment',
          paymentStatus: body.paymentMethod === 'bank' ? 'Unpaid' : 'Paid',
          subtotal: Number(subtotal.toFixed(2)),
          discount: Number(discount.toFixed(2)),
          shipping: Number(shipping.toFixed(2)),
          total,
          items: lineItems,
          placedAt: todayLabel(),
          status: body.paymentMethod === 'bank' ? 'Pending payment' : 'Paid',
          trackingNumber,
          courierId: courier?.id,
          courier: courier?.name ?? 'Standard Courier',
          courierTrackingUrl: carrierUrl ?? undefined,
          estimatedDelivery: courier?.etaText ?? '3–5 working days',
          notes: body.notes?.trim() || undefined,
          trackingEvents: [
            {
              label: `Order placed — assigned to ${courier?.name ?? 'Courier'}`,
              timestamp: nowLabel(),
              location: 'Online Store',
            },
          ],
        };

        // Decrement real variant & total product stock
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

        // Update or attach customer record if account exists
        const existingCustomer = state.customers.find((c) => c.email.toLowerCase() === email);
        if (existingCustomer) {
          existingCustomer.ordersCount += 1;
          existingCustomer.totalSpend = Number((existingCustomer.totalSpend + order.total).toFixed(2));
          existingCustomer.notifications = [
            {
              id: `notif-${Date.now()}`,
              title: `Order #${order.orderNumber} confirmed`,
              message: `Your order has been received and is scheduled with ${order.courier}.`,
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

      // Dispatch transactional confirmation email via Resend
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

  // ==================== CUSTOMER AUTH (EMAIL OTP PRIMARY + BACKUP PASSWORD) ====================

  const customerOtpChallenges = new Map<
    string,
    {
      codeHash: string;
      expiresAt: number;
      attempts: number;
      lastSentAt: number;
    }
  >();

  app.post('/api/auth/otp/request', async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const nameInput = String(req.body?.name ?? '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const now = Date.now();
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

  app.post('/api/auth/otp/verify', async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '').replace(/\s+/g, '').trim();
    const nameInput = String(req.body?.name ?? '').trim();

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
      res.status(429).json({ error: 'Too many failed attempts. Please request a new code.' });
      return;
    }

    const candidateHash = hashOtpCode(email, code);
    if (!constantTimeStringEqual(candidateHash, challenge.codeHash)) {
      challenge.attempts += 1;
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
          return buildSafeCustomerAccountPayload(state, existing.id)!;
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
          id: `cust-${Date.now()}`,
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
          addresses: [],
          savedIds: [],
          notifications: [],
        };
        state.customers = [account, ...state.customers];
        appendActivity(state, `Customer joined via email verification: ${email}`, 'team', account.name);
        return buildSafeCustomerAccountPayload(state, account.id)!;
      });

      const token = signAuthToken({
        kind: 'customer',
        sub: accountPayload.user.id,
        email: accountPayload.user.email,
        name: accountPayload.user.name,
      });

      if (isNewCustomer) {
        const state = await loadStoreState();
        const welcomeRendered = renderTransactionalOrderEmail({
          templateId: 'welcome',
          templates: state.emailTemplates,
          settings: state.settings,
          products: state.products,
          customerName: accountPayload.user.name,
          customerEmail: accountPayload.user.email,
          baseUrl: getAppBaseUrl(req),
        });
        if (welcomeRendered.enabled && isResendConfigured()) {
          void sendEmailViaResend({
            to: accountPayload.user.email,
            subject: welcomeRendered.subject,
            html: welcomeRendered.html,
            text: welcomeRendered.text,
            storeName: state.settings.storeName,
            replyTo: state.settings.storeEmail,
          });
        }
      }

      res.json({ token, ...accountPayload });
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Unable to complete verification.',
      });
    }
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!name || !email.includes('@') || password.length < 6) {
      res.status(400).json({
        error: 'Provide a full name, valid email address, and password (at least 6 characters).',
      });
      return;
    }

    try {
      const passwordHash = await hashPassword(password);
      const created = await mutateStoreState((state) => {
        if (state.customers.some((c) => c.email.toLowerCase() === email)) {
          throw new Error('An account with this email already exists. Please sign in.');
        }
        const existingOrders = state.orders.filter((o) => o.email.toLowerCase() === email);
        const totalSpend = existingOrders.reduce((sum, o) => sum + o.total, 0);
        const account = {
          id: `cust-${Date.now()}`,
          name,
          email,
          tier: 'Standard' as const,
          status: 'Active' as const,
          ordersCount: existingOrders.length,
          totalSpend: Number(totalSpend.toFixed(2)),
          joinedAt: todayLabel(),
          preferredDept: 'women' as const,
          passwordHash,
          preferredSize: 'S - UK 8-10',
          marketingOptIn: true,
          addresses: [],
          savedIds: [],
          notifications: [],
        };
        state.customers = [account, ...state.customers];
        appendActivity(state, `New customer registered: ${email}`, 'team', name);
        return buildSafeCustomerAccountPayload(state, account.id)!;
      });

      const token = signAuthToken({
        kind: 'customer',
        sub: created.user.id,
        email: created.user.email,
        name: created.user.name,
      });

      // Optionally send welcome email via Resend
      const state = await loadStoreState();
      const welcomeRendered = renderTransactionalOrderEmail({
        templateId: 'welcome',
        templates: state.emailTemplates,
        settings: state.settings,
        products: state.products,
        baseUrl: getAppBaseUrl(req),
      });
      if (welcomeRendered.enabled && isResendConfigured()) {
        void sendEmailViaResend({
          to: created.user.email,
          subject: welcomeRendered.subject,
          html: welcomeRendered.html,
          text: welcomeRendered.text,
          storeName: state.settings.storeName,
          replyTo: state.settings.storeEmail,
        });
      }

      res.status(201).json({ token, ...created });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to register customer.',
      });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const state = await loadStoreState();
    const account = state.customers.find((c) => c.email.toLowerCase() === email);
    if (!account) {
      res.status(401).json({ error: 'Invalid email or backup password.' });
      return;
    }
    if (!account.passwordHash) {
      res.status(401).json({
        error: 'No backup password set for this account yet. Sign in using your email OTP code.',
      });
      return;
    }
    if (account.status === 'Suspended') {
      res.status(403).json({ error: 'This customer account is suspended.' });
      return;
    }

    const ok = await verifyPassword(password, account.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const payload = buildSafeCustomerAccountPayload(state, account.id)!;
    const token = signAuthToken({
      kind: 'customer',
      sub: account.id,
      email: account.email,
      name: account.name,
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

  app.post('/api/account/password', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Backup password must be at least 8 characters.' });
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
          res.status(401).json({ error: 'Current backup password is incorrect.' });
          return;
        }
      }

      const nextHash = await hashPassword(newPassword);
      await mutateStoreState((mutable) => {
        const cust = mutable.customers.find((c) => c.id === req.authUser!.sub);
        if (!cust) throw new Error('Account not found.');
        cust.passwordHash = nextHash;
      });

      res.json({ ok: true, hasPassword: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to save backup password.',
      });
    }
  });

  app.post('/api/account/addresses', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as CustomerAddress;
    const updated = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      const addr: CustomerAddress = {
        ...body,
        id: body.id || `addr-${Date.now()}`,
      };
      if (addr.isDefault) {
        cust.addresses = cust.addresses.map((a) => ({ ...a, isDefault: false }));
      }
      cust.addresses = [addr, ...cust.addresses];
      return cust.addresses;
    });
    res.status(201).json({ addresses: updated });
  });

  app.patch('/api/account/addresses/:id', requireCustomer, async (req: AuthenticatedRequest, res: Response) => {
    const addrId = req.params.id;
    const patch = (req.body ?? {}) as Partial<CustomerAddress>;
    const updated = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      cust.addresses = cust.addresses.map((a) => (a.id === addrId ? { ...a, ...patch } : a));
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
    const body = (req.body ?? {}) as ReturnRequest;
    const updated = await mutateStoreState((state) => {
      const cust = state.customers.find((c) => c.id === req.authUser!.sub);
      if (!cust) throw new Error('Account not found.');
      const ret: ReturnRequest = {
        ...body,
        id: body.id || `RET-${Math.floor(1000 + Math.random() * 9000)}`,
        customerName: cust.name,
        email: cust.email,
        status: 'Pending',
        requestedAt: todayLabel(),
      };
      state.returns = [ret, ...state.returns];
      cust.notifications = [
        {
          id: `notif-${Date.now()}`,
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
        returns: state.returns,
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
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to verify admin auth status.',
      });
    }
  });

  app.post('/api/admin/auth/claim', async (req: Request, res: Response) => {
    const passcodeEnv = process.env.ADMIN_PASSCODE?.trim();
    if (passcodeEnv) {
      res.status(403).json({
        error: 'ADMIN_PASSCODE is already configured on the server. Use Admin Sign In.',
      });
      return;
    }

    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!name || !email.includes('@') || password.length < 8) {
      res.status(400).json({
        error: 'Provide full name, valid email, and a password of at least 8 characters.',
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
          id: `tm-${Date.now()}`,
          name,
          email,
          role: 'Admin' as const,
          status: 'Active' as const,
          joinedAt: todayLabel(),
          lastActive: 'Online now',
          permissionsNote: 'Primary Administrator — full administrative access',
          passwordHash,
        };
        state.team = [adminAccount];
        appendActivity(state, `Created initial Admin account (${email})`, 'team', name);
        return sanitizeTeamForApi(adminAccount);
      });

      const token = signAuthToken({
        kind: 'admin',
        sub: claimed.id,
        email: claimed.email,
        name: claimed.name,
        role: claimed.role,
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

  app.post('/api/admin/auth/login', async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Staff email and password are required.' });
      return;
    }

    const state = await loadStoreState();
    const passcodeEnv = process.env.ADMIN_PASSCODE?.trim();

    if (passcodeEnv) {
      if (!constantTimeStringEqual(password, passcodeEnv)) {
        res.status(401).json({ error: 'Invalid admin credentials.' });
        return;
      }
      const member = state.team.find((m) => m.email.toLowerCase() === email);
      if (state.team.length > 0 && !member) {
        res.status(403).json({ error: 'No active team member matches this email.' });
        return;
      }
      if (member && member.status === 'Suspended') {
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
      });
      res.json({ token, session });
      return;
    }

    const member = state.team.find((m) => m.email.toLowerCase() === email);
    if (!member) {
      res.status(401).json({ error: 'Invalid staff email or password.' });
      return;
    }
    if (member.status === 'Suspended') {
      res.status(403).json({ error: 'This team account is suspended.' });
      return;
    }
    const hashToCheck = member.passwordHash ?? state.adminOwnerPasswordHash;
    if (!hashToCheck || !(await verifyPassword(password, hashToCheck))) {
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
    });
    res.json({
      token,
      session: { email: member.email, name: member.name, role },
    });
  });

  // ==================== PROTECTED ADMIN APIs ====================

  app.get('/api/admin/bootstrap', requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    const state = await loadStoreState();
    const activeEngine = getSupabaseStatus().schemaReady ? 'supabase' : 'local-store';
    res.json({
      dbEngine: activeEngine,
      resendConfigured: isResendConfigured(),
      orders: state.orders.map((o) => ({ ...o, status: normalizeOrderStatus(o.status) })),
      returns: state.returns,
      dispatches: state.dispatches,
      analytics: state.analytics,
      discounts: state.discounts,
      campaigns: state.campaigns,
      broadcasts: state.broadcasts,
      abandonedCarts: state.abandonedCarts,
      activityLog: state.activityLog,
      team: state.team.map((m) => ({
        ...sanitizeTeamForApi(m),
        role: normalizeTeamRole(m.role),
      })),
      customers: state.customers.map(sanitizeCustomerForApi),
      emailTemplates: state.emailTemplates,
      newsletterSubscribers: state.newsletterSubscribers,
    });
  });

  // Products CRUD
  app.post('/api/admin/products', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const product = req.body as Product;
    if (!product?.title) {
      res.status(400).json({ error: 'Product title is required.' });
      return;
    }
    const saved = await mutateStoreState((state) => {
      const next: Product = { ...product, id: product.id || `${Date.now()}` };
      state.products = [next, ...state.products];
      appendActivity(state, `Published product "${next.title}"`, 'product', req.authUser!.name);
      return next;
    });
    res.status(201).json({ product: saved });
  });

  app.patch('/api/admin/products/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = (req.body ?? {}) as Partial<Product>;
    const updated = await mutateStoreState((state) => {
      state.products = state.products.map((p) => (p.id === id ? { ...p, ...patch } : p));
      if (patch.title || patch.status) {
        appendActivity(state, `Updated product ${patch.title ?? id}`, 'product', req.authUser!.name);
      }
      return state.products.find((p) => p.id === id) ?? null;
    });
    res.json({ product: updated });
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.products = state.products.filter((p) => p.id !== id);
      appendActivity(state, `Deleted product #${id.slice(-5)}`, 'product', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // Orders update + automated Resend email dispatch
  app.patch('/api/admin/orders/:orderNumber', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const orderNumber = req.params.orderNumber;
    const patch = (req.body ?? {}) as Partial<OrderRecord>;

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
  app.patch('/api/admin/returns/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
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
  app.post('/api/admin/collections', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const col = req.body as CollectionItem;
    await mutateStoreState((state) => {
      state.collections = [col, ...state.collections];
      appendActivity(state, `Created collection "${col.name}"`, 'collection', req.authUser!.name);
    });
    res.status(201).json({ collection: col });
  });
  app.patch('/api/admin/collections/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<CollectionItem>;
    await mutateStoreState((state) => {
      state.collections = state.collections.map((c) => (c.id === id ? { ...c, ...patch } : c));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/collections/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.collections = state.collections.filter((c) => c.id !== id);
      appendActivity(state, 'Deleted a collection', 'collection', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const cat = req.body as CategoryRecord;
    await mutateStoreState((state) => {
      state.categories = [...state.categories, cat];
      appendActivity(state, `Created category "${cat.name}"`, 'category', req.authUser!.name);
    });
    res.status(201).json({ category: cat });
  });
  app.patch('/api/admin/categories/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<CategoryRecord>;
    await mutateStoreState((state) => {
      const current = state.categories.find((c) => c.id === id);
      if (current && patch.name && patch.name !== current.name) {
        state.products = state.products.map((p) =>
          p.category === current.name ? { ...p, category: patch.name! } : p
        );
      }
      state.categories = state.categories.map((c) => (c.id === id ? { ...c, ...patch } : c));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/categories/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.categories = state.categories.filter((c) => c.id !== id);
      appendActivity(state, 'Deleted a category', 'category', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // Couriers CRUD
  app.post('/api/admin/couriers', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const courier = req.body as CourierPartner;
    await mutateStoreState((state) => {
      state.couriers = [courier, ...state.couriers];
      appendActivity(state, `Added courier partner "${courier.name}"`, 'order', req.authUser!.name);
    });
    res.status(201).json({ courier });
  });
  app.patch('/api/admin/couriers/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<CourierPartner>;
    await mutateStoreState((state) => {
      state.couriers = state.couriers.map((c) => (c.id === id ? { ...c, ...patch } : c));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/couriers/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.couriers = state.couriers.filter((c) => c.id !== id);
      appendActivity(state, 'Removed courier partner', 'order', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  // Brands, Blog, Pages, TopBar, Footer
  app.post('/api/admin/brands', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const brand = req.body as FeaturedBrandItem;
    await mutateStoreState((state) => {
      state.featuredBrands = [brand, ...state.featuredBrands];
      appendActivity(state, `Added featured brand "${brand.name}"`, 'cms', req.authUser!.name);
    });
    res.status(201).json({ brand });
  });
  app.patch('/api/admin/brands/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<FeaturedBrandItem>;
    await mutateStoreState((state) => {
      state.featuredBrands = state.featuredBrands.map((b) => (b.id === id ? { ...b, ...patch } : b));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/brands/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.featuredBrands = state.featuredBrands.filter((b) => b.id !== id);
      appendActivity(state, 'Removed featured brand', 'cms', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/blog', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const post = req.body as BlogPost;
    await mutateStoreState((state) => {
      state.blogPosts = [post, ...state.blogPosts];
      appendActivity(state, `Published blog post "${post.title}"`, 'cms', req.authUser!.name);
    });
    res.status(201).json({ post });
  });
  app.patch('/api/admin/blog/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<BlogPost>;
    await mutateStoreState((state) => {
      state.blogPosts = state.blogPosts.map((p) => (p.id === id ? { ...p, ...patch } : p));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/blog/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.blogPosts = state.blogPosts.filter((p) => p.id !== id);
      appendActivity(state, 'Deleted blog post', 'cms', req.authUser!.name);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/blog-categories', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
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
  app.delete('/api/admin/blog-categories/:name', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const name = req.params.name;
    await mutateStoreState((state) => {
      state.blogCategories = state.blogCategories.filter((c) => c !== name);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/pages', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const page = req.body as StorePageRecord;
    await mutateStoreState((state) => {
      state.storePages = [...state.storePages, page];
      appendActivity(state, `Created storefront page "${page.title}"`, 'cms', req.authUser!.name);
    });
    res.status(201).json({ page });
  });
  app.patch('/api/admin/pages/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const patch = req.body as Partial<StorePageRecord>;
    await mutateStoreState((state) => {
      state.storePages = state.storePages.map((p) => (p.id === id ? { ...p, ...patch } : p));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/pages/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.storePages = state.storePages.filter((p) => p.id !== id);
    });
    res.json({ ok: true });
  });

  app.put('/api/admin/top-bar', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const next = req.body as TopUtilityBarConfig;
    await mutateStoreState((state) => {
      state.topUtilityBar = next;
      appendActivity(state, 'Updated top utility bar settings', 'cms', req.authUser!.name);
    });
    res.json({ topUtilityBar: next });
  });

  app.put('/api/admin/footer', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const next = req.body as FooterConfig;
    await mutateStoreState((state) => {
      state.footerConfig = next;
      appendActivity(state, 'Updated storefront footer layout', 'cms', req.authUser!.name);
    });
    res.json({ footerConfig: next });
  });

  // Public Newsletter Subscription
  app.post('/api/newsletter/subscribe', async (req: Request, res: Response) => {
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

  app.put('/api/admin/exit-popup', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const raw = (req.body ?? {}) as Partial<ExitPopupConfig>;
    const safeUrl = (val?: string): string => {
      const trimmed = (val ?? '').trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) return trimmed;
      return '';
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

  app.delete('/api/admin/newsletter/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.newsletterSubscribers = state.newsletterSubscribers.filter((s) => s.id !== id);
    });
    res.json({ ok: true });
  });

  // Discounts & Marketing
  app.post('/api/admin/discounts', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const dc = req.body as DiscountCode;
    await mutateStoreState((state) => {
      state.discounts = [dc, ...state.discounts];
      appendActivity(state, `Created discount code ${dc.code}`, 'marketing', req.authUser!.name);
    });
    res.status(201).json({ discount: dc });
  });
  app.patch('/api/admin/discounts/:id/toggle', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.discounts = state.discounts.map((d) => (d.id === id ? { ...d, active: !d.active } : d));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/discounts/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.discounts = state.discounts.filter((d) => d.id !== id);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/campaigns', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const cmp = req.body as MarketingCampaign;
    await mutateStoreState((state) => {
      state.campaigns = [cmp, ...state.campaigns];
      appendActivity(state, `Launched campaign "${cmp.name}"`, 'marketing', req.authUser!.name);
    });
    res.status(201).json({ campaign: cmp });
  });
  app.delete('/api/admin/campaigns/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.campaigns = state.campaigns.filter((c) => c.id !== id);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/broadcasts', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const bc = req.body as EmailBroadcast;
    const state = await mutateStoreState((s) => {
      s.broadcasts = [bc, ...s.broadcasts];
      appendActivity(s, `Sent email broadcast "${bc.subject}"`, 'marketing', req.authUser!.name);
      return s;
    });
    res.status(201).json({ broadcast: bc, broadcasts: state.broadcasts });
  });

  // Team & Customers
  app.post('/api/admin/team', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as TeamMember & { password?: string };
    const passwordHash = body.password?.trim()
      ? await hashPassword(body.password.trim())
      : undefined;
    const saved = await mutateStoreState((state) => {
      const next = {
        ...body,
        id: body.id || `tm-${Date.now()}`,
        passwordHash,
      };
      state.team = [next, ...state.team];
      appendActivity(state, `Invited ${next.name} (${next.role})`, 'team', req.authUser!.name);
      return sanitizeTeamForApi(next);
    });
    res.status(201).json({ member: saved });
  });
  app.patch('/api/admin/team/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const rawPatch = (req.body ?? {}) as Record<string, unknown>;
    const { passwordHash: _ignoredHash, ...patch } = rawPatch;
    await mutateStoreState((state) => {
      state.team = state.team.map((m) => (m.id === id ? { ...m, ...(patch as Partial<TeamMember>) } : m));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/team/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.team = state.team.filter((m) => m.id !== id);
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/customers', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Partial<{ name: string; email: string; tier: 'Standard' | 'VIP'; preferredDept: 'women' | 'men' }>;
    if (!body.name || !body.email?.includes('@')) {
      res.status(400).json({ error: 'Name and valid email are required.' });
      return;
    }
    const saved = await mutateStoreState((state) => {
      const cust = {
        id: `cust-${Date.now()}`,
        name: body.name!.trim(),
        email: body.email!.trim().toLowerCase(),
        tier: body.tier ?? 'Standard',
        status: 'Active' as const,
        ordersCount: 0,
        totalSpend: 0,
        joinedAt: todayLabel(),
        preferredDept: body.preferredDept ?? 'women',
        passwordHash: '',
        addresses: [],
        savedIds: [],
        notifications: [],
      };
      state.customers = [cust, ...state.customers];
      return sanitizeCustomerForApi(cust);
    });
    res.status(201).json({ customer: saved });
  });
  app.patch('/api/admin/customers/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const rawPatch = (req.body ?? {}) as Record<string, unknown>;
    const { passwordHash: _ignoredHash, ...patch } = rawPatch;
    await mutateStoreState((state) => {
      state.customers = state.customers.map((u) => (u.id === id ? { ...u, ...patch } : u));
    });
    res.json({ ok: true });
  });
  app.delete('/api/admin/customers/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    await mutateStoreState((state) => {
      state.customers = state.customers.filter((u) => u.id !== id);
    });
    res.json({ ok: true });
  });

  // Store Settings & Email Templates
  app.put('/api/admin/settings', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const patch = req.body as Partial<StoreSettings>;
    const updated = await mutateStoreState((state) => {
      state.settings = {
        ...state.settings,
        ...patch,
        pageWidths: {
          ...state.settings.pageWidths,
          ...(patch.pageWidths ?? {}),
        },
      };
      if (patch.pageWidths) {
        appendActivity(state, 'Updated page layout widths', 'settings', req.authUser!.name);
      }
      return state.settings;
    });
    res.json({ settings: updated });
  });

  app.patch('/api/admin/email-templates/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id as EmailTemplateId;
    const patch = req.body as Partial<EmailTemplateRecord>;
    await mutateStoreState((state) => {
      state.emailTemplates = state.emailTemplates.map((tpl) =>
        tpl.id === id ? { ...tpl, ...patch } : tpl
      );
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/email-templates/:id/reset', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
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

  // Real Resend Email Endpoint for Email Studio & Manual Order Emails
  app.post('/api/admin/emails/send', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as {
      to?: string;
      subject?: string;
      htmlBody?: string;
      textBody?: string;
      templateName?: string;
      orderNumber?: string;
    };

    const to = String(body.to ?? '').trim();
    const subject = String(body.subject ?? '').trim();
    const htmlBody = String(body.htmlBody ?? '');
    const textBody = String(body.textBody ?? '');

    if (!to.includes('@') || !subject || !htmlBody) {
      res.status(400).json({ error: 'Recipient email, subject, and HTML body are required.' });
      return;
    }

    const state = await loadStoreState();
    const baseUrl = getAppBaseUrl(req);
    const absoluteHtml = htmlBody.replace(
      /(src|href)="\/(?!\/)/gi,
      `$1="${baseUrl}/`
    );

    const delivery = await sendEmailViaResend({
      to,
      subject,
      html: absoluteHtml,
      text: textBody,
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
        subject,
        body: textBody,
        orderNumber: body.orderNumber,
      });
      s.dispatches = [entry, ...s.dispatches].slice(0, 80);
      appendActivity(
        s,
        `Sent "${body.templateName || subject}" via Resend to ${to}`,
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

  // Migrate / Reset clean catalog & CMS data into active database (Supabase or local store)
  app.post('/api/admin/migrate-catalog', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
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
    res.json({ ok: true, ...result });
  });

  // ==================== VITE DEV / PRODUCTION STATIC ====================

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    console.error('Unhandled API error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Internal server error.',
      });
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
