# Đặc tả: Tách máy trạng thái Xác thực / Phiếu chấm khỏi TSX, Gom seam đột biến Hồ sơ và Tách vỏ Người dùng khỏi Quản trị

**Trạng thái:** Đã chốt thiết kế với người dùng (bao gồm sự đồng thuận thay thế khối regex giả lập React trong `api-integration.check.mjs` bằng unit test trực tiếp `auth-flows.test.ts`). Sẵn sàng triển khai 100% trên frontend (`apps/web`, không chạm `apps/be` hay `@ocop/shared`).

---

## Problem Statement

Trên giao diện web (`@ocop/web`), ba cụm luồng nghiệp vụ quan trọng nhất đang bị khóa chặt vào tệp TSX và phá vỡ ranh giới gọi API qua `queries/`:

1. **Máy trạng thái Xác thực/OTP/Google nằm trong 3 tệp TSX (`GoogleSignIn`, `VerifyOtpPage`, `RegisterPage`) khiến `api-integration.check.mjs` phải gánh ~410 dòng regex giả lập React**:
   - `apps/web/test/api-integration.check.mjs` (1.020 dòng) dùng một Vite virtual plugin viết lại bằng regex 6 chuỗi `import` React/Router/Form trong `google-sign-in.tsx`, `RegisterPage.tsx`, `VerifyOtpPage.tsx` rồi thay bằng `globalThis.authUiCheck` giả lập `useState`/`useEffect`/`useLayoutEffect`/`useRef`/`useAppForm`/`useNavigate`. Chỉ cần đổi thứ tự import hoặc thêm hook mới là kiểm tra bị gãy.
2. **Máy trạng thái Phiếu chấm Giám khảo (`JudgeEvaluationPage.tsx`, 884 dòng) có 0 unit test và gọi thẳng `judgeApi`**:
   - Toàn bộ logic nháp `sessionStorage`, lọc nháp theo tiêu chí được phân công, đối chiếu `baseVersionToken` khi mở lại trang, phát hiện xung đột `409 Conflict`, giữ nguyên nháp khi refetch nền, khóa khi `SUBMITTED`/`EXCLUDED`, tính tổng điểm và tạo payload chấm điểm đều nằm trong TSX không có unit test nào.
   - `save()` và `submit()` gọi thẳng `judgeApi.save`/`judgeApi.submit` và tự gọi `queryClient.invalidateQueries` ngay trong trang thay vì đi qua `apps/web/src/queries/judge.ts`.
3. **14 điểm gọi thẳng `*Api`, lặp khối `invalidateQueries`, trùng hộp thoại Duyệt/Trả và 79 nhánh `isOwner` đan xen trong `AdminProductsPage` (1.771 dòng) & `AdminProductDetailPage` (1.284 dòng)**:
   - `useAdminProductMutations(id, mode, canManage)` khóa cứng `id` lúc mount nên bảng `AdminProductsPage` không dùng được, phải gọi thẳng `adminProductsApi.approve`/`returnProduct` cùng 5 dòng `invalidateQueries` và sao chép hộp thoại Duyệt/Trả.
   - `apps/web/src/queries/registrant.ts` chỉ có 3 hook đọc (`useMyProducts`, `useMyProduct`, `useMyRegistrationUnits`) và 0 mutation hook, buộc `AdminProductsPage`, `AdminProductDetailPage`, `MySettingsPage` và `ProductDraftEditor` gọi thẳng `myProductsApi.*` / `myRegistrationUnitsApi.*` và tự thao tác `queryClient`.
   - `MyProductsPage.tsx` (17 dòng) và `MyProductDetailPage.tsx` (6 dòng) chỉ là vỏ mỏng chuyển `mode="owner"` vào `AdminProductsPage` (49 nhánh `isOwner`) và `AdminProductDetailPage` (30 nhánh `isOwner`), khiến hai trang quản trị trộn lẫn hoàn toàn trạng thái, cột bảng, hành động và điều hướng của **Người dùng** với **Quản trị**/**Chủ trì**.

---

## Solution

Tách máy trạng thái thành **deep module** thuần TypeScript kiểm thử được bằng `node --test` (theo khuôn mẫu sẵn có của `save-product-draft.ts` và `private-attachment-cache.ts`), đồng thời chuẩn hóa 1 seam đột biến Hồ sơ/Đơn vị đăng ký duy nhất trong `queries/` và tách sạch vỏ **Người dùng** khỏi **Quản trị**/**Chủ trì**:

