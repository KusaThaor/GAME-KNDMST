/**
 * GDD Trang 1 v0.4 §11 / §11.1 — logic thuần của lời hồi tưởng + hướng dẫn hai phần Album (không đụng giao diện).
 *
 * Cờ theo hồ sơ (`save.flags`, đồng bộ theo tài khoản như phần còn lại của bản lưu):
 *   - `album.t1_recall` = true: đã phát lời hồi tưởng (đúng một lần).
 *   - `album.tour` = '1' | '2' | 'done': nhịp đang chờ (đóng Album giữa chừng thì lần mở sau tiếp tục) / đã xong hoặc bỏ qua.
 * Mốc kích hoạt: lần đầu mở Album ở HUB sau khi PDE phục hồi trang Trang 1 đã chạy. Chơi lại Trang không đổi các cờ này
 * (PDE `once`), nên hướng dẫn không bật lại.
 */
import { ALBUM_TOUR_CONFIG as CFG } from '../config/albumTour';
import type { FlagValue, Step } from '../content/types';
import type { ContentIndex } from '../content/indexContent';

export interface TourSave { flags: Record<string, FlagValue>; pde_done: string[] }
export type TourBeat = 1 | 2 | 3;
export type AlbumTabId = 'story' | 'free';

/** Đã đủ điều kiện (Trang 1 xong + đã phục hồi trang Album) chưa. */
export function albumTourTriggered(save: TourSave): boolean {
  if (!save.pde_done.includes(CFG.trigger_pde)) return false;
  if (save.flags[CFG.tour_flag] !== undefined) return true;   // đã bắt đầu (đang dở) hoặc đã xong: giữ nguyên
  return save.pde_done.every((p) => CFG.t1_pdes.includes(p));
}

/** Nhịp đang chờ (1 hoặc 2), null = chưa tới mốc hoặc đã xong/bỏ qua. */
export function albumTourPending(save: TourSave): 1 | 2 | null {
  if (!albumTourTriggered(save)) return null;
  const v = save.flags[CFG.tour_flag];
  if (v === 'done') return null;
  return v === '2' ? 2 : 1;
}

/** Marker trên Album ở bàn: còn hướng dẫn chưa xong (kể cả chưa mở lần nào sau Trang 1). */
export function albumMarkerVisible(save: TourSave): boolean {
  return albumTourPending(save) !== null;
}

export interface AlbumOpenPlan {
  /** Phát lời hồi tưởng ngay lần mở này. */
  recall: boolean;
  /** Nhịp hiện khi mở. */
  tour: 1 | 2;
  /** Tab phải mở. */
  tab: AlbumTabId;
  /** Trang cần mở thẳng (chỉ tab Kỷ niệm). */
  page: string | null;
}

/**
 * Gọi khi Album sắp mở. Chỉ ở HUB. Có hướng dẫn đang chờ → ghi cờ (hồi tưởng = đã phát; nhịp = '1' nếu chưa có) và
 * trả kế hoạch mở; không có → null (Album mở như thường). `changed` = có ghi cờ, cần lưu.
 */
export function beginAlbumOpen(save: TourSave, mode: 'hub' | 'day' | null): (AlbumOpenPlan & { changed: boolean }) | null {
  if (mode !== 'hub') return null;
  const beat = albumTourPending(save);
  if (!beat) return null;
  let changed = false;
  const recall = !save.flags[CFG.recall_flag];
  if (recall) { save.flags[CFG.recall_flag] = true; changed = true; }
  if (save.flags[CFG.tour_flag] !== '1' && save.flags[CFG.tour_flag] !== '2') { save.flags[CFG.tour_flag] = '1'; changed = true; }
  return beat === 2
    ? { recall, tour: 2, tab: 'free', page: null, changed }
    : { recall, tour: 1, tab: 'story', page: CFG.page_id, changed };
}

/**
 * Người chơi bấm/chạm (hoặc chọn bằng bàn phím) một tab thật. Chỉ hai cú chuyển hợp lệ đổi nhịp:
 * nhịp 1 + "Khoảnh khắc tự do" → nhịp 2; nhịp 2 + "Kỷ niệm" → nhịp 3 (về Trang 1, xong). Còn lại giữ nguyên.
 */
export function albumTourOnTab(save: TourSave, beat: TourBeat | null, tab: AlbumTabId): { beat: TourBeat | null; page: string | null; changed: boolean } {
  if (beat === 1 && tab === 'free') {
    save.flags[CFG.tour_flag] = '2';
    return { beat: 2, page: null, changed: true };
  }
  if (beat === 2 && tab === 'story') {
    save.flags[CFG.tour_flag] = 'done';
    return { beat: 3, page: CFG.page_id, changed: true };
  }
  return { beat, page: null, changed: false };
}

/** "Bỏ qua hướng dẫn": kết thúc, về Trang 1. Độc lập với luật bỏ qua minigame. */
export function skipAlbumTour(save: TourSave): { page: string; changed: boolean } {
  const changed = save.flags[CFG.tour_flag] !== 'done' || !save.flags[CFG.recall_flag];
  save.flags[CFG.tour_flag] = 'done';
  save.flags[CFG.recall_flag] = true;
  return { page: CFG.page_id, changed };
}

/**
 * Ô ảnh chỉ giữ tấm người chơi đã xác nhận (bước photo có `keep: 'selected'`): không hiện tab "Ảnh 1/2/3",
 * kể cả save cũ còn 3 biến thể. (Nhóm D có thể thay bằng hàm của `systems/album.ts`.)
 */
export function keepsSelectedOnly(idx: Pick<ContentIndex, 'steps'>, entryId: string): boolean {
  for (const { step } of idx.steps.values()) {
    const s = step as Step & { album_entry_id?: string; keep?: string };
    if (s.kind === 'photo' && s.album_entry_id === entryId && s.keep === 'selected') return true;
  }
  return false;
}
