# Hướng dẫn lưu và mở dữ liệu tracking (dành cho chủ dự án)

Dữ liệu đi theo đường này: **người chơi → máy chủ (Firestore) → Google Sheet** (tự cập nhật mỗi giờ).
Firestore là nơi giữ bản gốc. Sheet chỉ là bảng xem số, mất Sheet thì dữ liệu gốc vẫn còn.

| Bạn muốn | Xem mục |
|---|---|
| Xem số hằng ngày, danh sách người chơi, câu trả lời khảo sát | 1 (Sheet) |
| Lưu bản sao phòng khi mất dữ liệu | 2 |
| Lấy Email/Zalo của người muốn nhận tin | 3 |
| Xem dữ liệu thô của một người | 4 |
| Xóa dữ liệu một người, hoặc cuối kỳ đo | 5 |

---

## 1. Sheet: cài một lần, sau đó tự chạy

**Bạn cần có:** địa chỉ số liệu và khóa.
- `STATS_URL` = `https://<tên miền production>/api/stats` (kết thúc bằng `/api/stats`).
- `STATS_KEY` = chuỗi bạn đã dán trên Vercel (xem `docs/HUONG_DAN_MO_BAN_DO.md`). **Đừng gửi khóa qua chat.**

### Bước 1. Tạo Sheet từ file mẫu
1. Mở https://drive.google.com, bấm **Mới → Tải tệp lên**, chọn `Vung-Ky-Uc-Metrics-MOI-v3.xlsx` (nằm ở Desktop/GAME).
2. Bấm đúp file vừa tải lên, bấm **Mở bằng Google Trang tính**, rồi **Tệp → Lưu dưới dạng Google Trang tính**.
3. File mẫu đã có sẵn các tab. **Không đổi tên tab**:
   `Dữ liệu tự động`, `Dữ liệu gói giá`, `Dữ liệu khu vực`, `Danh sách người chơi`, `Khảo sát`, `Giữ chân`.
   (Ba tab cuối tùy chọn: không có tab thì script bỏ qua, nhưng bạn sẽ không có danh sách người chơi và khảo sát.)

### Bước 2. Dán script
1. Trong Sheet: **Tiện ích mở rộng → Apps Script**.
2. Xóa hết chữ trong ô soạn thảo.
3. Mở file `tools/sheets/Code.gs` trong repo, chép toàn bộ rồi dán vào. Bấm biểu tượng đĩa mềm để lưu. Khi cập nhật phiên bản có thay đổi `Code.gs`, cần dán và lưu lại Apps Script; dữ liệu cũ ở các cột A–AC của tab "Khảo sát" được giữ nguyên vị trí.

### Bước 3. Nhập địa chỉ và khóa
1. Bấm bánh răng **Cài đặt dự án** (bên trái), kéo xuống **Thuộc tính tập lệnh**.
2. Bấm **Thêm thuộc tính tập lệnh**, thêm `STATS_URL` và `STATS_KEY`.
3. Bấm **Lưu thuộc tính tập lệnh**.
   (`ALLOW_TEST = 1` chỉ dùng trên bản sao để thử với bản Preview. **Không** thêm vào Sheet thật.)

### Bước 4. Chạy cài đặt
1. Quay lại **Trình soạn thảo** (biểu tượng `<>`), ở ô chọn hàm chọn `caiDat`, bấm **Chạy**.
2. Google hỏi quyền: **Xem lại quyền**, chọn tài khoản, nếu thấy "chưa xác minh" thì **Nâng cao → Đi tới … (không an toàn) → Cho phép**. Script là của bạn nên an toàn.
3. Nếu lần đầu chỉ dừng ở bước hỏi quyền, chạy `caiDat` thêm một lần.
4. Khung **Nhật ký thực thi** báo "Cài đặt xong" là được. Sheet có số và tự cập nhật mỗi giờ.

### Cập nhật ngay, không chờ giờ
Tải lại trang Sheet, bấm menu **Vùng Ký Ức → Cập nhật số liệu**.

### Trong Sheet có gì
| Tab | Nội dung |
|---|---|
| Dữ liệu tự động | Số mỗi ngày: lượt bấm link, vào landing, vào game, xong Trang 1–4, phút chơi, xem giá, thanh toán, để lại liên hệ, khảo sát |
| Dữ liệu gói giá | Mỗi gói P1–P5: số người chọn, số người bấm thanh toán |
| Dữ liệu khu vực | Lượt bấm và giây xem từng khu |
| Danh sách người chơi | Mỗi tài khoản một dòng, có **tên đăng nhập**. Hành vi và mã giả danh `aid` chỉ có với người đồng ý nghiên cứu; khách đồng ý có mã giả danh, không có tên đăng nhập |
| **Khảo sát** | Mỗi phiếu một dòng: ngày, trạng thái, 14 cột đáp án, đối soát U–W, tổng hợp Y–AC và mã liên kết AD–AG. `attempt_id` phân biệt phiếu Trang 1/thoát/cuối game; `page1_attempt_id` nối phiếu sau về phiếu gốc. `aid` chỉ hiện với người đồng ý nghiên cứu để nối với tab người chơi. **Không có tên đăng nhập, Email/Zalo hay giờ** |

| **Giữ chân** | Mỗi dòng là một ngày vào đầu (06–15/12) và dòng **Cả kỳ**: số người mới, và số người quay lại sau 1 ngày (D1), sau 7 ngày (D7) cùng tỉ lệ %. "Quay lại" = ngày đó có chơi **từ 60 giây trở lên**. Ô "—" là chưa tới ngày hoặc chưa có ai. **Chỉ tính người có mã** (tài khoản đồng ý nghiên cứu + khách đã tick ô theo dõi), không tính khách không tick. Không có tên, không có mã người |

