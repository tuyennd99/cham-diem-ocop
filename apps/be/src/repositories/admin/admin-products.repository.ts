import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EvaluationStatus,
  Prisma,
  ProductPublicationState,
  ProductStatus,
} from '@prisma/client';
import {
  PRODUCT_SORT_BY,
  SORT_DIRECTION,
  toWireContract,
  type AdminProductDetail,
  type ManagingAgencySummary,
  type ProductAgencyCoverageItem,
  type ProductJudgeAssignmentRecord,
  type ProductSortBy,
  type RegistrationSnapshot,
} from '@ocop/shared';
import { PRODUCT_RESULT_HISTORY_ACTION } from '../../constants/products';
import type { AdminProductQueryDto } from '../../dtos/admin-products.dto';
import { type OrderByBuilder, resolveOrderBy } from '../../prisma/order-by';
import { PrismaService } from '../../prisma/prisma.service';
import { ACTIVE_JUDGE_WHERE } from '../../prisma/selects';
import { databaseObject } from '../../prisma/sql';
import {
  ELIGIBLE_JUDGE_SELECT,
  listEligibleJudges,
  resolveRequiredAgencies,
  type EligibleJudgeRecord,
} from '../../utils/judge-assignment';
import {
  findProductIdsMatchingCodeQuery,
  withProductCode,
} from '../../utils/product-code';
import { extractSafeApplicationForm } from '../../utils/registration-snapshot';
import { writeAudit, type AuditInput } from '../../utils/audit-log';
import { recordProductStatusEvent } from '../../utils/product-status';
import {
  lockProductRow,
  recordProductResultHistory,
  withLockedProductCategory,
} from '../../utils/product-tx';
import {
  adminProductDetailSelect,
  adminProductSelect,
  type AdminRequestMeta,
} from './admin-shared';

const ADMIN_PRODUCT_ORDER_BY: Record<
  ProductSortBy,
  OrderByBuilder<Prisma.ProductOrderByWithRelationInput>
> = {
  [PRODUCT_SORT_BY.NAME]: (dir = SORT_DIRECTION.DESC) => [
    { name: dir },
    { id: dir },
  ],
  [PRODUCT_SORT_BY.FINAL_SCORE]: (dir = SORT_DIRECTION.DESC) => [
    { finalScore: { sort: dir, nulls: 'last' } },
    { id: dir },
  ],
  [PRODUCT_SORT_BY.SUBMITTED_AT]: (dir = SORT_DIRECTION.DESC) => [
    { submittedAt: { sort: dir, nulls: 'last' } },
    { id: dir },
  ],
};

@Injectable()
export class AdminProductsRepository {
  constructor(private readonly prisma: PrismaService) {}

