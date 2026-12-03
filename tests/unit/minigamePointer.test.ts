/** Mobile v3: kéo–thả một ngón (shared/pointerDrag.ts) và kết quả Ô ăn quan không mất khi đang mở Menu / luật chơi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MinigameHost } from '../../src/game/minigames/host';
import oanQuan, { OanQuanLogic } from '../../src/game/minigames/games/mg_oan_quan';
import { createMinigameLoop } from '../../src/game/minigames/shared/loopLifecycle';
import { pickNearest, touchReach, trackPointer } from '../../src/game/minigames/shared/pointerDrag';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Phần tử giả đủ cho canvas trò chơi (vitest chạy môi trường node, không có DOM). */
function fakeEl(width = 240) {
  const t = new EventTarget() as EventTarget & Record<string, unknown>;
  const g = new Proxy({}, { get: () => () => undefined, set: () => true });
  return Object.assign(t, {
    style: {}, dataset: {}, children: [] as unknown[], onclick: null as null | (() => void), disabled: false,
    append(...n: unknown[]) { (t.children as unknown[]).push(...n); }, remove: vi.fn(), getContext: () => g,
    setPointerCapture: vi.fn(), releasePointerCapture: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height: width / 2 }),
  });
}
const fire = (t: EventTarget, type: string, p: { id?: number; x?: number; y?: number; kind?: string; button?: number } = {}) =>
  t.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId: p.id ?? 1, clientX: p.x ?? 0, clientY: p.y ?? 0, pointerType: p.kind ?? 'touch', button: p.button ?? 0 }));

describe('trackPointer — một ngón cho một lần kéo', () => {
  const setup = (accept = true) => {
    const canvas = fakeEl();
    const loop = createMinigameLoop({ onFinish: vi.fn() });
    const h = { down: vi.fn(() => accept), move: vi.fn(), up: vi.fn(), cancel: vi.fn(), hover: vi.fn() };
    const drag = trackPointer(loop, { canvas: canvas as unknown as HTMLCanvasElement, toLocal: (e) => ({ x: e.clientX, y: e.clientY }) }, h);
    return { canvas, loop, h, drag };
  };

  it('ngón thứ hai chạm, kéo, nhấc đều không cướp hay kết thúc lần kéo', () => {
    const { canvas, h, drag } = setup();
    fire(canvas, 'pointerdown', { id: 7, x: 10 });
    fire(canvas, 'pointerdown', { id: 8, x: 90 });
    fire(canvas, 'pointermove', { id: 8, x: 99 });
    fire(canvas, 'pointerup', { id: 8 });
    fire(canvas, 'pointercancel', { id: 8 });
    expect(h.down).toHaveBeenCalledTimes(1);
    expect([h.move, h.up, h.cancel, h.hover].map((f) => f.mock.calls.length)).toEqual([0, 0, 0, 0]);
    expect(drag.active).toBe(true);
    expect(canvas.setPointerCapture).toHaveBeenCalledExactlyOnceWith(7);
    fire(canvas, 'pointermove', { id: 7, x: 20, y: 5 });
    expect(h.move.mock.calls[0][0]).toEqual({ x: 20, y: 5 });
    fire(canvas, 'pointerup', { id: 7 });
    fire(canvas, 'lostpointercapture', { id: 7 });          // trình duyệt luôn bắn thêm sau pointerup
    expect(h.up).toHaveBeenCalledTimes(1);
    expect(h.cancel).not.toHaveBeenCalled();
  });

  it.each(['pointercancel', 'lostpointercapture'])('%s → cancel, không bao giờ gọi up', (type) => {
    const { canvas, h, drag } = setup();
    fire(canvas, 'pointerdown');
    fire(canvas, type);
    fire(canvas, 'pointerup');
    expect(h.cancel).toHaveBeenCalledTimes(1);
    expect(h.up).not.toHaveBeenCalled();
    expect(drag.active).toBe(false);
  });

  it('nhấn trượt (down trả false) không giữ ngón; đang tạm dừng thì không nhận; release() không chốt gì', () => {
    const miss = setup(false);
    fire(miss.canvas, 'pointerdown');
    expect(miss.drag.active).toBe(false);
    expect(miss.canvas.setPointerCapture).not.toHaveBeenCalled();
    const { canvas, h, drag, loop } = setup();
    loop.pause();
    fire(canvas, 'pointerdown');
    expect(h.down).not.toHaveBeenCalled();
    loop.resume();
    fire(canvas, 'pointerdown');
    drag.release();
    fire(canvas, 'pointerup');
    expect([h.up.mock.calls.length, h.cancel.mock.calls.length, drag.active]).toEqual([0, 0, false]);
  });
});

