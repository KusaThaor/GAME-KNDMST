import { describe, expect, it, vi } from 'vitest';
import { indexContent } from '../../src/content/indexContent';
import { EventBus } from '../../src/core/eventBus';
import { newSave } from '../../src/core/save';
import { createPresentationQueue } from '../../src/game/runtime/presentationQueue';
import { QuestEngine } from '../../src/systems/questEngine';
import { createUiStore } from '../../src/ui/game/store';
import { makeConfig, makePack } from './fixtures/pack';

function makeQueueHarness(getDayScene: () => unknown = () => null) {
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
        {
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
  ui.set({ fade: { on: false, label: '' }, consentAsk: false });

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

describe('post-dialogue free-roam pause', () => {
  it('nhả điều khiển và hiện nút Đi tiếp sau mỗi đoạn thoại thay vì ép sang bước kế tiếp liên tục', async () => {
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

    // Đang thoại -> bị khóa
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Câu thoại 1'));
    expect(queue.locked()).toBe(true);

    // Bấm tiếp để kết thúc đoạn thoại 1
    queue.signal('next');
    await p1;

    // Sau đoạn thoại 1: KHÔNG tự ép chạy s02 ngay; nhân vật được mở khóa để đi lại / bấm nút
    expect(engine.mainStep()?.step.id).toBe('q_m1_main_01.s02');
    expect(ui.get().dialogue).toBeNull();
    expect(ui.get().free).not.toBeNull();
    expect(queue.locked()).toBe(false);

    // Bấm "Đi tiếp" -> mới sang s02
    queue.continueFree();
    await vi.waitFor(() => expect(ui.get().dialogue?.text).toBe('Đoạn cắt cảnh 2'));
    expect(ui.get().free).toBeNull();
    expect(queue.locked()).toBe(true);

    // Kết thúc s02 -> lại nhả tự do trước khi vào s03
    queue.signal('next');
    await vi.waitFor(() => expect(ui.get().free).not.toBeNull());
    expect(engine.mainStep()?.step.id).toBe('q_m1_main_01.s03');
    expect(ui.get().dialogue).toBeNull();
    expect(queue.locked()).toBe(false);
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
