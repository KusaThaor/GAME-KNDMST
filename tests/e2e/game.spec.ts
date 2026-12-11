/**
 * Bot chơi phần khung trên trình duyệt thật (Chrome headless): Hub 2026 → Ngày ký ức → Hub → Album → điện thoại.
 * Bot bấm nút thật (data-act) và gõ phím thật; chỉ "đi tắt" ở việc di chuyển trên bản đồ.
 * Ảnh chụp các điểm chính lưu ở shots/game/ (không commit).
 */
import { expect, test, type Page, type Route } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { validateBatch, FORBIDDEN_PROP_KEYS, type CollectBatch } from '../../shared/events';
import { RELEASES } from '../../src/content/release';

/** Các Ngày của bản thử, đúng thứ tự chơi (nguồn: src/content/release.ts). */
const DAYS = RELEASES.test.memory_day_ids;
const allDays = (state: string, except: Record<string, string> = {}) => Object.fromEntries(DAYS.map((d) => [d, except[d] ?? state]));

const SHOTS = 'shots/game';
mkdirSync(SHOTS, { recursive: true });

type GameState = {
  flow: string; mode: string | null; day: string | null; replay: boolean; phase: string; step: string | null; active: string[];
  days: Record<string, string>; quests: Record<string, string>; artifacts: Record<string, string>; pages: Record<string, string>;
  flags: Record<string, unknown>; tone_counts: Record<string, Record<string, number>>; phone: Record<string, number>; pde_done: string[];
  public_demo_done: boolean; gender: string; name_length: number; cast: Record<string, string>; attempt_id: string;
  player: { x: number; z: number } | null;
  ui: { panel: string | null; dialogue: string | null; who: string | null; objective: string | null; feedback: boolean | string; surveyPending: boolean | string; prompt: string | null };
};
type BotOpts = { name?: string; gender?: 'male' | 'female'; optional?: boolean };

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

/** Có Firestore Emulator (FIRESTORE_EMULATOR_HOST) → test "bot chơi hết" gửi qua /api/collect thật và đọc lại dữ liệu đã ghi. */
const EMULATOR = !!process.env.FIRESTORE_EMULATOR_HOST;

/**
 * Giữ lại mọi lô event trình duyệt gửi đi để kiểm.
 * Mặc định đứng thay server (trả lời như /api/collect). `real` = cho đi tiếp tới /api/collect thật rồi ghi lại câu trả lời.
 */
async function captureCollect(page: Page, real = false) {
  const batches: CollectBatch[] = [];
  const replies: { ok?: boolean; accepted?: number; dropped?: unknown[]; duplicate?: boolean }[] = [];
  await page.route('**/api/collect', async (route: Route) => {
    const body = route.request().postDataJSON() as CollectBatch;
    batches.push(body);
    if (real) {
      const res = await route.fetch();
      replies.push(await res.json().catch(() => ({ ok: false })));
      await route.fulfill({ response: res });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, accepted: body.events?.length ?? 0, dropped: [] }) });
    }
  });
  return Object.assign(batches, { replies });
}

const SLOT = '0123456789abcdef';
type Ident = { mode: 'guest' } | { mode: 'account'; slot: string; research: boolean };
/**
 * Chọn cách chơi TRƯỚC khi tải trang (đồng ý nay nằm ở trang giới thiệu lúc đăng ký, không còn hộp trong game).
 * Event thô chỉ được gửi khi là tài khoản nghiên cứu; khách và tài khoản không nghiên cứu chỉ gửi số đếm (`tally`).
 * Chỉ gieo một lần mỗi tab để tải lại trang không ghi đè lựa chọn.
 */
async function playAs(page: Page, ident: Ident) {
  await page.addInitScript((id) => {
    if (!sessionStorage.getItem('e2e.identity')) {
      sessionStorage.setItem('e2e.identity', '1');
      localStorage.setItem('vku.identity', JSON.stringify(id));
    }
  }, ident);
  // tài khoản thì game đồng bộ tiến độ (#29): server test không có /api/progress → đứng thay, trả "chưa có bản lưu" để khỏi dính lỗi 503 vào console
  if (ident.mode === 'account') {
    await page.route('**/api/progress', (r) => r.request().method() === 'GET'
      ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, save: null, rev: 0, updated_at: 0 }) })
      : r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"rev":1,"updated_at":1}' }));
  }
}
const researchAccount = (page: Page) => playAs(page, { mode: 'account', slot: SLOT, research: true });

