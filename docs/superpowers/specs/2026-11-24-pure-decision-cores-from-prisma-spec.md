# Đặc tả: Tách lõi quyết định thuần khỏi Prisma Repository để phá nút thắt kiểm thử 30 phút

**Trạng thái:** Đã chốt thiết kế với người dùng. Sẵn sàng triển khai trên backend (`apps/be`, 0 migration DB, giữ nguyên 100% HTTP contract và không chạm `apps/web` hay `@ocop/shared`).

---

## Problem Statement

Trên backend (`@ocop/api`), nhiều luật nghiệp vụ cốt lõi nhất của hệ thống đang bị trộn trực tiếp với lời gọi `tx.*` (Prisma transaction) bên trong các repository và helper dài 340–980 dòng:

1. **Tính lại kết quả và trạng thái công bố (`apps/be/src/utils/evaluation-result.ts`) có 0 unit test ở nhánh `per-product` hiện hành**:
   - Toàn bộ luật hoàn tất hồ sơ theo `mustSubmitToComplete`, chuyển `APPROVED → SCORING → COMPLETED`, lật `PUBLISHED → UPDATING` khi điểm hoặc mức sao thay đổi, bảo toàn hoặc xóa `completedAt` và quyết định ghi `ProductResultHistory` bị kẹt giữa các truy vấn `tx.product.*`, `tx.evaluation.*` và `tx.productResultHistory.*`.
2. **Luật chấm điểm, khóa lạc quan `versionToken` và chụp snapshot v2 bị khóa làm phương thức `private` trong `apps/be/src/repositories/evaluations.repository.ts` (976 dòng)**:
   - `computeEvaluationVersionToken`, `assertEditableEvaluationVersion`, `assertDraftScoresInScope`, kiểm tra nộp phiếu và lắp `submissionSnapshot` v2 nằm lẫn với `tx.*`, khiến `evaluations.repository.spec.ts` phình lên 762 dòng giả lập `tx.*` phức tạp kèm gán tạm `process.env.DATABASE_URL`.
3. **Luật phân quyền nhân sự (`apps/be/src/utils/staff-access.ts`) và độ phủ phân công cũ (`apps/be/src/utils/assignment-coverage.ts`) thiếu kiểm thử đơn vị trực tiếp**:
   - Các bất biến bảo mật trong `applyStaffAccess` / `createStaff` (chặn gán vai trò nội bộ cho `REGISTRANT`, chặn tắt/gỡ quyền tài khoản `USER_MANAGE` cuối cùng đang hoạt động và đã xác thực, chặn xóa đơn vị công tác, phát hiện no-op, kích hoạt kiểm tra hồ sơ mở khi thu hồi `PRODUCT_SCORE`) nằm xen kẽ với `tx.user.*` và `tx.staffRole.*`.
   - `assignment-coverage.ts` (135 dòng) đã thuần 100% nhưng chưa có bộ unit test trực tiếp nào (chỉ được gọi gián tiếp qua 1 ca giả lập `tx.*`).
4. **Luật khung ngày và chồng chéo lịch sự kiện Địa bàn nằm lẫn với `tx.locality.*` trong `apps/be/src/repositories/admin-catalogs.repository.ts` (934 dòng)**:
   - Kiểm tra `effectiveFrom`/`effectiveTo`, `registrationFrom`/`registrationTo`, trùng khoảng thời gian đóng/mở giữa các sự kiện cùng Địa bàn, bản ghi nền không ngày, cấm xóa trống ngày và phát hiện đổi tỉnh bị kẹt bên trong transaction nên chỉ được kiểm chứng qua `test:db`.

Hệ quả là mọi thay đổi ở các luật lõi này đều thiếu vòng phản hồi mili-giây và phải dựa vào bộ `test:db` mất ~30 phút.

---

## Solution

Áp dụng nhất quán khuôn mẫu **Lock & Load → Decide (pure util trong `apps/be/src/utils/`) → Persist** ngay bên trong transaction hiện hữu của từng repository/adapter — đồng nhất quy ước thư mục với `utils/reporting.ts`, `utils/print-data.ts`, `utils/scoring.ts` và `utils/judge-assignment.ts`:

- **Bảo toàn 100% an toàn đồng thời (concurrency)**: Giữ nguyên mọi khóa dòng (`FOR UPDATE`, `pg_advisory_xact_lock`, `lockEvaluationCategory`) và gọi module quyết định thuần **bên trong** Prisma transaction sau khi đã nạp dữ liệu đã khóa (không đẩy kiểm tra phụ thuộc trạng thái DB ra ngoài transaction, tránh lỗi race condition TOCTOU; giữ `EvaluationsService` gọn 86 dòng như hiện nay).
- **Bảo toàn 100% kiểm thử hiện có**: Không xóa hay nới lỏng bất kỳ assertion nào trong `evaluations.repository.spec.ts` hay các bộ test hiện hữu; bổ sung 5 bộ unit test thuần chạy trong mili-giây (không fake `tx.*`, không chạm `process.env.DATABASE_URL`) kiểm thử trực tiếp interface công khai của từng module thuần.

