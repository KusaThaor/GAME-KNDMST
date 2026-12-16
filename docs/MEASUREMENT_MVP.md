# Đo chỉ số MVP 06/12–15/12/2026: cách hệ thống chạy

Chủ dự án duyệt kế hoạch 05/12/2026. File này là hợp đồng kỹ thuật; code lệch file này thì sửa cho khớp. Kỳ đo tính theo giờ Việt Nam.
**Trong kỳ đo không đổi định nghĩa số, mã khu vực, mã gói hay giá.**

## 1. Ba loại người
| Loại | Ai | Mã trên server | Event thô |
|---|---|---|---|
| `research` | có tài khoản, đồng ý ô nghiên cứu | mã tài khoản ngẫu nhiên, **server lấy từ cookie** | có |
| `account` | có tài khoản, không đồng ý nghiên cứu | mã tạm `tmp` của lần chơi, kèm cờ loại | không |
| `guest` | chơi không tài khoản | mã tạm `tmp` | không |

- `tmp` nằm ở `sessionStorage` (`vku.tmp`), mất khi đóng tab. Không bao giờ ghi vào `localStorage`.
- `src/account/identity.ts` giữ cách chơi trên máy. Trình duyệt chỉ khai `who: 'account' | 'guest'`; server tự suy ra `research` từ cookie ký.
- Không đưa tên đăng nhập, mật khẩu, tên nhân vật, Email, Zalo, IP vào event hay số đếm.

## 2. Chống đếm lặp
- Người `research`: server chống lặp theo tài khoản (`first[step]` chỉ ghi lần đầu). Client cứ gửi.
- Người `account` (từ chối) và `guest`: client giữ **cờ** "đã đếm" ở `localStorage` (`vku.seen<saveSuffix>`: danh sách bước, khu, ngày đã có giờ chơi). Cờ không phải mã nhận dạng. Bước đã có cờ thì không gửi nữa; khu vực gửi `u:1` ở lần đầu; `nd:1` ở lần đầu có giờ chơi trong ngày (ngày VN).
  - **(06/12) Cờ chỉ ghi xuống `localStorage` sau khi server trả 2xx cho lô mang chúng** (hoặc khi trình duyệt nhận lô `sendBeacon` lúc đóng tab, vì khi đó không có ack). Trong phiên, cờ nằm ở bộ nhớ để không gửi trùng. Lô bị bỏ (400/401/403/413, tràn hàng đợi) thì cờ không được ghi và lần chơi sau bước đó được gửi lại. Sau khi tải lại trang, bước còn nằm trong lô treo được coi là đã đếm (sẽ được gửi lại, không phát sinh bản thứ hai).
  - Một người chơi trên hai máy/hai trình duyệt, hoặc xóa dữ liệu trình duyệt, được đếm hai lần (không có mã nhận dạng nào để nối). Đây là giới hạn chấp nhận của người `account` (từ chối nghiên cứu) và `guest`.
- **Nguồn chạm đầu (`src`)**: landing ghi `sessionStorage['vku.src']` = `threads|facebook|banbe|direct`; `Tracker` gửi trong `tally.src` (giá trị lạ bị bỏ, thiếu → `direct`); server chỉ ghi `people.src` khi còn trống (chạm đầu). Người không có `src` (bản cũ) tính vào `direct` trong `sources`.
- Gửi lại cùng lô: giữ nguyên `batch_id` và nội dung cho tới khi server trả 2xx hoặc 400/401/403/413. Server giữ 30 `batch_id` gần nhất trong document người đó.

