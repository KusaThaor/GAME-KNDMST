# Công cụ quản trị (chỉ chủ dự án dùng)

Dùng để: xuất danh sách liên hệ, xem hoặc xóa dữ liệu của một người, và dọn sạch dữ liệu khi hết kỳ đo.
Công cụ chạy trên máy bạn và nối thẳng vào Firestore. Vì vậy hãy cẩn thận, và **đừng chia sẻ file khóa**.

## 1. Lấy file khóa (làm một lần)

1. Vào https://console.firebase.google.com và chọn dự án.
2. Bấm biểu tượng bánh răng, chọn **Cài đặt dự án**, tab **Tài khoản dịch vụ**.
3. Bấm **Tạo khóa riêng tư mới**, rồi **Tạo khóa**. Trình duyệt tải về một file `.json`.
4. Chuyển file đó vào một thư mục **bên ngoài thư mục game**. Ví dụ `C:\Users\Admin\khoa-firebase\vku.json`.
   Công cụ **từ chối chạy** nếu file khóa nằm trong thư mục game, để bạn không lỡ đưa nó lên GitHub.
5. Không gửi file này cho ai. Không dán nó vào chat. Nếu lỡ lộ: vào lại trang trên và xóa khóa đó.

## 2. Chuẩn bị mỗi lần dùng

Mở PowerShell trong thư mục game, rồi gõ (đổi đường dẫn cho đúng):

```
$env:FIREBASE_SERVICE_ACCOUNT_FILE = "C:\Users\Admin\khoa-firebase\vku.json"
```

Biến này mất khi bạn đóng cửa sổ PowerShell. Lần sau gõ lại.

Mọi lệnh có dạng: `npm run admin -- <lệnh> --env test` hoặc `--env production`.
- `test` là dữ liệu thử.
- `production` là dữ liệu thật của người chơi.
- Bắt buộc phải có `--env`. Mỗi lệnh in tên dự án và môi trường ở dòng đầu, hãy đọc nó trước khi gõ `--yes`.

Xem danh sách lệnh: `npm run admin -- --help`

## 3. Các lệnh

**Xuất liên hệ** (Email, Zalo, của cả tài khoản và khách; cột "Mã người" giống nhau = cùng một người) ra file Excel/CSV. Chọn nơi lưu **ngoài thư mục game**:

```
npm run admin -- contacts --env production --out C:\Users\Admin\Desktop\lien-he.csv
```

File mở được bằng Excel và có dấu tiếng Việt đúng. Cột giờ là giờ Việt Nam. Số Zalo có thể mất số 0 đầu khi Excel mở: dùng **Dữ liệu → Từ văn bản/CSV** và đặt cột đó là "Văn bản".

**Xem một tài khoản** (không bao giờ in mật khẩu):

```
npm run admin -- user ten_dang_nhap --env production
npm run admin -- user ten_dang_nhap --env production --out C:\Users\Admin\Desktop\ten.json
```

Có `--out` thì xuất thêm toàn bộ dữ liệu của người đó ra file, để gửi lại khi họ xin bản sao dữ liệu.

**Xóa một tài khoản và mọi dữ liệu gắn với nó.** Lần đầu chỉ chạy thử, chưa xóa gì:

```
npm run admin -- user-delete ten_dang_nhap --env production
npm run admin -- user-delete ten_dang_nhap --env production --yes
```

Xong sẽ in số còn lại. Tất cả phải bằng 0. Nếu lệnh bị ngắt giữa chừng, chạy lại là được.
Lệnh này xóa: tài khoản, số đếm của người đó, event thô, phiếu khảo sát có gắn mã tài khoản, liên hệ của họ.
Phiếu khảo sát của người không đồng ý nghiên cứu không có mã nên không thuộc về ai và không bị xóa.

**Rút đồng ý nghiên cứu** (người đó vẫn còn tài khoản):

```
npm run admin -- user-withdraw ten_dang_nhap --env production --yes
```

Lệnh bỏ dấu đồng ý nghiên cứu, xóa event thô, và gỡ mã tài khoản khỏi phiếu khảo sát. Số đếm của họ được chuyển sang một bản ghi ẩn danh, nên tổng số trên Sheet không đổi mà không nối về tài khoản được nữa.

Người đó nên đăng xuất rồi đăng nhập lại. Nếu không, các lần chơi sau của họ có thể bị đếm lặp.

**Rút đồng ý của khách** (chơi không tài khoản, đã tick ô theo dõi; trên Sheet hiện là `khach_` và 6 ký tự đầu của mã):

```
npm run admin -- guest-withdraw khach_abcdef --env production --yes
```

Cũng xóa event thô, gỡ mã khỏi phiếu khảo sát, chuyển số đếm sang một bản ghi khách ẩn danh (tổng không đổi). Không thêm `--yes` thì chỉ chạy thử. Nếu 6 ký tự khớp hai người, lệnh báo và bạn thêm ký tự cho tới khi chỉ còn một.

**Xóa một liên hệ** theo Email hoặc số Zalo (chạy thử nếu không có `--yes`):

```
npm run admin -- contact-delete ten@example.com --env production --yes
```

**Xóa sạch một môi trường.** Chỉ chạy thử nếu thiếu `--yes` và `--confirm`:

```
npm run admin -- purge --env test
npm run admin -- purge --env test --yes --confirm "XOA HET test"
```

Với production, cụm xác nhận là `"XOA HET production"`. Lệnh này không hoàn tác được.

## 4. Thử không đụng dữ liệu thật

Chạy Firestore Emulator rồi đặt `$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8085"` (khi đó không cần file khóa). Đặt xong, công cụ chỉ nói chuyện với emulator.

## 5. Danh sách việc ngày 25/03/2027 (dọn dữ liệu)

1. Đặt biến `FIREBASE_SERVICE_ACCOUNT_FILE` (mục 2).
2. Xuất lần cuối nếu cần giữ: `contacts --env production --out ...` và cất file ở nơi riêng tư.
3. Chạy thử: `purge --env production`. Đọc số document từng collection xem có hợp lý không.
4. Kiểm tra dòng đầu: đúng dự án, đúng `production`.
5. Chạy thật: `purge --env production --yes --confirm "XOA HET production"`.
6. Chạy lại lệnh chạy thử. Mọi collection phải báo `0 document`.
7. Làm tương tự với `--env test`.
8. Xóa các file `.csv`, `.json` đã xuất khi không còn cần. Xóa hoặc vô hiệu hóa khóa tài khoản dịch vụ trên Firebase.
9. Trong Google Sheet: tắt lịch tự cập nhật (Apps Script → Trình kích hoạt), và xóa thuộc tính `STATS_KEY`.
10. Trên Vercel: xóa các biến `FIREBASE_SERVICE_ACCOUNT`, `SESSION_SECRET`, `STATS_KEY`, `TEAM_KEY` nếu đã đóng đo.

## Lỗi thường gặp

| Thông báo | Cách xử lý |
|---|---|
| Bắt buộc có --env | Thêm `--env test` hoặc `--env production` |
| Chưa đặt biến FIREBASE_SERVICE_ACCOUNT_FILE | Làm mục 2 |
| File khóa đang nằm TRONG thư mục dự án | Chuyển file ra ngoài (mục 1, bước 4) |
| Không ghi file vào trong thư mục dự án | Chọn nơi lưu `--out` ở Desktop hoặc Documents |
| Không có tài khoản "…" | Sai tên hoặc sai `--env` |
| CÒN SÓT | Chạy lại đúng lệnh đó |
