import { Injectable } from '@nestjs/common';

// The economic categories a settlement can belong to. Superset of the wallet
// settlement purposes and the escrow entity types — the resolver maps any
// unknown key to `other`.
export const COMMISSION_CATEGORIES = [
  'tip',
  'boost',
  'livestream_boost',
  'coin_tip',
  'consultation',
  'lab_order',
  'prescription',
  'healthcare_booking',
  'content_license',
  'room_access',
  'subscription',
  'order',
  'room_rental',
  'other',
] as const;

export type CommissionCategory = (typeof COMMISSION_CATEGORIES)[number];

// A category's cut can take four shapes. `percent_capped` is for prescriptions
// (a % of drug cost, floored so tiny orders still pay a service fee and capped
// so large ones never look predatory). `none` is for closed-loop coin flows
// whose margin was already taken at the on-ramp spread.
export type CommissionPolicy =
  | { readonly kind: 'percent'; readonly pct: number }
  | { readonly kind: 'flat'; readonly amount: number }
  | { readonly kind: 'percent_capped'; readonly pct: number; readonly floor: number; readonly cap: number }
  | { readonly kind: 'none' };

export interface CommissionOutcome {
  readonly platformAmount: number;
  readonly recipientAmount: number;
  readonly effectivePercent: number; // platformAmount / gross * 100 (for reporting)
  readonly kind: CommissionPolicy['kind'];
}

// Per-category upper bound on the platform's effective take (percent of gross).
// The resolver asserts against these so a misconfiguration can never silently
// overcharge — this replaces the old global 40/60 invariant with category-aware
// rails.
//
// Phase A keeps every ceiling at the legacy 60 so the behaviour-preserving 40%
// default is valid everywhere; Phase B lowers the defaults AND tightens these
// ceilings together (consultation→15, prescription→capped, etc.). coin_tip is
// already 0 — coins are closed-loop, margin is the on-ramp spread.
const MAX_EFFECTIVE_PERCENT: Record<CommissionCategory, number> = {
  tip: 60,
  boost: 60,
  livestream_boost: 60,
  coin_tip: 0,
  consultation: 60,
  lab_order: 60,
  prescription: 60,
  healthcare_booking: 60,
  content_license: 60,
  room_access: 60,
  subscription: 60,
  order: 60,
  room_rental: 60,
  other: 60,
};

/**
 * Single source of truth for the platform take-rate on every kind of money that
 * moves through LifeNest. Replaces the hardcoded 40/60 split (and the scattered
 * `assertFortySixtySplit` invariants) with one resolver keyed on the economic
 * category the escrow / wallet layers already carry.
 *
 * Phase A ships with every category defaulting to 40% (percent), so behaviour is
 * unchanged; re-pricing a category is then a config edit, not a code change.
 */
@Injectable()
export class CommissionPolicyService {
  private readonly policies: Record<CommissionCategory, CommissionPolicy>;

  constructor(overrides: Partial<Record<CommissionCategory, CommissionPolicy>> = {}) {
    this.policies = {} as Record<CommissionCategory, CommissionPolicy>;
    for (const category of COMMISSION_CATEGORIES) {
      const policy = overrides[category] ?? this.defaultPolicy(category);
      this.policies[category] = this.validatePolicy(category, policy);
    }
  }

  policyFor(category: CommissionCategory): CommissionPolicy {
    return this.policies[category] ?? this.policies.other;
  }

  getPolicies(): Record<CommissionCategory, CommissionPolicy> {
    return { ...this.policies };
  }

  setPolicy(category: CommissionCategory, policy: CommissionPolicy): CommissionPolicy {
    const validated = this.validatePolicy(category, policy);
    this.policies[category] = validated;
    return validated;
  }

