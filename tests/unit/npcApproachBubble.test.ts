/**
 * Đức tự chạy tới người chơi (cảnh mở đầu Trang 1) và bong bóng thoại trên đầu NPC — chạy trên bản đồ map_thcs thật.
 */
import { afterEach, describe, expect, it } from 'vitest';

// Mock tối thiểu cho Node.js khi buildDayScene dựng sky/dressing/backdrop/bong bóng có dùng canvas 2D (như trang1Staging.test.ts).
if (typeof document === 'undefined') {
  const ctx = {
    canvas: null as unknown,
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'top',
    fillRect: () => {}, strokeRect: () => {}, clearRect: () => {}, fillText: () => {},
    beginPath: () => {}, moveTo: () => {}, lineTo: () => {}, stroke: () => {}, fill: () => {}, closePath: () => {},
    arc: () => {}, ellipse: () => {}, save: () => {}, restore: () => {}, translate: () => {}, rotate: () => {}, scale: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  const makeCanvas = (w = 256, h = 256) => {
    const c = { width: w, height: h, getContext: () => ctx };
    ctx.canvas = c;
    return c;
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? makeCanvas(512, 512) : {}),
  };
}

import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import type { MemoryDay } from '../../src/content/types';
import { buildDayScene, type DayScene } from '../../src/game/scenes/dayScene';
import { readAsset } from '../../scripts/world-cli';

const idx = indexContent(CONTENT, contentConfig('test'));
const day = idx.days.get('d.g06.01') as MemoryDay;

let ds: DayScene | null = null;
const build = async () => (ds = await buildDayScene(day, idx, 'male', { fetchAsset: readAsset }));
afterEach(() => { ds?.dispose(); ds = null; });

const duc = (s: DayScene) => s.targets.find((t) => t.id === 'NPC_A')!.position;
const gap = (s: DayScene) => Math.hypot(duc(s).x - s.playerPosition.x, duc(s).z - s.playerPosition.z);
/** Chạy khung hình (30 fps) tới khi lời hứa xong; trả kết quả + đoạn nhảy dài nhất giữa hai khung của Đức. */
async function drive(s: DayScene, p: Promise<boolean>, maxFrames = 600) {
  let result: boolean | null = null;
  void p.then((v) => { result = v; });
  let maxJump = 0, frames = 0;
  let prev = duc(s).clone();
  while (result === null && frames < maxFrames) {
    s.update(1 / 30, frames / 30, { move: null, look: null });
    maxJump = Math.max(maxJump, Math.hypot(duc(s).x - prev.x, duc(s).z - prev.z));
    prev = duc(s).clone();
    frames++;
    await Promise.resolve();
  }
  return { result: result as boolean | null, maxJump, seconds: frames / 30 };
}
const expectFacingPlayer = (s: DayScene) => {
  const want = Math.atan2(s.playerPosition.x - duc(s).x, s.playerPosition.z - duc(s).z);
  const got = s.actorPose('NPC_A')!.facing;
  expect(Math.abs(Math.atan2(Math.sin(got - want), Math.cos(got - want)))).toBeLessThan(0.1);
};

describe('Đức chạy tới người chơi', () => {
  it('lúc vào cảnh Đức đứng đủ xa để thấy chạy tới', async () => {
    const s = await build();
    expect(gap(s)).toBeGreaterThan(6);
    expect(gap(s)).toBeLessThan(14);
  }, 30_000);

  it('người chơi đứng ở điểm xuất hiện: Đức chạy liền mạch (không nhảy cóc), dừng ngay trước mặt và quay mặt nhìn', async () => {
    const s = await build();
    const r = await drive(s, s.approachPlayer('NPC_A'));
    expect(r.result).toBe(true);
    expect(r.maxJump).toBeLessThan(5.5 / 30 + 0.1);
    expect(r.seconds).toBeGreaterThan(0.8);
    expect(r.seconds).toBeLessThan(5);
    expect(gap(s)).toBeGreaterThan(0.6);
    expect(gap(s)).toBeLessThan(1.9);
    expectFacingPlayer(s);
  }, 30_000);

  it('người chơi đã đi chỗ khác trong sân: Đức vẫn tới đúng chỗ mới', async () => {
    const s = await build();
    s.teleport(-4, 6);
    const r = await drive(s, s.approachPlayer('NPC_A'));
    expect(r.result).toBe(true);
    expect(gap(s)).toBeLessThan(1.9);
    expectFacingPlayer(s);
  }, 30_000);

  it('người chơi đã vào lớp (xa, khuất tường): Đức vẫn tới được, trong vài giây', async () => {
    const s = await build();
    s.teleportActor('player', 'spot.thcs.board_group');
    const r = await drive(s, s.approachPlayer('NPC_A'));
    expect(r.result).toBe(true);
    expect(r.seconds).toBeLessThan(7);
    expect(gap(s)).toBeLessThan(1.9);
    expect(Math.abs(duc(s).y - s.playerPosition.y)).toBeLessThan(0.4);
  }, 30_000);

  it('rời cảnh giữa lúc Đức đang chạy: trả false (không bắt chuyện)', async () => {
    const s = await build();
    const p = s.approachPlayer('NPC_A');
    s.update(1 / 30, 0, { move: null, look: null });
    s.dispose();
    ds = null;
    expect(await p).toBe(false);
  }, 30_000);
});

describe('bong bóng thoại trên đầu NPC', () => {
  it('chỉ hiện trên NPC được yêu cầu, nổi phía trên đầu; danh sách rỗng thì ẩn hết', async () => {
    const s = await build();
    expect(s.talkBubbles()).toEqual([]);
    s.setTalkBubbles(['NPC_B']);
    s.update(1 / 30, 0, { move: null, look: null });
    const list = s.talkBubbles();
    expect(list.map((b) => b.id)).toEqual(['NPC_B']);
    const chau = s.targets.find((t) => t.id === 'NPC_B')!.position;
    expect(list[0].y).toBeGreaterThan(chau.y + 1.3);
    expect(Math.hypot(list[0].x - chau.x, list[0].z - chau.z)).toBeLessThan(0.1);
    s.setTalkBubbles([]);
    expect(s.talkBubbles()).toEqual([]);
  }, 30_000);

  it('NPC bị ẩn hoặc đang chạy thì không có bong bóng; id lạ thì bỏ qua', async () => {
    const s = await build();
    s.setTalkBubbles(['NPC_A', 'NPC_B', 'khong_co']);
    s.setActorVisible('NPC_B', false);
    void s.approachPlayer('NPC_A');
    s.update(1 / 30, 0, { move: null, look: null });
    expect(s.talkBubbles()).toEqual([]);
  }, 30_000);

  it('không dính vào ảnh chụp: ẩn cùng các vòng đánh dấu', async () => {
    const s = await build();
    s.setTalkBubbles(['NPC_B']);
    s.setGizmosVisible(false);
    const sprite = s.scene.getObjectByName('talk-bubble:NPC_B')!;
    let visible = true;
    for (let o: typeof sprite | null = sprite; o; o = o.parent) visible &&= o.visible;
    expect(visible).toBe(false);
  }, 30_000);
});
