import {
  Prisma,
  StaffPermission as PrismaStaffPermission,
  UserKind,
} from '@prisma/client';
import {
  accessOf,
  STAFF_PERMISSION,
  type StaffPermission,
  type StaffRoleSummary,
} from '@ocop/shared';
import { databaseObject } from './sql';

export const STAFF_ROLE_SUMMARY_SELECT = {
  id: true,
  code: true,
  name: true,
  isSystem: true,
  isActive: true,
  permissions: true,
} satisfies Prisma.StaffRoleSelect;

export const USER_ROLE_LINK_SELECT = {
  select: {
    role: { select: STAFF_ROLE_SUMMARY_SELECT },
  },
  orderBy: [{ role: { order: 'asc' } }, { role: { code: 'asc' } }],
} satisfies Prisma.UserRoleFindManyArgs;

export const ACTIVE_JUDGE_WHERE = {
  kind: UserKind.STAFF,
  isActive: true,
  verified: true,
  userRoles: {
    some: {
      role: {
        is: {
          isActive: true,
          permissions: { has: PrismaStaffPermission.PRODUCT_SCORE },
        },
      },
    },
  },
} satisfies Prisma.UserWhereInput;

export function activeJudgeUserSql(userAlias: 'u' | 'ju'): Prisma.Sql {
  const alias = Prisma.raw(userAlias);
  return Prisma.sql`(
    ${alias}."kind" = ${UserKind.STAFF}::${databaseObject('UserKind')}
    AND ${alias}."isActive" = true
    AND ${alias}."verified" = true
    AND EXISTS (
      SELECT 1
      FROM ${databaseObject('user_roles')} ur
      JOIN ${databaseObject('roles')} r ON r."id" = ur."roleId"
      WHERE ur."userId" = ${alias}."id"
        AND r."isActive" = true
        AND ${PrismaStaffPermission.PRODUCT_SCORE}::${databaseObject('StaffPermission')} = ANY(r."permissions")
    )
  )`;
}

export type UserRoleLinkRow = {
  role: {
    id: string;
    code: string;
    name: string;
    isSystem: boolean;
    isActive: boolean;
    permissions: PrismaStaffPermission[];
  };
};

export function toStaffRoleSummaries(
  userRoles?: readonly UserRoleLinkRow[] | null,
): StaffRoleSummary[] {
  if (!userRoles?.length) return [];
  return userRoles.map((link) => ({
    id: link.role.id,
    code: link.role.code,
    name: link.role.name,
    isSystem: link.role.isSystem,
    isActive: link.role.isActive,
    permissions: link.role.permissions as StaffPermission[],
  }));
}

export function isActiveJudgeUser(user: {
  kind: UserKind;
  isActive: boolean;
  verified: boolean;
  userRoles?: readonly UserRoleLinkRow[] | null;
}): boolean {
  if (!user.isActive || !user.verified) return false;
  return accessOf({
    kind: user.kind,
    roles: toStaffRoleSummaries(user.userRoles),
  }).can(STAFF_PERMISSION.PRODUCT_SCORE);
}

export const MANAGING_AGENCY_SUMMARY_SELECT = {
  id: true,
  code: true,
  name: true,
  order: true,
  isActive: true,
} satisfies Prisma.ManagingAgencySelect;

export const MANAGING_AGENCY_REF_SELECT = {
  id: true,
  code: true,
  name: true,
} satisfies Prisma.ManagingAgencySelect;

export const ORG_UNIT_SUMMARY_SELECT = {
  id: true,
  code: true,
  name: true,
  managingAgencyId: true,
  managingAgency: { select: MANAGING_AGENCY_REF_SELECT },
} satisfies Prisma.OrganizationUnitSelect;

export const ORG_UNIT_WITH_FULL_AGENCY_SELECT = {
  id: true,
  code: true,
  name: true,
  managingAgencyId: true,
  managingAgency: { select: MANAGING_AGENCY_SUMMARY_SELECT },
} satisfies Prisma.OrganizationUnitSelect;

export const USER_AUTH_INCLUDE = {
  organizationUnit: { select: ORG_UNIT_SUMMARY_SELECT },
  userRoles: USER_ROLE_LINK_SELECT,
} satisfies Prisma.UserInclude;

export const USER_AUTH_PUBLIC_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  kind: true,
  verified: true,
  isActive: true,
  tokenVersion: true,
  organizationUnitId: true,
  organizationUnit: { select: ORG_UNIT_SUMMARY_SELECT },
  userRoles: USER_ROLE_LINK_SELECT,
} satisfies Prisma.UserSelect;

export const REGISTRATION_UNIT_SELECT = {
  id: true,
  entityName: true,
  representativeName: true,
  representativeTitle: true,
  contactAddress: true,
  provinceName: true,
  localityName: true,
  localityCode: true,
  phone: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RegistrationUnitSelect;
