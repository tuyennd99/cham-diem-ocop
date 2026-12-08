# Đặc tả: Phân trang lịch sử hồ sơ

Trạng thái: phạm vi kiểm thử đã được xác nhận; [đặc tả trên GitHub](https://github.com/tuyennd99/cham-diem-ocop/issues/145).

## Vấn đề

Tab Tiến độ hiển thị toàn bộ lịch sử trạng thái và lịch sử cập nhật, công bố kết quả. Khi lịch sử dài, trang khó theo dõi và dữ liệu tải về tăng theo số sự kiện.

## Giải pháp

Mỗi mục tải độc lập 5 sự kiện mới nhất; nút “Xem thêm” tải tối đa 20 sự kiện cũ hơn từ máy chủ. Có thể thu gọn về 5 sự kiện ban đầu, không dùng khung cuộn lồng. Giữ đầy đủ thời gian, người thực hiện, lý do và thông tin kết quả như hiện nay.

## Tình huống sử dụng

1. Là Chủ trì hoặc Quản trị có quyền xem hồ sơ, tôi muốn thấy sự kiện gần nhất trước để nắm tình hình nhanh.
2. Tôi muốn mở thêm lịch sử trạng thái để xem các lần duyệt, trả và nộp lại trước đó.
3. Tôi muốn mở thêm lịch sử kết quả để xem các lần cập nhật và công bố trước đó.
4. Tôi muốn thu gọn từng mục độc lập để trở lại phần quan trọng của trang.
5. Tôi muốn thấy trạng thái đang tải, lỗi và cách thử lại để không nhầm lỗi với lịch sử trống.
6. Tôi muốn đọc thời gian, người thực hiện, lý do, điểm và mức sao như trước để hiểu từng sự kiện.
7. Khi lịch sử thay đổi trong lúc xem, tôi muốn chuyển trang không lặp hoặc bỏ sót các sự kiện cũ.
8. Là Người dùng, tôi chỉ được xem thông tin hồ sơ và kết quả theo quyền công bố hiện hành.
9. Là người vận hành, tôi muốn thao tác bằng bàn phím và đọc được nhãn nút, trạng thái tải và lỗi.

## Quyết định triển khai

- Máy chủ giới hạn dữ liệu ở tầng truy vấn và API; chỉ thu gọn trên giao diện không đáp ứng yêu cầu.
- Mỗi loại lịch sử có cursor riêng, giới hạn số bản ghi đầu vào và thứ tự giảm ổn định. Lịch sử trạng thái dùng thứ tự sự kiện; lịch sử kết quả cần khóa phụ duy nhất khi trùng thời điểm.
- Kiểm tra cursor thuộc đúng hồ sơ và loại lịch sử; từ chối dữ liệu không hợp lệ. Giữ chính sách xác thực, phân quyền và công bố hiện hành.
- Tải bổ sung không yêu cầu đếm toàn bộ lịch sử; chỉ hiển thị nút khi còn dữ liệu. Làm mới sau thay đổi liên quan để thấy sự kiện mới.
- Kiểm tra các nơi dùng hợp đồng chi tiết hồ sơ trước khi giảm lịch sử trả về; hướng dẫn mở lại hồ sơ hiện phụ thuộc bản ghi kết quả hiện hành, không được thay đổi hành vi khi dữ liệu được phân trang.
- Kiểm tra chỉ mục hiện có và kế hoạch truy vấn; chỉ thêm migration chỉ mục nếu cần. Không chạy migration trên dữ liệu đang dùng khi chưa xác định môi trường.
- Không thay đổi nội dung, xóa hoặc sửa lịch sử đã lưu. Không mở rộng quyền xem.

## Kiểm thử

- Ưu tiên kiểm thử hành vi qua API với cơ sở dữ liệu biệt lập: dữ liệu rỗng, ít hơn hoặc vượt quá một trang, ranh giới trang, thời điểm trùng, sự kiện mới thêm giữa các lần tải, cursor sai hồ sơ và quyền truy cập.
- Kiểm tra giao diện với mỗi lịch sử: tải đầu, tải tiếp, thu gọn, lỗi và thử lại; kiểm tra hướng dẫn mở lại hồ sơ vẫn đúng khi lịch sử dài.
- Dùng các kiểm thử API và quy trình hồ sơ sẵn có làm tiền lệ; chỉ cập nhật kỳ vọng của hành vi lịch sử được yêu cầu thay đổi.
- Chạy kiểm tra kiểu, kiểm thử phù hợp và review độc lập trước khi báo hoàn tất; chỉ chạy kiểm thử DB sau khi xác định `DATABASE_URL` và tác động.

## Ngoài phạm vi

Tìm kiếm, lọc, xuất lịch sử, thay đổi nghiệp vụ duyệt/chấm/công bố, thay đổi quyền và xóa dữ liệu.

## Ghi chú

Đặc tả và ticket chính thức đặt trên GitHub theo quy ước dự án. Đối chiếu bình luận mới nhất trên ticket trước khi triển khai.
