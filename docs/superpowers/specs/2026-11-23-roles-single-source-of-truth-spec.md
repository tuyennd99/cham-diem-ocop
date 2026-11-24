# Đặc tả 1: Tách biệt tài khoản Người dùng với Nội bộ và RBAC theo bảng `Role` chứa 8 quyền chi tiết

**Trạng thái:** Đã chốt thiết kế với người dùng. Sẵn sàng triển khai theo chuỗi expand–contract.

**Liên kết nghiệp vụ:** `Part of #6` · Tham chiếu `#7` (bốn vai trò và phân quyền ở API lẫn giao diện).

---

## Problem Statement

Hệ thống đánh giá sản phẩm OCOP phục vụ hai nhóm chủ thể hoàn toàn khác nhau: **Người dùng** (chủ thể sản phẩm tự đăng ký để lập và nộp hồ sơ) và **Nhân sự nội bộ** (**Quản trị**, **Chủ trì**, **Giám khảo** thuộc đơn vị công tác để xét duyệt, chấm điểm và vận hành). Tuy nhiên, thiết kế phân quyền hiện tại có ba điểm nghẽn lớn:

1. **Lẫn lộn giữa tài khoản Người dùng và tài khoản Nội bộ**: Mã backend cho phép kiêm nhiệm **Quản trị + Người dùng** và **Chủ trì + Người dùng**, trong khi giao diện điều hướng và hợp đồng phiên lại tách riêng theo vai trò đơn, dẫn đến độ vênh hiển thị, lấp lửng giữa hai tab người dùng và một ô chọn "Người dùng" lạc lõng trong hộp thoại phân quyền nhân sự. Thực tế, **Quản trị** đã có luồng tạo/sửa hồ sơ hộ tại khu vực phiếu đăng ký nên không cần tài khoản nội bộ kiêm **Người dùng**.
2. **Nguồn chân lý kép và quyền quá thô**: Bảng tài khoản lưu đồng thời ba cột chồng chéo (`role` đơn, mảng `roles` và mảng `staffPermissions`), còn ba giá trị `StaffPermission` hiện có (`VIEW`, `MANAGE`, `SCORE`) chỉ là tên gọi khác của ba vai trò nội bộ — đặc biệt `VIEW` đang gộp cả xem báo cáo lẫn duyệt/trả hồ sơ, điều phối **Giám khảo** và công bố kết quả.
3. **Không thể cấu hình nhóm quyền theo vai trò**: Khi tổ chức cần một vai trò nội bộ có phạm vi hẹp hơn (ví dụ chỉ xem thống kê báo cáo, chỉ quản lý danh mục hoặc chỉ duyệt hồ sơ mà không công bố), hệ thống không có bảng `Role` chứa danh sách quyền chi tiết để **Quản trị** cấu hình và gán nhanh cho nhân sự mới.

---

## Solution

Chuyển toàn bộ hệ thống sang kiến trúc **RBAC tách biệt hai loại tài khoản** theo lộ trình **expand–contract** an toàn:

1. **Tách tuyệt đối Người dùng và Nhân sự nội bộ (`UserKind`: `REGISTRANT` vs `STAFF`)**:
   - **Người dùng (`REGISTRANT`)** là tài khoản độc lập, không thuộc đơn vị công tác, không mang bất kỳ vai trò nội bộ hay `StaffPermission` nào và chỉ sử dụng khu vực hồ sơ cá nhân (`/my/*`).
   - **Nhân sự nội bộ (`STAFF`)** thuộc đơn vị công tác, được **Quản trị** gán một hoặc nhiều **Vai trò (`Role`)** từ bảng `roles`, tuyệt đối không kiêm **Người dùng**.
