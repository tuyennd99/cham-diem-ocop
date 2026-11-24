import { useEffect, useState } from 'react';
import { Link, useLoaderData, useNavigate, useRouter } from '@tanstack/react-router';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import AlertError from '@/components/alert-error';
import { useAppForm } from '@/components/form';
import { FormField } from '@/components/form-field';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authApi } from '../../api/auth';
import { REGISTRATION_VERIFICATION_MODE, VERIFICATION_STATE_KIND } from '../../constants/auth';
import { homeFor, setSession } from '../../lib/auth';
import {
  computeOtpResendSecondsLeft,
  isPendingOtpExpired,
  isPendingSessionExpired,
  resendOtpFlow,
  submitVerifyOtpFlow,
} from '../../lib/auth-flows';
import { AuthFrame } from './AuthFrame';
import {
  clearPendingEmail,
  verifyPendingRegistration,
  writePendingEmail,
  type VerificationState,
} from './pending-email';

export function VerifyOtpPage() {
  const state = useLoaderData({ from: '/_auth/verify-otp' });
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  return (
    <AuthFrame
      eyebrow='TÀI KHOẢN OCOP'
      title={
        state.kind === VERIFICATION_STATE_KIND.PENDING &&
        state.pending.mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK
          ? 'Liên kết tài khoản Google'
          : 'Xác thực email'
      }
      intro='Nhập mã OTP gồm 6 chữ số được gửi tới hộp thư. Mã chỉ có hiệu lực trong thời gian giới hạn.'
      backTo='/login'
      backLabel='Quay lại trang đăng nhập'
    >
      {state.kind === VERIFICATION_STATE_KIND.ERROR ? (
        <div className='account-form'>
          <AlertError title='Không thể mở phiên xác thực' errors={[state.message]} />
          {state.retryable && (
            <Button
              type='button'
              loading={retrying}
              disabled={retrying}
              onClick={() => {
                setRetrying(true);
                void router.invalidate().finally(() => setRetrying(false));
              }}
            >
              Kiểm tra lại phiên xác thực
            </Button>
          )}
          <Link className='text-link' to='/register' onClick={clearPendingEmail}>
            Đăng ký lại
          </Link>
          <Link
            className='text-link'
            to='/verify-otp'
            search={{ legacy: true }}
            onClick={clearPendingEmail}
          >
            Xác thực tài khoản đã đăng ký trước đây bằng email
          </Link>
        </div>
      ) : (
        <VerificationForm
          key={
            state.kind === VERIFICATION_STATE_KIND.PENDING
              ? state.pending.registrationToken
              : VERIFICATION_STATE_KIND.LEGACY
          }
          initial={state}
        />
      )}
    </AuthFrame>
  );
}

