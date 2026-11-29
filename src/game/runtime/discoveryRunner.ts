/**
 * Góc khám phá sân trường (Cách B) — chạy trong một Ngày ký ức trên map_thcs.
 *  - Chỉ hiện món khi người chơi ĐANG ĐI TỰ DO: không thoại/bảng/ảnh/minigame, không thẻ chữ, không có ai đang tự đi theo
 *    cảnh dàn sẵn, bước Main không phải ảnh/minigame/cutscene/lựa chọn. Ngoài lúc đó món ẩn hẳn (cả hình lẫn đốm sáng).
 *  - Món chưa tới Trang mở (src/content/discoveries.ts) không hiện. Khu chưa mở trong Ngày đó cũng không hiện.
 *  - Đứng gần ~3,5 m: món chưa tìm lấp lánh nhẹ. Gần ~1,5 m: "[E] + tên". Bấm E: phản ứng 3D + một câu suy nghĩ
 *    (ô thoại KHÔNG khóa điều khiển) + "Đã tìm x/8" ở góc màn hình. Bấm lại món đã tìm: vẫn phản ứng, không cộng số.
 *  - Không có mũi tên hay viên ngọc chỉ đường (chỉ dành cho mục tiêu chính).
 */
import * as THREE from 'three';
import { DISCOVERY_CONFIG } from '../../config/discovery';
import { DISCOVERIES, DISCOVERY_OUTRO, type DiscoveryDef } from '../../content/discoveries';
import type { ContentIndex } from '../../content/indexContent';
import type { MemoryDay, Step } from '../../content/types';
import type { EventBus } from '../../core/eventBus';
import type { SaveState } from '../../core/save';
import { speakerName } from '../../systems/dialogue';
import { discoveryRecord, foundCount, isUnlocked, markFound, markOutroShown } from '../../systems/discovery';
import type { QuestEngine } from '../../systems/questEngine';
import type { UiStore } from '../../ui/game/store';
import { DECOR_SETS } from '../../world/variants';
import { disposeSparkle, sparkleSprite, type DiscoveryProp } from '../../world/discovery/props';
import { MAP_THCS_DISCOVERIES, type DiscoverySpot } from '../../world/maps/map_thcs.discoveries';
import type { DayScene } from '../scenes/dayScene';
import { playSfx } from '../sfx';
import type { PresentationQueue } from './presentationQueue';

/** Bước Main có cảnh dàn sẵn / màn riêng → ẩn Góc khám phá. */
const STAGED_KINDS = new Set<Step['kind']>(['photo', 'minigame', 'cutscene', 'choice', 'album_restore']);

export interface DiscoveryRunnerDeps {
  idx: ContentIndex;
  save: SaveState;
  bus: EventBus;
  engine: QuestEngine;
  ui: UiStore;
  getQueue: () => PresentationQueue;
  env: 'test' | 'production';
  /** Thay dữ liệu (test). */
  defs?: readonly DiscoveryDef[];
  spots?: readonly DiscoverySpot[];
}

interface Item {
  def: DiscoveryDef;
  spot: DiscoverySpot;
  prop: DiscoveryProp;
  sparkle: THREE.Sprite;
  reach: THREE.Vector3;
  radius: number;
  shown: boolean;
}

