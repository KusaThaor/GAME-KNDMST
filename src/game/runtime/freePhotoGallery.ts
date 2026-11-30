/**
 * Danh sách ảnh "Khoảnh khắc tự do" cho giao diện (tab trong Album và màn "bộ nhớ đầy").
 * Giữ sẵn Blob + URL của từng ảnh: nút Chia sẻ phải dùng ảnh ngay trong cú bấm của người chơi.
 */
import type { PhotoStorageManager } from '../../systems/photoStorage';
import type { FreePhotosView, UiStore } from '../../ui/game/store';

export interface UrlFactory { create(blob: Blob): string; revoke(url: string): void }

export function createFreePhotoGallery(deps: { ui: UiStore; storage: PhotoStorageManager; urls: UrlFactory }) {
  const { ui, storage, urls } = deps;
  /** id → ảnh đã nạp; null = máy không còn dữ liệu ảnh. */
  const cache = new Map<string, { blob: Blob; url: string } | null>();
  let opened = false;

  function view(): FreePhotosView {
    const items = storage.items().map((p) => {
      const hit = cache.get(p.id);
      return { id: p.id, url: hit?.url ?? null, missing: hit === null, taken_at: p.taken_at };
    }).reverse();                                           // mới nhất lên đầu
    return { items, used: items.length, capacity: storage.capacity() };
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
    async remove(id: string): Promise<void> {
      await storage.remove(id);
      drop(id);
      publish();
    },
  };
}

export type FreePhotoGallery = ReturnType<typeof createFreePhotoGallery>;
