export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const EXACT_ERROR_MESSAGES: Record<string, string> = {
  // Auth & account
  'Invalid email or password': 'Email hoặc mật khẩu không đúng.',
  'Authentication required': 'Vui lòng đăng nhập để tiếp tục.',
  'Account is unavailable': 'Tài khoản không khả dụng hoặc đã bị khóa.',
  'Email is already registered': 'Email này đã được đăng ký.',
  'Full name is required': 'Vui lòng nhập họ và tên.',
  'Current password is incorrect': 'Mật khẩu hiện tại không đúng.',
  'New password must be different': 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  'Password changed; sign in again': 'Mật khẩu đã thay đổi. Vui lòng đăng nhập lại.',
  'Use forgot password to set an application password':
    'Tài khoản này chưa có mật khẩu ứng dụng. Vui lòng dùng chức năng quên mật khẩu để thiết lập.',
  'Invalid or expired registration': 'Phiên đăng ký không hợp lệ hoặc đã hết hạn.',
  'Invalid or expired verification code': 'Mã xác thực không đúng hoặc đã hết hạn.',
  'Could not send verification email': 'Không thể gửi email xác thực. Vui lòng thử lại sau.',
  'Please wait before requesting another code': 'Vui lòng chờ một lát trước khi yêu cầu mã mới.',
  'If an unverified account exists, a verification code has been sent':
    'Nếu tài khoản chưa xác thực tồn tại, hệ thống đã gửi mã xác thực tới email.',
  'If the account exists, a reset code has been sent':
    'Nếu tài khoản tồn tại, hệ thống đã gửi mã khôi phục mật khẩu tới email.',
  'Verification code sent': 'Đã gửi mã xác thực.',
  'Account verified': 'Đã xác thực tài khoản thành công.',
  'Registration completed': 'Đăng ký tài khoản thành công.',
  'Password changed': 'Đã đổi mật khẩu thành công.',
  'Password reset': 'Đã đặt lại mật khẩu thành công.',
  'Google sign-in is not configured': 'Chức năng đăng nhập Google chưa được cấu hình.',
  'Google account is already linked; sign in again':
    'Tài khoản Google đã được liên kết. Vui lòng đăng nhập lại.',
  'Invalid Google credential': 'Thông tin xác thực Google không hợp lệ.',
  'Invalid or expired Google challenge': 'Phiên xác thực Google không hợp lệ hoặc đã hết hạn.',
  'Origin is not allowed': 'Nguồn truy cập không được phép.',
  'Registration OTP verification is currently disabled':
    'Tính năng xác thực OTP khi đăng ký hiện đang tạm dừng.',
  'Automatic Google sign-in linking is not available for this email domain; sign in with email and password':
    'Không thể tự liên kết tài khoản Google với email tên miền riêng này. Vui lòng đăng nhập bằng email và mật khẩu.',

  // Authorization & staff / users / units
  'Insufficient permission': 'Bạn không có quyền thực hiện thao tác này.',
  'Insufficient role': 'Vai trò của bạn không có quyền thực hiện thao tác này.',
  'Active staff must have at least one permission':
    'Nhân sự đang hoạt động phải có ít nhất một quyền.',
  'Cannot remove the last active verified USER_MANAGE account':
    'Không thể gỡ tài khoản quản trị người dùng đang hoạt động cuối cùng.',
  'User not found': 'Không tìm thấy người dùng.',
  'Staff user not found': 'Không tìm thấy tài khoản nhân sự.',
  'Judge not found': 'Không tìm thấy giám khảo.',
  'Active verified registrant not found': 'Không tìm thấy tài khoản người đăng ký đang hoạt động.',
  'Organization unit not found': 'Không tìm thấy đơn vị công tác.',
  'Organization unit must be active': 'Đơn vị công tác phải đang ở trạng thái hoạt động.',
  'Organization unit cannot be cleared': 'Không thể bỏ trống đơn vị công tác.',
  'Managing agency is inactive or not found':
    'Cơ quan chủ trì quản lý không tồn tại hoặc đã ngừng hoạt động.',
  'Invalid managing agency ID': 'Mã cơ quan chủ trì quản lý không hợp lệ.',
  'Registration unit not found': 'Không tìm thấy đơn vị đăng ký.',

  // Products, categories, localities & attachments
  'Product not found': 'Không tìm thấy hồ sơ sản phẩm.',
  'Product could not be changed': 'Không thể cập nhật hồ sơ sản phẩm ở trạng thái hiện tại.',
  'Only draft products can be changed': 'Chỉ có thể chỉnh sửa hồ sơ sản phẩm ở trạng thái nháp.',
  'Only draft products can be deleted': 'Chỉ có thể xóa hồ sơ sản phẩm ở trạng thái nháp.',
  'Product category not found': 'Không tìm thấy phân loại sản phẩm.',
  'Product category is unavailable for new registration':
    'Phân loại sản phẩm này hiện không khả dụng cho đăng ký mới.',
  'Product category changed while updating draft':
    'Phân loại sản phẩm đã thay đổi trong lúc cập nhật bản nháp. Vui lòng tải lại.',
  'Invalid product filter combination': 'Tổ hợp bộ lọc hồ sơ sản phẩm không hợp lệ.',
  'Invalid history cursor': 'Con trỏ phân trang lịch sử không hợp lệ.',
  'Invalid history type': 'Loại lịch sử không hợp lệ.',
  'Attachment not found': 'Không tìm thấy tệp đính kèm.',
  'Invalid storage key': 'Khóa lưu trữ tệp không hợp lệ.',
  'Invalid uploaded file path': 'Đường dẫn tệp tải lên không hợp lệ.',
  'Locality not found': 'Không tìm thấy sự kiện / địa bàn.',
  'Locality is not currently available': 'Sự kiện / địa bàn hiện không khả dụng.',
  'Select a current locality before submitting':
    'Vui lòng chọn sự kiện / địa bàn hiện hành trước khi nộp hồ sơ.',
  'A locality referenced by submitted products cannot change province':
    'Không thể đổi tỉnh/thành phố của địa bàn đang được hồ sơ đã nộp tham chiếu.',

  // Criteria, assignments & evaluations
  'Criteria set not found': 'Không tìm thấy bộ tiêu chí.',
  'A verified active 100-point criteria set is required':
    'Cần có bộ tiêu chí đang hoạt động, đã xác minh và đủ 100 điểm.',
  'No scoring criteria are configured for this product':
    'Chưa cấu hình bộ tiêu chí chấm điểm cho sản phẩm này.',
  'Assignment category not found': 'Không tìm thấy phân loại sản phẩm để phân công.',
  'Assignment criterion must belong to its category':
    'Tiêu chí phân công phải thuộc đúng phân loại sản phẩm.',
  'Assignments must reference active judges':
    'Phân công chỉ được áp dụng cho giám khảo đang hoạt động.',
  'Evaluation not found': 'Không tìm thấy phiếu chấm.',
  'Product is not open for evaluation': 'Hồ sơ sản phẩm hiện chưa mở để chấm điểm.',
  'Product is outside the judge assignment': 'Hồ sơ sản phẩm không nằm trong phạm vi phân công.',
  'Excluded evaluations are read-only': 'Phiếu chấm đã bị gỡ chỉ được xem, không thể chỉnh sửa.',
  'Cannot change criteria for a submitted evaluation':
    'Không thể thay đổi bộ tiêu chí của phiếu chấm đã nộp.',
  'Submitted evaluation does not match its assigned criteria':
    'Phiếu chấm đã nộp không khớp với bộ tiêu chí được phân công.',
  'Score at least one assigned subcriterion before submitting':
    'Vui lòng chấm ít nhất một tiêu chí phụ được phân công trước khi nộp.',
  'Scores must use options in assigned criteria':
    'Điểm chấm phải sử dụng các mức đánh giá thuộc bộ tiêu chí được phân công.',
  'Product changed while recomputing evaluation result':
    'Dữ liệu hồ sơ đã thay đổi khi tính lại kết quả. Vui lòng thử lại.',

  // Validation & system
  'Reason is required': 'Vui lòng nhập lý do.',
  'Pagination exceeds the safe integer range': 'Thông số phân trang vượt quá giới hạn cho phép.',
  'effectiveTo must be later than effectiveFrom':
    'Thời gian kết thúc hiệu lực phải sau thời gian bắt đầu.',
  'registrationTo must be later than registrationFrom':
    'Thời gian kết thúc đăng ký phải sau thời gian bắt đầu.',
  'from must be before toExclusive': 'Ngày bắt đầu phải trước ngày kết thúc.',
  'Database is unavailable': 'Cơ sở dữ liệu tạm thời không khả dụng. Vui lòng thử lại sau.',
  'Redis is unavailable': 'Dịch vụ bộ nhớ đệm tạm thời không khả dụng. Vui lòng thử lại sau.',
  'Internal server error': 'Lỗi hệ thống máy chủ. Vui lòng thử lại sau.',
  'Requested range not satisfiable': 'Phạm vi dữ liệu yêu cầu không hợp lệ.',
  'Too Many Requests': 'Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.',
  'ThrottlerException: Too Many Requests':
    'Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.',
  Unauthorized: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
  Forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  'Bad Request': 'Dữ liệu gửi lên không hợp lệ.',
  'Not Found': 'Không tìm thấy dữ liệu yêu cầu.',
  Conflict: 'Dữ liệu bị xung đột. Vui lòng tải lại và thử lại.',
  'Network Error': 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.',
  'Failed to fetch': 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.',
  'Upload failed': 'Tải tệp lên thất bại.',
};

