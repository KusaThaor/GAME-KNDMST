# Kiểm toán đo lường MVP 06–15/12/2026: Sheet ↔ code

Ngày kiểm: 06/12/2026, nhánh `feat/mvp-landing-retro`. Đối chiếu từng cột của Google Sheet (Daily_Log, Metrics 10 days, Transaction_Log) với code đang chạy. File này **không** dùng số trong Sheet làm kỳ vọng (số trong Sheet là số giả); mọi con số ở mục 8 do `tests/unit/metrics.fixture.test.ts` sinh ra.
Định nghĩa gốc của từng số: `docs/MEASUREMENT_MVP.md` mục 5. Bảng đối chiếu cột Sheet ↔ trường API: `tools/sheets/README.md`.
Số dòng ghi theo trạng thái SAU các sửa của đợt này; file do người khác đang sửa (landing, `game.ts`, `ui/game`) có thể lệch vài dòng.

**Trạng thái:** `đo đúng` · `khác định nghĩa` (đo được nhưng không đúng nghĩa chữ trong Sheet, đã ghi rõ lệch ở đâu) · `thiếu tracking` · `nguồn ngoài` (không thể suy ra từ game) · `chưa xác minh` (code có, chưa thử trên Preview/thiết bị thật).

## 0. Quy ước đếm chung

- **Quần thể người** (quyết định chủ dự án 06/12): mọi cột người J..S, mọi dòng gói giá, mọi dòng khu vực tính trên **research (đã có `first.enter` trong kỳ) + account + guest**, bỏ `internal`. `stats.ts:30`.
- **Lượt** = số lần bấm/mở (cộng dồn). **Người** = mỗi người một lần trong cả kỳ, vào ngày đầu tiên đạt (`first[step]`, `people.ts:27`). Một cột "người" theo ngày = số người có `first[step]` đúng ngày đó, nên cộng 10 ngày ra số người của cả kỳ, không bị đếm hai lần.
- **Khóa đếm người:** `research` = mã tài khoản (server lấy từ cookie, chống lặp ở server). `account` (từ chối nghiên cứu) và `guest` = **cờ trong `localStorage` của thiết bị** (`vku.seen<suffix>`) + mã tạm `tmp` của tab (`sessionStorage`). Hệ quả: một người dùng hai thiết bị/hai trình duyệt, hoặc xóa dữ liệu trình duyệt, bị đếm hai lần; hai khách dùng chung một trình duyệt bị đếm một lần (khách chung `suffix` rỗng). Không có cách nối các thiết bị vì không có mã nhận dạng (đúng cam kết ẩn danh).
- **Cờ chỉ ghi sau ack (sửa 06/12):** `tracker.ts:135-147` (ghi), `tracker.ts:313` (sau 2xx), `tracker.ts:353` (sendBeacon lúc đóng tab). Trước đây cờ ghi ngay khi gọi `step()`, lô rớt (400/401/403/413, tràn hàng đợi, đóng tab khi mạng hỏng) thì bước mất vĩnh viễn. Còn lại: lô bị server trả 400/403/413 vẫn **bị bỏ** (cờ không ghi nên lần chơi sau gửi lại, nhưng lô đó mất). Rủi ro còn mở ở mục 7.
- **Ngày:** ngày VN theo giờ đã chỉnh lệch đồng hồ máy (`correctedMs`, kẹp 72 giờ). Ngoài 06–15/12 ở production, server **bỏ** bước và khu vực (`people.ts:15`).
- **Máy nhóm / nội bộ:** cookie `vku_t` (`/team`) và tài khoản nội bộ bị bỏ khỏi mọi số (`go.ts:56`, `go.ts:72`, `auth.ts:78`, `collect.ts:45`).

## 1. Thu hút (Daily_Log D:I)

