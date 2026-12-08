# Thử pdfme cho Mẫu số 01 — 2026-12-05

Đã xuất bản thử độc lập bằng pdfme 6.2.8. Chưa tích hợp hay thay luồng in của ứng dụng.
Toàn bộ dữ liệu điền là dữ liệu giả lập; không đọc hồ sơ hoặc tài khoản từ cơ sở dữ liệu.

## Tệp để đối chiếu

Các liên kết dưới đây trỏ tới kết quả cục bộ trong thư mục thử nghiệm `.scratch`:

- [PDF dữ liệu thường, 2 trang A4](../../.scratch/pdfme-mau-01-trial/output/mau-01-thuong.pdf).
- [Ảnh đối chiếu trang 1: trái gốc, phải pdfme](../../.scratch/pdfme-mau-01-trial/output/doi-chieu-trang-1.png).
- [Ảnh đối chiếu trang 2](../../.scratch/pdfme-mau-01-trial/output/doi-chieu-trang-2.png).
- [PDF có trường trống, 2 trang](../../.scratch/pdfme-mau-01-trial/output/mau-01-trong.pdf).
- [PDF dữ liệu dài, 2 trang chính và 1 trang phụ lục](../../.scratch/pdfme-mau-01-trial/output/mau-01-dai.pdf).
- [Ảnh phụ lục dữ liệu dài](../../.scratch/pdfme-mau-01-trial/output/phu-luc-du-lieu-dai.png).
- [Kết quả kiểm tra tự động](../../.scratch/pdfme-mau-01-trial/output/verification.json).

## Cách dựng

- Lấy trực tiếp trang vật lý 149–150 của PDF gốc, không dựng lại nội dung bằng HTML.
- SHA256 nguồn: `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`.
- Nguồn có kích thước trang khác nhau (594×843 và 596×843 pt); đặt vừa, giữ tỉ lệ,
  căn giữa trong A4 chính xác 210×297 mm. Không cắt mép hay kéo méo bản gốc.
- Dùng `@pdfme/generator`, `@pdfme/common`, `@pdfme/schemas` cùng phiên bản 6.2.8,
  cài riêng cùng lockfile trong `.scratch/pdfme-mau-01-trial`. Không đổi dependency gốc.
- Chữ điền dùng Times New Roman từ `C:/Windows/Fonts/times.ttf`, nhúng tập con vào PDF.
  Cỡ 13 pt; ô tỉnh ở tiêu đề hẹp dùng 11 pt. Không sao chép tệp font vào repository.
- Nội dung tĩnh vẫn là ảnh quét gốc. Không thể xác minh font của chữ trong ảnh bằng thông tin font PDF.
- Căn tọa độ theo ảnh nền gốc trong bản thử, vì tọa độ đang có ở ứng dụng có ô đè vào nhãn.
  Không sửa các tọa độ của ứng dụng trong công việc này.
- Chỉ che dấu chấm ngay dưới phần chữ điền; phần còn lại của dòng chấm vẫn giữ nguyên.
- Ô trống không điền và không che nền; không tự lấy điện thoại/email của tài khoản.
- Đánh dấu lần đầu bằng chữ `X` trong Times New Roman. Chưa thử hai loại đăng ký còn lại.
- Phân loại dài dùng hai dòng trống có sẵn. Hai trường quá dài trong ca thử riêng
  ghi “Xem phụ lục” và giữ đầy đủ giá trị trong trang thứ ba. Không co toàn bộ biểu mẫu.
- Trang dành cho cơ quan quản lý, nơi ký, ngày ký vẫn để trống như nguồn.

Tham khảo API chính thức: [generation](https://pdfme.com/docs/getting-started),
[custom fonts](https://pdfme.com/docs/custom-fonts). Đây là bước thử của lựa chọn đã được
người dùng đồng ý, không phải đề xuất thêm editor giao diện.

## Bằng chứng kiểm tra

Trong `.scratch/pdfme-mau-01-trial`, đã chạy thành công:

```powershell
python trial.py
node generate.mjs
python trial.py --verify
```

Môi trường: Node 24.18.0, pnpm 11.17.0, PyMuPDF 1.28.2, Pillow 12.2.0.
Chạy lại cần có các thư viện này và Times New Roman tại đường dẫn trên.

| Ca thử | Số trang | A4 | Times New Roman nhúng | Giữ đủ chữ | Pixel đổi ngoài ô điền, trang 1/2 |
|---|---:|---|---|---|---|
| Thường | 2 | Đạt | Đạt | Đạt | 0 / 0 |
| Trống | 2 | Đạt | Đạt | Đạt | 0 / 0 |
| Dài | 3 | Đạt | Đạt | Đạt, 2 trường ở phụ lục | 0 / 0 |

So pixel trên ảnh render 150 DPI, cho phép mép 2 pixel quanh từng ô để tính khử răng cưa.
Trang 2 không có ô điền nên toàn trang trùng với nền A4 gốc.
Kiểm tra font đọc được tên `TimesNewRomanPSMT`, có dữ liệu font nhúng; không có font thay thế.
Kiểm tra trích chữ xác nhận dấu tiếng Việt và toàn bộ giá trị, kể cả ca dài.

- Baseline `scoring-print.test.ts`: 3/3 PASS, 0 fail trước công việc.
- `pnpm audit --ignore-workspace --json --registry=https://registry.npmjs.org`:
  0 lỗ hổng trên 38 dependency của bản thử.
- Đã mở ảnh đối chiếu cả hai trang và ảnh phụ lục để kiểm tra trực quan.
- Có lượt kiểm tra độc lập: chạy lại verifier, đối chiếu nguồn 149–150, xem ảnh,
  kiểm tra khung chữ nằm trong trang; không thấy chữ bị cắt hoặc đè nhãn.

## Giới hạn và bước tiếp theo

Chưa in giấy thật hoặc thử nhiều máy in; khi đối chiếu nên in A4 ở 100% / kích thước thực.
Chất lượng nền phụ thuộc bản quét gốc, gồm cả nhiễu và độ nghiêng của bản quét.
Chưa thử dữ liệu tùy ý, phụ lục nhiều trang, hồ sơ thật hoặc tải PDF qua phân quyền ứng dụng.
Các ca thử hiện tại đủ để người dùng xem và quyết định có tiếp tục tích hợp Mẫu 01 hay không.

Tự đánh giá: chính xác 4/5 (chưa đối chiếu giấy thật), đầy đủ 5/5 theo phạm vi thử đã duyệt,
rõ ràng 4/5 (có nhiều tệp kỹ thuật nhưng đã tách liên kết xem trước), sử dụng được 5/5
(PDF và ảnh mở trực tiếp), ngắn gọn 4/5 (tài liệu giữ cả bằng chứng tái chạy). Trung bình 4,4/5.
Cải thiện ưu tiên tiếp theo: đối chiếu bản in thực, rồi kiểm tra dữ liệu dài nhiều trang nếu tích hợp.
