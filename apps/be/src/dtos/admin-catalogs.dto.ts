import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  Validate,
  ValidateIf,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';
import {
  ADMIN_CATEGORY_SORT_BY,
  enumValues,
  LOCALITY_SORT_BY,
  SORT_DIRECTION,
  type AdminCategoryQuery,
  type AdminCategorySortBy,
  type CreateAdminCategoryInput,
  type CreateLocalityInput,
  type LocalityQuery,
  type LocalitySortBy,
  type PublicLocalityQuery,
  type SortDirection,
  type UpdateLocalityInput,
  type UpdateAdminCategoryInput,
} from '@ocop/shared';

import {
  parseQueryBoolean as strictBoolean,
  trimRequired as trimString,
} from './common.dto';

const ISO_TIMESTAMP_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;

@ValidatorConstraint({ name: 'effectiveToAfterFrom', async: false })
class EffectiveToAfterFrom implements ValidatorConstraintInterface {
  validate(effectiveTo: string | null | undefined, args: ValidationArguments) {
    const effectiveFrom = (args.object as { effectiveFrom?: string | null })
      .effectiveFrom;
    return (
      !effectiveTo ||
      !effectiveFrom ||
      new Date(effectiveTo).getTime() > new Date(effectiveFrom).getTime()
    );
  }

  defaultMessage() {
    return 'effectiveTo must be later than effectiveFrom';
  }
}

@ValidatorConstraint({ name: 'registrationToAfterFrom', async: false })
class RegistrationToAfterFrom implements ValidatorConstraintInterface {
  validate(
    registrationTo: string | null | undefined,
    args: ValidationArguments,
  ) {
    const registrationFrom = (
      args.object as { registrationFrom?: string | null }
    ).registrationFrom;
    return (
      !registrationTo ||
      !registrationFrom ||
      new Date(registrationTo).getTime() > new Date(registrationFrom).getTime()
    );
  }

  defaultMessage() {
    return 'registrationTo must be later than registrationFrom';
  }
}

abstract class CatalogQueryDto {
  @ApiPropertyOptional({
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(strictBoolean)
  @IsBoolean()
  isActive?: boolean;
}

export class AdminCategoriesQueryDto
  extends CatalogQueryDto
  implements AdminCategoryQuery
{
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  override limit = 100;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  managingAgencyId?: string;

  @ApiPropertyOptional({ enum: [...enumValues(ADMIN_CATEGORY_SORT_BY)] })
  @IsOptional()
  @IsIn(enumValues(ADMIN_CATEGORY_SORT_BY))
  sortBy?: AdminCategorySortBy;

  @ApiPropertyOptional({ enum: [...enumValues(SORT_DIRECTION)] })
  @IsOptional()
  @IsIn(enumValues(SORT_DIRECTION))
  sortDirection?: SortDirection;
}

export class CreateAdminCategoryDto implements CreateAdminCategoryInput {
  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 255 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(255)
  groupName?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 255 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(255)
  subGroupName?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 10000 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(10000)
  description?: string | null;

  @ApiPropertyOptional({ minimum: 0 })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  order?: number;

  @ApiPropertyOptional({ type: [String], maxItems: 20, uniqueItems: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(100, { each: true })
  managingAgencyIds?: string[];

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class UpdateAdminCategoryDto implements UpdateAdminCategoryInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 255 })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 255 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(255)
  groupName?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 255 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(255)
  subGroupName?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 10000 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(10000)
  description?: string | null;

  @ApiPropertyOptional({ minimum: 0 })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  order?: number;

  @ApiPropertyOptional()
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: [String], maxItems: 20, uniqueItems: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(100, { each: true })
  managingAgencyIds?: string[];

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

abstract class LocalitiesQueryDto {
  @ApiPropertyOptional({
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(255)
  provinceName?: string;

  @ApiPropertyOptional({ enum: [...enumValues(LOCALITY_SORT_BY)] })
  @IsOptional()
  @IsIn(enumValues(LOCALITY_SORT_BY))
  sortBy?: LocalitySortBy;

  @ApiPropertyOptional({ enum: [...enumValues(SORT_DIRECTION)] })
  @IsOptional()
  @IsIn(enumValues(SORT_DIRECTION))
  sortDirection?: SortDirection;
}

export class AdminLocalitiesQueryDto
  extends LocalitiesQueryDto
  implements LocalityQuery
{
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(strictBoolean)
  @IsBoolean()
  isActive?: boolean;
}

export class PublicLocalitiesQueryDto
  extends LocalitiesQueryDto
  implements PublicLocalityQuery {}

export class CreateLocalityDto implements CreateLocalityInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 50 })
  @ValidateIf((_object, value) => value !== undefined && value !== '')
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 255 })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  eventName?: string;

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  provinceName!: string;

  @ApiProperty({ format: 'date-time' })
  @Transform(trimString)
  @IsString()
  @IsDateString({ strict: true })
  @Matches(ISO_TIMESTAMP_WITH_OFFSET)
  effectiveFrom!: string;

  @ApiProperty({ format: 'date-time' })
  @Transform(trimString)
  @IsString()
  @IsDateString({ strict: true })
  @Matches(ISO_TIMESTAMP_WITH_OFFSET)
  @Validate(EffectiveToAfterFrom)
  effectiveTo!: string;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsDateString({ strict: true })
  @Matches(ISO_TIMESTAMP_WITH_OFFSET)
  registrationFrom?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsDateString({ strict: true })
  @Matches(ISO_TIMESTAMP_WITH_OFFSET)
  @Validate(RegistrationToAfterFrom)
  registrationTo?: string | null;

  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class UpdateLocalityDto implements UpdateLocalityInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 255 })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  eventName?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 255 })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 255 })
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  provinceName?: string;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsDateString({ strict: true })
  @Matches(ISO_TIMESTAMP_WITH_OFFSET)
  effectiveFrom?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsDateString({ strict: true })
  @Matches(ISO_TIMESTAMP_WITH_OFFSET)
  @Validate(EffectiveToAfterFrom)
  effectiveTo?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsDateString({ strict: true })
  @Matches(ISO_TIMESTAMP_WITH_OFFSET)
  registrationFrom?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsDateString({ strict: true })
  @Matches(ISO_TIMESTAMP_WITH_OFFSET)
  @Validate(RegistrationToAfterFrom)
  registrationTo?: string | null;

  @ApiPropertyOptional()
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}
