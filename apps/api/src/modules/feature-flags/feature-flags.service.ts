import { Injectable, NotFoundException } from '@nestjs/common';

// Ship-dark flags for the Life Network / Institution OS surfaces. Mirrors
// LIFE_NETWORK_FEATURE_FLAGS in @lifenest/contracts, but declared locally — the
// API must not import the contracts package (breaks the Render build).
export const FEATURE_FLAGS = [
  'life_network',
  'institution_console',
  'life_credits',
  'ai_assistant',
] as const;

export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

const ENV_KEYS: Record<FeatureFlag, string> = {
  life_network: 'FEATURE_LIFE_NETWORK',
  institution_console: 'FEATURE_INSTITUTION_CONSOLE',
  life_credits: 'FEATURE_LIFE_CREDITS',
  ai_assistant: 'FEATURE_AI_ASSISTANT',
};

/**
 * Runtime feature-flag gate. Each flag is ENABLED by default and can be shipped
 * dark by setting its env var to a falsey value (false/0/off/no). This gives a
 * per-environment/per-cohort kill switch without a schema change; when a flag is
 * off the guarded surface responds 404 (hidden, not merely forbidden).
 */
@Injectable()
export class FeatureFlagsService {
  private readonly enabled = new Map<FeatureFlag, boolean>();

  constructor(overrides: Partial<Record<FeatureFlag, boolean>> = {}) {
    for (const flag of FEATURE_FLAGS) {
      this.enabled.set(
        flag,
        overrides[flag] ?? this.fromEnv(ENV_KEYS[flag]),
      );
    }
  }

  isEnabled(flag: FeatureFlag): boolean {
    return this.enabled.get(flag) ?? true;
  }

  assertEnabled(flag: FeatureFlag): void {
    if (!this.isEnabled(flag)) {
      throw new NotFoundException('This feature is not available.');
    }
  }

  // Admin/introspection: the full flag map.
  getAll(): Record<FeatureFlag, boolean> {
    const out = {} as Record<FeatureFlag, boolean>;
    for (const flag of FEATURE_FLAGS) {
      out[flag] = this.isEnabled(flag);
    }
    return out;
  }

  private fromEnv(key: string): boolean {
    const raw = process.env[key];
    if (raw === undefined || raw.trim() === '') {
      return true; // default enabled
    }
    const normalized = raw.trim().toLowerCase();
    return !['false', '0', 'off', 'no'].includes(normalized);
  }
}
