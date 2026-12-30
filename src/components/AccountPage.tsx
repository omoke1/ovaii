import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Download,
  ExternalLink,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  Package,
  Pencil,
  Printer,
  RotateCcw,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  containerWidthClass,
  formatMoney,
  getOrderStatusBadgeClass,
  normalizeOrderStatus,
} from '../utils/layout';
import { downloadOrderInvoiceFile, resolveStoreWhatsAppUrl } from '../utils/notifications';
import type {
  Colourway,
  CustomerAddress,
  CustomerNotification,
  CustomerProfile,
  OrderRecord,
  Product,
  ReturnRequest,
  RoutePath,
  StoreSettings,
  SupportInquiry,
} from '../types';
import {
  AccountAddressesSection,
  AccountNotificationsSection,
  AccountPersonalInfoSection,
  AccountReturnsSection,
} from './account/AccountSections';
import { AccountMessagesSection } from './account/AccountMessagesSection';
import { OrderTrackingPanel } from './OrderTrackingPanel';
import { ResizableSidebar } from './ResizableSidebar';
import { SmartImage } from './SmartImage';

interface AccountPageProps {
  profile: CustomerProfile;
  settings: StoreSettings;
  products: Product[];
  orders: OrderRecord[];
  savedIds: string[];
  recentlyViewedIds: string[];
  addresses: CustomerAddress[];
  returns: ReturnRequest[];
  notifications: CustomerNotification[];
  supportInquiries?: SupportInquiry[];
  onSupportInquiriesChange?: (next: SupportInquiry[]) => void;
  requestedTab?: { tab: CustomerTab; nonce: number } | null;
  bagCount: number;
  isSignedIn: boolean;
  onSetSignedIn: (signedIn: boolean) => void;
  onUpdateProfile: (patch: Partial<CustomerProfile>) => void;
  onUpdatePassword?: (payload: { currentPassword?: string; newPassword: string }) => Promise<void>;
  onAddAddress: (addr: CustomerAddress) => void;
  onUpdateAddress: (id: string, patch: Partial<CustomerAddress>) => void;
  onDeleteAddress: (id: string) => void;
  onSetDefaultAddress: (id: string) => void;
  onSubmitReturn: (req: ReturnRequest) => void;
  onUpdateOrderAddress?: (
    orderNumber: string,
    patch: { address: string; city: string; postalCode: string; notes?: string }
  ) => Promise<void>;
  onCancelOrder?: (orderNumber: string) => Promise<void>;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onToggleSave: (productId: string) => void;
  onAddToBag: (product: Product, size: string, colour?: Colourway) => void;
  onReorder: (order: OrderRecord) => void;
  onSelectProduct: (product: Product) => void;
  onNotifyBackInStock: (productTitle: string, productId?: string) => void;
  onNavigate: (route: RoutePath) => void;
}

export type CustomerTab =
  | 'overview'
  | 'orders'
  | 'wishlist'
  | 'addresses'
  | 'personal'
  | 'returns'
  | 'messages'
  | 'notifications';

type OrderFilter = 'All' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';

