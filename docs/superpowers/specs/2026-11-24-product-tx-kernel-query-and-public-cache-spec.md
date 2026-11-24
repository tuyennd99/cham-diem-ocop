# Đặc tả: Chuẩn hóa nhân giao dịch khóa Hồ sơ, Đồng nhất truy vấn SQL/Prisma và Seam xóa cache công khai

**Trạng thái:** Đã chốt thiết kế với người dùng (bao gồm sự đồng thuận cập nhật 2 bài kiểm thử trong `public-cache.spec.ts` cho hành vi xóa cache có chọn lọc). Sẵn sàng triển khai 100% trên backend (`apps/be`, 0 migration DB, giữ nguyên 100% HTTP contract và không chạm `apps/web` hay `@ocop/shared`).

---

## Problem Statement

Trên backend (`@ocop/api`), ba điểm lặp hạ tầng trong luồng Hồ sơ, Chấm điểm và Cache công khai đang tạo ra rủi ro lệch dữ liệu và tốn tài nguyên không cần thiết:

1. **Nghi thức khóa `category → product → kiểm tra lại categoryId` bị chép tay ở 8 chỗ (có 1 lỗi sống ở `deleteDraft`) và nghi thức ghi `ProductResultHistory` bị lặp ở 3 chỗ**:
   - `products.repository.ts`, `evaluations.repository.ts`, `admin-products.repository.ts` và `admin-assignments.repository.ts` đều viết lặp trình tự đọc `initial.categoryId` → `lockEvaluationCategory` → `SELECT ... FROM products ... FOR UPDATE` → tải lại hồ sơ → kiểm tra `product.categoryId !== initial.categoryId`.
   - Riêng `ProductsRepository.deleteDraft` (`apps/be/src/repositories/products.repository.ts:727-751`) khóa `initial.categoryId` và `product` nhưng **bỏ sót bước kiểm tra lại `product.categoryId !== initial.categoryId`** sau khi giữ khóa.
   - Ba nơi (`admin-products.repository.ts:519,635` và `evaluation-result.ts:419`) lặp nguyên văn cặp `tx.productResultHistory.updateMany({ where: { productId, isCurrent: true }, data: { isCurrent: false } })` + `tx.productResultHistory.create(...)`.
2. **Hai nhánh lọc Prisma và raw SQL chạy song song cho `total` so với `rows` ở `listEvaluations` và `listQueue`, và `findProductIdsMatchingCodeQuery` chưa có unit test trực tiếp**:
   - Trong `AdminScoringRepository.listEvaluations` (`sortBy === SCOPE`), danh sách `orderedIds` được lọc bằng `sqlWhere` (raw SQL), trong khi `txTotal` lại chạy `tx.evaluation.count({ where })` (Prisma `where` riêng rẽ). Bất kỳ thay đổi điều kiện lọc nào giữa 2 nhánh đều có thể làm `total` lệch khỏi `rows`.
   - Trong `EvaluationsRepository.listQueue` (`sortBy === EVAL_STATUS | TOTAL_SCORE`), nhánh SQL dựng lại `whereParts` song song với `filteredWhere` của Prisma trong khi `counts`/`total` tính bằng 3 câu `tx.product.count` Prisma.
   - `apps/be/src/utils/product-code.ts` (`findProductIdsMatchingCodeQuery`, `buildProductCodeMatchIds`) chưa hỗ trợ thu hẹp theo `localityId` hay `id: { in }` khi caller đã có phạm vi hẹp và chưa có unit test trực tiếp (`product-code.spec.ts`).
3. **20 điểm gọi `invalidatePublicCachePrefixes` rải rác trên 5 service và bắn `SCAN + DEL` Redis thừa khi trạng thái công khai không đổi**:
   - `EvaluationsService.saveDraft` xóa toàn bộ tiền tố `ocop:cache:v1:public-products:*` sau **mọi** lần **Giám khảo** bấm lưu nháp, dù chỉ lần lưu nháp đầu tiên (chuyển `APPROVED`/`SUBMITTED → SCORING`) mới thay đổi trạng thái công khai; các lần lưu nháp tiếp theo khi hồ sơ đã ở `SCORING` không hề ảnh hưởng tới dữ liệu công khai.
   - `ProductsService` xóa `PUBLIC_PRODUCTS` (và `LOCALITIES`) cho cả các thao tác trên hồ sơ nháp/bị trả (`create`, `updateDraft`, `removeDraft`, `addAttachment`, `removeAttachment`), trong khi trạng thái `DRAFT` và `RETURNED` không nằm trong `publicStatuses` (`SUBMITTED`, `APPROVED`, `SCORING`, `COMPLETED`), và `LOCALITIES` chỉ thực sự thay đổi khi `resolveOrCreateLocality` tạo mới một bản ghi `Locality`.

