/**
 * GET /api/stats — số liệu cho Google Apps Script. Định nghĩa từng ô: docs/MEASUREMENT_MVP.md mục 5.
 * `buildStats` THUẦN (không đụng Firestore). Kết quả chỉ chứa số: không liên hệ, tên đăng nhập, mã người nào.
 * NGOẠI LỆ có chủ ý: `?view=players` (buildPlayers) trả danh sách tài khoản kèm tên đăng nhập, cùng khóa x-stats-key.
 * Hành vi từng người chỉ có với tài khoản ĐỒNG Ý nghiên cứu; người từ chối/khách không có dữ liệu theo người (xem docs/MEASUREMENT_MVP.md).
 * `?view=survey` (buildSurvey): mỗi phiếu khảo sát một dòng, chỉ ngày và mã giả danh của người đồng ý nghiên cứu.
 * `?view=survey_unique` (buildSurveyUnique): số người duy nhất theo giai đoạn và phần khảo sát; không xuất mã.
 * `?view=retention` (buildRetention): giữ chân D1/D7 theo ngày vào đầu, chỉ số gộp, không mã người.
 * Không bao giờ có Email/Zalo hay mật khẩu; aid chỉ xuất ở hai bảng đối soát cho người đồng ý nghiên cứu.
 */
import type { AppEnvironment } from '../../shared/events.js';
import { AREA_DEFS, MEASURE_PERIOD, STATS_DAY_VALUES, vnDay, type Cell, type StatsArea, type StatsDay, type StatsPack, type StatsResponse } from '../../shared/metrics.js';
import { CONSENT_FILL } from '../../src/config/consent.js';
import { OPTIONAL_NPS_VERSION, PREVIOUS_VERSION, SURVEY, setOfPlacement, surveyQuestionsOf, type SurveyPart, type SurveySet } from '../../src/config/survey.js';
import { buildExtra } from './extraStats.js';
import { feedbackPersonKeys } from './surveyIdentity.js';
import { PACK_IDS } from '../../shared/packs.js';
import { isQuotaError, json, safeEqual, type Deps } from './http.js';
import type { Account, ContactDoc, DailyDoc, FeedbackDoc, PersonDoc } from './store.js';

const PERIOD_DAYS = 10;
const BIG_COLLECTION = 1500;
const TTL_NORMAL_MS = 10 * 60_000;
const TTL_BIG_MS = 3 * 3600_000;
const SNAPSHOT_TTL_MS = 5 * 60_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

interface SnapshotEntry { expiresAt: number; value?: unknown; pending?: Promise<unknown> }

const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const round1 = (v: number): number => Math.round(v * 10) / 10;