Ba nhóm module thuần được tách và phủ kiểm thử:

1. **Chấm điểm & Tính lại kết quả**:
   - Tách `planProductResultRecompute(input)` ngay trong `apps/be/src/utils/evaluation-result.ts`, biến `recomputeProductResult` thành adapter `Load → Decide → Persist` gọn nhẹ.
   - Tách `apps/be/src/utils/evaluation-rules.ts` chứa toàn bộ luật thuần của `EvaluationsRepository` (`resolveAllowedCriterionIds`, `computeEvaluationVersionToken`, `assertEditableEvaluationVersion`, `assertDraftScoresInScope`, `planEvaluationSubmission`).
2. **Phân quyền Nhân sự & Độ phủ phân công cũ**:
   - Tách các hàm quyết định thuần (`normalizeRequestedRoleIds`, `validateResolvedStaffRoles`, `planStaffCreation`, `planStaffAccessUpdate`, `assertNotRemovingLastManager`) ngay trong `apps/be/src/utils/staff-access.ts`, biến `createStaff` và `applyStaffAccess` thành adapter `Lock & Load → Decide → Persist` (không phát sinh thêm truy vấn DB).
   - Bổ sung unit test thuần cho `staff-access.ts` và `assignment-coverage.ts`.
3. **Lịch sự kiện Địa bàn**:
   - Tách `apps/be/src/utils/locality-schedule.ts` (`assertEffectiveRange`, `assertRegistrationRange`, `assertNoOverlappingLocalitySchedule`, `planLocalityUpdate`) khỏi `apps/be/src/repositories/admin-catalogs.repository.ts`.

---

## User Stories

1. Là kỹ sư backend sửa quy tắc tính điểm hoàn tất (`mustSubmitToComplete`) hoặc trạng thái công bố (`PUBLISHED → UPDATING`), tôi muốn chạy unit test thuần cho mọi tổ hợp biên trong vài chục mili-giây mà không phải dựng fake `tx.*` hay chờ `test:db`.
2. Là kỹ sư backend bảo trì luồng lưu nháp, nộp phiếu và khóa lạc quan `versionToken` của **Giám khảo**, tôi muốn kiểm chứng toàn bộ luật phạm vi tiêu chí, trạng thái `SUBMITTED`/`EXCLUDED` và snapshot v2 bằng unit test thuần độc lập với Prisma.
3. Là kỹ sư backend bảo trì phân quyền **Quản trị** / **Chủ trì** / **Giám khảo**, tôi muốn có unit test trực tiếp cho quy tắc bảo vệ tài khoản `USER_MANAGE` cuối cùng, chặn gán vai trò cho **Người dùng** (`REGISTRANT`), thu hồi quyền chấm và độ phủ phân công cũ.
4. Là kỹ sư backend bảo trì danh mục Địa bàn/Sự kiện, tôi muốn có unit test trực tiếp cho toàn bộ luật khung ngày đăng ký, khung ngày hiệu lực và chồng chéo khoảng thời gian mà không cần chạy PostgreSQL cho từng trường hợp biên.

---

## Implementation Decisions

### 1. Nhóm 1 — Chấm điểm & Tính lại kết quả (`utils/evaluation-result.ts`, `utils/evaluation-rules.ts`)

