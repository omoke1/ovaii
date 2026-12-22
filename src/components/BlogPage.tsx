import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Search,
  Share2,
  Tag,
} from 'lucide-react';
import type { BlogCategory, BlogPost, Product, RoutePath, StoreSettings } from '../types';
import { DEFAULT_BLOG_CATEGORIES, isPostVisibleOnStorefront } from '../data/cmsSeeds';
import { ProductCard } from './ProductCard';
import { SmartImage } from './SmartImage';

interface BlogPageProps {
  posts: BlogPost[];
  categories?: string[];
  activeSlug: string | null;
  products: Product[];
  settings: StoreSettings;
  savedIds: string[];
  onSelectPost: (slug: string | null) => void;
  onToggleSave: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
  onNavigate: (route: RoutePath) => void;
}

function renderArticleBlocks(content: string) {
  const blocks = content
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, idx) => {
    if (block.startsWith('## ')) {
      return (
        <h2
          key={idx}
          className="text-lg sm:text-xl font-extrabold tracking-[-0.02em] text-neutral-950 pt-4"
        >
          {block.replace(/^##\s+/, '')}
        </h2>
      );
    }

    const lines = block.split('\n').map((l) => l.trim());
    if (lines.every((l) => l.startsWith('- '))) {
      return (
        <ul key={idx} className="space-y-2 pl-5 list-disc text-sm sm:text-[15px] text-neutral-700 leading-relaxed">
          {lines.map((line, i) => {
            const clean = line.replace(/^-\s+/, '');
            const colonIdx = clean.indexOf(':');
            if (colonIdx > 0 && colonIdx < 36) {
              return (
                <li key={i}>
                  <strong className="text-neutral-950">{clean.slice(0, colonIdx)}:</strong>
                  {clean.slice(colonIdx + 1)}
                </li>
              );
            }
            return <li key={i}>{clean}</li>;
          })}
        </ul>
      );
    }

    return (
      <p key={idx} className="text-sm sm:text-[15px] text-neutral-700 leading-[1.75]">
        {block}
      </p>
    );
  });
}

