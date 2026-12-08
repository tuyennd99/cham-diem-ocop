# Ticket triển khai: In Mẫu số 02, Mẫu số 03 và 26 bộ phiếu tiêu chí sản phẩm mẫu A4

Đặc tả: [#137](https://github.com/tuyennd99/cham-diem-ocop/issues/137) (`docs/superpowers/specs/2026-12-07-print-forms-mau-02-03-and-26-criteria-sets-spec.md`).
Ngày tạo và kiểm chứng: 07/12/2026.

Người dùng đã duyệt đặc tả và cách chia 7 ticket lát cắt dọc cùng quan hệ phụ thuộc. Toàn bộ 7 ticket bên dưới đã được xuất bản lên GitHub với nhãn `ready-for-agent`, gắn quan hệ sub-issue native với `#137` và gắn liên kết phụ thuộc native (`blocked-by`).

| Phần | Ticket | Kết quả bàn giao | Phụ thuộc native (`blocked-by`) | Nhãn |
| :---: | --- | --- | --- | --- |
| 1 | [#138](https://github.com/tuyennd99/cham-diem-ocop/issues/138) | Tách khung chỉnh bố cục A4 dùng chung, menu chọn mẫu và in Mẫu số 03 (1 trang A4) | Không có | `ready-for-agent` |
| 2 | [#139](https://github.com/tuyennd99/cham-diem-ocop/issues/139) | In Mẫu số 02 — Báo cáo tự đánh giá về sản phẩm (4 trang A4 + chống tràn mô tả) | `#138` | `ready-for-agent` |
| 3 | [#140](https://github.com/tuyennd99/cham-diem-ocop/issues/140) | Engine phiếu tiêu chí A4 hai cột, đầu phiếu đủ 5 dòng (`01-00004-000123-2026`), lối in mẫu trắng cho Người dùng và Bộ 1 (`Rau, củ, quả, hạt tươi`) | `#138` | `ready-for-agent` |
| 4 | [#141](https://github.com/tuyennd99/cham-diem-ocop/issues/141) | Nạp cấu hình và kiểm chứng 12 bộ Thực phẩm (Bộ 2–13, trang PDF 24–83) | `#140` | `ready-for-agent` |
| 5 | [#142](https://github.com/tuyennd99/cham-diem-ocop/issues/142) | Nạp cấu hình và kiểm chứng 12 bộ Đồ uống, Dược liệu, Thủ công và Sinh vật cảnh (Bộ 14–25, trang PDF 84–142) | `#140` | `ready-for-agent` |
| 6 | [#143](https://github.com/tuyennd99/cham-diem-ocop/issues/143) | Hỗ trợ hàng nhánh `a./b.` và nạp Bộ 26 (`Dịch vụ du lịch cộng đồng, sinh thái và điểm du lịch`, trang PDF 143–147) | `#140` | `ready-for-agent` |
| 7 | [#144](https://github.com/tuyennd99/cham-diem-ocop/issues/144) | Hoàn thiện ca biên/phiếu lịch sử, kiểm chứng tổng thể 26 bộ + Mẫu 02/03 và review độc lập | `#139`, `#141`, `#142`, `#143` | `ready-for-agent` |

## Phụ thuộc và trình tự triển khai

- Bắt đầu từ `#138` (không có blocker).
- Lộ trình ưu tiên đã chốt theo 2 chặng:
  - **Chặng 1 (Mẫu số 02 & Mẫu số 03)**: `#138` → `#139`. Hoàn thiện và nghiệm thu xong Chặng 1 trước khi sang Chặng 2.
  - **Chặng 2 (26 bộ phiếu tiêu chí sản phẩm mẫu A4)**: `#140` → `#141`, `#142`, `#143` → `#144`.
- Về kỹ thuật, `#140` chỉ bị chặn bởi `#138`; `#141`, `#142`, `#143` độc lập nhau về cấu hình bộ tiêu chí sau khi `#140` hoàn tất (lưu ý không sửa đồng thời cùng một file đăng ký nếu giao song song). `#144` chờ đủ `#139`, `#141`, `#142`, `#143`.
- Mỗi ticket đều có kiểm chứng đầu ra của chính mình (xuất PDF thật + kiểm tra hình học/căn chỉnh + đối chiếu 200 DPI + chạy lệnh kiểm tra dự án); không dồn toàn bộ kiểm thử sang `#144`.
- Không sửa nội dung hay đóng issue cha `#137`, và giữ nguyên các issue cũ (`#112`, `#122`–`#126`).
- GitHub là nguồn quản lý trạng thái chính; luôn đọc lại issue, bình luận mới nhất và trạng thái phụ thuộc native trước khi nhận việc.

## Prompt giao việc

Prompt thực hiện cả chuỗi hoặc từng ticket nằm tại [2026-12-07-print-forms-mau-02-03-and-26-criteria-sets-execution-prompt.md](2026-12-07-print-forms-mau-02-03-and-26-criteria-sets-execution-prompt.md).
