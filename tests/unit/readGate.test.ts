import { describe, expect, it, vi } from 'vitest';
import { confirmIntro, introReady, latchReached, signupMissing } from '../../src/landing/readGate';

describe('readGate', () => {
  it('latchReached chỉ lên, không xuống', () => {
    expect(latchReached(false, false)).toBe(false);
    expect(latchReached(false, true)).toBe(true);
    expect(latchReached(true, false)).toBe(true);
    expect(latchReached(true, true)).toBe(true);
  });
  it('introReady cần đủ ba điều kiện', () => {
    for (const reached of [false, true]) for (const read of [false, true]) for (const agree of [false, true]) {
      expect(introReady({ reached, read, agree })).toBe(reached && read && agree);
    }
  });
  it('confirmIntro chưa đủ thì không gọi gì', () => {
    const a = { count: vi.fn(), write: vi.fn(), go: vi.fn() };
    expect(confirmIntro({ reached: false, read: true, agree: true }, a)).toBe(false);
    expect(confirmIntro({ reached: true, read: true, agree: false }, a)).toBe(false);
    expect(a.count).not.toHaveBeenCalled(); expect(a.write).not.toHaveBeenCalled(); expect(a.go).not.toHaveBeenCalled();
  });
  it('confirmIntro đủ thì gọi đúng thứ tự count, write, go', () => {
    const order: string[] = [];
    const ok = confirmIntro({ reached: true, read: true, agree: true }, { count: () => order.push('count'), write: () => order.push('write'), go: () => order.push('go') });
    expect(ok).toBe(true);
    expect(order).toEqual(['count', 'write', 'go']);
  });
  it('signupMissing', () => {
    expect(signupMissing({ reached: true, age16: true, account: true })).toEqual([]);
    expect(signupMissing({ reached: false, age16: true, account: true })).toEqual(['notice']);
    expect(signupMissing({ reached: true, age16: false, account: true })).toEqual(['age16']);
    expect(signupMissing({ reached: false, age16: false, account: false })).toEqual(['notice', 'age16', 'account']);
  });
});
