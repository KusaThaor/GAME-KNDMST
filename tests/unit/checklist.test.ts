import { describe, expect, it } from 'vitest';
import { attachAnalytics } from '../../src/analytics/bridge';
import { CHECKLIST_CONFIG, type ChecklistItemDef } from '../../src/config/checklist';
import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import type { MemoryDay } from '../../src/content/types';
import { EventBus } from '../../src/core/eventBus';
import { newSave } from '../../src/core/save';
import { wallet } from '../../src/systems/rewards';
import { createChecklistRunner } from '../../src/game/runtime/checklistRunner';
import { applySignal, checklistRecord, checklistView, effectiveNeed } from '../../src/systems/checklist';
import { createUiStore } from '../../src/ui/game/store';
import { EVENT_NAMES, validateBatch } from '../../shared/events';

const DEFS = CHECKLIST_CONFIG.items;
const def = (kind: ChecklistItemDef['kind']) => DEFS.find((d) => d.kind === kind)!;

describe('Bảng việc nhỏ — logic thuần', () => {
  it('cấu hình: ID không trùng, có đủ 4 loại việc, chữ PROPOSED thì production tắt', () => {
    expect(new Set(DEFS.map((d) => d.id)).size).toBe(DEFS.length);
    expect(new Set(DEFS.map((d) => d.kind))).toEqual(new Set(['main_done', 'zones', 'free_photo', 'discovery']));
    if (CHECKLIST_CONFIG.status === 'PROPOSED') expect(CHECKLIST_CONFIG.enabled.production).toBe(false);
  });

  it('hạ/ẩn việc theo điều kiện của Trang', () => {
    expect(effectiveNeed(def('zones'), { zonesAvailable: 6, discoveryAvailable: 0 })).toBe(3);
    expect(effectiveNeed(def('zones'), { zonesAvailable: 2, discoveryAvailable: 0 })).toBe(2);
    expect(effectiveNeed(def('zones'), { zonesAvailable: 1, discoveryAvailable: 0 })).toBe(0);      // 1 khu: ẩn
    expect(effectiveNeed(def('discovery'), { zonesAvailable: 3, discoveryAvailable: 0 })).toBe(0);  // Góc khám phá tắt: ẩn
    expect(effectiveNeed(def('discovery'), { zonesAvailable: 3, discoveryAvailable: 1 })).toBe(1);
    expect(effectiveNeed(def('main_done'), { zonesAvailable: 0, discoveryAvailable: 0 })).toBe(1);
  });

  it('tín hiệu: khu không đếm trùng, Main chỉ một lần; bảng đếm đúng', () => {
    const save = newSave('a');
    const rec = checklistRecord(save, 'd.g06.01');
    const ctx = { zonesAvailable: 4, discoveryAvailable: 4 };
    expect(checklistView(DEFS, rec, ctx)).toMatchObject({ done: 0, total: 4 });
    expect(applySignal(rec, { type: 'zone', zone_id: 'zone.thcs.yard' })).toBe(true);
    expect(applySignal(rec, { type: 'zone', zone_id: 'zone.thcs.yard' })).toBe(false);
    applySignal(rec, { type: 'zone', zone_id: 'zone.thcs.corridor' });
    applySignal(rec, { type: 'zone', zone_id: 'zone.thcs.gate' });
    expect(applySignal(rec, { type: 'main' })).toBe(true);
    expect(applySignal(rec, { type: 'main' })).toBe(false);
    const v = checklistView(DEFS, rec, ctx);
    expect(v.done).toBe(2);
    expect(v.items.find((i) => i.id === 'ck_zones')).toMatchObject({ have: 3, need: 3, done: true, label: 'Ghé 3 khu khác nhau trong trường' });
  });

  it('bản lưu hỏng/cũ: sửa về mặc định, không làm hỏng Trang khác', () => {
    const save = newSave('a');
    (save as unknown as { checklist: unknown }).checklist = { 'd.g06.01': { zones: ['x', 3, 'x'], photos: -2, found: 'nhiều', main: 'yes' } };
    expect(checklistRecord(save, 'd.g06.01')).toEqual({ zones: ['x'], photos: 0, found: 0, main: false, all_done: false });
    expect(checklistRecord(save, 'd.g07.01').zones).toEqual([]);
    expect(Object.keys(save.checklist!)).toEqual(['d.g06.01', 'd.g07.01']);
  });
});

