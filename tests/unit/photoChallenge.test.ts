/** GDD Trang 1 v0.4 §10.2, §11, §13 — thử thách ảnh bộ ba: đếm 5 s, ≤ 3 tấm/lượt, chấm 3 điều kiện, thua/bỏ qua/thưởng một lần, keep selected. */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ALBUM_CONFIG } from '../../src/config/album';
import { PHOTO_CHALLENGE_CONFIG as CH } from '../../src/config/photo';
import { PHOTO_FACES, PHOTO_POSES } from '../../src/config/photoMode';
import { quests as trang1Quests } from '../../src/content/days/d_g06_01';
import { indexContent } from '../../src/content/indexContent';
import type { Step } from '../../src/content/types';
import { EventBus } from '../../src/core/eventBus';
import { MemoryPhotoStore, newSave } from '../../src/core/save';
import { createPhotoRunner } from '../../src/game/runtime/photoRunner';
import { createPresentationQueue } from '../../src/game/runtime/presentationQueue';
import { createStepHooks } from '../../src/game/runtime/stepHooks';
import type { DayScene } from '../../src/game/scenes/dayScene';
import type { GameView } from '../../src/game/view';
import { AlbumModel, albumEntryKeepsSelected, autoPhotoKey, selectedPhoto } from '../../src/systems/album';
import {
  aimInZone, askFor, askMatches, defaultPick, faceVisibility, keepVerdict, recordChallengeFail, reviewRules, settleChallenge,
} from '../../src/systems/photoChallenge';
import { failCount, stepKey, wallet } from '../../src/systems/rewards';
import { QuestEngine } from '../../src/systems/questEngine';
import { createUiStore } from '../../src/ui/game/store';
import { EXTRAS } from '../../src/world/maps/map_thcs.extras';
import { makeConfig, makePack } from './fixtures/pack';

const ENTRY = 'alb.d.g06.01.01';
const camAt = (pos: [number, number, number], look: [number, number, number], fov = 42) => {
  const c = new THREE.PerspectiveCamera(fov, 4 / 3, 0.1, 100);
  c.position.set(...pos); c.lookAt(...look); c.updateMatrixWorld(true);
  return c;
};

