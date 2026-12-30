import type {
  OrderStatus,
  PageWidthKey,
  PageWidthMode,
  PaymentStatus,
  ProductStatus,
  StoreCurrency,
  TeamRole,
} from './utils/layout';

export type {
  OrderStatus,
  PageWidthKey,
  PageWidthMode,
  PaymentStatus,
  ProductStatus,
  StoreCurrency,
  TeamRole,
};

export type RoutePath =
  | 'home'
  | 'women'
  | 'men'
  | 'new'
  | 'sale'
  | 'product'
  | 'bag'
  | 'checkout'
  | 'saved'
  | 'account'
  | 'track'
  | 'admin'
  | 'docs'
  | 'brands'
  | 'collections'
  | 'faq'
  | 'delivery'
  | 'privacy'
  | 'terms'
  | 'blog'
  | 'page';

export type Department = 'women' | 'men';

export type Category = string;

export type DepartmentScope = 'all' | Department;

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  department: DepartmentScope;
  description: string;
  status: 'Active' | 'Hidden';
}

export interface AnalyticsData {
  visitors: number;
  pageViews: number;
  productClicks: number;
  addToBagClicks: number;
  checkoutStarts: number;
  searchCount: number;
  imageSearchCount?: number;
  productClickMap: Record<string, number>;
}

export type FitRange = 'Regular' | 'Tall' | 'Petite' | 'Curve' | 'Plus';

export type SortOption = 'recommended' | 'newest' | 'price-asc' | 'price-desc';

export interface ImageCrop {
  src: string;
  objectPosition?: string;
  scale?: number;
  origin?: string;
  filter?: string;
}

export interface Colourway {
  id: string;
  name: string;
  image: ImageCrop;
}

export interface ReviewItem {
  id: string;
  author: string;
  rating: number;
  title: string;
  comment: string;
  fitFeedback: 'Runs small' | 'True to size' | 'Runs large';
  date: string;
  verified: boolean;
}

export interface Product {
  id: string;
  sku?: string;
  status?: ProductStatus;
  department: Department;
  brand: string;
  title: string;
  category: string;
  collectionName?: string;
  fit: FitRange;
  price: number;
  originalPrice?: number;
  stock: number;
  variantStock?: Record<string, number>;
  weightKg?: number;
  tags?: string[];
  color: string;
  colourways: Colourway[];
  tag?: 'New' | 'Sale' | 'Selling fast' | 'Exclusive';
  sizes: string[];
  isNew: boolean;
  featured: boolean;
  image: ImageCrop;
  gallery: ImageCrop[];
  alt: string;
  description: string;
  sizeAndFit: string[];
  productDetails: string[];
  composition: string;
  care: string;
  aboutMe: string;
  modelNote: string;
  rating: number;
  reviewCount: number;
  reviews: ReviewItem[];
  lookProductIds: string[];
  pairProductIds?: string[];
  shippingRestriction?: string;
  hasVideo?: boolean;
  videoUrl?: string;
  videoStartSec?: number;
  videoEndSec?: number;
  isPreOrder?: boolean;
  dropDateIso?: string;
  dropLabel?: string;
  earlyAccessOnly?: boolean;
}

export interface CartItem {
  key: string;
  productId: string;
  colourId: string;
  colourName: string;
  size: string;
  quantity: number;
}

export interface TrackingEvent {
  label: string;
  timestamp: string;
  location: string;
}

export interface OrderRecord {
  orderNumber: string;
  customerName: string;
  email: string;
  phone?: string;
  address: string;
  city: string;
  postalCode: string;
  deliveryMethod: string;
  paymentLabel: string;
  paymentStatus?: PaymentStatus;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  items: Array<{
    productId: string;
    title: string;
    brand: string;
    colourName: string;
    size: string;
    quantity: number;
    unitPrice: number;
    image: ImageCrop;
  }>;
  placedAt: string;
  createdAtIso?: string;
  status: OrderStatus;
  currency?: StoreCurrency;
  expectedMinorAmount?: number;
  paymentMethod?: 'card' | 'paypal' | 'bank' | 'paystack';
  paymentSessionId?: string;
  expiresAtIso?: string;
  stockReleased?: boolean;
  trackingNumber?: string;
  courier?: string;
  courierId?: string;
  courierTrackingUrl?: string;
  estimatedDelivery?: string;
  packageWeightKg?: number;
  dispatchNote?: string;
  notes?: string;
  internalNotes?: string;
  trackingEvents?: TrackingEvent[];
}

