import type { StaffPermission, UserKind } from '@ocop/shared';
import { redirect } from '@tanstack/react-router';
import { USER_KIND } from '../constants/consts';
import type { Session } from '../types/auth';
import {
  hasAnyStaffPermission,
  hasStaffPermission,
  isRegistrantUser,
  isStaffUser,
} from './session-contract';

type RouterContext = { getSession: () => Session | null };

export function requireUserKind(kind: UserKind) {
  return ({ context }: { context: RouterContext }) => {
    const session = context.getSession();
    if (!session) throw redirect({ to: '/login' });
    const ok =
      kind === USER_KIND.REGISTRANT ? isRegistrantUser(session.user) : isStaffUser(session.user);
    if (!ok) throw redirect({ to: '/403' });
  };
}

export function requirePermission(permission: StaffPermission) {
  return ({ context }: { context: RouterContext }) => {
    const session = context.getSession();
    if (!session) throw redirect({ to: '/login' });
    if (!hasStaffPermission(session.user, permission)) throw redirect({ to: '/403' });
  };
}

export function requireAnyPermission(...permissions: StaffPermission[]) {
  return ({ context }: { context: RouterContext }) => {
    const session = context.getSession();
    if (!session) throw redirect({ to: '/login' });
    if (!hasAnyStaffPermission(session.user, permissions)) {
      throw redirect({ to: '/403' });
    }
  };
}

export function requireAuthenticated() {
  return ({ context }: { context: RouterContext }) => {
    const session = context.getSession();
    if (!session) throw redirect({ to: '/login' });
  };
}
