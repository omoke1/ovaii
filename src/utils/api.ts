import type {
  AbandonedCartRecord,
  ActivityEntry,
  AdminSession,
  AnalyticsData,
  BlogPost,
  CategoryRecord,
  CollectionItem,
  CourierPartner,
  CustomerAddress,
  CustomerNotification,
  CustomerProfile,
  CustomerUser,
  DiscountCode,
  EmailBroadcast,
  EmailTemplateId,
  EmailTemplateRecord,
  ExitPopupConfig,
  FeaturedBrandItem,
  FooterConfig,
  MarketingCampaign,
  NewsletterSubscriber,
  NotificationDispatch,
  OrderRecord,
  Product,
  ReturnRequest,
  ReturnStatus,
  ReviewItem,
  StorePageRecord,
  StoreSettings,
  TeamMember,
  TopUtilityBarConfig,
} from '../types';

export interface ExtendedAnalyticsData extends AnalyticsData {
  devices?: { mobile: number; desktop: number; tablet: number };
  sources?: Record<string, { visitors: number; clicks: number }>;
}

export interface HealthResponse {
  ok: boolean;
  dbEngine: 'supabase' | 'local-store';
  resendConfigured: boolean;
  adminPasscodeEnvConfigured: boolean;
}

export interface BootstrapResponse {
  dbEngine: 'supabase' | 'local-store';
  resendConfigured: boolean;
  stripeConfigured?: boolean;
  stripeMode?: 'test' | 'live' | 'unconfigured';
  products: Product[];
  collections: CollectionItem[];
  categories: CategoryRecord[];
  featuredBrands: FeaturedBrandItem[];
  blogPosts: BlogPost[];
  blogCategories: string[];
  topUtilityBar: TopUtilityBarConfig;
  footerConfig: FooterConfig;
  exitPopupConfig: ExitPopupConfig;
  storePages: StorePageRecord[];
  couriers: CourierPartner[];
  settings: StoreSettings;
  customReviews: Record<string, ReviewItem[]>;
  activePromoCodes: Array<{
    code: string;
    type: 'percent' | 'fixed';
    value: number;
    minOrder: number;
  }>;
}

export interface AdminBootstrapResponse {
  dbEngine: 'supabase' | 'local-store';
  resendConfigured: boolean;
  stripeConfigured?: boolean;
  stripeMode?: 'test' | 'live' | 'unconfigured';
  orders: OrderRecord[];
  returns: ReturnRequest[];
  dispatches: NotificationDispatch[];
  analytics: ExtendedAnalyticsData;
  discounts: DiscountCode[];
  campaigns: MarketingCampaign[];
  broadcasts: EmailBroadcast[];
  abandonedCarts: AbandonedCartRecord[];
  activityLog: ActivityEntry[];
  team: TeamMember[];
  customers: CustomerUser[];
  emailTemplates: EmailTemplateRecord[];
  newsletterSubscribers: NewsletterSubscriber[];
}

export interface CustomerAccountPayload {
  token?: string;
  user: CustomerUser;
  profile: CustomerProfile;
  addresses: CustomerAddress[];
  savedIds: string[];
  notifications: CustomerNotification[];
  orders: OrderRecord[];
  returns: ReturnRequest[];
}

export interface EmailDeliveryResult {
  sent: boolean;
  provider: 'resend' | 'unconfigured';
  messageId?: string;
  error?: string;
}

export interface SafeTrackedOrder {
  orderNumber: string;
  customerFirstName: string;
  city: string;
  deliveryMethod: string;
  status: OrderRecord['status'];
  paymentStatus: NonNullable<OrderRecord['paymentStatus']>;
  placedAt: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  courier?: string;
  courierId?: string;
  trackingNumber?: string;
  courierTrackingUrl?: string;
  estimatedDelivery?: string;
  dispatchNote?: string;
  trackingEvents: NonNullable<OrderRecord['trackingEvents']>;
  items: OrderRecord['items'];
}

