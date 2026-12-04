# Đặc tả: Đóng gói module Phân công và Quyền chấm của Giám khảo

**Trạng thái:** Đã duyệt đặc tả, hai seam kiểm thử và ba ticket triển khai. Sẵn sàng thực hiện.

**Liên kết nghiệp vụ:** `Part of #6` · Tham chiếu `#10` (tự động phân công và chấm theo cơ quan), `#11` (cấu hình cơ quan quản lý và đơn vị giám khảo) và `#13` (bổ sung, gỡ và khôi phục phiếu chấm). Không phát sinh migration cơ sở dữ liệu.

---

## Problem Statement

Khái niệm cốt lõi **"Giám khảo nào đang đủ điều kiện theo Cơ quan chủ trì quản lý, được nhìn thấy hoặc chấm hồ sơ nào theo phân công từng hồ sơ hay phân công cũ theo phân loại, và đang có hồ sơ mở nào chặn việc thu hồi quyền"** hiện bị phân tán và tự lắp ghép lại qua 8 module backend khác nhau. Dù đợt RBAC vừa qua đã tập trung được điều kiện nhận diện tài khoản **Giám khảo** hoạt động, việc lắp ghép thủ công ở các caller vẫn đang tạo ra **7 lỗi lệch nghiệp vụ sống**:

1. **Chặn nhầm khi thu hồi quyền chấm điểm của nhân sự**: Luồng cập nhật vai trò/trạng thái nhân sự đếm hồ sơ mở thuộc phân công cũ theo phân loại mà bỏ sót điều kiện loại trừ hồ sơ đã chuyển sang phân công theo từng hồ sơ (`judgeAssignments: { none: {} }`), làm chặn oan việc gỡ quyền `PRODUCT_SCORE` dù hồ sơ đã được phân công cho **Giám khảo** khác.
2. **Lặp nguyên lỗi chặn nhầm ở luồng sửa bảng Vai trò**: Luồng tắt hoặc bỏ `PRODUCT_SCORE` khỏi một vai trò trong bảng `roles` sao chép đúng truy vấn thiếu `judgeAssignments: { none: {} }` ở trên (khác với luồng tắt đơn vị công tác vốn có điều kiện này).
3. **Hiển thị độ phủ cơ quan bị lệch với danh sách cơ quan đang hoạt động**: Luồng đọc chi tiết hồ sơ quản trị khi chưa duyệt rơi về danh mục phân loại nhưng không lọc bỏ **Cơ quan chủ trì quản lý** đã vô hiệu hóa (`isActive = false`), trong khi luồng duyệt hồ sơ và chọn **Giám khảo** thủ công lại lọc hoạt động.
4. **Hở điều kiện lọc bộ tiêu chí cho Giám khảo**: Hai luồng xem danh sách và chi tiết bộ tiêu chí cho **Giám khảo** sao chép khối lọc ba nhánh dài nhưng bỏ sót kiểm tra **Giám khảo** đang hoạt động ở nhánh phân công theo hồ sơ, và bỏ sót đồng thời `agency.isActive`, `organizationUnit.isActive` lẫn kiểm tra **Giám khảo** hoạt động ở nhánh cơ quan quản lý.
5. **Số liệu hồ sơ cần xử lý trên Tổng quan lệch với tiến độ Giám khảo**: Khối hồ sơ cần xử lý đếm mọi phân công `isActive = true` mà không lọc **Giám khảo** đang hoạt động, trong khi bảng tiến độ **Giám khảo** ở ngay cùng API lại chỉ đếm **Giám khảo** hoạt động qua CTE SQL.
6. **Báo cáo độ phủ phân loại tính cả cơ quan đã tắt**: Hàm tính phân loại đã có đủ **Giám khảo** trên ảnh chụp báo cáo không lọc `agency.isActive = true` trên liên kết cơ quan của phân loại.
7. **Hồ sơ gỡ hết Giám khảo rơi nhầm về phân công cũ trên Tổng quan**: Khối hồ sơ cần xử lý dựa vào độ dài danh sách phân công đang hoạt động thay vì kiểm tra hồ sơ đã từng có bản ghi phân công riêng hay chưa, khiến hồ sơ đã duyệt nhưng bị gỡ hết **Giám khảo** rơi ngược về đếm **Giám khảo** theo phân loại cũ.

