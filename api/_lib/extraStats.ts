/**
 * Bảng "Số liệu bổ sung" (từ 09/12): theo ngày + cả kỳ, cùng nằm trong phản hồi /api/stats. THUẦN, chỉ số.
 *
 * Nhận thông báo / giới thiệu lấy từ `answers` của phiếu đã lưu (gồm cả phiếu trước 09/12), bỏ phiếu nội bộ và ngoài kỳ.
 * Một người một lần: gộp theo `aid` (người đồng ý nghiên cứu) → tính vào ngày gửi ĐẦU, lấy đáp án MỚI NHẤT.
 * Phiếu ẩn danh không có mã nên mỗi phiếu là một người.
 */
import { LANDING_SRC_IDS, vnDay, type StatsArea, type StatsExtra } from '../../shared/metrics.js';
import type { DailyDoc, FeedbackDoc, PersonDoc } from './store.js';

const NOTIFY = ['yes', 'maybe', 'no'] as const;
const NOTIFY_LABEL = { yes: 'Có', maybe: 'Có thể', no: 'Không' } as const;
const SRC_LABEL = { threads: 'Threads', facebook: 'Facebook', banbe: 'Bạn bè', direct: 'Direct', unknown: 'Không rõ' } as const;
const FLAGS = [
  ['landing_u_robot', 'landing.src.robot', 'Landing_u nghi robot (vẫn tính)'],
  ['landing_u_nostore', 'landing.src.nostore', 'Landing_u không lưu được cờ (vẫn tính)'],
  ['click_robot', 'link.robot', 'Robot/xem trước vào link (không tính)'],
  ['click_error', 'link.error', 'Lỗi ghi lượt bấm'],
] as const;

export const EXTRA_COLUMNS: string[] = [
  'Ngày', 'KPI hứng thú (chọn Có)',
  ...NOTIFY.map((v) => `Cuối game: ${NOTIFY_LABEL[v]}`), ...NOTIFY.map((v) => `Thoát giữa chừng: ${NOTIFY_LABEL[v]}`),
  'Người để lại Email/Zalo', 'Giới thiệu: số người trả lời', 'Giới thiệu 9–10', 'Giới thiệu 7–8', 'Giới thiệu 1–6', 'NPS (thang 1–10)',
  ...LANDING_SRC_IDS.map((s) => `Landing_u: ${SRC_LABEL[s]}`), ...FLAGS.map(([, , label]) => label),
  ...NOTIFY.map((v) => `Sau Trang 1: ${NOTIFY_LABEL[v]}`),            // thêm 11/12, để CUỐI cho cột cũ không xê dịch
];

interface Answer { day: string; value: unknown }

/** Mỗi người một đáp án cho câu `q` (trong các phiếu `docs` đã xếp theo thời gian). */
function perPerson(docs: readonly FeedbackDoc[], q: string): Answer[] {
  const out = new Map<string | number, Answer>();
  docs.forEach((d, i) => {
    const value = d.answers?.[q];
    if (value === undefined) return;
    const key = d.aid ?? i;
    out.set(key, { day: out.get(key)?.day ?? vnDay(d.created_ms), value });
  });
  return [...out.values()];
}