1. **Module máy trạng thái Xác thực (`apps/web/src/lib/auth-flows.ts`) + `apps/web/test/auth-flows.test.ts`**:
   - Đóng gói toàn bộ luồng quyết định & chuyển trạng thái của `RegisterPage`, `GoogleSignIn` và `VerifyOtpPage` (xóa phiên cũ trước khi đăng ký, xử lý `GoogleResult` 3 nhánh `session`/`profile`/`link`, bảo vệ hủy qua `AbortSignal` khi unmount, xác thực/gửi lại OTP, đếm ngược cooldown và ánh xạ lỗi `410`/`409`/`401`/`429`).
   - Chuyển 100% kịch bản kiểm tra từ phần fake-React của `api-integration.check.mjs` sang unit test trực tiếp `apps/web/test/auth-flows.test.ts` chạy bằng `node --test`, sau đó gỡ bỏ khối regex giả lập React (~410 dòng) khỏi `api-integration.check.mjs` (giữ nguyên toàn bộ phần kiểm tra `attachments`, `api-error`, `auth` session, `base-request`, `authApi`, `pending-email`, loader `_auth.verify-otp`, `loadGoogleIdentity` và `client` envelope/401).
2. **Module trạng thái Phiếu chấm Giám khảo (`apps/web/src/lib/judge-evaluation.ts`) + mutation hooks trong `apps/web/src/queries/judge.ts`**:
   - Tách toàn bộ lưu/đọc/xóa nháp `sessionStorage` (tiêm `Storage` tùy chọn để test không cần DOM), lọc nháp theo tiêu chí phân công, đối chiếu `reconcileRemoteEvaluation`, phát hiện xung đột `versionToken`, khóa `SUBMITTED`/`EXCLUDED`, tổng hợp tiến độ/điểm và tạo payload điểm sang `lib/judge-evaluation.ts` kèm unit test `apps/web/test/judge-evaluation.test.ts`.
   - Đưa `useSaveEvaluation` và `useSubmitEvaluation` vào `apps/web/src/queries/judge.ts` làm seam duy nhất cho API chấm điểm, xóa cache và thông báo toast.
3. **Seam đột biến Hồ sơ & Đơn vị đăng ký (`queries/admin-products.ts`, `queries/registrant.ts`) + Hộp thoại Duyệt/Trả chung (`ProductReviewDialog.tsx`)**:
   - Chuẩn hóa một hàm `invalidateProductQueries(queryClient, options)` và cho phép mutation quản trị nhận `productId` tại điểm gọi để dùng chung giữa bảng và trang chi tiết.
   - Bổ sung `useMyProductMutations()` và `useMyRegistrationUnitMutations()` vào `apps/web/src/queries/registrant.ts` để xóa sạch toàn bộ 14 điểm gọi thẳng `myProductsApi.*`, `adminProductsApi.*`, `myRegistrationUnitsApi.*`, `judgeApi.*` và các khối `invalidateQueries` sao chép trong trang/component.
   - Tách `apps/web/src/components/products/ProductReviewDialog.tsx` dùng chung giữa `AdminProductsPage` và `AdminProductDetailPage`.
   - Giữ nguyên cấu trúc form Mẫu số 01 của `ProductDraftEditor.tsx` (2.044 dòng), chỉ nối thao tác tạo đơn vị đăng ký qua `useMyRegistrationUnitMutations`.
4. **Tách vỏ Người dùng (`MyProductsPage`, `MyProductDetailPage`) khỏi Quản trị/Chủ trì (`AdminProductsPage`, `AdminProductDetailPage`)**:
   - Đưa toàn bộ nhánh `OWNER` ra khỏi `AdminProductsPage` và `AdminProductDetailPage` về đúng `MyProductsPage.tsx` và `MyProductDetailPage.tsx`, dùng chung các khối hiển thị thuần (huy hiệu trạng thái, bảng/thẻ tóm tắt, `ProductInformationTab`, `ProductProgressTab`, liên kết in/đính kèm) để gỡ bỏ 79 nhánh `isOwner` đan xen mà giữ nguyên 100% giao diện, đường dẫn và hành vi.

---

## User Stories

