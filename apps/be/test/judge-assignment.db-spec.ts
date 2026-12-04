import { JwtService } from '@nestjs/jwt';
import {
  AttachmentType,
  EvaluationStatus,
  Prisma,
  ProductStatus,
  UserKind,
} from '@prisma/client';
import { STAFF_PERMISSION } from '@ocop/shared';
import { randomUUID } from 'node:crypto';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/constants/auth';
import { AdminAssignmentsRepository } from '../src/repositories/admin/admin-assignments.repository';
import { AdminProductsRepository } from '../src/repositories/admin/admin-products.repository';
import { AdminUsersRepository } from '../src/repositories/admin-users.repository';
import { EvaluationsRepository } from '../src/repositories/evaluations.repository';
import { PrismaService } from '../src/prisma/prisma.service';
import { databaseObject } from '../src/prisma/sql';
import {
  judgeQueueFilter,
  loadCoveredCategoryIds,
  queryJudgeProgress,
  resolveProductRosters,
} from '../src/utils/judge-assignment';
import { adminFixture, draftPayload } from './support/admin-fixture';
import { apiRequest, withTestApp } from './support/db-app';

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

      // Category with zero active agencies: approval requires >= 1 judge,
      // and Chair can inspect /approval-judges then approve with explicit judgeIds.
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
      expect(noAgencyApprove.status).toBe(400);

      const emptyJudgesApprove = await f.call(
        'viewer',
        `/admin/products/${noAgencyProd.id}/approve`,
        'POST',
        { reason: 'Thử duyệt rỗng giám khảo', judgeIds: [] },
      );
      expect(emptyJudgesApprove.status).toBe(400);

      const candidatesRes = await f.call(
        'viewer',
        `/admin/products/${noAgencyProd.id}/approval-judges`,
        'GET',
      );
      expect(candidatesRes.status).toBe(200);
      const autoCandidate = (
        candidatesRes.body.data as Array<{ id: string; isRecommended: boolean }>
      ).find((j) => j.id === judgeAuto.id);
      expect(autoCandidate).toEqual(
        expect.objectContaining({ id: judgeAuto.id, isRecommended: false }),
      );

      const explicitApprove = await f.call(
        'viewer',
        `/admin/products/${noAgencyProd.id}/approve`,
        'POST',
        {
          reason: 'Duyệt với giám khảo chọn thủ công',
          judgeIds: [judgeAuto.id],
        },
      );
      expect(explicitApprove.status).toBe(201);
      expect(explicitApprove.body.data.judgeAssignments).toHaveLength(1);
      expect(explicitApprove.body.data.judgeAssignments[0]).toMatchObject({
        judgeId: judgeAuto.id,
        isManual: true,
        isActive: true,
        mustSubmitToComplete: false,
      });
    });
  });

  it('does not deadlock when assertNoOpenScoringWork runs concurrently with approve and scoring', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const suffix = randomUUID();
      const adminProductsRepo = app.get(AdminProductsRepository);
      const adminUsersRepo = app.get(AdminUsersRepository);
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
        adminUsersRepo.updateStaffAccess(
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
        adminProductsRepo.approveProduct(
          product.id,
          'Concurrent approve',
          undefined,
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

  it('keeps judgeQueueFilter().prisma and judgeQueueFilter().sql("p") identical across full boundary dataset (#83)', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const suffix = randomUUID();

      const targetJudge = f.scorer;
      const otherJudge = await prisma.user.create({
        data: {
          email: `other-q-${suffix}@example.invalid`,
          fullName: 'Other Queue Judge',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: f.unit.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });

      const legacyCat = await prisma.productCategory.create({
        data: { name: `Queue Legacy Cat ${suffix}`, isActive: true },
      });
      const perCat = await prisma.productCategory.create({
        data: { name: `Queue Per Cat ${suffix}`, isActive: true },
      });
      await prisma.judgeAssignment.create({
        data: { judgeId: targetJudge.id, categoryId: legacyCat.id },
      });

      const mkProduct = (name: string, categoryId: string, status: ProductStatus) =>
        prisma.product.create({
          data: {
            registrantId: f.owner.id,
            categoryId,
            localityId: f.locality.id,
            name: `${name}-${suffix}`,
            status,
            submittedAt: status === ProductStatus.DRAFT ? null : new Date(),
            formData: {},
          },
        });

      const pPerActiveApproved = await mkProduct('per-active-approved', perCat.id, ProductStatus.APPROVED);
      const pPerActiveScoring = await mkProduct('per-active-scoring', perCat.id, ProductStatus.SCORING);
      const pPerActiveCompleted = await mkProduct('per-active-completed', perCat.id, ProductStatus.COMPLETED);
      const pPerRemovedExcluded = await mkProduct('per-removed-excluded', perCat.id, ProductStatus.SCORING);
      const pPerRemovedNoExcluded = await mkProduct('per-removed-plain', perCat.id, ProductStatus.SCORING);
      const pPerSubmitted = await mkProduct('per-submitted', perCat.id, ProductStatus.SUBMITTED);
      const pPerDraft = await mkProduct('per-draft', perCat.id, ProductStatus.DRAFT);
      const pLegacySubmitted = await mkProduct('legacy-submitted', legacyCat.id, ProductStatus.SUBMITTED);
      const pLegacyApproved = await mkProduct('legacy-approved', legacyCat.id, ProductStatus.APPROVED);
      const pLegacyScoring = await mkProduct('legacy-scoring', legacyCat.id, ProductStatus.SCORING);
      const pLegacyCompleted = await mkProduct('legacy-completed', legacyCat.id, ProductStatus.COMPLETED);
      const pLegacyShadowedAllRemoved = await mkProduct('legacy-shadowed-all-removed', legacyCat.id, ProductStatus.SCORING);

      await prisma.productJudgeAssignment.createMany({
        data: [
          { productId: pPerActiveApproved.id, judgeId: targetJudge.id, isActive: true },
          { productId: pPerActiveScoring.id, judgeId: targetJudge.id, isActive: true },
          { productId: pPerActiveCompleted.id, judgeId: targetJudge.id, isActive: true },
          { productId: pPerRemovedExcluded.id, judgeId: targetJudge.id, isActive: false },
          { productId: pPerRemovedNoExcluded.id, judgeId: targetJudge.id, isActive: false },
          { productId: pPerSubmitted.id, judgeId: targetJudge.id, isActive: true },
          { productId: pPerDraft.id, judgeId: targetJudge.id, isActive: true },
          { productId: pLegacyShadowedAllRemoved.id, judgeId: otherJudge.id, isActive: false },
        ],
      });
      await prisma.evaluation.create({
        data: {
          judgeId: targetJudge.id,
          productId: pPerRemovedExcluded.id,
          status: EvaluationStatus.EXCLUDED,
          previousStatus: EvaluationStatus.IN_PROGRESS,
        },
      });

      const queryBoth = async () => {
        const filter = judgeQueueFilter(targetJudge.id);
        const prismaRows = await prisma.product.findMany({
          where: filter.prisma,
          select: { id: true },
        });
        const sqlRows = await prisma.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`SELECT p."id" FROM ${databaseObject('products')} p WHERE ${filter.sql('p')}`,
        );
        const prismaIds = prismaRows.map((r) => r.id).sort();
        const sqlIds = sqlRows.map((r) => r.id).sort();
        expect(sqlIds).toEqual(prismaIds);
        return prismaIds;
      };

      const activeIds = await queryBoth();
      expect(activeIds).toEqual(
        [
          pPerActiveApproved.id,
          pPerActiveScoring.id,
          pPerActiveCompleted.id,
          pPerRemovedExcluded.id,
          pLegacySubmitted.id,
          pLegacyApproved.id,
          pLegacyScoring.id,
        ].sort(),
      );
      expect(activeIds).not.toContain(pLegacyShadowedAllRemoved.id);
      expect(activeIds).not.toContain(pLegacyCompleted.id);
      expect(activeIds).not.toContain(pPerRemovedNoExcluded.id);
      expect(activeIds).not.toContain(pPerSubmitted.id);
      expect(activeIds).not.toContain(pPerDraft.id);

      // When targetJudge is deactivated, ONLY EXCLUDED sheet remains in both Prisma & SQL
      await prisma.user.update({
        where: { id: targetJudge.id },
        data: { isActive: false },
      });
      const inactiveIds = await queryBoth();
      expect(inactiveIds).toEqual([pPerRemovedExcluded.id]);
    });
  });

  it('filters judge criteria sets across all 3 branches, preserves resigned judge score on recompute, and preserves HTTP codes on attachment/read (#83)', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const suffix = randomUUID();
      const evaluationsRepo = app.get(EvaluationsRepository);

      const agency = await prisma.managingAgency.create({
        data: {
          code: `CS-AG-${suffix.slice(0, 6)}`,
          name: `Criteria Agency ${suffix}`,
          isActive: true,
        },
      });
      const unit = await prisma.organizationUnit.create({
        data: {
          code: `CS-U-${suffix.slice(0, 6)}`,
          name: 'Criteria Unit',
          isActive: true,
          managingAgencyId: agency.id,
        },
      });
      const judge = await prisma.user.create({
        data: {
          email: `cs-j-${suffix}@example.invalid`,
          fullName: 'Criteria Judge',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unit.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });
      const judge2 = await prisma.user.create({
        data: {
          email: `cs-j2-${suffix}@example.invalid`,
          fullName: 'Second Judge',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unit.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });

      const jwt = app.get(JwtService);
      const signJudge = async (u: typeof judge) =>
        jwt.signAsync(
          { sub: u.id, email: u.email, kind: u.kind, tokenVersion: u.tokenVersion },
          {
            secret: process.env.JWT_SECRET,
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
            expiresIn: 3600,
          },
        );
      const judgeToken = await signJudge(judge);
      const judgeHeaders = {
        authorization: `Bearer ${judgeToken}`,
        'content-type': 'application/json',
      };

      const makeCatWithSet = (tag: string, withAgency: boolean) =>
        prisma.productCategory.create({
          data: {
            name: `Cat ${tag} ${suffix}`,
            isActive: true,
            ...(withAgency ? { agencyLinks: { create: [{ agencyId: agency.id }] } } : {}),
            criteriaSet: {
              create: {
                name: `Set ${tag} ${suffix}`,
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
                          create: [
                            { label: '60', points: 60, order: 1 },
                            { label: '100', points: 100, order: 2 },
                          ],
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
                criteria: { include: { subCriteria: { include: { options: true } } } },
              },
            },
          },
        });

      const catAgency = await makeCatWithSet('Agency', true);
      const catPerProduct = await makeCatWithSet('PerProd', false);

      const perProduct = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: catPerProduct.id,
          localityId: f.locality.id,
          name: `PerProd ${suffix}`,
          status: ProductStatus.SCORING,
          submittedAt: new Date(),
          formData: {},
        },
      });
      const attachment = await prisma.attachment.create({
        data: {
          productId: perProduct.id,
          type: AttachmentType.EVIDENCE,
          fileName: 'evidence.pdf',
          filePath: '0195f000-0000-7000-8000-000000000099',
        },
      });
      await prisma.productJudgeAssignment.createMany({
        data: [
          { productId: perProduct.id, judgeId: judge.id, isActive: true },
          { productId: perProduct.id, judgeId: judge2.id, isActive: true },
        ],
      });

      // Bug #4: Judge sees both sets initially
      const listInitial = await apiRequest<{ data: Array<{ id: string }> }>(
        baseUrl,
        '/admin/criteria-sets?limit=100',
        { headers: judgeHeaders },
      );
      expect(listInitial.status).toBe(200);
      const initialIds = listInitial.body.data.map((s) => s.id);
      expect(initialIds).toContain(catAgency.criteriaSet!.id);
      expect(initialIds).toContain(catPerProduct.criteriaSet!.id);

      // Disabling ManagingAgency hides catAgency set from list & detail (Bug #4)
      await prisma.managingAgency.update({
        where: { id: agency.id },
        data: { isActive: false },
      });
      const afterAgencyOff = await apiRequest<{ data: Array<{ id: string }> }>(
        baseUrl,
        '/admin/criteria-sets?limit=100',
        { headers: judgeHeaders },
      );
      expect(afterAgencyOff.body.data.map((s) => s.id)).not.toContain(
        catAgency.criteriaSet!.id,
      );
      const detailAgencyOff = await apiRequest(
        baseUrl,
        `/admin/criteria-sets/${catAgency.criteriaSet!.id}`,
        { headers: judgeHeaders },
      );
      expect(detailAgencyOff.status).toBe(404);

      // Re-enable agency, disable OrganizationUnit -> still hidden (Bug #4)
      await prisma.managingAgency.update({
        where: { id: agency.id },
        data: { isActive: true },
      });
      await prisma.organizationUnit.update({
        where: { id: unit.id },
        data: { isActive: false },
      });
      const afterUnitOff = await apiRequest<{ data: Array<{ id: string }> }>(
        baseUrl,
        '/admin/criteria-sets?limit=100',
        { headers: judgeHeaders },
      );
      expect(afterUnitOff.body.data.map((s) => s.id)).not.toContain(
        catAgency.criteriaSet!.id,
      );
      await prisma.organizationUnit.update({
        where: { id: unit.id },
        data: { isActive: true },
      });

      // Judge1 submits 100 on perProduct, then resigns (isActive = false), then judge2 submits 60 -> finalScore preserves judge1 (100+60)/2 = 80
      const sub = catPerProduct.criteriaSet!.criteria[0].subCriteria[0];
      const opt100 = sub.options.find((o) => o.points === 100)!;
      const opt60 = sub.options.find((o) => o.points === 60)!;

      await evaluationsRepo.saveDraft(judge.id, perProduct.id, [
        { subCriterionId: sub.id, optionId: opt100.id },
      ]);
      await evaluationsRepo.submit(judge.id, perProduct.id);

      // Resign judge1 (isActive = false), keeping ProductJudgeAssignment.isActive = true
      await prisma.user.update({
        where: { id: judge.id },
        data: { isActive: false },
      });

      await evaluationsRepo.saveDraft(judge2.id, perProduct.id, [
        { subCriterionId: sub.id, optionId: opt60.id },
      ]);
      await evaluationsRepo.submit(judge2.id, perProduct.id);

      const updatedPerProduct = await prisma.product.findUniqueOrThrow({
        where: { id: perProduct.id },
      });
      expect(updatedPerProduct).toMatchObject({
        status: ProductStatus.COMPLETED,
        finalScore: 80,
        starRating: 4,
      });

      // Preserves HTTP status codes for findAttachment & getEvaluation
      // Reactivate judge1, mark assignment removed + eval EXCLUDED -> attachment allowed, saveDraft forbidden/403
      await prisma.user.update({
        where: { id: judge.id },
        data: { isActive: true },
      });
      await prisma.productJudgeAssignment.update({
        where: { productId_judgeId: { productId: perProduct.id, judgeId: judge.id } },
        data: { isActive: false },
      });
      await prisma.evaluation.update({
        where: { judgeId_productId: { judgeId: judge.id, productId: perProduct.id } },
        data: {
          previousStatus: EvaluationStatus.SUBMITTED,
          status: EvaluationStatus.EXCLUDED,
        },
      });
      await expect(
        evaluationsRepo.findAttachment(judge.id, perProduct.id, attachment.id),
      ).resolves.toMatchObject({ fileName: 'evidence.pdf' });

      // Unassigned judge gets ForbiddenException (403) on attachment
      await expect(
        evaluationsRepo.findAttachment(f.scorer.id, perProduct.id, attachment.id),
      ).rejects.toThrow('Product is outside the judge assignment');

      // Legacy COMPLETED product without SUBMITTED/EXCLUDED throws 404 on getEvaluation and returns null on findAttachment
      const legacyCompleted = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: catAgency.id,
          localityId: f.locality.id,
          name: `Legacy Completed ${suffix}`,
          status: ProductStatus.COMPLETED,
          submittedAt: new Date(),
          formData: {},
        },
      });
      const legacyAtt = await prisma.attachment.create({
        data: {
          productId: legacyCompleted.id,
          type: AttachmentType.EVIDENCE,
          fileName: 'legacy.pdf',
          filePath: '0195f000-0000-7000-8000-000000000100',
        },
      });
      await prisma.judgeAssignment.create({
        data: { judgeId: judge2.id, categoryId: catAgency.id },
      });
      await expect(
        evaluationsRepo.getEvaluation(judge2.id, legacyCompleted.id),
      ).rejects.toThrow('Evaluation not found');
      await expect(
        evaluationsRepo.findAttachment(judge2.id, legacyCompleted.id, legacyAtt.id),
      ).resolves.toBeNull();
    });
  });

  it('aligns queryJudgeProgress with needsAttention, prevents fallback when all per-product judges are removed, and ignores inactive agencies in loadCoveredCategoryIds (Bug #5, #6, #7)', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const suffix = randomUUID();

      const agencyCovered = await prisma.managingAgency.create({
        data: {
          code: `COV-ACT-${suffix.slice(0, 6)}`,
          name: `Covered Active ${suffix}`,
          isActive: true,
        },
      });
      const agencyDisabled = await prisma.managingAgency.create({
        data: {
          code: `COV-OFF-${suffix.slice(0, 6)}`,
          name: `Disabled Agency ${suffix}`,
          isActive: false,
        },
      });
      const unitCovered = await prisma.organizationUnit.create({
        data: {
          code: `COV-U-${suffix.slice(0, 6)}`,
          name: 'Covered Unit',
          isActive: true,
          managingAgencyId: agencyCovered.id,
        },
      });

      const judgeActive = await prisma.user.create({
        data: {
          email: `dash-act-${suffix}@example.invalid`,
          fullName: 'Dashboard Active Judge',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unitCovered.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });
      const judgeDisabled = await prisma.user.create({
        data: {
          email: `dash-dis-${suffix}@example.invalid`,
          fullName: 'Dashboard Disabled Judge',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unitCovered.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });

      const catCoveredWithDisabledAgency = await prisma.productCategory.create({
        data: {
          name: `Dash Cat Covered ${suffix}`,
          isActive: true,
          agencyLinks: {
            create: [
              { agencyId: agencyCovered.id },
              { agencyId: agencyDisabled.id },
            ],
          },
          criteriaSet: {
            create: {
              name: `Dash Set ${suffix}`,
              isActive: true,
              criteria: {
                create: {
                  code: 'A',
                  name: 'Criterion A',
                  maxScore: 100,
                  sectionCode: 'A',
                  sectionName: 'A',
                  order: 1,
                },
              },
            },
          },
        },
      });

      const catLegacy = await prisma.productCategory.create({
        data: {
          name: `Dash Cat Legacy ${suffix}`,
          isActive: true,
        },
      });

      await prisma.judgeAssignment.createMany({
        data: [
          { judgeId: judgeActive.id, categoryId: catLegacy.id },
          { judgeId: judgeDisabled.id, categoryId: catLegacy.id },
        ],
      });

      const prodPer = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: catCoveredWithDisabledAgency.id,
          localityId: f.locality.id,
          name: `Dash PerProd ${suffix}`,
          status: ProductStatus.SCORING,
          submittedAt: new Date(),
          formData: {},
        },
      });
      await prisma.productJudgeAssignment.createMany({
        data: [
          { productId: prodPer.id, judgeId: judgeActive.id, isActive: true },
          { productId: prodPer.id, judgeId: judgeDisabled.id, isActive: true },
        ],
      });
      await prisma.evaluation.create({
        data: {
          judgeId: judgeActive.id,
          productId: prodPer.id,
          status: EvaluationStatus.SUBMITTED,
          total: 90,
          submittedAt: new Date(),
        },
      });

      // Product in catLegacy that moved to per-product and had ALL judges removed (isActive = false)
      const prodAllRemoved = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: catLegacy.id,
          localityId: f.locality.id,
          name: `Dash All Removed ${suffix}`,
          status: ProductStatus.APPROVED,
          submittedAt: new Date(),
          formData: {},
        },
      });
      await prisma.productJudgeAssignment.create({
        data: {
          productId: prodAllRemoved.id,
          judgeId: judgeActive.id,
          isActive: false,
        },
      });

      // Pure legacy product in catLegacy
      const prodLegacy = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: catLegacy.id,
          localityId: f.locality.id,
          name: `Dash Legacy ${suffix}`,
          status: ProductStatus.SUBMITTED,
          submittedAt: new Date(),
          formData: {},
        },
      });

      // Deactivate judgeDisabled after assignment (Bug #5)
      await prisma.user.update({
        where: { id: judgeDisabled.id },
        data: { isActive: false },
      });

      const dashRes = await f.call('viewer', '/admin/dashboard?queuePage=1');
      expect(dashRes.status).toBe(200);
      const { judges, needsAttention } = dashRes.body.data as {
        judges: Array<{
          judgeId: string;
          assigned: number;
          submitted: number;
          pending: number;
        }>;
        needsAttention: Array<{
          id: string;
          assignedJudgeCount: number;
          submittedEvaluationCount: number;
          pendingEvaluationCount: number;
          missingCriteriaCount: number;
        }>;
      };

      // Bug #5: judgeDisabled is excluded from both judges and needsAttention
      expect(judges.find((j) => j.judgeId === judgeDisabled.id)).toBeUndefined();
      expect(judges.find((j) => j.judgeId === judgeActive.id)).toMatchObject({
        assigned: 2,
        submitted: 1,
        pending: 1,
      });

      const itemPer = needsAttention.find((p) => p.id === prodPer.id)!;
      expect(itemPer).toMatchObject({
        assignedJudgeCount: 1,
        submittedEvaluationCount: 1,
        pendingEvaluationCount: 0,
        // Bug #6: disabled agency ignored, active agency covered -> missingCriteriaCount = 0
        missingCriteriaCount: 0,
      });

      // Bug #7: all-removed per-product does NOT fall back to legacy JudgeAssignment
      const itemRemoved = needsAttention.find((p) => p.id === prodAllRemoved.id)!;
      expect(itemRemoved).toMatchObject({
        assignedJudgeCount: 0,
        submittedEvaluationCount: 0,
        pendingEvaluationCount: 0,
      });

      const itemLegacy = needsAttention.find((p) => p.id === prodLegacy.id)!;
      expect(itemLegacy).toMatchObject({
        assignedJudgeCount: 1,
        submittedEvaluationCount: 0,
        pendingEvaluationCount: 1,
      });

      // Cross-check total assigned from queryJudgeProgress === resolveProductRosters(..., 'active-judges')
      const progressRows = await queryJudgeProgress(prisma);
      const openProducts = await prisma.product.findMany({
        where: {
          status: {
            in: [
              ProductStatus.SUBMITTED,
              ProductStatus.APPROVED,
              ProductStatus.SCORING,
            ],
          },
        },
        select: { id: true, status: true },
      });
      const rosters = await resolveProductRosters(
        prisma,
        openProducts.map((p) => p.id),
        'active-judges',
      );
      const totalAssignedFromProgress = progressRows.reduce(
        (sum, row) => sum + row.assigned,
        0,
      );
      const totalAssignedFromRosters = openProducts.reduce((sum, p) => {
        const roster = rosters.get(p.id);
        if (!roster) return sum;
        if (
          roster.mode === 'per-product' &&
          p.status === ProductStatus.SUBMITTED
        ) {
          return sum;
        }
        return sum + roster.activeJudgeIds.length;
      }, 0);
      expect(totalAssignedFromProgress).toBe(totalAssignedFromRosters);

      // Bug #6 direct check on loadCoveredCategoryIds
      const coveredSet = await loadCoveredCategoryIds(prisma);
      expect(coveredSet.has(catCoveredWithDisabledAgency.id)).toBe(true);
    });
  });

  it('prevents assigning a concurrently revoked non-legacy judge without deadlock', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const suffix = randomUUID();
      const adminAssignmentsRepo = app.get(AdminAssignmentsRepository);
      const adminUsersRepo = app.get(AdminUsersRepository);

      const agency = await prisma.managingAgency.create({
        data: {
          code: `NL-CONC-${suffix.slice(0, 6)}`,
          name: `Non-Legacy Conc Agency ${suffix}`,
          isActive: true,
        },
      });
      const unit = await prisma.organizationUnit.create({
        data: {
          code: `NL-U-${suffix.slice(0, 6)}`,
          name: 'Non-Legacy Conc Unit',
          isActive: true,
          managingAgencyId: agency.id,
        },
      });
      const judge = await prisma.user.create({
        data: {
          email: `nl-conc-${suffix}@example.invalid`,
          fullName: 'Non-Legacy Judge',
          kind: UserKind.STAFF,
          verified: true,
          isActive: true,
          organizationUnitId: unit.id,
          userRoles: { create: [{ roleId: 'role-judge' }] },
        },
      });
      const category = await prisma.productCategory.create({
        data: {
          name: `NL Conc Cat ${suffix}`,
          isActive: true,
          agencyLinks: { create: [{ agencyId: agency.id }] },
        },
      });
      const product = await prisma.product.create({
        data: {
          registrantId: f.owner.id,
          categoryId: category.id,
          localityId: f.locality.id,
          name: `NL Conc Product ${suffix}`,
          status: ProductStatus.APPROVED,
          submittedAt: new Date(),
          formData: {},
        },
      });

      const outcomes = await Promise.allSettled([
        adminAssignmentsRepo.addProductJudgeAssignment(
          product.id,
          { judgeId: judge.id, reason: 'Manual add concurrent with revoke' },
          f.viewer.id,
          {},
          false,
        ),
        adminUsersRepo.updateStaffAccess(
          judge.id,
          {
            roleIds: ['role-viewer'],
            organizationUnitId: unit.id,
            isActive: true,
            reason: 'Concurrent revoke without legacy JudgeAssignment',
          },
          f.manager.id,
          {},
        ),
      ]);

      for (const outcome of outcomes) {
        if (outcome.status === 'rejected') {
          const msg =
            outcome.reason instanceof Error
              ? outcome.reason.message
              : String(outcome.reason);
          expect(msg).not.toMatch(/deadlock/i);
        }
      }

      const [updatedJudge, activeAssignments] = await Promise.all([
        prisma.user.findUniqueOrThrow({
          where: { id: judge.id },
          include: { userRoles: { include: { role: true } } },
        }),
        prisma.productJudgeAssignment.count({
          where: { productId: product.id, judgeId: judge.id, isActive: true },
        }),
      ]);
      const stillHasScore = updatedJudge.userRoles.some((ur) =>
        ur.role.permissions.includes(STAFF_PERMISSION.PRODUCT_SCORE),
      );
      // Invariant: never end up with an active assignment for a judge stripped of PRODUCT_SCORE
      expect(activeAssignments > 0 && !stillHasScore).toBe(false);
    });
  });
});
