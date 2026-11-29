/**
 * Chỉnh màu toàn cảnh (VKU-L1, 29/11): bỏ ám vàng, giữ xanh lá thẫm, thêm sương khói chiều.
 * Màu từng buổi (trời, nắng, ánh sáng môi trường, sương) nằm ở `LIGHTING_PRESETS` (src/world/variants.ts).
 * Ở đây là phần dùng chung cho mọi buổi. Đổi số → tải lại trang là thấy (shader dựng lại khi nạp).
 */

/**
 * Tone mapping của renderer. Giữ 'neutral' (màu tươi, hợp phong cách cozy). Đã thử 'agx' (29/11): bớt gắt
 * nhưng cả cảnh xám bạc, mất màu trời → không dùng. Vùng tối quá gắt của 'neutral' xử lý ở COLOR_GRADE.
 */
export const TONE_MAPPING: { mode: 'neutral' | 'agx' | 'aces' | 'linear'; exposure: number } = {
  mode: 'neutral',
  exposure: 1.05,
};

/** Bước chỉnh màu cuối, chạy sau tone mapping, áp cho mọi vật 3D (không đụng chữ/nút HTML). */
export const COLOR_GRADE = {
  /** Tâm dải màu vàng cần giảm (độ, theo vòng màu: 0 đỏ, 60 vàng, 120 xanh lá). */
  yellow_hue_deg: 46,
  /** Độ rộng dải vàng (độ). Hẹp để không đụng màu da (~25°) và cam hoàng hôn (~25°). */
  yellow_width_deg: 15,
  /** Giảm bão hòa vùng vàng: 0 = giữ nguyên, 1 = xám hẳn. */
  yellow_desaturate: 0.45,
  /** Bão hòa chung (1 = giữ nguyên). */
  saturation: 1.0,
  /** Bão hòa ở vùng tối (bóng cây, gầm mái). 'neutral' đẩy vùng tối rất gắt → hạ xuống cho dịu. */
  shadow_saturation: 0.7,
  /** Nâng nhẹ vùng tối (tuyến tính, 0 = không) để bóng không đen kịt. */
  shadow_lift: 0.012,
  /** Hệ số R, G, B nhân vào ảnh cuối — B nhỉnh hơn để kéo bớt ám vàng. */
  white_balance: [0.985, 1.0, 1.035] as [number, number, number],
  /** Tương phản quanh mức xám giữa (1 = giữ nguyên, 1.08 = trong trẻo hơn chút). */
  contrast: 1.08,
};

/**
 * Sương khói là là mặt đất: dày ở sát đất, mỏng dần lên cao, chỉ hiện ở xa.
 * Màu sương = màu `fog` của preset buổi đang chơi.
 */
export const HEIGHT_MIST = {
  /** Độ đậm tối đa (0–1). */
  strength: 0.38,
  /** Từ độ cao này (m) trở xuống là sương dày nhất. */
  base_m: 0.0,
  /** Sương mỏng dần tới hết sau ngần này mét tính từ `base_m`. */
  height_m: 3.2,
  /** Bắt đầu thấy sương từ khoảng cách (m)… */
  near_m: 9,
  /** …và đậm hết mức ở khoảng cách (m). */
  far_m: 55,
};

/**
 * Màu gốc thay cho vật liệu bản đồ (theo TÊN vật liệu trong GLB), áp qua phong cách `toon_outline`.
 * Cây cỏ giữ xanh lá thẫm; tường lớp giữ vàng vôi nhạt thay vì vàng nghệ.
 * Xóa một dòng = dùng lại màu gốc trong file GLB.
 */
export const MAP_MATERIAL_PALETTE: Record<string, string> = {
  wall_main: '#ecdcae',        // vàng vôi nhạt (gốc #f0cd6e vàng nghệ)
  wall_inner: '#f1e8d2',       // trắng ngà cũ
  ground_grass: '#4f7a43',     // cỏ xanh thẫm (gốc #9cc27a)
  ground_grass_dark: '#3e6b38',
  leaf_a: '#4a7d45',           // tán lá (gốc #5f9e48) — lên hình ra dải #2D4A27–#3E6B38
  leaf_b: '#56874b',
  leaf_dark: '#3a5f34',
  ground_concrete: '#cfcbc2',  // sân xi măng xám (gốc #d2cbbd hơi ngả vàng)
};
