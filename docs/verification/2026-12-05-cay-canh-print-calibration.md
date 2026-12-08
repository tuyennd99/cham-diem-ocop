# Căn chỉnh phiếu Cây cảnh theo PDF gốc

Ngày 05/12/2026. Chỉ bản thử `.scratch/evaluation-a4-editor/`,
<http://127.0.0.1:5174/>. Không đổi luồng in hiện tại, seed, DB hoặc API hồ sơ.

## Thay đổi

- 5 trang tương ứng nguồn in 117–121, trang vật lý 134–138.
- Bảng Times New Roman 11 pt; tiêu đề và phần ký 13 pt; thông tin đầu phiếu
  11 pt, chú giải dấu sao cuối 12 pt. Chỉnh vị trí đầu phiếu, ý kiến, ngày ký,
  người đánh giá và khoảng ký theo các hộp chữ đo từ nguồn.
- Mép trái/phải, cột điểm và chiều cao từng hàng theo số đo scan đã khử
  nghiêng. Tổng 127 hàng, gồm hai hàng chú thích riêng của 1.1 và 5.2;
  272 ô/khối được khóa. Đường kẻ đen 0.12 mm, không vẽ đôi cạnh chung.
- 26 dấu ✔ thay ô đen; các phương án chưa chọn vẫn □. Chỉ glyph ✔ dùng
  Segoe UI Symbol có sẵn trên Windows và được nhúng PDF; chữ tiêu chí vẫn
  Times New Roman. Không thêm package hoặc chép font vào repo.
- Giữ nguyên 87 phương án, điểm từng phương án, 26 lựa chọn giả lập và
  tổng 66/100 điểm. Dấu sao của tiêu chí giữ nguyên khi định dạng chữ.
- Dữ liệu đầu phiếu, ý kiến và tên ký vẫn là giả lập; hai dòng ý kiến đã
  điền thay cho dòng trống. Không đưa số trang của quyển nguồn vào phiếu.

## Căn theo nguồn

Agent độc lập đo scan ở 12 pixel/mm và khử nghiêng bằng OpenCV có sẵn.
Góc chỉnh khoảng 0.16–0.56°. Mốc ngang lấy tại phần trống của cột điểm,
mép dọc từ các đường dài; dữ liệu và ảnh đo nằm trong `reference-calibration/`.
Ước lượng 54 mẫu chữ đơn dòng cho trung vị khoảng 10.854 pt, phù hợp bảng
11 pt; tiêu đề và phần ký khoảng 12.7–12.8 pt, dùng 13 pt.

| Trang nguồn | Hàng bảng | Lệch cạnh hàng trung bình của bản trước | Lệch lớn nhất của đường kẻ PDF mới với mốc đo |
| --- | ---: | ---: | ---: |
| 117 | 28 | 2.997 mm | 0.0034 mm |
| 118 | 28 | 10.028 mm | 0.0044 mm |
| 119 | 34 | 5.676 mm | 0.0044 mm |
| 120 | 37 | 4.640 mm | 0.0044 mm |

Độ lệch mới đo trực tiếp các hình vector trong PDF xuất. Đây là độ khớp với
mốc đo đã chọn; scan vẫn cong nhẹ và các đường không hoàn toàn song song.
Không dùng số này để khẳng định PDF trùng từng pixel hoặc nguồn có độ chính
xác 0.005 mm. Một số khác biệt phiên âm seed/scan đã ghi trong báo cáo bản
thử trước vẫn được giữ nguyên theo yêu cầu không sửa nội dung tiêu chí.

## Kiểm chứng

Chạy trong `.scratch/evaluation-a4-editor/`:

```powershell
python prepare.py
pnpm test
node export.check.mjs
python verify-export.py
python verify-calibration.py
pnpm build
```

- Baseline và sau sửa: 8/8 test PASS. Bao gồm mọi phương án/điểm, giữ lựa
  chọn như bản trước, chặn đổi vị trí ô điểm, xóa nội dung, bản lưu hỏng.
- HTTP export PASS: tải đúng byte; chặn sửa nội dung, hoán đổi điểm,
  chồng/tràn chữ và POST từ origin khác; lỗi không ghi đè bản PDF hợp lệ.
- PDF mới HTTP và PDF xuất từ Chrome: 5 trang A4 chính xác, đủ 272 ô/khối
  trong đúng khung, toàn bộ font nhúng, đúng 26 dấu ✔ và không còn ■.
  Segoe UI Symbol chỉ xuất hiện ở các dấu ✔. Không ảnh scan hoặc chữ ngoài trang.
- PDF chỉnh 6 trang của phiên trước vẫn kiểm tra bằng fixture trước khi
  căn chỉnh, giữ nguyên bằng chứng cũ. Không dùng nó làm bản chuẩn hiện tại.
- Geometry check PASS; so sánh sâu danh sách lựa chọn và tổng điểm với
  `output/cay-canh-before-calibration.json` PASS. Đã mở cả 5 ảnh đối chiếu.
- Chrome: thấy glyph ✔ bằng font ký hiệu, nội dung bị khóa, xuất 5 trang
  thành công. Layout xuất từ Chrome trùng baseline đã căn chỉnh.
- Build exit 0; còn cảnh báo bundle lớn và externalize module Node của
  dependency như trước. Không thêm hoặc nới ngưỡng build để bỏ cảnh báo.

Chưa in giấy thật hoặc chạy pipeline toàn monorepo. Agent đã đo nguồn độc
lập, nhưng chưa review độc lập diff cuối vì agent dừng do hạn mức tài nguyên.

## Đầu ra

Trong `.scratch/evaluation-a4-editor/output/`:

- `cay-canh-can-chinh-check.pdf`: PDF cuối đã xuất từ màn thử Chrome.
- `cay-canh-can-chinh-check.json`: bố cục đúng lần xuất trên.
- `cay-canh-doi-chieu-1.png` … `5.png`: nguồn bên trái, bản mới bên phải.
- `cay-canh-trang-1.png` … `5.png`: ảnh từng trang mới.
- `calibration-verification.json`: số đo kiểm tra đường kẻ và giữ lựa chọn.
- `cay-canh-before-calibration.pdf`/`.json`: bản trước để đối chiếu.

Khởi động lại màn thử bằng `pnpm dev` trong thư mục bản thử. `prepare.py`
dùng số đo đã lưu; muốn đo lại nguồn, chạy `python reference-calibration/calibrate.py`
(cần OpenCV, NumPy, PyMuPDF; script ghim fixture trước căn chỉnh để mapping
125 hàng cũ ổn định). Mọi tệp vẫn ở phạm vi thử riêng được Git bỏ qua.
