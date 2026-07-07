import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

// Creator→institution content licensing. Payment reuses the existing escrow /
// protected-transactions rails (entityType 'content_license') exactly like org
// bookings — no new money path. Agreements are idempotent per (listing, licensee,
// reference) for offline-safe replay.

export type LicenseUsageScope =
  | 'internal_display'
  | 'social_repost'
  | 'educational'
  | 'broadcast';

export type LicenseExclusivity = 'non_exclusive' | 'exclusive';

export type LicenseAgreementStatus =
  | 'requested'
  | 'confirmed'
  | 'paid'
  | 'granted'
  | 'cancelled';

const AGREEMENT_RANK: Record<LicenseAgreementStatus, number> = {
  requested: 0,
  confirmed: 1,
  paid: 2,
  granted: 3,
  cancelled: 3,
};

// Escrow status → agreement status projection (advance-only).
const ESCROW_TO_AGREEMENT: Record<string, LicenseAgreementStatus | undefined> = {
  quoted: undefined,
  awaiting_payment: undefined,
  funded_held: 'paid',
  accepted: 'paid',
  in_progress: 'paid',
  completion_submitted: 'paid',
  release_pending: 'paid',
  auto_release_pending: 'paid',
  released: 'granted',
  refunded: 'cancelled',
  expired: 'cancelled',
  cancelled: 'cancelled',
  disputed: undefined,
};

// An agreement counts as holding the asset (for exclusivity) unless cancelled.
const ACTIVE_AGREEMENT_STATUSES: ReadonlySet<LicenseAgreementStatus> = new Set([
  'requested',
  'confirmed',
  'paid',
  'granted',
]);

export interface LicenseRights {
  usageScope: LicenseUsageScope;
  territory: string;
  termDays: number;
  exclusivity: LicenseExclusivity;
}

export interface LicenseListing {
  id: string;
  assetId: string;
  creatorId: string;
  title: string;
  priceNgn: number;
  usageScope: LicenseUsageScope;
  territory: string;
  termDays: number;
  exclusivity: LicenseExclusivity;
  // The creator attests they hold the rights (incl. any subject consent) to
  // license this asset. A listing is only discoverable/purchasable once cleared.
  rightsCleared: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LicenseAgreement {
  id: string;
  listingId: string;
  assetId: string;
  creatorId: string;
  licenseeOrgId: string;
  amountNgn: number;
  status: LicenseAgreementStatus;
  // Frozen copy of the rights at purchase — the retained, auditable contract.
  grantedRights: LicenseRights;
  reference: string;
  startsAt: string;
  expiresAt: string;
  protectedTransactionId?: string;
  protectedReference?: string;
  paymentReference?: string;
  escrowFeeAmount?: number;
  // Set when the license is revoked (e.g. the creator withdrew consent). If funds
  // had settled, refundRequired flags a reversal to run through the dispute rails.
  revokedReason?: string;
  refundRequired?: boolean;
  createdAt: string;
  updatedAt: string;
}

const USAGE_SCOPES: ReadonlySet<string> = new Set([
  'internal_display',
  'social_repost',
  'educational',
  'broadcast',
]);

/**
 * Content-license marketplace (Phases B–C). In-memory authoritative store +
 * best-effort Prisma persistence, same durability pattern as org-commerce. The
 * platform take-rate is the `content_license` commission category, applied when
 * the escrow settles — this service only tracks the listing/agreement lifecycle.
 */
@Injectable()
export class ContentLicenseService {
  private readonly listings = new Map<string, LicenseListing>();
  private readonly agreements = new Map<string, LicenseAgreement>();

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  // --- listings ---