---

## Solution

Đóng gói toàn bộ luật phân công, đủ điều kiện theo **Cơ quan chủ trì quản lý**, truy cập phân công kép và kiểm tra hồ sơ mở vào **một deep module duy nhất** ở tầng tiện ích backend (thuần TypeScript, không thay đổi đồ thị NestJS DI, không gây vòng phụ thuộc), kết hợp:

1. **Lõi quyết định và dựng truy vấn thuần (`in-process`)**: Các hàm thuần không I/O cho phân giải **Cơ quan chủ trì quản lý**, đánh giá quyền truy cập hồ sơ theo ma trận `(chế độ phân công × mục đích × trạng thái hồ sơ × trạng thái phiếu)`, tổng hợp danh sách phân công và sinh đồng thời cặp điều kiện Prisma với raw SQL từ cùng một bảng hằng trạng thái — kiểm thử được trong vài mili-giây không cần PostgreSQL.
2. **Các thao tác nghiệp vụ một dòng khó dùng sai (`local-substitutable`)**: Cung cấp các điểm gọi hoàn chỉnh tự mang đúng `select`, thứ tự khóa chống deadlock và điều kiện phân công kép cho 8 caller backend, khiến việc quên `judgeAssignments: { none: {} }`, `ACTIVE_JUDGE_WHERE`, `agency.isActive`, `organizationUnit.isActive` hay chốt chế độ theo tổng bản ghi phân công trở nên bất khả thi.
3. **Chính sách tách rõ lịch sử và phân công mới cho Cơ quan chủ trì quản lý**: Giữ nguyên snapshot đã chụp lúc duyệt khi hiển thị độ phủ lịch sử trên chi tiết hồ sơ, nhưng buộc kiểm tra `Cơ quan chủ trì quản lý` đang hoạt động thực tế (`isActive = true`) khi liệt kê hoặc bổ sung **Giám khảo** thủ công.

---

## User Stories

