import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserKind } from '@prisma/client';
import {
  CreateJudgeDto,
  ResetJudgePasswordDto,
  UpdateJudgeDto,
  UpdateStaffAccessDto,
} from '../dtos/admin.dto';
import {
  AdminUsersQueryDto,
  CreateAdminUserDto,
  CreateOrganizationUnitDto,
  OrganizationUnitsQueryDto,
  ResetAdminUserPasswordDto,
  UpdateAdminUserProfileDto,
  UpdateOrganizationUnitDto,
  UpdateAdminUserStatusDto,
} from '../dtos/admin-users.dto';
import { AdminUsersRepository } from '../repositories/admin-users.repository';
import type { RequestMeta } from '../types/auth';
import { isUniqueConstraint } from '../prisma/errors';
import { assertPasswordLength, hashPassword } from '../utils/password';

@Injectable()
export class AdminUsersService {
  constructor(private readonly repository: AdminUsersRepository) {}

  async listUsers(query: AdminUsersQueryDto) {
    const { data, total } = await this.repository.listUsers(query);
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

  async getUser(id: string) {
    const user = await this.repository.findUser(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async createUser(
    input: CreateAdminUserDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    const email = input.email.trim().toLowerCase();
    const fullName = input.fullName.trim();
    const reason = input.reason.trim();
    if (!fullName) throw new BadRequestException('Full name is required');
    if (!reason) throw new BadRequestException('Reason is required');
    const password = await this.hashPassword(input.password);
    try {
      return await this.repository.createUser(
        {
          ...input,
          email,
          fullName,
          phone: input.phone?.trim() || null,
          password,
          reason,
        },
        actorId,
        meta,
      );
    } catch (error) {
      if (this.isUniqueConstraint(error)) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async updateUserProfile(
    id: string,
    input: UpdateAdminUserProfileDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    const { reason, ...changes } = input;
    if (!reason.trim()) throw new BadRequestException('Reason is required');
    const user = await this.repository.updateUserProfile(
      id,
      {
        ...changes,
        ...(changes.fullName === undefined
          ? {}
          : { fullName: changes.fullName.trim() }),
        ...(changes.phone === undefined
          ? {}
          : { phone: changes.phone?.trim() || null }),
        reason: reason.trim(),
      },
      actorId,
      meta,
    );
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateUserStatus(
    id: string,
    input: UpdateAdminUserStatusDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    const user = await this.repository.updateUserStatus(
      id,
      { ...input, reason: input.reason.trim() },
      actorId,
      meta,
    );
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async resetUserPassword(
    id: string,
    input: ResetAdminUserPasswordDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    const current = await this.repository.findUserRole(id);
    if (!current) throw new NotFoundException('User not found');
    const minimum = current.kind === UserKind.REGISTRANT ? 8 : 12;
    if (input.password.length < minimum) {
      throw new BadRequestException(
        `Password must be at least ${minimum} characters`,
      );
    }
    if (!input.reason.trim())
      throw new BadRequestException('Reason is required');
    const password = await this.hashPassword(input.password);
    const user = await this.repository.resetUserPassword(
      id,
      password,
      input.reason.trim(),
      actorId,
      meta,
    );
    if (!user) throw new NotFoundException('User not found');
    return { id: user.id };
  }

  async listOrganizationUnits(query: OrganizationUnitsQueryDto) {
    const { data, total } = await this.repository.listOrganizationUnits(query);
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

  createOrganizationUnit(
    input: CreateOrganizationUnitDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    return this.repository.createOrganizationUnit(input, actorId, meta);
  }

  updateOrganizationUnit(
    id: string,
    input: UpdateOrganizationUnitDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    return this.repository.updateOrganizationUnit(id, input, actorId, meta);
  }

  listJudges() {
    return this.repository.listJudges();
  }

  async updateStaffAccess(
    id: string,
    input: UpdateStaffAccessDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    if (!input.reason.trim())
      throw new BadRequestException('Reason is required');
    const user = await this.repository.updateStaffAccess(
      id,
      { ...input, reason: input.reason.trim() },
      actorId,
      meta,
    );
    if (!user) throw new NotFoundException('Staff user not found');
    return user;
  }

  async createJudge(input: CreateJudgeDto, actorId: string, meta: RequestMeta) {
    const email = input.email.trim().toLowerCase();
    const fullName = input.fullName.trim();
    if (!fullName) throw new BadRequestException('Full name is required');
    const password = await this.hashPassword(input.password);
    try {
      return await this.repository.createJudge(
        {
          email,
          fullName,
          phone: input.phone?.trim() || null,
          password,
          organizationUnitId: input.organizationUnitId,
          reason: input.reason.trim(),
        },
        actorId,
        meta,
      );
    } catch (error) {
      if (this.isUniqueConstraint(error))
        throw new ConflictException('Email is already registered');
      throw error;
    }
  }

  async updateJudge(
    id: string,
    input: UpdateJudgeDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    if (!input.reason.trim())
      throw new BadRequestException('Reason is required');
    if (input.fullName !== undefined && !input.fullName.trim()) {
      throw new BadRequestException('Full name is required');
    }
    const judge = await this.repository.updateJudge({
      id,
      input: {
        ...input,
        ...(input.fullName === undefined
          ? {}
          : { fullName: input.fullName.trim() }),
        ...(input.phone === undefined
          ? {}
          : { phone: input.phone?.trim() || null }),
        reason: input.reason.trim(),
      },
      actorId,
      meta,
    });
    if (!judge) throw new NotFoundException('Judge not found');
    return judge;
  }

  async deactivateJudge(
    id: string,
    reason: string,
    actorId: string,
    meta: RequestMeta,
  ) {
    if (!reason.trim()) throw new BadRequestException('Reason is required');
    const judge = await this.repository.deactivateJudge(
      id,
      reason.trim(),
      actorId,
      meta,
    );
    if (!judge) throw new NotFoundException('Judge not found');
    return judge;
  }

  async resetJudgePassword(
    id: string,
    input: ResetJudgePasswordDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    if (!input.reason.trim())
      throw new BadRequestException('Reason is required');
    const password = await this.hashPassword(input.password);
    const found = await this.repository.resetJudgePassword(
      id,
      password,
      input.reason.trim(),
      actorId,
      meta,
    );
    if (!found) throw new NotFoundException('Judge not found');
    return { id };
  }

  private async hashPassword(password: string) {
    assertPasswordLength(password);
    return hashPassword(password);
  }

  private isUniqueConstraint(error: unknown): boolean {
    return isUniqueConstraint(error);
  }
}
