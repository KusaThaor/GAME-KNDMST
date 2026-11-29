/** Thẻ hướng dẫn điều khiển đầu cảnh: danh sách việc, làm xong thì có dấu ✓; "Bỏ qua" để vào chuyện luôn. */
import { TUTORIAL_STEPS } from '../../../config/opening';
import type { UiActions, UiState } from '../store';

export function KeyHintCard({ keyHint, touch, a }: { keyHint: NonNullable<UiState['keyHint']>; touch: boolean; a: UiActions }) {
  const count = keyHint.steps.filter((s) => s.done).length;
  const all = count === keyHint.steps.length;
  return (
    <div class={`g-key-hint${all ? ' all-done' : ''}`} data-testid="key-hint">
      <div class="g-key-hint-head">
        <span class="g-key-hint-badge">Làm thử</span>
        <span class="g-key-hint-count">{all ? 'Xong rồi!' : `${count}/${keyHint.steps.length}`}</span>
        {!all && <button type="button" data-act="tutorial-skip" onClick={a.skipTutorial}>Bỏ qua</button>}
      </div>
      <ul>
        {keyHint.steps.map((s) => {
          const def = TUTORIAL_STEPS.find((t) => t.id === s.id)!;
          return (
            <li key={s.id} class={s.done ? 'done' : ''} data-step={s.id} data-done={String(s.done)}>
              <span class="box" aria-hidden="true">{s.done ? '✓' : ''}</span>
              <span>{touch ? def.touch : def.keyboard}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