1. Là **Quản trị**, tôi muốn thu hồi quyền chấm điểm (`PRODUCT_SCORE`) của một nhân sự hoặc bỏ quyền này khỏi một vai trò thành công khi các hồ sơ mở trong phân loại cũ đã chuyển sang phân công theo từng hồ sơ cho người khác, để không bị chặn nhầm bởi dữ liệu phân công cũ.
2. Là **Quản trị**, tôi muốn khi tắt một đơn vị công tác, hệ thống vẫn kiểm tra hồ sơ mở bằng đúng cơ chế khóa dòng chuẩn chống deadlock và cùng quy tắc phân công kép như khi thu hồi quyền của nhân sự hay vai trò.
3. Là **Chủ trì** hoặc **Quản trị**, tôi muốn khi xem chi tiết một hồ sơ chưa duyệt, phần độ phủ **Cơ quan chủ trì quản lý** chỉ tính các cơ quan đang hoạt động của phân loại sản phẩm, khớp với những gì hệ thống sẽ tự động phân công khi duyệt.
4. Là **Chủ trì** hoặc **Quản trị**, tôi muốn với hồ sơ đã duyệt, phần độ phủ cơ quan giữ nguyên các **Cơ quan chủ trì quản lý** đã chụp trong snapshot lúc duyệt để bảo toàn lịch sử kiểm toán, kể cả khi một cơ quan bị tắt sau đó.
5. Là **Chủ trì** hoặc **Quản trị**, tôi muốn khi mở danh sách ứng viên hoặc bổ sung thủ công **Giám khảo** cho hồ sơ, hệ thống chỉ cho phép **Giám khảo** đang hoạt động thuộc đơn vị công tác đang hoạt động và thuộc **Cơ quan chủ trì quản lý** đang hoạt động thực tế.
6. Là **Giám khảo**, tôi muốn chỉ nhìn thấy các bộ tiêu chí thuộc phân loại tôi thực sự có quyền chấm (phân công đang hoạt động với tài khoản, đơn vị công tác và **Cơ quan chủ trì quản lý** đều đang hoạt động), không thấy nhầm bộ tiêu chí qua đơn vị hoặc cơ quan đã bị tắt.
7. Là **Giám khảo**, tôi muốn hàng đợi hồ sơ (dù sắp xếp theo ngày, tên, trạng thái phiếu hay tổng điểm), quyền tải tệp minh chứng và quyền mở/lưu/nộp phiếu chấm luôn áp dụng cùng một quy tắc phân công kép và trạng thái hồ sơ nhất quán, không bao giờ lệch tổng số với danh sách hiển thị.
8. Là **Chủ trì** hoặc **Quản trị**, tôi muốn số **Giám khảo** được phân công trên khối "Hồ sơ cần xử lý" của bảng Tổng quan khớp tuyệt đối với bảng "Tiến độ Giám khảo" (chỉ tính **Giám khảo** đang hoạt động) và hiển thị đúng `0` thay vì rơi về phân công cũ khi hồ sơ đã duyệt bị gỡ hết **Giám khảo**.
9. Là **Chủ trì** hoặc **Quản trị**, tôi muốn chỉ số độ phủ phân loại trên Tổng quan và Báo cáo chỉ xét các **Cơ quan chủ trì quản lý** đang hoạt động của phân loại, không bị sai lệch bởi cơ quan đã tắt.
10. Là hệ thống tính điểm, tôi muốn khi tính lại kết quả cho hồ sơ đã hoàn tất có thêm phiếu mới, phiếu hợp lệ trước đó của một **Giám khảo** đã nghỉ việc sau khi chấm xong vẫn được bảo toàn theo bản ghi phân công đang hoạt động của hồ sơ.
11. Là kỹ sư phát triển, tôi muốn toàn bộ quy tắc phân công kép (`ProductJudgeAssignment` so với `JudgeAssignment` cũ) nằm gọn trong một module duy nhất, để khi dự án gỡ hẳn phân công cũ theo phân loại về sau chỉ cần chỉnh đúng một nơi.

---

## Implementation Decisions

### 1. Kiến trúc module và phân tầng phụ thuộc

- Đặt một module thuần TypeScript dùng chung cho tầng nghiệp vụ backend (nhận `PrismaService` hoặc `Prisma.TransactionClient`, tiêu thụ các hằng lọc **Giám khảo** và đơn vị sẵn có ở tầng Prisma mà không tạo vòng phụ thuộc giữa các repository hay tiện ích, không cần sửa NestJS DI).
- Module kết hợp hai loại phụ thuộc theo `/codebase-design`:
  - **`in-process`**: các hàm quyết định thuần và hàm dựng biểu thức truy vấn Prisma/SQL (không I/O, kiểm thử trực tiếp bằng mili-giây).
  - **`local-substitutable`**: các thao tác đọc/khóa/kiểm tra trên PostgreSQL qua Prisma (không dựng port hay DB giả lập một-adapter; kiểm chứng bằng PostgreSQL cục bộ trong bộ `test:db`).
- Giữ nguyên đường dẫn đóng băng của phân công cũ theo phân loại (`replaceAssignments`) nằm ngoài interface của module mới để không làm loãng depth vì một thao tác di sản sắp gỡ bỏ.

### 2. Interface đã chốt (Hybrid C+B từ vòng so sánh thiết kế)

Đoạn khai báo kiểu dưới đây mã hóa chính xác hình dạng interface đã chốt cho hai nhóm xuất khẩu của module (rút gọn từ bước thiết kế đối chiếu):

