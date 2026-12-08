# Đặc tả: Hoàn thiện Người dùng, Vai trò và Đơn vị

Ngày: 06/12/2026.

Trạng thái: **đã được người dùng duyệt và đăng ngày 06/12/2026** tại [#131](https://github.com/tuyennd99/cham-diem-ocop/issues/131), gồm lớp kiểm thử trình duyệt với API fixture, bốn ticket độc lập [#132](https://github.com/tuyennd99/cham-diem-ocop/issues/132), [#133](https://github.com/tuyennd99/cham-diem-ocop/issues/133), [#134](https://github.com/tuyennd99/cham-diem-ocop/issues/134), [#135](https://github.com/tuyennd99/cham-diem-ocop/issues/135) và không có phụ thuộc giữa chúng. Chưa triển khai giao diện.

## Problem Statement

Quản trị cần tìm đúng tài khoản, nhận biết vai trò, đơn vị và trạng thái, rồi mở đúng thao tác. Ba tab quản lý hiện dùng cùng nhận diện OCOP nhưng còn các trở ngại đã được đo trong audit ngày 06/12/2026:

- Mobile có khoảng trắng lớn trước thao tác và bộ lọc; hai tab Vai trò/Đơn vị lặp lỗi ở cả tiêu đề trang và tiêu đề tab.
- Người dùng bàn phím focus được vùng bảng nhưng không điều khiển được lớp cuộn ngang thật; chiều sắp xếp chỉ thể hiện bằng icon.
- Tài khoản nhiều vai trò/quyền tạo quá nhiều badge, lấn át thông tin định danh. Trạng thái bình thường quá nổi, nhãn bị xuống dòng.
- Hai mục điều hướng bị cắt mất phần giúp phân biệt; vị trí nút tạo và tải lại thay đổi theo tab.
- Một số giá trị màu của khung và tab chưa qua token. Vùng chạm mobile liên quan công việc density đang làm, chưa có kết luận nghiệm thu mới.

Audit ghi nhận 9 vấn đề, gồm 3 P1, 5 P2, 1 P3; không có P0 trong phạm vi đã khảo sát. Điểm 12/20 là đánh giá tạm thời, không phải chứng nhận khả năng tiếp cận hoặc hiệu năng.

## Solution

Hoàn thiện tại chỗ, giữ bảng, tab, palette xanh OCOP, font và cấu trúc nghiệp vụ hiện có. Đưa thao tác và dữ liệu gần phần người dùng đang đọc; sửa hành vi bàn phím ở thành phần dùng chung; thu gọn quyền mặc định nhưng luôn cho xem đủ; giữ trạng thái dễ đọc và điều hướng có nhãn phân biệt được.

Không thay đổi hợp đồng API, dữ liệu, quyền, cách quản lý tài khoản hay nghiệp vụ OCOP. Không thêm thư viện hoặc dựng lại giao diện.

## User Stories

1. Là Quản trị dùng điện thoại, tôi muốn tiêu đề chỉ chiếm chiều cao theo nội dung, để đến thao tác và bảng nhanh hơn.
2. Là Quản trị, tôi muốn cả ba tab đều hết khoảng trống vô ích, để đổi tab không gây bất ngờ về bố cục.
3. Là Quản trị, tôi muốn nút tạo luôn ở cùng vị trí tương đối, để không phải tìm lại sau mỗi lần đổi tab.
4. Là Quản trị, tôi muốn nút tải lại nằm cùng vùng thao tác của tab, để biết nó cập nhật danh sách nào.
5. Là Quản trị, tôi muốn bộ lọc xuống dòng tự nhiên khi thiếu chỗ, để vẫn đọc được nhãn và sử dụng mọi control.
6. Là Quản trị dùng bàn phím, tôi muốn focus vào chính vùng bảng cuộn ngang, để dùng phím mũi tên xem các cột ngoài màn hình.
7. Là Quản trị dùng bàn phím, tôi muốn vùng cuộn có tên và focus rõ, để biết mình đang thao tác trên bảng nào.
8. Là Quản trị dùng màn hình hẹp, tôi muốn thấy gợi ý khi bảng có thể cuộn ngang, để không tưởng các cột bị mất.
9. Là Quản trị dùng bàn phím, tôi muốn đến và kích hoạt nút Sửa sau khi cuộn, để hoàn tất công việc không cần chuột.
10. Là Quản trị dùng công cụ hỗ trợ, tôi muốn biết cột nào đang sắp xếp và chiều sắp xếp, để hiểu thứ tự bản ghi.
11. Là Quản trị, tôi muốn icon và thông tin hỗ trợ về sắp xếp luôn nhất quán, để không đọc hai trạng thái khác nhau.
12. Là Quản trị, tôi muốn tên và thông tin liên hệ nổi bật hơn danh sách quyền, để nhận diện tài khoản nhanh.
13. Là Quản trị, tôi muốn nhìn thấy các vai trò của nhân sự ngay trong hàng, để hiểu trách nhiệm của tài khoản.
14. Là Quản trị, tôi muốn thấy tổng số quyền hiệu lực, để biết mức truy cập mà không phải đọc hàng loạt badge.
15. Là Quản trị, tôi muốn mở đủ quyền bằng bàn phím hoặc chuột, để kiểm tra chi tiết khi cần.
16. Là Quản trị, tôi muốn xem quyền mà không bị đưa vào thao tác sửa hoặc tự lưu dữ liệu, để kiểm tra an toàn.
17. Là Quản trị, tôi muốn vai trò tạm khóa vẫn được nhận diện đúng, để không nhầm quyền cấu hình với quyền đang có hiệu lực.
18. Là Quản trị, tôi muốn tài khoản Người dùng tiếp tục tách biệt với nhân sự nội bộ, để không hiểu nhầm quyền của người đăng ký hồ sơ.
19. Là Quản trị, tôi muốn tên đơn vị và cơ quan dài vẫn đọc được, để xác định đúng nơi công tác.
20. Là Quản trị, tôi muốn trạng thái ngắn hiển thị gọn một dòng, để so sánh các hàng nhanh hơn.
21. Là Quản trị, tôi muốn trạng thái bình thường không cạnh tranh thị giác với thao tác chính, để biết nên làm gì tiếp.
22. Là Quản trị, tôi muốn phân biệt tài khoản bị khóa, vai trò tạm khóa và đơn vị ngừng nhận tài khoản mới, để không suy diễn sai tác động.
23. Là nhân sự có quyền sử dụng, tôi muốn phân biệt ngay Phiếu chờ đánh giá và Phiếu đã đánh giá trong menu, để đến đúng danh sách.
24. Là nhân sự dùng menu thu gọn hoặc menu mobile, tôi muốn nhận được cùng tên và đích đến, để chuyển thiết bị không phải học lại điều hướng.
25. Là Quản trị, tôi muốn tìm kiếm, lọc, phân trang và sắp xếp giữ hành vi URL hiện có, để quay lại đúng ngữ cảnh làm việc.
26. Là Quản trị, tôi muốn trạng thái tải, lỗi và không có dữ liệu tiếp tục rõ ràng, để không nhầm lỗi thành danh sách rỗng.
27. Là Quản trị dùng màn hình cảm ứng, tôi muốn vùng tương tác đáp ứng quyết định density đã chốt, để thao tác chính xác.
28. Là người dùng khu vực khác cùng dùng bảng hoặc khung, tôi muốn các sửa đổi dùng chung không làm hỏng luồng hiện có, để tiếp tục công việc bình thường.

## Implementation Decisions

1. **Giới hạn thay đổi:** trang quản lý Người dùng, hai panel Vai trò/Đơn vị, thành phần bảng, điều hướng workspace và các quy tắc CSS/token liên quan. Chỉ sửa phần cần thiết; không có bước refactor mở đường riêng.
2. **Heading mobile:** bỏ cơ sở kích thước desktop theo trục ngang khi layout chuyển sang cột. Chiều cao do nội dung quyết định; không áp chiều cao cố định mới để che lỗi.
3. **Toolbar:** heading trang giữ tiêu đề và mô tả. Mỗi tab có cùng trật tự: toolbar với tên danh sách, nút Tải lại và nút Tạo tương ứng; bộ lọc; phản hồi tải/lỗi; bảng và phân trang. Các nút chỉ tác động đúng tab đang chọn, giữ logic disabled/loading. Mobile cho phép toolbar xuống hàng, không kéo cao khối chữ.
4. **Cuộn bảng:** mỗi bảng có đúng một vùng cuộn ngang được gắn tên và có thể focus. Dùng hành vi cuộn bàn phím của trình duyệt; không bổ sung bộ điều khiển phím tùy chỉnh khi không cần. Tránh lặp hai điểm dừng Tab cho cùng một vùng cuộn. Chỉ áp khả năng cuộn có nhãn nơi trang cung cấp bảng dài; giữ tương thích các nơi dùng bảng khác.
5. **Sắp xếp:** header đang sắp xếp công bố chiều tăng/giảm qua trạng thái ngữ nghĩa chuẩn. Khi đổi cột, trạng thái chuyển sang cột mới; khi bỏ sắp xếp, không để chiều cũ. Header không hỗ trợ sắp xếp không có thao tác giả. Giữ cơ chế sắp xếp/phân trang hiện hành, icon không phải nguồn thông tin duy nhất.
6. **Thông tin truy cập:** hiển thị các vai trò; danh sách quyền hiệu lực mặc định thu gọn thành nhãn “N quyền”. Ưu tiên disclosure HTML sẵn có để mở danh sách chỉ đọc ngay trong hàng; không tạo modal mới, không yêu cầu hover, không tự mở dialog chỉnh sửa. Khi mở rộng, được tăng chiều cao hàng theo nội dung. Không lưu trạng thái mở vào URL hoặc bộ nhớ lâu dài.
7. **Nguồn quyền:** tiếp tục dùng bộ phân giải truy cập dùng chung để lấy quyền hiệu lực, không suy quyền từ mã/tên vai trò. Các vai trò tạm khóa giữ dấu hiệu hiện có; tài khoản Người dùng không hiển thị danh sách quyền nội bộ; nhân sự không có vai trò giữ thông báo hiện có. Nhãn quyền và số đếm lấy từ cùng một tập quyền hiệu lực.
8. **Trạng thái:** kiểu hiển thị nhẹ hơn CTA, luôn có chữ. Giữ đúng các ý nghĩa đang có: tài khoản “Đã khóa”, vai trò “Tạm khóa”, đơn vị “Ngừng nhận tài khoản mới”. Nhãn trạng thái không tự xuống dòng; cột được cấp đủ chiều rộng và bảng cuộn cục bộ khi cần. Không đặt nowrap toàn bộ nội dung bảng; tên đơn vị/cơ quan/mô tả vẫn được xuống dòng.
9. **Phạm vi badge:** dùng biến thể hoặc quy tắc ngữ nghĩa trong phạm vi ba danh sách, tránh thay toàn bộ Badge của ứng dụng. Kiểm tra chữ/nền đạt tương phản phù hợp; giữ cách phân biệt ngoài màu sắc.
10. **Menu:** dùng “Phiếu chờ đánh giá” và “Phiếu đã đánh giá” cho hai mục đã bị cắt; giữ đích đến, điều kiện xuất hiện theo quyền, trạng thái đang chọn và hành vi đóng menu mobile. Đồng bộ tên hiển thị, tooltip và tên truy cập; không tăng chiều rộng sidebar để bù nhãn dài.
11. **Token:** đưa màu chữ menu và shadow tab đang dùng trực tiếp vào token có vai trò rõ; tái dùng token đã có nếu khớp. Không đổi palette, font, độ rộng sidebar hoặc tạo hệ thống theme thứ hai. Giữ đúng ý định thị giác hiện tại khi chỉ chuẩn hóa nguồn giá trị.
12. **Density:** F7 thuộc công việc thu gọn control đang làm; không tạo ticket thay đổi kích thước trùng và không tự chọn lại 36px hay 44px. Trước khi sửa UI, phải xác định công việc đó đã kết thúc chưa, quyết định nào được người dùng chấp thuận và baseline tương ứng. Theo quy tắc dự án, baseline đỏ phải được xử lý ở công việc sở hữu trước khi bắt đầu thay đổi mới. Không nới test để đạt chuẩn mới khi chưa có đồng ý cho đúng hành vi.
13. **Tương thích:** không đổi hợp đồng API, schema, route, quyền, audit nghiệp vụ, payload tạo/sửa, cơ chế truy vấn hoặc nguồn dữ liệu. Không có migration, seed hay yêu cầu cài thư viện.
14. **Định dạng ticket:** mỗi ticket bao trọn kết quả sử dụng, thay đổi UI liên quan và kiểm chứng của chính nó. Không tạo ticket riêng cho CSS, API hoặc viết test. Cùng đụng một thành phần không tự động tạo quan hệ chặn; người thực hiện phải tích hợp với thay đổi đang có.

## Testing Decisions

1. **Lớp kiểm thử chính đề xuất để xác nhận:** kiểm thử hành vi tại trang đã render bằng trình duyệt, dùng router và component thật, chặn API bằng fixture theo mẫu kiểm tra giao diện hiện có. Tái dùng harness kiểm tra khả năng tiếp cận/density và dữ liệu kiểm chứng audit. Không tạo thêm lớp mock component hoặc test DB cho một thay đổi trình bày.
2. **Test tốt:** mô tả việc người dùng quan sát/làm được. Không kiểm tra tên class, cách viết flex, cấu trúc nội bộ hoặc ép khớp một ảnh pixel cố định. Test phải thất bại khi lỗi hành vi quay lại.
3. **Viewport:** ba tab ở 320, 375, 414, 768, 1024, 1440 và 1648 CSS px; dùng dữ liệu dài và tài khoản nhiều vai trò/quyền. Không tràn ngang toàn trang, không chồng/cắt control, không có lỗi JavaScript. Bảng được phép cuộn ngang cục bộ.
4. **Heading/toolbar:** đo khoảng cách giữa nội dung thực của tiêu đề và vùng kế tiếp, xác minh không có khoảng trống cố định 280px; kiểm tra tab có một/hai heading, tiêu đề/mô tả dài và nút wrap. Các nút Tạo/Tải lại giữ cùng vị trí tương đối, hoạt động đúng tab và không gửi lệnh thay đổi dữ liệu khi chỉ mở.
5. **Bàn phím bảng:** dùng Tab thật đến vùng cuộn có tên, ArrowRight làm thay đổi vị trí cuộn khi có overflow, ArrowLeft cuộn trở lại; nút Sửa vẫn đến được. Xác minh focus nhìn thấy và không lặp vùng cuộn. Không yêu cầu cuộn đúng 40px vì hành vi trình duyệt không phải hợp đồng.
6. **Sắp xếp:** kích hoạt bằng bàn phím, kiểm tra trạng thái ngữ nghĩa và dữ liệu hiển thị tương ứng cho tăng/giảm, đổi cột và bỏ sắp xếp nếu hỗ trợ. Giữ đúng tham số URL/truy vấn hiện có. Fixture phải trả dữ liệu/metadata đúng theo yêu cầu sắp xếp, không chỉ đổi icon.
7. **Vai trò/quyền:** nhiều vai trò, quyền trùng giữa vai trò, vai trò tạm khóa, không vai trò, không quyền và tài khoản Người dùng. Mặc định thu gọn, mở/đóng được bằng Enter/Space theo control native, danh sách và số đếm khớp quyền hiệu lực. Thao tác mở xem không gửi request thay đổi truy cập.
8. **Trạng thái:** hoạt động/khóa, vai trò tạm khóa, đơn vị ngừng nhận mới; trạng thái một dòng, tên dài vẫn đọc được, màu không phải dấu hiệu duy nhất. Kiểm tra tương phản chữ và focus trên nền thực tế.
9. **Điều hướng:** đúng hai nhãn ngắn, desktop không bị cắt; menu đầy đủ/thu gọn/mobile có cùng nghĩa, tên truy cập và route. Thử ít nhất Quản trị, Chủ trì, Giám khảo và Người dùng theo dữ liệu quyền thực hiện có để bảo đảm không vô tình mở thêm mục.
10. **Hồi quy dùng chung:** kiểm kê các nơi dùng bảng, heading, menu và token trước khi sửa; chọn kiểm tra đại diện ở danh sách hồ sơ, khu Giám khảo và khu Người dùng. Không thay đổi khu in và trang công khai do CSS lan ngoài phạm vi.
11. **Trạng thái tải/lỗi/rỗng:** giữ feedback và nút thử lại hiện có; bộ lọc, phân trang, sort và back/forward theo URL vẫn đúng hành vi đang dùng. Tải lại không vô tình tạo hay sửa bản ghi.
12. **Kiểm tra tĩnh/build:** typecheck, format check, build frontend gồm SSR và các kiểm tra ranh giới API/router phù hợp. Không coi scan tĩnh không có cảnh báo là bằng chứng bàn phím hoặc responsive đã đúng.
13. **Bằng chứng:** mỗi ticket tự chạy kiểm tra phù hợp, lưu output và ảnh/số đo cần thiết, comment bằng chứng trước khi đóng. Sửa dùng chung ảnh hưởng nhiều module phải có reviewer độc lập theo quy ước repo khi triển khai; cuộc viết đặc tả này chưa triển khai.
14. **Giới hạn:** fixture chỉ chứng minh frontend; không xác nhận xác thực/phân quyền backend, Google/SMTP hoặc DB thật. Ghi riêng kiểm tra với trình đọc màn hình, thiết bị cảm ứng và zoom nếu không thực hiện được.

## Out of Scope

- Dựng lại trang, đổi thương hiệu/palette/font, cấu trúc sidebar hoặc IA tổng thể.
- Thay đổi API, schema, tài khoản, vai trò, danh sách quyền, thuật toán phân giải truy cập, nghiệp vụ OCOP hoặc văn bản pháp luật.
- Mở rộng sự kiện, phân công cũ, các trạng thái hồ sơ hoặc chức năng quản trị khác.
- Tạo/sửa dữ liệu thật, seed, migration, triển khai production, commit/push mã khi chưa được giao.
- Sửa lại PRODUCT/DESIGN đang có mô tả nghiệp vụ cũ; các mâu thuẫn này được ghi nhận riêng.
- Tối ưu dữ liệu lớn, thay thư viện bảng, ảo hóa, thêm tìm kiếm hệ thống hoặc dark mode.
- Tự quyết hoặc viết lại công việc density, tự sửa/nới kỳ vọng test vùng chạm đang đỏ.
- Kiểm toán toàn ứng dụng hoặc tuyên bố đạt WCAG chỉ từ bộ kiểm tra này.

## Further Notes

- Nguồn chính: báo cáo audit “Người dùng, Vai trò và Đơn vị — 06/12/2026”, số đo DOM, ảnh desktop/mobile và runner tái hiện đi kèm trong hồ sơ kiểm chứng của dự án.
- Thông số thiết kế density trước đây phân biệt desktop và cảm ứng; nhật ký mới hơn ghi một công việc thu gọn control chưa hoàn tất. Đây là phụ thuộc vận hành cần xác minh trước triển khai, không phải lý do âm thầm khôi phục hoặc nới test.
- Mã và AGENTS hiện hành là nguồn xác định hành vi nghiệp vụ; một số mô tả quyền/trạng thái/font trong tài liệu cũ đã lệch. Đặc tả này không sửa nghiệp vụ để khớp tài liệu cũ.
- Repo GitHub mục tiêu theo remote là `tuyennd99/cham-diem-ocop`; dùng quy ước issue/sub-issue và dependency native của dự án, nhãn `ready-for-agent` sau khi được duyệt. Chưa gán số issue khi chưa đăng thành công và đọc lại.
- Sau khi người dùng duyệt, đã đọc repository, toàn bộ danh sách issue mở, nhãn và các ticket/bình luận liên quan qua kết nối GitHub trong ứng dụng. Không tìm thấy ticket mở trùng bốn phần việc này; nhãn `ready-for-agent` đã có. CLI tiếp tục lỗi TLS sau ba cách thử nên dùng kết nối ứng dụng làm phương án dự phòng, không thay đổi cấu hình GitHub của người dùng.
- #49 và #109 đã đóng kèm bằng chứng cho baseline vùng chạm/focus trước đây; không dùng chúng làm blocker đang mở hoặc tạo lại công việc cũ. Công việc density mới được nhật ký địa phương ghi nhận chưa có issue mở tương ứng trong danh sách đã đọc; giữ điều kiện kiểm tra baseline tại lúc bắt đầu triển khai như đã duyệt.
- Khi công cụ đăng không cung cấp thao tác sub-issue native, dùng `Part of #<issue-cha>` và liên kết Parent trong từng ticket theo quy ước dự phòng của repo; ghi rõ giới hạn quan hệ native khi bàn giao. Không tạo cạnh chặn giả giữa bốn ticket.
