import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  STAFF_PERMISSION,
  USER_KIND,
  type StaffRoleSummary,
} from '@ocop/shared';
import { AuthRepository } from '../repositories/auth.repository';
import { AccountGuard } from './account.guard';
import { RoleGuard } from './role.guard';

const context = (user: object) => ({
  getHandler: () => null,
  getClass: () => null,
  switchToHttp: () => ({ getRequest: () => ({ user }) }),
});

const role = (
  code: string,
  permissions: StaffRoleSummary['permissions'],
  isActive = true,
): StaffRoleSummary => ({
  id: `role-${code.toLowerCase()}`,
  code,
  name: code,
  isSystem: code === 'ADMIN' || code === 'VIEWER' || code === 'JUDGE',
  isActive,
  permissions,
});

describe('database staff permissions & RBAC guards (#72)', () => {
  const reflectorFor = (opts: {
    userKinds?: string[];
    permissions?: string[];
    permissionsAny?: string[];
  }) =>
    ({
      getAllAndOverride: (key: string) => {
        if (key === 'userKinds') return opts.userKinds;
        if (key === 'permissions') return opts.permissions;
        if (key === 'permissionsAny') return opts.permissionsAny;
        return undefined;
      },
    }) as unknown as Reflector;

  it('enforces granular StaffPermission from active roles and never grants PRODUCT_SCORE implicitly', () => {
    const adminUser = {
      kind: USER_KIND.STAFF,
      roles: [
        role('ADMIN', [
          STAFF_PERMISSION.ADMIN_VIEW,
          STAFF_PERMISSION.USER_MANAGE,
          STAFF_PERMISSION.PRODUCT_REVIEW,
        ]),
        role('DISABLED_SCORER', [STAFF_PERMISSION.PRODUCT_SCORE], false),
      ],
    };
    expect(
      new RoleGuard(
        reflectorFor({ permissions: [STAFF_PERMISSION.ADMIN_VIEW] }),
      ).canActivate(context(adminUser) as never),
    ).toBe(true);
    expect(() =>
      new RoleGuard(
        reflectorFor({ permissions: [STAFF_PERMISSION.PRODUCT_SCORE] }),
      ).canActivate(context(adminUser) as never),
    ).toThrow(ForbiddenException);
    expect(() =>
      new RoleGuard(
        reflectorFor({ permissions: [STAFF_PERMISSION.RESULT_PUBLISH] }),
      ).canActivate(context(adminUser) as never),
    ).toThrow(ForbiddenException);
  });

  it('strictly isolates REGISTRANT from staff permissions and blocks STAFF on REGISTRANT routes', () => {
    const poisonedRegistrant = {
      kind: USER_KIND.REGISTRANT,
      roles: [
        role('ADMIN', [
          STAFF_PERMISSION.USER_MANAGE,
          STAFF_PERMISSION.ADMIN_VIEW,
        ]),
      ],
      staffPermissions: [
        STAFF_PERMISSION.USER_MANAGE,
        STAFF_PERMISSION.ADMIN_VIEW,
      ],
    };
    expect(() =>
      new RoleGuard(
        reflectorFor({ permissions: [STAFF_PERMISSION.ADMIN_VIEW] }),
      ).canActivate(context(poisonedRegistrant) as never),
    ).toThrow(ForbiddenException);
    expect(() =>
      new RoleGuard(
        reflectorFor({
          permissionsAny: [
            STAFF_PERMISSION.ADMIN_VIEW,
            STAFF_PERMISSION.PRODUCT_SCORE,
          ],
        }),
      ).canActivate(context(poisonedRegistrant) as never),
    ).toThrow(ForbiddenException);
    expect(
      new RoleGuard(
        reflectorFor({ userKinds: [USER_KIND.REGISTRANT] }),
      ).canActivate(context(poisonedRegistrant) as never),
    ).toBe(true);

    const staffUsers = [
      {
        kind: USER_KIND.STAFF,
        roles: [
          role('ADMIN', [
            STAFF_PERMISSION.USER_MANAGE,
            STAFF_PERMISSION.ADMIN_VIEW,
          ]),
        ],
      },
      {
        kind: USER_KIND.STAFF,
        roles: [
          role('VIEWER', [
            STAFF_PERMISSION.ADMIN_VIEW,
            STAFF_PERMISSION.PRODUCT_REVIEW,
          ]),
        ],
      },
      {
        kind: USER_KIND.STAFF,
        roles: [role('JUDGE', [STAFF_PERMISSION.PRODUCT_SCORE])],
      },
    ];
    for (const staffUser of staffUsers) {
      expect(() =>
        new RoleGuard(
          reflectorFor({ userKinds: [USER_KIND.REGISTRANT] }),
        ).canActivate(context(staffUser) as never),
      ).toThrow(ForbiddenException);
    }
  });

  it('supports combined active roles and permissionsAny checks', () => {
    const chairJudge = {
      kind: USER_KIND.STAFF,
      roles: [
        role('VIEWER', [
          STAFF_PERMISSION.ADMIN_VIEW,
          STAFF_PERMISSION.PRODUCT_REVIEW,
        ]),
        role('CUSTOM_SCORER', [STAFF_PERMISSION.PRODUCT_SCORE]),
      ],
    };
    expect(
      new RoleGuard(
        reflectorFor({ permissions: [STAFF_PERMISSION.PRODUCT_REVIEW] }),
      ).canActivate(context(chairJudge) as never),
    ).toBe(true);
    expect(
      new RoleGuard(
        reflectorFor({ permissions: [STAFF_PERMISSION.PRODUCT_SCORE] }),
      ).canActivate(context(chairJudge) as never),
    ).toBe(true);
    expect(
      new RoleGuard(
        reflectorFor({
          permissionsAny: [
            STAFF_PERMISSION.ADMIN_VIEW,
            STAFF_PERMISSION.PRODUCT_SCORE,
          ],
        }),
      ).canActivate(context(chairJudge) as never),
    ).toBe(true);
  });

  it('replaces token roles/permissions and unit with current DB values in AccountGuard', async () => {
    const token = {
      sub: 'u',
      kind: USER_KIND.STAFF,
      email: 'old',
      tokenVersion: 3,
      roles: [role('ADMIN', [STAFF_PERMISSION.USER_MANAGE])],
      staffPermissions: [STAFF_PERMISSION.USER_MANAGE],
      organizationUnitId: 'old',
    };
    const dbRoles = [role('CUSTOM_JUDGE', [STAFF_PERMISSION.PRODUCT_SCORE])];
    const repository = {
      findUserById: jest.fn().mockResolvedValue({
        kind: USER_KIND.STAFF,
        roles: dbRoles,
        email: 'current',
        verified: true,
        isActive: true,
        tokenVersion: 3,
        staffPermissions: [STAFF_PERMISSION.PRODUCT_SCORE],
        organizationUnitId: 'unit',
        organizationUnit: { id: 'unit', code: 'U', name: 'Unit' },
      }),
    };
    await new AccountGuard(repository as unknown as AuthRepository).canActivate(
      context(token) as never,
    );
    expect(token).toMatchObject({
      kind: USER_KIND.STAFF,
      email: 'current',
      roles: dbRoles,
      staffPermissions: [STAFF_PERMISSION.PRODUCT_SCORE],
      organizationUnitId: 'unit',
    });
  });

  it('rejects a stale token version, inactive accounts, and unverified accounts', async () => {
    for (const state of [
      { tokenVersion: 4 },
      { isActive: false },
      { verified: false },
    ]) {
      const repository = {
        findUserById: jest.fn().mockResolvedValue({
          verified: true,
          isActive: true,
          tokenVersion: 3,
          ...state,
        }),
      };
      await expect(
        new AccountGuard(repository as unknown as AuthRepository).canActivate(
          context({ sub: 'u', tokenVersion: 3 }) as never,
        ),
      ).rejects.toThrow(UnauthorizedException);
    }
  });
});