```ts
export type ScoringDb = PrismaService | Prisma.TransactionClient;
export type ScoringAssignmentMode = 'per-product' | 'legacy';
export type AgencyResolutionMode = 'display' | 'assignment';
export type JudgeProductAccessKind = 'score' | 'read' | 'attachment';
export type ProductRosterPolicy = 'active-judges' | 'scoring';

// --- Nhóm 1: Thuần in-process (không I/O, kiểm thử bằng ms) ---
export function resolveRequiredAgencies(
  source: RequiredAgencySource,
  mode: AgencyResolutionMode,
): ManagingAgencySummary[];

export function evaluateJudgeProductAccess(
  input: JudgeProductAccessInput,
): JudgeProductAccessDecision;

export function summarizeProductScoring(
  input: ProductScoringSummaryInput,
): ProductScoringSummary;

export function judgeQueueFilter(judgeId: string): {
  readonly prisma: Prisma.ProductWhereInput;
  readonly sql: (productAlias?: 'p') => Prisma.Sql;
};

export function judgeVisibleCategoryWhere(
  judgeId: string,
): Prisma.ProductCategoryWhereInput;

// --- Nhóm 2: Thao tác DB/giao dịch local-substitutable (1 dòng khó dùng sai) ---
export function assertNoOpenScoringWork(
  tx: Prisma.TransactionClient,
  scope: { readonly judgeIds: readonly string[] } | { readonly organizationUnitId: string },
  conflictMessage: string,
): Promise<void>;

export function listEligibleJudges(
  db: ScoringDb,
  target:
    | { readonly mode: 'auto'; readonly categoryId: string }
    | { readonly mode: 'manual'; readonly productId: string; readonly excludeAssigned?: boolean },
): Promise<{
  readonly requiredAgencies: ManagingAgencySummary[];
  readonly judges: EligibleJudgeRecord[];
}>;

export function assertJudgeEligibleForProduct(
  tx: Prisma.TransactionClient,
  productId: string,
  judgeId: string,
): Promise<EligibleJudgeRecord>;

export function resolveJudgeProductAccess(
  db: ScoringDb,
  params: { readonly judgeId: string; readonly productId: string; readonly access: 'score' | 'read' },
): Promise<ResolvedJudgeProductAccess>;
export function resolveJudgeProductAccess(
  db: ScoringDb,
  params: { readonly judgeId: string; readonly productId: string; readonly access: 'attachment' },
): Promise<ResolvedJudgeProductAccess | null>;

export function resolveProductRosters(
  db: ScoringDb,
  productIds: readonly string[],
  policy: ProductRosterPolicy,
): Promise<Map<string, ProductRoster>>;

export function queryJudgeProgress(db: ScoringDb): Promise<JudgeProgressRow[]>;
export function loadCoveredCategoryIds(db: ScoringDb): Promise<Set<string>>;
```

### 3. Bất biến nghiệp vụ, thứ tự khóa và xử lý lỗi

- **Chốt chế độ phân công kép (Dual-mode latch)**: Một hồ sơ thuộc chế độ `'per-product'` khi và chỉ khi tổng số bản ghi `ProductJudgeAssignment` không lọc trạng thái lớn hơn `0` (dù toàn bộ đã gỡ `isActive = false`). Nhánh phân công cũ `JudgeAssignment` chỉ được kích hoạt khi `judgeAssignments: { none: {} }` (`NOT EXISTS` trong SQL). Quy tắc này áp dụng đồng nhất ở kiểm tra hồ sơ mở, hàng đợi, tệp đính kèm, chấm điểm, `needsAttention`, `judgeProgress` và tính lại kết quả.
- **Chính sách Cơ quan chủ trì quản lý (`display` so với `assignment`)**:
  - Chế độ `'display'` (hiển thị độ phủ trên chi tiết hồ sơ): nếu hồ sơ đã có snapshot hợp lệ lúc duyệt thì giữ nguyên snapshot (chỉ bỏ bản ghi lỗi cấu trúc hoặc mang `isActive: false`); nếu chưa duyệt thì rơi về danh sách cơ quan của phân loại đã lọc `agency.isActive === true` (sắp theo `order ASC, code ASC`). Trường metadata cơ quan của phân loại tách riêng nếu giao diện cần hiện đầy đủ danh mục.
  - Chế độ `'assignment'` (`listEligibleJudges` thủ công, `approveProduct` tự động, `assertJudgeEligibleForProduct`): luôn yêu cầu chuỗi ba tầng đang hoạt động thực tế — tài khoản **Giám khảo** hoạt động có `PRODUCT_SCORE`, đơn vị công tác `organizationUnit.isActive === true`, và **Cơ quan chủ trì quản lý** thực tế `managingAgency.isActive === true` khớp với cơ quan yêu cầu. Khi duyệt tự động mà không có cơ quan hoạt động nào thì trả danh sách trống (không tự gán toàn bộ giám khảo); khi bổ sung thủ công trên phân loại chưa gắn cơ quan thì cho chọn từ tập **Giám khảo** hoạt động có đơn vị/cơ quan hợp lệ.
