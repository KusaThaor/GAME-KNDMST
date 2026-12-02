# Prompt giao Claude Code — Mobile v2: sửa P0/P1 → quy chuẩn → gộp → full E2E (02/12/2026)

**Cách dùng (chủ dự án):**
1. Các quyết định đã điền theo câu trả lời 02/12. Quy chuẩn v2 + icon app đã có sẵn trên `dev` — không cần gửi kèm file.
2. Copy **toàn bộ** khối prompt (từ `BẮT ĐẦU PROMPT` tới `HẾT PROMPT`) dán vào **một** phiên Claude Code mới (Opus hoặc Sonnet trở lên), chạy trên **laptop** (E2E trên máy có card đồ họa nhanh hơn máy cloud nhiều).
3. Agent sẽ tự dừng ở 2 chỗ chờ bạn: (a) sau khi gộp xong nhánh tổng hợp + test, trước khi đẩy vào `dev`; (b) khi gặp lỗi game thật không thuộc phạm vi.

---

````
===== BẮT ĐẦU PROMPT =====

Bạn là dev cho web game "Vùng Ký Ức" (repo KusaThaor/GAME-KNDMST). Stack: Vite + TypeScript + Preact + Three.js.
Trả lời tiếng Việt, ngắn, dễ hiểu. Đọc `CLAUDE.md` ở gốc repo trước khi làm. Đọc `docs/MOBILE_GUIDELINES.md`.

## MỤC TIÊU
Làm cho bản chơi trên ĐIỆN THOẠI CẦM NGANG ổn định, rồi gộp sạch vào `dev`, theo thứ tự:
1) Tạo nhánh tổng hợp, gộp các nhánh mobile + máy ảnh.
2) Sửa các mục P0 (bắt buộc) và P1 đã duyệt.
3) Đối chiếu với `docs/MOBILE_GUIDELINES.md` v2 (đã có trên `dev`).
4) Chạy toàn bộ kiểm tra (tsc, unit, validate, build production, FULL Playwright).
5) DỪNG, báo cáo. Chỉ gộp vào `dev` khi chủ dự án trả lời "gộp".

## QUYẾT ĐỊNH ĐÃ CHỐT (chủ dự án chốt 02/12)
- Q1 Gộp nhánh máy ảnh `feature/camera-album-revamp` vào đợt này: CÓ.
- Q2 Làm manifest + thẻ "Thêm vào Màn hình chính" cho iPhone: CÓ. Icon app = ảnh mặt nhân vật, ĐÃ CÓ SẴN trên `dev`: `public/icons/apple-touch-icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` (gốc: `docs/assets/app-icon-source.png`). KHÔNG vẽ icon khác.
- Q3 Khóa ngang Android: `'landscape'` — được lật 180° (ngang trái ↔ ngang phải) nhưng BẮT BUỘC ngang. Áp cho cả máy tính bảng.
- Q4 Icon nút trên điện thoại: Album = 🖼️, Sổ tay = 📔.
- Q5 Chữ nhắc phím: CHỈ đổi trên điện thoại/cảm ứng. Laptop/máy tính GIỮ NGUYÊN mọi gợi ý phím, chữ y như hiện tại (test đối chứng bắt buộc).
- Q7 Lỗi "máy ảnh bắt quay dọc": nhánh máy ảnh được thiết kế và test với điện thoại nhỏ CHỈ ở dọc (360×640, `tests/e2e/photo_mode.spec.ts` mảng `DEVICES`). Sửa ở Phase 5: mọi cỡ cảm ứng dùng NGANG; cỡ dọc chỉ để kiểm màn nhắc xoay.
- Q8 P1 làm trong đợt này: P1-a mở khóa âm thanh + tắt tiếng khi ẩn tab; P1-b bàn phím ảo không che ô nhập (tên, AloNhau, form góp ý) + chữ ô nhập ≥ 16 px; P1-c giới hạn độ nét 3D điện thoại 1,5 + bóng 1024; P1-d máy ảnh khung ngắm lớn hơn (Phase 5).
- Bộ cỡ màn test chuẩn: xem `docs/MOBILE_GUIDELINES.md` mục 6 (ngang 640×360, 667×375, 844×390, 932×430, 1180×820 + 667×320, 800×300, 844×340; dọc chỉ để kiểm màn nhắc xoay).