export function buildStats(people: readonly PersonDoc[], daily: Record<string, DailyDoc>, now: number, env: AppEnvironment, start?: string, feedback: readonly FeedbackDoc[] = []): StatsResponse {
  // `start` chỉ nhận ở môi trường test (để thử với ngày hôm nay).
  const first = env === 'test' && start && DAY_RE.test(start) ? start : MEASURE_PERIOD.start;
  const days = Array.from({ length: PERIOD_DAYS }, (_, i) => addDays(first, i));
  const inRange = (d: string | undefined): d is string => !!d && d >= days[0] && d <= days[PERIOD_DAYS - 1];
  const today = vnDay(now);

  const real = people.filter((p) => !p.internal);
  // Quần thể "đã vào game" (cột J..S của Daily_Log, mọi gói, mọi khu vực): research (đã có first.enter trong kỳ) + account + guest.
  // account/guest đổi tmp mỗi lần chơi nên không đòi điều kiện first.enter.
  const signed = real.filter((p) => (p.kind === 'research' && inRange(p.first.enter)) || p.kind === 'account' || p.kind === 'guest');
  const guests = real.filter((p) => p.kind === 'guest');
  const stepCount = (list: readonly PersonDoc[], step: string, day: string) => list.filter((p) => p.first[step] === day).length;

  const out: StatsDay[] = days.map((date): StatsDay => {
    if (date > today) return { date, values: Array(STATS_DAY_VALUES).fill(null) as StatsDay['values'] };
    const d = daily[date] ?? {};
    const c = (step: string): Cell => stepCount(signed, step, date);
    const secs = signed.reduce((a, p) => a + (p.secs[date] ?? 0), 0);
    const players = signed.filter((p) => (p.kind === 'research' ? (p.secs[date] ?? 0) > 0 : p.pd[date] === 1)).length;
    const [t, s, b] = [d.click_threads ?? 0, (d.click_facebook ?? 0) + (d.click_story ?? 0), d.click_banbe ?? 0];
    return {
      date,
      values: [t + s + b, d.landing_u ?? 0, c('enter'), c('page1'), c('page2'), c('page3'), c('page4'),
        players ? round1(secs / players / 60) : null,
        c('price_view'), c('pay_click'), c('contact'), c('survey_end'), c('survey_exit'), t, s, b,
        // nối thêm (cột R..X). `checkouts` theo ngày không suy ra được: areas chỉ lưu tổng cả kỳ → null (xem packs[].checkouts).
        d.signup_n ?? 0, d.cta_n ?? 0, d.cta_u ?? 0, d.consent_u ?? 0, d.guest_start_u ?? 0, d.landing_d ?? 0, null],
    };
  });

  // ----- gói giá: cùng quần thể với cột J..S (kể cả khách; khách không để lại liên hệ nên payers_contact = 0) -----
  const sumArea = (code: string, f: 'n' | 's' | 'u') => signed.reduce((a, p) => a + (p.areas[code]?.[f] ?? 0), 0);
  /** Số người theo khu vực: research đếm 1 nếu n>0; account/guest cộng u. */
  const peopleOf = (code: string) => signed.reduce((a, p) => a + (p.kind === 'research' ? ((p.areas[code]?.n ?? 0) > 0 ? 1 : 0) : (p.areas[code]?.u ?? 0)), 0);
  const checkoutsOf = (id: string) => sumArea(`pay.${id}`, 'n');
  const checkoutTotal = PACK_IDS.reduce((a, id) => a + checkoutsOf(id), 0);
  const packs: StatsPack[] = PACK_IDS.map((id) => ({
    id,
    views: sumArea('price.topup', 'n'),                // 5 gói chung một màn: KHÔNG cộng 5 dòng
    seconds: null,
    payers: peopleOf(`pay.${id}`),
    payers_contact: signed.reduce((a, p) => a + (p.kind === 'research'
      ? ((p.areas[`pay.${id}`]?.n ?? 0) > 0 && inRange(p.first.contact) ? 1 : 0)
      : (p.paid_contact.includes(id) ? 1 : 0)), 0),
    clicks: sumArea(`pack.${id}`, 'n'),                // lượt CHỌN gói (chưa phải thanh toán)
    checkouts: checkoutsOf(id),                        // lượt bấm ô thanh toán
    checkout_share: checkoutTotal > 0 ? Math.round(checkoutsOf(id) / checkoutTotal * 1000) / 1000 : null,
  }));
  const viewers = signed.filter((p) => inRange(p.first.price_view)).length;
  const sources = { threads: 0, facebook: 0, banbe: 0, direct: 0 };
  for (const p of signed) if (inRange(p.first.enter)) sources[(((p.src as string | undefined) === 'story' ? 'facebook' : p.src) ?? 'direct') as keyof typeof sources] += 1;   // 'story' = tên cũ của facebook

  // ----- khu vực -----
  const areas: StatsArea[] = AREA_DEFS.map((a) => ({ area: a.area, code: a.code, label: a.label, clicks: sumArea(a.code, 'n'), people: peopleOf(a.code), seconds: round1(sumArea(a.code, 's')) }));
  const sumDaily = (k: keyof DailyDoc) => days.reduce((a, d) => a + (daily[d]?.[k] ?? 0), 0);
  const landing = (code: string, label: string, n: number, u: number): StatsArea => ({ area: 'Landing', code, label, clicks: n, people: u, seconds: 0 });
  areas.push(
    landing('landing.visit', 'Vào landing (người khác nhau mỗi ngày VN, cộng các ngày)', sumDaily('landing_n'), sumDaily('landing_d')),
    landing('landing.cta', 'Bấm nút CTA', sumDaily('cta_n'), sumDaily('cta_u')),
    landing('landing.notice', 'Mở bảng thông báo', sumDaily('notice_n'), sumDaily('notice_u')),
    landing('landing.consent', 'Tick đủ và bấm Tiếp tục (Nghị định 13)', sumDaily('consent_n'), sumDaily('consent_u')),
    landing('landing.signup_open', 'Mở bảng Đăng ký/Bỏ qua trong game', sumDaily('signup_open_n'), sumDaily('signup_open_u')),
    landing('landing.signup', 'Tạo xong tài khoản', sumDaily('signup_n'), sumDaily('signup_n')),
    landing('landing.guest', 'Chọn chơi thử', sumDaily('guest_start_n'), sumDaily('guest_start_u')),
  );
  const GUEST = 'Chơi không tài khoản';
  const guestSteps: [string, string][] = [['enter', 'Vào game'], ['page1', 'Xong Trang 1'], ['page2', 'Xong Trang 2'], ['page3', 'Xong Trang 3'], ['page4', 'Xong Trang 4'],
    ['price_view', 'Mở bảng giá'], ['pay_click', 'Bấm ô thanh toán'], ['survey_end', 'Gửi khảo sát (đã xong màn 4)'], ['survey_exit', 'Gửi khảo sát khi thoát giữa chừng']];
  for (const [step, label] of guestSteps) {
    const n = guests.filter((p) => inRange(p.first[step])).length;
    areas.push({ area: GUEST, code: `guest.${step}`, label, clicks: n, people: n, seconds: 0 });
  }
  const guestSecs = guests.reduce((a, p) => a + days.reduce((x, d) => x + (p.secs[d] ?? 0), 0), 0);
  areas.push({ area: GUEST, code: 'guest.time', label: 'Thời gian chơi (giây)', clicks: 0, people: 0, seconds: round1(guestSecs) });

  const more = buildExtra(people, daily, feedback, days, today);
  areas.push(...more.areas);                                        // nối ở CUỐI: dòng cũ không xê dịch
  return { ok: true, environment: env, generated_at: new Date(now).toISOString(), days: out, packs, areas, viewers, sources, extra: more.extra };
}

export const PLAYER_COLUMNS = ['Tên đăng nhập', 'Ngày tạo', 'Đồng ý nghiên cứu', 'Nguồn vào', 'Ngày vào game', 'Ngày xong màn 1', 'Ngày xong màn 2', 'Ngày xong màn 3', 'Ngày xong màn 4',
  'Ngày xem bảng giá', 'Ngày bấm thanh toán', 'Ngày để lại Email/Zalo', 'Ngày khảo sát cuối game', 'Ngày khảo sát khi thoát', 'Phút chơi', 'Số ngày chơi', 'Gói đã bấm thanh toán', 'Mã người (aid)'] as const;
