import { Injectable } from '@nestjs/common';
import { EvaluationStatus, Prisma, ProductStatus } from '@prisma/client';
import type { AdminReportFilterQuery } from '@ocop/shared';
import { PrismaService } from '../../prisma/prisma.service';
import {
  loadCoveredCategoryIds,
  queryJudgeProgress,
  resolveProductRosters,
} from '../../utils/judge-assignment';
import { extractSafeApplicationForm } from '../../utils/registration-snapshot';
import {
  formatVnBoundaryIso,
  resolveVietnamPeriod,
  type ReportingProductRecord,
} from '../../utils/reporting';

@Injectable()
export class AdminAnalyticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async dashboardData(canManage = true, queuePage?: number, queueSearch = '') {
    const queueLimit = queuePage === undefined ? 10 : 5;
    const queueWhere: Prisma.ProductWhereInput = {
      status: {
        in: [
          ProductStatus.SUBMITTED,
          ProductStatus.APPROVED,
          ProductStatus.SCORING,
        ],
      },
      ...(queueSearch
        ? {
            OR: [
              { name: { contains: queueSearch, mode: 'insensitive' } },
              {
                category: {
                  name: { contains: queueSearch, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };
    const [productStatuses, judgeProgress, rawNextProducts, nextProductsCount] =
      await Promise.all([
        this.prisma.product.groupBy({
          by: ['status'],
          where: canManage ? {} : { status: { not: ProductStatus.DRAFT } },
          _count: { _all: true },
        }),
        queryJudgeProgress(this.prisma),
        this.prisma.product.findMany({
          where: queueWhere,
          select: {
            id: true,
            codeNumber: true,
            name: true,
            status: true,
            submittedAt: true,
            category: {
              select: {
                id: true,
                name: true,
              },
            },
            evaluations: {
              where: { status: EvaluationStatus.SUBMITTED },
              select: { judgeId: true, status: true },
            },
          },
          orderBy: [
            { submittedAt: { sort: 'asc', nulls: 'last' } },
            { id: 'asc' },
          ],
          skip: ((queuePage ?? 1) - 1) * queueLimit,
          take: queueLimit,
        }),
        this.prisma.product.count({ where: queueWhere }),
      ]);
    const rosters = await resolveProductRosters(
      this.prisma,
      rawNextProducts.map((product) => product.id),
      'active-judges',
    );
    const nextProducts = rawNextProducts.map((product) => ({
      ...product,
      roster: rosters.get(product.id),
    }));
    return { productStatuses, judgeProgress, nextProducts, nextProductsCount };
  }

  private buildReportingProductWhere(
    filters: AdminReportFilterQuery | undefined,
    generatedAt: Date,
    earliestEventAt: Date | null,
  ): Prisma.ProductWhereInput {
    const productConditions: Prisma.ProductWhereInput[] = [
      { status: { not: ProductStatus.DRAFT } },
    ];
    if (filters?.categoryId) {
      productConditions.push({ categoryId: filters.categoryId });
    }
    if (filters?.localityId) {
      productConditions.push({
        OR: [
          { localityId: filters.localityId },
          { localityId: null, localityCodeAtSubmit: filters.localityId },
        ],
      });
    }
    if (filters?.registrationType) {
      productConditions.push({
        formData: {
          path: ['registrationType'],
          equals: filters.registrationType,
        },
      });
    }
    if (filters?.assessmentYear !== undefined) {
      productConditions.push({
        OR: [
          {
            formData: {
              path: ['assessmentYear'],
              equals: filters.assessmentYear,
            },
          },
          {
            formData: {
              path: ['assessmentYear'],
              equals: String(filters.assessmentYear),
            },
          },
        ],
      });
    }
    if (filters?.year !== undefined) {
      const period = resolveVietnamPeriod(
        { year: filters.year, month: filters.month },
        generatedAt,
        earliestEventAt,
      );
      const yearStart = new Date(formatVnBoundaryIso(period.year, 1, 1));
      const minStart =
        period.prevFromDate.getTime() < yearStart.getTime()
          ? period.prevFromDate
          : yearStart;
      const asOfDate = period.asOfDate;
      productConditions.push({
        OR: [
          { submittedAt: null },
          { status: ProductStatus.COMPLETED, completedAt: null },
          { submittedAt: { lt: asOfDate }, completedAt: null },
          {
            submittedAt: { lt: asOfDate },
            completedAt: { gte: minStart },
          },
          { completedAt: { gte: minStart, lt: asOfDate } },
        ],
      });
    }
    return { AND: productConditions };
  }

  async reportingSnapshot(filters?: AdminReportFilterQuery) {
    return this.prisma.$transaction(
      async (tx) => {
        const earliestEvent = await tx.productStatusEvent.findFirst({
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        });
        const generatedAt = new Date();
        const where = this.buildReportingProductWhere(
          filters,
          generatedAt,
          earliestEvent?.createdAt ?? null,
        );

        const rawProducts = await tx.product.findMany({
          where,
          select: {
            id: true,
            name: true,
            registrantId: true,
            status: true,
            submittedAt: true,
            completedAt: true,
            finalScore: true,
            starRating: true,
            formData: true,
            localityId: true,
            localityCodeAtSubmit: true,
            localityNameAtSubmit: true,
            provinceNameAtSubmit: true,
            locality: {
              select: {
                id: true,
                code: true,
                name: true,
                provinceName: true,
              },
            },
            category: {
              select: {
                id: true,
                name: true,
              },
            },
            statusEvents: {
              select: {
                sequence: true,
                toStatus: true,
                createdAt: true,
              },
              orderBy: { sequence: 'asc' },
            },
          },
          orderBy: { id: 'asc' },
        });
        const categories = await tx.productCategory.findMany({
          select: {
            id: true,
            name: true,
          },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        });
        const localities = await tx.locality.findMany({
          select: {
            id: true,
            code: true,
            name: true,
            provinceName: true,
          },
          orderBy: [{ provinceName: 'asc' }, { name: 'asc' }, { id: 'asc' }],
        });
        const coveredCategoryIdsAtNow = await loadCoveredCategoryIds(tx);

        const products: ReportingProductRecord[] = rawProducts.map((p) => {
          const safeForm = extractSafeApplicationForm(p.formData);
          const locality =
            p.status !== ProductStatus.DRAFT && p.localityNameAtSubmit
              ? {
                  id: p.localityId ?? p.localityCodeAtSubmit ?? 'SUBMITTED_LOC',
                  code: p.localityCodeAtSubmit ?? p.locality?.code ?? '',
                  name: p.localityNameAtSubmit,
                  provinceName:
                    p.provinceNameAtSubmit ?? p.locality?.provinceName ?? '',
                }
              : p.locality;
          return {
            id: p.id,
            name: p.name,
            registrantId: p.registrantId,
            status: p.status,
            submittedAt: p.submittedAt,
            completedAt: p.completedAt,
            finalScore: p.finalScore,
            starRating: p.starRating,
            registrationType: safeForm.registrationType ?? null,
            assessmentYear: safeForm.assessmentYear ?? null,
            category: p.category,
            locality,
            statusEvents: p.statusEvents,
          };
        });

        return {
          generatedAt,
          products,
          categories,
          localities,
          coveredCategoryIdsAtNow,
          historyAvailableFrom: earliestEvent?.createdAt ?? null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