## QUY TẮC BẮT BUỘC
- KHÔNG đụng `main`. KHÔNG force-push. KHÔNG rebase nhánh đã đẩy. KHÔNG `git reset --hard` / xóa nhánh của người khác.
- Không checkout trong thư mục đang có thay đổi chưa commit của người khác: dùng `git worktree add` một thư mục mới.
- KHÔNG đổi/xóa bất kỳ `data-act`, `data-testid` đang có. KHÔNG tự viết thoại/cốt truyện mới.
- Không thêm thư viện. Giữ phong cách: nền giấy #f6efe1, mực #3a2c26, nhấn #f2b53a, viền mực, bo góc.
- Luật CSS cho điện thoại đặt trong `@media (max-height: 500px) and (orientation: landscape)` và/hoặc `[data-device="touch"]`; laptop KHÔNG được đổi.
- KHÔNG làm yếu test (nới ngưỡng, xóa kiểm tra, thêm `skip`) để cho xanh. Đổi điều kiện kiểm thì phải nói rõ vì sao.
- KHÔNG báo "đạt" cho thứ chưa chạy. Ghi rõ đã chạy gì, kết quả thật.
- Commit nhỏ, mỗi Phase ≥ 1 commit, message tiếng Việt không dấu như lịch sử repo.

## BƯỚC 0 — Chuẩn bị
```
git fetch origin
git worktree add ../gk-mobile-v2 -b integrate/mobile-v2 origin/dev
cd ../gk-mobile-v2 && npm ci
```
Ghi lại mốc trước khi làm (chạy thật trên `origin/dev`, ghi kết quả vào báo cáo):
`npx tsc --noEmit` · `npm test` · `npx playwright test tests/e2e/world.spec.ts tests/e2e/checklist.spec.ts tests/e2e/hub.spec.ts --workers=1`
(Đã biết đỏ sẵn trên dev: world 11b, 11c; checklist.spec.ts:17; hub.spec.ts:62.)

## BƯỚC 1 — Gộp nhánh vào `integrate/mobile-v2` (theo đúng thứ tự)
1. `git merge --no-ff origin/feat/mobile-landscape-pack` — gói A–D (màn xoay, toàn màn, HUD ngang, 3 bảng). Không gộp riêng 4 nhánh A–D (đã nằm trong pack).
2. Nếu `origin/fix/e2e-baseline-red` TỒN TẠI: `git merge --no-ff origin/fix/e2e-baseline-red`. Không có thì bỏ qua, ghi vào báo cáo.
3. `git merge --no-ff origin/feature/camera-album-revamp` (theo Q1).
   - Xung đột đã biết: `src/ui/game/GameUi.tsx` phần import → giữ CẢ HAI (`RotateGate` và `PhotoReviewModal`, `ViewfinderHUD`). `<RotateGate />` phải là phần tử CUỐI trong `.g-ui`.
   - `src/styles.css`: hai nhánh cùng nối khối CSS vào cuối file. Kiểm thứ tự: các khối "ĐIỆN THOẠI NGANG" của pack phải nằm SAU khối `.g-cam-*` của nhánh máy ảnh.
   - KHÔNG dùng `-X ours` / `-X theirs`.
4. Chạy ngay: `npx tsc --noEmit`, `npm test` (mốc ghép thử trên máy cloud 02/12: tsc đạt, 861 đạt / 2 bỏ qua),
   `npx playwright test tests/e2e/mobile_landscape_hud.spec.ts --workers=1` → ĐÃ BIẾT sẽ đỏ vì nút `album-open` thiếu aria-label (sửa ở Phase 3).

## BƯỚC 2 — Sửa (mỗi Phase 1 commit trở lên)

