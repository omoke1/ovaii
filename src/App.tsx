import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountPage } from './components/AccountPage';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminAuthGate, CustomerAuthGate } from './components/AuthGates';
import { BagPage } from './components/BagPage';
import { BlogPage } from './components/BlogPage';
import { CheckoutPage } from './components/CheckoutPage';
import { DepartmentView } from './components/DepartmentView';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { BrandsPage, CollectionsPage, InfoPolicyPage } from './components/InfoAndLandingPages';
import { ProductCard } from './components/ProductCard';
import { ProductDetailPage } from './components/ProductDetailPage';
import { SavedPage } from './components/SavedPage';
import { TrackOrderPage } from './components/TrackOrderPage';
import {
  DEFAULT_ANALYTICS_DATA,
  DEFAULT_CUSTOMER_PROFILE,
  DEFAULT_STORE_SETTINGS,
  INITIAL_ABANDONED_CARTS,
  INITIAL_ACTIVITY_LOG,
  INITIAL_CAMPAIGNS,
  INITIAL_CATEGORIES,
  INITIAL_COLLECTIONS,
  INITIAL_CUSTOMER_ADDRESSES,
  INITIAL_CUSTOMER_NOTIFICATIONS,
  INITIAL_DISCOUNTS,
  INITIAL_EMAIL_BROADCASTS,
  INITIAL_ORDERS,
  INITIAL_RETURN_REQUESTS,
  INITIAL_TEAM,
  INITIAL_USERS,
} from './data/adminSeeds';
import {
  buildCarrierTrackingUrl,
  DEFAULT_BLOG_CATEGORIES,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_TOP_UTILITY_BAR,
  INITIAL_BLOG_POSTS,
  INITIAL_COURIERS,
  INITIAL_FEATURED_BRANDS,
  INITIAL_STORE_PAGES,
} from './data/cmsSeeds';
import { INITIAL_EMAIL_TEMPLATES } from './data/emailTemplatesSeed';
import { FEATURED_PDP_ID, PRODUCTS } from './data/catalog';
import { getVariantStock, makeVariantKey } from './utils/inventory';
import { normalizeOrderStatus, normalizeTeamRole } from './utils/layout';
import {
  createOrderDispatches,
  createReturnDispatches,
  createTestEmailDispatch,
} from './utils/notifications';
import { applyRouteSeo } from './utils/seo';
import type {
  AbandonedCartRecord,
  ActivityEntry,
  AdminSession,
  AnalyticsData,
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
  EmailBroadcast,
  EmailTemplateId,
  EmailTemplateRecord,
  FeaturedBrandItem,
  FitRange,
  FooterConfig,
  MarketingCampaign,
  NotificationDispatch,
  OrderRecord,
  Product,
  ReturnRequest,
  ReturnStatus,
  ReviewItem,
  RoutePath,
  StorePageRecord,
  StoreSettings,
  TeamMember,
  TopUtilityBarConfig,
} from './types';

