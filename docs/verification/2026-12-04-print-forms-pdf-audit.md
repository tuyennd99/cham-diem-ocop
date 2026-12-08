# Đối chiếu phiếu in với PDF gốc OCOP

Ngày khảo sát: 04/12/2026. Mã nguồn: `3ef2db1`.

## Mục tiêu và phạm vi

Đọc ảnh các mẫu trong PDF gốc người dùng cung cấp; đối chiếu nội dung,
cấu trúc và bố cục với các mẫu in đang triển khai. Chỉ khảo sát, chưa sửa
ứng dụng, tiêu chí, cách tính điểm, dữ liệu hoặc quy trình nghiệp vụ.

Nguồn: `26_2026_QD_TTg_Ban_hành_Bộ_tiêu_chí_và_quy_trình_đánh_giá_OCOP.pdf`
ở gốc dự án; 155 trang, 76.873.946 byte. Đây là bản scan: toàn bộ lớp chữ
trích xuất chỉ có 39 ký tự ở trang đầu. Đã đọc trực quan các trang mẫu;
không dùng kết quả OCR để khẳng định nội dung pháp luật.

Số trang dưới đây tính từ đầu file PDF, không phải số trang in trên giấy.

## Đối chiếu các nhóm mẫu

| Mẫu gốc | Trang PDF | Hiện tại | Kết luận |
| --- | --- | --- | --- |
| 26 bộ phiếu tiêu chí, Phụ lục II | 19–147; danh mục ở trang 17 | `BlankCriteriaPrintSheet` và `EvaluationPrintSheet` | Có nội dung tiêu chí nhưng cấu trúc in khác mẫu gốc |
| Mẫu số 01: Phiếu đăng ký đánh giá, phân hạng sản phẩm OCOP | 149–150 | `RegistrationPrintSheet` | Đã có tên mẫu, nhưng bố cục khác và thiếu trang dành cho cơ quan quản lý |
| Mẫu số 02: Báo cáo tự đánh giá về sản phẩm | 151–154 | Chưa có mẫu in riêng | Đây là phần chức năng còn thiếu nếu yêu cầu bao gồm toàn bộ Phụ lục III |
| Mẫu số 03: Báo cáo đánh giá một số nội dung của hồ sơ đăng ký | 155 | Chưa có mẫu in riêng | Đây là phần chức năng còn thiếu nếu yêu cầu bao gồm toàn bộ Phụ lục III |
| Bảng tổng hợp kết quả, báo cáo thống kê của hệ thống | Không có mẫu tương ứng trong danh mục Phụ lục III, trang 148 | `ProductResultsPrintSheet`, hai bảng ở `AdminReportsPage` | Không đổi tên hoặc coi chúng là Mẫu số 02/03 |

## Mẫu số 01: các chỗ cần sửa

Đối chiếu trang 149–150 với
`apps/web/src/components/print/OcopPrintSheets.tsx:584`.

1. Khôi phục quốc hiệu, tiêu ngữ và đường kẻ. Bản hiện tại thay bằng dòng
   dẫn chiếu văn bản, không có quốc hiệu/tiêu ngữ.
2. Dùng đúng cụm tiêu đề “PHIẾU ĐĂNG KÝ”, dòng tham gia đánh giá, phân hạng,
   tỉnh và năm. Tỉnh/năm hiện nằm trong nội dung bảng, không ở tiêu đề.
3. Trình bày theo đúng năm mục đánh số 1–5, dòng chấm và vị trí điền thông tin.
   Bản hiện tại dùng các phần I–IV và bảng hai cột.
4. Tách họ tên đại diện pháp lý và chức vụ thành hai dòng như mẫu.
5. Mục nhóm sản phẩm phải thể hiện thông tin phân loại theo mẫu
   “Ngành, Nhóm, Phân nhóm”; bản hiện tại chỉ in tên danh mục.
   Cần xác minh đủ dữ liệu phân cấp trước khi quyết định cách điền.
6. In ba ô chọn “Lần đầu”, “Nâng hạng”, “Đánh giá lại”, thay cho một nhãn chữ.
7. Giữ đúng mục tài liệu kèm theo, báo cáo đánh giá và số lượng sản phẩm mẫu.
   Ảnh và bảng tên tệp/thời điểm tải lên hiện tại là nội dung bổ sung, không
   nằm trong mẫu gốc; nên chuyển thành phụ lục riêng nếu vẫn cần in.