### Phase 1 (P0) — Khóa ngang & đổi cỡ ổn định
File: `src/game/fullscreen.ts`, `src/config/mobile.ts` (mới), `src/render/stage.ts`, `src/game/view.ts`, `src/ui/game/overlays/RotateGate.tsx`, `tests/unit/fullscreen.test.ts`.
- LỖI HIỆN TẠI: `fullscreenchange` → hễ thoát toàn màn là `setOptOut(true)` vào localStorage VĨNH VIỄN (kể cả do chuyển app / khóa màn) → không bao giờ tự vào lại, khóa ngang mất.
- Sửa: chỉ opt-out khi người chơi chủ động thoát lúc `document.visibilityState === 'visible'` và không trong ~1 s sau khi trang vừa hiện lại; lưu bằng `sessionStorage` (bọc try/catch). Bỏ đọc/ghi localStorage cũ (khóa `vku.fs.optout`: đọc một lần để xóa).
- `visibilitychange` → visible, đang không toàn màn, chưa opt-out → gắn lại listener "lần `pointerup` cảm ứng kế tiếp sẽ bật toàn màn".
- Sau MỌI lần vào toàn màn (kể cả nút ⛶): gọi `screen.orientation.lock(ORIENTATION_LOCK)`; `ORIENTATION_LOCK` lấy từ `src/config/mobile.ts` (giá trị theo Q3; `'current'` = khóa `screen.orientation.type` hiện tại nếu đang ngang). Bọc try/catch + `.catch(() => {})`.
- Đổi cỡ: thay `window.resize` trong `stage.ts` / `view.ts` bằng một hàm `onViewportChange` dùng `ResizeObserver` (khung game) + `visualViewport.resize` + `orientationchange`, gộp bằng `requestAnimationFrame` (1 lần/khung), đọc `clientWidth/clientHeight` lúc chạy.
- RotateGate: đổi trạng thái sau khi kích thước đứng yên 150 ms (chỉ khi đang chuyển sang hiện; ẩn thì ẩn ngay).
- KHÔNG làm mẹo xoay cả trang bằng CSS cho iPhone.
Test: unit cho 3 tình huống (ẩn trang → không opt-out; thoát khi hiện → opt-out trong phiên; quay lại + chạm → requestFullscreen + lock). E2E mới `tests/e2e/mobile_orientation_resize.spec.ts`: 844×390 → 390×844 → 844×390 bằng `setViewportSize` (context `hasTouch`, `isMobile`, `?rotategate=1`): canvas khớp kích thước khung trong ≤ 2 khung hình; gate đúng; tiến trình (`window.__game` state) giữ nguyên.

### Phase 2 (P0 theo Q2) — iPhone: web app trên Màn hình chính
- `public/manifest.webmanifest`: name/short_name "Vùng Ký Ức", `start_url` "/?play=1&src=homescreen", `display` "fullscreen", `display_override` ["fullscreen","standalone"], `orientation` "landscape", `background_color` "#f6efe1", `theme_color` "#3a2c26", icons: `/icons/icon-192.png` (192, purpose any), `/icons/icon-512.png` (512, any), `/icons/icon-512-maskable.png` (512, maskable) — các file này ĐÃ CÓ, chỉ trỏ tới.
- `index.html`: `<link rel="manifest">`, `<meta name="mobile-web-app-capable" content="yes">`, `<meta name="apple-mobile-web-app-capable" content="yes">`, `apple-mobile-web-app-status-bar-style` = `black-translucent`, `apple-mobile-web-app-title` = "Vùng Ký Ức", `<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">`. Giữ `viewport-fit=cover`.
- KHÔNG làm service worker.
- Thẻ "Thêm vào Màn hình chính" (`src/ui/game/overlays/AddToHomeCard.tsx`, `data-testid="a2hs-card"`): chỉ hiện khi iOS/iPadOS Safari (`/iPhone|iPad|iPod/` hoặc `Macintosh` + `maxTouchPoints > 1`), KHÔNG đang chạy web app (`navigator.standalone !== true` và không khớp `(display-mode: standalone)`/`(display-mode: fullscreen)`), không `navigator.webdriver` (ép bật `?a2hs=1`). Hiện **sau** hỏi đồng ý và **trước** nhập tên (lý do: web app trên iPhone có bộ nhớ riêng, tiến trình trong Safari không theo sang). 3 bước chữ + icon nét mực: "Bấm Chia sẻ ⎋ → Thêm vào Màn hình chính → Mở Vùng Ký Ức từ icon để chơi toàn màn hình". Nút "Chơi luôn trong Safari" (nhớ bằng localStorage, bọc try/catch). Thêm mục "Chơi toàn màn hình trên iPhone" trong Menu mở lại thẻ này. Chữ giao diện mới gom vào `src/config/mobile.ts`.
- Bố cục phải vừa vùng thật có thanh Safari (667×320, 844×340).
- Analytics: KHÔNG thêm event mới. `src=homescreen` chỉ nằm trên URL.
Test: `tests/e2e/a2hs_card.spec.ts` — UA iPhone + `?a2hs=1` → thấy thẻ, bấm "Chơi luôn" → mất, tải lại không hiện; laptop / Android UA → không hiện.

