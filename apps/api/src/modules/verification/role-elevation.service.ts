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
 * subject user's `User.role` is elevated. Both the USER IDENTITY and the TARGET
 * ROLE are derived from DURABLE data (the persisted `ProfessionalProfile` /
 * verification subject) rather than trusting the client-supplied subjectType —
 * a pharmacist who submitted as "professional" is elevated to `pharmacist`, not
 * `doctor` (ISSUE 5) — and an admin-driven approval that carries no
 * `submittedBy` still resolves the owning user from the professional profile
 * (ISSUE 3).
 *
 * Because the JWT strategy re-reads `User.role` from the database on every
 * authenticated request, the elevated role takes effect on the next request
 * WITHOUT re-login (the stale `role` claim in an existing token is never
 * consulted for authorization — see jwt.strategy.ts).
 */

export type ElevatableRole = Extract<
  AuthRole,
  "doctor" | "pharmacist" | "laboratory" | "hospital" | "creator"
>;

/**
 * Structural (non-ambiguous) verification subject types map directly. The
 * generic `professional` subject is intentionally ABSENT here: its concrete
 * role is derived from durable profile data, never from the bare subjectType.
 * `storefront` is absent because a storefront is a commercial entity, not a
 * personal role.
 */
const STRUCTURAL_SUBJECT_ROLE: Partial<
  Record<VerificationSubjectType, ElevatableRole>
> = {
  pharmacy: "pharmacist",
  hospital: "hospital",
  lab: "laboratory",
  laboratory: "laboratory",
  creator: "creator",
};

/**
 * Privilege ranking. Prevents ACCIDENTAL DOWNGRADE: an elevation never reduces
 * an account below its current privilege and never touches staff roles
 * (`moderator`, `admin`). Same-rank professional roles are also not swapped.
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

/**
 * Back-compat structural mapping (used by tests and external callers that only
 * have a subjectType). The generic `professional` maps to the clinical default
 * `doctor`; durable derivation (deriveTargetRole) refines it when a profile is
 * available.
 */
export function subjectTypeToElevatedRole(
  subjectType: VerificationSubjectType | undefined,
): ElevatableRole | undefined {
  if (!subjectType) {
    return undefined;
  }
  if (subjectType === "professional") {
    return "doctor";
  }
  return STRUCTURAL_SUBJECT_ROLE[subjectType];
}

/** Map a free-text professional-profile role string to a platform role. */
function profileRoleToElevatedRole(role: unknown): ElevatableRole | undefined {
  if (typeof role !== "string") {
    return undefined;
  }
  const normalized = role.trim().toLowerCase();
  if (!normalized) {
    return undefined;
  }
  if (normalized.includes("pharmac")) {
    return "pharmacist";
  }
  if (normalized.includes("lab")) {
    return "laboratory";
  }
  if (normalized.includes("hospital")) {
    return "hospital";
  }
  if (
    normalized.includes("doctor") ||
    normalized.includes("physician") ||
    normalized.includes("clinician") ||
    normalized.includes("medical") ||
    normalized.includes("nurse") ||
    normalized.includes("therap") ||
    normalized.includes("carer") ||
    normalized.includes("care")
  ) {
    return "doctor";
  }
  // Fall back to the strict role vocabulary if it is already a platform role.
  const asAuthRole = normalizeAuthRole(normalized);
  if (
    asAuthRole === "doctor" ||
    asAuthRole === "pharmacist" ||
    asAuthRole === "laboratory" ||
    asAuthRole === "hospital" ||
    asAuthRole === "creator"
  ) {
    return asAuthRole;
  }
  return undefined;
}

/** Map a HealthcareProviderCategory enum value to a platform role. */
function categoryToElevatedRole(category: unknown): ElevatableRole | undefined {
  if (typeof category !== "string") {
    return undefined;
  }
  const normalized = category.trim().toLowerCase();
  if (normalized.includes("pharmac")) {
    return "pharmacist";
  }
  if (normalized.includes("lab")) {
    return "laboratory";
  }
  // Every clinical/care category in HealthcareProviderCategory maps to the only
  // clinical platform role available.
  return "doctor";
}

interface ProfessionalProfileLike {
  readonly userId?: unknown;
  readonly role?: unknown;
  readonly primaryCategory?: unknown;
}

