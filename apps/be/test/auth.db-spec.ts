import { OtpPurpose, Prisma, UserKind } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { createHash, randomUUID } from 'node:crypto';
import { OtpService } from '../src/services/otp.service';
import { MailService } from '../src/services/mail.service';
import { GoogleIdentityService } from '../src/services/google-identity.service';
import { databaseObject } from '../src/prisma/sql';
import { PrismaService } from '../src/prisma/prisma.service';
import { apiRequest, withTestApp } from './support/db-app';

const currentPassword = 'CurrentPassword1!';
const nextPassword = 'NewPassword2!';
const withOtpTestApp: typeof withTestApp = (run, options) =>
  withTestApp(run, { registrationOtpRequired: true, ...options });

function expectPublicAuth(body: unknown, secrets: string[] = [], parentKey = '') {
  if (body && typeof body === 'object') {
    for (const [key, value] of Object.entries(body)) {
      if (
        !(
          key === 'code' &&
          (parentKey === 'roles' || parentKey === 'organizationUnit')
        )
      ) {
        expect(key).not.toMatch(/password|hash|credential|^(otp|code)$/i);
      }
      const nextParent = Array.isArray(body) ? parentKey : key;
      expectPublicAuth(value, [], nextParent);
    }
  }
  const serialized = JSON.stringify(body);
  for (const secret of secrets) expect(serialized).not.toContain(secret);
}

async function createUser(
  prisma: PrismaService,
  email: string,
  roleCode: 'ADMIN' | 'JUDGE' | 'VIEWER' | 'REGISTRANT' = 'REGISTRANT',
) {
  const roleId =
    roleCode === 'ADMIN'
      ? 'role-admin'
      : roleCode === 'JUDGE'
        ? 'role-judge'
        : roleCode === 'VIEWER'
          ? 'role-viewer'
          : null;
  return prisma.user.create({
    data: {
      email,
      password: await bcrypt.hash(currentPassword, 4),
      fullName: 'Auth test user',
      kind: roleCode === 'REGISTRANT' ? UserKind.REGISTRANT : UserKind.STAFF,
      verified: true,
      ...(roleId ? { userRoles: { create: [{ roleId }] } } : {}),
    },
  });
}

async function login(baseUrl: string, email: string, password: string) {
  const result = await apiRequest<{ data: { accessToken: string } }>(baseUrl, '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  expect(result.status).toBe(200);
  expectPublicAuth(result.body, [password]);
  return result.body.data.accessToken;
}

async function me(baseUrl: string, token: string) {
  const response = await apiRequest(baseUrl, '/auth/me', { headers: { Authorization: `Bearer ${token}` } });
  expectPublicAuth(response.body);
  return response;
}

type Registration = {
  registrationToken: string; email: string; expiresAt: string; otpExpiresAt: string; resendAvailableAt: string;
};

async function post<T = unknown>(baseUrl: string, path: string, body: object) {
  const response = await apiRequest<{ data: T }>(baseUrl, path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  expectPublicAuth(response.body);
  return response;
}

async function register(baseUrl: string, email: string, password = 'ValidPassword1!', fullName = 'HTX A') {
  const result = await post<Registration>(baseUrl, '/auth/register', { email, password, fullName });
  expect(result.status).toBe(200);
  return result.body.data;
}

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

async function googlePost<T = any>(baseUrl: string, path: string, body: object, origin = 'http://localhost:5173', contentType = 'application/json') {
  const response = await apiRequest<{ data: T; message?: string }>(baseUrl, path, {
    method: 'POST', headers: { 'Content-Type': contentType, ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(body),
  });
  expectPublicAuth(response.body);
  return response;
}

describe('Google identity login', () => {
  const identity = { sub: 'google-owner', email: 'owner@gmail.com', suggestedName: 'Google name', authoritative: true };
  const challenge = async (baseUrl: string) => {
    const response = await googlePost(baseUrl, '/auth/google/challenge', {});
    expect(response.status).toBe(200);
    return response.body.data as { challengeToken: string; nonce: string };
  };

  it('links an authoritative identity once and preserves the existing account and permissions', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const user = await createUser(prisma, identity.email, 'ADMIN');
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const issued = await challenge(baseUrl);
      const pending = await prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(issued.challengeToken) } });
      expect(pending.nonceHash).toBe(tokenHash(issued.nonce));
      expect(pending.nonceHash).not.toBe(issued.nonce);
      expect(pending.expiresAt.getTime() - pending.createdAt.getTime()).toBe(300_000);
      const request = { challengeToken: issued.challengeToken, credential: 'verified-credential', intent: 'login' };
      const response = await googlePost(baseUrl, '/auth/google', request);
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({ kind: 'session', user: { id: user.id, kind: 'STAFF' } });
      expect((await me(baseUrl, response.body.data.accessToken)).status).toBe(200);
      expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
        id: user.id, email: user.email, password: user.password, fullName: user.fullName, phone: user.phone,
        kind: user.kind, organizationUnitId: user.organizationUnitId,
        verified: user.verified, isActive: user.isActive, tokenVersion: user.tokenVersion, googleSub: identity.sub,
      });
      expect(await prisma.user.count()).toBe(1);
      expect((await googlePost(baseUrl, '/auth/google', request)).status).toBe(401);
      expect(await prisma.pendingAuth.count()).toBe(0);
    });
  });

  it.each([{ verified: false }, { isActive: false }, { verified: false, googleSub: identity.sub }, { isActive: false, googleSub: identity.sub }])('refuses unavailable accounts without linking or issuing JWT', async (state) => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const user = await createUser(prisma, identity.email);
      const before = await prisma.user.update({ where: { id: user.id }, data: state });
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const issued = await challenge(baseUrl);
      const response = await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'login' });
      expect(response.status).toBe(401);
      expect(response.body).not.toHaveProperty('data.accessToken');
      expect(await prisma.user.findUnique({ where: { id: user.id } })).toEqual(before);
    });
  });

  it('uses an already-linked subject before a changed email and never rebinds another user', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const emailOwner = await createUser(prisma, identity.email);
      const subjectOwner = await createUser(prisma, 'previous@example.com');
      await prisma.user.update({ where: { id: subjectOwner.id }, data: { googleSub: identity.sub } });
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const issued = await challenge(baseUrl);
      const response = await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'login' });
      expect(response.status).toBe(200);
      expect(response.body.data.user.id).toBe(subjectOwner.id);
      expect(response.body.data.user.id).not.toBe(emailOwner.id);
      expect(await prisma.user.findUnique({ where: { id: emailOwner.id } })).toEqual(emailOwner);
      expect(await prisma.user.count()).toBe(2);
      const registerChallenge = await challenge(baseUrl);
      const registration = await googlePost(baseUrl, '/auth/google', { challengeToken: registerChallenge.challengeToken, credential: 'credential', intent: 'register' });
      expect(registration.status).toBe(409);
      expect(JSON.stringify(registration.body)).toContain('Tài khoản Google này đã được dùng');
    });
  });

  it('requires login when registering with an existing, unlinked email', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const before = await createUser(prisma, identity.email);
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const issued = await challenge(baseUrl);
      expect((await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'register' })).status).toBe(409);
      expect(await prisma.user.findUnique({ where: { id: before.id } })).toEqual(before);
    });
  });

  it.each(['invalid credential', 'wrong nonce', 'missing email'])('refuses %s without mutating account state', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const before = await createUser(prisma, identity.email);
      app.get(GoogleIdentityService).verify = jest.fn().mockRejectedValue(new UnauthorizedException('Invalid Google credential'));
      const issued = await challenge(baseUrl);
      const pending = await prisma.pendingAuth.findMany();
      expect((await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'invalid', intent: 'login' })).status).toBe(401);
      expect(await prisma.user.findUnique({ where: { id: before.id } })).toEqual(before);
      expect(await prisma.pendingAuth.findMany()).toEqual(pending);
    });
  });

  it.each(['https://evil.invalid', ''])('rejects a disallowed or missing Origin on both Google endpoints', async (origin) => {
    await withTestApp(async ({ prisma, baseUrl }) => {
      expect((await googlePost(baseUrl, '/auth/google/challenge', {}, origin)).status).toBe(403);
      expect((await googlePost(baseUrl, '/auth/google', { challengeToken: 'token', credential: 'credential', intent: 'login' }, origin)).status).toBe(403);
      expect(await prisma.pendingAuth.count()).toBe(0);
      expect(await prisma.user.count()).toBe(0);
    });
  });

  it('rejects expired and simultaneous replayed challenges', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      await createUser(prisma, identity.email);
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const expired = await challenge(baseUrl);
      await prisma.pendingAuth.update({ where: { tokenHash: tokenHash(expired.challengeToken) }, data: { expiresAt: new Date(0) } });
      expect((await googlePost(baseUrl, '/auth/google', { challengeToken: expired.challengeToken, credential: 'credential', intent: 'login' })).status).toBe(401);
      const issued = await challenge(baseUrl);
      const request = { challengeToken: issued.challengeToken, credential: 'credential', intent: 'login' };
      const responses = await Promise.all([googlePost(baseUrl, '/auth/google', request), googlePost(baseUrl, '/auth/google', request)]);
      expect(responses.map((item) => item.status).sort()).toEqual([200, 401]);
    });
  });

  it('creates a server-owned profile snapshot without creating a user', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const issued = await challenge(baseUrl);
      const response = await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'register' });
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({ kind: 'profile', email: identity.email, suggestedName: identity.suggestedName });
      const pending = await prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(response.body.data.registrationToken) } });
      expect(pending).toMatchObject({ kind: 'GOOGLE_PROFILE', email: identity.email, googleSub: identity.sub, fullName: identity.suggestedName, passwordHash: null, otpHash: null });
      expect(await prisma.user.count()).toBe(0);
    });
  });

  it('does not replace a different Google subject already linked to the matching email', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const user = await createUser(prisma, identity.email);
      const before = await prisma.user.update({ where: { id: user.id }, data: { googleSub: 'different-google-sub' } });
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const issued = await challenge(baseUrl);
      const response = await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'login' });
      expect(response.status).toBe(409);
      expect(response.body).not.toHaveProperty('data.accessToken');
      expect(await prisma.user.findUnique({ where: { id: user.id } })).toEqual(before);
    });
  });

  it('rolls back an automatic link if challenge consumption fails', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const before = await createUser(prisma, identity.email);
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const issued = await challenge(baseUrl);
      await prisma.$executeRaw(Prisma.sql`CREATE FUNCTION ${databaseObject('reject_google_challenge_delete')}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test challenge delete failure'; END; $$`);
      await prisma.$executeRaw(Prisma.sql`CREATE TRIGGER reject_google_challenge_delete BEFORE DELETE ON ${databaseObject('pending_auth')} FOR EACH ROW EXECUTE FUNCTION ${databaseObject('reject_google_challenge_delete')}()`);
      try {
        expect((await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'login' })).status).toBe(500);
        expect(await prisma.user.findUnique({ where: { id: before.id } })).toEqual(before);
        expect(await prisma.pendingAuth.findUnique({ where: { tokenHash: tokenHash(issued.challengeToken) } })).not.toBeNull();
      } finally {
        await prisma.$executeRaw(Prisma.sql`DROP TRIGGER reject_google_challenge_delete ON ${databaseObject('pending_auth')}`);
        await prisma.$executeRaw(Prisma.sql`DROP FUNCTION ${databaseObject('reject_google_challenge_delete')}()`);
      }
    });
  });

  it('creates a distinct link OTP session for a non-authoritative email', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const thirdParty = { ...identity, email: 'owner@example.com', authoritative: false };
      const before = await createUser(prisma, thirdParty.email);
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(thirdParty);
      const mail = jest.fn().mockResolvedValue(undefined);
      app.get(MailService).sendOtp = mail;
      const issued = await challenge(baseUrl);
      const response = await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'login' });
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({ kind: 'link_otp', email: before.email, expiresAt: expect.any(String), otpExpiresAt: expect.any(String), resendAvailableAt: expect.any(String) });
      expect(response.body.data).not.toHaveProperty('accessToken');
      expect(mail).toHaveBeenCalledWith(before.email, expect.stringMatching(/^\d{6}$/), 'GOOGLE_LINK');
      const pending = await prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(response.body.data.registrationToken) } });
      expect(pending).toMatchObject({ kind: 'GOOGLE_LINK', googleSub: identity.sub, userId: before.id });
      expect(pending.otpHash).not.toBe(mail.mock.calls[0][1]);
      expect(await prisma.user.findUnique({ where: { id: before.id } })).toEqual(before);
    });
  });

  it('never reports an OTP sent when link email fails', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const before = await createUser(prisma, 'owner@example.com');
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue({ ...identity, email: before.email, authoritative: false });
      app.get(MailService).sendOtp = jest.fn().mockRejectedValue(new Error('smtp unavailable'));
      const issued = await challenge(baseUrl);
      const response = await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'login' });
      expect(response.status).toBe(500);
      expect(response.body).not.toHaveProperty('data.registrationToken');
      expect(await prisma.user.findUnique({ where: { id: before.id } })).toEqual(before);
    });
  });

  it('lets a Google-only account set a password through reset OTP and revokes previous tokens', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const user = await prisma.user.create({ data: { email: identity.email, fullName: 'Google only', googleSub: identity.sub, password: null, verified: true } });
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(identity);
      const issued = await challenge(baseUrl);
      const session = await googlePost(baseUrl, '/auth/google', { challengeToken: issued.challengeToken, credential: 'credential', intent: 'login' });
      expect(session.status).toBe(200);
      const token = session.body.data.accessToken;
      expect((await post(baseUrl, '/auth/login', { email: user.email, password: currentPassword })).status).toBe(401);
      let code = '';
      app.get(MailService).sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      expect((await post(baseUrl, '/auth/forgot-password', { email: user.email })).status).toBe(200);
      const reset = await post(baseUrl, '/auth/reset-password', { email: user.email, code, newPassword: nextPassword });
      expect(reset.status).toBe(200);
      expectPublicAuth(reset.body, [code, nextPassword]);
      const revoked = await me(baseUrl, token);
      expect(revoked.status).toBe(401);
      expectPublicAuth(revoked.body, [code, nextPassword]);
      const replacement = await login(baseUrl, user.email, nextPassword);
      const account = await me(baseUrl, replacement);
      expect(account.status).toBe(200);
      expect(account.body).toMatchObject({ data: { id: user.id, email: user.email } });
      expectPublicAuth(account.body, [code, nextPassword]);
      expect(await prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({ googleSub: identity.sub, tokenVersion: 1 });
    });
  });
});

