/** GDD Trang 1 v0.4 §5 / ca 05 — hướng dẫn di chuyển chỉ một lần theo hồ sơ. */
import { describe, expect, it } from 'vitest';
import { newSave } from '../../src/core/save';
import { MOVE_TUTORIAL_FLAG, T1_FLOW_FLAG, shouldShowMoveTutorial } from '../../src/game/runtime/tutorialGate';

describe('shouldShowMoveTutorial', () => {
  it('tài khoản mới: hiện; chơi lại (replay): không', () => {
    const s = newSave('a');
    expect(shouldShowMoveTutorial(s, false)).toBe(true);
    expect(shouldShowMoveTutorial(s, true)).toBe(false);
  });
  it('đã xong/bỏ qua (cờ hồ sơ): không hiện lại, kể cả chơi lại từ đầu', () => {
    const s = newSave('a');
    s.flags[MOVE_TUTORIAL_FLAG] = true;
    expect(shouldShowMoveTutorial(s, false)).toBe(false);
  });
  it('save cũ đã xong một Trang hoặc đã qua cuộc gặp Đức: coi như đã xem', () => {
    const a = newSave('a'); a.days['d.g06.01'] = { state: 'completed', replayed: false };
    expect(shouldShowMoveTutorial(a, false)).toBe(false);
    const b = newSave('b'); b.flags[T1_FLOW_FLAG] = true;
    expect(shouldShowMoveTutorial(b, false)).toBe(false);
  });
  it('save dở Trang 1 chưa qua s01 (tải lại giữa bài): vẫn hiện', () => {
    const s = newSave('a'); s.days['d.g06.01'] = { state: 'in_progress', replayed: false };
    expect(shouldShowMoveTutorial(s, false)).toBe(true);
  });
});
