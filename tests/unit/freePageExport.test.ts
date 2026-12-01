import { describe, expect, it } from 'vitest';
import { FREE_FRAME_STYLES, FREE_WASHI_PAINT } from '../../src/config/photoMode';
import { photoFileName } from '../../src/game/photoExport';
import { cardLayout, exportScale, resolveWashi, wrapText } from '../../src/systems/freePageExport';
import { WASHI_STYLES } from '../../src/ui/game/panels/albumCatalog';

/** Mỗi ký tự rộng 10 — đủ để kiểm phép ngắt dòng. */
const measure = (s: string) => Array.from(s).length * 10;

describe('ngắt dòng quote khi vẽ ra ảnh', () => {
  it('vừa một dòng thì giữ nguyên; dài thì ngắt theo từ', () => {
    expect(wrapText('Hè năm ấy', 200, measure, 4)).toEqual(['Hè năm ấy']);
    expect(wrapText('Giờ ra chơi vui nhất', 100, measure, 4)).toEqual(['Giờ ra', 'chơi vui', 'nhất']);
  });
  it('giữ chỗ người chơi tự xuống dòng', () => {
    expect(wrapText('Lớp 6A\n\nmãi nhớ', 200, measure, 4)).toEqual(['Lớp 6A', '', 'mãi nhớ']);
  });
  it('một từ dài hơn cả dòng bị cắt theo ký tự, không cắt đôi emoji', () => {
    expect(wrapText('🌸🌸🌸🌸🌸', 20, measure, 4)).toEqual(['🌸🌸', '🌸🌸', '🌸']);
  });
  it('quá số dòng thì dòng cuối có dấu ba chấm và vẫn vừa bề ngang', () => {
    const lines = wrapText('một hai ba bốn năm sáu bảy tám', 80, measure, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith('…')).toBe(true);
    expect(measure(lines[1])).toBeLessThanOrEqual(80);
  });
  it('chữ trống → không có dòng nào', () => expect(wrapText('  ', 100, measure, 4)).toEqual([]));
});

describe('bố cục tấm ảnh có khung', () => {
  it.each(FREE_FRAME_STYLES.map((f) => f.id))('khung %s: ảnh giữ đúng tỉ lệ, mọi phần nằm trong tấm', (frame) => {
    for (const aspect of [4 / 3, 1, 16 / 9]) {
      const l = cardLayout(frame, aspect, 3);
      expect(l.image.w / l.image.h).toBeCloseTo(aspect, 5);
      for (const r of [l.image, l.caption!]) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(l.width + 1e-6);
        expect(r.y + r.h).toBeLessThanOrEqual(l.height + 1e-6);
      }
      expect(l.caption!.y).toBeGreaterThanOrEqual(l.image.y + l.image.h);
      expect(l.dateY).toBeGreaterThan(l.caption!.y + l.caption!.h - 1);
      expect(l.dateY).toBeLessThanOrEqual(l.height);
    }
  });
  it('không có quote thì tấm ảnh ngắn hơn và không có ô chữ', () => {
    const none = cardLayout('polaroid', 4 / 3, 0);
    expect(none.caption).toBeNull();
    expect(none.height).toBeLessThan(cardLayout('polaroid', 4 / 3, 2).height);
  });
});

describe('băng dính và cỡ ảnh xuất', () => {
  it('"theo sổ" lấy băng dính của quyển sổ; chọn riêng thì giữ riêng; "không dán" thì không có', () => {
    expect(resolveWashi('auto', 'mint_stripe')).toBe('mint_stripe');
    expect(resolveWashi('sakura_tape', 'amber')).toBe('sakura_tape');
    expect(resolveWashi('none', 'amber')).toBeNull();
    expect(resolveWashi('khong_co', 'cung_khong')).toBe('amber');
  });
  it('mọi băng dính trong danh mục đều có cách vẽ ra ảnh', () => {
    for (const w of WASHI_STYLES) expect(FREE_WASHI_PAINT[w.id], w.id).toBeDefined();
  });
  it('phóng để cạnh dài đạt cỡ mong muốn', () => {
    expect(400 * exportScale(300, 400, 1600)).toBeCloseTo(1600);
    expect(800 * exportScale(800, 300, 1600)).toBeCloseTo(1600);
  });
  it('tên file nói rõ là bản nào', () => {
    const at = new Date('2026-12-01T08:00:00Z');
    expect(photoFileName(at)).toBe('vung-ky-uc-2026-12-01T08-00-00.jpg');
    expect(photoFileName(at, '-trang-so')).toBe('vung-ky-uc-2026-12-01T08-00-00-trang-so.jpg');
  });
});
