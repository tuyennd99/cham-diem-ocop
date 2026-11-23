import {
  accessOf,
  isEnumValue,
  satisfiesAccess,
  STAFF_PERMISSION,
  USER_KIND,
  type OrganizationUnitSummary,
  type StaffPermission,
  type StaffRoleSummary,
  type UserKind,
} from '@ocop/shared';
import type { Session, SessionUser } from '../types/auth';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isOrganizationUnit(value: unknown): value is OrganizationUnitSummary {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.code === 'string' &&
    typeof value.name === 'string'
  );
}

function parseStaffRoleSummary(value: unknown): StaffRoleSummary | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.code !== 'string') {
    return null;
  }
  const rawPerms = Array.isArray(value.permissions) ? value.permissions : [];
  const permissions = rawPerms.filter((p): p is StaffPermission =>
    isEnumValue(STAFF_PERMISSION, p),
  );
  return {
    id: value.id,
    code: value.code,
    name: typeof value.name === 'string' ? value.name : value.code,
    isSystem: value.isSystem === true,
    isActive: value.isActive !== false,
    permissions,
  };
}

export function normalizeSession(value: unknown): Session | null {
  if (!isRecord(value) || typeof value.accessToken !== 'string' || !isRecord(value.user)) {
    return null;
  }
  const user = value.user;
  if (typeof user.id !== 'string' || !isEnumValue(USER_KIND, user.kind)) {
    return null;
  }

  const kind: UserKind = user.kind;
  const rawRoles = Array.isArray(user.roles)
    ? user.roles
        .map(parseStaffRoleSummary)
        .filter((role): role is StaffRoleSummary => role !== null)
    : undefined;
  const rawPerms = Array.isArray(user.staffPermissions)
    ? user.staffPermissions.filter((p): p is StaffPermission => isEnumValue(STAFF_PERMISSION, p))
    : undefined;

  const access = accessOf({
    kind,
    roles: rawRoles,
    staffPermissions: rawPerms,
  });

  const sessionUser: SessionUser = {
    id: user.id,
    email: typeof user.email === 'string' ? user.email : '',
    fullName: typeof user.fullName === 'string' ? user.fullName : '',
    phone: typeof user.phone === 'string' ? user.phone : null,
    kind,
    roles: access.roles.map((role) => ({
      ...role,
      permissions: [...role.permissions],
    })),
    verified: user.verified === true,
    staffPermissions: [...access.permissions],
    organizationUnitId:
      typeof user.organizationUnitId === 'string' ? user.organizationUnitId : null,
    organizationUnit: isOrganizationUnit(user.organizationUnit) ? user.organizationUnit : null,
  };
  return { accessToken: value.accessToken, user: sessionUser };
}

export function parseStoredSession(serialized: string | null): Session | null {
  if (!serialized) return null;
  try {
    return normalizeSession(JSON.parse(serialized) as unknown);
  } catch {
    return null;
  }
}

export function serializeSession(session: Session): string {
  return JSON.stringify(normalizeSession(session));
}

export function getSessionScope(session: Session | null): string {
  if (!session) return '';
  return [session.user.id, session.accessToken, accessOf(session.user).scopeKey].join(':');
}

export function hasStaffPermission(
  user: Pick<SessionUser, 'kind' | 'roles' | 'staffPermissions'> | null | undefined,
  permission: StaffPermission,
): boolean {
  return satisfiesAccess(user, { allPermissions: [permission] });
}

export function hasAnyStaffPermission(
  user: Pick<SessionUser, 'kind' | 'roles' | 'staffPermissions'> | null | undefined,
  permissions: readonly StaffPermission[],
): boolean {
  return satisfiesAccess(user, { anyPermission: permissions });
}

export function isRegistrantUser(
  user: Pick<SessionUser, 'kind' | 'roles' | 'staffPermissions'> | null | undefined,
): boolean {
  return satisfiesAccess(user, { kind: USER_KIND.REGISTRANT });
}

export function isStaffUser(
  user: Pick<SessionUser, 'kind' | 'roles' | 'staffPermissions'> | null | undefined,
): boolean {
  return satisfiesAccess(user, { kind: USER_KIND.STAFF });
}
