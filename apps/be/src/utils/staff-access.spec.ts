import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { UserKind } from '@prisma/client';
import {
  STAFF_PERMISSION,
  USER_KIND,
  type StaffPermission,
  type StaffRoleSummary,
} from '@ocop/shared';
import type { AuthenticatedPrincipal } from '../types/auth';
import {
  assertNotRemovingLastManager,
  normalizeRequestedRoleIds,
  planStaffAccessUpdate,
  planStaffCreation,
  resolveStaffScoringAccess,
  validateResolvedStaffRoles,
} from './staff-access';

function makeRole(
  overrides: Partial<StaffRoleSummary> & { id: string },
): StaffRoleSummary {
  return {
    code: overrides.id.toUpperCase(),
    name: `Role ${overrides.id}`,
    isSystem: false,
    isActive: true,
    permissions: [STAFF_PERMISSION.ADMIN_VIEW],
    ...overrides,
  };
}

function makePrincipal(
  kind: (typeof USER_KIND)[keyof typeof USER_KIND],
  permissions: StaffPermission[],
  sub = 'staff-1',
): AuthenticatedPrincipal {
  return {
    sub,
    email: 'staff@example.com',
    kind,
    tokenVersion: 0,
    organizationUnitId: null,
    organizationUnit: null,
    staffPermissions: permissions,
    roles:
      kind === USER_KIND.STAFF ? [makeRole({ id: 'role-1', permissions })] : [],
  };
}

