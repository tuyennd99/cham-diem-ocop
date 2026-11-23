import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { isEnumValue, USER_KIND } from '@ocop/shared';
import type { Request } from 'express';
import { env } from '../config/env';

const isObjectLike = (value: unknown): value is object =>
  typeof value === 'object' && value !== null;
import {
  AUTH_SCHEME_BEARER,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from '../constants/auth';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AccessTokenPayload } from '../types/auth';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AccessTokenPayload }>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== AUTH_SCHEME_BEARER || !token) throw this.unauthorized();
    try {
      const payload: unknown = await this.jwtService.verifyAsync(token, {
        secret: env(process.env).jwtSecret,
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (!this.isPayload(payload)) throw this.unauthorized();
      request.user = payload;
      return true;
    } catch {
      throw this.unauthorized();
    }
  }

  private isPayload(value: unknown): value is AccessTokenPayload {
    if (!isObjectLike(value)) return false;
    const payload = value as Record<string, unknown>;
    return (
      typeof payload.sub === 'string' &&
      payload.sub.length > 0 &&
      typeof payload.email === 'string' &&
      (isEnumValue(USER_KIND, payload.kind) ||
        Object.values(Role).includes(payload.role as Role)) &&
      Number.isInteger(payload.tokenVersion) &&
      (payload.tokenVersion as number) >= 0 &&
      typeof payload.iat === 'number' &&
      Number.isFinite(payload.iat) &&
      typeof payload.exp === 'number' &&
      Number.isFinite(payload.exp)
    );
  }

  private unauthorized() {
    return new HttpException(
      { message: 'Authentication required' },
      HttpStatus.UNAUTHORIZED,
    );
  }
}
