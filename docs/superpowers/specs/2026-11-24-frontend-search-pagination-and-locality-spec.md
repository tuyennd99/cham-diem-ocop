# Đặc tả: Hợp nhất module Địa bàn nạp lười, Phân trang, Chặn truy vấn tab ẩn và Bộ lọc danh sách trên Frontend

**Trạng thái:** Đã chốt thiết kế với người dùng. Sẵn sàng triển khai trên nhánh frontend độc lập (0 migration DB, không chạm backend).

**Liên kết nghiệp vụ:** Tham chiếu `#24` (quản lý đơn vị đăng ký trong Cấu hình chung) và `#25` (chọn đơn vị đã lưu khi lập hồ sơ sản phẩm).

---

## Problem Statement

Trên giao diện web (`@ocop/web`), bốn khu vực có tần suất chỉnh sửa cao nhất đang phát sinh lỗi dữ liệu sống, phình kích thước gói tải và trùng lặp diện rộng:

1. **Lỗi lệch chuẩn tên Địa bàn sống giữa Cấu hình chung và Trình soạn thảo hồ sơ**: Năm màn hình cùng bộ kiểm thử đơn vị đăng ký đều dùng tên hành chính đầy đủ `name_with_type` (ví dụ `"Thành phố Hà Nội"`, `"Phường Ba Đình"`), nhưng màn hình Cấu hình chung (`MySettingsPage`) lại chọn và lưu tên đã cắt tiền tố `.name` (`"Hà Nội"`, `"Ba Đình"`), còn hàm tra mã xã/phường (`resolveWardLocalityCode`) chỉ so khớp `.name`. Hệ quả là đơn vị đăng ký lưu ở Cấu hình chung bị lệch tùy chọn tỉnh và mất khớp mã xã khi áp dụng sang trình soạn thảo hồ sơ (và ngược lại khi lưu nhanh từ trình soạn thảo rồi mở sửa ở Cấu hình chung).
2. **Gói tải JS bị kéo tĩnh 390 KB danh mục xã/phường vào 6 trang**: Module dữ liệu hành chính import tĩnh toàn bộ tệp 34 tỉnh và 3.321 xã/phường (~390 KB) vào bundle khởi tạo của cả 6 trang, dù 3 trang phân tích/danh sách quản trị chỉ cần đúng 34 tên tỉnh (~2 KB) và không bao giờ dùng danh sách 3.321 xã/phường.
3. **Hợp đồng tự động khóa trang của `usePaginatedList` bị gãy và gọi API ngầm ở tab ẩn**: Không có caller nào trong số 9 màn hình truyền được `total` vào `usePaginatedList` (do truy vấn cần `appliedSearch` trả về trước), buộc 8/9 màn hình phải chép tay lặp lại cùng một `useEffect` chặn vượt quá `maxPage`. Đồng thời, các màn hình nhiều tab (`AdminUsersPage`, `AdminScoringFormsPage`) vẫn gọi API liên tục cho những tab không đang mở.
4. **Trùng lặp ~200 dòng thanh lọc báo cáo và mẫu lặp trong bộ phân tích query URL**: Trang Tổng quan và trang Báo cáo sao chép gần như nguyên văn khối thanh lọc phân tích (~200 dòng gồm danh mục, tỉnh/thành, địa bàn, loại đăng ký, năm đánh giá); còn module phân tích tham số URL (`admin-search`) dù đã gỡ allowlist trùng ở `#76` vẫn lặp tay 11 hàm `parse*Search` và 9 hàm `to*ApiQuery`.

---

## Solution

Đóng gói ba nhóm năng lực frontend thành các **deep module** gọn, bảo toàn 100% tương thích SSR và kiểm tra ranh giới API (`api-boundary.check.mjs`):

1. **Module dữ liệu hành chính tách nhẹ + nạp lười 3.321 xã/phường và `ProvinceCombobox`**:
   - Tách danh sách 34 tỉnh/thành phố thành hằng tĩnh siêu nhẹ (~2 KB) để mọi màn hình chọn tỉnh hiển thị tức thì không cần tải 3.321 xã/phường.
   - Chuyển 3.321 xã/phường sang nạp lười bằng dynamic `import` (Vite tự tách thành async chunk riêng, không gọi `fetch()` nên qua sạch `api-boundary.check.mjs`, hoạt động đồng nhất trên SSR và `node --test`) qua hook `useAdministrativeWards`, kèm hàm chuẩn hóa tên cũ sang `name_with_type`.
   - Sửa triệt để lỗi `MySettingsPage` theo chuẩn `name_with_type`, tự quy đổi đơn vị đăng ký cũ đã lỡ lưu tên ngắn khi mở sửa, và cập nhật `resolveWardLocalityCode` khớp cả `name_with_type` lẫn `name`.
   - Tạo `ProvinceCombobox` dùng chung cho 6 màn hình và gom thanh lọc phân tích dùng chung `AnalyticsFilterBar` giữa trang Tổng quan và Báo cáo (giữ riêng phần trộn `Locality` DB với xã tĩnh của trình soạn thảo hồ sơ và `useAppForm` của Cấu hình chung để tránh tạo wrapper gượng ép).
