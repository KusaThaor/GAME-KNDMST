/**
 * Đá cầu — Trang 1 bước 3 · K5 canh nhịp (GDD `02` §2.4.1).
 * Cầu bay tới, vòng quanh điểm rơi thu nhỏ dần; bấm Space/click khi vòng trùng vòng đích.
 * Thắng: 10 lượt chuyền liên tiếp không hụt · Thua: hụt 3 lần. Dù thắng hay thua, lượt cuối Đức đá hụt,
 * cầu bay vào bụi cây (kịch bản Trang 1 bước 3) — trò diễn cảnh đó rồi mới báo kết quả.
 */
import { VAULT_NPCS } from '../../../config/minigameVault';
import { createHiDpiCanvas, createStageBox, MG_INK, MG_RED, mgFont } from '../shared/canvasStage';
import { createMinigameLoop } from '../shared/loopLifecycle';
import type { MinigameModule, MinigameResult } from '../types';

export const FOOTBAG = {
  perfectMs: 80,
  goodMs: 160,
  /** Bấm sớm hơn mức này so với điểm rơi thì bỏ qua (chưa tính là hụt). */
  earlyIgnoreMs: 480,
  winStreak: 10,
  maxMisses: 3,
  /** Khoảng cách giữa hai lượt: 1,4 giây → 0,9 giây theo chuỗi chuyền. */
  gapStartMs: 1400,
  gapEndMs: 900,
  leadInMs: 1500,
  /** Cảnh Đức đá hụt, cầu bay vào bụi cây. */
  outroMs: 1300,
} as const;

export interface FootbagConfig {
  perfectMs: number;
  goodMs: number;
  earlyIgnoreMs: number;
  winStreak: number;
  maxMisses: number;
  gapStartMs: number;
  gapEndMs: number;
  leadInMs: number;
  outroMs: number;
}

export function footbagConfigFor(difficulty?: string | null): FootbagConfig {
  if (difficulty === 'easy') {
    return { ...FOOTBAG, perfectMs: 110, goodMs: 210, winStreak: 7, maxMisses: 4, gapStartMs: 1600, gapEndMs: 1150 };
  }
  if (difficulty === 'hard') {
    return { ...FOOTBAG, perfectMs: 60, goodMs: 120, winStreak: 14, maxMisses: 2, gapStartMs: 1200, gapEndMs: 700 };
  }
  return { ...FOOTBAG };
}

export type Judge = 'perfect' | 'good' | 'miss';

/** Luật thuần (thời gian tính bằng ms của đồng hồ trò, đã trừ lúc tạm dừng). */
export class FootbagLogic {
  streak = 0;
  best = 0;
  misses = 0;
  passes = 0;
  state: 'playing' | 'win' | 'lose' = 'playing';
  /** Lúc cầu chạm điểm rơi của lượt hiện tại. */
  target: number;
  /** Lúc người chơi chuyền lượt trước (đầu chu kỳ bay đi – bay về). */
  prevTarget: number;
  last: { judge: Judge; at: number } | null = null;
  readonly cfg: FootbagConfig;

  constructor(start = 0, cfg: FootbagConfig = FOOTBAG) {
    this.cfg = cfg;
    this.target = start + this.cfg.leadInMs;
    this.prevTarget = this.target - this.gap();
  }

  gap() {
    const k = Math.min(this.streak, this.cfg.winStreak - 1) / Math.max(1, this.cfg.winStreak - 1);
    return this.cfg.gapStartMs + (this.cfg.gapEndMs - this.cfg.gapStartMs) * k;
  }

  static judge(deltaMs: number, cfg: Pick<FootbagConfig, 'perfectMs' | 'goodMs'> = FOOTBAG): Judge {
    const d = Math.abs(deltaMs);
    return d <= cfg.perfectMs ? 'perfect' : d <= cfg.goodMs ? 'good' : 'miss';
  }

