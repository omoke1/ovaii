import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  RotateCcw,
  Tag,
  Truck,
} from 'lucide-react';
import { INITIAL_COURIERS } from '../data/cmsSeeds';
import {
  api,
  setCustomerToken,
  type CustomerAccountPayload,
  type EmailDeliveryResult,
} from '../utils/api';
import { containerWidthClass, formatMoney } from '../utils/layout';
import {
  buildMailtoUrl,
  buildWhatsAppUrl,
  downloadOrderInvoiceFile,
  formatOrderInvoiceText,
} from '../utils/notifications';
import type {
  CartItem,
  CourierPartner,
  CustomerAddress,
  CustomerProfile,
  LookbookItem,
  OrderRecord,
  Product,
  RoutePath,
  StoreSettings,
} from '../types';
import { SmartImage } from './SmartImage';

interface CheckoutPageProps {
  products: Product[];
  couriers?: CourierPartner[];
  lookbooks?: LookbookItem[];
  settings: StoreSettings;
  items: CartItem[];
  promoApplied: boolean;
  appliedPromo?: { code: string; type: 'percent' | 'fixed'; value: number } | null;
  appliedPromoCode?: string;
  customerProfile?: CustomerProfile;
  savedAddresses?: CustomerAddress[];
  isSignedIn?: boolean;
  onApplyPromo?: (code: string, subtotal: number) => Promise<{ valid: boolean; error?: string }>;
  onClearPromo?: () => void;
  onCustomerSignIn?: (payload: CustomerAccountPayload) => void;
  stripeConfigured?: boolean;
  stripeMode?: 'test' | 'live' | 'unconfigured';
  paystackConfigured?: boolean;
  paystackMode?: 'test' | 'live' | 'unconfigured';
  onPlaceOrder: (order: OrderRecord, emailDelivery: EmailDeliveryResult) => void;
  onStripeConfirmed?: (order: OrderRecord, emailDelivery?: EmailDeliveryResult) => void;
  onNavigate: (route: RoutePath) => void;
}

