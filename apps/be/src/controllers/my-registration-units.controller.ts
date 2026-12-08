import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiTags } from '@nestjs/swagger';
import { USER_KIND } from '@ocop/shared';
import { CurrentUser } from '../decorators/current-user.decorator';
import { ResponseMessage } from '../decorators/response-message.decorator';
import { UserKinds } from '../decorators/user-kind.decorator';
import {
  MyRegistrationUnitsQueryDto,
  RegistrationUnitWriteDto,
} from '../dtos/products.dto';
import { RegistrationUnitsService } from '../services/registration-units.service';
import type { AccessTokenPayload } from '../types/auth';

@ApiTags('My registration units')
@ApiBearerAuth()
@ApiExtraModels(MyRegistrationUnitsQueryDto)
@UserKinds(USER_KIND.REGISTRANT)
@Controller('my/registration-units')
export class MyRegistrationUnitsController {
  constructor(private readonly service: RegistrationUnitsService) {}

  @Get()
  list(
    @CurrentUser() user: AccessTokenPayload,
    @Query() query?: MyRegistrationUnitsQueryDto,
  ) {
    return this.service.list(user.sub, query);
  }

  @Post()
  @ResponseMessage('Thêm đơn vị đăng ký thành công')
  create(
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: RegistrationUnitWriteDto,
  ) {
    return this.service.create(user.sub, dto);
  }

  @Put(':id')
  @ResponseMessage('Cập nhật đơn vị đăng ký thành công')
  update(
    @Param('id') id: string,
    @CurrentUser() user: AccessTokenPayload,
    @Body() dto: RegistrationUnitWriteDto,
  ) {
    return this.service.update(id, user.sub, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Xóa đơn vị đăng ký thành công')
  remove(@Param('id') id: string, @CurrentUser() user: AccessTokenPayload) {
    return this.service.remove(id, user.sub);
  }
}
