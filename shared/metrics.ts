/**
 * Số đếm của kỳ đo MVP — hợp đồng chung giữa trình duyệt và Vercel Function.
 *
 * Ba loại người:
 *  - 'research' : có tài khoản, đồng ý ô nghiên cứu → gắn mã tài khoản (server lấy từ cookie), có event thô.
 *  - 'account'  : có tài khoản, KHÔNG đồng ý nghiên cứu → chỉ số đếm, mã tạm của lần chơi này, không event thô.
 *  - 'guest'    : chơi không tài khoản → như 'account' nhưng đếm riêng, không vào tỷ lệ.
 * Trình duyệt chỉ nói `who` = 'account' | 'guest'; server tự suy ra 'research' từ cookie đã ký, không tin trình duyệt.
 *
 * File này chạy ở cả hai phía: import runtime phải có đuôi `.js` (Vercel Function chạy ESM của Node).
 */
import { PRICE_PACKS } from './packs.js';

export type Who = 'account' | 'guest';
export type PersonKind = 'research' | 'account' | 'guest';

/** Bước tính theo NGƯỜI: mỗi người một lần trong cả kỳ, vào ngày đầu tiên đạt. */
export const STEP_IDS = [
  'enter',                                  // vào game SAU KHI đã chọn cách chơi, kể cả khách (= cột J Daily_Log, cột D "Dữ liệu tự động")
  'page1', 'page2', 'page3', 'page4',       // xong Trang 1–4, lần chơi đầu (cột E–H)
  'price_view',                             // mở tab Nạp Tem (cột J)
  'pay_click',                              // bấm ô thanh toán của gói bất kỳ, tính người (cột K)
  'contact',                                // server đã lưu Email/Zalo (cột L) — CHỈ server ghi
  'survey_page1',                           // server đã lưu phiếu sau Trang 1 — CHỈ server ghi
  'survey_end', 'survey_exit',              // server đã lưu phiếu (cột M / N) — CHỈ server ghi
] as const;
export type StepId = (typeof STEP_IDS)[number];
export const SERVER_ONLY_STEPS: ReadonlySet<string> = new Set(['contact', 'survey_page1', 'survey_end', 'survey_exit']);

/** Một dòng của tab "Dữ liệu khu vực". `code` cố định trong cả kỳ đo. */
export interface AreaDef { code: string; area: string; label: string }

const SHOP = 'Tiệm Ký Ức', GROCERY = 'Tạp hóa', TOPUP = 'Nạp Tem';
export const AREA_DEFS: readonly AreaDef[] = [
  { code: 'shop', area: SHOP, label: 'Vào Tiệm Ký Ức' },
  { code: 'shop.tab.store', area: SHOP, label: 'Mục Cửa hàng' },
  { code: 'shop.tab.utility', area: SHOP, label: 'Mục Tiện ích' },
  { code: 'shop.tab.stories', area: SHOP, label: 'Mục Ngoại truyện' },
  { code: 'shop.tab.upcoming', area: SHOP, label: 'Mục Sắp ra mắt' },
  { code: 'item.dec_01', area: SHOP, label: 'Bộ "Góc Học Tập 2015"' },
  { code: 'item.dec_02', area: SHOP, label: 'Bộ "Khu Vườn Của Mây"' },
  { code: 'item.dec_03', area: SHOP, label: 'Bộ "Xưởng Chế Tạo Tí Nổ"' },
  { code: 'item.alb_01', area: SHOP, label: 'Phụ Kiện Album "Thanh Xuân"' },
  { code: 'item.cos_01', area: SHOP, label: 'Trang Phục Ngoại Khóa Mốc 1' },
  { code: 'item.utl_photo_card', area: SHOP, label: 'Thẻ Nhớ Mở Rộng +5 ô' },
  { code: 'item.utl_01', area: SHOP, label: 'Bút Highlight 4 Màu' },
  { code: 'item.utl_02', area: SHOP, label: 'Cuộn Phim Dự Phòng' },
  { code: 'item.utl_03', area: SHOP, label: 'Tẩy Ký Ức' },
  { code: 'item.utl_04', area: SHOP, label: 'Bánh Tráng Trộn Đặc Biệt' },
  { code: 'item.str_01', area: SHOP, label: 'Cuốn Sổ Tay Của Châu Tổng' },
  { code: 'item.str_02', area: SHOP, label: 'Hộp Bút Màu Sáp Của Mây' },
  { code: 'item.up_daily', area: SHOP, label: 'Sinh Hoạt Trường & Tạp Hóa' },
  { code: 'item.up_side_kv', area: SHOP, label: 'Bộ Kỷ Vật Vụn Vặt (6 món)' },
  { code: 'shop.shortage', area: SHOP, label: 'Bảng báo thiếu Xu/Tem' },
  // Khu "Tạp hóa" = tab Túi Mù (chủ dự án duyệt 05/12: tab này đang ghi "Tiệm tạp hóa").
  { code: 'grocery', area: GROCERY, label: 'Vào Túi Mù Cổng Trường' },
  { code: 'grocery.roll1', area: GROCERY, label: 'Túi mù: Mở 1 lần' },
  { code: 'grocery.roll10', area: GROCERY, label: 'Túi mù: Mở 10 lần' },
  // Bảng giá gói: 5 gói hiện chung một màn → giây xem ghi ở đây, không chia cho từng gói.
  { code: 'price.topup', area: TOPUP, label: 'Bảng giá 5 gói: mở và xem' },
  { code: 'price.topup.close', area: TOPUP, label: 'Bảng giá 5 gói: đóng' },
  ...PRICE_PACKS.map((p) => ({ code: `pack.${p.id}`, area: TOPUP, label: `${p.id} ${p.title}: bấm chọn gói` })),
  ...PRICE_PACKS.map((p) => ({ code: `pay.${p.id}`, area: TOPUP, label: `${p.id} ${p.title}: bấm ô thanh toán` })),
  { code: 'exchange.ex_100', area: TOPUP, label: 'Đổi 100 Xu' },
  { code: 'exchange.ex_550', area: TOPUP, label: 'Đổi 550 Xu' },
  { code: 'ad.reward', area: TOPUP, label: 'Xem quảng cáo có thưởng (minh họa)' },
];
export const AREA_CODES: ReadonlySet<string> = new Set(AREA_DEFS.map((a) => a.code));

