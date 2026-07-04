// Institution service catalog + bookings. Payments reuse the existing escrow /
// protected-transactions + wallet rails (no new money path). Bookings are
// idempotent so they are offline-safe.

export interface ServiceListing {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId?: string;
  readonly name: string;
  readonly description?: string;
  readonly priceNgn: number;
  readonly durationMinutes?: number;
  readonly category: string;
  readonly active: boolean;
  readonly createdAt: string;
}

export const ORG_BOOKING_STATUSES = [
  'requested',
  'confirmed',
  'paid',
  'completed',
  'cancelled',
  'no_show',
] as const;

export type OrgBookingStatus = (typeof ORG_BOOKING_STATUSES)[number];

export interface OrgBooking {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId?: string;
  readonly serviceListingId: string;
  readonly customerId: string;
  readonly scheduledFor: string;
  readonly status: OrgBookingStatus;
  readonly amountNgn: number;
  readonly paymentReference?: string; // escrow / protected-transaction ref
  readonly protectedTransactionId?: string; // escrow record id (status source)
  readonly protectedReference?: string; // human-facing escrow reference
  readonly escrowFeeAmount?: number;
  readonly createdAt: string;
}

export interface CreateBookingInput {
  readonly organizationId: string;
  readonly serviceListingId: string;
  readonly branchId?: string;
  readonly scheduledFor: string;
  readonly reference: string; // idempotency key
}

// Institution sales summary (analytics tier).
export interface OrgSalesSummary {
  readonly organizationId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly grossNgn: number;
  readonly commissionNgn: number;
  readonly netNgn: number;
  readonly bookingsCount: number;
  readonly ordersCount: number;
  readonly topServiceIds: readonly string[];
}
