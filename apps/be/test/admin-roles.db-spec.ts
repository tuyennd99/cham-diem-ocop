import { ProductStatus } from '@prisma/client';
import { STAFF_PERMISSION } from '@ocop/shared';
import { withTestApp } from './support/db-app';
import { adminFixture } from './support/admin-fixture';

const rolesPath = '/admin/roles';

describe('Admin roles API (#71)', () => {
  it('lists seeded system roles, enforces authorization, and validates CRUD constraints', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);

      for (const as of ['viewer', 'scorer', 'owner'] as const) {
        expect((await f.call(as, rolesPath)).status).toBe(403);
        expect(
          (
            await f.call(as, rolesPath, 'POST', {
              code: 'STAT_VIEWER',
              name: 'Xem thống kê',
              permissions: [STAFF_PERMISSION.ADMIN_VIEW],
              reason: 'Unauthorized test',
            })
          ).status,
        ).toBe(403);
      }

      const listRes = await f.call('manager', rolesPath);
      expect(listRes.status).toBe(200);
      expect(listRes.body.meta.total).toBe(3);
      const adminRole = listRes.body.data.find((r: any) => r.code === 'ADMIN');
      const viewerRole = listRes.body.data.find((r: any) => r.code === 'VIEWER');
      const judgeRole = listRes.body.data.find((r: any) => r.code === 'JUDGE');
      expect(adminRole).toMatchObject({
        isSystem: true,
        isActive: true,
        userCount: 1,
      });
      expect(adminRole.permissions).toHaveLength(7);
      expect(adminRole.permissions).not.toContain(
        STAFF_PERMISSION.PRODUCT_SCORE,
      );
      expect(viewerRole.permissions).toHaveLength(4);
      expect(judgeRole.permissions).toEqual([STAFF_PERMISSION.PRODUCT_SCORE]);

      // Reject empty permissions (400)
      const emptyPermRes = await f.call('manager', rolesPath, 'POST', {
        code: 'EMPTY_ROLE',
        name: 'Empty',
        permissions: [],
        reason: 'Invalid',
      });
      expect(emptyPermRes.status).toBe(400);

      // Create custom role STAT_VIEWER
      const createRes = await f.call('manager', rolesPath, 'POST', {
        code: 'stat_viewer',
        name: 'Xem thống kê',
        description: 'Chỉ xem tổng quan và báo cáo',
        permissions: [STAFF_PERMISSION.ADMIN_VIEW],
        order: 10,
        reason: 'Tạo vai trò xem thống kê',
      });
      expect(createRes.status).toBe(201);
      const customId = createRes.body.data.id;
      expect(createRes.body.data).toMatchObject({
        code: 'STAT_VIEWER',
        name: 'Xem thống kê',
        permissions: [STAFF_PERMISSION.ADMIN_VIEW],
        isSystem: false,
        isActive: true,
        order: 10,
        userCount: 0,
      });

      // Reject duplicate code (409)
      const dupRes = await f.call('manager', rolesPath, 'POST', {
        code: 'STAT_VIEWER',
        name: 'Duplicate',
        permissions: [STAFF_PERMISSION.ADMIN_VIEW],
        reason: 'Duplicate code check',
      });
      expect(dupRes.status).toBe(409);

      // Update custom role metadata & permissions
      const updateCustom = await f.call(
        'manager',
        `${rolesPath}/${customId}`,
        'PUT',
        {
          name: 'Xem báo cáo',
          permissions: [
            STAFF_PERMISSION.ADMIN_VIEW,
            STAFF_PERMISSION.CATALOG_MANAGE,
          ],
          reason: 'Mở rộng quyền danh mục',
        },
      );
      expect(updateCustom.status).toBe(200);
      expect(updateCustom.body.data.permissions).toEqual([
        STAFF_PERMISSION.ADMIN_VIEW,
        STAFF_PERMISSION.CATALOG_MANAGE,
      ]);

      // Reject renaming system role code or deleting system roles
      const renameSysRes = await f.call(
        'manager',
        `${rolesPath}/${viewerRole.id}`,
        'PUT',
        {
          code: 'VIEWER_X',
          reason: 'Cannot rename system code',
        },
      );
      expect([400, 409]).toContain(renameSysRes.status);

      for (const sysRole of [adminRole, viewerRole, judgeRole]) {
        const delSysRes = await f.call(
          'manager',
          `${rolesPath}/${sysRole.id}`,
          'DELETE',
          { reason: 'Cannot delete system role' },
        );
        expect([400, 409]).toContain(delSysRes.status);
      }

      // Reject removing USER_MANAGE or ADMIN_VIEW from ADMIN, or deactivating ADMIN
      const stripManageRes = await f.call(
        'manager',
        `${rolesPath}/${adminRole.id}`,
        'PUT',
        {
          permissions: [STAFF_PERMISSION.ADMIN_VIEW],
          reason: 'Attempt strip USER_MANAGE',
        },
      );
      expect(stripManageRes.status).toBe(400);

      const stripAdminViewRes = await f.call(
        'manager',
        `${rolesPath}/${adminRole.id}`,
        'PUT',
        {
          permissions: [STAFF_PERMISSION.USER_MANAGE],
          reason: 'Attempt strip ADMIN_VIEW',
        },
      );
      expect(stripAdminViewRes.status).toBe(400);

      const deactivateAdminRes = await f.call(
        'manager',
        `${rolesPath}/${adminRole.id}`,
        'PUT',
        {
          isActive: false,
          reason: 'Attempt deactivate ADMIN',
        },
      );
      expect(deactivateAdminRes.status).toBe(409);

      // Delete custom role when unassigned works and logs audit
      const deleteCustomRes = await f.call(
        'manager',
        `${rolesPath}/${customId}`,
        'DELETE',
        { reason: 'Dọn vai trò thử nghiệm' },
      );
      expect(deleteCustomRes.status).toBe(200);
      expect(deleteCustomRes.body.data).toEqual({ id: customId, deleted: true });

      const audits = await prisma.auditLog.findMany({
        where: { entityType: 'StaffRole' },
        orderBy: { createdAt: 'asc' },
      });
      expect(audits.map((a) => a.action)).toEqual([
        'role.create',
        'role.update',
        'role.delete',
      ]);
      expect(audits[1].beforeData).toBeTruthy();
      expect(audits[1].afterData).toBeTruthy();
      expect(audits[1].reason).toBe('Mở rộng quyền danh mục');
    });
  });

  it('prevents removing the last active USER_MANAGE holder and blocks deleting a role in use', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);

      // Create custom role with USER_MANAGE and move a second manager onto it only
      const customMgrRes = await f.call('manager', rolesPath, 'POST', {
        code: 'SUB_ADMIN',
        name: 'Quản trị phụ',
        permissions: [STAFF_PERMISSION.USER_MANAGE, STAFF_PERMISSION.ADMIN_VIEW],
        reason: 'Tạo vai trò quản trị phụ',
      });
      expect(customMgrRes.status).toBe(201);
      const subAdminId = customMgrRes.body.data.id;

      // Move f.manager onto SUB_ADMIN only so SUB_ADMIN provides the sole active USER_MANAGE
      await prisma.userRole.deleteMany({ where: { userId: f.manager.id } });
      await prisma.userRole.create({
        data: { userId: f.manager.id, roleId: subAdminId },
      });

      // Delete while assigned must fail (409)
      const delInUse = await f.call(
        'manager',
        `${rolesPath}/${subAdminId}`,
        'DELETE',
        { reason: 'Try delete in use' },
      );
      expect(delInUse.status).toBe(409);

      // Stripping USER_MANAGE from SUB_ADMIN when no other active verified user holds USER_MANAGE fails 409
      const stripLast = await f.call(
        'manager',
        `${rolesPath}/${subAdminId}`,
        'PUT',
        {
          permissions: [STAFF_PERMISSION.ADMIN_VIEW],
          reason: 'Strip last manager permission',
        },
      );
      expect(stripLast.status).toBe(409);

      // Deactivating SUB_ADMIN when it is the last USER_MANAGE provider also fails 409
      const deactRes = await f.call(
        'manager',
        `${rolesPath}/${subAdminId}`,
        'PUT',
        {
          isActive: false,
          reason: 'Deactivate last manager role',
        },
      );
      expect(deactRes.status).toBe(409);
    });
  });

  it('blocks removing PRODUCT_SCORE or deactivating role when an assigned judge has open products (409), and increments tokenVersion only on effective permission changes', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const category = await prisma.productCategory.findFirstOrThrow({
        where: { isActive: true },
      });
      const product = await prisma.product.create({
        data: {
          codeNumber: 9001,
          name: 'Sản phẩm mở',
          registrantId: f.owner.id,
          categoryId: category.id,
          localityId: f.locality.id,
          status: ProductStatus.SCORING,
          formData: {},
        },
      });
      await prisma.productJudgeAssignment.create({
        data: {
          productId: product.id,
          judgeId: f.scorer.id,
          isActive: true,
          assignedById: f.manager.id,
        },
      });

      const listRes = await f.call('manager', rolesPath);
      const judgeRole = listRes.body.data.find((r: any) => r.code === 'JUDGE');
      const viewerRole = listRes.body.data.find((r: any) => r.code === 'VIEWER');

      // Metadata-only update on VIEWER does NOT increment viewer tokenVersion
      const viewerBefore = await prisma.user.findUniqueOrThrow({
        where: { id: f.viewer.id },
        select: { tokenVersion: true },
      });
      const metaUpdate = await f.call(
        'manager',
        `${rolesPath}/${viewerRole.id}`,
        'PUT',
        {
          name: 'Chủ trì hội đồng (cập nhật)',
          reason: 'Đổi tên hiển thị không đổi quyền',
        },
      );
      expect(metaUpdate.status).toBe(200);
      const viewerAfterMeta = await prisma.user.findUniqueOrThrow({
        where: { id: f.viewer.id },
        select: { tokenVersion: true },
      });
      expect(viewerAfterMeta.tokenVersion).toBe(viewerBefore.tokenVersion);

      // Permission update on VIEWER increments tokenVersion and immediately invalidates old JWT
      const permUpdate = await f.call(
        'manager',
        `${rolesPath}/${viewerRole.id}`,
        'PUT',
        {
          permissions: [
            STAFF_PERMISSION.ADMIN_VIEW,
            STAFF_PERMISSION.PRODUCT_REVIEW,
          ],
          reason: 'Thay đổi quyền chủ trì',
        },
      );
      expect(permUpdate.status).toBe(200);
      const viewerAfterPerm = await prisma.user.findUniqueOrThrow({
        where: { id: f.viewer.id },
        select: { tokenVersion: true },
      });
      expect(viewerAfterPerm.tokenVersion).toBe(viewerBefore.tokenVersion + 1);
      const oldTokenRes = await f.call('viewer', '/auth/me');
      expect(oldTokenRes.status).toBe(401);

      // Removing PRODUCT_SCORE or deactivating JUDGE fails 409 while f.scorer has an open SCORING product
      const removeScoreRes = await f.call(
        'manager',
        `${rolesPath}/${judgeRole.id}`,
        'PUT',
        {
          permissions: [STAFF_PERMISSION.ADMIN_VIEW],
          reason: 'Attempt strip PRODUCT_SCORE',
        },
      );
      expect(removeScoreRes.status).toBe(409);

      const deactivateJudgeRes = await f.call(
        'manager',
        `${rolesPath}/${judgeRole.id}`,
        'PUT',
        {
          isActive: false,
          reason: 'Attempt deactivate JUDGE',
        },
      );
      expect(deactivateJudgeRes.status).toBe(409);

      // Adding a second active role that supplies PRODUCT_SCORE unblocks updating JUDGE
      const backupJudgeRes = await f.call('manager', rolesPath, 'POST', {
        code: 'BACKUP_JUDGE',
        name: 'Giám khảo dự phòng',
        permissions: [STAFF_PERMISSION.PRODUCT_SCORE],
        reason: 'Cấp vai trò chấm điểm thứ hai',
      });
      expect(backupJudgeRes.status).toBe(201);
      await prisma.userRole.create({
        data: {
          userId: f.scorer.id,
          roleId: backupJudgeRes.body.data.id,
        },
      });

      const unblockedUpdate = await f.call(
        'manager',
        `${rolesPath}/${judgeRole.id}`,
        'PUT',
        {
          permissions: [STAFF_PERMISSION.ADMIN_VIEW],
          reason: 'Succeeds because BACKUP_JUDGE still supplies PRODUCT_SCORE',
        },
      );
      expect(unblockedUpdate.status).toBe(200);
      expect(unblockedUpdate.body.data.permissions).toEqual([
        STAFF_PERMISSION.ADMIN_VIEW,
      ]);
    });
  });
});
