# Bản thử Phiếu chấm cá nhân A4 — Cây cảnh

Bản hiện hành đã căn theo số đo scan và đổi dấu chọn thành ✔. Xem
[báo cáo căn chỉnh](2026-12-05-cay-canh-print-calibration.md).
Các số liệu 125 dòng/267 ô dưới đây mô tả bản trước khi căn chỉnh.

Ngày kiểm chứng: 05/12/2026. Mở <http://127.0.0.1:5174/>.

## Vì sao bản trước khác nguồn

Bản trước lấy bộ Rau, củ, quả, hạt tươi, chỉ in lựa chọn đã chấm thành
khối văn bản. Nó thiếu cấu trúc bảng và các trường đầu phiếu. Đây là sai
phạm vi trình bày của bản thử, đã được thay bằng phiếu Cây cảnh theo phản
hồi của người dùng. Không dùng bản 6 trang/54 điểm trước đó làm mẫu chuẩn.

## Bản sửa

- Đầu: “24. Bộ sản phẩm: Cây cảnh”, “(Sản phẩm: Sinh vật cảnh)”, tên/mã
  sản phẩm, giải thích mã, chủ thể, số điện thoại, địa chỉ và câu loại hồ sơ.
- Giữa: bảng 2 cột Các tiêu chí/Thang điểm, đủ 9 tiêu chí, 26 mục con,
  87 phương án và thang điểm từng phương án. 26 ô ■ là lựa chọn giả lập;
  tổng giả lập 66/100. Chữ thường/đậm/nghiêng và đường kẻ đều là vector.
- Cuối: ghi chú dấu sao, ý kiến, dòng chấm, ngày/tháng/năm, Người đánh giá,
  vùng ký và họ tên. Nhận xét/tên/chủ thể/điện thoại/địa chỉ là dữ liệu thử.
- 5 trang theo điểm ngắt của nguồn: trang in 117–121, tương ứng trang vật
  lý 134–138 (index 133–137). Không đưa số trang của quyển nguồn vào phiếu.
- Cỡ chữ bảng tự chọn 10.5–12 pt khi chuẩn bị để giữ nội dung trang và
  không vượt y278 mm. Times New Roman Windows nhúng; không dùng ảnh scan làm nền.

Nguồn tiêu chí: `apps/be/prisma/seed-data/criteria-sets-14-26.json`, khóa
`ornamental-plants`; không sửa seed. Bổ sung nội dung in từ PDF: header,
chú giải mục 9, ghi chú cuối và vùng ký. Metadata seed ghi bộ11, tiêu đề
PDF thực tế là bộ24; bản in dùng bộ24. Nhãn Phần B trong PDF local là
25 điểm (đã zoom xác nhận), phù hợp cột phải và seed.

Chưa xác nhận trùng từng pixel với scan: nguồn nghiêng/mờ; bản dựng thẳng,
font vector, có dữ liệu giả lập và dấu chọn. Một số câu chữ từ seed có thể
khác cách phiên âm/dấu câu trong scan; ví dụ phương án thứ hai 4.1 hiện
“Thị trường ngoài thị trường cấp xã”, ảnh nguồn “Thị trường ngoài địa bàn
cấp xã”. Giữ seed theo yêu cầu không tự sửa nội dung tiêu chí của hệ thống.

## Dùng màn thử

1. Chọn khối trên trang hoặc danh sách bên phải, kéo hoặc nhập vị trí/cỡ chữ.
2. Với dòng bảng, ô tiêu chí và ô thang điểm đi cùng nhau. Có thể thêm trang
   rồi chọn trang đích và bấm **Chuyển**. Không được tách/đổi chỗ riêng ô điểm.
3. **Xuất PDF** sinh đúng bố cục đang xem; **Tải PDF vừa xuất** tải lại tệp.
   Chữ tràn, ô chồng, thiếu nội dung hoặc sai cặp tiêu chí–điểm bị từ chối.
4. Tự lưu trong trình duyệt; **Đặt lại bố cục** về 5 trang chuẩn. Bản lưu cũ
   của bộ Rau được tách khóa, không ghi đè bản cũ.

Chỉ bản thử độc lập `.scratch/evaluation-a4-editor/`; không gọi API ứng dụng,
không DB, không ghi ngược hồ sơ, không thay nút/route/luồng in hiện tại hoặc
package/lockfile gốc. Tệp thử nằm trong `.scratch` được Git bỏ qua.

Khởi động lại:

```powershell
cd D:\project\chamdiemocop\.scratch\evaluation-a4-editor
pnpm dev
```

`python prepare.py` dựng fixture; `pnpm install --ignore-workspace` dùng
lockfile riêng. pdfme6.2.8/Vite8.3.4 đã chọn ở phiên trước, không thêm package.
Script Python kiểm chứng cần PyMuPDF và Pillow; font đọc từ Windows máy này.

## Bằng chứng kiểm tra

| Kiểm tra | Kết quả |
| --- | --- |
| Baseline trước sửa `pnpm test` | 6/6 PASS |
| Sau sửa `pnpm test` | 8/8 PASS, gồm toàn bộ phương án/điểm, thứ tự đầu-cuối, di chuyển cặp ô, chặn hoán đổi điểm và bản lưu hỏng |
| `node export.check.mjs` | PASS tải đúng byte PDF; chặn sửa nội dung/xóa/đổi liên kết điểm/chồng/tràn/cross-origin; không ghi đè bản tốt khi lỗi |
| `python verify-export.py` | PASS PDF gốc5/trang chỉnh6, A4 chính xác, đủ267ô đúng khung, TNR nhúng, không ảnh scan hoặc chữ ngoài trang |
| `pnpm build` | Exit0; còn cảnh báo bundle lớn và module Node externalize của dependency như trước |

Chrome thật: chọn phương án đầu 1.1, thêm trang6, chuyển cả dòng và điểm1
sang đó; đổi x25→27 mm, cỡ11.25→11pt; xuất thành công; reload xác nhận giữ
cả 2 ô/trang6 và các thay đổi. Sau đó đặt lại5trang và xuất lại thành công.
Đã xem PDF/ảnh render và ảnh so nguồn. Reviewer không viết mã đã chạy test,
endpoint, kiểm tra PDF và5ảnh; phát hiện nguy cơ hoán đổi vị trí ô điểm,
đã thêm kiểm tra cặp ở restore/export và reviewer xác nhận8/8PASS, lỗi đã chặn.

Chưa in giấy thật, chưa nối dữ liệu hồ sơ thật, chưa chạy pipeline toàn
monorepo. Không mô tả bản thử là luồng in đã tích hợp hoặc bản giống từng pixel.

## Tệp xem trước

Trong `.scratch/evaluation-a4-editor/output/`:

- `cay-canh-theo-mau-goc.pdf`: bản5trang, bố cục ban đầu, dữ liệu giả lập.
- `cay-canh-trang-1.png`…`5.png`: các trang render; `http-download-contact.png`: ảnh tổng.
- `cay-canh-doi-chieu-1.png`…`5.png`: nguồn bên trái, bản dựng bên phải, cùng cỡ hiển thị.
- `cay-canh-da-chinh-6-trang.pdf`/`.json`: PDF và bố cục thực tế sau thao tác Chrome.
- `source-printed-117.png`…`121.png`: ảnh trang gốc tham chiếu.
- `phieu-cham-ca-nhan-a4-ban-thu.pdf`: lần xuất gần nhất, có thể đổi khi người dùng xuất.

Các tệp tên UUID của mỗi lần xuất giữ nội dung riêng để liên kết tải cũ ổn định.
