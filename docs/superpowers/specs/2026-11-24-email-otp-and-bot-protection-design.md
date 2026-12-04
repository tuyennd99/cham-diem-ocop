# Thiết kế gửi Email OTP và chống bot đăng ký

- **Ngày chốt:** 2026-11-24
- **Trạng thái:** Đã chốt phương án. Phần Email OTP dùng hạ tầng SMTP sẵn có (chưa cần sửa code). Phần Cloudflare Turnstile chờ dự án gắn tên miền (domain/subdomain) công khai rồi mới triển khai.

## 1. Bối cảnh và mục tiêu

Hệ thống OCOP đã có luồng đăng ký tài khoản theo OTP email (`PendingRegistration` + `MailService` qua `nodemailer`) và khôi phục mật khẩu bằng OTP. Lưu lượng dự kiến dưới 50 người dùng đăng ký mới/ngày.

Hai mục tiêu tách biệt:
1. **Gửi Email OTP miễn phí, ổn định:** không dùng hộp thư Gmail/VNPT cá nhân làm cổng gửi để tránh bị khóa tài khoản hoặc chạm giới hạn nội bộ.
2. **Chống bot đốt hạn mức mail và tạo tài khoản rác:** chặn bot **trước** thời điểm backend gọi gửi email, vì bản thân OTP email không ngăn được bot gọi liên tục `register` / `forgot-password`.

## 2. Phương án đã chốt

### 2.1. Dịch vụ gửi Email OTP: Brevo Free (SMTP)

- **Gói sử dụng:** Brevo Free — 0đ, giới hạn 300 email/ngày (đủ cho quy mô < 50 người/ngày).
- **Tích hợp kỹ thuật:** giữ nguyên `apps/be/src/services/mail.service.ts` (`nodemailer`), chỉ thay đổi 5 biến `SMTP_*` trong `apps/be/.env`.
- **Chiến lược dài hạn:**
  - Giai đoạn chưa có tên miền riêng: xác minh địa chỉ email gửi (Sender) trong Brevo.
  - Khi đã gắn tên miền riêng: xác thực domain bằng SPF/DKIM/DMARC trên Brevo để giảm tỷ lệ rơi vào mục Spam.
  - Nếu lưu lượng vượt 300 mail/ngày sau này: đổi sang Amazon SES (pay-as-you-go) hoặc nâng gói mà không cần sửa code, vì cùng chuẩn SMTP.

### 2.2. Chống bot: Cloudflare Turnstile (gói Free, triển khai khi có domain)

- **Lý do hoãn triển khai code:** Cloudflare Turnstile yêu cầu FQDN (tên miền đầy đủ, ví dụ `ocop.example.vn`), không hỗ trợ IP tĩnh. Dự án hiện chưa public và chưa gắn domain.
- **Trải nghiệm người dùng (chế độ `Managed`):**
  - Không bắt người dùng nhập chữ méo hay chọn hình đèn giao thông/xe buýt.
  - Mặc định chạy ngầm tự kiểm tra tín hiệu trình duyệt và tự cấp token hợp lệ.
  - Chỉ hiện ô tích xác nhận ("Xác minh bạn là con người") nếu Cloudflare phát hiện dấu hiệu nghi ngờ (VPN lạ, trình duyệt tự động, tốc độ bất thường).
- **Phạm vi gắn bắt buộc:**
  - `POST /api/auth/register`
  - `POST /api/auth/forgot-password`
  - Các endpoint gửi lại mã (`resend-otp`, `legacy-registration/resend`, `google/link/resend`) giữ nguyên cơ chế `registrationToken` + cooldown 60 giây + throttle `3 lần / 15 phút` hiện có.
