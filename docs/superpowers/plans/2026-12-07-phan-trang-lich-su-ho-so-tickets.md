# Dự thảo ticket: Phân trang lịch sử hồ sơ

Trạng thái: đã xác nhận; [ticket trên GitHub](https://github.com/tuyennd99/cham-diem-ocop/issues/146).

## Phân trang hai mục lịch sử hồ sơ

**Phụ thuộc:** Không.

**Kết quả:** Người có quyền xem hồ sơ thấy 5 sự kiện mới nhất tại mỗi mục lịch sử; có thể tải thêm tối đa 20 sự kiện cũ mỗi lần và thu gọn độc lập. Dữ liệu được giới hạn ngay tại máy chủ.

**Tiêu chí nghiệm thu:**

- [ ] Hai lịch sử sắp xếp mới nhất trước; thông tin từng sự kiện được giữ đầy đủ.
- [ ] Nút tải thêm chỉ xuất hiện khi còn sự kiện; tải, lỗi, thử lại và thu gọn hoạt động độc lập, hỗ trợ bàn phím.
- [ ] Cursor ổn định khi có sự kiện mới và khi các sự kiện kết quả trùng thời điểm; không lặp hoặc bỏ sót sự kiện cũ.
- [ ] Giữ quyền truy cập, quyền công bố và hướng dẫn mở lại hồ sơ; từ chối cursor không hợp lệ hoặc không thuộc hồ sơ.
- [ ] Kiểm thử API với dữ liệu biệt lập và kiểm tra giao diện phù hợp; không tự chạy migration hoặc test DB trên môi trường chưa xác định.
- [ ] Ghi bằng chứng kiểm thử và phần chưa kiểm chứng; review độc lập trước khi hoàn tất.

Ticket này đi xuyên suốt API, dữ liệu và giao diện cho cả hai mục vì chúng cùng thuộc một màn hình và cùng giải quyết một nhu cầu sử dụng.
