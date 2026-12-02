/**
 * PhotoStorageManager: ảnh "Khoảnh khắc tự do" — tách hẳn ảnh cốt truyện.
 * Ảnh (Blob) ở PhotoStore (IndexedDB), thông tin ảnh + lần thưởng ô ở bản lưu (`save.photo_album`).
 * Dung lượng (`photo_album_capacity`) luôn TÍNH từ ô mặc định + các lần thưởng, không lưu riêng để khỏi lệch.
 */
import {
  FREE_ALBUM_CONFIG as DECOR, FREE_FRAME_STYLES, FREE_NOTE_STYLES, PHOTO_SLOTS_CONFIG,
  type PhotoFilterId, type PhotoRatioId, type PhotoShootMode,
} from '../config/photoMode';
import type { EventBus } from '../core/eventBus';
import type { FreePageNote, FreePhoto, PhotoStore, PlacedSticker, SaveState } from '../core/save';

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

export type PhotoDecorPatch = Partial<Pick<FreePhoto, 'caption' | 'note_style' | 'frame_style' | 'washi_style' | 'tilt'>>;
export type NotePatch = Partial<Omit<FreePageNote, 'id'>>;

const PAGE_ID = /^free\.(cover|p(1?\d))$/;
const SLUG = /^[a-z_]{1,24}$/;
const STICKER_TILTS = [-12, 9, -6, 11, -9, 7];

const clampTo = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)) * 10) / 10;
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const tiltOf = (v: number) => clampTo(v, -DECOR.tilt_max, DECOR.tilt_max);

/** Giữ nguyên dấu cách (đang gõ dở), bỏ ký tự điều khiển, gộp dòng trống, cắt theo ký tự (không cắt đôi emoji). */
function cleanText(raw: string, max: number): string {
  const text = raw.normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\n[ \t]*(?:\n[ \t]*){2,}/g, '\n\n').replace(/ \n/g, ' \n');
  return Array.from(text).slice(0, max).join('');
}

const isPageRecord = <T extends { id: string }>(v: unknown): v is T => {
  const r = v as Partial<{ id: unknown; x: unknown; y: unknown }> | null;
  return !!r && typeof r.id === 'string' && isNumber(r.x) && isNumber(r.y);
};