export interface CourierPartner {
  id: string;
  name: string;
  code: string;
  serviceLevel: string;
  etaText: string;
  rate: number;
  trackingUrlTemplate: string;
  regions: string;
  supportsExpress: boolean;
  active: boolean;
  isDefaultStandard?: boolean;
  isDefaultExpress?: boolean;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  status: 'Active' | 'Suspended';
  joinedAt: string;
  lastActive?: string;
  permissionsNote?: string;
}

export interface CustomerUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  address?: string;
  notes?: string;
  tier: 'Standard' | 'VIP';
  status: 'Active' | 'Suspended';
  ordersCount: number;
  totalSpend: number;
  joinedAt: string;
  preferredDept: Department;
  emailVerified?: boolean;
  crmTags?: string[];
}

export type CrmSegmentId = 'vip' | 'repeat' | 'first_time' | 'at_risk' | 'leads';

export interface CrmFollowUpTask {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  note: string;
  dueDate: string; // YYYY-MM-DD
  assignedTo: string;
  done: boolean;
  createdAtIso: string;
  completedAtIso?: string;
}

export interface CrmCustomerSummary {
  id: string;
  name: string;
  email: string;
  phone?: string;
  tier: 'Standard' | 'VIP';
  status: 'Active' | 'Suspended';
  ordersCount: number;
  totalSpend: number;
  avgOrderValue: number;
  joinedAt: string;
  lastOrderAtIso?: string;
  daysSinceLastOrder?: number;
  preferredDept: Department;
  emailVerified?: boolean;
  crmTags: string[];
  notes: string;
  segments: CrmSegmentId[];
  openTasksCount: number;
}

export interface CrmHighIntentLead {
  id: string;
  email: string;
  sources: Array<'newsletter' | 'abandoned_cart' | 'restock_alert'>;
  lastActivityAt: string;
}

export interface CrmTimelineEvent {
  id: string;
  kind: 'order' | 'return' | 'support' | 'cart' | 'restock' | 'newsletter' | 'task';
  title: string;
  detail: string;
  dateLabel: string;
  status?: string;
  sortTs: number;
}

export interface CollectionItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  status: 'Active' | 'Hidden';
  department: 'all' | Department;
  coverImage?: string;
  coverTitle?: string;
  bannerImage?: string;
  featured?: boolean;
  displayOrder?: number;
  productIds?: string[];
}

export interface DiscountCode {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  usageLimit: number;
  usedCount: number;
  startDate?: string;
  expiresAt: string;
  appliesTo?: string;
  active: boolean;
  isPublic?: boolean;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  description?: string;
  channel: 'Instagram' | 'TikTok' | 'Email' | 'Google Ads' | 'Facebook';
  status: 'Live' | 'Scheduled' | 'Ended';
  startDate?: string;
  endDate?: string;
  bannerText?: string;
  utmSource: string;
  utmCampaign: string;
  clicks: number;
  orders: number;
  revenue: number;
}

export interface EmailBroadcast {
  id: string;
  subject: string;
  body?: string;
  audience: 'All Subscribers' | 'VIP Customers' | 'Abandoned Carts';
  sentAt: string;
  recipients: number;
  sentCount?: number;
  failedCount?: number;
  deliveryProvider?: 'resend' | 'unconfigured';
  openRate: string;
}

