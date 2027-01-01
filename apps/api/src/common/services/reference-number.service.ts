import { Injectable, Optional } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

export type ReferenceEntityPrefix =
  | 'PRD'
  | 'SEL'
  | 'STR'
  | 'ORD'
  | 'SOR'
  | 'SHP'
  | 'RET'
  | 'RFD'
  | 'TKT'
  | 'DSP'
  | 'STL';

export const ALLOWED_REFERENCE_PREFIXES: ReadonlySet<ReferenceEntityPrefix> = new Set([
  'PRD',
  'SEL',
  'STR',
  'ORD',
  'SOR',
  'SHP',
  'RET',
  'RFD',
  'TKT',
  'DSP',
  'STL',
]);

/**
 * Formats a human-readable, fixed-minimum-width business reference code.
 * Gracefully expands beyond `minWidth` digits (e.g. 1000000 -> "PRD-1000000").
 */
export function formatBusinessReference(
  prefix: ReferenceEntityPrefix,
  sequence: number,
  minWidth = 6,
): string {
  if (!ALLOWED_REFERENCE_PREFIXES.has(prefix)) {
    throw new Error(`Unsupported business reference prefix: ${String(prefix)}`);
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error('Business reference sequence must be a positive safe integer.');
  }
  return `${prefix}-${String(sequence).padStart(minWidth, '0')}`;
}

/**
 * Centralized, concurrency-safe automatic business reference generator.
 * Uses per-entity atomic MongoDB counter documents (`counters._id = 'ref_<PREFIX>'`)
 * with `$inc: { seq: 1 }` and `upsert: true`.
 * Never uses collection counts or timestamps, and never reuses deleted numbers.
 */
@Injectable()
export class ReferenceNumberService {
  constructor(@Optional() @InjectConnection() private readonly connection?: Connection) {}

  async nextSequence(prefix: ReferenceEntityPrefix): Promise<number> {
    if (!ALLOWED_REFERENCE_PREFIXES.has(prefix)) {
      throw new Error(`Unsupported business reference prefix: ${String(prefix)}`);
    }
    if (!this.connection?.db) {
      throw new Error('Database connection unavailable for atomic reference generation.');
    }
    const result = await this.connection.db
      .collection<{ _id: string; seq: number }>('counters')
      .findOneAndUpdate(
        { _id: `ref_${prefix}` },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after' },
      );
    const seq = result?.seq;
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1) {
      throw new Error(`Failed to obtain atomic sequence for prefix ${prefix}.`);
    }
    return seq;
  }

  async generate(prefix: ReferenceEntityPrefix, minWidth = 6): Promise<string> {
    const seq = await this.nextSequence(prefix);
    return formatBusinessReference(prefix, seq, minWidth);
  }
}
