# Ticket cho #131: Hoàn thiện Người dùng, Vai trò và Đơn vị

Ngày: 06/12/2026. **Người dùng đã duyệt lớp kiểm thử và bốn ticket; đã đăng và đọc lại xác minh trên GitHub.**

Đặc tả cha: [#131](https://github.com/tuyennd99/cham-diem-ocop/issues/131). Cả năm issue đang mở, có nhãn `ready-for-agent`.

Đặc tả đã viết trước: [Hoàn thiện Người dùng, Vai trò và Đơn vị](../specs/2026-12-06-admin-users-ui-refinement-spec.md).

## Lớp kiểm thử đã duyệt

Một lớp chính: trang thật trong trình duyệt, router/component thật, API fixture theo harness giao diện hiện có. Mỗi ticket có kiểm tra hành vi của chính nó, không dồn test sang một ticket cuối. Typecheck, format và build/SSR là kiểm tra hỗ trợ. Không thêm DB test vì không đổi API/schema/quyền.

## Bốn ticket đã đăng

1. **Thu gọn tiêu đề mobile và thống nhất thao tác của ba tab.**
   - **Blocked by:** không có ticket con khác.
   - **Đầu ra:** hết khoảng trắng 280px, Tạo/Tải lại ở cùng vị trí tương đối, đúng hành vi theo tab; kiểm tra cả mobile và desktop.
   - **Audit:** F1, F9.
   - [#132 — nội dung đầy đủ](https://github.com/tuyennd99/cham-diem-ocop/issues/132).
2. **Cuộn và sắp xếp bảng bằng bàn phím, có trạng thái hỗ trợ.**
   - **Blocked by:** không có ticket con khác.
   - **Đầu ra:** focus đúng lớp cuộn, ArrowLeft/Right hoạt động, tiếp cận nút Sửa và có chiều sắp xếp được công bố đúng.
   - **Audit:** F2, F3.
   - [#133 — nội dung đầy đủ](https://github.com/tuyennd99/cham-diem-ocop/issues/133).
3. **Đọc nhanh vai trò, quyền và trạng thái trong danh sách.**
   - **Blocked by:** không có ticket con khác.
   - **Đầu ra:** vai trò luôn thấy, quyền hiệu lực mặc định gọn và mở đọc đủ; trạng thái ba đối tượng gọn, rõ, đúng nghĩa.
   - **Audit:** F4, F5.
   - [#134 — nội dung đầy đủ](https://github.com/tuyennd99/cham-diem-ocop/issues/134).
4. **Phân biệt hai danh sách phiếu và giữ khung giao diện nhất quán.**
   - **Blocked by:** không có ticket con khác.
   - **Đầu ra:** menu đủ chữ phân biệt, cùng tên truy cập, đúng quyền/đích đến; màu chữ menu và shadow tab qua token hiện có.
   - **Audit:** F6, F8.
   - [#135 — nội dung đầy đủ](https://github.com/tuyennd99/cham-diem-ocop/issues/135).

## Vì sao không xếp chuỗi 1–2–3–4

Bốn phần có thể demo và nghiệm thu độc lập. Cùng sử dụng CSS, bảng hoặc khung không phải phụ thuộc chức năng; xếp chuỗi sẽ tạo blocker giả. Khi triển khai từng việc, tích hợp với thay đổi có sẵn và chạy lại kiểm tra liên quan. Không cần ticket refactor hoặc kiểm thử riêng.

**Điều kiện chung trước sửa mã:** công việc density đang làm phải xác định được quyết định hiện hành và baseline. Nếu baseline đỏ còn tồn tại, xử lý ở công việc sở hữu trước theo quy tắc repo. F7 không bị bỏ sót: theo dõi tại công việc đó, chưa tạo ticket trùng hoặc tự quyết lại kích thước/vùng chạm. Đây là ràng buộc vận hành; chỉ chuyển thành dependency native nếu tìm được issue thực tế phù hợp.

## Kết quả đăng và kiểm chứng

- Người dùng xác nhận giữ nguyên bốn ticket, lớp kiểm thử và không có cạnh chặn giữa chúng; không cần hỏi lại.
- Sau ba lần thử CLI vẫn lỗi TLS, đã dùng kết nối GitHub trong ứng dụng làm phương án dự phòng. Đã xác minh repository đúng `tuyennd99/cham-diem-ocop`, quyền quản lý repository, nhãn hiện có, toàn bộ danh sách issue mở và nội dung/bình luận liên quan của #49/#109.
- Không có issue mở trùng bốn phần việc. #49 và #109 đã đóng kèm bằng chứng; không dùng chúng làm blocker đang mở. Chưa có issue mở tương ứng công việc density mới được ghi trong nhật ký địa phương; giữ ràng buộc baseline trước triển khai.
- Đã tạo #131 trước, sau đó #132/#133/#134/#135; cả năm có `ready-for-agent` và trạng thái mở. Không sửa hoặc đóng nội dung/trạng thái issue cha sau khi tạo.
- Đọc lại cả năm issue: body khớp chính xác nội dung gửi sau chuẩn hóa xuống dòng; tiêu đề, nhãn và trạng thái đúng. Bốn ticket đều bắt đầu bằng `Part of #131`, có liên kết Parent thật.
- Đọc endpoint dependency native của từng ticket: cả bốn danh sách `blocked_by` rỗng, đúng bản chia đã duyệt.
- **Giới hạn:** công cụ kết nối không cung cấp thao tác tạo sub-issue native; CLI không dùng được do TLS. Đã dùng liên kết nội dung dự phòng theo quy ước repo. Chưa có quan hệ cha–con native, không báo thay thế văn bản là native.
- Không triển khai UI, không sửa API/DB và không đổi kỳ vọng test trong công việc đăng ticket này.
