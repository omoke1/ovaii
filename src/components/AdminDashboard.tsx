import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageCircle,
  Monitor,
  MousePointerClick,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tablet,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api, type ExtendedAnalyticsData } from '../utils/api';
import {
  buildDefaultVariantMatrix,
  getVariantSummary,
  makeVariantKey,
} from '../utils/inventory';
import {
  type AdminSection,
  containerWidthClass,
  formatCompactMoney,
  formatMoney,
  getOrderStatusBadgeClass,
  normalizeOrderStatus,
  normalizeTeamRole,
  ORDER_STATUSES,
  type OrderStatus,
  type ProductStatus,
  ROLE_ACCESS_MAP,
} from '../utils/layout';
import {
  buildMailtoUrl,
  buildWhatsAppUrl,
  downloadOrderInvoiceFile,
  formatOrderInvoiceText,
} from '../utils/notifications';
import type {
  AbandonedCartRecord,
  ActivityEntry,
  AdminSession,
  BlogPost,
  Category,
  CategoryRecord,
  CollectionItem,
  CourierPartner,
  CrmCustomerSummary,
  CrmFollowUpTask,
  CrmHighIntentLead,
  CustomerUser,
  Department,
  DepartmentScope,
  DiscountCode,
  DropWaitlistRecord,
  EmailBroadcast,
  EmailTemplateId,
  EmailTemplateRecord,
  ExitPopupConfig,
  FeaturedBrandItem,
  FooterConfig,
  LookbookItem,
  MarketingCampaign,
  NewsletterSubscriber,
  NotificationDispatch,
  OrderRecord,
  Product,
  ReturnRequest,
  ReturnStatus,
  RoutePath,
  StorePageRecord,
  StoreSettings,
  SupportAssigneeOption,
  SupportInquiry,
  TeamMember,
  TopUtilityBarConfig,
} from '../types';
import {
  buildCarrierTrackingUrl,
  DEFAULT_BLOG_CATEGORIES,
  DEFAULT_EXIT_POPUP_CONFIG,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_TOP_UTILITY_BAR,
  INITIAL_BLOG_POSTS,
  INITIAL_COURIERS,
  INITIAL_FEATURED_BRANDS,
  INITIAL_STORE_PAGES,
} from '../data/cmsSeeds';
import { INITIAL_EMAIL_TEMPLATES } from '../data/emailTemplatesSeed';
import { ResizableSidebar } from './ResizableSidebar';
import { SmartImage } from './SmartImage';
import { AdminBlogCms } from './admin/AdminBlogCms';
import { AdminBrandsCms } from './admin/AdminBrandsCms';
import { AdminCouriersPanel } from './admin/AdminCouriersPanel';
import { AdminCsvImportModal } from './admin/AdminCsvImportModal';
import { AdminEmailTemplatesEditor } from './admin/AdminEmailTemplatesEditor';
import { AdminExitPopupNewsletter } from './admin/AdminExitPopupNewsletter';
import {
  AdminRestockAlertsPanel,
  AdminReviewsModerationPanel,
} from './admin/AdminCatalogToolsPanel';
import {
  AdminCrmCustomerDrawer,
  AdminCrmFollowUpsView,
  AdminCrmSegmentsView,
} from './admin/AdminCrmPanel';
import { AdminLookbooksPanel } from './admin/AdminLookbooksPanel';
import { AdminPagesFooterCms } from './admin/AdminPagesFooterCms';
import { AdminSettingsPage, AdminTeamPage } from './admin/AdminSettingsAndTeam';
import { ConfirmDialog, IMAGE_PRESETS, PaginationBar } from './admin/AdminShared';
import { AdminSupportPanel } from './admin/AdminSupportPanel';
import { ProductImageUploader } from './admin/ProductImageUploader';
import { ProductVideoUploader } from './admin/ProductVideoUploader';

interface AdminDashboardProps {
  products: Product[];
  orders: OrderRecord[];
  returns?: ReturnRequest[];
  dispatches?: NotificationDispatch[];
  collections: CollectionItem[];
  categories: CategoryRecord[];
  analytics: ExtendedAnalyticsData;
  discounts: DiscountCode[];
  campaigns: MarketingCampaign[];
  broadcasts: EmailBroadcast[];
  abandonedCarts: AbandonedCartRecord[];
  activityLog: ActivityEntry[];
  team: TeamMember[];
  users: CustomerUser[];
  settings: StoreSettings;
  dbEngine?: 'supabase' | 'local-store';
  resendConfigured?: boolean;
  adminSession?: AdminSession | null;
  onAdminSignOut?: () => void;
  onAddProduct: (product: Product) => void;
  onUpdateProduct: (productId: string, patch: Partial<Product>) => void;
  onDeleteProduct: (productId: string) => void;
  onUpdateOrder: (orderNumber: string, patch: Partial<OrderRecord>) => void;
  onReviewReturn?: (id: string, status: ReturnStatus, adminNote?: string) => void;
  onAddCollection: (col: CollectionItem) => void;
  onUpdateCollection: (id: string, patch: Partial<CollectionItem>) => void;
  onToggleCollection: (id: string) => void;
  onDeleteCollection: (id: string) => void;
  onAddCategory: (cat: CategoryRecord) => void;
  onUpdateCategory: (id: string, patch: Partial<CategoryRecord>) => void;
  onDeleteCategory: (id: string) => void;
  onAddDiscount: (code: DiscountCode) => void;
  onToggleDiscount: (id: string) => void;
  onDeleteDiscount: (id: string) => void;
  onAddCampaign: (campaign: MarketingCampaign) => void;
  onDeleteCampaign: (id: string) => void;
  onSendBroadcast: (broadcast: EmailBroadcast) => void;
  onRemindAbandonedCart: (id: string) => void;
  onAddTeamMember: (member: TeamMember & { password?: string }) => void;
  onUpdateTeamMember: (id: string, patch: Partial<TeamMember>) => void;
  onRemoveTeamMember: (id: string) => void;
  onAddUser: (user: CustomerUser) => void;
  onUpdateUser: (id: string, patch: Partial<CustomerUser>) => void;
  onRemoveUser: (id: string) => void;
  onMergeUsers?: (primaryId: string, secondaryId: string) => Promise<CustomerUser>;
  onUpdateSettings: (patch: Partial<StoreSettings>) => void;
  onMigrateCatalog?: () => Promise<void> | void;
  onDispatchesUpdated?: (dispatches: NotificationDispatch[]) => void;
  onNavigate: (route: RoutePath) => void;
  featuredBrands?: FeaturedBrandItem[];
  onAddBrand?: (brand: FeaturedBrandItem) => void;
  onUpdateBrand?: (id: string, patch: Partial<FeaturedBrandItem>) => void;
  onDeleteBrand?: (id: string) => void;
  blogPosts?: BlogPost[];
  blogCategories?: string[];
  onAddBlogCategory?: (name: string) => void;
  onDeleteBlogCategory?: (name: string) => void;
  onAddBlogPost?: (post: BlogPost) => void;
  onUpdateBlogPost?: (id: string, patch: Partial<BlogPost>) => void;
  onDeleteBlogPost?: (id: string) => void;
  onPreviewBlog?: (slug?: string | null) => void;
  topUtilityBar?: TopUtilityBarConfig;
  onUpdateTopUtilityBar?: (next: TopUtilityBarConfig) => void;
  footerConfig?: FooterConfig;
  onUpdateFooterConfig?: (next: FooterConfig) => void;
  storePages?: StorePageRecord[];
  onAddStorePage?: (page: StorePageRecord) => void;
  onUpdateStorePage?: (id: string, patch: Partial<StorePageRecord>) => void;
  onDeleteStorePage?: (id: string) => void;
  onPreviewPage?: (slug: string) => void;
  couriers?: CourierPartner[];
  onAddCourier?: (courier: CourierPartner) => void;
  onUpdateCourier?: (id: string, patch: Partial<CourierPartner>) => void;
  onDeleteCourier?: (id: string) => void;
  emailTemplates?: EmailTemplateRecord[];
  onUpdateEmailTemplate?: (id: EmailTemplateId, patch: Partial<EmailTemplateRecord>) => void;
  onResetEmailTemplate?: (id: EmailTemplateId) => void;
  onSendTestEmail?: (payload: {
    template: EmailTemplateRecord;
    recipientEmail: string;
    subject: string;
    plainBody: string;
    htmlBody: string;
    orderNumber?: string;
  }) => void;
  exitPopupConfig?: ExitPopupConfig;
  newsletterSubscribers?: NewsletterSubscriber[];
  onSaveExitPopupConfig?: (next: ExitPopupConfig) => Promise<void>;
  onAddNewsletterSubscriber?: (
    email: string,
    source?: 'footer' | 'exit_popup'
  ) => Promise<void>;
  onToggleNewsletterSubscriber?: (
    id: string,
    status: 'Active' | 'Unsubscribed'
  ) => Promise<void>;
  onDeleteNewsletterSubscriber?: (id: string) => Promise<void>;
  lookbooks?: LookbookItem[];
  onLookbooksChange?: (next: LookbookItem[]) => void;
  supportInquiries?: SupportInquiry[];
  supportAssignees?: SupportAssigneeOption[];
  onSupportInquiriesChange?: (next: SupportInquiry[]) => void;
  dropWaitlist?: DropWaitlistRecord[];
  onDropWaitlistChange?: (next: DropWaitlistRecord[]) => void;
  onProductsReplaced?: (next: Product[]) => void;
  geminiConfigured?: boolean;
}

