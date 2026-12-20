import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { api, type SafeTrackedOrder } from '../utils/api';
import { formatMoney, getOrderStatusBadgeClass, normalizeOrderStatus } from '../utils/layout';
import type { CourierPartner, OrderRecord, RoutePath, StoreSettings } from '../types';
import { OrderTrackingPanel } from './OrderTrackingPanel';
import { OvaiiSpinner } from './OvaiiSpinner';
import { SmartImage } from './SmartImage';

interface TrackOrderPageProps {
  orders: OrderRecord[];
  couriers?: CourierPartner[];
  settings: StoreSettings;
  onNavigate: (route: RoutePath) => void;
}

function toDisplayOrder(tracked: SafeTrackedOrder): OrderRecord {
  return {
    orderNumber: tracked.orderNumber,
    customerName: tracked.customerFirstName,
    email: '',
    address: '',
    city: tracked.city,
    postalCode: '',
    deliveryMethod: tracked.deliveryMethod,
    paymentLabel: '',
    paymentStatus: tracked.paymentStatus,
    subtotal: tracked.subtotal,
    discount: tracked.discount,
    shipping: tracked.shipping,
    total: tracked.total,
    items: tracked.items,
    placedAt: tracked.placedAt,
    status: tracked.status,
    trackingNumber: tracked.trackingNumber,
    courierId: tracked.courierId,
    courier: tracked.courier,
    courierTrackingUrl: tracked.courierTrackingUrl,
    estimatedDelivery: tracked.estimatedDelivery,
    dispatchNote: tracked.dispatchNote,
    trackingEvents: tracked.trackingEvents,
  };
}

export function TrackOrderPage({
  orders,
  couriers,
  settings,
  onNavigate,
}: TrackOrderPageProps) {
  const [orderNum, setOrderNum] = useState('');
  const [email, setEmail] = useState('');
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [foundOrder, setFoundOrder] = useState<OrderRecord | null>(null);

  const performLookup = async (num: string, mail?: string) => {
    const cleanNum = num.trim().replace(/^#/, '');
    const cleanMail = (mail ?? '').trim().toLowerCase();
    if (!cleanNum || !cleanMail) return;

    setLoading(true);
    try {
      const res = await api.trackOrder(cleanNum, cleanMail);
      setFoundOrder(toDisplayOrder(res.order));
      setSearched(true);
    } catch {
      const localMatch = orders.find(
        (o) =>
          (o.orderNumber.toLowerCase() === cleanNum.toLowerCase() ||
            (o.trackingNumber && o.trackingNumber.toLowerCase() === cleanNum.toLowerCase())) &&
          o.email.toLowerCase() === cleanMail
      );
      setFoundOrder(localMatch ?? null);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const param = params.get('order');
      const mailParam = params.get('email');
      if (!param) return;
      const cleanParam = param.trim().replace(/^#/, '');
      setOrderNum(cleanParam);
      if (mailParam) {
        setEmail(mailParam.trim());
        void performLookup(cleanParam, mailParam.trim());
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(orderNum, email);
  };

  return (
    <div className="bg-[#f4f4f4] min-h-[75vh] py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to store
        </button>

        <div className="bg-white border border-neutral-200 p-6 sm:p-8 space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#018849]">
              Guest Order Tracking
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950 mt-1">
              Track your order
            </h1>
            <p className="text-sm text-neutral-600 mt-1">
              Enter your order or courier tracking number and email address to check delivery progress without signing in.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <label className="block sm:col-span-5">
              <span className="text-xs font-bold uppercase text-neutral-700">
                Order or tracking #
              </span>
              <input
                required
                type="text"
                value={orderNum}
                onChange={(e) => setOrderNum(e.target.value)}
                placeholder="e.g. OV-482910"
                className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
              />
            </label>
            <label className="block sm:col-span-5">
              <span className="text-xs font-bold uppercase text-neutral-700">Email address</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="sm:col-span-2 h-11 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-80 text-white text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center justify-center gap-1.5"
            >
              {loading ? (
                <OvaiiSpinner size="xs" tone="light" />
              ) : (
                <>
                  <Search className="w-3.5 h-3.5" />
                  Track
                </>
              )}
            </button>
          </form>
        </div>

        {searched && !foundOrder && !loading && (
          <div className="bg-white border border-neutral-200 p-8 text-center space-y-2">
            <p className="text-sm font-bold text-neutral-950">No matching order found</p>
            <p className="text-xs text-neutral-600">
              Double-check your order number and email address, or sign in to view your full order history.
            </p>
          </div>
        )}

        {foundOrder && (
          <div className="space-y-4">
            <div className="bg-white border border-neutral-200 px-5 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-base font-extrabold text-neutral-950">
                    Order #{foundOrder.orderNumber}
                  </p>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.04em] ${getOrderStatusBadgeClass(
                      normalizeOrderStatus(foundOrder.status)
                    )}`}
                  >
                    {normalizeOrderStatus(foundOrder.status)}
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Placed {foundOrder.placedAt} · {foundOrder.deliveryMethod}
                </p>
              </div>
              <p className="text-sm font-extrabold text-neutral-950 tabular-nums">
                {formatMoney(foundOrder.total, settings.currency)}
              </p>
            </div>

            <OrderTrackingPanel order={foundOrder} couriers={couriers} />

            <div className="bg-white border border-neutral-200 p-5 sm:px-7 space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-700">
                Items in this order
              </p>
              <div className="flex flex-wrap gap-3">
                {foundOrder.items.map((item) => (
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
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
