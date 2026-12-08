# Prompt giao việc — Bản dựng sạch Mẫu số 01 (#126)

Thực hiện yêu cầu đã được người dùng chốt trong kho `tuyennd99/cham-diem-ocop`:
dựng lại Mẫu số 01 bằng toàn bộ chữ Times New Roman và nét vector sắc nét,
thẳng hàng; giữ nội dung và bố cục hai trang nguồn. Xuất bản trắng, bản điền
dữ liệu kiểm thử và ảnh đối chiếu để người dùng xem trước. Đây là bản thử
độc lập, chưa thay luồng in hiện tại.

## Thứ tự và quyền nhận việc

Đặc tả: https://github.com/tuyennd99/cham-diem-ocop/issues/126

1. #127 — Mẫu trắng hai trang:
   https://github.com/tuyennd99/cham-diem-ocop/issues/127
2. #128 — Điền dữ liệu thường/trống và loại đăng ký; bị chặn bởi #127:
   https://github.com/tuyennd99/cham-diem-ocop/issues/128
3. #129 — Dữ liệu dài, phụ lục và bàn giao có review; bị chặn bởi #128:
   https://github.com/tuyennd99/cham-diem-ocop/issues/129

Mặc định thực hiện cả chuỗi, từng ticket một. Nếu chỉ được giao một ticket
cụ thể, giới hạn việc làm ở ticket đó. Đọc lại issue và bình luận mới nhất,
kiểm tra phụ thuộc native trước khi nhận việc. Chỉ bắt đầu ticket không còn
blocker mở; lúc bắt đầu chuỗi, đó là #127. Không giao ba ticket cho ba agent
cùng sửa mẫu đồng thời.

Mỗi ticket chỉ được coi là xong khi đạt toàn bộ tiêu chí, có PDF/PNG thực và
output kiểm tra. Comment bằng chứng trước khi đóng ticket con. Đọc lại trạng
thái blocker rồi tiếp tục ticket kế tiếp trong phạm vi được giao. Giữ #126,
#112 và #113 mở; không sửa nội dung các issue này hoặc coi việc bàn giao bản
thử là đã tích hợp.

## Chuẩn bị và nguồn sự thật

1. Làm trong `D:/project/chamdiemocop`. Đọc `AGENTS.md`, `GLOSSARY.md`,
   `PROGRESS.md`, năm commit gần nhất và trạng thái thay đổi hiện có.
   Có công việc chỉnh luồng in của phiên khác; giữ nguyên các thay đổi đó.
2. Đọc toàn bộ #126 và ticket hiện tại. Tài liệu cục bộ tương ứng:
   - `docs/superpowers/specs/2026-12-05-mau-01-clean-vector-preview-spec.md`.
   - `docs/superpowers/plans/2026-12-05-mau-01-clean-vector-preview-tickets.md`.
3. Nguồn: `D:/project/chamdiemocop/26_2026_QD_TTg_Ban_hành_Bộ_tiêu_chí_và_quy_trình_đánh_giá_OCOP.pdf`.
   Hash SHA-256 bắt buộc:
   `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`.
   Xem trực tiếp trang vật lý 149–150, số trang in 2–3. Thiếu nguồn đúng hash
   thì báo rõ; không tải một bản khác và tự coi là cùng nguồn.
4. Tham khảo bản thử trước trong `.scratch/pdfme-mau-01-trial/` và báo cáo
   `docs/verification/2026-12-05-pdfme-mau-01-trial.md` để tái dùng dữ liệu,
   cách xuất PDF, đọc font và render. PDF/ảnh của bản thử đó giữ nền scan,
   không phải kết quả đạt yêu cầu dựng sạch lần này.
5. pdfme 6.2.8 đã có trong khu vực thử trước, cùng lockfile riêng; dùng lại
   khi phù hợp. Kiểm tra tài nguyên đang có trước khi cài thêm bất cứ thứ gì.
   Các công cụ đo/render đã dùng: PyMuPDF và Pillow. Giữ package/lockfile gốc.
6. Kiểm tra Times New Roman thường/đậm/nghiêng tại `C:/Windows/Fonts/`.
   Nhúng font vào PDF, không chép tệp font vào Git hoặc âm thầm thay font.
   Tệp nguồn, font và thử nghiệm cục bộ không mặc định có trên máy agent khác.
7. Áp dụng ponytail full và caveman theo AGENTS.md. Dùng skill `pdf:pdf`
   khi dựng/đọc/render PDF và `superpowers:verification-before-completion`
   trước bàn giao nếu có trong môi trường. Đọc đúng SKILL.md trước khi dùng;
   nếu không có, ghi rõ và thực hiện các kiểm tra đầu ra tương đương đã nêu
   trong #126. Yêu cầu thiết kế đã chốt; không mở lại vòng phỏng vấn.
8. Xác định lệnh kiểm tra từ repo, chạy baseline phù hợp trước khi sửa mã.
   Tiền lệ kiểm tra in hiện có:

   ```powershell
   node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/scoring-print.test.ts
   ```

   Chọn thêm kiểm tra theo phần thực sự thay đổi. Baseline đỏ thì xử lý theo
   AGENTS.md trước. Giữ chuẩn test; không nới kỳ vọng để che sai lệch.

