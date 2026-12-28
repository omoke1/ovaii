import crypto from 'node:crypto';
import type { OrderRecord, StoreCurrency } from '../src/types.ts';

export type PaystackMode = 'test' | 'live' | 'unconfigured';

const PAYSTACK_API_BASE = 'https://api.paystack.co';

export function getPaystackSecretKey(): string | null {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();
  return key || null;
}

export function isPaystackConfigured(): boolean {
  return Boolean(getPaystackSecretKey());
}

export function getPaystackMode(): PaystackMode {
  const key = getPaystackSecretKey();
  if (!key) return 'unconfigured';
  if (key.startsWith('sk_live_')) return 'live';
  return 'test';
}

function currencyMultiplier(
  currency: StoreCurrency,
  rates?: { GBP?: number; NGN?: number }
): number {
  if (currency === 'NGN') return Number(rates?.NGN) > 0 ? Number(rates?.NGN) : 1600;
  if (currency === 'GBP') return Number(rates?.GBP) > 0 ? Number(rates?.GBP) : 0.79;
  return 1;
}

export function orderTotalToPaystackMinorUnits(
  amountUsd: number,
  currency: StoreCurrency,
  rates?: { GBP?: number; NGN?: number }
): number {
  const converted = amountUsd * currencyMultiplier(currency, rates);
  return Math.max(0, Math.round(converted * 100));
}

export function verifyPaystackWebhookSignature(rawBody: Buffer, signatureHeader: string): boolean {
  const secret = getPaystackSecretKey();
  if (!secret || !signatureHeader) return false;
  const computed = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface PaystackInitResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export async function initializePaystackTransaction(params: {
  order: OrderRecord;
  currency: StoreCurrency;
  expectedMinorAmount: number;
  baseUrl: string;
}): Promise<PaystackInitResult> {
  const key = getPaystackSecretKey();
  if (!key) {
    throw new Error('Paystack is not configured on the server yet.');
  }

  const safeBase = params.baseUrl.replace(/\/+$/, '');
  const encodedOrder = encodeURIComponent(params.order.orderNumber);
  const reference = `OVP-${params.order.orderNumber}-${crypto.randomBytes(4).toString('hex')}`;
  const callbackUrl = `${safeBase}/checkout?paystack_ref=${encodeURIComponent(reference)}&order=${encodedOrder}`;

  const response = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.order.email,
      amount: Math.max(100, Math.round(params.expectedMinorAmount)),
      currency: params.currency,
      reference,
      callback_url: callbackUrl,
      metadata: {
        orderNumber: params.order.orderNumber,
        currency: params.currency,
        expectedMinorAmount: String(Math.round(params.expectedMinorAmount)),
        customerName: params.order.customerName,
      },
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    data?: {
      authorization_url?: string;
      access_code?: string;
      reference?: string;
    };
  };

  if (!response.ok || !payload.status || !payload.data?.authorization_url) {
    throw new Error(payload.message || 'Unable to initialize Paystack transaction.');
  }

  return {
    authorizationUrl: payload.data.authorization_url,
    accessCode: payload.data.access_code || '',
    reference: payload.data.reference || reference,
  };
}

export interface PaystackVerifyData {
  id: number | string;
  status: string;
  reference: string;
  amount: number;
  currency: string;
  metadata?: {
    orderNumber?: string;
    currency?: string;
    expectedMinorAmount?: string;
  };
}

export async function verifyPaystackTransaction(reference: string): Promise<PaystackVerifyData> {
  const key = getPaystackSecretKey();
  if (!key) {
    throw new Error('Paystack is not configured on the server yet.');
  }

  const response = await fetch(
    `${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
      },
    }
  );

  const payload = (await response.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    data?: PaystackVerifyData;
  };

  if (!response.ok || !payload.status || !payload.data) {
    throw new Error(payload.message || 'Unable to verify Paystack transaction.');
  }

  return payload.data;
}
