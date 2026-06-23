import { Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { normalizeAuthRole, type AuthRole } from "../../common/auth/roles";
import type { VerificationSubjectType } from "./verification.service";

/**
 * Professional role elevation.
 *
 * WHY THIS EXISTS
 * ---------------
 * `User.role` was only ever written once — hard-coded to `'user'` at
 * registration (auth.service.ts). The verification lifecycle persisted approval
 * records but never granted the approved subject any platform role, so a
 * verified doctor / pharmacist / laboratory / hospital / creator could never
 * pass `RolesGuard` (which checks `User.role`, resolved fresh from the database
 * by `JwtStrategy.validate()` on every request).
 *
 * This service closes that gap: when a verification reaches `approved`, the
 * submitting user's `User.role` is elevated to the role implied by the
 * verification subject type. Because the JWT strategy re-reads `User.role` from
 * the database on every authenticated request, the elevated role takes effect
 * on the next request WITHOUT requiring re-login or a token refresh (the stale
 * `role` claim baked into an existing access token is never consulted for
 * authorization — see jwt.strategy.ts).
 */

export type ElevatableRole = Extract<
  AuthRole,
  "doctor" | "pharmacist" | "laboratory" | "hospital" | "creator"
>;

/**
 * Verification subject type -> platform role granted on approval.
 *
 * `storefront` is intentionally absent: a storefront is a commercial entity, not
 * a personal credential, so approving one never changes the owner's role.
 * The generic `professional` subject (submitted with a professional license)
 * maps to `doctor`; more specific clinical subjects map directly.
 */
const SUBJECT_TYPE_ROLE: Partial<
  Record<VerificationSubjectType, ElevatableRole>
> = {
  professional: "doctor",
  pharmacy: "pharmacist",
  hospital: "hospital",
  lab: "laboratory",
  laboratory: "laboratory",
  creator: "creator",
};

/**
 * Privilege ranking. Used purely to PREVENT ACCIDENTAL DOWNGRADE: an elevation
 * never reduces an account below its current privilege and never touches
 * staff roles (`moderator`, `admin`). Same-rank professional roles are also not
 * silently swapped.
 */
const ROLE_RANK: Record<string, number> = {
  user: 0,
  creator: 1,
  doctor: 2,
  pharmacist: 2,
  hospital: 2,
  laboratory: 2,
  moderator: 3,
  admin: 4,
};

export function subjectTypeToElevatedRole(
  subjectType: VerificationSubjectType | undefined,
): ElevatableRole | undefined {
  if (!subjectType) {
    return undefined;
  }
  return SUBJECT_TYPE_ROLE[subjectType];
}

export interface RoleElevationInput {
  readonly userId?: string;
  readonly subjectType: VerificationSubjectType;
  /** Optional explicit target, overrides the subject-type mapping. */
  readonly targetRole?: ElevatableRole;
}

export type RoleElevationReason =
  | "missing_user"
  | "subject_not_role_bearing"
  | "prisma_unavailable"
  | "user_not_found"
  | "already_elevated"
  | "downgrade_protected";

export interface RoleElevationResult {
  readonly elevated: boolean;
  readonly userId?: string;
  readonly previousRole?: AuthRole;
  readonly nextRole?: AuthRole;
  readonly reason?: RoleElevationReason;
}

type PrismaUserClient = {
  user?: {
    findUnique?: (args: unknown) => Promise<{ role?: unknown } | null>;
    update?: (args: unknown) => Promise<{ role?: unknown }>;
  };
};

@Injectable()
export class ProfessionalRoleElevationService {
  constructor(@Optional() private readonly prisma?: PrismaService) {}

  /**
   * Elevate the submitting user's `User.role` when a verification is approved.
   * Idempotent and downgrade-safe. Returns a structured result describing what
   * happened (and why, when no elevation occurred) so callers can audit it.
   */
  async elevateOnApproval(
    input: RoleElevationInput,
  ): Promise<RoleElevationResult> {
    const userId = input.userId;
    if (!userId) {
      return { elevated: false, reason: "missing_user" };
    }

    const target =
      input.targetRole ?? subjectTypeToElevatedRole(input.subjectType);
    if (!target) {
      return { elevated: false, userId, reason: "subject_not_role_bearing" };
    }

    const prisma = this.prisma as unknown as PrismaUserClient | undefined;
    if (!prisma?.user?.findUnique || !prisma?.user?.update) {
      return { elevated: false, userId, reason: "prisma_unavailable" };
    }

    const current = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (!current) {
      return { elevated: false, userId, reason: "user_not_found" };
    }

    const previousRole = normalizeAuthRole(current.role) ?? "user";

    // Downgrade protection: already at (or above) the target privilege.
    if (previousRole === target) {
      return {
        elevated: false,
        userId,
        previousRole,
        nextRole: previousRole,
        reason: "already_elevated",
      };
    }
    if ((ROLE_RANK[previousRole] ?? 0) >= (ROLE_RANK[target] ?? 0)) {
      return {
        elevated: false,
        userId,
        previousRole,
        nextRole: previousRole,
        reason: "downgrade_protected",
      };
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { role: target },
      select: { role: true },
    });

    return {
      elevated: true,
      userId,
      previousRole,
      nextRole: normalizeAuthRole(updated.role) ?? target,
    };
  }
}
