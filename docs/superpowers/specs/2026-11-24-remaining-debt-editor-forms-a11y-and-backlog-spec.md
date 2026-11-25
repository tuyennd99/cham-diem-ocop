# Đặc tả: Xử lý Tồn đọng Sau Rà soát Kiến trúc — Tách Trình soạn thảo Hồ sơ, Chuẩn hóa Biểu mẫu Quản trị, Khả năng Tiếp cận & Mật độ UI, và Hoàn tất Kiểm chứng Backlog

**Trạng thái:** Đã chốt phạm vi, seam kiểm thử và phân rã ticket với người dùng sau khi hoàn tất 8 phần rà soát kiến trúc (`#68`–`#105`). Không phát sinh migration cơ sở dữ liệu và không thay đổi hợp đồng HTTP API.

---

## Problem Statement

Sau khi hoàn tất 8 đợt chuẩn hóa kiến trúc (`#68`–`#105`), toàn bộ lõi phân quyền, phân công giám khảo, khóa giao dịch, xóa cache, lọc/phân trang và máy trạng thái xác thực/chấm điểm đã ổn định. Tuy nhiên, hệ thống vẫn còn bốn cụm vấn đề tồn đọng ảnh hưởng trực tiếp tới khả năng bảo trì, trải nghiệm sử dụng trên thiết bị di động/bàn phím và độ tin cậy của công cụ quản lý công việc:

1. **Trình soạn thảo hồ sơ sản phẩm (`ProductDraftEditor`) vẫn là thành phần đơn khối lớn nhất toàn dự án (~2.043 dòng)**:
   - Dù trang chi tiết hồ sơ đã tách tab và tách hoàn toàn không gian **Người dùng** khỏi **Quản trị** / **Chủ trì**, trình soạn thảo tạo và sửa hồ sơ theo Mẫu số 01 vẫn gộp chung trong một thành phần bốn trách nhiệm độc lập: (a) lõi trạng thái biểu mẫu, khôi phục bản nháp, theo dõi thay đổi chưa lưu (`baseline`/`dirty`) và điều phối lưu nháp/nộp hồ sơ; (b) khối **Đơn vị đăng ký** (chọn đơn vị đã lưu, lưu nhanh đơn vị mới, thông tin chủ thể và **Địa bàn**); (c) khối **Thông tin sản phẩm** theo Mẫu số 01; và (d) khối **Tệp ảnh và minh chứng** (tải lên, xem trước, xóa tệp theo vai trò).
   - Kích thước lớn khiến mọi thay đổi trên một khối dễ gây hồi quy cho luồng giữ giá trị đang nhập khi tải lại dữ liệu, nộp hồ sơ bị lỗi giữa chừng hoặc điều hướng ra ngoài.

2. **Năm biểu mẫu/hộp thoại quản trị CRUD vẫn dùng trạng thái thủ công rời rạc thay vì hợp đồng biểu mẫu dùng chung (`useAppForm`)**:
   - Trong khi luồng xác thực, cấu hình đơn vị đăng ký, cấu hình **Địa bàn** và trình soạn thảo hồ sơ đã thống nhất qua `useAppForm` cùng 8 field controller dùng chung, năm màn hình/hộp thoại quản trị gồm quản lý tài khoản (`UserEditorDialog`), quản lý vai trò nhân sự (`StaffRolesPanel`), quản lý đơn vị công tác (`OrganizationUnitsPanel`), quản lý nhóm sản phẩm (`AdminProductGroupsPage`) và hộp thoại phân loại sản phẩm (`CategoryEditorDialog`) vẫn tự quản lý nhiều state rời và `<form>` thủ công.
   - Cách làm rời rạc gây thiếu nhất quán trong hiển thị lỗi trường bắt buộc, ánh xạ lỗi trả về từ API, cảnh báo dữ liệu chưa lưu và kiểm soát thao tác tạo/sửa/đổi quyền/khóa/đặt lại mật khẩu.

