/**
 * Cấu hình ảnh. D-12 (hiển thị chất lượng ảnh: 3 dấu hay điểm 0–100) CHƯA CHỐT → cờ `quality_display`.
 * Engine luôn tính đủ 3 tiêu chí; chất lượng ảnh không bao giờ chặn quest.
 */
import type { PhotoCriteria } from '../core/eventBus';

export interface PhotoConfig {
  quality_display: 'marks' | 'score';
  score_weights: Record<keyof PhotoCriteria, number>;
  /** Thời gian hẹn giờ (kịch bản chốt 10 giây). */
  timer_seconds: number;
  free_roll_max_per_day: number;
  jpeg: { width: number; height: number; quality: number };
}

export const PHOTO_CONFIG: PhotoConfig = {
  quality_display: 'marks',
  score_weights: { all_in_frame: 40, player_in_zone: 30, posed_in_time: 30 },
  timer_seconds: 10,
  free_roll_max_per_day: 12,
  jpeg: { width: 1024, height: 768, quality: 0.85 },
};

export const CRITERIA_LABELS: Record<keyof PhotoCriteria, string> = {
  all_in_frame: 'Đủ người', player_in_zone: 'Trong khung', posed_in_time: 'Kịp tạo dáng',
};

export function photoQuality(c: PhotoCriteria, cfg: PhotoConfig): { marks: [boolean, boolean, boolean]; score: number; display: PhotoConfig['quality_display'] } {
  const w = cfg.score_weights;
  return {
    marks: [c.all_in_frame, c.player_in_zone, c.posed_in_time],
    score: (c.all_in_frame ? w.all_in_frame : 0) + (c.player_in_zone ? w.player_in_zone : 0) + (c.posed_in_time ? w.posed_in_time : 0),
    display: cfg.quality_display,
  };
}

/**
 * Khung Polaroid cho ảnh tự chụp bằng phím C (VKU-Q4, 29/11): viền giấy trắng ngà, lọc màu hoài niệm nhẹ,
 * dòng chữ viết tay ở mép dưới. Chữ giao diện PROPOSED. `enabled: false` = lưu ảnh trần như cũ.
 */
export const SELFIE_FRAME = {
  enabled: true,
  /** Viền trái/phải/trên theo tỉ lệ bề ngang ảnh; mép dưới dày hơn để ghi chữ. */
  border: 0.045,
  bottom: 0.17,
  paper: '#fbf7ee',
  ink: '#4a3b33',
  /** Bộ lọc canvas (trình duyệt không hỗ trợ thì bỏ qua, ảnh vẫn lưu). */
  filter: 'sepia(0.16) saturate(0.92) contrast(1.04) brightness(1.02)',
  /** `{years}` = năm học của Trang (vd. 2015–2016); ở phòng 2026 là 2026. */
  caption: 'Vùng Ký Ức · {years}',
};

/**
 * GDD Trang 1 v0.4 §10.2 — thử thách ảnh hẹn giờ (ảnh bộ ba). Ba điều kiện chấm là ĐỀ XUẤT triển khai của GDD;
 * mọi ngưỡng để ở đây để chỉnh sau playtest. Số giây / số tấm / vùng canh / dáng giao nằm trong nội dung (`step.challenge`).
 */
export const PHOTO_CHALLENGE_CONFIG = {
  /** (a) Vùng canh: điểm canh chiếu vào ảnh 4:3 phải cách tâm khung ≤ bấy nhiêu phần nửa khung (tọa độ NDC). */
  aim_radius: 0.35,
  /** Điểm canh = marker `aim_zone` (chỗ đứng trên mặt đất) nâng lên bấy nhiêu mét (ngang mặt học sinh lớp 6). */
  aim_height: 1.1,
  /** (b) Mặt bị cắt khỏi khung hoặc bị che quá tỉ lệ này thì chưa đạt. */
  face_max_hidden: 0.25,
  /** (b) Mặt quay lệch khỏi máy quá góc này (độ) thì coi như không thấy mặt. */
  face_max_angle_deg: 75,
  /** Điểm lấy mẫu trên mặt: tâm + một vòng `face_ring` điểm, bán kính = `face_sample_radius` × bán kính đầu. */
  face_ring: 8,
  face_sample_radius: 0.6,
  /** Hướng máy lúc bắt đầu từng tấm [ngửa lên, xoay ngang] (độ): máy quay ngược nên khung lệch, người chơi kéo để chỉnh. */
  start_offsets_deg: [[9, 13], [-7, -12], [10, -14]] as [number, number][],
  /** Giới hạn chỉnh hướng quanh máy đặt sẵn (độ). */
  aim_limit_deg: { yaw: 30, pitch: 22 },
  /** Kéo chuột/ngón: độ trên mỗi px. Phím đi (WASD/nút tròn) khi đang canh: độ mỗi giây. */
  drag_deg_per_px: 0.12,
  key_deg_per_s: 24,
  /** Tên ba điều kiện trên màn xem lại (chữ giao diện PROPOSED). */
  labels: { aim: 'Đúng vùng canh', faces: 'Đủ mặt ba đứa', pose: 'Đúng dáng/biểu cảm' },
  /** Chữ thưởng khi xác nhận ảnh đạt (GDD §13). */
  reward_text: '+{n} Xu Kỷ Niệm',
};
