<!-- Hallmark · pre-emit critique: Philosophy 5 · Hierarchy 4 · Execution 4 · Specificity 5 · Restraint 5 · Variety 4. Scores review this report, not the application. -->

# Audit Người dùng, Vai trò và Đơn vị — 06/12/2026

## Kết luận

Giữ khung nghiệp vụ hiện có. Nhận diện xanh OCOP, bảng dữ liệu, tab và bộ lọc phù hợp công việc quản trị. Cần sửa ba lỗi lớn về mobile và khả năng tiếp cận trước khi chỉnh chi tiết thị giác. Không cần dựng lại trang, đổi theme hoặc thêm thư viện.

**9 phát hiện: 0 P0, 3 P1, 5 P2, 1 P3.** Chưa sửa mã sản phẩm, test hoặc dữ liệu thật.

## Phạm vi và bằng chứng

- Ba ảnh người dùng cung cấp và mã hiện hành tại `/admin/users`, gồm tab `users`, `roles`, `units`; kiểm tra cả khung điều hướng và bảng dùng chung.
- Chế độ Operate: ưu tiên tìm đúng tài khoản, đọc vai trò/đơn vị/trạng thái và mở thao tác sửa. Không áp mẫu hero hoặc bố cục marketing cho màn hình này.
- Đọc `AGENTS.md`, `GLOSSARY.md`, `PRODUCT.md`, `DESIGN.md`, `.impeccable/design-full.md`, tài liệu frontend và nhật ký tiến độ.
- Nền tảng: React 19, Vite, Tailwind v4; font body hiện tại là Google Sans Flex, display Lora; palette OKLCH qua token. Nguồn: `apps/web/package.json`, `apps/web/src/styles/tokens.css:39`, `:100`.
- Render mã thật trên Vite hiện có bằng Edge Chromium `157.0.4341.60`; chặn mọi `/api/*` bằng fixture có sẵn, bổ sung tài khoản nhiều quyền và tên dài. Không dùng kết quả này làm bằng chứng API, xác thực hay DB thật hoạt động.
- 15 tổ hợp: 3 tab × 320, 375, 414, 768, 1648 CSS px. Không tổ hợp nào làm toàn trang tràn ngang; không có `pageerror`.
- [Số đo đầy đủ](admin-users-audit-2026-12-06/metrics.json), [chạy lại kiểm tra](admin-users-audit-2026-12-06/reproduce.cjs), [desktop Người dùng](admin-users-audit-2026-12-06/users-1648.png), [mobile Người dùng](admin-users-audit-2026-12-06/users-320.png), [mobile Vai trò](admin-users-audit-2026-12-06/roles-320.png), [mobile Đơn vị](admin-users-audit-2026-12-06/units-320.png).

## Điểm đánh giá tạm thời

| Khía cạnh | Điểm / 4 | Bằng chứng và giới hạn |
| --- | ---: | --- |
| Khả năng tiếp cận | 2 | Vùng bảng có tên nhưng focus sai lớp cuộn; thiếu trạng thái sắp xếp |
| Hiệu năng | 3 | Có phân trang phía máy chủ và query chỉ bật theo tab; chưa đo Web Vitals, tải chậm hoặc dữ liệu lớn |
| Token và nhất quán | 3 | Palette/font dùng token; còn giá trị màu riêng trong chrome dùng chung |
| Responsive | 2 | Không tràn ngang toàn trang; tiêu đề mobile chiếm chiều cao vô ích, bảng khó quét |
| Tính hoàn chỉnh | 2 | Mẫu nghiệp vụ thống nhất nhưng lỗi dùng chung lặp lại ở cả ba tab |
| **Tổng** | **12 / 20** | **Cần sửa đáng kể; không phải chứng nhận WCAG hoặc hiệu năng** |

## P1 — sửa trước

### F1. Khoảng trống lớn trước thao tác và bộ lọc trên mobile

