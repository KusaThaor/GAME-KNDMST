/**
 * Bảng "Việc nhỏ trước giờ tan trường" — chạy trong một Trang (Ngày ký ức).
 * Nghe event có sẵn (zone_entered, free_photo_taken, discovery_found, main_chain_completed), ghi tiến độ vào bản lưu,
 * đẩy bảng ra UI, báo "Xong: …" khi một việc xong và "Xong hết…" khi đủ bảng. Không chặn điều khiển, không đổi quest.
 */
import { CHECKLIST_CONFIG, type ChecklistItemDef } from '../../config/checklist';
import type { MemoryDay } from '../../content/types';
import type { EventBus } from '../../core/eventBus';
import type { SaveState } from '../../core/save';
import {
  applySignal, checklistRecord, checklistView, newlyDone,
  type ChecklistContext, type ChecklistSignal, type ChecklistView,
} from '../../systems/checklist';
import type { UiStore } from '../../ui/game/store';
import { grantRun } from '../../systems/rewards';
import { playSfx } from '../sfx';
import { syncWalletView } from './walletSync';

export interface ChecklistRunnerDeps {
  save: SaveState;
  bus: EventBus;
  ui: UiStore;
  env: 'test' | 'production';
  /** Thay dữ liệu (test). */
  defs?: readonly ChecklistItemDef[];
}

export function createChecklistRunner(deps: ChecklistRunnerDeps) {
  const { save, bus, ui } = deps;
  const cfg = CHECKLIST_CONFIG;
  const defs = deps.defs ?? cfg.items;
  let day: MemoryDay | null = null;
  let ctx: ChecklistContext = { zonesAvailable: 0, discoveryAvailable: 0 };
  let offs: (() => void)[] = [];
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  /** Lượt vào Trang này là chơi lại: bảng việc vẫn chạy nhưng không có xu (kể cả sau khi "Ở lại"). */
  let replayed = false;

  const enabled = () => cfg.enabled[deps.env] === true;

  function view(): ChecklistView | null {
    if (!day) return null;
    return checklistView(defs, checklistRecord(save, day.id), ctx);
  }

  function publish(v = view()) {
    const paid = !!day && !replayed && cfg.reward.day_ids.includes(day.id);   // chỉ ghi thưởng ở Trang thật sự trả xu
    ui.set({ checklist: v && v.total ? { title: cfg.title, ...v, reward: paid ? { item: cfg.reward.item, all: cfg.reward.all } : null } : null });
  }

  function toast(text: string) {
    clearTimeout(toastTimer);
    ui.set({ checklistToast: text });
    toastTimer = setTimeout(() => ui.set({ checklistToast: null }), cfg.toast_ms);
  }

  /** Trả xu cho các việc đã xong (khóa `grantRun` nên tải lại / chơi lại không cộng trùng). Trả số xu vừa cộng. */
  function reward(v: ChecklistView): number {
    if (!day || replayed || !cfg.reward.day_ids.includes(day.id)) return 0;
    let coins = 0;
    for (const it of v.items) if (it.done) coins += grantRun(save, `checklist:${day.id}/${it.id}`, cfg.reward.item);
    if (v.total && v.done === v.total) coins += grantRun(save, `checklist:${day.id}/all`, cfg.reward.all);
    if (coins) syncWalletView(ui, save);
    return coins;
  }

  function signal(s: ChecklistSignal) {
    if (!day) return;
    const before = view()!;
    const rec = checklistRecord(save, day.id);
    if (!applySignal(rec, s)) return;
    const after = view()!;
    publish(after);
    const fresh = newlyDone(before, after);
    for (const it of fresh) {
      bus.emit('checklist_item_done', { item_id: it.id, page_id: day.id, done: after.done, total: after.total });
    }
    const coins = reward(after);
    const earned = coins ? ` · +${coins} xu` : '';
    if (after.total && after.done === after.total && !rec.all_done) {
      rec.all_done = true;
      playSfx('sfx_checklist_all');
      toast(cfg.all_done_toast + earned);
    } else if (fresh.length) {
      playSfx('sfx_checklist_tick');
      toast(cfg.item_done_toast.replace('{label}', fresh[fresh.length - 1].label) + earned);
    }
    bus.emit('save_requested', { reason: 'checklist' });
  }

  /**
   * Gọi sau khi Trang đã dựng xong (và sau Góc khám phá, để biết số món còn tìm được).
   * `mainDone`: Trang đã xong Main từ trước (chơi tiếp sau F5) → đánh dấu luôn.
   */
  function mount(d: MemoryDay, c: { zonesAvailable: number; discoveryAvailable: number; mainDone: boolean; currentZone?: string | null }) {
    dispose();
    if (!enabled() || !cfg.map_ids.includes(d.map_id)) return;
    day = d;
    replayed = save.current.replay?.memory_day_id === d.id;
    const rec = checklistRecord(save, d.id);
    ctx = { zonesAvailable: c.zonesAvailable, discoveryAvailable: c.discoveryAvailable + rec.found };
    if (c.mainDone) applySignal(rec, { type: 'main' });
    // Khu đang đứng lúc vào Trang cũng tính (vào lại sau F5 thì `zone_entered` không phát lại).
    if (c.currentZone) applySignal(rec, { type: 'zone', zone_id: c.currentZone });
    offs = [
      bus.on('zone_entered', (e) => { if (e.memory_day_id === d.id) signal({ type: 'zone', zone_id: e.zone_id }); }),
      bus.on('free_photo_taken', (e) => { if (e.memory_day_id === d.id) signal({ type: 'photo' }); }),
      bus.on('discovery_found', (e) => { if (e.page_id === d.id) signal({ type: 'found' }); }),
      bus.on('main_chain_completed', (e) => { if (e.day_id === d.id) signal({ type: 'main' }); }),
    ];
    publish();
    if (reward(view()!)) bus.emit('save_requested', { reason: 'checklist' });
  }

  function dispose() {
    for (const off of offs) off();
    offs = [];
    clearTimeout(toastTimer);
    day = null;
    if (ui.get().checklist || ui.get().checklistToast) ui.set({ checklist: null, checklistToast: null });
  }

  return { mount, dispose, debug: () => view() };
}