export function BlogPage({
  posts,
  categories = DEFAULT_BLOG_CATEGORIES,
  activeSlug,
  products,
  settings,
  savedIds,
  onSelectPost,
  onToggleSave,
  onSelectProduct,
  onQuickAdd,
  onNavigate,
}: BlogPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | BlogCategory>('All');
  const [query, setQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const publishedPosts = useMemo(
    () => posts.filter((p) => isPostVisibleOnStorefront(p)),
    [posts]
  );

  const categoryTabs = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    [...categories, ...publishedPosts.map((p) => p.category)].forEach((raw) => {
      const clean = raw.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    });
    return ['All', ...list];
  }, [categories, publishedPosts]);

  const activePost = useMemo(
    () => (activeSlug ? publishedPosts.find((p) => p.slug === activeSlug) ?? null : null),
    [publishedPosts, activeSlug]
  );

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publishedPosts.filter((post) => {
      const catOk = selectedCategory === 'All' || post.category === selectedCategory;
      const qOk =
        !q ||
        `${post.title} ${post.excerpt} ${post.focusKeyword} ${post.tags.join(' ')}`
          .toLowerCase()
          .includes(q);
      return catOk && qOk;
    });
  }, [publishedPosts, selectedCategory, query]);

  const heroPost = useMemo(
    () => filteredPosts.find((p) => p.featured) ?? filteredPosts[0] ?? null,
    [filteredPosts]
  );

  const gridPosts = useMemo(
    () => (heroPost ? filteredPosts.filter((p) => p.id !== heroPost.id) : filteredPosts),
    [filteredPosts, heroPost]
  );

  const handleShare = () => {
    try {
      navigator.clipboard.writeText(window.location.href);
    } catch {}
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  /* ==================== SINGLE SEO ARTICLE VIEW ==================== */
  if (activePost) {
    const safeProducts = Array.isArray(products) ? products : [];
    const linkedProducts = (Array.isArray(activePost.linkedProductIds) ? activePost.linkedProductIds : [])
      .map((id) => safeProducts.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    const relatedPosts = publishedPosts
      .filter((p) => p.id !== activePost.id)
      .slice(0, 3);

    return (
      <article className="bg-white min-h-[75vh]">
        {/* Editorial Breadcrumb Bar */}
        <div className="bg-[#f4f4f4] border-b border-neutral-200 py-3 px-4 sm:px-6 lg:px-8">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-600">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 truncate">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="hover:text-neutral-950 hover:underline"
              >
                Home
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={() => onSelectPost(null)}
                className="hover:text-neutral-950 hover:underline"
              >
                {settings.storeName} Journal
              </button>
              <span>/</span>
              <span className="text-neutral-950 font-semibold truncate">{activePost.title}</span>
            </nav>

            <button
              type="button"
              onClick={() => onSelectPost(null)}
              className="inline-flex items-center gap-1.5 font-bold text-neutral-950 hover:underline shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All stories
            </button>
          </div>
        </div>

        {/* Article Header & Hero Image */}
        <header className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-8 space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="px-2.5 py-1 bg-neutral-950 text-white text-[10px] font-extrabold uppercase tracking-[0.06em]">
              {activePost.category}
            </span>
            <span className="inline-flex items-center gap-1 text-neutral-500 font-semibold">
              <Clock className="w-3.5 h-3.5" />
              {activePost.readTimeMinutes} min read
            </span>
            <span className="text-neutral-400">·</span>
            <span className="text-neutral-600 font-medium">{activePost.publishedAt}</span>
          </div>

          <h1 className="text-2xl sm:text-4xl lg:text-[42px] font-extrabold tracking-[-0.03em] text-neutral-950 leading-[1.1] text-balance">
            {activePost.title}
          </h1>

          <p className="text-base sm:text-lg text-neutral-600 leading-relaxed">
            {activePost.excerpt}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200 text-xs">
            <span className="font-bold text-neutral-900">By {activePost.author}</span>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-300 hover:border-neutral-950 font-bold text-neutral-900 transition-colors"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#018849]" /> : <Share2 className="w-3.5 h-3.5" />}
              {copiedLink ? 'Article link copied' : 'Share article'}
            </button>
          </div>
        </header>

        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="aspect-[16/9] bg-[#f2f2f2] overflow-hidden">
            <SmartImage
              crop={{ src: activePost.coverImage, objectPosition: '50% 25%' }}
              alt={activePost.title}
              className="w-full h-full"
            />
          </div>
        </div>

        {/* Structured Article Body */}
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-5">
          {renderArticleBlocks(activePost.content)}

          {activePost.tags.length > 0 && (
            <div className="pt-6 border-t border-neutral-200 flex flex-wrap items-center gap-2">
              <Tag className="w-3.5 h-3.5 text-neutral-400" />
              {activePost.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 bg-[#f4f4f4] border border-neutral-200 text-[11px] font-semibold text-neutral-700"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Optional Linked Collection Callout Banner */}
        {activePost.featuredCollectionName && (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 pb-8">
            <div className="border border-neutral-950 bg-neutral-950 text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#56e39f]">
                  Featured Collection
                </p>
                <p className="text-base sm:text-lg font-extrabold mt-0.5">
                  Shop the {activePost.featuredCollectionName} Edit
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('collections')}
                className="h-9 px-4 bg-white text-neutral-950 text-xs font-extrabold uppercase tracking-[0.05em] inline-flex items-center gap-1.5 hover:bg-neutral-200 transition-colors"
              >
                Explore collection
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Shop the Story Conversion Grid */}
        {linkedProducts.length > 0 && (
          <section className="bg-[#f4f4f4] border-t border-b border-neutral-200 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#018849]">
                    Shop the story
                  </p>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-neutral-950 mt-0.5">
                    Featured pieces in this guide
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('women')}
                  className="text-xs font-bold underline underline-offset-4 text-neutral-800 hover:text-neutral-950"
                >
                  Browse full catalogue
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
                {linkedProducts.map((product) => (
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
          </section>
        )}

        {/* Related Stories */}
        {relatedPosts.length > 0 && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <h2 className="text-base font-extrabold uppercase tracking-[0.06em] text-neutral-950 mb-6">
              More from {settings.storeName} Journal
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {relatedPosts.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectPost(rel.slug)}
                  className="group text-left border border-neutral-200 bg-white overflow-hidden hover:border-neutral-950 transition-colors"
                >
                  <div className="aspect-[4/3] bg-[#f2f2f2] overflow-hidden">
                    <SmartImage
                      crop={{ src: rel.coverImage, objectPosition: '50% 25%' }}
                      alt={rel.title}
                      className="w-full h-full"
                      imgClassName="group-hover:scale-[1.03] transition-transform duration-500"
                    />
                  </div>
                  <div className="p-4 space-y-1.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#018849]">
                      {rel.category} · {rel.readTimeMinutes} min read
                    </p>
                    <p className="text-sm font-extrabold text-neutral-950 line-clamp-2 group-hover:underline">
                      {rel.title}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </article>
    );
  }

  /* ==================== BLOG INDEX VIEW ==================== */
  return (
    <div className="bg-white min-h-[75vh] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Editorial Header + Search */}
        <div className="border-b border-neutral-200 pb-7 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#018849] inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              {settings.storeName} Journal
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-neutral-950 mt-1">
              Style Guides, Trend Reports &amp; Fit Advice
            </h1>
            <p className="text-sm text-neutral-600 mt-1.5 max-w-2xl">
              Editorial lookbooks, seasonal outerwear guides, and sizing tips crafted to help you style pieces across our collections.
            </p>
          </div>
          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search articles, topics, brands..."
              className="w-full h-10 pl-9 pr-3 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-950"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {categoryTabs.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`h-9 px-4 text-xs font-extrabold uppercase tracking-[0.05em] border transition-colors ${
                selectedCategory === cat
                  ? 'bg-neutral-950 text-white border-neutral-950'
                  : 'bg-[#f4f4f4] text-neutral-700 border-neutral-200 hover:border-neutral-950'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {filteredPosts.length === 0 ? (
          <div className="py-16 text-center bg-[#f4f4f4] border border-neutral-200">
            <p className="text-base font-bold text-neutral-950">No matching stories yet</p>
            <p className="mt-1 text-xs text-neutral-600">
              Try a different keyword or publish new articles inside Admin → Blog &amp; SEO.
            </p>
          </div>
        ) : (
          <>
            {/* Featured Hero Post */}
            {heroPost && (
              <button
                type="button"
                onClick={() => onSelectPost(heroPost.slug)}
                className="group w-full grid grid-cols-1 lg:grid-cols-12 border border-neutral-200 bg-[#f8f8f8] text-left overflow-hidden hover:border-neutral-950 transition-colors"
              >
                <div className="lg:col-span-6 aspect-[16/10] lg:aspect-auto lg:min-h-[340px] bg-[#ececec] overflow-hidden">
                  <SmartImage
                    crop={{ src: heroPost.coverImage, objectPosition: '50% 25%' }}
                    alt={heroPost.title}
                    className="w-full h-full"
                    imgClassName="group-hover:scale-[1.03] transition-transform duration-500"
                  />
                </div>
                <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center items-start space-y-3">
                  <div className="flex items-center gap-2.5 text-[11px]">
                    <span className="px-2.5 py-0.5 bg-[#018849] text-white font-extrabold uppercase tracking-[0.06em]">
                      Featured Story
                    </span>
                    <span className="font-bold uppercase tracking-[0.06em] text-neutral-500">
                      {heroPost.category} · {heroPost.readTimeMinutes} min read
                    </span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.02em] text-neutral-950 group-hover:underline">
                    {heroPost.title}
                  </h2>
                  <p className="text-sm text-neutral-600 leading-relaxed line-clamp-3">
                    {heroPost.excerpt}
                  </p>
                  <span className="pt-2 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.06em] text-neutral-950">
                    Read full guide
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </span>
                </div>
              </button>
            )}

            {/* Editorial Grid */}
            {gridPosts.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {gridPosts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onSelectPost(post.slug)}
                    className="group text-left border border-neutral-200 bg-white flex flex-col overflow-hidden hover:border-neutral-950 transition-colors"
                  >
                    <div className="aspect-[4/3] bg-[#f2f2f2] overflow-hidden">
                      <SmartImage
                        crop={{ src: post.coverImage, objectPosition: '50% 25%' }}
                        alt={post.title}
                        className="w-full h-full"
                        imgClassName="group-hover:scale-[1.03] transition-transform duration-500"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#018849]">
                          {post.category} · {post.readTimeMinutes} min read
                        </p>
                        <h3 className="text-base font-extrabold text-neutral-950 leading-snug group-hover:underline">
                          {post.title}
                        </h3>
                        <p className="text-xs text-neutral-600 leading-relaxed line-clamp-3">
                          {post.excerpt}
                        </p>
                      </div>
                      <div className="pt-3 border-t border-neutral-100 flex items-center justify-between text-[11px] text-neutral-500">
                        <span>{post.publishedAt}</span>
                        <span className="font-bold text-neutral-950 inline-flex items-center gap-1">
                          Read
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
