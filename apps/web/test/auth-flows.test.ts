import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { USER_KIND } from '@ocop/shared';
import { GOOGLE_RESULT_KIND, REGISTRATION_VERIFICATION_MODE } from '../src/constants/auth';
import { HTTP_STATUS } from '../src/constants/http-status';
import { ApiError } from '../src/lib/api-error';
import { validatePasswordBytes } from '../src/lib/auth';
import {
  computeOtpResendSecondsLeft,
  createGoogleCredentialHandler,
  isPendingOtpExpired,
  isPendingSessionExpired,
  isRegistrationOtpRequired,
  mapGoogleExchangeError,
  resendOtpFlow,
  resolveGoogleResultFlow,
  submitGoogleProfileFlow,
  submitRegistrationFlow,
  submitVerifyOtpFlow,
  validateLoginForm,
  validateRegisterForm,
} from '../src/lib/auth-flows';
import type {
  PendingRegistration,
  RegistrationResponse,
  Session,
  SessionUser,
} from '../src/types/auth';

function makeUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: 'user-1',
    email: 'owner@example.invalid',
    fullName: 'Chủ thể OCOP',
    phone: null,
    kind: USER_KIND.REGISTRANT,
    roles: [],
    verified: true,
    staffPermissions: [],
    organizationUnitId: null,
    organizationUnit: null,
    ...overrides,
  };
}

function makePending(overrides: Partial<PendingRegistration> = {}): PendingRegistration {
  return {
    registrationToken: 'opaque-registration',
    email: 'owner@example.invalid',
    expiresAt: '2099-01-01T00:15:00.000Z',
    otpExpiresAt: '2099-01-01T00:05:00.000Z',
    resendAvailableAt: '2099-01-01T00:01:00.000Z',
    mode: REGISTRATION_VERIFICATION_MODE.REGISTER,
    ...overrides,
  };
}

function makeStorageDeps() {
  let pending: PendingRegistration | null = null;
  let session: Session | null = null;
  return {
    getPending: () => pending,
    getSession: () => session,
    clearPendingEmail: () => {
      pending = null;
    },
    writePendingEmail: (next: PendingRegistration) => {
      pending = next;
    },
    setSession: (next: Session) => {
      session = next;
    },
  };
}

