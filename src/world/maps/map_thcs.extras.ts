/**
 * World Extras của map_thcs (N-04) — thêm bằng code, KHÔNG xuất lại Blender (quyết định D3).
 * Toạ độ: mét, x sang phải (đông), z về phía nam, y lên. Bố cục gốc: tools/blender/world/gen_map_thcs.py (dict L).
 *
 * BG-1 "Căn cứ trong trường": bãi đất + Căn cứ thành SÂN SAU của trường.
 *  - mở lối ở tường rào phía đông sân (x = 26, z −14…−10): tắt vật cản + ẩn tường GLB `wall_fence_east`, dựng lại 2 đoạn có khe;
 *  - chặn lối ngõ → bãi đất (x 31…35, z 18): tường sân sau chạy liền qua khe này;
 *  - tường rào sân sau bao bãi đất + Căn cứ; nhà kho cạnh lối vào Căn cứ.
 * Phần để nhìn dựng ở src/world/dressing/sets/backyard.ts từ CÙNG hằng số `BACKYARD` bên dưới.
 */
import { boxCollider, cameraPair, marker } from '../extras';
import type { ExtraCollider, WorldExtras } from '../types';

const Z = { classroom: 'zone.thcs.classroom', corridor: 'zone.thcs.corridor', yard: 'zone.thcs.yard', gate: 'zone.thcs.gate', field: 'zone.thcs.field', base: 'zone.thcs.base' } as const;
const CORRIDOR_Y = 0.15;          // sàn hành lang + lớp học cao hơn sân 0,15 m
const PI = Math.PI;

/**
 * Marker Mốc 2 (N-04b) — đúng 16 mã của hợp đồng ở docs/handoff/NEXT_BATCH_2026-11-23_N14-N23.md mục 2.
 * Quy ước: `itr.`/`spot.` là CHỖ ĐỨNG (có sàn, ngoài vật cản), `facing` = hướng người đứng nhìn (0 = +z nam, π/2 = +x đông).
 * Đồ vật chưa có trong GLB (cột rổ, tivi, hòm thư, lều, lửa trại) do task đạo cụ dựng; ghi chỗ đặt ngay cạnh từng marker.
 */
