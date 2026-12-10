/**
 * Thời tiết môi trường (mưa âm u `rain_shower` / `rain_overcast`).
 * KHÔNG liên quan hiệu ứng nhòe ký ức (`memoryRecall` / `setMemoryBlur`).
 *
 * Mưa hạt bám theo camera; khi người chơi đứng trong nhà hoặc dưới mái che thì
 * vùng mưa bị tắt hoặc đẩy ra ngoài trời, tiếng mưa nghe trầm và nhỏ hơn.
 */
export type RainShelterKind = 'open' | 'covered' | 'indoor';

export const RAIN_SHELTER = {
  /** Khu trong nhà: tắt hạt mưa hoàn toàn (không rơi xuyên trần). */
  indoor_zones: ['zone.thcs.classroom'] as readonly string[],
  /** Khu có mái che (hành lang): dời vùng mưa ra phía ngoài trời gần nhất. */
  covered_zones: ['zone.thcs.corridor'] as readonly string[],
  /** Khoảng hở (m) giữa mép vùng mưa và mép mái che. */
  edge_margin_m: 0.4,
  /** Tiếng mưa nền liên tục khi trời mưa. Đặt false để chỉ giữ tiếng mưa ngắn lúc đổi trời. */
  ambience_enabled: true,
  /** Âm lượng (gain) + tần số cắt lowpass (Hz) của tiếng mưa theo chỗ đứng. */
  audio: {
    open: { gain: 0.035, lowpass_hz: 5200 },
    covered: { gain: 0.026, lowpass_hz: 1400 },
    indoor: { gain: 0.016, lowpass_hz: 650 },
  } satisfies Record<RainShelterKind, { gain: number; lowpass_hz: number }>,
  /** Mức mưa → hệ số âm lượng (mưa rào to hơn trời âm u lất phất). */
  preset_level: { summer_shower: 1, rain_shower: 1, rain_overcast: 0.55 } as Record<string, number>,
} as const;