2. **Bảng `Role` trong PostgreSQL chứa bộ 8 `StaffPermission` nghiệp vụ chi tiết**:
   - Nâng cấp enum `StaffPermission` lên **8 quyền nghiệp vụ rõ nghĩa**: `ADMIN_VIEW`, `PRODUCT_REVIEW`, `JUDGE_ASSIGN`, `RESULT_PUBLISH`, `PRODUCT_WRITE_ON_BEHALF`, `CATALOG_MANAGE`, `USER_MANAGE`, `PRODUCT_SCORE`.
   - Tạo bảng `roles` (mỗi vai trò chứa danh sách `permissions: StaffPermission[]`) và bảng liên kết `user_roles`; `seed` khởi tạo sẵn **3 vai trò hệ thống mặc định** (**Quản trị** `ADMIN`, **Chủ trì** `VIEWER`, **Giám khảo** `JUDGE`) cùng bộ quyền chuẩn và gán sẵn cho các tài khoản mẫu.
   - Quyền thực thi của một nhân sự được tự động tổng hợp (union) từ các vai trò đang hoạt động mà nhân sự đó nắm giữ; nhân sự có bất kỳ vai trò hoạt động nào chứa `PRODUCT_SCORE` được nhận diện là **Giám khảo**.
3. **Trải nghiệm quản trị gọn gàng và an toàn**:
   - Thêm tab **"Vai trò"** ngay trong trang quản lý người dùng (`/admin/users`) để **Quản trị** tạo vai trò nội bộ mới và cấu hình 8 quyền cho từng vai trò.
   - Khi tạo hoặc sửa tài khoản nhân sự, **Quản trị** chỉ chọn một hoặc nhiều `Role` (không còn ô tick Người dùng hay tick quyền lẻ từng cá nhân); giao diện hiển thị tóm tắt các quyền đi kèm ở dạng chỉ đọc.
   - Đánh dấu 3 vai trò mặc định (`ADMIN`, `VIEWER`, `JUDGE`) là vai trò hệ thống (không cho xóa hoặc đổi mã; `ADMIN` luôn giữ tối thiểu `USER_MANAGE` và `ADMIN_VIEW`), chặn bỏ `PRODUCT_SCORE` nếu làm **Giám khảo** đang có hồ sơ mở bị mất quyền chấm, và tự thu hồi phiên khi quyền của vai trò thay đổi.

---

## User Stories