### Phase 3 (P0) — HUD & nút nhiệm vụ gọn
Chuẩn (màn cao ≤ 500, cảm ứng, đang tự do đi lại): dải trên ≤ 52 px; mọi thứ cố định trên màn (không tính nút tròn, nút ✋, Chụp) che ≤ 20% diện tích; vùng chạm ≥ 44×44.
- Nút `album-open` (từ nhánh máy ảnh) trong `HudBar.tsx`: theo kiểu các nút khác của pack — chữ bọc `<span class="g-btn-label">`, `{...named('Album', 'Album kỷ niệm')}`; icon trên điện thoại theo Q4 (CSS `::before` hoặc đổi emoji trong nút). Sổ tay và Album KHÔNG trùng icon.
- Hàng nút trong Ngày ở 667 px: nếu ô mục tiêu còn < 180 px → mục tiêu xuống hàng 2 ngay dưới hàng nút (cao 32 px) thay vì ép.
- Thẻ hướng dẫn `KeyHintCard` (màn thấp, cảm ứng): dải 1 dòng dưới dải trên, rộng ≤ 60%, cao ≤ 64 px, chữ 13–14 px, thanh tiến trình 4 px, bỏ đệm trên 22–27 px.
- Bảng việc nhỏ `ChecklistCard` (màn thấp, cảm ứng): thu gọn = viên "📋 {title} {done}/{total}" cao hình 32 px, vùng chạm 44 px; mở ra rộng ≤ 200 px, cao ≤ 40% màn, chữ 12 px; tự thu khi có thoại / máy ảnh / bảng mở.
- `ChoiceBox` trên cảm ứng: các lựa chọn xếp ngang, mỗi nút cao ≥ 44 px.
Test: cập nhật `tests/e2e/mobile_landscape_hud.spec.ts` (thêm `album-open`, đủ bộ cỡ ngang chuẩn). Thêm `tests/e2e/mobile_hud_density.spec.ts`: ở đủ bộ cỡ ngang chuẩn (640×360, 667×320, 800×300, 844×340, 667×375, 844×390, 932×430, 1180×820) — Phòng 2026, trong Ngày, có thẻ hướng dẫn, có bảng việc mở → dải trên ≤ 52 px; tổng diện tích (hợp các hình chữ nhật, không cộng trùng) các phần tử HUD cố định ≤ 20% màn; mọi nút ≥ 44×44.