export const M2_MARKERS = [
  // Trang 5 — Lên lớp 8
  ...cameraPair('cam.thcs.m2_opening', Z.yard, [4, 0.5, 6.6], [4, 2.0, 1.0]),                    // ảnh khai giảng: máy thấp, ngửa lên (hàng spot.thcs.yard_group_1…4 + trời + cột cờ)
  marker('interact', 'itr.thcs.chalk_box', Z.classroom, [0, CORRIDOR_Y, -28.4], -PI / 2),        // hộp phấn trên bàn giáo viên (−0,7; −28,4); đứng giữa bàn và bảng, nhìn sang bàn
  ...cameraPair('cam.thcs.m2_caro_board', Z.classroom, [-3.8, 1.65, -26], [1.0, 1.7, -26]),       // nhìn thẳng bảng đen (rộng 4,3 m lọt khung ở fov 40)
  marker('spot', 'spot.thcs.guard_corridor', Z.corridor, [1.4, CORRIDOR_Y, -20.8], -PI / 2),     // bác bảo vệ ngoài cửa lớp, nhìn về cửa (x −1,6…−0,4)
  // Trang 6 — Valentine
  marker('spot', 'spot.thcs.library_porch', Z.corridor, [19.2, CORRIDOR_Y, -20.5], 0),           // hiên phòng cuối dãy (cửa x ≈ 20,4) coi là thư viện; GLB chưa có biển thư viện
  marker('spot', 'spot.thcs.phuong_root', Z.yard, [-10.2, 0, -5.0], 1.06),                         // gốc phượng (−12; −6), lưng tựa bồn cây, nhìn ra sân
  marker('interact', 'itr.thcs.m2_mailbox', Z.base, [45.8, 0, -28.0], -1.75),                      // hòm thư đứng ĐÚNG chỗ này, mặt quay về bàn Căn cứ (43; −28,75)
  ...cameraPair('cam.thcs.m2_valentine_group', Z.base, [42.5, 1.0, -28.6], [46.6, 0.9, -29.4]),   // máy đặt trên bàn Căn cứ; hòm thư bên phải khung, nhóm trước chòi
  marker('interact', 'itr.thcs.m2_hoop', Z.yard, [-29, 0, -14], -3 * PI / 4),                     // chỗ ném; cột rổ (chưa có trong GLB) ở góc tây bắc sân, ~2 m trước mặt
  // Trang 7 — Báo tường
  ...cameraPair('cam.thcs.m2_newspaper', Z.classroom, [-6, 1.8, -27.3], [-6, 1.75, -29.8]),       // nhìn thẳng góc báo tường (itr.thcs.wall_news)
  // Trang 8 — Rã băng
  marker('interact', 'itr.thcs.m2_grocery_tv', Z.gate, [-4.4, 0, 28.3], 0),                       // tivi đặt ở mép đông quầy tạp hóa (≈ −4,4; 29,4), quay ra ngõ
  ...cameraPair('cam.thcs.m2_tv_group', Z.gate, [-4.4, 1.45, 23.8], [-4.4, 1.1, 28.6]),           // nhìn về tiệm: nhóm ngồi trước, tivi + mái hiên phía sau
  marker('interact', 'itr.thcs.m2_tent', Z.field, [40.5, 0, 9], -PI / 2),                          // trước cửa lều; lều dựng phía tây marker (≈ 38,5; 9)
  marker('interact', 'itr.thcs.m2_campfire', Z.field, [44.5, 0, 0.5], 0, 2.5),                     // TÂM lửa trại chung (N-13 đặt lửa ở đây)
  ...cameraPair('cam.thcs.m2_campfire_group', Z.field, [45, 0.8, 9.6], [44.6, 1.0, 1.0]),         // máy đặt trên khúc gỗ (spot.thcs.field_log), lửa trại phía sau nhóm
  // Trang 9 — Vẫn đủ năm đứa
  ...cameraPair('cam.thcs.m2_final_five', Z.yard, [-4.0, 1.3, -4.6], [-10.6, 2.6, -5.8]),         // nhìn về gốc phượng (tán cây lọt khung), hoàng hôn
];

/**
 * R-D0 — marker Trang 1–4 Mốc 1 (MAP-1, MAP-2; kịch bản chốt 25/11 TONG_DUYET_MOC1_HUB_VA_HANH_DONG_THIEU.md).
 * KHÔNG dời marker có sẵn trong GLB (tripod_spot, yard_group…; sửa GLB = Blender, trái D3): thêm mã MỚI, nội dung Trang 4
 * chuyển sang mã mới ở R-D4. `cam.thcs.rainbow` (giữa sân) giữ nguyên tới khi R-D4 đổi xong rồi mới gỡ.
 * Chỗ đứng nhóm: `<…>_group` = vòng sáng của người chơi (giữa), `_1…_4` = 4 bạn (hai đầu lùi 0,25 m thành vòng cung), mặt nhìn máy.
 */
