# Nghiên cứu mã nguồn mở: editor A4 và điền mẫu PDF

Ngày kiểm tra: 05/12/2026, giờ Việt Nam. Chỉ nghiên cứu; chưa cài thư viện,
thay đổi ứng dụng hoặc sửa đặc tả/ticket triển khai.

## Kết luận đề xuất

- Với yêu cầu phiếu OCOP giống PDF gốc: ưu tiên **pdfme**. Dùng trang PDF
  gốc làm `basePdf`, thiết kế vùng dữ liệu và xuất PDF. Đây là suy luận phù
  hợp từ khả năng đã công bố; chưa có thử nghiệm tích hợp trên phiếu OCOP.
- Nếu mục tiêu là soạn thảo toàn bộ trang A4 như Word: xem **canvas-editor**.
  Phải dựng cấu trúc tài liệu, bảng và cách phân trang; không tự biến bản
  PDF scan thành văn bản chỉnh sửa được theo mẫu gốc.
- Nếu chỉ cần chia HTML dài thành trang A4 để in: xem **Paged.js** hoặc tiếp
  tục CSS in hiện có. Không cần editor để chỉ đặt kích thước giấy.
- **SuperDoc** dành cho luồng DOCX phức tạp; chưa đề xuất cho công việc này
  vì khác đầu vào PDF scan và có giấy phép engine riêng ngoài AGPL của editor.

## Trạng thái hiện tại trong dự án

Frontend React/Vite/TypeScript chưa khai báo pdfme, canvas-editor, Paged.js
hoặc SuperDoc trong phụ thuộc. Tên `@inquirer/editor` trong lockfile là
dependency công cụ dòng lệnh, không phải editor A4 của ứng dụng.

Mẫu số 01 đang được triển khai trong công việc khác theo nền trang scan;
nghiên cứu này không sửa hoặc hoàn tác các thay đổi đó. Việc thay công cụ
xuất hoặc thêm giao diện sửa mẫu cần được người dùng chọn trước khi cài.

## Các ứng viên