describe('registration creates an account only after OTP', () => {
  it('keeps registration pending until verification and refuses reuse', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `pending-${randomUUID()}@example.invalid`;
      let code = '';
      app.get(MailService).sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      const data = await register(baseUrl, email);
      expectPublicAuth(data, [code, 'ValidPassword1!']);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      const pending = await prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(data.registrationToken) } });
      expect(pending.tokenHash).not.toBe(data.registrationToken);
      expect(pending.otpHash).not.toBe(code);
      expect(pending.passwordHash).not.toBe('ValidPassword1!');
      expect(new Date(data.expiresAt).getTime() - pending.createdAt.getTime()).toBe(15 * 60_000);
      const status = await post<Registration & { mode: string }>(baseUrl, '/auth/registration-status', { registrationToken: data.registrationToken });
      expect(status.status).toBe(200);
      expect(status.body.data).toEqual({ mode: 'register', email, expiresAt: data.expiresAt, otpExpiresAt: data.otpExpiresAt, resendAvailableAt: data.resendAvailableAt });
      const request = { registrationToken: data.registrationToken, code };
      const wrongCode = code === '000000' ? '111111' : '000000';
      expect((await post(baseUrl, '/auth/verify-otp', { ...request, code: wrongCode })).status).toBe(401);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      const verified = await post(baseUrl, '/auth/verify-otp', request);
      expect(verified.status).toBe(200);
      expectPublicAuth(verified.body, [code, 'ValidPassword1!']);
      expect(await prisma.user.findUnique({ where: { email } })).toMatchObject({ verified: true, fullName: 'HTX A' });
      expect(await prisma.pendingAuth.findUnique({ where: { tokenHash: tokenHash(data.registrationToken) } })).toBeNull();
      expect((await post(baseUrl, '/auth/verify-otp', request)).status).toBe(401);
      expect((await post(baseUrl, '/auth/registration-status', { registrationToken: data.registrationToken })).status).toBe(401);
      expect(await prisma.user.count({ where: { email } })).toBe(1);
      const token = await login(baseUrl, email, 'ValidPassword1!');
      const account = await me(baseUrl, token);
      expect(account.status).toBe(200);
      expect(account.body).toMatchObject({ data: { email, fullName: 'HTX A', verified: true } });
      expectPublicAuth(account.body, [code, 'ValidPassword1!', pending.passwordHash!, pending.otpHash!]);
    });
  });

  it('creates no user or orphan pending record when SMTP throws and allows a new registration attempt', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `smtp-${randomUUID()}@example.invalid`;
      app.get(MailService).sendOtp = jest.fn().mockRejectedValueOnce(new Error('smtp unavailable')).mockResolvedValue(undefined);
      expect((await post(baseUrl, '/auth/register', { email, password: 'ValidPassword1!', fullName: 'HTX A' })).status).toBe(500);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      expect(await prisma.pendingAuth.count({ where: { email } })).toBe(0);
      await register(baseUrl, email);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
    });
  });

  it('enforces 60s OTP cooldown per email+purpose and allows unverified legacy registrant to re-trigger OTP on register', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `legacy-cooldown-${randomUUID()}@example.invalid`;
      const originalHash = await bcrypt.hash(currentPassword, 4);
      const user = await prisma.user.create({
        data: {
          email,
          password: originalHash,
          fullName: 'Legacy User',
          kind: UserKind.REGISTRANT,
          verified: false,
          isActive: true,
        },
      });
      const sendOtp = jest.fn().mockResolvedValue(undefined);
      app.get(MailService).sendOtp = sendOtp;

      const first = await post<{ legacyPending: boolean; email: string }>(baseUrl, '/auth/register', {
        email,
        password: nextPassword,
        fullName: 'Changed Name',
      });
      expect(first.status).toBe(200);
      expect(first.body.data).toMatchObject({ email, legacyPending: true });
      expect(sendOtp).toHaveBeenCalledTimes(1);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).password).toBe(originalHash);

      // Second request within 60s returns 429 cooldown without sending a second email
      const second = await post(baseUrl, '/auth/register', {
        email,
        password: nextPassword,
        fullName: 'Changed Name',
      });
      expect(second.status).toBe(429);
      expect(sendOtp).toHaveBeenCalledTimes(1);

      // Verify OTP activates the legacy account, and forgot-password respects 60s cooldown with neutral 200
      const sentCode = sendOtp.mock.calls[0][1] as string;
      expect((await post(baseUrl, '/auth/legacy-registration/verify', { email, code: sentCode })).status).toBe(200);
      expect((await post(baseUrl, '/auth/forgot-password', { email })).status).toBe(200);
      expect((await post(baseUrl, '/auth/forgot-password', { email })).status).toBe(200);
      expect(sendOtp).toHaveBeenCalledTimes(2);
    });
  });

  it.each(['otp', 'session'] as const)('rejects an expired %s without creating a user', async (expiry) => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `expired-${randomUUID()}@example.invalid`;
      let code = '';
      app.get(MailService).sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      const data = await register(baseUrl, email);
      await prisma.pendingAuth.update({ where: { tokenHash: tokenHash(data.registrationToken) }, data: expiry === 'otp' ? { otpExpiresAt: new Date(0) } : { expiresAt: new Date(0) } });
      expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: data.registrationToken, code })).status).toBe(401);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
    });
  });

  it('commits wrong attempts and rejects the correct OTP after five wrong attempts', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `attempts-${randomUUID()}@example.invalid`;
      let code = '';
      app.get(MailService).sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      const data = await register(baseUrl, email);
      const wrongCode = code === '000000' ? '111111' : '000000';
      for (let attempt = 1; attempt <= 5; attempt++) {
        expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: data.registrationToken, code: wrongCode })).status).toBe(attempt === 5 ? 410 : 401);
        expect(await prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(data.registrationToken) } })).toMatchObject({ attempts: attempt });
        expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      }
      // Bypass the separate IP throttle to exercise the persisted attempt limit on a correct sixth code.
      await expect(app.get(OtpService).verifyRegistration(data.registrationToken, code)).rejects.toThrow('Invalid or expired');
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
    });
  });

  it('enforces the resend cooldown and invalidates the old code even if SMTP fails', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `resend-${randomUUID()}@example.invalid`;
      let code = '';
      const mail = app.get(MailService);
      mail.sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      const data = await register(baseUrl, email);
      const oldCode = code;
      const request = { registrationToken: data.registrationToken };
      expect((await post(baseUrl, '/auth/resend-otp', request)).status).toBe(429);
      const expiresAt = new Date(Date.now() + 90_000);
      await prisma.pendingAuth.update({ where: { tokenHash: tokenHash(data.registrationToken) }, data: { resendAvailableAt: new Date(0), expiresAt } });
      mail.sendOtp = jest.fn().mockRejectedValue(new Error('smtp unavailable'));
      expect((await post(baseUrl, '/auth/resend-otp', request)).status).toBe(500);
      expect((await post(baseUrl, '/auth/verify-otp', { ...request, code: oldCode })).status).toBe(401);
      const pending = await prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(data.registrationToken) } });
      expect(pending.otpExpiresAt).toEqual(expiresAt);
      expect(pending.resendAvailableAt!.getTime()).toBeGreaterThan(Date.now());
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      await prisma.pendingAuth.update({ where: { id: pending.id }, data: { resendAvailableAt: new Date(0) } });
      mail.sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      expect((await post(baseUrl, '/auth/resend-otp', request)).status).toBe(200);
      expect((await post(baseUrl, '/auth/verify-otp', { ...request, code })).status).toBe(200);
    });
  });

  it('preserves separate registration snapshots and rolls back an email conflict', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `sessions-${randomUUID()}@example.invalid`;
      const codes: string[] = [];
      app.get(MailService).sendOtp = jest.fn(async (_email, code) => { codes.push(code); });
      const first = await register(baseUrl, email, 'FirstPassword1!', 'First HTX');
      const second = await register(baseUrl, email, 'SecondPassword2!', 'Second HTX');
      expect(first.registrationToken).not.toBe(second.registrationToken);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: first.registrationToken, code: codes[0] })).status).toBe(200);
      expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: second.registrationToken, code: codes[1] })).status).toBe(409);
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      expect(user.fullName).toBe('First HTX');
      expect(await bcrypt.compare('FirstPassword1!', user.password ?? '')).toBe(true);
      expect(await prisma.user.count({ where: { email } })).toBe(1);
      expect(await prisma.pendingAuth.findUnique({ where: { tokenHash: tokenHash(second.registrationToken) } })).not.toBeNull();
    });
  });

  it('serializes concurrent verification of the same registration', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `concurrent-${randomUUID()}@example.invalid`;
      let code = '';
      app.get(MailService).sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      const data = await register(baseUrl, email);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      const responses = await Promise.all([1, 2].map(() => post(baseUrl, '/auth/verify-otp', { registrationToken: data.registrationToken, code })));
      expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
      expect(await prisma.user.count({ where: { email } })).toBe(1);
    });
  });

  it('rolls back user creation when consuming the pending row fails', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `rollback-${randomUUID()}@example.invalid`;
      let code = '';
      app.get(MailService).sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      const data = await register(baseUrl, email);
      await prisma.$executeRaw(Prisma.sql`CREATE FUNCTION ${databaseObject('reject_pending_delete')}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test pending delete failure'; END; $$`);
      await prisma.$executeRaw(Prisma.sql`CREATE TRIGGER reject_pending_delete BEFORE DELETE ON ${databaseObject('pending_auth')} FOR EACH ROW EXECUTE FUNCTION ${databaseObject('reject_pending_delete')}()`);
      try {
        expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: data.registrationToken, code })).status).toBe(500);
        expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
        expect(await prisma.pendingAuth.findUnique({ where: { tokenHash: tokenHash(data.registrationToken) } })).not.toBeNull();
      } finally {
        await prisma.$executeRaw(Prisma.sql`DROP TRIGGER reject_pending_delete ON ${databaseObject('pending_auth')}`);
        await prisma.$executeRaw(Prisma.sql`DROP FUNCTION ${databaseObject('reject_pending_delete')}()`);
      }
    });
  });

  it('allows only one of two simultaneous sessions for the same email to create a user', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `parallel-email-${randomUUID()}@example.invalid`;
      const codes: string[] = [];
      app.get(MailService).sendOtp = jest.fn(async (_email, code) => { codes.push(code); });
      const first = await register(baseUrl, email, 'FirstPassword1!', 'First HTX');
      const second = await register(baseUrl, email, 'SecondPassword2!', 'Second HTX');
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
      const results = await Promise.all([first, second].map((data, index) => post(baseUrl, '/auth/verify-otp', { registrationToken: data.registrationToken, code: codes[index] })));
      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      expect(await prisma.user.count({ where: { email } })).toBe(1);
      expect(await prisma.pendingAuth.count({ where: { email } })).toBe(1);
    });
  });

  it('rejects missing or unknown registration tokens without creating a user', async () => {
    await withOtpTestApp(async ({ prisma, baseUrl }) => {
      expect((await post(baseUrl, '/auth/registration-status', {})).status).toBe(400);
      expect((await post(baseUrl, '/auth/registration-status', { registrationToken: 'invalid' })).status).toBe(401);
      expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: 'invalid', code: '123456' })).status).toBe(401);
      expect(await prisma.user.count()).toBe(0);
    });
  });
});

