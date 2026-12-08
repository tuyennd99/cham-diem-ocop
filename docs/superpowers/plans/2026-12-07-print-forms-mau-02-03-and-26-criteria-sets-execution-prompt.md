# Prompt giao việc — In Mẫu số 02, Mẫu số 03 và 26 bộ phiếu tiêu chí sản phẩm mẫu A4 (#137)

```text
Áp dụng skill ponytail (mức full) và caveman theo cấu hình phiên. Sử dụng skill verification-before-completion trước khi báo hoàn tất từng ticket.

Thực hiện chuỗi ticket con #138–#144 của đặc tả https://github.com/tuyennd99/cham-diem-ocop/issues/137 trong dự án D:\project\chamdiemocop. Đặc tả và cách chia 7 ticket đã được người dùng duyệt; bắt đầu triển khai, không mở lại vòng phỏng vấn hoặc tạo lại ticket.

## Tài liệu và nguồn sự thật bắt buộc

1. Đọc AGENTS.md, GLOSSARY.md, PROGRESS.md, 5 commit gần nhất và kiểm tra trạng thái git hiện tại; tôn trọng toàn bộ thay đổi sẵn có trên nhánh làm việc, không hoàn tác công việc ngoài phạm vi.
2. Đọc đầy đủ đặc tả và bảng ticket:
   - Đặc tả cục bộ: D:\project\chamdiemocop\docs\superpowers\specs\2026-12-07-print-forms-mau-02-03-and-26-criteria-sets-spec.md
   - Bảng ticket cục bộ: D:\project\chamdiemocop\docs\superpowers\plans\2026-12-07-print-forms-mau-02-03-and-26-criteria-sets-tickets.md
   - Issue cha trên GitHub: https://github.com/tuyennd99/cham-diem-ocop/issues/137
3. Trước khi nhận từng ticket, luôn đọc lại nội dung, bình luận mới nhất và phụ thuộc native (`blockedBy`) trên GitHub bằng `gh`.
4. Nguồn PDF chuẩn duy nhất:
   - Đường dẫn: D:\project\chamdiemocop\26_2026_QD_TTg_Ban_hành_Bộ_tiêu_chí_và_quy_trình_đánh_giá_OCOP.pdf
   - SHA-256 bắt buộc: 356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3
   - Phạm vi trang: Phụ lục II (26 bộ) trang 19–147; Mẫu số 02 trang 151–154; Mẫu số 03 trang 155.
   - Kiểm tra đúng hash trước khi trích xuất/đối chiếu; thiếu nguồn đúng hash thì dừng và báo rõ, không tải PDF khác thay thế.
5. Kiểm tra đủ 4 biến thể phông Times New Roman phục vụ dịch vụ phông in (Regular, Bold, Italic, Bold Italic); nhúng phông vào PDF, không chép tệp phông vào Git và không dùng phông Windows `Segoe UI Symbol` cho dấu tích (dùng SVG vector để chạy đồng nhất Windows và Linux).

## Thứ tự thực hiện (2 chặng)

Mặc định thực hiện lần lượt từng ticket một theo 2 chặng (nếu chỉ được giao một ticket cụ thể thì giới hạn đúng phạm vi ticket đó). Chỉ bắt đầu khi mọi blocker native của ticket đều đã hoàn thành:

Chặng 1 — Mẫu số 02 và Mẫu số 03:
1. #138 — Tách khung chỉnh bố cục A4 dùng chung, menu chọn mẫu và in Mẫu số 03 (1 trang A4) [Không có blocker]:
   https://github.com/tuyennd99/cham-diem-ocop/issues/138
2. #139 — In Mẫu số 02 — Báo cáo tự đánh giá về sản phẩm (4 trang A4) [Chờ #138]:
   https://github.com/tuyennd99/cham-diem-ocop/issues/139

Chặng 2 — 26 bộ phiếu tiêu chí sản phẩm mẫu A4:
3. #140 — Engine phiếu tiêu chí A4 hai cột, đầu phiếu đủ 5 dòng, lối in mẫu trắng cho Người dùng và Bộ 1 [Chờ #138, triển khai sau khi chốt Chặng 1]:
   https://github.com/tuyennd99/cham-diem-ocop/issues/140
4. #141 — Nạp cấu hình và kiểm chứng 12 bộ Thực phẩm (Bộ 2–13) [Chờ #140]:
   https://github.com/tuyennd99/cham-diem-ocop/issues/141
5. #142 — Nạp cấu hình và kiểm chứng 12 bộ Đồ uống, Dược liệu, Thủ công và Sinh vật cảnh (Bộ 14–25) [Chờ #140]:
   https://github.com/tuyennd99/cham-diem-ocop/issues/142
6. #143 — Hỗ trợ hàng nhánh a./b. và nạp Bộ 26 (Du lịch cộng đồng, sinh thái và điểm du lịch) [Chờ #140]:
   https://github.com/tuyennd99/cham-diem-ocop/issues/143
7. #144 — Hoàn thiện ca biên/phiếu lịch sử, kiểm chứng tổng thể 26 bộ + Mẫu 02/03 và review độc lập [Chờ #139, #141, #142, #143]:
   https://github.com/tuyennd99/cham-diem-ocop/issues/144

## Ràng buộc kỹ thuật bắt buộc

- Tái sử dụng nền tảng Mẫu số 01 hiện có (`pdfme` 6.2.8 + Times New Roman + kiểm soát khóa nội dung `readOnly: true` + xuất PDF 210 × 297 mm + `PrintDataService` + phân quyền/snapshot hiện có). Không cài thêm thư viện ngoài khi công cụ đã có đáp ứng.
- Dùng đúng 1 engine bảng A4 hai cột vector duy nhất cho cả 26 bộ + 26 cấu hình dữ liệu tĩnh tách khỏi DB/seed. Không sửa DB, migration, bảng tiêu chí, seed chấm điểm hay công thức tính điểm/xếp sao.
- Bỏ số trang quyển gốc trên Mẫu 02 (`4–7`), Mẫu 03 (`8`) và cả 26 bộ (`2–130`).
- Các quy tắc đã chốt bắt buộc tuân thủ:
  - Mẫu 02/03: chỉ bản in (không thêm form nhập liệu/DB), không gắn phụ lục ảnh/mã nội bộ, tự khử lặp tiền tố `Xã`/`Phường`/`Đặc khu`/`Tỉnh`/`Thành phố` ở Mẫu 03, sửa lỗi thiếu ngoặc mở mục II.4 Mẫu 03, chuyển `product.description` dài trên Mẫu 02 mục 7 sang trang tiếp nối không cắt chữ.
  - 26 bộ: điền sẵn đủ 5 dòng đầu phiếu trên mọi phiếu gắn hồ sơ, trong đó `Mã số sản phẩm` theo định dạng `<T>-<X>-<STT 6 chữ số>-<Năm>` (chỉ phần số, ví dụ `01-00004-000123-2026`, bỏ tiền tố `XP` của mã xã, giữ `...` ở thành phần thiếu); thêm 1 dòng phụ có ô vuông chọn `□`/`✓` cho mọi tiểu tiêu chí 1 lựa chọn (`2.4` ở 20 bộ, `2.3` ở Bộ 21–22); hỗ trợ nhánh `a./b.` ở mục 8, 9, 15 của Bộ 26; sửa đúng 3 lỗi in gốc (Bộ 20 `Dược liệu khác`; Bộ 26 Phần A `(40 Điểm)` và dòng chú giải dấu sao cuối bảng); giữ `TỔNG CỘNG | 100`, tổng điểm thực hiển thị trên thanh công cụ + tùy chọn phụ lục tóm tắt tắt mặc định; đổ ghi chú giám khảo vào `Ý kiến của người đánh giá` (dài thì nối trang tiếp theo); tên Giám khảo dưới dòng ký và giữ ngày ký trống.
  - Kiểm tra chặt căn giữa, căn lề, căn dọc, đường kẻ đơn `0.12 mm` không vẽ chồng, ô vuông `□` thẳng cột dọc và dấu tích SVG đúng tâm ô.
  - Lối in phiếu tiêu chí trắng cho Người dùng sở hữu hồ sơ ở #140 phải kiểm tra quyền tại backend: chỉ đọc hồ sơ của chính mình, chặn hồ sơ người khác và không bao giờ lộ phiếu chấm hay điểm Giám khảo.

## Quy trình mỗi ticket và tiêu chí đóng ticket

1. Chạy baseline phù hợp trước khi sửa mã nguồn (ít nhất `pnpm typecheck`, test in web `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/registration-pdfme.test.ts apps/web/test/scoring-print.test.ts`, và với ticket chạm backend thêm `pnpm --filter @ocop/api test -- --runInBand --runTestsByPath src/utils/print-data.spec.ts`). Baseline đỏ thì báo và xử lý trước theo AGENTS.md.
2. Triển khai thay đổi tối thiểu, hoàn chỉnh mọi caller và kiểm thử của ticket; không nới hay xóa kỳ vọng test hiện có của Mẫu số 01.
3. Kiểm chứng trên đúng 2 ranh giới đã chốt:
   - Sinh tệp PDF A4 thật, kiểm tra tự động kích thước `210 × 297 mm`, đúng số trang (Mẫu 02: 4, Mẫu 03: 1, Bộ 1–24 & 26: 5, Bộ 25: 4), nhúng Times New Roman, 0 ảnh raster, không tràn/chồng chữ; render PNG 200 DPI đặt cạnh trang PDF nguồn và mở xem trực quan để xác nhận căn giữa, căn lề, căn dọc, dấu tích và dấu tiếng Việt.
   - Khi có thay đổi giao diện/bố cục/tuyến xem trước, chạy ứng dụng và dùng MCP `agent-desktop` kiểm tra trực tiếp cửa sổ trình duyệt đang chạy (không chỉ đọc code).
   - Khi chạm backend (#140, #144), chạy test unit backend và test phân quyền; tuyệt đối không chạy migrate/seed hay test DB khi `DATABASE_URL` trỏ tới cổng tunnel cloud `15432`.
4. Ở #144, giao toàn bộ diff cho subagent reviewer độc lập chưa viết mã nguồn trong chuỗi việc này tự chạy lệnh kiểm tra và mở ảnh đối chiếu; xử lý xong lỗi trong phạm vi rồi xác minh lại.
5. Trước khi đóng mỗi ticket con:
   - Chạy kiểm tra đầy đủ theo phạm vi (`pnpm typecheck`, `pnpm --filter @ocop/web format:check`, `pnpm build`, unit test web/backend, check SSR/Playwright liên quan).
   - Cập nhật PROGRESS.md theo định dạng dự án và comment đầy đủ bằng chứng (lệnh đã chạy, output, số trang từng bộ, đường dẫn ảnh đối chiếu, kết quả review và phần chưa xác minh — nêu rõ nếu chưa in giấy thật trên máy in vật lý) vào đúng ticket rồi mới đóng ticket con.
6. Không tự commit, push, merge, triển khai môi trường thật; không sửa hoặc đóng issue cha #137 và các issue cũ (#112, #122–#126). Kết thúc phiên báo rõ ticket đã hoàn tất, ticket còn mở, lệnh/output đã chạy và phần chưa kiểm chứng.
```