1. Là **Người dùng**, tôi muốn tài khoản của tôi chỉ tập trung vào khu vực hồ sơ cá nhân (`/my/*`) và không liên quan tới các vai trò quản trị hay chấm điểm, để luồng kê khai rõ ràng và an toàn.
2. Là **Quản trị**, tôi muốn khi tạo tài khoản nhân sự mới chỉ cần chọn một hoặc nhiều **Vai trò** (như **Quản trị**, **Chủ trì**, **Giám khảo**, hoặc vai trò tùy chỉnh) và thấy ngay danh sách quyền đi kèm, để cấp quyền nhanh và đồng nhất.
3. Là **Quản trị**, tôi muốn một nhân sự nội bộ có thể kiêm nhiều vai trò nội bộ (ví dụ **Chủ trì + Giám khảo**, **Quản trị + Giám khảo**) nhưng hệ thống chặn tuyệt đối việc gán vai trò nội bộ cho tài khoản **Người dùng** (và ngược lại), để bảo đảm tách bạch pháp lý.
4. Là **Quản trị**, tôi muốn sử dụng tab **"Vai trò"** ngay trong trang quản lý người dùng để xem các vai trò hiện có, chỉnh sửa bộ 8 quyền của từng vai trò và tạo thêm vai trò nội bộ mới (ví dụ *Cán bộ Thống kê* chỉ có `ADMIN_VIEW`, hoặc *Quản trị Danh mục* chỉ có `ADMIN_VIEW` và `CATALOG_MANAGE`).
5. Là **Quản trị**, tôi muốn hệ thống bảo vệ 3 vai trò hệ thống mặc định (`ADMIN`, `VIEWER`, `JUDGE`) khỏi bị xóa hoặc đổi mã, đồng thời khóa tối thiểu hai quyền `USER_MANAGE` và `ADMIN_VIEW` trên vai trò `ADMIN`, để không ai có thể vô tình tự khóa toàn hệ thống.
6. Là **Quản trị**, tôi muốn hệ thống từ chối nếu tôi gỡ quyền `PRODUCT_SCORE` khỏi một vai trò (hoặc tắt vai trò đó) trong khi còn **Giám khảo** đang có hồ sơ mở phụ thuộc duy nhất vào vai trò đó để chấm điểm, để không làm gián đoạn hồ sơ đang chấm.
7. Là **Quản trị**, tôi muốn khi tôi giảm quyền hoặc tắt một vai trò đang gắn với nhiều nhân sự, các phiên cũ của những nhân sự bị ảnh hưởng tự động bị thu hồi ngay và hệ thống ghi nhật ký kiểm toán đầy đủ.
8. Là **Quản trị**, tôi muốn mọi nút bấm, tuyến đường và API quản trị kiểm tra đúng từng quyền chi tiết trong 8 quyền nghiệp vụ thay vì gom chung vào `VIEW` hay `MANAGE`, để nhân sự có vai trò hẹp chỉ thấy và thực hiện đúng phần việc được giao.
9. Là **Quản trị**, tôi muốn hệ thống tạo/sửa hồ sơ hộ chủ thể tiếp tục hoạt động qua quyền `PRODUCT_WRITE_ON_BEHALF` tại khu vực phiếu đăng ký (`/admin/registrations`) thay vì yêu cầu tài khoản **Quản trị** kiêm **Người dùng**.
10. Là **Chủ trì**, tôi muốn sau khi đăng nhập được chuyển thẳng tới danh sách phiếu đăng ký (`/admin/registrations`) khớp với thanh điều hướng và menu đầu trang, đồng thời vẫn mở trực tiếp được danh sách sản phẩm quản trị khi cần.
11. Là **Giám khảo** (dù mang vai trò `JUDGE` mặc định hay một vai trò nội bộ tùy chỉnh có chứa `PRODUCT_SCORE`), tôi muốn được hệ thống tự động phân công theo **Cơ quan chủ trì quản lý** của đơn vị công tác và chấm điểm bình thường ở khu vực `/judge`.
12. Là **Giám khảo** kiêm **Chủ trì**, tôi muốn sau khi đăng nhập vẫn ưu tiên mở khu vực hồ sơ được phân công chấm (`/judge`) như hiện hành.
13. Là người dùng đang đăng nhập trên giao diện web, tôi muốn bộ nhớ đệm dữ liệu và tệp riêng tư tự xóa ngay khi tập vai trò hoặc quyền của phiên thay đổi (nhưng không xóa khi chỉ đổi họ tên).
14. Là kỹ sư phát triển, tôi muốn quy tắc tính quyền, kiểm tra truy cập, chọn trang đích và khóa phạm vi phiên tập trung tại một **deep module** duy nhất trong `@ocop/shared` và loại bỏ hoàn toàn các cột phân quyền trùng lặp cũ khỏi PostgreSQL sau bước contract.

---

## Implementation Decisions

### 1. Phân tách hai loại tài khoản và mô hình dữ liệu PostgreSQL

- **Hai loại tài khoản tách biệt (`UserKind`)**:
  - `REGISTRANT` (**Người dùng**): không thuộc đơn vị công tác, không có liên kết trong bảng `user_roles`, không có bất kỳ `StaffPermission` nào.
  - `STAFF` (**Nhân sự nội bộ**): thuộc đơn vị công tác, sở hữu một hoặc nhiều bản ghi trong `user_roles` trỏ tới bảng `roles`; tuyệt đối không kiêm `REGISTRANT`.