## 3. Firestore
Tên collection gắn tiền tố môi trường: `production_` hoặc `test_`. Trình duyệt không đọc/ghi trực tiếp.
| Collection (bỏ tiền tố) | Khóa document | Nội dung |
|---|---|---|
| `accounts` | tên đăng nhập đã chuẩn hóa | `aid` (UUID), `hash`, `salt`, tham số scrypt, `created_ms`, `consent {version, age16, account, research, at_ms}`, `internal`, `fails`, `lock_until_ms` |
| `people` | `aid` hoặc `tmp` | `kind`, `internal`, `first {step: 'YYYY-MM-DD'}`, `secs {ngày: giây}`, `pd {ngày: 1}`, `areas {code: {n, s, u}}`, `paid_contact [mã gói]`, `batches [30 id]`, `updated_ms`, `src` (nguồn chạm đầu); `withdrawn: true` sau khi rút đồng ý |
| `daily` | `YYYY-MM-DD` | `click_threads`, `click_story`, `click_banbe`, `landing_n/_u/_d`, `cta_n/_u`, `notice_n/_u`, `consent_n/_u`, `signup_open_n/_u`, `guest_start_n/_u`, `signup_n`. `_n` = lượt, `_u` = lần đầu trên máy đó (trọn đời), `landing_d` = lần đầu trong ngày VN trên máy đó (người khác nhau theo ngày) |
| `event_batches` | `batch_id` | như cũ, thêm `aid`. Chỉ người `research` |
| `contacts` | HMAC của liên hệ đã chuẩn hóa | `kind`, `value`, `who`, `lead` (Email và Zalo của một người chung mã), `consent_version`, `agreed_ms`, `internal`; tài khoản có `aid`, khách có `owner` (HMAC của `tmp`) và `gday` |
| `feedback` | `attempt_id` riêng cho `page1` / `exit` / `demo_end` | `survey_version`, `placement`, `stage`, `trigger`, `finished` (= placement `demo_end`), `kind`, `answers`, `created_ms`, `internal`, `aid` **chỉ khi research**, `carried`, `page1_attempt_id` (phiếu gốc Trang 1) |
| `cache` | `stats` | kết quả `/api/stats` gần nhất |

Người `research` đã rút đồng ý (`withdrawn`): server bỏ event thô và đếm họ như loại `account` theo `tmp`.

## 4. API (7 file trong `api/`, giới hạn Hobby 12; `api/_lib` không tính)
Biến môi trường: `FIREBASE_SERVICE_ACCOUNT`, `SESSION_SECRET`, `STATS_KEY`, `TEAM_KEY`. Thiếu `SESSION_SECRET` (hoặc ngắn hơn 32 ký tự) → 503, không bao giờ dùng giá trị mặc định ngoài emulator.
Mọi POST kiểm Origin giống `api/_lib/collect.ts`. Không ghi body, cookie, khóa vào log.

- `POST /api/auth`: `AuthRequest` → `AuthResponse` (`shared/api.ts`).
  - Băm `scrypt` của Node (N=2^15, r=8, p=1, 64 byte, salt 16 byte), so bằng `timingSafeEqual`. Tên không tồn tại vẫn băm giả để thời gian trả lời như nhau; cùng một lỗi `wrong_credentials`.
  - Sai 5 lần liên tiếp → khóa tên đó 15 phút (`locked`, 429, `retry_after_s`). Đúng thì xóa bộ đếm.
  - Đăng ký: cần `age16` và `account`; `consent_version` phải bằng `CONSENT_VERSION`. Tạo bằng `create()` để không trùng tên. `daily.signup_n` +1 (trừ nội bộ).
  - Cookie `vku_s`: `base64url(JSON {aid, res, int, exp}).HMAC-SHA256`, `HttpOnly; SameSite=Lax; Path=/`, `Secure` khi HTTPS, hạn 31/12/2026 hoặc 30 ngày. `slot` = 16 hex đầu của HMAC(`aid`).
