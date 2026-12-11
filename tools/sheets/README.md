# Đưa số liệu vào Google Sheet

File `Code.gs` tự lấy số liệu từ máy chủ và điền vào Sheet của bạn.
Nó chỉ ghi vào 3 vùng (và các tab "Danh sách người chơi", "Khảo sát" nếu bạn tạo). Công thức của bạn không bị đụng tới.

| Tab | Vùng được ghi |
|---|---|
| Dữ liệu tự động | Cột B đến X (B–Q như cũ, R–X nối thêm), đúng dòng có ngày khớp (ngày nằm ở cột A, dòng 2 đến 11) |
| Dữ liệu gói giá | Cột D đến J (D–H như cũ, I–J nối thêm), đúng dòng có mã gói P1 đến P5 (dòng 2 đến 6) |
| Dữ liệu khu vực | Cột A đến F, từ dòng 2 đến dòng 200 (cột G trở đi là của bạn) |
| Danh sách người chơi (tùy chọn) | Cột A đến AD, dòng 1 đến 1001: tiêu đề và mỗi tài khoản một dòng (có tên đăng nhập; chỉ người đồng ý nghiên cứu mới có hành vi và mã `aid`). Khách đồng ý nghiên cứu có mã giả danh để đối soát, không có tên đăng nhập. Không có tab này thì bỏ qua. Chỉ chia sẻ Sheet cho người được phân công |
| Khảo sát (tùy chọn) | Cột A đến AG, dòng 1 đến 2001: mỗi phiếu một dòng, giữ nguyên các cột cũ A–AC (câu trả lời, đối soát U–W, tổng hợp Y–AC), nối thêm AD–AG (`attempt_id`, mã `aid`, `carried`, mã phiếu Trang 1). Không có tên đăng nhập, Email/Zalo hay giờ. `aid` chỉ có với người đồng ý nghiên cứu; các mã phiếu cho phép đối soát ba phiếu cùng một lượt chơi. |

Cần có sẵn: địa chỉ số liệu (`STATS_URL`, dạng `https://…/api/stats`) và khóa (`STATS_KEY`). `STATS_KEY` là chuỗi bạn đã dán vào Vercel ([docs/HUONG_DAN_MO_BAN_DO.md](../../docs/HUONG_DAN_MO_BAN_DO.md)): bản sao để thử dùng khóa **Preview**, file thật dùng khóa **Production**.
Đừng gửi khóa qua chat hay email công khai.

## Bảng đối chiếu: cột Sheet <- trường của /api/stats

Tab "Dữ liệu tự động" (một dòng mỗi ngày VN; ngày chưa tới để trống). alues[i] là số thứ i (đếm từ 0) của ngày đó trong phản hồi.

| Cột tab "Dữ liệu tự động" | Trường | Cột Daily_Log lấy từ đây |
|---|---|---|
| B | alues[0] tổng lượt bấm 3 link theo dõi (threads+facebook+banbe) | H Lượt bấm link |
| C | alues[1] landing_u: số lần mở landing là LẦN ĐẦU trên máy đó (trọn đời, không theo ngày) | không dùng cho cột I |
| D | alues[2] người VÀO GAME (irst.enter), kể cả khách | J Số lượt sign up (User) |
| E, F, G, H | alues[3..6] xong Trang 1, 2, 3, 4 | K, L, M, N |
| I | alues[7] phút chơi TB mỗi người chơi trong ngày | O |
| J | alues[8] người mở bảng giá (price_view) | P |
| K | alues[9] người bấm ô thanh toán (pay_click) | Q |
| L | alues[10] người để lại Email/Zalo hợp lệ (contact) | R |
| M | alues[11] khảo sát cuối game (survey_end) | S |
| N | alues[12] khảo sát khi thoát (survey_exit), TÁCH RIÊNG, không cộng vào S | không có cột Daily_Log |
| O, P, Q | alues[13..15] lượt bấm link threads, facebook, banbe | chia nhỏ H |
| R | alues[16] signup_n: tài khoản tạo mới trong ngày | không có |
| S, T | alues[17..18] cta_n, cta_u: lượt / lần đầu bấm "Chơi ngay" | không có |
| U | alues[19] consent_u: lần đầu tick đủ và bấm Tiếp tục | không có |
| V | alues[20] guest_start_u: lần đầu bấm Bỏ qua (chơi không tài khoản) | không có |
| W | alues[21] landing_d: số người KHÁC NHAU vào landing trong ngày VN (mỗi máy tính một lần mỗi ngày) | I Số người vào Landing Page (Distinct Visitor) |
| X | alues[22] checkouts theo ngày: luôn để trống (dữ liệu khu vực chỉ lưu tổng cả kỳ; lượt bấm thanh toán cả kỳ ở tab gói giá, cột I) | không có |

Cột D, E, F, G, T của Daily_Log (impression Threads, giới thiệu bạn bè, người xem story, tổng impression, số ca phỏng vấn) nhập tay, không có trong máy chủ.

Tab "Số liệu bổ sung" (`caiDat` tự tạo; lấy từ `extra` của /api/stats, A1:W12): theo ngày và cả kỳ: người chọn Có/Có thể/Không, người để lại Email/Zalo, NPS, Landing_u theo nguồn, robot, lỗi ghi lượt bấm.

Tab "Giữ chân" (tùy chọn; `?view=retention`): cột A ngày vào đầu (`first.enter`), B người mới, C/D/E D1 đủ hạn / quay lại / %, F/G/H D7 đủ hạn / quay lại / %. Dòng cuối "Cả kỳ". Quay lại = `secs[ngày đầu + N] ≥ 60`. Chỉ người `research`; bỏ nội bộ và người đã rút đồng ý.

Tab "Dữ liệu gói giá": D iews (chung cho 5 gói, KHÔNG cộng 5 dòng), E seconds (luôn trống), F payers (người bấm thanh toán gói này), G payers_contact (cùng người đó có để lại liên hệ), H clicks (lượt CHỌN gói, chưa phải thanh toán), I checkouts (lượt bấm ô thanh toán), J checkout_share (I của gói ÷ tổng I của 5 gói; trống nếu chưa ai bấm).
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
