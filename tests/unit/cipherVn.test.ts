import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIPHERS } from '../../src/content/ciphers';
import cipher, { CipherVnLogic, baseChar, graphemes, normChar, splitWords } from '../../src/game/minigames/games/mg_cipher';
import type { MinigameCtx, MinigameResult } from '../../src/game/minigames/types';

describe('chữ tiếng Việt: tách chữ, chuẩn hóa', () => {
  it('chữ dựng sẵn và chữ tổ hợp (NFD) đều là một chữ, so sánh sau NFC + chữ hoa', () => {
    const nfd = 'cầu'.normalize('NFD');
    expect(nfd.length).toBeGreaterThan(3);
    expect(graphemes(nfd)).toEqual(['c', 'ầ', 'u']);
    expect(normChar('ầ'.normalize('NFD'))).toBe('Ầ');
    expect(normChar('đ')).toBe('Đ');
  });

  it('chữ cơ sở bỏ dấu, Đ → D, Ư → U', () => {
    expect(['Ầ', 'Ữ', 'Ư', 'Đ', 'Ớ', 'X'].map(baseChar)).toEqual(['A', 'U', 'U', 'D', 'O', 'X']);
  });

  it('ô sinh từ đáp án theo cụm từ, mỗi ô một chữ hoàn chỉnh, bỏ dấu câu', () => {
    expect(splitWords(CIPHERS.duc.answer).map(w => w.join(''))).toEqual(['XÍU', 'RA', 'CHƠI', 'ĐÁ', 'CẦU', 'GIỮA', 'SÂN', 'TRƯỜNG', 'NHA']);
    expect(splitWords(CIPHERS.chau.answer).map(w => w.length)).toEqual([3, 2, 4, 5, 3, 4, 5]);
    expect(splitWords('Cho tớ, chơi?  nha!').map(w => w.join(''))).toEqual(['CHO', 'TỚ', 'CHƠI', 'NHA']);
    // đáp án viết tổ hợp vẫn ra cùng ô
    expect(splitWords(CIPHERS.duc.answer.normalize('NFD'))).toEqual(splitWords(CIPHERS.duc.answer));
  });
});

describe('CipherVnLogic — ô, bàn phím, gõ', () => {
  it('bàn phím game: mỗi chữ khác nhau một phím, đủ số lần lặp; xáo theo lượt, ổn định trong lượt', () => {
    const a = new CipherVnLogic(CIPHERS.duc, 7);
    expect(new Set(a.keys)).toEqual(new Set(a.cells));
    expect(a.keys).toHaveLength(new Set(a.cells).size);
    expect(a.remaining('A')).toBe(3);   // RA, ĐÁ (Á khác A), GIỮA, NHA → A ×3
    expect(a.remaining('N')).toBe(3);   // SÂN, TRƯỜNG, NHA
    expect(new CipherVnLogic(CIPHERS.duc, 7).keys).toEqual(a.keys);
    const layouts = new Set([1, 2, 3, 4, 5].map(s => new CipherVnLogic(CIPHERS.duc, s).keys.join('')));
    expect(layouts.size).toBeGreaterThan(1);
  });

  it('gõ không dấu ⇒ ô hiện đúng chữ có dấu; tự nhảy qua khoảng trắng; chữ thường cũng được', () => {
    const logic = new CipherVnLogic(CIPHERS.duc, 1);
    for (const k of ['x', 'i', 'u', 'r', 'a', 'c', 'h', 'o', 'i', 'd', 'a', 'c', 'a', 'u']) expect(logic.type(k)).toBe('filled');
    expect(logic.filled.slice(0, 14).join('')).toBe('XÍURACHƠIĐÁCẦU');
    expect(logic.cursor).toBe(14);
  });

  it('gõ chữ có dấu (kể cả dạng tổ hợp) đúng ô thì nhận; sai dấu thì giữ chữ đã gõ và báo sai ngay khi điền', () => {
    const logic = new CipherVnLogic(CIPHERS.chau, 1);
    for (const k of ['c', 'h', 'o', 't']) logic.type(k);
    expect(logic.type('ớ'.normalize('NFD'))).toBe('filled');
    expect(logic.filled[4]).toBe('Ớ');
    logic.type('c'); logic.type('h');
    expect(logic.type('ô')).toBe('filled');          // ô cần Ơ: gõ Ô (có dấu, khác) → giữ Ô
    expect(logic.filled[7]).toBe('Ô');
    expect(logic.full).toBe(false);
    expect(logic.wrong(7)).toBe(true);
    expect(logic.wrong(8)).toBe(false);
    for (let i = logic.cursor; i < logic.cells.length; i++) logic.type(logic.cells[i]);
    expect(logic.full).toBe(true);
    expect(logic.solved).toBe(false);
    expect(logic.wrong(7)).toBe(true);
    logic.select(7);
    logic.type('o');                                 // sửa ô: gõ không dấu → đúng chữ của ô
    expect(logic.solved).toBe(true);
  });

  it('bỏ qua phím không phải chữ', () => {
    const logic = new CipherVnLogic(CIPHERS.duc, 1);
    for (const k of ['1', ' ', 'Shift', '?', 'Enter']) expect(logic.type(k)).toBe('ignored');
    expect(logic.filled.every(c => c === null)).toBe(true);
  });

  it('phím game: điền đúng chữ của phím, hết lượt lặp thì khóa; xóa trả lại lượt', () => {
    const logic = new CipherVnLogic(CIPHERS.duc, 3);
    expect(logic.remaining('X')).toBe(1);
    expect(logic.press('X')).toBe('filled');
    expect(logic.remaining('X')).toBe(0);
    expect(logic.press('X')).toBe('ignored');
    expect(logic.press('Z')).toBe('ignored');
    logic.back();                                    // ô 1 trống → lùi về ô 0 và xóa
    expect(logic.cursor).toBe(0);
    expect(logic.filled[0]).toBeNull();
    expect(logic.remaining('X')).toBe(1);
  });

  it('xóa lùi: ô có chữ thì xóa tại chỗ, trống thì lùi một ô; không lùi quá ô đầu', () => {
    const logic = new CipherVnLogic(CIPHERS.duc, 3);
    logic.type('x'); logic.type('i');
    logic.select(1);
    logic.back();
    expect(logic.filled.slice(0, 2)).toEqual(['X', null]);
    expect(logic.cursor).toBe(1);
    logic.back(); logic.back();
    expect(logic.cursor).toBe(0);
    expect(logic.filled[0]).toBeNull();
  });
});