- **Vị trí:** `apps/web/src/styles/workspace.css:2005`, `:2420`.
- **Nhóm:** Responsive / Implementation Integrity.
- **Bằng chứng:** tại 320px, khối chữ đầu mỗi `.admin-page-heading` cao đúng 280px. Tab Người dùng có heading cao 332px; Vai trò và Đơn vị có hai heading cao 280px và 332px. Ảnh cho thấy nhiều khoảng trắng trước nút tạo và bộ lọc.
- **Nguyên nhân:** `flex: 1 1 280px` phục vụ chiều rộng desktop còn nguyên khi `flex-direction` đổi sang `column`, khiến 280px chuyển thành cơ sở chiều cao.
- **Tác động:** tác vụ chính và bảng bị đẩy xuống; cán bộ phải cuộn qua phần không có thông tin.
- **Sửa tối thiểu:** ghi đè flex-basis thành `auto` cho khối chữ ở breakpoint cột; giữ desktop như hiện tại. Kiểm tra cả trang có một và hai heading.
- **Lệnh phù hợp:** `$impeccable adapt`.

### F2. Focus đặt ở lớp ngoài, không điều khiển vùng bảng đang cuộn

- **Vị trí:** `apps/web/src/components/ui/table.tsx:6`; vùng bao tại `AdminUsersPage.tsx:594`, `StaffRolesPanel.tsx:711`, `OrganizationUnitsPanel.tsx:558`.
- **Nhóm:** Accessibility / Responsive.
- **Bằng chứng:** tại 320px, bảng rộng 626 / 710 / 723px trong vùng nhìn 286px. Focus vào region được gắn nhãn rồi nhấn ArrowRight, chờ 250ms: cả lớp ngoài và trong vẫn `scrollLeft = 0` ở ba tab. Thử nghiệm chỉ trong DOM kiểm tra: cho `.table-wrap` nhận focus, ArrowRight cuộn được 40px ở cả ba tab.
- **Nguyên nhân:** `.table-wrap` mới là phần tử cuộn; `tabIndex` và tên vùng nằm trên phần tử bao ngoài. Ba bảng cũng không render gợi ý cuộn đang có trong CSS.
- **Tác động:** bàn phím không điều khiển được cuộn ngang từ điểm focus mà giao diện đã cung cấp. Đây là vấn đề cần đối chiếu [WCAG Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html); chưa thử NVDA hoặc VoiceOver.
- **Sửa tối thiểu:** đặt tên và focus trên đúng một vùng cuộn thật; tránh hai lớp cuộn; dùng gợi ý cuộn hiện có khi cần. Không viết bộ xử lý phím tùy chỉnh nếu trình duyệt đã xử lý được.
- **Lệnh phù hợp:** `$impeccable harden`.

### F3. Sắp xếp chỉ biểu diễn bằng icon

