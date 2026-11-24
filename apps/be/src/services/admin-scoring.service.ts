import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AdminCriteriaSetsQueryDto,
  AdminEvaluationsQueryDto,
} from '../dtos/admin-scoring.dto';
import { AdminScoringRepository } from '../repositories/admin/admin-scoring.repository';
import type { AuthenticatedPrincipal } from '../types/auth';
import { resolveStaffScoringAccess } from '../utils/staff-access';

@Injectable()
export class AdminScoringService {
  constructor(private readonly scoring: AdminScoringRepository) {}

  async listCriteriaSets(
    query: AdminCriteriaSetsQueryDto,
    principal: AuthenticatedPrincipal,
  ) {
    const access = resolveStaffScoringAccess(principal);
    const { data, total } = await this.scoring.listCriteriaSets(query, {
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
    const access = resolveStaffScoringAccess(principal);
    const set = await this.scoring.findCriteriaSetDetail(id, {
      canViewAll: access.canView,
      scorerUserId: access.scorerUserId,
    });
    if (!set) throw new NotFoundException('Criteria set not found');
    return set;
  }

  async listEvaluations(
    query: AdminEvaluationsQueryDto,
    principal: AuthenticatedPrincipal,
  ) {
    const access = resolveStaffScoringAccess(principal);
    const { data, total } = await this.scoring.listEvaluations(query, access);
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
}
