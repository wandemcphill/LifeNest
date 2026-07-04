import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequireFeature } from '../feature-flags/feature-flag.decorator';
import { FeatureFlagsGuard } from '../feature-flags/feature-flags.guard';
import {
  InstitutionKind,
  OrganizationService,
  OrgMemberRole,
} from './organization.service';
import { InstitutionPlanTier, OrgVerificationTier } from './organizations.config';

@UseGuards(JwtAuthGuard, FeatureFlagsGuard)
@RequireFeature('institution_console')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationService) {}

  @Post()
  create(
    @Body() body: { name: string; kind: InstitutionKind; districtCode?: string },
    @CurrentUser() actor: RequestUser,
  ) {
    this.requireUser(actor);
    return this.organizations.createOrganization({
      name: body?.name,
      kind: body?.kind,
      districtCode: body?.districtCode,
      ownerUserId: actor.id,
    });
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() actor: RequestUser) {
    this.assertMember(id, actor);
    return this.organizations.getOrganizationSummary(id);
  }

  @Post(':id/plan')
  setPlan(
    @Param('id') id: string,
    @Body() body: { tier: InstitutionPlanTier },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertManager(id, actor);
    return this.organizations.setPlanTier(id, body?.tier);
  }

  // --- Branches ---

  @Post(':id/branches')
  addBranch(
    @Param('id') id: string,
    @Body() body: { name: string; districtCode?: string; address?: string; phone?: string },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertManager(id, actor);
    return this.organizations.addBranch(id, body ?? {});
  }

  @Get(':id/branches')
  listBranches(@Param('id') id: string, @CurrentUser() actor: RequestUser) {
    this.assertMember(id, actor);
    return this.organizations.listBranches(id);
  }

  // --- Members / seats ---

  @Post(':id/members')
  invite(
    @Param('id') id: string,
    @Body() body: { email: string; role: OrgMemberRole; branchId?: string },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertManager(id, actor);
    return this.organizations.inviteMember(id, body);
  }

  @Get(':id/members')
  listMembers(@Param('id') id: string, @CurrentUser() actor: RequestUser) {
    this.assertMember(id, actor);
    return this.organizations.listMembers(id);
  }

  @Post('members/:membershipId/accept')
  accept(
    @Param('membershipId') membershipId: string,
    @CurrentUser() actor: RequestUser,
  ) {
    this.requireUser(actor);
    return this.organizations.acceptInvite(membershipId, actor.id);
  }

  @Post('members/:membershipId/role')
  updateRole(
    @Param('membershipId') membershipId: string,
    @Body() body: { role: OrgMemberRole },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertManagerForMembership(membershipId, actor);
    return this.organizations.updateMemberRole(membershipId, body?.role);
  }

  @Delete('members/:membershipId')
  remove(
    @Param('membershipId') membershipId: string,
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertManagerForMembership(membershipId, actor);
    return this.organizations.removeMember(membershipId);
  }

  // --- Verification ---

  @Post(':id/verification')
  requestVerification(
    @Param('id') id: string,
    @Body()
    body: {
      requestedTier: OrgVerificationTier;
      documentUrl?: string;
      licenseNumber?: string;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertManager(id, actor);
    return this.organizations.requestVerification(id, body);
  }

  @Post('verification/:submissionId/review')
  reviewVerification(
    @Param('submissionId') submissionId: string,
    @Body() body: { approve: boolean; note?: string },
    @CurrentUser() actor: RequestUser,
  ) {
    if (!canManageSecurity(actor?.role)) {
      throw new ForbiddenException('Only LifeNest reviewers can verify institutions.');
    }
    return this.organizations.reviewVerification(submissionId, {
      approve: Boolean(body?.approve),
      reviewerId: actor.id,
      note: body?.note,
    });
  }

  @Get(':id/capabilities')
  capabilities(@Param('id') id: string, @CurrentUser() actor: RequestUser) {
    this.assertMember(id, actor);
    return {
      capabilities: this.organizations.effectiveCapabilities(id),
      grants: this.organizations.listCapabilities(id),
    };
  }

  // --- Access helpers ---

  private requireUser(actor?: RequestUser): asserts actor is RequestUser {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
  }

  private assertMember(orgId: string, actor?: RequestUser): void {
    this.requireUser(actor);
    if (canManageSecurity(actor.role)) {
      return;
    }
    const isMember = this.organizations
      .listMembers(orgId)
      .some((m) => m.userId === actor.id);
    const isOwner = this.organizations.getOrganization(orgId).ownerUserId === actor.id;
    if (!isMember && !isOwner) {
      throw new ForbiddenException('You are not a member of this organization.');
    }
  }

  private assertManager(orgId: string, actor?: RequestUser): void {
    this.requireUser(actor);
    if (canManageSecurity(actor.role)) {
      return;
    }
    const org = this.organizations.getOrganization(orgId);
    if (org.ownerUserId === actor.id) {
      return;
    }
    const manager = this.organizations
      .listMembers(orgId)
      .some(
        (m) => m.userId === actor.id && (m.role === 'owner' || m.role === 'admin'),
      );
    if (!manager) {
      throw new ForbiddenException('Only an owner or admin can manage this organization.');
    }
  }

  private assertManagerForMembership(
    membershipId: string,
    actor?: RequestUser,
  ): void {
    this.requireUser(actor);
    if (canManageSecurity(actor.role)) {
      return;
    }
    const orgId = this.organizations.findOrgIdForMembership(membershipId);
    if (!orgId) {
      throw new ForbiddenException('You cannot manage this member.');
    }
    this.assertManager(orgId, actor);
  }
}
