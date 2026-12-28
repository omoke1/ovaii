import { useEffect, useRef, useState } from 'react';
import { Check, Eye, Heart } from 'lucide-react';
import type { Product, StoreCurrency } from '../types';
import { formatMoney } from '../utils/layout';
import { DropCountdown } from './DropCountdown';
import { SmartImage } from './SmartImage';

interface ProductCardProps {
  product: Product;
  isSaved: boolean;
  currency?: StoreCurrency;
  showQuickView?: boolean;
  showLowStockBadges?: boolean;
  lowStockThreshold?: number;
  onQuickView?: (product: Product) => void;
  onToggleSave: (productId: string) => void;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
}

export function ProductCard({
  product,
  isSaved,
  currency = 'USD',
  showQuickView = false,
  showLowStockBadges = true,
  lowStockThreshold = 5,
  onQuickView,
  onToggleSave,
  onSelect,
  onQuickAdd,
}: ProductCardProps) {
  const isSale = typeof product.originalPrice === 'number';
  const discountPct = isSale
    ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
    : 0;
  const hasFutureDrop =
    Boolean(product.dropDateIso) &&
    Number.isFinite(Date.parse(product.dropDateIso!)) &&
    Date.parse(product.dropDateIso!) > Date.now();
  const isOutOfStock = product.stock <= 0;
  const isLowStock =
    showLowStockBadges && !isOutOfStock && product.stock <= Math.max(1, lowStockThreshold);

  const [heartPop, setHeartPop] = useState(false);
  const [addedSize, setAddedSize] = useState<string | null>(null);
  const prevSavedRef = useRef(isSaved);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!prevSavedRef.current && isSaved) {
      setHeartPop(true);
      const t = window.setTimeout(() => setHeartPop(false), 260);
      prevSavedRef.current = isSaved;
      return () => window.clearTimeout(t);
    }
    prevSavedRef.current = isSaved;
  }, [isSaved]);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    };
  }, []);

  return (
    <article className="group flex flex-col h-full">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#f2f2f2]">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="block w-full h-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-950"
          aria-label={`View ${product.title}`}
        >
          <SmartImage
            crop={product.image}
            alt={product.alt}
            className="w-full h-full"
            imgClassName="group-hover:scale-[1.02] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
        </button>

        {/* Quiet single status tag */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-1.5 z-10">
          {product.isPreOrder ? (
            <span className="bg-neutral-950 text-white text-[10px] font-extrabold tracking-[0.1em] uppercase px-2 py-1">
              Pre-Order
            </span>
          ) : product.tag ? (
            <span
              className={`text-[11px] font-bold tracking-[0.04em] uppercase px-2 py-1 ${
                product.tag === 'Sale'
                  ? 'bg-[#d01345] text-white'
                  : product.tag === 'Selling fast'
                    ? 'bg-[#2d2d2d] text-white rounded-full px-3'
                    : 'bg-white/95 text-neutral-950'
              }`}
            >
              {product.tag === 'Sale' ? `-${discountPct}%` : product.tag}
            </span>
          ) : null}
          {hasFutureDrop && product.dropDateIso && (
            <DropCountdown
              productId={product.id}
              dropDateIso={product.dropDateIso}
              isPreOrder={product.isPreOrder}
              compact
            />
          )}
        </div>

        {/* Quick View button */}
        {showQuickView && onQuickView && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickView(product);
            }}
            aria-label={`Quick view ${product.title}`}
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 hover:bg-neutral-950 hover:text-white text-neutral-950 shadow-sm flex items-center justify-center lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 transition-all duration-150 z-10 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
          </button>
        )}

        {/* Low-stock / sold-out urgency badge */}
        {showLowStockBadges && isOutOfStock && (
          <span className="pointer-events-none absolute bottom-3 left-3 bg-neutral-950/90 text-white text-[10px] font-extrabold uppercase tracking-[0.06em] px-2.5 py-1 z-10 lg:group-hover:opacity-0 transition-opacity">
            Sold out
          </span>
        )}
        {isLowStock && (
          <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 bg-white/95 border border-neutral-950 text-neutral-950 text-[10px] font-extrabold uppercase tracking-[0.06em] px-2 py-1 z-10 lg:group-hover:opacity-0 transition-opacity tabular-nums">
            <span className="w-1.5 h-1.5 bg-neutral-950 shrink-0" aria-hidden="true" />
            Only {product.stock} left
          </span>
        )}

        {/* Save / Wishlist toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(product.id);
          }}
          aria-label={isSaved ? `Remove ${product.title} from saved items` : `Save ${product.title}`}
          aria-pressed={isSaved}
          className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-white/95 hover:bg-white text-neutral-950 shadow-sm flex items-center justify-center transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-neutral-950 z-10"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isSaved ? 'fill-neutral-950 text-neutral-950' : 'text-neutral-900'
            } ${heartPop ? 'anim-heart-pop' : ''}`}
          />
        </button>

        {/* Quick Add size bar on desktop hover */}
        <div className="hidden lg:flex flex-col gap-1.5 absolute inset-x-0 bottom-0 p-3 pr-16 bg-gradient-to-t from-white/95 via-white/90 to-white/75 translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]">
          <span className="text-[11px] font-semibold text-neutral-700">
            {product.isPreOrder ? 'Quick pre-order' : 'Quick add'}
          </span>
          <div className="flex flex-wrap gap-1">
            {product.sizes.slice(0, 5).map((size) => {
              const short = size.split(' - ')[0];
              const isJustAdded = addedSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickAdd(product, size);
                    setAddedSize(size);
                    if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
                    addedTimerRef.current = window.setTimeout(() => setAddedSize(null), 900);
                  }}
                  className={`min-w-[34px] h-8 px-2 text-[11px] font-bold border transition-colors whitespace-nowrap inline-flex items-center justify-center ${
                    isJustAdded
                      ? 'bg-[#018849] border-[#018849] text-white'
                      : 'bg-white border-neutral-300 text-neutral-950 hover:bg-neutral-950 hover:text-white hover:border-neutral-950'
                  }`}
                >
                  {isJustAdded ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : short}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Metadata */}
      <div className="pt-3 flex flex-col flex-1 justify-between gap-2">
        <div>
          <p className="text-xs text-neutral-500 font-medium truncate">
            {product.brand}
            <span className="mx-1.5" aria-hidden="true">·</span>
            {product.fit}
          </p>
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="mt-1 text-left text-[14px] font-medium text-neutral-950 hover:underline underline-offset-4 leading-snug line-clamp-2 focus-visible:outline-2 focus-visible:outline-neutral-950 rounded-sm"
          >
            {product.title}
          </button>
        </div>

        <div className="flex items-baseline gap-2 tabular-nums">
          <span
            className={`text-[15px] font-extrabold ${
              isSale ? 'text-[#d01345]' : 'text-neutral-950'
            }`}
          >
            {formatMoney(product.price, currency)}
          </span>
          {isSale && (
            <span className="text-xs text-neutral-500 line-through">
              {formatMoney(product.originalPrice!, currency)}
            </span>
          )}
          <span className="ml-auto text-[11px] text-neutral-500 truncate capitalize">
            {product.colourways.length > 1
              ? `${product.colourways.length} colours`
              : product.color.toLowerCase()}
          </span>
        </div>
      </div>
    </article>
  );
}