- **Enum 8 quyền chi tiết (`StaffPermission`) và bảng `roles` / `user_roles`**:
  - `ADMIN_VIEW`: xem tổng quan, báo cáo, danh mục, hồ sơ quản trị, kết quả, tệp đính kèm, phiếu chấm và bộ tiêu chí.
  - `PRODUCT_REVIEW`: duyệt hồ sơ và trả hồ sơ kèm lý do.
  - `JUDGE_ASSIGN`: xem giám khảo đủ điều kiện, bổ sung/gỡ giám khảo theo hồ sơ và mở lại phiếu chấm.
  - `RESULT_PUBLISH`: công bố kết quả đánh giá và mở lại hồ sơ hoàn tất để chấm bổ sung.
  - `PRODUCT_WRITE_ON_BEHALF`: tạo, sửa, xóa, nộp hồ sơ và tải/xóa tệp đính kèm hộ **Người dùng**.
  - `CATALOG_MANAGE`: tạo và cập nhật danh mục phân loại, liên kết **Cơ quan chủ trì quản lý** và **Địa bàn**/sự kiện.
  - `USER_MANAGE`: quản lý tài khoản, quản lý bảng vai trò (`roles`), đơn vị công tác và phân công cũ theo phân loại.
  - `PRODUCT_SCORE`: chấm điểm hồ sơ được phân công ở khu vực giám khảo và xem bộ tiêu chí/phiếu chấm trong phạm vi giám khảo.
- **Cấu trúc bảng `roles` và `user_roles`**:
  - Bảng `roles` lưu: định danh `id`, mã duy nhất `code`, tên hiển thị `name`, mô tả tùy chọn `description`, mảng quyền `permissions: StaffPermission[]` (ràng buộc DB `cardinality("permissions") >= 1`), cờ hệ thống `isSystem`, trạng thái hoạt động `isActive`, thứ tự `order`, dấu thời gian.
  - Bảng `user_roles` lưu cặp khóa chính `(userId, roleId)` liên kết tài khoản `STAFF` với bảng `roles`.
- **Khởi tạo 3 vai trò mặc định trong migration và `seed`**:
  - `ADMIN` (**Quản trị**, `isSystem: true`): `[ADMIN_VIEW, PRODUCT_REVIEW, JUDGE_ASSIGN, RESULT_PUBLISH, PRODUCT_WRITE_ON_BEHALF, CATALOG_MANAGE, USER_MANAGE]`.
  - `VIEWER` (**Chủ trì**, `isSystem: true`): `[ADMIN_VIEW, PRODUCT_REVIEW, JUDGE_ASSIGN, RESULT_PUBLISH]`.
  - `JUDGE` (**Giám khảo**, `isSystem: true`): `[PRODUCT_SCORE]`.
  - `seed` chạy lại được (idempotent): tạo/đồng bộ 3 vai trò hệ thống trên và gán đúng cho các tài khoản nhân sự mẫu hiện tại (`admin`, `admin.score`, `viewer`, `viewer.score`, `judge`); các tài khoản chủ thể mẫu (`registrant`, `htx.*`) có `kind = REGISTRANT` và không có `user_roles`.

### 2. Interface của deep module phân quyền trong `@ocop/shared`

Gói `@ocop/shared` giữ bố cục một tệp nguồn TypeScript erasable thuần không cần bước build riêng (`in-process`, không phụ thuộc NestJS/Prisma/React). Đoạn khai báo kiểu dưới đây mã hóa chính xác interface phân quyền đã chốt:

```ts
export const USER_KIND = {
  STAFF: 'STAFF',
  REGISTRANT: 'REGISTRANT',
} as const;
export type UserKind = (typeof USER_KIND)[keyof typeof USER_KIND];

export const STAFF_PERMISSION = {
  ADMIN_VIEW: 'ADMIN_VIEW',
  PRODUCT_REVIEW: 'PRODUCT_REVIEW',
  JUDGE_ASSIGN: 'JUDGE_ASSIGN',
  RESULT_PUBLISH: 'RESULT_PUBLISH',
  PRODUCT_WRITE_ON_BEHALF: 'PRODUCT_WRITE_ON_BEHALF',
  CATALOG_MANAGE: 'CATALOG_MANAGE',
  USER_MANAGE: 'USER_MANAGE',
  PRODUCT_SCORE: 'PRODUCT_SCORE',
} as const;
export type StaffPermission =
  (typeof STAFF_PERMISSION)[keyof typeof STAFF_PERMISSION];

export type WorkspaceHomePath =
  | '/admin/products'
  | '/admin/registrations'
  | '/judge'
  | '/my/products'
  | '/my/products/new'
  | '/';

export interface StaffRoleSummary {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly isSystem: boolean;
  readonly isActive: boolean;
  readonly permissions: readonly StaffPermission[];
}

export interface AccessSubject {
  readonly kind?: UserKind;
  readonly roles?: readonly StaffRoleSummary[] | null;
  readonly staffPermissions?: readonly StaffPermission[] | null;
}

export interface AccessProfile {
  readonly authenticated: boolean;
  readonly kind: UserKind | null;
  readonly isRegistrant: boolean;
  readonly isStaff: boolean;
  readonly roles: readonly StaffRoleSummary[];
  readonly permissions: readonly StaffPermission[]; // hợp chuẩn hóa từ các role đang hoạt động
  readonly can: (permission: StaffPermission) => boolean;
  readonly canAny: (permissions: readonly StaffPermission[]) => boolean;
  readonly canAll: (permissions: readonly StaffPermission[]) => boolean;
  readonly homePath: WorkspaceHomePath;
  readonly scopeKey: string; // mã hóa kind + danh sách role id + danh sách permissions chuẩn hóa
}

export function accessOf(
  subject: AccessSubject | null | undefined,
  options?: { readonly registrantHome?: '/my/products' | '/my/products/new' },
): AccessProfile;

export function satisfiesAccess(
  subject: AccessSubject | null | undefined,
  requirement: {
    readonly kind?: UserKind;
    readonly allPermissions?: readonly StaffPermission[];
    readonly anyPermission?: readonly StaffPermission[];
  },
): boolean;

export function planStaffRolePermissions(input: {
  readonly roleCode?: string;
  readonly isSystem?: boolean;
  readonly permissions: readonly StaffPermission[];
}):
  | { readonly ok: true; readonly permissions: StaffPermission[] }
  | {
      readonly ok: false;
      readonly code: 'EMPTY_PERMISSIONS' | 'ADMIN_REQUIRED_PERMISSIONS';
      readonly message: string;
    };
```

### 3. Quy tắc nghiệp vụ, bảo vệ hệ thống và ánh xạ 14 controller

- **Tách biệt tuyệt đối**: Nếu `kind === REGISTRANT`, `accessOf` luôn trả `isRegistrant: true`, `isStaff: false`, `roles: []`, `permissions: []`. Nếu `kind === STAFF`, `isRegistrant` luôn là `false` và `permissions` là hợp (union) của `permissions` thuộc các `role` có `isActive === true`.
- **Thứ tự ưu tiên trang đích (`homePath`)**:
  - Có bất kỳ quyền quản trị mở rộng nào (`PRODUCT_WRITE_ON_BEHALF`, `CATALOG_MANAGE`, `USER_MANAGE`) → `/admin/products`.
  - Có `PRODUCT_SCORE` → `/judge` (giữ ưu tiên chấm điểm với nhân sự kiêm Chủ trì + Giám khảo).
  - Có `ADMIN_VIEW` (hoặc bất kỳ quyền xét duyệt/điều phối/công bố nào) → `/admin/registrations` (khớp thanh điều hướng và menu công khai; vẫn giữ quyền mở trực tiếp `/admin/products` khi có `ADMIN_VIEW`).
  - Tài khoản `REGISTRANT` → `options.registrantHome ?? '/my/products'`.
