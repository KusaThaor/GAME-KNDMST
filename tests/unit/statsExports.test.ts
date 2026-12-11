import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../api/_lib/memory';
import { makeStatsHandler } from '../../api/_lib/stats';
import type { ContactDoc, FeedbackDoc, Store } from '../../api/_lib/store';
import { SURVEY } from '../../src/config/survey';

const NOW = Date.parse('2026-12-12T05:00:00Z');
const DAY = '2026-12-12';
const DAY_MS = Date.parse(`${DAY}T05:00:00Z`);
const feedback = (over: Partial<FeedbackDoc> = {}): FeedbackDoc => ({
  survey_version: SURVEY.version,
  placement: 'demo_end',
  finished: true,
  kind: 'guest',
  internal: false,
  created_ms: DAY_MS,
  stage: 'ab',
  answers: {},
  ...over,
});
const contact = (over: Partial<ContactDoc> = {}): ContactDoc => ({
  kind: 'email',
  value: 'a@example.test',
  lead: 'lead-1',
  consent_version: '2026-12-07.2',
  agreed_ms: DAY_MS,
  internal: false,
  ...over,
});
const handler = (store: Store) => makeStatsHandler({
  environment: 'test',
  store: () => store,
  now: () => NOW,
  statsKey: () => 'expected-key',
});
const get = (view: string, key?: string) => new Request(`https://htx.test/api/stats?view=${view}`, {
  headers: key === undefined ? {} : { 'x-stats-key': key },
});