describe('staff-access pure core', () => {
  describe('resolveStaffScoringAccess', () => {
    it('resolves manage/view/score flags and rejects registrants or unauthorized staff', () => {
      const scorer = makePrincipal(
        USER_KIND.STAFF,
        [STAFF_PERMISSION.PRODUCT_SCORE],
        'judge-1',
      );
      expect(resolveStaffScoringAccess(scorer)).toEqual({
        canManage: false,
        canView: false,
        canScore: true,
        scorerUserId: 'judge-1',
      });

      const managerAndViewer = makePrincipal(
        USER_KIND.STAFF,
        [STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF, STAFF_PERMISSION.ADMIN_VIEW],
        'mgr-1',
      );
      expect(resolveStaffScoringAccess(managerAndViewer)).toEqual({
        canManage: true,
        canView: true,
        canScore: false,
        scorerUserId: 'mgr-1',
      });

      expect(() =>
        resolveStaffScoringAccess(
          makePrincipal(USER_KIND.REGISTRANT, [STAFF_PERMISSION.ADMIN_VIEW]),
        ),
      ).toThrow(ForbiddenException);
      expect(() =>
        resolveStaffScoringAccess(
          makePrincipal(USER_KIND.STAFF, [STAFF_PERMISSION.USER_MANAGE]),
        ),
      ).toThrow(ForbiddenException);
    });
  });

  describe('normalizeRequestedRoleIds', () => {
    it('trims valid unique role ids and rejects empty, blank, or duplicate inputs', () => {
      expect(normalizeRequestedRoleIds([' role-1 ', 'role-2'])).toEqual([
        'role-1',
        'role-2',
      ]);

      expect(() => normalizeRequestedRoleIds([])).toThrow(BadRequestException);
      expect(() => normalizeRequestedRoleIds(['   '])).toThrow(
        BadRequestException,
      );
      expect(() => normalizeRequestedRoleIds(['role-1', ' role-1 '])).toThrow(
        BadRequestException,
      );
    });
  });

  describe('validateResolvedStaffRoles', () => {
    const activeRole = makeRole({ id: 'role-active', code: 'VIEWER' });
    const inactiveRole = makeRole({
      id: 'role-old',
      code: 'LEGACY_ROLE',
      isActive: false,
    });

    it('rejects missing roles or newly assigning an inactive role', () => {
      expect(() =>
        validateResolvedStaffRoles(['role-active', 'missing'], [activeRole]),
      ).toThrow(
        new BadRequestException('Vai trò nội bộ được chọn không tồn tại'),
      );

      expect(() =>
        validateResolvedStaffRoles(['role-old'], [inactiveRole]),
      ).toThrow(
        new BadRequestException(
          'Không thể gán vai trò đã ngừng hoạt động (LEGACY_ROLE)',
        ),
      );
    });

    it('allows keeping an already-assigned inactive role', () => {
      expect(
        validateResolvedStaffRoles(
          ['role-old', 'role-active'],
          [inactiveRole, activeRole],
          new Set(['role-old']),
        ),
      ).toEqual([inactiveRole, activeRole]);
    });
  });

  describe('planStaffCreation', () => {
    it('returns effective permissions and rejects 0-permission role combinations', () => {
      const viewerRole = makeRole({
        id: 'r1',
        permissions: [STAFF_PERMISSION.ADMIN_VIEW],
      });
      const inactiveRole = makeRole({
        id: 'r2',
        isActive: false,
        permissions: [STAFF_PERMISSION.USER_MANAGE],
      });

      expect(planStaffCreation({ selectedRoles: [viewerRole] })).toEqual({
        permissions: [STAFF_PERMISSION.ADMIN_VIEW],
      });

      expect(() =>
        planStaffCreation({ selectedRoles: [inactiveRole] }),
      ).toThrow(
        new BadRequestException(
          'Active staff must have at least one permission',
        ),
      );
    });
  });

  describe('planStaffAccessUpdate', () => {
    const managerRole = makeRole({
      id: 'role-admin',
      permissions: [STAFF_PERMISSION.USER_MANAGE, STAFF_PERMISSION.ADMIN_VIEW],
    });
    const viewerRole = makeRole({
      id: 'role-viewer',
      permissions: [STAFF_PERMISSION.ADMIN_VIEW],
    });
    const judgeRole = makeRole({
      id: 'role-judge',
      permissions: [STAFF_PERMISSION.PRODUCT_SCORE],
    });

    it('blocks assigning staff roles to REGISTRANT, active staff with 0 permissions, and clearing organizationUnitId', () => {
      expect(() =>
        planStaffAccessUpdate({
          before: {
            kind: UserKind.REGISTRANT,
            isActive: true,
            verified: true,
            organizationUnitId: null,
            roles: [],
          },
          nextRoles: [viewerRole],
          nextIsActive: true,
          nextOrganizationUnitId: null,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        planStaffAccessUpdate({
          before: {
            kind: UserKind.STAFF,
            isActive: true,
            verified: true,
            organizationUnitId: null,
            roles: [viewerRole],
          },
          nextRoles: [makeRole({ id: 'empty', permissions: [] })],
          nextIsActive: true,
          nextOrganizationUnitId: null,
        }),
      ).toThrow(
        new BadRequestException(
          'Active staff must have at least one permission',
        ),
      );

      expect(() =>
        planStaffAccessUpdate({
          before: {
            kind: UserKind.STAFF,
            isActive: true,
            verified: true,
            organizationUnitId: 'unit-1',
            roles: [viewerRole],
          },
          nextRoles: [viewerRole],
          nextIsActive: true,
          nextOrganizationUnitId: null,
        }),
      ).toThrow(new BadRequestException('Organization unit cannot be cleared'));
    });

    it('detects no-op updates even when role ordering differs', () => {
      const plan = planStaffAccessUpdate({
        before: {
          kind: UserKind.STAFF,
          isActive: true,
          verified: true,
          organizationUnitId: 'unit-1',
          roles: [viewerRole, judgeRole],
        },
        nextRoles: [judgeRole, viewerRole],
        nextIsActive: true,
        nextOrganizationUnitId: 'unit-1',
      });

      expect(plan).toEqual({
        changed: false,
        nextIsActive: true,
        nextOrganizationUnitId: 'unit-1',
        needsLockOrganizationUnit: false,
        requiresLastManagerCheck: false,
        revokesScoringAccess: false,
      });
    });

    it('computes unit lock, last-manager check, and scoring revocation flags accurately', () => {
      const stripManagerAndScore = planStaffAccessUpdate({
        before: {
          kind: UserKind.STAFF,
          isActive: true,
          verified: true,
          organizationUnitId: 'unit-1',
          roles: [managerRole, judgeRole],
        },
        nextRoles: [viewerRole],
        nextIsActive: true,
        nextOrganizationUnitId: 'unit-2',
      });

      expect(stripManagerAndScore).toEqual({
        changed: true,
        nextIsActive: true,
        nextOrganizationUnitId: 'unit-2',
        needsLockOrganizationUnit: true,
        requiresLastManagerCheck: true,
        revokesScoringAccess: true,
      });

      const unverifiedDeactivation = planStaffAccessUpdate({
        before: {
          kind: UserKind.STAFF,
          isActive: true,
          verified: false,
          organizationUnitId: null,
          roles: [managerRole],
        },
        nextRoles: [],
        nextIsActive: false,
        nextOrganizationUnitId: null,
      });

      expect(unverifiedDeactivation.requiresLastManagerCheck).toBe(false);
      expect(unverifiedDeactivation.changed).toBe(true);
    });
  });

  describe('assertNotRemovingLastManager', () => {
    it('throws ConflictException only when check is required and count is 0', () => {
      expect(() => assertNotRemovingLastManager(true, 0)).toThrow(
        new ConflictException(
          'Cannot remove the last active verified USER_MANAGE account',
        ),
      );
      expect(() => assertNotRemovingLastManager(true, 1)).not.toThrow();
      expect(() => assertNotRemovingLastManager(false, 0)).not.toThrow();
    });
  });
});
