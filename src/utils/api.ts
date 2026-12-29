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
  DropWaitlistRecord,
  EmailBroadcast,
  EmailTemplateId,
  EmailTemplateRecord,
  ExitPopupConfig,
  FeaturedBrandItem,
  FooterConfig,
  ImageSearchAttributes,
  LookbookItem,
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
  SupportAssigneeOption,
  SupportInquiry,
  SupportInquiryStatus,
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
  geminiConfigured?: boolean;
  stripeConfigured?: boolean;
  stripeMode?: 'test' | 'live' | 'unconfigured';
  paystackConfigured?: boolean;
  paystackMode?: 'test' | 'live' | 'unconfigured';
  products: Product[];
  collections: CollectionItem[];
  lookbooks?: LookbookItem[];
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
  geminiConfigured?: boolean;
  stripeConfigured?: boolean;
  stripeMode?: 'test' | 'live' | 'unconfigured';
  paystackConfigured?: boolean;
  paystackMode?: 'test' | 'live' | 'unconfigured';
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
  supportInquiries?: SupportInquiry[];
  supportAssignees?: SupportAssigneeOption[];
  dropWaitlist?: DropWaitlistRecord[];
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
  supportInquiries?: SupportInquiry[];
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

const SUPPORT_TOKENS_KEY = 'ovaii_support_tokens_v1';