export const M1_MARKERS = [
  // Trang 1 — Cảnh 1 (BUG-T1-B): Đức nhặt vở, dừng trước mặt người chơi vừa xuất hiện (spawn.thcs.yard [3; 11], nhìn bắc)
  marker('spot', 'spot.thcs.notebook_drop', Z.yard, [3, 0, 8.8], 0),
  // Trang 1 — mở màn (29/11): Đức đứng xa phía trước, lệch đông, trong lúc người chơi làm hướng dẫn điều khiển; xong mới chạy tới
  marker('spot', 'spot.thcs.duc_start', Z.yard, [5.5, 0, 3.2], -0.31),
  // Trang 1 GDD v0.4 §6 — tuyến Đức dẫn tới cửa 6A1: sân (đã thăm dò: sàn + không vật cản) → hành lang trước cửa. Xếp theo thứ tự đi.
  marker('spot', 'spot.thcs.t1_route_1', Z.yard, [3.0, 0, -4.0], PI),
  marker('spot', 'spot.thcs.t1_route_2', Z.yard, [0.0, 0, -12.5], PI),
  marker('spot', 'spot.thcs.t1_route_3', Z.yard, [-1.0, 0, -16.5], PI),
  marker('spot', 'spot.thcs.t1_door_wait', Z.corridor, [-1.0, CORRIDOR_Y, -20.3], PI),            // Đức đứng đợi ở ngưỡng cửa (trước khe tường x −1,6…−0,4; tường dày z −21,6…−22)
  // Trang 1 — Cảnh 2: bảng phân lớp + cửa lớp
  marker('spot', 'spot.thcs.class_list_1', Z.corridor, [-5.0, CORRIDOR_Y, -20.5], PI),            // Đức đứng cạnh người chơi trước bảng (itr.thcs.class_list)
  marker('spot', 'spot.thcs.class_door', Z.corridor, [-1.0, CORRIDOR_Y, -20.9], -PI / 2),         // Châu đứng trước cửa lớp (khe tường x −1,6…−0,4) ngoái về phía bảng
  // Trang 1 — Cảnh 3: ba bạn đứng quanh bàn r2c1 (cạnh tường sau, có cửa sổ); mảnh giấy mật lệnh trên mặt bàn
  marker('interact', 'itr.thcs.desk3', Z.classroom, [-6.9, CORRIDOR_Y, -28.4], PI / 2),           // người chơi, phía tây bàn, nhìn về bảng đen
  marker('spot', 'spot.thcs.desk3_1', Z.classroom, [-6.05, CORRIDOR_Y, -29.4], 0),                // Đức, khe giữa bàn và tường sau
  marker('spot', 'spot.thcs.desk3_2', Z.classroom, [-5.2, CORRIDOR_Y, -28.4], -PI / 2),           // Châu, khe giữa dãy bàn 2 và 3
  // Trang 1 — Cảnh 3 (chủ dự án chốt 29/11): đang giờ học, cả ba NGỒI. Người chơi + Đức cùng ghế băng bàn r2c1,
  // Châu ngồi bàn trên (r3c1, gần bảng đen hơn) quay xuống nói chuyện. Ghế băng ở mép tây mỗi bàn (x ≈ cx − 0,25).
  marker('spot', 'seat.thcs.d0601_player', Z.classroom, [-6.3, CORRIDOR_Y, -28.1], PI / 2),
  marker('spot', 'seat.thcs.d0601_duc', Z.classroom, [-6.3, CORRIDOR_Y, -28.7], PI / 2),
  marker('spot', 'seat.thcs.d0601_chau', Z.classroom, [-4.6, CORRIDOR_Y, -28.4], -PI / 2),
  ...cameraPair('cam.thcs.desk3', Z.classroom, [-7.6, 1.45, -27.4], [-6.05, 0.86, -28.4]),        // ĐẨY-MÁY vào mặt bàn (mảnh giấy)
  // Trang 1 — Cảnh 4: bụi cây ven vòng đá cầu (cầu rơi vào); R-B4 dời cụm makeFootbagSpot về itr này
  marker('interact', 'itr.thcs.shuttle_bush', Z.yard, [14.6, 0, 9.2], 0.86),
  marker('spot', 'spot.thcs.shuttle_bush', Z.yard, [13.9, 0, 8.6], 0.86),                         // Châu tới lượm cầu
  // Trang 1 — Cảnh 4 (BUG-T1-B): vòng đá cầu itr.thcs.shuttle_ring (12; 7) — người chơi đối diện Đức, Châu cầm cầu đứng cạnh
  marker('spot', 'spot.thcs.shuttle_group', Z.yard, [12, 0, 8.3], PI),                              // người chơi, nhìn bắc về Đức
  marker('spot', 'spot.thcs.shuttle_group_1', Z.yard, [12, 0, 5.7], 0),                             // Đức, nhìn nam về người chơi
  marker('spot', 'spot.thcs.shuttle_group_2', Z.yard, [13.6, 0, 7.0], -PI / 2),                     // Châu, mép đông vòng, nhìn vào giữa
  // Trang 1 GDD v0.4 §8: Châu đứng cạnh bảng đen chờ người chơi tương tác (dấu tương tác cạnh bảng); Đức = board_group_1
  marker('spot', 'spot.thcs.board_chau', Z.classroom, [-0.5, CORRIDOR_Y, -24.2], PI / 2),
  // Trang 1 — Cảnh 5 (BUG-T1-B): trực nhật — hai bạn trước bảng đen (vách đông lớp, itr.thcs.blackboard), Châu đứng trong cửa lớp
  marker('spot', 'spot.thcs.board_group', Z.classroom, [-0.4, CORRIDOR_Y, -26.6], PI / 2),        // người chơi, nhìn đông vào bảng
  marker('spot', 'spot.thcs.board_group_1', Z.classroom, [-0.4, CORRIDOR_Y, -25.3], PI / 2),      // Đức, cạnh người chơi
  marker('spot', 'spot.thcs.class_door_in', Z.classroom, [-1.0, CORRIDOR_Y, -22.3], PI),          // Châu đeo cặp ở cửa (khe tường x −1,6…−0,4), ngoái về bảng
  // Trang 1 — Cảnh 6–7 (BUG-T1-B): người chơi đứng gần cổng nhìn về bậc thềm tiệm (itr.thcs.grocery_steps); camera góc ba ở phía cổng
  marker('spot', 'spot.thcs.grocery_watch', Z.gate, [-5.6, 0, 24.0], -0.59),
  // Trang 1 — Cảnh 8 (BUG-T1-B): người chơi đứng giữa Đức (spot.thcs.grocery_1) và Châu (spot.thcs.grocery_2) trên bậc thềm,
  // nhìn về máy cam.thcs.grocery (ảnh tự sướng bộ ba)
  marker('spot', 'spot.thcs.grocery_group', Z.gate, [-7.75, 0, 26.4], Math.PI),
  // Trang 2 — Cảnh 4: đứng lùi 2,7 m chụp 5 thuyền ở mép rãnh; Cảnh 5–6: cuối rãnh (thuyền Hạ mắc lại)
  marker('spot', 'spot.thcs.gutter_photo', Z.yard, [-14, 0, -15.4], PI),
  marker('interact', 'itr.thcs.gutter_end', Z.yard, [-6.0, 0, -17.6], PI),                         // vớt thuyền, ký tên lên buồm
  marker('spot', 'spot.thcs.gutter_end_ref', Z.yard, [-5.0, 0, -17.4], -PI / 2),                  // Châu làm trọng tài, nhìn ngược về chỗ thả
  // Chủ dự án 11/12: đứng giữa hai cột (x −14 và −9), tránh bảng phân lớp (x −6,7…−5,3); nhìn ra sân, hai đầu chụm nhẹ vào giữa
  marker('interact', 'itr.thcs.rain_shelter', Z.corridor, [-11.5, CORRIDOR_Y, -20.4], 0, 0.8),
  ...([[-13.0, -20.7, 0.45], [-12.25, -20.5, 0.2], [-10.75, -20.5, -0.2], [-10.0, -20.7, -0.45]] as const).map(
    ([x, z, facing], i) => marker('spot', 'spot.thcs.shelter_' + (i + 1), Z.corridor, [x, CORRIDOR_Y, z], facing)),
  marker('interact', 'itr.thcs.rainbow_photo', Z.base, [49, 0, -25], PI, 1.4),
  // Trang 4 — Cảnh 2–5: ảnh dưới tán phượng, chân máy trên sân
  marker('spot', 'spot.thcs.phuong_group_tripod', Z.yard, [-6, 0, -1.5], PI),
  marker('spot', 'spot.thcs.rainbow_group_tripod', Z.base, [49, 0, -23.5], PI),
  ...cameraPair('cam.thcs.phuong_group', Z.yard, [-6, 1.35, -1.5], [-9.5, 1.48, -5]),
  marker('spot', 'spot.thcs.phuong_group_1', Z.yard, [-10.63, 0, -3.87], -0.83),
  marker('spot', 'spot.thcs.phuong_group_2', Z.yard, [-10.07, 0, -4.43], -0.98),
  marker('spot', 'spot.thcs.phuong_group', Z.yard, [-9.5, 0, -5.0], -1.12),
  marker('spot', 'spot.thcs.phuong_group_3', Z.yard, [-8.93, 0, -5.57], -1.27),
  marker('spot', 'spot.thcs.phuong_group_4', Z.yard, [-8.37, 0, -6.13], -1.42),
  // Trang 4 — Cảnh 7: ảnh cầu vồng ở căn cứ. Cầu vồng ở sky.ts luôn nằm phía bắc máy (theo máy) →
  // máy nhìn thẳng bắc, ngửa 8° (khác ảnh Trang 8: cam.thcs.m2_campfire_group ngang tầm lửa trại).
  // Chủ dự án 11/12: dời cả cụm sang đông, tránh tán cây lớn, để cung cầu vồng nằm trong khoảng trời thoáng.
  marker('interact', 'itr.thcs.field_log_cam', Z.field, [46.3, 0, 12.1], PI),                    // đứng phía nam khúc gỗ đặt máy
  ...cameraPair('cam.thcs.rainbow_log', Z.base, [49.0, 0.62, -23.5], [49.08, 1.27, -28.1]),          // R-D4 khai fov 44
  marker('spot', 'spot.thcs.rainbow_group_1', Z.base, [47.47, 0.0, -27.87], 0.34),
  marker('spot', 'spot.thcs.rainbow_group_2', Z.base, [48.28, 0.0, -28.04], 0.16),
  marker('spot', 'spot.thcs.rainbow_group', Z.base, [49.08, 0.0, -28.1], -0.01),
  marker('spot', 'spot.thcs.rainbow_group_3', Z.base, [49.88, 0.0, -28.0], -0.19),
  marker('spot', 'spot.thcs.rainbow_group_4', Z.base, [50.68, 0.0, -27.82], -0.37),
  // Trang 4 — Cảnh 8: tường dán ảnh trong chòi Căn cứ (vách sau COLLIDER_hut_back)
  marker('interact', 'itr.thcs.base_photo_wall', Z.base, [47.6, 0, -31.9], PI),
  ...cameraPair('cam.thcs.base_photo_wall', Z.base, [47.6, 1.5, -30.4], [47.6, 1.35, -32.85]),
];

