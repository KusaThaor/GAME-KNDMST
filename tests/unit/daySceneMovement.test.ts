import { describe, expect, it } from 'vitest';
import { clearForcedMotionOnMove } from '../../src/game/scenes/dayScene';

describe('player forced motion', () => {
  it('keeps an emote while idle but releases it for forward or sideways movement', () => {
    expect(clearForcedMotionOnMove('pose_wave', null)).toBe('pose_wave');
    expect(clearForcedMotionOnMove('pose_wave', { forward: 0, strafe: 0, run: false })).toBe('pose_wave');
    expect(clearForcedMotionOnMove('pose_wave', { forward: 1, strafe: 0, run: false })).toBeNull();
    expect(clearForcedMotionOnMove('pose_wave', { forward: 0, strafe: -1, run: true })).toBeNull();
  });
});