export function buildExtra(people: readonly PersonDoc[], daily: Record<string, DailyDoc>, feedback: readonly FeedbackDoc[], days: readonly string[], today: string): { extra: StatsExtra; areas: StatsArea[] } {
  const docs = feedback.filter((d) => !d.internal && days.includes(vnDay(d.created_ms))).sort((a, b) => a.created_ms - b.created_ms);
  // Phiếu ẩn danh gửi kèm đáp án sau Trang 1 là người đã đếm ở phiếu 'page1' → không đếm lại ở KPI chung.
  const all = perPerson(docs.filter((d) => !(d.carried && !d.aid)), 'notify');
  const end = perPerson(docs.filter((d) => d.placement === 'demo_end'), 'notify');
  const exit = perPerson(docs.filter((d) => d.placement === 'exit'), 'notify');
  const page1 = perPerson(docs.filter((d) => d.placement === 'page1'), 'notify');
  const recommend = perPerson(docs, 'recommend');

  /** Các ô sau cột "Ngày" cho một tập ngày. */
  const cells = (set: readonly string[]): (string | number)[] => {
    const inSet = (a: Answer) => set.includes(a.day);
    const count = (list: Answer[], v: string) => list.filter((a) => inSet(a) && a.value === v).length;
    const scores = recommend.filter(inSet).map((a) => Number(a.value));
    const hi = scores.filter((n) => n >= 9).length, low = scores.filter((n) => n <= 6).length;
    const sum = (k: keyof DailyDoc) => set.reduce((a, d) => a + (daily[d]?.[k] ?? 0), 0);
    return [
      count(all, 'yes'),
      ...NOTIFY.map((v) => count(end, v)), ...NOTIFY.map((v) => count(exit, v)),
      people.filter((p) => !p.internal && !!p.first.contact && set.includes(p.first.contact)).length,
      scores.length, hi, scores.length - hi - low, low, scores.length ? Math.round((hi - low) / scores.length * 100) : '',
      ...LANDING_SRC_IDS.map((s) => sum(`landing_u_${s}`)), ...FLAGS.map(([k]) => sum(k)),
      ...NOTIFY.map((v) => count(page1, v)),
    ];
  };
  const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const rows = days.map((d) => ({ cells: [dmy(d), ...(d > today ? EXTRA_COLUMNS.slice(1).map(() => '') : cells([d]))] }));
  const total = cells(days);
  rows.push({ cells: ['Cả kỳ', ...total] });

  // Tổng cả kỳ cũng nối vào CUỐI tab "Dữ liệu khu vực" để thấy được ngay, kể cả khi Sheet còn script cũ.
  const t = (column: string): number => Number(total[EXTRA_COLUMNS.indexOf(column) - 1]) || 0;
  const row = (area: string, code: string, label: string, n: number): StatsArea => ({ area, code, label, clicks: n, people: n, seconds: 0 });
  const NOTIFY_AREA = 'Nhận thông báo (cả kỳ)', NPS_AREA = 'Giới thiệu bạn bè (cả kỳ)', SRC_AREA = 'Landing theo nguồn (từ 09/12)';
  const areas: StatsArea[] = [
    row(NOTIFY_AREA, 'notify.kpi_yes', 'KPI hứng thú: người chọn Có', t('KPI hứng thú (chọn Có)')),
    ...NOTIFY.map((v) => row(NOTIFY_AREA, `notify.page1.${v}`, `Sau Trang 1: ${NOTIFY_LABEL[v]}`, t(`Sau Trang 1: ${NOTIFY_LABEL[v]}`))),
    ...NOTIFY.map((v) => row(NOTIFY_AREA, `notify.end.${v}`, `Cuối game: ${NOTIFY_LABEL[v]}`, t(`Cuối game: ${NOTIFY_LABEL[v]}`))),
    ...NOTIFY.map((v) => row(NOTIFY_AREA, `notify.exit.${v}`, `Thoát giữa chừng: ${NOTIFY_LABEL[v]}`, t(`Thoát giữa chừng: ${NOTIFY_LABEL[v]}`))),
    row(NPS_AREA, 'nps.answers', 'Số người trả lời', t('Giới thiệu: số người trả lời')),
    row(NPS_AREA, 'nps.promoters', 'Chấm 9–10', t('Giới thiệu 9–10')),
    row(NPS_AREA, 'nps.passives', 'Chấm 7–8', t('Giới thiệu 7–8')),
    row(NPS_AREA, 'nps.detractors', 'Chấm 1–6', t('Giới thiệu 1–6')),
    row(NPS_AREA, 'nps.score', 'NPS (thang 1–10)', t('NPS (thang 1–10)')),
    ...LANDING_SRC_IDS.map((s) => row(SRC_AREA, `landing.src.${s}`, `Landing_u: ${SRC_LABEL[s]}`, t(`Landing_u: ${SRC_LABEL[s]}`))),
    ...FLAGS.map(([, code, label]) => row(SRC_AREA, code, label, t(label))),
  ];
  return { extra: { columns: EXTRA_COLUMNS, rows }, areas };
}