/**
 * Mặt bàn gỗ cũ ở Căn cứ (`PROP_old_table` trong zone_base.glb): tâm, độ cao mặt, góc xoay; rộng 1,5 × 0,9 m.
 * `itr.thcs.old_table` là CHỖ ĐỨNG bấm E phía nam ghế băng — đồ đặt trên bàn phải neo theo hằng số này.
 */
export const BASE_TABLE = { x: 43, z: -29, topY: 0.68, rotY: -0.2 } as const;

/** Cửa lớp 6A1: khe tường rộng x −1,6…−0,4, tường dày z −22…−21,6 (thăm dò va chạm thật). Vật cản này bít khe cho tới khi cửa mở. */
export const DOOR_6A1 = { id: 'door_6a1', x0: -1.7, z0: -22.0, x1: -0.3, z1: -21.5, h: 2.2 } as const;

/** Một đoạn tường thẳng theo trục x hoặc z, từ (x0, z0) tới (x1, z1). */
export interface WallSeg { id: string; zone: string; x0: number; z0: number; x1: number; z1: number }

export const BACKYARD = {
  wallH: 2.1, wallT: 0.25, capH: 0.12, capPad: 0.14,
  /** Lối mới sân → sân sau trên tường rào phía đông của trường. */
  opening: { x: 26, z0: -14, z1: -10 },
  /** Tường rào phía đông của trường, dựng lại thành 2 đoạn chừa lối (thay `WALL_fence_east` của GLB). */
  eastFence: [
    { id: 'wall_fence_east_n', zone: Z.yard, x0: 26, z0: -31, x1: 26, z1: -14 },
    { id: 'wall_fence_east_s', zone: Z.yard, x0: 26, z0: -10, x1: 26, z1: 18 },
  ] as WallSeg[],
  /** Tường rào sân sau, chạy ngoài hàng bụi rậm của bãi đất/Căn cứ, nối vào tường trường ở (26, −22,9) và (26, 18). */
  perimeter: [
    { id: 'wall_backyard_nw', zone: Z.field, x0: 26.125, z0: -22.9, x1: 37.1, z1: -22.9 },
    { id: 'wall_backyard_base_w', zone: Z.base, x0: 37.1, z0: -22.9, x1: 37.1, z1: -37.0 },
    { id: 'wall_backyard_base_n', zone: Z.base, x0: 37.1, z0: -37.0, x1: 52.9, z1: -37.0 },
    { id: 'wall_backyard_e', zone: Z.field, x0: 52.9, z0: -37.0, x1: 52.9, z1: 18.0 },
    // chạy liền qua khe ngõ → bãi đất (x 31,6…34,4) = chặn lối cũ
    { id: 'wall_backyard_s', zone: Z.field, x0: 26.125, z0: 18.0, x1: 52.9, z1: 18.0 },
  ] as WallSeg[],
  /** Khoảng cách cột tường (m). */
  pillarStep: 4,
  /** Nhà kho 4 × 3 × 2,6 m, cửa nhìn về phía tây (lối vào Căn cứ); toạ độ là tâm đáy. */
  shed: { cx: 49.4, cz: -19.3, w: 4, d: 3, h: 2.6, facing: -Math.PI / 2 },
} as const;