3. **Khả năng tiếp cận (vòng focus, vùng chạm mobile 44×44 px) còn khe hở kỹ thuật và thiếu lớp kiểm chứng tự động theo vai trò**:
   - Tầng CSS nền đặt vòng tiêu điểm `:focus-visible` chỉ dày `1px` cho phần tử ngoài vùng biểu mẫu quản trị, thấp hơn ngưỡng nhìn thấy rõ tối thiểu `2px` và độ tương phản tối thiểu `3:1`.
   - Quy tắc mobile cho vùng mật độ rộng (`comfortable`) loại trừ một số nút liên kết tệp đính kèm khỏi chiều cao chạm tối thiểu `44px`, đồng thời chưa có kiểm chứng tự động đo kích thước vùng chạm thực tế trên viewport cảm ứng `390 × 844` CSS px trong toàn bộ luồng `/my` và các hộp thoại liên quan.
   - Mật độ thu gọn (`compact`) của `/admin` ở viewport `1440 × 900` CSS px (bao gồm các hộp thoại render qua portal ngoài vỏ bố cục), điều hướng trên `/my` và `/judge`, và phản hồi thông báo lỗi toast khi mở tệp đính kèm thất bại chưa được khóa chặt bằng bài kiểm tra trình duyệt tự chạy lại được.

4. **Còn 2 bộ kiểm thử cơ sở dữ liệu chưa chạy lại trên mã nguồn hiện tại và backlog GitHub còn nhiều issue cũ chưa được dọn trạng thái**:
   - Hai bộ kiểm thử DB `seed` và `admin-foundation-migration` chưa được chạy lại trên `HEAD` sau đợt tái cấu trúc 8 phần, nên độ phủ DB mới dừng ở 18/20 bộ.
   - Nhiều issue cũ đã được triển khai và xác minh trong mã nguồn (như `#46`, `#47`, `#50` và các ticket giai đoạn trước đã hoàn tất) vẫn đang ở trạng thái mở, còn `#48`, `#49`, `#51` trùng lặp một phần với phần việc tồn đọng đã tái phạm vi, gây nhiễu khi theo dõi tiến độ.

---

## Solution

Giải quyết dứt điểm bốn cụm tồn đọng theo một đặc tả thống nhất gồm bốn lát dọc rõ ràng, không đổi hợp đồng HTTP API và không phát sinh migration cơ sở dữ liệu:

1. **Tách trình soạn thảo hồ sơ (`ProductDraftEditor`) thành lõi trạng thái thuần và ba khối giao diện nghiệp vụ có hợp đồng props tường minh**:
   - Tách toàn bộ logic dựng giá trị khởi tạo từ hồ sơ/đơn vị đăng ký, chuẩn hóa trường văn bản, so sánh thay đổi chưa lưu (`baseline`), đồng bộ tải nền và chuẩn bị payload lưu nháp/nộp hồ sơ sang một module trạng thái thuần kiểm thử được trực tiếp bằng unit test.
   - Tách phần giao diện thành ba thành phần con gắn đúng ba miền trên Mẫu số 01: khối **Đơn vị đăng ký** (chọn đơn vị có sẵn, lưu nhanh đơn vị mới qua seam `useMyRegistrationUnitMutations`, chọn **Địa bàn** qua `ProvinceCombobox` và `useAdministrativeWards`), khối **Thông tin sản phẩm**, và khối **Tệp ảnh và minh chứng**.
   - Giữ nguyên 100% hành vi hiện hành cho cả hai ngữ cảnh: **Người dùng** tạo/sửa/nộp hồ sơ của mình và **Quản trị** (có quyền ghi thay người dùng) tạo/sửa phiếu đăng ký thay người dùng.

