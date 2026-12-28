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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const activeColour =
    product.colourways.find((c) => c.id === selectedColourId) ?? product.colourways[0];
  const displayImage = activeColour?.image ?? product.image;
  const availableStock = activeColour
    ? getVariantStock(product, activeColour.id, selectedSize)
    : product.stock;
  const hasFutureDrop =
    Boolean(product.dropDateIso) && Number.isFinite(Date.parse(product.dropDateIso!)) && Date.parse(product.dropDateIso!) > Date.now();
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

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/60 flex items-center justify-center p-4 anim-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view: ${product.title}`}
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-3xl max-h-[90vh] overflow-y-auto grid grid-cols-1 md:grid-cols-2 shadow-2xl border border-neutral-200 relative anim-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute top-3 right-3 z-10 w-8 h-8 flex items-center justify-center bg-white/95 border border-neutral-200 text-neutral-900 hover:bg-neutral-950 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Image */}
        <div className="bg-neutral-100 relative aspect-[4/5] md:aspect-auto md:min-h-[420px] overflow-hidden">
          <img
            src={displayImage.src}
            alt={product.alt || product.title}
            className="w-full h-full object-cover"
          />
          {product.isPreOrder && (
            <span className="absolute top-3 left-3 bg-neutral-950 text-white px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em]">
              Pre-Order
            </span>
          )}
        </div>

        {/* Details */}
        <div className="p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-neutral-500">
                {product.brand}
              </p>
              <h2 className="text-xl font-extrabold tracking-tight text-neutral-950 mt-1">
                {product.title}
              </h2>
              <div className="flex items-baseline gap-2.5 mt-2">
                <span className="text-lg font-extrabold text-neutral-950">
                  {formatMoney(product.price, currency)}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <span className="text-sm text-neutral-400 line-through">
                    {formatMoney(product.originalPrice, currency)}
                  </span>
                )}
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
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neutral-500 mb-2">
                  Colour: <span className="text-neutral-950">{activeColour?.name}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.colourways.map((cw) => {
                    const active = cw.id === activeColour?.id;
                    return (
                      <button
                        key={cw.id}
                        type="button"
                        onClick={() => setSelectedColourId(cw.id)}
                        className={`px-3 py-1.5 text-[11px] font-bold border transition-colors cursor-pointer ${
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
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neutral-500">
                  Size
                </p>
                <span className="text-[11px] font-semibold text-neutral-500">
                  {product.isPreOrder
                    ? 'Pre-order open'
                    : availableStock <= 0
                      ? 'Sold out'
                      : availableStock <= 3
                        ? `Only ${availableStock} left`
                        : 'In stock'}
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
                      className={`min-w-[44px] px-3 py-2 text-xs font-bold border transition-colors ${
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
              <p className="text-xs text-neutral-600 leading-relaxed line-clamp-3">
                {product.description}
              </p>
            )}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-neutral-100">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAdd}
                className="flex-1 flex items-center justify-center gap-2 bg-[#018849] hover:bg-[#01703c] disabled:bg-neutral-300 text-white py-3 text-xs font-extrabold uppercase tracking-[0.12em] transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {addedFeedback ? (
                  <>
                    <Check className="w-4 h-4" /> Added to bag
                  </>
                ) : isOutOfStock ? (
                  'Out of stock'
                ) : product.isPreOrder ? (
                  <>
                    <ShoppingBag className="w-4 h-4" /> Pre-order now
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" /> Add to bag
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onToggleSave(product.id)}
                aria-label={isSaved ? 'Remove from saved' : 'Save item'}
                className="w-12 flex items-center justify-center border border-neutral-300 hover:border-neutral-950 transition-colors cursor-pointer"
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
              className="w-full flex items-center justify-center gap-1.5 py-2 text-[11px] font-extrabold uppercase tracking-[0.1em] text-neutral-700 hover:text-neutral-950 cursor-pointer"
            >
              View full product details <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
