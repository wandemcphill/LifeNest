import type { PaymentProviderName } from '../payment.service';

export interface ProviderToggleConfig {
  readonly paystackEnabled: boolean;
  readonly korapayEnabled: boolean;
  readonly defaultProvider: PaymentProviderName;
  readonly autoFailover: boolean;
}

export interface ProviderHealthSnapshot {
  readonly provider: PaymentProviderName;
  readonly enabled: boolean;
  readonly healthy: boolean;
  readonly successCount: number;
  readonly failureCount: number;
  readonly consecutiveFailures: number;
  readonly lastSuccessAt?: string;
  readonly lastFailureAt?: string;
  readonly lastError?: string;
}

export interface ProviderStatusSnapshot {
  readonly defaultProvider: PaymentProviderName;
  readonly autoFailover: boolean;
  readonly providers: ReadonlyArray<ProviderHealthSnapshot>;
}

export interface FailoverAttempt {
  readonly provider: PaymentProviderName;
  readonly ok: boolean;
  readonly error?: string;
}

export interface FailoverResult<T> {
  readonly provider: PaymentProviderName;
  readonly result: T;
  readonly attempts: ReadonlyArray<FailoverAttempt>;
}

const ALL_PROVIDERS: PaymentProviderName[] = ['paystack', 'korapay'];
// Open the circuit after this many back-to-back failures so failover stops
// preferring a provider that is hard-down until it recovers.
const UNHEALTHY_THRESHOLD = Number(process.env.PAYMENT_PROVIDER_UNHEALTHY_THRESHOLD ?? 3);

interface MutableHealth {
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  lastSuccessAt?: number;
  lastFailureAt?: number;
  lastError?: string;
}

/**
 * Admin-configurable payment provider selection with automatic cross-provider
 * failover and per-provider health tracking. Env values seed the defaults;
 * setters let the admin economy panel (Phase 13) override at runtime.
 */
export class PaymentProviderRegistry {
  private config: ProviderToggleConfig;
  private readonly health = new Map<PaymentProviderName, MutableHealth>();

  constructor(
    overrides: Partial<ProviderToggleConfig> = {},
    private readonly logger: { warn(msg: string): void; log?(msg: string): void } = console,
  ) {
    this.config = { ...this.loadEnvConfig(), ...overrides };
    for (const provider of ALL_PROVIDERS) {
      this.health.set(provider, {
        successCount: 0,
        failureCount: 0,
        consecutiveFailures: 0,
      });
    }
  }

  setConfig(patch: Partial<ProviderToggleConfig>): ProviderToggleConfig {
    if (patch.defaultProvider && ALL_PROVIDERS.indexOf(patch.defaultProvider) < 0) {
      throw new Error('DEFAULT_PROVIDER must be paystack or korapay');
    }
    this.config = { ...this.config, ...patch };
    return { ...this.config };
  }

  getConfig(): ProviderToggleConfig {
    return { ...this.config };
  }

  isEnabled(provider: PaymentProviderName): boolean {
    return provider === 'paystack' ? this.config.paystackEnabled : this.config.korapayEnabled;
  }

  enabledProviders(): PaymentProviderName[] {
    return ALL_PROVIDERS.filter((provider) => this.isEnabled(provider));
  }

  /**
   * Ordered execution plan: the requested (or default) provider first, then —
   * when AUTO_FAILOVER is on — the alternate provider as a fallback. Disabled
   * providers are dropped; healthy providers outrank tripped ones.
   */
  resolveOrder(requested?: PaymentProviderName): PaymentProviderName[] {
    const primary = requested && this.isEnabled(requested)
      ? requested
      : this.config.defaultProvider;
    const ordered: PaymentProviderName[] = [];
    if (this.isEnabled(primary)) {
      ordered.push(primary);
    }
    if (this.config.autoFailover) {
      for (const provider of this.enabledProviders()) {
        if (ordered.indexOf(provider) < 0) {
          ordered.push(provider);
        }
      }
    }
    const deduped = ordered.length > 0 ? ordered : this.enabledProviders();
    // Prefer providers whose circuit is closed without dropping any candidate.
    return [...deduped].sort((a, b) => Number(this.isTripped(a)) - Number(this.isTripped(b)));
  }

