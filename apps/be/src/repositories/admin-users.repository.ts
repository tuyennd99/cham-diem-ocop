import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ProductStatus,
  Role,
  StaffPermission as PrismaStaffPermission,
  UserKind,
} from '@prisma/client';
import {
  ADMIN_USER_SORT_BY,
  ORGANIZATION_UNIT_SORT_BY,
  SORT_DIRECTION,
  type AdminUserSortBy,
  type OrganizationUnitSortBy,
} from '@ocop/shared';
import type {
  AdminUsersQueryDto,
  CreateAdminUserDto,
  CreateOrganizationUnitDto,
  OrganizationUnitsQueryDto,
  UpdateAdminUserProfileDto,
  UpdateAdminUserStatusDto,
  UpdateOrganizationUnitDto,
} from '../dtos/admin-users.dto';
import {
  computePaginationSkip,
  computeSafePaginationSkip,
  MAX_DB_INT4,
} from '../dtos/common.dto';
import { type OrderByBuilder, resolveOrderBy } from '../prisma/order-by';
import { PrismaService } from '../prisma/prisma.service';
import {
  ACTIVE_JUDGE_WHERE,
  ORG_UNIT_SUMMARY_SELECT,
  USER_ROLE_LINK_SELECT,
} from '../prisma/selects';
import { databaseObject } from '../prisma/sql';
import type { RequestMeta } from '../types/auth';
import { writeAudit } from '../utils/audit-log';
import {
  applyStaffAccess,
  assertStaffManager,
  createStaff,
  extractRoleIds,
  lockStaffMutation,
  toStaffAccessRecord,
} from '../utils/staff-access';

const ADMIN_USER_ORDER_BY: Record<
  AdminUserSortBy,
  OrderByBuilder<Prisma.UserOrderByWithRelationInput>
> = {
  [ADMIN_USER_SORT_BY.FULL_NAME]: (dir = SORT_DIRECTION.ASC) => [
    { fullName: dir },
    { id: SORT_DIRECTION.ASC },
  ],
  [ADMIN_USER_SORT_BY.EMAIL]: (dir = SORT_DIRECTION.ASC) => [
    { email: dir },
    { id: SORT_DIRECTION.ASC },
  ],
  [ADMIN_USER_SORT_BY.UNIT]: (dir = SORT_DIRECTION.ASC) => [
    { organizationUnit: { name: dir } },
    { id: SORT_DIRECTION.ASC },
  ],
  [ADMIN_USER_SORT_BY.VERIFIED]: (dir = SORT_DIRECTION.ASC) => [
    { verified: dir },
    { id: SORT_DIRECTION.ASC },
  ],
  [ADMIN_USER_SORT_BY.IS_ACTIVE]: (dir = SORT_DIRECTION.ASC) => [
    { isActive: dir },
    { id: SORT_DIRECTION.ASC },
  ],
  [ADMIN_USER_SORT_BY.CREATED_AT]: (dir = SORT_DIRECTION.DESC) => [
    { createdAt: dir },
    { id: dir },
  ],
};

const DEFAULT_ADMIN_USER_ORDER_BY: Prisma.UserOrderByWithRelationInput[] = [
  { createdAt: SORT_DIRECTION.DESC },
  { id: SORT_DIRECTION.DESC },
];

const ORGANIZATION_UNIT_ORDER_BY: Record<
  OrganizationUnitSortBy,
  OrderByBuilder<Prisma.OrganizationUnitOrderByWithRelationInput>
> = {
  [ORGANIZATION_UNIT_SORT_BY.CODE]: (dir = SORT_DIRECTION.ASC) => [
    { code: dir },
    { id: SORT_DIRECTION.ASC },
  ],
  [ORGANIZATION_UNIT_SORT_BY.NAME]: (dir = SORT_DIRECTION.ASC) => [
    { name: dir },
    { id: SORT_DIRECTION.ASC },
  ],
  [ORGANIZATION_UNIT_SORT_BY.MANAGING_AGENCY]: (dir = SORT_DIRECTION.ASC) => [
    { managingAgency: { name: dir } },
    { order: SORT_DIRECTION.ASC },
    { id: SORT_DIRECTION.ASC },
  ],
  [ORGANIZATION_UNIT_SORT_BY.DESCRIPTION]: (dir = SORT_DIRECTION.ASC) => [
    { description: { sort: dir, nulls: 'last' } },
    { order: SORT_DIRECTION.ASC },
    { id: SORT_DIRECTION.ASC },
  ],
  [ORGANIZATION_UNIT_SORT_BY.IS_ACTIVE]: (dir = SORT_DIRECTION.ASC) => [
    { isActive: dir },
    { order: SORT_DIRECTION.ASC },
    { id: SORT_DIRECTION.ASC },
  ],
  [ORGANIZATION_UNIT_SORT_BY.ORDER]: (dir = SORT_DIRECTION.ASC) => [
    { order: dir },
    { id: SORT_DIRECTION.ASC },
  ],
};