describe('legacy registration recovery', () => {
  it.each([true, false])('only verifies an active legacy user (isActive=%s)', async (isActive) => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `legacy-${randomUUID()}@example.invalid`;
      const user = await createUser(prisma, email);
      await prisma.user.update({ where: { id: user.id }, data: { verified: false, isActive } });
      let code = '';
      app.get(MailService).sendOtp = jest.fn(async (_email, sentCode) => { code = sentCode; });
      expect((await post(baseUrl, '/auth/legacy-registration/resend', { email })).status).toBe(200);
      if (!isActive) {
        code = await app.get(OtpService).issue(email, OtpPurpose.REGISTER, user.id);
      }
      expect((await post(baseUrl, '/auth/legacy-registration/verify', { email, code })).status).toBe(isActive ? 200 : 401);
      expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ verified: isActive, isActive });
      expect(await prisma.user.count({ where: { email } })).toBe(1);
    });
  });

  it('never creates a missing legacy user and does not expose its existence', async () => {
    await withOtpTestApp(async ({ prisma, baseUrl }) => {
      const email = `missing-${randomUUID()}@example.invalid`;
      expect((await post(baseUrl, '/auth/legacy-registration/resend', { email })).status).toBe(200);
      expect((await post(baseUrl, '/auth/legacy-registration/verify', { email, code: '123456' })).status).toBe(401);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
    });
  });
});

