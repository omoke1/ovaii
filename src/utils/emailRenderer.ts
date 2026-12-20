import { ORDER_PROGRESS_STEPS, getOrderStepIndex, formatMoney, normalizeOrderStatus } from './layout';
import type {
  CollectionItem,
  EmailTemplateId,
  EmailTemplateRecord,
  OrderRecord,
  Product,
  ReturnRequest,
  StoreSettings,
} from '../types';

export interface ResolvedEmailLineItem {
  title: string;
  brand: string;
  colourName: string;
  size: string;
  quantity: number;
  unitPrice: number;
  imageSrc: string;
}

export interface ResolvedEmailContext {
  vars: Record<string, string>;
  items: ResolvedEmailLineItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  orderStatusStep: number;
  courier: string;
  trackingNumber: string;
  eta: string;
  trackingUrl: string;
  otpCode: string;
  recommendations: Product[];
}

export function interpolateEmailTokens(
  input: string | undefined,
  vars: Record<string, string>
): string {
  if (!input) return '';
  return input.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, key: string) => {
    const k = key.toLowerCase();
    return vars[k] !== undefined ? vars[k] : match;
  });
}

export function buildEmailMergeContext(params: {
  settings: StoreSettings;
  products: Product[];
  templateId?: EmailTemplateId;
  order?: OrderRecord | null;
  returnRequest?: ReturnRequest | null;
  collection?: CollectionItem | null;
  customerName?: string;
  customerEmail?: string;
  outcome?: 'Approved' | 'Rejected';
}): ResolvedEmailContext {
  const {
    settings,
    products,
    templateId,
    order,
    returnRequest,
    collection,
    customerName,
    customerEmail,
    outcome = 'Approved',
  } = params;

  const resolvedCustomerName =
    order?.customerName || returnRequest?.customerName || customerName || 'Clara Bennett';
  const resolvedFirstName = resolvedCustomerName.split(' ')[0] || 'Clara';
  const resolvedOrderNum = order?.orderNumber || returnRequest?.orderNumber || 'OV-482910';
  const resolvedCourier = order?.courier || 'DHL Express';
  const resolvedTracking = order?.trackingNumber || 'DHL-88412093';
  const resolvedEta = order?.estimatedDelivery || 'Next working day';
  const resolvedTrackingUrl =
    order?.courierTrackingUrl ||
    `/track?order=${encodeURIComponent(resolvedOrderNum)}`;
  const resolvedTotal = order ? order.total : 129.95;
  const resolvedSubtotal = order ? order.subtotal : 129.95;
  const resolvedDiscount = order ? order.discount : 0;
  const resolvedShipping = order ? order.shipping : 0;

  const items: ResolvedEmailLineItem[] = order?.items?.length
    ? order.items.map((it) => ({
        title: it.title,
        brand: it.brand,
        colourName: it.colourName,
        size: it.size,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        imageSrc: it.image.src,
      }))
    : products.slice(0, 2).map((p) => ({
        title: p.title,
        brand: p.brand,
        colourName: p.color,
        size: p.sizes[1] || 'M',
        quantity: 1,
        unitPrice: p.price,
        imageSrc: p.image.src,
      }));

  const normalizedStatus = order ? normalizeOrderStatus(order.status) : 'Shipped';
  const orderStepFromRecord = getOrderStepIndex(normalizedStatus);
  const resolvedStep =
    templateId === 'order_delivered'
      ? 4
      : templateId === 'order_shipped'
        ? 3
        : templateId === 'order_processing'
          ? 2
          : templateId === 'order_confirmation' || templateId === 'payment_confirmation'
            ? 1
            : orderStepFromRecord === -1
              ? 2
              : orderStepFromRecord;

  const vars: Record<string, string> = {
    store_name: settings.storeName || 'OVAII',
    support_email: settings.storeEmail || 'support@ovaii.com',
    store_phone: settings.storePhone || '+44 20 7946 0821',
    customer_name: resolvedCustomerName,
    customer_first_name: resolvedFirstName,
    customer_email: order?.email || returnRequest?.email || customerEmail || 'clara@ovaii.com',
    order_number: resolvedOrderNum,
    order_total: formatMoney(resolvedTotal, settings.currency),
    order_subtotal: formatMoney(resolvedSubtotal, settings.currency),
    courier: resolvedCourier,
    tracking_number: resolvedTracking,
    eta: resolvedEta,
    tracking_url: resolvedTrackingUrl,
    otp_code: '492817',
    return_id: returnRequest?.id || 'RMA-2041',
    return_status: returnRequest?.status || outcome,
    refund_amount: formatMoney(items[0]?.unitPrice ?? 64, settings.currency),
    discount_code: settings.promoCode || 'OVAII20',
    collection_name: collection?.name || 'Evening Atelier',
  };

  return {
    vars,
    items,
    subtotal: resolvedSubtotal,
    discount: resolvedDiscount,
    shipping: resolvedShipping,
    total: resolvedTotal,
    orderStatusStep: resolvedStep,
    courier: resolvedCourier,
    trackingNumber: resolvedTracking,
    eta: resolvedEta,
    trackingUrl: resolvedTrackingUrl,
    otpCode: '492817',
    recommendations: products.slice(2, 5),
  };
}

