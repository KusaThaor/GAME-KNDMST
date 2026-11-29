import { describe, expect, it } from 'vitest';
import { SELFIE_FRAME } from '../../src/config/photo';
import { polaroidCaption } from '../../src/render/polaroid';

describe('khung Polaroid ảnh phím C', () => {
  it('chữ dưới ảnh ghi tên game + năm học, không ghi tên người chơi', () => {
    expect(polaroidCaption(SELFIE_FRAME.caption, '2015–2016')).toBe('Vùng Ký Ức · 2015–2016');
    expect(SELFIE_FRAME.caption).not.toMatch(/player_name/);
  });
  it('viền hợp lý (mép dưới dày hơn để ghi chữ)', () => {
    expect(SELFIE_FRAME.bottom).toBeGreaterThan(SELFIE_FRAME.border);
    expect(SELFIE_FRAME.border).toBeLessThan(0.1);
  });
});
