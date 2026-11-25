# Progress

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
