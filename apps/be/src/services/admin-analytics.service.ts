import { Injectable } from '@nestjs/common';
import { EvaluationStatus, ProductStatus } from '@prisma/client';
import {
  AdminDashboardQueryDto,
  AdminReportQueryDto,
} from '../dtos/admin-reports.dto';
import { AdminAnalyticsRepository } from '../repositories/admin/admin-analytics.repository';
import { summarizeProductScoring } from '../utils/judge-assignment';
import { formatProductCode } from '../utils/product-code';
import {
  buildAnalyticsDashboard,
  buildRegistrationReport,
  buildResultsReport,
} from '../utils/reporting';

@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly analytics: AdminAnalyticsRepository) {}

  async dashboard(canManage = true, query?: AdminDashboardQueryDto) {
    const { queuePage, queueSearch, judgePage, judgeSearch, ...reportQuery } =
      query ?? {};
    const [
      { productStatuses, judgeProgress, nextProducts, nextProductsCount },
      snap,
    ] = await Promise.all([
      this.analytics.dashboardData(canManage, queuePage, queueSearch),
      this.analytics.reportingSnapshot(reportQuery),
    ]);
    const productsByStatus = Object.fromEntries(
      Object.values(ProductStatus).map((status) => [status, 0]),
    ) as Record<ProductStatus, number>;
    for (const row of productStatuses)
      productsByStatus[row.status] = row._count._all;

    const allJudges = judgeProgress.map((judge) => ({
      ...judge,
      pending: judge.assigned - judge.submitted,
    }));
    const normalizedJudgeSearch = judgeSearch?.trim().toLowerCase() ?? '';
    const filteredJudges = normalizedJudgeSearch
      ? allJudges.filter(
          (judge) =>
            judge.fullName.toLowerCase().includes(normalizedJudgeSearch) ||
            judge.judgeId.toLowerCase().includes(normalizedJudgeSearch),
        )
      : allJudges;
    const shouldPageJudges =
      judgePage !== undefined || judgeSearch !== undefined;
    const judgeLimit = 5;
    const resolvedJudgePage = Math.max(1, judgePage ?? 1);
    const judges = shouldPageJudges
      ? filteredJudges.slice(
          (resolvedJudgePage - 1) * judgeLimit,
          resolvedJudgePage * judgeLimit,
        )
      : filteredJudges;
    type QueueProductItem = {
      readonly id: string;
      readonly codeNumber?: number | null;
      readonly name: string;
      readonly status: ProductStatus;
      readonly submittedAt: Date | null;
      readonly category: {
        readonly id: string;
        readonly name: string;
        readonly assignments?: ReadonlyArray<{ readonly judgeId: string }>;
      };
      readonly roster?: {
        readonly mode: 'per-product' | 'legacy';
        readonly totalPerProductAssignments: number;
        readonly activeJudgeIds: readonly string[];
      };
      readonly judgeAssignments?: ReadonlyArray<{ readonly judgeId: string }>;
      readonly _count?: { readonly judgeAssignments?: number };
      readonly evaluations: ReadonlyArray<{
        readonly judgeId: string;
        readonly status: EvaluationStatus;
      }>;
    };
    const needsAttention = (nextProducts as QueueProductItem[]).map(
      (product) => {
        const submittedJudgeIds = product.evaluations
          .filter(
            (evaluation) => evaluation.status === EvaluationStatus.SUBMITTED,
          )
          .map(({ judgeId }) => judgeId);
        const summary = summarizeProductScoring(
          product.roster
            ? {
                totalPerProductAssignments:
                  product.roster.totalPerProductAssignments,
                activePerProductJudgeIds:
                  product.roster.mode === 'per-product'
                    ? product.roster.activeJudgeIds
                    : [],
                legacyJudgeIds:
                  product.roster.mode === 'legacy'
                    ? product.roster.activeJudgeIds
                    : [],
                submittedJudgeIds,
              }
            : {
                totalPerProductAssignments:
                  product._count?.judgeAssignments ??
                  product.judgeAssignments?.length ??
                  0,
                activePerProductJudgeIds:
                  product.judgeAssignments?.map(({ judgeId }) => judgeId) ?? [],
                legacyJudgeIds:
                  product.category.assignments?.map(({ judgeId }) => judgeId) ??
                  [],
                submittedJudgeIds,
              },
        );
        const code =
          typeof product.codeNumber === 'number'
            ? formatProductCode(product.codeNumber)
            : undefined;
        return {
          id: product.id,
          ...(typeof product.codeNumber === 'number'
            ? { codeNumber: product.codeNumber }
            : {}),
          ...(code ? { code } : {}),
          name: product.name,
          status: product.status as 'SUBMITTED' | 'APPROVED' | 'SCORING',
          submittedAt: product.submittedAt,
          category: {
            id: product.category.id,
            name: product.category.name,
          },
          assignedJudgeCount: summary.assignedJudgeCount,
          submittedEvaluationCount: summary.submittedEvaluationCount,
          pendingEvaluationCount: summary.pendingEvaluationCount,
        };
      },
    );

    if (!snap) {
      return {
        productsByStatus,
        judges,
        needsAttention,
      };
    }

    const needsAttentionWithCoverage = needsAttention.map((item) => ({
      ...item,
      submittedAt:
        item.submittedAt instanceof Date
          ? item.submittedAt.toISOString()
          : (item.submittedAt as string | null),
      missingCriteriaCount: snap.coveredCategoryIdsAtNow.has(item.category.id)
        ? 0
        : 1,
    }));

    const analytics = buildAnalyticsDashboard({
      query: reportQuery,
      products: snap.products,
      categories: snap.categories,
      localities: snap.localities,
      coveredCategoryIdsAtNow: snap.coveredCategoryIdsAtNow,
      now: snap.generatedAt,
      historyAvailableFrom: snap.historyAvailableFrom,
      productsByStatus,
      judges,
      needsAttention: needsAttentionWithCoverage,
    });

    return {
      ...analytics,
      judgesTotal: filteredJudges.length,
      needsAttention: needsAttentionWithCoverage,
      needsAttentionTotal: nextProductsCount,
    };
  }

  async registrationsReport(query: AdminReportQueryDto) {
    const snap = await this.analytics.reportingSnapshot(query);
    return buildRegistrationReport({
      query,
      products: snap.products,
      categories: snap.categories,
      localities: snap.localities,
      now: snap.generatedAt,
      historyAvailableFrom: snap.historyAvailableFrom,
      assignmentHistoryAvailable: true,
    });
  }

  async resultsReport(query: AdminReportQueryDto) {
    const snap = await this.analytics.reportingSnapshot(query);
    return buildResultsReport({
      query,
      products: snap.products,
      categories: snap.categories,
      localities: snap.localities,
      now: snap.generatedAt,
      historyAvailableFrom: snap.historyAvailableFrom,
      assignmentHistoryAvailable: true,
    });
  }
}
