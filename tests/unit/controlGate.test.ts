/**
 * GDD Trang 1 v0.4 §12 "Quyền điều khiển khi quest hoặc thoại đang mở" — bảng quyền tách riêng move/look/interact/advance.
 */
import { describe, expect, it, vi } from 'vitest';
import { controlLayer, controlPermissions, createControlSync, surveyPendingVisible, type ControlPermissions } from '../../src/game/runtime/controlGate';
import { createUiStore, initialUi, type UiState } from '../../src/ui/game/store';

const base: UiState = { ...initialUi, fade: { on: false, label: '' }, mode: 'day' };
const st = (patch: Partial<UiState>): UiState => ({ ...base, ...patch });
const dialogue = { who: 'Đức', color: '#000', text: 'Sao cậu biết giải vậy…' };
const narrator = { text: 'Một tiếng "bịch"…', channel: 'narrator' as const };
const perm = (move: boolean, look: boolean, interact: boolean, advance: boolean): ControlPermissions => ({ move, look, interact, advance });

describe('controlPermissions — bảng GDD §12', () => {
  it('mở thẳng phiếu khảo sát sau Trang ngay trên bảng kết, nhưng chờ thoại/fade đóng', () => {
    const pending = st({ surveyPending: 'page1', dayEnd: { title: 'Xong Trang 1', replay: false } });
    expect(surveyPendingVisible(pending)).toBe(true);
    expect(controlPermissions(pending)).toEqual(perm(false, false, false, false));
    expect(surveyPendingVisible(st({ ...pending, dialogue }))).toBe(false);
    expect(surveyPendingVisible(st({ ...pending, fade: { on: true, label: '' } }))).toBe(false);
  });

  it('quest chờ hành động: đi, xoay, tương tác; không qua thoại', () => {
    expect(controlLayer(base)).toBe('play');
    expect(controlPermissions(base)).toEqual(perm(true, true, true, false));
  });

  it('thoại trong cảnh 3D: xoay + bấm đơn qua thoại, tương tác chờ câu cuối, mặc định không đi', () => {
    const s = st({ dialogue });
    expect(controlLayer(s)).toBe('dialogue');
    expect(controlPermissions(s)).toEqual(perm(false, true, false, true));
  });

  it('dàn cảnh cho đi trong thoại (stageControl.move = true) — nhưng đang ngồi thì giữ tại ghế', () => {
    const s = st({ dialogue, stageControl: { move: true } });
    expect(controlPermissions(s).move).toBe(true);
    expect(controlPermissions(s, { seated: true })).toEqual(perm(false, true, false, true));
  });

  it('cảnh ngồi sau ghép mật lệnh (ca 13/15): kéo xoay được, bấm đơn qua thoại, không đi', () => {
    expect(controlPermissions(st({ dialogue }), { seated: true })).toEqual(perm(false, true, false, true));
  });

  it('ra khỏi thoại khi đang ngồi: đi được ngay (bấm đi là đứng dậy)', () => {
    expect(controlPermissions(base, { seated: true })).toEqual(perm(true, true, true, false));
  });

  it('lời dẫn: giữ đi lại như trước (trừ khi ngồi / dàn cảnh khóa); ảnh nền phủ màn thì không xoay', () => {
    expect(controlPermissions(st({ narrator }))).toEqual(perm(true, true, false, true));
    expect(controlPermissions(st({ narrator }), { seated: true }).move).toBe(false);
    expect(controlPermissions(st({ narrator, stageControl: { move: false } })).move).toBe(false);
    expect(controlPermissions(st({ narrator: { ...narrator, backdrop: 'a.jpg' } })).look).toBe(false);
  });

  it('camera đạo diễn (stageControl.look = false): không xoay ở cả thoại lẫn lúc chơi', () => {
    expect(controlPermissions(st({ dialogue, stageControl: { look: false } })).look).toBe(false);
    expect(controlPermissions(st({ stageControl: { look: false } })).look).toBe(false);
  });

  it('dàn cảnh khóa đi lại (stageControl.move = false) cả lúc quest chờ hành động', () => {
    expect(controlPermissions(st({ stageControl: { move: false } }))).toEqual(perm(false, true, true, false));
  });

  it('fade: khóa cả đầu vào chơi lẫn qua thoại', () => {
    const s = st({ fade: { on: true, label: '' }, dialogue });
    expect(controlLayer(s)).toBe('fade');
    expect(controlPermissions(s)).toEqual(perm(false, false, false, false));
  });

  it('form, menu, lựa chọn, thông báo, minigame, kết ngày: theo lớp đó (cảnh không nhận gì)', () => {
    const blockers: Partial<UiState>[] = [
      { profile: true }, { panel: 'menu' }, { panel: 'album' }, { panel: 'wardrobe' },
      { choice: { who: '', prompt: null, options: [] } }, { notice: { title: '', text: '', effect: 'plain' } },
      { minigame: {} as UiState['minigame'] }, { dayEnd: { title: 't', replay: false } }, { endPrompt: { open: 1 } },
      { feedback: 'exit' }, { accountGate: true }, { a2hsCard: 'start' },
      { photo: { phase: 'preview' } as UiState['photo'] }, { photo: { phase: 'countdown', posed: true } as UiState['photo'] },
    ];
    for (const b of blockers) {
      expect(controlLayer(st({ ...b, dialogue })), JSON.stringify(Object.keys(b))).toBe('ui');
      expect(controlPermissions(st(b))).toEqual(perm(false, false, false, false));
    }
  });

  it('ảnh hẹn giờ đang đếm (chưa tạo dáng): người chơi tự chạy vào chỗ', () => {
    expect(controlPermissions(st({ photo: { phase: 'countdown', posed: false } as UiState['photo'] }))).toEqual(perm(true, true, true, false));
  });

  it('đọc sổ / hộp có thoại: giữ tại chỗ, giữ góc đọc, chạm vùng đọc trống qua thoại', () => {
    for (const panel of ['book', 'box', 'box3d'] as const) {
      expect(controlLayer(st({ panel, dialogue }))).toBe('reading');
      expect(controlPermissions(st({ panel, narrator }))).toEqual(perm(false, false, false, true));
      expect(controlPermissions(st({ panel }))).toEqual(perm(false, false, false, false));   // không thoại: bảng giữ đầu vào
    }
  });
});

describe('createControlSync', () => {
  it('đẩy quyền lên UiState.controls khi đổi; buông phím/nút tròn khi quyền đi lại đổi', () => {
    const ui = createUiStore();
    const input = { releaseHeld: vi.fn() };
    const sync = createControlSync(ui, input);
    sync(perm(true, true, true, false));
    expect(ui.get().controls).toEqual(perm(true, true, true, false));
    expect(input.releaseHeld).not.toHaveBeenCalled();          // lần đầu: chưa có lớp trước
    const sets = vi.fn();
    ui.subscribe(sets);
    sync(perm(true, true, true, false));
    expect(sets).not.toHaveBeenCalled();                        // không đổi → không ghi lại store
    sync(perm(false, true, false, true));                        // vào thoại
    expect(input.releaseHeld).toHaveBeenCalledTimes(1);
    sync(perm(false, false, false, true));                       // đổi look, move giữ nguyên
    expect(input.releaseHeld).toHaveBeenCalledTimes(1);
    sync(perm(true, true, true, false));                         // trả điều khiển
    expect(input.releaseHeld).toHaveBeenCalledTimes(2);
  });
});