| Cột | Hành vi cần đo | Event/trường thực tế | Điều kiện ghi | Lượt/người và khóa đếm | Nguồn lưu/API | Trạng thái | File:dòng |
|---|---|---|---|---|---|---|---|
| D Lượt xem Threads | Số lần bài Threads được hiển thị | Không có | Không | Không | Nhập tay từ Threads Insights | nguồn ngoài | không có code; `tools/sheets/README.md` (cột D/E/F/G/T nhập tay) |
| E Lượt giới thiệu bạn bè | Số lần link được chia sẻ/hiển thị | Không có (chỉ đếm **bấm** link `/banbe`, xem H) | Không | Không | Nhập tay | nguồn ngoài | như trên |
| F Số người xem story | Người xem story | Không có (chỉ đếm bấm link `/story`) | Không | Không | Nhập tay (Story Insights) | nguồn ngoài | như trên |
| G TỔNG IMPRESSION | = D+E+F | Công thức trong Sheet | Không | Không | Sheet | nguồn ngoài | impression không suy ra được từ lượt bấm: bấm ≪ xem |
| H Lượt bấm link | Bấm vào 1 trong 3 link theo dõi | `daily.click_threads/story/banbe` → `values[0]` (tổng), `values[13..15]` (từng kênh) | `GET /api/go?s=…`. Không đếm: HEAD, `Sec-Purpose: prefetch`, robot xem trước (Facebook, Zalo, Telegram…), máy nhóm | **Lượt** (không dedupe người): mỗi request một lượt, tải lại `/threads` hoặc bấm lại đều +1; `cache-control: no-store` nên trình duyệt không nuốt lượt | Firestore `daily` (`increment` nguyên tử); `/api/stats` | đo đúng (phạm vi: chỉ 3 link; link khác của bài/bio không tính) | `go.ts:22,56-60`; `stats.ts:43` |
| I Số người vào Landing (Distinct Visitor) | Người khác nhau mở landing trong ngày | `daily.landing_d` → `values[21]` (cột W) | Landing mount gọi `count('landing')` một lần mỗi lần tải trang; `day_first` = lần đầu của ngày VN trên máy này (cờ `vku.c.landing.<ngày>`). Không đếm khi chạy từ Màn hình chính (standalone/fullscreen/`src=homescreen`) hay `from=inapp`. POST `/api/go` **không lọc robot** (chỉ Origin) | **Trình duyệt-ngày**: reload trang = `landing_n` +1, `landing_d` không đổi; mở lại tab/đóng mở trình duyệt cùng ngày = không đổi (cờ ở localStorage); sang ngày VN khác = +1; ẩn danh/trình duyệt khác = +1; vào thẳng `/` (không qua link) vẫn +1 | Firestore `daily`; `/api/stats` | đo đúng (đơn vị trình duyệt, không phải người; chưa thử Preview) | `counters.ts:22,36-57`; `Landing.tsx:60`; `go.ts:74` |
| (phụ) `landing_u` | Lần đầu mở landing trên máy (trọn đời) | `daily.landing_u` → `values[1]` (cột C) | như trên, cờ `vku.c.landing` | Trình duyệt, trọn đời | như trên | khác định nghĩa nếu dùng cho I (đó là "người mới", không phải "người trong ngày"). **Dùng `landing_d` cho I** | `counters.ts:28-34,49` |

Đường đi của 1 lượt: bấm `/threads` → `GET /api/go` (+1 `click_threads`) → 302 `/?src=threads` → landing mount (+1 `landing_n`, `_u` nếu máy mới, `_d` nếu lần đầu hôm nay). Tải lại trang landing: chỉ `landing_n` +1. Vào `/?play=1` mà chưa chọn cách chơi bị đẩy về landing (`docs/MEASUREMENT_MVP.md` mục 6): đếm thêm `landing_n`, không thêm `_u/_d` nếu cùng máy cùng ngày. Hệ quả: `landing_n` thổi phồng bởi reload, vì vậy Sheet nên dùng `landing_d`, không dùng `landing_n`.

**Phạm vi CTR (H/G):** tử số H chỉ có 3 link theo dõi, còn mẫu số G = D+E+F do người nhập tay; D và E là lượt hiển thị, F là **người** xem story, nên mẫu số trộn lượt và người. Chấp nhận để so sánh theo ngày, không nên đọc tuyệt đối.

## 2. Sign up & tiến độ (Daily_Log J:N)

