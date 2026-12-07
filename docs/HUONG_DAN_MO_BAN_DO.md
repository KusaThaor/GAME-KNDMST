# Mở bản đo: việc chủ dự án tự làm

Làm theo thứ tự. **Không gửi khóa, mật khẩu vào chat.** Mục 1–5 cần xong trước **12:00 ngày 06/12**.

## 1. Gửi cho Claude 4 chỗ trống
Tên nhóm · tên giảng viên · email liên hệ · ngày xóa dữ liệu (đang để 31/03/2027).
Thiếu một chỗ thì bản production **không build được** (cố ý, để không đăng chữ còn ngoặc vuông).

## 2. Tạo 6 chuỗi khóa
Mở PowerShell, chạy lệnh này **6 lần**, mỗi lần được một chuỗi:
```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Cất vào chỗ riêng của bạn (ví dụ trình quản lý mật khẩu), ghi nhãn:
`SESSION_SECRET`, `STATS_KEY`, `TEAM_KEY` cho **Preview**, và 3 chuỗi khác cho **Production**.

## 3. Dán khóa vào Vercel
1. Vào vercel.com → dự án `kndmst` → **Settings** → **Environment Variables**.
2. Ô Key gõ `SESSION_SECRET`, ô Value dán chuỗi Preview, chỉ tích **Preview** → Save.
3. Làm lại với `STATS_KEY`, `TEAM_KEY` (Preview), rồi cả 3 biến với chuỗi Production, chỉ tích **Production**.
4. Biến mới chỉ có tác dụng từ lần build sau: Deployments → bản mới nhất của nhánh → dấu `⋯` → **Redeploy**.

Sau kỳ đo bắt đầu **đừng đổi** `SESSION_SECRET`: mọi người sẽ bị đăng xuất và một người có thể để lại liên hệ hai lần.

## 4. Kiểm Firebase
console.firebase.google.com → dự án `game-kndmst`:
- Firestore Database → tab **Rules**: phải thấy `allow read, write: if false;`. Khác thì báo Claude, đừng tự sửa.
- Bánh răng → **Users and permissions**: chỉ giữ người được phân công.

## 5. Chặn dò mật khẩu ở Vercel
Dự án `kndmst` → **Firewall** → **Configure** → **New Rule**: Request Path *Starts with* `/api/auth`, hành động **Rate Limit**, 20 lần / 60 giây, theo **IP Address** → Save → **Publish**.

## 6. Đánh dấu máy của nhóm
Mỗi thành viên mở link này **một lần trên từng máy và từng trình duyệt**, trước khi vào game:
`https://<tên miền production>/team?k=<TEAM_KEY Production>`
Thấy dòng "Máy này đã được đánh dấu là máy của nhóm" là được. Cửa sổ ẩn danh thì phải mở lại link.
Link này là khóa: chỉ gửi riêng cho thành viên.

## 7. Ba link đăng bài
| Kênh | Link |
|---|---|
| Threads | `https://<tên miền>/threads` |
| Story | `https://<tên miền>/facebook` |
| Gửi bạn bè | `https://<tên miền>/banbe` |

Cả nhóm chỉ chia sẻ 3 link này. Chia sẻ link trang chủ thì người vào vẫn tính ở cột landing nhưng không có lượt bấm, làm tỷ lệ đầu phễu sai.

## 8. Google Sheet
Làm theo [tools/sheets/README.md](../tools/sheets/README.md): thử trên bản sao trước, đúng rồi mới làm với file thật. Được phép trễ tới tối 07/12, số không mất.

## 9. Phân người
- Một người xem email liên hệ mỗi ngày, trả lời trong **72 giờ** (đã cam kết trong thông báo). Cách tra, xuất, xóa: [tools/admin/README.md](../tools/admin/README.md).
- Đặt lịch nhắc **25/03/2027** để xóa toàn bộ dữ liệu. Không ai chạy lệnh này thì cam kết xóa không thành sự thật.

---

# Bài thử trên Preview trước khi mở
Dùng **cửa sổ ẩn danh mới** cho mỗi đường, trên máy **chưa** mở link `/team`. Ghi số lần bấm ra giấy.

| Đường | Làm | Phải thấy trên bản sao Sheet (tăng thêm) |
|---|---|---|
| 1. Đồng ý đủ | Vào qua `/threads` → tạo tài khoản, tích cả 3 ô → chơi hết 4 màn → mở Nạp Tem, chọn P2, bấm thanh toán → để lại Email → gửi khảo sát | Link, Threads, Landing, Sign up, Màn 1–4, Xem giá, Thanh toán, Nhận tin, Khảo sát sau màn 4: mỗi cột **+1** |
| 2. Từ chối nghiên cứu | Như trên qua `/facebook`, **không tích** ô thứ ba | Như đường 1, đổi Threads thành Story. Firestore: `test_event_batches` không có thêm bản ghi của người này |
| 3. Chơi thử | Qua `/banbe` → "Chơi thử không cần tài khoản" → chơi hết 4 màn → gửi khảo sát | Link, Bạn bè, Landing +1. Các cột từ Sign up trở đi **không đổi**. Dòng khu "Chơi không tài khoản" tăng |

Preview ngày 05/12 chưa vào kỳ đo, nên muốn thấy số trong ngày phải thử từ 06/12, hoặc nhờ Claude đọc bằng `?start=2026-12-05` (chỉ chạy ở bản thử).

Thử thêm: đăng nhập lại ở trình duyệt khác (không cột nào được tăng) · ẩn tab 3 phút (phút chơi không tăng) · tắt mạng 2 phút rồi bật (không mất bước) · sai mật khẩu 6 lần (báo khóa 15 phút) · mở `/team` rồi chơi (không cột nào tăng) · bấm link từ app Threads và Zalo trên điện thoại thật.
