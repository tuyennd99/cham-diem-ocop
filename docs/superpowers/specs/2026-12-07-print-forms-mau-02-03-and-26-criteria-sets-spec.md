# Đặc tả: In Mẫu số 02, Mẫu số 03 và 26 bộ phiếu tiêu chí sản phẩm mẫu A4

Ngày: 07/12/2026.

Ticket: [#137](https://github.com/tuyennd99/cham-diem-ocop/issues/137), nhãn `ready-for-agent`.

Trạng thái: Đã chốt toàn bộ yêu cầu và ranh giới kiểm thử qua hội thoại; đã xuất bản đặc tả lên GitHub, chưa chỉnh sửa mã nguồn ứng dụng.

## Problem Statement

Người tạo phiếu đăng ký sản phẩm OCOP (Người dùng và Quản trị tạo phiếu thay) cùng Chủ trì hiện chỉ in được Mẫu số 01 theo chuẩn vector A4 sắc nét. Để hoàn thiện bộ hồ sơ giấy theo Quyết định 26/2026/QĐ-TTg, người làm hồ sơ vẫn phải tự tải hoặc tự gõ lại Mẫu số 02 (Báo cáo tự đánh giá về sản phẩm — 4 trang), Mẫu số 03 (Báo cáo đánh giá một số nội dung của hồ sơ — 1 trang của UBND cấp xã), và chưa thể in phiếu tiêu chí trắng tương ứng phân loại sản phẩm để tự đối chiếu.

Đồng thời, màn hình in phiếu tiêu chí trắng và phiếu chấm điểm hiện tại của Giám khảo, Chủ trì và Quản trị đang dùng bảng HTML năm cột với bố cục riêng của phần mềm, không khớp bảng hai cột của 26 bộ sản phẩm trong Phụ lục II PDF gốc (ví dụ bộ Rau, củ, quả, hạt tươi gốc dài 5 trang nhưng bản in HTML bị đẩy thành 11 trang phiếu trắng và 7 trang phiếu đã chấm), thiếu dòng điều kiện loại hồ sơ, thiếu nhiều hàng ghi chú/yêu cầu trong bảng, và phiếu đã chấm không giữ đầy đủ các phương án để đánh dấu chọn.

## Solution

Mở rộng hệ thống in A4 vector sắc nét bằng `Times New Roman` (tái sử dụng kiến trúc trình xem trước, chỉnh bố cục A4 và xuất PDF của Mẫu số 01) cho toàn bộ hai nhóm biểu mẫu còn lại của Quyết định 26/2026/QĐ-TTg, triển khai theo hai chặng độc lập:

- **Chặng 1 — Mẫu số 02 (4 trang) và Mẫu số 03 (1 trang)**: Bổ sung lựa chọn in Mẫu số 02 và Mẫu số 03 ngay tại menu in hồ sơ cùng bộ chuyển mẫu nhanh trên thanh công cụ màn hình xem trước. Tự điền in đậm các thông tin đã có trên hồ sơ, giữ dòng chấm và ô chọn trống cho phần hệ thống chưa thu thập để điền tay trên bản giấy. Mỗi mẫu xuất ra một tệp PDF A4 độc lập, bỏ số trang theo quyển gốc.
- **Chặng 2 — 26 bộ phiếu tiêu chí sản phẩm mẫu A4 (Phụ lục II)**: Xây dựng một engine dựng bảng A4 hai cột vector duy nhất nạp bộ cấu hình dữ liệu tĩnh của đủ 26 bộ sản phẩm đối chiếu từ PDF gốc (25 bộ dài 5 trang, Bộ 25 dài 4 trang). Áp dụng đồng bộ cho mẫu trắng 26 bộ, phiếu chấm cá nhân của Giám khảo/Chủ trì/Quản trị (giữ đủ phương án, đánh dấu tích vector vào đúng phương án đã chấm), và mở thêm lối in phiếu tiêu chí trắng gắn hồ sơ cho Người dùng tạo phiếu. Phiếu gắn hồ sơ tự điền sẵn đủ 5 dòng đầu phiếu từ dữ liệu hệ thống (gồm `Mã số sản phẩm` theo công thức `<Mã tỉnh>-<Mã xã>-<STT 6 chữ số>-<Năm>`).

## User Stories

1. Là Người dùng, tôi muốn chọn in Mẫu số 01, Mẫu số 02 hoặc Mẫu số 03 từ cùng một menu gọn gàng trên trang chi tiết hồ sơ, để chuẩn bị trọn bộ hồ sơ giấy mà không rối thanh thao tác.
2. Là Người dùng, tôi muốn chuyển nhanh qua lại giữa Mẫu số 01, Mẫu số 02 và Mẫu số 03 ngay trên thanh công cụ màn hình xem trước, để không phải quay lại trang chi tiết hồ sơ sau mỗi lần xuất PDF.
3. Là Người dùng, tôi muốn xuất riêng từng tệp PDF A4 cho Mẫu số 02 (4 trang) và Mẫu số 03 (1 trang), để in tách biệt từng biểu mẫu đúng quy cách nộp hồ sơ giấy.
4. Là Người dùng, tôi muốn Mẫu số 02 và Mẫu số 03 có thể in ngay từ trạng thái bản nháp hoặc bị trả lại (có nhãn `BẢN NHÁP` rõ ràng ở góc trên), để chủ động chuẩn bị hồ sơ giấy trước khi nộp chính thức.
5. Là Người dùng, tôi muốn Mẫu số 02 và Mẫu số 03 của hồ sơ đã nộp luôn lấy đúng dữ liệu ảnh chụp tại thời điểm nộp (`registrationSnapshot`), để bản giấy khớp hoàn toàn với hồ sơ đã nộp trên hệ thống.
6. Là Người dùng, tôi muốn Mẫu số 02 và Mẫu số 03 được dựng bằng chữ vector `Times New Roman` sắc nét, thẳng hàng và không mang nhiễu scan, để bản in giấy rõ ràng như Mẫu số 01.
7. Là Người dùng, tôi muốn được chỉnh bố cục (vị trí, kích thước, cỡ chữ, giãn dòng, căn lề, chuyển trang) trên trình xem trước A4 trong khi toàn bộ nội dung hồ sơ vẫn bị khóa, để tinh chỉnh trước khi in mà không làm sai lệch dữ liệu gốc.
8. Là Người dùng, tôi muốn Mẫu số 02 tự điền in đậm tên chủ thể, địa chỉ, điện thoại, email, họ tên đại diện pháp luật và tên sản phẩm từ hồ sơ đã nhập, để giảm chép tay lặp lại.
9. Là Người dùng, tôi muốn các trường chưa được hệ thống thu thập trên Mẫu số 02 (loại hình tổ chức, giới tính, dân tộc, địa chỉ thường trú, ngày thành lập, số giấy đăng ký kinh doanh, các ô chọn pháp lý/SHTT, lịch sử hình thành, cơ cấu tổ chức, ngày ký) giữ nguyên dòng chấm và ô vuông trống, để tự điền tay chính xác theo thực tế.
10. Là Người dùng, tôi muốn Mẫu số 02 giữ đầy đủ bốn phần (Phần I đến Phần IV), toàn bộ khối ô chọn `a–d`, bảng 15 dòng hướng dẫn tài liệu minh chứng ở Phần III, đoạn lưu ý đánh giá lại và khối chữ ký đại diện cơ sở, để không thiếu bất kỳ hướng dẫn nào của mẫu gốc.
11. Là Người dùng, tôi muốn khi mô tả sản phẩm quá dài (lên tới 10.000 ký tự) không làm vỡ bốn trang chính của Mẫu số 02 và không bị cắt chữ âm thầm, mà tự động đưa phần mô tả đầy đủ sang trang tiếp nối có chỉ dẫn rõ ở mục 7.
12. Là Người dùng, tôi muốn Mẫu số 03 hiển thị đúng quốc hiệu, tiêu ngữ, tiêu đề UBND xã/phường, Phần I thông tin chung, Phần II bốn nội dung đánh giá để trống, đoạn đề nghị và chữ ký `T.M ỦY BAN NHÂN DÂN`, để in sẵn mang lên xã xem xét xác nhận.
13. Là Người dùng, tôi muốn tên xã/phường và tỉnh/thành phố điền vào Mẫu số 03 không bao giờ bị lặp tiền tố (`XÃ XÃ ...`, `PHƯỜNG PHƯỜNG ...`, `TỈNH TỈNH ...`), để văn bản hành chính chuẩn xác.
14. Là Người dùng, tôi muốn các mục chưa có dữ liệu trên Mẫu số 03 (loại hình tổ chức, giới tính, dân tộc, địa chỉ thường trú, bốn mục nhận xét cấp xã và địa bàn chưa khai báo) giữ trống theo dòng chấm mẫu, để không tự tạo nhận xét thay cơ quan quản lý.
15. Là Người dùng, tôi muốn bản in Mẫu số 02, Mẫu số 03 và 26 bộ phiếu tiêu chí bỏ số trang in theo quyển gốc (`4–8` và `2–130`), để từng bản in rời không bắt đầu từ số trang giữa quyển.
16. Là Quản trị tạo phiếu thay (`PRODUCT_WRITE_ON_BEHALF`) và Chủ trì (`ADMIN_VIEW`), tôi muốn có cùng quyền và giao diện in Mẫu số 02 và Mẫu số 03 cho hồ sơ được phép xem, để hỗ trợ chủ thể và kiểm tra hồ sơ thống nhất.
17. Là Người dùng, tôi muốn có thêm lựa chọn in mẫu phiếu tiêu chí trắng tương ứng với phân loại sản phẩm ngay trong menu in hồ sơ của mình, để tự đối chiếu tiêu chí khi viết Báo cáo tự đánh giá Mẫu số 02.
18. Là Quản trị, tôi muốn chức năng in phiếu tiêu chí trắng dành cho Người dùng chỉ trả về bộ tiêu chí và thông tin đầu phiếu của đúng hồ sơ người đó sở hữu, tuyệt đối không lộ phiếu chấm hay điểm của Giám khảo và chặn truy cập hồ sơ người khác.
19. Là Giám khảo, Chủ trì và Quản trị, tôi muốn in được mẫu trắng chuẩn A4 cho đủ 26 bộ sản phẩm theo Phụ lục II với bảng hai cột `Các tiêu chí` và `Thang điểm` đúng cấu trúc PDF gốc.
20. Là Giám khảo, Chủ trì và Quản trị, tôi muốn 25 bộ sản phẩm giữ đúng bố cục 5 trang và Bộ 25 (`Động vật cảnh`) giữ đúng bố cục 4 trang ở bộ dữ liệu chuẩn, thay vì bị kéo dài bất thường như bản HTML cũ.
21. Là Giám khảo, tôi muốn phiếu tiêu chí hiển thị đủ tiêu đề bộ, dòng phân nhóm `(Sản phẩm: ...)`, đường gạch nối, năm dòng thông tin đầu phiếu và đúng câu `Hồ sơ bị loại khi:` đặc thù của từng bộ (và ẩn dòng này ở Bộ 26 như bản gốc).
22. Là Giám khảo, tôi muốn các hàng `Yêu cầu:` và `Ghi chú:` in nghiêng xen giữa bảng của từng bộ trong 26 bộ được hiển thị đầy đủ đúng vị trí, dù dữ liệu chấm điểm trong cơ sở dữ liệu chưa lưu riêng các dòng chú thích này.
23. Là Giám khảo, tôi muốn Bộ 26 (`Dịch vụ du lịch cộng đồng, du lịch sinh thái và điểm du lịch`) hiển thị rõ các hàng nhánh chọn một trong hai trường hợp (`a. Trường hợp 1` / `b. Trường hợp 2`) tại các mục 8, 9 và 15.
24. Là Giám khảo, tôi muốn ba lỗi in rõ ràng trong PDF gốc được sửa sạch trên bản in (Bộ 20 `Dược liệu khác`, Bộ 26 Phần A `(40 Điểm)` khớp cột điểm `40`, và Bộ 26 có đủ dòng chú giải dấu sao cuối bảng), để tránh gây hiểu nhầm khi chấm điểm.
25. Là Giám khảo, tôi muốn mẫu trắng độc lập (không gắn hồ sơ cụ thể) giữ dòng chấm trống cho cả năm dòng thông tin đầu phiếu, để sử dụng chung khi chấm trên giấy.
26. Là Giám khảo, Chủ trì, Quản trị và Người dùng, tôi muốn mọi phiếu tiêu chí gắn với một hồ sơ cụ thể tự điền in đậm sẵn tất cả thông tin hệ thống đã có ở năm dòng đầu phiếu: tên sản phẩm, mã số sản phẩm, tên chủ thể sản xuất, số điện thoại và địa chỉ.
27. Là người in hồ sơ, tôi muốn `Mã số sản phẩm` trên phiếu gắn hồ sơ tự ghép đúng công thức `<Mã tỉnh>-<Mã xã>-<STT>-<Năm>` theo Quyết định 19/2025/QĐ-TTg, trong đó `STT` lấy phần số 6 chữ số của mã hồ sơ hệ thống (ví dụ `01-00004-000123-2026`), và giữ `...` ở bất kỳ thành phần nào còn thiếu.
28. Là Giám khảo, khi in phiếu đã chấm hoặc phiếu nháp của mình, tôi muốn giữ nguyên tất cả các phương án trong bảng và đánh dấu tích rõ ràng vào đúng phương án tôi đã chọn.
29. Là Giám khảo, đối với các tiểu tiêu chí chỉ có một mức điểm (như mục `2.4` ở 20 bộ và mục `2.3` ở Bộ 21–22), tôi muốn có thêm một dòng phụ có ô vuông chọn để khi chấm mục này sẽ hiện dấu tích nhất quán như mọi chỉ tiêu khác.
30. Là người in hồ sơ, tôi muốn dấu tích chọn được vẽ bằng vector SVG căn đúng tâm ô vuông vector thẳng cột dọc, để hiển thị và xuất PDF giống hệt nhau trên cả Windows và Linux mà không lệ thuộc phông ký hiệu hệ điều hành.
31. Là người in hồ sơ, tôi muốn mọi bảng trên 26 bộ và Mẫu số 02 có đường kẻ đơn sắc nét, cột `Thang điểm` và tiêu đề phần căn giữa chuẩn xác, nội dung căn lề đều, căn dọc nhất quán giữa các ô và không tràn hay đè chữ.
32. Là Giám khảo và Chủ trì, tôi muốn hàng cuối bảng luôn giữ nguyên `TỔNG CỘNG | 100` theo thang điểm mẫu, trong khi tổng điểm thực đạt hiển thị rõ trên thanh công cụ màn xem trước và có tùy chọn in kèm trang phụ lục tóm tắt điểm (tắt mặc định).
33. Là Giám khảo, tôi muốn các ghi chú chấm điểm tôi nhập theo từng tiểu tiêu chí được tự động tổng hợp vào mục `Ý kiến của người đánh giá:` ở cuối phiếu (giữ dòng chấm trống khi không có ghi chú), và tự nối sang trang tiếp theo khi ghi chú quá dài để không mất nội dung.
34. Là Giám khảo, tôi muốn họ tên của tôi tự động hiển thị dưới dòng `(Ký và ghi rõ họ tên)` trên phiếu chấm cá nhân (còn mẫu trắng để trống), đồng thời dòng `..., ngày ... tháng ... năm ...` luôn giữ trống để ghi tay khi ký.
35. Là Giám khảo, tôi muốn phiếu chấm đang ở trạng thái nháp (`IN_PROGRESS`) được đóng nhãn `BẢN NHÁP` rõ ràng ở góc trên trang đầu, để không nhầm với phiếu đã nộp.
36. Là Chủ trì và Quản trị, khi in phiếu lịch sử chấm một phần phạm vi (`isPartialScope`), tôi muốn các tiêu chí ngoài phạm vi giữ nguyên ô trống chứ không bị tích nhầm thành mức 0 điểm.
37. Là Chủ trì và Quản trị, khi mở một phiếu lịch sử cũ có cấu trúc phương án không khớp chắc chắn 100% với bộ mẫu 26 bộ hiện hành, tôi muốn thấy cảnh báo rõ trên màn hình và bản in rơi về chế độ bảng A4 hai cột dự phòng từ dữ liệu lịch sử để không bao giờ tích nhầm phương án.
38. Là Quản trị, khi tôi tạo mới hoặc chỉnh sửa một bộ tiêu chí tùy biến khác với 26 bộ chuẩn trong cơ sở dữ liệu, hệ thống vẫn tự động dựng được bản in bảng A4 hai cột sạch từ dữ liệu hiện tại mà không lỗi trắng trang.
39. Là người in hồ sơ, tôi muốn toàn bộ phiếu tiêu chí 26 bộ cũng dùng trình xem trước và chỉnh bố cục A4 giống Mẫu số 01 (khóa nội dung, chỉ chỉnh bố cục trước khi xuất PDF `210 × 297 mm`), và không cho xuất bản PDF thiếu phông chữ hoặc tràn ô.
40. Là người kiểm tra, tôi muốn có ảnh PNG 200 DPI đặt cạnh trang PDF nguồn cho Mẫu số 02, Mẫu số 03 và các bộ tiêu chí, cùng báo cáo kiểm chứng căn chỉnh và phần chưa kiểm chứng trên máy in giấy thật.

## Implementation Decisions

### 1. Kiến trúc trình chỉnh bố cục A4 dùng chung (tái sử dụng nền tảng Mẫu số 01)

- Tách khung trình xem trước/chỉnh bố cục A4 hiện đang phục vụ Mẫu số 01 thành một tầng dùng chung cho tất cả biểu mẫu in A4 (`pdfme` 6.2.8 + bộ bốn biến thể `Times New Roman` tải từ dịch vụ phông chữ in nội bộ + kiểm soát tính hợp lệ bố cục + kiểm tra vừa ô theo metric phông thực + xuất PDF đúng chuẩn `210 × 297 mm` + vô hiệu hóa khi đổi phiên đăng nhập).
- Mọi biểu mẫu mới (Mẫu số 02, Mẫu số 03, 26 bộ phiếu tiêu chí) đều giữ cơ chế khóa nội dung (`readOnly: true`): người dùng chỉ được điều chỉnh vị trí, kích thước, kiểu/cỡ chữ, giãn dòng, căn chỉnh và chuyển trang trong bản in đang mở; mọi thao tác sửa chữ, xóa khối, nhân đôi khối, đổi màu ẩn hoặc đẩy khối ra ngoài khổ A4 đều bị chặn.
- Mẫu số 01 giữ nguyên toàn bộ hành vi hiện tại (gồm tùy chọn cơ quan tiếp nhận cấp xã/cấp tỉnh ở trang 2, phụ lục ảnh/danh sách tệp và trang mã hồ sơ nội bộ). Mẫu số 02 và Mẫu số 03 không gắn các tùy chọn phụ lục ảnh hay mã hồ sơ nội bộ.

### 2. Chặng 1 — Điều hướng, Mẫu số 02 và Mẫu số 03

- **Điểm vào giao diện và tuyến in**:
  - Trên màn hình chi tiết hồ sơ của Người dùng và của nhân sự Quản trị/Chủ trì, gom nút in hồ sơ thành một menu chọn mẫu gồm `Mẫu số 01 — Phiếu đăng ký`, `Mẫu số 02 — Báo cáo tự đánh giá`, `Mẫu số 03 — Báo cáo đánh giá cấp xã` (và bổ sung mục thứ tư `Phiếu tiêu chí trắng` ở Chặng 2).
  - Tuyến xem trước đăng ký nhận tham số chọn mẫu rõ ràng trên URL (mặc định là Mẫu số 01 để giữ tương thích ngược mọi liên kết cũ); thanh công cụ màn hình xem trước cung cấp bộ chuyển nhanh giữa các mẫu của cùng hồ sơ.
  - Mỗi mẫu xuất ra một tệp PDF A4 riêng với tên tệp phân biệt rõ theo từng mẫu.
- **Quyền truy cập và trạng thái hồ sơ**:
  - Dùng lại nguyên dịch vụ dữ liệu in đăng ký và phân quyền hiện tại (Người dùng sở hữu hồ sơ, Quản trị có `PRODUCT_WRITE_ON_BEHALF`, Chủ trì có `ADMIN_VIEW`).
  - Cho phép in ở mọi trạng thái hồ sơ: bản nháp (`DRAFT`) dùng dữ liệu hiện tại và đóng nhãn `BẢN NHÁP` ở góc phải trên trang 1; hồ sơ đã nộp dùng dữ liệu `registrationSnapshot`. Không thay đổi bảng DB hay thêm trường nhập liệu mới.
- **Ánh xạ dữ liệu và quy tắc trình bày Mẫu số 02 (4 trang)**:
  - Bỏ số trang quyển gốc `4–7`; giữ nguyên bốn phần, khối ô chọn `a–d` trống, bảng 15 dòng hướng dẫn minh chứng 3 cột (`TT` | `Nội dung` | `Yêu cầu`) lặp tiêu đề cột khi sang trang 3, đoạn lưu ý đánh giá lại và khối chữ ký đại diện cơ sở ở trang 4.
  - Tự điền in đậm đúng các trường khớp nghĩa bên cạnh nhãn thường: tên chủ thể, địa chỉ, điện thoại, email, họ tên đại diện pháp luật, tên sản phẩm. Giữ trống toàn bộ các trường chưa thu thập (loại hình tổ chức, giới tính, dân tộc, địa chỉ thường trú, ngày thành lập/số ĐKKD, mọi ô chọn, lịch sử, cơ cấu, ngày ký).
  - Với mục 7 (`Tên sản phẩm/dịch vụ, mô tả về quy cách sản phẩm, tiêu chuẩn`): luôn điền tên sản phẩm; nếu hồ sơ có mô tả sản phẩm và đo bằng metric phông thực thấy vừa trong vùng an toàn trang 1 thì điền ngay tại mục 7; nếu mô tả quá dài làm đẩy vỡ bố cục 4 trang thì chỉ giữ tên sản phẩm kèm ghi chú `(Mô tả chi tiết xem trang tiếp nối)` và nối trang tiếp theo sau trang 4 để in trọn vẹn mô tả, tuyệt đối không cắt chữ âm thầm.
- **Ánh xạ dữ liệu và quy tắc trình bày Mẫu số 03 (1 trang)**:
  - Bỏ số trang quyển gốc `8`; giữ nguyên quốc hiệu, tiêu ngữ, tiêu đề UBND xã/phường, Phần I, Phần II bốn mục đánh giá kèm dòng hướng dẫn nghiêng để trống nhận xét (sửa lỗi thiếu ngoặc mở ở mục II.4), đoạn đề nghị cuối trang và khối chữ ký `T.M ỦY BAN NHÂN DÂN`.
  - Tự điền in đậm tên chủ thể, địa chỉ, họ tên đại diện, tên sản phẩm, địa bàn xã/phường và tỉnh/thành phố khi có dữ liệu; bộ chuẩn hóa tên địa bàn tự động khử lặp tiền tố (`Xã`, `Phường`, `Đặc khu`, `Tỉnh`, `Thành phố`) ở cả tiêu đề cơ quan, đoạn đề nghị và dòng chữ ký; phần nào chưa có dữ liệu giữ dấu chấm mẫu `....`.

### 3. Chặng 2 — Engine duy nhất cho 26 bộ phiếu tiêu chí A4

- **Kiến trúc một engine + 26 cấu hình dữ liệu tĩnh**:
  - Đối chiếu trực quan 129 trang Phụ lục II (PDF trang 19–147) xác nhận tất cả 26 bộ dùng chung một cấu trúc bảng hai cột (`Các tiêu chí` | `Thang điểm`), tổng `100` điểm gồm ba phần `A (40) + B (25) + C (35)`, cùng năm dòng đầu phiếu và khối cuối phiếu.
  - Xây một engine dựng mẫu A4 vector duy nhất nhận đầu vào là một bản mô tả cấu hình bộ tiêu chí (tách biệt khỏi DB/seed chấm điểm để không thay đổi dữ liệu chấm hay công thức tính điểm).
  - Kho cấu hình tĩnh cho đủ 26 bộ lưu: định danh khớp phân loại, số thứ tự, tiêu đề bộ, dòng phân nhóm `(Sản phẩm: ...)`, câu `Hồ sơ bị loại khi:` (hoặc ẩn với Bộ 26), danh sách hàng có phân loại rõ (`table-header`, `section`, `criterion`, `subcriterion`, `note` cho `Yêu cầu:`/`Ghi chú:`, `branch-note` và `branch-heading` cho nhánh chọn 1 trong 2 trường hợp `a./b.` ở mục 8, 9, 15 của Bộ 26, `option`, `total`), cấu hình chân phiếu và mốc kiểm soát ngắt trang.
  - Sửa đúng 3 lỗi đánh máy rõ ràng từ PDF gốc trong bộ cấu hình: Bộ 20 `Dược liệu khác`; Bộ 26 Phần A `(40 Điểm)` và bổ sung đủ dòng chú giải dấu sao cuối bảng.
  - Đối với mọi tiểu tiêu chí chỉ có một lựa chọn điểm (mục `2.4` ở 20 bộ và mục `2.3` ở Bộ 21–22), cấu hình bổ sung một hàng phụ loại `option` có ô vuông chọn để khi Giám khảo chọn sẽ đánh dấu tích nhất quán.
- **Quy chuẩn hình học, căn chỉnh và dấu tích SVG**:
  - Bỏ số trang quyển gốc `2–130`; khổ A4 dọc `210 × 297 mm`; phông `Times New Roman` (`13 pt` cho tiêu đề bộ và phần ký; `11 pt` cho năm dòng đầu phiếu và nội dung bảng; `11.5–12 pt` cho chú giải dấu sao).
  - Bảng hai cột dùng đường kẻ vector đơn `0.12 mm`, không vẽ đôi cạnh chung; căn dọc giữa nhất quán trong mọi ô; cột `Thang điểm`, hàng tiêu đề cột và hàng tiêu đề Phần `A/B/C` căn giữa ngang; nội dung tiêu chí/phương án căn trái có lề trong đều; các ô vuông chọn vector đặt thẳng một trục dọc bên trái hàng `option`, chữ nội dung thụt đều sang phải ô vuông để các dòng quấn xuống không đè dưới ô.
  - Dấu tích chọn phương án sử dụng đối tượng SVG vector đặt đúng tâm ô vuông đã chọn, không phụ thuộc phông ký hiệu Windows.
  - Engine tự động tính chiều cao hàng theo metric phông thực, giãn phần đầu phiếu an toàn khi tên sản phẩm/chủ thể/địa chỉ dài, không ngắt giữa một hàng bảng và tránh bỏ lại tiêu đề tiêu chí mồ côi ở đáy trang; với dữ liệu thông thường khớp đúng 5 trang cho 25 bộ và 4 trang cho Bộ 25 (`Động vật cảnh`).
- **Điền năm dòng đầu phiếu và công thức `Mã số sản phẩm`**:
  - Mẫu trắng độc lập giữ trống dòng chấm ở cả năm dòng.
  - Phiếu gắn hồ sơ (phiếu chấm Giám khảo, phiếu chấm Quản trị/Chủ trì, phiếu tiêu chí trắng mở từ hồ sơ) tự điền in đậm sẵn tất cả thông tin có trong hệ thống: `Tên sản phẩm`, `Mã số sản phẩm`, `Tên chủ thể sản xuất`, `Số điện thoại`, `Địa chỉ`.
  - Công thức tự ghép `Mã số sản phẩm`: `<T>-<X>-<STT>-<Năm>`, trong đó `T` là mã tỉnh 2 chữ số theo Quyết định 19/2025/QĐ-TTg tra từ danh mục địa giới hành chính của hệ thống, `X` là mã xã/phường đã chuẩn hóa bỏ tiền tố nội bộ `XP`, `STT` là **chỉ phần số 6 chữ số** của mã hồ sơ hệ thống (ví dụ `01-00004-000123-2026`), và `Năm` là năm đánh giá; bất kỳ thành phần nào thiếu được giữ bằng `...` tại đúng vị trí. Dòng chú thích nghiêng giải thích `T`, `X`, `STT`, Quyết định 19/2025/QĐ-TTg bên dưới giữ nguyên.
- **Mở rộng hợp đồng dữ liệu và phân quyền ở Chặng 2**:
  - Mở rộng hợp đồng đọc dữ liệu in phiếu chấm (`EvaluationPrintData`) bằng các thuộc tính tùy chọn tương thích ngược lấy từ `registrationSnapshot` hoặc `formData` để cung cấp `phone`, `contactAddress`, `provinceName`, `localityName`, `localityCode`, `assessmentYear` và thông tin định danh phân loại/bộ tiêu chí phục vụ tra cứu 26 bộ.
  - Bổ sung một lối đọc phiếu tiêu chí trắng gắn hồ sơ trong dịch vụ dữ liệu in hợp nhất cho Người dùng sở hữu hồ sơ (và nhân sự có quyền xem hồ sơ): kiểm tra chặt quyền sở hữu/truy cập hồ sơ và chỉ trả về bộ tiêu chí trắng kèm thông tin đầu phiếu của chính hồ sơ đó, tuyệt đối không trả phiếu chấm, điểm số hay thông tin giám khảo.
- **Ánh xạ điểm chấm, phần cuối phiếu, phiếu lịch sử và bộ tiêu chí tùy biến**:
  - Ánh xạ lựa chọn đã chấm từ dữ liệu DB sang cấu hình 26 bộ theo thứ tự `subCriterion.code` → `points` → khớp văn bản chuẩn hóa.
  - Nếu một phiếu lịch sử cũ có cấu trúc phương án không khớp chắc chắn 100% với bộ chuẩn, hiển thị cảnh báo rõ trên màn hình xem trước và tự động chuyển sang chế độ dựng bảng A4 hai cột từ chính dữ liệu của phiếu lịch sử để tránh tích nhầm.
  - Nếu Quản trị tạo mới hoặc chỉnh sửa bộ tiêu chí trong DB khác với 26 bộ chuẩn, engine tự động dựng mẫu bảng A4 hai cột từ dữ liệu tiêu chí DB hiện tại.
  - Giữ nguyên hàng `TỔNG CỘNG | 100`; hiển thị tổng điểm thực đạt trên thanh công cụ màn xem trước kèm tùy chọn (tắt mặc định) in trang phụ lục tóm tắt thông tin phiếu chấm (tổng điểm đạt, phạm vi phân công, mã hồ sơ, thời điểm nộp, đơn vị giám khảo).
  - Tổng hợp mọi ghi chú từng tiểu tiêu chí của Giám khảo (kèm mã tiểu tiêu chí) vào vùng `Ý kiến của người đánh giá:`; không có ghi chú thì giữ nguyên dòng chấm trống (2 dòng cho Bộ 1–25, 3 dòng cho Bộ 26); nếu ghi chú dài vượt trang cuối thì tự động nối trang tiếp theo để in đầy đủ.
  - Điền họ tên Giám khảo dưới `(Ký và ghi rõ họ tên)` trên phiếu chấm cá nhân (mẫu trắng để trống); giữ trống dòng `..., ngày ... tháng ... năm ...`.
  - Đóng nhãn `BẢN NHÁP` cho phiếu chấm nháp; giữ ô `□` trống cho mọi tiêu chí ngoài phạm vi (`!inScope`) trên phiếu lịch sử chấm một phần.

## Testing Decisions

Áp dụng đúng **2 ranh giới kiểm thử hiện có** của dự án, kiểm chứng hành vi đầu ra thay vì chi tiết nội bộ (không đếm component, không dựa vào tên class CSS hay snapshot HTML, không tạo bộ test đơn vị cho từng hàm tọa độ nhỏ lẻ):

1. **Ranh giới chính — Sinh PDF A4 thực tế và tuyến xem trước trình duyệt**:
   - *Tiền lệ*: bộ kiểm thử sinh/xác thực PDF `pdfme` của Mẫu số 01 và kịch bản kiểm tra bố cục in trình duyệt bằng Playwright hiện có trong dự án.
   - *Hành vi cần kiểm chứng*:
     - Chạy từ dữ liệu in qua engine tới tệp PDF A4 thật, đọc lại trực tiếp bằng trình phân tích PDF và công cụ render 200 DPI để xác minh: đúng khổ `210 × 297 mm` (sai số `< 0,02 pt`), đúng số trang (Mẫu 02: 4 trang, Mẫu 03: 1 trang, 25 bộ tiêu chí: 5 trang, Bộ 25: 4 trang), nhúng `Times New Roman`, 0 ảnh raster nền, không còn số trang quyển gốc, không tràn hay chồng hộp chữ.
     - Kiểm tra đầy đủ Mẫu 02 (4 phần, 15 dòng bảng minh chứng, điền đúng trường và giữ trống đúng trường, `product.description` 10.000 ký tự sang trang tiếp nối không mất chữ), Mẫu 03 (khử lặp tiền tố `Xã`/`Phường`/`Đặc khu`/`Tỉnh`/`Thành phố`, lỗi ngoặc II.4 đã sửa, địa bàn trống giữ `....`).
     - Kiểm tra đủ 26 bộ tiêu chí ở cả chế độ mẫu trắng và phiếu đã chấm: tổng điểm 100, ánh xạ 100% tiêu chí/phương án từ bộ dữ liệu hiện tại, 5 dòng đầu phiếu và công thức `01-00004-000123-2026`, ô vuông `□` thẳng cột dọc, dấu tích SVG nằm đúng tâm ô đã chấm, hàng phụ cho mục `2.4`/`2.3`, nhánh `a./b.` Bộ 26, sửa 3 lỗi in gốc ở Bộ 20 & 26, `TỔNG CỘNG | 100`, ghi chú dài tràn sang trang tiếp nối, bản nháp `BẢN NHÁP`, phiếu một phần `!inScope`, fallback cảnh báo khi phiếu lịch sử không khớp, bộ tiêu chí tùy biến.
     - Kiểm tra trực tiếp trên trình duyệt (Playwright và kiểm tra cửa sổ đang chạy): menu chọn mẫu ở trang chi tiết hồ sơ, chuyển nhanh giữa các mẫu, khóa nội dung khi kéo chỉnh bố cục, ẩn công cụ lúc in, và xuất tệp PDF thật; xuất ảnh đối chiếu 200 DPI đặt cạnh trang PDF gốc cho Mẫu 02, Mẫu 03 và các bộ đại diện (tối thiểu Bộ 1, Bộ 15/18/19/20, Bộ 21, Bộ 24, Bộ 25, Bộ 26).
     - Giữ nguyên toàn bộ kiểm tra hiện có của Mẫu số 01, kiểm tra kiểu TypeScript, định dạng, build client/SSR và kiểm tra SSR.

2. **Ranh giới phụ (Chặng 2) — Dịch vụ dữ liệu in và phân quyền backend**:
   - *Tiền lệ*: bộ kiểm thử dữ liệu in và kiểm thử phân quyền API/DB hiện có của backend.
   - *Hành vi cần kiểm chứng*:
     - Mở rộng `EvaluationPrintData` điền chính xác `phone`, `contactAddress`, `provinceName`, `localityName`, `localityCode`, `assessmentYear` từ snapshot hoặc `formData` hiện tại mà không làm hỏng dữ liệu hay hành vi phiếu lịch sử.
     - Lối đọc phiếu tiêu chí trắng gắn hồ sơ cho Người dùng chỉ cho phép đọc hồ sơ của chính mình, từ chối hồ sơ của tài khoản khác và không bao giờ trả về dữ liệu phiếu chấm hay điểm của Giám khảo.

## Out of Scope

- Không xây dựng màn hình nhập liệu, bảng cơ sở dữ liệu, migration hay quy trình phê duyệt cho nội dung Mẫu số 02 và Mẫu số 03.
- Không sửa bộ tiêu chí chấm điểm, mức điểm, quy tắc xếp sao, seed hoặc tính lại điểm của hồ sơ hiện có.
- Không thiết kế lại Bảng tổng hợp kết quả đánh giá hay các báo cáo thống kê quản trị.
- Không bổ sung ký số, đóng dấu điện tử, xuất định dạng Word hay tự điều khiển hộp thoại máy in của hệ điều hành.
- Không tự chỉnh sửa, đóng hoặc ghi đè các ticket đặc tả cũ đang mở; không chạm dữ liệu cloud.

## Further Notes

- **Nguồn PDF chuẩn và tính tái lập**: Tệp PDF nguồn 155 trang có SHA-256 `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3` hiện là tệp cục bộ chưa theo dõi trong Git; trước khi triển khai trên máy khác cần kiểm tra đúng hash nguồn và đủ bốn tệp phông `Times New Roman`.
- **Quan hệ với các đặc tả và ticket trước đó**:
  - Đặc tả này cập nhật định hướng kỹ thuật so với `#112` (đặc tả ngày 04/12 từng đề xuất giữ ảnh scan làm nền cho Mẫu 02, Mẫu 03 và 26 bộ phiếu tiêu chí) sang kiến trúc vector `pdfme` + `Times New Roman` sắc nét thống nhất với hướng Mẫu số 01 đã triển khai và `#126`. Các ticket cũ liên quan gồm `#112`, `#122`, `#123`, `#124`, `#125`, `#126` được giữ nguyên, không tự ý đóng hoặc ghi đè nội dung.
- **Lộ trình thực hiện**: Chặng 1 (Mẫu số 02 và Mẫu số 03) được hoàn thiện và nghiệm thu độc lập trước khi sang Chặng 2 (26 bộ phiếu tiêu chí A4).
- **Giới hạn nghiệm thu in giấy**: Nếu môi trường kiểm thử không có máy in vật lý A4, báo cáo nghiệm thu phải nêu rõ chưa xác minh bản in giấy thực tế ở tỷ lệ 100%, không khẳng định đã kiểm chứng bản cứng chỉ bằng ảnh render màn hình.
