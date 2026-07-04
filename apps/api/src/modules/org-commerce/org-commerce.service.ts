import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { OrgCommerceCommissionConfig } from './org-commerce-commission.config';

// Institution service catalog + bookings. Payments reuse the existing escrow /
// protected-transactions rails (no new money path here). Bookings are
// idempotent per (organization, reference) for offline-safe replay — same
// philosophy as the inventory movement ledger.

export type OrgBookingStatus =
  | 'requested'
  | 'confirmed'
  | 'paid'
  | 'completed'
  | 'cancelled'
  | 'no_show';

const BOOKING_STATUSES: readonly OrgBookingStatus[] = [
  'requested',
  'confirmed',
  'paid',
  'completed',
  'cancelled',
  'no_show',
];

// Allowed status transitions. Terminal states (completed/cancelled/no_show)
// cannot move on.
const BOOKING_TRANSITIONS: Record<OrgBookingStatus, OrgBookingStatus[]> = {
  requested: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['paid', 'cancelled', 'no_show'],
  paid: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: [],
};

export interface ServiceListing {
  id: string;
  organizationId: string;
  branchId?: string;
  name: string;
  description?: string;
  priceNgn: number;
  durationMinutes?: number;
  category: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrgBooking {
  id: string;
  organizationId: string;
  branchId?: string;
  serviceListingId: string;
  customerId: string;
  scheduledFor: string;
  status: OrgBookingStatus;
  amountNgn: number;
  reference: string;
  paymentReference?: string;
  // Escrow linkage — the booking pays over the existing protected-transactions
  // rails (no new money path). Status is reconciled FROM the escrow record.
  protectedTransactionId?: string;
  protectedReference?: string;
  escrowFeeAmount?: number;
  createdAt: string;
  updatedAt: string;
}

// Escrow → booking status projection. Escrow is the source of truth for money;
// the booking status only ever advances (never regresses) to match it.
const ESCROW_TO_BOOKING: Record<string, OrgBookingStatus | undefined> = {
  quoted: undefined,
  awaiting_payment: undefined,
  funded_held: 'paid',
  accepted: 'paid',
  in_progress: 'paid',
  completion_submitted: 'paid',
  release_pending: 'paid',
  auto_release_pending: 'paid',
  released: 'completed',
  refunded: 'cancelled',
  expired: 'cancelled',
  cancelled: 'cancelled',
  disputed: undefined,
};

// How far a booking has progressed, for monotonic (advance-only) reconciliation.
const BOOKING_RANK: Record<OrgBookingStatus, number> = {
  requested: 0,
  confirmed: 1,
  paid: 2,
  completed: 3,
  cancelled: 3,
  no_show: 3,
};

export interface OrgSalesSummary {
  organizationId: string;
  periodStart: string;
  periodEnd: string;
  grossNgn: number;
  commissionNgn: number;
  netNgn: number;
  bookingsCount: number;
  ordersCount: number;
  topServiceIds: string[];
}

@Injectable()
export class OrgCommerceService {
  private readonly listings = new Map<string, ServiceListing>();
  private readonly bookings = new Map<string, OrgBooking>();

  private readonly commission: OrgCommerceCommissionConfig;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() commission?: OrgCommerceCommissionConfig,
  ) {
    // Default keeps `new OrgCommerceService()` (and the direct tests) working —
    // seeds from ORG_COMMERCE_COMMISSION_PERCENT, default 10%.
    this.commission = commission ?? new OrgCommerceCommissionConfig();
  }

  // --- service listings ---

