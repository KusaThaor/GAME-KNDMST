# TÀI LIỆU BÀN GIAO & HƯỚNG DẪN KIỂM THỬ: NPC NỀN MỜ & VÒNG LẶP KÝ ỨC NHÒE (CÁCH 1)
**Dự án:** Game Ký Ức Tuổi Thơ (KNDMST)  
**Nhánh Git:** `feat/memory-recall-and-bg-npcs`  
**Ngày bàn giao:** 29/11/2026  
**Mục tiêu:** Giải quyết trực tiếp 2 phản hồi playtest:
1. *Cảnh trường học thiếu sức sống, đi lang thang không thấy ai / không có gì tương tác thật trong 3D.*
2. *Minigame rời rạc, làm xong không có hệ quả, thiếu cảm giác hoài niệm (nostalgia) từ góc nhìn người lớn nhìn lại.*

---

## 1. TỔNG QUAN TÍNH NĂNG VỪA BỔ SUNG

### 1.1. NPC nền hình khối mờ nhòe (Thầy cô & Học sinh)
> **Đã thay (29/11, nhánh `feat/polish-npc-dialogue-hub`):** NPC nền nay dựng từ `buildCharacter()` (ẩn mặt, có va chạm, đổi người theo buổi, không còn mờ dần). Vị trí và lịch: `src/config/backgroundNpcs.ts`; hình: `src/world/dressing/bgFigure.ts`. Mục 1.1 và kịch bản kiểm thử 1 bên dưới chỉ còn là lịch sử.
- **Tập tin chính:** `src/world/dressing/sets/m1_background_npcs.ts` (tự nạp qua `mountDressing` cho Mốc 1: `d.g06*`, `d.g07*`).
- **Đặc điểm tạo hình:**
  - Thiết kế dạng **silhouette hình khối trơn hoàn toàn**, không vẽ mắt, mũi, miệng.
  - Phủ 2 lớp material: lớp lõi bán trong suốt (`MeshLambertMaterial`, `opacity: 0.56 - 0.62`) và lớp quầng mờ ngoài (`haloMat`, `MeshBasicMaterial`) tạo hiệu ứng nhòe mềm như ký ức ngoài vùng lấy nét (out-of-focus).
  - Phân biệt dáng vóc: Giáo viên cao hơn, tà áo dài / sổ giáo án; học sinh có cặp sau lưng và 4 kiểu tóc khối (`short`, `bob`, `bun`, `ponytail`).
- **Động thái & Hành vi (Behavior):**
  - Nhóm đứng trò chuyện ở góc sân, mép bồn cây, chân cột cờ có nhịp thở và cử động gật gù nhẹ.
  - Nhóm tuần tra/đi dạo di chuyển mượt mà qua các waypoint dọc hành lang và sân trường.
  - **Tự né/mờ khi người chơi đến gần:** Khi Player bước vào bán kính `< 2.6m`, NPC nền tự giảm độ đậm (fade) để không choán khung hình.
  - **Đóng băng khi ký ức nhòe:** Khi cảnh kích hoạt vòng lặp ký ức cuối Trang, NPC nền tạm dừng bước chân, chuyển sang trạng thái tĩnh.

### 1.2. Vòng lặp ký ức nhòe cuối mỗi Trang (Cách 1) & Điều 6 Sổ Luật
- **Tập tin cấu hình & logic:** `src/config/memoryRecall.ts`, `src/game/scenes/dayScene.ts`, `src/game/runtime/dayController.ts`, `src/game/game.ts`.
- **Cơ chế vòng lặp:**
  1. Khi hoàn thành nhiệm vụ cuối của Trang (1 → 4), thay vì hiện popup kết thúc Ngày ngay lập tức:
     - Toàn bộ cảnh 3D hạ màu, sương mù ký ức màu be xám kéo lại gần (`near: 9m, far: 42m`).
     - Phát âm thanh trầm hoài niệm `sfx_memory_blur`.
     - NPC chính đứng yên, NPC nền mờ đi.
     - Player 23 tuổi cất câu độc thoại đầu tiên nhận ra ký ức đang mờ dần.
  2. **Cột sáng 3D & La bàn dẫn đường:**
     - Một cột sáng kèm vòng năng lượng nhấp nháy (`beaconGroup`) xuất hiện ngay trên vật phẩm kỷ niệm chốt của Trang:
       - **Trang 1 (`d.g06.01`):** `itr.thcs.shuttle_bush` (Quả cầu mắc bụi cây)
       - **Trang 2 (`d.g07.01`):** `itr.thcs.gutter_end` (Chiếc thuyền giấy cuối rãnh)
       - **Trang 3 (`d.g07.02`):** `itr.thcs.old_table` (Bàn gỗ cũ ở Căn cứ)
       - **Trang 4 (`d.g07.03`):** `itr.thcs.base_photo_wall` (Tường ảnh trong Căn cứ)
     - HUD hiển thị thanh pill mờ nhòe: `[Ký ức đang nhòe dần... Tìm lại vật kỷ niệm]`.
     - La bàn và minimap tự động bắt target và dẫn đường tới vật kỷ niệm.
  3. **Tương tác giải nhòe:**
     - Khi lại gần bấm `E`: phát âm thanh trong trẻo `sfx_memory_clear`, cảnh 3D từ từ sáng rõ trở lại.
     - Phát câu tự sự của **Player 23 tuổi nhìn lại** (kết nối trực tiếp với kết quả minigame/lựa chọn của người chơi).
     - Ghi nhận cờ `save.flags['m1.recall.<dayId>'] = true`.
     - Chuyển tiếp vào màn kết thúc Ngày bình thường.