- **Phân biệt hai chính sách danh sách phân công (`ProductRosterPolicy`)**:
  - `'active-judges'` (dùng cho bảng Tổng quan `needsAttention` khớp `judgeProgress`): nhánh theo hồ sơ lọc cả `isActive = true` lẫn **Giám khảo** đang hoạt động.
  - `'scoring'` (dùng cho `recomputeProductResult` và dữ liệu in): nhánh theo hồ sơ lọc `isActive = true`, bảo toàn phiếu hợp lệ của **Giám khảo** đã nghỉ việc sau khi nộp.
- **Thứ tự khóa chống deadlock toàn cục**:
  - `assertNoOpenScoringWork` bắt buộc chạy trong giao dịch hiện hữu (`tx`), tự khử trùng và sắp xếp tăng dần `judgeIds`, khóa `product_categories` (`ORDER BY "id" ASC FOR UPDATE`) trước khi khóa `users` (`ORDER BY "id" ASC FOR UPDATE`), tương thích hoàn toàn sau khóa `staff_access_mutation`, `roles` hoặc `organization_units`. Caller không được khóa `users` trước khi gọi hàm này.
  - Các hàm ghi trên hồ sơ (`approveProduct`, `addProductJudgeAssignment`, lưu/nộp phiếu) tiếp tục giữ khóa `product_categories` trước `products` và kiểm tra lại `categoryId` trước khi gọi `listEligibleJudges`, `assertJudgeEligibleForProduct` hoặc `resolveJudgeProductAccess(..., { access: 'score' })`.
- **Không thay đổi lược đồ DB và hợp đồng HTTP**: Không có migration PostgreSQL; giữ nguyên toàn bộ mã lỗi HTTP (`400`, `403`, `404`, `409`) và thông điệp tiếng Việt/Anh hiện hành cho các đường dẫn nghiệp vụ.

---

## Testing Decisions

