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

function optedOut(): boolean {
  try { return localStorage.getItem(FS_OPTOUT_KEY) === '1'; } catch { return false; }
}
function setOptOut(on: boolean): void {
  try {
    if (on) localStorage.setItem(FS_OPTOUT_KEY, '1');
    else localStorage.removeItem(FS_OPTOUT_KEY);
  } catch { /* bộ nhớ bị chặn: chỉ mất việc nhớ lựa chọn */ }
}

/** Phải gọi ngay trong thao tác của người chơi (chạm / bấm), trình duyệt mới cho vào toàn màn. */
export function enterFullscreen(): void {
  setOptOut(false);
  try {
    document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      // `lock` chưa có trong kiểu DOM của TypeScript
      .then(() => (screen.orientation as ScreenOrientation & { lock(o: 'landscape'): Promise<void> }).lock('landscape'))
      .catch(() => {});
  } catch { /* trình duyệt không hỗ trợ */ }
}

/**
 * Gọi một lần lúc mở game: lần chạm tay đầu tiên bật toàn màn; người chơi thoát ra thì nhớ lại, không tự bật nữa.
 * Trả về hàm gỡ.
 */
export function initFullscreen(): () => void {
  if (!fullscreenSupported()) return () => {};
  // nghe ở pha capture: lớp giao diện nào chặn sự kiện cũng không nuốt mất lần chạm đầu
  const onUp = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    window.removeEventListener('pointerup', onUp, CAPTURE);
    if (!optedOut() && !document.fullscreenElement) enterFullscreen();
  };
  const onChange = () => { if (!document.fullscreenElement) setOptOut(true); };
  window.addEventListener('pointerup', onUp, CAPTURE);
  document.addEventListener('fullscreenchange', onChange);
  return () => {
    window.removeEventListener('pointerup', onUp, CAPTURE);
    document.removeEventListener('fullscreenchange', onChange);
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
