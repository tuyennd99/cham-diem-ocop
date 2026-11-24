# Đặc tả: Xóa 41 tệp vỏ giao diện chết, sửa xung đột lớp Tailwind v4 và tách CSS theo miền

**Trạng thái:** Đã chốt thiết kế và xuất bản lên GitHub Issue Tracker (`#77`; sub-issues: `#78`, `#79`, `#80` bị chặn bởi `#79`).

**Phạm vi kiến trúc:** Thực hiện Mục 8 trong đánh giá kiến trúc (`apps/web` và `AGENTS.md`). Không phát sinh thay đổi backend hay migration cơ sở dữ liệu.

---

## Problem Statement

Mã nguồn giao diện web (`@ocop/web`) đang tích tụ ba điểm nghẽn bảo trì trực tiếp làm chậm việc chỉnh sửa giao diện và gây sai lệch khi người phát triển lẫn AI agent thao tác:

1. **41 tệp vỏ giao diện chết (~3.114 dòng) tồn tại song song với bố cục đang chạy**: Bộ khung điều hướng, sidebar, header, cấu hình menu, store trạng thái ứng dụng và các thành phần/hook kế thừa từ khung mẫu cũ không còn được bất kỳ điểm vào runtime nào nạp. Nghiêm trọng hơn, tài liệu hướng dẫn dự án (`AGENTS.md`) vẫn trỏ nhầm vào cấu hình menu đã ngừng dùng thay vì module điều hướng không gian làm việc đang chạy thật, khiến kỹ sư và AI dễ đọc nhầm, sửa sai tệp.
2. **Xung đột tầng ưu tiên Tailwind CSS v4 trong bảng định kiểu chính (hơn 8.400 dòng)**: Các quy tắc reset toàn cục cho phần tử HTML (`*`, `html`, `body`, `button`, `input`, `select`, `a`, `img`, `h1`, `h2`, `h3`, `p`) được đặt bên ngoài `@layer base`. Trong mô hình cascade của Tailwind CSS v4, CSS ngoài layer luôn thắng `@layer utilities`, dẫn đến khoảng 35 thẻ tiêu đề và đoạn văn trên các trang quản trị, hồ sơ và tài khoản dù đã gắn utility Tailwind (`text-lg`, `text-base`, `mb-1`, `mb-3`, `mt-1`, `mt-4`) vẫn bị quy tắc nền đè mất, buộc một số trang phải thêm modifier `!` để cưỡng chế. Đồng thời, tệp định kiểu đơn đứng đầu về tần suất chỉnh sửa còn chứa 96 class CSS cũ không còn sử dụng và trộn lẫn mã của trang công khai, không gian làm việc nội bộ lẫn bản in A4.
3. **Chuẩn biểu mẫu chưa được diễn đạt rõ ràng trong hướng dẫn dự án**: Bộ biểu mẫu dùng chung (`useAppForm` cùng 8 field controller đã có bài kiểm tra hợp đồng kiểu) đang chạy song song với thành phần bố cục trường `form-field` (vốn vừa là primitive nội bộ của bộ biểu mẫu dùng chung, vừa được 24 trang hiện hữu gọi trực tiếp), dễ gây hiểu nhầm rằng có hai chuẩn đối lập cần xóa bỏ lẫn nhau.

---

## Solution

Thực hiện làm sạch có kiểm soát trên `@ocop/web` và `AGENTS.md` theo ba trụ cột độc lập, giữ nguyên toàn bộ hợp đồng kiểm thử, phụ thuộc gói và hành vi SSR hiện có:

