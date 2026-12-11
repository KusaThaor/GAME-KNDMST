import { useEffect, useRef, useState } from 'preact/hooks';
import type { OutfitStyle } from '../../../config/cosmetics';
import type { UiActions, UiState } from '../store';
import { useAdvanceTap } from '../useAdvanceTap';
import { useReadFrame } from '../useReadFrame';
import { Pop } from './NoticeModal';
import { DialogueCharacterStage } from './DialogueCharacterStage';

type Side = 'left' | 'right';

interface DialogueEntry {
  id: number;
  who: string;
  text: string;
  side: Side;
}

export function DialogueBox({
  dialogue,
  outfit,
  showCharacter,
  a,
}: {
  dialogue: NonNullable<UiState['dialogue']>;
  outfit?: OutfitStyle;
  /** Chỉ Ngày ký ức mới dựng model nửa người: ở phòng 2026 người chơi đã 23 tuổi, rig chỉ có dáng học sinh. */
  showCharacter: boolean;
  touch?: boolean;
  a: UiActions;
}) {
  const seqRef = useRef(0);
  const lastKeyRef = useRef<unknown>(null);
  const lastSideRef = useRef<Side | null>(null);
  const lastWhoRef = useRef<string | null>(null);
  const sideMapRef = useRef(new Map<string, Side>());
  const [entries, setEntries] = useState<DialogueEntry[]>([]);

  useEffect(() => {
    // Khung = đối tượng `dialogue` (mỗi câu một đối tượng): hai câu giống chữ vẫn là hai khung, không bị gộp.
    if (dialogue === lastKeyRef.current) return;
    lastKeyRef.current = dialogue;

    let side: Side;
    const prevSide = lastSideRef.current;
    const prevWho = lastWhoRef.current;
    const known = dialogue.who ? sideMapRef.current.get(dialogue.who) : undefined;

    if (!prevSide) {
      side = 'left';
    } else if (dialogue.who && dialogue.who === prevWho) {
      side = prevSide;
    } else if (known && known !== prevSide) {
      side = known;
    } else {
      side = prevSide === 'left' ? 'right' : 'left';
    }

    if (dialogue.who) sideMapRef.current.set(dialogue.who, side);
    lastSideRef.current = side;
    lastWhoRef.current = dialogue.who;

    const nextEntry: DialogueEntry = {
      id: ++seqRef.current,
      who: dialogue.who,
      text: dialogue.text,
      side,
    };
    setEntries((prev) => [...prev.slice(-1), nextEntry]);
  }, [dialogue]);

  const current = entries[entries.length - 1] ?? {
    id: 0,
    who: dialogue.who,
    text: dialogue.text,
    side: 'left' as Side,
  };
  const previous = entries.length > 1 ? entries[entries.length - 2] : null;
  // GDD §12: chạm/bấm đơn ô thoại = qua một lượt; kéo bắt đầu trên ô / giữ lâu không qua (cùng luật với vùng cảnh).
  const tapNext = useAdvanceTap(a.tapAdvance, { token: dialogue });
  // Luật đọc chung (game/readGate.ts) — chữ hiện dần, 500 ms sau khi đủ chữ mới hiện "Tiếp" và mới cho qua câu.
  const read = useReadFrame(current.text, current.id);
  const visible = current.text.slice(0, read.shown);
  const rest = current.text.slice(read.shown);
  // Câu suy nghĩ: chỉ ẨN model (không gỡ) để khỏi tạo lại WebGL mỗi câu; khung thoại giữ nguyên bề ngang.
  const hideModel = !!dialogue.thought;
  const rigId = dialogue.rigId ?? 'player1';
  const grade = dialogue.grade ?? 6;

  return (
    <div class={`g-dlg-stage${showCharacter ? ' has-character' : ''}`}>
      {/* Khung thoại luôn cố định ở chính giữa màn hình; câu cũ chỉ đẩy thẳng lên trên */}
      {dialogue.thought ? (
        // Suy nghĩ (tr.18): popup giữa màn như lúc mở Hộp Kỷ Vật, cùng luật đọc. Model chỉ ẩn, không gỡ.
        <Pop class="g-card g-thought-pop g-click" testid="dialogue" act="next" tap={tapNext}>
          {current.who && <div class="g-thought-who" style={{ color: dialogue.color }}>{current.who}</div>}
          <p class="text" data-full-text={current.text}>
            <span>{visible}</span>{rest && <span class="g-read-rest" aria-hidden="true">{rest}</span>}
          </p>
          <div class="next">{read.ready ? 'Tiếp ▸' : ' '}</div>
        </Pop>
      ) : (
      <div class="g-dlg-stack">
        {previous && (
          <div key={previous.id} class="g-dlg-row is-prev">
            {previous.who && <div class="g-dlg-name-oval">{previous.who}</div>}
            <div class="g-dlg-box">
              <div class="g-dlg-prev-text">{previous.text}</div>
            </div>
          </div>
        )}
        <div
          key={current.id}
          class="g-dlg-row is-current g-click"
          data-testid="dialogue"
          data-act="next"
          {...tapNext}
        >
          {current.who && <div class="g-dlg-name-oval">{current.who}</div>}
          <div class="g-dlg-box">
            {showCharacter && !hideModel && <span class={`g-dlg-tail is-${current.side}`} aria-hidden="true" />}
            <div class="text" data-full-text={current.text}>
              <span>{visible}</span>{rest && <span class="g-read-rest" aria-hidden="true">{rest}</span>}
            </div>
            {read.ready && <div class="next" data-testid="read-next">Tiếp ▸</div>}
          </div>
        </div>
      </div>
      )}
      {/* Model 3D thật đứng ở bên trái hoặc phải cạnh khung thoại trung tâm */}
      {showCharacter && (
        <DialogueCharacterStage
          rigId={rigId}
          grade={grade}
          outfit={outfit}
          who={current.who}
          side={current.side}
          hidden={hideModel}
          talkKey={`${current.id}:${dialogue.speakerId ?? current.who}:${current.text}`}
        />
      )}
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
