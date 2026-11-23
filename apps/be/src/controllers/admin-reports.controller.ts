import { Controller, Get, Query } from '@nestjs/common';
import { STAFF_PERMISSION } from '@ocop/shared';
import { ApiBearerAuth, ApiExtraModels, ApiTags } from '@nestjs/swagger';
import { Permissions } from '../decorators/permissions.decorator';
import {
  AdminDashboardQueryDto,
  AdminReportQueryDto,
} from '../dtos/admin-reports.dto';
import { AdminService } from '../services/admin.service';

@ApiTags('Admin reports')
@ApiBearerAuth()
@ApiExtraModels(AdminDashboardQueryDto, AdminReportQueryDto)
@Permissions(STAFF_PERMISSION.ADMIN_VIEW)
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly admin: AdminService) {}

  @Get('registrations')
  registrations(@Query() query: AdminReportQueryDto) {
    return this.admin.registrationsReport(query);
  }

  @Get('results')
  results(@Query() query: AdminReportQueryDto) {
    return this.admin.resultsReport(query);
  }
}
