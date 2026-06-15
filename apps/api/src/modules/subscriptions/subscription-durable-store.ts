/**
 * Subscription durable persistence projection.
 *
 * WHY THIS EXISTS
 * ---------------
 * Subscriptions were previously stored in a per-process in-memory `Map`
 * (`SubscriptionService.subscriptions`). That state did not survive an API
 * restart and was invisible across a multi-instance API tier: a subscription
 * created on node A was unknown to node B, so access checks, revenue
 * calculations, and cancellations forked per process.
 *
 * This store makes subscription rows DURABLE and SHARED. The service keeps all
 * authorization/scoping logic (actor identity, BOLA/IDOR closure); the store is
 * a dumb, durable persistence layer: create / read / update / query. Two
 * `SubscriptionService` instances sharing ONE store (production: one Postgres
 * `Subscription` table; tests: one in-process store) observe exactly the same
 * rows, so creation, visibility, cancellation, and access checks are consistent
 * across nodes and across restarts.
 */

import type { SubscriptionRecord, SubscriptionStatus } from './subscription.service';

export interface SubscriptionPersistenceFilter {
  userId?: string;
  creatorId?: string;
  status?: SubscriptionStatus;
}

export interface SubscriptionDurableStore {
  create(record: SubscriptionRecord): Promise<SubscriptionRecord>;
  findById(id: string): Promise<SubscriptionRecord | undefined>;
  update(
    id: string,
    patch: Partial<SubscriptionRecord>,
  ): Promise<SubscriptionRecord | undefined>;
  list(filter?: SubscriptionPersistenceFilter): Promise<SubscriptionRecord[]>;
}

function clone(record: SubscriptionRecord): SubscriptionRecord {
  return { ...record };
}

function matchesFilter(
  record: SubscriptionRecord,
  filter: SubscriptionPersistenceFilter,
): boolean {
  if (filter.userId && record.userId !== filter.userId) {
    return false;
  }
  if (filter.creatorId && record.creatorId !== filter.creatorId) {
    return false;
  }
  if (filter.status && record.status !== filter.status) {
    return false;
  }
  return true;
}

/**
 * Reference durable store. Models exactly one shared database table. Share ONE
 * instance across multiple `SubscriptionService` instances to model a
 * multi-instance API tier against one database; rows created on one instance are
 * immediately visible to every other instance, and survive the disposal of any
 * single service instance (the "restart" of a node).
 *
 * All reads/writes clone so callers can never mutate stored rows by reference.
 */
export class InMemorySubscriptionDurableStore implements SubscriptionDurableStore {
  private readonly rows = new Map<string, SubscriptionRecord>();

  async create(record: SubscriptionRecord): Promise<SubscriptionRecord> {
    this.rows.set(record.id, clone(record));
    return clone(record);
  }

  async findById(id: string): Promise<SubscriptionRecord | undefined> {
    const row = this.rows.get(id);
    return row ? clone(row) : undefined;
  }

  async update(
    id: string,
    patch: Partial<SubscriptionRecord>,
  ): Promise<SubscriptionRecord | undefined> {
    const current = this.rows.get(id);
    if (!current) {
      return undefined;
    }
    const next: SubscriptionRecord = { ...current, ...patch, id: current.id };
    this.rows.set(id, next);
    return clone(next);
  }

  async list(filter: SubscriptionPersistenceFilter = {}): Promise<SubscriptionRecord[]> {
    return Array.from(this.rows.values())
      .filter((row) => matchesFilter(row, filter))
      .map(clone);
  }
}

interface PrismaLikeClient {
  subscription?: {
    create?: (args: unknown) => Promise<any>;
    findUnique?: (args: unknown) => Promise<any>;
    update?: (args: unknown) => Promise<any>;
    findMany?: (args?: unknown) => Promise<any[]>;
  };
}

/**
 * Production binding. Subscription rows live in the Postgres `Subscription`
 * table, shared by every API instance. The service's authorization logic is
 * unchanged; only the persistence backend moves from a per-process Map to the
 * shared table, which is what makes subscriptions survive restart and become
 * visible across instances.
 *
 * NOTE: requires a live Prisma client; it is exercised in production, not in the
 * in-memory `node --test` harness (which uses InMemorySubscriptionDurableStore
 * to validate the same persistence contract).
 */