### Phase 4 (P0) — Không còn gợi ý phím trên cảm ứng
- Tạo `src/ui/game/Kbd.tsx`: `<Kbd>` đọc device từ store, trả `null` khi `touch`. Thay MỌI `<kbd>` trong `src/ui/game/**` (HudBar, ChoiceBox, MinigameFrame, BookModal, MenuModal, BoxPanel, PhotoOverlay, KeyHintCard…).
- `TouchControls.tsx` `TouchInteract`: thay `<b>E</b>` bằng icon bàn tay ✋ (SVG nét mực, cùng cỡ ô vàng 52 px), `aria-label` = nhãn hành động. Giữ `data-act="interact"`.
- Token theo máy trong `fmt()` (tìm hàm `fmt` ở `src/game/game.ts`): `{act:interact}` → bàn phím "nhấn E" / cảm ứng "chạm nút ✋"; `{act:close}` → "Esc" / "nút Đóng"; `{act:photo}` → "phím C" / "nút Chụp". Thay đúng cụm nhắc phím, GIỮ NGUYÊN phần chữ còn lại, ở:
  `src/content/hub.ts:59` ("nhấn E"), `src/config/checklist.ts:44` ("phím C hoặc nút máy ảnh" → "{act:photo}"), `src/config/hubRoom.ts:110` ("Esc để đóng hộp"), và mọi chỗ khác tìm được bằng:
  `grep -rn "Nhấn \|nhấn \|\[E\]\|WASD\|Space\|phím \|Esc\b\|Enter\b\|Shift" src/ui src/content src/config src/game --include=*.ts --include=*.tsx`
  Nếu validator nội dung chặn token → hỏi, đừng tắt validator.
- Minigame: tách hướng dẫn thành bản bàn phím / bản cảm ứng (hoặc bỏ dòng bắt đầu "Bàn phím:" trên cảm ứng) cho: `mg_lineup`, `mg_rules`, `mg_base_build`, `mg_cipher`, `mg_boat`, `mg_wipe_board`, `mg_footbag`, `mg_fold_boat` (kể cả chữ vẽ lên canvas ở `mg_fold_boat.ts` ~dòng 496, 502, 513). Bản cảm ứng chỉ mô tả chạm/kéo; không viết lại luật chơi.
- `BookModal.tsx`: trên cảm ứng ẩn `kbd` và câu "Dùng phím ← / → hoặc A / D" → "Chạm mũi tên hoặc vuốt để lật trang".
- `MenuModal.tsx`: dòng "Nhìn tự do bằng touchpad" không render trên cảm ứng.
- `HudBar.tsx`: ô `hud-prompt` không render trên cảm ứng ở mọi chế độ.
Test mới `tests/e2e/mobile_no_keyboard_hints.spec.ts` (844×390 cảm ứng): Phòng 2026 có mục tiêu, Hộp Kỷ Vật mở, trong Ngày đứng gần vật (có nút ✋), thoại có lựa chọn (dùng `?day=&step=` có sẵn), 1 minigame (vd. `mg_footbag`), Sổ tay / sách hồ sơ, Menu, máy ảnh mở. Mỗi chỗ: 0 phần tử `kbd` đang hiện; `document.body.innerText` của phần đang hiện không khớp `/\b(WASD|Shift|Space|Esc|Enter)\b|phím|nhấn E|\[E\]/i`; nút `[data-act="interact"]` không chứa chữ "E" đứng riêng. Thêm 1 ca đối chứng laptop 1366×768: vẫn thấy `kbd` E/WASD như cũ.

