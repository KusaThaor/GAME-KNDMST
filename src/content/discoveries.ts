/**
 * Góc khám phá sân trường (Cách B) — DỮ LIỆU CHỮ cho người viết sửa. Không có toạ độ hay code ở đây.
 *
 * Nguồn: PROMPT "Góc khám phá sân trường (Cách B)" v0.1 · 28/11/2026. Hướng làm: CONFIRMED (chủ dự án 28/11).
 * Danh sách món, tên, câu chữ, Trang mở: **HUMAN_CANON** (chủ dự án duyệt + bật production 29/11) — sửa thẳng trong file này.
 *
 * - `name`: tên hiện sau phím E khi đứng gần ("[E] + tên").
 * - `line`: MỘT câu suy nghĩ của Player, hiện bằng ô thoại khi bấm E (không khóa điều khiển).
 * - `unlock.page`: mã Trang (d.gNN.KK). `after_main: true` = "sau Trang N" (mở khi đã xong chuỗi Main của Trang đó,
 *   tức là từ Trang kế tiếp trở đi, hoặc lúc còn ở lại Trang đó sau Main); bỏ trống = mở ngay từ đầu Trang N.
 * - Vị trí + hình 3D + phản ứng: src/world/maps/map_thcs.discoveries.ts (người làm bản đồ chỉnh).
 * - Bật/tắt theo môi trường, khoảng cách lấp lánh/tương tác: src/config/discovery.ts.
 */

export type DiscoveryZone = 'Z02' | 'Z02b';

export interface DiscoveryDef {
  id: string;
  /** Khu theo GDD (Z02 sân trường, Z02b hành lang + mái hiên). */
  zone: DiscoveryZone;
  name: string;
  line: string;
  unlock: { page: string; after_main?: boolean };
  status: 'HUMAN_CANON' | 'HUMAN_CANON';
}

export const DISCOVERIES: readonly DiscoveryDef[] = [
  {
    id: 'kp_01', zone: 'Z02', status: 'HUMAN_CANON',
    name: 'Ký hiệu khắc ở chân ghế đá',
    line: 'Ký hiệu mật lệnh… chắc Đức khắc lúc nào không hay.',
    unlock: { page: 'd.g06.01', after_main: true },
  },
  {
    id: 'kp_02', zone: 'Z02', status: 'HUMAN_CANON',
    name: 'Quả cầu mắc trên cành bàng',
    line: 'Quả cầu bữa đó bay mất… hóa ra nằm trên này.',
    unlock: { page: 'd.g07.01' },
  },
  {
    id: 'kp_03', zone: 'Z02', status: 'HUMAN_CANON',
    name: 'Viên bi dưới gờ bồn cây',
    line: 'Bi mắt mèo. Ai làm rớt mà không đi tìm vậy ta.',
    unlock: { page: 'd.g07.02' },
  },
  {
    id: 'kp_04', zone: 'Z02', status: 'HUMAN_CANON',
    name: 'Ô lò cò vẽ phấn',
    line: 'Ai vẽ lò cò tới ô số 7 rồi bỏ dở.',
    unlock: { page: 'd.g06.01' },
  },
  {
    id: 'kp_05', zone: 'Z02', status: 'HUMAN_CANON',
    name: 'Chữ khắc trên thân phượng',
    line: 'Không biết ai khắc. Chắc cả trường ai cũng từng thấy.',
    unlock: { page: 'd.g06.01' },
  },
  {
    id: 'kp_06', zone: 'Z02b', status: 'HUMAN_CANON',
    name: 'Thuyền giấy kẹt đầu rãnh',
    line: 'Thuyền của ai còn kẹt ở đây. Không phải của tụi mình.',
    unlock: { page: 'd.g07.01', after_main: true },
  },
  {
    id: 'kp_07', zone: 'Z02b', status: 'HUMAN_CANON',
    name: 'Bảng tin hành lang',
    line: 'Thông báo thu quỹ lớp dán đè lên thông báo kế hoạch nhỏ.',
    unlock: { page: 'd.g06.01' },
  },
  {
    id: 'kp_08', zone: 'Z02b', status: 'HUMAN_CANON',
    name: 'Trống trường',
    line: 'Đứng gần mới thấy cái trống to hơn mình tưởng.',
    unlock: { page: 'd.g06.01' },
  },
];

/** Câu kết khi tìm đủ mọi món — hiện MỘT lần duy nhất trong một bản lưu. */
export const DISCOVERY_OUTRO = 'Sân trường đi mỗi ngày mà giờ mới để ý mấy thứ này.';
