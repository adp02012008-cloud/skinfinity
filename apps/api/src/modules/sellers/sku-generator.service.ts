import { Injectable, Optional } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

const CATEGORY_CODE_MAP: Record<string, string> = {
  electronics: 'ELE',
  fashion: 'FAS',
  clothing: 'FAS',
  apparel: 'FAS',
  footwear: 'FTW',
  shoes: 'FTW',
  home: 'HOM',
  'home & kitchen': 'HOM',
  kitchen: 'KIT',
  beauty: 'BEA',
  'beauty & personal care': 'BEA',
  skincare: 'SKI',
  sports: 'SPT',
  'sports & fitness': 'SPT',
  books: 'BOK',
  'books & stationery': 'BOK',
  stationery: 'STN',
  toys: 'TOY',
  grocery: 'GRC',
  health: 'HLT',
  accessories: 'ACC',
  jewellery: 'JWL',
  jewelry: 'JWL',
};

/**
 * Produces a short uppercase ASCII code (2..maxLen chars) from any Unicode/symbol string.
 */
export function abbreviateSegment(input: string | undefined | null, maxLen = 3, fallback = 'GEN'): string {
  if (!input) return fallback;
  const ascii = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .toUpperCase();
  if (!ascii) return fallback;

  const words = ascii.split(/\s+/).filter(Boolean);
  if (words.length >= 2 && maxLen <= 3) {
    // Prefer initials for multi-word names (e.g. "Wireless Headphones" -> "WH")
    const initials = words.map((w) => w[0]).join('').slice(0, maxLen);
    if (initials.length >= 2) return initials;
  }
  const compact = words.join('');
  return compact.slice(0, maxLen) || fallback;
}

export function deriveCategoryCode(categoryName?: string | null): string {
  if (!categoryName) return 'GEN';
  const normalized = categoryName.trim().toLowerCase();
  if (CATEGORY_CODE_MAP[normalized]) return CATEGORY_CODE_MAP[normalized];
  return abbreviateSegment(categoryName, 3, 'GEN');
}

export function formatReadableSku(params: {
  categoryName?: string | null;
  productName?: string | null;
  colour?: string | null;
  size?: string | null;
  weightOrVolume?: string | null;
  sequence: number;
}): string {
  const cat = deriveCategoryCode(params.categoryName);
  const prod = abbreviateSegment(params.productName, 3, 'PRD');
  const variantParts: string[] = [];
  if (params.colour) variantParts.push(abbreviateSegment(params.colour, 3, 'COL'));
  if (params.size) variantParts.push(abbreviateSegment(params.size, 4, 'SZ'));
  if (params.weightOrVolume) variantParts.push(abbreviateSegment(params.weightOrVolume, 5, 'VOL'));

  const seq = String(Math.max(1, Math.floor(params.sequence))).padStart(5, '0');
  return [cat, prod, ...variantParts, seq].join('-');
}

/**
 * Centralized, concurrency-safe backend SKU generator.
 * Uses an atomic MongoDB counter document (`counters._id = 'seller_sku_seq'`)
 * with `$inc` + `upsert: true`. Never relies on collection counts or timestamps.
 */
@Injectable()
export class SkuGeneratorService {
  constructor(@Optional() @InjectConnection() private readonly connection?: Connection) {}

  async nextSequence(): Promise<number> {
    if (!this.connection?.db) {
      throw new Error('Database connection unavailable for atomic SKU sequence generation.');
    }
    const result = await this.connection.db.collection<{ _id: string; seq: number }>('counters').findOneAndUpdate(
      { _id: 'seller_sku_seq' },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' },
    );
    const seq = result?.seq;
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1) {
      throw new Error('Failed to obtain atomic SKU sequence number.');
    }
    return seq;
  }

  async generateSku(params: {
    categoryName?: string | null;
    productName?: string | null;
    colour?: string | null;
    size?: string | null;
    weightOrVolume?: string | null;
  }): Promise<string> {
    const sequence = await this.nextSequence();
    return formatReadableSku({ ...params, sequence });
  }

  /**
   * Executes a listing-creation callback with a freshly generated SKU, retrying
   * up to `maxAttempts` times ONLY on a MongoDB duplicate-key error on `sellerSku`.
   */
  async withGeneratedSkuRetry<T>(
    params: {
      categoryName?: string | null;
      productName?: string | null;
      colour?: string | null;
      size?: string | null;
      weightOrVolume?: string | null;
    },
    operation: (sku: string) => Promise<T>,
    maxAttempts = 3,
  ): Promise<T> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const sku = await this.generateSku(params);
      try {
        return await operation(sku);
      } catch (err) {
        lastError = err;
        const e = err as { code?: number; keyPattern?: Record<string, unknown>; message?: string };
        const isSkuDup =
          e?.code === 11000 &&
          (Boolean(e?.keyPattern?.sellerSku) || (typeof e?.message === 'string' && e.message.includes('sellerSku')));
        if (!isSkuDup || attempt === maxAttempts) {
          throw err;
        }
      }
    }
    throw lastError;
  }
}