export interface PlayersResponse { ok: true; environment: AppEnvironment; generated_at: string; columns: readonly string[]; rows: (string | number)[][] }
type PlayerAccount = { name: string; acc: Pick<Account, 'aid' | 'created_ms' | 'consent' | 'internal'> };

const dmy = (day: string | undefined): string => (day && DAY_RE.test(day) ? `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}` : '');

/** Mỗi tài khoản (bỏ nội bộ) một dòng, rồi tới khách đồng ý nghiên cứu ("khach_" + 6 ký tự đầu của mã ngẫu nhiên; không có tên đăng nhập). Sắp theo ngày tạo/đồng ý.
 *  Hành vi chỉ điền cho người đồng ý nghiên cứu và chưa rút; người khác để trống. */
export function buildPlayers(accounts: readonly PlayerAccount[], people: ReadonlyMap<string, PersonDoc>, now: number, env: AppEnvironment): PlayersResponse {
  const behaviour = (p: PersonDoc | null): (string | number)[] => {
    const f = (step: string) => dmy(p?.first[step]);
    const secs = p ? Object.values(p.secs).reduce((a, v) => a + v, 0) : 0;
    const daysPlayed = p ? Object.values(p.secs).filter((v) => v > 0).length : 0;
    const packs = p ? PACK_IDS.filter((id) => (p.areas[`pay.${id}`]?.n ?? 0) > 0).join(', ') : '';
    return [p ? (p.src ?? 'direct') : '', f('enter'), f('page1'), f('page2'), f('page3'), f('page4'),
      f('price_view'), f('pay_click'), f('contact'), f('survey_end'), f('survey_exit'), p && secs > 0 ? round1(secs / 60) : '', p && daysPlayed > 0 ? daysPlayed : '', packs];
  };
  const aids = new Set(accounts.map((a) => a.acc.aid));
  const list: { at: number; name: string; row: (string | number)[] }[] = [];
  for (const { name, acc } of accounts) {
    if (acc.internal) continue;
    const p = people.get(acc.aid);
    const asked = acc.consent.research === true;
    const withdrawn = !!p?.withdrawn;
    const tracked = asked && !withdrawn && p?.kind === 'research' && !p.internal ? p : null;
    list.push({ at: acc.created_ms, name, row: [name, dmy(vnDay(acc.created_ms)), !asked ? 'Không' : withdrawn ? 'Đã rút' : 'Có', ...behaviour(tracked), tracked ? acc.aid : ''] });
  }
  for (const [id, p] of people) {                                   // khách đồng ý nghiên cứu: người research không thuộc tài khoản nào
    if (aids.has(id) || p.kind !== 'research' || p.internal || p.withdrawn) continue;
    const at = p.consent?.at_ms ?? p.updated_ms, name = `khach_${id.slice(0, 6)}`;
    list.push({ at, name, row: [name, dmy(vnDay(at)), 'Có (khách)', ...behaviour(p), id] });
  }
  list.sort((x, y) => x.at - y.at || (x.name < y.name ? -1 : 1));
  return { ok: true, environment: env, generated_at: new Date(now).toISOString(), columns: PLAYER_COLUMNS, rows: list.map((x) => x.row) };
}

/** Tab "Khảo sát": mỗi phiếu một dòng. Bỏ tên đăng nhập, Email/Zalo, giờ phút; aid chỉ là mã giả danh của research. Bỏ phiếu nội bộ. */
export const SURVEY_SHORT: Readonly<Record<string, string>> = {
  notify: 'Muốn nhận thông báo', notify_reason: 'Vì sao (nhận / không nhận)', stop_reason: 'Vì sao dừng giữa chừng', feelings: 'Cảm xúc, ấn tượng',
  nostalgia: 'Gợi nhớ kỷ niệm (sao 1–5, trước 09/12)', touching: 'Chi tiết chạm cảm xúc', length: 'Độ dài bản chơi', pay_intent: 'Sẵn sàng chi trả',
  pack: 'Gói hấp dẫn nhất', price_view: 'Mức giá dự kiến', price_ok: 'Giá thấy hợp lý (đ)', improve: 'Vướng mắc, góp ý',
  nostalgia10: 'Gợi nhớ kỷ niệm (1–10)', recommend: 'Sẵn lòng giới thiệu (1–10)',
};
// Thứ tự cột = thứ tự khóa trong SURVEY_SHORT: câu mới thêm ở CUỐI để cột cũ trên Sheet không xê dịch; mã đã bỏ khỏi form vẫn giữ cột.
const SURVEY_ANSWER_IDS = Object.keys(SURVEY_SHORT);
// Ba cột đối soát đứng sau đáp án; khối "Đếm phiếu" nằm bên phải, trên mấy dòng đầu.
const SURVEY_CHECK_COLUMNS = ['Mức hoàn thành', 'Số câu Phần B đã trả lời', 'Nguồn câu 1'];
const SURVEY_SUMMARY_COLUMNS = ['', 'Đếm phiếu: loại', 'Số phiếu đã lưu', 'Số phiếu đã gửi Phần B', 'Số phiếu chỉ Phần A / bỏ qua Phần B', 'Số phiếu có điểm NPS hợp lệ'];
const SURVEY_LINK_COLUMNS = ['Mã phiếu (attempt_id)', 'Mã người (aid)', 'Mang từ Trang 1', 'Mã phiếu gốc Trang 1 (page1_attempt_id)'];
export const SURVEY_COLUMNS: readonly string[] = ['Ngày', 'Loại phiếu', 'Nguồn mở', 'Đã làm', 'Người chơi', 'Bản câu hỏi', ...SURVEY_ANSWER_IDS.map((id) => SURVEY_SHORT[id]),
  ...SURVEY_CHECK_COLUMNS, ...SURVEY_SUMMARY_COLUMNS, ...SURVEY_LINK_COLUMNS];

