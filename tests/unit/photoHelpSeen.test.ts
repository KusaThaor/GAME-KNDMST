import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHOTO_MODE_CONFIG } from '../../src/config/photoMode';
import { autoOpenPhotoHelp, photoHelpRemember, photoHelpSeen } from '../../src/game/photoHelpSeen';

const KEY = PHOTO_MODE_CONFIG.help_seen_key;

function fakeStorage() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
}

afterEach(() => vi.unstubAllGlobals());

describe('cờ "đã xem hướng dẫn máy ảnh"', () => {
  it('chưa có khóa thì chưa xem; ghi rồi thì đã xem', () => {
    const st = fakeStorage();
    vi.stubGlobal('localStorage', st);
    expect(photoHelpSeen()).toBe(false);
    photoHelpRemember();
    expect(st.data.get(KEY)).toBe('1');
    expect(photoHelpSeen()).toBe(true);
  });

  it('lần đầu tự mở đúng một lần, những lần sau không mở', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    const open = vi.fn();
    expect(autoOpenPhotoHelp(open, true)).toBe(true);
    expect(autoOpenPhotoHelp(open, true)).toBe(false);
    expect(autoOpenPhotoHelp(open, true)).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('khóa đã đặt sẵn (vd. e2e) thì không tự mở', () => {
    const st = fakeStorage();
    st.data.set(KEY, '1');
    vi.stubGlobal('localStorage', st);
    const open = vi.fn();
    expect(autoOpenPhotoHelp(open, true)).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it('localStorage ném lỗi (bị chặn lưu): không văng, coi như chưa xem, vẫn mở được', () => {
    const boom = () => { throw new Error('SecurityError'); };
    vi.stubGlobal('localStorage', { getItem: boom, setItem: boom });
    expect(photoHelpSeen()).toBe(false);
    expect(() => photoHelpRemember()).not.toThrow();
    const open = vi.fn();
    expect(autoOpenPhotoHelp(open, true)).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('đang tạm ẩn Hướng dẫn: không tự mở và không ghi cờ (bật lại thì người chơi vẫn được xem lần đầu)', () => {
    const st = fakeStorage();
    vi.stubGlobal('localStorage', st);
    const open = vi.fn();
    expect(PHOTO_MODE_CONFIG.help_enabled).toBe(false);
    expect(autoOpenPhotoHelp(open)).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(st.data.has(KEY)).toBe(false);
  });

  it('không có localStorage nào cả: cũng không văng', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(photoHelpSeen()).toBe(false);
    expect(() => photoHelpRemember()).not.toThrow();
  });
});
