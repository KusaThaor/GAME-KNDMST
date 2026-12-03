/**
 * Ô ăn quan — Minigame dân gian đấu trí với NPC theo 3 mức độ khó (Hub 2026).
 * Bàn 12 ô vòng tròn: 0..4 là 5 ô dân Player, 5 là Quan phải, 6..10 là 5 ô dân NPC, 11 là Quan trái.
 */
import { VAULT_NPCS } from '../../../config/minigameVault';
import { createHiDpiCanvas, createStageBox, isPhoneLandscape, MG_INK, MG_RED, mgFont } from '../shared/canvasStage';
import { createMinigameLoop } from '../shared/loopLifecycle';
import { pickNearest, touchReach } from '../shared/pointerDrag';
import type { MinigameModule, MinigameResult } from '../types';

export type OanQuanDifficulty = 'easy' | 'normal' | 'hard';
export type OanQuanDir = 1 | -1;

export interface OanQuanMove {
  cell: number;
  dir: OanQuanDir;
}

const TOTAL_CELLS = 12;
const QUAN_RIGHT = 5;
const QUAN_LEFT = 11;
const isQuan = (idx: number) => idx === QUAN_RIGHT || idx === QUAN_LEFT;
const stepCell = (idx: number, dir: OanQuanDir) => (idx + dir + TOTAL_CELLS) % TOTAL_CELLS;

export class OanQuanLogic {
  board: number[];
  scores: { player: number; npc: number };
  turn: 'player' | 'npc';
  state: 'playing' | 'win' | 'lose' | 'draw';
  lastNote = 'Chọn 1 ô dân bên bạn rồi chọn hướng rải.';

  constructor(init?: { board?: number[]; scores?: { player: number; npc: number }; turn?: 'player' | 'npc' }) {
    this.board = init?.board ? [...init.board] : [5, 5, 5, 5, 5, 10, 5, 5, 5, 5, 5, 10];
    this.scores = init?.scores ? { ...init.scores } : { player: 0, npc: 0 };
    this.turn = init?.turn ?? 'player';
    this.state = 'playing';
  }

  clone(): OanQuanLogic {
    const c = new OanQuanLogic({ board: this.board, scores: this.scores, turn: this.turn });
    c.state = this.state;
    c.lastNote = this.lastNote;
    return c;
  }

  sideCells(side: 'player' | 'npc'): number[] {
    return side === 'player' ? [0, 1, 2, 3, 4] : [6, 7, 8, 9, 10];
  }

  ensureResupply(side: 'player' | 'npc'): boolean {
    if (this.state !== 'playing') return false;
    const cells = this.sideCells(side);
    if (cells.some((c) => this.board[c] > 0)) return true;
    // Hết dân bên mình: rải lại 5 viên từ điểm (hoặc vay tạm 5 viên nếu chưa đủ)
    this.scores[side] -= 5;
    for (const c of cells) this.board[c] = 1;
    this.lastNote = side === 'player' ? 'Hết quân bên bạn, tự động rải lại 5 dân.' : 'NPC hết quân, tự động rải lại 5 dân.';
    return true;
  }

  legalMoves(side: 'player' | 'npc' = this.turn): OanQuanMove[] {
    if (this.state !== 'playing') return [];
    const cells = this.sideCells(side);
    const out: OanQuanMove[] = [];
    for (const cell of cells) {
      if (this.board[cell] > 0) {
        out.push({ cell, dir: 1 }, { cell, dir: -1 });
      }
    }
    return out;
  }