- `GET /api/go?s=threads|facebook|banbe`: rewrite từ `/threads`, `/facebook`, `/banbe`; đếm 1 lượt rồi 302 tới `/?src=…`. Không đếm khi: HEAD, `Sec-Purpose: prefetch`, User-Agent là robot xem trước link (facebookexternalhit, Facebot, meta-externalagent, Twitterbot, Zalo crawler, TelegramBot, Slackbot, Discordbot, WhatsApp, bot/crawler/spider nói chung), máy nội bộ. Lỗi Firestore thì **vẫn chuyển hướng**.
- `GET /api/go?s=team&k=…`: rewrite từ `/team`; đúng `TEAM_KEY` → cookie ký `vku_t` 1 năm, hiện trang chữ "Máy này đã được đánh dấu là máy của nhóm". Sai → 404.
- `POST /api/go` `CounterRequest`: bộ đếm landing, CTA, mở bảng thông báo, chọn chơi thử.
- `POST /api/collect`: `CollectBatch` (`shared/events.ts`) có `tally` (`shared/metrics.ts`). Một transaction: đọc `people`, bỏ nếu trùng `batch_id`, cộng số, ghi; nếu `research` thì ghi thêm `event_batches`. `who='account'` mà cookie sai/hết hạn → 401 `session_required`.
- `POST /api/contact` (từ 09/12): cả tài khoản và khách; `email` và/hoặc `zalo`, bắt buộc `agree`. Bước `contact` chỉ tính khi chưa liên hệ nào trong lần gửi tồn tại (một người = một lead); tất cả đã có → `duplicate: true`. Mỗi người tối đa 4 liên hệ; khách còn có trần 300 liên hệ/ngày và 20 yêu cầu/10 phút theo địa chỉ (chỉ giữ trong bộ nhớ). Vẫn nhận kiểu cũ `{kind, value}`.
- Phiếu khảo sát (từ 09/12): Phần A được lưu ngay khi bấm Tiếp tục (`stage: 'a'`), Phần B cập nhật cùng `attempt_id`. Phiếu ẩn danh giữ `created_ms` = 00:00 ngày VN (phiếu cũ gửi lúc 00:00–07:00 bị ghi lùi một ngày, không sửa).
- Bộ đếm thêm từ 09/12 trong `daily`: `landing_u_{threads,facebook,banbe,direct,unknown}`, `landing_u_robot` và `landing_u_nostore` (chỉ đánh dấu, KHÔNG trừ khỏi `landing_u`), `click_robot`, `click_error`.
- `GET /api/stats` có thêm `extra` (bảng theo ngày + cả kỳ, tab "Số liệu bổ sung") và các dòng tổng nối cuối `areas`: người chọn Có/Có thể/Không (tách cuối game / thoát), KPI hứng thú = người chọn Có (không phụ thuộc Email/Zalo), NPS từ `recommend` thang 1–10 (9–10 trừ 1–6), Landing_u theo nguồn. Gộp phản hồi theo `aid`, `attempt_id` và `page1_attempt_id`; phiếu ẩn danh carried có liên kết được tính cùng người với phiếu Trang 1. Nếu carried thiếu ID liên kết thì không thể xác định chắc chắn phiếu gốc, nên vẫn tính theo `attempt_id` thay vì bỏ phiếu. Từ 11/12: người đã trả lời sau Trang 1 không bị hỏi lại, đáp án đó được gửi kèm (`carried`) vào phiếu cuối game, hoặc vào phiếu thoát khi rời game giữa chừng. Ba loại phiếu (Trang 1, thoát, cuối game) có mã riêng, nên một người có thể có nhiều phiếu. Tab "Khảo sát" giữ nguyên tổng số PHIẾU theo loại.
- `POST /api/feedback`: bộ khảo sát `mvp-2026-12-11` (`src/config/survey.ts`: câu "vì sao" thuộc Phần A, `recommend` bắt buộc khi gửi Phần B cuối game; server vẫn nhận phiếu bản `mvp-2026-12-09` và `mvp-2026-12-07` từ tab mở trước lúc cập nhật). Hai bộ phiếu: `end` (placement `demo_end`) và `exit` (bản rút gọn). Hai phần: A = câu `notify` (North Star, bắt buộc), B = khảo sát sau khi chơi (`nostalgia10` thang 1–10 bắt buộc khi gửi đủ hai phần; `recommend` thang 1–10 chỉ bộ `end`. Điểm `nostalgia` 1–5 sao của bản 07/12 giữ ở cột riêng, không gộp trung bình với thang 10). Body có thêm `stage` (`a` = chỉ Phần A, server bỏ mọi đáp án Phần B; `ab` = đủ hai phần) và `trigger` (`end` / `menu` / `return`; `demo_end` + `return` bị từ chối); cả hai được lưu trong doc `feedback`. Server bỏ mã câu lạ, câu không thuộc bộ phiếu, câu ẩn theo `show_if` (vd `pack` khi `pay_intent` = `free_only`); câu `contact` có mặt thì từ chối (Email/Zalo chỉ qua `/api/contact`). Câu mở hiện cho mọi người, chữ đi qua `cleanComment` (che SĐT/email). Giới hạn body 16 KB. Ghi phiếu và bước `survey_end`/`survey_exit` cùng transaction.
- **Định nghĩa cột M/N (`survey_end`/`survey_exit`) từ 07/12:** tính một lượt gửi dù chỉ có Phần A (stage `a`). Chủ dự án đã được báo; Phần A là câu North Star.
- `GET /api/stats`: khóa ở header `x-stats-key`, so sánh hằng thời gian, sai → 404. Chỉ trả `StatsResponse`. Nhớ 10 phút; hơn 1.500 document `people` thì nhớ 3 giờ. `?start=YYYY-MM-DD` chỉ nhận ở môi trường test.
- `GET /api/stats?view=survey` (cùng khóa, không nhớ đệm): mỗi phiếu khảo sát (bỏ phiếu nội bộ) một dòng; chỉ ngày (không giờ), loại phiếu, nguồn mở (`trigger`), `stage`, loại người chơi, bản câu hỏi, đáp án và mã phiếu. `aid` chỉ có với người đồng ý nghiên cứu, là mã giả danh dùng để nối với tab "Danh sách người chơi"; Email/Zalo và tên đăng nhập không xuất hiện. Ba phiếu `page1`, `exit`, `demo_end` có `attempt_id` riêng; `exit`/`demo_end` mang đáp án Trang 1 lưu `page1_attempt_id` để đối soát. Các cột câu trả lời, đối soát U–W và tổng hợp Y–AC giữ nguyên; trường liên kết nối thêm AD–AG. Apps Script ghi vào tab tùy chọn "Khảo sát" (tối đa 2000 phiếu). Hướng dẫn và lưu ý cập nhật Apps Script: `docs/HUONG_DAN_LUU_VA_MO_DU_LIEU.md`.
- `GET /api/stats?view=survey_unique` (cùng khóa, không nhớ đệm): bảng số người unique, bỏ `internal` và ngoài kỳ; tách `exit`/`demo_end` trước 11/12, Phần A tại `page1`, Phần B tại `demo_end`, phần giao A+B, A-only, B-only/exit từ 11/12, và tổng toàn kỳ. Nối bằng `aid`, `attempt_id`, `page1_attempt_id`; nếu `carried` thiếu ID gốc nhưng chỉ có một ứng viên Trang 1 thì nối với ứng viên đó, nếu có nhiều ứng viên thì không đoán. Các nhóm phân loại có thể giao nhau; chỉ dòng tổng theo giai đoạn/toàn kỳ là đã loại trùng. `contacts` (Email/Zalo) không phải phiếu feedback và không được cộng vào bảng; contacts-only không nối được an toàn với feedback ẩn danh.
- `GET /api/stats?view=survey` (cùng khóa, không nhớ đệm): mỗi phiếu khảo sát (bỏ phiếu nội bộ) một dòng; chỉ ngày (không giờ), loại phiếu, nguồn mở (`trigger`), `stage`, loại người chơi, bản câu hỏi, đáp án và mã phiếu. `aid` chỉ có với người đồng ý nghiên cứu, là mã giả danh dùng để nối với tab "Danh sách người chơi"; Email/Zalo và tên đăng nhập không xuất hiện. Ba phiếu `page1`, `exit`, `demo_end` có `attempt_id` riêng; `exit`/`demo_end` mang đáp án Trang 1 lưu `page1_attempt_id` để đối soát. Các cột câu trả lời, đối soát U–W và tổng hợp Y–AC giữ nguyên; trường liên kết nối thêm AD–AG. Apps Script ghi vào tab tùy chọn "Khảo sát" (tối đa 2000 phiếu). Hướng dẫn và lưu ý cập nhật Apps Script: `docs/HUONG_DAN_LUU_VA_MO_DU_LIEU.md`.
- `GET /api/stats?view=retention` (cùng khóa, không nhớ đệm): giữ chân D1/D7 theo ngày vào đầu. Nhóm tính: người `research` (tài khoản đồng ý nghiên cứu + khách đã tick), bỏ `internal` và `withdrawn`, có `first.enter` trong kỳ. Ngày 0 = `first.enter`; **quay lại** = ngày 0+N có `secs ≥ 60`; chỉ tính khi ngày 0+N đã tới (giờ VN). Tỉ lệ = quay lại ÷ đủ hạn. Không gồm khách không tick và tài khoản từ chối nghiên cứu (không có mã nối các lần chơi). Chỉ số gộp, không mã người. Tab tùy chọn "Giữ chân" trên Sheet.
- `GET /api/stats?view=players` (cùng khóa, không nhớ đệm): mỗi tài khoản (bỏ nội bộ) một dòng, có **tên đăng nhập** (chủ dự án duyệt 07/12/2026). Hành vi từng người và mã giả danh `aid` chỉ điền cho tài khoản **đồng ý nghiên cứu và chưa rút**; người từ chối/đã rút chỉ có tên, ngày tạo, trạng thái. Khách đồng ý nghiên cứu có mã giả danh và tên dạng `khach_xxxxxx`; khách không đồng ý không có dòng. Không có Email/Zalo hay mật khẩu. Apps Script ghi vào tab tùy chọn "Danh sách người chơi".
- **Khách đồng ý nghiên cứu (bản chữ `2026-12-07.2`):** màn "Trước khi chơi" có ô **tùy chọn, không tích sẵn** "theo dõi các bước mình chơi, gắn với một mã ngẫu nhiên". Tick thì bấm "Chơi trên thiết bị này" → `POST /api/auth {action:'guest', research:true}` → cookie ký `vku_g` (mã ngẫu nhiên + phiên bản đồng ý + giờ đồng ý; KHÔNG tạo tài khoản, KHÔNG ghi Firestore; `/api/progress` không nhận cookie này; `/api/contact` chỉ dùng nó để ghi bước `contact`, không lưu mã vào liên hệ). `/api/collect` và `/api/feedback` coi `who=guest` + cookie hợp lệ là `research` (event thô, `people/{mã}` kèm `consent`). Không tick, cookie sai/hết hạn → khách thường (chỉ số đếm). Dòng trên Sheet: `khach_` + 6 ký tự đầu của mã. Mã chỉ ở trình duyệt: đổi máy hoặc xóa dữ liệu trình duyệt là thành người mới. Rút đồng ý của khách: nhóm chưa có lệnh quản trị theo mã `khach_…` (xem PR).