- **Trong `apps/be/src/utils/evaluation-result.ts`**:
  ```ts
  export interface RecomputeProductResultInput {
    readonly mode: 'per-product' | 'legacy';
    readonly now: Date;
    readonly product: {
      readonly status: ProductStatus;
      readonly completedAt: Date | null;
      readonly finalScore: number | null;
      readonly starRating: number | null;
      readonly publicationState: ProductPublicationState;
    };
    readonly criteria: ReadonlyArray<{
      readonly id: string;
      readonly subCriterionIds: readonly string[];
    }>;
    readonly activeAssignments: ReadonlyArray<{
      readonly judgeId: string;
      readonly mustSubmitToComplete?: boolean;
      readonly criterionIds: readonly string[];
    }>;
    readonly evaluations: ReadonlyArray<{
      readonly judgeId: string;
      readonly status: EvaluationStatus;
      readonly scores: ReadonlyArray<{
        readonly subCriterionId: string;
        readonly criterionId: string;
        readonly optionSubCriterionId: string;
        readonly points: number;
      }>;
    }>;
    readonly legacyExistingEvaluationCount?: number;
  }

  export interface RecomputeProductResultPlan {
    readonly skip: boolean;
    readonly nextStatus: ProductStatus;
    readonly finalScore: number | null;
    readonly starRating: number | null;
    readonly completedAt: Date | null | undefined;
    readonly nextPublicationState: ProductPublicationState;
    readonly statusChanged: boolean;
    readonly recordResultHistory: boolean;
    readonly evaluationCount: number;
  }

  export function planProductResultRecompute(
    input: RecomputeProductResultInput,
  ): RecomputeProductResultPlan;
  ```
  - Giữ chính xác 100% ngữ nghĩa hiện tại của cả 2 nhánh `per-product` và `legacy`:
    - `per-product`: kiểm tra toàn bộ điểm nộp khớp `allSubcriterionIds` và `optionSubCriterionId === subCriterionId` (sai → `ConflictException('Submitted evaluation does not match its assigned criteria')`); hoàn tất khi `criteria.length > 0 && totals.length >= 1 && allMandatorySubmitted`; tính `finalScore`/`starRating`; chọn `nextStatus` (`COMPLETED` / `SCORING` / `APPROVED`); lật `PUBLISHED → UPDATING` khi `scoreOrStarChanged`; tính `completedAt` (`product.completedAt ?? now` khi `COMPLETED`, `null` khi không phải `COMPLETED`); đánh dấu `recordResultHistory = scoreOrStarChanged || nextPublicationState !== product.publicationState`.
    - `legacy`: bỏ qua (`skip: true`) nếu `product.status === COMPLETED`; kiểm tra phạm vi tiêu chí riêng của từng phân công và tổng phủ toàn bộ tiêu chí; giữ `completedAt: undefined` khi chưa hoàn tất để không làm thay đổi payload `tx.product.update` cũ.
  - `recomputeProductResult(tx, productId, actorId, triggerEvent)` giữ nguyên chữ ký công khai, chỉ còn nhiệm vụ đọc DB → gọi `planProductResultRecompute` → ghi `tx.product.update`, `recordProductStatusEvent`, `tx.productResultHistory`.

- **Tạo `apps/be/src/utils/evaluation-rules.ts`**:
  ```ts
  export function resolveAllowedCriterionIds(
    assignedCriterionIds: readonly string[],
    criteria: ReadonlyArray<{ readonly id: string }>,
  ): string[];

  export function computeEvaluationVersionToken(
    status: EvaluationStatus,
    scores: ReadonlyArray<{
      readonly subCriterionId: string;
      readonly optionId: string;
      readonly note?: string | null;
    }>,
    assignedCriterionIds: readonly string[],
  ): string;

  export function assertEditableEvaluationVersion(
    existing: {
      readonly status: EvaluationStatus;
      readonly scores: ReadonlyArray<{
        readonly subCriterionId: string;
        readonly optionId: string;
        readonly note?: string | null;
      }>;
    } | null,
    expectedVersionToken: string | undefined,
    assignedCriterionIds: readonly string[],
    messages: { readonly submitted: string; readonly versionMismatch: string },
  ): void;

  export function assertDraftScoresInScope(
    scores: ReadonlyArray<{ readonly subCriterionId: string; readonly optionId: string }>,
    criteria: ReadonlyArray<{
      readonly id: string;
      readonly subCriteria: ReadonlyArray<{
        readonly id: string;
        readonly options: ReadonlyArray<{ readonly id: string }>;
      }>;
    }>,
    allowedCriterionIds: readonly string[],
  ): void;

  export function planEvaluationSubmission(input: EvaluationSubmissionPlanInput): {
    readonly total: number;
    readonly submissionSnapshot: Prisma.InputJsonValue;
    readonly nextVersionToken: string;
  };
  ```
  - `EvaluationsRepository` giữ nguyên toàn bộ transaction và `lockAndLoadAssignedEvaluationContext`, chỉ gọi trực tiếp các hàm thuần trên từ `utils/evaluation-rules.ts`.

### 2. Nhóm 2 — Phân quyền Nhân sự & Độ phủ phân công cũ (`utils/staff-access.ts`, `utils/assignment-coverage.ts`)