export function getSupportGuestTokens(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SUPPORT_TOKENS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
        clean[k] = v.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveSupportGuestToken(inquiryId: string, token: string): void {
  if (!inquiryId || !token) return;
  try {
    const curr = getSupportGuestTokens();
    curr[inquiryId] = token;
    // Keep up to most recent 25 conversations in browser storage
    const entries = Object.entries(curr).slice(-25);
    localStorage.setItem(SUPPORT_TOKENS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {}
}

async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: 'admin' | 'customer' | 'none';
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const { method = 'GET', body, auth = 'none', headers: customHeaders } = options;
  const headers: Record<string, string> = { ...(customHeaders ?? {}) };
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
    paymentMethod: 'card' | 'paypal' | 'bank' | 'paystack';
    promoCode?: string;
    lookbookIds?: string[];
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

  initializePaystackPayment: (payload: { orderNumber: string; email: string }) =>
    apiRequest<{
      authorizationUrl: string;
      reference: string;
      accessCode: string;
      mode: 'test' | 'live';
    }>('/api/payments/paystack/initialize', { method: 'POST', body: payload }),

  confirmPaystackPayment: (payload: { reference: string; orderNumber: string }) =>
    apiRequest<{
      verified: boolean;
      order: OrderRecord;
      mode: 'test' | 'live';
      emailDelivery?: EmailDeliveryResult;
    }>('/api/payments/paystack/confirm', { method: 'POST', body: payload }),

  subscribeRestockAlert: (payload: { productId: string; email: string; size?: string }) =>
    apiRequest<{ ok: boolean; alreadySubscribed: boolean }>('/api/restock-alerts', {
      method: 'POST',
      body: payload,
    }),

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

  updateCustomerOrderAddress: (
    orderNumber: string,
    patch: { address: string; city: string; postalCode: string; notes?: string }
  ) =>
    apiRequest<{ order: OrderRecord }>(
      `/api/account/orders/${encodeURIComponent(orderNumber)}/address`,
      { method: 'PATCH', body: patch, auth: 'customer' }
    ),

  cancelCustomerOrder: (orderNumber: string, reason?: string) =>
    apiRequest<{ order: OrderRecord; notifications: CustomerNotification[] }>(
      `/api/account/orders/${encodeURIComponent(orderNumber)}/cancel`,
      { method: 'POST', body: { reason }, auth: 'customer' }
    ),

  markCustomerNotificationRead: (id?: string) =>
    apiRequest<{ notifications: CustomerNotification[] }>('/api/account/notifications/read', {
      method: 'POST',
      body: { id: id ?? null },
      auth: 'customer',
    }),

  saveCustomerSavedIds: (savedIds: string[]) =>
    apiRequest<{ savedIds: string[] }>('/api/account/saved', {
      method: 'PUT',
      body: { savedIds },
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

  getAdminDocs: () =>
    apiRequest<{ title: string; updatedAt: string; markdown: string }>('/api/admin/docs', {
      auth: 'admin',
    }),

  updateAdminDocs: (markdown: string) =>
    apiRequest<{ ok: boolean; updatedAt: string; markdown: string }>('/api/admin/docs', {
      method: 'PUT',
      body: { markdown },
      auth: 'admin',
    }),

  getAdminRestockAlerts: () =>
    apiRequest<{ alerts: Array<{ id: string; productId: string; productTitle: string; size?: string; email: string; createdAtIso: string; notified: boolean; notifiedAtIso?: string }> }>(
      '/api/admin/restock-alerts',
      { auth: 'admin' }
    ),

  updateAdminRestockAlert: (id: string, notified: boolean) =>
    apiRequest<{ alert: { id: string; productId: string; productTitle: string; size?: string; email: string; createdAtIso: string; notified: boolean; notifiedAtIso?: string } }>(
      `/api/admin/restock-alerts/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: { notified }, auth: 'admin' }
    ),

  deleteAdminRestockAlert: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/restock-alerts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  getAdminReviews: () =>
    apiRequest<{
      reviews: Array<{
        id: string;
        productId: string;
        productTitle: string;
        author: string;
        rating: number;
        title: string;
        comment: string;
        fitFeedback: string;
        date: string;
        verified: boolean;
      }>;
    }>('/api/admin/reviews', { auth: 'admin' }),

  deleteAdminReview: (productId: string, reviewId: string) =>
    apiRequest<{ ok: boolean; reviews: ReviewItem[] }>(
      `/api/admin/reviews/${encodeURIComponent(productId)}/${encodeURIComponent(reviewId)}`,
      { method: 'DELETE', auth: 'admin' }
    ),

  // Admin CRM
  getAdminCrmOverview: () =>
    apiRequest<{
      customers: Array<import('../types').CrmCustomerSummary>;
      leads: Array<import('../types').CrmHighIntentLead>;
      tasks: Array<import('../types').CrmFollowUpTask>;
      teamNames: string[];
    }>('/api/admin/crm/overview', { auth: 'admin' }),

  getAdminCrmTimeline: (customerId: string) =>
    apiRequest<{
      customer: import('../types').CrmCustomerSummary;
      events: Array<import('../types').CrmTimelineEvent>;
      tasks: Array<import('../types').CrmFollowUpTask>;
    }>(`/api/admin/crm/customers/${encodeURIComponent(customerId)}/timeline`, { auth: 'admin' }),

  updateAdminCrmCustomer: (
    customerId: string,
    patch: { crmTags?: string[]; notes?: string; tier?: 'Standard' | 'VIP' }
  ) =>
    apiRequest<{ customer: CustomerUser }>(
      `/api/admin/crm/customers/${encodeURIComponent(customerId)}`,
      { method: 'PATCH', body: patch, auth: 'admin' }
    ),

  createAdminCrmTask: (payload: {
    customerId: string;
    note: string;
    dueDate: string;
    assignedTo: string;
  }) =>
    apiRequest<{ task: import('../types').CrmFollowUpTask }>('/api/admin/crm/tasks', {
      method: 'POST',
      body: payload,
      auth: 'admin',
    }),

  updateAdminCrmTask: (
    taskId: string,
    patch: Partial<Pick<import('../types').CrmFollowUpTask, 'done' | 'note' | 'dueDate' | 'assignedTo'>>
  ) =>
    apiRequest<{ task: import('../types').CrmFollowUpTask }>(
      `/api/admin/crm/tasks/${encodeURIComponent(taskId)}`,
      { method: 'PATCH', body: patch, auth: 'admin' }
    ),

  deleteAdminCrmTask: (taskId: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/crm/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  sendAdminCrmEmail: (
    customerId: string,
    payload: { subject: string; message: string; promoCode?: string }
  ) =>
    apiRequest<{ sent: boolean; provider: string; error?: string }>(
      `/api/admin/crm/customers/${encodeURIComponent(customerId)}/email`,
      { method: 'POST', body: payload, auth: 'admin' }
    ),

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

  mergeCustomers: (primaryId: string, secondaryId: string) =>
    apiRequest<{ customer: CustomerUser; removedId: string }>('/api/admin/customers/merge', {
      method: 'POST',
      body: { primaryId, secondaryId },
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

  addNewsletterSubscriber: (payload: { email: string; source?: 'footer' | 'exit_popup' }) =>
    apiRequest<{ subscriber: NewsletterSubscriber }>('/api/admin/newsletter', {
      method: 'POST',
      body: payload,
      auth: 'admin',
    }),

  updateNewsletterSubscriberStatus: (id: string, status: 'Active' | 'Unsubscribed') =>
    apiRequest<{ subscriber: NewsletterSubscriber }>(
      `/api/admin/newsletter/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: { status },
        auth: 'admin',
      }
    ),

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

  captureAbandonedCart: (payload: {
    email: string;
    customerName?: string;
    itemsSummary: string;
    value: number;
  }) =>
    apiRequest<{ ok: boolean }>('/api/abandoned-carts/capture', {
      method: 'POST',
      body: payload,
    }),

  remindAbandonedCart: (id: string) =>
    apiRequest<{
      ok: boolean;
      cart: AbandonedCartRecord;
      emailDelivery: EmailDeliveryResult;
    }>('/api/admin/abandoned-carts/remind', {
      method: 'POST',
      body: { id },
      auth: 'admin',
    }),

  uploadAdminMedia: (payload: {
    dataUrl: string;
    filename?: string;
    folder?: string;
  }) =>
    apiRequest<{ url: string; storage: 'supabase' | 'local'; mimeType: string; sizeBytes: number }>(
      '/api/admin/media/upload',
      {
        method: 'POST',
        body: payload,
        auth: 'admin',
      }
    ),

  // Visual Image Search
  searchByImage: (payload: { dataUrl: string; mimeType?: string }) =>
    apiRequest<{
      attributes: ImageSearchAttributes;
      results: Array<{ product: Product; score: number; matchReasons: string[] }>;
      imageSearchCount: number;
    }>('/api/search/image', {
      method: 'POST',
      body: payload,
    }),

  // Admin CSV Product Import
  importProductsCsv: (products: Array<Partial<Product>>) =>
    apiRequest<{
      ok: boolean;
      created: number;
      updated: number;
      skipped: number;
      errors: string[];
      products: Product[];
    }>('/api/admin/products/import', {
      method: 'POST',
      body: { products },
      auth: 'admin',
    }),

  // Shoppable Lookbooks
  createLookbook: (lookbook: LookbookItem) =>
    apiRequest<{ lookbook: LookbookItem; lookbooks: LookbookItem[] }>('/api/admin/lookbooks', {
      method: 'POST',
      body: lookbook,
      auth: 'admin',
    }),

  updateLookbook: (id: string, patch: Partial<LookbookItem>) =>
    apiRequest<{ lookbook: LookbookItem; lookbooks: LookbookItem[] }>(
      `/api/admin/lookbooks/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: patch,
        auth: 'admin',
      }
    ),

  deleteLookbook: (id: string) =>
    apiRequest<{ ok: boolean; lookbooks: LookbookItem[] }>(
      `/api/admin/lookbooks/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        auth: 'admin',
      }
    ),

  // Pre-Order & Drop Waitlist
  subscribeDropWaitlist: (payload: { productId: string; email: string }) =>
    apiRequest<{ ok: boolean; alreadySubscribed: boolean }>('/api/drops/waitlist', {
      method: 'POST',
      body: payload,
    }),

  getAdminDropWaitlist: () =>
    apiRequest<{ dropWaitlist: DropWaitlistRecord[] }>('/api/admin/drops/waitlist', {
      auth: 'admin',
    }),

  notifyDropWaitlist: (productId: string) =>
    apiRequest<{
      ok: boolean;
      sentCount: number;
      failedCount: number;
      dropWaitlist: DropWaitlistRecord[];
    }>('/api/admin/drops/notify', {
      method: 'POST',
      body: { productId },
      auth: 'admin',
    }),

  // Customer Support Inquiries (Two-way Live Thread + Assignment + Resolution Email)
  submitSupportInquiry: async (payload: {
    customerName: string;
    email: string;
    subject: string;
    message: string;
    orderNumber?: string;
  }) => {
    const res = await apiRequest<{
      ok: boolean;
      inquiryId: string;
      accessToken?: string;
      inquiry?: SupportInquiry;
    }>('/api/support/inquiries', {
      method: 'POST',
      body: payload,
    });
    if (res.inquiryId && res.accessToken) {
      saveSupportGuestToken(res.inquiryId, res.accessToken);
    }
    return res;
  },

  getCustomerSupportInquiries: (guestTokens?: Record<string, string>) => {
    const tokens = guestTokens ?? getSupportGuestTokens();
    const hasTokens = Object.keys(tokens).length > 0;
    return apiRequest<{ supportInquiries: SupportInquiry[] }>('/api/support/inquiries', {
      auth: customerTokenMemory ? 'customer' : 'none',
      headers: hasTokens ? { 'x-support-tokens': JSON.stringify(tokens) } : undefined,
    });
  },

  getCustomerSupportInquiry: (
    id: string,
    opts?: { markRead?: boolean; guestToken?: string }
  ) => {
    const qs = opts?.markRead ? '?markRead=1' : '';
    const tokens = getSupportGuestTokens();
    const headers: Record<string, string> = {};
    if (opts?.guestToken) headers['x-support-token'] = opts.guestToken;
    else if (tokens[id]) headers['x-support-token'] = tokens[id];
    else if (Object.keys(tokens).length > 0) headers['x-support-tokens'] = JSON.stringify(tokens);
    return apiRequest<{ inquiry: SupportInquiry }>(
      `/api/support/inquiries/${encodeURIComponent(id)}${qs}`,
      {
        auth: customerTokenMemory ? 'customer' : 'none',
        headers,
      }
    );
  },

  replyCustomerSupportInquiry: (
    id: string,
    message: string,
    opts?: { reopen?: boolean; guestToken?: string }
  ) => {
    const tokens = getSupportGuestTokens();
    const headers: Record<string, string> = {};
    if (opts?.guestToken) headers['x-support-token'] = opts.guestToken;
    else if (tokens[id]) headers['x-support-token'] = tokens[id];
    else if (Object.keys(tokens).length > 0) headers['x-support-tokens'] = JSON.stringify(tokens);
    return apiRequest<{ inquiry: SupportInquiry }>(
      `/api/support/inquiries/${encodeURIComponent(id)}/reply`,
      {
        method: 'POST',
        body: { message, reopen: Boolean(opts?.reopen) },
        auth: customerTokenMemory ? 'customer' : 'none',
        headers,
      }
    );
  },

  reopenCustomerSupportInquiry: (id: string, guestToken?: string) => {
    const tokens = getSupportGuestTokens();
    const headers: Record<string, string> = {};
    if (guestToken) headers['x-support-token'] = guestToken;
    else if (tokens[id]) headers['x-support-token'] = tokens[id];
    else if (Object.keys(tokens).length > 0) headers['x-support-tokens'] = JSON.stringify(tokens);
    return apiRequest<{ inquiry: SupportInquiry }>(
      `/api/support/inquiries/${encodeURIComponent(id)}/reopen`,
      {
        method: 'POST',
        auth: customerTokenMemory ? 'customer' : 'none',
        headers,
      }
    );
  },

  feedbackCustomerSupportInquiry: (
    id: string,
    rating: 'helpful' | 'needs_help',
    guestToken?: string
  ) => {
    const tokens = getSupportGuestTokens();
    const headers: Record<string, string> = {};
    if (guestToken) headers['x-support-token'] = guestToken;
    else if (tokens[id]) headers['x-support-token'] = tokens[id];
    else if (Object.keys(tokens).length > 0) headers['x-support-tokens'] = JSON.stringify(tokens);
    return apiRequest<{ inquiry: SupportInquiry }>(
      `/api/support/inquiries/${encodeURIComponent(id)}/feedback`,
      {
        method: 'POST',
        body: { rating },
        auth: customerTokenMemory ? 'customer' : 'none',
        headers,
      }
    );
  },

  getAdminSupportInquiries: () =>
    apiRequest<{ supportInquiries: SupportInquiry[]; assignees: SupportAssigneeOption[] }>(
      '/api/admin/support',
      { auth: 'admin' }
    ),

  updateAdminSupportInquiry: (
    id: string,
    patch: { status?: SupportInquiryStatus; assignedToId?: string | null; markRead?: boolean }
  ) =>
    apiRequest<{ inquiry: SupportInquiry; emailDelivery?: EmailDeliveryResult }>(
      `/api/admin/support/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: patch,
        auth: 'admin',
      }
    ),

  updateSupportInquiryStatus: (id: string, status: SupportInquiry['status']) =>
    apiRequest<{ inquiry: SupportInquiry; emailDelivery?: EmailDeliveryResult }>(
      `/api/admin/support/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: { status },
        auth: 'admin',
      }
    ),

  replySupportInquiry: (
    id: string,
    message: string,
    opts?: { isInternal?: boolean; nextStatus?: SupportInquiryStatus }
  ) =>
    apiRequest<{
      inquiry: SupportInquiry;
      emailDelivery: EmailDeliveryResult;
    }>(`/api/admin/support/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      body: {
        message,
        ...(opts?.isInternal ? { isInternal: true } : {}),
        ...(opts?.nextStatus ? { nextStatus: opts.nextStatus } : {}),
      },
      auth: 'admin',
    }),

  deleteSupportInquiry: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/support/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: 'admin',
    }),

  sendLowStockAlert: () =>
    apiRequest<{
      ok: boolean;
      count: number;
      threshold: number;
      emailDelivery: EmailDeliveryResult;
    }>('/api/admin/inventory/low-stock-alert', {
      method: 'POST',
      auth: 'admin',
    }),
};
