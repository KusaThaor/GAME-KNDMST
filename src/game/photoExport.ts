/** Đưa ảnh ra khỏi game: tải xuống máy, chia sẻ (Web Share) hoặc chép vào clipboard. Không gửi ảnh lên server nào. */

/** `suffix` phân biệt bản gửi đi (vd. '-co-khung', '-trang-so'); ảnh gốc không có. */
export function photoFileName(at: Date, suffix = ''): string {
  return `vung-ky-uc-${at.toISOString().replace(/[:.]/g, '-').slice(0, 19)}${suffix}.jpg`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari iOS cần URL còn sống lâu hơn một nhịp sau khi bấm.
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export type ShareResult = 'shared' | 'cancelled' | 'copied' | 'unsupported';

export interface ShareEnv {
  nav: {
    share?: (data: { files: File[]; title?: string }) => Promise<void>;
    canShare?: (data: { files: File[] }) => boolean;
    clipboard?: { write?: (items: never[]) => Promise<void> };
  };
  ClipboardItem: (new (data: Record<string, Promise<Blob>>) => unknown) | undefined;
  /** Clipboard của trình duyệt chỉ nhận PNG. */
  toPng(blob: Blob): Promise<Blob>;
}

async function toPng(blob: Blob): Promise<Blob> {
  const img = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = img.width; canvas.height = img.height;
  canvas.getContext('2d')!.drawImage(img, 0, 0);
  img.close();
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}

export const browserShareEnv = (): ShareEnv => ({
  nav: navigator as unknown as ShareEnv['nav'],
  ClipboardItem: (globalThis as { ClipboardItem?: ShareEnv['ClipboardItem'] }).ClipboardItem,
  toPng,
});

/**
 * Phải gọi NGAY trong lúc người chơi bấm nút (trình duyệt yêu cầu thao tác thật), nên ảnh cần có sẵn trong tay.
 */
export async function sharePhoto(blob: Blob, filename: string, env: ShareEnv = browserShareEnv()): Promise<ShareResult> {
  const { nav } = env;
  const files = [new File([blob], filename, { type: blob.type || 'image/jpeg' })];
  if (nav.share && nav.canShare?.({ files })) {
    try {
      await nav.share({ files });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  if (nav.clipboard?.write && env.ClipboardItem) {
    try {
      // Safari đòi tạo ClipboardItem ngay, PNG đưa vào dưới dạng Promise.
      await nav.clipboard.write([new env.ClipboardItem({ 'image/png': env.toPng(blob) }) as never]);
      return 'copied';
    } catch { /* bị chặn quyền */ }
  }
  return 'unsupported';
}
