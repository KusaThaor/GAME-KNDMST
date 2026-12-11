/**
 * Giải mật lệnh — Trang 1 · K4 (GDD Trang 1 v0.4 §7.1).
 * Mật lệnh ở giữa, dưới là dãy ô theo cụm từ (sinh từ đáp án, mỗi ô một chữ tiếng Việt hoàn chỉnh), rồi bàn phím game
 * đảo thứ tự (xáo theo lượt, ổn định trong lượt) có đủ chữ, chữ có dấu và số lần lặp. Gõ bàn phím thật hoặc chạm phím game;
 * gõ chữ không dấu thì ô tự hiện đúng chữ có dấu. Đồng hồ 40/60 s chạy sau khi bắt đầu, dừng khi trợ giúp/menu mở và khi tab ẩn.
 * Điền đúng cả câu = `win`; hết giờ = `lose` (một lần thua, host cho chơi lại / bỏ qua sau 3 lần).
 * Câu chọn theo `params.phrase` ('duc' | 'chau', mặc định 'duc') từ `src/content/ciphers.ts`.
 */
import { CIPHERS, type CipherPhrase } from '../../../content/ciphers';
import { createRng, shuffle } from '../../../core/random';
import { createMinigameLoop } from '../shared/loopLifecycle';
import type { MinigameModule, MinigameResult } from '../types';
import '../../../styles/mg-cipher.css';

/**
 * @deprecated Dữ liệu trò ghép ký hiệu cũ ("RA CHƠI") — chỉ còn Sổ Căn cứ (`config/rulebook.ts`) đọc.
 * Mật lệnh mới nằm ở `content/ciphers.ts`.
 */
export const CIPHER = {
  message: 'RA CHƠI',
  symbols: ['○', '□', '△', '☆', '♡', '✕'],
} as const;

export const CIPHER_UI = {
  /** Giữ màn "giải xong" một chút rồi mới sang kết quả. */
  finishDelayMs: 900,
  /** Giá mở thêm một ô sau khi hết gợi ý miễn phí (xu kỷ niệm). */
  hintPrice: 25,
  /** Câu dẫn chuyện khi người chơi "Bỏ qua" (GDD §7.1: hiện lời giải trước thoại kế). */
  reveal: (answer: string) => `Lời giải mật lệnh: “${answer}”.`,
} as const;

/* ---------- Chữ tiếng Việt: tách chữ, chuẩn hóa, chữ cơ sở ---------- */

type Segmenter = { segment(input: string): Iterable<{ segment: string }> };
const segmenter: Segmenter | null = (() => {
  const Seg = (Intl as unknown as { Segmenter?: new (locale: string, opts: { granularity: 'grapheme' }) => Segmenter }).Segmenter;
  return Seg ? new Seg('vi', { granularity: 'grapheme' }) : null;
})();

/** Tách thành các chữ hiển thị (grapheme) sau khi chuẩn hóa NFC — "Ầ" viết tổ hợp hay dựng sẵn đều là một chữ. */
export function graphemes(text: string): string[] {
  const nfc = text.normalize('NFC');
  return segmenter ? Array.from(segmenter.segment(nfc), s => s.segment) : Array.from(nfc);
}

/** Chuẩn hóa một chữ để so sánh: NFC + chữ hoa tiếng Việt. */
export function normChar(ch: string): string {
  return ch.normalize('NFC').toLocaleUpperCase('vi');
}

/** Chữ cơ sở không dấu (Ầ → A, Ư → U, Đ → D), chữ hoa. */
export function baseChar(ch: string): string {
  return normChar(ch).normalize('NFD').replace(/\p{M}+/gu, '').replace(/Đ/g, 'D');
}

const isLetter = (ch: string) => /^\p{L}\p{M}*$/u.test(ch.normalize('NFD'));

/** Chia đáp án thành từ (khoảng trắng là ranh giới, bỏ dấu câu); mỗi từ là dãy chữ. */
export function splitWords(answer: string): string[][] {
  return answer.normalize('NFC').split(/\s+/)
    .map(w => graphemes(w).map(normChar).filter(isLetter))
    .filter(w => w.length > 0);
}

export function phraseFor(params?: Readonly<Record<string, unknown>>): CipherPhrase {
  const id = params?.phrase ?? params?.phraseId;
  return typeof id === 'string' && id in CIPHERS ? CIPHERS[id as CipherPhrase['id']] : CIPHERS.duc;
}

export type CipherInput = 'filled' | 'ignored';

