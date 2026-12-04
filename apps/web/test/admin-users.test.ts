import assert from 'node:assert/strict';
import { it } from 'node:test';
import { STAFF_PERMISSION, USER_KIND, type StaffRoleSummary } from '@ocop/shared';
import {
  staffAccessPayloadForForm,
  staffAccessWouldRevokeSession,
  staffRoleIdsForForm,
} from '../src/lib/admin-user-form';

const adminRole: StaffRoleSummary = {
  id: 'role-admin',
  code: 'ADMIN',
  name: 'Quản trị',
  isSystem: true,
  isActive: true,
  permissions: [STAFF_PERMISSION.ADMIN_VIEW, STAFF_PERMISSION.USER_MANAGE],
};

const viewerRole: StaffRoleSummary = {
  id: 'role-viewer',
  code: 'VIEWER',
  name: 'Chủ trì',
  isSystem: true,
  isActive: true,
  permissions: [STAFF_PERMISSION.ADMIN_VIEW, STAFF_PERMISSION.PRODUCT_REVIEW],
};

it('deduplicates and trims staff roleIds while preserving order', () => {
  assert.deepEqual(staffRoleIdsForForm([' role-admin ', '', 'role-viewer', 'role-admin']), [
    'role-admin',
    'role-viewer',
  ]);
});

it('omits status from access payload even when status form state has changed', () => {
  const formState = {
    roleIds: ['role-viewer'],
    organizationUnitId: 'unit-1',
    reason: 'Change access',
    isActive: false,
  };

  const payload = staffAccessPayloadForForm(formState);

  assert.deepEqual(payload, {
    roleIds: ['role-viewer'],
    organizationUnitId: 'unit-1',
    reason: 'Change access',
  });
  assert.equal(Object.hasOwn(payload, 'isActive'), false);
});

it('detects whether changing roles or organization unit revokes the current staff session', () => {
  const current = {
    kind: USER_KIND.STAFF,
    roles: [adminRole],
    organizationUnitId: 'unit-1',
  };

  assert.equal(staffAccessWouldRevokeSession(current, [adminRole], 'unit-1'), false);
  assert.equal(staffAccessWouldRevokeSession(current, [adminRole], 'unit-2'), true);
  assert.equal(staffAccessWouldRevokeSession(current, [viewerRole], 'unit-1'), true);
  assert.equal(staffAccessWouldRevokeSession(null, [viewerRole], 'unit-1'), false);
});