/** Số câu Phần B có đáp án, theo đúng bản câu hỏi của phiếu. Phiếu ngắn Trang 1 không có Phần B (câu "vì sao" thuộc Phần A). */
const partBCount = (d: FeedbackDoc): number => (d.placement === 'page1' ? 0
  : surveyQuestionsOf(d.survey_version, setOfPlacement(d.placement)).filter((q) => q.part === 'b' && d.answers?.[q.id] !== undefined).length);
/** Phiếu đã gửi Phần B? Phiếu cũ không có `stage` thì xét theo đáp án. */
const sentPartB = (d: FeedbackDoc): boolean => d.placement !== 'page1' && (d.stage ? d.stage !== 'a' : partBCount(d) > 0);
const validNps = (d: FeedbackDoc): boolean => { const v = d.answers?.recommend; return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 10; };

/** Khối đếm PHIẾU (không phải người): một người có thể có cả phiếu Trang 1, phiếu thoát và phiếu cuối game. */
function surveySummary(list: readonly FeedbackDoc[]): (string | number)[][] {
  const of = (p: FeedbackDoc['placement']) => list.filter((d) => d.placement === p);
  const [page1, exit, end] = [of('page1'), of('exit'), of('demo_end')];
  const row = (label: string, docs: readonly FeedbackDoc[], nps: string | number) => ['', label, docs.length, docs.filter(sentPartB).length, docs.filter((d) => !sentPartB(d)).length, nps];
  return [
    ['', 'Sau Trang 1', page1.length, '—', '—', '—'],
    row('Thoát / bỏ dở', exit, '—'),
    row('Cuối game', end, end.filter(validNps).length),
    ['', 'Đây là số phiếu; không cộng ba loại để ra số người.', '', '', '', ''],
  ];
}
export interface SurveyResponse { ok: true; environment: AppEnvironment; generated_at: string; columns: readonly string[]; rows: (string | number)[][] }

export interface SurveyUniqueResponse {
  ok: true; environment: AppEnvironment; generated_at: string;
  columns: readonly string[]; rows: (string | number)[][]; notes: readonly string[];
}

const SURVEY_SPLIT_DAY = '2026-12-11';
const SURVEY_UNIQUE_COLUMNS = ['Giai đoạn', 'Placement / phần', 'Chỉ số', 'Số người duy nhất'] as const;

/** Số người duy nhất trong kỳ, ghép aid hoặc các attempt ID liên kết được. */
export function buildSurveyUnique(docs: readonly FeedbackDoc[], now: number, env: AppEnvironment): SurveyUniqueResponse {
  const list = docs.filter((doc) => !doc.internal && Number.isFinite(doc.created_ms)
    && vnDay(doc.created_ms) >= MEASURE_PERIOD.start && vnDay(doc.created_ms) <= MEASURE_PERIOD.end);
  const keys = feedbackPersonKeys(list);
  const all = new Set<string>();
  const legacyExit = new Set<string>(), legacyEnd = new Set<string>();
  const page1A = new Set<string>(), demoEndB = new Set<string>(), exits = new Set<string>();

  list.forEach((doc, i) => {
    const key = keys[i], day = vnDay(doc.created_ms);
    all.add(key);
    if (day < SURVEY_SPLIT_DAY) {
      if (doc.placement === 'exit') legacyExit.add(key);
      if (doc.placement === 'demo_end') legacyEnd.add(key);
      return;
    }
    if (doc.placement === 'page1' && doc.stage !== 'b'
      && (doc.stage === 'a' || doc.stage === 'ab' || doc.answers?.notify !== undefined)) page1A.add(key);
    if (doc.placement === 'demo_end' && sentPartB(doc)) demoEndB.add(key);
    if (doc.placement === 'exit') exits.add(key);
  });

  const intersect = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => [...a].filter((key) => b.has(key)).length;
  const onlyA = [...page1A].filter((key) => !demoEndB.has(key)).length;
  const onlyB = [...demoEndB].filter((key) => !page1A.has(key)).length;
  const bOrExitWithoutA = new Set([...demoEndB, ...exits]);
  const rows: (string | number)[][] = [
    ['Trước 11/12', 'exit', 'Điền tại exit', legacyExit.size],
    ['Trước 11/12', 'demo_end', 'Điền tại cuối game', legacyEnd.size],
    ['Trước 11/12', 'exit + demo_end', 'Có cả hai loại', intersect(legacyExit, legacyEnd)],
    ['Trước 11/12', 'mọi loại', 'Tổng duy nhất', new Set([...legacyExit, ...legacyEnd]).size],
    ['Từ 11/12', 'page1', 'Điền Phần A', page1A.size],
    ['Từ 11/12', 'demo_end', 'Điền Phần B', demoEndB.size],
    ['Từ 11/12', 'page1 + demo_end', 'Điền cả A và B', intersect(page1A, demoEndB)],
    ['Từ 11/12', 'page1, không có B', 'Chỉ điền A', onlyA],
    ['Từ 11/12', 'demo_end, không có A', 'Chỉ điền B', onlyB],
    ['Từ 11/12', 'exit', 'Có phiếu exit', exits.size],
    ['Từ 11/12', 'demo_end hoặc exit, không có A', 'Chỉ B hoặc exit', [...bOrExitWithoutA].filter((key) => !page1A.has(key)).length],
    ['Từ 11/12', 'mọi loại', 'Tổng duy nhất', new Set([...page1A, ...demoEndB, ...exits]).size],
    ['Toàn kỳ', 'mọi loại', 'Có ít nhất một feedback', all.size],
  ];
  return {
    ok: true, environment: env, generated_at: new Date(now).toISOString(),
    columns: SURVEY_UNIQUE_COLUMNS, rows,
    notes: [
      'Ngày và mốc 11/12 tính theo giờ Việt Nam; đã bỏ feedback internal và ngoài kỳ đo.',
      'Ghép người nghiên cứu bằng aid; ghép ẩn danh bằng attempt_id và page1_attempt_id. Các dòng phân loại có thể giao nhau; chỉ dòng tổng duy nhất là không cộng trùng.',
      'Phiếu carried thiếu page1_attempt_id được nối với Trang 1 nếu chỉ có đúng một ứng viên; khi mơ hồ thì đếm theo attempt_id thay vì đoán.',
      'contacts là dữ liệu riêng, không phải feedback. Contacts-only không được cộng vào bảng này; bản ghi contacts ẩn danh không có khóa chung để nối an toàn với feedback.',
    ],
  };
}

