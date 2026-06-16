import { Injectable } from '@nestjs/common';

export type PostType = 'PHOTO' | 'VIDEO' | 'FEATURED';

export const POST_TYPES: ReadonlyArray<PostType> = ['PHOTO', 'VIDEO', 'FEATURED'];

export interface PostingFeeMap {
  readonly PHOTO: number;
  readonly VIDEO: number;
  readonly FEATURED: number;
}

/**
 * Admin-configurable creator posting fees (NGN), charged to the creator wallet
 * before content is published. Seeded from PHOTO_POST_FEE / VIDEO_POST_FEE /
 * FEATURED_POST_FEE; the admin economy panel (Phase 13) overrides at runtime.
 * A fee of 0 means publishing that post type is free.
 */
@Injectable()
export class PostingFeeConfig {
  private fees: PostingFeeMap;

  constructor(overrides: Partial<PostingFeeMap> = {}) {
    this.fees = {
      PHOTO: this.fromEnv('PHOTO_POST_FEE'),
      VIDEO: this.fromEnv('VIDEO_POST_FEE'),
      FEATURED: this.fromEnv('FEATURED_POST_FEE'),
      ...this.sanitize(overrides),
    };
  }

  get(postType: PostType): number {
    return this.fees[postType];
  }

  getAll(): PostingFeeMap {
    return { ...this.fees };
  }

  set(patch: Partial<PostingFeeMap>): PostingFeeMap {
    this.fees = { ...this.fees, ...this.sanitize(patch) };
    return this.getAll();
  }

  private sanitize(patch: Partial<PostingFeeMap>): Partial<PostingFeeMap> {
    const out: Partial<Record<PostType, number>> = {};
    for (const type of POST_TYPES) {
      const value = patch[type];
      if (value !== undefined) {
        out[type] = this.clamp(value, type);
      }
    }
    return out;
  }

  private fromEnv(key: string): number {
    const raw = process.env[key];
    const parsed = raw === undefined || raw.trim() === '' ? 0 : Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  private clamp(value: number, type: PostType): number {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`${type}_POST_FEE must be a non-negative number`);
    }
    return Math.round(value * 100) / 100;
  }
}