1. **Cắt sạch 41 tệp vỏ giao diện chết và đồng bộ `AGENTS.md`**: Xóa 40 tệp vỏ/thành phần/hook cũ không thể chạm tới từ điểm vào runtime cùng tệp tái xuất trang chủ dư thừa (`App`), đồng thời bảo toàn tệp kiểm tra hợp đồng kiểu API biên dịch (`api-contract.check`), giữ nguyên dependency `cmdk` và giữ đủ 8 field controller của bộ biểu mẫu dùng chung. Cập nhật `AGENTS.md` trỏ đúng vào `WorkspaceNav` cho điều hướng và làm rõ quy ước: biểu mẫu mới dùng `useAppForm` + bộ controller dùng chung, còn `form-field` giữ vai trò primitive bố cục nội bộ và của các trang cũ.
2. **Khôi phục đúng thứ tự tầng Tailwind CSS v4 và xóa 96 class CSS chết**: Bọc nhóm quy tắc reset phần tử toàn cục vào `@layer base` (đồng thời giữ `.container` ngoài `@layer base`/`@layer components` để tránh bị `.container` mặc định của Tailwind v4 đè), cho phép các utility Tailwind đã viết sẵn trên khoảng 35 thẻ `h1`/`h2`/`h3`/`p` có hiệu lực thực sự, gỡ các modifier `!` dư thừa từng dùng để vượt reset nền, và xóa 96 class CSS cũ đã xác minh không còn tham chiếu (giữ nguyên mọi class runtime của thư viện ngoài như `yarl__thumbnails_vignette`).
3. **Tách bảng định kiểu chính thành 4 phân vùng CSS theo miền (`tokens`, `public`, `workspace`, `print`)**: Tổ chức lại toàn bộ CSS sống thành 4 partial nạp tuần tự qua `@import` từ bảng định kiểu đầu vào duy nhất, bảo toàn nguyên vẹn thứ tự cascade và giữ nguyên đầu ra một bundle stylesheet duy nhất cho cả phát triển SSR lẫn máy chủ SSR sản xuất.

---

## User Stories

1. Là kỹ sư phát triển frontend, tôi muốn 41 tệp vỏ giao diện, thành phần và hook không còn chạy được xóa sạch khỏi cây mã nguồn, để khi tìm kiếm thành phần điều hướng hay bố cục không còn mở nhầm mã chết.
2. Là AI agent đọc `AGENTS.md` khi bắt đầu tác vụ, tôi muốn mục quy ước giao diện trỏ chính xác vào module điều hướng không gian làm việc hiện hành (`WorkspaceNav`), để không tìm kiếm hay sửa vào cấu hình menu đã xóa.
3. Là kỹ sư phát triển frontend, tôi muốn `AGENTS.md` phân định rõ `useAppForm` cùng 8 field controller là chuẩn cho biểu mẫu mới trong khi `form-field` là primitive bố cục nội bộ và của các trang cũ, để xây biểu mẫu mới đúng chuẩn mà không bị hiểu nhầm phải phá vỡ hợp đồng kiểm thử biểu mẫu hiện có.
4. Là kỹ sư duy trì hợp đồng dữ liệu giao diện, tôi muốn tệp kiểm tra kiểu hợp đồng API (`api-contract.check`) và bài kiểm tra hợp đồng 8 field controller vẫn tiếp tục được biên dịch trong pipeline kiểm tra kiểu sau khi dọn mã chết, để không bị mất lưới bảo vệ biên dịch.
5. Là kỹ sư phát triển giao diện dùng Tailwind CSS v4, tôi muốn các utility cỡ chữ và khoảng cách (`text-lg`, `text-base`, `mb-1`, `mb-3`, `mt-1`, `mt-4`) gắn trên thẻ `h1`, `h2`, `h3`, `p` hoạt động đúng như khai báo mà không cần chèn modifier `!`, để chỉnh sửa giao diện nhất quán và dễ dự đoán.
6. Là **Quản trị** hoặc **Chủ trì**, tôi muốn các tiêu đề khu vực và chú thích trên các màn hình quản lý hồ sơ, phân công, chi tiết hồ sơ, tổng quan và tổng hợp kết quả hiển thị gọn gàng, đúng tỷ lệ chữ và khoảng cách theo các utility đã khai báo, không bị vỡ bố cục hay che khuất thao tác.
7. Là **Người dùng**, tôi muốn trình soạn thảo hồ sơ sản phẩm, trang thiết lập đơn vị đăng ký và trang tài khoản hiển thị đúng khoảng cách tiêu đề, mô tả và thông báo lỗi sau khi sửa tầng CSS.
8. Là **Giám khảo**, tôi muốn khu vực danh sách hồ sơ được phân công, trang chấm điểm tiêu chí và hộp thoại xem ảnh minh chứng (lightbox kèm dải ảnh thu nhỏ) giữ nguyên hiển thị ổn định, không bị mất style của thư viện xem ảnh.
9. Là khách vãng lai xem trang công khai, tôi muốn trang chủ, danh mục sản phẩm và trang chi tiết sản phẩm công khai giữ đúng bề rộng khung `.container`, bố cục hiển thị và vẫn nạp đầy đủ CSS ngay trong phản hồi SSR đầu tiên không bị nhấp nháy mất định dạng.
10. Là người dùng gặp trang từ chối truy cập 403, tôi muốn tiêu đề trang vẫn hiển thị đúng cỡ chữ và khoảng cách sau khi gỡ bỏ các modifier `!` thừa.
11. Là **Quản trị**, **Chủ trì** hoặc **Người dùng** in phiếu đăng ký và phiếu tổng hợp kết quả OCOP, tôi muốn bản xem trước ở mọi độ rộng màn hình (320px–1440px) không tràn ngang và bản in A4 (`@media print`) vẫn gói gọn chuẩn xác như trước khi tách CSS.
12. Là kỹ sư bảo trì giao diện về sau, tôi muốn CSS của token/nền, khu vực công khai, không gian làm việc nội bộ và bản in A4 nằm ở 4 tệp tách biệt rõ ràng và không còn 96 class cũ chết, để chỉnh sửa một miền không phải cuộn qua tệp hơn 8.400 dòng và giảm xung đột khi gộp mã.

