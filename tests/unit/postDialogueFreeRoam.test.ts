import { describe, expect, it, vi } from 'vitest';
import { indexContent } from '../../src/content/indexContent';
import { EventBus } from '../../src/core/eventBus';
import { newSave } from '../../src/core/save';
import { controlPermissions } from '../../src/game/runtime/controlGate';
import { createPresentationQueue } from '../../src/game/runtime/presentationQueue';
import { QuestEngine } from '../../src/systems/questEngine';
import { createUiStore } from '../../src/ui/game/store';
import { makeConfig, makePack } from './fixtures/pack';

function makeQueueHarness(getDayScene: () => unknown = () => null, opts: { s02Free?: boolean } = {}) {
  const pack = makePack();
  pack.quests = [
    {
      ...pack.quests[0],
      id: 'q_m1_main_01',
      type: 'main',
      memory_day_id: pack.days[0].id,
      steps: [
        {
          id: 'q_m1_main_01.s01',
          kind: 'talk',
          with: 'NPC_A',
          lines: [{ speaker: 'NPC_A', text: 'Câu thoại 1' }],
        },
        opts.s02Free
          ? { id: 'q_m1_main_01.s02', kind: 'free', prompt: 'Dạo quanh' }
          : {
            id: 'q_m1_main_01.s02',
            kind: 'cutscene',
            lines: [{ speaker: 'NPC_A', text: 'Đoạn cắt cảnh 2' }],
          },
        {
          id: 'q_m1_main_01.s03',
          kind: 'cutscene',
          lines: [{ speaker: 'NPC_A', text: 'Đoạn cắt cảnh 3' }],
        },
      ],
    },
  ];
  const idx = indexContent(pack, makeConfig());
  const save = newSave('attempt-free-roam');
  save.player_name = 'An';
  const bus = new EventBus();
  const engine = new QuestEngine({ idx, save, bus });
  engine.startDay(pack.days[0].id);
  const ui = createUiStore();
  ui.set({ fade: { on: false, label: '' } });

  const queue = createPresentationQueue({
    idx,
    save,
    engine,
    ui,
    introId: idx.pack.hub.intro_quest_id,
    profile: () => ({ player_name: save.player_name, gender: save.appearance.gender }),
    fmt: (t) => t,
    getDayScene: getDayScene as never,
    refreshHud: vi.fn(),
    runPhoto: async () => {},
    runMinigame: async () => {},
  });

  return { engine, ui, queue };
}

describe('nối thẳng các đoạn trình diễn (GDD Trang 1 v0.4 §12: bỏ thanh "Tự do di chuyển")', () => {
  it('hết câu cuối của bước talk thì cutscene kế tiếp tự chạy, không còn thanh/nút "Đi tiếp" chen giữa', async () => {
    const { engine, ui, queue } = makeQueueHarness();

    // Bước 1: talk với NPC_A
    const r = engine.trigger('interact', 'NPC_A');
    expect(r?.action).toBe('present');
    const step1 = engine.mainStep()!.step;
    expect(step1.kind).toBe('talk');

    const p1 = queue.enqueue(async () => {
      await queue.runStep(
        step1,
        () => true,
        () => queue.playLines(step1.kind === 'talk' ? step1.lines : [], step1),
        () => engine.complete(step1.id),
      );
      await queue.drain();
    });

    // Đang thoại -> khóa chung vẫn bật (cho chỗ khác dùng)
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Câu thoại 1'));
    expect(queue.locked()).toBe(true);

    // Qua câu cuối của s01 -> s02 (cutscene) tự hiện ngay
    queue.signal('next');
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Đoạn cắt cảnh 2'));
    expect(engine.mainStep()?.step.id).toBe('q_m1_main_01.s02');
    expect('free' in ui.get()).toBe(false);

    // Hết s02 -> s03 nối thẳng
    queue.signal('next');
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Đoạn cắt cảnh 3'));
    expect(engine.mainStep()?.step.id).toBe('q_m1_main_01.s03');

    // Hết s03 -> không còn gì tự hiện: trả điều khiển ngay
    queue.signal('next');
    await p1;
    expect(ui.get().dialogue).toBeNull();
    expect(queue.locked()).toBe(false);
  });

  it('bước `free` (nội dung cũ) xong ngay, không chờ nút — bước kế tự chạy', async () => {
    const { engine, ui, queue } = makeQueueHarness(() => null, { s02Free: true });
    engine.trigger('interact', 'NPC_A');
    const step1 = engine.mainStep()!.step;
    const p1 = queue.enqueue(async () => {
      await queue.runStep(step1, () => true, () => queue.playLines(step1.kind === 'talk' ? step1.lines : [], step1), () => engine.complete(step1.id));
      await queue.drain();
    });
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Câu thoại 1'));
    queue.signal('next');
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Đoạn cắt cảnh 3'));
    expect(engine.mainStep()?.step.id).toBe('q_m1_main_01.s03');
    queue.signal('next');
    await p1;
  });

  it('cancelAll xóa khai báo điều khiển của dàn cảnh (stageControl)', () => {
    const { ui, queue } = makeQueueHarness();
    ui.set({ stageControl: { move: false } });
    queue.cancelAll();
    expect(ui.get().stageControl).toBeNull();
  });
});