export interface RestockAlertRecord {
  id: string;
  productId: string;
  productTitle: string;
  size?: string;
  email: string;
  createdAtIso: string;
  notified: boolean;
  notifiedAtIso?: string;
}

export interface DropWaitlistRecord {
  id: string;
  productId: string;
  productTitle: string;
  email: string;
  createdAtIso: string;
  notified: boolean;
  notifiedAtIso?: string;
}

export interface LookbookItem {
  id: string;
  title: string;
  subtitle: string;
  description?: string;
  coverImage: string;
  department: DepartmentScope;
  productIds: string[];
  bundleDiscountPercent: number;
  featured?: boolean;
  status: 'Active' | 'Hidden';
}

export type SupportInquiryStatus =
  | 'Open'
  | 'In Progress'
  | 'Waiting on Customer'
  | 'Resolved'
  | 'Replied'
  | 'Closed';

export interface SupportAssigneeOption {
  id: string;
  name: string;
  role: TeamRole;
}

export interface SupportInquiryReply {
  id: string;
  sender: 'customer' | 'admin';
  authorName: string;
  message: string;
  sentAt: string;
  sentAtIso?: string;
  isInternal?: boolean;
}

export interface SupportInquiry {
  id: string;
  orderNumber?: string;
  customerName: string;
  email: string;
  subject: string;
  message: string;
  status: SupportInquiryStatus;
  createdAt: string;
  createdAtIso: string;
  updatedAt?: string;
  updatedAtIso?: string;
  assignedToId?: string;
  assignedToName?: string;
  assignedToRole?: TeamRole;
  unreadForCustomer?: boolean;
  unreadForAdmin?: boolean;
  resolvedAt?: string;
  resolvedBy?: string;
  satisfaction?: 'helpful' | 'needs_help' | null;
  accessToken?: string;
  replies: SupportInquiryReply[];
}

export interface ImageSearchAttributes {
  department: 'women' | 'men' | 'unisex';
  category: string;
  productType: string;
  primaryColors: string[];
  style: string;
  keywords: string[];
  summary: string;
}

export interface AbandonedCartRecord {
  id: string;
  customerName: string;
  email: string;
  itemsSummary: string;
  value: number;
  leftAt: string;
  leftAtIso?: string;
  reminded: boolean;
  remindedAtIso?: string;
}

export interface ActivityEntry {
  id: string;
  actor: string;
  action: string;
  category: 'order' | 'product' | 'team' | 'marketing' | 'settings' | 'collection' | 'category' | 'cms' | 'lookbook' | 'support';
  timestamp: string;
}

export interface StoreSettings {
  storeName: string;
  storeEmail: string;
  storePhone?: string;
  storeAddress?: string;
  storeActive: boolean;
  currency: StoreCurrency;
  exchangeRates?: {
    GBP: number;
    NGN: number;
  };
  unpaidOrderHoldMinutes?: number;
  bankTransferInstructions?: string;
  abandonedCartAutoEmailEnabled?: boolean;
  abandonedCartDelayHours?: number;
  taxRatePercent: number;
  taxIncludedInPrices?: boolean;
  promoBannerText: string;
  promoCode: string;
  promoDiscountPercent: number;
  freeDeliveryThreshold: number;
  standardShippingFee: number;
  expressShippingFee?: number;
  shippingZones?: string;
  paymentProvider?: string;
  allowCardPayments?: boolean;
  allowPaystack?: boolean;
  allowPayPal?: boolean;
  allowBankTransfer?: boolean;
  requireAccountCheckout?: boolean;
  requirePhoneCheckout?: boolean;
  twoFactorEnabled?: boolean;
  sessionTimeoutHours?: number;
  storefrontAnnouncementEnabled: boolean;
  socialInstagram: string;
  socialTiktok: string;
  socialFacebook: string;
  metaPixelId: string;
  googleAnalyticsId: string;
  googleAdsId: string;
  notifyOnNewOrder: boolean;
  notifyOnLowStock: boolean;
  notifyCustomerOnShip?: boolean;
  featuredColumns?: 3 | 4;
  featuredProductCount?: number;
  recommendedColumns?: 3 | 4;
  recommendedProductCount?: number;
  minProductPhotos?: number;
  videoAutoplay?: boolean;
  videoMaxDurationSec?: number;
  enableFitPairing?: boolean;
  fitPairingCount?: number;
  enableQuickView?: boolean;
  enableImageSearch?: boolean;
  autoDetectCurrency?: boolean;
  enableSupportWidget?: boolean;
  supportWidgetLabel?: string;
  enablePwaBanner?: boolean;
  pwaPromptHeadline?: string;
  pwaPromptSubtext?: string;
  lookbookDefaultDiscountPercent?: number;
  showFreeShippingBar?: boolean;
  showLowStockBadges?: boolean;
  lowStockThreshold?: number;
  enableFlyAnimations?: boolean;
  enableStickyMobileAddToBag?: boolean;
  autoRemoveSavedOnPurchase?: boolean;
  enableEmailOtp?: boolean;
  whatsappEnabled?: boolean;
  whatsappNumber?: string;
  whatsappDefaultGreeting?: string;
  enableShareWishlist?: boolean;
  hideHeaderInAdmin?: boolean;
  hideFooterInAdmin?: boolean;
  hideHeaderInAccount?: boolean;
  hideFooterInAccount?: boolean;
  stickyMobileAccountHeader?: boolean;
  pageWidths: Record<PageWidthKey, PageWidthMode>;
}

