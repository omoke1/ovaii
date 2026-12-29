import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  HERO_BANNERS,
  MEN_CATEGORIES,
  PARTNER_BRANDS,
  WOMEN_CATEGORIES,
} from '../data/catalog';
import { containerWidthClass, formatMoney } from '../utils/layout';
import type {
  Category,
  CategoryRecord,
  FitRange,
  Product,
  RoutePath,
  SortOption,
  StoreSettings,
} from '../types';
import { ProductCard } from './ProductCard';
import { SmartImage } from './SmartImage';

type DepartmentRoute = 'women' | 'men' | 'new' | 'sale';

interface DepartmentViewProps {
  route: DepartmentRoute;
  products: Product[];
  settings: StoreSettings;
  storeCategories?: CategoryRecord[];
  presetCategory?: Category;
  presetFit?: FitRange | 'All';
  searchQuery: string;
  onClearSearch: () => void;
  savedIds: string[];
  onToggleSave: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickView?: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
  onNavigate: (route: RoutePath) => void;
}

interface CarouselRow {
  id: string;
  title: string;
  targetCategory: Category;
  targetRoute?: DepartmentRoute;
  items: Product[];
}

function CategoryCarousel({
  row,
  settings,
  savedIds,
  onToggleSave,
  onSelectProduct,
  onShopNow,
  widthClass,
}: {
  row: CarouselRow;
  settings: StoreSettings;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  onSelectProduct: (product: Product) => void;
  onShopNow: () => void;
  widthClass: string;
}) {
  const [page, setPage] = useState(0);
  const perPage = 4;
  const pageCount = Math.max(1, Math.ceil(row.items.length / perPage));
  const safePage = Math.min(page, pageCount - 1);

  const visibleItems = useMemo(() => {
    const start = safePage * perPage;
    const slice = row.items.slice(start, start + perPage);
    if (slice.length < perPage && row.items.length >= perPage) {
      return row.items.slice(row.items.length - perPage);
    }
    return slice;
  }, [row.items, safePage]);

  if (row.items.length === 0) return null;

  return (
    <section className="w-full py-10 sm:py-12">
      {/* Row Header: Title LEFT, SHOP NOW RIGHT (matching Image 2) */}
      <div className={`${widthClass} flex items-center justify-between gap-4 mb-5`}>
        <h2 className="text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-neutral-950">
          {row.title}
        </h2>
        <button
          type="button"
          onClick={onShopNow}
          className="h-9 px-4 border border-neutral-300 bg-white text-[11px] font-extrabold uppercase tracking-[0.08em] text-neutral-950 hover:border-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          Shop now
        </button>
      </div>

      {/* Edge-to-Edge 4-Column Product Strip */}
      <div className="relative w-full">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-0.5 sm:gap-1 bg-white">
          {visibleItems.map((product) => (
            <article key={product.id} className="group flex flex-col bg-white">
              <div className="relative aspect-[4/4.5] w-full overflow-hidden bg-[#f2f2f2]">
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="w-full h-full block text-left"
                  aria-label={`View ${product.title}`}
                >
                  <SmartImage
                    crop={product.image}
                    alt={product.alt}
                    className="w-full h-full"
                    imgClassName="group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  />
                </button>
              </div>
              <div className="px-3 sm:px-4 pt-3 pb-2 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="text-left text-[13px] text-neutral-900 hover:underline underline-offset-4 leading-snug line-clamp-1"
                >
                  {product.title}
                </button>
                <div className="flex items-center justify-between gap-2 tabular-nums">
                  <span
                    className={`text-sm font-extrabold ${
                      product.originalPrice ? 'text-[#d01345]' : 'text-neutral-950'
                    }`}
                  >
                    {formatMoney(product.price, settings.currency, settings.exchangeRates)}
                    {product.originalPrice && (
                      <span className="ml-2 text-xs font-normal text-neutral-500 line-through">
                        {formatMoney(product.originalPrice, settings.currency, settings.exchangeRates)}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleSave(product.id)}
                    aria-label={savedIds.includes(product.id) ? 'Unsave item' : 'Save item'}
                    className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-950"
                  >
                    {savedIds.includes(product.id) ? 'Saved' : ''}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Left / Right Carousel Arrows */}
        {pageCount > 1 && (
          <>
            <button
              type="button"
              onClick={() => setPage((p) => (p === 0 ? pageCount - 1 : p - 1))}
              aria-label={`Previous ${row.title}`}
              className="hidden sm:flex absolute left-2 top-[40%] -translate-y-1/2 w-10 h-10 bg-white/85 hover:bg-white text-neutral-900 items-center justify-center shadow-sm transition-colors"
            >
              <ChevronLeft className="w-6 h-6 stroke-[1.5]" />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => (p === pageCount - 1 ? 0 : p + 1))}
              aria-label={`Next ${row.title}`}
              className="hidden sm:flex absolute right-2 top-[40%] -translate-y-1/2 w-10 h-10 bg-white/85 hover:bg-white text-neutral-900 items-center justify-center shadow-sm transition-colors"
            >
              <ChevronRight className="w-6 h-6 stroke-[1.5]" />
            </button>
          </>
        )}
      </div>

      {/* Pagination dots centered below */}
      <div className="mt-5 flex items-center justify-center gap-2">
        {Array.from({ length: Math.max(pageCount, 4) }).map((_, i) => {
          const isCurrent = i === safePage;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setPage(i % pageCount)}
              aria-label={`Go to slide ${i + 1}`}
              className={`rounded-full transition-all ${
                isCurrent ? 'w-2.5 h-2.5 bg-neutral-950' : 'w-1.5 h-1.5 bg-neutral-400 hover:bg-neutral-600'
              }`}
            />
          );
        })}
      </div>
    </section>
  );
}

