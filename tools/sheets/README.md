# Đưa số liệu vào Google Sheet

File `Code.gs` tự lấy số liệu từ máy chủ và điền vào Sheet của bạn.
Nó chỉ ghi vào 3 vùng. Công thức của bạn không bị đụng tới.

| Tab | Vùng được ghi |
|---|---|
| Dữ liệu tự động | Cột B đến Q, đúng dòng có ngày khớp (ngày nằm ở cột A, dòng 2 đến 11) |
| Dữ liệu gói giá | Cột D đến H, đúng dòng có mã gói P1 đến P5 (dòng 2 đến 6) |
| Dữ liệu khu vực | Cột A đến F, từ dòng 2 đến dòng 200 (cột G trở đi là của bạn) |

Cần có sẵn: địa chỉ số liệu (`STATS_URL`, dạng `https://…/api/stats`) và khóa (`STATS_KEY`). `STATS_KEY` là chuỗi bạn đã dán vào Vercel ([docs/HUONG_DAN_MO_BAN_DO.md](../../docs/HUONG_DAN_MO_BAN_DO.md)): bản sao để thử dùng khóa **Preview**, file thật dùng khóa **Production**.
Đừng gửi khóa qua chat hay email công khai.

## A. Thử trên bản sao trước

1. Mở Sheet thật. Bấm **Tệp → Tạo bản sao**. Đặt tên có chữ "THỬ". Mọi bước dưới đây làm trên bản sao này.
2. Trong bản sao, bấm **Tiện ích mở rộng → Apps Script**. Một tab mới mở ra.
3. Xóa hết chữ trong ô soạn thảo. Mở file `Code.gs`, chép toàn bộ rồi dán vào. Bấm biểu tượng đĩa mềm để lưu.
4. Bấm biểu tượng bánh răng **Cài đặt dự án** (bên trái). Kéo xuống phần **Thuộc tính tập lệnh** (Script Properties). Bấm **Thêm thuộc tính tập lệnh**, thêm lần lượt:
   - `STATS_URL` = địa chỉ số liệu
   - `STATS_KEY` = khóa
   - `ALLOW_TEST` = `1` (chỉ trên bản sao. Nó cho phép nhận số liệu của bản thử).
5. Bấm **Lưu thuộc tính tập lệnh**.
6. Quay lại **Trình soạn thảo** (biểu tượng `<>`). Ở ô chọn hàm phía trên, chọn `caiDat`. Bấm **Chạy**.
7. Google hỏi quyền. Bấm **Xem lại quyền**, chọn tài khoản của bạn. Nếu thấy "Google chưa xác minh ứng dụng này", bấm **Nâng cao → Đi tới … (không an toàn)**, rồi **Cho phép**. Script này là của bạn nên an toàn.
8. Chạy `caiDat` lần nữa nếu lần đầu chỉ dừng ở bước hỏi quyền.
9. Khi xong, khung **Nhật ký thực thi** bên dưới ghi "Cài đặt xong". Có lỗi thì dòng lỗi màu đỏ cũng hiện ở đó. Quay lại tab Sheet, xem 3 tab đã có số chưa. Công thức của bạn vẫn còn nguyên và tính ra số mới.
10. Tải lại trang Sheet. Menu **Vùng Ký Ức → Cập nhật số liệu** xuất hiện. Bấm thử.

## B. Dùng trên file thật

1. Làm lại các bước 2 đến 10 trên Sheet thật. **Không** thêm `ALLOW_TEST`. Nếu đã lỡ thêm thì xóa đi.
2. Từ giờ, Sheet tự cập nhật mỗi giờ. Muốn cập nhật ngay thì bấm menu **Vùng Ký Ức → Cập nhật số liệu**.
3. Giờ cập nhật gần nhất hiện ở thông báo nhỏ sau khi bấm menu. Nó cũng nằm ở thuộc tính `LAST_OK`.
4. Muốn tắt tự động: Apps Script → biểu tượng đồng hồ **Trình kích hoạt** → xóa dòng `capNhatTuDong`.

## Khi báo lỗi thì làm gì

Mỗi khi có lỗi, **Sheet không bị ghi gì cả**. Số cũ vẫn còn nguyên.

| Thông báo | Nghĩa là | Cách xử lý |
|---|---|---|
| Chưa có STATS_URL / STATS_KEY | Chưa nhập thuộc tính | Làm lại bước 4 |
| STATS_URL phải bắt đầu bằng https:// | Địa chỉ dán sai | Dán lại cho đúng |
| STATS_URL đang chứa khóa | Bạn dán khóa vào địa chỉ | Chỉ để địa chỉ ở `STATS_URL`, khóa ở `STATS_KEY` |
| Máy chủ trả 404 | Khóa sai hoặc địa chỉ sai | Kiểm tra lại cả hai, không có dấu cách thừa |
| Máy chủ chuyển hướng | Địa chỉ thiếu `https` hoặc sai tên miền | Dán lại địa chỉ đầy đủ |
| Máy chủ đang lỗi / Không kết nối được | Máy chủ hoặc mạng đang trục trặc | Đợi vài phút rồi bấm lại |
| Không phải JSON / không báo "ok" | Địa chỉ trỏ nhầm trang | Địa chỉ phải kết thúc bằng `/api/stats` |
| Số liệu này là của môi trường "test" | Đang lấy số của bản thử | Trên file thật: đổi sang địa chỉ thật. Trên bản sao: thêm `ALLOW_TEST` = `1` |
| Không thấy tab "…" | Tên tab bị đổi | Đặt lại đúng tên: `Dữ liệu tự động`, `Dữ liệu gói giá`, `Dữ liệu khu vực` |
| Không thấy ngày … ở cột A | Ô ngày bị sửa hoặc xóa | Gõ lại ngày (ví dụ `06/12/2026`) ở cột A dòng 2 đến 11 |
| Ngày … xuất hiện hai lần | Hai dòng cùng một ngày | Sửa lại cho mỗi ngày một dòng |
| Không thấy gói P… | Cột A của tab gói giá không bắt đầu bằng mã | Ghi lại, ví dụ `P1 Túi tem nhỏ` |
| Có … khu vực, nhiều hơn chỗ trong Sheet | Quá 199 dòng | Báo người làm kỹ thuật |
| Đang có một lần cập nhật khác chạy | Hai lần bấm trùng nhau | Đợi một chút rồi bấm lại |

Khi tự động bị lỗi, Google gửi email tên "Summary of failures" tới bạn. Nội dung có dòng lỗi giống bảng trên.
