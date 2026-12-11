/** Bảng "Việc nhỏ trước giờ tan trường" — góc trái, dưới mục tiêu chính. Bấm tiêu đề để thu gọn/mở. */
import type { UiActions, UiState } from '../store';

export function ChecklistCard({ s, a }: { s: UiState; a: UiActions }) {
  const c = s.checklist;
  if (!c) return null;
  const allDone = c.done === c.total;
  // Cảm ứng: đang có thoại / lựa chọn thì tự thu thành viên nhỏ cho đỡ che cảnh (không đổi lựa chọn của người chơi, xong thoại là mở lại)
  const collapsed = s.checklistCollapsed || (s.device === 'touch' && !!(s.dialogue || s.choice));
  return (
    <div class={`hud-checklist${collapsed ? ' collapsed' : ''}${allDone ? ' all-done' : ''}`} data-testid="checklist">
      <button class="hud-checklist-head" data-act="checklist-toggle" onClick={a.toggleChecklist} aria-expanded={!collapsed}>
        <span class="title">{c.title}</span>
        <span class="count" data-testid="checklist-count">{c.done}/{c.total}</span>
      </button>
      {!collapsed && (
        <ul>
          {c.items.map((it) => (
            <li class={it.done ? 'done' : ''} data-item={it.id} data-done={String(it.done)}>
              <span class="box" aria-hidden="true">{it.done ? '✓' : ''}</span>
              <span class="label">{it.label}</span>
              {it.need > 1 && !it.done && <span class="n">{it.have}/{it.need}</span>}
              {c.reward && <span class="coin">+{c.reward.item} xu</span>}
            </li>
          ))}
        </ul>
      )}
      {!collapsed && c.reward && <div class="hud-checklist-bonus" data-testid="checklist-bonus">Xong hết: thưởng thêm +{c.reward.all} xu</div>}
    </div>
  );
}
