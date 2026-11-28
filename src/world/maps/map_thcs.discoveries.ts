/**
 * Góc khám phá sân trường — VỊ TRÍ 8 món trên map_thcs (PROPOSED, chủ dự án xem ảnh rồi chỉnh).
 * Toạ độ: mét, x sang đông, z về nam, y lên. Bố cục gốc: tools/blender/world/gen_map_thcs.py (dict L, build_yard, build_corridor).
 * Chữ (tên, câu suy nghĩ, Trang mở): src/content/discoveries.ts. Hình + phản ứng: src/world/discovery/props.ts.
 *
 * `reach` = điểm đo khoảng cách tới người chơi (chỗ đứng được gần món nhất; món trên thân cây trong bồn thì đo từ mép bồn).
 * Không món nào thêm vật cản (xem props.ts).
 */
import { benchSymbol, hopscotch, marble, noticeBoard, schoolDrum, shuttleOnBranch, strangeBoat, treeCarving, type DiscoveryProp } from '../discovery/props';

const CORRIDOR_Y = 0.15;                     // sàn hành lang cao hơn sân 0,15 m
const Z = { yard: 'zone.thcs.yard', corridor: 'zone.thcs.corridor' } as const;

export interface DiscoverySpot {
  id: string;
  zone: string;
  reach: [number, number];
  /** Bán kính hiện "[E]" (m); bỏ trống = DISCOVERY_CONFIG.interact_radius. */
  radius?: number;
  build(opts: { bloom: boolean }): DiscoveryProp;
}

/** Hai chữ cái khắc trên thân phượng (kp_05). PROPOSED: chữ chung chung, không trùng chữ đầu tên nhóm năm bạn. */
const KP05_LETTERS = 'N K';

export const MAP_THCS_DISCOVERIES: readonly DiscoverySpot[] = [
  // Z02 ghế đá dưới gốc phượng (BENCH_phuong (−14,6; −3,0), xoay 0,15): ký hiệu ở mặt ngoài chân ghế phía đông
  { id: 'kp_01', zone: Z.yard, reach: [-13.3, -2.9], build: () => benchSymbol({ x: -14.6, z: -3.0, rotY: 0.15 }) },
  // Z02 cây bàng (12; −8), bồn r 1,2: cành thấp chìa ra phía sân (nam), quả cầu mắc đầu cành ~1,9 m — cao hơn đầu học sinh
  // lớp 6–7 (1,30–1,40 m) nhưng vẫn lọt khung camera mặc định (nhìn chúc 30°); để 2,5 m thì camera không thấy
  { id: 'kp_02', zone: Z.yard, reach: [12.1, -5.9], radius: 1.6, build: () => shuttleOnBranch({ trunk: [12, -8], fromY: 1.5, tip: [12.15, 1.85, -6.15] }) },
  // Z02 bồn cây phượng (−12; −6), gờ r 1,3: viên bi nằm sát gờ phía tây bắc, lăn ra về phía ghế đá
  { id: 'kp_03', zone: Z.yard, reach: [-13.5, -6.65], build: () => marble({ at: [-13.22, -6.52], dir: [-0.92, -0.39] }) },
  // Z02 góc sân tây nam (cây hàng rào tây ở x −31,8; tán tới −29,9): ô lò cò dọc trục x, tránh vạch sân x = −28/−22
  { id: 'kp_04', zone: Z.yard, reach: [-24.8, 13.4], radius: 1.8, build: () => hopscotch({ x: -24.8, z: 13.4, rotY: Math.PI / 2 }) },
  // Z02 thân phượng, mặt nhìn ra sân (đông); người chơi chỉ đứng được ngoài bồn r 1,3
  { id: 'kp_05', zone: Z.yard, reach: [-10.4, -6.0], build: ({ bloom }) => treeCarving({ trunk: [-12, -6], y: 1.55, trunkR: 0.27, face: Math.PI / 2, crownY: 5.2, letters: KP05_LETTERS, petals: bloom }) },
  // Z02b rãnh nước trước hành lang (z −18,83…−18,53, nước chỉ có ở lớp 7): đầu rãnh phía đông, xa chỗ thả thuyền Trang 2 (x −14…−6)
  { id: 'kp_06', zone: Z.corridor, reach: [20.6, -18.3], build: () => strangeBoat({ x: 20.6, y: 0.02, z: -18.68, rotY: 0.5 }) },
  // Z02b bảng tin trên tường lớp đóng cửa thứ 4 (khoảng tường trống x 6,6…9,2 giữa cửa sổ và cửa ra vào), mặt nhìn ra hành lang
  { id: 'kp_07', zone: Z.corridor, reach: [7.9, -21.0], build: () => noticeBoard({ x: 7.9, y: CORRIDOR_Y + 1.6, z: -21.995, face: 0 }) },
  // Z02b cuối hành lang phía đông (tường x = 22): trống treo giá gỗ, mặt trống nhìn về phía tây, đáy cao 1,8 m
  { id: 'kp_08', zone: Z.corridor, reach: [20.6, -20.6], radius: 1.7, build: () => schoolDrum({ x: 21.45, floorY: CORRIDOR_Y, z: -20.6, face: -Math.PI / 2 }) },
];
