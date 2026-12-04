# Nút điều khiển và câu hướng dẫn — để làm màn hướng dẫn di chuyển sau này

Lập 16/11/2026, theo chốt của chủ dự án: **camera luôn là "Chuẩn", người chơi không đổi kiểu camera**.
Tài liệu này ghi lại mọi nút và câu chữ đang có trong game, để sau làm màn hướng dẫn người chơi. Chưa làm màn hướng dẫn.

Nguồn sự thật trong code:
- phím: `CONTROLS` trong `src/config/camera.ts`;
- ngưỡng kéo/chụm/nút tròn: `POINTER_INPUT`;
- câu chữ trên màn hình: `src/ui/game/GameUi.tsx`, `src/ui/game/TouchControls.tsx`.

## 1. Máy tính: bàn phím + chuột hoặc touchpad

| Việc | Cách làm | Ghi chú |
|---|---|---|
| Đi | `W A S D` hoặc 4 phím mũi tên | Hướng đi theo hướng camera |
| Chạy | giữ `Shift` khi đi | |
| Xoay camera | **bấm giữ chuột trái (hoặc phải) rồi kéo** trên chỗ trống: ngang = quay, dọc = hạ thấp/nâng cao camera | Kéo quá 6 px mới xoay; bấm nhanh vẫn là bấm. Góc nghiêng 5–65° (chốt 16/11 tối) |
| Xoay camera bằng touchpad | **vuốt 2 ngón sang ngang** (không cần nhấn) — tay kia vẫn giữ WASD để đi; hoặc nhấn mặt touchpad xuống, giữ rồi kéo | Thêm 16/11 chiều. Chưa xác nhận trên touchpad thật. Thấy xoay ngược chiều → đổi dấu `wheel_look.px_scale` |
| Lại gần / ra xa | lăn chuột · touchpad: **vuốt 2 ngón lên/xuống** hoặc **chụm 2 ngón** | Giới hạn 3,5–8 m. Mỗi lần vuốt chỉ theo một hướng (ngang = xoay, dọc = phóng) |
| Tương tác (nói chuyện, nhặt, xem) | `E`, hoặc bấm chuột vào người/vật | Khi có gợi ý `[E] …` dưới màn hình |
| Đọc tiếp thoại | `Space` hoặc bấm vào khung thoại | Khung thoại ghi "Space ▸" |
| Chọn câu trả lời | phím số `1`, `2`, `3`… hoặc bấm vào lựa chọn | |
| Tạo dáng khi chụp ảnh hẹn giờ | `Space` hoặc nút "Tạo dáng" | Chạy vào vòng sáng trước |
| Sổ tay | `J` (hoặc `Tab`), nút "Sổ tay" góc trên phải | |
| Menu | `Esc`, nút "Menu" góc trên phải | |
| Phòng 2026 | **đi lại góc nhìn thứ nhất** (như `feat/hub-2026`): `W A S D`/mũi tên đi theo hướng đang nhìn, giữ `Shift` chạy; **rê chuột** về phía nào thì nhìn về phía đó (không cần bấm, giới hạn ±65° ngang, không quay vòng); cảm ứng: kéo màn hình để nhìn. Lại gần đồ vật đang nhìn → `E` hoặc bấm chuột để tương tác; Hộp Kỷ Vật mở cận cảnh 3D, bấm món đang sáng; `Esc` đóng hộp / mở menu | Camera đi lại, có va chạm với tường và đồ đạc (số liệu ở `src/config/hubRoom.ts`). Thay "Camera cố định" từ K2 (24/11) |
| Máy ảnh tự do | nút "Máy ảnh" góc trên phải (cảm ứng: nút tròn "Chụp" phía trên nút E) | Mở khung ngắm; mọi thao tác trong đó là nút trên màn hình. `C` / `Esc` chỉ là lối tắt ngầm. Xem mục 2b |
| Album | nút "📔 Album" góc trên phải — mở được cả ở phòng 2026 lẫn trong Trang | Tab "Kỷ niệm" (sổ cốt truyện) và "Khoảnh khắc tự do" (ảnh tự chụp) |

**Dòng hướng dẫn đang hiện dưới màn hình:**
> `WASD` đi · `Shift` chạy · `E` tương tác · Kéo chuột để xoay camera · lăn chuột để phóng · touchpad: vuốt 2 ngón ngang để xoay, dọc để phóng

## 2. Điện thoại / máy tính bảng (cảm ứng; dọc và ngang)