2. **Hoàn thiện module phân trang và khóa truy vấn tab ẩn**:
   - Gỡ tham số chết `total`/`isLoading` khỏi `usePaginatedList`, bổ sung helper một dòng `useClampPage(page, totalPages, isLoading, setPage)` để xóa toàn bộ 8 `useEffect` clamp lặp lại trên 8 màn hình.
   - Bật điều kiện `enabled` theo tab hiện hành trên các màn hình nhiều tab để chỉ gọi API cho tab đang mở.
3. **Làm gọn module phân tích tham số tìm kiếm URL**:
   - Rút gọn mã lặp trong `admin-search` bằng các helper nội bộ gọn nhẹ (`parseBasePagination`, `assignDefined`, `pickDefined`), giữ nguyên 100% 11 hàm `parse*Search`, 9 hàm `to*ApiQuery` và toàn bộ kiểm thử hiện hữu.

---

## User Stories

1. Là **Người dùng**, tôi muốn tạo đơn vị đăng ký tại Cấu hình chung rồi chọn áp dụng vào hồ sơ sản phẩm (và ngược lại, lưu nhanh đơn vị từ hồ sơ rồi mở sửa ở Cấu hình chung) mà tên tỉnh/thành phố, xã/phường và mã địa bàn luôn khớp nhau 100%, không sinh tùy chọn trùng lặp.
2. Là **Người dùng** từng lưu đơn vị đăng ký trước đây với tên tỉnh/xã dạng rút gọn, tôi muốn khi mở sửa ở Cấu hình chung hệ thống tự nhận diện và chuẩn hóa mượt sang tên hành chính đầy đủ mà không làm mất dữ liệu đang lưu.
3. Là **Người dùng**, **Chủ trì** hoặc **Quản trị**, tôi muốn các trang Tổng quan, Báo cáo, Sản phẩm quản trị mở nhanh hơn mà không phải tải 390 KB danh sách 3.321 xã/phường khi chưa mở form chọn xã/phường.
4. Là **Chủ trì** hoặc **Quản trị**, tôi muốn thanh lọc trên trang Tổng quan và trang Báo cáo hoạt động thống nhất (danh mục, tỉnh/thành, địa bàn cụ thể, loại đăng ký, năm đánh giá) mà không lệch hành vi giữa hai màn hình.
5. Là **Quản trị** hoặc **Chủ trì** thao tác trên trang Quản lý người dùng và Phiếu chấm OCOP, tôi muốn trình duyệt chỉ tải dữ liệu của tab tôi đang mở thay vì bắn hàng loạt yêu cầu mạng ngầm cho các tab khác.
6. Là người dùng trên mọi trang danh sách phân trang (công khai, **Người dùng**, **Giám khảo**, **Chủ trì**, **Quản trị**), tôi muốn khi xóa bản ghi cuối trang hoặc thu hẹp bộ lọc, hệ thống tự kéo về trang hợp lệ mà không rơi vào trang rỗng.
7. Là kỹ sư phát triển frontend, tôi muốn bổ sung bộ lọc URL, sử dụng phân trang có clamp hay gắn ô chọn Tỉnh/Thành chỉ mất vài dòng gọi rõ nghĩa tại một seam duy nhất, không sao chép `useEffect` hay 200 dòng JSX lọc.

---

## Implementation Decisions

### 1. Module dữ liệu hành chính và chọn Địa bàn (`in-process` + async chunk)

Đoạn khai báo kiểu dưới đây mã hóa chính xác interface module hành chính đã chốt:

