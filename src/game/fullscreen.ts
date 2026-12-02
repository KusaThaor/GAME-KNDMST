import { FS_RESUME_GRACE_MS, resolveOrientationLock, type OrientationLockDir } from '../config/mobile';

/**
 * Toàn màn hình trên điện thoại (Android Chrome ẩn thanh địa chỉ + khóa ngang).
 * iPhone Safari không có `document.fullscreenEnabled === true` → tự bỏ qua. Mọi lỗi đều bỏ qua im lặng.
 * `?fullscreen=0` tắt hẳn; `?fullscreen=1` ép bật dưới Playwright (vẫn cần máy cảm ứng).
 */
export const FS_OPTOUT_KEY = 'vku.fs.optout';
/** Dạng object: `EventTarget` của Node (test đơn vị) không gỡ được listener nếu truyền `true`. */
const CAPTURE = { capture: true };

export function fullscreenSupported(): boolean {
  const flag = new URLSearchParams(location.search).get('fullscreen');
  if (flag === '0' || (navigator.webdriver === true && flag !== '1')) return false;
  return document.fullscreenEnabled === true && matchMedia('(pointer: coarse) and (hover: none)').matches;
}

/** Chỉ nhớ trong phiên (sessionStorage): mở lại game ở lần sau thì lại tự vào toàn màn. */
function optedOut(): boolean {
  try { return sessionStorage.getItem(FS_OPTOUT_KEY) === '1'; } catch { return false; }
}
function setOptOut(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(FS_OPTOUT_KEY, '1');
    else sessionStorage.removeItem(FS_OPTOUT_KEY);
  } catch { /* bộ nhớ bị chặn: chỉ mất việc nhớ lựa chọn */ }
}
/** Bản cũ lưu vĩnh viễn vào localStorage làm người chơi mất toàn màn mãi mãi → dọn một lần. */
function dropLegacyOptOut(): void {
  try { localStorage.removeItem(FS_OPTOUT_KEY); } catch { /* bị chặn */ }
}

/** Phải gọi ngay trong thao tác của người chơi (chạm / bấm), trình duyệt mới cho vào toàn màn. Vào xong thì khóa hướng màn. */
export function enterFullscreen(): void {
  setOptOut(false);
  try {
    document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        const dir = resolveOrientationLock();
        // `lock` chưa có trong kiểu DOM của TypeScript
        if (dir) return (screen.orientation as ScreenOrientation & { lock(o: OrientationLockDir): Promise<void> }).lock(dir);
      })
      .catch(() => {});
  } catch { /* trình duyệt không hỗ trợ */ }
}

/**
 * Gọi một lần lúc mở game: lần chạm tay đầu tiên bật toàn màn.
 * Chỉ khi người chơi CHỦ ĐỘNG thoát (trang đang hiện và không phải vừa hiện lại) mới nhớ trong phiên và thôi tự bật.
 * Thoát do chuyển app / khóa màn: khi trang hiện lại, lần chạm kế tiếp lại bật toàn màn.
 * Trả về hàm gỡ.
 */
export function initFullscreen(): () => void {
  if (!fullscreenSupported()) return () => {};
  dropLegacyOptOut();
  let shownAt = -Infinity;                                 // lần cuối trang chuyển sang hiện
  let armed = false;
  // nghe ở pha capture: lớp giao diện nào chặn sự kiện cũng không nuốt mất lần chạm đầu
  const onUp = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    disarm();
    if (!optedOut() && !document.fullscreenElement) enterFullscreen();
  };
  const arm = () => { if (!armed) { armed = true; window.addEventListener('pointerup', onUp, CAPTURE); } };
  const disarm = () => { armed = false; window.removeEventListener('pointerup', onUp, CAPTURE); };
  const onChange = () => {
    if (document.fullscreenElement) return;
    if (document.visibilityState === 'visible' && Date.now() - shownAt > FS_RESUME_GRACE_MS) setOptOut(true);
  };
  const onVisibility = () => {
    if (document.visibilityState !== 'visible') return;
    shownAt = Date.now();
    if (!document.fullscreenElement && !optedOut()) arm();
  };
  arm();
  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    disarm();
    document.removeEventListener('fullscreenchange', onChange);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** Báo cho giao diện biết nút ⛶ có nên hiện không (đủ điều kiện và đang KHÔNG toàn màn). Trả về hàm gỡ. */
export function watchFullscreenButton(show: (visible: boolean) => void): () => void {
  if (!fullscreenSupported()) { show(false); return () => {}; }
  const update = () => show(!document.fullscreenElement);
  document.addEventListener('fullscreenchange', update);
  update();
  return () => document.removeEventListener('fullscreenchange', update);
}
