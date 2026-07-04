import { Injectable } from '@nestjs/common';

/**
 * Admin-configurable platform commission on institution booking revenue,
 * replacing the previously hardcoded 10%. Seeded from
 * ORG_COMMERCE_COMMISSION_PERCENT; the admin economy panel overrides at runtime
 * via setPercent(). This drives the reported commission/net split only — the
 * ledger/escrow remain the source of truth for money actually moved.
 */
@Injectable()
export class OrgCommerceCommissionConfig {
  private percent: number;

  constructor(initialPercent?: number) {
    this.percent = this.clamp(initialPercent ?? this.fromEnv());
  }

  getPercent(): number {
    return this.percent;
  }

  // The multiplier applied to gross revenue (e.g. 10% → 0.1).
  getRate(): number {
    return this.percent / 100;
  }

  setPercent(percent: number): number {
    this.percent = this.clamp(percent);
    return this.percent;
  }

  private fromEnv(): number {
    const raw = process.env.ORG_COMMERCE_COMMISSION_PERCENT;
    const parsed = raw === undefined || raw.trim() === '' ? NaN : Number(raw);
    return Number.isFinite(parsed) ? parsed : 10;
  }

  private clamp(value: number): number {
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new Error(
        'ORG_COMMERCE_COMMISSION_PERCENT must be a number between 0 and 100',
      );
    }
    return value;
  }
}
