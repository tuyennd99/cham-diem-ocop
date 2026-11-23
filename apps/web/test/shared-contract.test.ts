import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  accessOf,
  enumValues,
  isEnumValue,
  parseEnum,
  planStaffRolePermissions,
  PRODUCT_STATUS,
  satisfiesAccess,
  SORT_DIRECTION,
  STAFF_PERMISSION,
  toWireContract,
  USER_KIND,
  type StaffRoleSummary,
} from '@ocop/shared';

describe('@ocop/shared enum utilities and toWireContract (#75)', () => {
  it('enumValues preserves key declaration order, freezes output, and caches by reference', () => {
    const customMap = {
      FIRST: 'first',
      SECOND: 'second',
      THIRD: 'third',
    } as const;

    const values = enumValues(customMap);
    assert.deepEqual(values, ['first', 'second', 'third']);
    assert.equal(Object.isFrozen(values), true);
    assert.equal(enumValues(customMap), values);
    assert.equal(enumValues(PRODUCT_STATUS), enumValues(PRODUCT_STATUS));
  });

  it('isEnumValue and parseEnum handle valid, invalid, fallback, and edge inputs without throwing', () => {
    assert.equal(isEnumValue(SORT_DIRECTION, 'asc'), true);
    assert.equal(isEnumValue(SORT_DIRECTION, 'desc'), true);
    assert.equal(isEnumValue(SORT_DIRECTION, 'ASC'), false);
    assert.equal(isEnumValue(SORT_DIRECTION, null), false);
    assert.equal(isEnumValue(SORT_DIRECTION, undefined), false);
    assert.equal(isEnumValue(SORT_DIRECTION, 42), false);
    assert.equal(isEnumValue(SORT_DIRECTION, {}), false);
    assert.equal(isEnumValue(SORT_DIRECTION, 'toString'), false);

    assert.equal(parseEnum(SORT_DIRECTION, 'asc'), 'asc');
    assert.equal(parseEnum(SORT_DIRECTION, 'unknown'), undefined);
    assert.equal(parseEnum(SORT_DIRECTION, null, SORT_DIRECTION.DESC), 'desc');
    assert.equal(parseEnum(SORT_DIRECTION, { bad: true }, SORT_DIRECTION.ASC), 'asc');
  });

  it('toWireContract normalizes nested Dates, preserves primitives/nulls, avoids mutating input, and rejects invalid Dates or cycles', () => {
    interface SampleContract {
      id: string;
      createdAt: string;
      deletedAt: string | null;
      flag: boolean;
      count: number;
      nested: {
        updatedAt: string;
        tags: string[];
      };
      events: Array<{
        at: string;
        actor: { id: string; fullName: string } | null;
      }>;
    }

    const createdAt = new Date('2026-11-23T08:30:00.123Z');
    const updatedAt = new Date('2026-11-23T09:00:00.000Z');
    const eventAt = new Date('2026-11-23T10:15:00.000Z');
    const sharedActor = { id: 'actor-1', fullName: 'Cán bộ duyệt' };

    const source = {
      id: 'prod-1',
      createdAt,
      deletedAt: null,
      flag: true,
      count: 3,
      nested: {
        updatedAt,
        tags: ['ocop', 'tea'],
      },
      events: [
        { at: eventAt, actor: sharedActor },
        { at: eventAt, actor: sharedActor },
      ],
    };

    const wire = toWireContract<SampleContract>(source);

    assert.deepEqual(wire, {
      id: 'prod-1',
      createdAt: '2026-11-23T08:30:00.123Z',
      deletedAt: null,
      flag: true,
      count: 3,
      nested: {
        updatedAt: '2026-11-23T09:00:00.000Z',
        tags: ['ocop', 'tea'],
      },
      events: [
        { at: '2026-11-23T10:15:00.000Z', actor: { id: 'actor-1', fullName: 'Cán bộ duyệt' } },
        { at: '2026-11-23T10:15:00.000Z', actor: { id: 'actor-1', fullName: 'Cán bộ duyệt' } },
      ],
    });
    assert.ok(source.createdAt instanceof Date);
    assert.ok(source.nested.updatedAt instanceof Date);
    assert.notEqual(wire.nested, source.nested);
    assert.notEqual(wire.nested.tags, source.nested.tags);

    assert.throws(
      () =>
        toWireContract<{ id: string; createdAt: string }>({
          id: 'bad',
          createdAt: new Date('not-a-date'),
        }),
      RangeError,
    );

    const cyclic: { name: string; self?: unknown } = { name: 'loop' };
    cyclic.self = cyclic;
    assert.throws(
      () => toWireContract<{ name: string; self?: unknown }>(cyclic),
      RangeError,
    );
  });
});