- **Trong `apps/be/src/utils/staff-access.ts`**:
  ```ts
  export function normalizeRequestedRoleIds(rawRoleIds: readonly string[]): string[];

  export function validateResolvedStaffRoles(
    requestedRoleIds: readonly string[],
    fetchedRoles: readonly StaffRoleSummary[],
    existingRoleIds?: ReadonlySet<string>,
  ): StaffRoleSummary[];

  export function planStaffCreation(input: {
    readonly selectedRoles: readonly StaffRoleSummary[];
  }): { readonly permissions: StaffPermission[] };

  export interface StaffAccessUpdatePlan {
    readonly changed: boolean;
    readonly nextIsActive: boolean;
    readonly nextOrganizationUnitId: string | null;
    readonly needsLockOrganizationUnit: boolean;
    readonly requiresLastManagerCheck: boolean;
    readonly revokesScoringAccess: boolean;
  }

  export function planStaffAccessUpdate(input: {
    readonly before: {
      readonly kind: UserKind;
      readonly isActive: boolean;
      readonly verified: boolean;
      readonly organizationUnitId: string | null;
      readonly roles: readonly StaffRoleSummary[];
    };
    readonly nextRoles: readonly StaffRoleSummary[];
    readonly nextIsActive: boolean;
    readonly nextOrganizationUnitId: string | null;
  }): StaffAccessUpdatePlan;

  export function assertNotRemovingLastManager(
    requiresLastManagerCheck: boolean,
    otherActiveVerifiedManagersCount: number,
  ): void;
  ```
  - Giữ nguyên toàn bộ thông báo lỗi tiếng Việt/tiếng Anh hiện hành và không phát sinh truy vấn DB mới (`applyStaffAccess` chỉ gọi `tx.user.count` khi `plan.requiresLastManagerCheck === true`, chỉ khóa đơn vị khi `plan.needsLockOrganizationUnit === true`, chỉ kiểm tra hồ sơ mở và xóa `judgeAssignment` khi `plan.changed && plan.revokesScoringAccess`).
  - Bảo toàn nguyên vẹn `resolveStaffScoringAccess` và mọi export hiện hữu của `staff-access.ts`.

- **Trong `apps/be/src/utils/assignment-coverage.ts`**:
  - Không thay đổi hành vi của module vốn đã thuần; phủ unit test trực tiếp tại `apps/be/src/utils/assignment-coverage.spec.ts`.

### 3. Nhóm 3 — Lịch sự kiện Địa bàn (`utils/locality-schedule.ts`, `repositories/admin-catalogs.repository.ts`)

- **Tạo `apps/be/src/utils/locality-schedule.ts`**:
  ```ts
  export function assertEffectiveRange(
    effectiveFrom: Date | null,
    effectiveTo: Date | null,
  ): void;

  export function assertRegistrationRange(
    effectiveFrom: Date | null,
    effectiveTo: Date | null,
    registrationFrom: Date | null,
    registrationTo: Date | null,
  ): void;

  export function assertNoOverlappingLocalitySchedule(
    input: {
      readonly provinceName: string;
      readonly name: string;
      readonly effectiveFrom: Date | null;
      readonly effectiveTo: Date | null;
    },
    siblings: ReadonlyArray<{
      readonly id: string;
      readonly code: string;
      readonly eventName: string | null;
      readonly effectiveFrom: Date | null;
      readonly effectiveTo: Date | null;
    }>,
  ): void;

  export function planLocalityUpdate(
    before: LocalityScheduleState,
    requested: LocalityUpdateRequest,
  ): LocalityUpdatePlan;
  ```
  - `AdminCatalogsRepository` giữ nguyên khóa tư vấn `pg_advisory_xact_lock`, khóa dòng `FOR UPDATE`, truy vấn `siblings` / `tx.product.count` và ghi audit; chỉ ủy quyền bước kiểm tra và lập kế hoạch thay đổi sang `utils/locality-schedule.ts`.

---

## Testing Decisions

