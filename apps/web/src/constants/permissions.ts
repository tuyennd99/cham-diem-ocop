import { STAFF_PERMISSION, USER_KIND, type StaffPermission, type UserKind } from '@ocop/shared';

export interface StaffPermissionMeta {
  value: StaffPermission;
  label: string;
  description: string;
}

export const STAFF_PERMISSION_ITEMS: readonly StaffPermissionMeta[] = [
  {
    value: STAFF_PERMISSION.ADMIN_VIEW,
    label: 'Xem quản trị',
    description: 'Truy cập khu vực quản trị, xem danh sách, chi tiết hồ sơ và báo cáo.',
  },
  {
    value: STAFF_PERMISSION.PRODUCT_REVIEW,
    label: 'Duyệt / trả hồ sơ',
    description: 'Duyệt hoặc trả lại hồ sơ đã nộp để người dùng bổ sung.',
  },
  {
    value: STAFF_PERMISSION.JUDGE_ASSIGN,
    label: 'Phân công giám khảo',
    description: 'Bổ sung, gỡ, khôi phục giám khảo và mở lại phiếu chấm.',
  },
  {
    value: STAFF_PERMISSION.RESULT_PUBLISH,
    label: 'Công bố kết quả',
    description: 'Công bố hoặc hủy công bố kết quả đánh giá và mức sao.',
  },
  {
    value: STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    label: 'Nhập / sửa thay',
    description: 'Tạo, chỉnh sửa và nộp phiếu đăng ký thay cho người dùng.',
  },
  {
    value: STAFF_PERMISSION.CATALOG_MANAGE,
    label: 'Quản lý danh mục',
    description: 'Quản lý nhóm sản phẩm, phân loại, bộ tiêu chí, đơn vị công tác và sự kiện.',
  },
  {
    value: STAFF_PERMISSION.USER_MANAGE,
    label: 'Quản lý người dùng & vai trò',
    description: 'Quản lý tài khoản nhân sự, vai trò nội bộ và phân quyền.',
  },
  {
    value: STAFF_PERMISSION.PRODUCT_SCORE,
    label: 'Chấm điểm hồ sơ',
    description: 'Nhận phân công và chấm điểm trên phiếu đánh giá của mình.',
  },
] as const;

export const STAFF_PERMISSION_LABELS: Record<StaffPermission, string> = Object.fromEntries(
  STAFF_PERMISSION_ITEMS.map((item) => [item.value, item.label]),
) as Record<StaffPermission, string>;

export const USER_KIND_LABELS: Record<UserKind, string> = {
  [USER_KIND.REGISTRANT]: 'Người đăng ký',
  [USER_KIND.STAFF]: 'Nhân sự nội bộ',
};
