# Khảo sát dự án mã nguồn mở lưu trữ và tải ảnh/tệp cho `chamdiemocop`

Ngày khảo sát: 2026-11-22, Asia/Saigon. Đây là nghiên cứu dựa trên mã nguồn hiện tại của `chamdiemocop`, API GitHub chính thức, mã nguồn/tài liệu gốc của từng dự án và sổ đăng ký npm tại thời điểm khảo sát; chưa cài đặt, kiểm thử hiệu năng, thay đổi mã nguồn ứng dụng hay triển khai thực tế lên máy chủ cloud.

## Tóm tắt và khuyến nghị nhanh

Với kiến trúc hiện tại của `chamdiemocop` (NestJS + PostgreSQL + React/TanStack SSR, chạy trên một VPS Ubuntu đơn chưa có domain, phát triển cục bộ trên `localhost` qua SSH tunnel `pnpm dev:cloud`), **nên chọn một kho lưu trữ đối tượng chuẩn S3 tự vận hành đặt phía sau backend NestJS** thay vì dùng máy chủ lưu ảnh trả URL công khai trực tiếp. Lý do cốt lõi nằm ở quy tắc nghiệp vụ của dự án: một tệp đính kèm có thể là **ảnh**, **PDF minh chứng** hoặc **video tới 50 MB** (cần HTTP Byte Range `206`), và quyền xem công khai phụ thuộc động vào trạng thái hồ sơ (`Product.status`) trong PostgreSQL.