| Cột | Hành vi cần đo | Event/trường thực tế | Điều kiện ghi | Lượt/người và khóa đếm | Nguồn lưu/API | Trạng thái | File:dòng |
|---|---|---|---|---|---|---|---|
| J Số lượt sign up (User) | Người **vào game** (kể cả khách) sau khi chọn Đăng ký/Bỏ qua | `first.enter` → `values[2]` (cột D tab tự động) | `measure.step('enter')` chỉ chạy **sau** màn chọn (`await queue.wait('gate')`), nên đóng tab ở màn Nghị định hay màn chọn không tính. Tài khoản tạo xong rồi chưa vào game không tính (xem `signup_n`) | **Người**: research theo `aid` (server); account/guest theo cờ thiết bị. Tải lại game: không +1 | `people.first.enter`; `/api/collect` | đo đúng (theo quyết định 06/12: J gồm khách) | `game.ts:591-597`; `tracker.ts:196-205`; `stats.ts:30,43` |
| (phụ) tài khoản tạo mới | Lượt tạo tài khoản thành công | `daily.signup_n` → `values[16]` (cột R) | Server, sau `createAccount` thành công; trừ máy nhóm/nội bộ | **Lượt tạo** (mỗi tên một lần) | `daily.signup_n` | đo đúng | `auth.ts:78`; `memory.ts:19` |
| (phụ) CTA / notice / consent / signup_open / guest_start | Phễu trước khi vào game | `daily.cta_*`, `notice_*`, `consent_*`, `signup_open_*`, `guest_start_*` | POST `/api/go` mỗi lần bấm/mở; `first` theo cờ máy | Lượt (`_n`) và lần đầu trên máy (`_u`, trọn đời) | `daily` | đo đúng ở server (fixture); phía client chưa thử Preview | `go.ts:22-25,74`; `IntroConsentDialog.tsx:21,25`; `Landing.tsx:63`; `game.ts:312,591` |
| K, L, M | Xong Trang 1, 2, 3 | `first.page1/2/3` → `values[3..5]` | `bridge.ts`: sự kiện `day_completed` **không phải chơi lại** (`is_replay` false), `order` = vị trí của Ngày trong `releaseDays` (0..3) | **Người**, lần đầu. Chơi lại không +1 | `people.first.page*` | đo đúng | `bridge.ts:47-50`; `release.ts:12` (`d.g06.01`, `d.g07.01`, `d.g07.02`, `d.g07.03`) |
| N Người chơi tới màn 4 - cuối cùng | **Xong màn 4** (chốt: N = `page4`) | `first.page4` → `values[6]` | `day_completed` của `d.g07.03` lần đầu; replay loại | **Người**, lần đầu (fixture ca 4: gửi `page4` lần hai = 0 thay đổi) | `people.first.page4` | đo đúng theo định nghĩa "xong màn 4". Khác nếu đọc chữ "tới màn 4" là **bắt đầu** màn 4: bắt đầu màn 4 không có bước riêng (chỉ có event thô `page_started` của người research) | `bridge.ts:50`; `release.ts:12-13` |

Ghi chú tiến độ: bước tính theo **vị trí** Ngày trong thứ tự phát hành chứ không theo thứ tự người chơi hoàn thành; game đi tuyến tính nên hai thứ trùng nhau. `public_demo_completed` (xong màn kết sau Trang 4, `end_step_id: q_hub_pd_03.s01`) là sự kiện **khác** `page4` và **không** là cột nào của Sheet.

## 3. Thời gian chơi (O)

| Cột | Hành vi cần đo | Event/trường thực tế | Điều kiện ghi | Lượt/người và khóa đếm | Nguồn lưu/API | Trạng thái | File:dòng |
|---|---|---|---|---|---|---|---|
| O Thời gian chơi TB mỗi ngày (phút/User) | Phút chơi thật trung bình mỗi người chơi trong ngày | `secs[ngày]` (giây), `pd[ngày]` (cờ ngày có chơi) → `values[7]` | `active_heartbeat` cứ ~15 giây chơi thật: đang chơi, tab hiện, không pause/loading, không idle quá 60 giây. Gộp vào `bucket.sec`; `nd=1` lần đầu có giờ chơi trong ngày VN trên máy | Công thức ngày = Σ giây của quần thể ÷ số người chơi ÷ 60, làm tròn 1 số lẻ. **Người chơi** = research có `secs[ngày] > 0`; account/guest có `pd[ngày] = 1`. Ngày không ai chơi → `null` (ô trống, không phải 0). **Trung bình cả kỳ = trung bình các ngày đã có giá trị, bỏ ngày `null`** (không phải Σ giây ÷ Σ người, hai cách ra số khác nhau khi số người đổi theo ngày) | `people.secs/pd`; `/api/stats` | đo đúng. Nhẹ: phần dư dưới 15 giây cuối mỗi phiên không được phát (`heartbeat.ts:31`) nên thấp hơn thực tế vài giây mỗi phiên | `heartbeat.ts:5-33`; `tracker.ts:223-230`; `stats.ts:38-39,45`; `people.ts:41-42` |

Một người chơi qua 2 ngày VN có hai giá trị riêng; ngày giờ chơi tính theo bucket mở theo ngày VN (`tracker.ts:155-163`). Khách trên cùng trình duyệt dùng chung cờ `pd` nên chỉ người đầu tiên trong ngày được tính là "người chơi" cho mẫu số, trong khi giây của cả hai cùng vào tử số (sai lệch nhỏ, chỉ khi nhiều khách dùng chung máy).

## 4. Ý định mua & nhận tin (P:R) + Transaction_Log + gói giá

