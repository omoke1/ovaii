import type { BlogPost, Product, RoutePath, StorePageRecord, StoreSettings } from '../types';
import { getTotalVariantStock } from './inventory';
import { resolveExchangeRate } from './layout';

const JSON_LD_ID = 'ovaii-dynamic-jsonld';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string): void {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function toAbsoluteUrl(src: string): string {
  if (/^https?:\/\//i.test(src) || src.startsWith('data:')) return src;
  try {
    return `${window.location.origin}${src.startsWith('/') ? '' : '/'}${src}`;
  } catch {
    return src;
  }
}

function setJsonLd(payload: Record<string, unknown>): void {
  let script = document.getElementById(JSON_LD_ID) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = JSON_LD_ID;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function applyRouteSeo({
  route,
  product,
  blogPost,
  customPage,
  settings,
}: {
  route: RoutePath;
  product?: Product | null;
  blogPost?: BlogPost | null;
  customPage?: StorePageRecord | null;
  settings: StoreSettings;
}): void {
  const storeName = settings.storeName || 'OVAII';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const canonicalUrl = `${origin}${pathname}`;
  const defaultImage = toAbsoluteUrl('/assets/products/sneaker_adidas_falcon.jpg');

  if (route === 'product' && product) {
    const title = `${product.title} | ${storeName}`;
    const desc = `${product.description} Shop ${product.brand} in ${product.color} at ${storeName}. Free standard delivery on qualifying orders.`.slice(0, 160);
    const image = toAbsoluteUrl(product.image.src);
    const totalStock = getTotalVariantStock(product);
    const fxRate = resolveExchangeRate(settings.currency, settings.exchangeRates);
    const displayPrice =
      settings.currency === 'NGN'
        ? Math.round(product.price * fxRate).toFixed(0)
        : (product.price * fxRate).toFixed(2);

    document.title = title;
    upsertMeta('name', 'description', desc);
    upsertMeta('property', 'og:type', 'product');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', desc);
    upsertMeta('property', 'og:image', image);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:site_name', storeName);
    upsertMeta('property', 'product:price:amount', displayPrice);
    upsertMeta('property', 'product:price:currency', settings.currency);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', desc);
    upsertMeta('name', 'twitter:image', image);
    upsertCanonical(canonicalUrl);

    setJsonLd({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      image: product.gallery.map((g) => toAbsoluteUrl(g.src)),
      description: product.description,
      sku: product.sku ?? product.id,
      brand: {
        '@type': 'Brand',
        name: product.brand,
      },
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        priceCurrency: settings.currency,
        price: displayPrice,
        availability:
          totalStock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: 'https://schema.org/NewCondition',
      },
      ...(product.reviewCount > 0
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: product.rating.toFixed(1),
              reviewCount: product.reviewCount,
            },
          }
        : {}),
    });
    return;
  }

  if (route === 'blog' && blogPost) {
    const title = (blogPost.metaTitle || `${blogPost.title} | ${storeName} Journal`).slice(0, 68);
    const desc = (blogPost.metaDescription || blogPost.excerpt).slice(0, 160);
    const image = toAbsoluteUrl(blogPost.coverImage || '/assets/products/skater_tee_black.jpg');

    document.title = title;
    upsertMeta('name', 'description', desc);
    upsertMeta('name', 'keywords', [blogPost.focusKeyword, ...blogPost.tags].filter(Boolean).join(', '));
    upsertMeta('property', 'og:type', 'article');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', desc);
    upsertMeta('property', 'og:image', image);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:site_name', storeName);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', desc);
    upsertMeta('name', 'twitter:image', image);
    upsertCanonical(canonicalUrl);

    setJsonLd({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: blogPost.title,
      description: desc,
      image: [image],
      articleSection: blogPost.category,
      keywords: [blogPost.focusKeyword, ...blogPost.tags].filter(Boolean).join(', '),
      author: {
        '@type': 'Person',
        name: blogPost.author,
      },
      publisher: {
        '@type': 'Organization',
        name: storeName,
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
    });
    return;
  }

  if ((route === 'page' || route === 'faq' || route === 'delivery' || route === 'privacy' || route === 'terms') && customPage) {
    const title = `${customPage.title} | ${storeName}`;
    const desc = (customPage.metaDescription || customPage.bodyParagraphs[0] || `${customPage.title} at ${storeName}.`).slice(0, 160);
    document.title = title;
    upsertMeta('name', 'description', desc);
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', desc);
    upsertMeta('property', 'og:image', defaultImage);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:site_name', storeName);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', desc);
    upsertMeta('name', 'twitter:image', defaultImage);
    upsertCanonical(canonicalUrl);

    setJsonLd({
      '@context': 'https://schema.org',
      '@type': customPage.faqs && customPage.faqs.length > 0 ? 'FAQPage' : 'WebPage',
      name: title,
      url: canonicalUrl,
      description: desc,
      ...(customPage.faqs && customPage.faqs.length > 0
        ? {
            mainEntity: customPage.faqs.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: {
                '@type': 'Answer',
                text: f.a,
              },
            })),
          }
        : {}),
    });
    return;
  }

  const routeMeta: Partial<Record<RoutePath, { title: string; desc: string }>> = {
    home: {
      title: `${storeName} — UK African & Contemporary Fashion`,
      desc: `London-based fashion house rooted in African contemporary style and global wardrobes—tailoring, outerwear, dresses, footwear, and tracked UK & worldwide delivery at ${storeName}.`,
    },
    women: {
      title: `Women's Fashion & New Season Edit | ${storeName}`,
      desc: `Explore women's outerwear, tailoring, satin dresses, knitwear, and footwear at ${storeName}. Fast delivery and easy returns.`,
    },
    men: {
      title: `Men's Fashion, Outerwear & Trainers | ${storeName}`,
      desc: `Shop men's wool overcoats, hoodies, tailoring, denim, and latest trainer drops at ${storeName}.`,
    },
    new: {
      title: `New In — Latest Drops | ${storeName}`,
      desc: `Browse the newest arrivals across Women's and Men's fashion just landed on ${storeName}.`,
    },
    sale: {
      title: `Sale — Up to 30% Off | ${storeName}`,
      desc: `Save up to 30% on seasonal fashion, outerwear, and trainers. Use code ${settings.promoCode} at ${storeName}.`,
    },
    brands: {
      title: `Shop Brands Directory | ${storeName}`,
      desc: `Explore curated fashion labels and studio essentials available at ${storeName}.`,
    },
    collections: {
      title: `Featured Collections & Edits | ${storeName}`,
      desc: `Browse curated seasonal edits and signature collections crafted for ${storeName}.`,
    },
    blog: {
      title: `${storeName} Journal — Style Guides, Trend Reports & Fit Tips`,
      desc: `Read fashion style guides, outerwear edits, fit advice, and brand spotlights from ${storeName}.`,
    },
    faq: {
      title: `FAQs & Customer Help | ${storeName}`,
      desc: `Find answers on sizing, delivery times, tracking, returns, and payments at ${storeName}.`,
    },
    delivery: {
      title: `Delivery & Returns Policy | ${storeName}`,
      desc: `Learn about standard, express worldwide shipping, and 28-day hassle-free returns at ${storeName}.`,
    },
    privacy: {
      title: `Privacy & Cookies Policy | ${storeName}`,
      desc: `Understand how ${storeName} protects your personal details, orders, and preferences.`,
    },
    terms: {
      title: `Terms & Conditions | ${storeName}`,
      desc: `Review the storefront terms, pricing policy, and order conditions for ${storeName}.`,
    },
    track: {
      title: `Track Your Order | ${storeName}`,
      desc: `Check live delivery status and courier updates for your ${storeName} order.`,
    },
    saved: {
      title: `Saved Items & Wishlist | ${storeName}`,
      desc: `Keep track of your favourite fashion pieces and restock alerts at ${storeName}.`,
    },
    admin: {
      title: `Admin Portal | ${storeName}`,
      desc: `Private staff administration portal for ${storeName}.`,
    },
    docs: {
      title: `Owner Handover Docs | ${storeName}`,
      desc: `Private owner and team documentation for ${storeName}.`,
    },
  };

  const isPrivateRoute = route === 'admin' || route === 'docs';
  const meta = routeMeta[route] ?? routeMeta.home!;
  document.title = meta.title;
  upsertMeta('name', 'robots', isPrivateRoute ? 'noindex, nofollow' : 'index, follow');
  upsertMeta('name', 'description', meta.desc);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.desc);
  upsertMeta('property', 'og:image', defaultImage);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:site_name', storeName);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.desc);
  upsertMeta('name', 'twitter:image', defaultImage);
  upsertCanonical(canonicalUrl);

  if (isPrivateRoute) {
    document.getElementById(JSON_LD_ID)?.remove();
    return;
  }

  setJsonLd({
    '@context': 'https://schema.org',
    '@type':
      route === 'faq'
        ? 'FAQPage'
        : route === 'collections'
          ? 'CollectionPage'
          : route === 'blog'
            ? 'Blog'
            : 'WebSite',
    name: meta.title,
    url: canonicalUrl,
    description: meta.desc,
    ...(route === 'home'
      ? {
          potentialAction: {
            '@type': 'SearchAction',
            target: `${origin}/?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        }
      : {}),
  });
}

