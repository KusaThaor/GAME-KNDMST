import { describe, expect, it, vi } from 'vitest';
import { photoFileName, sharePhoto, type ShareEnv } from '../../src/game/photoExport';

const jpg = new Blob(['x'], { type: 'image/jpeg' });
const toPng = async () => new Blob(['p'], { type: 'image/png' });
class Item { constructor(public data: Record<string, unknown>) {} }

const env = (over: Partial<ShareEnv> = {}): ShareEnv => ({ nav: {}, ClipboardItem: undefined, toPng, ...over });
const abort = () => Object.assign(new Error('cancel'), { name: 'AbortError' });

describe('chia sẻ ảnh', () => {
  it('máy hỗ trợ chia sẻ file → dùng Web Share', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    expect(await sharePhoto(jpg, 'a.jpg', env({ nav: { share, canShare: () => true } }))).toBe('shared');
    expect(share.mock.calls[0][0].files[0].name).toBe('a.jpg');
  });

  it('người chơi bấm hủy hộp chia sẻ → "cancelled", không tự chép vào clipboard', async () => {
    const write = vi.fn();
    const r = await sharePhoto(jpg, 'a.jpg', env({ nav: { share: () => Promise.reject(abort()), canShare: () => true, clipboard: { write } }, ClipboardItem: Item as never }));
    expect(r).toBe('cancelled');
    expect(write).not.toHaveBeenCalled();
  });

  it('không chia sẻ được file → chép ảnh PNG vào clipboard', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const share = vi.fn();
    const r = await sharePhoto(jpg, 'a.jpg', env({ nav: { share, canShare: () => false, clipboard: { write } }, ClipboardItem: Item as never }));
    expect(r).toBe('copied');
    expect(share).not.toHaveBeenCalled();
    expect(Object.keys((write.mock.calls[0][0][0] as Item).data)).toEqual(['image/png']);
  });

  it('Web Share lỗi khác hủy → vẫn thử clipboard', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const r = await sharePhoto(jpg, 'a.jpg', env({ nav: { share: () => Promise.reject(new Error('NotAllowed')), canShare: () => true, clipboard: { write } }, ClipboardItem: Item as never }));
    expect(r).toBe('copied');
  });

  it('không có gì hỗ trợ, hoặc clipboard bị chặn → "unsupported"', async () => {
    expect(await sharePhoto(jpg, 'a.jpg', env())).toBe('unsupported');
    const r = await sharePhoto(jpg, 'a.jpg', env({ nav: { clipboard: { write: () => Promise.reject(new Error('denied')) } }, ClipboardItem: Item as never }));
    expect(r).toBe('unsupported');
  });

  it('tên file theo thời điểm chụp, không có ký tự cấm', () => {
    expect(photoFileName(new Date('2026-12-01T08:09:10.500Z'))).toBe('vung-ky-uc-2026-12-01T08-09-10.jpg');
  });
});
