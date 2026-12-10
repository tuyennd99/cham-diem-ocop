import { Injectable } from '@nestjs/common';
import { OtpPurpose, PendingAuthKind, Prisma, UserKind } from '@prisma/client';
import type { PendingAuth } from '@prisma/client';
import {
  accessOf,
  type StaffPermission,
  type StaffRoleSummary,
} from '@ocop/shared';
import { timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  toStaffRoleSummaries,
  USER_AUTH_INCLUDE,
  USER_AUTH_PUBLIC_SELECT,
  USER_ROLE_LINK_SELECT,
} from '../prisma/selects';
import { databaseObject } from '../prisma/sql';
import {
  GOOGLE_AUTH_INTENT,
  GOOGLE_CHALLENGE_STATUS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  OTP_VERIFY_STATUS,
  type GoogleAuthIntent,
} from '../constants/auth';
import type { PublicUser } from '../types/auth';

type AuthUserRow = Prisma.UserGetPayload<{
  select: typeof USER_AUTH_PUBLIC_SELECT;
}>;

function toPublicAuthUser(
  row: AuthUserRow,
): PublicUser & { isActive: boolean; tokenVersion: number } {
  const access = accessOf({
    kind: row.kind,
    roles: toStaffRoleSummaries(row.userRoles),
  });
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    phone: row.phone,
    kind: row.kind,
    roles: access.roles as StaffRoleSummary[],
    verified: row.verified,
    isActive: row.isActive,
    tokenVersion: row.tokenVersion,
    staffPermissions: access.permissions as StaffPermission[],
    organizationUnitId: row.organizationUnitId,
    organizationUnit: row.organizationUnit,
  };
}

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      include: USER_AUTH_INCLUDE,
    });
  }

  findSeedAccounts() {
    return this.prisma.user.findMany({
      where: {
        email: { endsWith: '@ocop.test', mode: 'insensitive' },
        verified: true,
        isActive: true,
      },
      orderBy: [{ phone: 'asc' }, { email: 'asc' }],
      select: {
        email: true,
        fullName: true,
        kind: true,
        userRoles: USER_ROLE_LINK_SELECT,
      },
    });
  }

  async createGoogleChallenge(data: Prisma.PendingAuthUncheckedCreateInput) {
    const created = await this.prisma.pendingAuth.create({ data });
    await this.cleanupExpiredPendingAuth();
    return created;
  }

  findGoogleChallenge(tokenHash: string) {
    return this.prisma.pendingAuth.findUnique({
      where: { tokenHash, kind: PendingAuthKind.GOOGLE_CHALLENGE },
    });
  }

  async consumeGoogleChallenge(
    tokenHash: string,
    identity: { sub: string; email: string; authoritative: boolean },
    intent: GoogleAuthIntent,
    nextPending: Prisma.PendingAuthUncheckedCreateInput,
    options: { allowGoogleLink?: boolean } = {},
  ) {
    const allowGoogleLink = options.allowGoogleLink ?? false;
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<PendingAuth[]>(Prisma.sql`
        SELECT * FROM ${databaseObject('pending_auth')}
        WHERE "tokenHash" = ${tokenHash} AND "kind" = 'GOOGLE_CHALLENGE'
        FOR UPDATE
      `);
      const challenge = rows[0];
      if (!challenge || challenge.expiresAt <= new Date()) {
        return { status: GOOGLE_CHALLENGE_STATUS.INVALID };
      }
      const include = USER_AUTH_INCLUDE;
      const linked = await tx.user.findUnique({
        where: { googleSub: identity.sub },
        include,
      });
      if (linked && intent === GOOGLE_AUTH_INTENT.REGISTER) {
        return { status: GOOGLE_CHALLENGE_STATUS.USED_SUB };
      }
      const user =
        linked ??
        (await tx.user.findUnique({
          where: { email: identity.email },
          include,
        }));
      if (user && intent === GOOGLE_AUTH_INTENT.REGISTER) {
        return { status: GOOGLE_CHALLENGE_STATUS.EMAIL_EXISTS };
      }
      if (user && (!user.verified || !user.isActive)) {
        return { status: GOOGLE_CHALLENGE_STATUS.UNAVAILABLE };
      }
      if (user && !linked && user.googleSub) {
        return { status: GOOGLE_CHALLENGE_STATUS.COLLISION };
      }

      if (user && (linked || identity.authoritative)) {
        if (!linked) {
          const updated = await tx.user.updateMany({
            where: {
              id: user.id,
              googleSub: null,
              verified: true,
              isActive: true,
            },
            data: { googleSub: identity.sub },
          });
          if (updated.count !== 1) {
            return { status: GOOGLE_CHALLENGE_STATUS.COLLISION };
          }
        }
        await tx.pendingAuth.delete({ where: { id: challenge.id } });
        return { status: GOOGLE_CHALLENGE_STATUS.SESSION, user };
      }
      if (user && !allowGoogleLink) {
        await tx.pendingAuth.delete({ where: { id: challenge.id } });
        return { status: GOOGLE_CHALLENGE_STATUS.LINK_DISABLED };
      }
      const pending = await tx.pendingAuth.create({
        data: {
          ...nextPending,
          kind: user
            ? PendingAuthKind.GOOGLE_LINK
            : PendingAuthKind.GOOGLE_PROFILE,
          userId: user?.id ?? null,
          ...(!user
            ? { otpHash: null, otpExpiresAt: null, resendAvailableAt: null }
            : {}),
        },
      });
      await tx.pendingAuth.delete({ where: { id: challenge.id } });
      return { status: GOOGLE_CHALLENGE_STATUS.PENDING, pending };
    });
  }

  async findUserById(
    id: string,
  ): Promise<
    (PublicUser & { isActive: boolean; tokenVersion: number }) | null
  > {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: USER_AUTH_PUBLIC_SELECT,
    });
    return row ? toPublicAuthUser(row) : null;
  }

  async updateProfile(
    id: string,
    data: { fullName: string; phone: string | null },
  ): Promise<PublicUser & { isActive: boolean; tokenVersion: number }> {
    const row = await this.prisma.user.update({
      where: { id },
      data,
      select: USER_AUTH_PUBLIC_SELECT,
    });
    return toPublicAuthUser(row);
  }

  findCredentialsById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: { password: true, verified: true, isActive: true },
    });
  }

  changePassword(
    id: string,
    currentPasswordHash: string,
    newPasswordHash: string,
  ) {
    return this.prisma.user.updateMany({
      where: {
        id,
        password: currentPasswordHash,
        verified: true,
        isActive: true,
      },
      data: { password: newPasswordHash, tokenVersion: { increment: 1 } },
    });
  }

  async createPendingRegistration(
    data: Prisma.PendingAuthUncheckedCreateInput,
  ) {
    const created = await this.prisma.pendingAuth.create({ data });
    await this.cleanupExpiredPendingAuth();
    return created;
  }

  findPendingRegistration(
    tokenHash: string,
    kinds: PendingAuthKind[] = [
      PendingAuthKind.EMAIL_REGISTER,
      PendingAuthKind.GOOGLE_REGISTER,
    ],
  ) {
    return this.prisma.pendingAuth.findUnique({
      where: { tokenHash, kind: { in: kinds } },
    });
  }

  async pendingRegistrationStatus(tokenHash: string) {
    const pending = await this.prisma.pendingAuth.findUnique({
      where: { tokenHash },
    });
    if (
      !pending ||
      (pending.kind !== PendingAuthKind.EMAIL_REGISTER &&
        pending.kind !== PendingAuthKind.GOOGLE_REGISTER &&
        pending.kind !== PendingAuthKind.GOOGLE_LINK) ||
      pending.expiresAt <= new Date()
    ) {
      return { status: OTP_VERIFY_STATUS.INVALID };
    }
    if (pending.attempts >= OTP_MAX_ATTEMPTS) {
      return { status: OTP_VERIFY_STATUS.LOCKED };
    }
    return { status: OTP_VERIFY_STATUS.OK, pending };
  }

  createVerifiedRegistrant(data: {
    email: string;
    fullName: string;
    phone: string | null;
    passwordHash: string;
  }) {
    return this.prisma.user.create({
      data: {
        email: data.email,
        fullName: data.fullName,
        phone: data.phone,
        password: data.passwordHash,
        kind: UserKind.REGISTRANT,
        verified: true,
      },
      select: USER_AUTH_PUBLIC_SELECT,
    });
  }

  async completeGoogleRegistrationWithoutOtp(
    tokenHash: string,
    profile: { fullName: string; phone: string | null },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<PendingAuth[]>(Prisma.sql`
        SELECT * FROM ${databaseObject('pending_auth')}
        WHERE "tokenHash" = ${tokenHash} AND "kind" = 'GOOGLE_PROFILE' FOR UPDATE
      `);
      const pending = rows[0];
      if (
        !pending ||
        pending.expiresAt <= new Date() ||
        !pending.email ||
        !pending.googleSub
      )
        return null;
      await tx.user.create({
        data: {
          email: pending.email,
          fullName: profile.fullName,
          phone: profile.phone,
          password: null,
          googleSub: pending.googleSub,
          kind: UserKind.REGISTRANT,
          verified: true,
        },
      });
      await tx.pendingAuth.delete({ where: { id: pending.id } });
      return { email: pending.email };
    });
  }

  async startGoogleRegistration(
    tokenHash: string,
    profile: { fullName: string; phone: string | null },
    otpHash: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<PendingAuth[]>(Prisma.sql`
        SELECT * FROM ${databaseObject('pending_auth')}
        WHERE "tokenHash" = ${tokenHash} AND "kind" = 'GOOGLE_PROFILE' FOR UPDATE
      `);
      const pending = rows[0];
      const now = new Date();
      if (
        !pending ||
        pending.expiresAt <= now ||
        !pending.email ||
        !pending.googleSub
      )
        return null;
      return tx.pendingAuth.update({
        where: { id: pending.id },
        data: {
          ...profile,
          kind: PendingAuthKind.GOOGLE_REGISTER,
          otpHash,
          attempts: 0,
          otpExpiresAt: new Date(
            Math.min(now.getTime() + OTP_TTL_MS, pending.expiresAt.getTime()),
          ),
          resendAvailableAt: new Date(now.getTime() + 60_000),
        },
      });
    });
  }

  async consumeGoogleLink(tokenHash: string, codeHash: string) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<PendingAuth[]>(Prisma.sql`
        SELECT * FROM ${databaseObject('pending_auth')}
        WHERE "tokenHash" = ${tokenHash} AND "kind" = 'GOOGLE_LINK' FOR UPDATE
      `);
      const pending = rows[0];
      const now = new Date();
      if (pending && pending.attempts >= OTP_MAX_ATTEMPTS) {
        return { status: OTP_VERIFY_STATUS.LOCKED };
      }
      if (
        !pending ||
        pending.expiresAt <= now ||
        !pending.otpExpiresAt ||
        pending.otpExpiresAt <= now ||
        !pending.otpHash ||
        !pending.userId ||
        !pending.email ||
        !pending.googleSub
      ) {
        return { status: OTP_VERIFY_STATUS.INVALID };
      }
      if (!this.equal(pending.otpHash, codeHash)) {
        await tx.pendingAuth.update({
          where: { id: pending.id },
          data: { attempts: { increment: 1 } },
        });
        return {
          status:
            pending.attempts + 1 >= OTP_MAX_ATTEMPTS
              ? OTP_VERIFY_STATUS.LOCKED
              : OTP_VERIFY_STATUS.INVALID,
        };
      }
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM ${databaseObject('users')} WHERE "id" = ${pending.userId} FOR UPDATE`,
      );
      const include = USER_AUTH_INCLUDE;
      const user = await tx.user.findUnique({
        where: { id: pending.userId },
        include,
      });
      if (
        !user ||
        !user.isActive ||
        !user.verified ||
        user.email !== pending.email ||
        user.googleSub !== null ||
        pending.expiresAt <= new Date() ||
        pending.otpExpiresAt <= new Date()
      ) {
        return { status: OTP_VERIFY_STATUS.INVALID };
      }
      if (
        await tx.user.findUnique({ where: { googleSub: pending.googleSub } })
      ) {
        return { status: OTP_VERIFY_STATUS.COLLISION };
      }
      const updated = await tx.user.update({
        where: { id: user.id },
        data: { googleSub: pending.googleSub },
        include,
      });
      await tx.pendingAuth.delete({ where: { id: pending.id } });
      return { status: OTP_VERIFY_STATUS.SESSION, user: updated };
    });
  }

  async consumePendingRegistration(tokenHash: string, codeHash: string) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<PendingAuth[]>(Prisma.sql`
        SELECT * FROM ${databaseObject('pending_auth')}
        WHERE "tokenHash" = ${tokenHash} AND "kind" IN ('EMAIL_REGISTER', 'GOOGLE_REGISTER')
        FOR UPDATE
      `);
      const pending = rows[0];
      const now = new Date();
      if (pending && pending.attempts >= OTP_MAX_ATTEMPTS)
        return OTP_VERIFY_STATUS.LOCKED;
      if (
        !pending ||
        pending.expiresAt <= now ||
        !pending.otpExpiresAt ||
        pending.otpExpiresAt <= now ||
        !pending.otpHash
      )
        return false;
      if (!this.equal(pending.otpHash, codeHash)) {
        // Return instead of throwing so the failed attempt is committed.
        await tx.pendingAuth.update({
          where: { id: pending.id },
          data: { attempts: { increment: 1 } },
        });
        return pending.attempts + 1 >= OTP_MAX_ATTEMPTS
          ? OTP_VERIFY_STATUS.LOCKED
          : false;
      }
      if (
        !pending.email ||
        !pending.fullName ||
        (pending.kind === PendingAuthKind.EMAIL_REGISTER
          ? !pending.passwordHash
          : !pending.googleSub)
      )
        return false;
      await tx.user.create({
        data: {
          email: pending.email,
          fullName: pending.fullName,
          phone: pending.phone,
          password:
            pending.kind === PendingAuthKind.EMAIL_REGISTER
              ? pending.passwordHash
              : null,
          googleSub:
            pending.kind === PendingAuthKind.GOOGLE_REGISTER
              ? pending.googleSub
              : null,
          kind: UserKind.REGISTRANT,
          verified: true,
        },
      });
      await tx.pendingAuth.delete({ where: { id: pending.id } });
      return true;
    });
  }

  async replacePendingRegistrationOtp(
    tokenHash: string,
    otpHash: string,
    kinds: PendingAuthKind[] = [
      PendingAuthKind.EMAIL_REGISTER,
      PendingAuthKind.GOOGLE_REGISTER,
    ],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<PendingAuth[]>(Prisma.sql`
        SELECT * FROM ${databaseObject('pending_auth')}
        WHERE "tokenHash" = ${tokenHash} AND "kind"::text IN (${Prisma.join(kinds)})
        FOR UPDATE
      `);
      const pending = rows[0];
      const now = new Date();
      if (pending && pending.attempts >= OTP_MAX_ATTEMPTS) {
        return { status: OTP_VERIFY_STATUS.LOCKED };
      }
      if (!pending || pending.expiresAt <= now) {
        return { status: OTP_VERIFY_STATUS.INVALID };
      }
      if (pending.resendAvailableAt && pending.resendAvailableAt > now) {
        return { status: OTP_VERIFY_STATUS.COOLDOWN };
      }
      const updated = await tx.pendingAuth.update({
        where: { id: pending.id },
        data: {
          otpHash,
          otpExpiresAt: new Date(
            Math.min(now.getTime() + OTP_TTL_MS, pending.expiresAt.getTime()),
          ),
          resendAvailableAt: new Date(now.getTime() + 60_000),
        },
      });
      return { status: OTP_VERIFY_STATUS.OK, pending: updated };
    });
  }

  async deletePendingRegistration(tokenHash: string) {
    await this.prisma.pendingAuth.deleteMany({
      where: {
        tokenHash,
        kind: {
          in: [PendingAuthKind.EMAIL_REGISTER, PendingAuthKind.GOOGLE_REGISTER],
        },
      },
    });
  }

  async saveOtp(
    email: string,
    purpose: OtpPurpose,
    codeHash: string,
    userId?: string,
  ) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const cooldownStart = new Date(now.getTime() - 60_000);
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`${email}:${purpose}`}))`,
      );
      const latest = await tx.otpCode.findFirst({
        where: { email, purpose },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      if (latest && latest.createdAt > cooldownStart) {
        return { sent: false as const };
      }
      await tx.otpCode.updateMany({
        where: { email, purpose, usedAt: null },
        data: { usedAt: now },
      });
      await tx.otpCode.create({
        data: { email, purpose, code: codeHash, expiresAt, userId },
      });
      return { sent: true as const };
    });
    if (result.sent) {
      await this.cleanupExpiredOtpCodes();
    }
    return result;
  }

  private async cleanupExpiredPendingAuth() {
    try {
      const expired = await this.prisma.pendingAuth.findMany({
        where: { expiresAt: { lte: new Date() } },
        orderBy: { expiresAt: 'asc' },
        take: 100,
        select: { id: true },
      });
      if (expired.length > 0) {
        await this.prisma.pendingAuth.deleteMany({
          where: { id: { in: expired.map((row) => row.id) } },
        });
      }
    } catch {
      // Best-effort batched expiry sweep
    }
  }

  private async cleanupExpiredOtpCodes() {
    try {
      const expired = await this.prisma.otpCode.findMany({
        where: { expiresAt: { lte: new Date() } },
        orderBy: { expiresAt: 'asc' },
        take: 100,
        select: { id: true },
      });
      if (expired.length > 0) {
        await this.prisma.otpCode.deleteMany({
          where: { id: { in: expired.map((row) => row.id) } },
        });
      }
    } catch {
      // Best-effort batched expiry sweep
    }
  }

  async consumeOtp(
    email: string,
    purpose: OtpPurpose,
    codeHash: string,
    newPasswordHash?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        {
          id: string;
          code: string;
          attempts: number;
          expiresAt: Date;
          usedAt: Date | null;
        }[]
      >(Prisma.sql`
        SELECT "id", "code", "attempts", "expiresAt", "usedAt"
        FROM ${databaseObject('otp_codes')}
        WHERE "email" = ${email} AND "purpose" = ${purpose}::${databaseObject('OtpPurpose')}
        ORDER BY "createdAt" DESC
        LIMIT 1 FOR UPDATE
      `);
      const otp = rows[0];
      const now = new Date();
      if (
        !otp ||
        otp.usedAt ||
        otp.expiresAt <= now ||
        otp.attempts >= OTP_MAX_ATTEMPTS
      )
        return false;

      if (!this.equal(otp.code, codeHash)) {
        const attempts = otp.attempts + 1;
        await tx.otpCode.update({
          where: { id: otp.id },
          data: {
            attempts,
            ...(attempts >= OTP_MAX_ATTEMPTS ? { usedAt: now } : {}),
          },
        });
        return false;
      }

      await tx.otpCode.update({ where: { id: otp.id }, data: { usedAt: now } });
      if (purpose === OtpPurpose.REGISTER) {
        const result = await tx.user.updateMany({
          where: {
            email,
            kind: UserKind.REGISTRANT,
            verified: false,
            isActive: true,
          },
          data: { verified: true },
        });
        return result.count === 1;
      }
      if (!newPasswordHash) return false;
      const result = await tx.user.updateMany({
        where: { email, verified: true, isActive: true },
        data: { password: newPasswordHash, tokenVersion: { increment: 1 } },
      });
      return result.count === 1;
    });
  }

  private equal(left: string, right: string) {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
