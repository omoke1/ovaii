import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminAuthGate, CustomerAuthGate } from './components/AuthGates';
import { BagPage } from './components/BagPage';
import { DepartmentView } from './components/DepartmentView';
import { ExitIntentPopup } from './components/ExitIntentPopup';
import { FlyToIconLayer } from './components/FlyToIconLayer';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { ImageSearchModal } from './components/ImageSearchModal';
import { BrandsPage, CollectionsPage, InfoPolicyPage } from './components/InfoAndLandingPages';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OvaiiSpinner } from './components/OvaiiSpinner';
import { ProductCard } from './components/ProductCard';
import { QuickViewModal } from './components/QuickViewModal';
import { SavedPage } from './components/SavedPage';
import { SupportWidget } from './components/SupportWidget';
import { TrackOrderPage } from './components/TrackOrderPage';

import type { CustomerTab } from './components/AccountPage';
const AccountPage = lazy(() =>
  import('./components/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AdminDocsPage = lazy(() =>
  import('./components/AdminDocsPage').then((m) => ({ default: m.AdminDocsPage }))
);
const BlogPage = lazy(() =>
  import('./components/BlogPage').then((m) => ({ default: m.BlogPage }))
);
const CheckoutPage = lazy(() =>
  import('./components/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const ProductDetailPage = lazy(() =>
  import('./components/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
import {
  DEFAULT_ANALYTICS_DATA,
  DEFAULT_CUSTOMER_PROFILE,
  DEFAULT_STORE_SETTINGS,
  INITIAL_CATEGORIES,
  INITIAL_COLLECTIONS,
  INITIAL_LOOKBOOKS,
} from './data/adminSeeds';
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
} from './data/cmsSeeds';
import { INITIAL_EMAIL_TEMPLATES } from './data/emailTemplatesSeed';
import { FEATURED_PDP_ID, PRODUCTS } from './data/catalog';
import {
  api,
  setAdminToken,
  setCustomerToken,
  type CustomerAccountPayload,
  type EmailDeliveryResult,
  type ExtendedAnalyticsData,
} from './utils/api';
import { FLY_DURATION_MS, prefersReducedMotion, triggerFlyToIcon } from './utils/flyToIcon';
import { getVariantStock, makeVariantKey } from './utils/inventory';
import { normalizeOrderStatus, setActiveExchangeRates } from './utils/layout';
import { applyRouteSeo } from './utils/seo';
import type {
  AbandonedCartRecord,
  ActivityEntry,
  AdminSession,
  BlogPost,
  CartItem,
  Category,
  CategoryRecord,
  CmsLinkType,
  CollectionItem,
  Colourway,
  CourierPartner,
  CustomerAddress,
  CustomerNotification,
  CustomerProfile,
  CustomerUser,
  Department,
  DiscountCode,
  DropWaitlistRecord,
  EmailBroadcast,
  EmailTemplateId,
  EmailTemplateRecord,
  ExitPopupConfig,
  FeaturedBrandItem,
  FitRange,
  FooterConfig,
  LookbookItem,
  MarketingCampaign,
  NewsletterSubscriber,
  NotificationDispatch,
  OrderRecord,
  Product,
  ReturnRequest,
  ReturnStatus,
  ReviewItem,
  RoutePath,
  StoreCurrency,
  StorePageRecord,
  StoreSettings,
  SupportAssigneeOption,
  SupportInquiry,
  TeamMember,
  TopUtilityBarConfig,
} from './types';

// Guest cart, wishlist, and browsing history remain client-side preferences only.
const GUEST_KEYS = {
  bag: 'ovaii_bag_v1',
  saved: 'ovaii_saved_v1',
  recent: 'ovaii_recent_v1',
} as const;

function parseLocation(): {
  route: RoutePath;
  productId?: string;
  colourId?: string;
  blogSlug?: string | null;
  pageSlug?: string;
} {
  const rawPath = window.location.pathname.replace(/\/+$/, '');
  const path = rawPath.toLowerCase();
  const hashMatch = window.location.hash.match(/colourWayId-([a-z0-9-]+)/i);
  const colourId = hashMatch?.[1];

  const prdMatch = path.match(/\/prd\/([a-z0-9-]+)/i);
  if (prdMatch) {
    return { route: 'product', productId: prdMatch[1], colourId };
  }
  const blogMatch = path.match(/\/blog\/([a-z0-9-]+)$/i);
  if (blogMatch) {
    return { route: 'blog', blogSlug: blogMatch[1] };
  }
  if (path.endsWith('/blog')) return { route: 'blog', blogSlug: null };

  const customPageMatch = path.match(/\/p\/([a-z0-9-]+)$/i);
  if (customPageMatch) {
    return { route: 'page', pageSlug: customPageMatch[1] };
  }

  if (path.endsWith('/women')) return { route: 'women' };
  if (path.endsWith('/men')) return { route: 'men' };
  if (path.endsWith('/new')) return { route: 'new' };
  if (path.endsWith('/sale')) return { route: 'sale' };
  if (path.endsWith('/bag')) return { route: 'bag' };
  if (path.endsWith('/checkout')) return { route: 'checkout' };
  if (path.endsWith('/saved')) return { route: 'saved' };
  if (path.endsWith('/account')) return { route: 'account' };
  if (path.endsWith('/track')) return { route: 'track' };
  if (path.endsWith('/admin')) return { route: 'admin' };
  if (path.endsWith('/docs')) return { route: 'docs' };
  if (path.endsWith('/brands')) return { route: 'brands' };
  if (path.endsWith('/collections')) return { route: 'collections' };
  if (path.endsWith('/faq')) return { route: 'faq', pageSlug: 'faq' };
  if (path.endsWith('/delivery')) return { route: 'delivery', pageSlug: 'delivery' };
  if (path.endsWith('/privacy')) return { route: 'privacy', pageSlug: 'privacy' };
  if (path.endsWith('/terms')) return { route: 'terms', pageSlug: 'terms' };
  return { route: 'home' };
}

function loadGuestJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function detectClientDevice(): 'mobile' | 'desktop' | 'tablet' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return 'tablet';
  if (/mobi|android|iphone/.test(ua)) return 'mobile';
  return 'desktop';
}

function detectTrafficSource(): string {
  if (typeof window === 'undefined') return 'Direct';
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = params.get('utm_source')?.trim();
    if (utm) return utm;
    if (document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (host && host !== window.location.hostname) return host;
    }
  } catch {}
  return 'Direct';
}

export default function App() {
  const initialLoc = parseLocation();

  const [route, setRoute] = useState<RoutePath>(initialLoc.route);
  const [activeProductId, setActiveProductId] = useState<string>(
    initialLoc.productId ?? FEATURED_PDP_ID
  );
  const [activeColourId, setActiveColourId] = useState<string | undefined>(initialLoc.colourId);
  const [activeBlogSlug, setActiveBlogSlug] = useState<string | null>(initialLoc.blogSlug ?? null);
  const [activePageSlug, setActivePageSlug] = useState<string>(initialLoc.pageSlug ?? 'faq');
  const [selectedBrandFilter, setSelectedBrandFilter] = useState<string | null>(null);
  const [activeDept, setActiveDept] = useState<Department>(
    initialLoc.route === 'men' ? 'men' : 'women'
  );
  const [presetCategory, setPresetCategory] = useState<Category | undefined>(undefined);
  const [presetFit, setPresetFit] = useState<FitRange | 'All' | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [miniBagOpen, setMiniBagOpen] = useState(false);
  const [miniBagAddedBanner, setMiniBagAddedBanner] = useState(false);
  const [promoApplied, setPromoApplied] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    type: 'percent' | 'fixed';
    value: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{
    id: number;
    message: string;
    onUndo: () => void;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // Infrastructure status
  const [dbEngine, setDbEngine] = useState<'supabase' | 'local-store'>('local-store');
  const [resendConfigured, setResendConfigured] = useState<boolean>(false);
  const [stripeConfigured, setStripeConfigured] = useState<boolean>(false);
  const [stripeMode, setStripeMode] = useState<'test' | 'live' | 'unconfigured'>('unconfigured');
  const [paystackConfigured, setPaystackConfigured] = useState<boolean>(false);
  const [paystackMode, setPaystackMode] = useState<'test' | 'live' | 'unconfigured'>('unconfigured');
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [imageSearchOpen, setImageSearchOpen] = useState<boolean>(false);
  const currencyDetectedRef = useRef<boolean>(false);
  const miniBagTimerRef = useRef<number | null>(null);
  const savedIdsRef = useRef<string[]>([]);
  const bagRef = useRef<CartItem[]>([]);

  // Guest browser preferences
  const [bag, setBag] = useState<CartItem[]>(() => loadGuestJson<CartItem[]>(GUEST_KEYS.bag, []));
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    loadGuestJson<string[]>(GUEST_KEYS.saved, [])
  );
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    loadGuestJson<string[]>(GUEST_KEYS.recent, [])
  );

  useEffect(() => {
    savedIdsRef.current = savedIds;
  }, [savedIds]);

  useEffect(() => {
    bagRef.current = bag;
  }, [bag]);

  useEffect(() => {
    return () => {
      if (miniBagTimerRef.current !== null) {
        window.clearTimeout(miniBagTimerRef.current);
      }
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  // Server-backed storefront state
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [customReviews, setCustomReviews] = useState<Record<string, ReviewItem[]>>({});
  const [collections, setCollections] = useState<CollectionItem[]>(INITIAL_COLLECTIONS);
  const [categories, setCategories] = useState<CategoryRecord[]>(INITIAL_CATEGORIES);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [featuredBrands, setFeaturedBrands] = useState<FeaturedBrandItem[]>(INITIAL_FEATURED_BRANDS);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(INITIAL_BLOG_POSTS);
  const [blogCategories, setBlogCategories] = useState<string[]>(DEFAULT_BLOG_CATEGORIES);
  const [topUtilityBar, setTopUtilityBar] = useState<TopUtilityBarConfig>(DEFAULT_TOP_UTILITY_BAR);
  const [footerConfig, setFooterConfig] = useState<FooterConfig>(DEFAULT_FOOTER_CONFIG);
  const [exitPopupConfig, setExitPopupConfig] = useState<ExitPopupConfig>(DEFAULT_EXIT_POPUP_CONFIG);
  const [newsletterSubscribers, setNewsletterSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [storePages, setStorePages] = useState<StorePageRecord[]>(INITIAL_STORE_PAGES);
  const [couriers, setCouriers] = useState<CourierPartner[]>(INITIAL_COURIERS);
  const [lookbooks, setLookbooks] = useState<LookbookItem[]>(INITIAL_LOOKBOOKS);
  const [supportInquiries, setSupportInquiries] = useState<SupportInquiry[]>([]);
  const [supportAssignees, setSupportAssignees] = useState<SupportAssigneeOption[]>([]);
  const [customerSupportInquiries, setCustomerSupportInquiries] = useState<SupportInquiry[]>([]);
  const [requestedAccountTab, setRequestedAccountTab] = useState<{
    tab: CustomerTab;
    nonce: number;
  } | null>(null);
  const [dropWaitlist, setDropWaitlist] = useState<DropWaitlistRecord[]>([]);

  // Server-backed customer & admin state (hydrated after real authentication)
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [dispatches, setDispatches] = useState<NotificationDispatch[]>([]);
  const [analytics, setAnalytics] = useState<ExtendedAnalyticsData>(DEFAULT_ANALYTICS_DATA);
  const [discounts, setDiscounts] = useState<DiscountCode[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [broadcasts, setBroadcasts] = useState<EmailBroadcast[]>([]);
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCartRecord[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [users, setUsers] = useState<CustomerUser[]>([]);
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplateRecord[]>(INITIAL_EMAIL_TEMPLATES);

  const [profile, setProfile] = useState<CustomerProfile>(DEFAULT_CUSTOMER_PROFILE);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [isSignedIn, setIsSignedIn] = useState<boolean>(false);
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [adminWorkspaceLoading, setAdminWorkspaceLoading] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setUndoToast(null);
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const showUndoToast = useCallback((message: string, onUndo: () => void) => {
    setToast(null);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    const id = Date.now();
    setUndoToast({ id, message, onUndo });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  }, []);

  // Persist guest shopping bag, wishlist, and recent items locally
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_KEYS.bag, JSON.stringify(bag));
    } catch {}
  }, [bag]);
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_KEYS.saved, JSON.stringify(savedIds));
    } catch {}
  }, [savedIds]);
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_KEYS.recent, JSON.stringify(recentlyViewedIds));
    } catch {}
  }, [recentlyViewedIds]);

  // Keep global FX rates synced across every formatMoney/formatCompactMoney call
  useEffect(() => {
    setActiveExchangeRates(settings.exchangeRates);
  }, [settings.exchangeRates]);

  // Hydrate public storefront catalog & CMS from backend REST API on mount
  useEffect(() => {
    let active = true;
    api
      .bootstrap()
      .then((data) => {
        if (!active) return;
        if (data.dbEngine) setDbEngine(data.dbEngine);
        if (typeof data.resendConfigured === 'boolean') setResendConfigured(data.resendConfigured);
        if (typeof data.stripeConfigured === 'boolean') setStripeConfigured(data.stripeConfigured);
        if (data.stripeMode) setStripeMode(data.stripeMode);
        if (typeof data.paystackConfigured === 'boolean') setPaystackConfigured(data.paystackConfigured);
        if (data.paystackMode) setPaystackMode(data.paystackMode);
        if (typeof data.geminiConfigured === 'boolean') setGeminiConfigured(data.geminiConfigured);
        if (Array.isArray(data.products)) setProducts(data.products);
        if (Array.isArray(data.collections)) setCollections(data.collections);
        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (Array.isArray(data.lookbooks)) setLookbooks(data.lookbooks);
        if (Array.isArray(data.featuredBrands)) setFeaturedBrands(data.featuredBrands);
        if (Array.isArray(data.blogPosts)) setBlogPosts(data.blogPosts);
        if (Array.isArray(data.blogCategories)) setBlogCategories(data.blogCategories);
        if (data.topUtilityBar) setTopUtilityBar(data.topUtilityBar);
        if (data.footerConfig) setFooterConfig(data.footerConfig);
        if (data.exitPopupConfig) setExitPopupConfig(data.exitPopupConfig);
        if (Array.isArray(data.storePages)) setStorePages(data.storePages);
        if (Array.isArray(data.couriers)) setCouriers(data.couriers);
        if (data.settings && typeof data.settings === 'object') {
          let nextSettings = data.settings;
          if (!currencyDetectedRef.current) {
            currencyDetectedRef.current = true;
            try {
              const savedPref = localStorage.getItem('ovaii_currency_pref') as StoreCurrency | null;
              if (savedPref === 'USD' || savedPref === 'GBP' || savedPref === 'NGN') {
                nextSettings = { ...nextSettings, currency: savedPref };
              } else if (nextSettings.autoDetectCurrency !== false) {
                const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
                const lang = (navigator.language || '').toLowerCase();
                let detected: StoreCurrency | null = null;
                if (tz === 'Africa/Lagos' || lang === 'en-ng' || lang.startsWith('en-ng')) {
                  detected = 'NGN';
                } else if (tz === 'Europe/London' || lang === 'en-gb' || lang.startsWith('en-gb')) {
                  detected = 'GBP';
                } else if (tz.startsWith('America/') || lang === 'en-us' || lang.startsWith('en-us')) {
                  detected = 'USD';
                }
                if (detected) {
                  nextSettings = { ...nextSettings, currency: detected };
                }
              }
            } catch {}
          }
          setSettings(nextSettings);
        }
        if (data.customReviews && typeof data.customReviews === 'object') setCustomReviews(data.customReviews);
      })
      .catch(() => {
        // Fallback seeds remain in place if backend is restarting
      });

    try {
      const marker = 'ovaii_visitor_session_v1';
      if (!sessionStorage.getItem(marker)) {
        sessionStorage.setItem(marker, '1');
        api
          .recordAnalyticsEvent({
            type: 'visitor',
            device: detectClientDevice(),
            source: detectTrafficSource(),
          })
          .then((res) => {
            if (active) setAnalytics(res.analytics);
          })
          .catch(() => {});
      }
    } catch {}

    return () => {
      active = false;
    };
  }, []);

  const trackEvent = useCallback(
    (payload: {
      type: 'visitor' | 'page_view' | 'product_click' | 'add_to_bag' | 'checkout_start' | 'search';
      productId?: string;
    }) => {
      api
        .recordAnalyticsEvent({
          ...payload,
          device: detectClientDevice(),
          source: detectTrafficSource(),
        })
        .then((res) => setAnalytics(res.analytics))
        .catch(() => {});
    },
    []
  );

  // Background auto-publisher for scheduled blog posts
  useEffect(() => {
    const promoteDuePosts = () => {
      const now = Date.now();
      setBlogPosts((prev) => {
        let changed = false;
        const next = prev.map((post) => {
          if (post.status !== 'Scheduled' || !post.scheduledAt) return post;
          const targetMs = new Date(post.scheduledAt).getTime();
          if (!Number.isFinite(targetMs) || now < targetMs) return post;
          changed = true;
          const stamp = new Date(targetMs).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          });
          return {
            ...post,
            status: 'Published' as const,
            publishedAt: stamp,
            updatedAt: stamp,
          };
        });
        return changed ? next : prev;
      });
    };
    promoteDuePosts();
    const timer = window.setInterval(promoteDuePosts, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const handlePop = () => {
      const next = parseLocation();
      setRoute(next.route);
      if (next.productId) {
        setActiveProductId(next.productId);
        setActiveColourId(next.colourId);
      }
      if (next.route === 'blog') {
        setActiveBlogSlug(next.blogSlug ?? null);
      }
      if (next.pageSlug) {
        setActivePageSlug(next.pageSlug);
      }
      if (next.route === 'women' || next.route === 'men') {
        setActiveDept(next.route);
      }
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const hydrateAdminWorkspace = useCallback(async () => {
    const data = await api.getAdminBootstrap();
    if (data.dbEngine) setDbEngine(data.dbEngine);
    if (typeof data.resendConfigured === 'boolean') setResendConfigured(data.resendConfigured);
    if (typeof data.stripeConfigured === 'boolean') setStripeConfigured(data.stripeConfigured);
    if (data.stripeMode) setStripeMode(data.stripeMode);
    if (typeof data.geminiConfigured === 'boolean') setGeminiConfigured(data.geminiConfigured);
    if (Array.isArray(data.orders)) {
      setOrders(data.orders.map((o) => ({ ...o, status: normalizeOrderStatus(o.status) })));
    }
    if (Array.isArray(data.returns)) setReturns(data.returns);
    if (Array.isArray(data.dispatches)) setDispatches(data.dispatches);
    if (data.analytics && typeof data.analytics === 'object') setAnalytics(data.analytics);
    if (Array.isArray(data.discounts)) setDiscounts(data.discounts);
    if (Array.isArray(data.campaigns)) setCampaigns(data.campaigns);
    if (Array.isArray(data.broadcasts)) setBroadcasts(data.broadcasts);
    if (Array.isArray(data.abandonedCarts)) setAbandonedCarts(data.abandonedCarts);
    if (Array.isArray(data.activityLog)) setActivityLog(data.activityLog);
    if (Array.isArray(data.team)) setTeam(data.team);
    if (Array.isArray(data.customers)) setUsers(data.customers);
    if (Array.isArray(data.emailTemplates)) setEmailTemplates(data.emailTemplates);
    if (Array.isArray(data.newsletterSubscribers)) setNewsletterSubscribers(data.newsletterSubscribers);
    if (Array.isArray(data.supportInquiries)) setSupportInquiries(data.supportInquiries);
    if (Array.isArray(data.supportAssignees)) setSupportAssignees(data.supportAssignees);
    if (Array.isArray(data.dropWaitlist)) setDropWaitlist(data.dropWaitlist);
  }, []);

  const navigate = useCallback(
    (nextRoute: RoutePath, category?: Category, fit?: FitRange | 'All') => {
      setRoute(nextRoute);
      setPresetCategory(category);
      setPresetFit(fit);
      setSearchQuery('');
      setMiniBagOpen(false);
      if (nextRoute !== 'brands') {
        setSelectedBrandFilter(null);
      }
      if (nextRoute === 'blog') {
        setActiveBlogSlug(null);
      }
      if (
        nextRoute === 'faq' ||
        nextRoute === 'delivery' ||
        nextRoute === 'privacy' ||
        nextRoute === 'terms'
      ) {
        setActivePageSlug(nextRoute);
      }
      if (nextRoute === 'women' || nextRoute === 'men') {
        setActiveDept(nextRoute);
      }
      trackEvent({ type: 'page_view' });
      if (nextRoute === 'checkout') {
        trackEvent({ type: 'checkout_start' });
      }
      const targetPath =
        nextRoute === 'home'
          ? '/'
          : nextRoute === 'product'
            ? `/prd/${FEATURED_PDP_ID}`
            : nextRoute === 'page'
              ? `/p/${activePageSlug || 'faq'}`
              : `/${nextRoute}`;
      if (nextRoute === 'product') {
        setActiveProductId(FEATURED_PDP_ID);
        setActiveColourId(undefined);
      }
      try {
        if (window.location.pathname !== targetPath) {
          window.history.pushState({}, '', targetPath);
        }
      } catch {}
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activePageSlug, trackEvent]
  );

  const openBlogPost = useCallback((slug: string | null) => {
    setRoute('blog');
    setActiveBlogSlug(slug);
    setSearchQuery('');
    setMiniBagOpen(false);
    const targetPath = slug ? `/blog/${slug}` : '/blog';
    try {
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openStorePage = useCallback((slug: string) => {
    const clean = slug.trim().toLowerCase() || 'faq';
    setActivePageSlug(clean);
    setSearchQuery('');
    setMiniBagOpen(false);
    const isCore = clean === 'faq' || clean === 'delivery' || clean === 'privacy' || clean === 'terms';
    setRoute(isCore ? (clean as RoutePath) : 'page');
    const targetPath = isCore ? `/${clean}` : `/p/${clean}`;
    try {
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenCmsLink = useCallback(
    (linkType: CmsLinkType, target: string) => {
      if (linkType === 'blog') {
        openBlogPost(target.trim() || null);
      } else if (linkType === 'page') {
        openStorePage(target.trim() || 'faq');
      } else if (linkType === 'url') {
        if (/^https?:\/\//i.test(target)) {
          window.open(target, '_blank', 'noopener,noreferrer');
        } else {
          navigate('home');
        }
      } else {
        navigate((target as RoutePath) || 'home');
      }
    },
    [openBlogPost, openStorePage, navigate]
  );

  const handleSelectFeaturedBrand = useCallback(
    (brand: FeaturedBrandItem) => {
      setSelectedBrandFilter(brand.name);
      navigate('brands');
    },
    [navigate]
  );

  const openProduct = useCallback(
    (product: Product, colourId?: string) => {
      setActiveProductId(product.id);
      setActiveColourId(colourId ?? product.colourways[0]?.id);
      setActiveDept(product.department);
      setRoute('product');
      setSearchQuery('');
      setMiniBagOpen(false);
      setRecentlyViewedIds((prev) =>
        [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8)
      );
      trackEvent({ type: 'page_view' });
      trackEvent({ type: 'product_click', productId: product.id });
      const cwSuffix = colourId ? `#colourWayId-${colourId}` : '';
      try {
        window.history.pushState({}, '', `/prd/${product.id}${cwSuffix}`);
      } catch {}
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [trackEvent]
  );

  const handleOpenProductById = useCallback(
    (productId: string) => {
      const found = products.find((p) => p.id === productId);
      if (found) openProduct(found);
    },
    [products, openProduct]
  );

  const handleToggleSave = useCallback(
    (productId: string) => {
      const exists = savedIdsRef.current.includes(productId);
      const prod = products.find((p) => p.id === productId);
      const img = prod?.colourways[0]?.image ?? prod?.image;
      triggerFlyToIcon({
        target: 'saved',
        direction: exists ? 'from-icon' : 'to-icon',
        imageSrc: img?.src,
        imagePosition: img?.objectPosition,
      });
      setSavedIds((prev) => {
        const already = prev.includes(productId);
        const next = already ? prev.filter((id) => id !== productId) : [productId, ...prev];
        if (already) {
          showUndoToast(
            prod ? `Removed ${prod.title} from Saved` : 'Removed from Saved Items',
            () => {
              setSavedIds((curr) => {
                const restored = curr.includes(productId) ? curr : [productId, ...curr];
                if (isSignedIn) {
                  void api.saveCustomerSavedIds(restored).catch(() => {});
                }
                return restored;
              });
            }
          );
        } else {
          showToast('Saved for later');
        }
        if (isSignedIn) {
          void api.saveCustomerSavedIds(next).catch(() => {});
        }
        return next;
      });
    },
    [isSignedIn, products, showToast, showUndoToast]
  );

  const handleSubscribeRestock = useCallback(
    (title: string, productId?: string, size?: string, emailOverride?: string) => {
      const targetEmail = (emailOverride || (isSignedIn ? profile.email : '')).trim().toLowerCase();
      if (!productId || !targetEmail) {
        showToast(`Restock alert set for ${title}`);
        return;
      }
      void api
        .subscribeRestockAlert({ productId, size, email: targetEmail })
        .then((res) => {
          showToast(
            res.alreadySubscribed
              ? `You're already on the restock list for ${title}`
              : `Restock alert emailed to ${targetEmail} when ${title} returns`
          );
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'Unable to save restock alert');
        });
    },
    [isSignedIn, profile.email, showToast]
  );

  const scheduleMiniBagOpen = useCallback(
    (delayMs: number) => {
      if (miniBagTimerRef.current !== null) {
        window.clearTimeout(miniBagTimerRef.current);
        miniBagTimerRef.current = null;
      }
      setMiniBagAddedBanner(true);
      if (settings.enableFlyAnimations === false || prefersReducedMotion() || delayMs <= 0) {
        setMiniBagOpen(true);
        return;
      }
      miniBagTimerRef.current = window.setTimeout(() => {
        miniBagTimerRef.current = null;
        setMiniBagOpen(true);
      }, delayMs);
    },
    [settings.enableFlyAnimations]
  );

  const handleAddToBag = useCallback(
    (
      product: Product,
      size: string,
      colour?: Colourway,
      options?: { delayMs?: number; skipMiniBagOpen?: boolean }
    ) => {
      const resolvedColour = colour ?? product.colourways[0];
      const key = `${product.id}__${resolvedColour.id}__${size}`;
      setBag((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i));
        }
        return [
          {
            key,
            productId: product.id,
            colourId: resolvedColour.id,
            colourName: resolvedColour.name,
            size,
            quantity: 1,
          },
          ...prev,
        ];
      });
      trackEvent({ type: 'add_to_bag', productId: product.id });
      const img = resolvedColour?.image ?? product.image;
      triggerFlyToIcon({
        target: 'bag',
        imageSrc: img?.src,
        imagePosition: img?.objectPosition,
        delayMs: options?.delayMs,
      });
      if (!options?.skipMiniBagOpen) {
        scheduleMiniBagOpen(FLY_DURATION_MS - 40);
      }
    },
    [trackEvent, scheduleMiniBagOpen]
  );

  const handleAddLookToBag = useCallback(
    (lookbook: LookbookItem, items: Product[]) => {
      let lastDelay = 0;
      items.forEach((prod, idx) => {
        const cw = prod.colourways[0];
        if (!cw) return;
        const size = prod.sizes[0] ?? 'One Size';
        const delayMs = idx * 95;
        lastDelay = delayMs;
        handleAddToBag(prod, size, cw, { delayMs, skipMiniBagOpen: true });
      });
      if (items.length > 0) {
        scheduleMiniBagOpen(lastDelay + FLY_DURATION_MS - 40);
      }
      showToast(
        lookbook.bundleDiscountPercent > 0
          ? `Added "${lookbook.title}" (${lookbook.bundleDiscountPercent}% bundle discount applied in bag)`
          : `Added "${lookbook.title}" to your bag`
      );
    },
    [handleAddToBag, scheduleMiniBagOpen, showToast]
  );

  const handleMoveAllSavedToBag = useCallback(
    (entries: Array<{ product: Product; size: string; colour: Colourway }>) => {
      if (entries.length === 0) return;
      let lastDelay = 0;
      entries.forEach((entry, idx) => {
        const delayMs = Math.min(idx, 6) * 85;
        lastDelay = delayMs;
        handleAddToBag(entry.product, entry.size, entry.colour, {
          delayMs,
          skipMiniBagOpen: true,
        });
      });
      scheduleMiniBagOpen(lastDelay + FLY_DURATION_MS - 40);
      showToast(
        `Added ${entries.length} saved ${entries.length === 1 ? 'item' : 'items'} to your bag`
      );
    },
    [handleAddToBag, scheduleMiniBagOpen, showToast]
  );

  const handleUpdateQty = useCallback(
    (key: string, delta: number) => {
      const target = bagRef.current.find((i) => i.key === key);
      if (target && target.quantity + delta <= 0) {
        const prod = products.find((p) => p.id === target.productId);
        const cw = prod?.colourways.find((c) => c.id === target.colourId) ?? prod?.colourways[0];
        const img = cw?.image ?? prod?.image;
        triggerFlyToIcon({
          target: 'bag',
          direction: 'from-icon',
          imageSrc: img?.src,
          imagePosition: img?.objectPosition,
        });
      }
      setBag((prev) =>
        prev
          .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
          .filter((i) => i.quantity > 0)
      );
    },
    [products]
  );

  const handleUpdateSize = useCallback((key: string, newSize: string) => {
    setBag((prev) => {
      const target = prev.find((i) => i.key === key);
      if (!target || target.size === newSize) return prev;
      const newKey = `${target.productId}__${target.colourId}__${newSize}`;
      const existing = prev.find((i) => i.key === newKey);
      if (existing) {
        return prev
          .filter((i) => i.key !== key)
          .map((i) => (i.key === newKey ? { ...i, quantity: i.quantity + target.quantity } : i));
      }
      return prev.map((i) => (i.key === key ? { ...i, key: newKey, size: newSize } : i));
    });
  }, []);

  const handleRemoveBagItem = useCallback(
    (key: string) => {
      const target = bagRef.current.find((i) => i.key === key);
      if (target) {
        const prod = products.find((p) => p.id === target.productId);
        const cw = prod?.colourways.find((c) => c.id === target.colourId) ?? prod?.colourways[0];
        const img = cw?.image ?? prod?.image;
        triggerFlyToIcon({
          target: 'bag',
          direction: 'from-icon',
          imageSrc: img?.src,
          imagePosition: img?.objectPosition,
        });
      }
      setBag((prev) => prev.filter((i) => i.key !== key));
      if (target) {
        const prod = products.find((p) => p.id === target.productId);
        showUndoToast(
          prod ? `Removed ${prod.title} from bag` : 'Removed item from bag',
          () => {
            setBag((curr) => {
              const existing = curr.find((i) => i.key === target.key);
              if (existing) {
                return curr.map((i) =>
                  i.key === target.key
                    ? { ...i, quantity: i.quantity + target.quantity }
                    : i
                );
              }
              return [target, ...curr];
            });
          }
        );
      }
    },
    [products, showUndoToast]
  );

  const handleMoveToSaved = useCallback(
    (item: CartItem) => {
      const prod = products.find((p) => p.id === item.productId);
      const cw = prod?.colourways.find((c) => c.id === item.colourId) ?? prod?.colourways[0];
      const img = cw?.image ?? prod?.image;
      triggerFlyToIcon({
        target: 'saved',
        imageSrc: img?.src,
        imagePosition: img?.objectPosition,
      });
      setSavedIds((prev) => (prev.includes(item.productId) ? prev : [item.productId, ...prev]));
      setBag((prev) => prev.filter((i) => i.key !== item.key));
      showToast('Moved to Saved Items');
    },
    [products, showToast]
  );

  const handleApplyPromo = useCallback(
    async (code: string, subtotal: number): Promise<{ valid: boolean; error?: string }> => {
      try {
        const res = await api.validateDiscount(code, subtotal);
        if (res.valid && res.code && res.type && res.value !== undefined) {
          setPromoApplied(true);
          setAppliedPromo({ code: res.code, type: res.type, value: res.value });
          return { valid: true };
        }
        setPromoApplied(false);
        setAppliedPromo(null);
        return { valid: false, error: res.error || 'Invalid promo code.' };
      } catch (err) {
        setPromoApplied(false);
        setAppliedPromo(null);
        return {
          valid: false,
          error: err instanceof Error ? err.message : 'Unable to validate promo code.',
        };
      }
    },
    []
  );

  const removePurchasedFromSaved = useCallback(
    (order: OrderRecord) => {
      if (settings.autoRemoveSavedOnPurchase === false) return;
      const purchasedIds = new Set(
        (order.items ?? []).map((it) => it.productId).filter(Boolean)
      );
      if (purchasedIds.size === 0) return;
      const current = savedIdsRef.current;
      const next = current.filter((id) => !purchasedIds.has(id));
      if (next.length === current.length) return;
      setSavedIds(next);
      if (isSignedIn) {
        void api.saveCustomerSavedIds(next).catch(() => {});
      }
    },
    [isSignedIn, settings.autoRemoveSavedOnPurchase]
  );

  const handlePlaceOrder = useCallback(
    (order: OrderRecord, _emailDelivery: EmailDeliveryResult) => {
      setOrders((prev) => [order, ...prev]);
      setProducts((prev) =>
        prev.map((prod) => {
          const matchingItems = order.items.filter((it) => it.productId === prod.id);
          if (matchingItems.length === 0) return prod;
          const nextVariantStock: Record<string, number> = { ...(prod.variantStock ?? {}) };
          let totalRemoved = 0;
          matchingItems.forEach((it) => {
            const cw =
              prod.colourways.find(
                (c) => c.name.toLowerCase() === it.colourName.toLowerCase()
              ) ?? prod.colourways[0];
            if (!cw) return;
            const currentQty = getVariantStock(prod, cw.id, it.size);
            const key = makeVariantKey(cw.id, it.size);
            nextVariantStock[key] = Math.max(0, currentQty - it.quantity);
            totalRemoved += it.quantity;
          });
          return {
            ...prod,
            variantStock: nextVariantStock,
            stock: Math.max(0, prod.stock - totalRemoved),
          };
        })
      );
      removePurchasedFromSaved(order);
      setBag([]);
      setPromoApplied(false);
      setAppliedPromo(null);
      if (isSignedIn) {
        api
          .getCustomerMe()
          .then((payload) => {
            setOrders(payload.orders);
            setNotifications(payload.notifications);
            if (Array.isArray(payload.savedIds)) {
              const purchasedIds =
                settings.autoRemoveSavedOnPurchase === false
                  ? new Set<string>()
                  : new Set((order.items ?? []).map((it) => it.productId).filter(Boolean));
              setSavedIds(payload.savedIds.filter((id) => !purchasedIds.has(id)));
            }
          })
          .catch(() => {});
      }
      showToast(`Order #${order.orderNumber} confirmed`);
    },
    [isSignedIn, removePurchasedFromSaved, settings.autoRemoveSavedOnPurchase, showToast]
  );

  const handleStripeConfirmed = useCallback(
    (order: OrderRecord) => {
      removePurchasedFromSaved(order);
      setBag([]);
      setPromoApplied(false);
      setAppliedPromo(null);
      setOrders((prev) => {
        const exists = prev.some((o) => o.orderNumber === order.orderNumber);
        return exists
          ? prev.map((o) => (o.orderNumber === order.orderNumber ? order : o))
          : [order, ...prev];
      });
      if (isSignedIn) {
        api
          .getCustomerMe()
          .then((payload) => {
            setOrders(payload.orders);
            setNotifications(payload.notifications);
            if (Array.isArray(payload.savedIds)) {
              const purchasedIds =
                settings.autoRemoveSavedOnPurchase === false
                  ? new Set<string>()
                  : new Set((order.items ?? []).map((it) => it.productId).filter(Boolean));
              setSavedIds(payload.savedIds.filter((id) => !purchasedIds.has(id)));
            }
          })
          .catch(() => {});
      }
      showToast(`Payment confirmed for order #${order.orderNumber}`);
    },
    [isSignedIn, removePurchasedFromSaved, settings.autoRemoveSavedOnPurchase, showToast]
  );

  const handleAddReview = useCallback(
    (productId: string, review: ReviewItem) => {
      api
        .addProductReview(productId, review)
        .then((res) => {
          setCustomReviews((prev) => ({
            ...prev,
            [productId]: res.reviews,
          }));
          showToast('Review published — thank you!');
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'Unable to save review');
        });
    },
    [showToast]
  );

  // ==================== ADMIN MUTATION HANDLERS (REST APIs) ====================

  const handleAddProduct = useCallback(
    (product: Product) => {
      setProducts((prev) => [product, ...prev]);
      api
        .createProduct(product)
        .then(() => showToast(`Published "${product.title}"`))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to save product'));
    },
    [showToast]
  );

  const handleUpdateProduct = useCallback(
    (productId: string, patch: Partial<Product>) => {
      setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, ...patch } : p)));
      api
        .updateProduct(productId, patch)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update product'));
    },
    [showToast]
  );

  const handleDeleteProduct = useCallback(
    (productId: string) => {
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      api
        .deleteProduct(productId)
        .then(() => showToast('Product removed'))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to remove product'));
    },
    [showToast]
  );

  const handleUpdateOrder = useCallback(
    (orderNumber: string, patch: Partial<OrderRecord>) => {
      const existing = orders.find((o) => o.orderNumber === orderNumber);
      const nextCourierId = patch.courierId ?? existing?.courierId;
      const nextCourierName = patch.courier ?? existing?.courier;
      const nextTrackingNumber = patch.trackingNumber ?? existing?.trackingNumber;
      const matchedPartner =
        couriers.find((c) => c.id === nextCourierId) ??
        couriers.find(
          (c) => nextCourierName && c.name.toLowerCase() === nextCourierName.toLowerCase()
        );
      const autoTrackingUrl =
        patch.courierTrackingUrl !== undefined
          ? patch.courierTrackingUrl
          : (patch.trackingNumber !== undefined ||
                patch.courierId !== undefined ||
                patch.courier !== undefined) &&
              matchedPartner &&
              nextTrackingNumber
            ? (buildCarrierTrackingUrl(matchedPartner.trackingUrlTemplate, nextTrackingNumber) ??
              undefined)
            : existing?.courierTrackingUrl;

      const resolvedPatch: Partial<OrderRecord> = {
        ...patch,
        ...(autoTrackingUrl !== undefined ? { courierTrackingUrl: autoTrackingUrl } : {}),
      };
      setOrders((prev) =>
        prev.map((o) => (o.orderNumber === orderNumber ? { ...o, ...resolvedPatch } : o))
      );

      api
        .updateOrder(orderNumber, resolvedPatch)
        .then((res) => {
          setOrders((prev) =>
            prev.map((o) => (o.orderNumber === orderNumber ? res.order : o))
          );
          if (res.dispatches) setDispatches(res.dispatches);
          if (patch.status) {
            if (res.emailDelivery?.sent) {
              showToast(`Order #${orderNumber} updated to ${patch.status} · Resend email sent`);
            } else {
              showToast(`Order #${orderNumber} updated to ${patch.status}`);
            }
          }
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update order'));
    },
    [orders, couriers, showToast]
  );

  const handleUpdateEmailTemplate = useCallback(
    (id: EmailTemplateId, patch: Partial<EmailTemplateRecord>) => {
      setEmailTemplates((prev) =>
        prev.map((tpl) => (tpl.id === id ? { ...tpl, ...patch } : tpl))
      );
      api
        .updateEmailTemplate(id, patch)
        .catch((err) =>
          showToast(err instanceof Error ? err.message : 'Failed to save email template')
        );
    },
    [showToast]
  );

  const handleResetEmailTemplate = useCallback(
    (id: EmailTemplateId) => {
      api
        .resetEmailTemplate(id)
        .then((res) => {
          setEmailTemplates((prev) =>
            prev.map((tpl) => (tpl.id === id ? res.template : tpl))
          );
          showToast(`Reset "${res.template.name}" to default`);
        })
        .catch((err) =>
          showToast(err instanceof Error ? err.message : 'Failed to reset template')
        );
    },
    [showToast]
  );

  const handleAddCourier = useCallback(
    (courier: CourierPartner) => {
      setCouriers((prev) => [courier, ...prev]);
      api
        .createCourier(courier)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to add courier'));
    },
    [showToast]
  );
  const handleUpdateCourier = useCallback(
    (id: string, patch: Partial<CourierPartner>) => {
      setCouriers((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
      api
        .updateCourier(id, patch)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update courier'));
    },
    [showToast]
  );
  const handleDeleteCourier = useCallback(
    (id: string) => {
      setCouriers((prev) => prev.filter((c) => c.id !== id));
      api
        .deleteCourier(id)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to remove courier'));
    },
    [showToast]
  );

  const handleAddCollection = useCallback(
    (col: CollectionItem) => {
      setCollections((prev) => [col, ...prev]);
      api
        .createCollection(col)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to add collection'));
    },
    [showToast]
  );
  const handleUpdateCollection = useCallback(
    (id: string, patch: Partial<CollectionItem>) => {
      setCollections((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
      api
        .updateCollection(id, patch)
        .catch((err) =>
          showToast(err instanceof Error ? err.message : 'Failed to update collection')
        );
    },
    [showToast]
  );
  const handleToggleCollection = useCallback(
    (id: string) => {
      const curr = collections.find((c) => c.id === id);
      if (!curr) return;
      const nextStatus = curr.status === 'Active' ? 'Hidden' : 'Active';
      setCollections((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status: nextStatus } : c))
      );
      api
        .updateCollection(id, { status: nextStatus })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to toggle collection'));
    },
    [collections, showToast]
  );
  const handleDeleteCollection = useCallback(
    (id: string) => {
      setCollections((prev) => prev.filter((c) => c.id !== id));
      api
        .deleteCollection(id)
        .catch((err) =>
          showToast(err instanceof Error ? err.message : 'Failed to delete collection')
        );
    },
    [showToast]
  );

  const handleAddCategory = useCallback(
    (cat: CategoryRecord) => {
      setCategories((prev) => [...prev, cat]);
      api
        .createCategory(cat)
        .then(() => showToast(`Created category "${cat.name}"`))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to add category'));
    },
    [showToast]
  );
  const handleUpdateCategory = useCallback(
    (id: string, patch: Partial<CategoryRecord>) => {
      setCategories((prev) => {
        const current = prev.find((c) => c.id === id);
        if (current && patch.name && patch.name !== current.name) {
          setProducts((prods) =>
            prods.map((p) => (p.category === current.name ? { ...p, category: patch.name! } : p))
          );
        }
        return prev.map((c) => (c.id === id ? { ...c, ...patch } : c));
      });
      api
        .updateCategory(id, patch)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update category'));
    },
    [showToast]
  );
  const handleDeleteCategory = useCallback(
    (id: string) => {
      setCategories((prev) => prev.filter((c) => c.id !== id));
      api
        .deleteCategory(id)
        .then(() => showToast('Category deleted'))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to delete category'));
    },
    [showToast]
  );

  const handleAddDiscount = useCallback(
    (dc: DiscountCode) => {
      setDiscounts((prev) => [dc, ...prev]);
      api
        .createDiscount(dc)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to create discount'));
    },
    [showToast]
  );
  const handleToggleDiscount = useCallback(
    (id: string) => {
      setDiscounts((prev) => prev.map((d) => (d.id === id ? { ...d, active: !d.active } : d)));
      api
        .toggleDiscount(id)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to toggle discount'));
    },
    [showToast]
  );
  const handleDeleteDiscount = useCallback(
    (id: string) => {
      setDiscounts((prev) => prev.filter((d) => d.id !== id));
      api
        .deleteDiscount(id)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to delete discount'));
    },
    [showToast]
  );

  const handleAddCampaign = useCallback(
    (cmp: MarketingCampaign) => {
      setCampaigns((prev) => [cmp, ...prev]);
      api
        .createCampaign(cmp)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to create campaign'));
    },
    [showToast]
  );
  const handleDeleteCampaign = useCallback(
    (id: string) => {
      setCampaigns((prev) => prev.filter((c) => c.id !== id));
      api
        .deleteCampaign(id)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to delete campaign'));
    },
    [showToast]
  );

  const handleSendBroadcast = useCallback(
    (b: EmailBroadcast) => {
      setBroadcasts((prev) => [b, ...prev]);
      api
        .createBroadcast(b)
        .then((res) => {
          setBroadcasts(res.broadcasts);
          const bc = res.broadcast;
          if (bc.deliveryProvider === 'resend') {
            showToast(`Broadcast sent: ${bc.sentCount ?? 0}/${bc.recipients} delivered`);
          } else {
            showToast('Broadcast saved — configure RESEND_API_KEY to email subscribers');
          }
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to send broadcast'));
    },
    [showToast]
  );
  const handleRemindAbandonedCart = useCallback(
    (id: string) => {
      api
        .remindAbandonedCart(id)
        .then((res) => {
          setAbandonedCarts((prev) => prev.map((c) => (c.id === id ? res.cart : c)));
          if (res.emailDelivery.sent) {
            showToast('Recovery email sent via Resend');
          } else if (res.emailDelivery.provider === 'unconfigured') {
            showToast('Configure RESEND_API_KEY to send recovery emails');
          } else {
            showToast(res.emailDelivery.error || 'Could not send recovery email');
          }
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'Failed to send reminder');
        });
    },
    [showToast]
  );

  const handleAddTeamMember = useCallback(
    (member: TeamMember & { password?: string }) => {
      api
        .createTeamMember(member)
        .then((res) => {
          setTeam((prev) => [res.member, ...prev]);
          showToast(`Added ${res.member.name} to team`);
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to invite team member'));
    },
    [showToast]
  );

  const handleUpdateTeamMember = useCallback(
    (id: string, patch: Partial<TeamMember>) => {
      setTeam((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
      api
        .updateTeamMember(id, patch)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update team member'));
    },
    [showToast]
  );

  const handleRemoveTeamMember = useCallback(
    (id: string) => {
      setTeam((prev) => prev.filter((m) => m.id !== id));
      api
        .deleteTeamMember(id)
        .then(() => showToast('Team member removed'))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to remove team member'));
    },
    [showToast]
  );

  const handleAddUser = useCallback(
    (user: CustomerUser) => {
      api
        .createCustomer({
          name: user.name,
          email: user.email,
          tier: user.tier,
          preferredDept: user.preferredDept,
        })
        .then((res) => {
          setUsers((prev) => [res.customer, ...prev]);
          showToast(`Added customer ${res.customer.name}`);
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to add customer'));
    },
    [showToast]
  );

  const handleUpdateUser = useCallback(
    (id: string, patch: Partial<CustomerUser>) => {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
      api
        .updateCustomer(id, patch)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update customer'));
    },
    [showToast]
  );

  const handleRemoveUser = useCallback(
    (id: string) => {
      setUsers((prev) => prev.filter((u) => u.id !== id));
      api
        .deleteCustomer(id)
        .then(() => showToast('Customer removed'))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to remove customer'));
    },
    [showToast]
  );

  const handleMergeUsers = useCallback(
    async (primaryId: string, secondaryId: string) => {
      const res = await api.mergeCustomers(primaryId, secondaryId);
      setUsers((prev) =>
        prev
          .filter((u) => u.id !== res.removedId)
          .map((u) => (u.id === res.customer.id ? res.customer : u))
      );
      showToast(`Merged customer into ${res.customer.name}`);
      return res.customer;
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<StoreSettings>) => {
      setSettings((prev) => ({
        ...prev,
        ...patch,
        pageWidths: {
          ...prev.pageWidths,
          ...(patch.pageWidths ?? {}),
        },
      }));
      if (adminSession) {
        api
          .saveSettings(patch)
          .then((res) => setSettings(res.settings))
          .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to save settings'));
      }
    },
    [adminSession, showToast]
  );

  const handleMigrateCatalog = useCallback(async () => {
    try {
      const res = await api.migrateCatalog();
      setDbEngine(res.dbEngine);
      showToast(
        `Synced ${res.productsCount} products, ${res.categoriesCount} categories & ${res.collectionsCount} collections to ${res.dbEngine}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Migration failed');
    }
  }, [showToast]);

  const handleAddBrand = useCallback(
    (brand: FeaturedBrandItem) => {
      setFeaturedBrands((prev) => [brand, ...prev]);
      api
        .createBrand(brand)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to add brand'));
    },
    [showToast]
  );
  const handleUpdateBrand = useCallback(
    (id: string, patch: Partial<FeaturedBrandItem>) => {
      setFeaturedBrands((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
      api
        .updateBrand(id, patch)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update brand'));
    },
    [showToast]
  );
  const handleDeleteBrand = useCallback(
    (id: string) => {
      setFeaturedBrands((prev) => prev.filter((b) => b.id !== id));
      api
        .deleteBrand(id)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to delete brand'));
    },
    [showToast]
  );

  const handleAddBlogPost = useCallback(
    (post: BlogPost) => {
      setBlogPosts((prev) => [post, ...prev]);
      api
        .createBlogPost(post)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to publish post'));
    },
    [showToast]
  );
  const handleUpdateBlogPost = useCallback(
    (id: string, patch: Partial<BlogPost>) => {
      setBlogPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      api
        .updateBlogPost(id, patch)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update post'));
    },
    [showToast]
  );
  const handleDeleteBlogPost = useCallback(
    (id: string) => {
      setBlogPosts((prev) => prev.filter((p) => p.id !== id));
      api
        .deleteBlogPost(id)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to delete post'));
    },
    [showToast]
  );
  const handleAddBlogCategory = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setBlogCategories((prev) =>
        prev.some((c) => c.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
      );
      api
        .addBlogCategory(clean)
        .catch((err) =>
          showToast(err instanceof Error ? err.message : 'Failed to add blog category')
        );
    },
    [showToast]
  );
  const handleDeleteBlogCategory = useCallback(
    (name: string) => {
      setBlogCategories((prev) => prev.filter((c) => c !== name));
      api
        .deleteBlogCategory(name)
        .catch((err) =>
          showToast(err instanceof Error ? err.message : 'Failed to remove blog category')
        );
    },
    [showToast]
  );

  const handleUpdateTopUtilityBar = useCallback(
    (next: TopUtilityBarConfig) => {
      setTopUtilityBar(next);
      api
        .saveTopUtilityBar(next)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update header bar'));
    },
    [showToast]
  );
  const handleUpdateFooterConfig = useCallback(
    (next: FooterConfig) => {
      setFooterConfig(next);
      api
        .saveFooterConfig(next)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update footer'));
    },
    [showToast]
  );
  const handleSaveExitPopupConfig = useCallback(async (next: ExitPopupConfig) => {
    const res = await api.saveExitPopupConfig(next);
    setExitPopupConfig(res.exitPopupConfig);
  }, []);
  const handleAddNewsletterSubscriber = useCallback(
    async (email: string, source: 'footer' | 'exit_popup' = 'exit_popup') => {
      const res = await api.addNewsletterSubscriber({ email, source });
      setNewsletterSubscribers((prev) => {
        const exists = prev.some((s) => s.id === res.subscriber.id);
        return exists
          ? prev.map((s) => (s.id === res.subscriber.id ? res.subscriber : s))
          : [res.subscriber, ...prev];
      });
    },
    []
  );
  const handleToggleNewsletterSubscriber = useCallback(
    async (id: string, status: 'Active' | 'Unsubscribed') => {
      const res = await api.updateNewsletterSubscriberStatus(id, status);
      setNewsletterSubscribers((prev) =>
        prev.map((s) => (s.id === id ? res.subscriber : s))
      );
    },
    []
  );
  const handleDeleteNewsletterSubscriber = useCallback(async (id: string) => {
    await api.deleteNewsletterSubscriber(id);
    setNewsletterSubscribers((prev) => prev.filter((s) => s.id !== id));
  }, []);
  const handleAddStorePage = useCallback(
    (page: StorePageRecord) => {
      setStorePages((prev) => [...prev, page]);
      api
        .createStorePage(page)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to create page'));
    },
    [showToast]
  );
  const handleUpdateStorePage = useCallback(
    (id: string, patch: Partial<StorePageRecord>) => {
      setStorePages((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      api
        .updateStorePage(id, patch)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update page'));
    },
    [showToast]
  );
  const handleDeleteStorePage = useCallback(
    (id: string) => {
      setStorePages((prev) => prev.filter((p) => p.id !== id));
      api
        .deleteStorePage(id)
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to delete page'));
    },
    [showToast]
  );

  // ==================== CUSTOMER ACCOUNT HANDLERS (REST APIs) ====================

  const handleCustomerSignIn = useCallback(
    (payload: CustomerAccountPayload) => {
      if (payload.profile) setProfile(payload.profile);
      if (Array.isArray(payload.addresses)) setAddresses(payload.addresses);
      if (Array.isArray(payload.notifications)) setNotifications(payload.notifications);
      if (Array.isArray(payload.orders)) {
        setOrders(payload.orders.map((o) => ({ ...o, status: normalizeOrderStatus(o.status) })));
      }
      if (Array.isArray(payload.returns)) setReturns(payload.returns);
      if (Array.isArray(payload.supportInquiries)) {
        setCustomerSupportInquiries(payload.supportInquiries);
      }
      if (Array.isArray(payload.savedIds) || savedIds.length > 0) {
        setSavedIds((prev) => {
          const merged = Array.from(new Set([...(payload.savedIds ?? []), ...prev]));
          void api.saveCustomerSavedIds(merged).catch(() => {});
          return merged;
        });
      }
      setIsSignedIn(true);
      showToast(`Welcome back, ${payload.profile?.name?.split(' ')[0] || 'there'}`);
    },
    [showToast, savedIds.length]
  );

  const handleCustomerSignOut = useCallback(() => {
    setCustomerToken(null);
    setIsSignedIn(false);
    setProfile(DEFAULT_CUSTOMER_PROFILE);
    setAddresses([]);
    setReturns([]);
    setNotifications([]);
    setCustomerSupportInquiries([]);
    if (!adminSession) {
      setOrders([]);
    }
    showToast('Signed out');
  }, [adminSession, showToast]);

  const handleUpdateProfile = useCallback(
    (patch: Partial<CustomerProfile>) => {
      setProfile((prev) => ({ ...prev, ...patch }));
      api
        .updateCustomerProfile(patch)
        .then((res) => setProfile(res.profile))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update profile'));
    },
    [showToast]
  );

  const handleUpdateCustomerPassword = useCallback(
    async (payload: { currentPassword?: string; newPassword: string }) => {
      const res = await api.updateCustomerPassword(payload);
      setProfile((prev) => ({ ...prev, hasPassword: res.hasPassword }));
      showToast('Backup password updated');
    },
    [showToast]
  );

  const handleAddAddress = useCallback(
    (addr: CustomerAddress) => {
      setAddresses((prev) => [addr, ...prev]);
      api
        .addCustomerAddress(addr)
        .then((res) => {
          setAddresses(res.addresses);
          showToast('Delivery address saved');
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to save address'));
    },
    [showToast]
  );
  const handleUpdateAddress = useCallback(
    (id: string, patch: Partial<CustomerAddress>) => {
      setAddresses((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
      api
        .updateCustomerAddress(id, patch)
        .then((res) => {
          setAddresses(res.addresses);
          showToast('Address updated');
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update address'));
    },
    [showToast]
  );
  const handleDeleteAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      api
        .deleteCustomerAddress(id)
        .then((res) => {
          setAddresses(res.addresses);
          showToast('Address removed');
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to delete address'));
    },
    [showToast]
  );
  const handleSetDefaultAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
      api
        .setDefaultCustomerAddress(id)
        .then((res) => {
          setAddresses(res.addresses);
          showToast('Default delivery address updated');
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to set default'));
    },
    [showToast]
  );

  const handleSubmitReturn = useCallback(
    (req: ReturnRequest) => {
      api
        .submitReturnRequest(req)
        .then((res) => {
          setReturns(res.returns);
          setNotifications(res.notifications);
          showToast(`${req.type} request submitted`);
        })
        .catch((err) =>
          showToast(err instanceof Error ? err.message : 'Failed to submit return request')
        );
    },
    [showToast]
  );

  const handleCustomerUpdateOrderAddress = useCallback(
    async (
      orderNumber: string,
      patch: { address: string; city: string; postalCode: string; notes?: string }
    ) => {
      const res = await api.updateCustomerOrderAddress(orderNumber, patch);
      setOrders((prev) =>
        prev.map((o) =>
          o.orderNumber === orderNumber
            ? { ...res.order, status: normalizeOrderStatus(res.order.status) }
            : o
        )
      );
      showToast(`Updated delivery address for #${orderNumber}`);
    },
    [showToast]
  );

  const handleCustomerCancelOrder = useCallback(
    async (orderNumber: string) => {
      const res = await api.cancelCustomerOrder(orderNumber);
      setOrders((prev) =>
        prev.map((o) =>
          o.orderNumber === orderNumber
            ? { ...res.order, status: normalizeOrderStatus(res.order.status) }
            : o
        )
      );
      if (res.notifications) {
        setNotifications(res.notifications);
      }
      api
        .bootstrap()
        .then((boot) => {
          if (Array.isArray(boot.products)) setProducts(boot.products);
        })
        .catch(() => {});
      showToast(`Order #${orderNumber} cancelled`);
    },
    [showToast]
  );

  const handleReviewReturn = useCallback(
    (id: string, status: ReturnStatus, adminNote?: string) => {
      setReturns((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status, adminNote: adminNote ?? r.adminNote } : r))
      );
      api
        .reviewReturn(id, status, adminNote)
        .then((res) => {
          setReturns((prev) => prev.map((r) => (r.id === id ? res.returnRequest : r)));
          if (res.dispatches) setDispatches(res.dispatches);
          showToast(
            res.emailDelivery?.sent
              ? `Return #${id} marked ${status} · Resend update sent`
              : `Return #${id} marked ${status}`
          );
        })
        .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to update return'));
    },
    [showToast]
  );

  const handleMarkNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    api.markCustomerNotificationRead(id).catch(() => {});
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    api.markCustomerNotificationRead().catch(() => {});
  }, []);

  const handleReorder = useCallback(
    (order: OrderRecord) => {
      let added = 0;
      order.items.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return;
        const cw = prod.colourways?.find((c) => c.name === item.colourName) ?? prod.colourways?.[0];
        handleAddToBag(prod, item.size, cw);
        added += 1;
      });
      if (added > 0) {
        showToast(`Added ${added} item(s) from #${order.orderNumber} to bag`);
      } else {
        showToast('Items from this order are no longer available');
      }
    },
    [products, handleAddToBag, showToast]
  );

  const activeProduct = products.find((p) => p.id === activeProductId) ?? products[0];
  const activeBlogPost = useMemo(
    () => (activeBlogSlug ? blogPosts.find((p) => p.slug === activeBlogSlug) ?? null : null),
    [blogPosts, activeBlogSlug]
  );
  const activeCustomPage = useMemo(
    () =>
      storePages.find(
        (p) =>
          p.slug ===
          (route === 'faq' || route === 'delivery' || route === 'privacy' || route === 'terms'
            ? route
            : activePageSlug)
      ) ?? null,
    [storePages, route, activePageSlug]
  );

  useEffect(() => {
    applyRouteSeo({
      route,
      product: route === 'product' ? activeProduct : null,
      blogPost: route === 'blog' ? activeBlogPost : null,
      customPage: activeCustomPage,
      settings,
    });
  }, [route, activeProduct, activeBlogPost, activeCustomPage, settings]);

  const bagCount = useMemo(() => bag.reduce((sum, item) => sum + item.quantity, 0), [bag]);

  const showGlobalSearch =
    searchQuery.trim().length > 0 && !['women', 'men', 'new', 'sale', 'admin', 'docs'].includes(route);

  const isAdminRoute = route === 'admin';
  const isDocsRoute = route === 'docs';
  const isAccountRoute = route === 'account';
  const showStorefrontHeader =
    !isDocsRoute &&
    !(isAdminRoute && (settings.hideHeaderInAdmin ?? true)) &&
    !(isAccountRoute && (settings.hideHeaderInAccount ?? true));
  const showStorefrontFooter =
    !isDocsRoute &&
    !(isAdminRoute && (settings.hideFooterInAdmin ?? true)) &&
    !(isAccountRoute && (settings.hideFooterInAccount ?? true));

  const globalSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products.filter((p) =>
      `${p.brand} ${p.title} ${p.category} ${p.color} ${p.department}`.toLowerCase().includes(q)
    );
  }, [searchQuery, products]);

  return (
    <div
      className="min-h-screen flex flex-col bg-white text-neutral-950"
      data-animations={settings.enableFlyAnimations === false ? 'off' : 'on'}
    >
      {showStorefrontHeader && (
        <Header
          route={route}
          products={products}
          categories={categories}
          collections={collections}
          settings={settings}
          activeDept={activeDept}
          onDeptChange={setActiveDept}
          onNavigate={navigate}
          bagItems={bag}
          bagCount={bagCount}
          savedCount={savedIds.length}
          miniBagOpen={miniBagOpen}
          miniBagAddedBanner={miniBagAddedBanner}
          onToggleMiniBag={() => {
            setMiniBagAddedBanner(false);
            setMiniBagOpen((o) => !o);
          }}
          onCloseMiniBag={() => setMiniBagOpen(false)}
          onRemoveBagItem={handleRemoveBagItem}
          onQuickAdd={(p, size) => handleAddToBag(p, size)}
          onOpenProductById={handleOpenProductById}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={() => {
            if (searchQuery.trim()) {
              trackEvent({ type: 'search' });
            }
            if (
              searchQuery.trim() &&
              [
                'product',
                'admin',
                'account',
                'track',
                'bag',
                'checkout',
                'saved',
                'brands',
                'collections',
                'blog',
                'page',
                'faq',
                'delivery',
                'privacy',
                'terms',
              ].includes(route)
            ) {
              setRoute('home');
            }
          }}
          isSignedIn={isSignedIn}
          adminSignedIn={Boolean(adminSession)}
          customerName={profile.name}
          onSetSignedIn={(next) => {
            if (!next) {
              handleCustomerSignOut();
            } else {
              navigate('account');
            }
          }}
          topUtilityBar={topUtilityBar}
          onCurrencyChange={(currency) => {
            try {
              localStorage.setItem('ovaii_currency_pref', currency);
            } catch {}
            setSettings((prev) => ({ ...prev, currency }));
            if (adminSession) {
              handleUpdateSettings({ currency });
            }
          }}
          onOpenCmsLink={handleOpenCmsLink}
          onOpenImageSearch={() => setImageSearchOpen(true)}
        />
      )}

      <main className="flex-1">
        {showGlobalSearch ? (
          <section className="w-full px-4 sm:px-6 lg:px-8 py-12">
            <div className="flex items-end justify-between gap-4 pb-6 border-b border-neutral-200 mb-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.04em] text-neutral-500">
                  Search results ({globalSearchResults.length})
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-neutral-950">
                  &ldquo;{searchQuery.trim()}&rdquo;
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-semibold text-neutral-700 hover:text-neutral-950 underline underline-offset-4 whitespace-nowrap"
              >
                Clear search
              </button>
            </div>

            {globalSearchResults.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-lg font-bold text-neutral-950">No matching styles found</p>
                <p className="mt-1 text-sm text-neutral-600">
                  Try searching for skater, coat, blazer, satin, hoodie, denim, or sneaker.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10">
                {globalSearchResults.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    currency={settings.currency}
                    showQuickView={settings.enableQuickView !== false}
                    showLowStockBadges={settings.showLowStockBadges !== false}
                    lowStockThreshold={settings.lowStockThreshold ?? 5}
                    onQuickView={setQuickViewProduct}
                    isSaved={savedIds.includes(product.id)}
                    onToggleSave={handleToggleSave}
                    onSelect={(p) => openProduct(p)}
                    onQuickAdd={(p, size) => handleAddToBag(p, size)}
                  />
                ))}
              </div>
            )}
          </section>
        ) : route === 'home' ? (
          <HomeView
            products={products}
            settings={settings}
            featuredBrands={featuredBrands}
            lookbooks={lookbooks}
            onNavigate={navigate}
            onSelectBrand={handleSelectFeaturedBrand}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onSelectProduct={(p) => openProduct(p)}
            onQuickView={setQuickViewProduct}
            onQuickAdd={(p, size) => handleAddToBag(p, size)}
            onAddLookToBag={handleAddLookToBag}
          />
        ) : route === 'product' && activeProduct ? (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center">
                <OvaiiSpinner size="lg" />
              </div>
            }
          >
            <ProductDetailPage
              product={activeProduct}
              products={products}
              settings={settings}
              initialColourId={activeColourId}
              isSaved={savedIds.includes(activeProduct.id)}
              savedIds={savedIds}
              recentlyViewedIds={recentlyViewedIds}
              customReviews={customReviews[activeProduct.id] ?? []}
              customerEmail={isSignedIn ? profile.email : undefined}
              onAddReview={handleAddReview}
              onToggleSave={handleToggleSave}
              onAddToBag={handleAddToBag}
              onNotifyRestock={handleSubscribeRestock}
              onSelectProduct={(p) => openProduct(p)}
              onNavigate={(next) => navigate(next)}
            />
          </Suspense>
        ) : route === 'bag' ? (
          <BagPage
            products={products}
            lookbooks={lookbooks}
            settings={settings}
            items={bag}
            savedIds={savedIds}
            recentlyViewedIds={recentlyViewedIds}
            promoApplied={promoApplied}
            appliedPromo={appliedPromo}
            onApplyPromo={handleApplyPromo}
            onUpdateQty={handleUpdateQty}
            onUpdateSize={handleUpdateSize}
            onRemoveItem={handleRemoveBagItem}
            onMoveToSaved={handleMoveToSaved}
            onToggleSave={handleToggleSave}
            onSelectProduct={(p) => openProduct(p)}
            onQuickAdd={(p, size) => handleAddToBag(p, size)}
            onNavigate={(next) => navigate(next)}
          />
        ) : route === 'checkout' ? (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center">
                <OvaiiSpinner size="lg" />
              </div>
            }
          >
            <CheckoutPage
              products={products}
              couriers={couriers}
              lookbooks={lookbooks}
              settings={settings}
              items={bag}
              promoApplied={promoApplied}
              appliedPromo={appliedPromo}
              appliedPromoCode={appliedPromo?.code}
              customerProfile={isSignedIn ? profile : undefined}
              savedAddresses={isSignedIn ? addresses : undefined}
              isSignedIn={isSignedIn}
              onApplyPromo={handleApplyPromo}
              onClearPromo={() => {
                setPromoApplied(false);
                setAppliedPromo(null);
              }}
              onCustomerSignIn={handleCustomerSignIn}
              stripeConfigured={stripeConfigured}
              stripeMode={stripeMode}
              paystackConfigured={paystackConfigured}
              paystackMode={paystackMode}
              onPlaceOrder={handlePlaceOrder}
              onStripeConfirmed={handleStripeConfirmed}
              onNavigate={(next) => navigate(next)}
            />
          </Suspense>
        ) : route === 'saved' ? (
          <SavedPage
            products={products}
            settings={settings}
            savedIds={savedIds}
            isSignedIn={isSignedIn}
            customerEmail={isSignedIn ? profile.email : undefined}
            onRemove={handleToggleSave}
            onSaveMany={(ids) => {
              setSavedIds((prev) => {
                const merged = Array.from(new Set([...ids, ...prev]));
                if (isSignedIn) {
                  void api.saveCustomerSavedIds(merged).catch(() => {});
                }
                return merged;
              });
              showToast(`Saved ${ids.length} shared style${ids.length === 1 ? '' : 's'} to your wishlist`);
            }}
            onMoveToBag={(p, size, colour) => handleAddToBag(p, size, colour)}
            onMoveAllToBag={handleMoveAllSavedToBag}
            onSelectProduct={(p) => openProduct(p)}
            onNotifyRestock={handleSubscribeRestock}
            onNavigate={(next) => navigate(next)}
          />
        ) : route === 'account' ? (
          isSignedIn ? (
            <Suspense
              fallback={
                <div className="min-h-[60vh] flex items-center justify-center">
                  <OvaiiSpinner size="lg" />
                </div>
              }
            >
              <AccountPage
                profile={profile}
                settings={settings}
                products={products}
                orders={orders}
                savedIds={savedIds}
                recentlyViewedIds={recentlyViewedIds}
                addresses={addresses}
                returns={returns}
                notifications={notifications}
                supportInquiries={customerSupportInquiries}
                onSupportInquiriesChange={setCustomerSupportInquiries}
                requestedTab={requestedAccountTab}
                bagCount={bagCount}
                isSignedIn={isSignedIn}
                onSetSignedIn={(next) => {
                  if (!next) {
                    handleCustomerSignOut();
                  } else {
                    setIsSignedIn(true);
                  }
                }}
                onUpdateProfile={handleUpdateProfile}
                onUpdatePassword={handleUpdateCustomerPassword}
                onAddAddress={handleAddAddress}
                onUpdateAddress={handleUpdateAddress}
                onDeleteAddress={handleDeleteAddress}
                onSetDefaultAddress={handleSetDefaultAddress}
                onSubmitReturn={handleSubmitReturn}
                onUpdateOrderAddress={handleCustomerUpdateOrderAddress}
                onCancelOrder={handleCustomerCancelOrder}
                onMarkNotificationRead={handleMarkNotificationRead}
                onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
                onToggleSave={handleToggleSave}
                onAddToBag={handleAddToBag}
                onReorder={handleReorder}
                onSelectProduct={(p) => openProduct(p)}
                onNotifyBackInStock={(title, productId) =>
                  handleSubscribeRestock(title, productId, undefined, profile.email)
                }
                onNavigate={(next) => navigate(next)}
              />
            </Suspense>
          ) : (
            <CustomerAuthGate
              savedCount={savedIds.length}
              enableEmailOtp={settings.enableEmailOtp !== false}
              onSignIn={handleCustomerSignIn}
              onNavigate={(next) => navigate(next)}
            />
          )
        ) : route === 'track' ? (
          <TrackOrderPage
            orders={orders}
            couriers={couriers}
            settings={settings}
            onNavigate={(next) => navigate(next)}
          />
        ) : route === 'admin' ? (
          adminSession && adminWorkspaceLoading ? (
            <div className="bg-[#121212] min-h-screen flex items-center justify-center px-4">
              <OvaiiSpinner size="lg" tone="light" />
            </div>
          ) : adminSession ? (
            <Suspense
              fallback={
                <div className="bg-[#121212] min-h-screen flex items-center justify-center px-4">
                  <OvaiiSpinner size="lg" tone="light" />
                </div>
              }
            >
              <AdminDashboard
                products={products}
                orders={orders}
                returns={returns}
                dispatches={dispatches}
                collections={collections}
                categories={categories}
                analytics={analytics}
                discounts={discounts}
                campaigns={campaigns}
                broadcasts={broadcasts}
                abandonedCarts={abandonedCarts}
                activityLog={activityLog}
                team={team}
                users={users}
                settings={settings}
                dbEngine={dbEngine}
                resendConfigured={resendConfigured}
                adminSession={adminSession}
                onAdminSignOut={() => {
                  setAdminToken(null);
                  setAdminSession(null);
                  setDispatches([]);
                  setTeam([]);
                  setUsers([]);
                  setAbandonedCarts([]);
                  setActivityLog([]);
                  setBroadcasts([]);
                  setSupportInquiries([]);
                  setSupportAssignees([]);
                  if (!isSignedIn) {
                    setOrders([]);
                    setReturns([]);
                  }
                  showToast('Signed out of Admin Portal');
                }}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onUpdateOrder={handleUpdateOrder}
                onReviewReturn={handleReviewReturn}
                onAddCollection={handleAddCollection}
                onUpdateCollection={handleUpdateCollection}
                onToggleCollection={handleToggleCollection}
                onDeleteCollection={handleDeleteCollection}
                onAddCategory={handleAddCategory}
                onUpdateCategory={handleUpdateCategory}
                onDeleteCategory={handleDeleteCategory}
                onAddDiscount={handleAddDiscount}
                onToggleDiscount={handleToggleDiscount}
                onDeleteDiscount={handleDeleteDiscount}
                onAddCampaign={handleAddCampaign}
                onDeleteCampaign={handleDeleteCampaign}
                onSendBroadcast={handleSendBroadcast}
                onRemindAbandonedCart={handleRemindAbandonedCart}
                onAddTeamMember={handleAddTeamMember}
                onUpdateTeamMember={handleUpdateTeamMember}
                onRemoveTeamMember={handleRemoveTeamMember}
                onAddUser={handleAddUser}
                onUpdateUser={handleUpdateUser}
                onRemoveUser={handleRemoveUser}
                onMergeUsers={handleMergeUsers}
                onUpdateSettings={handleUpdateSettings}
                onMigrateCatalog={handleMigrateCatalog}
                onDispatchesUpdated={setDispatches}
                onNavigate={(next) => navigate(next)}
                featuredBrands={featuredBrands}
                onAddBrand={handleAddBrand}
                onUpdateBrand={handleUpdateBrand}
                onDeleteBrand={handleDeleteBrand}
                blogPosts={blogPosts}
                blogCategories={blogCategories}
                onAddBlogCategory={handleAddBlogCategory}
                onDeleteBlogCategory={handleDeleteBlogCategory}
                onAddBlogPost={handleAddBlogPost}
                onUpdateBlogPost={handleUpdateBlogPost}
                onDeleteBlogPost={handleDeleteBlogPost}
                onPreviewBlog={(slug) => openBlogPost(slug ?? null)}
                topUtilityBar={topUtilityBar}
                onUpdateTopUtilityBar={handleUpdateTopUtilityBar}
                footerConfig={footerConfig}
                onUpdateFooterConfig={handleUpdateFooterConfig}
                storePages={storePages}
                onAddStorePage={handleAddStorePage}
                onUpdateStorePage={handleUpdateStorePage}
                onDeleteStorePage={handleDeleteStorePage}
                onPreviewPage={(slug) => openStorePage(slug)}
                couriers={couriers}
                onAddCourier={handleAddCourier}
                onUpdateCourier={handleUpdateCourier}
                onDeleteCourier={handleDeleteCourier}
                emailTemplates={emailTemplates}
                onUpdateEmailTemplate={handleUpdateEmailTemplate}
                onResetEmailTemplate={handleResetEmailTemplate}
                exitPopupConfig={exitPopupConfig}
                newsletterSubscribers={newsletterSubscribers}
                onSaveExitPopupConfig={handleSaveExitPopupConfig}
                onAddNewsletterSubscriber={handleAddNewsletterSubscriber}
                onToggleNewsletterSubscriber={handleToggleNewsletterSubscriber}
                onDeleteNewsletterSubscriber={handleDeleteNewsletterSubscriber}
                lookbooks={lookbooks}
                onLookbooksChange={setLookbooks}
                supportInquiries={supportInquiries}
                supportAssignees={supportAssignees}
                onSupportInquiriesChange={setSupportInquiries}
                dropWaitlist={dropWaitlist}
                onDropWaitlistChange={setDropWaitlist}
                onProductsReplaced={setProducts}
                geminiConfigured={geminiConfigured}
              />
            </Suspense>
          ) : (
            <AdminAuthGate
              onSignIn={(session) => {
                setAdminSession(session);
                setAdminWorkspaceLoading(true);
                hydrateAdminWorkspace()
                  .then(() => {
                    showToast(`Signed in as ${session.name} (${session.role})`);
                  })
                  .catch((err) => {
                    showToast(
                      err instanceof Error ? err.message : 'Signed in, failed to load admin data'
                    );
                  })
                  .finally(() => {
                    setAdminWorkspaceLoading(false);
                  });
              }}
              onNavigate={(next) => navigate(next)}
            />
          )
        ) : route === 'docs' ? (
          adminSession ? (
            <Suspense
              fallback={
                <div className="bg-[#f4f4f4] min-h-screen flex items-center justify-center px-4">
                  <OvaiiSpinner size="lg" />
                </div>
              }
            >
              <AdminDocsPage
                adminSession={adminSession}
                onAdminSignOut={() => {
                  setAdminToken(null);
                  setAdminSession(null);
                  showToast('Signed out of Owner Docs');
                }}
                onNavigate={(next) => navigate(next)}
              />
            </Suspense>
          ) : (
            <AdminAuthGate
              onSignIn={(session) => {
                setAdminSession(session);
                setAdminWorkspaceLoading(true);
                hydrateAdminWorkspace()
                  .then(() => {
                    showToast(`Signed in as ${session.name} (${session.role})`);
                  })
                  .catch(() => {})
                  .finally(() => {
                    setAdminWorkspaceLoading(false);
                  });
              }}
              onNavigate={(next) => navigate(next)}
            />
          )
        ) : route === 'brands' ? (
          <BrandsPage
            products={products}
            featuredBrands={featuredBrands}
            initialBrand={selectedBrandFilter}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onSelectProduct={(p) => openProduct(p)}
            onQuickAdd={(p, size) => handleAddToBag(p, size)}
            onNavigate={(next) => navigate(next)}
          />
        ) : route === 'collections' ? (
          <CollectionsPage
            collections={collections}
            products={products}
            settings={settings}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onSelectProduct={(p) => openProduct(p)}
            onQuickAdd={(p, size) => handleAddToBag(p, size)}
          />
        ) : route === 'blog' ? (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center">
                <OvaiiSpinner size="lg" />
              </div>
            }
          >
            <BlogPage
              posts={blogPosts}
              categories={blogCategories}
              activeSlug={activeBlogSlug}
              products={products}
              settings={settings}
              savedIds={savedIds}
              onSelectPost={(slug) => openBlogPost(slug)}
              onToggleSave={handleToggleSave}
              onSelectProduct={(p) => openProduct(p)}
              onQuickAdd={(p, size) => handleAddToBag(p, size)}
              onNavigate={(next) => navigate(next)}
            />
          </Suspense>
        ) : route === 'page' ||
          route === 'faq' ||
          route === 'delivery' ||
          route === 'privacy' ||
          route === 'terms' ? (
          <InfoPolicyPage
            slug={
              route === 'faq' ||
              route === 'delivery' ||
              route === 'privacy' ||
              route === 'terms'
                ? route
                : activePageSlug
            }
            storePages={storePages}
            settings={settings}
            onSelectPageSlug={(slug) => openStorePage(slug)}
          />
        ) : (
          <DepartmentView
            route={route === 'product' ? 'women' : route}
            products={products}
            settings={settings}
            storeCategories={categories}
            presetCategory={presetCategory}
            presetFit={presetFit}
            searchQuery={searchQuery}
            onClearSearch={() => setSearchQuery('')}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onSelectProduct={(p) => openProduct(p)}
            onQuickView={setQuickViewProduct}
            onQuickAdd={(p, size) => handleAddToBag(p, size)}
            onNavigate={(next) => navigate(next)}
          />
        )}
      </main>

      {showStorefrontFooter && (
        <Footer
          footerConfig={footerConfig}
          settings={settings}
          onNavigate={(next) => navigate(next)}
          onOpenCmsLink={handleOpenCmsLink}
          onNewsletterSubscribed={(_email, subscriber) => {
            if (subscriber) {
              setNewsletterSubscribers((prev) => {
                const exists = prev.some((s) => s.id === subscriber.id);
                return exists
                  ? prev.map((s) => (s.id === subscriber.id ? subscriber : s))
                  : [subscriber, ...prev];
              });
            }
            showToast('Thanks for joining the OVAII newsletter!');
          }}
        />
      )}

      <ExitIntentPopup
        config={exitPopupConfig}
        route={route}
        onNavigate={(next) => navigate(next)}
        onOpenCmsLink={handleOpenCmsLink}
        onSubscribed={(_email, subscriber) => {
          if (subscriber) {
            setNewsletterSubscribers((prev) => {
              const exists = prev.some((s) => s.id === subscriber.id);
              return exists
                ? prev.map((s) => (s.id === subscriber.id ? subscriber : s))
                : [subscriber, ...prev];
            });
          }
          showToast('Thanks for joining the OVAII newsletter!');
        }}
      />

      <QuickViewModal
        product={quickViewProduct}
        currency={settings.currency}
        isSaved={quickViewProduct ? savedIds.includes(quickViewProduct.id) : false}
        onClose={() => setQuickViewProduct(null)}
        onToggleSave={handleToggleSave}
        onAddToBag={({ productId, colourId, size }) => {
          const prod = products.find((p) => p.id === productId);
          if (!prod) return;
          const cw = prod.colourways.find((c) => c.id === colourId) ?? prod.colourways[0];
          handleAddToBag(prod, size, cw);
        }}
        onOpenFullProduct={(productId) => {
          setQuickViewProduct(null);
          handleOpenProductById(productId);
        }}
        defaultEmail={isSignedIn ? profile.email : undefined}
      />

      <ImageSearchModal
        open={imageSearchOpen}
        currency={settings.currency}
        onClose={() => setImageSearchOpen(false)}
        onOpenProduct={(productId) => {
          setImageSearchOpen(false);
          handleOpenProductById(productId);
        }}
      />

      <SupportWidget
        hidden={route === 'admin' || route === 'docs' || settings.enableSupportWidget === false}
        label={settings.supportWidgetLabel}
        defaultName={isSignedIn ? profile.name : ''}
        defaultEmail={isSignedIn ? profile.email : ''}
        isSignedIn={isSignedIn}
        customerSupportInquiries={customerSupportInquiries}
        onSupportUpdated={setCustomerSupportInquiries}
        onOpenAccountMessages={() => {
          setRequestedAccountTab({ tab: 'messages', nonce: Date.now() });
          navigate('account');
        }}
        bottomOffsetClassName={
          route === 'product' && settings.enableStickyMobileAddToBag !== false
            ? 'bottom-24 md:bottom-5'
            : 'bottom-5'
        }
      />

      <OfflineIndicator />

      {settings.enableFlyAnimations !== false && <FlyToIconLayer />}

      {undoToast && (
        <div
          key={undoToast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-neutral-950 text-white px-4 py-2.5 text-xs font-semibold tracking-[0.01em] shadow-lg flex items-center gap-3 max-w-[calc(100vw-2rem)] anim-fade-in"
        >
          <span className="truncate max-w-[240px] sm:max-w-xs">{undoToast.message}</span>
          <button
            type="button"
            onClick={() => {
              const fn = undoToast.onUndo;
              if (undoTimerRef.current !== null) {
                window.clearTimeout(undoTimerRef.current);
              }
              setUndoToast(null);
              fn();
            }}
            className="text-[#4ade80] hover:text-white font-extrabold uppercase tracking-[0.06em] underline underline-offset-2 shrink-0 cursor-pointer"
          >
            Undo
          </button>
        </div>
      )}

      {toast && !undoToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-neutral-950 text-white px-5 py-2.5 text-xs font-semibold tracking-[0.01em] shadow-lg whitespace-nowrap anim-fade-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
