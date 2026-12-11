import type { RoundOutcome } from '../../systems/rewards';
import type { MinigameCtx, MinigameInstance, MinigameModule, MinigameResult } from './types';

/**
 * Vòng đời một lần mở trò (GDD Trang 1 v0.4 §13):
 * - Màn luật chỉ có "Bắt đầu" (Kho thêm lối "Về Kho"). Không bỏ qua từ màn luật.
 * - `quit()` = bỏ ván: không phải kết quả — không đếm thua, không thưởng. Cốt truyện quay về màn luật;
 *   Kho (có `hooks.close`) đóng trò về Kho.
 * - Kết quả do luật trò → `hooks.finished` chốt và trả `RoundOutcome` (thưởng, đi tiếp được chưa, số lần thua, mở bỏ qua).
 * - `next()` chỉ khi lượt được đi tiếp; `skip()` chỉ khi `outcome.canSkip`.
 */
export interface HostHooks {
  changed(): void;
  started(): void;
  /** Lượt kết thúc (kể cả `quit` khi đang chơi — để analytics giữ cặp started/finished). Trả kết cục cho màn kết quả; bỏ qua với `quit`. */
  finished(round: MinigameResult, duration: number): RoundOutcome | void;
  /** Đi tiếp sau lượt đạt (cốt truyện) / về Kho (Kho). */
  next(): void;
  /** "Bỏ qua" sau đủ lần thua (chỉ cốt truyện). */
  skip?(): void;
  /** Có → bỏ ván/đóng sẽ rời trò về nơi mở (Kho). Không → bỏ ván quay lại màn luật. */
  close?(): void;
}

export class MinigameHost {
  phase: 'rules' | 'playing' | 'result' | 'closed' = 'rules';
  overlay: 'menu' | 'help' | null = null;
  result?: MinigameResult;
  /** Kết cục của lượt vừa xong (thưởng, đếm thua, bỏ qua) — null khi chưa có hoặc hook không trả. */
  outcome: RoundOutcome | null = null;
  private instance?: MinigameInstance;
  private attempt = 0;
  private since = 0;
  private elapsed = 0;

  constructor(readonly game: MinigameModule, readonly seen: boolean,
    private ctx: Omit<MinigameCtx, 'onFinish' | 'seed'>, private hooks: HostHooks,
    private now = () => performance.now()) {}

  /** Kho: có lối đóng về Kho độc lập với bỏ qua. */
  get closable() { return !!this.hooks.close; }
  /** Màn kết quả cho đi tiếp (mặc định có khi hook không trả kết cục). */
  get canNext() { return this.phase === 'result' && this.outcome?.passed !== false; }
  get canSkip() { return this.phase === 'result' && !!this.outcome?.canSkip && !!this.hooks.skip; }

  play(el: HTMLElement) {
    if (this.overlay || (this.phase !== 'rules' && this.phase !== 'result')) return;
    const attempt = this.begin();
    const instance = this.game.mount(el, {
      ...this.ctx, seed: Math.floor(Math.random() * 0x100000000),
      onFinish: round => {
        if (this.attempt === attempt && this.phase === 'playing' && !this.overlay) this.finish(round);
      },
    });
    // Một module có thể trả kết quả ngay trong mount (phase đã đổi trong onFinish).
    if ((this.phase as MinigameHost['phase']) === 'playing' && this.attempt === attempt) this.instance = instance;
    else instance.dispose();
    this.hooks.changed();
  }

  private begin() {
    const attempt = ++this.attempt;
    this.phase = 'playing';
    this.elapsed = 0;
    this.since = this.now();
    this.result = undefined;
    this.outcome = null;
    this.hooks.started();
    return attempt;
  }

  toggleOverlay(kind: 'menu' | 'help') {
    if (this.phase === 'closed') return;
    if (this.overlay && this.overlay !== kind) {
      this.overlay = kind;
    } else if (this.overlay) {
      this.overlay = null;
      if (this.phase === 'playing') {
        this.since = this.now();
        this.instance?.resume();
      }
    } else {
      this.overlay = kind;
      if (this.phase === 'playing') {
        this.elapsed += this.now() - this.since;
        this.instance?.pause();
      }
    }
    this.hooks.changed();
  }

  private stopClock() {
    if (this.phase === 'playing' && !this.overlay) this.elapsed += this.now() - this.since;
    this.instance?.dispose();
    this.instance = undefined;
    return Math.round(this.elapsed / 1000);
  }

  private finish(round: MinigameResult) {
    const duration = this.stopClock();
    this.phase = 'result';
    this.overlay = null;
    this.result = round;
    this.outcome = this.hooks.finished(round, duration) ?? null;
    this.hooks.changed();
  }

  /**
   * Chốt kết quả lượt từ bên ngoài (bot/lab, trò không tự gọi). Ở màn luật/kết quả thì mở một lượt mới rồi chốt ngay.
   * Đi qua đúng đường `finished` như lượt thật (thưởng/đếm thua giống người chơi).
   */
  settle(round: MinigameResult) {
    if (this.phase === 'closed' || round.result === 'quit') return;
    this.overlay = null;
    if (this.phase !== 'playing') this.begin();
    this.finish(round);
  }

  /** Bỏ ván / đóng trò: không phải kết quả. */
  quit() {
    if (this.phase === 'closed') return;
    if (this.phase === 'playing') {
      const duration = this.stopClock();
      this.hooks.finished({ result: 'quit' }, duration);
    }
    this.overlay = null;
    this.result = undefined;
    this.outcome = null;
    if (this.hooks.close) {
      this.dispose();
      this.hooks.close();
      return;
    }
    this.phase = 'rules';
    this.hooks.changed();
  }

  next() {
    if (!this.canNext) return;
    this.dispose();
    this.hooks.next();
  }

  skip() {
    if (!this.canSkip) return;
    this.dispose();
    this.hooks.skip!();
  }

  dispose() {
    this.phase = 'closed';
    this.instance?.dispose();
    this.instance = undefined;
  }
}
