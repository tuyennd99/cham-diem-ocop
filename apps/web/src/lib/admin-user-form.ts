import {
  accessOf,
  USER_KIND,
  type StaffRoleSummary,
  type UpdateAdminUserStaffAccessInput,
  type UserKind,
} from '@ocop/shared';

export function staffRoleIdsForForm(roleIds: readonly string[]): string[] {
  return [...new Set(roleIds.map((id) => id.trim()).filter(Boolean))];
}

export function staffAccessPayloadForForm(
  input: UpdateAdminUserStaffAccessInput,
): UpdateAdminUserStaffAccessInput {
  return {
    roleIds: staffRoleIdsForForm(input.roleIds),
    organizationUnitId: input.organizationUnitId,
    reason: input.reason,
  };
}

export function staffAccessWouldRevokeSession(
  current:
    | {
        kind: UserKind;
        roles?: readonly StaffRoleSummary[];
        organizationUnitId: string | null;
      }
    | null
    | undefined,
  nextRoles: readonly StaffRoleSummary[],
  nextOrganizationUnitId: string | null,
): boolean {
  if (!current || current.kind !== USER_KIND.STAFF) return false;
  const currentScope = accessOf({ kind: current.kind, roles: current.roles }).scopeKey;
  const nextScope = accessOf({ kind: USER_KIND.STAFF, roles: nextRoles }).scopeKey;
  return current.organizationUnitId !== nextOrganizationUnitId || currentScope !== nextScope;
}
