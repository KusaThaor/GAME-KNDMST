# Bàn giao cho Claude — Nhánh test thoại, trời mưa & các lỗi cần sửa tiếp (2026-11-29)

- **Nhánh Git**: `wip/dialogue-rain-control-2026-11-29` (tách từ `feat/sprint-0412`, giữ nguyên `feat/sprint-0412` sạch).
- **Trạng thái kiểm tra lúc bàn giao**:
  - `npm run typecheck`: pass (0 lỗi)
  - `npm test`: 50/50 file unit test pass (649 tests pass, 2 skipped)
  - `npm run build`: build thành công
  - `npx playwright test tests/e2e/post_dialogue_control.spec.ts`: pass

---

## 1. Những phần đã làm xong trên nhánh này

1. **Mở khóa di chuyển & bấm nút HUD sau mỗi đoạn thoại**:
   - File: `src/game/runtime/presentationQueue.ts`, `src/game/game.ts` (`freeContinue`)
   - Cơ chế: sau khi hoàn thành một bước có thoại/trình diễn (`runStep` / `presentStep`), `drain()` không ép chạy nối tiếp các bước `PRESENT` liên tục nữa mà dừng lại với `ui.set({ free: ... })`, nhả `queue.locked() === false` để người chơi đi lại (`WASD`), bấm nút HUD (`Sổ tay`, `Tủ đồ`, `Menu`...) hoặc tương tác nhiệm vụ phụ, rồi bấm **Đi tiếp** (`continueFree()`) khi sẵn sàng.
   - Test: `tests/unit/postDialogueFreeRoam.test.ts`, `tests/e2e/post_dialogue_control.spec.ts`.

2. **Hiệu ứng trời mưa, mây & nền tối âm u ở scene thuyền giấy (`d.g07.01`)**:
   - File: `src/content/days/d_g07_01.ts`, `src/world/variants.ts`, `src/world/sky.ts`, `src/world/atmosphere.ts`
   - Đổi `d.g07.01` sang `map_variant: 'g07_rain'` và `weather_by_step` dùng `'rain_shower'` từ `s01` → `s05`.
   - Làm tối màu bầu trời, ánh sáng, cụm mây (`cloudMat` riêng từng scene) và thu hẹp `THREE.Fog` (`near: 18, far: 85` cho `rain_shower`).
   - Test: `tests/unit/rainAtmosphere.test.ts`.

3. **Khung thoại UI cố định chính giữa + model 3D nửa người (kiểu Play Together)**:
   - File: `src/ui/game/overlays/DialogueBox.tsx`, `src/ui/game/overlays/DialogueCharacterStage.tsx`, `src/styles.css`, `src/ui/game/store.ts`, `src/ui/game/GameUi.tsx`
   - Khung thoại giữ cố định chính giữa màn hình (tối đa 2 khung, câu cũ đẩy thẳng lên trên, không lệch trái/phải), viền đồng nhất 1 màu (`var(--ink)`), nhãn tên hình oval, kèm model 3D thật cắt cận nửa người trên (`DialogueCharacterStage`).
   - **Đánh giá của user**: phần khung thoại UI đã **OK**.

---

## 2. Các lỗi đang tồn tại — cần Claude kiểm tra & sửa tiếp

### A. Camera khi hội thoại (`focusDialogue`) — **CẦN FIX**
- **File liên quan**:
  - `src/game/scenes/dayScene.ts` (`focusDialogue`, `lockCamera`, `dollyCamera`)
  - `src/actors/camera/cameraManager.ts` (`dollyTo`, `release`)
  - `src/game/runtime/presentationQueue.ts` (`playLines` gọi `getDayScene()?.focusDialogue?.(...)`)
- **Vấn đề cần xử lý**:
  - Hiện `focusDialogue` mới đặt góc vuông góc đơn giản theo `(player, partner)` và giữ cố định suốt đoạn thoại; ở một số vị trí có mái hiên, cột, tường hoặc nhiều NPC đứng gần nhau (`d.g07.01` dưới mái hiên, `d.g06.01`...), góc camera có thể bị vướng, lệch góc mặt nhân vật hoặc chuyển cảnh `dollyTo` / `release` chưa tự nhiên như Play Together.
  - Cần tinh chỉnh thuật toán chọn góc camera hội thoại (ưu tiên hướng mặt đối thoại rõ cả người chơi lẫn NPC, tránh vật cản/trần mái hiên tốt hơn, hoặc fallback hợp lý khi ở không gian hẹp).

### B. Ký ức nhòe dần (`memoryRecall` / `memoryBlur`) — **CẦN FIX**
- **File liên quan**:
  - `src/config/memoryRecall.ts`
  - `src/game/game.ts` (`day_completed`, `pendingRecall`)
  - `src/game/scenes/dayScene.ts` (`setMemoryBlur`, `fogBaseColor`, `fogBaseNear`, `fogBaseFar`, `beaconGroup`)
  - `src/game/runtime/dayController.ts` (`setRecallTarget`, `nearestUseful`)
  - `src/ui/game/GameUi.tsx` (`g-memory-blur-overlay`), `tests/unit/memoryRecallAndBgNpcs.test.ts`
- **Lưu ý kỹ thuật**:
  - Kiểm tra lại toàn bộ luồng kích hoạt, tương tác vật chốt và thoát trạng thái nhòe cuối Ngày.
  - Chú ý xung đột tiềm ẩn với `atmosphere.ts`: khi `rain_shower` / `rain_overcast` đổi `scene.fog.near` / `far` / `color`, `dayScene.ts` vẫn đang dùng `fogBaseColor`/`fogBaseNear`/`fogBaseFar` chụp từ lúc khởi tạo scene để lerp hiệu ứng `memoryBlur`.

### C. Kho trò chơi (`MinigameVaultPanel`) — **CẦN FIX**
- **File liên quan**:
  - `src/config/minigameVault.ts`
  - `src/ui/game/panels/MinigameVaultPanel.tsx`
  - `src/systems/dailyQuests.ts`
  - `src/game/runtime/hubController.ts` (`playVaultMinigame`, `claimDailyQuest`)
  - `src/game/minigames/games/mg_oan_quan.ts`, `src/game/minigames/games/mg_footbag.ts`
  - `src/ui/game/overlays/HudBar.tsx`, `tests/unit/minigameVault.test.ts`
- **Lưu ý**:
  - Kiểm tra lại luồng mở Kho trò chơi từ Hub, khởi chạy các minigame trong kho (gồm `mg_oan_quan`, `mg_footbag`...), điều kiện mở khóa, nhận thưởng daily quest và lưu save.