| Việc | Cách làm | Ghi chú |
|---|---|---|
| Đi | **chạm bất kỳ đâu ở góc dưới trái** — nút tròn hiện ngay dưới ngón tay, kéo để đi | Kéo sát mép = chạy (≥ 85% bán kính). Thả tay nút về chỗ cũ. Thêm 16/11 tối ("nút tròn nổi"); tắt bằng `joystick.floating = false` |
| Xoay camera | **kéo một ngón** trên chỗ trống (ngoài góc dưới trái): ngang = quay, dọc = hạ/nâng camera | Làm được cùng lúc với nút tròn (2 ngón khác nhau) |
| Lại gần / ra xa | **chụm 2 ngón** | |
| Tương tác | **nút tròn vàng "E"** góc dưới phải, kèm chữ gợi ý | Chỉ hiện khi đứng gần thứ tương tác được |
| Đọc tiếp thoại | chạm vào khung thoại | Khung ghi "Chạm ▸" |
| Chọn câu trả lời | chạm vào lựa chọn | |
| Tạo dáng | nút "Tạo dáng" | |
| Sổ tay, Menu | nút góc trên phải | Ẩn chữ phím `J`, `Esc` trên cảm ứng |

Nút tròn và nút E chỉ hiện khi người chơi đang dùng cảm ứng (máy chỉ có màn cảm ứng, hoặc vừa chạm vào màn hình).

**Dòng hướng dẫn đang hiện:**
> Kéo nút tròn để đi · Kéo màn hình để xoay · Chụm 2 ngón để phóng

## 2b. Máy ảnh tự do (01/12, nhánh `feature/camera-album-revamp`; luồng Chân máy 3 bước cập nhật 04/12 ở `feature/photo-tripod-expressions`, chờ chủ dự án chơi thử)

| Nút | Việc |
|---|---|
| ✕ | Đóng máy |
| Thanh giữa (pin · tỉ lệ · zoom) | Bấm để về zoom 1.0× |
| Cầm tay / Chân máy | Cầm tay: góc nhìn thứ nhất, ẩn nhân vật (**ảnh chụp từ mắt nhân vật nên mình không có trong ảnh**; muốn có mình thì dùng Chân máy). Chân máy (04/12, luồng 3 bước): **1 Canh góc** (kéo, zoom, chọn khung/màu; chưa thấy mình) → nút đỏ **Đặt máy** (không đếm giờ) → **2 Canh mình trong khung**: nhân vật đứng sẵn trong khung, quay về máy, góc **Qua ống kính** nên thấy đúng tấm ảnh sẽ chụp; đi lại, đổi dáng/mặt/giờ thấy ngay; đứng lại là vào thế → nút đỏ **Chụp** (có `5s` trong nút) → **3 Chụp & chạy về**: máy nhớ chỗ đứng, nhân vật ra cạnh máy, vòng sáng ở chỗ đã canh, bạn tự chạy về (chỉ giữ đi tới là tới nơi); nút thành **Hủy hẹn giờ** (hủy → về bước 2). Chụp khi đang ở ngoài khung thì chỉ đếm giờ tại chỗ (chụp bạn bè). Đã đặt máy thì nút Chân máy thành **↺ Đặt lại** (phòng 2026 chỉ có cầm tay) |
| Dải bước (chỉ chân máy) | `1 Canh góc › 2 Canh mình trong khung › 3 Chụp & chạy về`, bước hiện tại sáng và không tự mờ (`data-testid="cam-steps"`, `aria-current="step"`). Laptop: giữa thanh trên và khung ảnh (dưới 1100 px rộng dùng nhãn ngắn). Điện thoại ngang: chỉ nhãn ngắn của bước hiện tại (`2/3 Canh mình`) trong cột trái; **ẩn** ở màn cao ≤ 319 px (800×300, không đủ chỗ) và ở 400–411 px khi đã đặt máy |
| Lời nhắc (`cam-hint`) | Đổi theo bước, nói việc kế tiếp: bước 1 "Kéo … canh góc. Ưng rồi thì bấm Đặt máy.", bước 2 "Đi lại để chọn chỗ đứng, chọn dáng và mặt. Ưng rồi thì bấm Chụp.", bước 3 "Chạy về vòng sáng trước khi hết giờ". Điện thoại ngang không hiện lời nhắc (đã có nhãn bước). Chữ ở `PHOTO_TEXT` |
| Qua ống kính / Nhìn quanh, Xoay người | Chỉ khi đã đặt máy. Bước 3 mặc định "Nhìn quanh": thấy chân máy, đèn nháy, vòng sáng chỗ nên đứng và ô **Ống kính**. Quay lệch máy quá 30° thì nút xoay thành **Quay mặt lại** (một chạm) |
| Ô Ống kính | Chỉ khi đã đặt máy và đang "Nhìn quanh": hình thật từ chân máy ở góc màn, đúng tỉ lệ và màu đã chọn, có lưới và nhãn **Ngoài khung / Đã vào khung / Đã vào thế**. Nhãn này cũng hiện ngay trên ảnh ở bước 2 (qua ống kính). Vẽ tối đa 15 lần/giây (cảm ứng 10) và tối đa một lần mỗi 3 khung, không có viền nét, cạnh dài ≤ 360 px (`tripod.pip`) |
| Vào thế | Bước 2: đứng lại trong khung 0,25 giây là vào thế. Bước 3: tới gần chỗ đã canh thì dính (đúng chỗ, hướng, dáng; `tripod.snap`). Nút **✨ Vào thế** (máy tính thêm `Space`) làm ngay. Bước đi tiếp là thôi dáng |
| ? Hướng dẫn | **TẠM ẨN từ 05/12 (chủ dự án yêu cầu): không có nút, không tự mở, ở cả hai chế độ. Bật lại: `help_enabled: true` trong `src/config/photoMode.ts` (và sửa một unit test đang kiểm trạng thái ẩn).** Khi bật: Bảng Hướng dẫn hai chế độ (mở theo chế độ đang dùng), có nút lớn **Đã hiểu** (luôn thấy, ≥ 44 px, chỉ phần chữ cuộn). **Lần đầu mở máy trên mỗi trình duyệt bảng tự hiện** (cả phòng 2026), ghi cờ `vky_camera_help_seen` trong localStorage (`src/game/photoHelpSeen.ts`; bị chặn lưu thì lần sau hiện lại). Mở bảng thì hủy hẹn giờ và nhân vật về chỗ đã canh. Laptop: pill "? Hướng dẫn". Điện thoại ngang: nút tròn vàng 44 px cạnh ô trạng thái, hiện ở Cầm tay/bước 1/bước 2, ẩn khi đang đếm hoặc khi đang "Nhìn quanh" (nhường chỗ ô Ống kính). e2e đặt sẵn cờ này qua `use.storageState` trong `playwright.config.ts` |
| Khung / Màu / Tạo dáng / Hẹn giờ | Dock dưới đáy; mỗi lúc mở một dải chọn, bấm ra ngoài hoặc bấm chụp thì đóng. Hẹn giờ (3/5/10 giây) chỉ ở chân máy |
| Tạo dáng | **Mình / Bạn bè** × **Dáng / Mặt**. Mặt: Theo dáng, Cười, Nháy mắt, Cười tít, Ngại, Điềm tĩnh, Dỗi, Ngạc nhiên; đã chọn thì đổi dáng không ghi đè; đóng máy thì về Theo dáng. Cầm tay chỉ có phần Bạn bè (khi có bạn đứng gần) |
| Nút tròn hai vòng | Cầm tay: Chụp. Chân máy: **Đặt máy** → **Chụp** (5s) → **Hủy hẹn giờ** |
| ＋ / － | Zoom (lăn chuột, chụm 2 ngón cũng được) |
| Đi lại | Cảm ứng: nút tròn ảo góc dưới trái. Máy tính: WASD (không hiện nút tròn); kéo chuột để ngắm |
| 📔 số ô | Sang tab ảnh tự chụp trong Album |

