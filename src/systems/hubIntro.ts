/**
 * HUB 2026 mở đầu (GDD Trang 1 v0.4 §2–4, §15 ca 01–04): hằng số, thoại sổ đỏ / mở thùng và luật save cũ.
 * Thoại cutscene 5 nhịp + Quest 2 (4 lượt đọc mẩu giấy) nằm trong `content/hub.ts`; ở đây giữ phần chạy bằng code
 * (chuỗi 3 lượt đọc sổ; 3 lượt mở thùng ở config/hubRoom `HUB_BOX_LINES.open_first`) để hubController và test dùng chung một nguồn.
 */
import type { DialogueLine } from '../content/types';
import type { SaveState } from '../core/save';

export const NOTEBOOK_ID = 'itr.hub.notebook';
export const MEMORY_BOX_ID = 'itr.hub.memory_box';
/** Cờ hồ sơ (đồng bộ cloud theo tài khoản): đã đọc xong cuốn sổ đỏ ở HUB. */
export const NOTEBOOK_READ_FLAG = 'hub.notebook_read';
export const INTRO_CUTSCENE_STEP = 'q_hub_pd_01.s01';
export const BOX_QUEST_ID = 'q_hub_pd_04';
/** Ngày Trang 1 — chỉ dùng để nhận ra save cũ đã vào / xong Trang 1. */
export const PAGE1_DAY_ID = 'd.g06.01';
/** Số khung ảnh mờ hiện khi sổ lật (GDD §3 lượt 2). */
export const NOTEBOOK_FRAME_COUNT = 5;
/** Chữ trên mặt mẩu giấy khi chọn kỷ vật (GDD §4). */
export const PAPER_READING_TEXT = 'Mật lệnh số 01 – C…';

/** Nhịp camera của cutscene theo chỉ số dòng của `q_hub_pd_01.s01` (nhịp 4 gồm hai dòng). */
export const INTRO_BEAT_OF_LINE: readonly number[] = [1, 2, 3, 4, 4, 5];
export type IntroShot = 'box' | 'window' | 'desk' | 'notebook' | null;
/**
 * Khung camera từng nhịp: 1 = góc nhìn thứ nhất (sáng dần), 2 = thùng, 3 và 4 = vẫn ngồi ở bàn (null = mắt người ngồi ghế),
 * 5 = bìa Album. Chủ dự án 11/12: câu "Chán thiệt chứ…" và "Haiz, cuối cùng…" dùng cùng một góc máy ngồi bàn.
 */
export const INTRO_SHOT_OF_BEAT: Record<number, IntroShot> = { 1: null, 2: 'box', 3: null, 4: null, 5: 'notebook' };

const me = (text: string): DialogueLine => ({ speaker: 'player', text });

/** Quest 1: ba lượt đọc sổ (mỗi lượt một lần bấm). */
export const NOTEBOOK_LINES: readonly DialogueLine[] = [
  me('Toàn ảnh hồi cấp 2… Lâu lắm không gặp nhau rồi, không biết giờ bọn nó ra sao.'),
  me('Cũ hết rồi, ảnh với chữ mờ nhoè hết trơn, ai viết cái gì đây ta, nhìn không ra chữ gì hết. Nếu nhớ không nhầm hình như mình có cất mấy món đồ hồi đó lại, trong cái thùng đằng kia thì phải.'),
  me('Để đi xem lại coi có gì còn giữ lại gì được không.'),
];

/** Save cũ đã qua Trang 1 (đang chơi hoặc đã xong) → coi như đã qua phần nhập môn ở HUB. */
export function enteredPage1(save: SaveState): boolean {
  const st = save.days[PAGE1_DAY_ID]?.state;
  return st === 'in_progress' || st === 'completed' || save.current.memory_day_id === PAGE1_DAY_ID;
}

/** Đã vào ít nhất một ký ức → mỗi lần về phòng đứng ở giữa phòng; chưa thì còn là phần mở đầu, ngồi ở ghế bàn học. */
export function enteredAnyMemory(save: SaveState): boolean {
  return enteredPage1(save) || !!save.current.memory_day_id
    || Object.values(save.days).some((d) => d.state === 'in_progress' || d.state === 'completed');
}

/** Đã đọc xong sổ đỏ: cờ mới, hoặc quest nhập môn đã hoàn tất, hoặc đã vào Trang 1 (save cũ). */
export function notebookRead(save: SaveState, introQuestId: string): boolean {
  return !!save.flags[NOTEBOOK_READ_FLAG] || save.quests[introQuestId]?.state === 'completed' || enteredPage1(save);
}
