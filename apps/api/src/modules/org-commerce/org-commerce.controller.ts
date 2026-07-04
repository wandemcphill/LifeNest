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
import type { OrgCapability } from '../organizations/organizations.config';
import { OrganizationService } from '../organizations/organization.service';
import { OrgBookingStatus, OrgCommerceService } from './org-commerce.service';

@UseGuards(JwtAuthGuard)
@Controller('organizations/:orgId')
export class OrgCommerceController {
  constructor(
    private readonly commerce: OrgCommerceService,
    private readonly organizations: OrganizationService,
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
    return this.commerce.listBookings(orgId);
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
