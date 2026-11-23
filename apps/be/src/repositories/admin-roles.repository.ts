import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ProductStatus,
  StaffPermission as PrismaStaffPermission,
  UserKind,
} from '@prisma/client';
import {
  accessOf,
  planStaffRolePermissions,
  SORT_DIRECTION,
  STAFF_PERMISSION,
  STAFF_ROLE_SORT_BY,
  toWireContract,
  USER_KIND,
  type StaffPermission,
  type StaffRoleRecord,
  type StaffRoleSortBy,
  type StaffRoleSummary,
} from '@ocop/shared';
import type {
  AdminRolesQueryDto,
  CreateStaffRoleDto,
  UpdateStaffRoleDto,
} from '../dtos/admin-roles.dto';
import { computeSafePaginationSkip } from '../dtos/common.dto';
import { type OrderByBuilder, resolveOrderBy } from '../prisma/order-by';
import { PrismaService } from '../prisma/prisma.service';
import { databaseObject } from '../prisma/sql';
import type { RequestMeta } from '../types/auth';
import { writeAudit } from '../utils/audit-log';
import { assertStaffManager, lockStaffMutation } from '../utils/staff-access';

const STAFF_ROLE_ORDER_BY: Record<
  StaffRoleSortBy,
  OrderByBuilder<Prisma.StaffRoleOrderByWithRelationInput>
> = {
  [STAFF_ROLE_SORT_BY.ORDER]: (dir = SORT_DIRECTION.ASC) => [
    { order: dir },
    { code: SORT_DIRECTION.ASC },
    { id: SORT_DIRECTION.ASC },
  ],
  [STAFF_ROLE_SORT_BY.CODE]: (dir = SORT_DIRECTION.ASC) => [
    { code: dir },
    { id: SORT_DIRECTION.ASC },
  ],
  [STAFF_ROLE_SORT_BY.NAME]: (dir = SORT_DIRECTION.ASC) => [
    { name: dir },
    { id: SORT_DIRECTION.ASC },
  ],
  [STAFF_ROLE_SORT_BY.IS_ACTIVE]: (dir = SORT_DIRECTION.ASC) => [
    { isActive: dir },
    { order: SORT_DIRECTION.ASC },
    { id: SORT_DIRECTION.ASC },
  ],
  [STAFF_ROLE_SORT_BY.USER_COUNT]: (dir = SORT_DIRECTION.ASC) => [
    { userRoles: { _count: dir } },
    { order: SORT_DIRECTION.ASC },
    { id: SORT_DIRECTION.ASC },
  ],
  [STAFF_ROLE_SORT_BY.CREATED_AT]: (dir = SORT_DIRECTION.DESC) => [
    { createdAt: dir },
    { id: SORT_DIRECTION.DESC },
  ],
};

const roleRecordSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  permissions: true,
  isSystem: true,
  isActive: true,
  order: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { userRoles: true } },
} as const satisfies Prisma.StaffRoleSelect;

type RoleRow = Prisma.StaffRoleGetPayload<{ select: typeof roleRecordSelect }>;

