import { useState } from 'react';
import { ArrowRight, Check, Copy, Smartphone, Truck, RotateCcw, X } from 'lucide-react';
import { EDITORIAL_IMAGES, FEATURED_PDP_ID } from '../data/catalog';
import { INITIAL_FEATURED_BRANDS } from '../data/cmsSeeds';
import { containerWidthClass, formatMoney } from '../utils/layout';
import type { Category, FeaturedBrandItem, LookbookItem, Product, RoutePath, StoreSettings } from '../types';
import { LookbooksSection } from './LookbooksSection';
import { PWAInstallButton } from './PWAInstallButton';
import { ProductCard } from './ProductCard';
import { SmartImage } from './SmartImage';

interface HomeViewProps {
  products: Product[];
  settings: StoreSettings;
  featuredBrands?: FeaturedBrandItem[];
  lookbooks?: LookbookItem[];
  onNavigate: (route: RoutePath, presetCategory?: Category) => void;
  onSelectBrand?: (brand: FeaturedBrandItem) => void;
  savedIds: string[];
  onToggleSave: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickView?: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
  onAddLookToBag?: (lookbook: LookbookItem, items: Product[]) => void;
}

const SEASONAL_EDITS: Array<{
  title: string;
  subtitle: string;
  route: RoutePath;
  category: Category;
  image: { src: string; objectPosition: string };
  alt: string;
}> = [
  {
    title: 'Evening satin',
    subtitle: 'Women · Dresses',
    route: 'women',
    category: 'Dresses',
    image: { src: EDITORIAL_IMAGES.womenDress, objectPosition: '50% 22%' },
    alt: 'Espresso satin slip dress editorial edit',
  },
  {
    title: 'Sharp tailoring',
    subtitle: 'Women · Tailoring',
    route: 'women',
    category: 'Tailoring',
    image: { src: EDITORIAL_IMAGES.womenBlazer, objectPosition: '50% 20%' },
    alt: 'Stone double-breasted tailored blazer edit',
  },
  {
    title: 'Heavyweight coats',
    subtitle: 'Men · Outerwear',
    route: 'men',
    category: 'Outerwear',
    image: { src: EDITORIAL_IMAGES.menCoat, objectPosition: '50% 18%' },
    alt: 'Camel wool double-breasted overcoat edit',
  },
  {
    title: 'Relaxed layers',
    subtitle: 'Men · Tops & Knitwear',
    route: 'men',
    category: 'Tops & Knitwear',
    image: { src: EDITORIAL_IMAGES.menHoodie, objectPosition: '50% 20%' },
    alt: 'Washed charcoal heavyweight cotton hoodie edit',
  },
];

type InfoModalType = 'discount' | 'app' | 'delivery' | 'returns' | null;

