import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Heart,
  MessageCircle,
  Minus,
  Play,
  Plus,
  Ruler,
  Share2,
  Shirt,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { getVariantStock } from '../utils/inventory';
import { containerWidthClass, formatMoney } from '../utils/layout';
import { buildWhatsAppUrl } from '../utils/notifications';
import type { Colourway, Product, ReviewItem, RoutePath, StoreSettings } from '../types';
import { DropCountdown } from './DropCountdown';
import { ProductCard } from './ProductCard';
import { ProductVideoPlayer } from './ProductVideoPlayer';
import { SmartImage } from './SmartImage';

interface ProductDetailPageProps {
  product: Product;
  products: Product[];
  settings: StoreSettings;
  initialColourId?: string;
  isSaved: boolean;
  savedIds: string[];
  recentlyViewedIds: string[];
  customReviews: ReviewItem[];
  customerEmail?: string;
  onAddReview: (productId: string, review: ReviewItem) => void;
  onToggleSave: (productId: string) => void;
  onAddToBag: (product: Product, size: string, colour: Colourway) => void;
  onNotifyRestock?: (productTitle: string, productId: string, size?: string, email?: string) => void;
  onSelectProduct: (product: Product) => void;
  onNavigate: (route: RoutePath) => void;
}

export function ProductDetailPage({
  product,
  products,
  settings,
  initialColourId,
  isSaved,
  savedIds,
  recentlyViewedIds,
  customReviews,
  customerEmail,
  onAddReview,
  onToggleSave,
  onAddToBag,
  onNotifyRestock,
  onSelectProduct,
  onNavigate,
}: ProductDetailPageProps) {
  const safeColourways = product?.colourways ?? [{ id: 'default', name: product?.color || 'Standard', image: product?.image || '' }];
  const defaultColour =
    safeColourways.find((c) => c.id === initialColourId) ?? safeColourways[0];

  const [selectedColour, setSelectedColour] = useState<Colourway>(defaultColour);
  const [activeSlide, setActiveSlide] = useState(0);
  const safeSizes = product?.sizes ?? ['One Size'];
  const [selectedSize, setSelectedSize] = useState<string>(safeSizes[0] ?? '');
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);
  const [fitModalOpen, setFitModalOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [restockAlerted, setRestockAlerted] = useState<string[]>([]);
  const [restockEmailOpen, setRestockEmailOpen] = useState(false);
  const [restockEmailDraft, setRestockEmailDraft] = useState('');

  // Fit Assistant inputs
  const [heightCm, setHeightCm] = useState(168);
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'oversized'>('regular');

  // Review form
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [revAuthor, setRevAuthor] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revFit, setRevFit] = useState<ReviewItem['fitFeedback']>('True to size');

  useEffect(() => {
    const safeCws = product?.colourways ?? [{ id: 'default', name: product?.color || 'Standard', image: product?.image || '' }];
    const nextColour =
      safeCws.find((c) => c.id === initialColourId) ?? safeCws[0];
    setSelectedColour(nextColour);
    setActiveSlide(0);
    const sSizes = product?.sizes ?? ['One Size'];
    setSelectedSize(sSizes[0] ?? '');
    setOpenSection(null);
    setReviewFormOpen(false);
  }, [product, initialColourId]);

  // Apply selected colourway filter to gallery slides so swapping colour updates the live photo & thumbs
  const gallerySlides = useMemo(() => {
    const colourFilter = selectedColour.image.filter;
    if (!colourFilter) return product.gallery;
    return product.gallery.map((slide) => ({
      ...slide,
      src: selectedColour.image.src,
      filter: colourFilter,
    }));
  }, [product.gallery, selectedColour]);

  const hasProductVideo = Boolean(product.videoUrl || product.hasVideo);
  const videoSlideIndex = gallerySlides.length;
  const totalMediaSlides = hasProductVideo ? gallerySlides.length + 1 : gallerySlides.length;
  const isViewingVideo = hasProductVideo && activeSlide === videoSlideIndex;
  const currentSlide = gallerySlides[activeSlide] ?? gallerySlides[0];
  const isSale = typeof product.originalPrice === 'number';
  const discountPct = isSale
    ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
    : 0;

  const mainCtaRef = useRef<HTMLDivElement | null>(null);
  const [showStickyMobileBar, setShowStickyMobileBar] = useState(false);

  useEffect(() => {
    const el = mainCtaRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        setShowStickyMobileBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [product.id]);

  const lowStockThreshold = Math.max(1, settings.lowStockThreshold ?? 5);
  const showLowStockBadges = settings.showLowStockBadges !== false;
  const currentVariantStock = getVariantStock(product, selectedColour.id, selectedSize);
  const isOutOfStock = currentVariantStock <= 0;
  const isLowStock = showLowStockBadges && currentVariantStock > 0 && currentVariantStock <= lowStockThreshold;
  const restockKey = `${product.id}__${selectedColour.id}__${selectedSize}`;
  const isRestockRequested = restockAlerted.includes(restockKey);
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/prd/${product.id}#colourWayId-${selectedColour.id}`
      : `/prd/${product.id}`;

  const allReviews = useMemo(
    () => [...customReviews, ...product.reviews],
    [customReviews, product.reviews]
  );

  const displayedReviewCount = product.reviewCount + customReviews.length;
  const displayedRating = useMemo(() => {
    if (customReviews.length === 0) return product.rating;
    const baseTotal = product.rating * product.reviewCount;
    const customTotal = customReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
    return displayedReviewCount > 0 ? (baseTotal + customTotal) / displayedReviewCount : 0;
  }, [customReviews, displayedReviewCount, product.rating, product.reviewCount]);

  const lookProducts = useMemo(
    () =>
      product.lookProductIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [product.lookProductIds, products]
  );

  const recCount = settings.recommendedProductCount ?? 4;
  const recCols = settings.recommendedColumns ?? 4;

  const relatedProducts = useMemo(
    () =>
      products
        .filter((p) => p.id !== product.id && p.department === product.department)
        .slice(0, recCount),
    [product, products, recCount]
  );

  const recentlyViewed = useMemo(
    () =>
      recentlyViewedIds
        .filter((id) => id !== product.id)
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, recCount),
    [recentlyViewedIds, product.id, products, recCount]
  );

  const recommendedSize = useMemo(() => {
    if (product.sizes.length === 1) return product.sizes[0];
    if (heightCm < 160) return fitPref === 'oversized' ? product.sizes[1] ?? product.sizes[0] : product.sizes[0];
    if (heightCm < 170) return fitPref === 'slim' ? product.sizes[0] : product.sizes[1] ?? product.sizes[0];
    if (heightCm < 180) return fitPref === 'oversized' ? product.sizes[3] ?? product.sizes[product.sizes.length - 1] : product.sizes[2] ?? product.sizes[0];
    return product.sizes[Math.min(3, product.sizes.length - 1)];
  }, [heightCm, fitPref, product.sizes]);

  const handleReviewSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!revAuthor.trim() || !revComment.trim()) return;
    onAddReview(product.id, {
      id: `rev-${Date.now()}`,
      author: revAuthor.trim(),
      rating: revRating,
      title: revTitle.trim() || 'Great quality',
      comment: revComment.trim(),
      fitFeedback: revFit,
      date: new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      verified: true,
    });
    setRevAuthor('');
    setRevTitle('');
    setRevComment('');
    setRevRating(5);
    setReviewFormOpen(false);
  };

  const widthClass = containerWidthClass(settings.pageWidths?.product ?? 'contained', 'max-w-[1260px]');

  return (
    <div className="bg-white">
      {/* Breadcrumb Bar */}
      <nav
        aria-label="Breadcrumb"
        className="border-b border-neutral-200 bg-white"
      >
        <div className={`${widthClass} h-11 flex items-center gap-2 text-xs text-neutral-600 overflow-x-auto no-scrollbar`}>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hover:text-neutral-950 hover:underline whitespace-nowrap shrink-0"
          >
            Home
          </button>
          <span aria-hidden="true" className="text-neutral-400">›</span>
          <button
            type="button"
            onClick={() => onNavigate(product.department)}
            className="hover:text-neutral-950 hover:underline whitespace-nowrap shrink-0 capitalize"
          >
            {product.department}
          </button>
          <span aria-hidden="true" className="text-neutral-400">›</span>
          <span className="whitespace-nowrap shrink-0">A To Z Of Brands</span>
          <span aria-hidden="true" className="text-neutral-400">›</span>
          <span className="whitespace-nowrap shrink-0">{product.brand}</span>
          <span aria-hidden="true" className="text-neutral-400">›</span>
          <span className="text-neutral-400 truncate max-w-[200px] sm:max-w-[320px]">{product.title}</span>
        </div>
      </nav>

      {/* Main PDP Split Grid */}
      <section className={`${widthClass} pt-6 sm:pt-8 pb-16`}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Rail: Vertical Thumbnails + Video + Buy The Look */}
          <div className="hidden lg:flex lg:col-span-1 flex-col items-center gap-3 sticky top-[168px]">
            {gallerySlides.slice(0, 5).map((slide, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`View gallery image ${idx + 1}`}
                className={`w-[54px] h-[68px] p-[2px] border transition-colors bg-white ${
                  activeSlide === idx
                    ? 'border-neutral-950'
                    : 'border-transparent hover:border-neutral-400'
                }`}
              >
                <SmartImage crop={slide} alt={`${product.title} view ${idx + 1}`} className="w-full h-full" />
              </button>
            ))}

            {hasProductVideo && (
              <button
                type="button"
                onClick={() => setActiveSlide(videoSlideIndex)}
                aria-label="Play product video in gallery"
                className={`relative w-[54px] h-[68px] p-[2px] border transition-colors bg-neutral-950 overflow-hidden ${
                  isViewingVideo
                    ? 'border-neutral-950 ring-1 ring-neutral-950'
                    : 'border-transparent hover:border-neutral-400'
                }`}
              >
                <SmartImage
                  crop={selectedColour.image}
                  alt={`${product.title} video thumbnail`}
                  className="w-full h-full opacity-70"
                />
                <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 text-white gap-0.5">
                  <Play className="w-4 h-4 fill-white" />
                  <span className="text-[8px] font-extrabold uppercase tracking-[0.06em]">
                    Video
                  </span>
                </span>
              </button>
            )}

            {hasProductVideo && (
              <button
                type="button"
                onClick={() => setVideoOpen(true)}
                className="mt-1 flex flex-col items-center gap-1 text-[10px] font-extrabold tracking-[0.06em] uppercase text-neutral-900 hover:text-neutral-600 transition-colors"
              >
                <Play className="w-4 h-4 stroke-[1.7]" />
                <span>Popout</span>
              </button>
            )}

            {lookProducts.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('buy-the-look-section')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="mt-2 flex flex-col items-center gap-1 text-[10px] font-extrabold tracking-[0.06em] uppercase text-neutral-900 hover:text-neutral-600 transition-colors text-center leading-tight"
              >
                <Shirt className="w-5 h-5 stroke-[1.7]" />
                <span>Buy the Look</span>
              </button>
            )}
          </div>

          {/* Center Main Gallery */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="relative w-full aspect-[4/5] bg-[#f4f4f4] overflow-hidden">
              {isViewingVideo ? (
                <ProductVideoPlayer
                  videoUrl={product.videoUrl}
                  poster={selectedColour.image}
                  title={product.title}
                  autoplay={settings.videoAutoplay ?? true}
                  startSec={product.videoStartSec ?? 0}
                  endSec={product.videoEndSec ?? (settings.videoMaxDurationSec ?? 7)}
                  maxDurationSec={settings.videoMaxDurationSec ?? 7}
                />
              ) : (
                <div key={currentSlide.src} className="w-full h-full anim-image-swap">
                  <SmartImage
                    crop={currentSlide}
                    alt={product.alt}
                    loading="eager"
                    className="w-full h-full"
                  />
                </div>
              )}

              {/* Gallery Prev / Next Arrows */}
              {totalMediaSlides > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlide((prev) =>
                        prev === 0 ? totalMediaSlides - 1 : prev - 1
                      )
                    }
                    aria-label="Previous media"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/80 hover:bg-white text-neutral-950 flex items-center justify-center transition-colors z-10"
                  >
                    <ChevronLeft className="w-6 h-6 stroke-[1.5]" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlide((prev) =>
                        prev === totalMediaSlides - 1 ? 0 : prev + 1
                      )
                    }
                    aria-label="Next media"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/80 hover:bg-white text-neutral-950 flex items-center justify-center transition-colors z-10"
                  >
                    <ChevronRight className="w-6 h-6 stroke-[1.5]" />
                  </button>
                </>
              )}

              {/* Quick Watch Video Pill on Image Slides */}
              {hasProductVideo && !isViewingVideo && (
                <button
                  type="button"
                  onClick={() => setActiveSlide(videoSlideIndex)}
                  className="absolute bottom-5 left-4 h-8 px-3 bg-black/80 hover:bg-black text-white text-[11px] font-extrabold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 transition-colors z-10"
                >
                  <Play className="w-3 h-3 fill-white" />
                  Watch Video
                </button>
              )}

              {/* Bottom-right Selling Fast pill */}
              {product.tag === 'Selling fast' && !isViewingVideo && (
                <span className="absolute bottom-5 right-0 rounded-l-full bg-[#2d2d2d]/95 text-white text-[11px] font-extrabold tracking-[0.06em] uppercase px-4 py-1.5">
                  Selling fast
                </span>
              )}
            </div>

            {/* Mobile horizontal thumbnail strip */}
            <div className="flex lg:hidden items-center gap-2 mt-3 overflow-x-auto w-full pb-1">
              {gallerySlides.map((slide, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  className={`w-14 h-18 p-0.5 border shrink-0 ${
                    activeSlide === idx ? 'border-neutral-950' : 'border-transparent'
                  }`}
                >
                  <SmartImage crop={slide} alt={`Thumbnail ${idx + 1}`} className="w-full h-full" />
                </button>
              ))}
              {hasProductVideo && (
                <button
                  type="button"
                  onClick={() => setActiveSlide(videoSlideIndex)}
                  className={`relative w-14 h-18 p-0.5 border shrink-0 bg-neutral-950 overflow-hidden ${
                    isViewingVideo ? 'border-neutral-950 ring-1 ring-neutral-950' : 'border-neutral-300'
                  }`}
                >
                  <SmartImage
                    crop={selectedColour.image}
                    alt="Video thumbnail"
                    className="w-full h-full opacity-70"
                  />
                  <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 text-white gap-0.5 text-[9px] font-extrabold uppercase">
                    <Play className="w-3.5 h-3.5 fill-white" />
                    Video
                  </span>
                </button>
              )}
            </div>

            <p className="mt-4 text-xs text-neutral-600 font-medium text-center">
              {product.modelNote}
            </p>
          </div>

          {/* Right Contiguous Purchase Module */}
          <div className="lg:col-span-4 lg:sticky lg:top-[168px] space-y-5">
            <div>
              <h1 className="text-lg sm:text-[19px] font-medium text-neutral-950 leading-snug">
                {product.title}
              </h1>

              {/* Price block following active global currency */}
              <div className="mt-3 tabular-nums">
                <p
                  className={`text-lg font-extrabold ${
                    isSale ? 'text-[#d01345]' : 'text-neutral-950'
                  }`}
                >
                  {isSale
                    ? `Now ${formatMoney(product.price, settings.currency, settings.exchangeRates)}`
                    : formatMoney(product.price, settings.currency, settings.exchangeRates)}
                </p>
                {isSale && (
                  <p className="text-xs text-neutral-600 mt-0.5">
                    Was {formatMoney(product.originalPrice!, settings.currency, settings.exchangeRates)} (-{discountPct}%)
                  </p>
                )}
              </div>

              {/* Star rating */}
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('reviews-section')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="mt-3 inline-flex items-center gap-1.5 text-xs text-neutral-700 hover:underline underline-offset-4"
              >
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-3.5 h-3.5 ${
                        star <= Math.round(displayedRating)
                          ? 'fill-neutral-950 text-neutral-950'
                          : 'text-neutral-300'
                      }`}
                    />
                  ))}
                </span>
                <span className="font-bold text-neutral-950 tabular-nums">
                  {displayedRating.toFixed(1)}
                </span>
                <span className="text-neutral-500 tabular-nums">
                  ({displayedReviewCount})
                </span>
              </button>
            </div>

            {/* COLOUR Swatches */}
            <div>
              <p className="text-xs font-extrabold tracking-[0.06em] uppercase text-neutral-950 mb-2.5">
                Colour:{' '}
                <span className="font-normal text-neutral-700">{selectedColour.name}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.colourways.map((cw) => {
                  const active = cw.id === selectedColour.id;
                  return (
                    <button
                      key={cw.id}
                      type="button"
                      onClick={() => {
                        setSelectedColour(cw);
                        setActiveSlide(0);
                      }}
                      title={cw.name}
                      aria-label={`Select colour ${cw.name}`}
                      aria-pressed={active}
                      className={`w-12 h-15 p-[2px] border-2 transition-colors ${
                        active
                          ? 'border-neutral-950'
                          : 'border-transparent hover:border-neutral-400'
                      }`}
                    >
                      <SmartImage
                        crop={cw.image}
                        alt={`${product.title} in ${cw.name}`}
                        className="w-full h-full"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SIZE dropdown & Fit Assistant */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="pdp-size-select"
                  className="text-xs font-extrabold tracking-[0.06em] uppercase text-neutral-950"
                >
                  Size:
                </label>
                <button
                  type="button"
                  onClick={() => setFitModalOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-neutral-700 hover:text-neutral-950 underline underline-offset-4"
                >
                  <Ruler className="w-3.5 h-3.5 text-[#0057a3]" />
                  Size guide &amp; Fit Assistant
                </button>
              </div>
              <select
                id="pdp-size-select"
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
                className="w-full h-11 px-3 border border-neutral-400 bg-white text-sm font-medium text-neutral-950 focus:outline-none focus:border-neutral-950"
              >
                {product.sizes.map((size) => {
                  const qty = getVariantStock(product, selectedColour.id, size);
                  const label =
                    qty === 0
                      ? `${size} — Out of stock`
                      : showLowStockBadges && qty <= lowStockThreshold
                        ? `${size} — Only ${qty} left`
                        : size;
                  return (
                    <option key={size} value={size}>
                      {label}
                    </option>
                  );
                })}
              </select>

              {/* Live Variant Stock Indicator */}
              <div className="mt-2 flex items-center justify-between text-xs">
                {isOutOfStock ? (
                  <span className="font-bold text-[#d01345]">
                    Out of stock in {selectedColour.name} · {selectedSize.split(' - ')[0]}
                  </span>
                ) : isLowStock ? (
                  <span className="inline-flex items-center gap-1.5 bg-neutral-950 text-white text-[10px] font-extrabold uppercase tracking-[0.06em] px-2.5 py-1 tabular-nums">
                    <span className="w-1.5 h-1.5 bg-white shrink-0" aria-hidden="true" />
                    Only {currentVariantStock} left in this size &amp; colour
                  </span>
                ) : (
                  <span className="font-semibold text-[#018849]">
                    In stock ({currentVariantStock} available)
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="inline-flex items-center gap-1 font-bold text-neutral-700 hover:text-neutral-950"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
              </div>
            </div>

            {/* Pre-Order / Drop Countdown */}
            {product.dropDateIso &&
              Number.isFinite(Date.parse(product.dropDateIso)) &&
              Date.parse(product.dropDateIso) > Date.now() && (
                <DropCountdown
                  productId={product.id}
                  dropDateIso={product.dropDateIso}
                  dropLabel={product.dropLabel}
                  isPreOrder={product.isPreOrder}
                  showWaitlist
                  defaultEmail={customerEmail}
                />
              )}

            {/* Emerald ADD TO BAG (or Notify Me when Out of Stock) + Round Heart Button */}
            <div ref={mainCtaRef} className="flex items-center gap-3 pt-1">
              {isOutOfStock ? (
                restockEmailOpen && !isRestockRequested ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = restockEmailDraft.trim().toLowerCase();
                      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return;
                      setRestockAlerted((prev) => [...prev, restockKey]);
                      setRestockEmailOpen(false);
                      setRestockEmailDraft('');
                      onNotifyRestock?.(product.title, product.id, selectedSize, clean);
                    }}
                    className="flex-1 flex gap-2"
                  >
                    <input
                      type="email"
                      required
                      value={restockEmailDraft}
                      onChange={(e) => setRestockEmailDraft(e.target.value)}
                      placeholder="Enter email for restock alert"
                      className="flex-1 h-12 px-3 border border-neutral-300 text-xs bg-white"
                    />
                    <button
                      type="submit"
                      className="h-12 px-5 bg-neutral-950 text-white text-xs font-extrabold uppercase tracking-[0.06em]"
                    >
                      Notify
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    disabled={isRestockRequested}
                    onClick={() => {
                      if (customerEmail) {
                        setRestockAlerted((prev) => [...prev, restockKey]);
                        onNotifyRestock?.(product.title, product.id, selectedSize, customerEmail);
                      } else {
                        setRestockEmailOpen(true);
                      }
                    }}
                    className="flex-1 h-12 bg-neutral-950 disabled:bg-neutral-300 disabled:text-neutral-600 text-white text-xs sm:text-sm font-extrabold tracking-[0.06em] uppercase transition-colors"
                  >
                    {isRestockRequested ? 'Restock alert enabled' : 'Notify me when back in stock'}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => onAddToBag(product, selectedSize, selectedColour)}
                  className="flex-1 h-12 bg-[#018849] hover:bg-[#006d3a] text-white text-sm font-extrabold tracking-[0.06em] uppercase transition-colors"
                >
                  Add to bag
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleSave(product.id)}
                aria-label={isSaved ? 'Remove from saved items' : 'Save item'}
                aria-pressed={isSaved}
                className="w-12 h-12 rounded-full bg-[#eeeeee] hover:bg-[#e2e2e2] flex items-center justify-center transition-colors shrink-0"
              >
                <Heart
                  className={`w-5 h-5 ${
                    isSaved ? 'fill-neutral-950 text-neutral-950' : 'text-neutral-900'
                  }`}
                />
              </button>
            </div>

            {/* Delivery & Returns Box */}
            <div className="border border-neutral-200 p-4 space-y-3 text-xs text-neutral-800">
              <div className="flex items-start gap-3">
                <Truck className="w-4 h-4 text-neutral-900 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-medium">Free delivery on qualifying orders.</p>
                  <button
                    type="button"
                    onClick={() => setPolicyOpen(true)}
                    className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-neutral-950"
                  >
                    View our Delivery & Returns Policy
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>
              {product.shippingRestriction && (
                <div className="pt-2.5 border-t border-neutral-200">
                  <button
                    type="button"
                    onClick={() => setPolicyOpen(true)}
                    className="text-neutral-600 underline underline-offset-4 hover:text-neutral-950"
                  >
                    {product.shippingRestriction}
                  </button>
                </div>
              )}
            </div>

            {/* Accordions: Size & Fit, Product Details, Look After Me, About Me */}
            <div className="border-t border-neutral-200 divide-y divide-neutral-200">
              {[
                {
                  id: 'size',
                  label: 'Size & Fit',
                  content: (
                    <ul className="list-disc pl-4 space-y-1">
                      {product.sizeAndFit.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ),
                },
                {
                  id: 'details',
                  label: 'Product Details',
                  content: (
                    <ul className="list-disc pl-4 space-y-1">
                      {product.productDetails.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                      <li>Product code: {product.id}</li>
                    </ul>
                  ),
                },
                {
                  id: 'care',
                  label: 'Look After Me',
                  content: <p>{product.care}</p>,
                },
                {
                  id: 'about',
                  label: 'About Me',
                  content: (
                    <div className="space-y-1.5">
                      <p>{product.aboutMe}</p>
                      <p className="font-medium text-neutral-900">{product.composition}</p>
                    </div>
                  ),
                },
              ].map((acc) => {
                const isOpen = openSection === acc.id;
                return (
                  <div key={acc.id}>
                    <button
                      type="button"
                      onClick={() => setOpenSection(isOpen ? null : acc.id)}
                      aria-expanded={isOpen}
                      className="w-full py-4 flex items-center justify-between text-sm font-bold text-neutral-950 hover:text-neutral-700 transition-colors"
                    >
                      <span>{acc.label}</span>
                      {isOpen ? (
                        <Minus className="w-4 h-4 stroke-[2]" />
                      ) : (
                        <Plus className="w-4 h-4 stroke-[2]" />
                      )}
                    </button>
                    {isOpen && (
                      <div className="pb-4 text-xs text-neutral-700 leading-relaxed">
                        {acc.content}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Buy the Look Section */}
      {lookProducts.length > 0 && (
        <section
          id="buy-the-look-section"
          className="border-t border-neutral-200 bg-neutral-50 py-14"
        >
          <div className={widthClass}>
            <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-8">
              Buy the look
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {lookProducts.map((item) => (
                <ProductCard
                  key={item.id}
                  product={item}
                  currency={settings.currency}
                  showLowStockBadges={showLowStockBadges}
                  lowStockThreshold={lowStockThreshold}
                  isSaved={savedIds.includes(item.id)}
                  onToggleSave={onToggleSave}
                  onSelect={onSelectProduct}
                  onQuickAdd={(p, size) => onAddToBag(p, size, p.colourways[0])}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Customer Reviews Section */}
      <section id="reviews-section" className="border-t border-neutral-200 bg-white py-14">
        <div className={widthClass}>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                Reviews
              </h2>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-3xl font-extrabold tabular-nums text-neutral-950">
                  {displayedRating.toFixed(1)}
                </span>
                <div>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-4 h-4 ${
                          star <= Math.round(displayedRating)
                            ? 'fill-neutral-950 text-neutral-950'
                            : 'text-neutral-300'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                    Based on {displayedReviewCount} {displayedReviewCount === 1 ? 'review' : 'reviews'}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReviewFormOpen((o) => !o)}
              className="h-10 px-5 border border-neutral-950 text-xs font-extrabold uppercase tracking-[0.06em] hover:bg-neutral-950 hover:text-white transition-colors self-start sm:self-auto"
            >
              {reviewFormOpen ? 'Cancel review' : 'Write a review'}
            </button>
          </div>

          {reviewFormOpen && (
            <form
              onSubmit={handleReviewSubmit}
              className="mb-10 p-6 bg-neutral-50 border border-neutral-200 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl"
            >
              <label className="block">
                <span className="text-xs font-bold uppercase text-neutral-800">Your name</span>
                <input
                  required
                  type="text"
                  value={revAuthor}
                  onChange={(e) => setRevAuthor(e.target.value)}
                  placeholder="Jordan L."
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold uppercase text-neutral-800">Rating</span>
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(Number(e.target.value))}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
                >
                  <option value={5}>5 stars — Loved it</option>
                  <option value={4}>4 stars — Good</option>
                  <option value={3}>3 stars — Average</option>
                  <option value={2}>2 stars — Below average</option>
                  <option value={1}>1 star — Poor</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-bold uppercase text-neutral-800">Headline</span>
                <input
                  type="text"
                  value={revTitle}
                  onChange={(e) => setRevTitle(e.target.value)}
                  placeholder="Great oversized fit"
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold uppercase text-neutral-800">Fit feedback</span>
                <select
                  value={revFit}
                  onChange={(e) => setRevFit(e.target.value as ReviewItem['fitFeedback'])}
                  className="mt-1 w-full h-10 px-3 border border-neutral-300 bg-white text-sm"
                >
                  <option value="Runs small">Runs small</option>
                  <option value="True to size">True to size</option>
                  <option value="Runs large">Runs large</option>
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-bold uppercase text-neutral-800">Review</span>
                <textarea
                  required
                  rows={3}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Share thoughts on fabric weight, drape, and sizing..."
                  className="mt-1 w-full p-3 border border-neutral-300 bg-white text-sm"
                />
              </label>

              <button
                type="submit"
                className="sm:col-span-2 h-11 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em] transition-colors"
              >
                Submit review
              </button>
            </form>
          )}

          {allReviews.length === 0 ? (
            <p className="text-sm text-neutral-600">
              No written reviews yet for this style. Be the first to leave feedback.
            </p>
          ) : (
            <div className="divide-y divide-neutral-200 max-w-3xl">
              {allReviews.map((review) => (
                <article key={review.id} className="py-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= review.rating
                                ? 'fill-neutral-950 text-neutral-950'
                                : 'text-neutral-300'
                            }`}
                          />
                        ))}
                      </span>
                      <span className="text-xs font-bold text-neutral-950">{review.title}</span>
                    </div>
                    <span className="text-xs text-neutral-500">{review.date}</span>
                  </div>
                  <p className="mt-2 text-sm text-neutral-700 leading-relaxed">{review.comment}</p>
                  <p className="mt-2 text-xs text-neutral-500">
                    {review.author}
                    {review.verified && (
                      <>
                        <span className="mx-1.5">·</span>
                        Verified buyer
                      </>
                    )}
                    <span className="mx-1.5">·</span>
                    Fit: <span className="font-medium text-neutral-700">{review.fitFeedback}</span>
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* You Might Also Like */}
      <section className="border-t border-neutral-200 bg-white py-14">
        <div className={widthClass}>
          <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-8">
            You might also like
          </h2>
          <div
            className={`grid grid-cols-2 ${
              recCols === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
            } gap-5 sm:gap-6`}
          >
            {relatedProducts.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                isSaved={savedIds.includes(item.id)}
                onToggleSave={onToggleSave}
                onSelect={onSelectProduct}
                onQuickAdd={(p, size) => onAddToBag(p, size, p.colourways[0])}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <section className="border-t border-neutral-200 bg-neutral-50 py-14">
          <div className={widthClass}>
            <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-8">
              Recently viewed
            </h2>
            <div
              className={`grid grid-cols-2 ${
                recCols === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
              } gap-5 sm:gap-6`}
            >
              {recentlyViewed.map((item) => (
                <ProductCard
                  key={item.id}
                  product={item}
                  isSaved={savedIds.includes(item.id)}
                  onToggleSave={onToggleSave}
                  onSelect={onSelectProduct}
                  onQuickAdd={(p, size) => onAddToBag(p, size, p.colourways[0])}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Video Reel Modal */}
      {videoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product runway preview"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 anim-backdrop"
          onClick={() => setVideoOpen(false)}
        >
          <div
            className="relative w-full max-w-md bg-neutral-950 text-white overflow-hidden anim-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setVideoOpen(false)}
              aria-label="Close video preview"
              className="absolute top-3 right-3 z-20 w-9 h-9 bg-black/60 hover:bg-black text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="relative aspect-[3/4] overflow-hidden">
              <ProductVideoPlayer
                videoUrl={product.videoUrl}
                poster={selectedColour.image}
                title={product.title}
                autoplay
                startSec={product.videoStartSec ?? 0}
                endSec={product.videoEndSec ?? (settings.videoMaxDurationSec ?? 7)}
                maxDurationSec={settings.videoMaxDurationSec ?? 7}
              />
            </div>
          </div>
        </div>
      )}

      {/* Fit Assistant Modal */}
      {fitModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fit Assistant"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 anim-backdrop"
          onClick={() => setFitModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white p-6 space-y-5 relative anim-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setFitModalOpen(false)}
              aria-label="Close Fit Assistant"
              className="absolute top-4 right-4 p-1 text-neutral-500 hover:text-neutral-950"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h3 className="text-lg font-extrabold text-neutral-950">Fit Assistant</h3>
              <p className="text-xs text-neutral-600 mt-1">
                Get a size recommendation for {product.brand}.
              </p>
            </div>
            <label className="block">
              <span className="text-xs font-bold uppercase text-neutral-900">
                Height: {heightCm} cm
              </span>
              <input
                type="range"
                min={150}
                max={198}
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="w-full mt-2 accent-neutral-950"
              />
            </label>
            <div>
              <span className="text-xs font-bold uppercase text-neutral-900 block mb-2">
                Preferred fit
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['slim', 'regular', 'oversized'] as const).map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => setFitPref(pref)}
                    className={`py-2 text-xs font-bold uppercase border ${
                      fitPref === pref
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'border-neutral-300 text-neutral-700'
                    }`}
                  >
                    {pref}
                  </button>
                ))}
              </div>
            </div>
            <div className="p-4 bg-neutral-100 text-center">
              <p className="text-xs text-neutral-600">We recommend size</p>
              <p className="text-xl font-extrabold text-neutral-950 mt-1">{recommendedSize}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedSize(recommendedSize);
                setFitModalOpen(false);
              }}
              className="w-full h-11 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.06em]"
            >
              Select {recommendedSize}
            </button>
          </div>
        </div>
      )}

      {/* Delivery Policy Modal */}
      {policyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delivery and Returns Policy"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setPolicyOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white p-6 space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPolicyOpen(false)}
              aria-label="Close delivery policy"
              className="absolute top-4 right-4 p-1 text-neutral-500 hover:text-neutral-950"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-extrabold text-neutral-950">Delivery & Returns</h3>
            <ul className="space-y-2.5 text-sm text-neutral-700">
              <li>
                <span className="font-bold text-neutral-950">Standard delivery:</span> Free on orders over {formatMoney(settings.freeDeliveryThreshold, settings.currency)} ({formatMoney(settings.standardShippingFee, settings.currency)} under {formatMoney(settings.freeDeliveryThreshold, settings.currency)}). Estimated 3–5 working days.
              </li>
              <li>
                <span className="font-bold text-neutral-950">Express next-day:</span> {formatMoney(settings.expressShippingFee ?? 9.95, settings.currency)} when ordered before 8pm.
              </li>
              <li>
                <span className="font-bold text-neutral-950">Returns:</span> Free 28-day returns on all unworn items with tags attached.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Share & Social Preview Modal */}
      {shareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share product"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white p-6 space-y-4 relative shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShareOpen(false)}
              aria-label="Close share dialog"
              className="absolute top-4 right-4 p-1 text-neutral-500 hover:text-neutral-950"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h3 className="text-base font-extrabold uppercase tracking-[0.05em] text-neutral-950">
                Share &amp; Link Preview
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                How this product previews on WhatsApp, Instagram &amp; Google.
              </p>
            </div>

            {/* Live Social Card Preview */}
            <div className="border border-neutral-200 bg-[#f4f4f4] overflow-hidden">
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#f2f2f2]">
                <SmartImage
                  crop={selectedColour.image}
                  alt={product.title}
                  className="w-full h-full"
                />
              </div>
              <div className="p-3 bg-white space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#018849]">
                  {settings.storeName} · {product.brand}
                </p>
                <p className="text-sm font-extrabold text-neutral-950 leading-snug line-clamp-1">
                  {product.title}
                </p>
                <p className="text-xs text-neutral-600 line-clamp-1">
                  {formatMoney(product.price, settings.currency)} · {selectedColour.name} ·{' '}
                  {isOutOfStock ? 'Out of stock' : 'In stock'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  try {
                    navigator.clipboard.writeText(shareUrl);
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 2000);
                  } catch {}
                }}
                className="h-10 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-extrabold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-1.5"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Link copied' : 'Copy link'}
              </button>
              <a
                href={buildWhatsAppUrl(
                  undefined,
                  `Check out ${product.title} (${formatMoney(product.price, settings.currency)}) on ${settings.storeName}: ${shareUrl}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3 bg-[#018849] hover:bg-[#006d3a] text-white text-xs font-extrabold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
      {/* Sticky mobile Add-to-Bag bar */}
      {settings.enableStickyMobileAddToBag !== false && showStickyMobileBar && (
        <div
          className="md:hidden fixed inset-x-0 bottom-0 z-[90] bg-white/95 backdrop-blur border-t border-neutral-200 shadow-[0_-6px_24px_rgba(0,0,0,0.08)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3"
          role="region"
          aria-label="Quick add to bag"
        >
          <div className="w-11 h-14 bg-[#f2f2f2] shrink-0 overflow-hidden">
            <SmartImage crop={selectedColour.image} alt={product.alt} className="w-full h-full" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-neutral-950 truncate">{product.title}</p>
            <p className="text-xs font-extrabold text-neutral-900 tabular-nums">
              {formatMoney(product.price, settings.currency)}
              <span className="ml-1.5 text-[11px] font-medium text-neutral-500">
                · {selectedSize.split(' - ')[0]}
              </span>
            </p>
          </div>
          {isOutOfStock ? (
            <button
              type="button"
              onClick={() => {
                mainCtaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setRestockEmailOpen(true);
              }}
              className="h-11 px-4 bg-neutral-950 text-white text-[11px] font-extrabold uppercase tracking-[0.06em] shrink-0 whitespace-nowrap"
            >
              Notify me
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAddToBag(product, selectedSize, selectedColour)}
              className="h-11 px-5 bg-[#018849] hover:bg-[#006d3a] text-white text-[11px] font-extrabold uppercase tracking-[0.06em] shrink-0 whitespace-nowrap"
            >
              Add to bag
            </button>
          )}
        </div>
      )}
    </div>
  );
}
