/** Nút bấm bằng ngón thứ hai: pointerdown → pointerup chạy đúng một lần, nuốt cú click ăn theo, không nuốt chuột/phím/click(). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LookGestures } from '../../src/game/gestures';
import { POINTER_INPUT } from '../../src/config/camera';
import { GHOST_CLICK_MS, touchPress } from '../../src/ui/game/touchPress';

let win: EventTarget & { count: number };
let onTop: unknown = null;
const button = (extra: object = {}) => {
  const el = { disabled: false, contains: (n: unknown) => n === el, getBoundingClientRect: () => ({ left: 100, top: 100, right: 160, bottom: 160, width: 60, height: 60 }), ...extra };
  return el;
};
type El = ReturnType<typeof button>;
const ev = (el: El, o: object = {}) => ({ currentTarget: el, pointerType: 'touch', pointerId: 2, isPrimary: false, clientX: 130, clientY: 130, ...o }) as unknown as PointerEvent;
/** Cú click đi qua window; trả về nó có bị nuốt không. `isTrusted` của Event thật không ghi đè được nên dùng đối tượng giả. */
let clickFns: ((e: unknown) => void)[] = [];
const click = (o: object = {}) => {
  let eaten = false;
  const e = { isTrusted: true, detail: 1, pointerType: 'touch', preventDefault() {}, stopImmediatePropagation() { eaten = true; }, ...o };
  for (const f of [...clickFns]) f(e);
  return eaten;
};

beforeEach(() => {
  vi.useFakeTimers();
  clickFns = []; onTop = null;
  win = {
    count: 0,
    addEventListener(name: string, f: never) { win.count++; if (name === 'click') clickFns.push(f); else downFns.push(f); },
    removeEventListener(name: string, f: never) { const l = name === 'click' ? clickFns : downFns; const i = l.indexOf(f); if (i >= 0) { l.splice(i, 1); win.count--; } },
  } as never;
  downFns = [];
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', { elementFromPoint: () => onTop });
});
let downFns: (() => void)[] = [];
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('touchPress', () => {
  it('ngón thứ hai chạm rồi nhấc trong nút → chạy một lần, dù không có click', () => {
    const fn = vi.fn(), el = button(), p = touchPress(fn);
    p.onPointerDown(ev(el));
    expect(fn).not.toHaveBeenCalled();
    p.onPointerUp(ev(el));
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('giao diện vẽ lại giữa chừng (bộ xử lý mới) vẫn nhận', () => {
    const fn = vi.fn(), el = button();
    touchPress(fn).onPointerDown(ev(el));
    touchPress(fn).onPointerUp(ev(el));
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('nuốt đúng MỘT cú click do chạm sinh ra, rồi gỡ hết listener', () => {
    const el = button(), p = touchPress(() => {});
    p.onPointerDown(ev(el)); p.onPointerUp(ev(el));
    expect(click()).toBe(true);
    expect(win.count).toBe(0);
    expect(click()).toBe(false);
  });
  it('không nuốt chuột, phím (detail 0), element.click() (isTrusted false); Safari không có pointerType thì vẫn nuốt', () => {
    const el = button(), p = touchPress(() => {});
    p.onPointerDown(ev(el)); p.onPointerUp(ev(el));
    expect(click({ pointerType: 'mouse' })).toBe(false);
    expect(click({ detail: 0, pointerType: '' })).toBe(false);
    expect(click({ isTrusted: false })).toBe(false);
    expect(click({ pointerType: undefined })).toBe(true);
  });
  it('lần chạm mới hoặc hết giờ → thôi nuốt', () => {
    const el = button(), p = touchPress(() => {});
    p.onPointerDown(ev(el)); p.onPointerUp(ev(el));
    [...downFns].forEach((f) => f());
    expect(click()).toBe(false);
    p.onPointerDown(ev(el)); p.onPointerUp(ev(el));
    vi.advanceTimersByTime(GHOST_CLICK_MS);
    expect(click()).toBe(false);
    expect(win.count).toBe(0);
  });
  it('chuột: bỏ qua pointer, chỉ chạy ở onClick', () => {
    const fn = vi.fn(), el = button(), p = touchPress(fn);
    p.onPointerDown(ev(el, { pointerType: 'mouse' })); p.onPointerUp(ev(el, { pointerType: 'mouse' }));
    expect(fn).not.toHaveBeenCalled();
    p.onClick();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(win.count).toBe(0);
  });
  it.each<[string, (p: ReturnType<typeof touchPress>, el: El) => void]>([
    ['trượt ra ngoài rồi quay lại', (p, el) => { p.onPointerMove(ev(el, { clientX: 190 })); p.onPointerMove(ev(el)); }],
    ['pointercancel', (p, el) => p.onPointerCancel(ev(el))],
    ['mất giữ ngón', (p, el) => p.onLostPointerCapture(ev(el))],
    ['nút bị tắt giữa chừng', (_p, el) => { el.disabled = true; }],
    ['lớp khác phủ lên nút', () => { onTop = {}; }],
  ])('hủy: %s', (_name, cancel) => {
    const fn = vi.fn(), el = button(), p = touchPress(fn);
    p.onPointerDown(ev(el)); cancel(p, el); p.onPointerUp(ev(el));
    expect(fn).not.toHaveBeenCalled();
    expect(win.count).toBe(0);
  });
  it('nhấc một ngón KHÁC, hoặc nút đang tắt → không chạy', () => {
    const fn = vi.fn(), el = button(), p = touchPress(fn);
    p.onPointerDown(ev(el)); p.onPointerUp(ev(el, { pointerId: 9 }));
    expect(fn).not.toHaveBeenCalled();
    const off = button({ disabled: true });
    p.onPointerDown(ev(off, { pointerId: 5 })); p.onPointerUp(ev(off, { pointerId: 5 }));
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('LookGestures.dropTouches', () => {
  it('ngón ma bị bỏ khi ngón đầu tiên mới chạm: một ngón lại là xoay, không phải chụm', () => {
    const g = new LookGestures(POINTER_INPUT);
    g.down(1, 'touch', 0, 0);                                   // mất pointerup
    g.dropTouches();
    g.down(2, 'touch', 300, 100);
    for (let x = 300; x > 200; x -= 10) g.move(2, x, 100);
    const v = g.take();
    expect(v.zoom).toBe(0);
    expect(v.dx).toBeLessThan(-20);
  });
  it('không đụng lần kéo bằng chuột', () => {
    const g = new LookGestures(POINTER_INPUT);
    g.down(7, 'mouse', 0, 0); g.down(1, 'touch', 0, 0);
    g.dropTouches();
    expect(g.active).toBe(1);
  });
});
