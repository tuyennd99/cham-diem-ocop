import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  accessOf,
  satisfiesAccess,
  type StaffPermission,
  type UserKind,
} from '@ocop/shared';
import type { Request } from 'express';
import { USER_KINDS_KEY } from '../decorators/user-kind.decorator';
import {
  PERMISSIONS_ANY_KEY,
  PERMISSIONS_KEY,
} from '../decorators/permissions.decorator';
import type { AuthenticatedPrincipal } from '../types/auth';

@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const userKinds = this.reflector.getAllAndOverride<UserKind[]>(
      USER_KINDS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const permissions = this.reflector.getAllAndOverride<StaffPermission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const permissionsAny = this.reflector.getAllAndOverride<StaffPermission[]>(
      PERMISSIONS_ANY_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!userKinds?.length && !permissions?.length && !permissionsAny?.length) {
      return true;
    }

    const user = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedPrincipal }>().user;
    if (!user) {
      throw new ForbiddenException('Insufficient role');
    }

    const accessSubject = {
      kind: user.kind,
      roles: Array.isArray(user.roles) ? user.roles : undefined,
      staffPermissions: Array.isArray(user.staffPermissions)
        ? user.staffPermissions
        : undefined,
    };
    const profile = accessOf(accessSubject);
    if (!profile.authenticated || !profile.kind) {
      throw new ForbiddenException('Insufficient role');
    }

    if (
      userKinds?.length &&
      !userKinds.some((kind) => satisfiesAccess(accessSubject, { kind }))
    ) {
      throw new ForbiddenException('Insufficient role');
    }
    if (
      permissions?.length &&
      !satisfiesAccess(accessSubject, { allPermissions: permissions })
    ) {
      throw new ForbiddenException('Insufficient role');
    }
    if (
      permissionsAny?.length &&
      !satisfiesAccess(accessSubject, { anyPermission: permissionsAny })
    ) {
      throw new ForbiddenException('Insufficient role');
    }
    return true;
  }
}