describe('chấm điều kiện (thuần)', () => {
  it('(c) dáng/biểu cảm: chỉ chấm phần được giao; asks quay vòng', () => {
    const ch = { timer_s: 5, max_shots: 3, aim_zone: 'x', asks: [{ pose: 'peace' }, { face: 'laugh' }] };
    expect(askFor(ch, 0)).toEqual({ pose: 'peace' });
    expect(askFor(ch, 3)).toEqual({ face: 'laugh' });
    expect(askMatches({ pose: 'peace' }, { pose: 'peace', face: 'wink' })).toBe(true);
    expect(askMatches({ pose: 'peace' }, { pose: 'wave', face: 'auto' })).toBe(false);
    expect(askMatches({ pose: 'wave', face: 'happy' }, { pose: 'wave', face: 'auto' })).toBe(false);
    expect(askMatches(undefined, { pose: 'stand', face: 'auto' })).toBe(true);
  });

  it('(a) vùng canh: điểm canh gần tâm khung thì đạt, lệch quá aim_radius / sau lưng máy thì chưa', () => {
    const c = camAt([0, 1.5, 4], [0, 1.1, 0]);
    expect(aimInZone(c, [0, 1.1, 0])).toBe(true);
    expect(aimInZone(c, [1.2, 1.1, 0])).toBe(false);
    expect(aimInZone(c, [0, 1.1, 8])).toBe(false);
  });

  it('(b) mặt: thấy đủ thì đạt; bị che / ra khỏi khung quá 25 % hoặc quay đi thì chưa', () => {
    const c = camAt([0, 1.1, 4], [0, 1.1, 0]);
    const face = { center: [0, 1.1, 0] as [number, number, number], radius: 0.3, forward: [0, 0, 1] as [number, number, number] };
    expect(faceVisibility(c, face, () => false)).toMatchObject({ visible: 1, facing: true, ok: true });
    expect(faceVisibility(c, face, () => true).ok).toBe(false);
    // che một nửa mặt (bên trái)
    expect(faceVisibility(c, face, (_f, to) => to.x < -0.01).ok).toBe(false);
    // quay lưng lại máy
    expect(faceVisibility(c, { ...face, forward: [0, 0, -1] }, () => false)).toMatchObject({ facing: false, ok: false });
    // nằm sát mép trên: một phần mặt ra khỏi khung
    const top = Math.tan((21 * Math.PI) / 180) * 3.7;
    expect(faceVisibility(c, { ...face, center: [0, 1.1 + top, 0] }, () => false).ok).toBe(false);
  });

  it('màn xem lại: còn lượt / hết lượt / tấm giữ được', () => {
    expect(reviewRules([false], 3, false)).toEqual({ more: true, exhausted: false, anyPassed: false, skip: false });
    expect(reviewRules([false, false, false], 3, false)).toMatchObject({ more: false, exhausted: true });
    expect(reviewRules([false, true], 3, true)).toMatchObject({ anyPassed: true, skip: true });
    expect(keepVerdict([false, true], 1, false)).toBe('pass');
    expect(keepVerdict([false, true], 0, false)).toBeNull();
    expect(keepVerdict([false, false, false], 2, true)).toBe('skip');
    expect(defaultPick([true, false, true, false])).toBe(2);
    expect(defaultPick([false, false])).toBe(1);
  });

  it('thua / bỏ qua / thưởng: 3 lần thua mở Bỏ qua; đạt +50 đúng một lần; bỏ qua 0 xu; cả hai xóa đếm thua', () => {
    const save = newSave('a');
    const before = wallet(save).coin;
    expect(recordChallengeFail(save, 'd.g06.01', 's07')).toEqual({ fails: 1, skip: false });
    recordChallengeFail(save, 'd.g06.01', 's07');
    expect(recordChallengeFail(save, 'd.g06.01', 's07')).toEqual({ fails: 3, skip: true });
    expect(settleChallenge(save, 'd.g06.01', 's07', 'skip')).toBe(0);
    expect(failCount(save, stepKey('d.g06.01', 's07'))).toBe(0);
    expect(settleChallenge(save, 'd.g06.01', 's07', 'pass')).toBe(50);
    expect(settleChallenge(save, 'd.g06.01', 's07', 'pass')).toBe(0);       // gọi lặp / tải lại: không cộng nữa
    expect(wallet(save).coin).toBe(before + 50);
  });
});

describe('nội dung Trang 1 s07', () => {
  const s07 = trang1Quests.flatMap((q) => q.steps).find((s) => s.id === 'q_m1_main_01.s07') as Extract<Step, { kind: 'photo' }>;
  it('khai thử thách 5 s / 3 tấm, vùng canh có marker, dáng giao có trong PHOTO_POSES/FACES, keep selected', () => {
    expect(s07.challenge).toMatchObject({ timer_s: 5, max_shots: 3, aim_zone: 'spot.thcs.grocery_aim' });
    expect(EXTRAS.markers.some((m) => m.id === s07.challenge!.aim_zone)).toBe(true);
    for (const a of s07.challenge!.asks ?? []) {
      if (a.pose) expect(PHOTO_POSES.map((p) => p.id)).toContain(a.pose);
      if (a.face) expect(PHOTO_FACES.map((f) => f.id)).toContain(a.face);
    }
    expect(s07.keep).toBe('selected');
    expect(s07.first_line?.speaker).toBe('NPC_B');
  });
});

// ---------------------------------------------------------------- photoRunner + hàng đợi thật, cảnh giả

const STEP: Extract<Step, { kind: 'photo' }> = {
  id: 'q_m1_main_01.s02', kind: 'photo', mode: 'handheld', camera_id: 'cam.d0601.grocery', subjects: ['player', 'NPC_A', 'NPC_B'],
  album_entry_id: ENTRY, keep: 'selected',
  first_line: { speaker: 'NPC_B', text: 'Khoan! Tóc dựng kìa!' },
  challenge: { timer_s: 5, max_shots: 3, aim_zone: 'spot.aim', asks: [{ pose: 'peace' }, { face: 'laugh' }, { pose: 'wave' }] },
};