const SIDEBAR_GROUPS: Array<{
  label: string;
  items: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    label: 'Store Management',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'orders', label: 'Orders', icon: ShoppingBag },
      { id: 'products', label: 'Products', icon: Package },
      { id: 'collections', label: 'Collections', icon: Layers },
      { id: 'lookbooks', label: 'Lookbooks', icon: Layers },
      { id: 'brands', label: 'Featured Brands', icon: Award },
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'support', label: 'Support Inbox', icon: MessageCircle },
    ],
  },
  {
    label: 'Growth',
    items: [
      { id: 'blog', label: 'Blog & SEO', icon: BookOpen },
      { id: 'marketing', label: 'Marketing', icon: Megaphone },
      { id: 'emails', label: 'Email Templates', icon: Mail },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Administration',
    items: [
      { id: 'pages', label: 'Pages & Footer', icon: FileText },
      { id: 'team', label: 'Team', icon: ShieldCheck },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

type MarketingTab = 'discounts' | 'campaigns' | 'email' | 'abandoned' | 'ads' | 'exit_popup';
type SalesChartPeriod = 'daily' | 'weekly' | 'monthly';

export function AdminDashboard({
  products = [],
  orders = [],
  returns = [],
  dispatches = [],
  collections = [],
  categories = [],
  analytics,
  discounts = [],
  campaigns = [],
  broadcasts = [],
  abandonedCarts = [],
  activityLog = [],
  team = [],
  users = [],
  settings,
  dbEngine = 'local-store',
  resendConfigured = false,
  adminSession,
  onAdminSignOut,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrder,
  onReviewReturn,
  onAddCollection,
  onUpdateCollection,
  onToggleCollection,
  onDeleteCollection,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onAddDiscount,
  onToggleDiscount,
  onDeleteDiscount,
  onAddCampaign,
  onDeleteCampaign,
  onSendBroadcast,
  onRemindAbandonedCart,
  onAddTeamMember,
  onUpdateTeamMember,
  onRemoveTeamMember,
  onAddUser,
  onUpdateUser,
  onRemoveUser,
  onMergeUsers,
  onUpdateSettings,
  onMigrateCatalog,
  onDispatchesUpdated,
  onNavigate,
  featuredBrands = INITIAL_FEATURED_BRANDS,
  onAddBrand = () => {},
  onUpdateBrand = () => {},
  onDeleteBrand = () => {},
  blogPosts = INITIAL_BLOG_POSTS,
  blogCategories = DEFAULT_BLOG_CATEGORIES,
  onAddBlogCategory = () => {},
  onDeleteBlogCategory = () => {},
  onAddBlogPost = () => {},
  onUpdateBlogPost = () => {},
  onDeleteBlogPost = () => {},
  onPreviewBlog = () => onNavigate('blog'),
  topUtilityBar = DEFAULT_TOP_UTILITY_BAR,
  onUpdateTopUtilityBar = () => {},
  footerConfig = DEFAULT_FOOTER_CONFIG,
  onUpdateFooterConfig = () => {},
  storePages = INITIAL_STORE_PAGES,
  onAddStorePage = () => {},
  onUpdateStorePage = () => {},
  onDeleteStorePage = () => {},
  onPreviewPage = () => onNavigate('faq'),
  couriers = INITIAL_COURIERS,
  onAddCourier = () => {},
  onUpdateCourier = () => {},
  onDeleteCourier = () => {},
  emailTemplates = INITIAL_EMAIL_TEMPLATES,
  onUpdateEmailTemplate = () => {},
  onResetEmailTemplate = () => {},
  onSendTestEmail = () => {},
  exitPopupConfig = DEFAULT_EXIT_POPUP_CONFIG,
  newsletterSubscribers = [],
  onSaveExitPopupConfig = async () => {},
  onAddNewsletterSubscriber,
  onToggleNewsletterSubscriber,
  onDeleteNewsletterSubscriber = async () => {},
  lookbooks = [],
  onLookbooksChange = () => {},
  supportInquiries = [],
  supportAssignees = [],
  onSupportInquiriesChange = () => {},
  dropWaitlist = [],
  onDropWaitlistChange = () => {},
  onProductsReplaced,
  geminiConfigured = false,
}: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [salesPeriod, setSalesPeriod] = useState<SalesChartPeriod>('daily');
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');

  const currentTeamRole = normalizeTeamRole(adminSession?.role ?? 'Admin');
  const allowedSections = useMemo(
    () => new Set(ROLE_ACCESS_MAP[currentTeamRole].sections),
    [currentTeamRole]
  );

  const filteredSidebarGroups = useMemo(
    () =>
      SIDEBAR_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => allowedSections.has(item.id)),
      })).filter((group) => group.items.length > 0),
    [allowedSections]
  );

  useEffect(() => {
    if (!allowedSections.has(section)) {
      setSection(
        allowedSections.has('overview')
          ? 'overview'
          : (Array.from(allowedSections)[0] ?? 'overview')
      );
    }
  }, [allowedSections, section]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setQuickSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const safeAnalytics = analytics ?? {
    visitors: 0,
    pageViews: 0,
    productClicks: 0,
    addBag: 0,
    checkoutStarts: 0,
    ordersCompleted: 0,
    revenue: 0,
    addToBagClicks: 0,
    searchCount: 0,
    sources: {},
    productClickMap: {},
    devices: { mobile: 0, desktop: 0, tablet: 0 },
  };

  // Toast + Confirmation dialog
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const flashSaved = (msg: string) => {
    setSavedToast(msg);
    window.setTimeout(() => setSavedToast((c) => (c === msg ? null : c)), 2000);
  };

  // Orders state
  const [ordersTab, setOrdersTab] = useState<'orders' | 'couriers'>('orders');
  const [productsTab, setProductsTab] = useState<'catalog' | 'restock' | 'reviews'>('catalog');
  const [internalNoteDraft, setInternalNoteDraft] = useState('');
  const [orderQuery, setOrderQuery] = useState('');
  const [orderFilter, setOrderFilter] = useState<'All' | OrderStatus>('All');
  const [orderPage, setOrderPage] = useState(1);
  const [selectedOrderNum, setSelectedOrderNum] = useState<string | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkOrderStatus, setBulkOrderStatus] = useState<OrderStatus>('Processing');
  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [docMode, setDocMode] = useState<'invoice' | 'packing_slip'>('invoice');
  const [scanLabel, setScanLabel] = useState('Departed regional sorting facility');
  const [scanLocation, setScanLocation] = useState('London Dispatch Hub');

  // Products state
  const [productQuery, setProductQuery] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState<'All' | ProductStatus>('All');
  const [productStockFilter, setProductStockFilter] = useState<'All' | 'Low' | 'Out'>('All');
  const [sendingLowStockAlert, setSendingLowStockAlert] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productPage, setProductPage] = useState(1);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pBrand, setPBrand] = useState('ovaii design');
  const [pSku, setPSku] = useState('');
  const [pDept, setPDept] = useState<Department>('women');
  const [pCat, setPCat] = useState<Category>('Tops & Knitwear');
  const [pCollection, setPCollection] = useState('');
  const [pPrice, setPPrice] = useState('45');
  const [pOriginalPrice, setPOriginalPrice] = useState('');
  const [pStock, setPStock] = useState('25');
  const [pWeight, setPWeight] = useState('0.45');
  const [pTags, setPTags] = useState('');
  const [pColor, setPColor] = useState('Black');
  const [pSizes, setPSizes] = useState('XS, S, M, L, XL');
  const [pVariantStock, setPVariantStock] = useState<Record<string, number>>({});
  const [pBulkStock, setPBulkStock] = useState('10');
  const [pStatus, setPStatus] = useState<ProductStatus>('Published');
  const [pPhotos, setPPhotos] = useState<string[]>([
    IMAGE_PRESETS[0].src,
    IMAGE_PRESETS[1].src,
    IMAGE_PRESETS[2].src,
  ]);
  const [pPhotoError, setPPhotoError] = useState<string | null>(null);
  const [pVideoUrl, setPVideoUrl] = useState('');
  const [pVideoStart, setPVideoStart] = useState(0);
  const [pVideoEnd, setPVideoEnd] = useState(7);
  const [pPairProductIds, setPPairProductIds] = useState<string[]>([]);
  const [pFeatured, setPFeatured] = useState(true);
  const [pNew, setPNew] = useState(true);
  const [pIsPreOrder, setPIsPreOrder] = useState(false);
  const [pDropDateIso, setPDropDateIso] = useState('');
  const [pDropLabel, setPDropLabel] = useState('');
  const [pEarlyAccessOnly, setPEarlyAccessOnly] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [notifyingDropId, setNotifyingDropId] = useState<string | null>(null);

  // Collections & Categories state
  const [catalogTab, setCatalogTab] = useState<'collections' | 'categories'>('collections');
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colDept, setColDept] = useState<'all' | Department>('all');
  const [colCover, setColCover] = useState(IMAGE_PRESETS[0].src);
  const [colCoverTitle, setColCoverTitle] = useState('');
  const [colFeatured, setColFeatured] = useState(false);
  const [editingCollectionId, setEditingCollectionId] = useState<string | null>(null);
  const [editingColDetailsId, setEditingColDetailsId] = useState<string | null>(null);
  const [editColName, setEditColName] = useState('');
  const [editColSlug, setEditColSlug] = useState('');
  const [editColDesc, setEditColDesc] = useState('');
  const [editColDept, setEditColDept] = useState<'all' | Department>('all');
  const [editColCover, setEditColCover] = useState('');
  const [editColCoverTitle, setEditColCoverTitle] = useState('');
  const [editColFeatured, setEditColFeatured] = useState(false);
  const [editColOrder, setEditColOrder] = useState('1');
  const [catName, setCatName] = useState('');
  const [catDept, setCatDept] = useState<DepartmentScope>('all');
  const [catDesc, setCatDesc] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatDept, setEditCatDept] = useState<DepartmentScope>('all');
  const [editCatDesc, setEditCatDesc] = useState('');

  // Customers state
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerFilter, setCustomerFilter] = useState<'all' | 'guest' | 'verified' | 'returning' | 'vip'>('all');
  const [customerPage, setCustomerPage] = useState(1);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [mergeSelectedIds, setMergeSelectedIds] = useState<string[]>([]);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [mergePrimaryId, setMergePrimaryId] = useState<string>('');
  const [mergingCustomers, setMergingCustomers] = useState(false);
  const [cuName, setCuName] = useState('');
  const [cuEmail, setCuEmail] = useState('');
  const [cuPhone, setCuPhone] = useState('');
  const [customersTab, setCustomersTab] = useState<'directory' | 'segments' | 'followups'>('directory');
  const [crmDrawerCustomerId, setCrmDrawerCustomerId] = useState<string | null>(null);
  const [crmCustomers, setCrmCustomers] = useState<CrmCustomerSummary[]>([]);
  const [crmLeads, setCrmLeads] = useState<CrmHighIntentLead[]>([]);
  const [crmTasks, setCrmTasks] = useState<CrmFollowUpTask[]>([]);
  const [crmTeamNames, setCrmTeamNames] = useState<string[]>([]);
  const [crmLoading, setCrmLoading] = useState(false);
  const [crmError, setCrmError] = useState('');

  const loadCrmOverview = useCallback(async () => {
    setCrmLoading(true);
    setCrmError('');
    try {
      const res = await api.getAdminCrmOverview();
      setCrmCustomers(res.customers ?? []);
      setCrmLeads(res.leads ?? []);
      setCrmTasks(res.tasks ?? []);
      setCrmTeamNames(res.teamNames ?? []);
    } catch (err) {
      setCrmError(err instanceof Error ? err.message : 'Unable to load CRM insights.');
    } finally {
      setCrmLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'customers') {
      void loadCrmOverview();
    }
  }, [section, loadCrmOverview]);

  const openCrmTasksCount = useMemo(
    () => crmTasks.filter((t) => !t.done).length,
    [crmTasks]
  );

  // Marketing state (5 sections)
  const [mktTab, setMktTab] = useState<MarketingTab>('discounts');
  const [dcCode, setDcCode] = useState('');
  const [dcType, setDcType] = useState<'percent' | 'fixed'>('percent');
  const [dcValue, setDcValue] = useState('15');
  const [dcMin, setDcMin] = useState('50');
  const [dcLimit, setDcLimit] = useState('250');
  const [dcStart, setDcStart] = useState('2026-12-19');
  const [dcExpiry, setDcExpiry] = useState('2027-06-30');
  const [dcApplies, setDcApplies] = useState('All products');
  const [cmpName, setCmpName] = useState('');
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpChannel, setCmpChannel] = useState<MarketingCampaign['channel']>('Instagram');
  const [cmpBanner, setCmpBanner] = useState('');
  const [cmpStart, setCmpStart] = useState('2026-12-20');
  const [cmpEnd, setCmpEnd] = useState('2027-01-31');
  const [cmpUtmSource, setCmpUtmSource] = useState('instagram');
  const [cmpUtmCampaign, setCmpUtmCampaign] = useState('');
  const [emSubject, setEmSubject] = useState('');
  const [emBody, setEmBody] = useState('');
  const [emAudience, setEmAudience] = useState<EmailBroadcast['audience']>('All Subscribers');
  const [utmBase, setUtmBase] = useState('https://ovaii.com/women');
  const [utmSource, setUtmSource] = useState('instagram');
  const [utmMedium, setUtmMedium] = useState('paid_social');
  const [utmCampaign, setUtmCampaign] = useState('winter-edit');
  const [copiedUtm, setCopiedUtm] = useState(false);

  // Real-time sales & analytics calculations follow live store orders & telemetry

  // Metrics
  const liveOrders = useMemo(
    () =>
      orders.filter((o) => {
        const s = normalizeOrderStatus(o.status);
        return s !== 'Cancelled' && s !== 'Refunded';
      }),
    [orders]
  );
  const totalRevenueUsd = useMemo(
    () => liveOrders.reduce((sum, o) => sum + o.total, 0),
    [liveOrders]
  );
  const refundedUsd = useMemo(
    () =>
      orders
        .filter((o) => normalizeOrderStatus(o.status) === 'Refunded')
        .reduce((sum, o) => sum + o.total, 0),
    [orders]
  );
  const avgOrderValue = liveOrders.length ? totalRevenueUsd / liveOrders.length : 0;
  const lowStockThreshold = Math.max(1, settings.lowStockThreshold ?? 5);
  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => {
          if (p.stock <= lowStockThreshold) return true;
          const vs = p.variantStock ?? {};
          return Object.values(vs).some((q) => Number(q) <= lowStockThreshold);
        })
        .sort((a, b) => a.stock - b.stock),
    [products, lowStockThreshold]
  );
  const pendingOrders = useMemo(
    () =>
      orders.filter((o) => {
        const s = normalizeOrderStatus(o.status);
        return s === 'Pending payment' || s === 'Processing';
      }),
    [orders]
  );

  const unreadSupportCount = useMemo(
    () => supportInquiries.filter((i) => i.unreadForAdmin || i.status === 'Open').length,
    [supportInquiries]
  );

  const resolvedAssignees = useMemo<SupportAssigneeOption[]>(() => {
    if (supportAssignees.length > 0) return supportAssignees;
    return team
      .filter((m) => m.status === 'Active')
      .map((m) => ({ id: m.id, name: m.name, role: m.role }));
  }, [supportAssignees, team]);

  const currentStaffId = useMemo(
    () =>
      team.find(
        (m) => m.email.trim().toLowerCase() === (adminSession?.email ?? '').trim().toLowerCase()
      )?.id,
    [team, adminSession?.email]
  );

  // Filtered + paginated lists
  const pageSize = 8;

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'All' && normalizeOrderStatus(o.status) !== orderFilter) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.email} ${o.trackingNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, orderFilter, orderQuery]);
  const pagedOrders = filteredOrders.slice((orderPage - 1) * pageSize, orderPage * pageSize);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (productStatusFilter !== 'All' && (p.status ?? 'Published') !== productStatusFilter) return false;
      if (productStockFilter === 'Out' && p.stock > 0) return false;
      if (productStockFilter === 'Low') {
        const vs = p.variantStock ?? {};
        const anyVariantLow = Object.values(vs).some((q) => Number(q) <= lowStockThreshold);
        if (p.stock > lowStockThreshold && !anyVariantLow) return false;
      }
      if (q) {
        const hay = `${p.title} ${p.brand} ${p.sku ?? ''} ${p.category} ${p.collectionName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, productQuery, productStatusFilter, productStockFilter, lowStockThreshold]);
  const pagedProducts = filteredProducts.slice((productPage - 1) * pageSize, productPage * pageSize);

  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (customerFilter === 'guest' && u.emailVerified) return false;
      if (customerFilter === 'verified' && !u.emailVerified) return false;
      if (customerFilter === 'returning' && u.ordersCount <= 1) return false;
      if (customerFilter === 'vip' && u.tier !== 'VIP') return false;
      if (q && !`${u.name} ${u.email} ${u.phone ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, customerQuery, customerFilter]);
  const pagedCustomers = filteredCustomers.slice((customerPage - 1) * pageSize, customerPage * pageSize);

  const selectedOrder = orders.find((o) => o.orderNumber === selectedOrderNum) ?? null;
  useEffect(() => {
    setInternalNoteDraft(selectedOrder?.internalNotes ?? '');
  }, [selectedOrder?.orderNumber, selectedOrder?.internalNotes]);
  const selectedCustomer = users.find((u) => u.id === selectedCustomerId) ?? null;
  const editingCollection = collections.find((c) => c.id === editingCollectionId) ?? null;
  const editingColDetails = collections.find((c) => c.id === editingColDetailsId) ?? null;

  const handleCollectionCoverFile = (file: File | undefined, onLoaded: (url: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoaded(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const openEditCollectionModal = (col: CollectionItem) => {
    setEditingColDetailsId(col.id);
    setEditColName(col.name);
    setEditColSlug(col.slug);
    setEditColDesc(col.description);
    setEditColDept(col.department);
    setEditColCover(col.coverImage ?? IMAGE_PRESETS[0].src);
    setEditColCoverTitle(col.coverTitle ?? '');
    setEditColFeatured(Boolean(col.featured));
    setEditColOrder(String(col.displayOrder ?? 1));
  };

  const handleEditCollectionSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editingColDetailsId || !editColName.trim()) return;
    const nextName = editColName.trim();
    const nextSlug =
      editColSlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') ||
      nextName.toLowerCase().replace(/\s+/g, '-');
    onUpdateCollection(editingColDetailsId, {
      name: nextName,
      slug: nextSlug,
      description: editColDesc.trim() || 'Curated collection.',
      department: editColDept,
      coverImage: editColCover.trim() || IMAGE_PRESETS[0].src,
      coverTitle: editColCoverTitle.trim() || undefined,
      featured: editColFeatured,
      displayOrder: Math.max(1, Number(editColOrder) || 1),
    });
    setEditingColDetailsId(null);
    flashSaved(`Updated collection "${nextName}"`);
  };

  // Product modal handlers
  const minPhotosRequired = Math.max(1, settings.minProductPhotos ?? 3);

  const openNewProductModal = () => {
    setEditingProductId(null);
    setPTitle('');
    setPDesc('');
    setPBrand('ovaii design');
    setPSku(`OV-${Math.floor(1000 + Math.random() * 8999)}`);
    setPDept('women');
    setPCat(categories[0]?.name ?? 'Tops & Knitwear');
    setPCollection(collections[0]?.name ?? 'New Arrivals');
    setPPrice('45');
    setPOriginalPrice('');
    setPStock('25');
    setPWeight('0.45');
    setPTags('');
    setPColor('Black');
    setPSizes('XS, S, M, L, XL');
    setPVariantStock({});
    setPBulkStock('10');
    setPStatus('Published');
    setPPhotos([]);
    setPPhotoError(null);
    setPVideoUrl('');
    setPVideoStart(0);
    setPVideoEnd(settings.videoMaxDurationSec ?? 7);
    setPPairProductIds([]);
    setPFeatured(true);
    setPNew(true);
    setPIsPreOrder(false);
    setPDropDateIso('');
    setPDropLabel('');
    setPEarlyAccessOnly(false);
    setProductModalOpen(true);
  };

  const openEditProductModal = (p: Product) => {
    setEditingProductId(p.id);
    setPTitle(p.title);
    setPDesc(p.description);
    setPBrand(p.brand);
    setPSku(p.sku ?? `OV-${p.id.slice(-4)}`);
    setPDept(p.department);
    setPCat(p.category);
    setPCollection(p.collectionName ?? '');
    setPPrice(String(p.price));
    setPOriginalPrice(p.originalPrice ? String(p.originalPrice) : '');
    setPStock(String(p.stock));
    setPWeight(String(p.weightKg ?? 0.45));
    setPTags((p.tags ?? []).join(', '));
    setPColor(p.color);
    setPSizes(p.sizes.join(', '));
    setPVariantStock(buildDefaultVariantMatrix(p));
    setPBulkStock('10');
    setPStatus(p.status ?? 'Published');
    const existingPhotos = Array.from(
      new Set([p.image.src, ...p.gallery.map((g) => g.src)].filter(Boolean))
    );
    setPPhotos(existingPhotos);
    setPPhotoError(null);
    setPVideoUrl(p.videoUrl ?? '');
    setPVideoStart(p.videoStartSec ?? 0);
    setPVideoEnd(p.videoEndSec ?? (settings.videoMaxDurationSec ?? 7));
    setPPairProductIds(p.pairProductIds ?? []);
    setPFeatured(p.featured);
    setPNew(p.isNew);
    setPIsPreOrder(Boolean(p.isPreOrder));
    setPDropDateIso(p.dropDateIso ? p.dropDateIso.slice(0, 16) : '');
    setPDropLabel(p.dropLabel ?? '');
    setPEarlyAccessOnly(Boolean(p.earlyAccessOnly));
    setProductModalOpen(true);
  };

  const duplicateProduct = (p: Product) => {
    const id = `${Date.now()}`;
    onAddProduct({
      ...p,
      id,
      sku: `${p.sku ?? `OV-${p.id.slice(-4)}`}-COPY`,
      title: `${p.title} (Copy)`,
      status: 'Draft',
      featured: false,
    });
    flashSaved('Product duplicated as Draft');
  };

  const handleProductSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pPhotos.length < minPhotosRequired) {
      setPPhotoError(
        `Please add at least ${minPhotosRequired} photos (${pPhotos.length} added so far).`
      );
      return;
    }
    setPPhotoError(null);
    const price = Number(pPrice) || 0;
    const orig = Number(pOriginalPrice) || undefined;
    const stock = Math.max(0, Number(pStock) || 0);
    const weightKg = Number(pWeight) || undefined;
    const parsedSizesRaw = pSizes.split(',').map((s) => s.trim()).filter(Boolean);
    const finalSizes = parsedSizesRaw.length > 0 ? parsedSizesRaw : ['S', 'M', 'L'];
    const parsedTags = pTags.split(',').map((t) => t.trim()).filter(Boolean);
    const galleryCrops = pPhotos.map((src) => ({ src, objectPosition: '50% 20%' }));
    const imageCrop = galleryCrops[0];
    const existingProduct = editingProductId
      ? products.find((item) => item.id === editingProductId)
      : undefined;
    const newId = editingProductId ?? `${Date.now()}`;
    const targetColourways =
      existingProduct && existingProduct.colourways.length > 0
        ? existingProduct.colourways
        : [{ id: `${newId}-c1`, name: (pColor.trim() || 'Black').toUpperCase(), image: imageCrop }];

    const computedVariantStock: Record<string, number> = {};
    const fallbackPerVariant = Math.max(
      0,
      Math.floor(stock / Math.max(1, targetColourways.length * finalSizes.length))
    );
    targetColourways.forEach((cw, idx) => {
      finalSizes.forEach((size) => {
        const finalKey = makeVariantKey(cw.id, size);
        const draftKey = existingProduct ? finalKey : makeVariantKey('new-c1', size);
        const rawVal =
          typeof pVariantStock[finalKey] === 'number'
            ? pVariantStock[finalKey]
            : !existingProduct && idx === 0 && typeof pVariantStock[draftKey] === 'number'
              ? pVariantStock[draftKey]
              : fallbackPerVariant;
        computedVariantStock[finalKey] = Math.max(0, Math.floor(rawVal));
      });
    });
    const variantKeys = Object.keys(computedVariantStock);
    const totalStockFromVariants =
      variantKeys.length > 0
        ? variantKeys.reduce((sum, key) => sum + computedVariantStock[key], 0)
        : stock;

    const patch = {
      title: pTitle.trim(),
      description: pDesc.trim() || `Crafted for the ${settings.storeName} collection.`,
      brand: pBrand.trim() || 'ovaii design',
      sku: pSku.trim(),
      department: pDept,
      category: pCat,
      collectionName: pCollection || undefined,
      price,
      originalPrice: orig && orig > price ? orig : undefined,
      stock: totalStockFromVariants,
      variantStock: computedVariantStock,
      weightKg,
      tags: parsedTags,
      color: pColor.trim() || 'Black',
      sizes: finalSizes,
      status: pStatus,
      image: imageCrop,
      gallery: galleryCrops,
      videoUrl: pVideoUrl.trim() || undefined,
      hasVideo: Boolean(pVideoUrl.trim()),
      videoStartSec: pVideoUrl.trim() ? pVideoStart : undefined,
      videoEndSec: pVideoUrl.trim() ? pVideoEnd : undefined,
      pairProductIds: pPairProductIds,
      featured: pFeatured,
      isNew: pNew,
      isPreOrder: pIsPreOrder,
      dropDateIso: pDropDateIso ? new Date(pDropDateIso).toISOString() : undefined,
      dropLabel: pDropLabel.trim() || undefined,
      earlyAccessOnly: pEarlyAccessOnly,
    };

    if (editingProductId) {
      onUpdateProduct(editingProductId, patch);
      flashSaved('Product updated');
    } else {
      onAddProduct({
        id: newId,
        ...patch,
        fit: 'Regular',
        colourways: targetColourways,
        tag: patch.originalPrice ? 'Sale' : pNew ? 'New' : undefined,
        alt: patch.title,
        sizeAndFit: ['Relaxed modern fit'],
        productDetails: ['Designed by OVAII Studio', `Colour: ${patch.color}`],
        composition: '100% Cotton',
        care: 'Machine wash cold',
        aboutMe: 'Lightweight breathable fabric.',
        modelNote: 'Model wears size S',
        rating: 4.8,
        reviewCount: 0,
        reviews: [],
        lookProductIds: [],
      });
      flashSaved('Product saved');
    }
    setProductModalOpen(false);
  };

  const handleUpdateOrderStatus = (order: OrderRecord, nextStatus: OrderStatus) => {
    const newEvent = {
      label: `Status updated to ${nextStatus}`,
      timestamp: new Date().toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      location: 'OVAII Admin',
    };
    const nextPayment =
      nextStatus === 'Paid' || nextStatus === 'Processing' || nextStatus === 'Shipped' || nextStatus === 'Delivered'
        ? 'Paid'
        : nextStatus === 'Refunded'
          ? 'Refunded'
          : order.paymentStatus;
    onUpdateOrder(order.orderNumber, {
      status: nextStatus,
      paymentStatus: nextPayment,
      trackingEvents: [...(order.trackingEvents ?? []), newEvent],
    });
    flashSaved(`Order #${order.orderNumber} → ${nextStatus}`);
  };

  const exportCustomersCsv = () => {
    const rows = [
      ['Name', 'Email', 'Phone', 'Tier', 'Orders', 'Total Spend', 'Joined'],
      ...users.map((u) => [
        u.name,
        u.email,
        u.phone ?? '',
        u.tier,
        String(u.ordersCount),
        String(u.totalSpend),
        u.joinedAt,
      ]),
    ];
    const safeCsvCell = (val: string) => {
      const s = String(val ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const csv = rows.map((r) => r.map(safeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ovaii-customers.csv';
    a.click();
    URL.revokeObjectURL(url);
    flashSaved('Exported customer list CSV');
  };

  const downloadCsvRows = (filename: string, rows: string[][], toastMsg: string) => {
    const safeCsvCell = (val: string) => {
      const s = String(val ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const csv = rows.map((r) => r.map(safeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    flashSaved(toastMsg);
  };

  const handleSendLowStockReport = async () => {
    setSendingLowStockAlert(true);
    try {
      const res = await api.sendLowStockAlert();
      if (res.count === 0) {
        flashSaved(`No items at or below ${res.threshold} units`);
      } else if (res.emailDelivery.sent) {
        flashSaved(`Sent low-stock email (${res.count} items ≤ ${res.threshold})`);
      } else {
        flashSaved(
          res.emailDelivery.error ||
            `Found ${res.count} low-stock items (configure Resend to email alerts)`
        );
      }
    } catch (err) {
      flashSaved(err instanceof Error ? err.message : 'Unable to send low-stock alert');
    } finally {
      setSendingLowStockAlert(false);
    }
  };

  const handleExportOrdersCsv = () => {
    const rows: string[][] = [
      ['Order #', 'Placed At', 'Customer', 'Email', 'City', 'Items Count', 'Items Summary', 'Currency', 'Subtotal', 'Discount', 'Tax', 'Shipping', 'Total', 'Payment Method', 'Payment Status', 'Order Status', 'Courier', 'Tracking #'],
      ...filteredOrders.map((o) => {
        const net = Math.max(0, o.subtotal - o.discount);
        const rate = Math.max(0, settings.taxRatePercent ?? 0);
        const taxAmt =
          rate <= 0
            ? 0
            : settings.taxIncludedInPrices
              ? net - net / (1 + rate / 100)
              : net * (rate / 100);
        return [
          o.orderNumber,
          o.placedAt,
          o.customerName,
          o.email,
          o.city,
          String(o.items.reduce((sum, i) => sum + i.quantity, 0)),
          o.items.map((i) => `${i.quantity}x ${i.title} (${i.size})`).join('; '),
          settings.currency || 'USD',
          o.subtotal.toFixed(2),
          o.discount.toFixed(2),
          taxAmt.toFixed(2),
          o.shipping.toFixed(2),
          o.total.toFixed(2),
          o.paymentMethod ?? 'card',
          o.paymentStatus ?? 'Paid',
          normalizeOrderStatus(o.status),
          o.courier ?? '',
          o.trackingNumber ?? '',
        ];
      }),
    ];
    downloadCsvRows('ovaii-orders.csv', rows, `Exported ${filteredOrders.length} orders CSV`);
  };

  const handleExportInventoryCsv = () => {
    const rows: string[][] = [
      ['ID', 'SKU', 'Title', 'Brand', 'Department', 'Category', 'Status', 'Price (USD)', 'Original Price', 'Total Stock', 'Color', 'Sizes'],
      ...filteredProducts.map((p) => [
        p.id,
        p.sku ?? '',
        p.title,
        p.brand,
        p.department,
        p.category,
        p.status ?? 'Published',
        p.price.toFixed(2),
        typeof p.originalPrice === 'number' ? p.originalPrice.toFixed(2) : '',
        String(p.stock),
        p.color,
        p.sizes.join(' | '),
      ]),
    ];
    downloadCsvRows('ovaii-inventory.csv', rows, `Exported ${filteredProducts.length} products CSV`);
  };

  const handleBulkApplyOrderStatus = () => {
    if (selectedOrderIds.length === 0) return;
    const targets = orders.filter((o) => selectedOrderIds.includes(o.orderNumber));
    targets.forEach((order) => handleUpdateOrderStatus(order, bulkOrderStatus));
    setSelectedOrderIds([]);
    flashSaved(`Updated ${targets.length} order${targets.length === 1 ? '' : 's'} to ${bulkOrderStatus}`);
  };

  const generatedUtmUrl = `${utmBase}?utm_source=${encodeURIComponent(utmSource)}&utm_medium=${encodeURIComponent(utmMedium)}&utm_campaign=${encodeURIComponent(utmCampaign)}`;
  const widthClass = containerWidthClass(settings.pageWidths?.admin ?? 'full', 'max-w-[1360px]');

  // Live sales chart derived directly from real orders
  const salesBars = useMemo(() => {
    const parseDate = (raw: string): Date => {
      const parsed = new Date(raw);
      return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    };

    if (salesPeriod === 'daily') {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const map: Record<string, number> = Object.fromEntries(days.map((d) => [d, 0]));
      liveOrders.forEach((o) => {
        const dt = parseDate(o.placedAt);
        const dayIdx = (dt.getDay() + 6) % 7;
        map[days[dayIdx]] += o.total;
      });
      return days.map((label) => ({ label, value: Number(map[label].toFixed(2)) }));
    }

    if (salesPeriod === 'weekly') {
      const buckets = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'];
      const map: Record<string, number> = Object.fromEntries(buckets.map((b) => [b, 0]));
      liveOrders.forEach((o) => {
        const dt = parseDate(o.placedAt);
        const wkIdx = Math.min(3, Math.floor((dt.getDate() - 1) / 7));
        map[buckets[wkIdx]] += o.total;
      });
      return buckets.map((label) => ({ label, value: Number(map[label].toFixed(2)) }));
    }

    const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const map: Record<string, number> = Object.fromEntries(months.map((m) => [m, 0]));
    liveOrders.forEach((o) => {
      const dt = parseDate(o.placedAt);
      const short = dt.toLocaleString('en-US', { month: 'short' });
      if (short in map) {
        map[short] += o.total;
      } else {
        map.Dec += o.total;
      }
    });
    return months.map((label) => ({ label, value: Number(map[label].toFixed(2)) }));
  }, [salesPeriod, liveOrders]);

  const maxSalesBar = Math.max(1, ...salesBars.map((b) => b.value));

  const renderSidebar = (collapsed: boolean) => (
    <div className="flex flex-col h-full">
      <div className={`border-b border-neutral-200 flex items-center ${collapsed ? 'justify-center px-2 py-5' : 'justify-between px-6 py-6'}`}>
        <div className={collapsed ? 'text-center' : ''}>
          <p className={`font-extrabold tracking-[-0.06em] leading-none text-neutral-950 ${collapsed ? 'text-base' : 'text-2xl'}`}>
            {collapsed ? 'OV' : settings.storeName || 'OVAII'}
          </p>
          {!collapsed && <p className="mt-1 text-[11px] font-bold text-neutral-500">Admin</p>}
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-1 text-neutral-500 hover:text-neutral-950"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className={`flex-1 overflow-y-auto ${collapsed ? 'p-2 space-y-3' : 'p-3 space-y-5'}`}>
        {filteredSidebarGroups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 mb-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-neutral-400">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map(({ id, label, icon: Icon }) => {
                const active = section === id;
                return (
                  <button
                    key={id}
                    type="button"
                    title={collapsed ? label : undefined}
                    onClick={() => {
                      setSection(id);
                      setMobileNavOpen(false);
                    }}
                    className={`relative w-full flex items-center text-sm font-semibold rounded-sm transition-colors ${
                      collapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2 text-left'
                    } ${
                      active
                        ? 'bg-neutral-950 text-white'
                        : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && (
                      <span className="truncate">
                        {id === 'collections' ? 'Collections & Categories' : label}
                      </span>
                    )}
                    {!collapsed && id === 'orders' && (
                      <span
                        className={`ml-auto px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-neutral-200 text-neutral-800'
                        }`}
                      >
                        {orders.length}
                      </span>
                    )}
                    {!collapsed && id === 'support' && unreadSupportCount > 0 && (
                      <span
                        className={`ml-auto px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                          active ? 'bg-[#018849] text-white' : 'bg-neutral-950 text-white'
                        }`}
                      >
                        {unreadSupportCount}
                      </span>
                    )}
                    {collapsed && id === 'orders' && pendingOrders.length > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#018849]" />
                    )}
                    {collapsed && id === 'support' && unreadSupportCount > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#018849]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={`border-t border-neutral-200 space-y-2.5 ${collapsed ? 'p-2' : 'p-4'}`}>
        {!collapsed && adminSession && (
          <div className="px-2.5 py-2 bg-neutral-50 border border-neutral-200 text-xs">
            <p className="font-extrabold text-neutral-950 truncate">{adminSession.name}</p>
            <p className="text-[11px] font-semibold text-neutral-600 truncate">
              {currentTeamRole}
            </p>
            <p className="text-[10px] text-neutral-400 mt-0.5 leading-snug">
              {ROLE_ACCESS_MAP[currentTeamRole].summary}
            </p>
          </div>
        )}
        {!collapsed && (
          <div className="flex items-center justify-between text-xs px-1">
            <span className="font-semibold text-neutral-600">Status</span>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#018849]">
              <span
                className={`w-2 h-2 rounded-full ${
                  settings.storeActive ? 'bg-[#018849]' : 'bg-rose-500'
                }`}
              />
              {settings.storeActive ? 'Store active' : 'Paused'}
            </span>
          </div>
        )}
        <button
          type="button"
          title={collapsed ? 'Owner Docs' : undefined}
          onClick={() => onNavigate('docs')}
          className={`w-full h-9 border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-900 hover:border-neutral-950 inline-flex items-center justify-center ${
            collapsed ? 'px-0' : 'gap-1.5'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#018849]" />
          {!collapsed && <span>Owner Docs</span>}
        </button>
        <button
          type="button"
          title={collapsed ? 'View Storefront' : undefined}
          onClick={() => onNavigate('home')}
          className={`w-full h-9 border border-neutral-300 text-xs font-bold text-neutral-800 hover:border-neutral-950 inline-flex items-center justify-center ${
            collapsed ? 'px-0' : 'gap-1.5'
          }`}
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span>View Storefront</span>}
        </button>
        {onAdminSignOut && (
          <button
            type="button"
            title={collapsed ? 'Admin Sign out' : undefined}
            onClick={onAdminSignOut}
            className={`w-full h-9 border border-neutral-200 text-xs font-bold text-neutral-500 hover:text-rose-600 hover:border-rose-300 inline-flex items-center justify-center ${
              collapsed ? 'px-0' : 'gap-1.5'
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Admin Sign out</span>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="bg-[#f4f4f4] min-h-screen">
      <div className={settings.pageWidths?.admin === 'contained' ? `${widthClass} py-6` : 'w-full'}>
        <div
          className={`flex bg-[#f4f4f4] ${
            (settings.hideHeaderInAdmin ?? true) && (settings.hideFooterInAdmin ?? true)
              ? 'min-h-screen'
              : 'min-h-[calc(100vh-140px)]'
          }`}
        >
          {/* Desktop Draggable & Collapsible Sidebar */}
          <ResizableSidebar
            storageKey="ovaii_admin_sidebar_w"
            defaultWidth={248}
            minWidth={185}
            maxWidth={380}
            collapsedWidth={68}
          >
            {(collapsed) => renderSidebar(collapsed)}
          </ResizableSidebar>

          {/* Mobile Drawer Sidebar */}
          {mobileNavOpen && (
            <div
              className="lg:hidden fixed inset-0 z-50 flex bg-black/50"
              onClick={() => setMobileNavOpen(false)}
            >
              <aside
                className="w-[265px] max-w-[82%] bg-white h-full shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                {renderSidebar(false)}
              </aside>
            </div>
          )}

          {/* Main Admin Workspace */}
          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open admin menu"
                  className="lg:hidden w-10 h-10 bg-white border border-neutral-300 flex items-center justify-center shrink-0"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-neutral-950 capitalize truncate">
                    {section === 'overview'
                      ? `${settings.storeName} Admin`
                      : section === 'brands'
                        ? 'Featured Brands'
                        : section === 'blog'
                          ? 'Blog & SEO'
                          : section === 'emails'
                            ? 'Email Templates'
                            : section === 'pages'
                              ? 'Top Bar, Footer & Pages'
                              : section}
                  </h1>
                  <p className="text-xs text-neutral-500 hidden sm:block">
                    {settings.storeActive ? 'Store active' : 'Store paused'} · {settings.currency} · Unified store workspace
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {savedToast && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 bg-[#e6f4ec] text-[#0c5d37] text-xs font-bold">
                    <Check className="w-3.5 h-3.5" />
                    {savedToast}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setQuickSearchOpen(true)}
                  className="h-9 px-3 bg-white border border-neutral-300 hover:border-neutral-950 text-xs font-bold whitespace-nowrap inline-flex items-center gap-2"
                >
                  <Search className="w-3.5 h-3.5 text-neutral-600" />
                  <span className="hidden sm:inline">Quick Search</span>
                  <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-neutral-100 border border-neutral-300 text-neutral-600">
                    ⌘K
                  </kbd>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="h-9 px-3 bg-white border border-neutral-300 hover:border-neutral-950 text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Storefront</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="h-9 px-3 bg-white border border-neutral-300 hover:border-neutral-950 text-xs font-bold whitespace-nowrap"
                >
                  User View
                </button>
              </div>
            </div>

            {/* ================= 1. OVERVIEW ================= */}
            {section === 'overview' && (
              <div className="space-y-6">
                {/* 4 Top Summary Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-white border border-neutral-200 p-4 sm:p-5">
                    <p className="text-xs font-semibold text-neutral-500">Total revenue</p>
                    <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {formatCompactMoney(totalRevenueUsd, settings.currency)}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-[#018849]">
                      {liveOrders.length} active {liveOrders.length === 1 ? 'order' : 'orders'}
                    </p>
                  </div>
                  <div className="bg-white border border-neutral-200 p-4 sm:p-5">
                    <p className="text-xs font-semibold text-neutral-500">Total orders</p>
                    <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {orders.length}
                    </p>
                    <p className="mt-1 text-[11px] text-neutral-500">{pendingOrders.length} needing attention</p>
                  </div>
                  <div className="bg-white border border-neutral-200 p-4 sm:p-5">
                    <p className="text-xs font-semibold text-neutral-500">Total customers</p>
                    <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {users.length}
                    </p>
                    <p className="mt-1 text-[11px] text-neutral-500">Registered profiles</p>
                  </div>
                  <div className="bg-white border border-neutral-200 p-4 sm:p-5">
                    <p className="text-xs font-semibold text-neutral-500">Average order value</p>
                    <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-neutral-950 tabular-nums">
                      {formatMoney(avgOrderValue, settings.currency)}
                    </p>
                    <p className="mt-1 text-[11px] text-neutral-500">Live average</p>
                  </div>
                </div>

                {/* Sales Overview Chart + Quick Actions */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <section className="lg:col-span-8 bg-white border border-neutral-200 p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Sales overview
                      </h2>
                      <div className="inline-flex border border-neutral-300">
                        {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setSalesPeriod(p)}
                            className={`px-3 py-1 text-xs font-bold capitalize ${
                              salesPeriod === p
                                ? 'bg-neutral-950 text-white'
                                : 'bg-white text-neutral-700 hover:bg-neutral-50'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="h-44 flex items-end justify-between gap-2 sm:gap-4 pt-4">
                      {salesBars.map((bar) => (
                        <div key={bar.label} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                          <span className="text-[10px] font-bold text-neutral-500 tabular-nums">
                            {formatCompactMoney(bar.value, settings.currency)}
                          </span>
                          <div className="w-full max-w-[44px] bg-neutral-100 flex items-end h-28">
                            <div
                              className="w-full bg-neutral-950 transition-all duration-300"
                              style={{ height: `${bar.value > 0 ? Math.max(8, (bar.value / maxSalesBar) * 100) : 2}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-semibold text-neutral-600">{bar.label}</span>
                        </div>
                      ))}
                    </div>
                    {liveOrders.length === 0 && (
                      <p className="text-[11px] text-neutral-500">
                        No live orders placed yet — revenue bars update automatically from real customer checkouts.
                      </p>
                    )}
                  </section>

                  <section className="lg:col-span-4 bg-white border border-neutral-200 p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Quick actions
                      </h2>
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSection('products');
                            openNewProductModal();
                          }}
                          className="w-full h-10 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.05em] hover:bg-neutral-800"
                        >
                          + Add product
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSection('marketing');
                            setMktTab('discounts');
                          }}
                          className="w-full h-10 border border-neutral-300 text-xs font-bold hover:border-neutral-950"
                        >
                          Create discount
                        </button>
                        <button
                          type="button"
                          onClick={() => setSection('orders')}
                          className="w-full h-10 border border-neutral-300 text-xs font-bold hover:border-neutral-950"
                        >
                          View orders ({pendingOrders.length} pending)
                        </button>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-neutral-200 text-xs text-neutral-600">
                      <p className="font-bold text-neutral-950">Pending attention</p>
                      <p className="mt-0.5 tabular-nums">
                        {pendingOrders.length} open orders · {lowStockProducts.length} low-stock items
                      </p>
                    </div>
                  </section>
                </div>

                {/* Recent Orders */}
                <section className="bg-white border border-neutral-200">
                  <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                      Recent orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('orders')}
                      className="text-xs font-semibold underline underline-offset-4"
                    >
                      View all
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-neutral-50 text-[11px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                        <tr>
                          <th className="px-5 py-3">Order</th>
                          <th className="px-5 py-3">Customer</th>
                          <th className="px-5 py-3">Payment</th>
                          <th className="px-5 py-3">Amount</th>
                          <th className="px-5 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {orders.slice(0, 5).map((o) => {
                          const norm = normalizeOrderStatus(o.status);
                          return (
                            <tr key={o.orderNumber} className="hover:bg-neutral-50">
                              <td className="px-5 py-3 font-bold text-neutral-950 whitespace-nowrap">
                                #{o.orderNumber}
                              </td>
                              <td className="px-5 py-3 text-neutral-700 whitespace-nowrap">
                                {o.customerName}
                              </td>
                              <td className="px-5 py-3 text-xs font-semibold text-neutral-600 whitespace-nowrap">
                                {o.paymentStatus ?? 'Paid'}
                              </td>
                              <td className="px-5 py-3 font-bold tabular-nums whitespace-nowrap">
                                {formatMoney(o.total, settings.currency)}
                              </td>
                              <td className="px-5 py-3 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 text-[11px] font-bold ${getOrderStatusBadgeClass(norm)}`}
                                >
                                  {norm}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Best Sellers + Low Stock + Recent Activity */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <section className="bg-white border border-neutral-200 p-5 space-y-3">
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                      Best-selling products
                    </h2>
                    <ul className="divide-y divide-neutral-200">
                      {products.filter((p) => p.featured).slice(0, 4).map((p) => (
                        <li key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-neutral-900 truncate">{p.title}</span>
                          <span className="font-bold tabular-nums shrink-0">
                            {formatMoney(p.price, settings.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="bg-white border border-neutral-200 p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                          Low-stock (&le; {lowStockThreshold}: {lowStockProducts.length})
                        </h2>
                      </div>
                      {lowStockProducts.length > 0 && (
                        <button
                          type="button"
                          disabled={sendingLowStockAlert}
                          onClick={handleSendLowStockReport}
                          className="h-7 px-2.5 border border-neutral-300 hover:border-neutral-950 bg-white text-[10px] font-extrabold uppercase tracking-[0.04em] disabled:opacity-50"
                        >
                          {sendingLowStockAlert ? 'Sending...' : 'Email alert'}
                        </button>
                      )}
                    </div>
                    {lowStockProducts.length === 0 ? (
                      <p className="text-xs text-neutral-500">All products well stocked above {lowStockThreshold} units.</p>
                    ) : (
                      <>
                        <ul className="divide-y divide-neutral-200">
                          {lowStockProducts.slice(0, 5).map((p) => (
                            <li key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-neutral-900 truncate">{p.title}</span>
                              <span
                                className={`font-extrabold tabular-nums shrink-0 ${
                                  p.stock <= 0 ? 'text-[#d01345]' : 'text-amber-700'
                                }`}
                              >
                                {p.stock <= 0 ? 'Sold out' : `${p.stock} left`}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          onClick={() => {
                            setProductStockFilter('Low');
                            setProductPage(1);
                            setSection('products');
                          }}
                          className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-neutral-900 hover:underline underline-offset-4"
                        >
                          Review all in Products &rarr;
                        </button>
                      </>
                    )}
                  </section>

                  <section className="bg-white border border-neutral-200 p-5 space-y-3">
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                      Recent activities
                    </h2>
                    <ul className="divide-y divide-neutral-200">
                      {activityLog.slice(0, 4).map((ev) => (
                        <li key={ev.id} className="py-2.5 text-xs space-y-0.5">
                          <p className="text-neutral-900">
                            <span className="font-bold">{ev.actor}</span> {ev.action}
                          </p>
                          <p className="text-[11px] text-neutral-400">{ev.timestamp}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            )}

            {/* ================= 2. ORDERS & COURIERS ================= */}
            {section === 'orders' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex border border-neutral-300 bg-white">
                    <button
                      type="button"
                      onClick={() => setOrdersTab('orders')}
                      className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.05em] ${
                        ordersTab === 'orders'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      Orders &amp; Dispatch ({orders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrdersTab('couriers')}
                      className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.05em] border-l border-neutral-300 inline-flex items-center gap-1.5 ${
                        ordersTab === 'couriers'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Courier Partners ({couriers.filter((c) => c.active).length}/{couriers.length})
                    </button>
                  </div>
                  {ordersTab === 'orders' && (
                    <button
                      type="button"
                      onClick={handleExportOrdersCsv}
                      className="h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 bg-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Orders CSV
                    </button>
                  )}
                </div>

                {ordersTab === 'couriers' ? (
                  <AdminCouriersPanel
                    couriers={couriers}
                    settings={settings}
                    onAddCourier={onAddCourier}
                    onUpdateCourier={onUpdateCourier}
                    onDeleteCourier={onDeleteCourier}
                    flashSaved={flashSaved}
                  />
                ) : (
                  <>
                <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={orderQuery}
                      onChange={(e) => {
                        setOrderQuery(e.target.value);
                        setOrderPage(1);
                      }}
                      placeholder="Search order ID, customer, tracking..."
                      className="w-full h-10 pl-9 pr-3 border border-neutral-300 bg-white text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['All', ...ORDER_STATUSES] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setOrderFilter(st);
                          setOrderPage(1);
                        }}
                        className={`h-8 px-2.5 text-[11px] font-bold border ${
                          orderFilter === st
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedOrderIds.length > 0 && (
                  <div className="bg-neutral-950 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="font-bold">
                      {selectedOrderIds.length} order{selectedOrderIds.length === 1 ? '' : 's'} selected
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={bulkOrderStatus}
                        onChange={(e) => setBulkOrderStatus(e.target.value as OrderStatus)}
                        className="h-8 px-2.5 bg-white text-neutral-950 text-xs font-bold"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleBulkApplyOrderStatus}
                        className="h-8 px-3.5 bg-[#018849] hover:bg-[#006d3a] text-white font-extrabold uppercase tracking-[0.04em]"
                      >
                        Apply status
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedOrderIds([])}
                        className="h-8 px-2.5 text-neutral-300 hover:text-white font-semibold"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

                <div className="bg-white border border-neutral-200 overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-neutral-50 text-[11px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                      <tr>
                        <th className="px-3 py-3 w-8">
                          <input
                            type="checkbox"
                            aria-label="Select all visible orders"
                            checked={
                              pagedOrders.length > 0 &&
                              pagedOrders.every((o) => selectedOrderIds.includes(o.orderNumber))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedOrderIds((prev) =>
                                  Array.from(new Set([...prev, ...pagedOrders.map((o) => o.orderNumber)]))
                                );
                              } else {
                                const pageSet = new Set(pagedOrders.map((o) => o.orderNumber));
                                setSelectedOrderIds((prev) => prev.filter((id) => !pageSet.has(id)));
                              }
                            }}
                            className="w-3.5 h-3.5 accent-neutral-950"
                          />
                        </th>
                        <th className="px-4 py-3">Order</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Payment</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Tracking</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {pagedOrders.map((order) => {
                        const norm = normalizeOrderStatus(order.status);
                        const checked = selectedOrderIds.includes(order.orderNumber);
                        return (
                          <tr key={order.orderNumber} className={`hover:bg-neutral-50 ${checked ? 'bg-neutral-50' : ''}`}>
                            <td className="px-3 py-3.5">
                              <input
                                type="checkbox"
                                aria-label={`Select order ${order.orderNumber}`}
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedOrderIds((prev) =>
                                      prev.includes(order.orderNumber) ? prev : [...prev, order.orderNumber]
                                    );
                                  } else {
                                    setSelectedOrderIds((prev) => prev.filter((id) => id !== order.orderNumber));
                                  }
                                }}
                                className="w-3.5 h-3.5 accent-neutral-950"
                              />
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <p className="font-bold text-neutral-950">#{order.orderNumber}</p>
                              <p className="text-[11px] text-neutral-500">{order.placedAt}</p>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <p className="font-semibold text-neutral-900">{order.customerName}</p>
                              <p className="text-[11px] text-neutral-500">{order.items.length} item(s)</p>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-xs font-bold">
                              {order.paymentStatus ?? 'Paid'}
                            </td>
                            <td className="px-4 py-3.5 font-bold tabular-nums whitespace-nowrap">
                              {formatMoney(order.total, settings.currency)}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <select
                                value={norm}
                                onChange={(e) =>
                                  handleUpdateOrderStatus(order, e.target.value as OrderStatus)
                                }
                                className="h-8 px-2 border border-neutral-300 bg-white text-xs font-semibold"
                              >
                                {ORDER_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                              <p className="font-mono text-neutral-800">{order.trackingNumber ?? '—'}</p>
                              <p className="text-[11px] text-neutral-500">{order.courier ?? 'Unassigned'}</p>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-right space-x-2.5">
                              {order.paymentStatus === 'Unpaid' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(order, 'Paid')}
                                  className="text-xs font-bold text-[#018849] hover:underline"
                                >
                                  Confirm paid
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedOrderNum(order.orderNumber)}
                                className="text-xs font-bold underline underline-offset-4"
                              >
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => setInvoiceOrder(order)}
                                title="View / Print invoice"
                                className="inline-flex items-center gap-1 text-xs font-bold text-neutral-600 hover:text-neutral-950"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={buildMailtoUrl(
                                  order.email,
                                  `Order #${order.orderNumber} — ${settings.storeName} Update`,
                                  formatOrderInvoiceText(order, settings)
                                )}
                                title={`Email ${order.customerName}`}
                                aria-label={`Email ${order.customerName}`}
                                className="inline-flex items-center text-neutral-600 hover:text-neutral-950"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </a>
                              <a
                                href={buildWhatsAppUrl(
                                  order.phone ?? settings.storePhone,
                                  formatOrderInvoiceText(order, settings)
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`WhatsApp ${order.customerName}`}
                                aria-label={`WhatsApp ${order.customerName}`}
                                className="inline-flex items-center text-[#018849] hover:text-[#006d3a]"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <PaginationBar
                    page={orderPage}
                    totalItems={filteredOrders.length}
                    pageSize={pageSize}
                    onPageChange={setOrderPage}
                  />
                </div>

                {/* Customer Returns & Exchanges Review Panel */}
                <section className="bg-white border border-neutral-200">
                  <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                        Returns &amp; Exchanges ({returns.length})
                      </h2>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Review customer requests. Updates notify the customer automatically.
                      </p>
                    </div>
                    {returns.some((r) => r.status === 'Pending') && (
                      <span className="px-2 py-0.5 bg-amber-50 text-amber-800 text-[10px] font-extrabold uppercase">
                        {returns.filter((r) => r.status === 'Pending').length} pending
                      </span>
                    )}
                  </div>
                  {returns.length === 0 ? (
                    <p className="p-5 text-xs text-neutral-500">No return or exchange requests submitted yet.</p>
                  ) : (
                    <div className="divide-y divide-neutral-200">
                      {returns.map((req) => (
                        <div key={req.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-12 aspect-[3/4] bg-neutral-100 overflow-hidden shrink-0">
                              <SmartImage crop={req.productImage} alt={req.productTitle} className="w-full h-full" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-neutral-950">{req.id}</span>
                                <span className="px-2 py-0.5 bg-neutral-100 text-neutral-800 text-[10px] font-bold uppercase">
                                  {req.type}
                                </span>
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                    req.status === 'Approved'
                                      ? 'bg-[#e6f4ec] text-[#0c5d37]'
                                      : req.status === 'Completed'
                                        ? 'bg-sky-50 text-sky-800'
                                        : req.status === 'Declined'
                                          ? 'bg-rose-50 text-rose-700'
                                          : 'bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {req.status}
                                </span>
                              </div>
                              <p className="font-semibold text-neutral-900 truncate">{req.productTitle}</p>
                              <p className="text-neutral-600">
                                Order #{req.orderNumber} · {req.customerName} ({req.email})
                              </p>
                              <p className="text-neutral-500">Reason: {req.reason}</p>
                              {req.notes && <p className="text-neutral-500 italic">&ldquo;{req.notes}&rdquo;</p>}
                            </div>
                          </div>

                          {onReviewReturn && (
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {req.status !== 'Approved' && req.status !== 'Completed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onReviewReturn(
                                      req.id,
                                      'Approved',
                                      'Approved — please drop off at your nearest DHL Express partner point with your order reference.'
                                    );
                                    flashSaved(`${req.id} approved`);
                                  }}
                                  className="h-8 px-3 bg-[#018849] hover:bg-[#006d3a] text-white font-bold"
                                >
                                  Approve
                                </button>
                              )}
                              {req.status === 'Approved' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onReviewReturn(
                                      req.id,
                                      'Completed',
                                      'Received and completed. Thank you for shopping with OVAII.'
                                    );
                                    flashSaved(`${req.id} completed`);
                                  }}
                                  className="h-8 px-3 bg-neutral-950 hover:bg-neutral-800 text-white font-bold"
                                >
                                  Mark completed
                                </button>
                              )}
                              {req.status !== 'Declined' && req.status !== 'Completed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onReviewReturn(
                                      req.id,
                                      'Declined',
                                      'We could not approve this request under our 28-day policy. Contact WhatsApp support for help.'
                                    );
                                    flashSaved(`${req.id} declined`);
                                  }}
                                  className="h-8 px-3 border border-rose-300 text-rose-700 hover:bg-rose-50 font-bold"
                                >
                                  Decline
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Automated Notifications & Dispatches Log */}
                <section className="bg-white border border-neutral-200">
                  <div className="px-5 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                        Automated Notifications &amp; Dispatches ({dispatches.length})
                      </h2>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Queued email and WhatsApp confirmations for orders, shipping updates, tracking links, and returns.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection('emails')}
                      className="h-8 px-3 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Customize Email Templates
                    </button>
                  </div>
                  {dispatches.length === 0 ? (
                    <p className="p-5 text-xs text-neutral-500">
                      No dispatches logged yet. Place an order, update an order status, or review a return request to generate confirmations.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-200">
                      {dispatches.slice(0, 12).map((d) => (
                        <div
                          key={d.id}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-extrabold uppercase inline-flex items-center gap-1 ${
                                  d.channel === 'whatsapp'
                                    ? 'bg-[#e6f4ec] text-[#0c5d37]'
                                    : 'bg-neutral-100 text-neutral-800'
                                }`}
                              >
                                {d.channel === 'whatsapp' ? (
                                  <MessageCircle className="w-3 h-3" />
                                ) : (
                                  <Mail className="w-3 h-3" />
                                )}
                                {d.channel}
                              </span>
                              <span className="font-bold text-neutral-950 truncate">{d.subject}</span>
                            </div>
                            <p className="text-neutral-600 truncate">
                              To: {d.recipientName}
                              {d.channel === 'email' && d.recipientEmail ? ` · ${d.recipientEmail}` : ''}
                              {d.channel === 'whatsapp' && d.recipientPhone ? ` · ${d.recipientPhone}` : ''}
                              <span className="text-neutral-400"> · {d.createdAt}</span>
                            </p>
                          </div>
                          <a
                            href={d.actionUrl}
                            target={d.channel === 'whatsapp' ? '_blank' : undefined}
                            rel={d.channel === 'whatsapp' ? 'noopener noreferrer' : undefined}
                            className="h-8 px-3 border border-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Send / Open
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                  </>
                )}
              </div>
            )}

            {/* ================= 3. PRODUCTS ================= */}
            {section === 'products' && (
              <div className="space-y-4">
                <div className="inline-flex border border-neutral-300 bg-white">
                  {([
                    { id: 'catalog', label: `Catalog (${products.length})` },
                    { id: 'restock', label: 'Restock Demand' },
                    { id: 'reviews', label: 'Customer Reviews' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setProductsTab(tab.id)}
                      className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.04em] transition-colors ${
                        productsTab === tab.id
                          ? 'bg-neutral-950 text-white'
                          : 'bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {productsTab === 'restock' && (
                  <AdminRestockAlertsPanel onFlash={flashSaved} />
                )}

                {productsTab === 'reviews' && (
                  <AdminReviewsModerationPanel onFlash={flashSaved} />
                )}

                {productsTab === 'catalog' && (
                  <>
                <div className="flex flex-col md:flex-row gap-3 justify-between">
                  <div className="flex flex-wrap gap-2 flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={productQuery}
                        onChange={(e) => {
                          setProductQuery(e.target.value);
                          setProductPage(1);
                        }}
                        placeholder="Search name, SKU, brand, category..."
                        className="w-full h-10 pl-9 pr-3 border border-neutral-300 bg-white text-sm"
                      />
                    </div>
                    <select
                      value={productStatusFilter}
                      onChange={(e) => {
                        setProductStatusFilter(e.target.value as 'All' | ProductStatus);
                        setProductPage(1);
                      }}
                      className="h-10 px-3 border border-neutral-300 bg-white text-xs font-bold"
                    >
                      <option value="All">All statuses</option>
                      <option value="Published">Published</option>
                      <option value="Draft">Draft</option>
                      <option value="Archived">Archived</option>
                    </select>
                    <select
                      value={productStockFilter}
                      onChange={(e) => {
                        setProductStockFilter(e.target.value as 'All' | 'Low' | 'Out');
                        setProductPage(1);
                      }}
                      className="h-10 px-3 border border-neutral-300 bg-white text-xs font-bold"
                    >
                      <option value="All">All stock levels</option>
                      <option value="Low">Low stock (&le; {lowStockThreshold})</option>
                      <option value="Out">Out of stock</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setCsvImportOpen(true)}
                      className="h-10 px-4 border border-neutral-300 hover:border-neutral-950 bg-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import CSV
                    </button>
                    <button
                      type="button"
                      onClick={handleExportInventoryCsv}
                      className="h-10 px-4 border border-neutral-300 hover:border-neutral-950 bg-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={openNewProductModal}
                      className="h-10 px-5 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em] inline-flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Add Product
                    </button>
                  </div>
                </div>

                {selectedProductIds.length > 0 && (
                  <div className="bg-neutral-950 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs anim-fade-in">
                    <span className="font-bold tabular-nums">
                      {selectedProductIds.length} product{selectedProductIds.length === 1 ? '' : 's'} selected
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          selectedProductIds.forEach((id) => onUpdateProduct(id, { status: 'Published' }));
                          flashSaved(`Published ${selectedProductIds.length} product(s)`);
                          setSelectedProductIds([]);
                        }}
                        className="h-8 px-3 bg-[#018849] hover:bg-[#006d3a] text-white font-bold uppercase tracking-[0.04em]"
                      >
                        Publish
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          selectedProductIds.forEach((id) => onUpdateProduct(id, { status: 'Draft' }));
                          flashSaved(`Moved ${selectedProductIds.length} product(s) to Draft`);
                          setSelectedProductIds([]);
                        }}
                        className="h-8 px-3 bg-white/15 hover:bg-white/25 text-white font-bold uppercase tracking-[0.04em]"
                      >
                        Set Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          selectedProductIds.forEach((id) => {
                            const prod = products.find((p) => p.id === id);
                            if (prod) onUpdateProduct(id, { stock: prod.stock + 10 });
                          });
                          flashSaved(`Added +10 stock to ${selectedProductIds.length} product(s)`);
                          setSelectedProductIds([]);
                        }}
                        className="h-8 px-3 bg-white/15 hover:bg-white/25 text-white font-bold tabular-nums"
                      >
                        +10 Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          selectedProductIds.forEach((id) => onUpdateProduct(id, { stock: 0 }));
                          flashSaved(`Marked ${selectedProductIds.length} product(s) out of stock`);
                          setSelectedProductIds([]);
                        }}
                        className="h-8 px-3 bg-rose-600/90 hover:bg-rose-600 text-white font-bold uppercase tracking-[0.04em]"
                      >
                        Zero Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedProductIds([])}
                        className="h-8 px-2 text-neutral-300 hover:text-white font-bold"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

                <div className="bg-white border border-neutral-200 overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-neutral-50 text-[11px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                      <tr>
                        <th className="pl-4 pr-1 py-3 w-8">
                          <input
                            type="checkbox"
                            aria-label="Select all visible products"
                            checked={
                              pagedProducts.length > 0 &&
                              pagedProducts.every((p) => selectedProductIds.includes(p.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedProductIds((prev) =>
                                  Array.from(new Set([...prev, ...pagedProducts.map((p) => p.id)]))
                                );
                              } else {
                                const pageIds = new Set(pagedProducts.map((p) => p.id));
                                setSelectedProductIds((prev) => prev.filter((id) => !pageIds.has(id)));
                              }
                            }}
                            className="w-4 h-4 accent-neutral-950"
                          />
                        </th>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">SKU</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Price</th>
                        <th className="px-4 py-3">Stock</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {pagedProducts.map((p) => (
                        <tr key={p.id} className={`hover:bg-neutral-50 ${selectedProductIds.includes(p.id) ? 'bg-neutral-50' : ''}`}>
                          <td className="pl-4 pr-1 py-3 w-8">
                            <input
                              type="checkbox"
                              aria-label={`Select ${p.title}`}
                              checked={selectedProductIds.includes(p.id)}
                              onChange={(e) => {
                                setSelectedProductIds((prev) =>
                                  e.target.checked
                                    ? [...prev, p.id]
                                    : prev.filter((id) => id !== p.id)
                                );
                              }}
                              className="w-4 h-4 accent-neutral-950"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3 min-w-[200px]">
                              <div className="w-10 aspect-[3/4] bg-[#f2f2f2] shrink-0 overflow-hidden">
                                <SmartImage crop={p.image} alt={p.title} className="w-full h-full" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-neutral-950 truncate max-w-[220px]">
                                  {p.title}
                                </p>
                                <p className="text-[11px] text-neutral-500 capitalize">
                                  {p.department} · {p.sizes.length} sizes
                                  {(p.videoUrl || p.hasVideo) && (
                                    <span className="ml-1.5 px-1.5 py-0.5 bg-neutral-100 text-neutral-800 font-bold text-[10px] uppercase">
                                      Video
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-neutral-600 whitespace-nowrap">
                            {p.sku ?? `OV-${p.id.slice(-4)}`}
                          </td>
                          <td className="px-4 py-3 text-xs text-neutral-700 whitespace-nowrap">
                            {p.collectionName ?? p.category}
                          </td>
                          <td className="px-4 py-3 font-bold tabular-nums whitespace-nowrap">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              defaultValue={p.price}
                              key={`price-${p.id}-${p.price}`}
                              aria-label={`Price for ${p.title}`}
                              onBlur={(e) => {
                                const val = Number(e.target.value);
                                if (Number.isFinite(val) && val >= 0 && val !== p.price) {
                                  onUpdateProduct(p.id, { price: val });
                                  flashSaved(`Updated price for ${p.title}`);
                                }
                              }}
                              className="w-20 h-8 px-2 border border-transparent hover:border-neutral-300 focus:border-neutral-950 bg-transparent focus:bg-white text-xs font-bold tabular-nums"
                            />
                          </td>
                          <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                            {(() => {
                              const vs = getVariantSummary(p);
                              return (
                                <div className="space-y-0.5">
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    defaultValue={p.stock}
                                    key={`stock-${p.id}-${p.stock}`}
                                    aria-label={`Stock for ${p.title}`}
                                    onBlur={(e) => {
                                      const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                      if (val !== p.stock) {
                                        onUpdateProduct(p.id, { stock: val });
                                        flashSaved(`Updated stock for ${p.title}`);
                                      }
                                    }}
                                    className={`w-16 h-8 px-2 border border-transparent hover:border-neutral-300 focus:border-neutral-950 bg-transparent focus:bg-white text-xs font-bold tabular-nums ${
                                      p.stock <= 10 ? 'text-amber-700' : 'text-neutral-900'
                                    }`}
                                  />
                                  {(vs.outOfStockCount > 0 || vs.lowStockCount > 0) && (
                                    <p className="text-[10px] font-semibold leading-tight">
                                      {vs.outOfStockCount > 0 && (
                                        <span className="text-rose-600 mr-1.5">
                                          {vs.outOfStockCount} sold out
                                        </span>
                                      )}
                                      {vs.lowStockCount > 0 && (
                                        <span className="text-amber-700">
                                          {vs.lowStockCount} low
                                        </span>
                                      )}
                                    </p>
                                  )}
                                  {p.isPreOrder && (
                                    <p className="text-[9px] font-extrabold uppercase text-neutral-600">Pre-Order</p>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 text-[11px] font-bold bg-neutral-100 text-neutral-800">
                              {p.status ?? 'Published'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => openEditProductModal(p)}
                              className="text-xs font-bold underline underline-offset-4"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateProduct(p)}
                              title="Duplicate product"
                              className="text-neutral-500 hover:text-neutral-950 align-middle"
                            >
                              <Copy className="w-3.5 h-3.5 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateProduct(p.id, { status: 'Archived' });
                                flashSaved('Product archived');
                              }}
                              title="Archive product"
                              className="text-neutral-500 hover:text-neutral-950 align-middle"
                            >
                              <Archive className="w-3.5 h-3.5 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  title: 'Delete product?',
                                  message: `Permanently delete "${p.title}" from the catalogue?`,
                                  confirmLabel: 'Delete',
                                  destructive: true,
                                  onConfirm: () => {
                                    onDeleteProduct(p.id);
                                    setConfirmState(null);
                                  },
                                })
                              }
                              aria-label={`Delete ${p.title}`}
                              className="text-neutral-400 hover:text-rose-600 align-middle"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <PaginationBar
                    page={productPage}
                    totalItems={filteredProducts.length}
                    pageSize={pageSize}
                    onPageChange={setProductPage}
                  />
                </div>
                  </>
                )}
              </div>
            )}

            {/* ================= 4. COLLECTIONS & CATEGORIES ================= */}
            {section === 'lookbooks' && (
              <AdminLookbooksPanel
                lookbooks={lookbooks}
                products={products}
                currency={settings.currency}
                defaultDiscountPercent={settings.lookbookDefaultDiscountPercent ?? 10}
                onLookbooksChange={onLookbooksChange}
                onToast={flashSaved}
              />
            )}

            {section === 'support' && (
              <AdminSupportPanel
                inquiries={supportInquiries}
                assignees={resolvedAssignees}
                orders={orders}
                currentStaffId={currentStaffId}
                currentStaffName={adminSession?.name}
                currency={settings.currency}
                resendConfigured={resendConfigured}
                onInquiriesChange={onSupportInquiriesChange}
                onToast={flashSaved}
              />
            )}

            {section === 'collections' && (
              <div className="space-y-5">
                {/* Tab switcher */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex border border-neutral-300 bg-white">
                    <button
                      type="button"
                      onClick={() => setCatalogTab('collections')}
                      className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.05em] ${
                        catalogTab === 'collections'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      Collections ({collections.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatalogTab('categories')}
                      className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.05em] border-l border-neutral-300 ${
                        catalogTab === 'categories'
                          ? 'bg-neutral-950 text-white'
                          : 'text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      Categories ({categories.length})
                    </button>
                  </div>
                  <p className="text-xs text-neutral-500">
                    Manage every store category shown in products and storefront filters.
                  </p>
                </div>

                {catalogTab === 'collections' ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!colName.trim()) return;
                        onAddCollection({
                          id: `col-${Date.now()}`,
                          name: colName.trim(),
                          slug: colName.trim().toLowerCase().replace(/\s+/g, '-'),
                          description: colDesc.trim() || 'Curated collection.',
                          status: 'Active',
                          department: colDept,
                          coverImage: colCover.trim() || IMAGE_PRESETS[0].src,
                          coverTitle: colCoverTitle.trim() || undefined,
                          featured: colFeatured,
                          displayOrder: collections.length + 1,
                          productIds: [],
                        });
                        setColName('');
                        setColDesc('');
                        setColCoverTitle('');
                        setColFeatured(false);
                        flashSaved('Collection created');
                      }}
                      className="lg:col-span-4 bg-white border border-neutral-200 p-5 space-y-3.5"
                    >
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Create collection
                      </h2>
                      <input
                        required
                        type="text"
                        value={colName}
                        onChange={(e) => setColName(e.target.value)}
                        placeholder="Collection name"
                        className="w-full h-10 px-3 border border-neutral-300 text-sm"
                      />
                      <select
                        value={colDept}
                        onChange={(e) => setColDept(e.target.value as 'all' | Department)}
                        className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white"
                      >
                        <option value="all">All departments</option>
                        <option value="women">Women</option>
                        <option value="men">Men</option>
                      </select>

                      {/* Cover Naming + Image Picker */}
                      <div className="border border-neutral-200 bg-neutral-50/70 p-3 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold uppercase tracking-[0.05em] text-neutral-800">
                            Collection Cover
                          </span>
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-neutral-300 hover:border-neutral-950 font-bold cursor-pointer">
                            <Upload className="w-3 h-3" />
                            Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleCollectionCoverFile(e.target.files?.[0], setColCover)
                              }
                            />
                          </label>
                        </div>
                        <input
                          type="text"
                          value={colCoverTitle}
                          onChange={(e) => setColCoverTitle(e.target.value)}
                          placeholder="Name your cover (e.g. Winter Tailoring Edit)"
                          className="w-full h-9 px-2.5 border border-neutral-300 bg-white text-xs font-medium"
                        />
                        <div className="flex items-center gap-2">
                          {colCover && (
                            <img
                              src={colCover}
                              alt={colCoverTitle || 'Cover preview'}
                              className="w-10 h-10 object-cover border border-neutral-200 shrink-0 bg-white"
                            />
                          )}
                          <input
                            type="text"
                            value={colCover}
                            onChange={(e) => setColCover(e.target.value)}
                            placeholder="Cover image URL or pick preset"
                            className="flex-1 min-w-0 h-9 px-2.5 border border-neutral-300 bg-white text-xs"
                          />
                        </div>
                        <div className="flex gap-1.5 overflow-x-auto pt-0.5">
                          {IMAGE_PRESETS.map((img) => (
                            <button
                              key={img.src}
                              type="button"
                              title={img.label}
                              onClick={() => {
                                setColCover(img.src);
                                if (!colCoverTitle.trim()) setColCoverTitle(img.label);
                              }}
                              className={`shrink-0 border p-0.5 ${
                                colCover === img.src ? 'border-neutral-950' : 'border-neutral-200'
                              }`}
                            >
                              <img
                                src={img.src}
                                alt={img.label}
                                className="w-9 h-9 object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={colDesc}
                        onChange={(e) => setColDesc(e.target.value)}
                        placeholder="Description..."
                        className="w-full p-3 border border-neutral-300 text-sm"
                      />
                      <label className="flex items-center gap-2 text-xs font-bold">
                        <input
                          type="checkbox"
                          checked={colFeatured}
                          onChange={(e) => setColFeatured(e.target.checked)}
                          className="w-4 h-4 accent-neutral-950"
                        />
                        Featured collection
                      </label>
                      <button
                        type="submit"
                        className="w-full h-10 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
                      >
                        Create collection
                      </button>
                    </form>

                    <div className="lg:col-span-8 bg-white border border-neutral-200 divide-y divide-neutral-200">
                      {collections.map((col, idx) => (
                        <div key={col.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-14 h-16 bg-neutral-100 shrink-0 overflow-hidden">
                              {col.coverImage && (
                                <img
                                  src={col.coverImage}
                                  alt={col.coverTitle || col.name}
                                  className="w-full h-full object-cover object-top"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-bold text-neutral-950">{col.name}</p>
                                {col.coverTitle && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-neutral-100 text-neutral-800 border border-neutral-200">
                                    Cover: {col.coverTitle}
                                  </span>
                                )}
                                {col.featured && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 uppercase">
                                    Featured
                                  </span>
                                )}
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    col.status === 'Active'
                                      ? 'bg-[#e6f4ec] text-[#0c5d37]'
                                      : 'bg-neutral-100 text-neutral-600'
                                  }`}
                                >
                                  {col.status === 'Active' ? 'Published' : 'Unpublished'}
                                </span>
                              </div>
                              <p className="text-xs text-neutral-500 mt-0.5 truncate max-w-md">
                                {col.description}
                              </p>
                              <p className="text-[11px] text-neutral-400 mt-0.5 tabular-nums">
                                Order #{col.displayOrder ?? idx + 1} · {(col.productIds ?? []).length} products linked
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditCollectionModal(col)}
                              className="text-xs font-bold text-neutral-800 hover:text-neutral-950 inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit Cover
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCollectionId(col.id)}
                              className="text-xs font-bold underline underline-offset-4"
                            >
                              Products
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleCollection(col.id)}
                              className="text-xs font-semibold text-neutral-600 hover:text-neutral-950"
                            >
                              {col.status === 'Active' ? 'Unpublish' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  title: 'Delete collection?',
                                  message: `Remove "${col.name}" collection? Products will remain in your catalogue.`,
                                  confirmLabel: 'Delete',
                                  destructive: true,
                                  onConfirm: () => {
                                    onDeleteCollection(col.id);
                                    setConfirmState(null);
                                  },
                                })
                              }
                              className="text-neutral-400 hover:text-rose-600"
                              aria-label={`Delete ${col.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Create Category Form */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = catName.trim();
                        if (!trimmed) return;
                        if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
                          flashSaved('Category already exists');
                          return;
                        }
                        onAddCategory({
                          id: `cat-${Date.now()}`,
                          name: trimmed,
                          slug: trimmed
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/^-|-$/g, ''),
                          department: catDept,
                          description: catDesc.trim() || `Products under ${trimmed}.`,
                          status: 'Active',
                        });
                        setCatName('');
                        setCatDesc('');
                        setCatDept('all');
                        flashSaved(`Category "${trimmed}" created`);
                      }}
                      className="lg:col-span-4 bg-white border border-neutral-200 p-5 space-y-3.5"
                    >
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Create category
                      </h2>
                      <input
                        required
                        type="text"
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        placeholder="Category name (e.g. Swimwear, Knitwear)"
                        className="w-full h-10 px-3 border border-neutral-300 text-sm"
                      />
                      <select
                        value={catDept}
                        onChange={(e) => setCatDept(e.target.value as DepartmentScope)}
                        className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white"
                      >
                        <option value="all">All departments (Women &amp; Men)</option>
                        <option value="women">Women only</option>
                        <option value="men">Men only</option>
                      </select>
                      <textarea
                        rows={2}
                        value={catDesc}
                        onChange={(e) => setCatDesc(e.target.value)}
                        placeholder="Short category description..."
                        className="w-full p-3 border border-neutral-300 text-sm"
                      />
                      <button
                        type="submit"
                        className="w-full h-10 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
                      >
                        + Create category
                      </button>
                    </form>

                    {/* All Store Categories List */}
                    <div className="lg:col-span-8 bg-white border border-neutral-200 divide-y divide-neutral-200">
                      <div className="px-4 py-3 bg-neutral-50 flex items-center justify-between text-[11px] font-extrabold uppercase tracking-[0.05em] text-neutral-500">
                        <span>All store categories ({categories.length})</span>
                        <span>Products · Status · Actions</span>
                      </div>
                      {categories.length === 0 ? (
                        <p className="p-6 text-sm text-neutral-500 text-center">
                          No categories yet. Create your first category on the left.
                        </p>
                      ) : (
                        categories.map((cat) => {
                          const prodCount = products.filter(
                            (p) => p.category.toLowerCase() === cat.name.toLowerCase()
                          ).length;
                          const isEditing = editingCatId === cat.id;

                          if (isEditing) {
                            return (
                              <form
                                key={cat.id}
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const nextName = editCatName.trim();
                                  if (!nextName) return;
                                  onUpdateCategory(cat.id, {
                                    name: nextName,
                                    slug: nextName
                                      .toLowerCase()
                                      .replace(/[^a-z0-9]+/g, '-')
                                      .replace(/^-|-$/g, ''),
                                    department: editCatDept,
                                    description: editCatDesc.trim(),
                                  });
                                  setEditingCatId(null);
                                  flashSaved(`Updated category "${nextName}"`);
                                }}
                                className="p-4 bg-neutral-50 space-y-3"
                              >
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <input
                                    required
                                    type="text"
                                    value={editCatName}
                                    onChange={(e) => setEditCatName(e.target.value)}
                                    className="h-9 px-3 border border-neutral-300 bg-white text-sm font-semibold"
                                  />
                                  <select
                                    value={editCatDept}
                                    onChange={(e) =>
                                      setEditCatDept(e.target.value as DepartmentScope)
                                    }
                                    className="h-9 px-3 border border-neutral-300 bg-white text-sm"
                                  >
                                    <option value="all">All departments</option>
                                    <option value="women">Women only</option>
                                    <option value="men">Men only</option>
                                  </select>
                                </div>
                                <input
                                  type="text"
                                  value={editCatDesc}
                                  onChange={(e) => setEditCatDesc(e.target.value)}
                                  placeholder="Description"
                                  className="w-full h-9 px-3 border border-neutral-300 bg-white text-xs"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingCatId(null)}
                                    className="h-8 px-3 border border-neutral-300 bg-white text-xs font-bold"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    className="h-8 px-4 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.04em]"
                                  >
                                    Save
                                  </button>
                                </div>
                              </form>
                            );
                          }

                          return (
                            <div
                              key={cat.id}
                              className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-neutral-50/70"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-bold text-neutral-950">{cat.name}</p>
                                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-neutral-100 text-neutral-700">
                                    {cat.department === 'all' ? 'Women & Men' : cat.department}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                      cat.status === 'Active'
                                        ? 'bg-[#e6f4ec] text-[#0c5d37]'
                                        : 'bg-neutral-200 text-neutral-600'
                                    }`}
                                  >
                                    {cat.status}
                                  </span>
                                </div>
                                <p className="text-xs text-neutral-500 mt-0.5 truncate max-w-md">
                                  {cat.description}
                                </p>
                                <p className="text-[11px] text-neutral-400 mt-0.5 tabular-nums">
                                  Slug: /{cat.slug} · {prodCount} {prodCount === 1 ? 'product' : 'products'}
                                </p>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatId(cat.id);
                                    setEditCatName(cat.name);
                                    setEditCatDept(cat.department);
                                    setEditCatDesc(cat.description);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-bold text-neutral-700 hover:text-neutral-950"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = cat.status === 'Active' ? 'Hidden' : 'Active';
                                    onUpdateCategory(cat.id, { status: next });
                                    flashSaved(`${cat.name} marked ${next}`);
                                  }}
                                  className="text-xs font-semibold text-neutral-600 hover:text-neutral-950"
                                >
                                  {cat.status === 'Active' ? 'Hide' : 'Publish'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmState({
                                      title: `Delete category "${cat.name}"?`,
                                      message:
                                        prodCount > 0
                                          ? `${prodCount} product(s) currently use this category. They will stay in your catalogue, and you can reassign them anytime.`
                                          : `Remove "${cat.name}" from your store categories?`,
                                      confirmLabel: 'Delete',
                                      destructive: true,
                                      onConfirm: () => {
                                        onDeleteCategory(cat.id);
                                        setConfirmState(null);
                                      },
                                    })
                                  }
                                  className="text-neutral-400 hover:text-rose-600"
                                  aria-label={`Delete ${cat.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= 4B. FEATURED BRANDS ================= */}
            {section === 'brands' && (
              <AdminBrandsCms
                brands={featuredBrands}
                onAddBrand={onAddBrand}
                onUpdateBrand={onUpdateBrand}
                onDeleteBrand={onDeleteBrand}
                onPreviewBrands={() => onNavigate('brands')}
                flashSaved={flashSaved}
              />
            )}

            {/* ================= 5. CUSTOMERS ================= */}
            {section === 'customers' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5 border-b border-neutral-200 pb-3">
                  {(
                    [
                      { id: 'directory', label: `Directory (${users.length})` },
                      { id: 'segments', label: 'Segments' },
                      {
                        id: 'followups',
                        label: `Follow-Ups${openCrmTasksCount > 0 ? ` (${openCrmTasksCount})` : ''}`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCustomersTab(tab.id)}
                      className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.06em] border transition-colors ${
                        customersTab === tab.id
                          ? 'bg-neutral-950 text-white border-neutral-950'
                          : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {customersTab === 'directory' && (
                <>
                <div className="flex flex-col md:flex-row gap-3 justify-between">
                  <div className="flex flex-wrap gap-2 flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={customerQuery}
                        onChange={(e) => {
                          setCustomerQuery(e.target.value);
                          setCustomerPage(1);
                        }}
                        placeholder="Search name, email, phone..."
                        className="w-full h-10 pl-9 pr-3 border border-neutral-300 bg-white text-sm"
                      />
                    </div>
                    <div className="inline-flex border border-neutral-300 bg-white overflow-x-auto">
                      {([
                        { id: 'all', label: 'All' },
                        { id: 'guest', label: 'Guests' },
                        { id: 'verified', label: 'Verified' },
                        { id: 'returning', label: 'Repeat' },
                        { id: 'vip', label: 'VIP' },
                      ] as const).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setCustomerFilter(f.id);
                            setCustomerPage(1);
                          }}
                          className={`px-3 h-10 text-xs font-bold whitespace-nowrap ${
                            customerFilter === f.id
                              ? 'bg-neutral-950 text-white'
                              : 'text-neutral-700 hover:bg-neutral-50'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={exportCustomersCsv}
                    className="h-10 px-4 bg-white border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!cuName.trim() || !cuEmail.trim()) return;
                      onAddUser({
                        id: `u-${Date.now()}`,
                        name: cuName.trim(),
                        email: cuEmail.trim(),
                        phone: cuPhone.trim() || undefined,
                        tier: 'Standard',
                        status: 'Active',
                        ordersCount: 0,
                        totalSpend: 0,
                        joinedAt: new Date().toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        }),
                        preferredDept: 'women',
                      });
                      setCuName('');
                      setCuEmail('');
                      setCuPhone('');
                      flashSaved('Customer added');
                    }}
                    className="lg:col-span-4 bg-white border border-neutral-200 p-5 space-y-3"
                  >
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                      Add customer
                    </h2>
                    <input
                      required
                      type="text"
                      value={cuName}
                      onChange={(e) => setCuName(e.target.value)}
                      placeholder="Full name"
                      className="w-full h-10 px-3 border border-neutral-300 text-sm"
                    />
                    <input
                      required
                      type="email"
                      value={cuEmail}
                      onChange={(e) => setCuEmail(e.target.value)}
                      placeholder="Email address"
                      className="w-full h-10 px-3 border border-neutral-300 text-sm"
                    />
                    <input
                      type="text"
                      value={cuPhone}
                      onChange={(e) => setCuPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className="w-full h-10 px-3 border border-neutral-300 text-sm"
                    />
                    <button
                      type="submit"
                      className="w-full h-10 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
                    >
                      Save customer
                    </button>
                  </form>

                  <div className="lg:col-span-8 space-y-2.5">
                    {mergeSelectedIds.length > 0 && (
                      <div className="bg-neutral-950 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs anim-fade-in">
                        <span className="font-bold">
                          {mergeSelectedIds.length === 1
                            ? 'Select 1 more customer to merge duplicates'
                            : '2 customers selected for merge'}
                        </span>
                        <div className="flex items-center gap-2">
                          {mergeSelectedIds.length === 2 && onMergeUsers && (
                            <button
                              type="button"
                              onClick={() => {
                                setMergePrimaryId(mergeSelectedIds[0]);
                                setMergeModalOpen(true);
                              }}
                              className="h-8 px-3 bg-[#018849] hover:bg-[#006d3a] text-white font-bold uppercase tracking-[0.04em]"
                            >
                              Merge selected
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setMergeSelectedIds([])}
                            className="h-8 px-2 text-neutral-300 hover:text-white font-bold"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="bg-white border border-neutral-200 overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-neutral-50 text-[11px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                        <tr>
                          <th className="pl-4 pr-1 py-3 w-8" aria-label="Select to merge" />
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Orders</th>
                          <th className="px-4 py-3">Spent</th>
                          <th className="px-4 py-3">Joined</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {pagedCustomers.map((u) => {
                          const isMergePicked = mergeSelectedIds.includes(u.id);
                          const disableMergePick = !isMergePicked && mergeSelectedIds.length >= 2;
                          return (
                          <tr key={u.id} className={`hover:bg-neutral-50 ${isMergePicked ? 'bg-neutral-50' : ''}`}>
                            <td className="pl-4 pr-1 py-3 w-8">
                              <input
                                type="checkbox"
                                checked={isMergePicked}
                                disabled={disableMergePick}
                                aria-label={`Select ${u.name} to merge`}
                                onChange={(e) => {
                                  setMergeSelectedIds((prev) =>
                                    e.target.checked
                                      ? [...prev, u.id].slice(0, 2)
                                      : prev.filter((id) => id !== u.id)
                                  );
                                }}
                                className="w-4 h-4 accent-neutral-950 disabled:opacity-40"
                              />
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <p className="font-bold text-neutral-950">{u.name}</p>
                                {u.tier === 'VIP' && (
                                  <span className="px-1.5 py-0.5 bg-neutral-950 text-white text-[9px] font-extrabold uppercase tracking-[0.04em]">
                                    VIP
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.04em] ${
                                    u.emailVerified
                                      ? 'bg-[#e6f4ec] text-[#0c5d37]'
                                      : 'bg-neutral-100 text-neutral-600'
                                  }`}
                                >
                                  {u.emailVerified ? 'Verified' : 'Guest'}
                                </span>
                              </div>
                              <p className="text-[11px] text-neutral-500">
                                {u.email || u.phone || 'No contact'}
                              </p>
                            </td>
                            <td className="px-4 py-3 tabular-nums">{u.ordersCount}</td>
                            <td className="px-4 py-3 font-bold tabular-nums">
                              {formatMoney(u.totalSpend, settings.currency)}
                            </td>
                            <td className="px-4 py-3 text-xs text-neutral-500 whitespace-nowrap">
                              {u.joinedAt}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                              <button
                                type="button"
                                onClick={() => setCrmDrawerCustomerId(u.id)}
                                className="text-xs font-extrabold text-[#018849] hover:underline underline-offset-4"
                              >
                                360° CRM
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedCustomerId(u.id)}
                                className="text-xs font-bold underline underline-offset-4"
                              >
                                Profile
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    title: 'Remove customer?',
                                    message: `Remove ${u.name} from the customer directory?`,
                                    confirmLabel: 'Remove',
                                    destructive: true,
                                    onConfirm: () => {
                                      onRemoveUser(u.id);
                                      setConfirmState(null);
                                    },
                                  })
                                }
                                className="text-neutral-400 hover:text-rose-600 align-middle"
                              >
                                <Trash2 className="w-4 h-4 inline" />
                              </button>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <PaginationBar
                      page={customerPage}
                      totalItems={filteredCustomers.length}
                      pageSize={pageSize}
                      onPageChange={setCustomerPage}
                    />
                    </div>
                  </div>
                </div>
                </>
                )}

                {customersTab === 'segments' && (
                  <AdminCrmSegmentsView
                    customers={crmCustomers}
                    leads={crmLeads}
                    settings={settings}
                    loading={crmLoading}
                    error={crmError}
                    onRefresh={() => void loadCrmOverview()}
                    onOpenCustomer={(id) => setCrmDrawerCustomerId(id)}
                    onFlash={flashSaved}
                  />
                )}

                {customersTab === 'followups' && (
                  <AdminCrmFollowUpsView
                    tasks={crmTasks}
                    customers={crmCustomers}
                    teamNames={crmTeamNames.length ? crmTeamNames : team.map((t) => t.name)}
                    loading={crmLoading}
                    onCreated={(task) => setCrmTasks((prev) => [task, ...prev])}
                    onUpdated={(task) =>
                      setCrmTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)))
                    }
                    onDeleted={(taskId) =>
                      setCrmTasks((prev) => prev.filter((t) => t.id !== taskId))
                    }
                    onOpenCustomer={(id) => setCrmDrawerCustomerId(id)}
                    onFlash={flashSaved}
                  />
                )}
              </div>
            )}

            {/* ================= 6. MARKETING (5 SECTIONS) ================= */}
            {section === 'marketing' && (
              <div className="space-y-5">
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {(
                    [
                      { id: 'discounts', label: 'A. Discounts & promo codes' },
                      { id: 'campaigns', label: 'B. Campaigns' },
                      { id: 'email', label: 'C. Email campaigns' },
                      { id: 'abandoned', label: 'D. Abandoned carts' },
                      { id: 'ads', label: 'E. Ad tracking' },
                      {
                        id: 'exit_popup',
                        label: `F. Newsletter & Exit Popup${
                          newsletterSubscribers.length > 0 ? ` (${newsletterSubscribers.length})` : ''
                        }`,
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setMktTab(t.id)}
                      className={`h-9 px-3.5 text-xs font-bold whitespace-nowrap border ${
                        mktTab === t.id
                          ? 'bg-neutral-950 text-white border-neutral-950'
                          : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {mktTab === 'discounts' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!dcCode.trim()) return;
                        const upper = dcCode.trim().toUpperCase();
                        onAddDiscount({
                          id: `dc-${Date.now()}`,
                          code: upper,
                          type: dcType,
                          value: Number(dcValue) || 10,
                          minOrder: Number(dcMin) || 0,
                          usageLimit: Number(dcLimit) || 100,
                          usedCount: 0,
                          startDate: dcStart,
                          expiresAt: dcExpiry,
                          appliesTo: dcApplies,
                          active: true,
                        });
                        if (dcType === 'percent') {
                          onUpdateSettings({
                            promoCode: upper,
                            promoDiscountPercent: Number(dcValue) || 10,
                          });
                        }
                        setDcCode('');
                        flashSaved(`Discount ${upper} created`);
                      }}
                      className="lg:col-span-4 bg-white border border-neutral-200 p-5 space-y-3"
                    >
                      <h3 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Create discount code
                      </h3>
                      <input
                        required
                        type="text"
                        value={dcCode}
                        onChange={(e) => setDcCode(e.target.value.toUpperCase())}
                        placeholder="CODE (e.g. SAVE20)"
                        className="w-full h-10 px-3 border border-neutral-300 text-sm uppercase font-mono"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={dcType}
                          onChange={(e) => setDcType(e.target.value as 'percent' | 'fixed')}
                          className="h-10 px-2 border border-neutral-300 text-xs bg-white"
                        >
                          <option value="percent">Percentage (%)</option>
                          <option value="fixed">Fixed amount</option>
                        </select>
                        <input
                          type="number"
                          min="1"
                          value={dcValue}
                          onChange={(e) => setDcValue(e.target.value)}
                          placeholder="Value"
                          className="h-10 px-3 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min="0"
                          value={dcMin}
                          onChange={(e) => setDcMin(e.target.value)}
                          placeholder="Min purchase"
                          className="h-10 px-3 border border-neutral-300 text-sm"
                        />
                        <input
                          type="number"
                          min="1"
                          value={dcLimit}
                          onChange={(e) => setDcLimit(e.target.value)}
                          placeholder="Usage limit"
                          className="h-10 px-3 border border-neutral-300 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={dcStart}
                          onChange={(e) => setDcStart(e.target.value)}
                          className="h-10 px-2 border border-neutral-300 text-xs"
                        />
                        <input
                          type="date"
                          value={dcExpiry}
                          onChange={(e) => setDcExpiry(e.target.value)}
                          className="h-10 px-2 border border-neutral-300 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={dcApplies}
                        onChange={(e) => setDcApplies(e.target.value)}
                        placeholder="Applies to (e.g. All products)"
                        className="w-full h-10 px-3 border border-neutral-300 text-xs"
                      />
                      <button
                        type="submit"
                        className="w-full h-10 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
                      >
                        Add discount code
                      </button>
                    </form>

                    <div className="lg:col-span-8 bg-white border border-neutral-200 divide-y divide-neutral-200">
                      {discounts.map((dc) => (
                        <div key={dc.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-mono font-extrabold text-sm text-neutral-950">
                              {dc.code}{' '}
                              <span className="font-sans text-xs font-semibold text-[#018849] ml-1">
                                {dc.type === 'percent'
                                  ? `${dc.value}% off`
                                  : `${formatMoney(dc.value, settings.currency)} off`}
                              </span>
                            </p>
                            <p className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
                              {dc.appliesTo ?? 'All products'} · Min {formatMoney(dc.minOrder, settings.currency)} · {dc.usedCount}/{dc.usageLimit} used · Ends {dc.expiresAt}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => onToggleDiscount(dc.id)}
                              className={`px-2.5 py-1 text-[11px] font-bold border ${
                                dc.active
                                  ? 'bg-[#e6f4ec] text-[#0c5d37] border-[#cde8d8]'
                                  : 'bg-neutral-100 text-neutral-500 border-neutral-200'
                              }`}
                            >
                              {dc.active ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDiscount(dc.id)}
                              className="text-neutral-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {mktTab === 'campaigns' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!cmpName.trim()) return;
                        onAddCampaign({
                          id: `cmp-${Date.now()}`,
                          name: cmpName.trim(),
                          description: cmpDesc.trim(),
                          channel: cmpChannel,
                          status: 'Live',
                          startDate: cmpStart,
                          endDate: cmpEnd,
                          bannerText: cmpBanner.trim() || undefined,
                          utmSource: cmpUtmSource.trim() || cmpChannel.toLowerCase(),
                          utmCampaign:
                            cmpUtmCampaign.trim() ||
                            cmpName.trim().toLowerCase().replace(/\s+/g, '-'),
                          clicks: 0,
                          orders: 0,
                          revenue: 0,
                        });
                        setCmpName('');
                        setCmpDesc('');
                        setCmpBanner('');
                        setCmpUtmCampaign('');
                        flashSaved('Campaign created');
                      }}
                      className="lg:col-span-4 bg-white border border-neutral-200 p-5 space-y-3"
                    >
                      <h3 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        New campaign
                      </h3>
                      <input
                        required
                        type="text"
                        value={cmpName}
                        onChange={(e) => setCmpName(e.target.value)}
                        placeholder="Campaign name"
                        className="w-full h-10 px-3 border border-neutral-300 text-sm"
                      />
                      <textarea
                        rows={2}
                        value={cmpDesc}
                        onChange={(e) => setCmpDesc(e.target.value)}
                        placeholder="Campaign description"
                        className="w-full p-2.5 border border-neutral-300 text-xs"
                      />
                      <select
                        value={cmpChannel}
                        onChange={(e) => setCmpChannel(e.target.value as MarketingCampaign['channel'])}
                        className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white"
                      >
                        <option>Instagram</option>
                        <option>TikTok</option>
                        <option>Facebook</option>
                        <option>Google Ads</option>
                        <option>Email</option>
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={cmpStart}
                          onChange={(e) => setCmpStart(e.target.value)}
                          className="h-9 px-2 border border-neutral-300 text-xs"
                        />
                        <input
                          type="date"
                          value={cmpEnd}
                          onChange={(e) => setCmpEnd(e.target.value)}
                          className="h-9 px-2 border border-neutral-300 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={cmpBanner}
                        onChange={(e) => setCmpBanner(e.target.value)}
                        placeholder="Promo banner text (optional)"
                        className="w-full h-9 px-3 border border-neutral-300 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={cmpUtmSource}
                          onChange={(e) => setCmpUtmSource(e.target.value)}
                          placeholder="utm_source"
                          className="h-9 px-2.5 border border-neutral-300 text-xs"
                        />
                        <input
                          type="text"
                          value={cmpUtmCampaign}
                          onChange={(e) => setCmpUtmCampaign(e.target.value)}
                          placeholder="utm_campaign"
                          className="h-9 px-2.5 border border-neutral-300 text-xs"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full h-10 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
                      >
                        Launch campaign
                      </button>
                    </form>

                    <div className="lg:col-span-8 bg-white border border-neutral-200 overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-neutral-50 text-[11px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                          <tr>
                            <th className="px-4 py-3">Campaign</th>
                            <th className="px-4 py-3">Channel</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Clicks</th>
                            <th className="px-4 py-3">Revenue</th>
                            <th className="px-4 py-3" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200">
                          {campaigns.map((c) => (
                            <tr key={c.id}>
                              <td className="px-4 py-3">
                                <p className="font-bold text-neutral-950">{c.name}</p>
                                <p className="text-[11px] text-neutral-500">
                                  {c.startDate ?? ''} {c.endDate ? `→ ${c.endDate}` : ''}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs">{c.channel}</td>
                              <td className="px-4 py-3">
                                <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-neutral-100">
                                  {c.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 tabular-nums">{c.clicks.toLocaleString()}</td>
                              <td className="px-4 py-3 font-bold tabular-nums">
                                {formatMoney(c.revenue, settings.currency)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => onDeleteCampaign(c.id)}
                                  className="text-neutral-400 hover:text-rose-600"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {mktTab === 'email' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!emSubject.trim()) return;
                        onSendBroadcast({
                          id: `em-${Date.now()}`,
                          subject: emSubject.trim(),
                          body: emBody.trim() || undefined,
                          audience: emAudience,
                          sentAt: 'Just now',
                          recipients:
                            emAudience === 'VIP Customers'
                              ? users.filter((u) => u.tier === 'VIP').length
                              : emAudience === 'Abandoned Carts'
                                ? abandonedCarts.length
                                : users.length + newsletterSubscribers.filter((s) => s.status === 'Active').length,
                          openRate: 'Sending…',
                        });
                        setEmSubject('');
                        setEmBody('');
                        flashSaved('Email broadcast submitted');
                      }}
                      className="lg:col-span-5 bg-white border border-neutral-200 p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-extrabold uppercase tracking-[0.06em] inline-flex items-center gap-2">
                          <Mail className="w-4 h-4" />
                          Send promotional email
                        </h3>
                        <button
                          type="button"
                          onClick={() => setSection('emails')}
                          className="text-[11px] font-bold text-[#018849] hover:underline whitespace-nowrap"
                        >
                          Open Email Studio →
                        </button>
                      </div>
                      <input
                        required
                        type="text"
                        value={emSubject}
                        onChange={(e) => setEmSubject(e.target.value)}
                        placeholder="Subject line"
                        className="w-full h-10 px-3 border border-neutral-300 text-sm"
                      />
                      <textarea
                        rows={4}
                        value={emBody}
                        onChange={(e) => setEmBody(e.target.value)}
                        placeholder="Write your message to subscribers (plain text, line breaks preserved)..."
                        className="w-full p-3 border border-neutral-300 text-sm resize-y"
                      />
                      <select
                        value={emAudience}
                        onChange={(e) => setEmAudience(e.target.value as EmailBroadcast['audience'])}
                        className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white"
                      >
                        <option>All Subscribers</option>
                        <option>VIP Customers</option>
                        <option>Abandoned Carts</option>
                      </select>
                      <button
                        type="submit"
                        className="w-full h-10 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em]"
                      >
                        Send broadcast
                      </button>
                    </form>

                    <div className="lg:col-span-7 bg-white border border-neutral-200 divide-y divide-neutral-200">
                      {broadcasts.map((b) => (
                        <div key={b.id} className="p-4 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-bold text-sm text-neutral-950">{b.subject}</p>
                            <p className="text-[11px] text-neutral-500 mt-0.5">
                              {b.audience} · {b.recipients.toLocaleString()} recipients · {b.sentAt}
                              {b.deliveryProvider === 'unconfigured' ? ' · Email key needed' : ''}
                            </p>
                          </div>
                          <span className="text-xs font-extrabold text-[#018849] tabular-nums whitespace-nowrap">
                            {typeof b.sentCount === 'number' && b.deliveryProvider === 'resend'
                              ? `${b.sentCount}/${b.recipients} sent${b.failedCount ? ` (${b.failedCount} failed)` : ''}`
                              : b.openRate}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {mktTab === 'abandoned' && (
                  <div className="bg-white border border-neutral-200 divide-y divide-neutral-200">
                    {abandonedCarts.map((cart) => (
                      <div key={cart.id} className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="font-bold text-sm text-neutral-950">
                            {cart.customerName}{' '}
                            <span className="text-xs font-normal text-neutral-500">
                              ({cart.email})
                            </span>
                          </p>
                          <p className="text-xs text-neutral-600 mt-0.5">{cart.itemsSummary}</p>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            Left {cart.leftAt} ·{' '}
                            <span className="font-bold text-neutral-800 tabular-nums">
                              {formatMoney(cart.value, settings.currency)}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={cart.reminded}
                          onClick={() => {
                            onRemindAbandonedCart(cart.id);
                            flashSaved(`Reminder sent to ${cart.customerName}`);
                          }}
                          className={`h-9 px-4 text-xs font-bold uppercase tracking-[0.04em] ${
                            cart.reminded
                              ? 'bg-neutral-100 text-neutral-500 cursor-default'
                              : 'bg-neutral-950 text-white hover:bg-neutral-800'
                          }`}
                        >
                          {cart.reminded ? 'Reminder sent' : 'Send reminder'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {mktTab === 'ads' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                    <div className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
                      <h3 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Ad tracking pixels
                      </h3>
                      <label className="block">
                        <span className="text-xs font-bold text-neutral-700">Meta Pixel ID</span>
                        <input
                          type="text"
                          value={settings.metaPixelId}
                          onChange={(e) => onUpdateSettings({ metaPixelId: e.target.value })}
                          placeholder="e.g. 123456789012345"
                          className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold text-neutral-700">Google Analytics (GA4) ID</span>
                        <input
                          type="text"
                          value={settings.googleAnalyticsId}
                          onChange={(e) => onUpdateSettings({ googleAnalyticsId: e.target.value })}
                          placeholder="e.g. G-XXXXXXXXXX"
                          className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-bold text-neutral-700">Google Ads Conversion ID</span>
                        <input
                          type="text"
                          value={settings.googleAdsId}
                          onChange={(e) => onUpdateSettings({ googleAdsId: e.target.value })}
                          placeholder="e.g. AW-123456789"
                          className="mt-1 w-full h-10 px-3 border border-neutral-300 text-sm font-mono"
                        />
                      </label>
                    </div>

                    <div className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
                      <h3 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        UTM campaign link builder
                      </h3>
                      <input
                        type="text"
                        value={utmBase}
                        onChange={(e) => setUtmBase(e.target.value)}
                        className="w-full h-10 px-3 border border-neutral-300 text-xs"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={utmSource}
                          onChange={(e) => setUtmSource(e.target.value)}
                          placeholder="source"
                          className="h-9 px-2.5 border border-neutral-300 text-xs"
                        />
                        <input
                          type="text"
                          value={utmMedium}
                          onChange={(e) => setUtmMedium(e.target.value)}
                          placeholder="medium"
                          className="h-9 px-2.5 border border-neutral-300 text-xs"
                        />
                        <input
                          type="text"
                          value={utmCampaign}
                          onChange={(e) => setUtmCampaign(e.target.value)}
                          placeholder="campaign"
                          className="h-9 px-2.5 border border-neutral-300 text-xs"
                        />
                      </div>
                      <div className="p-3 bg-neutral-50 border border-neutral-200 text-[11px] font-mono break-all text-neutral-700">
                        {generatedUtmUrl}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            navigator.clipboard.writeText(generatedUtmUrl);
                          } catch {}
                          setCopiedUtm(true);
                          window.setTimeout(() => setCopiedUtm(false), 1600);
                        }}
                        className="h-9 px-4 bg-neutral-950 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        {copiedUtm ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedUtm ? 'Copied' : 'Copy UTM link'}
                      </button>
                    </div>
                  </div>
                )}

                {mktTab === 'exit_popup' && (
                  <AdminExitPopupNewsletter
                    config={exitPopupConfig}
                    subscribers={newsletterSubscribers}
                    footerNewsletterEnabled={footerConfig?.newsletter?.enabled ?? true}
                    onSaveConfig={onSaveExitPopupConfig}
                    onAddSubscriber={onAddNewsletterSubscriber}
                    onToggleSubscriberStatus={onToggleNewsletterSubscriber}
                    onDeleteSubscriber={onDeleteNewsletterSubscriber}
                    onOpenFooterNewsletter={() => setSection('pages')}
                    flashSaved={flashSaved}
                  />
                )}
              </div>
            )}

            {/* ================= 7. ANALYTICS ================= */}
            {section === 'analytics' && (() => {
              const visitorsCount = safeAnalytics.visitors;
              const pageViewsCount = safeAnalytics.pageViews;
              const productClicksCount = safeAnalytics.productClicks;
              const addToBagCount = safeAnalytics.addToBagClicks;
              const checkoutStartsCount = safeAnalytics.checkoutStarts;
              const searchCount = safeAnalytics.searchCount;
              const totalClicks = productClicksCount + addToBagCount + checkoutStartsCount + searchCount;
              const purchasedCount = liveOrders.length;
              const visitorDivisor = Math.max(1, visitorsCount);
              const pageViewDivisor = Math.max(1, pageViewsCount);
              const convRate = visitorsCount > 0 ? ((purchasedCount / visitorsCount) * 100).toFixed(1) : '0.0';
              const ctrRate = pageViewsCount > 0 ? ((productClicksCount / pageViewsCount) * 100).toFixed(1) : '0.0';

              const funnelSteps = [
                {
                  label: 'Store visitors',
                  value: visitorsCount,
                  pct: visitorsCount > 0 ? 100 : 0,
                  color: 'bg-neutral-950',
                },
                {
                  label: 'Product clicks / views',
                  value: productClicksCount,
                  pct: visitorsCount > 0 ? Math.min(100, Math.round((productClicksCount / visitorDivisor) * 100)) : 0,
                  color: 'bg-neutral-700',
                },
                {
                  label: 'Add to bag clicks',
                  value: addToBagCount,
                  pct: visitorsCount > 0 ? Math.min(100, Math.round((addToBagCount / visitorDivisor) * 100)) : 0,
                  color: 'bg-[#018849]',
                },
                {
                  label: 'Checkout started',
                  value: checkoutStartsCount,
                  pct: visitorsCount > 0 ? Math.min(100, Math.round((checkoutStartsCount / visitorDivisor) * 100)) : 0,
                  color: 'bg-amber-600',
                },
                {
                  label: 'Purchased',
                  value: purchasedCount,
                  pct: visitorsCount > 0 && purchasedCount > 0
                    ? Math.min(100, Math.max(1, Math.round((purchasedCount / visitorDivisor) * 100)))
                    : 0,
                  color: 'bg-sky-700',
                },
              ];

              const sourceEntries = Object.entries(safeAnalytics.sources ?? {});
              const trafficSources = sourceEntries
                .map(([source, data]) => ({
                  source,
                  visitors: data.visitors,
                  clicks: data.clicks,
                  ctr: data.visitors > 0 ? `${((data.clicks / data.visitors) * 100).toFixed(0)}%` : '0%',
                }))
                .sort((a, b) => b.visitors - a.visitors);

              const topClickedProducts = products
                .map((p) => ({
                  product: p,
                  clicks: safeAnalytics.productClickMap[p.id] ?? 0,
                }))
                .sort((a, b) => b.clicks - a.clicks)
                .slice(0, 6);
              const maxProdClick = Math.max(1, ...topClickedProducts.map((x) => x.clicks));

              const devCounts = safeAnalytics.devices ?? { mobile: 0, desktop: 0, tablet: 0 };
              const devTotal = devCounts.mobile + devCounts.desktop + devCounts.tablet;
              const deviceRows = [
                {
                  label: 'Mobile',
                  count: devCounts.mobile,
                  pct: devTotal > 0 ? Math.round((devCounts.mobile / devTotal) * 100) : 0,
                  icon: Smartphone,
                },
                {
                  label: 'Desktop',
                  count: devCounts.desktop,
                  pct: devTotal > 0 ? Math.round((devCounts.desktop / devTotal) * 100) : 0,
                  icon: Monitor,
                },
                {
                  label: 'Tablet',
                  count: devCounts.tablet,
                  pct: devTotal > 0 ? Math.round((devCounts.tablet / devTotal) * 100) : 0,
                  icon: Tablet,
                },
              ];

              return (
                <div className="space-y-6">
                  {/* Live Telemetry Banner */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-neutral-200 px-4 py-3">
                    <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                      Real-Time Storefront Telemetry ({dbEngine === 'supabase' ? 'Supabase' : 'Server Store'})
                    </p>
                    <p className="text-[11px] font-semibold text-neutral-500">
                      Tracked live from real customer visits, searches, bag additions, and orders
                    </p>
                  </div>

                  {/* Visitors, Views & Clicks Row */}
                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                    <div className="bg-white border border-neutral-200 p-4">
                      <div className="flex items-center justify-between text-neutral-500">
                        <span className="text-[11px] font-bold">Visitors</span>
                        <Users className="w-3.5 h-3.5" />
                      </div>
                      <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                        {visitorsCount.toLocaleString()}
                      </p>
                      <p className="text-[10px] font-semibold text-[#018849] mt-0.5">Unique sessions</p>
                    </div>
                    <div className="bg-white border border-neutral-200 p-4">
                      <div className="flex items-center justify-between text-neutral-500">
                        <span className="text-[11px] font-bold">Page views</span>
                        <Eye className="w-3.5 h-3.5" />
                      </div>
                      <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                        {pageViewsCount.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        {(pageViewsCount / visitorDivisor).toFixed(1)} views / visit
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 p-4">
                      <div className="flex items-center justify-between text-neutral-500">
                        <span className="text-[11px] font-bold">Total clicks</span>
                        <MousePointerClick className="w-3.5 h-3.5" />
                      </div>
                      <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                        {totalClicks.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        {pageViewDivisor > 0 ? ctrRate : '0.0'}% product CTR
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 p-4">
                      <div className="flex items-center justify-between text-neutral-500">
                        <span className="text-[11px] font-bold">Add to bag</span>
                        <ShoppingCart className="w-3.5 h-3.5" />
                      </div>
                      <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                        {addToBagCount.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        {visitorsCount > 0 ? ((addToBagCount / visitorDivisor) * 100).toFixed(1) : '0.0'}% of visitors
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 p-4">
                      <div className="flex items-center justify-between text-neutral-500">
                        <span className="text-[11px] font-bold">Conversion</span>
                        <TrendingUp className="w-3.5 h-3.5" />
                      </div>
                      <p className="mt-1.5 text-2xl font-extrabold tabular-nums">{convRate}%</p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        {purchasedCount} completed {purchasedCount === 1 ? 'order' : 'orders'}
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 p-4">
                      <div className="flex items-center justify-between text-neutral-500">
                        <span className="text-[11px] font-bold">Searches</span>
                        <Search className="w-3.5 h-3.5" />
                      </div>
                      <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                        {searchCount.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Camera className="w-3 h-3" />
                          {(safeAnalytics.imageSearchCount ?? 0).toLocaleString()} image searches
                          {!geminiConfigured && ' (key needed)'}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Sales Revenue Row */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="bg-white border border-neutral-200 p-4 sm:p-5">
                      <p className="text-xs font-semibold text-neutral-500">Total revenue</p>
                      <p className="mt-1 text-2xl font-extrabold tabular-nums">
                        {formatCompactMoney(totalRevenueUsd, settings.currency)}
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 p-4 sm:p-5">
                      <p className="text-xs font-semibold text-neutral-500">Net sales</p>
                      <p className="mt-1 text-2xl font-extrabold tabular-nums">
                        {formatCompactMoney(Math.max(0, totalRevenueUsd - refundedUsd), settings.currency)}
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 p-4 sm:p-5">
                      <p className="text-xs font-semibold text-neutral-500">Refunds</p>
                      <p className="mt-1 text-2xl font-extrabold tabular-nums">
                        {formatMoney(refundedUsd, settings.currency)}
                      </p>
                    </div>
                    <div className="bg-white border border-neutral-200 p-4 sm:p-5">
                      <p className="text-xs font-semibold text-neutral-500">Checkout starts</p>
                      <p className="mt-1 text-2xl font-extrabold tabular-nums">
                        {checkoutStartsCount.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Revenue & Orders Trend Chart */}
                  {(() => {
                    const trendMap = new Map<string, { label: string; revenue: number; orders: number }>();
                    liveOrders.forEach((o) => {
                      const key = o.placedAt || 'Recent';
                      const curr = trendMap.get(key) ?? { label: key, revenue: 0, orders: 0 };
                      curr.revenue += o.total;
                      curr.orders += 1;
                      trendMap.set(key, curr);
                    });
                    const points = Array.from(trendMap.values()).slice(-10);
                    const maxRev = Math.max(1, ...points.map((p) => p.revenue));
                    return (
                      <div className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                            Revenue &amp; orders trend
                          </h2>
                          <span className="text-xs font-semibold text-neutral-500 tabular-nums">
                            {liveOrders.length} active {liveOrders.length === 1 ? 'order' : 'orders'}
                          </span>
                        </div>
                        {points.length === 0 ? (
                          <p className="text-xs text-neutral-500 py-8 text-center">
                            Order revenue trends will appear here as orders are placed.
                          </p>
                        ) : (
                          <div className="flex items-end gap-2 sm:gap-3 h-40 pt-4">
                            {points.map((pt) => {
                              const heightPct = Math.max(6, Math.round((pt.revenue / maxRev) * 100));
                              return (
                                <div key={pt.label} className="flex-1 min-w-0 flex flex-col items-center gap-1.5 h-full justify-end">
                                  <span className="text-[10px] font-bold text-neutral-700 tabular-nums truncate max-w-full">
                                    {formatCompactMoney(pt.revenue, settings.currency)}
                                  </span>
                                  <div
                                    className="w-full bg-neutral-950 hover:bg-[#018849] transition-colors"
                                    style={{ height: `${heightPct}%` }}
                                    title={`${pt.label}: ${formatMoney(pt.revenue, settings.currency)} (${pt.orders} order${pt.orders === 1 ? '' : 's'})`}
                                  />
                                  <span className="text-[10px] text-neutral-500 truncate max-w-full">
                                    {pt.label}
                                  </span>
                                  <span className="text-[9px] text-neutral-400 tabular-nums -mt-1">
                                    {pt.orders} ord
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Conversion Funnel & Traffic Sources */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Visitor &amp; conversion funnel
                      </h2>
                      <div className="space-y-3.5">
                        {funnelSteps.map((step) => (
                          <div key={step.label} className="space-y-1">
                            <div className="flex justify-between text-xs font-semibold">
                              <span>{step.label}</span>
                              <span className="tabular-nums text-neutral-700">
                                {step.value.toLocaleString()} ({step.pct}%)
                              </span>
                            </div>
                            <div className="h-2.5 bg-neutral-100 w-full">
                              <div
                                className={`h-full transition-all ${step.color}`}
                                style={{ width: `${step.pct > 0 ? Math.max(4, step.pct) : 0}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Traffic sources
                      </h2>
                      {trafficSources.length === 0 ? (
                        <p className="text-xs text-neutral-500">
                          No referrer sessions recorded yet. Live visits will populate referrer channels automatically.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead className="text-[10px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                              <tr>
                                <th className="pb-2">Source</th>
                                <th className="pb-2 text-right">Visitors</th>
                                <th className="pb-2 text-right">Product Clicks</th>
                                <th className="pb-2 text-right">Click Rate</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100">
                              {trafficSources.map((ts) => (
                                <tr key={ts.source}>
                                  <td className="py-2.5 font-bold text-neutral-950">{ts.source}</td>
                                  <td className="py-2.5 text-right tabular-nums text-neutral-700">
                                    {ts.visitors.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 text-right tabular-nums text-neutral-700">
                                    {ts.clicks.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 text-right tabular-nums font-bold text-[#018849]">
                                    {ts.ctr}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Top Clicked Products & Device Breakdown */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Top clicked products
                      </h2>
                      <div className="space-y-3">
                        {topClickedProducts.map(({ product, clicks }) => (
                          <div key={product.id} className="flex items-center gap-3">
                            <div className="w-10 h-12 bg-neutral-100 shrink-0 overflow-hidden">
                              <SmartImage
                                crop={product.image}
                                alt={product.title}
                                className="w-full h-full"
                              />
                            </div>
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex justify-between gap-2 text-xs">
                                <span className="font-bold text-neutral-950 truncate">
                                  {product.title}
                                </span>
                                <span className="font-extrabold tabular-nums text-neutral-700 shrink-0">
                                  {clicks.toLocaleString()} {clicks === 1 ? 'click' : 'clicks'}
                                </span>
                              </div>
                              <div className="h-1.5 bg-neutral-100 w-full">
                                <div
                                  className="h-full bg-neutral-950"
                                  style={{ width: `${clicks > 0 ? Math.max(6, (clicks / maxProdClick) * 100) : 0}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-5 bg-white border border-neutral-200 p-5 sm:p-6 space-y-5">
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em]">
                        Devices &amp; campaigns
                      </h2>
                      <div className="space-y-3 text-xs">
                        {deviceRows.map(({ label, count, pct, icon: Icon }) => (
                          <div key={label} className="space-y-1">
                            <div className="flex items-center justify-between font-semibold">
                              <span className="inline-flex items-center gap-1.5">
                                <Icon className="w-3.5 h-3.5 text-neutral-600" />
                                {label}
                              </span>
                              <span className="tabular-nums font-bold">
                                {count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 bg-neutral-100">
                              <div className="h-full bg-neutral-950" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="pt-4 border-t border-neutral-200 space-y-2.5">
                        <p className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-neutral-500">
                          Campaign revenue
                        </p>
                        {campaigns.length === 0 ? (
                          <p className="text-xs text-neutral-500">
                            No marketing campaigns launched yet.
                          </p>
                        ) : (
                          campaigns.map((c) => {
                            const maxRev = Math.max(1, ...campaigns.map((x) => x.revenue));
                            return (
                              <div key={c.id} className="space-y-1 text-xs">
                                <div className="flex justify-between font-semibold">
                                  <span className="truncate">{c.channel} — {c.name}</span>
                                  <span className="tabular-nums shrink-0 ml-2">
                                    {formatMoney(c.revenue, settings.currency)}
                                  </span>
                                </div>
                                <div className="h-1.5 bg-neutral-100 w-full">
                                  <div
                                    className="h-full bg-[#018849]"
                                    style={{ width: `${c.revenue > 0 ? Math.max(5, (c.revenue / maxRev) * 100) : 0}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ================= 7B. BLOG & SEO ================= */}
            {section === 'blog' && (
              <AdminBlogCms
                posts={blogPosts}
                categories={blogCategories}
                products={products}
                collections={collections}
                onAddCategory={onAddBlogCategory}
                onDeleteCategory={onDeleteBlogCategory}
                onAddPost={onAddBlogPost}
                onUpdatePost={onUpdateBlogPost}
                onDeletePost={onDeleteBlogPost}
                onPreviewBlog={onPreviewBlog}
                flashSaved={flashSaved}
              />
            )}

            {/* ================= 7C. PAGES, TOP BAR & FOOTER ================= */}
            {section === 'pages' && (
              <AdminPagesFooterCms
                topUtilityBar={topUtilityBar}
                footerConfig={footerConfig}
                storePages={storePages}
                onUpdateTopUtilityBar={onUpdateTopUtilityBar}
                onUpdateFooterConfig={onUpdateFooterConfig}
                onAddStorePage={onAddStorePage}
                onUpdateStorePage={onUpdateStorePage}
                onDeleteStorePage={onDeleteStorePage}
                onPreviewPage={onPreviewPage}
                flashSaved={flashSaved}
              />
            )}

            {/* ================= 7D. EMAIL TEMPLATES STUDIO ================= */}
            {section === 'emails' && (
              <AdminEmailTemplatesEditor
                templates={emailTemplates}
                settings={settings}
                orders={orders}
                returns={returns}
                collections={collections}
                products={products}
                resendConfigured={resendConfigured}
                onUpdateTemplate={onUpdateEmailTemplate}
                onResetTemplate={onResetEmailTemplate}
                onDispatchesUpdated={onDispatchesUpdated}
                onSendTestEmail={onSendTestEmail}
                flashSaved={flashSaved}
              />
            )}

            {/* ================= 8. TEAM ================= */}
            {section === 'team' && (
              <AdminTeamPage
                team={team}
                activityLog={activityLog}
                onAddTeamMember={onAddTeamMember}
                onUpdateTeamMember={onUpdateTeamMember}
                onRequestRemoveMember={(member) =>
                  setConfirmState({
                    title: 'Remove team member?',
                    message: `Revoke admin access for ${member.name} (${member.email})?`,
                    confirmLabel: 'Remove',
                    destructive: true,
                    onConfirm: () => {
                      onRemoveTeamMember(member.id);
                      setConfirmState(null);
                    },
                  })
                }
                flashSaved={flashSaved}
              />
            )}

            {/* ================= 9. SETTINGS ================= */}
            {section === 'settings' && (
              <AdminSettingsPage
                settings={settings}
                dbEngine={dbEngine}
                resendConfigured={resendConfigured}
                onUpdateSettings={onUpdateSettings}
                onMigrateCatalog={onMigrateCatalog}
                flashSaved={flashSaved}
              />
            )}
          </main>
        </div>
      </div>

      {/* ================= PRODUCT CREATE / EDIT MODAL ================= */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setProductModalOpen(false)}
        >
          <form
            onSubmit={handleProductSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <h2 className="text-base font-extrabold uppercase tracking-[0.06em]">
                {editingProductId ? 'Edit Product' : 'Add Product'}
              </h2>
              <button type="button" onClick={() => setProductModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <label className="sm:col-span-2 block">
                <span className="text-xs font-bold text-neutral-700">Product name</span>
                <input
                  required
                  type="text"
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="text-xs font-bold text-neutral-700">Description</span>
                <textarea
                  rows={2}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="mt-1 w-full p-2.5 border border-neutral-300 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Brand</span>
                <input
                  type="text"
                  value={pBrand}
                  onChange={(e) => setPBrand(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">SKU</span>
                <input
                  type="text"
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Department</span>
                <select
                  value={pDept}
                  onChange={(e) => setPDept(e.target.value as Department)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white"
                >
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Category</span>
                <select
                  value={pCat}
                  onChange={(e) => setPCat(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                  {pCat && !categories.some((c) => c.name === pCat) && (
                    <option value={pCat}>{pCat}</option>
                  )}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Sale / Current Price</span>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Regular / Original Price</span>
                <input
                  type="number"
                  step="0.01"
                  value={pOriginalPrice}
                  onChange={(e) => setPOriginalPrice(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Stock quantity</span>
                <input
                  required
                  type="number"
                  min="0"
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Weight (kg)</span>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={pWeight}
                  onChange={(e) => setPWeight(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Collection</span>
                <select
                  value={pCollection}
                  onChange={(e) => setPCollection(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white"
                >
                  <option value="">None</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Status</span>
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value as ProductStatus)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white"
                >
                  <option>Published</option>
                  <option>Draft</option>
                  <option>Archived</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Colour</span>
                <input
                  type="text"
                  value={pColor}
                  onChange={(e) => setPColor(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-neutral-700">Sizes (comma separated)</span>
                <input
                  type="text"
                  value={pSizes}
                  onChange={(e) => setPSizes(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300"
                />
              </label>

              {/* Variant Stock Matrix (Colour x Size) */}
              {(() => {
                const matrixSizes = pSizes.split(',').map((s) => s.trim()).filter(Boolean);
                const sizesList = matrixSizes.length > 0 ? matrixSizes : ['S', 'M', 'L'];
                const editingProd = editingProductId
                  ? products.find((item) => item.id === editingProductId)
                  : undefined;
                const matrixColours =
                  editingProd && editingProd.colourways.length > 0
                    ? editingProd.colourways
                    : [{ id: 'new-c1', name: (pColor.trim() || 'Black').toUpperCase() }];

                return (
                  <div className="sm:col-span-2 border border-neutral-200 bg-neutral-50 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                          Variant Stock Matrix (Colour × Size)
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          Track stock per size &amp; colour. Set to 0 for Out of stock or 1–3 for low-stock warnings.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          value={pBulkStock}
                          onChange={(e) => setPBulkStock(e.target.value)}
                          aria-label="Bulk stock value"
                          className="w-16 h-8 px-2 border border-neutral-300 bg-white text-xs font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const bulk = Math.max(0, Math.floor(Number(pBulkStock) || 0));
                            const next: Record<string, number> = { ...pVariantStock };
                            matrixColours.forEach((cw) => {
                              sizesList.forEach((sz) => {
                                next[makeVariantKey(cw.id, sz)] = bulk;
                              });
                            });
                            setPVariantStock(next);
                            setPStock(String(bulk * matrixColours.length * sizesList.length));
                          }}
                          className="h-8 px-2.5 border border-neutral-950 bg-white hover:bg-neutral-950 hover:text-white text-[11px] font-bold transition-colors"
                        >
                          Set all
                        </button>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="text-[10px] uppercase tracking-[0.05em] text-neutral-500 border-b border-neutral-200">
                            <th className="py-1.5 pr-3 text-left font-bold">Colour</th>
                            {sizesList.map((sz) => (
                              <th key={sz} className="py-1.5 px-1.5 text-center font-bold whitespace-nowrap">
                                {sz}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200">
                          {matrixColours.map((cw) => (
                            <tr key={cw.id}>
                              <td className="py-2 pr-3 font-bold text-neutral-800 whitespace-nowrap">
                                {cw.name}
                              </td>
                              {sizesList.map((sz) => {
                                const key = makeVariantKey(cw.id, sz);
                                const val =
                                  typeof pVariantStock[key] === 'number' ? pVariantStock[key] : 0;
                                return (
                                  <td key={sz} className="py-1.5 px-1">
                                    <input
                                      type="number"
                                      min="0"
                                      value={val}
                                      onChange={(e) => {
                                        const qty = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                        setPVariantStock((prev) => {
                                          const next = { ...prev, [key]: qty };
                                          let sum = 0;
                                          matrixColours.forEach((c) => {
                                            sizesList.forEach((s) => {
                                              const k = makeVariantKey(c.id, s);
                                              sum += typeof next[k] === 'number' ? next[k] : 0;
                                            });
                                          });
                                          setPStock(String(sum));
                                          return next;
                                        });
                                      }}
                                      aria-label={`${cw.name} size ${sz} stock`}
                                      className={`w-14 h-8 px-1.5 text-center border text-xs font-bold tabular-nums mx-auto block ${
                                        val === 0
                                          ? 'border-rose-300 bg-rose-50 text-rose-700'
                                          : val <= 3
                                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                                            : 'border-neutral-300 bg-white text-neutral-900'
                                      }`}
                                    />
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
              <label className="sm:col-span-2 block">
                <span className="text-xs font-bold text-neutral-700">Tags (comma separated)</span>
                <input
                  type="text"
                  value={pTags}
                  onChange={(e) => setPTags(e.target.value)}
                  placeholder="oversized, winter, bestselling"
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 text-xs"
                />
              </label>
              <ProductImageUploader
                photos={pPhotos}
                minPhotos={minPhotosRequired}
                error={pPhotoError}
                onChange={(next) => {
                  setPPhotos(next);
                  if (next.length >= minPhotosRequired) setPPhotoError(null);
                }}
              />
              <ProductVideoUploader
                videoUrl={pVideoUrl}
                startSec={pVideoStart}
                endSec={pVideoEnd}
                maxRecommendedSec={settings.videoMaxDurationSec ?? 7}
                onChange={({ videoUrl, startSec, endSec }) => {
                  setPVideoUrl(videoUrl);
                  setPVideoStart(startSec);
                  setPVideoEnd(endSec);
                }}
              />
              <div className="sm:col-span-2 border border-neutral-200 p-3.5 bg-neutral-50/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-neutral-900" />
                    <p className="text-xs font-extrabold text-neutral-900">
                      Pre-Order &amp; Drop Countdown
                    </p>
                  </div>
                  {editingProductId && (() => {
                    const waiting = dropWaitlist.filter((w) => w.productId === editingProductId && !w.notified);
                    if (waiting.length === 0) return null;
                    return (
                      <button
                        type="button"
                        disabled={notifyingDropId === editingProductId}
                        onClick={async () => {
                          setNotifyingDropId(editingProductId);
                          try {
                            const res = await api.notifyDropWaitlist(editingProductId);
                            onDropWaitlistChange(res.dropWaitlist);
                            flashSaved(`Sent drop alerts to ${res.sentCount} subscribers`);
                          } catch (err) {
                            flashSaved(err instanceof Error ? err.message : 'Unable to send drop alerts');
                          } finally {
                            setNotifyingDropId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 bg-neutral-950 text-white px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                      >
                        <Bell className="w-3 h-3" />
                        {notifyingDropId === editingProductId
                          ? 'Sending...'
                          : `Notify ${waiting.length} waitlist`}
                      </button>
                    );
                  })()}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="flex items-center gap-2 font-bold text-neutral-900">
                    <input
                      type="checkbox"
                      checked={pIsPreOrder}
                      onChange={(e) => setPIsPreOrder(e.target.checked)}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    Mark as Pre-Order
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-neutral-600">Drop Date &amp; Time</span>
                    <input
                      type="datetime-local"
                      value={pDropDateIso}
                      onChange={(e) => setPDropDateIso(e.target.value)}
                      className="mt-1 w-full h-9 px-2 border border-neutral-300 bg-white text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase text-neutral-600">Countdown Label</span>
                    <input
                      type="text"
                      value={pDropLabel}
                      onChange={(e) => setPDropLabel(e.target.value)}
                      placeholder="Drops in / Closes in"
                      className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white text-xs"
                    />
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2 border border-neutral-200 p-3.5 bg-neutral-50/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-neutral-900">
                      Fits With / Complementary Products (Optional)
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      Pin pieces that pair well with this item in Bag, Mini-Bag &amp; Wishlist. Leave empty to auto-match by category &amp; size.
                    </p>
                  </div>
                  {pPairProductIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPPairProductIds([])}
                      className="text-[11px] font-bold text-neutral-600 hover:text-neutral-950 underline shrink-0"
                    >
                      Clear ({pPairProductIds.length})
                    </button>
                  )}
                </div>
                <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                  {products
                    .filter((cand) => cand.id !== editingProductId && cand.category !== pCat)
                    .sort((a, b) => (a.department === pDept ? -1 : b.department === pDept ? 1 : 0))
                    .map((cand) => {
                      const checked = pPairProductIds.includes(cand.id);
                      return (
                        <label
                          key={cand.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 border text-[11px] cursor-pointer transition-colors ${
                            checked
                              ? 'border-neutral-950 bg-neutral-950 text-white'
                              : 'border-neutral-200 bg-white text-neutral-800 hover:border-neutral-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setPPairProductIds((prev) =>
                                prev.includes(cand.id)
                                  ? prev.filter((id) => id !== cand.id)
                                  : [...prev, cand.id]
                              )
                            }
                            className="w-3.5 h-3.5 accent-neutral-950 shrink-0"
                          />
                          <span className="truncate flex-1 font-medium">{cand.title}</span>
                          <span
                            className={`text-[9px] uppercase shrink-0 ${
                              checked ? 'text-neutral-300' : 'text-neutral-400'
                            }`}
                          >
                            {cand.category.split(' ')[0]}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={pFeatured}
                  onChange={(e) => setPFeatured(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                Featured product
              </label>
              <label className="flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={pNew}
                  onChange={(e) => setPNew(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                New arrival
              </label>
            </div>
            <div className="flex justify-end gap-2.5 pt-3 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="h-10 px-5 border border-neutral-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-6 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em]"
              >
                {editingProductId ? 'Save Changes' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= COLLECTION PRODUCTS MODAL ================= */}
      {editingCollection && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setEditingCollectionId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <h2 className="text-base font-extrabold">{editingCollection.name} — Products</h2>
              <button type="button" onClick={() => setEditingCollectionId(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-neutral-200">
              {products.map((p) => {
                const linked = (editingCollection.productIds ?? []).includes(p.id);
                return (
                  <label key={p.id} className="py-2.5 flex items-center gap-3 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={linked}
                      onChange={() => {
                        const prev = editingCollection.productIds ?? [];
                        const next = linked ? prev.filter((id) => id !== p.id) : [...prev, p.id];
                        onUpdateCollection(editingCollection.id, { productIds: next });
                      }}
                      className="w-4 h-4 accent-neutral-950"
                    />
                    <span className="font-semibold text-neutral-900 truncate flex-1">{p.title}</span>
                    <span className="text-neutral-500 tabular-nums">
                      {formatMoney(p.price, settings.currency)}
                    </span>
                  </label>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setEditingCollectionId(null)}
              className="w-full h-10 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ================= EDIT COLLECTION & COVER MODAL ================= */}
      {editingColDetails && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setEditingColDetailsId(null)}
        >
          <form
            onSubmit={handleEditCollectionSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <h2 className="text-base font-extrabold uppercase tracking-[0.05em]">
                Edit Collection &amp; Cover
              </h2>
              <button type="button" onClick={() => setEditingColDetailsId(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-bold text-neutral-700">Collection Name *</span>
                <input
                  required
                  type="text"
                  value={editColName}
                  onChange={(e) => setEditColName(e.target.value)}
                  className="mt-1 w-full h-9 px-3 border border-neutral-300 text-sm font-semibold"
                />
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">URL Slug</span>
                <input
                  type="text"
                  value={editColSlug}
                  onChange={(e) => setEditColSlug(e.target.value)}
                  className="mt-1 w-full h-9 px-3 border border-neutral-300 font-mono"
                />
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Department</span>
                <select
                  value={editColDept}
                  onChange={(e) => setEditColDept(e.target.value as 'all' | Department)}
                  className="mt-1 w-full h-9 px-3 border border-neutral-300 bg-white"
                >
                  <option value="all">All departments</option>
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                </select>
              </label>
              <label className="block">
                <span className="font-bold text-neutral-700">Display Order</span>
                <input
                  type="number"
                  min="1"
                  value={editColOrder}
                  onChange={(e) => setEditColOrder(e.target.value)}
                  className="mt-1 w-full h-9 px-3 border border-neutral-300"
                />
              </label>
            </div>

            <div className="border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold uppercase tracking-[0.05em] text-neutral-800">
                  Cover Name &amp; Image
                </span>
                <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-neutral-300 hover:border-neutral-950 font-bold cursor-pointer">
                  <Upload className="w-3 h-3" />
                  Upload Cover
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleCollectionCoverFile(e.target.files?.[0], setEditColCover)
                    }
                  />
                </label>
              </div>
              <label className="block">
                <span className="font-bold text-neutral-700">Cover Name / Editorial Badge</span>
                <input
                  type="text"
                  value={editColCoverTitle}
                  onChange={(e) => setEditColCoverTitle(e.target.value)}
                  placeholder="e.g. Winter Tailoring Capsule"
                  className="mt-1 w-full h-9 px-3 border border-neutral-300 bg-white"
                />
              </label>
              <div className="flex items-center gap-2.5">
                {editColCover && (
                  <img
                    src={editColCover}
                    alt={editColCoverTitle || editColName}
                    className="w-12 h-14 object-cover border border-neutral-200 shrink-0 bg-white"
                  />
                )}
                <input
                  type="text"
                  value={editColCover}
                  onChange={(e) => setEditColCover(e.target.value)}
                  placeholder="Paste cover image URL or pick preset"
                  className="flex-1 min-w-0 h-9 px-3 border border-neutral-300 bg-white"
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto pt-1">
                {IMAGE_PRESETS.map((img) => (
                  <button
                    key={img.src}
                    type="button"
                    title={img.label}
                    onClick={() => {
                      setEditColCover(img.src);
                      if (!editColCoverTitle.trim()) setEditColCoverTitle(img.label);
                    }}
                    className={`shrink-0 border p-0.5 ${
                      editColCover === img.src ? 'border-neutral-950' : 'border-neutral-200'
                    }`}
                  >
                    <img src={img.src} alt={img.label} className="w-10 h-10 object-cover" />
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="font-bold text-neutral-700">Description</span>
              <textarea
                rows={2}
                value={editColDesc}
                onChange={(e) => setEditColDesc(e.target.value)}
                className="mt-1 w-full p-2.5 border border-neutral-300"
              />
            </label>

            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={editColFeatured}
                onChange={(e) => setEditColFeatured(e.target.checked)}
                className="w-4 h-4 accent-neutral-950"
              />
              Featured collection
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setEditingColDetailsId(null)}
                className="h-9 px-4 border border-neutral-300 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 bg-neutral-950 hover:bg-neutral-800 text-white font-extrabold uppercase tracking-[0.05em]"
              >
                Save Collection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= CUSTOMER PROFILE MODAL ================= */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setSelectedCustomerId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between pb-3 border-b border-neutral-200">
              <div>
                <h2 className="text-base font-extrabold">{selectedCustomer.name}</h2>
                <p className="text-xs text-neutral-500">
                  {selectedCustomer.email} · {selectedCustomer.tier}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedCustomerId(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-3 bg-neutral-50 border border-neutral-200">
                <p className="text-neutral-500">Orders</p>
                <p className="font-extrabold text-base tabular-nums">{selectedCustomer.ordersCount}</p>
              </div>
              <div className="p-3 bg-neutral-50 border border-neutral-200">
                <p className="text-neutral-500">Total spent</p>
                <p className="font-extrabold text-base tabular-nums">
                  {formatMoney(selectedCustomer.totalSpend, settings.currency)}
                </p>
              </div>
              <div className="p-3 bg-neutral-50 border border-neutral-200">
                <p className="text-neutral-500">Avg. order</p>
                <p className="font-extrabold text-base tabular-nums">
                  {formatMoney(
                    selectedCustomer.ordersCount
                      ? selectedCustomer.totalSpend / selectedCustomer.ordersCount
                      : 0,
                    settings.currency
                  )}
                </p>
              </div>
            </div>
            {selectedCustomer.address && (
              <p className="text-xs text-neutral-700">
                <span className="font-bold">Address:</span> {selectedCustomer.address}
              </p>
            )}
            <label className="block text-xs">
              <span className="font-bold text-neutral-700">Notes</span>
              <textarea
                rows={2}
                value={selectedCustomer.notes ?? ''}
                onChange={(e) => onUpdateUser(selectedCustomer.id, { notes: e.target.value })}
                className="mt-1 w-full p-2.5 border border-neutral-300"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateUser(selectedCustomer.id, {
                    tier: selectedCustomer.tier === 'VIP' ? 'Standard' : 'VIP',
                  })
                }
                className="h-9 px-4 border border-neutral-950 text-xs font-bold"
              >
                Toggle VIP
              </button>
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="h-9 px-5 bg-neutral-950 text-white text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ORDER DETAILS & TRACKING MODAL ================= */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setSelectedOrderNum(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div>
                <h2 className="text-base font-extrabold">Order #{selectedOrder.orderNumber}</h2>
                <p className="text-xs text-neutral-500">
                  Placed {selectedOrder.placedAt} · Payment: {selectedOrder.paymentStatus ?? 'Paid'}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedOrderNum(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-neutral-50 p-3.5 border border-neutral-200 space-y-1">
                <p className="font-extrabold uppercase text-neutral-500">Customer</p>
                <p className="font-bold text-neutral-950">{selectedOrder.customerName}</p>
                <p>{selectedOrder.email}</p>
                {selectedOrder.phone && <p>{selectedOrder.phone}</p>}
              </div>
              <div className="bg-neutral-50 p-3.5 border border-neutral-200 space-y-1">
                <p className="font-extrabold uppercase text-neutral-500">Delivery address</p>
                <p>{selectedOrder.address}</p>
                <p>
                  {selectedOrder.city} {selectedOrder.postalCode}
                </p>
                <p className="text-neutral-500">{selectedOrder.deliveryMethod}</p>
              </div>
            </div>

            {selectedOrder.notes && (
              <div className="bg-neutral-50 border border-neutral-200 px-3.5 py-2.5 text-xs">
                <span className="font-extrabold uppercase tracking-[0.04em] text-neutral-500 mr-2">
                  Customer note:
                </span>
                <span className="text-neutral-900">{selectedOrder.notes}</span>
              </div>
            )}

            <div className="bg-amber-50/60 border border-amber-200 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold uppercase tracking-[0.04em] text-amber-900">
                  Private Staff Notes (Team Only — Never shown to customers)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateOrder(selectedOrder.orderNumber, {
                      internalNotes: internalNoteDraft.trim(),
                    });
                    flashSaved(`Saved staff note on #${selectedOrder.orderNumber}`);
                  }}
                  className="h-7 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-[10px] font-extrabold uppercase tracking-[0.05em]"
                >
                  Save note
                </button>
              </div>
              <textarea
                value={internalNoteDraft}
                onChange={(e) => setInternalNoteDraft(e.target.value)}
                rows={2}
                placeholder="Add packing reminders, call logs, or internal escalation notes..."
                className="w-full p-2.5 bg-white border border-amber-300 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
              />
            </div>

            {(() => {
              const activeCouriers = couriers.filter((c) => c.active);
              const matchedCourier =
                couriers.find((c) => c.id === selectedOrder.courierId) ??
                couriers.find(
                  (c) =>
                    selectedOrder.courier &&
                    c.name.toLowerCase() === selectedOrder.courier.toLowerCase()
                );
              const effectiveTrackingUrl =
                selectedOrder.courierTrackingUrl ||
                buildCarrierTrackingUrl(
                  matchedCourier?.trackingUrlTemplate,
                  selectedOrder.trackingNumber
                );

              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="block">
                      <span className="font-bold text-neutral-700">Assigned Courier Partner</span>
                      <select
                        value={matchedCourier?.id ?? '__custom__'}
                        onChange={(e) => {
                          const partner = couriers.find((c) => c.id === e.target.value);
                          if (!partner) return;
                          const trackingCode = selectedOrder.trackingNumber?.trim()
                            ? selectedOrder.trackingNumber.trim()
                            : `${partner.code}-${Math.floor(10000000 + Math.random() * 89999999)}`;
                          const nextUrl = buildCarrierTrackingUrl(
                            partner.trackingUrlTemplate,
                            trackingCode
                          );
                          onUpdateOrder(selectedOrder.orderNumber, {
                            courierId: partner.id,
                            courier: partner.name,
                            trackingNumber: trackingCode,
                            estimatedDelivery: partner.etaText,
                            courierTrackingUrl: nextUrl ?? undefined,
                          });
                          flashSaved(`Assigned ${partner.name} to #${selectedOrder.orderNumber}`);
                        }}
                        className="mt-1 w-full h-9 px-2.5 border border-neutral-300 bg-white font-semibold"
                      >
                        {activeCouriers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.serviceLevel} · {c.etaText})
                          </option>
                        ))}
                        {!matchedCourier && selectedOrder.courier && (
                          <option value="__custom__">{selectedOrder.courier} (Custom)</option>
                        )}
                      </select>
                    </label>

                    <label className="block">
                      <span className="font-bold text-neutral-700">Tracking number</span>
                      <div className="mt-1 flex gap-1.5">
                        <input
                          type="text"
                          value={selectedOrder.trackingNumber ?? ''}
                          onChange={(e) => {
                            const code = e.target.value;
                            onUpdateOrder(selectedOrder.orderNumber, {
                              trackingNumber: code,
                              courierTrackingUrl:
                                buildCarrierTrackingUrl(
                                  matchedCourier?.trackingUrlTemplate,
                                  code
                                ) ?? selectedOrder.courierTrackingUrl,
                            });
                          }}
                          placeholder="e.g. DHL-88412093"
                          className="flex-1 h-9 px-3 border border-neutral-300 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const prefix = matchedCourier?.code || 'OVX';
                            const code = `${prefix}-${Math.floor(10000000 + Math.random() * 89999999)}`;
                            onUpdateOrder(selectedOrder.orderNumber, {
                              trackingNumber: code,
                              courierTrackingUrl:
                                buildCarrierTrackingUrl(
                                  matchedCourier?.trackingUrlTemplate,
                                  code
                                ) ?? selectedOrder.courierTrackingUrl,
                            });
                            flashSaved(`Generated tracking ${code}`);
                          }}
                          className="h-9 px-2.5 border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-[11px] font-bold whitespace-nowrap"
                        >
                          Generate #
                        </button>
                      </div>
                    </label>

                    <label className="block">
                      <span className="font-bold text-neutral-700">Estimated delivery (ETA)</span>
                      <input
                        type="text"
                        value={selectedOrder.estimatedDelivery ?? ''}
                        onChange={(e) =>
                          onUpdateOrder(selectedOrder.orderNumber, {
                            estimatedDelivery: e.target.value,
                          })
                        }
                        placeholder="e.g. 24 Dec 2026 · Next working day"
                        className="mt-1 w-full h-9 px-3 border border-neutral-300"
                      />
                    </label>

                    <label className="block">
                      <span className="font-bold text-neutral-700">Dispatch / Courier Note</span>
                      <input
                        type="text"
                        value={selectedOrder.dispatchNote ?? ''}
                        onChange={(e) =>
                          onUpdateOrder(selectedOrder.orderNumber, {
                            dispatchNote: e.target.value,
                          })
                        }
                        placeholder="e.g. Leave at reception if out"
                        className="mt-1 w-full h-9 px-3 border border-neutral-300"
                      />
                    </label>
                  </div>

                  {effectiveTrackingUrl && (
                    <div className="flex items-center justify-between bg-[#f4fbf7] border border-[#018849]/30 px-3.5 py-2.5 text-xs">
                      <span className="text-neutral-700 font-semibold truncate">
                        Carrier live tracking ready ({matchedCourier?.name ?? selectedOrder.courier ?? 'Courier'})
                      </span>
                      <a
                        href={effectiveTrackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-extrabold text-[#018849] hover:underline shrink-0 ml-3"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Carrier Tracking
                      </a>
                    </div>
                  )}

                  {/* Tracking Checkpoints / Live Courier Scans */}
                  <div className="border border-neutral-200 bg-neutral-50 p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-neutral-700">
                        Courier Tracking Timeline ({(selectedOrder.trackingEvents ?? []).length})
                      </p>
                    </div>
                    {(selectedOrder.trackingEvents ?? []).length > 0 && (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {(selectedOrder.trackingEvents ?? []).map((ev, idx) => (
                          <div
                            key={`${ev.timestamp}-${idx}`}
                            className="bg-white border border-neutral-200 px-3 py-2 text-[11px] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-neutral-950 truncate">{ev.label}</p>
                              <p className="text-neutral-500">
                                {ev.location} · {ev.timestamp}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                      <input
                        type="text"
                        value={scanLabel}
                        onChange={(e) => setScanLabel(e.target.value)}
                        placeholder="Scan update (e.g. Arrived at Heathrow Hub)"
                        className="sm:col-span-6 h-8 px-2.5 border border-neutral-300 bg-white"
                      />
                      <input
                        type="text"
                        value={scanLocation}
                        onChange={(e) => setScanLocation(e.target.value)}
                        placeholder="Location (e.g. London Hub)"
                        className="sm:col-span-3 h-8 px-2.5 border border-neutral-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!scanLabel.trim()) return;
                          const stamp = new Date().toLocaleString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                          const nextEvents = [
                            ...(selectedOrder.trackingEvents ?? []),
                            {
                              label: scanLabel.trim(),
                              location: scanLocation.trim() || 'Courier Transit Hub',
                              timestamp: stamp,
                            },
                          ];
                          onUpdateOrder(selectedOrder.orderNumber, { trackingEvents: nextEvents });
                          setScanLabel('');
                          flashSaved('Added tracking checkpoint');
                        }}
                        className="sm:col-span-3 h-8 bg-neutral-950 hover:bg-neutral-800 text-white font-bold text-[11px] uppercase tracking-[0.04em]"
                      >
                        + Add Scan
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-neutral-200">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      title: `Cancel order #${selectedOrder.orderNumber}?`,
                      message: 'This marks the order as Cancelled and updates the customer tracking view.',
                      confirmLabel: 'Cancel order',
                      destructive: true,
                      onConfirm: () => {
                        handleUpdateOrderStatus(selectedOrder, 'Cancelled');
                        setConfirmState(null);
                        setSelectedOrderNum(null);
                      },
                    })
                  }
                  className="h-9 px-3 border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      title: `Refund order #${selectedOrder.orderNumber}?`,
                      message: `Mark ${formatMoney(selectedOrder.total, settings.currency)} as refunded?`,
                      confirmLabel: 'Refund',
                      destructive: true,
                      onConfirm: () => {
                        handleUpdateOrderStatus(selectedOrder, 'Refunded');
                        setConfirmState(null);
                        setSelectedOrderNum(null);
                      },
                    })
                  }
                  className="h-9 px-3 border border-purple-300 text-purple-700 text-xs font-bold hover:bg-purple-50"
                >
                  Refund
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDocMode('packing_slip');
                    setInvoiceOrder(selectedOrder);
                    setSelectedOrderNum(null);
                  }}
                  className="h-9 px-3.5 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Packing Slip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocMode('invoice');
                    setInvoiceOrder(selectedOrder);
                    setSelectedOrderNum(null);
                  }}
                  className="h-9 px-3.5 border border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderNum(null)}
                  className="h-9 px-4 bg-neutral-950 text-white text-xs font-bold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= PRINTABLE INVOICE / PACKING SLIP MODAL ================= */}
      {invoiceOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setInvoiceOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white p-8 space-y-6 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-neutral-200 pb-4">
              <div>
                <p className="text-2xl font-extrabold tracking-[-0.06em]">{settings.storeName}</p>
                <p className="text-xs text-neutral-500 mt-1">
                  {docMode === 'packing_slip' ? 'Packing Slip' : 'Invoice'} #{invoiceOrder.orderNumber}
                </p>
              </div>
              <div className="text-right text-xs text-neutral-600">
                <p>{invoiceOrder.placedAt}</p>
                <p>{normalizeOrderStatus(invoiceOrder.status)}</p>
                {invoiceOrder.courier && <p className="font-semibold text-neutral-900">{invoiceOrder.courier}</p>}
                {invoiceOrder.trackingNumber && (
                  <p className="font-mono text-[11px]">{invoiceOrder.trackingNumber}</p>
                )}
              </div>
            </div>
            <div className="text-xs text-neutral-700 space-y-1">
              <p className="font-bold text-neutral-950">{invoiceOrder.customerName}</p>
              {docMode === 'invoice' && <p>{invoiceOrder.email}</p>}
              {invoiceOrder.phone && <p>{invoiceOrder.phone}</p>}
              <p>
                {invoiceOrder.address}, {invoiceOrder.city} {invoiceOrder.postalCode}
              </p>
              <p className="text-neutral-500">{invoiceOrder.deliveryMethod}</p>
            </div>
            <table className="w-full text-xs text-left border-t border-b border-neutral-200">
              <thead className="text-neutral-500">
                <tr>
                  {docMode === 'packing_slip' && <th className="py-2 w-8">Pick</th>}
                  <th className="py-2">Item</th>
                  <th className="py-2">Size / Colour</th>
                  <th className="py-2 text-center">Qty</th>
                  {docMode === 'invoice' && <th className="py-2 text-right">Amount</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {invoiceOrder.items.map((it) => (
                  <tr key={`${it.productId}-${it.size}-${it.colourName}`}>
                    {docMode === 'packing_slip' && (
                      <td className="py-2">
                        <span className="inline-block w-3.5 h-3.5 border border-neutral-400" />
                      </td>
                    )}
                    <td className="py-2 font-medium">{it.title}</td>
                    <td className="py-2 text-neutral-600">
                      {it.size} · {it.colourName}
                    </td>
                    <td className="py-2 text-center tabular-nums font-bold">{it.quantity}</td>
                    {docMode === 'invoice' && (
                      <td className="py-2 text-right font-bold tabular-nums">
                        {formatMoney(it.unitPrice * it.quantity, settings.currency)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {docMode === 'invoice' ? (
              <div className="flex justify-between text-sm font-extrabold">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(invoiceOrder.total, settings.currency)}</span>
              </div>
            ) : (
              <div className="flex justify-between text-xs text-neutral-600 border-t border-neutral-200 pt-3">
                <span>Total units to pack</span>
                <span className="font-extrabold text-neutral-950 tabular-nums">
                  {invoiceOrder.items.reduce((sum, i) => sum + i.quantity, 0)}
                </span>
              </div>
            )}
            <div className="flex flex-wrap justify-between gap-2 print:hidden">
              <div className="inline-flex border border-neutral-300">
                <button
                  type="button"
                  onClick={() => setDocMode('invoice')}
                  className={`h-9 px-3 text-xs font-bold ${
                    docMode === 'invoice' ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-700'
                  }`}
                >
                  Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setDocMode('packing_slip')}
                  className={`h-9 px-3 text-xs font-bold border-l border-neutral-300 ${
                    docMode === 'packing_slip' ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-700'
                  }`}
                >
                  Packing Slip
                </button>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {docMode === 'invoice' && (
                  <button
                    type="button"
                    onClick={() => downloadOrderInvoiceFile(invoiceOrder, settings)}
                    className="h-9 px-4 border border-neutral-950 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-neutral-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Invoice
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 px-4 bg-neutral-950 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="h-9 px-4 border border-neutral-300 text-xs font-bold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}

      {/* Duplicate Customer Merge Modal */}
      {mergeModalOpen && mergeSelectedIds.length === 2 && (() => {
        const pair = mergeSelectedIds
          .map((id) => users.find((u) => u.id === id))
          .filter((u): u is CustomerUser => Boolean(u));
        if (pair.length !== 2) return null;
        const primary = pair.find((u) => u.id === mergePrimaryId) ?? pair[0];
        const secondary = pair.find((u) => u.id !== primary.id) ?? pair[1];
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Merge duplicate customers"
            className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 anim-backdrop"
            onClick={() => !mergingCustomers && setMergeModalOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white p-6 space-y-4 border border-neutral-200 shadow-2xl anim-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-extrabold uppercase tracking-[0.04em] text-neutral-950">
                Merge duplicate customers
              </h3>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Pick which profile to keep. Orders, returns, addresses, saved items, and verified login status from the other record will be combined into it.
              </p>
              <div className="space-y-2">
                {pair.map((cand) => {
                  const isKeep = cand.id === primary.id;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => setMergePrimaryId(cand.id)}
                      className={`w-full text-left p-3 border transition-colors ${
                        isKeep
                          ? 'border-neutral-950 bg-neutral-50'
                          : 'border-neutral-200 hover:border-neutral-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-neutral-950">{cand.name}</span>
                        <span
                          className={`text-[10px] font-extrabold uppercase tracking-[0.05em] px-2 py-0.5 ${
                            isKeep ? 'bg-neutral-950 text-white' : 'bg-neutral-100 text-neutral-600'
                          }`}
                        >
                          {isKeep ? 'Keep' : 'Merge & Remove'}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        {cand.email || cand.phone || 'No email'} · {cand.ordersCount} order(s) ·{' '}
                        {formatMoney(cand.totalSpend, settings.currency)}
                      </p>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={mergingCustomers}
                  onClick={() => setMergeModalOpen(false)}
                  className="h-9 px-4 border border-neutral-300 text-xs font-bold text-neutral-800 hover:border-neutral-950"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={mergingCustomers || !onMergeUsers}
                  onClick={async () => {
                    if (!onMergeUsers) return;
                    setMergingCustomers(true);
                    try {
                      await onMergeUsers(primary.id, secondary.id);
                      setMergeSelectedIds([]);
                      setMergeModalOpen(false);
                      flashSaved(`Merged ${secondary.name} into ${primary.name}`);
                    } catch (err) {
                      flashSaved(err instanceof Error ? err.message : 'Unable to merge customers');
                    } finally {
                      setMergingCustomers(false);
                    }
                  }}
                  className="h-9 px-4 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-60 text-white text-xs font-extrabold uppercase tracking-[0.05em]"
                >
                  {mergingCustomers ? 'Merging...' : 'Confirm merge'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <AdminCsvImportModal
        open={csvImportOpen}
        onClose={() => setCsvImportOpen(false)}
        onImported={(nextProducts, summary) => {
          onProductsReplaced?.(nextProducts);
          flashSaved(summary);
        }}
      />

      {/* ================= GLOBAL ADMIN QUICK SEARCH (Cmd/Ctrl + K) ================= */}
      {quickSearchOpen &&
        (() => {
          const q = quickSearchQuery.trim().toLowerCase();
          const sectionMatches = filteredSidebarGroups
            .flatMap((g) => g.items)
            .filter(
              (item) =>
                !q ||
                item.label.toLowerCase().includes(q) ||
                item.id.toLowerCase().includes(q)
            )
            .slice(0, 6);

          const orderMatches = allowedSections.has('orders')
            ? orders
                .filter(
                  (o) =>
                    !q ||
                    `${o.orderNumber} ${o.customerName} ${o.email} ${o.trackingNumber ?? ''}`
                      .toLowerCase()
                      .includes(q)
                )
                .slice(0, 5)
            : [];

          const productMatches = allowedSections.has('products')
            ? products
                .filter(
                  (p) =>
                    !q ||
                    `${p.title} ${p.brand} ${p.sku ?? ''} ${p.category}`
                      .toLowerCase()
                      .includes(q)
                )
                .slice(0, 5)
            : [];

          const customerMatches = allowedSections.has('customers')
            ? users
                .filter(
                  (u) =>
                    !q || `${u.name} ${u.email} ${u.phone ?? ''}`.toLowerCase().includes(q)
                )
                .slice(0, 5)
            : [];

          const supportMatches = allowedSections.has('support')
            ? supportInquiries
                .filter(
                  (inq) =>
                    !q ||
                    `${inq.subject} ${inq.customerName} ${inq.email} ${inq.orderNumber ?? ''}`
                      .toLowerCase()
                      .includes(q)
                )
                .slice(0, 5)
            : [];

          const hasAnyResult =
            sectionMatches.length > 0 ||
            orderMatches.length > 0 ||
            productMatches.length > 0 ||
            customerMatches.length > 0 ||
            supportMatches.length > 0;

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Admin quick search"
              className="fixed inset-0 z-50 bg-black/55 flex items-start justify-center pt-14 sm:pt-20 px-4 anim-backdrop"
              onClick={() => setQuickSearchOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xl bg-white border border-neutral-950 shadow-2xl overflow-hidden anim-modal"
              >
                <div className="flex items-center gap-3 px-4 py-3 border-b border-neutral-200">
                  <Search className="w-4 h-4 text-neutral-500 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={quickSearchQuery}
                    onChange={(e) => setQuickSearchQuery(e.target.value)}
                    placeholder="Jump to workspace section, order #, SKU, customer, or support..."
                    className="flex-1 text-sm text-neutral-950 placeholder:text-neutral-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setQuickSearchOpen(false)}
                    className="px-2 py-1 text-[10px] font-mono font-bold border border-neutral-300 text-neutral-600 hover:border-neutral-950"
                  >
                    ESC
                  </button>
                </div>

                <div className="max-h-[65vh] overflow-y-auto divide-y divide-neutral-200 text-xs">
                  {!hasAnyResult && (
                    <div className="p-8 text-center text-neutral-500">
                      No matching sections, orders, products, customers, or tickets for &ldquo;
                      {quickSearchQuery}&rdquo;.
                    </div>
                  )}

                  {sectionMatches.length > 0 && (
                    <div className="p-3 space-y-1">
                      <p className="px-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-neutral-400">
                        Sections ({currentTeamRole})
                      </p>
                      {sectionMatches.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSection(item.id);
                              setQuickSearchOpen(false);
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left hover:bg-neutral-100 font-bold text-neutral-900"
                          >
                            <Icon className="w-3.5 h-3.5 text-neutral-500" />
                            <span>{item.id === 'collections' ? 'Collections & Categories' : item.label}</span>
                          </button>
                        );
                      })}
                      {allowedSections.has('marketing') &&
                        (!q ||
                          'newsletter exit popup subscribe'.includes(q) ||
                          q.includes('newsletter') ||
                          q.includes('popup')) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSection('marketing');
                              setMktTab('exit_popup');
                              setQuickSearchOpen(false);
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left hover:bg-neutral-100 font-bold text-neutral-900"
                          >
                            <Mail className="w-3.5 h-3.5 text-neutral-500" />
                            <span>Newsletter &amp; Exit-Intent Popup</span>
                          </button>
                        )}
                    </div>
                  )}

                  {orderMatches.length > 0 && (
                    <div className="p-3 space-y-1">
                      <p className="px-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-neutral-400">
                        Orders
                      </p>
                      {orderMatches.map((o) => (
                        <button
                          key={o.orderNumber}
                          type="button"
                          onClick={() => {
                            setSection('orders');
                            setOrdersTab('orders');
                            setSelectedOrderNum(o.orderNumber);
                            setQuickSearchOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left hover:bg-neutral-100"
                        >
                          <div className="min-w-0">
                            <p className="font-extrabold text-neutral-950 truncate">
                              #{o.orderNumber} · {o.customerName}
                            </p>
                            <p className="text-[11px] text-neutral-500 truncate">{o.email}</p>
                          </div>
                          <span className="font-bold text-neutral-900 tabular-nums shrink-0">
                            {formatMoney(o.total, settings.currency)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {productMatches.length > 0 && (
                    <div className="p-3 space-y-1">
                      <p className="px-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-neutral-400">
                        Products
                      </p>
                      {productMatches.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSection('products');
                            setProductQuery(p.title);
                            setProductPage(1);
                            setQuickSearchOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left hover:bg-neutral-100"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-neutral-950 truncate">{p.title}</p>
                            <p className="text-[11px] text-neutral-500 truncate">
                              {p.brand} · {p.sku || p.id}
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold text-neutral-700 tabular-nums shrink-0">
                            {p.stock} left
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {customerMatches.length > 0 && (
                    <div className="p-3 space-y-1">
                      <p className="px-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-neutral-400">
                        Customers
                      </p>
                      {customerMatches.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setSection('customers');
                            setCustomerQuery(u.email || u.name);
                            setCustomerPage(1);
                            setQuickSearchOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left hover:bg-neutral-100"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-neutral-950 truncate">{u.name}</p>
                            <p className="text-[11px] text-neutral-500 truncate">{u.email}</p>
                          </div>
                          <span className="text-[11px] font-bold text-neutral-700 tabular-nums shrink-0">
                            {u.ordersCount} orders
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {supportMatches.length > 0 && (
                    <div className="p-3 space-y-1">
                      <p className="px-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-neutral-400">
                        Support Inbox
                      </p>
                      {supportMatches.map((inq) => (
                        <button
                          key={inq.id}
                          type="button"
                          onClick={() => {
                            setSection('support');
                            setQuickSearchOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left hover:bg-neutral-100"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-neutral-950 truncate">{inq.subject}</p>
                            <p className="text-[11px] text-neutral-500 truncate">
                              {inq.customerName} · {inq.email}
                            </p>
                          </div>
                          <span className="px-1.5 py-0.5 text-[10px] font-extrabold uppercase bg-neutral-100 text-neutral-800 shrink-0">
                            {inq.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {crmDrawerCustomerId && (
        <AdminCrmCustomerDrawer
          customerId={crmDrawerCustomerId}
          settings={settings}
          discounts={discounts}
          teamNames={crmTeamNames.length ? crmTeamNames : team.map((t) => t.name)}
          onClose={() => setCrmDrawerCustomerId(null)}
          onCustomerUpdated={(customerId, patch) => {
            setCrmCustomers((prev) =>
              prev.map((c) => (c.id === customerId ? { ...c, ...patch } : c))
            );
            onUpdateUser(customerId, patch);
          }}
          onTaskCreated={(task) => setCrmTasks((prev) => [task, ...prev])}
          onFlash={flashSaved}
        />
      )}
    </div>
  );
}
