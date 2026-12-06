/**
 * Gọi /api/auth và /api/go từ trình duyệt. Không bao giờ ném lỗi: mạng hỏng → `unavailable`.
 * Phiên đăng nhập là cookie HttpOnly do server đặt; code trang không đọc được.
 */
import type { AuthRequest, AuthResponse, CounterRequest } from '../../shared/api';
import type { CounterId, LinkSource } from '../../shared/metrics';

export async function callAuth(req: AuthRequest, fetchImpl: typeof fetch = fetch.bind(globalThis)): Promise<AuthResponse> {
  try {
    const res = await fetchImpl('/api/auth', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req), credentials: 'same-origin',
    });
    const body = (await res.json().catch(() => null)) as AuthResponse | null;
    if (body && typeof body === 'object' && typeof body.ok === 'boolean') return body;
    return { ok: false, error: res.status === 503 ? 'unavailable' : 'bad_request' };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

/** Bộ đếm trước khi chọn cách chơi (landing, cta, notice, consent, signup_open, guest_start). Gửi rồi quên: lỗi cũng không báo người chơi. */
export function postCounter(c: CounterId, first: boolean, src?: LinkSource, fetchImpl: typeof fetch = fetch.bind(globalThis), dayFirst?: boolean): void {
  const body: CounterRequest = { c, first, ...(dayFirst === undefined ? {} : { day_first: dayFirst }), ...(src ? { src } : {}) };
  try {
    void fetchImpl('/api/go', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true, credentials: 'same-origin' }).catch(() => undefined);
  } catch { /* */ }
}