const wallCollider = (s: WallSeg): ExtraCollider => {
  const t = BACKYARD.wallT / 2;
  return boxCollider(s.id, s.zone, Math.min(s.x0, s.x1) - (s.x0 === s.x1 ? t : 0), Math.min(s.z0, s.z1) - (s.z0 === s.z1 ? t : 0),
    Math.max(s.x0, s.x1) + (s.x0 === s.x1 ? t : 0), Math.max(s.z0, s.z1) + (s.z0 === s.z1 ? t : 0), BACKYARD.wallH);
};
const shedHalf = () => {
  const s = BACKYARD.shed, rotated = Math.abs(Math.sin(s.facing)) > 0.5;
  return { hx: (rotated ? s.d : s.w) / 2, hz: (rotated ? s.w : s.d) / 2 };
};

/**
 * Cây chặn CAMERA: GLB chỉ có vật cản thân để chặn người (`camera=False`, tán không có gì) nên camera từng chui vào
 * lá hoặc thân, cả màn hình một màu. Thân + mỗi khối lá = một trụ tròn, cùng số đo với `tree()` trong
 * tools/blender/world/gen_map_thcs.py (sửa cây thì sửa cả đây). Không đổi việc đi lại: trụ thân (0,3 m) nằm lọt
 * trong vật cản thân của GLB (0,35 m); đáy tán thấp nhất ≈ 2,3 m, trên đầu người (1,4 m).
 */
