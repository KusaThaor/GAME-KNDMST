# MOBILE_GUIDELINES — Quy chuẩn điện thoại (Vùng Ký Ức)

> Bắt buộc đọc khi sửa **giao diện, 3D, âm thanh, tải asset**. Áp dụng cho người và mọi AI agent.
> Điện thoại chơi **màn NGANG**. Laptop là ưu tiên số 1: thay đổi cho điện thoại **không được làm đổi laptop**.

## 1. Thông số chuẩn

| Mục | Quy định |
|---|---|
| Nhận diện máy cảm ứng | `matchMedia('(pointer: coarse) and (hover: none)')` (pointer **chính**, không dùng `any-pointer`). Hiện/ẩn theo `UiState.device` / `[data-device="touch"]` |
| Tầng chiều cao | Điện thoại ngang = `@media (max-height: 500px) and (orientation: landscape)`. Không tự đặt mốc mới; nếu thật cần, ghi lý do trong PR |
| Chiều cao khung | Viết cặp `height: 100vh; height: 100dvh;` (và `max-height` tương tự). Không dùng `100vh` một mình |
| Safe-area | Chữ/nút sát mép phải cộng `env(safe-area-inset-*)`. Canvas 3D được tràn tai thỏ |
| Vùng chạm | Nút trên cảm ứng **≥ 44×44 px** (vùng bấm, có thể lớn hơn hình). Hai nút cạnh nhau cách **≥ 8 px** |
| Vùng ngón cái | Trái-dưới: nút tròn đi. Phải-dưới: nút E + Chụp. **Không** đặt thông tin quan trọng ở 2 vùng này |
| Cỡ chữ | Nội dung đọc ≥ 14 px; `input`/`textarea` **≥ 16 px** (dưới 16 iPhone tự phóng to) |
| Bảng / modal | Nút chính + Đóng ở **header** (luôn thấy). Mỗi bảng **một** vùng cuộn. Trang không bao giờ cuộn ngang |
| Hover | Mọi hiệu ứng `:hover` bọc trong `@media (hover: hover)`. **Cấm** chức năng chỉ lộ ra khi rê chuột (nút xóa, góc lật…) — phải có cách chạm tương đương |
| Chuyển động | Hiệu ứng lắc/xoay/nhún có bản tắt trong `@media (prefers-reduced-motion: reduce)` |
| Độ nét 3D | Lấy từ `src/config/quality.ts`. **Cấm** tự gọi `setPixelRatio(devicePixelRatio)`. Điện thoại ≤ 1,5; laptop ≤ 2 |
| WebGL context | Mặc định **chỉ 1** (renderer chính). Thêm renderer phụ phải: DPR theo hồ sơ chất lượng, ngừng vẽ khi đứng yên/ẩn, `dispose()` + `forceContextLoss()` khi đóng |
| Vòng lặp | Không tạo object/mảng mới mỗi khung trong vòng lặp nóng; dùng lại biến. Bảng che kín đang mở → cảnh chính dừng vẽ |
| Bóng & hạt | Bóng ≤ 1024 trên điện thoại. Hệ thống hạt nhân hệ số của hồ sơ chất lượng |
| Asset mới | Ưu tiên dựng bằng code. File mới: GLB ≤ 300 KB, ảnh ≤ 150 KB (WebP/JPG), texture ≤ 1024 px cạnh dài. Ghi kích thước vào PR |
| Tải | Không thêm tài nguyên tải từ tên miền ngoài (font, CDN). Lỗi tải phải có thông báo + nút thử lại, không màn đen |
| Âm thanh | Chỉ phát qua `game/sfx.ts`. Không tạo AudioContext mới. Âm lặp (nền) phải dừng khi tab ẩn |
| Bàn phím ảo | Ô nhập mới phải kiểm khi bàn phím mở: ô + nút gửi vẫn thấy. Không `autoFocus` trên cảm ứng |
| Test | Không đổi/xóa `data-act`, `data-testid`. Cái gì chặn màn dọc phải tự tắt khi `navigator.webdriver === true` |

## 2. Cấm
- Dùng thư viện điều khiển cảm ứng / UI mới khi chưa duyệt.
- Sửa luật CSS chung để "chữa" điện thoại → sửa trong tầng điện thoại.
- Báo "chạy mượt trên điện thoại" khi chưa đo trên máy thật. FPS chỉ ghi số đo thật.

## 3. Checklist trước khi báo xong (chép vào báo cáo, đánh ✅/❌/"chưa kiểm")

**Giả lập (Playwright / DevTools, cảm ứng + isMobile):**
- [ ] 667×320 · 800×300 · 844×390 · 932×430 ngang: không phần tử đè nhau, không chữ/nút bị cắt, nút chính + Đóng thấy được không cần cuộn.
- [ ] 390×844 dọc: chỉ thấy màn nhắc xoay; xoay ngang → chơi tiếp, tiến trình giữ.
- [ ] Mọi nút mới ≥ 44 px trên cảm ứng (đo `boundingBox`).
- [ ] Không có chức năng chỉ dùng được bằng rê chuột / bàn phím.
- [ ] Laptop 1366×768 và 1280×720: ảnh trước/sau không khác (trừ khi việc này là sửa laptop).
- [ ] Nếu đụng 3D: ghi draw call / tam giác / geometries / textures (`?fps=1`) trước và sau; đi Phòng ↔ Ngày 5 lần không tăng geometries/textures.
- [ ] Nếu thêm asset: ghi dung lượng; "Slow 4G" vẫn có màn tải < 1 s.
- [ ] `npx tsc --noEmit`, `npm test`, e2e liên quan + `world.spec.ts -g "11a|11c"` đều đạt.

**Máy thật (bắt buộc trước khi lên production, ghi tên máy):**
- [ ] iPhone Safari + Android Chrome: vào game, đi, xoay camera, chụm zoom, nói chuyện, mở/đóng bảng.
- [ ] Chạm đầu có tiếng; chuyển app 10 s → im; quay lại chạm → có tiếng.
- [ ] Gõ chữ (tên, AloNhau, góp ý) khi bàn phím mở: thấy ô và nút gửi; trang không tự phóng to.
- [ ] FPS khu nặng nhất (đứng yên 60 s): ghi số. Mục tiêu ≥ 30.
- [ ] Chơi 15 phút: không tự tải lại trang, không màn đen.