export function createDiscoveryRunner(deps: DiscoveryRunnerDeps) {
  const { idx, save, bus, engine, ui, getQueue } = deps;
  const defs = deps.defs ?? DISCOVERIES;
  const spots = deps.spots ?? MAP_THCS_DISCOVERIES;
  const cfg = DISCOVERY_CONFIG;
  let scene: DayScene | null = null;
  let day: MemoryDay | null = null;
  let group: THREE.Group | null = null;
  let items: Item[] = [];
  let openZones = new Set<string>();
  let thoughtTimer = 0, toastTimer = 0;
  let clock = 0;
  /** Thời điểm (giờ thật, performance.now) hiện câu kết — cùng đồng hồ với hẹn giờ tắt câu suy nghĩ; null = không chờ. */
  let outroAt: number | null = null;
  const tmp = new THREE.Vector3();
  /** Xong Main thì món `after_main` mở thêm → cập nhật gợi ý Sổ tay. */
  let offMain: (() => void) | null = null;

  const enabled = () => cfg.enabled[deps.env] === true;
  /** Gợi ý Sổ tay: số món đã mở mà chưa tìm, theo khu (thứ tự khu như danh sách vị trí). */
  const leftByZone = () => {
    const left = new Map<string, number>();
    for (const it of items) if (unlocked(it.def) && !isFound(it.def.id)) left.set(it.spot.zone, (left.get(it.spot.zone) ?? 0) + 1);
    return [...left].map(([zone, n]) => ({ zone: cfg.hint_zone_names[zone] ?? zone, n }));
  };
  const publishCount = () => ui.set({
    discovery: items.length || day ? { found: foundCount(save, defs), total: defs.length } : null,
    discoveryLeft: items.length ? leftByZone().map((z) => cfg.hint_template.replace('{n}', String(z.n)).replace('{zone}', z.zone)) : null,
  });

  function mount(s: DayScene, d: MemoryDay) {
    dispose();
    if (!enabled() || d.map_id !== cfg.map_id) return;
    scene = s; day = d;
    discoveryRecord(save);                                 // sửa bản lưu cũ/hỏng ngay từ đầu
    const map = idx.pack.maps.find((m) => m.id === d.map_id);
    const decorSet = map?.variants.find((v) => v.variant_id === d.map_variant)?.decor_set;
    const bloom = (DECOR_SETS[decorSet ?? '']?.phuongBloom ?? 0) > 0;
    openZones = new Set(s.mapRegions().filter((r) => r.open).map((r) => r.zone));
    group = new THREE.Group();
    group.name = 'discovery';
    const found = new Set(save.discovery?.found ?? []);
    for (const def of defs) {
      const spot = spots.find((x) => x.id === def.id);
      if (!spot) { console.warn(`[discovery] ${def.id}: chưa có vị trí trên ${d.map_id}`); continue; }
      let prop: DiscoveryProp;
      try { prop = spot.build({ bloom }); } catch (e) { console.warn(`[discovery] ${def.id}: dựng hình lỗi`, e); continue; }
      prop.setFound(found.has(def.id));
      const sparkle = sparkleSprite(0.16);
      sparkle.position.copy(prop.sparkleAt);
      prop.root.visible = false; sparkle.visible = false;
      group.add(prop.root, sparkle);
      items.push({ def, spot, prop, sparkle, reach: new THREE.Vector3(spot.reach[0], 0, spot.reach[1]), radius: spot.radius ?? cfg.interact_radius, shown: false });
    }
    s.scene.add(group);
    publishCount();
    offMain = bus.on('main_chain_completed', () => publishCount());
    // tìm đủ rồi mà câu kết chưa kịp hiện (vd. tải lại trang ngay sau món cuối) → hiện lần này
    const rec = discoveryRecord(save);
    if (!rec.outro_done && foundCount(save, defs) === defs.length && defs.length > 0) outroAt = performance.now() + 1500;
  }

  function dispose() {
    window.clearTimeout(thoughtTimer); window.clearTimeout(toastTimer);
    offMain?.(); offMain = null;
    outroAt = null;
    for (const it of items) { it.prop.dispose(); disposeSparkle(it.sparkle); }
    group?.removeFromParent();
    items = []; group = null; scene = null; day = null; openZones = new Set();
    if (ui.get().thought || ui.get().discoveryToast || ui.get().discovery || ui.get().discoveryLeft) ui.set({ thought: null, discoveryToast: null, discovery: null, discoveryLeft: null });
  }

  /** Người chơi đang đi tự do (điều khiển được, không có cảnh dàn sẵn/ảnh/minigame). */
  function freeRoam(): boolean {
    if (!scene || engine.context?.kind !== 'day') return false;
    if (getQueue().locked()) return false;
    const s = ui.get();
    if (s.mode !== 'day' || s.photo || s.minigame || s.titleCard || s.narrator || s.mapOpen) return false;
    if (scene.busy()) return false;
    const main = engine.mainStep()?.step;
    if (main && STAGED_KINDS.has(main.kind)) return false;
    return true;
  }

  function unlocked(def: DiscoveryDef): boolean {
    if (!day) return false;
    return isUnlocked(def, { order: idx.releaseDays.map((x) => x.id), dayId: day.id, mainDone: engine.phase === 'end_prompt' || engine.phase === 'free_after_main' });
  }

  const isFound = (id: string) => (save.discovery?.found ?? []).includes(id);

  function tick(dt: number) {
    if (!scene || !items.length) return;
    clock += dt;
    const free = freeRoam();
    const p = scene.playerPosition;
    for (const it of items) {
      const show = free && openZones.has(it.spot.zone) && unlocked(it.def);
      if (show !== it.shown) { it.shown = show; it.prop.root.visible = show; }
      it.prop.update(dt);
      if (!show || isFound(it.def.id)) { it.sparkle.visible = false; continue; }
      const d = tmp.set(p.x, 0, p.z).distanceTo(it.reach);
      const near = THREE.MathUtils.clamp((cfg.sparkle_radius - d) / 0.8, 0, 1);        // hiện dần trong 0,8 m cuối
      it.sparkle.visible = near > 0;
      if (near > 0) {
        // chớp chậm, nhỏ — để người để ý mới thấy (không nảy, không xoay như viên ngọc mục tiêu chính)
        const blink = 0.5 + 0.5 * Math.sin(clock * 2.2 + it.reach.x);
        (it.sparkle.material as THREE.SpriteMaterial).opacity = near * (0.25 + 0.6 * blink * blink);
        it.sparkle.scale.setScalar(0.12 + 0.06 * blink);
      }
    }
    if (ui.get().thought && (ui.get().dialogue || ui.get().narrator)) ui.set({ thought: null });   // thoại chính chen vào → tắt câu suy nghĩ
    maybeOutro(free);
  }

  /** Món gần nhất trong tầm bấm E (chỉ khi đang hiện). */
  function nearest(): Item | null {
    if (!scene) return null;
    const p = scene.playerPosition;
    let best: Item | null = null, bestD = Infinity;
    for (const it of items) {
      if (!it.shown) continue;
      const d = tmp.set(p.x, 0, p.z).distanceTo(it.reach);
      if (d <= it.radius && d < bestD) { best = it; bestD = d; }
    }
    return best;
  }

  function prompt(): { id: string; text: string } | null {
    const it = nearest();
    return it ? { id: `discovery:${it.def.id}`, text: it.def.name } : null;
  }

  function say(text: string) {
    const who = speakerName('player', idx, { player_name: save.player_name, gender: save.appearance.gender });
    ui.set({ thought: { who, color: idx.resolveActor('player')?.ui_color ?? '#3a2c26', text } });
    window.clearTimeout(thoughtTimer);
    thoughtTimer = window.setTimeout(() => ui.set({ thought: null }), cfg.thought_ms);
  }

  /** Bấm E cạnh một món. Trả false nếu không có món nào trong tầm (để nơi gọi xử lý việc khác). Không khóa điều khiển. */
  function interact(): boolean {
    const it = nearest();
    if (!it || !day) return false;
    it.prop.react();
    if (it.prop.sfx) playSfx(it.prop.sfx);
    const r = markFound(save, defs, it.def.id);
    say(it.def.line);
    if (r.isNew) {
      it.prop.setFound(true);
      it.sparkle.visible = false;
      ui.set({ discoveryToast: `Đã tìm ${r.count}/${r.total}` });
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => ui.set({ discoveryToast: null }), cfg.toast_ms);
      bus.emit('discovery_found', { item_id: it.def.id, page_id: day.id });
      bus.emit('save_requested', { reason: 'discovery' });
      publishCount();
    }
    if (r.outro) outroAt = performance.now() + cfg.thought_ms;   // câu kết nói sau câu của món cuối
    return true;
  }

  /** Câu kết (một lần): chờ câu trước tắt và người chơi đang đi tự do; hiện xong mới ghi "đã hiện". */
  function maybeOutro(free: boolean) {
    if (outroAt === null || performance.now() < outroAt || !free || ui.get().thought) return;
    outroAt = null;
    say(DISCOVERY_OUTRO);
    markOutroShown(save);
    bus.emit('save_requested', { reason: 'discovery_outro' });
  }

  return {
    mount, dispose, tick, prompt, interact, freeRoam,
    /** Cho công cụ test: trạng thái từng món. */
    debug: () => items.map((it) => ({
      id: it.def.id, shown: it.shown, found: isFound(it.def.id), sparkle: it.sparkle.visible, unlocked: unlocked(it.def),
      reach: [it.reach.x, it.reach.z] as [number, number], radius: it.radius, zone: it.spot.zone,
    })),
  };
}

export type DiscoveryRunner = ReturnType<typeof createDiscoveryRunner>;
