/** Cảnh 3D ngừng vẽ khi bị che kín: đúng bảng, đúng loại máy, chờ bảng mở xong, bỏ che là vẽ ngay. */
import { describe, expect, it } from 'vitest';
import { COVER_SETTLE_MS, createRenderPause, panelCoversScene } from '../../src/game/renderPause';
import type { UiState } from '../../src/ui/game/store';

type Cover = Pick<UiState, 'minigame' | 'panel' | 'camera'>;
const st = (p: Partial<Cover> = {}): Cover => ({ minigame: null, panel: null, camera: null, ...p });
const review = { review: { url: 'x' } } as unknown as UiState['camera'];
const aiming = { review: null } as unknown as UiState['camera'];

function rig(touch: boolean) {
  let s = st(), gate = false, paused = false;
  const step = createRenderPause({ ui: () => s, touchPrimary: () => touch, gateShowing: () => gate, setPaused: (p) => { paused = p; } });
  return {
    ui: (n: Partial<Cover>) => { s = st(n); }, gate: (g: boolean) => { gate = g; },
    run(ms: number) { for (let t = 0; t < ms; t += 20) step(0.02); return paused; },
    frame() { step(0.016); return paused; },
  };
}

describe('bảng che kín cảnh', () => {
  it('cảm ứng: Album, Tiệm, Tủ đồ, màn xem ảnh; KHÔNG tính hộp 3D, trang trí, điện thoại, menu, khung ngắm', () => {
    for (const panel of ['album', 'shop', 'wardrobe'] as const) expect(panelCoversScene(st({ panel }), true), panel).toBe(true);
    expect(panelCoversScene(st({ camera: review }), true)).toBe(true);
    expect(panelCoversScene(st({ camera: aiming }), true)).toBe(false);
    for (const panel of [null, 'box', 'box3d', 'phone', 'menu', 'journal', 'room_decor', 'vault', 'book'] as const) expect(panelCoversScene(st({ panel }), true), String(panel)).toBe(false);
  });
  it('laptop: không bảng nào làm cảnh ngừng vẽ', () => {
    for (const panel of ['album', 'shop', 'wardrobe'] as const) expect(panelCoversScene(st({ panel }), false)).toBe(false);
    expect(panelCoversScene(st({ camera: review }), false)).toBe(false);
  });
});

describe('ngừng / vẽ tiếp', () => {
  it('chờ bảng mở xong mới ngừng; đóng bảng là vẽ lại ngay khung đó', () => {
    const r = rig(true);
    r.ui({ panel: 'album' });
    expect(r.run(COVER_SETTLE_MS - 100)).toBe(false);
    expect(r.run(200)).toBe(true);
    r.ui({});
    expect(r.frame()).toBe(false);
    r.ui({ panel: 'shop' });                      // mở lại: chờ từ đầu
    expect(r.frame()).toBe(false);
  });
  it('màn nhắc xoay: ngừng khi đang hiện, xoay lại là vẽ ngay', () => {
    const r = rig(true);
    r.gate(true);
    expect(r.run(COVER_SETTLE_MS + 100)).toBe(true);
    r.gate(false);
    expect(r.frame()).toBe(false);
  });
  it('minigame: ngừng ngay trên mọi máy (như cũ)', () => {
    const r = rig(false);
    r.ui({ minigame: {} as UiState['minigame'] });
    expect(r.frame()).toBe(true);
    r.ui({});
    expect(r.frame()).toBe(false);
  });
});
