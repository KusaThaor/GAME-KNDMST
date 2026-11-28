import type { UiActions, UiState } from '../store';

export function DialogueBox({ dialogue, touch, a }: { dialogue: NonNullable<UiState['dialogue']>; touch: boolean; a: UiActions }) {
  return (
    <div class="hud-dialogue g-click" data-testid="dialogue" data-act="next" onClick={a.next}>
      {dialogue.who && <div class="who" style={{ color: dialogue.color }}>{dialogue.who}</div>}
      <div class="text">{dialogue.text}</div>
      <div class="next">{touch ? 'Chạm ▸' : 'Space ▸'}</div>
    </div>
  );
}

/**
 * Góc khám phá: cùng ô thoại nhưng chỉ để đọc — không bấm, không chờ Space, không khóa điều khiển; tự tắt (discoveryRunner).
 * Không có `data-act`, `pointer-events: none` nên không chặn kéo camera hay bấm vào cảnh.
 */
export function ThoughtBox({ thought }: { thought: NonNullable<UiState['thought']> }) {
  return (
    <div class="hud-dialogue hud-thought" data-testid="thought">
      {thought.who && <div class="who" style={{ color: thought.color }}>{thought.who}</div>}
      <div class="text">{thought.text}</div>
    </div>
  );
}
