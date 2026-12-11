/**
 * GDD Trang 1 v0.4 §6 — logic thuần của bước `follow`: một NPC dẫn người chơi theo tuyến nhiều điểm tới cửa lớp.
 * Không đụng DOM/Three: nhận vị trí hai bên mỗi khung hình, trả về LỆNH (đi tới đâu, đứng đợi, chạy đi đón, nói câu nào, mở cửa)
 * để dayController thực thi bằng dayScene. Nhờ vậy ngưỡng, thời gian và "đúng một lần" test được không cần cảnh 3D.
 *
 * Trạng thái:
 *  - `lead`  : dẫn đường, đi tới điểm kế của tuyến (người chơi cách ≤ wait_dist);
 *  - `wait`  : người chơi cách > wait_dist → dừng, quay nhìn, vẫy tay; tiếp tục khi người chơi vào trong resume_dist
 *              (hai ngưỡng khác nhau để hoạt ảnh ổn định quanh mép vùng);
 *  - `fetch` : người chơi rẽ ra ngoài tuyến (> off_route_dist) liên tục off_route_s giây → chạy tới đón, nói một câu, dẫn tiếp
 *              từ điểm nhập tuyến gần nhất. Hai lần đón cách nhau ≥ remind_gap_s (đứng sát ranh giới không bị lặp).
 *  - nhắc 2 phút: `remind_after_s` giây CHƠI CHỦ ĐỘNG (người gọi chỉ truyền `active: true` khi không menu/thoại/fade/tab ẩn),
 *    đúng một lần ở lúc người chơi nghe được; trùng với câu "rẽ lạc" thì ưu tiên câu 2 phút.
 *  - vượt trước: người chơi đã đi xa hơn Đức trên tuyến thì Đức KHÔNG đứng đợi mà chạy theo.
 *  - cửa: Đức tới trước thì đứng đợi ở ngưỡng cửa; người chơi tới trước → `locked` khi thử vào, Đức chạy tới (`catchup`)
 *    rồi `open` với `caughtUp: true` (người gọi nói đủ lời `arrive_lines` trước khi mở). Mỗi lượt chỉ `open` một lần.
 */

export interface Pt { x: number; z: number }

export interface GuideConfig {
  /** Khoảng dẫn mong muốn (m) khi người chơi theo kịp — thông tin cho dàn cảnh; tốc độ NPC do dayScene quyết. */
  lead_min: number;
  lead_max: number;
  /** Cách xa hơn mức này thì NPC dừng đợi. */
  wait_dist: number;
  /** Đợi cho tới khi người chơi vào trong mức này mới đi tiếp. */
  resume_dist: number;
  /** Cách tuyến hơn mức này = "rẽ ra ngoài hành lang dẫn đường". */
  off_route_dist: number;
  /** Rẽ lạc liên tục chừng này giây mới tính. */
  off_route_s: number;
  /** Giãn cách tối thiểu giữa hai lần quay lại đón (giây chơi chủ động). */
  remind_gap_s: number;
  /** Nghe được thì mới nhắc 2 phút: người chơi trong bán kính này. */
  hear_dist: number;
  /** Người chơi trong bán kính này quanh cửa. */
  door_radius: number;
  /** NPC trong bán kính này quanh điểm đợi cuối tuyến thì coi là đã tới cửa. */
  guide_door_radius: number;
  /** Thử vào cửa: người chơi áp sát cửa trong bán kính này. */
  door_try_dist: number;
  /** Giãn cách giữa hai lần hiện suy nghĩ "cửa khóa". */
  locked_gap_s: number;
  /** Tới điểm tuyến trong bán kính này thì sang điểm kế. */
  arrive_radius: number;
  /** Chạy tới gần người chơi tới mức này thì coi là đã đón xong (đứng ngay cạnh mới nói). */
  fetch_stop: number;
  /** Đang ở trong mức này thì nói ngay được, không cần chạy lại. */
  talk_dist: number;
  /** Người chơi đi xa hơn Đức trên tuyến quá mức này = "chạy vượt". */
  overtake_m: number;
  /** Chốt chặn: đón không được thì sau chừng này giây coi như xong. */
  fetch_timeout_s: number;
  /** Lệnh `move` phát lại mỗi chừng này giây (đường kẹt / hết thời gian thì tự dựng lại). */
  refresh_s: number;
}

