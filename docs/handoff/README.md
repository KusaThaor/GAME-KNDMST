# Bàn giao — Vùng Ký Ức (cập nhật 22/11/2026; hạn + báo cáo cập nhật 29/11)

File này mở đầu. Đọc hết trong 2 phút rồi sang [`../NEXT_SPRINT_TASK_BOARD.md`](../NEXT_SPRINT_TASK_BOARD.md) — **bảng việc duy nhất** (đã gộp `SPRINT_TASKS.md` cũ).

## Bàn giao Trang 3 · Căn cứ bí mật

- Nhánh `task/trang3-can-cu-bi-mat` nối trên `task/trang2-thuyen-giay@8c9b8d4` (`origin/dev@9eb09b4`) để dùng chung cách canh ảnh, chụp lại và chốt ảnh. Khi tích hợp cả hai Trang, gộp Trang 2 trước hoặc tích hợp theo lịch sử nhánh này. Chưa gộp vào `dev` hoặc `main`.
- [GDD Trang 3 đã duyệt](../gdd/TRANG_3_CAN_CU_BI_MAT.md) là nguồn thoại cho [mạch chính](../../src/content/days/d_g07_02.ts). Xưng hô theo [Phụ lục E](../gdd/scripts/KICH_BAN_DEMO_M1_M2_v1.md#e-xưng-hô-chủ-dự-án-chỉ-đạo-1911).
- Mạch chơi `q_m1_main_03` giữ ID `s01–s07` để đọc bản lưu. Các bước mới tách cuộc gặp Châu, Đức, hai nhánh đầu, bong bóng cho Hạ và Châu, câu đáp sau Điều 2 và lựa chọn kết. Quân dẫn qua lối sân sau, đợi khi Player tụt lại rồi dẫn tiếp sau cuộc gặp Châu. Hạ và Châu giữ hai vị trí lệch sau Player, thu khoảng cách ở lối hẹp. Cả nhóm tập hợp quanh Đức trước lời thoại đầu tiên. Hai minigame giữ cơ chế, nội dung ghép Điều 4 và 5 khớp GDD.
- Châu đứng ở khoảng đất trống ngoài cụm cỏ sân sau. Tuyến Quân qua phần sân rộng ngoài ghế đá. Khi Player cố tình đổi hướng ở ghế, các bạn giữ lối vòng đang đi và có điểm đứng trống để bắt kịp nếu bị chặn lâu.
- Quân xét vị trí dọc theo tuyến. Khi Player đã vượt qua lối mở hoặc vượt trước trên đường vào căn cứ, Quân đi tiếp dù khoảng cách thẳng đang lớn. Các ca kiểm trên bản đồ thật gồm đứng lại phía sau, rẽ xa, trở về gần hoặc trước Quân, vượt qua lối mở và vượt trước ở chặng thứ hai.
- Ảnh biển ở `s07` lưu vào `alb.d.g07.02.01`. Player có thể kéo/zoom. **Giữ ảnh này** mở khi thấy trọn mặt biển với kích thước đủ đọc. **Chụp lại** giữ góc vừa canh. Ba lựa chọn cuối là lời đáp và hội tụ về suy nghĩ kết Trang.
- Mở đầu Trang 3 tại `/?play=1&day=d.g07.02` trên bản dev của nhánh. Kiểm riêng ảnh bằng `/?play=1&day=d.g07.02&step=q_m1_main_03.s07`. Bộ kiểm thử trình duyệt ở [trang3.spec.ts](../../tests/e2e/trang3.spec.ts).
- Đã kiểm typecheck, build Vercel production và bản đồ 6 khu. Ba ca Playwright đạt, gồm hai nhánh hội thoại, hoàn thành cả hai minigame, chụp lại và giữ ảnh bằng chuột, cùng thao tác tương đương trên màn hình cảm ứng ngang giả lập. Lượt unit toàn repo có 1.406 ca đạt, 6 bỏ qua và 3 ca vượt ngưỡng thời gian khi chạy đồng thời. Hai nhóm kiểm UTF-8 và walk field đã đạt cả 13 ca khi chạy riêng. Chưa thử trên điện thoại thật.

## Chốt phiên Trang 2 · Thuyền giấy dưới mái hiên

- Nhánh `task/trang2-thuyen-giay` dùng nền `dev@9eb09b4`. Trạng thái bàn giao là Preview để chủ dự án chơi thử. Chờ phản hồi từ thiết bị thật trước khi gộp.
- `b69e22f` cập nhật luồng Đức gọi vào trú mưa → gặp Hạ và Quân → chọn **Vẽ tranh** hoặc **Gấp giấy** → ghi một trong ba nỗi buồn → chụp năm thuyền → đua và chào sau hồi trống. Châu đứng dưới mái hiên.
- `ff8a677` mở khung ngắm trực tiếp ở rãnh. Giữ và kéo chuột hoặc kéo một ngón để canh góc. Chụp lấy đúng góc đang thấy. Thiếu thuyền thì khóa **Giữ ảnh này**. **Chụp lại** giữ góc vừa canh.
- `95bebca` giữ nguyên thẻ lời dẫn gốc trong 3 giây trên ảnh mái hiên mưa. Hai dòng là “Lớp 7. Một chiều mưa.” và “Giờ ra chơi, mưa đổ ào xuống sân.” Thẻ hiện trước câu Đức gọi Player vào trú mưa. Đã kiểm thứ tự trên Vercel Preview.
- `c3ee4c5` đồng bộ lời thoại ở [kịch bản Trang 2](../../src/content/days/d_g07_01.ts) theo [GDD gốc §2.3](../gdd/01_NARRATIVE_AND_SCENES.md#23-quy-tắc-xưng-hô-confirmed-1911--thay-quy-tắc-cậu--tớ-cho-cả-nhóm) và [Phụ lục E](../gdd/scripts/KICH_BAN_DEMO_M1_M2_v1.md#e-xưng-hô-chủ-dự-án-chỉ-đạo-1911). Đức dùng **tao – mày** với nhóm bạn cũ, **tớ – cậu** với Hạ và Quân, và tự xưng **tớ** trước cả nhóm. Châu dùng **tui – ông/bà**, Hạ xưng tên, Quân dùng **tớ – cậu**, Player đổi theo người đối diện và dùng **mình** khi nói với cả nhóm hoặc ghi nỗi buồn. Đã kiểm 20 ca nội dung và thoại, gồm cả hai nhánh **Vẽ tranh** và **Gấp giấy**.
- [Vào đầu Trang 2](https://kndmst-git-task-trang2-thuyen-giay-game-kndmst.vercel.app/?play=1&day=d.g07.01) · [Vào thẳng đoạn chụp thuyền](https://kndmst-git-task-trang2-thuyen-giay-game-kndmst.vercel.app/?play=1&day=d.g07.01&step=q_m1_main_02.s07).
- Đã kiểm bản sửa camera bằng typecheck, 18 ca unit và 2 ca Playwright Trang 2. Preview đã qua kiểm thử kéo bằng ngón tay, chụp lại và giữ ảnh đủ năm thuyền ở chế độ giả lập điện thoại ngang. Ca Playwright dùng **Bỏ qua** cuộc đua để kiểm đoạn kết. Còn chờ nghiệm thu trên điện thoại thật.


## Chốt phiên 30/11 (đợt sau) — NPC nền, khung thoại, Hộp Kỷ Vật (đã gộp `dev`)
- **Đã gộp** `feat/polish-npc-dialogue-hub` vào `dev` theo lệnh chủ dự án ("gộp và chốt phiên"), sau khi gộp `dev` @`2e22157` vào nhánh (không xung đột). Chưa đụng `main`.
- **Có gì:**
  - NPC nền (học sinh, thầy cô) dựng từ `buildCharacter`, không có mặt, có va chạm. Sân đông lúc ra chơi và tan trường; ngày mưa ngoài lớp chỉ vài người đứng ở hành lang; trong lớp chỉ ngồi hai hàng cuối. Vị trí và lịch: `src/config/backgroundNpcs.ts` (nhãn PROPOSED).
  - Lời dẫn: bấm lần 1 hiện đủ câu, lần 2 đóng ngay. Hộp Kỷ Vật còn một thanh chú thích phía trên. Phòng 2026 không có model nửa người. Khung thoại to hơn.
  - Câu thoại có `thought: true` thì ẩn model nửa người. **Chưa gắn câu nào** — chủ dự án rà content rồi chốt.
- **Ký ức nhòe đang tắt** (`MEMORY_RECALL_CONFIG.enabled=false`, đã có trên `dev` từ `0bbc6e8`). **Đừng bật lại khi chưa sửa lỗi kẹt:** `questEngine` đặt `ctx = null` trước khi phát `day_completed` nên `dayController` không hiện nút E; riêng Trang 1 và 4 vật kỷ niệm còn thiếu trong `interactables` của Ngày.
- **Đã chạy trên bản gộp:** `tsc` đạt · `npm test` 741 đạt / 2 bỏ qua · `validate:world` 0 lỗi · `npm run build` và bản `production` đạt · e2e `--workers=1` **52 đạt / 9 đỏ / 1 bỏ qua**.
- **9 ca e2e đỏ — đều đỏ cả trên `dev` nguyên bản, chưa sửa, chưa tìm nguyên nhân:**
  - Mới thấy ở lượt e2e đầu tiên sau phần điều khiển/hướng dẫn (đỏ trên `2e22157`): `checklist.spec.ts:17` (không thấy bảng việc nhỏ) · `game.spec.ts:93` (Daily Trang 1 ra `missed` thay vì `completed`) · `world.spec.ts:491` (ngang 844×390: quá hạn khi đo vị trí, dòng 500). **Nên xem trước bản đo** — chưa biết lỗi ở game hay ở test.
  - Đã đỏ từ trước (tái hiện trên `aeb0682`): `game.spec.ts:342` · `hub.spec.ts:62` · `nav_selfie.spec.ts:7` · `world.spec.ts:391`, `:674`, `:908`.
- **Chưa kiểm:** FPS laptop thật (sân thêm nhiều người) · chơi tay bản gộp cuối (hướng dẫn mở đầu Trang 1 cùng NPC nền) · bản preview Vercel.
- **Cần để ý:** ở hành lang lúc mưa, khi script dịch chuyển vào rồi quay dọc hành lang thì màn hình xám một màu; đi bộ vào và nhìn thẳng thì bình thường. Chưa thử xoay tay.
- **Chờ chủ dự án:** danh sách câu suy nghĩ · có thêm bạn ngồi hàng cuối ở Cảnh 3 Trang 1 ("đang giờ học") không (đề xuất: có).

## Chốt phiên 30/11 — điều khiển, camera, hướng dẫn (đã gộp `dev`)
- **Đã gộp** `feat/controls-story-ux` vào `dev` (merge `99bfb66`), chủ dự án chơi thử và duyệt. Chưa đụng `main`.
- **Có gì:** thẻ bối cảnh hiện ngay khi vào Ngày · đầu Trang 1 có thoại hướng dẫn từng bước (chạy → chụp → xoay camera) rồi Đức tự chạy tới · bong bóng thoại trên đầu NPC · nút tròn báo đi bộ/chạy, nút "Chụp" trên cảm ứng · bố cục điện thoại dọc/ngang và laptop. Chi tiết: [`../CONTROLS_AND_TUTORIAL_NOTES.md`](../CONTROLS_AND_TUTORIAL_NOTES.md) mục 3b; số và câu chữ ở `src/config/opening.ts`.
- **Đã chạy trên bản gộp:** `tsc` đạt · `npm test` 720 đạt / 2 bỏ qua · `validate:world` 0 lỗi · `npm run build` đạt.
- **Chưa chạy:** Playwright E2E (bot đã sửa để qua hướng dẫn nhưng chưa chạy).
- **Còn treo:** `feat/test-classroom-hopscotch` không thuộc lần gộp này (`feat/polish-npc-dialogue-hub` đã gộp sau, xem mục trên); khi gộp cần kiểm lại với phần trên. Việc dở phòng 2026 (`hubScene.ts`, `room.ts`, `room-art/`) nằm trong `git stash` nhãn `WIP-controls-story-ux` trên máy chủ dự án — đừng xóa stash.

## Nhánh
| | Nhánh | Ghi chú |
|---|---|---|
| Làm việc chính (code + tài liệu hiện hành) | `feat/sprint-0412` | Mỗi task: worktree riêng, nhánh `task/<mã>-<tên>`, PR vào đây |
| Tài liệu cũ | `docs/sync-approved-gdd-v1` (`1ebafb3`) | Đã gộp vào nhánh trên |
| Asset cũ | `feature/asset-workshop` (`51baf28`) | **Không gộp** cho nhân vật (D3, 22/11) |

Không gộp vào `main` khi chủ dự án chưa đồng ý. Không `push --force`.

## Mục tiêu bản đo
Hạn xong bản chơi thử: **05/12/2026** (chốt 29/11). Kỳ đo: **06–15/12** (chốt 29/11). *(Phạm vi mới nhất: CLAUDE.md §3 — Mốc 1 = Hub 2026 + Trang 1→4; dòng phạm vi bên dưới là bản 22/11 đã thay.)* Báo cáo mới nhất: [`AUDIT_VKU_2026-11-29.md`](AUDIT_VKU_2026-11-29.md).
Phạm vi (chủ dự án chốt 22/11): **Mốc 1 đầy đủ (Trang 1→4) + Mốc 2 chỉ tuyến Main (Trang 5→9)**, kết demo sau Trang 9 (có timeskip ngắn trước đó). Side/Daily, Khu Vui Chơi, Tầng B: cắt hoặc stub, không vào production. Thiết kế đầy đủ vẫn nằm trong `docs/gdd/`.
Asset (D3): mọi asset mới dựng bằng **Procedural Three.js**, không Blender; chỉ dùng lại GLB đã có ở `public/assets/`.

## Luồng chơi hiện tại (chạy được)
Phòng 2026 → nhập tên, chọn nam/nữ → Hộp Kỷ Vật → chọn kỷ vật đang sáng → Ngày ký ức trên bản đồ trường (6 khu, camera thứ ba) → chuỗi quest Main → chụp ảnh → về phòng → trang Album hiện rõ, kỷ vật lên kệ → điện thoại, gửi tin → ghi hoàn thành → thẻ phản hồi.
Mở bằng `npm run dev` rồi vào `/?play=1`. Chi tiết từng điểm chuyển: `DEMO_AUDIT.md` mục 2.

## Trạng thái (kiểm 22/11)
**Đã chạy thật:** `tsc` đạt · `npm test` 266 đạt / 1 bỏ qua · `validate:world` 6 khu 0 lỗi · e2e `--workers=1` 37 đạt / 1 bỏ qua (~32 phút) · build production đạt, sạch công cụ test.
**Đã có:** 4 Trang Mốc 1 với thoại đã duyệt (chủ dự án chấp nhận 22/11), chơi được bằng bot e2e.
**Đang chặn:** khung minigame chỉ là thẻ một nút "Xong" · Trang 5–9 chưa có dữ liệu · form phản hồi chưa có câu hỏi và chưa có nơi ghi · bản `production` chưa khai Trang nào · bản lưu v2 sẽ xóa tiến trình nếu tăng phiên bản.
**Chưa xác minh:** FPS trên laptop thật · bản preview Vercel · Firestore thật · touchpad và cảm ứng thật · chưa chơi tay từng Trang.

## Link tương đối
- Thiết kế: [`../gdd/00_MASTER_GDD.md`](../gdd/00_MASTER_GDD.md) · [`01_NARRATIVE_AND_SCENES.md`](../gdd/01_NARRATIVE_AND_SCENES.md) · [`02_GAMEPLAY_AND_MECHANICS.md`](../gdd/02_GAMEPLAY_AND_MECHANICS.md) · [`03_ASSETS_AND_AUDIO.md`](../gdd/03_ASSETS_AND_AUDIO.md) · [kịch bản](../gdd/scripts/KICH_BAN_DEMO_M1_M2_v1.md)
- Việc: [`../NEXT_SPRINT_TASK_BOARD.md`](../NEXT_SPRINT_TASK_BOARD.md) · Rà soát GDD: [`../GDD_FULL_REVIEW.md`](../GDD_FULL_REVIEW.md) · Nền 3D: [`../BACKGROUND_AUDIT.md`](../BACKGROUND_AUDIT.md) · Kiểm toán cũ: [`DEMO_AUDIT.md`](DEMO_AUDIT.md) · Backlog cũ (lịch sử): [`SPRINT_TASKS.md`](SPRINT_TASKS.md) · Quy tắc repo: [`../../CLAUDE.md`](../../CLAUDE.md) · Nhánh: [`../../WORKSPACE.md`](../../WORKSPACE.md)

## Bắt đầu từ đây
Mở `docs/NEXT_SPRINT_TASK_BOARD.md` → Mục 0 (đã chốt gì) → Mục 1 (bảng task) → thẻ task của mình ở Mục 2, copy khối "Prompt".
**Làm trước:** **N-04 (bản khung `dressing`/`atmosphere`, đẩy trong ngày đầu)**, song song với N-03, N-10. Máy chủ dự án đang ở `feature/asset-workshop` — **đừng đổi nhánh trong thư mục đó**, luôn dùng `git worktree`.
Sau mỗi task: ghi trạng thái và bằng chứng nghiệm thu vào `docs/DEV_SESSION_HANDOFF.md` và cột trạng thái của bảng ở Mục 0.3 trong board.