describe('auth-flows (#98)', () => {
  describe('submitRegistrationFlow', () => {
    it('clears previous pending session before validation/API so failed registration B never reopens session A', async () => {
      const store = makeStorageDeps();
      const previousPending = makePending({ registrationToken: 'session-a' });
      store.writePendingEmail(previousPending);

      let pendingDuringRegisterCall: PendingRegistration | null = previousPending;
      const outcome = await submitRegistrationFlow(
        {
          fullName: 'Second',
          email: ' Second@Example.Invalid ',
          phone: '   ',
          password: 'ValidPassword1!',
        },
        {
          clearPendingEmail: store.clearPendingEmail,
          writePendingEmail: store.writePendingEmail,
          validatePasswordBytes,
          register: async (body) => {
            pendingDuringRegisterCall = store.getPending();
            assert.deepEqual(body, {
              email: 'second@example.invalid',
              fullName: 'Second',
              phone: undefined,
              password: 'ValidPassword1!',
            });
            throw new ApiError('Registration failed', 500);
          },
        },
      );

      assert.equal(pendingDuringRegisterCall, null);
      assert.equal(store.getPending(), null);
      assert.deepEqual(outcome, { ok: false, error: 'Registration failed' });
    });

    it('clears pending session when password exceeds 72 UTF-8 bytes and maps 409 Conflict', async () => {
      const store = makeStorageDeps();
      store.writePendingEmail(makePending());
      const passwordTooLongOutcome = await submitRegistrationFlow(
        {
          fullName: 'Test',
          email: 'a@example.invalid',
          phone: '',
          password: 'Đ'.repeat(37),
        },
        {
          clearPendingEmail: store.clearPendingEmail,
          writePendingEmail: store.writePendingEmail,
          validatePasswordBytes,
          register: async () => {
            throw new Error('must not be called');
          },
        },
      );
      assert.equal(store.getPending(), null);
      assert.equal(passwordTooLongOutcome.ok, false);
      if (!passwordTooLongOutcome.ok) {
        assert.match(passwordTooLongOutcome.error, /72 byte UTF-8/);
      }

      const conflictOutcome = await submitRegistrationFlow(
        {
          fullName: 'Test',
          email: 'a@example.invalid',
          phone: '0912345678',
          password: 'ValidPassword1!',
        },
        {
          clearPendingEmail: store.clearPendingEmail,
          writePendingEmail: store.writePendingEmail,
          validatePasswordBytes,
          register: async () => {
            throw new ApiError('Duplicate', HTTP_STATUS.CONFLICT);
          },
        },
      );
      assert.deepEqual(conflictOutcome, {
        ok: false,
        error: 'Email này đã được dùng. Vui lòng đăng nhập.',
      });
    });

    it('branches legacy pending response vs new registration token', async () => {
      const store = makeStorageDeps();
      const legacyOutcome = await submitRegistrationFlow(
        {
          fullName: 'Legacy User',
          email: 'legacy@example.invalid',
          phone: '',
          password: 'ValidPassword1!',
        },
        {
          clearPendingEmail: store.clearPendingEmail,
          writePendingEmail: store.writePendingEmail,
          validatePasswordBytes,
          register: async () => ({
            data: {
              email: 'legacy@example.invalid',
              legacyPending: true,
              message: 'Resent',
            },
          }),
        },
      );
      assert.equal(store.getPending(), null);
      assert.deepEqual(legacyOutcome, {
        ok: true,
        navigateTo: '/verify-otp',
        search: { legacy: true },
        toastMessage: 'Tài khoản chưa xác thực — đã gửi lại mã OTP tới email.',
      });

      const registrationData: RegistrationResponse = {
        registrationToken: 'new-token',
        email: 'owner@example.invalid',
        expiresAt: '2099-01-01T00:15:00.000Z',
        otpExpiresAt: '2099-01-01T00:05:00.000Z',
        resendAvailableAt: '2099-01-01T00:01:00.000Z',
      };
      const newOutcome = await submitRegistrationFlow(
        {
          fullName: 'New User',
          email: 'owner@example.invalid',
          phone: '0912345678',
          password: 'ValidPassword1!',
        },
        {
          clearPendingEmail: store.clearPendingEmail,
          writePendingEmail: store.writePendingEmail,
          validatePasswordBytes,
          register: async () => ({ data: registrationData }),
        },
      );
      assert.deepEqual(store.getPending(), {
        ...registrationData,
        mode: REGISTRATION_VERIFICATION_MODE.REGISTER,
      });
      assert.deepEqual(newOutcome, {
        ok: true,
        navigateTo: '/verify-otp',
        search: {},
        toastMessage: 'Đã gửi mã OTP xác thực tới email.',
      });
    });

    it('navigates directly to /login without pending storage when OTP is disabled', async () => {
      const store = makeStorageDeps();
      store.writePendingEmail(makePending());
      const outcome = await submitRegistrationFlow(
        {
          fullName: 'Direct User',
          email: 'direct@example.invalid',
          phone: '0912345678',
          password: 'ValidPassword1!',
        },
        {
          clearPendingEmail: store.clearPendingEmail,
          writePendingEmail: store.writePendingEmail,
          validatePasswordBytes,
          register: async () => ({
            data: {
              email: 'direct@example.invalid',
              registered: true,
              message: 'Registration completed',
            },
          }),
        },
      );
      assert.equal(store.getPending(), null);
      assert.deepEqual(outcome, {
        ok: true,
        navigateTo: '/login',
        toastMessage: 'Đăng ký thành công. Vui lòng đăng nhập.',
      });
    });

    it('validates login and register fields for empty, invalid format, length, and UTF-8 bytes', () => {
      assert.deepEqual(validateLoginForm({ email: '   ', password: '' }), {
        email: 'Vui lòng nhập email.',
        password: 'Vui lòng nhập mật khẩu.',
      });
      assert.deepEqual(validateLoginForm({ email: 'not-an-email', password: 'a'.repeat(73) }), {
        email: 'Vui lòng nhập địa chỉ email hợp lệ.',
        password: 'Mật khẩu tối đa 72 ký tự.',
      });
      assert.deepEqual(validateLoginForm({ email: ' user@example.vn ', password: 'secret' }), {});

      assert.deepEqual(
        validateRegisterForm({
          fullName: '   ',
          email: 'bad@',
          phone: '0912abc',
          password: 'short',
        }),
        {
          fullName: 'Vui lòng nhập tên người đăng ký hoặc đơn vị.',
          email: 'Vui lòng nhập địa chỉ email hợp lệ.',
          phone: 'Số điện thoại chứa ký tự không hợp lệ.',
          password: 'Mật khẩu phải có ít nhất 8 ký tự.',
        },
      );
      const utf8Errors = validateRegisterForm({
        fullName: 'HTX A',
        email: 'a@example.vn',
        phone: '+84 912-345.678',
        password: 'Đ'.repeat(37),
      });
      assert.match(utf8Errors.password ?? '', /72 byte UTF-8/);
      assert.deepEqual(
        validateRegisterForm({
          fullName: 'HTX A',
          email: 'a@example.vn',
          phone: '',
          password: 'ValidPassword1!',
        }),
        {},
      );
    });
  });

  describe('resolveGoogleResultFlow & submitGoogleProfileFlow', () => {
    it('handles session, profile, and link_otp branches', () => {
      const store = makeStorageDeps();
      store.writePendingEmail(makePending());
      const user = makeUser();

      const sessionOutcome = resolveGoogleResultFlow(
        {
          kind: GOOGLE_RESULT_KIND.SESSION,
          accessToken: 'google-jwt',
          user,
          expiresIn: 3600,
        },
        {
          ...store,
          homeFor: () => '/my/products',
        },
      );
      assert.equal(store.getPending(), null);
      assert.deepEqual(store.getSession(), { accessToken: 'google-jwt', user });
      assert.deepEqual(sessionOutcome, { kind: 'navigate', to: '/my/products' });

      const profileResult = {
        kind: GOOGLE_RESULT_KIND.PROFILE,
        registrationToken: 'profile-token',
        email: 'owner@example.invalid',
        suggestedName: 'Suggested Name',
      } as const;
      const profileOutcome = resolveGoogleResultFlow(profileResult, {
        ...store,
        homeFor: () => '/my/products',
      });
      assert.equal(store.getPending(), null);
      assert.deepEqual(profileOutcome, {
        kind: 'profile',
        profile: profileResult,
        suggestedName: 'Suggested Name',
      });

      const linkOutcome = resolveGoogleResultFlow(
        {
          kind: GOOGLE_RESULT_KIND.LINK_OTP,
          registrationToken: 'link-token',
          email: 'owner@example.invalid',
          expiresAt: '2099-01-01T00:15:00.000Z',
          otpExpiresAt: '2099-01-01T00:05:00.000Z',
          resendAvailableAt: '2099-01-01T00:01:00.000Z',
        },
        {
          ...store,
          homeFor: () => '/my/products',
        },
      );
      assert.deepEqual(store.getPending(), {
        registrationToken: 'link-token',
        email: 'owner@example.invalid',
        expiresAt: '2099-01-01T00:15:00.000Z',
        otpExpiresAt: '2099-01-01T00:05:00.000Z',
        resendAvailableAt: '2099-01-01T00:01:00.000Z',
        mode: REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK,
      });
      assert.deepEqual(linkOutcome, { kind: 'navigate', to: '/verify-otp', search: {} });
    });

    it('submits Google profile and ignores late responses or errors after unmount abort', async () => {
      const store = makeStorageDeps();
      const profile = {
        kind: GOOGLE_RESULT_KIND.PROFILE,
        registrationToken: 'profile-ui',
        email: 'owner@example.invalid',
        suggestedName: 'Suggested',
      } as const;
      const registrationData: RegistrationResponse = {
        registrationToken: 'otp-from-google',
        email: 'owner@example.invalid',
        expiresAt: '2099-01-01T00:15:00.000Z',
        otpExpiresAt: '2099-01-01T00:05:00.000Z',
        resendAvailableAt: '2099-01-01T00:01:00.000Z',
      };

      const activeController = new AbortController();
      const blankName = await submitGoogleProfileFlow(
        profile,
        { fullName: '   ', phone: '' },
        activeController.signal,
        {
          writePendingEmail: store.writePendingEmail,
          googleRegister: async () => {
            throw new Error('must not be called');
          },
        },
      );
      assert.deepEqual(blankName, { kind: 'error', error: 'Nhập tên người đăng ký hoặc đơn vị.' });

      const conflict = await submitGoogleProfileFlow(
        profile,
        { fullName: 'Confirmed', phone: '' },
        activeController.signal,
        {
          writePendingEmail: store.writePendingEmail,
          googleRegister: async () => {
            throw new ApiError('Conflict', HTTP_STATUS.CONFLICT);
          },
        },
      );
      assert.deepEqual(conflict, {
        kind: 'error',
        error: 'Tài khoản Google hoặc email này đã được dùng. Vui lòng đăng nhập.',
      });

      const validOutcome = await submitGoogleProfileFlow(
        profile,
        { fullName: ' Confirmed ', phone: '0912345678' },
        activeController.signal,
        {
          writePendingEmail: store.writePendingEmail,
          googleRegister: async (body) => {
            assert.deepEqual(body, {
              registrationToken: 'profile-ui',
              fullName: 'Confirmed',
              phone: '0912345678',
            });
            return { data: registrationData };
          },
        },
      );
      assert.deepEqual(validOutcome, { kind: 'navigate', to: '/verify-otp', search: {} });
      assert.deepEqual(store.getPending(), {
        ...registrationData,
        mode: REGISTRATION_VERIFICATION_MODE.REGISTER,
      });

      const directGoogleOutcome = await submitGoogleProfileFlow(
        profile,
        { fullName: 'Confirmed Direct', phone: '' },
        activeController.signal,
        {
          clearPendingEmail: store.clearPendingEmail,
          writePendingEmail: store.writePendingEmail,
          googleRegister: async () => ({
            data: {
              email: 'owner@example.invalid',
              registered: true,
              message: 'Registration completed',
            },
          }),
        },
      );
      assert.equal(store.getPending(), null);
      assert.deepEqual(directGoogleOutcome, {
        kind: 'navigate',
        to: '/login',
        toastMessage: 'Đăng ký thành công. Vui lòng đăng nhập.',
      });

      // Simulate unmount while googleRegister is in flight: must keep newer OTP session and not navigate.
      const newerSession = makePending({ registrationToken: 'newer-session' });
      const unmountController = new AbortController();
      const delayed = Promise.withResolvers<void>();
      const inFlight = submitGoogleProfileFlow(
        profile,
        { fullName: 'Confirmed', phone: '' },
        unmountController.signal,
        {
          writePendingEmail: store.writePendingEmail,
          googleRegister: async () => {
            await delayed.promise;
            return { data: registrationData };
          },
        },
      );
      unmountController.abort();
      store.writePendingEmail(newerSession);
      delayed.resolve();
      const abortedOutcome = await inFlight;
      assert.deepEqual(abortedOutcome, { kind: 'aborted' });
      assert.deepEqual(store.getPending(), newerSession);

      // Aborted before async call does not invoke API at all.
      let calledAfterAbort = false;
      const preAborted = await submitGoogleProfileFlow(
        profile,
        { fullName: 'Confirmed', phone: '' },
        unmountController.signal,
        {
          writePendingEmail: store.writePendingEmail,
          googleRegister: async () => {
            calledAfterAbort = true;
            return { data: registrationData };
          },
        },
      );
      assert.equal(calledAfterAbort, false);
      assert.deepEqual(preAborted, { kind: 'aborted' });
    });

    it('ignores empty/abandoned/duplicate GIS callbacks and allows retry with a fresh handler', () => {
      const firstAttempt = new AbortController();
      const canceledMessages: string[] = [];
      const credentials: string[] = [];
      const firstHandler = createGoogleCredentialHandler({
        signal: firstAttempt.signal,
        onCancel: (msg) => canceledMessages.push(msg),
        onCredential: (cred) => credentials.push(cred),
      });

      // Abandoned after user clicked "Hủy và thử lại"
      firstAttempt.abort();
      assert.equal(firstHandler.handle({ credential: 'abandoned-local-credential' }), false);
      assert.equal(credentials.length, 0);
      assert.equal(canceledMessages.length, 0);

      // Empty credential surfaces cancellation error without marking callback used
      const secondAttempt = new AbortController();
      const secondHandler = createGoogleCredentialHandler({
        signal: secondAttempt.signal,
        onCancel: (msg) => canceledMessages.push(msg),
        onCredential: (cred) => credentials.push(cred),
      });
      assert.equal(secondHandler.handle({}), false);
      assert.equal(secondHandler.isUsed(), false);
      assert.deepEqual(canceledMessages, [
        'Đăng nhập Google đã bị hủy hoặc không hoàn tất. Vui lòng thử lại.',
      ]);

      // Valid credential succeeds once; duplicate callbacks are blocked
      assert.equal(secondHandler.handle({ credential: 'local-mock-credential' }), true);
      assert.equal(secondHandler.isUsed(), true);
      assert.equal(secondHandler.handle({ credential: 'local-mock-credential' }), false);
      assert.deepEqual(credentials, ['local-mock-credential']);
    });

    it('maps Google token exchange 409, 503, and network errors', () => {
      assert.equal(
        mapGoogleExchangeError(new ApiError('Used', HTTP_STATUS.CONFLICT)),
        'Tài khoản Google này đã được dùng. Vui lòng đăng nhập.',
      );
      assert.equal(
        mapGoogleExchangeError(
          new ApiError(
            'Automatic Google sign-in linking is not available for this email domain; sign in with email and password',
            HTTP_STATUS.CONFLICT,
          ),
        ),
        'Không thể tự liên kết tài khoản Google với email tên miền riêng này. Vui lòng đăng nhập bằng email và mật khẩu.',
      );
      assert.equal(
        mapGoogleExchangeError(
          new ApiError(
            'Email đã được đăng ký; hãy đăng nhập để liên kết tài khoản Google',
            HTTP_STATUS.CONFLICT,
          ),
        ),
        'Email đã được đăng ký; hãy đăng nhập để liên kết tài khoản Google',
      );
      assert.equal(
        mapGoogleExchangeError(new ApiError('Google sign-in is not configured', 503)),
        'Chức năng đăng nhập Google chưa được cấu hình.',
      );
      assert.equal(
        mapGoogleExchangeError(
          new ApiError('Registration OTP verification is currently disabled', 503),
        ),
        'Tính năng xác thực OTP khi đăng ký hiện đang tạm dừng.',
      );
      assert.equal(mapGoogleExchangeError(new ApiError('Bad nonce', 400)), 'Bad nonce');
      assert.equal(
        mapGoogleExchangeError(new Error('Network Error')),
        'Chưa thể đăng nhập Google. Kiểm tra kết nối và thử lại.',
      );
    });

    it('defaults isRegistrationOtpRequired to false unless explicitly set to "true"', () => {
      assert.equal(isRegistrationOtpRequired(undefined), false);
      assert.equal(isRegistrationOtpRequired(''), false);
      assert.equal(isRegistrationOtpRequired('false'), false);
      assert.equal(isRegistrationOtpRequired('yes'), false);
      assert.equal(isRegistrationOtpRequired('true'), true);
      assert.equal(isRegistrationOtpRequired(' TRUE '), true);
    });
  });

  describe('OTP expiry, cooldown, submitVerifyOtpFlow, and resendOtpFlow', () => {
    it('evaluates session expiry, OTP expiry, and resend cooldown', () => {
      const pending = makePending({
        expiresAt: '2026-01-01T00:15:00.000Z',
        otpExpiresAt: '2026-01-01T00:05:00.000Z',
        resendAvailableAt: '2026-01-01T00:01:00.000Z',
      });
      const beforeOtpExpiry = Date.parse('2026-01-01T00:00:30.000Z');
      const afterOtpExpiry = Date.parse('2026-01-01T00:06:00.000Z');
      const afterSessionExpiry = Date.parse('2026-01-01T00:15:00.000Z');

      assert.equal(isPendingSessionExpired(null, afterSessionExpiry), false);
      assert.equal(isPendingSessionExpired(pending, beforeOtpExpiry), false);
      assert.equal(isPendingSessionExpired(pending, afterSessionExpiry), true);

      assert.equal(isPendingOtpExpired(null, afterOtpExpiry), false);
      assert.equal(isPendingOtpExpired(pending, beforeOtpExpiry), false);
      assert.equal(isPendingOtpExpired(pending, afterOtpExpiry), true);

      assert.equal(computeOtpResendSecondsLeft(pending, pending.email, '', 0, beforeOtpExpiry), 30);
      assert.equal(
        computeOtpResendSecondsLeft(
          null,
          ' Legacy@Example.Invalid ',
          'legacy@example.invalid',
          beforeOtpExpiry + 15_200,
          beforeOtpExpiry,
        ),
        16,
      );
      assert.equal(
        computeOtpResendSecondsLeft(
          null,
          'other@example.invalid',
          'legacy@example.invalid',
          beforeOtpExpiry + 15_200,
          beforeOtpExpiry,
        ),
        0,
      );
    });

    it('handles OTP validation, success (register vs google-link), and 410/409/401/other errors', async () => {
      const store = makeStorageDeps();
      const now = Date.parse('2026-01-01T00:00:30.000Z');
      const live = makePending({
        expiresAt: '2026-01-01T00:15:00.000Z',
        otpExpiresAt: '2026-01-01T00:05:00.000Z',
        resendAvailableAt: '2026-01-01T00:01:00.000Z',
      });

      assert.deepEqual(
        await submitVerifyOtpFlow(
          { pending: null, email: 'invalid-email', code: '123456', now },
          {
            ...store,
            verifyPendingRegistration: async () => null,
            homeFor: () => '/my/products',
          },
        ),
        { kind: 'validation', emailError: 'Nhập địa chỉ email hợp lệ dùng khi đăng ký.' },
      );

      assert.deepEqual(
        await submitVerifyOtpFlow(
          { pending: live, email: live.email, code: '123', now },
          {
            ...store,
            verifyPendingRegistration: async () => null,
            homeFor: () => '/my/products',
          },
        ),
        { kind: 'validation', codeError: 'Mã xác thực gồm đúng 6 chữ số.' },
      );

      assert.deepEqual(
        await submitVerifyOtpFlow(
          {
            pending: { ...live, otpExpiresAt: '2026-01-01T00:00:10.000Z' },
            email: live.email,
            code: '123456',
            now,
          },
          {
            ...store,
            verifyPendingRegistration: async () => null,
            homeFor: () => '/my/products',
          },
        ),
        { kind: 'validation', codeError: 'Mã đã hết hạn. Vui lòng gửi mã mới.' },
      );

      assert.deepEqual(
        await submitVerifyOtpFlow(
          {
            pending: { ...live, expiresAt: '2026-01-01T00:00:10.000Z' },
            email: live.email,
            code: '123456',
            now,
          },
          {
            ...store,
            verifyPendingRegistration: async () => null,
            homeFor: () => '/my/products',
          },
        ),
        { kind: 'validation', codeError: 'Phiên xác thực đã hết hạn. Vui lòng đăng ký lại.' },
      );

      for (const mode of [
        REGISTRATION_VERIFICATION_MODE.REGISTER,
        REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK,
      ]) {
        const modePending = { ...live, mode };
        store.writePendingEmail(modePending);
        const goneOutcome = await submitVerifyOtpFlow(
          { pending: modePending, email: modePending.email, code: '123456', now },
          {
            ...store,
            verifyPendingRegistration: async () => {
              throw new ApiError('Verification session locked', HTTP_STATUS.GONE);
            },
            homeFor: () => '/my/products',
          },
        );
        assert.equal(store.getPending(), null);
        assert.deepEqual(goneOutcome, {
          kind: 'gone',
          navigateTo: mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK ? '/login' : '/register',
          toastMessage: 'Verification session locked',
        });
      }

      assert.deepEqual(
        await submitVerifyOtpFlow(
          { pending: live, email: live.email, code: '123456', now },
          {
            ...store,
            verifyPendingRegistration: async () => {
              throw new ApiError('Already exists', HTTP_STATUS.CONFLICT);
            },
            homeFor: () => '/my/products',
          },
        ),
        {
          kind: 'error',
          target: 'form',
          message: 'Tài khoản hoặc email này đã được dùng. Vui lòng đăng nhập.',
        },
      );

      assert.deepEqual(
        await submitVerifyOtpFlow(
          { pending: live, email: live.email, code: '123456', now },
          {
            ...store,
            verifyPendingRegistration: async () => {
              throw new ApiError('Wrong code', HTTP_STATUS.UNAUTHORIZED);
            },
            homeFor: () => '/my/products',
          },
        ),
        {
          kind: 'error',
          target: 'code',
          message:
            'Mã không đúng, đã hết hạn hoặc phiên không còn hiệu lực. Kiểm tra email hoặc gửi mã mới.',
        },
      );

      const linkSession: Session = { accessToken: 'linked-jwt', user: makeUser() };
      const linkedOutcome = await submitVerifyOtpFlow(
        {
          pending: { ...live, mode: REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK },
          email: live.email,
          code: '123456',
          now,
        },
        {
          ...store,
          verifyPendingRegistration: async () => linkSession,
          homeFor: () => '/my/products',
        },
      );
      assert.deepEqual(store.getSession(), linkSession);
      assert.deepEqual(linkedOutcome, {
        kind: 'verified',
        session: linkSession,
        navigateTo: '/my/products',
        toastMessage: 'Đã xác thực tài khoản thành công.',
      });

      const registerOutcome = await submitVerifyOtpFlow(
        { pending: live, email: live.email, code: '123456', now },
        {
          ...store,
          verifyPendingRegistration: async () => null,
          homeFor: () => '/my/products',
        },
      );
      assert.deepEqual(registerOutcome, {
        kind: 'verified',
        session: null,
        navigateTo: null,
        toastMessage: 'Đã xác thực tài khoản thành công.',
      });
    });

    it('handles resendOtpFlow for pending (register/google-link), legacy, cooldown, 410 GONE, and 429', async () => {
      const store = makeStorageDeps();
      const now = Date.parse('2026-01-01T00:02:00.000Z');
      const live = makePending({
        expiresAt: '2026-01-01T00:15:00.000Z',
        otpExpiresAt: '2026-01-01T00:05:00.000Z',
        resendAvailableAt: '2026-01-01T00:01:00.000Z',
      });

      for (const mode of [
        REGISTRATION_VERIFICATION_MODE.REGISTER,
        REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK,
      ]) {
        const modePending = { ...live, mode };
        store.writePendingEmail(modePending);
        const gone = await resendOtpFlow(
          {
            pending: modePending,
            email: modePending.email,
            cooldownEmail: '',
            legacyResendAt: 0,
            now,
          },
          {
            ...store,
            resendOtp: async () => {
              throw new ApiError('Locked', HTTP_STATUS.GONE);
            },
            googleLinkResend: async () => {
              throw new ApiError('Locked', HTTP_STATUS.GONE);
            },
            legacyResendOtp: async () => {
              throw new Error('unused');
            },
          },
        );
        assert.equal(store.getPending(), null);
        assert.deepEqual(gone, {
          kind: 'gone',
          navigateTo: mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK ? '/login' : '/register',
        });
      }

      const tooMany = await resendOtpFlow(
        { pending: live, email: live.email, cooldownEmail: '', legacyResendAt: 0, now },
        {
          ...store,
          resendOtp: async () => {
            throw new ApiError('Slow down', HTTP_STATUS.TOO_MANY_REQUESTS);
          },
          googleLinkResend: async () => {
            throw new Error('unused');
          },
          legacyResendOtp: async () => {
            throw new Error('unused');
          },
        },
      );
      assert.deepEqual(tooMany, {
        kind: 'error',
        message: 'Vui lòng chờ trước khi gửi lại mã.',
      });

      const resentPending = await resendOtpFlow(
        { pending: live, email: live.email, cooldownEmail: '', legacyResendAt: 0, now },
        {
          ...store,
          resendOtp: async () => ({
            data: {
              message: 'Sent',
              otpExpiresAt: '2026-01-01T00:07:00.000Z',
              resendAvailableAt: '2026-01-01T00:03:00.000Z',
            },
          }),
          googleLinkResend: async () => {
            throw new Error('unused');
          },
          legacyResendOtp: async () => {
            throw new Error('unused');
          },
        },
      );
      assert.deepEqual(resentPending, {
        kind: 'sent',
        pending: {
          ...live,
          otpExpiresAt: '2026-01-01T00:07:00.000Z',
          resendAvailableAt: '2026-01-01T00:03:00.000Z',
        },
        notice: 'Mã OTP mới đã được gửi tới hộp thư.',
      });
      assert.deepEqual(
        store.getPending(),
        resentPending.kind === 'sent' ? resentPending.pending : null,
      );

      const cooldownBlocked = await resendOtpFlow(
        {
          pending: { ...live, resendAvailableAt: '2026-01-01T00:03:00.000Z' },
          email: live.email,
          cooldownEmail: '',
          legacyResendAt: 0,
          now,
        },
        {
          ...store,
          resendOtp: async () => {
            throw new Error('must not be called');
          },
          googleLinkResend: async () => {
            throw new Error('unused');
          },
          legacyResendOtp: async () => {
            throw new Error('unused');
          },
        },
      );
      assert.deepEqual(cooldownBlocked, { kind: 'noop' });

      const legacySent = await resendOtpFlow(
        {
          pending: null,
          email: ' Legacy@Example.Invalid ',
          cooldownEmail: '',
          legacyResendAt: 0,
          now,
        },
        {
          ...store,
          resendOtp: async () => {
            throw new Error('unused');
          },
          googleLinkResend: async () => {
            throw new Error('unused');
          },
          legacyResendOtp: async (body) => {
            assert.deepEqual(body, { email: 'legacy@example.invalid' });
            return { data: { message: 'Sent' } };
          },
        },
      );
      assert.deepEqual(legacySent, {
        kind: 'sent',
        pending: null,
        cooldownEmail: 'legacy@example.invalid',
        legacyResendAt: now + 60_000,
        notice: 'Nếu có tài khoản cũ đang chờ xác thực, mã OTP đã được gửi tới hộp thư.',
      });
    });
  });
});
