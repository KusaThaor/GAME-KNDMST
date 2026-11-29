import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MEMORY_RECALL_CONFIG, MEMORY_RECALL_ORDER, resolveMemoryRecall } from '../../src/config/memoryRecall';
import { newSave } from '../../src/core/save';
import { rulebookView } from '../../src/game/runtime/uiAdapters';
import m1BackgroundNpcsSet from '../../src/world/dressing/sets/m1_background_npcs';
import { DEFAULT_DECOR } from '../../src/world/variants';
import type { World } from '../../src/world/world';

function fakeWorld(): World {
  return {
    ground: () => 0,
  } as unknown as World;
}

describe('m1_background_npcs dressing set', () => {
  it('áp dụng cho Trang 1–4 (d.g06/d.g07), bỏ qua Mốc 2, dựng đủ hình khối mờ và phản ứng theo khoảng cách', async () => {
    const scene = new THREE.Scene();
    const updaters: ((dt: number, t: number) => void)[] = [];
    const playerPos = new THREE.Vector3(0, 0, 0);
    let blurred = false;

    const baseCtx = {
      scene,
      world: fakeWorld(),
      dayId: 'd.g06.01',
      decor: DEFAULT_DECOR,
      flag: () => undefined,
      addUpdate: (fn: (dt: number, t: number) => void) => { updaters.push(fn); },
      playerPosition: () => playerPos,
      isMemoryBlurred: () => blurred,
    };

    expect(m1BackgroundNpcsSet.appliesTo(baseCtx)).toBe(true);
    expect(m1BackgroundNpcsSet.appliesTo({ ...baseCtx, dayId: 'd.g08.01' })).toBe(false);

    const group = await m1BackgroundNpcsSet.build(baseCtx);
    expect(group.name).toBe('dressing:m1_background_npcs');
    expect(group.children.length).toBeGreaterThanOrEqual(14);
    expect(group.children.some((c) => c.name.startsWith('bg_teacher_'))).toBe(true);
    expect(group.children.some((c) => c.name.startsWith('bg_student_'))).toBe(true);

    // Cho đi bộ cập nhật & kiểm tra khi lại gần một NPC thì opacity giảm dần
    const walker = group.getObjectByName('bg_student_walk_1')!;
    const startZ = walker.position.z;
    for (let i = 0; i < 60; i++) updaters.forEach((fn) => fn(0.05, i * 0.05));
    expect(walker.position.z).not.toBe(startZ);

    const targetNpc = group.getObjectByName('bg_teacher_corridor_w')!;
    playerPos.copy(targetNpc.position);
    blurred = true;
    for (let i = 0; i < 30; i++) updaters.forEach((fn) => fn(0.05, 3 + i * 0.05));
    const coreMesh = targetNpc.children[0]?.children[0] as THREE.Mesh | undefined;
    const mat = coreMesh?.material as THREE.MeshLambertMaterial | undefined;
    expect(mat?.opacity).toBeLessThan(0.35);
  });
});

describe('Cách 1 · memoryRecall & Điều 6 Sổ luật', () => {
  it('cá nhân hóa câu tự sự 23 tuổi & mảnh Điều 6 theo kết quả minigame và lựa chọn', () => {
    const save = newSave('recall-test');
    save.minigames_story = {
      mg_footbag: { result: 'win', stars: 3 },
      mg_boat: { result: 'lose', stars: 1 },
    };
    save.flags['m1.wish'] = 'friendship';
    save.flags['m1.group_photo_style'] = 'playful';
    save.story = { ...save.story, rulebook: { ...save.story.rulebook, base_name: 'Tổ Chim Sẻ' } };

    const d1 = resolveMemoryRecall('d.g06.01', save)!;
    expect(d1.adultReflection[0].text).toContain('đá cầu ăn ý');

    const d2 = resolveMemoryRecall('d.g07.01', save)!;
    expect(d2.adultReflection[0].text).toContain('lật nhào');
    expect(d2.clause6Fragment).toContain('Mai mốt vẫn chơi chung vầy');

    const d3 = resolveMemoryRecall('d.g07.02', save)!;
    expect(d3.adultReflection[0].text).toContain('Tổ Chim Sẻ');
    expect(d3.clause6Fragment).toContain('Tổ Chim Sẻ');

    const d4 = resolveMemoryRecall('d.g07.03', save)!;
    expect(d4.clause6Fragment).toContain('tạo dáng nhí nhố làm mặt hề');
  });

  it('rulebookView mở dần từng mảnh Điều 6 theo flag recall của từng Trang', () => {
    const save = newSave('rb-recall');
    const fmt = (s: string) => s;

    const lockedView = rulebookView({ save, fmt, memoryRecall: true });
    expect(lockedView.clause6!.items).toHaveLength(MEMORY_RECALL_ORDER.length);
    expect(lockedView.clause6!.items.every((i) => !i.unlocked)).toBe(true);

    save.flags['m1.recall.d.g06.01'] = true;
    save.flags['m1.recall.d.g07.01'] = true;
    const partialView = rulebookView({ save, fmt, memoryRecall: true });
    expect(partialView.clause6!.items[0].unlocked).toBe(true);
    expect(partialView.clause6!.items[1].unlocked).toBe(true);
    expect(partialView.clause6!.items[2].unlocked).toBe(false);
    expect(partialView.clause6!.items[3].unlocked).toBe(false);
  });
});

describe('Ký ức nhòe tạm ẩn (chủ dự án 29/11)', () => {
  it('mặc định tắt: Sổ luật không có mục Điều 6', () => {
    expect(MEMORY_RECALL_CONFIG.enabled).toBe(false);
    const save = newSave('rb-off');
    save.flags['m1.recall.d.g06.01'] = true;
    expect(rulebookView({ save, fmt: (s: string) => s }).clause6).toBeNull();
  });
});
