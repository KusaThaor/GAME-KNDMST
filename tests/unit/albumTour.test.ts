/** GDD Trang 1 v0.4 §11 / §11.1 — lời hồi tưởng + hướng dẫn hai phần Album (logic thuần + nối giao diện). Ca §15: 26, 28, 29. */
import { describe, expect, it } from 'vitest';
import { ALBUM_TOUR_CONFIG as CFG, ALBUM_TOUR_TEXT, NOTE_VIEWERS, noteOfAlbumEntry } from '../../src/config/albumTour';
import { CIPHERS } from '../../src/content/ciphers';
import type { Step } from '../../src/content/types';
import { EventBus } from '../../src/core/eventBus';
import { newSave, type SaveState } from '../../src/core/save';
import { createAlbumTourRuntime } from '../../src/game/runtime/albumTourRuntime';
import {
  albumMarkerVisible, albumTourOnTab, albumTourPending, beginAlbumOpen, keepsSelectedOnly, skipAlbumTour,
} from '../../src/systems/albumTour';
import { createUiStore } from '../../src/ui/game/store';

const T1 = 'page.d.g06.01';
const afterT1 = (): SaveState => { const s = newSave('a'); s.pde_done.push('pde_01', 'pde_02'); return s; };

describe('mốc kích hoạt', () => {
  it('bản lưu cũ đã qua các Trang sau (có PDE ngoài Trang 1), chưa từng bắt đầu hướng dẫn → không hồi tưởng, không hướng dẫn, không marker', () => {
    const s = afterT1(); s.pde_done.push('pde_03', 'pde_05');
    expect(beginAlbumOpen(s, 'hub')).toBeNull();
    expect(albumMarkerVisible(s)).toBe(false);
    expect(s.flags).toEqual({});
  });

  it('hướng dẫn đang dở (cờ nhịp 2) rồi qua Trang 2 → vẫn tiếp tục nhịp 2', () => {
    const s = afterT1(); s.flags[CFG.tour_flag] = '2'; s.pde_done.push('pde_03');
    expect(albumTourPending(s)).toBe(2);
  });

  it('chưa phục hồi trang Trang 1 (chưa có pde_01) → không hồi tưởng, không hướng dẫn, không marker; không ghi cờ', () => {
    const s = newSave('a');
    expect(beginAlbumOpen(s, 'hub')).toBeNull();
    expect(albumMarkerVisible(s)).toBe(false);
    expect(s.flags).toEqual({});
  });

  it('đã mở Album trước mốc → sau Trang 1 vẫn giới thiệu', () => {
    const s = newSave('a');
    expect(beginAlbumOpen(s, 'hub')).toBeNull();           // mở trước khi xong Trang 1
    s.pde_done.push('pde_01');
    const plan = beginAlbumOpen(s, 'hub');
    expect(plan).toMatchObject({ recall: true, tour: 1, tab: 'story', page: T1, changed: true });
  });

  it('chỉ ở HUB: mở Album trong Ngày ký ức không bắt đầu, không ghi cờ', () => {
    const s = afterT1();
    expect(beginAlbumOpen(s, 'day')).toBeNull();
    expect(s.flags[CFG.recall_flag]).toBeUndefined();
    expect(albumMarkerVisible(s)).toBe(true);              // marker ở HUB vẫn chờ
  });
});

describe('lời hồi tưởng đúng một lần', () => {
  it('lần mở đầu phát, lần sau (đóng/mở lại, tải lại) không phát', () => {
    const s = afterT1();
    expect(beginAlbumOpen(s, 'hub')!.recall).toBe(true);
    expect(s.flags[CFG.recall_flag]).toBe(true);
    expect(s.flags[CFG.tour_flag]).toBe('1');
    const again = beginAlbumOpen(s, 'hub')!;
    expect(again.recall).toBe(false);
    expect(again.tour).toBe(1);
    expect(again.changed).toBe(false);
  });

  it('lời hồi tưởng đúng nguyên văn GDD §11', () => {
    expect(ALBUM_TOUR_TEXT.recall).toBe('À nhớ rồi, do thằng Tí Nổ nó lanh chanh nên mình mới quen được Châu, cũng nhờ nó mà mình kết bạn được với Hạ và Quân.');
  });
});

