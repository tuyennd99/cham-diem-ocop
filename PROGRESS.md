# Progress

## 2026-12-08 — Ticket #148: Tắt mặc định OTP khi đăng ký và liên kết Google ngoài miền, giữ Quên mật khẩu (đối chiếu #147)

- Phạm vi đã thực hiện:
  - Cấu hình & mẫu môi trường (`apps/be/src/config/env.ts`, `apps/be/.env.example`, `apps/web/.env.example`, `apps/web/src/vite-env.d.ts`, `apps/web/src/lib/auth-flows.ts`):
    - `AUTH_REGISTRATION_OTP_REQUIRED` mặc định `false` khi chưa đặt/rỗng (chỉ nhận `'true'`/`'false'`, không phân biệt hoa thường; giữ kiểm tra bắt buộc `SMTP_*` khi khởi động).
    - Frontend thêm `VITE_AUTH_REGISTRATION_OTP_REQUIRED` qua `isRegistrationOtpRequired()`, mặc định `false`.
  - Backend đăng ký & Google linking (`apps/be/src/constants/auth.ts`, `apps/be/src/repositories/auth.repository.ts`, `apps/be/src/services/auth.service.ts`):
    - Khi tắt OTP: `POST /auth/register` và `POST /auth/google/register` tạo thẳng tài khoản `User` (`kind: REGISTRANT`, `verified: true`) qua `createVerifiedRegistrant` / `completeGoogleRegistrationWithoutOtp`, không gửi OTP/email, trả `{ email, registered: true, message: 'Registration completed' }`.
    - Khi tắt OTP: 7 endpoint OTP đăng ký/liên kết (`/auth/verify-otp`, `/auth/resend-otp`, `/auth/registration-status`, `/auth/legacy-registration/verify`, `/auth/legacy-registration/resend`, `/auth/google/link/verify`, `/auth/google/link/resend`) kiểm tra `assertRegistrationOtpEnabled()` đầu hàm và fail-closed `503 Service Unavailable` (`'Registration OTP verification is currently disabled'`), không tạo pending/OTP và không gửi email; riêng `assertGoogleRequest` vẫn kiểm tra origin trước (`403`).
    - Khi tắt OTP: đăng nhập Google (`intent: 'login'`) với email tên miền riêng (`authoritative: false`) trùng tài khoản mật khẩu hiện có không tạo `GOOGLE_LINK` và không gửi email mà trả `409 Conflict` (`'Automatic Google sign-in linking is not available for this email domain; sign in with email and password'`); email `@gmail.com` / Google Workspace (`authoritative: true`) vẫn tự liên kết.
    - Giữ nguyên `/auth/forgot-password`, `/auth/reset-password`, kiểm tra `verified` khi đăng nhập/guard, hướng dẫn tài khoản Google-only khi đổi mật khẩu, `OtpService`, `MailService` và `apps/be/prisma/schema.prisma`.
  - Frontend & bản địa hóa lỗi (`apps/web/src/constants/http-status.ts`, `apps/web/src/lib/api-error.ts`, `apps/web/src/routes/_auth.verify-otp.tsx`, `apps/web/src/pages/auth/LoginPage.tsx`, `apps/web/src/pages/auth/RegisterPage.tsx`):
    - Thêm `SERVICE_UNAVAILABLE: 503` và dịch tiếng Việt 2 thông báo `503`/`409` mới trong `EXACT_ERROR_MESSAGES` (kèm xử lý trong `mapGoogleExchangeError`).
    - Khi tắt OTP: `/login` và `/register` ẩn liên kết `/verify-otp` và hướng dẫn mã 6 chữ số (giữ liên kết `/forgot-password`); `/verify-otp` (kể cả `?legacy=true`) giữ nguyên trong route tree và chuyển hướng `redirect({ to: '/login', replace: true })` ở `beforeLoad` trước khi `loader` gọi API trạng thái.
  - Kiểm thử bổ sung (`apps/be/src/config/env.spec.ts`, `apps/be/src/services/auth.service.spec.ts`, `apps/be/test/support/db-app.ts`, `apps/be/test/auth.db-spec.ts`, `apps/be/test/backend.db-spec.ts`, `apps/be/test/e2e-honey-flow.db-spec.ts`, `apps/web/test/api-error.test.ts`, `apps/web/test/auth-flows.test.ts`, `apps/web/test/router.check.mjs`, `apps/web/test/api-integration.check.mjs`): bổ sung unit test, DB integration test cho cả nhánh `false` (mặc định) và `true`, router/API boundary check.
- Kiểm chứng đã chạy sau chỉnh sửa cuối:
  - `pnpm typecheck`: PASS (`@ocop/web` + `@ocop/api`).
  - `pnpm build`: PASS (`vite build` client + SSR + `nest build --tsc`).
  - `pnpm --filter @ocop/api lint:check`: PASS (`eslint "src/**/*.ts"`, 0 lỗi).
  - `pnpm --filter @ocop/api test -- --runInBand`: PASS (`46/46` suite, `376/376` test).
  - PostgreSQL cục bộ cô lập (`wsl -d Ubuntu`, `127.0.0.1:5432/ocop_agent_test`, KHÔNG chạm `127.0.0.1:15432`): `pnpm --filter @ocop/api test:db -- --runTestsByPath test/auth.db-spec.ts test/e2e-honey-flow.db-spec.ts test/openapi.db-spec.ts` -> PASS (`3/3` suite, `77/77` test).
  - Prettier tệp `#148` (`pnpm --filter @ocop/web exec prettier --check --end-of-line auto` cho 11 tệp web/test đã sửa): PASS.
  - Web & shared unit tests (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`): PASS (`157/157` test, `26/26` suite).
  - Web SSR/router/boundary checks (`router`, `api-integration`, `api-boundary`, `built-server`, `catalog-ssr`, `home-ssr`, `product-detail-ssr`, `proxy`): `8/8` PASS (`router.check.mjs` xác nhận 38 route).
  - Kiểm thử giao diện trực tiếp trên máy chủ API+Web cục bộ (`127.0.0.1:3039` + `:5179`, PostgreSQL cục bộ cô lập):
    - Playwright Edge headless (`verify-auth-ui.cjs` & `UI_CHECK_URL=http://127.0.0.1:5179 node apps/web/test/ui-a11y-density.check.cjs`): PASS toàn bộ (`/login`, đăng ký trực tiếp `/register` -> `/login` + toast -> đăng nhập ngay `/my/products`, lỗi trùng email không có link `/verify-otp`, `/verify-otp` & `/verify-otp?legacy=true` redirect `/login` không gọi `registration-status`, `/forgot-password` giữ nguyên, `/api/auth/verify-otp` trả `503`, cùng toàn bộ kiểm tra a11y/density `#109`).
    - Kiểm tra cửa sổ Edge đang chạy qua MCP `agent-desktop` (`desktop_snapshot` + `desktop_screenshot`): xác nhận `/login` và `/register` hiển thị đúng, ẩn `/verify-otp` và chữ OTP 6 số, giữ `"Quên mật khẩu?"`.
  - Review bảo mật/kiến trúc độc lập bởi subagent `code-reviewer` (tự chạy lại `typecheck`, `api lint:check`, `api test` `46/46` (`376/376`), `web unit` `26/26` (`157/157`), `router.check.mjs`, `api-integration.check.mjs`): **APPROVED — 0 vấn đề**.
- Lỗi baseline có sẵn ngoài phạm vi (không tự ý sửa):
  - `pnpm --filter @ocop/web format:check`: fail trên Windows CRLF ở 163 tệp (`--end-of-line auto` vẫn báo 10 tệp admin/judge/registrant không liên quan `#148`).
  - `node apps/web/test/seo-integration.check.mjs`: fail tại dòng 667 (`41 !== 38`, lệch số route có sẵn trước đó).
  - `apps/be/test/backend.db-spec.ts:378`: `POST /admin/products/:id/approve` trả `400` theo thay đổi có sẵn trước `#148` (không ảnh hưởng luồng OTP).
- Chưa xác minh: gửi email SMTP thật tới hộp thư bên ngoài và hộp thoại đăng nhập Google OAuth thật trên trình duyệt sản phẩm (chỉ kiểm thử với fake/mock).

## 2026-12-07 — Ticket #144: Hoàn thiện ca biên/phiếu lịch sử, kiểm chứng tổng thể 26 bộ + Mẫu 02/03 và review độc lập

- Phạm vi:
  - Hoàn thiện & khắc phục 2 ca biên từ review độc lập (`apps/web/src/lib/criteria-pdfme.ts`, `apps/web/src/pages/print/PrintPreviewPages.tsx`, `apps/web/test/criteria-pdfme.test.ts`, `apps/web/test/print-layout.check.cjs`):
    - Sửa `appendSummaryAppendixPage` thành bất đồng bộ dùng `measureTextHeight` + dự phòng ngắt trang phụ lục để tên bộ tiêu chí hoặc tên sản phẩm dài (như Bộ 8 `processed-animal-and-agri-food` dài 113 ký tự) không tràn hộp chữ khi bật phụ lục tóm tắt điểm.
    - Đo chiều cao bọc dòng thực tế của chữ ký `sig_judge_name` qua `measureTextHeight` trước khi tính ngưỡng ngắt trang `sigNeeded` / `sigEstimate` để tên Giám khảo dài nhiều dòng không lỗi `assertPdfmeTextFits` hay tràn lề dưới.
    - Thêm `key={data.data.evaluationId}` cho `EvaluationPrintSheet` và giới hạn hiển thị `RegistrationFormSwitcher` trên `ProductCriteriaPrintPreviewPage` theo quyền `ADMIN_VIEW` (không hiển thị liên kết Mẫu 01/02/03 gây `403` cho tài khoản chỉ có `PRODUCT_WRITE_ON_BEHALF`); dọn tham số/kiểu thừa tại `sets-14-25.ts`, `sets-02-13.ts` và `mau-02-pdfme.ts`.
    - Mở rộng `criteria-pdfme.test.ts` (tính toàn vẹn registry `1..26`, tổng điểm `100` mọi bộ, hồi quy phụ lục Bộ 8 + tên Giám khảo dài) và `print-layout.check.cjs` (luồng Chủ trì/Quản trị mở `Phiếu tiêu chí trắng` từ `/admin/registrations/:id`, Bộ 26 độc lập `5` trang với nhánh `a./b.`, luồng Giám khảo `/print/judge/products/:id` với `BẢN NHÁP` + `!inScope`, và banner `.print-warning-banner` cảnh báo phiếu lịch sử không khớp).
- Bảng tổng hợp số trang PDF vector A4 (`210 × 297 mm`, `595,28 × 841,89 pt`, `0` ảnh raster, nhúng Times New Roman):
  - **Hồ sơ đăng ký & đánh giá cấp xã**: Mẫu số 01 (`2` trang), Mẫu số 02 (`4` trang, tự nối trang khi mô tả 10.000 ký tự), Mẫu số 03 (`1` trang).
  - **Bộ tiêu chí (đủ 26/26 bộ ở cả mẫu trắng & phiếu đã chấm, kèm `lastYEnd` trang cuối ở chế độ chuẩn)**:
    - Nhóm Thực phẩm (Bộ 1–13): Bộ 1 `fresh-produce` (**5p**, `202,3 mm`), Bộ 2 `fresh-animal-products` (**5p**, `171,9 mm`), Bộ 3 `processed-grains` (**5p**, `202,3 mm`), Bộ 4 `honey-and-other-agri-food` (**5p**, `197,1 mm`), Bộ 5 `ready-to-eat` (**5p**, `171,9 mm`), Bộ 6 `grain-products` (**5p**, `202,3 mm`), Bộ 7 `processed-produce` (**5p**, `207,6 mm`), Bộ 8 `processed-animal-and-agri-food` (**5p**, `232,0 mm`), Bộ 9 `liquid-condiments` (**5p**, `186,7 mm`), Bộ 10 `other-condiments` (**5p**, `232,0 mm`), Bộ 11 `tea` (**5p**, `232,0 mm`), Bộ 12 `herbal-tea` (**5p**, `232,0 mm`), Bộ 13 `coffee-cocoa` (**5p**, `252,8 mm`).
    - Nhóm Đồ uống, Dược liệu, Thủ công & Sinh vật cảnh (Bộ 14–25): Bộ 14 `white-liquor` (**5p**, `117,8 mm`), Bộ 15 `other-alcoholic-drinks` (**5p**, `127,4 mm`), Bộ 16 `bottled-water` (**5p**, `122,2 mm`), Bộ 17 `other-non-alcoholic-drinks` (**5p**, `127,4 mm`), Bộ 18 `herbal-functional-products` (**5p**, `212,8 mm`), Bộ 19 `herbal-cosmetics` (**5p**, `166,7 mm`), Bộ 20 `essential-oils-and-herbs` (**5p**, `166,7 mm`), Bộ 21 `handicraft` (**5p**, `151,9 mm`), Bộ 22 `textiles-apparel` (**5p**, `133,4 mm`), Bộ 23 `flowers` (**5p**, `61,9 mm`), Bộ 24 `ornamental-plants` (**5p**, `50,6 mm`), Bộ 25 `ornamental-animals` (**4p**, `242,1 mm`).
    - Nhóm Du lịch (Bộ 26): Bộ 26 `community-ecotourism` (**5p**, `221,8 mm`).
- Kiểm chứng đã chạy sau chỉnh sửa cuối:
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm typecheck` (`@ocop/web` + `@ocop/api`): PASS.
  - `pnpm build` (client + SSR + shared + api): PASS.
  - Backend lint & unit tests (`pnpm --filter @ocop/api lint:check` & `pnpm --filter @ocop/api test -- --runInBand`): `46/46` suite (`371/371` test) PASS.
  - Web & shared unit tests (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`): `153/153` PASS (25 suite, gồm `8/8` `criteria-pdfme.test.ts`, `mau-02-pdfme.test.ts`, `mau-03-pdfme.test.ts`, `registration-pdfme.test.ts`).
  - Script đo số trang 26 bộ (`check_25_pages.mjs`): ALL `26/26` PASS (25 bộ 5 trang, Bộ 25 4 trang).
  - SSR & boundary (`catalog-ssr.check.mjs`, `router.check.mjs` 38 route, `built-server.check.mjs`, `home-ssr.check.mjs`, `product-detail-ssr.check.mjs`, `api-boundary.check.mjs`): ALL PASS.
  - Browser E2E Edge headless (`print-layout.check.cjs`): PASS (`Print layout checks passed.` — đủ luồng Người dùng, Chủ trì/Quản trị, Giám khảo `/print/judge/products/:id`, chuyển nhanh Mẫu 01/02/03/Phiếu tiêu chí trắng, Bộ 1, Bộ 26, `BẢN NHÁP`, `!inScope`, banner cảnh báo lịch sử, phụ lục tóm tắt và xuất PDF thật).
  - Accessibility & density (`ui-a11y-density.check.cjs` trên `vite preview` `:5173`): PASS (`ALL #109 UI A11Y & DENSITY CHECKS PASSED`).
  - Review độc lập bởi subagent `code-reviewer` (chưa viết dòng code nào trong chuỗi `#138–#144`): lần 1 phát hiện 2 blocker (`appendSummaryAppendixPage` Bộ 8 và `sig_judge_name` tên dài) + 3 cảnh báo/gợi ý; sau khi sửa, reviewer tự kiểm tra lại code, chạy `format:check`, `typecheck`, `15/15` unit test pdfme và `print-layout.check.cjs` -> **Verdict: PASS** (`apps/be/prisma/seed-data` sạch, RBAC/SSR đạt).
  - Bộ ảnh đối chiếu 200 DPI đặt cạnh PDF gốc đã kiểm tra trực quan: Mẫu 02 (`scratch/ref_pages/mau02_p1_compare_200dpi.png` đến `p4`), Mẫu 03 (`scratch/ref_pages/mau03_filled_compare_200dpi.png`, `mau03_browser_compare_200dpi.png`), Bộ 1 (`scratch/ref_pages/set01_p1_compare_200dpi.png` đến `p5`, `set01_browser_p1/p5`), Bộ 2–13 (`scratch/compare_02_13/` gồm Bộ 2, 8, 11, 12, 13), Bộ 14–25 (`scratch/compare_14_25/` gồm Bộ 15, 18, 19, 20, 21, 24, 25), và đủ 5 trang Bộ 26 (`scratch/compare_26/set26_p1_compare_200dpi.png` đến `p5`, `set26_eval_p4/p5_200dpi.png`).
- Chưa xác minh: bộ kiểm thử PostgreSQL (`test:db`) không chạy do `DATABASE_URL` trỏ tunnel cloud `127.0.0.1:15432`; chưa in giấy thật trên máy in A4 vật lý; không điều khiển cửa sổ Chrome/Edge đang mở trên desktop người dùng qua `agent-desktop` (đã dùng Playwright Edge headless kiểm thử E2E đầy đủ).

## 2026-12-07 — Ticket #143: Hỗ trợ hàng nhánh a./b. và nạp Bộ 26 (Dịch vụ du lịch cộng đồng, sinh thái và điểm du lịch)

- Phạm vi:
  - Engine & cấu hình Bộ 26 (`apps/web/src/lib/criteria-pdfme.ts`, `apps/web/src/lib/criteria-sets/set-26-community-ecotourism.ts`, `apps/web/src/lib/criteria-sets/index.ts`):
    - Mở rộng `isHeadingRow` trong `criteria-pdfme.ts` bao gồm `branch-note` để hàng hướng dẫn in nghiêng `"Lựa chọn một trong hai trường hợp sau:"` luôn bám cùng hàng tiêu đề nhánh `"a. Trường hợp 1: ..."` / `"b. Trường hợp 2: ..."` khi sang trang, giữ nguyên cột điểm bên phải để trống và viền đơn `0,12 mm`.
    - Nạp `CRITERIA_SET_26_COMMUNITY_ECOTOURISM` (`community-ecotourism`, trang PDF gốc 143–147, `SHA-256: 356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`): ẩn dòng `Hồ sơ bị loại khi:` như bản gốc, Phần C phẳng từ mục `6` đến `17`, hàng nhánh `a./b.` cho các mục `8`, `9`, `15`, dòng chú thích in nghiêng dưới mục `4.3`, cụm in nghiêng sở hữu trí tuệ ở mục `3.5`, và `opinionBlankLines: 3` (3 dòng chấm vùng Ý kiến của người đánh giá).
    - Khắc phục 2 lỗi in gốc của Bộ 26: `Phần A` ghi `(40 Điểm)` khớp cột thang điểm `40` và tổng `14 + 12 + 14 = 40`; hiển thị dòng chú giải dấu sao cuối bảng (`showStarFootnote: true`) tương ứng các dấu sao tại mục `3.4`, `3.5` (cùng sửa lỗi đánh máy `bằng tiếng Việt` với `matchAliases` ở mục `4.5`).
  - Kiểm thử (`apps/web/test/criteria-pdfme.test.ts`): bổ sung ca kiểm thử riêng cho Bộ 26 (mẫu trắng & phiếu đã chấm cả Trường hợp 1 nhánh `a.` và Trường hợp 2 nhánh `b.` ở các mục `8, 9, 15`), xác nhận đúng **5 trang A4** (`595,28 × 841,89 pt`, sai số `< 0,02 pt`, `0` ảnh raster), ánh xạ 100% tiêu chí/phương án từ `criteria-sets-14-26.json`, dấu tích SVG đúng tâm ô vuông và tra cứu khi thiếu `categoryId`.
- Kiểm chứng đã chạy sau chỉnh sửa cuối:
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm typecheck` (`@ocop/web` + `@ocop/api`): PASS.
  - `pnpm build` (client + SSR + shared + api): PASS.
  - Unit tests (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`): `152/152` PASS (25 suite, gồm `7/7` `criteria-pdfme.test.ts`).
  - SSR & boundary (`catalog-ssr.check.mjs`, `router.check.mjs` 38 route, `built-server.check.mjs`, `home-ssr.check.mjs`, `product-detail-ssr.check.mjs`, `api-boundary.check.mjs`): ALL PASS.
  - Browser E2E Edge headless (`print-layout.check.cjs`): PASS (`Print layout checks passed.`).
  - Accessibility & density (`ui-a11y-density.check.cjs` trên `vite preview` `:5173`): PASS (`ALL #109 UI A11Y & DENSITY CHECKS PASSED`).
  - Đối chiếu trực quan 200 DPI PNG đủ cả 5 trang Bộ 26 đặt cạnh trang PDF gốc 143–147 (`scratch/compare_26/set26_p1_compare_200dpi.png` đến `set26_p5_compare_200dpi.png`) và trang `4–5` bản đã chấm nhánh `b.` (`set26_eval_p4_200dpi.png`, `set26_eval_p5_200dpi.png`).
- Chưa xác minh: bộ kiểm thử PostgreSQL (`test:db`) không chạy do `DATABASE_URL` đang trỏ tunnel cloud `127.0.0.1:15432`; in giấy thật trên máy in A4 vật lý; kiểm tra cửa sổ desktop qua `agent-desktop` không chạy trong shell nền.

## 2026-12-07 — Ticket #142: Nạp cấu hình và kiểm chứng 12 bộ Đồ uống, Dược liệu, Thủ công và Sinh vật cảnh (Bộ 14–25)

- Phạm vi:
  - Chuẩn hóa dùng chung & mở rộng engine (`apps/web/src/lib/criteria-sets/shared-rows.ts`, `apps/web/src/lib/criteria-sets/sets-02-13.ts`, `apps/web/src/lib/criteria-sets/types.ts`, `apps/web/src/lib/criteria-pdfme.ts`, `apps/web/src/lib/criteria-sets/index.ts`): tách các hằng số, cấu trúc phần và builder hàng dùng chung sang `shared-rows.ts` và gom trùng lặp trong `sets-02-13.ts` (`-462` dòng); thêm `hintSameLine?: boolean` cho hướng dẫn in nghiêng cùng dòng ngay sau tiêu đề tiêu chí (`6.2`/`6.3` ở Bộ 14–15, `6.1` ở Bộ 21–22); tinh chỉnh bộ thông số phân trang A4 cân bằng (`PAGE_TOP = 15,8 mm`, `PAGE_BOTTOM = 283,0 mm`, `CELL_PAD_V = 0,46 mm`, `lineHeight = 1,135`, `minRow = 9,4 / 5,0`, vùng ước lượng chữ ký `34/23` và `31/20`, `sig_judge_name` `+13,5 mm`) giữ đồng thời cả Bộ 1–24 ở 5 trang và Bộ 25 ở 4 trang ở cả mẫu trắng và phiếu đã chấm.
  - Nạp đủ 12 bộ Đồ uống, Dược liệu, Thủ công mỹ nghệ và Sinh vật cảnh (`apps/web/src/lib/criteria-sets/sets-14-25.ts`) theo đúng thứ tự trang PDF gốc 84–142 (`SHA-256: 356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`; khắc phục việc `apps/be/prisma/seed-data/criteria-sets-14-26.json` sắp xếp khác thứ tự bằng cách tra cứu theo `categoryKey` và ghi nhận đầy đủ `matchAliases` / `dbPoints`):
    - Đồ uống (Bộ 14–17): `white-liquor` (tr. 84–88), `other-alcoholic-drinks` (tr. 89–93), `bottled-water` (tr. 94–98), `other-non-alcoholic-drinks` (tr. 99–103) kèm mục `2.4` song ngữ có ô vuông SVG và cấu trúc Phần C đặc thù từng bộ (thêm tiêu chí kiểm định/chỉ tiêu an toàn nước uống đóng chai...).
    - Dược liệu & Thực phẩm bảo vệ sức khỏe (Bộ 18–20): `herbal-functional-products` (tr. 104–108), `herbal-cosmetics` (tr. 109–113, câu loại `'Bị loại khi: ...'`), `essential-oils-and-herbs` (tr. 114–117, sửa lỗi chính tả nhóm thành `'(Sản phẩm: Dược liệu. Nhóm: Dược liệu khác)'`), đầy đủ hàng phụ `2.4` và alias dữ liệu seed cho `3.5` (Bộ 16), `13` (Bộ 19), `2.3`/`12` (Bộ 20).
    - Thủ công mỹ nghệ & Vải may mặc (Bộ 21–22): `handicraft` (tr. 118–122), `textiles-apparel` (tr. 123–127), phân mục `2.3` song ngữ, nhánh `6.2` phương án 3 kèm đoạn lưu ý sở hữu trí tuệ in nghiêng sau dấu xuống dòng nội dòng, và alias mục `2.1` cho `textiles-apparel`.
    - Hoa, Cây cảnh & Động vật cảnh (Bộ 23–25): `flowers` (tr. 128–132, mục `6.2` phương án 1 giữ điểm in `0` theo PDF gốc với `dbPoints: 1`), `ornamental-plants` (tr. 133–137), `ornamental-animals` (tr. 138–142, đúng **4 trang A4** ở cả mẫu trắng và bản đã chấm).
- Bảng số trang PDF vector A4 (`210 × 297 mm`, `595,28 × 841,89 pt`, `0` ảnh raster) đủ 12 bộ (mẫu trắng & phiếu đã chấm):
  - Bộ 14 (`white-liquor`): **5 trang** (`lastYEnd = 117,8 mm`), Bộ 15 (`other-alcoholic-drinks`): **5 trang** (`127,4 mm`), Bộ 16 (`bottled-water`): **5 trang** (`122,2 mm`), Bộ 17 (`other-non-alcoholic-drinks`): **5 trang** (`127,4 mm`), Bộ 18 (`herbal-functional-products`): **5 trang** (`212,8 mm`), Bộ 19 (`herbal-cosmetics`): **5 trang** (`166,7 mm`), Bộ 20 (`essential-oils-and-herbs`): **5 trang** (`166,7 mm`), Bộ 21 (`handicraft`): **5 trang** (`151,9 mm`), Bộ 22 (`textiles-apparel`): **5 trang** (`133,4 mm`), Bộ 23 (`flowers`): **5 trang** (`61,9 mm`), Bộ 24 (`ornamental-plants`): **5 trang** (`50,6 mm`), Bộ 25 (`ornamental-animals`): **4 trang** (`242,1 mm`). Toàn bộ 12/12 bộ đạt `usedStaticConfig: true`, `assertPdfmeTextFits` PASS và ánh xạ 100% mã tiêu chí, phương án từ `criteria-sets-14-26.json`.
