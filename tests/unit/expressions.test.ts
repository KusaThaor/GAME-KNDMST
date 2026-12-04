import { describe, expect, it } from 'vitest';
import { buildCharacter, type CharacterRig, type Expression } from '../../src/actors/character/build';
import { rigAvatar } from '../../src/actors/player/avatar';

const ALL: Expression[] = ['neutral', 'happy', 'talk', 'surprised', 'wink', 'laugh', 'shy', 'cool', 'pout'];

/** Những gì mắt người thấy trên mặt: bộ phận nào đang hiện, to nhỏ và nghiêng ra sao. */
const faceOf = (rig: CharacterRig) => JSON.stringify(rig.faceFeatures.map((o) => (o.visible ? [o.scale.toArray(), +o.rotation.z.toFixed(3)] : 0)));

const player = () => buildCharacter('player1', 6);
const wear = (e: Expression) => { const r = player(); r.setExpression(e); return faceOf(r); };

describe('biểu cảm khuôn mặt', () => {
  it('chín biểu cảm cho chín khuôn mặt khác nhau', () => {
    expect(new Set(ALL.map(wear)).size).toBe(ALL.length);
  });

  it('đổi qua mọi biểu cảm rồi về lại thì mặt y như ban đầu (không sót má, lông mày, mí mắt)', () => {
    const rig = player();
    rig.setExpression('neutral');
    const start = faceOf(rig);
    for (const e of ALL) rig.setExpression(e);
    rig.setExpression('neutral');
    expect(faceOf(rig)).toBe(start);
  });

  it('nháy mắt: đúng một mắt mở', () => {
    const rig = player();
    rig.setExpression('wink');
    expect(rig.eyes.open.map((o) => o.visible).sort()).toEqual([false, true]);
    expect(rig.eyes.happy.map((o) => o.visible).sort()).toEqual([false, true]);
  });

  it('chớp mắt xong, mắt lim dim của "điềm tĩnh" vẫn lim dim', () => {
    const rig = player();
    rig.setExpression('cool');
    const half = rig.eyes.open[0].scale.y;
    expect(half).toBeLessThan(0.8);
    rig.setBlink(1); rig.setBlink(0);
    expect(rig.eyes.open[0].scale.y).toBeCloseTo(half);
  });
});

describe('biểu cảm tự chọn không bị dáng ghi đè', () => {
  const posing = () => {
    const rig = player();
    const avatar = rigAvatar(rig, 0);
    return { rig, avatar, step: () => { for (let i = 0; i < 20; i++) avatar.update(1 / 30); } };
  };

  it('chọn rồi đổi dáng: mặt giữ nguyên; trả về "theo dáng" thì dáng quyết định lại', () => {
    const { rig, avatar, step } = posing();
    avatar.setExpression!('pout');
    const pout = faceOf(rig);
    for (const m of ['pose_peace', 'think', 'walk', 'talk', 'idle'] as const) {
      avatar.setMotion(m);
      step();
      expect(rig.mouth.smile.visible, m).toBe(false);
    }
    expect(faceOf(rig)).toBe(pout);

    avatar.setExpression!(null);
    avatar.setMotion('pose_peace');
    expect(rig.eyes.happy.every((o) => o.visible)).toBe(true);
  });

  it('thay trang phục giữa chừng vẫn giữ mặt đã chọn', () => {
    const { avatar } = posing();
    avatar.setExpression!('wink');
    const rig = player();
    const next = rigAvatar(rig, 0);
    next.adoptStateFrom!(avatar);
    expect(rig.eyes.happy.filter((o) => o.visible)).toHaveLength(1);
  });
});