8. In đầy đủ đoạn cam đoan trong mẫu, thay cho câu tóm tắt hiện tại.
9. Đặt địa danh/ngày/tháng/năm và chữ ký “ĐẠI DIỆN” ở cuối trang đầu,
   đúng hướng dẫn ký, đóng dấu, ghi rõ họ tên.
10. Bổ sung trang thứ hai “PHẦN DÀNH CHO CƠ QUAN QUẢN LÝ”, hai khối dành
    cho UBND cấp xã và cơ quan quản lý OCOP cấp tỉnh. Mỗi khối có phiếu số,
    ngày nhận, người tiếp nhận, chữ ký và cơ quan tiếp nhận. Bản hiện tại
    chỉ có một chỗ ký cơ quan tiếp nhận ở cuối trang chung.
11. Khôi phục chú thích dẫn Phụ lục I. Các thông tin vận hành như thời điểm
    kết xuất, địa bàn thống kê và mã hồ sơ nội bộ cần được xử lý riêng để
    không làm sai mẫu.

Mã `OCOP-000123` đang dùng trong ứng dụng không đồng nhất với cách ghi
mã trên mẫu PDF. Không tự thay đổi mã hoặc dữ liệu đang có; cần chốt
cách điền các dòng mã hành chính/phiếu số trước khi làm.

## Phiếu tiêu chí trắng và phiếu đã chấm: các chỗ cần sửa

Đối chiếu cấu trúc dùng chung trong `OcopPrintSheets.tsx:64` và `:195`,
với ví dụ bộ Rau, củ, quả, hạt tươi tại trang 19–23.

1. Phần đầu gốc là số/tên bộ sản phẩm, dòng phân loại, tên sản phẩm,
   mã sản phẩm cùng hướng dẫn mã, tên chủ thể, điện thoại, địa chỉ và
   điều kiện hồ sơ bị loại. Hai mẫu hiện tại dùng tiêu đề chung và lưới
   thông tin nội bộ; thiếu hoặc đổi cách trình bày nhiều dòng này.
2. Bảng gốc có hai cột “Các tiêu chí” và “Thang điểm”. Mỗi phần A/B/C,
   tiêu chí, tiểu tiêu chí và phương án có hàng riêng; điểm phương án nằm
   ở cột phải. Bản hiện tại có năm cột, gom toàn bộ một tiêu chí cùng
   nhiều tiểu tiêu chí vào một ô lớn, in điểm phương án trong ngoặc.
3. Phiếu đã chấm hiện chỉ in phương án đã chọn. Để bám mẫu gốc cần giữ
   đầy đủ phương án và đánh dấu phương án được chọn. Hợp đồng dữ liệu
   `EvaluationPrintSubCriterionRow` đã có `options`; cần xác minh cả dữ
   liệu lịch sử trước khi áp dụng cho mọi phiếu.
4. Giữ nguyên nội dung yêu cầu, ghi chú và ký hiệu `***`, ``, ``.
   Mẫu gốc có dòng giải thích ký hiệu sao, phần “Ý kiến của người đánh giá”,
   địa danh/ngày tháng và một chữ ký “Người đánh giá”. Bản hiện tại thiếu
   các khối cuối này, thay bằng hai chữ ký thư ký/người chấm và thời điểm in.
5. Sửa ngắt trang theo các hàng nhỏ. CSS hiện đặt `break-inside: avoid`
   cho hàng chứa cả một tiêu chí, làm xuất hiện khoảng trắng lớn và đẩy
   nội dung sang trang sau.
6. Phông thân bài hiện là Google Sans Flex/hệ thống, tiêu đề dùng phông
   hiển thị serif, số dùng monospace; PDF dùng chữ có chân. Cần hiệu chỉnh
   phông, cỡ, lề, giãn dòng, độ dày đường bảng và khoảng ký theo ảnh gốc.
   Không thể xác định chính xác tên/cỡ phông chỉ từ lớp chữ của bản scan.