function toStaffRoleRecord(row: RoleRow): StaffRoleRecord {
  return toWireContract<StaffRoleRecord>({
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    permissions: row.permissions as StaffPermission[],
    isSystem: row.isSystem,
    isActive: row.isActive,
    order: row.order,
    userCount: row._count.userRoles,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

function toRoleSummary(role: {
  id: string;
  code: string;
  name: string;
  isSystem: boolean;
  isActive: boolean;
  permissions: PrismaStaffPermission[];
}): StaffRoleSummary {
  return {
    id: role.id,
    code: role.code,
    name: role.name,
    isSystem: role.isSystem,
    isActive: role.isActive,
    permissions: role.permissions as StaffPermission[],
  };
}

@Injectable()
export class AdminRolesRepository {
  constructor(private readonly prisma: PrismaService) {}

  listRoles(query: AdminRolesQueryDto) {
    const orderBy = resolveOrderBy(
      query.sortBy,
      query.sortDirection ?? SORT_DIRECTION.ASC,
      STAFF_ROLE_ORDER_BY,
      STAFF_ROLE_ORDER_BY[STAFF_ROLE_SORT_BY.ORDER],
    );
    const where: Prisma.StaffRoleWhereInput = {
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
      ...(query.q
        ? {
            OR: [
              { code: { contains: query.q, mode: 'insensitive' } },
              { name: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const skip = computeSafePaginationSkip(query.page, query.limit);

    return this.prisma.$transaction(
      async (tx) => {
        const total = await tx.staffRole.count({ where });
        if (skip === null) {
          return { data: [] as StaffRoleRecord[], total };
        }
        const rows = await tx.staffRole.findMany({
          where,
          select: roleRecordSelect,
          orderBy,
          skip,
          take: query.limit,
        });
        return { data: rows.map(toStaffRoleRecord), total };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async getRole(id: string): Promise<StaffRoleRecord | null> {
    const row = await this.prisma.staffRole.findUnique({
      where: { id },
      select: roleRecordSelect,
    });
    return row ? toStaffRoleRecord(row) : null;
  }

  createRole(
    input: CreateStaffRoleDto,
    actorId: string,
    meta: RequestMeta,
  ): Promise<StaffRoleRecord> {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    const reason = input.reason.trim();
    if (!code) throw new BadRequestException('Mã vai trò không được để trống');
    if (!name) throw new BadRequestException('Tên vai trò không được để trống');
    if (!reason) throw new BadRequestException('Vui lòng nhập lý do thao tác');

    const plan = planStaffRolePermissions({
      roleCode: code,
      isSystem: false,
      permissions: input.permissions,
    });
    if (!plan.ok) {
      throw new BadRequestException(plan.message);
    }

    return this.prisma.$transaction(async (tx) => {
      await lockStaffMutation(tx);
      await assertStaffManager(tx, actorId);

      const duplicate = await tx.staffRole.findUnique({
        where: { code },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(`Mã vai trò "${code}" đã tồn tại`);
      }

      const created = await tx.staffRole.create({
        data: {
          code,
          name,
          description: input.description ?? null,
          permissions: plan.permissions,
          isSystem: false,
          isActive: input.isActive ?? true,
          order: input.order ?? 0,
        },
        select: roleRecordSelect,
      });

      const record = toStaffRoleRecord(created);
      await writeAudit(tx, {
        actorId,
        action: 'role.create',
        entityType: 'StaffRole',
        entityId: created.id,
        afterData: record,
        reason,
        ...meta,
      });
      return record;
    });
  }

  updateRole(
    id: string,
    input: UpdateStaffRoleDto,
    actorId: string,
    meta: RequestMeta,
  ): Promise<StaffRoleRecord> {
    const reason = input.reason.trim();
    if (!reason) throw new BadRequestException('Vui lòng nhập lý do thao tác');

    return this.prisma.$transaction(async (tx) => {
      await lockStaffMutation(tx);
      await assertStaffManager(tx, actorId);

      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM ${databaseObject('roles')} WHERE "id" = ${id} FOR UPDATE`,
      );

      const before = await tx.staffRole.findUnique({
        where: { id },
        select: {
          ...roleRecordSelect,
          userRoles: {
            select: {
              userId: true,
              user: {
                select: {
                  id: true,
                  kind: true,
                  isActive: true,
                  verified: true,
                  userRoles: {
                    select: {
                      roleId: true,
                      role: {
                        select: {
                          id: true,
                          code: true,
                          name: true,
                          isSystem: true,
                          isActive: true,
                          permissions: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (!before) {
        throw new NotFoundException('Không tìm thấy vai trò');
      }

      const nextCode =
        input.code === undefined
          ? before.code
          : input.code.trim().toUpperCase();
      if (!nextCode) {
        throw new BadRequestException('Mã vai trò không được để trống');
      }
      if (before.isSystem && nextCode !== before.code) {
        throw new BadRequestException(
          `Không thể đổi mã vai trò hệ thống (${before.code})`,
        );
      }
      if (!before.isSystem && nextCode !== before.code) {
        const duplicate = await tx.staffRole.findUnique({
          where: { code: nextCode },
          select: { id: true },
        });
        if (duplicate) {
          throw new ConflictException(`Mã vai trò "${nextCode}" đã tồn tại`);
        }
      }

      const nextName =
        input.name === undefined ? before.name : input.name.trim();
      if (!nextName) {
        throw new BadRequestException('Tên vai trò không được để trống');
      }
      const nextDescription =
        input.description === undefined
          ? before.description
          : input.description;
      const nextIsActive = input.isActive ?? before.isActive;
      const nextOrder = input.order ?? before.order;

      if (before.code === 'ADMIN' && !nextIsActive) {
        throw new ConflictException(
          'Không thể tắt vai trò Quản trị hệ thống (ADMIN)',
        );
      }

      const nextPermissionsInput =
        input.permissions ?? (before.permissions as StaffPermission[]);
      const plan = planStaffRolePermissions({
        roleCode: nextCode,
        isSystem: before.isSystem,
        permissions: nextPermissionsInput,
      });
      if (!plan.ok) {
        throw new BadRequestException(plan.message);
      }
      const nextPermissions = plan.permissions;

      const assignedStaff = before.userRoles.map((ur) => ur.user);
      const affectedUserIds: string[] = [];
      const usersLosingScore: string[] = [];
      let anyActiveVerifiedLostUserManage = false;

      for (const staff of assignedStaff) {
        const beforeRoles = staff.userRoles.map((ur) => toRoleSummary(ur.role));
        const afterRoles = staff.userRoles.map((ur) =>
          ur.roleId === before.id
            ? {
                id: before.id,
                code: nextCode,
                name: nextName,
                isSystem: before.isSystem,
                isActive: nextIsActive,
                permissions: nextPermissions,
              }
            : toRoleSummary(ur.role),
        );

        const beforeAccess = accessOf({
          kind:
            staff.kind === UserKind.REGISTRANT
              ? USER_KIND.REGISTRANT
              : USER_KIND.STAFF,
          roles: beforeRoles,
        });
        const afterAccess = accessOf({
          kind:
            staff.kind === UserKind.REGISTRANT
              ? USER_KIND.REGISTRANT
              : USER_KIND.STAFF,
          roles: afterRoles,
        });

        if (
          beforeAccess.permissions.join(',') !==
          afterAccess.permissions.join(',')
        ) {
          affectedUserIds.push(staff.id);
        }
        if (
          beforeAccess.can(STAFF_PERMISSION.PRODUCT_SCORE) &&
          !afterAccess.can(STAFF_PERMISSION.PRODUCT_SCORE)
        ) {
          usersLosingScore.push(staff.id);
        }
        if (
          staff.isActive &&
          staff.verified &&
          beforeAccess.can(STAFF_PERMISSION.USER_MANAGE) &&
          !afterAccess.can(STAFF_PERMISSION.USER_MANAGE)
        ) {
          anyActiveVerifiedLostUserManage = true;
        }
      }

      if (anyActiveVerifiedLostUserManage) {
        const remainingManagers = await tx.user.count({
          where: {
            kind: UserKind.STAFF,
            isActive: true,
            verified: true,
            userRoles: {
              some: {
                role: {
                  is: {
                    id: { not: before.id },
                    isActive: true,
                    permissions: { has: PrismaStaffPermission.USER_MANAGE },
                  },
                },
              },
            },
          },
        });
        if (remainingManagers === 0) {
          throw new ConflictException(
            'Không thể gỡ quyền USER_MANAGE khiến hệ thống không còn nhân sự quản trị hoạt động nào',
          );
        }
      }

      if (usersLosingScore.length > 0) {
        const sortedIds = [...usersLosingScore].sort();
        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM ${databaseObject('product_categories')}
            WHERE "id" IN (
              SELECT "categoryId" FROM ${databaseObject('judge_assignments')}
              WHERE "judgeId" IN (${Prisma.join(sortedIds)})
            )
            ORDER BY "id" FOR UPDATE`,
        );
        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM ${databaseObject('users')}
            WHERE "id" IN (${Prisma.join(sortedIds)})
            ORDER BY "id" FOR UPDATE`,
        );

        const openStatuses = [
          ProductStatus.SUBMITTED,
          ProductStatus.APPROVED,
          ProductStatus.SCORING,
        ];
        const openProductAssignments = await tx.productJudgeAssignment.count({
          where: {
            judgeId: { in: sortedIds },
            isActive: true,
            product: { status: { in: openStatuses } },
          },
        });
        const openCategoryProducts = await tx.product.count({
          where: {
            status: { in: openStatuses },
            category: { assignments: { some: { judgeId: { in: sortedIds } } } },
          },
        });
        if (openProductAssignments > 0 || openCategoryProducts > 0) {
          throw new ConflictException(
            'Không thể bỏ quyền chấm điểm hoặc tắt vai trò khi còn giám khảo đang có hồ sơ mở',
          );
        }
      }

      const updated = await tx.staffRole.update({
        where: { id },
        data: {
          code: nextCode,
          name: nextName,
          description: nextDescription,
          permissions: nextPermissions,
          isActive: nextIsActive,
          order: nextOrder,
        },
        select: roleRecordSelect,
      });

      if (affectedUserIds.length > 0) {
        await tx.user.updateMany({
          where: { id: { in: affectedUserIds } },
          data: { tokenVersion: { increment: 1 } },
        });
      }

      const beforeRecord = toStaffRoleRecord(before);
      const afterRecord = toStaffRoleRecord(updated);
      await writeAudit(tx, {
        actorId,
        action: 'role.update',
        entityType: 'StaffRole',
        entityId: id,
        beforeData: beforeRecord,
        afterData: { ...afterRecord, affectedUserIds },
        reason,
        ...meta,
      });
      return afterRecord;
    });
  }

  deleteRole(
    id: string,
    reason: string | undefined,
    actorId: string,
    meta: RequestMeta,
  ) {
    const cleanReason = reason?.trim() || 'Xóa vai trò nội bộ';

    return this.prisma.$transaction(async (tx) => {
      await lockStaffMutation(tx);
      await assertStaffManager(tx, actorId);

      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM ${databaseObject('roles')} WHERE "id" = ${id} FOR UPDATE`,
      );

      const before = await tx.staffRole.findUnique({
        where: { id },
        select: roleRecordSelect,
      });
      if (!before) {
        throw new NotFoundException('Không tìm thấy vai trò');
      }
      if (before.isSystem) {
        throw new ConflictException(
          `Không thể xóa vai trò hệ thống (${before.code})`,
        );
      }
      if (before._count.userRoles > 0) {
        throw new ConflictException(
          'Không thể xóa vai trò đang được gắn cho nhân sự',
        );
      }

      await tx.staffRole.delete({ where: { id } });

      const beforeRecord = toStaffRoleRecord(before);
      await writeAudit(tx, {
        actorId,
        action: 'role.delete',
        entityType: 'StaffRole',
        entityId: id,
        beforeData: beforeRecord,
        reason: cleanReason,
        ...meta,
      });
      return { id: before.id, deleted: true };
    });
  }
}