```ts
export interface AdministrativeProvince {
  readonly code: string;
  readonly name: string;
  readonly short_name: string;
  readonly place_type: string;
  readonly name_with_type: string;
}

export interface AdministrativeWard {
  readonly code: string;
  readonly name: string;
  readonly name_with_type: string;
  readonly parent_code: string;
}

// Hằng tĩnh siêu nhẹ (~2 KB), không kéo 3.321 xã/phường vào bundle khởi tạo
export const ADMINISTRATIVE_PROVINCES: readonly AdministrativeProvince[];

export function findProvinceByNameOrCode(
  value?: string | null,
): AdministrativeProvince | null;
export function normalizeProvinceName(value?: string | null): string;
export function normalizeWardName(
  wardName: string | null | undefined,
  wards: readonly AdministrativeWard[],
): string;

// Nạp lười qua dynamic import('../../public/province_ward.json') có cache bộ nhớ module
export function loadWardsByProvince(
  provinceNameOrCode?: string | null,
): Promise<readonly AdministrativeWard[]>;
export function useAdministrativeWards(provinceNameOrCode?: string | null): {
  readonly wards: readonly AdministrativeWard[];
  readonly isLoading: boolean;
};
```

- **Ràng buộc ranh giới API và SSR**: Tuyệt đối không dùng `fetch()` trong `src/lib/` (để tuân thủ `api-boundary.check.mjs`); dùng dynamic `import()` với biến promise cache ở cấp module để chỉ tải 1 lần và không gây lỗi trên môi trường SSR (nơi `useEffect` không chạy và trạng thái ban đầu là mảng rỗng an toàn).
- **Chuẩn `name_with_type` và tương thích dữ liệu cũ**:
  - `MySettingsPage` dùng `name_with_type` cho cả tùy chọn tỉnh và tùy chọn xã/phường; khi mở hộp thoại sửa một đơn vị đăng ký cũ lưu tên ngắn (như `"Hà Nội"` / `"Ba Đình"`), tự chuẩn hóa bằng `normalizeProvinceName` và `normalizeWardName` (khi danh sách xã nạp xong) để hiển thị đúng giá trị đã chọn.
  - `resolveWardLocalityCode` nhận danh sách xã có cả `name` và `name_with_type?`, ưu tiên khớp `ward.name_with_type === trimmedName || ward.name === trimmedName` (bảo toàn 100% các kiểm thử đơn vị hiện hữu).
- **Độ sâu vừa đủ theo `/ponytail`**:
  - Tạo một module `ProvinceCombobox` dùng chung (hỗ trợ tùy chọn `allLabel`, `allowClear`, `preserveUnknownValue`, trạng thái `disabled` và nhãn truy cập).
  - Tạo một module `AnalyticsFilterBar` dùng chung khối lọc nâng cao giữa `AdminDashboardPage` và `AdminReportsPage` (dùng `ProvinceCombobox` bên trong).
  - Không ép `ProductDraftEditor` (trộn danh mục `Locality` DB với xã tĩnh) hay `MySettingsPage` (`useAppForm`) vào một wrapper đa chế độ phức tạp.

### 2. Module phân trang `usePaginatedList` + `useClampPage` và chặn truy vấn tab ẩn

```ts
export function useClampPage(
  page: number,
  totalPages: number | undefined,
  isLoading: boolean,
  onPageChange: (nextPage: number) => void,
): void;
```

- Gỡ hai tham số chết không ai dùng (`total`, `isLoading`) và `useEffect` bên trong `usePaginatedList` để xóa hợp đồng sai kỳ vọng, thay bằng gọi 1 dòng `useClampPage(page, meta?.totalPages, isLoading, setPage)` ngay sau truy vấn trên toàn bộ 8 màn hình đang tự chép `useEffect`.
- Truyền `enabled` vào hook truy vấn theo tab đang chọn ở `AdminUsersPage` (nhân sự/người đăng ký so với đơn vị công tác so với vai trò) và `AdminScoringFormsPage` (bộ tiêu chí so với phiếu chấm) để tab không mở không gọi API ngầm.

### 3. Làm gọn module phân tích tham số tìm kiếm (`admin-search`)

- Gom phần lặp đọc `page`/`limit`/`sortDirection`, chuỗi có giới hạn độ dài, boolean, enum và nhặt trường có giá trị thành các helper nhỏ nội bộ (`parseBasePagination`, `assignDefined`, `pickDefined`) giúp giảm độ dài và dễ bảo trì mà **không** dựng DSL meta-programming phức tạp.
- Giữ nguyên 100% tên, kiểu tham số và hành vi lỗi của 11 hàm `parse*Search` và 9 hàm `to*ApiQuery` (bao gồm lỗi loại trừ lẫn nhau `localityId` với `unmappedLocality` và kiểm tra khoảng thời gian ISO có múi giờ).

