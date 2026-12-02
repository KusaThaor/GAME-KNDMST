/**
 * Toàn màn hình trên điện thoại — kiểm logic bằng trình duyệt giả (Chrome headless không kiểm được hết:
 * iPhone, vuốt thoát, trình duyệt từ chối).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enterFullscreen, FS_OPTOUT_KEY, fullscreenSupported, initFullscreen } from '../../src/game/fullscreen';

type Opts = { search?: string; webdriver?: boolean; phone?: boolean; enabled?: boolean | undefined; reject?: boolean; throws?: boolean; brokenStorage?: boolean };

function fakeBrowser(o: Opts = {}) {
  const store = new Map<string, string>();
  const request = vi.fn((_opts?: unknown) => {
    if (o.throws) throw new Error('sync');
    return o.reject ? Promise.reject(new Error('denied')) : Promise.resolve();
  });
  const lock = vi.fn((_dir: string) => (o.reject ? Promise.reject(new Error('no lock')) : Promise.resolve()));
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), {
    fullscreenEnabled: 'enabled' in o ? o.enabled : true,
    fullscreenElement: null as unknown,
    documentElement: { requestFullscreen: request },
  });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('location', { search: o.search ?? '' });
  vi.stubGlobal('navigator', { webdriver: o.webdriver ?? false });
  vi.stubGlobal('screen', { orientation: { lock } });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse) and (hover: none)' && (o.phone ?? true) }));
  const guard = () => { if (o.brokenStorage) throw new Error('blocked'); };
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => { guard(); return store.get(k) ?? null; },
    setItem: (k: string, v: string) => { guard(); store.set(k, v); },
    removeItem: (k: string) => { guard(); store.delete(k); },
  });
  const pointerUp = (pointerType: string) => win.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType }));
  const fsChange = (element: unknown) => { doc.fullscreenElement = element; doc.dispatchEvent(new Event('fullscreenchange')); };
  return { request, lock, store, doc, pointerUp, fsChange };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

let stop: () => void = () => {};
beforeEach(() => { stop = () => {}; });
afterEach(() => { stop(); vi.unstubAllGlobals(); });

describe('điều kiện bật', () => {
  it('điện thoại cảm ứng + trình duyệt cho phép → bật', () => {
    fakeBrowser();
    expect(fullscreenSupported()).toBe(true);
  });
  it.each<[string, Opts]>([
    ['laptop (có chuột)', { phone: false }],
    ['iPhone: fullscreenEnabled false', { enabled: false }],
    ['iPhone: không có fullscreenEnabled', { enabled: undefined }],
    ['đang chạy dưới Playwright', { webdriver: true }],
    ['?fullscreen=0', { search: '?play=1&fullscreen=0' }],
  ])('tắt: %s', (_name, o) => {
    fakeBrowser(o);
    expect(fullscreenSupported()).toBe(false);
  });
  it('?fullscreen=1 ép bật dưới Playwright, nhưng không ép được laptop', () => {
    fakeBrowser({ webdriver: true, search: '?fullscreen=1' });
    expect(fullscreenSupported()).toBe(true);
    fakeBrowser({ webdriver: true, search: '?fullscreen=1', phone: false });
    expect(fullscreenSupported()).toBe(false);
  });
});

describe('lần chạm đầu', () => {
  it('chạm đầu: bật toàn màn (ẩn thanh điều hướng) rồi khóa ngang; chạm sau không gọi lại', async () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('touch');
    await settle();
    expect(b.request).toHaveBeenCalledTimes(1);
    expect(b.request).toHaveBeenCalledWith({ navigationUI: 'hide' });
    expect(b.lock).toHaveBeenCalledWith('landscape');
    b.pointerUp('touch');
    expect(b.request).toHaveBeenCalledTimes(1);
  });
  it('chuột / bút không tính; lần chạm tay sau đó vẫn bật', () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('mouse');
    b.pointerUp('pen');
    expect(b.request).not.toHaveBeenCalled();
    b.pointerUp('touch');
    expect(b.request).toHaveBeenCalledTimes(1);
  });
  it('không đủ điều kiện → không nghe gì', () => {
    const b = fakeBrowser({ enabled: false });
    stop = initFullscreen();
    b.pointerUp('touch');
    b.fsChange(null);
    expect(b.request).not.toHaveBeenCalled();
    expect(b.store.size).toBe(0);
  });
  it('đã từng vuốt thoát → lần chạm đầu không tự bật', () => {
    const b = fakeBrowser();
    b.store.set(FS_OPTOUT_KEY, '1');
    stop = initFullscreen();
    b.pointerUp('touch');
    expect(b.request).not.toHaveBeenCalled();
  });
});

describe('thoát và vào lại', () => {
  it('thoát toàn màn → ghi optout, không tự bật lại', () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('touch');
    b.fsChange({});
    expect(b.store.has(FS_OPTOUT_KEY)).toBe(false);
    b.fsChange(null);
    expect(b.store.get(FS_OPTOUT_KEY)).toBe('1');
    b.pointerUp('touch');
    expect(b.request).toHaveBeenCalledTimes(1);
  });
  it('bấm nút ⛶ → bỏ cờ optout và bật lại + khóa ngang', async () => {
    const b = fakeBrowser();
    b.store.set(FS_OPTOUT_KEY, '1');
    enterFullscreen();
    await settle();
    expect(b.store.has(FS_OPTOUT_KEY)).toBe(false);
    expect(b.request).toHaveBeenCalledTimes(1);
    expect(b.lock).toHaveBeenCalledWith('landscape');
  });
});

describe('lỗi thì im lặng', () => {
  it.each<[string, Opts]>([
    ['trình duyệt từ chối', { reject: true }],
    ['requestFullscreen ném lỗi', { throws: true }],
    ['localStorage bị chặn', { brokenStorage: true }],
  ])('%s', async (_name, o) => {
    const b = fakeBrowser(o);
    stop = initFullscreen();
    expect(() => { b.pointerUp('touch'); b.fsChange({}); b.fsChange(null); enterFullscreen(); }).not.toThrow();
    await settle();                                       // promise bị từ chối mà không bắt → vitest báo đỏ
    expect(b.request).toHaveBeenCalled();
  });
});