- **Bảo vệ quản trị bảng `roles`**:
  - 3 vai trò mặc định từ seed (`ADMIN`, `VIEWER`, `JUDGE`) có `isSystem = true`: cấm xóa và cấm đổi `code`.
  - Vai trò `ADMIN` luôn bắt buộc chứa tối thiểu `USER_MANAGE` và `ADMIN_VIEW`; hệ thống luôn bảo toàn ít nhất 1 nhân sự đang hoạt động có quyền `USER_MANAGE`.
  - Khi bỏ `PRODUCT_SCORE` khỏi một vai trò (hoặc đặt `isActive = false` cho vai trò đó), kiểm tra trong transaction có khóa nếu còn bất kỳ nhân sự nào đang có hồ sơ mở (`SUBMITTED | APPROVED | SCORING`) mà không còn vai trò hoạt động nào khác mang `PRODUCT_SCORE` thì từ chối với HTTP 409.
  - Khi cập nhật `permissions` hoặc tắt một vai trò làm thay đổi tập quyền hiệu lực của các nhân sự đang gắn vai trò đó, tăng `tokenVersion` của các tài khoản bị ảnh hưởng trong cùng transaction và ghi `AuditLog`.
- **Ánh xạ quyền trên toàn bộ 14 controller**:
  - Khu vực `/my/*` (`my-products`, `my-registration-units`): yêu cầu `kind = REGISTRANT`.
  - Khu vực `/judge/*`: yêu cầu `PRODUCT_SCORE`.
  - Khu vực đọc quản trị (`dashboard`, `reports`, `GET /admin/products*`, `GET /admin/categories*`, `GET /admin/localities`, `GET /admin/managing-agencies`, `GET /admin/assignments`): yêu cầu `ADMIN_VIEW`.
  - Duyệt/trả hồ sơ: `PRODUCT_REVIEW`; bổ sung/gỡ giám khảo, danh sách giám khảo đủ điều kiện, mở lại phiếu chấm: `JUDGE_ASSIGN`; công bố/mở lại kết quả hồ sơ: `RESULT_PUBLISH`.
  - Tạo/sửa/xóa/nộp hồ sơ và tệp hộ chủ thể: `PRODUCT_WRITE_ON_BEHALF`.
  - Tạo/sửa phân loại, địa bàn: `CATALOG_MANAGE`.
  - Quản lý tài khoản, vai trò (`roles`), đơn vị công tác, giám khảo và phân công cũ: `USER_MANAGE`.
  - Bộ tiêu chí và phiếu chấm (`/admin/criteria-sets*`, `/admin/evaluations*`): cho phép `anyPermission: [ADMIN_VIEW, PRODUCT_SCORE]` (giữ phạm vi dữ liệu theo quyền như hiện hành).
- **Nhận diện Giám khảo đủ điều kiện**: Thay điều kiện lọc cũ bằng điều kiện nhân sự có `kind = STAFF`, `isActive = true`, `verified = true`, đơn vị/cơ quan đang hoạt động, và có ít nhất 1 vai trò đang hoạt động (`isActive = true`) chứa `PRODUCT_SCORE` (áp dụng thống nhất cho cả Prisma và 3 truy vấn raw SQL).

### 4. Giao diện quản trị

- Thêm tab **"Vai trò"** ngay trong trang `/admin/users` (cạnh *Nhân sự nội bộ*, *Người đăng ký*, *Đơn vị công tác*, tái sử dụng bố cục của panel Đơn vị công tác): hiển thị danh sách vai trò (mã, tên, cờ hệ thống, số nhân sự đang gắn, danh sách quyền, trạng thái), cho phép tạo vai trò mới và mở hộp thoại sửa tên/mô tả/trạng thái cùng 8 ô chọn `StaffPermission`.
- Trong hộp thoại tạo/sửa tài khoản nhân sự (`UserEditorDialog`): bỏ hoàn toàn ô tick `"Người dùng / Người đăng ký"` và các ô tick quyền lẻ; thay bằng danh sách chọn 1 hoặc nhiều **Vai trò** hoạt động từ bảng `roles`, kèm hiển thị danh sách quyền đi kèm ở dạng chỉ đọc.

### 5. Lộ trình chuyển đổi Expand–Contract