const treeCameraColliders = (slug: string, zone: string, x: number, z: number, trunkH: number, crownR: number, flat = 1): ExtraCollider[] => {
  const top = trunkH + crownR * 0.35;
  // [lệch x, lệch z, cao tâm, bán kính, hệ số dẹt]
  const blobs = [
    [0, 0, top, crownR, 0.62],
    [crownR * 0.55, 0.3, top - 0.3, crownR * 0.7, 0.6],
    [-crownR * 0.5, -0.4, top + 0.1, crownR * 0.65, 0.6],
    [0.2, crownR * 0.5, top - 0.2, crownR * 0.6, 0.6],
  ];
  const pillar = (id: string, cx: number, cz: number, r: number, y0: number, y1: number): ExtraCollider =>
    ({ id, zone, type: 'circle', r, cx, cz, hx: r, hz: r, rot: 0, y0, y1, blocksCamera: true });
  return [
    pillar(`camtrunk_${slug}`, x, z, 0.3, 0, trunkH),
    ...blobs.map(([dx, dz, y, r, sy], i) => pillar(`crown_${slug}_${i + 1}`, x + dx, z + dz, r, y - r * sy * flat, y + r * sy * flat)),
  ];
};

const TREE_CAMERA_COLLIDERS: ExtraCollider[] = [
  ...treeCameraColliders('phuong', Z.yard, -12, -6, 3.8, 3.6, 0.75),
  ...treeCameraColliders('bang', Z.yard, 12, -8, 3.2, 3.0, 0.6),
  ...[-10, 0, 10].flatMap((z, i) => treeCameraColliders(`west_${i + 1}`, Z.yard, -31.8, z, 2.6, 1.9)),
  ...treeCameraColliders('east_1', Z.yard, 23.6, 12, 2.8, 2.0),
  ...treeCameraColliders('field_lone', Z.field, 48, -14, 3.0, 2.6),
  ...treeCameraColliders('base_big', Z.base, 40.6, -33.6, 3.6, 3.2),
];