  listProducts(query: AdminProductQueryDto, canManage = true) {
    const orderBy = resolveOrderBy(
      query.sortBy,
      query.sortDirection ?? SORT_DIRECTION.DESC,
      ADMIN_PRODUCT_ORDER_BY,
      ADMIN_PRODUCT_ORDER_BY[PRODUCT_SORT_BY.SUBMITTED_AT],
    );

    return this.prisma.$transaction(
      async (tx) => {
        const codeMatchIds = query.q
          ? await findProductIdsMatchingCodeQuery(
              tx,
              query.q,
              canManage ? undefined : { status: { not: ProductStatus.DRAFT } },
            )
          : [];
        const where = this.adminProductWhere(query, canManage, codeMatchIds);
        const rows = await tx.product.findMany({
          where,
          select: adminProductSelect,
          orderBy,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        });
        const total = await tx.product.count({ where });
        return {
          data: rows.map(({ formData, ...row }) =>
            withProductCode({
              ...row,
              formData: extractSafeApplicationForm(formData),
            }),
          ),
          total,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async findAdminProduct(id: string, canManage = true) {
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        ...(canManage ? {} : { status: { not: ProductStatus.DRAFT } }),
      },
      select: adminProductDetailSelect,
    });
    if (!product) return null;

    const currentResult = await this.prisma.productResultHistory.findFirst({
      where: {
        productId: id,
        isCurrent: true,
        action: PRODUCT_RESULT_HISTORY_ACTION.PRODUCT_REOPENED,
      },
      select: { id: true },
    });

    const categoryAgencies: ManagingAgencySummary[] =
      product.category.agencyLinks.map((l) => l.agency);
    const requiredAgencies = resolveRequiredAgencies(
      {
        requiredAgencySnapshot: product.requiredAgencySnapshot,
        categoryAgencies,
      },
      'display',
    );

    const evalByJudge = new Map(product.evaluations.map((e) => [e.judgeId, e]));

    const judgeAssignments: ProductJudgeAssignmentRecord[] =
      product.judgeAssignments.map((pa) => {
        const ev = evalByJudge.get(pa.judgeId);
        return {
          id: pa.id,
          productId: pa.productId,
          judgeId: pa.judgeId,
          managingAgencyId: pa.managingAgencyId,
          managingAgency: pa.managingAgency,
          organizationUnitId: pa.organizationUnitId,
          organizationUnitName: pa.judge.organizationUnit?.name ?? null,
          isManual: pa.isManual,
          mustSubmitToComplete: pa.mustSubmitToComplete,
          isActive: pa.isActive,
          assignedAt: pa.assignedAt.toISOString(),
          assignedBy: pa.assignedBy,
          removedAt: pa.removedAt?.toISOString() ?? null,
          removedBy: pa.removedBy,
          removeReason: pa.removeReason,
          judge: pa.judge,
          evaluation: ev
            ? {
                id: ev.id,
                status: ev.status,
                previousStatus: ev.previousStatus,
                total: ev.total,
                submittedAt: ev.submittedAt?.toISOString() ?? null,
                reopenedAt: ev.reopenedAt?.toISOString() ?? null,
              }
            : null,
        };
      });

    const agencyCoverage: ProductAgencyCoverageItem[] = requiredAgencies.map(
      (agency) => {
        const matchingActive = judgeAssignments.filter(
          (a) =>
            a.isActive &&
            (a.managingAgencyId === agency.id ||
              a.judge.organizationUnit?.managingAgency?.id === agency.id),
        );
        const submittedCount = matchingActive.filter(
          (a) => a.evaluation?.status === EvaluationStatus.SUBMITTED,
        ).length;
        return {
          agency,
          activeJudgeCount: matchingActive.length,
          submittedCount,
          hasMissingJudges: matchingActive.length === 0,
        };
      },
    );

    const missingAgencyNames = agencyCoverage
      .filter((c) => c.hasMissingJudges)
      .map((c) => c.agency.name);

    const {
      judgeAssignments: _pa,
      evaluations: _ev,
      resultHistory,
      statusEvents,
      requiredAgencySnapshot: _snap,
      registrationSnapshot,
      category,
      ...rest
    } = product;

    return toWireContract<AdminProductDetail>(
      withProductCode({
        ...rest,
        registrationSnapshot:
          registrationSnapshot &&
          typeof registrationSnapshot === 'object' &&
          !Array.isArray(registrationSnapshot)
            ? (registrationSnapshot as unknown as RegistrationSnapshot)
            : null,
        category: {
          id: category.id,
          name: category.name,
          managingAgencies: categoryAgencies,
        },
        formData: extractSafeApplicationForm(product.formData),
        judgeAssignments,
        agencyCoverage,
        missingAgencyNames,
        resultHistory: resultHistory.slice(0, 5),
        historyHasMore: {
          status: statusEvents.length > 5,
          result: resultHistory.length > 5,
        },
        hasReopenedCurrentResult: Boolean(currentResult),
        statusEvents: statusEvents.slice(0, 5),
      }),
    );
  }

  async productHistory(
    productId: string,
    kind: 'status' | 'result',
    limit: number,
    cursor: string | undefined,
    canManage: boolean,
  ) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        ...(canManage ? {} : { status: { not: ProductStatus.DRAFT } }),
      },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    if (kind === 'status') {
      if (
        cursor &&
        !(await this.prisma.productStatusEvent.findFirst({
          where: { id: cursor, productId },
          select: { id: true },
        }))
      ) {
        throw new BadRequestException('Invalid history cursor');
      }
      const rows = await this.prisma.productStatusEvent.findMany({
        where: { productId },
        orderBy: adminProductDetailSelect.statusEvents.orderBy,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        take: limit + 1,
        select: { id: true, ...adminProductDetailSelect.statusEvents.select },
      });
      return {
        items: rows.slice(0, limit),
        nextCursor: rows.length > limit ? rows[limit - 1].id : null,
      };
    }
    if (
      cursor &&
      !(await this.prisma.productResultHistory.findFirst({
        where: { id: cursor, productId },
        select: { id: true },
      }))
    ) {
      throw new BadRequestException('Invalid history cursor');
    }
    const rows = await this.prisma.productResultHistory.findMany({
      where: { productId },
      orderBy: adminProductDetailSelect.resultHistory.orderBy,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
      select: adminProductDetailSelect.resultHistory.select,
    });
    return {
      items: rows.slice(0, limit),
      nextCursor: rows.length > limit ? rows[limit - 1].id : null,
    };
  }

  async findAdminAttachments(productId: string, canManage = true) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        ...(canManage ? {} : { status: { not: ProductStatus.DRAFT } }),
      },
      select: {
        attachments: {
          select: { id: true, type: true, fileName: true, createdAt: true },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
      },
    });
    return product?.attachments ?? null;
  }

  async approveProduct(
    productId: string,
    reason: string | undefined,
    judgeIds: string[] | undefined,
    actorId: string,
    meta: AdminRequestMeta,
    canManage: boolean,
  ) {
    await this.prisma.$transaction(
      async (tx) => {
        const locked = await withLockedProductCategory(tx, {
          productId,
          loadInitial: () =>
            tx.product.findUnique({
              where: { id: productId },
              select: { id: true, categoryId: true, status: true },
            }),
          reloadAfterLock: () =>
            tx.product.findUnique({
              where: { id: productId },
              select: {
                id: true,
                name: true,
                status: true,
                categoryId: true,
              },
            }),
          onMissing: 'throw-not-found',
          categoryChangedMessage: 'Product category changed while approving',
        });
        const product = locked!.product;
        if (product.status !== ProductStatus.SUBMITTED) {
          throw new ConflictException(
            'Chỉ có thể duyệt hồ sơ đang ở trạng thái Đã nộp (chờ duyệt)',
          );
        }

        let { requiredAgencies, judges: autoJudges } = await listEligibleJudges(
          tx,
          {
            mode: 'auto',
            categoryId: product.categoryId,
          },
        );
        let selectedJudges: EligibleJudgeRecord[];
        if (judgeIds !== undefined) {
          const requestedIds = [
            ...new Set(judgeIds.map((id) => id.trim()).filter(Boolean)),
          ];
          if (requestedIds.length === 0) {
            throw new BadRequestException(
              'Vui lòng chọn ít nhất một giám khảo để duyệt hồ sơ',
            );
          }
          const sortedIds = [...requestedIds].sort();
          await tx.$queryRaw(
            Prisma.sql`SELECT "id" FROM ${databaseObject('users')}
              WHERE "id" IN (${Prisma.join(sortedIds)})
              ORDER BY "id" FOR UPDATE`,
          );
          ({ requiredAgencies, judges: autoJudges } = await listEligibleJudges(
            tx,
            {
              mode: 'auto',
              categoryId: product.categoryId,
            },
          ));
          selectedJudges = await tx.user.findMany({
            where: {
              id: { in: requestedIds },
              ...ACTIVE_JUDGE_WHERE,
            },
            select: ELIGIBLE_JUDGE_SELECT,
            orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
          });
          if (selectedJudges.length !== requestedIds.length) {
            throw new BadRequestException(
              'Có giám khảo được chọn không tồn tại hoặc không còn hoạt động',
            );
          }
        } else {
          if (autoJudges.length > 0) {
            const sortedJudgeIds = autoJudges.map((j) => j.id).sort();
            await tx.$queryRaw(
              Prisma.sql`SELECT "id" FROM ${databaseObject('users')}
                WHERE "id" IN (${Prisma.join(sortedJudgeIds)})
                ORDER BY "id" FOR UPDATE`,
            );
            ({ requiredAgencies, judges: autoJudges } =
              await listEligibleJudges(tx, {
                mode: 'auto',
                categoryId: product.categoryId,
              }));
          }
          if (autoJudges.length === 0) {
            throw new BadRequestException(
              'Cần ít nhất một giám khảo để duyệt hồ sơ',
            );
          }
          selectedJudges = autoJudges;
        }
        const recommendedJudgeIds = new Set(autoJudges.map((j) => j.id));

        const approvedAt = new Date();
        await tx.product.update({
          where: { id: productId },
          data: {
            status: ProductStatus.APPROVED,
            approvedAt,
            approvedById: actorId,
            returnReason: null,
            returnedAt: null,
            returnedById: null,
            requiredAgencySnapshot: requiredAgencies.map((a) => ({ ...a })),
          },
        });

        if (selectedJudges.length > 0) {
          const existingAssignments = await tx.productJudgeAssignment.findMany({
            where: {
              productId,
              judgeId: { in: selectedJudges.map((judge) => judge.id) },
            },
            select: { judgeId: true },
          });
          const existingJudgeIds = new Set(
            existingAssignments.map((item) => item.judgeId),
          );
          const toCreate: Prisma.ProductJudgeAssignmentCreateManyInput[] = [];
          const reactivateByUnit = new Map<
            string,
            {
              managingAgencyId: string | null;
              organizationUnitId: string | null;
              isManual: boolean;
              judgeIds: string[];
            }
          >();
          for (const judge of selectedJudges) {
            const unit = judge.organizationUnit;
            const managingAgencyId = unit?.managingAgencyId ?? null;
            const organizationUnitId = unit?.id ?? null;
            const isManual = !recommendedJudgeIds.has(judge.id);
            if (!existingJudgeIds.has(judge.id)) {
              toCreate.push({
                productId,
                judgeId: judge.id,
                managingAgencyId,
                organizationUnitId,
                isManual,
                isActive: true,
                mustSubmitToComplete: false,
                assignedById: actorId,
                assignedAt: approvedAt,
              });
            } else {
              const key = `${managingAgencyId ?? ''}|${organizationUnitId ?? ''}|${isManual ? '1' : '0'}`;
              const group = reactivateByUnit.get(key) ?? {
                managingAgencyId,
                organizationUnitId,
                isManual,
                judgeIds: [],
              };
              group.judgeIds.push(judge.id);
              reactivateByUnit.set(key, group);
            }
          }
          if (toCreate.length > 0) {
            await tx.productJudgeAssignment.createMany({ data: toCreate });
          }
          for (const group of reactivateByUnit.values()) {
            await tx.productJudgeAssignment.updateMany({
              where: {
                productId,
                judgeId: { in: group.judgeIds },
              },
              data: {
                managingAgencyId: group.managingAgencyId,
                organizationUnitId: group.organizationUnitId,
                isManual: group.isManual,
                isActive: true,
                removedAt: null,
                removedById: null,
                removeReason: null,
              },
            });
          }
        }

        await recordProductStatusEvent(
          tx,
          productId,
          ProductStatus.SUBMITTED,
          ProductStatus.APPROVED,
          actorId,
          approvedAt,
          reason,
        );

        await this.audit(tx, {
          actorId,
          action: 'product.approve',
          entityType: 'Product',
          entityId: productId,
          beforeData: { status: ProductStatus.SUBMITTED },
          afterData: {
            status: ProductStatus.APPROVED,
            assignedJudgeIds: selectedJudges.map((j) => j.id),
            requiredAgencies: requiredAgencies.map((a) => a.code),
          },
          reason,
          ...meta,
        });
      },
      { timeout: 15000, maxWait: 10000 },
    );

    return this.findAdminProduct(productId, canManage);
  }

  async returnProduct(
    productId: string,
    reason: string,
    actorId: string,
    meta: AdminRequestMeta,
    canManage: boolean,
  ) {
    await this.prisma.$transaction(
      async (tx) => {
        await lockProductRow(tx, productId);
        const product = await tx.product.findUnique({
          where: { id: productId },
          select: { id: true, status: true },
        });
        if (!product) throw new NotFoundException('Product not found');
        if (product.status !== ProductStatus.SUBMITTED) {
          throw new ConflictException(
            'Chỉ có thể trả lại hồ sơ đang ở trạng thái Đã nộp (chờ duyệt)',
          );
        }

        const returnedAt = new Date();
        await tx.product.update({
          where: { id: productId },
          data: {
            status: ProductStatus.RETURNED,
            returnReason: reason,
            returnedAt,
            returnedById: actorId,
          },
        });

        await recordProductStatusEvent(
          tx,
          productId,
          ProductStatus.SUBMITTED,
          ProductStatus.RETURNED,
          actorId,
          returnedAt,
          reason,
        );

        await this.audit(tx, {
          actorId,
          action: 'product.return',
          entityType: 'Product',
          entityId: productId,
          beforeData: { status: ProductStatus.SUBMITTED },
          afterData: { status: ProductStatus.RETURNED, returnReason: reason },
          reason,
          ...meta,
        });
      },
      { timeout: 15000, maxWait: 10000 },
    );

    return this.findAdminProduct(productId, canManage);
  }

  async publishProductResults(
    productId: string,
    reason: string | undefined,
    actorId: string,
    meta: AdminRequestMeta,
    canManage: boolean,
  ) {
    await this.prisma.$transaction(
      async (tx) => {
        await lockProductRow(tx, productId);
        const product = await tx.product.findUnique({
          where: { id: productId },
          select: {
            id: true,
            status: true,
            finalScore: true,
            starRating: true,
            publicationState: true,
          },
        });
        if (!product) throw new NotFoundException('Product not found');
        if (
          product.status !== ProductStatus.COMPLETED ||
          product.finalScore === null ||
          product.starRating === null
        ) {
          throw new ConflictException(
            'Chỉ có thể công bố kết quả cho hồ sơ đã hoàn tất chấm điểm và có kết quả hợp lệ',
          );
        }

        const submittedCount = await tx.evaluation.count({
          where: { productId, status: EvaluationStatus.SUBMITTED },
        });
        const publishedAt = new Date();
        await tx.product.update({
          where: { id: productId },
          data: {
            publicationState: ProductPublicationState.PUBLISHED,
            publishedFinalScore: product.finalScore,
            publishedStarRating: product.starRating,
            publishedAt,
            publishedById: actorId,
          },
        });

        await recordProductResultHistory(tx, {
          productId,
          action:
            product.publicationState === ProductPublicationState.UPDATING
              ? PRODUCT_RESULT_HISTORY_ACTION.REPUBLISHED
              : PRODUCT_RESULT_HISTORY_ACTION.PUBLISHED,
          finalScore: product.finalScore,
          starRating: product.starRating,
          actorId,
          reason,
          snapshot: {
            evaluationCount: submittedCount,
            publicationState: ProductPublicationState.PUBLISHED,
          },
        });

        await this.audit(tx, {
          actorId,
          action: 'product.publish_results',
          entityType: 'Product',
          entityId: productId,
          beforeData: { publicationState: product.publicationState },
          afterData: {
            publicationState: ProductPublicationState.PUBLISHED,
            finalScore: product.finalScore,
            starRating: product.starRating,
          },
          reason,
          ...meta,
        });
      },
      { timeout: 15000, maxWait: 10000 },
    );

    return this.findAdminProduct(productId, canManage);
  }

  async reopenProduct(
    productId: string,
    reason: string | undefined,
    actorId: string,
    meta: AdminRequestMeta,
    canManage: boolean,
  ) {
    await this.prisma.$transaction(
      async (tx) => {
        const locked = await withLockedProductCategory(tx, {
          productId,
          loadInitial: () =>
            tx.product.findUnique({
              where: { id: productId },
              select: { id: true, categoryId: true },
            }),
          reloadAfterLock: () =>
            tx.product.findUnique({
              where: { id: productId },
              select: {
                id: true,
                categoryId: true,
                status: true,
                finalScore: true,
                starRating: true,
                publicationState: true,
              },
            }),
          onMissing: 'throw-not-found',
          categoryChangedMessage: 'Product category changed while reopening',
        });
        const product = locked!.product;
        if (product.status !== ProductStatus.COMPLETED) {
          throw new ConflictException(
            'Chỉ có thể mở lại hồ sơ đang ở trạng thái Hoàn tất chấm điểm',
          );
        }

        const reopenedAt = new Date();
        const nextPubState =
          product.publicationState === ProductPublicationState.PUBLISHED
            ? ProductPublicationState.UPDATING
            : product.publicationState;

        await tx.product.update({
          where: { id: productId },
          data: {
            status: ProductStatus.SCORING,
            completedAt: null,
            finalScore: null,
            starRating: null,
            publicationState: nextPubState,
          },
        });

        await recordProductStatusEvent(
          tx,
          productId,
          ProductStatus.COMPLETED,
          ProductStatus.SCORING,
          actorId,
          reopenedAt,
          reason,
        );

        const evalCount = await tx.evaluation.count({
          where: { productId, status: EvaluationStatus.SUBMITTED },
        });
        await recordProductResultHistory(tx, {
          productId,
          action: PRODUCT_RESULT_HISTORY_ACTION.PRODUCT_REOPENED,
          finalScore: null,
          starRating: null,
          actorId,
          reason,
          snapshot: {
            evaluationCount: evalCount,
            publicationState: nextPubState,
          },
        });

        await this.audit(tx, {
          actorId,
          action: 'product.reopen',
          entityType: 'Product',
          entityId: productId,
          beforeData: {
            status: product.status,
            finalScore: product.finalScore,
            starRating: product.starRating,
            publicationState: product.publicationState,
          },
          afterData: {
            status: ProductStatus.SCORING,
            finalScore: null,
            starRating: null,
            publicationState: nextPubState,
          },
          reason,
          ...meta,
        });
      },
      { timeout: 15000, maxWait: 10000 },
    );

    return this.findAdminProduct(productId, canManage);
  }

  async productResults(productId: string, canManage = true) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        ...(canManage ? {} : { status: { not: ProductStatus.DRAFT } }),
      },
      select: {
        id: true,
        codeNumber: true,
        name: true,
        status: true,
        publicationState: true,
        publishedFinalScore: true,
        publishedStarRating: true,
        publishedAt: true,
        finalScore: true,
        starRating: true,
        category: { select: { id: true, name: true } },
        evaluations: {
          where: canManage
            ? {}
            : {
                status: {
                  in: [EvaluationStatus.SUBMITTED, EvaluationStatus.EXCLUDED],
                },
              },
          orderBy: [{ createdAt: 'asc' }, { judgeId: 'asc' }],
          include: {
            judge: {
              select: {
                id: true,
                fullName: true,
                email: true,
                organizationUnit: { select: { id: true, name: true } },
              },
            },
            scores: {
              include: {
                subCriterion: {
                  select: {
                    id: true,
                    code: true,
                    criterion: {
                      select: { id: true, code: true, name: true },
                    },
                  },
                },
                option: { select: { id: true, label: true, points: true } },
              },
              orderBy: { subCriterionId: 'asc' },
            },
          },
        },
      },
    });
    return product && withProductCode(product);
  }

  private adminProductWhere(
    query: AdminProductQueryDto,
    canManage: boolean,
    codeMatchIds: string[] = [],
  ): Prisma.ProductWhereInput {
    const conditions: Prisma.ProductWhereInput[] = [];
    if (!canManage) conditions.push({ status: { not: ProductStatus.DRAFT } });
    if (query.status) conditions.push({ status: query.status });
    if (query.categoryId) conditions.push({ categoryId: query.categoryId });
    if (query.registrantId)
      conditions.push({ registrantId: query.registrantId });
    if (query.registrantQ) {
      conditions.push({
        registrant: {
          is: {
            OR: [
              {
                fullName: { contains: query.registrantQ, mode: 'insensitive' },
              },
              { email: { contains: query.registrantQ, mode: 'insensitive' } },
            ],
          },
        },
      });
    }
    if (query.localityId) conditions.push({ localityId: query.localityId });
    else if (query.unmappedLocality) conditions.push({ localityId: null });
    if (query.registrationType)
      conditions.push({
        formData: {
          path: ['registrationType'],
          equals: query.registrationType,
        },
      });
    if (query.assessmentYear !== undefined)
      conditions.push({
        formData: {
          path: ['assessmentYear'],
          equals: query.assessmentYear,
        },
      });
    if (query.starRating)
      conditions.push({
        status: ProductStatus.COMPLETED,
        starRating: query.starRating,
      });
    if (query.from && query.toExclusive) {
      conditions.push({
        [query.dateBasis]: {
          gte: new Date(query.from),
          lt: new Date(query.toExclusive),
        },
      });
    }
    if (query.q)
      conditions.push({
        OR: [
          { name: { contains: query.q, mode: 'insensitive' } },
          { id: { contains: query.q, mode: 'insensitive' } },
          ...(codeMatchIds.length ? [{ id: { in: codeMatchIds } }] : []),
          {
            formData: {
              path: ['entityName'],
              string_contains: query.q,
              mode: 'insensitive',
            },
          },
        ],
      });
    return { AND: conditions };
  }

  private audit(tx: Prisma.TransactionClient, input: AuditInput) {
    return writeAudit(tx, input);
  }
}
