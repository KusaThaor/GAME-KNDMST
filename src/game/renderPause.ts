/**
 * Khi nào cảnh 3D được NGỪNG VẼ (logic game vẫn chạy): lúc có thứ che kín nó.
 * - Minigame: mọi máy (như trước nay).
 * - Album, Tiệm, Tủ đồ, màn xem ảnh vừa chụp: CHỈ máy cảm ứng. Trên laptop bảng không che kín, cảnh quanh bảng phải sống như cũ.
 * - Màn nhắc xoay: khi nó đang hiện thật trên trang.
 * Hộp 3D, trang trí phòng, thoại, điện thoại, menu, bản đồ… luôn vẽ.
 * Khung hình cuối vẫn nằm trên canvas (nhìn thấy quanh mép bảng); bỏ che là vẽ tiếp ngay trong khung đó.
 */
import type { UiState } from '../ui/game/store';

/** Bảng che kín cảnh trên màn cảm ứng. */
const COVERING_PANELS: ReadonlySet<UiState['panel']> = new Set<UiState['panel']>(['album', 'shop', 'wardrobe']);

/** Che đủ lâu mới ngừng vẽ: để bảng mở xong và camera (vd. đang rời hộp 3D) kịp về chỗ, lúc đóng không bị nhảy hình. */
export const COVER_SETTLE_MS = 600;

type CoverState = Pick<UiState, 'minigame' | 'panel' | 'camera'>;

/** Bảng/màn đang mở có che kín cảnh không (chưa tính minigame và màn nhắc xoay). */
export function panelCoversScene(s: CoverState, touchPrimary: boolean): boolean {
  return touchPrimary && (!!s.camera?.review || COVERING_PANELS.has(s.panel));
}

export interface RenderPauseDeps {
  ui: () => CoverState;
  /** Con trỏ chính là ngón tay (loại máy, không phải thiết bị vừa dùng). */
  touchPrimary: () => boolean;
  /** Màn nhắc xoay đang hiện thật. */
  gateShowing: () => boolean;
  setPaused: (paused: boolean) => void;
}

/** Gọi mỗi khung hình, TRƯỚC khi vẽ. */
export function createRenderPause(d: RenderPauseDeps): (dt: number) => void {
  let coveredMs = 0;
  return (dt) => {
    const s = d.ui();
    const covered = panelCoversScene(s, d.touchPrimary()) || d.gateShowing();
    coveredMs = covered ? coveredMs + dt * 1000 : 0;
    d.setPaused(!!s.minigame || coveredMs >= COVER_SETTLE_MS);
  };
}

/** Dò màn nhắc xoay (RotateGate.tsx) mà không đụng vào nó; chỉ tìm trong trang khi máy đang dọc. */
export function createGateProbe(): () => boolean {
  const portrait = window.matchMedia('(orientation: portrait)');
  return () => portrait.matches && document.querySelector('[data-testid="rotate-gate"]') !== null;
}
