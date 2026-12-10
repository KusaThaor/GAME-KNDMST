/**
 * Nối logic hướng dẫn Album (systems/albumTour.ts) với giao diện: đặt tab/trang/nhịp khi mở Album, đổi nhịp khi bấm tab thật,
 * bỏ qua, dọn khi đóng. Lưu tiến trình qua `save_requested` mỗi lần cờ đổi.
 */
import { ALBUM_TOUR_TEXT } from '../../config/albumTour';
import type { SaveState } from '../../core/save';
import type { EventBus } from '../../core/eventBus';
import { albumTourOnTab, beginAlbumOpen, skipAlbumTour } from '../../systems/albumTour';
import type { UiState, UiStore } from '../../ui/game/store';

export interface AlbumTourRuntime {
  /** Album sắp mở (đã qua mọi chốt chặn của openPanel). */
  beforeOpen(mode: UiState['mode']): void;
  /** Người chơi vừa chọn một tab thật. */
  onTab(tab: 'story' | 'free'): void;
  skip(): void;
  /** Trạng thái giao diện cần xóa khi đóng Album (nhịp đang chờ vẫn nằm trong cờ hồ sơ). */
  readonly closed: Partial<UiState>;
}

export function createAlbumTourRuntime(deps: { save: SaveState; bus: EventBus; ui: UiStore }): AlbumTourRuntime {
  const { save, bus, ui } = deps;
  const persist = () => bus.emit('save_requested', { reason: 'album_tour' });
  return {
    beforeOpen(mode) {
      const plan = beginAlbumOpen(save, mode);
      if (!plan) { ui.set({ albumTour: null, albumRecall: null }); return; }
      if (plan.changed) persist();
      ui.set({ albumTab: plan.tab, albumPage: plan.page, albumTour: plan.tour, albumRecall: plan.recall ? ALBUM_TOUR_TEXT.recall : null, albumMessage: null });
    },
    onTab(tab) {
      const r = albumTourOnTab(save, ui.get().albumTour ?? null, tab);
      if (!r.changed) return;
      persist();
      ui.set({ albumTour: r.beat, albumRecall: null, ...(r.page ? { albumPage: r.page } : {}) });
    },
    skip() {
      if (!ui.get().albumTour) return;
      const r = skipAlbumTour(save);
      if (r.changed) persist();
      ui.set({ albumTour: null, albumRecall: null, albumPage: r.page });
    },
    closed: { albumTour: null, albumRecall: null, albumPage: null, noteViewer: null },
  };
}
