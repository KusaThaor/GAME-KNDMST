/**
 * Lưu tiến trình v3: JSON ở localStorage, ảnh ở IndexedDB (photoStoreIdb.ts).
 * - Mọi tham chiếu là ID ổn định (không dùng chỉ số mảng hay tên hiển thị).
 * - Gặp bản v1 (chưa phát hành) → xóa và tạo mới.
 * - Tên Player chỉ nằm ở đây (cục bộ), không bao giờ đi vào analytics.
 */
import type { MinigameContext, MinigameResult } from './eventBus';
import type { ContentIndex } from '../content/indexContent';
import type { FlagValue, Gender, Tone } from '../content/types';
import { DEFAULT_CAMERA_MODE, type CameraModeId } from '../config/camera';
import type { HairStyle } from '../actors/character/presets';

export const SAVE_VERSION = 3;
export const SAVE_KEY = 'htx.save';
export const PLAYER_NAME_MAX = 12;

export type DayState = 'locked' | 'available' | 'in_progress' | 'completed';
export type QuestState = 'locked' | 'available' | 'active' | 'completed' | 'missed';
export type ArtifactState = 'hidden' | 'dim' | 'glowing' | 'visited' | 'on_shelf';
export type EntryStatus = 'locked' | 'available' | 'owned';

export interface QuestRecord { state: QuestState; step_id: string | null; progress: string[] }
export interface AlbumRecord { status: EntryStatus; variants: string[]; selected: number }
export interface RelationshipState {
  character_id: string;
  flags: Record<string, FlagValue>;
  tone_counts: Record<Tone, number>;
  arc_progress: Record<string, number>;
  bond: null;                          // để trống ở MVP (D-08)
  contacted_2026: boolean;
}
/** Lượt chơi lại một Ngày: trạng thái quest và flag riêng, không ghi đè câu chuyện của lần đầu. */
export interface ReplayState { memory_day_id: string; quests: Record<string, QuestRecord>; flags: Record<string, FlagValue> }
/** Tin trong điện thoại lưu bằng ID (bước + lựa chọn, hoặc PDE), kèm chữ tự gõ cục bộ nếu có. */
export type PhoneMessage = { kind: 'sent'; step_id: string; option_id: string; custom_text?: string } | { kind: 'pde'; pde_id: string };

export interface MinigameStats {
  wins: number; losses: number; draws: number; last_played: string | null;
}
export type MinigameDifficulty = 'easy' | 'normal' | 'hard';
export interface MinigameVaultRecord {
  bestScore: number; wins: number; plays: number;
}
export interface DailyQuestRecord {
  id: string;
  title: string;
  description: string;
  kind: 'play_any' | 'win_any' | 'win_game' | 'play_distinct';
  targetGameId?: string;
  minDifficulty?: MinigameDifficulty;
  target: number;
  progress: number;
  rewardCoin: number;
  claimed: boolean;
}
export interface DailyQuestState {
  date: string;
  quests: DailyQuestRecord[];
  played_today: string[];
}
interface StoryResult { result: MinigameResult; stars: number | null }
type DuelResult = 'win' | 'lose' | 'draw';

export interface RulebookRecord {
  cipher_symbol?: string;
  nickname?: string;
  base_name?: string;
  base_symbol?: string;
  custom_rule?: string;
  promise?: string;
}