const DEFAULT_ORGANIZATION_UNIT_ORDER_BY: Prisma.OrganizationUnitOrderByWithRelationInput[] =
  [{ order: SORT_DIRECTION.ASC }, { id: SORT_DIRECTION.ASC }];

const adminUserSelect = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  kind: true,
  role: true,
  organizationUnitId: true,
  organizationUnit: { select: ORG_UNIT_SUMMARY_SELECT },
  verified: true,
  isActive: true,
  createdAt: true,
  userRoles: USER_ROLE_LINK_SELECT,
} as const satisfies Prisma.UserSelect;

const organizationUnitSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  order: true,
  isActive: true,
  managingAgencyId: true,
  managingAgency: { select: { id: true, code: true, name: true } },
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class AdminUsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(query: AdminUsersQueryDto) {
    const {
      page,
      limit,
      q,
      permission,
      role,
      roleId,
      organizationUnitId,
      isActive,
      verified,
      kind,
      sortBy,
      sortDirection,
    } = query;
    const skip = computePaginationSkip(page, limit);
    const conditions: Prisma.UserWhereInput[] = [];
    if (q) {
      conditions.push({
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q, mode: 'insensitive' } },
        ],
      });
    }
    if (permission) {
      conditions.push({
        kind: UserKind.STAFF,
        userRoles: {
          some: {
            role: {
              is: {
                isActive: true,
                permissions: { has: permission as PrismaStaffPermission },
              },
            },
          },
        },
      });
    }
    if (roleId) {
      conditions.push({
        kind: UserKind.STAFF,
        userRoles: { some: { roleId } },
      });
    }
    if (role) {
      conditions.push(
        role === Role.REGISTRANT
          ? { kind: UserKind.REGISTRANT }
          : {
              kind: UserKind.STAFF,
              userRoles: { some: { role: { is: { code: role } } } },
            },
      );
    }
    const where: Prisma.UserWhereInput = {
      ...(kind ? { kind } : {}),
      ...(organizationUnitId ? { organizationUnitId } : {}),
      ...(isActive === undefined ? {} : { isActive }),
      ...(verified === undefined ? {} : { verified }),
      ...(conditions.length ? { AND: conditions } : {}),
    };
    const orderBy = resolveOrderBy(
      sortBy,
      sortDirection,
      ADMIN_USER_ORDER_BY,
      DEFAULT_ADMIN_USER_ORDER_BY,
    );
    const [rows, total] = await this.prisma.$transaction(
      [
        this.prisma.user.findMany({
          where,
          select: adminUserSelect,
          orderBy,
          skip,
          take: limit,
        }),
        this.prisma.user.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return { data: rows.map(toStaffAccessRecord), total };
  }

  async findUser(id: string) {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: adminUserSelect,
    });
    return row ? toStaffAccessRecord(row) : null;
  }

  createUser(input: CreateAdminUserDto, actorId: string, meta: RequestMeta) {
    return this.prisma.$transaction((tx) =>
      createStaff(tx, { ...input, phone: input.phone ?? null }, actorId, meta),
    );
  }

  updateUserProfile(
    id: string,
    input: UpdateAdminUserProfileDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    const { reason, ...inputChanges } = input;
    const changes = Object.fromEntries(
      Object.entries(inputChanges).filter(([, value]) => value !== undefined),
    ) as Omit<UpdateAdminUserProfileDto, 'reason'>;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM ${databaseObject('users')} WHERE "id" = ${id} FOR UPDATE`,
      );
      const before = await tx.user.findUnique({
        where: { id },
        select: adminUserSelect,
      });
      if (!before) return null;
      const beforeRecord = toStaffAccessRecord(before);
      if (!Object.keys(changes).length) return beforeRecord;
      const after = await tx.user.update({
        where: { id },
        data: changes,
        select: adminUserSelect,
      });
      const afterRecord = toStaffAccessRecord(after);
      await writeAudit(tx, {
        actorId,
        action: 'user.profile_update',
        entityType: 'User',
        entityId: id,
        beforeData: beforeRecord,
        afterData: afterRecord,
        reason,
        ...meta,
      });
      return afterRecord;
    });
  }

  updateUserStatus(
    id: string,
    input: UpdateAdminUserStatusDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        await assertStaffManager(tx, actorId);
        const current = await tx.user.findUnique({
          where: { id },
          select: {
            id: true,
            kind: true,
            role: true,
            organizationUnitId: true,
            isActive: true,
            verified: true,
          },
        });
        if (!current) return null;
        if (current.kind === UserKind.REGISTRANT) {
          await tx.$queryRaw(
            Prisma.sql`SELECT "id" FROM ${databaseObject('users')} WHERE "id" = ${id} FOR UPDATE`,
          );
          const before = await tx.user.findUnique({
            where: { id },
            select: {
              id: true,
              kind: true,
              role: true,
              isActive: true,
              verified: true,
            },
          });
          if (!before) return null;
          if (before.kind === UserKind.REGISTRANT) {
            if (before.isActive === input.isActive) {
              const unchanged = await tx.user.findUnique({
                where: { id },
                select: adminUserSelect,
              });
              return unchanged ? toStaffAccessRecord(unchanged) : null;
            }
            const after = await tx.user.update({
              where: { id },
              data: {
                isActive: input.isActive,
                tokenVersion: { increment: 1 },
              },
              select: adminUserSelect,
            });
            const afterRecord = toStaffAccessRecord(after);
            await writeAudit(tx, {
              actorId,
              action: 'user.status_update',
              entityType: 'User',
              entityId: id,
              beforeData: {
                kind: before.kind,
                isActive: before.isActive,
                verified: before.verified,
              },
              afterData: {
                kind: after.kind,
                isActive: after.isActive,
                verified: after.verified,
              },
              reason: input.reason,
              requestId: meta.requestId,
              ipAddress: meta.ipAddress,
              userAgent: meta.userAgent,
            });
            return afterRecord;
          }
        }
        await lockStaffMutation(tx);
        await assertStaffManager(tx, actorId);
        const lockedCurrent = await tx.user.findUnique({
          where: { id },
          select: {
            id: true,
            kind: true,
            role: true,
            organizationUnitId: true,
            isActive: true,
            verified: true,
            userRoles: USER_ROLE_LINK_SELECT,
          },
        });
        if (!lockedCurrent) return null;
        if (lockedCurrent.kind === UserKind.STAFF) {
          return applyStaffAccess(
            tx,
            id,
            {
              roleIds: extractRoleIds(lockedCurrent.userRoles),
              organizationUnitId: lockedCurrent.organizationUnitId,
              isActive: input.isActive,
              reason: input.reason,
            },
            actorId,
            meta,
            'user.status_update',
          );
        }
        if (lockedCurrent.isActive === input.isActive) {
          const unchanged = await tx.user.findUnique({
            where: { id },
            select: adminUserSelect,
          });
          return unchanged ? toStaffAccessRecord(unchanged) : null;
        }
        const after = await tx.user.update({
          where: { id },
          data: { isActive: input.isActive, tokenVersion: { increment: 1 } },
          select: adminUserSelect,
        });
        const afterRecord = toStaffAccessRecord(after);
        await writeAudit(tx, {
          actorId,
          action: 'user.status_update',
          entityType: 'User',
          entityId: id,
          beforeData: {
            kind: lockedCurrent.kind,
            isActive: lockedCurrent.isActive,
            verified: lockedCurrent.verified,
          },
          afterData: {
            kind: after.kind,
            isActive: after.isActive,
            verified: after.verified,
          },
          reason: input.reason,
          ...meta,
        });
        return afterRecord;
      },
      { timeout: 15000, maxWait: 10000 },
    );
  }

  findUserRole(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: { kind: true },
    });
  }

  resetUserPassword(
    id: string,
    password: string,
    reason: string,
    actorId: string,
    meta: RequestMeta,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM ${databaseObject('users')} WHERE "id" = ${id} FOR UPDATE`,
      );
      const before = await tx.user.findUnique({
        where: { id },
        select: { id: true, email: true, verified: true },
      });
      if (!before) return null;
      const after = await tx.user.update({
        where: { id },
        data: { password, tokenVersion: { increment: 1 } },
        select: adminUserSelect,
      });
      await writeAudit(tx, {
        actorId,
        action: 'user.password_reset',
        entityType: 'User',
        entityId: id,
        beforeData: before,
        afterData: {
          email: after.email,
          verified: after.verified,
          passwordReset: true,
        },
        reason,
        ...meta,
      });
      return toStaffAccessRecord(after);
    });
  }

  async listOrganizationUnits(query: OrganizationUnitsQueryDto) {
    const {
      page,
      limit,
      q,
      isActive,
      managingAgencyId,
      sortBy,
      sortDirection,
    } = query;
    const skip = computeSafePaginationSkip(page, limit);
    const where: Prisma.OrganizationUnitWhereInput = {
      isActive,
      ...(managingAgencyId ? { managingAgencyId } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    if (skip > MAX_DB_INT4) {
      return {
        data: [],
        total: await this.prisma.organizationUnit.count({ where }),
      };
    }
    const orderBy = resolveOrderBy(
      sortBy,
      sortDirection,
      ORGANIZATION_UNIT_ORDER_BY,
      DEFAULT_ORGANIZATION_UNIT_ORDER_BY,
    );
    const [data, total] = await this.prisma.$transaction(
      [
        this.prisma.organizationUnit.findMany({
          where,
          select: organizationUnitSelect,
          orderBy,
          skip,
          take: limit,
        }),
        this.prisma.organizationUnit.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return { data, total };
  }

  createOrganizationUnit(
    input: CreateOrganizationUnitDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    const { reason, ...data } = input;
    return this.prisma.$transaction(async (tx) => {
      if (data.managingAgencyId) {
        const agency = await tx.managingAgency.findUnique({
          where: { id: data.managingAgencyId },
          select: { id: true, isActive: true },
        });
        if (!agency || !agency.isActive) {
          throw new BadRequestException(
            'Managing agency is inactive or not found',
          );
        }
      }
      const unit = await tx.organizationUnit.create({
        data,
        select: organizationUnitSelect,
      });
      await writeAudit(tx, {
        actorId,
        action: 'organization_unit.create',
        entityType: 'OrganizationUnit',
        entityId: unit.id,
        afterData: unit,
        reason,
        ...meta,
      });
      return unit;
    });
  }

  updateOrganizationUnit(
    id: string,
    input: UpdateOrganizationUnitDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    const { reason, ...changes } = input;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM ${databaseObject('organization_units')} WHERE "id" = ${id} FOR UPDATE`,
      );
      const before = await tx.organizationUnit.findUnique({
        where: { id },
        select: organizationUnitSelect,
      });
      if (!before) throw new NotFoundException('Organization unit not found');
      if (changes.managingAgencyId) {
        const agency = await tx.managingAgency.findUnique({
          where: { id: changes.managingAgencyId },
          select: { id: true, isActive: true },
        });
        if (!agency || !agency.isActive) {
          throw new BadRequestException(
            'Managing agency is inactive or not found',
          );
        }
      }
      if (before.isActive && changes.isActive === false) {
        const unitJudges = await tx.user.findMany({
          where: {
            organizationUnitId: id,
            ...ACTIVE_JUDGE_WHERE,
          },
          select: { id: true },
        });
        if (unitJudges.length > 0) {
          const judgeIds = unitJudges.map((j) => j.id);
          const openStatuses = [
            ProductStatus.SUBMITTED,
            ProductStatus.APPROVED,
            ProductStatus.SCORING,
          ];
          const openProductAssignments = await tx.productJudgeAssignment.count({
            where: {
              judgeId: { in: judgeIds },
              isActive: true,
              product: { status: { in: openStatuses } },
            },
          });
          const openCategoryAssignments = await tx.product.count({
            where: {
              status: { in: openStatuses },
              judgeAssignments: { none: {} },
              category: {
                assignments: { some: { judgeId: { in: judgeIds } } },
              },
            },
          });
          if (openProductAssignments > 0 || openCategoryAssignments > 0) {
            throw new ConflictException(
              'Reassign open products before deactivating organization unit',
            );
          }
        }
      }
      const after = await tx.organizationUnit.update({
        where: { id },
        data: changes,
        select: organizationUnitSelect,
      });
      await writeAudit(tx, {
        actorId,
        action: 'organization_unit.update',
        entityType: 'OrganizationUnit',
        entityId: id,
        beforeData: before,
        afterData: after,
        reason,
        ...meta,
      });
      return after;
    });
  }
}