describe('password changes revoke all earlier access tokens', () => {
  it('revokes login tokens after a current-password change and leaves version alone on a wrong password', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `auth-change-${randomUUID()}@example.invalid`;
      const user = await createUser(prisma, email);
      try {
        const token = await login(baseUrl, email, currentPassword);
        const legacyToken = await app.get(JwtService).signAsync(
          { sub: user.id, email, kind: user.kind },
          { secret: process.env.JWT_SECRET, algorithm: 'HS256', issuer: 'ocop-api', audience: 'ocop-web' },
        );
        expect((await me(baseUrl, legacyToken)).status).toBe(401);
        const failed = await apiRequest<{ message: string }>(baseUrl, '/auth/change-password', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword: 'incorrect', newPassword: nextPassword }),
        });
        expect(failed.status).toBe(401);
        expect(failed.body.message).toContain('Current password is incorrect');
        await expect(prisma.user.findUniqueOrThrow({ where: { id: user.id } })).resolves.toMatchObject({ tokenVersion: 0 });
        expect((await me(baseUrl, token)).status).toBe(200);

        const changed = await apiRequest(baseUrl, '/auth/change-password', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword, newPassword: nextPassword }),
        });
        expect(changed.status).toBe(201);
        await expect(prisma.user.findUniqueOrThrow({ where: { id: user.id } })).resolves.toMatchObject({ tokenVersion: 1 });
        expect((await me(baseUrl, token)).status).toBe(401);
        expect((await me(baseUrl, await login(baseUrl, email, nextPassword))).status).toBe(200);
      } finally {
        await prisma.user.delete({ where: { id: user.id } });
      }
    });
  });

  it('revokes login tokens after an OTP reset (AUTH-07)', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `auth-otp-${randomUUID()}@example.invalid`;
      const user = await createUser(prisma, email);
      let deliveredResetCode = '';
      app.get(MailService).sendOtp = jest.fn(async (_email, code, purpose) => {
        if (purpose === 'RESET_PASSWORD') deliveredResetCode = code;
      });
      try {
        const token = await login(baseUrl, email, currentPassword);
        const forgot = await apiRequest(baseUrl, '/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        expect(forgot.status).toBe(200);
        expect(deliveredResetCode).toMatch(/^\d{6}$/);

        const reset = await apiRequest(baseUrl, '/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, code: deliveredResetCode, newPassword: nextPassword }),
        });
        expect(reset.status).toBe(200);
        await expect(prisma.user.findUniqueOrThrow({ where: { id: user.id } })).resolves.toMatchObject({ tokenVersion: 1 });
        expect((await me(baseUrl, token)).status).toBe(401);
        const oldPasswordLogin = await apiRequest(baseUrl, '/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: currentPassword }),
        });
        expect(oldPasswordLogin.status).toBe(401);
        expect((await me(baseUrl, await login(baseUrl, email, nextPassword))).status).toBe(200);
      } finally {
        await prisma.user.delete({ where: { id: user.id } });
      }
    });
  });

  it('revokes a judge token after an administrator resets the judge password', async () => {
    await withTestApp(async ({ prisma, baseUrl }) => {
      const suffix = randomUUID();
      const admin = await createUser(prisma, `auth-admin-${suffix}@example.invalid`, 'ADMIN');
      const judge = await createUser(prisma, `auth-judge-${suffix}@example.invalid`, 'JUDGE');
      try {
        const adminToken = await login(baseUrl, admin.email, currentPassword);
        const judgeToken = await login(baseUrl, judge.email, currentPassword);
        const reset = await apiRequest(baseUrl, `/admin/judges/${judge.id}/reset-password`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: 'AdminSetPassword3!', reason: 'Account recovery' }),
        });
        expect(reset.status).toBe(201);
        await expect(prisma.user.findUniqueOrThrow({ where: { id: judge.id } })).resolves.toMatchObject({ tokenVersion: 1 });
        expect((await me(baseUrl, judgeToken)).status).toBe(401);
        expect((await me(baseUrl, await login(baseUrl, judge.email, 'AdminSetPassword3!'))).status).toBe(200);
      } finally {
        await prisma.user.deleteMany({ where: { id: { in: [admin.id, judge.id] } } });
      }
    });
  });
});

describe('OCOP AUTH-01..04 scenarios (unverified login, OTP format/expiry, resend rate limit, and 72-byte UTF-8 boundary)', () => {
  it('blocks login before OTP verification and validates OTP format, mismatch, and expiry (AUTH-01, AUTH-02)', async () => {
    await withOtpTestApp(async ({ app, prisma, baseUrl }) => {
      const email = `auth-01-02-${randomUUID()}@ocop.test`;
      const password = 'ValidPassword@2026';
      let latestCode = '';
      app.get(MailService).sendOtp = jest.fn(async (_to, code) => {
        latestCode = code;
      });

      const data = await register(baseUrl, email, password);
      expect(latestCode).toMatch(/^\d{6}$/);
      expect((await post(baseUrl, '/auth/login', { email, password })).status).toBe(401);
      expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: data.registrationToken, code: '12345a' })).status).toBe(400);
      const wrongCode = latestCode === '000000' ? '999999' : '000000';
      expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: data.registrationToken, code: wrongCode })).status).toBe(401);
      await prisma.pendingAuth.update({ where: { tokenHash: tokenHash(data.registrationToken) }, data: { otpExpiresAt: new Date(0) } });
      expect((await post(baseUrl, '/auth/verify-otp', { registrationToken: data.registrationToken, code: latestCode })).status).toBe(401);
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
    });
  });

  it('throttles legacy-registration/resend after 3 requests in the 15-minute window (AUTH-03)', async () => {
    await withOtpTestApp(async ({ prisma, baseUrl }) => {
      const email = `auth-03-${randomUUID()}@ocop.test`;
      await prisma.user.create({
        data: {
          email,
          password: await bcrypt.hash(currentPassword, 4),
          fullName: 'Pending user AUTH-03',
          kind: UserKind.REGISTRANT,
          verified: false,
        },
      });

      const resend = () =>
        apiRequest(baseUrl, '/auth/legacy-registration/resend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });

      expect((await resend()).status).toBe(200);
      expect((await resend()).status).toBe(200);
      expect((await resend()).status).toBe(200);
      expect((await resend()).status).toBe(429);
    });
  });

  it('accepts 72-byte UTF-8 password ("Đ".repeat(36)) and rejects 74-byte UTF-8 password ("Đ".repeat(37)) on register and change-password (AUTH-04)', async () => {
    await withTestApp(async ({ prisma, baseUrl }) => {
      const valid72Bytes = 'Đ'.repeat(36);
      const invalid74Bytes = 'Đ'.repeat(37);
      expect(Buffer.byteLength(valid72Bytes, 'utf8')).toBe(72);
      expect(Buffer.byteLength(invalid74Bytes, 'utf8')).toBe(74);

      const email74 = `auth-04-74-${randomUUID()}@ocop.test`;
      const reg74 = await apiRequest(baseUrl, '/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email74,
          password: invalid74Bytes,
          fullName: 'Over 72 UTF-8 bytes',
        }),
      });
      expect(reg74.status).toBe(400);
      expect(await prisma.user.findUnique({ where: { email: email74 } })).toBeNull();

      const email72 = `auth-04-72-${randomUUID()}@ocop.test`;
      const reg72 = await apiRequest(baseUrl, '/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email72,
          password: valid72Bytes,
          fullName: 'Exact 72 UTF-8 bytes',
        }),
      });
      expect(reg72.status).toBe(200);

      // Also verify change-password enforces the exact 72-byte UTF-8 boundary
      const changeUser = await createUser(prisma, `auth-04-change-${randomUUID()}@ocop.test`);
      const token = await login(baseUrl, changeUser.email, currentPassword);

      const change74 = await apiRequest(baseUrl, '/auth/change-password', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword: invalid74Bytes }),
      });
      expect(change74.status).toBe(400);

      const change72 = await apiRequest(baseUrl, '/auth/change-password', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword: valid72Bytes }),
      });
      expect(change72.status).toBe(201);
      expect((await me(baseUrl, await login(baseUrl, changeUser.email, valid72Bytes))).status).toBe(200);
    });
  });
});