export function DepartmentView({
  route,
  products,
  settings,
  storeCategories,
  presetCategory,
  presetFit,
  searchQuery,
  onClearSearch,
  savedIds,
  onToggleSave,
  onSelectProduct,
  onQuickView,
  onQuickAdd,
  onNavigate,
}: DepartmentViewProps) {
  // Show editorial Showcase on /men and /women unless user clicked a category, fit, or search
  const shouldStartInListing =
    route === 'new' ||
    route === 'sale' ||
    Boolean(presetCategory && presetCategory !== 'All') ||
    Boolean(presetFit && presetFit !== 'All') ||
    searchQuery.trim().length > 0;

  const [viewMode, setViewMode] = useState<'showcase' | 'listing'>(
    shouldStartInListing ? 'listing' : 'showcase'
  );
  const [selectedCategory, setSelectedCategory] = useState<Category>(presetCategory ?? 'All');
  const [selectedFit, setSelectedFit] = useState<FitRange | 'All'>(presetFit ?? 'All');
  const [selectedBrand, setSelectedBrand] = useState<string>('All');
  const [selectedDepartment, setSelectedDepartment] = useState<'all' | 'women' | 'men'>('all');
  const [saleOnly, setSaleOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');
  const [descExpanded, setDescExpanded] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const chipScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const startListing =
      route === 'new' ||
      route === 'sale' ||
      Boolean(presetCategory) ||
      Boolean(presetFit && presetFit !== 'All') ||
      searchQuery.trim().length > 0;
    setViewMode(startListing ? 'listing' : 'showcase');
    setSelectedCategory(presetCategory ?? 'All');
    setSelectedFit(presetFit ?? 'All');
    setSelectedBrand('All');
    setSaleOnly(false);
    setSelectedDepartment('all');
  }, [route, presetCategory, presetFit]);

  useEffect(() => {
    if (searchQuery.trim().length > 0) setViewMode('listing');
  }, [searchQuery]);

  const categories = useMemo(() => {
    const base =
      route === 'women'
        ? [...WOMEN_CATEGORIES]
        : route === 'men'
          ? [...MEN_CATEGORIES]
          : [...WOMEN_CATEGORIES];
    if (!storeCategories || storeCategories.length === 0) return base;
    const deptMatch = (c: CategoryRecord) =>
      c.status === 'Active' &&
      (route === 'new' || route === 'sale' || c.department === 'all' || c.department === route);
    const dynamicNames = storeCategories.filter(deptMatch).map((c) => c.name);
    const merged = Array.from(new Set(['All', ...dynamicNames]));
    return merged.length > 1 ? merged : base;
  }, [route, storeCategories]);

  const fitOptions = useMemo<(FitRange | 'All')[]>(() => {
    if (route === 'women') return ['All', 'Regular', 'Tall', 'Petite', 'Curve'];
    if (route === 'men') return ['All', 'Regular', 'Tall', 'Plus'];
    return ['All', 'Regular', 'Tall', 'Petite', 'Curve', 'Plus'];
  }, [route]);

  const baseProducts = useMemo(() => {
    if (route === 'women') return products.filter((p) => p.department === 'women');
    if (route === 'men') return products.filter((p) => p.department === 'men');
    if (route === 'new') return products.filter((p) => p.isNew);
    return products.filter((p) => typeof p.originalPrice === 'number');
  }, [route, products]);

  const availableBrands = useMemo(() => {
    const set = new Set<string>(baseProducts.map((p) => p.brand));
    return ['All', ...Array.from(set)];
  }, [baseProducts]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const list = baseProducts.filter((product) => {
      if ((route === 'new' || route === 'sale') && selectedDepartment !== 'all') {
        if (product.department !== selectedDepartment) return false;
      }
      if (selectedCategory !== 'All' && product.category !== selectedCategory) return false;
      if (selectedFit !== 'All' && product.fit !== selectedFit) return false;
      if (selectedBrand !== 'All' && product.brand !== selectedBrand) return false;
      if (saleOnly && typeof product.originalPrice !== 'number') return false;
      if (query) {
        const hay = `${product.brand} ${product.title} ${product.category} ${product.color} ${product.department}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'newest') return [...list].sort((a, b) => Number(b.isNew) - Number(a.isNew));
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [
    baseProducts,
    route,
    selectedDepartment,
    selectedCategory,
    selectedFit,
    selectedBrand,
    saleOnly,
    searchQuery,
    sortBy,
  ]);

  const showcaseRows = useMemo<CarouselRow[]>(() => {
    if (route === 'men') {
      const sneakers = products.filter((p) => p.department === 'men' && p.category === 'Footwear');
      const coldWeather = products.filter(
        (p) =>
          p.department === 'men' &&
          (p.category === 'Outerwear' || p.category === 'Tops & Knitwear')
      );
      const trousers = products.filter(
        (p) =>
          p.department === 'men' &&
          (p.category === 'Trousers & Denim' || p.category === 'Tailoring')
      );
      return [
        {
          id: 'men-latest',
          title: 'The latest drops',
          targetCategory: 'Footwear',
          items: sneakers,
        },
        {
          id: 'men-cold',
          title: 'Cold weather style',
          targetCategory: 'Outerwear',
          items: coldWeather,
        },
        {
          id: 'men-tailoring',
          title: 'Tailoring & everyday trousers',
          targetCategory: 'Trousers & Denim',
          items: trousers,
        },
      ];
    }

    const womenLatest = products.filter((p) => p.department === 'women' && p.featured);
    const womenOuter = products.filter(
      (p) =>
        p.department === 'women' &&
        (p.category === 'Outerwear' || p.category === 'Tops & Knitwear' || p.category === 'Accessories')
    );
    const womenTailoring = products.filter(
      (p) =>
        p.department === 'women' &&
        (p.category === 'Tailoring' || p.category === 'Dresses' || p.category === 'Footwear')
    );
    return [
      {
        id: 'women-latest',
        title: 'The latest drops',
        targetCategory: 'All',
        items: womenLatest,
      },
      {
        id: 'women-cold',
        title: 'Cold weather style',
        targetCategory: 'Outerwear',
        items: womenOuter,
      },
      {
        id: 'women-tailoring',
        title: 'Tailoring & occasion',
        targetCategory: 'Tailoring',
        items: womenTailoring,
      },
    ];
  }, [route, products]);

  const openListingCategory = (cat: Category) => {
    setSelectedCategory(cat);
    setViewMode('listing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetFilters = () => {
    setSelectedCategory('All');
    setSelectedFit('All');
    setSelectedBrand('All');
    setSelectedDepartment('all');
    setSaleOnly(false);
    setSortBy('recommended');
    if (searchQuery) onClearSearch();
  };

  const activeFilterCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (selectedFit !== 'All' ? 1 : 0) +
    (selectedBrand !== 'All' ? 1 : 0) +
    (saleOnly ? 1 : 0) +
    (selectedDepartment !== 'all' ? 1 : 0);

  const widthClass = containerWidthClass(settings.pageWidths?.department ?? 'full', 'max-w-[1280px]');

  // ================= MODE A: EDITORIAL DEPARTMENT SHOWCASE (Images 1 & 2) =================
  if (viewMode === 'showcase' && (route === 'men' || route === 'women')) {
    return (
      <div className="bg-white w-full">
        {/* Image 1: Full-Bleed Hero Banner */}
        <section className="w-full relative overflow-hidden bg-[#e5e5e5]">
          <button
            type="button"
            onClick={() => openListingCategory('All')}
            className="group relative block w-full h-[54vh] sm:h-[66vh] lg:h-[74vh] overflow-hidden text-left"
            aria-label={`Shop ${route === 'men' ? 'Men' : 'Women'} New-Season Edit`}
          >
            {route === 'men' ? (
              <img
                src={HERO_BANNERS.men}
                alt="New-Season Edit Menswear campaign featuring shearling coat"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top group-hover:scale-[1.015] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
              />
            ) : (
              <>
                <img
                  src={HERO_BANNERS.women}
                  alt="New-Season Edit Womenswear campaign featuring charcoal maxi trench coat"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-[50%_18%] group-hover:scale-[1.015] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-r from-black/35 via-transparent to-black/35"
                  aria-hidden="true"
                />
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-6 sm:px-12 lg:px-16 flex items-center justify-between gap-4">
                  <span className="text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-[0.06em] uppercase text-white drop-shadow-sm">
                    New-Season Edit
                  </span>
                  <span className="text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-[0.06em] uppercase text-white drop-shadow-sm underline-offset-8 group-hover:underline">
                    Shop Now
                  </span>
                </div>
              </>
            )}
          </button>
        </section>

        {/* Image 2: Shop by Category Carousel Rows */}
        <div className="w-full divide-y divide-neutral-200">
          {showcaseRows.map((row) => (
            <CategoryCarousel
              key={row.id}
              row={row}
              settings={settings}
              savedIds={savedIds}
              onToggleSave={onToggleSave}
              onSelectProduct={onSelectProduct}
              onShopNow={() => openListingCategory(row.targetCategory)}
              widthClass={widthClass}
            />
          ))}
        </div>

        {/* Full-Width Partner Labels Strip */}
        <section className="w-full border-t border-b border-neutral-200 py-8 px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 bg-neutral-50">
          {PARTNER_BRANDS.slice(0, 8).map((brand) => (
            <span key={brand} className="text-xs sm:text-sm font-bold tracking-[0.02em] text-neutral-500">
              {brand}
            </span>
          ))}
        </section>
      </div>
    );
  }

  // ================= MODE B: FULL-WIDTH CATEGORY LISTING (Image 3) =================
  const pageTitle =
    route === 'new'
      ? "New In: Clothing & Accessories"
      : route === 'sale'
        ? `Sale Outlet: Up to 30% Off`
        : selectedCategory === 'All'
          ? `${route === 'men' ? "Men's" : "Women's"} Clothing & Accessories`
          : `${route === 'men' ? "Men's" : "Women's"} ${selectedCategory}`;

  const pageDesc =
    route === 'sale'
      ? `Save up to 30% across coats, knitwear, tailoring, dresses, and trainers. Apply code ${settings.promoCode} in your bag for an extra ${settings.promoDiscountPercent}% off.`
      : `Looking for something new? Discover emerging trends, the latest clothing for ${route === 'men' ? 'men' : 'women'} and the freshest 'fits with our OVAII edit. From sharp outerwear and suiting to everyday essentials and trainers.`;

  return (
    <div className="bg-white w-full">
      {/* Breadcrumb Strip */}
      <nav aria-label="Breadcrumb" className="w-full border-b border-neutral-200 bg-white">
        <div className={`${widthClass} h-10 flex items-center gap-2 text-xs text-neutral-600`}>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hover:text-neutral-950 hover:underline"
          >
            Home
          </button>
          <span className="text-neutral-400">›</span>
          <button
            type="button"
            onClick={() => {
              if (route === 'men' || route === 'women') {
                setViewMode('showcase');
                setSelectedCategory('All');
              } else {
                onNavigate('women');
              }
            }}
            className="hover:text-neutral-950 hover:underline capitalize"
          >
            {route === 'men' ? 'Men' : route === 'women' ? 'Women' : route}
          </button>
          {selectedCategory !== 'All' && (
            <>
              <span className="text-neutral-400">›</span>
              <span className="text-neutral-950 font-medium">{selectedCategory}</span>
            </>
          )}
        </div>
      </nav>

      {/* Title + Scrollable Quick-Filter Chips Row (Image 3) */}
      <section className={`${widthClass} pt-7 pb-5 border-b border-neutral-200`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h1 className="text-xl sm:text-2xl lg:text-[26px] font-extrabold tracking-[-0.02em] text-neutral-950">
            {pageTitle}
          </h1>

          {/* Outlined Quick Category Chips */}
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => chipScrollRef.current?.scrollBy({ left: -200, behavior: 'smooth' })}
              aria-label="Scroll categories left"
              className="hidden sm:flex w-8 h-8 items-center justify-center text-neutral-500 hover:text-neutral-950 shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={chipScrollRef}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar"
            >
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                const label = cat === 'All' ? 'View all' : cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`h-9 px-3.5 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                      active
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'bg-white text-neutral-800 border-neutral-300 hover:border-neutral-950'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => chipScrollRef.current?.scrollBy({ left: 200, behavior: 'smooth' })}
              aria-label="Scroll categories right"
              className="hidden sm:flex w-8 h-8 items-center justify-center text-neutral-500 hover:text-neutral-950 shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expandable Description Line */}
        <button
          type="button"
          onClick={() => setDescExpanded((v) => !v)}
          className="mt-4 w-full text-left flex items-start justify-between gap-4 text-xs sm:text-[13px] text-neutral-600"
        >
          <span className={descExpanded ? '' : 'line-clamp-1'}>{pageDesc}</span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-neutral-700 transition-transform ${
              descExpanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Sort & Filter Toolbar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 relative">
            {/* Sort Button + Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSortOpen((o) => !o)}
                className="h-10 px-4 border border-neutral-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-900 inline-flex items-center gap-2"
              >
                <span>Sort</span>
                <ArrowUpDown className="w-3.5 h-3.5" />
              </button>
              {sortOpen && (
                <div className="absolute left-0 top-[calc(100%+4px)] w-48 bg-white border border-neutral-200 shadow-lg z-30 py-1">
                  {(
                    [
                      { id: 'recommended', label: 'Recommended' },
                      { id: 'newest', label: 'What\'s New' },
                      { id: 'price-asc', label: 'Price: Low to High' },
                      { id: 'price-desc', label: 'Price: High to Low' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSortBy(opt.id);
                        setSortOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2 text-xs hover:bg-neutral-100 ${
                        sortBy === opt.id ? 'font-extrabold text-neutral-950' : 'text-neutral-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Filter Drawer Trigger */}
            <button
              type="button"
              onClick={() => setFilterDrawerOpen(true)}
              className="h-10 px-4 border border-neutral-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-900 inline-flex items-center gap-2"
            >
              <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="h-10 px-3 text-xs font-semibold text-neutral-600 hover:text-neutral-950 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>

          <span className="text-xs text-neutral-600 font-medium tabular-nums">
            {filteredProducts.length.toLocaleString()}{' '}
            {filteredProducts.length === 1 ? 'style' : 'styles'} found
          </span>
        </div>
      </section>

      {/* Full-Width 4-Column Product Grid */}
      <section className={`${widthClass} py-8`}>
        {filteredProducts.length === 0 ? (
          <div className="py-20 text-center flex flex-col items-center">
            <h2 className="text-xl font-bold text-neutral-950">No matching styles</h2>
            <p className="mt-2 text-sm text-neutral-600 max-w-sm">
              Try adjusting your category, fit range, brand, or search term.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-6 bg-neutral-950 text-white px-6 py-2.5 text-sm font-semibold hover:bg-neutral-800 transition-colors"
            >
              Clear all filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 sm:gap-x-4 gap-y-10">
            {filteredProducts.map((product) => (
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
        )}
      </section>

      {/* Slide-Over Filter Drawer */}
      {filterDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter products"
          className="fixed inset-0 z-50 flex justify-end bg-black/45 anim-backdrop"
          onClick={() => setFilterDrawerOpen(false)}
        >
          <aside
            className="w-full max-w-sm bg-white h-full flex flex-col shadow-xl anim-drawer-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                Filter
              </h2>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                aria-label="Close filters"
                className="p-1 text-neutral-600 hover:text-neutral-950"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
              {(route === 'new' || route === 'sale') && (
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-2">
                    Department
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['all', 'women', 'men'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedDepartment(d)}
                        className={`py-2 text-xs font-semibold border capitalize ${
                          selectedDepartment === d
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'border-neutral-300 text-neutral-800'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-2">
                  Category
                </p>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as Category)}
                  className="w-full h-10 px-3 border border-neutral-300 text-xs font-semibold bg-white"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-2">
                  Fit Range
                </p>
                <select
                  value={selectedFit}
                  onChange={(e) => setSelectedFit(e.target.value as FitRange | 'All')}
                  className="w-full h-10 px-3 border border-neutral-300 text-xs font-semibold bg-white"
                >
                  {fitOptions.map((fit) => (
                    <option key={fit} value={fit}>
                      {fit === 'All' ? 'All fits' : fit}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-2">
                  Brand
                </p>
                <select
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="w-full h-10 px-3 border border-neutral-300 text-xs font-semibold bg-white"
                >
                  {availableBrands.map((brand) => (
                    <option key={brand} value={brand}>
                      {brand}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-3 text-xs font-semibold text-neutral-900">
                <input
                  type="checkbox"
                  checked={saleOnly}
                  onChange={(e) => setSaleOnly(e.target.checked)}
                  className="w-4 h-4 accent-neutral-950"
                />
                Show sale items only
              </label>
            </div>

            <div className="p-6 border-t border-neutral-200 flex gap-3">
              <button
                type="button"
                onClick={handleResetFilters}
                className="flex-1 h-11 border border-neutral-950 text-xs font-extrabold uppercase tracking-[0.06em]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                className="flex-1 h-11 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em]"
              >
                View {filteredProducts.length}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
