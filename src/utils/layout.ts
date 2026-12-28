export type PageWidthMode = 'full' | 'contained';

export type PageWidthKey =
  | 'header'
  | 'home'
  | 'department'
  | 'product'
  | 'bag'
  | 'checkout'
  | 'saved'
  | 'account'
  | 'admin';

export type StoreCurrency = 'USD' | 'NGN' | 'GBP';

export type AdminSection =
  | 'overview'
  | 'orders'
  | 'products'
  | 'collections'
  | 'lookbooks'
  | 'brands'
  | 'blog'
  | 'pages'
  | 'emails'
  | 'support'
  | 'customers'
  | 'marketing'
  | 'analytics'
  | 'team'
  | 'settings';

export type ProductStatus = 'Published' | 'Draft' | 'Archived';

export type OrderStatus =
  | 'Pending payment'
  | 'Paid'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

export type PaymentStatus = 'Unpaid' | 'Paid' | 'Refunded';

export const ORDER_STATUSES: OrderStatus[] = [
  'Pending payment',
  'Paid',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Refunded',
];

export const ORDER_PROGRESS_STEPS: Array<{
  key: 'placed' | 'paid' | 'processing' | 'shipped' | 'delivered';
  label: string;
}> = [
  { key: 'placed', label: 'Order placed' },
  { key: 'paid', label: 'Paid' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
];

export function normalizeOrderStatus(status: string): OrderStatus {
  const s = (status || '').toLowerCase();
  if (s === 'pending' || s === 'pending payment') return 'Pending payment';
  if (s === 'paid') return 'Paid';
  if (s === 'preparing' || s === 'processing') return 'Processing';
  if (s === 'shipped') return 'Shipped';
  if (s === 'delivered') return 'Delivered';
  if (s === 'refunded') return 'Refunded';
  if (s === 'cancelled' || s === 'cancelled / refunded') return 'Cancelled';
  return 'Processing';
}

export function getOrderStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'Pending payment':
      return 0;
    case 'Paid':
      return 1;
    case 'Processing':
      return 2;
    case 'Shipped':
      return 3;
    case 'Delivered':
      return 4;
    case 'Cancelled':
    case 'Refunded':
      return -1;
  }
}

export function getOrderStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'Delivered':
      return 'bg-[#e6f4ec] text-[#0c5d37]';
    case 'Shipped':
      return 'bg-sky-50 text-sky-800';
    case 'Processing':
      return 'bg-amber-50 text-amber-800';
    case 'Paid':
      return 'bg-emerald-50 text-emerald-800';
    case 'Pending payment':
      return 'bg-neutral-100 text-neutral-700';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700';
    case 'Refunded':
      return 'bg-purple-50 text-purple-700';
  }
}

export type TeamRole =
  | 'Admin'
  | 'Manager'
  | 'Inventory Manager'
  | 'Order Manager'
  | 'Marketing Manager';

export const TEAM_ROLES: TeamRole[] = [
  'Admin',
  'Manager',
  'Inventory Manager',
  'Order Manager',
  'Marketing Manager',
];

export const ROLE_ACCESS_MAP: Record<TeamRole, { summary: string; sections: AdminSection[] }> = {
  Admin: {
    summary: 'Full administrative access including team, billing & security',
    sections: ['overview', 'orders', 'products', 'collections', 'lookbooks', 'brands', 'blog', 'pages', 'emails', 'support', 'customers', 'marketing', 'analytics', 'team', 'settings'],
  },
  Manager: {
    summary: 'Orders, products, lookbooks, support, blog, emails, customers and marketing',
    sections: ['overview', 'orders', 'products', 'collections', 'lookbooks', 'brands', 'blog', 'emails', 'support', 'customers', 'marketing', 'analytics'],
  },
  'Inventory Manager': {
    summary: 'Products, collections, lookbooks, brands, support and stock',
    sections: ['overview', 'products', 'collections', 'lookbooks', 'brands', 'support'],
  },
  'Order Manager': {
    summary: 'Orders, shipping, fulfillment, support inbox and customer email templates',
    sections: ['overview', 'orders', 'support', 'emails', 'customers'],
  },
  'Marketing Manager': {
    summary: 'Lookbooks, blog, SEO, email templates, marketing, campaigns, support and analytics',
    sections: ['overview', 'lookbooks', 'blog', 'emails', 'marketing', 'support', 'analytics'],
  },
};

