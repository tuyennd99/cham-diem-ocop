import { authApi } from '../api/auth';
import { GOOGLE_RESULT_KIND, REGISTRATION_VERIFICATION_MODE } from '../constants/auth';
import { HTTP_STATUS } from '../constants/http-status';
import type { PendingRegistration, RegisterInput, Session } from '../types/auth';
import { ApiError, messageOf } from './api-error';
import { normalizeEmail, optionalText } from './utils';

export function isRegistrationOtpRequired(
  rawValue: string | undefined = import.meta.env?.VITE_AUTH_REGISTRATION_OTP_REQUIRED,
): boolean {
  return rawValue?.trim().toLowerCase() === 'true';
}

export interface AuthFlowDeps {
  readonly clearPendingEmail: () => void;
  readonly writePendingEmail: (pending: PendingRegistration) => void;
  readonly setSession?: (session: Session) => void;
}

export type RegistrationFlowOutcome =
  | {
      readonly ok: true;
      readonly navigateTo: '/verify-otp';
      readonly search: { legacy?: true };
      readonly toastMessage: string;
    }
  | {
      readonly ok: true;
      readonly navigateTo: '/login';
      readonly search?: undefined;
      readonly toastMessage: string;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

export async function submitRegistrationFlow(
  input: { fullName: string; email: string; phone: string; password: string },
  deps: AuthFlowDeps & {
    readonly register: (body: RegisterInput) => ReturnType<typeof authApi.register>;
    readonly validatePasswordBytes: (password: string) => void;
  },
): Promise<RegistrationFlowOutcome> {
  deps.clearPendingEmail();
  const emailValue = normalizeEmail(input.email);
  try {
    deps.validatePasswordBytes(input.password);
    const { data } = await deps.register({
      email: emailValue,
      fullName: input.fullName,
      phone: optionalText(input.phone),
      password: input.password,
    });
    if ('registered' in data && data.registered) {
      return {
        ok: true,
        navigateTo: '/login',
        toastMessage: 'Đăng ký thành công. Vui lòng đăng nhập.',
      };
    }
    if (!('registrationToken' in data)) {
      return {
        ok: true,
        navigateTo: '/verify-otp',
        search: { legacy: true },
        toastMessage: 'Tài khoản chưa xác thực — đã gửi lại mã OTP tới email.',
      };
    }
    deps.writePendingEmail({ ...data, mode: REGISTRATION_VERIFICATION_MODE.REGISTER });
    return {
      ok: true,
      navigateTo: '/verify-otp',
      search: {},
      toastMessage: 'Đã gửi mã OTP xác thực tới email.',
    };
  } catch (cause) {
    const error =
      cause instanceof ApiError && cause.status === HTTP_STATUS.CONFLICT
        ? 'Email này đã được dùng. Vui lòng đăng nhập.'
        : messageOf(cause);
    return { ok: false, error };
  }
}

export type GoogleResult = Awaited<ReturnType<typeof authApi.google>>['data'];
export type GoogleProfileResult = Extract<
  GoogleResult,
  { kind: typeof GOOGLE_RESULT_KIND.PROFILE }
>;

export type GoogleResultOutcome =
  | {
      readonly kind: 'navigate';
      readonly to: string;
      readonly search?: Record<string, never>;
    }
  | {
      readonly kind: 'profile';
      readonly profile: GoogleProfileResult;
      readonly suggestedName: string;
    };

export function resolveGoogleResultFlow(
  result: GoogleResult,
  deps: AuthFlowDeps & {
    readonly homeFor: (user: Session['user']) => string;
  },
): GoogleResultOutcome {
  if (result.kind === GOOGLE_RESULT_KIND.SESSION) {
    deps.clearPendingEmail();
    deps.setSession?.({ accessToken: result.accessToken, user: result.user });
    return {
      kind: 'navigate',
      to: deps.homeFor(result.user),
    };
  }
  if (result.kind === GOOGLE_RESULT_KIND.PROFILE) {
    return {
      kind: 'profile',
      profile: result,
      suggestedName: result.suggestedName ?? '',
    };
  }
  deps.writePendingEmail({
    registrationToken: result.registrationToken,
    email: result.email,
    expiresAt: result.expiresAt,
    otpExpiresAt: result.otpExpiresAt,
    resendAvailableAt: result.resendAvailableAt,
    mode: REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK,
  });
  return {
    kind: 'navigate',
    to: '/verify-otp',
    search: {},
  };
}

export function createGoogleCredentialHandler(options: {
  readonly signal: AbortSignal;
  readonly onCancel: (message: string) => void;
  readonly onCredential: (credential: string) => void;
}) {
  let used = false;
  return {
    isUsed: () => used,
    handle: (response: { credential?: string }) => {
      if (options.signal.aborted || used) return false;
      if (!response.credential) {
        options.onCancel('Đăng nhập Google đã bị hủy hoặc không hoàn tất. Vui lòng thử lại.');
        return false;
      }
      used = true;
      options.onCredential(response.credential);
      return true;
    },
  };
}

export type GoogleProfileSubmitOutcome =
  | { readonly kind: 'aborted' }
  | {
      readonly kind: 'navigate';
      readonly to: '/verify-otp';
      readonly search: Record<string, never>;
    }
  | {
      readonly kind: 'navigate';
      readonly to: '/login';
      readonly toastMessage: string;
    }
  | { readonly kind: 'error'; readonly error: string };

export async function submitGoogleProfileFlow(
  profile: GoogleProfileResult | null,
  value: { fullName: string; phone: string },
  signal: AbortSignal | null,
  deps: Pick<AuthFlowDeps, 'writePendingEmail'> & {
    readonly clearPendingEmail?: () => void;
    readonly googleRegister: typeof authApi.googleRegister;
  },
): Promise<GoogleProfileSubmitOutcome> {
  if (!profile || !signal || signal.aborted) {
    return { kind: 'aborted' };
  }
  const fullName = value.fullName.trim();
  if (!fullName) {
    return { kind: 'error', error: 'Nhập tên người đăng ký hoặc đơn vị.' };
  }
  try {
    const { data } = await deps.googleRegister({
      registrationToken: profile.registrationToken,
      fullName,
      phone: optionalText(value.phone),
    });
    if (signal.aborted) {
      return { kind: 'aborted' };
    }
    if ('registered' in data) {
      deps.clearPendingEmail?.();
      return {
        kind: 'navigate',
        to: '/login',
        toastMessage: 'Đăng ký thành công. Vui lòng đăng nhập.',
      };
    }
    deps.writePendingEmail({ ...data, mode: REGISTRATION_VERIFICATION_MODE.REGISTER });
    return { kind: 'navigate', to: '/verify-otp', search: {} };
  } catch (cause) {
    if (signal.aborted) {
      return { kind: 'aborted' };
    }
    const error =
      cause instanceof ApiError && cause.status === HTTP_STATUS.CONFLICT
        ? 'Tài khoản Google hoặc email này đã được dùng. Vui lòng đăng nhập.'
        : messageOf(cause);
    return { kind: 'error', error };
  }
}

export function mapGoogleExchangeError(cause: unknown): string {
  if (cause instanceof ApiError) {
    const localized = messageOf(cause);
    if (
      cause.status === HTTP_STATUS.CONFLICT &&
      localized === cause.message &&
      !/[^\u0020-\u007E]/.test(cause.message)
    ) {
      return 'Tài khoản Google này đã được dùng. Vui lòng đăng nhập.';
    }
    return localized;
  }
  return 'Chưa thể đăng nhập Google. Kiểm tra kết nối và thử lại.';
}

export function isPendingSessionExpired(pending: PendingRegistration | null, now: number): boolean {
  return pending !== null && Date.parse(pending.expiresAt) <= now;
}

export function isPendingOtpExpired(pending: PendingRegistration | null, now: number): boolean {
  return pending !== null && Date.parse(pending.otpExpiresAt) <= now;
}

export function computeOtpResendSecondsLeft(
  pending: PendingRegistration | null,
  email: string,
  cooldownEmail: string,
  legacyResendAt: number,
  now: number,
): number {
  const availableAt = pending
    ? Date.parse(pending.resendAvailableAt)
    : normalizeEmail(email) === cooldownEmail
      ? legacyResendAt
      : 0;
  return Math.max(0, Math.ceil((availableAt - now) / 1000));
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_CODE_PATTERN = /^\d{6}$/;
const UTF8_ENCODER = new TextEncoder();

export interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export interface RegisterFieldErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
}

export function validateLoginEmail(value: string): string | undefined {
  const email = normalizeEmail(value);
  if (!email) return 'Vui lòng nhập email.';
  if (email.length > 320 || !EMAIL_PATTERN.test(email))
    return 'Vui lòng nhập địa chỉ email hợp lệ.';
  return undefined;
}

export function validateLoginPassword(value: string): string | undefined {
  if (!value) return 'Vui lòng nhập mật khẩu.';
  if (value.length > 72) return 'Mật khẩu tối đa 72 ký tự.';
  return undefined;
}

export function validateLoginForm(input: { email: string; password: string }): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  const email = validateLoginEmail(input.email);
  const password = validateLoginPassword(input.password);
  if (email) errors.email = email;
  if (password) errors.password = password;
  return errors;
}