## Cách thực hiện

- Tạo khu vực thử mới `.scratch/mau-01-clean-vector-preview/`, giữ được bản
  thử scan trước để so sánh. Mã, dữ liệu giả lập và kết quả không được import
  vào ứng dụng. Ghi nhật ký và cách chạy lại trong tài liệu kiểm chứng.
- Dùng pdfme và các công cụ đã có để dựng chữ, đường kẻ, dòng chấm, ô vuông.
  Nội dung tĩnh cũng phải là chữ mới có thể trích từ PDF; không chèn ảnh scan
  cả trang hoặc ảnh chữ làm nền. Ảnh scan chỉ phục vụ đối chiếu.
- Một mô tả mẫu dùng cho bản trắng và bản điền. Giữ đúng nguyên văn, nhấn
  đậm/nghiêng, chú thích trên cao, dòng cam đoan, số trang 2–3, lề và vùng ký.
  Công thức số phiếu của cả hai cấp có “PĐK” với chữ Đ, mã tỉnh và mã xã.
- Căn ngang các dòng và nét. Ghi nhận cách quy chiếu nguồn về A4, các mốc đo
  và sai lệch; theo mục tiêu không quá 2 mm trong #126. Không kéo méo nguồn
  hoặc coi vết nhiễu là chi tiết phải sao chép.
- Chỉ dùng dữ liệu giả lập. Các ô chưa khai giữ trống/dòng chấm; không bù
  thông tin tài khoản. Phần tiếp nhận, ngày ký, chữ ký và dấu giữ trống.
- Dữ liệu dài đo bằng font thực, ngắt trong vùng cho phép. Vượt vùng thì
  ghi “Xem phụ lục”, đưa đủ nội dung sang phụ lục. Nếu vượt khả năng xử lý
  của bản thử, báo lỗi rõ trước xuất, không tạo bản PDF mất chữ.
- Giữ hai trang chính cố định; phụ lục tách riêng. Không thêm metadata,
  ảnh sản phẩm, danh sách tệp, watermark hoặc header/footer trình duyệt.
- Chỉ sửa bản thử và tài liệu liên quan. Không đổi luồng/nút/route in, mẫu
  đang dùng, API, DB, quyền, snapshot, seed, migration hoặc tiêu chí/điểm.
  Không tự commit, push, merge hoặc deploy.

## Kiểm chứng và tiêu chí bàn giao

Kiểm tra một đường hoàn chỉnh: dữ liệu → PDF thực → đọc cấu trúc/trích chữ
→ render PNG. Có một lệnh chạy lại được để bắt lỗi hành vi; không thay bằng
test tên class/plugin hoặc đếm đối tượng trong mô tả mẫu.

Theo ticket đang làm, xác minh:

- A4 210×297 mm, hai trang chính số in 2–3, không thêm trang trắng.
- Đủ nội dung cố định so với nguồn chép độc lập; đầy đủ dấu tiếng Việt,
  font Times New Roman nhúng đúng biến thể, không có font thay thế/ảnh chữ.
- Vùng chữ/nét không tràn, cắt dấu hay đè nhãn; đủ vùng ký và chú thích.
- Dữ liệu trắng, thường, thiếu, dài; từng loại đăng ký và không có loại.
- Ngoài vùng dữ liệu, bản trắng và bản điền giữ nguyên nội dung/bố cục.
  Không sử dụng điều kiện trùng pixel với scan của thử nghiệm cũ để nghiệm
  thu bản vector: nhiễu và nghiêng là khác biệt được loại bỏ có chủ đích.
- Render ít nhất 200 DPI và thực sự mở ảnh đối chiếu cả hai trang. Đo mốc
  chính, ghi bảng sai lệch, căn chỉnh các điểm vượt ngưỡng trước bàn giao.

Đầu ra cuối chuỗi gồm PDF trắng, PDF điền thường, PDF dài/phụ lục, PNG riêng
từng trang trắng/thường, hai ảnh nguồn/trắng và hai ảnh nguồn/điền cùng tỷ
lệ, ảnh phụ lục, mã tái tạo và báo cáo kiểm chứng. Đặt tên dễ phân biệt với
bản scan trước. Chỉ liên kết tệp đã thực sự tạo, kiểm tra mở được.

Ở #129, giao nguồn và kết quả cho subagent reviewer không viết mã dựng mẫu.
Reviewer tự mở ảnh/PDF, chạy kiểm tra và báo vấn đề; sửa lỗi trong phạm vi rồi
kiểm tra lại. Nếu không có review độc lập, ghi đúng phần còn thiếu, không
tuyên bố đã đạt toàn bộ tiêu chí #129.

Cập nhật PROGRESS.md theo định dạng dự án và comment ticket bằng: đầu ra,
lệnh/output kiểm tra, bảng mốc, kết quả review và phần chưa xác minh. Chưa
in giấy thật thì ghi rõ. Kết thúc bằng liên kết trực tiếp PDF và ảnh để
người dùng xem; bản thử này chưa phải quyết định tích hợp vào luồng in.
