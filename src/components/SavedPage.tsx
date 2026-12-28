import { useMemo, useState } from 'react';
import { Check, ChevronDown, Heart, RefreshCw, Share2, ShoppingBag, Smartphone, Trash2, X } from 'lucide-react';
import { containerWidthClass, formatMoney } from '../utils/layout';
import { getComplementaryMatches } from '../utils/pairing';
import type { Colourway, Product, RoutePath, StoreSettings } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { SmartImage } from './SmartImage';

interface SavedPageProps {
  products: Product[];
  settings: StoreSettings;
  savedIds: string[];
  isSignedIn?: boolean;
  customerEmail?: string;
  onRemove: (productId: string) => void;
  onSaveMany?: (productIds: string[]) => void;
  onMoveToBag: (product: Product, size: string, colour: Colourway) => void;
  onMoveAllToBag?: (items: Array<{ product: Product; size: string; colour: Colourway }>) => void;
  onSelectProduct: (product: Product) => void;
  onNotifyRestock?: (productTitle: string, productId?: string, size?: string, email?: string) => void;
  onNavigate: (route: RoutePath) => void;
}

type SavedSort = 'recent' | 'price-asc' | 'price-desc';

export function SavedPage({
  products,
  settings,
  savedIds,
  isSignedIn = false,
  customerEmail,
  onRemove,
  onSaveMany,
  onMoveToBag,
  onMoveAllToBag,
  onSelectProduct,
  onNotifyRestock,
  onNavigate,
}: SavedPageProps) {
  const [sizeSelections, setSizeSelections] = useState<Record<string, string>>({});
  const [fitSizeSelections, setFitSizeSelections] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState<SavedSort>('recent');
  const [notifiedIds, setNotifiedIds] = useState<string[]>([]);
  const [alertEmailOpenId, setAlertEmailOpenId] = useState<string | null>(null);
  const [alertEmailDraft, setAlertEmailDraft] = useState('');
  const [shareCopied, setShareCopied] = useState(false);
  const [sharedIds, setSharedIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = new URLSearchParams(window.location.search).get('items') || '';
      return Array.from(
        new Set(
          raw
            .split(',')
            .map((s) => s.trim())
            .filter((s) => /^[a-zA-Z0-9_-]{1,64}$/.test(s))
        )
      ).slice(0, 40);
    } catch {
      return [];
    }
  });

  const sharedProducts = useMemo(() => {
    const safeProducts = Array.isArray(products) ? products : [];
    return sharedIds
      .map((id) => safeProducts.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
  }, [sharedIds, products]);

  const dismissSharedList = () => {
    setSharedIds([]);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('items');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {}
  };

  const handleCopyShareLink = () => {
    if (savedProducts.length === 0) return;
    const shareUrl = `${window.location.origin}/saved?items=${encodeURIComponent(savedProducts.map((p) => p.id).join(','))}`;
    try {
      void navigator.clipboard.writeText(shareUrl);
    } catch {}
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 2200);
  };

  const savedProducts = useMemo(() => {
    const safeProducts = Array.isArray(products) ? products : [];
    const safeSavedIds = Array.isArray(savedIds) ? savedIds : [];
    const list = safeSavedIds
      .map((id) => safeProducts.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [savedIds, products, sortBy]);

  const inStockSavedEntries = useMemo(
    () =>
      savedProducts
        .filter((p) => p.stock > 0)
        .map((p) => ({
          product: p,
          size: sizeSelections[p.id] ?? p.sizes[0] ?? 'One Size',
          colour: p.colourways[0],
        }))
        .filter((entry) => Boolean(entry.colour)),
    [savedProducts, sizeSelections]
  );

  const handleAddAllToBag = () => {
    if (inStockSavedEntries.length === 0) return;
    if (onMoveAllToBag) {
      onMoveAllToBag(inStockSavedEntries);
    } else {
      inStockSavedEntries.forEach((entry) => {
        onMoveToBag(entry.product, entry.size, entry.colour);
      });
    }
  };

  const savedFitMatches = useMemo(() => {
    if (!(settings.enableFitPairing ?? true) || savedProducts.length === 0) return [];
    const selectedAnchorSizes = savedProducts
      .map((p) => sizeSelections[p.id] ?? p.sizes[0])
      .filter(Boolean);
    return getComplementaryMatches({
      anchorProducts: savedProducts,
      allProducts: products,
      excludeIds: savedIds,
      anchorSizes: selectedAnchorSizes,
      limit: settings.fitPairingCount ?? 4,
    });
  }, [
    settings.enableFitPairing,
    settings.fitPairingCount,
    savedProducts,
    products,
    savedIds,
    sizeSelections,
  ]);

  const widthClass = containerWidthClass(settings.pageWidths?.saved ?? 'contained', 'max-w-[1060px]');

  return (
    <div className="bg-white min-h-[70vh] flex flex-col">
      {/* Light Grey Full-Width Header Band matching reference */}
      <div className="bg-[#f4f4f4] border-b border-neutral-200 py-5 text-center">
        <h1 className="text-[19px] sm:text-[21px] font-extrabold tracking-[0.01em] text-neutral-950">
          Saved Items
        </h1>
      </div>

      <div className={`${widthClass} flex-1 py-6 sm:py-8`}>
        {settings.enableShareWishlist !== false && sharedProducts.length > 0 && (
          <section className="mb-8 border border-neutral-950 bg-neutral-50 p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#018849]">
                  Shared Wishlist
                </p>
                <h2 className="text-base font-extrabold text-neutral-950">
                  {sharedProducts.length} {sharedProducts.length === 1 ? 'style' : 'styles'} shared with you
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {onSaveMany && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveMany(sharedProducts.map((p) => p.id));
                      dismissSharedList();
                    }}
                    className="h-9 px-4 bg-[#018849] hover:bg-[#006d3a] text-white text-[11px] font-extrabold uppercase tracking-[0.06em]"
                  >
                    Save all to my list
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissSharedList}
                  aria-label="Dismiss shared wishlist"
                  className="h-9 w-9 border border-neutral-300 bg-white flex items-center justify-center text-neutral-700 hover:text-neutral-950"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {sharedProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProduct(p)}
                  className="text-left bg-white border border-neutral-200 hover:border-neutral-950 transition-colors"
                >
                  <div className="aspect-[3/4] bg-[#f2f2f2] overflow-hidden">
                    <SmartImage crop={p.image} alt={p.alt} className="w-full h-full" />
                  </div>
                  <div className="p-2.5">
                    <p className="text-[11px] font-semibold text-neutral-900 line-clamp-1">{p.title}</p>
                    <p className="text-xs font-extrabold text-neutral-950 tabular-nums mt-0.5">
                      {formatMoney(p.price, settings.currency)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {savedProducts.length === 0 ? (
          <div className="py-16 text-center max-w-md mx-auto">
            <Heart className="w-11 h-11 mx-auto text-neutral-300 mb-3 stroke-[1.25]" />
            <h2 className="text-lg font-bold text-neutral-950">You have no Saved Items</h2>
            <p className="mt-2 text-sm text-neutral-600">
              Tap the heart icon while browsing to save pieces you want to come back to.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('women')}
                className="px-6 py-2.5 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
              >
                Shop Women
              </button>
              <button
                type="button"
                onClick={() => onNavigate('men')}
                className="px-6 py-2.5 border border-neutral-950 text-neutral-950 text-xs font-extrabold uppercase tracking-[0.06em]"
              >
                Shop Men
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Sort + Share + Count Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="relative inline-flex items-center">
                <label htmlFor="saved-sort" className="sr-only">
                  Sort saved items
                </label>
                <select
                  id="saved-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SavedSort)}
                  className="appearance-none bg-transparent pr-6 py-1 text-xs font-bold text-neutral-900 focus:outline-none cursor-pointer"
                >
                  <option value="recent">Recently added</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-700 pointer-events-none -ml-4" />
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                {inStockSavedEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAddAllToBag}
                    className="inline-flex items-center gap-1.5 h-8 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-extrabold uppercase tracking-[0.06em] transition-colors cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Add all to bag ({inStockSavedEntries.length})</span>
                  </button>
                )}
                {settings.enableShareWishlist !== false && (
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="inline-flex items-center gap-1.5 h-8 px-3 border border-neutral-300 hover:border-neutral-950 bg-white text-[11px] font-bold text-neutral-900 transition-colors cursor-pointer"
                  >
                    {shareCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#018849]" />
                        <span>Link copied</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share wishlist</span>
                      </>
                    )}
                  </button>
                )}
                <p className="text-xs text-neutral-500 tabular-nums">
                  {savedProducts.length} {savedProducts.length === 1 ? 'item' : 'items'}
                </p>
              </div>
            </div>

            {/* Clean Borderless Editorial Grid + App Download Card */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 items-start">
              {savedProducts.map((product) => {
                const selectedSize = sizeSelections[product.id] ?? product.sizes[0];
                const isSale = typeof product.originalPrice === 'number';
                const outOfStock = product.stock <= 0;
                const sellingFast = !outOfStock && product.tag === 'Selling fast';
                const primaryColour = product.colourways[0]?.name ?? product.color.toUpperCase();
                const isNotified = notifiedIds.includes(product.id);

                return (
                  <article key={product.id} className="flex flex-col">
                    {/* Product Image */}
                    <div className="relative aspect-[3/4] bg-[#f2f2f2] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="w-full h-full block"
                      >
                        <SmartImage crop={product.image} alt={product.alt} className="w-full h-full" />
                      </button>

                      {/* Round White Delete Button */}
                      <button
                        type="button"
                        onClick={() => onRemove(product.id)}
                        aria-label={`Remove ${product.title}`}
                        className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 hover:bg-white flex items-center justify-center shadow-sm transition-colors"
                      >
                        <Trash2 className="w-4 h-4 text-neutral-800 stroke-[1.7]" />
                      </button>

                      {/* Selling Fast Pill */}
                      {sellingFast && (
                        <span className="absolute bottom-3 right-2.5 px-2.5 py-1 rounded-full bg-[#2d2d2d]/90 text-white text-[10px] font-extrabold uppercase tracking-[0.06em]">
                          Selling fast
                        </span>
                      )}

                      {/* Blush Pink Out Of Stock Strip */}
                      {outOfStock && (
                        <div className="absolute inset-x-0 bottom-0 bg-[#fdecef] py-1.5 text-center">
                          <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#4a3a3d]">
                            Size out of stock
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Title & Price */}
                    <div className="pt-3 space-y-1.5 min-h-[78px]">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left text-[11px] leading-[1.4] text-neutral-800 hover:underline line-clamp-2"
                      >
                        {product.title}
                      </button>
                      <div className="tabular-nums">
                        <p
                          className={`text-xs font-extrabold ${
                            isSale ? 'text-[#d01345]' : 'text-neutral-950'
                          }`}
                        >
                          {formatMoney(product.price, settings.currency)}
                        </p>
                        {isSale && (
                          <p className="text-[11px] text-neutral-500 line-through">
                            {formatMoney(product.originalPrice!, settings.currency)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Colour Row */}
                    <div className="mt-2 pt-2.5 pb-2 border-t border-neutral-200">
                      <p className="text-[11px] uppercase tracking-[0.03em] text-neutral-500">
                        {primaryColour}
                      </p>
                    </div>

                    {/* Size Select Row */}
                    <div className="relative border-t border-neutral-200 py-1.5 mb-2.5">
                      <select
                        value={selectedSize}
                        onChange={(e) =>
                          setSizeSelections((prev) => ({
                            ...prev,
                            [product.id]: e.target.value,
                          }))
                        }
                        className="w-full appearance-none bg-transparent pr-5 py-1 text-[11px] text-neutral-900 focus:outline-none cursor-pointer"
                      >
                        {product.sizes.map((size) => (
                          <option key={size} value={size}>
                            {outOfStock ? `${size} - Out of stock` : size}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-neutral-600 pointer-events-none absolute right-0 top-1/2 -translate-y-1/2" />
                    </div>

                    {/* Action Buttons matching reference */}
                    {outOfStock ? (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => onNavigate(product.department)}
                          className="w-full h-8 bg-white border border-neutral-300 hover:border-neutral-950 text-neutral-950 text-[10px] font-extrabold uppercase tracking-[0.08em] transition-colors"
                        >
                          See similar
                        </button>
                        {alertEmailOpenId === product.id && !isNotified ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const clean = alertEmailDraft.trim().toLowerCase();
                              if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return;
                              setNotifiedIds((prev) => [...prev, product.id]);
                              setAlertEmailOpenId(null);
                              setAlertEmailDraft('');
                              onNotifyRestock?.(product.title, product.id, selectedSize, clean);
                            }}
                            className="space-y-1.5"
                          >
                            <input
                              type="email"
                              required
                              value={alertEmailDraft}
                              onChange={(e) => setAlertEmailDraft(e.target.value)}
                              placeholder="you@example.com"
                              className="w-full h-8 px-2 border border-neutral-300 text-[11px] bg-white"
                            />
                            <button
                              type="submit"
                              className="w-full h-8 bg-neutral-950 text-white text-[10px] font-extrabold uppercase tracking-[0.08em]"
                            >
                              Set alert
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            disabled={isNotified}
                            onClick={() => {
                              if (customerEmail) {
                                setNotifiedIds((prev) => [...prev, product.id]);
                                onNotifyRestock?.(product.title, product.id, selectedSize, customerEmail);
                              } else {
                                setAlertEmailOpenId(product.id);
                              }
                            }}
                            className="w-full h-8 bg-[#eeeeee] hover:bg-[#e2e2e2] disabled:opacity-60 text-neutral-950 text-[10px] font-extrabold uppercase tracking-[0.08em] transition-colors"
                          >
                            {isNotified ? 'Alert set' : 'Notify me'}
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMoveToBag(product, selectedSize, product.colourways[0])}
                        className="w-full h-8 bg-white border border-[#018849] hover:bg-[#018849] text-[#018849] hover:text-white text-[10px] font-extrabold uppercase tracking-[0.08em] transition-colors"
                      >
                        Move to bag
                      </button>
                    )}
                  </article>
                );
              })}

              {/* Real PWA Install App Tile */}
              {settings.enablePwaBanner !== false && (
                <div className="border border-neutral-950 bg-neutral-50 px-5 py-7 text-center flex flex-col items-center justify-between gap-5 min-h-[340px]">
                  <div className="space-y-2">
                    <div className="w-12 h-12 mx-auto bg-neutral-950 text-white flex items-center justify-center">
                      <Smartphone className="w-6 h-6" />
                    </div>
                    <p className="text-[17px] font-extrabold text-neutral-950 tracking-[-0.01em] pt-1">
                      {settings.pwaPromptHeadline || 'Install the OVAII App'}
                    </p>
                  </div>
                  <p className="text-xs text-neutral-600 leading-relaxed max-w-[200px]">
                    {settings.pwaPromptSubtext ||
                      'Faster checkout, saved edits offline, and instant drop alerts right on your home screen.'}
                  </p>
                  <PWAInstallButton label="Install app" className="w-full" />
                </div>
              )}
            </div>

            {savedFitMatches.length > 0 && (
              <section className="mt-12 pt-8 border-t border-neutral-200">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                      Pairs Well With Your Saved Items
                    </h2>
                    <p className="text-xs text-neutral-600 mt-0.5">
                      Pieces that complete and fit the styles you saved
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-500">
                    Matched by category &amp; size
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 items-start">
                  {savedFitMatches.map((match) => {
                    const chosenSize = fitSizeSelections[match.product.id] ?? match.suggestedSize;
                    const isSale = typeof match.product.originalPrice === 'number';
                    return (
                      <article key={match.product.id} className="flex flex-col">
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
                        </div>

                        <div className="pt-3 space-y-1 min-h-[82px]">
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#018849] truncate">
                            {match.reason}
                          </p>
                          <button
                            type="button"
                            onClick={() => onSelectProduct(match.product)}
                            className="text-left text-[11px] leading-[1.4] text-neutral-800 hover:underline line-clamp-2"
                          >
                            {match.product.title}
                          </button>
                          <div className="tabular-nums flex items-baseline gap-1.5">
                            <p
                              className={`text-xs font-extrabold ${
                                isSale ? 'text-[#d01345]' : 'text-neutral-950'
                              }`}
                            >
                              {formatMoney(match.product.price, settings.currency)}
                            </p>
                            {isSale && (
                              <p className="text-[11px] text-neutral-500 line-through">
                                {formatMoney(match.product.originalPrice!, settings.currency)}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="relative border-t border-neutral-200 py-1.5 mb-2.5 mt-2">
                          <select
                            aria-label={`Select size for ${match.product.title}`}
                            value={chosenSize}
                            onChange={(e) =>
                              setFitSizeSelections((prev) => ({
                                ...prev,
                                [match.product.id]: e.target.value,
                              }))
                            }
                            className="w-full appearance-none bg-transparent pr-5 py-1 text-[11px] text-neutral-900 focus:outline-none cursor-pointer"
                          >
                            {match.product.sizes.map((size) => (
                              <option key={size} value={size}>
                                {size}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-neutral-600 pointer-events-none absolute right-0 top-1/2 -translate-y-1/2" />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            onMoveToBag(match.product, chosenSize, match.product.colourways[0])
                          }
                          className="w-full h-8 bg-neutral-950 hover:bg-neutral-800 text-white text-[10px] font-extrabold uppercase tracking-[0.08em] transition-colors"
                        >
                          Add to bag
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Bottom Sync Prompt Band matching reference */}
      <div className="border-t border-neutral-100 bg-white py-6 px-4 text-center">
        <button
          type="button"
          onClick={() => onNavigate('account')}
          className="inline-flex flex-col items-center gap-1.5 text-neutral-700 hover:text-neutral-950 transition-colors"
        >
          <span className="relative inline-flex items-center justify-center">
            <Heart className="w-5 h-5 stroke-[1.5]" />
            <RefreshCw className="w-2.5 h-2.5 absolute -bottom-0.5 -right-1 bg-white rounded-full" />
          </span>
          <span className="text-[11px] leading-snug max-w-[200px]">
            {isSignedIn
              ? 'Your Saved Items are synced across your OVAII account.'
              : 'Sign in to sync your Saved Items across all your devices.'}
          </span>
        </button>
      </div>
    </div>
  );
}
