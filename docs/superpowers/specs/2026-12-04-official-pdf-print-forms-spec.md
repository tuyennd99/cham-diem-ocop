# Đặc tả: Phiếu in OCOP giống mẫu trong PDF gốc

Ngày: 04/12/2026.

Ticket: [#112](https://github.com/tuyennd99/cham-diem-ocop/issues/112), nhãn `ready-for-agent`.

Trạng thái: Đặc tả theo yêu cầu người dùng; chưa triển khai. Người dùng yêu cầu
viết tài liệu trước và nhấn mạnh bản in phải giống PDF để in thành hồ sơ giấy.

## Problem Statement

Người dùng cần in các phiếu OCOP thành hồ sơ giấy theo đúng mẫu trong PDF gốc
Quyết định 26/2026/QĐ-TTg. Giống nội dung hoặc có đủ trường dữ liệu chưa đáp ứng
yêu cầu: tiêu đề, quốc hiệu, tiêu ngữ, dòng chấm, ô chọn, bảng, chữ ký, lề và
ngắt trang phải theo mẫu, không theo bố cục riêng của phần mềm.

Khảo sát hiện trạng cho thấy:

- Mẫu số 01 bị đổi từ hai trang gốc thành các bảng thông tin, thêm ảnh/danh
  sách tệp và thiếu trang dành cho cơ quan quản lý cấp xã, cấp tỉnh.
- Phiếu tiêu chí gốc có hai cột, còn mẫu trắng và phiếu đã chấm hiện có năm
  cột. Phiếu đã chấm chỉ in lựa chọn đã chọn, không giữ đủ các phương án.
- Phần đầu, ghi chú, ý kiến và chữ ký của phiếu tiêu chí khác mẫu gốc.
- Bộ Rau, củ, quả, hạt tươi gốc dài năm trang. Bản thử hiện tại dài 11 trang
  phiếu trắng và bảy trang phiếu đã chấm; trang đầu chỉ có khối thông tin.
- Mẫu số 02 và 03 chưa có mẫu in riêng. Bảng tổng hợp kết quả hiện có không
  phải hai mẫu báo cáo này.

## Solution

Cung cấp bản in có các trang mẫu cố định theo PDF gốc, dùng được để in giấy
A4 ở tỷ lệ 100%. Dữ liệu hồ sơ và lựa chọn chấm được điền đúng vùng của mẫu;
phần chưa có dữ liệu giữ dòng trống để điền tay. Không tự thêm hoặc đổi cột,
tiêu đề, nội dung cố định, người ký hoặc số trang của bộ mẫu trắng.

Phạm vi bao gồm:

| Nhóm bản in | Nguồn trong PDF, tính từ đầu file | Kết quả cần có |
| --- | --- | --- |
| 26 bộ phiếu tiêu chí trắng | Phụ lục II, trang 19–147; danh mục tại trang 17 | Đủ 26 bộ, đúng trang và cấu trúc từng bộ |
| Phiếu tiêu chí đã chấm | Cùng bộ tương ứng trong Phụ lục II | Giữ nguyên nền mẫu và mọi phương án, đánh dấu lựa chọn đã lưu |
| Mẫu số 01 | Trang 149–150 | Hai trang: đăng ký và phần dành cho cơ quan quản lý |
| Mẫu số 02 | Trang 151–154 | Đủ bốn trang báo cáo tự đánh giá |
| Mẫu số 03 | Trang 155 | Một trang báo cáo đánh giá một số nội dung của hồ sơ |

Mẫu số 02/03 được bổ sung ở mức bản in, dùng lại thông tin hồ sơ sẵn có;
những nội dung chưa được hệ thống thu thập để trống để viết tay. Không mở
rộng thành phân hệ soạn thảo, lưu, phê duyệt hai báo cáo trong đặc tả này.

Định nghĩa “giống y hệt” để nghiệm thu: nội dung cố định và hình thức trang
mẫu được giữ nguyên từ nguồn, không dựng lại một bố cục tương tự. Nội dung
người dùng điền là phần biến đổi cho phép và phải nằm đúng vị trí. Không
khẳng định máy in giấy giữ nguyên kích thước nếu người in bật thu phóng.

## User Stories

1. Là Người dùng, tôi muốn in Mẫu số 01 đúng mẫu gốc, để nộp hồ sơ giấy.
2. Là Người dùng, tôi muốn quốc hiệu, tiêu ngữ và tiêu đề đúng vị trí, để phiếu không mang bố cục riêng của phần mềm.
3. Là Người dùng, tôi muốn tỉnh và năm đánh giá điền đúng dòng trên tiêu đề, để nhận biết đợt đăng ký trên giấy.
4. Là Người dùng, tôi muốn thông tin đơn vị đăng ký lấy từ hồ sơ đã nộp, để bản in khớp hồ sơ lưu trong hệ thống.
5. Là Người dùng, tôi muốn họ tên đại diện và chức vụ nằm trên hai dòng của mẫu, để dễ ký và xác nhận.
6. Là Người dùng, tôi muốn tên sản phẩm và phân loại được điền đúng mục, để tránh nhầm hồ sơ.
7. Là Người dùng, tôi muốn đánh dấu đúng một trong ba loại đăng ký, để thể hiện lần đầu, nâng hạng hoặc đánh giá lại.
8. Là Người dùng, tôi muốn số lượng sản phẩm mẫu nằm đúng mục tài liệu kèm theo, để chuẩn bị hồ sơ giấy.
9. Là Người dùng, tôi muốn có nguyên văn đoạn cam đoan, để ký trên đúng nội dung mẫu.
10. Là Người dùng, tôi muốn giữ đủ chỗ ký, đóng dấu và ghi ngày tháng, để hoàn thiện phiếu sau khi in.
11. Là Chủ trì, tôi muốn trang tiếp nhận của Mẫu số 01 được in đầy đủ, để cơ quan quản lý ghi thông tin tiếp nhận.
12. Là Chủ trì, tôi muốn hai khối cấp xã và cấp tỉnh tách biệt đúng mẫu, để không dùng chung một phần xác nhận.
13. Là Chủ trì, tôi muốn chỗ chưa có số phiếu hoặc ngày tiếp nhận để trống, để cán bộ ghi đúng thông tin thực tế.
14. Là Người dùng, tôi muốn in Mẫu số 02 đủ bốn trang, để điền báo cáo tự đánh giá theo đúng cấu trúc.
15. Là Người dùng, tôi muốn Mẫu số 02 điền lại thông tin hồ sơ đã có, để giảm việc chép tay.
16. Là Người dùng, tôi muốn nội dung kinh doanh và tự đánh giá chưa được lưu vẫn còn vùng trống, để bổ sung bằng tay.
17. Là Người dùng, tôi muốn giữ bảng hướng dẫn minh chứng của Mẫu số 02, để biết cần chuẩn bị tài liệu gì.
18. Là Chủ trì, tôi muốn in Mẫu số 03 đúng mẫu cấp xã, để chuyển cho cơ quan có thẩm quyền hoàn thiện.
19. Là Chủ trì, tôi muốn các nội dung nhận xét của Mẫu số 03 chưa có dữ liệu được để trống, để không tạo nhận xét thay cơ quan quản lý.
20. Là Giám khảo, tôi muốn chọn đúng bộ phiếu trong 26 bộ, để chấm theo phân loại sản phẩm được giao.
21. Là Giám khảo, tôi muốn mẫu trắng có đầy đủ phương án và thang điểm, để sử dụng trực tiếp trên giấy.
22. Là Giám khảo, tôi muốn các phần A/B/C, tiêu chí và tiểu tiêu chí có đúng hàng trong mẫu, để tra cứu không bị nhầm.
23. Là Giám khảo, tôi muốn các ký hiệu sao và ghi chú được giữ nguyên, để đọc đầy đủ hướng dẫn của phiếu.
24. Là Giám khảo, tôi muốn phiếu đã chấm đánh dấu đúng phương án đã lưu, để kiểm tra lại quyết định chấm trên giấy.
25. Là Giám khảo, tôi muốn vẫn thấy các phương án không được chọn, để đọc phiếu theo cùng mẫu gốc.
26. Là Giám khảo, tôi muốn phương án chưa chấm vẫn để trống, để bản in không tự sinh điểm.
27. Là Giám khảo, tôi muốn ý kiến và chữ ký được đặt đúng phần cuối phiếu, để hoàn thiện bản giấy.
28. Là Giám khảo, tôi muốn bản nháp được nhận biết rõ trước khi in, để không nhầm với phiếu đã nộp.
29. Là Chủ trì, tôi muốn phiếu lịch sử dùng đúng dữ liệu đã ghi nhận, để bản in không thay đổi theo việc sửa danh mục hiện tại.
30. Là Người dùng, tôi muốn tên dài và địa chỉ dài không đè lên chữ mẫu, để bản giấy vẫn đọc được.
31. Là người in hồ sơ, tôi muốn khổ A4 và vị trí nội dung ổn định, để bản PDF và giấy có cùng bố cục.
32. Là người in hồ sơ, tôi muốn không xuất hiện thanh điều hướng, URL hoặc thời điểm kết xuất trong mẫu, để giấy giống tài liệu gốc.
33. Là Người dùng, tôi muốn ảnh và danh sách tệp không chen vào các trang chính của Mẫu số 01, để giữ đúng mẫu hai trang.
34. Là Quản trị, tôi muốn người sử dụng vẫn chỉ in được hồ sơ thuộc quyền truy cập, để không lộ dữ liệu riêng tư.
35. Là Chủ trì, tôi muốn bảng tổng hợp kết quả hiện có vẫn được phân biệt với Mẫu số 02/03, để không dùng nhầm văn bản.
36. Là người kiểm tra, tôi muốn xem bản xuất đặt cạnh hoặc chồng lên mẫu gốc, để xác định sai lệch trước khi cho in sử dụng.
37. Là người kiểm tra, tôi muốn cả 26 bộ đều được kiểm tra đủ trang, để không kết luận từ một bộ mẫu duy nhất.
38. Là người in hồ sơ, tôi muốn biết khi trang mẫu hoặc phông điền dữ liệu chưa tải xong, để tránh bản in trắng hoặc mất chữ.

## Implementation Decisions

### 1. Nguồn mẫu và cách tái tạo

- PDF do người dùng cung cấp là nguồn hình thức và nội dung cố định của lần
  triển khai này. Gắn bộ mẫu với dấu kiểm SHA-256 của nguồn và một phiên bản
  tài nguyên rõ ràng; không tải một PDF khác trên Internet rồi coi là cùng bản.
- Ưu tiên giữ nguyên ảnh trang mẫu trích xuất từ PDF scan làm nền cố định,
  đặt lớp dữ liệu và dấu chọn theo tọa độ. Cách này giữ nguyên chữ, đường bảng,
  dòng chấm và ngắt trang; tránh phải nhận dạng rồi gõ lại 26 bộ tiêu chí.
- Chỉ sử dụng những trang biểu mẫu tương ứng, không in toàn bộ quyết định,
  trang danh mục hoặc trang trắng có dấu giữa các phụ lục kèm mỗi hồ sơ.
- Mỗi trang nguồn tương ứng đúng một trang A4. Chuẩn hóa kích thước scan
  về A4 bằng một phép biến đổi được ghi nhận; không cắt mất nội dung và không
  co giãn riêng theo chiều ngang/dọc. Dùng cùng phép biến đổi cho nền và dữ liệu.
- Giữ độ rõ bản scan gốc; không phóng từ thumbnail hoặc tăng nét làm biến
  dạng dấu tiếng Việt. Tận dụng ảnh nhúng độ phân giải gốc khi có thể.
- Chưa chọn thêm thư viện hoặc PDF SDK. Ưu tiên tài nguyên trích xuất một
  lần, trình duyệt và công cụ đã có. Nếu cần phụ thuộc mới phải thực hiện quy
  trình đánh giá và xin chọn thư viện của dự án trước khi cài.
- Không biến bản in thành ảnh chụp màn hình giao diện. Dữ liệu điền cần rõ
  khi in giấy, không bị giảm độ phân giải cùng ảnh xem trước.

### 2. Ánh xạ mẫu và dữ liệu

- Có danh mục cố định cho đủ 26 bộ: thứ tự bộ gốc, phân loại ứng dụng,
  phạm vi trang nguồn, số trang và các vị trí dữ liệu/ô chọn. Kiểm tra ánh xạ
  theo nội dung và mã tiêu chí; không dựa vào thứ tự bản ghi DB hoặc suy từ ID.
- Không đồng nhất ba mẫu Phụ lục III với các bản tổng hợp hiện có.
- Tiếp tục dùng ranh giới dịch vụ dữ liệu in đang có, kiểm tra quyền hiện có,
  hàm gọi API nghiệp vụ và các tuyến xem trước. Không tạo dịch vụ in song song
  để bỏ qua kiểm tra quyền hoặc lặp truy vấn.
- Bổ sung lựa chọn in Mẫu số 02 và 03 tại nơi in hồ sơ đã có quyền truy cập;
  dữ liệu dùng lại hợp đồng đăng ký. Việc xem hoặc in bản trống không có nghĩa
  là được xác nhận hoặc ký thay cơ quan quản lý.
- Ưu tiên dữ liệu đăng ký và phiếu chấm đã lưu tại thời điểm nộp đối với
  bản đã nộp; bản nháp dùng dữ liệu hiện tại như quy ước đang triển khai.
- Không thêm bảng DB, migration, trường nhập báo cáo hoặc API ghi dữ liệu
  mới chỉ để tạo các dòng trống của Mẫu số 02/03.
- Nếu cần thêm thuộc tính đọc cho dữ liệu có sẵn, chỉ mở rộng hợp đồng in
  tương ứng; giữ sự phân tách dữ liệu công khai và dữ liệu có kiểm tra quyền.
- Các giá trị chưa được thu thập để trống, giữ dòng chấm; không thay bằng
  dấu gạch ngang, thông báo kỹ thuật, dữ liệu phỏng đoán hoặc thông tin tài khoản
  khác với thông tin đơn vị đã khai.

### 3. Mẫu số 01

- Giữ hai trang đúng thứ tự. Trang đầu có tiêu đề mẫu, quốc hiệu/tiêu ngữ,
  tiêu đề đăng ký, tỉnh/năm, năm mục đánh số, cam đoan, ngày tháng và chữ ký
  đại diện. Trang thứ hai có hai khối tiếp nhận cấp xã và cấp tỉnh.
- Điền riêng họ tên đại diện và chức vụ; ghép thông tin phân loại từ danh
  mục chính thức đang có khi đủ dữ liệu, không tự tạo cấp phân loại còn thiếu.
- Đánh dấu đúng loại đăng ký. Mẫu trắng không chọn sẵn; hồ sơ có dữ liệu
  chỉ chọn loại đã lưu, không suy từ trạng thái xử lý.
- Phần tiếp nhận không tự lấy ngày nộp trực tuyến thành ngày nhận của cả
  hai cơ quan, không tự lấy người duyệt làm người tiếp nhận, không in chữ ký
  hoặc dấu xác nhận chưa được cung cấp.
- Không thay mã hồ sơ nội bộ bằng mã hành chính. Các dòng mã/phiếu số trong
  mẫu để trống nếu chưa có dữ liệu chuyên biệt đúng ý nghĩa. Hướng dẫn định
  dạng mã trong nền mẫu vẫn giữ nguyên; không sửa mã đã lưu hoặc sinh mã mới.
- Bỏ ảnh và bảng liệt kê tên tệp/thời điểm tải lên khỏi hai trang chính.
  Chức năng chọn ảnh đã có vẫn được giữ nhưng xuất ở phụ lục riêng, tắt
  mặc định; khi không chọn phụ lục, Mẫu số 01 luôn có hai trang.

### 4. Phiếu tiêu chí trắng và phiếu đã chấm

- Giữ đầy đủ nội dung hai cột “Các tiêu chí” và “Thang điểm”, tất cả phương
  án, ghi chú và ký hiệu sao. Không thêm cột điểm đạt hoặc nhận xét vào bảng gốc.
- Nền của mỗi bộ chứa đúng các trang của bộ đó, kể cả trang cuối có ít
  nội dung theo nguồn; không áp đặt quy tắc mọi bộ đều phải có năm trang.
- Mẫu trắng để nguyên ô chọn; phiếu đã chấm chỉ đánh dấu tại phương án
  thực sự đã chọn. Không đánh dấu lựa chọn khác chỉ vì có cùng số điểm.
- Không ghi đè con số tổng thang điểm 100 thành tổng điểm đạt. Thông tin
  tổng điểm thực chấm tiếp tục có trong dữ liệu và các bản tổng hợp đang có.
  Nếu cần in thêm trên phiếu thì chỉ ở trang phụ lục thông tin riêng, không
  thay đổi nền mẫu chính.
- Ý kiến/ghi chú đã lưu được đặt trong vùng ý kiến phù hợp. Nếu vượt vùng
  cho phép, dùng trang tiếp theo riêng cho nội dung bổ sung, kèm mã hồ sơ và
  mã phiếu; không bỏ nhận xét, rút gọn ý hoặc thu nhỏ chữ vô hạn.
- Phiếu chấm một phần lịch sử không được biến tiêu chí ngoài phạm vi thành
  điểm 0 hoặc phương án được chọn. Phần giải thích phạm vi nằm trong thông
  tin xem trước/phụ lục riêng; không suy ra sao từ tổng điểm một phần.
- Nếu phiếu lịch sử không đủ phương án hoặc không thể ánh xạ chắc chắn
  với mẫu gốc, báo rõ trước khi in và giữ lối in dữ liệu lịch sử đang có.
  Không lấy phương án hiện tại để tự sửa phiếu cũ, không tuyên bố bản đó đã
  khớp mẫu. Ca không tương thích phải được ghi nhận riêng khi nghiệm thu.
- Nếu phát hiện seed hoặc dữ liệu đang dùng sai nội dung/điểm so với PDF,
  lập ghi nhận sai lệch riêng; không sửa dữ liệu hoặc tính lại điểm trong
  công việc chỉnh mẫu in. Chỉ cho đánh dấu ô khi ánh xạ đã được xác minh.

### 5. Mẫu số 02 và 03

- Mẫu số 02 giữ đúng bốn phần, các ô chọn, bảng hướng dẫn minh chứng,
  ghi chú về đánh giá lại, kế hoạch và vùng ký. Chỉ tự điền tên chủ thể,
  đại diện, địa chỉ, điện thoại/email, sản phẩm khi có dữ liệu đúng nghĩa.
- Không dùng điểm của Giám khảo làm điểm tự đánh giá của Người dùng.
  Không tự tích các ô giấy phép, chứng nhận hoặc sở hữu trí tuệ dựa vào
  tên tệp đã tải lên. Những phần chưa có dữ liệu giữ trống để điền tay.
- Mẫu số 03 giữ phần UBND xã/phường, quốc hiệu/tiêu ngữ, thông tin chủ thể,
  bốn nội dung đánh giá, phần đề nghị và chữ ký. Chỉ tự điền tên địa bàn
  khi đã xác định được địa bàn của hồ sơ; không tạo nội dung nhận xét thay xã.
- Không suy giới tính, dân tộc, loại hình tổ chức, địa chỉ thường trú,
  giấy phép hoặc lịch sử sản xuất từ tên người, email, địa chỉ liên hệ.

### 6. Kích thước in, dữ liệu dài và thông tin vận hành

- Mặc định A4 dọc, tỷ lệ 100%, không thêm lề trình duyệt ngoài lề đã có
  trong trang mẫu; không bật đầu/chân trang trình duyệt. Hướng dẫn ngắn trên
  màn hình xem trước phải nói rõ các lựa chọn này và không xuất hiện trên giấy.
- Mỗi trang là một trang in riêng; chiều cao/vùng chứa không làm xuất hiện
  thêm trang trắng, mất trang hoặc dồn toàn bộ bảng sang trang tiếp theo.
- Kiểm tra đã tải đủ nền mẫu và phông điền dữ liệu trước khi cho thao tác
  in sẵn sàng. Khi tải lỗi, báo lỗi và có thể thử lại; không in bản thiếu trang.
- Nội dung điền dùng phông có chân hỗ trợ đầy đủ tiếng Việt, cỡ phù hợp
  mẫu. Đo vùng điền, ngắt dòng trong vùng được phép; không đè tiêu đề, thang
  điểm, bảng, hướng dẫn hoặc vùng chữ ký.
- Chuỗi quá dài không được cắt âm thầm. Hiển thị cảnh báo và đưa phần đầy
  đủ sang phụ lục tiếp nối có chỉ dẫn ở vùng dữ liệu, không làm thay đổi nội
  dung cố định. Bộ mẫu chính vẫn giữ số trang; phụ lục được đếm riêng.
- Mã bộ nội bộ, phiên bản kỹ thuật, thời điểm kết xuất, mô tả snapshot và
  bảng thống kê không chen vào nền mẫu chính. Thông tin cần thiết cho vận
  hành nằm trên màn hình hoặc phụ lục thông tin tách biệt.
- Mã hồ sơ ổn định đã có vẫn hiển thị thống nhất trên màn hình và bản in
  thông tin hệ thống riêng khi được chọn; không tự ghép vào bộ mẫu chính.
  Bản thông tin dùng cùng mã cho đăng ký và phiếu chấm. Với snapshot cũ,
  ghi rõ mã hiện tại như quy ước đã có; không sửa snapshot. Mẫu trắng
  không có hồ sơ cụ thể không cần bản thông tin này.
- Giữ khả năng nhận biết bản nháp: thông báo rõ trên màn hình và đánh dấu
  nháp trên bản giấy nháp ở vùng không che nội dung. Dấu này là khác biệt có
  chủ đích; bản đã nộp hợp lệ dùng để nộp hồ sơ không có dấu nháp.
- Giữ kiểm tra quyền, bản ghi lịch sử, tài nguyên riêng tư và cache theo
  phiên. Bộ nền mẫu không chứa thông tin cá nhân; dữ liệu điền không được
  ghi vào URL, tài nguyên công khai hoặc log.

### 7. Cách tổ chức triển khai

- Làm từng phần: đóng gói/kiểm chứng nguồn mẫu; Mẫu số 01; đủ 26 bộ phiếu
  trắng; lớp dữ liệu phiếu đã chấm; Mẫu số 02/03; kiểm chứng chung. Mỗi phần
  có bản PDF đối chiếu được trước khi chuyển phần kế tiếp.
- Dùng chung quy ước trang mẫu và tọa độ ở mức tối thiểu cần cho các mẫu;
  không xây trình thiết kế biểu mẫu, hệ thống quản lý template tổng quát
  hoặc dịch vụ xuất tài liệu mới.
- Thay đổi kỳ vọng test chỉ giới hạn hành vi được yêu cầu: ví dụ Mẫu số 01
  từ một trang thử thành hai trang mẫu; ảnh thành phụ lục chọn thêm. Không
  xóa/nới test bảo mật, dữ liệu lịch sử, điểm, phân quyền hoặc trạng thái.
- Tôn trọng quyết định kiến trúc hiện hành: dịch vụ dữ liệu in hợp nhất
  cho các luồng đã có và ranh giới riêng cho Giám khảo theo hồ sơ được phân công.

## Testing Decisions

### Điểm kiểm chứng chính

Kiểm tra từ tuyến xem trước bản in qua trình duyệt đến file PDF thực tế.
Đây là ranh giới cao nhất đã có trong dự án, sát hành vi người dùng cần;
không dùng việc đếm component, tìm tên class CSS hoặc snapshot HTML để
chứng minh bản in giống mẫu.

Kiểm tra ba lớp tại cùng đầu ra: nội dung dữ liệu đã điền, cấu trúc/số trang,
và hình ảnh từng trang PDF. API/DB chỉ cần mở rộng kiểm tra khi có thay đổi
hợp đồng đọc hoặc phân quyền, không tạo bộ test từng hàm tọa độ riêng.

### Nguồn chuẩn và đối chiếu trực quan

- Ghim PDF nguồn bằng SHA-256. Các trang tham chiếu và tọa độ phải có nguồn
  gốc truy ngược được về trang trong PDF; không tạo ảnh chuẩn từ bản đang sửa.
- Với mẫu trắng, so sánh ảnh nền với trang nguồn sau cùng một phép chuẩn hóa
  A4. So sánh raster cùng độ phân giải, cùng trình duyệt và cài đặt in; phần
  nội dung nền phải trùng, chỉ cho phép sai số do lấy mẫu ảnh đã được ghi nhận.
- Với mẫu đã điền, che đúng vùng dữ liệu biến đổi khi so sánh nền, đồng thời
  kiểm tra riêng nội dung và giới hạn hình học của từng vùng. Không che toàn
  bộ bảng/đầu trang để làm test qua, không tăng ngưỡng sai khác để chấp nhận
  chữ sai, đường bảng lệch, thiếu hàng hoặc ngắt trang khác.
- Xuất bằng chứng đặt cạnh/chồng trang gốc và trang kết quả cho từng bộ.
  Kiểm tra độc lập phải xem ảnh/PDF, không chỉ đọc thông báo test xanh.
- Bộ dữ liệu ngắn, trường trống: Mẫu số 01 đúng hai trang; Mẫu số 02 đúng
  bốn trang; Mẫu số 03 đúng một trang. Cả 26 bộ trắng đúng số trang tương ứng
  nguồn. Bộ Rau, củ, quả, hạt tươi phải trở về năm trang, không còn 11 trang.
- Không coi trang chữ ký ít nội dung vốn có trong nguồn là lỗi; chỉ cấm
  trang trắng/thừa do cách dựng bản in.

### Các hành vi cần kiểm tra

1. Mẫu 01 đủ nội dung, thứ tự trang, hai cấp tiếp nhận, cam đoan, ô chọn,
   chú thích và chữ ký; không nhầm ngày nộp với ngày nhận của cơ quan.
2. Đủ 26 ánh xạ bộ tiêu chí; dấu chọn đúng ID/nội dung phương án đã lưu,
   kể cả phương án khác nhau có cùng điểm; phương án chưa chọn vẫn còn.
3. Không đổi thang điểm, tổng 100 hoặc ký hiệu sao; không tự chọn ô trống,
   không biến ngoài phạm vi thành 0 điểm, không lấy danh mục mới ghi đè lịch sử.
4. Mẫu 02/03 tự điền đúng dữ liệu sẵn có, để trống phần chưa được thu thập;
   không tự sinh nhận xét, chứng nhận, điểm tự đánh giá hoặc dấu/chữ ký.
5. Ảnh/tệp không chen trang chính; phụ lục chỉ xuất khi được chọn, không
   lộ tên tệp ảnh riêng tư hoặc lấy tệp của phiên/hồ sơ khác.
6. Tên/địa chỉ dài, dấu tiếng Việt, trường thiếu, ghi chú dài, dữ liệu cũ
   thiếu snapshot: không đè chữ, mất nội dung hoặc in sai mẫu mà không báo.
7. Bản nháp, đã nộp, phiếu một phần và phiếu lịch sử: nhãn đúng, dữ liệu
   đúng thời điểm; nguồn không tương thích được phát hiện và thông báo rõ.
8. Ẩn công cụ, URL và đầu/chân trang trình duyệt; kiểm tra A4 đúng kích thước,
   không bị lề CSS toàn cục cộng thêm, không tràn giấy hoặc thêm trang trắng.
9. Mạng chậm/lỗi nền mẫu/phông: không cho in thiếu trang; thử lại thành công.
10. Người dùng/Giám khảo/Chủ trì/Quản trị tiếp tục có quyền in như hiện tại;
    không lộ phiếu chấm/điểm chưa công bố qua lựa chọn in mới.

### Tiền lệ kiểm thử và lệnh nghiệm thu

- Tái sử dụng kiểm tra bố cục in bằng Playwright với API dữ liệu thử, đã
  bao phủ xem trước, chọn ảnh, kích thước màn hình và xuất PDF trình duyệt.
  Mở rộng cùng ranh giới cho 26 bộ và Mẫu số 02/03.
- Giữ test định dạng mã, điểm chính xác và đường gọi API in không đưa token
  lên URL; giữ kiểm tra dịch vụ dữ liệu in, snapshot và quyền truy cập hiện có.
- Chạy kiểm tra kiểu, định dạng, build client/SSR và kiểm tra SSR liên quan
  của dự án. Chạy kiểm thử backend/API với DB nếu hợp đồng đọc hoặc quyền
  thay đổi; xác định DB cục bộ an toàn trước khi chạy, không dùng tunnel cloud.
- Trước khi bàn giao có bản PDF của mọi biến thể, tổng kết test đã chạy,
  số trang từng bộ, phần chưa kiểm chứng và review độc lập nếu thay đổi nhiều
  module hoặc chạm dữ liệu/phân quyền.
- Kiểm tra cuối trên giấy A4 ở tỷ lệ 100%: tối thiểu Mẫu số 01, một bộ phiếu
  nhiều trang, Mẫu số 02/03. Nếu chưa có máy in, phải ghi rõ chưa xác minh
  bản giấy; không báo hoàn tất yêu cầu in cứng chỉ bằng kiểm tra màn hình.

### Bằng chứng khảo sát sẵn có, không phải nghiệm thu triển khai

- Ba test định dạng mã/điểm và API dữ liệu in đã đạt; kiểm tra bố cục in hiện
  tại đã đạt trên dữ liệu thử. Các test này chưa kiểm tra hình thức mẫu gốc.
- Đã xem PDF thực tế của bốn nhóm bản in hiện có, xác định sai lệch 11/7
  trang của bộ rau và thiếu trang tiếp nhận. Chưa đối soát từng dòng/điểm
  đầy đủ 26 bộ; bước lập ánh xạ phải thực hiện và ghi nhận phần này.

## Out of Scope

- Thay đổi bộ tiêu chí, mức điểm, quy tắc sao, seed, mã hồ sơ đã lưu hoặc
  tính lại kết quả. Sai lệch dữ liệu nếu phát hiện phải ghi nhận riêng.
- Phân hệ nhập/lưu/duyệt Mẫu số 02/03, ký số, đóng dấu điện tử, OCR minh
  chứng, trích dữ liệu tự động hoặc phát hành quyết định công nhận OCOP.
- Tự điền thông tin chưa được khai báo hoặc khẳng định cơ quan đã ký,
  tiếp nhận, đánh giá hay công nhận khi chưa có dữ liệu xác thực.
- Thiết kế lại bảng tổng hợp điểm và báo cáo thống kê không có mẫu tương
  ứng trong PDF; sửa lỗi khổ ngang của báo cáo thống kê là việc riêng.
- Thêm công cụ thiết kế biểu mẫu tùy biến, xuất Word, dịch vụ PDF độc lập,
  hoặc hỗ trợ mọi loại máy in và tự điều khiển hộp thoại in của hệ điều hành.
- Thay đổi luồng đăng ký, phân công, chấm điểm, công bố, quyền tài khoản,
  migration hoặc triển khai môi trường thật.
- Tự động commit, merge hoặc sửa ứng dụng trong phiên viết đặc tả này.

## Further Notes

### Nguồn và khả năng tái lập

- PDF gốc: `26_2026_QD_TTg_Ban_hành_Bộ_tiêu_chí_và_quy_trình_đánh_giá_OCOP.pdf`
  ở thư mục gốc dự án, 155 trang, 76.873.946 byte.
- SHA-256: `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`.
- PDF là bản scan, gần như không có lớp chữ; không thể xác định tên/cỡ
  phông gốc bằng trích xuất văn bản. Đây là lý do ưu tiên giữ trang nguồn.
- Kích thước trang scan có sai lệch nhỏ quanh A4; cần phép chuẩn hóa thống
  nhất trước khi so sánh, thay vì mặc định các trang scan đã bằng nhau.
- PDF gốc hiện là tệp cục bộ chưa được theo dõi trong Git. Trước khi giao
  cho agent/máy khác triển khai, phải cung cấp đúng tệp cùng hash hoặc bộ
  tài nguyên đã trích xuất có truy vết. Không đánh dấu có thể tái lập chỉ
  vì tài liệu có tên tệp; không đưa bản PDF 76 MB vào Git một cách mặc định.
- Báo cáo khảo sát cục bộ: `docs/verification/2026-12-04-print-forms-pdf-audit.md`
  (chưa commit trong phiên viết đặc tả).
- Nhật ký và ảnh/PDF khảo sát cục bộ được ghi trong `PROGRESS.md`; đây là
  bằng chứng hiện trạng, không phải bộ chuẩn được duyệt thay cho PDF gốc.

### Phạm vi được tổng hợp từ hội thoại

- Ticket liên quan đã đọc: [#23](https://github.com/tuyennd99/cham-diem-ocop/issues/23)
  yêu cầu mã hồ sơ thống nhất và giữ snapshot cũ (đang mở, không có bình luận);
  [#90](https://github.com/tuyennd99/cham-diem-ocop/issues/90) cùng bình luận
  hoàn tất xác nhận dịch vụ dữ liệu in đã hợp nhất (đã đóng). Chỉnh mẫu không
  mở lại thiết kế dịch vụ của #90. Với #23, nền chính theo mẫu PDF còn mã
  nội bộ nằm trên bản thông tin hệ thống tách riêng khi được chọn; cần
  giữ cùng mã ở mọi nơi có hiển thị mã, không đổi dữ liệu hoặc snapshot.

Người dùng yêu cầu “giống y hệt file PDF để còn in ra thành file cứng” và
“viết tài liệu trước”. Do đó đặc tả bao gồm đầy đủ các mẫu trong PDF;
Mẫu số 02/03 dừng ở bản in có vùng điền tay khi chưa có dữ liệu. Các quyết
định nền trang cố định, kiểm tra bằng PDF xuất và cách xử lý dữ liệu chưa
có là phương án đề xuất trong tài liệu để người dùng duyệt trước triển khai.

Nhãn ticket `ready-for-agent` phản ánh đặc tả đã được viết đủ để nhận việc;
không thay thế yêu cầu người dùng duyệt tài liệu và không tự khởi chạy
triển khai. Chưa thể nghiệm thu giống mẫu khi chưa có đầu ra và bằng chứng.
