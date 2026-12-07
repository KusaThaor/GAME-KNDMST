import { beforeEach, describe, expect, it } from 'vitest';
import { IDENTITY_KEY, readIdentity, saveSuffix, writeIdentity } from '../../src/account/identity';
import { CONSENT_KEY, consentResearch, writeConsent } from '../../src/landing/consentState';
import { CONSENT_VERSION } from '../../src/config/consent';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, key: () => null, length: 0, clear: () => m.clear() }; };
beforeEach(() => {
  (globalThis as unknown as { localStorage: unknown }).localStorage = mem();
  (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = mem();
  (globalThis as unknown as { location: unknown }).location = { search: '' };
});

describe('identity: khách đồng ý nghiên cứu', () => {
  it('đọc/ghi lại đúng; khách thường không có cờ research; khóa lưu của khách vẫn là khóa cũ', () => {
    writeIdentity({ mode: 'guest', research: true });
    expect(readIdentity()).toEqual({ mode: 'guest', research: true });
    writeIdentity({ mode: 'guest' });
    expect(readIdentity()).toEqual({ mode: 'guest' });
    expect(saveSuffix({ mode: 'guest', research: true })).toBe('');
  });
  it('đổi giữa khách thường ↔ khách nghiên cứu bỏ mã tạm; giữ nguyên thì giữ', () => {
    writeIdentity({ mode: 'guest' });
    sessionStorage.setItem('vku.tmp', 'abc');
    writeIdentity({ mode: 'guest' });
    expect(sessionStorage.getItem('vku.tmp')).toBe('abc');
    writeIdentity({ mode: 'guest', research: true });
    expect(sessionStorage.getItem('vku.tmp')).toBeNull();
  });
  it('dữ liệu hỏng → null; research không phải true thì coi như không', () => {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify({ mode: 'guest', research: 'yes' }));
    expect(readIdentity()).toEqual({ mode: 'guest' });
    localStorage.setItem(IDENTITY_KEY, '{hỏng');
    expect(readIdentity()).toBeNull();
  });
});

describe('consentState: ô theo dõi của khách', () => {
  it('chỉ tính khi đúng phiên bản chữ và đã tick; mặc định không', () => {
    expect(consentResearch()).toBe(false);
    writeConsent(false);
    expect(consentResearch()).toBe(false);
    writeConsent(true);
    expect(consentResearch()).toBe(true);
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: '2026-12-07.1', at: 1, r: true }));
    expect(consentResearch()).toBe(false);                               // phiên bản cũ không có giá trị
    expect(CONSENT_VERSION).toBe('2026-12-07.2');
  });
});