describe('ba nhịp, chỉ tab thật chuyển nhịp', () => {
  it('nhịp 1 → (Khoảnh khắc tự do) → nhịp 2 → (Kỷ niệm) → nhịp 3 về Trang 1, lưu done, hết marker', () => {
    const s = afterT1();
    beginAlbumOpen(s, 'hub');
    expect(albumTourOnTab(s, 1, 'story')).toEqual({ beat: 1, page: null, changed: false });   // bấm lại tab đang mở: giữ nhịp
    expect(albumTourOnTab(s, 1, 'free')).toEqual({ beat: 2, page: null, changed: true });
    expect(s.flags[CFG.tour_flag]).toBe('2');
    expect(albumTourOnTab(s, 2, 'free')).toEqual({ beat: 2, page: null, changed: false });
    expect(albumTourOnTab(s, 2, 'story')).toEqual({ beat: 3, page: T1, changed: true });
    expect(s.flags[CFG.tour_flag]).toBe('done');
    expect(albumTourPending(s)).toBeNull();
    expect(albumMarkerVisible(s)).toBe(false);
    expect(beginAlbumOpen(s, 'hub')).toBeNull();           // mở lại: không lặp
  });

  it('không có hướng dẫn đang hiện → bấm tab không đổi cờ', () => {
    const s = afterT1();
    expect(albumTourOnTab(s, null, 'free').changed).toBe(false);
    expect(s.flags[CFG.tour_flag]).toBeUndefined();
  });

  it('không cần chụp ảnh: album phụ trống vẫn qua được (logic không đọc ảnh)', () => {
    const s = afterT1();
    beginAlbumOpen(s, 'hub');
    albumTourOnTab(s, 1, 'free');
    expect(albumTourOnTab(s, 2, 'story').beat).toBe(3);
  });
});

describe('đóng giữa chừng giữ nhịp đang chờ (ca 29)', () => {
  it('đóng ở nhịp 2 → mở lại ở tab Khoảnh khắc tự do, nhịp 2, không hồi tưởng lại', () => {
    const s = afterT1();
    beginAlbumOpen(s, 'hub');
    albumTourOnTab(s, 1, 'free');
    // đóng Album: cờ hồ sơ vẫn '2'; "tải lại" = đọc lại cùng bản lưu
    const reloaded = JSON.parse(JSON.stringify(s)) as SaveState;
    expect(beginAlbumOpen(reloaded, 'hub')).toMatchObject({ recall: false, tour: 2, tab: 'free', page: null, changed: false });
  });

  it('đóng ở nhịp 1 → mở lại ở Kỷ niệm, Trang 1', () => {
    const s = afterT1();
    beginAlbumOpen(s, 'hub');
    expect(beginAlbumOpen(s, 'hub')).toMatchObject({ recall: false, tour: 1, tab: 'story', page: T1 });
  });
});

describe('bỏ qua hướng dẫn', () => {
  it('kết thúc, về Trang 1, lưu done; mở lại không lặp', () => {
    for (const beat of [1, 2] as const) {
      const s = afterT1();
      beginAlbumOpen(s, 'hub');
      if (beat === 2) albumTourOnTab(s, 1, 'free');
      expect(skipAlbumTour(s)).toEqual({ page: T1, changed: true });
      expect(s.flags[CFG.tour_flag]).toBe('done');
      expect(beginAlbumOpen(s, 'hub')).toBeNull();
      expect(albumMarkerVisible(s)).toBe(false);
    }
  });
});

describe('chơi lại Trang không bật lại', () => {
  it('cờ hồ sơ giữ "done" + pde_01 chỉ chạy một lần → không hồi tưởng, không hướng dẫn', () => {
    const s = afterT1();
    beginAlbumOpen(s, 'hub');
    skipAlbumTour(s);
    // chơi lại Trang 1: Ngày hoàn thành lần nữa, PDE `once` không thêm lần hai
    s.days['d.g06.01'] = { state: 'completed', replayed: true };
    expect(s.pde_done.filter((x) => x === 'pde_01')).toHaveLength(1);
    expect(beginAlbumOpen(s, 'hub')).toBeNull();
  });
});