describe('authenticated Apps Script export views', () => {
  it('rejects missing and wrong keys for each new view before accessing the store', async () => {
    let storeCalls = 0;
    const stats = makeStatsHandler({
      environment: 'test',
      store: () => { storeCalls++; throw new Error('must not read without authentication'); },
      now: () => NOW,
      statsKey: () => 'expected-key',
    });
    for (const view of ['tracking', 'survey_a', 'survey_b', 'contacts']) {
      expect((await stats(get(view))).status).toBe(404);
      expect((await stats(get(view, 'wrong-key'))).status).toBe(404);
    }
    expect(storeCalls).toBe(0);
  });

  it('keeps contacts out of aggregate stats and cache', async () => {
    const store = memoryStore();
    store.cols.contacts.set('email', { ...contact({ value: 'private@example.test', aid: 'private-aid', owner: 'private-owner', gday: DAY }) });
    const stats = handler(store);
    const root = await (await stats(new Request('https://htx.test/api/stats', { headers: { 'x-stats-key': 'expected-key' } }))).text();
    expect(root).not.toContain('private@example.test');
    expect(root).not.toContain('private-aid');
    expect(root).not.toContain('private-owner');
    expect(store.cache).not.toBeNull();
    expect(JSON.stringify(store.cache!.body)).not.toContain('private@example.test');
    expect((await stats(get('contacts', 'expected-key'))).status).toBe(200);
    expect(JSON.stringify(store.cache!.body)).not.toContain('private@example.test');
  });

  it('returns daily raw landing/source counts and only eligible envelope opens', async () => {
    const store = memoryStore();
    store.daily.set(DAY, {
      landing_d: 2,
      landing_n: 8,
      landing_u: 5,
      landing_u_threads: 1,
      landing_u_facebook: 2,
      landing_u_banbe: 1,
      landing_u_direct: 1,
      landing_u_unknown: 9,
    });
    store.cols.feedback.set('page1', { ...feedback({ placement: 'page1', finished: true }) });
    store.cols.feedback.set('demo', { ...feedback({ placement: 'demo_end', finished: true, created_ms: DAY_MS + 60_000 }) });
    store.cols.feedback.set('unfinished', { ...feedback({ placement: 'page1', finished: false }) });
    store.cols.feedback.set('exit', { ...feedback({ placement: 'exit', finished: true }) });
    store.cols.feedback.set('internal', { ...feedback({ placement: 'demo_end', finished: true, internal: true }) });

    const response = await handler(store)(get('tracking', 'expected-key'));
    const json = await response.json();
    expect(Object.keys(json).sort()).toEqual(['columns', 'environment', 'generated_at', 'ok', 'rows']);
    expect(json.columns).toEqual(['date', 'metric', 'source', 'value']);
    expect(json.rows).toHaveLength(90);
    const value = (metric: string, source = '') => json.rows.find((row: unknown[]) => row[0] === DAY && row[1] === metric && row[2] === source)?.[3];
    expect(value('landing_d')).toBe(2);
    expect(value('landing_n')).toBe(8);
    expect(value('landing_u')).toBe(5);
    expect(['threads', 'facebook', 'banbe', 'direct'].map((source) => value('landing_source', source))).toEqual([1, 2, 1, 1]);
    expect(json.rows.filter((row: unknown[]) => row[0] === DAY && row[1] === 'landing_source').map((row: unknown[]) => row[2]).sort())
      .toEqual(['banbe', 'direct', 'facebook', 'threads']);
    expect(value('envelope_open', 'page1')).toBe(1);
    expect(value('envelope_open', 'demo_end')).toBe(1);
  });

  it('exports separate A/B snapshots according to question definitions and stages', async () => {
    const store = memoryStore();
    store.cols.feedback.set('page1-a', { ...feedback({
      placement: 'page1', stage: 'a', finished: false, aid: 'private-aid',
      answers: { notify: 'yes', notify_reason: 'Muốn cập nhật', contact: 'private@example.test' },
    }) });
    store.cols.feedback.set('exit-a', { ...feedback({
      placement: 'exit', stage: 'a', finished: false, answers: { notify: 'no', stop_reason: 'Không có thời gian' },
    }) });
    store.cols.feedback.set('exit-ab', { ...feedback({
      placement: 'exit', stage: 'ab', answers: { notify: 'maybe', stop_reason: 'Dừng lại', nostalgia10: 6 },
    }) });
    store.cols.feedback.set('end-b', { ...feedback({
      placement: 'demo_end', stage: 'b', carried: true,
      answers: { notify: 'yes', feelings: 'Ấn tượng', improve: 'Góp ý', price_ok: 39000 },
    }) });
    store.cols.feedback.set('internal', { ...feedback({
      placement: 'page1', stage: 'a', internal: true, answers: { notify: 'yes', notify_reason: 'nội bộ' },
    }) });

    const stats = handler(store);
    const a = await (await stats(get('survey_a', 'expected-key'))).json();
    const b = await (await stats(get('survey_b', 'expected-key'))).json();
    expect(Object.keys(a).sort()).toEqual(['columns', 'environment', 'generated_at', 'ok', 'rows']);
    expect(a.columns.slice(0, 4)).toEqual(['date', 'placement', 'stage', 'survey_version']);
    expect(a.columns).toContain('notify');
    expect(a.columns).toContain('notify_reason');
    expect(a.columns).toContain('feedback_text');
    expect(a.columns).not.toContain('contact');
    expect(a.rows).toHaveLength(3);
    expect(a.rows.every((row: unknown[]) => row.length === a.columns.length)).toBe(true);
    expect(a.rows.map((row: unknown[]) => row[2])).toEqual(['a', 'a', 'ab']);
    const rowIndex = (columns: string[], name: string) => columns.indexOf(name);
    expect(a.rows[0][rowIndex(a.columns, 'notify')]).toBe('Có, mình muốn nhận thông báo');
    expect(a.rows[0][rowIndex(a.columns, 'feedback_text')]).toBe('Muốn cập nhật');

    expect(b.columns).toContain('stop_reason');
    expect(b.columns).toContain('feelings');
    expect(b.columns).toContain('improve');
    expect(b.columns).toContain('feedback_text');
    expect(b.rows).toHaveLength(2);
    expect(b.rows.every((row: unknown[]) => row.length === b.columns.length)).toBe(true);
    expect(b.rows.map((row: unknown[]) => row[2])).toEqual(['ab', 'b']);
    expect(b.rows[0][rowIndex(b.columns, 'feedback_text')]).toBe('Dừng lại');
    expect(b.rows[1][rowIndex(b.columns, 'feedback_text')]).toBe('Ấn tượng\nGóp ý');
    const serialized = JSON.stringify({ a, b });
    for (const secret of ['private-aid', 'private@example.test', 'aid', 'tmp', 'owner', 'gday', 'account_username']) {
      expect(serialized).not.toContain(secret);
    }
  });

  it('groups contact fields by lead and preserves Zalo phone as a string with its leading zero', async () => {
    const store = memoryStore();
    store.cols.contacts.set('email-1', { ...contact({ kind: 'email', value: 'person@example.test', aid: 'private-aid', owner: 'private-owner', gday: DAY }) });
    store.cols.contacts.set('zalo-1', { ...contact({ kind: 'zalo', value: '0912345678', agreed_ms: DAY_MS + 1000 }) });
    store.cols.contacts.set('internal', { ...contact({ kind: 'zalo', value: '0999999999', lead: 'internal-lead', internal: true }) });
    const response = await handler(store)(get('contacts', 'expected-key'));
    const json = await response.json();
    expect(json.columns).toEqual(['lead_id', 'email', 'zalo_phone', 'consent', 'consent_version', 'consent_until', 'timestamp']);
    expect(json.rows).toHaveLength(1);
    expect(json.rows[0]).toEqual([
      'lead-1', 'person@example.test', '0912345678', true, '2026-12-07.2', '2027-03-31', new Date(DAY_MS + 1000).toISOString(),
    ]);
    expect(typeof json.rows[0][2]).toBe('string');
    const serialized = JSON.stringify(json);
    for (const secret of ['private-aid', 'private-owner', '"gday"', '"owner"']) expect(serialized).not.toContain(secret);
  });
});
