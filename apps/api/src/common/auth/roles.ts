export const AUTH_ROLES = [
  'user',
  'creator',
  'doctor',
  'pharmacist',
  'hospital',
  'laboratory',
  'moderator',
  'admin',
] as const;

export type AuthRole = (typeof AUTH_ROLES)[number];

export const PRIVILEGED_AUTH_ROLES: readonly AuthRole[] = [
  'doctor',
  'pharmacist',
  'hospital',
  'laboratory',
  'moderator',
  'admin',
];

export const SECURITY_ADMIN_ROLES: readonly AuthRole[] = ['moderator', 'admin'];
export const PLATFORM_ADMIN_ROLES: readonly AuthRole[] = ['admin'];

const AUTH_ROLE_SET = new Set<string>(AUTH_ROLES);

export function isAuthRole(role: unknown): role is AuthRole {
  return typeof role === 'string' && AUTH_ROLE_SET.has(role);
}

export function normalizeAuthRole(role: unknown): AuthRole | undefined {
  if (typeof role !== 'string') {
    return undefined;
  }

  const normalized = role.trim().toLowerCase();
  return isAuthRole(normalized) ? normalized : undefined;
}

export function hasAnyRole(role: unknown, allowedRoles: readonly AuthRole[] = []): boolean {
  const normalizedRole = normalizeAuthRole(role);
  return Boolean(normalizedRole && allowedRoles.includes(normalizedRole));
}

export function hasEveryRole(role: unknown, requiredRoles: readonly AuthRole[] = []): boolean {
  const normalizedRole = normalizeAuthRole(role);
  return requiredRoles.length === 0 || Boolean(normalizedRole && requiredRoles.every((required) => required === normalizedRole));
}

export function isPrivilegedRole(role: unknown): boolean {
  return hasAnyRole(role, PRIVILEGED_AUTH_ROLES);
}

export function canManageSecurity(role: unknown): boolean {
  return hasAnyRole(role, SECURITY_ADMIN_ROLES);
}

export function canAdministerPlatform(role: unknown): boolean {
  return hasAnyRole(role, PLATFORM_ADMIN_ROLES);
}
