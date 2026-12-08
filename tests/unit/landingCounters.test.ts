import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countNow } from '../../src/landing/counters';

/** Cờ localStorage `vku.c.*` chỉ được ghi SAU khi /api/go trả 2xx (mạng hỏng không làm mất landing_u/landing_d/cta_u). */
describe('landing counters: cờ ghi sau khi server nhận', () => {
  let store: Map<string, string>;
  let calls: { first: boolean; day_first?: boolean }[];
  const setFetch = (impl: () => Promise<{ ok: boolean }>) => {
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: { body: string }) => { calls.push(JSON.parse(init.body)); return impl(); }));
  };
  beforeEach(() => {
    store = new Map(); calls = [];
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
    vi.stubGlobal('location', { search: '?src=threads' });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('lỗi mạng → không ghi cờ, lần sau vẫn là lần đầu', async () => {
    setFetch(async () => { throw new TypeError('network'); });
    await countNow('cta');
    expect(calls).toEqual([{ c: 'cta', first: true }]);
    expect([...store.keys()]).toEqual([]);
    setFetch(async () => ({ ok: true }));
    await countNow('cta');
    expect(calls[1]).toMatchObject({ first: true });
    expect(store.get('vku.c.cta')).toBe('1');
  });

  it('5xx cũng không ghi cờ; 2xx ghi cờ, lần sau first=false', async () => {
    setFetch(async () => ({ ok: false }));
    await countNow('signup_open');
    expect(store.size).toBe(0);
    setFetch(async () => ({ ok: true }));
    await countNow('signup_open');
    expect(store.get('vku.c.signup_open')).toBe('1');
    await countNow('signup_open');
    expect(calls.map((x) => x.first)).toEqual([true, true, false]);
  });

  it('landing: cờ người và cờ ngày đều chỉ ghi sau 2xx', async () => {
    setFetch(async () => { throw new TypeError('network'); });
    await countNow('landing');
    expect(calls[0]).toMatchObject({ first: true, day_first: true });
    expect(store.size).toBe(0);
    setFetch(async () => ({ ok: true }));
    await countNow('landing');
    expect(calls[1]).toMatchObject({ first: true, day_first: true });
    expect([...store.keys()].filter((k) => k.startsWith('vku.c.landing')).length).toBe(2);
    await countNow('landing');
    expect(calls[2]).toMatchObject({ first: false, day_first: false });
  });

  it('hai lượt đồng thời: chỉ một lượt mang first=true (không đếm đúp người)', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    setFetch(async () => { await gate; return { ok: true }; });
    const a = countNow('cta'); const b = countNow('cta');
    release(); await Promise.all([a, b]);
    expect(calls.map((x) => x.first)).toEqual([true, false]);
    expect(store.get('vku.c.cta')).toBe('1');
  });

  it('localStorage bị chặn: vẫn gửi, không ném lỗi', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    setFetch(async () => ({ ok: true }));
    await expect(countNow('consent')).resolves.toBeUndefined();
    expect(calls[0]).toMatchObject({ first: true });
  });

  it('từ trình duyệt nhúng (from=inapp) không đếm cta lần hai', async () => {
    vi.stubGlobal('location', { search: '?from=inapp' });
    setFetch(async () => ({ ok: true }));
    await countNow('cta');
    expect(calls).toHaveLength(0);
  });
});
