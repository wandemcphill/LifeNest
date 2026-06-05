import { Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import Redis from 'ioredis';
import { AuditService } from '../audit/audit.service';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface SecurityRateLimitSnapshot {
  readonly key: string;
  readonly count: number;
  readonly resetAt: string;
  readonly expired: boolean;
  readonly retryAfterMs: number;
}

export interface SecuritySignalSnapshot {
  readonly subjectId: string;
  readonly signals: ReadonlyArray<string>;
  readonly signalCount: number;
}

@Injectable()
export class SecurityService implements OnModuleDestroy {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly suspiciousSignals = new Map<string, string[]>();
  private readonly redis?: Redis;

  constructor(@Optional() private readonly auditService?: AuditService) {
    this.redis = this.createRedisClient();
  }

  onModuleDestroy() {
    this.redis?.disconnect();
  }

  checkRateLimit(key: string, limit = 60, windowMs = 60_000) {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: limit - 1, resetAt: new Date(now + windowMs).toISOString() };
    }

    bucket.count += 1;
    const allowed = bucket.count <= limit;
    if (!allowed) {
      this.addSignal(key, 'rate_limit_exceeded');
      this.auditService?.logSecurityEvent('security.rate_limit.exceeded', undefined, {
        key,
        limit,
        windowMs,
        resetAt: new Date(bucket.resetAt).toISOString(),
      });
    }

    return {
      allowed,
      remaining: Math.max(limit - bucket.count, 0),
      resetAt: new Date(bucket.resetAt).toISOString(),
    };
  }

  async checkRateLimitAsync(key: string, limit = 60, windowMs = 60_000) {
    const redis = this.redis;
    if (!redis) {
      return this.checkRateLimit(key, limit, windowMs);
    }

    const redisKey = this.redisRateLimitKey(key);
    try {
      const count = await redis.incr(redisKey);
      if (count === 1) {
        await redis.pexpire(redisKey, windowMs);
      }

      const retryAfterMs = Math.max(await redis.pttl(redisKey), 0);
      const allowed = count <= limit;
      if (!allowed) {
        this.addSignal(key, 'rate_limit_exceeded');
        this.auditService?.logSecurityEvent('security.rate_limit.exceeded', undefined, {
          key,
          limit,
          windowMs,
          resetAt: new Date(Date.now() + retryAfterMs).toISOString(),
          backend: 'redis',
        });
      }

      return {
        allowed,
        remaining: Math.max(limit - count, 0),
        resetAt: new Date(Date.now() + retryAfterMs).toISOString(),
      };
    } catch {
      return this.checkRateLimit(key, limit, windowMs);
    }
  }

  addSignal(subjectId: string, signal: string) {
    const signals = this.suspiciousSignals.get(subjectId) ?? [];
    signals.push(signal);
    this.suspiciousSignals.set(subjectId, signals);
    this.auditService?.logSecurityEvent('security.signal.recorded', subjectId, {
      signal,
      signalCount: signals.length,
    });
    return { subjectId, signals };
  }

  detectSuspiciousActivity(subjectId = 'anonymous') {
    const signals = this.suspiciousSignals.get(subjectId) ?? [];
    return {
      suspicious: signals.length > 0,
      subjectId,
      signals: Object.freeze([...signals]),
      severity: signals.length > 3 ? 'high' : signals.length > 0 ? 'medium' : 'low',
    };
  }

  listSignals(subjectId?: string): ReadonlyArray<SecuritySignalSnapshot> {
    if (subjectId) {
      return Object.freeze([this.toSignalSnapshot(subjectId, this.suspiciousSignals.get(subjectId) ?? [])]);
    }

    return Object.freeze(
      Array.from(this.suspiciousSignals.entries()).map(([id, signals]) =>
        this.toSignalSnapshot(id, signals),
      ),
    );
  }

  listRateLimitBuckets(key?: string): ReadonlyArray<SecurityRateLimitSnapshot> {
    if (key) {
      const bucket = this.buckets.get(key);
      return Object.freeze(bucket ? [this.toRateLimitSnapshot(key, bucket)] : []);
    }

    return Object.freeze(
      Array.from(this.buckets.entries()).map(([bucketKey, bucket]) =>
        this.toRateLimitSnapshot(bucketKey, bucket),
      ),
    );
  }

  private toSignalSnapshot(subjectId: string, signals: string[]): SecuritySignalSnapshot {
    return Object.freeze({
      subjectId,
      signals: Object.freeze([...signals]),
      signalCount: signals.length,
    });
  }

  private toRateLimitSnapshot(
    key: string,
    bucket: RateLimitBucket,
  ): SecurityRateLimitSnapshot {
    const now = Date.now();

    return Object.freeze({
      key,
      count: bucket.count,
      resetAt: new Date(bucket.resetAt).toISOString(),
      expired: bucket.resetAt <= now,
      retryAfterMs: Math.max(bucket.resetAt - now, 0),
    });
  }

  private redisRateLimitKey(key: string) {
    const prefix = process.env.LIFENEST_RATE_LIMIT_PREFIX ?? 'lifenest:rate';
    return `${prefix}:${key}`;
  }

  private createRedisClient() {
    if (process.env.AUTH_RATE_LIMIT_BACKEND === 'memory') {
      if (requiresStrictRemoteRuntime()) {
        throw new Error('AUTH_RATE_LIMIT_BACKEND=memory is not allowed in production or staging.');
      }
      return undefined;
    }

    const redisUrl = requiredRedisUrlForSecurity();

    try {
      return new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        retryStrategy: () => null,
      });
    } catch {
      return undefined;
    }
  }
}

function requiredRedisUrlForSecurity() {
  const value = process.env.REDIS_URL?.trim();
  if (value) {
    assertNoLocalRedisUrl(value);
    return value;
  }

  if (requiresStrictRemoteRuntime()) {
    throw new Error('REDIS_URL is required for Redis-backed security rate limiting.');
  }

  return 'redis://localhost:6379';
}

function requiresStrictRemoteRuntime() {
  const nodeEnv = `${process.env.NODE_ENV || 'development'}`.trim().toLowerCase();
  return (
    nodeEnv === 'production' ||
    nodeEnv === 'staging' ||
    process.env.LIFENEST_RUNTIME_ENV_VALIDATION === 'strict'
  );
}

function assertNoLocalRedisUrl(value: string) {
  if (!requiresRemoteDependencyRuntime()) {
    return;
  }

  try {
    const parsed = new URL(value);
    if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(parsed.hostname)) {
      throw new Error('REDIS_URL must not target localhost in production or staging.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('localhost')) {
      throw error;
    }
  }
}

function requiresRemoteDependencyRuntime() {
  const nodeEnv = `${process.env.NODE_ENV || 'development'}`.trim().toLowerCase();
  return nodeEnv === 'production' || nodeEnv === 'staging';
}