**Cache `/api/stats`:** response mặc định vẫn được lưu trong Firestore theo TTL phía trên. Các snapshot `people`, `accounts`, `daily`, `feedback`, `contacts` được chia sẻ trong RAM tối đa 5 phút trên mỗi server instance giữa các view; request đồng thời trên cùng instance dùng chung một lần đọc. Bản cache `accounts`/`contacts` chỉ giữ các trường cần cho export, không giữ `hash`, `salt`, `aid`, `owner` hay `gday`. Instance mới có thể đọc lại dữ liệu. `x-stats-key` vẫn được kiểm tra trước cache và `Cache-Control: no-store` của API không đổi.

## 5. Định nghĩa cột "Dữ liệu tự động"
Bỏ mọi thứ `internal`. Ngày chưa tới (giờ VN) → mọi ô `null`. Ngày đã tới mà không có ai → 0 (riêng phút TB và `checkouts` theo ngày → `null`).

**Quần thể "đã vào game" (quyết định chủ dự án 06/12):** mọi cột người của ngày (D–N dưới đây), mọi dòng gói giá và khu vực đều tính trên **cùng một nhóm**: người `research` (đã có `first.enter` trong kỳ) + người `account` + người `guest` (bỏ `internal`). "Sign up" của Daily_Log (cột J) = người **vào game** (`first.enter`), kể cả khách; tài khoản tạo xong mà chưa vào game không tính vào đó (nằm ở `signup_n`).
Hệ quả cho tỷ lệ: trước bản 09/12 khách không để lại được Email/Zalo nên tử số của "Đăng ký nhận thông báo ÷ Sign up" chỉ có tài khoản; từ bản 09/12 gồm cả khách. Không so thẳng tỷ lệ trước và sau mốc này.

