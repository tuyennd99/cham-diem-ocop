import {
  BadRequestException,
  ConflictException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { OtpPurpose, UserKind } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createHash, createHmac } from 'node:crypto';
import { AuthRepository } from '../repositories/auth.repository';
import { AuthService } from './auth.service';
import { MailService } from './mail.service';
import { OtpService } from './otp.service';
import { GoogleIdentityService } from './google-identity.service';
import { AuthController } from '../controllers/auth.controller';

describe('AuthService', () => {
  const repository = {
    findUserByEmail: jest.fn(),
    findSeedAccounts: jest.fn(),
    findUserById: jest.fn(),
    findCredentialsById: jest.fn(),
    changePassword: jest.fn(),
    updateProfile: jest.fn(),
    createVerifiedRegistrant: jest.fn(
      (_data: {
        email: string;
        fullName: string;
        phone: string | null;
        passwordHash: string;
      }) => Promise.resolve({} as Record<string, unknown>),
    ),
    completeGoogleRegistrationWithoutOtp: jest.fn(),
  };
  const jwtService = { signAsync: jest.fn().mockResolvedValue('signed-token') };
  const otpService = {
    issue: jest.fn(),
    verify: jest.fn(),
    issueRegistration: jest.fn(
      (_input: Record<string, unknown> & { passwordHash: string }) =>
        Promise.resolve({} as Record<string, unknown>),
    ),
    discardRegistration: jest.fn().mockResolvedValue(undefined),
    resendRegistration: jest.fn(),
    verifyRegistration: jest.fn(),
    verifyGoogleLink: jest.fn(),
    registrationStatus: jest.fn(),
    hashToken: jest.fn((token: string) =>
      createHash('sha256').update(token).digest('hex'),
    ),
    generateCode: jest.fn().mockReturnValue('012345'),
    hash: jest.fn(),
  };
  const mailService = { sendOtp: jest.fn() };
  const service = new AuthService(
    repository as unknown as AuthRepository,
    jwtService as never,
    otpService as unknown as OtpService,
    mailService as unknown as MailService,
    {} as GoogleIdentityService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jwtService.signAsync.mockResolvedValue('signed-token');
    otpService.discardRegistration.mockResolvedValue(undefined);
  });

  it('returns the same resend response when no pending account exists', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    repository.findUserByEmail.mockResolvedValue(null);

    try {
      await expect(
        service.resendLegacyRegistrationOtp(' Missing@Example.com '),
      ).resolves.toEqual({
        message:
          'If an unverified account exists, a verification code has been sent',
      });
      expect(repository.findUserByEmail).toHaveBeenCalledWith(
        'missing@example.com',
      );
      expect(otpService.issue).not.toHaveBeenCalled();
      expect(mailService.sendOtp).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('includes the current token version in a login token without exposing it publicly', async () => {
    const previousEnv = { ...process.env };
    Object.assign(process.env, {
      JWT_SECRET: 'isolated-test-jwt-secret-at-least-32-bytes',
      SMTP_HOST: '127.0.0.1',
      SMTP_USER: 'test',
      SMTP_PASSWORD: 'test',
      SMTP_FROM: 'test@example.invalid',
    });
    repository.findUserByEmail.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      password: await bcrypt.hash('ValidPassword1!', 4),
      fullName: 'Person',
      phone: null,
      kind: 'REGISTRANT',
      verified: true,
      isActive: true,
      tokenVersion: 2,
      userRoles: [],
      organizationUnitId: null,
      organizationUnit: null,
    });

    try {
      await expect(
        service.login('person@example.com', 'ValidPassword1!'),
      ).resolves.toMatchObject({
        accessToken: 'signed-token',
        user: { id: 'user-1', email: 'person@example.com' },
      });
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        {
          sub: 'user-1',
          email: 'person@example.com',
          kind: 'REGISTRANT',
          tokenVersion: 2,
        },
        expect.any(Object),
      );
      expect(
        (await service.login('person@example.com', 'ValidPassword1!')).user,
      ).not.toHaveProperty('tokenVersion');
    } finally {
      process.env = previousEnv;
    }
  });

  it('sends a registration code only to an active, unverified registrant', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    repository.findUserByEmail.mockResolvedValue({
      id: 'user-1',
      kind: 'REGISTRANT',
      verified: false,
      isActive: true,
    });
    otpService.issue.mockResolvedValue('012345');

    try {
      await service.resendLegacyRegistrationOtp('person@example.com');

      expect(otpService.issue).toHaveBeenCalledWith(
        'person@example.com',
        OtpPurpose.REGISTER,
        'user-1',
      );
      expect(mailService.sendOtp).toHaveBeenCalledWith(
        'person@example.com',
        '012345',
        'REGISTER',
      );
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('rejects registration after issuing a pending snapshot when mail fails', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    repository.findUserByEmail.mockResolvedValue(null);
    otpService.issueRegistration.mockResolvedValue({
      registrationToken: 'opaque-token',
      pending: {
        email: 'person@example.com',
        expiresAt: new Date(),
        otpExpiresAt: new Date(),
        resendAvailableAt: new Date(),
      },
      code: '012345',
    });
    mailService.sendOtp.mockRejectedValueOnce(new Error('smtp unavailable'));
    try {
      await expect(
        service.register({
          email: 'Person@example.com',
          password: 'Password1!',
          fullName: 'Person',
        }),
      ).rejects.toThrow('Could not send verification email');
      expect(otpService.issueRegistration).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'person@example.com',
          fullName: 'Person',
        }),
      );
      expect(otpService.discardRegistration).toHaveBeenCalledWith(
        'opaque-token',
      );
      expect(mailService.sendOtp).toHaveBeenCalledWith(
        'person@example.com',
        '012345',
        'REGISTER',
      );
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('resends legacy OTP when unverified active registrant re-registers with the same email', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    repository.findUserByEmail.mockResolvedValue({
      id: 'legacy-unverified',
      kind: 'REGISTRANT',
      verified: false,
      isActive: true,
    });
    otpService.issue.mockResolvedValue('654321');

    try {
      await expect(
        service.register({
          email: 'Person@example.com',
          password: 'Password1!',
          fullName: 'Person',
        }),
      ).resolves.toEqual({
        email: 'person@example.com',
        legacyPending: true,
        message: 'Verification code sent',
      });
      expect(otpService.issue).toHaveBeenCalledWith(
        'person@example.com',
        OtpPurpose.REGISTER,
        'legacy-unverified',
      );
      expect(mailService.sendOtp).toHaveBeenCalledWith(
        'person@example.com',
        '654321',
        'REGISTER',
      );
      expect(otpService.issueRegistration).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('uses loaded AccountGuard principal in me and updateProfile without redundant findUserById query', async () => {
    const loadedUser = {
      sub: 'user-1',
      id: 'user-1',
      email: 'person@example.com',
      fullName: 'Person',
      phone: '0909123456',
      kind: 'REGISTRANT' as const,
      roles: [],
      verified: true,
      isActive: true,
      tokenVersion: 1,
      staffPermissions: [],
      organizationUnitId: null,
      organizationUnit: null,
    };
    repository.updateProfile.mockResolvedValue({
      ...loadedUser,
      fullName: 'Updated Person',
    });

    const meResult = await service.me('user-1', loadedUser);
    expect(meResult).toMatchObject({
      id: 'user-1',
      email: 'person@example.com',
      phone: '0909123456',
    });

    await service.updateProfile(
      'user-1',
      { fullName: 'Updated Person' },
      loadedUser,
    );
    expect(repository.findUserById).not.toHaveBeenCalled();
    expect(repository.updateProfile).toHaveBeenCalledWith('user-1', {
      fullName: 'Updated Person',
      phone: '0909123456',
    });
  });

  it('returns only the registration token and public timing fields after SMTP succeeds', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    const pending = {
      email: 'person@example.com',
      expiresAt: new Date(),
      otpExpiresAt: new Date(),
      resendAvailableAt: new Date(),
      passwordHash: 'private',
      otpHash: 'private',
    };
    repository.findUserByEmail.mockResolvedValue(null);
    otpService.issueRegistration.mockResolvedValue({
      registrationToken: 'opaque-token',
      pending,
      code: '012345',
    });
    try {
      const result = await service.register({
        email: ' Person@Example.com ',
        password: 'Password1!',
        fullName: ' Person ',
        phone: ' 123 ',
      });
      expect(result).toEqual({
        registrationToken: 'opaque-token',
        email: pending.email,
        expiresAt: pending.expiresAt,
        otpExpiresAt: pending.otpExpiresAt,
        resendAvailableAt: pending.resendAvailableAt,
      });
      const snapshot = otpService.issueRegistration.mock.calls[0]?.[0];
      expect(snapshot).toMatchObject({
        email: 'person@example.com',
        fullName: 'Person',
        phone: '123',
      });
      expect(await bcrypt.compare('Password1!', snapshot.passwordHash)).toBe(
        true,
      );
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('rejects registration for an existing account without replacing its password', async () => {
    repository.findUserByEmail.mockResolvedValue({ id: 'existing' });
    await expect(
      service.register({
        email: 'person@example.com',
        password: 'Password1!',
        fullName: 'Person',
      }),
    ).rejects.toThrow('Email is already registered');
    expect(otpService.issueRegistration).not.toHaveBeenCalled();
  });

  it('creates a verified registrant directly without OTP or mail when AUTH_REGISTRATION_OTP_REQUIRED is unset (default false)', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    repository.findUserByEmail.mockResolvedValue(null);
    repository.createVerifiedRegistrant.mockResolvedValue({ id: 'new-user' });
    try {
      await expect(
        service.register({
          email: ' Direct@Example.com ',
          password: 'Password1!',
          fullName: ' HTX A ',
          phone: ' 0912345678 ',
        }),
      ).resolves.toEqual({
        email: 'direct@example.com',
        registered: true,
        message: 'Registration completed',
      });
      const created = repository.createVerifiedRegistrant.mock.calls[0]?.[0];
      expect(created).toMatchObject({
        email: 'direct@example.com',
        fullName: 'HTX A',
        phone: '0912345678',
      });
      expect(await bcrypt.compare('Password1!', created.passwordHash)).toBe(
        true,
      );
      expect(otpService.issueRegistration).not.toHaveBeenCalled();
      expect(mailService.sendOtp).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('rejects re-registration of an unverified legacy account with 409 when registration OTP is disabled', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    repository.findUserByEmail.mockResolvedValue({
      id: 'legacy-unverified',
      kind: 'REGISTRANT',
      verified: false,
      isActive: true,
    });
    try {
      await expect(
        service.register({
          email: 'legacy@example.com',
          password: 'Password1!',
          fullName: 'Legacy User',
        }),
      ).rejects.toThrow('Email is already registered');
      expect(otpService.issue).not.toHaveBeenCalled();
      expect(mailService.sendOtp).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('completes Google registration directly without OTP when AUTH_REGISTRATION_OTP_REQUIRED is unset (default false)', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    otpService.hashToken.mockReturnValue('hashed-token');
    repository.completeGoogleRegistrationWithoutOtp.mockResolvedValue({
      email: 'google@example.com',
    });
    try {
      await expect(
        service.googleRegister({
          registrationToken: 'profile-token',
          fullName: ' HTX Google ',
          phone: '  ',
        }),
      ).resolves.toEqual({
        email: 'google@example.com',
        registered: true,
        message: 'Registration completed',
      });
      expect(
        repository.completeGoogleRegistrationWithoutOtp,
      ).toHaveBeenCalledWith('hashed-token', {
        fullName: 'HTX Google',
        phone: null,
      });
      expect(mailService.sendOtp).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('returns 503 ServiceUnavailableException for all 7 registration/link OTP endpoints when disabled', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    try {
      const calls = [
        () => service.verifyOtp('token', '123456'),
        () => service.resendRegistrationOtp('token'),
        () => service.registrationStatus('token'),
        () => service.verifyLegacyRegistration('person@example.com', '123456'),
        () => service.resendLegacyRegistrationOtp('person@example.com'),
        () => service.googleLinkVerify('token', '123456'),
        () => service.googleLinkResend('token'),
      ];
      for (const invoke of calls) {
        const attempt = invoke();
        await expect(attempt).rejects.toBeInstanceOf(
          ServiceUnavailableException,
        );
        await expect(attempt).rejects.toThrow(
          'Registration OTP verification is currently disabled',
        );
      }
      expect(otpService.verifyRegistration).not.toHaveBeenCalled();
      expect(otpService.resendRegistration).not.toHaveBeenCalled();
      expect(otpService.registrationStatus).not.toHaveBeenCalled();
      expect(otpService.verify).not.toHaveBeenCalled();
      expect(otpService.issue).not.toHaveBeenCalled();
      expect(otpService.verifyGoogleLink).not.toHaveBeenCalled();
      expect(repository.findUserByEmail).not.toHaveBeenCalled();
      expect(mailService.sendOtp).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('keeps forgotPassword sending RESET_PASSWORD OTP even when registration OTP is disabled', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    repository.findUserByEmail.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      verified: true,
      isActive: true,
    });
    otpService.issue.mockResolvedValue('654321');
    try {
      await expect(
        service.forgotPassword(' Person@Example.com '),
      ).resolves.toEqual({
        message: 'If the account exists, a reset code has been sent',
      });
      expect(otpService.issue).toHaveBeenCalledWith(
        'person@example.com',
        OtpPurpose.RESET_PASSWORD,
        'user-1',
      );
      expect(mailService.sendOtp).toHaveBeenCalledWith(
        'person@example.com',
        '654321',
        'RESET_PASSWORD',
      );
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('maps a competing email verification to conflict instead of completing registration', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    otpService.verifyRegistration.mockRejectedValue({ code: 'P2002' });
    try {
      await expect(service.verifyOtp('token', '123456')).rejects.toThrow(
        'Email is already registered',
      );
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('never reports a successful resend when SMTP rejects the rotated code', async () => {
    const prev = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    otpService.resendRegistration.mockResolvedValue({
      pending: { email: 'person@example.com' },
      code: '654321',
    });
    mailService.sendOtp.mockRejectedValue(new Error('smtp unavailable'));
    try {
      await expect(service.resendRegistrationOtp('token')).rejects.toThrow(
        'Could not send verification email',
      );
    } finally {
      if (prev === undefined) delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prev;
    }
  });

  it('changes a password only after checking the current password', async () => {
    const currentHash = await bcrypt.hash('CurrentPassword1!', 4);
    repository.findCredentialsById.mockResolvedValue({
      password: currentHash,
      verified: true,
      isActive: true,
    });
    repository.changePassword.mockResolvedValue({ count: 1 });

    await expect(
      service.changePassword('user-1', 'CurrentPassword1!', 'NewPassword2!'),
    ).resolves.toEqual({
      message: 'Password changed',
    });
    expect(repository.changePassword).toHaveBeenCalledWith(
      'user-1',
      currentHash,
      expect.any(String),
    );
  });

  it('rejects a password change when the current password is wrong', async () => {
    repository.findCredentialsById.mockResolvedValue({
      password: await bcrypt.hash('CurrentPassword1!', 4),
      verified: true,
      isActive: true,
    });

    const attempt = service.changePassword('user-1', 'wrong', 'NewPassword2!');
    await expect(attempt).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(attempt).rejects.toThrow('Current password is incorrect');
    expect(repository.changePassword).not.toHaveBeenCalled();
  });

  it('rejects reusing the current password', async () => {
    repository.findCredentialsById.mockResolvedValue({
      password: await bcrypt.hash('CurrentPassword1!', 4),
      verified: true,
      isActive: true,
    });

    await expect(
      service.changePassword(
        'user-1',
        'CurrentPassword1!',
        'CurrentPassword1!',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.changePassword).not.toHaveBeenCalled();
  });

  it('rejects password login for Google-only accounts using the normal invalid-credentials response', async () => {
    repository.findUserByEmail.mockResolvedValue({
      password: null,
      verified: true,
      isActive: true,
    });
    const compare = jest.spyOn(bcrypt, 'compare');
    try {
      await expect(
        service.login('google@example.com', 'anything'),
      ).rejects.toThrow('Invalid email or password');
      expect(compare).toHaveBeenCalledWith(
        'anything',
        expect.stringMatching(/^\$2/),
      );
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    } finally {
      compare.mockRestore();
    }
  });

  it('directs Google-only accounts to forgot password before changing a password', async () => {
    repository.findCredentialsById.mockResolvedValue({
      password: null,
      verified: true,
      isActive: true,
    });
    await expect(
      service.changePassword('google-user', 'anything', 'NewPassword2!'),
    ).rejects.toThrow('Use forgot password to set an application password');
    expect(repository.changePassword).not.toHaveBeenCalled();
  });

  it('updates current user basic profile (fullName and phone) for an active verified account', async () => {
    repository.findUserById.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      fullName: 'Old Name',
      phone: null,
      kind: UserKind.REGISTRANT,
      verified: true,
      isActive: true,
      tokenVersion: 1,
      organizationUnitId: null,
      organizationUnit: null,
    });
    repository.updateProfile.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      fullName: 'New Name',
      phone: '0901234567',
      kind: UserKind.REGISTRANT,
      verified: true,
      isActive: true,
      tokenVersion: 1,
      organizationUnitId: null,
      organizationUnit: null,
    });

    await expect(
      service.updateProfile('user-1', {
        fullName: '  New Name  ',
        phone: ' 0901234567 ',
      }),
    ).resolves.toMatchObject({
      id: 'user-1',
      fullName: 'New Name',
      phone: '0901234567',
    });
    expect(repository.updateProfile).toHaveBeenCalledWith('user-1', {
      fullName: 'New Name',
      phone: '0901234567',
    });
  });

  it('preserves existing phone when phone is omitted in updateProfile', async () => {
    repository.findUserById.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      fullName: 'Old Name',
      phone: '0909999999',
      kind: UserKind.REGISTRANT,
      verified: true,
      isActive: true,
      tokenVersion: 1,
      organizationUnitId: null,
      organizationUnit: null,
    });
    repository.updateProfile.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      fullName: 'Updated Name',
      phone: '0909999999',
      kind: UserKind.REGISTRANT,
      verified: true,
      isActive: true,
      tokenVersion: 1,
      organizationUnitId: null,
      organizationUnit: null,
    });

    await expect(
      service.updateProfile('user-1', { fullName: '  Updated Name  ' }),
    ).resolves.toMatchObject({
      fullName: 'Updated Name',
      phone: '0909999999',
    });
    expect(repository.updateProfile).toHaveBeenCalledWith('user-1', {
      fullName: 'Updated Name',
      phone: '0909999999',
    });
  });

  it('returns active seed accounts from DB in non-production and empty list in production', async () => {
    const viewerRole = {
      id: 'role-viewer',
      code: 'VIEWER',
      name: 'Chủ trì',
      isSystem: true,
      isActive: true,
      permissions: [
        'ADMIN_VIEW',
        'PRODUCT_REVIEW',
        'JUDGE_ASSIGN',
        'RESULT_PUBLISH',
      ],
    };
    repository.findSeedAccounts.mockResolvedValue([
      {
        email: 'viewer@ocop.test',
        fullName: 'Cán bộ Chủ trì (Chủ trì)',
        kind: 'STAFF',
        userRoles: [{ role: viewerRole }],
      },
    ]);
    await expect(service.seedAccounts()).resolves.toEqual([
      {
        email: 'viewer@ocop.test',
        fullName: 'Cán bộ Chủ trì (Chủ trì)',
        kind: 'STAFF',
        roles: [viewerRole],
        staffPermissions: [
          'ADMIN_VIEW',
          'PRODUCT_REVIEW',
          'JUDGE_ASSIGN',
          'RESULT_PUBLISH',
        ],
      },
    ]);
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(service.seedAccounts()).resolves.toEqual([]);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it('MailService can be instantiated without SMTP environment variables until sendOtp is called', () => {
    const previousEnv = { ...process.env };
    try {
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASSWORD;
      delete process.env.SMTP_FROM;
      expect(() => new MailService()).not.toThrow();
    } finally {
      process.env = previousEnv;
    }
  });

  it('never logs OTP values with the development SMTP placeholder', async () => {
    const previous = { ...process.env };
    Object.assign(process.env, {
      JWT_SECRET: 'isolated-test-jwt-secret-at-least-32-bytes',
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'test',
      SMTP_PASSWORD: 'test',
      SMTP_FROM: 'test@example.invalid',
      NODE_ENV: 'test',
    });
    const log = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => {});
    try {
      await new MailService().sendOtp(
        'owner@example.com',
        '654321',
        'GOOGLE_LINK',
      );
      expect(JSON.stringify(log.mock.calls)).not.toContain('654321');
    } finally {
      log.mockRestore();
      process.env = previous;
    }
  });
});

describe('pending registration OTP', () => {
  const repository = {
    createPendingRegistration: jest.fn(),
    findPendingRegistration: jest.fn(),
    pendingRegistrationStatus: jest.fn(),
    consumePendingRegistration: jest.fn(),
    replacePendingRegistrationOtp: jest.fn(),
  };
  const otp = new OtpService(repository as unknown as AuthRepository);
  const previousEnv = { ...process.env };
  beforeEach(() => {
    jest.resetAllMocks();
    process.env.JWT_SECRET = 'isolated-test-jwt-secret-at-least-32-bytes';
    Object.assign(process.env, {
      SMTP_HOST: '127.0.0.1',
      SMTP_USER: 'test',
      SMTP_PASSWORD: 'test',
      SMTP_FROM: 'test@example.invalid',
    });
    repository.createPendingRegistration.mockImplementation((data) =>
      Promise.resolve(data),
    );
  });
  afterAll(() => {
    process.env = previousEnv;
  });

  it('stores only hashes and binds the OTP to its own pending ID', async () => {
    const issued = await otp.issueRegistration({
      email: 'new@example.com',
      fullName: 'HTX A',
      phone: null,
      passwordHash: 'bcrypt-hash',
    });
    expect(issued.registrationToken).toMatch(/^[0-9a-f]{64}$/);
    expect(issued.code).toMatch(/^\d{6}$/);
    expect(issued.pending.tokenHash).toBe(
      createHash('sha256').update(issued.registrationToken).digest('hex'),
    );
    expect(issued.pending.otpHash).toBe(
      createHmac('sha256', process.env.JWT_SECRET!)
        .update(`${issued.pending.id}:REGISTER:${issued.code}`)
        .digest('hex'),
    );
    expect(issued.pending.otpHash).not.toBe(issued.code);
    expect(
      issued.pending.expiresAt.getTime() - issued.pending.createdAt.getTime(),
    ).toBe(900_000);
    expect(
      issued.pending.otpExpiresAt!.getTime() -
        issued.pending.createdAt.getTime(),
    ).toBe(300_000);
    expect(
      issued.pending.resendAvailableAt!.getTime() -
        issued.pending.createdAt.getTime(),
    ).toBe(60_000);
  });

  it('refuses expired status without exposing a snapshot', async () => {
    repository.pendingRegistrationStatus.mockResolvedValue({
      status: 'invalid',
    });
    await expect(otp.registrationStatus('token')).rejects.toThrow(
      'Invalid or expired',
    );
  });

  it('rejects a consumed or invalid code after the repository commits its result', async () => {
    repository.findPendingRegistration.mockResolvedValue({ id: 'pending-id' });
    repository.consumePendingRegistration.mockResolvedValue(false);
    await expect(otp.verifyRegistration('token', '123456')).rejects.toThrow(
      'Invalid or expired',
    );
  });

  it('enforces persisted cooldown independently of SMTP or IP throttles', async () => {
    repository.findPendingRegistration.mockResolvedValue({ id: 'pending-id' });
    repository.replacePendingRegistrationOtp.mockResolvedValue({
      status: 'cooldown',
    });
    await expect(otp.resendRegistration('token')).rejects.toMatchObject({
      status: 429,
    });
  });
});

describe('Google authentication contracts', () => {
  const previous = { ...process.env };
  const repository = {
    createGoogleChallenge: jest.fn(
      (_data: {
        kind: string;
        tokenHash: string;
        nonceHash: string;
        expiresAt: Date;
        createdAt: Date;
      }) => Promise.resolve({}),
    ),
    findGoogleChallenge: jest.fn(),
    consumeGoogleChallenge: jest.fn(
      (
        _hash: unknown,
        _identity: unknown,
        _intent: unknown,
        _pending: {
          id: string;
          otpHash: string;
          tokenHash: string;
          expiresAt: Date;
          otpExpiresAt: Date;
          resendAvailableAt: Date;
          createdAt: Date;
        } & Record<string, unknown>,
      ): Promise<unknown> => Promise.resolve(null),
    ),
  };
  const identity = {
    sub: 'google-sub',
    email: 'owner@example.com',
    suggestedName: 'Owner',
    authoritative: false,
  };
  const googleIdentity = { verify: jest.fn() };
  const jwt = { signAsync: jest.fn() };
  const mail = {
    sendOtp: jest.fn((_email: string, _code: string, _purpose: string) =>
      Promise.resolve(undefined),
    ),
  };
  const service = new AuthService(
    repository as never,
    jwt as never,
    new OtpService(repository as never),
    mail as never,
    googleIdentity as never,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    Object.assign(process.env, {
      GOOGLE_CLIENT_ID: 'test-client',
      CORS_ORIGINS: 'http://localhost:5173',
      JWT_SECRET: 'isolated-test-jwt-secret-at-least-32-bytes',
      SMTP_HOST: '127.0.0.1',
      SMTP_USER: 'test',
      SMTP_PASSWORD: 'test',
      SMTP_FROM: 'test@example.invalid',
    });
    repository.findGoogleChallenge.mockResolvedValue({
      nonceHash: 'stored-nonce-hash',
      expiresAt: new Date(Date.now() + 60_000),
    });
    googleIdentity.verify.mockResolvedValue(identity);
    jwt.signAsync.mockResolvedValue('jwt');
    repository.consumeGoogleChallenge.mockImplementation(
      (_hash, _identity, _intent, pending) =>
        Promise.resolve({
          status: 'pending',
          pending: { ...pending, kind: 'GOOGLE_LINK', userId: 'existing-user' },
        }),
    );
  });
  afterAll(() => {
    process.env = previous;
  });

  it('returns random challenge secrets while storing only their hashes for five minutes', async () => {
    const result = await service.googleChallenge();
    expect(result.challengeToken).toMatch(/^[0-9a-f]{64}$/);
    expect(result.nonce).toMatch(/^[0-9a-f]{64}$/);
    expect(result.challengeToken).not.toBe(result.nonce);
    const data = repository.createGoogleChallenge.mock.calls[0]?.[0];
    expect(data).toBeDefined();
    expect(data).toMatchObject({
      kind: 'GOOGLE_CHALLENGE',
      tokenHash: createHash('sha256')
        .update(result.challengeToken)
        .digest('hex'),
      nonceHash: createHash('sha256').update(result.nonce).digest('hex'),
    });
    expect(JSON.stringify(data)).not.toContain(result.nonce);
    expect(data.expiresAt.getTime() - data.createdAt.getTime()).toBe(300_000);
  });

  it('binds identity verification to the stored nonce and returns link timing only after mail succeeds', async () => {
    const prevOtp = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    try {
      const result = await service.google({
        challengeToken: 'challenge',
        credential: 'signed-credential',
        intent: 'login',
      });
      expect(googleIdentity.verify).toHaveBeenCalledWith(
        'signed-credential',
        'stored-nonce-hash',
      );
      expect(result).toMatchObject({
        kind: 'link_otp',
        email: identity.email,
      });
      if (result.kind !== 'link_otp') {
        throw new Error('Expected link_otp response');
      }
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(result.otpExpiresAt).toBeInstanceOf(Date);
      expect(result.resendAvailableAt).toBeInstanceOf(Date);
      expect(result).not.toHaveProperty('accessToken');
      const data = repository.consumeGoogleChallenge.mock.calls[0]?.[3];
      const [email, code, purpose] = mail.sendOtp.mock.calls[0] ?? [];
      expect([email, purpose]).toEqual([identity.email, 'GOOGLE_LINK']);
      expect(code).toMatch(/^\d{6}$/);
      expect(data).toBeDefined();
      expect(data.otpHash).toBe(
        createHmac('sha256', process.env.JWT_SECRET!)
          .update(`${data.id}:GOOGLE_LINK:${code}`)
          .digest('hex'),
      );
      expect(data.expiresAt.getTime() - data.createdAt.getTime()).toBe(900_000);
      expect(data.otpExpiresAt.getTime() - data.createdAt.getTime()).toBe(
        300_000,
      );
      expect(data.resendAvailableAt.getTime() - data.createdAt.getTime()).toBe(
        60_000,
      );
      expect(data.tokenHash).toBe(
        createHash('sha256').update(result.registrationToken).digest('hex'),
      );
    } finally {
      if (prevOtp === undefined)
        delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prevOtp;
    }
  });

  it('rejects non-authoritative Google email linking with 409 Conflict when registration OTP is disabled', async () => {
    const prevOtp = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    repository.consumeGoogleChallenge.mockResolvedValue({
      status: 'link_disabled',
    });
    try {
      const attempt = service.google({
        challengeToken: 'challenge',
        credential: 'signed-credential',
        intent: 'login',
      });
      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        'Automatic Google sign-in linking is not available for this email domain; sign in with email and password',
      );
      expect(repository.consumeGoogleChallenge).toHaveBeenCalledWith(
        expect.any(String),
        identity,
        'login',
        expect.any(Object),
        { allowGoogleLink: false },
      );
      expect(mail.sendOtp).not.toHaveBeenCalled();
      expect(jwt.signAsync).not.toHaveBeenCalled();
    } finally {
      if (prevOtp === undefined)
        delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prevOtp;
    }
  });

  it('returns a profile without JWT or mail for a new identity', async () => {
    repository.consumeGoogleChallenge.mockImplementation(
      (_hash, _identity, _intent, pending) =>
        Promise.resolve({
          status: 'pending',
          pending: { ...pending, kind: 'GOOGLE_PROFILE' },
        }),
    );
    const result = await service.google({
      challengeToken: 'challenge',
      credential: 'credential',
      intent: 'register',
    });
    expect(result).toMatchObject({
      kind: 'profile',
      email: identity.email,
      suggestedName: 'Owner',
    });
    if (result.kind !== 'profile') {
      throw new Error('Expected profile response');
    }
    expect(typeof result.registrationToken).toBe('string');
    expect(jwt.signAsync).not.toHaveBeenCalled();
    expect(mail.sendOtp).not.toHaveBeenCalled();
  });

  it('issues the existing account token with tokenVersion and no credential fields', async () => {
    const adminRole = {
      id: 'role-admin',
      code: 'ADMIN',
      name: 'Quản trị',
      isSystem: true,
      isActive: true,
      permissions: ['ADMIN_VIEW', 'USER_MANAGE'],
    };
    repository.consumeGoogleChallenge.mockResolvedValue({
      status: 'session',
      user: {
        id: 'user-1',
        email: identity.email,
        fullName: 'Original name',
        phone: null,
        kind: 'STAFF',
        verified: true,
        tokenVersion: 7,
        userRoles: [{ role: adminRole }],
        organizationUnitId: null,
        organizationUnit: null,
      },
    });
    const result = await service.google({
      challengeToken: 'challenge',
      credential: 'credential',
      intent: 'login',
    });
    expect(result).toMatchObject({
      kind: 'session',
      accessToken: 'jwt',
      user: {
        id: 'user-1',
        fullName: 'Original name',
        kind: 'STAFF',
        roles: [adminRole],
        staffPermissions: ['ADMIN_VIEW', 'USER_MANAGE'],
      },
    });
    expect(jwt.signAsync).toHaveBeenCalledWith(
      {
        sub: 'user-1',
        email: identity.email,
        kind: 'STAFF',
        tokenVersion: 7,
      },
      expect.any(Object),
    );
    if (result.kind !== 'session') throw new Error('Expected Google session');
    expect(result.user).not.toHaveProperty('tokenVersion');
    expect(mail.sendOtp).not.toHaveBeenCalled();
  });

  it.each(['used_sub', 'email_exists', 'collision', 'unavailable', 'invalid'])(
    'never issues a token on repository rejection %s',
    async (status) => {
      repository.consumeGoogleChallenge.mockResolvedValue({ status });
      await expect(
        service.google({
          challengeToken: 'challenge',
          credential: 'credential',
          intent: 'register',
        }),
      ).rejects.toBeInstanceOf(Error);
      expect(jwt.signAsync).not.toHaveBeenCalled();
      expect(mail.sendOtp).not.toHaveBeenCalled();
    },
  );

  it('rejects expired challenges before verifying a credential', async () => {
    repository.findGoogleChallenge.mockResolvedValue({
      nonceHash: 'hash',
      expiresAt: new Date(0),
    });
    await expect(
      service.google({
        challengeToken: 'challenge',
        credential: 'credential',
        intent: 'login',
      }),
    ).rejects.toMatchObject({ status: 401 });
    expect(googleIdentity.verify).not.toHaveBeenCalled();
    expect(repository.consumeGoogleChallenge).not.toHaveBeenCalled();
  });

  it('reports mail failure without returning a pending token or JWT', async () => {
    const prevOtp = process.env.AUTH_REGISTRATION_OTP_REQUIRED;
    process.env.AUTH_REGISTRATION_OTP_REQUIRED = 'true';
    mail.sendOtp.mockRejectedValue(new Error('SMTP failure'));
    try {
      await expect(
        service.google({
          challengeToken: 'challenge',
          credential: 'credential',
          intent: 'login',
        }),
      ).rejects.toThrow('Could not send verification email');
      expect(jwt.signAsync).not.toHaveBeenCalled();
    } finally {
      if (prevOtp === undefined)
        delete process.env.AUTH_REGISTRATION_OTP_REQUIRED;
      else process.env.AUTH_REGISTRATION_OTP_REQUIRED = prevOtp;
    }
  });

  it('keeps Google configuration optional but rejects both Google endpoints clearly when absent', async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    await expect(service.googleChallenge()).rejects.toThrow(
      'Google sign-in is not configured',
    );
    await expect(
      service.google({
        challengeToken: 'challenge',
        credential: 'credential',
        intent: 'login',
      }),
    ).rejects.toThrow('Google sign-in is not configured');
    expect(repository.createGoogleChallenge).not.toHaveBeenCalled();
    expect(repository.findGoogleChallenge).not.toHaveBeenCalled();
  });

  it('actively blocks disallowed and missing Origins, and non-JSON challenge requests', () => {
    const controller = new AuthController(service);
    for (const origin of ['', 'https://evil.invalid']) {
      expect(() =>
        controller.googleChallenge(origin, 'application/json'),
      ).toThrow('Origin is not allowed');
      expect(() =>
        controller.google(
          {
            challengeToken: 'token',
            credential: 'credential',
            intent: 'login',
          },
          origin,
          'application/json',
        ),
      ).toThrow('Origin is not allowed');
    }
    expect(() =>
      controller.googleChallenge('http://localhost:5173', 'text/plain'),
    ).toThrow('Google sign-in requires JSON');
    expect(repository.createGoogleChallenge).not.toHaveBeenCalled();
    expect(repository.findGoogleChallenge).not.toHaveBeenCalled();
  });
});
