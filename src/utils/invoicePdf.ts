import { jsPDF } from 'jspdf';
import type { OrderRecord, StoreCurrency, StoreSettings } from '../types.ts';

function toPdfSafeText(input: string): string {
  return String(input ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u20A6/g, 'NGN ')
    .replace(/[^\x20-\x7E\xA3]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatPdfMoney(
  amountUsd: number,
  currency: StoreCurrency = 'USD',
  rates?: { GBP?: number; NGN?: number }
): string {
  if (currency === 'NGN') {
    const rate = Number(rates?.NGN) > 0 ? Number(rates?.NGN) : 1600;
    const ngn = Math.round(amountUsd * rate);
    return `NGN ${ngn.toLocaleString('en-NG')}`;
  }
  if (currency === 'GBP') {
    const rate = Number(rates?.GBP) > 0 ? Number(rates?.GBP) : 0.79;
    return `£${(amountUsd * rate).toLocaleString('en-GB', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `$${amountUsd.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generateOrderInvoicePdf(order: OrderRecord, settings: StoreSettings): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  const brandName = toPdfSafeText((settings.storeName || 'OVAII').toUpperCase());
  const currency = order.currency || settings.currency || 'GBP';
  const rates = settings.exchangeRates;
  const isPaid = order.paymentStatus === 'Paid';
  const paymentBadgeLabel = isPaid
    ? 'PAID'
    : order.paymentStatus === 'Refunded'
      ? 'REFUNDED'
      : 'PENDING PAYMENT';

  // ==================== HEADER BAND ====================
  const headerHeight = 36;
  doc.setFillColor(10, 10, 10);
  doc.rect(0, 0, pageWidth, headerHeight, 'F');

  // Emerald brand accent strip
  doc.setFillColor(1, 136, 73);
  doc.rect(0, headerHeight, pageWidth, 1.8, 'F');

  // Brand wordmark
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text(brandName, margin, 19);

  // Brand subtitle
  doc.setTextColor(185, 185, 185);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('UK AFRICAN & CONTEMPORARY FASHION', margin, 26);

  // Invoice title on right
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('INVOICE', pageWidth - margin, 14, { align: 'right' });

  doc.setTextColor(210, 210, 210);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Order #${toPdfSafeText(order.orderNumber)}`, pageWidth - margin, 20.5, {
    align: 'right',
  });
  doc.text(`Date: ${toPdfSafeText(order.placedAt)}`, pageWidth - margin, 25.5, {
    align: 'right',
  });

  // Payment status badge inside header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  const badgeWidth = doc.getTextWidth(paymentBadgeLabel) + 6;
  const badgeX = pageWidth - margin - badgeWidth;
  if (isPaid) {
    doc.setFillColor(1, 136, 73);
  } else if (order.paymentStatus === 'Refunded') {
    doc.setFillColor(115, 115, 115);
  } else {
    doc.setFillColor(217, 119, 6);
  }
  doc.rect(badgeX, 28, badgeWidth, 4.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(paymentBadgeLabel, badgeX + badgeWidth / 2, 31.3, { align: 'center' });

  // ==================== DETAILS SECTION ====================
  let y = 49;
  const colGap = 10;
  const colWidth = (contentWidth - colGap) / 2;

  // Subtle info panel
  doc.setFillColor(247, 247, 247);
  doc.setDrawColor(230, 230, 230);
  doc.setLineWidth(0.3);
  doc.rect(margin, y - 5, contentWidth, 38, 'FD');

  // Left: Delivering to
  doc.setTextColor(1, 136, 73);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('BILL TO / DELIVERING TO', margin + 5, y + 1);

  doc.setTextColor(15, 15, 15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(toPdfSafeText(order.customerName), margin + 5, y + 7.5);

  doc.setTextColor(70, 70, 70);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const addressLines = doc.splitTextToSize(
    toPdfSafeText(order.address),
    colWidth - 8
  ) as string[];
  let addrY = y + 13;
  addressLines.slice(0, 2).forEach((line) => {
    doc.text(line, margin + 5, addrY);
    addrY += 4.3;
  });
  doc.text(
    toPdfSafeText(`${order.city}${order.postalCode ? `, ${order.postalCode}` : ''}`),
    margin + 5,
    addrY
  );
  addrY += 4.3;
  doc.text(toPdfSafeText(order.email), margin + 5, addrY);
  if (order.phone) {
    addrY += 4.3;
    doc.text(toPdfSafeText(order.phone), margin + 5, addrY);
  }

  // Right: Order & Delivery
  const rightX = margin + colWidth + colGap;
  doc.setTextColor(1, 136, 73);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('ORDER & DELIVERY DETAILS', rightX, y + 1);

  const metaRows: Array<[string, string]> = [
    ['Status', toPdfSafeText(order.status)],
    ['Payment', toPdfSafeText(order.paymentLabel || 'Card Payment')],
    ['Courier', toPdfSafeText(order.courier || 'Standard Delivery')],
  ];
  if (order.trackingNumber) {
    metaRows.push(['Tracking', toPdfSafeText(order.trackingNumber)]);
  }
  if (order.estimatedDelivery) {
    metaRows.push(['ETA', toPdfSafeText(order.estimatedDelivery)]);
  }

  let metaY = y + 7.5;
  metaRows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(95, 95, 95);
    doc.text(`${label}:`, rightX, metaY);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 15, 15);
    const wrappedVal = doc.splitTextToSize(value, colWidth - 22) as string[];
    doc.text(wrappedVal[0] || '', rightX + 18, metaY);
    metaY += 5.1;
  });

  // ==================== LINE ITEMS TABLE ====================
  y = 95;

  const colItemX = margin + 3;
  const colItemW = 78;
  const colVariantX = colItemX + colItemW + 2;
  const colVariantW = 38;
  const colQtyX = colVariantX + colVariantW + 8;
  const colPriceX = margin + contentWidth - 29;
  const colTotalX = margin + contentWidth - 3;

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(18, 18, 18);
    doc.rect(margin, topY, contentWidth, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('ITEM', colItemX, topY + 5.6);
    doc.text('COLOUR / SIZE', colVariantX, topY + 5.6);
    doc.text('QTY', colQtyX, topY + 5.6, { align: 'center' });
    doc.text('UNIT PRICE', colPriceX, topY + 5.6, { align: 'right' });
    doc.text('AMOUNT', colTotalX, topY + 5.6, { align: 'right' });
  };

  drawTableHeader(y);
  y += 8.5;

  order.items.forEach((item, idx) => {
    const titleLines = doc.splitTextToSize(toPdfSafeText(item.title), colItemW) as string[];
    const variantText = toPdfSafeText(`${item.colourName} / ${item.size}`);
    const variantLines = doc.splitTextToSize(variantText, colVariantW) as string[];
    const rowLines = Math.max(titleLines.length, variantLines.length, 1);
    const rowHeight = Math.max(11, rowLines * 4.2 + 5);

    if (y + rowHeight > pageHeight - 62) {
      doc.addPage();
      y = 20;
      drawTableHeader(y);
      y += 8.5;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 248, 248);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    doc.setDrawColor(232, 232, 232);
    doc.setLineWidth(0.25);
    doc.line(margin, y + rowHeight, margin + contentWidth, y + rowHeight);

    doc.setTextColor(15, 15, 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    titleLines.forEach((line, i) => {
      doc.text(line, colItemX, y + 5.6 + i * 4.1);
    });

    if (item.brand) {
      doc.setTextColor(120, 120, 120);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.text(toPdfSafeText(item.brand.toUpperCase()), colItemX, y + 5.6 + titleLines.length * 4.1);
    }

    doc.setTextColor(75, 75, 75);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    variantLines.forEach((line, i) => {
      doc.text(line, colVariantX, y + 5.6 + i * 4.1);
    });

    doc.setTextColor(15, 15, 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(String(item.quantity), colQtyX, y + 5.6, { align: 'center' });
    doc.text(formatPdfMoney(item.unitPrice, currency, rates), colPriceX, y + 5.6, {
      align: 'right',
    });

    doc.setFont('helvetica', 'bold');
    doc.text(formatPdfMoney(item.unitPrice * item.quantity, currency, rates), colTotalX, y + 5.6, {
      align: 'right',
    });

    y += rowHeight;
  });

  // ==================== TOTALS SUMMARY ====================
  if (y > pageHeight - 68) {
    doc.addPage();
    y = 24;
  }

  y += 8;
  const summaryWidth = 76;
  const summaryX = margin + contentWidth - summaryWidth;

  const drawSummaryRow = (
    label: string,
    value: string,
    color: [number, number, number] = [65, 65, 65]
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(color[0], color[1], color[2]);
    doc.text(label, summaryX + 2, y);
    doc.text(value, margin + contentWidth - 2, y, { align: 'right' });
    y += 6;
  };

  drawSummaryRow('Subtotal', formatPdfMoney(order.subtotal, currency, rates));

  if (order.discount > 0) {
    drawSummaryRow('Discount', `-${formatPdfMoney(order.discount, currency, rates)}`, [1, 136, 73]);
  }

  drawSummaryRow(
    'Shipping',
    order.shipping === 0 ? 'Free' : formatPdfMoney(order.shipping, currency, rates)
  );

  if (settings.taxRatePercent > 0) {
    drawSummaryRow(
      settings.taxIncludedInPrices
        ? `VAT (${settings.taxRatePercent}% incl.)`
        : `Estimated Tax (${settings.taxRatePercent}%)`,
      settings.taxIncludedInPrices ? 'Included' : 'Calculated',
      [115, 115, 115]
    );
  }

  y += 1;
  doc.setFillColor(10, 10, 10);
  doc.rect(summaryX, y - 4.5, summaryWidth, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('TOTAL', summaryX + 3.5, y + 2);
  doc.text(formatPdfMoney(order.total, currency, rates), margin + contentWidth - 3.5, y + 2, {
    align: 'right',
  });

  // Left-side thank-you note aligned next to totals
  doc.setTextColor(15, 15, 15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Thank you for shopping with ${brandName}.`, margin, y - 13);

  doc.setTextColor(100, 100, 100);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const noteLines = doc.splitTextToSize(
    'Easy 28-day returns on unworn items with original tags. Need help with this order? Contact our support team with your order number.',
    contentWidth - summaryWidth - 10
  ) as string[];
  noteLines.forEach((line, i) => {
    doc.text(line, margin, y - 7.5 + i * 4.1);
  });

  // ==================== FOOTER ON EVERY PAGE ====================
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    const footerY = pageHeight - 18;
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.3);
    doc.line(margin, footerY - 5, margin + contentWidth, footerY - 5);

    doc.setTextColor(15, 15, 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(brandName, margin, footerY);

    const contactParts = [
      settings.storeAddress ? toPdfSafeText(settings.storeAddress) : '',
      settings.storeEmail ? toPdfSafeText(settings.storeEmail) : '',
      settings.storePhone ? toPdfSafeText(settings.storePhone) : '',
    ].filter(Boolean);

    doc.setTextColor(110, 110, 110);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    if (contactParts.length > 0) {
      doc.text(contactParts.join('  |  '), margin, footerY + 4.3);
    }

    doc.text(`Page ${p} of ${pageCount}`, margin + contentWidth, footerY + 4.3, {
      align: 'right',
    });
  }

  const safeFileSlug = brandName.replace(/[^A-Z0-9]+/g, '-') || 'OVAII';
  const safeOrderNum = String(order.orderNumber).replace(/[^a-zA-Z0-9-]+/g, '');
  doc.save(`${safeFileSlug}-Invoice-${safeOrderNum}.pdf`);
}