/** Luật thuần (không DOM) để test. */
export class CipherVnLogic {
  readonly words: string[][];
  /** Chữ đúng của từng ô (theo thứ tự đọc, không có khoảng trắng). */
  readonly cells: string[];
  /** Ô → chỉ số từ. */
  readonly wordOf: number[];
  /** Phím game: mỗi chữ khác nhau một phím, đã xáo theo `seed`. */
  readonly keys: string[];
  readonly filled: (string | null)[];
  /** Ô đã mở bằng gợi ý: đúng sẵn, không gõ/xóa được. */
  readonly locked = new Set<number>();
  cursor = 0;

  constructor(readonly phrase: CipherPhrase, seed: number) {
    this.words = splitWords(phrase.answer);
    this.cells = this.words.flat();
    this.wordOf = this.words.flatMap((w, i) => w.map(() => i));
    this.keys = shuffle([...new Set(this.cells)], createRng(seed));
    this.filled = this.cells.map(() => null);
  }

  get timeMs() { return this.phrase.time_s * 1000; }
  get full() { return this.filled.every(c => c !== null); }
  get solved() { return this.filled.every((c, i) => c === this.cells[i]); }
  /** Ô sai — chỉ đánh dấu khi đã điền kín mà chưa đúng (không lộ đáp án từng ô khi đang gõ). */
  wrong(i: number) { return this.full && this.filled[i] !== this.cells[i]; }

