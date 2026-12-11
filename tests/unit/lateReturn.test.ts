import { describe, expect, it } from 'vitest';
import { migrate, newSave, type SaveState } from '../../src/core/save';
import { LATE_RETURN } from '../../src/config/lateReturn';
import { beginLate, endLate, latePeriodsDue, lateView, tickLate } from '../../src/systems/lateReturn';
import { beginDayPlay } from '../../src/systems/rewards';

const DAY = 'd.g06.01';
const STEP = 'q_m1_main_01.s03b';
const reload = (save: SaveState) => migrate(JSON.parse(JSON.stringify(save)));
/** Chơi chủ động `ms` theo từng khung 50 ms (như vòng lặp game). Trả tổng xu bị trừ. */
const play = (save: SaveState, ms: number) => {
  let charged = 0;
  for (let t = 0; t < ms; t += 50) charged += tickLate(save, DAY, STEP, 50)?.charged ?? 0;
  return charged;
};
const setup = (coin = 450) => { const s = newSave('t'); s.wallet = { coin, stamp: 50 }; beginDayPlay(s, DAY); beginLate(s, DAY, STEP); return s; };

describe('lateReturn — phạt về lớp trễ (GDD §8, ca 22–23)', () => {
  it('mốc đầu 60 s, mốc sau 120 s: mỗi phút tròn −10 Xu', () => {
    expect(LATE_RETURN).toMatchObject({ grace_s: 0, period_s: 60, penalty_per_min: 10 });
    expect([0, 59_999, 60_000, 119_999, 120_000].map(ms => latePeriodsDue(ms))).toEqual([0, 0, 1, 1, 2]);
    const save = setup();
    expect(lateView(save)).toEqual({ next_s: 60, lost: 0 });
    expect(play(save, 59_950)).toBe(0);
    expect(lateView(save)?.next_s).toBe(1);
    expect(play(save, 50)).toBe(10);
    expect(save.wallet?.coin).toBe(440);
    expect(lateView(save)).toEqual({ next_s: 60, lost: 10 });
    expect(play(save, 60_000)).toBe(10);
    expect(save.wallet?.coin).toBe(430);
    expect(lateView(save)).toEqual({ next_s: 60, lost: 20 });
  });

  it('tải lại sau khi bị trừ: giữ thời gian + kỳ đã xử lý, không trừ lặp', () => {
    let save = setup();
    play(save, 70_000);
    expect(save.wallet?.coin).toBe(440);
    save = reload(save);
    expect(beginLate(save, DAY, STEP)).toEqual({ next_s: 50, lost: 10 });
    expect(tickLate(save, DAY, STEP, 50)?.charged).toBe(0);
    expect(save.wallet?.coin).toBe(440);
    play(save, 50_000);
    expect(save.wallet?.coin).toBe(430);
  });

  it('ví dưới 10: chặn ở 0, vẫn tính tiếp không lỗi', () => {
    const save = setup(5);
    expect(play(save, 60_000)).toBe(5);
    expect(save.wallet?.coin).toBe(0);
    expect(play(save, 60_000)).toBe(0);
    expect(save.wallet?.coin).toBe(0);
    expect(lateView(save)?.lost).toBe(20);
  });

  it('khung hình treo / mở lại tab không nhảy cóc qua nhiều phút', () => {
    const save = setup();
    tickLate(save, DAY, STEP, 10 * 60_000);
    expect(save.late?.ms).toBe(LATE_RETURN.max_tick_ms);
    expect(save.wallet?.coin).toBe(450);
  });

  it('chưa bắt đầu hoặc khác bước thì không tính; chơi lại Trang tính lại từ 0', () => {
    const save = setup();
    expect(tickLate(save, DAY, 'khac', 50)).toBeNull();
    play(save, 60_000);
    expect(endLate(save)).toBe(10);
    beginDayPlay(save, DAY);                                  // chơi lại Trang = khóa mới
    expect(tickLate(save, DAY, STEP, 50)).toBeNull();
    expect(beginLate(save, DAY, STEP)).toEqual({ next_s: 60, lost: 0 });
    expect(save.late?.applied).toBe(0);
  });
});
