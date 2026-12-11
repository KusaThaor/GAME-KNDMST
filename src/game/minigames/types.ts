import type { MinigameResult as EventResult } from '../../core/eventBus';

export interface MinigameResult {
  result: EventResult;
  score?: number;
  stars?: number;
  hints_used?: number;
}

export interface MinigameCtx {
  onFinish(result: MinigameResult): void;
  seed: number;
  opponentId: string | null;
  difficulty: string | null;
  /** Tham số riêng của bước (`Step.minigame.params`, vd. mg_cipher `{ phrase: 'duc' }`); Kho không truyền. */
  params?: Readonly<Record<string, unknown>>;
  /** Ví Xu Kỷ Niệm (chỉ cốt truyện) cho gợi ý trả phí; `spend` trả false khi thiếu xu và không trừ gì. */
  wallet?: { balance(): number; spend(coins: number): boolean };
  save: { get(key: string): unknown; set(key: string, value: unknown): void };
}

export interface MinigameInstance {
  dispose(): void;
  pause(): void;
  resume(): void;
}

export interface MinigameModule {
  id: string;
  title: string;
  kind: 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6' | 'special';
  /** `lines` = bản bàn phím/chuột (laptop, giữ nguyên chữ). `touch_lines` = bản cảm ứng (chỉ chạm/kéo); thiếu thì dùng `lines`. */
  rules: { lines: string[]; touch_lines?: string[]; image?: string };
  mount(el: HTMLElement, ctx: MinigameCtx): MinigameInstance;
  /** Lời giải hiện ra khi người chơi "Bỏ qua" thử thách (GDD §7.1) — runner phát thành một câu dẫn chuyện trước thoại kế. */
  reveal?(params?: Readonly<Record<string, unknown>>): string | null;
}