- Đang cầm máy thì thanh "Tự do di chuyển · Đi tiếp" bị ẩn và lệnh đi tiếp bị chặn; đóng máy thì hiện lại.
- Chân máy: đi lại tự do trong 8 m quanh máy (vùng đệm 1,1 m đã bỏ 04/12; `min_radius` chỉ còn dùng khi chọn chỗ đứng); camera cách tâm đầu dưới 0,95 m thì tạm ẩn nhân vật.
- Bạn đứng gần: trong 6 m quanh máy, cùng tầng (`friends.radius`). Mặc định **Hưởng ứng** (mỗi người một dáng, quay về máy); có thể chọn một dáng chung hoặc **Để nguyên**. Bạn đang ngồi vẫn ngồi. Đóng máy hoặc cốt truyện cần diễn viên thì trả lại ngay. NPC nền không tạo dáng.
- Camera bám theo bị tường che: giữ tối thiểu 1,05 m, thiếu chỗ thì nâng camera lên cao (`CAMERA_SAFE` trong `src/config/camera.ts`).

Sau khi chụp: Lưu vào Album, Tải xuống (`.jpg`), Chia sẻ (Web Share → chép vào clipboard → nhắc tải xuống), Chụp tiếp (đang dùng chân máy: **Chụp lại** → về bước 2 ở chỗ cũ, máy đứng nguyên, và **Đặt lại chân máy** → về bước 1; năm nút phụ xếp 3 + 2 giãn đều), Thoát.
Bộ nhớ: 10 ô; +5 khi lần đầu làm xong hết bảng "Việc nhỏ trước giờ tan trường"; +5 đổi "Thẻ Nhớ Mở Rộng" (150 Xu, ví minh họa). Số liệu và chữ ở `src/config/photoMode.ts`.
Ảnh chỉ nằm trên máy người chơi (IndexedDB); xóa tiến trình thì mất.

