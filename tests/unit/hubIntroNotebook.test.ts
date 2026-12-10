/**
 * HUB 2026 mở đầu theo GDD Trang 1 v0.4 §2–4 (ca §15: 01–04, 10): thứ tự quest, xem thùng sớm, save cũ, chuyển cảnh một lần.
 * Dùng gói nội dung production thật + engine/HubModel thật; phần UI (hubController) được phủ bằng e2e `hub_intro_gdd_v04.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import { ALBUM_CONFIG } from '../../src/config/album';
import { HUB_CONFIG } from '../../src/config/hub';
import { HUB_BOX_LINES } from '../../src/config/hubRoom';
import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import { EventBus } from '../../src/core/eventBus';
import { newSave } from '../../src/core/save';
import { GameFlow } from '../../src/systems/gameFlow';
import { AlbumModel } from '../../src/systems/album';
import { HubModel } from '../../src/systems/hub';
import { MEMORY_BOX_ID, NOTEBOOK_ID, NOTEBOOK_LINES, NOTEBOOK_READ_FLAG, enteredPage1, notebookRead } from '../../src/systems/hubIntro';
import { QuestEngine } from '../../src/systems/questEngine';

function setup() {
  const idx = indexContent(CONTENT, contentConfig('production'));
  const save = newSave('hub-intro');
  const bus = new EventBus();
  const engine = new QuestEngine({ idx, save, bus });
  const album = new AlbumModel({ idx, save, bus, config: ALBUM_CONFIG });
  const hub = new HubModel({ idx, save, bus, engine, album, config: HUB_CONFIG });
  const introId = idx.pack.hub.intro_quest_id;
  const art = () => idx.artifactOfDay(idx.releaseDays[0].id)!.id;
  return { idx, save, bus, engine, hub, introId, art };
}
const markers = (t: ReturnType<typeof setup>) => t.engine.targetsOfInterest().filter((x) => x === NOTEBOOK_ID || x === MEMORY_BOX_ID);

describe('HUB mở đầu — thứ tự quest và marker theo quest', () => {
  it('chỉ đích của quest hiện tại có marker: sổ đỏ → thùng → hết', () => {
    const t = setup();
    t.engine.enterHub();
    expect(markers(t)).toEqual([]);                                       // đang cutscene: chưa có quest đích
    t.engine.complete('q_hub_pd_01.s01');
    expect(markers(t)).toEqual([NOTEBOOK_ID]);
    expect(t.engine.peek('interact', MEMORY_BOX_ID)).toBe(false);          // thùng chưa phải việc hiện tại
    t.engine.trigger('interact', NOTEBOOK_ID); t.hub.refresh();
    expect(t.engine.questState(t.introId)).toBe('completed');
    expect(markers(t)).toEqual([MEMORY_BOX_ID]);
  });

  it('xem thùng sớm: mẩu giấy chưa sáng, không chọn được; mục tiêu vẫn ở sổ', () => {
    const t = setup();
    t.engine.enterHub(); t.engine.complete('q_hub_pd_01.s01'); t.hub.refresh();
    expect(t.hub.canOpen(t.art())).toBeNull();
    expect(t.engine.peek('interact', MEMORY_BOX_ID)).toBe(false);
    t.engine.trigger('interact', MEMORY_BOX_ID);                           // bấm thùng nhiều lần cũng không tiến quest
    t.engine.trigger('interact', MEMORY_BOX_ID);
    expect(t.engine.questState(t.introId)).toBe('active');
    expect(markers(t)).toEqual([NOTEBOOK_ID]);
  });

  it('đọc sổ xong: mẩu giấy sáng (chọn được), Quest 2 chờ chọn, rồi 4 lượt đọc', () => {
    const t = setup();
    t.engine.enterHub(); t.engine.complete('q_hub_pd_01.s01');
    t.engine.trigger('interact', NOTEBOOK_ID); t.hub.refresh();
    expect(t.hub.canOpen(t.art())).toBe('first');
    expect(t.engine.activeSteps().map((r) => r.step.id)).toEqual(['q_hub_pd_04.s01']);
    expect(t.engine.trigger('interact', MEMORY_BOX_ID)?.action).toBe('completed');
    expect(t.engine.activeSteps().map((r) => r.step.id)).toEqual(['q_hub_pd_04.s02']);
    t.engine.complete('q_hub_pd_04.s02');
    expect(t.engine.questState('q_hub_pd_04')).toBe('completed');
    expect(markers(t)).toEqual([]);
  });

  it('chuyển năm một lần: flow chỉ nhận open_day một lần dù chạm liên tiếp', () => {
    const t = setup();
    t.engine.enterHub(); t.engine.complete('q_hub_pd_01.s01'); t.engine.trigger('interact', NOTEBOOK_ID); t.hub.refresh();
    const flow = new GameFlow(new EventBus());
    flow.dispatch('boot_new'); flow.dispatch('intro_done');
    const first = t.hub.openArtifact(t.art());
    expect(first).toMatchObject({ day_id: 'd.g06.01', replay: false });
    expect([flow.dispatch('open_day'), flow.dispatch('open_day'), flow.dispatch('open_day')]).toEqual([true, false, false]);
  });

  it('thoại sổ và mở thùng đúng nguyên văn GDD (3 lượt mỗi chuỗi)', () => {
    expect(NOTEBOOK_LINES.map((l) => l.text)).toEqual([
      'Toàn ảnh hồi cấp 2… Lâu lắm không gặp nhau rồi, không biết giờ bọn nó ra sao.',
      'Cũ hết rồi, ảnh với chữ mờ nhoè hết trơn, ai viết cái gì đây ta, nhìn không ra chữ gì hết. Nếu nhớ không nhầm hình như mình có cất mấy món đồ hồi đó lại, trong cái thùng đằng kia thì phải.',
      'Để đi xem lại coi có gì còn giữ lại gì được không.',
    ]);
    expect(HUB_BOX_LINES.open_first.map((l) => l.text)).toEqual([
      'Chiếc thùng carton cũ phủ một lớp bụi dày. Mở nắp ra…',
      'Toàn đồ cũ hồi cấp hai… vở cũ, khăn quàng đỏ, cả khung ảnh lớp, lộn xộn thiệt chứ.',
      'Ủa mẩu giấy gì đây ta?',
    ]);
  });
});

describe('HUB mở đầu — save cũ không bị kẹt', () => {
  it('quest nhập môn đã xong → coi như đã đọc sổ', () => {
    const t = setup();
    t.save.quests[t.introId] = { state: 'completed', step_id: null, progress: [] };
    expect(notebookRead(t.save, t.introId)).toBe(true);
  });
  it('đã vào / xong Trang 1 → đã đọc sổ (kể cả khi quest nhập môn chưa ghi)', () => {
    const t = setup();
    expect(notebookRead(t.save, t.introId)).toBe(false);
    t.save.days['d.g06.01'] = { state: 'in_progress', replayed: false };
    expect(enteredPage1(t.save)).toBe(true);
    expect(notebookRead(t.save, t.introId)).toBe(true);
    t.save.days['d.g06.01'] = { state: 'completed', replayed: false };
    expect(notebookRead(t.save, t.introId)).toBe(true);
  });
  it('cờ hồ sơ hub.notebook_read đủ để bỏ qua', () => {
    const t = setup();
    t.save.flags[NOTEBOOK_READ_FLAG] = true;
    expect(notebookRead(t.save, t.introId)).toBe(true);
  });
  it('save cũ: quest nhập môn xong, độc thoại cũ đang chờ → bước cũ q_hub_pd_04.s01 vẫn nằm trong gói (không mồ côi)', () => {
    const t = setup();
    expect(t.idx.steps.has('q_hub_pd_04.s01')).toBe(true);
    expect(t.idx.steps.has('q_hub_pd_04.s02')).toBe(true);
    t.save.quests[t.introId] = { state: 'completed', step_id: null, progress: [] };
    t.save.quests['q_hub_pd_04'] = { state: 'active', step_id: 'q_hub_pd_04.s01', progress: [] };
    t.engine.enterHub(); t.hub.refresh();
    expect(t.hub.canOpen(t.art())).toBe('first');                         // vẫn chọn được mẩu giấy, không kẹt
  });
});