  press(t: number): Judge | null {
    if (this.state !== 'playing' || t < this.target - this.cfg.earlyIgnoreMs) return null;
    const j = FootbagLogic.judge(t - this.target, this.cfg);
    this.resolve(j, t);
    return j;
  }

  /** Gọi mỗi khung hình: cầu rơi quá cửa sổ mà chưa bấm = hụt. */
  update(t: number): Judge | null {
    if (this.state !== 'playing' || t <= this.target + this.cfg.goodMs) return null;
    this.resolve('miss', t);
    return 'miss';
  }

  private resolve(judge: Judge, at: number) {
    this.last = { judge, at };
    if (judge === 'miss') {
      this.misses++;
      this.streak = 0;
      if (this.misses >= this.cfg.maxMisses) this.state = 'lose';
    } else {
      this.streak++;
      this.passes++;
      this.best = Math.max(this.best, this.streak);
      if (this.streak >= this.cfg.winStreak) this.state = 'win';
    }
    this.prevTarget = this.target;
    this.target += this.gap();
  }

  result(): MinigameResult { return { result: this.state === 'win' ? 'win' : 'lose', score: this.best }; }
}

const W = 480, H = 280;
const ME = { x: 120, y: 214 }, DUC = { x: 380, y: 170 }, BUSH = { x: 40, y: 70 };
const RING = 16;
const JUDGE_TEXT: Record<Judge, string> = { perfect: 'Hoàn hảo', good: 'Được', miss: 'Hụt' };

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const arc = (from: { x: number; y: number }, to: { x: number; y: number }, k: number, h: number) =>
  ({ x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k) - Math.sin(Math.PI * k) * h });