/** Bộ đếm trước khi chọn cách chơi (chưa có mã người nào). Ghi vào document `daily`. */
/** Flow 06/12: landing → cta (Chơi ngay) → notice (mở Giới thiệu + Nghị định) → consent (tick đủ, Tiếp tục) → signup_open (bảng Đăng ký/Bỏ qua trong game) → guest_start (Bỏ qua). signup_n do server đếm. */
export const COUNTER_IDS = ['landing', 'cta', 'notice', 'consent', 'signup_open', 'guest_start'] as const;   // client gửi
export type CounterId = (typeof COUNTER_IDS)[number];
export const LINK_SOURCES = ['threads', 'facebook', 'banbe'] as const;
export type LinkSource = (typeof LINK_SOURCES)[number];
/** Nguồn của một Landing_u (document daily: landing_u_<nguồn>, có từ bản 09/12). */
export const LANDING_SRC_IDS = [...LINK_SOURCES, 'direct', 'unknown'] as const;
export type LandingSrcId = (typeof LANDING_SRC_IDS)[number];

/** n = lượt, s = giây, u = 1 nếu là lần ĐẦU trên máy này (để đếm người khi không có mã). */
export interface AreaDelta { n: number; s: number; u: 0 | 1 }
export interface TallyBucket {
  t: string;                                // ISO, lúc mở bucket theo đồng hồ máy người chơi (server tự chỉnh lệch)
  steps: StepId[];
  sec: number;                              // giây chơi thật
  nd: 0 | 1;                                // 1 = lần đầu có giờ chơi trong ngày trên máy này
  areas: Record<string, AreaDelta>;
}
/** Nguồn chạm đầu: 3 link theo dõi + vào thẳng. Server chỉ ghi nếu người đó chưa có `src`. */
export const SRC_IDS = ['threads', 'facebook', 'banbe', 'direct'] as const;
export type SrcId = (typeof SRC_IDS)[number];
export const isSrcId = (v: unknown): v is SrcId => typeof v === 'string' && (SRC_IDS as readonly string[]).includes(v);

export interface Tally {
  who: Who;
  tmp: string;                              // UUID tạm của lần chơi, mất khi đóng tab
  sent_at: string;                          // ISO lúc gửi
  buckets: TallyBucket[];
  src?: SrcId;                              // nguồn chạm đầu (sessionStorage 'vku.src'); giá trị lạ bị bỏ
}

export const TALLY_LIMITS = { maxBuckets: 8, maxSecPerBucket: 6 * 3600, maxCount: 2000 } as const;

// ---------- kỳ đo & ngày theo giờ Việt Nam ----------
export const MEASURE_PERIOD = { start: '2026-12-06', end: '2026-12-15' } as const;
const VN_OFFSET_MS = 7 * 3600_000;
export const vnDay = (ms: number): string => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);
export const inPeriod = (day: string): boolean => day >= MEASURE_PERIOD.start && day <= MEASURE_PERIOD.end;

/** Giờ thật của một mốc trên máy người chơi = giờ server − khoảng đã trôi theo đồng hồ máy. Kẹp trong 72 giờ gần nhất. */
export function correctedMs(t: string, sentAt: string, serverNow: number): number {
  const age = Date.parse(sentAt) - Date.parse(t);
  if (!Number.isFinite(age) || age < 0) return serverNow;
  return serverNow - Math.min(age, 72 * 3600_000);
}