---

## Implementation Decisions

### 1. Ranh giới xóa 41 tệp vỏ giao diện chết và bảo toàn thành phần sống

- Xóa đúng **41 tệp** không tới được từ bất kỳ điểm vào runtime nào của ứng dụng web: gồm **40 tệp vỏ giao diện, thành phần, store, kiểu cũ và hook kế thừa** (bộ khung shell/sidebar/header/navigation/menu cũ, các nút/spinner/tiêu đề/thẻ liên kết cũ, bộ hiển thị người dùng/thông báo/chọn theme cũ, các primitive UI không còn người gọi như avatar, breadcrumb, collapsible, command, input-group, separator, sheet, sidebar, radio-group mẫu, store ứng dụng cũ, tệp kiểu gốc cũ và 7 hook không được gọi) cộng thêm **1 tệp tái xuất trang chủ dư thừa (`App`)** không còn điểm gọi.
- **Giữ nguyên** tệp kiểm tra hợp đồng kiểu API biên dịch (`api-contract.check`) đang được cấu hình TypeScript của ứng dụng web biên dịch trực tiếp khi chạy kiểm tra kiểu.
- **Không chỉnh sửa** tệp cấu hình gói phụ thuộc của web hay lockfile: giữ nguyên gói `cmdk` trong đợt này theo phạm vi đã chốt.

### 2. Đồng bộ `AGENTS.md` về điều hướng và chuẩn biểu mẫu

- Cập nhật mục quy ước frontend trong `AGENTS.md` để trỏ điều hướng không gian làm việc tới module `WorkspaceNav` đang vận hành thay vì tham chiếu cấu hình menu cũ đã xóa.
- Giữ nguyên toàn bộ 8 field controller của bộ biểu mẫu dùng chung (`Input`, `Password`, `Textarea`, `Checkbox`, `Select`, `Combobox`, `MultiCombobox`, `DateRange`) cùng bài kiểm tra hợp đồng kiểu tương ứng; không chuyển đổi 24 trang hiện hữu đang gọi `form-field` trong đợt này.
- Ghi rõ trong `AGENTS.md` rằng biểu mẫu mới ưu tiên dùng `useAppForm` và các controller dùng chung, còn `form-field` vẫn là primitive bố cục hợp lệ cho nội bộ controller và các màn hình hiện hữu.

### 3. Sửa xung đột tầng ưu tiên Tailwind CSS v4 (`@layer base`)

- Di chuyển toàn bộ nhóm quy tắc reset nền hiện đặt ngoài layer (box-sizing toàn cục, `html`, `body`, kế thừa phông cho `button`/`input`/`select`, tap-highlight, đặt lại màu và gạch chân của `a`, hiển thị `img`, và reset margin/phông/cỡ chữ mặc định của `h1`, `h2`, `h3`, `p`) vào khối `@layer base` cùng với quy tắc `:focus-visible` hiện có.
- **Bất biến bảo vệ `.container`**: Không đưa các quy tắc `.container` vào `@layer base` hoặc `@layer components`, vì Tailwind CSS v4 tự sinh utility `.container` trong `@layer utilities` và sẽ ghi đè bề rộng chuẩn `min(1440px, calc(100% - 48px))` của trang công khai.
- Chấp nhận các utility Tailwind đã khai báo sẵn trên khoảng 35 thẻ `h1`, `h2`, `h3`, `p` có hiệu lực thực sự sau khi bọc `@layer base`; kiểm tra trực quan thực tế trên ứng dụng đang chạy và chỉ điều chỉnh cục bộ nếu phát hiện vị trí nào lệch nhịp thị giác hoặc vỡ bố cục.
- Gỡ các modifier `!` đã không còn cần thiết sau khi bỏ reset ngoài layer (như modifier `!` trên thẻ `h1` của trang 403 và `mb-0!` trên thẻ `h3` của trang tổng hợp kết quả quản trị); giữ nguyên các modifier `!` vẫn đang cần ghi đè class ngoài layer khác (như `whitespace-normal!` trên `.status-badge`).

