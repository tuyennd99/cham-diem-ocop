# Đặc tả 2: Khóa hợp đồng `AdminProductDetail` (`statusEvents`) và hợp nhất bảng hằng dùng chung trong `@ocop/shared`

**Trạng thái:** Đang chờ xác nhận seam kiểm thử và phương án chia ticket trước khi xuất bản lên GitHub Issue Tracker.

**Liên kết nghiệp vụ:** Tham chiếu `#8` (lưu và hiển thị lịch sử người thực hiện khi duyệt/trả hồ sơ). Hoàn toàn độc lập với Đặc tả 1 và không phát sinh migration cơ sở dữ liệu.

---

## Problem Statement

Hiện tồn tại hai điểm lệch thực tế trên seam giữa gói hợp đồng dùng chung `@ocop/shared`, máy chủ và giao diện web:

1. **Lịch sử trạng thái hồ sơ trên giao diện quản trị luôn hiển thị trống**: Hợp đồng `AdminProductDetail` trong `@ocop/shared` khai báo bắt buộc trường `statusEvents` và tab Tiến độ ở trang chi tiết hồ sơ quản trị hiển thị danh sách này cho **Chủ trì** và **Quản trị**. Tuy nhiên, truy vấn chi tiết hồ sơ phía máy chủ không chọn `statusEvents` và hàm trả về không có điểm kiểm tra kiểu đối chiếu `AdminProductDetail`, nên lỗi lọt qua `tsc` và người dùng luôn thấy thông báo chưa có sự kiện nào dù cơ sở dữ liệu đã ghi đầy đủ lịch sử nộp, trả, duyệt và hoàn tất.
2. **Hơn 16 bảng hằng giá trị bị sao chép ba lần**: Các hằng sắp xếp, trạng thái hồ sơ, trạng thái phiếu chấm, loại đăng ký, trục ngày, chiều sắp xếp, nhóm báo cáo và loại người dùng đang được khai báo ở `@ocop/shared`, sao chép lại nguyên bản cùng mảng giá trị ở máy chủ, rồi sao chép lần thứ ba thành danh sách cho phép trong bộ phân tích tham số tìm kiếm phía giao diện. Mỗi khi bổ sung một cột sắp xếp hoặc giá trị lọc đều phải sửa lặp ở nhiều nơi và dễ sót.

---

## Solution

Bổ sung vào `@ocop/shared` (trên cùng một tệp nguồn TypeScript erasable không cần bước build, thuộc nhóm phụ thuộc `in-process`) hai tiện ích sâu và gọn:

1. **Tiện ích hằng runtime dùng trực tiếp trên map có sẵn (`enumValues`, `parseEnum`, `isEnumValue`)**: Sinh tuple giá trị đóng băng và bộ tra cứu `O(1)` (đệm bằng `WeakMap`) trực tiếp từ các đối tượng `as const` hiện có trong `@ocop/shared`, cho phép xóa bỏ toàn bộ bản sao hằng lặp ở máy chủ và danh sách cho phép lặp ở giao diện mà không cần tạo thêm lớp đối tượng bọc mới.
2. **Seam khóa hợp đồng phản hồi (`toWireContract<TContract>`)**: Bổ sung truy vấn `statusEvents` (theo thứ tự `sequence` tăng dần kèm thông tin người thực hiện và lý do) vào chi tiết hồ sơ quản trị, đồng thời đi qua `toWireContract<AdminProductDetail>` để trình biên dịch bắt buộc đầy đủ mọi trường theo hợp đồng và chuẩn hóa nhất quán đối tượng `Date` sang chuỗi ISO-8601.

---

## User Stories

