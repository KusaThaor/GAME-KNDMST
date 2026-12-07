import { describe, expect, it } from 'vitest';
import { newSave } from '../../src/core/save';
import { furthestPage, LAST_SEEN_FLAG, RETURN_ASKED_FLAG, RETURN_GAP_MS, shouldAskReturn } from '../../src/game/runtime/returnSurvey';

const PAGES = ['p1', 'p2', 'p3', 'p4'];
const NOW = 1_800_000_000_000;

function played(lastSeenAgoMs: number | null) {
  const s = newSave('00000000-0000-4000-8000-000000000001');
  (s.days as Record<string, { state: string }>).p1 = { ...(s.days as Record<string, object>).p1, state: 'completed' } as { state: string };
  if (lastSeenAgoMs !== null) s.flags[LAST_SEEN_FLAG] = NOW - lastSeenAgoMs;
  return s;
}

describe('hỏi lại người bỏ dở khi quay lại', () => {
  it('xong ≥1 Trang, vắng ≥30 phút, chưa hỏi, chưa gửi phiếu thoát → hỏi', () => {
    expect(shouldAskReturn(played(RETURN_GAP_MS), NOW, false, PAGES)).toBe(true);
  });
  it('vắng chưa tới 30 phút → không hỏi', () => {
    expect(shouldAskReturn(played(RETURN_GAP_MS - 1), NOW, false, PAGES)).toBe(false);
  });
  it('chưa có mốc lần cuối thấy (bản lưu cũ) → không hỏi', () => {
    expect(shouldAskReturn(played(null), NOW, false, PAGES)).toBe(false);
  });
  it('đã hỏi rồi / đã gửi phiếu thoát / đã xong bản thử → không hỏi', () => {
    const asked = played(RETURN_GAP_MS); asked.flags[RETURN_ASKED_FLAG] = true;
    expect(shouldAskReturn(asked, NOW, false, PAGES)).toBe(false);
    expect(shouldAskReturn(played(RETURN_GAP_MS), NOW, true, PAGES)).toBe(false);
    const done = played(RETURN_GAP_MS); done.public_demo_done = true;
    expect(shouldAskReturn(done, NOW, false, PAGES)).toBe(false);
  });
  it('chưa xong Trang nào → không hỏi', () => {
    const s = newSave('00000000-0000-4000-8000-000000000002');
    s.flags[LAST_SEEN_FLAG] = NOW - RETURN_GAP_MS * 2;
    expect(shouldAskReturn(s, NOW, false, PAGES)).toBe(false);
  });
  it('furthestPage đếm Trang xa nhất đã tới', () => {
    expect(furthestPage(played(0), PAGES)).toBeGreaterThanOrEqual(1);
  });
});