- **Nguyên tắc kiểm thử**: Kiểm thử tại interface công khai của module mới ở cả hai tầng (`in-process` và `local-substitutable`), thay thế các mock test nông soi cấu trúc AST Prisma bên trong repository thay vì chồng thêm lớp mock.
- **Hai seam kiểm thử chính**:
  1. **Seam `in-process` (unit test chạy bằng mili-giây)**: Kiểm thử trực tiếp `resolveRequiredAgencies` (`display` so với `assignment`, snapshot hợp lệ/lỗi/tắt, fallback phân loại có cơ quan tắt), `evaluateJudgeProductAccess` (đủ ma trận `per-product` so với `legacy` × `score`/`read`/`attachment` × mọi `ProductStatus` × `EXCLUDED`/`SUBMITTED`), `summarizeProductScoring` (chốt chế độ khi `totalPerProductAssignments > 0` dù `activePerProductJudgeIds` rỗng), `judgeQueueFilter` và `judgeVisibleCategoryWhere`.
  2. **Seam `local-substitutable` trên PostgreSQL thật (1 bộ DB spec chuyên biệt + hồi quy hiện có)**:
     - **Hồi quy đủ 7 lỗi sống**: (1–2) gỡ `PRODUCT_SCORE` của nhân sự / tắt vai trò / tắt đơn vị công tác thành công khi hồ sơ mở của phân loại đã chuyển sang `ProductJudgeAssignment` và vẫn chặn 409 nếu còn hồ sơ mở chưa chuyển; (3) `findAdminProduct` bỏ qua cơ quan đã tắt khi chưa duyệt, giữ snapshot khi đã duyệt, còn `listEligibleJudges`/`addProductJudgeAssignment` chặn cơ quan đã tắt sau khi duyệt; (4) bộ tiêu chí của **Giám khảo** loại đúng **Giám khảo**/đơn vị/cơ quan đã tắt; (5 & 7) `needsAttention` khớp `judgeProgress` khi **Giám khảo** bị vô hiệu hóa và không rơi nhầm về phân công cũ khi gỡ hết **Giám khảo**; (6) `loadCoveredCategoryIds` bỏ qua cơ quan đã tắt.
     - **Kiểm chứng tương đương Prisma với raw SQL (bắt buộc)**: trên cùng tập dữ liệu biên (giám khảo hoạt động/tắt, phân công bị gỡ, phiếu `EXCLUDED`, hồ sơ cũ chưa chuyển, hồ sơ đã chuyển nhưng gỡ hết giám khảo), khẳng định `judgeQueueFilter().prisma` và `judgeQueueFilter().sql('p')` trả đúng một tập ID hồ sơ giống hệt nhau, đồng thời số liệu `queryJudgeProgress` khớp `resolveProductRosters(..., 'active-judges')`.
     - **Đồng thời khóa**: kiểm chứng chạy đồng thời `assertNoOpenScoringWork` với luồng duyệt/chấm không xảy ra deadlock.
- **Tiền lệ kiểm thử**: Các bộ kiểm thử tích hợp PostgreSQL hiện có cho quy trình bốn vai trò, phân công, chấm điểm, truy cập nhân sự, quản lý vai trò và tổng quan báo cáo.

---

## Out of Scope

- Không gỡ bỏ bảng `JudgeAssignment` hay màn hình phân công cũ `/admin/assignments` (vẫn phục vụ hồ sơ lịch sử theo `AGENTS.md`).
- Không xóa `AdminRepository` hay hợp nhất `PrintDataService` (thuộc Đề xuất #3).
- Không gộp hai nhánh Prisma và raw SQL của `listQueue` hay `listEvaluations` thành một truy vấn duy nhất (thuộc Đề xuất #5).
- Không tách thêm các lõi nghiệp vụ thuần khác như lịch sự kiện hay snapshot phiếu chấm (thuộc Đề xuất #4).
- Không tự đóng `#6`, `#10`, `#11`, `#13`; chỉ bình luận bằng chứng kiểm chứng lên `#10`, `#11`, `#13` sau khi hoàn tất.

---

## Further Notes

### Ghi nhận quyết định kiến trúc (ADR ngắn)

1. **ADR-Scoring-01 — Chính sách phân tách lịch sử và phân công mới cho Cơ quan chủ trì quản lý**: Hồ sơ đã duyệt giữ nguyên snapshot cơ quan tại thời điểm duyệt cho hiển thị độ phủ kiểm toán, trong khi thao tác liệt kê ứng viên và bổ sung **Giám khảo** thủ công bắt buộc kiểm tra chuỗi hoạt động thực tế (`Giám khảo` → `Đơn vị công tác` → `Cơ quan chủ trì quản lý` đều `isActive = true`).
2. **ADR-Scoring-02 — Kiểm chứng tương đương Prisma và raw SQL bằng bộ DB spec bắt buộc**: Vì TypeScript không thể kiểm tra tĩnh sự khớp nhau giữa `Prisma.WhereInput` và `Prisma.Sql`, cả hai biểu thức phải sống cùng một module từ cùng bảng hằng trạng thái và được khóa bằng kiểm thử đối chiếu trên PostgreSQL cục bộ.