describe('@ocop/shared RBAC accessOf, satisfiesAccess, planStaffRolePermissions (#70)', () => {
  const adminRole: StaffRoleSummary = {
    id: 'role-admin',
    code: 'ADMIN',
    name: 'Quản trị',
    isSystem: true,
    isActive: true,
    permissions: [
      STAFF_PERMISSION.ADMIN_VIEW,
      STAFF_PERMISSION.PRODUCT_REVIEW,
      STAFF_PERMISSION.JUDGE_ASSIGN,
      STAFF_PERMISSION.RESULT_PUBLISH,
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
      STAFF_PERMISSION.CATALOG_MANAGE,
      STAFF_PERMISSION.USER_MANAGE,
    ],
  };

  const viewerRole: StaffRoleSummary = {
    id: 'role-viewer',
    code: 'VIEWER',
    name: 'Chủ trì',
    isSystem: true,
    isActive: true,
    permissions: [
      STAFF_PERMISSION.ADMIN_VIEW,
      STAFF_PERMISSION.PRODUCT_REVIEW,
      STAFF_PERMISSION.JUDGE_ASSIGN,
      STAFF_PERMISSION.RESULT_PUBLISH,
    ],
  };

  const judgeRole: StaffRoleSummary = {
    id: 'role-judge',
    code: 'JUDGE',
    name: 'Giám khảo',
    isSystem: true,
    isActive: true,
    permissions: [STAFF_PERMISSION.PRODUCT_SCORE],
  };

  it('exports all 8 StaffPermission values and USER_KIND', () => {
    assert.deepEqual(enumValues(STAFF_PERMISSION), [
      'ADMIN_VIEW',
      'PRODUCT_REVIEW',
      'JUDGE_ASSIGN',
      'RESULT_PUBLISH',
      'PRODUCT_WRITE_ON_BEHALF',
      'CATALOG_MANAGE',
      'USER_MANAGE',
      'PRODUCT_SCORE',
    ]);
    assert.deepEqual(enumValues(USER_KIND), ['STAFF', 'REGISTRANT']);
  });

  it('separates REGISTRANT from STAFF and ignores any roles/permissions on REGISTRANT', () => {
    const anon = accessOf(null);
    assert.equal(anon.authenticated, false);
    assert.equal(anon.kind, null);
    assert.equal(anon.homePath, '/');
    assert.equal(anon.scopeKey, 'anon');

    const reg = accessOf({
      kind: USER_KIND.REGISTRANT,
      roles: [adminRole],
      staffPermissions: [STAFF_PERMISSION.USER_MANAGE],
    });
    assert.equal(reg.authenticated, true);
    assert.equal(reg.isRegistrant, true);
    assert.equal(reg.isStaff, false);
    assert.deepEqual(reg.roles, []);
    assert.deepEqual(reg.permissions, []);
    assert.equal(reg.can(STAFF_PERMISSION.ADMIN_VIEW), false);
    assert.equal(reg.homePath, '/my/products');
    assert.equal(reg.scopeKey, 'REGISTRANT');
    assert.equal(
      accessOf({ kind: USER_KIND.REGISTRANT }, { registrantHome: '/my/products/new' }).homePath,
      '/my/products/new',
    );
    assert.equal(satisfiesAccess(reg, { kind: USER_KIND.REGISTRANT }), true);
    assert.equal(satisfiesAccess(reg, { kind: USER_KIND.STAFF }), false);
    assert.equal(
      satisfiesAccess(reg, { anyPermission: [STAFF_PERMISSION.ADMIN_VIEW] }),
      false,
    );
  });

  it('unions active roles only, preserves homePath priority, and updates scopeKey deterministically', () => {
    const inactiveJudge: StaffRoleSummary = { ...judgeRole, isActive: false };
    const chairOnly = accessOf({
      kind: USER_KIND.STAFF,
      roles: [viewerRole, inactiveJudge],
    });
    assert.equal(chairOnly.isStaff, true);
    assert.equal(chairOnly.isRegistrant, false);
    assert.equal(chairOnly.can(STAFF_PERMISSION.PRODUCT_SCORE), false);
    assert.equal(chairOnly.can(STAFF_PERMISSION.PRODUCT_REVIEW), true);
    assert.equal(chairOnly.homePath, '/admin/registrations');

    const chairAndJudge = accessOf({
      kind: USER_KIND.STAFF,
      roles: [viewerRole, judgeRole],
    });
    assert.equal(chairAndJudge.can(STAFF_PERMISSION.PRODUCT_SCORE), true);
    assert.equal(chairAndJudge.homePath, '/judge');

    const adminAndJudge = accessOf({
      kind: USER_KIND.STAFF,
      roles: [adminRole, judgeRole],
    });
    assert.equal(adminAndJudge.homePath, '/admin/products');

    const reordered = accessOf({
      kind: USER_KIND.STAFF,
      roles: [judgeRole, viewerRole],
    });
    assert.equal(reordered.scopeKey, chairAndJudge.scopeKey);
    assert.notEqual(chairOnly.scopeKey, chairAndJudge.scopeKey);

    assert.equal(
      satisfiesAccess(chairAndJudge, {
        kind: USER_KIND.STAFF,
        allPermissions: [STAFF_PERMISSION.ADMIN_VIEW, STAFF_PERMISSION.PRODUCT_SCORE],
        anyPermission: [STAFF_PERMISSION.USER_MANAGE, STAFF_PERMISSION.RESULT_PUBLISH],
      }),
      true,
    );
  });

  it('validates role permissions via planStaffRolePermissions', () => {
    assert.deepEqual(
      planStaffRolePermissions({ roleCode: 'CUSTOM', permissions: [] }),
      {
        ok: false,
        code: 'EMPTY_PERMISSIONS',
        message: 'Vai trò nội bộ phải có ít nhất một quyền.',
      },
    );
    assert.equal(
      planStaffRolePermissions({
        roleCode: 'ADMIN',
        isSystem: true,
        permissions: [STAFF_PERMISSION.ADMIN_VIEW],
      }).ok,
      false,
    );
    assert.deepEqual(
      planStaffRolePermissions({
        roleCode: 'ADMIN',
        isSystem: true,
        permissions: [STAFF_PERMISSION.USER_MANAGE, STAFF_PERMISSION.ADMIN_VIEW, STAFF_PERMISSION.USER_MANAGE],
      }),
      {
        ok: true,
        permissions: [STAFF_PERMISSION.ADMIN_VIEW, STAFF_PERMISSION.USER_MANAGE],
      },
    );
  });
});
