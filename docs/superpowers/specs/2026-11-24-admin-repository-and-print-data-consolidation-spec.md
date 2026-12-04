# Đặc tả: Xóa module chuyển tiếp `AdminRepository`, Tách `AdminService` theo miền, Hợp nhất `PrintDataService` và Tách `RegistrationUnits`

**Trạng thái:** Đã chốt thiết kế với người dùng. Sẵn sàng triển khai trên nhánh backend độc lập (`apps/be`, 0 migration DB, giữ nguyên 100% HTTP contract và không chạm `apps/web` hay `@ocop/shared`).

---

## Problem Statement

Trên backend (`@ocop/api`), đợt tách Gói C trước đây dừng giữa chừng đã để lại bốn điểm phân tầng mỏng (`shallow`), nhân đôi vòng đời DI và lệch trách nhiệm miền:

1. **`AdminRepository` là một facade chuyển tiếp thuần 314 dòng và tự `new` đè lên 4 provider DI**:
   - Toàn bộ 27/27 phương thức trong `apps/be/src/repositories/admin.repository.ts` chỉ chuyển tiếp 1-1 sang 4 sub-repository (`AdminProductsRepository`, `AdminAssignmentsRepository`, `AdminScoringRepository`, `AdminAnalyticsRepository`).
   - Dù cả 4 sub-repository đã được đăng ký làm provider `@Injectable()` trong `apps/be/src/repositories/index.ts`, constructor của `AdminRepository` lại gọi `new AdminProductsRepository(this.prisma)`, `new AdminAssignmentsRepository(...)`, `new AdminScoringRepository(...)` và `new AdminAnalyticsRepository(...)` bằng tay — tạo ra 2 bản thể song song cho mỗi sub-repository trong ứng dụng NestJS (trong đó 3/4 bản thể do NestJS khởi tạo hoàn toàn bị bỏ không).
2. **`PrintDataService` bị bỏ dở 4/6 hàm trong khi `AdminService` chép trùng đủ 6 hàm in**:
   - `apps/be/src/services/print-data.service.ts` (74 dòng) mới chỉ được `MyProductsController` dùng 2/6 phương thức; 4 phương thức in cho nhân sự chưa có caller nào.
   - Ở chiều ngược lại, `apps/be/src/services/admin.service.ts` giữ bản sao của cả 6 phương thức in (~100 dòng), trong đó `myProductRegistrationPrintData` và `myProductResultsPrintData` là mã chết (0 caller), còn 4 hàm in nhân sự chép lặp logic `NotFoundException` và gọi thẳng xuống `AdminRepository`.
3. **Logic quản lý tài khoản Nhân sự/Giám khảo nằm lạc trong `AdminAssignmentsRepository` và `AdminController`, còn `AdminService` phình tới 784 dòng ôm 4 miền**:
   - Route `PUT /admin/users/:id/staff-access` và 5 route cũ `/admin/judges/*` (đều thao tác trên bảng `users` qua `utils/staff-access.ts`, không liên quan tới bảng phân công) đang nằm rải ở `AdminController` → `AdminService` → `AdminAssignmentsRepository` (~270 dòng User CRUD), tách rời khỏi `AdminUsersController` / `AdminUsersService` / `AdminUsersRepository` (vốn sở hữu mọi thao tác tài khoản `/admin/users/*`).
   - `AdminService` (784 dòng) gộp chung 4 miền khác nhau (Hồ sơ quản trị & duyệt/công bố, Tổng quan & Báo cáo, Bộ tiêu chí & Phiếu chấm, Phân công cũ & Tài khoản Giám khảo), khiến mọi controller quản trị đều phụ thuộc vào một điểm phình duy nhất.
