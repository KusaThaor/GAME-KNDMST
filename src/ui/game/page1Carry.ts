/**
 * Đáp án "nhận thông báo" đã gửi sau Trang 1. Những phiếu sau đó không hỏi lại nên gửi kèm đáp án này:
 * chơi hết → vào phiếu cuối game; rời game giữa chừng → ghi vào phiếu "thoát" (không hiện câu hỏi).
 * Cả hai dùng CÙNG một mã phiếu, nên quay lại chơi hết thì phiếu "thoát" chuyển thành "cuối game", một người chỉ tính một lần.
 * Chỉ giữ trên máy, mỗi ô lưu một khóa — không đưa vào file lưu vì file lưu đồng bộ lên server theo tài khoản.
 */
import type { SurveyRequest } from '../../../shared/api';
import { readIdentity, saveSuffix, type Identity } from '../../account/identity';
import { SURVEY } from '../../config/survey';
import { getTmp } from './tmp';

export interface Page1Carry { notify: 'yes' | 'maybe' | 'no'; id: string }

const keyOf = (id: Identity | null) => `vku.survey.p1notify${saveSuffix(id)}`;

export function readCarry(identity: Identity | null): Page1Carry | null {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(identity)) ?? 'null') as Partial<Page1Carry> | null;
    return v && (v.notify === 'yes' || v.notify === 'maybe' || v.notify === 'no') && typeof v.id === 'string' ? { notify: v.notify, id: v.id } : null;
  } catch { return null; }
}

export function keepCarry(identity: Identity | null, notify: unknown): void {
  if (notify !== 'yes' && notify !== 'maybe' && notify !== 'no') return;
  try { localStorage.setItem(keyOf(identity), JSON.stringify({ notify, id: crypto.randomUUID() } satisfies Page1Carry)); } catch { /* bị chặn */ }
}

/** Gọi khi rời game mà chưa chơi hết. Gửi lại nhiều lần vô hại: server bỏ phiếu trùng mã. */
export function sendCarriedExit(): void {
  const identity = readIdentity();
  const carry = readCarry(identity);
  if (!carry || (__DEV_TOOLS__ && new URLSearchParams(location.search).get('review') === '1')) return;
  const body: SurveyRequest = {
    attempt_id: carry.id, survey_version: SURVEY.version, placement: 'exit', stage: 'a', trigger: 'menu',
    who: identity?.mode === 'account' ? 'account' : 'guest', tmp: getTmp(), answers: { notify: carry.notify }, carried: true,
  };
  try {
    void fetch('/api/feedback', {
      method: 'POST', keepalive: true, referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).catch(() => undefined);
  } catch { /* bỏ qua */ }
}
