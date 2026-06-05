import { Injectable, Optional } from '@nestjs/common';
import { logRuntimeEvent } from '../../common/observability/runtime-logger';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface DistributedLeaseClaim {
  readonly acquired: boolean;
  readonly resource: string;
  readonly ownerId: string;
  readonly leaseUntil?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly holderOwnerId?: string;
}

export interface DistributedLeaseRunResult<T> {
  readonly acquired: boolean;
  readonly claim: DistributedLeaseClaim;
  readonly result?: T;
}

@Injectable()
export class DistributedLeaseService {
  private static readonly localLeases = new Map<string, {
    ownerId: string;
    leaseUntil: Date;
    metadata?: Record<string, unknown>;
  }>();

  readonly ownerId =
    process.env.LIFENEST_LEASE_OWNER_ID ||
    process.env.HOSTNAME ||
    `lifenest-${process.pid}`;

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  async acquire(
    resource: string,
    ttlMs: number,
    metadata: Record<string, unknown> = {},
  ): Promise<DistributedLeaseClaim> {
    const normalizedTtlMs = normalizeTtlMs(ttlMs);
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + normalizedTtlMs);
    const model = this.model();

    if (!model?.create || !model?.updateMany || !model?.findUnique) {
      if (this.allowLocalFallback()) {
        return this.acquireLocal(resource, leaseUntil, metadata);
      }
      throw new Error('DistributedLeaseService requires Prisma distributedLease persistence.');
    }