  async executeWithFailover<T>(
    requested: PaymentProviderName | undefined,
    fn: (provider: PaymentProviderName) => Promise<T>,
  ): Promise<FailoverResult<T>> {
    const order = this.resolveOrder(requested);
    if (order.length === 0) {
      throw new Error('No payment provider is enabled; enable PAYSTACK_ENABLED or KORAPAY_ENABLED');
    }
    const attempts: FailoverAttempt[] = [];
    let lastError: unknown;
    for (const provider of order) {
      try {
        const result = await fn(provider);
        this.recordSuccess(provider);
        attempts.push({ provider, ok: true });
        return { provider, result, attempts };
      } catch (error) {
        lastError = error;
        const message = error instanceof Error ? error.message : String(error);
        this.recordFailure(provider, message);
        attempts.push({ provider, ok: false, error: message });
      }
    }
    const summary = attempts.map((a) => `${a.provider}:${a.error}`).join(' | ');
    throw new Error(
      `All payment providers failed (${summary})`,
      lastError instanceof Error ? { cause: lastError } : undefined,
    );
  }

  recordSuccess(provider: PaymentProviderName): void {
    const entry = this.entry(provider);
    entry.successCount += 1;
    entry.consecutiveFailures = 0;
    entry.lastSuccessAt = Date.now();
    entry.lastError = undefined;
  }

  recordFailure(provider: PaymentProviderName, error: string): void {
    const entry = this.entry(provider);
    entry.failureCount += 1;
    entry.consecutiveFailures += 1;
    entry.lastFailureAt = Date.now();
    entry.lastError = error;
    this.logger.warn(
      `[payments] provider ${provider} failed (consecutive=${entry.consecutiveFailures}): ${error}`,
    );
  }

  isTripped(provider: PaymentProviderName): boolean {
    return this.entry(provider).consecutiveFailures >= UNHEALTHY_THRESHOLD;
  }

  status(): ProviderStatusSnapshot {
    return {
      defaultProvider: this.config.defaultProvider,
      autoFailover: this.config.autoFailover,
      providers: ALL_PROVIDERS.map((provider) => this.snapshot(provider)),
    };
  }

  private snapshot(provider: PaymentProviderName): ProviderHealthSnapshot {
    const entry = this.entry(provider);
    return {
      provider,
      enabled: this.isEnabled(provider),
      healthy: !this.isTripped(provider),
      successCount: entry.successCount,
      failureCount: entry.failureCount,
      consecutiveFailures: entry.consecutiveFailures,
      lastSuccessAt: entry.lastSuccessAt ? new Date(entry.lastSuccessAt).toISOString() : undefined,
      lastFailureAt: entry.lastFailureAt ? new Date(entry.lastFailureAt).toISOString() : undefined,
      lastError: entry.lastError,
    };
  }

  private entry(provider: PaymentProviderName): MutableHealth {
    const entry = this.health.get(provider);
    if (!entry) {
      throw new Error(`Unknown payment provider: ${provider}`);
    }
    return entry;
  }

  private loadEnvConfig(): ProviderToggleConfig {
    const defaultProvider = this.parseProvider(process.env.DEFAULT_PROVIDER) ?? 'paystack';
    return {
      paystackEnabled: this.parseBool(process.env.PAYSTACK_ENABLED, true),
      korapayEnabled: this.parseBool(process.env.KORAPAY_ENABLED, true),
      defaultProvider,
      autoFailover: this.parseBool(process.env.AUTO_FAILOVER, false),
    };
  }

  private parseBool(value: string | undefined, fallback: boolean): boolean {
    if (value === undefined || value.trim() === '') {
      return fallback;
    }
    return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  }

  private parseProvider(value: string | undefined): PaymentProviderName | undefined {
    const normalized = value?.trim().toLowerCase();
    return normalized === 'paystack' || normalized === 'korapay' ? normalized : undefined;
  }
}