export const EXTRAS: WorldExtras = {
  map_id: 'map_thcs',
  markers: [
    // Trang 1
    marker('interact', 'itr.thcs.class_list', Z.corridor, [-6, CORRIDOR_Y, -20.4]),                 // bảng phân lớp, hành lang
    marker('interact', 'itr.thcs.grocery_steps', Z.gate, [-7.75, 0, 27.2]),                          // trước tiệm tạp hóa
    ...cameraPair('cam.thcs.grocery', Z.gate, [-7.75, 1.6, 22.2], [-7.75, 0.85, 26.4]),                // ảnh bộ ba
    marker('spot', 'spot.thcs.grocery_1', Z.gate, [-8.85, 0, 26.4], 2.89),                              // Đức, bậc thềm tiệm: trong khung cam.thcs.grocery, nhìn về máy [N-01]
    marker('spot', 'spot.thcs.grocery_2', Z.gate, [-6.65, 0, 26.4], -2.89),                              // Châu, như trên [N-01]
    // GDD Trang 1 v0.4 §10.2: vùng canh của thử thách ảnh bộ ba — giữa ba chỗ đứng (grocery_group/_1/_2); điểm canh = marker + PHOTO_CHALLENGE_CONFIG.aim_height
    marker('spot', 'spot.thcs.grocery_aim', Z.gate, [-7.75, 0, 26.4], Math.PI),
    // Trang 2 — 5 chỗ đứng trú mưa dưới hiên, nhìn ra rãnh nước (+z)
    ...[-16, -14.8, -13.6, -12.4, -11.2].map((x, i) => marker('spot', `spot.thcs.eave_${i + 1}`, Z.corridor, [x, CORRIDOR_Y, -20.4], 0)),
    ...cameraPair('cam.thcs.gutter', Z.yard, [-12, 2.0, -16.5], [-14, 0, -18.1]),                    // ảnh 5 thuyền
    // Trang 3 — 3 điểm khảo sát Căn cứ + biển tên
    marker('interact', 'itr.thcs.base_survey_roof', Z.base, [45.3, 0, -32.2]),                       // mái che (bảng thẻ: [46, 0, −32,5] nằm trong vách chòi → dời ra 0,7 m)
    marker('interact', 'itr.thcs.base_survey_stump', Z.base, [41, 0, -25]),                          // gốc cây
    marker('interact', 'itr.thcs.base_survey_boxes', Z.base, [49.5, 0, -26]),                        // đống thùng giấy
    // Châu đứng trên đất trống, cách cụm cỏ thấp tại (35.15, -13).
    marker('spot', 'spot.thcs.field_chau', Z.field, [36.4, 0, -11.8], -PI / 2),
    // Vòng ngoài ghế đá gốc bàng và nhóm học sinh tan trường cạnh ghế.
    marker('spot', 'spot.thcs.quan_yard', Z.yard, [12.5, 0, 1.0]),
    marker('spot', 'spot.thcs.quan_clear_bench', Z.yard, [18.6, 0, -0.8]),
    marker('spot', 'spot.thcs.quan_gate_in', Z.yard, [23.5, 0, -12]),
    marker('spot', 'spot.thcs.quan_gate_out', Z.field, [29, 0, -12]),
    marker('spot', 'spot.thcs.quan_chau', Z.field, [34.2, 0, -10.4]),
    marker('spot', 'spot.thcs.quan_backyard', Z.field, [40.3, 0, -15.6]),
    marker('spot', 'spot.thcs.quan_base_entry', Z.field, [45, 0, -20.6]),
    marker('spot', 'spot.thcs.base_duc', Z.base, [47.1, 0, -26.7], PI / 2),
    marker('spot', 'spot.thcs.base_chau', Z.base, [44.1, 0, -25.5], PI / 2),
    marker('spot', 'spot.thcs.base_ha', Z.base, [43.4, 0, -24.4], PI / 2),
    marker('spot', 'spot.thcs.base_quan', Z.base, [47.8, 0, -24.1], -PI / 2),
    ...cameraPair('cam.thcs.base_sign', Z.base, [45, 1.7, -25.7], [45, 1.6, -30.5]),                  // ảnh biển tên
    // Trang 4
    ...cameraPair('cam.thcs.rainbow', Z.yard, [4, 1.3, 10.5], [4, 3.5, -10]),                         // ảnh cầu vồng (gốc phượng)
    // BG-1: vào sân sau từ sân, nhìn về phía đông
    marker('spawn', 'spawn.thcs.backyard', Z.field, [30, 0, -12], Math.PI / 2),
    ...M1_MARKERS,
    ...M2_MARKERS,
  ],
  disableColliders: ['wall_fence_east'],
  hideVisuals: [{ zone: Z.yard, node: 'WALL_fence_east' }],
  colliders: [
    ...TREE_CAMERA_COLLIDERS,
    ...BACKYARD.eastFence.map(wallCollider),
    ...BACKYARD.perimeter.map(wallCollider),
    boxCollider('backyard_shed', Z.field, BACKYARD.shed.cx - shedHalf().hx, BACKYARD.shed.cz - shedHalf().hz, BACKYARD.shed.cx + shedHalf().hx, BACKYARD.shed.cz + shedHalf().hz, BACKYARD.shed.h + 0.4),
    // bãi đất chưa mở trong Ngày này → dây chắn ở lối mới (giống `gate_field` ở lối ngõ cũ)
    boxCollider('gate_backyard_opening', Z.yard, BACKYARD.opening.x - 0.25, BACKYARD.opening.z0, BACKYARD.opening.x + 0.25, BACKYARD.opening.z1, 1.2, { blocksCamera: false, gate_zone: Z.field }),
  ],
  // Cửa có thể khóa theo Ngày (`MemoryDay.closed_doors`); KHÔNG gộp mặc định nên các Ngày khác đi qua cửa lớp bình thường.
  doors: [boxCollider(DOOR_6A1.id, Z.classroom, DOOR_6A1.x0, DOOR_6A1.z0, DOOR_6A1.x1, DOOR_6A1.z1, DOOR_6A1.h, { blocksCamera: false })],
  // khe 0,2 m giữa sàn sân (x ≤ 26) và sàn bãi đất (x ≥ 26,2) ở chỗ lối mới
  floors: [{ id: 'backyard_opening', zone: Z.yard, x0: 25.8, z0: BACKYARD.opening.z0, x1: 26.4, z1: BACKYARD.opening.z1, y: 0 }],
};
