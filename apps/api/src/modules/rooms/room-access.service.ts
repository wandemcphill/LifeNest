import { randomUUID } from 'crypto';
import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SubscriptionService } from '../subscriptions/subscription.service';
import { WalletService } from '../wallet/wallet.service';

export type RoomAccessType = 'FREE' | 'SUBSCRIPTION' | 'ONE_TIME' | 'INVITE_ONLY';
export type RoomAccessGrantType = 'purchase' | 'invite';

export const ROOM_ACCESS_TYPES: ReadonlyArray<RoomAccessType> = [
  'FREE',
  'SUBSCRIPTION',
  'ONE_TIME',
  'INVITE_ONLY',
];

export interface RoomAccessContext {
  readonly roomId: string;
  readonly hostId: string;
  readonly accessType: RoomAccessType;
}

export interface AccessDecision {
  readonly allowed: boolean;
  readonly reason:
    | 'host'
    | 'admin'
    | 'free'
    | 'subscription_active'
    | 'grant_active'
    | 'subscription_required'
    | 'purchase_required'
    | 'invite_required';
}

interface MemoryGrant {
  roomId: string;
  userId: string;
  grantType: RoomAccessGrantType;
  revoked: boolean;
  expiresAt?: number;
}

/**
 * Phase 8 — server-side room entitlement. The single source of truth for whether
 * a user may join a non-FREE room. Hosts and security admins always pass; other
 * users are gated by the room's accessType:
 *   FREE         → open
 *   SUBSCRIPTION → active creator subscription (Phase 9)
 *   ONE_TIME     → a 'purchase' grant
 *   INVITE_ONLY  → an 'invite' grant
 */
