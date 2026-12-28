import { GoogleGenAI } from '@google/genai';
import type { ImageSearchAttributes, Product } from '../src/types.ts';

function cleanApiKey(raw?: string): string {
  if (!raw) return '';
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

export function isGeminiConfigured(): boolean {
  return Boolean(cleanApiKey(process.env.GEMINI_API_KEY));
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = cleanApiKey(process.env.GEMINI_API_KEY);
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const IMAGE_SEARCH_SCHEMA = {
  type: 'object',
  properties: {
    department: {
      type: 'string',
      enum: ['women', 'men', 'unisex'],
      description: 'Best matching fashion department for the item shown.',
    },
    category: {
      type: 'string',
      description:
        'Fashion category such as Outerwear, Tailoring, Dresses, Tops & Knitwear, Trousers & Denim, Footwear, Accessories.',
    },
    productType: {
      type: 'string',
      description: 'Specific garment or accessory name (e.g. trench coat, slip dress, oversized hoodie, sneaker).',
    },
    primaryColors: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 3 dominant visible colors in lowercase (e.g. black, stone, olive, navy, white).',
    },
    style: {
      type: 'string',
      description: 'Short style descriptor (e.g. tailored, streetwear, minimalist, evening, athletic).',
    },
    keywords: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 8 concise search keywords describing silhouette, fabric, pattern, or occasion.',
    },
    summary: {
      type: 'string',
      description: 'One short plain-English description of the fashion item shown in the image.',
    },
  },
  required: [
    'department',
    'category',
    'productType',
    'primaryColors',
    'style',
    'keywords',
    'summary',
  ],
};