const FIELD_LABELS: Record<string, string> = {
  email: 'Email',
  password: 'Mật khẩu',
  currentPassword: 'Mật khẩu hiện tại',
  newPassword: 'Mật khẩu mới',
  fullName: 'Họ và tên',
  'Full name': 'Họ và tên',
  name: 'Tên',
  code: 'Mã',
  phone: 'Số điện thoại',
  reason: 'Lý do',
  Reason: 'Lý do',
  title: 'Tiêu đề',
  description: 'Mô tả',
};

function labelOf(field: string): string {
  return FIELD_LABELS[field.trim()] ?? field.trim();
}

export function localizeErrorMessage(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (!trimmed) return 'Có lỗi xảy ra. Vui lòng thử lại.';

  const exact = EXACT_ERROR_MESSAGES[trimmed];
  if (exact) return exact;

  const passwordMin = /^Password must be at least (\d+) characters$/i.exec(trimmed);
  if (passwordMin) return `Mật khẩu phải có ít nhất ${passwordMin[1]} ký tự.`;

  const passwordMaxBytes = /^Password must be at most (\d+) UTF-8 bytes$/i.exec(trimmed);
  if (passwordMaxBytes) return `Mật khẩu không được vượt quá ${passwordMaxBytes[1]} byte.`;

  const requiredField = /^(.+) is required$/i.exec(trimmed);
  if (requiredField) return `Vui lòng nhập ${labelOf(requiredField[1])}.`;

  const requestFailed = /^Request failed (?:\((\d+)\)|with status code (\d+))$/i.exec(trimmed);
  if (requestFailed) {
    const code = requestFailed[1] ?? requestFailed[2];
    return `Yêu cầu thất bại (mã lỗi ${code}). Vui lòng thử lại.`;
  }

  if (/^timeout of \d+ms exceeded$/i.test(trimmed)) {
    return 'Hết thời gian chờ phản hồi từ máy chủ. Vui lòng thử lại.';
  }

  // Common NestJS class-validator messages
  const mustBeEmail = /^(.+) must be an email$/i.exec(trimmed);
  if (mustBeEmail) return `${labelOf(mustBeEmail[1])} không đúng định dạng email.`;

  const notEmpty = /^(.+) should not be empty$/i.exec(trimmed);
  if (notEmpty) return `${labelOf(notEmpty[1])} không được để trống.`;

  const minLen = /^(.+) must be longer than or equal to (\d+) characters$/i.exec(trimmed);
  if (minLen) return `${labelOf(minLen[1])} phải có ít nhất ${minLen[2]} ký tự.`;

  const maxLen = /^(.+) must be shorter than or equal to (\d+) characters$/i.exec(trimmed);
  if (maxLen) return `${labelOf(maxLen[1])} không được vượt quá ${maxLen[2]} ký tự.`;

  const mustBeString = /^(.+) must be a string$/i.exec(trimmed);
  if (mustBeString) return `${labelOf(mustBeString[1])} phải là chuỗi ký tự.`;

  const mustBeNumber = /^(.+) must be (?:a number|an integer number).*$/i.exec(trimmed);
  if (mustBeNumber) return `${labelOf(mustBeNumber[1])} phải là giá trị số hợp lệ.`;

  const mustBeBool = /^(.+) must be a boolean value$/i.exec(trimmed);
  if (mustBeBool) return `${labelOf(mustBeBool[1])} phải là giá trị đúng/sai.`;

  const unknownProp = /^property (.+) should not exist$/i.exec(trimmed);
  if (unknownProp) return `Trường dữ liệu "${unknownProp[1]}" không được hỗ trợ.`;

  return trimmed;
}

export function messageOf(error: unknown): string {
  if (error instanceof Error) {
    return localizeErrorMessage(error.message);
  }
  return 'Có lỗi xảy ra. Vui lòng thử lại.';
}

/** Same as `messageOf`, but empty string when there is no error (for `query.error`). */
export function errorText(error: unknown): string {
  return error ? messageOf(error) : '';
}