### Phase 5 (P1-d) — Máy ảnh & Album giữ ngang, khung ngắm lớn hơn
- `src/game/runtime/photoModeController.ts` `frameSize()` khi ngang: lề x = max(cột trái, cột phải) với cột trái ≤ 128 px, cột phải ≤ 104 px (cộng safe-area), lề y = 12 px. Cập nhật unit test tương ứng.
- `ViewfinderHUD.tsx` + CSS `.g-cam-*` (chỉ trong `@media (orientation: landscape) and (max-height: 520px)`): cột trái = ✕, Cầm tay/Chân máy, (Qua ống kính/Nhìn quanh, Xoay người khi Chân máy), dock tỉ lệ/màu/(dáng/giờ) xếp dọc; cột phải = trạng thái (pin/tỉ lệ/zoom), ＋, nút Chụp 72 px ở giữa cạnh phải, －, Album (🖼️ n/10) góc dưới. Không hàng trên riêng. Dải chọn bật ra ngang, đè mép trái khung. Nút tròn chỉ hiện ở Chân máy, mờ 60%.
- Màn xem lại (`PhotoReviewModal`) và Album "Khoảnh khắc tự do": vừa 667×320 (nút Lưu + 4 nút phụ, nút lật trang, Đóng, Thêm ghi chú đều thấy không cuộn).
- Không tính năng nào yêu cầu xoay dọc. Các luật CSS `@media (orientation: portrait)` của máy ảnh/Album giữ lại cho cửa sổ máy tính hẹp, nhưng KHÔNG được là đường duy nhất để thấy đủ nút.
- **Sửa bộ cỡ test (gốc lỗi Q7):** trong `tests/e2e/photo_mode.spec.ts` mảng `DEVICES`: bỏ `phone-small` 360×640 dọc, `phone-portrait` 390×844, `tablet` 820×1180 khỏi các ca máy ảnh/Album; thay bằng NGANG `phone-small` 640×360, `phone-safari` 667×320, `phone-landscape` 844×390, `phone-max` 932×430, `tablet` 1180×820 (đều `hasTouch` + `isMobile`); giữ `desktop` 1280×720 và `desktop-fhd`. Thêm 1 ca: 390×844 dọc + `?rotategate=1` → thấy `rotate-gate`, xoay sang 844×390 → máy ảnh mở được, khung đúng.
Test: `tests/e2e/photo_mode.spec.ts` (bộ cỡ mới) + mới `tests/e2e/mobile_camera_landscape.spec.ts` ở các cỡ ngang trên: khung 4:3 ≥ 45% diện tích màn (≥ 50% ở 844×390); không nút nào đè khung / đè nhau; mọi nút ≥ 44×44; chụp → xem lại → lưu → mở Album → thấy ảnh, tất cả không xoay máy. Chụp ảnh màn hình từng cỡ vào `shots/debug/photo/` và XEM bằng mắt trước khi báo xong.

### Phase 6 (P1-a, P1-b, P1-c)
- P1-a `src/game/sfx.ts`: `unlockAudio()` gắn 1 lần vào `pointerdown`/`touchend`/`keydown` đầu (capture): tạo/resume AudioContext + phát bộ đệm im lặng, rồi gỡ listener. Tiếng mưa chỉ bật sau khi đã mở khóa. `visibilitychange`: ẩn → `ctx.suspend()`, hiện → `ctx.resume()` (lỗi thì chờ lần chạm kế).
- P1-b: khi `input`/`textarea` focus trên cảm ứng và `visualViewport.height < innerHeight - 80` → thêm class đẩy thẻ/bảng chứa ô lên (translateY theo phần bị che) + `scrollIntoView({ block: 'nearest' })`; áp cho `ProfileCard`, `PhonePanel`, `FeedbackForm`. Mọi ô nhập trên cảm ứng chữ ≥ 16 px (sửa `.g-phone-input-row input` 14 → 16). Bỏ `autoFocus` ô tên khi cảm ứng.
- P1-c `src/render/stage.ts`: điện thoại (`(pointer: coarse) and (hover: none)`) → `setPixelRatio(min(dpr, 1.5))`, bóng mặt trời 1024; laptop giữ nguyên. Số để trong `src/config/mobile.ts`. Ép bằng `?quality=mobile|desktop` (chỉ bản test).
Test: unit cho `unlockAudio` (giả AudioContext); e2e 844×390: `renderer.getPixelRatio() ≤ 1.5`; laptop 1366×768 vẫn = min(dpr, 2).