| Cột | Hành vi cần đo | Event/trường thực tế | Điều kiện ghi | Lượt/người và khóa đếm | Nguồn lưu/API | Trạng thái | File:dòng |
|---|---|---|---|---|---|---|---|
| P Người bấm xem giá/gói | Mở màn bảng giá | `first.price_view` → `values[8]`; khu `price.topup` (lượt mở + giây xem) | Vào tab "Nạp Tem" của Tiệm (`nav === 'topup'`) | **Người** (không phải lượt); mở lại tab không +1 | `people.first.price_view` | đo đúng | `ShopDemoPanel.tsx:110-114` |
| Q Người chọn vào ô thanh toán (Checkout Intent - G5) | Bấm nút thanh toán của một gói | `first.pay_click` → `values[9]`; khu `pay.P1..P5` (lượt) | Nút "thanh toán" chỉ hiện sau khi chọn gói; bấm ra `measure.area('pay.Px')` + `step('pay_click')`; đồng thời cộng Tem thử ngay (không có cổng thanh toán thật) | **Người** (cột Q) và **lượt** (`packs[].checkouts`): bấm 2 lần cùng gói = Q +1, checkouts +2 (fixture ca 6) | `people.first.pay_click`, `areas.pay.Px` | đo đúng | `ShopDemoPanel.tsx:339-350`; `game.ts:412-416` |
| (phụ) nút đóng | Đóng bảng giá | khu `price.topup.close` | Chạy khi **rời tab Nạp Tem** (đổi tab) hoặc đóng Tiệm, không chỉ bấm một nút "đóng" | Lượt | `areas` | khác định nghĩa nếu hiểu là "nút Đóng": số này = số lần thoát khỏi màn giá bằng mọi cách | `ShopDemoPanel.tsx:113` |
| (phụ) chọn gói | Bấm thẻ gói | khu `pack.P1..P5` | Click lên thẻ; bấm nút thanh toán dừng lan truyền nên **không** tính là chọn thêm | Lượt (`packs[].clicks`, nhãn "chọn gói") | `areas` | đo đúng | `ShopDemoPanel.tsx:326,345` |
| R Đăng ký nhận thông báo (Email/Zalo hợp lệ) = **North Star (tử số)** | Người để lại liên hệ hợp lệ, chọn "Báo mình khi game ra mắt" | `first.contact` → `values[10]`; `contacts/<HMAC>` (kind, value, aid, consent_version) | Phải thỏa **tất cả**: (1) tài khoản có cookie (khách không thấy form: `mode === 'account'`); (2) form chỉ hiện sau màn kết bản thử (`public_demo_done`); (3) tick ô đồng ý (`disabled={!agree}`); (4) Email/Zalo qua `normalizeEmail`/`normalizeZalo` ở client **và lại ở server** (`bad_contact`); (5) `agree === true` và `consent_version` khớp, nếu không 400; (6) ghi `contacts` + bước `contact` **cùng transaction**; (7) tối đa **3 liên hệ mỗi tài khoản** (quá → 400); (8) liên hệ trùng (cùng HMAC chuẩn hóa, kể cả hoa/thường, `+84`/`0`) → `duplicate: true`, không tạo thêm, người đó vẫn tính bước `contact` một lần | **Người**: `first.contact` chỉ ghi một lần. Gửi hai lần, hai liên hệ khác nhau, hai lần cùng liên hệ: R +1 một lần (fixture: ca "liên hệ gửi hai lần" = 0). Hai tài khoản dùng chung một liên hệ: `contacts` 1 bản nhưng cả hai người đều +1 R (R đếm người, không đếm liên hệ duy nhất) | `contacts`, `people.first.contact` | đo đúng; chỉ có cách tính "cộng dồn người", chưa có cột "liên hệ duy nhất" | `hubController.ts:256-257,281-291`; `ContactForm.tsx:36-43,74`; `contact.ts:31-49`; `shared/api.ts:34-43`; `contact.ts:13` |
| P/Q/R theo ngày | — | — | Ngày = ngày VN của lần đầu đạt bước (`first[step]`) | — | — | đo đúng | `stats.ts:34-48` |

### 4.1 "Gói giá" (tab Dữ liệu gói giá, mỗi gói một dòng)