| Thư viện | Giấy phép | Mức phổ biến GitHub | Bản npm mới nhất / ngày phát hành tại Việt Nam | Package |
| --- | --- | --- | --- | --- |
| [pdfme](https://github.com/pdfme/pdfme) | MIT | 5.157 sao, 583 fork | 6.2.8 / 21/10/2026 | `@pdfme/ui`; các gói cùng bộ `@pdfme/common`, `@pdfme/generator`, `@pdfme/schemas` |
| [canvas-editor](https://github.com/Hufe921/canvas-editor) | MIT | 5.281 sao, 878 fork | 1.3.0 / 29/11/2026 | `@hufe921/canvas-editor` |
| [Paged.js](https://github.com/pagedjs/pagedjs) | MIT | 1.581 sao, 175 fork | 0.4.3 / 06/07/2023 | `pagedjs` |
| [SuperDoc](https://github.com/superdoc/docx-editor) | **AGPL-3.0**; engine DOCX có giấy phép riêng | 1.169 sao, 232 fork | `superdoc` 2.38.0; React wrapper 2.33.0 / 05/12/2026 | `superdoc`, `@superdoc/react` |

Số sao/fork là ảnh chụp thời điểm khảo sát, không phải đánh giá chất lượng.
Ngày npm từ trường `time[version]` của registry; chuyển UTC sang UTC+7.
Không sử dụng ngày push mới nhất thay cho ngày phát hành.

### pdfme

Đáp ứng:

- Có Designer để kéo/thả vùng dữ liệu, Form để điền, Viewer để xem và
  generator xuất PDF trong trình duyệt hoặc Node.js.
- Có `basePdf` cho phần cố định và schema cho phần biến đổi; nhận PDF
  có sẵn hoặc cấu hình trang trống kích thước 210 × 297 mm.
- UI được xây bằng React nhưng phát hành dạng bundle gắn vào phần tử DOM,
  phù hợp để bọc trong thành phần React chỉ chạy phía trình duyệt.
- Có font tùy chỉnh; cần cung cấp font chứa đầy đủ ký tự tiếng Việt cho
  nội dung điền. Các plugin bảng, ảnh và loại trường khác nằm trong bộ schemas.

Phần còn thiếu cho OCOP:

- Phải tự ánh xạ tên trường, phương án chấm và tọa độ lên từng mẫu.
- Chữ in sẵn trong PDF scan vẫn là hình ảnh, không trở thành nội dung soạn
  thảo; editor chủ yếu sửa lớp dữ liệu đặt lên nền.
- Dữ liệu quá dài, phụ lục, snapshot lịch sử và phân quyền vẫn do ứng dụng
  xử lý. Không tự bật layout tự nở khi mục tiêu là cố định số trang nguồn.
- Phải thử PDF nguồn thật, tiếng Việt, ngắt trang và tải tài nguyên trước
  khi khẳng định đạt yêu cầu giống bản gốc. Không đảm bảo chỉ bằng chọn thư viện.

Nguồn: [README](https://github.com/pdfme/pdfme),
[Getting Started](https://pdfme.com/docs/getting-started),
[Custom Fonts](https://pdfme.com/docs/custom-fonts),
[release 6.2.8](https://github.com/pdfme/pdfme/releases/tag/6.2.8),
[npm](https://www.npmjs.com/package/@pdfme/ui),
[demo chính thức](https://playground.pdfme.com/).

### canvas-editor

Đáp ứng:

- Editor Canvas/SVG có soạn thảo chữ, bảng, ảnh, checkbox/control, header,
  footer, số trang, lề, phân trang và in.
- Tùy chỉnh kích thước giấy; mặc định 794 × 1123 px, gần A4 ở 96 DPI.
- Lõi JavaScript/TypeScript có thể gắn vào vùng DOM của React; có chế độ
  chỉ đọc và chế độ biểu mẫu chỉ cho sửa trong control.

Phần còn thiếu:

- Gói chính chỉ cung cấp lõi editor; thanh công cụ và giao diện tích hợp
  phải tự hoàn thiện hoặc tham khảo demo, kiểm tra giấy phép phần được dùng.
- PDF export được tài liệu dẫn tới nhánh/demo/plugin; không coi mọi tính
  năng ở demo là đã có trong package lõi.
- Cần dựng lại tài liệu từ dữ liệu có cấu trúc; việc khớp mọi dòng/ngắt trang
  của PDF scan gốc chưa được bảo đảm.

Nguồn: [README](https://github.com/Hufe921/canvas-editor),
[giấy phép](https://github.com/Hufe921/canvas-editor/blob/main/LICENSE),
[Getting Started](https://hufe.club/canvas-editor-docs/en/guide/start.html),
[tính năng](https://hufe.club/canvas-editor-docs/en/guide/features.html),
[cấu hình](https://hufe.club/canvas-editor-docs/en/guide/option.html),
[npm](https://www.npmjs.com/package/@hufe921/canvas-editor),
[demo chính thức](https://hufe.club/canvas-editor).

### Paged.js

Đáp ứng: dàn HTML/CSS thành trang, khổ A4, đầu/chân trang, số trang và
điều khiển in theo paged media. Có thể dùng cùng HTML được tạo từ React.

Phần còn thiếu: không có trình soạn thảo văn bản hay bộ thiết kế form;
không tự giữ chính xác PDF scan. Bản npm 0.4.3 đã cũ dù repo vẫn có push
trong tháng 11/2026. Registry khai báo repository GitLab của Coko, còn
GitHub chứa repo cùng dự án; cần đối chiếu tag/source khi chọn version.

Nguồn: [repo](https://github.com/pagedjs/pagedjs),
[giấy phép](https://github.com/pagedjs/pagedjs/blob/main/LICENSE.md),
[A4 và CSS in](https://pagedjs.org/en/documentation/5-web-design-for-print/),
[npm](https://www.npmjs.com/package/pagedjs).

### SuperDoc

Đáp ứng: editor DOCX có React wrapper, phân trang kiểu Word, bảng, header/
footer, track changes và nhận xét; phù hợp khi có mẫu Word và cần sửa cả
tài liệu thay vì đặt trường lên PDF cố định.

Phần còn thiếu: PDF scan OCOP không phải đầu vào DOCX. Editor dùng AGPL-3.0;
maintainer xác nhận engine DOCX v2 là proprietary, được dùng kèm SuperDoc
theo các điều kiện giấy phép riêng. Không mô tả đây là toàn bộ stack MIT
hoặc hoàn toàn không có thành phần đóng. Cần chọn phù hợp điều kiện dự án
trước khi tích hợp, không tự kết luận nghĩa vụ giấy phép của ứng dụng.

Nguồn: [repo và license](https://github.com/superdoc/docx-editor),
[release v2.38.0](https://github.com/superdoc/docx-editor/releases/tag/v2.38.0),
[giải thích của maintainer về engine](https://github.com/superdoc/docx-editor/issues/3927),
[npm core](https://www.npmjs.com/package/superdoc),
[npm React](https://www.npmjs.com/package/@superdoc/react).

## Cách kiểm chứng thông tin

- Đọc package của dự án và tìm dependency/editor hiện có trước khi tìm ngoài.
- Tìm GitHub và tài liệu chính thức; đọc README, giấy phép và khả năng A4.
- GitHub API trả repo, số sao/fork, trạng thái archive, license và release.
  pdfme có release 6.2.8; SuperDoc có v2.38.0. canvas-editor và Paged.js
  không có GitHub Release ở thời điểm khảo sát, nên kiểm tra bản npm riêng.
- Đọc metadata registry.npmjs.org: `dist-tags.latest`, `time`, `license`,
  `repository` và peer dependencies; khớp package với repo chính thức.
- Chưa cài, chạy demo tích hợp, audit dependency hay kiểm chứng in giấy.
  Chưa thay đổi quyết định kỹ thuật của #112/#113; chờ người dùng chọn.