- **Quy tắc môi trường (theo mẫu `GOOGLE_CLIENT_ID` trong `apps/be/src/config/env.ts`):**
  - Biến cấu hình dự kiến: `TURNSTILE_SECRET_KEY` (backend) và `VITE_TURNSTILE_SITE_KEY` (frontend).
  - **Local dev & automated test:** không cấu hình biến thì bỏ qua bước kiểm tra Turnstile, giữ nguyên toàn bộ test hiện có không cần chỉnh sửa.
  - **Production (`NODE_ENV=production`):** bắt buộc cấu hình `TURNSTILE_SECRET_KEY`; thiếu biến sẽ fail-fast lúc khởi động backend (tương tự kiểm tra `SMTP_*` và `JWT_SECRET`).
- **Yêu cầu khi triển khai sau này:**
  - Xác thực token server-side với `https://challenges.cloudflare.com/turnstile/v0/siteverify` trước khi gọi `OtpService` và `MailService`.
  - Cập nhật `helmet` / Content Security Policy (nếu có) để cho phép tải widget từ `https://challenges.cloudflare.com`.
  - Đảm bảo `TRUST_PROXY_HOPS` khớp cấu hình reverse proxy trên VNPT Cloud để `@Throttle` và `remoteip` gửi lên Cloudflare nhận đúng IP người dùng thật.

## 3. Hướng dẫn cấu hình Brevo Free (SMTP)

### Bước 1: Tạo tài khoản và xác minh người gửi

1. Đăng ký tài khoản miễn phí tại https://www.brevo.com/.
2. Vào **Senders, Domains & Dedicated IPs** -> **Senders** -> thêm và xác minh email sẽ đứng tên gửi (lưu ý: khi chưa có tên miền riêng, email gửi từ `@gmail.com` có thể bị một số hộp thư đánh giá độ tin cậy thấp hơn domain riêng; nên thay bằng địa chỉ theo domain ngay khi có domain).

### Bước 2: Lấy thông tin SMTP

1. Vào **Settings** -> **SMTP & API** -> tab **SMTP** (`https://app.brevo.com/settings/keys/smtp`).
2. Nhấn **Generate a new SMTP key**, lưu lại key (chỉ hiện một lần).
3. Ghi lại các giá trị:
   - **SMTP Server:** `smtp-relay.brevo.com`
   - **Port:** `587` (STARTTLS; `apps/be/src/services/mail.service.ts` tự đặt `secure: false` cho port `587` và `secure: true` cho port `465`). Nếu VNPT Cloud chặn cổng `587`, thử cổng `2525` hoặc mở outbound firewall cho cổng `587`.
   - **Login:** giá trị Login mà Brevo hiển thị (thường có dạng `xxxxxxx@smtp-brevo.com`).
   - **SMTP Key:** chuỗi key vừa tạo.

### Bước 3: Điền vào `apps/be/.env`

Không commit file `.env` hay đưa SMTP key vào mã nguồn hoặc log.

```env
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=<brevo-smtp-login>
SMTP_PASSWORD=<brevo-smtp-key>
SMTP_FROM="Hệ thống OCOP <email-da-xac-minh@example.com>"
```

Lưu ý:
- Địa chỉ trong `SMTP_FROM` phải khớp email (hoặc domain) đã xác minh ở Bước 1, nếu không Brevo sẽ từ chối hoặc đưa vào spam.
- Nếu cần đặt lại cấu hình trong quá trình test trên máy, khởi động lại API (`apps/be`) để `MailService` tạo lại `transporter` mới (do `MailService` cache `this.transporter` trong bộ nhớ).

### Bước 4: Kiểm tra gửi thử

1. Khởi động backend với cấu hình trên.
2. Gọi luồng đăng ký mới bằng một email thật của bạn.
3. Kiểm tra hộp thư đến (và mục Spam) nhận mã OTP 6 số, đồng thời kiểm tra mục **Transactional -> Logs** trên dashboard Brevo để xác nhận trạng thái `Delivered`.

## 4. Ngoài phạm vi hiện tại

- Không triển khai SMS OTP (chi phí ~400–550đ/tin + phí khai báo/duy trì Brandname mỗi nhà mạng, không phù hợp ngân sách 0đ).
- Không dùng Gmail cá nhân App Password làm cổng gửi chính thức.
- Chưa viết code tích hợp Turnstile cho đến khi dự án có domain/subdomain công khai.