export const GUIDE_CONFIG: GuideConfig = {
  lead_min: 3, lead_max: 4, wait_dist: 6, resume_dist: 3,
  off_route_dist: 5, off_route_s: 2, remind_gap_s: 20, hear_dist: 14,
  door_radius: 3, guide_door_radius: 2.2, door_try_dist: 1.9, locked_gap_s: 8,
  arrive_radius: 0.9, fetch_stop: 1.6, talk_dist: 2.6, overtake_m: 1.5, fetch_timeout_s: 8, refresh_s: 0.5,
};

export type GuideMode = 'lead' | 'wait' | 'fetch' | 'catchup' | 'opened';

export type GuideAction =
  | { type: 'move'; to: Pt; pace: 'walk' | 'run' }
  /** Đứng yên; `wave` = quay nhìn người chơi + vẫy tay (chỉ lúc mới dừng chờ). */
  | { type: 'hold'; wave: boolean }
  /** Chạy tới chỗ người chơi (dayScene.approachPlayer). */
  | { type: 'fetch' }
  /** Nói một câu: `lost` = `index` trong lost_lines; `remind` = câu 2 phút. */
  | { type: 'say'; kind: 'lost' | 'remind'; index: number }
  /** Người chơi thử vào khi cửa còn khóa → hiện suy nghĩ. */
  | { type: 'locked' }
  /** Cả hai có mặt tại cửa: mở cửa (đúng một lần). `caughtUp` = người chơi tới trước, Đức phải chạy theo. */
  | { type: 'open'; caughtUp?: boolean };

export interface GuideInput {
  /** Giây trôi qua kể từ khung trước. */
  dt: number;
  /** Đang chơi chủ động (không menu/thoại/fade/tab ẩn). false → không đồng hồ nào chạy, không lệnh nào phát. */
  active: boolean;
  player: Pt;
  guide: Pt;
}

