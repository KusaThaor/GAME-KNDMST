/** Đồng ý đã ghi trên máy (sau màn IntroConsentDialog) và nguồn link. Chỉ cờ + phiên bản + thời điểm; không phải mã nhận dạng. */
import { CONSENT_VERSION } from '../config/consent';
import { LINK_SOURCES } from '../../shared/metrics';

export const CONSENT_KEY = 'vku.consent';
export const SRC_KEY = 'vku.src';

export function validConsent(): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null') as { v?: unknown } | null;
    return v?.v === CONSENT_VERSION;
  } catch { return false; }
}

/** Khách đã tick ô "theo dõi các bước chơi gắn với mã ngẫu nhiên" ở màn Trước khi chơi (đúng phiên bản chữ hiện tại)? */
export function consentResearch(): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null') as { v?: unknown; r?: unknown } | null;
    return v?.v === CONSENT_VERSION && v.r === true;
  } catch { return false; }
}

export function writeConsent(research = false): void {
  try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION, at: Date.now(), ...(research ? { r: true } : {}) })); } catch { /* bị chặn */ }
  try {
    if (sessionStorage.getItem(SRC_KEY) === null) {
      const p = new URLSearchParams(location.search);
      const s = (p.get('src')?.trim() || p.get('utm_source')?.trim() || p.get('source')?.trim() || '').toLowerCase();
      const source = s === 'story' ? 'facebook' : s;
      sessionStorage.setItem(SRC_KEY, (LINK_SOURCES as readonly string[]).includes(source) ? source : 'direct');
    }
  } catch { /* bị chặn */ }
}
