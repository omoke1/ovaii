import type { Product } from '../types';
import { getVariantStock } from './inventory';

export interface ComplementaryMatch {
  product: Product;
  reason: string;
  suggestedSize: string;
  anchorTitle: string;
}

type GarmentBucket =
  | 'tops'
  | 'bottoms'
  | 'outerwear'
  | 'tailoring'
  | 'dresses'
  | 'footwear'
  | 'accessories'
  | 'other';

function classifyBucket(category: string, title: string): GarmentBucket {
  const hay = `${category} ${title}`.toLowerCase();
  if (/dress|gown|slip midi|jumpsuit|romper/.test(hay)) return 'dresses';
  if (/shoe|sneaker|trainer|boot|sandal|heel|loafer|derby|footwear/.test(hay)) return 'footwear';
  if (/bag|belt|hat|scarf|sunglass|jewel|watch|accessor/.test(hay)) return 'accessories';
  if (/trouser|jean|denim|pant|cargo|short|skirt|jogger/.test(hay)) return 'bottoms';
  if (/coat|trench|jacket|bomber|parka|puffer|outerwear/.test(hay)) return 'outerwear';
  if (/blazer|suit|tailor|waistcoat/.test(hay)) return 'tailoring';
  if (/tee|t-shirt|shirt|top|blouse|hoodie|knit|sweater|turtleneck|cardigan|polo/.test(hay)) {
    return 'tops';
  }
  return 'other';
}

const COMPLEMENT_PRIORITY: Record<GarmentBucket, GarmentBucket[]> = {
  tops: ['bottoms', 'tailoring', 'outerwear', 'footwear', 'accessories'],
  bottoms: ['tops', 'outerwear', 'tailoring', 'footwear', 'accessories'],
  outerwear: ['tops', 'bottoms', 'dresses', 'footwear', 'accessories'],
  tailoring: ['tops', 'bottoms', 'footwear', 'accessories', 'outerwear'],
  dresses: ['outerwear', 'footwear', 'accessories', 'tailoring'],
  footwear: ['bottoms', 'tops', 'dresses', 'outerwear', 'accessories'],
  accessories: ['dresses', 'outerwear', 'tops', 'tailoring', 'bottoms'],
  other: ['bottoms', 'tops', 'footwear', 'outerwear', 'accessories'],
};

const NEUTRAL_COLOR_RX = /black|white|ivory|cream|stone|beige|camel|grey|charcoal|espresso|navy|indigo|slate|carbon/;

function shortenAnchorName(title: string): string {
  const words = title.replace(/^ovaii design\s+/i, '').split(/\s+/);
  return words.slice(0, 3).join(' ');
}

function normalizeSizeToken(size: string): string {
  return size.split(' - ')[0].trim().toUpperCase();
}

function pickBestMatchingSize(candidate: Product, anchorSizes: string[]): { size: string; matched: boolean } {
  const primaryCw = candidate.colourways[0]?.id ?? '';
  const inStockSizes = candidate.sizes.filter((sz) => getVariantStock(candidate, primaryCw, sz) > 0);
  const pool = inStockSizes.length > 0 ? inStockSizes : candidate.sizes;

  const anchorTokens = anchorSizes.map(normalizeSizeToken).filter(Boolean);
  for (const token of anchorTokens) {
    const exact = pool.find((sz) => normalizeSizeToken(sz) === token);
    if (exact) return { size: exact, matched: true };
  }

  // Fallback middle/first available size
  return { size: pool[Math.min(1, pool.length - 1)] ?? pool[0] ?? 'M', matched: false };
}