  applyMove(cell: number, dir: OanQuanDir): { captured: number; ok: boolean } {
    if (this.state !== 'playing') return { captured: 0, ok: false };
    const side = this.turn;
    if (!this.sideCells(side).includes(cell) || this.board[cell] <= 0) return { captured: 0, ok: false };

    let idx = cell;
    let hand = this.board[idx];
    this.board[idx] = 0;

    while (hand > 0) {
      idx = stepCell(idx, dir);
      this.board[idx]++;
      hand--;
      if (hand === 0) {
        const next = stepCell(idx, dir);
        if (!isQuan(next) && this.board[next] > 0) {
          hand = this.board[next];
          this.board[next] = 0;
          idx = next;
        }
      }
    }

    let captured = 0;
    let emptyIdx = stepCell(idx, dir);
    let targetIdx = stepCell(emptyIdx, dir);
    while (this.board[emptyIdx] === 0 && this.board[targetIdx] > 0) {
      captured += this.board[targetIdx];
      this.board[targetIdx] = 0;
      emptyIdx = stepCell(targetIdx, dir);
      targetIdx = stepCell(emptyIdx, dir);
    }

    if (captured > 0) {
      this.scores[side] += captured;
      this.lastNote = side === 'player' ? `Bạn ăn được ${captured} quân!` : `Đối thủ ăn ${captured} quân!`;
    } else {
      this.lastNote = side === 'player' ? 'Lượt đối thủ suy nghĩ...' : 'Tới lượt bạn.';
    }

    if (this.board[QUAN_RIGHT] === 0 && this.board[QUAN_LEFT] === 0) {
      for (const c of this.sideCells('player')) { this.scores.player += this.board[c]; this.board[c] = 0; }
      for (const c of this.sideCells('npc')) { this.scores.npc += this.board[c]; this.board[c] = 0; }
      this.state = this.scores.player > this.scores.npc ? 'win' : this.scores.player < this.scores.npc ? 'lose' : 'draw';
      this.lastNote = this.state === 'win' ? 'Hết 2 ô Quan — Bạn thắng!' : this.state === 'lose' ? 'Hết 2 ô Quan — Bạn thua!' : 'Hết 2 ô Quan — Hòa!';
      return { captured, ok: true };
    }

    this.turn = side === 'player' ? 'npc' : 'player';
    this.ensureResupply(this.turn);
    return { captured, ok: true };
  }

  chooseAiMove(difficulty: OanQuanDifficulty = 'normal', rng = Math.random): OanQuanMove | null {
    this.ensureResupply('npc');
    const moves = this.legalMoves('npc');
    if (moves.length === 0) return null;

    if (difficulty === 'easy') {
      return moves[Math.floor(rng() * moves.length)];
    }

    if (difficulty === 'normal') {
      let bestScore = -Infinity;
      let bestMoves: OanQuanMove[] = [];
      for (const m of moves) {
        const sim = this.clone();
        const { captured } = sim.applyMove(m.cell, m.dir);
        const val = captured * 2 + (sim.state === 'win' ? -20 : sim.state === 'lose' ? 20 : 0);
        if (val > bestScore) { bestScore = val; bestMoves = [m]; }
        else if (val === bestScore) bestMoves.push(m);
      }
      return bestMoves[Math.floor(rng() * bestMoves.length)];
    }

    // Hard: 2-ply minimax (NPC -> Player best response)
    let bestVal = -Infinity;
    let bestMoves: OanQuanMove[] = [];
    for (const m of moves) {
      const sim1 = this.clone();
      sim1.applyMove(m.cell, m.dir);
      let val: number;
      if (sim1.state !== 'playing') {
        val = (sim1.scores.npc - sim1.scores.player) * 10;
      } else {
        const pMoves = sim1.legalMoves('player');
        let worstReply = Infinity;
        for (const pm of pMoves) {
          const sim2 = sim1.clone();
          sim2.applyMove(pm.cell, pm.dir);
          const eval2 = sim2.scores.npc - sim2.scores.player;
          if (eval2 < worstReply) worstReply = eval2;
        }
        val = pMoves.length ? worstReply : (sim1.scores.npc - sim1.scores.player);
      }
      if (val > bestVal) { bestVal = val; bestMoves = [m]; }
      else if (val === bestVal) bestMoves.push(m);
    }
    return bestMoves[Math.floor(rng() * bestMoves.length)];
  }

  result(): MinigameResult {
    const stars = this.state === 'win' ? (this.scores.player - this.scores.npc >= 15 ? 3 : 2) : this.state === 'draw' ? 1 : 0;
    return {
      result: this.state === 'playing' ? 'quit' : this.state,
      score: Math.max(0, this.scores.player),
      stars,
    };
  }
}