describe('pickNearest / touchReach — vùng chạm ngón tay', () => {
  const items = [{ id: 'a', x: 50, y: 50, w: 20, h: 20 }, { id: 'b', x: 90, y: 50, w: 20, h: 20 }, { id: 'c', x: 54, y: 50, w: 20, h: 20 }];
  const pick = (x: number, y: number, reach = 0) => pickNearest(items, { x, y }, (i) => i, reach)?.id;

  it('chuột (reach 0) chỉ nhận khi trúng hình, món vẽ sau nằm trên', () => {
    expect(pick(52, 50)).toBe('c');
    expect(pick(41, 50)).toBe('a');
    expect(pick(70, 50)).toBeUndefined();
  });

  it('ngón tay: trượt ra ngoài hình vẫn lấy món gần nhất, quá xa thì thôi', () => {
    expect(pick(76, 50, 24)).toBe('b');
    expect(pick(66, 50, 24)).toBe('c');
    expect(pick(90, 70, 24)).toBe('b');
    expect(pick(90, 80, 24)).toBeUndefined();
  });

  it('đổi 48 px màn hình sang px của khung; chuột giữ nguyên', () => {
    const stage = { canvas: fakeEl(240) as unknown as HTMLCanvasElement, width: 480 };
    expect(touchReach(stage, { pointerType: 'touch' })).toBe(48);
    expect(touchReach(stage, { pointerType: 'mouse' })).toBe(0);
  });
});

describe('mg_oan_quan — kết quả tới lúc đang tạm dừng', () => {
  const start = () => {
    vi.useFakeTimers();
    const made: ReturnType<typeof fakeEl>[] = [];
    vi.stubGlobal('document', { createElement: () => { const e = fakeEl(500); made.push(e); return e; } });
    const hooks = { changed: vi.fn(), started: vi.fn(), finished: vi.fn(), next: vi.fn() };
    const host = new MinigameHost(oanQuan, true, { opponentId: null, difficulty: 'easy', save: { get: () => undefined, set: () => {} } }, hooks);
    host.play(fakeEl() as unknown as HTMLElement);
    const canvas = made.find((e) => (e.dataset as Record<string, string>).testid === 'mg-oan-quan')!;
    const right = made.find((e) => e.textContent === 'Rải sang phải ▶')!;
    /** Chọn ô dân đầu rồi rải sang phải; `end` ép ván kết thúc ở nước này. */
    const move = (end: 'player' | 'npc') => {
      const real = OanQuanLogic.prototype.applyMove;
      vi.spyOn(OanQuanLogic.prototype, 'applyMove').mockImplementation(function (this: OanQuanLogic, cell, dir) {
        if (this.turn !== end) return real.call(this, cell, dir);
        this.state = end === 'player' ? 'win' : 'lose';
        return { ok: true, captured: 0 } as ReturnType<typeof real>;
      });
      vi.spyOn(OanQuanLogic.prototype, 'chooseAiMove').mockReturnValue({ cell: 6, dir: 1 });
      fire(canvas, 'pointerdown', { x: 122, y: 164 });
      right.onclick!();
    };
    return { host, hooks, move };
  };

  it.each([['menu', 'player', 'win'], ['help', 'player', 'win'], ['menu', 'npc', 'lose']] as const)('mở %s đúng lúc ván vừa xong (nước cuối của %s): quay lại vẫn có kết quả', (overlay, end, result) => {
    const { host, hooks, move } = start();
    move(end);
    if (end === 'npc') vi.advanceTimersByTime(560);          // đối thủ đi nước cuối
    vi.advanceTimersByTime(100);
    host.toggleOverlay(overlay);
    vi.advanceTimersByTime(5000);                            // hết 550 ms trong lúc tạm dừng
    expect(hooks.finished).not.toHaveBeenCalled();
    host.toggleOverlay(overlay);
    vi.advanceTimersByTime(600);
    expect(hooks.finished).toHaveBeenCalledTimes(1);
    expect(hooks.finished.mock.calls[0][0]).toMatchObject({ result });
    expect(host.phase).toBe('result');
  });

  it('tạm dừng lúc đối thủ đang nghĩ: quay lại đối thủ đi đúng một nước; thoát thì không còn kết quả muộn', () => {
    const { host, hooks, move } = start();
    move('npc');
    vi.advanceTimersByTime(200);
    host.toggleOverlay('menu');
    vi.advanceTimersByTime(5000);
    expect(hooks.finished).not.toHaveBeenCalled();
    host.toggleOverlay('menu');
    vi.advanceTimersByTime(560);
    host.quit();
    vi.advanceTimersByTime(5000);
    expect(hooks.finished).toHaveBeenCalledExactlyOnceWith({ result: 'quit' }, expect.any(Number));
  });
});
