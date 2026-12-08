import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductStatus } from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  enumValues,
  PRODUCT_DATE_BASIS,
  PRODUCT_REGISTRATION_TYPE,
  PRODUCT_SORT_BY,
  SORT_DIRECTION,
  type ProductDateBasis,
  type ProductRegistrationType,
  type ProductSortBy,
  type SortDirection,
} from '@ocop/shared';
import { ProductUpdateDto, ProductWriteDto } from './products.dto';

const trimText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const trimSearch = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;
const parseQueryBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class AdminProductQueryDto {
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
  @Transform(trimSearch)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  categoryId?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  registrantId?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimSearch)
  @IsString()
  @MaxLength(100)
  registrantQ?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  localityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(parseQueryBoolean)
  @IsBoolean()
  unmappedLocality?: boolean;

  @ApiPropertyOptional({ enum: ProductStatus })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @ApiPropertyOptional({ enum: [...enumValues(PRODUCT_REGISTRATION_TYPE)] })
  @IsOptional()
  @IsIn(enumValues(PRODUCT_REGISTRATION_TYPE))
  registrationType?: ProductRegistrationType;

  @ApiPropertyOptional({ minimum: 2020, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2020)
  @Max(2100)
  assessmentYear?: number;

  @ApiPropertyOptional({
    enum: [...enumValues(PRODUCT_DATE_BASIS)],
    default: PRODUCT_DATE_BASIS.SUBMITTED_AT,
  })
  @IsOptional()
  @IsIn(enumValues(PRODUCT_DATE_BASIS))
  dateBasis: ProductDateBasis = PRODUCT_DATE_BASIS.SUBMITTED_AT;

  @ApiPropertyOptional({ format: 'date-time' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/i)
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/i)
  toExclusive?: string;

  @ApiPropertyOptional({ enum: [1, 2, 3, 4, 5] })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  starRating?: 1 | 2 | 3 | 4 | 5;

  @ApiPropertyOptional({ enum: [...enumValues(PRODUCT_SORT_BY)] })
  @IsOptional()
  @IsIn(enumValues(PRODUCT_SORT_BY))
  sortBy?: ProductSortBy;

  @ApiPropertyOptional({
    enum: [...enumValues(SORT_DIRECTION)],
    default: SORT_DIRECTION.DESC,
  })
  @IsOptional()
  @IsIn(enumValues(SORT_DIRECTION))
  sortDirection?: SortDirection;
}

export class ProductHistoryQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 20, default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit = 5;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  cursor?: string;
}

export class AdminProductCreateDto extends ProductWriteDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  registrantId!: string;

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class AdminProductUpdateDto extends ProductUpdateDto {
  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class ProductMutationReasonDto {
  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class ApproveProductDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(trimSearch)
  @IsString()
  @MaxLength(255)
  reason?: string;

  @ApiPropertyOptional({ type: [String], maxItems: 200, uniqueItems: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(100, { each: true })
  judgeIds?: string[];
}

export class ReturnProductDto {
  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class PublishProductResultsDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(trimSearch)
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class ReopenProductDto {
  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class AddProductJudgeAssignmentDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  judgeId!: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(trimSearch)
  @IsString()
  @MaxLength(255)
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  confirmRestore?: boolean;
}

export class RemoveProductJudgeAssignmentDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(trimSearch)
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class ReopenEvaluationDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(trimSearch)
  @IsString()
  @MaxLength(255)
  reason?: string;
}