| Trường | Ý nghĩa sau sửa | Nguồn | Trạng thái | File:dòng |
|---|---|---|---|---|
| `views` | Lượt mở màn giá. **5 gói dùng chung một màn nên 5 dòng bằng nhau: KHÔNG cộng 5 dòng.** Số người thật: `viewers` (cấp trên cùng) | `areas['price.topup'].n` | đo đúng (giữ cho khỏi vỡ Sheet; ghi chú không cộng) | `stats.ts:59,69` |
| `clicks` | Lượt **chọn gói** (nhãn mới "chọn gói"), chưa phải thanh toán | `areas['pack.Px'].n` | đo đúng | `stats.ts:65` |
| `payers` | Người bấm thanh toán gói đó | `areas['pay.Px']` (research n>0, người khác Σ`u`) | đo đúng | `stats.ts:54,61` |
| `checkouts` (mới) | **Lượt** bấm thanh toán gói đó | Σ `areas['pay.Px'].n` | đo đúng | `stats.ts:55,66` |
| `checkout_share` (mới) | `checkouts` ÷ Σ checkouts của 5 gói, 3 số lẻ; trống nếu chưa ai bấm | tính | đo đúng | `stats.ts:67` |
| `payers_contact` | Cùng một người **bấm thanh toán gói đó và để lại liên hệ trong kỳ** ("checkout kèm G3" = cùng người, không phải cùng phiên). Research: `n>0` và `first.contact` trong kỳ. Account: gói nằm trong `paid_contact` (danh sách gói đã bấm, gửi kèm lúc để lại liên hệ). Khách luôn 0 | `people` | đo đúng; nếu người account đóng tab giữa chừng thì `tmp` đổi, `paid_contact` vẫn đi theo document liên hệ | `stats.ts:62-64`; `contact.ts:35,43` |
| `seconds` | luôn trống (5 gói chung một màn, giây ghi ở `price.topup`) | — | thiếu tracking theo gói (chủ ý) | `stats.ts:60` |

Phạm vi gói giá = cùng quần thể J..S (gồm khách). Khách có thể bấm thanh toán nhưng không thể để lại liên hệ.

### 4.2 Transaction_Log: xuất được cột nào

Hiện **không có công cụ xuất Transaction_Log**. `npm run admin -- contacts` chỉ xuất bảng liên hệ (`tools/admin/README.md`). Khả năng theo cột:

| Cột | Có dữ liệu không | Cách lấy | Ghi chú |
|---|---|---|---|
| Log_ID | Không cần | tự sinh khi xuất | — |
| Ngày MVP / Ngày thực tế | Research: có. Account/khách: chỉ ngày của **bước đầu** (`first.pay_click`) và tổng theo ngày | research: `event_batches` (thời điểm nhận của server, `area_event` có `client_time`); khác: chỉ số tổng hợp | không có dòng giao dịch cho người không research |
| Player_ID | Research: mã tài khoản ngẫu nhiên (`aid`) trong `event_batches` | join `event_batches.aid` với `contacts.aid` | account/khách không có mã người: chỉ tổng hợp |
| Kênh đến (UTM Source) | Có, **theo người** (nguồn chạm đầu `people.src`, sửa 06/12), không theo giao dịch | `stats.sources` (tổng hợp); từng người: đọc `people.src` bằng công cụ admin (chưa có lệnh) | **phụ thuộc landing ghi `sessionStorage['vku.src']`** (việc của agent landing). Chưa ghi thì mọi người thành `direct` |
| Gói vật phẩm quan tâm | Research: có (`area_event` `pay.Px`). Khác: tổng theo gói (`packs[].payers`), và `paid_contact` nếu có để lại liên hệ | research: `event_batches`; khác: `packs[]` | — |
| Mức giá (VND) | **Không lưu lúc bấm** | join theo mã gói với `shared/packs.ts` (`PRICE_PACKS`) | giá cố định trong kỳ đo (không đổi giá) nên join an toàn |
| Kênh nhận thông báo (G3 Contact) | Có | `contacts.kind` (`email`/`zalo`); `contacts.aid` có cho **mọi** tài khoản | nối được với research qua `aid`; với account không research chỉ nối qua `paid_contact` (gói) |
| Hành vi ô thanh toán (G5 Checkout Intent) | Chỉ "bấm" (`pay.Px` n≥1) | như trên | **Không có trạng thái thanh toán**: nút cộng Tem thử ngay lập tức (`a.topupWallet`) nên không có chờ/thành công/thất bại |
| Trạng thái liên hệ (North Star G3) | Chỉ "đã để lại liên hệ" (có/không) | `contacts` + `first.contact` | "Đã liên hệ lại", "đã báo tin" là việc thủ công, không có trong code |

## 5. Khảo sát & phỏng vấn (S:T)

