import { describe, expect, it } from 'vitest';
import { MEMORY_RECALL_CONFIG, MEMORY_RECALL_ORDER, resolveMemoryRecall } from '../../src/config/memoryRecall';
import { newSave } from '../../src/core/save';
import { rulebookView } from '../../src/game/runtime/uiAdapters';

describe('Cách 1 · memoryRecall & Điều 6 Sổ luật', () => {
  it('cá nhân hóa câu tự sự 23 tuổi & mảnh Điều 6 theo kết quả minigame và lựa chọn', () => {
    const save = newSave('recall-test');
    save.minigames_story = {
      mg_footbag: { result: 'win', stars: 3 },
      mg_boat: { result: 'lose', stars: 1 },
    };
    save.flags['m1.wish'] = 'friendship';
    save.flags['m1.group_photo_style'] = 'playful';
    save.story = { ...save.story, rulebook: { ...save.story.rulebook, base_name: 'Tổ Chim Sẻ' } };

    const d1 = resolveMemoryRecall('d.g06.01', save)!;
    expect(d1.adultReflection[0].text).toContain('đá cầu ăn ý');

    const d2 = resolveMemoryRecall('d.g07.01', save)!;
    expect(d2.adultReflection[0].text).toContain('lật nhào');
    expect(d2.clause6Fragment).toContain('Mai mốt vẫn chơi chung vầy');

    const d3 = resolveMemoryRecall('d.g07.02', save)!;
    expect(d3.adultReflection[0].text).toContain('Tổ Chim Sẻ');
    expect(d3.clause6Fragment).toContain('Tổ Chim Sẻ');

    const d4 = resolveMemoryRecall('d.g07.03', save)!;
    expect(d4.clause6Fragment).toContain('tạo dáng nhí nhố làm mặt hề');
  });

  it('rulebookView mở dần từng mảnh Điều 6 theo flag recall của từng Trang', () => {
    const save = newSave('rb-recall');
    const fmt = (s: string) => s;

    const lockedView = rulebookView({ save, fmt, memoryRecall: true });
    expect(lockedView.clause6!.items).toHaveLength(MEMORY_RECALL_ORDER.length);
    expect(lockedView.clause6!.items.every((i) => !i.unlocked)).toBe(true);

    save.flags['m1.recall.d.g06.01'] = true;
    save.flags['m1.recall.d.g07.01'] = true;
    const partialView = rulebookView({ save, fmt, memoryRecall: true });
    expect(partialView.clause6!.items[0].unlocked).toBe(true);
    expect(partialView.clause6!.items[1].unlocked).toBe(true);
    expect(partialView.clause6!.items[2].unlocked).toBe(false);
    expect(partialView.clause6!.items[3].unlocked).toBe(false);
  });
});

describe('Ký ức nhòe tạm ẩn (chủ dự án 29/11)', () => {
  it('mặc định tắt: Sổ luật không có mục Điều 6', () => {
    expect(MEMORY_RECALL_CONFIG.enabled).toBe(false);
    const save = newSave('rb-off');
    save.flags['m1.recall.d.g06.01'] = true;
    expect(rulebookView({ save, fmt: (s: string) => s }).clause6).toBeNull();
  });
});
