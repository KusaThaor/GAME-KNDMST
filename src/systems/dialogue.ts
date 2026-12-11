/**
 * Hội thoại (F5): tên động + biến thể nam/nữ + dòng có điều kiện. Quy chuẩn: QUEST_CONTENT_FRAMEWORK_v1 §6.
 * Thuần hàm — UI chỉ việc hiện kết quả.
 */
import type { ContentIndex } from '../content/indexContent';
import type { DialogueLine, Gender } from '../content/types';
import { evalCondition, type ConditionContext } from '../core/conditions';

export type TextDevice = 'keyboard' | 'touch';
export interface PlayerProfile { player_name: string; gender: Gender; device?: TextDevice }
const DEFAULT_NAME = 'bạn';

/**
 * Token nhắc thao tác theo máy: `{act:<tên>}`. Bản bàn phím = đúng chữ cũ (laptop không đổi); bản cảm ứng không nhắc phím.
 * Chỉ thay CỤM nhắc phím — phần chữ còn lại của câu nằm ngoài token.
 */
export const ACT_TOKENS: Record<string, Record<TextDevice, string>> = {
  interact: { keyboard: 'nhấn E', touch: 'chạm nút ✋' },
  interact_bam: { keyboard: 'bấm E', touch: 'chạm nút ✋' },
  close: { keyboard: 'Esc', touch: 'nút Đóng' },
  photo: { keyboard: 'phím C', touch: 'nút Chụp' },
  hover: { keyboard: 'rê chuột', touch: 'chạm' },
};
const ACT_RE = /\{act:([a-z_]+)\}/g;

/** Thiết bị hiện tại cho mọi lời gọi `formatText` không chỉ rõ `device` (game.ts cập nhật khi input đổi thiết bị). */
let currentDevice: TextDevice = 'keyboard';
export function setTextDevice(d: TextDevice): void { currentDevice = d; }
export function getTextDevice(): TextDevice { return currentDevice; }

/** `{player_name}` → tên người chơi (không đổi hoa/thường); `{g:<khi nam>|<khi nữ>}` → theo giới đã chọn. */
export function formatText(text: string, p: PlayerProfile): string {
  return text
    .replace(/\{g:((?:\{player_name\}|[^|{}])*)\|((?:\{player_name\}|[^|{}])*)\}/g, (_m, male: string, female: string) => (p.gender === 'male' ? male : female))
    .replace(/\{player_name\}/g, () => p.player_name || DEFAULT_NAME)
    .replace(ACT_RE, (m, k: string) => ACT_TOKENS[k]?.[p.device ?? currentDevice] ?? m);
}

export type ResolvedLine = Pick<DialogueLine, "speaker" | "text" | "thought" | "name_override" | "label">;

/** Lọc dòng theo điều kiện: đạt → `text`; không đạt → `fallback` (rỗng/không có = bỏ dòng). */
export function resolveLines(lines: DialogueLine[], ctx: ConditionContext): ResolvedLine[] {
  const out: ResolvedLine[] = [];
  for (const line of lines) {
    const text = !line.when || evalCondition(line.when, ctx) ? line.text : line.fallback || undefined;
    if (text === undefined) continue;
    const { speaker, thought, name_override } = line;
    out.push({ speaker, text, thought, label: line.label, ...(name_override ? { name_override } : {}) });
  }
  return out;
}

/** Tên hiện trong ô thoại. Vai tạm (NPC_A…) đi qua bảng cast nên đổi cast không phải sửa nội dung. */
export function speakerName(ref: string, idx: ContentIndex, p: PlayerProfile): string {
  if (ref === 'narrator') return '';
  if (ref === 'player') return p.player_name || DEFAULT_NAME;
  const chr = idx.resolveActor(ref);
  return chr ? formatText(chr.display_name, p) : ref;
}
