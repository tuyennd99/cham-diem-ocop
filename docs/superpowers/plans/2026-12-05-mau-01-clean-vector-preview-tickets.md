# Ticket con cho #126 — Bản dựng sạch Mẫu số 01

Ngày: 05/12/2026.

Nguồn: [#126](https://github.com/tuyennd99/cham-diem-ocop/issues/126), đã đọc
toàn bộ nội dung và bình luận (không có). Người dùng đã duyệt ba ticket và
phụ thuộc 1 → 2 → 3; đã xuất bản lên GitHub.

| Phần | Ticket | Phụ thuộc native | Nhãn |
| --- | --- | --- | --- |
| 1 | [#127](https://github.com/tuyennd99/cham-diem-ocop/issues/127) | Không có | ready-for-agent |
| 2 | [#128](https://github.com/tuyennd99/cham-diem-ocop/issues/128) | #127 | ready-for-agent |
| 3 | [#129](https://github.com/tuyennd99/cham-diem-ocop/issues/129) | #128 | ready-for-agent |

Cả ba có quan hệ sub-issue native với #126. Đã đọc lại API GitHub để xác
minh đúng ba ticket con, nhãn và hai cạnh phụ thuộc; nội dung, tiêu đề và
trạng thái mở của #126 giữ nguyên.

## Phạm vi chung

- Ba lát cắt có đầu ra PDF/PNG kiểm chứng được; không tách riêng công việc
  font, nội dung, tọa độ và kiểm thử thành các ticket ngang.
- Dùng pdfme 6.2.8 và công cụ đo/render đã có, trong khu vực thử riêng.
- Không cần bước refactor ứng dụng: bản thử độc lập, không import vào luồng in.
- Không sửa ứng dụng, DB, dependency gốc, snapshot, #112 hoặc #113.
- Đã tạo ba ticket con của #126, gắn `ready-for-agent` và liên kết phụ thuộc
  native trên GitHub. Không sửa nội dung hoặc đóng issue cha.
- Mỗi ticket có kiểm tra đầu ra của chính mình; không hoãn toàn bộ kiểm thử
  sang ticket cuối. Trước khi đóng phải comment bằng chứng theo quy ước dự án.
- Nguồn PDF có hash được ghim trong #126; người nhận việc phải xác nhận có
  đúng tệp nguồn và các biến thể Times New Roman cần dùng trước khi dựng.
  Không mặc định tệp cục bộ đã có trên máy agent khác, không đưa font vào Git.

## 1. Xuất Mẫu số 01 trắng bằng Times New Roman và nét vector

### Parent

Đặc tả dựng lại Mẫu số 01 sắc nét — #126.

### What to build

Người dùng mở được một PDF mẫu trắng hai trang A4, rõ chữ, thẳng hàng,
đúng nội dung và bố cục nguồn, cùng ảnh riêng từng trang và ảnh đặt cạnh nguồn.

### Acceptance criteria

- [ ] Xác minh hash nguồn của #126; dùng đúng trang vật lý 149–150 làm
  tham chiếu. Ghi nhận cách quy chiếu về A4, không thay tệp nguồn.
- [ ] Xuất đúng hai trang 210×297 mm, số trang in 2–3; không dùng ảnh scan
  làm nền hoặc raster hóa chữ. Có thể trích toàn bộ chữ cố định từ PDF.
- [ ] Nhúng Times New Roman thường/đậm/nghiêng đúng chỗ, đầy đủ tiếng Việt;
  font thiếu hoặc thiếu glyph được báo rõ, không âm thầm thay font.
- [ ] Giữ tiêu đề, quốc hiệu/tiêu ngữ, năm mục, cam đoan, chú thích số 1,
  vùng ký/ngày tháng; trang sau đủ hai khối tiếp nhận, công thức PĐK có Đ,
  mã tỉnh/mã xã/năm và khoảng trống ký. Đối chiếu nguyên văn trực tiếp nguồn.
- [ ] Dòng chấm, ô chọn, bốn đường kẻ của hai trang sắc nét, nằm ngang;
  mọi ô dữ liệu và ba ô loại đăng ký để trống, không mang bụi hoặc nhiễu scan.
- [ ] So vị trí các mốc theo #126 (mục tiêu sai lệch không quá 2 mm), ghi
  kết quả đo và sửa lệch vượt ngưỡng; không đòi trùng nhiễu nguồn ở cấp pixel.
- [ ] Xuất PNG từng trang và hai ảnh nguồn/bản trắng cùng tỷ lệ, render
  ít nhất 200 DPI; xem trực quan cả hai trang, vùng chữ ký và chú thích nhỏ.
- [ ] Có một lệnh tái tạo và kiểm tra PDF thực: A4, số trang, chữ, font
  nhúng, không có ảnh quét và không tràn trang. Ghi output làm bằng chứng.

### Blocked by

Không có (bắt đầu được ngay khi đã xác nhận có nguồn đúng hash và font).

## 2. Xuất Mẫu số 01 điền dữ liệu kiểm thử và giữ trống đúng nghĩa

### Parent

Đặc tả dựng lại Mẫu số 01 sắc nét — #126.

### What to build

Người dùng xem được PDF hai trang đã điền dữ liệu giả lập, các biến thể loại
đăng ký và trường thiếu dữ liệu; có ảnh đối chiếu để xem chữ điền có đúng vị trí.

### Acceptance criteria

- [ ] Dùng cùng mô tả mẫu trắng của ticket 1, không chép thành bộ chữ/nét
  cố định thứ hai và không đổi bố cục của mẫu trắng.
- [ ] Dữ liệu giả lập từ bản thử trước được ghi rõ trong tài liệu/tên tệp;
  không gọi DB/API hồ sơ thật và không thêm watermark vào hai trang chính.
- [ ] Bản điền thường có đủ tỉnh/năm, đơn vị, đại diện/chức vụ, địa chỉ,
  điện thoại/email, sản phẩm, ba cấp phân loại, loại đăng ký và số lượng mẫu.
- [ ] Các ca thường/thiếu dữ liệu đều đúng hai trang; tiếng Việt đầy đủ,
  Times New Roman nhúng; chữ không cắt dấu, đè nhãn hoặc xóa cả dòng chấm.
- [ ] Kiểm tra từng loại lần đầu/nâng hạng/đánh giá lại: chỉ đánh dấu đúng
  ô theo dữ liệu. Không có loại đăng ký thì cả ba ô giữ trống.
- [ ] Điện thoại/email/địa chỉ thiếu giữ trống và giữ dòng chấm; không lấy
  dữ liệu tài khoản bù vào, không tự in dấu gạch ngang.
- [ ] Trang cơ quan quản lý, số phiếu/ngày nhận/người tiếp nhận, ngày ký,
  chữ ký/dấu giữ trống; không điền mã nội bộ hoặc thời gian kết xuất.
- [ ] Phát hiện dữ liệu vượt vùng trước khi xuất; không tạo bản cắt chữ
  âm thầm. Hành vi phụ lục cho dữ liệu dài được hoàn thiện ở ticket 3.
- [ ] Xuất PDF bản điền, PNG từng trang, hai ảnh nguồn/bản điền cùng tỷ lệ
  ít nhất 200 DPI; so bản trắng/bản điền để kiểm tra không đổi ngoài vùng dữ liệu.
- [ ] Kiểm tra từ dữ liệu tới PDF/render thực, đối soát chuỗi và vùng chữ;
  chạy lại kiểm tra bản trắng để tránh hồi quy, ghi output làm bằng chứng.

### Blocked by

- Ticket 1 — Mẫu số 01 trắng bằng chữ và nét vector.

## 3. Giữ đủ dữ liệu dài và bàn giao bộ xem trước có kiểm tra độc lập

### Parent

Đặc tả dựng lại Mẫu số 01 sắc nét — #126.

### What to build

Người dùng mở được bản điền tên/địa chỉ dài không mất nội dung, có chỉ dẫn
và phụ lục khi vượt vùng; nhận đầy đủ bộ PDF/ảnh xem trước cùng báo cáo kiểm tra.

### Acceptance criteria

- [ ] Đo bằng font thực, ngắt dòng trong vùng viết cho phép; không thu
  nhỏ chữ vô hạn, không đẩy nội dung cố định/vùng ký hoặc đổi hai trang chính.
- [ ] Tên/địa chỉ vượt vùng ghi “Xem phụ lục” tại trường; phụ lục giữ
  nguyên giá trị tiếng Việt, gắn đúng nhãn trường và dùng Times New Roman nhúng.
- [ ] Kiểm tra dữ liệu dài từ fixture trước và chuỗi liền khó ngắt;
  nếu vượt khả năng phụ lục của bản thử thì báo rõ và không xuất PDF mất chữ.
- [ ] Hai trang chính vẫn là số in 2–3, phụ lục được tính riêng; không tạo
  trang trắng ngoài ý muốn, cắt dòng hoặc tràn trang ở phần tiếp nối.
- [ ] Chạy lại đầy đủ các ca trắng/thường/trống và ba loại đăng ký; giữ
  nội dung, A4, font, lớp chữ/vector và hình học đã đạt ở ticket 1–2.
- [ ] Bàn giao PDF trắng, PDF điền thường, PDF dài, PNG từng trang của bản
  trắng/thường và bốn ảnh đối chiếu đủ hai trang theo #126; kèm ảnh phụ lục
  và danh sách tệp mở được, không chỉ tên hoặc đường dẫn giả định.
- [ ] Người/agent không dựng mẫu xem nguồn và toàn bộ kết quả, chạy lại
  kiểm tra phù hợp, báo sai lệch; sửa vấn đề trong phạm vi trước bàn giao.
- [ ] Báo cáo có hash nguồn, phiên bản công cụ, lệnh và output đã chạy,
  bảng mốc hình học, sai lệch còn lại, bằng chứng review và cách tái tạo.
- [ ] Ghi rõ chưa in giấy nếu chưa kiểm chứng; hướng dẫn A4/100% nằm trong
  tài liệu, không chen trang chính. Không kết luận đã tích hợp hoặc dùng thật.
- [ ] Xác nhận bản thử vẫn độc lập, không đổi luồng in/tài nguyên ứng dụng,
  DB, dependency gốc, #112/#113; cập nhật nhật ký và comment bằng chứng trước đóng.

### Blocked by

- Ticket 2 — Mẫu số 01 điền dữ liệu kiểm thử.

## Phụ thuộc và trình tự nhận việc

Ticket 1 → Ticket 2 → Ticket 3.

Chỉ cần hai cạnh phụ thuộc trực tiếp. Ticket 3 nhận mẫu trắng qua kết quả
của ticket 2, không cần thêm một cạnh dư tới ticket 1. Không có phụ thuộc
triển khai vào #113: công việc hiện tại là bản thử độc lập.

Không giao ba ticket cho ba agent cùng sửa mẫu đồng thời. Người thực hiện
nhận phần không còn blocker; review độc lập ở cuối dùng người/agent khác.

## Prompt giao việc

Prompt thực hiện chuỗi tuần tự hoặc một ticket cụ thể nằm trong
[tài liệu giao việc](2026-12-05-mau-01-clean-vector-preview-execution-prompt.md).
Hiện #127 có thể bắt đầu; #128 và #129 còn blocker mở.
