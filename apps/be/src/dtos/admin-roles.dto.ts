import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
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
  SORT_DIRECTION,
  STAFF_PERMISSION,
  STAFF_ROLE_SORT_BY,
  type CreateStaffRoleInput,
  type SortDirection,
  type StaffPermission,
  type StaffRoleQuery,
  type StaffRoleSortBy,
  type UpdateStaffRoleInput,
} from '@ocop/shared';
import {
  parseQueryBoolean as strictBoolean,
  trimNullableOptional,
  trimRequired as trimString,
} from './common.dto';

export class AdminRolesQueryDto implements StaffRoleQuery {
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

  @ApiPropertyOptional({ enum: [...enumValues(STAFF_ROLE_SORT_BY)] })
  @IsOptional()
  @IsIn(enumValues(STAFF_ROLE_SORT_BY))
  sortBy?: StaffRoleSortBy;

  @ApiPropertyOptional({ enum: [...enumValues(SORT_DIRECTION)] })
  @IsOptional()
  @IsIn(enumValues(SORT_DIRECTION))
  sortDirection?: SortDirection;
}

export class CreateStaffRoleDto implements CreateStaffRoleInput {
  @ApiProperty({ minLength: 2, maxLength: 50 })
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9_-]+$/)
  code!: string;

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @Transform(trimNullableOptional)
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiProperty({
    enum: [...enumValues(STAFF_PERMISSION)],
    isArray: true,
    uniqueItems: true,
    minItems: 1,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(enumValues(STAFF_PERMISSION), { each: true })
  permissions!: StaffPermission[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  order?: number;

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class UpdateStaffRoleDto implements UpdateStaffRoleInput {
  @ApiPropertyOptional({ minLength: 2, maxLength: 50 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9_-]+$/)
  code?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 255 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @Transform(trimNullableOptional)
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({
    enum: [...enumValues(STAFF_PERMISSION)],
    isArray: true,
    uniqueItems: true,
    minItems: 1,
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(enumValues(STAFF_PERMISSION), { each: true })
  permissions?: StaffPermission[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  order?: number;

  @ApiProperty({ minLength: 1, maxLength: 255 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;
}

export class DeleteStaffRoleDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 255 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason?: string;
}
