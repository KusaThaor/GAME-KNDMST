/**
 * GDD Trang 1 v0.4 — tải lại giữa chừng (ca 10, 23, 27): ánh xạ save cũ, mốc mở cửa 6A1, phạt về lớp trễ không trừ lặp.
 */
import { describe, expect, it } from 'vitest';
import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import { EventBus } from '../../src/core/eventBus';
import { LEGACY_STEP_MAP, migrate, newSave, reconcileSave, type SaveState } from '../../src/core/save';
import { doorsShouldBeOpen } from '../../src/game/runtime/followController';
import { createLateRunner } from '../../src/game/runtime/lateRunner';
import { T1_FLOW_FLAG } from '../../src/game/runtime/tutorialGate';
import { jumpTo } from '../../src/lab/gameTools';
import { lateView } from '../../src/systems/lateReturn';
import { QuestEngine } from '../../src/systems/questEngine';
import { createUiStore } from '../../src/ui/game/store';

const idx = indexContent(CONTENT, contentConfig('test'));
const DAY = 'd.g06.01';
const Q = 'q_m1_main_01';
const day = idx.days.get(DAY)!;
const reload = (s: SaveState) => migrate(JSON.parse(JSON.stringify(s)));

function saveAt(stepId: string): SaveState {
  const save = newSave('t');
  expect(jumpTo(save, idx, DAY, `${Q}.${stepId}`)).toBeNull();
  return save;
}
function resumed(save: SaveState) {
  const bus = new EventBus();
  const engine = new QuestEngine({ idx, save, bus });
  expect(engine.resume()).toBe('day');
  return { engine, bus };
}

describe('LEGACY_STEP_MAP — save cũ của Trang 1 (ca 27)', () => {
  it('chỉ có đá cầu cũ (s03) phải ánh xạ; mọi id cũ còn tồn tại', () => {
    expect(LEGACY_STEP_MAP[Q]).toEqual({ [`${Q}.s03`]: `${Q}.s03a` });
    for (const n of ['s01', 's02', 's03', 's04', 's05', 's06', 's07', 's08']) expect(idx.steps.has(`${Q}.${n}`), n).toBe(true);
  });

  it('save cũ đang ở đá cầu (không có cờ luồng mới) → s03a: tự đi ra vòng đá cầu', () => {
    const save = saveAt('s03');
    delete save.flags[T1_FLOW_FLAG];
    expect(reconcileSave(save, idx).quests[Q].step_id).toBe(`${Q}.s03a`);
    expect(save.current.step_id).toBe(`${Q}.s03a`);
  });

  it('save cũ đã được ánh xạ sang s03a, đi tới s03 rồi tải lại → giữ s03, không lặp đoạn ra sân', () => {
    const save = saveAt('s03');
    delete save.flags[T1_FLOW_FLAG];
    reconcileSave(save, idx);
    expect(save.flags[T1_FLOW_FLAG]).toBe(true);
    save.quests[Q].step_id = `${Q}.s03`;
    expect(reconcileSave(reload(save), idx).quests[Q].step_id).toBe(`${Q}.s03`);
  });

  it('save mới đang ở đá cầu (đã qua s01a đặt cờ) giữ nguyên s03, không bị kéo lùi', () => {
    const save = saveAt('s03');
    expect(save.flags[T1_FLOW_FLAG]).toBe(true);
    expect(reconcileSave(reload(save), idx).quests[Q].step_id).toBe(`${Q}.s03`);
  });

  it('save cũ đang ở s02 (trong lớp) → vẫn s02, cửa lớp mở sẵn; s05 cũ → s05 mới', () => {
    for (const n of ['s02', 's05', 's06']) {
      const save = saveAt(n);
      delete save.flags[T1_FLOW_FLAG];
      expect(reconcileSave(save, idx).quests[Q].step_id, n).toBe(`${Q}.${n}`);
      expect(doorsShouldBeOpen(resumed(save).engine, day), n).toBe(true);
    }
  });
});