4. **Module `RegistrationUnit` (Đơn vị đăng ký của Người dùng) bị ghép lạc vào `ProductsService` và `ProductsRepository`**:
   - `MyRegistrationUnitsController` hiện tiêm `ProductsService` (646 dòng, mang theo `RedisService`, thư mục lưu tệp `storageRoot()`, xử lý upload và quy trình hồ sơ) chỉ để gọi 4 hàm CRUD `RegistrationUnit` (~60 dòng ở `ProductsService` + ~80 dòng ở `ProductsRepository`) hoàn toàn độc lập với `Product`.

---

## Solution

Loại bỏ các facade mỏng và đưa từng nhóm năng lực về đúng module miền sâu (`deep module`), **giữ `AppModule` phẳng** (đăng ký trực tiếp trong `appControllers`, `appServices`, `appRepositories` theo YAGNI) và **bảo toàn 100% hợp đồng HTTP, Swagger/OpenAPI, DTO và mọi kiểm thử DB hiện có**:

1. **Hợp nhất duy nhất 1 module In ấn (`PrintDataService`) cho 6 luồng in của Người dùng, Chủ trì, Giám khảo (qua `/admin/*`) và Quản trị**:
   - `PrintDataService` nhận `principal: AuthenticatedPrincipal` cho 4 luồng nhân sự (áp dụng nguyên vẹn kiểm tra phân quyền phòng thủ chiều sâu `accessOf(principal)` / `ForbiddenException('Insufficient role')`) và `registrantId: string` cho 2 luồng của Người dùng.
   - `AdminProductsController` và `AdminScoringController` tiêm trực tiếp `PrintDataService`; xóa sạch 6 hàm in trùng/chết khỏi `AdminService`.
   - Giữ riêng `EvaluationsService.getEvaluationPrintData(judgeId, productId)` vì thuộc seam chấm điểm của Giám khảo tra theo cặp `(judgeId, productId)` và kiểm tra quyền phân công.
2. **Tách độc lập module `RegistrationUnits` (`RegistrationUnitsService` + `RegistrationUnitsRepository`)**:
   - Tách 4 thao tác CRUD Đơn vị đăng ký cùng hàm chuẩn hóa chuỗi khỏi `ProductsService` và `ProductsRepository` sang `RegistrationUnitsService` và `RegistrationUnitsRepository`.
   - `MyRegistrationUnitsController` tiêm `RegistrationUnitsService` trực tiếp, tách hoàn toàn khỏi `ProductsService`, lưu trữ tệp và Redis.
3. **Đưa toàn bộ thao tác tài khoản Nhân sự/Giám khảo về một nguồn sự thật duy nhất (`AdminUsers`) mà vẫn giữ nguyên 100% HTTP contract**:
   - Chuyển `updateStaffAccess` cùng 5 thao tác tài khoản Giám khảo cũ (`listJudges`, `createJudge`, `updateJudge`, `deactivateJudge`, `resetJudgePassword`) từ `AdminAssignmentsRepository` (~270 dòng) sang `AdminUsersRepository` và `AdminUsersService`.
   - Chuyển route `PUT /admin/users/:id/staff-access` từ `AdminController` sang `AdminUsersController` (giữ nguyên đường dẫn `/api/admin/users/:id/staff-access`, `@Permissions(STAFF_PERMISSION.USER_MANAGE)`, DTO và response).
   - Giữ nguyên 5 route `/admin/judges/*` trên `AdminController` (không phá 5 bộ DB test hiện hữu), đổi sang tiêm và gọi thẳng `AdminUsersService`.