export function validateRegisterFullName(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return 'Vui lòng nhập tên người đăng ký hoặc đơn vị.';
  if (trimmed.length > 255) return 'Tên người đăng ký tối đa 255 ký tự.';
  return undefined;
}

export function validateRegisterPhone(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 30) return 'Số điện thoại tối đa 30 ký tự.';
  if (!/^[0-9+\-.\s()]+$/.test(trimmed)) return 'Số điện thoại chứa ký tự không hợp lệ.';
  return undefined;
}

export function validateRegisterPassword(value: string): string | undefined {
  if (!value) return 'Vui lòng nhập mật khẩu.';
  if (value.length < 8) return 'Mật khẩu phải có ít nhất 8 ký tự.';
  if (value.length > 72) return 'Mật khẩu tối đa 72 ký tự.';
  if (UTF8_ENCODER.encode(value).length > 72) {
    return 'Mật khẩu tối đa 72 byte UTF-8 (tiếng Việt có dấu chiếm nhiều byte hơn ký tự không dấu).';
  }
  return undefined;
}

export function validateRegisterForm(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};
  const fullName = validateRegisterFullName(input.fullName);
  const email = validateLoginEmail(input.email);
  const phone = validateRegisterPhone(input.phone);
  const password = validateRegisterPassword(input.password);
  if (fullName) errors.fullName = fullName;
  if (email) errors.email = email;
  if (phone) errors.phone = phone;
  if (password) errors.password = password;
  return errors;
}

