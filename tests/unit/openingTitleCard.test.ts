/**
 * Thẻ bối cảnh phải hiện NGAY khi vào cốt truyện (trước đây chỉ chạy trong `before` của bước talk, tức là sau khi bấm E),
 * và lời dẫn có khai `sfx` thì phải phát tiếng (tiếng "bịch" rơi vở trước đây khai trong nội dung mà không phát).
 */
import { describe, expect, it, vi } from 'vitest';
import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import type { Step } from '../../src/content/types';
import { createNarrativeRunner } from '../../src/game/runtime/narrativeRunner';
import { createUiStore } from '../../src/ui/game/store';

const idx = indexContent(CONTENT, contentConfig('test'));
const s01: Step = idx.steps.get('q_m1_main_01.s01')!.step;

function harness() {
  const ui = createUiStore();
  const sfx = vi.fn();
  const slots: string[] = [];
  const shownAtSfx: (string | null)[] = [];
  const runner = createNarrativeRunner({
    ui, fmt: (t) => t, conditions: { flag: () => undefined, questCompleted: () => false, dayCompleted: () => false },
    waitMs: async (slot) => { slots.push(slot); return true; },
    sfx: (cue) => { sfx(cue); shownAtSfx.push(ui.get().narrator?.text ?? null); },
  });
  return { ui, runner, sfx, slots, shownAtSfx };
}

describe('thẻ bối cảnh lúc vào Ngày', () => {
  it('hiện đồng bộ ngay lúc gọi (chưa cần tương tác), đúng chữ "Ngày đầu lớp 6", đủ rõ từ khung hình đầu', async () => {
    const h = harness();
    const playing = h.runner.openTitleCard(s01, () => true);
    expect(h.ui.get().titleCard).toMatchObject({ title: 'Ngày đầu lớp 6', subtitle: 'Một buổi sáng tháng Chín, năm 2014', instant: true });
    expect(h.ui.get().narrator).toBeNull();
    expect(h.ui.get().dialogue).toBeNull();
    expect(await playing).toBe(true);
    expect(h.ui.get().titleCard).toBeNull();
  });

  it('đã mở lúc vào Ngày thì khi chạy bước không hiện lại thẻ lần hai — chỉ còn lời dẫn', async () => {
    const h = harness();
    await h.runner.openTitleCard(s01, () => true);
    h.slots.length = 0;
    await h.runner.before!(s01, () => true);
    expect(h.slots).toEqual(['next']);
  });

  it('chưa mở lúc vào Ngày (thẻ giữa Ngày): khi chạy bước vẫn hiện thẻ như cũ', async () => {
    const h = harness();
    await h.runner.before!(s01, () => true);
    expect(h.slots).toEqual(['title_card', 'next']);
  });

  it('mở lại Ngày (chơi lại từ đầu) thì thẻ hiện lại', async () => {
    const h = harness();
    await h.runner.openTitleCard(s01, () => true);
    const again = h.runner.openTitleCard(s01, () => true);
    expect(h.ui.get().titleCard?.title).toBe('Ngày đầu lớp 6');
    await again;
  });

  it('bước không có thẻ: không làm gì', async () => {
    const h = harness();
    const s02 = idx.steps.get('q_m1_main_01.s01b')!.step;   // bước không có thẻ
    expect(await h.runner.openTitleCard(s02, () => true)).toBe(true);
    expect(h.ui.get().titleCard).toBeNull();
    expect(h.slots).toEqual([]);
  });
});

describe('lời dẫn rơi vở', () => {
  it('đứng đủ lâu để gõ hết chữ (24 ms/ký tự) rồi mới tự qua thoại', () => {
    const line = s01.narrative!.before![0];
    expect(line.duration_ms).toBeGreaterThanOrEqual(line.text.length * 24 + 1500);
  });
});

describe('âm thanh của lời dẫn', () => {
  it('tiếng "bịch" phát đúng lúc câu rơi vở hiện lên, không phát lúc thẻ bối cảnh', async () => {
    const h = harness();
    await h.runner.openTitleCard(s01, () => true);
    expect(h.sfx).not.toHaveBeenCalled();
    await h.runner.before!(s01, () => true);
    expect(h.sfx.mock.calls).toEqual([['sfx_book_drop']]);
    expect(h.shownAtSfx[0]).toContain('Bịch');
  });
});