- **Vị trí:** `apps/web/src/components/ui/data-table.tsx:259`.
- **Nhóm:** Accessibility.
- **Bằng chứng:** header có nút sắp xếp và icon; mọi header đều thiếu `aria-sort`. Sau bấm sắp xếp cột đầu Người dùng, `aria-sort` vẫn `null`.
- **Tác động:** công cụ hỗ trợ không nhận được chiều sắp xếp hiện tại qua trạng thái chuẩn.
- **Sửa tối thiểu:** đặt `aria-sort="ascending"` hoặc `"descending"` trên header đang sắp xếp, cập nhật cùng state; icon trang trí không thay thế trạng thái. Tham khảo [WAI-ARIA sortable table](https://www.w3.org/WAI/ARIA/apg/patterns/table/examples/sortable-table/).
- **Lệnh phù hợp:** `$impeccable harden`.

## P2 — lượt tiếp theo

### F4. Vai trò và toàn bộ quyền cùng chiếm cột nhận diện

- **Vị trí:** `apps/web/src/pages/admin/AdminUsersPage.tsx:152`.
- **Nhóm:** Implementation Integrity / phân cấp thông tin.
- **Bằng chứng:** tài khoản fixture có 2 vai trò + 8 quyền sinh 10 badge trong cùng ô. Ảnh desktop người dùng cung cấp cũng có nhiều hàng quyền; ở 320px badge thành chồng dọc dài, khiến một tài khoản chiếm phần lớn vùng bảng.
- **Tác động:** tên, đơn vị và trạng thái mất ưu tiên; so sánh giữa tài khoản chậm.
- **Sửa tối thiểu:** giữ vai trò hiển thị; tóm tắt số quyền bằng nút mở chi tiết trong hàng hoặc phần quyền của dialog hiện có. Phải truy cập được bằng bàn phím, không giấu chi tiết chỉ trong hover tooltip. Tab Vai trò vẫn là nơi đọc cấu hình quyền đầy đủ.
- **Lệnh phù hợp:** `$impeccable distill`.

### F5. Trạng thái bình thường quá nổi và xuống dòng

- **Vị trí:** `AdminUsersPage.tsx:197`, `StaffRolesPanel.tsx:537`, `OrganizationUnitsPanel.tsx:367`; `apps/web/src/components/ui/badge.tsx:6`.
- **Nhóm:** Implementation Integrity / Theming.
- **Bằng chứng:** ảnh gốc cả ba tab có pill xanh đậm “Đang hoạt động” xuống hai dòng. Render fixture desktop tab Người dùng đo badge 101×44px, trong khi badge một dòng cao khoảng 27px.
- **Nguyên nhân:** cột co theo nội dung tự động, badge không giữ một dòng, quyền và mô tả cạnh tranh chiều rộng.
- **Tác động:** trạng thái thường trực cạnh tranh với CTA và tab đang chọn; chiều cao hàng tăng không cần thiết.
- **Sửa tối thiểu:** dành chiều rộng đủ cho trạng thái; giữ nhãn trạng thái ngắn trên một dòng. Dùng kiểu trạng thái dịu hơn, giữ màu mạnh cho hành động và trường hợp cần chú ý. Không cấm xuống dòng với tên cơ quan dài.
- **Lệnh phù hợp:** `$impeccable quieter`, sau đó `$impeccable layout`.

### F6. Menu mất phần phân biệt giữa hai danh sách

- **Vị trí:** `apps/web/src/layouts/workspace/WorkspaceNav.tsx:85`, `:166`; `apps/web/src/styles/workspace.css:1723`.
- **Nhóm:** Implementation Integrity / UX copy.
- **Bằng chứng:** desktop cắt cả “Danh sách phiếu chờ đánh giá” và “Danh sách phiếu đã đánh giá”; số đo xác nhận `scrollWidth > clientWidth`. `title` chứa tên đầy đủ nhưng người dùng phải hover mới đọc được.
- **Sửa tối thiểu:** dùng nhãn ngắn vẫn giữ ý nghĩa, chẳng hạn “Phiếu chờ đánh giá” và “Phiếu đã đánh giá”; giữ route và quy tắc quyền hiện tại.
- **Lệnh phù hợp:** `$impeccable clarify`.

### F7. Vùng chạm mobile đang nhỏ hơn chuẩn thiết kế dự án

- **Vị trí:** `apps/web/src/styles/workspace.css:2430`, `:2438`; các biến thể Button/Tabs dùng chung.
- **Nhóm:** Responsive.
- **Bằng chứng:** tại 320px, nút chính, tab và nhiều control vẫn cao 36px. Đây cũng là công việc “Thu gọn điều khiển biểu mẫu” đang làm được ghi đầu `PROGRESS.md`, với check vùng chạm 44px đã được ghi nhận thất bại.
- **Tác động:** giảm độ dễ chạm và chưa khớp tài liệu density hiện có. Không tự sửa công việc đang diễn ra từ cuộc audit này.
- **Sửa tối thiểu:** hoàn tất quyết định density ở đúng công việc đang làm; nếu giữ giao diện 36px, cần xác minh vùng tương tác và khoảng cách trên cảm ứng trước khi kết luận.
- **Lưu ý chuẩn:** 36px không tự động vi phạm WCAG AA. [SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) dùng mức 24×24px và có ngoại lệ khoảng cách; 44×44px là mức nâng cao/tiêu chí thiết kế dự án. Không lấy số đếm control nhỏ trong metrics làm số vi phạm WCAG: nó gồm input nội bộ, icon trigger và nút disabled.
- **Lệnh phù hợp:** `$impeccable adapt`.

### F8. Giá trị màu riêng ngoài token trong chrome dùng chung

- **Vị trí:** `apps/web/src/styles/workspace.css:1709`, `:2160`.
- **Nhóm:** Theming.
- **Hallmark tell:** `Mid-render token improvisation` — major, phạm vi nhỏ: màu chữ menu OKLCH và shadow tab RGB khai báo trực tiếp.
- **Tác động:** token palette không kiểm soát toàn bộ thành phần; dễ lệch khi đổi giao diện chung. Chưa phát hiện lỗi tương phản từ riêng hai giá trị này.
- **Sửa tối thiểu:** đưa các giá trị lặp có vai trò rõ vào token hiện có; không tạo bộ theme mới.
- **Lệnh phù hợp:** `$impeccable extract`.

## P3 — hoàn thiện

### F9. Vị trí thao tác tạo thay đổi theo tab

- **Vị trí:** `AdminUsersPage.tsx:290`, `StaffRolesPanel.tsx:581`, `OrganizationUnitsPanel.tsx:399`.
- **Nhóm:** Implementation Integrity.
- **Bằng chứng:** tab Người dùng đặt thao tác ở heading trang; hai tab còn lại đặt ở heading con sau tabs. “Tải lại” cũng ở bộ lọc đối với Người dùng nhưng ở heading đối với Vai trò và Đơn vị.
- **Tác động:** người dùng phải tìm lại thao tác khi đổi tab; mobile chịu thêm độ dài do heading lặp.
- **Sửa tối thiểu:** thống nhất một vị trí toolbar cho ba tab sau khi đã sửa F1, không thêm component chung nếu vài dòng bố cục đủ giải quyết.
- **Lệnh phù hợp:** `$impeccable polish`.

## Những điểm nên giữ

- Nhận diện OCOP xanh, ngôn ngữ tiếng Việt, chia tab theo đối tượng quản lý; không cần ảnh trang trí hoặc số liệu minh họa.
- Bảng có header `scope='col'`, vùng có tên, Radix Tabs, label form và bộ lọc nâng cao có `aria-expanded`/`aria-controls`.
- Query phân trang, giữ dữ liệu trước, bật theo tab; lỗi tải có nội dung và nút thử lại.
- Cột Nhân sự/Thứ tự đã căn phải và dùng `tabular-nums`.
- Toàn trang không tràn ngang ở 15 tổ hợp đã đo; bảng giữ cuộn cục bộ.
- Không đánh lỗi landing-page template, việc dùng bảng đồng nhất giữa các tab, hay tên tài khoản seed. Đây là màn hình Operate có dữ liệu kiểm thử, không phải quảng cáo.

## Giới hạn và kiểm chứng

- `pnpm --filter @ocop/web typecheck`: exit 0, output `$ tsc --noEmit`.
- Impeccable `context --target apps/web/src/pages/admin/AdminUsersPage.tsx`: exit 0, đọc đúng context dự án.
- Impeccable `detect` trên ba page/panel, DataTable, Badge, WorkspaceNav: exit 0, output `[]`. Đây là quét tĩnh, không phủ mọi file CSS hay thay thế kiểm tra DOM; F1–F7 được xác minh riêng.
- Runner `reproduce.cjs`: exit 0; 15 tổ hợp, `errors: []`; có số đo header, cuộn và trạng thái sắp xếp. Ảnh trực quan được xem ở 1648px và 320px; các kích thước giữa được kiểm tra bằng số đo DOM.
- Có baseline vùng chạm đang đỏ theo nhật ký của công việc khác; không sửa hoặc nới test trong audit chỉ đọc. Không tuyên bố toàn pipeline xanh.
- Chưa kiểm tra: contrast từng trạng thái, NVDA/VoiceOver, zoom 200–400%, thao tác cảm ứng thật, dialog tạo/sửa, dữ liệu lớn, dịch vụ/API thật, toàn bộ build/unit/DB tests.
- PRODUCT.md và design-full còn mô tả quyền/trạng thái cũ; thiết kế ghi Be Vietnam Pro, mã hiện tại dùng Google Sans Flex. Dùng AGENTS.md và mã hiện hành làm nguồn nghiệp vụ; chưa sửa tài liệu hoặc kết luận đổi font là lỗi trong phạm vi này.
- Tham khảo hình bảng quản lý người dùng trên 21st.dev chỉ để so mật độ; không tải mã, cài dependency hoặc dùng component từ bên ngoài.

## Thứ tự xử lý đề xuất

1. `$impeccable adapt`: F1; phối hợp F7 với công việc density đang làm.
2. `$impeccable harden`: F2 và F3 ở thành phần bảng dùng chung; kiểm tra các trang khác cùng dùng bảng trước khi tích hợp.
3. `$impeccable distill`, `$impeccable quieter`, `$impeccable clarify`: F4–F6.
4. `$impeccable extract`: F8 khi chỉnh chrome liên quan.
5. `$impeccable polish`: F9 và rà lại cả ba tab.

Có thể xử lý từng mục hoặc theo nhóm trên; chạy lại `$impeccable audit` sau thay đổi.

**Hallmark: 0 critical · 1 major · 0 minor** trong danh sách named tells áp dụng; đây là phép đếm riêng, F8 đã nằm trong 9 phát hiện, không cộng thêm lỗi.