| Cột | Hành vi cần đo | Event/trường thực tế | Điều kiện ghi | Lượt/người và khóa đếm | Nguồn lưu/API | Trạng thái | File:dòng |
|---|---|---|---|---|---|---|---|
| S Số lượt khảo sát cuối game | Gửi khảo sát sau màn kết | `first.survey_end` → `values[11]`; `feedback/<attempt_id>` với `placement: demo_end` | **Chỉ sau khi server ghi thành công**: client gọi `submitted()` khi `ok === true`; server ghi phiếu và bước **cùng transaction**. `attempt_id` sinh khi mở form, gửi lại cùng `attempt_id` (bấm đúp) → `duplicate: true`, không đếm thêm (fixture) | **Người** (bước `first.survey_end` một lần/người), trong khi tên cột nói "lượt". Hai phiếu khác `attempt_id` của cùng một người = 2 document `feedback`, nhưng S chỉ +1 | `feedback`, `people.first.survey_end` | khác định nghĩa nhẹ (người, không phải lượt phiếu). Số phiếu = đếm `feedback` có `finished` | `FeedbackForm.tsx:15,54-58`; `feedback.ts:81-92`; `hubController.ts:260-264` |
| (phụ) khảo sát khi thoát | Gửi khảo sát khi thoát giữa chừng | `first.survey_exit` → `values[12]` (cột N tab tự động) | `placement: exit`. **Tách riêng, không cộng vào S** (fixture ca 8: survey_exit +1, survey_end 0) | Người | như trên | đo đúng; không có cột Daily_Log | `feedback.ts:84`; `game.ts:375-386` |
| T Số ca phỏng vấn sâu | Số buổi phỏng vấn đã làm | Không có | Không | Không | Nhóm ghi tay (nhật ký phỏng vấn nghiên cứu) | nguồn ngoài | — |

Tiền đề tỉ lệ S/N: người ở màn kết (`public_demo_done`) mới thấy khảo sát `demo_end`; N (`page4`) xảy ra trước đó, nên S ⊂ N về mặt thao tác.

## 6. Tỷ lệ (Metrics 10 days)

Mọi tỷ lệ nên tính trên **tổng cả kỳ** (Σ tử ÷ Σ mẫu), không tính trung bình tỉ lệ theo ngày. Lý do: bước tính vào ngày **đầu tiên** đạt, người vào game ngày 06 có thể xong màn 4 ngày 07, nên ở mức ngày tử số có thể lớn hơn mẫu số (>100%).

| Tỷ lệ | Tử ⊂ mẫu? | Khóa đếm | Ngày hay kỳ | Cách xử lý account/research/guest/internal | Chỗ chỉ đếm được theo thiết bị/phiên |
|---|---|---|---|---|---|
| CTR = H/G | Không ép được: H là lượt bấm của 3 link, G là impression nhập tay (D, E là lượt, F là người) | Lượt / lượt-người trộn | Cùng ngày | Link: bỏ robot và máy nhóm. Không phân loại người | Không có khóa người cho H |
| landing/click = I/H | **Không**: I gồm cả người vào thẳng (không qua link), H gồm bấm lặp; I có thể > H | I = trình duyệt-ngày; H = lượt | Ngày được, kỳ tốt hơn | Bỏ máy nhóm; POST landing không lọc robot nên I có thể dính trình duyệt không đầu | I theo cờ localStorage: trình duyệt ẩn danh/khác = +1 |
| Sign up/landing = J/I | **Không đảm bảo**: người vào game ngày sau không còn nằm trong I của ngày đó; khách quay lại game không qua landing | J người (cờ thiết bị); I trình duyệt-ngày | Kỳ | J gồm research + account + guest, bỏ internal | Cả hai là thiết bị, không phải người |
| Hoàn thành 4 màn = N/J | Trong cả kỳ **có** (xong màn 4 cần đã vào game, `page4` ⊂ `enter`); theo ngày không | Người | Kỳ | Cùng quần thể | account/guest: cờ thiết bị; một người hai máy = 2 |
| **North Star = R/J** | R ⊂ J về thao tác (phải có tài khoản đã vào game và xong bản thử). **R không thể có khách, J có khách** → tỷ lệ bị chặn trên bởi (số tài khoản vào game) ÷ J | R: người (research theo `aid`, account theo `tmp`); J: người | Kỳ | R chỉ account/research; J cả ba loại. **Đây là hai tổng trên cùng quần thể, không phải xác suất có điều kiện của khách** | Account không research: `tmp` đổi khi đóng tab giữa chừng (contact có thể rơi vào document `tmp` mới, vẫn đếm 1 người nhưng tách khỏi document đã `enter`) |
| Nhận tin sau màn 4 = R/N | Về thao tác ⊂ (form chỉ mở sau màn kết); N có khách, R không | Người | Kỳ | như trên | như trên |
| Khảo sát cuối game = S/N | ⊂ | Người | Kỳ | S, N cùng quần thể (cả khách) | khách khảo sát và N đều theo thiết bị |
| Xem giá = P/J | ⊂ (mở tab Nạp Tem sau khi vào game) | Người | Kỳ | Cùng quần thể | như trên |
| Checkout sau xem giá = Q/P | ⊂ (bấm thanh toán cần ở tab Nạp Tem) | Người | Kỳ | Cùng quần thể | như trên |