describe('nối giao diện (albumTourRuntime)', () => {
  function rt(save = afterT1()) {
    const bus = new EventBus();
    const ui = createUiStore();
    const saves: string[] = [];
    bus.on('save_requested', (e) => saves.push(e.reason));
    return { save, ui, saves, r: createAlbumTourRuntime({ save, bus, ui }) };
  }

  it('mở lần đầu: tab Kỷ niệm, Trang 1, nhịp 1, kèm lời hồi tưởng; có lưu', () => {
    const t = rt();
    t.ui.set({ albumTab: 'free' });                        // mở từ máy ảnh (tab tự do) vẫn về Kỷ niệm
    t.r.beforeOpen('hub');
    expect(t.ui.get()).toMatchObject({ albumTab: 'story', albumPage: T1, albumTour: 1, albumRecall: ALBUM_TOUR_TEXT.recall });
    expect(t.saves).toEqual(['album_tour']);
  });

  it('tab thật chuyển nhịp; nhịp 3 xin mở lại Trang 1; đóng xóa trạng thái giao diện', () => {
    const t = rt();
    t.r.beforeOpen('hub');
    t.ui.set({ albumPage: null });                         // panel đã đọc trang
    t.r.onTab('free');
    expect(t.ui.get()).toMatchObject({ albumTour: 2, albumRecall: null, albumPage: null });
    t.r.onTab('story');
    expect(t.ui.get()).toMatchObject({ albumTour: 3, albumPage: T1 });
    expect(t.save.flags[CFG.tour_flag]).toBe('done');
    t.ui.set(t.r.closed);
    expect(t.ui.get()).toMatchObject({ albumTour: null, albumRecall: null, albumPage: null, noteViewer: null });
    t.r.beforeOpen('hub');
    expect(t.ui.get().albumTour).toBeNull();
  });

  it('bỏ qua: về Trang 1, hết hướng dẫn, đã lưu', () => {
    const t = rt();
    t.r.beforeOpen('hub');
    t.r.onTab('free');
    t.saves.length = 0;
    t.r.skip();
    expect(t.ui.get()).toMatchObject({ albumTour: null, albumPage: T1 });
    expect(t.saves).toEqual(['album_tour']);
  });

  it('không tới mốc: Album mở như cũ (giữ tab đang chọn), không lưu', () => {
    const t = rt(newSave('a'));
    t.ui.set({ albumTab: 'free' });
    t.r.beforeOpen('hub');
    expect(t.ui.get()).toMatchObject({ albumTab: 'free', albumTour: null });
    expect(t.saves).toEqual([]);
  });
});

describe('ô ảnh chỉ giữ tấm đã chọn', () => {
  const photo = (keep?: 'all' | 'selected') => ({
    id: 'q.s07', kind: 'photo', mode: 'handheld', camera_id: 'c', subjects: [], album_entry_id: 'alb.x.01', ...(keep ? { keep } : {}),
  }) as unknown as Step;
  const idxOf = (step: Step) => ({ steps: new Map([[step.id, { quest: {} as never, step, index: 0 }]]) });

  it('`keep: "selected"` → ẩn tab Ảnh 1/2/3 (cả save cũ có 3 biến thể); mặc định giữ như cũ', () => {
    expect(keepsSelectedOnly(idxOf(photo('selected')), 'alb.x.01')).toBe(true);
    expect(keepsSelectedOnly(idxOf(photo('all')), 'alb.x.01')).toBe(false);
    expect(keepsSelectedOnly(idxOf(photo()), 'alb.x.01')).toBe(false);
    expect(keepsSelectedOnly(idxOf(photo('selected')), 'alb.khac')).toBe(false);
  });
});

describe('mẩu giấy mật lệnh', () => {
  it('art_m1_01: dòng chữ cắt + hai mật lệnh theo thứ tự, mực đen (Đức) rồi mực đỏ (Minh Châu)', () => {
    const def = NOTE_VIEWERS.art_m1_01;
    expect(def.headline).toBe('Mật lệnh số 01 – C…');
    expect(def.ciphers.map((id) => CIPHERS[id].ink)).toEqual(['black', 'red']);
    expect(def.ciphers.map((id) => CIPHERS[id].author)).toEqual(['NPC_A', 'NPC_B']);
    expect(noteOfAlbumEntry('alb.d.g06.01.03')).toBe('art_m1_01');
    expect(noteOfAlbumEntry('alb.d.g06.01.01')).toBeNull();
  });
});