function VerificationForm({
  initial,
}: {
  initial: Exclude<VerificationState, { kind: typeof VERIFICATION_STATE_KIND.ERROR }>;
}) {
  const navigate = useNavigate();
  const [pending, setPending] = useState(
    initial.kind === VERIFICATION_STATE_KIND.PENDING ? initial.pending : null,
  );
  const [now, setNow] = useState(Date.now);
  const [legacyResendAt, setLegacyResendAt] = useState(0);
  const [cooldownEmail, setCooldownEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [codeError, setCodeError] = useState('');
  const expired = isPendingSessionExpired(pending, now);
  const otpExpired = isPendingOtpExpired(pending, now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const verifyForm = useAppForm({
    defaultValues: {
      email:
        initial.kind === VERIFICATION_STATE_KIND.PENDING ? initial.pending.email : initial.email,
      code: '',
    },
    onSubmit: async ({ value }) => {
      setError('');
      setNotice('');
      setEmailError('');
      setCodeError('');
      const outcome = await submitVerifyOtpFlow(
        {
          pending,
          email: value.email,
          code: value.code,
          now,
        },
        {
          clearPendingEmail,
          setSession,
          verifyPendingRegistration,
          homeFor,
        },
      );
      if (outcome.kind === 'validation') {
        if (outcome.emailError) setEmailError(outcome.emailError);
        if (outcome.codeError) setCodeError(outcome.codeError);
        return;
      }
      if (outcome.kind === 'verified') {
        toast.success(outcome.toastMessage);
        if (outcome.navigateTo) {
          await navigate({ to: outcome.navigateTo });
        } else {
          verifyForm.setFieldValue('code', '');
          setSuccess(true);
        }
        return;
      }
      if (outcome.kind === 'gone') {
        toast.error(outcome.toastMessage);
        await navigate({ to: outcome.navigateTo, replace: true });
        return;
      }
      if (outcome.target === 'code') {
        setCodeError(outcome.message);
      } else {
        setError(outcome.message);
      }
      toast.error(outcome.message);
    },
  });

  async function resend() {
    if (resending || verifyForm.state.isSubmitting) return;
    setError('');
    setNotice('');
    setEmailError('');
    const currentEmail = verifyForm.state.values.email;
    const preflight = isPendingSessionExpired(pending, Date.now());
    if (preflight) return;
    setResending(true);
    try {
      const outcome = await resendOtpFlow(
        {
          pending,
          email: currentEmail,
          cooldownEmail,
          legacyResendAt,
          now: Date.now(),
        },
        {
          clearPendingEmail,
          writePendingEmail,
          resendOtp: authApi.resendOtp,
          googleLinkResend: authApi.googleLinkResend,
          legacyResendOtp: authApi.legacyResendOtp,
        },
      );
      if (outcome.kind === 'noop') return;
      if (outcome.kind === 'validation') {
        setEmailError(outcome.emailError);
        return;
      }
      if (outcome.kind === 'gone') {
        await navigate({ to: outcome.navigateTo, replace: true });
        return;
      }
      if (outcome.kind === 'error') {
        setError(outcome.message);
        return;
      }
      if (outcome.pending) {
        setPending(outcome.pending);
      } else if (outcome.cooldownEmail !== undefined && outcome.legacyResendAt !== undefined) {
        setCooldownEmail(outcome.cooldownEmail);
        setLegacyResendAt(outcome.legacyResendAt);
      }
      setNotice(outcome.notice);
      verifyForm.setFieldValue('code', '');
      setCodeError('');
      setNow(Date.now());
    } finally {
      setResending(false);
    }
  }

  if (success)
    return (
      <div className='auth-success' role='status' aria-live='polite'>
        <div className='auth-status-banner'>
          <CheckCircle2 className='size-5 shrink-0' aria-hidden='true' />
          <div>
            <strong>Email đã được xác thực thành công</strong>
            <p>Tiếp tục đăng nhập để tạo và quản lý hồ sơ OCOP.</p>
          </div>
        </div>
        <Button
          type='button'
          className='auth-submit-btn'
          onClick={() => void navigate({ to: '/login' })}
        >
          Đến trang đăng nhập
        </Button>
      </div>
    );

  return (
    <verifyForm.Subscribe
      selector={(state) => ({ verifying: state.isSubmitting, email: state.values.email })}
    >
      {({ verifying, email }) => {
        const busy = verifying || resending;
        const secondsLeft = computeOtpResendSecondsLeft(
          pending,
          email,
          cooldownEmail,
          legacyResendAt,
          now,
        );
        return (
          <form
            className='account-form'
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              void verifyForm.handleSubmit();
            }}
          >
            {!pending && (
              <p className='form-note' role='status'>
                Khôi phục xác thực cho tài khoản đã đăng ký trước đây. Đăng ký mới cần phiên xác
                thực nhận được sau khi gửi biểu mẫu đăng ký.
              </p>
            )}
            {expired && (
              <AlertError
                title='Phiên xác thực đã hết hạn'
                errors={['Vui lòng đăng ký lại để nhận phiên và mã mới.']}
              />
            )}
            <verifyForm.Field name='email'>
              {(field) => (
                <FormField
                  label='Email nhận mã'
                  htmlFor='verify-otp-email'
                  hint={
                    pending
                      ? 'Email của phiên xác thực. Đăng ký lại nếu cần dùng email khác.'
                      : 'Nhập email của tài khoản đã đăng ký trước đây.'
                  }
                >
                  <Input
                    id='verify-otp-email'
                    name={field.name}
                    type='email'
                    autoComplete='email'
                    value={field.state.value}
                    readOnly={Boolean(pending)}
                    disabled={Boolean(pending) || busy}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                      setEmailError('');
                    }}
                    aria-invalid={Boolean(emailError)}
                    aria-describedby='otp-email-error verify-otp-email-hint'
                    required
                  />
                </FormField>
              )}
            </verifyForm.Field>
            <InputError id='otp-email-error' role='alert' message={emailError} />
            <verifyForm.Field name='code'>
              {(field) => (
                <FormField
                  label='Mã xác thực OTP'
                  optional='6 chữ số'
                  htmlFor='verify-otp-code'
                  hint='Nhập hoặc dán mã 6 chữ số từ email. Kiểm tra mục Thư rác nếu chưa thấy.'
                >
                  <Input
                    id='verify-otp-code'
                    name={field.name}
                    className='otp-code-input'
                    type='text'
                    inputMode='numeric'
                    autoComplete='one-time-code'
                    pattern='[0-9]{6}'
                    maxLength={6}
                    placeholder='000000'
                    disabled={busy}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value.replace(/\D/g, '').slice(0, 6));
                      setCodeError('');
                    }}
                    aria-invalid={Boolean(codeError)}
                    aria-describedby='otp-code-error verify-otp-code-hint'
                    required
                  />
                </FormField>
              )}
            </verifyForm.Field>
            <InputError id='otp-code-error' role='alert' message={codeError} />
            {otpExpired && !expired && <p role='status'>Mã đã hết hạn. Vui lòng gửi mã OTP mới.</p>}
            {notice && (
              <p className='form-note' role='status'>
                {notice}
              </p>
            )}
            {error && <AlertError title='Không thể xác thực' errors={[error]} />}
            <div className='auth-action-stack'>
              <Button
                type='submit'
                className='auth-submit-btn'
                loading={verifying}
                disabled={verifying || resending || expired || otpExpired}
              >
                <ShieldCheck className='size-4' aria-hidden='true' />
                {verifying
                  ? 'Đang xác thực…'
                  : pending?.mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK
                    ? 'Xác thực và liên kết Google'
                    : 'Xác thực email'}
              </Button>
              <Button
                type='button'
                variant='secondary'
                className='auth-submit-btn'
                loading={resending}
                disabled={verifying || resending || secondsLeft > 0 || expired || !email.trim()}
                onClick={() => void resend()}
              >
                {resending
                  ? 'Đang gửi mã…'
                  : secondsLeft > 0
                    ? `Gửi lại mã sau ${secondsLeft}s`
                    : 'Gửi lại mã OTP'}
              </Button>
              {pending && (
                <Link
                  className='text-link'
                  to='/verify-otp'
                  search={{ legacy: true }}
                  onClick={clearPendingEmail}
                >
                  Xác thực tài khoản đã đăng ký trước đây bằng email
                </Link>
              )}
              <Link
                className='text-link'
                to={
                  pending?.mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK
                    ? '/login'
                    : '/register'
                }
                onClick={clearPendingEmail}
              >
                {pending?.mode === REGISTRATION_VERIFICATION_MODE.GOOGLE_LINK
                  ? 'Đăng nhập Google lại'
                  : 'Đăng ký lại với email khác'}
              </Link>
            </div>
          </form>
        );
      }}
    </verifyForm.Subscribe>
  );
}
