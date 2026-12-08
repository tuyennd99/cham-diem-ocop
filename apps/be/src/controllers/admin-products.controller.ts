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
  UploadedFile,
  UseInterceptors,
  StreamableFile,
} from '@nestjs/common';
import { STAFF_PERMISSION } from '@ocop/shared';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { CurrentUser } from '../decorators/current-user.decorator';
import {
  Permissions,
  PermissionsAny,
} from '../decorators/permissions.decorator';
import { ResponseMessage } from '../decorators/response-message.decorator';
import {
  AddProductJudgeAssignmentDto,
  AdminProductCreateDto,
  AdminProductQueryDto,
  AdminProductUpdateDto,
  ApproveProductDto,
  ProductMutationReasonDto,
  ProductHistoryQueryDto,
  PublishProductResultsDto,
  RemoveProductJudgeAssignmentDto,
  ReopenEvaluationDto,
  ReopenProductDto,
  ReturnProductDto,
} from '../dtos/admin-products.dto';
import { AdminProductsService } from '../services/admin-products.service';
import { PrintDataService } from '../services/print-data.service';
import { ProductsService } from '../services/products.service';
import { CleanupRejectedUploadInterceptor } from '../interceptors/cleanup-rejected-upload.interceptor';
import type { AuthenticatedPrincipal } from '../types/auth';
import type { UploadedPrivateFile } from '../types/files';
import { asDownload, productUploadOptions } from '../utils/private-storage';
import { requestMeta } from '../utils/request-meta';

@ApiTags('Admin products')
@ApiBearerAuth()
@Permissions(STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF)
@Controller('admin/products')
export class AdminProductsController {
  constructor(
    private readonly adminProducts: AdminProductsService,
    private readonly products: ProductsService,
    private readonly printData: PrintDataService,
  ) {}

  @Get()
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  list(
    @Query() query: AdminProductQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.adminProducts.listProducts(
      query,
      principal.staffPermissions.includes(
        STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
      ),
    );
  }

  @Get(':id')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  detail(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.adminProducts.productDetail(
      id,
      principal.staffPermissions.includes(
        STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
      ),
    );
  }

  @Get(':id/results')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  results(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.adminProducts.productResults(
      id,
      principal.staffPermissions.includes(
        STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
      ),
    );
  }

  @Get(':id/history/:kind')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  history(
    @Param('id') id: string,
    @Param('kind') kind: string,
    @Query() query: ProductHistoryQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.adminProducts.productHistory(
      id,
      kind,
      query,
      principal.staffPermissions.includes(
        STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
      ),
    );
  }

  @Get(':id/registration-print-data')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  registrationPrintData(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.printData.productRegistrationPrintData(id, principal);
  }

  @Get(':id/results/print-data')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  resultsPrintData(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.printData.productResultsPrintData(id, principal);
  }

  @Get(':id/criteria/print-data')
  @Permissions()
  @PermissionsAny(
    STAFF_PERMISSION.ADMIN_VIEW,
    STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
  )
  criteriaPrintData(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.printData.productCriteriaPrintData(id, principal);
  }

  @Get(':id/attachments')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  attachments(
    @Param('id') id: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ) {
    return this.adminProducts.productAttachments(
      id,
      principal.staffPermissions.includes(
        STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
      ),
    );
  }

  @Get(':id/attachments/:attachmentId')
  @Permissions(STAFF_PERMISSION.ADMIN_VIEW)
  async attachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<StreamableFile> {
    return asDownload(
      await this.products.getAdminAttachment(id, attachmentId, principal),
    );
  }

  @Post(':id/approve')
  @Permissions(STAFF_PERMISSION.PRODUCT_REVIEW)
  @ResponseMessage('Duyệt hồ sơ sản phẩm thành công')
  approve(
    @Param('id') id: string,
    @Body() body: ApproveProductDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.adminProducts.approveProduct(
      id,
      body,
      principal,
      requestMeta(request),
    );
  }

  @Post(':id/return')
  @Permissions(STAFF_PERMISSION.PRODUCT_REVIEW)
  @ResponseMessage('Trả lại hồ sơ sản phẩm thành công')
  returnProduct(
    @Param('id') id: string,
    @Body() body: ReturnProductDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.adminProducts.returnProduct(
      id,
      body,
      principal,
      requestMeta(request),
    );
  }

