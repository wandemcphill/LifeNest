import { Injectable } from '@nestjs/common';

/**
 * Admin-configurable tip/gift platform commission, replacing the previously
 * hardcoded 40%. Seeded from TIP_COMMISSION_PERCENT; the admin economy panel
 * (Phase 13) overrides at runtime via setPercent().
 */
@Injectable()
export class TipCommissionConfig {
  private percent: number;

  constructor(initialPercent?: number) {
    this.percent = this.clamp(initialPercent ?? this.fromEnv());
  }

  getPercent(): number {
    return this.percent;
  }

  setPercent(percent: number): number {
    this.percent = this.clamp(percent);
    return this.percent;
  }

  private fromEnv(): number {
    const raw = process.env.TIP_COMMISSION_PERCENT;
    const parsed = raw === undefined || raw.trim() === '' ? NaN : Number(raw);
    return Number.isFinite(parsed) ? parsed : 40;
  }

  private clamp(value: number): number {
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new Error('TIP_COMMISSION_PERCENT must be a number between 0 and 100');
    }
    return value;
  }
}
