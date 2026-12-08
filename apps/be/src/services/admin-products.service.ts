import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { accessOf, STAFF_PERMISSION } from '@ocop/shared';
import { computePaginationSkip } from '../dtos/common.dto';
import {
  AddProductJudgeAssignmentDto,
  AdminProductQueryDto,
  ProductHistoryQueryDto,
  ApproveProductDto,
  PublishProductResultsDto,
  RemoveProductJudgeAssignmentDto,
  ReopenEvaluationDto,
  ReopenProductDto,
  ReturnProductDto,
} from '../dtos/admin-products.dto';
import { AdminAssignmentsRepository } from '../repositories/admin/admin-assignments.repository';
import { AdminProductsRepository } from '../repositories/admin/admin-products.repository';
import type { AuthenticatedPrincipal, RequestMeta } from '../types/auth';
import { invalidatePublicCacheForMutation } from '../utils/public-cache';
import { RedisService } from './redis.service';

@Injectable()
export class AdminProductsService {
  constructor(
    private readonly products: AdminProductsRepository,
    private readonly assignments: AdminAssignmentsRepository,
    @Optional() private readonly redis?: RedisService,
  ) {}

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
    const { data, total } = await this.products.listProducts(query, canManage);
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
    const product = await this.products.findAdminProduct(id, canManage);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  productHistory(
    id: string,
    kind: string,
    query: ProductHistoryQueryDto,
    canManage: boolean,
  ) {
    if (kind !== 'status' && kind !== 'result') {
      throw new BadRequestException('Invalid history type');
    }
    return this.products.productHistory(
      id,
      kind,
      query.limit,
      query.cursor,
      canManage,
    );
  }

  async productAttachments(id: string, canManage = true) {
    const attachments = await this.products.findAdminAttachments(id, canManage);
    if (!attachments) throw new NotFoundException('Product not found');
    return attachments;
  }

  async productResults(id: string, canManage = true) {
    const result = await this.products.productResults(id, canManage);
    if (!result) throw new NotFoundException('Product not found');
    return result;
  }

  async approveProduct(
    id: string,
    input: ApproveProductDto,
    principal: AuthenticatedPrincipal,
    meta: RequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.products.approveProduct(
      id,
      input.reason,
      input.judgeIds,
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCacheForMutation(this.redis, {
      kind: 'public-products',
    });
    return product;
  }

  async returnProduct(
    id: string,
    input: ReturnProductDto,
    principal: AuthenticatedPrincipal,
    meta: RequestMeta,
  ) {
    if (!input.reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do trả lại hồ sơ');
    }
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.products.returnProduct(
      id,
      input.reason.trim(),
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCacheForMutation(this.redis, {
      kind: 'public-products',
    });
    return product;
  }

  async publishProductResults(
    id: string,
    input: PublishProductResultsDto,
    principal: AuthenticatedPrincipal,
    meta: RequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.products.publishProductResults(
      id,
      input.reason,
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCacheForMutation(this.redis, {
      kind: 'public-products',
    });
    return product;
  }

  async reopenProduct(
    id: string,
    input: ReopenProductDto,
    principal: AuthenticatedPrincipal,
    meta: RequestMeta,
  ) {
    if (!input.reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do mở lại hồ sơ');
    }
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.products.reopenProduct(
      id,
      input.reason.trim(),
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCacheForMutation(this.redis, {
      kind: 'public-products',
    });
    return product;
  }

  listEligibleJudgesForProduct(id: string) {
    return this.assignments.listEligibleJudgesForProduct(id);
  }

  listApprovalJudgesForProduct(id: string) {
    return this.assignments.listApprovalJudgesForProduct(id);
  }

  async addProductJudgeAssignment(
    id: string,
    input: AddProductJudgeAssignmentDto,
    principal: AuthenticatedPrincipal,
    meta: RequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const result = await this.assignments.addProductJudgeAssignment(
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
      await invalidatePublicCacheForMutation(this.redis, {
        kind: 'public-products',
      });
    }
    return result;
  }

  async removeProductJudgeAssignment(
    id: string,
    judgeId: string,
    input: RemoveProductJudgeAssignmentDto,
    principal: AuthenticatedPrincipal,
    meta: RequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.assignments.removeProductJudgeAssignment(
      id,
      judgeId,
      input.reason,
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCacheForMutation(this.redis, {
      kind: 'public-products',
    });
    return product;
  }

  async reopenEvaluation(
    id: string,
    evaluationId: string,
    input: ReopenEvaluationDto,
    principal: AuthenticatedPrincipal,
    meta: RequestMeta,
  ) {
    const canManage = accessOf(principal).can(
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    );
    const product = await this.assignments.reopenEvaluation(
      id,
      evaluationId,
      input.reason,
      principal.sub,
      meta,
      canManage,
    );
    if (!product) throw new NotFoundException('Product not found');
    await invalidatePublicCacheForMutation(this.redis, {
      kind: 'public-products',
    });
    return product;
  }
}
