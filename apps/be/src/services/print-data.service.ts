import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { accessOf, STAFF_PERMISSION } from '@ocop/shared';
import { AdminScoringRepository } from '../repositories/admin/admin-scoring.repository';
import type { AuthenticatedPrincipal } from '../types/auth';
import { resolveStaffScoringAccess } from '../utils/staff-access';

@Injectable()
export class PrintDataService {
  constructor(private readonly scoring: AdminScoringRepository) {}

  async myProductRegistrationPrintData(
    productId: string,
    registrantId: string,
  ) {
    const data = await this.scoring.findProductRegistrationPrintData(
      productId,
      { canManage: false, canView: false, registrantId },
    );
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  async myProductResultsPrintData(productId: string, registrantId: string) {
    const data = await this.scoring.findProductResultsPrintData(productId, {
      canManage: false,
      canView: false,
      registrantId,
    });
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  async myProductCriteriaPrintData(productId: string, registrantId: string) {
    const data = await this.scoring.findProductBlankCriteriaPrintData(
      productId,
      { canManage: false, canView: false, registrantId },
    );
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  async getCriteriaSetPrintData(id: string, principal: AuthenticatedPrincipal) {
    const access = resolveStaffScoringAccess(principal);
    const data = await this.scoring.findCriteriaSetPrintData(id, {
      canViewAll: access.canView,
      scorerUserId: access.scorerUserId,
    });
    if (!data) throw new NotFoundException('Criteria set not found');
    return data;
  }

  async getEvaluationPrintData(
    evaluationId: string,
    principal: AuthenticatedPrincipal,
  ) {
    const access = resolveStaffScoringAccess(principal);
    const data = await this.scoring.findEvaluationPrintData(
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
    const access = this.resolveStaffProductPrintAccess(principal);
    const data = await this.scoring.findProductRegistrationPrintData(
      productId,
      access,
    );
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  async productResultsPrintData(
    productId: string,
    principal: AuthenticatedPrincipal,
  ) {
    const access = this.resolveStaffProductPrintAccess(principal);
    const data = await this.scoring.findProductResultsPrintData(
      productId,
      access,
    );
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  async productCriteriaPrintData(
    productId: string,
    principal: AuthenticatedPrincipal,
  ) {
    const access = this.resolveStaffProductPrintAccess(principal);
    const data = await this.scoring.findProductBlankCriteriaPrintData(
      productId,
      access,
    );
    if (!data) throw new NotFoundException('Product not found');
    return data;
  }

  private resolveStaffProductPrintAccess(principal: AuthenticatedPrincipal) {
    const access = accessOf(principal);
    const canManage = access.can(STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
    const canView = access.can(STAFF_PERMISSION.ADMIN_VIEW);
    if (!canManage && !canView) {
      throw new ForbiddenException('Insufficient role');
    }
    return { canManage, canView };
  }
}
