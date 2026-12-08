import {
  ConflictException,
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OtpPurpose, PendingAuthKind } from '@prisma/client';
import {
  accessOf,
  isEnumValue,
  STAFF_PERMISSION,
  USER_KIND,
  type OrganizationUnitSummary,
  type StaffPermission,
  type StaffRoleSummary,
  type UserKind,
} from '@ocop/shared';
import bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { env, isRegistrationOtpRequired } from '../config/env';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  GOOGLE_CHALLENGE_STATUS,
  GOOGLE_RESULT_KIND,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
  MAIL_OTP_PURPOSE,
  OTP_TTL_MS,
  OTP_VERIFY_STATUS,
  PASSWORD_ROUNDS,
  type GoogleAuthIntent,
} from '../constants/auth';
import { isUniqueConstraint } from '../prisma/errors';
import { toStaffRoleSummaries, type UserRoleLinkRow } from '../prisma/selects';
import { assertPasswordLength, hashPassword } from '../utils/password';
import { AuthRepository } from '../repositories/auth.repository';
import { MailService } from './mail.service';
import { OtpService } from './otp.service';
import { GoogleIdentityService } from './google-identity.service';
import type {
  AccessTokenPayload,
  AuthenticatedPrincipal,
  PublicUser,
} from '../types/auth';

