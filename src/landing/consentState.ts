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

export function writeConsent(): void {
  try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION, at: Date.now() })); } catch { /* bị chặn */ }
  try {
    if (sessionStorage.getItem(SRC_KEY) === null) {
      const s = new URLSearchParams(location.search).get('src') ?? '';
      sessionStorage.setItem(SRC_KEY, (LINK_SOURCES as readonly string[]).includes(s) ? s : 'direct');
    }
  } catch { /* bị chặn */ }
}
