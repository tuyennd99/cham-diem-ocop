import { Controller, Get, Param, Query } from '@nestjs/common';
import { STAFF_PERMISSION } from '@ocop/shared';
import { ApiBearerAuth, ApiExtraModels, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PermissionsAny } from '../decorators/permissions.decorator';
import {
  AdminCriteriaSetsQueryDto,
  AdminEvaluationsQueryDto,
} from '../dtos/admin-scoring.dto';
import { AdminScoringService } from '../services/admin-scoring.service';
import { PrintDataService } from '../services/print-data.service';
import type { AuthenticatedPrincipal } from '../types/auth';

@ApiTags('Admin scoring & print')
@ApiBearerAuth()
@PermissionsAny(STAFF_PERMISSION.ADMIN_VIEW, STAFF_PERMISSION.PRODUCT_SCORE)
@ApiExtraModels(AdminCriteriaSetsQueryDto, AdminEvaluationsQueryDto)
@Controller('admin')
export class AdminScoringController {
  constructor(
    private readonly scoring: AdminScoringService,
    private readonly printData: PrintDataService,
  ) {}

  @Get('criteria-sets')
  listCriteriaSets(
    @Query() query: AdminCriteriaSetsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.scoring.listCriteriaSets(query, principal);
  }

  @Get('criteria-sets/:id')
  getCriteriaSet(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.scoring.getCriteriaSet(id, principal);
  }

  @Get('criteria-sets/:id/print-data')
  getCriteriaSetPrintData(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.printData.getCriteriaSetPrintData(id, principal);
  }

  @Get('evaluations')
  listEvaluations(
    @Query() query: AdminEvaluationsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.scoring.listEvaluations(query, principal);
  }

  @Get('evaluations/:id/print-data')
  getEvaluationPrintData(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.printData.getEvaluationPrintData(id, principal);
  }
}