  /** Số lần còn dùng được phím game `key` (= số ô cần chữ đó − số ô đang điền đúng chữ đó). */
  remaining(key: string) {
    let need = 0, used = 0;
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i] === key) need++;
      if (this.filled[i] === key) used++;
    }
    return need - used;
  }

  /** Ô trống/chưa khóa gần nhất từ `from` theo hướng `d`; không có thì null. */
  private free(from: number, d: 1 | -1) {
    for (let i = from; i >= 0 && i < this.cells.length; i += d) if (!this.locked.has(i)) return i;
    return null;
  }

  private put(ch: string): CipherInput {
    if (this.solved) return 'ignored';
    if (this.locked.has(this.cursor)) {
      const at = this.free(this.cursor, 1);
      if (at === null) return 'ignored';
      this.cursor = at;
    }
    this.filled[this.cursor] = ch;
    this.cursor = this.free(this.cursor + 1, 1) ?? this.cursor;
    return 'filled';
  }

  /** Mở một ô: điền đúng chữ và khóa. Trả false nếu ô đã mở (không tính tiền lần nữa). */
  reveal(i: number) {
    if (i < 0 || i >= this.cells.length || this.locked.has(i)) return false;
    this.filled[i] = this.cells[i];
    this.locked.add(i);
    if (this.cursor === i) this.cursor = this.free(i, 1) ?? this.free(i, -1) ?? i;
    return true;
  }

  /** Ô của gợi ý miễn phí kế tiếp (bỏ qua ô đã mở); null = hết gợi ý miễn phí. */
  nextFreeHint(): number | null {
    for (const [word, letter] of this.phrase.hints ?? []) {
      const i = this.wordOf.indexOf(word) + letter;
      if (!this.locked.has(i)) return i;
    }
    return null;
  }

  /**
   * Gõ bàn phím thật: chuẩn hóa NFC/hoa-thường; gõ chữ không dấu khớp chữ cơ sở của ô → ô hiện đúng chữ có dấu.
   * Gõ chữ có dấu khác ô → giữ nguyên chữ đã gõ (sai, sửa được).
   */
  type(input: string): CipherInput {
    const g = graphemes(input);
    if (g.length !== 1 || !isLetter(g[0])) return 'ignored';
    const ch = normChar(g[0]);
    const want = this.cells[this.cursor];
    const plain = ch === baseChar(ch);
    return this.put(ch === want || (plain && baseChar(want) === ch) ? want : ch);
  }

  /** Chạm phím game: điền đúng chữ của phím; phím hết lượt thì bỏ qua. */
  press(key: string): CipherInput {
    if (!this.keys.includes(key) || this.remaining(key) <= 0) return 'ignored';
    return this.put(key);
  }

  /** Xóa lùi: ô đang chọn có chữ thì xóa, trống thì lùi một ô rồi xóa. */
  back() {
    if (this.solved) return;
    if (this.locked.has(this.cursor) || this.filled[this.cursor] === null) this.cursor = this.free(this.cursor - 1, -1) ?? this.cursor;
    if (!this.locked.has(this.cursor)) this.filled[this.cursor] = null;
  }

  select(i: number) {
    if (!this.solved && i >= 0 && i < this.cells.length) this.cursor = i;
  }

  move(d: number) { this.select(Math.max(0, Math.min(this.cells.length - 1, this.cursor + d))); }

  result(): MinigameResult { return { result: this.solved ? 'win' : 'lose' }; }
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export default {
  id: 'mg_cipher',
  title: 'Giải mật lệnh',
  kind: 'K4',
  rules: { lines: [
    'Đọc mật lệnh rồi điền đáp án vào các ô, mỗi ô là một chữ.',
    'Gõ phím hoặc bấm chữ bên dưới — gõ không dấu, ô tự hiện đúng dấu. Backspace để xóa.',
    'Đồng hồ chạy khi bắt đầu; hết giờ là thua và được chơi lại.',
  ], touch_lines: [
    'Đọc mật lệnh rồi điền đáp án vào các ô, mỗi ô là một chữ.',
    'Chạm chữ bên dưới để điền, chạm ô để chọn, chạm ⌫ để xóa.',
    'Đồng hồ chạy khi bắt đầu; hết giờ là thua và được chơi lại.',
  ] },
  reveal: params => CIPHER_UI.reveal(phraseFor(params).answer),
  mount(el, ctx) {
    const phrase = phraseFor(ctx.params);
    const logic = new CipherVnLogic(phrase, ctx.seed);
    let hostPaused = false;

    const root = document.createElement('div');
    root.className = 'mg-cipher';
    root.dataset.testid = 'mg-cipher';
    root.dataset.phrase = phrase.id;
    root.innerHTML = `
      <div class="mg-cipher-top">
        <div class="mg-cipher-code ink-${phrase.ink}" data-testid="mg-cipher-code">${esc(phrase.code)}</div>
        <div class="mg-cipher-timer" data-testid="mg-cipher-timer" role="timer" aria-live="off"></div>
        <div class="mg-cipher-hint" data-testid="mg-cipher-hint" hidden></div>
      </div>
      <div class="mg-cipher-cells" data-testid="mg-cipher-cells"></div>
      <div class="mg-cipher-keys" data-testid="mg-cipher-keys"></div>`;
    el.append(root);
    const timerEl = root.querySelector<HTMLElement>('.mg-cipher-timer')!;
    const cellsEl = root.querySelector<HTMLElement>('.mg-cipher-cells')!;
    const keysEl = root.querySelector<HTMLElement>('.mg-cipher-keys')!;

    // ---- gợi ý (trang 12): 3 ô miễn phí theo thứ tự, sau đó chọn ô rồi xác nhận trả xu; ô đã mở được nhớ lại khi chơi lại
    const hintEl = root.querySelector<HTMLElement>('.mg-cipher-hint')!;
    const hintKey = `hints_${phrase.id}`;
    const saved = phrase.hints ? ctx.save.get(hintKey) : undefined;
    if (Array.isArray(saved)) for (const i of saved) if (typeof i === 'number') logic.reveal(i);
    let hintsUsed = 0;
    let picking = false;
    let pending: number | null = null;
    let note = '';
    const keepHints = () => ctx.save.set(hintKey, [...logic.locked]);
    const drawHint = () => {
      hintEl.hidden = !phrase.hints || !ctx.wallet;
      if (hintEl.hidden) return;
      hintEl.classList.toggle('is-asking', picking || pending !== null || !!note);
      const freeLeft = (phrase.hints ?? []).filter(([w, l]) => !logic.locked.has(logic.wordOf.indexOf(w) + l)).length;
      const price = CIPHER_UI.hintPrice;
      hintEl.innerHTML = pending !== null
        ? `<span>Mở ô ${pending + 1} tốn ${price} xu kỷ niệm?</span>
           <button type="button" class="primary" data-act="cipher-hint-buy">Mở</button>
           <button type="button" data-act="cipher-hint-cancel">Hủy</button>`
        : picking
          ? `<span>Chạm ô muốn mở (${price} xu)</span><button type="button" data-act="cipher-hint-cancel">Hủy</button>`
          : `<button type="button" data-act="cipher-hint" aria-label="${freeLeft ? `Gợi ý, còn ${freeLeft} lượt miễn phí` : `Mở một ô, ${price} xu kỷ niệm`}" ${logic.solved ? 'disabled' : ''}>💡 ${freeLeft ? `×${freeLeft}` : `${price} xu`}</button>`
            + (note ? `<span role="status">${esc(note)}</span>` : '');
    };

    let shown = '';
    const drawTimer = (elapsed: number) => {
      const left = logic.timeMs - elapsed;
      const text = clock(left);
      if (text === shown) return;
      shown = text;
      timerEl.textContent = `⏱ ${text}`;
      timerEl.classList.toggle('is-low', left <= 10_000);
    };

    const loop = createMinigameLoop({
      onFinish: ctx.onFinish,
      onTick: (_dt, elapsed) => {
        drawTimer(elapsed);
        if (!logic.solved && elapsed >= logic.timeMs) loop.finish(() => logic.result());
      },
      onDispose: () => root.remove(),
    });
    // Tab ẩn cũng dừng đồng hồ (ngoài pause/resume của host khi mở ?/Menu).
    const syncPause = () => { if (hostPaused || document.hidden) loop.pause(); else loop.resume(); };
    loop.on(document, 'visibilitychange', syncPause);

    const render = () => {
      let i = 0;
      cellsEl.innerHTML = logic.words.map(w => `<span class="mg-cipher-word">${w.map(() => {
        const k = i++, ch = logic.filled[k];
        const cls = ['mg-cipher-cell', k === logic.cursor && !logic.solved ? 'is-cursor' : '', logic.locked.has(k) ? 'is-locked' : '', ch ? 'is-filled' : '', logic.wrong(k) ? 'is-wrong' : '', logic.solved ? 'is-solved' : ''].filter(Boolean).join(' ');
        return `<span class="${cls}" data-cell="${k}" role="img" aria-label="Ô ${k + 1}${ch ? `: ${ch}` : ''}">${ch ?? ''}</span>`;
      }).join('')}</span>`).join('');
      keysEl.innerHTML = logic.keys.map(key => {
        const n = logic.remaining(key);
        return `<button type="button" class="mg-cipher-key" data-key="${key}" ${n <= 0 || logic.solved ? 'disabled' : ''} aria-label="${key}, còn ${n}">${key}${n > 1 ? `<small>${n}</small>` : ''}</button>`;
      }).join('') + `<button type="button" class="mg-cipher-key mg-cipher-back" data-act="cipher-back" aria-label="Xóa" title="Xóa" ${logic.solved ? 'disabled' : ''}>⌫</button>`;
      root.classList.toggle('is-solved', logic.solved);
      if (logic.solved && !root.querySelector('[data-testid="mg-cipher-solved"]')) {
        root.insertAdjacentHTML('beforeend', `<div class="mg-cipher-solved" data-testid="mg-cipher-solved">${esc(phrase.answer)}</div>`);
      }
      drawHint();
    };

    const changed = (r: CipherInput | void) => {
      if (r === 'ignored') return;
      render();
      if (logic.solved) loop.scheduleFinish(CIPHER_UI.finishDelayMs, () => ({ ...logic.result(), hints_used: hintsUsed }));
    };
    const open = (i: number) => {
      if (!logic.reveal(i)) return;
      hintsUsed++;
      keepHints();
      changed();
    };

    loop.on(root, 'click', e => {
      if (loop.paused || logic.solved) return;
      const t = e.target as HTMLElement;
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act === 'cipher-hint') {
        note = '';
        const free = logic.nextFreeHint();
        if (free !== null) return open(free);
        if (ctx.wallet!.balance() < CIPHER_UI.hintPrice) note = 'Chưa đủ xu kỷ niệm';
        else picking = true;
        return drawHint();
      }
      if (act === 'cipher-hint-cancel') { picking = false; pending = null; return drawHint(); }
      if (act === 'cipher-hint-buy') {
        const i = pending;
        pending = null; picking = false;                      // chạm đúp: lần hai không còn gì để mua
        if (i === null || logic.locked.has(i)) return drawHint();
        if (!ctx.wallet!.spend(CIPHER_UI.hintPrice)) { note = 'Chưa đủ xu kỷ niệm'; return drawHint(); }
        return open(i);
      }
      const key = t.closest<HTMLElement>('[data-key]')?.dataset.key;
      if (key) return changed(logic.press(key));
      if (t.closest('[data-act="cipher-back"]')) { logic.back(); return changed(); }
      const cell = t.closest<HTMLElement>('[data-cell]')?.dataset.cell;
      if (cell === undefined) return;
      if (picking) {
        if (!logic.locked.has(Number(cell))) { pending = Number(cell); drawHint(); }
        return;
      }
      logic.select(Number(cell)); render();
    });

    loop.on(window, 'keydown', (e: KeyboardEvent) => {
      if (loop.paused || logic.solved || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        if (e.key !== 'Delete') logic.back(); else if (!logic.locked.has(logic.cursor)) logic.filled[logic.cursor] = null;
        return changed();
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); logic.move(e.key === 'ArrowLeft' ? -1 : 1); return render(); }
      // Khoảng trắng tự nhảy (ô chỉ có chữ) — chặn Space/Enter để không bấm nhầm phím game đang được focus.
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); return; }
      if (e.repeat) return;
      const r = logic.type(e.key);
      if (r === 'filled') e.preventDefault();
      changed(r);
    });

    render();
    drawTimer(0);

    return {
      pause() { hostPaused = true; syncPause(); },
      resume() { hostPaused = false; syncPause(); },
      dispose() { loop.dispose(); },
    };
  },
} satisfies MinigameModule;
