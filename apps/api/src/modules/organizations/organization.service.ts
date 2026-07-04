import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CAPABILITY_MIN_VERIFICATION,
  InstitutionPlanTier,
  OrgCapability,
  OrgVerificationTier,
  PLAN_BRANCH_LIMITS,
  PLAN_CAPABILITIES,
  PLAN_SEAT_LIMITS,
  verificationTierMeets,
} from './organizations.config';

export type InstitutionKind =
  | 'hospital'
  | 'clinic'
  | 'pharmacy'
  | 'laboratory'
  | 'blood_bank'
  | 'fertility_clinic'
  | 'ngo'
  | 'government_health'
  | 'red_cross';

export type OrgMemberRole =
  | 'owner'
  | 'admin'
  | 'ops'
  | 'clinician'
  | 'front_desk'
  | 'pharmacist'
  | 'lab_tech';

export type OrgMembershipStatus = 'invited' | 'active' | 'suspended' | 'removed';

export interface OrganizationRecord {
  id: string;
  name: string;
  kind: InstitutionKind;
  verificationTier: OrgVerificationTier;
  planTier: InstitutionPlanTier;
  districtCode?: string;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface BranchRecord {
  id: string;
  organizationId: string;
  name: string;
  isPrimary: boolean;
  districtCode?: string;
  address?: string;
  phone?: string;
  createdAt: string;
}

export interface MembershipRecord {
  id: string;
  organizationId: string;
  branchId?: string;
  userId?: string;
  email: string;
  role: OrgMemberRole;
  status: OrgMembershipStatus;
  invitedAt: string;
  joinedAt?: string;
}

export interface CapabilityGrantRecord {
  organizationId: string;
  capability: OrgCapability;
  grantedByPlan: boolean;
  grantedAt: string;
}

interface VerificationSubmissionRecord {
  id: string;
  organizationId: string;
  requestedTier: OrgVerificationTier;
  documentUrl?: string;
  licenseNumber?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerId?: string;
  reviewNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

/**
 * Institution identity: one verified Organization, capability-gated. Reuses the
 * existing hospital/clinic/lab identity elsewhere in the app — capabilities are
 * grants on this single entity, never a forked "blood-bank hospital".
 *
 * In-memory authoritative store with best-effort Prisma persistence (the durable
 * write is guarded by `(prisma as any)` so it runs on the server without local
 * `prisma generate`, and is skipped in unit tests where prisma is absent).
 */
@Injectable()
export class OrganizationService {
  private readonly organizations = new Map<string, OrganizationRecord>();
  private readonly branches = new Map<string, BranchRecord[]>();
  private readonly memberships = new Map<string, MembershipRecord[]>();
  private readonly grants = new Map<string, CapabilityGrantRecord[]>();
  private readonly submissions = new Map<string, VerificationSubmissionRecord>();

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  // --- Organizations ---

  async createOrganization(input: {
    name: string;
    kind: InstitutionKind;
    districtCode?: string;
    ownerUserId: string;
  }): Promise<OrganizationRecord> {
    const name = (input.name || '').trim();
    if (!name) {
      throw new BadRequestException('Organization name is required.');
    }
    if (!input.ownerUserId) {
      throw new BadRequestException('An owner is required to create an organization.');
    }

    const now = new Date().toISOString();
    const org: OrganizationRecord = {
      id: randomUUID(),
      name,
      kind: input.kind,
      verificationTier: 'self_declared',
      planTier: 'free',
      districtCode: input.districtCode,
      ownerUserId: input.ownerUserId,
      createdAt: now,
      updatedAt: now,
    };
    this.organizations.set(org.id, org);

    // Primary branch.
    const branch: BranchRecord = {
      id: randomUUID(),
      organizationId: org.id,
      name: 'Main branch',
      isPrimary: true,
      districtCode: input.districtCode,
      createdAt: now,
    };
    this.branches.set(org.id, [branch]);

    // Owner seat.
    const owner: MembershipRecord = {
      id: randomUUID(),
      organizationId: org.id,
      branchId: branch.id,
      userId: input.ownerUserId,
      email: '',
      role: 'owner',
      status: 'active',
      invitedAt: now,
      joinedAt: now,
    };
    this.memberships.set(org.id, [owner]);

    // Grant free-tier capabilities.
    this.applyPlanCapabilities(org.id, 'free');

    await this.persistOrganization(org, branch, owner);
    return org;
  }

  getOrganization(id: string): OrganizationRecord {
    const org = this.organizations.get(id);
    if (!org) {
      throw new NotFoundException('Organization not found.');
    }
    return org;
  }

