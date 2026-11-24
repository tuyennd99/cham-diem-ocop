import { ProductStatus, UserKind } from '@prisma/client';
import { STAFF_PERMISSION } from '@ocop/shared';
import { randomUUID } from 'node:crypto';
import { AdminRepository } from '../src/repositories/admin.repository';
import { EvaluationsRepository } from '../src/repositories/evaluations.repository';
import { PrismaService } from '../src/prisma/prisma.service';
import { adminFixture, draftPayload } from './support/admin-fixture';
import { withTestApp } from './support/db-app';

describe('judge-assignment module policy & regressions (#82)', () => {
  it('allows revoking PRODUCT_SCORE, stripping/disabling role, and deactivating unit when open category products already moved to per-product assignments (Bug #1, #2)', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const suffix = randomUUID();

      const customRole = await prisma.staffRole.create({
        data: {
          code: `CUSTOM_JUDGE_${suffix.slice(0, 8)}`.toUpperCase(),
          name: 'Custom Scorer Role',
          permissions: [STAFF_PERMISSION.PRODUCT_SCORE],
          isActive: true,
        },
      });
      const unitA = await prisma.organizationUnit.create({
        data: { code: `UNIT-A-${suffix}`, name: 'Unit A', isActive: true },
      });
      const unitB = await prisma.organizationUnit.create({
        data: { code: `UNIT-B-${suffix}`, name: 'Unit B', isActive: true },
      });

      const judgeA = await prisma.user.create({
        data: {
          email: `judge-a-${suffix}@example.invalid`,
          fullName: 'Judge A',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unitA.id,
          userRoles: { create: [{ roleId: customRole.id }] },
        },
      });
      const judgeB = await prisma.user.create({
        data: {
          email: `judge-b-${suffix}@example.invalid`,
          fullName: 'Judge B',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unitB.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });

      const category = await prisma.productCategory.findFirstOrThrow({
        where: { isActive: true },
      });

      // Legacy category assignment for judgeA
      await prisma.judgeAssignment.create({
        data: { judgeId: judgeA.id, categoryId: category.id },
      });

      // Open product migrated to per-product assignment for judgeB (NOT judgeA)
      const migratedProduct = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: category.id,
          localityId: f.locality.id,
          name: `Migrated open product ${suffix}`,
          status: ProductStatus.SCORING,
          submittedAt: new Date(),
          formData: {},
        },
      });
      await prisma.productJudgeAssignment.create({
        data: {
          productId: migratedProduct.id,
          judgeId: judgeB.id,
          isActive: true,
          assignedById: f.manager.id,
        },
      });

      // Open legacy product (no ProductJudgeAssignment) still blocks revoking score & role & unit
      const legacyProduct = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: category.id,
          localityId: f.locality.id,
          name: `Legacy open product ${suffix}`,
          status: ProductStatus.SCORING,
          submittedAt: new Date(),
          formData: {},
        },
      });

      const blockedAccess = await f.call(
        'manager',
        `/admin/users/${judgeA.id}/staff-access`,
        'PUT',
        {
          roleIds: ['role-viewer'],
          organizationUnitId: unitA.id,
          isActive: true,
          reason: 'Should block while legacy open product exists',
        },
      );
      expect(blockedAccess.status).toBe(409);

      const blockedRole = await f.call(
        'manager',
        `/admin/roles/${customRole.id}`,
        'PUT',
        {
          permissions: [STAFF_PERMISSION.ADMIN_VIEW],
          reason: 'Should block stripping PRODUCT_SCORE with legacy open product',
        },
      );
      expect(blockedRole.status).toBe(409);

      const blockedUnit = await f.call(
        'manager',
        `/admin/organization-units/${unitA.id}`,
        'PUT',
        {
          isActive: false,
          reason: 'Should block unit deactivation with legacy open product',
        },
      );
      expect(blockedUnit.status).toBe(409);

      // Migrate legacyProduct to per-product for judgeB -> judgeA now has 0 open dependencies
      await prisma.productJudgeAssignment.create({
        data: {
          productId: legacyProduct.id,
          judgeId: judgeB.id,
          isActive: true,
          assignedById: f.manager.id,
        },
      });

      // Bug #2: Stripping PRODUCT_SCORE from role now succeeds despite open per-product products in same category
      const unblockedRole = await f.call(
        'manager',
        `/admin/roles/${customRole.id}`,
        'PUT',
        {
          permissions: [STAFF_PERMISSION.ADMIN_VIEW],
          reason: 'Unblocked after category products migrated to per-product',
        },
      );
      expect(unblockedRole.status).toBe(200);

      // Re-grant PRODUCT_SCORE to customRole so we can test staff-access & unit deactivation independently
      await f.call('manager', `/admin/roles/${customRole.id}`, 'PUT', {
        permissions: [STAFF_PERMISSION.PRODUCT_SCORE],
        reason: 'Restore score permission for unit and user tests',
      });

      // Unit deactivation succeeds when category open products are per-product for another judge
      const unblockedUnit = await f.call(
        'manager',
        `/admin/organization-units/${unitA.id}`,
        'PUT',
        {
          isActive: false,
          reason: 'Unblocked after per-product migration',
        },
      );
      expect(unblockedUnit.status).toBe(200);

      // Bug #1: Revoking PRODUCT_SCORE on judgeA via staff-access succeeds and cleans legacy JudgeAssignment
      const unblockedAccess = await f.call(
        'manager',
        `/admin/users/${judgeA.id}/staff-access`,
        'PUT',
        {
          roleIds: ['role-viewer'],
          organizationUnitId: unitA.id,
          isActive: true,
          reason: 'Unblocked after per-product migration',
        },
      );
      expect(unblockedAccess.status).toBe(200);
      expect(
        await prisma.judgeAssignment.count({ where: { judgeId: judgeA.id } }),
      ).toBe(0);
    });
  });

  it('filters inactive agencies on unapproved products, preserves snapshot on approved display, and blocks disabled agencies/units on manual eligibility (Bug #3)', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const suffix = randomUUID();

      const agencyActive = await prisma.managingAgency.create({
        data: {
          code: `AG-ACT-${suffix.slice(0, 6)}`,
          name: 'Cơ quan Hoạt động',
          order: 1,
          isActive: true,
        },
      });
      const agencyWillDisable = await prisma.managingAgency.create({
        data: {
          code: `AG-DIS-${suffix.slice(0, 6)}`,
          name: 'Cơ quan Sắp Tắt',
          order: 2,
          isActive: true,
        },
      });
      const agencyAlreadyInactive = await prisma.managingAgency.create({
        data: {
          code: `AG-OFF-${suffix.slice(0, 6)}`,
          name: 'Cơ quan Đã Tắt',
          order: 3,
          isActive: false,
        },
      });

      const unitActive = await prisma.organizationUnit.create({
        data: {
          code: `U-ACT-${suffix.slice(0, 6)}`,
          name: 'Đơn vị A',
          isActive: true,
          managingAgencyId: agencyActive.id,
        },
      });
      const unitDisablingAgency = await prisma.organizationUnit.create({
        data: {
          code: `U-DIS-${suffix.slice(0, 6)}`,
          name: 'Đơn vị B',
          isActive: true,
          managingAgencyId: agencyWillDisable.id,
        },
      });
      const unitInactive = await prisma.organizationUnit.create({
        data: {
          code: `U-INACT-${suffix.slice(0, 6)}`,
          name: 'Đơn vị Tắt',
          isActive: false,
          managingAgencyId: agencyActive.id,
        },
      });

      const judgeAuto = await prisma.user.create({
        data: {
          email: `auto-j-${suffix}@example.invalid`,
          fullName: 'GK Tự Động',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unitActive.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });
      const judgeManualDisabledAgency = await prisma.user.create({
        data: {
          email: `dis-ag-j-${suffix}@example.invalid`,
          fullName: 'GK Cơ Quan Sắp Tắt',
          kind: UserKind.STAFF,
          verified: true,
          isActive: false, // inactive at approval time so not auto-assigned
          organizationUnitId: unitDisablingAgency.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });
      const judgeInactiveUnit = await prisma.user.create({
        data: {
          email: `inact-unit-j-${suffix}@example.invalid`,
          fullName: 'GK Đơn Vị Tắt',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unitInactive.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });

      const category = await prisma.productCategory.create({
        data: {
          name: `Category Agency Test ${suffix}`,
          isActive: true,
          criteriaSet: {
            create: {
              name: 'Criteria Agency Test',
              isActive: true,
              criteria: {
                create: {
                  code: 'A',
                  name: 'Criterion A',
                  maxScore: 100,
                  sectionCode: 'A',
                  sectionName: 'A',
                  order: 1,
                  subCriteria: {
                    create: {
                      code: 'A.1',
                      content: 'Sub A.1',
                      order: 1,
                      options: {
                        create: { label: '100', points: 100, order: 1 },
                      },
                    },
                  },
                },
              },
            },
          },
          agencyLinks: {
            create: [
              { agencyId: agencyActive.id },
              { agencyId: agencyWillDisable.id },
              { agencyId: agencyAlreadyInactive.id },
            ],
          },
        },
      });

      const created = await f.call('owner', '/my/products', 'POST', {
        ...draftPayload(category.id, f.locality.id),
        name: 'SP kiểm tra độ phủ cơ quan',
      });
      expect(created.status).toBe(201);
      const productId = created.body.data.id as string;
      await f.call('owner', `/my/products/${productId}/submit`, 'POST');

      // Bug #3: Unapproved product detail excludes agencyAlreadyInactive
      const detailBeforeApprove = await f.call(
        'viewer',
        `/admin/products/${productId}`,
      );
      expect(detailBeforeApprove.status).toBe(200);
      expect(
        detailBeforeApprove.body.data.agencyCoverage.map(
          (item: { agency: { id: string } }) => item.agency.id,
        ),
      ).toEqual([agencyActive.id, agencyWillDisable.id]);

      // Approve: auto-assigns only active judgeAuto, snapshot saves [agencyActive, agencyWillDisable]
      const approved = await f.call(
        'viewer',
        `/admin/products/${productId}/approve`,
        'POST',
        { reason: 'Duyệt hồ sơ test snapshot' },
      );
      expect(approved.status).toBe(201);
      expect(
        approved.body.data.judgeAssignments.map(
          (a: { judgeId: string }) => a.judgeId,
        ),
      ).toEqual([judgeAuto.id]);
      expect(approved.body.data.missingAgencyNames).toEqual([
        agencyWillDisable.name,
      ]);

      // Now deactivate agencyWillDisable and re-activate judgeManualDisabledAgency
      await prisma.managingAgency.update({
        where: { id: agencyWillDisable.id },
        data: { isActive: false },
      });
      await prisma.user.update({
        where: { id: judgeManualDisabledAgency.id },
        data: { isActive: true },
      });

      // Display preserves historical approval snapshot
      const detailAfterDisable = await f.call(
        'viewer',
        `/admin/products/${productId}`,
      );
      expect(
        detailAfterDisable.body.data.agencyCoverage.map(
          (item: { agency: { id: string } }) => item.agency.id,
        ),
      ).toEqual([agencyActive.id, agencyWillDisable.id]);
      expect(detailAfterDisable.body.data.missingAgencyNames).toEqual([
        agencyWillDisable.name,
      ]);

      // Eligible judges list & manual assignment block judges under inactive agency or inactive unit
      const eligible = await f.call(
        'viewer',
        `/admin/products/${productId}/eligible-judges`,
      );
      expect(eligible.status).toBe(200);
      const eligibleIds = eligible.body.data.map((u: { id: string }) => u.id);
      expect(eligibleIds).not.toContain(judgeManualDisabledAgency.id);
      expect(eligibleIds).not.toContain(judgeInactiveUnit.id);
      expect(eligibleIds).not.toContain(judgeAuto.id);

      const addDisabledAgencyJudge = await f.call(
        'viewer',
        `/admin/products/${productId}/assignments`,
        'POST',
        {
          judgeId: judgeManualDisabledAgency.id,
          reason: 'Thử gán giám khảo thuộc cơ quan đã tắt',
        },
      );
      expect(addDisabledAgencyJudge.status).toBe(400);

      const addInactiveUnitJudge = await f.call(
        'viewer',
        `/admin/products/${productId}/assignments`,
        'POST',
        {
          judgeId: judgeInactiveUnit.id,
          reason: 'Thử gán giám khảo thuộc đơn vị đã tắt',
        },
      );
      expect(addInactiveUnitJudge.status).toBe(400);

      // Auto-approve on category with zero active agencies assigns 0 judges (never assigns all)
      const noActiveAgencyCategory = await prisma.productCategory.create({
        data: {
          name: `Category No Active Agency ${suffix}`,
          isActive: true,
          agencyLinks: { create: [{ agencyId: agencyAlreadyInactive.id }] },
        },
      });
      const noAgencyProd = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: noActiveAgencyCategory.id,
          localityId: f.locality.id,
          name: `No active agency product ${suffix}`,
          status: ProductStatus.SUBMITTED,
          submittedAt: new Date(),
          formData: {},
        },
      });
      const noAgencyApprove = await f.call(
        'viewer',
        `/admin/products/${noAgencyProd.id}/approve`,
        'POST',
        { reason: 'Duyệt phân loại không có cơ quan hoạt động' },
      );
      expect(noAgencyApprove.status).toBe(201);
      expect(noAgencyApprove.body.data.judgeAssignments).toEqual([]);
    });
  });

  it('does not deadlock when assertNoOpenScoringWork runs concurrently with approve and scoring', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const suffix = randomUUID();
      const adminRepo = app.get(AdminRepository);
      const evaluationsRepo = app.get(EvaluationsRepository);

      const agency = await prisma.managingAgency.create({
        data: {
          code: `CONC-AG-${suffix.slice(0, 6)}`,
          name: `Concurrent Agency ${suffix}`,
          isActive: true,
        },
      });
      const unit = await prisma.organizationUnit.create({
        data: {
          code: `CONC-U-${suffix.slice(0, 6)}`,
          name: 'Concurrent Unit',
          isActive: true,
          managingAgencyId: agency.id,
        },
      });
      const judge = await prisma.user.create({
        data: {
          email: `conc-j-${suffix}@example.invalid`,
          fullName: 'Concurrent Judge',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unit.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });

      const category = await prisma.productCategory.create({
        data: {
          name: `Conc Category ${suffix}`,
          isActive: true,
          agencyLinks: { create: [{ agencyId: agency.id }] },
          criteriaSet: {
            create: {
              name: 'Conc Criteria',
              criteria: {
                create: {
                  code: 'A',
                  name: 'Criterion A',
                  maxScore: 100,
                  sectionCode: 'A',
                  sectionName: 'A',
                  order: 1,
                  subCriteria: {
                    create: {
                      code: 'A.1',
                      content: 'Sub A.1',
                      order: 1,
                      options: {
                        create: { label: '100', points: 100, order: 1 },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        include: {
          criteriaSet: {
            include: {
              criteria: {
                include: { subCriteria: { include: { options: true } } },
              },
            },
          },
        },
      });

      await prisma.judgeAssignment.create({
        data: { judgeId: judge.id, categoryId: category.id },
      });

      const product = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: category.id,
          localityId: f.locality.id,
          name: `Concurrent product ${suffix}`,
          status: ProductStatus.SUBMITTED,
          submittedAt: new Date(),
          formData: {},
        },
      });

      const sub = category.criteriaSet!.criteria[0].subCriteria[0];
      const opt = sub.options[0];

      const outcomes = await Promise.allSettled([
        adminRepo.updateStaffAccess(
          judge.id,
          {
            roleIds: ['role-viewer'],
            organizationUnitId: unit.id,
            isActive: true,
            reason: 'Concurrent revoke attempt',
          },
          f.manager.id,
          {},
        ),
        adminRepo.approveProduct(
          product.id,
          'Concurrent approve',
          f.viewer.id,
          {},
          false,
        ),
        evaluationsRepo.saveDraft(judge.id, product.id, [
          { subCriterionId: sub.id, optionId: opt.id },
        ]),
      ]);

      for (const outcome of outcomes) {
        if (outcome.status === 'rejected') {
          const message =
            outcome.reason instanceof Error
              ? outcome.reason.message
              : String(outcome.reason);
          expect(message).not.toMatch(/deadlock/i);
        }
      }
      expect(
        outcomes.some((outcome) => outcome.status === 'fulfilled'),
      ).toBe(true);
    });
  });
});
