# MOBILE_GUIDELINES — Quy chuẩn điện thoại (Vùng Ký Ức) · v3 (03/12/2026)

> Bắt buộc đọc khi sửa **giao diện, 3D, âm thanh, tải asset, nội dung chữ có nhắc thao tác**. Áp dụng cho người và mọi AI agent.
> Điện thoại chơi **màn NGANG**. Laptop là ưu tiên số 1: thay đổi cho điện thoại **không được làm đổi laptop**.

## 1. Hướng màn & toàn màn hình
| Mục | Quy định |
|---|---|
| Hướng chơi | Điện thoại **và máy tính bảng** cảm ứng: **chỉ ngang** (chủ dự án chốt 01/12 + 02/12). Cầm dọc → `RotateGate` che. **Không tính năng nào được yêu cầu xoay dọc** (máy ảnh, Album, minigame, form…). Muốn ngoại lệ phải ghi lý do kỹ thuật + chủ dự án duyệt |
| Khóa ngang | Chỉ qua `src/game/fullscreen.ts`. Kiểu khóa `'landscape'`: **được lật 180°** (ngang trái ↔ ngang phải) nhưng **bắt buộc ngang** (chốt 02/12). Giá trị để trong `src/config/mobile.ts`. Sau **mỗi** lần vào toàn màn phải khóa lại |
| Thoát toàn màn | Chỉ coi là "người chơi không muốn" khi họ chủ động thoát lúc trang đang hiện; lưu trong phiên (`sessionStorage`). Chuyển app / khóa màn **không** được tính |
| iPhone | Safari trên iPhone **không** ẩn được thanh địa chỉ/tab và **không** khóa xoay bằng code. Không viết code giả vờ làm được; không dùng mẹo xoay cả trang bằng CSS. Cách bỏ thanh: web app từ Màn hình chính (manifest + thẻ `apple-*`) |
| Icon app | Ảnh gốc `docs/assets/app-icon-source.png` (mặt nhân vật, chủ dự án chốt 02/12). Bản dùng: `public/icons/apple-touch-icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` (nền giấy #f6efe1, mặt chiếm 80%). Không tự vẽ icon khác |
| Đổi cỡ | Renderer/camera đổi cỡ theo `ResizeObserver` + `visualViewport` + `orientationchange`, gộp 1 lần/khung. Không chỉ dựa `window.resize` |
| Chặn màn dọc / toàn màn trong test | Phải tự tắt khi `navigator.webdriver === true`; bật lại bằng `?rotategate=1`, `?fullscreen=1` |

## 2. Bố cục & kích thước
| Mục | Quy định |
|---|---|
| Nhận diện máy cảm ứng | `matchMedia('(pointer: coarse) and (hover: none)')` (pointer **chính**, không `any-pointer`). Hiện/ẩn theo `UiState.device` / `[data-device="touch"]` |
| Tầng chiều cao | Điện thoại ngang = `@media (max-height: 500px) and (orientation: landscape)`. Không tự đặt mốc mới; nếu thật cần, ghi lý do trong PR |
| **Điều kiện CSS cho điện thoại ngang (v3)** | Kích thước/vị trí viết trong `@media (pointer: coarse) and (hover: none) and (max-height: 500px) and (orientation: landscape)`, tức theo **loại máy**. **Không** đặt kích thước theo `[data-device="touch"]`: cờ này đổi khi có sự kiện chuột/phím, bảng sẽ nhảy cỡ ngay dưới ngón tay |
| File CSS (v3) | `src/styles/mobile-*.css` theo khu: `base` (nền chung) · `gate` (màn xoay) · `story` · `panels` · `hud` · `games`. Luật mới cho điện thoại để vào đúng file khu, không nhét thêm vào `styles.css` |
| Chiều cao khung | Viết cặp `height: 100vh; height: 100dvh;` (và `max-height` tương tự). Không dùng `100vh` một mình |
| Safe-area | Chữ/nút sát mép cộng `env(safe-area-inset-*)`. Canvas 3D được tràn tai thỏ. Ngang: tai thỏ có thể ở trái **hoặc** phải |
| Vùng chạm | Mọi nút trên cảm ứng **vùng chạm ≥ 44×44 px** (hình vẽ được nhỏ hơn nhờ đệm). Hai nút cạnh nhau cách ≥ 8 px |
| Vùng ngón cái | Trái-dưới: nút tròn đi. Phải-dưới: nút ✋ tương tác + Chụp. **Không** đặt thông tin quan trọng ở 2 vùng này |
| **Mật độ HUD (màn cao ≤ 500)** | Khi đang tự do đi lại: dải trên (nút + mục tiêu) cao ≤ **52 px**; mọi thứ cố định trên màn (không tính nút tròn, ✋, Chụp) che ≤ **20% diện tích**. Bảng việc nhỏ mặc định thu gọn; thẻ hướng dẫn dạng dải 1 dòng cao ≤ 64 px, rộng ≤ 60% |
| Nút HUD mới | Thêm nút lên hàng trên phải: chữ bọc `.g-btn-label`, có `aria-label` + `title`, icon **không trùng** nút khác, và được thêm vào `mobile_landscape_hud.spec.ts` |
| Cỡ chữ | Nội dung đọc ≥ 14 px (nhãn phụ ≥ 12 px); `input`/`textarea` **≥ 16 px** (dưới 16 iPhone tự phóng to) |
| **Chữ phóng ×1,3 (v3)** | Máy thật để cỡ chữ hệ thống lớn làm chữ to hơn CSS ~1,25–1,3 lần; `text-size-adjust: 100%` đã khóa nhưng trình duyệt nhúng (Messenger, Zalo) có thể bỏ qua. Mọi bố cục điện thoại phải đứng vững ở chữ **×1 và ×1,3**: test bằng `applyTextZoom(page, BIG_TEXT)` + `expectCleanLayout` trong `tests/e2e/helpers/mobile.ts` |
| **Ngón thứ hai (v3)** | Nút bấm được trong lúc ngón kia giữ nút tròn (✋, Chụp, zoom, Tạo dáng…) phải dùng `touchPress()` (`src/ui/game/touchPress.ts`): điện thoại không tạo `click` cho ngón thứ hai. Kéo thả phải theo `pointerId`; `pointercancel` = bỏ dở, **không** phải thả tay |
| Bảng / modal | Nút chính + Đóng ở **header** (luôn thấy). Mỗi bảng **một** vùng cuộn. Trang không bao giờ cuộn ngang. Phải vừa ở **667×320** (còn thanh Safari) |
| Hover | Hiệu ứng `:hover` bọc trong `@media (hover: hover)`. **Cấm** chức năng chỉ lộ ra khi rê chuột (nút xóa, góc lật…) |
| Chuyển động | Hiệu ứng lắc/xoay/nhún có bản tắt trong `@media (prefers-reduced-motion: reduce)` |

## 3. Không gợi ý phím trên cảm ứng
| Mục | Quy định |
|---|---|
| Phạm vi | Chỉ đổi trên **cảm ứng**. Laptop/máy tính **giữ nguyên** mọi gợi ý phím như hiện tại (chốt 02/12) |
| Phím trong giao diện | Dùng component `<Kbd>` dùng chung (tự ẩn trên cảm ứng). **Cấm** viết thẳng `<kbd>` trong `src/ui/game/**` |
| Chữ có nhắc thao tác | Trong `src/content/`, `src/config/`, hướng dẫn minigame: không viết cứng "nhấn E", "phím C", "Esc", "Space", "Enter", "WASD", "Shift", "1–5"… Dùng token `{act:interact}`, `{act:close}`, `{act:photo}`… để `fmt()` đổi theo máy (bàn phím ra đúng chữ cũ, cảm ứng ra chữ chạm); hoặc tách `*_keyboard` / `*_touch`. Với chữ đã duyệt: chỉ thay **đúng cụm nhắc phím**, giữ nguyên phần còn lại |
| Nút tương tác ảo | Icon ✋ + nhãn hành động. Không in chữ "E" |
| Tính năng chỉ cho chuột | (Nhìn tự do, khóa chuột kiểu B…) không render trên cảm ứng |
| Test | Mọi màn hình mới phải được thêm vào `tests/e2e/mobile_no_keyboard_hints.spec.ts` |

## 4. Hiệu năng, âm thanh, tải
| Mục | Quy định |
|---|---|
| Độ nét 3D | Lấy từ hồ sơ chất lượng (`src/config/quality.ts` khi có). **Cấm** `setPixelRatio(devicePixelRatio)` không giới hạn. Điện thoại ≤ 1,5; laptop ≤ 2 |
| WebGL context | Mặc định chỉ 1. Khung xem nhân vật (thoại, Tủ đồ…) dùng chung một renderer phụ qua `acquirePreviewRenderer()` (`src/ui/game/previewRenderer.ts`), ngừng vẽ khi ẩn, `release()` khi đóng. Không tự tạo `WebGLRenderer` mới |
| Vòng lặp | Không tạo object/mảng mới mỗi khung trong vòng lặp nóng. Bảng che kín đang mở trên cảm ứng → cảnh chính dừng vẽ; thêm bảng che kín mới thì khai báo trong `src/game/renderPause.ts` |
| Bóng & hạt | Bóng ≤ 1024 trên điện thoại. Hệ thống hạt nhân hệ số của hồ sơ chất lượng |
| Asset mới | Ưu tiên dựng bằng code. GLB ≤ 300 KB, ảnh ≤ 150 KB, texture ≤ 1024 px cạnh dài. Ghi dung lượng vào PR |
| Tải | Không thêm tài nguyên từ tên miền ngoài. Lỗi tải phải có thông báo + nút thử lại, không màn đen |
| Âm thanh | Chỉ phát qua `game/sfx.ts`. Không tạo AudioContext mới. Âm lặp phải dừng khi tab ẩn |
| Bàn phím ảo | Ô nhập mới: ô + nút gửi vẫn thấy khi bàn phím mở. Không `autoFocus` trên cảm ứng |
| Lưu tiến trình iPhone | Web app trên Màn hình chính có bộ nhớ **riêng** với Safari → mọi lời mời "Thêm vào MH chính" phải hiện **trước** khi người chơi bắt đầu tiến trình |
| Test | Không đổi/xóa `data-act`, `data-testid` |

## 5. Cấm
- Thêm thư viện điều khiển cảm ứng / UI mới khi chưa duyệt.
- Sửa luật CSS chung để "chữa" điện thoại → sửa trong tầng điện thoại.
- Làm yếu test (nới ngưỡng, xóa kiểm tra) để cho xanh.
- Báo "chạy mượt / đã ẩn thanh trên iPhone" khi chưa thử trên máy thật.

## 6. Checklist khi code tính năng mới (chép vào báo cáo, đánh ✅ / ❌ / "chưa kiểm")

**Bộ cỡ màn để test (bắt buộc dùng đúng bộ này):**
- Điện thoại/máy tính bảng cảm ứng = **chỉ cỡ ngang**: **640×360** (máy nhỏ) · **667×375** · **844×390** · **932×430** · **1180×820** (máy tính bảng) và vùng thật còn thanh trình duyệt **667×320 · 800×300 · 844×340**.
- Cỡ dọc (**360×640, 390×844, 820×1180**) **chỉ** dùng để kiểm màn nhắc xoay (`?rotategate=1`). **Cấm** viết test / chụp ảnh tính năng ở cỡ dọc cảm ứng — thiết kế theo ảnh dọc là sai hướng (bài học nhánh máy ảnh 01/12: máy nhỏ chỉ được test dọc 360×640).
- Laptop: **1366×768 · 1280×720 · 1920×1080**.

**Giả lập (Playwright, cảm ứng + `isMobile`):**
- [ ] Đủ các cỡ ngang ở trên: không đè nhau, không cắt chữ/nút, nút chính + Đóng thấy không cần cuộn.
- [ ] Dọc **390×844**: chỉ thấy màn nhắc xoay; xoay ngang → chơi tiếp, giữ tiến trình. Tính năng mới **không** yêu cầu dọc.
- [ ] Chữ ×1,3 ở 667×320, 800×300, 844×390: như trên, không cắt, không đè.
- [ ] Nút mới ≥ 44×44 (đo `boundingBox`), có `aria-label`, icon không trùng.
- [ ] HUD lúc đi lại: dải trên ≤ 52 px, che ≤ 20% màn (`mobile_hud_density.spec.ts`).
- [ ] Không `kbd`, không chữ nhắc phím trên cảm ứng (`mobile_no_keyboard_hints.spec.ts`).
- [ ] Không chức năng chỉ dùng được bằng rê chuột / bàn phím.
- [ ] Laptop 1366×768 và 1280×720: ảnh trước/sau không khác (trừ khi việc này là sửa laptop).
- [ ] Đụng 3D: ghi draw call / tam giác / geometries / textures trước–sau; đi Phòng ↔ Ngày 5 lần không tăng geometries/textures.
- [ ] Thêm asset: ghi dung lượng.
- [ ] `npx tsc --noEmit`, `npm test`, e2e liên quan + `world.spec.ts -g "11a|11c"` đạt.

**Máy thật (bắt buộc trước khi lên production, ghi tên máy):**
- [ ] Android Chrome: chạm → toàn màn + ngang; chuyển app rồi quay lại, chạm → toàn màn + ngang lại.
- [ ] iPhone Safari: chơi được ở ngang, thanh dưới không che nút. Mở từ icon MH chính: không thanh địa chỉ/tab.
- [ ] Đi, xoay camera, chụm zoom, nói chuyện, chụp ảnh, mở/đóng bảng — không lúc nào phải xoay dọc.
- [ ] Chạm đầu có tiếng; chuyển app 10 s → im; quay lại chạm → có tiếng.
- [ ] Gõ chữ (tên, AloNhau, góp ý) khi bàn phím mở: thấy ô và nút gửi; trang không tự phóng to.
- [ ] Mở link trong Messenger và Zalo, máy để cỡ chữ hệ thống lớn: không đè, không cắt chữ.
- [ ] FPS khu nặng nhất (đứng yên 60 s): ghi số. Mục tiêu ≥ 30.
- [ ] Chơi 15 phút: không tự tải lại trang, không màn đen.
