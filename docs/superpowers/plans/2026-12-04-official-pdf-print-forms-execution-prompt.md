[$ponytail](C:/Users/lllll/.agents/skills/ponytail/SKILL.md) [$caveman](C:/Users/lllll/.agents/skills/caveman/SKILL.md) [$verification-loop](D:/project/chamdiemocop/.agents/skills/verification-loop/SKILL.md)

Thực hiện các ticket con #113–#125 của https://github.com/tuyennd99/cham-diem-ocop/issues/112 trong dự án D:\project\chamdiemocop. Đặc tả và cách chia ticket đã được duyệt; bắt đầu triển khai, không lặp lại phỏng vấn hoặc tạo lại ticket.

Đọc AGENTS.md, GLOSSARY.md, PROGRESS.md, đặc tả D:\project\chamdiemocop\docs\superpowers\specs\2026-12-04-official-pdf-print-forms-spec.md và bảng ticket D:\project\chamdiemocop\docs\superpowers\plans\2026-12-04-official-pdf-print-forms-tickets.md. Đọc toàn bộ #112, ticket đang làm, bình luận mới nhất và phụ thuộc gốc trên GitHub. Áp dụng ponytail mức full, caveman; dùng verification-loop theo lệnh và phạm vi của AGENTS.md.

Nguồn đối chiếu duy nhất:
D:\project\chamdiemocop\26_2026_QD_TTg_Ban_hành_Bộ_tiêu_chí_và_quy_trình_đánh_giá_OCOP.pdf
SHA-256: 356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3.
Kiểm tra hash trước khi trích xuất. Nếu thiếu nguồn trong worktree, dùng đúng tệp trên máy hoặc tài nguyên đã bàn giao có truy vết; không tải bản khác và coi là cùng nguồn.

Thực hiện từng ticket một, bắt đầu #113 nếu còn mở và không bị chặn. Quan hệ đã duyệt:
- #113: Mẫu 01, không có blocker.
- #114: bộ rau trắng/đã chấm, chờ #113.
- #115–#122: các nhóm tiêu chí còn lại, đều chờ #114.
- #123 và #124: Mẫu 02/03, đều chờ #113.
- #125: nghiệm thu, chờ đủ #115–#124.

Chỉ bắt đầu khi blocker đã hoàn thành và thay đổi cần thiết có trong cây mã đang dùng. Sau mỗi ticket đạt kiểm chứng, tiếp tục ticket đủ điều kiện tiếp theo; bỏ qua phần đã hoàn thành sau khi xác minh. Không mở rộng phạm vi hoặc làm song song nhiều ticket.

Với mỗi ticket:
1. Kiểm tra thay đổi sẵn có và lịch sử gần nhất; giữ công việc của người khác. Chạy baseline phù hợp trước khi sửa. Baseline đỏ phải báo và xử lý theo AGENTS.md; cùng lỗi thất bại ba lần thì dừng hướng thử đó, báo lỗi/cách đã thử/giả thuyết.
2. Đọc luồng dữ liệu in hiện có rồi sửa tối thiểu, hoàn chỉnh từ dữ liệu tới PDF. Tái sử dụng dịch vụ, snapshot, API, kiểm tra quyền và bộ kiểm tra in hiện có.
3. Giữ nguyên trang nguồn làm nền cố định, điền đúng tọa độ và dấu chọn. Giữ A4 100%, nội dung, bảng, dòng chấm, chữ ký, ngắt trang và số trang chính. Không dựng bố cục chỉ “tương tự”.
4. Xuất PDF thực tế và xem ảnh từng trang; đối chiếu cạnh nhau/chồng với nguồn. Kiểm tra riêng vùng dữ liệu điền, phương án cùng điểm, trường trống, tiếng Việt, chuỗi dài, nháp, phiếu một phần và dữ liệu lịch sử. Không nới ngưỡng so sánh hoặc thay ảnh chuẩn để che lỗi.
5. Chạy kiểm tra theo phạm vi: kiểu, định dạng, build client/SSR, test in và SSR liên quan; thêm kiểm tra API/DB nếu thay hợp đồng đọc/quyền. Chỉ chạy DB khi đã xác định môi trường cục bộ an toàn, không dùng tunnel cloud.
6. Giao diff thay đổi nhiều module hoặc dữ liệu/phân quyền cho reviewer độc lập chưa viết mã trong việc đó. Ghi bằng chứng lệnh, PDF/ảnh đối chiếu, số trang và phần chưa xác minh vào PROGRESS.md và bình luận ticket trước khi đóng ticket đạt đủ tiêu chí.

Không đổi tiêu chí, điểm, quy tắc sao, mã hồ sơ hoặc snapshot đã lưu. Không seed, migration, xóa dữ liệu hay thêm phân hệ nhập/lưu/duyệt Mẫu 02/03. Nội dung chưa có dữ liệu để trống điền tay; không tự sinh nhận xét, chứng nhận, chữ ký hoặc dấu. Nếu dữ liệu lệch PDF, ghi nhận riêng; không tự sửa và tính lại kết quả.

Giữ test hiện có. Chỉ cập nhật kỳ vọng đúng hành vi đổi theo đặc tả, chẳng hạn Mẫu 01 thành hai trang và ảnh thành phụ lục chọn thêm. Không thêm thư viện nếu công cụ đã có đáp ứng; nếu thực sự cần thư viện mới, thực hiện quy trình chọn thư viện của dự án.

#125 cần bằng chứng in giấy A4 100% cho Mẫu 01, một bộ phiếu nhiều trang và Mẫu 02/03. Nếu chưa có máy in hoặc người xác nhận bản giấy, hoàn thành phần tự kiểm được, để #125 mở và báo chính xác bước còn thiếu. Không báo toàn bộ công việc hoàn tất chỉ vì PDF hoặc test xanh.

Không tự commit, push, merge, đóng #112 hoặc triển khai môi trường thật. Khi kết thúc, báo ticket đã hoàn tất, ticket còn mở, kiểm tra đã chạy, đường dẫn bằng chứng và blocker thực tế.