- **Bước 1 (Expand)**: Thêm module phân quyền 8 quyền vào `@ocop/shared`; migration PostgreSQL mở rộng enum `StaffPermission` thêm 8 giá trị mới, tạo bảng `roles`, `user_roles` và cột `users.kind`, seed sẵn 3 role hệ thống và backfill toàn bộ tài khoản hiện có (giữ nguyên cột cũ để CI xanh); cập nhật `seed.ts`.
- **Bước 2 (Backend Role CRUD)**: Xây dựng đầy đủ API quản lý bảng `roles` cùng các quy tắc bảo vệ hệ thống, kiểm tra hồ sơ mở, tăng `tokenVersion` và ghi `AuditLog`.
- **Bước 3 (Migrate Backend)**: Chuyển 14 controller, `JwtAuthGuard`/`AccountGuard`/`RoleGuard`, truy vấn lọc **Giám khảo** (Prisma + 3 SQL), dịch vụ quản trị/tài khoản sang `users.kind` + `user_roles -> roles.permissions` và cập nhật bộ test backend (gồm 2 test cũ `permissions.spec.ts` và `workflow-issues-6-to-13.db-spec.ts`).
- **Bước 4 (Migrate Frontend)**: Thêm tab **"Vai trò"** ở `/admin/users`, chuyển `UserEditorDialog` sang chọn `Role`, chuyển `session-contract`, `route-guards`, `WorkspaceNav`, `PublicLayout`, `AccountPage` và bộ lọc vai trò sang 8 quyền chi tiết + `UserKind`.
- **Bước 5 (Contract)**: Migration PostgreSQL xóa các cột phân quyền cũ trên `users` (`role`, `roles` cũ, `staffPermissions` cũ) và dọn giá trị enum cũ (giữ nguyên tệp migration lịch sử `0011_admin_foundation`); xóa module phân quyền trùng lặp cũ và cập nhật `AGENTS.md`.

---

## Testing Decisions

- **Nguyên tắc kiểm thử**: Kiểm thử tại interface công khai của `@ocop/shared` và các seam tích hợp cao nhất sẵn có (HTTP + PostgreSQL, hợp đồng phiên/router, kiểm tra giao diện thực tế); cập nhật có kiểm soát 2 test cũ đang kiểm tra `ADMIN/VIEWER + REGISTRANT` theo quy tắc tách biệt mới đã phê duyệt.
- **Ba seam kiểm thử chính**:
  1. **Seam interface `@ocop/shared` (`in-process`)**: Unit test trực tiếp `accessOf`, `satisfiesAccess`, `planStaffRolePermissions` — kiểm tra tách biệt `REGISTRANT` vs `STAFF`, hợp quyền từ nhiều vai trò đang hoạt động (bỏ qua vai trò `isActive = false`), bảo vệ `ADMIN` giữ tối thiểu `USER_MANAGE` + `ADMIN_VIEW`, thứ tự `homePath`, và thay đổi `scopeKey`.
  2. **Seam Migration, API quản lý Role, Guard và HTTP + PostgreSQL backend**:
     - Kiểm thử migration expand backfill từ dữ liệu cũ sang `users.kind` + `roles` + `user_roles` và kiểm thử chạy lại `seed` (idempotent); giữ nguyên bài test migration lịch sử `0011`.
     - Kiểm thử API CRUD bảng `roles`: tạo vai trò tùy chỉnh (ví dụ chỉ có `ADMIN_VIEW`), sửa quyền vai trò, chặn xóa/đổi mã 3 role hệ thống, chặn bỏ `USER_MANAGE`/`ADMIN_VIEW` khỏi `ADMIN`, chặn bỏ `PRODUCT_SCORE` khi còn giám khảo có hồ sơ mở (HTTP 409), tăng `tokenVersion` khi thu hồi quyền từ vai trò.
     - Kiểm thử đầy đủ 14 controller với 8 quyền chi tiết (nhân sự chỉ có `ADMIN_VIEW` xem được báo cáo nhưng bị 403 khi duyệt hồ sơ `PRODUCT_REVIEW`; nhân sự có vai trò tùy chỉnh chứa `PRODUCT_SCORE` được tự động phân công chấm; **Người dùng** bị 403 trên mọi route nội bộ và nhân sự nội bộ bị 403 trên `/my/*`).
  3. **Seam hợp đồng phiên, route guard và giao diện web**:
     - Cập nhật kiểm thử hợp đồng phiên, route guard và biểu mẫu người dùng; chạy đủ 9 check script web.
     - Kiểm tra trực tiếp trên cửa sổ trình duyệt đang chạy cho tab **"Vai trò"** trong `/admin/users`, hộp thoại tạo/sửa nhân sự chọn `Role` (kèm xem trước quyền chỉ đọc, không còn ô Người dùng), trang tài khoản, và trang đích sau đăng nhập của **Chủ trì**.
