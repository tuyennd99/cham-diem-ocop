import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EvaluationStatus, ProductStatus } from '@prisma/client';
import { accessOf, STAFF_PERMISSION } from '@ocop/shared';
import {
  CreateJudgeDto,
  ReplaceAssignmentsDto,
  ResetJudgePasswordDto,
  UpdateJudgeDto,
  UpdateStaffAccessDto,
} from '../dtos/admin.dto';
import { computePaginationSkip } from '../dtos/common.dto';
import {
  AddProductJudgeAssignmentDto,
  AdminProductQueryDto,
  ApproveProductDto,
  PublishProductResultsDto,
  RemoveProductJudgeAssignmentDto,
  ReopenEvaluationDto,
  ReopenProductDto,
  ReturnProductDto,
} from '../dtos/admin-products.dto';
import {
  AdminDashboardQueryDto,
  AdminReportQueryDto,
} from '../dtos/admin-reports.dto';
import {
  AdminCriteriaSetsQueryDto,
  AdminEvaluationsQueryDto,
} from '../dtos/admin-scoring.dto';
import {
  AdminRepository,
  type AdminRequestMeta,
} from '../repositories/admin.repository';
import { isUniqueConstraint } from '../prisma/errors';
import type { AuthenticatedPrincipal } from '../types/auth';
import { assertPasswordLength, hashPassword } from '../utils/password';
import { summarizeProductScoring } from '../utils/judge-assignment';
import {
  buildAnalyticsDashboard,
  buildRegistrationReport,
  buildResultsReport,
} from '../utils/reporting';
import { formatProductCode } from '../utils/product-code';
import {
  CACHE_PREFIXES,
  invalidatePublicCachePrefixes,
} from '../utils/public-cache';
import { RedisService } from './redis.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly repository: AdminRepository,
    @Optional() private readonly redis?: RedisService,
  ) {}

  async dashboard(canManage = true, query?: AdminDashboardQueryDto) {
    const { queuePage, queueSearch, judgePage, judgeSearch, ...reportQuery } =
      query ?? {};
    const [
      { productStatuses, judgeProgress, nextProducts, nextProductsCount },
      snap,
    ] = await Promise.all([
      this.repository.dashboardData(canManage, queuePage, queueSearch),
      this.repository.reportingSnapshot(reportQuery),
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
    const snap = await this.repository.reportingSnapshot(query);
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
    const snap = await this.repository.reportingSnapshot(query);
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

  listJudges() {
    return this.repository.listJudges();
  }

  listEligibleJudgesForProduct(id: string) {
    return this.repository.listEligibleJudgesForProduct(id);
  }

  async updateStaffAccess(
    id: string,
    input: UpdateStaffAccessDto,
    actorId: string,
    meta: AdminRequestMeta,
  ) {
    if (!input.reason.trim())
      throw new BadRequestException('Reason is required');
    const user = await this.repository.updateStaffAccess(
      id,
      { ...input, reason: input.reason.trim() },
      actorId,
      meta,
    );
    if (!user) throw new NotFoundException('Staff user not found');
    return user;
  }

  async createJudge(
    input: CreateJudgeDto,
    actorId: string,
    meta: AdminRequestMeta,
  ) {
    const email = input.email.trim().toLowerCase();
    const fullName = input.fullName.trim();
    if (!fullName) throw new BadRequestException('Full name is required');
    const password = await this.hashPassword(input.password);
    try {
      return await this.repository.createJudge(
        {
          email,
          fullName,
          phone: input.phone?.trim() || null,
          password,
          organizationUnitId: input.organizationUnitId,
          reason: input.reason.trim(),
        },
        actorId,
        meta,
      );
    } catch (error) {
      if (this.isUniqueConstraint(error))
        throw new ConflictException('Email is already registered');
      throw error;
    }
  }

  async updateJudge(
    id: string,
    input: UpdateJudgeDto,
    actorId: string,
    meta: AdminRequestMeta,
  ) {
    if (!input.reason.trim())
      throw new BadRequestException('Reason is required');
    if (input.fullName !== undefined && !input.fullName.trim()) {
      throw new BadRequestException('Full name is required');
    }
    const judge = await this.repository.updateJudge({
      id,
      input: {
        ...input,
        ...(input.fullName === undefined
          ? {}
          : { fullName: input.fullName.trim() }),
        ...(input.phone === undefined
          ? {}
          : { phone: input.phone?.trim() || null }),
        reason: input.reason.trim(),
      },
      actorId,
      meta,
    });
    if (!judge) throw new NotFoundException('Judge not found');
    return judge;
  }

  async deactivateJudge(
    id: string,
    reason: string,
    actorId: string,
    meta: AdminRequestMeta,
  ) {
    if (!reason.trim()) throw new BadRequestException('Reason is required');
    const judge = await this.repository.deactivateJudge(
      id,
      reason.trim(),
      actorId,
      meta,
    );
    if (!judge) throw new NotFoundException('Judge not found');
    return judge;
  }

  async resetJudgePassword(
    id: string,
    input: ResetJudgePasswordDto,
    actorId: string,
    meta: AdminRequestMeta,
  ) {
    if (!input.reason.trim())
      throw new BadRequestException('Reason is required');
    const password = await this.hashPassword(input.password);
    const found = await this.repository.resetJudgePassword(
      id,
      password,
      input.reason.trim(),
      actorId,
      meta,
    );
    if (!found) throw new NotFoundException('Judge not found');
    return { id };
  }

  listAssignments() {
    return this.repository.listAssignments();
  }

  async replaceAssignments(
    input: ReplaceAssignmentsDto,
    actorId: string,
    meta: AdminRequestMeta,
  ) {
    const entries = input.assignments;
    const result = await this.repository.replaceAssignments(
      entries,
      actorId,
      input.reason,
      meta,
    );
    await invalidatePublicCachePrefixes(
      this.redis,
      CACHE_PREFIXES.PUBLIC_PRODUCTS,
    );
    return result;
  }

  async listProducts(query: AdminProductQueryDto, canManage = true) {
    computePaginationSkip(query.page, query.limit);
    if (
      (query.localityId && query.unmappedLocality) ||
      (query.from === undefined) !== (query.toExclusive === undefined)
    ) {
      throw new BadRequestException('Invalid product filter combination');
    }
    if (
      query.from &&
      query.toExclusive &&
      new Date(query.from).getTime() >= new Date(query.toExclusive).getTime()
    ) {
      throw new BadRequestException('from must be before toExclusive');
    }
    const { data, total } = await this.repository.listProducts(
      query,
      canManage,
    );
    return {
      data,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async productDetail(id: string, canManage = true) {
    const product = await this.repository.findAdminProduct(id, canManage);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async productAttachments(id: string, canManage = true) {
    const attachments = await this.repository.findAdminAttachments(
      id,
      canManage,
    );
    if (!attachments) throw new NotFoundException('Product not found');
    return attachments;
  }

  async productResults(id: string, canManage = true) {
    const result = await this.repository.productResults(id, canManage);
    if (!result) throw new NotFoundException('Product not found');
    return result;
  }

  async approveProduct(
    id: string,
    input: ApproveProductDto,
    principal: AuthenticatedPrincipal,
    meta: AdminRequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.repository.approveProduct(
      id,
      input.reason,
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCachePrefixes(
      this.redis,
      CACHE_PREFIXES.PUBLIC_PRODUCTS,
    );
    return product;
  }

  async returnProduct(
    id: string,
    input: ReturnProductDto,
    principal: AuthenticatedPrincipal,
    meta: AdminRequestMeta,
  ) {
    if (!input.reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do trả lại hồ sơ');
    }
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.repository.returnProduct(
      id,
      input.reason.trim(),
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCachePrefixes(
      this.redis,
      CACHE_PREFIXES.PUBLIC_PRODUCTS,
    );
    return product;
  }

  async publishProductResults(
    id: string,
    input: PublishProductResultsDto,
    principal: AuthenticatedPrincipal,
    meta: AdminRequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.repository.publishProductResults(
      id,
      input.reason,
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCachePrefixes(
      this.redis,
      CACHE_PREFIXES.PUBLIC_PRODUCTS,
    );
    return product;
  }

  async reopenProduct(
    id: string,
    input: ReopenProductDto,
    principal: AuthenticatedPrincipal,
    meta: AdminRequestMeta,
  ) {
    if (!input.reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do mở lại hồ sơ');
    }
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.repository.reopenProduct(
      id,
      input.reason.trim(),
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCachePrefixes(
      this.redis,
      CACHE_PREFIXES.PUBLIC_PRODUCTS,
    );
    return product;
  }

  async addProductJudgeAssignment(
    id: string,
    input: AddProductJudgeAssignmentDto,
    principal: AuthenticatedPrincipal,
    meta: AdminRequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const result = await this.repository.addProductJudgeAssignment(
      id,
      input,
      principal.sub,
      meta,
      canManage,
    );
    if (!result) throw new NotFoundException('Product not found');
    const needsRestoreConfirmation =
      'requiresRestoreConfirmation' in result &&
      result.requiresRestoreConfirmation;
    if (!needsRestoreConfirmation) {
      await invalidatePublicCachePrefixes(
        this.redis,
        CACHE_PREFIXES.PUBLIC_PRODUCTS,
      );
    }
    return result;
  }

  async removeProductJudgeAssignment(
    id: string,
    judgeId: string,
    input: RemoveProductJudgeAssignmentDto,
    principal: AuthenticatedPrincipal,
    meta: AdminRequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.repository.removeProductJudgeAssignment(
      id,
      judgeId,
      input.reason,
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCachePrefixes(
      this.redis,
      CACHE_PREFIXES.PUBLIC_PRODUCTS,
    );
    return product;
  }

  async reopenEvaluation(
    id: string,
    evaluationId: string,
    input: ReopenEvaluationDto,
    principal: AuthenticatedPrincipal,
    meta: AdminRequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.repository.reopenEvaluation(
      id,
      evaluationId,
      input.reason,
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCachePrefixes(
      this.redis,
      CACHE_PREFIXES.PUBLIC_PRODUCTS,
    );
    return product;
  }

  async listCriteriaSets(
    query: AdminCriteriaSetsQueryDto,
    principal: AuthenticatedPrincipal,
  ) {
    const access = this.resolveStaffAccess(principal);
    const { data, total } = await this.repository.listCriteriaSets(query, {
      canViewAll: access.canView,
      scorerUserId: access.scorerUserId,
    });
    return {
      data,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getCriteriaSet(id: string, principal: AuthenticatedPrincipal) {
    const access = this.resolveStaffAccess(principal);
    const set = await this.repository.findCriteriaSetDetail(id, {
      canViewAll: access.canView,
      scorerUserId: access.scorerUserId,
    });
    if (!set) throw new NotFoundException('Criteria set not found');
    return set;
  }

  async getCriteriaSetPrintData(id: string, principal: AuthenticatedPrincipal) {
    const access = this.resolveStaffAccess(principal);
    const data = await this.repository.findCriteriaSetPrintData(id, {
      canViewAll: access.canView,
      scorerUserId: access.scorerUserId,
    });
    if (!data) throw new NotFoundException('Criteria set not found');
    return data;
  }

  async listEvaluations(
    query: AdminEvaluationsQueryDto,
    principal: AuthenticatedPrincipal,
  ) {
    const access = this.resolveStaffAccess(principal);
    const { data, total } = await this.repository.listEvaluations(
      query,
      access,
    );
    return {
      data,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getEvaluationPrintData(
    evaluationId: string,
    principal: AuthenticatedPrincipal,
  ) {
    const access = this.resolveStaffAccess(principal);
    const data = await this.repository.findEvaluationPrintData(
      evaluationId,
      access,
    );
    if (!data) throw new NotFoundException('Evaluation not found');
    return data;
  }

  async productRegistrationPrintData(
    productId: string,
    principal: AuthenticatedPrincipal,
  ) {
    const access = accessOf(principal);
    const canManage = access.can(STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
    const canView = access.can(STAFF_PERMISSION.ADMIN_VIEW);
    if (!canManage && !canView) {
      throw new ForbiddenException('Insufficient role');
    }
    const data = await this.repository.findProductRegistrationPrintData(
      productId,
      { canManage, canView },
    );
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  async productResultsPrintData(
    productId: string,
    principal: AuthenticatedPrincipal,
  ) {
    const access = accessOf(principal);
    const canManage = access.can(STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
    const canView = access.can(STAFF_PERMISSION.ADMIN_VIEW);
    if (!canManage && !canView) {
      throw new ForbiddenException('Insufficient role');
    }
    const data = await this.repository.findProductResultsPrintData(productId, {
      canManage,
      canView,
    });
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  async myProductRegistrationPrintData(
    productId: string,
    registrantId: string,
  ) {
    const data = await this.repository.findProductRegistrationPrintData(
      productId,
      { canManage: false, canView: false, registrantId },
    );
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  async myProductResultsPrintData(productId: string, registrantId: string) {
    const data = await this.repository.findProductResultsPrintData(productId, {
      canManage: false,
      canView: false,
      registrantId,
    });
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  private resolveStaffAccess(principal: AuthenticatedPrincipal) {
    const access = accessOf(principal);
    const canManage = access.can(STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
    const canView = access.can(STAFF_PERMISSION.ADMIN_VIEW);
    const canScore = access.can(STAFF_PERMISSION.PRODUCT_SCORE);
    if (!canManage && !canView && !canScore) {
      throw new ForbiddenException('Insufficient role');
    }
    return {
      canManage,
      canView,
      canScore,
      scorerUserId: principal.sub,
    };
  }

  private async hashPassword(password: string) {
    assertPasswordLength(password);
    return hashPassword(password);
  }

  private isUniqueConstraint(error: unknown): boolean {
    return isUniqueConstraint(error);
  }
}
