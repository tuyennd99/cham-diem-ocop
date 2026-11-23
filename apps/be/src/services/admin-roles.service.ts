import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { computePaginationSkip } from '../dtos/common.dto';
import type {
  AdminRolesQueryDto,
  CreateStaffRoleDto,
  UpdateStaffRoleDto,
} from '../dtos/admin-roles.dto';
import { AdminRolesRepository } from '../repositories/admin-roles.repository';
import type { RequestMeta } from '../types/auth';

@Injectable()
export class AdminRolesService {
  constructor(private readonly repository: AdminRolesRepository) {}

  async listRoles(query: AdminRolesQueryDto) {
    computePaginationSkip(query.page, query.limit);
    const { data, total } = await this.repository.listRoles(query);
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

  async getRole(id: string) {
    const role = await this.repository.getRole(id);
    if (!role) throw new NotFoundException('Không tìm thấy vai trò');
    return role;
  }

  createRole(input: CreateStaffRoleDto, actorId: string, meta: RequestMeta) {
    if (!input.reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do thao tác');
    }
    return this.repository.createRole(input, actorId, meta);
  }

  updateRole(
    id: string,
    input: UpdateStaffRoleDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    if (!input.reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do thao tác');
    }
    return this.repository.updateRole(id, input, actorId, meta);
  }

  deleteRole(
    id: string,
    reason: string | undefined,
    actorId: string,
    meta: RequestMeta,
  ) {
    if (reason !== undefined && !reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do thao tác');
    }
    return this.repository.deleteRole(id, reason, actorId, meta);
  }
}
