/**
 * Gọi /api/auth và /api/go từ trình duyệt. Không bao giờ ném lỗi: mạng hỏng → `unavailable`.
 * Phiên đăng nhập là cookie HttpOnly do server đặt; code trang không đọc được.
 */
import type { AuthRequest, AuthResponse, CounterRequest } from '../../shared/api';
import type { CounterId } from '../../shared/metrics';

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

/**
 * Bộ đếm trước khi chọn cách chơi (landing, cta, notice, consent, signup_open, guest_start). Lỗi không báo người chơi, không ném lỗi.
 * Trả về `true` khi server trả 2xx (đã đếm); lỗi mạng/4xx/5xx → `false` để chỗ gọi quyết định có ghi cờ "đã đếm" hay không.
 */
export async function postCounter(c: CounterId, first: boolean, src?: CounterRequest['src'], fetchImpl: typeof fetch = fetch.bind(globalThis), dayFirst?: boolean, nostore?: boolean, requestId?: string): Promise<boolean> {
  const body: CounterRequest = { c, first, ...(dayFirst === undefined ? {} : { day_first: dayFirst }), ...(src ? { src } : {}), ...(nostore ? { nostore: true } : {}), ...(requestId ? { request_id: requestId } : {}) };
  try {
    const res = await fetchImpl('/api/go', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true, credentials: 'same-origin' });
    return res.ok;
  } catch { return false; }
}