// ---------- kiểm tra ----------
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STEP_SET = new Set<string>(STEP_IDS);
const num = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.round(v * 10) / 10, max) : 0);
const bit = (v: unknown): 0 | 1 => (v === 1 ? 1 : 0);

/** Sai khung → null. Mã lạ (bước, khu vực) bị bỏ lặng lẽ; bước chỉ server được ghi cũng bị bỏ. */
export function validateTally(raw: unknown): Tally | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.who !== 'account' && r.who !== 'guest') return null;
  if (typeof r.tmp !== 'string' || !UUID_RE.test(r.tmp)) return null;
  if (typeof r.sent_at !== 'string' || Number.isNaN(Date.parse(r.sent_at))) return null;
  if (!Array.isArray(r.buckets) || r.buckets.length > TALLY_LIMITS.maxBuckets) return null;
  const buckets: TallyBucket[] = [];
  for (const b of r.buckets as unknown[]) {
    if (!b || typeof b !== 'object') return null;
    const o = b as Record<string, unknown>;
    if (typeof o.t !== 'string' || Number.isNaN(Date.parse(o.t))) return null;
    const steps = [...new Set((Array.isArray(o.steps) ? o.steps : []).filter((s): s is StepId => typeof s === 'string' && STEP_SET.has(s) && !SERVER_ONLY_STEPS.has(s)))];
    const areas: Record<string, AreaDelta> = {};
    if (o.areas && typeof o.areas === 'object') for (const [code, d] of Object.entries(o.areas as Record<string, unknown>)) {
      if (!AREA_CODES.has(code) || !d || typeof d !== 'object') continue;
      const v = d as Record<string, unknown>;
      areas[code] = { n: Math.round(num(v.n, TALLY_LIMITS.maxCount)), s: num(v.s, TALLY_LIMITS.maxSecPerBucket), u: bit(v.u) };
    }
    buckets.push({ t: o.t, steps, sec: num(o.sec, TALLY_LIMITS.maxSecPerBucket), nd: bit(o.nd), areas });
  }
  return { who: r.who, tmp: r.tmp.toLowerCase(), sent_at: r.sent_at, buckets, ...(isSrcId(r.src) ? { src: r.src } : {}) };
}

// ---------- kết quả /api/stats (Apps Script đọc) ----------
/** null = để trống ô (ngày chưa tới, hoặc mẫu số bằng 0). */
export type Cell = number | null;
export interface StatsDay {
  date: string;                             // YYYY-MM-DD
  /**
   * 16 số đầu theo đúng thứ tự cột B..Q của tab "Dữ liệu tự động" (cũ), 7 số sau nối thêm ở cột R..X.
   * `enter` = người VÀO GAME (kể cả khách) = cột J "Sign up" của Daily_Log.
   */
  values: [
    link: Cell, landing: Cell, enter: Cell, page1: Cell, page2: Cell, page3: Cell, page4: Cell, minutes: Cell, price: Cell, pay: Cell, contact: Cell, surveyEnd: Cell, surveyExit: Cell, threads: Cell, story: Cell, banbe: Cell,
    signupN: Cell, ctaN: Cell, ctaU: Cell, consentU: Cell, guestStartU: Cell, landingD: Cell, checkouts: Cell,
  ];
}
export const STATS_DAY_VALUES = 23;
/** views dùng chung cho 5 gói (KHÔNG cộng); clicks = lượt CHỌN gói; checkouts = lượt bấm ô thanh toán; checkout_share = checkouts / Σ checkouts 5 gói. */
export interface StatsPack {
  id: string; views: Cell; seconds: null; payers: Cell; payers_contact: Cell; clicks: Cell;   // cột D..H
  checkouts: Cell; checkout_share: Cell;                                                      // cột I..J
}
export interface StatsArea { area: string; code: string; label: string; clicks: number; people: number; seconds: number }   // cột A..F
export interface StatsSources { threads: number; facebook: number; banbe: number; direct: number }
/** Bảng "Số liệu bổ sung". Dòng là object (không phải mảng lồng mảng) vì phản hồi được cache trong Firestore. */
export interface StatsExtra { columns: string[]; rows: { cells: (string | number)[] }[] }
export interface StatsResponse {
  ok: true; environment: 'test' | 'production'; generated_at: string; days: StatsDay[]; packs: StatsPack[]; areas: StatsArea[];
  /** Số người (đã vào game trong kỳ) từng mở bảng giá — mẫu số thật của `packs[].views`. */
  viewers: number;
  extra: StatsExtra;
  /** Người vào game trong kỳ theo nguồn chạm đầu. Thiếu `src` (dữ liệu/ bản cũ) tính vào `direct`. */
  sources: StatsSources;
}