describe('Google registration and OTP linking', () => {
  const identity = { sub: 'task-3-subject', email: 'task3@example.invalid', suggestedName: 'Suggested name', authoritative: false };
  async function start(context: Parameters<Parameters<typeof withTestApp>[0]>[0], link = false, claims = identity) {
    const { app, prisma, baseUrl } = context;
    const user = link ? await createUser(prisma, claims.email, 'ADMIN') : null;
    app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(claims);
    const deliveries: { email: string; code: string; purpose: string }[] = [];
    app.get(MailService).sendOtp = jest.fn(async (email, code, purpose) => { deliveries.push({ email, code, purpose }); });
    const challenge = await googlePost(baseUrl, '/auth/google/challenge', {});
    expect(challenge.status).toBe(200);
    const response = await googlePost(baseUrl, '/auth/google', {
      challengeToken: challenge.body.data.challengeToken, credential: 'verified-google', intent: link ? 'login' : 'register',
    });
    expect(response.status).toBe(200);
    expect(response.body.data.kind).toBe(link ? 'link_otp' : 'profile');
    expect(response.body.data).not.toHaveProperty('accessToken');
    return { user, deliveries, registrationToken: response.body.data.registrationToken as string };
  }
  async function profile(baseUrl: string, registrationToken: string, fullName = 'Confirmed OCOP unit') {
    const response = await googlePost(baseUrl, '/auth/google/register', { registrationToken, fullName, phone: ' 0123456789 ' });
    expect(response.status).toBe(200);
    return response.body.data;
  }

  it.each(['email', 'google-register', 'google-link'])('preserves failed attempts across resend and locks the fifth failure: %s', async (mode) => {
    await withOtpTestApp(async (context) => {
      const { app, prisma, baseUrl } = context;
      let registrationToken: string;
      let latestCode = '';
      if (mode === 'email') {
        app.get(MailService).sendOtp = jest.fn(async (_email, code) => { latestCode = code; });
        registrationToken = (await register(baseUrl, 'resend-limit@example.invalid')).registrationToken;
      } else {
        const session = await start(context, mode === 'google-link');
        registrationToken = session.registrationToken;
        if (mode === 'google-register') await profile(baseUrl, registrationToken);
        latestCode = session.deliveries[0].code;
        app.get(MailService).sendOtp = jest.fn(async (_email, code) => { latestCode = code; });
      }
      const otp = app.get(OtpService);
      const verify = (code: string) => mode === 'google-link'
        ? otp.verifyGoogleLink(registrationToken, code) : otp.verifyRegistration(registrationToken, code);
      for (let attempt = 0; attempt < 4; attempt++) {
        await expect(verify(latestCode === '000000' ? '111111' : '000000')).rejects.toMatchObject({ status: 401 });
      }
      const where = { tokenHash: tokenHash(registrationToken) };
      await prisma.pendingAuth.update({ where, data: { resendAvailableAt: new Date(0) } });
      const before = await prisma.pendingAuth.findUniqueOrThrow({ where });
      const request = { registrationToken };
      const resend = () => mode === 'google-link'
        ? googlePost(baseUrl, '/auth/google/link/resend', request) : post(baseUrl, '/auth/resend-otp', request);
      expect((await resend()).status).toBe(200);
      const rotated = await prisma.pendingAuth.findUniqueOrThrow({ where });
      expect(rotated.attempts).toBe(4);
      expect(rotated.otpHash).not.toBe(before.otpHash);
      expect(rotated.expiresAt).toEqual(before.expiresAt);
      const fifth = mode === 'google-link'
        ? await googlePost(baseUrl, '/auth/google/link/verify', { ...request, code: latestCode === '000000' ? '111111' : '000000' })
        : await post(baseUrl, '/auth/verify-otp', { ...request, code: latestCode === '000000' ? '111111' : '000000' });
      expect(fifth.status).toBe(410);
      expect((await prisma.pendingAuth.findUniqueOrThrow({ where })).attempts).toBe(5);
      await expect(verify(latestCode)).rejects.toMatchObject({ status: 410 });
      expect((await resend()).status).toBe(410);
      expect((await post(baseUrl, '/auth/registration-status', request)).status).toBe(410);
      expect(await prisma.user.count()).toBe(mode === 'google-link' ? 1 : 0);
      if (mode === 'google-link') expect((await prisma.user.findFirstOrThrow()).googleSub).toBeNull();
    });
  });

  it('creates a Google-only registrant only after OTP with the confirmed profile and server-owned identity', async () => {
    await withOtpTestApp(async (context) => {
      const { prisma, baseUrl } = context;
      const session = await start(context);
      expect(session.deliveries).toHaveLength(0);
      const data = await profile(baseUrl, session.registrationToken);
      expectPublicAuth(data, [session.deliveries[0].code]);
      expect(data.registrationToken).toBe(session.registrationToken);
      expect(data.email).toBe(identity.email);
      expect(await prisma.user.count()).toBe(0);
      expect(session.deliveries).toEqual([{ email: identity.email, code: expect.stringMatching(/^\d{6}$/), purpose: 'REGISTER' }]);
      const status = await post<any>(baseUrl, '/auth/registration-status', { registrationToken: session.registrationToken });
      expect(status.body.data).toMatchObject({ mode: 'register', email: identity.email });
      const request = { registrationToken: session.registrationToken, code: session.deliveries[0].code };
      expect((await post(baseUrl, '/auth/verify-otp', request)).status).toBe(200);
      expect(await prisma.user.findUniqueOrThrow({ where: { email: identity.email } })).toMatchObject({
        googleSub: identity.sub, fullName: 'Confirmed OCOP unit', phone: '0123456789', password: null, verified: true, kind: UserKind.REGISTRANT,
      });
      expect((await post(baseUrl, '/auth/verify-otp', request)).status).toBe(401);
      expect(await prisma.pendingAuth.count()).toBe(0);
      const challenge = await googlePost(baseUrl, '/auth/google/challenge', {});
      const signedIn = await googlePost(baseUrl, '/auth/google', { challengeToken: challenge.body.data.challengeToken, credential: 'verified-google', intent: 'login' });
      expect(signedIn.status).toBe(200);
      expect(signedIn.body.data).toMatchObject({ kind: 'session', user: { email: identity.email, fullName: 'Confirmed OCOP unit', verified: true } });
      const account = await me(baseUrl, signedIn.body.data.accessToken);
      expect(account.status).toBe(200);
      expect(account.body).toMatchObject({ data: { id: signedIn.body.data.user.id, email: identity.email } });
      expectPublicAuth(signedIn.body, [session.deliveries[0].code, 'verified-google']);
      expectPublicAuth(account.body, [session.deliveries[0].code, 'verified-google']);
      expect(await prisma.user.count()).toBe(1);
    });
  });

  it.each([{ fullName: '  ' }, { fullName: 'x'.repeat(256) }, { fullName: 'Valid', phone: '1'.repeat(31) },
    { fullName: 'Valid', email: 'attacker@example.invalid' }, { fullName: 'Valid', googleSub: 'attacker-sub' }])('rejects invalid or browser-owned identity profile fields: %j', async (fields) => {
    await withOtpTestApp(async (context) => {
      const session = await start(context);
      expect((await googlePost(context.baseUrl, '/auth/google/register', { registrationToken: session.registrationToken, ...fields })).status).toBe(400);
      expect(session.deliveries).toHaveLength(0);
      expect(await context.prisma.user.count()).toBe(0);
    });
  });

  it('rejects expired profile tokens and cannot resubmit a profile or use profile/link tokens at registration OTP endpoints', async () => {
    await withOtpTestApp(async (context) => {
      const { prisma, baseUrl } = context;
      const session = await start(context);
      const request = { registrationToken: session.registrationToken };
      expect((await post(baseUrl, '/auth/registration-status', request)).status).toBe(401);
      expect((await post(baseUrl, '/auth/verify-otp', { ...request, code: '123456' })).status).toBe(401);
      await prisma.pendingAuth.update({ where: { tokenHash: tokenHash(session.registrationToken) }, data: { expiresAt: new Date(0) } });
      expect((await googlePost(baseUrl, '/auth/google/register', { ...request, fullName: 'Valid' })).status).toBe(401);
      await prisma.pendingAuth.update({ where: { tokenHash: tokenHash(session.registrationToken) }, data: { expiresAt: new Date(Date.now() + 60_000) } });
      await profile(baseUrl, session.registrationToken);
      expect((await googlePost(baseUrl, '/auth/google/register', { ...request, fullName: 'Replacement' })).status).toBe(401);
      expect((await googlePost(baseUrl, '/auth/google/link/verify', { ...request, code: session.deliveries[0].code })).status).toBe(401);
      expect(await prisma.user.count()).toBe(0);
    });
  });

  it('rejects wrong, expired and attempt-exhausted Google registration OTPs', async () => {
    await withOtpTestApp(async (context) => {
      const { prisma, baseUrl, app } = context;
      const session = await start(context);
      await profile(baseUrl, session.registrationToken);
      const code = session.deliveries[0].code;
      const request = { registrationToken: session.registrationToken };
      for (let attempt = 1; attempt <= 5; attempt++) {
        await expect(app.get(OtpService).verifyRegistration(session.registrationToken, code === '000000' ? '999999' : '000000')).rejects.toThrow('Invalid or expired');
        expect(await prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(session.registrationToken) } })).toMatchObject({ attempts: attempt });
      }
      expect((await post(baseUrl, '/auth/verify-otp', { ...request, code })).status).toBe(410);
      await prisma.pendingAuth.update({ where: { tokenHash: tokenHash(session.registrationToken) }, data: { attempts: 0, otpExpiresAt: new Date(0) } });
      expect((await post(baseUrl, '/auth/verify-otp', { ...request, code })).status).toBe(401);
      expect(await prisma.user.count()).toBe(0);
    });
  });

  it.each(['email', 'sub'] as const)('allows only one simultaneous Google registration for the same %s', async (collision) => {
    await withOtpTestApp(async (context) => {
      const first = await start(context);
      await profile(context.baseUrl, first.registrationToken, 'First unit');
      const second = await start(context, false, { ...identity, sub: collision === 'email' ? 'second-sub' : identity.sub, email: collision === 'sub' ? 'second@example.invalid' : identity.email });
      await profile(context.baseUrl, second.registrationToken, 'Second unit');
      const responses = await Promise.all([first, second].map((session) => post(context.baseUrl, '/auth/verify-otp', { registrationToken: session.registrationToken, code: session.deliveries[0].code })));
      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
      expect(await context.prisma.user.count()).toBe(1);
      expect(await context.prisma.pendingAuth.count()).toBe(1);
    });
  });

  it('reports failed Google registration mail and lets resend recover without creating a user', async () => {
    await withOtpTestApp(async (context) => {
      const session = await start(context);
      context.app.get(MailService).sendOtp = jest.fn().mockRejectedValue(new Error('smtp down'));
      expect((await googlePost(context.baseUrl, '/auth/google/register', { registrationToken: session.registrationToken, fullName: 'Confirmed' })).status).toBe(500);
      expect(await context.prisma.user.count()).toBe(0);
      expect((await post(context.baseUrl, '/auth/resend-otp', { registrationToken: session.registrationToken })).status).toBe(429);
      await context.prisma.pendingAuth.update({ where: { tokenHash: tokenHash(session.registrationToken) }, data: { resendAvailableAt: new Date(0) } });
      let code = '';
      context.app.get(MailService).sendOtp = jest.fn(async (_email, sent) => { code = sent; });
      expect((await post(context.baseUrl, '/auth/resend-otp', { registrationToken: session.registrationToken })).status).toBe(200);
      expect((await post(context.baseUrl, '/auth/verify-otp', { registrationToken: session.registrationToken, code })).status).toBe(200);
    });
  });

  it('links the existing account atomically after OTP and subsequent Google login needs no new mail', async () => {
    await withOtpTestApp(async (context) => {
      const { prisma, baseUrl, app } = context;
      const session = await start(context, true);
      const request = { registrationToken: session.registrationToken };
      const code = session.deliveries[0].code;
      const status = await post<any>(baseUrl, '/auth/registration-status', request);
      expect(status.body.data).toMatchObject({ mode: 'google-link', email: identity.email });
      expect((await post(baseUrl, '/auth/verify-otp', { ...request, code })).status).toBe(401);
      expect((await post(baseUrl, '/auth/resend-otp', request)).status).toBe(401);
      expect((await googlePost(baseUrl, '/auth/google/link/verify', { ...request, code: code === '000000' ? '999999' : '000000' })).status).toBe(401);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: session.user!.id } })).googleSub).toBeNull();
      const responses = await Promise.all([1, 2].map(() => googlePost(baseUrl, '/auth/google/link/verify', { ...request, code })));
      expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
      const success = responses.find((response) => response.status === 200)!;
      expectPublicAuth(success.body, [code, currentPassword, session.user!.password!]);
      expect(success.body.data).toMatchObject({ kind: 'session', user: { id: session.user!.id, kind: 'STAFF' } });
      expect(success.body.data.user.staffPermissions).toEqual(expect.arrayContaining(['ADMIN_VIEW', 'USER_MANAGE']));
      expect((await me(baseUrl, success.body.data.accessToken)).status).toBe(200);
      expect(await prisma.user.findUniqueOrThrow({ where: { id: session.user!.id } })).toMatchObject({
        googleSub: identity.sub, password: session.user!.password, fullName: session.user!.fullName, tokenVersion: session.user!.tokenVersion,
      });
      const challenge = await googlePost(baseUrl, '/auth/google/challenge', {});
      const login = await googlePost(baseUrl, '/auth/google', { challengeToken: challenge.body.data.challengeToken, credential: 'verified-google', intent: 'login' });
      expect(login.body.data).toMatchObject({ kind: 'session', user: { id: session.user!.id } });
      expect(login.status).toBe(200);
      expectPublicAuth(login.body, [code, currentPassword, session.user!.password!, 'verified-google']);
      const account = await me(baseUrl, login.body.data.accessToken);
      expect(account.status).toBe(200);
      expect(account.body).toMatchObject({ data: { id: session.user!.id, email: identity.email } });
      expectPublicAuth(account.body, [code, currentPassword, session.user!.password!]);
      expect(await prisma.user.count()).toBe(1);
      expect(session.deliveries).toHaveLength(1);
      expect(await prisma.pendingAuth.count()).toBe(0);
    });
  });

  it.each([{ verified: false }, { isActive: false }, { email: 'changed@example.invalid' }, { googleSub: 'different-google-sub' }])('rejects a changed link target without JWT or rebinding: %j', async (change) => {
    await withOtpTestApp(async (context) => {
      const session = await start(context, true);
      const before = await context.prisma.user.update({ where: { id: session.user!.id }, data: change });
      const response = await googlePost(context.baseUrl, '/auth/google/link/verify', { registrationToken: session.registrationToken, code: session.deliveries[0].code });
      expect(response.status).toBe(401);
      expect(response.body).not.toHaveProperty('data.accessToken');
      expect(await context.prisma.user.findUniqueOrThrow({ where: { id: session.user!.id } })).toEqual(before);
    });
  });

  it('never rebinds a Google subject claimed by another user while the OTP is pending', async () => {
    await withOtpTestApp(async (context) => {
      const session = await start(context, true);
      const owner = await createUser(context.prisma, 'subject-owner@example.invalid');
      const before = await context.prisma.user.update({ where: { id: owner.id }, data: { googleSub: identity.sub } });
      const response = await googlePost(context.baseUrl, '/auth/google/link/verify', { registrationToken: session.registrationToken, code: session.deliveries[0].code });
      expect(response.status).toBe(409);
      expect(response.body).not.toHaveProperty('data.accessToken');
      expect(await context.prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).toEqual(before);
      expect((await context.prisma.user.findUniqueOrThrow({ where: { id: session.user!.id } })).googleSub).toBeNull();
    });
  });

  it('limits link OTP resends, rotates the old code on SMTP failure, and caps expiry to the session', async () => {
    await withOtpTestApp(async (context) => {
      const { prisma, app, baseUrl } = context;
      const session = await start(context, true);
      const request = { registrationToken: session.registrationToken };
      const oldCode = session.deliveries[0].code;
      expect((await googlePost(baseUrl, '/auth/google/link/resend', request)).status).toBe(429);
      const expiresAt = new Date(Date.now() + 90_000);
      await prisma.pendingAuth.update({ where: { tokenHash: tokenHash(session.registrationToken) }, data: { resendAvailableAt: new Date(0), expiresAt } });
      app.get(MailService).sendOtp = jest.fn().mockRejectedValue(new Error('smtp down'));
      expect((await googlePost(baseUrl, '/auth/google/link/resend', request)).status).toBe(500);
      expect((await googlePost(baseUrl, '/auth/google/link/verify', { ...request, code: oldCode })).status).toBe(401);
      const pending = await prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(session.registrationToken) } });
      expect(pending.otpExpiresAt).toEqual(expiresAt);
      await prisma.pendingAuth.update({ where: { id: pending.id }, data: { resendAvailableAt: new Date(0) } });
      let code = '';
      app.get(MailService).sendOtp = jest.fn(async (email, sent, purpose) => { expect(email).toBe(identity.email); expect(purpose).toBe('GOOGLE_LINK'); code = sent; });
      const results = await Promise.all([1, 2].map(() => googlePost(baseUrl, '/auth/google/link/resend', request)));
      expect(results.map((result) => result.status).sort()).toEqual([200, 429]);
      expect((await googlePost(baseUrl, '/auth/google/link/verify', { ...request, code })).status).toBe(200);
    });
  });

  it('rejects expired and exhausted link OTPs and expired sessions', async () => {
    await withOtpTestApp(async (context) => {
      const session = await start(context, true);
      const request = { registrationToken: session.registrationToken, code: session.deliveries[0].code };
      for (const change of [{ otpExpiresAt: new Date(0) }, { otpExpiresAt: new Date(Date.now() + 60_000), attempts: 5 }, { attempts: 0, expiresAt: new Date(0) }]) {
        await context.prisma.pendingAuth.update({ where: { tokenHash: tokenHash(session.registrationToken) }, data: change });
        expect((await googlePost(context.baseUrl, '/auth/google/link/verify', request)).status).toBe('attempts' in change && change.attempts === 5 ? 410 : 401);
      }
      expect((await googlePost(context.baseUrl, '/auth/google/link/resend', request)).status).toBe(400);
      expect((await googlePost(context.baseUrl, '/auth/google/link/resend', { registrationToken: session.registrationToken })).status).toBe(401);
      expect((await post(context.baseUrl, '/auth/registration-status', { registrationToken: session.registrationToken })).status).toBe(401);
      expect((await context.prisma.user.findUniqueOrThrow({ where: { id: session.user!.id } })).googleSub).toBeNull();
    });
  });

  it('persists five wrong link attempts and then rejects the correct code', async () => {
    await withOtpTestApp(async (context) => {
      const session = await start(context, true);
      const code = session.deliveries[0].code;
      for (let attempt = 1; attempt <= 5; attempt++) {
        const response = await googlePost(context.baseUrl, '/auth/google/link/verify', { registrationToken: session.registrationToken, code: code === '000000' ? '999999' : '000000' });
        expect(response.status).toBe(attempt === 5 ? 410 : 401);
        expect(await context.prisma.pendingAuth.findUniqueOrThrow({ where: { tokenHash: tokenHash(session.registrationToken) } })).toMatchObject({ attempts: attempt });
      }
      // Exercise the persisted limit after the separate HTTP attempt throttle is exhausted.
      await expect(context.app.get(OtpService).verifyGoogleLink(session.registrationToken, code)).rejects.toThrow('Invalid or expired');
      expect((await context.prisma.user.findUniqueOrThrow({ where: { id: session.user!.id } })).googleSub).toBeNull();
    });
  });

  it('does not transfer an OTP link to a replacement account with the same email', async () => {
    await withOtpTestApp(async (context) => {
      const session = await start(context, true);
      await context.prisma.user.delete({ where: { id: session.user!.id } });
      const replacement = await createUser(context.prisma, identity.email);
      const response = await googlePost(context.baseUrl, '/auth/google/link/verify', { registrationToken: session.registrationToken, code: session.deliveries[0].code });
      expect(response.status).toBe(401);
      expect(response.body).not.toHaveProperty('data.accessToken');
      expect(await context.prisma.user.findUniqueOrThrow({ where: { id: replacement.id } })).toEqual(replacement);
    });
  });

  it('allows only one concurrent link of a subject to different accounts', async () => {
    await withOtpTestApp(async (context) => {
      const first = await start(context, true);
      const second = await start(context, true, { ...identity, email: 'second-link@example.invalid' });
      const responses = await Promise.all([first, second].map((session) => googlePost(context.baseUrl, '/auth/google/link/verify', { registrationToken: session.registrationToken, code: session.deliveries[0].code })));
      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
      expect(await context.prisma.user.count({ where: { googleSub: identity.sub } })).toBe(1);
      expect(await context.prisma.user.count({ where: { googleSub: null } })).toBe(1);
      expect(await context.prisma.pendingAuth.count()).toBe(1);
      expect(responses.find((response) => response.status === 409)!.body).not.toHaveProperty('data.accessToken');
    });
  });

  it('consumes a Google profile once and serializes repeated registration verification', async () => {
    await withOtpTestApp(async (context) => {
      const session = await start(context);
      const profiles = await Promise.all(['First', 'Second'].map((fullName) => googlePost(context.baseUrl, '/auth/google/register', { registrationToken: session.registrationToken, fullName })));
      expect(profiles.map((response) => response.status).sort()).toEqual([200, 401]);
      expect(session.deliveries).toHaveLength(1);
      const responses = await Promise.all([1, 2].map(() => post(context.baseUrl, '/auth/verify-otp', { registrationToken: session.registrationToken, code: session.deliveries[0].code })));
      expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
      expect(await context.prisma.user.count()).toBe(1);
      expect(await context.prisma.pendingAuth.count()).toBe(0);
    });
  });

  it.each(['/auth/google/register', '/auth/google/link/verify', '/auth/google/link/resend'])('requires an allowed Origin for %s', async (path) => {
    await withOtpTestApp(async (context) => {
      const body = path.endsWith('/register') ? { registrationToken: 'unknown', fullName: 'Valid' }
        : path.endsWith('/verify') ? { registrationToken: 'unknown', code: '123456' } : { registrationToken: 'unknown' };
      expect((await googlePost(context.baseUrl, path, body, '')).status).toBe(403);
      expect((await googlePost(context.baseUrl, path, body, 'https://attacker.invalid')).status).toBe(403);
      expect(await context.prisma.user.count()).toBe(0);
    });
  });

  it('rolls back linking and issues no JWT when pending consumption fails', async () => {
    await withOtpTestApp(async (context) => {
      const { prisma, app, baseUrl } = context;
      const session = await start(context, true);
      const sign = jest.spyOn(app.get(JwtService), 'signAsync');
      await prisma.$executeRaw(Prisma.sql`CREATE FUNCTION ${databaseObject('reject_link_delete')}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test link delete failure'; END; $$`);
      await prisma.$executeRaw(Prisma.sql`CREATE TRIGGER reject_link_delete BEFORE DELETE ON ${databaseObject('pending_auth')} FOR EACH ROW EXECUTE FUNCTION ${databaseObject('reject_link_delete')}()`);
      try {
        const response = await googlePost(baseUrl, '/auth/google/link/verify', { registrationToken: session.registrationToken, code: session.deliveries[0].code });
        expect(response.status).toBe(500);
        expect(response.body).not.toHaveProperty('data.accessToken');
        expect(sign).not.toHaveBeenCalled();
        expect(await prisma.user.findUniqueOrThrow({ where: { id: session.user!.id } })).toEqual(session.user);
        expect(await prisma.pendingAuth.count()).toBe(1);
      } finally {
        await prisma.$executeRaw(Prisma.sql`DROP TRIGGER reject_link_delete ON ${databaseObject('pending_auth')}`);
        await prisma.$executeRaw(Prisma.sql`DROP FUNCTION ${databaseObject('reject_link_delete')}()`);
      }
    });
  });
});