| Cột | Số |
|---|---|
| B, O, P, Q | `click_*` trong ngày (B = tổng 3 kênh) |
| C | `landing_u` (lần đầu trên máy đó, **trọn đời**, không phải số người khác nhau mỗi ngày) |
| D | người trong quần thể có `first.enter` = ngày đó |
| E–H | như D với `page1`…`page4` (`page4` = xong màn 4; chơi lại không tăng) |
| I | Σ giây ÷ số người chơi ÷ 60, làm tròn 1 số lẻ. `research`: đếm người có `secs[ngày] > 0`; `account`/`guest`: đếm `pd[ngày]`. Trung bình cả kỳ = trung bình các ngày đã có người chơi, bỏ ngày `null` |
| J / K | `price_view` / `pay_click` (người, không phải lượt) |
| L / M / N | `contact` / `survey_end` / `survey_exit` |
| R `signup_n` | tài khoản tạo mới trong ngày (server, trừ nội bộ) |
| S, T | `cta_n`, `cta_u`: lượt / lần đầu bấm "Chơi ngay" |
| U | `consent_u`: lần đầu tick đủ và bấm Tiếp tục |
| V | `guest_start_u`: lần đầu bấm Bỏ qua |
| W `landing_d` | số người khác nhau vào landing trong ngày VN (client gửi `day_first` một lần mỗi máy mỗi ngày). Dùng cho "Số người vào Landing Page (Distinct Visitor)" |
| X `checkouts` | luôn `null` theo ngày: `areas` chỉ lưu tổng cả kỳ, không tách theo ngày. Lượt bấm thanh toán cả kỳ xem `packs[].checkouts` |