4. **Xóa `AdminRepository` (314 dòng) và tách `AdminService` thành 4 service theo đúng 4 sub-repository DI hiện hữu**:
   - Xóa hoàn toàn `apps/be/src/repositories/admin.repository.ts` và gỡ khỏi `appRepositories`.
   - Xóa `apps/be/src/services/admin.service.ts`, thay bằng 4 service chuyên trách tiêm trực tiếp 4 sub-repository DI (mỗi sub-repository chỉ còn đúng **1 instance duy nhất** trong NestJS container):
     - `AdminProductsService`: hồ sơ quản trị, duyệt/trả/công bố/mở lại, danh sách giám khảo đủ điều kiện, thêm/gỡ phân công giám khảo theo hồ sơ và mở lại phiếu chấm (tiêm `AdminProductsRepository`, `AdminAssignmentsRepository`, `@Optional() RedisService`).
     - `AdminAnalyticsService`: Tổng quan (`dashboard`) và 2 báo cáo (`registrationsReport`, `resultsReport`) (tiêm `AdminAnalyticsRepository`).
     - `AdminScoringService`: danh sách/chi tiết bộ tiêu chí và danh sách phiếu chấm (tiêm `AdminScoringRepository`).
     - `AdminAssignmentsService`: danh sách và thay thế phân công cũ theo phân loại (`/admin/assignments`) (tiêm `AdminAssignmentsRepository`, `@Optional() RedisService`).

---

## User Stories

1. Là kỹ sư backend bảo trì luồng in biểu mẫu (Mẫu số 01, bảng tổng hợp kết quả, phiếu chấm, bộ tiêu chí trống), tôi muốn mọi luồng in của Người dùng và Nhân sự đi qua duy nhất `PrintDataService` để không bao giờ phải sửa 2 bản sao song song hay vấp phải hàm chết.
2. Là kỹ sư backend phát triển tính năng Đơn vị đăng ký (`/my/registration-units`), tôi muốn `MyRegistrationUnitsController` gọi một `RegistrationUnitsService` / `RegistrationUnitsRepository` gọn nhẹ thay vì kéo theo toàn bộ `ProductsService` (file storage, Redis, quy trình hồ sơ).
3. Là kỹ sư backend bảo trì tài khoản Nhân sự và Giám khảo, tôi muốn mọi thao tác tạo, sửa, khóa, đặt lại mật khẩu và cập nhật vai trò/đơn vị công tác (`staff-access` và `/admin/judges/*`) tập trung duy nhất tại `AdminUsersService` + `AdminUsersRepository`, trong khi 100% HTTP route và 5 bộ DB test cũ tiếp tục xanh nguyên vẹn.
4. Là kỹ sư backend thêm hoặc sửa nghiệp vụ quản trị (hồ sơ, tổng quan/báo cáo, phiếu chấm, phân công), tôi muốn tiêm đúng service và sub-repository của miền đó qua NestJS DI thay vì đi vòng qua lớp `AdminRepository` chuyển tiếp 314 dòng và lớp `AdminService` 784 dòng.

---

## Implementation Decisions

### 1. Sơ đồ phụ thuộc đích (giữ `AppModule` phẳng)

- **Print Data**:
  - `PrintDataService(scoring: AdminScoringRepository)`
  - Interface công khai:
    ```ts
    export class PrintDataService {
      myProductRegistrationPrintData(productId: string, registrantId: string);
      myProductResultsPrintData(productId: string, registrantId: string);
      getCriteriaSetPrintData(id: string, principal: AuthenticatedPrincipal);
      getEvaluationPrintData(evaluationId: string, principal: AuthenticatedPrincipal);
      productRegistrationPrintData(productId: string, principal: AuthenticatedPrincipal);
      productResultsPrintData(productId: string, principal: AuthenticatedPrincipal);
    }
    ```
  - Dùng chung một helper nhỏ `resolveStaffScoringAccess(principal)` giữa `PrintDataService` và `AdminScoringService` để kiểm tra quyền phòng thủ chiều sâu (`PRODUCT_WRITE_ON_BEHALF`, `ADMIN_VIEW`, `PRODUCT_SCORE`; ném `ForbiddenException('Insufficient role')` khi không thỏa).
  - Caller: `MyProductsController`, `AdminProductsController`, `AdminScoringController`.
  - Giữ nguyên `EvaluationsService.getEvaluationPrintData(judgeId, productId)` (seam riêng của Giám khảo theo `(judgeId, productId)`).

