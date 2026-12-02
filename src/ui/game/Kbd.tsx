/**
 * Gợi ý phím. Trên cảm ứng (điện thoại/máy tính bảng) không có bàn phím nên KHÔNG vẽ gì cả;
 * máy tính vẫn thấy `<kbd>` như cũ. Thiết bị lấy từ `UiState.device` qua DeviceContext (GameUi đặt Provider),
 * nên đổi thiết bị giữa chừng thì chữ đổi theo ở lần vẽ lại.
 */
import { createContext } from 'preact';
import type { ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';

export type UiDevice = 'keyboard' | 'touch';

export const DeviceContext = createContext<UiDevice>('keyboard');

export function Kbd({ children, ...rest }: { children?: ComponentChildren; class?: string }) {
  if (useContext(DeviceContext) === 'touch') return null;
  return <kbd {...rest}>{children}</kbd>;
}