- **Mảnh ghép Điều 6 trong Sổ luật Căn cứ (Phòng 2026):**
  - Mở cuốn Sổ luật ở Hub 2026 sẽ thấy mục **4. Điều 6 — Lời hứa năm nào (Trang cuối bị nhòe)**.
  - Các dòng chưa tìm thấy sẽ bị mờ nhòe căm (`filter: blur(4.5px)`), chỉ hiển thị rõ từng dòng tương ứng sau khi giải nhòe từng Trang.

### 1.3. Cá nhân hóa câu chữ theo kết quả chơi thật (`resolveMemoryRecall`)
- **Trang 1 (Đá cầu):** Nếu thắng đá cầu, câu tự sự nhớ lại cảnh cả nhóm ráng đá tới giờ vào lớp; nếu thua, nhớ cảnh quả cầu văng bụi rậm cả đám cười bò đi tìm.
- **Trang 2 (Thuyền giấy & Điều ước):** Nhớ lại thuyền về đích hay lật nhào, gắn liền với điều ước mà người chơi đã chọn viết lên cánh buồm (`m1.wish`).
- **Trang 3 (Căn cứ):** Lấy đúng tên Căn cứ mà người chơi đặt (`base_name` trong Sổ luật) để nhắc lại lời hứa *"cần bê gì nặng thì gọi"*.
- **Trang 4 (Ảnh kỷ niệm):** Nhớ lại kiểu chụp ảnh đã chọn (`m1.group_photo_style`) để khẳng định luật *"chụp ảnh phải đủ năm đứa — được dời, không được hủy"*.

---

## 2. DANH SÁCH FILE THAY ĐỔI & FILE MỚI

| File | Loại | Mô tả |
|------|------|-------|
| `src/config/memoryRecall.ts` | **MỚI** | Dữ liệu 4 vật kỷ niệm, câu thoại người lớn 23 tuổi, hàm `resolveMemoryRecall` |
| `src/world/dressing/sets/m1_background_npcs.ts` | **MỚI** | Bộ 17 NPC nền hình khối mờ nhòe, halo, animation đi lại và né người chơi |
| `tests/unit/memoryRecallAndBgNpcs.test.ts` | **MỚI** | Unit test kiểm tra dressing set, logic cá nhân hóa và Sổ luật Điều 6 |
| `src/world/dressing/index.ts` | Sửa | Mở rộng `DressingCtx`: thêm `playerPosition` và `isMemoryBlurred` |
| `src/game/scenes/dayScene.ts` | Sửa | Thêm `setMemoryBlur(active, targetId)`, cột sáng 3D `beaconGroup`, sương mù lerp mượt |
| `src/game/runtime/dayController.ts` | Sửa | Hỗ trợ `setRecallTarget`, bắt phím `E` và pin la bàn sau khi hoàn thành Ngày |
| `src/game/game.ts` | Sửa | Điều phối luồng nhòe ký ức, tương tác vật chốt, phát SFX và cá nhân hóa |
| `src/game/runtime/uiAdapters.ts` | Sửa | Tích hợp mục Điều 6 bị nhòe vào `rulebookView` |
| `src/game/sfx.ts` | Sửa | Bổ sung 2 âm thanh WebAudio: `sfx_memory_blur` và `sfx_memory_clear` |
| `src/ui/game/store.ts` | Sửa | Khai báo `memoryBlur` state trong `UiState` và trường `clause6` trong `RulebookView` |
| `src/ui/game/GameUi.tsx` | Sửa | Thêm lớp phủ mờ `.g-memory-blur-overlay` và pill nhắc việc |
| `src/ui/game/panels/BoxPanel.tsx` | Sửa | Hiển thị danh sách Điều 6 kèm class `.g-rulebook-blurred` |
| `src/styles.css` | Sửa | Style cho overlay mờ nhòe và filter blur cho trang Điều 6 |