  getOrganizationSummary(id: string) {
    const org = this.getOrganization(id);
    const members = this.memberships.get(id) ?? [];
    const branches = this.branches.get(id) ?? [];
    return {
      ...org,
      capabilities: this.effectiveCapabilities(id),
      seatCount: members.filter((m) => m.status !== 'removed').length,
      branchCount: branches.length,
    };
  }

  async setPlanTier(
    id: string,
    tier: InstitutionPlanTier,
  ): Promise<OrganizationRecord> {
    const org = this.getOrganization(id);

    // Guard downgrades that would breach the new plan's limits.
    const members = (this.memberships.get(id) ?? []).filter(
      (m) => m.status !== 'removed',
    );
    const seatLimit = PLAN_SEAT_LIMITS[tier];
    if (seatLimit !== null && members.length > seatLimit) {
      throw new BadRequestException(
        `Cannot downgrade: ${members.length} seats exceed the ${tier} limit of ${seatLimit}. Remove seats first.`,
      );
    }
    const branchLimit = PLAN_BRANCH_LIMITS[tier];
    const branchCount = (this.branches.get(id) ?? []).length;
    if (branchLimit !== null && branchCount > branchLimit) {
      throw new BadRequestException(
        `Cannot downgrade: ${branchCount} branches exceed the ${tier} limit of ${branchLimit}.`,
      );
    }

    org.planTier = tier;
    org.updatedAt = new Date().toISOString();
    this.applyPlanCapabilities(id, tier);
    await this.persistOrganizationUpdate(org);
    return org;
  }

  // --- Branches ---

  async addBranch(
    orgId: string,
    input: {
      name?: string;
      districtCode?: string;
      address?: string;
      phone?: string;
    },
  ): Promise<BranchRecord> {
    const org = this.getOrganization(orgId);
    const existing = this.branches.get(orgId) ?? [];
    const limit = PLAN_BRANCH_LIMITS[org.planTier];
    if (limit !== null && existing.length >= limit) {
      throw new ForbiddenException(
        `The ${org.planTier} plan allows up to ${limit} branch(es). Upgrade to add more.`,
      );
    }
    if (existing.length >= 1 && !this.hasCapability(orgId, 'multi_branch')) {
      throw new ForbiddenException(
        'Multiple branches require a plan with the multi_branch capability.',
      );
    }

    const branch: BranchRecord = {
      id: randomUUID(),
      organizationId: orgId,
      name: (input.name || '').trim() || 'Branch',
      isPrimary: false,
      districtCode: input.districtCode,
      address: input.address,
      phone: input.phone,
      createdAt: new Date().toISOString(),
    };
    this.branches.set(orgId, [...existing, branch]);
    await this.persistBranch(branch);
    return branch;
  }

  listBranches(orgId: string): BranchRecord[] {
    this.getOrganization(orgId);
    return [...(this.branches.get(orgId) ?? [])];
  }

  // --- Memberships / seats ---

  async inviteMember(
    orgId: string,
    input: { email: string; role: OrgMemberRole; branchId?: string },
  ): Promise<MembershipRecord> {
    const org = this.getOrganization(orgId);
    const email = (input.email || '').trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('A member email is required.');
    }
    if (input.role === 'owner') {
      throw new BadRequestException('There can only be one owner.');
    }

    const members = this.memberships.get(orgId) ?? [];
    if (members.some((m) => m.email === email && m.status !== 'removed')) {
      throw new BadRequestException('That email is already a member or invited.');
    }

    const seatLimit = PLAN_SEAT_LIMITS[org.planTier];
    const active = members.filter((m) => m.status !== 'removed').length;
    if (seatLimit !== null && active >= seatLimit) {
      throw new ForbiddenException(
        `The ${org.planTier} plan includes ${seatLimit} seats. Upgrade or free a seat to invite more staff.`,
      );
    }

    const membership: MembershipRecord = {
      id: randomUUID(),
      organizationId: orgId,
      branchId: input.branchId,
      email,
      role: input.role,
      status: 'invited',
      invitedAt: new Date().toISOString(),
    };
    this.memberships.set(orgId, [...members, membership]);
    await this.persistMembership(membership);
    return membership;
  }

  async acceptInvite(
    membershipId: string,
    userId: string,
  ): Promise<MembershipRecord> {
    const membership = this.findMembership(membershipId);
    if (membership.status !== 'invited') {
      throw new BadRequestException('This invite is no longer pending.');
    }
    membership.userId = userId;
    membership.status = 'active';
    membership.joinedAt = new Date().toISOString();
    await this.persistMembershipUpdate(membership);
    return membership;
  }