Điều kiện để các tỷ lệ "người" tin được: `enter` phát sau lựa chọn, cờ ghi sau ack (đã sửa). Tham số còn lệch:
- Người đã chơi bản **trước 06/12** trên production trên cùng thiết bị: server bỏ bước ngoài kỳ nhưng vẫn trả 2xx, nên **cờ đã được ghi** và người đó **không** được đếm `enter` trong kỳ khi quay lại (chỉ ảnh hưởng account/guest; research thì không). Xem rủi ro 3 ở mục 7.
- Một người trên hai thiết bị: đếm hai lần ở J, N, P, Q (không nối được).

## 7. Rủi ro còn mở

1. **Lô bị server bỏ** (400/403/413 từ `/api/collect`) vẫn mất (cờ không ghi nên lần sau gửi lại; nhưng trong phiên đó thì mất). Tần suất thấp (lỗi cấu trúc).
2. **Hai thiết bị = hai người** cho account không research và khách; **khách cùng trình duyệt = một người** (chung cờ). Không sửa được mà vẫn giữ ẩn danh.
3. **Cờ từ trước 06/12**: không ảnh hưởng production. `localStorage` tách theo tên miền; các bản playtest trước chạy trên Preview (`kndmst-git-dev-…vercel.app`), còn production chưa từng có game (main = trang trống), nên không thiết bị nào có sẵn cờ `vku.seen` trên tên miền production. Chỉ Preview còn cờ cũ (dữ liệu `test_*`, không vào số đo).
4. **Bộ đếm landing/cta/notice/consent/signup_open/guest_start là gửi-rồi-quên** (`postCounter`, `keepalive`), cờ `vku.c.*` ghi **trước** khi biết server nhận: nếu request rớt, `_u`/`_d` mất. Chỉ ảnh hưởng người mới/ngày mới, không sửa được an toàn mà không có ack.
5. **POST `/api/go` không lọc robot** (GET có). Trình duyệt không đầu chạy JS sẽ làm phồng `landing_*`.
6. **`src`**: đã nối xong. `src/landing/consentState.ts:18-20` ghi `sessionStorage['vku.src']` (`threads|story|banbe`, khác thì `direct`) khi bấm "Tiếp tục" ở màn Nghị định; chuyển trang tới `/?play=1` trong cùng tab nên khóa còn nguyên. Tracker tự gửi `direct` khi thiếu khóa.
7. **Số khảo sát là người, không phải phiếu**; số phiếu tính từ `feedback`.
8. **`checkouts` theo ngày để trống** (dữ liệu khu vực chỉ lưu tổng cả kỳ); chỉ có tổng cả kỳ ở tab gói giá.
9. **Chưa thử trên Preview/thiết bị thật** các phần client (counters landing, gate): chỉ có unit + fixture phía server và tracker.

## 8. Thay đổi code đợt này

- `shared/metrics.ts`: `Tally.src`, `SRC_IDS`/`isSrcId`, `validateTally` nhận `src` (4 giá trị), `StatsDay.values` 23 phần tử (tuple có tên), `StatsPack` thêm `checkouts`/`checkout_share`, `StatsResponse` thêm `viewers`, `sources`.
- `api/_lib/store.ts`: `PersonDoc.src`. `api/_lib/people.ts`: `applyTally` ghi `src` khi còn trống.
- `api/_lib/stats.ts`: quần thể research+account+guest cho mọi cột; 7 cột nối thêm (R..X); gói giá thêm `checkouts`, `checkout_share`; `viewers`; `sources`; hàng Landing `landing.visit`, `landing.consent`, `landing.signup_open`.
- `src/analytics/tracker.ts`: cờ chỉ ghi sau 2xx (hoặc sendBeacon nhận lô); sau tải lại, bước trong lô treo được xem như đã đếm; gửi `tally.src` từ `sessionStorage['vku.src']` (mặc định `direct`).
- `tools/sheets/Code.gs`: 23 giá trị ngày (B..X), 7 cột gói (D..J); `tools/sheets/README.md`: bảng đối chiếu cột.
- `docs/MEASUREMENT_MVP.md` mục 2, 3, 5.
- Tests: `tests/unit/metrics.fixture.test.ts` (mới), cập nhật `stats.test.ts`, `sheetsScript.test.ts`, `tracker.test.ts`.

## 9. Kết quả fixture (`tests/unit/metrics.fixture.test.ts`)

Mỗi ca: chụp `/api/stats` + document `daily` trước/sau qua **toàn bộ handler** (auth, collect, go, contact, feedback, stats) trên `memoryStore`, so bảng chênh lệch đầy đủ: cột nào đổi phải đổi **đúng** số ghi dưới đây, mọi cột còn lại (kể cả 7 cột nối thêm, mọi gói, `viewers`, `sources`, mọi dòng khu vực, mọi trường `daily`) phải bằng 0. Ký hiệu: `col.*` = cột "Dữ liệu tự động"; `area.*` = dòng khu vực (`clicks`/`people`).