  createListing(input: {
    assetId: string;
    creatorId: string;
    title: string;
    priceNgn: number;
    usageScope: LicenseUsageScope;
    territory?: string;
    termDays: number;
    exclusivity?: LicenseExclusivity;
    rightsCleared?: boolean;
  }): LicenseListing {
    const title = input.title?.trim();
    if (!input.assetId) {
      throw new BadRequestException('An asset is required.');
    }
    if (!input.creatorId) {
      throw new BadRequestException('A creator is required.');
    }
    if (!title) {
      throw new BadRequestException('A listing title is required.');
    }
    if (!Number.isFinite(input.priceNgn) || input.priceNgn <= 0) {
      throw new BadRequestException('A valid, positive price is required.');
    }
    if (!USAGE_SCOPES.has(input.usageScope)) {
      throw new BadRequestException('A valid usage scope is required.');
    }
    if (!Number.isInteger(input.termDays) || input.termDays <= 0) {
      throw new BadRequestException('A positive term (days) is required.');
    }
    const now = new Date().toISOString();
    const rightsCleared = Boolean(input.rightsCleared);
    const listing: LicenseListing = {
      id: randomUUID(),
      assetId: input.assetId,
      creatorId: input.creatorId,
      title,
      priceNgn: Math.round(input.priceNgn),
      usageScope: input.usageScope,
      territory: (input.territory || 'worldwide').trim(),
      termDays: input.termDays,
      exclusivity: input.exclusivity === 'exclusive' ? 'exclusive' : 'non_exclusive',
      rightsCleared,
      // Not discoverable until the creator attests rights are cleared.
      active: rightsCleared,
      createdAt: now,
      updatedAt: now,
    };
    this.listings.set(listing.id, listing);
    void this.persistListing(listing);
    this.audit?.log({
      actorId: listing.creatorId,
      action: 'content_license.listing.created',
      entityType: 'license_listing',
      entityId: listing.id,
      metadata: { assetId: listing.assetId, priceNgn: listing.priceNgn, rightsCleared: listing.rightsCleared },
    });
    return { ...listing };
  }

  // Clear rights (or update price/active) on a listing. Clearing rights activates it.
  updateListing(
    listingId: string,
    input: { priceNgn?: number; rightsCleared?: boolean; active?: boolean },
  ): LicenseListing {
    const listing = this.requireListing(listingId);
    if (input.priceNgn !== undefined) {
      if (!Number.isFinite(input.priceNgn) || input.priceNgn <= 0) {
        throw new BadRequestException('A valid, positive price is required.');
      }
      listing.priceNgn = Math.round(input.priceNgn);
    }
    if (input.rightsCleared !== undefined) {
      listing.rightsCleared = Boolean(input.rightsCleared);
      // Clearing rights activates the listing (that's its purpose); un-clearing
      // deactivates it — unless the caller sets `active` explicitly below.
      if (input.active === undefined) {
        listing.active = listing.rightsCleared;
      }
    }
    if (input.active !== undefined) {
      listing.active = Boolean(input.active);
    }
    // A listing can never be active while rights are uncleared.
    if (!listing.rightsCleared) {
      listing.active = false;
    }
    listing.updatedAt = new Date().toISOString();
    void this.persistListing(listing);
    return { ...listing };
  }

  listListingsByCreator(creatorId: string): LicenseListing[] {
    return [...this.listings.values()]
      .filter((l) => l.creatorId === creatorId)
      .map((l) => ({ ...l }));
  }

  // Discoverable catalog: active, rights-cleared listings a licensee can buy.
  catalog(): LicenseListing[] {
    return [...this.listings.values()]
      .filter((l) => l.active && l.rightsCleared)
      .map((l) => ({ ...l }));
  }

  // --- agreements ---