- **Nguyên tắc kiểm thử**: Giữ xanh 100% các test hiện hữu (không xóa, không nới bất kỳ assertion nào trong `evaluations.repository.spec.ts` hay các file spec/db-spec khác); bổ sung 5 bộ unit test thuần chạy trong mili-giây không phụ thuộc Prisma mock hay `process.env.DATABASE_URL`.
- **Năm bộ unit test thuần mới**:
  1. `apps/be/src/utils/evaluation-result.spec.ts`: phủ đầy đủ nhánh `per-product` (`mustSubmitToComplete`, 1 phiếu tối thiểu, `APPROVED`/`SCORING`/`COMPLETED`, lật `PUBLISHED → UPDATING` khi đổi điểm/sao, giữ `PUBLISHED` khi không đổi, bảo toàn hoặc xóa `completedAt`, `recordResultHistory`, điểm không hợp lệ → `ConflictException`) và nhánh `legacy` (`COMPLETED` skip, thiếu phủ tiêu chí, đủ phủ tiêu chí).
  2. `apps/be/src/utils/evaluation-rules.spec.ts`: phủ `resolveAllowedCriterionIds`, `computeEvaluationVersionToken`, `assertEditableEvaluationVersion` (`SUBMITTED`, `EXCLUDED`, sai/đúng token), `assertDraftScoresInScope` (trùng `subCriterionId`, sai option, ngoài tiêu chí phân công), `planEvaluationSubmission` (0 điểm, ngoài phạm vi, `total`, thứ tự điểm trong snapshot v2, mã hồ sơ `code`/`codeNumber`).
  3. `apps/be/src/utils/staff-access.spec.ts`: phủ `resolveStaffScoringAccess`, `normalizeRequestedRoleIds`, `validateResolvedStaffRoles` (giữ vai trò cũ đã tắt vs gán mới vai trò đã tắt), `planStaffCreation`, `planStaffAccessUpdate`, `assertNotRemovingLastManager`.
  4. `apps/be/src/utils/assignment-coverage.spec.ts`: phủ `assignmentKey`/`parseAssignmentKey`, `validateAssignmentCriteriaScope`, `assertOpenProductsCoveredByAssignments`, `computeChangedAssignmentKeys`.
  5. `apps/be/src/utils/locality-schedule.spec.ts`: phủ `assertEffectiveRange`, 5 nhánh lỗi `assertRegistrationRange`, `assertNoOverlappingLocalitySchedule` (bản ghi nền không ngày, khoảng đóng, khoảng mở 1 đầu, biên tiếp giáp `end === start` hợp lệ) và `planLocalityUpdate` (chặn xóa trống ngày, no-op diff, cờ `scheduleOrPlaceChanged` và `provinceChanged`).
- **Cổng tĩnh, build và DB tests phạm vi ảnh hưởng**:
  - `pnpm --filter @ocop/api lint:check`, `pnpm typecheck`, `pnpm --filter @ocop/api build`, `pnpm --filter @ocop/api test -- --runInBand`.
  - Xác nhận `DATABASE_URL` trỏ PostgreSQL cục bộ (không phải tunnel `:15432`) và chạy các bộ DB test tương ứng theo từng nhóm: `test/evaluation.db-spec.ts`, `test/workflow-issues-6-to-13.db-spec.ts`, `test/staff-access.db-spec.ts`, `test/admin-users.db-spec.ts`, `test/assignment.db-spec.ts`, `test/judge-assignment.db-spec.ts`, `test/admin-catalogs.db-spec.ts`.

---

## Out of Scope

- Không sửa `apps/web`, `packages/shared`, schema Prisma, migration DB hay bất kỳ HTTP contract/DTO nào.
- Không xóa hoặc thu gọn `evaluations.repository.spec.ts` (giữ xanh nguyên vẹn làm lưới an toàn hồi quy).
- Không chuyển kiểm tra phụ thuộc trạng thái DB ra ngoài Prisma transaction (giữ nguyên `EvaluationsService` 86 dòng để tránh race condition TOCTOU).
- Không gộp nhân khóa hồ sơ, truy vấn Prisma/SQL hay cache công khai (thuộc Đề xuất #5).
- Không tách thêm logic từ `admin-roles.repository.ts` (đã dùng `planStaffRolePermissions` từ `@ocop/shared` ở `#70`–`#71`).

---

## Further Notes

### Ghi nhận quyết định kiến trúc (ADR ngắn)

1. **ADR-BE-PureCore-01 — `Lock & Load → Decide (pure util) → Persist` bên trong transaction**: Mọi luật kiểm tra phụ thuộc dữ liệu đang bị ghi đồng thời (phiếu chấm, số tài khoản `USER_MANAGE`, lịch sự kiện Địa bàn) đều phải đánh giá sau khi đã giữ khóa dòng/advisory lock trong transaction. Tách bước `Decide` thành hàm thuần trong `apps/be/src/utils/` mang lại vòng kiểm thử mili-giây mà giữ nguyên 100% bất biến đồng thời và nhất quán quy ước sẵn có của repo.
2. **ADR-BE-PureCore-02 — Tách ticket chạm `staff-access.ts` phụ thuộc `#92`**: Trong khi Phần 3 (`#89`–`#92`) đang chạy song song trên `apps/be` và có sửa `staff-access.ts` (ở `#90`), hai ticket Chấm điểm/Tính lại kết quả và Lịch sự kiện Địa bàn không giao tệp nào với `#90`–`#92` và có thể làm ngay, còn ticket `staff-access.ts` + `assignment-coverage.ts` được khóa thứ tự sau `#92`.
