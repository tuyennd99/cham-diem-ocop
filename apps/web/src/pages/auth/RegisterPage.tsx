import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import AlertError from '@/components/alert-error';
import { useAppForm } from '@/components/form';
import { FormField } from '@/components/form-field';
import { resolveFieldDescribedBy } from '@/components/form/form-errors';
import { GoogleSignIn } from '@/components/google-sign-in';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authApi } from '../../api';
import { AUTH_FRAME_MODE, GOOGLE_AUTH_INTENT } from '../../constants/auth';
import { validatePasswordBytes } from '../../lib/auth';
import {
  isRegistrationOtpRequired,
  submitRegistrationFlow,
  validateLoginEmail,
  validateRegisterForm,
  validateRegisterFullName,
  validateRegisterPassword,
  validateRegisterPhone,
  type RegisterFieldErrors,
} from '../../lib/auth-flows';
import { AuthFrame } from './AuthFrame';
import { clearPendingEmail, writePendingEmail } from './pending-email';

export function RegisterPage() {
  const navigate = useNavigate();
  const registrationOtpRequired = isRegistrationOtpRequired();
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});

  const form = useAppForm({
    defaultValues: { fullName: '', email: '', phone: '', password: '' },
    onSubmit: async ({ value }) => {
      setError('');
      const nextErrors = validateRegisterForm(value);
      setFieldErrors(nextErrors);
      const firstInvalidKey = (['fullName', 'email', 'phone', 'password'] as const).find(
        (key) => nextErrors[key],
      );
      if (firstInvalidKey) {
        document.getElementById(`register-${firstInvalidKey}`)?.focus();
        return;
      }

      const outcome = await submitRegistrationFlow(value, {
        clearPendingEmail,
        writePendingEmail,
        register: authApi.register,
        validatePasswordBytes,
      });
      if (!outcome.ok) {
        setError(outcome.error);
        toast.error(outcome.error);
        return;
      }
      toast.success(outcome.toastMessage);
      if (outcome.navigateTo === '/login') {
        await navigate({ to: outcome.navigateTo });
        return;
      }
      await navigate({ to: outcome.navigateTo, search: outcome.search });
    },
  });

  const setFieldError = (key: keyof RegisterFieldErrors, message: string | undefined) => {
    setFieldErrors((prev) => {
      if (prev[key] === message) return prev;
      const next = { ...prev };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  };

  const registerAside = (
    <aside className='auth-aside' aria-label='Hướng dẫn đăng ký tài khoản người đăng ký'>
      <h2 className='auth-register-heading'>3 bước chuẩn bị và nộp hồ sơ OCOP</h2>
      <p className='auth-aside-lead'>
        Tài khoản người đăng ký giúp hợp tác xã, doanh nghiệp và hộ sản xuất lưu trữ hồ sơ trực
        tuyến và theo dõi kết quả chấm điểm minh bạch.
      </p>
      <ol className='auth-steps'>
        {registrationOtpRequired ? (
          <li className='auth-step'>
            <span className='step-number'>BƯỚC 01 · KÍCH HOẠT</span>
            <h3>Xác thực email nhận thông báo</h3>
            <p>
              Sau khi gửi biểu mẫu đăng ký, nhập mã gồm 6 chữ số được gửi tới hộp thư để kích hoạt
              tài khoản người đăng ký.
            </p>
          </li>
        ) : (
          <li className='auth-step'>
            <span className='step-number'>BƯỚC 01 · TẠO TÀI KHOẢN</span>
            <h3>Đăng ký tài khoản người dùng</h3>
            <p>
              Điền thông tin đơn vị hoặc cá nhân và gửi biểu mẫu để tạo tài khoản người đăng ký
              ngay.
            </p>
          </li>
        )}
        <li className='auth-step'>
          <span className='step-number'>BƯỚC 02 · KHAI BÁO HỒ SƠ</span>
          <h3>Lập hồ sơ &amp; đính kèm minh chứng</h3>
          <p>
            Khai báo thông tin sản phẩm, xuất xứ địa phương, câu chuyện sản phẩm và tải lên tài liệu
            minh chứng theo từng nhóm tiêu chí.
          </p>
        </li>
        <li className='auth-step'>
          <span className='step-number'>BƯỚC 03 · TRA CỨU KẾT QUẢ</span>
          <h3>Theo dõi tiến độ chấm điểm và sao đạt</h3>
          <p>
            Xem trạng thái tiếp nhận, điểm chi tiết theo Quyết định 26/2026/QĐ-TTg (thang 100 điểm)
            và mức xếp hạng từ 1 đến 5 sao.
          </p>
        </li>
      </ol>
      <div className='auth-aside-meta'>
        <div>
          <strong>Căn cứ áp dụng</strong>
          <span>
            Bộ tiêu chí đánh giá, phân hạng sản phẩm OCOP theo Quyết định số 26/2026/QĐ-TTg.
          </span>
        </div>
        <Link className='text-link' to='/products'>
          Xem danh sách hồ sơ công khai →
        </Link>
      </div>
    </aside>
  );

  return (
    <AuthFrame
      eyebrow='TÀI KHOẢN OCOP'
      title='Đăng ký tài khoản'
      intro='Tạo tài khoản người đăng ký để lập và gửi hồ sơ sản phẩm OCOP.'
      mode={AUTH_FRAME_MODE.REGISTER}
      aside={registerAside}
    >
      <GoogleSignIn intent={GOOGLE_AUTH_INTENT.REGISTER} />
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(busy) => (
          <form
            className='account-form'
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              void form.handleSubmit();
            }}
          >
            <form.Field name='fullName'>
              {(field) => (
                <FormField
                  label='Tên người đăng ký hoặc đơn vị'
                  required
                  hint='Ghi đúng tên hợp tác xã, doanh nghiệp hoặc hộ sản xuất kinh doanh trên giấy phép.'
                  htmlFor={`register-${field.name}`}
                  error={fieldErrors.fullName}
                >
                  <Input
                    id={`register-${field.name}`}
                    name={field.name}
                    autoComplete='organization'
                    placeholder='Ví dụ: Hợp tác xã Chè Shan Tuyết Pà Cò'
                    maxLength={255}
                    disabled={busy}
                    value={field.state.value}
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    onBlur={() => {
                      field.handleBlur();
                      if (field.state.value.length > 0 || fieldErrors.fullName) {
                        setFieldError('fullName', validateRegisterFullName(field.state.value));
                      }
                    }}
                    onChange={(event) => {
                      const next = event.target.value;
                      field.handleChange(next);
                      if (fieldErrors.fullName) {
                        setFieldError('fullName', validateRegisterFullName(next));
                      }
                    }}
                    aria-describedby={resolveFieldDescribedBy(
                      `register-${field.name}`,
                      true,
                      Boolean(fieldErrors.fullName),
                    )}
                    required
                  />
                </FormField>
              )}
            </form.Field>
            <form.Field name='email'>
              {(field) => (
                <FormField
                  label='Email'
                  required
                  hint={
                    registrationOtpRequired
                      ? 'Dùng để đăng nhập và nhận thông báo xác thực từ hệ thống.'
                      : 'Dùng để đăng nhập và khôi phục mật khẩu khi cần.'
                  }
                  htmlFor={`register-${field.name}`}
                  error={fieldErrors.email}
                >
                  <Input
                    id={`register-${field.name}`}
                    name={field.name}
                    type='email'
                    autoComplete='email'
                    placeholder='Ví dụ: lienhe@htxcheshan.vn'
                    maxLength={320}
                    disabled={busy}
                    value={field.state.value}
                    aria-invalid={Boolean(fieldErrors.email)}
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
                    }}
                    aria-describedby={resolveFieldDescribedBy(
                      `register-${field.name}`,
                      true,
                      Boolean(fieldErrors.email),
                    )}
                    required
                  />
                </FormField>
              )}
            </form.Field>
            <form.Field name='phone'>
              {(field) => (
                <FormField
                  label='Số điện thoại'
                  optional='(không bắt buộc)'
                  hint='Dùng để hội đồng chấm điểm liên hệ khi cần đối chiếu bổ sung hồ sơ minh chứng.'
                  htmlFor={`register-${field.name}`}
                  error={fieldErrors.phone}
                >
                  <Input
                    id={`register-${field.name}`}
                    name={field.name}
                    type='tel'
                    autoComplete='tel'
                    placeholder='Ví dụ: 0912 345 678'
                    maxLength={30}
                    disabled={busy}
                    value={field.state.value}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    onBlur={() => {
                      field.handleBlur();
                      setFieldError('phone', validateRegisterPhone(field.state.value));
                    }}
                    onChange={(event) => {
                      const next = event.target.value;
                      field.handleChange(next);
                      if (fieldErrors.phone) {
                        setFieldError('phone', validateRegisterPhone(next));
                      }
                    }}
                    aria-describedby={resolveFieldDescribedBy(
                      `register-${field.name}`,
                      true,
                      Boolean(fieldErrors.phone),
                    )}
                  />
                </FormField>
              )}
            </form.Field>
            <form.Field name='password'>
              {(field) => (
                <FormField
                  label='Mật khẩu'
                  required
                  hint='Tối thiểu 8 ký tự (tối đa 72 ký tự).'
                  htmlFor={`register-${field.name}`}
                  error={fieldErrors.password}
                >
                  <PasswordInput
                    id={`register-${field.name}`}
                    name={field.name}
                    autoComplete='new-password'
                    placeholder='Nhập mật khẩu từ 8 ký tự trở lên'
                    minLength={8}
                    maxLength={72}
                    disabled={busy}
                    value={field.state.value}
                    aria-invalid={Boolean(fieldErrors.password)}
                    onBlur={() => {
                      field.handleBlur();
                      if (field.state.value.length > 0 || fieldErrors.password) {
                        setFieldError('password', validateRegisterPassword(field.state.value));
                      }
                    }}
                    onChange={(event) => {
                      const next = event.target.value;
                      field.handleChange(next);
                      if (fieldErrors.password) {
                        setFieldError('password', validateRegisterPassword(next));
                      }
                    }}
                    aria-describedby={resolveFieldDescribedBy(
                      `register-${field.name}`,
                      true,
                      Boolean(fieldErrors.password),
                    )}
                    required
                  />
                </FormField>
              )}
            </form.Field>
            {error ? (
              registrationOtpRequired ? (
                <div className='space-y-2'>
                  <AlertError title='Không thể hoàn tất đăng ký' errors={[error]} />
                  <p className='text-sm'>
                    <Link className='text-link' to='/verify-otp'>
                      Xác thực email hoặc gửi lại mã →
                    </Link>
                  </p>
                </div>
              ) : (
                <AlertError title='Không thể hoàn tất đăng ký' errors={[error]} />
              )
            ) : null}
            <Button type='submit' className='auth-submit-btn' loading={busy} disabled={busy}>
              {busy ? 'Đang đăng ký…' : 'Đăng ký tài khoản'}
            </Button>
          </form>
        )}
      </form.Subscribe>
      <div className='auth-card-footer'>
        <p className='auth-switch-prompt'>
          Đã có tài khoản?{' '}
          <Link className='text-link' to='/login'>
            Đăng nhập
          </Link>
        </p>
        {registrationOtpRequired ? (
          <div className='auth-help-links'>
            <Link className='text-link' to='/verify-otp'>
              Đã đăng ký nhưng chưa nhập mã OTP? Xác thực email
            </Link>
          </div>
        ) : null}
      </div>
    </AuthFrame>
  );
}