const PLACEMENT_LABEL: Record<string, string> = { demo_end: 'Cuối game', exit: 'Thoát / bỏ dở', page1: 'Sau Trang 1' };
const TRIGGER_LABEL: Record<string, string> = { end: 'Màn kết', menu: 'Nút Thoát', return: 'Hỏi lại khi quay lại' };
const KIND_LABEL: Record<string, string> = { research: 'Tài khoản/khách đồng ý nghiên cứu', account: 'Tài khoản không đồng ý nghiên cứu', guest: 'Khách không đồng ý nghiên cứu' };

export function buildSurvey(docs: readonly FeedbackDoc[], now: number, env: AppEnvironment): SurveyResponse {
  const optionLabel = (qid: string, v: string): string => {
    const q = SURVEY.questions.find((x) => x.id === qid);
    return q && (q.type === 'single' || q.type === 'multi') ? (q.options.find((o) => o.id === v)?.label ?? v) : v;
  };
  const cell = (qid: string, v: unknown): string | number => {
    if (typeof v === 'number') return v;
    if (typeof v === 'string') return optionLabel(qid, v);
    if (Array.isArray(v)) return v.map((x) => optionLabel(qid, String(x))).join('; ');
    return '';
  };
  const list = docs.filter((d) => !d.internal).sort((x, y) => x.created_ms - y.created_ms);
  const rows = list.map((d) => [
    dmy(vnDay(d.created_ms)), PLACEMENT_LABEL[d.placement] ?? d.placement, d.placement === 'page1' ? 'Sau Trang 1' : d.trigger ? (TRIGGER_LABEL[d.trigger] ?? d.trigger) : '',
    d.placement === 'page1' ? 'Phiếu ngắn Trang 1' : d.stage === 'a' ? 'Chỉ Phần A' : d.stage === 'ab' ? 'Cả hai phần' : d.stage === 'b' ? 'Chỉ Phần B' : '',
    KIND_LABEL[d.kind] ?? d.kind, d.survey_version, ...SURVEY_ANSWER_IDS.map((id) => cell(id, d.answers?.[id])),
    d.placement === 'page1' ? 'Phiếu ngắn Trang 1' : sentPartB(d) ? 'Đã gửi Phần B' : 'Chỉ gửi Phần A / bỏ qua Phần B',
    partBCount(d),
    d.answers?.notify === undefined ? '' : d.carried && d.placement !== 'page1' ? 'Mang từ Trang 1' : 'Trả lời tại phiếu này',
    d.attempt_id ?? '', d.kind === 'research' ? d.aid ?? '' : '', d.carried ? 'Có' : 'Không', d.page1_attempt_id ?? '',
  ]);
  const summary = surveySummary(list);
  const width = SURVEY_COLUMNS.length - SURVEY_SUMMARY_COLUMNS.length - SURVEY_LINK_COLUMNS.length;
  for (let i = 0; i < Math.max(rows.length, summary.length); i++) {
    const row = rows[i];
    rows[i] = [
      ...(row?.slice(0, width) ?? Array<string>(width).fill('')),
      ...(summary[i] ?? SURVEY_SUMMARY_COLUMNS.map(() => '')),
      ...(row?.slice(width) ?? Array<string>(SURVEY_LINK_COLUMNS.length).fill('')),
    ];
  }
  return { ok: true, environment: env, generated_at: new Date(now).toISOString(), columns: SURVEY_COLUMNS, rows };
}

export const TRACKING_COLUMNS = ['date', 'metric', 'source', 'value'] as const;
export interface TrackingResponse { ok: true; environment: AppEnvironment; generated_at: string; columns: readonly string[]; rows: (string | number)[][] }
const TRACKING_SOURCES = ['threads', 'facebook', 'banbe', 'direct'] as const;

