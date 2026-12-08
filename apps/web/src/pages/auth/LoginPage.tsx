import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import AlertError from '@/components/alert-error';
import { useAppForm } from '@/components/form';
import { FormField } from '@/components/form-field';
import { resolveFieldDescribedBy } from '@/components/form/form-errors';
import { GoogleSignIn } from '@/components/google-sign-in';
import PasswordInput from '@/components/password-input';
import { SimpleCombobox } from '@/components/simple-combobox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authApi } from '../../api';
import { AUTH_FRAME_MODE, GOOGLE_AUTH_INTENT } from '../../constants/auth';
import { USER_KIND } from '../../constants/consts';
import { messageOf } from '../../lib/api-error';
import { homeFor, setSession } from '../../lib/auth';
import {
  isRegistrationOtpRequired,
  validateLoginEmail,
  validateLoginForm,
  validateLoginPassword,
  type LoginFieldErrors,
} from '../../lib/auth-flows';
import { normalizeEmail } from '../../lib/utils';
import type { SeedAccount } from '../../types/auth';
import { AuthFrame } from './AuthFrame';

function formatSeedAccountLabel(account: SeedAccount): string {
  if (account.fullName.includes('(')) {
    return `${account.fullName} — ${account.email}`;
  }
  const roleNames =
    account.kind === USER_KIND.REGISTRANT
      ? 'Người dùng'
      : account.roles.length > 0
        ? account.roles.map((r) => r.name).join(' + ')
        : 'Nội bộ';
  return `${account.fullName} (${roleNames}) — ${account.email}`;
}