export function HomeView({
  products,
  settings,
  featuredBrands = INITIAL_FEATURED_BRANDS,
  lookbooks = [],
  onNavigate,
  onSelectBrand,
  savedIds,
  onToggleSave,
  onSelectProduct,
  onQuickView,
  onQuickAdd,
  onAddLookToBag,
}: HomeViewProps) {
  const [featuredTab, setFeaturedTab] = useState<'all' | 'women' | 'men'>('all');
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);
  const [copied, setCopied] = useState(false);

  const labelTiles = featuredBrands.filter((b) => b.active && b.featuredTile && b.image);
  const stripBrands = featuredBrands.filter((b) => b.active && b.showInStrip);

  const skaterTee = products.find((p) => p.id === FEATURED_PDP_ID) ?? products[0];

  const featuredCount = settings.featuredProductCount ?? 4;
  const featuredCols = settings.featuredColumns ?? 4;

  const deptPool = products.filter((p) =>
    featuredTab === 'all' ? true : p.department === featuredTab
  );
  const featuredFirst = [
    ...deptPool.filter((p) => p.featured),
    ...deptPool.filter((p) => !p.featured),
  ];
  const featuredProducts = featuredFirst.slice(0, featuredCount);

  const handleCopyCode = () => {
    try {
      navigator.clipboard.writeText(settings.promoCode);
    } catch {}
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const widthClass = containerWidthClass(settings.pageWidths?.home ?? 'full', 'max-w-[1280px]');

  return (
    <div className="bg-white">
      {/* Mobile-Only Breathing Gap + Reference Editorial Hero */}
      <div className="md:hidden">
        <div className="h-3.5 bg-white" aria-hidden="true" />
        <button
          type="button"
          onClick={() => onNavigate('new')}
          className="group relative aspect-[3/4.1] w-full overflow-hidden text-left bg-[#ececec] block focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-neutral-950"
        >
          <SmartImage
            crop={{ src: EDITORIAL_IMAGES.menCoat, objectPosition: '50% 14%' }}
            alt="OVAII New-Season Edit outerwear editorial look"
            loading="eager"
            className="w-full h-full"
            imgClassName="group-hover:scale-[1.03] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
            aria-hidden="true"
          />
          <div className="absolute inset-x-0 bottom-0 px-5 pb-6 flex items-center justify-between gap-4">
            <h1 className="text-lg font-extrabold tracking-[0.03em] uppercase text-white leading-none">
              NEW-SEASON EDIT
            </h1>
            <span className="text-lg font-extrabold tracking-[0.03em] uppercase text-white leading-none whitespace-nowrap shrink-0">
              SHOP NOW
            </span>
          </div>
        </button>

        {/* Immediate Mobile Department Access */}
        <div className="grid grid-cols-2 gap-3 px-4 pt-4">
          <button
            type="button"
            onClick={() => onNavigate('women')}
            className="h-11 bg-black text-white text-xs font-extrabold uppercase tracking-[0.08em] inline-flex items-center justify-center gap-1.5"
          >
            Shop Women
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('men')}
            className="h-11 border border-neutral-950 text-neutral-950 text-xs font-extrabold uppercase tracking-[0.08em] inline-flex items-center justify-center gap-1.5"
          >
            Shop Men
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 1. Desktop Split Hero — Women / Men */}
      <section aria-label="Featured Departments" className="hidden md:grid md:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate('women')}
          className="group relative aspect-[4/4.2] xl:h-[72vh] w-full overflow-hidden text-left bg-[#ececec] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-neutral-950"
        >
          <SmartImage
            crop={{ src: EDITORIAL_IMAGES.womenHero, objectPosition: '50% 16%' }}
            alt="OVAII Women editorial look featuring charcoal wool trench coat"
            loading="eager"
            className="w-full h-full"
            imgClassName="group-hover:scale-[1.03] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
            aria-hidden="true"
          />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 lg:p-12 flex flex-col items-start gap-3">
            <p className="text-xs font-medium tracking-[0.04em] text-white/85">
              Autumn / Winter Collection
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] text-white leading-[1.05]">
              Women
            </h1>
            <span className="mt-1 inline-flex items-center gap-2 bg-white text-neutral-950 px-5 py-2.5 text-sm font-bold group-hover:bg-neutral-100 transition-colors">
              Shop Women
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('men')}
          className="group relative aspect-[4/4.2] xl:h-[72vh] w-full overflow-hidden text-left bg-[#ececec] border-l border-white/60 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-neutral-950"
        >
          <SmartImage
            crop={{ src: EDITORIAL_IMAGES.menHero, objectPosition: '50% 18%' }}
            alt="OVAII Men editorial look featuring slate olive cropped bomber jacket"
            loading="eager"
            className="w-full h-full"
            imgClassName="group-hover:scale-[1.03] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
            aria-hidden="true"
          />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 lg:p-12 flex flex-col items-start gap-3">
            <p className="text-xs font-medium tracking-[0.04em] text-white/85">
              Autumn / Winter Collection
            </p>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] text-white leading-[1.05]">
              Men
            </h2>
            <span className="mt-1 inline-flex items-center gap-2 bg-white text-neutral-950 px-5 py-2.5 text-sm font-bold group-hover:bg-neutral-100 transition-colors">
              Shop Men
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </span>
          </div>
        </button>
      </section>

      {/* 2. Value Prop Black Tiles + "The biggest labels" (added right BEFORE Featured Drop) */}
      <section className={`${widthClass} pt-4 sm:pt-5`}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            {
              id: 'discount' as const,
              lines: ['NEW HERE?', 'GET YOUR FIRST', 'ORDER DISCOUNT'],
            },
            {
              id: 'app' as const,
              lines: ['DOWNLOAD', 'THE APP'],
            },
            {
              id: 'delivery' as const,
              lines: ['WORLDWIDE', 'DELIVERY'],
            },
            {
              id: 'returns' as const,
              lines: ['EASY', 'RETURNS'],
            },
          ].map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => setInfoModal(tile.id)}
              className="bg-black text-white hover:bg-[#1a1a1a] transition-colors h-[160px] sm:h-[220px] px-5 flex flex-col items-center justify-center text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
            >
              {tile.lines.map((line) => (
                <span
                  key={line}
                  className="text-sm sm:text-lg lg:text-[21px] font-extrabold tracking-[0.06em] leading-[1.35] uppercase"
                >
                  {line}
                </span>
              ))}
            </button>
          ))}
        </div>

        {/* Centered Editorial Heading */}
        {labelTiles.length > 0 && (
          <>
            <h2 className="text-center text-3xl sm:text-5xl lg:text-[56px] font-bold tracking-[-0.03em] text-[#2d2d2d] py-10 sm:py-14">
              The biggest labels
            </h2>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {labelTiles.slice(0, 4).map((brand) => {
                const targetRoute: RoutePath = brand.department === 'men' ? 'men' : 'women';
                return (
                  <button
                    key={brand.id}
                    type="button"
                    onClick={() =>
                      onSelectBrand
                        ? onSelectBrand(brand)
                        : onNavigate(targetRoute, brand.category)
                    }
                    className="group relative aspect-square overflow-hidden bg-[#e5e5e5] text-left"
                  >
                    <img
                      src={brand.image}
                      alt={`${brand.name} collection on ${settings.storeName}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    />
                    {brand.overlayStyle === 'ovaii-badge' && (
                      <>
                        <div
                          className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                          aria-hidden="true"
                        />
                        <div className="absolute inset-x-0 bottom-8 sm:bottom-11 flex items-center justify-center gap-2 px-4">
                          <span className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-[-0.07em] leading-none text-white">
                            ovaii
                          </span>
                          <span className="bg-white text-neutral-950 rounded-full px-3 sm:px-4 py-1 text-base sm:text-xl font-bold leading-none">
                            design
                          </span>
                        </div>
                      </>
                    )}
                    {brand.overlayStyle === 'title-bottom' && (
                      <>
                        <div
                          className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"
                          aria-hidden="true"
                        />
                        <span className="absolute bottom-4 left-4 right-4 text-center text-lg sm:text-xl font-extrabold uppercase tracking-[0.06em] text-white">
                          {brand.name}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* 3. Featured Single Product Drop Spotlight (ovaii design Skater Tee) */}
      {skaterTee && (
        <section className={`${widthClass} pt-14 sm:pt-20`}>
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch bg-[#f4f4f4] overflow-hidden">
            <div className="lg:col-span-5 relative aspect-[4/4.6] lg:aspect-auto lg:min-h-[460px]">
              <SmartImage
                crop={skaterTee.image}
                alt={skaterTee.alt}
                className="w-full h-full lg:absolute lg:inset-0"
              />
            </div>
            <div className="lg:col-span-7 p-8 sm:p-12 lg:p-16 flex flex-col justify-center items-start">
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#d01345]">
                Featured Drop · Selling Fast
              </p>
              <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold tracking-[-0.025em] text-neutral-950 leading-[1.1] max-w-lg text-balance">
                {skaterTee.title}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-neutral-600 max-w-lg leading-relaxed">
                {skaterTee.description}
              </p>
              <p className="mt-4 text-lg font-extrabold tabular-nums">
                <span className={skaterTee.originalPrice ? 'text-[#d01345]' : 'text-neutral-950'}>
                  {skaterTee.originalPrice
                    ? `Now ${formatMoney(skaterTee.price, settings.currency)}`
                    : formatMoney(skaterTee.price, settings.currency)}
                </span>
                {skaterTee.originalPrice && (
                  <span className="ml-2.5 text-sm font-normal text-neutral-500 line-through">
                    {formatMoney(skaterTee.originalPrice, settings.currency)}
                  </span>
                )}
                <span className="ml-2 text-xs font-semibold text-neutral-600">
                  {skaterTee.colourways.length} colours
                </span>
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onSelectProduct(skaterTee)}
                  className="h-12 px-7 bg-[#018849] hover:bg-[#006d3a] text-white text-xs sm:text-sm font-extrabold uppercase tracking-[0.06em] transition-colors inline-flex items-center gap-2"
                >
                  View Product
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onQuickAdd(skaterTee, skaterTee.sizes[1] ?? skaterTee.sizes[0])}
                  className="h-12 px-6 border border-neutral-950 text-neutral-950 hover:bg-neutral-950 hover:text-white text-xs sm:text-sm font-extrabold uppercase tracking-[0.06em] transition-colors"
                >
                  Quick Add (S)
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. Curated Seasonal Edits */}
      <section className={`${widthClass} pt-16 sm:pt-20`}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-neutral-950">
              Trending edits
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              Key silhouettes across womenswear and menswear this week.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('new')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            View all new arrivals
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {SEASONAL_EDITS.map((edit) => (
            <button
              key={edit.title}
              type="button"
              onClick={() => onNavigate(edit.route, edit.category)}
              className="group text-left flex flex-col"
            >
              <div className="w-full aspect-[3/4] overflow-hidden bg-[#f2f2f2]">
                <SmartImage
                  crop={edit.image}
                  alt={edit.alt}
                  className="w-full h-full"
                  imgClassName="group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                />
              </div>
              <p className="mt-3 text-xs text-neutral-500 font-medium">{edit.subtitle}</p>
              <p className="mt-0.5 text-base font-bold text-neutral-950 group-hover:underline underline-offset-4">
                {edit.title}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 5. Featured Collection Grid */}
      <section className={`${widthClass} pt-20 sm:pt-24`}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-neutral-200 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-neutral-950">
              Featured pieces
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              Click any item to view the full product page with colourways, video, and reviews.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter featured pieces by department"
            className="inline-flex items-center bg-neutral-100 p-1 self-start sm:self-auto"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'women', label: 'Women' },
                { id: 'men', label: 'Men' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={featuredTab === tab.id}
                onClick={() => setFeaturedTab(tab.id)}
                className={`px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  featuredTab === tab.id
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            featuredCols === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
          } gap-x-6 gap-y-10`}
        >
          {featuredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              currency={settings.currency}
              showQuickView={settings.enableQuickView !== false}
              showLowStockBadges={settings.showLowStockBadges !== false}
              lowStockThreshold={settings.lowStockThreshold ?? 5}
              onQuickView={onQuickView}
              isSaved={savedIds.includes(product.id)}
              onToggleSave={onToggleSave}
              onSelect={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </section>

      {/* Shoppable Lookbooks & Outfit Bundles */}
      {lookbooks && lookbooks.length > 0 && onAddLookToBag && (
        <LookbooksSection
          lookbooks={lookbooks}
          products={products}
          currency={settings.currency}
          onAddLookToBag={onAddLookToBag}
          onOpenProduct={(pid) => {
            const found = products.find((p) => p.id === pid);
            if (found) onSelectProduct(found);
          }}
        />
      )}

      {/* 6. Partner Brands (Admin Controlled) */}
      {stripBrands.length > 0 && (
        <section className={`${widthClass} pt-20 sm:pt-24`}>
          <div className="border-t border-b border-neutral-200 py-10">
            <div className="flex items-center justify-center gap-3 mb-6">
              <p className="text-xs font-bold tracking-[0.06em] uppercase text-neutral-500">
                Featured Brands
              </p>
              <button
                type="button"
                onClick={() => onNavigate('brands')}
                className="text-[11px] font-bold text-neutral-950 underline underline-offset-4 hover:text-[#018849]"
              >
                View all
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
              {stripBrands.map((brand) => (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() =>
                    onSelectBrand ? onSelectBrand(brand) : onNavigate('brands')
                  }
                  className="text-sm sm:text-base font-extrabold tracking-[-0.02em] text-neutral-900/80 hover:text-neutral-950 hover:underline underline-offset-4 transition-colors"
                >
                  {brand.name}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Info Modal for Black Value Tiles */}
      {infoModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="w-full max-w-md bg-white p-7 space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-1 text-neutral-500 hover:text-neutral-950"
            >
              <X className="w-5 h-5" />
            </button>

            {infoModal === 'discount' && (
              <>
                <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-[#d01345]">
                  Welcome Offer
                </p>
                <h3 className="text-xl font-extrabold text-neutral-950">
                  Get {settings.promoDiscountPercent}% off your first order
                </h3>
                <p className="text-sm text-neutral-600">
                  Apply code <strong className="text-neutral-950">{settings.promoCode}</strong> inside your shopping bag at checkout.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <div className="flex-1 h-11 px-4 border border-dashed border-neutral-400 flex items-center font-mono font-bold tracking-[0.12em] text-neutral-950">
                    {settings.promoCode}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="h-11 px-5 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em] inline-flex items-center gap-1.5"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </>
            )}

            {infoModal === 'app' && (
              <>
                <Smartphone className="w-7 h-7 text-neutral-950" />
                <h3 className="text-xl font-extrabold text-neutral-950">
                  {settings.pwaPromptHeadline || 'Get the OVAII App'}
                </h3>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  {settings.pwaPromptSubtext ||
                    'Shop new drops early, save boards across devices, and access your saved edits offline.'}
                </p>
                <div className="pt-2">
                  <PWAInstallButton label="Install app now" className="w-full" />
                </div>
              </>
            )}

            {infoModal === 'delivery' && (
              <>
                <Truck className="w-7 h-7 text-neutral-950" />
                <h3 className="text-xl font-extrabold text-neutral-950">Worldwide Delivery</h3>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Free standard shipping on orders over {formatMoney(settings.freeDeliveryThreshold, settings.currency)}. Standard fee under threshold is {formatMoney(settings.standardShippingFee, settings.currency)}. Express next-day delivery available for {formatMoney(settings.expressShippingFee ?? 9.95, settings.currency)}.
                </p>
              </>
            )}

            {infoModal === 'returns' && (
              <>
                <RotateCcw className="w-7 h-7 text-neutral-950" />
                <h3 className="text-xl font-extrabold text-neutral-950">Easy 28-Day Returns</h3>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Return any unworn item within 28 days for a full refund or free size exchange with prepaid drop-off labels.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