/** Một ảnh "Khoảnh khắc tự do" (chụp bằng máy ảnh). Ảnh thật nằm ở PhotoStore theo `key`. */
export interface FreePhoto {
  id: string; key: string; taken_at: string;
  day_id: string | null; mode: string; ratio: string; filter: string;
  /** Ô cố định trong sổ (0 = ô đầu). Thiếu (bản lưu cũ) → xếp theo thứ tự chụp. */
  slot?: number;
  /** Trang trí người chơi tự làm (src/config/photoMode.ts). Đều là trường tùy chọn: thiếu = mặc định. */
  caption?: string;
  note_style?: string;
  frame_style?: string;
  /** 'auto' = theo băng dính của quyển sổ, 'none' = không dán, còn lại là mã trong WASHI_STYLES. */
  washi_style?: string;
  tilt?: number;
}
export interface PlacedSticker { id: string; kind: string; x: number; y: number; rotate: number }
/** Mảnh ghi chú / quote dán tự do trên một trang sổ; x, y tính theo % trang. */
export interface FreePageNote { id: string; text: string; style: string; x: number; y: number; tilt: number }
/** `grants` = các lần mở rộng bộ nhớ ảnh: nguồn → số ô (mỗi nguồn một lần). */
export interface PhotoAlbumRecord {
  items: FreePhoto[]; grants: Record<string, number>;
  /** Khóa là mã trang `free.cover` | `free.p<n>`. */
  page_stickers?: Record<string, PlacedSticker[]>;
  page_notes?: Record<string, FreePageNote[]>;
}