@Injectable()
export class RoomAccessService {
  private readonly grants = new Map<string, MemoryGrant>();

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly subscriptions?: SubscriptionService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly wallet?: WalletService,
  ) {}

  async checkAccess(
    room: RoomAccessContext,
    opts: { userId: string; isAdmin?: boolean },
  ): Promise<AccessDecision> {
    if (opts.userId && opts.userId === room.hostId) {
      return { allowed: true, reason: 'host' };
    }
    if (opts.isAdmin) {
      return { allowed: true, reason: 'admin' };
    }

    switch (room.accessType) {
      case 'FREE':
        return { allowed: true, reason: 'free' };
      case 'SUBSCRIPTION': {
        const active = this.subscriptions
          ? await this.subscriptions.hasActiveCreatorSubscription(opts.userId, room.hostId)
          : false;
        return active
          ? { allowed: true, reason: 'subscription_active' }
          : { allowed: false, reason: 'subscription_required' };
      }
      case 'ONE_TIME':
        return (await this.hasGrant(room.roomId, opts.userId, 'purchase'))
          ? { allowed: true, reason: 'grant_active' }
          : { allowed: false, reason: 'purchase_required' };
      case 'INVITE_ONLY':
        return (await this.hasGrant(room.roomId, opts.userId, 'invite'))
          ? { allowed: true, reason: 'grant_active' }
          : { allowed: false, reason: 'invite_required' };
      default:
        return { allowed: false, reason: 'invite_required' };
    }
  }

  async assertCanJoin(room: RoomAccessContext, opts: { userId: string; isAdmin?: boolean }): Promise<AccessDecision> {
    const decision = await this.checkAccess(room, opts);
    if (!decision.allowed) {
      throw new ForbiddenException(this.message(decision.reason));
    }
    return decision;
  }

  async grantPurchase(input: {
    roomId: string;
    userId: string;
    hostId?: string;
    reference?: string;
    amountNgn?: number;
    expiresAt?: Date;
    actorId?: string;
  }): Promise<void> {
    // Settle payment FIRST so a failed charge (e.g. insufficient balance) aborts
    // before any access is granted. Wallet-direct: debit the buyer, then split to
    // the host at the room_access commission rate. Idempotent per reference.
    await this.settlePurchase(input);

    await this.grant(input.roomId, input.userId, 'purchase', {
      reference: input.reference,
      amountNgn: input.amountNgn,
      expiresAt: input.expiresAt,
    });
    this.audit?.log({
      actorId: input.actorId || input.userId,
      action: 'room.access.purchased',
      entityType: 'room_access_grant',
      entityId: `${input.roomId}:${input.userId}`,
      metadata: { roomId: input.roomId, userId: input.userId, amountNgn: input.amountNgn, reference: input.reference },
    });
  }

  // Charges the buyer and pays the host (minus the room_access platform cut).
  // No-op when unpriced or when the wallet/host isn't available, so a free or
  // legacy grant still works.
  private async settlePurchase(input: {
    roomId: string;
    userId: string;
    hostId?: string;
    amountNgn?: number;
    reference?: string;
  }): Promise<void> {
    const amount = input.amountNgn;
    if (!this.wallet || !input.hostId || !amount || amount <= 0) {
      return;
    }
    if (input.hostId === input.userId) {
      throw new Error('The host already has access to this room.');
    }
    const ref = input.reference || `room_access:${input.roomId}:${input.userId}`;
    await this.wallet.recordDebit({
      accountId: input.userId,
      accountType: 'customer',
      amount,
      reference: `${ref}:debit`,
      reason: 'adjustment',
      metadata: { kind: 'room_access', roomId: input.roomId, hostId: input.hostId },
    });
    await this.wallet.settlePayment({
      amount,
      recipientId: input.hostId,
      recipientType: 'creator',
      reference: `${ref}:settle`,
      purpose: 'room_access',
      metadata: { roomId: input.roomId, buyerId: input.userId },
    });
  }

  async grantInvite(input: { roomId: string; userId: string; invitedBy: string; expiresAt?: Date }): Promise<void> {
    await this.grant(input.roomId, input.userId, 'invite', {
      invitedBy: input.invitedBy,
      expiresAt: input.expiresAt,
    });
    this.audit?.log({
      actorId: input.invitedBy,
      action: 'room.access.invited',
      entityType: 'room_access_grant',
      entityId: `${input.roomId}:${input.userId}`,
      metadata: { roomId: input.roomId, userId: input.userId, invitedBy: input.invitedBy },
    });
  }

  async revokeGrant(roomId: string, userId: string, grantType: RoomAccessGrantType, actorId?: string): Promise<void> {
    const key = this.key(roomId, userId, grantType);
    const grant = this.grants.get(key);
    if (grant) {
      grant.revoked = true;
    }
    const client: any = this.prisma;
    if (client?.roomAccessGrant) {
      await client.roomAccessGrant
        .updateMany({ where: { roomId, userId, grantType }, data: { revokedAt: new Date() } })
        .catch(() => undefined);
    }
    this.audit?.log({
      actorId,
      action: 'room.access.revoked',
      entityType: 'room_access_grant',
      entityId: `${roomId}:${userId}`,
      metadata: { roomId, userId, grantType },
    });
  }

  private async grant(
    roomId: string,
    userId: string,
    grantType: RoomAccessGrantType,
    extra: { reference?: string; amountNgn?: number; invitedBy?: string; expiresAt?: Date },
  ): Promise<void> {
    this.grants.set(this.key(roomId, userId, grantType), {
      roomId,
      userId,
      grantType,
      revoked: false,
      expiresAt: extra.expiresAt ? extra.expiresAt.getTime() : undefined,
    });
    const client: any = this.prisma;
    if (client?.roomAccessGrant) {
      await client.roomAccessGrant
        .upsert({
          where: { roomId_userId_grantType: { roomId, userId, grantType } },
          update: { revokedAt: null, reference: extra.reference ?? null, amountNgn: extra.amountNgn ?? null, invitedBy: extra.invitedBy ?? null, expiresAt: extra.expiresAt ?? null },
          create: {
            id: randomUUID(),
            roomId,
            userId,
            grantType,
            reference: extra.reference ?? null,
            amountNgn: extra.amountNgn ?? null,
            invitedBy: extra.invitedBy ?? null,
            expiresAt: extra.expiresAt ?? null,
          },
        })
        .catch(() => undefined);
    }
  }

  private async hasGrant(roomId: string, userId: string, grantType: RoomAccessGrantType): Promise<boolean> {
    const local = this.grants.get(this.key(roomId, userId, grantType));
    if (local && !local.revoked && !this.isExpired(local.expiresAt)) {
      return true;
    }
    const client: any = this.prisma;
    if (client?.roomAccessGrant) {
      const row = await client.roomAccessGrant
        .findUnique({ where: { roomId_userId_grantType: { roomId, userId, grantType } } })
        .catch(() => null);
      if (row && !row.revokedAt && !this.isExpired(row.expiresAt ? new Date(row.expiresAt).getTime() : undefined)) {
        return true;
      }
    }
    return false;
  }

  private isExpired(expiresAt?: number): boolean {
    return typeof expiresAt === 'number' && expiresAt <= Date.now();
  }

  private key(roomId: string, userId: string, grantType: RoomAccessGrantType): string {
    return `${roomId}:${userId}:${grantType}`;
  }

  private message(reason: AccessDecision['reason']): string {
    switch (reason) {
      case 'subscription_required':
        return 'An active subscription is required to join this room.';
      case 'purchase_required':
        return 'This room requires a one-time purchase to join.';
      case 'invite_required':
        return 'This room is invite-only.';
      default:
        return 'You do not have access to this room.';
    }
  }
}