| Ca | Tình huống | Cột đổi (số chênh) | Cột khác |
|---|---|---|---|
| 1 | Bấm CTA rồi bỏ | `landing_u` +1, `landing_d` +1, `cta_n` +1, `cta_u` +1; `daily.landing_n/_u/_d`, `cta_n/_u` +1; `area.landing.visit` (+1,+1), `area.landing.cta` (+1,+1) | 0: `enter`, `signup_n`, `consent_u`, `guest_start_u` |
| 2 | Tạo tài khoản, chưa vào game | `signup_n` +1; `daily.signup_n` +1; `area.landing.signup` (+1,+1) | 0: `enter` (J không tăng) |
| 3 | Khách xong màn 4 (enter, page1..4), nguồn threads | `enter`, `page1..page4` +1 mỗi cột; `sources.threads` +1; `area.guest.enter/page1..page4` (+1,+1) | 0: `price_view`, `pay_click`, `signup_n` |
| 4 | Replay màn 4 (`page4` thêm hai lần) | không đổi gì | 0 toàn bộ |
| 5 | Chọn gói P2, chưa checkout | `pack.P2.clicks` +1; `area.pack.P2` (+1,+1) | 0: `pay_click`, `checkouts`, `viewers`, `price_view` |
| 6 | Checkout hai lần gói P1 (n=2) | `pay_click` +1; `pack.P1.payers` +1; `pack.P1.checkouts` +2; `pack.P1.checkout_share` +1 (null→1); `area.pay.P1` (+2 lượt, +1 người); `area.guest.pay_click` (+1,+1) | 0: `pack.P1.clicks`, `payers_contact` |
| 7 | Checkout P1 và P3, rồi để lại liên hệ | `pay_click` +1; `contact` +1; `pack.P1/P3.payers` +1; `pack.P1/P3.checkouts` +1; `pack.P1/P3.payers_contact` +1; `checkout_share` P1 −0,25 (2/2 → 3/4), P3 +0,25; `area.pay.P1`, `area.pay.P3` (+1,+1) | 0: `survey_*`, `enter` |
| 8 | Khảo sát khi thoát | `survey_exit` +1; `area.guest.survey_exit` (+1,+1) | 0: `survey_end` |
| 9 | Bấm Chơi ngay, bỏ ở màn Nghị định | `landing_u/_d`, `cta_n/_u` +1; `daily.notice_n/_u` +1; `area.landing.visit/cta/notice` (+1,+1) | 0: `consent_u`, `enter`, `signup_n` |
| 10 | Tick xong, Bỏ qua, vào game như khách | `consent_u` +1, `guest_start_u` +1, `enter` +1; `sources.direct` +1; `daily.consent_*`, `signup_open_*`, `guest_start_*` +1; `area.landing.consent/signup_open/guest` (+1,+1); `area.guest.enter` (+1,+1) | 0: `signup_n` |
| 11 | Tick xong, Tạo tài khoản (research), vào game | `consent_u` +1, `signup_n` +1, `enter` +1; `sources.story` +1; `daily.consent_*`, `signup_open_*`, `signup_n` +1; `area.landing.consent/signup_open/signup` (+1,+1) | 0: `guest_start_u`, mọi `area.guest.*` |
| + | Liên hệ gửi hai lần (cả viết hoa khác) | lần hai: `duplicate: true`, không đổi gì; chỉ 1 document `contacts` | 0 toàn bộ |
| + | Khảo sát gửi hai lần cùng `attempt_id` | lần một `survey_end` +1; lần hai `duplicate: true`, 0 thay đổi; 1 document `feedback` | — |
| + | Gửi lại cùng `batch_id` | 0 thay đổi | — |

Kết quả chạy: `Tests 14 passed (14)` cho file fixture. Toàn bộ `npx vitest run --pool=vmThreads`: 1249 đạt, 4 bỏ qua, 2 hết giờ 5 giây dưới tải (`tests/unit/world/extras.test.ts` sân sau, `tests/unit/backgroundNpcs.test.ts`); chạy riêng hai file đó: 42/42 đạt. `npx tsc --noEmit`: sạch. Bảng đầy đủ in bằng `console.table` khi chạy `npx vitest run --pool=vmThreads tests/unit/metrics.fixture.test.ts --silent=false --reporter=verbose`.

Quan sát từ fixture (đáng ghi): ca 5 và 6 dùng khách **không có `enter`** nên tăng gói giá mà không tăng J. Trong game thật `enter` luôn phát trước khi mở Tiệm, nhưng server không ép thứ tự đó. Nếu lô `enter` bị rớt mà lô `pay_click` đi qua thì Q có thể lệch khỏi J (cùng quần thể `signed` đã gộp mọi khách).
