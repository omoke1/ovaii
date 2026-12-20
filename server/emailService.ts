import { Resend } from 'resend';
import {
  buildEmailMergeContext,
  interpolateEmailTokens,
  renderEmailHtml,
  renderEmailPlainText,
  resolveTemplateFields,
} from '../src/utils/emailRenderer.ts';
import type {
  CollectionItem,
  EmailTemplateId,
  EmailTemplateRecord,
  OrderRecord,
  Product,
  ReturnRequest,
  StoreSettings,
} from '../src/types.ts';

export interface ResendSendResult {
  sent: boolean;
  provider: 'resend' | 'unconfigured';
  messageId?: string;
  error?: string;
}

function cleanEnvSecret(raw?: string): string {
  if (!raw) return '';
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (/^bearer\s+/i.test(val)) {
    val = val.replace(/^bearer\s+/i, '').trim();
  }
  return val;
}

export function isResendConfigured(): boolean {
  return Boolean(cleanEnvSecret(process.env.RESEND_API_KEY));
}

export function getResendFromAddress(storeName = 'OVAII'): string {
  const safeStore = storeName.replace(/[<>"]/g, '').trim() || 'OVAII';
  const configured = cleanEnvSecret(process.env.RESEND_FROM_EMAIL);
  if (configured) {
    // Valid "Name <email@domain.com>"
    const namedMatch = configured.match(/^([^<>]+)<\s*([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)\s*>$/);
    if (namedMatch) {
      return `${namedMatch[1].trim()} <${namedMatch[2].trim()}>`;
    }
    // Valid bare "email@domain.com"
    if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(configured)) {
      return `${safeStore} <${configured}>`;
    }
    // Bare domain like "ovaii.com" or "mail.ovaii.com"
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(configured)) {
      return `${safeStore} <orders@${configured.toLowerCase()}>`;
    }
  }
  return `${safeStore} <onboarding@resend.dev>`;
}

export async function sendEmailViaResend(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  storeName?: string;
  replyTo?: string;
}): Promise<ResendSendResult> {
  const apiKey = cleanEnvSecret(process.env.RESEND_API_KEY);
  if (!apiKey) {
    return {
      sent: false,
      provider: 'unconfigured',
      error: 'RESEND_API_KEY is not configured in server environment.',
    };
  }

  if (!apiKey.startsWith('re_')) {
    return {
      sent: false,
      provider: 'resend',
      error:
        'RESEND_API_KEY does not look like a valid Resend key (it should start with "re_"). Update it in Settings → Secrets and try again.',
    };
  }

  const resend = new Resend(apiKey);
  const from = getResendFromAddress(params.storeName);

  try {
    const response = await resend.emails.send({
      from,
      to: [params.to.trim()],
      subject: params.subject,
      html: params.html,
      text: params.text,
      ...(params.replyTo?.includes('@') ? { replyTo: params.replyTo.trim() } : {}),
    });

    if (response.error) {
      const rawMsg = response.error.message || 'Resend rejected the email request.';
      const friendlyMsg = /api key is invalid/i.test(rawMsg)
        ? 'Resend rejected RESEND_API_KEY as invalid. Create a fresh key in Resend → API Keys (starts with "re_"), paste it into Settings → Secrets without quotes or spaces, and retry.'
        : rawMsg;
      return {
        sent: false,
        provider: 'resend',
        error: friendlyMsg,
      };
    }

    return {
      sent: true,
      provider: 'resend',
      messageId: response.data?.id,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Resend delivery failed.';
    const friendlyMsg = /api key is invalid/i.test(rawMsg)
      ? 'Resend rejected RESEND_API_KEY as invalid. Create a fresh key in Resend → API Keys (starts with "re_"), paste it into Settings → Secrets without quotes or spaces, and retry.'
      : rawMsg;
    return {
      sent: false,
      provider: 'resend',
      error: friendlyMsg,
    };
  }
}

export function renderTransactionalOrderEmail(params: {
  templateId: EmailTemplateId;
  templates: EmailTemplateRecord[];
  settings: StoreSettings;
  products: Product[];
  order?: OrderRecord | null;
  returnRequest?: ReturnRequest | null;
  collection?: CollectionItem | null;
  customerName?: string;
  customerEmail?: string;
  otpCode?: string;
  outcome?: 'Approved' | 'Rejected';
  baseUrl?: string;
}): {
  enabled: boolean;
  subject: string;
  html: string;
  text: string;
} {
  const tpl =
    params.templates.find((t) => t.id === params.templateId) ?? params.templates[0];
  if (!tpl) {
    return { enabled: false, subject: '', html: '', text: '' };
  }
  const outcome = params.outcome ?? 'Approved';
  const ctx = buildEmailMergeContext({
    settings: params.settings,
    products: params.products,
    templateId: params.templateId,
    order: params.order,
    returnRequest: params.returnRequest,
    collection: params.collection,
    customerName: params.customerName,
    customerEmail: params.customerEmail,
    otpCode: params.otpCode,
    outcome,
  });
  const fields = resolveTemplateFields(tpl, outcome);
  return {
    enabled: tpl.enabled,
    subject: interpolateEmailTokens(fields.subject, ctx.vars),
    html: renderEmailHtml(tpl, ctx, params.settings, outcome, params.baseUrl),
    text: renderEmailPlainText(tpl, ctx, params.settings, outcome),
  };
}