describe('Bảng việc nhỏ — chạy trong Trang', () => {
  const idx = indexContent(CONTENT, contentConfig('test'));
  const day = idx.days.get('d.g06.01') as MemoryDay;

  function setup(env: 'test' | 'production' = 'test') {
    const save = newSave('a');
    const bus = new EventBus();
    const ui = createUiStore();
    const fired: unknown[] = [];
    bus.on('checklist_item_done', (e) => fired.push(e));
    const saves: string[] = [];
    bus.on('save_requested', (e) => saves.push(e.reason));
    const runner = createChecklistRunner({ save, bus, ui, env });
    return { save, bus, ui, fired, saves, runner };
  }

  it('đủ 4 việc: bảng cập nhật, báo từng việc, báo "xong hết" một lần, ghi bản lưu', () => {
    const { save, bus, ui, fired, saves, runner } = setup();
    const before = wallet(save).coin;
    runner.mount(day, { zonesAvailable: 4, discoveryAvailable: 4, mainDone: false });
    expect(ui.get().checklist).toMatchObject({ title: CHECKLIST_CONFIG.title, done: 0, total: 4 });
    for (const z of ['zone.thcs.yard', 'zone.thcs.corridor', 'zone.thcs.yard', 'zone.thcs.gate']) bus.emit('zone_entered', { memory_day_id: day.id, zone_id: z });
    expect(ui.get().checklist!.done).toBe(1);
    expect(ui.get().checklistToast).toBe('Xong: Ghé 3 khu khác nhau trong trường · +5 xu');
    bus.emit('free_photo_taken', { memory_day_id: 'd.g07.01', zone_id: null });       // Trang khác: bỏ qua
    expect(ui.get().checklist!.done).toBe(1);
    bus.emit('free_photo_taken', { memory_day_id: day.id, zone_id: null });
    bus.emit('discovery_found', { item_id: 'kp_04', page_id: day.id });
    bus.emit('discovery_found', { item_id: 'kp_05', page_id: day.id });
    bus.emit('main_chain_completed', { day_id: day.id, is_replay: false });
    expect(ui.get().checklist).toMatchObject({ done: 4, total: 4 });
    expect(ui.get().checklistToast).toBe(CHECKLIST_CONFIG.all_done_toast + ' · +15 xu');
    expect(fired).toHaveLength(4);
    expect(fired[3]).toEqual({ item_id: 'ck_main', page_id: day.id, done: 4, total: 4 });
    expect(save.checklist![day.id]).toMatchObject({ photos: 1, found: 2, main: true, all_done: true });
    expect(saves.length).toBeGreaterThan(0);
    // vào lại Trang (F5): bảng giữ nguyên, không báo lại
    expect(wallet(save).coin - before).toBe(30);                                     // 4 × 5 + 10
    runner.mount(day, { zonesAvailable: 4, discoveryAvailable: 2, mainDone: true });
    expect(ui.get().checklist).toMatchObject({ done: 4, total: 4 });
    expect(wallet(save).coin - before).toBe(30);                                     // tải lại không cộng trùng
    runner.dispose();
    expect(ui.get().checklist).toBeNull();
    bus.emit('free_photo_taken', { memory_day_id: day.id, zone_id: null });          // đã gỡ: không nghe nữa
    expect(save.checklist![day.id].photos).toBe(1);
  });

  it('Góc khám phá tắt (production) → không có việc tìm món; bảng tắt ở production khi chữ còn PROPOSED', () => {
    const t = setup('test');
    t.runner.mount(day, { zonesAvailable: 4, discoveryAvailable: 0, mainDone: false });
    expect(t.ui.get().checklist!.items.map((i) => i.id)).toEqual(['ck_main', 'ck_zones', 'ck_photo']);
    const p = setup('production');
    p.runner.mount(day, { zonesAvailable: 4, discoveryAvailable: 0, mainDone: false });
    expect(p.ui.get().checklist ?? null).toBe(CHECKLIST_CONFIG.enabled.production ? p.ui.get().checklist : null);
  });

  it('checklist_item_done có trong danh sách event, chỉ gửi 4 trường, qua bộ kiểm server', () => {
    expect(EVENT_NAMES).toContain('checklist_item_done');
    const bus = new EventBus();
    const sent: { name: string; props?: unknown }[] = [];
    attachAnalytics({ bus, idx, save: newSave('a'), tracker: { track: (name, props) => sent.push({ name, props }), setAttempt: () => {} } });
    bus.emit('checklist_item_done', { item_id: 'ck_zones', page_id: 'd.g06.01', done: 1, total: 4 });
    expect(sent).toEqual([{ name: 'checklist_item_done', props: { item_id: 'ck_zones', page_id: 'd.g06.01', done: 1, total: 4 } }]);
    const r = validateBatch({
      batch_id: '11111111-1111-4111-8111-111111111111', build_version: '20261129-abc1234', release_stage: 'prototype',
      events: [{ event_id: '44444444-4444-4444-8444-444444444444', name: 'checklist_item_done', client_time: new Date().toISOString(), visitor_id: '55555555-5555-4555-8555-555555555555', session_id: '66666666-6666-4666-8666-666666666666', props: { item_id: 'ck_zones', page_id: 'd.g06.01', done: 1, total: 4 } }],
    });
    expect(r.ok).toBe(true);
    expect(r.dropped).toEqual([]);
  });
});