const DUMMY_BCRYPT_HASH = bcrypt.hashSync(
  randomBytes(32).toString('hex'),
  PASSWORD_ROUNDS,
);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly repository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly otpService: OtpService,
    private readonly mailService: MailService,
    private readonly googleIdentityService: GoogleIdentityService,
  ) {}

  async googleChallenge() {
    if (!env(process.env).googleClientId)
      throw new ServiceUnavailableException('Google sign-in is not configured');
    const challengeToken = randomBytes(32).toString('hex');
    const nonce = randomBytes(32).toString('hex');
    const now = new Date();
    await this.repository.createGoogleChallenge({
      kind: PendingAuthKind.GOOGLE_CHALLENGE,
      tokenHash: this.otpService.hashToken(challengeToken),
      nonceHash: this.otpService.hashToken(nonce),
      createdAt: now,
      expiresAt: new Date(now.getTime() + 5 * 60_000),
    });
    return { challengeToken, nonce };
  }

  async google(input: {
    challengeToken: string;
    credential: string;
    intent: GoogleAuthIntent;
  }) {
    if (!env(process.env).googleClientId)
      throw new ServiceUnavailableException('Google sign-in is not configured');
    const tokenHash = this.otpService.hashToken(input.challengeToken);
    const challenge = await this.repository.findGoogleChallenge(tokenHash);
    if (!challenge?.nonceHash || challenge.expiresAt <= new Date())
      throw new UnauthorizedException('Invalid or expired Google challenge');
    const identity = await this.googleIdentityService.verify(
      input.credential,
      challenge.nonceHash,
    );
    const registrationToken = randomBytes(32).toString('hex');
    const otpRequired = isRegistrationOtpRequired(process.env);
    const id = randomUUID();
    const code = this.otpService.generateCode();
    const now = new Date();
    let result: Awaited<ReturnType<AuthRepository['consumeGoogleChallenge']>>;
    try {
      result = await this.repository.consumeGoogleChallenge(
        tokenHash,
        identity,
        input.intent,
        {
          id,
          kind: PendingAuthKind.GOOGLE_PROFILE,
          tokenHash: this.otpService.hashToken(registrationToken),
          email: identity.email,
          googleSub: identity.sub,
          fullName: identity.suggestedName,
          otpHash: this.otpService.hash(id, MAIL_OTP_PURPOSE.GOOGLE_LINK, code),
          createdAt: now,
          expiresAt: new Date(now.getTime() + 15 * 60_000),
          otpExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
          resendAvailableAt: new Date(now.getTime() + 60_000),
        },
        { allowGoogleLink: otpRequired },
      );
    } catch (error) {
      if (isUniqueConstraint(error))
        throw new ConflictException(
          'Google account is already linked; sign in again',
        );
      throw error;
    }
    if (result.status === GOOGLE_CHALLENGE_STATUS.USED_SUB)
      throw new ConflictException('Tài khoản Google này đã được dùng');
    if (result.status === GOOGLE_CHALLENGE_STATUS.EMAIL_EXISTS)
      throw new ConflictException(
        'Email đã được đăng ký; hãy đăng nhập để liên kết tài khoản Google',
      );
    if (result.status === GOOGLE_CHALLENGE_STATUS.COLLISION)
      throw new ConflictException(
        'Google account is already linked; sign in again',
      );
    if (result.status === GOOGLE_CHALLENGE_STATUS.LINK_DISABLED)
      throw new ConflictException(
        'Automatic Google sign-in linking is not available for this email domain; sign in with email and password',
      );
    if (result.status === GOOGLE_CHALLENGE_STATUS.INVALID)
      throw new UnauthorizedException('Invalid or expired Google challenge');
    if (result.status === GOOGLE_CHALLENGE_STATUS.UNAVAILABLE)
      throw new UnauthorizedException('Account is unavailable');
    if (result.status === GOOGLE_CHALLENGE_STATUS.SESSION) {
      const user = result.user;
      return {
        kind: GOOGLE_RESULT_KIND.SESSION,
        ...(await this.issueToken(
          {
            sub: user.id,
            email: user.email,
            kind: user.kind,
            tokenVersion: user.tokenVersion,
          },
          this.publicUser(user),
        )),
      };
    }
    const pending = result.pending;
    if (pending.kind === PendingAuthKind.GOOGLE_PROFILE) {
      return {
        kind: GOOGLE_RESULT_KIND.PROFILE,
        registrationToken,
        email: pending.email,
        suggestedName: pending.fullName,
      };
    }
    if (!otpRequired) {
      throw new ConflictException(
        'Automatic Google sign-in linking is not available for this email domain; sign in with email and password',
      );
    }
    try {
      await this.mailService.sendOtp(
        pending.email!,
        code,
        MAIL_OTP_PURPOSE.GOOGLE_LINK,
      );
    } catch {
      throw new InternalServerErrorException(
        'Could not send verification email',
      );
    }
    return {
      kind: GOOGLE_RESULT_KIND.LINK_OTP,
      registrationToken,
      email: pending.email,
      expiresAt: pending.expiresAt,
      otpExpiresAt: pending.otpExpiresAt,
      resendAvailableAt: pending.resendAvailableAt,
    };
  }

  async googleRegister(input: {
    registrationToken: string;
    fullName: string;
    phone?: string;
  }) {
    const profile = {
      fullName: input.fullName.trim(),
      phone: input.phone?.trim() || null,
    };
    if (!isRegistrationOtpRequired(process.env)) {
      let created: { email: string } | null;
      try {
        created = await this.repository.completeGoogleRegistrationWithoutOtp(
          this.otpService.hashToken(input.registrationToken),
          profile,
        );
      } catch (error) {
        if (isUniqueConstraint(error))
          throw new ConflictException('Email is already registered');
        throw error;
      }
      if (!created)
        throw new UnauthorizedException('Invalid or expired registration');
      return {
        email: created.email,
        registered: true as const,
        message: 'Registration completed',
      };
    }
    const { pending, code, registrationToken } =
      await this.otpService.issueGoogleRegistration(
        input.registrationToken,
        profile,
      );
    await this.sendRegistrationOtp(pending.email!, code);
    return {
      registrationToken,
      email: pending.email,
      expiresAt: pending.expiresAt,
      otpExpiresAt: pending.otpExpiresAt,
      resendAvailableAt: pending.resendAvailableAt,
    };
  }

  async googleLinkVerify(registrationToken: string, code: string) {
    this.assertRegistrationOtpEnabled();
    let result: Awaited<ReturnType<OtpService['verifyGoogleLink']>>;
    try {
      result = await this.otpService.verifyGoogleLink(registrationToken, code);
    } catch (error) {
      if (isUniqueConstraint(error))
        throw new ConflictException(
          'Google account is already linked; sign in again',
        );
      throw error;
    }
    if (result.status === OTP_VERIFY_STATUS.COLLISION || !result.user) {
      throw new ConflictException(
        'Google account is already linked; sign in again',
      );
    }
    const user = result.user;
    return {
      kind: GOOGLE_RESULT_KIND.SESSION,
      ...(await this.issueToken(
        {
          sub: user.id,
          email: user.email,
          kind: user.kind,
          tokenVersion: user.tokenVersion,
        },
        this.publicUser(user),
      )),
    };
  }

  async googleLinkResend(registrationToken: string) {
    this.assertRegistrationOtpEnabled();
    const { pending, code } = await this.otpService.resendRegistration(
      registrationToken,
      MAIL_OTP_PURPOSE.GOOGLE_LINK,
    );
    try {
      await this.mailService.sendOtp(
        pending.email!,
        code,
        MAIL_OTP_PURPOSE.GOOGLE_LINK,
      );
    } catch {
      throw new InternalServerErrorException(
        'Could not send verification email',
      );
    }
    return {
      message: 'Verification code sent',
      otpExpiresAt: pending.otpExpiresAt,
      resendAvailableAt: pending.resendAvailableAt,
    };
  }

  async register(input: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
  }) {
    const email = this.normalizeEmail(input.email);
    assertPasswordLength(input.password);
    const otpRequired = isRegistrationOtpRequired(process.env);
    const existing = await this.repository.findUserByEmail(email);
    if (existing) {
      if (
        otpRequired &&
        existing.kind === USER_KIND.REGISTRANT &&
        existing.verified === false &&
        existing.isActive
      ) {
        const code = await this.otpService.issue(
          email,
          OtpPurpose.REGISTER,
          existing.id,
        );
        await this.sendRegistrationOtp(email, code);
        return {
          email,
          legacyPending: true,
          message: 'Verification code sent',
        };
      }
      throw new ConflictException('Email is already registered');
    }
    if (!otpRequired) {
      try {
        await this.repository.createVerifiedRegistrant({
          email,
          passwordHash: await hashPassword(input.password),
          fullName: input.fullName.trim(),
          phone: input.phone?.trim() || null,
        });
      } catch (error) {
        if (isUniqueConstraint(error))
          throw new ConflictException('Email is already registered');
        throw error;
      }
      return {
        email,
        registered: true as const,
        message: 'Registration completed',
      };
    }
    const { registrationToken, pending, code } =
      await this.otpService.issueRegistration({
        email,
        passwordHash: await hashPassword(input.password),
        fullName: input.fullName.trim(),
        phone: input.phone?.trim() || null,
      });
    try {
      await this.sendRegistrationOtp(email, code);
    } catch (error) {
      try {
        await this.otpService.discardRegistration(registrationToken);
      } catch {
        // Best-effort cleanup of unverified snapshot on SMTP failure.
      }
      throw error;
    }
    return {
      registrationToken,
      email,
      expiresAt: pending.expiresAt,
      otpExpiresAt: pending.otpExpiresAt,
      resendAvailableAt: pending.resendAvailableAt,
    };
  }

  async registrationStatus(registrationToken: string) {
    this.assertRegistrationOtpEnabled();
    return this.otpService.registrationStatus(registrationToken);
  }

  async verifyOtp(registrationToken: string, code: string) {
    this.assertRegistrationOtpEnabled();
    try {
      await this.otpService.verifyRegistration(registrationToken, code);
    } catch (error) {
      if (isUniqueConstraint(error))
        throw new ConflictException('Email is already registered');
      throw error;
    }
    return { message: 'Registration completed' };
  }

  async resendRegistrationOtp(registrationToken: string) {
    this.assertRegistrationOtpEnabled();
    const { pending, code } =
      await this.otpService.resendRegistration(registrationToken);
    await this.sendRegistrationOtp(pending.email!, code);
    return {
      message: 'Verification code sent',
      otpExpiresAt: pending.otpExpiresAt,
      resendAvailableAt: pending.resendAvailableAt,
    };
  }

  private assertRegistrationOtpEnabled() {
    if (!isRegistrationOtpRequired(process.env)) {
      throw new ServiceUnavailableException(
        'Registration OTP verification is currently disabled',
      );
    }
  }

  private async sendRegistrationOtp(email: string, code: string) {
    try {
      await this.mailService.sendOtp(email, code, MAIL_OTP_PURPOSE.REGISTER);
    } catch {
      throw new InternalServerErrorException(
        'Could not send verification email',
      );
    }
  }

  async verifyLegacyRegistration(email: string, code: string) {
    this.assertRegistrationOtpEnabled();
    await this.otpService.verify(
      this.normalizeEmail(email),
      OtpPurpose.REGISTER,
      code,
    );
    return { message: 'Account verified' };
  }

  async resendLegacyRegistrationOtp(rawEmail: string) {
    this.assertRegistrationOtpEnabled();
    const email = this.normalizeEmail(rawEmail);
    const user = await this.repository.findUserByEmail(email);
    if (
      user?.kind === USER_KIND.REGISTRANT &&
      !user.verified &&
      user.isActive
    ) {
      try {
        const code = await this.otpService.issue(
          email,
          OtpPurpose.REGISTER,
          user.id,
        );
        await this.mailService.sendOtp(email, code, MAIL_OTP_PURPOSE.REGISTER);
      } catch {
        this.logger.error('Registration verification email could not be sent');
      }
    }
    return {
      message:
        'If an unverified account exists, a verification code has been sent',
    };
  }

  async login(rawEmail: string, password: string) {
    const email = this.normalizeEmail(rawEmail);
    const user = await this.repository.findUserByEmail(email);
    if (!user?.password) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!(await bcrypt.compare(password, user.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!user.verified || !user.isActive)
      throw new UnauthorizedException('Account is unavailable');
    return this.issueToken(
      {
        sub: user.id,
        email: user.email,
        kind: user.kind,
        tokenVersion: user.tokenVersion,
      },
      this.publicUser(user),
    );
  }

  async seedAccounts() {
    if (process.env.NODE_ENV === 'production') return [];
    const users = await this.repository.findSeedAccounts();
    return users.map((user) => {
      const access = accessOf({
        kind: user.kind,
        roles: toStaffRoleSummaries(user.userRoles),
      });
      return {
        email: user.email,
        fullName: user.fullName,
        kind: access.kind,
        roles: access.roles,
        staffPermissions: access.permissions,
      };
    });
  }

  async forgotPassword(rawEmail: string) {
    const email = this.normalizeEmail(rawEmail);
    const user = await this.repository.findUserByEmail(email);
    if (user?.verified && user.isActive) {
      try {
        const code = await this.otpService.issue(
          email,
          OtpPurpose.RESET_PASSWORD,
          user.id,
        );
        await this.mailService.sendOtp(
          email,
          code,
          MAIL_OTP_PURPOSE.RESET_PASSWORD,
        );
      } catch {
        this.logger.error('Password reset email could not be sent');
      }
    }
    return { message: 'If the account exists, a reset code has been sent' };
  }

  async resetPassword(rawEmail: string, code: string, newPassword: string) {
    assertPasswordLength(newPassword);
    await this.otpService.verify(
      this.normalizeEmail(rawEmail),
      OtpPurpose.RESET_PASSWORD,
      code,
      await hashPassword(newPassword),
    );
    return { message: 'Password reset' };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    assertPasswordLength(currentPassword);
    assertPasswordLength(newPassword);
    const user = await this.repository.findCredentialsById(userId);
    if (user?.verified && user.isActive && !user.password)
      throw new BadRequestException(
        'Use forgot password to set an application password',
      );
    if (
      !user?.verified ||
      !user.isActive ||
      !user.password ||
      !(await bcrypt.compare(currentPassword, user.password))
    ) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    if (await bcrypt.compare(newPassword, user.password)) {
      throw new BadRequestException('New password must be different');
    }
    const updated = await this.repository.changePassword(
      userId,
      user.password,
      await hashPassword(newPassword),
    );
    if (!updated.count)
      throw new ConflictException('Password changed; sign in again');
    return { message: 'Password changed' };
  }

  async me(
    userId: string,
    loadedUser?: AuthenticatedPrincipal | AccessTokenPayload,
  ): Promise<PublicUser> {
    if (
      loadedUser &&
      'fullName' in loadedUser &&
      loadedUser.fullName !== undefined &&
      loadedUser.verified !== undefined
    ) {
      if (!loadedUser.verified || loadedUser.isActive === false) {
        throw new UnauthorizedException('Authentication required');
      }
      return this.publicUser({
        id: loadedUser.id ?? userId,
        email: loadedUser.email,
        fullName: loadedUser.fullName,
        phone: loadedUser.phone ?? null,
        kind: loadedUser.kind,
        roles: loadedUser.roles,
        verified: loadedUser.verified,
        staffPermissions: loadedUser.staffPermissions,
        organizationUnitId: loadedUser.organizationUnitId,
        organizationUnit: loadedUser.organizationUnit,
      });
    }
    const user = await this.repository.findUserById(userId);
    if (!user?.verified || !user.isActive)
      throw new UnauthorizedException('Authentication required');
    return this.publicUser(user);
  }

  async updateProfile(
    userId: string,
    input: { fullName: string; phone?: string | null },
    loadedUser?: AuthenticatedPrincipal | AccessTokenPayload,
  ): Promise<PublicUser> {
    let existingPhone: string | null | undefined;
    if (
      loadedUser &&
      'verified' in loadedUser &&
      loadedUser.verified !== undefined &&
      (input.phone !== undefined || 'phone' in loadedUser)
    ) {
      if (!loadedUser.verified || loadedUser.isActive === false) {
        throw new UnauthorizedException('Authentication required');
      }
      existingPhone = loadedUser.phone ?? null;
    } else {
      const current = await this.repository.findUserById(userId);
      if (!current?.verified || !current.isActive) {
        throw new UnauthorizedException('Authentication required');
      }
      existingPhone = current.phone;
    }
    const fullName = input.fullName.trim();
    if (!fullName) {
      throw new BadRequestException('Họ và tên không được để trống');
    }
    const phone =
      input.phone === undefined
        ? (existingPhone ?? null)
        : input.phone
          ? input.phone.trim() || null
          : null;
    const updated = await this.repository.updateProfile(userId, {
      fullName,
      phone,
    });
    return this.publicUser(updated);
  }

  private async issueToken(payload: AccessTokenPayload, user: PublicUser) {
    const expiresIn = ACCESS_TOKEN_TTL_SECONDS;
    return {
      accessToken: await this.jwtService.signAsync(payload, {
        secret: env(process.env).jwtSecret,
        algorithm: JWT_ALGORITHM,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expiresIn,
      }),
      expiresIn,
      user,
    };
  }

  private publicUser(user: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    kind: UserKind;
    roles?: readonly StaffRoleSummary[] | readonly string[];
    userRoles?: readonly UserRoleLinkRow[];
    verified: boolean;
    staffPermissions?: readonly string[];
    organizationUnitId: string | null;
    organizationUnit: OrganizationUnitSummary | null;
  }): PublicUser {
    const roles: readonly StaffRoleSummary[] | undefined = user.userRoles
      ? toStaffRoleSummaries(user.userRoles)
      : user.roles?.filter(
          (r): r is StaffRoleSummary => typeof r === 'object' && r !== null,
        );
    const staffPermissions = user.staffPermissions?.filter(
      (p): p is StaffPermission => isEnumValue(STAFF_PERMISSION, p),
    );
    const access = accessOf({
      kind: user.kind,
      roles,
      staffPermissions,
    });
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      kind: access.kind ?? user.kind,
      roles: access.roles as StaffRoleSummary[],
      verified: user.verified,
      staffPermissions: access.permissions as StaffPermission[],
      organizationUnitId: user.organizationUnitId,
      organizationUnit: user.organizationUnit,
    };
  }

  private normalizeEmail(email: string) {
    return email.trim().toLowerCase();
  }
}
