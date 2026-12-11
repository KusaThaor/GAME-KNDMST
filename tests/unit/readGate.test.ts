/**
 * Luật đọc chung (game/readGate.ts): hiện đủ → 500 ms bỏ mọi cú bấm (không xếp hàng) → "Tiếp" → một lần bấm mới.
 * Mốc thời gian kiểm bằng fake timer, không chờ thật.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { READ_SETTLE_MS, ReadGate } from '../../src/game/readGate';
import { dialogueFrames } from '../../src/systems/dialogueFrames';

describe('ReadGate', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const make = () => new ReadGate(() => performance.now());

  it('không có khung thì không can thiệp', () => { expect(make().press()).toBe('none'); });

  it('bấm lúc chữ đang chạy: chỉ hiện đủ, chưa chuyển; mốc 500 ms tính từ lúc bấm đó', () => {
    const g = make(); g.begin();
    expect(g.press()).toBe('reveal');
    expect(g.revealed).toBe(true);
    vi.advanceTimersByTime(READ_SETTLE_MS - 1);
    expect(g.press()).toBe('ignore');
    expect(g.ready()).toBe(false);
  });

  it('499 ms sau khi hiện đủ tự nhiên: bỏ; đúng 500 ms: cho qua một lần', () => {
    const g = make(); const f = g.begin();
    g.reveal(f);
    vi.advanceTimersByTime(499);
    expect(g.press()).toBe('ignore');
    expect(g.ready()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(g.ready()).toBe(true);
    expect(g.press()).toBe('advance');
  });

  it('bấm dồn trong 500 ms không xếp hàng: hết 500 ms vẫn phải có một lần bấm mới', () => {
    const g = make(); const f = g.begin();
    g.reveal(f);
    for (let i = 0; i < 5; i++) { vi.advanceTimersByTime(90); expect(g.press()).toBe('ignore'); }
    vi.advanceTimersByTime(60);                       // đã quá 500 ms, nhưng chưa có lần bấm mới nào
    expect(g.ready()).toBe(true);
    expect(g.press()).toBe('advance');
  });

  it('một khung chỉ qua đúng một lần; bấm thêm trước khi khung kế hiện bị bỏ', () => {
    const g = make(); const f = g.begin(); g.reveal(f);
    vi.advanceTimersByTime(600);
    expect(g.press()).toBe('advance');
    expect(g.press()).toBe('ignore');
  });

  it('hai câu giống chữ vẫn có vòng đời riêng: begin mới xóa mốc cũ', () => {
    const g = make(); const f1 = g.begin(); g.reveal(f1);
    vi.advanceTimersByTime(600);
    expect(g.press()).toBe('advance');
    const f2 = g.begin();
    expect(f2).toBe(f1 + 1);
    expect(g.revealed).toBe(false);
    g.reveal(f1);                                     // tín hiệu muộn của khung cũ không được tính cho khung mới
    expect(g.revealed).toBe(false);
    expect(g.press()).toBe('reveal');
  });

  it('khung chọn (hiện sẵn): nút chỉ nhận sau 500 ms kể từ lúc mở', () => {
    const g = make(); g.begin(true);
    vi.advanceTimersByTime(499);
    expect(g.ready()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(g.ready()).toBe(true);
  });

  it('báo giao diện vẽ lại đúng lúc hết 500 ms ("Tiếp" hiện)', () => {
    const g = make(); const seen: boolean[] = [];
    g.subscribe(() => seen.push(g.ready()));
    const f = g.begin(); g.reveal(f);
    seen.length = 0;
    vi.advanceTimersByTime(499); expect(seen).toEqual([]);
    vi.advanceTimersByTime(1); expect(seen).toEqual([true]);
  });
});

describe('dialogueFrames', () => {
  it('câu ngắn liên tiếp trong một lượt nói gom chung một khung', () => {
    expect(dialogueFrames('Ừ. Mình đi thôi! Cậu có đi không?')).toEqual(['Ừ. Mình đi thôi! Cậu có đi không?']);
    expect(dialogueFrames('Tớ… không biết. "Thật mà!"')).toEqual(['Tớ… không biết. "Thật mà!"']);
  });
  it('quá giới hạn thì sang khung mới, không cắt giữa câu', () => {
    const a = 'a'.repeat(80) + '.', b = 'b'.repeat(80) + '.';
    expect(dialogueFrames(a + ' ' + b)).toEqual([a, b]);
  });
});

describe('lời dẫn không tự chuyển câu', () => {
  it('chờ người chơi (slot next), quá duration_ms vẫn đứng yên; thẻ bối cảnh vẫn chạy theo giờ', async () => {
    const { createNarrativeRunner } = await import('../../src/game/runtime/narrativeRunner');
    const { createUiStore } = await import('../../src/ui/game/store');
    vi.useFakeTimers();
    try {
      let release: (v: unknown) => void = () => {};
      const waits: string[] = [];
      const ui = createUiStore();
      const runner = createNarrativeRunner({
        ui, fmt: (t) => t, conditions: { flag: () => undefined, questCompleted: () => false, dayCompleted: () => false },
        getQueue: () => ({ wait: (slot: string) => { waits.push(slot); return new Promise((r) => { release = r; }) as never; }, signal: () => {} }),
      });
      const step = { id: 's', kind: 'talk', narrative: { before: [{ text: 'Một câu dẫn.', duration_ms: 100 }] } } as never;
      let done = false;
      void Promise.resolve(runner.before!(step, () => true)).then(() => { done = true; });
      await vi.advanceTimersByTimeAsync(10_000);
      expect(waits).toEqual(['next']);
      expect(done).toBe(false);
      expect(ui.get().narrator?.text).toBe('Một câu dẫn.');
      release(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(done).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});