export interface GuideOptions {
  /** Các điểm tuyến theo thứ tự đi; điểm cuối là chỗ Đức đứng đợi ở ngưỡng cửa. */
  route: Pt[];
  /** Tâm vùng cửa. */
  door: Pt;
  /** Số câu `lost_lines`. */
  lostCount: number;
  /** Có câu nhắc 2 phút không. */
  hasRemind: boolean;
  remindAfterS?: number;
  rng?: () => number;
  cfg?: Partial<GuideConfig>;
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

/** Điểm gần nhất trên đường gấp khúc: khoảng cách, tọa độ, và chỉ số đoạn (đoạn i nối pts[i] → pts[i+1]). */
export function nearestOnPolyline(p: Pt, pts: readonly Pt[]): { dist: number; point: Pt; segment: number } {
  if (pts.length === 1) return { dist: dist(p, pts[0]), point: pts[0], segment: 0 };
  let best = { dist: Infinity, point: pts[0], segment: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
    const q = { x: a.x + dx * t, z: a.z + dz * t };
    const d = dist(p, q);
    if (d < best.dist) best = { dist: d, point: q, segment: i };
  }
  return best;
}

/** Chọn một câu ngẫu nhiên, đổi câu nếu trùng lựa chọn ngay trước đó (khi có ≥ 2 câu). */
export function pickLine(count: number, last: number | null, rng: () => number): number {
  if (count <= 1) return 0;
  let i = Math.min(count - 1, Math.floor(rng() * count));
  if (i === last) i = (i + 1 + Math.floor(rng() * (count - 1))) % count;
  return i;
}

/** Quãng đường (m) dọc tuyến tới điểm gần `p` nhất. */
export function progressOnPolyline(p: Pt, pts: readonly Pt[]): number {
  const near = nearestOnPolyline(p, pts);
  let along = 0;
  for (let i = 0; i < near.segment; i++) along += dist(pts[i], pts[i + 1]);
  return along + dist(pts[near.segment], near.point);
}

export interface GuideSnapshot {
  mode: GuideMode;
  leg: number;
  /** Giây chơi chủ động đã tính từ lúc trả điều khiển. */
  activeS: number;
  remindDone: boolean;
  lastLost: number | null;
  opened: boolean;
}

export function createGuideRunner(opts: GuideOptions) {
  const cfg: GuideConfig = { ...GUIDE_CONFIG, ...opts.cfg };
  const rng = opts.rng ?? Math.random;
  const route = opts.route;
  const last = route.length - 1;
  const remindAfter = opts.remindAfterS ?? 120;

  let mode: GuideMode = 'lead';
  let leg = 0;                       // điểm tuyến NPC đang đi tới
  let entry: Pt | null = null;       // điểm nhập tuyến sau khi đón người chơi
  let activeS = 0;
  let offS = 0;
  let sinceLost = Infinity;          // giây chơi chủ động kể từ lần đón/nhắc cuối
  let sinceLocked = Infinity;
  let fetchS = 0;
  let refresh = 0;
  let remindDone = !opts.hasRemind;
  let lastLost: number | null = null;
  let opened = false;
  let waving = false;
  /** Câu 2 phút đang chờ nói (Đức còn phải chạy lại gần). */
  let pendingRemind = false;

  const guideAtDoor = (g: Pt) => leg > last || dist(g, route[last]) <= cfg.guide_door_radius;

  function tick(inp: GuideInput): GuideAction[] {
    if (opened || !inp.active || inp.dt <= 0) return [];
    const out: GuideAction[] = [];
    const { player: p, guide: g } = inp;
    const dt = Math.min(inp.dt, 0.25);       // khung hình treo không làm nhảy cóc đồng hồ
    activeS += dt; sinceLost += dt; sinceLocked += dt; refresh += dt;
    const d = dist(p, g);

    // ---- cửa: cả hai có mặt → mở (một lần); người chơi tới trước thử vào → suy nghĩ ----
    const playerAtDoor = dist(p, opts.door) <= cfg.door_radius;
    if (playerAtDoor && mode !== 'catchup' && guideAtDoor(g)) { opened = true; mode = 'opened'; out.push({ type: 'open' }); return out; }
    if (dist(p, opts.door) <= cfg.door_try_dist && sinceLocked >= cfg.locked_gap_s) { sinceLocked = 0; out.push({ type: 'locked' }); }

    // ---- người chơi tới cửa trước: chạy theo cho tới khi đứng cạnh, rồi mới mở ----
    if (playerAtDoor) {
      if (mode !== 'catchup') { mode = 'catchup'; fetchS = 0; waving = false; out.push({ type: 'fetch' }); return out; }
      fetchS += dt;
      if (d <= cfg.fetch_stop || fetchS >= cfg.fetch_timeout_s) { opened = true; mode = 'opened'; out.push({ type: 'open', caughtUp: true }); }
      return out;
    }
    if (mode === 'catchup') { mode = 'lead'; refresh = cfg.refresh_s; }

    // ---- nhắc 2 phút: đúng một lần, khi người chơi nghe được ----
    let remindNow = false;
    if (!remindDone && activeS >= remindAfter && d <= cfg.hear_dist) {
      remindDone = true; sinceLost = 0;
      if (d <= cfg.talk_dist) { remindNow = true; out.push({ type: 'say', kind: 'remind', index: 0 }); }
      else { pendingRemind = true; if (mode !== 'fetch') { mode = 'fetch'; fetchS = 0; waving = false; out.push({ type: 'fetch' }); return out; } }
    }

    // ---- đếm thời gian rẽ lạc ----
    const off = nearestOnPolyline(p, route).dist > cfg.off_route_dist;
    offS = off ? offS + dt : 0;

    if (mode === 'fetch') {
      fetchS += dt;
      if (d <= cfg.fetch_stop || fetchS >= cfg.fetch_timeout_s) {
        if (pendingRemind) { pendingRemind = false; out.push({ type: 'say', kind: 'remind', index: 0 }); }
        else if (!remindNow && opts.lostCount > 0) {
          lastLost = pickLine(opts.lostCount, lastLost, rng);
          out.push({ type: 'say', kind: 'lost', index: lastLost });
        }
        sinceLost = 0; offS = 0;
        // dẫn tiếp từ điểm nhập tuyến gần nhất: đi tới điểm kế phía trước điểm đó
        const near = nearestOnPolyline(p, route);
        entry = near.point;
        leg = Math.min(last, near.segment + 1);
        mode = 'lead'; waving = false; refresh = cfg.refresh_s;
      }
      return out;
    }

    // chạy vượt: đã đi xa hơn Đức trên tuyến → Đức đuổi theo thay vì đứng đợi
    const ahead = !off && progressOnPolyline(p, route) > progressOnPolyline(g, route) + cfg.overtake_m;

    if (mode === 'wait') {
      if (d < cfg.resume_dist || ahead) { mode = 'lead'; waving = false; refresh = cfg.refresh_s; }
      else if (offS >= cfg.off_route_s && sinceLost >= cfg.remind_gap_s) { mode = 'fetch'; fetchS = 0; waving = false; out.push({ type: 'fetch' }); return out; }
      else { if (!waving) { waving = true; out.push({ type: 'hold', wave: true }); } return out; }
    } else if (d > cfg.wait_dist && !ahead) {
      mode = 'wait'; waving = true; out.push({ type: 'hold', wave: true }); return out;
    }

    // ---- dẫn đường ----
    if (leg > last || (leg === last && !entry && dist(g, route[last]) <= cfg.arrive_radius)) {
      leg = last + 1;
      if (refresh >= cfg.refresh_s) { refresh = 0; out.push({ type: 'hold', wave: false }); }
      return out;
    }
    const aim = entry ?? route[leg];
    if (dist(g, aim) <= cfg.arrive_radius) {
      if (entry) entry = null; else leg++;
      refresh = cfg.refresh_s;
      return out.concat(leg > last ? [{ type: 'hold', wave: false }] : []);
    }
    if (refresh >= cfg.refresh_s) { refresh = 0; out.push({ type: 'move', to: aim, pace: ahead ? 'run' : 'walk' }); }
    return out;
  }

  return {
    tick,
    mode: () => mode,
    opened: () => opened,
    snapshot: (): GuideSnapshot => ({ mode, leg, activeS, remindDone, lastLost, opened }),
    /** Dùng khi tải lại: khôi phục điểm tuyến (không khôi phục đồng hồ — chơi lại đoạn dẫn từ đầu). */
    setLeg: (i: number) => { leg = Math.max(0, Math.min(last + 1, i)); entry = null; },
  };
}

export type GuideRunner = ReturnType<typeof createGuideRunner>;

export const ESCORT_CONFIG = {
  /** Khoảng dẫn trước người chơi, đo dọc tuyến (m). */
  lead: 4,
  slack: 0.6,
  /** Người dẫn đi trước quá mức này (người chơi quay lại) thì lui về cho đúng khoảng dẫn. */
  max_gap: 9,
  /** Người chơi bám sát hơn mức này thì người dẫn chạy. */
  run_gap: 2.5,
  /** Lệch tuyến quá mức này thì quay về tuyến. */
  off_route: 2,
};

export interface EscortMove { to: Pt; run: boolean; /** Người chơi đã vượt người dẫn: cần chạy nhanh hơn. */ overtaken: boolean }

/**
 * Trang 3 (Quân dẫn đường): luôn giữ một khoảng trước người chơi trên tuyến tới đích, dù người chơi rẽ ngang, chạy vượt
 * hay quay lại. Đi lần lượt qua từng mốc của tuyến (cổng, lối hẹp). null = đứng chờ.
 */
export function escortMove(path: readonly Pt[], guide: Pt, player: Pt): EscortMove | null {
  if (path.length < 2) return null;
  const marks = [0];
  for (let i = 1; i < path.length; i++) marks.push(marks[i - 1] + dist(path[i - 1], path[i]));
  const end = marks[marks.length - 1];
  const at = progressOnPolyline(guide, path), playerAt = progressOnPolyline(player, path);
  const want = Math.min(end, playerAt + ESCORT_CONFIG.lead);
  const gap = at - playerAt;
  const forward = want - at > ESCORT_CONFIG.slack;
  const back = gap > ESCORT_CONFIG.max_gap;
  const strayed = nearestOnPolyline(guide, path).dist > ESCORT_CONFIG.off_route;
  if (!forward && !back && !strayed) return null;
  const goal = forward || back ? want : at;
  const pointAt = (along: number): Pt => {
    let i = 1;
    while (i < path.length - 1 && marks[i] < along) i++;
    const span = marks[i] - marks[i - 1];
    const t = span === 0 ? 0 : Math.max(0, Math.min(1, (along - marks[i - 1]) / span));
    return { x: path[i - 1].x + (path[i].x - path[i - 1].x) * t, z: path[i - 1].z + (path[i].z - path[i - 1].z) * t };
  };
  // mốc có người chơi đứng ngay trên đó thì bỏ qua, nếu không người dẫn coi như tới nơi và kẹt tại chỗ
  const open = (m: number, i: number) => m > Math.min(at, goal) && m < Math.max(at, goal) && Math.abs(m - at) > 0.45 && dist(path[i], player) > 1;
  const between = goal > at ? marks.findIndex(open) : marks.reduce((found, m, i) => (open(m, i) ? i : found), -1);
  return { to: between >= 0 ? path[between] : pointAt(goal), run: !back && gap < ESCORT_CONFIG.run_gap, overtaken: gap < 0 };
}