- **Đề xuất hàng đầu (1 lựa chọn chính)**: **SeaweedFS** ([`seaweedfs/seaweedfs`](https://github.com/seaweedfs/seaweedfs), `Apache-2.0`, `4.54`). Chạy gọn trong một tiến trình duy nhất trên VPS 1 ổ đĩa (`weed mini -dir=...`), hỗ trợ đầy đủ S3 API + HTTP Byte Range `206` + xác thực khóa, không bị ràng buộc AGPL/GPL, chín muồi hơn RustFS, có sẵn Admin UI (mặc định chỉ lắng nghe loopback nếu chưa bật mật khẩu), và tích hợp vào NestJS bằng bộ SDK chuẩn `@aws-sdk/client-s3`. Khi chưa có domain, chỉ cần mở cổng S3 trên `127.0.0.1` của VPS và thêm một cổng SSH tunnel vào `scripts/dev-cloud.mjs` tương tự PostgreSQL là cả `localhost` và VPS dùng chung một kho tệp.
- **Phương án tối giản nhất nếu chưa muốn thêm dịch vụ mới**: giữ nguyên lưu trên đĩa cục bộ `STORAGE_PATH` trên VPS và chỉ chuyển sang S3 khi thực sự cần đồng bộ tệp tức thời giữa môi trường phát triển `localhost` trên Windows và VPS cloud (hoặc khi tách lưu trữ khỏi đĩa hệ điều hành).

## Bảng so sánh tổng quan các ứng viên

> Lưu ý ký hiệu giấy phép: các dự án dùng giấy phép copyleft mạnh (GPL/AGPL) hoặc có giới hạn bản thương mại được đánh dấu rõ bằng `⚠️`.

| Nhóm | Dự án & Kho chính thức | License | Bản phát hành gần nhất | Phổ biến & Bảo trì (GitHub) | Đáp ứng chính cho `chamdiemocop` | Thiếu / Rủi ro chính | Package / Image trên registry |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nhóm 1 (Object/File Storage) | **SeaweedFS** ([GitHub](https://github.com/seaweedfs/seaweedfs), [Docs](https://github.com/seaweedfs/seaweedfs/wiki)) | `Apache-2.0` | `4.54` (2026-11-16) | `36,186` stars; rất tích cực (push `2026-11-22`) | Đủ ảnh/PDF/video 50 MB, S3 API + Filer HTTP, Range `206`, auth, 1 binary `weed mini` cho 1 VPS | Không tự kiểm tra quyền nghiệp vụ/magic-bytes (giữ ở BE); cần sao lưu thư mục dữ liệu riêng | Docker `chrislusf/seaweedfs`; binary GitHub Releases; client npm `@aws-sdk/client-s3` (`3.1175.0`) |
| Nhóm 1 (Object/File Storage) | **RustFS** ([GitHub](https://github.com/rustfs/rustfs), [Docs](https://docs.rustfs.com/)) | `Apache-2.0` | `1.0.6` (2026-11-15) | `36,352` stars; rất tích cực (push `2026-11-22`) | S3 API đầy đủ, Range `206`, Presigned URL, Web Console kiểu MinIO, chế độ 1 node | Nhánh `1.0.x` còn mới (từ 09/2026); **còn issue OOM/tích tụ RAM đang mở ở chế độ 1 ổ đĩa (`#9145`)**; SNSD không mở rộng tại chỗ sang đa đĩa | Docker `rustfs/rustfs`; binary/deb/rpm GitHub Releases; client npm `@aws-sdk/client-s3` |
| Nhóm 1 (Object/File Storage) | **Garage** ([Repo gốc](https://git.deuxfleurs.fr/Deuxfleurs/garage), [Mirror GitHub](https://github.com/deuxfleurs-org/garage), [Docs](https://garagehq.deuxfleurs.fr/)) | `⚠️ AGPL-3.0` | `v2.5.0` (2026-10-24) | `4,911` stars (mirror); bảo trì đều (push `2026-11-21`, chạy từ 2020) | Rất nhẹ, Rust, 1 node (`--single-node`), S3 + Range `206` + Presigned URL, bucket mặc định riêng tư | `⚠️ AGPL-3.0`; không có Web UI quản trị chính thức (dùng CLI/Admin API) | Docker `dxflrs/garage`; binary tĩnh tại `garagehq.deuxfleurs.fr/_releases.html`; client npm `@aws-sdk/client-s3` |
| Nhóm 1 (Cảnh báo ngừng bảo trì) | **MinIO** ([GitHub](https://github.com/minio/minio)) | `⚠️ AGPL-3.0` *(bản thay thế AIStor Free là giấy phép độc quyền)* | `RELEASE.2025-10-15T17-29-55Z` (2025-10-16) | `61,247` stars; **đã archive (`archived: true`)**, ngừng bảo trì | Từng đầy đủ S3 API + Console | **Không còn bảo trì/vá lỗi bảo mật**; đã bỏ binary biên dịch sẵn trước khi archive — **không chọn mới** | Không còn gói/image cộng đồng được duy trì |
| Nhóm 1 (Upload transport) | **tusd** ([GitHub](https://github.com/tus/tusd), [Docs](https://tus.github.io/tusd)) | `MIT` | `v2.10.2` (2026-11-19) | `3,925` stars; tích cực (push `2026-11-20`) | Upload tiếp tục khi rớt mạng (resumable) cho video lớn, có hook `pre-create`/`post-finish`, hỗ trợ lưu đĩa/S3 | Chỉ là tầng truyền tải upload; không giải quyết phân quyền tải xuống hay kho chia sẻ độc lập; phải đổi luồng FE | Docker `tusproject/tusd`; binary GitHub Releases; client npm `tus-js-client` (`4.3.1`, MIT) |
| Nhóm 2 (Upload/Image Host) | **Zipline** ([GitHub](https://github.com/diced/zipline), [Docs](https://zipline.diced.sh)) | `MIT` | `v4.8.4` (2026-11-20) | `3,519` stars; rất tích cực (push `2026-11-20`) | `POST /api/upload` trả URL, nhận ảnh/PDF/video, hỗ trợ Range `206`, xóa qua API, dùng PostgreSQL | URL `/raw/:id` mặc định công khai theo link (không hợp phơi thẳng cho PDF riêng tư/hồ sơ nháp); dư thừa web app/DB nếu giấu sau BE | GHCR `ghcr.io/diced/zipline` (cần PostgreSQL); gọi bằng HTTP REST |
| Nhóm 2 (Upload/Image Host) | **Chibisafe** ([GitHub](https://github.com/chibisafe/chibisafe), [Docs](https://chibisafe.app)) | `MIT` | `v6.7.0` (2026-10-22) | `2,814` stars; tích cực (push `2026-11-12`) | TypeScript, SQLite sẵn, chunked upload, nhận ảnh/PDF/video, API key trả direct URL, Caddy gắn CSP sandbox | Không có kiểm soát quyền đọc từng tệp (Caddy phục vụ `/app/uploads` công khai `ACAO: *`); gồm 3 container | Docker `chibisafe/chibisafe` + `chibisafe/chibisafe-server` + `caddy:2-alpine`; gọi HTTP REST |
| Nhóm 2 (Image/Video Host) | **Chevereto** ([GitHub](https://github.com/chevereto/chevereto), [Docs](https://v4-docs.chevereto.com/)) | `⚠️ AGPL-3.0` *(bản Lite/Pro thương mại)* | `4.5.9` (2026-11-02) | `1,019` stars; bảo trì đều (push `2026-11-02`) | Hosting ảnh & video có API và giao diện album | **Không hỗ trợ PDF**; đòi PHP + MySQL/MariaDB (thêm hệ DB khác PostgreSQL); `⚠️ AGPL-3.0` & giới hạn bản Free | GHCR `ghcr.io/chevereto/chevereto` / Docker Hub `chevereto/chevereto` *(chỉ bản Free)* |
| Nhóm 3 (File Server / MFT có Web UI + REST) | **SFTPGo Community** ([GitHub](https://github.com/drakkan/sftpgo), [Docs](https://docs.sftpgo.com/latest/)) | `⚠️ AGPL-3.0` *(bản Enterprise thương mại)* | `v2.7.6` (2026-09-19) | `12,844` stars; bảo trì tích cực (push `2026-11-21`) | WebAdmin + WebClient quản lý tài liệu tách theo User/Folder/Quota/API Key; REST API đủ `POST`/`GET` (Range `206`)/`DELETE`, hỗ trợ TUS, lưu file thật trên đĩa hoặc nối S3 phía sau, 1 binary Go / gói APT Ubuntu | **Không phải máy chủ S3** (dự án phải gọi REST riêng của SFTPGo, không dùng `@aws-sdk/client-s3`); `⚠️ AGPL-3.0`; stream lên S3 bản Community dùng file tạm trên đĩa (in-memory là bản Enterprise); cần tắt SFTP/FTP/WebDAV nếu không dùng | GHCR `ghcr.io/drakkan/sftpgo`, APT/deb/rpm/binary GitHub Releases; gọi HTTP REST (OpenAPI) |

*Dự án hay được nhắc thêm nhưng không thuộc ứng viên chính:*
- **Lsky Pro** ([`lsky-org/lsky-pro`](https://github.com/lsky-org/lsky-pro), `⚠️ GPL-3.0`, `4,700` stars, bản cuối `2.1` ngày `2022-08-17`): đầu README chính thức cảnh báo **bản mã nguồn mở đã ngừng bảo trì** (`开源版本已停止维护，不再进行新特性更新和 bug 修复`). Không nên chọn mới.
- **imgproxy** ([`imgproxy/imgproxy`](https://github.com/imgproxy/imgproxy), `Apache-2.0`, `11,207` stars, bản gần nhất `v4.0.24` ngày `2026-11-12`, container `ghcr.io/imgproxy/imgproxy`): **không phải máy chủ upload/lưu trữ**, mà là proxy resize/chuyển định dạng ảnh on-the-fly (bản OSS cũng không tạo preview PDF/video — tính năng này thuộc imgproxy Pro). Chỉ hữu ích nếu về sau muốn ghép phía trước kho S3 để tối ưu ảnh công khai.

---

## Đối chiếu mã hiện tại của `chamdiemocop`

Kiểm tra trực tiếp các tệp xử lý tệp đính kèm trong workspace cho thấy các yêu cầu ràng buộc cụ thể sau:

1. **Định dạng, dung lượng và kiểm tra nội dung thực (magic bytes)**:
   - Hệ thống cho phép tải lên **ảnh** (`png`, `jpg`, `jpeg`, `gif`, `webp`, tối đa `10 MB`), **PDF minh chứng** (`pdf`, tối đa `10 MB`) và **video minh chứng** (`mp4`, `webm`, `mov`, tối đa `50 MB`).
   - Sau khi Multer ghi tệp tạm bằng khóa UUIDv7, `inspectProductUpload` mở tệp đọc 12 byte đầu để phát hiện MIME thực tế và từ chối nếu không khớp phần mở rộng; nếu lỗi xảy ra (sai định dạng, lỗi DB, thiếu quyền), `CleanupRejectedUploadInterceptor` và khối `catch` trong `storeAttachment` xóa ngay tệp vừa ghi.
   - Nguồn: [product-files.ts](../../apps/be/src/utils/product-files.ts), [private-storage.ts](../../apps/be/src/utils/private-storage.ts), [cleanup-rejected-upload.interceptor.ts](../../apps/be/src/interceptors/cleanup-rejected-upload.interceptor.ts), [products.service.ts](../../apps/be/src/services/products.service.ts).

2. **Phân quyền đọc động theo trạng thái hồ sơ**:
   - Endpoint công khai `GET /api/products/:id/attachments/:attachmentId` chỉ trả về tệp khi tệp là `AttachmentType.IMAGE` hoặc video (`isVideoAttachmentName`) **và** trạng thái hồ sơ thuộc nhóm công khai (`SUBMITTED`, `APPROVED`, `SCORING`, `COMPLETED`). Tệp PDF minh chứng và mọi tệp của hồ sơ `DRAFT` hoặc `RETURNED` đều bị chặn (`404`).
   - Vì một hồ sơ có thể chuyển `SUBMITTED → RETURNED → SUBMITTED`, tính công khai của cùng một tệp có thể thay đổi theo thời gian.
   - Ba nhóm người dùng nội bộ đọc tệp qua các endpoint kiểm tra quyền riêng: chủ hồ sơ (`/api/my/products/:id/attachments/:attachmentId`), Chủ trì/Quản trị (`/api/admin/products/:id/attachments/:attachmentId`) và Giám khảo được phân công (`/api/judge/products/:id/attachments/:attachmentId`).
   - Nguồn: [products.controller.ts](../../apps/be/src/controllers/products.controller.ts), [my-products.controller.ts](../../apps/be/src/controllers/my-products.controller.ts), [admin-products.controller.ts](../../apps/be/src/controllers/admin-products.controller.ts), [judge.controller.ts](../../apps/be/src/controllers/judge.controller.ts), [products.service.ts](../../apps/be/src/services/products.service.ts#L51-L136).

3. **HTTP Byte Range (`206 Partial Content`)**:
   - `openStoredFile` và `asDownload` đã cài đặt phân tích header `Range`, trả `Accept-Ranges: bytes`, `Content-Range` và mã `206` (hoặc `416` nếu ngoài biên). Hiện tại endpoint công khai `ProductsController.image` đang truyền `rangeHeader` và `res` để tua video; ba endpoint riêng tư (`my-products`, `admin-products`, `judge`) hiện gọi `asDownload` chưa truyền `rangeHeader` (trả tải đủ `200`). Kho lưu trữ mới cần hỗ trợ đọc theo dải byte (`Range`) để giữ nguyên tính năng phát/tua video 50 MB mà không phải tải toàn bộ tệp vào RAM backend.
   - Nguồn: [private-storage.ts](../../apps/be/src/utils/private-storage.ts#L79-L296), [products.controller.ts](../../apps/be/src/controllers/products.controller.ts#L29-L43).

4. **Lược đồ DB và độ dễ chuyển đổi**:
   - Bảng `Attachment` lưu khóa lưu trữ trong cột `filePath` (`VARCHAR(1000)`), hiện chứa chuỗi UUIDv7 thỏa `uuidStorageKeyPattern`. Khóa này có thể ánh xạ trực tiếp sang Object Key trên S3 mà **không cần sửa schema PostgreSQL**.
   - Nguồn: [schema.prisma](../../apps/be/prisma/schema.prisma#L434-L445).

5. **Vấn đề tách rời tệp khi phát triển với `pnpm dev:cloud`**:
   - Script `scripts/dev-cloud.mjs` hiện chỉ mở SSH tunnel tới PostgreSQL (`127.0.0.1:15432 -> 127.0.0.1:5432` trên `ocop-cloud`), chưa chia sẻ thư mục `STORAGE_PATH`. Do đó khi chạy `localhost` nối DB cloud, bản ghi `Attachment` nằm trên DB cloud nhưng tệp vật lý lại nằm trên đĩa VPS (hoặc ngược lại), dẫn đến thiếu tệp khi mở giao diện.
   - Nếu chạy một dịch vụ lưu trữ S3 lắng nghe cục bộ (`127.0.0.1`) trên VPS và bổ sung thêm một cờ `-L` trong `scripts/dev-cloud.mjs`, cả `localhost` trên Windows lẫn VPS Ubuntu sẽ đọc/ghi chung một kho lưu trữ mà không cần phơi cổng dịch vụ ra Internet hay cần domain/chứng chỉ TLS ngay lập tức.
   - Nguồn: [dev-cloud.mjs](../../scripts/dev-cloud.mjs#L100-L115), [package.json của API](../../apps/be/package.json).

---

## Đánh giá chi tiết Nhóm 1: Self-hosted Object Storage / File Storage Backend

Các hệ thống trong nhóm này đóng vai trò kho lưu trữ phía sau `chamdiemocop` BE. Frontend giữ nguyên các endpoint `/api/.../attachments/...`; backend NestJS vẫn đảm nhận kiểm tra quyền, kiểm tra 12 byte magic bytes, sau đó đọc/ghi/xóa đối tượng với kho lưu trữ.

### 1. SeaweedFS

- **Tên và link chính thức**: SeaweedFS — [GitHub `seaweedfs/seaweedfs`](https://github.com/seaweedfs/seaweedfs), [Tài liệu Wiki](https://github.com/seaweedfs/seaweedfs/wiki), [HTTP REST API](https://github.com/seaweedfs/seaweedfs/blob/master/REST_API.md).
- **License**: `Apache-2.0` ([LICENSE](https://github.com/seaweedfs/seaweedfs/blob/master/LICENSE)). Phần lõi mã nguồn mở bao gồm Master, Volume, Filer, S3 Gateway, Admin UI và chế độ `weed mini`. Bản Enterprise (tính năng nâng cao như self-healing/erasure-coding repair quy mô lớn) phân phối tách biệt.
- **Bản phát hành gần nhất**: `4.54`, phát hành ngày `2026-11-16` ([GitHub Release `4.54`](https://github.com/seaweedfs/seaweedfs/releases/tag/4.54)).
- **Mức phổ biến & trạng thái bảo trì**: `36,186` stars, không archive, hoạt động liên tục (push gần nhất `2026-11-22`). Dự án trưởng thành lâu năm, có cộng đồng lớn.
- **Phần đáp ứng**:
  - Lưu trữ mọi loại tệp của `chamdiemocop` (ảnh, PDF, video 50 MB+).
  - Hỗ trợ cả **S3 API** (`PutObject`, `GetObject` có xử lý HTTP Byte `Range` trong [`weed/s3api/s3api_object_handlers.go`](https://github.com/seaweedfs/seaweedfs/blob/master/weed/s3api/s3api_object_handlers.go), `HeadObject`, `DeleteObject`, xác thực `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`) lẫn **Filer HTTP REST API** (hỗ trợ `PUT/POST/DELETE` và `Range` / `Accept-Ranges: bytes` theo [`REST_API.md`](https://github.com/seaweedfs/seaweedfs/blob/master/REST_API.md)).
  - Triển khai trên 1 VPS cực gọn với một tệp thực thi Go duy nhất: lệnh `weed mini -dir=./data` khởi chạy đồng thời master, volume, filer, S3 gateway (`:8333`) và Admin UI trong 1 tiến trình; README ghi rõ nếu chưa cấu hình mật khẩu Admin (`WEED_ADMIN_PASSWORD`) hoặc mTLS, Admin UI và control plane tự động bind về loopback để tránh lộ ra ngoài ([README](https://github.com/seaweedfs/seaweedfs/blob/master/README.md), [`weed/command/mini.go`](https://github.com/seaweedfs/seaweedfs/blob/master/weed/command/mini.go)).
  - Khi tích hợp bằng `@aws-sdk/client-s3`, ứng dụng không bị khóa vào SeaweedFS; sau này muốn chuyển sang dịch vụ S3 cloud (VNPT Object Storage, AWS S3, Cloudflare R2) chỉ cần đổi cấu hình endpoint và khóa.
- **Phần còn thiếu**:
  - Không làm lớp phân quyền theo vai trò/trạng thái OCOP hay kiểm tra định dạng thực tế của tệp (phần này giữ tại backend NestJS).
  - Không có xử lý/nén/resize ảnh tích hợp sẵn.
  - Quản lý dữ liệu theo dạng volume nội bộ của SeaweedFS (khác với từng tệp rời trong `STORAGE_PATH`), nên quy trình sao lưu cần sao lưu thư mục `-dir` nhất quán hoặc đồng bộ qua S3.
- **Package trên registry**:
  - Server: Docker Hub [`chrislusf/seaweedfs`](https://hub.docker.com/r/chrislusf/seaweedfs/), hoặc binary biên dịch sẵn (`linux_amd64`, `linux_arm64`, `darwin`, `windows`) tại [GitHub Releases](https://github.com/seaweedfs/seaweedfs/releases/latest).
  - Client NestJS: npm [`@aws-sdk/client-s3`](https://www.npmjs.com/package/@aws-sdk/client-s3) (`3.1175.0`, `Apache-2.0`), tùy chọn thêm [`@aws-sdk/lib-storage`](https://www.npmjs.com/package/@aws-sdk/lib-storage) (`3.1175.0`, `Apache-2.0`) cho stream upload.

### 2. RustFS

- **Tên và link chính thức**: RustFS — [GitHub `rustfs/rustfs`](https://github.com/rustfs/rustfs), [Tài liệu chính thức](https://docs.rustfs.com/).
- **License**: `Apache-2.0` ([LICENSE](https://github.com/rustfs/rustfs/blob/master/LICENSE)).
- **Bản phát hành gần nhất**: `1.0.6`, phát hành ngày `2026-11-15` ([GitHub Release `1.0.6`](https://github.com/rustfs/rustfs/releases/tag/1.0.6)); nhánh ổn định `1.0.0` phát hành lần đầu ngày `2026-09-16` ([Release `1.0.0`](https://github.com/rustfs/rustfs/releases/tag/1.0.0)).
- **Mức phổ biến & trạng thái bảo trì**: `36,352` stars, không archive, tốc độ phát triển rất cao (push gần nhất `2026-11-22`).
- **Phần đáp ứng**:
  - Lưu trữ đối tượng tương thích S3 viết bằng Rust, trải nghiệm sử dụng gần giống MinIO (S3 API trên `:9000`, Web Console tích hợp sẵn trên `:9001`).
  - Bảng tương thích chính thức [`docs/architecture/s3-compatibility-matrix.md`](https://github.com/rustfs/rustfs/blob/master/docs/architecture/s3-compatibility-matrix.md) xác nhận hỗ trợ `PutObject`, `GetObject`, `HeadObject`, `DeleteObject`, Multipart upload, **Range and conditional reads**, **Presigned GET/PUT URLs** và IAM/Policies.
  - Hỗ trợ chế độ Single Node Mode và có cả gói `.deb`/`.rpm`/binary cho Ubuntu cũng như Docker image chính thức.
- **Phần còn thiếu**:
  - Tuổi đời nhánh ổn định `1.0.x` còn mới (từ 09/2026), ít lịch sử thực chiến dài hạn hơn SeaweedFS và Garage.
  - **Rủi ro ngốn RAM / rò rỉ bộ nhớ trên VPS nhỏ**: tính đến `2026-11-19`, trên chính kho GitHub của RustFS vẫn còn issue đang mở về tích tụ RAM không giải phóng gây OOM ngay ở chế độ 1 ổ đĩa ([`rustfs/rustfs#9145`](https://github.com/rustfs/rustfs/issues/9145), liên hệ chuỗi `#9086`, `#8961`, `#8121`: OOM ở mức 1.5 GiB sau hai đợt `list`/`PUT`/`DeleteObjects`), cùng một số lỗi ổn định khác trên nhánh `1.0.x` (`#9425`, `#9509`). Không phù hợp đặt chung trên VPS RAM khiêm tốn cùng PostgreSQL, NestJS và Web SSR.
  - README chính thức nêu rõ giới hạn khi chạy trên VPS 1 ổ đĩa: chế độ single-node single-drive (SNSD) chỉ hỗ trợ như một đường dẫn cục bộ độc lập và **không thể mở rộng tại chỗ** sang nhiều đĩa/pool (muốn chuyển phải dựng cụm mới và migrate dữ liệu qua S3); mẫu [`docker-compose-simple.yml`](https://github.com/rustfs/rustfs/blob/master/docker-compose-simple.yml) cũng hướng tới 4 volume (`/data/rustfs{0...3}`) kèm kiểm tra topology ổ đĩa.
  - Vẫn cần BE NestJS đảm nhiệm kiểm tra quyền và magic-bytes.
- **Package trên registry**:
  - Server: Docker Hub `rustfs/rustfs` (ví dụ `rustfs/rustfs:1.0.6`), binary/gói `.deb`/`.rpm`/`.zip` trên [GitHub Releases](https://github.com/rustfs/rustfs/releases/latest).
  - Client NestJS: npm `@aws-sdk/client-s3` (`3.1175.0`, `Apache-2.0`).

### 3. Garage

- **Tên và link chính thức**: Garage — Kho gốc chính thức trên Forgejo [`git.deuxfleurs.fr/Deuxfleurs/garage`](https://git.deuxfleurs.fr/Deuxfleurs/garage), GitHub mirror chính thức [`deuxfleurs-org/garage`](https://github.com/deuxfleurs-org/garage), [Trang chủ & Tài liệu](https://garagehq.deuxfleurs.fr/).
- **License**: `⚠️ AGPL-3.0` (GNU Affero General Public License v3.0 — [README](https://github.com/deuxfleurs-org/garage/blob/main-v2/README.md)). Lưu ý pháp lý: nếu chỉnh sửa mã nguồn Garage và cung cấp qua mạng phải công khai mã nguồn phần đã sửa; chạy bản nguyên gốc tách biệt qua giao thức S3 không bắt buộc mở mã nguồn của `chamdiemocop`, nhưng cần cân nhắc nếu đơn vị vận hành có chính sách tránh hoàn toàn AGPL.
- **Bản phát hành gần nhất**: `v2.5.0`, phát hành ngày `2026-10-24` trên trang phát hành chính thức [`garagehq.deuxfleurs.fr/_releases.html`](https://garagehq.deuxfleurs.fr/_releases.html) (tag commit `v2.5.0` ngày `2026-10-23` trên GitHub mirror; mirror không dùng tính năng GitHub Releases).
- **Mức phổ biến & trạng thái bảo trì**: `4,911` stars trên GitHub mirror, bảo trì đều đặn (push `2026-11-21`), được Deuxfleurs vận hành production từ năm 2020.
- **Phần đáp ứng**:
  - Rất nhẹ, tự chứa bằng Rust, hướng tới máy chủ self-hosted nhỏ đến vừa ([Goals](https://github.com/deuxfleurs-org/garage/blob/main-v2/doc/book/design/goals.md)).
  - Hỗ trợ triển khai 1 node đơn giản (`replication_factor = 1`, SQLite metadata; từ v2.3+ có sẵn cờ `--single-node --default-bucket` theo [Quick Start](https://github.com/deuxfleurs-org/garage/blob/main-v2/doc/book/quick-start/_index.md)).
  - Bảng tương thích [`s3-compatibility.md`](https://github.com/deuxfleurs-org/garage/blob/main-v2/doc/book/reference-manual/s3-compatibility.md) và mã nguồn [`src/api/s3/get.rs`](https://github.com/deuxfleurs-org/garage/blob/main-v2/src/api/s3/get.rs) xác nhận hỗ trợ `PutObject`, `GetObject` với HTTP Byte `Range` (`206 Partial Content`, `Accept-Ranges: bytes`, `Content-Range`), `HeadObject`, `DeleteObject`, Multipart upload và Presigned URLs. Bucket mặc định riêng tư (static website tắt mặc định).
- **Phần còn thiếu**:
  - `⚠️ AGPL-3.0`.
  - Không có giao diện Web Console quản trị đi kèm (quản trị bucket/khóa bằng CLI `garage` hoặc Admin API).
  - Thiếu một số phần mở rộng S3 nâng cao (Object ACL, Object Lock, Object Tagging), tuy hiện tại `chamdiemocop` chưa sử dụng các tính năng này.
- **Package trên registry**:
  - Server: Docker Hub `dxflrs/garage` (ví dụ `dxflrs/garage:v2.5.0`), binary tĩnh `linux/amd64` và `linux/arm64` tại [`garagehq.deuxfleurs.fr/_releases.html`](https://garagehq.deuxfleurs.fr/_releases.html).
  - Client NestJS: npm `@aws-sdk/client-s3` (`3.1175.0`, `Apache-2.0`).

### 4. MinIO *(đưa vào để xác minh trạng thái ngừng bảo trì)*

- **Tên và link chính thức**: MinIO — [GitHub `minio/minio`](https://github.com/minio/minio).
- **License**: `⚠️ AGPL-3.0` cho kho mã nguồn mở. Các phương án thay thế hãng đề xuất trên README là **AIStor Free** (giấy phép miễn phí độc quyền, không phải mã nguồn mở OSI) và **AIStor Enterprise** (thương mại).
- **Bản phát hành gần nhất**: `RELEASE.2025-10-15T17-29-55Z`, phát hành ngày `2025-10-16` ([GitHub Release](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z)).
- **Mức phổ biến & trạng thái bảo trì**: `61,247` stars, nhưng **kho đã bị archive (`archived: true`)** trên GitHub (commit cuối ngày `2026-02-12`, push cuối `2026-04-24`). Đầu [README chính thức](https://github.com/minio/minio/blob/master/README.md) thông báo rõ: **`THIS REPOSITORY IS NO LONGER MAINTAINED`**, đồng thời trước đó đã dừng phát hành binary và Docker image biên dịch sẵn cho bản cộng đồng.
- **Phần đáp ứng**: Từng là chuẩn thực tế cho S3 tự vận hành.
- **Phần còn thiếu**: Ngừng bảo trì và không còn bản vá bảo mật cho bản mã nguồn mở — **không nên lựa chọn cho triển khai mới**.
- **Package trên registry**: Không còn gói binary/Docker cộng đồng được duy trì.

### 5. tusd

- **Tên và link chính thức**: tusd — [GitHub `tus/tusd`](https://github.com/tus/tusd), [Tài liệu chính thức](https://tus.github.io/tusd).
- **License**: `MIT` ([LICENSE.txt](https://github.com/tus/tusd/blob/main/LICENSE.txt)).
- **Bản phát hành gần nhất**: `v2.10.2`, phát hành ngày `2026-11-19` ([GitHub Release `v2.10.2`](https://github.com/tus/tusd/releases/tag/v2.10.2)).
- **Mức phổ biến & trạng thái bảo trì**: `3,925` stars, không archive, bảo trì tích cực (push `2026-11-20`).
- **Phần đáp ứng**:
  - Cài đặt tham chiếu chuẩn mở `tus` 1.0.0 cho **upload có thể tạm dừng và nối lại (resumable upload)** — hữu ích nếu sau này video lớn hơn 50 MB hoặc mạng nông thôn hay đứt quãng.
  - Hỗ trợ lưu xuống đĩa cục bộ hoặc đẩy lên kho S3 (như SeaweedFS/RustFS/Garage), có hệ thống hook (`pre-create`, `post-finish`) gọi sang backend NestJS để xác thực và xử lý hậu kỳ ([FAQ](https://github.com/tus/tusd/blob/main/docs/faq.md)).
  - Có handler `GET` tải file (không thuộc đặc tả `tus`, phía `filestore` dùng `http.ServeFile` nên có Range) và cờ `-disable-download` để tắt tải công khai ([`unrouted_handler.go`](https://github.com/tus/tusd/blob/main/pkg/handler/unrouted_handler.go), [`filestore.go`](https://github.com/tus/tusd/blob/main/pkg/filestore/filestore.go)).
- **Phần còn thiếu**:
  - **Không phải kho lưu trữ độc lập có phân quyền đọc**: nếu bật `GET`, bất kỳ ai biết URL đều tải được tệp; nếu tắt `-disable-download`, vẫn phải có kho lưu trữ (S3 hoặc đĩa) và cổng đọc riêng tại backend.
  - Đòi hỏi thay đổi luồng upload ở frontend (`tus-js-client`) và vận hành thêm một tiến trình cầu nối, khá dư thừa ở giới hạn 50 MB hiện tại.
- **Package trên registry**:
  - Server: Docker Hub `tusproject/tusd`, binary trên [GitHub Releases](https://github.com/tus/tusd/releases/latest).
  - Client JS: npm [`tus-js-client`](https://www.npmjs.com/package/tus-js-client) (`4.3.1`, `MIT`).

---

## Đánh giá chi tiết Nhóm 2: Self-hosted Image Hosting / Upload Server (`POST` → trả URL)

Các dự án nhóm này vốn được thiết kế làm ứng dụng chia sẻ ảnh/tệp trực tiếp cho người dùng cuối (tương tự ShareX host / Imgur tự dựng). Khi ghép vào `chamdiemocop`, điểm cần lưu ý lớn nhất là **quyền truy cập riêng tư đối với minh chứng PDF và ảnh hồ sơ chưa công khai**.

### 6. Zipline

- **Tên và link chính thức**: Zipline — [GitHub `diced/zipline`](https://github.com/diced/zipline), [Tài liệu chính thức](https://zipline.diced.sh).
- **License**: `MIT` ([LICENSE](https://github.com/diced/zipline/blob/trunk/LICENSE)).
- **Bản phát hành gần nhất**: `v4.8.4`, phát hành ngày `2026-11-20` ([GitHub Release `v4.8.4`](https://github.com/diced/zipline/releases/tag/v4.8.4)).
- **Mức phổ biến & bảo trì**: `3,519` stars, không archive, bảo trì rất tích cực (push `2026-11-20`).
- **Phần đáp ứng**:
  - Cho phép upload bất kỳ loại tệp nào (ảnh, PDF, video) qua `POST /api/upload` (yêu cầu xác thực) và trả về URL, có hỗ trợ partial upload, xóa tệp qua `DELETE /api/user/files/:id`, tạo thumbnail video và tùy chọn nén ảnh ([`api/upload/index.ts`](https://github.com/diced/zipline/blob/trunk/src/server/routes/api/upload/index.ts)).
  - Hỗ trợ **HTTP Byte Range `206 Partial Content`** (`Accept-Ranges: bytes`, `Content-Range`, `416`) trực tiếp trong route đọc tệp ([`routes/raw/[id].ts`](https://github.com/diced/zipline/blob/trunk/src/server/routes/raw/%5Bid%5D.ts)), đồng thời có route đọc yêu cầu xác thực người sở hữu (`/api/user/files/:id/raw`).
  - Dùng PostgreSQL (cùng hệ quản trị CSDL với `chamdiemocop`, có thể tách database riêng) và hỗ trợ lưu tệp trên đĩa cục bộ hoặc S3 ([`src/lib/datasource`](https://github.com/diced/zipline/tree/trunk/src/lib/datasource)).
- **Phần còn thiếu**:
  - Mô hình mặc định của route `/raw/:id` là **truy cập công khai nếu biết link** (trừ khi đặt mật khẩu riêng từng tệp). Do đó không thể trả trực tiếp URL Zipline cho trình duyệt với minh chứng PDF hoặc ảnh hồ sơ `DRAFT`/`RETURNED` mà không làm lộ dữ liệu.
  - Nếu giấu Zipline trên mạng nội bộ để backend NestJS proxy lại thì phải gánh thêm một ứng dụng web đầy đủ (Fastify + schema PostgreSQL riêng + bảng `files`/`users`) mà không tận dụng giao diện web của nó — cồng kềnh hơn SeaweedFS.
  - Cần có domain + HTTPS nếu muốn trình duyệt tải trực tiếp URL từ Zipline mà không gặp lỗi mixed-content khi web chạy HTTPS sau này.
- **Package trên registry**:
  - Server: GHCR `ghcr.io/diced/zipline` (chạy kèm PostgreSQL qua Docker Compose). Không có SDK npm; tích hợp bằng HTTP REST (`axios`/`fetch`).

### 7. Chibisafe

- **Tên và link chính thức**: Chibisafe — [GitHub `chibisafe/chibisafe`](https://github.com/chibisafe/chibisafe), [Tài liệu chính thức](https://chibisafe.app).
- **License**: `MIT` ([LICENSE](https://github.com/chibisafe/chibisafe/blob/master/LICENSE)).
- **Bản phát hành gần nhất**: `v6.7.0`, phát hành ngày `2026-10-22` ([GitHub Release `v6.7.0`](https://github.com/chibisafe/chibisafe/releases/tag/v6.7.0)).
- **Mức phổ biến & trạng thái bảo trì**: `2,814` stars, không archive, bảo trì tích cực (push `2026-11-12`).
- **Phần đáp ứng**:
  - Viết bằng TypeScript (Fastify + Prisma + SQLite mặc định nên không cần thêm PostgreSQL/MySQL), nhận mọi định dạng tệp (ảnh, PDF, video), hỗ trợ chunked upload cho tệp lớn, upload qua API key và xóa tệp qua API, có tùy chọn nối kho S3.
  - Cấu hình `Caddyfile` mẫu phục vụ tệp tĩnh (Caddy tự hỗ trợ HTTP Range) kèm sẵn header an toàn `Content-Security-Policy: sandbox; script-src 'none'...` và `X-Content-Type-Options: nosniff` ([`Caddyfile`](https://github.com/chibisafe/chibisafe/blob/master/Caddyfile)).
- **Phần còn thiếu**:
  - **Không hỗ trợ tệp riêng tư có kiểm tra quyền khi tải**: chế độ Private chỉ hạn chế người được upload; `Caddyfile` phục vụ trực tiếp mọi tệp trong `/app/uploads` với `Access-Control-Allow-Origin: *` không kiểm tra xác thực, và route `GET /file/:uuid/download` cũng không kiểm tra quyền ([`DownloadFile.ts`](https://github.com/chibisafe/chibisafe/blob/master/packages/backend/src/routes/files/DownloadFile.ts)). Vì vậy không an toàn để mở trực tiếp cho minh chứng riêng tư của `chamdiemocop`.
  - Bộ triển khai Docker mặc định gồm 3 container (`chibisafe`, `chibisafe-server`, `caddy` theo [`docker-compose.example.yml`](https://github.com/chibisafe/chibisafe/blob/master/docker-compose.example.yml)), nhiều thành phần hơn mức cần thiết nếu chỉ dùng làm kho lưu trữ phía sau BE.
- **Package trên registry**:
  - Server: Docker Hub `chibisafe/chibisafe` và `chibisafe/chibisafe-server` (đi kèm `caddy:2-alpine`). Gọi qua HTTP REST API.

### 8. Chevereto

- **Tên và link chính thức**: Chevereto — [GitHub `chevereto/chevereto`](https://github.com/chevereto/chevereto), [Tài liệu V4](https://v4-docs.chevereto.com/), [Repo Docker](https://github.com/chevereto/docker).
- **License**: `⚠️ AGPL-3.0` cho bản Free ([LICENSE](https://github.com/chevereto/chevereto/blob/4.5/LICENSE)); các bản Lite và Pro dùng giấy phép thương mại đóng (repo Docker cảnh báo không phân phối lại image bản trả phí).
- **Bản phát hành gần nhất**: `4.5.9`, phát hành ngày `2026-11-02` ([GitHub Release `4.5.9`](https://github.com/chevereto/chevereto/releases/tag/4.5.9)).
- **Mức phổ biến & trạng thái bảo trì**: `1,019` stars trên repo V4, không archive, bảo trì đều đặn (push `2026-11-02`).
- **Phần đáp ứng**:
  - Hỗ trợ lưu trữ và chia sẻ **ảnh và video**, có API upload và giao diện quản lý album lâu đời.
- **Phần còn thiếu**:
  - **Không hỗ trợ tệp PDF**: mã nguồn [`Upload.php`](https://github.com/chevereto/chevereto/blob/4.5/app/src/Legacy/Classes/Upload.php) chỉ phân loại 2 nhóm media là `image` và `video`, không đáp ứng yêu cầu lưu minh chứng `application/pdf` của `chamdiemocop`.
  - Yêu cầu thêm **PHP + MySQL/MariaDB + web server** ([README](https://github.com/chevereto/chevereto/blob/4.5/README.md)), tạo thêm một hệ quản trị CSDL thứ hai trên VPS đang chạy PostgreSQL.
  - `⚠️ AGPL-3.0` (bản Free) và tách nhiều tính năng sang bản trả phí Lite/Pro.
- **Package trên registry**:
  - Server: GHCR `ghcr.io/chevereto/chevereto` / Docker Hub `chevereto/chevereto` (chỉ bản Free).

### 9. SFTPGo Community *(bổ sung theo yêu cầu so sánh dịch vụ web lưu trữ tài liệu dùng chung nhiều dự án)*

- **Tên và link chính thức**: SFTPGo Community — [GitHub `drakkan/sftpgo`](https://github.com/drakkan/sftpgo), [Tài liệu Community](https://docs.sftpgo.com/latest/), [Đặc tả OpenAPI](https://github.com/drakkan/sftpgo/blob/main/openapi/openapi.yaml).
- **License**: `⚠️ AGPL-3.0` (`AGPL-3.0-only` — [README](https://github.com/drakkan/sftpgo/blob/main/README.md)). Bản SFTPGo Enterprise dùng giấy phép thương mại đóng.
- **Bản phát hành gần nhất**: `v2.7.6`, phát hành ngày `2026-09-19` ([GitHub Release `v2.7.6`](https://github.com/drakkan/sftpgo/releases/tag/v2.7.6)).
- **Mức phổ biến & trạng thái bảo trì**: `12,844` stars, không archive, bảo trì tích cực (push `2026-11-21`).
- **Phần đáp ứng**:
  - Có sẵn **WebAdmin** (tạo tài khoản/thư mục ảo/hạn mức dung lượng/API Key tách biệt từng dự án) và **WebClient** (giao diện web quản lý, tải lên/xuống, chia sẻ link tạm có mật khẩu/hết hạn) ngay trong một binary Go duy nhất.
  - **User REST API** xác thực qua header `X-SFTPGO-API-KEY` hoặc JWT, hỗ trợ đầy đủ thao tác tệp ([`openapi/openapi.yaml`](https://github.com/drakkan/sftpgo/blob/main/openapi/openapi.yaml)): `POST /api/v2/user/files` (`multipart/form-data`) hoặc `POST /api/v2/user/files/upload`, `GET /api/v2/user/files?path=...` có phản hồi **`206 Partial Content` (HTTP Byte Range)** cho video, `DELETE /api/v2/user/files?path=...`, và hỗ trợ giao thức tải nối tiếp TUS.
  - Lưu tệp thật theo cây thư mục trên đĩa cục bộ (hoặc đĩa mã hóa, hoặc nối tiếp sang S3/GCS/Azure ở tầng dưới), cài gọn trên Ubuntu bằng gói APT/`systemd` hoặc 1 container Docker, dùng SQLite mặc định hoặc PostgreSQL.
  - Hỗ trợ thêm SFTP/FTPS/WebDAV nếu sau này có hệ thống khác cần nạp/lấy tài liệu qua các giao thức này.
- **Phần còn thiếu**:
  - **Không cung cấp S3 Server API**: SFTPGo chỉ dùng S3 làm *nơi lưu phía sau*, không phải máy chủ S3. Do đó `chamdiemocop` và các dự án sau phải gọi REST API riêng của SFTPGo thay vì dùng chuẩn `@aws-sdk/client-s3`. Nếu sau này chuyển thẳng sang AWS S3 / Cloudflare R2 / VNPT S3, phải viết lại adapter hoặc tiếp tục chạy SFTPGo làm cầu nối (và ở bản Community, stream lên S3 dùng file tạm cục bộ thay vì in-memory như bản Enterprise).
  - Không có Presigned URL chuẩn S3 để nhúng thẳng ảnh/video có chữ ký hết hạn vào `<img src>` theo từng request API (nhưng vẫn ổn nếu backend từng dự án proxy stream như `chamdiemocop`).
  - `⚠️ AGPL-3.0`; và nếu chỉ dùng làm HTTP storage + Web UI thì cần tắt các dịch vụ không dùng (SFTP, FTP, WebDAV) để thu gọn bề mặt tấn công.
- **Package trên registry**:
  - Server: GHCR `ghcr.io/drakkan/sftpgo`, kho APT chính thức cho Ubuntu, gói `.deb`/`.rpm`/binary tại [GitHub Releases](https://github.com/drakkan/sftpgo/releases/latest).
  - Client: không có SDK npm chính thức; gọi qua HTTP REST (`axios`/`fetch`) theo đặc tả OpenAPI.

---

## Đề xuất lựa chọn cho `chamdiemocop`

### Lựa chọn đề xuất số 1: **SeaweedFS** (`Apache-2.0`) kết nối qua `@aws-sdk/client-s3`

1. **Khớp toàn bộ yêu cầu nghiệp vụ & bảo mật**: giữ nguyên backend NestJS làm cổng kiểm tra quyền động (`DRAFT`/`RETURNED`/`PDF` riêng tư vs ảnh/video công khai), kiểm tra 12 byte magic bytes và dọn tệp bị từ chối; SeaweedFS làm kho đối tượng riêng tư hỗ trợ mọi định dạng và HTTP Byte Range `206` cho video 50 MB.
2. **Vận hành đơn giản nhất trên 1 VPS chưa có domain**: chạy 1 binary `weed mini -dir=/var/lib/seaweedfs` (hoặc 1 container `chrislusf/seaweedfs`), chỉ lắng nghe `127.0.0.1:8333` trên VPS. Không cần mở thêm cổng công khai, không cần domain hay chứng chỉ TLS riêng cho storage.
3. **Giải quyết gọn bài toán dùng chung giữa `localhost` và cloud VPS**: mở thêm một đường hầm SSH trong `scripts/dev-cloud.mjs` (tương tự `-L 127.0.0.1:15432:127.0.0.1:5432` cho PostgreSQL) để `apps/be` chạy cục bộ trên Windows gọi vào cùng kho SeaweedFS trên VPS.
4. **Không bị khóa nền tảng & giấy phép an toàn**: `Apache-2.0`, hoạt động lâu năm (`36,186` stars), và vì `apps/be` nói chuyện qua chuẩn S3 (`@aws-sdk/client-s3`), sau này có thể đổi sang VNPT S3 / AWS S3 / Cloudflare R2 / RustFS chỉ bằng biến môi trường mà không sửa lại logic nghiệp vụ.
5. **Thay đổi mã tối thiểu ở `apps/be`**:
   - Đóng gói một lớp `AttachmentStorage` (2 cài đặt: `local` giữ nguyên cho unit/DB test cục bộ, và `s3` dùng `@aws-sdk/client-s3`).
   - Giữ nguyên `Attachment.filePath` lưu UUIDv7 (không cần migration DB).
   - Khi upload: Multer ghi tạm ra đĩa -> `inspectProductUpload` kiểm tra magic bytes -> `PutObjectCommand` đẩy stream lên SeaweedFS -> xóa tệp tạm (tránh nạp 50 MB video vào RAM).
   - Khi tải/xem: `GetObjectCommand` (chuyển tiếp `Range` nếu có) -> trả stream + header `206`/`Content-Range` về `asDownload`.

### Khi nào nên chọn phương án khác

- **Phương án tối giản nhất (chưa cài thêm dịch vụ)**: giữ `STORAGE_PATH` cục bộ trên VPS nếu chưa cần `localhost` đọc/ghi trực tiếp tệp trên cloud (chỉ cần biết rõ hạn chế lệch tệp khi chạy `pnpm dev:cloud`).
- **Nếu ưu tiên giao diện Web quản lý tài liệu đa dự án + nhẹ RAM + lưu file thật thành thư mục trên đĩa** (và chấp nhận `⚠️ AGPL-3.0`, gọi HTTP REST riêng thay vì S3): chọn **SFTPGo Community** (`v2.7.6`).
- **Nếu VPS có RAM rất hạn chế, vẫn cần chuẩn S3 và chấp nhận `⚠️ AGPL-3.0` + quản trị bằng CLI**: cân nhắc **Garage** (`v2.5.0`, `--single-node`).
- **Không nên chọn RustFS cho VPS RAM nhỏ lúc này**: dù có Web Console giống MinIO, issue OOM/tích tụ RAM ở chế độ 1 ổ đĩa ([`#9145`](https://github.com/rustfs/rustfs/issues/9145)) vẫn đang mở.
- **Chỉ chọn Zipline (Nhóm 2, `MIT`, `v4.8.4`)** nếu người dùng thực sự muốn có sẵn một cổng web riêng để upload ảnh thủ công lấy link chia sẻ công khai, **và** tách riêng minh chứng PDF/tệp riêng tư khỏi đường link công khai đó.

---

## Chưa biết và cần người dùng chọn

Trước khi cài đặt bất kỳ phụ thuộc nào (như `@aws-sdk/client-s3`) hay chỉnh sửa mã nguồn/máy chủ, cần người dùng xác nhận:

1. **Lựa chọn ứng viên**: giữa **SeaweedFS** (`Apache-2.0`, chuẩn S3), **SFTPGo Community** (`⚠️ AGPL-3.0`, WebAdmin + WebClient quản lý thư mục thật, cực nhẹ RAM), hay tạm giữ đĩa cục bộ `STORAGE_PATH`, bạn chọn phương án nào?
2. **Cách triển khai trên VPS Ubuntu**: máy chủ VNPT hiện đã có Docker/Docker Compose hay ưu tiên chạy binary trực tiếp bằng `systemd` (giống hướng đơn giản trong [khảo sát giám sát lỗi](./2026-11-15-cloud-error-monitoring.md))?
3. **Thông số tài nguyên & dữ liệu hiện có**: dung lượng RAM/ổ đĩa còn trống trên VPS, dung lượng tệp đã có trong `STORAGE_PATH` trên cloud cần chuyển (migrate) sang kho mới (nếu có), và có yêu cầu chuyển ảnh/video công khai sang tải trực tiếp (presigned URL / reverse proxy) sau khi có domain hay tiếp tục đi qua API backend `chamdiemocop`?
4. **Hỗ trợ phát video ở các trang nội bộ**: có cần bổ sung truyền `Range` (`206 Partial Content`) cho 3 endpoint riêng tư (`/my/products`, `/admin/products`, `/judge/products`) cùng lúc nếu triển khai lớp `AttachmentStorage` không?
