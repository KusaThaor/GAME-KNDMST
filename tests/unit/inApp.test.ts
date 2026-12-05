/** Nhận ra trình duyệt nhúng trong app, link intent mở Chrome, lời mời (nhớ trong phiên, laptop/bot không bật), thẻ iPhone. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chromeIntentUrl, detectInApp } from '../../src/game/inApp';

const WV = 'Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const IN_APP: [string, string, string | null, string | null][] = [
  ['Messenger Android', `${WV} [FB_IAB/MESSENGER;FBAV/455.0.0.36.109;]`, 'messenger', 'android'],
  ['Messenger Android (Orca)', `${WV} [FB_IAB/Orca-Android;FBAV/455.0.0.36.109;]`, 'messenger', 'android'],
  ['Messenger iPhone', `${IOS} [FBAN/MessengerForiOS;FBAV/452.0.0.33.109;FBBV/587;FBDV/iPhone14,5]`, 'messenger', 'ios'],
  ['Facebook Android', `${WV} [FB_IAB/FB4A;FBAV/462.0.0.47.85;]`, 'facebook', 'android'],
  ['Facebook iPhone', `${IOS} [FBAN/FBIOS;FBAV/461.0.0.40.104;FBBV/594]`, 'facebook', 'ios'],
  ['Instagram Android', `${WV} Instagram 330.0.0.40.92 Android (33/13; 450dpi)`, 'instagram', 'android'],
  ['Instagram iPhone', `${IOS} Instagram 330.0.3.29.96 (iPhone14,5; iOS 17_4)`, 'instagram', 'ios'],
  ['Threads Android', `${WV} Barcelona 330.0.0.40.92 Android`, 'threads', 'android'],
  ['Threads iPhone', `${IOS} Barcelona 330.0.3.29.96 (iPhone14,5; iOS 17_4)`, 'threads', 'ios'],
  ['Threads iPhone kèm nhãn Instagram', `${IOS} Instagram 330.0.3.29.96 Barcelona 330.0.3`, 'threads', 'ios'],
  ['Zalo Android', `${WV} Zalo android/12110 ZaloTheme/light ZaloLanguage/vi`, 'zalo', 'android'],
  ['Zalo iPhone', `${IOS} Zalo iOS/445 ZaloTheme/light ZaloLanguage/vn`, 'zalo', 'ios'],
  ['TikTok Android', `${WV} trill_330504 BytedanceWebview/d8a21c6`, 'tiktok', 'android'],
  ['TikTok iPhone', `${IOS} musical_ly_33.5.0 JsSdk/2.0 NetType/WIFI`, 'tiktok', 'ios'],
  ['Line iPhone', `${IOS} Safari Line/13.4.1`, 'line', 'ios'],
  ['WebView Android không rõ app', WV, 'webview', 'android'],
  ['Chrome Android', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36', null, null],
  ['Samsung Internet', 'Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-A536E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36', null, null],
  ['Safari iPhone', `${IOS.replace('Mobile', 'Version/17.4 Mobile')} Safari/604.1`, null, null],
  ['Chrome iPhone', `${IOS.replace('Mobile', 'CriOS/124.0.6367.88 Mobile')} Safari/604.1`, null, null],
  ['Zalo PC (máy tính)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ZaloPC/24.5.2 Chrome/118.0.0.0 Safari/537.36', null, null],
  ['Safari Mac', `${MAC} Version/17.4 Safari/605.1.15`, null, null],
  ['Facebook trên Mac không cảm ứng', `${MAC} [FBAN/FBIOS;FBAV/461]`, null, null],
];

describe('detectInApp', () => {
  it.each(IN_APP)('%s', (_name, ua, app, platform) => {
    expect(detectInApp(ua)).toEqual(app ? { app, platform } : null);
  });
  it('iPad xin bản máy tính: UA Macintosh nhưng có cảm ứng → ios', () => {
    expect(detectInApp(`${MAC} [FBAN/FBIOS;FBAV/461]`, 5)).toEqual({ app: 'facebook', platform: 'ios' });
  });
});

describe('chromeIntentUrl', () => {
  const parts = (s: string) => {
    const m = /^intent:\/\/([^#]+)#Intent;scheme=(\w+);package=com\.android\.chrome;S\.browser_fallback_url=([^;]+);end$/.exec(s)!;
    return { target: m[1], scheme: m[2], fallback: decodeURIComponent(m[3]) };
  };
  it('giữ đường dẫn + tham số, link dự phòng giải mã ra đúng trang cũ', () => {
    expect(parts(chromeIntentUrl('https://vung-ky-uc.vercel.app/?play=1&ref=a%26b;c')!)).toEqual({
      target: 'vung-ky-uc.vercel.app/?play=1&ref=a%26b;c', scheme: 'https', fallback: 'https://vung-ky-uc.vercel.app/?play=1&ref=a%26b;c',
    });
  });
  it('chữ có dấu được mã hóa; bỏ phần # (trùng cú pháp intent); giữ cổng và http', () => {
    const p = parts(chromeIntentUrl('http://localhost:5174/chơi?tên=Tí#Intent;package=evil;end')!);
    expect(p.target).toBe('localhost:5174/ch%C6%A1i?t%C3%AAn=T%C3%AD');
    expect(p.scheme).toBe('http');
    expect(p.fallback).toBe(`http://${p.target}`);
  });
  it.each(['javascript:alert(1)', 'file:///sdcard/a.html', 'about:blank', 'không phải link'])('không phải http/https: %s → null', (href) => {
    expect(chromeIntentUrl(href)).toBeNull();
  });
});

describe('lời mời', () => {
  const ZALO = `${WV} Zalo android/12110`;
  async function setup(o: { ua?: string; search?: string; webdriver?: boolean; phone?: boolean; broken?: boolean; saved?: boolean } = {}) {
    const store = new Map<string, string>(o.saved ? [['vku.inapp.dismissed', '1']] : []);
    const guard = () => { if (o.broken) throw new Error('blocked'); };
    vi.stubGlobal('location', { search: o.search ?? '' });
    vi.stubGlobal('navigator', { userAgent: o.ua ?? ZALO, maxTouchPoints: 5, webdriver: o.webdriver ?? false });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse) and (hover: none)' && (o.phone ?? true) }));
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => { guard(); return store.get(k) ?? null; }, setItem: (k: string, v: string) => { guard(); store.set(k, v); } });
    const doc = Object.assign(new EventTarget(), { fullscreenElement: null as unknown });
    vi.stubGlobal('document', doc);
    vi.resetModules();
    return { store, doc, m: await import('../../src/game/inApp') };
  }
  afterEach(() => vi.unstubAllGlobals());

  it('laptop, bot kiểm thử, ?inapp=0 → không bật; ?inapp=1 → bật được dưới bot nhưng không bật được laptop', async () => {
    expect((await setup()).m.currentInApp()).toEqual({ app: 'zalo', platform: 'android' });
    expect((await setup({ phone: false })).m.currentInApp()).toBeNull();
    expect((await setup({ webdriver: true })).m.currentInApp()).toBeNull();
    expect((await setup({ search: '?inapp=0' })).m.currentInApp()).toBeNull();
    expect((await setup({ search: '?inapp=1', webdriver: true })).m.currentInApp()).toEqual({ app: 'zalo', platform: 'android' });
    expect((await setup({ search: '?inapp=1', webdriver: true, ua: `${IOS} Safari/604.1` })).m.currentInApp()).toEqual({ app: 'webview', platform: 'ios' });
    expect((await setup({ search: '?inapp=1', phone: false })).m.currentInApp()).toBeNull();
  });
  it('thẻ đầu game chờ tới khi người chơi chọn; chọn ở màn nhắc xoay cũng đóng thẻ; nhớ trong phiên', async () => {
    const { m, store } = await setup();
    const redraw = vi.fn();
    m.watchInApp(redraw);
    let done = false;
    const wait = m.offerInAppCard().then(() => { done = true; });
    await Promise.resolve();
    expect(done).toBe(false);
    expect(m.inAppCardOpen()).toBe(true);
    expect(redraw).toHaveBeenCalledTimes(1);
    m.dismissInApp();
    await wait;
    expect(m.inAppCardOpen()).toBe(false);
    expect(redraw).toHaveBeenCalledTimes(2);
    expect(store.get('vku.inapp.dismissed')).toBe('1');
    await m.offerInAppCard();                                   // lần sau: không chờ nữa
  });
  it('app cho toàn màn hình: đã vào thì khỏi hỏi; vào ngay sau khi thẻ hiện thì thẻ tự đóng, không ghi là đã từ chối', async () => {
    const a = await setup();
    a.doc.fullscreenElement = {};
    await a.m.offerInAppCard();
    const b = await setup();
    const wait = b.m.offerInAppCard();
    b.doc.dispatchEvent(new Event('fullscreenchange'));
    expect(b.m.inAppCardOpen()).toBe(true);
    b.doc.fullscreenElement = {};
    b.doc.dispatchEvent(new Event('fullscreenchange'));
    await wait;
    expect(b.m.inAppCardOpen()).toBe(false);
    expect(b.store.size).toBe(0);
  });
  it('trình duyệt thường / đã đóng trong phiên → không chờ', async () => {
    await (await setup({ ua: IN_APP.find((r) => r[0].startsWith('Chrome Android'))![1] })).m.offerInAppCard();
    const { m } = await setup({ saved: true });
    expect(m.inAppDismissed()).toBe(true);
    await m.offerInAppCard();
  });
  it('sessionStorage bị chặn → vẫn đóng được tới khi tải lại', async () => {
    const { m } = await setup({ broken: true });
    expect(m.inAppDismissed()).toBe(false);
    expect(() => m.dismissInApp()).not.toThrow();
    expect(m.inAppDismissed()).toBe(true);
  });
  it('iPhone: trình duyệt nhúng không được mời "Thêm vào Màn hình chính"; Safari thì có; ?a2hs=1 vẫn ép', async () => {
    const run = async (ua: string, search = '') => { await setup({ ua, search }); return (await import('../../src/game/a2hs')).a2hsApplicable(); };
    expect(await run(`${IOS.replace('Mobile', 'Version/17.4 Mobile')} Safari/604.1`)).toBe(true);
    expect(await run(`${IOS} Zalo iOS/445`)).toBe(false);
    expect(await run(`${IOS} [FBAN/FBIOS;FBAV/461]`)).toBe(false);
    expect(await run(`${IOS} Zalo iOS/445`, '?a2hs=1')).toBe(true);
    expect(await run(ZALO)).toBe(false);
  });
});
