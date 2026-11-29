import type { Object3D } from 'three';

/**
 * Móc biến thể bản đồ theo năm học (GDD_MASTER_v1 §5.2): biến thể = bộ trang trí + preset ánh sáng.
 * Nội dung chỉ khai TÊN (`decor_set`, `lighting_preset` trong content/base.ts); hình ảnh cụ thể định nghĩa ở đây.
 * S2 (bản đồ đủ 6 khu) có thể mở rộng các bảng này mà không đụng engine.
 */
export interface DecorSet { phuongBloom: number; puddles: boolean; scarf: boolean }
export interface LightingPreset {
  /** Góc quay tùy chọn cho đoạn thoại bắt đầu cùng preset. */
  cutsceneMarker?: string;
  sky: [string, string, string];
  fog: string;
  hemiSky: string; hemiGround: string; hemiIntensity: number;
  sunColor: string; sunIntensity: number; sunPos: [number, number, number];
}

export const DECOR_SETS: Record<string, DecorSet> = {
  g06: { phuongBloom: 0, puddles: false, scarf: true },        // đầu năm học, nắng
  g07: { phuongBloom: 0.35, puddles: true, scarf: true },      // mùa mưa → cuối năm, phượng chớm nở
  g07_end: { phuongBloom: 0.7, puddles: true, scarf: true },
  g08: { phuongBloom: 0, puddles: false, scarf: true },
  g09: { phuongBloom: 0, puddles: false, scarf: false },
  g09_end: { phuongBloom: 1, puddles: false, scarf: false },
};

// Các GLB hiện tại chỉ gắn hoa phượng và nước bằng nhãn g07.
export function assetDecorSet(id?: string | null): string | null {
  return id === 'g07_end' || id === 'g09_end' ? 'g07' : id ?? null;
}

export function applySchoolDecor(root: Object3D, decor: DecorSet) {
  for (const name of ['DECOR_puddles', 'DECOR_gutter_water']) {
    const water = root.getObjectByName(name);
    if (water) water.visible = decor.puddles;
  }
  const bloom = root.getObjectByName('DECOR_phuong_bloom');
  if (!bloom || decor.phuongBloom <= DECOR_SETS.g07.phuongBloom) return;
  // Quay cụm hoa quanh gốc cây để lấp thêm các khoảng trống trên tán.
  const copies = Math.round(decor.phuongBloom / DECOR_SETS.g07.phuongBloom);
  for (let i = 1; i < copies; i++) {
    const cluster = bloom.clone();
    cluster.rotateY(i * Math.PI * 2 / copies);
    bloom.parent?.add(cluster);
  }
}

/**
 * Preset ánh sáng theo buổi. VKU-L1 (29/11): bỏ ám vàng khè theo yêu cầu chủ dự án —
 * nắng chiều màu kem nhạt (#FFF2DB), ánh sáng môi trường trung tính hơi mát để cây cỏ giữ xanh thẫm,
 * phản xạ mặt đất (`hemiGround`) xám-xanh thay vì nâu vàng, sương xám khói (#D6D2CB / #E3DAC9).
 * Trời: đỉnh trắng ngà/kem dịu → chân trời cam đào. Chỉnh màu cuối + sương thấp: src/config/look.ts.
 */
export const LIGHTING_PRESETS: Record<string, LightingPreset> = {
  morning_sun: { sky: ['#8fc4ef', '#bfe0f7', '#f3ecd9'], fog: '#e3e9ea', hemiSky: '#e2f0ff', hemiGround: '#a9ad9a', hemiIntensity: 1.25, sunColor: '#fff4e2', sunIntensity: 1.7, sunPos: [-14, 22, 12] },
  late_afternoon: { sky: ['#fff8e7', '#ffe6aa', '#ffaa64'], fog: '#e3dac9', hemiSky: '#e8eaea', hemiGround: '#a9a69b', hemiIntensity: 1.35, sunColor: '#fff2db', sunIntensity: 1.45, sunPos: [16, 12, 10] },
  rain_overcast: { sky: ['#94abc3', '#c3d6e5', '#ebe7d9'], fog: '#cddce2', hemiSky: '#e3effa', hemiGround: '#a7ab9f', hemiIntensity: 1.65, sunColor: '#fff6e6', sunIntensity: 0.85, sunPos: [-9, 18, 7] },
  rain_shower: { sky: ['#829bb6', '#b5c8d9', '#dce1dc'], fog: '#c1d1da', hemiSky: '#deebf8', hemiGround: '#a3a69c', hemiIntensity: 1.6, sunColor: '#fff4e4', sunIntensity: 0.7, sunPos: [16, 13, 9] },
  after_rain_rainbow: { sky: ['#79acda', '#c4def0', '#ffdcb4'], fog: '#dedbd0', hemiSky: '#eaf5ff', hemiGround: '#a2a594', hemiIntensity: 1.35, sunColor: '#fff0d6', sunIntensity: 1.6, sunPos: [15, 11, 14] },
  dusk: { sky: ['#696eaa', '#cc9fae', '#ffce9c'], fog: '#cbbcc0', hemiSky: '#cecfea', hemiGround: '#948c88', hemiIntensity: 1.1, sunColor: '#ffd7b0', sunIntensity: 1.05, sunPos: [20, 7, 9] },
  night_campfire: { sky: ['#253657', '#495c7c', '#827887'], fog: '#60677e', hemiSky: '#acbddb', hemiGround: '#b49380', hemiIntensity: 0.78, sunColor: '#b6ccef', sunIntensity: 0.38, sunPos: [-13, 18, 7] },
  golden_sunset: { sky: ['#fff3dc', '#ffd49a', '#f47c48'], fog: '#d6d2cb', hemiSky: '#e6e4e0', hemiGround: '#9c9988', hemiIntensity: 1.3, sunColor: '#ffe6c8', sunIntensity: 1.55, sunPos: [20, 8, 12] },
};

export const DEFAULT_DECOR: DecorSet = DECOR_SETS.g06;
export const DEFAULT_LIGHTING: LightingPreset = LIGHTING_PRESETS.morning_sun;