export interface SaveState {
  v: typeof SAVE_VERSION;
  attempt_id: string;
  player_name: string;
  appearance: { gender: Gender; preset: string };
  profile_done: boolean;
  current: {
    memory_day_id: string | null; quest_id: string | null; step_id: string | null; replay: ReplayState | null;
    /** Câu chuyện lúc vào Ngày đang dở (để chơi lại Ngày từ đầu). */
    day_start?: { flags: Record<string, FlagValue>; relationships: Record<string, RelationshipState> };
    /** Khu đang đứng trong Ngày đang dở — tải lại trang thì đứng lại ở điểm xuất hiện của khu này (S2). */
    zone_id?: string | null;
  };
  days: Record<string, { state: DayState; replayed: boolean }>;
  quests: Record<string, QuestRecord>;
  flags: Record<string, FlagValue>;
  artifacts: Record<string, ArtifactState>;
  album: Record<string, AlbumRecord>;
  /** Sticker người chơi tự kéo thả trang trí lên từng trang Album (lưu cục bộ theo page_id). */
  album_stickers?: Record<string, PlacedSticker[]>;
  /** Tùy chỉnh giao diện sổ Album (màu giấy, kiểu giấy, bìa sổ, băng dính). */
  album_style?: { paperColor: string; paperPattern: string; coverTheme: string; washiStyle: string };
  /** Các gói vật phẩm IAP đã mở khóa. */
  album_iap_packs?: string[];
  /** Món lẻ đã mua trong Cửa hàng trang trí sổ (mã dạng `sticker:crown`). Save cũ thiếu trường = rỗng. */
  album_iap_items?: string[];
  /** Tùy chỉnh trang trí Phòng 2026 (tường, rèm, thảm, vật trang trí 3D). */
  room_decor?: {
    wallColor: string; floorColor: string; curtainColor: string; rugColors: [string, string, string]; bedColor: string;
    accentFairyLights: boolean; accentDeskPlant: boolean; accentRocket: boolean; accentCatPlush: boolean;
  };
  /** Trang phục & phụ kiện hiện tại của nhân vật người chơi. */
  player_outfit?: {
    topKind: 'uniform' | 'hoodie' | 'cardigan' | 'denim' | 'sport';
    shirtColor: string; trousersColor: string; shoeColor: string;
    hairColor: string | null;
    hairStyle?: HairStyle | null;
    skinColor?: string | null;
    accessory: 'none' | 'glasses' | 'headphones' | 'cap' | 'ribbon_bow';
    scarfOverride?: boolean;
  };
  /** Ảnh tự chụp trong Album (src/systems/photoStorage.ts). Trường mới, không đổi SAVE_VERSION. */
  photo_album?: PhotoAlbumRecord;
  /** Danh sách ID vật phẩm trang trí phòng & trang phục đã mở khóa. */
  unlocked_cosmetics?: string[];
  /** Ví tiền tệ (Xu Kỷ Niệm & Tem Thanh Xuân). */
  wallet?: { coin: number; stamp: number };
  /**
   * GDD Trang 1 v0.4 §13 (trường mới, không đổi SAVE_VERSION): sổ lượt minigame.
   * `seq` tăng mỗi lượt Kho; `play` tăng mỗi lượt chơi Trang mới (khóa thưởng theo lượt);
   * `rewarded[runKey]` = đã cộng thưởng lượt đó; `fails[stepKey]` = số lần thua của bước đang dở.
   */
  mg_runs?: { seq: number; play: Record<string, number>; rewarded: Record<string, 1>; fails: Record<string, number> };
  /** GDD §8: phạt về lớp trễ của bước đang dở — ms chơi chủ động đã tích lũy, số kỳ (phút) đã trừ. */
  late?: { step_key: string; ms: number; applied: number } | null;
  relationships: Record<string, RelationshipState>;
  pde_done: string[];
  phone: Record<string, PhoneMessage[]>;
  public_demo_done: boolean;
  minigames: Record<string, MinigameStats>;
  minigames_story: Record<string, StoryResult>;
  /** Danh sách ID minigame đã mở khoá để chơi lại tại Kho Minigame Hub 2026. */
  unlocked_minigames?: string[];
  /** Kỷ lục chơi lại theo trò / độ khó / đối thủ. */
  minigame_records?: Record<string, MinigameVaultRecord>;
  /** Nhiệm vụ hằng ngày tại Hub 2026 (reset theo ngày YYYY-MM-DD). */
  daily_quests?: DailyQuestState;
  caro: { series: { quan: number; duc: number }; story_result: { result: DuelResult; opponent: string } | null };
  sudoku: { best: Record<string, { time_s: number; stars: number }>; story_result: 'win' | 'lose' | null };
  story: {
    valentine: {
      recipient?: 'duc' | 'chau' | 'quan' | 'ha' | 'group';
      kind?: 'thanks' | 'tease' | 'invite' | 'group_text' | 'group_drawing';
      /** Mã câu viết sẵn, kiểu hòm thư và kết quả nhánh trong dữ liệu nội dung. */
      groupMsg?: string; boxStyle?: string; branch_result?: string;
    };
    /** Ghi chú Cuốn sổ mật mã / Quy tắc Căn cứ (Mốc 1 → xem lại ở Phòng 2026). */
    rulebook?: RulebookRecord;
  };
  hub: { unlocked: boolean };
  /**
   * Góc khám phá sân trường: ID các món đã tìm + câu kết đã hiện chưa (src/systems/discovery.ts).
   * Trường mới, không đổi SAVE_VERSION: bản lưu cũ thiếu thì `decodeSave` bù giá trị mặc định.
   */
  discovery?: { found: string[]; outro_done: boolean };
  /**
   * Bảng "Việc nhỏ trước giờ tan trường" theo từng Trang (src/systems/checklist.ts). Trường mới, không đổi SAVE_VERSION.
   */
  checklist?: Record<string, { zones: string[]; photos: number; found: number; main: boolean; all_done: boolean }>;
  /** Kiểu điều khiển camera (chỉ lưu cục bộ, không vào analytics). Bản lưu cũ có 'A'/'B' giữ nguyên lựa chọn. */
  /** free_look: tùy chọn "Nhìn tự do" (khóa con trỏ, rê touchpad để nhìn); thiếu = tắt. */
  settings: {
    camera_mode: CameraModeId; free_look?: boolean;
    volume: number; text_speed: 'slow' | 'normal' | 'fast'; difficulty: 'easy' | 'normal' | 'hard';
    caro_rule: 'freestyle' | 'blocked_ends'; sudoku_mistake_mode: 'off' | 'duplicates';
  };
}

export function newSave(attemptId: string): SaveState {
  return {
    v: SAVE_VERSION, attempt_id: attemptId, player_name: '', appearance: { gender: 'male', preset: 'default' }, profile_done: false,
    current: { memory_day_id: null, quest_id: null, step_id: null, replay: null },
    days: {}, quests: {}, flags: {}, artifacts: {}, album: {}, relationships: {}, pde_done: [], phone: {},
    public_demo_done: false,
    minigames: {}, minigames_story: {}, caro: { series: { quan: 3, duc: 3 }, story_result: null },
    sudoku: { best: {}, story_result: null }, story: { valentine: {} }, hub: { unlocked: false },
    discovery: { found: [], outro_done: false },
    settings: { camera_mode: DEFAULT_CAMERA_MODE, volume: 1, text_speed: 'normal', difficulty: 'normal',
      caro_rule: 'freestyle', sudoku_mistake_mode: 'off' },
  };
}