2. **Chuẩn hóa toàn bộ năm biểu mẫu/hộp thoại quản trị CRUD sang `useAppForm` và bộ 8 field controller dùng chung**:
   - Chuyển `UserEditorDialog`, `StaffRolesPanel`, `OrganizationUnitsPanel`, `AdminProductGroupsPage` và `CategoryEditorDialog` sang `useAppForm` (giữ nguyên tên trường, ràng buộc dữ liệu, phân tách thao tác tài khoản/quyền/khóa/đặt lại mật khẩu và hợp đồng API hiện có).
   - Đồng bộ hành vi kiểm tra trường bắt buộc, chọn combobox/multi-combobox, hiển thị lỗi phản hồi từ API, cảnh báo hoặc đặt lại sạch dữ liệu chưa lưu khi đóng/chuyển bản ghi và trạng thái đang lưu.

3. **Khép chặt quy tắc vòng focus, vùng chạm mobile 44×44 px, mật độ theo vai trò và khóa bằng kiểm tra Playwright tái chạy được**:
   - Nâng vòng tiêu điểm `:focus-visible` chuẩn trên toàn bộ nút, ô nhập, ô chọn và combobox (cả trên trang và trong hộp thoại) đạt độ dày tối thiểu `2 CSS px` với độ tương phản tối thiểu `3:1` so với nền liền kề, dùng đúng hệ thống token màu và thang breakpoint hiện có.
   - Rà soát và vá mọi nút, nút biểu tượng, ô nhập, ô chọn và nút liên kết thao tác trong luồng `/my` (gồm cả trình soạn thảo đã tách và hộp thoại liên quan) đạt vùng chạm tối thiểu `44 × 44 CSS px` ở viewport cảm ứng `390 × 844 CSS px`.
   - Bảo đảm mật độ thu gọn chỉ áp dụng cho `/admin` (kể cả hộp thoại portal ở `1440 × 900 CSS px`), giữ ổn định điều hướng/menu trên `/my` và `/judge`, và giữ cơ chế thông báo toast lỗi thống nhất khi mở tệp hoặc ảnh đính kèm thất bại.
   - Bổ sung một script kiểm tra trình duyệt Playwright độc lập (theo khuôn mẫu kiểm tra bố cục in hiện có) để đo tự động vùng chạm, vòng focus, mật độ và toast lỗi tệp.

4. **Hoàn tất 20/20 bộ kiểm thử DB trên `HEAD` và vệ sinh backlog GitHub**:
   - Chạy xác minh hai bộ kiểm thử DB `seed` và `admin-foundation-migration` trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432`, tuyệt đối không chạm cổng tunnel cloud) và ghi nhận kết quả đầy đủ vào nhật ký tiến độ `PROGRESS.md`.
   - Đối chiếu bằng chứng thực tế để đóng các issue đã hoàn tất hoàn toàn (`#46`, `#47`, `#50`), cập nhật liên kết thay thế cho `#48`, `#49`, `#51` (và đóng khi các ticket thay thế hoàn tất hoặc theo xác nhận), đồng thời rà soát lập bảng đối chiếu minh bạch cho các issue giai đoạn trước (`#1`–`#45`) để người dùng hoặc quy trình đóng gọn những mục đã nghiệm thu.

---

## User Stories