1. Là kỹ sư frontend chỉnh sửa màn hình Đăng ký, Đăng nhập Google hoặc Xác thực OTP, tôi muốn sửa hook/import trong TSX mà không làm sập regex giả lập React, đồng thời kiểm thử mọi nhánh lỗi `409`/`410`/`401`/`429` và unmount bằng `node --test` chạy trong mili-giây.
2. Là **Giám khảo** chấm điểm nhiều tiêu chí và có thể mở lại phiên hoặc gặp xung đột phiên bản `409`, tôi muốn khôi phục nháp, phát hiện xung đột, khóa khi đã nộp/bị loại và lưu/nộp phiếu được kiểm thử tự động chặt chẽ.
3. Là kỹ sư frontend bổ sung hoặc sửa thao tác trên Hồ sơ sản phẩm hay Đơn vị đăng ký, tôi muốn mọi mutation và làm mới bộ nhớ đệm (`invalidateQueries`) đi qua duy nhất `queries/admin-products.ts` và `queries/registrant.ts` thay vì gọi thẳng `*Api` từ trang.
4. Là kỹ sư frontend bảo trì không gian **Người dùng** (`/my/products*`) hoặc không gian **Quản trị**/**Chủ trì** (`/admin/products*`, `/admin/registrations*`), tôi muốn đọc và sửa đúng trang của vai trò đó mà không phải lần qua 79 nhánh điều kiện `isOwner`.

---

## Implementation Decisions

### 1. Máy trạng thái Xác thực (`apps/web/src/lib/auth-flows.ts`)

```ts
export interface AuthFlowDeps {
  readonly clearPendingEmail: () => void;
  readonly writePendingEmail: (pending: PendingRegistration) => void;
  readonly setSession?: (session: Session) => void;
}

export function submitRegistrationFlow(
  input: { fullName: string; email: string; phone: string; password: string },
  deps: AuthFlowDeps & {
    readonly register: typeof authApi.register;
    readonly validatePasswordBytes: (password: string) => void;
  },
): Promise<
  | { readonly ok: true; readonly navigateTo: '/verify-otp'; readonly search: { legacy?: true }; readonly toastMessage: string }
  | { readonly ok: false; readonly error: string }
>;

export function resolveGoogleResultFlow(
  result: GoogleResult,
  deps: AuthFlowDeps & { readonly homeFor: (user: Session['user']) => string },
):
  | { readonly kind: 'navigate'; readonly to: string; readonly search?: Record<string, never> }
  | { readonly kind: 'profile'; readonly profile: GoogleProfileResult; readonly suggestedName: string };

export function submitGoogleProfileFlow(
  profile: GoogleProfileResult,
  value: { fullName: string; phone: string },
  signal: AbortSignal | null,
  deps: Pick<AuthFlowDeps, 'writePendingEmail'> & { readonly googleRegister: typeof authApi.googleRegister },
): Promise<
  | { readonly kind: 'aborted' }
  | { readonly kind: 'navigate'; readonly to: '/verify-otp' }
  | { readonly kind: 'error'; readonly error: string }
>;

export function isPendingSessionExpired(pending: PendingRegistration | null, now: number): boolean;
export function isPendingOtpExpired(pending: PendingRegistration | null, now: number): boolean;
export function computeOtpResendSecondsLeft(
  pending: PendingRegistration | null,
  email: string,
  cooldownEmail: string,
  legacyResendAt: number,
  now: number,
): number;

export function submitVerifyOtpFlow(...): Promise<VerifyOtpOutcome>;
export function resendOtpFlow(...): Promise<ResendOtpOutcome>;
```

- **Ràng buộc chuyển đổi `api-integration.check.mjs`**:
  - Chỉ gỡ plugin ảo `auth-ui-check` (dòng 12–60) và phần dựng giả React (dòng 479–839) sau khi toàn bộ kịch bản kiểm tra của 3 màn hình (`RegisterPage`, `VerifyOtpPage`, `GoogleSignIn`) đã có test tương đương chạy xanh trong `apps/web/test/auth-flows.test.ts`.
  - Giữ lại trong `api-integration.check.mjs`: `validateProductFile`, `formatFormEntries`, `authConstants`, `ApiError`/`messageOf`, `auth` session, `base-request`, `authApi`, `pending-email`, route loader `_auth.verify-otp`, `loadGoogleIdentity` singleton/SSR blank `GoogleSignIn` và phần kiểm tra `client` envelope/201/multipart/blob/401.

### 2. Máy trạng thái Phiếu chấm Giám khảo (`apps/web/src/lib/judge-evaluation.ts` + `apps/web/src/queries/judge.ts`)

```ts
export interface StoredJudgeDraft {
  readonly baseVersionToken?: string;
  readonly selected: Record<string, string>;
  readonly notes: Record<string, string>;
}

export function judgeDraftStorageKey(userId: string, productId: string): string;
export function readStoredJudgeDraft(storageKey: string, storage?: Pick<Storage, 'getItem'> | null): StoredJudgeDraft | null;
export function writeStoredJudgeDraft(storageKey: string, draft: StoredJudgeDraft, storage?: Pick<Storage, 'setItem'> | null): void;
export function clearStoredJudgeDraft(storageKey: string, storage?: Pick<Storage, 'removeItem'> | null): void;
export function areStringRecordsEqual(a: Record<string, string>, b: Record<string, string>): boolean;
export function isEvaluationLocked(status?: string): boolean;
export function buildServerEvaluationState(remoteData: EvaluationData): ServerEvaluationState;
export function filterDraftToAssigned(draft: StoredJudgeDraft, state: Pick<ServerEvaluationState, 'validSubCriterionIds' | 'validOptionsBySubCriterion'>): { selected: Record<string, string>; notes: Record<string, string> };
export function reconcileRemoteEvaluation(input: ReconcileRemoteEvaluationInput): ReconcileRemoteEvaluationResult;
export function summarizeEvaluationProgress(criteria: EvaluationData['criteria'], selected: Record<string, string>): {
  readonly total: number;
  readonly maxPossibleScore: number;
  readonly completed: number;
  readonly completedCriteria: number;
};
export function buildEvaluationScoresPayload(
  criteria: EvaluationData['criteria'],
  selected: Record<string, string>,
  notes: Record<string, string>,
): Array<{ subCriterionId: string; optionId: string; note?: string }>;
```

- Trong `apps/web/src/queries/judge.ts`: bổ sung `useSaveEvaluation(productId)` và `useSubmitEvaluation(productId)` sở hữu `judgeApi.save`, `judgeApi.submit` và làm mới đúng tập `queryKeys` (`judge.queueAll` khi lưu nháp; thêm `judge.evaluation(productId)`, `admin.all`, `adminProducts.all`, `myProducts.all`, `publicProducts.all` khi nộp phiếu).

### 3. Seam đột biến Hồ sơ & Đơn vị đăng ký (`queries/admin-products.ts`, `queries/registrant.ts`, `ProductReviewDialog.tsx`)

- `invalidateProductQueries(queryClient, options)` là hàm duy nhất xóa cache hồ sơ quản trị và các view liên quan (`adminProducts`, `admin`, `judge`, `myProducts`, `publicProducts`).
- `useAdminProductMutations(boundId?, mode?, canManage?)` (hoặc truyền `productId` tại điểm gọi cho các thao tác dùng trên bảng như `approve`, `returnProduct`, và hỗ trợ đồng thời cho trang chi tiết) xóa bỏ hoàn toàn nhu cầu gọi thẳng `adminProductsApi.*` từ `AdminProductsPage`.
- `apps/web/src/queries/registrant.ts` bổ sung:
  - `useMyProductMutations()`: `submit(productId)`, `remove(productId)`, `removeAttachment({ productId, attachmentId })` — sở hữu cập nhật/xóa cache `queryKeys.myProducts.detail(productId)` và làm mới `queryKeys.myProducts.listAll` cùng toast.
  - `useMyRegistrationUnitMutations()`: `create(payload)`, `update({ id, payload })`, `remove(id)` — sở hữu làm mới `queryKeys.myRegistrationUnits.all`.
- `apps/web/src/components/products/ProductReviewDialog.tsx`: hộp thoại Duyệt/Trả dùng chung cho cả `AdminProductsPage` và `AdminProductDetailPage` (nhập lý do, bắt buộc lý do khi trả lại, trạng thái đang gửi, thông báo lỗi).
- `ProductDraftEditor.tsx` giữ nguyên cấu trúc biểu mẫu 2.044 dòng, chỉ đổi `createUnit` sang `useMyRegistrationUnitMutations().create` và bỏ lời gọi trực tiếp `myRegistrationUnitsApi`.

### 4. Tách vỏ Người dùng khỏi Quản trị/Chủ trì

- `apps/web/src/pages/registrant/MyProductsPage.tsx` và `apps/web/src/pages/registrant/MyProductDetailPage.tsx` trở thành trang đầy đủ cho **Người dùng** (`USER_KIND.REGISTRANT`), sử dụng `useMyProducts` / `useMyProduct` / `useMyProductMutations` và chia sẻ các khối trình bày dùng chung (bảng/thẻ tóm tắt, huy hiệu trạng thái, `ProductInformationTab`, `ProductProgressTab`, liên kết in/tệp đính kèm).
- `apps/web/src/pages/admin/AdminProductsPage.tsx` và `apps/web/src/pages/admin/AdminProductDetailPage.tsx` chỉ còn phục vụ `PRODUCTS | REGISTRATIONS` (**Quản trị** / **Chủ trì**), loại bỏ nhánh `OWNER` và toàn bộ 79 điều kiện `isOwner` đan xen ở hai trang này.
- Không đổi bất kỳ route URL, query search hay quyền truy cập nào; không sửa trực tiếp `routeTree.gen.ts`.

---

## Testing Decisions

- **Unit tests thuần (`node --test`)**:
  - Bổ sung `apps/web/test/auth-flows.test.ts` phủ 100% kịch bản đăng ký, OTP, cooldown, `410`/`409`/`401`/`429`, Google `session`/`profile`/`link`, hủy khi unmount (`AbortSignal`) từng chạy qua fake-React trong `api-integration.check.mjs`.
  - Bổ sung `apps/web/test/judge-evaluation.test.ts` phủ 100% lưu/đọc/xóa nháp (in-memory `Storage`), lọc tiêu chí được phân công, `reconcileRemoteEvaluation` (khôi phục nháp sạch, xung đột `baseVersionToken`, giữ nháp khi refetch nền, khóa & xóa nháp khi `SUBMITTED`/`EXCLUDED`), tổng điểm/tiến độ và `buildEvaluationScoresPayload`.
  - Giữ xanh toàn bộ unit test hiện có (`apps/web/test/*.test.ts`, `scripts/dev-cloud.test.mjs`).
- **Kiểm tra tĩnh, build SSR và 9 check scripts web**:
  - `pnpm --filter @ocop/web format:check`, `pnpm --filter @ocop/web typecheck`, `pnpm --filter @ocop/web build` (client + SSR).
  - Chạy đủ 9 script `apps/web/test/*.check.mjs` (đặc biệt xác nhận `api-integration.check.mjs` sau khi gỡ khối fake-React, `api-boundary.check.mjs`, `router.check.mjs`, các check SSR và `built-server.check.mjs`).
- **Kiểm tra giao diện trực tiếp bằng MCP `agent-desktop`**:
  - Luồng `/register`, `/login`, `/verify-otp`.
  - Luồng **Giám khảo** chấm điểm, lưu nháp, tải lại khôi phục nháp và nộp phiếu tại `/judge/products/:id`.
  - Luồng **Người dùng** (`/my/products`, `/my/products/:id`, `/my/settings`) và **Quản trị**/**Chủ trì** (`/admin/products`, `/admin/registrations`, hộp thoại Duyệt/Trả và trang chi tiết).

