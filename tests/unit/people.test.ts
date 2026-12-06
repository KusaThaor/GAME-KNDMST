import { describe, expect, it } from 'vitest';
import { applyServerStep, applyTally, newPerson } from '../../api/_lib/people';
import { validateTally, type Tally } from '../../shared/metrics';

const u = () => crypto.randomUUID();
const NOW = Date.parse('2026-12-06T05:00:00Z');                      // 12:00 ngày 06/12 giờ VN
const iso = (ms: number) => new Date(ms).toISOString();
const tally = (buckets: Partial<Tally['buckets'][number]>[], sentMs = NOW): Tally => ({
  who: 'account', tmp: u(), sent_at: iso(sentMs),
  buckets: buckets.map((b) => ({ t: iso(sentMs), steps: [], sec: 0, nd: 0 as const, areas: {}, ...b })),
});
const ctx = (over = {}) => ({ kind: 'research' as const, internal: false, batchId: u(), now: NOW, environment: 'production' as const, ...over });

describe('applyTally', () => {
  it('bước chỉ ghi lần đầu; giây, nd, khu vực cộng dồn', () => {
    const a = applyTally(undefined, tally([{ steps: ['enter'], sec: 20, nd: 1, areas: { shop: { n: 1, s: 5, u: 1 } } }]), ctx())!;
    const b = applyTally(a, tally([{ steps: ['enter', 'page1'], sec: 10.5, areas: { shop: { n: 2, s: 7, u: 0 } } }]), ctx())!;
    expect(b.first).toEqual({ enter: '2026-12-06', page1: '2026-12-06' });
    expect(b.secs).toEqual({ '2026-12-06': 30.5 });
    expect(b.pd).toEqual({ '2026-12-06': 1 });
    expect(b.areas.shop).toEqual({ n: 3, s: 12, u: 1 });
    expect(a.first).toEqual({ enter: '2026-12-06' });                // bản trước không bị sửa
  });
  it('trùng batch_id → null; chỉ giữ 30 id gần nhất', () => {
    const id = u();
    const a = applyTally(undefined, tally([{ sec: 1 }]), ctx({ batchId: id }))!;
    expect(applyTally(a, tally([{ sec: 1 }]), ctx({ batchId: id }))).toBeNull();
    let p = a;
    const ids: string[] = [id];
    for (let i = 0; i < 40; i++) { const x = u(); ids.push(x); p = applyTally(p, tally([{ sec: 1 }]), ctx({ batchId: x }))!; }
    expect(p.batches).toEqual(ids.slice(-30));
    expect(applyTally(p, tally([{ sec: 1 }]), ctx({ batchId: id }))).not.toBeNull();   // id cũ đã rơi khỏi danh sách (giới hạn có chủ ý)
  });
  it('giờ VN qua nửa đêm: 16:59 UTC là 06/12, 17:00 UTC là 07/12', () => {
    const sent = Date.parse('2026-12-06T17:00:30Z');
    const t = tally([
      { t: '2026-12-06T16:59:30Z', steps: ['page1'], sec: 5 },
      { t: '2026-12-06T17:00:00Z', steps: ['page2'], sec: 7 },
    ], sent);
    const p = applyTally(undefined, t, ctx({ now: sent }))!;
    expect(p.first).toEqual({ page1: '2026-12-06', page2: '2026-12-07' });
    expect(p.secs).toEqual({ '2026-12-06': 5, '2026-12-07': 7 });
  });
  it('đồng hồ máy lệch: dùng giờ server trừ khoảng đã trôi', () => {
    const p = applyTally(undefined, { ...tally([{ steps: ['enter'] }]), sent_at: '2030-01-01T00:00:00Z', buckets: [{ t: '2030-01-01T00:00:00Z', steps: ['enter'], sec: 0, nd: 0, areas: {} }] }, ctx())!;
    expect(p.first.enter).toBe('2026-12-06');                       // cùng nhau lệch → không ảnh hưởng
  });
  it('production bỏ ngày ngoài kỳ đo; test ghi mọi ngày', () => {
    const t = tally([{ steps: ['enter'], sec: 9, nd: 1 }], Date.parse('2026-12-20T05:00:00Z'));
    const later = Date.parse('2026-12-20T05:00:00Z');
    expect(applyTally(undefined, t, ctx({ now: later }))!.first).toEqual({});
    expect(applyTally(undefined, t, ctx({ now: later, environment: 'test' }))!.first).toEqual({ enter: '2026-12-20' });
  });
  it('mã khu vực lạ không vào document (validateTally lọc), tối đa 8 bucket', () => {
    const raw = tally([{ areas: { shop: { n: 1, s: 1, u: 1 }, 'x.hack': { n: 1, s: 1, u: 1 }, __proto__: { n: 1, s: 1, u: 1 } } as never }]);
    const v = validateTally(JSON.parse(JSON.stringify(raw)))!;
    expect(Object.keys(v.buckets[0].areas)).toEqual(['shop']);
    expect(validateTally({ ...raw, buckets: Array.from({ length: 9 }, () => raw.buckets[0]) })).toBeNull();
    expect(validateTally({ ...raw, buckets: [{ ...raw.buckets[0], steps: ['contact', 'survey_end', 'page1'] }] })!.buckets[0].steps).toEqual(['page1']);
  });
  it('bước do server ghi + gói đã thanh toán (không trùng, có thứ tự)', () => {
    const p = applyServerStep(undefined, 'contact', { kind: 'account', internal: false, now: NOW, environment: 'production', paidPacks: ['P3', 'P1'] });
    const q = applyServerStep(p, 'contact', { kind: 'account', internal: false, now: NOW + 86400_000, environment: 'production', paidPacks: ['P1', 'P2'] });
    expect(q.first.contact).toBe('2026-12-06');
    expect(q.paid_contact).toEqual(['P1', 'P2', 'P3']);
    expect(newPerson('guest', true, 1).internal).toBe(true);
  });
});
