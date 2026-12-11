/** Chia trang phần "Kỷ niệm" của Album (khung sổ cố định) và điểm đứng khi vào phòng (chủ dự án 11/12). */
import { describe, expect, it } from 'vitest';
import { newSave } from '../../src/core/save';
import { memoryParts, partDropId, splitText, stripPageNo } from '../../src/systems/albumPages';
import { enteredAnyMemory } from '../../src/systems/hubIntro';

describe('tên trang trong Album', () => {
  it('bỏ tiền tố "Trang N:", giữ số là một phần của tên', () => {
    expect(stripPageNo('Trang 1: Mật lệnh số 1')).toBe('Mật lệnh số 1');
    expect(stripPageNo('Trang 12 — Ngày hội')).toBe('Ngày hội');
    expect(stripPageNo('Mật lệnh số 01')).toBe('Mật lệnh số 01');
    expect(stripPageNo('Trang giấy trắng')).toBe('Trang giấy trắng');
  });
});

describe('chia trang dài', () => {
  const long = 'một hai ba bốn năm sáu bảy tám chín mười '.repeat(6).trim();

  it('cắt theo từ, không mất không thêm chữ, mỗi đoạn không quá giới hạn', () => {
    const chunks = splitText(long, 40);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 40)).toBe(true);
    expect(chunks.join(' ')).toBe(long);
    expect(splitText('x'.repeat(25), 10)).toEqual(['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)]);
    expect(splitText('   ', 10)).toEqual([]);
  });

  it('mỗi trang giấy tối đa một ảnh và một đoạn ghi chú', () => {
    const parts = memoryParts(['p1', 'p2'], [long], (n) => n, 40);
    expect(parts.length).toBe(splitText(long, 40).length);
    expect(parts.map((p) => p.photo).slice(0, 3)).toEqual(['p1', 'p2', null]);
    expect(parts.map((p) => p.note!.text).join(' ')).toBe(long);
    expect(memoryParts([], [], String, 40)).toEqual([{ part: 0, photo: null, note: null }]);
  });

  it('trang đầu giữ mã cũ để sticker đã dán không đổi chỗ', () => {
    expect(partDropId('page.d.g06.01', 0)).toBe('page.d.g06.01');
    expect(partDropId('page.d.g06.01', 1)).toBe('page.d.g06.01.p2');
  });
});

describe('vào phòng: ngồi ở bàn học hay đứng giữa phòng', () => {
  it('save mới (kể cả tải lại giữa phần mở đầu) → chưa vào ký ức nào → ngồi bàn', () => {
    expect(enteredAnyMemory(newSave('moi'))).toBe(false);
  });

  it('đã vào ký ức (đang dở hoặc đã xong) → về giữa phòng', () => {
    const doing = newSave('dang-do');
    doing.current.memory_day_id = 'd.g06.01';
    expect(enteredAnyMemory(doing)).toBe(true);
    const done = newSave('xong');
    done.days['d.g06.01'] = { state: 'completed' } as (typeof done.days)[string];
    expect(enteredAnyMemory(done)).toBe(true);
  });
});