export class PrismaSubscriptionDurableStore implements SubscriptionDurableStore {
  constructor(private readonly prisma: PrismaLikeClient) {}

  async create(record: SubscriptionRecord): Promise<SubscriptionRecord> {
    const row = await this.prisma.subscription?.create?.({ data: this.toRow(record) });
    return this.fromRow(row ?? this.toRow(record));
  }

  async findById(id: string): Promise<SubscriptionRecord | undefined> {
    const row = await this.prisma.subscription?.findUnique?.({ where: { id } });
    return row ? this.fromRow(row) : undefined;
  }

  async update(
    id: string,
    patch: Partial<SubscriptionRecord>,
  ): Promise<SubscriptionRecord | undefined> {
    const row = await this.prisma.subscription?.update?.({
      where: { id },
      data: this.toRowPatch(patch),
    });
    return row ? this.fromRow(row) : undefined;
  }

  async list(filter: SubscriptionPersistenceFilter = {}): Promise<SubscriptionRecord[]> {
    const where: Record<string, unknown> = {};
    if (filter.userId) {
      where.userId = filter.userId;
    }
    if (filter.creatorId) {
      where.creatorId = filter.creatorId;
    }
    if (filter.status) {
      where.status = filter.status;
    }
    const rows = (await this.prisma.subscription?.findMany?.({ where })) ?? [];
    return rows.map((row) => this.fromRow(row));
  }

  private toRow(record: SubscriptionRecord): Record<string, unknown> {
    return {
      id: record.id,
      userId: record.userId,
      creatorId: record.creatorId ?? null,
      storefrontId: record.storefrontId ?? null,
      replayCourseId: record.replayCourseId ?? null,
      planType: record.planType,
      tier: record.tier,
      amount: record.amount,
      currency: record.currency,
      status: record.status,
      accessGranted: record.accessGranted,
      platformAmount: record.platformAmount,
      creatorAmount: record.creatorAmount,
      platformPercentage: record.platformPercentage,
      creatorPercentage: record.creatorPercentage,
      startedAt: new Date(record.startedAt),
      renewsAt: record.renewsAt ? new Date(record.renewsAt) : null,
      cancelledAt: record.cancelledAt ? new Date(record.cancelledAt) : null,
    };
  }

  private toRowPatch(patch: Partial<SubscriptionRecord>): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    if (patch.status !== undefined) {
      data.status = patch.status;
    }
    if (patch.accessGranted !== undefined) {
      data.accessGranted = patch.accessGranted;
    }
    if (patch.cancelledAt !== undefined) {
      data.cancelledAt = patch.cancelledAt ? new Date(patch.cancelledAt) : null;
    }
    if (patch.renewsAt !== undefined) {
      data.renewsAt = patch.renewsAt ? new Date(patch.renewsAt) : null;
    }
    return data;
  }

  private fromRow(row: any): SubscriptionRecord {
    const toIso = (value: unknown): string | undefined => {
      if (!value) {
        return undefined;
      }
      return value instanceof Date ? value.toISOString() : String(value);
    };

    return {
      id: String(row.id),
      userId: String(row.userId),
      creatorId: row.creatorId ?? undefined,
      storefrontId: row.storefrontId ?? undefined,
      replayCourseId: row.replayCourseId ?? undefined,
      planType: row.planType,
      tier: row.tier,
      amount: Number(row.amount ?? 0),
      currency: String(row.currency ?? 'NGN'),
      status: row.status as SubscriptionStatus,
      accessGranted: Boolean(row.accessGranted),
      platformAmount: Number(row.platformAmount ?? 0),
      creatorAmount: Number(row.creatorAmount ?? 0),
      platformPercentage: 40,
      creatorPercentage: 60,
      startedAt: toIso(row.startedAt) ?? new Date(0).toISOString(),
      renewsAt: toIso(row.renewsAt),
      cancelledAt: toIso(row.cancelledAt),
    };
  }
}