export function LoginPage() {
  const navigate = useNavigate();
  const registrationOtpRequired = isRegistrationOtpRequired();
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [isSamplePasswordFilled, setIsSamplePasswordFilled] = useState(false);
  const seedAccountsQuery = useQuery({
    queryKey: ['auth', 'seed-accounts'],
    queryFn: async () => (await authApi.seedAccounts()).data,
    enabled: import.meta.env.DEV,
    staleTime: 60_000,
    retry: false,
  });
  const seedAccountOptions = useMemo(
    () =>
      import.meta.env.DEV
        ? (seedAccountsQuery.data ?? []).map((account) => ({
            value: account.email,
            label: formatSeedAccountLabel(account),
          }))
        : [],
    [seedAccountsQuery.data],
  );

  const form = useAppForm({
    defaultValues: { email: '', password: '' },
    onSubmit: async ({ value }) => {
      setError('');
      const nextErrors = validateLoginForm(value);
      setFieldErrors(nextErrors);
      const firstInvalidKey = (['email', 'password'] as const).find((key) => nextErrors[key]);
      if (firstInvalidKey) {
        document.getElementById(`login-${firstInvalidKey}`)?.focus();
        return;
      }

      try {
        const { data } = await authApi.login({
          email: normalizeEmail(value.email),
          password: value.password,
        });
        setSession({ accessToken: data.accessToken, user: data.user });
        await navigate({ to: homeFor(data.user) });
      } catch (cause) {
        setError(messageOf(cause));
      }
    },
  });

  const setFieldError = (key: keyof LoginFieldErrors, message: string | undefined) => {
    setFieldErrors((prev) => {
      if (prev[key] === message) return prev;
      const next = { ...prev };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  };

  const loginAside = (
    <aside className='auth-aside' aria-label='Phân quyền hệ thống'>
      <h2 className='auth-register-heading'>Làm việc theo vai trò được phân quyền</h2>
      <p className='auth-aside-lead'>
        Hệ thống tự động chuyển hướng tới không gian làm việc tương ứng ngay sau khi đăng nhập thành
        công:
      </p>
      <ol className='auth-steps'>
        <li className='auth-step'>
          <span className='step-number'>VAI TRÒ · NGƯỜI ĐĂNG KÝ</span>
          <h3>Người đăng ký (hợp tác xã, hộ kinh doanh, doanh nghiệp)</h3>
          <p>
            Quản lý danh mục sản phẩm của đơn vị, tạo hồ sơ mới, tải lên tài liệu minh chứng và xem
            phiếu tổng hợp điểm.
          </p>
        </li>
        <li className='auth-step'>
          <span className='step-number'>VAI TRÒ · GIÁM KHẢO</span>
          <h3>Giám khảo hội đồng chấm điểm</h3>
          <p>
            Truy cập danh sách hồ sơ được phân công, đối chiếu minh chứng và chấm điểm từng tiêu chí
            theo Quyết định 26/2026/QĐ-TTg.
          </p>
        </li>
        <li className='auth-step'>
          <span className='step-number'>VAI TRÒ · QUẢN TRỊ</span>
          <h3>Quản trị viên hệ thống</h3>
          <p>
            Tiếp nhận hồ sơ, phân công giám khảo theo nhóm tiêu chí và công bố kết quả xếp hạng sản
            phẩm OCOP.
          </p>
        </li>
      </ol>
      {registrationOtpRequired ? (
        <div className='auth-aside-meta'>
          <div>
            <strong>Cần kích hoạt tài khoản mới?</strong>
            <span>
              Nếu vừa đăng ký nhưng chưa nhập mã OTP 6 chữ số, hãy chuyển tới trang{' '}
              <Link className='text-link' to='/verify-otp'>
                Xác thực email
              </Link>
              .
            </span>
          </div>
        </div>
      ) : null}
    </aside>
  );

  return (
    <AuthFrame
      eyebrow='TÀI KHOẢN OCOP'
      title='Đăng nhập'
      intro={
        registrationOtpRequired
          ? 'Dùng email đã xác thực để tiếp tục làm việc với hồ sơ sản phẩm hoặc hội đồng chấm điểm.'
          : 'Đăng nhập bằng email hoặc tài khoản Google để tiếp tục làm việc với hồ sơ sản phẩm hoặc hội đồng chấm điểm.'
      }
      mode={AUTH_FRAME_MODE.LOGIN}
      aside={loginAside}
    >
      <GoogleSignIn intent={GOOGLE_AUTH_INTENT.LOGIN} />
      <form.Subscribe
        selector={(state) => ({ busy: state.isSubmitting, email: state.values.email })}
      >
        {({ busy, email }) => (
          <form
            className='account-form'
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              void form.handleSubmit();
            }}
          >
            {import.meta.env.DEV && seedAccountOptions.length > 0 && (
              <FormField label='Tài khoản test (Seed)' htmlFor='login-seed-account'>
                <SimpleCombobox
                  id='login-seed-account'
                  options={seedAccountOptions}
                  disabled={busy}
                  value={seedAccountOptions.some((item) => item.value === email) ? email : ''}
                  onChange={(nextEmail) => {
                    form.setFieldValue('email', nextEmail);
                    form.setFieldValue('password', 'OcopTest@2026!');
                    setError('');
                    setFieldErrors({});
                    setIsSamplePasswordFilled(true);
                  }}
                  placeholder='Chọn nhanh tài khoản seed...'
                />
              </FormField>
            )}
            <form.Field name='email'>
              {(field) => (
                <FormField
                  label='Email'
                  required
                  htmlFor={`login-${field.name}`}
                  error={fieldErrors.email}
                >
                  <Input
                    id={`login-${field.name}`}
                    name={field.name}
                    type='email'
                    autoComplete='email'
                    placeholder='Ví dụ: lienhe@htxcheshan.vn'
                    maxLength={320}
                    disabled={busy}
                    value={field.state.value}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={resolveFieldDescribedBy(
                      `login-${field.name}`,
                      false,
                      Boolean(fieldErrors.email),
                    )}
                    onBlur={() => {
                      field.handleBlur();
                      if (field.state.value.length > 0 || fieldErrors.email) {
                        setFieldError('email', validateLoginEmail(field.state.value));
                      }
                    }}
                    onChange={(event) => {
                      const next = event.target.value;
                      field.handleChange(next);
                      if (fieldErrors.email) {
                        setFieldError('email', validateLoginEmail(next));
                      }
                      if (isSamplePasswordFilled) {
                        form.setFieldValue('password', '');
                        setIsSamplePasswordFilled(false);
                      }
                    }}
                    required
                  />
                </FormField>
              )}
            </form.Field>
            <form.Field name='password'>
              {(field) => (
                <FormField
                  label='Mật khẩu'
                  required
                  htmlFor={`login-${field.name}`}
                  error={fieldErrors.password}
                >
                  <PasswordInput
                    id={`login-${field.name}`}
                    name={field.name}
                    autoComplete='current-password'
                    placeholder='Nhập mật khẩu của bạn'
                    maxLength={72}
                    disabled={busy}
                    value={field.state.value}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={resolveFieldDescribedBy(
                      `login-${field.name}`,
                      false,
                      Boolean(fieldErrors.password),
                    )}
                    onBlur={() => {
                      field.handleBlur();
                      if (field.state.value.length > 0 || fieldErrors.password) {
                        setFieldError('password', validateLoginPassword(field.state.value));
                      }
                    }}
                    onChange={(event) => {
                      const next = event.target.value;
                      field.handleChange(next);
                      if (fieldErrors.password) {
                        setFieldError('password', validateLoginPassword(next));
                      }
                      if (isSamplePasswordFilled) {
                        setIsSamplePasswordFilled(false);
                      }
                    }}
                    required
                  />
                </FormField>
              )}
            </form.Field>
            {error && <AlertError title='Không thể đăng nhập' errors={[error]} />}
            <Button type='submit' className='auth-submit-btn' loading={busy} disabled={busy}>
              {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </Button>
          </form>
        )}
      </form.Subscribe>
      <div className='auth-card-footer'>
        <div className='auth-help-links'>
          <Link className='text-link' to='/forgot-password'>
            Quên mật khẩu?
          </Link>
          {registrationOtpRequired ? (
            <Link className='text-link' to='/verify-otp'>
              Cần xác thực email?
            </Link>
          ) : null}
        </div>
        <p className='auth-switch-prompt'>
          Chưa có tài khoản?{' '}
          <Link className='text-link' to='/register'>
            Đăng ký
          </Link>
        </p>
      </div>
    </AuthFrame>
  );
}