export type VerifyOtpOutcome =
  | {
      readonly kind: 'validation';
      readonly emailError?: string;
      readonly codeError?: string;
    }
  | {
      readonly kind: 'verified';
      readonly session: Session | null;
      readonly navigateTo: string | null;
      readonly toastMessage: string;
    }
  | {
      readonly kind: 'gone';
      readonly navigateTo: '/login' | '/register';
      readonly toastMessage: string;
    }
  | {
      readonly kind: 'error';
      readonly target: 'form' | 'code';
      readonly message: string;
    };

export async function submitVerifyOtpFlow(
  input: {
    pending: PendingRegistration | null;
    email: string;
    code: string;
    now: number;
  },
  deps: Pick<AuthFlowDeps, 'clearPendingEmail' | 'setSession'> & {
    readonly verifyPendingRegistration: (
      pending: PendingRegistration | null,
      email: string,
      code: string,
    ) => Promise<Session | null>;
    readonly homeFor: (user: Session['user']) => string;
  },
): Promise<VerifyOtpOutcome> {
  const email = normalizeEmail(input.email);
  if (!input.pending && !EMAIL_PATTERN.test(email)) {
    return {
      kind: 'validation',
      emailError: 'Nhập địa chỉ email hợp lệ dùng khi đăng ký.',
    };
  }
  if (!OTP_CODE_PATTERN.test(input.code)) {
    return {
      kind: 'validation',
      codeError: 'Mã xác thực gồm đúng 6 chữ số.',
    };
  }
  const expired = isPendingSessionExpired(input.pending, input.now);
  const otpExpired = isPendingOtpExpired(input.pending, input.now);
  if (expired || otpExpired) {
    return {
      kind: 'validation',
      codeError: expired
        ? 'Phiên xác thực đã hết hạn. Vui lòng đăng ký lại.'
        : 'Mã đã hết hạn. Vui lòng gửi mã mới.',
    };
  }
  try {
    const data = await deps.verifyPendingRegistration(input.pending, email, input.code);
    if (data) {
      deps.setSession?.({ accessToken: data.accessToken, user: data.user });
      return {
        kind: 'verified',
        session: data,
        navigateTo: deps.homeFor(data.user),
        toastMessage: 'Đã xác thực tài khoản thành công.',
      };
    }
    return {
      kind: 'verified',
      session: null,
      navigateTo: null,
      toastMessage: 'Đã xác thực tài khoản thành công.',
    };
  } catch (cause) {
    if (input.pending && cause instanceof ApiError && cause.status === HTTP_STATUS.GONE) {
      deps.clearPendingEmail();
      return {
        kind: 'gone',
        navigateTo:
          input.pending.mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK
            ? '/login'
            : '/register',
        toastMessage: messageOf(cause),
      };
    }
    if (cause instanceof ApiError && cause.status === HTTP_STATUS.CONFLICT) {
      return {
        kind: 'error',
        target: 'form',
        message: 'Tài khoản hoặc email này đã được dùng. Vui lòng đăng nhập.',
      };
    }
    if (cause instanceof ApiError && cause.status === HTTP_STATUS.UNAUTHORIZED) {
      return {
        kind: 'error',
        target: 'code',
        message:
          'Mã không đúng, đã hết hạn hoặc phiên không còn hiệu lực. Kiểm tra email hoặc gửi mã mới.',
      };
    }
    return {
      kind: 'error',
      target: 'form',
      message: messageOf(cause),
    };
  }
}