  async updateMemberRole(
    membershipId: string,
    role: OrgMemberRole,
  ): Promise<MembershipRecord> {
    if (role === 'owner') {
      throw new BadRequestException('Ownership cannot be reassigned here.');
    }
    const membership = this.findMembership(membershipId);
    if (membership.role === 'owner') {
      throw new ForbiddenException('The owner role cannot be changed.');
    }
    membership.role = role;
    await this.persistMembershipUpdate(membership);
    return membership;
  }

  async removeMember(membershipId: string): Promise<MembershipRecord> {
    const membership = this.findMembership(membershipId);
    if (membership.role === 'owner') {
      throw new ForbiddenException('The owner seat cannot be removed.');
    }
    membership.status = 'removed';
    await this.persistMembershipUpdate(membership);
    return membership;
  }

  listMembers(orgId: string): MembershipRecord[] {
    this.getOrganization(orgId);
    return (this.memberships.get(orgId) ?? []).filter(
      (m) => m.status !== 'removed',
    );
  }

  // --- Verification ---

  async requestVerification(
    orgId: string,
    input: {
      requestedTier: OrgVerificationTier;
      documentUrl?: string;
      licenseNumber?: string;
    },
  ): Promise<VerificationSubmissionRecord> {
    this.getOrganization(orgId);
    if (input.requestedTier === 'self_declared') {
      throw new BadRequestException('Nothing to verify for the self-declared tier.');
    }
    const submission: VerificationSubmissionRecord = {
      id: randomUUID(),
      organizationId: orgId,
      requestedTier: input.requestedTier,
      documentUrl: input.documentUrl,
      licenseNumber: input.licenseNumber,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.submissions.set(submission.id, submission);
    await this.persistSubmission(submission);
    return submission;
  }

  async reviewVerification(
    submissionId: string,
    input: { approve: boolean; reviewerId: string; note?: string },
  ): Promise<VerificationSubmissionRecord> {
    const submission = this.submissions.get(submissionId);
    if (!submission) {
      throw new NotFoundException('Verification submission not found.');
    }
    if (submission.status !== 'pending') {
      throw new BadRequestException('This submission has already been reviewed.');
    }
    submission.status = input.approve ? 'approved' : 'rejected';
    submission.reviewerId = input.reviewerId;
    submission.reviewNote = input.note;
    submission.reviewedAt = new Date().toISOString();

    if (input.approve) {
      const org = this.getOrganization(submission.organizationId);
      org.verificationTier = submission.requestedTier;
      org.updatedAt = new Date().toISOString();
      await this.persistOrganizationUpdate(org);
    }
    await this.persistSubmissionUpdate(submission);
    return submission;
  }

  // --- Capabilities ---

  /**
   * A capability is effective only if it is granted AND the org's verification
   * tier meets any minimum required for it. This is the platform-wide gate other
   * modules (bookings, emergency requests) call.
   */
  hasCapability(orgId: string, capability: OrgCapability): boolean {
    const org = this.organizations.get(orgId);
    if (!org) {
      return false;
    }
    const granted = (this.grants.get(orgId) ?? []).some(
      (g) => g.capability === capability,
    );
    if (!granted) {
      return false;
    }
    const required = CAPABILITY_MIN_VERIFICATION[capability];
    return !required || verificationTierMeets(org.verificationTier, required);
  }

  assertCapability(orgId: string, capability: OrgCapability): void {
    if (!this.hasCapability(orgId, capability)) {
      throw new ForbiddenException(
        `This action requires the "${capability}" capability (check the plan and verification tier).`,
      );
    }
  }

  listCapabilities(orgId: string): CapabilityGrantRecord[] {
    this.getOrganization(orgId);
    return [...(this.grants.get(orgId) ?? [])];
  }

  effectiveCapabilities(orgId: string): OrgCapability[] {
    return (this.grants.get(orgId) ?? [])
      .map((g) => g.capability)
      .filter((c) => this.hasCapability(orgId, c));
  }

  private applyPlanCapabilities(orgId: string, tier: InstitutionPlanTier): void {
    const now = new Date().toISOString();
    const addons = (this.grants.get(orgId) ?? []).filter((g) => !g.grantedByPlan);
    const planGrants: CapabilityGrantRecord[] = PLAN_CAPABILITIES[tier].map(
      (capability) => ({
        organizationId: orgId,
        capability,
        grantedByPlan: true,
        grantedAt: now,
      }),
    );
    // Merge, de-duplicating by capability (add-ons win to keep their flag).
    const merged = new Map<OrgCapability, CapabilityGrantRecord>();
    for (const g of planGrants) merged.set(g.capability, g);
    for (const g of addons) merged.set(g.capability, g);
    this.grants.set(orgId, [...merged.values()]);
  }

  findOrgIdForMembership(membershipId: string): string | undefined {
    for (const list of this.memberships.values()) {
      const found = list.find((m) => m.id === membershipId);
      if (found) {
        return found.organizationId;
      }
    }
    return undefined;
  }

  private findMembership(membershipId: string): MembershipRecord {
    for (const list of this.memberships.values()) {
      const found = list.find((m) => m.id === membershipId);
      if (found) {
        return found;
      }
    }
    throw new NotFoundException('Membership not found.');
  }

  // --- Best-effort durable persistence (guarded; no-op without prisma) ---

  private get db(): any | undefined {
    return this.prisma as any;
  }

  private async persistOrganization(
    org: OrganizationRecord,
    branch: BranchRecord,
    owner: MembershipRecord,
  ): Promise<void> {
    if (!this.db?.organization?.create) {
      return;
    }
    try {
      await this.db.organization.create({
        data: {
          id: org.id,
          name: org.name,
          kind: org.kind,
          verificationTier: org.verificationTier,
          planTier: org.planTier,
          districtCode: org.districtCode,
          ownerUserId: org.ownerUserId,
        },
      });
      await this.db.organizationBranch?.create?.({
        data: {
          id: branch.id,
          organizationId: branch.organizationId,
          name: branch.name,
          isPrimary: branch.isPrimary,
          districtCode: branch.districtCode,
        },
      });
      await this.db.orgMembership?.create?.({
        data: {
          id: owner.id,
          organizationId: owner.organizationId,
          branchId: owner.branchId,
          userId: owner.userId,
          email: owner.email,
          role: owner.role,
          status: owner.status,
        },
      });
    } catch {
      // Durable write is best-effort; in-memory store stays authoritative.
    }
  }

  private async persistOrganizationUpdate(
    org: OrganizationRecord,
  ): Promise<void> {
    if (!this.db?.organization?.update) return;
    try {
      await this.db.organization.update({
        where: { id: org.id },
        data: { planTier: org.planTier, verificationTier: org.verificationTier },
      });
    } catch {
      /* best-effort */
    }
  }

  private async persistBranch(branch: BranchRecord): Promise<void> {
    if (!this.db?.organizationBranch?.create) return;
    try {
      await this.db.organizationBranch.create({
        data: {
          id: branch.id,
          organizationId: branch.organizationId,
          name: branch.name,
          isPrimary: branch.isPrimary,
          districtCode: branch.districtCode,
          address: branch.address,
          phone: branch.phone,
        },
      });
    } catch {
      /* best-effort */
    }
  }

  private async persistMembership(m: MembershipRecord): Promise<void> {
    if (!this.db?.orgMembership?.create) return;
    try {
      await this.db.orgMembership.create({
        data: {
          id: m.id,
          organizationId: m.organizationId,
          branchId: m.branchId,
          userId: m.userId,
          email: m.email,
          role: m.role,
          status: m.status,
        },
      });
    } catch {
      /* best-effort */
    }
  }

  private async persistMembershipUpdate(m: MembershipRecord): Promise<void> {
    if (!this.db?.orgMembership?.update) return;
    try {
      await this.db.orgMembership.update({
        where: { id: m.id },
        data: {
          role: m.role,
          status: m.status,
          userId: m.userId,
          joinedAt: m.joinedAt ? new Date(m.joinedAt) : undefined,
        },
      });
    } catch {
      /* best-effort */
    }
  }

  private async persistSubmission(
    s: VerificationSubmissionRecord,
  ): Promise<void> {
    if (!this.db?.orgVerificationSubmission?.create) return;
    try {
      await this.db.orgVerificationSubmission.create({
        data: {
          id: s.id,
          organizationId: s.organizationId,
          requestedTier: s.requestedTier,
          documentUrl: s.documentUrl,
          licenseNumber: s.licenseNumber,
          status: s.status,
        },
      });
    } catch {
      /* best-effort */
    }
  }

  private async persistSubmissionUpdate(
    s: VerificationSubmissionRecord,
  ): Promise<void> {
    if (!this.db?.orgVerificationSubmission?.update) return;
    try {
      await this.db.orgVerificationSubmission.update({
        where: { id: s.id },
        data: {
          status: s.status,
          reviewerId: s.reviewerId,
          reviewNote: s.reviewNote,
          reviewedAt: s.reviewedAt ? new Date(s.reviewedAt) : undefined,
        },
      });
    } catch {
      /* best-effort */
    }
  }
}
