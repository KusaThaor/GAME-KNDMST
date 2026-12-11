import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SRC = readFileSync('tools/sheets/Code.gs', 'utf8');
const KEY = 'SECRET-KEY-123';
const TZ = 'Asia/Ho_Chi_Minh';
type Cell = unknown;
interface Write { tab: string; op: 'set' | 'clear'; row: number; col: number; rows: number; cols: number; values?: Cell[][] }

const dayStr = (i: number) => `2026-12-${String(6 + i).padStart(2, '0')}`;
const makeData = (over: Record<string, unknown> = {}) => ({
  ok: true, environment: 'production', generated_at: '2026-12-07T00:00:00Z',
  days: Array.from({ length: 10 }, (_, i) => ({ date: dayStr(i), values: Array.from({ length: 23 }, (_, j) => (i === 9 ? null : i * 100 + j)) })),
  packs: ['P1', 'P2', 'P3', 'P4', 'P5'].map((id, i) => ({ id, views: 10 + i, seconds: null, payers: i, payers_contact: null, clicks: 3 * i, checkouts: 2 * i, checkout_share: i === 0 ? null : 0.25 })),
  areas: Array.from({ length: 4 }, (_, i) => ({ area: 'Tiệm Ký Ức', code: `c${i}`, label: i === 1 ? '=HYPERLINK("x")' : `Khu ${i}`, clicks: i, people: i + 1, seconds: i * 2.5 })),
  ...over,
});

const makeSurvey = (over: Record<string, unknown> = {}) => ({
  ok: true, environment: 'production', generated_at: '2026-12-07T00:00:00Z', columns: ['Ngày', 'Loại phiếu', 'Góp ý'],
  rows: [['07/12/2026', 'Cuối game', 'Hay'], ['07/12/2026', 'Thoát / bỏ dở', '=HYPERLINK("x")']], ...over,
});

const makeRetention = (over: Record<string, unknown> = {}) => ({
  ok: true, environment: 'production', generated_at: '2026-12-07T00:00:00Z', columns: ['Ngày vào đầu', 'Người mới', 'D1 %'],
  rows: [['06/12/2026', 3, 33.3], ['Cả kỳ', 3, '—']], ...over,
});

const makePlayers = (over: Record<string, unknown> = {}) => ({
  ok: true, environment: 'production', generated_at: '2026-12-07T00:00:00Z', columns: ['Tên đăng nhập', 'Ngày tạo', 'Phút chơi'],
  rows: [['an_nhien', '06/12/2026', 12], ['=HYPERLINK("x")', '07/12/2026', '']], ...over,
});
const makeExport = (columns = ['date', 'metric', 'source', 'value'], rows: unknown[][] = [['2026-12-07', 'landing_d', '', 3]], over: Record<string, unknown> = {}) => ({
  ok: true, environment: 'production', generated_at: '2026-12-07T00:00:00Z', columns, rows, ...over, ...over,
});