/** Đọc `{ mã trang: danh sách }` từ bản lưu, bỏ mọi thứ không đúng dạng. */
function readPages<T extends { id: string }>(raw: unknown): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [pageId, list] of Object.entries(raw)) {
    if (PAGE_ID.test(pageId) && Array.isArray(list)) out[pageId] = list.filter((v): v is T => isPageRecord<T>(v));
  }
  return out;
}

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

  /** Ảnh kèm ô trong sổ, theo thứ tự ô. Ô thiếu / trùng / hỏng được xếp vào ô trống đầu tiên theo thứ tự chụp. */
  layout(): { photo: FreePhoto; slot: number }[] {
    const items = this.items();
    const taken = new Set<number>();
    const own = items.map((p) => {
      const s = p.slot;
      if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s >= PHOTO_SLOTS_CONFIG.max || taken.has(s)) return null;
      taken.add(s);
      return s;
    });
    let free = 0;
    return items.map((photo, i) => {
      let slot = own[i];
      if (slot === null) {
        while (taken.has(free)) free++;
        slot = free;
        taken.add(slot);
      }
      return { photo, slot };
    }).sort((a, b) => a.slot - b.slot);
  }

  /** Ghi cố định ô của mọi ảnh — gọi trước khi thêm/xóa để ảnh còn lại không bị dồn chỗ. */
  private pinSlots(): void {
    for (const { photo, slot } of this.layout()) photo.slot = slot;
  }

  private nextSlot(): number {
    const used = new Set(this.layout().map((e) => e.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    return slot;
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
      this.pinSlots();                                       // đọc ô SAU khi ghi xong, để hai lần lưu song song không trùng ô
      item.slot = this.nextSlot();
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
    this.pinSlots();
    this.data.items = this.items().filter((p) => p.id !== id);
    this.deps.bus.emit('save_requested', { reason: 'free_photo_delete' });
    await this.deps.photos.delete(item.key).catch(() => undefined);
    return true;
  }

  private changed(reason: string): true {
    this.deps.bus.emit('save_requested', { reason });
    return true;
  }

  /** Trang trí một ảnh. Giá trị không hợp lệ bị bỏ qua. */
  decorate(id: string, patch: PhotoDecorPatch): boolean {
    const item = this.items().find((p) => p.id === id);
    if (!item) return false;
    if (typeof patch.caption === 'string') item.caption = cleanText(patch.caption, DECOR.caption_max);
    if (FREE_NOTE_STYLES.some((s) => s.id === patch.note_style)) item.note_style = patch.note_style;
    if (FREE_FRAME_STYLES.some((s) => s.id === patch.frame_style)) item.frame_style = patch.frame_style;
    if (typeof patch.washi_style === 'string' && SLUG.test(patch.washi_style)) item.washi_style = patch.washi_style;
    if (isNumber(patch.tilt)) item.tilt = tiltOf(patch.tilt);
    return this.changed('free_photo_decor');
  }

  pageStickers(): Record<string, PlacedSticker[]> {
    return readPages<PlacedSticker>(this.data.page_stickers);
  }

  pageNotes(): Record<string, FreePageNote[]> {
    return readPages<FreePageNote>(this.data.page_notes);
  }

  /** Sửa danh sách của một trang; `edit` trả null = không đổi gì. */
  private editPage<T extends { id: string }>(key: 'page_stickers' | 'page_notes', pageId: string, edit: (list: T[]) => T[] | null): boolean {
    if (!PAGE_ID.test(pageId)) return false;
    const pages = readPages<T>(this.data[key]);
    const next = edit(pages[pageId] ?? []);
    if (!next) return false;
    (this.data as unknown as Record<string, unknown>)[key] = { ...pages, [pageId]: next };
    return this.changed(key === 'page_stickers' ? 'free_album_sticker' : 'free_album_note');
  }

  private newId(prefix: string): string {
    return `${prefix}_${(this.deps.uuid ?? (() => crypto.randomUUID()))().slice(0, 12)}`;
  }

  placeSticker(pageId: string, kind: string, x: number, y: number): string | null {
    if (!SLUG.test(kind) || !isNumber(x) || !isNumber(y)) return null;
    let id: string | null = null;
    this.editPage<PlacedSticker>('page_stickers', pageId, (list) => {
      if (list.length >= DECOR.stickers_per_page) return null;
      id = this.newId('stk');
      return [...list, { id, kind, x: clampTo(x, 8, 92), y: clampTo(y, 6, 94), rotate: STICKER_TILTS[list.length % STICKER_TILTS.length] }];
    });
    return id;
  }

  moveSticker(pageId: string, id: string, x: number, y: number): boolean {
    if (!isNumber(x) || !isNumber(y)) return false;
    return this.editPage<PlacedSticker>('page_stickers', pageId, (list) => (list.some((s) => s.id === id)
      ? list.map((s) => (s.id === id ? { ...s, x: clampTo(x, 8, 92), y: clampTo(y, 6, 94) } : s)) : null));
  }

  removeSticker(pageId: string, id: string): boolean {
    return this.editPage<PlacedSticker>('page_stickers', pageId, (list) => (list.some((s) => s.id === id) ? list.filter((s) => s.id !== id) : null));
  }

  addNote(pageId: string): string | null {
    let id: string | null = null;
    this.editPage<FreePageNote>('page_notes', pageId, (list) => {
      if (list.length >= DECOR.notes_per_page) return null;
      id = this.newId('note');
      const k = list.length % 3;
      return [...list, { id, text: '', style: 'sticky', x: 50 + (k - 1) * 14, y: 80 - k * 24, tilt: k === 1 ? 2 : -2 }];
    });
    return id;
  }

  updateNote(pageId: string, id: string, patch: NotePatch): boolean {
    return this.editPage<FreePageNote>('page_notes', pageId, (list) => {
      if (!list.some((n) => n.id === id)) return null;
      return list.map((n) => (n.id !== id ? n : {
        ...n,
        ...(typeof patch.text === 'string' ? { text: cleanText(patch.text, DECOR.note_max) } : {}),
        ...(FREE_NOTE_STYLES.some((s) => s.id === patch.style) ? { style: patch.style! } : {}),
        ...(isNumber(patch.x) ? { x: clampTo(patch.x, 8, 92) } : {}),
        ...(isNumber(patch.y) ? { y: clampTo(patch.y, 6, 94) } : {}),
        ...(isNumber(patch.tilt) ? { tilt: tiltOf(patch.tilt) } : {}),
      }));
    });
  }

  removeNote(pageId: string, id: string): boolean {
    return this.editPage<FreePageNote>('page_notes', pageId, (list) => (list.some((n) => n.id === id) ? list.filter((n) => n.id !== id) : null));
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
