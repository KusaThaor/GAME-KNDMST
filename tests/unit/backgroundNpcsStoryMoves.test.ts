/**
 * NPC nền là vật cản thật, nên phải chắc chúng không làm kẹt năm đứa: chạy đúng thứ tự cue dời chỗ / đi bộ
 * của 4 Trang trên bản đồ thật (có NPC nền, đổi buổi theo bước) — mọi lần `move` phải tới đúng marker.
 */
import { describe, expect, it } from 'vitest';

if (typeof document === 'undefined') {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : () => ({ width: 0, addColorStop: () => {} })),
    set: (t, k, v) => { t[k as string] = v; return true; },
  });
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? { width: 512, height: 512, getContext: () => ctx } : {}),
  };
}

import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import type { MemoryDay, StageCue } from '../../src/content/types';
import { EventBus } from '../../src/core/eventBus';
import { buildDayScene, type DayScene } from '../../src/game/scenes/dayScene';
import { paperBoatsInFrame } from '../../src/world/props/m1/paperBoats';
import { readAsset } from '../../scripts/world-cli';

const idx = indexContent(CONTENT, contentConfig('test'));

/** Cue theo đúng thứ tự phát: đầu bước → trước từng câu → cuối bước. */
function ordered(cues: readonly StageCue[]): StageCue[] {
  const rank = (c: StageCue) => (c.at === undefined || c.at === 'start' ? -1 : c.at === 'end' ? 1e6 : c.at.line);
  return [...cues].sort((a, b) => rank(a) - rank(b));
}

async function runMoves(ds: DayScene, pending: Promise<void>): Promise<void> {
  let done = false;
  void pending.then(() => { done = true; });
  for (let i = 0; i < 1500 && !done; i++) {                       // tối đa 75 giây trong game
    ds.update(0.05, i * 0.05, { move: null, look: null });
    await Promise.resolve();
  }
  expect(done, 'lượt đi không kết thúc').toBe(true);
}

/**
 * Lỗi CÓ SẴN, không do NPC nền: ở cảnh mưa Trang 4, Đức chạy thẳng từ gốc phượng về Căn cứ và dừng giữa đường
 * (đo ngày 29/11 khi bỏ hết NPC nền: vẫn còn cách đúng 23,87 m). Sửa xong thì xoá dòng này.
 */
const KNOWN_MISSES = ['q_m1_main_05.s06: NPC_A → spot.thcs.base_table'];
/** Số cue `move` trong chuỗi chính của từng Trang (Trang 3 không có). */
const MOVE_COUNT: Record<string, number> = { 'd.g06.01': 1, 'd.g07.01': 0, 'd.g07.02': 0, 'd.g07.03': 5 };

describe('NPC nền không làm kẹt đường đi của cảnh truyện (4 Trang)', () => {
  for (const dayId of Object.keys(MOVE_COUNT)) {
    it(`${dayId}: mọi cue move tới đúng marker`, async () => {
      const day = idx.days.get(dayId) as MemoryDay;
      const bus = new EventBus();
      const steps = day.main_chain.flatMap((q) => idx.quests.get(q)!.steps);
      const ds = await buildDayScene(day, idx, 'male', { fetchAsset: readAsset, bus, stepId: steps[0].id });
      expect(ds.scene.getObjectByName('dressing:m1_background_npcs'), 'cảnh phải có NPC nền').toBeTruthy();
      const misses: string[] = [];
      let moves = 0;
      try {
        if (dayId === 'd.g07.01') {
          const shot = ds.cameraFor(day.cameras[0])!;
          expect(paperBoatsInFrame(ds.scene, shot)).toBe(true);
          shot.rotateY(Math.PI / 2);
          expect(paperBoatsInFrame(ds.scene, shot)).toBe(false);
        }
        for (const step of steps) {
          bus.emit('step_activated', { step_id: step.id } as never);
          for (const cue of ordered(step.stage ?? [])) {
            if (cue.cue === 'teleport') ds.teleportActor(cue.actor, cue.to);
            else if (cue.cue === 'visible') ds.setActorVisible(cue.actor, cue.visible);
            else if (cue.cue === 'move') {
              moves++;
              await runMoves(ds, ds.moveActor(cue.actor, cue.to, cue.pace));
              const to = ds.markerSpot(cue.to)!;
              const at = cue.actor === 'player' ? ds.playerPosition : ds.targets.find((t) => t.id === cue.actor)!.position;
              const gap = Math.hypot(at.x - to.x, at.z - to.z);
              if (gap > 0.3) misses.push(`${step.id}: ${cue.actor} → ${cue.to} còn cách ${gap.toFixed(2)} m`);
            }
          }
        }
      } finally {
        ds.dispose();
      }
      expect(moves).toBe(MOVE_COUNT[dayId]);
      expect(misses.filter((m) => !KNOWN_MISSES.some((k) => m.startsWith(k)))).toEqual([]);
    }, 60_000);
  }
});
