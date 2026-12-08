/** Tracker kỳ đo MVP: chống đếm lặp bằng cờ, gom bucket, gửi lại giữ nguyên lô, 401 thì ngừng, hàng đợi research sống qua tải lại. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollectBatch } from '../../shared/events';
import { validateBatch } from '../../shared/events';
import { correctedMs, vnDay } from '../../shared/metrics';
import { cleanLegacyAnalytics, Tracker, type TrackerOptions } from '../../src/analytics/tracker';
import { writeIdentity, type Identity } from '../../src/account/identity';
import { MemoryKv, SaveStore, newSave } from '../../src/core/save';

class Mem implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
}
let local: Mem, session: Mem;
beforeEach(() => { local = new Mem(); session = new Mem(); vi.stubGlobal('localStorage', local); vi.stubGlobal('sessionStorage', session); });
afterEach(() => vi.unstubAllGlobals());

const GUEST: Identity = { mode: 'guest' };
const ACCOUNT: Identity = { mode: 'account', slot: 'aaaaaaaaaaaaaaaa', research: false };
const RESEARCH: Identity = { mode: 'account', slot: 'bbbbbbbbbbbbbbbb', research: true };

function setup(identity: Identity, over: Partial<TrackerOptions> = {}, statuses: (number | 'net')[] = []) {
  const sent: CollectBatch[] = [];
  const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)) as CollectBatch);
    const st = statuses.shift() ?? 200;
    if (st === 'net') throw new Error('offline');
    return new Response(JSON.stringify({ ok: st < 300 }), { status: st });
  }) as unknown as typeof fetch;
  const t = new Tracker({ identity, releaseStage: 'prototype', autoFlush: false, retryMs: 0, fetchImpl, ...over });
  return { t, sent, fetchImpl: fetchImpl as unknown as ReturnType<typeof vi.fn> };
}

describe('Tracker: số đếm', () => {
  it('khách: bước gửi một lần, lô hợp lệ với server, không có event thô', async () => {
    const { t, sent } = setup(GUEST);
    t.step('enter'); t.step('enter');
    await t.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].events).toEqual([]);
    expect(sent[0].tally?.who).toBe('guest');
    expect(sent[0].tally?.buckets[0].steps).toEqual(['enter']);
    expect(validateBatch(sent[0]).ok).toBe(true);
    expect(local.getItem('vku.seen')).toContain('enter');
    expect(local.getItem('htx.visitor_id')).toBeNull();
  });

  it('cờ đã đếm sống qua tải lại; ô lưu của tài khoản có cờ riêng', async () => {
    const a = setup(GUEST); a.t.step('enter'); await a.t.flush();
    const b = setup(GUEST); b.t.step('enter'); await b.t.flush();
    expect(b.sent).toHaveLength(0);
    const c = setup(ACCOUNT); c.t.step('enter'); await c.t.flush();
    expect(c.sent).toHaveLength(1);
    expect(local.getItem(`vku.seen.${ACCOUNT.mode === 'account' ? ACCOUNT.slot : ''}`)).toContain('enter');
  });

  it('cờ chỉ ghi xuống máy sau khi server nhận 2xx: lô bị bỏ (400) hoặc chưa gửi được thì lần sau vẫn gửi lại bước', async () => {
    const bad = setup(GUEST, {}, [400]);
    bad.t.step('enter');                                       // step gửi ngay → server trả 400
    await bad.t.flush();
    expect(local.getItem('vku.seen')).toBeNull();            // 400: lô bị bỏ, cờ không được ghi
    bad.t.step('enter'); await bad.t.flush();
    expect(bad.sent).toHaveLength(1);                        // trong cùng phiên không gửi trùng
    session.clear();
    const again = setup(GUEST); again.t.step('enter'); await again.t.flush();
    expect(again.sent[0].tally!.buckets[0].steps).toEqual(['enter']);
    expect(local.getItem('vku.seen')).toContain('enter');   // 2xx: giờ mới ghi

    const net = setup(GUEST, {}, ['net', 'net', 'net']);
    net.t.step('page1'); await net.t.flush();
    expect(local.getItem('vku.seen')).not.toContain('page1');
  });

  it('tải lại trang khi lô còn treo: không phát sinh bước/khu vực thứ hai, lô treo được gửi lại', async () => {
    const a = setup(GUEST, {}, ['net', 'net', 'net']);
    a.t.step('enter'); a.t.area('shop', { n: 1 }); await a.t.flush();
    const b = setup(GUEST);                                  // cùng tab (sessionStorage còn tmp + hàng đợi)
    b.t.step('enter'); b.t.area('shop', { n: 1 });
    await b.t.flush();
    const all = b.sent.flatMap((x) => x.tally!.buckets);
    expect(all.reduce((n, k) => n + k.steps.filter((s) => s === 'enter').length, 0)).toBe(1);
    expect(all.reduce((n, k) => n + (k.areas.shop?.u ?? 0), 0)).toBe(1);
  });

  it('src: lấy từ sessionStorage "vku.src", giá trị lạ hoặc thiếu → direct; server nhận lô hợp lệ', async () => {
    session.setItem('vku.src', 'threads');
    const a = setup(GUEST); a.t.step('enter'); await a.t.flush();
    expect(a.sent[0].tally!.src).toBe('threads');
    expect(validateBatch(a.sent[0]).batch?.tally?.src).toBe('threads');
    session.setItem('vku.src', 'hack<script>');
    const b = setup(GUEST); b.t.step('page1'); await b.t.flush();
    expect(b.sent[0].tally!.src).toBe('direct');
    session.removeItem('vku.src');
    const c = setup(ACCOUNT); c.t.step('enter'); await c.t.flush();
    expect(c.sent[0].tally!.src).toBe('direct');
  });

  it('khu vực: u=1 lần đầu, n/s cộng dồn; nd=1 một lần mỗi ngày VN', async () => {
    const { t, sent } = setup(GUEST);
    t.area('shop', { n: 1 }); t.area('shop', { n: 1 }); t.area('shop', { s: 5 });
    t.track('active_heartbeat', { active_delta_ms: 15000 }); t.track('active_heartbeat', { active_delta_ms: 15000 });
    await t.flush();
    const b = sent[0].tally!.buckets[0];
    expect(b.areas.shop).toEqual({ n: 2, s: 5, u: 1 });
    expect(b.sec).toBe(30);
    expect(b.nd).toBe(1);
    expect(sent[0].events).toEqual([]);                      // nhịp giờ chơi không thành event thô
    t.track('active_heartbeat', { active_delta_ms: 15000 });
    await t.flush();
    expect(sent[1].tally!.buckets[0].nd).toBe(0);
  });

  it('sang ngày VN thì mở bucket mới', async () => {
    let now = Date.parse('2026-12-06T10:00:00Z');
    const { t, sent } = setup(GUEST, { now: () => now });
    t.track('active_heartbeat', { active_delta_ms: 15000 });
    now += 24 * 3600_000;
    t.track('active_heartbeat', { active_delta_ms: 15000 });
    await t.flush();
    const bs = sent[0].tally!.buckets;
    expect(bs).toHaveLength(2);
    expect(vnDay(Date.parse(bs[0].t))).not.toBe(vnDay(Date.parse(bs[1].t)));
  });

  it('người research: event thô có, area_event gộp giây, không dùng cờ', async () => {
    const { t, sent } = setup(RESEARCH);
    t.area('shop', { n: 1 }); t.area('shop', { s: 5 }); t.area('shop', { s: 10 });
    t.track('page_started', { page_id: 'd.g06.01' });
    await t.flush();
    const ev = sent[0].events;
    expect(ev.filter((e) => e.name === 'area_event').map((e) => e.props)).toEqual([{ code: 'shop', n: 1, s: 0 }, { code: 'shop', n: 0, s: 15 }]);
    expect(ev.some((e) => e.name === 'page_started')).toBe(true);
    expect(sent[0].tally!.buckets[0].areas.shop.u).toBe(0);
    expect(local.getItem('vku.seen.bbbbbbbbbbbbbbbb')).toBeNull();
    expect(validateBatch(sent[0]).ok).toBe(true);
  });

  it('event thô không lọt khóa cấm; người không research không có event thô', async () => {
    const r = setup(RESEARCH); r.t.track('page_started', { name: 'Thảo', page_id: 'x' }); await r.t.flush();
    expect(r.sent[0].events[0].props).toEqual({ page_id: 'x' });
    const g = setup(GUEST); g.t.track('page_started', { page_id: 'x' }); await g.t.flush();
    expect(g.sent).toHaveLength(0);
  });
});

describe('Tracker: gửi lại và lỗi', () => {
  it('thất bại 3 lần: giữ nguyên batch_id và nội dung ở lần flush sau', async () => {
    const { t, sent } = setup(GUEST, {}, ['net', 500, 'net']);
    t.step('page1');
    const first = await t.flush();
    expect(first?.ok).toBe(false);
    expect(sent).toHaveLength(3);
    const again = await t.flush();
    expect(again?.ok).toBe(true);
    expect(sent).toHaveLength(4);
    expect(new Set(sent.map((b) => b.batch_id)).size).toBe(1);
    const same = (b: CollectBatch) => ({ ...b, tally: { ...b.tally!, sent_at: '' } });   // chỉ sent_at được làm mới
    expect(same(sent[3])).toEqual(same(sent[0]));
  });

  it('mất mạng lâu: không dồn lô, có mạng lại thì gửi đủ bước và đúng ngày chơi', async () => {
    let clock = Date.parse('2026-12-06T22:00:00+07:00');
    const { t, sent } = setup(GUEST, { now: () => clock }, Array(90).fill('net') as 'net'[]);
    t.step('enter'); await t.flush();
    for (let i = 0; i < 25; i++) { clock += 60_000; t.area('shop', { n: 1 }); await t.flush(); }
    sent.length = 0;
    clock = Date.parse('2026-12-07T09:00:00+07:00');         // sáng hôm sau mới có mạng
    for (let i = 0; i < 5; i++) await t.flush();
    const ok = sent.slice(-2);
    const steps = ok.flatMap((b) => b.tally!.buckets.flatMap((k) => k.steps));
    expect(steps).toContain('enter');
    expect(ok.flatMap((b) => b.tally!.buckets).reduce((n, k) => n + (k.areas.shop?.n ?? 0), 0)).toBe(25);
    const first = ok.find((b) => b.tally!.buckets.some((k) => k.steps.includes('enter')))!.tally!;
    expect(vnDay(correctedMs(first.buckets[0].t, first.sent_at, clock))).toBe('2026-12-06');
  });

  it('khách tạo tài khoản trong cùng tab: mã tạm đổi, hai nhóm không dính nhau', async () => {
    writeIdentity(GUEST);
    const a = setup(GUEST); a.t.step('enter'); await a.t.flush();
    writeIdentity(ACCOUNT);
    const b = setup(ACCOUNT); b.t.step('enter'); await b.t.flush();
    expect(b.sent[0].tally!.tmp).not.toBe(a.sent[0].tally!.tmp);
    writeIdentity(ACCOUNT);                                  // ghi lại y nguyên thì giữ mã tạm
    const c = setup(ACCOUNT); c.t.step('page1'); await c.t.flush();
    expect(c.sent[0].tally!.tmp).toBe(b.sent[0].tally!.tmp);
  });

  it('401 session_required: bỏ lô, ngừng gửi, không ném lỗi', async () => {
    const { t, sent, fetchImpl } = setup(ACCOUNT, {}, [401]);
    t.step('enter'); await t.flush();
    expect(t.isStopped).toBe(true);
    t.step('page1'); t.area('shop', { n: 1 });
    await t.flush();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sent).toHaveLength(1);
  });

  it('400 thì bỏ lô, không gửi lại', async () => {
    const { t, sent } = setup(GUEST, {}, [400]);
    t.step('enter'); await t.flush(); await t.flush();
    expect(sent).toHaveLength(1);
  });

  it('research: lô còn treo khi tải lại trang vẫn gửi lại đúng batch_id', async () => {
    const a = setup(RESEARCH, {}, ['net', 'net', 'net']);
    a.t.track('page_started', { page_id: 'p' });
    await a.t.flush();
    const id = a.sent[0].batch_id;
    expect(local.getItem('vku.q')).toContain(id);
    const b = setup(RESEARCH);
    await b.t.flush();
    expect(b.sent[0].batch_id).toBe(id);
    expect(b.sent[0].events.map((e) => e.event_id)).toEqual(a.sent[0].events.map((e) => e.event_id));
  });

  it('hàng đợi của người khác không bị gửi nhầm', async () => {
    const a = setup(RESEARCH, {}, ['net', 'net', 'net']);
    a.t.track('page_started', { page_id: 'p' }); await a.t.flush();
    const other = setup({ mode: 'account', slot: 'cccccccccccccccc', research: true });
    await other.t.flush();
    expect(other.sent).toHaveLength(0);
  });

  it('người không research: hàng đợi ở sessionStorage, không ở localStorage', async () => {
    const { t } = setup(GUEST, {}, ['net', 'net', 'net']);
    t.step('enter'); await t.flush();
    expect(session.getItem('vku.q')).toContain('enter');
    expect(local.getItem('vku.q')).toBeNull();
    expect(local.getItem('vku.tmp')).toBeNull();
    expect(session.getItem('vku.tmp')).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('Tracker: khách đồng ý nghiên cứu (mode guest + research)', () => {
  const GUEST_R: Identity = { mode: 'guest', research: true };
  it('gửi who=guest, có event thô, không dùng cờ đã đếm, hàng đợi ở localStorage với chủ riêng', async () => {
    const { t, sent } = setup(GUEST_R);
    t.track('page_started', { page_id: 'd.g06.01' }); t.step('enter');
    await t.flush();
    expect(sent.every((b) => validateBatch(b).ok)).toBe(true);
    expect(sent.find((b) => b.tally)?.tally?.who).toBe('guest');
    expect(sent.some((b) => b.events.some((e) => e.name === 'page_started'))).toBe(true);
    expect(local.getItem('vku.seen')).toBeNull();                         // server chống lặp theo mã cookie
  });
  it('khách thường không có event thô và hàng đợi của hai loại khách không lẫn nhau', async () => {
    const r = setup(GUEST_R, {}, ['net', 'net', 'net']);
    r.t.step('enter'); await r.t.flush();
    const plain = setup(GUEST); plain.t.step('page1'); await plain.t.flush();
    expect(plain.sent.every((b) => b.events.length === 0)).toBe(true);
    expect(plain.sent.some((b) => JSON.stringify(b).includes('"enter"'))).toBe(false);
  });
});

describe('dọn khóa cũ và ô lưu riêng', () => {
  it('cleanLegacyAnalytics xóa ba khóa cũ', () => {
    for (const k of ['htx.consent', 'htx.visitor_id', 'htx.queue']) local.setItem(k, 'x');
    local.setItem('htx.save', 'giữ');
    cleanLegacyAnalytics();
    expect(local.length).toBe(1);
  });

  it('SaveStore: mỗi tài khoản một ô, khách giữ khóa cũ, xóa tiến trình chỉ xóa ô của mình', async () => {
    const kv = new MemoryKv();
    const guest = new SaveStore(kv), acc = new SaveStore(kv, undefined, '.aaaaaaaaaaaaaaaa');
    guest.persist(newSave('11111111-1111-4111-8111-111111111111'));
    acc.persist(newSave('22222222-2222-4222-8222-222222222222'));
    expect(kv.getItem('htx.save')).toContain('1111');
    expect(kv.getItem('htx.save.aaaaaaaaaaaaaaaa')).toContain('2222');
    const photos = { clear: vi.fn(async () => undefined) } as never;
    await acc.wipe(photos);
    expect(kv.getItem('htx.save.aaaaaaaaaaaaaaaa')).toBeNull();
    expect(kv.getItem('htx.save')).not.toBeNull();
  });
});

describe('Tracker: dữ liệu bị bỏ và 401 của khách', () => {
  const GUEST_R: Identity = { mode: 'guest', research: true } as Identity;
  afterEach(() => vi.restoreAllMocks());

  it('khách nghiên cứu: lô chỉ có event vẫn mang tally.who=guest, buckets rỗng', async () => {
    const { t, sent } = setup(GUEST_R);
    t.track('page_started', { page_id: 'p' });
    await t.flush();
    expect(sent[0].events).toHaveLength(1);
    expect(sent[0].tally?.who).toBe('guest');
    expect(sent[0].tally?.buckets).toEqual([]);
    expect(validateBatch(sent[0]).ok).toBe(true);
  });

  it('lô bị 400 → console.warn drop (không có id người) và tăng dropped', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { t } = setup(GUEST, {}, [400]);
    t.step('enter');
    await t.flush();
    expect(t.dropped).toBe(1);
    const call = warn.mock.calls.find((c) => c[0] === '[tracker] drop')!;
    expect(call[1]).toMatchObject({ reason: 'http_400', status: 400, events: 0, steps: ['enter'] });
    expect(JSON.stringify(call[1])).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it('discard khi còn lô treo → warn và tăng dropped', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { t } = setup(GUEST, {}, ['net', 'net', 'net']);
    t.step('enter');
    await t.flush();
    t.discard();
    expect(t.dropped).toBe(1);
    expect(warn).toHaveBeenCalledWith('[tracker] drop', expect.objectContaining({ reason: 'discard', steps: ['enter'] }));
  });

  it('khách gặp 401: giữ hàng đợi, không dừng; flush sau (fetch 200) gửi được', async () => {
    const { t, sent } = setup(GUEST, {}, [401]);
    t.step('enter');
    await t.flush();
    expect(t.isStopped).toBe(false);
    expect(t.dropped).toBe(0);
    await t.flush();
    expect(sent).toHaveLength(2);
    expect(sent[1].batch_id).toBe(sent[0].batch_id);
    expect(sent[1].tally?.buckets[0].steps).toEqual(['enter']);
  });

  it('khách bị 401 liên tục: chờ khoảng retryMs, không gửi lại ngay', async () => {
    let now = 1_000_000;
    const { t, fetchImpl } = setup(GUEST, { retryMs: 5000, now: () => now }, [401, 401]);
    t.step('enter');
    await t.flush();
    await t.flush();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    now += 5001;
    await t.flush();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('tài khoản gặp 401: vẫn dừng và xóa hàng đợi, có warn', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { t, fetchImpl } = setup(ACCOUNT, {}, [401]);
    t.step('enter');
    await t.flush();
    expect(t.isStopped).toBe(true);
    expect(t.dropped).toBe(1);
    expect(warn).toHaveBeenCalledWith('[tracker] drop', expect.objectContaining({ reason: 'http_401' }));
    await t.flush();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