  // Resolve the platform/recipient split for a gross amount in a category.
  resolve(category: CommissionCategory, grossAmount: number): CommissionOutcome {
    if (!Number.isFinite(grossAmount) || grossAmount < 0) {
      throw new Error('Commission gross amount must be a non-negative number.');
    }
    const gross = this.round(grossAmount);
    const policy = this.policyFor(category);

    let platformAmount: number;
    switch (policy.kind) {
      case 'none':
        platformAmount = 0;
        break;
      case 'percent':
        platformAmount = this.round(gross * (policy.pct / 100));
        break;
      case 'flat':
        platformAmount = Math.min(policy.amount, gross);
        break;
      case 'percent_capped': {
        const raw = this.round(gross * (policy.pct / 100));
        const floor = Math.min(policy.floor, gross);
        platformAmount = Math.min(Math.max(raw, floor), policy.cap);
        break;
      }
    }

    platformAmount = this.round(Math.min(platformAmount, gross));
    const recipientAmount = this.round(gross - platformAmount);
    const effectivePercent = gross > 0 ? (platformAmount / gross) * 100 : 0;

    // The percentage ceiling is enforced at config time (validatePolicy). It only
    // applies per-transaction to `percent` policies, where effective == declared;
    // a flat/capped fee on a tiny amount can legitimately exceed the ceiling
    // (e.g. a floor fee on a small prescription) and is bounded by construction.
    if (policy.kind === 'percent') {
      this.assertWithinBounds(category, effectivePercent);
    }

    return { platformAmount, recipientAmount, effectivePercent, kind: policy.kind };
  }

  // Guards a computed platform cut against the category's ceiling. Callers that
  // build a split by other means can use this as the replacement invariant.
  assertWithinBounds(category: CommissionCategory, effectivePercent: number): void {
    const max = MAX_EFFECTIVE_PERCENT[category] ?? 60;
    // Small epsilon for rounding at the boundary.
    if (effectivePercent < -0.001 || effectivePercent > max + 0.001) {
      throw new Error(
        `Commission for "${category}" resolved to ${effectivePercent.toFixed(2)}%, ` +
          `outside the allowed 0–${max}% band.`,
      );
    }
  }

  private defaultPolicy(category: CommissionCategory): CommissionPolicy {
    // A zero-ceiling category (coins are closed-loop; margin is the on-ramp
    // spread) takes no cut.
    if ((MAX_EFFECTIVE_PERCENT[category] ?? 60) === 0) {
      return { kind: 'none' };
    }
    // Prescriptions are a capped % (floor so tiny orders still pay a service fee,
    // cap so large ones never look predatory). Config via env; falls back to a
    // 40% pass-through so behaviour is unchanged when unset.
    if (category === 'prescription') {
      const pct = this.envNumber('PRESCRIPTION_FEE_PERCENT');
      const floor = this.envNumber('PRESCRIPTION_FEE_FLOOR');
      const cap = this.envNumber('PRESCRIPTION_FEE_CAP');
      if (pct !== undefined && floor !== undefined && cap !== undefined) {
        return { kind: 'percent_capped', pct, floor, cap };
      }
      return { kind: 'percent', pct: 40 };
    }
    // Every other category: a percent, read from
    // <CATEGORY>_COMMISSION_PERCENT, defaulting to the legacy 40%.
    const envPct = this.envNumber(`${category.toUpperCase()}_COMMISSION_PERCENT`);
    return { kind: 'percent', pct: envPct ?? 40 };
  }

  private envNumber(key: string): number | undefined {
    const raw = process.env[key];
    if (raw === undefined || raw.trim() === '') {
      return undefined;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private validatePolicy(category: CommissionCategory, policy: CommissionPolicy): CommissionPolicy {
    const max = MAX_EFFECTIVE_PERCENT[category] ?? 60;
    switch (policy.kind) {
      case 'none':
        return policy;
      case 'percent':
        if (!Number.isFinite(policy.pct) || policy.pct < 0 || policy.pct > max) {
          throw new Error(`percent for "${category}" must be within 0–${max}.`);
        }
        return policy;
      case 'flat':
        if (!Number.isFinite(policy.amount) || policy.amount < 0) {
          throw new Error(`flat fee for "${category}" must be non-negative.`);
        }
        return policy;
      case 'percent_capped':
        if (
          !Number.isFinite(policy.pct) || policy.pct < 0 || policy.pct > max ||
          !Number.isFinite(policy.floor) || policy.floor < 0 ||
          !Number.isFinite(policy.cap) || policy.cap < policy.floor
        ) {
          throw new Error(`percent_capped for "${category}" is invalid.`);
        }
        return policy;
      default: {
        const exhaustive: never = policy;
        return exhaustive;
      }
    }
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
