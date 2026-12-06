import { describe, expect, it } from 'vitest';
import { MemoryKv, MemoryPhotoStore } from '../../src/core/save';
import { bootSync, carryGuestSave, copyPhotos, pickSave, readMeta, type SyncEnv, type SyncMeta } from '../../src/account/progressSync';

const m = (over: Partial<SyncMeta> = {}): SyncMeta => ({ rev: 2, dirty: false, dirty_at: 0, ...over });
const srv = (over: Partial<{ save: string | null; rev: number; updated_at: number }> = {}) => ({ save: '{"s":1}', rev: 3, updated_at: 1000, ...over });
const SLOT = '0123456789abcdef';

describe('pickSave', () => {
  it('server mới hơn, máy sạch → use_server', () => {
    expect(pickSave({ raw: '{}', meta: m() }, srv())).toEqual({ action: 'use_server' });
  });
  it('máy dirty, cùng rev → push_local', () => {
    expect(pickSave({ raw: '{}', meta: m({ dirty: true, dirty_at: 5 }) }, srv({ rev: 2 }))).toEqual({ action: 'push_local' });
  });
  it('cả hai đổi: server mới hơn thắng, cất bản máy', () => {
    expect(pickSave({ raw: '{}', meta: m({ dirty: true, dirty_at: 500 }) }, srv({ updated_at: 1000 }))).toEqual({ action: 'use_server', conflictBackup: 'local' });
  });
  it('cả hai đổi: máy mới hơn thắng, cất bản server', () => {
    expect(pickSave({ raw: '{}', meta: m({ dirty: true, dirty_at: 2000 }) }, srv({ updated_at: 1000 }))).toEqual({ action: 'push_local', conflictBackup: 'server' });
  });
  it('server rỗng: máy có bản → push_local; máy cũng không có → none', () => {
    expect(pickSave({ raw: '{}', meta: m({ rev: 0 }) }, srv({ save: null, rev: 0, updated_at: 0 }))).toEqual({ action: 'push_local' });
    expect(pickSave({ raw: null, meta: m({ rev: 0 }) }, srv({ save: null, rev: 0, updated_at: 0 }))).toEqual({ action: 'none' });
  });
  it('không đổi gì → none; máy chưa có bản mà server có → use_server', () => {
    expect(pickSave({ raw: '{}', meta: m({ rev: 3 }) }, srv())).toEqual({ action: 'none' });
    expect(pickSave({ raw: null, meta: m({ rev: 0 }) }, srv())).toEqual({ action: 'use_server' });
  });
});

describe('bootSync', () => {
  const env = (kv: MemoryKv, res: () => Promise<Response>): SyncEnv => ({ kv, fetchFn: res as unknown as typeof fetch, now: () => 9000 });
  const ok = (b: unknown, status = 200) => async () => new Response(JSON.stringify(b), { status });
  it('use_server: ghi file lưu + meta sạch', async () => {
    const kv = new MemoryKv();
    await bootSync({ mode: 'account', slot: SLOT, research: false }, env(kv, ok({ ok: true, save: '{"player_name":"SyncTest"}', rev: 3, updated_at: 100 })));
    expect(kv.getItem(`htx.save.${SLOT}`)).toContain('SyncTest');
    expect(readMeta(kv, SLOT)).toEqual({ rev: 3, dirty: false, dirty_at: 0 });
  });
  it('lỗi mạng / 401 → không đổi gì, không ném', async () => {
    const kv = new MemoryKv();
    kv.setItem(`htx.save.${SLOT}`, '{"a":1}');
    await bootSync({ mode: 'account', slot: SLOT, research: false }, env(kv, async () => { throw new TypeError('offline'); }));
    await bootSync({ mode: 'account', slot: SLOT, research: false }, env(kv, ok({ ok: false, error: 'session_required' }, 401)));
    expect(kv.getItem(`htx.save.${SLOT}`)).toBe('{"a":1}');
  });
  it('khách: không gọi fetch', async () => {
    let called = false;
    await bootSync({ mode: 'guest' }, env(new MemoryKv(), async () => { called = true; return new Response('{}'); }));
    expect(called).toBe(false);
  });
});

describe('carryGuestSave', () => {
  it('slot trống thì chép; slot đã có thì không', () => {
    const kv = new MemoryKv();
    kv.setItem('htx.save', '{"guest":1}');
    expect(carryGuestSave(kv, SLOT)).toBe(true);
    expect(kv.getItem(`htx.save.${SLOT}`)).toBe('{"guest":1}');
    kv.setItem('htx.save', '{"guest":2}');
    expect(carryGuestSave(kv, SLOT)).toBe(false);
    expect(kv.getItem(`htx.save.${SLOT}`)).toBe('{"guest":1}');
  });
  it('khách không có bản → không chép', () => {
    expect(carryGuestSave(new MemoryKv(), SLOT)).toBe(false);
  });
});

describe('copyPhotos', () => {
  it('chép mọi ảnh sang kho mới', async () => {
    const a = new MemoryPhotoStore(), b = new MemoryPhotoStore();
    await a.put('p1', new Uint8Array([1])); await a.put('p2', new Uint8Array([2]));
    expect(await copyPhotos(a, b)).toBe(2);
    expect(await b.keys()).toEqual(['p1', 'p2']);
  });
});