1. Là **Người dùng** lập hồ sơ sản phẩm mới, tôi muốn chọn nhanh một đơn vị đăng ký đã lưu trong cấu hình chung, để toàn bộ thông tin chủ thể và **Địa bàn** được điền chính xác mà không sinh mục trùng lặp.
2. Là **Người dùng** lập hoặc chỉnh sửa hồ sơ nháp, tôi muốn lưu nhanh thông tin đơn vị đăng ký đang nhập thành một đơn vị dùng lại ngay trong trình soạn thảo, để tái sử dụng cho các hồ sơ sản phẩm tiếp theo.
3. Là **Người dùng** đang điền dở biểu mẫu Mẫu số 01, tôi muốn giá trị đang nhập được bảo toàn khi dữ liệu nền tải lại hoặc khi thao tác nộp hồ sơ gặp lỗi giữa chừng, để tôi không bị mất công sức nhập liệu.
4. Là **Người dùng** tải lên hoặc xóa ảnh sản phẩm và tệp minh chứng trong trình soạn thảo, tôi muốn thao tác tệp phản hồi rõ ràng trạng thái đang tải, lỗi và danh sách hiện có, để kiểm soát đủ tài liệu trước khi nộp.
5. Là **Người dùng**, tôi muốn lưu bản nháp hoặc nộp luôn hồ sơ ngay từ trình soạn thảo, để hoàn tất việc đăng ký một cách liền mạch.
6. Là **Quản trị** có quyền tạo và sửa phiếu đăng ký thay người dùng, tôi muốn mở đúng trình soạn thảo hồ sơ đó với ngữ cảnh quản trị để tạo mới hoặc hiệu chỉnh hồ sơ mà không bị trộn trạng thái hay mất dữ liệu.
7. Là kỹ sư phát triển bảo trì trình soạn thảo hồ sơ, tôi muốn lõi trạng thái, khối đơn vị đăng ký, khối thông tin sản phẩm và khối minh chứng được tách thành các module gọn gàng có hợp đồng props rõ ràng và có unit test độc lập, để chỉnh sửa một phần không gây hồi quy phần khác.
8. Là **Quản trị** quản lý tài khoản nội bộ và tài khoản **Người dùng**, tôi muốn tạo/sửa tài khoản, cấu hình vai trò nhân sự, khóa/mở tài khoản và đặt lại mật khẩu qua biểu mẫu thống nhất theo `useAppForm`, để thông báo lỗi trường, lỗi API và trạng thái dữ liệu chưa lưu nhất quán và tách bạch giữa các thao tác nhạy cảm.
9. Là **Quản trị** cấu hình vai trò nhân sự tùy biến, tôi muốn tạo và cập nhật vai trò cùng tập quyền chi tiết bằng biểu mẫu `useAppForm`, để việc kiểm tra hợp lệ và phản hồi lỗi nhất quán với các màn hình quản trị khác.
10. Là **Quản trị** quản lý đơn vị công tác gắn với **Cơ quan chủ trì quản lý**, tôi muốn tạo và chỉnh sửa đơn vị công tác qua biểu mẫu `useAppForm`, để không gặp lỗi trạng thái cũ còn sót khi chuyển giữa các bản ghi.
11. Là **Quản trị** quản lý danh mục nhóm sản phẩm và phân loại sản phẩm, tôi muốn biểu mẫu tạo/sửa nhóm sản phẩm và hộp thoại phân loại dùng `useAppForm`, để kiểm tra trường bắt buộc và lỗi trùng lặp/ràng buộc từ API rõ ràng ngay tại từng trường.
12. Là **Người dùng** sử dụng điện thoại di động (`390 × 844` CSS px) để kê khai hồ sơ và tải minh chứng trong khu vực `/my`, tôi muốn mọi nút bấm, nút biểu tượng, ô nhập và điều khiển chọn (cả trên trang lẫn trong hộp thoại) có vùng chạm tối thiểu `44 × 44` CSS px, để thao tác chính xác bằng ngón tay mà không bấm nhầm.
13. Là **Người dùng**, **Chủ trì**, **Giám khảo** hoặc **Quản trị** điều hướng bằng bàn phím (`Tab`), tôi muốn mọi nút, ô nhập và ô chọn trên trang cũng như trong hộp thoại hiển thị vòng focus rõ ràng dày ít nhất `2 CSS px` với tương phản tối thiểu `3:1`, để luôn nhận biết vị trí con trỏ bàn phím.
14. Là **Quản trị** hoặc **Chủ trì** làm việc trên màn hình máy tính (`1440 × 900` CSS px) trong khu vực `/admin`, tôi muốn chế độ mật độ thu gọn áp dụng nhất quán cho cả bảng dữ liệu lẫn các hộp thoại render qua portal, trong khi điều hướng và menu của `/my` và `/judge` vẫn giữ nguyên hành vi ổn định.
15. Là **Người dùng**, **Chủ trì**, **Giám khảo** hoặc **Quản trị** khi mở tệp minh chứng hoặc ảnh đính kèm bị lỗi (mất tệp, mất mạng, hết phiên hoặc lỗi máy chủ), tôi muốn thấy thông báo lỗi dạng toast thống nhất thay vì hộp thoại chặn trình duyệt và vẫn tiếp tục thao tác được trên màn hình hiện tại.
16. Là người duy trì dự án, tôi muốn toàn bộ 20/20 bộ kiểm thử DB trên `HEAD` đều có bằng chứng chạy xanh và trạng thái issue trên GitHub phản ánh đúng thực tế mã nguồn (không còn các issue cũ đã hoàn thành bị bỏ mở), để mọi phiên làm việc tiếp theo có điểm xuất phát tin cậy.

