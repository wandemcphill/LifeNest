import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequireFeature } from '../feature-flags/feature-flag.decorator';
import { FeatureFlagsGuard } from '../feature-flags/feature-flags.guard';
import type { OrgCapability } from '../organizations/organizations.config';
import { OrganizationService } from '../organizations/organization.service';
import { ProtectedTransactionsService } from '../protected-transactions/protected-transactions.service';
import { OrgBookingStatus, OrgCommerceService } from './org-commerce.service';

// Staff commerce is gated behind institution_console; the consumer-facing
// catalog + book handlers override to life_network (buyers are not staff).
@UseGuards(JwtAuthGuard, FeatureFlagsGuard)
@RequireFeature('institution_console')
@Controller('organizations/:orgId')
export class OrgCommerceController {
  constructor(
    private readonly commerce: OrgCommerceService,
    private readonly organizations: OrganizationService,
    private readonly protectedTransactions: ProtectedTransactionsService,
  ) {}

  // --- service catalog (requires the bookings capability) ---

  @Post('services')
  createService(
    @Param('orgId') orgId: string,
    @Body()
    body: {
      name: string;
      priceNgn: number;
      category?: string;
      description?: string;
      branchId?: string;
      durationMinutes?: number;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertCommerceAccess(orgId, actor, 'bookings');
    return this.commerce.createListing({ ...body, organizationId: orgId });
  }

  @Get('services')
  listServices(@Param('orgId') orgId: string, @CurrentUser() actor: RequestUser) {
    this.assertCommerceAccess(orgId, actor, 'bookings');
    return this.commerce.listListings(orgId);
  }

  // Consumer-facing catalog: any signed-in user can see an org's ACTIVE services
  // to book them. Not org-membership gated (buyers are not staff); the seller
  // must hold the bookings capability.
  @Get('catalog')
  @RequireFeature('life_network')
  catalog(@Param('orgId') orgId: string, @CurrentUser() actor: RequestUser) {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    const org = this.organizations.getOrganization(orgId);
    this.organizations.assertCapability(orgId, 'bookings');
    return {
      organization: { id: org.id, name: org.name, kind: org.kind },
      services: this.commerce.listListings(orgId).filter((service) => service.active),
    };
  }

  @Post('services/:serviceId')
  updateService(
    @Param('orgId') orgId: string,
    @Param('serviceId') serviceId: string,
    @Body()
    body: {
      name?: string;
      priceNgn?: number;
      description?: string;
      category?: string;
      durationMinutes?: number;
      active?: boolean;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertCommerceAccess(orgId, actor, 'bookings');
    return this.commerce.updateListing(serviceId, body ?? {});
  }

  // --- bookings ---

  @Post('bookings')
  createBooking(
    @Param('orgId') orgId: string,
    @Body()
    body: {
      serviceListingId: string;
      customerId: string;
      scheduledFor: string;
      reference: string;
      branchId?: string;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertCommerceAccess(orgId, actor, 'bookings');
    return this.commerce.createBooking({ ...body, organizationId: orgId });
  }

  @Get('bookings')
  listBookings(@Param('orgId') orgId: string, @CurrentUser() actor: RequestUser) {
    this.assertCommerceAccess(orgId, actor, 'bookings');
    // Reconcile each escrow-backed booking against the protected-transaction so
    // staff see paid/completed sales without a manual status change.
    return this.commerce.listBookings(orgId).map((booking) => {
      if (!booking.protectedTransactionId) {
        return booking;
      }
      const escrow = this.protectedTransactions.getTransaction(booking.protectedTransactionId);
      return escrow
        ? this.commerce.reconcileEscrowStatus(booking.id, escrow.status)
        : booking;
    });
  }

  // Consumer-facing: a signed-in customer books a service and pays over escrow.
  // Not org-membership gated (the buyer is not staff) — only the seller org must
  // hold the bookings capability.
  @Post('services/:serviceId/book')
  @RequireFeature('life_network')
  async bookService(
    @Param('orgId') orgId: string,
    @Param('serviceId') serviceId: string,
    @Body()
    body: {
      scheduledFor: string;
      reference: string;
      branchId?: string;
      email?: string;
      callbackUrl?: string;
      provider?: string;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    const org = this.organizations.getOrganization(orgId);
    this.organizations.assertCapability(orgId, 'bookings');

    const booking = this.commerce.createBooking({
      organizationId: orgId,
      serviceListingId: serviceId,
      customerId: actor.id,
      scheduledFor: body?.scheduledFor,
      reference: body?.reference,
      branchId: body?.branchId,
    });

    const checkout = await this.protectedTransactions.checkout({
      buyerId: actor.id,
      amount: booking.amountNgn,
      recipientId: org.ownerUserId,
      recipientType: 'professional',
      entityType: 'healthcare_booking',
      entityId: booking.id,
      purpose: 'other',
      protectionPreference: 'escrow',
      email: body?.email,
      callbackUrl: body?.callbackUrl,
      provider: body?.provider,
      metadata: { organizationId: orgId, serviceListingId: serviceId, bookingReference: booking.reference },
    });

    const escrow = (checkout as { transaction?: { id: string; protectedReference: string; escrowFeeAmount: number } })
      .transaction;
    const linked = escrow
      ? this.commerce.attachEscrow(booking.id, {
          protectedTransactionId: escrow.id,
          protectedReference: escrow.protectedReference,
          escrowFeeAmount: escrow.escrowFeeAmount,
        })
      : booking;

    return { booking: linked, checkout };
  }

  @Post('bookings/:bookingId/status')
  updateBookingStatus(
    @Param('orgId') orgId: string,
    @Param('bookingId') bookingId: string,
    @Body() body: { status: OrgBookingStatus; paymentReference?: string },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertCommerceAccess(orgId, actor, 'bookings');
    return this.commerce.updateBookingStatus(bookingId, body?.status, body?.paymentReference);
  }

  // --- analytics (requires the analytics capability) ---

  @Get('sales')
  sales(
    @Param('orgId') orgId: string,
    @Query('start') start: string | undefined,
    @Query('end') end: string | undefined,
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertCommerceAccess(orgId, actor, 'analytics');
    return this.commerce.salesSummary(orgId, start, end);
  }

  private assertCommerceAccess(
    orgId: string,
    actor: RequestUser,
    capability: OrgCapability,
  ): void {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    this.organizations.assertCapability(orgId, capability);
    if (canManageSecurity(actor.role)) {
      return;
    }
    const org = this.organizations.getOrganization(orgId);
    const isMember =
      org.ownerUserId === actor.id ||
      this.organizations.listMembers(orgId).some((m) => m.userId === actor.id);
    if (!isMember) {
      throw new ForbiddenException('You are not a member of this organization.');
    }
  }
}
