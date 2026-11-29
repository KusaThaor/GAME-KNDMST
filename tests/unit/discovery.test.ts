import { describe, expect, it } from 'vitest';
import { attachAnalytics } from '../../src/analytics/bridge';
import { DISCOVERY_CONFIG } from '../../src/config/discovery';
import { DISCOVERIES, DISCOVERY_OUTRO } from '../../src/content/discoveries';
import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import { EventBus } from '../../src/core/eventBus';
import { MemoryKv, SAVE_KEY, SaveStore, newSave } from '../../src/core/save';
import { discoveryRecord, foundCount, isUnlocked, markFound, markOutroShown } from '../../src/systems/discovery';
import { MAP_THCS_DISCOVERIES } from '../../src/world/maps/map_thcs.discoveries';
import { EVENT_NAMES, validateBatch } from '../../shared/events';

const ORDER = ['d.g06.01', 'd.g07.01', 'd.g07.02', 'd.g07.03'];
const def = (id: string) => DISCOVERIES.find((d) => d.id === id)!;

describe('Góc khám phá — dữ liệu', () => {
  it('đủ 8 món, ID không trùng, mỗi món một câu, có vị trí trên map_thcs', () => {
    expect(DISCOVERIES).toHaveLength(8);
    expect(new Set(DISCOVERIES.map((d) => d.id)).size).toBe(8);
    for (const d of DISCOVERIES) {
      expect(d.name.trim()).not.toBe('');
      expect(d.line.trim()).not.toBe('');
      expect(MAP_THCS_DISCOVERIES.some((s) => s.id === d.id), d.id).toBe(true);
    }
    expect(MAP_THCS_DISCOVERIES).toHaveLength(8);
    expect(DISCOVERY_OUTRO.trim()).not.toBe('');
  });

  it('Trang mở của mọi món nằm trong bản phát hành; khu đúng Z02 = sân, Z02b = hành lang', () => {
    const idx = indexContent(CONTENT, contentConfig('test'));
    const release = idx.releaseDays.map((d) => d.id);
    for (const d of DISCOVERIES) {
      expect(release, d.id).toContain(d.unlock.page);
      const spot = MAP_THCS_DISCOVERIES.find((s) => s.id === d.id)!;
      expect(spot.zone, d.id).toBe(d.zone === 'Z02' ? 'zone.thcs.yard' : 'zone.thcs.corridor');
    }
  });

  it('chữ còn PROPOSED → bản production tắt Góc khám phá', () => {
    if (DISCOVERIES.some((d) => d.status !== 'HUMAN_CANON')) expect(DISCOVERY_CONFIG.enabled.production).toBe(false);
  });
});

describe('Góc khám phá — mở theo Trang', () => {
  const ctx = (dayId: string, mainDone = false) => ({ order: ORDER, dayId, mainDone });

  it('"Trang N": hiện từ đầu Trang N trở đi, chưa hiện ở Trang trước', () => {
    expect(isUnlocked(def('kp_02'), ctx('d.g06.01'))).toBe(false);       // Trang 2
    expect(isUnlocked(def('kp_02'), ctx('d.g07.01'))).toBe(true);
    expect(isUnlocked(def('kp_02'), ctx('d.g07.03'))).toBe(true);
    expect(isUnlocked(def('kp_08'), ctx('d.g06.01'))).toBe(true);        // Trang 1
    expect(isUnlocked(def('kp_03'), ctx('d.g07.01'))).toBe(false);       // Trang 3
  });

  it('"sau Trang N": ở Trang N chỉ hiện khi xong Main; từ Trang sau thì luôn hiện', () => {
    expect(isUnlocked(def('kp_01'), ctx('d.g06.01'))).toBe(false);
    expect(isUnlocked(def('kp_01'), ctx('d.g06.01', true))).toBe(true);
    expect(isUnlocked(def('kp_01'), ctx('d.g07.01'))).toBe(true);
    expect(isUnlocked(def('kp_06'), ctx('d.g07.01'))).toBe(false);
    expect(isUnlocked(def('kp_06'), ctx('d.g07.02'))).toBe(true);
  });

  it('Trang lạ (không thuộc bản phát hành) → không mở gì', () => {
    expect(isUnlocked(def('kp_08'), ctx('d.g09.03'))).toBe(false);
  });
});