export function AccountPage({
  profile,
  settings,
  products,
  orders,
  savedIds,
  recentlyViewedIds,
  addresses,
  returns,
  notifications,
  supportInquiries = [],
  onSupportInquiriesChange = () => {},
  requestedTab,
  bagCount,
  isSignedIn,
  onSetSignedIn,
  onUpdateProfile,
  onUpdatePassword,
  onAddAddress,
  onUpdateAddress,
  onDeleteAddress,
  onSetDefaultAddress,
  onSubmitReturn,
  onUpdateOrderAddress,
  onCancelOrder,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onToggleSave,
  onAddToBag,
  onReorder,
  onSelectProduct,
  onNotifyBackInStock,
  onNavigate,
}: AccountPageProps) {
  const [tab, setTab] = useState<CustomerTab>(requestedTab?.tab ?? 'overview');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('All');
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [returnPreselectOrder, setReturnPreselectOrder] = useState<string | null>(null);
  const [restockRequested, setRestockRequested] = useState<string[]>([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [editingOrderNum, setEditingOrderNum] = useState<string | null>(null);
  const [addrDraft, setAddrDraft] = useState({
    address: '',
    city: '',
    postalCode: '',
    notes: '',
  });
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);
  const [confirmCancelOrderNum, setConfirmCancelOrderNum] = useState<string | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const widthClass = containerWidthClass(settings.pageWidths?.account ?? 'contained', 'max-w-[1220px]');

  const activePendingOrders = useMemo(
    () =>
      orders.filter((o) => {
        const s = normalizeOrderStatus(o.status);
        return s !== 'Delivered' && s !== 'Cancelled' && s !== 'Refunded';
      }),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'All') return orders;
    return orders.filter((o) => {
      const s = normalizeOrderStatus(o.status);
      if (orderFilter === 'Processing') {
        return s === 'Processing' || s === 'Paid' || s === 'Pending payment';
      }
      if (orderFilter === 'Cancelled') {
        return s === 'Cancelled' || s === 'Refunded';
      }
      return s === orderFilter;
    });
  }, [orders, orderFilter]);

  const wishlistProducts = useMemo(
    () =>
      savedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [savedIds, products]
  );

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 4),
    [recentlyViewedIds, products]
  );

  const unreadNotifications = notifications.filter(
    (n) => !n.read && (n.type !== 'collection' || profile.marketingOptIn)
  ).length;

  const unreadMessages = supportInquiries.filter((i) => i.unreadForCustomer).length;

  useEffect(() => {
    if (requestedTab?.tab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const firstName = profile.name.trim().split(' ')[0] || 'there';

  const whatsappUrl = resolveStoreWhatsAppUrl(
    settings,
    settings.whatsappDefaultGreeting?.trim()
      ? `${settings.whatsappDefaultGreeting.trim()} (${profile.email})`
      : `Hi ${settings.storeName || 'Support'}, I need help with my account (${profile.email}).`
  );

  // Redirect notice when signed out
  if (!isSignedIn) {
    return (
      <div className="bg-[#f4f4f4] min-h-[75vh] py-14 px-4">
        <div className="max-w-md mx-auto bg-white border border-neutral-200 p-8 space-y-6 text-center">
          <div>
            <p className="text-3xl font-extrabold tracking-[-0.07em] text-neutral-950 leading-none">
              OVAII
            </p>
            <h1 className="text-lg font-extrabold text-neutral-950 mt-4">Account session required</h1>
            <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed">
              Sign in to manage your orders, wishlist, addresses, and returns.
            </p>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="w-full h-11 border border-neutral-950 text-neutral-950 hover:bg-neutral-50 text-xs font-extrabold uppercase tracking-[0.06em]"
            >
              Track an order without login
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="w-full py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-950 underline underline-offset-4"
            >
              Continue shopping as guest
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: CustomerTab;
    label: string;
    icon: typeof User;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'My Orders', icon: Package, badge: activePendingOrders.length || undefined },
    { id: 'wishlist', label: 'My Wishlist', icon: Heart, badge: wishlistProducts.length || undefined },
    { id: 'addresses', label: 'My Addresses', icon: MapPin },
    { id: 'personal', label: 'Personal Information', icon: User },
    { id: 'returns', label: 'Returns & Exchanges', icon: RotateCcw, badge: returns.filter((r) => r.status === 'Pending').length || undefined },
    { id: 'messages', label: 'Messages', icon: MessageSquare, badge: unreadMessages || undefined },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications || undefined },
  ];

  const handleOpenReturnForOrder = (orderNumber: string) => {
    setReturnPreselectOrder(orderNumber);
    setTab('returns');
  };

  const isMobileHeaderSticky = settings.stickyMobileAccountHeader ?? true;
  const hasStorefrontHeader = !(settings.hideHeaderInAccount ?? true);

  return (
    <div
      className={`bg-[#f4f4f4] ${
        (settings.hideHeaderInAccount ?? true) && (settings.hideFooterInAccount ?? true)
          ? 'min-h-screen'
          : 'min-h-[78vh]'
      } ${isMobileHeaderSticky ? 'pb-8 lg:py-10' : 'py-8 sm:py-10'}`}
    >
      {/* Mobile Top Bar with Hamburger Menu */}
      <div
        className={`lg:hidden w-full bg-white border-b border-neutral-200 px-4 py-3 flex items-center justify-between gap-3 ${
          isMobileHeaderSticky
            ? `sticky ${hasStorefrontHeader ? 'top-14 sm:top-[60px]' : 'top-0'} z-30 shadow-[0_2px_10px_rgba(0,0,0,0.06)]`
            : 'mx-auto mb-5 border-t max-w-[calc(100%-2rem)] border-x'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open account menu"
            aria-expanded={mobileNavOpen}
            className="w-10 h-10 -ml-1 flex items-center justify-center border border-neutral-200 text-neutral-950 hover:bg-neutral-100 shrink-0"
          >
            <Menu className="w-5 h-5 stroke-[2]" />
          </button>
          <div className="min-w-0">
            <p className="text-xl font-extrabold tracking-[-0.07em] leading-none text-neutral-950">
              OVAII
            </p>
            <p className="text-[11px] text-neutral-500 mt-0.5 truncate">
              {navItems.find((n) => n.id === tab)?.label ?? 'Account'} · {firstName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('bag')}
          className="h-9 px-3 bg-neutral-950 text-white text-[11px] font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5 shrink-0"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>({bagCount})</span>
        </button>
      </div>

      <div className={`${widthClass} ${isMobileHeaderSticky ? 'pt-5 lg:pt-0' : ''}`}>
        <div className="flex flex-col lg:flex-row gap-6 items-start">

          {/* Mobile Slide-Out Account Drawer */}
          {mobileNavOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Account navigation menu"
              className="lg:hidden fixed inset-0 z-50 flex bg-black/55"
              onClick={() => setMobileNavOpen(false)}
            >
              <aside
                className="w-[82%] max-w-[300px] bg-white h-full flex flex-col shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-2xl font-extrabold tracking-[-0.07em] leading-none text-neutral-950">
                      OVAII
                    </p>
                    <p className="text-xs font-bold text-neutral-900 mt-1.5 truncate">
                      {profile.name}
                    </p>
                    <p className="text-[11px] text-neutral-500 truncate">{profile.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    aria-label="Close account menu"
                    className="w-9 h-9 flex items-center justify-center border border-neutral-200 text-neutral-700 hover:bg-neutral-100 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <nav className="p-2 flex-1 overflow-y-auto flex flex-col gap-0.5">
                  {navItems.map(({ id, label, icon: Icon, badge }) => {
                    const active = tab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setTab(id);
                          setMobileNavOpen(false);
                        }}
                        className={`flex items-center gap-3 px-4 py-3 text-sm font-semibold text-left transition-colors ${
                          active
                            ? 'bg-neutral-950 text-white'
                            : 'text-neutral-800 hover:bg-neutral-100 hover:text-neutral-950'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="flex-1 truncate">{label}</span>
                        {badge !== undefined && badge > 0 && (
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                              active ? 'bg-[#018849] text-white' : 'bg-neutral-100 text-neutral-700'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                <div className="border-t border-neutral-200 p-3 space-y-1 bg-neutral-50">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      onNavigate('home');
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-white transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>View Storefront</span>
                  </button>
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-[#018849] hover:bg-white transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>WhatsApp support</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      onSetSignedIn(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-rose-600 hover:bg-white transition-colors"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>Sign out</span>
                  </button>
                </div>
              </aside>
            </div>
          )}

          {/* Desktop Draggable & Collapsible Sidebar */}
          <ResizableSidebar
            storageKey="ovaii_user_sidebar_w"
            defaultWidth={256}
            minWidth={190}
            maxWidth={360}
            collapsedWidth={68}
            className="border border-neutral-200 self-stretch min-h-[540px]"
          >
            {(collapsed) => (
              <div className="flex flex-col h-full">
                <div className={`border-b border-neutral-200 ${collapsed ? 'px-2 py-5 text-center' : 'p-5 sm:p-6'}`}>
                  <p className={`font-extrabold tracking-[-0.07em] leading-none text-neutral-950 ${collapsed ? 'text-base' : 'text-2xl'}`}>
                    {collapsed ? 'OV' : 'OVAII'}
                  </p>
                  {!collapsed && (
                    <>
                      <p className="text-xs font-extrabold text-neutral-900 mt-3">Welcome back</p>
                      <p className="text-xs text-neutral-500 mt-0.5 truncate">Manage your OVAII account</p>
                    </>
                  )}
                </div>

                <nav className="p-2 flex-1 flex flex-col gap-0.5">
                  {navItems.map(({ id, label, icon: Icon, badge }) => {
                    const active = tab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTab(id)}
                        title={collapsed ? label : undefined}
                        className={`relative flex items-center text-[13px] font-semibold transition-colors ${
                          collapsed
                            ? 'justify-center px-0 py-2.5'
                            : 'gap-2.5 px-3.5 py-2.5 text-left'
                        } ${
                          active
                            ? 'bg-neutral-950 text-white'
                            : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="flex-1 truncate">{label}</span>}
                        {!collapsed && badge !== undefined && badge > 0 && (
                          <span
                            className={`ml-1 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                              active ? 'bg-[#018849] text-white' : 'bg-neutral-100 text-neutral-700'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                        {collapsed && badge !== undefined && badge > 0 && (
                          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#018849]" />
                        )}
                      </button>
                    );
                  })}
                </nav>

                <div className={`border-t border-neutral-200 space-y-1 ${collapsed ? 'p-2' : 'p-3'}`}>
                  <button
                    type="button"
                    onClick={() => onNavigate('home')}
                    title={collapsed ? 'View Storefront' : undefined}
                    className={`w-full flex items-center py-2 text-xs font-semibold text-neutral-700 hover:text-neutral-950 hover:bg-neutral-50 transition-colors ${
                      collapsed ? 'justify-center px-0' : 'gap-2.5 px-3.5'
                    }`}
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">View Storefront</span>}
                  </button>
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={collapsed ? 'WhatsApp support' : undefined}
                      className={`w-full flex items-center py-2 text-xs font-semibold text-[#018849] hover:bg-[#f4fbf7] transition-colors ${
                        collapsed ? 'justify-center px-0' : 'gap-2.5 px-3.5'
                      }`}
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate">WhatsApp support</span>}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onSetSignedIn(false)}
                    title={collapsed ? 'Sign out' : undefined}
                    className={`w-full flex items-center py-2 text-xs font-semibold text-neutral-500 hover:text-rose-600 hover:bg-neutral-50 transition-colors ${
                      collapsed ? 'justify-center px-0' : 'gap-2.5 px-3.5'
                    }`}
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    {!collapsed && <span>Sign out</span>}
                  </button>
                </div>
              </div>
            )}
          </ResizableSidebar>

          {/* Main Customer Content */}
          <div className="flex-1 min-w-0 w-full space-y-6">
            {/* Compact Top Context Strip */}
            <div className="bg-white border border-neutral-200 px-5 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-neutral-950 truncate">
                  {tab === 'overview' ? `Welcome, ${firstName}` : navItems.find((n) => n.id === tab)?.label}
                </h1>
                <p className="text-xs text-neutral-500 mt-0.5 truncate">
                  {profile.email} · {orders.length} {orders.length === 1 ? 'order' : 'orders'} ·{' '}
                  {wishlistProducts.length} saved
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="h-9 px-3 bg-white border border-neutral-300 hover:border-neutral-950 text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Storefront</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('bag')}
                  className="h-9 px-3.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Bag ({bagCount})
                </button>
                <button
                  type="button"
                  onClick={() => onSetSignedIn(false)}
                  className="lg:hidden h-9 px-3 border border-neutral-300 text-xs font-bold text-neutral-600 inline-flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            </div>

            {/* ========== 1. OVERVIEW ========== */}
            {tab === 'overview' && (
              <div className="space-y-6">
                {/* Summary KPI Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="bg-white border border-neutral-200 p-4 sm:p-5 text-left hover:border-neutral-950 transition-colors"
                  >
                    <p className="text-xs text-neutral-500 font-semibold">Total Orders</p>
                    <p className="text-2xl font-extrabold text-neutral-950 mt-1 tabular-nums">
                      {orders.length}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderFilter('Processing');
                      setTab('orders');
                    }}
                    className="bg-white border border-neutral-200 p-4 sm:p-5 text-left hover:border-neutral-950 transition-colors"
                  >
                    <p className="text-xs text-neutral-500 font-semibold">In Progress</p>
                    <p className="text-2xl font-extrabold text-[#018849] mt-1 tabular-nums">
                      {activePendingOrders.length}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('wishlist')}
                    className="bg-white border border-neutral-200 p-4 sm:p-5 text-left hover:border-neutral-950 transition-colors"
                  >
                    <p className="text-xs text-neutral-500 font-semibold">Wishlist</p>
                    <p className="text-2xl font-extrabold text-neutral-950 mt-1 tabular-nums">
                      {wishlistProducts.length}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('notifications')}
                    className="bg-white border border-neutral-200 p-4 sm:p-5 text-left hover:border-neutral-950 transition-colors"
                  >
                    <p className="text-xs text-neutral-500 font-semibold">Unread Updates</p>
                    <p className="text-2xl font-extrabold text-neutral-950 mt-1 tabular-nums">
                      {unreadNotifications}
                    </p>
                  </button>
                </div>

                {/* Live Active Order Tracking Spotlight (Exact Image Style) */}
                {activePendingOrders[0] ? (
                  <section className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2">
                        <h2 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-900">
                          Current Shipment · #{activePendingOrders[0].orderNumber}
                        </h2>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.04em] ${getOrderStatusBadgeClass(
                            normalizeOrderStatus(activePendingOrders[0].status)
                          )}`}
                        >
                          {normalizeOrderStatus(activePendingOrders[0].status)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedOrder(activePendingOrders[0].orderNumber);
                          setTab('orders');
                        }}
                        className="text-xs font-semibold underline underline-offset-4 text-neutral-700 hover:text-neutral-950"
                      >
                        View order details
                      </button>
                    </div>
                    <OrderTrackingPanel order={activePendingOrders[0]} />
                  </section>
                ) : (
                  <div className="bg-white border border-neutral-200 p-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-extrabold text-neutral-950">No active shipments</h2>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        When you place an order, live delivery tracking appears here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('women')}
                      className="h-9 px-4 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.05em]"
                    >
                      Explore new in
                    </button>
                  </div>
                )}

                {/* Recent Order Summary + Quick Links */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <section className="md:col-span-8 bg-white border border-neutral-200 p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                        Recent Orders
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="text-xs font-semibold underline underline-offset-4 text-neutral-600 hover:text-neutral-950"
                      >
                        All orders
                      </button>
                    </div>
                    <div className="divide-y divide-neutral-200">
                      {orders.slice(0, 3).map((order) => (
                        <div
                          key={order.orderNumber}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 aspect-[3/4] bg-neutral-100 overflow-hidden shrink-0">
                              {order.items[0] && (
                                <SmartImage
                                  crop={order.items[0].image}
                                  alt={order.items[0].title}
                                  className="w-full h-full"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-neutral-950">#{order.orderNumber}</p>
                              <p className="text-neutral-500 truncate">
                                {order.placedAt} · {order.items.length}{' '}
                                {order.items.length === 1 ? 'item' : 'items'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`hidden sm:inline-block px-2 py-0.5 text-[10px] font-extrabold uppercase ${getOrderStatusBadgeClass(
                                normalizeOrderStatus(order.status)
                              )}`}
                            >
                              {normalizeOrderStatus(order.status)}
                            </span>
                            <span className="font-extrabold text-neutral-950 tabular-nums">
                              {formatMoney(order.total, settings.currency)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="md:col-span-4 bg-white border border-neutral-200 p-5 space-y-3">
                    <h2 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                      Quick Actions
                    </h2>
                    <div className="space-y-1.5 text-xs">
                      {[
                        { label: 'Manage delivery addresses', target: 'addresses' as const },
                        { label: 'Request return or exchange', target: 'returns' as const },
                        { label: 'Edit personal details', target: 'personal' as const },
                        { label: 'Check notifications', target: 'notifications' as const },
                      ].map((q) => (
                        <button
                          key={q.target}
                          type="button"
                          onClick={() => setTab(q.target)}
                          className="w-full h-9 px-3 border border-neutral-200 hover:border-neutral-950 text-left font-semibold text-neutral-800 transition-colors"
                        >
                          {q.label}
                        </button>
                      ))}
                      {whatsappUrl && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full h-9 px-3 border border-[#018849] text-[#018849] hover:bg-[#f4fbf7] font-bold flex items-center gap-2 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp customer care
                        </a>
                      )}
                    </div>
                  </section>
                </div>

                {/* Wishlist Preview */}
                {wishlistProducts.length > 0 && (
                  <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                        Wishlist Preview
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab('wishlist')}
                        className="text-xs font-semibold underline underline-offset-4 text-neutral-600 hover:text-neutral-950"
                      >
                        View all ({wishlistProducts.length})
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                      {wishlistProducts.slice(0, 4).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectProduct(p)}
                          className="text-left group space-y-1.5"
                        >
                          <div className="aspect-[3/4] bg-neutral-100 overflow-hidden">
                            <SmartImage crop={p.image} alt={p.alt} className="w-full h-full group-hover:scale-105 transition-transform" />
                          </div>
                          <p className="text-xs font-medium text-neutral-900 truncate">{p.title}</p>
                          <p className="text-xs font-extrabold text-neutral-950 tabular-nums">
                            {formatMoney(p.price, settings.currency)}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Recently Viewed */}
                {recentlyViewedProducts.length > 0 && (
                  <section className="bg-white border border-neutral-200 p-5 sm:p-6 space-y-4">
                    <h2 className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                      Recently Viewed
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                      {recentlyViewedProducts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectProduct(p)}
                          className="text-left group space-y-1.5"
                        >
                          <div className="aspect-[3/4] bg-neutral-100 overflow-hidden">
                            <SmartImage crop={p.image} alt={p.alt} className="w-full h-full group-hover:scale-105 transition-transform" />
                          </div>
                          <p className="text-xs font-medium text-neutral-900 truncate">{p.title}</p>
                          <p className="text-xs font-extrabold text-neutral-950 tabular-nums">
                            {formatMoney(p.price, settings.currency)}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* ========== 2. MY ORDERS ========== */}
            {tab === 'orders' && (
              <section className="bg-white border border-neutral-200 p-5 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200">
                  <div className="flex flex-wrap gap-1.5">
                    {(['All', 'Processing', 'Shipped', 'Delivered', 'Cancelled'] as OrderFilter[]).map(
                      (f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setOrderFilter(f)}
                          className={`h-8 px-3 text-xs font-bold border transition-colors ${
                            orderFilter === f
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
                          }`}
                        >
                          {f}
                        </button>
                      )
                    )}
                  </div>
                  <span className="text-xs text-neutral-500 tabular-nums">
                    {filteredOrders.length} {filteredOrders.length === 1 ? 'order' : 'orders'}
                  </span>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-neutral-300">
                    <Package className="w-6 h-6 text-neutral-400 mx-auto" />
                    <p className="text-sm font-bold text-neutral-900 mt-2">No orders match this filter</p>
                    <button
                      type="button"
                      onClick={() => setOrderFilter('All')}
                      className="mt-3 text-xs font-semibold underline underline-offset-4 text-neutral-700"
                    >
                      Show all orders
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200">
                    {filteredOrders.map((order) => {
                      const normStatus = normalizeOrderStatus(order.status);
                      const isActive =
                        normStatus !== 'Delivered' &&
                        normStatus !== 'Cancelled' &&
                        normStatus !== 'Refunded';
                      const canModifyBeforeDispatch =
                        normStatus === 'Pending payment' || normStatus === 'Processing';
                      const isEditingAddr = editingOrderNum === order.orderNumber;
                      const isConfirmingCancel = confirmCancelOrderNum === order.orderNumber;
                      const isExpanded = expandedOrder === order.orderNumber || isActive;

                      return (
                        <article key={order.orderNumber} className="py-6 space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-extrabold text-neutral-950">
                                  Order #{order.orderNumber}
                                </p>
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.04em] ${getOrderStatusBadgeClass(
                                    normStatus
                                  )}`}
                                >
                                  {normStatus}
                                </span>
                                <span className="px-2 py-0.5 bg-neutral-100 text-neutral-700 text-[10px] font-bold uppercase">
                                  {order.paymentStatus ?? 'Paid'}
                                </span>
                              </div>
                              <p className="text-xs text-neutral-500 mt-1">
                                Placed {order.placedAt} · {order.deliveryMethod}
                              </p>
                              <p className="text-xs text-neutral-600 mt-0.5">
                                Ship to: {order.address}, {order.city} {order.postalCode}
                              </p>
                              {order.notes && (
                                <p className="text-[11px] text-neutral-500 italic mt-0.5">
                                  Delivery note: {order.notes}
                                </p>
                              )}
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-extrabold text-neutral-950 tabular-nums">
                                {formatMoney(order.total, settings.currency)}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedOrder(
                                    expandedOrder === order.orderNumber ? null : order.orderNumber
                                  )
                                }
                                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600 hover:text-neutral-950"
                              >
                                {isExpanded ? 'Hide tracking' : 'Track shipment'}
                                <ChevronDown
                                  className={`w-3.5 h-3.5 transition-transform ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                            </div>
                          </div>

                          {/* Ordered items */}
                          <div className="flex flex-wrap gap-3">
                            {order.items.map((item) => (
                              <div
                                key={`${item.productId}-${item.size}`}
                                className="flex items-center gap-3 pr-4 bg-neutral-50 border border-neutral-200"
                              >
                                <div className="w-12 aspect-[3/4] overflow-hidden shrink-0">
                                  <SmartImage crop={item.image} alt={item.title} className="w-full h-full" />
                                </div>
                                <div className="text-[11px] max-w-[200px]">
                                  <p className="font-semibold text-neutral-950 truncate">{item.title}</p>
                                  <p className="text-neutral-500">
                                    {item.colourName} · {item.size.split(' - ')[0]} · Qty {item.quantity}
                                  </p>
                                  <p className="font-bold text-neutral-800 tabular-nums mt-0.5">
                                    {formatMoney(item.unitPrice, settings.currency)}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Inline Edit Delivery Address (before dispatch) */}
                          {isEditingAddr && canModifyBeforeDispatch && onUpdateOrderAddress && (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                if (
                                  addrDraft.address.trim().length < 3 ||
                                  addrDraft.city.trim().length < 2 ||
                                  addrDraft.postalCode.trim().length < 2
                                ) {
                                  setAddrError('Enter a valid street address, city, and postcode.');
                                  return;
                                }
                                setAddrError(null);
                                setAddrBusy(true);
                                try {
                                  await onUpdateOrderAddress(order.orderNumber, {
                                    address: addrDraft.address.trim(),
                                    city: addrDraft.city.trim(),
                                    postalCode: addrDraft.postalCode.trim(),
                                    notes: addrDraft.notes.trim() || undefined,
                                  });
                                  setEditingOrderNum(null);
                                } catch (err) {
                                  setAddrError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to update shipping address.'
                                  );
                                } finally {
                                  setAddrBusy(false);
                                }
                              }}
                              className="bg-neutral-50 border border-neutral-300 p-4 space-y-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                                  Edit Delivery Address
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingOrderNum(null);
                                    setAddrError(null);
                                  }}
                                  className="text-neutral-500 hover:text-neutral-950"
                                  aria-label="Close address editor"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                                <label className="sm:col-span-2 block">
                                  <span className="font-bold text-neutral-700">Street address *</span>
                                  <input
                                    type="text"
                                    required
                                    value={addrDraft.address}
                                    onChange={(e) =>
                                      setAddrDraft((prev) => ({ ...prev, address: e.target.value }))
                                    }
                                    className="mt-1 w-full h-9 px-3 bg-white border border-neutral-300 focus:border-neutral-950 focus:outline-none"
                                  />
                                </label>
                                <label className="block">
                                  <span className="font-bold text-neutral-700">City *</span>
                                  <input
                                    type="text"
                                    required
                                    value={addrDraft.city}
                                    onChange={(e) =>
                                      setAddrDraft((prev) => ({ ...prev, city: e.target.value }))
                                    }
                                    className="mt-1 w-full h-9 px-3 bg-white border border-neutral-300 focus:border-neutral-950 focus:outline-none"
                                  />
                                </label>
                                <label className="block">
                                  <span className="font-bold text-neutral-700">Postcode *</span>
                                  <input
                                    type="text"
                                    required
                                    value={addrDraft.postalCode}
                                    onChange={(e) =>
                                      setAddrDraft((prev) => ({
                                        ...prev,
                                        postalCode: e.target.value,
                                      }))
                                    }
                                    className="mt-1 w-full h-9 px-3 bg-white border border-neutral-300 focus:border-neutral-950 focus:outline-none"
                                  />
                                </label>
                                <label className="sm:col-span-2 block">
                                  <span className="font-bold text-neutral-700">
                                    Delivery note (optional)
                                  </span>
                                  <input
                                    type="text"
                                    maxLength={240}
                                    value={addrDraft.notes}
                                    onChange={(e) =>
                                      setAddrDraft((prev) => ({ ...prev, notes: e.target.value }))
                                    }
                                    placeholder="Gate code, safe place, or gift message"
                                    className="mt-1 w-full h-9 px-3 bg-white border border-neutral-300 focus:border-neutral-950 focus:outline-none"
                                  />
                                </label>
                              </div>
                              {addrError && (
                                <p className="text-xs font-semibold text-rose-700">{addrError}</p>
                              )}
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="submit"
                                  disabled={addrBusy}
                                  className="h-9 px-4 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-60 text-white text-xs font-extrabold uppercase tracking-[0.05em]"
                                >
                                  {addrBusy ? 'Saving...' : 'Save address'}
                                </button>
                                <button
                                  type="button"
                                  disabled={addrBusy}
                                  onClick={() => {
                                    setEditingOrderNum(null);
                                    setAddrError(null);
                                  }}
                                  className="h-9 px-4 border border-neutral-300 bg-white hover:border-neutral-950 text-xs font-bold"
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          )}

                          {cancelError && isConfirmingCancel && (
                            <p className="text-xs font-semibold text-rose-700">{cancelError}</p>
                          )}

                          {/* Actions */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(order)}
                              className="h-8 px-3 border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold inline-flex items-center gap-1.5"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Invoice
                            </button>
                            {canModifyBeforeDispatch && onUpdateOrderAddress && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmCancelOrderNum(null);
                                  setCancelError(null);
                                  setAddrError(null);
                                  if (isEditingAddr) {
                                    setEditingOrderNum(null);
                                  } else {
                                    setEditingOrderNum(order.orderNumber);
                                    setAddrDraft({
                                      address: order.address ?? '',
                                      city: order.city ?? '',
                                      postalCode: order.postalCode ?? '',
                                      notes: order.notes ?? '',
                                    });
                                  }
                                }}
                                className="h-8 px-3 border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold inline-flex items-center gap-1.5"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                {isEditingAddr ? 'Close Edit' : 'Edit Address'}
                              </button>
                            )}
                            {canModifyBeforeDispatch &&
                              onCancelOrder &&
                              (!isConfirmingCancel ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingOrderNum(null);
                                    setCancelError(null);
                                    setConfirmCancelOrderNum(order.orderNumber);
                                  }}
                                  className="h-8 px-3 border border-rose-300 text-rose-700 hover:bg-rose-50 text-[11px] font-bold inline-flex items-center gap-1.5"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Cancel Order
                                </button>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-300 px-2 h-8">
                                  <span className="text-[11px] font-bold text-rose-800">
                                    Confirm cancel?
                                  </span>
                                  <button
                                    type="button"
                                    disabled={cancelBusy}
                                    onClick={async () => {
                                      setCancelError(null);
                                      setCancelBusy(true);
                                      try {
                                        await onCancelOrder(order.orderNumber);
                                        setConfirmCancelOrderNum(null);
                                      } catch (err) {
                                        setCancelError(
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to cancel this order.'
                                        );
                                      } finally {
                                        setCancelBusy(false);
                                      }
                                    }}
                                    className="px-2 py-0.5 bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-[10px] font-extrabold uppercase tracking-[0.04em]"
                                  >
                                    {cancelBusy ? 'Cancelling...' : 'Yes, cancel'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={cancelBusy}
                                    onClick={() => {
                                      setConfirmCancelOrderNum(null);
                                      setCancelError(null);
                                    }}
                                    className="px-2 py-0.5 bg-white border border-neutral-300 text-neutral-800 text-[10px] font-bold"
                                  >
                                    Keep
                                  </button>
                                </div>
                              ))}
                            <button
                              type="button"
                              onClick={() => handleOpenReturnForOrder(order.orderNumber)}
                              className="h-8 px-3 border border-neutral-300 hover:border-neutral-950 text-[11px] font-bold inline-flex items-center gap-1.5"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Return / Exchange
                            </button>
                            <button
                              type="button"
                              onClick={() => onReorder(order)}
                              className="h-8 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              Reorder
                            </button>
                          </div>

                          {/* Exact tracking card style */}
                          {isExpanded && <OrderTrackingPanel order={order} />}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ========== 3. MY WISHLIST ========== */}
            {tab === 'wishlist' && (
              <section className="bg-white border border-neutral-200 p-5 sm:p-7 space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
                  <div>
                    <h2 className="text-base font-extrabold text-neutral-950">My Wishlist</h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Saved items stay synced locally for guests and carry into your account.
                    </p>
                  </div>
                  <span className="text-xs text-neutral-500 tabular-nums">
                    {wishlistProducts.length} saved
                  </span>
                </div>

                {wishlistProducts.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-neutral-300">
                    <Heart className="w-6 h-6 text-neutral-400 mx-auto" />
                    <p className="text-sm font-bold text-neutral-900 mt-2">Your wishlist is empty</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('women')}
                      className="mt-4 h-10 px-6 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em]"
                    >
                      Start exploring
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {wishlistProducts.map((p) => {
                      const outOfStock = p.stock <= 0;
                      const lowStock = p.stock > 0 && p.stock <= 5;
                      const notified = restockRequested.includes(p.id);
                      return (
                        <div key={p.id} className="border border-neutral-200 flex flex-col">
                          <div
                            onClick={() => onSelectProduct(p)}
                            className="aspect-[3/4] bg-neutral-100 overflow-hidden cursor-pointer relative"
                          >
                            <SmartImage crop={p.image} alt={p.alt} className="w-full h-full hover:scale-105 transition-transform" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleSave(p.id);
                              }}
                              aria-label="Remove from wishlist"
                              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 border border-neutral-200 flex items-center justify-center text-neutral-700 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                            <div className="space-y-1">
                              <p className="text-xs font-semibold text-neutral-900 line-clamp-2">
                                {p.title}
                              </p>
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span className="text-sm font-extrabold text-neutral-950 tabular-nums">
                                  {formatMoney(p.price, settings.currency)}
                                </span>
                                <span
                                  className={`text-[10px] font-bold uppercase ${
                                    outOfStock
                                      ? 'text-rose-600'
                                      : lowStock
                                        ? 'text-neutral-950'
                                        : 'text-[#018849]'
                                  }`}
                                >
                                  {outOfStock ? 'Out of stock' : lowStock ? `Only ${p.stock} left` : 'In stock'}
                                </span>
                              </div>
                            </div>

                            {outOfStock ? (
                              <button
                                type="button"
                                disabled={notified}
                                onClick={() => {
                                  setRestockRequested((prev) => [...prev, p.id]);
                                  onNotifyBackInStock(p.title, p.id);
                                }}
                                className="w-full h-9 border border-neutral-950 disabled:border-neutral-300 disabled:text-neutral-400 text-xs font-extrabold uppercase tracking-[0.04em]"
                              >
                                {notified ? 'Restock alert set' : 'Notify me'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onAddToBag(p, p.sizes[0] ?? 'S')}
                                className="w-full h-9 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.05em]"
                              >
                                Add to bag
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ========== 4. MY ADDRESSES ========== */}
            {tab === 'addresses' && (
              <AccountAddressesSection
                addresses={addresses}
                onAddAddress={onAddAddress}
                onUpdateAddress={onUpdateAddress}
                onDeleteAddress={onDeleteAddress}
                onSetDefaultAddress={onSetDefaultAddress}
              />
            )}

            {/* ========== 5. PERSONAL INFORMATION ========== */}
            {tab === 'personal' && (
              <AccountPersonalInfoSection
                profile={profile}
                onUpdateProfile={onUpdateProfile}
                onUpdatePassword={onUpdatePassword}
              />
            )}

            {/* ========== 6. RETURNS & EXCHANGES ========== */}
            {tab === 'returns' && (
              <AccountReturnsSection
                orders={orders}
                returns={returns}
                profile={profile}
                preselectedOrderNumber={returnPreselectOrder}
                onClearPreselect={() => setReturnPreselectOrder(null)}
                onSubmitReturn={onSubmitReturn}
              />
            )}

            {/* ========== 7. MESSAGES ========== */}
            {tab === 'messages' && (
              <AccountMessagesSection
                inquiries={supportInquiries}
                orders={orders}
                customerName={profile.name}
                customerEmail={profile.email}
                onInquiriesChange={onSupportInquiriesChange}
              />
            )}

            {/* ========== 8. NOTIFICATIONS ========== */}
            {tab === 'notifications' && (
              <AccountNotificationsSection
                notifications={notifications}
                marketingOptIn={profile.marketingOptIn}
                onMarkRead={onMarkNotificationRead}
                onMarkAllRead={onMarkAllNotificationsRead}
              />
            )}
          </div>
        </div>
      </div>

      {/* Printable Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 max-w-xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-neutral-200 pb-4">
              <div>
                <p className="text-2xl font-extrabold tracking-[-0.07em] leading-none">OVAII</p>
                <p className="text-xs text-neutral-500 mt-1">Invoice · Order #{invoiceOrder.orderNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="p-1 text-neutral-500 hover:text-neutral-950"
                aria-label="Close invoice"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-bold uppercase text-neutral-500">Billed to</p>
                <p className="font-bold text-neutral-950 mt-1">{invoiceOrder.customerName}</p>
                <p className="text-neutral-600">{invoiceOrder.email}</p>
                <p className="text-neutral-600">
                  {invoiceOrder.address}, {invoiceOrder.city} {invoiceOrder.postalCode}
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold uppercase text-neutral-500">Order date</p>
                <p className="font-semibold text-neutral-900 mt-1">{invoiceOrder.placedAt}</p>
                <p className="text-neutral-600 mt-1">Payment: {invoiceOrder.paymentStatus ?? 'Paid'}</p>
                <p className="text-neutral-600">{invoiceOrder.paymentLabel}</p>
              </div>
            </div>

            <table className="w-full text-xs border-t border-b border-neutral-200">
              <thead className="text-neutral-500 uppercase text-[10px]">
                <tr>
                  <th className="py-2 text-left">Item</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {invoiceOrder.items.map((item) => (
                  <tr key={`${item.productId}-${item.size}`}>
                    <td className="py-2.5 pr-2">
                      <p className="font-semibold text-neutral-950">{item.title}</p>
                      <p className="text-neutral-500">{item.colourName} · {item.size}</p>
                    </td>
                    <td className="py-2.5 text-center tabular-nums">{item.quantity}</td>
                    <td className="py-2.5 text-right font-bold tabular-nums">
                      {formatMoney(item.unitPrice * item.quantity, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1 text-xs tabular-nums ml-auto max-w-[220px]">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span>{formatMoney(invoiceOrder.subtotal, settings.currency)}</span>
              </div>
              {invoiceOrder.discount > 0 && (
                <div className="flex justify-between text-[#018849]">
                  <span>Discount</span>
                  <span>-{formatMoney(invoiceOrder.discount, settings.currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-600">
                <span>Shipping</span>
                <span>
                  {invoiceOrder.shipping === 0
                    ? 'Free'
                    : formatMoney(invoiceOrder.shipping, settings.currency)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-neutral-200 text-sm font-extrabold text-neutral-950">
                <span>Total</span>
                <span>{formatMoney(invoiceOrder.total, settings.currency)}</span>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => downloadOrderInvoiceFile(invoiceOrder, settings)}
                className="h-9 px-4 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-4 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5"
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
      )}
    </div>
  );
}