describe('thoại không chỉnh camera (chủ dự án chốt 29/11)', () => {
  it('trong và sau đoạn thoại: không khóa / lướt camera; khung thoại vẫn có model 3D nửa người', async () => {
    const cam = { lockCamera: vi.fn(), dollyCamera: vi.fn(), lockWeatherCamera: vi.fn() };
    const scene = { ...cam, setStandZone: vi.fn(), setPlayerMotion: vi.fn() };
    const { engine, ui, queue } = makeQueueHarness(() => scene);
    engine.trigger('interact', 'NPC_A');
    const step1 = engine.mainStep()!.step;
    const p1 = queue.enqueue(async () => {
      await queue.runStep(step1, () => true, () => queue.playLines(step1.kind === 'talk' ? step1.lines : [], step1), () => engine.complete(step1.id));
    });
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Câu thoại 1'));
    expect(ui.get().dialogue?.rigId).toBeTruthy();
    queue.signal('next');
    await p1;
    expect(cam.lockCamera).not.toHaveBeenCalled();
    expect(cam.dollyCamera).not.toHaveBeenCalled();
    expect(cam.lockWeatherCamera).not.toHaveBeenCalled();
  });
});

describe('câu suy nghĩ — ẩn model nửa người (chủ dự án chốt 29/11)', () => {
  it('câu có `thought: true` được đánh dấu để ẩn model; câu thường thì không', async () => {
    const { ui, queue } = makeQueueHarness();
    const done = queue.playLines([
      { speaker: 'NPC_A', text: 'Nói thành tiếng' },
      { speaker: 'NPC_A', text: 'Nghĩ trong đầu', thought: true },
      { speaker: 'NPC_A', text: 'Nói tiếp' },
    ]);
    for (const [text, thought] of [['Nói thành tiếng', false], ['Nghĩ trong đầu', true], ['Nói tiếp', false]] as const) {
      await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe(text));
      expect(ui.get().dialogue?.thought, text).toBe(thought);
      queue.signal('next');
    }
    await done;
  });
});

describe('khôi phục quyền điều khiển sau thoại', () => {
  it('xóa khóa di chuyển của dàn cảnh khi câu thoại cuối đóng', async () => {
    const { ui, queue } = makeQueueHarness();
    ui.set({ stageControl: { move: false } });
    const done = queue.playLines([{ speaker: 'NPC_A', text: 'Xong thoại' }]);
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Xong thoại'));
    queue.signal('next');
    await done;
    expect(ui.get().stageControl).toBeNull();
    expect(controlPermissions(ui.get()).move).toBe(true);
  });
});