async function openGame(page: Page, query = '') {
  // BUG-T1-A: bản test mặc định ẩn Side/Daily nháp; các ca ở file này kiểm cả nhiệm vụ nháp nên bật lại bằng drafts=1.
  await page.goto(`/?play=1&drafts=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
}
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as GameState);
const step = (page: Page, opts: BotOpts) => page.evaluate((o) => window.__game!.botStep(o), opts);
/**
 * Bước minigame Trang 1–4 mở trò thật (N-11a/N-11b): bot không chơi ván mà chốt một lượt đạt qua `passMinigame()`
 * (GDD Trang 1 v0.4 §13 đã gỡ "Bỏ qua" ở màn luật). Trả true nếu có trò đang mở.
 */
const skipMinigame = (page: Page) => page.evaluate(() => {
  if (!document.querySelector('[data-testid="minigame"]')) return false;
  (window as unknown as { __tl?: string[] }).__tl?.push(`skip ${(window.__game!.state() as unknown as { step: string | null }).step}`);   // dòng thời gian của ca thoại minigame
  return window.__game!.passMinigame();
});

/** Cho bot chơi tới khi `until` đúng. Trả về nhật ký nhãn. */
async function drive(page: Page, opts: BotOpts, until: (label: string, s: GameState) => boolean, hooks: { each?: (label: string, s: GameState) => Promise<void> | void; maxMs?: number } = {}) {
  const log: string[] = [];
  const t0 = Date.now();
  for (;;) {
    const label = (await skipMinigame(page)) ? 'minigame-skip' : await step(page, opts);
    const s = await state(page);
    if (label !== 'wait' && label !== log[log.length - 1]) log.push(label);
    await hooks.each?.(label, s);
    if (until(label, s)) return log;
    if (Date.now() - t0 > (hooks.maxMs ?? 150_000)) throw new Error(`bot kẹt. Nhật ký: ${log.join(' → ')}\nTrạng thái: ${JSON.stringify(s)}`);
    await page.waitForTimeout(70);
  }
}

test.use({ actionTimeout: 20_000 });

test.describe('phần khung game', () => {
  test('bot chơi hết bản thử: mở đầu → các Ngày của bản thử → Album → điện thoại → màn kết; event đúng và không lọt tên', async ({ page }) => {
    test.setTimeout(480_000);
    const NAME = 'Bảo Ngọc';
    const errors = collectErrors(page);
    await researchAccount(page);                                          // event thô chỉ đi theo tài khoản nghiên cứu
    const batches = await captureCollect(page, EMULATOR);
    await page.setViewportSize({ width: 960, height: 540 });
    await openGame(page);

    const shot = new Set<string>();
    const snap = async (name: string) => { if (shot.has(name)) return; shot.add(name); await page.screenshot({ path: `${SHOTS}/${String(shot.size).padStart(2, '0')}-${name}.png` }); };
    const lines: string[] = [];
    // Dòng thời gian ghi NGAY TRONG TRANG (MutationObserver) để không sót câu nào dù bot chỉ đọc trạng thái sau mỗi nhịp:
    // `step <id>` khi bước đổi, `line <câu>` khi hộp thoại đổi chữ, `skip <id>` khi bot bấm "Bỏ qua" (skipMinigame).
    await page.evaluate(() => {
      const w = window as unknown as { __tl: string[] };
      w.__tl = [];
      let lastStep = '', lastLine = '', lastMg = '';
      new MutationObserver(() => {
        const step = (window.__game!.state() as unknown as { step: string | null }).step ?? '';
        if (step && step !== lastStep) { lastStep = step; w.__tl.push(`step ${step}`); }
        // trò mở ra lần đầu ở bước này → ghi mốc (bot có thể chốt trò ngay trong cùng nhịp nên không dựa vào hook skipMinigame)
        if (step && document.querySelector('[data-testid="minigame"]') && lastMg !== step) { lastMg = step; w.__tl.push(`skip ${step}`); }
        const t = document.querySelector('[data-testid="dialogue"] .text')?.textContent ?? '';
        if (t && t !== lastLine) w.__tl.push(`line ${t}`);
        lastLine = t;
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    let onScreen: string[] = [];
    const visible = (id: string) => onScreen.includes(id);

    const log = await drive(page, { name: NAME, gender: 'female' }, (label) => label === 'feedback', {
      each: async (_label, s) => {
        if (s.ui.dialogue && lines[lines.length - 1] !== s.ui.dialogue) lines.push(s.ui.dialogue);
        onScreen = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid]')].map((e) => e.dataset.testid ?? ''));
        if (visible('profile')) await snap('hub-nhap-ten');
        else if (visible('panel-box')) await snap(s.days['d.g06.01'] === 'completed' ? 'hub-hop-ky-vat-ngay-2' : 'hub-hop-ky-vat');
        else if (visible('photo-countdown')) await snap('ngay-anh-hen-gio');
        else if (visible('photo-preview')) await snap('ngay-anh-xem-truoc');
        else if (visible('day-end')) await snap(`ket-ngay-${Object.values(s.days).filter((x) => x === 'completed').length}`);
        else if (visible('notice')) await snap(`hub-thong-bao-${s.pde_done.length}`);
        else if (visible('draft')) await snap('dien-thoai-soan-tin');
        else if (visible('feedback')) await snap('man-ket-form');
        else if (s.mode === 'day' && s.ui.dialogue) await snap(`ngay-thoai-${s.day}`);
        else if (s.mode === 'day' && s.ui.prompt) await snap(`ngay-goi-y-${s.day}`);
      },
      maxMs: 400_000,
    });
    console.log('nhật ký bot:', log.join(' → '));

    // ---- tiến trình ----
    const s = await state(page);
    expect(s.days).toEqual(allDays('completed'));
    expect(Object.keys(s.artifacts)).toHaveLength(DAYS.length);          // mỗi Ngày đúng một kỷ vật dẫn vào
    expect(new Set(Object.values(s.artifacts))).toEqual(new Set(['on_shelf']));
    for (const d of DAYS) expect(['restored', 'enriched', 'complete'], `trang ${d}`).toContain(s.pages[`page.${d}`]);
    expect(s.quests['q_m1_ai_daily_01@d.g06.01']).toBe('completed');    // Daily (N-01: chỉ Trang 1 có daily_pool), khóa theo Ngày
    for (const q of ['q_m1_ai_side_01', 'q_m1_ai_side_03', 'q_m1_ai_side_02']) expect(s.quests[q], q).toBe('completed');   // Side làm xong mà không chặn Main
    expect(log).toContain('minigame-skip');                               // gặp trò thật (N-11a/N-11b) → bấm "Bỏ qua"
    expect(s.quests['q_hub_pd_03']).toBe('completed');
    expect(s.phone['thread.old_group']).toBe(1);                         // đã gửi 1 tin
    expect(s.public_demo_done).toBe(true);
    expect(s.gender).toBe('female');
    expect(s.name_length).toBe(Array.from(NAME).length);
    expect(log).toContain('story-tripod');
    expect(log).toContain('phone-send');

    // ---- hội thoại: tên có dấu + biến thể nam/nữ (F5) ----
    const all = lines.join('\n');
    expect(all).toContain(NAME);
    // B2: Châu nói với Đức → luôn "ông", kể cả Player nữ. Câu nằm trong `lines` của bước minigame s04 (lau bảng).
    // Chủ dự án chốt 24/11 + 25/11 (N-01b): `intro_lines` của bước minigame phát TRƯỚC trò, `lines` phát SAU khi chơi xong
    // (thắng, thua hay "Bỏ qua"); ba câu về ảnh tự sướng nằm ở bước s08, sau bước ảnh s07.
    expect(all, 'thoại của bước minigame (lines) phải được phát').toContain('Mới quen một bữa mà ông mày tao rồi hả?');
    const timeline = await page.evaluate(() => (window as unknown as { __tl: string[] }).__tl);
    const at = (entry: string, what: string) => { const i = timeline.indexOf(entry); expect(i, what).toBeGreaterThanOrEqual(0); return i; };
    // s04 (lau bảng, không có intro_lines): bấm "Bỏ qua" rồi mới nghe câu của Châu
    const skip04 = at('skip q_m1_main_01.s04', 'bot phải bấm "Bỏ qua" ở trò lau bảng (q_m1_main_01.s04)');
    expect(at('line Mới quen một bữa mà ông mày tao rồi hả?', 'câu s04 phải được phát'), 'thoại s04 phải hiện SAU khi bấm "Bỏ qua"').toBeGreaterThan(skip04);
    // s02 (mật lệnh): intro_lines TRƯỚC khi bấm "Bỏ qua"; câu của Đức & Châu (lines) SAU
    const skip02 = at('skip q_m1_main_01.s02', 'bot phải bấm "Bỏ qua" ở trò mật lệnh (q_m1_main_01.s02)');
    expect(at('line Êi, đọc đi, mật lệnh tuyệt mật á.', 'câu mở đầu s02 phải được phát'), 'intro_lines s02 phải hiện TRƯỚC khi bấm "Bỏ qua"').toBeLessThan(skip02);
    expect(at('line Hai bạn đang làm gì mà rì rào vậy?', 'câu giữa lines s02 phải được phát'), 'lines s02 phải hiện SAU khi bấm "Bỏ qua"').toBeGreaterThan(skip02);
    expect(at('line Đó, hai người giải thử đi.', 'câu kết s02 phải được phát'), 'lines s02 phải hiện SAU khi bấm "Bỏ qua"').toBeGreaterThan(skip02);
    // s06 (mì tôm): lời rủ mì TRƯỚC khi bấm "Bỏ qua"; "Quay ngược máy lại, tự sướng!" SAU
    const skip06 = at('skip q_m1_main_01.s06', 'bot phải bấm "Bỏ qua" ở trò mì tôm (q_m1_main_01.s06)');
    expect(at('line Từ từ, đợi mình với.', 'câu intro s06 phải được phát'), 'intro_lines s06 phải hiện TRƯỚC khi bấm "Bỏ qua"').toBeLessThan(skip06);
    expect(timeline.findIndex((t) => t.startsWith('line ') && t.includes('máy mình không có màn hình trước')), 'câu dẫn sang bước chụp (lines s06) phải hiện SAU khi bấm "Bỏ qua"').toBeGreaterThan(skip06);
    // s08: ba câu bàn về tấm tự sướng chỉ hiện SAU bước ảnh s07 (không còn nằm trước ảnh như bản N-01)
    const step07 = at('step q_m1_main_01.s07', 'bot phải tới bước ảnh s07');
    const step08 = at('step q_m1_main_01.s08', 'bot phải tới bước s08 (cảnh sau ảnh)');
    expect(step08, 's08 sau s07').toBeGreaterThan(step07);
    for (const l of ['Tui thấy giữ tấm này được nè. Nhìn ngố y chang ông đó Đức.', 'Mai mốt nhất định tụi mình phải chụp thêm nhiều tấm nữa nha.', 'Chốt! Sau này chụp đủ một bộ sưu tập luôn!']) {
      const i = at(`line ${l}`, `câu "${l}" phải được phát`);
      expect(i, `"${l}" phải hiện SAU bước ảnh s07 (trong s08)`).toBeGreaterThan(step08);
    }
    expect(all).toContain('Bà tiện đường qua cột cờ');                   // {g:Ông|Bà} khi Châu gọi Player (q_m1_ai_side_01), Player nữ
    expect(all).not.toContain('Ông tiện đường qua cột cờ');
    expect(all).not.toMatch(/\{player_name\}|\{g:/);
    // dòng có điều kiện (when + fallback): nội dung thật Trang 1–4 chưa dùng; cơ chế kiểm ở tests/unit/dialogue.test.ts

    // ---- Album trong phòng (F6) ----
    await expect(page.locator('[data-testid="feedback"]')).toHaveCount(0);   // bot đã bấm "Bỏ qua" ở form
    await page.evaluate(() => window.__game!.hubClick('itr.hub.notebook'));
    await expect(page.locator('[data-testid="panel-album"]')).toBeVisible();
    await expect(page.locator('[data-testid="album-progress"]')).toHaveCount(0);   // đầu bảng không còn "Album Kỷ Niệm (n/n trang)" (chủ dự án 11/12)
    // Bìa + Trang 1 (mở mặc định); sau đó lật sang các trang tiếp theo
    await expect(page.locator('.g-cover img')).toBeVisible();
    await expect(page.locator('[data-page="page.d.g06.01"] [data-testid="album-photo"]').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-page="page.d.g06.01"]')).toContainText('bắt đầu từ một mẩu giấy mật lệnh');
    await page.locator('[data-act="album-next"]').click();
    await expect(page.locator('[data-page="page.d.g07.01"] [data-testid="album-photo"]').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-page="page.d.g07.02"] [data-testid="album-photo"]').first()).toBeVisible({ timeout: 30_000 });
    await page.locator('[data-act="album-next"]').click();
    await expect(page.locator('[data-page="page.d.g07.03"] [data-testid="album-photo"]').first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/90-album.png` });
    await page.locator('[data-act="flip-page.d.g07.03"]').first().click();   // N-01: Trang 4 có 2 ảnh (nhóm s05 + cầu vồng s07)
    await expect(page.locator('[data-testid="photo-back"]').first()).toBeVisible();
    await page.locator('[data-act="close"]').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/91-hub-sau-2-ngay.png` });

    // ---- analytics (F8) ----
    await page.evaluate(() => window.__game!.flush());
    await page.waitForTimeout(300);
    const pageSteps = batches.flatMap(b => b.tally?.buckets.flatMap(bucket => bucket.steps) ?? []).filter(id => /^page[1-4]$/.test(id));
    expect(pageSteps).toEqual(['page1', 'page2', 'page3', 'page4']);
    const dropped = batches.flatMap((b) => validateBatch(b).dropped);
    expect(dropped).toEqual([]);                                          // server sẽ nhận hết, không bỏ event nào
    const events = batches.flatMap((b) => b.events);
    const names = events.map((e) => e.name);
    for (const n of ['game_load_started', 'game_ready', 'game_started', 'appearance_selected', 'artifact_opened', 'page_started', 'page_completed',
      'quest_started', 'quest_step_completed', 'quest_completed', 'choice_made', 'photo_attempt', 'photo_kept', 'zone_entered',
      'album_page_restored', 'album_viewed', 'photo_back_viewed', 'pd_quest_step', 'public_demo_completed', 'feedback_shown', 'feedback_skipped']) {
      expect(names, `thiếu event ${n}`).toContain(n);
    }
    // ảnh bộ ba Trang 1 (GDD v0.4 §10.2, thử thách hẹn giờ ≤ 3 tấm/lượt): bot chọn đúng dáng/biểu cảm + canh vùng → giữ một tấm.
    // (payload analytics giữ nguyên: all_in_frame = đủ mặt, player_in_zone = vùng canh, posed_in_time = đúng dáng)
    const groceryShots = events.filter((e) => e.name === 'photo_attempt' && e.props?.step_id === 'q_m1_main_01.s07');
    expect(groceryShots.length).toBeGreaterThanOrEqual(1);
    const groceryKept = events.filter((e) => e.name === 'photo_kept' && e.props?.step_id === 'q_m1_main_01.s07');
    expect(groceryKept).toHaveLength(1);
    if (!log.includes('photo-skip')) {                                    // giữ tấm đạt (không phải "Bỏ qua")
      expect(groceryKept[0].props?.all_in_frame, 'ảnh bộ ba: tấm giữ thiếu mặt trong khung').toBe(true);
      expect(groceryKept[0].props?.player_in_zone, 'ảnh bộ ba: tấm giữ lệch vùng canh').toBe(true);
    }
    expect(names.indexOf('public_demo_completed')).toBeLessThan(names.indexOf('feedback_shown'));   // ghi hoàn thành TRƯỚC form
    expect(names.filter((n) => n === 'public_demo_completed')).toHaveLength(1);
    for (const e of events.filter((x) => /^(quest_|memory_day_)/.test(x.name) || x.name === 'artifact_opened')) expect(typeof e.props?.is_replay, e.name).toBe('boolean');
    for (const e of events.filter((x) => x.name.startsWith('memory_day_'))) {
      expect(e.props?.milestone_id).toBe('m1');
      expect(String(e.props?.memory_day_id)).toMatch(/^d\.g0[67]\.\d\d$/);
      expect(String(e.props?.chapter_label)).toContain('Mốc');
    }
    expect(events.filter((e) => e.name === 'page_completed').map((e) => e.props?.page_id)).toEqual(DAYS);
    expect(events.find((e) => e.name === 'appearance_selected')?.props).toEqual({ gender: 'female' });
    const wire = JSON.stringify(batches);
    expect(wire).not.toContain(NAME);
    expect(wire).not.toContain('Bảo'); expect(wire).not.toContain('Ngọc');
    for (const t of ['Ván caro hồi lớp 8', 'cuốn sổ luật Căn cứ', 'được dời, không được hủy']) expect(wire).not.toContain(t);   // nội dung tin nhắn (3 câu mở lời, hub.ts)
    expect(wire).not.toContain('bắt đầu từ một mẩu giấy mật lệnh');       // nội dung ghi chú (frag.d.g06.01.02)
    expect(wire).not.toContain('chapter_id');
    for (const e of events) for (const k of Object.keys(e.props ?? {})) expect(FORBIDDEN_PROP_KEYS.has(k.toLowerCase()), `khóa cấm ${k}`).toBe(false);
    expect(new Set(events.map((e) => e.attempt_id))).toEqual(new Set([s.attempt_id]));
    expect(new Set(events.map((e) => e.visitor_id)).size).toBe(1);        // mã tạm của lần chơi, đứng yên suốt phiên
    expect(new Set(events.map((e) => e.session_id)).size).toBe(1);

    // ---- đường ống thật: /api/collect → Firestore Emulator (chỉ khi có emulator) ----
    if (EMULATOR) {
      const { getDb, COLLECTIONS } = await import('../../api/_lib/firestore');
      expect(batches.replies.every((r) => r.ok === true && (r.dropped ?? []).length === 0), JSON.stringify(batches.replies)).toBe(true);
      const stored: string[] = [];
      for (const b of batches) {
        const snap = await getDb().collection(COLLECTIONS.batches).doc(b.batch_id).get();
        expect(snap.exists, `lô ${b.batch_id} chưa có trong Firestore`).toBe(true);
        const doc = snap.data()!;
        expect(doc.environment).toBe('test');                              // server tự gắn
        expect(doc.release_stage).toBe('prototype');
        stored.push(...(doc.events as { name: string }[]).map((e) => e.name));
        const text = JSON.stringify(doc);
        expect(text).not.toContain(NAME);
        expect(text).not.toContain('Ván caro hồi lớp 8');
        expect(text).not.toMatch(/player_name|"email"|"ip"/);
      }
      expect(stored).toEqual(names);                                       // Firestore có đủ đúng những event trình duyệt đã gửi
      console.log(`Firestore Emulator: ${batches.length} lô, ${stored.length} event, đủ ${new Set(stored).size} loại`);
    }

    // tên chỉ nằm trong file lưu trên máy
    expect(await page.evaluate((k) => localStorage.getItem(k) ?? '', `htx.save.${SLOT}`)).toContain(NAME);   // tài khoản có ô lưu riêng
    writeFileSync(`${SHOTS}/events.json`, JSON.stringify(names, null, 1));
    expect(errors).toEqual([]);
  });

  test('tải lại trang giữa một bước → quay về đúng checkpoint (F2)', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    await captureCollect(page);
    await openGame(page);
    // tới giữa đoạn thoại của bước Main đầu tiên (bước chưa xong)
    await drive(page, { name: 'Lê Thị Út', gender: 'male', optional: false }, (_l, s) => s.day === 'd.g06.01' && s.step === 'q_m1_main_01.s01' && !!s.ui.dialogue);
    await page.reload();
    await page.waitForFunction(() => window.__game?.ready() === true, null, { timeout: 60_000 });
    let s = await state(page);
    expect(s).toMatchObject({ mode: 'day', day: 'd.g06.01', step: 'q_m1_main_01.s01', name_length: 9, gender: 'male' });
    expect(s.ui.dialogue).toBeNull();                                      // bước dở phải làm lại từ đầu bước, không tự chạy tiếp

    // làm xong bước 1 → checkpoint mới ở bước 2
    await drive(page, { optional: false }, (_l, x) => x.step === 'q_m1_main_01.s02' && !x.ui.dialogue);
    const before = await state(page);
    await page.reload();
    await page.waitForFunction(() => window.__game?.ready() === true, null, { timeout: 60_000 });
    s = await state(page);
    expect(s).toMatchObject({ mode: 'day', day: 'd.g06.01', step: 'q_m1_main_01.s02', attempt_id: before.attempt_id });
    expect(s.quests).toEqual(before.quests);
    expect(s.ui.objective).toContain('Giải mật lệnh của Đức');   // mục tiêu của q_m1_main_01.s02

    // chơi tiếp được tới hết Ngày và về phòng
    await drive(page, { optional: false }, (_l, x) => x.mode === 'hub' && x.days['d.g06.01'] === 'completed' && x.artifacts['art_m1_01'] === 'on_shelf');
    expect((await state(page)).quests['q_m1_ai_side_01']).toBe('missed'); // Side bỏ qua → missed, không chặn Main
    expect(errors).toEqual([]);
  });

  test('?day=&step= nhảy đúng bước; ?cast=B đổi bảng vai mà không sửa nội dung (F9)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await researchAccount(page);
    const batches = await captureCollect(page);
    await openGame(page, '&day=d.g07.03&step=q_m1_main_05.s03&cast=B&gender=female');
    await drive(page, {}, (_l, s) => s.mode === 'day');
    const s = await state(page);
    expect(s).toMatchObject({ day: 'd.g07.03', step: 'q_m1_main_05.s03', gender: 'female' });
    expect(s.days).toEqual(allDays('completed', { 'd.g07.03': 'in_progress' }));   // các Ngày trước coi như đã xong
    expect(s.artifacts['art_m1_01']).toBe('on_shelf');
    expect(s.cast).toEqual({ NPC_A: 'chr_ha', NPC_B: 'chr_quan', NPC_C: 'chr_duc', NPC_D: 'chr_chau' });
    await page.evaluate(() => window.__game!.teleportTo('NPC_A'));
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/80-nhay-buoc-cast-B.png` });
    // nhảy bước không được sinh event đo lường giả cho đoạn bị bỏ qua
    await page.evaluate(() => window.__game!.flush());
    const names = batches.flatMap((b) => b.events).map((e) => e.name);
    expect(names).not.toContain('page_completed');
    expect(names).not.toContain('quest_completed');
    expect(errors).toEqual([]);
  });

  for (const [label, ident] of [
    ['tài khoản không đồng ý nghiên cứu', { mode: 'account', slot: SLOT, research: false }],
    ['khách', { mode: 'guest' }],
  ] as const) test(`${label}: vẫn chơi được, chỉ gửi số đếm (events rỗng), không ghi ID xuống máy`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    const batches = await captureCollect(page);
    await playAs(page, ident);
    await openGame(page);
    await drive(page, { name: 'An', optional: false }, (_l, s) => s.day === 'd.g06.01' && s.step === 'q_m1_main_01.s02');
    await page.evaluate(() => window.__game!.flush());
    await page.waitForTimeout(300);
    expect(batches.length).toBeGreaterThan(0);                              // vẫn gửi số đếm
    for (const b of batches) {
      expect(b.events, 'không có event thô').toEqual([]);
      expect(b.tally, 'có số đếm').toBeDefined();
    }
    const stored = await page.evaluate(() => {
      const all: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; all[k] = localStorage.getItem(k) ?? ''; }
      return all;
    });
    expect(stored['htx.visitor_id']).toBeUndefined();
    expect(stored['htx.queue']).toBeUndefined();
    expect(Object.keys(stored).filter((k) => /^vku\.q/.test(k)), 'hàng đợi chỉ dành cho tài khoản nghiên cứu').toEqual([]);
    const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    const uuidKeys = Object.entries(stored).filter(([k, v]) => UUID.test(k) || UUID.test(v)).map(([k]) => k);
    expect(uuidKeys.filter((k) => !k.startsWith('htx.save')), 'ngoài file lưu (mã lượt chơi) không được có mã dạng UUID').toEqual([]);
    expect(errors).toEqual([]);
  });

  test('chuột và bàn phím thật: đứng cạnh Hộp Kỷ Vật, bấm chuột mở hộp và chọn mật lệnh, giữ W để đi, Esc mở menu', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await captureCollect(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await openGame(page);
    // qua lời dẫn + nhập tên, dừng khi tới bước "mở Hộp Kỷ Vật"
    await drive(page, { name: 'Tí', optional: false }, (_l, s) => s.mode === 'hub' && s.active.includes('q_hub_pd_01.s02') && !s.ui.dialogue && s.name_length > 0);
    // GDD Trang 1 v0.4 §3: đọc sổ đỏ trước (quest 1) thì mẩu giấy trong thùng mới phát sáng
    await page.evaluate(() => window.__game!.hubClick('itr.hub.notebook'));
    await drive(page, { name: 'Tí', optional: false }, (_l, s) => s.active.includes('q_hub_pd_04.s01') && !s.ui.panel && !s.ui.dialogue);
    // đứng cạnh hộp (đường đi tới hộp bằng phím W: tests/e2e/hub.spec.ts), rê chuột lên hộp → gợi ý, bấm → mở
    // (28/11, 5d07e15: thêm cuốn hồ sơ `itr.hub.book` ở (-2,85;-0,6), cách chỗ đứng ~1 m — hướng 0,75 rad thì nó vào góc nhìn 75° và gần hơn hộp
    //  nên gợi ý thành "Mở tập hồ sơ…". Quay về 0,3 rad như hub.spec: hộp lệch ~25°, cuốn hồ sơ lệch ~88° → ngoài góc nhìn.)
    await page.evaluate(() => window.__game!.hubTeleport(-1.9, -0.9, 0.3));
    await page.mouse.move(640, 700);                                          // rê chuột xuống → cúi nhìn hộp dưới chân
    await expect.poll(() => page.evaluate(() => window.__game!.hubPoint('itr.hub.memory_box'))).not.toBeNull();
    await expect(page.locator('[data-testid="prompt"]')).toContainText('Hộp Kỷ Vật');
    await page.screenshot({ path: `${SHOTS}/70-hub-re-chuot.png` });
    await page.mouse.click(640, 700);                                         // bấm chuột = tương tác với vật đang gợi ý
    await expect(page.locator('[data-testid="panel-box3d"]')).toBeVisible();
    await drive(page, {}, (_l, s) => !s.ui.dialogue && !(s.ui as { narrator?: unknown }).narrator); // câu "lục đồ" khi mở hộp (narrator + player)
    await expect.poll(() => page.evaluate(() => (window.__game!.hubView() as { boxBlend: number }).boxBlend)).toBe(1);
    const items = await page.evaluate(() => (window.__game!.hubView() as { items: { id: string; state: string; clickable: boolean }[] }).items);
    expect(items.find((i) => i.id === 'art_m1_01')).toMatchObject({ state: 'glow', clickable: true });
    expect(items.find((i) => i.id === 'art_m1_05')).toMatchObject({ state: 'dim', clickable: true });   // kỷ vật tương lai vẫn mờ (chưa vào được cảnh) nhưng bấm xem chú thích/độc thoại được (28/11, 27fd244; như hub.spec)
    await page.screenshot({ path: `${SHOTS}/71-hub-hop-ky-vat.png` });
    const art = await page.evaluate(() => window.__game!.hubPoint('art_m1_01'));
    await page.mouse.click(art!.x, art!.y);
    // B10 (N-08): mở thùng xong là độc thoại của Player, chờ Space — bấm Space qua hết thoại rồi mới chờ vào Ngày
    await expect.poll(async () => {
      const s = await state(page);
      const hasOverlay = await page.evaluate(() => !!document.querySelector('[data-testid="dialogue"], [data-testid="narrator-banner"], [data-testid="title-card"]'));
      if (hasOverlay) await page.keyboard.press('Space');
      return s.mode === 'day' && !hasOverlay && (await page.evaluate(() => window.__game!.ready()));
    }, { timeout: 60_000, intervals: [250] }).toBe(true);

    // Giữ W tới khi đi được hơn 0,5 m. Không chờ cứng 1,2 giây: ngay sau khi vào Trang, Chrome headless (vẽ bằng CPU)
    // khựng còn 1–3 khung/giây — đo được cả trên bản gốc d5531b2 — nên 1,2 giây có lúc chỉ đi được 0,3 m.
    const a = (await state(page)).player!;
    await page.keyboard.down('KeyW');
    await expect.poll(async () => { const b = (await state(page)).player!; return Math.hypot(b.x - a.x, b.z - a.z); }, { timeout: 10_000 }).toBeGreaterThan(0.5);
    await page.keyboard.up('KeyW');

    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="panel-menu"]')).toBeVisible();
    await expect(page.locator('[data-act="restart-day"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="panel-menu"]')).toHaveCount(0);
    await page.keyboard.press('KeyJ');
    await expect(page.locator('[data-testid="panel-journal"]')).toContainText('Xem bảng phân công trực nhật');   // Side q_m1_side_01
    await page.keyboard.press('KeyJ');

    // menu "Chơi lại Ngày từ đầu". N-01: sau s01 Trang 1 là chuỗi bước tự hiện (trò thật, thẻ chữ, ảnh) — menu game không mở được
    // giữa chừng — nên lấy tiến độ ở Side: xong bước 1 (nói chuyện với Châu) rồi chơi lại → Side về bước 1, Main ở s01
    await drive(page, {}, (_l, s) => s.active.includes('q_m1_ai_side_01.s02') && !s.ui.dialogue);
    // 29/11 (mở màn): s01 là cảnh mở đầu (Đức chạy tới, Châu) tự diễn xong ngay khi vào Ngày nên lúc Side bước 2 mở thì Main đã sang bước sau (B2: s01c/s02…);
    // chơi lại phải đưa Main về s01 (kiểm ở dưới).
    expect((await state(page)).step, 'Main đã đi qua s01').not.toBe('q_m1_main_01.s01');
    await page.keyboard.press('Escape');
    await page.locator('[data-act="restart-day"]').click();
    await expect.poll(async () => (await state(page)).active).not.toContain('q_m1_ai_side_01.s02');
    expect((await state(page)).step).toBe('q_m1_main_01.s01');
    expect((await state(page)).days['d.g06.01']).toBe('in_progress');

    // menu "Xóa tiến trình" (bấm 2 lần) → tiến trình mới, tên cũ không còn trong máy
    const attempt = (await state(page)).attempt_id;
    await page.keyboard.press('Escape');
    await page.locator('[data-act="wipe"]').click();
    await expect(page.locator('[data-act="wipe"]')).toContainText('Bấm lần nữa');
    await page.locator('[data-act="wipe"]').click();
    await page.waitForFunction((old) => { const g = window.__game; return !!g && (g.state() as { attempt_id: string }).attempt_id !== old; }, attempt, { timeout: 60_000 });
    const fresh = await state(page);
    expect(fresh.days).toEqual({});
    expect(fresh.name_length).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Hub → Ngày → Hub 3 vòng: không rò bộ nhớ rõ rệt (F3)', async ({ page }) => {
    test.setTimeout(600_000);
    const errors = collectErrors(page);
    await captureCollect(page);
    await openGame(page, '&day=d.g07.03&step=q_m1_main_05.s05');
    // swiftshader chỉ 2–4 fps nhưng bot vẫn tiến triển → cho hẳn 400 s thay vì 150 s mặc định
    await drive(page, { optional: false }, (_l, s) => s.mode === 'hub' && s.days['d.g07.03'] === 'completed' && Boolean(s.ui.feedback || s.ui.surveyPending), { maxMs: 400_000 });
    await page.locator('[data-act="feedback-dismiss"]').click();

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const measure = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      await page.waitForTimeout(250);
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576;
      const st = await page.evaluate(() => window.__game!.stats());
      return { heapMB: Math.round(heap * 10) / 10, geometries: st.geometries, textures: st.textures, drawCalls: st.drawCalls };
    };
    const hubIdle = () => page.waitForFunction(() => { const s = window.__game!.state() as { mode: string; flow: string }; return s.mode === 'hub' && s.flow === 'hub_idle' && window.__game!.ready(); }, null, { timeout: 60_000 });
    const rows: Record<string, unknown>[] = [{ at: 'hub (trước)', ...(await measure()) }];
    const arts = ['art_m1_01', 'art_m1_05', 'art_m1_01', 'art_m1_05'];
    for (let i = 0; i < arts.length; i++) {
      await hubIdle();
      await page.evaluate(() => window.__game!.hubClick('itr.hub.shelf'));          // chơi lại từ kệ
      await page.locator(`[data-act="open-${arts[i]}"]`).click();
      await page.waitForFunction(() => { const s = window.__game!.state() as { mode: string; replay: boolean }; return s.mode === 'day' && s.replay && window.__game!.ready(); }, null, { timeout: 60_000 });
      await page.waitForTimeout(500);
      const inDay = await measure();
      await page.keyboard.press('Escape');
      await page.locator('[data-act="leave-day"]').click();
      await hubIdle();
      await page.waitForTimeout(300);
      rows.push({ at: `vòng ${i + 1}: trong Ngày`, ...inDay }, { at: `vòng ${i + 1}: về Hub`, ...(await measure()) });
    }
    console.table(rows);
    writeFileSync(`${SHOTS}/memory.json`, JSON.stringify(rows, null, 1));
    const hubRows = rows.filter((r) => String(r.at).includes('về Hub')) as { heapMB: number; geometries: number; textures: number }[];
    // vòng 1 còn "làm nóng" (cache vật liệu, mã JIT); so vòng 2 với vòng cuối
    expect(hubRows[3].geometries).toBeLessThanOrEqual(hubRows[1].geometries);
    expect(hubRows[3].textures).toBeLessThanOrEqual(hubRows[1].textures);
    expect(hubRows[3].heapMB - hubRows[1].heapMB).toBeLessThan(6);
    // chơi lại không đổi câu chuyện
    const s = await state(page);
    expect(s.days).toEqual(allDays('completed'));
    expect(errors).toEqual([]);
  });
});

test('A-01: đóng Menu tại rãnh nước hoàn thành đúng một bước goto', async ({ page }) => {
  await researchAccount(page);
  const batches = await captureCollect(page);
  await openGame(page, '&day=d.g07.03&step=q_m1_main_05.s01');
  await expect.poll(async () => (await state(page)).mode).toBe('day');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('panel-menu')).toBeVisible();
  expect(await page.evaluate(() => window.__game!.teleportTo('itr.thcs.gutter'))).toBe(true);
  // Để proximity quan sát vị trí này ít nhất một khung hình khi Menu còn khóa.
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  expect((await state(page)).active).not.toContain('q_m1_ai_side_02.s02');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state(page)).active).toContain('q_m1_ai_side_02.s02');
  await page.evaluate(() => window.__game!.flush());
  const completions = batches.flatMap(b => b.events).filter(e =>
    e.name === 'quest_step_completed' && e.props?.step_id === 'q_m1_ai_side_02.s01');
  expect(completions).toHaveLength(1);
});
