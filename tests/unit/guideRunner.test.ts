/** GDD Trang 1 v0.4 §6 — logic thuần của bước `follow` (ca nghiệm thu 07, 08, 09). */
import { describe, expect, it } from 'vitest';
import { createGuideRunner, nearestOnPolyline, pickLine, type GuideAction, type Pt } from '../../src/game/runtime/guideRunner';

const ROUTE: Pt[] = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 20, z: 0 }];
const DOOR: Pt = { x: 22, z: 0 };

function make(over: { lostCount?: number; hasRemind?: boolean; rng?: () => number } = {}) {
  const r = createGuideRunner({ route: ROUTE, door: DOOR, lostCount: over.lostCount ?? 2, hasRemind: over.hasRemind ?? true, rng: over.rng });
  const log: GuideAction[] = [];
  const player: Pt = { x: 0, z: 0 }, guide: Pt = { x: 0, z: 0 };
  /** Chạy `seconds` giây ở nhịp 0,1 s; trả các lệnh phát ra. */
  const run = (seconds: number, active = true) => {
    const out: GuideAction[] = [];
    for (let t = 0; t < seconds - 1e-9; t += 0.1) out.push(...r.tick({ dt: 0.1, active, player: { ...player }, guide: { ...guide } }));
    log.push(...out);
    return out;
  };
  return { r, player, guide, run, log };
}
const types = (a: GuideAction[]) => a.map((x) => x.type);

describe('guideRunner — dẫn đường và chờ (ca 07)', () => {
  it('người chơi theo kịp: dẫn tới điểm tuyến kế', () => {
    const h = make();
    h.player.x = -2;
    const out = h.run(1);
    expect(out.find((a) => a.type === 'move')).toMatchObject({ type: 'move', to: { x: 10, z: 0 } });   // Đức đã ở điểm 0 → đi tới điểm 1
    h.guide.x = 9.5; h.player.x = 7;
    expect(h.run(1).find((a) => a.type === 'move')).toMatchObject({ to: { x: 20, z: 0 } });
  });

  it('cách > 6 m: dừng + vẫy tay (một lần); 3–6 m vẫn đợi; < 3 m đi tiếp', () => {
    const h = make();
    h.guide.x = 5; h.player.x = -1.5;                      // cách 6,5 m
    expect(h.run(0.3)).toEqual([{ type: 'hold', wave: true }]);
    expect(h.r.mode()).toBe('wait');
    h.player.x = 1.5;                                      // 3,5 m: trong vùng đệm → vẫn đợi, không phát lại lệnh
    expect(h.run(1)).toEqual([]);
    expect(h.r.mode()).toBe('wait');
    h.player.x = 2.5;                                      // 2,5 m < 3
    const out = h.run(0.6);
    expect(h.r.mode()).toBe('lead');
    expect(types(out)).toContain('move');
  });

  it('khi không chơi chủ động (menu/thoại/tab ẩn) không có lệnh nào và đồng hồ đứng', () => {
    const h = make();
    h.guide.x = 5; h.player.x = -5;
    expect(h.run(200, false)).toEqual([]);
    expect(h.r.snapshot().activeS).toBe(0);
  });
});

describe('guideRunner — rẽ lạc, quay lại đón (ca 07)', () => {
  const lost = (h: ReturnType<typeof make>) => { h.guide.x = 8; h.player.x = 8; h.player.z = 12; };   // cách tuyến 12 m, cách Đức 12 m

  it('lạc chưa đủ 2 giây thì chưa đón; đủ 2 giây thì chạy tới đón rồi nói đúng một câu', () => {
    const h = make({ rng: () => 0 });
    lost(h);
    expect(types(h.run(1.5))).toEqual(['hold']);          // dừng chờ, chưa đón
    const out = h.run(1);
    expect(types(out)).toEqual(['fetch']);
    h.guide.x = 8; h.guide.z = 10.5;                      // Đức tới sát người chơi
    const say = h.run(0.2).filter((a) => a.type === 'say');
    expect(say).toEqual([{ type: 'say', kind: 'lost', index: 0 }]);
    expect(h.r.mode()).toBe('lead');
  });

  it('hai lần đón cách nhau ≥ 20 giây chơi chủ động; câu không trùng câu ngay trước', () => {
    const h = make({ rng: () => 0 });
    lost(h);
    h.run(2.5);
    h.guide.z = 10.5; h.run(0.2);                         // đón lần 1: index 0
    h.guide.x = 8; h.guide.z = 0;                         // Đức quay lại tuyến, người chơi lại bỏ đi
    const early = h.run(15);
    expect(types(early)).not.toContain('fetch');
    const later = h.run(6);
    expect(types(later)).toContain('fetch');
    h.guide.z = 10.5;
    const say = h.run(0.2).find((a) => a.type === 'say');
    expect(say).toMatchObject({ kind: 'lost', index: 1 });
  });

  it('pickLine: đổi câu nếu trùng; một câu duy nhất thì giữ', () => {
    expect(pickLine(2, 0, () => 0)).toBe(1);
    expect(pickLine(2, 1, () => 0.99)).toBe(0);
    expect(pickLine(1, 0, () => 0)).toBe(0);
    for (let i = 0; i < 50; i++) expect(pickLine(3, 2, Math.random)).not.toBe(2);
  });

  it('nearestOnPolyline trả điểm nhập tuyến và đoạn', () => {
    const n = nearestOnPolyline({ x: 14, z: 5 }, ROUTE);
    expect(n.segment).toBe(1);
    expect(n.point).toEqual({ x: 14, z: 0 });
    expect(n.dist).toBe(5);
  });
});

