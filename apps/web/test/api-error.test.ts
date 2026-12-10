import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiError, errorText, localizeErrorMessage, messageOf } from '../src/lib/api-error';

describe('localizeErrorMessage & messageOf', () => {
  it('translates common backend auth and permission errors to Vietnamese', () => {
    assert.equal(
      messageOf(new ApiError('Invalid email or password', 401)),
      'Email hoặc mật khẩu không đúng.',
    );
    assert.equal(
      messageOf(new ApiError('Authentication required', 401)),
      'Vui lòng đăng nhập để tiếp tục.',
    );
    assert.equal(
      messageOf(new ApiError('Insufficient role', 403)),
      'Vai trò của bạn không có quyền thực hiện thao tác này.',
    );
    assert.equal(
      messageOf(new ApiError('Current password is incorrect', 401)),
      'Mật khẩu hiện tại không đúng.',
    );
    assert.equal(
      messageOf(new ApiError('Product not found', 404)),
      'Không tìm thấy hồ sơ sản phẩm.',
    );
    assert.equal(
      messageOf(new ApiError('Invalid or expired verification code', 400)),
      'Mã xác thực không đúng hoặc đã hết hạn.',
    );
    assert.equal(
      messageOf(new ApiError('Registration OTP verification is currently disabled', 503)),
      'Tính năng xác thực OTP khi đăng ký hiện đang tạm dừng.',
    );
    assert.equal(
      messageOf(
        new ApiError(
          'Automatic Google sign-in linking is not available for this email domain; sign in with email and password',
          409,
        ),
      ),
      'Không thể tự liên kết tài khoản Google với email tên miền riêng này. Vui lòng đăng nhập bằng email và mật khẩu.',
    );
  });

  it('translates parameterized, validation, and network errors', () => {
    assert.equal(
      localizeErrorMessage('Password must be at least 8 characters'),
      'Mật khẩu phải có ít nhất 8 ký tự.',
    );
    assert.equal(
      localizeErrorMessage('Password must be at most 72 UTF-8 bytes'),
      'Mật khẩu không được vượt quá 72 byte.',
    );
    assert.equal(
      localizeErrorMessage('email must be an email'),
      'Email không đúng định dạng email.',
    );
    assert.equal(localizeErrorMessage('reason should not be empty'), 'Lý do không được để trống.');
    assert.equal(
      localizeErrorMessage('Request failed (500)'),
      'Yêu cầu thất bại (mã lỗi 500). Vui lòng thử lại.',
    );
    assert.equal(
      localizeErrorMessage('Network Error'),
      'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.',
    );
    assert.equal(
      localizeErrorMessage('timeout of 10000ms exceeded'),
      'Hết thời gian chờ phản hồi từ máy chủ. Vui lòng thử lại.',
    );
  });

  it('preserves Vietnamese and unknown custom error messages', () => {
    assert.equal(messageOf(new ApiError('Không tìm thấy vai trò', 404)), 'Không tìm thấy vai trò');
    assert.equal(messageOf(new ApiError('failure', 400)), 'failure');
    assert.equal(errorText(null), '');
  });
});