describe('Góc khám phá — đếm và lưu', () => {
  it('tìm lần đầu cộng số; bấm lại món đã tìm không cộng', () => {
    const save = newSave('a');
    expect(markFound(save, DISCOVERIES, 'kp_04')).toEqual({ isNew: true, count: 1, total: 8, outro: false });
    expect(markFound(save, DISCOVERIES, 'kp_04')).toEqual({ isNew: false, count: 1, total: 8, outro: false });
    expect(markFound(save, DISCOVERIES, 'kp_08').count).toBe(2);
    expect(markFound(save, DISCOVERIES, 'khong_co').isNew).toBe(false);
    expect(foundCount(save, DISCOVERIES)).toBe(2);
  });

  it('đủ 8 món → cần câu kết; hiện rồi thì không bao giờ cần lại', () => {
    const save = newSave('a');
    let last = markFound(save, DISCOVERIES, DISCOVERIES[0].id);
    for (const d of DISCOVERIES.slice(1)) last = markFound(save, DISCOVERIES, d.id);
    expect(last).toMatchObject({ count: 8, outro: true });
    expect(markFound(save, DISCOVERIES, 'kp_01').outro).toBe(true);        // chưa hiện thì vẫn chờ hiện
    markOutroShown(save);
    expect(markFound(save, DISCOVERIES, 'kp_01').outro).toBe(false);
  });

  it('tải lại trang (F5): danh sách đã tìm còn nguyên', () => {
    const kv = new MemoryKv();
    const store = new SaveStore(kv, () => '11111111-1111-4111-8111-111111111111');
    const save = store.load().save;
    markFound(save, DISCOVERIES, 'kp_07'); markFound(save, DISCOVERIES, 'kp_05');
    store.persist(save);
    const again = new SaveStore(kv, () => 'x').load();
    expect(again.status).toBe('loaded');
    expect(again.save.discovery).toEqual({ found: ['kp_07', 'kp_05'], outro_done: false });
  });

  it('bản lưu v3 cũ chưa có trường discovery → nạp bình thường, coi như chưa tìm món nào', () => {
    const kv = new MemoryKv();
    const old = newSave('11111111-1111-4111-8111-111111111111') as Partial<ReturnType<typeof newSave>>;
    delete old.discovery;
    old.player_name = 'Mai';
    kv.setItem(SAVE_KEY, JSON.stringify(old));
    const r = new SaveStore(kv, () => 'x').load();
    expect(r.status).toBe('loaded');
    expect(r.save.player_name).toBe('Mai');
    expect(discoveryRecord(r.save)).toEqual({ found: [], outro_done: false });
  });

  it('trường discovery hỏng (không phải object) → bỏ bản lưu như mọi trường hỏng khác', () => {
    const kv = new MemoryKv();
    kv.setItem(SAVE_KEY, JSON.stringify({ ...newSave('11111111-1111-4111-8111-111111111111'), discovery: 'x' }));
    expect(new SaveStore(kv, () => 'y').load().status).toBe('reset_corrupt');
  });

  it('danh sách found lẫn rác/trùng → lọc sạch', () => {
    const save = newSave('a');
    (save as unknown as { discovery: unknown }).discovery = { found: ['kp_01', 3, 'kp_01', null], outro_done: 'yes' };
    expect(discoveryRecord(save)).toEqual({ found: ['kp_01'], outro_done: false });
  });
});

describe('Góc khám phá — đo lường', () => {
  it('discovery_found có trong danh sách event, chỉ gửi item_id + page_id, qua được bộ kiểm server', () => {
    expect(EVENT_NAMES).toContain('discovery_found');
    const save = newSave('22222222-2222-4222-8222-222222222222');
    const idx = indexContent(CONTENT, contentConfig('test'));
    const bus = new EventBus();
    const sent: { name: string; props: Record<string, unknown> }[] = [];
    attachAnalytics({ bus, idx, save, tracker: { track: (name, props) => sent.push({ name, props: props ?? {} }), setAttempt: () => undefined } });
    bus.emit('discovery_found', { item_id: 'kp_03', page_id: 'd.g07.02' });
    expect(sent).toEqual([{ name: 'discovery_found', props: { item_id: 'kp_03', page_id: 'd.g07.02' } }]);
    const r = validateBatch({
      batch_id: '33333333-3333-4333-8333-333333333333', build_version: '20261128-abc1234', release_stage: 'prototype',
      events: [{ event_id: '44444444-4444-4444-8444-444444444444', name: 'discovery_found', client_time: new Date().toISOString(), visitor_id: '55555555-5555-4555-8555-555555555555', session_id: '66666666-6666-4666-8666-666666666666', props: { item_id: 'kp_03', page_id: 'd.g07.02' } }],
    });
    expect(r.ok).toBe(true);
    expect(r.dropped).toEqual([]);
  });
});