---

## Implementation Decisions

### 1. Phân tách trình soạn thảo hồ sơ (`ProductDraftEditor`)
- **Lõi trạng thái và chuyển đổi thuần (pure domain core)**: Tách các hàm chuẩn hóa giá trị biểu mẫu Mẫu số 01, chuyển đổi giữa dữ liệu hồ sơ/đơn vị đăng ký với giá trị biểu mẫu, so sánh bình đẳng bản chụp nền (`baseline`) để phát hiện thay đổi chưa lưu, quyết định khi nào được phép đồng bộ lại từ dữ liệu máy chủ mà không ghi đè dữ liệu người dùng đang sửa dở, và tạo payload gửi lưu nháp/nộp hồ sơ sang một module thuần TypeScript không phụ thuộc React DOM.
- **Ba thành phần con theo khối nghiệp vụ**:
  - **Khối Đơn vị đăng ký**: nhận form instance hoặc hợp đồng props hẹp cho thao tác chọn đơn vị đã lưu, điền tự động thông tin chủ thể và **Địa bàn**, gọi mutation lưu nhanh đơn vị mới qua seam `useMyRegistrationUnitMutations`, và dùng chung `ProvinceCombobox` + `useAdministrativeWards`.
  - **Khối Thông tin sản phẩm**: hiển thị và kiểm tra các trường sản phẩm Mẫu số 01 (tên, phân loại, năm đánh giá, loại hình đăng ký, mô tả và thông tin bổ sung) gắn với hợp đồng `useAppForm`.
  - **Khối Tệp ảnh và minh chứng**: quản lý chọn tệp, hiển thị ảnh đại diện và danh sách minh chứng, mở tệp có phản hồi toast lỗi thống nhất, và xóa/tải lên tệp theo đúng chế độ **Người dùng** hoặc **Quản trị**.
- **Bảo toàn hành vi**: Không thay đổi route URL, search params điều hướng quay lại, quyền truy cập hoặc hợp đồng API hồ sơ; giữ nguyên seam mutation qua `queries/` (không gọi trực tiếp lớp `*Api` từ thành phần UI).

### 2. Chuẩn hóa 5 biểu mẫu quản trị sang `useAppForm`
- **Phạm vi chính xác 5 biểu mẫu CRUD quản trị**: `UserEditorDialog`, `StaffRolesPanel`, `OrganizationUnitsPanel`, `AdminProductGroupsPage` và `CategoryEditorDialog`. Các thanh tìm kiếm/lọc GET trên bảng danh sách giữ nguyên dạng lọc nhẹ, không ép dùng `useAppForm`.
- **Hợp đồng thống nhất**:
  - Mọi trường nhập liệu, vùng văn bản, ô chọn đơn, combobox, multi-combobox và checkbox đều đi qua `useAppForm` cùng bộ 8 field controller dùng chung (`TextField`, `PasswordField`, `TextareaField`, `CheckboxField`, `SelectField`, `ComboboxField`, `MultiComboboxField`, `DateRangeField`).
  - Riêng `UserEditorDialog` bắt buộc giữ tách biệt rõ ràng bốn luồng nghiệp vụ độc lập: (a) tạo/sửa thông tin tài khoản, (b) cập nhật vai trò/quyền nhân sự, (c) khóa/mở tài khoản, và (d) đặt lại mật khẩu; không gộp payload hay làm thay đổi endpoint API.
  - Chuẩn hóa vòng đời mở/đóng hộp thoại: khởi tạo lại giá trị mặc định sạch theo bản ghi đang chọn, xóa thông báo lỗi cũ, phát hiện và xử lý rõ dữ liệu chưa lưu, và ánh xạ lỗi xác thực từ API (`messageOf` / lỗi theo trường) ngay trên biểu mẫu.

