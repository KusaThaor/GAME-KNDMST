/**
 * Đáp án "nhận thông báo" đã gửi sau Trang 1. Những phiếu sau đó không hỏi lại nên gửi kèm đáp án này:
 * Các phiếu sau có mã riêng và giữ mã phiếu Trang 1 để đối soát.
 * Chỉ giữ trên máy, mỗi ô lưu một khóa — không đưa vào file lưu vì file lưu đồng bộ lên server theo tài khoản.
 */
import type { SurveyPlacement, SurveyRequest } from '../../../shared/api';
import { isUuid } from '../../../shared/events';
import { readIdentity, saveSuffix, type Identity } from '../../account/identity';
import { SURVEY } from '../../config/survey';
import { getTmp } from './tmp';

export interface Page1Carry { notify: 'yes' | 'maybe' | 'no'; id: string; page1_attempt_id?: string }

const keyOf = (id: Identity | null) => `vku.survey.p1notify${saveSuffix(id)}`;

/** Mỗi loại phiếu có một mã ổn định trong một lần chơi của tab hiện tại. */
export function attemptFor(placement: SurveyPlacement): string {
  const key = `vku.survey.${getTmp()}.${placement}`;
  try {
    const old = sessionStorage.getItem(key);
    if (old) return old;
    const id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
    return id;
  } catch { return crypto.randomUUID(); }
}

export function readCarry(identity: Identity | null): Page1Carry | null {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(identity)) ?? 'null') as Partial<Page1Carry> | null;
    if (!v || (v.notify !== 'yes' && v.notify !== 'maybe' && v.notify !== 'no') || typeof v.id !== 'string') return null;
    const page1AttemptId = typeof v.page1_attempt_id === 'string' && isUuid(v.page1_attempt_id) ? v.page1_attempt_id : undefined;
    return { notify: v.notify, id: v.id, ...(page1AttemptId ? { page1_attempt_id: page1AttemptId } : {}) };
  } catch { return null; }
}

export function keepCarry(identity: Identity | null, notify: unknown, attemptId: string): void {
  if (notify !== 'yes' && notify !== 'maybe' && notify !== 'no') return;
  try { localStorage.setItem(keyOf(identity), JSON.stringify({ notify, id: attemptId, page1_attempt_id: attemptId } satisfies Page1Carry)); } catch { /* bị chặn */ }
}

/** Gọi khi rời game mà chưa chơi hết. Gửi lại nhiều lần vô hại: server gộp theo mã riêng của phiếu thoát. */
export function sendCarriedExit(): void {
  const identity = readIdentity();
  const carry = readCarry(identity);
  if (!carry || (__DEV_TOOLS__ && new URLSearchParams(location.search).get('review') === '1')) return;
  const body: SurveyRequest = {
    attempt_id: attemptFor('exit'), survey_version: SURVEY.version, placement: 'exit', stage: 'a', trigger: 'menu',
    who: identity?.mode === 'account' ? 'account' : 'guest', tmp: getTmp(), answers: { notify: carry.notify }, carried: true,
    ...(carry.page1_attempt_id ? { page1_attempt_id: carry.page1_attempt_id } : {}),
  };
  try {
    void fetch('/api/feedback', {
      method: 'POST', keepalive: true, referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).catch(() => undefined);
  } catch { /* bỏ qua */ }
}