export function getMg(save: SaveState, id: string, opp?: string | null): MinigameStats {
  return save.minigames[`${id}.${opp ?? '-'}`] ?? { wins: 0, losses: 0, draws: 0, last_played: null };
}

/** Gọi trên bản lưu của phiên chơi; caller phát save_requested sau khi ghi kết quả. */
export function recordMg(save: SaveState, id: string,
  round: MinigameResult | { result: MinigameResult; stars?: number | null; score?: number | null },
  opp?: string | null, context: MinigameContext = 'story', difficulty?: MinigameDifficulty | null): void {
  const { result, stars, score } = typeof round === 'string' ? { result: round, stars: null, score: null } : round;
  const stats = getMg(save, id, opp);
  stats.last_played = new Date().toISOString();
  const outcome = result === 'quit' ? 'lose' : result;
  if (outcome === 'win') stats.wins++;
  if (outcome === 'lose') stats.losses++;
  if (outcome === 'draw') stats.draws++;
  save.minigames[`${id}.${opp ?? '-'}`] = stats;

  if (result !== 'quit') {
    const recKey = `${id}:${difficulty ?? 'normal'}:${opp ?? '-'}`;
    const records = (save.minigame_records ??= {});
    const prev = records[recKey] ?? { bestScore: 0, wins: 0, plays: 0 };
    prev.plays++;
    if (outcome === 'win') prev.wins++;
    if (typeof score === 'number' && Number.isFinite(score)) prev.bestScore = Math.max(prev.bestScore, score);
    records[recKey] = prev;
  }

  if (context === 'story' && result !== 'quit') {
    const unlocked = (save.unlocked_minigames ??= []);
    if (!unlocked.includes(id)) unlocked.push(id);
  }

  if (context !== 'story' || Object.hasOwn(save.minigames_story, id)) return;
  save.minigames_story[id] = { result, stars: stars ?? null };
  if ((id === 'sudoku' || id === 'mg_sudoku') && (outcome === 'win' || outcome === 'lose')) {
    save.sudoku.story_result ??= outcome;
  }
  if ((id === 'caro' || id === 'mg_caro') && !save.caro.story_result && outcome !== 'complete' && opp) {
    const side = opp.replace(/^chr_/, '');
    if (side !== 'duc' && side !== 'quan') return;
    save.caro.story_result = { result: outcome, opponent: opp };
    if (outcome === 'lose') save.caro.series[side]++;
    if (outcome === 'win') save.caro.series[side === 'duc' ? 'quan' : 'duc']++;
  }
}

