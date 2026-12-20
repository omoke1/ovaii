import type { Colourway, Product } from '../types.ts';

export function makeVariantKey(colourId: string, size: string): string {
  return `${colourId}__${size}`;
}

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Returns deterministic stock count for a specific colour + size variant.
 * Uses explicit product.variantStock when configured, otherwise derives a
 * realistic distribution across sizes from product.stock (including occasional
 * low-stock and sold-out variants so customers and admins can test immediately).
 */
export function getVariantStock(product: Product, colourId: string, size: string): number {
  const key = makeVariantKey(colourId, size);
  if (product.variantStock && typeof product.variantStock[key] === 'number') {
    return Math.max(0, Math.floor(product.variantStock[key]));
  }
  if (product.stock <= 0) return 0;

  const sizesCount = Math.max(1, product.sizes.length);
  const coloursCount = Math.max(1, product.colourways.length);
  const base = Math.max(1, Math.round(product.stock / (sizesCount * coloursCount) * 2.2));
  const seed = hashSeed(`${product.id}:${colourId}:${size}`);
  const mod = seed % 11;

  if (mod === 0 && product.sizes.length > 2) return 0; // occasional sold-out size
  if (mod === 1 || mod === 2) return Math.min(2, base); // low stock (1-2 left)
  return Math.max(1, base + (mod % 4));
}

export function buildDefaultVariantMatrix(product: {
  id?: string;
  stock: number;
  colourways: Colourway[];
  sizes: string[];
  variantStock?: Record<string, number>;
}): Record<string, number> {
  const out: Record<string, number> = {};
  const total = Math.max(0, Math.floor(product.stock));
  const count = Math.max(1, product.colourways.length * product.sizes.length);
  const even = Math.max(0, Math.floor(total / count));

  product.colourways.forEach((cw) => {
    product.sizes.forEach((size) => {
      const key = makeVariantKey(cw.id, size);
      if (product.variantStock && typeof product.variantStock[key] === 'number') {
        out[key] = Math.max(0, Math.floor(product.variantStock[key]));
      } else {
        out[key] = even;
      }
    });
  });
  return out;
}

export function getTotalVariantStock(product: Product): number {
  if (!product.variantStock) return product.stock;
  const keys = Object.keys(product.variantStock);
  if (keys.length === 0) return product.stock;
  return keys.reduce((sum, key) => sum + Math.max(0, product.variantStock![key] ?? 0), 0);
}

export function getVariantSummary(product: Product): {
  outOfStockCount: number;
  lowStockCount: number;
  totalVariants: number;
} {
  let outOfStockCount = 0;
  let lowStockCount = 0;
  let totalVariants = 0;
  product.colourways.forEach((cw) => {
    product.sizes.forEach((size) => {
      totalVariants += 1;
      const qty = getVariantStock(product, cw.id, size);
      if (qty === 0) outOfStockCount += 1;
      else if (qty <= 3) lowStockCount += 1;
    });
  });
  return { outOfStockCount, lowStockCount, totalVariants };
}