describe('cửa lớp 6A1 — mốc mở cửa là checkpoint (ca 10)', () => {
  it('trước mốc: cửa đóng; sau mốc (tải lại ở s01c trở đi): mở sẵn, quest không kẹt', () => {
    expect(day.closed_doors).toEqual(['door_6a1']);
    const before = resumed(saveAt('s01b'));
    expect(before.engine.mainStep()?.step.kind).toBe('follow');
    expect(doorsShouldBeOpen(before.engine, day)).toBe(false);
    const after = resumed(saveAt('s01c'));
    expect(after.engine.mainStep()?.step.id).toBe(`${Q}.s01c`);
    expect(doorsShouldBeOpen(after.engine, day)).toBe(true);
  });

  it('hoàn thành bước follow chuyển sang bàn phát sáng (goto) — kích hoạt cảnh chỉ khi tới bàn, một lần', () => {
    const { engine } = resumed(saveAt('s01b'));
    expect(engine.complete(`${Q}.s01b`)).toBe(true);
    expect(engine.mainStep()?.step).toMatchObject({ id: `${Q}.s01c`, kind: 'goto', target: 'itr.thcs.desk3' });
    expect(engine.trigger('arrive', 'itr.thcs.shuttle_ring')).toBeNull();     // chạy ngang chỗ khác: chưa kích hoạt
    expect(engine.trigger('arrive', 'itr.thcs.desk3')?.action).toBe('completed');
    expect(engine.trigger('arrive', 'itr.thcs.desk3')).toBeNull();            // không kích hoạt lần hai
    expect(engine.mainStep()?.step.id).toBe(`${Q}.s02`);
  });
});

describe('phạt về lớp trễ qua tải lại (ca 22–23)', () => {
  function setup(coin: number, base?: SaveState) {
    const save = base ?? saveAt('s03b');
    if (!base) save.wallet = { coin, stamp: 0 };
    const { engine, bus } = resumed(save);
    const ui = createUiStore();
    const saves: string[] = [];
    bus.on('save_requested', (e) => saves.push(e.reason));
    const run = createLateRunner({ save, bus, engine, ui });
    const step = engine.mainStep()!.step;
    expect(step.kind).toBe('late_return');
    const play = (sec: number, active = true, arrived = false) => { for (let t = 0; t < sec; t += 0.1) run.tick(0.1, { step: engine.mainStep()?.step ?? null, active, arrived }); };
    return { save, engine, ui, play, saves };
  }

  it('−10 Xu ở 60 s và 120 s; HUD đếm ngược; menu/thoại không tính', () => {
    const h = setup(450);
    h.play(30, false);
    expect(h.ui.get().lateTimer).toEqual({ next_s: 60, lost: 0 });
    h.play(59);
    expect(h.save.wallet?.coin).toBe(450);
    h.play(2);
    expect(h.save.wallet?.coin).toBe(440);
    expect(h.ui.get().lateTimer?.lost).toBe(10);
    expect(h.saves).toContain('late_penalty');
    h.play(60);
    expect(h.save.wallet?.coin).toBe(430);
  });

  it('tải lại sau khi bị trừ: không trừ lặp kỳ đã xử lý; về lớp với số dư < 10 thì chặn ở 0 và vẫn đi tiếp', () => {
    const a = setup(15);
    a.play(65);
    expect(a.save.wallet?.coin).toBe(5);
    const b = setup(0, reload(a.save));
    b.play(1);
    expect(b.save.wallet?.coin).toBe(5);                    // không trừ lại kỳ 1
    expect(lateView(b.save)?.lost).toBe(10);
    b.play(60);
    expect(b.save.wallet?.coin).toBe(0);                    // chặn ở 0
    expect(b.engine.mainStep()?.step.id).toBe(`${Q}.s03b`);
    b.play(0.2, true, true);                                // qua ngưỡng cửa lớp
    expect(b.engine.mainStep()?.step.id).toBe(`${Q}.s03c`);
    expect(b.ui.get().lateTimer).toBeNull();
    b.play(300);
    expect(b.save.wallet?.coin).toBe(0);
  });
});

describe('old Trang 4 lineup checkpoint', () => {
  it.each([['playful', 's05'], ['', 's02']])('restores %s to %s only once', (style, target) => {
    const save = newSave('t');
    const q = 'q_m1_main_05';
    save.quests[q] = { state: 'active', step_id: q + '.s04', progress: [] };
    if (style) save.flags['m1.group_photo_style'] = style;
    reconcileSave(save, idx);
    expect(save.quests[q].step_id).toBe(q + '.' + target);
    expect(reconcileSave(reload(save), idx).quests[q].step_id).toBe(q + '.' + target);
  });
});
