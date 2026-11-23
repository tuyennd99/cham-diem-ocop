import type { Role } from '@prisma/client';
import type {
  OrganizationUnitSummary,
  StaffPermission,
  StaffRoleSummary,
  UserKind,
} from '@ocop/shared';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  kind?: UserKind;
  // shortcut: keep optional role during #72-#73 for legacy signed test tokens until #74
  role?: Role;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedPrincipal extends AccessTokenPayload {
  id?: string;
  fullName?: string;
  phone?: string | null;
  verified?: boolean;
  isActive?: boolean;
  kind: UserKind;
  roles: StaffRoleSummary[];
  staffPermissions: StaffPermission[];
  organizationUnitId: string | null;
  organizationUnit: OrganizationUnitSummary | null;
}

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  kind: UserKind;
  roles: StaffRoleSummary[];
  verified: boolean;
  staffPermissions: StaffPermission[];
  organizationUnitId: string | null;
  organizationUnit: OrganizationUnitSummary | null;
}
