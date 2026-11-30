# Camera & Album Revamp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chế độ chụp ảnh (POV + chân máy hẹn giờ) điều khiển hoàn toàn bằng nút trên màn hình, ảnh tự do lưu chung trong Album, Album mở được mọi nơi, chạy trên máy tính, điện thoại và máy tính bảng.

**Architecture:** `photoModeController` giữ trạng thái và đẩy `UiState.camera`; `ViewfinderHUD` chỉ vẽ và gọi `UiActions`. Ngày ký ức nhận "photo rig" qua `DayScene.setPhotoRig` (dùng lại `CameraManager.lock`). Phần tính toán (ô lưu, khung, màu, chia sẻ) là hàm thuần có unit test.

**Tech Stack:** TypeScript, Preact, Three.js, IndexedDB, Vitest, Playwright.

**Nhánh:** `feature/camera-album-revamp` (từ `origin/dev` a50f762), worktree `GAME/gk-camera-album`. **Không merge, không push.**

## Thiết kế (chủ dự án duyệt 01/12)

Duyệt toàn bộ đề xuất, đổi 2 điểm:
1. **Điều khiển bằng nút trên màn hình**, không thêm phím tắt mới và không hiện gợi ý phím cho máy ảnh. `C` (mở/đóng) và `Esc` (đóng) giữ làm lối tắt ngầm. Nút tròn đi lại hiện trên **mọi** thiết bị khi đang chụp.
2. **Album mở được mọi nơi** (phòng 2026 và trong Trang, nút trên HUD). Ảnh tự chụp nằm **trong Album**, tab "Khoảnh khắc tự do", tách khỏi ảnh cốt truyện. Không thêm tab vào Sổ tay. Trang cốt truyện vẫn mở khóa theo tiến độ như cũ.

Giữ nguyên từ plan đã duyệt:
- Chế độ POV (ẩn nhân vật) và Chân máy (hẹn 3/5/10 giây, 6 tư thế). Phòng 2026 chỉ POV.
- Chân máy: đặt tại góc đang ngắm, nhân vật ra trước ống kính 2–3,5 m (ưu tiên 3,5 m; sửa sau khi xem ảnh: 2,5 m bị mất chân), đi trong bán kính 8 m; hai góc nhìn "Qua ống kính" / "Nhìn quanh" (thấy chân máy nháy đèn).
- Khung 4:3, 1:1, 16:9, Polaroid. Màu Standard, Film Grain, Warm Golden, B&W, Cool Blue.
- Sau khi chụp: Lưu Album / Tải xuống (.jpg) / Chia sẻ (Web Share → clipboard PNG → báo tải xuống) + Chụp tiếp / Thoát. Không gửi ảnh lên server.
- 10 ô mặc định; `photo_album_capacity` = 10 + tổng lần thưởng (mỗi nguồn một lần), tối đa 20. Xong hết bảng "Việc nhỏ" lần đầu: +5. Shop "Thẻ nhớ mở rộng +5 ô", 150 Xu, mua một lần.
- Bỏ kiểu tự sướng một chạm. Ảnh cốt truyện (`photoRunner`) giữ nguyên cách chụp.

### Cách làm đã chọn
- Dùng lại `CameraManager.lock()` (chọn). Camera render riêng: phải nối lại trời/mưa/ánh sáng. Chỉ phủ HUD lên tự sướng cũ: không đạt yêu cầu.
- Góc nhìn ảnh (`photo fov`) không phụ thuộc thiết bị; fov của camera sống được tính ngược từ chiều cao khung ngắm.
- Màu: chuỗi phép lọc theo đúng ma trận CSS Filter Effects + phủ màu alpha; xem trước bằng CSS, lưu ảnh bằng tính từng điểm ảnh (không dùng `ctx.filter`).

## Global Constraints
- Asset mới dựng bằng Procedural Three.js, không Blender.
- Chữ giao diện mới là `PROPOSED`, gom trong `src/config/photoMode.ts`.
- Không đổi `SAVE_VERSION`; trường mới phải đọc được bản lưu cũ.
- Nút chạm tối thiểu 44×44 px; tôn trọng `env(safe-area-inset-*)`; dùng được ở 360×640 dọc, 844×390 ngang, 1280×720.
- Không thêm thư viện. Không thêm sự kiện analytics (giữ `free_photo_taken`, phát lúc chụp).
- Không báo "đạt" cho thứ chưa chạy.

## Review Focus
- Bấm "Lưu" liên tiếp / lưu khi còn đúng 1 ô → không vượt dung lượng, không lưu trùng.
- IndexedDB lỗi hoặc mất ảnh (chế độ riêng tư, xóa dữ liệu) → không tạo ô hỏng khi lưu; ảnh mất thì báo và cho xóa.
- Cốt truyện giành điều khiển / đổi cảnh giữa lúc đếm ngược → máy ảnh đóng, trả lại camera, nhân vật, bộ lọc.
- Xoay máy / đổi cỡ cửa sổ khi đang ngắm → khung và góc nhìn tính lại, ảnh vẫn khớp khung.
- Người chơi bấm hủy hộp chia sẻ → không báo lỗi, không tự copy.

---

