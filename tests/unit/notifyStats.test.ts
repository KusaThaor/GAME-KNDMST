/** Phần A lưu ngay rồi bổ sung Phần B; số Có/Có thể/Không, NPS, Landing_u theo nguồn trong /api/stats. */
import { describe, expect, it } from 'vitest';
import { makeFeedbackHandler } from '../../api/_lib/feedback';
import { memoryStore } from '../../api/_lib/memory';
import { buildStats } from '../../api/_lib/stats';
import type { FeedbackDoc } from '../../api/_lib/store';
import { SURVEY } from '../../src/config/survey';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const NOW = Date.parse('2026-12-09T05:00:00Z');
const post = (b: unknown, headers: Record<string, string> = {}) => new Request('https://htx.test/api/feedback', {
  method: 'POST', headers: { 'content-type': 'application/json', host: 'htx.test', origin: 'https://htx.test', ...headers }, body: JSON.stringify(b),
});
const make = (now = NOW) => { const store = memoryStore(); return { store, h: makeFeedbackHandler({ environment: 'test', store: () => store, now: () => now, secret: () => SECRET }) }; };
const form = (over: Record<string, unknown> = {}) => ({ attempt_id: crypto.randomUUID(), survey_version: SURVEY.version, placement: 'demo_end', stage: 'a', trigger: 'end', who: 'guest', tmp: crypto.randomUUID(), answers: { notify: 'yes' }, ...over });

describe('/api/feedback: Phần A trước, Phần B sau, cùng attempt_id', () => {
  it('ab nâng cấp phiếu a thành một document; a đến muộn không ghi đè ab', async () => {
    const { store, h } = make();
    const a = form();
    await h(post(a));
    const ab = { ...a, stage: 'ab', answers: { notify: 'maybe', nostalgia10: 7, recommend: 9 } };
    expect(await (await h(post(ab))).json()).toEqual({ ok: true, duplicate: false });
    expect(store.cols.feedback.size).toBe(1);
    expect(store.cols.feedback.get(a.attempt_id)).toMatchObject({ stage: 'ab', answers: { notify: 'maybe', recommend: 9 } });
    expect(await (await h(post(a))).json()).toEqual({ ok: true, duplicate: true });
    expect(await (await h(post(ab))).json()).toEqual({ ok: true, duplicate: true });
    expect(store.cols.feedback.get(a.attempt_id)).toMatchObject({ stage: 'ab' });
  });
  it('đổi đáp án Phần A rồi bấm Tiếp tục lại: cập nhật, không thêm phiếu', async () => {
    const { store, h } = make();
    const a = form();
    await h(post(a));
    await h(post({ ...a, answers: { notify: 'no' } }));
    expect(store.cols.feedback.size).toBe(1);
    expect(store.cols.feedback.get(a.attempt_id)).toMatchObject({ answers: { notify: 'no' } });
  });
  it('phiếu ẩn danh giữ đúng NGÀY Việt Nam (gửi lúc 03:00 không lùi về hôm trước)', async () => {
    const { store, h } = make(Date.parse('2026-12-08T20:00:00Z'));
    const a = form();
    await h(post(a));
    const created = store.cols.feedback.get(a.attempt_id)!.created_ms as number;
    expect(new Date(created + 7 * 3600_000).toISOString()).toBe('2026-12-09T00:00:00.000Z');
  });
});

const doc = (day: string, over: Partial<FeedbackDoc> & { notify?: string; recommend?: number }): FeedbackDoc => {
  const { notify = 'yes', recommend, ...rest } = over;
  return { survey_version: SURVEY.version, placement: 'demo_end', finished: true, kind: 'guest', internal: false, stage: 'ab', trigger: 'end', created_ms: Date.parse(`${day}T05:00:00Z`), answers: { notify, ...(recommend ? { recommend } : {}) }, ...rest };
};

describe('/api/stats: số mới', () => {
  const feedback = [
    doc('2026-12-07', { aid: 'a1', kind: 'research', notify: 'no' }),
    doc('2026-12-08', { aid: 'a1', kind: 'research', notify: 'yes', recommend: 10 }),   // gửi lại: một người, ngày đầu, đáp án mới nhất
    doc('2026-12-08', { notify: 'maybe', recommend: 5 }),
    doc('2026-12-08', { notify: 'yes', placement: 'exit', trigger: 'menu' }),
    doc('2026-12-08', { notify: 'yes', internal: true, recommend: 10 }),
    doc('2026-12-01', { notify: 'yes' }),
  ];
  const daily = { '2026-12-09': { landing_u_threads: 4, landing_u_direct: 2, landing_u_robot: 1, click_robot: 3, click_error: 1 } };
  const s = buildStats([], daily, NOW, 'production', undefined, feedback);
  const row = (first: string) => {
    const cells = s.extra.rows.find((r) => r.cells[0] === first)!.cells;
    return Object.fromEntries(s.extra.columns.map((c, i) => [c, cells[i]]));
  };
  const area = (code: string) => s.areas.find((a) => a.code === code)!.people;

  it('đếm người chọn Có/Có thể/Không theo ngày và cả kỳ, tách cuối game và thoát, bỏ nội bộ và ngoài kỳ', () => {
    expect(row('07/12/2026')).toMatchObject({ 'Cuối game: Có': 1, 'Cuối game: Không': 0 });
    expect(row('08/12/2026')).toMatchObject({ 'Cuối game: Có': 0, 'Cuối game: Có thể': 1, 'Thoát giữa chừng: Có': 1 });
    expect(row('Cả kỳ')).toMatchObject({ 'KPI hứng thú (chọn Có)': 2, 'Cuối game: Có': 1, 'Cuối game: Có thể': 1, 'Cuối game: Không': 0, 'Thoát giữa chừng: Có': 1 });
    expect([area('notify.kpi_yes'), area('notify.end.yes'), area('notify.end.maybe'), area('notify.exit.yes')]).toEqual([2, 1, 1, 1]);
  });
  it('NPS từ câu giới thiệu (thang 1–10): 9–10 trừ 1–6, mỗi người một lần', () => {
    expect(row('Cả kỳ')).toMatchObject({ 'Giới thiệu: số người trả lời': 2, 'Giới thiệu 9–10': 1, 'Giới thiệu 7–8': 0, 'Giới thiệu 1–6': 1, 'NPS (thang 1–10)': 0 });
  });
  it('Landing_u theo nguồn, robot, lỗi click; ngày chưa tới để trống', () => {
    expect(row('09/12/2026')).toMatchObject({ 'Landing_u: Threads': 4, 'Landing_u: Direct': 2, 'Landing_u nghi robot (vẫn tính)': 1, 'Robot/xem trước vào link (không tính)': 3, 'Lỗi ghi lượt bấm': 1 });
    expect(row('15/12/2026')['Cuối game: Có']).toBe('');
    expect(area('landing.src.threads')).toBe(4);
  });
  it('23 giá trị mỗi ngày giữ nguyên; không có mảng lồng mảng (Firestore không cache được)', () => {
    expect(s.days.every((d) => d.values.length === 23)).toBe(true);
    const nested = (v: unknown): boolean => Array.isArray(v)
      ? v.some((x) => Array.isArray(x) || nested(x))
      : !!v && typeof v === 'object' && Object.values(v).some(nested);
    expect(nested(s)).toBe(false);
  });
});
