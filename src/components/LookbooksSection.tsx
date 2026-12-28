import React, { useState } from 'react';
import { ShoppingBag, Check, ArrowUpRight } from 'lucide-react';
import type { LookbookItem, Product, StoreCurrency } from '../types';
import { formatMoney } from '../utils/layout';

interface LookbooksSectionProps {
  lookbooks: LookbookItem[];
  products: Product[];
  currency: StoreCurrency;
  onAddLookToBag: (lookbook: LookbookItem, items: Product[]) => void;
  onOpenProduct: (productId: string) => void;
}

export const LookbooksSection: React.FC<LookbooksSectionProps> = ({
  lookbooks,
  products,
  currency,
  onAddLookToBag,
  onOpenProduct,
}) => {
  const [addedId, setAddedId] = useState<string | null>(null);
  const activeLookbooks = lookbooks.filter((lb) => lb.status === 'Active');
  if (activeLookbooks.length === 0) return null;

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-neutral-100">
      <div className="flex items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-neutral-500">
            Shop The Look
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 mt-1">
            Curated Outfit Bundles
          </h2>
        </div>
        <p className="hidden sm:block text-xs text-neutral-500 max-w-xs text-right">
          Add the full look in one click and bundle savings apply automatically at checkout.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {activeLookbooks.map((lb) => {
          const items = lb.productIds
            .map((pid) => products.find((p) => p.id === pid && (p.status ?? 'Published') === 'Published'))
            .filter((p): p is Product => Boolean(p));
          if (items.length === 0) return null;

          const regularTotal = items.reduce((sum, p) => sum + p.price, 0);
          const discountPct = Math.min(50, Math.max(0, Number(lb.bundleDiscountPercent) || 0));
          const bundleTotal = regularTotal * (1 - discountPct / 100);
          const isAdded = addedId === lb.id;

          return (
            <article
              key={lb.id}
              className="grid grid-cols-1 sm:grid-cols-12 border border-neutral-200 bg-white overflow-hidden"
            >
              <div className="sm:col-span-5 relative aspect-[4/5] sm:aspect-auto sm:min-h-[360px] bg-neutral-100">
                <img
                  src={lb.coverImage}
                  alt={lb.title}
                  className="w-full h-full object-cover"
                />
                {discountPct > 0 && (
                  <span className="absolute top-3 left-3 bg-neutral-950 text-white px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em]">
                    Save {discountPct}%
                  </span>
                )}
              </div>

              <div className="sm:col-span-7 p-5 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="text-lg font-extrabold tracking-tight text-neutral-950">
                    {lb.title}
                  </h3>
                  {lb.subtitle && (
                    <p className="text-xs font-semibold text-neutral-500 mt-0.5">{lb.subtitle}</p>
                  )}
                  {lb.description && (
                    <p className="text-xs text-neutral-600 leading-relaxed mt-2">
                      {lb.description}
                    </p>
                  )}

                  <ul className="mt-4 divide-y divide-neutral-100 border-t border-b border-neutral-100">
                    {items.map((item) => (
                      <li key={item.id} className="py-2 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenProduct(item.id)}
                          className="w-10 h-12 bg-neutral-100 shrink-0 overflow-hidden cursor-pointer"
                        >
                          <img
                            src={item.image.src}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProduct(item.id)}
                          className="flex-1 min-w-0 text-left group cursor-pointer"
                        >
                          <p className="text-xs font-bold text-neutral-950 truncate group-hover:underline flex items-center gap-1">
                            {item.title}
                            <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 shrink-0" />
                          </p>
                          <p className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wide">
                            {item.brand}
                          </p>
                        </button>
                        <span className="text-xs font-bold text-neutral-950 shrink-0">
                          {formatMoney(item.price, currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-neutral-500">
                      Full Look ({items.length} pieces)
                    </span>
                    <div className="flex items-baseline gap-2">
                      {discountPct > 0 && (
                        <span className="text-xs text-neutral-400 line-through">
                          {formatMoney(regularTotal, currency)}
                        </span>
                      )}
                      <span className="text-base font-extrabold text-neutral-950">
                        {formatMoney(bundleTotal, currency)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAddLookToBag(lb, items);
                      setAddedId(lb.id);
                      window.setTimeout(() => setAddedId(null), 1800);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-neutral-950 hover:bg-neutral-800 text-white py-3 text-[11px] font-extrabold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-4 h-4" /> Full look added to bag
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4" /> Add full look to bag
                        {discountPct > 0 ? ` — Save ${discountPct}%` : ''}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