- **Registration Units**:
  - `RegistrationUnitsRepository(prisma: PrismaService)`: `list(registrantId)`, `create(registrantId, input)`, `update(id, registrantId, input)`, `remove(id, registrantId)` (dùng sẵn `REGISTRATION_UNIT_SELECT` trong `apps/be/src/prisma/selects.ts`).
  - `RegistrationUnitsService(repository: RegistrationUnitsRepository)`: giữ nguyên chuẩn hóa chuỗi bắt buộc (`requiredText`, `trim`, rỗng thành `null` cho `localityCode` và `phone`) và `NotFoundException('Registration unit not found')`.
  - Caller: `MyRegistrationUnitsController`. Đăng ký cả 2 vào `repositories/index.ts` và `services/index.ts`.

- **Admin Users & Legacy Judge Accounts**:
  - `AdminUsersRepository` nhận thêm 6 phương thức tài khoản từ `AdminAssignmentsRepository`: `listJudges`, `createJudge`, `updateJudge`, `deactivateJudge`, `resetJudgePassword`, `updateStaffAccess` (dùng sẵn `utils/staff-access.ts`, giữ nguyên toàn bộ transaction lock, audit action `judge.create` / `judge.update` / `judge.deactivate` / `judge.password_reset` / `staff_access.update` và kiểm tra hồ sơ mở).
  - `AdminUsersService` nhận thêm 6 phương thức tương ứng (giữ nguyên kiểm tra `reason.trim()`, `fullName.trim()`, `assertPasswordLength`, `hashPassword`, bắt `isUniqueConstraint` → `ConflictException`, `NotFoundException('Judge not found' | 'Staff user not found')`).
  - `AdminUsersController` tiếp nhận route `@Put('users/:id/staff-access')` từ `AdminController` (đường dẫn HTTP, guard `@Permissions(STAFF_PERMISSION.USER_MANAGE)` và DTO `UpdateStaffAccessDto` giữ nguyên 100%).
  - `AdminController` giữ nguyên 5 route `/admin/judges*` với đầy đủ decorator `@ResponseMessage`, DTO và guard hiện hữu, chỉ đổi sang gọi `AdminUsersService`.

- **4 Admin Domain Services thay thế `AdminRepository` + `AdminService`**:
  1. `AdminProductsService(products: AdminProductsRepository, assignments: AdminAssignmentsRepository, @Optional() redis?: RedisService)`:
     - Gồm: `listProducts`, `productDetail`, `productAttachments`, `productResults`, `approveProduct`, `returnProduct`, `publishProductResults`, `reopenProduct`, `listEligibleJudgesForProduct`, `addProductJudgeAssignment`, `removeProductJudgeAssignment`, `reopenEvaluation`.
     - Giữ nguyên kiểm tra phân trang/bộ lọc ngày, `NotFoundException('Product not found')`, `BadRequestException` khi thiếu lý do trả/mở lại, và xóa cache `CACHE_PREFIXES.PUBLIC_PRODUCTS` (bỏ qua xóa cache khi `requiresRestoreConfirmation === true`).
     - Tiêm vào `AdminProductsController` (cùng `ProductsService` và `PrintDataService`).
  2. `AdminAnalyticsService(analytics: AdminAnalyticsRepository)`:
     - Gồm: `dashboard`, `registrationsReport`, `resultsReport`.
     - Giữ nguyên logic tổng hợp trạng thái, phân trang/tìm kiếm tiến độ Giám khảo, tính `needsAttention` qua `summarizeProductScoring` và `buildAnalyticsDashboard` / `buildRegistrationReport` / `buildResultsReport`.
     - Tiêm vào `AdminReportsController` và `AdminController` (`GET /admin/dashboard`).
  3. `AdminScoringService(scoring: AdminScoringRepository)`:
     - Gồm: `listCriteriaSets`, `getCriteriaSet`, `listEvaluations`.
     - Dùng helper `resolveStaffScoringAccess(principal)` chia sẻ với `PrintDataService`.
     - Tiêm vào `AdminScoringController` (cùng `PrintDataService`).
  4. `AdminAssignmentsService(assignments: AdminAssignmentsRepository, @Optional() redis?: RedisService)`:
     - Gồm: `listAssignments`, `replaceAssignments` (giữ nguyên xóa cache `CACHE_PREFIXES.PUBLIC_PRODUCTS`).
     - Tiêm vào `AdminController` (`GET /admin/assignments`, `PUT /admin/assignments`).