export function normalizeTeamRole(role: string): TeamRole {
  if (role === 'Super Admin' || role === 'Owner' || role === 'Admin') return 'Admin';
  if (role === 'Manager') return 'Manager';
  if (role === 'Merchandising' || role === 'Inventory Manager') return 'Inventory Manager';
  if (role === 'Fulfillment' || role === 'Order Manager') return 'Order Manager';
  if (role === 'Marketing Manager') return 'Marketing Manager';
  return 'Manager';
}

export function containerWidthClass(
  mode: PageWidthMode | undefined,
  maxClass = 'max-w-[1260px]'
): string {
  if (mode === 'contained') {
    return `${maxClass} mx-auto px-4 sm:px-6 lg:px-8`;
  }
  return 'w-full px-4 sm:px-6 lg:px-8';
}

export const DEFAULT_EXCHANGE_RATES = {
  GBP: 0.79,
  NGN: 1600,
};

let activeExchangeRates: { GBP: number; NGN: number } = { ...DEFAULT_EXCHANGE_RATES };

export function setActiveExchangeRates(rates?: { GBP?: number; NGN?: number }): void {
  const gbp = Number(rates?.GBP);
  const ngn = Number(rates?.NGN);
  activeExchangeRates = {
    GBP: Number.isFinite(gbp) && gbp > 0 ? gbp : DEFAULT_EXCHANGE_RATES.GBP,
    NGN: Number.isFinite(ngn) && ngn > 0 ? ngn : DEFAULT_EXCHANGE_RATES.NGN,
  };
}

export function resolveExchangeRate(
  currency: StoreCurrency,
  rates?: { GBP?: number; NGN?: number }
): number {
  if (currency === 'NGN') {
    const val = Number(rates?.NGN);
    return Number.isFinite(val) && val > 0 ? val : activeExchangeRates.NGN;
  }
  if (currency === 'GBP') {
    const val = Number(rates?.GBP);
    return Number.isFinite(val) && val > 0 ? val : activeExchangeRates.GBP;
  }
  return 1;
}

export function formatMoney(
  amountUsd: number,
  currency: StoreCurrency = 'USD',
  rates?: { GBP?: number; NGN?: number }
): string {
  const rate = resolveExchangeRate(currency, rates);
  if (currency === 'NGN') {
    const ngn = Math.round(amountUsd * rate);
    return `₦${ngn.toLocaleString('en-NG')}`;
  }
  if (currency === 'GBP') {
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

export function formatCompactMoney(
  amountUsd: number,
  currency: StoreCurrency = 'USD',
  rates?: { GBP?: number; NGN?: number }
): string {
  const rate = resolveExchangeRate(currency, rates);
  if (currency === 'NGN') {
    const ngn = amountUsd * rate;
    if (ngn >= 1_000_000) return `₦${(ngn / 1_000_000).toFixed(1)}M`;
    if (ngn >= 1_000) return `₦${Math.round(ngn / 1_000)}k`;
    return `₦${Math.round(ngn).toLocaleString('en-NG')}`;
  }
  if (currency === 'GBP') {
    const gbp = amountUsd * rate;
    if (gbp >= 1_000_000) return `£${(gbp / 1_000_000).toFixed(1)}M`;
    if (gbp >= 1_000) return `£${(gbp / 1_000).toFixed(1)}k`;
    return `£${gbp.toFixed(0)}`;
  }
  if (amountUsd >= 1_000_000) return `$${(amountUsd / 1_000_000).toFixed(1)}M`;
  if (amountUsd >= 1_000) return `$${(amountUsd / 1_000).toFixed(1)}k`;
  return `$${amountUsd.toFixed(2)}`;
}