1. Là **Chủ trì**, tôi muốn xem đầy đủ "Lịch sử trạng thái hồ sơ" trên tab Tiến độ của trang chi tiết hồ sơ (gồm trạng thái cũ, trạng thái mới, thời điểm, người thực hiện và lý do) theo đúng thứ tự diễn biến, để nắm rõ lịch sử nộp, trả, nộp lại và duyệt hồ sơ.
2. Là **Quản trị**, tôi muốn xem đầy đủ lịch sử chuyển trạng thái và người thao tác trên trang chi tiết hồ sơ, để kiểm tra và đối chiếu trách nhiệm khi xử lý khiếu nại hoặc mở lại hồ sơ.
3. Là kỹ sư phát triển backend, tôi muốn trình biên dịch TypeScript báo lỗi ngay nếu luồng đọc chi tiết hồ sơ quản trị bỏ sót bất kỳ trường bắt buộc nào của `AdminProductDetail` (như `statusEvents`) hoặc trả sai kiểu dữ liệu.
4. Là kỹ sư phát triển backend, tôi muốn các đối tượng thời gian `Date` từ cơ sở dữ liệu trong chi tiết hồ sơ quản trị được chuẩn hóa nhất quán sang chuỗi ISO-8601 ở cả lời gọi trực tiếp trong kiểm thử lẫn phản hồi HTTP, và báo lỗi rõ ràng nếu gặp mốc thời gian không hợp lệ.
5. Là kỹ sư phát triển backend, tôi muốn khai báo `@IsIn` và enum OpenAPI của DTO bằng cách đọc trực tiếp từ bảng hằng trong `@ocop/shared` thay vì duy trì hơn 16 bảng hằng sao chép riêng.
6. Là kỹ sư phát triển frontend, tôi muốn bộ phân tích tham số tìm kiếm URL đọc giá trị hợp lệ trực tiếp từ bảng hằng trong `@ocop/shared` thay vì duy trì các mảng danh sách cho phép chép tay riêng.
7. Là người dùng các màn hình danh sách và báo cáo, tôi muốn toàn bộ bộ lọc, cột sắp xếp, hướng sắp xếp và xác thực tham số vẫn giữ nguyên hành vi chính xác sau khi gỡ bỏ các bản sao hằng trùng lặp.

---

## Implementation Decisions

### 1. Interface của hai tiện ích trong `@ocop/shared`

Cả hai nằm trong cùng điểm vào không bước build của `@ocop/shared` (TypeScript erasable thuần, `in-process`, không phụ thuộc NestJS/Prisma/React). Đoạn khai báo kiểu dưới đây mã hóa chính xác interface đã chốt:

```ts
export type EnumValue<T extends Record<string, string>> = T[keyof T];

export function enumValues<const T extends Record<string, string>>(
  map: T,
): readonly EnumValue<T>[];

export function parseEnum<const T extends Record<string, string>>(
  map: T,
  value: unknown,
): EnumValue<T> | undefined;
export function parseEnum<const T extends Record<string, string>>(
  map: T,
  value: unknown,
  fallback: EnumValue<T>,
): EnumValue<T>;

export function isEnumValue<const T extends Record<string, string>>(
  map: T,
  value: unknown,
): value is EnumValue<T>;

export type WireInput<T> = [T] extends [never]
  ? never
  : T extends string
    ? string extends T
      ? string | Date
      : T
    : T extends number | boolean | bigint | symbol | null | undefined
      ? T
      : T extends ReadonlyArray<infer U>
        ? ReadonlyArray<WireInput<U>>
        : T extends object
          ? { [K in keyof T]: WireInput<T[K]> }
          : T;

export function toWireContract<TContract>(input: WireInput<TContract>): TContract;
```

### 2. Hành vi chi tiết và bất biến

- **`enumValues`, `parseEnum`, `isEnumValue`**:
  - Bảo toàn thứ tự khai báo khóa của đối tượng map, đệm tuple đóng băng và `Set` tra cứu `O(1)` theo tham chiếu đối tượng bằng `WeakMap` để không cấp phát lại khi DTO hoặc bộ lọc gọi nhiều lần.
  - `parseEnum` và `isEnumValue` là hàm toàn phần, không bao giờ ném lỗi trước dữ liệu đầu vào bất kỳ (`null`, số, đối tượng, chuỗi ngoài tập).
  - Các hằng đặc thù chỉ thuộc backend (mã lỗi Prisma, giới hạn tệp tải lên, hành động lịch sử nội bộ) hoặc chỉ thuộc frontend (tên tab giao diện) vẫn giữ cục bộ; không đưa hằng một phía vào `@ocop/shared`.