export default {
  id: 'mg_footbag',
  title: 'Đá cầu',
  kind: 'K5',
  rules: { lines: [
    'Quả cầu bay tới, vòng quanh điểm rơi thu nhỏ dần.',
    'Bấm Space hoặc click khi vòng trùng vòng đích.',
    'Chuyền 10 lượt liên tiếp là thắng; hụt 3 lần là thua.',
  ], touch_lines: [
    'Quả cầu bay tới, vòng quanh điểm rơi thu nhỏ dần.',
    'Chạm vào màn hình khi vòng trùng vòng đích.',
    'Chuyền 10 lượt liên tiếp là thắng; hụt 3 lần là thua.',
  ] },
  mount(el, ctx) {
    const cfg = footbagConfigFor(ctx.difficulty);
    const npcMeta = VAULT_NPCS.find((n) => n.id === ctx.opponentId);
    const oppName = npcMeta ? npcMeta.name.split(' ')[0] : 'Đức';
    const diffLabel = ctx.difficulty === 'easy' ? 'Dễ' : ctx.difficulty === 'hard' ? 'Khó' : ctx.difficulty === 'normal' ? 'Thường' : null;
    const box = createStageBox(el);
    const { ctx: g } = createHiDpiCanvas(box, { width: W, height: H, testId: 'mg-footbag', cursor: 'pointer' });
    const logic = new FootbagLogic(0, cfg);
    let done = false, endAt = 0;

    const draw = () => {
      g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#d6c7a4'; g.fillRect(0, 190, W, H - 190);
      g.fillStyle = '#5f9a4a';
      for (const [dx, dy, r] of [[0, 0, 30], [28, 6, 24], [-24, 10, 22]]) { g.beginPath(); g.arc(BUSH.x + dx, BUSH.y + dy, r, 0, Math.PI * 2); g.fill(); }
      // hai người
      for (const [p, name] of [[ME, ''], [DUC, oppName]] as const) {
        g.fillStyle = '#fff7e2'; g.strokeStyle = MG_INK; g.lineWidth = 2;
        g.beginPath(); g.arc(p.x, p.y - 46, 12, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(p.x, p.y - 34); g.lineTo(p.x, p.y - 8); g.lineTo(p.x - 10, p.y + 10); g.moveTo(p.x, p.y - 8); g.lineTo(p.x + 10, p.y + 10); g.stroke();
        if (name) { g.fillStyle = MG_INK; g.font = mgFont(14, 700); g.textAlign = 'center'; g.fillText(name, p.x, p.y + 28); }
      }
      const tt = loop.now();
      const land = { x: ME.x + 18, y: ME.y + 4 };
      // vòng đích + vòng thu nhỏ
      if (!done) {
        g.strokeStyle = MG_INK; g.lineWidth = 3; g.setLineDash([5, 4]);
        g.beginPath(); g.arc(land.x, land.y, RING, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
        const left = logic.target - tt;
        const span = (logic.target - logic.prevTarget) / 2;
        if (left < span) {
          g.strokeStyle = Math.abs(left) <= cfg.goodMs ? '#2f8f3a' : '#c58a1a';
          g.beginPath(); g.arc(land.x, land.y, Math.max(2, RING + left * 0.12), 0, Math.PI * 2); g.stroke();
        }
      }
      // quả cầu: nửa đầu chu kỳ bay sang NPC, nửa sau bay về điểm rơi; hết ván thì NPC đá vào bụi cây
      let ball: { x: number; y: number };
      if (done) {
        ball = arc(DUC, BUSH, Math.min(1, (tt - (endAt - cfg.outroMs)) / (cfg.outroMs * 0.7)), 90);
      } else {
        const k = (tt - logic.prevTarget) / (logic.target - logic.prevTarget);
        ball = k < 0.5 ? arc(land, DUC, Math.max(0, k * 2), 110) : arc(DUC, land, Math.min(1.2, (k - 0.5) * 2), 110);
      }
      g.fillStyle = MG_RED; g.strokeStyle = MG_INK; g.lineWidth = 2;
      g.beginPath(); g.arc(ball.x, ball.y, 6, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(ball.x - 6, ball.y - 4); g.lineTo(ball.x, ball.y - 18); g.lineTo(ball.x + 6, ball.y - 4); g.stroke();
      // bảng số
      g.fillStyle = MG_INK; g.textAlign = 'left'; g.font = mgFont(16);
      g.fillText(`Chuyền liên tiếp: ${logic.streak}/${cfg.winStreak}`, 14, 24);
      if (diffLabel) {
        g.textAlign = 'center'; g.font = mgFont(13, 700);
        g.fillText(`Mức: ${diffLabel}`, W / 2, 24);
      }
      g.textAlign = 'right'; g.font = mgFont(16);
      g.fillText(`Hụt: ${logic.misses}/${cfg.maxMisses}`, W - 14, 24);
      if (logic.last && tt - logic.last.at < 600) {
        g.textAlign = 'center'; g.font = mgFont(22);
        g.fillStyle = logic.last.judge === 'miss' ? MG_RED : '#2f8f3a';
        g.fillText(JUDGE_TEXT[logic.last.judge], W / 2, 70);
      }
    };

    const loop = createMinigameLoop({
      onFinish: ctx.onFinish,
      onTick(_dt, t) {
        if (done) return;
        logic.update(t);
        if (logic.state !== 'playing') {
          done = true;
          endAt = t + cfg.outroMs;
          loop.startOutro(cfg.outroMs, () => logic.result());
        }
      },
      onDraw: draw,
      onDispose: () => box.remove(),
    });

    const hit = () => { if (!loop.paused && !done) logic.press(loop.now()); };
    loop.on(window, 'keydown', e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); hit(); } });
    // Cả bàn chơi chứ không riêng khung vẽ: luật trên cảm ứng ghi "Chạm vào màn hình" (nút ?, Bỏ qua, Menu nằm ngoài `el`).
    loop.on(el, 'pointerdown', e => { if (e.button === 0) { e.preventDefault(); hit(); } });

    return loop.instance;
  },
} satisfies MinigameModule;