- Kiểm chứng đã chạy sau chỉnh sửa cuối (`sets-02-13.ts`):
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm typecheck` (`@ocop/web` + `@ocop/api`): PASS.
  - `pnpm build` (client + SSR + shared + api): PASS.
  - Unit tests (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`): `151/151` PASS (25 suite, gồm `6/6` `criteria-pdfme.test.ts` sinh PDF thật cả Bộ 1–25 ở chế độ trắng và đã chấm).
  - Script đo số trang 25 bộ (`check_25_pages.mjs`): ALL `25/25` PASS (Bộ 1–24 = `5` trang, Bộ 25 = `4` trang).
  - SSR & boundary (`catalog-ssr.check.mjs`, `router.check.mjs` 38 route, `built-server.check.mjs`, `home-ssr.check.mjs`, `product-detail-ssr.check.mjs`, `api-boundary.check.mjs`): ALL PASS.
  - Browser E2E Edge headless (`print-layout.check.cjs`): PASS (`Print layout checks passed.`).
  - Accessibility & density (`ui-a11y-density.check.cjs` trên `vite preview` `:5173`): PASS (`ALL #109 UI A11Y & DENSITY CHECKS PASSED`).
  - Đối chiếu trực quan 200 DPI PNG đặt cạnh trang PDF gốc (`scratch/compare_14_25/`): đã kiểm tra các trang đại diện Bộ 15 (`p1`, `p5`), Bộ 18 (`p1`, `p5`), Bộ 19 (`p1`), Bộ 20 (`p1`, `p5`, `eval_p5`), Bộ 21 (`p5`, `eval_p2`), Bộ 24 (`p1`, `p5`) và đủ 4 trang Bộ 25 (`p1–p4` + `eval_p4`) (render từ `sets-14-25.ts`/`criteria-pdfme.ts` trước lần rút gọn trùng lặp `sets-02-13.ts`; `sets-14-25.ts` và `criteria-pdfme.ts` không đổi sau đó và `check_25_pages.mjs` + `151/151` test đã xác nhận lại).
- Chưa xác minh: bộ kiểm thử PostgreSQL (`test:db`) không chạy do `DATABASE_URL` đang trỏ tunnel cloud `127.0.0.1:15432`; in giấy thật trên máy in A4 vật lý; mở cửa sổ trực tiếp bằng `agent-desktop` không chạy trong môi trường shell nền.

## 2026-12-07 — Ticket #141: Nạp cấu hình và kiểm chứng 12 bộ Thực phẩm (Bộ 2–13)

- Phạm vi:
  - Mở rộng hợp đồng tĩnh & engine (`apps/web/src/lib/criteria-sets/types.ts`, `apps/web/src/lib/criteria-pdfme.ts`, `apps/web/src/lib/criteria-sets/index.ts`): hỗ trợ phương án chỉ có trên mẫu PDF với ô điểm trống (`points: null` ở mục `1.2` Bộ 4, 7, 10, 11), `scoreItalic` (mục `7` Bộ 3 và mục `6.2.3` Bộ 11), `dbPoints` / `matchAliases` để ánh xạ 100% dữ liệu seed `criteria-sets-02-13.json` mà không sửa DB hay seed (mục `3.1` phương án 2 Bộ 7 giữ điểm in `2` theo PDF gốc trong khi khớp `dbPoints: 1` của seed, mục `4.1` Bộ 4 `đường dẫn`/`đường dân`, mục `3.2` Bộ 5 `không phải là`/`không là`, mục `1.7` Bộ 8 `phụ phẩm`/`phế phẩm`), tra cứu alias kể cả khi thiếu `categoryId`, và tinh chỉnh đệm hàng bảng A4 (`CELL_PAD_V = 0.38`, `minRow = 4.7`) giúp Bộ 8 và Bộ 13 giữ đúng 5 trang ở cả bản trắng và bản đã chấm.
  - Nạp 12 bộ Thực phẩm (`apps/web/src/lib/criteria-sets/sets-02-13.ts`) đối chiếu trang 24–83 PDF gốc (`SHA-256: 356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`): Bộ 2–13 giữ nguyên tiêu đề gốc (gồm `12. Sản phẩm trà từ thực vật khác` và `13. Sản phẩm cà phê, ca cao`), dòng phân nhóm, câu `Hồ sơ bị loại khi:`, đầy đủ hàng `Yêu cầu:` / `Ghi chú:` / `Chú ý:` in nghiêng, tiêu đề nhóm cảm quan `6.1. Ngoại hình` / `6.2 Nước pha` ở Bộ 11 và Bộ 13, cụm in nghiêng ở mục `3.5` và `6.2.3`, và hàng phụ có ô vuông SVG cho mọi mục `2.4`; tổng từng bộ đạt 100 điểm (A 40, B 25, C 35).
- Bảng số trang PDF vector A4 (`210 × 297 mm`, sai số `< 0,02 pt`, `0` ảnh raster) đủ 12 bộ (mẫu trắng & phiếu đã chấm):
  - Bộ 2 (`fresh-animal-products`), Bộ 3 (`processed-grains`), Bộ 4 (`honey-and-other-agri-food`), Bộ 5 (`ready-to-eat`), Bộ 6 (`grain-products`), Bộ 7 (`processed-produce`), Bộ 8 (`processed-animal-and-agri-food`), Bộ 9 (`liquid-condiments`), Bộ 10 (`other-condiments`), Bộ 11 (`tea`), Bộ 12 (`herbal-tea`), Bộ 13 (`coffee-cocoa`): **tất cả 12/12 bộ đạt đúng 5 trang A4 ở cả hai chế độ** (`usedStaticConfig: true`, `assertPdfmeTextFits` PASS, ánh xạ 100% mã tiêu chí và phương án từ `criteria-sets-02-13.json`).
- Kiểm chứng đã chạy sau chỉnh sửa cuối:
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm typecheck` (`@ocop/web` + `@ocop/api`): PASS.
  - `pnpm build` (client + SSR + shared + api): PASS.
  - Unit tests (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`): `150/150` PASS (25 suite, gồm `5/5` `criteria-pdfme.test.ts` sinh PDF thật cả Bộ 1 và đủ 12 bộ `2–13` ở chế độ trắng và đã chấm, gồm kiểm thử chọn `opts[1]` mục `3.1` Bộ 7, `opts[0]` mục `6.2.3` Bộ 11, tra cứu alias Bộ 12/13).
  - Browser E2E Edge headless (`print-layout.check.cjs`): PASS (`5` trang Bộ 1, responsive `320–1440 px`, khóa nội dung, chuyển mẫu).
  - Accessibility & density (`ui-a11y-density.check.cjs` trên `vite preview` `:5173`): PASS (`ALL #109 UI A11Y & DENSITY CHECKS PASSED`).
  - SSR & boundary (`catalog-ssr.check.mjs`, `router.check.mjs` 38 route, `built-server.check.mjs`, `home-ssr.check.mjs`, `product-detail-ssr.check.mjs`, `api-boundary.check.mjs`): ALL PASS.
  - Đối chiếu trực quan 200 DPI PNG đặt cạnh PDF gốc: Bộ 2 (`set02_p1_compare_200dpi.png`, `set02_p5_compare_200dpi.png`), Bộ 8 (`set08_p1_compare_200dpi.png`, `set08_p5_compare_200dpi.png`, `set08_eval_p5_200dpi.png`), Bộ 11 (`set11_p4_compare_200dpi.png`), Bộ 12 (`set12_p1_compare_200dpi.png`), Bộ 13 (`set13_p4_compare_200dpi.png`, `set13_p5_compare_200dpi.png`, `set13_eval_p5_200dpi.png`).
- Chưa xác minh: bộ kiểm thử PostgreSQL (`test:db`) không chạy do `DATABASE_URL` đang trỏ tunnel cloud `127.0.0.1:15432`; in giấy thật trên máy in A4 vật lý; kiểm tra cửa sổ desktop trực tiếp bằng `agent-desktop` không chạy trong shell nền.

## 2026-12-07 — Ticket #140: Engine phiếu tiêu chí A4 hai cột, đầu phiếu đủ 5 dòng, lối in mẫu trắng cho Người dùng và Bộ 1

- Phạm vi:
  - Hợp đồng & Backend (`packages/shared/src/index.ts`, `apps/be`): mở rộng tương thích ngược `EvaluationPrintData` (`categoryId`, `phone`, `contactAddress`, `provinceName`, `localityName`, `localityCode`, `assessmentYear` từ snapshot hoặc `formData` không làm sai lệch phiếu lịch sử) và `BlankCriteriaPrintData` (`product?`); bổ sung `GET /api/my/products/:id/criteria/print-data` (`@UserKinds(USER_KIND.REGISTRANT)`, chỉ đọc hồ sơ sở hữu) và `GET /api/admin/products/:id/criteria/print-data` (`@Permissions()` + `@PermissionsAny(ADMIN_VIEW, PRODUCT_WRITE_ON_BEHALF)`), không truy vấn hay lộ phiếu chấm/điểm/giám khảo.
  - Engine & Frontend (`apps/web`): xây `apps/web/src/lib/criteria-pdfme.ts` (bảng hai cột `210 × 297 mm` vector Times New Roman, viền đơn `0,12 mm`, cột ô vuông vector `rectangle` thẳng hàng dọc + dấu tích `CHECKMARK_SVG` đặt đúng tâm ô, công thức mã số `<T>-<X>-<STT 6 chữ số>-<Năm>` dùng danh mục 34 tỉnh QĐ 19/2025/QĐ-TTg và bỏ tiền tố `XP`, khử tiêu chí mồ côi đáy trang, ghi chú/ý kiến nối trang, chữ ký Giám khảo giữ trống ngày ký, nhãn `BẢN NHÁP`, giữ trống `!inScope`, chế độ dựng bảng hai cột động cho bộ tùy biến/chưa cấu hình/phiếu lịch sử không khớp kèm cảnh báo); nạp cấu hình tĩnh Bộ 1 (`apps/web/src/lib/criteria-sets/set-01-fresh-produce.ts`) từ trang PDF 19–23 kèm hàng `Yêu cầu:`/`Ghi chú:`, câu loại hồ sơ và hàng phụ `2.4`; tích hợp `CriteriaPdfmeEditor.tsx`, `OcopPrintSheets.tsx`, route `/_app/print/products/$id/criteria`, mục `Phiếu tiêu chí trắng` trên `RegistrationPrintMenu` & `RegistrationFormSwitcher`, badge điểm thực đạt trên toolbar và tùy chọn phụ lục tóm tắt tắt mặc định.
- Kiểm chứng đã chạy sau chỉnh sửa cuối:
  - `pnpm --filter @ocop/api lint:check` & `pnpm --filter @ocop/api test -- --runInBand`: `46/46` suite (`371/371` test) PASS, gồm test phân quyền controller/service cho lối `/criteria/print-data` và bảo toàn snapshot lịch sử trong `print-data.spec.ts` / `print-data.service.spec.ts`.
  - `pnpm typecheck` (`@ocop/web` + `@ocop/api`): PASS.
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm build` (client + SSR + shared + api): PASS.
  - Unit tests (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`): `149/149` PASS (25 suite, gồm `4/4` `criteria-pdfme.test.ts` sinh PDF thật Bộ 1: 5 trang A4, `0` ảnh raster, 104 ô vuông, 29 SVG đúng tâm, công thức `01-00004-000123-2026`, `BẢN NHÁP`, `!inScope`, ghi chú dài nối trang, fallback lịch sử và bộ tùy biến).
  - Browser E2E Edge headless (`print-layout.check.cjs`): PASS — mở từ menu `In hồ sơ` -> `Phiếu tiêu chí trắng`, chuyển nhanh sang `Mẫu số 01`, `/print/criteria-sets/cs-fresh-produce` (`(T)-(X)-(STT)-20`), `/print/evaluations/eval-set-1` (điểm `100/100`, phụ lục tóm tắt tắt mặc định -> bật thành 6 trang, sửa tọa độ đồng bộ cặp ô tiêu chí–thang điểm, responsive `320–1440 px`), xuất `set01-evaluation.pdf` (`5` trang, `595.28 × 841.89 pt`, `0` ảnh raster).
  - Accessibility & density (`ui-a11y-density.check.cjs` trên `vite preview`): PASS (`ALL #109 UI A11Y & DENSITY CHECKS PASSED`).
  - SSR & boundary (`catalog-ssr.check.mjs`, `router.check.mjs` 38 route, `built-server.check.mjs`, `home-ssr.check.mjs`, `product-detail-ssr.check.mjs`, `api-boundary.check.mjs`): ALL PASS (gồm SSR `BlankCriteriaPrintSheet` & `EvaluationPrintSheet`).
  - Đối chiếu trực quan 200 DPI PNG đặt cạnh trang PDF 19–23 (`SHA-256: 356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`): `scratch/ref_pages/set01_p1_compare_200dpi.png` đến `set01_p5_compare_200dpi.png` và `set01_browser_p1_200dpi.png`, `set01_browser_p5_200dpi.png`.
- Chưa xác minh: bộ kiểm thử PostgreSQL (`test:db`) không chạy do `DATABASE_URL` đang trỏ tunnel cloud `127.0.0.1:15432`; in giấy thật trên máy in A4 vật lý; mở cửa sổ mới qua `agent-desktop` bị `AMBIGUOUS_TARGET` do trình duyệt đã chạy trên desktop.

## 2026-12-07 — Ticket #139: In Mẫu số 02 (Báo cáo tự đánh giá về sản phẩm — 4 trang A4)

- Phạm vi: thêm builder `apps/web/src/lib/mau-02-pdfme.ts` dựng Mẫu số 02 đúng 4 trang A4 (`210 × 297 mm`) bằng vector và chữ Times New Roman (0 ảnh raster), dùng `CHECKMARK_SVG` trong ô `Đánh dấu (✓)`, 11 ô vuông vector trống cho các lựa chọn `a–d`, bảng hướng dẫn tài liệu minh chứng 15 dòng 3 cột (`TT`, `Nội dung`, `Yêu cầu`) viền đơn `0,12 mm` lặp header ở trang 3, lưu ý đánh giá lại và khối chữ ký đại diện cơ sở căn giữa nửa phải trang 4; tích hợp lựa chọn `mau-02` vào `consts.ts`, `RegistrationPrintMenu.tsx`, `RegistrationPdfmeEditor.tsx` (`Mau02PrintSheet`), `OcopPrintSheets.tsx` và `PrintPreviewPages.tsx`; mở rộng `pdfme-a4.ts`, `A4PdfmeEditor.tsx`, `mau-02-pdfme.test.ts`, `print-layout.check.cjs` và `catalog-ssr.check.mjs`.
- Trường dữ liệu & xử lý mô tả dài: tự điền in đậm tên chủ thể, địa chỉ, điện thoại, email, họ tên đại diện pháp luật và tên sản phẩm; giữ trống dòng chấm ở các trường hệ thống chưa thu thập; mục 7 chèn `product.description` ngay tại trang 1 nếu vừa vùng an toàn, và chuyển sang trang tiếp nối sau trang 4 kèm `(Mô tả chi tiết xem trang tiếp nối)` khi mô tả vượt vùng an toàn (kiểm thử lên tới `10.000` ký tự xuất 8 trang không tràn/mất chữ).
- Kiểm chứng đã chạy sau chỉnh sửa cuối:
  - `pnpm typecheck` (`@ocop/web` + `@ocop/api`): PASS.
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm build` (client + SSR + api): PASS.
  - Unit tests (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`): 145/145 PASS (25 suite, gồm `3/3` trong `mau-02-pdfme.test.ts`).
  - Browser E2E Edge headless (`print-layout.check.cjs`): PASS — xuất `mau-02.pdf` 4 trang và `mau-02-long-desc.pdf` 8 trang (`595.28 × 841.89 pt`, 0 ảnh raster), xác nhận khóa nội dung, chuyển nhanh mẫu trên toolbar và responsive `320–1440 px`.
  - Accessibility & density (`ui-a11y-density.check.cjs` trên `vite preview`): PASS (`ALL #109 UI A11Y & DENSITY CHECKS PASSED`).
  - SSR & boundary (`catalog-ssr.check.mjs`, `router.check.mjs`, `built-server.check.mjs`, `home-ssr.check.mjs`, `product-detail-ssr.check.mjs`, `api-boundary.check.mjs`): ALL PASS (gồm SSR `Mau02PrintSheet`).
  - Đối chiếu trực quan 200 DPI PNG đặt cạnh trang 151–154 PDF nguồn (`SHA-256: 356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`): `scratch/ref_pages/mau02_p1_compare_200dpi.png` đến `mau02_p4_compare_200dpi.png` và `mau02_long_p1_200dpi.png`, `mau02_long_p5_200dpi.png`.
- Chưa xác minh: in giấy thật trên máy in A4 vật lý; kiểm tra cửa sổ desktop trực tiếp bằng `agent-desktop` không khởi chạy thêm Edge/Chrome mới được do trình duyệt đã có tiến trình chạy nền (`AMBIGUOUS_TARGET`) và shell nền không mở cửa sổ lên desktop tương tác (đã kiểm tra đầy đủ qua Edge headless thật).

## 2026-12-07 — Ticket #138: Khung A4 dùng chung, menu chọn mẫu và in Mẫu số 03

- Phạm vi: tách `pdfme-a4.ts` và `A4PdfmeEditor.tsx` từ luồng Mẫu số 01 (giữ nguyên toàn bộ hành vi và test Mẫu số 01); thêm `RegistrationPrintMenu` (`In hồ sơ`) ở `MyProductDetailPage` và `AdminProductDetailPage`; thêm tham số URL `form` (`mau-01` / `mau-03`, mặc định `mau-01`), bộ chuyển nhanh `RegistrationFormSwitcher` trên thanh công cụ in và builder `mau-03-pdfme.ts` (1 trang A4 vector Times New Roman, bỏ số trang `"8"`, sửa thiếu `(` ở mục II.4, khử lặp tiền tố `Xã`/`Phường`/`Đặc khu`/`Tỉnh`/`Thành phố`, co giãn dữ liệu dài không chồng/cắt chữ, giữ trống dòng chấm ở các trường chưa thu thập).
- Sửa baseline trước khi làm việc mới: cập nhật assertion `Nội dung đã khóa` (`readonly`) trong `apps/web/test/print-layout.check.cjs` khớp đặc tả `#137`/`#138` đã duyệt và đồng bộ di chuyển nhóm `registration_*` khi chỉnh tọa độ/chuyển trang trên Inspector trong `RegistrationPdfmeEditor.tsx`.
- Kiểm chứng đã chạy sau chỉnh sửa cuối:
  - `pnpm typecheck` (web + api): PASS.
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm build` (client + SSR + shared + api): PASS.
  - Unit tests (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`): 142/142 PASS (gồm 9 test `registration-pdfme.test.ts` và 4 test `mau-03-pdfme.test.ts`).
  - Browser E2E Edge headless (`print-layout.check.cjs`): PASS cả Mẫu số 01 và Mẫu số 03 (menu `In hồ sơ` trên `/my/products/:id` và `/admin/registrations/:id`, chuyển nhanh mẫu trên thanh công cụ, khóa nội dung, chỉnh vị trí và xuất PDF A4 `mau-03.pdf` 1 trang, 0 ảnh raster, `595.28 × 841.89 pt`, responsive 320–1440 px).
  - Accessibility & density (`ui-a11y-density.check.cjs`): ALL PASS (bao gồm vùng chạm `>= 44×44 px` tại `/my/products/:id`).
  - SSR & boundary (`built-server.check.mjs`, `home-ssr.check.mjs`, `product-detail-ssr.check.mjs`, `api-boundary.check.mjs`, `catalog-ssr.check.mjs`, `router.check.mjs`): ALL PASS (có SSR `Mau03PrintSheet`).
  - Đối chiếu trực quan 200 DPI PNG đặt cạnh trang 155 PDF nguồn (SHA-256 `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`): `scratch/ref_pages/mau03_blank_compare_200dpi.png`, `scratch/ref_pages/mau03_filled_compare_200dpi.png`, `scratch/ref_pages/mau03_browser_compare_200dpi.png` — xác nhận nhúng đủ Times New Roman Regular/Bold/Italic, căn giữa/lề/dọc, dấu tiếng Việt và sửa ngoặc II.4.
- Chưa xác minh: in giấy thật trên máy in A4 vật lý (chưa có máy in vật lý trong môi trường kiểm thử); kiểm tra cửa sổ desktop chạy thực tế bằng `agent-desktop` không khởi chạy thêm cửa sổ Edge/Chrome mới được do trình duyệt đã có tiến trình chạy nền (`AMBIGUOUS_TARGET`) và shell nền không mở cửa sổ lên desktop tương tác (đã kiểm tra đầy đủ qua Edge headless thật).

## 2026-12-07 — Icon thao tác trên ba trang quản trị đã tách

- Phạm vi: sửa trực tiếp workspace `D:\project\chamdiemocop`; thay nút Sửa của `/admin/users`, `/admin/roles`, `/admin/units` bằng `EditIconButton`, nút Xóa vai trò tùy biến bằng `DeleteIconButton` có sẵn. Giữ các thay đổi tách route, handler, điều kiện vai trò hệ thống và xác nhận xóa; giữ biến thể `destructive-outline` cho Xóa.
- Baseline TypeScript web PASS. Sau sửa: TypeScript web, Prettier ba tệp nguồn, API boundary, build client/SSR và diff check ba tệp đều PASS. Build trong môi trường hạn chế không đọc được dependency native Tailwind; chạy lại với quyền đọc đầy đủ đã PASS.
- Kiểm tra Edge/API fixture trên đúng ba route ở 375px và 1440px: PASS icon, nhãn truy cập theo bản ghi, tooltip, Enter mở form Sửa và nút Xóa mở hộp thoại xác nhận. Không có lỗi JavaScript hoặc request ghi dữ liệu. Đã xem ảnh render desktop/mobile; ảnh `current-icons-<route>-<width>.png` lưu trong thư mục visualizations của chat.
- Chưa kiểm tra API/DB thật, trình đọc màn hình hoặc thiết bị cảm ứng vật lý. Các thay đổi giao diện khác có sẵn được giữ nguyên; không sửa component icon dùng chung, test hay route.

## 2026-12-06 — Sửa ba kiểm tra web (chờ xác nhận nội dung A4)

- `catalog-ssr.check.mjs`: thêm router thật dùng memory history vào fixture RegistrationPrintSheet vì PrintPageToolbar có Link; giữ các assertion. Frontend Developer chạy riêng hai lần: exit 0, PASS.
- `product-category-picker.check.cjs`: cập nhật kiểm tra theo hành vi 36px hiển thị/44px hit area đã được duyệt, bổ sung chạm mép ô nhập. PASS ở 1440/2560/375px.
- `print-layout.check.cjs`: lỗi tải module có 504 Outdated Optimize Dep khi dùng các Vite server chung bộ nhớ đệm. Thử Vite cache riêng đã vào được editor, qua bước tải font lỗi/thử lại và xuất PDF; gặp mâu thuẫn tiếp theo ở assertion `Nội dung khối` phải cho sửa, trong khi mã giao diện có `Nội dung đã khóa` readonly. Đã bổ sung chế độ tự chạy Vite với cache riêng và prebundle PDF dependencies; chưa chạy toàn bộ qua chế độ mới vì đang chờ người dùng xác nhận nội dung khóa hay cho sửa.
- Format nguồn và typecheck PASS. Chưa kết luận hoàn tất kiểm tra in; không tự sửa kỳ vọng kiểm tra nội dung khi chưa được xác nhận.

## 2026-12-06 — Kiểm tra lại toàn bộ web

- Định dạng `data-table.tsx` đã đạt trước khi bắt đầu; không ghi đè thay đổi có sẵn. `pnpm --filter @ocop/web format:check`: PASS; typecheck và build client + SSR: PASS; kiểm thử unit web và `dev-cloud`: 136/136 PASS.
- Kiểm tra API boundary/integration, built server, home SSR, product-detail SSR, proxy, router và SEO: PASS. Browser fixture: báo cáo 390/1440, phân trang và vùng chạm/focus: PASS.
- Ba kiểm tra chưa đạt: `catalog-ssr.check.mjs` lỗi `useRouter must be used inside a <RouterProvider>` khi kiểm tra render; `product-category-picker.check.cjs` vẫn kỳ vọng 44px trên desktop trong khi điều khiển hiện cao 36px; `print-layout.check.cjs` đợi `.registration-pdfme-root` quá 30 giây, kể cả khi chạy riêng. Giữ nguyên các kiểm tra và mã ngoài phạm vi yêu cầu định dạng; chưa xác định nguyên nhân bản in.
- Lưu ý: một lần chạy đồng thời các kiểm tra SSR báo cổng WebSocket 24678 đã sử dụng, nhưng các kiểm tra tương ứng vẫn PASS. Các kiểm tra browser dùng API fixture, không kiểm chứng dịch vụ thật.

## 2026-12-06 — Hoàn thiện kiểm tra báo cáo thống kê

- Nguyên nhân trang thử nghiệm trắng: route giả `**/api/**` chặn nhầm tệp mã `/src/api/`, trả JSON thay cho JavaScript. Đã giới hạn route giả theo đường dẫn bắt đầu `/api/`.
- Báo cáo: cột đầu giữ cố định khi cuộn ngang, vùng cuộn nhận bàn phím; giải thích mẫu số tỷ lệ đạt theo kết quả hợp lệ; báo thay đổi bộ lọc và đếm bộ lọc khác; thu gọn thông tin thời điểm, sửa khoảng trống tiêu đề trên mobile và cho nhãn menu dài xuống dòng.
- Sửa bản in báo cáo riêng: A4 ngang, bảng vừa trang và không bị vùng cuộn cắt. PDF fixture của cả hai loại: mỗi tệp một trang 843×596 pt, trích xuất được nội dung cột cuối. Không thay đổi cách tính hay dữ liệu nghiệp vụ.
- Kiểm chứng: `admin-reports-layout.check.cjs` PASS ở 390/1440px (cuộn phím, cột cố định, áp dụng năm, hai loại báo cáo, PDF ngang); `ui-a11y-density.check.cjs` PASS; `admin-reports-dashboard.test.ts` 7/7 PASS; `pnpm --filter @ocop/web typecheck` PASS; `pnpm --filter @ocop/web build` PASS client + SSR; Prettier cho các tệp đã sửa PASS. Đã xem ảnh giao diện mobile và desktop với API fixture, không phải API thật.
- Hạn chế: `pnpm --filter @ocop/web format:check` hiện FAIL do `src/components/ui/data-table.tsx` có thay đổi đang thực hiện ngoài phần việc này; giữ nguyên tệp đó. Chưa thử in máy vật lý hoặc dữ liệu API thật.

## 2026-12-06 — Vùng chạm và cải thiện báo cáo thống kê (chưa hoàn tất)

- Vùng chạm: bổ sung vùng trong suốt để điều khiển hiển thị cao 36px có vùng tương tác 44px trên thiết bị cảm ứng; cập nhật kỳ vọng chiều cao desktop, thêm kiểm tra chạm mép ô tìm kiếm. `ui-a11y-density.check.cjs`: PASS tất cả màn hình, focus và tương phản với Edge headless.
- Báo cáo: đã thêm hướng dẫn cuộn và cột đầu cố định, giải thích mẫu số tỷ lệ đạt theo `reporting.ts`, trạng thái áp dụng bộ lọc và số bộ lọc khác. Chưa xác minh trực quan hoặc hành vi bản in.
- Kiểm tra mới `admin-reports-layout.check.cjs` thất bại ba lần: không thấy `Tổng đã đăng ký trong kỳ`; đã thử bổ sung vai trò fixture và ghi nội dung trang; URL đúng nhưng body chỉ còn `Bỏ qua điều hướng`. Giả thuyết: dữ liệu API fixture chưa đầy đủ hoặc lỗi render; chưa xác định nguyên nhân. Dừng theo quy tắc ba lần, không kết luận trang đã hoạt động.
- `pnpm --filter @ocop/web typecheck` PASS sau sửa phần báo cáo; chưa chạy format/build đầy đủ sau thay đổi cuối. Tiếp theo: xác định lỗi render bằng console/pageerror và dữ liệu fixture, sau đó kiểm tra bảng bằng bàn phím, hai loại báo cáo, in và responsive.