function harness(opts: { faces?: () => boolean } = {}) {
  const pack = makePack();
  pack.days[0].cameras.push({ id: 'cam.d0601.grocery', position: [0, 1.5, 4], look_at: [0, 1.1, 0], fov: 42 });
  pack.quests[0].steps[1] = STEP;
  const idx = indexContent(pack, makeConfig());
  const save = newSave('t');
  save.player_name = 'Minh';
  const bus = new EventBus();
  const engine = new QuestEngine({ idx, save, bus });
  engine.startDay(pack.days[0].id);
  const album = new AlbumModel({ idx, save, bus, config: ALBUM_CONFIG });
  const photos = new MemoryPhotoStore();
  const ui = createUiStore();
  const base = camAt([0, 1.5, 4], [0, 1.1, 0]);
  const screen = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
  const locks: unknown[] = [];
  const motions: (string | null)[] = [];
  const faces: (string | null)[] = [];
  const captured: THREE.Camera[] = [];
  const scene = {
    scene: new THREE.Scene(), camera: screen, playerPosition: new THREE.Vector3(),
    standSpot: () => null, setStandZone: vi.fn(),
    lockCamera: (p: { position?: [number, number, number]; look_at?: [number, number, number] } | null) => {
      locks.push(p);
      if (p?.position && p.look_at) { screen.position.set(...p.position); screen.lookAt(...p.look_at); screen.updateMatrixWorld(true); }
    },
    cameraFor: () => base, allInFrame: () => true,
    faceCheck: (_c: THREE.PerspectiveCamera, refs: string[]) => Object.fromEntries(refs.map((r) => [r, { visible: 1, facing: true, ok: opts.faces ? opts.faces() : true }])),
    markerSpot: (id: string) => (id === 'spot.aim' ? { x: 0, y: 0, z: 0, facing: 0 } : null),
    setGizmosVisible: vi.fn(),
    setPlayerMotion: (m: string | null) => { motions.push(m); },
    setPlayerExpression: (f: string | null) => { faces.push(f); },
  } as unknown as DayScene;
  const view = { capture: vi.fn(async (_s: unknown, c: THREE.Camera) => { captured.push(c); return new Blob([`shot-${captured.length}`]); }) } as unknown as GameView;
  let runner!: ReturnType<typeof createPhotoRunner>;
  const toasts: string[] = [];
  const queue = createPresentationQueue({
    idx, save, engine, ui, introId: idx.pack.hub.intro_quest_id,
    profile: () => ({ player_name: save.player_name, gender: save.appearance.gender }),
    fmt: (t) => t, getDayScene: () => scene, refreshHud: vi.fn(),
    runPhoto: (s, alive) => runner.runPhoto(s, alive), runMinigame: async () => {}, hooks: createStepHooks([]),
  });
  runner = createPhotoRunner({ openTripod: () => { throw new Error("unexpected tripod"); }, input: { lookMode: "free", releasePointer() {}, setLookMode() {}, takeLook: () => ({ dx: 0, dy: 0, zoom: 0 }) }, idx, save, bus, engine, album, photos, view, ui, queue, style: undefined, getDayScene: () => scene, getCurrentDay: () => pack.days[0], toast: (t) => toasts.push(t) });
  const dayId = pack.days[0].id;
  return { save, bus, album, photos, ui, queue, runner, motions, faces, captured, toasts, dayId, locks };
}

type H = ReturnType<typeof harness>;
const phase = (h: H) => h.ui.get().photo?.phase;

/** Bấm Chụp, (tùy) chỉnh hướng về đúng tâm + chọn dáng được giao, đếm hết 5 s; trả khi tới màn xem lại. */
async function shoot(h: H, opts: { fix?: boolean; firstLine?: boolean } = {}) {
  await vi.waitFor(() => expect(phase(h)).toBe('ready'));
  const c = h.ui.get().photo!.challenge!;
  h.queue.signal('photo_start');
  await vi.waitFor(() => expect(phase(h)).toBe('countdown'));
  if (opts.fix) {
    // máy lệch sẵn theo start_offsets_deg → kéo ngược lại về đúng hướng (đi qua aimLook như kéo chuột)
    const [p, y] = CH.start_offsets_deg[(c.shot - 1) % CH.start_offsets_deg.length];
    expect(h.runner.aimLook(0, { dx: y / CH.drag_deg_per_px, dy: p / CH.drag_deg_per_px }, null)).toBe(true);
    if (c.askPose) h.runner.choose('pose', c.askPose);
    if (c.askFace) h.runner.choose('face', c.askFace);
  }
  h.queue.runTickers(4.9);
  expect(phase(h)).toBe('countdown');                                 // chưa đủ 5 giây: chưa chụp
  h.queue.runTickers(0.2);
  if (opts.firstLine) {
    await vi.waitFor(() => expect(h.ui.get().dialogue?.text).toBe('Khoan!'));
    h.queue.signal('next');
    await vi.waitFor(() => expect(h.ui.get().dialogue?.text).toBe('Tóc dựng kìa!'));
    h.queue.signal('next');
  }
  await vi.waitFor(() => expect(phase(h)).toBe('pick'));
  return h.ui.get().photo!;
}