### 3. Vùng chạm mobile, vòng focus, mật độ UI và phản hồi tệp
- **Vòng focus chuẩn hóa**:
  - Nâng quy tắc `:focus-visible` mặc định ở lớp nền từ `1px` lên tối thiểu `2px` (với `outline-offset` phù hợp) bằng token màu `--ring` / `--admin-focus` hiện có và xác minh độ tương phản thực tế đạt tối thiểu `3:1` trên mọi nền liền kề (`--bg`, `--surface`, `--surface-soft`, hộp thoại).
  - Bảo đảm mọi ô chọn (`Select`, `Combobox`, `MultiCombobox`), nút, nút biểu tượng và liên kết thao tác đều hiển thị vòng focus khi duyệt bằng phím `Tab` cả trên trang lẫn trong hộp thoại.
- **Vùng chạm mobile `44 × 44` CSS px cho luồng `/my`**:
  - Ở viewport cảm ứng `390 × 844` CSS px (và điều kiện `pointer: coarse`), toàn bộ nút, nút biểu tượng, ô nhập, ô chọn, nút xóa/gỡ thẻ chọn và nút liên kết thao tác tệp trong luồng `/my` và hộp thoại liên quan phải có kích thước hộp chạm thực tế đạt tối thiểu `44 × 44` CSS px. Rà soát đặc biệt các trường hợp đang bị loại trừ như nút liên kết tệp đính kèm, nút đóng hộp thoại, nút xóa chip combobox và nút hành động trong trình tải tệp.
- **Mật độ theo vai trò và hộp thoại portal**:
  - Giữ cơ chế gắn `data-density="compact"` trên phần tử gốc tài liệu cho tuyến `/admin` và `data-density="comfortable"` cho tuyến `/my`, bảo đảm các hộp thoại render qua portal ngoài vỏ bố cục vẫn kế thừa đúng mật độ thu gọn ở `/admin` (`1440 × 900` CSS px) và mật độ rộng rãi ở `/my`, đồng thời không áp đặt mật độ thu gọn sang `/judge`.
- **Phản hồi lỗi mở tệp**:
  - Duy trì quy tắc cấm hoàn toàn `window.alert` trong mã nguồn web; mọi lỗi mở tệp hoặc ảnh đính kèm trên các không gian vai trò đều hiển thị thông báo toast lỗi thống nhất và giữ người dùng tiếp tục thao tác trên màn hình hiện hành.

### 4. Xác minh 2 bộ DB test còn sót và dọn backlog GitHub
- **Môi trường kiểm thử an toàn**: Chạy hai bộ kiểm thử DB `seed` và `admin-foundation-migration` trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432`) với schema tạm tự dọn, tuyệt đối không dùng cổng tunnel cloud (`127.0.0.1:15432`).
- **Quy tắc vệ sinh issue GitHub**:
  - Không đóng issue nếu thiếu bằng chứng xác minh cụ thể (commit hoặc kết quả lệnh kiểm tra).
  - Đóng kèm bình luận bằng chứng cho các issue cũ đã giải quyết hoàn toàn (`#46`, `#47`, `#50`).
  - Ghi nhận quan hệ kế thừa/thay thế đối với `#48`, `#49`, `#51` sang các ticket con mới tương ứng của đặc tả này (chỉ đóng `#48`, `#49`, `#51` sau khi kiểm chứng và hoàn tất ticket tương ứng hoặc khi có xác nhận rõ ràng).
  - Lập bảng đối chiếu trạng thái thực tế của nhóm issue giai đoạn trước (`#1`–`#45`) ghi vào nhật ký tiến độ hoặc báo cáo để quyết định đóng gọn các mục đã nghiệm thu.