/** Tên do người chơi nhập: giữ dấu và hoa/thường, tối đa 12 chữ, bỏ ký tự có thể phá mẫu thoại. */
export function sanitizePlayerName(raw: string): string {
  const clean = raw.normalize('NFC').replace(/[{}<>]/g, '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(clean).slice(0, PLAYER_NAME_MAX).join('').trim();
}

// ---------- nơi chứa ----------
export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export class MemoryKv implements KeyValueStore {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

export type PhotoData = Blob | Uint8Array;
export interface PhotoStore {
  put(key: string, data: PhotoData): Promise<void>;
  get(key: string): Promise<PhotoData | null>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}
export class MemoryPhotoStore implements PhotoStore {
  private m = new Map<string, PhotoData>();
  async put(key: string, data: PhotoData) { this.m.set(key, data); }
  async get(key: string) { return this.m.get(key) ?? null; }
  async delete(key: string) { this.m.delete(key); }
  async keys() { return [...this.m.keys()]; }
  async clear() { this.m.clear(); }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type LoadStatus = 'new' | 'loaded' | 'migrated' | 'reset_old_version' | 'reset_corrupt';
type LoadedSave = { save: SaveState; status: LoadStatus };

/** Các bản v2 cũ có thể thiếu trường. Chỉ bù phần thiếu; giữ nguyên checkpoint, ID và khóa ảnh. */
function decodeSave(p: unknown, uuid: () => string): LoadedSave {
  const fresh = (status: LoadStatus): LoadedSave => ({ save: newSave(uuid()), status });
  if (!isRecord(p)) return fresh('reset_corrupt');
  if (p.v === 1) return fresh('reset_old_version');
  if (typeof p.v === 'number' && p.v > SAVE_VERSION) {
    // Dừng trước khi autosave có thể ghi đè dữ liệu của phiên bản mới hơn.
    throw new Error(`Bản lưu v${p.v} cần phiên bản game mới hơn`);
  }
  if (p.v !== 2 && p.v !== SAVE_VERSION) return fresh('reset_corrupt');
  const defaults = newSave(typeof p.attempt_id === 'string' ? p.attempt_id : uuid());
  for (const [key, value] of Object.entries(defaults)) {
    if (!Object.hasOwn(p, key)) continue;
    const field = p[key];
    if (Array.isArray(value)) {
      if (!Array.isArray(field)) return fresh('reset_corrupt');
    } else if (isRecord(value)) {
      if (!isRecord(field)) return fresh('reset_corrupt');
    } else if (typeof field !== typeof value) return fresh('reset_corrupt');
  }
  const saved = p as Partial<Omit<SaveState, 'v'>>;
  const save: SaveState = { ...defaults, ...saved, v: SAVE_VERSION,
    current: { ...defaults.current, ...saved.current },
    settings: { ...defaults.settings, ...saved.settings },
  };
  // reconcileSave đọc cả quest của lượt chơi lại ngay sau load().
  const validQuests = (records: unknown) => isRecord(records) && Object.values(records).every(
    q => isRecord(q) && typeof q.state === 'string' && Array.isArray(q.progress));
  const replay = save.current.replay;
  if (!validQuests(save.quests) || (replay !== null && (!isRecord(replay) ||
    !validQuests(replay.quests) || !isRecord(replay.flags)))) return fresh('reset_corrupt');
  if (!Object.values(save.album).every(a => isRecord(a) && Array.isArray(a.variants))) return fresh('reset_corrupt');
  return { save, status: p.v === 2 ? 'migrated' : 'loaded' };
}

export function migrate(p: unknown): SaveState {
  return decodeSave(p, () => crypto.randomUUID()).save;
}

export class SaveStore {
  /** `suffix` = ô lưu riêng của một tài khoản (account/identity.ts `saveSuffix`); khách giữ khóa cũ. */
  private readonly key: string;
  constructor(private kv: KeyValueStore, private uuid: () => string = () => crypto.randomUUID(), suffix = '') { this.key = SAVE_KEY + suffix; }

  load(): { save: SaveState; status: LoadStatus } {
    let raw: string | null = null;
    try { raw = this.kv.getItem(this.key); } catch { /* bộ nhớ bị chặn */ }
    if (raw === null) return { save: newSave(this.uuid()), status: 'new' };
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { /* decodeSave xử lý dữ liệu hỏng */ }
    const loaded = decodeSave(parsed, this.uuid);
    if (loaded.status === 'migrated') this.persist(loaded.save);
    if (loaded.status === 'reset_old_version' || loaded.status === 'reset_corrupt') this.drop();
    return loaded;
  }

  /** Ghi xuống máy. Trả false nếu trình duyệt chặn/đầy bộ nhớ (game vẫn chơi tiếp trong phiên). */
  persist(save: SaveState): boolean {
    try { this.kv.setItem(this.key, JSON.stringify(save)); } catch { return false; }
    try { this.onPersisted?.(); } catch { /* móc đồng bộ không được làm hỏng autosave */ }
    return true;
  }
  /** Gọi sau mỗi lần ghi xuống máy thành công (đồng bộ tài khoản: account/progressSync.ts). */
  onPersisted?: () => void;

  private drop() { try { this.kv.removeItem(this.key); } catch { /* */ } }

  /** "Xóa tiến trình": bỏ file lưu + toàn bộ ảnh, trả về file lưu mới (attempt mới). */
  async wipe(photos: PhotoStore): Promise<SaveState> {
    this.drop();
    await photos.clear().catch(() => undefined);
    return newSave(this.uuid());
  }
}

/**
 * Khớp file lưu với nội dung hiện tại (GDD_MASTER §8.4):
 * - checkpoint trỏ tới bước đã bị xóa → về đầu quest đó;
 * - Ngày đã `completed` không bao giờ bị mở lại;
 * - ID không còn trong nội dung (deprecated) được giữ nguyên, không xóa.
 */
/**
 * Id bước CŨ → bước mới tương đương (GDD Trang 1 v0.4). Chỉ áp cho save chưa đi theo luồng mới (không có cờ `m1.t1_flow`),
 * vì id `s03` vẫn tồn tại (đá cầu) trong luồng mới. Id còn lại (s01, s02 trong lớp, s04, s05, s06…) giữ nguyên nên không cần ánh xạ:
 * s02 cũ → s02 mới (mật lệnh của Đức, vẫn trong lớp); s05 cũ → s05 mới (đi tới tiệm).
 */
export const LEGACY_STEP_MAP: Record<string, Record<string, string>> = {
  'q_m1_main_01': { 'q_m1_main_01.s03': 'q_m1_main_01.s03a' },   // đá cầu cũ được dời người chơi tới sân → nay tự đi ra vòng đá cầu trước
};

export function reconcileSave(save: SaveState, idx: ContentIndex): SaveState {
  const fix = (records: Record<string, QuestRecord>, flags: Record<string, FlagValue>) => {
    for (const [qid, rec] of Object.entries(records)) {
      if (rec.state !== 'active' || !idx.quests.has(qid)) continue;
      if (!flags['m1.tripod_flow'] && qid === 'q_m1_main_05' && (rec.step_id === qid + '.s04' || (rec.step_id === qid + '.s03' && flags['m1.group_photo_style']))) {
        rec.step_id = qid + (flags['m1.group_photo_style'] ? '.s05' : '.s02');
        rec.progress = [];
      }
      if (!rec.step_id || idx.steps.get(rec.step_id)?.quest.id !== qid) { rec.step_id = idx.firstStepId(qid); rec.progress = []; }
    }
  };
  fix(save.quests, save.flags);
  save.flags['m1.tripod_flow'] = true;
  if (!save.flags['m1.t1_flow']) {
    for (const [qid, map] of Object.entries(LEGACY_STEP_MAP)) {
      const rec = save.quests[qid];
      const to = rec?.state === 'active' && rec.step_id ? map[rec.step_id] : undefined;
      // đánh dấu luồng mới ngay khi ánh xạ: tải lại sau đó không bị đưa về s03a lần nữa
      if (rec && to && idx.steps.get(to)?.quest.id === qid) { rec.step_id = to; rec.progress = []; save.flags['m1.t1_flow'] = true; }
    }
  }
  if (save.current.replay) {
    if (!idx.days.has(save.current.replay.memory_day_id)) save.current.replay = null;
    else {
      fix(save.current.replay.quests, save.current.replay.flags);
      save.current.replay.flags['m1.tripod_flow'] = true;
    }
  }
  const cur = save.current;
  if (cur.memory_day_id && !idx.days.has(cur.memory_day_id)) { cur.memory_day_id = null; cur.quest_id = null; cur.step_id = null; cur.replay = null; }
  if (cur.quest_id) {
    const rec = (cur.replay?.quests ?? save.quests)[cur.quest_id];
    if (!idx.quests.has(cur.quest_id) || !rec) { cur.quest_id = null; cur.step_id = null; } else cur.step_id = rec.step_id;
  }
  return save;
}

/** Tự lưu: ranh giới bước (engine báo `save_requested`), đầu mỗi phần của Event Quest, khi về Hub. */
export function attachAutosave(bus: import('./eventBus').EventBus, store: SaveStore, getSave: () => SaveState): () => void {
  const write = () => { store.persist(getSave()); };
  const offs = [bus.on('save_requested', write), bus.on('hub_entered', write), bus.on('part_started', write)];
  return () => offs.forEach((off) => off());
}