  createAgreement(input: {
    listingId: string;
    licenseeOrgId: string;
    reference: string;
    now?: Date;
  }): LicenseAgreement {
    if (!input.reference) {
      throw new BadRequestException('A reference (idempotency key) is required.');
    }
    if (!input.licenseeOrgId) {
      throw new BadRequestException('A licensee organization is required.');
    }
    // Idempotent replay: same (listing, licensee, reference) returns the existing.
    const existing = [...this.agreements.values()].find(
      (a) =>
        a.listingId === input.listingId &&
        a.licenseeOrgId === input.licenseeOrgId &&
        a.reference === input.reference,
    );
    if (existing) {
      return { ...existing };
    }

    const listing = this.requireListing(input.listingId);
    if (!listing.active || !listing.rightsCleared) {
      throw new BadRequestException('This listing is not available for licensing.');
    }
    this.assertNoExclusivityConflict(listing);

    const now = input.now ?? new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + listing.termDays * 86_400_000).toISOString();
    const agreement: LicenseAgreement = {
      id: randomUUID(),
      listingId: listing.id,
      assetId: listing.assetId,
      creatorId: listing.creatorId,
      licenseeOrgId: input.licenseeOrgId,
      amountNgn: listing.priceNgn,
      status: 'requested',
      grantedRights: {
        usageScope: listing.usageScope,
        territory: listing.territory,
        termDays: listing.termDays,
        exclusivity: listing.exclusivity,
      },
      reference: input.reference,
      startsAt: nowIso,
      expiresAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.agreements.set(agreement.id, agreement);
    void this.persistAgreement(agreement);
    this.audit?.log({
      actorId: input.licenseeOrgId,
      action: 'content_license.agreement.created',
      entityType: 'license_agreement',
      entityId: agreement.id,
      metadata: {
        listingId: listing.id,
        assetId: agreement.assetId,
        creatorId: agreement.creatorId,
        amountNgn: agreement.amountNgn,
        exclusivity: agreement.grantedRights.exclusivity,
      },
    });
    return { ...agreement };
  }

  // Link the escrow record after checkout; moves a fresh agreement to `confirmed`.
  attachEscrow(
    agreementId: string,
    input: { protectedTransactionId?: string; protectedReference?: string; escrowFeeAmount?: number },
  ): LicenseAgreement {
    const agreement = this.requireAgreement(agreementId);
    agreement.protectedTransactionId =
      input.protectedTransactionId ?? agreement.protectedTransactionId;
    agreement.protectedReference = input.protectedReference ?? agreement.protectedReference;
    agreement.paymentReference = input.protectedReference ?? agreement.paymentReference;
    if (input.escrowFeeAmount !== undefined) {
      agreement.escrowFeeAmount = input.escrowFeeAmount;
    }
    if (agreement.status === 'requested') {
      agreement.status = 'confirmed';
    }
    agreement.updatedAt = new Date().toISOString();
    void this.persistAgreement(agreement);
    return { ...agreement };
  }

  // Project the escrow status onto the agreement. Advance-only.
  reconcileEscrowStatus(agreementId: string, escrowStatus: string): LicenseAgreement {
    const agreement = this.requireAgreement(agreementId);
    const target = ESCROW_TO_AGREEMENT[escrowStatus];
    if (target && AGREEMENT_RANK[target] > AGREEMENT_RANK[agreement.status]) {
      agreement.status = target;
      agreement.updatedAt = new Date().toISOString();
      void this.persistAgreement(agreement);
    }
    return { ...agreement };
  }

  listAgreementsForLicensee(licenseeOrgId: string): LicenseAgreement[] {
    return [...this.agreements.values()]
      .filter((a) => a.licenseeOrgId === licenseeOrgId)
      .map((a) => ({ ...a }));
  }

  // A creator's sales — every agreement licensing their content, across all assets.
  listAgreementsForCreator(creatorId: string): LicenseAgreement[] {
    return [...this.agreements.values()]
      .filter((a) => a.creatorId === creatorId)
      .map((a) => ({ ...a }));
  }

  getAgreement(agreementId: string): LicenseAgreement {
    return { ...this.requireAgreement(agreementId) };
  }

  // Revoke a single agreement (creator withdrew consent, takedown, dispute). The
  // license ends immediately; if funds had settled (paid/granted), refundRequired
  // flags a reversal to be run through the escrow dispute/refund rails.
  revokeAgreement(agreementId: string, reason: string, actorId?: string): LicenseAgreement {
    const agreement = this.requireAgreement(agreementId);
    if (agreement.status === 'cancelled') {
      return { ...agreement };
    }
    const settled = agreement.status === 'paid' || agreement.status === 'granted';
    agreement.status = 'cancelled';
    agreement.revokedReason = reason?.trim() || 'revoked';
    agreement.refundRequired = settled;
    agreement.updatedAt = new Date().toISOString();
    void this.persistAgreement(agreement);
    this.audit?.log({
      actorId: actorId || agreement.creatorId,
      action: 'content_license.agreement.revoked',
      entityType: 'license_agreement',
      entityId: agreement.id,
      metadata: {
        assetId: agreement.assetId,
        licenseeOrgId: agreement.licenseeOrgId,
        reason: agreement.revokedReason,
        refundRequired: agreement.refundRequired,
      },
    });
    return { ...agreement };
  }

