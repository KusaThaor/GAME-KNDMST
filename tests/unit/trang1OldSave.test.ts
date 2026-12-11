/**
 * Save tạo bằng nội dung CŨ của Trang 1 (trước khi thêm s08a/s08b) phải mở được bằng nội dung mới:
 * không lùi bước, không mở lại việc đã xong; và lựa chọn mới không sinh số `choice_made`.
 */
import { describe, expect, it } from 'vitest';
import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import { EventBus } from '../../src/core/eventBus';
import { migrate, newSave, reconcileSave, type SaveState } from '../../src/core/save';
import { jumpTo } from '../../src/lab/gameTools';
import { QuestEngine } from '../../src/systems/questEngine';

const DAY = 'd.g06.01';
const Q = 'q_m1_main_01';
const NEW = [`${Q}.s08a`, `${Q}.s08b`];
const OLD_IDS = ['s01', 's01a', 's01b', 's01c', 's02', 's02b', 's03a', 's03', 's03b', 's03c', 's04', 's05', 's06', 's07', 's08'].map((n) => `${Q}.${n}`);

const config = contentConfig('test');
const idx = indexContent(CONTENT, config);
const oldIdx = indexContent({ ...CONTENT, quests: CONTENT.quests.map((q) => (q.id === Q ? { ...q, steps: q.steps.filter((s) => !NEW.includes(s.id)) } : q)) }, config);

/** Save của bản cũ → ghi ra chuỗi → đọc lại và khớp với nội dung mới (đúng đường game đi khi mở). */
const upgrade = (save: SaveState) => reconcileSave(migrate(JSON.parse(JSON.stringify(save))), idx);

function oldSaveAt(stepId: string): SaveState {
  const save = newSave('t');
  expect(jumpTo(save, oldIdx, DAY, stepId)).toBeNull();
  return save;
}

function open(save: SaveState) {
  const bus = new EventBus();
  const choices: boolean[] = [];
  bus.on('choice_made', (e) => choices.push(e.measured));
  const engine = new QuestEngine({ idx, save, bus });
  return { engine, choices, mode: engine.resume() };
}

describe('save cũ của Trang 1 sau khi thêm s08a/s08b', () => {
  it('ID các bước cũ giữ nguyên, hai bước mới chỉ chèn sau s08', () => {
    expect(oldIdx.quests.get(Q)!.steps.map((s) => s.id)).toEqual(OLD_IDS);
    expect(idx.quests.get(Q)!.steps.map((s) => s.id)).toEqual([...OLD_IDS, ...NEW]);
  });

  it('đang dở ở bất kỳ bước cũ nào → vẫn đúng bước đó', () => {
    for (const id of OLD_IDS.filter((i) => idx.steps.get(i)!.step.kind !== 'setFlag')) {      // setFlag tự chạy, không save nào dừng ở đó
      const { engine, mode } = open(upgrade(oldSaveAt(id)));
      expect(mode, id).toBe('day');
      expect(engine.mainStep()?.step.id, id).toBe(id);
    }
  });

  it('đang dở ở s08 → đi tiếp qua lựa chọn mới tới hết chuỗi; lựa chọn không tính vào số liệu', () => {
    const { engine, choices } = open(upgrade(oldSaveAt(`${Q}.s08`)));
    expect(engine.complete(`${Q}.s08`)).toBe(true);
    expect(engine.mainStep()?.step.id).toBe(`${Q}.s08a`);
    expect(engine.complete(`${Q}.s08a`, { option_id: 'next_time' })).toBe(true);
    expect(engine.complete(`${Q}.s08b`)).toBe(true);
    expect(engine.questState(Q)).toBe('completed');
    expect(choices).toEqual([false]);
  });

  it('đã xong chuỗi chính ở bản cũ → không bị mở lại để hỏi lựa chọn', () => {
    const save = oldSaveAt(`${Q}.s08`);
    const bus = new EventBus();
    const old = new QuestEngine({ idx: oldIdx, save, bus });
    old.resume();
    expect(old.complete(`${Q}.s08`)).toBe(true);
    expect(save.quests[Q].state).toBe('completed');
    const { engine } = open(upgrade(save));
    expect(engine.questState(Q)).toBe('completed');
    expect(engine.mainStep()?.step.id).toBeUndefined();
  });
});