export async function analyzeProductSearchImage(
  base64Data: string,
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
): Promise<ImageSearchAttributes> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    store: false,
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: 'Analyze the main clothing item, footwear, or fashion accessory in this photo so a fashion storefront can search its catalog for visually similar products. Return concise, accurate attributes matching the JSON schema. If multiple items appear, focus on the most prominent piece.',
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: IMAGE_SEARCH_SCHEMA,
    },
  });

  const rawText = (interaction.output_text ?? '').trim();
  if (!rawText) {
    throw new Error('Visual search did not return any attributes. Please try a clearer product photo.');
  }

  let parsed: Partial<ImageSearchAttributes>;
  try {
    parsed = JSON.parse(rawText) as Partial<ImageSearchAttributes>;
  } catch {
    throw new Error('Could not parse visual search results. Please try another photo.');
  }

  const deptRaw = String(parsed.department || 'unisex').toLowerCase();
  const department: ImageSearchAttributes['department'] =
    deptRaw === 'women' || deptRaw === 'men' ? deptRaw : 'unisex';

  return {
    department,
    category: String(parsed.category || '').trim().slice(0, 80),
    productType: String(parsed.productType || '').trim().slice(0, 80),
    primaryColors: Array.isArray(parsed.primaryColors)
      ? parsed.primaryColors.map((c) => String(c).trim().toLowerCase()).filter(Boolean).slice(0, 4)
      : [],
    style: String(parsed.style || '').trim().slice(0, 60),
    keywords: Array.isArray(parsed.keywords)
      ? parsed.keywords.map((k) => String(k).trim().toLowerCase()).filter(Boolean).slice(0, 10)
      : [],
    summary: String(parsed.summary || '').trim().slice(0, 220),
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

const COLOR_SYNONYMS: Record<string, string[]> = {
  black: ['black', 'onyx', 'charcoal', 'noir', 'ebony'],
  white: ['white', 'ivory', 'cream', 'ecru', 'off-white', 'chalk'],
  beige: ['beige', 'stone', 'sand', 'camel', 'taupe', 'oat', 'oatmeal', 'tan', 'khaki'],
  stone: ['stone', 'beige', 'sand', 'oat', 'taupe', 'ecru'],
  brown: ['brown', 'chocolate', 'espresso', 'chestnut', 'camel', 'cognac'],
  blue: ['blue', 'navy', 'indigo', 'denim', 'cobalt', 'slate'],
  navy: ['navy', 'blue', 'midnight', 'indigo'],
  green: ['green', 'olive', 'sage', 'khaki', 'forest', 'emerald'],
  grey: ['grey', 'gray', 'slate', 'silver', 'charcoal', 'ash'],
  gray: ['gray', 'grey', 'slate', 'silver', 'charcoal', 'ash'],
  red: ['red', 'burgundy', 'maroon', 'crimson', 'wine', 'rust'],
  pink: ['pink', 'blush', 'rose', 'magenta'],
  yellow: ['yellow', 'gold', 'mustard', 'ochre'],
};

export function rankProductsByImageAttributes(
  products: Product[],
  attrs: ImageSearchAttributes
): Array<{ product: Product; score: number; matchReasons: string[] }> {
  const activeProducts = products.filter((p) => (p.status ?? 'Published') === 'Published');
  const typeTokens = tokenize(attrs.productType);
  const categoryTokens = tokenize(attrs.category);
  const styleTokens = tokenize(attrs.style);
  const keywordTokens = Array.from(new Set(attrs.keywords.flatMap(tokenize)));
  const colorTerms = Array.from(
    new Set(
      attrs.primaryColors.flatMap((c) => {
        const lower = c.toLowerCase();
        return [lower, ...(COLOR_SYNONYMS[lower] ?? [])];
      })
    )
  );

  const scored = activeProducts.map((product) => {
    const titleLower = product.title.toLowerCase();
    const catLower = (product.category || '').toLowerCase();
    const colorLower = `${product.color || ''} ${(product.colourways || []).map((c) => c.name).join(' ')}`.toLowerCase();
    const tagsLower = (product.tags || []).join(' ').toLowerCase();
    const fullHaystack = `${titleLower} ${product.brand.toLowerCase()} ${catLower} ${colorLower} ${tagsLower} ${(product.description || '').toLowerCase()}`;

    let score = 0;
    const matchReasons: string[] = [];

    // Department match
    if (attrs.department !== 'unisex' && product.department === attrs.department) {
      score += 10;
    }

    // Category match
    const catMatched =
      categoryTokens.length > 0 &&
      categoryTokens.some((tok) => catLower.includes(tok) || titleLower.includes(tok));
    if (catMatched) {
      score += 24;
      if (attrs.category) matchReasons.push(attrs.category);
    }

    // Specific product type match (highest weight)
    let typeHits = 0;
    for (const tok of typeTokens) {
      if (titleLower.includes(tok)) {
        score += 22;
        typeHits++;
      } else if (catLower.includes(tok) || tagsLower.includes(tok)) {
        score += 14;
        typeHits++;
      } else if (fullHaystack.includes(tok)) {
        score += 7;
        typeHits++;
      }
    }
    if (typeHits > 0 && attrs.productType) {
      matchReasons.push(`Similar ${attrs.productType}`);
    }

    // Color match
    let matchedColorLabel = '';
    for (const color of attrs.primaryColors) {
      const variants = [color.toLowerCase(), ...(COLOR_SYNONYMS[color.toLowerCase()] ?? [])];
      if (variants.some((v) => colorLower.includes(v))) {
        score += 16;
        if (!matchedColorLabel) matchedColorLabel = color;
      } else if (variants.some((v) => titleLower.includes(v))) {
        score += 10;
        if (!matchedColorLabel) matchedColorLabel = color;
      }
    }
    if (!matchedColorLabel && colorTerms.some((c) => colorLower.includes(c))) {
      score += 8;
    }
    if (matchedColorLabel) {
      matchReasons.push(`Color: ${matchedColorLabel}`);
    }

    // Style & keyword matches
    let kwHits = 0;
    for (const tok of [...styleTokens, ...keywordTokens]) {
      if (titleLower.includes(tok)) {
        score += 8;
        kwHits++;
      } else if (tagsLower.includes(tok) || catLower.includes(tok)) {
        score += 5;
        kwHits++;
      } else if (fullHaystack.includes(tok)) {
        score += 3;
      }
    }
    if (kwHits > 0 && attrs.style && matchReasons.length < 3) {
      matchReasons.push(`${attrs.style} style`);
    }

    return {
      product,
      score,
      matchReasons: Array.from(new Set(matchReasons)).slice(0, 3),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const strongMatches = scored.filter((item) => item.score >= 12);
  return (strongMatches.length > 0 ? strongMatches : scored.slice(0, 6)).slice(0, 12);
}