describe('guideRunner — nhắc sau 2 phút (ca 08)', () => {
  it('đúng một lần, chỉ tính thời gian chơi chủ động', () => {
    const h = make();
    h.player.x = 1; h.guide.x = 2;
    expect(types(h.run(100))).not.toContain('say');
    h.run(100, false);                                    // menu / đổi tab: không tính
    expect(types(h.run(19))).not.toContain('say');        // 119 s
    const at = h.run(2).filter((a) => a.type === 'say');
    expect(at).toEqual([{ type: 'say', kind: 'remind', index: 0 }]);
    expect(h.run(300).filter((a) => a.type === 'say')).toEqual([]);
  });

  it('người chơi quá xa thì đợi tới lúc nghe được mới nhắc', () => {
    const h = make();
    h.player.x = -30; h.guide.x = 2;
    const remind = (a: GuideAction[]) => a.filter((x) => x.type === 'say' && x.kind === 'remind');
    expect(remind(h.run(130))).toEqual([]);
    h.player.x = 0; h.player.z = 0;
    expect(remind(h.run(0.2))).toHaveLength(1);
  });

  it('trùng với đón người lạc: ưu tiên câu 2 phút, không nói thêm câu đón', () => {
    const h = make({ rng: () => 0 });
    h.guide.x = 8; h.player.x = 8; h.player.z = 12;
    h.run(118);                                           // chờ (lạc nhưng trong lần đầu: fetch đã bắt đầu từ giây 2)
    // đưa Đức tới sát đúng lúc 120 s
    h.guide.z = 10.5;
    const said = h.run(4).filter((a) => a.type === 'say');
    expect(said.filter((a) => a.kind === 'remind')).toHaveLength(1);
    expect(said.filter((a) => a.kind === 'lost').length).toBeLessThanOrEqual(1);
  });
});

describe('guideRunner — cửa (ca 09)', () => {
  it('người chơi tới trước thử vào: suy nghĩ "cửa khóa" (không lặp dồn dập), chưa mở', () => {
    const h = make();
    h.guide.x = 5;                                        // Đức còn xa cửa
    h.player.x = 21;
    const out = h.run(1);
    expect(types(out)).toContain('locked');
    expect(types(out)).not.toContain('open');
    expect(h.run(3).filter((a) => a.type === 'locked')).toHaveLength(0);
  });

  it('cả hai có mặt tại cửa: mở đúng một lần', () => {
    const h = make();
    h.guide.x = 20; h.player.x = 20.5;
    const out = h.run(0.2);
    expect(out).toEqual([{ type: 'open' }]);
    expect(h.r.opened()).toBe(true);
    expect(h.run(5)).toEqual([]);
  });

  it('Đức tới trước đứng đợi; người chơi tới sau thì mở', () => {
    const h = make();
    h.guide.x = 20; h.player.x = 5;                       // cách 15 m → Đức chờ ở cửa
    expect(types(h.run(1))).not.toContain('open');
    h.player.x = 20;
    expect(h.run(0.2)).toEqual([{ type: 'open' }]);
  });
});

describe('guideRunner — người chơi chạy vượt / tới cửa trước (trang 10-11)', () => {
  it('chạy vượt giữa đường: Đức không đứng đợi mà chạy theo', () => {
    const h = make();
    h.guide.x = 2; h.player.x = 12;                       // vượt 10 m
    const out = h.run(0.6);
    expect(h.r.mode()).toBe('lead');
    expect(out.find((a) => a.type === 'move')).toMatchObject({ pace: 'run' });
  });

  it('người chơi tới cửa trước: Đức chạy tới cạnh rồi mới mở, kèm lời tới sau', () => {
    const h = make();
    h.guide.x = 5; h.player.x = 22;
    expect(types(h.run(1))).toContain('fetch');
    expect(h.r.opened()).toBe(false);
    h.guide.x = 21;                                       // đã đứng cạnh
    expect(h.run(0.2)).toEqual([{ type: 'open', caughtUp: true }]);
    expect(h.run(5)).toEqual([]);
  });
});