**Chỉ tính những bước đạt trong kỳ 06–15/12**, và với người `research` chỉ người đã có `first.enter` (ở bất kỳ ngày nào trong kỳ); người `account`/`guest` đổi `tmp` mỗi lần chơi nên không đòi điều kiện này.

"Dữ liệu gói giá" (cùng quần thể, kể cả khách):
- `views` = `areas['price.topup'].n` (5 gói hiện chung một màn nên 5 dòng bằng nhau; **không cộng 5 dòng**). Số người thật: `viewers` ở cấp trên cùng của `StatsResponse` = người có `price_view` trong kỳ.
- `seconds` luôn `null`.
- `payers` = số người có `pay.Px` (n>0 với `research`, Σ`u` với người khác).
- `payers_contact` = cùng một người có `pay.Px` **và** để lại liên hệ trong kỳ (`research`: n>0 và `first.contact` trong kỳ; `account`/`guest`: `paid_contact` chứa gói đó; trước bản 09/12 khách luôn 0).
- `clicks` = Σ `pack.Px`.n = lượt **chọn gói** (chưa phải thanh toán).
- `checkouts` = Σ `pay.Px`.n = lượt bấm ô thanh toán (người bấm hai lần tính 2); `checkout_share` = `checkouts` ÷ Σ `checkouts` của 5 gói (làm tròn 3 số lẻ, `null` nếu chưa ai bấm).