describe('registration OTP disabled by default (AUTH_REGISTRATION_OTP_REQUIRED=false)', () => {
  it.each([undefined, false])(
    'creates verified registrant directly on email and Google registration without OTP or mail (otpFlag=%s)',
    async (otpFlag) => {
      await withTestApp(
        async ({ app, prisma, baseUrl }) => {
          const mail = jest.fn().mockResolvedValue(undefined);
          app.get(MailService).sendOtp = mail;

          const email = `direct-${randomUUID()}@example.invalid`;
          const regRes = await post<{ email: string; registered: boolean; message: string }>(
            baseUrl,
            '/auth/register',
            {
              email,
              password: 'DirectPassword1!',
              fullName: 'HTX Trực Tiếp',
              phone: '0912345678',
            },
          );
          expect(regRes.status).toBe(200);
          expect(regRes.body.data).toEqual({
            email,
            registered: true,
            message: 'Registration completed',
          });
          expect(mail).not.toHaveBeenCalled();
          expect(await prisma.pendingAuth.count()).toBe(0);
          const created = await prisma.user.findUniqueOrThrow({ where: { email } });
          expect(created).toMatchObject({
            email,
            fullName: 'HTX Trực Tiếp',
            phone: '0912345678',
            kind: UserKind.REGISTRANT,
            verified: true,
            isActive: true,
          });
          const token = await login(baseUrl, email, 'DirectPassword1!');
          expect((await me(baseUrl, token)).status).toBe(200);

          // Existing unverified legacy user cannot re-trigger OTP on /auth/register; receives 409
          const legacyEmail = `legacy-blocked-${randomUUID()}@example.invalid`;
          const legacyHash = await bcrypt.hash(currentPassword, 4);
          await prisma.user.create({
            data: {
              email: legacyEmail,
              password: legacyHash,
              fullName: 'Legacy User',
              kind: UserKind.REGISTRANT,
              verified: false,
              isActive: true,
            },
          });
          const dupRes = await post(baseUrl, '/auth/register', {
            email: legacyEmail,
            password: 'ReplacementPassword1!',
            fullName: 'Overwrite',
          });
          expect(dupRes.status).toBe(409);
          expect(mail).not.toHaveBeenCalled();
          expect(await prisma.pendingAuth.count()).toBe(0);
          expect((await prisma.user.findUniqueOrThrow({ where: { email: legacyEmail } })).password).toBe(legacyHash);

          // Direct Google registration creates verified account without OTP or mail
          const googleIdentity = {
            sub: `google-direct-${randomUUID()}`,
            email: `google-direct-${randomUUID()}@example.invalid`,
            suggestedName: 'Google Unit',
            authoritative: false,
          };
          app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue(googleIdentity);
          const challenge = await googlePost(baseUrl, '/auth/google/challenge', {});
          expect(challenge.status).toBe(200);
          const startRes = await googlePost(baseUrl, '/auth/google', {
            challengeToken: challenge.body.data.challengeToken,
            credential: 'verified-google',
            intent: 'register',
          });
          expect(startRes.status).toBe(200);
          expect(startRes.body.data).toMatchObject({
            kind: 'profile',
            email: googleIdentity.email,
            suggestedName: 'Google Unit',
          });
          const finishRes = await googlePost(baseUrl, '/auth/google/register', {
            registrationToken: startRes.body.data.registrationToken,
            fullName: 'HTX Google Trực Tiếp',
            phone: '0987654321',
          });
          expect(finishRes.status).toBe(200);
          expect(finishRes.body.data).toEqual({
            email: googleIdentity.email,
            registered: true,
            message: 'Registration completed',
          });
          expect(mail).not.toHaveBeenCalled();
          expect(await prisma.pendingAuth.count()).toBe(0);
          const googleUser = await prisma.user.findUniqueOrThrow({ where: { email: googleIdentity.email } });
          expect(googleUser).toMatchObject({
            googleSub: googleIdentity.sub,
            fullName: 'HTX Google Trực Tiếp',
            phone: '0987654321',
            password: null,
            kind: UserKind.REGISTRANT,
            verified: true,
          });
          const loginChallenge = await googlePost(baseUrl, '/auth/google/challenge', {});
          const googleLogin = await googlePost(baseUrl, '/auth/google', {
            challengeToken: loginChallenge.body.data.challengeToken,
            credential: 'verified-google',
            intent: 'login',
          });
          expect(googleLogin.status).toBe(200);
          expect(googleLogin.body.data).toMatchObject({
            kind: 'session',
            user: { id: googleUser.id, verified: true },
          });
        },
        otpFlag === undefined ? {} : { registrationOtpRequired: otpFlag },
      );
    },
  );

  it('returns 503 Service Unavailable for all 7 registration and link OTP endpoints without creating records or sending mail', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const mail = jest.fn().mockResolvedValue(undefined);
      app.get(MailService).sendOtp = mail;
      const legacyEmail = `unverified-${randomUUID()}@example.invalid`;
      await prisma.user.create({
        data: {
          email: legacyEmail,
          password: await bcrypt.hash(currentPassword, 4),
          fullName: 'Unverified Legacy',
          kind: UserKind.REGISTRANT,
          verified: false,
          isActive: true,
        },
      });

      const endpoints: Array<[string, object, boolean]> = [
        ['/auth/verify-otp', { registrationToken: 'tok', code: '123456' }, false],
        ['/auth/resend-otp', { registrationToken: 'tok' }, false],
        ['/auth/registration-status', { registrationToken: 'tok' }, false],
        ['/auth/legacy-registration/verify', { email: legacyEmail, code: '123456' }, false],
        ['/auth/legacy-registration/resend', { email: legacyEmail }, false],
        ['/auth/google/link/verify', { registrationToken: 'tok', code: '123456' }, true],
        ['/auth/google/link/resend', { registrationToken: 'tok' }, true],
      ];

      for (const [path, body, isGoogle] of endpoints) {
        const res = isGoogle
          ? await googlePost(baseUrl, path, body)
          : await post(baseUrl, path, body);
        expect(res.status).toBe(503);
        expect((res.body as { message?: string }).message).toBe(
          'Registration OTP verification is currently disabled',
        );
      }
      // Disallowed Origin still returns 403 on Google endpoints
      expect(
        (await googlePost(baseUrl, '/auth/google/link/verify', { registrationToken: 'tok', code: '123456' }, 'https://evil.invalid')).status,
      ).toBe(403);
      expect(mail).not.toHaveBeenCalled();
      expect(await prisma.pendingAuth.count()).toBe(0);
      expect(await prisma.otpCode.count()).toBe(0);
    });
  });

  it('blocks non-authoritative custom-domain Google linking with 409 while still auto-linking Gmail and Google Workspace', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const mail = jest.fn().mockResolvedValue(undefined);
      app.get(MailService).sendOtp = mail;

      const customUser = await createUser(prisma, 'member@custom-domain.invalid', 'ADMIN');
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue({
        sub: 'custom-google-sub',
        email: customUser.email,
        suggestedName: 'Custom User',
        authoritative: false,
      });
      const customChallenge = await googlePost(baseUrl, '/auth/google/challenge', {});
      const customRes = await googlePost(baseUrl, '/auth/google', {
        challengeToken: customChallenge.body.data.challengeToken,
        credential: 'custom-credential',
        intent: 'login',
      });
      expect(customRes.status).toBe(409);
      expect(customRes.body.message).toBe(
        'Automatic Google sign-in linking is not available for this email domain; sign in with email and password',
      );
      expect(customRes.body).not.toHaveProperty('data.accessToken');
      expect(customRes.body).not.toHaveProperty('data.registrationToken');
      expect((await prisma.user.findUniqueOrThrow({ where: { id: customUser.id } })).googleSub).toBeNull();
      expect(await prisma.pendingAuth.count()).toBe(0);
      expect(mail).not.toHaveBeenCalled();

      // Workspace domain (authoritative: true) and @gmail.com still auto-link and issue session
      const workspaceUser = await createUser(prisma, 'staff@workspace-coop.vn', 'ADMIN');
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue({
        sub: 'workspace-google-sub',
        email: workspaceUser.email,
        suggestedName: 'Workspace User',
        authoritative: true,
      });
      const wsChallenge = await googlePost(baseUrl, '/auth/google/challenge', {});
      const wsRes = await googlePost(baseUrl, '/auth/google', {
        challengeToken: wsChallenge.body.data.challengeToken,
        credential: 'ws-credential',
        intent: 'login',
      });
      expect(wsRes.status).toBe(200);
      expect(wsRes.body.data).toMatchObject({
        kind: 'session',
        user: { id: workspaceUser.id, email: workspaceUser.email },
      });
      expect((await prisma.user.findUniqueOrThrow({ where: { id: workspaceUser.id } })).googleSub).toBe('workspace-google-sub');
      expect(await prisma.pendingAuth.count()).toBe(0);
      expect(mail).not.toHaveBeenCalled();
    });
  });

  it('keeps forgot-password, reset-password, verified login guard, and Google-only change-password guidance working', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const deliveries: Array<{ email: string; code: string; purpose: string }> = [];
      app.get(MailService).sendOtp = jest.fn(async (email, code, purpose) => {
        deliveries.push({ email, code, purpose });
      });

      // Unverified account remains blocked on login
      const unverifiedEmail = `unverified-login-${randomUUID()}@example.invalid`;
      await prisma.user.create({
        data: {
          email: unverifiedEmail,
          password: await bcrypt.hash(currentPassword, 4),
          fullName: 'Unverified User',
          kind: UserKind.REGISTRANT,
          verified: false,
          isActive: true,
        },
      });
      expect((await post(baseUrl, '/auth/login', { email: unverifiedEmail, password: currentPassword })).status).toBe(401);

      // Google-only user still gets forgot-password guidance on change-password, and can reset password via SMTP OTP
      const googleOnlyUser = await prisma.user.create({
        data: {
          email: `google-only-${randomUUID()}@example.invalid`,
          password: null,
          googleSub: `google-sub-${randomUUID()}`,
          fullName: 'Google Only',
          kind: UserKind.REGISTRANT,
          verified: true,
          isActive: true,
        },
      });
      app.get(GoogleIdentityService).verify = jest.fn().mockResolvedValue({
        sub: googleOnlyUser.googleSub,
        email: googleOnlyUser.email,
        suggestedName: 'Google Only',
        authoritative: true,
      });
      const ch = await googlePost(baseUrl, '/auth/google/challenge', {});
      const gSession = await googlePost(baseUrl, '/auth/google', {
        challengeToken: ch.body.data.challengeToken,
        credential: 'cred',
        intent: 'login',
      });
      expect(gSession.status).toBe(200);
      const token = gSession.body.data.accessToken as string;

      const changeRes = await apiRequest<{ message: string }>(baseUrl, '/auth/change-password', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword: nextPassword }),
      });
      expect(changeRes.status).toBe(400);
      expect(changeRes.body.message).toBe('Use forgot password to set an application password');

      const forgotRes = await post(baseUrl, '/auth/forgot-password', { email: googleOnlyUser.email });
      expect(forgotRes.status).toBe(200);
      expect(deliveries).toEqual([
        { email: googleOnlyUser.email, code: expect.stringMatching(/^\d{6}$/), purpose: 'RESET_PASSWORD' },
      ]);
      const resetRes = await post(baseUrl, '/auth/reset-password', {
        email: googleOnlyUser.email,
        code: deliveries[0].code,
        newPassword: nextPassword,
      });
      expect(resetRes.status).toBe(200);
      expect((await me(baseUrl, token)).status).toBe(401);
      const newToken = await login(baseUrl, googleOnlyUser.email, nextPassword);
      expect((await me(baseUrl, newToken)).status).toBe(200);
    });
  });
});