- **Xóa hoàn toàn mã chuyển tiếp & dọn kiểu trùng**:
  - Xóa `apps/be/src/repositories/admin.repository.ts` và `apps/be/src/services/admin.service.ts`.
  - Gỡ `AdminRepository` khỏi `apps/be/src/repositories/index.ts`; thay `AdminService` bằng 4 service mới trong `apps/be/src/services/index.ts`.
  - Chuẩn hóa `AdminRequestMeta` trong `apps/be/src/repositories/admin/admin-shared.ts` thành alias của `RequestMeta` từ `apps/be/src/types/auth.ts` (hoặc dùng trực tiếp `RequestMeta` ở các service mới) để không lặp khai báo cùng một struct.

---

## Testing Decisions

- **Nguyên tắc kiểm thử**: Không nới lỏng hay xóa bất kỳ assertion hành vi nào của bộ test hiện hữu; chỉ cập nhật tên class/provider trong các harness test từng khởi tạo trực tiếp `AdminRepository`, `AdminService` hoặc `ProductsService` cho `RegistrationUnit`, và bổ sung unit test cho các module vừa hợp nhất/tách.
- **Ba seam kiểm thử chính**:
  1. **Unit tests (`pnpm --filter @ocop/api test -- --runInBand`)**:
     - Bổ sung unit test cho `PrintDataService` (đủ 6 luồng in: quyền nhân sự hợp lệ/bị chặn 403 `ForbiddenException`, quyền Người dùng, và 404 `NotFoundException` khi repo trả `null`).
     - Cập nhật harness của `registration-units.service.spec.ts` sang `RegistrationUnitsService` + `RegistrationUnitsRepository` (giữ nguyên 100% assertion cô lập theo `user.sub` và chuẩn hóa chuỗi).
     - Cập nhật các unit test gắn với `AdminRepository`/`AdminService`:
       - `admin.repository.spec.ts` → test trực tiếp `AdminAssignmentsRepository.replaceAssignments`.
       - `admin-dashboard-queue.spec.ts` → test trực tiếp `AdminAnalyticsRepository.dashboardData`.
       - `admin.service.spec.ts` → chuyển sang test `AdminAnalyticsService` và `AdminProductsService` (giữ nguyên 100% assertion hiện có).
       - `public-cache.spec.ts` → cập nhật test xóa cache sang `AdminProductsService` + `AdminAssignmentsService`, và cập nhật `CacheDiTestModule` xác minh `RedisService` được tiêm DI vào đầy đủ cả 5 service xóa cache (`ProductsService`, `AdminCatalogsService`, `AdminProductsService`, `AdminAssignmentsService`, `EvaluationsService`).
       - `update-validation.spec.ts` → cập nhật provider mock cho `AdminController` (`AdminAnalyticsService`, `AdminUsersService`, `AdminAssignmentsService`).
     - Bổ sung kiểm tra khởi tạo DI thực của `AppModule` (hoặc test xác minh mỗi sub-repository chỉ có đúng 1 bản thể DI dùng chung).
  2. **Kiểm tra tĩnh & biên dịch**:
     - `pnpm --filter @ocop/api lint:check`, `pnpm typecheck`, `pnpm --filter @ocop/api build`.
  3. **Integration tests với PostgreSQL cục bộ (`pnpm --filter @ocop/api test:db -- --runTestsByPath ...`)**:
     - Cập nhật 3 tệp DB test có gọi trực tiếp `app.get(AdminRepository)` / `new AdminRepository(...)`:
       - `test/assignment.db-spec.ts` → dùng `app.get(AdminAssignmentsRepository)` (hoặc `new AdminAssignmentsRepository(prisma, products)`).
       - `test/judge-assignment.db-spec.ts` → dùng `app.get(AdminUsersRepository)`, `app.get(AdminProductsRepository)`, `app.get(AdminAssignmentsRepository)`.
       - `test/staff-access.db-spec.ts` → dùng `app.get(AdminUsersRepository)`.
     - Chạy đầy đủ các bộ DB test phạm vi ảnh hưởng: `test/openapi.db-spec.ts`, `test/admin-scoring-print.db-spec.ts`, `test/registration-units.db-spec.ts`, `test/admin-users.db-spec.ts`, `test/staff-access.db-spec.ts`, `test/assignment.db-spec.ts`, `test/judge-assignment.db-spec.ts`, `test/admin-products.db-spec.ts`, `test/admin-reports-dashboard.db-spec.ts`, `test/workflow-issues-6-to-13.db-spec.ts` (xác nhận `DATABASE_URL` trỏ PostgreSQL cục bộ, không trỏ tunnel cloud `:15432`).

