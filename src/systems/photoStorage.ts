/**
 * PhotoStorageManager: ảnh "Khoảnh khắc tự do" — tách hẳn ảnh cốt truyện.
 * Ảnh (Blob) ở PhotoStore (IndexedDB), thông tin ảnh + lần thưởng ô ở bản lưu (`save.photo_album`).
 * Dung lượng (`photo_album_capacity`) luôn TÍNH từ ô mặc định + các lần thưởng, không lưu riêng để khỏi lệch.
 */
import { PHOTO_SLOTS_CONFIG, type PhotoFilterId, type PhotoRatioId, type PhotoShootMode } from '../config/photoMode';
import type { EventBus } from '../core/eventBus';
import type { FreePhoto, PhotoStore, SaveState } from '../core/save';

export interface FreePhotoMeta {
  /** Trang đang chơi lúc chụp; null = phòng 2026. */
  day_id: string | null;
  mode: PhotoShootMode;
  ratio: PhotoRatioId;
  filter: PhotoFilterId;
}

export type AddResult = { ok: true; item: FreePhoto } | { ok: false; reason: 'full' | 'error' };

export interface PhotoStorageDeps {
  save: SaveState;
  photos: PhotoStore;
  bus: EventBus;
  uuid?: () => string;
  now?: () => Date;
}

const isPhoto = (v: unknown): v is FreePhoto => {
  const p = v as Partial<FreePhoto> | null;
  return !!p && typeof p.id === 'string' && typeof p.key === 'string' && typeof p.taken_at === 'string';
};

export class PhotoStorageManager {
  /** Số ảnh đang ghi dở — giữ chỗ để hai lần bấm "Lưu" liền nhau không vượt dung lượng. */
  private pending = 0;

  constructor(private deps: PhotoStorageDeps) {}

  private get data() {
    const cur = this.deps.save.photo_album;
    if (typeof cur !== 'object' || cur === null) this.deps.save.photo_album = { items: [], grants: {} };
    return this.deps.save.photo_album!;
  }

  /** `photo_album_capacity`. */
  capacity(): number {
    const bonus = Object.values(this.data.grants ?? {}).reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0), 0);
    return Math.min(PHOTO_SLOTS_CONFIG.max, PHOTO_SLOTS_CONFIG.base + bonus);
  }

  items(): FreePhoto[] {
    return (Array.isArray(this.data.items) ? this.data.items : []).filter(isPhoto);
  }

  isFull(): boolean {
    return this.items().length + this.pending >= this.capacity();
  }

  async add(blob: Blob, meta: FreePhotoMeta): Promise<AddResult> {
    if (this.isFull()) return { ok: false, reason: 'full' };
    this.pending++;
    try {
      const id = (this.deps.uuid ?? (() => crypto.randomUUID()))();
      const item: FreePhoto = { ...meta, id, key: `free_${id}`, taken_at: (this.deps.now ?? (() => new Date()))().toISOString() };
      await this.deps.photos.put(item.key, blob);
      this.data.items = [...this.items(), item];
      this.deps.bus.emit('save_requested', { reason: 'free_photo' });
      return { ok: true, item };
    } catch {
      return { ok: false, reason: 'error' };
    } finally {
      this.pending--;
    }
  }

  /** null = không còn ảnh (hoặc kho ảnh lỗi). */
  async load(id: string): Promise<Blob | null> {
    const item = this.items().find((p) => p.id === id);
    if (!item) return null;
    try {
      const data = await this.deps.photos.get(item.key);
      if (!data) return null;
      return data instanceof Blob ? data : new Blob([data as BlobPart], { type: 'image/jpeg' });
    } catch {
      return null;
    }
  }

  async remove(id: string): Promise<boolean> {
    const item = this.items().find((p) => p.id === id);
    if (!item) return false;
    this.data.items = this.items().filter((p) => p.id !== id);
    this.deps.bus.emit('save_requested', { reason: 'free_photo_delete' });
    await this.deps.photos.delete(item.key).catch(() => undefined);
    return true;
  }

  hasGrant(source: string): boolean {
    return Object.hasOwn(this.data.grants ?? {}, source);
  }

  /** Mở rộng bộ nhớ. Mỗi nguồn chỉ tính một lần. Trả về số ô tăng thật (0 = đã nhận rồi hoặc đã chạm trần). */
  grantSlots(source: string, slots: number): number {
    if (this.hasGrant(source) || !(slots > 0)) return 0;
    const before = this.capacity();
    (this.data.grants ??= {})[source] = Math.floor(slots);
    this.deps.bus.emit('save_requested', { reason: 'photo_slots' });
    return this.capacity() - before;
  }
}

/** Hook thưởng ô qua nhiệm vụ. Hiện có một luật: làm xong hết bảng "Việc nhỏ" của một Trang. */
export function attachPhotoSlotRewards(bus: EventBus, manager: PhotoStorageManager, save: SaveState, onGrant: (added: number) => void): () => void {
  const rule = PHOTO_SLOTS_CONFIG.checklist_reward;
  const grant = () => {
    const added = manager.grantSlots(rule.source, rule.slots);
    if (added > 0) onGrant(added);
  };
  // Bản lưu đã xong bảng từ trước khi có tính năng này.
  if (Object.values(save.checklist ?? {}).some((r) => r.all_done)) grant();
  return bus.on('checklist_item_done', (e) => { if (e.total > 0 && e.done >= e.total) grant(); });
}