const KEYS = {
  products: 'ovaii_products_v1',
  bag: 'ovaii_bag_v1',
  saved: 'ovaii_saved_v1',
  recent: 'ovaii_recent_v1',
  orders: 'ovaii_orders_v2',
  reviews: 'ovaii_reviews_v1',
  team: 'ovaii_team_v2',
  users: 'ovaii_users_v2',
  settings: 'ovaii_settings_v3',
  profile: 'ovaii_profile_v1',
  collections: 'ovaii_collections_v2',
  categories: 'ovaii_categories_v1',
  analytics: 'ovaii_analytics_v1',
  discounts: 'ovaii_discounts_v2',
  campaigns: 'ovaii_campaigns_v2',
  broadcasts: 'ovaii_broadcasts_v1',
  abandoned: 'ovaii_abandoned_v1',
  activity: 'ovaii_activity_v1',
  addresses: 'ovaii_addresses_v1',
  returns: 'ovaii_returns_v1',
  notifications: 'ovaii_notifications_v1',
  dispatches: 'ovaii_dispatches_v1',
  brands: 'ovaii_brands_v1',
  blog: 'ovaii_blog_v1',
  blogCategories: 'ovaii_blog_categories_v1',
  topBar: 'ovaii_topbar_v1',
  footer: 'ovaii_footer_v1',
  pages: 'ovaii_pages_v1',
  couriers: 'ovaii_couriers_v1',
  emailTemplates: 'ovaii_email_templates_v1',
  signedIn: 'ovaii_signed_in_v2',
  adminSession: 'ovaii_admin_session_v1',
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
  if (path.endsWith('/brands')) return { route: 'brands' };
  if (path.endsWith('/collections')) return { route: 'collections' };
  if (path.endsWith('/faq')) return { route: 'faq', pageSlug: 'faq' };
  if (path.endsWith('/delivery')) return { route: 'delivery', pageSlug: 'delivery' };
  if (path.endsWith('/privacy')) return { route: 'privacy', pageSlug: 'privacy' };
  if (path.endsWith('/terms')) return { route: 'terms', pageSlug: 'terms' };
  return { route: 'home' };
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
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
  const [toast, setToast] = useState<string | null>(null);

  // Live persisted platform state
  const [products, setProducts] = useState<Product[]>(() => loadJson<Product[]>(KEYS.products, PRODUCTS));
  const [bag, setBag] = useState<CartItem[]>(() => loadJson<CartItem[]>(KEYS.bag, []));
  const [savedIds, setSavedIds] = useState<string[]>(() => loadJson<string[]>(KEYS.saved, []));
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    loadJson<string[]>(KEYS.recent, [])
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() => {
    const raw = loadJson<OrderRecord[]>(KEYS.orders, INITIAL_ORDERS);
    return raw.map((o) => ({ ...o, status: normalizeOrderStatus(o.status) }));
  });
  const [customReviews, setCustomReviews] = useState<Record<string, ReviewItem[]>>(() =>
    loadJson<Record<string, ReviewItem[]>>(KEYS.reviews, {})
  );
  const [collections, setCollections] = useState<CollectionItem[]>(() =>
    loadJson<CollectionItem[]>(KEYS.collections, INITIAL_COLLECTIONS)
  );
  const [categories, setCategories] = useState<CategoryRecord[]>(() =>
    loadJson<CategoryRecord[]>(KEYS.categories, INITIAL_CATEGORIES)
  );
  const [analytics, setAnalytics] = useState<AnalyticsData>(() => {
    const saved = loadJson<Partial<AnalyticsData>>(KEYS.analytics, {});
    return {
      ...DEFAULT_ANALYTICS_DATA,
      ...saved,
      productClickMap: {
        ...DEFAULT_ANALYTICS_DATA.productClickMap,
        ...(saved.productClickMap ?? {}),
      },
    };
  });
  const [discounts, setDiscounts] = useState<DiscountCode[]>(() =>
    loadJson<DiscountCode[]>(KEYS.discounts, INITIAL_DISCOUNTS)
  );
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>(() =>
    loadJson<MarketingCampaign[]>(KEYS.campaigns, INITIAL_CAMPAIGNS)
  );
  const [broadcasts, setBroadcasts] = useState<EmailBroadcast[]>(() =>
    loadJson<EmailBroadcast[]>(KEYS.broadcasts, INITIAL_EMAIL_BROADCASTS)
  );
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCartRecord[]>(() =>
    loadJson<AbandonedCartRecord[]>(KEYS.abandoned, INITIAL_ABANDONED_CARTS)
  );
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>(() =>
    loadJson<ActivityEntry[]>(KEYS.activity, INITIAL_ACTIVITY_LOG)
  );
  const [team, setTeam] = useState<TeamMember[]>(() => {
    const raw = loadJson<TeamMember[]>(KEYS.team, INITIAL_TEAM);
    return raw.map((m) => ({ ...m, role: normalizeTeamRole(m.role) }));
  });
  const [users, setUsers] = useState<CustomerUser[]>(() =>
    loadJson<CustomerUser[]>(KEYS.users, INITIAL_USERS)
  );
  const [settings, setSettings] = useState<StoreSettings>(() => {
    const saved = loadJson<Partial<StoreSettings>>(KEYS.settings, {});
    return {
      ...DEFAULT_STORE_SETTINGS,
      ...saved,
      pageWidths: {
        ...DEFAULT_STORE_SETTINGS.pageWidths,
        ...(saved.pageWidths ?? {}),
      },
    };
  });
  const [profile, setProfile] = useState<CustomerProfile>(() =>
    loadJson<CustomerProfile>(KEYS.profile, DEFAULT_CUSTOMER_PROFILE)
  );
  const [addresses, setAddresses] = useState<CustomerAddress[]>(() =>
    loadJson<CustomerAddress[]>(KEYS.addresses, INITIAL_CUSTOMER_ADDRESSES)
  );
  const [returns, setReturns] = useState<ReturnRequest[]>(() =>
    loadJson<ReturnRequest[]>(KEYS.returns, INITIAL_RETURN_REQUESTS)
  );
  const [notifications, setNotifications] = useState<CustomerNotification[]>(() =>
    loadJson<CustomerNotification[]>(KEYS.notifications, INITIAL_CUSTOMER_NOTIFICATIONS)
  );
  const [dispatches, setDispatches] = useState<NotificationDispatch[]>(() =>
    loadJson<NotificationDispatch[]>(KEYS.dispatches, [])
  );
  const [featuredBrands, setFeaturedBrands] = useState<FeaturedBrandItem[]>(() =>
    loadJson<FeaturedBrandItem[]>(KEYS.brands, INITIAL_FEATURED_BRANDS)
  );
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(() =>
    loadJson<BlogPost[]>(KEYS.blog, INITIAL_BLOG_POSTS)
  );
  const [blogCategories, setBlogCategories] = useState<string[]>(() =>
    loadJson<string[]>(KEYS.blogCategories, DEFAULT_BLOG_CATEGORIES)
  );
  const [topUtilityBar, setTopUtilityBar] = useState<TopUtilityBarConfig>(() => ({
    ...DEFAULT_TOP_UTILITY_BAR,
    ...loadJson<Partial<TopUtilityBarConfig>>(KEYS.topBar, {}),
  }));
  const [footerConfig, setFooterConfig] = useState<FooterConfig>(() => ({
    ...DEFAULT_FOOTER_CONFIG,
    ...loadJson<Partial<FooterConfig>>(KEYS.footer, {}),
  }));
  const [storePages, setStorePages] = useState<StorePageRecord[]>(() =>
    loadJson<StorePageRecord[]>(KEYS.pages, INITIAL_STORE_PAGES)
  );
  const [couriers, setCouriers] = useState<CourierPartner[]>(() =>
    loadJson<CourierPartner[]>(KEYS.couriers, INITIAL_COURIERS)
  );
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplateRecord[]>(() => {
    const saved = loadJson<EmailTemplateRecord[]>(KEYS.emailTemplates, INITIAL_EMAIL_TEMPLATES);
    if (!Array.isArray(saved) || saved.length === 0) return INITIAL_EMAIL_TEMPLATES;
    return INITIAL_EMAIL_TEMPLATES.map(
      (seed) => saved.find((s) => s.id === seed.id) ?? seed
    );
  });
  const [isSignedIn, setIsSignedIn] = useState<boolean>(() =>
    loadJson<boolean>(KEYS.signedIn, false)
  );
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() =>
    loadJson<AdminSession | null>(KEYS.adminSession, null)
  );

  useEffect(() => {
    try { localStorage.setItem(KEYS.products, JSON.stringify(products)); } catch {}
  }, [products]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.bag, JSON.stringify(bag)); } catch {}
  }, [bag]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.saved, JSON.stringify(savedIds)); } catch {}
  }, [savedIds]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.recent, JSON.stringify(recentlyViewedIds)); } catch {}
  }, [recentlyViewedIds]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.orders, JSON.stringify(orders)); } catch {}
  }, [orders]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.reviews, JSON.stringify(customReviews)); } catch {}
  }, [customReviews]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.collections, JSON.stringify(collections)); } catch {}
  }, [collections]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.categories, JSON.stringify(categories)); } catch {}
  }, [categories]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.analytics, JSON.stringify(analytics)); } catch {}
  }, [analytics]);
  useEffect(() => {
    try {
      const marker = 'ovaii_visitor_session_v1';
      if (!sessionStorage.getItem(marker)) {
        sessionStorage.setItem(marker, '1');
        setAnalytics((prev) => ({
          ...prev,
          visitors: prev.visitors + 1,
          pageViews: prev.pageViews + 1,
        }));
      }
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem(KEYS.discounts, JSON.stringify(discounts)); } catch {}
  }, [discounts]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.campaigns, JSON.stringify(campaigns)); } catch {}
  }, [campaigns]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.broadcasts, JSON.stringify(broadcasts)); } catch {}
  }, [broadcasts]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.abandoned, JSON.stringify(abandonedCarts)); } catch {}
  }, [abandonedCarts]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.activity, JSON.stringify(activityLog)); } catch {}
  }, [activityLog]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.team, JSON.stringify(team)); } catch {}
  }, [team]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.users, JSON.stringify(users)); } catch {}
  }, [users]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.settings, JSON.stringify(settings)); } catch {}
  }, [settings]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.profile, JSON.stringify(profile)); } catch {}
  }, [profile]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.addresses, JSON.stringify(addresses)); } catch {}
  }, [addresses]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.returns, JSON.stringify(returns)); } catch {}
  }, [returns]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.notifications, JSON.stringify(notifications)); } catch {}
  }, [notifications]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.dispatches, JSON.stringify(dispatches)); } catch {}
  }, [dispatches]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.brands, JSON.stringify(featuredBrands)); } catch {}
  }, [featuredBrands]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.blog, JSON.stringify(blogPosts)); } catch {}
  }, [blogPosts]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.blogCategories, JSON.stringify(blogCategories)); } catch {}
  }, [blogCategories]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.topBar, JSON.stringify(topUtilityBar)); } catch {}
  }, [topUtilityBar]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.footer, JSON.stringify(footerConfig)); } catch {}
  }, [footerConfig]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.pages, JSON.stringify(storePages)); } catch {}
  }, [storePages]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.couriers, JSON.stringify(couriers)); } catch {}
  }, [couriers]);
  useEffect(() => {
    try { localStorage.setItem(KEYS.emailTemplates, JSON.stringify(emailTemplates)); } catch {}
  }, [emailTemplates]);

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
    try { localStorage.setItem(KEYS.signedIn, JSON.stringify(isSignedIn)); } catch {}
  }, [isSignedIn]);
  useEffect(() => {
    try {
      if (adminSession) {
        localStorage.setItem(KEYS.adminSession, JSON.stringify(adminSession));
      } else {
        localStorage.removeItem(KEYS.adminSession);
      }
    } catch {}
  }, [adminSession]);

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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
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
      setAnalytics((prev) => ({
        ...prev,
        pageViews: prev.pageViews + 1,
        checkoutStarts: nextRoute === 'checkout' ? prev.checkoutStarts + 1 : prev.checkoutStarts,
      }));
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
    [activePageSlug]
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

  const openProduct = useCallback((product: Product, colourId?: string) => {
    setActiveProductId(product.id);
    setActiveColourId(colourId ?? product.colourways[0]?.id);
    setActiveDept(product.department);
    setRoute('product');
    setSearchQuery('');
    setMiniBagOpen(false);
    setRecentlyViewedIds((prev) =>
      [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8)
    );
    setAnalytics((prev) => ({
      ...prev,
      pageViews: prev.pageViews + 1,
      productClicks: prev.productClicks + 1,
      productClickMap: {
        ...prev.productClickMap,
        [product.id]: (prev.productClickMap[product.id] ?? 0) + 1,
      },
    }));
    const cwSuffix = colourId ? `#colourWayId-${colourId}` : '';
    try {
      window.history.pushState({}, '', `/prd/${product.id}${cwSuffix}`);
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenProductById = useCallback(
    (productId: string) => {
      const found = products.find((p) => p.id === productId);
      if (found) openProduct(found);
    },
    [products, openProduct]
  );

  const handleToggleSave = useCallback(
    (productId: string) => {
      setSavedIds((prev) => {
        const exists = prev.includes(productId);
        showToast(exists ? 'Removed from Saved Items' : 'Saved for later');
        return exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
      });
    },
    [showToast]
  );

  const handleAddToBag = useCallback((product: Product, size: string, colour?: Colourway) => {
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
    setAnalytics((prev) => ({
      ...prev,
      addToBagClicks: prev.addToBagClicks + 1,
    }));
    setMiniBagAddedBanner(true);
    setMiniBagOpen(true);
  }, []);

  const handleUpdateQty = useCallback((key: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  }, []);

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

  const handleRemoveBagItem = useCallback((key: string) => {
    setBag((prev) => prev.filter((i) => i.key !== key));
  }, []);

  const handleMoveToSaved = useCallback(
    (item: CartItem) => {
      setSavedIds((prev) => (prev.includes(item.productId) ? prev : [item.productId, ...prev]));
      setBag((prev) => prev.filter((i) => i.key !== item.key));
      showToast('Moved to Saved Items');
    },
    [showToast]
  );

  const handleApplyPromo = useCallback(
    (code: string) => {
      const valid = code.trim().toUpperCase() === settings.promoCode.trim().toUpperCase();
      setPromoApplied(valid);
      return valid;
    },
    [settings.promoCode]
  );

  const handlePlaceOrder = useCallback(
    (order: OrderRecord) => {
      setOrders((prev) => [order, ...prev]);
      // Decrement variant-level inventory and total stock for each purchased item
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
      setDispatches((prev) => [
        ...createOrderDispatches(order, settings, 'order_confirmed', emailTemplates),
        ...prev,
      ].slice(0, 80));
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          title: `Order #${order.orderNumber} confirmed`,
          message: `Thank you for your order! Your invoice and tracking link are ready for email and WhatsApp delivery.`,
          type: 'order',
          timestamp: 'Just now',
          read: false,
        },
        ...prev,
      ]);
      setBag([]);
      setPromoApplied(false);
      setUsers((prev) => {
        const existing = prev.find((u) => u.email.toLowerCase() === order.email.toLowerCase());
        if (existing) {
          return prev.map((u) =>
            u.id === existing.id
              ? {
                  ...u,
                  ordersCount: u.ordersCount + 1,
                  totalSpend: Number((u.totalSpend + order.total).toFixed(2)),
                }
              : u
          );
        }
        return [
          {
            id: `u-${Date.now()}`,
            name: order.customerName,
            email: order.email,
            tier: 'Standard',
            status: 'Active',
            ordersCount: 1,
            totalSpend: order.total,
            joinedAt: order.placedAt,
            preferredDept: 'women',
          },
          ...prev,
        ];
      });
    },
    [settings]
  );

  const handleAddReview = useCallback(
    (productId: string, review: ReviewItem) => {
      setCustomReviews((prev) => ({
        ...prev,
        [productId]: [review, ...(prev[productId] ?? [])],
      }));
      showToast('Review submitted — thank you!');
    },
    [showToast]
  );

  const logActivity = useCallback(
    (action: string, category: ActivityEntry['category'], actor = 'Clara Bennett') => {
      const entry: ActivityEntry = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actor,
        action,
        category,
        timestamp: new Date().toLocaleString('en-GB', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setActivityLog((prev) => [entry, ...prev].slice(0, 60));
    },
    []
  );

  // Admin handlers
  const handleAddProduct = useCallback(
    (product: Product) => {
      setProducts((prev) => [product, ...prev]);
      logActivity(`Published product "${product.title}"`, 'product');
      showToast(`Published "${product.title}"`);
    },
    [showToast, logActivity]
  );

  const handleUpdateProduct = useCallback(
    (productId: string, patch: Partial<Product>) => {
      setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, ...patch } : p)));
      if (patch.title || patch.status) {
        logActivity(`Updated product ${patch.title ?? productId}`, 'product');
      }
    },
    [logActivity]
  );

  const handleDeleteProduct = useCallback(
    (productId: string) => {
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      logActivity(`Deleted product #${productId.slice(-5)}`, 'product');
      showToast('Product removed');
    },
    [showToast, logActivity]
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
          : (patch.trackingNumber !== undefined || patch.courierId !== undefined || patch.courier !== undefined) &&
              matchedPartner &&
              nextTrackingNumber
            ? (buildCarrierTrackingUrl(matchedPartner.trackingUrlTemplate, nextTrackingNumber) ?? undefined)
            : existing?.courierTrackingUrl;

      const resolvedPatch: Partial<OrderRecord> = {
        ...patch,
        ...(autoTrackingUrl !== undefined ? { courierTrackingUrl: autoTrackingUrl } : {}),
      };
      const updated = existing ? { ...existing, ...resolvedPatch } : null;
      setOrders((prev) =>
        prev.map((o) => (o.orderNumber === orderNumber ? { ...o, ...resolvedPatch } : o))
      );
      if (patch.status && updated) {
        const nextEvent =
          patch.status === 'Shipped'
            ? 'shipped'
            : patch.status === 'Delivered'
              ? 'delivered'
              : 'status_update';
        setDispatches((prev) => [
          ...createOrderDispatches(updated, settings, nextEvent, emailTemplates),
          ...prev,
        ].slice(0, 80));
        logActivity(`Order #${orderNumber} updated to ${patch.status}`, 'order');
        showToast(`Order #${orderNumber} updated to ${patch.status}`);
      } else if (patch.paymentStatus) {
        logActivity(`Order #${orderNumber} payment marked ${patch.paymentStatus}`, 'order');
      }
    },
    [orders, couriers, settings, emailTemplates, showToast, logActivity]
  );

  const handleUpdateEmailTemplate = useCallback(
    (id: EmailTemplateId, patch: Partial<EmailTemplateRecord>) => {
      setEmailTemplates((prev) =>
        prev.map((tpl) => (tpl.id === id ? { ...tpl, ...patch } : tpl))
      );
    },
    []
  );

  const handleResetEmailTemplate = useCallback(
    (id: EmailTemplateId) => {
      const seed = INITIAL_EMAIL_TEMPLATES.find((t) => t.id === id);
      if (!seed) return;
      setEmailTemplates((prev) => prev.map((tpl) => (tpl.id === id ? seed : tpl)));
      logActivity(`Reset email template "${seed.name}" to default`, 'cms');
    },
    [logActivity]
  );

  const handleSendTestEmail = useCallback(
    (payload: {
      template: EmailTemplateRecord;
      recipientEmail: string;
      subject: string;
      plainBody: string;
      htmlBody: string;
      orderNumber?: string;
    }) => {
      const entry = createTestEmailDispatch({
        recipientEmail: payload.recipientEmail,
        subject: payload.subject,
        body: payload.plainBody,
        orderNumber: payload.orderNumber,
      });
      setDispatches((prev) => [entry, ...prev].slice(0, 80));
      logActivity(
        `Sent test "${payload.template.name}" email to ${payload.recipientEmail}`,
        'marketing'
      );
      showToast(`Test email queued for ${payload.recipientEmail}`);
    },
    [logActivity, showToast]
  );

  const handleAddCourier = useCallback(
    (courier: CourierPartner) => {
      setCouriers((prev) => [courier, ...prev]);
      logActivity(`Added courier partner "${courier.name}"`, 'order');
    },
    [logActivity]
  );
  const handleUpdateCourier = useCallback((id: string, patch: Partial<CourierPartner>) => {
    setCouriers((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);
  const handleDeleteCourier = useCallback(
    (id: string) => {
      setCouriers((prev) => prev.filter((c) => c.id !== id));
      logActivity('Removed courier partner', 'order');
    },
    [logActivity]
  );

  const handleAddCollection = useCallback(
    (col: CollectionItem) => {
      setCollections((prev) => [col, ...prev]);
      logActivity(`Created collection "${col.name}"`, 'collection');
    },
    [logActivity]
  );
  const handleUpdateCollection = useCallback((id: string, patch: Partial<CollectionItem>) => {
    setCollections((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);
  const handleToggleCollection = useCallback((id: string) => {
    setCollections((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: c.status === 'Active' ? 'Hidden' : 'Active' } : c))
    );
  }, []);
  const handleDeleteCollection = useCallback(
    (id: string) => {
      setCollections((prev) => prev.filter((c) => c.id !== id));
      logActivity('Deleted a collection', 'collection');
    },
    [logActivity]
  );

  const handleAddCategory = useCallback(
    (cat: CategoryRecord) => {
      setCategories((prev) => [...prev, cat]);
      logActivity(`Created category "${cat.name}"`, 'category');
      showToast(`Created category "${cat.name}"`);
    },
    [logActivity, showToast]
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
      if (patch.name) {
        logActivity(`Updated category "${patch.name}"`, 'category');
      }
    },
    [logActivity]
  );
  const handleDeleteCategory = useCallback(
    (id: string) => {
      setCategories((prev) => prev.filter((c) => c.id !== id));
      logActivity('Deleted a category', 'category');
      showToast('Category deleted');
    },
    [logActivity, showToast]
  );

  const handleAddDiscount = useCallback(
    (dc: DiscountCode) => {
      setDiscounts((prev) => [dc, ...prev]);
      logActivity(`Created discount code ${dc.code}`, 'marketing');
    },
    [logActivity]
  );
  const handleToggleDiscount = useCallback((id: string) => {
    setDiscounts((prev) => prev.map((d) => (d.id === id ? { ...d, active: !d.active } : d)));
  }, []);
  const handleDeleteDiscount = useCallback((id: string) => {
    setDiscounts((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const handleAddCampaign = useCallback(
    (cmp: MarketingCampaign) => {
      setCampaigns((prev) => [cmp, ...prev]);
      logActivity(`Launched campaign "${cmp.name}"`, 'marketing');
    },
    [logActivity]
  );
  const handleDeleteCampaign = useCallback((id: string) => {
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleSendBroadcast = useCallback(
    (b: EmailBroadcast) => {
      setBroadcasts((prev) => [b, ...prev]);
      logActivity(`Sent email broadcast "${b.subject}"`, 'marketing');
    },
    [logActivity]
  );
  const handleRemindAbandonedCart = useCallback(
    (id: string) => {
      setAbandonedCarts((prev) => prev.map((c) => (c.id === id ? { ...c, reminded: true } : c)));
      logActivity('Sent abandoned cart reminder', 'marketing');
    },
    [logActivity]
  );

  const handleAddTeamMember = useCallback(
    (member: TeamMember) => {
      setTeam((prev) => [member, ...prev]);
      showToast(`Invited ${member.name} to team`);
    },
    [showToast]
  );

  const handleUpdateTeamMember = useCallback((id: string, patch: Partial<TeamMember>) => {
    setTeam((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, []);

  const handleRemoveTeamMember = useCallback(
    (id: string) => {
      setTeam((prev) => prev.filter((m) => m.id !== id));
      showToast('Team member removed');
    },
    [showToast]
  );

  const handleAddUser = useCallback(
    (user: CustomerUser) => {
      setUsers((prev) => [user, ...prev]);
      showToast(`Added customer ${user.name}`);
    },
    [showToast]
  );

  const handleUpdateUser = useCallback((id: string, patch: Partial<CustomerUser>) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  }, []);

  const handleRemoveUser = useCallback(
    (id: string) => {
      setUsers((prev) => prev.filter((u) => u.id !== id));
      showToast('Customer removed');
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback((patch: Partial<StoreSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddBrand = useCallback(
    (brand: FeaturedBrandItem) => {
      setFeaturedBrands((prev) => [brand, ...prev]);
      logActivity(`Added featured brand "${brand.name}"`, 'cms');
    },
    [logActivity]
  );
  const handleUpdateBrand = useCallback((id: string, patch: Partial<FeaturedBrandItem>) => {
    setFeaturedBrands((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }, []);
  const handleDeleteBrand = useCallback(
    (id: string) => {
      setFeaturedBrands((prev) => prev.filter((b) => b.id !== id));
      logActivity('Removed featured brand', 'cms');
    },
    [logActivity]
  );

  const handleAddBlogPost = useCallback(
    (post: BlogPost) => {
      setBlogPosts((prev) => [post, ...prev]);
      logActivity(`Published blog post "${post.title}"`, 'cms');
    },
    [logActivity]
  );
  const handleUpdateBlogPost = useCallback((id: string, patch: Partial<BlogPost>) => {
    setBlogPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);
  const handleDeleteBlogPost = useCallback(
    (id: string) => {
      setBlogPosts((prev) => prev.filter((p) => p.id !== id));
      logActivity('Deleted blog post', 'cms');
    },
    [logActivity]
  );
  const handleAddBlogCategory = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setBlogCategories((prev) =>
        prev.some((c) => c.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
      );
      logActivity(`Created blog category "${clean}"`, 'cms');
    },
    [logActivity]
  );
  const handleDeleteBlogCategory = useCallback(
    (name: string) => {
      setBlogCategories((prev) => prev.filter((c) => c !== name));
      logActivity(`Removed blog category "${name}"`, 'cms');
    },
    [logActivity]
  );

  const handleUpdateTopUtilityBar = useCallback(
    (next: TopUtilityBarConfig) => {
      setTopUtilityBar(next);
      logActivity('Updated top utility bar settings', 'cms');
    },
    [logActivity]
  );
  const handleUpdateFooterConfig = useCallback(
    (next: FooterConfig) => {
      setFooterConfig(next);
      logActivity('Updated storefront footer layout', 'cms');
    },
    [logActivity]
  );
  const handleAddStorePage = useCallback(
    (page: StorePageRecord) => {
      setStorePages((prev) => [...prev, page]);
      logActivity(`Created storefront page "${page.title}"`, 'cms');
    },
    [logActivity]
  );
  const handleUpdateStorePage = useCallback((id: string, patch: Partial<StorePageRecord>) => {
    setStorePages((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);
  const handleDeleteStorePage = useCallback(
    (id: string) => {
      setStorePages((prev) => prev.filter((p) => p.id !== id));
      logActivity('Deleted custom storefront page', 'cms');
    },
    [logActivity]
  );

  const handleUpdateProfile = useCallback((patch: Partial<CustomerProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddAddress = useCallback(
    (addr: CustomerAddress) => {
      setAddresses((prev) => [addr, ...prev]);
      showToast('Delivery address saved');
    },
    [showToast]
  );
  const handleUpdateAddress = useCallback(
    (id: string, patch: Partial<CustomerAddress>) => {
      setAddresses((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
      showToast('Address updated');
    },
    [showToast]
  );
  const handleDeleteAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => {
        const next = prev.filter((a) => a.id !== id);
        if (next.length > 0 && !next.some((a) => a.isDefault)) {
          next[0] = { ...next[0], isDefault: true };
        }
        return next;
      });
      showToast('Address removed');
    },
    [showToast]
  );
  const handleSetDefaultAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
      showToast('Default delivery address updated');
    },
    [showToast]
  );

  const handleSubmitReturn = useCallback(
    (req: ReturnRequest) => {
      setReturns((prev) => [req, ...prev]);
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          title: `${req.type} request #${req.id} submitted`,
          message: `We received your ${req.type.toLowerCase()} request for Order #${req.orderNumber}. Our team will review it shortly.`,
          type: 'return',
          timestamp: 'Just now',
          read: false,
        },
        ...prev,
      ]);
      logActivity(`Submitted ${req.type} request ${req.id} (#${req.orderNumber})`, 'order', req.customerName);
      showToast(`${req.type} request submitted`);
    },
    [logActivity, showToast]
  );

  const handleReviewReturn = useCallback(
    (id: string, status: ReturnStatus, adminNote?: string) => {
      const existing = returns.find((r) => r.id === id);
      const updatedReq = existing
        ? { ...existing, status, adminNote: adminNote ?? existing.adminNote }
        : null;
      setReturns((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status, adminNote: adminNote ?? r.adminNote } : r))
      );
      if (updatedReq) {
        setDispatches((prev) => [
          ...createReturnDispatches(updatedReq, settings, emailTemplates),
          ...prev,
        ].slice(0, 80));
      }
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          title: `Return update: #${id} ${status}`,
          message: adminNote ?? `Your request #${id} has been marked as ${status}.`,
          type: 'return',
          timestamp: 'Just now',
          read: false,
        },
        ...prev,
      ]);
      logActivity(`Marked return request #${id} as ${status}`, 'order');
    },
    [returns, settings, emailTemplates, logActivity]
  );

  const handleMarkNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const handleReorder = useCallback(
    (order: OrderRecord) => {
      let added = 0;
      order.items.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return;
        const cw = prod.colourways.find((c) => c.name === item.colourName) ?? prod.colourways[0];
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
    searchQuery.trim().length > 0 && !['women', 'men', 'new', 'sale', 'admin'].includes(route);

  const isAdminRoute = route === 'admin';
  const isAccountRoute = route === 'account';
  const showStorefrontHeader =
    !(isAdminRoute && (settings.hideHeaderInAdmin ?? true)) &&
    !(isAccountRoute && (settings.hideHeaderInAccount ?? true));
  const showStorefrontFooter =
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
    <div className="min-h-screen flex flex-col bg-white text-neutral-950">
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
              setAnalytics((prev) => ({ ...prev, searchCount: prev.searchCount + 1 }));
            }
            if (
              searchQuery.trim() &&
              ['product', 'admin', 'account', 'track', 'bag', 'checkout', 'saved', 'brands', 'collections', 'blog', 'page', 'faq', 'delivery', 'privacy', 'terms'].includes(route)
            ) {
              setRoute('home');
            }
          }}
          isSignedIn={isSignedIn}
          adminSignedIn={Boolean(adminSession)}
          customerName={profile.name}
          onSetSignedIn={(next) => {
            setIsSignedIn(next);
            showToast(next ? `Welcome back, ${profile.name.split(' ')[0]}` : 'Signed out');
          }}
          topUtilityBar={topUtilityBar}
          onCurrencyChange={(currency) => handleUpdateSettings({ currency })}
          onOpenCmsLink={handleOpenCmsLink}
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
            onNavigate={navigate}
            onSelectBrand={handleSelectFeaturedBrand}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            onSelectProduct={(p) => openProduct(p)}
            onQuickAdd={(p, size) => handleAddToBag(p, size)}
          />
        ) : route === 'product' && activeProduct ? (
          <ProductDetailPage
            product={activeProduct}
            products={products}
            settings={settings}
            initialColourId={activeColourId}
            isSaved={savedIds.includes(activeProduct.id)}
            savedIds={savedIds}
            recentlyViewedIds={recentlyViewedIds}
            customReviews={customReviews[activeProduct.id] ?? []}
            onAddReview={handleAddReview}
            onToggleSave={handleToggleSave}
            onAddToBag={handleAddToBag}
            onSelectProduct={(p) => openProduct(p)}
            onNavigate={(next) => navigate(next)}
          />
        ) : route === 'bag' ? (
          <BagPage
            products={products}
            settings={settings}
            items={bag}
            savedIds={savedIds}
            recentlyViewedIds={recentlyViewedIds}
            promoApplied={promoApplied}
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
          <CheckoutPage
            products={products}
            couriers={couriers}
            settings={settings}
            items={bag}
            promoApplied={promoApplied}
            onPlaceOrder={handlePlaceOrder}
            onNavigate={(next) => navigate(next)}
          />
        ) : route === 'saved' ? (
          <SavedPage
            products={products}
            settings={settings}
            savedIds={savedIds}
            isSignedIn={isSignedIn}
            onRemove={handleToggleSave}
            onMoveToBag={(p, size, colour) => handleAddToBag(p, size, colour)}
            onSelectProduct={(p) => openProduct(p)}
            onNotifyRestock={(title) => showToast(`Restock alert set for ${title}`)}
            onNavigate={(next) => navigate(next)}
          />
        ) : route === 'account' ? (
          isSignedIn ? (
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
              bagCount={bagCount}
              isSignedIn={isSignedIn}
              onSetSignedIn={(next) => {
                setIsSignedIn(next);
                showToast(next ? `Welcome back, ${profile.name.split(' ')[0]}` : 'Signed out');
              }}
              onUpdateProfile={handleUpdateProfile}
              onAddAddress={handleAddAddress}
              onUpdateAddress={handleUpdateAddress}
              onDeleteAddress={handleDeleteAddress}
              onSetDefaultAddress={handleSetDefaultAddress}
              onSubmitReturn={handleSubmitReturn}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onToggleSave={handleToggleSave}
              onAddToBag={handleAddToBag}
              onReorder={handleReorder}
              onSelectProduct={(p) => openProduct(p)}
              onNotifyBackInStock={(title) => showToast(`Restock alert set for ${title}`)}
              onNavigate={(next) => navigate(next)}
            />
          ) : (
            <CustomerAuthGate
              defaultEmail={profile.email}
              defaultName={profile.name}
              savedCount={savedIds.length}
              onSignIn={({ name, email }) => {
                handleUpdateProfile({ name, email });
                setIsSignedIn(true);
                showToast(`Welcome back, ${name.split(' ')[0]}`);
              }}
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
          adminSession ? (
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
              adminSession={adminSession}
              onAdminSignOut={() => {
                setAdminSession(null);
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
            onAddTeamMember={(m) => {
              handleAddTeamMember(m);
              logActivity(`Invited ${m.name} (${m.role})`, 'team');
            }}
            onUpdateTeamMember={(id, patch) => {
              handleUpdateTeamMember(id, patch);
              if (patch.role || patch.status) {
                logActivity(`Updated team member access`, 'team');
              }
            }}
            onRemoveTeamMember={(id) => {
              handleRemoveTeamMember(id);
              logActivity('Removed team member', 'team');
            }}
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onRemoveUser={handleRemoveUser}
            onUpdateSettings={(patch) => {
              handleUpdateSettings(patch);
              if (patch.pageWidths) {
                logActivity('Updated page layout widths', 'settings');
              }
            }}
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
              onSendTestEmail={handleSendTestEmail}
            />
          ) : (
            <AdminAuthGate
              team={team}
              onSignIn={(session) => {
                setAdminSession(session);
                logActivity(`Signed in to Admin Portal (${session.role})`, 'team', session.name);
                showToast(`Signed in as ${session.name} (${session.role})`);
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
        ) : route === 'page' || route === 'faq' || route === 'delivery' || route === 'privacy' || route === 'terms' ? (
          <InfoPolicyPage
            slug={
              route === 'faq' || route === 'delivery' || route === 'privacy' || route === 'terms'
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
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-neutral-950 text-white px-5 py-2.5 text-xs font-semibold tracking-[0.01em] shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
