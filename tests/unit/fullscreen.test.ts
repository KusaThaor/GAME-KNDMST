/**
 * Toàn màn hình trên điện thoại — kiểm logic bằng trình duyệt giả (Chrome headless không kiểm được hết:
 * iPhone, vuốt thoát, trình duyệt từ chối).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FS_EXIT_CONFIRM_MS, FS_SHARE_MS } from '../../src/config/mobile';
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
    visibilityState: 'visible' as 'visible' | 'hidden',
    documentElement: { requestFullscreen: request },
  });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('location', { search: o.search ?? '' });
  vi.stubGlobal('navigator', { webdriver: o.webdriver ?? false });
  vi.stubGlobal('screen', { orientation: { lock } });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse) and (hover: none)' && (o.phone ?? true) }));
  const guard = () => { if (o.brokenStorage) throw new Error('blocked'); };
  const mem = (m: Map<string, string>) => ({
    getItem: (k: string) => { guard(); return m.get(k) ?? null; },
    setItem: (k: string, v: string) => { guard(); m.set(k, v); },
    removeItem: (k: string) => { guard(); m.delete(k); },
  });
  const legacy = new Map<string, string>();
  vi.stubGlobal('sessionStorage', mem(store));          // nơi nhớ opt-out (chỉ trong phiên)
  vi.stubGlobal('localStorage', mem(legacy));           // bản cũ: chỉ được dọn, không được ghi
  const visibility = (state: 'visible' | 'hidden') => { doc.visibilityState = state; doc.dispatchEvent(new Event('visibilitychange')); };
  const pointerUp = (pointerType: string) => win.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType }));
  const fsChange = (element: unknown) => { doc.fullscreenElement = element; doc.dispatchEvent(new Event('fullscreenchange')); };
  return { request, lock, store, legacy, doc, pointerUp, fsChange, visibility };
}
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };   // timer giả → chỉ xả microtask

let stop: () => void = () => {};
beforeEach(() => { stop = () => {}; vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }); });
afterEach(() => { stop(); vi.unstubAllGlobals(); vi.useRealTimers(); });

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
  it('người chơi chủ động thoát khi trang đang hiện → opt-out trong phiên (sessionStorage), không tự bật lại', () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('touch');
    b.fsChange({});
    expect(b.store.has(FS_OPTOUT_KEY)).toBe(false);
    vi.advanceTimersByTime(5000);
    b.fsChange(null);
    expect(b.store.has(FS_OPTOUT_KEY)).toBe(false);        // còn đang chờ xác nhận
    vi.advanceTimersByTime(FS_EXIT_CONFIRM_MS);
    expect(b.store.get(FS_OPTOUT_KEY)).toBe('1');
    expect(b.legacy.size).toBe(0);                         // không ghi localStorage nữa
    b.pointerUp('touch');
    expect(b.request).toHaveBeenCalledTimes(1);
  });
  it('trang bị ẩn (đổi app / khóa màn) rồi thoát toàn màn → KHÔNG opt-out; quay lại + chạm → vào toàn màn và khóa ngang', async () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('touch');
    await settle();
    expect(b.request).toHaveBeenCalledTimes(1);
    b.fsChange({});
    b.visibility('hidden');
    b.fsChange(null);
    expect(b.store.has(FS_OPTOUT_KEY)).toBe(false);
    b.visibility('visible');
    b.pointerUp('mouse');
    expect(b.request).toHaveBeenCalledTimes(1);
    b.pointerUp('touch');
    await settle();
    expect(b.request).toHaveBeenCalledTimes(2);
    expect(b.lock).toHaveBeenCalledTimes(2);
    expect(b.lock).toHaveBeenLastCalledWith('landscape');
  });
  it('thoát toàn màn ngay sau khi trang vừa hiện lại (≤ 1 s) → không tính là chủ động', () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.visibility('hidden');
    b.visibility('visible');
    vi.advanceTimersByTime(300);
    b.fsChange(null);
    expect(b.store.has(FS_OPTOUT_KEY)).toBe(false);
    vi.advanceTimersByTime(2000);
    b.fsChange(null);
    vi.advanceTimersByTime(FS_EXIT_CONFIRM_MS);
    expect(b.store.get(FS_OPTOUT_KEY)).toBe('1');
  });
  it('thoát trước, 100 ms sau trang mới ẩn (tắt màn hình) → không opt-out; quay lại + chạm → vào lại + khóa', async () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('touch');
    await settle();
    b.fsChange({});
    vi.advanceTimersByTime(5000);
    b.fsChange(null);
    vi.advanceTimersByTime(100);
    b.visibility('hidden');
    vi.advanceTimersByTime(5000);
    expect(b.store.has(FS_OPTOUT_KEY)).toBe(false);
    b.visibility('visible');
    b.pointerUp('touch');
    await settle();
    expect(b.request).toHaveBeenCalledTimes(2);
    expect(b.lock).toHaveBeenCalledTimes(2);
  });
  it('trong lúc chờ xác nhận, chạm không kéo người vừa thoát vào lại; hết chờ vẫn hiện → opt-out', () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('touch');
    b.fsChange({});
    vi.advanceTimersByTime(5000);
    b.fsChange(null);
    b.pointerUp('touch');
    expect(b.request).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(FS_EXIT_CONFIRM_MS);
    expect(b.store.get(FS_OPTOUT_KEY)).toBe('1');
  });
  it('bấm nút ⛶ trong lúc chờ → hủy việc chờ, không opt-out', async () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('touch');
    b.fsChange({});
    vi.advanceTimersByTime(5000);
    b.fsChange(null);
    enterFullscreen();
    vi.advanceTimersByTime(FS_EXIT_CONFIRM_MS * 2);
    await settle();
    expect(b.store.has(FS_OPTOUT_KEY)).toBe(false);
    expect(b.request).toHaveBeenCalledTimes(2);
  });
  it('đã opt-out thì trang hiện lại cũng không gắn lại listener', () => {
    const b = fakeBrowser();
    b.store.set(FS_OPTOUT_KEY, '1');
    stop = initFullscreen();
    b.visibility('hidden');
    b.visibility('visible');
    b.pointerUp('touch');
    expect(b.request).not.toHaveBeenCalled();
  });
  it('khóa opt-out cũ trong localStorage bị xóa một lần và không còn ảnh hưởng', () => {
    const b = fakeBrowser();
    b.legacy.set(FS_OPTOUT_KEY, '1');
    stop = initFullscreen();
    expect(b.legacy.has(FS_OPTOUT_KEY)).toBe(false);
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

describe('nút "Xoay ngang & Toàn màn hình": một yêu cầu dùng chung + báo kết quả', () => {
  it('lần chạm đầu (pointerup) rồi click của nút → chỉ MỘT lần xin toàn màn và MỘT lần khóa, cả hai nhận cùng kết quả', async () => {
    const b = fakeBrowser();
    stop = initFullscreen();
    b.pointerUp('touch');
    const fromButton = enterFullscreen();
    expect(b.request).toHaveBeenCalledTimes(1);
    expect(await fromButton).toBe('ok');
    expect(b.lock).toHaveBeenCalledTimes(1);
  });
  it('xin ngay trong thao tác (đồng bộ), không đợi lượt sau', () => {
    const b = fakeBrowser();
    void enterFullscreen();
    expect(b.request).toHaveBeenCalledTimes(1);
  });
  it('đã toàn màn nhưng đang dọc: không xin lại, vẫn khóa ngang lại mỗi lần bấm', async () => {
    const b = fakeBrowser();
    b.doc.fullscreenElement = {};
    expect(await enterFullscreen()).toBe('ok');
    expect(await enterFullscreen()).toBe('ok');
    expect(b.request).not.toHaveBeenCalled();
    expect(b.lock).toHaveBeenCalledTimes(2);
  });
  it('bị từ chối → "denied", bấm lại thì xin lại', async () => {
    const b = fakeBrowser({ reject: true });
    expect(await enterFullscreen()).toBe('denied');
    expect(b.lock).not.toHaveBeenCalled();
    await settle();
    expect(await enterFullscreen()).toBe('denied');
    expect(b.request).toHaveBeenCalledTimes(2);
  });
  it('requestFullscreen ném lỗi ngay → "denied"', async () => {
    fakeBrowser({ throws: true });
    expect(await enterFullscreen()).toBe('denied');
  });
  it('vào được nhưng máy không cho khóa (từ chối, hoặc không có hàm lock như iPad) → "unlocked"', async () => {
    const b = fakeBrowser();
    b.lock.mockImplementation(() => Promise.reject(new Error('NotSupportedError')));
    expect(await enterFullscreen()).toBe('unlocked');
    await settle();
    vi.stubGlobal('screen', { orientation: {} });
    expect(await enterFullscreen()).toBe('unlocked');
  });
  it('yêu cầu bị treo (WebView không trả lời) → sau một lúc bấm lại vẫn xin được', async () => {
    const b = fakeBrowser();
    const free: (() => void)[] = [];
    b.request.mockImplementation(() => new Promise<void>((ok) => { free.push(ok); }));
    void enterFullscreen();
    void enterFullscreen();
    expect(b.request).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(FS_SHARE_MS);
    void enterFullscreen();
    expect(b.request).toHaveBeenCalledTimes(2);
    free.forEach((ok) => ok());                            // dọn để không rò sang ca sau
    await settle();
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