---

## Testing Decisions

### Nguyên tắc kiểm thử
- Chỉ kiểm thử hành vi bên ngoài nhìn thấy được (trạng thái hiển thị, giá trị trường, yêu cầu API/mutation, kích thước hộp chạm DOM, thuộc tính vòng focus tính toán được, thông báo lỗi toast và kết quả truy vấn DB), không kiểm thử chi tiết nội bộ cài đặt (tên biến state nội bộ hay số lần render).
- Ưu tiên tái sử dụng các seam kiểm thử sẵn có ở mức cao nhất:

### Các module và seam kiểm thử
1. **Lõi trình soạn thảo hồ sơ (`ProductDraftEditor`)**:
   - **Unit test thuần (`node --test`)**: kiểm thử module lõi trạng thái (dựng giá trị khởi tạo, chọn đơn vị đăng ký, phát hiện thay đổi chưa lưu, giữ giá trị đang nhập khi tải nền hoặc lỗi nộp giữa chừng, tạo payload lưu nháp/nộp). Kế thừa tiền lệ từ bộ kiểm thử lưu nháp hồ sơ hiện có (`product-draft-save`).
   - **Kiểm thử giao diện trực tiếp (Playwright + MCP `agent-desktop`)**: luồng tạo mới, lưu nháp, tải lại, chọn/lưu nhanh đơn vị đăng ký, tải/xem/xóa minh chứng và nộp hồ sơ cho cả **Người dùng** và **Quản trị**.
2. **Năm biểu mẫu quản trị (`useAppForm`)**:
   - **Kiểm tra kiểu tĩnh**: `pnpm typecheck` và kiểm tra TypeScript chuyên biệt cho hợp đồng biểu mẫu (`tsconfig.form-tests.json`).
   - **Unit test & kiểm thử trình duyệt**: xác nhận kiểm tra trường bắt buộc, chọn combobox/multi-combobox, hiển thị lỗi trả về từ API, cảnh báo/đặt lại dữ liệu chưa lưu và lưu thành công; xác nhận riêng cho `UserEditorDialog` rằng 4 luồng (tạo/sửa, quyền nhân sự, khóa/mở, đặt lại mật khẩu) vẫn tách biệt và giữ nguyên hợp đồng API.
3. **Vùng chạm mobile, vòng focus, mật độ và lỗi mở tệp**:
   - **Script kiểm tra Playwright tái chạy được** (theo tiền lệ script kiểm tra bố cục in `print-layout.check.cjs`):
     - Tại viewport cảm ứng `390 × 844` CSS px trên các tuyến `/my` (danh sách, tạo/sửa hồ sơ đã tách, chi tiết hồ sơ, cấu hình chung và hộp thoại mở từ các màn hình này): quét DOM xác nhận mọi phần tử tương tác (`button`, `input`, `select`, `textarea`, `[role="combobox"]`, nút đóng hộp thoại, nút tệp) đều có `width >= 44` và `height >= 44` CSS px.
     - Dùng bàn phím `Tab` qua các ô chọn trên trang và trong hộp thoại: đọc computed style xác nhận vòng focus hiển thị, `outlineWidth >= 2px` (hoặc ring tương đương `>= 2px`) và tính toán tỷ lệ tương phản WCAG `>= 3:1` so với màu nền liền kề.
     - Tại viewport `1440 × 900` CSS px trên `/admin`: xác nhận `data-density="compact"` áp dụng nhất quán cho cả màn hình chính lẫn hộp thoại render qua portal; kiểm tra điều hướng/menu trên `/my` và `/judge` không bị ảnh hưởng.
     - Giả lập lỗi HTTP khi mở tệp hoặc ảnh đính kèm: xác nhận toast lỗi hiển thị, không gọi `window.alert`, và trang vẫn thao tác tiếp được bình thường.