### 4. Dọn sạch 96 class CSS cũ đã xác minh chết

- Xóa bỏ 96 class CSS cũ không còn bất kỳ tham chiếu nào trong mã nguồn web sống, mã kiểm thử, tệp HTML gốc hay chuỗi lớp ghép động theo tiền tố.
- **Bất biến bảo vệ class thư viện ngoài**: Giữ nguyên `yarl__thumbnails_vignette` (class runtime do thư viện `yet-another-react-lightbox` tạo ra trong DOM) cùng mọi quy tắc nhắm tới `data-slot`, `data-admin-ui`, và thuộc tính trạng thái đang dùng.
- Giữ nguyên toàn bộ 156 bộ chọn `[data-admin-ui='true']`, toàn bộ `!important` trong `@media print`, `prefers-reduced-motion` và các quy tắc khử viền của `[data-slot='combobox-input']`.

### 5. Tách bảng định kiểu thành 4 phân vùng CSS theo miền

- Tách bảng định kiểu giao diện chính thành 4 phân vùng CSS đặt gọn trong thư mục con `styles` của ứng dụng web và nạp tuần tự qua `@import` từ tệp bảng định kiểu đầu vào duy nhất (`styles.css`):
  1. **Phân vùng `tokens`**: Khối `@theme inline`, biến `:root`, khối `@layer base` (reset nền và `:focus-visible`), khối `@layer components` nền (`.button`), quy tắc combobox và các primitive dùng chung giữa nhiều miền (`.container`, `.section`, `.skip-link`, trạng thái tải/thông báo/hộp thoại chung).
  2. **Phân vùng `public`**: Định kiểu đầu trang, chân trang, trang chủ, danh mục sản phẩm công khai và trang chi tiết sản phẩm công khai.
  3. **Phân vùng `workspace`**: Định kiểu khung xác thực, không gian làm việc của **Người dùng** (hồ sơ cá nhân, soạn thảo Mẫu số 01, đơn vị đăng ký), **Giám khảo** (danh sách chấm, phiếu chấm điểm, xem minh chứng) và **Chủ trì** / **Quản trị** (khung quản trị, bảng danh sách, bộ lọc, hộp thoại, tổng quan và báo cáo).
  4. **Phân vùng `print`**: Toàn bộ định kiểu phiếu in OCOP, thanh công cụ xem trước bản in và khối `@media print`, luôn được nạp cuối cùng để bảo đảm quy tắc in ấn thắng toàn bộ quy tắc màn hình.
- **Bất biến thứ tự cascade và SSR**: Khi tách các khối hiện đang xen kẽ theo miền, rà soát mọi bộ chọn cùng nhắm tới một class ở nhiều vị trí để bảo toàn kết quả cascade trước và sau khi tách (không thay đổi điểm ảnh hiển thị). Giữ nguyên cơ chế một tệp định kiểu đầu vào duy nhất để plugin SSR phát triển, bản build sản xuất và máy chủ SSR vẫn trích xuất và gắn cùng một stylesheet mà không cần sửa luồng nạp tài nguyên SSR.

---

## Testing Decisions