  @Post(':id/publish-results')
  @Permissions(STAFF_PERMISSION.RESULT_PUBLISH)
  @ResponseMessage('Công bố kết quả chấm điểm thành công')
  publishResults(
    @Param('id') id: string,
    @Body() body: PublishProductResultsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.adminProducts.publishProductResults(
      id,
      body,
      principal,
      requestMeta(request),
    );
  }

  @Post(':id/reopen')
  @Permissions(STAFF_PERMISSION.RESULT_PUBLISH)
  @ResponseMessage('Mở lại hồ sơ sản phẩm thành công')
  reopen(
    @Param('id') id: string,
    @Body() body: ReopenProductDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.adminProducts.reopenProduct(
      id,
      body,
      principal,
      requestMeta(request),
    );
  }

  @Get(':id/approval-judges')
  @Permissions(STAFF_PERMISSION.PRODUCT_REVIEW)
  approvalJudges(@Param('id') id: string) {
    return this.adminProducts.listApprovalJudgesForProduct(id);
  }

  @Get(':id/eligible-judges')
  @Permissions(STAFF_PERMISSION.JUDGE_ASSIGN)
  eligibleJudges(@Param('id') id: string) {
    return this.adminProducts.listEligibleJudgesForProduct(id);
  }

  @Post(':id/assignments')
  @Permissions(STAFF_PERMISSION.JUDGE_ASSIGN)
  @ResponseMessage('Cập nhật phân công giám khảo thành công')
  addAssignment(
    @Param('id') id: string,
    @Body() body: AddProductJudgeAssignmentDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.adminProducts.addProductJudgeAssignment(
      id,
      body,
      principal,
      requestMeta(request),
    );
  }

  @Delete(':id/assignments/:judgeId')
  @Permissions(STAFF_PERMISSION.JUDGE_ASSIGN)
  @ResponseMessage('Gỡ giám khảo khỏi hồ sơ thành công')
  removeAssignment(
    @Param('id') id: string,
    @Param('judgeId') judgeId: string,
    @Body() body: RemoveProductJudgeAssignmentDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.adminProducts.removeProductJudgeAssignment(
      id,
      judgeId,
      body,
      principal,
      requestMeta(request),
    );
  }

  @Post(':id/evaluations/:evaluationId/reopen')
  @Permissions(STAFF_PERMISSION.JUDGE_ASSIGN)
  @ResponseMessage('Mở lại phiếu chấm điểm thành công')
  reopenEvaluation(
    @Param('id') id: string,
    @Param('evaluationId') evaluationId: string,
    @Body() body: ReopenEvaluationDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.adminProducts.reopenEvaluation(
      id,
      evaluationId,
      body,
      principal,
      requestMeta(request),
    );
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(':id/attachments')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'reason'],
      properties: {
        file: { type: 'string', format: 'binary' },
        reason: { type: 'string', maxLength: 255 },
      },
    },
  })
  @UseInterceptors(
    CleanupRejectedUploadInterceptor,
    FileInterceptor('file', productUploadOptions()),
  )
  upload(
    @Param('id') id: string,
    @Body() body: ProductMutationReasonDto,
    @UploadedFile() file: UploadedPrivateFile | undefined,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.products.addAdminAttachment(
      id,
      file,
      body.reason,
      principal,
      requestMeta(request),
    );
  }

  @Delete(':id/attachments/:attachmentId')
  removeAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Body() body: ProductMutationReasonDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.products.removeAdminAttachment(
      id,
      attachmentId,
      body.reason,
      principal,
      requestMeta(request),
    );
  }

  @Post()
  create(
    @Body() body: AdminProductCreateDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.products.createForAdmin(body, principal, requestMeta(request));
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() body: AdminProductUpdateDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.products.updateForAdmin(
      id,
      body,
      principal,
      requestMeta(request),
    );
  }

  @Delete(':id')
  remove(
    @Param('id') id: string,
    @Body() body: ProductMutationReasonDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.products.removeForAdmin(
      id,
      body.reason,
      principal,
      requestMeta(request),
    );
  }

  @Post(':id/submit')
  submit(
    @Param('id') id: string,
    @Body() body: ProductMutationReasonDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.products.submitForAdmin(
      id,
      body.reason,
      principal,
      requestMeta(request),
    );
  }
}
