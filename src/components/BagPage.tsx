import { useMemo, useState, type FormEvent } from 'react';
import { Clock, Heart, Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { containerWidthClass, formatMoney } from '../utils/layout';
import { getComplementaryMatches } from '../utils/pairing';
import type { CartItem, LookbookItem, Product, RoutePath, StoreSettings } from '../types';
import { ProductCard } from './ProductCard';
import { SmartImage } from './SmartImage';

interface BagPageProps {
  products: Product[];
  lookbooks?: LookbookItem[];
  settings: StoreSettings;
  items: CartItem[];
  savedIds: string[];
  recentlyViewedIds: string[];
  promoApplied: boolean;
  appliedPromo?: { code: string; type: 'percent' | 'fixed'; value: number } | null;
  onApplyPromo: (code: string, subtotal: number) => Promise<{ valid: boolean; error?: string }>;
  onUpdateQty: (key: string, delta: number) => void;
  onUpdateSize: (key: string, newSize: string) => void;
  onRemoveItem: (key: string) => void;
  onMoveToSaved: (item: CartItem) => void;
  onToggleSave: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
  onNavigate: (route: RoutePath) => void;
}

export function BagPage({
  products,
  lookbooks = [],
  settings,
  items,
  savedIds,
  recentlyViewedIds,
  promoApplied,
  appliedPromo,
  onApplyPromo,
  onUpdateQty,
  onUpdateSize,
  onRemoveItem,
  onMoveToSaved,
  onToggleSave,
  onSelectProduct,
  onQuickAdd,
  onNavigate,
}: BagPageProps) {
  const [promoInput, setPromoInput] = useState(
    promoApplied ? (appliedPromo?.code || settings.promoCode) : ''
  );
  const [promoError, setPromoError] = useState('');
  const [promoShakeKey, setPromoShakeKey] = useState(0);
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [fitSizes, setFitSizes] = useState<Record<string, string>>({});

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
  const activePromoLabel = appliedPromo?.code || settings.promoCode;
  const afterDiscount = Math.max(0, subtotal - discount);
  const taxRate = Math.max(0, Number(settings.taxRatePercent) || 0);
  const taxIncluded = settings.taxIncludedInPrices !== false;
  const taxAmount =
    taxRate > 0
      ? taxIncluded
        ? afterDiscount - afterDiscount / (1 + taxRate / 100)
        : afterDiscount * (taxRate / 100)
      : 0;
  const shipping =
    detailedItems.length === 0 || afterDiscount >= settings.freeDeliveryThreshold
      ? 0
      : settings.standardShippingFee;
  const total = afterDiscount + shipping;
  const remaining = Math.max(0, settings.freeDeliveryThreshold - afterDiscount);

  const fitMatches = useMemo(() => {
    if (!(settings.enableFitPairing ?? true) || detailedItems.length === 0) return [];
    return getComplementaryMatches({
      anchorProducts: detailedItems.map((e) => e.product),
      allProducts: products,
      excludeIds: items.map((i) => i.productId),
      anchorSizes: items.map((i) => i.size),
      limit: settings.fitPairingCount ?? 4,
    });
  }, [settings.enableFitPairing, settings.fitPairingCount, detailedItems, products, items]);

  const recentProducts = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 4);

  const handlePromo = async (e: FormEvent) => {
    e.preventDefault();
    setPromoError('');
    setApplyingPromo(true);
    try {
      const res = await onApplyPromo(promoInput, subtotal);
      if (!res.valid) {
        setPromoError(res.error || 'Invalid or inactive promo code.');
        setPromoShakeKey((k) => k + 1);
      }
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : 'Unable to verify promo code.');
      setPromoShakeKey((k) => k + 1);
    } finally {
      setApplyingPromo(false);
    }
  };

  if (detailedItems.length === 0) {
    return (
      <div className="bg-[#f4f4f4] min-h-[60vh] py-20 px-4">
        <div className="max-w-lg mx-auto bg-white p-12 text-center border border-neutral-200">
          <ShoppingBag className="w-12 h-12 mx-auto text-neutral-300 mb-4 stroke-[1.25]" />
          <h1 className="text-xl font-extrabold uppercase tracking-[0.04em] text-neutral-950">
            Your bag is empty
          </h1>
          <p className="mt-2 text-sm text-neutral-600">
            When you add items to your bag, they&apos;ll appear right here ready for checkout.
          </p>
          <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => onNavigate('women')}
              className="px-6 py-3 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em] hover:bg-neutral-800 transition-colors"
            >
              Shop Women
            </button>
            <button
              type="button"
              onClick={() => onNavigate('men')}
              className="px-6 py-3 border border-neutral-950 text-neutral-950 text-xs font-extrabold uppercase tracking-[0.06em] hover:bg-neutral-100 transition-colors"
            >
              Shop Men
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#f4f4f4] min-h-screen py-8 sm:py-12">
      <div className={containerWidthClass(settings.pageWidths?.bag ?? 'full', 'max-w-[1160px]')}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Bag Items */}
          <div className="lg:col-span-8 space-y-3">
            <div className="bg-white px-6 py-4 flex items-center justify-between border border-neutral-200">
              <h1 className="text-lg font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                My Bag
              </h1>
              <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600">
                <Clock className="w-3.5 h-3.5" />
                Items are reserved for 60 minutes
              </span>
            </div>

            {/* Free delivery bar */}
            {settings.showFreeShippingBar !== false && (
              <div
                className={`bg-white px-6 py-3.5 border border-neutral-200 text-xs ${
                  remaining === 0 ? 'anim-shipping-done' : ''
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-neutral-800 tabular-nums">
                  <Truck className="w-4 h-4 text-[#018849] shrink-0" />
                  {remaining === 0
                    ? 'You qualify for FREE standard delivery worldwide.'
                    : `Spend ${formatMoney(remaining, settings.currency)} more to unlock FREE standard delivery.`}
                </div>
                <div className="mt-2 h-1.5 w-full bg-neutral-200 overflow-hidden">
                  <div
                    className="h-full bg-[#018849] transition-all duration-300"
                    style={{ width: `${Math.min(100, (afterDiscount / Math.max(1, settings.freeDeliveryThreshold)) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Items */}
            <div className="bg-white border border-neutral-200 divide-y divide-neutral-200">
              {detailedItems.map((entry) => {
                const isSale = typeof entry.product.originalPrice === 'number';
                return (
                  <article key={entry.key} className="p-5 sm:p-6 flex gap-4 sm:gap-5">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(entry.product)}
                      className="w-24 sm:w-28 aspect-[3/4] bg-[#f2f2f2] shrink-0 overflow-hidden"
                    >
                      <SmartImage crop={entry.image} alt={entry.product.alt} className="w-full h-full" />
                    </button>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 tabular-nums">
                            <span
                              className={`text-base font-extrabold ${
                                isSale ? 'text-[#d01345]' : 'text-neutral-950'
                              }`}
                            >
                              {formatMoney(entry.product.price * entry.quantity, settings.currency)}
                            </span>
                            {isSale && (
                              <span className="text-xs text-neutral-500 line-through">
                                {formatMoney(entry.product.originalPrice! * entry.quantity, settings.currency)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectProduct(entry.product)}
                            className="mt-1 text-left text-sm font-medium text-neutral-900 hover:underline underline-offset-4 line-clamp-2"
                          >
                            {entry.product.title}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.key)}
                          aria-label={`Remove ${entry.product.title}`}
                          className="text-neutral-500 hover:text-neutral-950 p-1 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Controls: Colour | Size dropdown | Qty stepper */}
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-semibold text-neutral-700 uppercase pr-3 border-r border-neutral-300">
                          {entry.colourName}
                        </span>

                        <select
                          aria-label={`Size for ${entry.product.title}`}
                          value={entry.size}
                          onChange={(e) => onUpdateSize(entry.key, e.target.value)}
                          className="border border-neutral-300 px-2 py-1 text-xs font-medium bg-white focus:outline-none focus:border-neutral-950"
                        >
                          {entry.product.sizes.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>

                        <div className="inline-flex items-center border border-neutral-300">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.key, -1)}
                            aria-label="Decrease quantity"
                            className="w-7 h-7 flex items-center justify-center hover:bg-neutral-100"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-7 text-center font-bold tabular-nums">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.key, 1)}
                            aria-label="Increase quantity"
                            className="w-7 h-7 flex items-center justify-center hover:bg-neutral-100"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onMoveToSaved(entry)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 hover:text-neutral-950 self-start"
                      >
                        <Heart className="w-3.5 h-3.5" />
                        Save for later
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Right column: Sticky Order Summary */}
          <aside className="lg:col-span-4 lg:sticky lg:top-[168px] bg-white border border-neutral-200 p-6 space-y-5">
            <h2 className="text-base font-extrabold uppercase tracking-[0.06em] text-neutral-950 pb-3 border-b border-neutral-200">
              Total
            </h2>

            <div className="space-y-2.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="font-bold text-neutral-900">Sub-total</span>
                <span className="font-semibold">{formatMoney(subtotal, settings.currency)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#018849] font-semibold">
                  <span>
                    {usingBundleDiscount && matchedLookbook
                      ? `Lookbook bundle (${matchedLookbook.bundleDiscountPercent}% off)`
                      : `Promo (${activePromoLabel})`}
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
              <div className="flex justify-between">
                <span className="font-bold text-neutral-900">Delivery</span>
                <span>{shipping === 0 ? 'Free' : formatMoney(shipping, settings.currency)}</span>
              </div>
              <div className="pt-3 border-t border-neutral-200 flex justify-between text-base font-extrabold text-neutral-950">
                <span>Estimated Total</span>
                <span>{formatMoney(total, settings.currency)}</span>
              </div>
            </div>

            <form onSubmit={handlePromo} className="space-y-2">
              <div
                key={promoShakeKey > 0 ? `promo-${promoShakeKey}` : 'promo-init'}
                className={`flex gap-2 ${promoShakeKey > 0 && promoError ? 'anim-shake' : ''}`}
              >
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder={`Promo code (${settings.promoCode})`}
                  className="flex-1 h-10 px-3 border border-neutral-300 text-xs uppercase font-medium focus:outline-none focus:border-neutral-950"
                />
                <button
                  type="submit"
                  disabled={applyingPromo}
                  className="px-4 h-10 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em] hover:bg-neutral-800 transition-colors disabled:opacity-60"
                >
                  {applyingPromo ? '...' : 'Apply'}
                </button>
              </div>
              {promoError && <p className="text-xs text-[#d01345] font-medium">{promoError}</p>}
              {promoApplied && (
                <p className="text-xs text-[#018849] font-semibold">
                  Code {activePromoLabel} applied —{' '}
                  {appliedPromo
                    ? appliedPromo.type === 'percent'
                      ? `${appliedPromo.value}% off`
                      : `${formatMoney(appliedPromo.value, settings.currency)} off`
                    : `${settings.promoDiscountPercent}% off`}
                  !
                </p>
              )}
            </form>

            <button
              type="button"
              onClick={() => onNavigate('checkout')}
              className="w-full h-12 bg-[#018849] hover:bg-[#006d3a] text-white text-sm font-extrabold uppercase tracking-[0.06em] transition-colors"
            >
              Checkout
            </button>

            <p className="text-[11px] text-neutral-500 leading-relaxed">
              We accept Visa, Mastercard, Apple Pay &amp; PayPal. Free 28-day returns on unworn items.
            </p>
          </aside>
        </div>

        {/* Smart Fit Pairing: Complementary products matched to items in bag */}
        {fitMatches.length > 0 && (
          <section className="mt-10 bg-white border border-neutral-200 p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
              <div>
                <h2 className="text-base font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                  Fits With Your Bag
                </h2>
                <p className="text-xs text-neutral-600 mt-0.5">
                  Complementary pieces styled and sized to pair with what you&apos;ve added
                </p>
              </div>
              <span className="text-[11px] font-semibold text-neutral-500">
                Cross-category pairing
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {fitMatches.map((match) => {
                const chosenSize = fitSizes[match.product.id] ?? match.suggestedSize;
                const isSale = typeof match.product.originalPrice === 'number';
                const saved = savedIds.includes(match.product.id);
                return (
                  <article key={match.product.id} className="flex flex-col justify-between border border-neutral-200 bg-white p-3">
                    <div>
                      <div className="relative aspect-[3/4] bg-[#f2f2f2] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(match.product)}
                          className="w-full h-full block"
                        >
                          <SmartImage
                            crop={match.product.image}
                            alt={match.product.alt}
                            className="w-full h-full"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleSave(match.product.id)}
                          aria-label={saved ? 'Remove from saved items' : 'Save item'}
                          className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white/95 flex items-center justify-center shadow-sm hover:bg-white transition-colors"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              saved ? 'fill-neutral-950 text-neutral-950' : 'text-neutral-800'
                            }`}
                          />
                        </button>
                      </div>
                      <p className="mt-2.5 text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#018849] truncate">
                        {match.reason}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectProduct(match.product)}
                        className="mt-1 text-left text-xs font-medium text-neutral-900 hover:underline line-clamp-2 min-h-[32px]"
                      >
                        {match.product.title}
                      </button>
                      <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                        <span
                          className={`text-xs font-extrabold ${
                            isSale ? 'text-[#d01345]' : 'text-neutral-950'
                          }`}
                        >
                          {formatMoney(match.product.price, settings.currency)}
                        </span>
                        {isSale && (
                          <span className="text-[11px] text-neutral-500 line-through">
                            {formatMoney(match.product.originalPrice!, settings.currency)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-neutral-100 space-y-2">
                      <select
                        aria-label={`Select size for ${match.product.title}`}
                        value={chosenSize}
                        onChange={(e) =>
                          setFitSizes((prev) => ({
                            ...prev,
                            [match.product.id]: e.target.value,
                          }))
                        }
                        className="w-full h-8 px-2 border border-neutral-300 bg-white text-[11px] font-medium focus:outline-none focus:border-neutral-950"
                      >
                        {match.product.sizes.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onQuickAdd(match.product, chosenSize)}
                        className="w-full h-8 bg-neutral-950 hover:bg-neutral-800 text-white text-[10px] font-extrabold uppercase tracking-[0.06em] transition-colors"
                      >
                        Add to bag
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Recently Viewed */}
        {recentProducts.length > 0 && (
          <section className="mt-14 bg-white border border-neutral-200 p-6 sm:p-8">
            <h2 className="text-base font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-6">
              Recently viewed
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {recentProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  isSaved={savedIds.includes(p.id)}
                  onToggleSave={onToggleSave}
                  onSelect={onSelectProduct}
                  onQuickAdd={onQuickAdd}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
