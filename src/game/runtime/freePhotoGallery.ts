/**
 * Danh sách ảnh "Khoảnh khắc tự do" cho giao diện (tab trong Album và màn "bộ nhớ đầy").
 * Giữ sẵn Blob + URL của từng ảnh: nút Chia sẻ phải dùng ảnh ngay trong cú bấm của người chơi.
 */
import { FREE_ALBUM_CONFIG as DECOR, FREE_FRAME_STYLES, FREE_NOTE_STYLES, type FreeFrameId, type FreeNoteStyleId } from '../../config/photoMode';
import type { NotePatch, PhotoDecorPatch, PhotoStorageManager } from '../../systems/photoStorage';
import type { FreePhotosView, UiStore } from '../../ui/game/store';

export interface UrlFactory { create(blob: Blob): string; revoke(url: string): void }

export function createFreePhotoGallery(deps: { ui: UiStore; storage: PhotoStorageManager; urls: UrlFactory }) {
  const { ui, storage, urls } = deps;
  /** id → ảnh đã nạp; null = máy không còn dữ liệu ảnh. */
  const cache = new Map<string, { blob: Blob; url: string } | null>();
  let opened = false;

  function view(): FreePhotosView {
    const slotOf = new Map(storage.layout().map((e) => [e.photo.id, e.slot]));
    const items = storage.items().map((p) => {
      const hit = cache.get(p.id);
      const slot = slotOf.get(p.id)!;
      return {
        id: p.id, url: hit?.url ?? null, missing: hit === null, taken_at: p.taken_at, slot,
        caption: typeof p.caption === 'string' ? p.caption : '',
        noteStyle: (FREE_NOTE_STYLES.find((s) => s.id === p.note_style)?.id ?? 'sticky') as FreeNoteStyleId,
        frame: (FREE_FRAME_STYLES.find((s) => s.id === p.frame_style)?.id ?? 'polaroid') as FreeFrameId,
        washi: typeof p.washi_style === 'string' ? p.washi_style : 'auto',
        tilt: typeof p.tilt === 'number' ? p.tilt : DECOR.default_tilts[slot % DECOR.default_tilts.length],
      };
    }).reverse();                                           // mới nhất lên đầu
    return { items, used: items.length, capacity: storage.capacity(), stickers: storage.pageStickers(), notes: storage.pageNotes() };
  }

  const publish = () => { if (opened) ui.set({ freePhotos: view() }); };

  function drop(id: string) {
    const hit = cache.get(id);
    if (hit) urls.revoke(hit.url);
    cache.delete(id);
  }

  async function open(): Promise<void> {
    opened = true;
    publish();
    await Promise.all(storage.items().filter((p) => !cache.has(p.id)).map(async (p) => {
      const blob = await storage.load(p.id);
      if (!opened || cache.has(p.id)) return;
      cache.set(p.id, blob ? { blob, url: urls.create(blob) } : null);
    }));
    publish();
  }

  return {
    open,
    /** Gọi khi có ảnh mới / bộ nhớ vừa mở rộng. */
    refresh(): void { if (opened) void open(); },
    close(): void {
      if (!opened) return;
      opened = false;
      for (const id of [...cache.keys()]) drop(id);
      ui.set({ freePhotos: null });
    },
    blob: (id: string): Blob | null => cache.get(id)?.blob ?? null,
    decorate(id: string, patch: PhotoDecorPatch): void { if (storage.decorate(id, patch)) publish(); },
    placeSticker(pageId: string, kind: string, x: number, y: number): string | null {
      const id = storage.placeSticker(pageId, kind, x, y);
      if (id) publish();
      return id;
    },
    moveSticker(pageId: string, id: string, x: number, y: number): void { if (storage.moveSticker(pageId, id, x, y)) publish(); },
    removeSticker(pageId: string, id: string): void { if (storage.removeSticker(pageId, id)) publish(); },
    addNote(pageId: string): string | null {
      const id = storage.addNote(pageId);
      if (id) publish();
      return id;
    },
    updateNote(pageId: string, id: string, patch: NotePatch): void { if (storage.updateNote(pageId, id, patch)) publish(); },
    removeNote(pageId: string, id: string): void { if (storage.removeNote(pageId, id)) publish(); },
    async remove(id: string): Promise<void> {
      await storage.remove(id);
      drop(id);
      publish();
    },
  };
}

export type FreePhotoGallery = ReturnType<typeof createFreePhotoGallery>;
