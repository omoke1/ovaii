import Stripe from 'stripe';
import type { OrderRecord, StoreCurrency } from '../src/types.ts';

let cachedKey: string | null = null;
let cachedClient: Stripe | null = null;

export type StripeMode = 'test' | 'live' | 'unconfigured';

export function getStripeSecretKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key || null;
}

export function getStripeWebhookSecret(): string | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  return secret || null;
}

export function isStripeConfigured(): boolean {
  return Boolean(getStripeSecretKey());
}

export function getStripeMode(): StripeMode {
  const key = getStripeSecretKey();
  if (!key) return 'unconfigured';
  if (key.startsWith('sk_test_') || key.startsWith('rk_test_')) return 'test';
  if (key.startsWith('sk_live_') || key.startsWith('rk_live_')) return 'live';
  return 'test';
}

export function getStripeClient(): Stripe | null {
  const key = getStripeSecretKey();
  if (!key) return null;
  if (!cachedClient || cachedKey !== key) {
    cachedKey = key;
    cachedClient = new Stripe(key);
  }
  return cachedClient;
}

function currencyMultiplier(
  currency: StoreCurrency,
  rates?: { GBP?: number; NGN?: number }
): number {
  if (currency === 'NGN') return Number(rates?.NGN) > 0 ? Number(rates?.NGN) : 1600;
  if (currency === 'GBP') return Number(rates?.GBP) > 0 ? Number(rates?.GBP) : 0.79;
  return 1;
}

export function orderTotalToStripeMinorUnits(
  amountUsd: number,
  currency: StoreCurrency,
  rates?: { GBP?: number; NGN?: number }
): number {
  const converted = amountUsd * currencyMultiplier(currency, rates);
  return Math.max(0, Math.round(converted * 100));
}

export function toStripeCurrencyCode(currency: StoreCurrency): 'usd' | 'gbp' | 'ngn' {
  if (currency === 'GBP') return 'gbp';
  if (currency === 'NGN') return 'ngn';
  return 'usd';
}

export async function createStripeCheckoutSession(params: {
  order: OrderRecord;
  currency: StoreCurrency;
  expectedMinorAmount?: number;
  rates?: { GBP?: number; NGN?: number };
  storeName: string;
  baseUrl: string;
}): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server yet.');
  }

  const currencyCode = toStripeCurrencyCode(params.currency);
  const amountMinor =
    typeof params.expectedMinorAmount === 'number' && params.expectedMinorAmount > 0
      ? Math.round(params.expectedMinorAmount)
      : orderTotalToStripeMinorUnits(params.order.total, params.currency, params.rates);
  const safeBase = params.baseUrl.replace(/\/+$/, '');
  const encodedOrder = encodeURIComponent(params.order.orderNumber);

  return stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: params.order.email,
    client_reference_id: params.order.orderNumber,
    metadata: {
      orderNumber: params.order.orderNumber,
      currency: params.currency,
      expectedMinorAmount: String(amountMinor),
    },
    line_items: [
      {
        price_data: {
          currency: currencyCode,
          unit_amount: amountMinor,
          product_data: {
            name: `${params.storeName || 'OVAII'} Order #${params.order.orderNumber}`,
            description: `${params.order.items.reduce((sum, i) => sum + i.quantity, 0)} item(s) — ${params.order.courier || 'Standard Delivery'}`,
          },
        },
        quantity: 1,
      },
    ],
    success_url: `${safeBase}/checkout?stripe_session={CHECKOUT_SESSION_ID}&order=${encodedOrder}`,
    cancel_url: `${safeBase}/checkout?cancelled=1&order=${encodedOrder}`,
  });
}

export function verifyStripeWebhookEvent(
  rawBody: Buffer,
  signatureHeader: string
): Stripe.Event {
  const stripe = getStripeClient();
  const webhookSecret = getStripeWebhookSecret();
  if (!stripe || !webhookSecret) {
    throw new Error('Stripe webhook secret is not configured.');
  }
  return stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
}

export async function retrieveStripeCheckoutSession(
  sessionId: string
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server yet.');
  }
  return stripe.checkout.sessions.retrieve(sessionId);
}

export function classifyStripeError(
  err: unknown,
  fallbackMessage: string
): { status: number; message: string } {
  const e = err as { type?: string; code?: string } | null | undefined;
  const type = e?.type;
  const code = e?.code;
  if (type === 'StripeAuthenticationError') {
    return {
      status: 502,
      message: 'Stripe API key was rejected. Check STRIPE_SECRET_KEY in Settings -> Secrets.',
    };
  }
  if (type === 'StripePermissionError') {
    return {
      status: 502,
      message: 'Stripe API key does not have permission for Checkout Sessions.',
    };
  }
  if (type === 'StripeInvalidRequestError' && code === 'resource_missing') {
    return {
      status: 404,
      message: 'Stripe checkout session was not found.',
    };
  }
  if (type === 'StripeInvalidRequestError') {
    return {
      status: 400,
      message: 'Stripe rejected this checkout request.',
    };
  }
  return {
    status: 502,
    message: fallbackMessage,
  };
}