const W = 500;
const H = 290;
const DIFF_LABELS: Record<OanQuanDifficulty, string> = { easy: 'Dễ', normal: 'Thường', hard: 'Khó' };

export default {
  id: 'mg_oan_quan',
  title: 'Ô ăn quan',
  kind: 'K1',
  rules: {
    lines: [
      'Chọn 1 ô dân bên dưới của bạn rồi bấm Trái hoặc Phải để rải sỏi.',
      'Ô kế tiếp trống và sau đó có quân thì được ăn toàn bộ (ăn liên hoàn nếu nối tiếp).',
      'Khi cả 2 ô Quan đều hết quân, bên nhiều điểm hơn sẽ thắng.',
    ],
  },
  mount(el, ctx) {
    const diff: OanQuanDifficulty = ctx.difficulty === 'easy' || ctx.difficulty === 'hard' ? ctx.difficulty : 'normal';
    const npcMeta = VAULT_NPCS.find((n) => n.id === ctx.opponentId) ?? VAULT_NPCS[2];

    const wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.alignItems = 'center';
    wrap.style.gap = '8px';
    el.append(wrap);

    const stage = createHiDpiCanvas(createStageBox(wrap), { width: W, height: H, testId: 'mg-oan-quan', cursor: 'pointer' });
    const { canvas, ctx: g } = stage;

    const dirRow = document.createElement('div');
    dirRow.className = 'g-row';
    const btnLeft = document.createElement('button');
    btnLeft.textContent = '◀ Rải sang trái';
    const btnRight = document.createElement('button');
    btnRight.textContent = 'Rải sang phải ▶';
    dirRow.append(btnLeft, btnRight);
    wrap.append(dirRow);

    const logic = new OanQuanLogic();
    let selectedCell: number | null = null;
    let npcTimer: number | null = null;

    // Tọa độ tâm 12 ô trên canvas: 0..4 hàng dưới (trái->phải), 5 Quan phải, 6..10 hàng trên (phải->trái), 11 Quan trái
    const cellPos = (idx: number): { x: number; y: number; r: number } => {
      if (idx === QUAN_LEFT) return { x: 56, y: 150, r: 34 };
      if (idx === QUAN_RIGHT) return { x: W - 56, y: 150, r: 34 };
      if (idx >= 0 && idx <= 4) return { x: 122 + idx * 64, y: 190, r: 25 };
      return { x: 122 + (10 - idx) * 64, y: 110, r: 25 };
    };

    const draw = () => {
      g.fillStyle = '#f5ead6';
      g.fillRect(0, 0, W, H);

      // Khung bàn gỗ
      g.fillStyle = '#e4cfa8';
      g.strokeStyle = MG_INK;
      g.lineWidth = 2.5;
      g.beginPath();
      g.roundRect(14, 58, W - 28, 184, 34);
      g.fill();
      g.stroke();

      // Điện thoại ngang: bàn hiện nhỏ hơn khung vẽ (~0,8×) nên chữ phải to hơn → dòng ghi chú xuống dải trống dưới bàn
      const phone = isPhoneLandscape();
      // Header điểm số
      g.fillStyle = MG_INK;
      g.font = mgFont(phone ? 17 : 14, 700);
      g.textAlign = 'left';
      g.fillText(`Bạn: ${logic.scores.player} quân`, 18, 26);
      g.textAlign = 'center';
      g.fillStyle = npcMeta.color;
      g.fillText(`Đấu ${npcMeta.name} (${DIFF_LABELS[diff]})`, W / 2, phone ? 48 : 26);
      g.textAlign = 'right';
      g.fillStyle = MG_INK;
      g.fillText(`${npcMeta.name}: ${logic.scores.npc} quân`, W - 18, 26);

      // Lượt & ghi chú
      g.textAlign = 'center';
      g.font = mgFont(phone ? 17 : 13, 600);
      g.fillStyle = logic.turn === 'player' ? '#2c6e49' : '#9c4221';
      g.fillText(logic.lastNote, W / 2, phone ? 271 : 46, W - 28);

      for (let i = 0; i < TOTAL_CELLS; i++) {
        const { x, y, r } = cellPos(i);
        const isSel = selectedCell === i;
        const canPick = logic.state === 'playing' && logic.turn === 'player' && i >= 0 && i <= 4 && logic.board[i] > 0;
        g.fillStyle = isQuan(i) ? '#f7d9aa' : isSel ? '#fff5c0' : canPick ? '#fffdf6' : '#ead9ba';
        g.strokeStyle = isSel ? MG_RED : MG_INK;
        g.lineWidth = isSel ? 3 : 2;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
        g.stroke();

        // Vẽ sỏi tượng trưng + số lượng
        const count = logic.board[i];
        const dots = Math.min(count, 8);
        g.fillStyle = isQuan(i) ? '#b85d19' : '#6c757d';
        for (let d = 0; d < dots; d++) {
          const ang = (d / Math.max(1, dots)) * Math.PI * 2;
          const dist = count === 1 ? 0 : r * 0.42;
          g.beginPath();
          g.arc(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, isQuan(i) && d === 0 ? 5 : 3.2, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = MG_INK;
        g.font = mgFont(14, 700);
        g.textAlign = 'center';
        g.fillText(String(count), x, y + r + 14 > H - 10 ? y + 5 : y + 5);
      }

      btnLeft.disabled = loop.paused || selectedCell === null || logic.turn !== 'player' || logic.state !== 'playing';
      btnRight.disabled = btnLeft.disabled;
    };

    // Qua `loop` để hết giờ đúng lúc đang mở Menu / luật chơi thì kết quả được giữ lại và gửi khi quay lại (khung bỏ kết quả đến lúc tạm dừng).
    const finishSoon = () => loop.scheduleFinish(550, () => logic.result());

    const scheduleNpc = () => {
      if (loop.paused || npcTimer !== null || logic.state !== 'playing' || logic.turn !== 'npc') return;
      npcTimer = loop.setTimeout(() => {
        npcTimer = null;
        if (loop.paused || logic.state !== 'playing' || logic.turn !== 'npc') return;
        const mv = logic.chooseAiMove(diff);
        if (mv) logic.applyMove(mv.cell, mv.dir);
        draw();
        if (logic.state !== 'playing') finishSoon();
      }, 550);
    };

    const doPlayerMove = (dir: OanQuanDir) => {
      if (loop.paused || logic.state !== 'playing' || logic.turn !== 'player' || selectedCell === null) return;
      const res = logic.applyMove(selectedCell, dir);
      if (!res.ok) return;
      selectedCell = null;
      draw();
      if (logic.state !== 'playing') {
        finishSoon();
      } else {
        scheduleNpc();
      }
    };

    btnLeft.onclick = () => doPlayerMove(-1);
    btnRight.onclick = () => doPlayerMove(1);

    const loop = createMinigameLoop({
      onFinish: ctx.onFinish,
      onPause() {
        if (npcTimer !== null) { loop.clearTimeout(npcTimer); npcTimer = null; }
        draw();
      },
      onResume() {
        draw();
        scheduleNpc();
      },
      onDispose: () => wrap.remove(),
    });

    loop.on(canvas, 'pointerdown', (e) => {
      if (loop.paused || logic.state !== 'playing' || logic.turn !== 'player') return;
      // Ô dân cách nhau 64 px, bán kính nhận 29; ngón tay rộng hơn thì lấy ô có quân gần nhất.
      const open = [0, 1, 2, 3, 4].filter((i) => logic.board[i] > 0);
      const p = stage.toLocal(e);
      const exact = open.find((i) => { const c = cellPos(i); return Math.hypot(p.x - c.x, p.y - c.y) <= c.r + 4; });
      const cell = exact ?? pickNearest(open, p, (i) => ({ ...cellPos(i), w: 0, h: 0 }), touchReach(stage, e));
      if (cell === undefined) return;
      selectedCell = cell;
      draw();
    });

    draw();

    return loop.instance;
  },
} satisfies MinigameModule;