export function CheckoutPage({
  products,
  couriers = INITIAL_COURIERS,
  lookbooks = [],
  settings,
  items,
  promoApplied,
  appliedPromo,
  appliedPromoCode,
  customerProfile,
  savedAddresses = [],
  isSignedIn = false,
  onApplyPromo,
  onClearPromo,
  onCustomerSignIn,
  stripeConfigured = false,
  stripeMode = 'unconfigured',
  paystackConfigured = false,
  paystackMode = 'unconfigured',
  onPlaceOrder,
  onStripeConfirmed,
  onNavigate,
}: CheckoutPageProps) {
  const activeCouriers = couriers.filter((c) => c.active);
  const availableCouriers = activeCouriers.length > 0 ? activeCouriers : INITIAL_COURIERS;
  const defaultCourier =
    availableCouriers.find((c) => c.isDefaultStandard) ?? availableCouriers[0];

  const enabledPaymentMethods = (
    [
      settings.allowCardPayments !== false ? 'card' : null,
      settings.allowPaystack || paystackConfigured ? 'paystack' : null,
      settings.allowPayPal ? 'paypal' : null,
      settings.allowBankTransfer !== false ? 'bank' : null,
    ].filter(Boolean) as Array<'card' | 'paystack' | 'paypal' | 'bank'>
  );
  const firstEnabledPayment: 'card' | 'paystack' | 'paypal' | 'bank' = enabledPaymentMethods[0] ?? 'card';

  const defaultSavedAddr =
    savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0] ?? null;

  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<string>(
    defaultSavedAddr?.id ?? ''
  );
  const [customerName, setCustomerName] = useState(
    customerProfile?.name || defaultSavedAddr?.fullName || ''
  );
  const [email, setEmail] = useState(customerProfile?.email ?? '');
  const [phone, setPhone] = useState(customerProfile?.phone || defaultSavedAddr?.phone || '');
  const [address, setAddress] = useState(customerProfile?.address || defaultSavedAddr?.street || '');
  const [city, setCity] = useState(customerProfile?.city || defaultSavedAddr?.city || '');
  const [postalCode, setPostalCode] = useState(
    customerProfile?.postalCode || defaultSavedAddr?.postalCode || ''
  );
  const [deliveryNotes, setDeliveryNotes] = useState(defaultSavedAddr?.instructions || '');
  const [selectedCourierId, setSelectedCourierId] = useState<string>(defaultCourier?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'paystack' | 'paypal' | 'bank'>(firstEnabledPayment);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [pendingStripeOrder, setPendingStripeOrder] = useState<OrderRecord | null>(null);
  const [pendingPaystackOrder, setPendingPaystackOrder] = useState<OrderRecord | null>(null);
  const [verifyingStripe, setVerifyingStripe] = useState(false);
  const [verifyingProvider, setVerifyingProvider] = useState<'Stripe' | 'Paystack'>('Stripe');

  // In-checkout promo state
  const [promoCodeDraft, setPromoCodeDraft] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoErr, setPromoErr] = useState('');
  const [promoShakeKey, setPromoShakeKey] = useState(0);

  // Guest post-checkout OTP conversion state
  const [otpStage, setOtpStage] = useState<'idle' | 'code' | 'verified'>('idle');
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState('');

  const applySavedAddress = (addr: CustomerAddress) => {
    setSelectedSavedAddressId(addr.id);
    if (addr.fullName) setCustomerName(addr.fullName);
    if (addr.phone) setPhone(addr.phone);
    setAddress(addr.street);
    setCity(addr.city);
    setPostalCode(addr.postalCode ?? '');
    if (addr.instructions) setDeliveryNotes(addr.instructions);
  };

  useEffect(() => {
    if (enabledPaymentMethods.length > 0 && !enabledPaymentMethods.includes(paymentMethod)) {
      setPaymentMethod(enabledPaymentMethods[0]);
    }
  }, [enabledPaymentMethods.join(','), paymentMethod]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sessionId = params.get('stripe_session');
      const paystackRef = params.get('paystack_ref') || params.get('reference');
      const orderNum = params.get('order');
      const cancelled = params.get('cancelled');

      if (cancelled === '1') {
        setSubmitError(
          `Checkout was cancelled${orderNum ? ` for order #${orderNum}` : ''}. Your order remains pending payment.`
        );
        return;
      }

      if (sessionId && orderNum) {
        setVerifyingProvider('Stripe');
        setVerifyingStripe(true);
        void api
          .confirmStripeSession({ sessionId, orderNumber: orderNum })
          .then((res) => {
            if (res.verified && res.order) {
              setConfirmedOrder(res.order);
              onStripeConfirmed?.(res.order, res.emailDelivery);
              window.history.replaceState({}, '', '/checkout');
            }
          })
          .catch((err) => {
            setSubmitError(
              err instanceof Error ? err.message : 'Unable to confirm Stripe payment.'
            );
          })
          .finally(() => setVerifyingStripe(false));
        return;
      }

      if (paystackRef && orderNum) {
        setVerifyingProvider('Paystack');
        setVerifyingStripe(true);
        void api
          .confirmPaystackPayment({ reference: paystackRef, orderNumber: orderNum })
          .then((res) => {
            if (res.verified && res.order) {
              setConfirmedOrder(res.order);
              onStripeConfirmed?.(res.order, res.emailDelivery);
              window.history.replaceState({}, '', '/checkout');
            }
          })
          .catch((err) => {
            setSubmitError(
              err instanceof Error ? err.message : 'Unable to confirm Paystack payment.'
            );
          })
          .finally(() => setVerifyingStripe(false));
      }
    } catch {
      // Ignore URL parse errors
    }
  }, [onStripeConfirmed]);

  const selectedCourier =
    availableCouriers.find((c) => c.id === selectedCourierId) ?? defaultCourier;

  const detailedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const cw = product.colourways?.find((c) => c.id === item.colourId);
      return { ...item, product, image: cw?.image ?? product.image };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const subtotal = detailedItems.reduce(
    (sum, entry) => sum + entry.product.price * entry.quantity,
    0
  );
  const promoDiscount = promoApplied
    ? appliedPromo
      ? appliedPromo.type === 'percent'
        ? subtotal * (appliedPromo.value / 100)
        : Math.min(subtotal, appliedPromo.value)
      : subtotal * (settings.promoDiscountPercent / 100)
    : 0;
  const cartProductIds = new Set(detailedItems.map((i) => i.productId));
  let matchedLookbook: LookbookItem | null = null;
  let bundleDiscount = 0;
  for (const lb of lookbooks) {
    if (lb.status !== 'Active' || lb.bundleDiscountPercent <= 0 || lb.productIds.length === 0) continue;
    if (lb.productIds.every((pid) => cartProductIds.has(pid))) {
      const lookSum = lb.productIds.reduce((sum, pid) => {
        const entry = detailedItems.find((e) => e.productId === pid);
        return sum + (entry ? entry.product.price : 0);
      }, 0);
      const pct = Math.min(50, Math.max(0, Number(lb.bundleDiscountPercent) || 0));
      const candidate = Number((lookSum * (pct / 100)).toFixed(2));
      if (candidate > bundleDiscount) {
        bundleDiscount = candidate;
        matchedLookbook = lb;
      }
    }
  }
  const usingBundleDiscount = bundleDiscount > promoDiscount;
  const discount = Math.min(subtotal, Math.max(promoDiscount, bundleDiscount));
  const resolvedPromoCode = appliedPromo?.code || appliedPromoCode || settings.promoCode;
  const afterDiscount = Math.max(0, subtotal - discount);
  const taxRate = Math.max(0, Number(settings.taxRatePercent) || 0);
  const taxIncluded = settings.taxIncludedInPrices !== false;
  const taxAmount =
    taxRate > 0
      ? taxIncluded
        ? afterDiscount - afterDiscount / (1 + taxRate / 100)
        : afterDiscount * (taxRate / 100)
      : 0;
  const isFreeStandard =
    selectedCourier &&
    !selectedCourier.supportsExpress &&
    afterDiscount >= settings.freeDeliveryThreshold;
  const shipping = selectedCourier
    ? isFreeStandard
      ? 0
      : selectedCourier.rate
    : afterDiscount >= settings.freeDeliveryThreshold
      ? 0
      : settings.standardShippingFee;
  const total = afterDiscount + shipping;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);

    try {
      let createdOrder: OrderRecord;
      let delivery: EmailDeliveryResult = { sent: false, provider: 'unconfigured' };

      if (paymentMethod === 'card' && stripeConfigured && pendingStripeOrder) {
        createdOrder = pendingStripeOrder;
      } else if (paymentMethod === 'paystack' && paystackConfigured && pendingPaystackOrder) {
        createdOrder = pendingPaystackOrder;
      } else {
        const res = await api.placeOrder({
          customerName: customerName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || undefined,
          address: address.trim(),
          city: city.trim(),
          postalCode: postalCode.trim().toUpperCase(),
          courierId: selectedCourier?.id,
          paymentMethod,
          promoCode: promoApplied ? resolvedPromoCode : undefined,
          lookbookIds: matchedLookbook ? [matchedLookbook.id] : undefined,
          notes: deliveryNotes.trim() || undefined,
          items: detailedItems.map((entry) => ({
            productId: entry.productId,
            colourId: entry.colourId,
            colourName: entry.colourName,
            size: entry.size,
            quantity: entry.quantity,
          })),
        });
        createdOrder = res.order;
        delivery = res.emailDelivery;
        if (paymentMethod === 'card' && stripeConfigured) {
          setPendingStripeOrder(createdOrder);
        }
        if (paymentMethod === 'paystack' && paystackConfigured) {
          setPendingPaystackOrder(createdOrder);
        }
      }

      if (paymentMethod === 'card' && stripeConfigured) {
        const session = await api.createStripeCheckoutSession({
          orderNumber: createdOrder.orderNumber,
          email: createdOrder.email,
        });
        if (session.url && session.url.startsWith('https://checkout.stripe.com/')) {
          window.location.assign(session.url);
          return;
        }
        throw new Error('Invalid Stripe checkout redirect URL.');
      }

      if (paymentMethod === 'paystack' && paystackConfigured) {
        const init = await api.initializePaystackPayment({
          orderNumber: createdOrder.orderNumber,
          email: createdOrder.email,
        });
        if (init.authorizationUrl && init.authorizationUrl.startsWith('https://checkout.paystack.com/')) {
          window.location.assign(init.authorizationUrl);
          return;
        }
        throw new Error('Invalid Paystack checkout redirect URL.');
      }

      onPlaceOrder(createdOrder, delivery);
      setConfirmedOrder(createdOrder);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (verifyingStripe) {
    return (
      <div className="bg-[#f4f4f4] min-h-[70vh] flex items-center justify-center p-6">
        <div className="bg-white border border-neutral-200 px-8 py-10 text-center space-y-2 max-w-md">
          <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#018849]">
            Verifying Payment
          </p>
          <p className="text-sm text-neutral-700">
            Confirming your payment directly with {verifyingProvider}…
          </p>
        </div>
      </div>
    );
  }

  if (confirmedOrder) {
    return (
      <div className="bg-[#f4f4f4] min-h-[70vh] py-12 px-4">
        <div className="max-w-2xl mx-auto bg-white border border-neutral-200 p-8 sm:p-10 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-8 h-8 text-[#018849] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-[#018849]">
                Order #{confirmedOrder.orderNumber}
              </p>
              <h1 className="text-2xl font-extrabold text-neutral-950 mt-0.5">
                Thank you for your order
              </h1>
            </div>
          </div>

          <div className="border-t border-b border-neutral-200 py-5 space-y-3">
            {confirmedOrder.items.map((item) => (
              <div key={`${item.productId}-${item.size}`} className="flex items-center gap-4 text-sm">
                <div className="w-14 aspect-[3/4] bg-[#f2f2f2] shrink-0 overflow-hidden">
                  <SmartImage crop={item.image} alt={item.title} className="w-full h-full" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-neutral-950 truncate">{item.title}</p>
                  <p className="text-xs text-neutral-500">
                    {item.colourName} · {item.size} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-bold tabular-nums">
                  {formatMoney(item.unitPrice * item.quantity, settings.currency)}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-neutral-700">
            <div>
              <p className="font-bold uppercase tracking-[0.04em] text-neutral-950 mb-1">
                Delivering to
              </p>
              <p>{confirmedOrder.customerName}</p>
              <p>{confirmedOrder.address}</p>
              <p>
                {confirmedOrder.city}, {confirmedOrder.postalCode}
              </p>
              {confirmedOrder.notes && (
                <p className="mt-1.5 text-neutral-500 italic">
                  Note: &ldquo;{confirmedOrder.notes}&rdquo;
                </p>
              )}
            </div>
            <div>
              <p className="font-bold uppercase tracking-[0.04em] text-neutral-950 mb-1">
                Courier, Delivery &amp; Payment
              </p>
              <p>{confirmedOrder.deliveryMethod}</p>
              {confirmedOrder.trackingNumber && (
                <p className="font-mono text-[11px] text-neutral-600 mt-0.5">
                  Tracking: {confirmedOrder.trackingNumber}
                </p>
              )}
              {confirmedOrder.courierTrackingUrl && (
                <a
                  href={confirmedOrder.courierTrackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#018849] hover:underline mt-0.5"
                >
                  <ExternalLink className="w-3 h-3" />
                  Track directly with {confirmedOrder.courier}
                </a>
              )}
              <p className="mt-1">{confirmedOrder.paymentLabel}</p>
              <p className="font-bold text-neutral-950 mt-2 tabular-nums">
                Total: {formatMoney(confirmedOrder.total, settings.currency)}
              </p>
            </div>
          </div>

          {!isSignedIn && onCustomerSignIn && otpStage !== 'verified' && settings.enableEmailOtp !== false && (
            <div className="bg-neutral-50 border border-neutral-300 p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <KeyRound className="w-4 h-4 text-neutral-950 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                      Save &amp; manage this order in your account
                    </p>
                    <p className="text-[11px] text-neutral-600 mt-0.5">
                      Verify <span className="font-semibold text-neutral-900">{confirmedOrder.email}</span> with a 6-digit email code to unlock live tracking, Messages with Customer Care, and self-serve edits before dispatch.
                    </p>
                  </div>
                </div>
              </div>

              {otpStage === 'idle' ? (
                <button
                  type="button"
                  disabled={otpBusy}
                  onClick={async () => {
                    setOtpError('');
                    setOtpBusy(true);
                    try {
                      await api.requestCustomerOtp({
                        email: confirmedOrder.email,
                        name: confirmedOrder.customerName,
                      });
                      setOtpStage('code');
                    } catch (err) {
                      setOtpError(
                        err instanceof Error ? err.message : 'Unable to send verification code.'
                      );
                    } finally {
                      setOtpBusy(false);
                    }
                  }}
                  className="h-9 px-4 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-extrabold uppercase tracking-[0.06em] disabled:opacity-50 cursor-pointer"
                >
                  {otpBusy ? 'Sending code...' : 'Send 6-digit sign-in code'}
                </button>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const clean = otpCode.replace(/\D/g, '').slice(0, 6);
                    if (clean.length !== 6) {
                      setOtpError('Enter the 6-digit code sent to your email.');
                      return;
                    }
                    setOtpError('');
                    setOtpBusy(true);
                    try {
                      const res = await api.verifyCustomerOtp({
                        email: confirmedOrder.email,
                        code: clean,
                        name: confirmedOrder.customerName,
                      });
                      setCustomerToken(res.token);
                      onCustomerSignIn(res);
                      setOtpStage('verified');
                    } catch (err) {
                      setOtpError(err instanceof Error ? err.message : 'Invalid verification code.');
                    } finally {
                      setOtpBusy(false);
                    }
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit code"
                    className="h-9 w-36 px-3 border border-neutral-400 bg-white text-xs font-mono tracking-[0.2em] focus:border-neutral-950 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={otpBusy || otpCode.length !== 6}
                    className="h-9 px-4 bg-[#018849] hover:bg-[#006d3a] text-white text-[11px] font-extrabold uppercase tracking-[0.06em] disabled:opacity-50 cursor-pointer"
                  >
                    {otpBusy ? 'Verifying...' : 'Verify & Open Account'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOtpStage('idle')}
                    className="text-[11px] font-semibold text-neutral-600 hover:text-neutral-950 underline underline-offset-4 px-1"
                  >
                    Resend
                  </button>
                </form>
              )}

              {otpError && <p className="text-[11px] font-medium text-rose-700">{otpError}</p>}
            </div>
          )}

          {isSignedIn && (
            <div className="bg-[#f4fbf7] border border-[#cde8d8] px-4 py-2.5 flex items-center gap-2 text-xs text-[#0c5d37]">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#018849]" />
              <span>Linked to your signed-in OVAII account.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
            <a
              href={buildMailtoUrl(
                confirmedOrder.email,
                `Order #${confirmedOrder.orderNumber} Confirmed — ${settings.storeName} Invoice`,
                formatOrderInvoiceText(confirmedOrder, settings)
              )}
              className="h-10 px-3 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              Email Receipt
            </a>
            {settings.whatsappEnabled !== false &&
              (settings.whatsappNumber?.trim() || settings.storePhone?.trim()) && (
                <a
                  href={buildWhatsAppUrl(
                    settings.whatsappNumber?.trim() || settings.storePhone,
                    formatOrderInvoiceText(confirmedOrder, settings)
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 px-3 border border-[#018849] text-[#018849] hover:bg-[#f4fbf7] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Receipt
                </a>
              )}
            <button
              type="button"
              onClick={() => downloadOrderInvoiceFile(confirmedOrder, settings)}
              className="h-10 px-3 border border-neutral-300 hover:border-neutral-950 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download Invoice
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="flex-1 h-11 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em] transition-colors"
            >
              Track order live
            </button>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="flex-1 h-11 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em] hover:bg-neutral-800 transition-colors"
            >
              View order history
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex-1 h-11 border border-neutral-950 text-neutral-950 text-xs font-extrabold uppercase tracking-[0.06em] hover:bg-neutral-100 transition-colors"
            >
              Continue shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (detailedItems.length === 0) {
    return (
      <div className="bg-[#f4f4f4] min-h-[60vh] py-20 px-4 text-center">
        <div className="max-w-md mx-auto bg-white p-10 border border-neutral-200 space-y-4">
          {submitError ? (
            <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 text-left">
              {submitError}
            </p>
          ) : null}
          <h1 className="text-lg font-extrabold uppercase">Nothing to checkout yet</h1>
          <p className="text-sm text-neutral-600">
            Add at least one item to your bag before checking out.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('women')}
            className="mt-2 px-6 py-3 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
          >
            Browse products
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#f4f4f4] min-h-screen py-8 sm:py-12">
      <div className={containerWidthClass(settings.pageWidths?.checkout ?? 'full', 'max-w-[1120px]')}>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-extrabold uppercase tracking-[0.06em] text-neutral-950">
            Checkout
          </h1>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600">
            <Lock className="w-3.5 h-3.5" />
            Guest checkout enabled — no account required
          </span>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form Column */}
          <div className="lg:col-span-7 space-y-5">
            <section className="bg-white border border-neutral-200 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                  1. Delivery Address
                </h2>
                {savedAddresses.length > 0 && (
                  <span className="text-[11px] font-semibold text-neutral-500">
                    {savedAddresses.length} saved {savedAddresses.length === 1 ? 'address' : 'addresses'}
                  </span>
                )}
              </div>

              {savedAddresses.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {savedAddresses.map((addr) => {
                    const active = selectedSavedAddressId === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => applySavedAddress(addr)}
                        className={`text-left p-3 border transition-colors cursor-pointer ${
                          active
                            ? 'border-neutral-950 bg-neutral-50'
                            : 'border-neutral-200 hover:border-neutral-400 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-neutral-950 truncate">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            {addr.fullName}
                          </span>
                          {addr.isDefault && (
                            <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 bg-neutral-950 text-white shrink-0">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-neutral-700 truncate mt-1">
                          {addr.street}
                        </p>
                        <p className="text-[10px] text-neutral-500 truncate">
                          {addr.city}
                          {addr.state ? `, ${addr.state}` : ''}
                          {addr.postalCode ? ` · ${addr.postalCode}` : ''}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-bold uppercase text-neutral-700">Full name</span>
                  <input
                    required
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase text-neutral-700">Email address</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => {
                      const trimmed = email.trim().toLowerCase();
                      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) && detailedItems.length > 0) {
                        const summary = detailedItems
                          .slice(0, 3)
                          .map((d) => `${d.quantity}× ${d.product.title}`)
                          .join(', ');
                        void api
                          .captureAbandonedCart({
                            email: trimmed,
                            customerName: customerName.trim() || undefined,
                            itemsSummary: summary,
                            value: total,
                          })
                          .catch(() => {});
                      }
                    }}
                    placeholder="you@example.com"
                    className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase text-neutral-700">Phone number</span>
                  <input
                    type="tel"
                    required={settings.requirePhoneCheckout ?? false}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+44 7700 900000"
                    className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-xs font-bold uppercase text-neutral-700">Street address</span>
                  <input
                    required
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street and building number"
                    className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase text-neutral-700">City</span>
                  <input
                    required
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase text-neutral-700">Postal code</span>
                  <input
                    required
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="Postal / ZIP code"
                    className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm uppercase focus:outline-none focus:border-neutral-950"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-xs font-bold uppercase text-neutral-700">
                    Delivery / Gift Note (optional)
                  </span>
                  <input
                    type="text"
                    maxLength={500}
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Gate code, concierge instructions, or gift message..."
                    className="mt-1 w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-950"
                  />
                </label>
              </div>
            </section>

            <section className="bg-white border border-neutral-200 p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                  2. Courier &amp; Delivery Options
                </h2>
                <span className="text-[11px] text-neutral-500">
                  Free standard over {formatMoney(settings.freeDeliveryThreshold, settings.currency)}
                </span>
              </div>
              {availableCouriers.map((courier) => {
                const selected = selectedCourier?.id === courier.id;
                const freeEligible =
                  !courier.supportsExpress && afterDiscount >= settings.freeDeliveryThreshold;
                return (
                  <label
                    key={courier.id}
                    className={`flex items-center justify-between gap-3 p-4 border cursor-pointer transition-colors ${
                      selected
                        ? 'border-neutral-950 bg-neutral-50'
                        : 'border-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    <span className="flex items-start gap-3 text-sm">
                      <input
                        type="radio"
                        name="delivery"
                        checked={selected}
                        onChange={() => setSelectedCourierId(courier.id)}
                        className="accent-neutral-950 mt-1"
                      />
                      <span>
                        <span className="font-bold text-neutral-950 flex flex-wrap items-center gap-2">
                          <span>{courier.name}</span>
                          {courier.supportsExpress && (
                            <span className="px-1.5 py-0.5 text-[10px] font-extrabold uppercase bg-sky-100 text-sky-900">
                              Express
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-neutral-600 block mt-0.5">
                          {courier.serviceLevel} · ETA: {courier.etaText}
                        </span>
                        <span className="text-[11px] text-neutral-400 block">
                          Coverage: {courier.regions}
                        </span>
                      </span>
                    </span>
                    <span className="text-sm font-bold tabular-nums shrink-0">
                      {freeEligible ? 'Free' : formatMoney(courier.rate, settings.currency)}
                    </span>
                  </label>
                );
              })}
            </section>

            <section className="bg-white border border-neutral-200 p-6 space-y-3">
              <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-2">
                3. Payment Method
              </h2>
              <div
                className={`grid grid-cols-1 gap-3 ${
                  enabledPaymentMethods.length >= 4
                    ? 'sm:grid-cols-2 lg:grid-cols-4'
                    : enabledPaymentMethods.length === 3
                      ? 'sm:grid-cols-3'
                      : enabledPaymentMethods.length === 2
                        ? 'sm:grid-cols-2'
                        : 'sm:grid-cols-1'
                }`}
              >
                {enabledPaymentMethods.includes('card') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`h-11 text-xs font-extrabold uppercase tracking-[0.04em] border ${
                      paymentMethod === 'card'
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'border-neutral-300 text-neutral-800'
                    }`}
                  >
                    Debit / Credit Card
                  </button>
                )}
                {enabledPaymentMethods.includes('paystack') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paystack')}
                    className={`h-11 text-xs font-extrabold uppercase tracking-[0.04em] border ${
                      paymentMethod === 'paystack'
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'border-neutral-300 text-neutral-800'
                    }`}
                  >
                    Paystack
                  </button>
                )}
                {enabledPaymentMethods.includes('paypal') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paypal')}
                    className={`h-11 text-xs font-extrabold uppercase tracking-[0.04em] border ${
                      paymentMethod === 'paypal'
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'border-neutral-300 text-neutral-800'
                    }`}
                  >
                    PayPal
                  </button>
                )}
                {enabledPaymentMethods.includes('bank') && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank')}
                    className={`h-11 text-xs font-extrabold uppercase tracking-[0.04em] border ${
                      paymentMethod === 'bank'
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'border-neutral-300 text-neutral-800'
                    }`}
                  >
                    Bank Transfer
                  </button>
                )}
              </div>
              {paymentMethod === 'bank' && settings.bankTransferInstructions && (
                <div className="bg-neutral-50 border border-neutral-200 p-3.5 text-xs text-neutral-700 whitespace-pre-line">
                  <p className="font-bold text-neutral-950 mb-1">Bank Transfer Instructions</p>
                  {settings.bankTransferInstructions}
                </div>
              )}
              <p className="text-xs text-neutral-500 pt-1">
                {enabledPaymentMethods.length === 0
                  ? 'No payment methods are currently enabled in store settings.'
                  : paymentMethod === 'paystack' && paystackConfigured
                    ? paystackMode === 'test'
                      ? 'Paystack Test Mode active — you will be redirected to Paystack to pay by card, bank, or transfer.'
                      : 'Secure NGN & international card payment powered by Paystack.'
                    : paymentMethod === 'paystack'
                      ? 'Order will be saved as Pending payment until PAYSTACK_SECRET_KEY is configured on the server.'
                      : paymentMethod === 'card' && stripeConfigured
                        ? stripeMode === 'test'
                          ? 'Stripe Test Mode active — you will be redirected to Stripe Checkout to pay with a test card.'
                          : 'Secure card payment powered by Stripe Checkout.'
                        : paymentMethod === 'card'
                          ? 'Order will be saved as Pending payment until STRIPE_SECRET_KEY (sk_test_...) is set on the server.'
                          : paymentMethod === 'bank'
                            ? 'Your order will be reserved as Pending payment while we verify your bank transfer.'
                            : 'Orders are validated server-side against live inventory and confirmed via email.'}
              </p>
            </section>
          </div>

          {/* Right Summary Column */}
          <aside className="lg:col-span-5 lg:sticky lg:top-[168px] bg-white border border-neutral-200 p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                {detailedItems.reduce((s, e) => s + e.quantity, 0)} Items
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('bag')}
                className="text-xs font-semibold underline underline-offset-4 text-neutral-700 hover:text-neutral-950"
              >
                Edit bag
              </button>
            </div>

            <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
              {detailedItems.map((entry) => (
                <div key={entry.key} className="flex gap-3 text-xs">
                  <div className="w-16 aspect-[3/4] bg-[#f2f2f2] shrink-0 overflow-hidden">
                    <SmartImage crop={entry.image} alt={entry.product.alt} className="w-full h-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-neutral-950 tabular-nums">
                      {formatMoney(entry.product.price * entry.quantity, settings.currency)}
                    </p>
                    <p className="text-neutral-700 line-clamp-2 mt-0.5">{entry.product.title}</p>
                    <p className="text-neutral-500 mt-1">
                      {entry.colourName} · {entry.size.split(' - ')[0]} · Qty {entry.quantity}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {onApplyPromo && (
              <div className="border-t border-neutral-200 pt-4 space-y-2">
                {promoApplied ? (
                  <div className="flex items-center justify-between gap-2 bg-neutral-50 border border-neutral-200 px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#018849]">
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      Promo {resolvedPromoCode} applied
                    </span>
                    {onClearPromo && (
                      <button
                        type="button"
                        onClick={() => {
                          onClearPromo();
                          setPromoCodeDraft('');
                          setPromoErr('');
                        }}
                        className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-950 underline underline-offset-2 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    key={promoShakeKey > 0 ? `chk-promo-${promoShakeKey}` : 'chk-promo-init'}
                    className={`space-y-1.5 ${promoShakeKey > 0 && promoErr ? 'anim-shake' : ''}`}
                  >
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={promoCodeDraft}
                        onChange={(e) => setPromoCodeDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void (async () => {
                              if (!promoCodeDraft.trim() || promoBusy) return;
                              setPromoErr('');
                              setPromoBusy(true);
                              try {
                                const res = await onApplyPromo(promoCodeDraft, subtotal);
                                if (!res.valid) {
                                  setPromoErr(res.error || 'Invalid or inactive promo code.');
                                  setPromoShakeKey((k) => k + 1);
                                }
                              } catch (err) {
                                setPromoErr(
                                  err instanceof Error ? err.message : 'Unable to verify promo code.'
                                );
                                setPromoShakeKey((k) => k + 1);
                              } finally {
                                setPromoBusy(false);
                              }
                            })();
                          }
                        }}
                        placeholder={`Promo code (${settings.promoCode})`}
                        className="flex-1 h-9 px-3 border border-neutral-300 text-xs uppercase font-medium focus:outline-none focus:border-neutral-950"
                      />
                      <button
                        type="button"
                        disabled={promoBusy || !promoCodeDraft.trim()}
                        onClick={async () => {
                          setPromoErr('');
                          setPromoBusy(true);
                          try {
                            const res = await onApplyPromo(promoCodeDraft, subtotal);
                            if (!res.valid) {
                              setPromoErr(res.error || 'Invalid or inactive promo code.');
                              setPromoShakeKey((k) => k + 1);
                            }
                          } catch (err) {
                            setPromoErr(
                              err instanceof Error ? err.message : 'Unable to verify promo code.'
                            );
                            setPromoShakeKey((k) => k + 1);
                          } finally {
                            setPromoBusy(false);
                          }
                        }}
                        className="h-9 px-3.5 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-extrabold uppercase tracking-[0.06em] disabled:opacity-50 cursor-pointer"
                      >
                        {promoBusy ? '...' : 'Apply'}
                      </button>
                    </div>
                    {promoErr && <p className="text-[11px] font-medium text-[#d01345]">{promoErr}</p>}
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-neutral-200 pt-4 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between text-neutral-700">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal, settings.currency)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#018849] font-semibold">
                  <span>
                    {usingBundleDiscount && matchedLookbook
                      ? `Lookbook bundle (${matchedLookbook.bundleDiscountPercent}% off)`
                      : `Promo (${resolvedPromoCode})`}
                  </span>
                  <span>-{formatMoney(discount, settings.currency)}</span>
                </div>
              )}
              {taxRate > 0 && (
                <div className="flex justify-between text-neutral-500 text-xs">
                  <span>
                    {taxIncluded
                      ? `VAT / Tax included (${taxRate}%)`
                      : `Estimated VAT / Tax (${taxRate}%)`}
                  </span>
                  <span>{formatMoney(taxAmount, settings.currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-700">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" />
                  Delivery
                </span>
                <span>{shipping === 0 ? 'Free' : formatMoney(shipping, settings.currency)}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-neutral-200 text-base font-extrabold text-neutral-950">
                <span>Total to pay</span>
                <span>{formatMoney(total, settings.currency)}</span>
              </div>
            </div>

            <div className="bg-neutral-50 border border-neutral-200 p-3 flex items-start gap-2.5 text-[11px] text-neutral-600">
              <RotateCcw className="w-4 h-4 text-[#018849] shrink-0 mt-0.5" />
              <p>
                <span className="font-bold text-neutral-900">Easy 28-day returns.</span>{' '}
                Unworn items with original tags can be returned or exchanged from your account dashboard.
              </p>
            </div>

            {submitError && (
              <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2">
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 bg-[#018849] hover:bg-[#006d3a] disabled:opacity-60 text-white text-sm font-extrabold uppercase tracking-[0.06em] transition-colors"
            >
              {submitting ? 'Placing Order...' : 'Place Order'}
            </button>
          </aside>
        </form>
      </div>
    </div>
  );
}