export function resolveTemplateFields(
  tpl: EmailTemplateRecord,
  outcome: 'Approved' | 'Rejected' = 'Approved'
) {
  const rejected =
    tpl.id === 'return_decision' && outcome === 'Rejected' && tpl.returnRejectedVariant
      ? tpl.returnRejectedVariant
      : null;

  return {
    subject: rejected ? rejected.subject : tpl.subject,
    eyebrow: rejected ? rejected.eyebrow : tpl.eyebrow,
    headline: rejected ? rejected.headline : tpl.headline,
    bodyText: rejected ? rejected.bodyText : tpl.bodyText,
    highlightBoxTitle: rejected ? rejected.highlightBoxTitle : tpl.highlightBoxTitle,
    highlightBoxBody: rejected ? rejected.highlightBoxBody : tpl.highlightBoxBody,
    ctaLabel: rejected ? rejected.ctaLabel : tpl.ctaLabel,
    accentColor: rejected ? rejected.accentColor : tpl.accentColor,
  };
}

export function renderEmailPlainText(
  tpl: EmailTemplateRecord,
  ctx: ResolvedEmailContext,
  settings: StoreSettings,
  outcome: 'Approved' | 'Rejected' = 'Approved'
): string {
  const fields = resolveTemplateFields(tpl, outcome);
  const lines = [
    interpolateEmailTokens(tpl.greeting, ctx.vars),
    '',
    interpolateEmailTokens(fields.headline, ctx.vars),
    '',
    interpolateEmailTokens(fields.bodyText, ctx.vars),
  ];

  if (tpl.showVerificationCode) {
    lines.push('', `Verification Code: ${ctx.otpCode}`);
  }
  if (tpl.showOrderSummary && ctx.items.length > 0) {
    lines.push('', 'Items:');
    ctx.items.forEach((it) => {
      lines.push(
        `• ${it.title} (${it.colourName}, ${it.size}) x${it.quantity} — ${formatMoney(it.unitPrice * it.quantity, settings.currency)}`
      );
    });
    lines.push(`Total: ${formatMoney(ctx.total, settings.currency)}`);
  }
  if (tpl.showTrackingTimeline) {
    lines.push(
      '',
      `Courier: ${ctx.courier}`,
      `Tracking #: ${ctx.trackingNumber}`,
      `ETA: ${ctx.eta}`
    );
  }
  if (fields.highlightBoxBody) {
    lines.push('', `${fields.highlightBoxTitle || 'Note'}: ${interpolateEmailTokens(fields.highlightBoxBody, ctx.vars)}`);
  }
  if (fields.ctaLabel) {
    lines.push('', `${interpolateEmailTokens(fields.ctaLabel, ctx.vars)}: ${interpolateEmailTokens(tpl.ctaUrl, ctx.vars)}`);
  }
  lines.push('', interpolateEmailTokens(tpl.footerNote, ctx.vars));
  return lines.filter((l, idx) => l !== '' || lines[idx - 1] !== '').join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveEmailAssetUrl(rawUrl: string | undefined): string {
  const clean = (rawUrl || '').trim();
  if (!clean) return '';
  if (/^(https?:|data:|cid:)/i.test(clean)) return clean;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${clean.startsWith('/') ? '' : '/'}${clean}`;
  }
  return clean;
}

export function renderEmailHtml(
  tpl: EmailTemplateRecord,
  ctx: ResolvedEmailContext,
  settings: StoreSettings,
  outcome: 'Approved' | 'Rejected' = 'Approved'
): string {
  const fields = resolveTemplateFields(tpl, outcome);
  const storeName = escapeHtml(settings.storeName || 'OVAII');
  const supportEmail = escapeHtml(settings.storeEmail || 'support@ovaii.com');
  const accent = fields.accentColor || '#018849';

  const headline = escapeHtml(interpolateEmailTokens(fields.headline, ctx.vars));
  const eyebrow = escapeHtml(interpolateEmailTokens(fields.eyebrow, ctx.vars));
  const greeting = escapeHtml(interpolateEmailTokens(tpl.greeting, ctx.vars));
  const preheader = escapeHtml(interpolateEmailTokens(tpl.preheader, ctx.vars));
  const paragraphs = interpolateEmailTokens(fields.bodyText, ctx.vars)
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:26px;color:#404040;">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`
    )
    .join('');

  const resolvedHeroSrc = resolveEmailAssetUrl(tpl.heroImageUrl || (ctx.items[0]?.imageSrc));
  const heroHtml =
    tpl.showHeroBanner && resolvedHeroSrc
      ? `<tr>
          <td style="padding:0;line-height:0;font-size:0;background-color:#e9e9e9;">
            <a href="${escapeHtml(resolveEmailAssetUrl(tpl.ctaUrl || '/new'))}" style="text-decoration:none;">
              <img src="${escapeHtml(resolvedHeroSrc)}" width="600" alt="${headline}" style="display:block;width:100%;max-width:600px;height:auto;max-height:450px;object-fit:cover;border:0;" />
            </a>
          </td>
        </tr>`
      : '';

  const otpHtml = tpl.showVerificationCode
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;background-color:#f4f4f4;border:1px solid #e5e5e5;">
        <tr>
          <td align="center" style="padding:22px 16px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#737373;margin-bottom:8px;">ONE-TIME VERIFICATION CODE</div>
            <div style="font-family:Courier,monospace;font-size:32px;font-weight:800;letter-spacing:0.28em;color:#0a0a0a;">${escapeHtml(ctx.otpCode)}</div>
          </td>
        </tr>
      </table>`
    : '';

  const itemsHtml =
    tpl.showOrderSummary && ctx.items.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:28px 0;border:1px solid #e5e5e5;background-color:#ffffff;">
          <tr>
            <td style="padding:16px 20px 12px;border-bottom:1px solid #e5e5e5;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" style="font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#0a0a0a;">Order Summary</td>
                  <td align="right" style="font-family:Courier,monospace;font-size:12px;font-weight:700;color:#525252;">#${escapeHtml(ctx.vars.order_number)}</td>
                </tr>
              </table>
            </td>
          </tr>
          ${ctx.items
            .map((item) => {
              const itemImgSrc = resolveEmailAssetUrl(item.imageSrc);
              const sizeLabel = item.size ? item.size.split(' - ')[0] : '';
              return `<tr>
                <td style="padding:14px 20px;border-bottom:1px solid #f2f2f2;">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                    <tr>
                      ${
                        itemImgSrc
                          ? `<td width="64" valign="top" style="padding-right:14px;">
                              <img src="${escapeHtml(itemImgSrc)}" width="48" height="64" alt="${escapeHtml(item.title)}" style="display:block;width:48px;height:64px;object-fit:cover;background-color:#f4f4f4;border:1px solid #eeeeee;" />
                            </td>`
                          : ''
                      }
                      <td valign="middle" style="padding-right:12px;">
                        <div style="font-size:14px;font-weight:700;line-height:1.4;color:#0a0a0a;">${escapeHtml(item.title)}</div>
                        <div style="font-size:12px;line-height:1.4;color:#737373;margin-top:3px;">${escapeHtml(item.colourName)} &middot; ${escapeHtml(sizeLabel)} &middot; Qty ${item.quantity}</div>
                      </td>
                      <td align="right" valign="middle" style="white-space:nowrap;font-size:14px;font-weight:700;color:#0a0a0a;">
                        ${escapeHtml(formatMoney(item.unitPrice * item.quantity, settings.currency))}
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>`;
            })
            .join('')}
          <tr>
            <td style="padding:16px 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" style="font-size:15px;font-weight:800;color:#0a0a0a;">Total</td>
                  <td align="right" style="font-size:15px;font-weight:800;color:#0a0a0a;white-space:nowrap;">${escapeHtml(formatMoney(ctx.total, settings.currency))}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>`
      : '';

  const isDeliveredState = tpl.id === 'order_delivered' || ctx.orderStatusStep >= 4;
  const trackingHtml = tpl.showTrackingTimeline
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:26px 0;background-color:#f8faf9;border:1px solid #d7e7df;">
        <tr>
          <td style="padding:16px 18px 18px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
              <tr>
                <td align="left" style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#018849;">
                  ${escapeHtml(ctx.courier)}
                </td>
                <td align="right" style="font-family:Courier,monospace;font-size:12px;font-weight:700;color:#404040;">
                  ${escapeHtml(ctx.trackingNumber)}
                </td>
              </tr>
            </table>
            <div style="font-size:13px;color:#404040;margin-top:6px;">${
              isDeliveredState
                ? 'Delivery status: <strong style="color:#018849;">Delivered</strong>'
                : `Estimated arrival: <strong style="color:#0a0a0a;">${escapeHtml(ctx.eta)}</strong>`
            }</div>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;margin-top:14px;">
              <tr>
                ${ORDER_PROGRESS_STEPS.map((_, idx) => {
                  const done = idx <= ctx.orderStatusStep;
                  return `<td width="20%" style="padding:0 2px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td height="6" style="height:6px;line-height:6px;font-size:6px;background-color:${done ? '#018849' : '#e5e5e5'};">&nbsp;</td>
                      </tr>
                    </table>
                  </td>`;
                }).join('')}
              </tr>
              <tr>
                ${ORDER_PROGRESS_STEPS.map((s, idx) => {
                  const done = idx <= ctx.orderStatusStep;
                  const isCurrent = idx === ctx.orderStatusStep;
                  return `<td width="20%" align="center" valign="top" style="padding:6px 1px 0;font-size:10px;line-height:1.3;font-weight:${done ? '700' : '400'};color:${isCurrent ? '#018849' : done ? '#0a0a0a' : '#a3a3a3'};">
                    ${escapeHtml(s.label)}
                  </td>`;
                }).join('')}
              </tr>
            </table>
          </td>
        </tr>
      </table>`
    : '';

  const calloutHtml = fields.highlightBoxBody
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;background-color:#f4f4f4;border:1px solid #e5e5e5;">
        <tr>
          <td style="padding:16px 20px;">
            ${fields.highlightBoxTitle ? `<div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#0a0a0a;margin-bottom:6px;">${escapeHtml(interpolateEmailTokens(fields.highlightBoxTitle, ctx.vars))}</div>` : ''}
            <div style="font-size:13px;line-height:20px;color:#404040;">${escapeHtml(interpolateEmailTokens(fields.highlightBoxBody, ctx.vars))}</div>
          </td>
        </tr>
      </table>`
    : '';

  const recommendationsHtml =
    tpl.showRecommendations && ctx.recommendations.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:32px;padding-top:22px;border-top:1px solid #e5e5e5;">
          <tr>
            <td style="padding-bottom:14px;font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#737373;">
              Complete the Look
            </td>
          </tr>
          <tr>
            <td>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;">
                <tr>
                  ${ctx.recommendations
                    .slice(0, 2)
                    .map((rec, idx) => {
                      const recImg = resolveEmailAssetUrl(rec.image.src);
                      const padLeft = idx === 0 ? '0' : '8px';
                      const padRight = idx === 1 ? '0' : '8px';
                      return `<td width="50%" valign="top" style="padding:0 ${padRight} 0 ${padLeft};">
                        ${
                          recImg
                            ? `<a href="#" style="text-decoration:none;"><img src="${escapeHtml(recImg)}" width="260" alt="${escapeHtml(rec.title)}" style="display:block;width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;background-color:#f4f4f4;border:1px solid #eeeeee;" /></a>`
                            : ''
                        }
                        <div style="font-size:14px;font-weight:700;line-height:20px;color:#0a0a0a;margin-top:10px;"><a href="#" style="color:#0a0a0a;text-decoration:none;">${escapeHtml(rec.title)}</a></div>
                        <div style="font-size:12px;line-height:18px;color:#737373;margin-top:2px;">${escapeHtml(rec.color)}</div>
                        <div style="font-size:14px;font-weight:700;line-height:20px;color:#0a0a0a;margin-top:6px;">${escapeHtml(formatMoney(rec.price, settings.currency))}</div>
                      </td>`;
                    })
                    .join('')}
                </tr>
              </table>
            </td>
          </tr>
        </table>`
      : '';

  const ctaLabel = escapeHtml(interpolateEmailTokens(fields.ctaLabel, ctx.vars));
  const rawCtaUrl = interpolateEmailTokens(tpl.ctaUrl, ctx.vars);
  const ctaUrl = escapeHtml(resolveEmailAssetUrl(rawCtaUrl) || '#');
  const footerNote = escapeHtml(interpolateEmailTokens(tpl.footerNote, ctx.vars));

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapeHtml(interpolateEmailTokens(fields.subject, ctx.vars))}</title>
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <style>table,td,div,p,a,h1,h2{font-family:Arial,Helvetica,sans-serif !important;}</style>
  <![endif]-->
  <style>
    body, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
    img { -ms-interpolation-mode:bicubic; border:0; outline:none; text-decoration:none; }
    a[x-apple-data-detectors] { color:inherit !important; text-decoration:none !important; }

    @media only screen and (max-width:620px) {
      .container { width:100% !important; }
      .pad-outer { padding:0 !important; }
      .pad-x     { padding-left:20px !important; padding-right:20px !important; }
      .h1        { font-size:32px !important; line-height:36px !important; }
      .nav-link  { padding:0 8px !important; }
      .btn-full a { display:block !important; text-align:center !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#ececec;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;color:#0a0a0a;">

  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
    ${preheader}
    &#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#ececec;">
    <tr>
      <td align="center" class="pad-outer" style="padding:24px 10px;">

        <!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
        <table role="presentation" class="container" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background-color:#ffffff;">

          <!-- HEADER -->
          <tr>
            <td align="center" bgcolor="#0a0a0a" style="background-color:#0a0a0a;padding:24px 20px 0;">
              <a href="#" style="text-decoration:none;">
                <span style="font-size:26px;font-weight:800;letter-spacing:0.2em;color:#ffffff;text-transform:lowercase;">${storeName.toLowerCase()}</span>
              </a>
            </td>
          </tr>
          <tr>
            <td align="center" bgcolor="#0a0a0a" style="background-color:#0a0a0a;padding:14px 12px 20px;font-size:12px;line-height:16px;">
              <a class="nav-link" href="#" style="color:#d4d4d4;text-decoration:none;padding:0 12px;font-weight:600;">Women</a>
              <a class="nav-link" href="#" style="color:#d4d4d4;text-decoration:none;padding:0 12px;font-weight:600;">Men</a>
              <a class="nav-link" href="#" style="color:#d4d4d4;text-decoration:none;padding:0 12px;font-weight:600;">Outerwear</a>
              <a class="nav-link" href="#" style="color:#ffffff;text-decoration:underline;padding:0 12px;font-weight:800;">New in</a>
            </td>
          </tr>

          ${heroHtml}

          <!-- CONTENT BODY -->
          <tr>
            <td class="pad-x" style="padding:44px 40px 12px;">
              <div style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${accent};margin-bottom:10px;">${eyebrow}</div>
              <h1 class="h1" style="margin:0;font-size:40px;line-height:44px;font-weight:800;letter-spacing:-0.03em;color:#0a0a0a;">${headline}</h1>
            </td>
          </tr>
          <tr>
            <td class="pad-x" style="padding:16px 40px 0;">
              <p style="margin:0 0 16px;font-size:16px;line-height:24px;font-weight:700;color:#0a0a0a;">${greeting}</p>
              ${paragraphs}
            </td>
          </tr>






<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapeHtml(interpolateEmailTokens(fields.subject, ctx.vars))}</title>
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <style>table,td,div,p,a,h1,h2{font-family:Arial,Helvetica,sans-serif !important;}</style>
  <![endif]-->
  <style>
    body, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
    img { -ms-interpolation-mode:bicubic; border:0; outline:none; text-decoration:none; }
    a[x-apple-data-detectors] { color:inherit !important; text-decoration:none !important; }

    @media only screen and (max-width:620px) {
      .container { width:100% !important; }
      .pad-outer { padding:0 !important; }
      .pad-x     { padding-left:20px !important; padding-right:20px !important; }
      .h1        { font-size:32px !important; line-height:36px !important; }
      .nav-link  { padding:0 8px !important; }
      .btn-full a { display:block !important; text-align:center !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#ececec;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;color:#0a0a0a;">

  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
    ${preheader}
    &#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#ececec;">
    <tr>
      <td align="center" class="pad-outer" style="padding:24px 10px;">

        <!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
        <table role="presentation" class="container" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background-color:#ffffff;">

          <!-- HEADER -->
          <tr>
            <td align="center" bgcolor="#0a0a0a" style="background-color:#0a0a0a;padding:24px 20px 0;">
              <a href="#" style="text-decoration:none;">
                <span style="font-size:26px;font-weight:800;letter-spacing:0.2em;color:#ffffff;text-transform:lowercase;">${storeName.toLowerCase()}</span>
              </a>
            </td>
          </tr>
          <tr>
            <td align="center" bgcolor="#0a0a0a" style="background-color:#0a0a0a;padding:14px 12px 20px;font-size:12px;line-height:16px;">
              <a class="nav-link" href="#" style="color:#d4d4d4;text-decoration:none;padding:0 12px;font-weight:600;">Women</a>
              <a class="nav-link" href="#" style="color:#d4d4d4;text-decoration:none;padding:0 12px;font-weight:600;">Men</a>
              <a class="nav-link" href="#" style="color:#d4d4d4;text-decoration:none;padding:0 12px;font-weight:600;">Outerwear</a>
              <a class="nav-link" href="#" style="color:#ffffff;text-decoration:underline;padding:0 12px;font-weight:800;">New in</a>
            </td>
          </tr>

          ${heroHtml}

          <!-- CONTENT BODY -->
          <tr>
            <td class="pad-x" style="padding:44px 40px 12px;">
              <div style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${accent};margin-bottom:10px;">${eyebrow}</div>
              <h1 class="h1" style="margin:0;font-size:40px;line-height:44px;font-weight:800;letter-spacing:-0.03em;color:#0a0a0a;">${headline}</h1>
            </td>
          </tr>
          <tr>
            <td class="pad-x" style="padding:16px 40px 0;">
              <p style="margin:0 0 16px;font-size:16px;line-height:24px;font-weight:700;color:#0a0a0a;">${greeting}</p>
              ${paragraphs}
            </td>
          </tr>

          ${otpHtml ? `<tr><td class="pad-x" style="padding:0 40px;">${otpHtml}</td></tr>` : ''}
          ${trackingHtml ? `<tr><td class="pad-x" style="padding:0 40px;">${trackingHtml}</td></tr>` : ''}
          ${itemsHtml ? `<tr><td class="pad-x" style="padding:0 40px;">${itemsHtml}</td></tr>` : ''}
          ${calloutHtml ? `<tr><td class="pad-x" style="padding:0 40px;">${calloutHtml}</td></tr>` : ''}
          ${
            ctaLabel
              ? `<tr>
              <td class="pad-x" style="padding:28px 40px 40px;">
                <table role="presentation" class="btn-full" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="center" bgcolor="${accent}" style="background-color:${accent};">
                      <!--[if mso]>
                      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${ctaUrl}" style="height:52px;v-text-anchor:middle;width:280px;" arcsize="0%" stroke="f" fillcolor="${accent}">
                        <w:anchorlock/>
                        <center style="color:#ffffff;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;">${ctaLabel}</center>
                      </v:roundrect>
                      <![endif]-->
                      <!--[if !mso]><!-->
                      <a href="${ctaUrl}" style="display:inline-block;background-color:${accent};color:#ffffff;font-size:15px;font-weight:800;line-height:20px;letter-spacing:0.01em;text-decoration:none;padding:16px 40px;mso-hide:all;">${ctaLabel}</a>
                      <!--<![endif]-->
                    </td>
                  </tr>
                </table>
              </td>
            </tr>`
              : ''
          }
          ${recommendationsHtml ? `<tr><td class="pad-x" style="padding:0 40px 20px;">${recommendationsHtml}</td></tr>` : ''}

          <!-- SERVICE STRIP -->
          <tr>
            <td class="pad-x" style="padding:32px 40px;border-top:1px solid #e5e5e5;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;">
                <tr>
                  <td align="center" valign="top" style="padding:0 6px;font-size:12px;line-height:18px;font-weight:700;color:#0a0a0a;">28-day returns</td>
                  <td align="center" valign="top" style="padding:0 6px;font-size:12px;line-height:18px;font-weight:700;color:#0a0a0a;">Online size swaps</td>
                  <td align="center" valign="top" style="padding:0 6px;font-size:12px;line-height:18px;font-weight:700;color:#0a0a0a;">Tracked delivery</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td align="center" bgcolor="#f6f6f6" style="background-color:#f6f6f6;border-top:1px solid #e5e5e5;padding:28px 24px 32px;font-size:12px;line-height:19px;color:#737373;">
              <div style="font-size:15px;font-weight:800;letter-spacing:0.18em;color:#0a0a0a;margin-bottom:10px;">${storeName.toLowerCase()}</div>
              <div style="margin-bottom:12px;">
                <a href="#" style="color:#404040;text-decoration:underline;">Instagram</a>&nbsp;&nbsp;&nbsp;
                <a href="#" style="color:#404040;text-decoration:underline;">TikTok</a>&nbsp;&nbsp;&nbsp;
                <a href="#" style="color:#404040;text-decoration:underline;">Help centre</a>
              </div>
              <div>Support: <a href="mailto:${supportEmail}" style="color:#404040;">${supportEmail}</a></div>
              <div style="margin-top:10px;">${footerNote}</div>
              <div style="margin-top:10px;">
                <a href="#" style="color:#737373;text-decoration:underline;">Email preferences</a>&nbsp;&nbsp;&nbsp;
                <a href="#" style="color:#737373;text-decoration:underline;">Unsubscribe</a>
              </div>
            </td>
          </tr>

        </table>
        <!--[if mso]></td></tr></table><![endif]-->

      </td>
    </tr>
  </table>
</body>
</html>`;
}