- **Nguyên tắc kiểm thử**: Kiểm thử tại các seam hành vi bên ngoài có sẵn ở mức cao nhất — biên dịch TypeScript, đầu ra đóng gói client + SSR, phản hồi HTML/CSS của máy chủ SSR, kiểm thử định tuyến/ranh giới API/đơn vị hiện hành, kiểm thử bố cục in A4 tự động và quan sát giao diện thực tế trên cửa sổ ứng dụng đang chạy. Không viết test khóa vào tên nội bộ hay số dòng CSS.
- **Bốn seam kiểm thử chính**:
  1. **Seam biên dịch và hợp đồng kiểu (`in-process`)**: Chạy kiểm tra kiểu chính của `@ocop/web` (bảo đảm không đứt import sau khi xóa 41 tệp và tệp kiểm tra hợp đồng API vẫn biên dịch xanh) cùng kiểm tra kiểu riêng của hợp đồng biểu mẫu 8 controller (`tsconfig.form-tests.json`) và kiểm tra định dạng mã (`format:check`).
  2. **Seam đóng gói client + SSR và kiểm chứng web hiện có**: Chạy bản build đầy đủ của `@ocop/web` (cả client lẫn server SSR), toàn bộ bộ unit test web hiện hành, cùng các kịch bản kiểm tra định tuyến, proxy, ranh giới API, SSR trang chủ, SSR danh mục, SSR chi tiết sản phẩm, tích hợp SEO và máy chủ sau khi build (`built-server`) để bảo đảm tệp stylesheet duy nhất vẫn được phát hành và nạp đúng.
  3. **Seam bố cục in ấn A4 tự động**: Chạy kịch bản kiểm tra bố cục bản in trên trình duyệt thực tế cho cả phiếu đăng ký và phiếu tổng hợp kết quả qua các độ rộng 320px–1440px và chế độ `@media print` xuất PDF một trang A4, xác nhận không tràn ngang, thanh công cụ căn giữa chuẩn và ẩn đúng phần tử không in.
  4. **Seam kiểm chứng giao diện trực tiếp (`agent-desktop`)**: Mở và kiểm tra trực tiếp trên cửa sổ trình duyệt đang chạy các màn hình chịu ảnh hưởng (trang công khai, trang lỗi 403, các màn hình quản trị có thẻ `h2`/`h3`/`p` bật lại utility Tailwind, trình soạn thảo hồ sơ, trang chấm điểm + xem ảnh lightbox và bản xem trước in), đối chiếu trực quan sau bước sửa `@layer base` và xác nhận không lệch hiển thị sau bước tách 4 phân vùng CSS.
- **Tiền lệ kiểm thử trong codebase**: Các kịch bản kiểm tra web và kiểm chứng giao diện đã ghi nhận trong `PROGRESS.md` và thư mục `docs/verification/`.

---

## Out of Scope

- Không gỡ bỏ gói `cmdk` khỏi cấu hình phụ thuộc của `@ocop/web` và không cập nhật `pnpm-lock.yaml`.
- Không xóa 5 field controller chưa có nơi gọi ngoài bài kiểm tra hợp đồng, không sửa hoặc nới `form-contract.typecheck`, và không chuyển đổi 24 trang hiện hữu đang sử dụng `form-field` sang `useAppForm`.
- Không tái cấu trúc 156 bộ chọn `[data-admin-ui='true']`, không xóa các `!important` phục vụ `@media print`, `prefers-reduced-motion` hay combobox.
- Không tách CSS thành nhiều tệp tải riêng theo route ở runtime làm thay đổi kiến trúc nạp stylesheet của SSR.
- Không chỉnh sửa mã backend (`@ocop/api`), gói dùng chung (`@ocop/shared`), lược đồ cơ sở dữ liệu hay các hạng mục kiến trúc khác ngoài Mục 8.

---

## Further Notes

- Phân rã công việc tự nhiên thành 3 lát cắt độc lập/tuần tự gọn trong từng phiên:
  1. Xóa 41 tệp vỏ chết và đồng bộ `AGENTS.md` (không có rủi ro hiển thị CSS, độc lập hoàn toàn với các lát cắt CSS).
  2. Bọc reset Tailwind v4 vào `@layer base`, gỡ modifier `!` thừa và xóa 96 class CSS chết (độc lập với lát cắt 1; tập trung toàn bộ thay đổi hiển thị có chủ đích tại một chỗ để kiểm chứng trực quan rõ ràng).
  3. Tách bảng định kiểu đã dọn sạch thành 4 phân vùng CSS theo miền (`tokens`, `public`, `workspace`, `print`) qua `@import` (bị chặn bởi lát cắt 2; tuân thủ bất biến không thay đổi điểm ảnh hiển thị và giữ nguyên bundle SSR).
- Mọi kết quả kiểm thử tự động và kiểm tra giao diện trực tiếp phải được ghi nhận bằng chứng vào `PROGRESS.md` và bình luận lên từng ticket trước khi đóng ticket.