  // Cascade: when a creator withdraws licensing consent for an asset, revoke every
  // active license on it. Returns the agreements that were revoked.
  revokeAgreementsForAsset(assetId: string, reason: string, actorId?: string): LicenseAgreement[] {
    // Also pull the asset's listings out of the catalog.
    for (const listing of this.listings.values()) {
      if (listing.assetId === assetId && listing.active) {
        listing.active = false;
        listing.rightsCleared = false;
        listing.updatedAt = new Date().toISOString();
        void this.persistListing(listing);
      }
    }
    return [...this.agreements.values()]
      .filter((a) => a.assetId === assetId && a.status !== 'cancelled')
      .map((a) => this.revokeAgreement(a.id, reason, actorId));
  }

  // Exclusivity is per-asset: an exclusive license locks the whole asset for its
  // term, and no license can be sold over an active exclusive one.
  private assertNoExclusivityConflict(listing: LicenseListing): void {
    const active = [...this.agreements.values()].filter(
      (a) => a.assetId === listing.assetId && ACTIVE_AGREEMENT_STATUSES.has(a.status),
    );
    if (listing.exclusivity === 'exclusive' && active.length > 0) {
      throw new ConflictException(
        'This asset already has an active license; an exclusive license cannot be granted.',
      );
    }
    if (active.some((a) => a.grantedRights.exclusivity === 'exclusive')) {
      throw new ConflictException(
        'This asset is under an active exclusive license and cannot be licensed again.',
      );
    }
  }

  private requireListing(listingId: string): LicenseListing {
    const listing = this.listings.get(listingId);
    if (!listing) {
      throw new NotFoundException('License listing not found.');
    }
    return listing;
  }

  private requireAgreement(agreementId: string): LicenseAgreement {
    const agreement = this.agreements.get(agreementId);
    if (!agreement) {
      throw new NotFoundException('License agreement not found.');
    }
    return agreement;
  }

  private async persistListing(listing: LicenseListing): Promise<void> {
    const db = this.prisma as any;
    if (!db?.licenseListing?.upsert) return;
    try {
      await db.licenseListing.upsert({
        where: { id: listing.id },
        create: { ...listing, createdAt: undefined, updatedAt: undefined },
        update: {
          title: listing.title,
          priceNgn: listing.priceNgn,
          rightsCleared: listing.rightsCleared,
          active: listing.active,
        },
      });
    } catch {
      /* best-effort */
    }
  }

  private async persistAgreement(agreement: LicenseAgreement): Promise<void> {
    const db = this.prisma as any;
    if (!db?.licenseAgreement?.upsert) return;
    try {
      await db.licenseAgreement.upsert({
        where: { id: agreement.id },
        create: {
          id: agreement.id,
          listingId: agreement.listingId,
          assetId: agreement.assetId,
          creatorId: agreement.creatorId,
          licenseeOrgId: agreement.licenseeOrgId,
          amountNgn: agreement.amountNgn,
          status: agreement.status,
          grantedRights: agreement.grantedRights,
          reference: agreement.reference,
          startsAt: agreement.startsAt,
          expiresAt: agreement.expiresAt,
          protectedTransactionId: agreement.protectedTransactionId,
          protectedReference: agreement.protectedReference,
          escrowFeeAmount: agreement.escrowFeeAmount,
        },
        update: {
          status: agreement.status,
          protectedTransactionId: agreement.protectedTransactionId,
          protectedReference: agreement.protectedReference,
          escrowFeeAmount: agreement.escrowFeeAmount,
        },
      });
    } catch {
      /* best-effort */
    }
  }
}