describe('photoRunner — thử thách ảnh', () => {
  it('đếm đúng 5 s, chụp lúc hết giờ theo hướng máy + dáng đang chọn, first_line sau tấm đầu; đạt + giữ = +50 một lần, Album 1 ảnh', async () => {
    const h = harness();
    const kept: unknown[] = [];
    h.bus.on('photo_kept', (e) => kept.push(e));
    const coin0 = wallet(h.save).coin;
    const done = h.runner.runPhoto(STEP, () => true);
    // tấm 1: để nguyên máy lệch, không tạo dáng → chưa đạt
    let p = await shoot(h, { firstLine: true });
    expect(p.picks).toHaveLength(1);
    expect(p.picks![0].ok).toBe(false);
    expect(p.picks![0].marks.map((m) => m.ok)).toEqual([false, true, false]);
    expect(p.challenge).toMatchObject({ more: true, anyPassed: false });
    h.queue.signal('photo_decide', 'keep');                            // chưa đạt, chưa mở Bỏ qua: không giữ được
    await new Promise((r) => setTimeout(r, 10));
    expect(phase(h)).toBe('pick');
    // tấm 2: chỉnh đúng hướng + biểu cảm được giao → đạt
    h.queue.signal('photo_decide', 'retry');
    p = await shoot(h, { fix: true });
    expect(h.faces).toContain('laugh');
    expect(p.picks!.map((x) => x.ok)).toEqual([false, true]);
    expect(p.picked).toBe(1);
    h.runner.pick(1);
    h.queue.signal('photo_decide', 'keep');
    await done;
    expect(wallet(h.save).coin).toBe(coin0 + 50);
    expect(h.toasts).toEqual(['+50 Xu Kỷ Niệm']);
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ all_in_frame: true, player_in_zone: true, posed_in_time: true, retry_index: 0 });
    const rec = h.save.album[ENTRY];
    expect(rec.variants).toHaveLength(1);                              // keep: 'selected'
    expect((await h.photos.get(rec.variants[0]))).not.toBeNull();
    expect(new TextDecoder().decode(new Uint8Array(await (await h.photos.get(rec.variants[0]) as Blob).arrayBuffer()))).toBe('shot-2');
    expect(h.faces[h.faces.length - 1]).toBeNull();                    // trả mặt về như cũ
    expect(h.locks[h.locks.length - 1]).toBeNull();                    // nhả camera
  });

  it('tối đa 3 tấm/lượt; hết 3 tấm không đạt = 1 lần thua (ghi ngay); "Chụp lại" mở lượt mới 3 tấm', async () => {
    const h = harness({ faces: () => false });
    void h.runner.runPhoto(STEP, () => true);
    await shoot(h, { fix: true, firstLine: true });
    h.queue.signal('photo_decide', 'retry');
    await shoot(h, { fix: true });
    h.queue.signal('photo_decide', 'retry');
    const p = await shoot(h, { fix: true });
    expect(p.picks).toHaveLength(3);
    expect(p.challenge).toMatchObject({ more: false, exhausted: true, fails: 1, skip: false });
    expect(failCount(h.save, stepKey(h.dayId, STEP.id))).toBe(1);
    h.queue.signal('photo_decide', 'retry');
    await vi.waitFor(() => expect(phase(h)).toBe('ready'));
    expect(h.ui.get().photo!.challenge).toMatchObject({ shot: 1, attempt: 2, fails: 1 });
    h.queue.cancelAll();
  });

  it('3 lượt thua (kể cả qua tải lại) mở Bỏ qua: vẫn chọn một tấm của lượt cuối để Album có ảnh, 0 xu', async () => {
    const h = harness({ faces: () => false });
    // 2 lần thua từ trước khi tải lại (bộ đếm nằm trong save)
    recordChallengeFail(h.save, h.dayId, STEP.id); recordChallengeFail(h.save, h.dayId, STEP.id);
    const coin0 = wallet(h.save).coin;
    const done = h.runner.runPhoto(STEP, () => true);
    await shoot(h, { fix: true, firstLine: true });
    h.queue.signal('photo_decide', 'retry');
    await shoot(h);
    h.queue.signal('photo_decide', 'retry');
    const p = await shoot(h);
    expect(p.challenge).toMatchObject({ exhausted: true, fails: 3, skip: true });
    h.runner.pick(0);
    h.queue.signal('photo_decide', 'keep');
    await done;
    expect(wallet(h.save).coin).toBe(coin0);
    expect(h.toasts).toEqual([]);
    expect(failCount(h.save, stepKey(h.dayId, STEP.id))).toBe(0);
    expect(h.save.album[ENTRY].variants).toHaveLength(1);
  });

  it('cap: bấm "Chụp lại" khi đã có tấm đạt và hết lượt bấm thì không chụp tấm thứ 4', async () => {
    const h = harness();
    void h.runner.runPhoto(STEP, () => true);
    await shoot(h, { firstLine: true });
    h.queue.signal('photo_decide', 'retry');
    await shoot(h);
    h.queue.signal('photo_decide', 'retry');
    const p = await shoot(h, { fix: true });
    expect(p.picks!.map((x) => x.ok)).toEqual([false, false, true]);
    h.queue.signal('photo_decide', 'retry');
    await new Promise((r) => setTimeout(r, 10));
    expect(phase(h)).toBe('pick');
    expect(h.ui.get().photo!.picks).toHaveLength(3);
    expect(h.captured).toHaveLength(3);
    h.queue.cancelAll();
  });
});