// Bearer tokens are stored exclusively in JS memory (never localStorage/sessionStorage)
let adminTokenMemory: string | null = null;
let customerTokenMemory: string | null = null;

export function setAdminToken(token: string | null): void {
  adminTokenMemory = token;
}

export function getAdminToken(): string | null {
  return adminTokenMemory;
}

export function setCustomerToken(token: string | null): void {
  customerTokenMemory = token;
}

export function getCustomerToken(): string | null {
  return customerTokenMemory;
}

async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: 'admin' | 'customer' | 'none';
  } = {}
): Promise<T> {
  const { method = 'GET', body, auth = 'none' } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const token =
    auth === 'admin'
      ? adminTokenMemory
      : auth === 'customer'
        ? customerTokenMemory
        : null;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
  const fullUrl = url.startsWith('/') && apiBase ? `${apiBase}${url}` : url;

  const res = await fetch(fullUrl, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) {
    return {} as T;
  }

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.toLowerCase().includes('application/json');
  const data = isJson
    ? ((await res.json().catch(() => ({}))) as T & { error?: string })
    : ({} as T & { error?: string });

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  if (!isJson) {
    throw new Error('API returned HTML instead of JSON. Check your backend API URL.');
  }
  return data;
}

export const api = {
  health: () => apiRequest<HealthResponse>('/api/health'),

  bootstrap: () => apiRequest<BootstrapResponse>('/api/bootstrap'),

  recordAnalyticsEvent: (payload: {
    type: 'visitor' | 'page_view' | 'product_click' | 'add_to_bag' | 'checkout_start' | 'search';
    productId?: string;
    device?: 'mobile' | 'desktop' | 'tablet';
    source?: string;
  }) => apiRequest<{ analytics: ExtendedAnalyticsData }>('/api/analytics/event', { method: 'POST', body: payload }),

  validateDiscount: (code: string, subtotal: number) =>
    apiRequest<{
      valid: boolean;
      code?: string;
      type?: 'percent' | 'fixed';
      value?: number;
      discountAmount?: number;
      error?: string;
    }>('/api/discounts/validate', { method: 'POST', body: { code, subtotal } }),

  addProductReview: (productId: string, review: Partial<ReviewItem>) =>
    apiRequest<{ review: ReviewItem; reviews: ReviewItem[] }>(
      `/api/products/${encodeURIComponent(productId)}/reviews`,
      { method: 'POST', body: review }
    ),

  trackOrder: (orderQuery: string, email?: string) => {
    const qs = new URLSearchParams({ order: orderQuery.trim() });
    if (email && email.trim()) qs.set('email', email.trim());
    return apiRequest<{ order: SafeTrackedOrder }>(`/api/orders/track?${qs.toString()}`);
  },

  placeOrder: (payload: {
    customerName: string;
    email: string;
    phone?: string;
    address: string;
    city: string;
    postalCode: string;
    courierId?: string;
    paymentMethod: 'card' | 'paypal' | 'bank';
    promoCode?: string;
    notes?: string;
    items: Array<{
      productId: string;
      colourId?: string;
      colourName: string;
      size: string;
      quantity: number;
    }>;
  }) =>
    apiRequest<{ order: OrderRecord; emailDelivery: EmailDeliveryResult }>('/api/orders', {
      method: 'POST',
      body: payload,
    }),

  createStripeCheckoutSession: (payload: { orderNumber: string; email: string }) =>
    apiRequest<{ url: string; sessionId: string; mode: 'test' | 'live' | 'unconfigured' }>(
      '/api/payments/stripe/checkout-session',
      { method: 'POST', body: payload }
    ),

  confirmStripeSession: (payload: { sessionId: string; orderNumber: string }) =>
    apiRequest<{
      verified: boolean;
      order: OrderRecord;
      mode: 'test' | 'live';
      emailDelivery?: EmailDeliveryResult;
    }>('/api/payments/stripe/confirm', { method: 'POST', body: payload }),

  // Customer Auth (Email OTP Primary + Optional Backup Password)
  requestCustomerOtp: (payload: { email: string; name?: string }) =>
    apiRequest<{ ok: boolean; requiresName: boolean; cooldownSeconds: number }>(
      '/api/auth/otp/request',
      {
        method: 'POST',
        body: payload,
      }
    ),

  verifyCustomerOtp: (payload: { email: string; code: string; name?: string }) =>
    apiRequest<CustomerAccountPayload & { token: string }>('/api/auth/otp/verify', {
      method: 'POST',
      body: payload,
    }),

  registerCustomer: (payload: { name: string; email: string; password: string }) =>
    apiRequest<CustomerAccountPayload & { token: string }>('/api/auth/register', {
      method: 'POST',
      body: payload,
    }),

  loginCustomer: (payload: { email: string; password: string }) =>
    apiRequest<CustomerAccountPayload & { token: string }>('/api/auth/login', {
      method: 'POST',
      body: payload,
    }),

  getCustomerMe: () =>
    apiRequest<CustomerAccountPayload>('/api/auth/me', { auth: 'customer' }),

  updateCustomerProfile: (patch: Partial<CustomerProfile>) =>
    apiRequest<CustomerAccountPayload>('/api/account/profile', {
      method: 'PATCH',
      body: patch,
      auth: 'customer',
    }),

  updateCustomerPassword: async (payload: { currentPassword?: string; newPassword: string }) => {
    const res = await apiRequest<{ ok: boolean; hasPassword: boolean; token?: string }>(
      '/api/account/password',
      {
        method: 'POST',
        body: payload,
        auth: 'customer',
      }
    );
    if (res.token) setCustomerToken(res.token);
    return res;
  },

  addCustomerAddress: (addr: CustomerAddress) =>
    apiRequest<{ addresses: CustomerAddress[] }>('/api/account/addresses', {
      method: 'POST',
      body: addr,
      auth: 'customer',
    }),

  updateCustomerAddress: (id: string, patch: Partial<CustomerAddress>) =>
    apiRequest<{ addresses: CustomerAddress[] }>(`/api/account/addresses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'customer',
    }),

  deleteCustomerAddress: (id: string) =>
    apiRequest<{ addresses: CustomerAddress[] }>(`/api/account/addresses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'customer',
    }),

  setDefaultCustomerAddress: (id: string) =>
    apiRequest<{ addresses: CustomerAddress[] }>(
      `/api/account/addresses/${encodeURIComponent(id)}/default`,
      { method: 'POST', auth: 'customer' }
    ),

  submitReturnRequest: (reqBody: Partial<ReturnRequest>) =>
    apiRequest<{ ret: ReturnRequest; returns: ReturnRequest[]; notifications: CustomerNotification[] }>(
      '/api/account/returns',
      { method: 'POST', body: reqBody, auth: 'customer' }
    ),

  markCustomerNotificationRead: (id?: string) =>
    apiRequest<{ notifications: CustomerNotification[] }>('/api/account/notifications/read', {
      method: 'POST',
      body: { id: id ?? null },
      auth: 'customer',
    }),

  // Admin Auth
  getAdminAuthStatus: () =>
    apiRequest<{ passcodeConfigured: boolean; needsSetup: boolean; hasTeamMembers: boolean }>(
      '/api/admin/auth/status'
    ),

  claimAdminOwner: (payload: { name: string; email: string; password: string }) =>
    apiRequest<{ token: string; session: AdminSession }>('/api/admin/auth/claim', {
      method: 'POST',
      body: payload,
    }),

  loginAdmin: (payload: { email: string; password: string }) =>
    apiRequest<{ token: string; session: AdminSession }>('/api/admin/auth/login', {
      method: 'POST',
      body: payload,
    }),

  getAdminBootstrap: () =>
    apiRequest<AdminBootstrapResponse>('/api/admin/bootstrap', { auth: 'admin' }),

  // Admin Products
  createProduct: (product: Product) =>
    apiRequest<{ product: Product }>('/api/admin/products', {
      method: 'POST',
      body: product,
      auth: 'admin',
    }),

  updateProduct: (id: string, patch: Partial<Product>) =>
    apiRequest<{ product: Product | null }>(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteProduct: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  // Admin Orders & Returns
  updateOrder: (orderNumber: string, patch: Partial<OrderRecord>) =>
    apiRequest<{
      order: OrderRecord;
      dispatches: NotificationDispatch[];
      emailDelivery: EmailDeliveryResult | null;
    }>(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  reviewReturn: (id: string, status: ReturnStatus, adminNote?: string) =>
    apiRequest<{
      returnRequest: ReturnRequest;
      dispatches: NotificationDispatch[];
      emailDelivery: EmailDeliveryResult | null;
    }>(`/api/admin/returns/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status, adminNote },
      auth: 'admin',
    }),

  // Admin Collections & Categories
  createCollection: (col: CollectionItem) =>
    apiRequest<{ collection: CollectionItem }>('/api/admin/collections', {
      method: 'POST',
      body: col,
      auth: 'admin',
    }),

  updateCollection: (id: string, patch: Partial<CollectionItem>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/collections/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteCollection: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/collections/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  createCategory: (cat: CategoryRecord) =>
    apiRequest<{ category: CategoryRecord }>('/api/admin/categories', {
      method: 'POST',
      body: cat,
      auth: 'admin',
    }),

  updateCategory: (id: string, patch: Partial<CategoryRecord>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteCategory: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  // Admin Couriers
  createCourier: (courier: CourierPartner) =>
    apiRequest<{ courier: CourierPartner }>('/api/admin/couriers', {
      method: 'POST',
      body: courier,
      auth: 'admin',
    }),

  updateCourier: (id: string, patch: Partial<CourierPartner>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/couriers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteCourier: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/couriers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  // Admin Brands, Blog, Pages, TopBar, Footer
  createBrand: (brand: FeaturedBrandItem) =>
    apiRequest<{ brand: FeaturedBrandItem }>('/api/admin/brands', {
      method: 'POST',
      body: brand,
      auth: 'admin',
    }),

  updateBrand: (id: string, patch: Partial<FeaturedBrandItem>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/brands/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteBrand: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/brands/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  createBlogPost: (post: BlogPost) =>
    apiRequest<{ post: BlogPost }>('/api/admin/blog', {
      method: 'POST',
      body: post,
      auth: 'admin',
    }),

  updateBlogPost: (id: string, patch: Partial<BlogPost>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/blog/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteBlogPost: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/blog/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  addBlogCategory: (name: string) =>
    apiRequest<{ blogCategories: string[] }>('/api/admin/blog-categories', {
      method: 'POST',
      body: { name },
      auth: 'admin',
    }),

  deleteBlogCategory: (name: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/blog-categories/${encodeURIComponent(name)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  createStorePage: (page: StorePageRecord) =>
    apiRequest<{ page: StorePageRecord }>('/api/admin/pages', {
      method: 'POST',
      body: page,
      auth: 'admin',
    }),

  updateStorePage: (id: string, patch: Partial<StorePageRecord>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/pages/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteStorePage: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/pages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  saveTopUtilityBar: (next: TopUtilityBarConfig) =>
    apiRequest<{ topUtilityBar: TopUtilityBarConfig }>('/api/admin/top-bar', {
      method: 'PUT',
      body: next,
      auth: 'admin',
    }),

  saveFooterConfig: (next: FooterConfig) =>
    apiRequest<{ footerConfig: FooterConfig }>('/api/admin/footer', {
      method: 'PUT',
      body: next,
      auth: 'admin',
    }),

  // Discounts, Campaigns, Broadcasts
  createDiscount: (dc: DiscountCode) =>
    apiRequest<{ discount: DiscountCode }>('/api/admin/discounts', {
      method: 'POST',
      body: dc,
      auth: 'admin',
    }),

  toggleDiscount: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/discounts/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      auth: 'admin',
    }),

  deleteDiscount: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/discounts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  createCampaign: (cmp: MarketingCampaign) =>
    apiRequest<{ campaign: MarketingCampaign }>('/api/admin/campaigns', {
      method: 'POST',
      body: cmp,
      auth: 'admin',
    }),

  deleteCampaign: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/campaigns/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  createBroadcast: (bc: EmailBroadcast) =>
    apiRequest<{ broadcast: EmailBroadcast; broadcasts: EmailBroadcast[] }>(
      '/api/admin/broadcasts',
      { method: 'POST', body: bc, auth: 'admin' }
    ),

  // Team & Customers
  createTeamMember: (member: TeamMember & { password?: string }) =>
    apiRequest<{ member: TeamMember }>('/api/admin/team', {
      method: 'POST',
      body: member,
      auth: 'admin',
    }),

  updateTeamMember: (id: string, patch: Partial<TeamMember>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/team/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteTeamMember: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/team/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  createCustomer: (user: { name: string; email: string; tier: 'Standard' | 'VIP'; preferredDept: 'women' | 'men' }) =>
    apiRequest<{ customer: CustomerUser }>('/api/admin/customers', {
      method: 'POST',
      body: user,
      auth: 'admin',
    }),

  updateCustomer: (id: string, patch: Partial<CustomerUser>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/customers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  deleteCustomer: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/customers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  // Settings & Resend Emails & DB Migration
  saveSettings: (patch: Partial<StoreSettings>) =>
    apiRequest<{ settings: StoreSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: patch,
      auth: 'admin',
    }),

  updateEmailTemplate: (id: EmailTemplateId, patch: Partial<EmailTemplateRecord>) =>
    apiRequest<{ ok: boolean }>(`/api/admin/email-templates/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
      auth: 'admin',
    }),

  resetEmailTemplate: (id: EmailTemplateId) =>
    apiRequest<{ template: EmailTemplateRecord }>(
      `/api/admin/email-templates/${encodeURIComponent(id)}/reset`,
      { method: 'POST', auth: 'admin' }
    ),

  sendEmailViaResend: (payload: {
    to: string;
    templateId: EmailTemplateId;
    templateName?: string;
    orderNumber?: string;
    returnId?: string;
    customerName?: string;
    outcome?: 'Approved' | 'Rejected';
  }) =>
    apiRequest<{
      ok: boolean;
      provider: 'resend';
      messageId?: string;
      dispatches: NotificationDispatch[];
    }>('/api/admin/emails/send', {
      method: 'POST',
      body: payload,
      auth: 'admin',
    }),

  subscribeNewsletter: (payload: { email: string; source: 'footer' | 'exit_popup' }) =>
    apiRequest<{ ok: boolean; alreadySubscribed: boolean; subscriber: NewsletterSubscriber }>(
      '/api/newsletter/subscribe',
      { method: 'POST', body: payload }
    ),

  saveExitPopupConfig: (config: ExitPopupConfig) =>
    apiRequest<{ exitPopupConfig: ExitPopupConfig }>('/api/admin/exit-popup', {
      method: 'PUT',
      body: config,
      auth: 'admin',
    }),

  deleteNewsletterSubscriber: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/newsletter/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  migrateCatalog: () =>
    apiRequest<{
      ok: boolean;
      dbEngine: 'supabase' | 'local-store';
      productsCount: number;
      categoriesCount: number;
      collectionsCount: number;
    }>('/api/admin/migrate-catalog', { method: 'POST', auth: 'admin' }),
};