---

## Testing Decisions

- **Nguyên tắc kiểm thử**: Kiểm thử tại interface công khai của các module thuần (`administrative-divisions`, `registration-units`, `admin-search`, `use-paginated-list`) và qua toàn bộ 9 script kiểm tra kiến trúc web + kiểm tra trực quan cửa sổ trình duyệt đang chạy.
- **Ba seam kiểm thử chính**:
  1. **Seam unit test `in-process` (`node --test`)**:
     - Bổ sung unit test cho `administrative-divisions` (`ADMINISTRATIVE_PROVINCES` đủ 34 tỉnh sắp đúng thứ tự Thành phố trước Tỉnh, `findProvinceByNameOrCode` nhận cả tên ngắn lẫn `name_with_type` lẫn mã, `normalizeProvinceName`, `normalizeWardName`, `loadWardsByProvince` nạp đúng xã theo tỉnh và cache kết quả).
     - Bổ sung test trong `registration-units.test.ts` cho `resolveWardLocalityCode` khớp cả `name_with_type` lẫn tên ngắn cũ.
     - Giữ xanh 100% `admin-search.test.ts` (không nới hay xóa bất kỳ assertion nào).
  2. **Seam tĩnh, build SSR và 9 check scripts web**:
     - Chạy `pnpm --filter @ocop/web format:check`, `pnpm --filter @ocop/web typecheck`, `pnpm --filter @ocop/web build` (client + SSR) và kiểm tra kích thước bundle sau build xác nhận 390 KB JSON đã tách thành async chunk riêng không nằm trong chunk khởi tạo của Tổng quan/Báo cáo/Sản phẩm quản trị.
     - Chạy 9/9 `apps/web/test/*.check.mjs` (đặc biệt `api-boundary`, `router`, `home-ssr`, `catalog-ssr`, `product-detail-ssr`, `built-server`).
  3. **Seam giao diện thực tế (trình duyệt đang chạy)**:
     - Kiểm tra luồng tạo/sửa đơn vị đăng ký ở `/my/settings` rồi áp dụng sang `/my/products/new` (khớp tên đầy đủ `name_with_type` và `localityCode`).
     - Kiểm tra `AnalyticsFilterBar` trên `/admin` và `/admin/reports`, kiểm tra chuyển tab ở `/admin/users` và `/admin/scoring-forms` chỉ gọi API cho tab đang mở.
- **Tiền lệ kiểm thử**: Các bộ `apps/web/test/registration-units.test.ts`, `apps/web/test/admin-search.test.ts`, `apps/web/test/admin-reports-dashboard.test.ts` và 9 script `apps/web/test/*.check.mjs`.

---

## Out of Scope

- Không sửa đổi bất kỳ API, DTO hay migration nào phía backend (`apps/be`) hay gói `@ocop/shared` (tránh xung đột hoàn toàn với Đề xuất #2 `#81`–`#84`).
- Không tái cấu trúc máy trạng thái chấm điểm, xác thực hay 3 trang God-TSX hồ sơ (`ProductDraftEditor`, `AdminProductsPage`, `AdminProductDetailPage`) ngoài điểm thay ô chọn tỉnh, `useClampPage` và `AnalyticsFilterBar` (thuộc Đề xuất #7).
- Không tự đóng `#24`, `#25`, `#26`; chỉ bình luận bằng chứng sửa lỗi chuẩn hóa Địa bàn lên `#24` sau khi kiểm chứng.

---

## Further Notes

### Ghi nhận quyết định kiến trúc (ADR ngắn)

1. **ADR-FE-Locality-01 — Hằng tĩnh 34 tỉnh + nạp lười 3.321 xã/phường qua dynamic `import()`**: Vì `api-boundary.check.mjs` cấm gọi `fetch()` ngoài `src/api/` và ứng dụng có SSR, sử dụng dynamic `import()` cho dữ liệu xã/phường vừa tách được ~390 KB khỏi bundle khởi tạo vừa giữ tương thích 100% với Vite, SSR và `node --test`.
2. **ADR-FE-Locality-02 — Chuẩn hóa `name_with_type` toàn bộ ứng dụng kèm tương thích đọc tên ngắn cũ**: Mọi màn hình mới và `MySettingsPage` đều lưu tên hành chính đầy đủ `name_with_type`; hàm chuẩn hóa tự chuyển đổi tên ngắn cũ khi mở sửa để không cần migration dữ liệu `registration_units`.
