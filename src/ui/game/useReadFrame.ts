import { useEffect, useRef, useState } from 'preact/hooks';
import { READ_CHAR_MS, readGate, type ReadGate } from '../../game/readGate';

export interface ReadFrameView {
  /** Số ký tự đang hiện. */
  shown: number;
  /** Chữ chưa hiện đủ. */
  typing: boolean;
  /** Đã hết 500 ms sau khi hiện đủ → hiện "Tiếp". */
  ready: boolean;
}

/**
 * Hiện chữ dần cho MỘT khung đọc (luật ở game/readGate.ts). `key` đổi = khung mới (dùng đối tượng/mã khung,
 * KHÔNG dùng chữ: hai câu giống chữ vẫn là hai khung). Hiện đủ tự nhiên → báo cho `gate` để tính mốc 500 ms.
 */
export function useReadFrame(text: string, key: unknown, gate: ReadGate = readGate): ReadFrameView {
  const [, force] = useState(0);
  const len = useRef(0);
  const lastKey = useRef<unknown>(undefined);
  if (lastKey.current !== key) { lastKey.current = key; len.current = 0; }   // khung mới: về 0 ngay trong lượt vẽ, không nháy chữ cũ
  useEffect(() => gate.subscribe(() => force((n) => n + 1)), [gate]);
  useEffect(() => {
    len.current = 0;
    const frame = gate.frame;
    if (!text) { gate.reveal(frame); force((n) => n + 1); return; }
    const t = window.setInterval(() => {
      len.current += 1;
      if (len.current >= text.length) { window.clearInterval(t); gate.reveal(frame); }
      force((n) => n + 1);
    }, READ_CHAR_MS);
    return () => window.clearInterval(t);
  }, [key]);
  const done = gate.revealed || len.current >= text.length;
  return { shown: done ? text.length : len.current, typing: !done, ready: done && gate.ready() };
}