export interface AdminSession {
  email: string;
  name: string;
  role: TeamRole;
}

export interface CustomerProfile {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  avatarUrl?: string;
  preferredDept: Department;
  preferredSize: string;
  marketingOptIn: boolean;
  hasPassword?: boolean;
}

export interface CustomerAddress {
  id: string;
  fullName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode?: string;
  instructions?: string;
  isDefault: boolean;
}

export type ReturnStatus = 'Pending' | 'Approved' | 'Declined' | 'Completed';

export interface ReturnRequest {
  id: string;
  orderNumber: string;
  productId: string;
  productTitle: string;
  productImage: ImageCrop;
  customerName: string;
  email: string;
  type: 'Return' | 'Exchange';
  reason: string;
  notes?: string;
  photoUrl?: string;
  status: ReturnStatus;
  requestedAt: string;
  adminNote?: string;
}

export interface CustomerNotification {
  id: string;
  title: string;
  message: string;
  type: 'order' | 'payment' | 'shipping' | 'delivery' | 'return' | 'collection';
  timestamp: string;
  read: boolean;
}

export interface NotificationDispatch {
  id: string;
  event:
    | 'order_confirmed'
    | 'status_update'
    | 'shipped'
    | 'delivered'
    | 'return_update'
    | 'test_email'
    | 'crm_email';
  channel: 'email' | 'whatsapp';
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  orderNumber?: string;
  subject: string;
  body: string;
  actionUrl: string;
  createdAt: string;
}

export type CmsLinkType = 'route' | 'page' | 'blog' | 'url';

export interface TopBarUtilityLink {
  id: string;
  label: string;
  linkType: CmsLinkType;
  target: string;
  active: boolean;
}

export interface TopUtilityBarConfig {
  enabled: boolean;
  leftNotice: string;
  highlightEnabled: boolean;
  highlightLabel: string;
  highlightBg: string;
  highlightAction: 'app-modal' | 'route' | 'page' | 'blog' | 'url';
  highlightTarget: string;
  links: TopBarUtilityLink[];
  showCurrencySelector: boolean;
}

export interface FeaturedBrandItem {
  id: string;
  name: string;
  image?: string;
  department: DepartmentScope;
  category?: string;
  featuredTile: boolean;
  showInStrip: boolean;
  overlayStyle?: 'image-only' | 'ovaii-badge' | 'title-bottom';
  active: boolean;
}

export interface FooterLinkItem {
  id: string;
  label: string;
  linkType: CmsLinkType;
  target: string;
  highlight?: boolean;
}