export function getComplementaryMatches({
  anchorProducts,
  allProducts,
  excludeIds = [],
  anchorSizes = [],
  limit = 4,
}: {
  anchorProducts: Product[];
  allProducts: Product[];
  excludeIds?: string[];
  anchorSizes?: string[];
  limit?: number;
}): ComplementaryMatch[] {
  if (anchorProducts.length === 0) return [];

  const excluded = new Set<string>([
    ...excludeIds,
    ...anchorProducts.map((p) => p.id),
  ]);

  const activeCandidates = allProducts.filter(
    (p) =>
      !excluded.has(p.id) &&
      (p.status ?? 'Published') === 'Published' &&
      p.stock > 0
  );
  if (activeCandidates.length === 0) return [];

  const results: ComplementaryMatch[] = [];
  const usedIds = new Set<string>();

  // 1. Honor admin-pinned "Fits With" selections first
  for (const anchor of anchorProducts) {
    for (const pinnedId of anchor.pairProductIds ?? []) {
      if (results.length >= limit) break;
      if (excluded.has(pinnedId) || usedIds.has(pinnedId)) continue;
      const cand = activeCandidates.find((p) => p.id === pinnedId);
      if (!cand) continue;
      const { size } = pickBestMatchingSize(cand, anchorSizes.length > 0 ? anchorSizes : anchor.sizes);
      usedIds.add(cand.id);
      results.push({
        product: cand,
        reason: `Curated to fit ${shortenAnchorName(anchor.title)}`,
        suggestedSize: size,
        anchorTitle: anchor.title,
      });
    }
  }

  if (results.length >= limit) return results.slice(0, limit);

  // 2. Score cross-category complementary fits across all anchors
  const anchorBuckets = new Set(anchorProducts.map((a) => classifyBucket(a.category, a.title)));
  const anchorCategories = new Set(anchorProducts.map((a) => a.category.toLowerCase()));

  const scored: Array<{
    cand: Product;
    score: number;
    anchor: Product;
    size: string;
    sizeMatched: boolean;
  }> = [];

  for (const cand of activeCandidates) {
    if (usedIds.has(cand.id)) continue;
    const candBucket = classifyBucket(cand.category, cand.title);
    const candCatLower = cand.category.toLowerCase();

    // Never suggest the exact same garment category/bucket as what they added
    if (anchorBuckets.has(candBucket) && candBucket !== 'other') continue;
    if (anchorCategories.has(candCatLower)) continue;

    let bestScore = -999;
    let bestAnchor = anchorProducts[0];

    for (const anchor of anchorProducts) {
      const aBucket = classifyBucket(anchor.category, anchor.title);
      const priorityList = COMPLEMENT_PRIORITY[aBucket] ?? COMPLEMENT_PRIORITY.other;
      const priorityIdx = priorityList.indexOf(candBucket);
      if (priorityIdx === -1) continue;

      let s = 40 - priorityIdx * 7;
      if (cand.department === anchor.department) s += 26;
      if (cand.fit === anchor.fit) s += 6;

      const candColor = cand.color.toLowerCase();
      const anchorColor = anchor.color.toLowerCase();
      if (NEUTRAL_COLOR_RX.test(candColor) || NEUTRAL_COLOR_RX.test(anchorColor)) {
        s += 10;
      }

      if (s > bestScore) {
        bestScore = s;
        bestAnchor = anchor;
      }
    }

    if (bestScore > 0) {
      const { size, matched } = pickBestMatchingSize(
        cand,
        anchorSizes.length > 0 ? anchorSizes : bestAnchor.sizes
      );
      if (matched) bestScore += 8;
      scored.push({ cand, score: bestScore, anchor: bestAnchor, size, sizeMatched: matched });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  // Encourage variety across complementary categories (e.g. trousers + footwear + jacket rather than 4 trousers)
  const bucketCounts = new Map<GarmentBucket, number>();
  for (const item of scored) {
    if (results.length >= limit) break;
    const b = classifyBucket(item.cand.category, item.cand.title);
    const count = bucketCounts.get(b) ?? 0;
    if (count >= 2 && scored.length > limit) continue;

    bucketCounts.set(b, count + 1);
    usedIds.add(item.cand.id);
    results.push({
      product: item.cand,
      reason: item.sizeMatched
        ? `Fits ${shortenAnchorName(item.anchor.title)} · Size ${normalizeSizeToken(item.size)}`
        : `Fits with ${shortenAnchorName(item.anchor.title)}`,
      suggestedSize: item.size,
      anchorTitle: item.anchor.title,
    });
  }

  return results.slice(0, limit);
}
