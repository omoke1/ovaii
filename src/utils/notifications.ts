import { INITIAL_EMAIL_TEMPLATES } from '../data/emailTemplatesSeed.ts';
import type {
  EmailTemplateId,
  EmailTemplateRecord,
  NotificationDispatch,
  OrderRecord,
  ReturnRequest,
  StoreSettings,
} from '../types.ts';
import {
  buildEmailMergeContext,
  interpolateEmailTokens,
  renderEmailPlainText,
  resolveTemplateFields,
} from './emailRenderer.ts';
import { formatMoney } from './layout.ts';

function nowLabel(): string {
  return new Date().toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getTrackingLink(orderNumber: string): string {
  try {
    return `${window.location.origin}/track?order=${encodeURIComponent(orderNumber)}`;
  } catch {
    return `/track?order=${encodeURIComponent(orderNumber)}`;
  }
}

export function buildMailtoUrl(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function getStoreWhatsAppNumber(settings: StoreSettings): string {
  return (settings.whatsappNumber?.trim() || settings.storePhone?.trim() || '');
}

export function resolveStoreWhatsAppUrl(
  settings: StoreSettings,
  messageOverride?: string
): string {
  if (settings.whatsappEnabled === false) return '';
  const phone = getStoreWhatsAppNumber(settings);
  if (!phone) return '';
  const message =
    messageOverride?.trim() ||
    settings.whatsappDefaultGreeting?.trim() ||
    `Hi ${settings.storeName || 'Support'}, I have a question.`;
  return buildWhatsAppUrl(phone, message);
}

export function formatOrderInvoiceText(order: OrderRecord, settings: StoreSettings): string {
  const lines = order.items.map(
    (item) =>
      `• ${item.title} (${item.colourName}, ${item.size.split(' - ')[0]}) x${item.quantity} — ${formatMoney(item.unitPrice * item.quantity, settings.currency)}`
  );
  const trackingUrl = getTrackingLink(order.orderNumber);
  return [
    `${settings.storeName} — Order Confirmation & Invoice`,
    `Order #${order.orderNumber} | Placed ${order.placedAt}`,
    ``,
    `Items:`,
    ...lines,
    ``,
    `Subtotal: ${formatMoney(order.subtotal, settings.currency)}`,
    order.discount > 0 ? `Discount: -${formatMoney(order.discount, settings.currency)}` : '',
    `Shipping: ${order.shipping === 0 ? 'Free' : formatMoney(order.shipping, settings.currency)}`,
    `Total: ${formatMoney(order.total, settings.currency)} (${order.paymentStatus ?? 'Paid'})`,
    ``,
    `Delivering to: ${order.customerName}, ${order.address}, ${order.city} ${order.postalCode}`,
    order.courier ? `Courier: ${order.courier}` : '',
    order.trackingNumber ? `Tracking Number: ${order.trackingNumber}` : '',
    order.courierTrackingUrl ? `Carrier Tracking: ${order.courierTrackingUrl}` : '',
    `Track your order: ${trackingUrl}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function resolveOrderTemplateId(
  order: OrderRecord,
  event: 'order_confirmed' | 'status_update' | 'shipped' | 'delivered'
): EmailTemplateId {
  if (event === 'order_confirmed') return 'order_confirmation';
  if (event === 'shipped') return 'order_shipped';
  if (event === 'delivered') return 'order_delivered';
  if (order.status === 'Paid') return 'payment_confirmation';
  if (order.status === 'Cancelled') return 'order_cancelled';
  if (order.status === 'Refunded') return 'refund_confirmation';
  return 'order_processing';
}

export function createOrderDispatches(
  order: OrderRecord,
  settings: StoreSettings,
  event: 'order_confirmed' | 'status_update' | 'shipped' | 'delivered',
  templates: EmailTemplateRecord[] = INITIAL_EMAIL_TEMPLATES
): NotificationDispatch[] {
  const timestamp = nowLabel();
  const trackingUrl = getTrackingLink(order.orderNumber);
  const templateId = resolveOrderTemplateId(order, event);
  const tpl = templates.find((t) => t.id === templateId);

  let emailSubject: string;
  let emailBody: string;

  if (tpl && tpl.enabled) {
    const ctx = buildEmailMergeContext({
      settings,
      products: [],
      templateId,
      order,
    });
    const fields = resolveTemplateFields(tpl);
    emailSubject = interpolateEmailTokens(fields.subject, ctx.vars);
    emailBody = renderEmailPlainText(tpl, ctx, settings);
  } else {
    const subjectMap: Record<typeof event, string> = {
      order_confirmed: `Order #${order.orderNumber} confirmed — ${settings.storeName} Invoice`,
      status_update: `Order #${order.orderNumber} update: ${order.status}`,
      shipped: `Order #${order.orderNumber} has shipped!`,
      delivered: `Order #${order.orderNumber} delivered — Thank you!`,
    };
    emailSubject = subjectMap[event];
    emailBody =
      event === 'order_confirmed'
        ? formatOrderInvoiceText(order, settings)
        : [
            `Hi ${order.customerName},`,
            ``,
            `Your ${settings.storeName} order #${order.orderNumber} status is now: ${order.status}.`,
            order.courier ? `Courier: ${order.courier}` : '',
            order.trackingNumber ? `Tracking Number: ${order.trackingNumber}` : '',
            order.estimatedDelivery ? `ETA: ${order.estimatedDelivery}` : '',
            order.courierTrackingUrl ? `Carrier Tracking: ${order.courierTrackingUrl}` : '',
            `Track live here: ${trackingUrl}`,
          ]
            .filter(Boolean)
            .join('\n');
  }

  const idBase = `dsp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return [
    {
      id: `${idBase}-em`,
      event,
      channel: 'email',
      recipientName: order.customerName,
      recipientEmail: order.email,
      recipientPhone: order.phone,
      orderNumber: order.orderNumber,
      subject: emailSubject,
      body: emailBody,
      actionUrl: buildMailtoUrl(order.email, emailSubject, emailBody),
      createdAt: timestamp,
    },
    ...(settings.whatsappEnabled !== false && (order.phone || getStoreWhatsAppNumber(settings))
      ? [
          {
            id: `${idBase}-wa`,
            event,
            channel: 'whatsapp' as const,
            recipientName: order.customerName,
            recipientEmail: order.email,
            recipientPhone: order.phone || getStoreWhatsAppNumber(settings),
            orderNumber: order.orderNumber,
            subject: emailSubject,
            body: emailBody,
            actionUrl: buildWhatsAppUrl(order.phone || getStoreWhatsAppNumber(settings), emailBody),
            createdAt: timestamp,
          },
        ]
      : []),
  ];
}

export function createReturnDispatches(
  req: ReturnRequest,
  settings: StoreSettings,
  templates: EmailTemplateRecord[] = INITIAL_EMAIL_TEMPLATES
): NotificationDispatch[] {
  const timestamp = nowLabel();
  const tpl = templates.find((t) => t.id === 'return_decision');
  const outcome: 'Approved' | 'Rejected' =
    req.status === 'Declined' ? 'Rejected' : 'Approved';

  let subject: string;
  let body: string;

  if (tpl && tpl.enabled) {
    const ctx = buildEmailMergeContext({
      settings,
      products: [],
      templateId: 'return_decision',
      returnRequest: req,
      outcome,
    });
    const fields = resolveTemplateFields(tpl, outcome);
    subject = interpolateEmailTokens(fields.subject, ctx.vars);
    body = renderEmailPlainText(tpl, ctx, settings, outcome);
  } else {
    subject = `${req.type} #${req.id} ${req.status} — Order #${req.orderNumber}`;
    body = [
      `Hi ${req.customerName},`,
      ``,
      `Your ${req.type.toLowerCase()} request (#${req.id}) for "${req.productTitle}" (Order #${req.orderNumber}) has been marked as ${req.status}.`,
      req.adminNote ? `Note from ${settings.storeName}: ${req.adminNote}` : '',
      ``,
      `Questions? Reply to ${settings.storeEmail}.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  const idBase = `dsp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return [
    {
      id: `${idBase}-em`,
      event: 'return_update',
      channel: 'email',
      recipientName: req.customerName,
      recipientEmail: req.email,
      orderNumber: req.orderNumber,
      subject,
      body,
      actionUrl: buildMailtoUrl(req.email, subject, body),
      createdAt: timestamp,
    },
    ...(settings.whatsappEnabled !== false && getStoreWhatsAppNumber(settings)
      ? [
          {
            id: `${idBase}-wa`,
            event: 'return_update' as const,
            channel: 'whatsapp' as const,
            recipientName: req.customerName,
            recipientEmail: req.email,
            recipientPhone: getStoreWhatsAppNumber(settings),
            orderNumber: req.orderNumber,
            subject,
            body,
            actionUrl: buildWhatsAppUrl(getStoreWhatsAppNumber(settings), body),
            createdAt: timestamp,
          },
        ]
      : []),
  ];
}

export function createTestEmailDispatch(params: {
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  body: string;
  orderNumber?: string;
}): NotificationDispatch {
  const { recipientEmail, recipientName = 'Store Test Recipient', subject, body, orderNumber } =
    params;
  return {
    id: `dsp-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    event: 'test_email',
    channel: 'email',
    recipientName,
    recipientEmail,
    orderNumber,
    subject: `[TEST] ${subject}`,
    body,
    actionUrl: buildMailtoUrl(recipientEmail, `[TEST] ${subject}`, body),
    createdAt: nowLabel(),
  };
}

export function downloadOrderInvoiceFile(order: OrderRecord, settings: StoreSettings): void {
  void import('./invoicePdf.ts')
    .then(({ generateOrderInvoicePdf }) => {
      generateOrderInvoicePdf(order, settings);
    })
    .catch(() => {
      // Fallback only if PDF chunk fails to load offline
      const text = formatOrderInvoiceText(order, settings);
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(settings.storeName || 'OVAII').toUpperCase()}-Invoice-${order.orderNumber}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    });
}