4. **Kiểm thử DB còn sót**:
   - Chạy hai bộ kiểm thử `seed` và `admin-foundation-migration` bằng runner `test:db` trên PostgreSQL cục bộ cô lập và xác nhận 0 lỗi, 0 schema rác còn sót.

---

## Out of Scope

- **Gỡ tính năng Sự kiện (`#9`)**: giữ nguyên cột `eventName`, khoảng thời gian hiệu lực/đăng ký của `Locality` và trang quản trị Sự kiện theo nguyên tắc chỉ gỡ khi được giao riêng.
- **Gỡ phân công cũ theo phân loại (`JudgeAssignment`) và dữ liệu chuyển đổi cũ (`LegacyCategoryMetadata`, `LegacyProductGroupMetadata`)**: vẫn giữ để tương thích hồ sơ cũ.
- **Chuyển cơ chế lưu access token từ `localStorage` sang `httpOnly` cookie**: là thay đổi kiến trúc xác thực/CORS/SSR riêng biệt.
- **Chuyển đổi biểu mẫu tài khoản cá nhân (`AccountPage`, `ChangePasswordPage`)**: nằm ngoài phạm vi 5 biểu mẫu quản trị CRUD của đợt này.
- **Thay đổi quy tắc nghiệp vụ OCOP** (tính điểm, ngưỡng sao, trạng thái công bố theo Quyết định 26/2026/QĐ-TTg), **thay đổi hợp đồng HTTP API**, **thêm migration DB**, hoặc **sửa trực tiếp tệp sinh tự động `routeTree.gen.ts`**.

---

## Further Notes

- **Thứ tự thực hiện đề xuất (song song hóa tối đa)**:
  - **Làn song song ngay lập tức (không phụ thuộc nhau)**:
    - Ticket 1: Tách trình soạn thảo hồ sơ (`ProductDraftEditor`).
    - Ticket 2: Chuẩn hóa 5 biểu mẫu quản trị sang `useAppForm`.
    - Ticket 4: Chạy 2 bộ DB test còn sót (`seed`, `admin-foundation-migration`) và vệ sinh backlog GitHub.
  - **Làn chốt cuối (bị chặn bởi Ticket 1 và Ticket 2)**:
    - Ticket 3: Vá vòng focus `>= 2px`, vùng chạm mobile `44 × 44` px và bổ sung kiểm tra Playwright tự động cho mật độ và lỗi tệp trên toàn bộ màn hình đã cập nhật.
- **Quan hệ với các issue cũ đang mở**:
  - Ticket 1 kế thừa và hoàn thiện phần còn lại của `#51`.
  - Ticket 2 kế thừa và mở rộng cập nhật phạm vi thực tế của `#48` (bổ sung thêm `StaffRolesPanel` phát sinh sau tái cấu trúc RBAC).
  - Ticket 3 kế thừa và khóa chặt tiêu chí nghiệm thu của `#49` bằng kiểm tra Playwright đo tự động.
  - Ticket 4 xác minh phần DB test chưa chạy lại trên `HEAD` và dọn dẹp trạng thái các issue đã hoàn thành (`#46`, `#47`, `#50`, đồng thời đối chiếu danh sách `#1`–`#45` và liên kết khép `#48`/`#49`/`#51` khi hoàn tất).
- **An toàn dữ liệu**: Tuyệt đối không chạy seed, migration hoặc `test:db` khi `DATABASE_URL` trỏ vào cổng tunnel cloud `127.0.0.1:15432`; mọi thao tác kiểm thử phải chạy trên PostgreSQL cục bộ cô lập `127.0.0.1:5432`.