## BƯỚC 3 — Quy chuẩn
- `docs/MOBILE_GUIDELINES.md` v2 và dòng mới trong `CLAUDE.md` ĐÃ CÓ trên `dev` (chủ dự án đẩy 02/12). KHÔNG sửa nội dung quy chuẩn. Chỉ khi phát hiện quy chuẩn mâu thuẫn với code/đã chốt → ghi vào "Cần chủ dự án duyệt".
- Đối chiếu toàn bộ thay đổi của bạn với mục 1–5 và chạy checklist mục 6 của quy chuẩn.

## BƯỚC 4 — Kiểm tra toàn bộ (chạy thật, ghi kết quả thật)
```
npx tsc --noEmit
npm test
npm run validate:world
VERCEL_ENV=production npm run build
npx playwright test --workers=1          # TOÀN BỘ, ~30–45 phút
```
- Ca đỏ: chạy lại riêng ca đó `--workers=1` 2 lần trước khi kết luận.
- Ca đỏ sẵn trên dev (world 11b, 11c; checklist:17; hub:62): nếu do test lỗi thời (vd. cảnh mở đầu mới) → sửa TEST cho đúng, ghi lý do. Nếu do lỗi game thật → KHÔNG sửa code game ngoài phạm vi, ghi "Cần chủ dự án duyệt" + cách tái hiện.
- Laptop không đổi: chụp 1366×768 và 1280×720 ở Phòng 2026 + trong Ngày trên `origin/dev` và trên nhánh tổng hợp, so bằng mắt, ghi khác biệt (chỉ được khác: không có).
- Đẩy nhánh tổng hợp: `git -c push.negotiate=true push -u origin integrate/mobile-v2` (không force). Ghi link preview Vercel nếu thấy.

## BƯỚC 5 — DỪNG, báo cáo, chờ lệnh
Báo cáo (≤ 40 dòng):
1. Nhánh + commit cuối; danh sách commit theo Phase.
2. Xung đột gặp khi gộp + cách giải.
3. Bảng kiểm tra: lệnh → kết quả thật (số đạt / đỏ / bỏ qua). Ghi rõ "100% đạt" CHỈ khi đúng là 0 ca đỏ.
4. Checklist `docs/MOBILE_GUIDELINES.md` mục 6: từng dòng ✅ / ❌ / "chưa kiểm" (máy thật = "chưa kiểm" nếu không có máy).
5. Cái chưa làm / rủi ro.
6. Mục "Cần chủ dự án duyệt".
Sau đó CHỜ. Chỉ khi chủ dự án trả lời "gộp":
```
git fetch origin
git switch -c tmp/dev-merge origin/dev
git merge --no-ff integrate/mobile-v2 -m "merge: integrate/mobile-v2 vao dev [chu du an duyet]"
npx tsc --noEmit && npm test && VERCEL_ENV=production npm run build
git push origin HEAD:dev        # không force; nếu bị từ chối vì dev đã đổi → fetch, merge lại, chạy lại kiểm, KHÔNG force
```
Rồi cập nhật `docs/handoff/` / `DEV_SESSION_HANDOFF.md` (đã làm, đã test, chưa test, link preview, việc tiếp theo; 300–500 từ).

===== HẾT PROMPT =====
````

---

## Sau khi agent xong — chủ dự án tự thử trên máy thật (15 phút)
- [ ] **Android Chrome:** chạm → toàn màn + ngang. Chuyển sang Zalo 10 giây, quay lại, chạm → toàn màn + ngang lại. Lật máy 180° → theo Q3.
- [ ] **iPhone Safari:** thấy thẻ "Thêm vào MH chính" trước khi nhập tên. Bấm "Chơi luôn" → chơi ngang được, thanh dưới không che nút.
- [ ] **iPhone từ icon MH chính:** không thanh địa chỉ/tab; xoay dọc → màn nhắc xoay.
- [ ] Không còn chữ E / Esc / Space ở đâu (nút tương tác là bàn tay ✋).
- [ ] Bảng việc nhỏ, thẻ hướng dẫn gọn, không che nhân vật.
- [ ] Mở máy ảnh, chụp, lưu, xem Album — không lúc nào phải xoay dọc.
- [ ] Laptop: không đổi gì.