---

## Solution

Đóng gói ba trụ cột thành ba module/seam backend sâu, giữ nguyên 100% HTTP wire contract và ADR-002 fallback cho Redis:

1. **Nhân giao dịch khóa Hồ sơ & Lịch sử kết quả (`apps/be/src/utils/product-tx.ts`)**:
   - Cung cấp `lockProductRow`, `withLockedProductCategory` (ép duy nhất một thứ tự khóa bất biến: `loadInitial → lockEvaluationCategory → lockProductRow → reloadAfterLock → verify categoryId unchanged`) và `recordProductResultHistory` (lật `isCurrent: false` rồi chèn bản ghi `isCurrent: true`).
   - Áp dụng đồng nhất cho toàn bộ 4 repository + `evaluation-result.ts`, đồng thời vá lỗi `deleteDraft` thiếu kiểm tra lại `categoryId`.
2. **Đồng nhất `total` với `rows` trên nhánh SQL/Prisma và thu hẹp/phủ unit test `product-code.ts`**:
   - Trong `AdminScoringRepository.listEvaluations` (`sortBy === SCOPE`): dùng chung đúng một mảnh `FROM ... JOIN ... WHERE ${sqlWhere}` cho cả câu `SELECT COUNT(*)::int` lẫn câu `SELECT e."id" ... ORDER BY ... LIMIT ... OFFSET ...`, loại bỏ hoàn toàn nguy cơ lệch `total` so với `rows` (kể cả khi `OFFSET >= total`).
   - Trong `EvaluationsRepository.listQueue`: chuẩn hóa bộ dựng điều kiện SQL `whereParts` khớp 1-1 với `filteredWhere` của Prisma và bổ sung DB test đối chiếu chính xác `total`, `counts` và tập ID trả về giữa nhánh Prisma và nhánh SQL ở cả `listQueue` lẫn `listEvaluations`.
   - Mở rộng `findProductIdsMatchingCodeQuery` trong `apps/be/src/utils/product-code.ts` hỗ trợ thêm phạm vi `localityId` và `id: { in }` khi có, kèm bộ unit test `apps/be/src/utils/product-code.spec.ts`.
3. **Seam xóa cache công khai theo sự kiện (`apps/be/src/utils/public-cache.ts`) và bỏ `SCAN + DEL` thừa**:
   - Bổ sung seam ngữ nghĩa `invalidatePublicCacheForMutation(redis, event)` dùng chung cho cả 5 service (`AdminCatalogsService`, `AdminProductsService`, `AdminAssignmentsService`, `EvaluationsService`, `ProductsService`), giữ nguyên ADR-002 (Redis tắt hoặc lỗi chỉ ghi log cảnh báo, không bao giờ làm hỏng giao dịch DB).
   - Truyền đối tượng ghi nhận tác động phụ tùy chọn (`effects`) xuống `EvaluationsRepository.saveDraft` (`effects.publicStatusChanged`) và `ProductsRepository.create`/`updateDraft`/`submitDraft` (`effects.localityCreated`) — **không đổi giá trị trả về của repository và không làm thay đổi payload JSON HTTP**:
     - `EvaluationsService.saveDraft` chỉ xóa `PUBLIC_PRODUCTS` khi `effects.publicStatusChanged === true` (`APPROVED`/`SUBMITTED → SCORING`); bỏ qua `SCAN + DEL` khi hồ sơ đã ở `SCORING`. `EvaluationsService.submit` luôn xóa `PUBLIC_PRODUCTS`.
     - `ProductsService`: `addAttachment`, `removeAttachment`, `removeDraft` (chỉ chạy trên `DRAFT`/`RETURNED`, không hiện trên trang công khai) không bắn `SCAN + DEL`; `writeCreate` và `writeUpdate` chỉ xóa `LOCALITIES` nếu `effects.localityCreated === true`; `submitDraft` luôn xóa `PUBLIC_PRODUCTS` (và thêm `LOCALITIES` nếu `effects.localityCreated === true`).
   - Cập nhật 2 bài kiểm thử tương ứng trong `apps/be/src/services/public-cache.spec.ts` (đã được người dùng đồng ý) để khẳng định rõ cả hai nhánh có xóa và không xóa.

