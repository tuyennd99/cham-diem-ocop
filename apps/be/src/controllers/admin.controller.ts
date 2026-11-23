import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { STAFF_PERMISSION } from '@ocop/shared';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../decorators/current-user.decorator';
import { ResponseMessage } from '../decorators/response-message.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import {
  CreateJudgeDto,
  DeactivateJudgeDto,
  ReplaceAssignmentsDto,
  ResetJudgePasswordDto,
  UpdateJudgeDto,
  UpdateStaffAccessDto,
} from '../dtos/admin.dto';
import { AdminDashboardQueryDto } from '../dtos/admin-reports.dto';
import { AdminService } from '../services/admin.service';
import type { AccessTokenPayload, AuthenticatedPrincipal } from '../types/auth';
import { requestMeta } from '../utils/request-meta';

@ApiTags('Admin')
@ApiBearerAuth()
@Permissions(STAFF_PERMISSION.USER_MANAGE)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('dashboard')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  dashboard(
    @Query() query: AdminDashboardQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.admin.dashboard(
      principal.staffPermissions.includes(
        STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
      ),
      query,
    );
  }

  @Get('judges')
  listJudges() {
    return this.admin.listJudges();
  }

  @Post('judges')
  @ResponseMessage('Tạo tài khoản giám khảo thành công')
  createJudge(
    @Body() body: CreateJudgeDto,
    @CurrentUser() principal: AccessTokenPayload,
    @Req() request: Request,
  ) {
    return this.admin.createJudge(body, principal.sub, requestMeta(request));
  }

  @Put('judges/:id')
  @ResponseMessage('Cập nhật giám khảo thành công')
  updateJudge(
    @Param('id') id: string,
    @Body() body: UpdateJudgeDto,
    @CurrentUser() principal: AccessTokenPayload,
    @Req() request: Request,
  ) {
    return this.admin.updateJudge(
      id,
      body,
      principal.sub,
      requestMeta(request),
    );
  }

  @Delete('judges/:id')
  @ResponseMessage('Ngừng hoạt động tài khoản giám khảo thành công')
  deactivateJudge(
    @Param('id') id: string,
    @Body() body: DeactivateJudgeDto,
    @CurrentUser() principal: AccessTokenPayload,
    @Req() request: Request,
  ) {
    return this.admin.deactivateJudge(
      id,
      body.reason,
      principal.sub,
      requestMeta(request),
    );
  }

  @Post('judges/:id/reset-password')
  @ResponseMessage('Đặt lại mật khẩu giám khảo thành công')
  resetPassword(
    @Param('id') id: string,
    @Body() body: ResetJudgePasswordDto,
    @CurrentUser() principal: AccessTokenPayload,
    @Req() request: Request,
  ) {
    return this.admin.resetJudgePassword(
      id,
      body,
      principal.sub,
      requestMeta(request),
    );
  }

  @Get('assignments')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  assignments() {
    return this.admin.listAssignments();
  }

  @Put('assignments')
  @ResponseMessage('Cập nhật phân công thành công')
  replaceAssignments(
    @Body() body: ReplaceAssignmentsDto,
    @CurrentUser() principal: AccessTokenPayload,
    @Req() request: Request,
  ) {
    return this.admin.replaceAssignments(
      body,
      principal.sub,
      requestMeta(request),
    );
  }

  @Put('users/:id/staff-access')
  updateStaffAccess(
    @Param('id') id: string,
    @Body() body: UpdateStaffAccessDto,
    @CurrentUser() principal: AccessTokenPayload,
    @Req() request: Request,
  ) {
    return this.admin.updateStaffAccess(
      id,
      body,
      principal.sub,
      requestMeta(request),
    );
  }
}