"Dữ liệu khu vực": mỗi `AREA_DEFS` một dòng (cùng quần thể); `people`: `research` đếm 1 nếu n>0, `account`/`guest` cộng `u`. Thêm:
- Khu "Landing": `landing.visit` Vào landing (`clicks` = `landing_n`, `people` = Σ `landing_d`, tức người khác nhau mỗi ngày cộng các ngày) · `landing.cta` Bấm nút CTA · `landing.notice` Mở bảng thông báo · `landing.consent` Tick đủ và Tiếp tục · `landing.signup_open` Mở bảng Đăng ký/Bỏ qua trong game · `landing.signup` Tạo xong tài khoản · `landing.guest` Chọn chơi thử. `clicks` = `_n`, `people` = `_u`; riêng `landing.visit` (người = `landing_d`) và `landing.signup` (`clicks` = `people` = `signup_n`).
- Khu "Chơi không tài khoản" (phần tách riêng của chính quần thể trên): `guest.enter`, `guest.page1`…`guest.page4`, `guest.price_view`, `guest.pay_click`, `guest.survey_end`, `guest.survey_exit` (số người ở cả hai cột) · `guest.time` Thời gian chơi (giây).
Số khu vực chỉ cộng trong kỳ đo khi ở production (ngoài kỳ, `/api/collect` không cộng `areas`); môi trường test cộng luôn.

`sources` (cấp trên cùng): số người vào game trong kỳ theo nguồn chạm đầu `threads | story | banbe | direct`.

Luồng onboarding và bộ đếm: landing → `cta` (Chơi ngay) → `notice` (mở Giới thiệu + Nghị định 13/2023) → `consent` (tick đủ, Tiếp tục) → vào game, bảng Đăng ký/Bỏ qua → `signup_open` → Bỏ qua: `guest_start`; Tạo tài khoản: `signup_n` (server). Bước `enter` chỉ phát sau khi chọn. Kiểm bằng `tests/unit/metrics.fixture.test.ts` và `docs/AUDIT_TRACKING_MVP.md`.

## 6. Phía trình duyệt
- `Tracker` (`src/analytics/tracker.ts`) gom số đếm thành `TallyBucket`; mở bucket mới khi sang ngày VN. Gửi mỗi 120 giây, khi ẩn tab (beacon), và ngay khi có bước mới. Hàng đợi: `research` giữ ở `localStorage`; loại khác chỉ `sessionStorage`.
- Event thô (`track()`) chỉ xếp hàng khi `research`. Nhịp giờ chơi gộp vào `sec`, không gửi từng event.
- Giao diện chỉ gọi `measure` (`src/analytics/measure.ts`).
- Mỗi tài khoản một ô lưu riêng (`saveSuffix`), kể cả kho ảnh IndexedDB.
- `/?play=1` mà chưa chọn cách chơi → về landing. Ngoại lệ chỉ ở bản test: `navigator.webdriver` hoặc có tham số công cụ → tự vào như khách; `?gate=1` ép hiện landing.

## 7. Import ở phía server
Vercel Function chạy ESM của Node, không gộp file: mọi import **runtime** tương đối trong `api/`, `shared/` và trong file `src/` mà `api/` dùng phải có đuôi `.js`. `src/config/consent.ts`, `src/config/survey.ts` không import gì.
