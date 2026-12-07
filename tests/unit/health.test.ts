import { afterEach, describe, expect, it } from 'vitest';
import { GET } from '../../api/health';

const KEYS = ['SESSION_SECRET', 'STATS_KEY', 'FIREBASE_SERVICE_ACCOUNT'] as const;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
afterEach(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

const body = async () => { const r = GET(); const text = await r.text(); return { text, json: JSON.parse(text) as Record<string, unknown> }; };

describe('GET /api/health: session/stats chỉ báo đã đặt hay chưa', () => {
  it('thiếu cả hai → missing', async () => {
    delete process.env.SESSION_SECRET; delete process.env.STATS_KEY;
    const { json } = await body();
    expect(json).toMatchObject({ ok: true, session: 'missing', stats: 'missing' });
  });
  it('SESSION_SECRET ngắn hơn 32 ký tự vẫn là missing', async () => {
    process.env.SESSION_SECRET = 'x'.repeat(31); process.env.STATS_KEY = '';
    const { json } = await body();
    expect(json).toMatchObject({ session: 'missing', stats: 'missing' });
  });
  it('đủ → configured và KHÔNG lộ giá trị', async () => {
    process.env.SESSION_SECRET = 'S3cret-'.padEnd(40, 'q'); process.env.STATS_KEY = 'khoa-thong-ke-rat-bi-mat';
    const { json, text } = await body();
    expect(json).toMatchObject({ session: 'configured', stats: 'configured' });
    expect(text).not.toContain('S3cret'); expect(text).not.toContain('khoa-thong-ke');
  });
});