export type ResendOtpOutcome =
  | { readonly kind: 'noop' }
  | { readonly kind: 'validation'; readonly emailError: string }
  | {
      readonly kind: 'sent';
      readonly pending: PendingRegistration | null;
      readonly cooldownEmail?: string;
      readonly legacyResendAt?: number;
      readonly notice: string;
    }
  | { readonly kind: 'gone'; readonly navigateTo: '/login' | '/register' }
  | { readonly kind: 'error'; readonly message: string };

export async function resendOtpFlow(
  input: {
    pending: PendingRegistration | null;
    email: string;
    cooldownEmail: string;
    legacyResendAt: number;
    now: number;
  },
  deps: Pick<AuthFlowDeps, 'clearPendingEmail' | 'writePendingEmail'> & {
    readonly resendOtp: typeof authApi.resendOtp;
    readonly googleLinkResend: typeof authApi.googleLinkResend;
    readonly legacyResendOtp: typeof authApi.legacyResendOtp;
  },
): Promise<ResendOtpOutcome> {
  if (isPendingSessionExpired(input.pending, input.now)) {
    return { kind: 'noop' };
  }
  const email = normalizeEmail(input.email);
  if (!input.pending && !EMAIL_PATTERN.test(email)) {
    return {
      kind: 'validation',
      emailError: 'Nhập địa chỉ email hợp lệ để nhận mã xác thực.',
    };
  }
  const availableAt = input.pending
    ? Date.parse(input.pending.resendAvailableAt)
    : email === input.cooldownEmail
      ? input.legacyResendAt
      : 0;
  if (availableAt > input.now) {
    return { kind: 'noop' };
  }
  try {
    if (input.pending) {
      const tokenInput = { registrationToken: input.pending.registrationToken };
      const { data } = await (input.pending.mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK
        ? deps.googleLinkResend(tokenInput)
        : deps.resendOtp(tokenInput));
      const next: PendingRegistration = {
        ...input.pending,
        otpExpiresAt: data.otpExpiresAt,
        resendAvailableAt: data.resendAvailableAt,
      };
      deps.writePendingEmail(next);
      return {
        kind: 'sent',
        pending: next,
        notice: 'Mã OTP mới đã được gửi tới hộp thư.',
      };
    }
    await deps.legacyResendOtp({ email });
    return {
      kind: 'sent',
      pending: null,
      cooldownEmail: email,
      legacyResendAt: input.now + 60_000,
      notice: 'Nếu có tài khoản cũ đang chờ xác thực, mã OTP đã được gửi tới hộp thư.',
    };
  } catch (cause) {
    if (input.pending && cause instanceof ApiError && cause.status === HTTP_STATUS.GONE) {
      deps.clearPendingEmail();
      return {
        kind: 'gone',
        navigateTo:
          input.pending.mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK
            ? '/login'
            : '/register',
      };
    }
    return {
      kind: 'error',
      message:
        cause instanceof ApiError && cause.status === HTTP_STATUS.TOO_MANY_REQUESTS
          ? 'Vui lòng chờ trước khi gửi lại mã.'
          : messageOf(cause),
    };
  }
}