export interface FooterColumn {
  id: string;
  heading: string;
  links: FooterLinkItem[];
}

export interface FooterNewsletterConfig {
  enabled: boolean;
  eyebrow: string;
  heading: string;
  subtext: string;
  placeholder: string;
  buttonLabel: string;
  successMessage: string;
  privacyNote: string;
}

export interface FooterConfig {
  columns: FooterColumn[];
  brandBlurb: string;
  copyrightText: string;
  bottomLinks: FooterLinkItem[];
  newsletter?: FooterNewsletterConfig;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  source: 'footer' | 'exit_popup';
  subscribedAt: string;
  status: 'Active' | 'Unsubscribed';
}

export interface ExitPopupConfig {
  enabled: boolean;
  mode: 'newsletter' | 'sale' | 'bonus' | 'announcement';
  eyebrow: string;
  headline: string;
  bodyText: string;
  promoCode: string;
  showEmailInput: boolean;
  emailPlaceholder: string;
  ctaLabel: string;
  ctaLinkType: CmsLinkType;
  ctaTarget: string;
  dismissLabel: string;
  imageUrl?: string;
  delaySeconds: number;
  frequencyHours: number;
  enableMobileTrigger: boolean;
  hideForSubscribed: boolean;
  accentColor: string;
}

export interface StorePageRecord {
  id: string;
  slug: string;
  eyebrow: string;
  title: string;
  metaDescription: string;
  bodyParagraphs: string[];
  faqs?: Array<{ q: string; a: string }>;
  status: 'Published' | 'Hidden';
  updatedAt: string;
  isSystem?: boolean;
}

export type BlogCategory = string;

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  category: BlogCategory;
  author: string;
  readTimeMinutes: number;
  tags: string[];
  focusKeyword: string;
  metaTitle: string;
  metaDescription: string;
  linkedProductIds: string[];
  featuredCollectionName?: string;
  featured: boolean;
  status: 'Published' | 'Draft' | 'Scheduled';
  scheduledAt?: string;
  publishedAt: string;
  updatedAt: string;
}

export type EmailTemplateId =
  | 'welcome'
  | 'email_verification'
  | 'password_reset'
  | 'order_confirmation'
  | 'payment_confirmation'
  | 'payment_failed'
  | 'order_processing'
  | 'order_shipped'
  | 'order_delivered'
  | 'order_cancelled'
  | 'refund_confirmation'
  | 'return_received'
  | 'return_decision'
  | 'abandoned_cart'
  | 'new_collection';

export type EmailTemplateCategory =
  | 'Account & Auth'
  | 'Orders & Payments'
  | 'Shipping & Returns'
  | 'Lifecycle & Marketing';

export interface EmailTemplateReturnRejectedVariant {
  subject: string;
  eyebrow: string;
  headline: string;
  bodyText: string;
  highlightBoxTitle: string;
  highlightBoxBody: string;
  ctaLabel: string;
  accentColor: string;
}

export interface EmailTemplateRecord {
  id: EmailTemplateId;
  name: string;
  category: EmailTemplateCategory;
  triggerLabel: string;
  description: string;
  enabled: boolean;
  headerTheme: 'obsidian' | 'minimal' | 'emerald';
  accentColor: string;
  subject: string;
  preheader: string;
  eyebrow: string;
  headline: string;
  greeting: string;
  bodyText: string;
  highlightBoxTitle?: string;
  highlightBoxBody?: string;
  ctaLabel: string;
  ctaUrl: string;
  secondaryCtaLabel?: string;
  secondaryCtaUrl?: string;
  footerNote: string;
  heroImageUrl?: string;
  showHeroBanner: boolean;
  showOrderSummary: boolean;
  showTrackingTimeline: boolean;
  showVerificationCode: boolean;
  showRecommendations: boolean;
  returnRejectedVariant?: EmailTemplateReturnRejectedVariant;
  updatedAt: string;
}