### Task 1: Lưu trữ ảnh tự do + luật mở rộng ô
**Files:** Create `src/config/photoMode.ts`, `src/systems/photoStorage.ts`, `tests/unit/photoStorage.test.ts`; Modify `src/core/save.ts`.
**Produces:** `SaveState.photo_album?: { items: FreePhoto[]; grants: Record<string, number> }`; `class PhotoStorageManager { capacity(); items(); isFull(); add(blob, meta): Promise<AddResult>; load(id): Promise<Blob|null>; remove(id): Promise<boolean>; grantSlots(source, slots): number; hasGrant(source) }`; `attachPhotoSlotRewards(bus, manager, save, onGrant): () => void`.
- [ ] Test trước: mặc định 10; đầy trả `full`; hai `add` song song khi còn 1 ô chỉ một cái thành công; `put` lỗi → không thêm ô; thưởng trùng nguồn không cộng; trần 20; bản lưu cũ thiếu trường; bảng việc nhỏ xong (mới hoặc từ trước) → +5 một lần.
- [ ] Chạy đỏ → viết code → chạy xanh → commit.

### Task 2: Khung, góc nhìn, màu, xuất ảnh
**Files:** Create `src/systems/photoFraming.ts`, `src/render/photoProcess.ts`, `src/game/photoExport.ts`, `tests/unit/photoFraming.test.ts`, `tests/unit/photoExport.test.ts`.
**Produces:** `fitFrame(w,h,aspect,inset)`, `liveFov(photoFov,viewH,frameH)`, `cssFilter(ops)`, `applyFilterOps(data,ops)`, `addGrain(data,amount,seed)`, `bakePhoto(blob,{filter,ratio,caption,seed})`, `downloadBlob`, `photoFileName(date)`, `sharePhoto(blob,name,env)`.
- [ ] Test trước: khung nằm trong màn hình đúng tỉ lệ (dọc/ngang); fov sống cho lại đúng `photoFov` trong khung; `grayscale(1)` ra R=G=B; tint đúng công thức; share: chia sẻ / hủy / rơi về clipboard / không hỗ trợ.
- [ ] Đỏ → code → xanh → commit.

### Task 3: Tư thế, chân máy, photo rig
**Files:** Modify `src/actors/character/animate.ts`, `src/game/scenes/dayScene.ts`; Create `src/world/props/tripod.ts`, `src/systems/photoRig.ts`, `tests/unit/photoRig.test.ts`.
**Produces:** `Motion` thêm `sit_ground | think | cool`; `DayScene.setPhotoRig(rig|null)`, `photoEye()`, `placeTripod(pose)`, `removeTripod()`, `setTripodBlink(on)`, `rotatePlayer(rad)`; `lookTarget(pos,yaw,pitch)`.
- [ ] Test hàm thuần hướng nhìn/giới hạn bán kính; đỏ → code → xanh → commit.

### Task 4: Điều phối chế độ chụp
**Files:** Create `src/game/runtime/photoModeController.ts`, `tests/unit/photoModeController.test.ts`.
**Produces:** `createPhotoModeController(deps)` → `{ active(); open(); close(); toggle(); frame(dt, look, move); setOption(patch); zoom(dir); setMode(m); shutter(); save(); download(); share(); retake() }`.
- [ ] Test với cảnh giả: không mở khi đang thoại/bảng/hàng đợi khóa; cốt truyện giành điều khiển → tự đóng và dọn; đếm ngược đúng giây rồi chụp một lần; đóng giữa đếm ngược không chụp; xem lại ảnh và đường "đầy ô".
- [ ] Đỏ → code → xanh → commit.

### Task 5: Giao diện + nối vào game
**Files:** Create `ViewfinderHUD.tsx`, `PhotoReviewModal.tsx`, `FreePhotoAlbumUI.tsx`; Modify `store.ts`, `GameUi.tsx`, `HudBar.tsx`, `TouchControls.tsx`, `AlbumPanel.tsx`, `game.ts`, `dayController.ts`, `hubController.ts`, `photoRunner.ts`, `KeyHintCard.tsx`, `config/opening.ts`, `styles.css`.
- [ ] Nút máy ảnh + nút Album ở mọi nơi; HUD khung ngắm; xem lại ảnh; tab "Khoảnh khắc tự do".
- [ ] `tsc` + unit test xanh → commit.

### Task 6: Mở rộng ô qua Shop
**Files:** Modify `config/shopDemo.ts`, `ShopDemoPanel.tsx`, `hubController.ts`, `game.ts`.
- [ ] Mua đủ tiền → trừ 150 Xu, +5; thiếu tiền → bảng thiếu Xu; đã mua → "Đã sở hữu" (kể cả sau reset ví demo). Commit.

### Task 7: Kiểm trên trình duyệt thật
**Files:** Create `tests/e2e/photo_mode.spec.ts`; Modify `tests/e2e/nav_selfie.spec.ts`, `tests/e2e/checklist.spec.ts`.
- [ ] Máy tính 1280×720, điện thoại dọc 390×844 và ngang 844×390 (giả lập cảm ứng), màn nhỏ 360×640: mở bằng nút, đổi khung/màu, chụp, lưu, xem trong Album, chân máy hẹn giờ, đầy ô.
- [ ] Xem ảnh chụp màn hình bằng mắt (bố cục, tư thế). Chạy `tsc`, unit, build production, e2e liên quan. Cập nhật `docs/CONTROLS_AND_TUTORIAL_NOTES.md`. Commit.
