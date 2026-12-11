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
import { wallet } from '../../systems/rewards';
import { syncWalletView } from './walletSync';
import { playSfx } from '../sfx';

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

  const enabled = () => cfg.enabled[deps.env] === true;

  function view(): ChecklistView | null {
    if (!day) return null;
    return checklistView(defs, checklistRecord(save, day.id), ctx);
  }

  function publish(v = view()) {
    ui.set({ checklist: v && v.total ? { title: cfg.title, ...v } : null });
  }

  function toast(text: string) {
    clearTimeout(toastTimer);
    ui.set({ checklistToast: text });
    toastTimer = setTimeout(() => ui.set({ checklistToast: null }), cfg.toast_ms);
  }

  function signal(s: ChecklistSignal) {
    if (!day) return;
    const before = view()!;
    const rec = checklistRecord(save, day.id);
    if (!applySignal(rec, s)) return;
    const after = view()!;
    publish(after);
    const fresh = newlyDone(before, after);
    if (day.id === 'd.g06.01') {
      let coins = 0;
      for (const item of fresh) {
        const key = 'checklist.t1.' + item.id;
        if (!save.flags[key]) { save.flags[key] = true; coins += 5; }
      }
      if (after.done === 4 && !rec.all_done && !save.flags['checklist.t1.bonus']) {
        save.flags['checklist.t1.bonus'] = true;
        coins += 10;
      }
      wallet(save).coin += coins;
      syncWalletView(ui, save);
    }
    for (const it of fresh) {
      bus.emit('checklist_item_done', { item_id: it.id, page_id: day.id, done: after.done, total: after.total });
    }
    if (after.total && after.done === after.total && !rec.all_done) {
      rec.all_done = true;
      playSfx('sfx_checklist_all');
      toast(cfg.all_done_toast);
    } else if (fresh.length) {
      playSfx('sfx_checklist_tick');
      toast(cfg.item_done_toast.replace('{label}', fresh[fresh.length - 1].label));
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
    const rec = checklistRecord(save, d.id);
    ctx = { zonesAvailable: c.zonesAvailable, discoveryAvailable: c.discoveryAvailable + rec.found };
    if (c.mainDone) signal({ type: 'main' });
    // Khu đang đứng lúc vào Trang cũng tính (vào lại sau F5 thì `zone_entered` không phát lại).
    if (c.currentZone) signal({ type: 'zone', zone_id: c.currentZone });
    offs = [
      bus.on('zone_entered', (e) => { if (e.memory_day_id === d.id) signal({ type: 'zone', zone_id: e.zone_id }); }),
      bus.on('free_photo_taken', (e) => { if (e.memory_day_id === d.id) signal({ type: 'photo' }); }),
      bus.on('discovery_found', (e) => { if (e.page_id === d.id) signal({ type: 'found' }); }),
      bus.on('main_chain_completed', (e) => { if (e.day_id === d.id) signal({ type: 'main' }); }),
    ];
    publish();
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
