import React, { useEffect, useState } from 'react';
import { X, ShoppingBag, Heart, ArrowRight, Check } from 'lucide-react';
import type { Product, StoreCurrency } from '../types';
import { formatMoney } from '../utils/layout';
import { getVariantStock } from '../utils/inventory';
import { DropCountdown } from './DropCountdown';

interface QuickViewModalProps {
  product: Product | null;
  currency: StoreCurrency;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (productId: string) => void;
  onAddToBag: (payload: {
    productId: string;
    colourId: string;
    colourName: string;
    size: string;
  }) => void;
  onOpenFullProduct: (productId: string) => void;
  defaultEmail?: string;
}

export const QuickViewModal: React.FC<QuickViewModalProps> = ({
  product,
  currency,
  isSaved,
  onClose,
  onToggleSave,
  onAddToBag,
  onOpenFullProduct,
  defaultEmail,
}) => {
  const [selectedColourId, setSelectedColourId] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [addedFeedback, setAddedFeedback] = useState(false);

  useEffect(() => {
    if (!product) return;
    setSelectedColourId(product.colourways[0]?.id ?? '');
    setSelectedSize(product.sizes[0] ?? 'One Size');
    setAddedFeedback(false);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [product, onClose]);

  if (!product) return null;

  const activeColour =
    product.colourways.find((c) => c.id === selectedColourId) ?? product.colourways[0];
  const displayImage = activeColour?.image ?? product.image;
  const availableStock = activeColour
    ? getVariantStock(product, activeColour.id, selectedSize)
    : product.stock;
  const hasFutureDrop =
    Boolean(product.dropDateIso) &&
    Number.isFinite(Date.parse(product.dropDateIso!)) &&
    Date.parse(product.dropDateIso!) > Date.now();
  const isOutOfStock = availableStock <= 0 && !product.isPreOrder;

  const handleAdd = () => {
    if (isOutOfStock) return;
    onAddToBag({
      productId: product.id,
      colourId: activeColour?.id ?? 'default',
      colourName: activeColour?.name ?? product.color,
      size: selectedSize,
    });
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1600);
  };

  const stockLabel = product.isPreOrder
    ? 'Pre-order open'
    : availableStock <= 0
      ? 'Sold out'
      : availableStock <= 3
        ? `Only ${availableStock} left`
        : 'In stock';

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/60 flex items-center justify-center p-3 sm:p-4 anim-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view: ${product.title}`}
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-[360px] sm:max-w-[400px] md:max-w-[600px] max-h-[85dvh] overflow-y-auto overscroll-contain grid grid-cols-1 md:grid-cols-[240px_1fr] shadow-2xl border border-neutral-200 relative anim-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute top-2.5 right-2.5 z-10 w-7 h-7 flex items-center justify-center bg-white/95 border border-neutral-200 text-neutral-900 hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Desktop Image */}
        <div className="hidden md:block bg-neutral-100 relative overflow-hidden min-h-[340px]">
          <img
            src={displayImage.src}
            alt={product.alt || product.title}
            className="w-full h-full object-cover"
          />
          {product.isPreOrder && (
            <span className="absolute top-2.5 left-2.5 bg-neutral-950 text-white px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em]">
              Pre-Order
            </span>
          )}
        </div>

        {/* Details */}
        <div className="p-4 sm:p-5 flex flex-col justify-between gap-3.5">
          <div className="space-y-3">
            {/* Compact header: thumbnail beside info on mobile, stacked on desktop */}
            <div className="flex items-start gap-3 md:block pr-7">
              <div className="w-20 h-[104px] shrink-0 bg-neutral-100 relative overflow-hidden md:hidden">
                <img
                  src={displayImage.src}
                  alt={product.alt || product.title}
                  className="w-full h-full object-cover"
                />
                {product.isPreOrder && (
                  <span className="absolute top-1 left-1 bg-neutral-950 text-white px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.08em]">
                    Pre
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-neutral-500 truncate">
                  {product.brand}
                </p>
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-neutral-950 leading-snug mt-0.5 line-clamp-2">
                  {product.title}
                </h2>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <span className="text-base font-extrabold text-neutral-950 tabular-nums">
                    {formatMoney(product.price, currency)}
                  </span>
                  {product.originalPrice && product.originalPrice > product.price && (
                    <span className="text-xs text-neutral-400 line-through tabular-nums">
                      {formatMoney(product.originalPrice, currency)}
                    </span>
                  )}
                </div>
                <p className="text-[10px] font-semibold text-neutral-500 mt-1 md:hidden">
                  {stockLabel}
                </p>
              </div>
            </div>

            {hasFutureDrop && product.dropDateIso && (
              <DropCountdown
                productId={product.id}
                dropDateIso={product.dropDateIso}
                dropLabel={product.dropLabel}
                isPreOrder={product.isPreOrder}
                showWaitlist={!product.isPreOrder}
                defaultEmail={defaultEmail}
              />
            )}

            {/* Colour picker */}
            {product.colourways.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-neutral-500 mb-1.5">
                  Colour: <span className="text-neutral-950">{activeColour?.name}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {product.colourways.map((cw) => {
                    const active = cw.id === activeColour?.id;
                    return (
                      <button
                        key={cw.id}
                        type="button"
                        onClick={() => setSelectedColourId(cw.id)}
                        className={`px-2.5 py-1 text-[10px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : 'border-neutral-300 text-neutral-800 hover:border-neutral-950'
                        }`}
                      >
                        {cw.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size picker */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-neutral-500">
                  Size
                </p>
                <span className="hidden md:inline text-[10px] font-semibold text-neutral-500">
                  {stockLabel}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {product.sizes.map((size) => {
                  const szStock = activeColour
                    ? getVariantStock(product, activeColour.id, size)
                    : product.stock;
                  const disabled = szStock <= 0 && !product.isPreOrder;
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedSize(size)}
                      className={`min-w-[38px] px-2.5 py-1.5 text-[11px] font-bold border transition-colors ${
                        disabled
                          ? 'border-neutral-200 text-neutral-300 line-through cursor-not-allowed'
                          : active
                            ? 'border-neutral-950 bg-neutral-950 text-white cursor-pointer'
                            : 'border-neutral-300 text-neutral-900 hover:border-neutral-950 cursor-pointer'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {product.description && (
              <p className="hidden md:block text-[11px] text-neutral-600 leading-relaxed line-clamp-2">
                {product.description}
              </p>
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-neutral-100">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAdd}
                className="flex-1 flex items-center justify-center gap-1.5 bg-[#018849] hover:bg-[#01703c] disabled:bg-neutral-300 text-white py-2.5 text-[11px] font-extrabold uppercase tracking-[0.1em] transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {addedFeedback ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Added
                  </>
                ) : isOutOfStock ? (
                  'Out of stock'
                ) : product.isPreOrder ? (
                  <>
                    <ShoppingBag className="w-3.5 h-3.5" /> Pre-order now
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-3.5 h-3.5" /> Add to bag
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onToggleSave(product.id)}
                aria-label={isSaved ? 'Remove from saved' : 'Save item'}
                className="w-10 flex items-center justify-center border border-neutral-300 hover:border-neutral-950 transition-colors cursor-pointer shrink-0"
              >
                <Heart
                  className={`w-4 h-4 ${isSaved ? 'fill-neutral-950 text-neutral-950' : 'text-neutral-950'}`}
                />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullProduct(product.id);
              }}
              className="w-full flex items-center justify-center gap-1 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-neutral-700 hover:text-neutral-950 cursor-pointer"
            >
              View full details <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