describe('mg_cipher — đồng hồ, thua khi hết giờ, tạm dừng', () => {
  type Listener = (e: Record<string, unknown>) => void;
  const listeners = new Map<string, Listener[]>();
  const fakeTarget = () => ({
    addEventListener: (type: string, fn: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type: string, fn: Listener) => listeners.set(type, (listeners.get(type) ?? []).filter(f => f !== fn)),
  });
  const fire = (type: string, e: Record<string, unknown>) => { for (const fn of listeners.get(type) ?? []) fn({ preventDefault() {}, ...e }); };

  let now = 0;
  let frames: ((t: number) => void)[] = [];
  const step = (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      now += 50;
      const run = frames; frames = [];
      for (const f of run) f(now);
    }
  };

  function mount(params: Record<string, unknown> | undefined) {
    listeners.clear(); frames = []; now = 0;
    const el = (): Record<string, unknown> => {
      const node: Record<string, unknown> = {
        ...fakeTarget(), dataset: {}, className: '', textContent: '', innerHTML: '',
        classList: { toggle() {} }, remove() {}, append() {}, insertAdjacentHTML() {},
        querySelector: () => el(),
      };
      return node;
    };
    let hidden = false;
    vi.stubGlobal('document', { ...fakeTarget(), createElement: el, get hidden() { return hidden; } });
    vi.stubGlobal('window', fakeTarget());
    vi.stubGlobal('performance', { now: () => now });
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { frames.push(f); return frames.length; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const results: MinigameResult[] = [];
    const ctx: MinigameCtx = {
      onFinish: r => results.push(r), seed: 9, opponentId: null, difficulty: null, params,
      save: { get: () => undefined, set: () => {} },
    };
    const inst = cipher.mount(el() as unknown as HTMLElement, ctx);
    return { inst, results, setHidden: (h: boolean) => { hidden = h; fire('visibilitychange', {}); } };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('câu của Đức: hết 60 s chưa xong ⇒ lose; câu của Châu: 90 s', () => {
    const duc = mount({ phrase: 'duc' });
    step(59_900);
    expect(duc.results).toEqual([]);
    step(200);
    expect(duc.results).toEqual([{ result: 'lose' }]);
    duc.inst.dispose();

    const chau = mount({ phrase: 'chau' });
    step(45_000);
    expect(chau.results).toEqual([]);
    step(45_100);
    expect(chau.results).toEqual([{ result: 'lose' }]);
    chau.inst.dispose();
  });

  it('đồng hồ dừng khi host tạm dừng (?/Menu) và khi tab ẩn; gõ bị khóa lúc dừng', () => {
    const g = mount(undefined);
    step(30_000);
    g.inst.pause();
    step(60_000);
    fire('keydown', { key: 'x' });
    g.inst.resume();
    g.setHidden(true);
    step(60_000);
    expect(g.results).toEqual([]);
    g.setHidden(false);
    step(29_900);
    expect(g.results).toEqual([]);
    step(300);
    expect(g.results).toEqual([{ result: 'lose' }]);
    g.inst.dispose();
  });

  it('gõ đủ câu bằng bàn phím thật (không dấu) ⇒ win', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const g = mount({ phrase: 'duc' });
      for (const ch of CIPHERS.duc.answer.replace(/ /g, '')) fire('keydown', { key: baseChar(ch).toLowerCase() });
      vi.advanceTimersByTime(2000);
      expect(g.results).toEqual([{ result: 'win', hints_used: 0 }]);
      g.inst.dispose();
    } finally { vi.useRealTimers(); }
  });
});

describe('mg_cipher — gợi ý (trang 11-12)', () => {
  it('chuỗi ký hiệu mới của Châu, đáp án giữ nguyên', () => {
    expect(CIPHERS.chau.code).toBe("(|-|0 +0' (|-|0j (|-|un9 v0'j +)u'0'.( |<|-|0n9?");
    expect(CIPHERS.chau.answer).toBe('CHO TỚ CHƠI CHUNG VỚI ĐƯỢC KHÔNG');
  });

  it('ba gợi ý miễn phí: C của CHO → H của CHƠI → K của KHÔNG; ô đã mở không mở lại, không xóa được', () => {
    const logic = new CipherVnLogic(CIPHERS.chau, 1);
    const opened: string[] = [];
    for (let i = logic.nextFreeHint(); i !== null; i = logic.nextFreeHint()) {
      expect(logic.reveal(i)).toBe(true);
      expect(logic.reveal(i)).toBe(false);
      opened.push(`${logic.words[logic.wordOf[i]].join('')}:${logic.cells[i]}`);
    }
    expect(opened).toEqual(['CHO:C', 'CHƠI:H', 'KHÔNG:K']);
    logic.select(0); logic.back();
    expect(logic.filled[0]).toBe('C');
    logic.type('h');                                       // ô 0 khóa → gõ vào ô kế
    expect(logic.filled.slice(0, 2)).toEqual(['C', 'H']);
  });
});