describe('Album: keep selected + save cũ 3 biến thể', () => {
  function albumOf() {
    const pack = makePack();
    pack.quests[0].steps[1] = STEP;
    const idx = indexContent(pack, makeConfig());
    const save = newSave('a');
    return { idx, save, album: new AlbumModel({ idx, save, bus: new EventBus(), config: ALBUM_CONFIG }) };
  }
  it('keepSelected ghi 1 biến thể, trả các khóa cũ để xóa', () => {
    const t = albumOf();
    t.album.keepShots(ENTRY, ['a', 'b', 'c'], 1);
    expect(t.album.keepSelected(ENTRY, 'n')).toEqual({ removed: ['a', 'b', 'c'] });
    expect(t.save.album[ENTRY]).toEqual({ status: 'owned', variants: ['n'], selected: 0 });
  });
  it('save cũ còn 3 biến thể: dữ liệu giữ nguyên, Album chỉ hiện tấm đã chọn (rồi ảnh tự chụp), cờ ẩn tab bật', async () => {
    const t = albumOf();
    t.save.album[ENTRY] = { status: 'owned', variants: ['a', 'b', 'c'], selected: 1 };
    expect(albumEntryKeepsSelected(t.idx, ENTRY)).toBe(true);
    expect(t.album.keepsSelected(ENTRY)).toBe(true);
    expect(t.album.keepsSelected('alb.d.g06.01.02')).toBe(false);
    expect(selectedPhoto(t.save, ENTRY)).toBe('b');
    expect(t.album.photoCandidates(ENTRY)).toEqual(['b', autoPhotoKey(ENTRY)]);
    expect(t.save.album[ENTRY].variants).toEqual(['a', 'b', 'c']);
    const store = new MemoryPhotoStore();
    await store.put('a', new Uint8Array([1]));                          // tấm đã chọn mất → ảnh tự chụp, không lấy tấm không chọn
    await store.put(autoPhotoKey(ENTRY), new Uint8Array([9]));
    expect((await t.album.resolvePhoto(ENTRY, store))?.key).toBe(autoPhotoKey(ENTRY));
  });
});