/** Daily landing counters are read directly from daily documents. Survey timestamps preserve the VN day. */
export function buildTracking(daily: Record<string, DailyDoc>, feedback: readonly FeedbackDoc[], now: number, env: AppEnvironment): TrackingResponse {
  const days = Array.from({ length: PERIOD_DAYS }, (_, i) => addDays(MEASURE_PERIOD.start, i));
  const inPeriod = new Set(days);
  const envelopes = new Map<string, { page1: number; demo_end: number }>(days.map((day) => [day, { page1: 0, demo_end: 0 }]));
  for (const doc of feedback) {
    if (doc.internal || !doc.finished || (doc.placement !== 'page1' && doc.placement !== 'demo_end')) continue;
    if (!Number.isFinite(doc.created_ms)) continue;
    const day = vnDay(doc.created_ms);
    if (!inPeriod.has(day)) continue;
    envelopes.get(day)![doc.placement] += 1;
  }
  const rows: (string | number)[][] = [];
  for (const date of days) {
    const d = daily[date] ?? {};
    for (const metric of ['landing_d', 'landing_n', 'landing_u'] as const) {
      rows.push([date, metric, '', d[metric] ?? 0]);
    }
    for (const source of TRACKING_SOURCES) {
      const field = `landing_u_${source}` as keyof DailyDoc;
      rows.push([date, 'landing_source', source, d[field] ?? 0]);
    }
    const envelope = envelopes.get(date)!;
    rows.push([date, 'envelope_open', 'page1', envelope.page1]);
    rows.push([date, 'envelope_open', 'demo_end', envelope.demo_end]);
  }
  return { ok: true, environment: env, generated_at: new Date(now).toISOString(), columns: TRACKING_COLUMNS, rows };
}

const SURVEY_VERSIONS = [SURVEY.version, OPTIONAL_NPS_VERSION, PREVIOUS_VERSION] as const;
const SURVEY_SETS: readonly SurveySet[] = ['page1', 'end', 'exit'];

function surveyPartIds(part: SurveyPart): string[] {
  const ids = new Set<string>();
  for (const version of SURVEY_VERSIONS) for (const set of SURVEY_SETS) {
    for (const question of surveyQuestionsOf(version, set)) {
      if (question.part === part && question.type !== 'contact') ids.add(question.id);
    }
  }
  return Object.keys(SURVEY_SHORT).filter((id) => ids.has(id));
}

export const SURVEY_A_COLUMNS = ['date', 'placement', 'stage', 'survey_version', ...surveyPartIds('a'), 'feedback_text'] as const;
export const SURVEY_B_COLUMNS = ['date', 'placement', 'stage', 'survey_version', ...surveyPartIds('b'), 'feedback_text'] as const;
export interface SurveyPartResponse { ok: true; environment: AppEnvironment; generated_at: string; columns: readonly string[]; rows: (string | number)[][] }

function answerCell(question: ReturnType<typeof surveyQuestionsOf>[number], value: unknown): string | number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' && !Array.isArray(value)) return '';
  const label = (v: unknown): string => {
    const id = String(v);
    return question.type === 'single' || question.type === 'multi'
      ? question.options.find((option) => option.id === id)?.label ?? id
      : id;
  };
  return Array.isArray(value) ? value.map(label).join('; ') : label(value);
}

function surveyPartQuestions(doc: FeedbackDoc, part: SurveyPart) {
  return surveyQuestionsOf(doc.survey_version, setOfPlacement(doc.placement))
    .filter((question) => question.part === part && question.type !== 'contact');
}

function sentSurveyPart(doc: FeedbackDoc, part: SurveyPart, questions: ReturnType<typeof surveyPartQuestions>): boolean {
  if (part === 'a') {
    if (doc.placement === 'page1') return doc.stage !== 'b';
    if (doc.stage === 'a' || doc.stage === 'ab') return true;
    if (doc.stage === 'b') return false;
  } else {
    if (doc.placement === 'page1' || doc.stage === 'a') return false;
    if (doc.stage === 'ab' || doc.stage === 'b') return true;
  }
  return questions.some((question) => doc.answers?.[question.id] !== undefined);
}

export function buildSurveyPart(docs: readonly FeedbackDoc[], part: SurveyPart, now: number, env: AppEnvironment): SurveyPartResponse {
  const columns = part === 'a' ? SURVEY_A_COLUMNS : SURVEY_B_COLUMNS;
  const ids = surveyPartIds(part);
  const list = docs.filter((doc) => !doc.internal)
    .map((doc) => ({ doc, questions: surveyPartQuestions(doc, part) }))
    .filter(({ doc, questions }) => sentSurveyPart(doc, part, questions))
    .sort((a, b) => a.doc.created_ms - b.doc.created_ms);
  const rows = list.map(({ doc, questions }) => {
    const byId = new Map(questions.map((question) => [question.id, question]));
    const text = questions.flatMap((question) => {
      const value = doc.answers?.[question.id];
      return question.type === 'text' && typeof value === 'string' && value.trim() ? [value] : [];
    }).join('\n');
    return [
      vnDay(doc.created_ms), doc.placement, doc.stage ?? '', doc.survey_version,
      ...ids.map((id) => {
        const question = byId.get(id);
        return question ? answerCell(question, doc.answers?.[id]) : '';
      }),
      text,
    ];
  });
  return { ok: true, environment: env, generated_at: new Date(now).toISOString(), columns, rows };
}