  createListing(input: {
    organizationId: string;
    name: string;
    priceNgn: number;
    category?: string;
    description?: string;
    branchId?: string;
    durationMinutes?: number;
  }): ServiceListing {
    const name = (input.name || '').trim();
    if (!name) {
      throw new BadRequestException('Service name is required.');
    }
    if (!input.organizationId) {
      throw new BadRequestException('An organization is required.');
    }
    if (!Number.isFinite(input.priceNgn) || input.priceNgn < 0) {
      throw new BadRequestException('A valid, non-negative price is required.');
    }
    const now = new Date().toISOString();
    const listing: ServiceListing = {
      id: randomUUID(),
      organizationId: input.organizationId,
      branchId: input.branchId,
      name,
      description: input.description?.trim() || undefined,
      priceNgn: Math.round(input.priceNgn),
      durationMinutes: input.durationMinutes,
      category: (input.category || 'general').trim(),
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    this.listings.set(listing.id, listing);
    void this.persistListing(listing);
    return { ...listing };
  }

  updateListing(
    listingId: string,
    input: {
      name?: string;
      priceNgn?: number;
      description?: string;
      category?: string;
      durationMinutes?: number;
      active?: boolean;
    },
  ): ServiceListing {
    const listing = this.requireListing(listingId);
    if (input.priceNgn !== undefined && (!Number.isFinite(input.priceNgn) || input.priceNgn < 0)) {
      throw new BadRequestException('A valid, non-negative price is required.');
    }
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) {
        throw new BadRequestException('Service name cannot be empty.');
      }
      listing.name = name;
    }
    if (input.priceNgn !== undefined) listing.priceNgn = Math.round(input.priceNgn);
    if (input.description !== undefined) listing.description = input.description.trim() || undefined;
    if (input.category !== undefined) listing.category = input.category.trim() || listing.category;
    if (input.durationMinutes !== undefined) listing.durationMinutes = input.durationMinutes;
    if (input.active !== undefined) listing.active = Boolean(input.active);
    listing.updatedAt = new Date().toISOString();
    void this.persistListing(listing);
    return { ...listing };
  }

  listListings(organizationId: string): ServiceListing[] {
    return [...this.listings.values()]
      .filter((l) => l.organizationId === organizationId)
      .map((l) => ({ ...l }));
  }

  // --- bookings ---

  createBooking(input: {
    organizationId: string;
    serviceListingId: string;
    customerId: string;
    scheduledFor: string;
    reference: string;
    branchId?: string;
  }): OrgBooking {
    if (!input.reference) {
      throw new BadRequestException('A booking reference (idempotency key) is required.');
    }
    // Idempotent replay: same (org, reference) returns the existing booking.
    const existing = [...this.bookings.values()].find(
      (b) => b.organizationId === input.organizationId && b.reference === input.reference,
    );
    if (existing) {
      return { ...existing };
    }

    const listing = this.requireListing(input.serviceListingId);
    if (listing.organizationId !== input.organizationId) {
      throw new BadRequestException('Service does not belong to this organization.');
    }
    if (!listing.active) {
      throw new BadRequestException('This service is not currently bookable.');
    }
    if (!input.customerId) {
      throw new BadRequestException('A customer is required.');
    }
    const scheduledFor = new Date(input.scheduledFor);
    if (Number.isNaN(scheduledFor.getTime())) {
      throw new BadRequestException('A valid scheduledFor date is required.');
    }

    const now = new Date().toISOString();
    const booking: OrgBooking = {
      id: randomUUID(),
      organizationId: input.organizationId,
      branchId: input.branchId ?? listing.branchId,
      serviceListingId: listing.id,
      customerId: input.customerId,
      scheduledFor: scheduledFor.toISOString(),
      status: 'requested',
      amountNgn: listing.priceNgn,
      reference: input.reference,
      createdAt: now,
      updatedAt: now,
    };
    this.bookings.set(booking.id, booking);
    void this.persistBooking(booking);
    return { ...booking };
  }

  updateBookingStatus(
    bookingId: string,
    nextStatus: OrgBookingStatus,
    paymentReference?: string,
  ): OrgBooking {
    const booking = this.requireBooking(bookingId);
    if (!BOOKING_STATUSES.includes(nextStatus)) {
      throw new BadRequestException(`Unknown booking status "${nextStatus}".`);
    }
    const allowed = BOOKING_TRANSITIONS[booking.status];
    if (!allowed.includes(nextStatus)) {
      throw new BadRequestException(
        `Cannot move booking from ${booking.status} to ${nextStatus}.`,
      );
    }
    booking.status = nextStatus;
    if (paymentReference) {
      booking.paymentReference = paymentReference;
    }
    booking.updatedAt = new Date().toISOString();
    void this.persistBooking(booking);
    return { ...booking };
  }

  listBookings(organizationId: string): OrgBooking[] {
    return [...this.bookings.values()]
      .filter((b) => b.organizationId === organizationId)
      .map((b) => ({ ...b }));
  }

  getBooking(bookingId: string): OrgBooking {
    return { ...this.requireBooking(bookingId) };
  }

  // Link a protected-transaction (escrow) to a booking after checkout. Moves a
  // fresh booking to `confirmed` — payment is initiated but not yet held.
  attachEscrow(
    bookingId: string,
    input: { protectedTransactionId?: string; protectedReference?: string; escrowFeeAmount?: number },
  ): OrgBooking {
    const booking = this.requireBooking(bookingId);
    booking.protectedTransactionId = input.protectedTransactionId ?? booking.protectedTransactionId;
    booking.protectedReference = input.protectedReference ?? booking.protectedReference;
    booking.paymentReference = input.protectedReference ?? booking.paymentReference;
    if (input.escrowFeeAmount !== undefined) {
      booking.escrowFeeAmount = input.escrowFeeAmount;
    }
    if (booking.status === 'requested') {
      booking.status = 'confirmed';
    }
    booking.updatedAt = new Date().toISOString();
    void this.persistBooking(booking);
    return { ...booking };
  }

  // Project the escrow record's status onto the booking. Advance-only: a booking
  // never regresses (e.g. a late `awaiting_payment` read cannot un-pay a booking).
  reconcileEscrowStatus(bookingId: string, escrowStatus: string): OrgBooking {
    const booking = this.requireBooking(bookingId);
    const target = ESCROW_TO_BOOKING[escrowStatus];
    if (target && BOOKING_RANK[target] > BOOKING_RANK[booking.status]) {
      booking.status = target;
      booking.updatedAt = new Date().toISOString();
      void this.persistBooking(booking);
    }
    return { ...booking };
  }

  // --- analytics ---

  salesSummary(
    organizationId: string,
    periodStart?: string,
    periodEnd?: string,
  ): OrgSalesSummary {
    const startMs = periodStart ? new Date(periodStart).getTime() : 0;
    const endMs = periodEnd ? new Date(periodEnd).getTime() : Date.now();

    // Revenue is recognized on paid/completed bookings within the window.
    const recognized = [...this.bookings.values()].filter((b) => {
      if (b.organizationId !== organizationId) return false;
      if (b.status !== 'paid' && b.status !== 'completed') return false;
      const created = new Date(b.createdAt).getTime();
      return created >= startMs && created <= endMs;
    });

    const grossNgn = recognized.reduce((sum, b) => sum + b.amountNgn, 0);
    const commissionNgn = Math.round(grossNgn * this.commission.getRate());

    const byService = new Map<string, number>();
    for (const b of recognized) {
      byService.set(b.serviceListingId, (byService.get(b.serviceListingId) ?? 0) + b.amountNgn);
    }
    const topServiceIds = [...byService.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id]) => id);

    return {
      organizationId,
      periodStart: startMs ? new Date(startMs).toISOString() : new Date(0).toISOString(),
      periodEnd: new Date(endMs).toISOString(),
      grossNgn,
      commissionNgn,
      netNgn: grossNgn - commissionNgn,
      bookingsCount: recognized.length,
      ordersCount: 0,
      topServiceIds,
    };
  }

  private requireListing(listingId: string): ServiceListing {
    const listing = this.listings.get(listingId);
    if (!listing) {
      throw new NotFoundException('Service listing not found.');
    }
    return listing;
  }

  private requireBooking(bookingId: string): OrgBooking {
    const booking = this.bookings.get(bookingId);
    if (!booking) {
      throw new NotFoundException('Booking not found.');
    }
    return booking;
  }

  private async persistListing(listing: ServiceListing): Promise<void> {
    const db = this.prisma as any;
    if (!db?.serviceListing?.upsert) return;
    try {
      await db.serviceListing.upsert({
        where: { id: listing.id },
        create: {
          id: listing.id,
          organizationId: listing.organizationId,
          branchId: listing.branchId,
          name: listing.name,
          description: listing.description,
          priceNgn: listing.priceNgn,
          durationMinutes: listing.durationMinutes,
          category: listing.category,
          active: listing.active,
        },
        update: {
          name: listing.name,
          description: listing.description,
          priceNgn: listing.priceNgn,
          durationMinutes: listing.durationMinutes,
          category: listing.category,
          active: listing.active,
        },
      });
    } catch {
      /* best-effort */
    }
  }

  private async persistBooking(booking: OrgBooking): Promise<void> {
    const db = this.prisma as any;
    if (!db?.orgBooking?.upsert) return;
    try {
      await db.orgBooking.upsert({
        where: { id: booking.id },
        create: {
          id: booking.id,
          organizationId: booking.organizationId,
          branchId: booking.branchId,
          serviceListingId: booking.serviceListingId,
          customerId: booking.customerId,
          scheduledFor: new Date(booking.scheduledFor),
          status: booking.status,
          amountNgn: booking.amountNgn,
          reference: booking.reference,
          paymentReference: booking.paymentReference,
          protectedTransactionId: booking.protectedTransactionId,
          protectedReference: booking.protectedReference,
          escrowFeeAmount: booking.escrowFeeAmount,
        },
        update: {
          status: booking.status,
          paymentReference: booking.paymentReference,
          protectedTransactionId: booking.protectedTransactionId,
          protectedReference: booking.protectedReference,
          escrowFeeAmount: booking.escrowFeeAmount,
        },
      });
    } catch {
      /* best-effort */
    }
  }
}