interface Opts {
  props?: Record<string, string>; status?: number; body?: unknown; rawBody?: string; fetchThrows?: number; statuses?: number[];
  withPlayers?: boolean; withSurvey?: boolean; withRetention?: boolean; retentionBody?: unknown; playersBody?: unknown; surveyBody?: unknown;
  trackingBody?: unknown; surveyABody?: unknown; surveyBBody?: unknown; contactsBody?: unknown;
  autoA?: Cell[]; packA?: string[][]; missingTab?: string; lockBusy?: boolean; triggers?: { fn: string }[]; ss_tz?: string;
}
function harness(o: Opts = {}) {
  const props: Record<string, string> = { STATS_URL: 'https://example.test/api/stats', STATS_KEY: KEY, ...(o.props ?? {}) };
  const writes: Write[] = [];
  const fetches: { url: string; opts: any }[] = [];
  const toasts: string[] = [], alerts: string[] = [];
  const sleeps: number[] = [];
  const inserted: string[] = [];
  const triggers = (o.triggers ?? []).map((t) => ({ fn: t.fn, getHandlerFunction() { return this.fn; } }));
  const deleted: unknown[] = [], created: string[] = [];
  const autoA = o.autoA ?? Array.from({ length: 10 }, (_, i) => new Date(Date.UTC(2026, 11, 5 + i, 17, 0, 0)));   // 00:00 giờ VN
  const packA = o.packA ?? [['P1 Túi tem nhỏ', '', ''], ['P2 Hộp', '', ''], ['P3 Vé', '', ''], ['P4 Rương', '', ''], ['P5 Kho', '', '']];
  const sheetFor = (tab: string) => ({
    getRange(row: number, col: number, rows = 1, cols = 1) {
      return {
        getValues() {
          if (tab === 'Dữ liệu tự động' && col === 1) return autoA.slice(row - 2, row - 2 + rows).map((v) => [v]);
          if (tab === 'Dữ liệu gói giá' && col === 1) return packA.slice(row - 2, row - 2 + rows);
          throw new Error(`đọc ngoài dự kiến ${tab} ${row},${col}`);
        },
        setValues(values: Cell[][]) { writes.push({ tab, op: 'set', row, col, rows, cols, values }); },
        setNumberFormat() {},
        clearContent() { writes.push({ tab, op: 'clear', row, col, rows, cols }); },
      };
    },
    clearContents() { writes.push({ tab, op: 'clear', row: 1, col: 1, rows: 10000, cols: 40 }); },
  });
  const tabs = ['Dữ liệu tự động', 'Dữ liệu gói giá', 'Dữ liệu khu vực', ...(o.withPlayers ? ['Danh sách người chơi'] : []), ...(o.withSurvey ? ['Khảo sát'] : []), ...(o.withRetention ? ['Giữ chân'] : [])].filter((t) => t !== o.missingTab);
  const ss = {
    getSheetByName: (n: string) => (tabs.includes(n) ? sheetFor(n) : null),
    getSpreadsheetTimeZone: () => o.ss_tz ?? TZ,
    toast: (m: string) => { toasts.push(m); },
    insertSheet: (n: string) => { tabs.push(n); inserted.push(n); return sheetFor(n); },
  };
  const ui = { ButtonSet: { OK: 'OK' }, alert: (...a: string[]) => { alerts.push(a.join('|')); }, createMenu: (t: string) => ({ addItem: (l: string, f: string) => ({ addToUi: () => { menu.push([t, l, f]); } }) }) };
  const menu: string[][] = [];
  let calls = 0;
  const fmt = (d: Date, tz: string, pattern: string) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
    return pattern.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
  };
  const globals = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, getUi: () => ui, flush: () => {} },
    UrlFetchApp: {
      fetch(url: string, opts: unknown) {
        fetches.push({ url, opts });
        const i = calls++;
        if (i < (o.fetchThrows ?? 0)) throw new Error('network');
        const status = o.statuses ? o.statuses[Math.min(i, o.statuses.length - 1)] : (o.status ?? 200);
        const view = /[?&]view=([^&]+)/.exec(url)?.[1];
        const payload = view === 'tracking' ? (o.trackingBody ?? makeExport())
          : view === 'survey_a' ? (o.surveyABody ?? makeExport(['date', 'stage', 'feedback_text'], [['2026-12-07', 'A', 'Góp ý A']]))
            : view === 'survey_b' ? (o.surveyBBody ?? makeExport(['date', 'stage', 'feedback_text'], [['2026-12-07', 'AB', 'Góp ý B']]))
              : view === 'contacts' ? (o.contactsBody ?? makeExport(['lead_id', 'email', 'zalo_phone', 'consent', 'consent_version', 'consent_until', 'timestamp'], [['lead-1', 'a@example.test', '0912345678', true, '2026-12-01', '2027-03-31', '2026-12-07T00:00:00Z']]))
                : view === 'players' ? (o.playersBody ?? makePlayers())
                  : view === 'survey' ? (o.surveyBody ?? makeSurvey())
                    : view === 'retention' ? (o.retentionBody ?? makeRetention())
                      : (o.body ?? makeData());
        const rootEnvironment = (o.body as { environment?: string } | undefined)?.environment ?? 'production';
        const response = view && !(o as any)[({ tracking: 'trackingBody', survey_a: 'surveyABody', survey_b: 'surveyBBody', contacts: 'contactsBody', players: 'playersBody', survey: 'surveyBody', retention: 'retentionBody' } as Record<string, string>)[view]]
          ? { ...(payload as Record<string, unknown>), environment: rootEnvironment }
          : payload;
        return { getResponseCode: () => status, getContentText: () => o.rawBody ?? JSON.stringify(response) };
      },
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => !o.lockBusy, releaseLock: () => {} }) },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t: unknown) => { deleted.push(t); triggers.splice(triggers.indexOf(t as never), 1); },
      newTrigger: (fn: string) => ({ timeBased: () => ({ everyHours: (n: number) => ({ create: () => { created.push(`${fn}/${n}h`); triggers.push({ fn, getHandlerFunction() { return this.fn; } }); } }) }) }),
    },
    Utilities: { sleep: (ms: number) => { sleeps.push(ms); }, formatDate: fmt },
  };
  const names = Object.keys(globals);
  const exportsList = ['kiemTraNguoiChoi_', 'lapKeHoachNguoiChoi_', 'kiemTraKhaoSat_', 'lapKeHoachKhaoSat_', 'kiemTraGiuChan_', 'lapKeHoachGiuChan_', 'caiDat', 'capNhatSoLieu', 'capNhatTuDong', 'onOpen', 'kiemTraPhanHoi_', 'chuanHoaNgay_', 'mapNgay_', 'mapGoi_', 'lapKeHoach_', 'vanBan_'];
  const api = new Function(...names, `${SRC}\nreturn { ${exportsList.join(', ')} };`)(...Object.values(globals));
  return { api, props, writes, fetches, toasts, alerts, sleeps, triggers, deleted, created, menu, fmt, inserted, tabs };
}