- **Tiền lệ kiểm thử**: Các bộ kiểm thử guard phân quyền, di trú cơ sở dữ liệu, quản lý đơn vị công tác/người dùng, quy trình 4 vai trò với PostgreSQL và kiểm thử hợp đồng phiên/router hiện có.

---

## Out of Scope

- Không cho phép gán ngoại lệ từng quyền lẻ trực tiếp lên từng tài khoản bỏ qua bảng `roles` (mọi quyền của nhân sự nội bộ đều đi qua các `Role` được gán).
- Không tạo trang menu trái riêng biệt cho vai trò (quản lý gọn trong tab **"Vai trò"** của `/admin/users`).
- Không giải quyết lỗi thiếu `statusEvents` của `AdminProductDetail` hay xóa 16 bảng hằng lặp (thuộc Đặc tả 2 độc lập).
- Không sửa các tệp migration lịch sử đã phát hành; không tự đóng hàng loạt các issue cũ tồn đọng (`#1` đến `#51`), chỉ bình luận bằng chứng lên `#7` sau khi kiểm chứng hoàn tất.

---

## Further Notes

### Ghi nhận quyết định kiến trúc (ADR ngắn)

1. **ADR-RBAC-01 — Tách biệt tuyệt đối Người dùng (`REGISTRANT`) và Nhân sự nội bộ (`STAFF`)**: Hai nhóm tài khoản không bao giờ giao nhau (đã cập nhật [GLOSSARY.md](../../../GLOSSARY.md)); thao tác nhập hồ sơ hộ của **Quản trị** đi qua quyền `PRODUCT_WRITE_ON_BEHALF` tại `/admin/registrations`.
2. **ADR-RBAC-02 — Bảng `Role` chứa 8 `StaffPermission` chi tiết làm nguồn chân lý duy nhất**: Quyền nhân sự được tổng hợp động từ `user_roles -> roles.permissions` (3 vai trò hệ thống `ADMIN`, `VIEWER`, `JUDGE` khởi tạo qua migration và `seed`, hỗ trợ tạo thêm vai trò tùy chỉnh), loại bỏ hoàn toàn cột phân quyền trùng lặp trên `users` sau bước contract.
3. **ADR-RBAC-03 — Một tệp TypeScript erasable không bước build trong `@ocop/shared`**: Duy trì điểm vào duy nhất không import tương đối để tương thích đồng thời Node 24 native, `tsc` (`nodenext`), Jest và Vite SSR.

### Lưu ý vận hành

- Trước khi chạy migration trên môi trường thực tế (`chamdiemocop_prod`, `chamdiemocop_dev`), sao lưu DB theo quy trình hiện hành và kiểm tra xem có tài khoản nào đang mang đồng thời `REGISTRANT` và vai trò nội bộ hay không để xử lý trước bước backfill.
- Sau khi triển khai hoàn tất bước contract, phiên lưu cũ trong trình duyệt không mang cấu trúc `kind`/`roles` mới sẽ tự làm sạch để người dùng đăng nhập lại an toàn.