const [CONSENT_DELETE_DAY, CONSENT_DELETE_MONTH, CONSENT_DELETE_YEAR] = CONSENT_FILL.delete_by.split('/');
export const CONTACT_CONSENT_UNTIL = `${CONSENT_DELETE_YEAR}-${CONSENT_DELETE_MONTH}-${CONSENT_DELETE_DAY}` as const;
export const CONTACT_COLUMNS = ['lead_id', 'email', 'zalo_phone', 'consent', 'consent_version', 'consent_until', 'timestamp'] as const;
export interface ContactsResponse { ok: true; environment: AppEnvironment; generated_at: string; columns: readonly string[]; rows: (string | boolean)[][] }
type ContactExportDoc = Pick<ContactDoc, 'kind' | 'value' | 'lead' | 'consent_version' | 'agreed_ms' | 'internal'>;

export function buildContacts(docs: readonly ContactExportDoc[], now: number, env: AppEnvironment): ContactsResponse {
  const groups = new Map<string, { email: string; phone: string; consentVersion: string; agreedMs: number }>();
  for (const doc of docs) {
    if (doc.internal || !doc.lead || !Number.isFinite(doc.agreed_ms) || typeof doc.value !== 'string') continue;
    if (doc.kind !== 'email' && doc.kind !== 'zalo') continue;
    const group = groups.get(doc.lead) ?? { email: '', phone: '', consentVersion: '', agreedMs: doc.agreed_ms };
    if (doc.kind === 'email' && !group.email) group.email = doc.value;
    if (doc.kind === 'zalo' && !group.phone) group.phone = doc.value;
    if (doc.agreed_ms >= group.agreedMs) {
      group.agreedMs = doc.agreed_ms;
      group.consentVersion = doc.consent_version;
    }
    groups.set(doc.lead, group);
  }
  const rows = [...groups].map(([lead, group]) => ({
    at: group.agreedMs,
    row: [lead, group.email, group.phone, true, group.consentVersion, CONTACT_CONSENT_UNTIL, new Date(group.agreedMs).toISOString()] as (string | boolean)[],
  })).sort((a, b) => a.at - b.at || a.row[0].toString().localeCompare(b.row[0].toString())).map(({ row }) => row);
  return { ok: true, environment: env, generated_at: new Date(now).toISOString(), columns: CONTACT_COLUMNS, rows };
}

/** Tab "Giữ chân": D1/D7 của người CÓ MÃ (research: tài khoản đồng ý nghiên cứu + khách đã tick). Chỉ số gộp theo ngày vào đầu; không mã người.
 *  Ngày 0 = ngày `first.enter`. "Quay lại" = ngày 0 + N có chơi ≥ RETURN_MIN_SECS giây. Chưa tới ngày đó thì chưa tính (ô "—"). */
export const RETENTION_MIN_SECS = 60;
export const RETENTION_COLUMNS = ['Ngày vào đầu', 'Người mới (có mã)', 'D1: đủ hạn', 'D1: quay lại', 'D1: tỉ lệ %', 'D7: đủ hạn', 'D7: quay lại', 'D7: tỉ lệ %'] as const;
export interface RetentionResponse { ok: true; environment: AppEnvironment; generated_at: string; columns: readonly string[]; rows: (string | number)[][] }

export function buildRetention(people: readonly PersonDoc[], now: number, env: AppEnvironment): RetentionResponse {
  const today = vnDay(now);
  const days = Array.from({ length: PERIOD_DAYS }, (_, i) => addDays(MEASURE_PERIOD.start, i));
  const cohort = people.filter((p) => p.kind === 'research' && !p.internal && !p.withdrawn && !!p.first.enter && days.includes(p.first.enter));
  const rate = (back: number, due: number): number | string => (due > 0 ? round1((back / due) * 100) : '—');
  const rows: (string | number)[][] = [];
  const tot = { n: 0, d1: 0, d1b: 0, d7: 0, d7b: 0 };
  for (const day of days) {
    const mine = cohort.filter((p) => p.first.enter === day);
    const back = (n: number) => (addDays(day, n) <= today ? mine.filter((p) => (p.secs[addDays(day, n)] ?? 0) >= RETENTION_MIN_SECS).length : 0);
    const due1 = addDays(day, 1) <= today ? mine.length : 0, due7 = addDays(day, 7) <= today ? mine.length : 0;
    const b1 = back(1), b7 = back(7);
    tot.n += mine.length; tot.d1 += due1; tot.d1b += b1; tot.d7 += due7; tot.d7b += b7;
    rows.push([dmy(day), day > today ? '—' : mine.length, due1, b1, rate(b1, due1), due7, b7, rate(b7, due7)]);
  }
  rows.push(['Cả kỳ', tot.n, tot.d1, tot.d1b, rate(tot.d1b, tot.d1), tot.d7, tot.d7b, rate(tot.d7b, tot.d7)]);
  return { ok: true, environment: env, generated_at: new Date(now).toISOString(), columns: RETENTION_COLUMNS, rows };
}