/**
 * Resolve the target role from durable data. Structural subjects (pharmacy,
 * hospital, lab, creator) are trusted; the ambiguous `professional` subject is
 * resolved from the persisted profile's role / primary category so a pharmacist
 * is never elevated to doctor.
 */
function deriveTargetRole(
  subjectType: VerificationSubjectType,
  profile: ProfessionalProfileLike | null,
): ElevatableRole | undefined {
  if (subjectType !== "professional") {
    return STRUCTURAL_SUBJECT_ROLE[subjectType];
  }
  return (
    profileRoleToElevatedRole(profile?.role) ??
    categoryToElevatedRole(profile?.primaryCategory) ??
    "doctor"
  );
}

export interface RoleElevationInput {
  /** Submitter user id, when the verification was self-submitted. */
  readonly userId?: string;
  readonly subjectType: VerificationSubjectType;
  /** Durable subject id (e.g. professional profile id) for identity derivation. */
  readonly subjectId?: string;
  /** Optional explicit target, overrides derivation (used by tests/back-compat). */
  readonly targetRole?: ElevatableRole;
}

export type RoleElevationReason =
  | "user_unresolved"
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
  readonly targetRole?: ElevatableRole;
  readonly reason?: RoleElevationReason;
}

type PrismaElevationClient = {
  user?: {
    findUnique?: (args: unknown) => Promise<{ role?: unknown } | null>;
    update?: (args: unknown) => Promise<{ role?: unknown }>;
  };
  professionalProfile?: {
    findFirst?: (args: unknown) => Promise<ProfessionalProfileLike | null>;
  };
};

@Injectable()
export class ProfessionalRoleElevationService {
  constructor(@Optional() private readonly prisma?: PrismaService) {}

  /**
   * Elevate the subject user's `User.role` when a verification is approved.
   * Idempotent and downgrade-safe. Identity and target role are derived from
   * durable data. Persistence errors PROPAGATE (the promise rejects) so callers
   * can surface or log them — there is no silent-success path.
   */
  async elevateOnApproval(
    input: RoleElevationInput,
  ): Promise<RoleElevationResult> {
    const prisma = this.prisma as unknown as PrismaElevationClient | undefined;
    if (!prisma?.user?.findUnique || !prisma?.user?.update) {
      return { elevated: false, userId: input.userId, reason: "prisma_unavailable" };
    }

    // Durable subject context (for professional identity + role derivation).
    const profile = await this.loadProfile(prisma, input);

    const userId = input.userId ?? this.optionalString(profile?.userId);
    if (!userId) {
      return { elevated: false, reason: "user_unresolved" };
    }

    const target =
      input.targetRole ?? deriveTargetRole(input.subjectType, profile);
    if (!target) {
      return { elevated: false, userId, reason: "subject_not_role_bearing" };
    }

    const current = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (!current) {
      return { elevated: false, userId, targetRole: target, reason: "user_not_found" };
    }

    const previousRole = normalizeAuthRole(current.role) ?? "user";

    if (previousRole === target) {
      return {
        elevated: false,
        userId,
        previousRole,
        nextRole: previousRole,
        targetRole: target,
        reason: "already_elevated",
      };
    }
    if ((ROLE_RANK[previousRole] ?? 0) >= (ROLE_RANK[target] ?? 0)) {
      return {
        elevated: false,
        userId,
        previousRole,
        nextRole: previousRole,
        targetRole: target,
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
      targetRole: target,
    };
  }

  private async loadProfile(
    prisma: PrismaElevationClient,
    input: RoleElevationInput,
  ): Promise<ProfessionalProfileLike | null> {
    if (input.subjectType !== "professional") {
      return null;
    }
    const finder = prisma.professionalProfile?.findFirst;
    if (!finder) {
      return null;
    }
    const candidates = [input.subjectId, input.userId].filter(
      (value): value is string => Boolean(value),
    );
    if (candidates.length === 0) {
      return null;
    }
    return finder({
      where: {
        OR: [
          { id: { in: candidates } },
          { userId: { in: candidates } },
        ],
      },
      select: { userId: true, role: true, primaryCategory: true },
    });
  }

  private optionalString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim().length > 0
      ? value
      : undefined;
  }
}
