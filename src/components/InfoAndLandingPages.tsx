import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Mail, MessageCircle, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import type {
  CollectionItem,
  FeaturedBrandItem,
  Product,
  RoutePath,
  StorePageRecord,
  StoreSettings,
} from '../types';
import { formatMoney } from '../utils/layout';
import { resolveStoreWhatsAppUrl } from '../utils/notifications';
import { ProductCard } from './ProductCard';
import { SmartImage } from './SmartImage';

interface BrandsPageProps {
  products: Product[];
  featuredBrands?: FeaturedBrandItem[];
  initialBrand?: string | null;
  savedIds: string[];
  onToggleSave: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
  onNavigate: (route: RoutePath) => void;
}

export function BrandsPage({
  products,
  featuredBrands = [],
  initialBrand = null,
  savedIds,
  onToggleSave,
  onSelectProduct,
  onQuickAdd,
}: BrandsPageProps) {
  const [activeBrand, setActiveBrand] = useState<string>(initialBrand || 'All');

  useEffect(() => {
    if (initialBrand) {
      setActiveBrand(initialBrand);
    }
  }, [initialBrand]);

  const brandList = useMemo(() => {
    const counts = new Map<string, number>();
    featuredBrands
      .filter((b) => b.active)
      .forEach((b) => {
        counts.set(b.name, 0);
      });
    products.forEach((p) => {
      counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, featuredBrands]);

  const filtered = useMemo(
    () =>
      activeBrand === 'All'
        ? products
        : products.filter((p) => p.brand.toLowerCase() === activeBrand.toLowerCase()),
    [products, activeBrand]
  );

  return (
    <div className="bg-white min-h-[75vh] py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full space-y-8">
        <div className="border-b border-neutral-200 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#018849]">
              Directory
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-neutral-950 mt-1">
              Shop by Brand
            </h1>
            <p className="text-sm text-neutral-600 mt-1">
              Explore {brandList.length} curated labels and OVAII studio collections.
            </p>
          </div>
          <span className="text-xs font-semibold text-neutral-500 tabular-nums">
            Showing {filtered.length} styles
          </span>
        </div>

        {/* Brand Filter Chips */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveBrand('All')}
            className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.05em] border transition-colors ${
              activeBrand === 'All'
                ? 'bg-neutral-950 text-white border-neutral-950'
                : 'bg-white text-neutral-800 border-neutral-300 hover:border-neutral-950'
            }`}
          >
            All brands ({products.length})
          </button>
          {brandList.map((brand) => (
            <button
              key={brand.name}
              type="button"
              onClick={() => setActiveBrand(brand.name)}
              className={`h-9 px-4 text-xs font-bold border transition-colors ${
                activeBrand === brand.name
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-[#f4f4f4] text-neutral-800 border-neutral-200 hover:border-neutral-950'
              }`}
            >
              {brand.name} <span className="text-neutral-500 ml-1 tabular-nums">({brand.count})</span>
            </button>
          ))}
        </div>

        {/* Products Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isSaved={savedIds.includes(product.id)}
              onToggleSave={onToggleSave}
              onSelect={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface CollectionsPageProps {
  collections: CollectionItem[];
  products: Product[];
  settings: StoreSettings;
  savedIds: string[];
  onToggleSave: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
}

export function CollectionsPage({
  collections,
  products,
  settings,
  savedIds,
  onToggleSave,
  onSelectProduct,
  onQuickAdd,
}: CollectionsPageProps) {
  const activeCollections = useMemo(
    () => collections.filter((c) => c.status === 'Active'),
    [collections]
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = activeCollections.find((c) => c.id === selectedId) ?? null;

  const selectedProducts = useMemo(() => {
    if (!selected) return [];
    const ids = new Set(selected.productIds ?? []);
    const byLink = products.filter(
      (p) =>
        ids.has(p.id) ||
        (p.collectionName ?? '').toLowerCase() === selected.name.toLowerCase() ||
        p.category.toLowerCase() === selected.name.toLowerCase()
    );
    return byLink.length > 0 ? byLink : products.slice(0, 4);
  }, [selected, products]);

  return (
    <div className="bg-white min-h-[75vh] py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full space-y-10">
        <div className="border-b border-neutral-200 pb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#018849]">
              Editorial Edits
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-neutral-950 mt-1">
              {selected ? selected.name : 'Collections'}
            </h1>
            <p className="text-sm text-neutral-600 mt-1 max-w-xl">
              {selected
                ? selected.description
                : 'Seasonal capsules and curated edits managed directly from OVAII Admin.'}
            </p>
          </div>
          {selected && (
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="h-9 px-4 border border-neutral-950 text-xs font-extrabold uppercase tracking-[0.05em] hover:bg-neutral-950 hover:text-white transition-colors"
            >
              All collections
            </button>
          )}
        </div>

        {!selected ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {activeCollections.map((col) => {
              const linkedCount = (col.productIds ?? []).length;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setSelectedId(col.id)}
                  className="group text-left border border-neutral-200 bg-white overflow-hidden hover:border-neutral-950 transition-colors"
                >
                  <div className="relative aspect-[4/3] bg-[#f2f2f2] overflow-hidden">
                    {col.coverImage ? (
                      <SmartImage
                        crop={{ src: col.coverImage, objectPosition: '50% 20%' }}
                        alt={col.coverTitle || col.name}
                        className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-neutral-200" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                    {col.coverTitle && (
                      <span className="absolute top-3 left-3 bg-white/95 text-neutral-950 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em]">
                        {col.coverTitle}
                      </span>
                    )}
                    <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-2 text-white">
                      <div>
                        <p className="text-lg font-extrabold tracking-[-0.02em] leading-tight">
                          {col.name}
                        </p>
                        <p className="text-[11px] text-white/85 uppercase tracking-[0.06em] mt-0.5">
                          {col.department === 'all' ? 'Women & Men' : col.department}
                        </p>
                      </div>
                      <span className="border border-white px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em]">
                        Shop
                      </span>
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <p className="text-xs text-neutral-600 line-clamp-2">{col.description}</p>
                    <span className="text-[11px] font-bold text-neutral-500 whitespace-nowrap tabular-nums">
                      {linkedCount} linked
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10">
            {selectedProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isSaved={savedIds.includes(product.id)}
                onToggleSave={onToggleSave}
                onSelect={onSelectProduct}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        )}

        <div className="bg-[#f4f4f4] border border-neutral-200 p-6 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-700">
          <span>
            Free standard delivery on orders over{' '}
            <strong className="text-neutral-950">
              {formatMoney(settings.freeDeliveryThreshold, settings.currency)}
            </strong>
            .
          </span>
          <span className="font-bold uppercase tracking-[0.05em] text-[#018849]">
            Extra {settings.promoDiscountPercent}% off with code {settings.promoCode}
          </span>
        </div>
      </div>
    </div>
  );
}

export function InfoPolicyPage({
  slug,
  storePages,
  settings,
  onSelectPageSlug,
}: {
  slug: string;
  storePages: StorePageRecord[];
  settings: StoreSettings;
  onSelectPageSlug: (slug: string) => void;
}) {
  const [openFaq, setOpenFaq] = useState<number>(0);

  const visiblePages = useMemo(
    () => storePages.filter((p) => p.status === 'Published'),
    [storePages]
  );

  const currentPage =
    visiblePages.find((p) => p.slug === slug) ??
    visiblePages[0] ??
    storePages[0];

  if (!currentPage) return null;

  const isDelivery = currentPage.slug === 'delivery';
  const hasFaqs = Array.isArray(currentPage.faqs) && currentPage.faqs.length > 0;

  return (
    <div className="bg-[#f4f4f4] min-h-[75vh] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap gap-2">
          {visiblePages.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPageSlug(p.slug)}
              className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.05em] border transition-colors ${
                currentPage.slug === p.slug
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-950'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>

        <div className="bg-white border border-neutral-200 p-6 sm:p-10 space-y-6">
          <div>
            {currentPage.eyebrow && (
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#018849]">
                {currentPage.eyebrow}
              </p>
            )}
            <h1 className="text-2xl font-extrabold text-neutral-950 mt-1">
              {currentPage.title}
            </h1>
            <p className="text-[11px] text-neutral-400 mt-1">
              Updated {currentPage.updatedAt}
            </p>
          </div>

          {isDelivery && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-4 bg-[#f4f4f4] border border-neutral-200 space-y-1.5">
                <Truck className="w-5 h-5 text-[#018849]" />
                <p className="font-extrabold text-neutral-950">Standard Delivery</p>
                <p className="text-neutral-600">
                  3–5 working days. Free over{' '}
                  {formatMoney(settings.freeDeliveryThreshold, settings.currency)}, otherwise{' '}
                  {formatMoney(settings.standardShippingFee, settings.currency)}.
                </p>
              </div>
              <div className="p-4 bg-[#f4f4f4] border border-neutral-200 space-y-1.5">
                <ShieldCheck className="w-5 h-5 text-[#018849]" />
                <p className="font-extrabold text-neutral-950">Express Next-Day</p>
                <p className="text-neutral-600">
                  Order before 8pm for priority dispatch (
                  {formatMoney(settings.expressShippingFee ?? 9.95, settings.currency)}).
                </p>
              </div>
              <div className="p-4 bg-[#f4f4f4] border border-neutral-200 space-y-1.5">
                <RotateCcw className="w-5 h-5 text-[#018849]" />
                <p className="font-extrabold text-neutral-950">28-Day Free Returns</p>
                <p className="text-neutral-600">
                  Easy online exchanges and refunds via your customer dashboard.
                </p>
              </div>
            </div>
          )}

          {currentPage.bodyParagraphs.length > 0 && (
            <div className="space-y-4 text-sm text-neutral-600 leading-relaxed">
              {currentPage.bodyParagraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
          )}

          {hasFaqs && (
            <div className="divide-y divide-neutral-200 border-t border-b border-neutral-200">
              {currentPage.faqs!.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={`${item.q}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? -1 : idx)}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left"
                    >
                      <span className="text-sm font-bold text-neutral-950">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-neutral-600 shrink-0 transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="pb-4 text-sm text-neutral-600 leading-relaxed">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-5 border-t border-neutral-200 flex flex-wrap items-center gap-3 text-xs">
            <span className="text-neutral-500 font-semibold">Still need help?</span>
            <a
              href={`mailto:${settings.storeEmail}`}
              className="inline-flex items-center gap-1.5 font-bold text-neutral-950 hover:underline"
            >
              <Mail className="w-3.5 h-3.5" />
              {settings.storeEmail}
            </a>
            {resolveStoreWhatsAppUrl(settings) && (
              <a
                href={resolveStoreWhatsAppUrl(settings)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-bold text-[#018849] hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp support
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

