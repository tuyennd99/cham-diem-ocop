import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  Prisma,
  StaffPermission as PrismaStaffPermission,
  UserKind,
} from '@prisma/client';
import {
  accessOf,
  STAFF_PERMISSION,
  USER_KIND,
  type OrganizationUnitSummary,
  type StaffPermission,
  type StaffRoleSummary,
} from '@ocop/shared';
import type { UpdateStaffAccessDto } from '../dtos/admin.dto';
import {
  ORG_UNIT_SUMMARY_SELECT,
  toStaffRoleSummaries,
  USER_ROLE_LINK_SELECT,
  type UserRoleLinkRow,
} from '../prisma/selects';
import type { AuthenticatedPrincipal, RequestMeta } from '../types/auth';
import { databaseObject } from '../prisma/sql';
import { writeAudit } from './audit-log';
import { assertNoOpenScoringWork } from './judge-assignment';

export function resolveStaffScoringAccess(principal: AuthenticatedPrincipal) {
  const access = accessOf(principal);
  const canManage = access.can(STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
  const canView = access.can(STAFF_PERMISSION.ADMIN_VIEW);
  const canScore = access.can(STAFF_PERMISSION.PRODUCT_SCORE);
  if (!canManage && !canView && !canScore) {
    throw new ForbiddenException('Insufficient role');
  }
  return {
    canManage,
    canView,
    canScore,
    scorerUserId: principal.sub,
  };
}

export interface StaffAccessRecord {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  kind: UserKind;
  roles: StaffRoleSummary[];
  staffPermissions: StaffPermission[];
  organizationUnitId: string | null;
  organizationUnit: OrganizationUnitSummary | null;
  verified: boolean;
  isActive: boolean;
  createdAt: Date;
}

const staffAccessUserSelect = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  kind: true,
  organizationUnitId: true,
  organizationUnit: { select: ORG_UNIT_SUMMARY_SELECT },
  isActive: true,
  verified: true,
  createdAt: true,
  userRoles: USER_ROLE_LINK_SELECT,
} as const satisfies Prisma.UserSelect;

type StaffAccessUserRow = Prisma.UserGetPayload<{
  select: typeof staffAccessUserSelect;
}>;

export function toStaffAccessRecord(
  row: StaffAccessUserRow,
): StaffAccessRecord {
  const roleSummaries = toStaffRoleSummaries(row.userRoles);
  const access = accessOf({
    kind: row.kind,
    roles: roleSummaries,
  });
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    phone: row.phone,
    kind: row.kind,
    roles: access.roles as StaffRoleSummary[],
    staffPermissions: access.permissions as StaffPermission[],
    organizationUnitId: row.organizationUnitId,
    organizationUnit: row.organizationUnit,
    verified: row.verified,
    isActive: row.isActive,
    createdAt: row.createdAt,
  };
}

export async function lockStaffMutation(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('staff_access_mutation'))`;
}

export async function assertStaffManager(
  tx: Prisma.TransactionClient,
  actorId: string,
) {
  const actor = await tx.user.findUnique({
    where: { id: actorId },
    select: {
      kind: true,
      isActive: true,
      verified: true,
      userRoles: USER_ROLE_LINK_SELECT,
    },
  });
  if (
    !actor?.isActive ||
    !actor.verified ||
    actor.kind !== UserKind.STAFF ||
    !accessOf({
      kind: USER_KIND.STAFF,
      roles: toStaffRoleSummaries(actor.userRoles),
    }).can(STAFF_PERMISSION.USER_MANAGE)
  ) {
    throw new ForbiddenException('Insufficient permission');
  }
}

async function lockActiveUnit(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM ${databaseObject('organization_units')} WHERE "id" = ${id} FOR UPDATE`,
  );
  const unit = await tx.organizationUnit.findFirst({
    where: { id, isActive: true },
    select: { id: true },
  });
  if (!unit) throw new BadRequestException('Organization unit must be active');
}

export function normalizeRequestedRoleIds(
  rawRoleIds: readonly string[],
): string[] {
  const roleIds = [
    ...new Set(rawRoleIds.map((id) => id.trim()).filter(Boolean)),
  ];
  if (roleIds.length === 0 || roleIds.length !== rawRoleIds.length) {
    throw new BadRequestException('Vui lòng chọn ít nhất một vai trò hợp lệ');
  }
  return roleIds;
}