### Sổ "Khoảnh khắc tự do" (tab trong Album)
- Cùng khung sách, thanh Sticker và Giấy & Bìa với tab Kỷ niệm. Mỗi trang 2 ô **cố định**: xóa ảnh thì ảnh khác không dồn chỗ, ảnh mới vào ô trống đầu tiên. Điện thoại dọc xem từng trang một.
- Bấm ảnh để xem lớn: Tải xuống, Chia sẻ, Xóa (bấm 2 lần), Trang trí (quote ≤ 80 ký tự, 3 kiểu chữ, 4 kiểu khung, băng dính, nghiêng ±8°).
- "＋ Thêm ghi chú / quote": mảnh ghi chú ≤ 120 ký tự, kéo để dời, bấm để sửa; để trống thì tự bỏ.
- Sticker khóa chỉ dán thử (không lưu), như tab Kỷ niệm.
- Tải xuống / Chia sẻ trong sổ chọn một trong ba bản (**Gửi đi**): **Ảnh gốc** (mặc định) · **Ảnh có khung** (khung, băng dính, quote, góc nghiêng, trên giấy của sổ) · **Cả trang sổ** (2 ảnh trên trang cùng ghi chú và sticker, xếp như đang thấy trên máy đó). Sticker/giấy đang xem thử không vào ảnh. Tên file thêm `-co-khung` / `-trang-so`.

## 3. Gợi ý nội dung màn hướng dẫn sau này (CHƯA LÀM — chờ duyệt)
Đây là ghi chú để thiết kế, không phải nội dung đã chốt. Câu chữ thật do nhóm thiết kế viết.
- Nên hiện theo thiết bị đang dùng (máy tính khác điện thoại). Game đã biết thiết bị qua `UiState.device` (`'keyboard'` | `'touch'`).
- Các ý cần dạy, theo thứ tự: đi → xoay camera → lại gần/ra xa → tương tác (E) → Sổ tay/Menu.
- Riêng touchpad: dạy "vuốt 2 ngón sang ngang để xoay, lên/xuống để phóng" — vừa giữ WASD vừa vuốt được.
- Hiện lại được từ Menu.
- Không gửi thông tin thiết bị hay bước hướng dẫn vào analytics nếu chưa duyệt (không thêm event mới).

## 3b. Đã làm 29/11 (nhánh `feat/controls-story-ux`, chờ chủ dự án chơi thử)
- Đầu Trang 1: thẻ bối cảnh → thoại "Hướng dẫn" từng bước (chạy → chụp ảnh → xoay camera) → 5 s sau Đức tự chạy tới → lời dẫn rơi vở → thoại.
- Bắt buộc làm đúng việc của bước đang hiện mới được khen rồi qua bước; làm trước lượt không tính. Không có nút bỏ qua và không tự đóng.
- Chốt chặn kẹt: một bước làm quá 30 s không được mới hiện "Không làm được? Qua bước này" (chỉ qua bước đó).
- Máy tính: khung ở giữa-dưới, có hình phím/chuột. Cảm ứng: khung ở trên, ngón tay chỉ cách làm + viền sáng quanh nút.
- Số giây, ngưỡng và câu chữ ở `src/config/opening.ts`; logic ở `src/game/runtime/openingRunner.ts`.
- Bong bóng "…" trên đầu NPC đang có chuyện để nói. Nút tròn ảo hiện chữ "Đi bộ" / "Đang chạy" và vòng ngưỡng chạy.
- Chưa làm: hiện lại hướng dẫn từ Menu; dạy lại gần/ra xa, E, Sổ tay.

## 4. Tính năng đang TẮT (code còn, bật lại được)
Bật trong `CAMERA_OPTIONS` (`src/config/camera.ts`). Bản test có thể bật tạm bằng `?camtest=1`, chỉ để chạy test tự động.

| Tùy chọn | Khi bật thì có | Phím |
|---|---|---|
| `allow_mode_switch` | Nút "Camera Chuẩn/A/B" góc trên phải + nút trong Menu. **A** = giữ chuột phải để xoay; **B** = bấm vào màn hình để khóa chuột, Esc để thả | `V` |
| `allow_free_look` | "Nhìn tự do bằng touchpad" trong Menu: bấm vào màn hình để khóa chuột, rồi lướt touchpad (không nhấn) là xoay; Esc để thả | `L` |

Khi đang tắt: bản lưu cũ có kiểu A/B hoặc đã bật Nhìn tự do đều được đưa về "Chuẩn" và tắt Nhìn tự do khi mở game.