---

## Out of Scope

- Không sửa `apps/web` hay `packages/shared` (tránh mọi xung đột với Đề xuất #6 `#85`–`#88`).
- Không thay đổi đường dẫn HTTP, HTTP method, mã lỗi, DTO, Swagger/OpenAPI contract hay migration DB.
- Không gỡ 5 route cũ `/admin/judges/*` hay tính năng phân công cũ `/admin/assignments` (chỉ chuyển logic nội bộ về đúng miền; vẫn giữ nguyên 100% hành vi).
- Không tái cấu trúc lõi nghiệp vụ thuần bên trong `evaluation-result.ts`, `staff-access.ts`, `evaluations.repository.ts`, `admin-catalogs.repository.ts` (thuộc Đề xuất #4) hay gộp khóa/cache trong `ProductsRepository`/`ProductsService` (thuộc Đề xuất #5).
- Không chuyển `AppModule` sang cây NestJS feature modules phức tạp (giữ `AppModule` phẳng theo YAGNI).

---

## Further Notes

### Ghi nhận quyết định kiến trúc (ADR ngắn)

1. **ADR-BE-Admin-01 — Xóa facade `AdminRepository` và tách 4 service theo đúng 4 sub-repository DI (giữ `AppModule` phẳng)**: Bốn sub-repository đã là ranh giới miền ổn định và được đăng ký sẵn trong `appRepositories`. Xóa lớp chuyển tiếp 314 dòng và tách `AdminService` 784 dòng thành 4 service tương ứng giúp triệt tiêu 2x DI instantiation, giảm phạm vi phụ thuộc của từng controller và không thêm tầng NestJS module thừa.
2. **ADR-BE-Admin-02 — Tập trung toàn bộ thao tác tài khoản Nhân sự/Giám khảo vào `AdminUsers` nhưng bảo toàn 100% HTTP contract `/admin/judges/*`**: UI hiện quản lý Giám khảo qua `/admin/users`, nhưng 5 bộ DB test vẫn xác minh `/admin/judges/*`. Gom phần cài đặt về `AdminUsersRepository`/`AdminUsersService` giúp `AdminAssignmentsRepository` thuần túy phục vụ phân công mà không làm vỡ bất kỳ hợp đồng API hay test tích hợp nào.
3. **ADR-BE-Print-01 — `PrintDataService` hợp nhất 6 luồng in và giữ riêng luồng in Giám khảo theo `(judgeId, productId)`**: 6 luồng in qua `AdminScoringRepository` dùng chung mô hình dữ liệu và kiểm tra quyền phòng thủ chiều sâu; luồng in tại `JudgeController` gắn chặt với `EvaluationsRepository.getAssignedProduct(judgeId, productId)` nên giữ tại `EvaluationsService` để không làm đục ranh giới chấm điểm.
