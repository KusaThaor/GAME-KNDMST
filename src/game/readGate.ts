/**
 * Luật đọc chung cho MỌI câu thoại / lời dẫn / suy nghĩ (chủ dự án chốt 11/12, "lại chơi và fix" tr.9–12, 18):
 *  1. Chữ hiện dần ở nhịp đọc thường, không tự chuyển câu.
 *  2. Bấm lúc chữ đang chạy → hiện đủ câu hiện tại (chưa chuyển).
 *  3. Tính `READ_SETTLE_MS` từ ĐÚNG lúc chữ hiện đủ (kể cả hiện đủ tự nhiên). Trong khoảng này mọi cú bấm bị bỏ, không xếp hàng.
 *  4. Hết khoảng đó mới hiện "Tiếp"; phải có MỘT lần bấm mới mới sang câu/đóng. Giữ phím không phải lần bấm mới
 *     (input.ts chỉ báo keydown không lặp).
 *
 * Một mốc thời gian cho mỗi khung: `begin()` mở khung mới (mỗi lần ui.dialogue / ui.narrator / ui.choice đổi đối tượng —
 * hai câu giống chữ vẫn là hai khung), `reveal()` đóng mốc "hiện đủ", `press()` phân loại cú bấm.
 * Thuần logic, không đụng DOM; thời gian truyền vào (`now`) nên kiểm 499/500 ms bằng fake timer được.
 */
export const READ_SETTLE_MS = 500;
/** Nhịp hiện chữ: ms mỗi ký tự (như lời dẫn cũ, ~24 ms). */
export const READ_CHAR_MS = 24;

export type PressResult = 'none' | 'reveal' | 'ignore' | 'advance';

export class ReadGate {
  private id = 0;
  private active = false;
  private revealedAt: number | null = null;
  private settled = false;
  private spent = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private subs = new Set<() => void>();

  constructor(private readonly clock: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())) {}

  /** Mã khung hiện tại (tăng mỗi `begin`). */
  get frame(): number { return this.id; }
  get isActive(): boolean { return this.active; }
  /** Chữ đã hiện đủ. */
  get revealed(): boolean { return this.active && this.revealedAt !== null; }
  /** Đã hết khoảng chờ → hiện "Tiếp" / cho phép sang câu. */
  ready(now = this.clock()): boolean { return this.revealed && !this.spent && (this.settled || now - this.revealedAt! >= READ_SETTLE_MS); }

  subscribe(fn: () => void): () => void { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  private emit() { for (const f of [...this.subs]) f(); }
  private clear() { if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; } }

  /** Mở khung mới. `revealed` = chữ có sẵn đủ ngay (vd. khung chọn): mốc tính từ lúc mở. */
  begin(revealed = false, now = this.clock()): number {
    this.clear();
    this.active = true;
    this.id++;
    this.revealedAt = null; this.settled = false; this.spent = false;
    if (revealed) this.markRevealed(now);
    this.emit();
    return this.id;
  }

  /** Hết khung (không còn thoại/lời dẫn). */
  end(): void {
    if (!this.active) return;
    this.clear();
    this.active = false;
    this.revealedAt = null; this.settled = false; this.spent = false;
    this.emit();
  }

  /** Chữ vừa hiện đủ tự nhiên. Chỉ nhận cho đúng khung đang mở và chỉ lần đầu. */
  reveal(frame: number, now = this.clock()): void {
    if (!this.active || frame !== this.id || this.revealedAt !== null) return;
    this.markRevealed(now);
    this.emit();
  }

  private markRevealed(now: number) {
    this.revealedAt = now;
    this.clear();
    // đủ 500 ms thì báo giao diện hiện "Tiếp" (chỉ để vẽ lại; quyết định cho qua dựa trên mốc thời gian, không dựa timer)
    this.timer = setTimeout(() => { this.timer = null; this.settled = true; this.emit(); }, READ_SETTLE_MS);
  }

  /**
   * CHỈ cho bot/lab (botStep): coi khung hiện tại đã hiện đủ và đã qua khoảng chờ để bot đọc nhanh cả kịch bản.
   * Người chơi thật không bao giờ đi qua hàm này; luật 500 ms được kiểm riêng bằng unit test và spec dùng chuột/phím thật.
   */
  skipWait(now = this.clock()): void {
    if (!this.active) return;
    this.clear();
    this.revealedAt = now - READ_SETTLE_MS; this.settled = true;
    this.emit();
  }

  /** Phân loại một cú bấm MỚI (đã lọc phím giữ). */
  press(now = this.clock()): PressResult {
    if (!this.active) return 'none';
    if (this.revealedAt === null) { this.markRevealed(now); this.emit(); return 'reveal'; }
    if (this.spent || !this.ready(now)) return 'ignore';
    this.spent = true;                          // một khung chỉ cho qua đúng một lần; bấm thêm trước khi khung kế hiện = bỏ
    return 'advance';
  }
}

/** Bộ chặn dùng chung cho cả game (một khung đọc tại một thời điểm). */
export const readGate = new ReadGate();

/** Khung chọn (sau câu hỏi): nút chọn chỉ nhận sau `READ_SETTLE_MS`, để cú bấm vừa qua câu trước không rơi vào lựa chọn. */
export const choiceReadGate = new ReadGate();