export function validateResolvedStaffRoles(
  requestedRoleIds: readonly string[],
  fetchedRoles: readonly StaffRoleSummary[],
  existingRoleIds: ReadonlySet<string> = new Set(),
): StaffRoleSummary[] {
  if (fetchedRoles.length !== requestedRoleIds.length) {
    throw new BadRequestException('Vai trò nội bộ được chọn không tồn tại');
  }
  for (const row of fetchedRoles) {
    if (!row.isActive && !existingRoleIds.has(row.id)) {
      throw new BadRequestException(
        `Không thể gán vai trò đã ngừng hoạt động (${row.code})`,
      );
    }
  }
  return fetchedRoles.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    isSystem: row.isSystem,
    isActive: row.isActive,
    permissions: row.permissions,
  }));
}

export function planStaffCreation(input: {
  readonly selectedRoles: readonly StaffRoleSummary[];
}): { readonly permissions: StaffPermission[] } {
  const access = accessOf({
    kind: USER_KIND.STAFF,
    roles: [...input.selectedRoles],
  });
  if (!access.permissions.length) {
    throw new BadRequestException(
      'Active staff must have at least one permission',
    );
  }
  return { permissions: access.permissions as StaffPermission[] };
}

export interface StaffAccessUpdatePlan {
  readonly changed: boolean;
  readonly nextIsActive: boolean;
  readonly nextOrganizationUnitId: string | null;
  readonly needsLockOrganizationUnit: boolean;
  readonly requiresLastManagerCheck: boolean;
  readonly revokesScoringAccess: boolean;
}

export function planStaffAccessUpdate(input: {
  readonly before: {
    readonly kind: UserKind;
    readonly isActive: boolean;
    readonly verified: boolean;
    readonly organizationUnitId: string | null;
    readonly roles: readonly StaffRoleSummary[];
  };
  readonly nextRoles: readonly StaffRoleSummary[];
  readonly nextIsActive: boolean;
  readonly nextOrganizationUnitId: string | null;
}): StaffAccessUpdatePlan {
  const { before, nextRoles, nextIsActive, nextOrganizationUnitId } = input;
  if (before.kind !== UserKind.STAFF) {
    throw new BadRequestException(
      'Không thể gán vai trò nội bộ cho tài khoản người đăng ký',
    );
  }

  const beforeAccess = accessOf({
    kind: USER_KIND.STAFF,
    roles: [...before.roles],
  });
  const afterAccess = accessOf({
    kind: USER_KIND.STAFF,
    roles: [...nextRoles],
  });

  if (nextIsActive && !afterAccess.permissions.length) {
    throw new BadRequestException(
      'Active staff must have at least one permission',
    );
  }
  if (before.organizationUnitId && nextOrganizationUnitId === null) {
    throw new BadRequestException('Organization unit cannot be cleared');
  }

  const needsLockOrganizationUnit =
    nextOrganizationUnitId !== null &&
    nextOrganizationUnitId !== before.organizationUnitId;

  const requiresLastManagerCheck =
    before.isActive &&
    before.verified &&
    beforeAccess.can(STAFF_PERMISSION.USER_MANAGE) &&
    (!nextIsActive || !afterAccess.can(STAFF_PERMISSION.USER_MANAGE));

  const beforeSortedRoleIds = [...new Set(before.roles.map((r) => r.id))]
    .sort()
    .join(',');
  const nextSortedRoleIds = [...new Set(nextRoles.map((r) => r.id))]
    .sort()
    .join(',');
  const changed =
    before.isActive !== nextIsActive ||
    before.organizationUnitId !== nextOrganizationUnitId ||
    beforeSortedRoleIds !== nextSortedRoleIds;

  const revokesScoringAccess =
    beforeAccess.can(STAFF_PERMISSION.PRODUCT_SCORE) &&
    (!nextIsActive || !afterAccess.can(STAFF_PERMISSION.PRODUCT_SCORE));

  return {
    changed,
    nextIsActive,
    nextOrganizationUnitId,
    needsLockOrganizationUnit,
    requiresLastManagerCheck,
    revokesScoringAccess,
  };
}

export function assertNotRemovingLastManager(
  requiresLastManagerCheck: boolean,
  otherActiveVerifiedManagersCount: number,
): void {
  if (requiresLastManagerCheck && !otherActiveVerifiedManagersCount) {
    throw new ConflictException(
      'Cannot remove the last active verified USER_MANAGE account',
    );
  }
}

async function resolveAssignedStaffRoles(
  tx: Prisma.TransactionClient,
  rawRoleIds: readonly string[],
  existingRoleIds: ReadonlySet<string> = new Set(),
): Promise<StaffRoleSummary[]> {
  const roleIds = normalizeRequestedRoleIds(rawRoleIds);
  const rows = await tx.staffRole.findMany({
    where: { id: { in: roleIds } },
    orderBy: [{ order: 'asc' }, { code: 'asc' }],
  });
  return validateResolvedStaffRoles(roleIds, rows, existingRoleIds);
}