Đã tái hiện từ dữ liệu seed hiện có, không truy cập DB:

- Bộ Rau, củ, quả, hạt tươi gốc: **5 trang**, trang PDF 19–23.
- Mẫu trắng hiện tại cùng bộ: **11 trang**.
- Phiếu đã chấm thử cùng bộ: **7 trang**.
- Cả hai bản thử đều có trang đầu chỉ chứa khối thông tin; mẫu trắng còn
  có trang cuối gần như chỉ có chữ ký/thời điểm in.

Các số trang trên là bằng chứng từ dữ liệu thử và môi trường trình duyệt
khảo sát, không phải cam kết số trang của mọi hồ sơ thực tế.

## Mẫu số 02 và 03: phần còn thiếu

Mẫu số 02 có bốn phần: thông tin chung; kết quả thực hiện phương án sản
xuất kinh doanh; tự đánh giá theo bộ tiêu chí cùng bảng hướng dẫn minh
chứng; kế hoạch sản xuất kinh doanh. Mẫu số 03 có thông tin chủ thể và
đánh giá cấp xã về nguyên liệu, lao động, nguồn gốc ý tưởng, bản sắc/tri
thức địa phương, đề nghị đánh giá và chữ ký UBND xã.

Không tìm thấy mẫu in hoặc trường nhập có cấu trúc cho hai mẫu này trong
`apps`/`packages`. `ProductApplicationForm` hiện chỉ có dữ liệu đăng ký
cơ bản. Hệ thống cho tải PDF dưới dạng minh chứng chung, nhưng chưa tự
tạo hai mẫu trên. Phiếu chấm của giám khảo không phải báo cáo tự đánh
giá của chủ thể; bảng tổng hợp điểm không phải báo cáo cấp xã.

Vì vậy cần chốt riêng: chỉ bổ sung mẫu in trống, hay bổ sung cả nhập,
lưu, phân quyền và tự điền dữ liệu. Chưa lựa chọn thay người dùng.

## Kiểm chứng và giới hạn

- `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/scoring-print.test.ts`:
  `tests 3`, `pass 3`, `fail 0`.
- `apps/web/test/print-layout.check.cjs` trên web cục bộ cổng 5186,
  Playwright/Edge, chặn toàn bộ API bằng dữ liệu thử:
  `Print layout checks passed.` Kiểm tra 320–1440px, chọn ảnh, ẩn công cụ
  lúc in, bản thử A4 và bảng nhiều trang. Lệnh không kiểm tra độ khớp PDF gốc.
- Đã tạo và xem PDF thực tế của cả bốn nhóm mẫu hiện có bằng dữ liệu thử.
- Bản in thử và ảnh đối chiếu nằm ở `.scratch/pdf-form-audit-2026-12-04/`.
- Lần khởi động trong môi trường hạn chế gặp `spawn EPERM`; dùng trình
  nạp cấu hình native gặp lỗi SSR `module is not defined`. Khởi động lại
  bằng cấu hình chuẩn và quyền chạy tiến trình thì web và kiểm tra in đạt;
  không sửa mã hoặc nới test để xử lý các lỗi môi trường này.
- Chưa đối soát từng dòng chữ và từng mức điểm của đủ 26 bộ tiêu chí;
  chưa kiểm tra dữ liệu DB thực tế hoặc máy in giấy. Không xác nhận dữ
  liệu tiêu chí hiện tại trùng hoàn toàn với PDF.
- Ngoài phạm vi: nút in báo cáo thống kê ghi A4 ngang nhưng CSS toàn cục
  hiện chỉ khai báo A4 dọc. Chỉ ghi nhận, chưa sửa.

## Đề xuất bước tiếp theo

Chốt Mẫu số 01 và hai kiểu phiếu tiêu chí là phạm vi sửa mẫu hiện có.
Chốt riêng phạm vi Mẫu số 02/03, cách điền mã và cách giữ ảnh/minh chứng.
Sau khi thống nhất, sửa mẫu và CSS, xuất PDF rồi đối chiếu trực quan
từng bộ, gồm cả ngắt trang. Không đổi điểm, tiêu chí hoặc dữ liệu nghiệp
vụ trong phần chỉnh bố cục nếu chưa có yêu cầu riêng.