- **`toWireContract<TContract>` và sửa lỗi `statusEvents`**:
  - Kiểm tra đầy đủ ở thời điểm biên dịch mọi khóa bắt buộc, tính nullable, cấu trúc lồng nhau và tập chuỗi hẹp (như `ProductStatus`, `EvaluationRecordStatus`), trong khi cho phép trường chuỗi thường nhận `Date` từ Prisma.
  - Ở runtime, sao chép đệ quy không làm biến đổi đầu vào, chuyển mọi đối tượng `Date` hợp lệ sang chuỗi ISO-8601 UTC, và ném `RangeError` ngay nếu gặp `Date` không hợp lệ (`NaN`) hoặc vòng tham chiếu.
  - Bổ sung chọn quan hệ `statusEvents` (sắp xếp theo `sequence` tăng dần, gồm `fromStatus`, `toStatus`, `sequence`, `actorId`, `actor { id, fullName }`, `reason`, `createdAt`) trong truy vấn chi tiết hồ sơ quản trị và đưa kết quả trả về qua `toWireContract<AdminProductDetail>`.
- **Không thay đổi lược đồ cơ sở dữ liệu**: Bảng `product_status_events` và các bản ghi sự kiện trạng thái đã tồn tại sẵn trong cơ sở dữ liệu.

---

## Testing Decisions

- **Nguyên tắc kiểm thử**: Kiểm thử tại interface công khai của `@ocop/shared` và tại các seam tích hợp cao nhất sẵn có (HTTP + PostgreSQL và bộ kiểm thử bộ lọc/DTO hiện hành), không khóa test vào chi tiết cài đặt nội bộ.
- **Ba seam kiểm thử chính**:
  1. **Seam interface `@ocop/shared` (`in-process`)**: Kiểm thử đơn vị trực tiếp `enumValues` (thứ tự, tính bất biến, bộ đệm ổn định), `parseEnum`/`isEnumValue` (giá trị hợp lệ, không hợp lệ, `fallback`), và `toWireContract` (chuẩn hóa `Date` lồng sâu, giữ nguyên `null`/nguyên thủy, không biến đổi đối tượng gốc, ném `RangeError` với `Invalid Date`).
  2. **Seam HTTP + PostgreSQL chi tiết hồ sơ quản trị và kiểm thử DTO (hiện có)**: Bổ sung khẳng định trong bộ kiểm thử tích hợp API + PostgreSQL rằng `GET /api/admin/products/:id` trả về mảng `statusEvents` không rỗng, đúng thứ tự `sequence` tăng dần, có đủ `fromStatus`, `toStatus`, thông tin người thực hiện (`actor`) và `reason` sau các bước nộp, trả và duyệt hồ sơ; giữ xanh toàn bộ kiểm thử sắp xếp và xác thực DTO hiện có.
  3. **Seam bộ lọc tìm kiếm và giao diện chi tiết hồ sơ phía web (hiện có)**: Giữ xanh toàn bộ bộ kiểm thử bộ lọc quản trị và 9 script kiểm tra web; kiểm tra trực tiếp trên cửa sổ trình duyệt đang chạy rằng tab Tiến độ ở trang chi tiết hồ sơ quản trị hiển thị đầy đủ danh sách "Lịch sử trạng thái hồ sơ" thay vì thông báo trống.
- **Tiền lệ kiểm thử**: Các bộ kiểm thử tích hợp hồ sơ quản trị/quy trình duyệt với PostgreSQL, kiểm thử sắp xếp nghiệp vụ ở backend và kiểm thử bộ lọc quản trị ở frontend.

---

## Out of Scope

- Không mở rộng `toWireContract` sang các endpoint danh sách lớn (`listProducts`, `findMine`, `findPublicById`) trong phạm vi đặc tả này.
- Không thay đổi cấu trúc quyền `roles` hay `staffPermissions` (thuộc Đặc tả 1 độc lập).
- Không bổ sung thư viện kiểm tra schema runtime bên ngoài (như Zod) vào `@ocop/shared`.
- Không tự đóng `#8` hay các issue cũ khác; chỉ bình luận bằng chứng hiển thị lịch sử trạng thái lên `#8` sau khi kiểm chứng xong.

---

## Further Notes

- Đặc tả này có rủi ro rất thấp và có thể triển khai song song hoặc trước Đặc tả 1 vì không đụng tới migration PostgreSQL hay hợp đồng phiên đăng nhập.
- Sau khi hoàn tất và kiểm chứng đầy đủ (cả DB spec lẫn kiểm tra trực quan tab Tiến độ trên trình duyệt), ghi bình luận bằng chứng lên `#8` về phần hiển thị lịch sử trạng thái và người thực hiện duyệt/trả hồ sơ.