/** Các vùng được phép ghi. */
function allowed(w: Write): boolean {
  const end = w.row + w.rows - 1, endC = w.col + w.cols - 1;
  if (w.tab === 'Dữ liệu tự động') return w.op === 'set' && w.row >= 2 && end <= 11 && w.rows === 1 && w.col === 2 && endC === 24;
  if (w.tab === 'Dữ liệu gói giá') return w.op === 'set' && w.row >= 2 && end <= 6 && w.rows === 1 && w.col === 4 && endC === 10;
  if (w.tab === 'Danh sách người chơi') return w.row >= 1 && w.row + w.rows - 1 <= 1001 && w.col === 1 && w.col + w.cols - 1 <= 30;
  if (w.tab === 'Dữ liệu khu vực') return w.row >= 2 && end <= 200 && w.col === 1 && endC === 6;
  if (['Tracking', 'Survey_PartA', 'Survey_PartB', 'Contacts'].includes(w.tab)) return w.row === 1 && w.col === 1 && w.rows <= 10001 && w.cols <= 40;
  return false;
}

describe('Code.gs: ghi đúng chỗ', () => {
  it('ghi đủ 10 ngày, 5 gói, khu vực; null → ô trống; không ghi ngoài vùng cho phép', () => {
    const h = harness();
    h.api.capNhatTuDong();
    expect(h.writes.every(allowed)).toBe(true);
    const auto = h.writes.filter((w) => w.tab === 'Dữ liệu tự động');
    expect(auto.map((w) => w.row)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(auto[0].values![0]).toHaveLength(23);
    expect(auto[0].values![0].slice(0, 3)).toEqual([0, 1, 2]);
    expect(auto[9].values![0]).toEqual(Array(23).fill(''));
    const packs = h.writes.filter((w) => w.tab === 'Dữ liệu gói giá');
    expect(packs.map((w) => [w.row, w.col, w.cols])).toEqual([[2, 4, 7], [3, 4, 7], [4, 4, 7], [5, 4, 7], [6, 4, 7]]);
    expect(packs[0].values![0]).toEqual([10, '', 0, '', 0, 0, '']);
    expect(packs[1].values![0]).toEqual([11, '', 1, '', 3, 2, 0.25]);
    const area = h.writes.filter((w) => w.tab === 'Dữ liệu khu vực');
    expect(area[0]).toMatchObject({ op: 'set', row: 2, col: 1, rows: 4, cols: 6 });
    expect(area[0].values![0]).toEqual(['Tiệm Ký Ức', 'c0', 'Khu 0', 0, 1, 0]);
    expect(area[0].values![1][2]).toBe(`'=HYPERLINK("x")`);                   // chặn công thức
    expect(area[1]).toMatchObject({ op: 'clear', row: 6, col: 1, rows: 195, cols: 6 });   // 6..200
    expect(h.props.LAST_OK).toMatch(/^\d\d:\d\d \d\d\/\d\d\/\d{4}$/);
  });

  it('khóa chỉ nằm trong header, không nằm trong URL, không trong ô, không trong thông báo', () => {
    const h = harness();
    h.api.capNhatTuDong();
    expect(h.fetches).toHaveLength(5);
    expect(h.fetches[0].url).not.toContain(KEY);
    expect(h.fetches[0].opts.headers['x-stats-key']).toBe(KEY);
    expect(JSON.stringify(h.writes)).not.toContain(KEY);
    const bad = harness({ status: 404 });
    expect(() => bad.api.capNhatTuDong()).toThrow(/404/);
    try { bad.api.capNhatTuDong(); } catch (e) { expect((e as Error).message).not.toContain(KEY); }
  });

  it('ngày là Date (nửa đêm giờ VN) hoặc chữ dd/MM/yyyy, dd/MM, yyyy-MM-dd', () => {
    const texts = ['06/12/2026', '07/12', '08/12/2026', '2026-12-09', '10-12-2026', ' 11/12 ', '12/12/2026', '13/12/2026', '14/12/2026', '15/12/2026'];
    const h = harness({ autoA: texts });
    h.api.capNhatTuDong();
    expect(h.writes.filter((w) => w.tab === 'Dữ liệu tự động').map((w) => w.row)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const mixed = harness({ autoA: [new Date(Date.UTC(2026, 11, 5, 17)), '07/12', ...texts.slice(2)] });
    mixed.api.capNhatTuDong();
    expect(mixed.writes.length).toBeGreaterThan(0);
  });

  it('khớp theo ngày, không theo vị trí: cột A xáo thứ tự', () => {
    const order = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
    const h = harness({ autoA: order.map((i) => new Date(Date.UTC(2026, 11, 5 + i, 17))) });
    h.api.capNhatTuDong();
    const auto = h.writes.filter((w) => w.tab === 'Dữ liệu tự động');
    expect(auto[0].row).toBe(11);                                     // ngày 06 nằm ở dòng 11
    expect(auto[0].values![0][0]).toBe(0);
    expect(auto[9].row).toBe(2);
  });

  it('múi giờ của Sheet khác: ngày vẫn đúng theo múi giờ của Sheet', () => {
    // nửa đêm 06/12 ở UTC+9 = 15:00 UTC ngày 05
    const h = harness({ ss_tz: 'Asia/Tokyo', autoA: Array.from({ length: 10 }, (_, i) => new Date(Date.UTC(2026, 11, 5 + i, 15))) });
    h.api.capNhatTuDong();
    expect(h.writes.filter((w) => w.tab === 'Dữ liệu tự động')).toHaveLength(10);
  });

  it('giới hạn 199/200 khu vực', () => {
    const mk = (n: number) => makeData({ areas: Array.from({ length: n }, (_, i) => ({ area: 'a', code: `c${i}`, label: 'l', clicks: 0, people: 0, seconds: 0 })) });
    const ok = harness({ body: mk(199) });
    ok.api.capNhatTuDong();
    const area = ok.writes.filter((w) => w.tab === 'Dữ liệu khu vực');
    expect(area).toHaveLength(1);                                     // không còn gì để xóa
    expect(area[0]).toMatchObject({ row: 2, rows: 199 });
    expect(allowed(area[0])).toBe(true);
    const over = harness({ body: mk(200) });
    expect(() => over.api.capNhatTuDong()).toThrow(/200/);
    expect(over.writes).toHaveLength(0);
    const none = harness({ body: mk(0) });
    none.api.capNhatTuDong();
    expect(none.writes.filter((w) => w.tab === 'Dữ liệu khu vực')).toEqual([{ tab: 'Dữ liệu khu vực', op: 'clear', row: 2, col: 1, rows: 199, cols: 6 }]);
  });
});

describe('Code.gs: export snapshot bảo vệ', () => {
  it('kéo đủ bốn view riêng bằng header secret, tạo tab và giữ nguyên số 0 đầu của Zalo', () => {
    const h = harness();
    h.api.capNhatTuDong();
    expect(h.fetches.map((f) => new URL(f.url).searchParams.get('view'))).toEqual([null, 'tracking', 'survey_a', 'survey_b', 'contacts']);
    expect(h.fetches.every((f) => f.opts.headers['x-stats-key'] === KEY && !f.url.includes(KEY))).toBe(true);
    expect(h.inserted).toEqual(['Tracking', 'Survey_PartA', 'Survey_PartB', 'Contacts']);
    const contacts = h.writes.find((w) => w.tab === 'Contacts' && w.op === 'set')!;
    expect(contacts.values?.[0]).toEqual(['lead_id', 'email', 'zalo_phone', 'consent', 'consent_version', 'consent_until', 'timestamp']);
    expect(contacts.values?.[1][2]).toBe("'0912345678");
  });

  it('mỗi lần chạy thay snapshot export, không append các dòng đã đồng bộ', () => {
    const h = harness();
    h.api.capNhatTuDong();
    h.api.capNhatTuDong();
    for (const tab of ['Tracking', 'Survey_PartA', 'Survey_PartB', 'Contacts']) {
      expect(h.writes.filter((w) => w.tab === tab && w.op === 'set')).toHaveLength(2);
      expect(h.writes.filter((w) => w.tab === tab && w.op === 'clear')).toHaveLength(2);
    }
  });

  it('phản hồi view liên hệ sai schema sẽ từ chối toàn bộ lần đồng bộ trước khi ghi', () => {
    const h = harness({ contactsBody: makeExport(['lead_id', 'zalo_phone'], [['lead-1', 912345678]]) });
    expect(() => h.api.capNhatTuDong()).toThrow(/schema|primitive|sai dạng|không hợp lệ/);
    expect(h.writes).toHaveLength(0);
    expect(h.props.LAST_OK).toBeUndefined();
  });
});

describe('Code.gs: tab "Số liệu bổ sung"', () => {
  const extra = { columns: ['Ngày', 'Cuối game: Có'], rows: [{ cells: ['06/12/2026', 2] }, { cells: ['Cả kỳ', '=1+1'] }] };
  it('caiDat tạo tab còn thiếu rồi ghi từ data.extra, không gọi thêm view nào cho nó', () => {
    const h = harness({ body: makeData({ extra }), surveyBody: makeSurvey() });
    h.api.caiDat();
    expect(h.inserted).toEqual(['Số liệu bổ sung', 'Khảo sát', 'Tracking', 'Survey_PartA', 'Survey_PartB', 'Contacts']);
    const w = h.writes.filter((x) => x.tab === 'Số liệu bổ sung');
    expect(w).toEqual([{ tab: 'Số liệu bổ sung', op: 'set', row: 1, col: 1, rows: 3, cols: 2, values: [['Ngày', 'Cuối game: Có'], ['06/12/2026', 2], ['Cả kỳ', "'=1+1"]] }]);
    expect(h.fetches.map((f) => f.url).filter((u) => /[?&]view=survey$/.test(u))).toEqual(['https://example.test/api/stats?view=survey']);
  });
  it('máy chủ cũ không có extra, hoặc Sheet không có tab: bỏ qua', () => {
    const h = harness();
    h.api.capNhatTuDong();
    expect(h.writes.some((x) => x.tab === 'Số liệu bổ sung')).toBe(false);
    expect(h.inserted).toEqual(['Tracking', 'Survey_PartA', 'Survey_PartB', 'Contacts']);
  });
});

describe('Code.gs: lỗi thì không ghi gì', () => {
  const cases: [string, Opts, RegExp][] = [
    ['thiếu API_BASE_URL', { props: { API_BASE_URL: '', STATS_URL: '' } }, /API_BASE_URL/],
    ['thiếu STATS_SECRET', { props: { STATS_SECRET: '', STATS_KEY: '' } }, /STATS_SECRET/],
    ['URL không https', { props: { STATS_URL: 'http://x.test/api/stats' } }, /https/],
    ['khóa nằm trong URL', { props: { STATS_URL: `https://x.test/api/stats?k=${KEY}` } }, /chứa khóa/],
    ['HTTP 404', { status: 404 }, /404/],
    ['HTTP 403', { status: 403 }, /403/],
    ['HTTP 302', { status: 302 }, /chuyển hướng/],
    ['HTTP 503 mãi', { status: 503 }, /lỗi/],
    ['mạng đứt mãi', { fetchThrows: 9 }, /kết nối/],
    ['không phải JSON', { rawBody: '<html>' }, /JSON/],
    ['ok = false', { body: { ok: false } }, /ok/],
    ['môi trường test', { body: makeData({ environment: 'test' }) }, /test/],
    ['thiếu environment', { body: makeData({ environment: undefined }) }, /môi trường/],
    ['9 ngày', { body: makeData({ days: makeData().days.slice(1) }) }, /ngày/],
    ['ngày thiếu số', { body: makeData({ days: makeData().days.map((d, i) => (i === 3 ? { ...d, values: d.values.slice(1) } : d)) }) }, /23/],
    ['giá trị là chữ', { body: makeData({ days: makeData().days.map((d, i) => (i === 3 ? { ...d, values: d.values.map((v, j) => (j === 2 ? '5' : v)) } : d)) }) }, /không phải số/],
    ['4 gói', { body: makeData({ packs: makeData().packs.slice(1) }) }, /gói/],
    ['mã gói lạ', { body: makeData({ packs: makeData().packs.map((p, i) => (i === 0 ? { ...p, id: 'P9' } : p)) }) }, /Mã gói/],
    ['thiếu areas', { body: makeData({ areas: undefined }) }, /khu vực/],
    ['khu vực sai dạng', { body: makeData({ areas: [{ area: 'a' }] }) }, /Khu vực/],
    ['thiếu tab khu vực', { missingTab: 'Dữ liệu khu vực' }, /Dữ liệu khu vực/],
    ['thiếu tab tự động', { missingTab: 'Dữ liệu tự động' }, /Dữ liệu tự động/],
    ['thiếu tab gói giá', { missingTab: 'Dữ liệu gói giá' }, /Dữ liệu gói giá/],
    ['thiếu một ngày ở cột A', { autoA: [new Date(Date.UTC(2026, 11, 5, 17)), ...Array(9).fill('abc')] }, /Không thấy ngày/],
    ['ngày lặp ở cột A', { autoA: Array.from({ length: 10 }, () => '06/12/2026') }, /hai lần/],
    ['thiếu gói P3 ở tab gói giá', { packA: [['P1 a', '', ''], ['P2 b', '', ''], ['x', '', ''], ['P4', '', ''], ['P5', '', '']] }, /P3/],
    ['gói P1 trùng hai dòng', { packA: [['P1 a', '', ''], ['P1 b', '', ''], ['P3', '', ''], ['P4', '', ''], ['P5', '', '']] }, /nhiều dòng|P2/],
  ];
  for (const [name, opts, re] of cases) {
    it(name, () => {
      const h = harness(opts);
      expect(() => h.api.capNhatTuDong()).toThrow(re);
      expect(h.writes).toHaveLength(0);
      expect(h.props.LAST_OK).toBeUndefined();
    });
  }
  it('lỗi ở bản tự động: ném lỗi, không hộp thoại; ở bản bấm tay: hộp thoại và không ném', () => {
    const h = harness({ status: 404 });
    expect(() => h.api.capNhatTuDong()).toThrow();
    expect(h.alerts).toHaveLength(0);
    h.api.capNhatSoLieu();
    expect(h.alerts[0]).toMatch(/Không cập nhật được\|.*404/);
    expect(h.writes).toHaveLength(0);
  });
  it('lần khác đang chạy: bấm tay báo lỗi, không ghi', () => {
    const h = harness({ lockBusy: true });
    h.api.capNhatSoLieu();
    expect(h.alerts[0]).toMatch(/khác chạy/);
    expect(h.writes).toHaveLength(0);
  });
  it('lần khác đang chạy: bản tự động bỏ qua êm', () => {
    const h = harness({ lockBusy: true });
    expect(() => h.api.capNhatTuDong()).not.toThrow();
    expect(h.fetches).toHaveLength(0);
  });
  it('ALLOW_TEST=1 cho phép môi trường test; production vẫn được', () => {
    const t = harness({ props: { ALLOW_TEST: '1' }, body: makeData({ environment: 'test' }) });
    t.api.capNhatTuDong();
    expect(t.writes.length).toBeGreaterThan(0);
    const p = harness({ props: { ALLOW_TEST: '1' } });
    p.api.capNhatTuDong();
    expect(p.writes.length).toBeGreaterThan(0);
    const no = harness({ props: { ALLOW_TEST: 'yes' }, body: makeData({ environment: 'test' }) });
    expect(() => no.api.capNhatTuDong()).toThrow(/ALLOW_TEST/);
  });
});

describe('Code.gs: thử lại và hàm người dùng', () => {
  it('thử lại tối đa 2 lần khi lỗi mạng rồi thành công', () => {
    const h = harness({ fetchThrows: 2 });
    h.api.capNhatTuDong();
    expect(h.fetches).toHaveLength(7);
    expect(h.sleeps).toHaveLength(2);
    expect(h.writes.length).toBeGreaterThan(0);
  });
  it('5xx rồi 200', () => {
    const h = harness({ statuses: [502, 200] });
    h.api.capNhatTuDong();
    expect(h.fetches).toHaveLength(6);
    expect(h.writes.length).toBeGreaterThan(0);
  });
  it('không thử lại với 404', () => {
    const h = harness({ status: 404 });
    expect(() => h.api.capNhatTuDong()).toThrow();
    expect(h.fetches).toHaveLength(1);
  });
  it('capNhatSoLieu: toast có giờ', () => {
    const h = harness();
    h.api.capNhatSoLieu();
    expect(h.toasts[0]).toMatch(/Đã cập nhật lúc \d\d:\d\d \d\d\/\d\d\/\d{4}/);
    expect(h.toasts[0]).toContain(h.props.LAST_OK);
  });
  it('onOpen: menu Vùng Ký Ức → Cập nhật số liệu', () => {
    const h = harness();
    h.api.onOpen();
    expect(h.menu).toEqual([['Vùng Ký Ức', 'Cập nhật số liệu', 'capNhatSoLieu']]);
  });
  it('caiDat: đúng một trigger mỗi giờ, chạy lại không nhân đôi, không xóa trigger của hàm khác', () => {
    const h = harness({ triggers: [{ fn: 'capNhatTuDong' }, { fn: 'capNhatTuDong' }, { fn: 'hamKhac' }] });
    h.api.caiDat();
    expect(h.created).toEqual(['capNhatTuDong/1h']);
    expect(h.deleted).toHaveLength(2);
    expect(h.triggers.map((t) => t.fn).sort()).toEqual(['capNhatTuDong', 'hamKhac']);
    h.api.caiDat();
    expect(h.triggers.filter((t) => t.fn === 'capNhatTuDong')).toHaveLength(1);
    expect(h.triggers.filter((t) => t.fn === 'hamKhac')).toHaveLength(1);
    expect(h.writes.length).toBeGreaterThan(0);                       // đã làm lần cập nhật đầu
  });
  it('caiDat: lỗi thì không đặt trigger và không ghi', () => {
    const h = harness({ missingTab: 'Dữ liệu gói giá' });
    expect(() => h.api.caiDat()).toThrow(/Dữ liệu gói giá/);
    expect(h.created).toHaveLength(0);
    expect(h.writes).toHaveLength(0);
    const h2 = harness({ props: { STATS_KEY: '' } });
    expect(() => h2.api.caiDat()).toThrow(/STATS_KEY/);
    expect(h2.created).toHaveLength(0);
  });
});

describe('Code.gs: hàm thuần', () => {
  it('vanBan_ chặn = + - @', () => {
    const { api } = harness();
    for (const s of ['=1+1', '+1', '-1', '@x']) expect(api.vanBan_(s)).toBe(`'${s}`);
    expect(api.vanBan_('Khu A')).toBe('Khu A');
  });
  it('chuanHoaNgay_ từ chối ngày không có thật', () => {
    const h = harness();
    expect(h.api.chuanHoaNgay_('31/11/2026', TZ, h.fmt)).toBeNull();
    expect(h.api.chuanHoaNgay_('abc', TZ, h.fmt)).toBeNull();
    expect(h.api.chuanHoaNgay_(42, TZ, h.fmt)).toBeNull();
    expect(h.api.chuanHoaNgay_('6/12', TZ, h.fmt)).toBe('2026-12-06');
  });
});


describe('Code.gs: tab Danh sách người chơi (tùy chọn)', () => {
  it('không có tab → không gọi thêm, không ghi thêm', () => {
    const h = harness();
    h.api.capNhatTuDong();
    expect(h.fetches).toHaveLength(5);
    expect(h.writes.some((w) => w.tab === 'Danh sách người chơi')).toBe(false);
  });
  it('có tab → gọi ?view=players cùng khóa trong header, ghi tiêu đề + dòng, chặn công thức, xóa phần dư', () => {
    const h = harness({ withPlayers: true });
    h.api.capNhatTuDong();
    expect(h.fetches).toHaveLength(6);
    const fetch = h.fetches.find((f) => f.url.endsWith('view=players'))!;
    expect(fetch.url).toBe('https://example.test/api/stats?view=players');
    expect(fetch.opts.headers['x-stats-key']).toBe(KEY);
    expect(fetch.url).not.toContain(KEY);
    const w = h.writes.filter((x) => x.tab === 'Danh sách người chơi');
    expect(w.every(allowed)).toBe(true);
    expect(w[0]).toMatchObject({ op: 'set', row: 1, col: 1, rows: 3, cols: 3 });
    expect(w[0].values).toEqual([['Tên đăng nhập', 'Ngày tạo', 'Phút chơi'], ['an_nhien', '06/12/2026', 12], [`'=HYPERLINK("x")`, '07/12/2026', '']]);
    expect(w[1]).toMatchObject({ op: 'clear', row: 4, col: 1, rows: 998, cols: 30 });
  });
  it('phản hồi hỏng → không ghi snapshot nào và báo lỗi rõ', () => {
    const h = harness({ withPlayers: true, playersBody: makePlayers({ rows: [['chi_mot_o']] }) });
    expect(() => h.api.capNhatTuDong()).toThrow(/Danh sách người chơi.*sai số cột/);
    expect(h.writes.some((x) => x.tab === 'Dữ liệu tự động')).toBe(false);
    expect(h.writes.some((x) => x.tab === 'Danh sách người chơi')).toBe(false);
    expect(h.props.LAST_OK).toBeUndefined();
  });
  it('không có tab Khảo sát → không gọi ?view=survey', () => {
    const h = harness();
    h.api.capNhatTuDong();
    expect(h.fetches.some((f) => /[?&]view=survey$/.test(f.url))).toBe(false);
  });
  it('có tab Khảo sát → gọi ?view=survey cùng khóa trong header, ghi tiêu đề + phiếu, chặn công thức, xóa phần dư', () => {
    const h = harness({ withSurvey: true });
    h.api.capNhatTuDong();
    const f = h.fetches.find((x) => /[?&]view=survey$/.test(x.url))!;
    expect(f.url).toBe('https://example.test/api/stats?view=survey');
    expect(f.opts.headers['x-stats-key']).toBe(KEY);
    const w = h.writes.filter((x) => x.tab === 'Khảo sát');
    expect(w[0]).toMatchObject({ op: 'set', row: 1, col: 1, rows: 3, cols: 3 });
    expect(w[0].values).toEqual([['Ngày', 'Loại phiếu', 'Góp ý'], ['07/12/2026', 'Cuối game', 'Hay'], ['07/12/2026', 'Thoát / bỏ dở', `'=HYPERLINK("x")`]]);
    expect(w[1]).toMatchObject({ op: 'clear', row: 4, col: 1, rows: 1998, cols: 30 });
  });
  it('chấp nhận tab Khảo sát có thêm cột nối mã đối soát nhưng vẫn giới hạn độ rộng', () => {
    const api = harness().api;
    expect(() => api.kiemTraKhaoSat_(makeSurvey({ columns: Array(33).fill('cột'), rows: [] }), false)).not.toThrow();
    expect(() => api.kiemTraKhaoSat_(makeSurvey({ columns: Array(41).fill('cột'), rows: [] }), false)).toThrow(/số cột không hợp lệ/);
  });
  it('phản hồi khảo sát hỏng hoặc quá 2000 phiếu → số liệu chính vẫn ghi, báo lỗi, không ghi tab Khảo sát', () => {
    const h = harness({ withSurvey: true, surveyBody: makeSurvey({ rows: [['chi_mot_o']] }) });
    expect(() => h.api.capNhatTuDong()).toThrow(/Bảng khảo sát.*sai số cột/);
    expect(h.writes.some((x) => x.tab === 'Dữ liệu tự động')).toBe(false);
    expect(h.writes.some((x) => x.tab === 'Khảo sát')).toBe(false);
    const many = Array.from({ length: 2001 }, () => ['x', 'y', 'z']);
    expect(() => harness().api.kiemTraKhaoSat_(makeSurvey({ rows: many }), false)).toThrow(/2001 phiếu/);
    expect(() => harness().api.kiemTraKhaoSat_(makeSurvey({ environment: 'test' }), false)).toThrow(/không phải số thật/);
  });
  it('không có tab Giữ chân → không gọi ?view=retention', () => {
    const h = harness();
    h.api.capNhatTuDong();
    expect(h.fetches.some((f) => f.url.includes('view=retention'))).toBe(false);
  });
  it('có tab Giữ chân → gọi ?view=retention, ghi tiêu đề + dòng, xóa phần dư; lỗi ở đây không làm mất số chính', () => {
    const h = harness({ withRetention: true });
    h.api.capNhatTuDong();
    const f = h.fetches.find((x) => x.url.includes('view=retention'))!;
    expect(f.url).toBe('https://example.test/api/stats?view=retention');
    expect(f.opts.headers['x-stats-key']).toBe(KEY);
    const w = h.writes.filter((x) => x.tab === 'Giữ chân');
    expect(w[0]).toMatchObject({ op: 'set', row: 1, col: 1, rows: 3, cols: 3 });
    expect(w[1]).toMatchObject({ op: 'clear', row: 4, col: 1, rows: 18, cols: 30 });
    const bad = harness({ withRetention: true, retentionBody: makeRetention({ rows: [['chi_mot_o']] }) });
    expect(() => bad.api.capNhatTuDong()).toThrow(/Bảng giữ chân.*sai số cột/);
    expect(bad.writes.some((x) => x.tab === 'Dữ liệu tự động')).toBe(false);
    expect(bad.writes.some((x) => x.tab === 'Giữ chân')).toBe(false);
    expect(() => harness().api.kiemTraGiuChan_(makeRetention({ environment: 'test' }), false)).toThrow(/không phải số thật/);
  });
  it('quá 1000 tài khoản hoặc bản thử không có ALLOW_TEST → từ chối, không ghi', () => {
    const many = Array.from({ length: 1001 }, (_, i) => [`u${i}`, 'x', 1]);
    expect(() => harness().api.kiemTraNguoiChoi_(makePlayers({ rows: many }), false)).toThrow(/1001 tài khoản/);
    expect(() => harness().api.kiemTraNguoiChoi_(makePlayers({ environment: 'test' }), false)).toThrow(/không phải số thật/);
    expect(harness().api.kiemTraNguoiChoi_(makePlayers({ environment: 'test' }), true).rows).toHaveLength(2);
  });
});
