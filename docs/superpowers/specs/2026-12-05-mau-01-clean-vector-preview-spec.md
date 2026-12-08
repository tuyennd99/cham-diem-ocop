# Đặc tả: Dựng lại Mẫu số 01 sắc nét bằng Times New Roman

Ngày: 05/12/2026.

Trạng thái: đã chốt yêu cầu qua hội thoại; tài liệu cho bước thử riêng, chưa dựng bản PDF mới.
Liên quan: [#112](https://github.com/tuyennd99/cham-diem-ocop/issues/112),
[#113](https://github.com/tuyennd99/cham-diem-ocop/issues/113).

## Problem Statement

Người dùng cần bản in Mẫu số 01 rõ chữ, thẳng hàng và giữ đúng nội dung, bố cục
của mẫu trong Quyết định 26/2026/QĐ-TTg. Bản thử pdfme trước lấy trang PDF gốc
làm nền rồi điền chữ lên trên; vì nguồn là ảnh quét, bản xuất vẫn mờ, nghiêng
và có nhiễu giấy. Nhúng Times New Roman cho dữ liệu điền không làm rõ phần
nội dung tĩnh trong ảnh.

Người dùng đã đồng ý dựng lại toàn bộ chữ, đường kẻ, dòng chấm và ô chọn,
giữ số trang in “2”, “3”, tiêu đề, chú thích và vùng ký; loại bỏ nhiễu quét.
Cần xem bản trắng, bản điền dữ liệu kiểm thử và ảnh đối chiếu trước khi quyết
định tích hợp. Luồng in đang dùng chưa được thay đổi.

## Solution

Tạo bản thử Mẫu số 01 độc lập gồm hai trang A4 dọc. Toàn bộ chữ, kể cả phần
cố định, dùng Times New Roman nhúng trong PDF; đường kẻ, dấu chấm dẫn và ô
chọn được dựng mới bằng đối tượng vector. Không dùng ảnh quét làm nền đầu ra.

Giữ nguyên từ ngữ, thứ tự mục, chỗ nhấn đậm/nghiêng, ngắt dòng nội dung cố
định, khoảng trống dành cho người viết, chú thích và vị trí tương đối của mẫu
gốc. Làm thẳng các dòng và đường kẻ, không mang theo độ nghiêng hoặc vết bẩn.

Bàn giao để người dùng mở trực tiếp:

- Một PDF mẫu trắng, đúng hai trang.
- Một PDF điền dữ liệu kiểm thử thường, đúng hai trang.
- Ảnh PNG riêng từng trang của hai bản trên.
- Hai ảnh đối chiếu mẫu trắng với nguồn và hai ảnh đối chiếu bản điền với
  nguồn; cùng tỷ lệ, cùng trang, ghi rõ trái là nguồn và phải là bản dựng.
- Bằng chứng kiểm tra và kết quả thử trường trống, dữ liệu dài; nếu dài vượt
  vùng điền, bản kiểm tra có phụ lục tiếp nối riêng.
- Tài liệu nêu các sai lệch còn lại và việc chưa kiểm chứng in giấy thật.

## User Stories

1. Là Người dùng, tôi muốn đọc rõ toàn bộ chữ trên Mẫu số 01, để bản giấy không còn mờ như ảnh quét.
2. Là Người dùng, tôi muốn mọi dòng chữ và đường kẻ thẳng hàng, để phiếu không còn nghiêng.
3. Là Người dùng, tôi muốn cả chữ cố định và chữ điền dùng Times New Roman, để hình thức nhất quán.
4. Là Người dùng, tôi muốn font được nhúng trong PDF, để máy khác mở vẫn đúng chữ.
5. Là Người dùng, tôi muốn giữ đầy đủ dấu tiếng Việt, để thông tin và cam đoan không sai nghĩa.
6. Là Người dùng, tôi muốn có bản trắng hai trang, để kiểm tra mẫu và điền tay.
7. Là Người dùng, tôi muốn có bản điền dữ liệu giả lập, để đánh giá vị trí và cỡ chữ trước khi dùng hồ sơ thật.
8. Là Người dùng, tôi muốn nhận biết rõ dữ liệu kiểm thử, để không nhầm với hồ sơ thực.
9. Là Người dùng, tôi muốn giữ số trang “2” và “3”, để khớp mẫu nguồn đã chốt.
10. Là Người dùng, tôi muốn giữ tiêu đề Mẫu số 01, để xác định đúng loại phiếu.
11. Là Người dùng, tôi muốn quốc hiệu, tiêu ngữ và tên phiếu đúng nguyên văn, để không thay nội dung mẫu.
12. Là Người dùng, tôi muốn giữ lề, vị trí các khối và khoảng cách gần nguồn, để bản dựng vẫn là cùng bố cục.
13. Là Người dùng, tôi muốn giữ năm mục và thứ tự các dòng, để không phải đối chiếu một thiết kế mới.
14. Là Người dùng, tôi muốn họ tên đại diện và chức vụ có dòng riêng, để điền đúng thông tin.
15. Là Người dùng, tôi muốn điện thoại và email giữ trên cùng dòng, để khớp mẫu nguồn.
16. Là Người dùng, tôi muốn phân loại sản phẩm giữ đủ nội dung và số chú thích, để không thiếu căn cứ danh mục.
17. Là Người dùng, tôi muốn ba ô lần đầu, nâng hạng và đánh giá lại đúng vị trí, để đọc rõ lựa chọn.
18. Là Người dùng, tôi muốn bản trắng không chọn sẵn ô nào, để dùng cho cả ba loại đăng ký.
19. Là Người dùng, tôi muốn bản điền chỉ đánh dấu loại đăng ký trong dữ liệu, để không suy đoán từ trạng thái hồ sơ.
20. Là Người dùng, tôi muốn số lượng sản phẩm mẫu nằm đúng dòng, để không lẫn với tài liệu kèm theo.
21. Là Người dùng, tôi muốn đoạn cam đoan giữ nguyên văn và xuống dòng theo nguồn, để không đổi nội dung ký.
22. Là Người dùng, tôi muốn vùng ngày tháng, ký và đóng dấu còn đủ chỗ, để hoàn thiện bản giấy.
23. Là Người dùng, tôi muốn chú thích cuối trang còn nguyên và đọc rõ, để hiểu ký hiệu trên phiếu.
24. Là Chủ trì, tôi muốn trang dành cho cơ quan quản lý có đủ khối cấp xã và cấp tỉnh, để đúng mẫu tiếp nhận.
25. Là Chủ trì, tôi muốn công thức số phiếu giữ đúng “PĐK”, mã tỉnh, mã xã và năm, để tránh lỗi chép lại.
26. Là Chủ trì, tôi muốn ngày nhận, người tiếp nhận và chữ ký giữ trống khi chưa có dữ liệu, để không tạo xác nhận giả.
27. Là Người dùng, tôi muốn dòng chấm và ô vuông sắc nét, để dễ ghi tay và đánh dấu.
28. Là Người dùng, tôi muốn ô thiếu dữ liệu vẫn trống, để không bị điền thay bằng thông tin tài khoản.
29. Là Người dùng, tôi muốn tên và địa chỉ dài không đè lên nhãn hoặc mất chữ, để bản điền còn sử dụng được.
30. Là Người dùng, tôi muốn dữ liệu dài vượt vùng xuất ở phụ lục có chỉ dẫn, để hai trang chính vẫn giữ bố cục.
31. Là người kiểm tra, tôi muốn xem nguồn và bản dựng cạnh nhau ở cùng tỷ lệ, để phát hiện thiếu chữ hoặc lệch vị trí.
32. Là người kiểm tra, tôi muốn có ảnh riêng từng trang, để phóng to kiểm tra dấu và nét.
33. Là người in hồ sơ, tôi muốn PDF đúng 210 × 297 mm, để in ở kích thước thực.
34. Là người kiểm tra, tôi muốn biết phần nào chưa đạt hoặc chưa được in giấy, để không nhầm bản thử với kết quả nghiệm thu.
35. Là Quản trị, tôi muốn thử nghiệm không thay ứng dụng, dữ liệu hay phân quyền đang dùng, để công việc vận hành không bị ảnh hưởng.

## Implementation Decisions

### 1. Nguồn và phạm vi thay đổi quyết định

- Nguồn duy nhất là PDF người dùng cung cấp, SHA-256
  `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`.
- Chỉ dựng trang vật lý 149–150, tương ứng số trang in “2”, “3”.
- Đây là thay đổi có chủ đích so với phương án giữ nền quét của #112/#113,
  chỉ cho bản thử Mẫu số 01 này. Không áp dụng ngầm cho các mẫu còn lại hoặc
  tự thay tiêu chí nghiệm thu các ticket đang có.
- Không sửa hoặc xoay đè PDF nguồn. Giữ nguồn làm tài liệu đối chiếu độc lập.
- Hai trang nguồn có kích thước khác nhau quanh A4. Quy chiếu chúng về A4
  bằng phép đặt vừa, giữ tỉ lệ, căn giữa để đo và so sánh. Sau đó dựng lại
  các khối thẳng hàng; không tái tạo độ nghiêng cục bộ, nhòe hay nhiễu giấy.

### 2. Công cụ và mô hình bản dựng

- Tiếp tục dùng pdfme 6.2.8 đã được người dùng chọn và cài riêng ở bản thử.
  Tái sử dụng công cụ đo/render PDF đã có; không thêm thư viện hoặc editor.
- Tạo hai trang sạch với lớp chữ và hình vector. Phông thường, đậm, nghiêng
  dùng các biến thể Times New Roman tương ứng; không giả đậm bằng cách vẽ
  chồng chữ và không âm thầm dùng font dự phòng.
- Không nhúng ảnh quét cả trang, ảnh chụp giao diện hoặc ảnh chữ làm nền.
  Ảnh nguồn chỉ xuất hiện trong ảnh đối chiếu, không nằm trong PDF bản dựng.
- Giữ tỷ lệ cỡ chữ, đậm/nghiêng và cỡ chú thích theo nguồn. Xác định cỡ bằng
  đo và xem trực quan; không coi cỡ chữ của bản thử điền trên nền là cỡ gốc.
- Dòng chấm có độ dài phù hợp vùng viết và khoảng cách đều. Không yêu cầu
  chép chính xác số hạt chấm từ scan; không được biến thành đường liền.
- Khối văn bản cố định có ngắt dòng rõ ràng để giữ bố cục. Không căn toàn
  trang theo cơ chế tự chảy làm đổi số trang hoặc dồn vùng ký.
- Các bản trắng và điền dùng cùng một mô tả mẫu; dữ liệu điền chỉ thay vùng
  biến đổi, không tạo hai bộ nội dung cố định dễ lệch nhau.

### 3. Nội dung cố định phải giữ

Trang in số “2”:

- Tiêu đề “Mẫu số 01: Phiếu đăng ký đánh giá, phân hạng sản phẩm OCOP”,
  đường kẻ bên dưới, quốc hiệu và tiêu ngữ.
- Ba dòng tên phiếu: “PHIẾU ĐĂNG KÝ”; “Tham gia đánh giá, phân hạng sản phẩm
  OCOP”; “của tỉnh… năm …”.
- Mục 1 và sáu nhóm trường đơn vị, đại diện pháp lý, chức vụ, địa chỉ,
  điện thoại/email.
- Mục 2 tên sản phẩm; mục 3 phân loại “Ngành, Nhóm, Phân nhóm”, số chú thích
  trên cao sau chữ “nhóm”, dòng tiếp nối; mục 4 ba loại đăng ký; mục 5 tài
  liệu kèm theo và số lượng sản phẩm mẫu.
- Nguyên văn cam đoan: “Cam đoan những thông tin trong Phiếu đăng ký là đúng
  sự thật, chúng tôi xin cam kết tuân thủ các quy định về đánh giá, phân hạng
  sản phẩm OCOP, chịu trách nhiệm trước Hội đồng và pháp luật về Hồ sơ đăng
  ký đánh giá, phân hạng sản phẩm.”
- Địa danh, ngày tháng năm để điền; “ĐẠI DIỆN” và “(Ký, đóng dấu, ghi rõ họ tên)”.
- Chú thích số 1: “Theo Phụ lục I về Danh mục phân loại sản phẩm tham gia
  đánh giá, phân hạng sản phẩm OCOP.”, cùng đường kẻ phía trên.

Trang in số “3”:

- “PHẦN DÀNH CHO CƠ QUAN QUẢN LÝ” và đường kẻ.
- “DÀNH CHO ỦY BAN NHÂN DÂN CẤP XÃ”.
- “DÀNH CHO CƠ QUAN QUẢN LÝ OCOP CẤP TỈNH”.
- Mỗi khối có số phiếu, ngày nhận, người tiếp nhận, chữ ký; giữ cả mã tỉnh
  và mã xã trong công thức của cả hai cấp. Chữ trong công thức là “PĐK”
  có chữ “Đ”, không được chép thành “PDK”.
- Mỗi khối có “Cơ quan tiếp nhận” và “(Ký, đóng dấu và ghi rõ họ tên)”,
  khoảng trống ký theo vị trí nguồn. Khối cấp tỉnh không dồn lên sát khối cấp xã.

Các dòng trên là danh sách đối soát, không thay nguồn chuẩn. Khi dựng phải
xem trực tiếp dấu câu, nhấn chữ và xuống dòng của hai trang nguồn. Không
tự sửa câu chữ pháp lý hoặc chuẩn hóa thuật ngữ khác bản gốc.

### 4. Dữ liệu và biến thể đầu ra

- Không truy cập DB, API hồ sơ thật hoặc tài khoản để tạo bản thử.
- Dùng lại dữ liệu giả lập của bản thử trước, gắn rõ provenance kiểm thử
  trong tên tệp và tài liệu; không thêm watermark vào hai trang mẫu chính.
- Bản trắng giữ trống toàn bộ trường, không đánh dấu loại đăng ký.
- Bản điền thường có tỉnh, năm, thông tin đơn vị/đại diện, địa chỉ, điện
  thoại/email, tên sản phẩm, ba cấp phân loại, loại đăng ký và số lượng mẫu.
- Không lấy dữ liệu tài khoản bù vào trường hồ sơ còn thiếu. Không ghi dấu
  gạch ngang hoặc thông báo kỹ thuật thay ô trống.
- Số phiếu tiếp nhận, người nhận, ngày nhận, chữ ký, dấu và ngày ký vẫn
  trống. Không lấy mã nội bộ hoặc thời điểm kết xuất điền vào.
- Dữ liệu dài được đo bằng font thực. Ngắt trong vùng viết cho phép; vượt
  vùng thì ghi “Xem phụ lục” tại trường và giữ đầy đủ giá trị ở phụ lục.
  Hai trang chính giữ nguyên thứ tự và số trang; phụ lục được đếm riêng.
- Giữ phần còn lại của dòng chấm khi điền; không xóa cả dòng hoặc che nhãn.
- Không thêm ảnh sản phẩm, danh sách tệp, metadata, URL hoặc header/footer
  trình duyệt vào bản chính.

### 5. Tổ chức và ranh giới tích hợp

- Công cụ thử, dữ liệu, mẫu dựng và kết quả ở khu vực riêng, không được
  import vào ứng dụng. Ghi lại cách chạy để tái tạo đầu ra trên cùng môi trường.
- Không đổi tuyến in, nút in, hợp đồng dữ liệu, backend, DB, snapshot,
  package/lockfile gốc hoặc tài nguyên mẫu đang được ứng dụng sử dụng.
- Bàn giao riêng PDF, PNG đối chiếu và báo cáo. Chỉ xem xét tích hợp ở bước
  tiếp theo sau khi người dùng đánh giá bản dựng; nhãn ready-for-agent của
  đặc tả không có nghĩa bản PDF đã được người dùng duyệt hoặc đã tích hợp.

## Testing Decisions

### Một điểm kiểm chứng chính: tệp xuất thực tế

Chạy công cụ thử từ dữ liệu kiểm thử đến PDF, rồi đọc cấu trúc, trích chữ và
render chính tệp PDF đó thành PNG. Đây là điểm kiểm chứng cao nhất của bản
thử độc lập; không cần route giả, API giả hoặc test từng hàm tọa độ.

Người dùng đã chốt bản trắng, bản điền và ảnh đối chiếu là đầu ra cần xem.
Các kiểm tra này cụ thể hóa đúng ranh giới đầu ra đã được chốt, không đổi
luồng kiểm thử của chức năng in hiện tại.

Test tốt phát hiện sai nội dung, thiếu nét, mất dấu, tràn trang và thay đổi
bố cục quan sát được. Không dùng việc đếm component, tên plugin hoặc snapshot
mô tả mẫu làm bằng chứng PDF đúng.

### Nội dung và cấu trúc

1. Bản trắng và bản điền thường đều đúng hai trang A4 dọc 210 × 297 mm
   (sai số đọc kích thước tối đa 0,01 pt); số trang in là “2”, “3”.
2. Trích được toàn bộ nội dung cố định, giữ thứ tự và đủ các khối. So với
   bản chép độc lập từ nguồn sau khi chỉ chuẩn hóa khoảng trắng/dòng chấm.
   Không chuẩn hóa bỏ dấu hoặc đổi chữ để cho qua test.
3. Cả hai PDF dùng font nhúng Times New Roman cho mọi chữ, kể cả nội dung
   tĩnh, in đậm và nghiêng; kiểm tra glyph tiếng Việt và không có font thay thế.
4. PDF không chứa ảnh trang quét hoặc lớp chữ đã raster hóa. Phóng to ảnh
   render và kiểm tra đối tượng PDF để xác nhận chữ/nét được dựng mới.
5. Kiểm tra chữ và nét không vượt trang/vùng được phép, không cắt dấu hoặc
   đè nhãn. Kiểm tra riêng vùng ký và chú thích nhỏ bằng ảnh phóng to.

### Đối chiếu hình học và trực quan

- Render nguồn A4 và kết quả cùng 200 DPI trở lên. Xuất cặp đối chiếu đầy
  đủ hai trang cho bản trắng và bản điền, không chỉ chụp một vùng đẹp.
- Đo các mốc chính: lề khối nội dung, số trang, tiêu đề, quốc hiệu/tiêu ngữ,
  các dòng trường, vùng cam đoan, vùng ký, chú thích và hai khối tiếp nhận.
  Mục tiêu sai lệch vị trí không quá 2 mm sau quy chiếu A4; ghi rõ mốc nào
  vượt và căn chỉnh trước bàn giao. Độ nghiêng scan là khác biệt được loại bỏ.
- Chữ và nét mới nằm ngang; các hàng và ô chọn có căn chỉnh nhất quán,
  không xoay theo nhiễu của nguồn.
- Không dùng tiêu chí “0 pixel khác nền” của thử nghiệm trước: bản dựng
  mới chủ đích khác pixel vì bỏ scan và thay bằng chữ/nét sạch. Không nới
  bộ kiểm tra nền cũ để tuyên bố bản dựng vector đã đạt bộ kiểm tra đó.
- So riêng bản trắng/bản điền để phát hiện thay đổi ngoài vùng dữ liệu.
  Đối chiếu trực quan nguồn là bắt buộc vì trích chữ không chứng minh chữ
  hiển thị đủ và đúng vị trí.
- Có người/agent không dựng mẫu xem cả nguồn và kết quả trước khi kết luận,
  ghi rõ sai lệch còn lại. Kết quả vẫn là bản xem trước để người dùng đánh giá.

### Các ca dữ liệu và tiền lệ

- Trắng; dữ liệu thường có đầy đủ dấu; bỏ trống điện thoại/email/địa chỉ;
  tên và địa chỉ dài; từng loại đăng ký và không có loại đăng ký.
- Trường hợp dài: giữ đủ giá trị ở PDF, không mất chữ và không đổi hai
  trang chính. Nếu dữ liệu vượt khả năng xuất phụ lục của bản thử, báo rõ
  và không tạo PDF cắt nội dung âm thầm.
- Tái sử dụng cách kiểm tra PDF A4, font nhúng, trích chữ, ảnh đối chiếu và
  dữ liệu giả lập từ thử nghiệm pdfme trước; bổ sung kiểm tra chữ tĩnh/vector.
  Không tạo một bộ unit test cho mỗi dòng hoặc mỗi tọa độ.
- Giữ nguyên các test hiện có cho mã hồ sơ, điểm và API in không lộ token.
  Công việc này không đổi hành vi các test đó.
- Ghi lệnh đã chạy, output, phiên bản công cụ, hash nguồn, danh sách đầu ra
  và phần chưa kiểm chứng. Không gọi việc mở ảnh là bằng chứng đã in giấy.
- Khi người dùng in thử, dùng A4/kích thước thực 100%; nếu chưa có máy in,
  báo rõ chưa xác minh chất lượng trên giấy.

## Out of Scope

- Thay luồng in hiện tại hoặc tích hợp vào ứng dụng trong bước thử này.
- Dựng lại các phiếu tiêu chí, Mẫu số 02/03 hoặc mở rộng tất cả mẫu từ kết quả Mẫu 01.
- Sửa tiêu chí, điểm, phân loại, quyền, trạng thái, dữ liệu lịch sử, seed hoặc migration.
- Đọc hồ sơ thật, tạo dữ liệu giả trong DB hoặc thay tài nguyên của ticket #113.
- Xây editor A4, trình thiết kế mẫu tổng quát, dịch vụ PDF mới hoặc xuất Word.
- OCR toàn bộ văn bản pháp luật, sửa câu chữ của mẫu hoặc ký/đóng dấu thay cơ quan.
- Tự commit, push, merge, deploy, đóng #112/#113 hoặc tự thay toàn bộ đặc tả cũ.
- Cam kết khớp nhiễu scan ở cấp pixel hoặc đã đạt trên mọi máy in.

## Further Notes

- Quyết định mới nhất của người dùng: “Dựng lại Mẫu 01 như đề xuất, xuất bản
  trắng, bản điền dữ liệu kiểm thử và ảnh đối chiếu để tôi xem trước. Chưa
  thay luồng in hiện tại”, và yêu cầu viết tài liệu trước bằng to-spec.
- Người dùng đã đồng ý giữ cả số trang, tiêu đề, nội dung, chú thích, dòng
  chấm, ô chọn và vùng ký; chỉ loại bỏ nghiêng, bụi và nhiễu.
- Đã đọc #112, #113 và bình luận mới nhất của #113 (không có bình luận).
  Chưa thấy đặc tả dựng lại Mẫu 01 sắc nét trùng yêu cầu khi tìm issue.
- Đã xem trực tiếp hai trang nguồn và có bản chép độc lập: giữ “PĐK” có Đ,
  số chú thích trên cao, ba đường kẻ ở trang đầu và một đường kẻ ở trang sau.
- Bản thử giữ nền quét trước đó chỉ là tiền lệ kỹ thuật, không phải mẫu
  trắng chuẩn được duyệt cho lần dựng mới.
- PDF nguồn và kết quả thử trước hiện ở máy cục bộ, không bảo đảm đã có trên
  máy agent khác. Người thực hiện phải kiểm tra đúng hash và có tệp nguồn
  trước khi dựng; không dùng bản tải khác làm chuẩn.
- Phiên viết đặc tả đã chạy baseline in: 3 test đạt, 0 thất bại.
  Đây không phải bằng chứng bản dựng mới đã hoạt động.