---

## 3. HƯỚNG DẪN CLAUDE CODE KIỂM THỬ & CHẠY THỬ NGHIỆM

### 3.1. Kéo mã nguồn & Chạy kiểm tra tự động
```powershell
# Chuyển sang nhánh tính năng
git checkout feat/memory-recall-and-bg-npcs
git pull origin feat/memory-recall-and-bg-npcs

# Chạy unit tests (đảm bảo 48 test suites đều PASS)
npm.cmd test -- --run

# Kiểm tra build TypeScript & Vite
npm.cmd run build
```

### 3.2. Khởi động Dev Server & Các bước Playtest bằng tay
```powershell
npm.cmd run dev
```
Truy cập trình duyệt tại `http://localhost:5173/?play=1`.

#### Kịch bản kiểm thử 1: Kiểm tra NPC nền mờ nhòe
1. Vào Trang 1 hoặc Trang 2.
2. Quan sát sân trường và hành lang:
   - Thấy các bóng người dạng hình khối trơn (không mặt), viền mềm, màu pastel mờ ảo.
   - Thấy giáo viên cầm sổ đi dạo ở hành lang, học sinh đeo cặp đứng trò chuyện ở góc sân.
   - Đi sát lại gần một NPC nền: kiểm tra NPC có tự động mờ dần đi để không che mắt nhìn hay không.

#### Kịch bản kiểm thử 2: Kiểm tra Vòng lặp ký ức nhòe (Cách 1)
1. Chơi Trang 1 (`d.g06.01`) đến hết bước cuối (chụp ảnh ở tiệm tạp hóa).
2. Khi bước chụp ảnh hoàn tất:
   - Quan sát màn hình: Cảnh phải ngả tông ấm mờ, sương mù kéo lại gần, âm thanh `sfx_memory_blur` phát lên.
   - Lời độc thoại của Player 23 tuổi hiện lên nhận ra ký ức đang mờ.
   - La bàn nhiệm vụ chuyển sang chỉ về bụi cây gần sân đá cầu (`itr.thcs.shuttle_bush`), có cột sáng vàng nhấp nháy.
3. Điều khiển nhân vật chạy lại bụi cây:
   - Nút `[E] Nhặt lại quả cầu ký ức` hiện lên.
   - Nhấn `E`: phát âm thanh `sfx_memory_clear`, cảnh sáng trở lại, câu tự sự nhìn lại của Player hiện ra.
   - Sau đó popup kết thúc Ngày mới xuất hiện.

#### Kịch bản kiểm thử 3: Kiểm tra Sổ luật Căn cứ tại Hub 2026
1. Sau khi hoàn thành Trang 1, trở về phòng 2026.
2. Mở Hộp Kỷ Vật / Kệ sách → Chọn **Sổ Căn cứ**.
3. Cuộn xuống mục **4. Điều 6 — Lời hứa năm nào**:
   - Dòng 6.1 (Trang 1) đã hiển thị rõ ràng chữ.
   - Các dòng 6.2, 6.3, 6.4 vẫn đang ở trạng thái mờ nhòe (`blur`).

---

## 4. GỢI Ý MỞ RỘNG TIẾP THEO NẾU CẦN CHỈNH SỬA
- **Điều chỉnh vị trí NPC nền:** Nếu muốn thêm/bớt vị trí đứng hoặc đường đi của học sinh/thầy cô, chỉ cần cập nhật danh sách `BG_NPCS` trong `src/world/dressing/sets/m1_background_npcs.ts`.
- **Chỉnh câu chữ người lớn:** Toàn bộ câu từ của Player 23 tuổi và nội dung các điều luật Điều 6 nằm gọn trong `src/config/memoryRecall.ts` (không dính code logic Three.js hay UI).