    try {
      const created = await model.create({
        data: {
          resource,
          ownerId: this.ownerId,
          leaseUntil,
          metadata: jsonObject(metadata),
        },
      });
      const claim = leaseClaim(resource, this.ownerId, created.leaseUntil, metadata, true);
      this.logLeaseClaim('distributed_lease.acquired', claim);
      return claim;
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }
    }

    const claimed = await model.updateMany({
      where: {
        resource,
        OR: [
          { ownerId: this.ownerId },
          { leaseUntil: { lte: now } },
        ],
      },
      data: {
        ownerId: this.ownerId,
        leaseUntil,
        metadata: jsonObject(metadata),
      },
    });

    if (claimed.count === 1) {
      const claim = leaseClaim(resource, this.ownerId, leaseUntil, metadata, true);
      this.logLeaseClaim('distributed_lease.reacquired', claim);
      return claim;
    }

    const current = await model.findUnique({ where: { resource } });
    const claim = {
      acquired: false,
      resource,
      ownerId: this.ownerId,
      holderOwnerId: current?.ownerId,
      leaseUntil: current?.leaseUntil ? toIso(current.leaseUntil) : undefined,
      metadata: recordFromJson(current?.metadata),
    };
    this.logLeaseClaim('distributed_lease.contention', claim, 'warn');
    return claim;
  }

  async renew(
    resource: string,
    ttlMs: number,
    metadata: Record<string, unknown> = {},
  ): Promise<DistributedLeaseClaim> {
    const leaseUntil = new Date(Date.now() + normalizeTtlMs(ttlMs));
    const model = this.model();

    if (!model?.updateMany || !model?.findUnique) {
      if (!this.allowLocalFallback()) {
        throw new Error('DistributedLeaseService requires Prisma distributedLease persistence.');
      }
      const current = DistributedLeaseService.localLeases.get(resource);
      if (!current || current.ownerId !== this.ownerId) {
        return {
          acquired: false,
          resource,
          ownerId: this.ownerId,
          holderOwnerId: current?.ownerId,
          leaseUntil: current?.leaseUntil.toISOString(),
          metadata: Object.freeze({ ...(current?.metadata || {}) }),
        };
      }
      DistributedLeaseService.localLeases.set(resource, {
        ownerId: this.ownerId,
        leaseUntil,
        metadata,
      });
      return leaseClaim(resource, this.ownerId, leaseUntil, metadata, true);
    }

    const renewed = await model.updateMany({
      where: { resource, ownerId: this.ownerId },
      data: {
        leaseUntil,
        metadata: jsonObject(metadata),
      },
    });

    if (renewed.count === 1) {
      const claim = leaseClaim(resource, this.ownerId, leaseUntil, metadata, true);
      this.logLeaseClaim('distributed_lease.renewed', claim);
      return claim;
    }

    const current = await model.findUnique({ where: { resource } });
    return {
      acquired: false,
      resource,
      ownerId: this.ownerId,
      holderOwnerId: current?.ownerId,
      leaseUntil: current?.leaseUntil ? toIso(current.leaseUntil) : undefined,
      metadata: recordFromJson(current?.metadata),
    };
  }

  async release(resource: string): Promise<boolean> {
    const now = new Date();
    const model = this.model();

    if (!model?.updateMany) {
      if (!this.allowLocalFallback()) {
        throw new Error('DistributedLeaseService requires Prisma distributedLease persistence.');
      }
      const current = DistributedLeaseService.localLeases.get(resource);
      if (!current || current.ownerId !== this.ownerId) {
        return false;
      }
      DistributedLeaseService.localLeases.set(resource, {
        ...current,
        leaseUntil: now,
      });
      return true;
    }

    const released = await model.updateMany({
      where: { resource, ownerId: this.ownerId },
      data: {
        leaseUntil: now,
        metadata: jsonObject({ releasedAt: now.toISOString() }),
      },
    });

    const releasedSuccessfully = released.count === 1;
    logRuntimeEvent({
      event: releasedSuccessfully ? 'distributed_lease.released' : 'distributed_lease.release_skipped',
      level: releasedSuccessfully ? 'info' : 'warn',
      correlation: { schedulerLeaseId: resource },
      metadata: {
        resource,
        ownerId: this.ownerId,
        released: releasedSuccessfully,
      },
    });
    return releasedSuccessfully;
  }

  async withLease<T>(
    resource: string,
    ttlMs: number,
    work: (claim: DistributedLeaseClaim) => Promise<T> | T,
    metadata: Record<string, unknown> = {},
  ): Promise<DistributedLeaseRunResult<T>> {
    const claim = await this.acquire(resource, ttlMs, metadata);

    if (!claim.acquired) {
      return { acquired: false, claim };
    }

    const result = await work(claim);
    return { acquired: true, claim, result };
  }

  async observe(resource: string): Promise<DistributedLeaseClaim | undefined> {
    const model = this.model();

    if (!model?.findUnique) {
      const current = DistributedLeaseService.localLeases.get(resource);
      return current
        ? leaseClaim(resource, this.ownerId, current.leaseUntil, current.metadata, false, current.ownerId)
        : undefined;
    }

    const current = await model.findUnique({ where: { resource } });
    return current
      ? leaseClaim(resource, this.ownerId, current.leaseUntil, recordFromJson(current.metadata), false, current.ownerId)
      : undefined;
  }

  private acquireLocal(
    resource: string,
    leaseUntil: Date,
    metadata: Record<string, unknown>,
  ): DistributedLeaseClaim {
    const now = Date.now();
    const current = DistributedLeaseService.localLeases.get(resource);

    if (
      current &&
      current.ownerId !== this.ownerId &&
      current.leaseUntil.getTime() > now
    ) {
      const claim = {
        acquired: false,
        resource,
        ownerId: this.ownerId,
        holderOwnerId: current.ownerId,
        leaseUntil: current.leaseUntil.toISOString(),
        metadata: Object.freeze({ ...(current.metadata || {}) }),
      };
      this.logLeaseClaim('distributed_lease.local_contention', claim, 'warn');
      return claim;
    }

    DistributedLeaseService.localLeases.set(resource, {
      ownerId: this.ownerId,
      leaseUntil,
      metadata,
    });
    const claim = leaseClaim(resource, this.ownerId, leaseUntil, metadata, true);
    this.logLeaseClaim('distributed_lease.local_acquired', claim);
    return claim;
  }

  private model(): any | undefined {
    try {
      return this.prisma?.distributedLease;
    } catch {
      return undefined;
    }
  }

  private allowLocalFallback(): boolean {
    return process.env.NODE_ENV === 'test' || process.env.LIFENEST_ALLOW_LOCAL_LEASES === 'true';
  }

  private logLeaseClaim(
    event: string,
    claim: DistributedLeaseClaim,
    level: 'info' | 'warn' | 'error' = 'info',
  ): void {
    logRuntimeEvent({
      event,
      level,
      correlation: { schedulerLeaseId: claim.resource },
      metadata: {
        resource: claim.resource,
        ownerId: claim.ownerId,
        holderOwnerId: claim.holderOwnerId,
        leaseUntil: claim.leaseUntil,
        acquired: claim.acquired,
        metadata: claim.metadata,
      },
    });
  }
}

function leaseClaim(
  resource: string,
  ownerId: string,
  leaseUntil: Date | string | undefined,
  metadata: Record<string, unknown> | undefined,
  acquired: boolean,
  holderOwnerId?: string,
): DistributedLeaseClaim {
  return Object.freeze({
    acquired,
    resource,
    ownerId,
    holderOwnerId,
    leaseUntil: leaseUntil ? toIso(leaseUntil) : undefined,
    metadata: Object.freeze({ ...(metadata || {}) }),
  });
}

function normalizeTtlMs(ttlMs: number): number {
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
    return 30_000;
  }

  return Math.floor(ttlMs);
}

function jsonObject(value: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value));
}

function recordFromJson(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  return JSON.parse(JSON.stringify(value));
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const code = 'code' in error ? (error as { code?: unknown }).code : undefined;
  if (code === 'P2002') {
    return true;
  }

  const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
  return /unique|duplicate/i.test(message);
}