## 2026-12-06 — Đã đăng đặc tả #131 và bốn ticket #132–#135

- Người dùng đã duyệt lớp kiểm thử trình duyệt/API fixture, bốn ticket độc lập và không có phụ thuộc giữa chúng; yêu cầu thử lại GitHub và đăng.
- CLI vẫn lỗi TLS sau ba cách thử (mặc định, tắt HTTP/2, TLS tương thích); HTTPS hệ thống phản hồi 200. Dùng kết nối GitHub trong ứng dụng làm phương án dự phòng, không đổi cấu hình GitHub của người dùng. Đã xác minh đúng repo, nhãn `ready-for-agent`, danh sách issue mở và nội dung/bình luận #49/#109; không có ticket mở trùng bốn phần việc. #49/#109 đã đóng nên không gắn làm blocker đang mở.
- Đã tạo [đặc tả #131](https://github.com/tuyennd99/cham-diem-ocop/issues/131) trước, rồi [#132 — heading/toolbar](https://github.com/tuyennd99/cham-diem-ocop/issues/132), [#133 — cuộn/sort bàn phím](https://github.com/tuyennd99/cham-diem-ocop/issues/133), [#134 — vai trò/quyền/trạng thái](https://github.com/tuyennd99/cham-diem-ocop/issues/134), [#135 — menu/token](https://github.com/tuyennd99/cham-diem-ocop/issues/135). Cả năm nhãn `ready-for-agent`, trạng thái mở.
- Kiểm chứng đọc lại: cả năm body khớp nội dung gửi sau chuẩn hóa xuống dòng; tiêu đề/nhãn/trạng thái đúng. Mỗi ticket con có `Part of #131` và liên kết Parent. Endpoint dependency native `blocked_by` của #132–#135 đều trả mảng rỗng. Không sửa/đóng issue cha sau khi tạo.
- Giới hạn: chưa tạo quan hệ cha–con native do connector không có thao tác đó và CLI lỗi TLS; đã dùng liên kết nội dung dự phòng theo quy ước repo. Không coi đó là quan hệ native.
- Đã cập nhật đặc tả/bản chia ticket địa phương và bốn bản ticket; bằng chứng cấu trúc tại `docs/verification/2026-12-06-admin-users-issue-publication.json`. Không sửa mã sản phẩm hoặc test, không triển khai UI. Baseline density phải được xác định trước lúc nhận ticket như đã duyệt; không tự tạo ticket trùng.
- Bước tiếp theo: triển khai từng ticket khi được giao; có thể bổ sung quan hệ native sau khi công cụ phù hợp hoạt động. Không còn bước đăng issue nào chưa thực hiện.

## 2026-12-06 — Đặc tả và dự thảo ticket cải thiện Người dùng, Vai trò, Đơn vị

- Đã viết đặc tả theo yêu cầu trước khi chia ticket: `docs/superpowers/specs/2026-12-06-admin-users-ui-refinement-spec.md`; bản chia và quy tắc đăng: `docs/superpowers/plans/2026-12-06-admin-users-ui-refinement-tickets.md`.
- Bốn ticket dự thảo, mỗi ticket một file trong `.scratch/admin-users-ui-refinement/issues/`: heading/toolbar mobile (F1/F9); cuộn và sort bằng bàn phím (F2/F3); vai trò/quyền/trạng thái dễ đọc (F4/F5); menu và token khung/tab (F6/F8). F7 phối hợp công việc density hiện có, không tự tạo việc trùng hoặc thay đổi kỳ vọng test. Các ticket không có blocker chức năng giữa nhau; điều kiện baseline dự án áp dụng trước triển khai.
- Lớp kiểm thử đề xuất: trình duyệt chạy router/component thật và API fixture tái sử dụng; kiểm tra quan sát/thao tác, không assert cấu trúc CSS. Chưa thêm test DB hoặc thay đổi UI/API/quyền. `pnpm --filter @ocop/web typecheck` chạy đầu phiên: exit 0, output `$ tsc --noEmit`.
- Chờ người dùng xác nhận lớp kiểm thử, mức chia bốn ticket và quan hệ phụ thuộc theo hai skill được gọi. Chưa đăng đặc tả/issue con hoặc gắn nhãn trên GitHub.
- Trở ngại: ba lượt đọc GitHub bằng `gh` thất bại (proxy từ chối kết nối; hai lượt TLS handshake timeout, kể cả thử bỏ proxy ở tiến trình lệnh); đã dừng lặp cách này. Remote local đúng `tuyennd99/cham-diem-ocop`, nhưng chưa đọc được issue/bình luận/nhãn hiện hành hoặc `gh repo view`; cần xác minh trước đăng để tránh trùng.
- Bước tiếp theo: sau khi bản chia được duyệt và kết nối hoạt động, đọc ticket liên quan, đăng spec cha rồi bốn ticket con nhãn `ready-for-agent`, tạo quan hệ native, đọc lại xác minh và ghi URL thật. Không sửa/đóng issue cha hoặc tự bắt đầu triển khai.

## 2026-12-06 — Audit UI Người dùng, Vai trò và Đơn vị

- Phạm vi chỉ đánh giá ba tab `/admin/users`, đối chiếu ảnh người dùng, thiết kế hiện có và các thành phần bảng/điều hướng dùng chung. Không đổi mã sản phẩm, kỳ vọng test, quyền hoặc dữ liệu thật.
- Kết quả: 9 phát hiện (0 P0, 3 P1, 5 P2, 1 P3). Ba lỗi lớn: `flex-basis: 280px` thành chiều cao khi heading chuyển cột trên mobile; focus nằm ngoài lớp cuộn thật của bảng; thiếu `aria-sort` sau thao tác sắp xếp.
- Bằng chứng: `pnpm --filter @ocop/web typecheck` exit 0 (`$ tsc --noEmit`); Impeccable context exit 0; detector trên 6 tệp trọng tâm exit 0 (`[]`). Edge headless 157.0.4341.60 với API fixture: 15 tổ hợp (3 tab × 320/375/414/768/1648px), không tràn ngang toàn trang, không pageerror. Tại 320px, focus region ngoài không cuộn; thử focus lớp `.table-wrap` thì ArrowRight cuộn 40px ở cả ba tab. Không dùng fixture làm bằng chứng API thật.
- Báo cáo, số đo, ảnh và runner: `docs/verification/2026-12-06-admin-users-ui-audit.md`, thư mục `docs/verification/admin-users-audit-2026-12-06/`.
- Chưa kiểm tra: contrast toàn bộ trạng thái, NVDA/VoiceOver, zoom, cảm ứng thật, dialog tạo/sửa, hiệu năng dữ liệu lớn, API thật và full pipeline. Baseline vùng chạm 44px đang đỏ theo công việc density ghi bên dưới; giữ nguyên để công việc đó xử lý, không sửa/nới test trong audit.
- Bước tiếp theo: sửa ba P1, kiểm tra các trang cùng dùng DataTable/Table; sau đó thu gọn quyền và trạng thái, thống nhất nhãn menu/toolbar. Chưa thực hiện sửa UI.

## 2026-12-06 — Thu gọn điều khiển biểu mẫu (đang làm)

- Đã điều chỉnh chiều cao cơ bản của nút, ô nhập, select, combobox và chọn ngày về `2.25rem`; ô nhập nhiều dòng giữ kích thước riêng.
- Kiểm tra ban đầu: `pnpm --filter @ocop/web format:check`, `pnpm --filter @ocop/web typecheck` và `ui-a11y-density.check.cjs` đều đạt. Sau thay đổi, format và typecheck đạt; kiểm tra giao diện thất bại do vẫn yêu cầu vùng chạm tối thiểu 44px.
- Chưa hoàn tất: đối chiếu toàn bộ biến thể và màn hình cảm ứng, cập nhật kiểm tra đúng hành vi mới nhưng giữ kiểm tra truy cập cho phần ngoài phạm vi; kiểm tra lại trực quan và chạy lại các lệnh.

## 2026-12-06 — Hoàn thiện xem trước và xuất PDF Phiếu đăng ký Mẫu 01 (A4) bằng pdfme

- Đã hoàn tất thay thế dấu chọn `✔` bằng SVG vector (`type: 'svg'`, `readOnly: true`, bọc `mode: 'viewer'` trong Designer, 0 `/Image` trong PDF 2 trang mặc định) và gỡ hoàn toàn `seguisym.ttf` / `Segoe UI Symbol` khỏi backend, frontend và `.env.example`.
- Đã sửa điền nhãn `"2. Tên sản phẩm:"` (không cắt tại dấu `.`), nới vùng đo `"của tỉnh ... năm ..."` (`115 mm` / `35 mm`) để cả 34 tỉnh/TP nằm trên 1 dòng, nâng `classification_continuation` lên `y = 145.6` mm hết chồng Mục 4 (`y = 153.0`), chuẩn hóa `\r\n` trong `wrap()`, và bổ sung `groupName` / `subGroupName` vào `RegistrationSnapshotV2` (kèm fallback cho snapshot v2 cũ giữ nguyên `category.name` lúc nộp).
- Editor A4: tách vòng đời nạp `FontFace` khỏi bật/tắt phụ lục để giữ nguyên chỉnh sửa trang 1–2 (`mergeRegistrationAppendices`), di chuyển đồng bộ cả nhóm 8 khối `registration_*` trên Inspector, sửa input số không kẹt khi xóa/đổi giá trị, `key={data.product.id}` và trạng thái lỗi rõ ràng ở `PrintPreviewPages.tsx`.
- Dọn phạm vi: khôi phục symlink Prisma (`pnpm install` + `prisma generate`), xóa `apps/web/public/print-templates/mau-so-01/`, xóa `@page registration-form` chết, thêm `.wasm` vào `apps/web/src/server.ts`.
- Kiểm chứng đã chạy:
  - `pnpm typecheck` (web + be): PASS.
  - `pnpm --filter @ocop/api lint:check`: PASS.
  - `pnpm --filter @ocop/api test -- --runInBand src/controllers/print-fonts.controller.spec.ts src/services/print-fonts.service.spec.ts src/utils/print-data.spec.ts src/utils/registration-snapshot.spec.ts`: 4 suites, 45/45 PASS.
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/registration-pdfme.test.ts apps/web/test/scoring-print.test.ts`: 13/13 PASS (gồm 34/34 tỉnh/TP và 0 `/Image`). Toàn bộ test web (`apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`) do reviewer chạy: 133/133 PASS.
  - `pnpm --filter @ocop/web build`: PASS (client + SSR).
  - `api-boundary.check.mjs`, `router.check.mjs`, `home-ssr.check.mjs`, `product-detail-ssr.check.mjs`, `built-server.check.mjs`: PASS.
  - `node apps/web/test/print-layout.check.cjs` chạy qua Vite dev server + Edge headless (Playwright với route `/api/*` fixture): PASS toàn bộ luồng (tải font, lỗi thiếu font, sửa vị trí giữ nguyên qua bật/tắt phụ lục, di chuyển nhóm Mục 4, ảnh đính kèm, mã hồ sơ nội bộ, thêm trang/đặt lại, `Thành phố Hồ Chí Minh` 2 trang, responsive 320–1440 px, `results.pdf`); đã render PDF ra ảnh PNG và kiểm tra trực quan trang 1–2, dấu `✔` SVG sắc nét.
  - Review độc lập bởi subagent: không có lỗi chặn (lưu ý nhỏ: trang trống thêm bằng "Thêm trang A4" nhưng chưa đặt khối nào sẽ bị lược bỏ nếu sau đó bật/tắt phụ lục; ô input chưa blur vẫn giữ trống nếu không đổi giá trị so với trước).
- Chưa xác minh: in giấy thật trên máy in vật lý; kiểm tra cửa sổ desktop chạy thật bằng `agent-desktop` không có cửa sổ app OCOP đang mở sẵn trên màn hình (chỉ kiểm tra bằng Playwright Edge headless); `catalog-ssr.check.mjs` và `test:db` ngoài phạm vi.

## 2026-12-06 — Tích hợp xem trước đăng ký Mẫu 01 bằng pdfme (đang làm)

- Người dùng xác nhận đổi luồng thật: bấm xem trước phiếu đăng ký phải
  mở mẫu A4 vector/cài đặt bố cục của pdfme, tự điền dữ liệu hồ sơ;
  không tiếp tục dùng ảnh scan và lớp chữ đè. Đây là phạm vi mới được
  phép thay màn đăng ký sau các bản thử riêng, không đổi luồng chấm điểm.
- Phạm vi: frontend preview/chỉnh trình bày/xuất PDF Mẫu01, nguồn template
  vector đã kiểm chứng; endpoint font đăng nhập có whitelist và cấu hình
  thư mục font. Dùng print-data/API attachment hiện tại, không ghi ngược
  hồ sơ, không seed/migration/đổi dữ liệu hay các màn in khác.
- Hoàn tất: cả các đường OWNER/ADMIN dùng cùng Designer A4, thông tin
  hồ sơ/snapshot đúng, chữ không lệch hoặc che nhãn, nội dung khóa;
  PDF theo bố cục đang xem, đủ phụ lục dài/ảnh/tệp/mã tùy chọn; kiểm tra
  type/format/unit/buildSSR và giao diện thật, review độc lập.
- Baseline typecheck web và scoring-print3/3 PASS; format ban đầu đỏ ở
  DraftEvidenceSection.tsx. Đã chạy Prettier đúng tệp, giữ nguyên chỉnh
  sửa nội dung có sẵn; format toàn web PASS rồi mới bắt đầu chức năng.
- Đã đọc template, report/review #127–129; GitHub #126 chưa đọc trực tiếp
  được do proxy mạng local bị từ chối, không thay trạng thái ticket cũ.

## 2026-12-06 — Bố cục mục 2–4 phiếu đăng ký

- Mục 2, 3 và 4 xếp ba cột khi màn hình rộng từ 1600 px; màn hình nhỏ tiếp tục xếp dọc.
- Kiểm tra giao diện thật: tại 1920 px, ba tiêu đề cùng tọa độ y=715.84 px và danh sách phân loại mở bình thường; tại 375 px, các mục xếp dọc, không tràn ngang.
- `pnpm --filter @ocop/web format:check` và `pnpm --filter @ocop/web typecheck`: PASS. Kiểm thử `product-draft-editor.test.ts` và `product-submit-validation.test.ts` với `--test-isolation=none`: 8/8 PASS.

## 2026-12-06 — Giới hạn chiều cao danh sách phân loại

- Danh sách chọn phân loại giới hạn tối đa 400 px và theo không gian màn hình; danh sách dài cuộn bên trong.
- Kiểm tra trên phiếu thật khi danh sách mở phía trên: chiều cao và vùng nhìn 400 px, nội dung 824 px, cuộn được đến vị trí 424 px.
- `pnpm --filter @ocop/web format:check` và `pnpm --filter @ocop/web typecheck`: PASS. Test `product-category-picker.check.cjs` với fixture dài: PASS tại 1440×900, 2560×900 và 375×500; kiểm tra chiều cao, cuộn chọn mục cuối, tìm kiếm, bàn phím và Escape. Trước khi sửa test chiều cao thất bại tại 1440 px. Fixture không xác minh tích hợp API.

## 2026-12-06 — Thống nhất chiều cao trường nhập và chọn

- Các trường nhập/chọn một dòng và nút mặc định dùng 44 px trên toàn giao diện; các nút nhỏ hoặc biểu tượng giữ kích thước riêng, trường nhiều lựa chọn có thể tăng chiều cao khi xuống dòng.
- `pnpm --filter @ocop/web format:check` và `pnpm --filter @ocop/web typecheck`: PASS. Bộ test frontend với `--test-isolation=none`: 123/123 PASS.
- `node apps/web/test/product-category-picker.check.cjs`, với `NODE_PATH` trỏ tới Playwright có sẵn và `UI_CHECK_URL=http://localhost:5173`: PASS tại 1440, 2560, 375 px; đo Input, Select, Combobox, DateRangePicker và bộ chọn phân loại trong mật độ compact đều 44 px. Dữ liệu fixture không xác minh tích hợp API.
- `node apps/web/test/ui-a11y-density.check.cjs` với cùng cấu hình: PASS kiểm tra kích thước nút trong dialog, focus, và vùng chạm trên các màn hình dùng dữ liệu fixture. Chạy trình duyệt cần quyền khởi chạy tiến trình ngoài môi trường hạn chế.

## 2026-12-06 — Ticket #130: chọn phân loại hai tầng

- Phạm vi: component Radix mới tại mục 3 của phiếu; giữ `CategoryCombobox` và các màn hình khác. Không thay API, danh mục hay dữ liệu.
- Baseline: `pnpm --filter @ocop/web format:check` và `pnpm --filter @ocop/web typecheck` PASS; bộ test frontend chạy với `--test-isolation=none` đạt 123/123. Cách chạy mặc định bị `spawn EPERM` trong môi trường hiện tại.
- Đã kiểm chứng sau thay đổi: `pnpm --filter @ocop/web format:check` và `pnpm --filter @ocop/web typecheck` PASS; test `category-grouping.test.ts` và `product-editor-categories.test.ts` đạt 5/5 với `--test-isolation=none`.
- `product-category-picker.check.cjs` dùng fixture component: PASS tại 1440, 2560 và 375 px, gồm chọn nhóm, tìm không dấu, chọn bằng bàn phím qua mục đã ngừng sử dụng, giá trị đang chọn, Escape và không tràn ngang. Đây không phải kiểm thử API thật.
- Kiểm tra giao diện thật tại 1440, 2560 và 375 px: mở nhóm, tìm không dấu, chọn Cây cảnh/Rượu trắng/Cà phê và Escape trả focus. Chưa lưu hồ sơ vào cơ sở dữ liệu; chưa xác minh lưu và tải lại thực tế.

## 2026-12-05 — Đã căn sát nguồn và đổi dấu chọn ✔

- Yêu cầu: căn tiếp cỡ chữ, nét bảng, khoảng cách và ngắt trang của bản thử
  Cây cảnh theo PDF gốc; đổi ô đen thành ✔, giữ mọi điểm/lựa chọn/nội dung.
- Phạm vi: chỉ `.scratch/evaluation-a4-editor/` và tài liệu kiểm chứng;
  không sửa seed, dữ liệu thật hoặc luồng in hiện tại. Đo nguồn scan sau
  khử nghiêng để chỉnh tọa độ/nét/font vector, không dùng scan làm nền.
- Tiêu chí hoàn tất: PDF mới và 5 ảnh đối chiếu; 26 dấu ✔ đúng lựa chọn,
  87 phương án và toàn bộ điểm giữ nguyên; A4 không tràn/chồng/cắt chữ,
  số đo gần nguồn hơn bản trước, test/build/đọc PDF và review độc lập.
- Baseline `pnpm --dir .scratch/evaluation-a4-editor test`: 8/8 PASS.
- Đo nguồn độc lập: scan trang vật lý134–138, khử nghiêng khoảng0.16–0.56°,
  lấy mốc mép/cột/đường ngang; 54 mẫu độ rộng chữ gợi ý bảng11pt, tiêu đề
  và phần ký13pt. Đã đặt127hàng đúng mốc đo, tách chú thích1.1/5.2 theo
  nguồn; nét0.12mm chỉ vẽ một lần ở cạnh chung, giữ đủ ô thang điểm trống.
- Giữ nguyên87phương án,26lựa chọn và66điểm (so sánh sâu với bản trước).
  Thay26ôđen bằng✔; riêng glyph✔ nhúng SegoeUISymbol Windows, toàn bộ
  chữ tiêu chí vẫn TimesNewRoman. Đã escape dấu sao để không mất ngưỡng sao.
  Căn lại đầu phiếu11/13pt, ghi chú cuối12pt, ý kiến/chữ ký13pt và khoảng ký.
- Kiểm chứng: `pnpm test`8/8PASS; `node export.check.mjs`PASS; `pnpm build`
  exit0, giữ cảnh báo bundle của dependency. `python verify-export.py`
  PASS PDF5trang HTTP, PDF5trang từ Chrome và bản6trang trước; bản mới đủ
  272ô/khối đúngbbox, A4chính xác,26✔/0■, fontnhúng, khôngảnhscan/chữtràn.
  `python verify-calibration.py`PASS: cạnh dòng bản trước lệch trung bình
  ~3.0/10.0/5.7/4.6mm so mốc nguồn theo4trang; đườngkẻ PDF mới cách mốc đo
  tối đa0.0044mm (độ chính xác tọa độ, không phải độ chính xác scan cong).
- Đã xem5ảnh đối chiếu. Chrome hiển thị✔ bằng font ký hiệu, nội dung khóa,
  xuất5trang thành công; PDF cuối trùng layout baseline đã căn. Không đổi
  luồng in, API/DB, seed hoặc phụ thuộc gốc. Đầu ra:
  `output/cay-canh-can-chinh-check.pdf`,5ảnh `cay-canh-doi-chieu-1..5.png`.
- Báo cáo: `docs/verification/2026-12-05-cay-canh-print-calibration.md`.
  Chưa in giấy thật, không khẳng định trùngpixel nguồn mờ/cong. Agent đã đo
  nguồn độc lập; review diff cuối chưa thực hiện độc lập vì agent dừng do
  hạn mức tài nguyên. Không chạy pipeline toàn monorepo cho bản thử cô lập.

## 2026-12-05 — Đã sửa bản thử theo cấu trúc bảng Cây cảnh

- Người dùng chỉ rõ bản thử không giống nguồn: cần thông tin sản phẩm,
  chủ thể/điện thoại/địa chỉ trước, bảng đầy đủ phương án và thang điểm,
  ý kiến/ngày ký/chữ ký cuối. Bản trước sai khi dùng rau và chỉ in lựa chọn.
- Phạm vi chỉ `.scratch/evaluation-a4-editor/`: đổi fixture sang Cây cảnh,
  dựng bảng có đường kẻ bằng chữ/nét vector; giữ khóa nội dung và lựa chọn,
  vẫn cho chỉnh hình thức/xuất PDF. Không thay seed, điểm thật hoặc luồng in.
- Hoàn tất khi đủ mọi phương án, đầu/cuối theo nguồn, bảng không cắt chữ,
  sửa bố cục/xuất được trên Chrome; có PDF/ảnh, test/build và review độc lập.
- Baseline trước sửa: `pnpm test` 6/6 PASS, 0 fail.
- Đã dựng lại 5 trang theo nguồn in117–121/vật lý134–138: đủ9tiêu chí,
  26mục con,87phương án,125dòng bảng/267ô-khối; A40/B25/C35, tổng100.
  Dữ liệu giả lập66điểm, đủ thông tin đầu, bảng2cột và ý kiến/chữ ký cuối.
  Times New Roman thường/đậm/nghiêng, đường kẻ vector; không nền ảnh scan.
- Kiểm chứng sau sửa: `pnpm test`8/8PASS; `pnpm build`exit0 (giữ cảnh báo
  bundle lớn đã biết); `node export.check.mjs`PASS cả hoán đổi vị trí điểm;
  `python verify-export.py`PASS PDF5trang và PDF6trang chỉnh trên Chrome:
  A4 chính xác, đủ267ô đúngbbox, TNRnhúng, không ảnh scan/chữ ngoài trang.
- Chrome: thêm trang6, chuyển phương án đầu1.1 kèm điểm1, x25→27mm,
  font11.25→11pt, xuấtPDF; reload giữ cả cặp và thay đổi. Đã đặt lại5trang,
  xuất lại và để tab mở cho người dùng. Reviewer độc lập chạycheck/xem5ảnh;
  phát hiện ô điểm có thể đổi vị trí mà giữ nguyên nội dung. Đã khóa quan hệ
  cùngtrang/dòng/chiềucao/tiếpgiáp ở validateTemplate (restore/export);
  reviewer tự chạy8tests+HTTP và xác nhận blockerđãhết.
- Bằng chứng: output/cay-canh-theo-mau-goc.pdf, cay-canh-doi-chieu-1..5.png,
  cay-canh-da-chinh-6-trang.pdf/.json trong thư mục thử. Báo cáo hiện hành:
  `docs/verification/2026-12-05-evaluation-a4-editor-trial.md`.
- Không sửa seed/API/DB/luồng in. Chưa in giấy hoặc nối hồ sơ thật, không
  khẳng định trùng từngpixel với scan. Có khác câu phiên âm seed ở4.1 được
  ghi báo cáo, giữ nguyên dữ liệu tiêu chí hệ thống theo phạm vi yêu cầu.

## 2026-12-05 — Rà soát độ nổi bật tiêu đề màn thử A4

- Xác nhận cảnh báo flat-type-hierarchy có cơ sở: tiêu đề màn hình trước
  19 px, ở màn hẹp còn 16 px bằng chữ thường. Sửa riêng CSS tiêu đề thành
  24 px, màn hẹp 20 px; không sửa nội dung/bố cục phiếu PDF.
- Baseline `pnpm test`: 6/6 PASS; sau sửa `pnpm build`: exit 0, giữ cảnh báo
  bundle lớn đã biết. Chrome xác nhận tiêu đề 24 px/chữ thường 16 px,
  toolbar không tràn ngang (scrollWidth = clientWidth = 1348); đã xem ảnh.
- Không thêm ignore; không còn finding nào được giữ chờ xử lý trong đợt này.

## 2026-12-05 — Hoàn tất bản thử chỉnh bố cục Phiếu chấm cá nhân A4

- Yêu cầu đã chốt: chấm điểm như hiện tại; thử chỉnh bố cục ở bước in,
  giữ nguyên điểm/nội dung tiêu chí, không ghi ngược hồ sơ, chưa thay luồng in.
  Phạm vi thử đầu tiên đổi từ Mẫu 01 sang Phiếu chấm cá nhân A4.
- Đầu ra độc lập: `.scratch/evaluation-a4-editor/`, đang chạy tại
  `http://127.0.0.1:5174/`. Không đổi route, API, DB hoặc dependency gốc.
  Dùng bộ tiêu chí đầu tiên trong seed và dữ liệu giả lập, tổng 54/100 điểm;
  43 khối nội dung, 6 trang A4, Times New Roman nhúng.
- Cho kéo/đổi kích thước khối, cỡ chữ, căn lề, thêm trang và chuyển khối
  giữa trang. Tự lưu bố cục trên trình duyệt, có đặt lại. Nội dung bị khóa;
  xóa/thêm/đổi tiêu chí hoặc điểm bị từ chối. Xuất PDF kiểm tra lại nội dung,
  giới hạn trang, chữ tràn và khối chồng trước khi sinh tệp.
- Kiểm chứng: baseline scoring-print 3/3 PASS; `pnpm test` 6/6 PASS;
  `pnpm build` exit 0 (còn cảnh báo bundle lớn của bản thử);
  audit npm registry 0 lỗ hổng/258 dependencies. `node export.check.mjs`
  PASS tải PDF HTTP đúng byte, chặn sửa nội dung/xóa/chồng/tràn/cross-origin.
  `python verify-export.py` PASS PDF 6 và 7 trang A4 chính xác, đủ 43 khối,
  font Times New Roman nhúng, không ảnh scan hoặc chữ ngoài trang.
- Kiểm tra Chrome thật: kéo khối, sửa cỡ chữ, thêm trang 7, chuyển tiêu đề
  sang trang 7, reload giữ bố cục, Delete bị chặn và xuất PDF. Đã đặt lại
  6 trang và xuất lại để người dùng bắt đầu thử từ bản gốc. Đã xem ảnh render.
  Reviewer độc lập tự chạy test và kiểm tra PDF; hai lỗi phát hiện về
  pdfmeVersion và phép đo chữ đã sửa, không còn lỗi chặn được báo.
- Bằng chứng/hướng dẫn: `docs/verification/2026-12-05-evaluation-a4-editor-trial.md`.
  Chưa tích hợp hồ sơ/phiếu thật, chưa in giấy thật hoặc kiểm tra pipeline
  toàn monorepo. Các tệp app đang dở của phiên khác được giữ nguyên.

## 2026-12-05 — Ý định ban đầu: màn thử Mẫu số 01 (đã thay phạm vi ở mục trên)

- Cập nhật yêu cầu mới nhất: người dùng làm rõ muốn giữ chấm điểm bình
  thường, đến bước in hiển thị trang A4 có phân cách và cho sửa trực tiếp;
  gọi grill-me để chốt thiết kế. Đang làm rõ mẫu thử đầu tiên và ranh giới
  sửa bản in với dữ liệu nghiệp vụ trước khi tiếp tục dựng giao diện.
- Đã cài package thử riêng, có @pdfme/ui 6.2.8 và Vite 8.3.4; chưa viết
  giao diện editor hoặc đổi app/luồng in. Bản thử cổng 5174 chưa chạy.
- Người dùng yêu cầu màn chỉnh trực tiếp bố cục A4 và xuất PDF; đây là
  phạm vi mới sau #126–#129, khác các bản PDF/PNG xem trước đã hoàn thành.
- Mục tiêu: màn Designer độc lập, nạp bản dựng vector hai trang Times New
  Roman đã có, sửa chữ/vị trí/cỡ chữ/nét và xuất đúng trạng thái đang sửa.
  Có bản trắng/dữ liệu kiểm thử, lưu bản chỉnh trên trình duyệt và đặt lại.
- Phạm vi: `.scratch/mau-01-a4-editor/`, chạy localhost cổng riêng 5174;
  không thay route/nút/luồng in hiện tại, không đọc DB/API hồ sơ thật,
  không đổi dependency gốc hoặc các tệp đang dở của phiên khác.
- Kiểm chứng dự kiến: baseline in, kiểm tra chuyển template/khôi phục,
  build/audit, thao tác thật trong trình duyệt (sửa, di chuyển, reload và
  xuất PDF), đọc/render PDF xuất và review độc lập trước bàn giao.
- Baseline: `scoring-print.test.ts`, Node test-isolation=none: 3/3 PASS.
- Đã đối chiếu tài liệu chính thức pdfme: Designer cho sửa template, Form
  cho dữ liệu, Viewer chỉ xem; bổ sung @pdfme/ui 6.2.8 riêng cho lựa chọn
  pdfme người dùng yêu cầu, tiếp tục cùng phiên bản bản thử đã dùng.

## 2026-12-05 — Hoàn tất bản trắng Mẫu số 01 vector (#127)

- Phạm vi: dựng PDF trắng độc lập trong `.scratch/mau-01-clean-vector-preview/`;
  không sửa ứng dụng hoặc luồng in hiện tại.
- Nguồn đúng SHA-256 `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`;
  trang vật lý 149–150 (594×843 và 596×843 pt) được đặt vừa, giữ tỷ lệ và
  căn giữa lên A4.
- Đầu ra: `output/mau-01-vector-trong.pdf`, hai PNG riêng và hai ảnh so sánh
  nguồn/bản trắng cùng tỷ lệ; có ảnh cận cảnh chữ ký, chú thích, hai khối
  tiếp nhận và `REPORT.md`.
- Kiểm chứng: `python .scratch/mau-01-clean-vector-preview/run.py` — exit 0.
  Output: PDF 2 trang A4, số trang in 2–3; Times New Roman regular/bold/italic
  nhúng; metadata/XMP rỗng; 0 ảnh quét, 4 đường kẻ và 3 ô vector rỗng; PNG
  300 DPI (2481×3508); 14 mốc hình học đạt ngưỡng ±2 mm, sai lệch lớn nhất
  0.75 mm. Baseline `scoring-print.test.ts`: 3/3 PASS, 0 fail.
- Đã mở kiểm tra hai trang PNG, cả hai ảnh đối chiếu và cận cảnh; không thấy
  chữ cắt/chồng. Chưa in giấy thật. Bằng chứng và đường dẫn đầu ra đã đăng
  ở #127 trước khi đóng ticket.
- Tiếp theo: chỉ nhận #128 sau khi xác nhận #127 đóng và blocker native bằng 0.

## 2026-12-05 — Hoàn tất dữ liệu kiểm thử Mẫu số 01 (#128)

- Phạm vi: bản điền độc lập trong `.scratch/mau-01-clean-vector-preview/`;
  giữ nguyên luồng in ứng dụng. Chỉ dùng fixture synthetic
  `.scratch/pdfme-mau-01-trial/output/config.json`; không đọc DB/API/hồ sơ thật.
- PDF thường: `output/mau-01-vector-dien-thuong.pdf`, 2 trang A4 (595.28 ×
  841.89 pt), số trang in 2–3; Times New Roman thường/đậm/nghiêng nhúng;
  không ảnh scan, metadata/XMP rỗng. SHA-256 PDF hiện tại sau lần chạy cuối
  của #129: `12C6204CE422A3CA354BDD641573BFF1A75119F4AD9274152093A84B30B2D05D`.
- Bằng chứng ảnh: hai PNG render từ PDF 300 DPI (2481×3508) và hai ảnh
  đối chiếu nguồn/bản điền cùng cỡ, tại `output/`. Đã mở cả 4 ảnh; không thấy
  cắt/chồng chữ, trang 2 giữ nguyên phần tiếp nhận. Trang 1 đánh dấu đúng ô
  “Lần đầu”; phần tiếp nhận, số phiếu, ngày nhận, người tiếp nhận, ký/dấu
  giữ trống.
- Kiểm chứng: `python .scratch/mau-01-clean-vector-preview/run.py --filled`
  — exit 0. Bản trắng #127 đọc lại thành công, 14/14 mốc hình học trong
  ±2 mm; 5 PDF ca kiểm tra được sinh, render và xác minh. Thường, nâng hạng,
  đánh giá lại, không chọn loại, và thiếu địa chỉ/điện thoại/email đều đạt;
  pixel sai khác ngoài vùng dữ liệu là 0 ở cả hai trang và trang 2 giống bản
  trắng. Tên đơn vị và địa chỉ quá dài bị từ chối trước xuất PDF. Sửa lỗi
  chuỗi output ghi nhầm 15 mốc thành đúng 14 và chạy lại toàn lệnh.
- Bằng chứng/báo cáo `REPORT-128.md`, `output/verification-128.json` và tệp
  PDF/PNG được ghi trong bình luận #128 trước khi đóng ticket. Chưa in giấy
  thật; chưa thay luồng in. Tiếp theo chỉ làm #129 khi #128 đóng và blocker
  native của #129 bằng 0.

## 2026-12-05 — Dữ liệu dài và phụ lục Mẫu số 01 (#129)

- Phạm vi vẫn chỉ là bản thử độc lập; không sửa luồng in, ứng dụng, DB/API
  hoặc dữ liệu nghiệp vụ. Dữ liệu lấy từ fixture synthetic, nguồn PDF đúng
  SHA-256 `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`.
- Đầu ra `output/mau-01-vector-dien-dai.pdf`: hai trang chính A4 số in 2–3
  và một trang phụ lục. Tên đơn vị/địa chỉ vượt vùng hiện “Xem phụ lục”;
  phụ lục giữ đủ hai chuỗi tiếng Việt. Bản dài có hash
  `815cdb4f3b8b2b18c88c509d780fc6047d0cd0e868af08f22bd57c4eec20e0db`.
- Kiểm chứng: `python .scratch/mau-01-clean-vector-preview/run.py --final` —
  exit 0. Lệnh chạy lại #127/#128 và kiểm tra bản dài: ba PDF mở được; số
  trang 2/2/3; A4, Times New Roman nhúng, 0 ảnh/metadata; 11 PNG 300 DPI;
  bốn ảnh đối chiếu; hai trang chính bản dài khớp pixel với PDF thường,
  khác ngoài vùng dữ liệu 0 pixel. Chuỗi liền 186 ký tự giữ nguyên sau wrap
  ba dòng; dữ liệu vượt giới hạn một trang phụ lục bị từ chối trước khi xuất.
- Review độc lập bởi agent không tham gia dựng mẫu: tự chạy lại cùng lệnh
  (exit 0), mở 11/11 PNG và ba PDF; kết luận PASS, không phát hiện lỗi chặn.
  Biên bản `REVIEW-129.md`; báo cáo đầu ra `REPORT-129.md` ghi hash nguồn,
  phiên bản công cụ, mốc hình học, lệnh/output và hướng dẫn A4/100%.
- Chưa in giấy thật; tỷ lệ vật lý và lề máy in chưa được xác nhận. Giới hạn
  bản thử: một trang phụ lục, dữ liệu vượt sức chứa bị chặn. Đã bình luận
  bằng chứng (comment #7432163991) trước khi đóng #129; #126 vẫn để mở.

## 2026-12-05 — Đã tạo ticket con #127–#129 và prompt giao việc cho #126

- Người dùng duyệt ba phần và phụ thuộc 1 → 2 → 3, yêu cầu tạo ticket con,
  nhãn ready-for-agent, phụ thuộc đầy đủ và prompt giao việc.
- Đã tạo #127 (mẫu trắng, 8 tiêu chí), #128 (điền dữ liệu, 10 tiêu chí),
  #129 (dữ liệu dài/bàn giao review, 10 tiêu chí); cả ba ready-for-agent.
- Đã gắn sub-issue native của #126 và hai cạnh native: #128 blocked by
  #127; #129 blocked by #128. #127 không có blocker, là phần nhận việc đầu tiên.
- Kiểm chứng: đọc API sub_issues của #126 và blocked_by của từng ticket;
  assert đúng [127,128,129], parent 126, nhãn, 28 tiêu chí và đồ thị
  [[],[127],[128]]: PASS. Đọc lại #126: body/title giữ nguyên, vẫn mở.
- GitHub CLI timeout TLS; tạo issue bằng connector, gắn quan hệ trên giao
  diện GitHub đã đăng nhập, đọc lại API để xác minh; không cần người dùng thao tác.
- Đã cập nhật tài liệu chia việc và tạo prompt:
  `docs/superpowers/plans/2026-12-05-mau-01-clean-vector-preview-execution-prompt.md`.
  Prompt nêu nguồn/hash/font, phạm vi thử riêng, skill PDF/kiểm chứng, thứ tự
  nhận ticket, review độc lập, comment bằng chứng trước đóng và đầu ra cần giao.
- Phiên này chỉ tạo ticket/tài liệu, chưa dựng PDF vector mới, không đổi
  ứng dụng hay luồng in. Không chạy lại test ứng dụng cho thay đổi tài liệu;
  kiểm tra quan hệ GitHub và nội dung tài liệu là bằng chứng của phiên.

## 2026-12-05 — Đề xuất chia ticket cho bản dựng sạch Mẫu số 01

- Theo to-tickets: đã đọc lại toàn bộ #126 và bình luận (không có), quy ước
  tracker/nhãn; tận dụng hiểu biết từ bản thử hiện có, chưa sửa mã.
- Đã soạn ba phần có PDF/PNG và kiểm tra riêng: (1) mẫu trắng hai trang;
  (2) điền dữ liệu thường/trống và loại đăng ký; (3) dữ liệu dài/phụ lục và
  bàn giao có review độc lập. Phụ thuộc trực tiếp: 1 → 2 → 3.
- Bản đề xuất và tiêu chí từng ticket:
  `docs/superpowers/plans/2026-12-05-mau-01-clean-vector-preview-tickets.md`.
- Trạng thái cập nhật: người dùng đã duyệt; ticket đã tạo ở mục phía trên.
  Tại thời điểm soạn đề xuất chưa tạo ticket; chưa dựng PDF mới.
- Kiểm chứng phiên này chỉ gồm đọc lại nguồn yêu cầu và rà bao phủ đặc tả;
  không chạy test ứng dụng vì chỉ thêm tài liệu chia việc, không sửa mã/test.

## 2026-12-05 — Đặc tả dựng lại Mẫu số 01 bằng chữ và nét sắc nét

- Người dùng đã đồng ý phương án dựng mới toàn bộ chữ Times New Roman,
  đường kẻ/dòng chấm/ô chọn; giữ số trang 2–3, nội dung, chú thích và bố cục,
  bỏ nghiêng/nhiễu quét; yêu cầu viết tài liệu trước bằng to-spec.
- Phạm vi phiên: tổng hợp đặc tả và đăng issue; không dựng PDF mới, sửa
  ứng dụng, đổi luồng in hoặc thay tiêu chí của #112/#113 trong phiên này.
- Đã đọc glossary, quy ước tracker/nhãn, đặc tả cũ, thử nghiệm pdfme trước,
  #112/#113 và bình luận #113 (không có); bản chép độc lập hai trang nguồn.
  Không thấy ADR liên quan khác khi tìm trong tài liệu.
- Tài liệu: `docs/superpowers/specs/2026-12-05-mau-01-clean-vector-preview-spec.md`.
  Đã đăng [#126](https://github.com/tuyennd99/cham-diem-ocop/issues/126),
  nhãn `ready-for-agent`, liên hệ #112/#113 bằng liên kết; không đổi các ticket cũ.
- Đặc tả có 7 mục theo mẫu, 35 user story; một điểm kiểm chứng là PDF xuất
  thực tế và PNG render. Bao gồm A4/font nhúng/chữ vector, nguyên văn, hình
  học, bản trắng/điền, ô trống/dữ liệu dài và ảnh đối chiếu đủ hai trang.
- Baseline: Node `scoring-print.test.ts` với test-isolation=none: 3/3 PASS,
  0 fail. Đây không phải nghiệm thu bản dựng mới. Phiên chỉ sửa tài liệu.
- GitHub CLI bị timeout TLS; đã đọc/đăng bằng connector GitHub thành công.
- Bước tiếp theo của yêu cầu: dựng bản xem trước độc lập theo #126. Chưa có
  PDF vector mới, chưa xác minh in giấy; luồng in hiện tại giữ nguyên.

## 2026-12-05 — Thử pdfme riêng cho Mẫu số 01, Times New Roman

- Người dùng đã chọn pdfme, đồng ý thử bằng dữ liệu kiểm thử, xuất PDF và
  ảnh đối chiếu riêng trước khi tích hợp; yêu cầu Times New Roman.
- Mục tiêu/phạm vi: lấy hai trang 149–150 của PDF gốc làm nền, dùng hợp đồng
  dữ liệu in hiện có và ánh xạ trường đang có; thử dữ liệu thường, trống và
  dài. Chỉ thêm thử nghiệm trong `.scratch/pdfme-mau-01-trial/` và tài liệu.
- Loại trừ: thay luồng in, sửa ứng dụng/DB, mở rộng các mẫu còn lại hoặc
  đóng ticket #113/#112. Các thay đổi đang dở được giữ nguyên.
- Tiêu chí đạt: xuất được PDF A4 hai trang chính, dữ liệu tiếng Việt dùng
  Times New Roman nhúng, trường trống không tự điền, dữ liệu dài không mất;
  có ảnh từng trang/ảnh đối chiếu và kiểm tra nền không đổi ngoài vùng điền.
- Baseline: `scoring-print.test.ts` chạy bằng Node với test-isolation=none,
  3/3 PASS, 0 fail. Đã đọc bình luận #113 (không có bình luận). Công cụ tạo
  PDF thử không cần chạy DB hoặc hộp thoại in trình duyệt.
- Đã xuất riêng bằng pdfme 6.2.8: dữ liệu thường 2 trang, trống 2 trang,
  dài 3 trang (2 trang chính + phụ lục của 2 trường dài), tất cả A4 chính xác.
- `python trial.py`, `node generate.mjs`, `python trial.py --verify`: PASS.
  Font TimesNewRomanPSMT nhúng; giữ đủ chữ tiếng Việt; không đổi pixel ngoài
  vùng điền trên cả hai trang chính (render 150 DPI, mép cho phép 2 pixel).
  Trang cơ quan quản lý giữ nguyên toàn trang. Đã xem trực quan ảnh đối chiếu.
- Audit package thử: 0 lỗ hổng / 38 dependency. Có lượt kiểm tra độc lập
  nguồn 149–150, đầu ra A4, font, vùng chữ và verifier: PASS.
- Tài liệu/kết quả: `docs/verification/2026-12-05-pdfme-mau-01-trial.md`;
  PDF và ảnh trong `.scratch/pdfme-mau-01-trial/output/` (kết quả cục bộ).
- Bản thử dùng tọa độ căn lại theo nền nguồn và che dấu chấm chỉ sau phần
  chữ điền; không sửa luồng/tọa độ của ứng dụng, không thay dependency gốc.
- Chưa xác minh: in giấy thật, nhiều máy in, dữ liệu tùy ý/phụ lục nhiều
  trang hoặc tích hợp hồ sơ thật. Bước tiếp theo: người dùng xem bản thử.

## 2026-12-05 — Nghiên cứu editor A4 và xử lý mẫu PDF nguồn mở

- Theo yêu cầu mới, đã tìm GitHub/npm sau khi kiểm tra dependency dự án.
- Đối chiếu pdfme, canvas-editor, Paged.js và SuperDoc: tính năng, license,
  mức phổ biến, phiên bản/ngày phát hành npm, repo nguồn và phần còn thiếu.
- Báo cáo: [2026-12-05-a4-editor-options.md](docs/research/2026-12-05-a4-editor-options.md).
- Đề xuất pdfme cho nền PDF cố định và vùng điền; canvas-editor nếu muốn
  soạn cả trang A4; Paged.js chỉ dàn trang HTML. SuperDoc dùng AGPL và có
  engine proprietary, chưa đề xuất cho nguồn PDF scan.
- Đã đọc metadata GitHub và npm ngày 05/12/2026; chưa cài thư viện, tích hợp,
  audit phụ thuộc hoặc kiểm chứng tiếng Việt/bản in giấy. Không thay đổi
  ứng dụng đang được triển khai ở #113 hoặc sửa đặc tả/ticket khác.
- Bước tiếp theo: người dùng chọn hướng/thư viện trước khi thử tích hợp.

## 2026-12-05 — Ticket #113: In Mẫu số 01 (đang thực hiện)

- Mục tiêu: xuất Mẫu số 01 hai trang theo nền PDF nguồn trang 149–150, A4 dọc
  tỷ lệ 100%; điền dữ liệu hồ sơ đúng vị trí.
- Phạm vi: nền mẫu có truy vết, lớp dữ liệu, điều khiển xem trước/in và kiểm tra
  PDF/ảnh cho Mẫu số 01; mở rộng hợp đồng đọc hiện có nếu dữ liệu lịch sử cho phép.
- Không gồm: đổi tiêu chí, điểm, mã hồ sơ, snapshot; seed, migration, xóa dữ liệu,
  triển khai thật, commit, push, merge hoặc đóng #112.
- Hoàn tất khi: bản in chính có đúng hai trang A4, nền và nội dung cố định theo
  nguồn, trường trống không bị tự điền, phụ lục chọn thêm tách riêng, dữ liệu dài
  không mất âm thầm, PDF thực tế và ảnh từng trang được xem đối chiếu, kiểm tra
  liên quan đạt và #113 được bình luận bằng chứng trước khi đóng.
- Nguồn: `26_2026_QD_TTg_Ban_hành_Bộ_tiêu_chí_và_quy_trình_đánh_giá_OCOP.pdf`,
  SHA-256 `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`;
  `pdfinfo` xác nhận 155 trang, khổ 594 × 843 pt. #112/#113 đang mở, không có
  bình luận; #113 không có blocker ban đầu.
- Đã trích trang nguồn 149–150 ở 300 DPI thành nền Mẫu số 01; manifest ghi hash
  PDF nguồn, trang, kích thước, lệnh kết xuất và SHA-256 từng ảnh.
- Đã thêm dữ liệu phân loại theo lịch sử gửi hồ sơ (V1 dùng cây phân loại đã
  chụp; V2 chỉ dùng tên loại đã chụp), bản xem trước và phụ lục chọn thêm.
  Ảnh xem trước đã tải đủ qua fixture local; chưa xuất được PDF thực tế.
- Đã sửa vị trí trường phân loại sau khi ảnh xem trước cho thấy trường che nhãn
  cố định. Bản sau sửa chưa được xuất hoặc đối chiếu trực quan.
- Rà soát độc lập đo trên nền trang 149 (2475 × 3513 px): vùng nhập bắt đầu
  khoảng x=532 px, trùng dòng chấm thứ hai bắt đầu khoảng x=530 px; y≈1757 px,
  dưới dòng nhãn y≈1666 px. Reviewer xác nhận nhãn không bị che; format và diff
  check độc lập đều PASS. Reviewer không xuất PDF.
- Kiểm tra: `pnpm --filter @ocop/web typecheck` PASS; `pnpm --filter @ocop/api
  typecheck` PASS; `pnpm --filter @ocop/web format:check` PASS; test
  `pnpm --filter @ocop/api test -- --runInBand src/utils/print-data.spec.ts`
  PASS (1 suite, 9/9); `git diff --check` PASS.
- Chưa kiểm tra được: `node apps/web/test/print-layout.check.cjs` dừng trước khi
  chạy vì thiếu gói `playwright`. Chrome/Edge headless không khởi động được trong
  môi trường này (quyền truy cập bị từ chối, mã thoát 13); chưa có PDF đầu ra,
  số đo A4 hay ảnh đối chiếu sau sửa. Không cài thêm gói.
- Không dùng cơ sở dữ liệu, seed hoặc migration. #113 vẫn mở; chưa bắt đầu ticket
  phụ thuộc nào cho đến khi có PDF và đối chiếu từng trang.

## 2026-12-04 — Tạo 13 ticket con #113–#125 cho #112 và prompt triển khai

- Người dùng đã duyệt cách chia 13 ticket và toàn bộ phụ thuộc, yêu cầu tạo
  ticket con, nhãn `ready-for-agent`, liên kết đầy đủ và prompt thực hiện.
- Đã tạo #113–#125, đủ 13 nhãn `ready-for-agent`, đủ 13 sub-issue trực tiếp
  của #112 và 21 liên kết phụ thuộc gốc trên GitHub. Nội dung từng ticket có
  thêm tham chiếu `Blocked by` đúng mã thực để tiện đọc.
- Đã xác minh bằng API GitHub: 13/13 nội dung khớp bản đã duyệt, 13/13 nhãn
  đúng, 13/13 liên kết cha–con và 21/21 cạnh phụ thuộc đúng chiều, không
  thiếu/thừa. #112 vẫn mở, nội dung và trạng thái không bị sửa.
- Thứ tự: #113 không blocker; #114/#123/#124 chờ #113; #115–#122 chờ #114;
  #125 chờ #115–#124. Không thêm cạnh gián tiếp trùng.
- GitHub CLI tiếp tục lỗi TLS timeout; kết nối GitHub tích hợp tạo ticket,
  phiên Chrome đã đăng nhập lưu quan hệ gốc qua giao diện, kết nối tích hợp
  đọc lại API để xác minh. Không thay cấu hình mạng hoặc đăng nhập của máy.
- Danh sách có liên kết: [2026-12-04-official-pdf-print-forms-tickets.md](docs/superpowers/plans/2026-12-04-official-pdf-print-forms-tickets.md).
- Prompt dùng lại: [2026-12-04-official-pdf-print-forms-execution-prompt.md](docs/superpowers/plans/2026-12-04-official-pdf-print-forms-execution-prompt.md).
  Kèm ponytail/caveman/verification-loop, nguồn PDF và hash, thứ tự ticket,
  kiểm tra PDF/bản giấy, review độc lập, cập nhật bằng chứng trước khi đóng.
- Bản riêng từng ticket đã đồng bộ trong `.scratch/official-pdf-print-forms/issues/`;
  biên nhận tạo tại `published.json`, kết quả kiểm chứng tại `verification.json`
  cùng thư mục tính năng. GitHub là nguồn trạng thái chính.
- Kiểm tra tài liệu/prompt: `TICKET/PROMPT CHECK PASS`; `git diff --check`
  mã thoát 0. Chỉ tạo ticket và tài liệu, chưa sửa/chạy lại ứng dụng, chưa
  commit/push hoặc thực hiện ticket triển khai nào.

## 2026-12-04 — Soạn cách chia ticket cho đặc tả phiếu in #112

- Đã đọc lại `to-tickets`, đặc tả cục bộ, toàn bộ nội dung #112 và bình luận
  mới nhất (không có bình luận); đối chiếu danh sách 26 bộ tiêu chí hiện có.
- Đã soạn 13 bản nháp riêng tại `.scratch/official-pdf-print-forms/issues/`:
  T01 Mẫu 01 cùng nền in đủ chạy; T02 bộ rau trắng/đã chấm làm tham chiếu;
  T03–T10 các nhóm tiêu chí còn lại; T11 Mẫu 02; T12 Mẫu 03; T13 nghiệm thu.
- Quan hệ phụ thuộc: T02/T11/T12 chờ T01; T03–T10 chờ T02; T13 chờ T03–T12.
  Các nhóm tiêu chí đều có cả phiếu trắng, đã chấm và kiểm chứng đầu ra;
  không tách riêng tầng dữ liệu/giao diện hoặc tạo refactor chưa cần thiết.
- Trạng thái: chờ người dùng duyệt cách chia theo bước 4 của `to-tickets`.
  Chưa đăng ticket con, chưa sửa/đóng #112 và chưa sửa ứng dụng.
- Kiểm tra bản nháp: 13 tệp riêng, đủ mẫu mục/tiêu chí chấp nhận, phụ thuộc
  không có chu trình và bao phủ đủ 26 bộ; không đưa đường dẫn mã hoặc code
  snippet vào mô tả. Bước tiếp theo: sau khi người dùng duyệt, đăng theo thứ
  tự phụ thuộc, liên kết ticket con và phụ thuộc gốc trên GitHub, gắn nhãn
  `ready-for-agent` và đọc lại để xác minh.

## 2026-12-04 — Viết đặc tả phiếu in giống PDF gốc để in hồ sơ giấy (#112)

- Yêu cầu: viết tài liệu trước, bản in phải giống PDF gốc để in cứng.
- Đặc tả: [2026-12-04-official-pdf-print-forms-spec.md](docs/superpowers/specs/2026-12-04-official-pdf-print-forms-spec.md).
- Đã đăng [#112](https://github.com/tuyennd99/cham-diem-ocop/issues/112) với
  nhãn `ready-for-agent` theo `to-spec`. Chỉ viết/đăng đặc tả; chưa triển khai,
  commit hoặc thay đổi dữ liệu.
- Phạm vi tài liệu: 26 bộ phiếu trắng/đã chấm, Mẫu số 01–03; giữ nền trang
  nguồn và điền theo tọa độ, A4 100%, kiểm tra PDF xuất và bản giấy. Mẫu 02/03
  chỉ bổ sung bản in với vùng điền tay khi chưa có dữ liệu, không thêm phân hệ
  soạn thảo/lưu báo cáo. Không sửa tiêu chí/điểm hoặc mã đã lưu.
- Đã xác minh SHA-256 nguồn:
  `356ece437fc8f710df37dcf96a7e31fd028ac8d97699aacdef561defbb43dfd3`;
  155 trang scan có kích thước sai lệch nhỏ quanh A4. Tệp nguồn hiện chưa
  theo dõi trong Git; phải cung cấp đúng tệp khi bàn giao máy/agent khác.
- Đã đọc ticket #23 (mã hồ sơ/snapshot, mở, không bình luận), #90 cùng bình
  luận hoàn tất (dịch vụ in hợp nhất, đã đóng); không đóng/sửa ticket cũ.
- Kiểm tra tài liệu: đủ bảy mục theo mẫu `to-spec`, 38 user stories liên tục,
  không đường dẫn mã/code snippet trong Implementation Decisions, không
  TODO/TBD/FIXME; `SPEC CHECK PASS`. `git diff --check`: mã thoát 0.
- GitHub CLI bị lỗi proxy/kết nối TLS; dùng kết nối GitHub tích hợp để đọc,
  tạo ticket và kiểm tra nhãn. Không yêu cầu sửa cấu hình máy.
- Chưa kiểm chứng triển khai hoặc bản giấy; bước tiếp theo là người dùng
  duyệt đặc tả trước khi thực hiện thay đổi ứng dụng.

## 2026-12-04 — Khảo sát phiếu in so với PDF gốc Quyết định 26/2026/QĐ-TTg

Mục tiêu: đọc mẫu trong PDF người dùng cung cấp, đối chiếu phiếu in hiện có và
chỉ ra chỗ cần sửa trước khi triển khai. Phạm vi chỉ khảo sát; loại trừ thay đổi
mã ứng dụng, bộ tiêu chí, điểm, DB và quy trình. Tiêu chí hoàn tất: xác định các
mẫu gốc, đối chiếu template, tạo bản in thử và ghi rõ giới hạn kiểm chứng.

- Báo cáo: [2026-12-04-print-forms-pdf-audit.md](docs/verification/2026-12-04-print-forms-pdf-audit.md).
- PDF gốc: 155 trang scan. Đã xem trực quan Mẫu số 01 (trang 149–150), Mẫu số 02
  (151–154), Mẫu số 03 (155), danh mục mẫu (148), ví dụ bộ tiêu chí Rau, củ,
  quả, hạt tươi (19–23), cùng các trang cuối Phụ lục II.
- Mẫu số 01 hiện khác bố cục và thiếu trang tiếp nhận cấp xã/tỉnh. Phiếu tiêu
  chí hiện có năm cột, gốc hai cột; thiếu/đổi khối thông tin và chữ ký. Mẫu số
  02/03 chưa có biểu mẫu in riêng, mới có thể tải lên PDF minh chứng chung.
- Đã chạy `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test --test-isolation=none apps/web/test/scoring-print.test.ts`:
  `tests 3`, `pass 3`, `fail 0`.
- Đã chạy `apps/web/test/print-layout.check.cjs` bằng Playwright/Edge trên web
  riêng cổng 5186, toàn bộ API được chặn bằng dữ liệu thử: `Print layout checks
  passed.` Đã tạo/xem PDF đăng ký, kết quả, phiếu trắng, phiếu đã chấm; bằng
  chứng tại `.scratch/pdf-form-audit-2026-12-04/`. Bộ rau gốc 5 trang; mẫu trắng
  thử 11 trang, phiếu đã chấm thử 7 trang, có trang đầu chỉ chứa thông tin.
- Các lần chạy đầu gặp lỗi môi trường `spawn EPERM` và SSR `module is not
  defined` khi dùng config loader native; chạy lại cấu hình chuẩn với quyền
  chạy tiến trình đạt. Không thay đổi test hay mã ứng dụng.
- Chưa soát từng dòng/điểm đủ 26 bộ; chưa kiểm tra DB hoặc máy in giấy.
  Ngoài phạm vi: báo cáo thống kê ghi A4 ngang nhưng CSS đang khai báo A4 dọc.
- Bước tiếp theo: người dùng chốt phạm vi mẫu hiện có và Mẫu số 02/03; chốt
  cách điền mã hành chính, cách xử lý ảnh/minh chứng rồi mới sửa ứng dụng.

## 2026-11-25 — Hoàn tất đặc tả `#106` (tách `ProductDraftEditor`, chuẩn hóa 5 biểu mẫu quản trị `useAppForm`, vòng focus/vùng chạm mobile/mật độ portal + Playwright check, và 20/20 DB test + vệ sinh backlog) (`#107`, `#108`, `#109`, `#110`)

Đặc tả: [2026-11-24-remaining-debt-editor-forms-a11y-and-backlog-spec.md](docs/superpowers/specs/2026-11-24-remaining-debt-editor-forms-a11y-and-backlog-spec.md). 0 migration DB, 0 thay đổi hợp đồng HTTP API, không sửa trực tiếp `routeTree.gen.ts`.

- **Ticket `#110` (commit `700d551`)**: Chạy xanh 2 bộ DB test còn sót (`seed.db-spec.ts`, `admin-foundation-migration.db-spec.ts` — 2/2 suites, 9/9 tests, `20.565 s`) trên PostgreSQL cục bộ cô lập `127.0.0.1:5432`, đạt đủ **20/20 DB suites (188/188 tests)** trên `HEAD`; đóng `#46`, `#47`, `#50` kèm bằng chứng; gắn liên kết kế thừa trên `#48`/`#49`/`#51`; lập bảng phân loại `#1`–`#45` bên dưới.
- **Ticket `#107` (commit `208157d`, kế thừa `#51`)**:
  - Tách lõi trạng thái thuần sang [product-draft-editor.ts](apps/web/src/lib/product-draft-editor.ts) (`createEmptyProductEditorValues`, `productToEditorValues`, `areProductEditorValuesEqual`, `isProductEditorDirty`, `planProductEditorHydration`, `buildProductDraftWritePayload`, `splitRemainingUploadFiles`, `getProductEditorAttachmentStats`, `resolveSelectedLocalityDisplay`, `shouldRetainEditableProductSnapshot`, `getProductEditorPageTitle`) kèm unit test [product-draft-editor.test.ts](apps/web/test/product-draft-editor.test.ts).
  - Tách giao diện [ProductDraftEditor.tsx](apps/web/src/components/products/ProductDraftEditor.tsx) thành 3 khối Mẫu số 01: [DraftRegistrationUnitSection.tsx](apps/web/src/components/products/draft-editor/DraftRegistrationUnitSection.tsx) (kèm `DraftAdminContextPanel`), [DraftProductInfoSection.tsx](apps/web/src/components/products/draft-editor/DraftProductInfoSection.tsx) và [DraftEvidenceSection.tsx](apps/web/src/components/products/draft-editor/DraftEvidenceSection.tsx), giữ nguyên 100% DOM ID, mutation qua `queries/` và hành vi cho cả **Người dùng** lẫn **Quản trị**.
- **Ticket `#108` (commit `4245d14`, kế thừa `#48`)**:
  - Tách hợp đồng kiểm tra/payload thuần sang [admin-crud-forms.ts](apps/web/src/lib/admin-crud-forms.ts) kèm unit test [admin-crud-forms.test.ts](apps/web/test/admin-crud-forms.test.ts).
  - Chuẩn hóa toàn bộ 5 biểu mẫu/hộp thoại quản trị CRUD còn lại sang `useAppForm` + `AppForm` + bộ field controller dùng chung: [UserEditorDialog.tsx](apps/web/src/pages/admin/UserEditorDialog.tsx) (giữ tách biệt 4 thao tác hồ sơ/vai trò-đơn vị/trạng thái/đặt lại mật khẩu + tạo mới, xóa mật khẩu/lỗi khi đóng), [StaffRolesPanel.tsx](apps/web/src/pages/admin/StaffRolesPanel.tsx) (`RoleFormDialog`, `DeleteRoleDialog`), [OrganizationUnitsPanel.tsx](apps/web/src/pages/admin/OrganizationUnitsPanel.tsx) (`UnitFormDialog`) và [CategoryEditorDialog.tsx](apps/web/src/pages/admin/CategoryEditorDialog.tsx) (trong `AdminProductGroupsPage.tsx`), giữ nguyên các thanh lọc GET nhẹ.
- **Ticket `#109` (commit `19a497b`, kế thừa `#49`)**:
  - Nâng `:focus-visible` mặc định và `.field` focus trong [tokens.css](apps/web/src/styles/tokens.css) từ `1px` lên `2px solid var(--ring)` (đo thực tế tương phản WCAG `6.74:1`–`7.02:1` >= `3:1`).
  - Chuẩn hóa vùng chạm mobile `>= 44×44 CSS px` ở `390×844` (`pointer: coarse`) cho toàn bộ luồng `/my` (`data-density="comfortable"`, gồm `.attachment-link-btn`, `[data-slot='dialog-close']` trong [dialog.tsx](apps/web/src/components/ui/dialog.tsx), nút combobox/trigger/badge-delete, nút bảng và ô nhập; giữ checkbox `20×20` với vùng chạm mở rộng `::after { inset: -12px }`), bảo đảm portal `/admin` kế thừa `data-density="compact"` (`36px`) ở `1440×900` trong [workspace.css](apps/web/src/styles/workspace.css), giữ ổn định `/my` và `/judge`, 0 `window.alert`.
  - Bổ sung script kiểm tra Playwright tái chạy được [ui-a11y-density.check.cjs](apps/web/test/ui-a11y-density.check.cjs) đo tự động cả 4 nhóm tiêu chí.
- **Bằng chứng kiểm chứng cuối cùng trên `HEAD` (`19a497b`)**:
  - `pnpm typecheck` (`@ocop/web` + `@ocop/api`) và `pnpm --filter @ocop/web exec tsc --noEmit -p tsconfig.form-tests.json`: PASS (0 lỗi).
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm build` (client + SSR + API): PASS.
  - `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`: PASS — **23/23 suites, 121/121 tests**.
  - 9/9 web check scripts (`api-boundary`, `api-integration`, `built-server`, `catalog-ssr`, `home-ssr`, `product-detail-ssr`, `proxy`, `router`, `seo-integration`): PASS toàn bộ.
  - `apps/web/test/ui-a11y-density.check.cjs` (Playwright Edge/Chromium trên máy chủ cô lập `:5175`): PASS toàn bộ 4 nhóm tiêu chí (touch targets `>= 44×44` trên `/my/products`, `/my/products/:id/edit`, `/my/products/:id`, `/my/settings`, hộp thoại và menu mobile ở `390×844`; vòng focus `2px` đạt tương phản `7.02:1` trên trang và `6.74:1` trong dialog combobox; mật độ portal `/admin` `36px` ở `1440×900` và `/judge` không bị ép compact; lỗi 404 mở tệp hiện `toast.error` và `0 window.alert`, trang vẫn tương tác bình thường).
  - `apps/web/test/print-layout.check.cjs`: PASS.
  - Kiểm tra trình duyệt chạy thật + MCP `agent-desktop` (`desktop_list_windows`, `desktop_focus_window`, `desktop_snapshot`, `desktop_screenshot`) trên máy chủ cục bộ cô lập (`:5175` → API `:3031`, schema tạm `ocop_test_spec106_ui` trên `127.0.0.1:5432`): xác minh trực quan `/my/products/new` (desktop & mobile `390×844` kèm vòng focus 2px rõ nét trên `ProvinceCombobox`), luồng tạo nháp + lưu nhanh đơn vị + hydrate lại trang sửa, `/admin/registrations/new`, `/admin/users` (`UserEditorDialog`, `StaffRolesPanel`, `OrganizationUnitsPanel`), `/admin/product-groups` (`CategoryEditorDialog`).
  - Rà soát độc lập bởi subagent reviewer cho cả 3 ticket nhiều module (`#107`, `#108`, `#109`); mọi phát hiện ở `#108` (`dirty` của `CategoryEditorDialog`, reset `createForm`) và `#109` (specificity checkbox trên mobile, bỏ đường dẫn máy cá nhân trong script Playwright) đã được sửa và kiểm tra lại xanh.
  - Đã đóng toàn bộ issue: `#110`, `#107`, `#108`, `#109`, `#48`, `#49`, `#51` và spec cha `#106`. Đã dừng toàn bộ tiến trình máy chủ tạm và xóa sạch schema `ocop_test_spec106_ui`.

## 2026-11-24 — Hoàn tất 20/20 DB test và vệ sinh backlog GitHub (#110, thuộc đặc tả #106)

Đặc tả: [2026-11-24-remaining-debt-editor-forms-a11y-and-backlog-spec.md](docs/superpowers/specs/2026-11-24-remaining-debt-editor-forms-a11y-and-backlog-spec.md).

- **Đã xác minh 2 bộ DB test còn sót trên `HEAD` (`81c6b03`) bằng PostgreSQL cục bộ cô lập (`127.0.0.1:5432/ocop`)**:
  - Lệnh: `DATABASE_URL="postgresql://ocop_app:change-me@127.0.0.1:5432/ocop?schema=public" pnpm --filter @ocop/api test:db -- --runTestsByPath test/seed.db-spec.ts test/admin-foundation-migration.db-spec.ts`
  - Kết quả: PASS — 2/2 suites, 9/9 tests (`20.565 s`). Kết hợp với 18/20 bộ DB test (179/179 tests) đã chạy trên `a1f0362`/`81c6b03`, toàn dự án đạt đủ **20/20 bộ DB test (188/188 tests)** xanh trên `HEAD`.
  - Đã kiểm tra và dọn sạch schema tạm `ocop_test_*` trên `127.0.0.1:5432/ocop` (`Remaining test schemas: []`). Không chạm cổng tunnel cloud `:15432`.
- **Cập nhật trạng thái issue `#46`–`#51` trên GitHub**:
  - Đã bình luận bằng chứng thực và đóng: `#46` (gỡ `lodash`/`@base-ui/react`/`@tanstack/react-router-ssr-query` và giới hạn `reactClickToComponent()` trong `mode === 'development'`), `#47` (form xác thực dùng `useAppForm`, danh sách tài khoản mẫu giới hạn ở `DEV`, ô mật khẩu trống mặc định, tách `auth-flows.ts` ở `#98`), `#50` (hoàn tất vượt mức bởi `#89`/`#90`/`#91`/`#92`, xóa `AdminRepository`/`AdminService`).
  - Đã bình luận liên kết kế thừa trên `#48` → `#108`, `#49` → `#109`, `#51` → `#107` (giữ mở cho tới khi các ticket con tương ứng hoàn tất và qua kiểm chứng).
- **Bảng rà soát phân loại issue mở cũ `#1`–`#45`** (chưa tự đóng, chờ người dùng xác nhận):

| Nhóm | Issue | Phân loại | Bằng chứng thực tế trong mã nguồn / test |
|---|---|---|---|
| Xác thực Google & OTP | `#1` | Đã triển khai & xác minh | `AuthRepository`/`AuthService` (commits `5a40dd1`, `9b7c92d`, `2a116b2`, `3a8bfbe`, `137cdba`), `test/auth.db-spec.ts` PASS |
| 4 vai trò & luồng duyệt/chấm | `#7`, `#8`, `#10`, `#11`, `#12`, `#13` | Đã triển khai & xác minh | Migration `0019` + RBAC 8 quyền (`#70`–`#74`) + `judge-assignment.ts` (`#82`–`#84`), `workflow-issues-6-to-13.db-spec.ts` & `judge-assignment.db-spec.ts` PASS |
| 4 vai trò (spec cha & di sản Sự kiện) | `#6`, `#9` | Còn tồn đọng / Di sản | `#9` (bỏ tính năng Sự kiện: `Locality.eventName`, `/admin/localities`) chưa gỡ theo nguyên tắc ngoài phạm vi; do đó giữ mở `#6` và `#9` |
| SEO & SSR | `#15` | Đã triển khai & xác minh | `apps/web/src/server.ts`, `entry-server.tsx`, `home-ssr`/`catalog-ssr`/`product-detail-ssr`/`seo-integration`/`built-server` checks PASS |
| Mã hồ sơ dễ đọc | `#20`, `#21`, `#22`, `#23` | Đã triển khai & xác minh | `product-code.ts`, `product-code.spec.ts`, `test/product-code.db-spec.ts` PASS |
| Đơn vị đăng ký & nộp trực tiếp | `#24`, `#25`, `#26`, `#27` | Đã triển khai & xác minh | `registration-units.ts`, `MySettingsPage.tsx`, `ProductDraftEditor.tsx`, `test/registration-units.db-spec.ts`, `registration-units.test.ts`, `product-draft-save.test.ts` PASS |
| Bảo mật, hiệu năng & vận hành | `#38`, `#39`, `#40`, `#41`, `#42`, `#43`, `#44`, `#45` | Đã triển khai & xác minh | `#38` (`tokenVersion` ở `JwtAuthGuard`/`AccountGuard`), `#39` (`versionToken` + `sessionStorage` draft ở `judge-evaluation.ts`), `#40` (`product-code.ts` DB search), `#41` (`admin-analytics.repository.ts`), `#42` (`createMany` trong `approveProduct`), `#43` (`cleanupExpiredPendingAuth`/`deleteMany` theo lô), `#44` (`configureApp` ẩn Swagger production + `requestId` trong `ApiExceptionFilter`), `#45` (`createReadStream`/`stat` bất đồng bộ trong `apps/web/src/server.ts`) |

## 2026-11-24 — Tổng kiểm chứng cuối đợt 8 phần rà soát kiến trúc trên `HEAD` (`a1f0362`)

- **Phạm vi**: Đóng gói kiểm chứng toàn dự án sau khi hoàn tất cả 8 đề xuất kiến trúc (`#68`, `#69`, `#77`, `#81`, `#85`, `#89`, `#93`, `#97`, `#102`), dọn 2 tệp rác 0-byte ở gốc repo (`0`, `Decide`) và rà soát các issue cũ còn mở (`#46`–`#51`).
- **Đã xác minh trên `HEAD` (`a1f0362`)**:
  - `pnpm typecheck` (`@ocop/api` + `@ocop/web`) và `pnpm --filter @ocop/web exec tsc --noEmit -p tsconfig.form-tests.json`: PASS (0 lỗi).
  - `pnpm --filter @ocop/api lint:check`: PASS (0 lỗi, 0 cảnh báo).
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm build`: PASS (`@ocop/web` client 1.27s + SSR 609ms tách chunk động `province-ward-loader` 234.38 kB; `@ocop/api` `nest build`).
  - `pnpm --filter @ocop/api test -- --runInBand`: PASS — 44/44 suites, 347/347 tests (`8.296 s`).
  - `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`: PASS — 21/21 suites, 111/111 tests (`6.24 s`).
  - 9/9 check scripts trong `apps/web/test/` (`api-boundary`, `api-integration`, `built-server`, `catalog-ssr`, `home-ssr`, `product-detail-ssr`, `proxy`, `router`, `seo-integration`): PASS toàn bộ.
  - `apps/web/test/print-layout.check.cjs` qua Playwright Chromium (`PRINT_CHECK_URL=http://127.0.0.1:5174`, `PRINT_CHECK_BROWSER=chromium`): PASS (phiếu đăng ký và bảng tổng hợp kết quả 320–1440px, A4 1 trang và PDF nhiều trang 40 tiêu chí, 0 tràn ngang, 0 rò tên tệp).
  - Bổ sung chạy 10 bộ DB test còn lại trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432/ocop`, schema tạm tự dọn): `openapi`, `auth`, `admin-roles`, `admin-catalogs`, `admin-users`, `staff-access`, `assignment`, `admin-reports-dashboard`, `registration-units`, `e2e-honey-flow` — PASS 10/10 suites, 125/125 tests (`97.329 s`). Cộng với 8 suites (54 tests) đã xác minh ở Đề xuất #5 trên `a1f0362`, tổng cộng 18/20 bộ DB test (179/179 tests) xanh trên `HEAD`.
  - Rà soát bất biến kiến trúc toàn mã nguồn: 0 `AdminRepository`/`AdminService`, 0 truy vấn `products ... FOR UPDATE` hoặc `productResultHistory.updateMany` ngoài `product-tx.ts`, 0 gọi trực tiếp `invalidatePublicCachePrefixes` ở service, 0 `virtual:auth-ui-check`, 0 gọi trực tiếp `*Api` từ các trang hồ sơ/chấm điểm, 0 nhánh `isOwner` trong `AdminProductsPage`/`AdminProductDetailPage`, 0 `console.log` trong `src/`.
- **Chưa xác minh lại trên `HEAD`**:
  - 2 bộ DB test `apps/be/test/seed.db-spec.ts` và `apps/be/test/admin-foundation-migration.db-spec.ts` chưa chạy lại ở lượt chốt này.
- **Rà soát issue cũ còn mở (`#46`–`#51`)** (chưa tự đóng, chờ người dùng xác nhận):
  - Có thể đóng: `#46` (đã gỡ phụ thuộc dư và giới hạn `reactClickToComponent()` trong `mode === 'development'`), `#47` (form xác thực đã chuẩn hóa `useAppForm`, giới hạn tài khoản mẫu ở `DEV` và ô mật khẩu rỗng mặc định), `#50` (đã hoàn tất vượt mức bởi `#89`).
  - Giữ mở: `#48` (`UserEditorDialog`, `OrganizationUnitsPanel`, `AdminProductGroupsPage` chưa chuyển sang `useAppForm`), `#49` (chưa kiểm chứng lại vùng chạm 44×44 px trên mobile 390×844), `#51` (`MyProductDetailPage` và tab chi tiết đã tách, nhưng `ProductDraftEditor.tsx` chủ đích giữ nguyên ở Phần 7).

## 2026-11-24 — Đề xuất #7 (Frontend): Tách lõi trạng thái xác thực, phiếu chấm giám khảo, hợp nhất mutation hồ sơ và tách trang Người đăng ký khỏi Quản trị (#97: #98, #99, #100, #101)

Đặc tả: [2026-11-24-frontend-auth-judge-and-product-mutations-spec.md](docs/superpowers/specs/2026-11-24-frontend-auth-judge-and-product-mutations-spec.md). Phạm vi 100% frontend trong `apps/web` (0 thay đổi backend, `@ocop/shared` hay migration DB).

- **Ticket `#98`** (commit `137cdba`):
  - Tạo [auth-flows.ts](apps/web/src/lib/auth-flows.ts) gom trạng thái phiên xác thực OTP/Google, giải mã đích điều hướng và lưu trữ `ocop.pendingEmail`, chuyển [RegisterPage.tsx](apps/web/src/pages/auth/RegisterPage.tsx), [VerifyOtpPage.tsx](apps/web/src/pages/auth/VerifyOtpPage.tsx) và [google-sign-in.tsx](apps/web/src/components/google-sign-in.tsx) sang dùng lõi thuần.
  - Bổ sung [auth-flows.test.ts](apps/web/test/auth-flows.test.ts) và gỡ phần harness trình duyệt ảo trùng lặp trong [api-integration.check.mjs](apps/web/test/api-integration.check.mjs) (`virtual:auth-ui-check`).
- **Ticket `#99`** (commit `6a38ffc`):
  - Tách lõi trạng thái chấm điểm, bản nháp `sessionStorage`, tổng điểm và kiểm tra hoàn tất vào [judge-evaluation.ts](apps/web/src/lib/judge-evaluation.ts), chuyển mutation lưu nháp/nộp phiếu vào [judge.ts](apps/web/src/queries/judge.ts) và làm mỏng [JudgeEvaluationPage.tsx](apps/web/src/pages/judge/JudgeEvaluationPage.tsx).
  - Bổ sung unit test thuần [judge-evaluation.test.ts](apps/web/test/judge-evaluation.test.ts).
- **Ticket `#100`** (commit `438e6d5`):
  - Hợp nhất mutation hồ sơ và đơn vị đăng ký vào [admin-products.ts](apps/web/src/queries/admin-products.ts) và [registrant.ts](apps/web/src/queries/registrant.ts) với invalidation chuẩn hóa.
  - Tạo hộp thoại duyệt/trả dùng chung [ProductReviewDialog.tsx](apps/web/src/components/products/ProductReviewDialog.tsx) và áp dụng cho [AdminProductsPage.tsx](apps/web/src/pages/admin/AdminProductsPage.tsx), [AdminProductDetailPage.tsx](apps/web/src/pages/admin/AdminProductDetailPage.tsx), [ProductDraftEditor.tsx](apps/web/src/components/products/ProductDraftEditor.tsx) và [MySettingsPage.tsx](apps/web/src/pages/registrant/MySettingsPage.tsx).
- **Ticket `#101`** (commit `b666589`):
  - Tách thành phần hiển thị dùng chung [product-display.tsx](apps/web/src/components/products/product-display.tsx).
  - Tách độc lập [MyProductsPage.tsx](apps/web/src/pages/registrant/MyProductsPage.tsx) và [MyProductDetailPage.tsx](apps/web/src/pages/registrant/MyProductDetailPage.tsx) khỏi [AdminProductsPage.tsx](apps/web/src/pages/admin/AdminProductsPage.tsx) và [AdminProductDetailPage.tsx](apps/web/src/pages/admin/AdminProductDetailPage.tsx) (gỡ toàn bộ nhánh rẽ `isOwner`).

Đã xác minh trên `HEAD` (`a1f0362`):
- Tự động: `pnpm typecheck`, `tsc --noEmit -p tsconfig.form-tests.json`, `pnpm --filter @ocop/web format:check`, `pnpm --filter @ocop/web build` (client + SSR), 21/21 FE unit suites (111/111 tests gồm `auth-flows.test.ts` và `judge-evaluation.test.ts`), 9/9 web check scripts (`api-boundary`, `api-integration`, `built-server`, `catalog-ssr`, `home-ssr`, `product-detail-ssr`, `proxy`, `router`, `seo-integration`) — PASS toàn bộ.
- Kiểm tra giao diện trực tiếp bằng Playwright Chromium và MCP `agent-desktop` (`desktop_launch`, `desktop_list_windows`, `desktop_snapshot`, `desktop_screenshot`) trên máy chủ cục bộ cô lập (`http://127.0.0.1:5174` kết nối API `:3031` và schema tạm `ocop_test_part7_ui` trên `127.0.0.1:5432/ocop`, đã dừng server và xóa schema sau kiểm tra):
  - `#98`: `/login` hiển thị ô mật khẩu rỗng mặc định; `/register` chuyển sang `/verify-otp` lưu `ocop.pendingEmail` kèm đếm ngược gửi lại OTP 60 giây; `/verify-otp?legacy=true` hiển thị đúng luồng khôi phục tài khoản cũ.
  - `#99`: Đăng nhập tài khoản giám khảo mở `/judge/products/seed-product-06`, đổi điểm tiêu chí và ghi chú để lưu nháp `sessionStorage`, tải lại trang khôi phục đúng bản nháp chưa lưu kèm thông báo, bấm `Lưu nháp` lưu lên máy chủ qua `queries/judge.ts` (`Đã lưu nháp lên máy chủ`) và xóa sạch bản nháp `sessionStorage`.
  - `#100` & `#101`: Tài khoản Người đăng ký truy cập `/my/products`, `/my/products/:id` (`MyProductDetailPage` hiển thị 5 tab, chỉ có `In phiếu đăng ký`, không lộ nút quản trị), `/my/settings`; tài khoản Quản trị truy cập `/admin/products`, `/admin/registrations`, mở `ProductReviewDialog` (`Trả lại hồ sơ sản phẩm`) xác nhận nút `Xác nhận trả lại hồ sơ` bị khóa khi lý do rỗng và mở khóa khi nhập lý do, xem `/admin/registrations/:id` (`AdminProductDetailPage`). 0 lỗi console JS, 0 `pageerror`, 0 phản hồi 5xx, 0 phản hồi 4xx ngoài 27 ảnh tệp seed không tồn tại trong thư mục `STORAGE_PATH` tạm rỗng.

## 2026-11-24 — Đề xuất #5 (Backend): Nhân giao dịch khóa Hồ sơ (`product-tx.ts`), đồng nhất SQL/Prisma (`listEvaluations`, `listQueue`, `product-code.ts`) và Seam xóa cache công khai (`public-cache.ts`) (#102: #103, #104, #105)

Đặc tả: [2026-11-24-product-tx-kernel-query-and-public-cache-spec.md](docs/superpowers/specs/2026-11-24-product-tx-kernel-query-and-public-cache-spec.md). Phạm vi 100% backend trong `apps/be` (0 migration DB, giữ nguyên HTTP contract và không chạm `apps/web` hay `@ocop/shared`).

- **Ticket `#103`** (commit `0d88d68`):
  - Tạo [product-tx.ts](apps/be/src/utils/product-tx.ts) (`lockProductRow`, `withLockedProductCategory`, `recordProductResultHistory`) ép thứ tự khóa `loadInitial -> lockEvaluationCategory -> lockProductRow -> reloadAfterLock -> verify categoryId`.
  - Áp dụng đồng nhất trên [products.repository.ts](apps/be/src/repositories/products.repository.ts) (vá lỗi sống `deleteDraft` bỏ sót kiểm tra `categoryId` sau khóa, `submitDraft`, `updateDraft`, `addAttachment`, `removeAttachment`), [evaluations.repository.ts](apps/be/src/repositories/evaluations.repository.ts) (`lockAndLoadAssignedEvaluationContext`), [admin-products.repository.ts](apps/be/src/repositories/admin/admin-products.repository.ts) (`approveProduct`, `returnProduct`, `publishProductResults`, `reopenProduct`), [admin-assignments.repository.ts](apps/be/src/repositories/admin/admin-assignments.repository.ts) (`addProductJudgeAssignment`, `removeProductJudgeAssignment`, `reopenEvaluation`) và [evaluation-result.ts](apps/be/src/utils/evaluation-result.ts).
  - Bổ sung unit test [product-tx.spec.ts](apps/be/src/utils/product-tx.spec.ts).
- **Ticket `#104`** (commit `d982bc3`):
  - Dùng chung một mảnh `sqlFromAndWhere` cho cả `SELECT COUNT(*)::int` và `SELECT e."id"` trong nhánh `sortBy === SCOPE` của `AdminScoringRepository.listEvaluations` ([admin-scoring.repository.ts](apps/be/src/repositories/admin/admin-scoring.repository.ts)).
  - Mở rộng `findProductIdsMatchingCodeQuery` trong [product-code.ts](apps/be/src/utils/product-code.ts) hỗ trợ thêm `baseWhere?.localityId` và `baseWhere?.id` (`{ in }`) trên nhánh `$queryRaw`, kèm unit test thuần [product-code.spec.ts](apps/be/src/utils/product-code.spec.ts).
  - Bổ sung kiểm thử DB đối chiếu `total`, `counts` và tập ID giữa nhánh SQL (`SCOPE`, `EVAL_STATUS`, `TOTAL_SCORE`) và nhánh Prisma mặc định trong [admin-scoring-print.db-spec.ts](apps/be/test/admin-scoring-print.db-spec.ts) và [evaluation.db-spec.ts](apps/be/test/evaluation.db-spec.ts), và cập nhật [business-sorting.spec.ts](apps/be/src/repositories/business-sorting.spec.ts) cho 2 truy vấn `$queryRaw` của `SCOPE`.
- **Ticket `#105`** (commit `44a569d`):
  - Bổ sung `PublicCacheInvalidationEvent`, `PublicCacheMutationEffects`, `resolvePublicCachePrefixes` và `invalidatePublicCacheForMutation` (giữ ADR-002 fallback) trong [public-cache.ts](apps/be/src/utils/public-cache.ts).
  - Chuyển cả 5 service (`AdminCatalogsService`, `AdminProductsService`, `AdminAssignmentsService`, `EvaluationsService`, `ProductsService`) qua `invalidatePublicCacheForMutation`, loại bỏ `SCAN + DEL` thừa ở `EvaluationsService.saveDraft` (chỉ xóa khi `effects.publicStatusChanged === true`) và `ProductsService` (`create`/`updateDraft` chỉ xóa `LOCALITIES` khi `effects.localityCreated === true`; `removeDraft`/`addAttachment`/`removeAttachment` không xóa cache công khai; `submitDraft` dùng `{ kind: 'product-submitted', localityCreated: effects.localityCreated }`), giữ nguyên HTTP contract.
  - Cập nhật [public-cache.spec.ts](apps/be/src/services/public-cache.spec.ts) (theo phương án đã duyệt với người dùng) và giữ nguyên `CacheDiTestModule` xác minh DI đủ 5 service.

Đã xác minh sau commit cuối (`44a569d`) bởi review độc lập trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432/ocop`, schema tạm):
- `pnpm --filter @ocop/api lint:check`: PASS (`eslint "src/**/*.ts"`, 0 lỗi, 0 cảnh báo).
- `pnpm typecheck`: PASS (`@ocop/web` + `@ocop/api`).
- `pnpm --filter @ocop/api build`: PASS (`nest build --tsc`).
- `pnpm --filter @ocop/api exec jest --runInBand`: PASS — 44 suites, 347/347 tests (`6.245 s`).
- `DATABASE_URL="postgresql://ocop_app:change-me@127.0.0.1:5432/ocop?schema=public" pnpm --filter @ocop/api test:db -- --runTestsByPath test/product-code.db-spec.ts test/evaluation.db-spec.ts test/admin-scoring-print.db-spec.ts test/admin-products.db-spec.ts test/admin-product-files.db-spec.ts test/judge-assignment.db-spec.ts test/workflow-issues-6-to-13.db-spec.ts test/backend.db-spec.ts`: PASS — 8/8 suites, 54/54 tests (`74.224 s`).
- Kiểm tra grep trong `apps/be/src`: không còn `SELECT "id" FROM ... products ... FOR UPDATE` hay `productResultHistory.updateMany` ngoài `product-tx.ts`, và không còn `invalidatePublicCachePrefixes` ngoài `public-cache.ts`.

## 2026-11-24 — Đề xuất #6 (Frontend): Địa bàn nạp lười, `ProvinceCombobox`, `AnalyticsFilterBar`, `useClampPage`, chặn truy vấn tab ẩn và làm gọn `admin-search` (#85: #86, #87, #88)

Đặc tả: [2026-11-24-frontend-search-pagination-and-locality-spec.md](docs/superpowers/specs/2026-11-24-frontend-search-pagination-and-locality-spec.md). Phạm vi 100% frontend trong `apps/web` (không thay đổi `apps/be`, `packages/shared` hay migration DB).

- **Ticket `#86`** (commits `21d24ce`, `d6d107d`):
  - Tách danh sách 34 tỉnh/thành phố thành hằng tĩnh `ADMINISTRATIVE_PROVINCES` trong [administrative-divisions.ts](apps/web/src/lib/administrative-divisions.ts) (6 thành phố trực thuộc trung ương trước 28 tỉnh) và chuyển 3.321 xã/phường ([province_ward.json](apps/web/src/data/province_ward.json)) sang nạp lười qua dynamic `import('../data/province-ward-loader')` kèm cache promise + map ở cấp module (`loadWardsByProvince`, `useAdministrativeWards`, `findProvinceByNameOrCode`, `normalizeProvinceName`, `normalizeWardName`); chuyển JSON từ `public/` sang `src/data/` qua [province-ward-loader.ts](apps/web/src/data/province-ward-loader.ts) để tương thích đồng thời Vite dev (MIME ES module), Vite client/SSR build và Node `--test` mà không dùng `fetch()`.
  - Tạo [province-combobox.tsx](apps/web/src/components/province-combobox.tsx) (`allLabel`, `allowClear`, `clearLabel`, `preserveUnknownValue`, `disabled`, chuẩn `name_with_type`).
  - Vá lỗi sống tại [MySettingsPage.tsx](apps/web/src/pages/registrant/MySettingsPage.tsx) (chuyển tùy chọn/lưu trữ sang `name_with_type`, tự quy đổi tên ngắn cũ khi mở sửa sau khi danh sách xã nạp xong) và cập nhật `resolveWardLocalityCode` trong [registration-units.ts](apps/web/src/lib/registration-units.ts) chấp nhận cả `name_with_type` lẫn `name`.
  - Bổ sung unit test [administrative-divisions.test.ts](apps/web/test/administrative-divisions.test.ts) và test case `name_with_type` + tên ngắn cũ trong [registration-units.test.ts](apps/web/test/registration-units.test.ts).
- **Ticket `#87`** (commit `a3557b4`):
  - Áp dụng đồng nhất `ProvinceCombobox` và `useAdministrativeWards` cho `AdminProductsPage`, `AdminDashboardPage`, `AdminReportsPage`, `LocalitiesPanel` và `ProductDraftEditor` (giữ nguyên trộn danh mục `Locality` DB với danh sách xã tĩnh ở `ProductDraftEditor`, xóa sạch import tĩnh `province_ward.json`).
  - Tách khối lọc nâng cao trùng lặp giữa `AdminDashboardPage` và `AdminReportsPage` vào [analytics-filter-bar.tsx](apps/web/src/components/analytics-filter-bar.tsx) (`AnalyticsFilterBar`).
- **Ticket `#88`** (commit `2039771`):
  - Gỡ 2 tham số chết `total`/`isLoading` và `useEffect` nội bộ khỏi `usePaginatedList`, xuất `useClampPage(page, totalPages, isLoading, onPageChange)` trong [use-paginated-list.ts](apps/web/src/hooks/use-paginated-list.ts) và thay thế toàn bộ 8 khối `maxPage` lặp ở `AdminProductsPage`, `AdminScoringFormsPage`, `AdminUsersPage`, `LocalitiesPanel`, `OrganizationUnitsPanel`, `StaffRolesPanel`, `JudgeQueuePage`, `PublicCatalogPage`.
  - Truyền `enabled` theo tab đang mở vào các query ở [AdminUsersPage.tsx](apps/web/src/pages/admin/AdminUsersPage.tsx) (`users`/`roles`/`organization-units`/`managing-agencies`) và [AdminScoringFormsPage.tsx](apps/web/src/pages/admin/AdminScoringFormsPage.tsx) (`criteria-sets` so với `evaluations`, đồng thời thêm `enabled` vào [admin-users.ts](apps/web/src/queries/admin-users.ts) và [scoring-print.ts](apps/web/src/queries/scoring-print.ts)).
  - Làm gọn [admin-search.ts](apps/web/src/lib/admin-search.ts) bằng `parseBasePagination`, `assignDefined`, `pickDefined`, `parseIsoTimestamp`, giữ nguyên 100% chữ ký export, 11 hàm `parse*Search`, 9 hàm `to*ApiQuery` và toàn bộ assertion hiện có.

Đã xác minh sau commit cuối (`d6d107d`):
- `pnpm --filter @ocop/web format:check`: PASS.
- `pnpm --filter @ocop/web typecheck` & `pnpm --filter @ocop/web exec tsc --noEmit -p tsconfig.form-tests.json`: PASS.
- `pnpm --filter @ocop/web build`: PASS (client + SSR) — tách `dist/assets/province-ward-loader-DtaVO3Y3.js` (234.38 kB, gzip 32.71 kB) và `dist/server/assets/province-ward-loader-C4m79uIG.js` (275.13 kB) thành async chunk riêng chỉ được import động bởi `administrative-divisions-3Jlf1i6E.js` (6.11 kB); `_app.admin.index-DaaEb1xk.js` (32.19 kB), `_app.admin.reports-CG1z_0NK.js` (20.98 kB) và `AdminProductsPage-CU141NKT.js` (35.09 kB) không nhúng tĩnh dữ liệu xã/phường.
- `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`: PASS — 16 suites, 96/96 tests (`fail 0`, `skipped 0`).
- 9/9 check scripts trong `apps/web/test/` (`api-boundary`, `api-integration`, `built-server`, `catalog-ssr`, `home-ssr`, `product-detail-ssr`, `proxy`, `router`, `seo-integration`): PASS toàn bộ.
- Kiểm tra giao diện trực tiếp bằng MCP `agent-desktop` trên Chrome (`http://localhost:5173` kết nối backend PostgreSQL cục bộ tạm thời, đã dọn sau kiểm tra):
  - `#86` / `#24`: Mở sửa đơn vị đăng ký cũ (`Hà Nội` / `Ba Đình`, `localityCode` rỗng) tại `/my/settings`, hệ thống tự nạp `province_ward.json` (Console 0 lỗi) và quy đổi thành `Thành phố Hà Nội` / `Phường Ba Đình`, lưu vào DB đạt `XP00004`; sang `/my/products/new` chọn đơn vị đã lưu khớp `Thành phố Hà Nội` và `Phường Ba Đình · Thành phố Hà Nội` không sinh mục trùng; `/my/products` không nạp chunk xã/phường.
  - `#87`: Trên `/admin` và `/admin/reports`, `Network -> JS` không tải chunk xã/phường; `AnalyticsFilterBar` mở rộng hiển thị đủ 5 bộ lọc (`?year=2026&assessmentYear=2026`), chọn `Cà Mau` mở khóa ô địa bàn cụ thể và bấm `Xóa bộ lọc` đặt lại về `year=2026`.
  - `#88`: Trên `/admin/users` (tab `Người dùng`, `Vai trò`, `Đơn vị`) và `/admin/scoring-forms` (tab `Bộ phiếu`, `Phiếu chấm thực tế`), `Network -> Fetch/XHR` chỉ gọi API của tab đang mở; điều hướng `/products?page=99` tự kẹp về `/products` và `/admin/scoring-forms?page=99&limit=20` tự kẹp về `page=2&limit=20`.

## 2026-11-24 — Xóa `AdminRepository`, tách `AdminService` theo miền, hợp nhất `PrintDataService` và tách `RegistrationUnits` (#89: #90, #91, #92)

Đặc tả: [2026-11-24-admin-repository-and-print-data-consolidation-spec.md](docs/superpowers/specs/2026-11-24-admin-repository-and-print-data-consolidation-spec.md). Phạm vi 100% backend trong `apps/be` (0 migration DB, giữ nguyên HTTP contract và `AppModule` phẳng).

- **Ticket `#90` (Đã đóng, commit `f308405`)**: Hợp nhất đủ 6 luồng in vào [print-data.service.ts](apps/be/src/services/print-data.service.ts), tách `resolveStaffScoringAccess` tại [staff-access.ts](apps/be/src/utils/staff-access.ts), tách [registration-units.repository.ts](apps/be/src/repositories/registration-units.repository.ts) + [registration-units.service.ts](apps/be/src/services/registration-units.service.ts) khỏi `ProductsRepository`/`ProductsService`, bổ sung [print-data.service.spec.ts](apps/be/src/services/print-data.service.spec.ts) và cập nhật [registration-units.service.spec.ts](apps/be/src/services/registration-units.service.spec.ts).
- **Ticket `#91` (Đã đóng, commit `c4aa475`)**: Chuyển toàn bộ 6 thao tác tài khoản Nhân sự/Giám khảo (`listJudges`, `createJudge`, `updateJudge`, `deactivateJudge`, `resetJudgePassword`, `updateStaffAccess`) từ `AdminAssignmentsRepository`/`AdminRepository`/`AdminService` về [admin-users.repository.ts](apps/be/src/repositories/admin-users.repository.ts) và [admin-users.service.ts](apps/be/src/services/admin-users.service.ts), chuyển `PUT /admin/users/:id/staff-access` sang [admin-users.controller.ts](apps/be/src/controllers/admin-users.controller.ts) và giữ nguyên 5 route `/admin/judges*` trên [admin.controller.ts](apps/be/src/controllers/admin.controller.ts).
- **Ticket `#92` (Đã đóng, commit `85d1de2`)**: Xóa `admin.repository.ts` và `admin.service.ts`, tách 4 service miền ([admin-products.service.ts](apps/be/src/services/admin-products.service.ts), [admin-analytics.service.ts](apps/be/src/services/admin-analytics.service.ts), [admin-scoring.service.ts](apps/be/src/services/admin-scoring.service.ts), [admin-assignments.service.ts](apps/be/src/services/admin-assignments.service.ts)) tiêm trực tiếp 4 sub-repository DI dùng chung 1 bản thể duy nhất, cập nhật 4 controller quản trị và 7 bộ unit/DB test liên quan.

Đã xác minh sau commit `85d1de2` trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432/ocop`, schema tạm):
- `pnpm --filter @ocop/api lint:check`, `pnpm --filter @ocop/api typecheck`, `pnpm --filter @ocop/api build`: PASS.
- `pnpm --filter @ocop/api exec jest --runInBand`: PASS — 40 suites, 320/320 tests (`7.156 s`).
- DB tests (10 suites: `openapi`, `admin-scoring-print`, `registration-units`, `admin-users`, `staff-access`, `assignment`, `judge-assignment`, `admin-products`, `admin-reports-dashboard`, `workflow-issues-6-to-13`): PASS — 10/10 suites, 64/64 tests (`84.139 s`).

## 2026-11-24 — Tách lõi quyết định thuần khỏi Prisma Repository (#93: #94, #95, #96)

Đặc tả: [2026-11-24-pure-decision-cores-from-prisma-spec.md](docs/superpowers/specs/2026-11-24-pure-decision-cores-from-prisma-spec.md). Không phát sinh migration cơ sở dữ liệu; chỉ sửa `apps/be`, giữ nguyên `apps/web`, `@ocop/shared` và `evaluations.repository.spec.ts`.

- **Ticket `#94` (Đã đóng, commit `b15de11`)**:
  - Tách `planProductResultRecompute(input)` ngay trong [evaluation-result.ts](apps/be/src/utils/evaluation-result.ts) (phủ cả nhánh `per-product` với `mustSubmitToComplete`, `PUBLISHED -> UPDATING`, `completedAt`, `recordResultHistory` và nhánh `legacy`), giữ nguyên chữ ký `lockEvaluationCategory` và `recomputeProductResult`.
  - Tạo [evaluation-rules.ts](apps/be/src/utils/evaluation-rules.ts) (`resolveAllowedCriterionIds`, `computeEvaluationVersionToken`, `assertEditableEvaluationVersion`, `assertDraftScoresInScope`, `planEvaluationSubmission`) và chuyển [evaluations.repository.ts](apps/be/src/repositories/evaluations.repository.ts) sang ủy quyền bước quyết định trong transaction giữ khóa.
  - Bổ sung 2 bộ unit test thuần chạy mili-giây không mock `tx.*` hay chạm `DATABASE_URL`: [evaluation-result.spec.ts](apps/be/src/utils/evaluation-result.spec.ts), [evaluation-rules.spec.ts](apps/be/src/utils/evaluation-rules.spec.ts).
- **Ticket `#96` (Đã đóng, commit `c3e9c47`)**:
  - Tạo [locality-schedule.ts](apps/be/src/utils/locality-schedule.ts) (`parseLocalityDate`, `assertEffectiveRange`, `assertRegistrationRange`, `assertNoOverlappingLocalitySchedule`, `planLocalityUpdate`) và cập nhật `createLocality`/`updateLocality` trong [admin-catalogs.repository.ts](apps/be/src/repositories/admin-catalogs.repository.ts) gọi ngay trong transaction khóa `pg_advisory_xact_lock` + `FOR UPDATE`.
  - Bổ sung unit test thuần [locality-schedule.spec.ts](apps/be/src/utils/locality-schedule.spec.ts).
- **Ticket `#95` (Đã đóng, commit `8cd2522`, thực hiện sau khi `#92` đóng)**:
  - Tách các hàm thuần trong [staff-access.ts](apps/be/src/utils/staff-access.ts) (`normalizeRequestedRoleIds`, `validateResolvedStaffRoles`, `planStaffCreation`, `planStaffAccessUpdate`, `assertNotRemovingLastManager`) và đấu lại `createStaff` / `applyStaffAccess` trong transaction giữ khóa mà không tăng số truy vấn DB, bảo toàn `resolveStaffScoringAccess`.
  - Bổ sung 2 bộ unit test thuần: [staff-access.spec.ts](apps/be/src/utils/staff-access.spec.ts) và [assignment-coverage.spec.ts](apps/be/src/utils/assignment-coverage.spec.ts).

Đã xác minh sau commit cuối (`8cd2522`) trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432/ocop`, schema tạm):
- `pnpm --filter @ocop/api lint:check`: PASS (0 lỗi, 0 cảnh báo).
- `pnpm --filter @ocop/api typecheck`: PASS (`pnpm typecheck` ở root lỗi tại `apps/web/src/components/products/ProductDraftEditor.tsx(496,40)` do thay đổi frontend chưa hoàn thiện ngoài phạm vi `#89`/`#93`).
- `pnpm --filter @ocop/api build`: PASS.
- 5 bộ unit test thuần mới (`evaluation-result.spec.ts`, `evaluation-rules.spec.ts`, `locality-schedule.spec.ts`, `staff-access.spec.ts`, `assignment-coverage.spec.ts`): PASS — 5 suites, 46/46 tests (`1.021 s`, không mock `tx.*`, không chạm `DATABASE_URL`).
- `pnpm --filter @ocop/api exec jest --runInBand`: PASS — 42 suites, 335/335 tests (`7.087 s`, giữ nguyên vẹn `evaluations.repository.spec.ts`).
- `DATABASE_URL="postgresql://ocop_app:change-me@127.0.0.1:5432/ocop" pnpm --filter @ocop/api exec jest --config test/jest-db.json --runInBand`:
  - `#94` (`test/evaluation.db-spec.ts`, `test/workflow-issues-6-to-13.db-spec.ts`): PASS — 2 suites, 14/14 tests (`26.707 s`).
  - `#96` (`test/admin-catalogs.db-spec.ts`): PASS — 1 suite, 11/11 tests (`12.142 s`).
  - `#95` (`test/staff-access.db-spec.ts`, `test/admin-users.db-spec.ts`, `test/assignment.db-spec.ts`, `test/judge-assignment.db-spec.ts`): PASS — 4 suites, 41/41 tests (`40.371 s`).

## 2026-11-24 — Đóng gói module Phân công và Quyền chấm của Giám khảo (#81: #82, #83, #84)

Đặc tả: [2026-11-24-judge-assignment-policy-spec.md](docs/superpowers/specs/2026-11-24-judge-assignment-policy-spec.md). Không phát sinh migration cơ sở dữ liệu.

- **Ticket `#82`** (commit `6173172`): Xây dựng deep module `apps/be/src/utils/judge-assignment.ts` theo interface Hybrid C+B (nhóm thuần `in-process` và nhóm thao tác DB `local-substitutable`), bổ sung unit test `in-process` tại `apps/be/src/utils/judge-assignment.spec.ts`, thay thế 3 điểm kiểm tra hồ sơ mở (`staff-access.ts`, `admin-roles.repository.ts`, `admin-users.repository.ts`) bằng `assertNoOpenScoringWork` (vá Lỗi #1, #2 và giữ thứ tự khóa `product_categories ORDER BY id` trước `users ORDER BY id`), thay thế 4 điểm phân giải Cơ quan chủ trì quản lý và chọn Giám khảo (`findAdminProduct`, `approveProduct`, `listEligibleJudgesForProduct`, `addProductJudgeAssignment`, vá Lỗi #3), xóa export `parseSnapshotAgencies` khỏi `admin-shared.ts`, và thêm `apps/be/test/judge-assignment.db-spec.ts`.
- **Ticket `#83`** (commit `4520272`): Thay thế 4 bản sao phân công kép ở `evaluations.repository.ts` (`listQueue` Prisma và raw SQL, `findAttachment`, `getAssignedProduct`) bằng `judgeQueueFilter` và `resolveJudgeProductAccess`, thay thế 2 bản sao lọc bộ tiêu chí ở `admin-scoring.repository.ts` (`listCriteriaSets`, `findCriteriaSetDetail`) bằng `judgeVisibleCategoryWhere` (vá Lỗi #4), chuyển `recomputeProductResult` (`evaluation-result.ts`) sang `resolveProductRosters(tx, [productId], 'scoring')`, dọn kiểm tra AST Prisma nông ở `evaluations.repository.spec.ts`, và bổ sung kiểm thử PostgreSQL đối chiếu tương đương `judgeQueueFilter().prisma` với `judgeQueueFilter().sql('p')`.
- **Ticket `#84`**: Chuyển `judgeProgress`, `needsAttention` và `isCategoryCoveredNow` ở `admin-analytics.repository.ts` + `admin.service.ts` sang `queryJudgeProgress`, `resolveProductRosters(..., 'active-judges')` + `summarizeProductScoring`, và `loadCoveredCategoryIds` (vá Lỗi #5, #6, #7), đồng thời bổ sung khóa hàng `users FOR UPDATE` cho ứng viên phi-di-sản ở `assertJudgeEligibleForProduct` / `approveProduct` và `lockStaffMutation` khi tắt đơn vị công tác (sau rà soát độc lập `4d18fb8c-63f9-4194-ad1b-410d7c1f39c0`), kèm kiểm thử khớp số liệu `queryJudgeProgress` với `needsAttention` và đồng thời khóa trong `apps/be/test/judge-assignment.db-spec.ts`.

Đã xác minh sau chỉnh sửa mã nguồn cuối trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432/ocop_agent_test`, schema tạm):
- `pnpm typecheck`: PASS (`@ocop/web` + `@ocop/api`).
- `pnpm --filter @ocop/api lint:check`: PASS (0 errors, 0 warnings).
- `pnpm build`: PASS (`@ocop/web` client/SSR + `@ocop/api`).
- `pnpm --filter @ocop/api test -- --runInBand`: PASS — 36 suites, 285/285 tests (gồm `judge-assignment.spec.ts`).
- `pnpm --filter @ocop/api test:db` (10 suites liên quan: `judge-assignment`, `staff-access`, `admin-roles`, `admin-users`, `admin-products`, `admin-scoring-print`, `admin-reports-dashboard`, `evaluation`, `assignment`, `workflow-issues-6-to-13`): PASS — 10/10 suites, 75/75 tests.

## 2026-11-24 — Làm sạch vỏ giao diện chết, sửa tầng Tailwind v4 và tách CSS theo miền (#77: #78, #79, #80)

Đặc tả: [2026-11-23-dead-ui-shell-and-tailwind-v4-css-spec.md](docs/superpowers/specs/2026-11-23-dead-ui-shell-and-tailwind-v4-css-spec.md).

### Ticket `#78`: Xóa 41 tệp vỏ giao diện chết và đồng bộ `AGENTS.md` (Đã xong)
- Xác minh đồ thị import từ toàn bộ điểm vào runtime của `apps/web/src` (269 tệp mã) và xóa đúng 41 tệp không thể chạm tới (`App.tsx`, `config/menu-nav.tsx`, `stores/app-store.ts`, `types/index.ts`, 7 hook cũ, 30 thành phần vỏ/UI cũ) cùng 3 thư mục rỗng phát sinh (`config`, `components/shadcn-studio/radio-group`, `components/shadcn-studio`). Giữ nguyên `api-contract.check.ts`, 8 field controller dùng chung, `tsconfig.form-tests.json`, `package.json` (`cmdk`) và `pnpm-lock.yaml`.
- Cập nhật mục 5 trong `AGENTS.md` trỏ điều hướng tới `apps/web/src/layouts/workspace/WorkspaceNav.tsx` và làm rõ ranh giới giữa `useAppForm` + 8 controller dùng chung với `form-field.tsx`.
- Kiểm chứng sau chỉnh sửa cuối:
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm --filter @ocop/web typecheck` & `pnpm --filter @ocop/web exec tsc --noEmit -p tsconfig.form-tests.json`: PASS.
  - `pnpm --filter @ocop/web build` (client + SSR): PASS.
  - Web unit tests: 15 suites, 92/92 PASS; 9/9 check scripts (`router`, `proxy`, `api-boundary`, `api-integration`, `home-ssr`, `catalog-ssr`, `product-detail-ssr`, `seo-integration`, `built-server`): PASS.

### Ticket `#79`: Sửa xung đột `@layer base` Tailwind v4, gỡ `!` thừa & xóa CSS chết (Đã xong)
- Bọc toàn bộ reset phần tử ngoài layer (`*`, `*::before`, `*::after`, `html`, `body`, `button`/`input`/`select`, `a`, `img`, `h1`, `h2`, `h3`, `p`) vào `@layer base` trong [styles.css](apps/web/src/styles.css); giữ nguyên `.container` và `[data-slot='combobox-input']` ngoài `@layer`, giữ nguyên `yarl__thumbnails_vignette` và các `!important` của `@media print`, `prefers-reduced-motion`, `[data-slot='combobox-input']`.
- Gỡ modifier `!` thừa trên `h1` của [ForbiddenPage.tsx](apps/web/src/pages/errors/ForbiddenPage.tsx) (`mb-0! text-3xl! leading-tight! sm:text-4xl!` → `mb-0 text-3xl leading-tight sm:text-4xl`) và `h3` của [AdminProductResultsPage.tsx](apps/web/src/pages/admin/AdminProductResultsPage.tsx) (`mb-0!` → `mb-0`, giữ `whitespace-normal!` trên `.status-badge`). Rà toàn bộ TSX sống xác nhận không còn modifier `!` nào khác dùng để vượt reset phần tử.
- Xác minh và xóa 97 tên class chết (96 class độc lập + bộ điều chỉnh `.draft-lookup-hint.is-warning`): 172 khối rule chết hoàn toàn, 3 khối `@media` rỗng sau dọn và nhánh selector chết trên 10 khối hỗn hợp + `:is(.assignment-editor, .assignment-preview)` / `.record-row:not(.my-products-row):not(.workspace-record-row)` (`styles.css` từ 8.456 dòng xuống 7.370 dòng trước Prettier). Ghi chú rõ về phạm vi `[data-admin-ui='true']`: 18 rule `[data-admin-ui='true']` đứng độc lập cho class chết (như `.admin-catalog-*`, `.form-steps.draft-stepper*`) và 2 nhánh selector chết trên rule hỗn hợp (`[data-admin-ui='true'] .password-page`, `[data-admin-ui='true'] .form-steps button`) đã được dọn theo class chết, còn toàn bộ ~137 rule `[data-admin-ui='true']` đang dùng vẫn giữ nguyên cơ chế định phạm vi không tái cấu trúc.
- Kiểm chứng sau chỉnh sửa cuối:
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm --filter @ocop/web typecheck` & `pnpm --filter @ocop/web exec tsc --noEmit -p tsconfig.form-tests.json`: PASS.
  - `pnpm --filter @ocop/web build` (`dist/assets/index-B5RQOHeO.css` 177.74 kB + `dist/assets/image-preview-dialog-DxUxRk7Q.css` 10.26 kB, kèm bundle SSR): PASS.
  - Web unit tests: 15 suites, 92/92 PASS; 9/9 `.check.mjs` scripts: PASS.
  - `PRINT_CHECK_URL=http://localhost:5173 node apps/web/test/print-layout.check.cjs`: PASS (cả 2 phiếu `registration` và `results` ở 320–1440px và PDF A4 1 trang).
  - Kiểm tra giao diện trực tiếp bằng MCP `agent-desktop` trên Edge (`http://localhost:5173` với backend PostgreSQL cục bộ `127.0.0.1:5432/ocop_local_test`): xác nhận `/`, `/products`, `/products/seed-product-04` (bề rộng `.container` và thẻ giữ nguyên), `/403` (`h1` hiển thị đúng `sm:text-4xl` và `mb-0` không cần `!`), `/my/products`, `/my/products/new` (`ProductDraftEditor`), `/account`, `/admin` (`AdminDashboardPage`), `/admin/products`, `/admin/products/seed-product-04` (tab Thông tin và Kết quả với `h3 mb-0` + `.status-badge whitespace-normal!`), `/admin/users`, Lightbox (`yet-another-react-lightbox`) và xem trước bản in (`/print/products/seed-product-04/registration`) không lỗi bố cục hay tràn chữ.

### Ticket `#80`: Tách bảng định kiểu thành 4 phân vùng CSS theo miền (Đã xong)
- Tách [styles.css](apps/web/src/styles.css) thành 4 phân vùng trong `apps/web/src/styles/` và giữ [styles.css](apps/web/src/styles.css) làm điểm nạp `@import` tuần tự duy nhất (6 dòng `@import`: `tailwindcss`, `tw-animate-css`, `./styles/tokens.css`, `./styles/public.css`, `./styles/workspace.css`, `./styles/print.css`):
  - [tokens.css](apps/web/src/styles/tokens.css): `@theme inline`, `:root`, `@layer base`, `@layer components` nền (`.button`), `[data-slot='combobox-input']`, các primitive dùng chung (`.container`, `.section`, `.skip-link`, `.record-*`, `.empty-media`, `.pagination`, `.route-panel`, skeleton, toàn bộ hệ `.status-badge`/`.status-*` theo đúng thứ tự cascade, `yarl__thumbnails_vignette`).
  - [public.css](apps/web/src/styles/public.css): header, footer, trang chủ, danh mục công khai (`/products`) và chi tiết sản phẩm công khai (`/products/$id`).
  - [workspace.css](apps/web/src/styles/workspace.css): khung xác thực, application shell/sidebar, `[data-admin-ui='true']`, tài khoản, người dùng, giám khảo, quản trị, dossier tệp và trình soạn thảo bản nháp.
  - [print.css](apps/web/src/styles/print.css): thanh công cụ xem trước bản in, phiếu in OCOP A4, quy tắc `@media screen` cho bản xem trước in và toàn bộ `@media print` (nạp cuối cùng).
- Rà soát và tách chọn lọc bộ chọn trùng (`.text-link:hover` vào `tokens.css`, `.primary-nav a:hover`/`.footer-grid a:hover` vào `public.css`, giữ nguyên thứ tự hệ `.status-badge` trong `tokens.css`, giữ `.public-catalog .lookup-controls` ở `public.css`) để bảo toàn thứ tự cascade.
- Kiểm chứng sau chỉnh sửa cuối:
  - `pnpm --filter @ocop/web format:check`: PASS.
  - `pnpm --filter @ocop/web typecheck` & `pnpm --filter @ocop/web exec tsc --noEmit -p tsconfig.form-tests.json`: PASS.
  - `pnpm --filter @ocop/web build`: PASS — tạo đúng một stylesheet bundle chính `dist/assets/index-DU54F9to.css` (178.13 kB) + `dist/assets/image-preview-dialog-DxUxRk7Q.css` (10.26 kB), được nhúng trong `dist/index.html` và bundle SSR.
  - Web unit tests: 15 suites, 92/92 PASS; 9/9 `.check.mjs` scripts: PASS.
  - `PRINT_CHECK_URL=http://localhost:5173 node apps/web/test/print-layout.check.cjs`: PASS (`registration` & `results` 320–1440px, PDF A4 1 trang).
  - Kiểm tra giao diện trực tiếp bằng MCP `agent-desktop` trên Edge (`http://localhost:5173`): đối chiếu không sai lệch hiển thị trên `/`, `/products`, `/products/seed-product-04`, `/login`, `/judge` (`JudgeQueuePage`), `/judge/products/seed-product-06` (`JudgeEvaluationPage`), `/admin/registrations` (Chủ trì), `/admin` (`AdminDashboardPage`), `/admin/products`, `/admin/products/seed-product-05` và `/print/products/seed-product-05/registration`.

## 2026-11-23 — Đặc tả 1: Tách tài khoản Người dùng/Nội bộ & RBAC theo bảng `Role` và 8 quyền chi tiết (#68: #70–#74)

Nhánh tích hợp: `feat/specs-68-69`, đặc tả [2026-11-23-roles-single-source-of-truth-spec.md](docs/superpowers/specs/2026-11-23-roles-single-source-of-truth-spec.md). Đã hoàn tất chuỗi Expand–Contract qua 5 ticket `#70`–`#74` (`#70` `61366c8`, `#71` `8623a53`, `#72` `0409b30`, `#73` `81d4684`, `#74` contract migration `0025_contract_drop_legacy_user_rbac`), xóa mã phân quyền di sản (`staff-permissions.ts`, `roles.decorator.ts`, `USER_ROLE`, `LEGACY_STAFF_PERMISSION`), cập nhật `AGENTS.md` và ghi bằng chứng kiểm chứng lên `#7`.

Đã xác minh sau chỉnh sửa cuối trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432/ocop_local_test`):
- `prisma migrate deploy` (lên tới `0025_contract_drop_legacy_user_rbac`): PASS (xóa các cột `users.role`, `users.roles`, `users.staffPermissions`, thu gọn enum `StaffPermission` còn đúng 8 quyền, xóa enum `Role`).
- `pnpm typecheck`: PASS (`@ocop/web` + `@ocop/api`).
- `pnpm --filter @ocop/api lint:check` & `pnpm --filter @ocop/web format:check`: PASS.
- `pnpm build` (API + Web client & SSR): PASS.
- Unit tests: BE (`pnpm --filter @ocop/api test -- --runInBand`) 35 suites, 267/267 tests PASS; Web (`node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`) 15 suites, 92/92 tests PASS; 9/9 `apps/web/test/*.check.mjs` PASS.
- PostgreSQL DB specs (`pnpm --filter @ocop/api test:db`, schema `ocop_test_*` / `ocop_migration_test_*`): toàn bộ 19/19 suites (181/181 tests) PASS, gồm `admin-foundation-migration.db-spec.ts`, `seed.db-spec.ts`, `admin-roles.db-spec.ts`, `staff-access.db-spec.ts`, `workflow-issues-6-to-13.db-spec.ts`, `admin-users.db-spec.ts`, `auth.db-spec.ts`, `admin-products.db-spec.ts`, `admin-catalogs.db-spec.ts`, `admin-product-files.db-spec.ts`, `admin-reports-dashboard.db-spec.ts`, `admin-scoring-print.db-spec.ts`, `assignment.db-spec.ts`, `evaluation.db-spec.ts`, `e2e-honey-flow.db-spec.ts`, `openapi.db-spec.ts`, `product-code.db-spec.ts`, `registration-units.db-spec.ts`, `backend.db-spec.ts`.
- Kiểm tra trình duyệt trực tiếp cho `#73` tại `http://localhost:5173`: xác nhận Chủ trì đăng nhập hạ cánh `/admin/registrations`, Quản trị hạ cánh `/admin/products`, tab **Vai trò** ở `/admin/users` tạo/cập nhật vai trò và khóa đúng quyền `ADMIN`, `UserEditorDialog` chọn 1+ `Role` kèm danh sách quyền hiệu lực chỉ đọc, và tài khoản `REGISTRANT` tách biệt hoàn toàn.

## 2026-11-23 — Đặc tả 2: Khóa hợp đồng `AdminProductDetail` (`statusEvents`) & hợp nhất bảng hằng `@ocop/shared` (#69: #75, #76)

Nhánh tích hợp: `feat/specs-68-69` (từ `main`), đặc tả [2026-11-23-admin-product-contract-and-shared-enums-spec.md](docs/superpowers/specs/2026-11-23-admin-product-contract-and-shared-enums-spec.md). Đã đóng `#75` (`6d7e5c0`), `#76` (`4203e19`) và issue cha `#69`; đã ghi bằng chứng lên `#8`.

Đã xác minh sau chỉnh sửa cuối:
- `pnpm --filter @ocop/web format:check`: PASS.
- `pnpm typecheck`: PASS (`@ocop/web` + `@ocop/api`, gồm kiểm tra `@ts-expect-error` thiếu `statusEvents`).
- `pnpm --filter @ocop/api lint:check`: PASS.
- `pnpm build`: PASS (API + Web client/SSR).
- `pnpm --filter @ocop/api test -- --runInBand`: 35 suites, 266/266 tests PASS (bao gồm `shared-contract.spec.ts`).
- `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`: 14 suites, 90/90 tests PASS (bao gồm `shared-contract.test.ts`); 9/9 `apps/web/test/*.check.mjs` PASS.
- DB specs trên PostgreSQL cục bộ cô lập (`127.0.0.1:5432/ocop_local_test`, schema tạm): `test/admin-products.db-spec.ts` (11/11 PASS, gồm kiểm tra 5 `statusEvents`), `test/e2e-honey-flow.db-spec.ts` (PASS), `test/admin-catalogs.db-spec.ts` (11/11 PASS), `test/openapi.db-spec.ts` & `test/admin-scoring-print.db-spec.ts` (4/4 PASS).
- Kiểm tra trình duyệt trực tiếp (`/admin/products/seed-product-01?tab=progress`) cho **Chủ trì** (`viewer@ocop.test`) và **Quản trị** (`admin@ocop.test`): hiển thị đủ 5 sự kiện chuyển trạng thái và người thực hiện.

## 2026-11-22 — Hạ tầng DevOps Podman, Redis, Ops, Backup & Bảo mật (#61–#67)

Nhánh tích hợp: `feat/devops-podman-system` (từ `main`), đặc tả [2026-11-22-devops-podman-system-design.md](docs/superpowers/specs/2026-11-22-devops-podman-system-design.md). Toàn bộ 7 ticket (#61–#67) đã triển khai và đóng trên GitHub kèm bằng chứng.

Đã xác minh sau các chỉnh sửa cuối:
- Repo (`feat/devops-podman-system`):
  - `pnpm --filter @ocop/api lint:check`: PASS.
  - `pnpm build` (API + Web client/SSR): PASS.
  - `pnpm typecheck`: PASS.
  - `pnpm --filter @ocop/api test -- --runInBand`: PASS (34 suites, 263/263 tests — bao gồm RedisService, RedisThrottlerStorage, HealthService, PublicCache và fallback RAM khi không bật/lỗi Redis).
  - `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`: PASS (13 suites, 87/87 tests) và 9/9 `apps/web/test/*.check.mjs` PASS.
  - `.github/workflows/ci-cd.yml`: kiểm tra cú pháp YAML sạch (`js-yaml@3.15.2`); `git diff --check main..feat/devops-podman-system` PASS, 0 bí mật lộ trong diff.
- VPS `ocop-cloud` (Rootless Podman user `dev`):
  - Redis (`/srv/apps/redis/compose.yaml`, `127.0.0.1:6379`): `Up (healthy)`, `redis-cli ping` → `PONG`.
  - Production OCOP (`/srv/apps/cham-diem-ocop/`): 10 tệp minh chứng chuyển sang `/srv/storage/cham-diem-ocop/uploads` (khớp 1-1 `chamdiemocop_prod`, thư mục cũ trong repo trống); `prisma migrate deploy` cập nhật cả `chamdiemocop_prod` và `chamdiemocop_dev` lên `0022_query_optimization_indexes`; `ocop-api` và `ocop-web` chạy `NODE_ENV=production` (`:3030/api/system/health/ready` → `200`, `/docs` → `404`, `:5173` SSR → `200`).
  - Ops (`/srv/apps/ops/`): `caddy` (`:80` → `200`, đã chuyển từ `18080:80` sang `80:80` sau khi chạy `sudo-bootstrap.sh`), `dozzle` (`127.0.0.1:9999` → `200`), `uptime-kuma` v2 (`docker.io/louislam/uptime-kuma:2`, v2.5.12, `127.0.0.1:3001` → `200`, migrate sạch SQLite `kuma.db` từ v1), `beszel` (`docker.io/henrygd/beszel:latest`, v0.21.2, `127.0.0.1:8090` → `200`, `/beszel health` → `ok`), `beszel-agent` (`docker.io/henrygd/beszel-agent:latest`, v0.21.2, `/agent health` → `ok`, kết nối Unix socket `/beszel_socket/beszel.sock`, đọc `/run/user/1000/podman/podman.sock`, giám sát phân vùng `/` `vda2` + `/srv` `vdb` và card mạng `eth0`/`tailscale0`, đã nạp sẵn `BESZEL_KEY` vào `/srv/apps/ops/.env`), `n8n` (`127.0.0.1:5678` → `200`), `backrest` (`127.0.0.1:9898` → `200`).
  - Bảo trì & Backup: `ocop-maintenance.timer` (`02:00` hằng ngày) đã bật; `backup-maintenance.sh` dọn `pending_auth` và dump 3 DB (`chamdiemocop_prod`, `chamdiemocop_dev`, `kh2959`); Restic repo `/repos/ocop-vps` đã tạo snapshot `4564a227` và kiểm tra khôi phục thử khớp SHA-256.
  - Gia cố mạng: SeaweedFS (`8333, 8888, 9333, 12535, 23646`), PostgreSQL (`5432`), Redis (`6379`), KH2959 API (`3045`) đều bind `127.0.0.1`; toàn bộ container đã giới hạn log `json-file` (`10m` x 3); `ip_unprivileged_port_start=80`, Tailscale và Fail2ban đã kích hoạt qua `sudo-bootstrap.sh`.

Chưa thực hiện / Cần cấu hình tiếp:
- Khai báo đúng GitHub Repository Secrets (`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`) tại Settings → Secrets and variables → Actions cho job `deploy` trên GitHub Actions.

## 2026-11-22 — Kho tệp HTTP trên VPS

- Khảo sát [SFTPGo, Zipline, Dufs, SeaweedFS, RustFS và Garage](docs/research/2026-11-22-vps-file-storage.md) cho ảnh, video và PDF. Đối chiếu giao diện web, API cho nhiều dự án, quyền đọc tệp và cách upload trực tiếp khi backend chỉ lưu liên kết.
- Kết quả dựa trên mã nguồn và tài liệu. Việc tải lên, đọc lại và kiểm tra quyền trên VPS của dự án chưa được thử nghiệm.
- Đối chiếu benchmark S3 ngắn với báo cáo RustFS chạm giới hạn bộ nhớ khi quét kho lớn. Bản khảo sát ghi rõ phiên bản, tải thử và giới hạn của số liệu. Chưa đo RAM dài hạn trên VPS.

## 2026-11-20: Finish Google profile response handling (#54)

Scope: keep the Google profile completion request tied to its current attempt.
Invalidate the attempt during unmount or replacement so late responses cannot
change the pending OTP session, navigate, or show a stale error.

- `node apps/web/test/api-integration.check.mjs` reproduced the OTP session
  overwrite with passive cleanup, then passed with layout cleanup. The regression
  also checks that the abandoned form does not navigate. Active submission and
  existing Google callback cases passed.
- Web format check, typecheck, client and SSR build, 87 unit tests and all nine
  web check scripts passed. `git diff --check` passed.
- Independent review reran the integration check and verified the final cleanup
  timing. Google Identity and HTTP responses were mocked in these checks.

## 2026-11-20: Verify workspace and publish to main

Scope: commit the current OCOP API, web, tests and project documentation to
`origin/main`. Local configuration and scratch files are excluded.

- Fixed the red organization-units pagination baseline without changing the DB test.
  A JavaScript-safe offset above the DB limit returns an empty page and the filtered
  total. Unsafe offsets still return 400. All four focused pagination cases passed.
- With user approval, updated one detail-page SSR assertion to check the actual
  `/products` link, arrow SVG and label. The dedicated check and all nine web scripts passed.
- `pnpm typecheck`, `pnpm build`, backend lint, web formatting and staged diff checks passed.
- Backend unit tests: 28 suites, 227 passed. Web unit tests: 13 suites, 87 passed.
- `pnpm --filter @ocop/api test:db`: 18 suites, 177 passed in 1927.99 s.
- Built API smoke check: liveness and readiness both returned HTTP 200. Swagger pages
  returned 404 in production mode. The built web server passed its startup check.
- Independent review covered session cache isolation, auth, migration 0022, transaction
  lock ordering and the pagination fix. No push blockers were found.

Outside this verification: production deployment and applying migration `0022` to
production. The pre-existing Google profile completion flow after unmount remains
outside this change.

## 2026-11-20: Chuyển trang tra cứu sang lưới sản phẩm

Objective: replace the `/products` single-column result list with a responsive marketplace-style product grid.

Scope: product card layout, image sizing, card information hierarchy, and loading skeleton layout. Keep existing filters, image preview, product detail links, ratings, pagination, and empty/error states working.

Excluded: API/data changes, detail-page changes, and unrelated routes. Completion requires web/API type checks, formatting/diff checks, and desktop plus narrow viewport visual review.

Status: complete.

Verified:
- Direct TypeScript checks passed in `apps/web` and `apps/be`.
- Prettier check passed for the catalog page and stylesheet; `git diff --check` passed.
- agent-desktop review at 1467px and 546px browser widths confirmed four-column desktop cards, a single-column narrow layout, and preserved product imagery/fallbacks and card details.

Not verified:
- Automated UI tests were not run.

## 2026-11-20: Follow-up visual corrections for public product pages

Objective: complete the approved `/products` image fallback and card hierarchy work, fix search control alignment, and improve the public product detail header.

Scope: public catalog fallback for missing/failed images; compact card layout, readable secondary facts, and a single title link; 36px desktop lookup controls with 44px touch targets; larger back icon and public record code/date on detail pages.

Excluded: API/data model changes and changes to unrelated routes. Completion requires web and API TypeScript checks plus desktop and narrow viewport visual review.

Status: complete.

Verified:
- `node node_modules/typescript/bin/tsc --noEmit` passed in `apps/web` and `apps/be`.
- Prettier check passed for the two public product pages and `styles.css`; `git diff --check` passed.
- agent-desktop review at desktop and narrow widths confirmed aligned lookup controls, touch-sized fields/buttons, image fallbacks, grouped product facts, and no horizontal scrolling.

Not verified:
- The repository `pnpm typecheck` wrapper failed with `Error: spawn EPERM` when pnpm tried to launch child processes; the same web/API TypeScript checks passed by invoking each installed compiler directly.
- Automated UI tests were not run.

## 2026-11-20: Tickets #58, #52, #53, #54, #55, #56, #57

Scope: Implemented Tickets #58 -> #52 -> #53 -> #54 -> #55 -> #56 -> #57 sequentially in minimal diffs while preserving existing workspace changes (no git commits, pushes, GitHub comments, or issue closures performed).

### Per-ticket summary & touched files

1. **#58 — Cache tệp riêng tư**
   - Files: `apps/web/src/lib/session-contract.ts` (`getSessionScope`), `apps/web/src/lib/query-client.ts`, `apps/web/src/lib/private-attachment-cache.ts`, `apps/web/src/pages/registrant/AttachmentLink.tsx`, `apps/web/src/components/image-preview-dialog.tsx`, `apps/web/src/pages/judge/JudgeEvaluationPage.tsx`, `apps/web/test/private-attachment-cache.test.ts`.
   - Independent review (`c3122a9c-3011-448a-8dbd-5fa2a294d2b2`): PASS; added `!sessionScope` unauthenticated-unmount guard and rotated-token cache invalidation assertion afterward, then re-verified.
2. **#52 — Sắp xếp danh sách quản trị**
   - Files: `apps/be/src/prisma/order-by.ts` (`resolveOrderBy`, `OrderByBuilder`), `apps/be/src/repositories/admin-users.repository.ts`, `apps/be/src/repositories/admin-catalogs.repository.ts`, `apps/be/src/repositories/admin-sorting.spec.ts`, `apps/be/test/admin-users.db-spec.ts`, `apps/be/test/admin-catalogs.db-spec.ts`.
   - Verified default order, lone `sortDirection` preservation, tie-breakers across two pages, and shared `listLocalities` across `/admin/localities` and `/localities`.
3. **#53 — Làm phẳng xử lý backend**
   - Files: `apps/be/src/filters/api-exception.filter.ts` (`PRISMA_ERROR_RESPONSES`, `extractHttpExceptionMessage`, `resolveErrorResponse`), `apps/be/src/utils/product-files.ts` (`matchesDetectedMime`), `apps/be/src/utils/reporting.ts` (`resolveProductStatusAtAsOf`, `WAITING_REPORT_STATUSES`, `OPEN_BACKLOG_STATUSES`), `apps/be/src/utils/product-files.spec.ts`, `apps/be/src/utils/reporting.spec.ts`.
4. **#54 — Refactor frontend**
   - Files: `apps/web/src/lib/session-contract.ts` (`LEGACY_ROLE_PERMISSIONS`, `resolveStaffPermissions`), `apps/web/src/lib/private-attachment-cache.ts` (`async/await`), `apps/web/src/api/base-request.ts` (`async/await` Blob error parse), `apps/web/src/components/google-sign-in.tsx` (`async/await` + stale/duplicate callback guard), `apps/web/src/queries/admin-users.ts` (`async/await`), `apps/web/src/lib/judge-criteria-groups.ts` (`groupJudgeCriteria`), `apps/web/src/pages/judge/JudgeEvaluationPage.tsx`, `apps/web/src/pages/admin/AdminProductDetailPage.tsx` (`ADMIN_MODAL_DIALOG_CONFIG`, `getOwnerPendingResultMessage`), `apps/web/test/session-contract.test.ts`, `apps/web/test/judge-criteria-groups.test.ts`.
5. **#55 — Sắp xếp các danh sách nghiệp vụ**
   - Files: `apps/be/src/repositories/products.repository.ts`, `apps/be/src/repositories/admin/admin-products.repository.ts`, `apps/be/src/repositories/admin/admin-scoring.repository.ts` (also fixed pre-existing broken SQL join `criteria_sets` / `criteria.setId` in `sortBy=scope`), `apps/be/src/repositories/evaluations.repository.ts` (`JUDGE_QUEUE_SQL_ORDER_BY` + `JUDGE_QUEUE_PRISMA_ORDER_BY`), `apps/be/src/repositories/business-sorting.spec.ts`, `apps/be/test/admin-products.db-spec.ts`, `apps/be/test/admin-scoring-print.db-spec.ts`, `apps/be/test/evaluation.db-spec.ts`.
6. **#56 — Đổi `.then()` sang `async/await`**
   - Files: `apps/be/src/repositories/products.repository.ts` (`listCategories`, `findPublicById`, `findMine`), `apps/be/src/repositories/admin/admin-products.repository.ts` (`findAdminAttachments`, `productResults`), `apps/be/src/repositories/products.repository.spec.ts`.
7. **#57 — Refactor transaction**
   - Files: `apps/be/src/repositories/products.repository.ts` (`lockAndLoadSubmitProduct`, `writeManagerProductAudit`), `apps/be/src/repositories/evaluations.repository.ts` (`lockAndLoadAssignedEvaluationContext`, `assertEditableEvaluationVersion`, `assertDraftScoresInScope`), `apps/be/src/repositories/admin/admin-assignments.repository.ts` (`assertNoSubmittedScopeChange`, `recomputeAffectedOpenProducts`), `apps/be/src/repositories/admin-catalogs.repository.ts` (`assertCategoryReadyForActivation`, `resolveCategoryAgencySync`, `replaceCategoryAgencies`), `apps/be/src/repositories/admin/admin-analytics.repository.ts` (`buildReportingProductWhere`, `isCategoryCoveredNow`).
   - Independent review (`d300a173-a596-46fd-84e9-394aec936866`): PASS with 0 findings; verified lock ordering, transaction scope, `RepeatableRead` isolation, same `tx` usage, Multer storage contract, `lint:check`, `typecheck`, `build`, 28/28 unit suites (227 passed), and `assignment.db-spec.ts` + `evaluation.db-spec.ts` (19/19 passed).

### Verified after final edits

- Web (`@ocop/web`, after final FE edit in #54):
  - `pnpm --filter @ocop/web format:check`: PASS (`All matched files use Prettier code style!`).
  - `pnpm --filter @ocop/web typecheck` & `pnpm --filter @ocop/web build`: PASS (client + SSR Vite build).
  - `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`: 13 suites, 87 passed, 0 failed.
  - All 9 check scripts under `apps/web/test/*.check.mjs`: 9/9 PASS.
- Backend (`@ocop/api`, after final BE edit in #57):
  - `pnpm --filter @ocop/api run lint:check`: PASS (0 errors, 0 warnings).
  - `pnpm --filter @ocop/api typecheck`: PASS.
  - `pnpm --filter @ocop/api build`: PASS.
  - `pnpm --filter @ocop/api test -- --runInBand`: 28 suites, 227 passed.
  - `pnpm --filter @ocop/api test:db`: 17 suites passed, 1 failed (`176 passed, 1 failed, 177 total`, `1917.952 s`).

### Pre-existing baseline failure / Out-of-scope note

- `apps/be/test/admin-users.db-spec.ts:239` (`H4 organization units › accepts a safe offset at the page number boundary`) fails with HTTP `400` instead of `200` on `?page=9007199254740991&limit=1` because the pre-existing uncommitted `computePaginationSkip` guard in `apps/be/src/dtos/common.dto.ts` intentionally rejects `skip > 2_147_483_647` (`MAX_DB_INT4`) with `400`. Left untouched per test-modification rules (awaiting user confirmation to update that test's expectation).

## 2026-11-20: Codebase optimization and remediation (Gói 0 -> Gói C)

Scope: Executed `docs/superpowers/specs/2026-11-18-codebase-optimization-and-remediation-spec.md` across Gói 0, Gói A, Gói B, and Gói C (backend query/locking/validation hardening, strict TypeScript + ESLint 0-warning cleanup, optimistic evaluation versioning, `GET /api/my/products` pagination, FE `useAppForm` + `sessionStorage` draft recovery + focus/density normalization, and post-review fixes). User-approved resolutions applied for `MAX_FILE_BYTES = 10 MiB` (`apps/be/src/utils/private-storage.ts`, `apps/be/src/utils/product-files.ts`), empty-evaluation submit guard (`Score at least one assigned subcriterion before submitting`), and keeping partial subcriterion submission allowed (`evaluations.repository.spec.ts:180`, `assignment.db-spec.ts:816`).

### Verified after final edits

- `pnpm --filter @ocop/api format` + `pnpm --filter @ocop/api run lint:check`: 0 errors, 0 warnings.
- `pnpm --filter @ocop/api typecheck` (`strict: true`): exited 0.
- `pnpm --filter @ocop/api build` (`nest build --tsc`): exited 0.
- `pnpm --filter @ocop/api test -- --runInBand`: 26 suites, 217 passed (includes `computePaginationSkip` INT4 overflow unit test in `apps/be/src/dtos/update-validation.spec.ts`).
- `pnpm --filter @ocop/web format:check`: `All matched files use Prettier code style!`
- `pnpm --filter @ocop/web typecheck` & `pnpm --filter @ocop/web build` (`vite build` + `vite build --ssr`): exited 0.
- `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`: 11 suites, 82 passed, 0 failed.
- All 9 FE check scripts under `apps/web/test/*.check.mjs` (`api-boundary`, `api-integration`, `built-server`, `catalog-ssr`, `home-ssr`, `product-detail-ssr`, `proxy`, `router`, `seo-integration`): 9/9 PASS.
- Production BE smoke probe (`NODE_ENV=production PORT=31309 node dist/src/main.js` from `apps/be`): `/api/system/health/live` -> HTTP 200, `/api/system/health/ready` -> HTTP 200, `/docs` -> 404, `/docs-json` -> 404 (process stopped cleanly).

### Verified prior to the 4 post-review fixes (`computePaginationSkip` & `JudgeEvaluationPage.tsx`)

- Full `pnpm --filter @ocop/api test:db -- --runInBand`: 18 suites, 172 passed (`1911.919 s`).
- Independent code & security review (`1ae74964-0590-48bf-b2f7-27bee61b2689`): passed lint/typecheck/216 unit tests and surfaced 4 issues (`JudgeEvaluationPage` background refetch sync, removed-criteria pruning on `sessionStorage` draft restore, empty-note `isDirty` reset, and PostgreSQL `INT4` `skip`/`OFFSET` overflow across remaining paginated endpoints), all 4 fixed afterward.
- Live desktop UI checks via `agent-desktop` (`w-7284546`, `w-3347276`): verified `2px` combobox focus ring & menu on `/judge`, density sizing (`45px` interactive controls on `/my/products` vs `36-37px` on `/judge`), and `sessionStorage` draft persistence across browser reload on `/judge/products/seed-product-08`.

### Not verified / Notes

- `test:db` and the live Chrome UI inspection were not re-run after the final `computePaginationSkip` helper extraction and the 3 `JudgeEvaluationPage.tsx` state-sync/pruning fixes.
- Local dev DB migration `0022_query_optimization_indexes` has not yet been applied to `chamdiemocop_dev` (dev runtime / schema deploy should run `prisma migrate deploy`).

## 2026-11-15: Commit and push current workspace

Scope: commit all project changes and push the current `main` branch to
`origin/main`. Exclude `.scratch/`, which contains temporary browser profiles
and local verification artifacts. No production deployment or production
database migration is included.

Completion criteria: successful build, type checks, runnable startup checks,
relevant automated checks, independent review of sensitive changes, and remote
confirmation of the resulting commit. Record checks that remain incomplete.

### Baseline fixes

- Fixed the built SSR server's default client directory and prevented static
  access to its server bundle. Added `built-server.check.mjs`; it reproduced
  the original asset 404 before the fix and passes after the fix.
- Ran the existing web formatter to resolve the failing formatting baseline.
- With explicit user approval, updated stale session-role fixtures, file count
  and size expectations, auth export expectations, homepage login expectations,
  and the route count for `/my/settings`. Corrected the inactive SCORE assertion.
- Removed extra trailing blank lines reported by `git diff --check`.

### Verified

- `pnpm typecheck`: both workspace apps completed successfully.
- `pnpm build`: both workspace apps completed successfully, including web SSR.
- `pnpm --filter @ocop/web format:check`: `All matched files use Prettier code style!`
- `pnpm --filter @ocop/api test --runInBand`: independent reviewer ran it after
  the fixes; `26 suites, 200 tests passed`.
- `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs`:
  `77 tests passed, 0 failed`.
- `node apps/web/test/api-boundary.check.mjs`, `api-integration.check.mjs`,
  `router.check.mjs`, `proxy.check.mjs`, `home-ssr.check.mjs`,
  `catalog-ssr.check.mjs`, `product-detail-ssr.check.mjs`, and
  `seo-integration.check.mjs` (all under `apps/web/test/`): PASS.
- `node apps/web/test/built-server.check.mjs`: PASS. Independent reviewer also
  confirmed JS/CSS HTTP 200 and blocked `/server/*` variants.
- `pnpm --filter @ocop/api test:db --runTestsByPath test/product-code.db-spec.ts --testNamePattern 'migrates legacy products' --verbose`:
  `1 passed, 1 skipped` (the other test was outside the selected name).
- `pnpm --filter @ocop/api test:db --runTestsByPath test/registration-units.db-spec.ts --verbose`:
  `2 passed` in 46.162 seconds, using an isolated schema.
- `pnpm --filter @ocop/api start:prod` with `PORT=31303`: application started;
  `GET /api/system/health/live` returned HTTP 200 with `data.status: ok`.
  Stopped the temporary startup process afterward.
- Independent review covered authentication/OTP, permissions, migrations
  0019–0021, public result filtering, and SSR. Confirmed SSR blocker was fixed.

### Not verified

- Full `pnpm --filter @ocop/api test:db` run was interrupted after several
  minutes without a completed suite report. The focused DB checks above passed;
  the entire database suite still needs a completed run.
- Production migration, live Google/SMTP, and desktop/mobile visual checks
  were not performed. No release-readiness claim is made.

Next step: complete the full database suite before a production release.

## 2026-12-07 — Tách trang quản trị người dùng, vai trò và đơn vị

- Tách `/admin/users`, `/admin/roles` và `/admin/units` thành ba mục trên thanh bên; giữ quyền `USER_MANAGE`, bộ lọc và thao tác hiện có. Liên kết tab cũ chuyển sang trang tương ứng.
- Đã xác minh: `pnpm --filter @ocop/web build` (web và SSR), `pnpm typecheck`, `node apps/web/test/router.check.mjs` (37 URL, quyền và chuyển hướng), kiểm thử `admin-search.test.ts` (12/12), kiểm tra Prettier trên các tệp giao diện đã sửa. Review độc lập cũng chạy kiểm tra router thành công.
- Chưa xác minh thao tác thực tế trên trình duyệt; không chạy kiểm thử cơ sở dữ liệu vì không thay đổi backend hoặc dữ liệu.

### Kiểm tra trình duyệt 2026-12-07

- Chrome với phiên Quản trị hiện có: cả ba trang tải danh sách; tìm `Giám khảo` được 3 người dùng, `VIEWER` được 1 vai trò, `SCT` được 1 đơn vị. Điều hướng thanh bên bằng bàn phím từ Vai trò sang Đơn vị rồi Người dùng hoạt động. Hai liên kết tab cũ chuyển đến đúng trang và giữ từ khóa.
- Mở được biểu mẫu tạo và sửa trên cả ba trang; gửi biểu mẫu tạo trống hiển thị lỗi trường bắt buộc. Chưa xác minh chuyển từ biểu mẫu người dùng sang quản lý vai trò do thao tác trình duyệt bị gián đoạn.
- Chưa kiểm thử lưu, tạo, xóa, đổi trạng thái, quyền hoặc mật khẩu trên dữ liệu thực: cấu hình kết nối tới cơ sở dữ liệu cloud, chưa xác định môi trường ghi thử biệt lập. Chưa kiểm tra toàn bộ tổ hợp bộ lọc, bố cục di động hoặc dịch vụ thật ngoài các thao tác trên.

## 2026-12-07 — Chuẩn bị phân trang lịch sử hồ sơ

- Mục tiêu: phân trang từ máy chủ cho lịch sử trạng thái và lịch sử cập nhật, công bố kết quả; giao diện tải 5 sự kiện đầu và thêm tối đa 20 sự kiện mỗi lần. Ngoài phạm vi: tìm kiếm, lọc, xuất và thay đổi nghiệp vụ hoặc quyền.
- Tiêu chí hoàn tất: kiểm thử hành vi API, phân quyền, cursor và giao diện; review độc lập; ghi bằng chứng. Chưa thay đổi mã hay dữ liệu.
- Đã chuẩn bị đặc tả và một ticket xuyên suốt trong `docs/superpowers/specs/2026-12-07-phan-trang-lich-su-ho-so-spec.md` và `docs/superpowers/plans/2026-12-07-phan-trang-lich-su-ho-so-tickets.md`.
- Kiểm tra nền: `pnpm typecheck` bị lỗi môi trường `spawn EPERM`; chạy trực tiếp `node node_modules/typescript/bin/tsc --noEmit` trong từng thư mục `apps/web` và `apps/be` đều kết thúc mã 0.
- Chưa đăng đặc tả/ticket: kết nối GitHub thất bại (`proxyconnect ... 127.0.0.1:9` và `TLS handshake timeout`). Cần xác nhận phạm vi kiểm thử, phân chia ticket theo quy trình đã yêu cầu và khôi phục kết nối trước khi đăng; chưa chạy kiểm thử DB hoặc triển khai.
- Cập nhật: người dùng đã xác nhận phạm vi và một ticket. Đã đăng đặc tả #145 và ticket #146 qua kết nối GitHub; `pnpm typecheck` chạy thành công ngoài giới hạn tạo tiến trình. `DATABASE_URL` hiện trỏ tới cổng tunnel cloud `15432`, không chạy test DB với cấu hình đó.
- Đã triển khai bản đầu: hai API lịch sử theo cursor, giới hạn truy vấn chi tiết, dấu hiệu còn dữ liệu, giữ hướng dẫn mở lại, giao diện tải thêm/thu gọn độc lập và migration chỉ mục `0027_product_history_indexes`. Ticket #146 vẫn mở.
- Đã kiểm tra: `pnpm typecheck`, `pnpm build` (web, SSR và API), `pnpm --filter @ocop/api lint:check`, `pnpm --filter @ocop/web format:check`, `node node_modules/prisma/build/index.js validate` (trong `apps/be`) đều mã 0; frontend unit test 153/153; `node apps/web/test/api-boundary.check.mjs` PASS. Kiểm tra trình duyệt với dữ liệu giả: mỗi mục hiển thị 5 dòng, tải thêm thành 12 dòng và thu gọn về 5; focus về đúng nút. Đây không phải kiểm chứng API hay dữ liệu thật.
- Review độc lập phát hiện thiếu báo lỗi tải lại, focus, nhãn, metadata lịch sử và truy vấn kết quả hiện hành; đã sửa. Kiểm tra router độc lập thất bại hai lần với `ReferenceError: module is not defined` tại `react/jsx-runtime.js`; chưa xác định nguyên nhân.
- Chưa kiểm chứng test DB, migration, cursor hoặc phân quyền qua API thật; Docker Desktop chưa có engine. Yêu cầu chạy bộ test backend bị hệ thống xét duyệt tự động từ chối vì cấu hình DB hiện trỏ tới tunnel cloud, có nguy cơ tác động dữ liệu cloud. Cần PostgreSQL cục bộ biệt lập và xác nhận cấu hình trước khi chạy; không chạy test trên tunnel.

### Rà soát cuối ticket #146 — 2026-12-07

- Đọc lại issue #146, đặc tả #145 và bình luận mới nhất (issue chưa có bình luận). Rà soát diff phát hiện và sửa: thêm trạng thái tải tiếp cho trình đọc màn hình và đổi nhãn nút khi đang tải; xóa assertion trùng; bỏ tham số `enabled` luôn là `true`; dùng chung thứ tự sắp xếp giữa truy vấn chi tiết và truy vấn cursor.
- Tinh gọn chỉ mục: `(productId, createdAt, id)` phục vụ sắp xếp/cursor kết quả và bao phủ tiền tố của chỉ mục cũ `(productId, createdAt)`, nên migration tạo hai chỉ mục mới rồi gỡ chỉ mục cũ. `(productId, isCurrent, action)` phục vụ truy vấn kết quả hiện hành. Lịch sử trạng thái dùng chỉ mục unique `(productId, sequence)` hiện có.
- Đã xác minh sau chỉnh sửa cuối: `pnpm build` trả mã 0 (`apps/web build: ✓ built in 722ms`, web và SSR hoàn tất, `apps/be build: Done`); `pnpm --filter @ocop/api lint:check` mã 0; `pnpm --filter @ocop/web format:check` báo `All matched files use Prettier code style!`; chạy trực tiếp `node node_modules/typescript/bin/tsc --noEmit` trong `apps/web` và `apps/be` đều mã 0; `node node_modules/prisma/build/index.js validate` báo schema hợp lệ; `node apps/web/test/api-boundary.check.mjs` PASS.
- Frontend unit test: `node --experimental-transform-types --import ./apps/web/test/register-typescript.mjs --test apps/web/test/*.test.ts scripts/dev-cloud.test.mjs` — 153 passed, 0 failed. Lệnh cần quyền chạy tiến trình con; lần chạy thường bị `spawn EPERM`, lần chạy được xét duyệt hoàn tất mã 0.
- Kiểm tra giao diện với fixture chỉ dùng dữ liệu giả: mỗi mục bắt đầu với 5 sự kiện; tải thêm 20; thử lỗi tải ban đầu và lỗi tải trang sau rồi thử lại; hai mục mở/thu gọn độc lập; bàn phím Enter/Space hoạt động; focus trở về nút mở rộng; trạng thái `role=status` và nhãn nút được cập nhật khi tải. PASS. Không gọi API hoặc DB thật.
- Review độc lập: nhánh Spec không thấy sai khác yêu cầu; nhánh Standards không thấy vi phạm cứng. Gợi ý trùng lặp thứ tự sắp xếp đã được xử lý bằng cách dùng chung cấu hình trong `adminProductDetailSelect`.
- Chưa xác minh: test API/DB, kế hoạch `EXPLAIN`, và chạy migration. Không có PostgreSQL cục bộ biệt lập đang chạy; `DATABASE_URL` của phiên trỏ tunnel cloud cổng `15432`. Không chạy test DB hoặc áp dụng migration.
- `node apps/web/test/router.check.mjs` vẫn lỗi lần thứ ba với `ReferenceError: module is not defined`; stack chuyển từ `react/jsx-runtime.js` sang `use-sync-external-store/shim/with-selector.js`. Nguyên nhân nằm ở cấu hình Vite riêng của check (`configFile: false`, chỉ khai báo một số gói trong `ssr.optimizeDeps`) khiến SSR module runner đánh giá dependency CommonJS chưa được xử lý như ES module. Đã dừng theo quy tắc sau lần lỗi thứ ba; router check chưa PASS.
- Ticket #146 còn mở: chờ PostgreSQL cục bộ biệt lập để chạy DB spec và chờ sửa/cấu hình lại router check. Chưa áp dụng migration, chưa xác minh cursor/phân quyền qua API thật, và chưa đủ bằng chứng để đóng ticket.
- Đã đăng bình luận bằng chứng lên #146 qua GitHub connector: https://github.com/tuyennd99/cham-diem-ocop/issues/146#issuecomment-7486113734. Ticket vẫn mở; lệnh gh CLI không kết nối được GitHub API qua proxy.

## 2026-12-07 — Khoảng cách trường biểu mẫu một cột

- Bỏ hàng trống làm nhân đôi khoảng cách ở các trường trực tiếp trong `account-form` và biểu mẫu đơn vị đăng ký; giữ subgrid căn lỗi trong lưới nhiều cột. Rà soát các biểu mẫu người dùng, mật khẩu, vai trò, đơn vị và cài đặt dùng chung bố cục trường.
- Đã xác minh: `pnpm --filter @ocop/web typecheck`, `pnpm --filter @ocop/web format:check`, `pnpm --filter @ocop/web build` đều mã 0. `form-spacing.check.cjs` PASS tại 375px và 1440px, gồm trường có lỗi và căn hai cột; `ui-a11y-density.check.cjs` chạy riêng báo `ALL #109 UI A11Y & DENSITY CHECKS PASSED`. Một lượt chạy đồng thời với build thất bại ở kiểm tra focus; chạy riêng lại đạt.
- Kiểm tra trình duyệt dùng fixture và API giả, chưa xác minh thao tác lưu hoặc dữ liệu thật; không thay đổi backend hay chạy test DB.

## 2026-12-07 — Sắp xếp vai trò và đơn vị theo tên

- Bỏ cột và ô nhập thứ tự ở hai trang; sắp xếp mặc định theo tên tại danh sách, danh sách chọn và vai trò gắn tài khoản. Giữ cột dữ liệu và API sắp theo thứ tự cũ; biểu mẫu sửa không gửi lại giá trị thứ tự, đơn vị mới gửi 0 theo hợp đồng API hiện tại.
- Kiểm tra nền: `pnpm typecheck` ban đầu gặp `spawn EPERM`, chạy lại ngoài giới hạn tạo tiến trình mã 0; lint backend và format frontend mã 0; test biểu mẫu 4/4.
- Sau thay đổi: `pnpm typecheck`, `pnpm build`, `pnpm --filter @ocop/api lint:check`, `pnpm --filter @ocop/web format:check` mã 0. Backend `admin-sorting.spec.ts`: 5/5; toàn bộ frontend unit test và `scripts/dev-cloud.test.mjs`: 153/153. Review độc lập phát hiện danh sách sửa tài khoản có thể thêm mục đang gắn xuống cuối; đã sửa và review lại.
- Trình duyệt: danh sách vai trò và đơn vị hiển thị theo tên, không còn cột thứ tự; biểu mẫu tạo không có ô thứ tự. Chỉ xem, không tạo hay cập nhật dữ liệu thật.
- Chưa kiểm thử API qua PostgreSQL biệt lập hoặc lưu biểu mẫu thật; cấu hình hiện có trỏ tới tunnel cloud. Thứ tự tên có dấu từ PostgreSQL phụ thuộc collation, trong khi danh sách gộp mục đang gắn ở biểu mẫu sửa tài khoản dùng locale tiếng Việt; chưa xác minh thống nhất với mọi cấu hình DB.

## 2026-12-07 — Trạng thái chờ trên nút gọi API

- Mục tiêu: rà soát các nút chủ động gọi API, thêm spinner trong nút và ngăn thao tác lặp khi chờ; giữ giao diện và nghiệp vụ hiện có. Ngoài phạm vi: tải nền không bắt đầu từ nút, dịch vụ hoặc dữ liệu backend.
- Tiêu chí: trạng thái chờ gắn đúng thao tác, kết thúc khi thành công hoặc lỗi; kiểm tra frontend và trình duyệt với API giả. Nền: typecheck, format và API boundary đều đạt.

### Kiểm tra ngày 2026-12-08

- Đã nối loading trong nút cho thao tác thử lại, mở tệp, tải thêm lịch sử và phân trang máy chủ; dùng lại `Button`, bổ sung thông báo trạng thái bận, giữ lỗi khi thử lại, bảo toàn nháp phiếu chấm nếu tải lại thất bại.
- Đã xác minh: `pnpm --filter @ocop/web typecheck`, `pnpm --filter @ocop/web format:check`, `pnpm --filter @ocop/web build`, `node apps/web/test/api-boundary.check.mjs`, `node apps/web/test/catalog-ssr.check.mjs` đều mã 0. Unit test frontend: 153/153 đạt.
- Kiểm tra trình duyệt với API giả: `button-loading`, `retry-loading`, `print-retry`, `product-detail-retry`, `pagination-loading` (375px và 1440px), `table-pagination`, `ui-a11y-density` đều PASS. Review độc lập đã kiểm tra thay đổi và tự chạy typecheck; đã sửa các vấn đề review phát hiện.
- Chưa xác minh spinner phân trang trên trang `/my/settings`: `pagination-loading-pages.check.cjs` thất bại ba lần vì trang thử nghiệm chỉ hiện “Bỏ qua điều hướng”, không thấy nút “Trang sau”. Đã dừng theo quy định; giả thuyết fixture thiếu điều kiện khởi tạo/hydration, chưa xác nhận nguyên nhân. Bước tiếp theo: điều tra fixture và chạy lại sau khi có điều kiện khắc phục.
- Chưa kiểm tra API hoặc dữ liệu thật; nút Google do SDK render ngoài `Button` của dự án. Không chạy DB hay thay đổi dữ liệu.

## 2026-12-07 — Thống nhất phông chữ mã trên giao diện

- Bỏ phông chữ đơn cách khỏi mã vai trò, quyền, đơn vị, sự kiện, tài khoản và bộ tiêu chí; mã hồ sơ đã dùng phông giao diện. Giữ nhãn và quy tắc vai trò hệ thống.
- Đã xác minh: `pnpm --filter @ocop/web build` (web và SSR) và `pnpm --filter @ocop/web typecheck` mã 0; `git diff --check` trên các tệp liên quan mã 0.
- Kiểm tra `pnpm --filter @ocop/web format:check` đạt trước khi sửa, nhưng lượt sau báo lỗi định dạng tại các tệp đang có thay đổi đồng thời. Chưa kiểm tra trực quan trên trình duyệt.
