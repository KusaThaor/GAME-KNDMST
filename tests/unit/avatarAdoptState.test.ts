import { describe, expect, it } from 'vitest';
import { buildCharacter } from '../../src/actors/character/build';
import { DEFAULT_OUTFIT } from '../../src/config/cosmetics';
import { rigAvatar } from '../../src/actors/player/avatar';

/** Đổi trang phục = thay model người chơi giữa chừng: model mới phải giữ dáng, nhịp animation và đồ đang cầm. */
describe('Avatar.adoptStateFrom (đổi trang phục giữa chừng)', () => {
  const make = (outfit = DEFAULT_OUTFIT) => rigAvatar(buildCharacter('player1', 6, { outfit }), 0);
  const handSlot = (a: ReturnType<typeof make>) =>
    a.root.getObjectByName('handPropSlot');

  it('giữ tư thế đang ngồi, không bật về idle', () => {
    const prev = make();
    prev.setMotion('sit', 0);
    for (let i = 0; i < 30; i++) prev.update(1 / 30);

    const next = make({ ...DEFAULT_OUTFIT, accessory: 'none' });
    next.adoptStateFrom!(prev);
    expect(next.motion).toBe('sit');

    // Khung hình đầu tiên sau khi thay: dáng người khớp model cũ (không có pha chuyển từ idle).
    prev.update(1 / 60);
    next.update(1 / 60);
    const bones = (a: ReturnType<typeof make>) => {
      const r = a.root.children[0];
      return r.position.y;
    };
    expect(bones(next)).toBeCloseTo(bones(prev), 5);
  });

  it('giữ đồ đang cầm', () => {
    const prev = make();
    prev.setProp!('prop.notebook');
    expect(handSlot(prev)?.children.length).toBeGreaterThan(0);

    const next = make();
    next.adoptStateFrom!(prev);
    expect(handSlot(next)?.children.length).toBeGreaterThan(0);
  });

  it('không cầm gì thì model mới cũng không cầm gì', () => {
    const prev = make();
    const next = make();
    next.adoptStateFrom!(prev);
    expect(handSlot(next)?.children.length ?? 0).toBe(0);
  });

  it('giữ trạng thái ẩn/hiện', () => {
    const prev = make();
    prev.root.visible = false;
    const next = make();
    next.adoptStateFrom!(prev);
    expect(next.root.visible).toBe(false);
  });
});