Bảng đối chiếu từng cột và bảng lỗi: `tools/sheets/README.md`.

### Lưu ý khi dùng
- Có lỗi thì Sheet **không bị ghi dở**, số cũ vẫn còn.
- Tab "Danh sách người chơi" có tên đăng nhập: **chỉ chia sẻ Sheet cho người được phân công** (Chia sẻ → đặt "Hạn chế", thêm từng email).
- Tab "Khảo sát" chứa tối đa 2000 phiếu, tab người chơi tối đa 1000 tài khoản. Quá thì script báo lỗi và không ghi tab đó.
- Phiếu của nhóm (máy nội bộ) không được ghi vào tab Khảo sát.

---

## 2. Lưu bản sao (backup)

1. **Sheet:** **Tệp → Tải xuống → Microsoft Excel (.xlsx)**. Nên làm mỗi cuối ngày trong kỳ đo (06–15/12) và một lần sau khi đo xong.
   Đặt tên có ngày, ví dụ `metrics-2026-12-10.xlsx`, cất ở nơi riêng tư (file có tên đăng nhập).
2. **Email/Zalo:** xuất bằng lệnh ở mục 3 (không có trên Sheet). Khảo sát đã nằm trong tab "Khảo sát", tải cùng file Excel ở bước 1.

---

## 3. Lấy Email/Zalo của người muốn nhận tin

Email/Zalo **không bao giờ** lên Sheet. Muốn lấy phải chạy lệnh trên máy bạn.

**Làm một lần: lấy file khóa Firebase**
1. Vào https://console.firebase.google.com, chọn dự án.
2. Bánh răng → **Cài đặt dự án** → tab **Tài khoản dịch vụ** → **Tạo khóa riêng tư mới** → **Tạo khóa**. Trình duyệt tải về một file `.json`.
3. Chuyển file vào thư mục **ngoài thư mục game**, ví dụ `C:\Users\Admin\khoa-firebase\vku.json`. Công cụ từ chối chạy nếu file nằm trong thư mục game.
4. Không gửi file này cho ai, không dán vào chat.

**Mỗi lần xuất**
1. Mở PowerShell trong thư mục game, gõ:
   ```
   $env:FIREBASE_SERVICE_ACCOUNT_FILE = "C:\Users\Admin\khoa-firebase\vku.json"
   npm run admin -- contacts --env production --out C:\Users\Admin\Desktop\lien-he.csv
   ```
2. Mở `lien-he.csv` bằng Excel: **Dữ liệu → Từ văn bản/CSV**, đặt cột Zalo là "Văn bản" (để không mất số 0 đầu).
3. Dòng đầu lệnh in tên dự án và `production`: đọc kỹ trước khi làm tiếp. Luôn phải có `--env`.

Danh sách đầy đủ các lệnh: `tools/admin/README.md`.

---

## 4. Xem dữ liệu thô của một người

- **Một tài khoản (xuất ra file):**
  ```
  npm run admin -- user ten_dang_nhap --env production --out C:\Users\Admin\Desktop\ten.json
  ```
  Dùng khi người chơi xin bản sao dữ liệu của họ. Không bao giờ in mật khẩu.
- **Xem trực tiếp trên web:** Firebase Console → **Firestore Database**. Các bộ sưu tập của bản thật bắt đầu bằng `production_`:

  | Tên | Là gì |
  |---|---|
  | `people` | Số đếm từng người (ngày đạt từng bước, giây chơi) |
  | `event_batches` | Sự kiện thô, **chỉ của người đồng ý nghiên cứu** |
  | `feedback` | Phiếu khảo sát |
  | `contacts` | Email/Zalo |
  | `accounts` | Tài khoản (mật khẩu đã mã hóa một chiều) |
  | `daily` | Bộ đếm theo ngày |

  Chỉ xem, **đừng sửa tay** trong Console.

---

## 5. Xóa dữ liệu

Thêm `--env production`. Không có `--yes` thì chỉ chạy thử, chưa xóa gì.

| Việc | Lệnh |
|---|---|
| Một tài khoản và mọi thứ gắn với nó | `npm run admin -- user-delete ten_dang_nhap --env production --yes` |
| Người rút đồng ý nghiên cứu (giữ tài khoản) | `npm run admin -- user-withdraw ten_dang_nhap --env production --yes` |
| Khách đã tick ô theo dõi, rút đồng ý | `npm run admin -- guest-withdraw khach_abcdef --env production --yes` |
| Một Email/Zalo | `npm run admin -- contact-delete ten@example.com --env production --yes` |

**Hạn xóa cuối kỳ: 31/03/2027.** Đặt lịch nhắc **25/03/2027**, làm theo mục 5 của `tools/admin/README.md`: xuất lần cuối nếu cần giữ, chạy thử `purge`, chạy thật, xóa file `.csv`/`.json` đã xuất, tắt lịch Apps Script và xóa `STATS_KEY`, xóa khóa Firebase và các biến trên Vercel.

Phiếu khảo sát của người **không** đồng ý nghiên cứu không gắn với ai nên không xóa theo từng người được, chỉ xóa khi dọn sạch cuối kỳ.

---

## Các file hướng dẫn liên quan
| File | Dùng khi |
|---|---|
| `docs/HUONG_DAN_MO_BAN_DO.md` | Đặt khóa trên Vercel, mở bản thật |
| `tools/sheets/README.md` | Cài script Sheet từng bước, bảng cột, bảng lỗi |
| `tools/admin/README.md` | Lệnh xuất liên hệ, tra/xóa người, dọn sạch |
| `docs/MEASUREMENT_MVP.md` | Định nghĩa từng con số |
| `docs/RELEASE_LOG.md` | Nhật ký mỗi lần lên production, sự cố trong kỳ đo |