---

## User Stories

1. Là kỹ sư backend bổ sung thao tác ghi mới lên Hồ sơ sản phẩm, tôi muốn gọi một hàm khóa duy nhất `withLockedProductCategory` và `recordProductResultHistory` để không bao giờ đảo thứ tự khóa gây deadlock hay quên kiểm tra lại `categoryId` như từng xảy ra ở `deleteDraft`.
2. Là **Giám khảo** hoặc **Quản trị**/**Chủ trì** sắp xếp danh sách phiếu chấm theo cột tính bằng SQL (`EVAL_STATUS`, `TOTAL_SCORE`, `SCOPE`), tôi muốn tổng số bản ghi (`total`) luôn khớp chính xác 100% với danh sách dòng hiển thị dưới mọi bộ lọc.
3. Là người vận hành hệ thống dùng Redis cache cho trang công khai, tôi muốn khi **Giám khảo** lưu nháp liên tục trên hồ sơ đang `SCORING` hoặc **Người dùng** sửa/đính kèm hồ sơ `DRAFT`, hệ thống không bắn `SCAN + DEL` thừa lên khóa `public-products:*` của trang công khai.

---

## Implementation Decisions

### 1. Nhân giao dịch khóa Hồ sơ (`apps/be/src/utils/product-tx.ts`)

```ts
export async function lockProductRow(
  tx: Prisma.TransactionClient,
  productId: string,
): Promise<void>;

export async function withLockedProductCategory<
  TInitial extends { readonly categoryId: string },
  TReloaded extends { readonly categoryId: string },
>(
  tx: Prisma.TransactionClient,
  options: {
    readonly productId: string;
    readonly loadInitial: () => Promise<TInitial | null>;
    readonly reloadAfterLock: () => Promise<TReloaded | null>;
    readonly onMissing?: 'return-null' | 'throw-not-found';
    readonly categoryChangedMessage: string;
  },
): Promise<{ readonly initial: TInitial; readonly product: TReloaded } | null>;

export async function recordProductResultHistory(
  tx: Prisma.TransactionClient,
  input: {
    readonly productId: string;
    readonly action: string;
    readonly finalScore: number | null;
    readonly starRating: number | null;
    readonly actorId: string;
    readonly reason?: string | null;
    readonly snapshot: Prisma.InputJsonValue;
  },
): Promise<void>;
```

- **Quy tắc khóa bất biến**:
  - Mọi đường ghi liên quan phân loại/chấm điểm gọi `withLockedProductCategory` (khóa `product_categories` qua `lockEvaluationCategory` rồi mới khóa `products` qua `lockProductRow`, sau đó tải lại và kiểm tra `product.categoryId !== initial.categoryId` → ném `ConflictException(categoryChangedMessage)`).
  - Các đường ghi chỉ khóa dòng `products` (`returnProduct`, `publishProductResults`, `addAttachment`, `removeAttachment`) dùng chung `lockProductRow`.
  - Riêng `updateDraft` có thể đổi `categoryId` sang phân loại mới nên tiếp tục khóa tập `[initial.categoryId, nextCategoryId]` đã sắp xếp tăng dần qua `lockCategoryRows` rồi gọi `lockProductRow` (giữ nguyên chống deadlock khi đổi chéo 2 phân loại).
  - `deleteDraft` chuyển sang dùng `withLockedProductCategory` (vá dứt điểm lỗi bỏ sót kiểm tra `product.categoryId !== initial.categoryId`).
- **Ba nơi gọi `recordProductResultHistory`**: `admin-products.repository.ts` (`publishProductResults`, `reopenProduct`) và `evaluation-result.ts` (`recomputeProductResult`).

### 2. Đồng nhất truy vấn `listEvaluations` & `listQueue` và `product-code.ts`

- **`AdminScoringRepository.listEvaluations` (`sortBy === SCOPE`)**:
  - Dựng một mảnh `sqlFromAndWhere` duy nhất chứa các `JOIN` và `WHERE ${Prisma.join(sqlWhere, ' AND ')}`.
  - Dùng đúng `sqlFromAndWhere` cho cả hai truy vấn trong cùng giao dịch `RepeatableRead`:
    1. `SELECT COUNT(*)::int AS "count" ${sqlFromAndWhere}` → `txTotal`
    2. `SELECT e."id" ${sqlFromAndWhere} ORDER BY ${scopeOrderSql} LIMIT ${limit} OFFSET ${skip}` → `orderedIds`
  - Bảo đảm `txTotal` luôn chính xác kể cả khi `skip >= txTotal` và không bao giờ lệch bộ lọc so với `orderedIds`.
- **`EvaluationsRepository.listQueue`**:
  - Giữ nguyên cấu trúc trả về `{ data, total, counts }`; gom phần dựng điều kiện lọc dùng chung và kiểm chứng đối chiếu giữa nhánh SQL (`EVAL_STATUS`, `TOTAL_SCORE`) với nhánh Prisma (`NAME`, `CATEGORY`, `STATUS`, `ATTACHMENTS`, `UPDATED_AT`).
- **`apps/be/src/utils/product-code.ts`**:
  - Mở rộng `findProductIdsMatchingCodeQuery` xử lý thêm `baseWhere?.localityId` (string) và `baseWhere?.id` (`{ in: string[] }`) trên nhánh `$queryRaw` để thu hẹp phạm vi tìm mã khi caller có điều kiện tương ứng; giữ nguyên hoàn toàn chữ ký và hành vi cho các caller hiện tại.

### 3. Seam xóa cache công khai (`apps/be/src/utils/public-cache.ts`)

```ts
export type PublicCacheInvalidationEvent =
  | { readonly kind: 'public-products' }
  | { readonly kind: 'categories' }
  | { readonly kind: 'localities' }
  | { readonly kind: 'locality-created' }
  | { readonly kind: 'product-submitted'; readonly localityCreated?: boolean };

export interface PublicCacheMutationEffects {
  publicStatusChanged?: boolean;
  localityCreated?: boolean;
}

export function resolvePublicCachePrefixes(
  event: PublicCacheInvalidationEvent,
): readonly string[];

export async function invalidatePublicCacheForMutation(
  redis: RedisService | undefined,
  event: PublicCacheInvalidationEvent,
): Promise<void>;
```

- Ánh xạ tiền tố thuần (`resolvePublicCachePrefixes`):
  - `'public-products'` → `[CACHE_PREFIXES.PUBLIC_PRODUCTS]`
  - `'categories'` → `[CACHE_PREFIXES.CATEGORIES, CACHE_PREFIXES.PUBLIC_PRODUCTS]`
  - `'localities'` → `[CACHE_PREFIXES.LOCALITIES, CACHE_PREFIXES.PUBLIC_PRODUCTS]`
  - `'locality-created'` → `[CACHE_PREFIXES.LOCALITIES]`
  - `'product-submitted'` → `localityCreated ? [CACHE_PREFIXES.PUBLIC_PRODUCTS, CACHE_PREFIXES.LOCALITIES] : [CACHE_PREFIXES.PUBLIC_PRODUCTS]`
- Quy tắc kích hoạt ở 5 service:
  - `AdminCatalogsService`: tạo/sửa phân loại → `{ kind: 'categories' }`; tạo/sửa địa bàn → `{ kind: 'localities' }`.
  - `AdminProductsService`: `approveProduct`, `returnProduct`, `publishProductResults`, `reopenProduct`, `addProductJudgeAssignment` (khi không `requiresRestoreConfirmation`), `removeProductJudgeAssignment`, `reopenEvaluation` → `{ kind: 'public-products' }`.
  - `AdminAssignmentsService`: `replaceAssignments` → `{ kind: 'public-products' }`.
  - `EvaluationsService`: `saveDraft` truyền `effects` vào `repository.saveDraft` và chỉ gọi `{ kind: 'public-products' }` khi `effects.publicStatusChanged === true`; `submit` luôn gọi `{ kind: 'public-products' }`.
  - `ProductsService`: `addAttachment`, `removeAttachment`, `removeDraft` không gọi xóa cache công khai (vì chỉ chạy trên `DRAFT`/`RETURNED`); `writeCreate` và `writeUpdate` truyền `effects` và chỉ gọi `{ kind: 'locality-created' }` khi `effects.localityCreated === true`; `submitDraft` truyền `effects` và gọi `{ kind: 'product-submitted', localityCreated: effects.localityCreated }`.
- Giữ nguyên ADR-002: Redis tắt hoặc ném lỗi khi `invalidatePrefix` chỉ log cảnh báo, không làm hỏng bất kỳ thao tác DB nào.

---

## Testing Decisions

- **Unit tests thuần (`pnpm --filter @ocop/api test -- --runInBand`)**:
  - `apps/be/src/utils/product-tx.spec.ts`: kiểm tra thứ tự khóa `category` trước `product`, ném `ConflictException` khi `categoryId` đổi giữa lúc chờ khóa (gồm kịch bản hồi quy của `deleteDraft`), `onMissing` (`return-null` vs `throw-not-found`), và thứ tự lật `isCurrent: false` trước khi `create` của `recordProductResultHistory`.
  - `apps/be/src/utils/product-code.spec.ts`: kiểm tra `withProductCode`, `buildProductCodeMatchIds`, `findProductIdsMatchingCodeQuery` (pattern không phải mã trả `[]`, tiền tố `OCOP-` vs chuỗi số, các nhánh `baseWhere` gồm `registrantId`/`categoryId`/`localityId`/`status`/`id.in`, và nhánh fallback `product.findMany`).
  - `apps/be/src/services/public-cache.spec.ts`: kiểm tra `resolvePublicCachePrefixes` + `invalidatePublicCacheForMutation`, cập nhật 2 bài kiểm thử đã được người dùng đồng ý:
    - `EvaluationsService.saveDraft`: chứng minh có xóa `PUBLIC_PRODUCTS` khi `publicStatusChanged = true` (`APPROVED → SCORING`) và không gọi `invalidatePrefix` khi `publicStatusChanged = false` (`SCORING → SCORING`); `submit` luôn xóa.
    - `ProductsService`: chứng minh `create`/`update` không xóa `PUBLIC_PRODUCTS` và chỉ xóa `LOCALITIES` khi `localityCreated = true`; `remove`/`addAttachment`/`removeAttachment` trên nháp không gọi `invalidatePrefix`; `submit` xóa `PUBLIC_PRODUCTS` (và `LOCALITIES` khi `localityCreated = true`), vẫn an toàn khi Redis ném lỗi.
    - Giữ nguyên `CacheDiTestModule` xác nhận `RedisService` tiêm DI vào đủ 5 service.
- **Kiểm tra tĩnh, build và DB tests (PostgreSQL cục bộ, không trỏ `:15432`)**:
  - `pnpm --filter @ocop/api lint:check`, `pnpm typecheck`, `pnpm --filter @ocop/api build`.
  - Bổ sung ca đối chiếu SQL vs Prisma trong DB test cho `listEvaluations` (`sortBy = SCOPE` khớp `total` và tập ID với `sortBy = SUBMITTED_AT` dưới nhiều bộ lọc) và `listQueue` (`sortBy = EVAL_STATUS`/`TOTAL_SCORE` khớp `total`, `counts` và tập ID với `sortBy = UPDATED_AT`).
  - Chạy bộ DB test phạm vi ảnh hưởng: `test/product-code.db-spec.ts`, `test/evaluation.db-spec.ts`, `test/admin-scoring-print.db-spec.ts`, `test/admin-products.db-spec.ts`, `test/admin-product-files.db-spec.ts`, `test/assignment.db-spec.ts`, `test/judge-assignment.db-spec.ts`, `test/workflow-issues-6-to-13.db-spec.ts`, `test/backend.db-spec.ts`.

---

## Out of Scope

- Không sửa `apps/web`, `packages/shared`, schema Prisma, migration DB hay thay đổi bất kỳ HTTP response payload/status code nào.
- Không thay đổi kiến trúc fallback Redis ADR-002 hay thêm cơ chế pub/sub / distributed invalidation mới.
- Không đổi cơ chế khóa theo phân loại (`lockEvaluationCategory`) sang khóa mịn hơn nếu chưa có số liệu tranh chấp đo được.

---

## Further Notes

### Ghi nhận quyết định kiến trúc (ADR ngắn)

1. **ADR-BE-TxKernel-01 — Một nhân khóa duy nhất `withLockedProductCategory` & `recordProductResultHistory`**: Mọi quy trình ghi hồ sơ/chấm điểm phải đi qua một điểm khóa duy nhất để bất biến thứ tự khóa (`category → product → re-check categoryId`) không thể bị phá vỡ cục bộ như trường hợp `deleteDraft`.
2. **ADR-BE-Cache-01 — Xóa cache công khai theo tác động công khai thực tế qua out-param `effects`**: Dùng tham số tùy chọn `effects` ở cuối hàm repository cho phép tầng service biết chính xác khi nào `saveDraft` đổi `APPROVED/SUBMITTED → SCORING` hay khi nào `resolveOrCreateLocality` tạo mới `Locality`, bỏ toàn bộ `SCAN + DEL` thừa mà không làm vỡ chữ ký trả về của repository hay payload HTTP.
