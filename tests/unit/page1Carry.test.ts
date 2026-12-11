import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptFor, keepCarry, readCarry } from '../../src/ui/game/page1Carry';

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

beforeEach(() => {
  vi.stubGlobal('sessionStorage', new MemoryStorage());
  vi.stubGlobal('localStorage', new MemoryStorage());
});

afterEach(() => vi.unstubAllGlobals());

describe('page1Carry', () => {
  it('keeps three stable but distinct attempt IDs for one playthrough', () => {
    const page1 = attemptFor('page1');
    const exit = attemptFor('exit');
    const end = attemptFor('demo_end');

    expect(new Set([page1, exit, end]).size).toBe(3);
    expect(attemptFor('page1')).toBe(page1);
    expect(attemptFor('exit')).toBe(exit);
    expect(attemptFor('demo_end')).toBe(end);
  });

  it('stores the page1 attempt ID as the carry reference', () => {
    const page1 = '11111111-1111-4111-8111-111111111111';
    keepCarry(null, 'yes', page1);

    expect(readCarry(null)).toEqual({ notify: 'yes', id: page1, page1_attempt_id: page1 });
  });

  it('continues reading legacy carry values without inventing a page1 reference', () => {
    const legacy = '22222222-2222-4222-8222-222222222222';
    localStorage.setItem('vku.survey.p1notify', JSON.stringify({ notify: 'maybe', id: legacy }));

    expect(readCarry(null)).toEqual({ notify: 'maybe', id: legacy });
  });
});
