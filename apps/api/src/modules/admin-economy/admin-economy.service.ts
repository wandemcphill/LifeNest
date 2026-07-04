import { Injectable } from '@nestjs/common';
import { CoinConversionService } from '../coins/coin-conversion.service';
import { OrgCommerceCommissionConfig } from '../org-commerce/org-commerce-commission.config';
import { PaymentService } from '../payments/payment.service';
import { PostingFeeService } from '../posting-fees/posting-fee.service';
import { TipCommissionConfig } from '../tipping/tip-commission.config';

export interface EconomySettings {
  tipCommissionPercent: number;
  orgCommerceCommissionPercent: number;
  coinConversionRate: number;
  coinConversionFeePercent: number;
  postingFees: { PHOTO: number; VIDEO: number; FEATURED: number };
  providers: {
    defaultProvider: 'paystack' | 'korapay';
    autoFailover: boolean;
    paystackEnabled: boolean;
    korapayEnabled: boolean;
  };
}

export interface EconomySettingsPatch {
  tipCommissionPercent?: number;
  orgCommerceCommissionPercent?: number;
  coinConversionRate?: number;
  coinConversionFeePercent?: number;
  postingFees?: Partial<{ PHOTO: number; VIDEO: number; FEATURED: number }>;
  defaultProvider?: 'paystack' | 'korapay';
  autoFailover?: boolean;
  paystackEnabled?: boolean;
  korapayEnabled?: boolean;
}

/**
 * Phase 13 — admin economy panel. A single read/write surface over every
 * admin-configurable lever (tip commission, coin conversion, posting fees,
 * payment provider toggles/failover), delegating to the per-feature config
 * owners so each remains the single source of truth.
 */
@Injectable()
export class AdminEconomyService {
  constructor(
    private readonly tipCommission: TipCommissionConfig,
    private readonly conversions: CoinConversionService,
    private readonly postingFees: PostingFeeService,
    private readonly payments: PaymentService,
    private readonly orgCommerceCommission: OrgCommerceCommissionConfig,
  ) {}

  getSettings(): EconomySettings {
    const conversion = this.conversions.getConfig();
    const providers = this.payments.getProviderConfig();
    return {
      tipCommissionPercent: this.tipCommission.getPercent(),
      orgCommerceCommissionPercent: this.orgCommerceCommission.getPercent(),
      coinConversionRate: conversion.rate,
      coinConversionFeePercent: conversion.feePercent,
      postingFees: this.postingFees.getFees(),
      providers: {
        defaultProvider: providers.defaultProvider,
        autoFailover: providers.autoFailover,
        paystackEnabled: providers.paystackEnabled,
        korapayEnabled: providers.korapayEnabled,
      },
    };
  }

  updateSettings(patch: EconomySettingsPatch): EconomySettings {
    if (patch.tipCommissionPercent !== undefined) {
      this.tipCommission.setPercent(patch.tipCommissionPercent);
    }
    if (patch.orgCommerceCommissionPercent !== undefined) {
      this.orgCommerceCommission.setPercent(patch.orgCommerceCommissionPercent);
    }
    if (patch.coinConversionRate !== undefined || patch.coinConversionFeePercent !== undefined) {
      this.conversions.setConfig({
        ...(patch.coinConversionRate !== undefined ? { rate: patch.coinConversionRate } : {}),
        ...(patch.coinConversionFeePercent !== undefined ? { feePercent: patch.coinConversionFeePercent } : {}),
      });
    }
    if (patch.postingFees) {
      this.postingFees.updateFees(patch.postingFees);
    }
    const providerPatch = {
      ...(patch.defaultProvider !== undefined ? { defaultProvider: patch.defaultProvider } : {}),
      ...(patch.autoFailover !== undefined ? { autoFailover: patch.autoFailover } : {}),
      ...(patch.paystackEnabled !== undefined ? { paystackEnabled: patch.paystackEnabled } : {}),
      ...(patch.korapayEnabled !== undefined ? { korapayEnabled: patch.korapayEnabled } : {}),
    };
    if (Object.keys(providerPatch).length > 0) {
      this.payments.updateProviderConfig(providerPatch);
    }
    return this.getSettings();
  }
}
