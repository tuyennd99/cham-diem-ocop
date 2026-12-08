import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  STAFF_PERMISSION,
  type AdminCategoryRecord,
  type OrganizationUnitRecord,
  type StaffRoleRecord,
} from '@ocop/shared';
import {
  buildCategoryPayload,
  buildOrganizationUnitPayload,
  buildStaffRolePayload,
  categoryDefaultValues,
  organizationUnitDefaultValues,
  staffRoleDefaultValues,
  validateNonNegativeInteger,
  validateRequiredText,
} from '../src/lib/admin-crud-forms';

describe('admin CRUD form contracts (#108)', () => {
  it('validates required text and non-negative integers', () => {
    assert.equal(validateRequiredText('  ', 'Thiếu tên'), 'Thiếu tên');
    assert.equal(validateRequiredText('Hợp lệ', 'Thiếu tên'), undefined);
    assert.ok(validateNonNegativeInteger(undefined));
    assert.ok(validateNonNegativeInteger(-1));
    assert.ok(validateNonNegativeInteger(1.5));
    assert.equal(validateNonNegativeInteger(0), undefined);
    assert.equal(validateNonNegativeInteger(5), undefined);
  });

  it('builds StaffRole create/update payloads and enforces ADMIN system permissions', () => {
    const createDefaults = staffRoleDefaultValues(null);
    assert.equal(createDefaults.isActive, true);
    assert.deepEqual(createDefaults.permissions, []);

    const created = buildStaffRolePayload(
      {
        code: ' chair_deputy ',
        name: ' Phó chủ trì ',
        description: '  ',
        isActive: true,
        permissions: [STAFF_PERMISSION.ADMIN_VIEW, STAFF_PERMISSION.PRODUCT_REVIEW],
        reason: ' Thêm vai trò mới ',
      },
      null,
    );
    assert.equal(created.ok, true);
    if (created.ok && created.kind === 'create') {
      assert.equal(created.payload.code, 'CHAIR_DEPUTY');
      assert.equal(created.payload.name, 'Phó chủ trì');
      assert.equal(created.payload.description, null);
      assert.equal(created.payload.reason, 'Thêm vai trò mới');
      assert.equal('order' in created.payload, false);
    }

    const systemAdmin: StaffRoleRecord = {
      id: 'role-admin',
      code: 'ADMIN',
      name: 'Quản trị',
      description: null,
      order: 1,
      isSystem: true,
      isActive: true,
      permissions: [STAFF_PERMISSION.ADMIN_VIEW, STAFF_PERMISSION.USER_MANAGE],
      userCount: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const editDefaults = staffRoleDefaultValues(systemAdmin);
    const updated = buildStaffRolePayload(
      {
        ...editDefaults,
        isActive: false,
        reason: 'Cập nhật mô tả',
      },
      systemAdmin,
    );
    assert.equal(updated.ok, true);
    if (updated.ok && updated.kind === 'update') {
      assert.equal('isActive' in updated.payload, false);
      assert.equal('order' in updated.payload, false);
    }

    const invalidPerms = buildStaffRolePayload(
      { ...editDefaults, permissions: [STAFF_PERMISSION.ADMIN_VIEW], reason: 'Thử gỡ quyền' },
      systemAdmin,
    );
    assert.equal(invalidPerms.ok, false);
  });

  it('builds OrganizationUnit create/update payloads with optional managingAgencyId', () => {
    const unit: OrganizationUnitRecord = {
      id: 'unit-1',
      code: 'SNN',
      name: 'Sở Nông nghiệp',
      description: 'Đơn vị chuyên môn',
      order: 2,
      isActive: true,
      managingAgencyId: 'agency-1',
      managingAgency: { id: 'agency-1', code: 'BNN', name: 'Bộ Nông nghiệp' },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const defaults = organizationUnitDefaultValues(unit);
    assert.equal(defaults.managingAgencyId, 'agency-1');

    const updated = buildOrganizationUnitPayload(
      { ...defaults, managingAgencyId: '', description: '  ', reason: 'Gỡ cơ quan chủ trì' },
      unit,
    );
    assert.equal(updated.ok, true);
    if (updated.ok && updated.kind === 'update') {
      assert.equal(updated.payload.managingAgencyId, null);
      assert.equal(updated.payload.description, null);
      assert.equal('order' in updated.payload, false);
    }

    const missingCode = buildOrganizationUnitPayload(
      { ...organizationUnitDefaultValues(null), name: 'Đơn vị mới', reason: 'Tạo' },
      null,
    );
    assert.equal(missingCode.ok, false);
    const created = buildOrganizationUnitPayload(
      { ...organizationUnitDefaultValues(null), code: 'NEW', name: 'Đơn vị mới', reason: 'Tạo' },
      null,
    );
    assert.equal(created.ok && created.kind === 'create' && created.payload.order, 0);
  });

  it('builds Category create/update payloads with deduplicated managingAgencyIds', () => {
    const category = {
      id: 'cat-1',
      name: 'Thực phẩm chế biến',
      groupName: 'SẢN PHẨM THỰC PHẨM',
      subGroupName: 'Thực phẩm chế biến',
      description: 'Nhóm 1',
      order: 1,
      isActive: true,
      managingAgencies: [
        { id: 'ag-2', code: 'B2', name: 'Cơ quan 2' },
        { id: 'ag-1', code: 'B1', name: 'Cơ quan 1' },
      ],
    } as unknown as AdminCategoryRecord;

    const defaults = categoryDefaultValues(category);
    assert.deepEqual(defaults.managingAgencyIds, ['ag-1', 'ag-2']);
    assert.equal(defaults.groupName, 'SẢN PHẨM THỰC PHẨM');
    assert.equal(defaults.subGroupName, 'Thực phẩm chế biến');

    const created = buildCategoryPayload(
      {
        name: ' Thủ công mỹ nghệ ',
        groupName: ' THỦ CÔNG MỸ NGHỆ ',
        subGroupName: '  ',
        description: '',
        order: 3,
        isActive: true,
        managingAgencyIds: ['ag-1', 'ag-1', ''],
        reason: 'Tạo phân loại mới',
      },
      null,
    );
    assert.equal(created.ok, true);
    if (created.ok && created.kind === 'create') {
      assert.equal(created.payload.name, 'Thủ công mỹ nghệ');
      assert.equal(created.payload.groupName, 'THỦ CÔNG MỸ NGHỆ');
      assert.equal(created.payload.subGroupName, null);
      assert.deepEqual(created.payload.managingAgencyIds, ['ag-1']);
      assert.equal('isActive' in created.payload, false);
    }

    const updated = buildCategoryPayload(
      { ...defaults, isActive: false, reason: 'Tạm ngừng mở đăng ký' },
      category,
    );
    assert.equal(updated.ok, true);
    if (updated.ok && updated.kind === 'update') {
      assert.equal(updated.payload.isActive, false);
      assert.equal(updated.payload.groupName, 'SẢN PHẨM THỰC PHẨM');
    }
  });
});