---

## Out of Scope

- Không sửa bất kỳ tệp nào trong `apps/be` hay `packages/shared` (100% độc lập với nhánh backend `#89`–`#92` và `#95`).
- Không chia nhỏ các section của biểu mẫu Mẫu số 01 trong `ProductDraftEditor.tsx` (2.044 dòng) ngoài việc chuyển lời gọi tạo đơn vị đăng ký sang `useMyRegistrationUnitMutations`.
- Không thay đổi URL route, cấu trúc query string hay hành vi nghiệp vụ hiển thị với người dùng cuối.

---

## Further Notes

### Ghi nhận quyết định kiến trúc (ADR ngắn)

1. **ADR-FE-State-01 — Thay khối fake-React regex trong `api-integration.check.mjs` bằng unit test thuần `auth-flows.test.ts`**: Thay vì vá regex import mong manh mỗi khi sửa React hooks trong 3 tệp Auth TSX, tách logic luồng xác thực ra `lib/auth-flows.ts` cho phép test trực tiếp bằng `node --test` không phụ thuộc Vite transform, đồng thời giữ nguyên toàn bộ phần kiểm tra hợp đồng API/client thật trong `api-integration.check.mjs`.
2. **ADR-FE-Workspace-01 — Một seam mutation trong `queries/` và tách vỏ Người dùng khỏi Quản trị/Chủ trì**: Tách rõ vỏ trang theo vai trò (`MyProducts*` so với `AdminProducts*`) và đặt toàn bộ mutation + `invalidateQueries` vào `queries/` loại bỏ 14 điểm gọi thẳng `*Api` và 79 nhánh `isOwner` đan xen mà không chạm tới form Mẫu số 01 nhạy cảm trong `ProductDraftEditor.tsx`.