export function makeStatsHandler(deps: Deps) {
  const now = deps.now ?? Date.now;
  const statsKey = deps.statsKey ?? (() => process.env.STATS_KEY || null);
  const snapshots = new Map<string, SnapshotEntry>();
  const readSnapshot = <T>(key: string, load: () => Promise<T>): Promise<T> => {
    const cached = snapshots.get(key);
    if (cached?.value !== undefined && now() < cached.expiresAt) return Promise.resolve(cached.value as T);
    if (cached?.pending) return cached.pending as Promise<T>;

    const entry: SnapshotEntry = { expiresAt: 0 };
    const pending = Promise.resolve().then(load).then((value) => {
      if (snapshots.get(key) === entry) {
        entry.value = value;
        entry.expiresAt = now() + SNAPSHOT_TTL_MS;
        entry.pending = undefined;
      }
      return value;
    }, (err: unknown) => {
      if (snapshots.get(key) === entry) snapshots.delete(key);
      throw err;
    });
    entry.pending = pending;
    snapshots.set(key, entry);
    return pending;
  };
  return async function GET(req: Request): Promise<Response> {
    const want = statsKey(), given = req.headers.get('x-stats-key');
    if (!want || !given || !safeEqual(given, want)) return json(404, { ok: false });
    const params = new URL(req.url).searchParams;
    if (params.get('view') === 'players') {
      try {
        const store = deps.store();
        const [accounts, people] = await Promise.all([
          readSnapshot('accounts', async () => (await store.listAccounts()).map(({ name, acc }) => ({
            name, acc: { aid: acc.aid, created_ms: acc.created_ms, consent: acc.consent, internal: acc.internal },
          }))),
          readSnapshot('people', () => store.listPeopleById()),
        ]);
        return json(200, buildPlayers(accounts, people, now(), deps.environment));
      } catch (err) {
        console.error('[stats.players] failed', (err as Error).name);
        return json(isQuotaError(err) ? 429 : 503, { ok: false });
      }
    }
    if (params.get('view') === 'survey') {
      try {
        const store = deps.store();
        return json(200, buildSurvey(await readSnapshot('feedback', () => store.listFeedback()), now(), deps.environment));
      } catch (err) {
        console.error('[stats.survey] failed', (err as Error).name);
        return json(isQuotaError(err) ? 429 : 503, { ok: false });
      }
    }
    if (params.get('view') === 'survey_unique') {
      try {
        const store = deps.store();
        return json(200, buildSurveyUnique(await readSnapshot('feedback', () => store.listFeedback()), now(), deps.environment));
      } catch (err) {
        console.error('[stats.survey_unique] failed', (err as Error).name);
        return json(isQuotaError(err) ? 429 : 503, { ok: false });
      }
    }
    if (params.get('view') === 'retention') {
      try {
        const store = deps.store();
        const people = await readSnapshot('people', () => store.listPeopleById());
        return json(200, buildRetention([...people.values()], now(), deps.environment));
      } catch (err) {
        console.error('[stats.retention] failed', (err as Error).name);
        return json(isQuotaError(err) ? 429 : 503, { ok: false });
      }
    }
    if (params.get('view') === 'tracking') {
      try {
        const store = deps.store();
        const [daily, feedback] = await Promise.all([
          readSnapshot('daily', () => store.listDaily()),
          readSnapshot('feedback', () => store.listFeedback()),
        ]);
        return json(200, buildTracking(daily, feedback, now(), deps.environment));
      } catch (err) {
        console.error('[stats.tracking] failed', (err as Error).name);
        return json(isQuotaError(err) ? 429 : 503, { ok: false });
      }
    }
    if (params.get('view') === 'survey_a' || params.get('view') === 'survey_b') {
      const part = params.get('view') === 'survey_a' ? 'a' : 'b';
      try {
        const store = deps.store();
        return json(200, buildSurveyPart(await readSnapshot('feedback', () => store.listFeedback()), part, now(), deps.environment));
      } catch (err) {
        console.error(`[stats.survey_${part}] failed`, (err as Error).name);
        return json(isQuotaError(err) ? 429 : 503, { ok: false });
      }
    }
    if (params.get('view') === 'contacts') {
      try {
        const store = deps.store();
        const contacts = await readSnapshot('contacts', async () => (await store.listContacts()).map(({ kind, value, lead, consent_version, agreed_ms, internal }) => ({
          kind, value, lead, consent_version, agreed_ms, internal,
        })));
        return json(200, buildContacts(contacts, now(), deps.environment));
      } catch (err) {
        console.error('[stats.contacts] failed', (err as Error).name);
        return json(isQuotaError(err) ? 429 : 503, { ok: false });
      }
    }
    const start = params.get('start') ?? undefined;
    const custom = deps.environment === 'test' && !!start;          // ?start= không đi qua bộ nhớ đệm
    const t = now();
    try {
      const store = deps.store();
      if (!custom) {
        const c = await store.getStatsCache();
        if (c && t - c.at_ms >= 0 && t - c.at_ms < c.ttl_ms) return json(200, c.body);
      }
      const [peopleById, daily, feedback] = await Promise.all([
        readSnapshot('people', () => store.listPeopleById()),
        readSnapshot('daily', () => store.listDaily()),
        readSnapshot('feedback', () => store.listFeedback()),
      ]);
      const people = [...peopleById.values()];
      const body = buildStats(people, daily, t, deps.environment, start, feedback);
      if (!custom) await store.setStatsCache({ at_ms: t, ttl_ms: people.length > BIG_COLLECTION ? TTL_BIG_MS : TTL_NORMAL_MS, body });
      return json(200, body);
    } catch (err) {
      console.error('[stats] failed', (err as Error).name);
      return json(isQuotaError(err) ? 429 : 503, { ok: false });
    }
  };
}