export async function createStaff(
  tx: Prisma.TransactionClient,
  input: {
    email: string;
    fullName: string;
    phone: string | null;
    password: string;
    organizationUnitId: string;
    roleIds: readonly string[];
    reason: string;
  },
  actorId: string,
  meta: RequestMeta,
  action = 'user.create',
): Promise<StaffAccessRecord> {
  await lockStaffMutation(tx);
  await assertStaffManager(tx, actorId);

  const selectedRoles = await resolveAssignedStaffRoles(tx, input.roleIds);
  planStaffCreation({ selectedRoles });

  await lockActiveUnit(tx, input.organizationUnitId);
  if (
    await tx.user.findFirst({
      where: { email: { equals: input.email, mode: 'insensitive' } },
      select: { id: true },
    })
  ) {
    throw new ConflictException('Email is already registered');
  }

  const created = await tx.user.create({
    data: {
      email: input.email,
      fullName: input.fullName,
      phone: input.phone,
      password: input.password,
      kind: UserKind.STAFF,
      organizationUnitId: input.organizationUnitId,
      verified: true,
      isActive: true,
      userRoles: {
        create: selectedRoles.map((role) => ({ roleId: role.id })),
      },
    },
    select: staffAccessUserSelect,
  });
  const record = toStaffAccessRecord(created);
  await writeAudit(tx, {
    actorId,
    action,
    entityType: 'User',
    entityId: record.id,
    afterData: record,
    reason: input.reason,
    ...meta,
  });
  return record;
}

export async function applyStaffAccess(
  tx: Prisma.TransactionClient,
  id: string,
  input: UpdateStaffAccessDto,
  actorId: string,
  meta: RequestMeta,
  action = 'user.staff_access_update',
): Promise<StaffAccessRecord | null> {
  await assertStaffManager(tx, actorId);

  const before = await tx.user.findUnique({
    where: { id },
    select: staffAccessUserSelect,
  });
  if (!before) return null;
  if (before.kind !== UserKind.STAFF) {
    throw new BadRequestException(
      'Không thể gán vai trò nội bộ cho tài khoản người đăng ký',
    );
  }

  const isActive = input.isActive ?? before.isActive;
  const beforeRoleSummaries = toStaffRoleSummaries(before.userRoles);
  const existingRoleIds = new Set(beforeRoleSummaries.map((role) => role.id));
  const nextRoles = await resolveAssignedStaffRoles(
    tx,
    input.roleIds,
    existingRoleIds,
  );

  const plan = planStaffAccessUpdate({
    before: {
      kind: before.kind,
      isActive: before.isActive,
      verified: before.verified,
      organizationUnitId: before.organizationUnitId,
      roles: beforeRoleSummaries,
    },
    nextRoles,
    nextIsActive: isActive,
    nextOrganizationUnitId: input.organizationUnitId,
  });

  if (plan.needsLockOrganizationUnit && plan.nextOrganizationUnitId !== null) {
    await lockActiveUnit(tx, plan.nextOrganizationUnitId);
  }

  if (plan.requiresLastManagerCheck) {
    const others = await tx.user.count({
      where: {
        id: { not: before.id },
        kind: UserKind.STAFF,
        isActive: true,
        verified: true,
        userRoles: {
          some: {
            role: {
              is: {
                isActive: true,
                permissions: { has: PrismaStaffPermission.USER_MANAGE },
              },
            },
          },
        },
      },
    });
    assertNotRemovingLastManager(plan.requiresLastManagerCheck, others);
  }

  if (!plan.changed) {
    return toStaffAccessRecord(before);
  }

  if (plan.revokesScoringAccess) {
    await assertNoOpenScoringWork(
      tx,
      { judgeIds: [id] },
      'Reassign open products before removing scoring access',
    );
    await tx.judgeAssignment.deleteMany({ where: { judgeId: id } });
  }

  await tx.userRole.deleteMany({ where: { userId: id } });
  await tx.userRole.createMany({
    data: nextRoles.map((role) => ({ userId: id, roleId: role.id })),
  });

  const updated = await tx.user.update({
    where: { id },
    data: {
      organizationUnitId: plan.nextOrganizationUnitId,
      isActive: plan.nextIsActive,
      tokenVersion: { increment: 1 },
    },
    select: staffAccessUserSelect,
  });

  const beforeRecord = toStaffAccessRecord(before);
  const afterRecord = toStaffAccessRecord(updated);
  await writeAudit(tx, {
    actorId,
    action,
    entityType: 'User',
    entityId: id,
    beforeData: beforeRecord,
    afterData: afterRecord,
    reason: input.reason,
    ...meta,
  });
  return afterRecord;
}

export function extractRoleIds(
  userRoles?: readonly UserRoleLinkRow[] | null,
): string[] {
  return (userRoles ?? []).map((ur) => ur.role.id);
}
