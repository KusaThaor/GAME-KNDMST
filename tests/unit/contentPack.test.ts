/**
 * Kiểm gói nội dung THẬT trong repo — chạy trong mọi lần `npm test`.
 * Nội dung sai ID/tham chiếu → test này đỏ và in đúng ID bị sai.
 */
import { describe, expect, it } from 'vitest';
import { CONTENT, contentConfig, filterPackForRelease } from '../../src/content/pack';
import { ACTIVE_CAST, CAST_TABLES } from '../../src/content/cast';
import { RELEASES } from '../../src/content/release';
import { formatReport, validateContent } from '../../src/content/validate';
import { indexContent } from '../../src/content/indexContent';
import { PHOTO_CONFIG, photoQuality } from '../../src/config/photo';

describe('gói nội dung trong repo', () => {
  it('hợp lệ ở môi trường test', () => {
    const r = validateContent(CONTENT, contentConfig('test'));
    expect(formatReport({ errors: r.errors, warnings: [] })).toBe('');
  });
  it('hợp lệ ở production (nội dung giả không được lọt vào)', () => {
    // Từ N-22a production có 4 Trang; Side/Daily AI bị tắt bởi filterPackForRelease (kiểm chi tiết ở releaseProduction.test.ts).
    const r = validateContent(filterPackForRelease(CONTENT, 'production'), contentConfig('production'));
    expect(formatReport({ errors: r.errors, warnings: [] })).toBe('');
    expect(RELEASES.production.memory_day_ids).toHaveLength(4);
  });
  it('mọi bảng vai (D-01) đều chạy được với cùng nội dung', () => {
    expect(Object.keys(CAST_TABLES)).toContain(ACTIVE_CAST);
    for (const name of Object.keys(CAST_TABLES)) {
      const r = validateContent(CONTENT, contentConfig('test', name));
      expect(`${name}: ${formatReport({ errors: r.errors, warnings: [] })}`).toBe(`${name}: `);
      expect(new Set(Object.values(CAST_TABLES[name])).size).toBe(4);
    }
  });
  it('có đủ 4 Ngày Mốc 1 (d.g06.01 -> d.g07.03) với các kỷ vật tương ứng', () => {
    const idx = indexContent(CONTENT, contentConfig('test'));
    expect(idx.releaseDays.map((d) => d.id)).toEqual(['d.g06.01', 'd.g07.01', 'd.g07.02', 'd.g07.03']);
    expect(idx.artifactOfDay('d.g06.01')?.id).toBe('art_m1_01');
    expect(idx.artifactOfDay('d.g07.01')?.id).toBe('art_m1_02');
    expect(idx.artifactOfDay('d.g07.02')?.id).toBe('art_m1_03');
    expect(idx.artifactOfDay('d.g07.03')?.id).toBe('art_m1_05');
    const d1 = idx.days.get('d.g06.01')!;
    expect(idx.quests.get(d1.main_chain[0])!.steps).toHaveLength(17);   // GDD v0.4 + trang 16-17: 17 bước (s01, s01a–c, s02, s02b, s03a, s03, s03b, s03c, s04–s08)
    expect(d1.side_quests).toEqual(['q_m1_ai_side_01']);
    expect(d1.daily_pool).toEqual(['q_m1_ai_daily_01']);

    const d2 = idx.days.get('d.g07.01')!;
    const d2Steps = idx.quests.get(d2.main_chain[0])!.steps;
    expect(d2Steps[0].title_card).toMatchObject({ id: 'tc_p2_c1', title: 'Lớp 7. Một chiều mưa.', subtitle: 'Giờ ra chơi, mưa đổ ào xuống sân.', duration_ms: 3000, backdrop: 'assets/backdrops/corridor_rain.jpg' });
    expect(d2Steps.map((s) => s.kind)).toEqual([
      'cutscene', 'talk', 'talk', 'choice', 'talk', 'minigame', 'photo', 'minigame', 'cutscene', 'cutscene',
    ]);
    expect(d2Steps[3]).toMatchObject({ options: [{ id: 'draw' }, { id: 'fold' }] });
    expect(d2Steps[4]).toMatchObject({ with: 'NPC_D' });

    const introductions = d2Steps[3];
    if (introductions.kind !== 'choice') throw new Error('Thiếu lựa chọn làm quen Trang 2');
    for (const option of introductions.options) {
      expect(option.lines).toEqual(expect.arrayContaining([
        expect.objectContaining({ speaker: 'NPC_C', text: 'Mình tên là Hạ.' }),
        expect.objectContaining({ speaker: 'NPC_B', text: 'Còn tui là Châu. Hai người tên gì?' }),
        expect.objectContaining({ speaker: 'NPC_D', text: expect.stringContaining('Còn tớ là Quân.') }),
      ]));
      expect(option.lines?.filter((line) => line.speaker === 'NPC_D').map((line) => line.text).join(' ')).not.toMatch(/(?<![\p{L}\p{M}])(?:tôi|tui|ông)(?![\p{L}\p{M}])/u);
    }
    expect(d2Steps[5]).toMatchObject({
      lines: expect.arrayContaining([
        { speaker: 'NPC_A', text: 'Nỗi buồn của tớ là sợ không có đối thủ vừa tầm.' },
        { speaker: 'player', text: 'Từ từ, cho mình chụp tấm ảnh thuyền giấy trước đi.' },
      ]),
    });
    expect(d2Steps[6]).toMatchObject({ require_paper_boats: true, album_entry_id: 'alb.d.g07.01.01' });
    expect(d2.side_quests).toEqual(['q_m1_ai_side_03']);
    expect(d2.daily_pool).toHaveLength(0);

    const d3 = idx.days.get('d.g07.02')!;
    expect(idx.quests.get(d3.main_chain[0])!.steps).toHaveLength(16);
    expect(d3.side_quests).toHaveLength(0);
    expect(d3.daily_pool).toHaveLength(0);

    const d4 = idx.days.get('d.g07.03')!;
    const steps = idx.quests.get(d4.main_chain[0])!.steps;
    expect(steps.map(s => s.kind)).toEqual(['talk','talk','choice','photo','cutscene','goto','talk','cutscene','interact','photo','cutscene']);
    expect(steps[6].stage).toContainEqual({ cue: 'pause', at: 'end', duration_ms: 10000 });
    expect(d4.weather_by_step?.[steps[6].id]).toBe('summer_shower');
    expect(d4.weather_by_step?.[steps[7].id]).toBe('after_rain_rainbow');
    expect(d4.side_quests).toEqual(['q_m1_ai_side_02']);
    expect(d4.daily_pool).toHaveLength(0);

    const photos = idx.quests.get('q_m1_main_05')!.steps.filter((s) => s.kind === 'photo');
    expect(photos).toHaveLength(2);
    expect(photos[0]).toMatchObject({ mode: 'timer', album_entry_id: 'alb.d.g07.03.01' });
    expect(photos[0] && photos[0].kind === 'photo' && photos[0].subjects).toHaveLength(5);
    expect(photos[1]).toMatchObject({ mode: 'timer', album_entry_id: 'alb.d.g07.03.cover' });
    expect(photos[1] && photos[1].kind === 'photo' && photos[1].subjects).toHaveLength(5);
  });
  it('thoại bước minigame tách trước/sau trò (N-01b): intro_lines phát trước, lines phát sau; ba câu về ảnh tự sướng ở s08 sau ảnh s07', () => {
    const idx = indexContent(CONTENT, contentConfig('test'));
    const text = (ls?: { text: string }[]) => (ls ?? []).map((l) => l.text);
    const mg = (qid: string, sid: string) => {
      const s = idx.quests.get(qid)!.steps.find((x) => x.id === sid)!;
      if (s.kind !== 'minigame') throw new Error(`${sid} không phải minigame`);
      return s;
    };
    // GDD Trang 1 v0.4 §7–§10: thoại nguyên văn đã duyệt
    const cipher = mg('q_m1_main_01', 'q_m1_main_01.s02');
    expect(cipher.params).toEqual({ phrase: 'duc' });
    expect(text(cipher.intro_lines)).toEqual(['Êi, đọc đi, mật lệnh tuyệt mật á.', 'Tớ nghĩ mãi mới ra.', 'Chỉ có người thông minh mới giải được thôi.']);
    expect(text(cipher.lines)).toHaveLength(10);
    expect(text(cipher.lines)[9]).toBe('Đó, hai người giải thử đi.');
    expect((cipher.lines ?? [])[2].label).toBe('Bạn học bàn trên');
    expect((cipher.lines ?? [])[7].label).toBeUndefined();   // đổi thành Minh Châu sau câu tự giới thiệu
    const cipher2 = mg('q_m1_main_01', 'q_m1_main_01.s02b');
    expect(cipher2.params).toEqual({ phrase: 'chau' });
    expect(text(cipher2.lines)).toHaveLength(11);
    const footbag = mg('q_m1_main_01', 'q_m1_main_01.s03');
    expect(text(footbag.intro_lines)).toHaveLength(3);
    expect(text(footbag.lines)).toHaveLength(5);
    const wipe = mg('q_m1_main_01', 'q_m1_main_01.s04');
    expect(wipe.intro_lines).toBeUndefined();
    expect(text(wipe.lines)).toHaveLength(10);
    const noodle = mg('q_m1_main_01', 'q_m1_main_01.s06');
    expect(text(noodle.intro_lines)).toEqual(['Từ từ đợi mình với', '{player_name}, {g:ông|bà} lẹ lên. Tí nổ tính ăn một mình nè', 'Đợi xíu, để tạ lỗi thì đưa mì đây tui bóp cho!']);
    expect(text(noodle.lines)).toHaveLength(7);
    const steps = idx.quests.get('q_m1_main_01')!.steps;
    expect(steps.map((s) => s.id)).toEqual(['s01', 's01a', 's01b', 's01c', 's02', 's02b', 's03a', 's03', 's03b', 's03c', 's04', 's05', 's06', 's07', 's08', 's08a', 's08b'].map((n) => `q_m1_main_01.${n}`));
    expect(steps.map((s) => s.kind)).toEqual(['talk', 'setFlag', 'follow', 'goto', 'minigame', 'minigame', 'goto', 'minigame', 'late_return', 'talk', 'minigame', 'goto', 'minigame', 'photo', 'cutscene', 'choice', 'cutscene']);
    const after = steps[14];
    expect(after.kind).toBe('cutscene');
    expect(after.kind === 'cutscene' && text(after.lines)).toEqual([
      'Tự nhiên nhìn tao thấy xấu quá! Hay chụp lại lần nữa đi',
      'Ai biểu ông nhoi quá làm chi',
      '{player_name} ơi, tui thấy giữ tấm này được nè. Kệ Tí nổ đi',
      'Hai người vậy mà không để ý tao',
    ]);
    const keep = steps[15];
    expect(keep.kind === 'choice' && keep.options.map((o) => [o.text, text(o.lines)])).toEqual([
      ['Ừ, kệ cậu', ['Lần sau không rủ hai người đi ăn nữa', 'Thì thôi', 'Được rồi về nhà thôi, trễ giờ rồi!']],
      ['Được rồi, lần sau chụp đẹp hơn.', ['Phải vậy chứ', 'Ông chỉ đợi có vậy', 'Được rồi về nhà thôi, trễ giờ rồi!']],
    ]);
    const end = steps[16];
    expect(end.kind === 'cutscene' && text(end.lines)).toEqual([
      'Mai mốt nhất định tụi mình phải chụp thêm nhiều tấm nữa nha.',
      'Chốt! Sau này chụp đủ một bộ sưu tập luôn!',
    ]);
    const rules = mg('q_m1_main_03', 'q_m1_main_03.s05');
    const base = idx.quests.get('q_m1_main_03')!.steps;
    const step = (suffix: string) => base.find((s) => s.id === `q_m1_main_03.${suffix}`);
    expect(step('s01')).toMatchObject({ kind: 'talk', with: 'NPC_D' });
    expect(step('s08')).toMatchObject({ kind: 'talk', with: 'NPC_B', playerGuide: { actor: 'NPC_D' }, followers: ['NPC_C'] });
    expect(step('s09')).toMatchObject({ kind: 'talk', with: 'NPC_A', playerGuide: { actor: 'NPC_D' }, followers: ['NPC_C', 'NPC_B'] });
    expect(step('s10')).toMatchObject({ kind: 'choice', options: [{ id: 'ask_where' }, { id: 'ask_how' }] });
    const ruleReply = step('s13');
    expect(ruleReply?.kind === 'choice' && text(ruleReply.options[0].lines)).toEqual([
      '...Ai tới trước thì dọn chỗ ngồi.',
      'Và ở căn cứ, mọi người không được cãi nhau nha.',
      'Điều 5: Chụp ảnh phải có đủ người.',
    ]);
    expect(step('s07')).toMatchObject({ require_base_sign: true, album_entry_id: 'alb.d.g07.02.01' });
    expect(step('s14')).toMatchObject({ kind: 'choice', options: [
      { id: 'o_an_quan' }, { id: 'shuttlecock', text: 'Đá cầu chung với Quân và Đức.' }, { id: 'photo' },
    ] });
    expect(text(rules.lines)).toEqual([
      'Chốt! Sổ luật viết xong rồi, ai vô Căn cứ cũng phải tuân thủ!',
      'Ông nói như có cả trăm người muốn vô vậy.',
      'Biết đâu sau này tụi mình nổi tiếng thiệt!',
    ]);
    const total = (q: string) => idx.quests.get(q)!.steps.reduce((n, s) => n + (s.kind === 'minigame' ? (s.intro_lines?.length ?? 0) + (s.lines?.length ?? 0) : s.kind === 'cutscene' && /\.s08b?$/.test(s.id) ? s.lines.length : 0), 0);
    expect(total('q_m1_main_01')).toBe(58);
    expect(total('q_m1_main_03')).toBe(8);
  });
  it('kỷ vật Mốc 1 sáng lần lượt: món của Trang N chỉ sáng khi xong đúng Trang N-1 (Hộp Kỷ Vật, hub 2026)', () => {
    const idx = indexContent(CONTENT, contentConfig('test'));
    const days = idx.releaseDays.map((d) => d.id);
    expect(idx.artifactOfDay(days[0])?.appear_when).toEqual({ quest: idx.pack.hub.intro_quest_id });
    for (let i = 1; i < days.length; i++) expect(idx.artifactOfDay(days[i])?.appear_when, days[i]).toEqual({ day: days[i - 1] });
  });
  it('kỷ vật Mốc 1 sáng lần lượt: món của Trang N chỉ sáng khi xong đúng Trang N-1 (Hộp Kỷ Vật, hub 2026)', () => {
    const idx = indexContent(CONTENT, contentConfig('test'));
    const days = idx.releaseDays.map((d) => d.id);
    expect(idx.artifactOfDay(days[0])?.appear_when).toEqual({ quest: idx.pack.hub.intro_quest_id });
    for (let i = 1; i < days.length; i++) expect(idx.artifactOfDay(days[i])?.appear_when, days[i]).toEqual({ day: days[i - 1] });
  });
  it('nội dung kịch bản Mốc 1 chuẩn hóa vai diễn và quyền sở hữu', () => {
    for (const q of CONTENT.quests) {
      expect(['HUMAN_CANON', 'HUMAN_DRAFT', 'AI_ASSISTED', 'AI_PROPOSED']).toContain(q.ownership_label);
    }
  });
  it('nội dung chỉ dùng vai NPC_A…D, không gọi thẳng chr_* (chờ D-01)', () => {
    const json = JSON.stringify({ q: CONTENT.quests, d: CONTENT.days, h: CONTENT.hub, p: CONTENT.pdes });
    expect(json).not.toMatch(/chr_(duc|quan|chau|ha)/);
  });
});

describe('chất lượng ảnh (D-12, cấu hình)', () => {
  it('luôn tính 3 tiêu chí; hiển thị theo cờ marks/score', () => {
    const q = photoQuality({ all_in_frame: true, player_in_zone: false, posed_in_time: true }, PHOTO_CONFIG);
    expect(q.marks).toEqual([true, false, true]);
    expect(q.score).toBe(PHOTO_CONFIG.score_weights.all_in_frame + PHOTO_CONFIG.score_weights.posed_in_time);
    expect(q.display).toBe(PHOTO_CONFIG.quality_display);
    expect(photoQuality({ all_in_frame: true, player_in_zone: true, posed_in_time: true }, { ...PHOTO_CONFIG, quality_display: 'score' })).toMatchObject({ score: 100, display: 'score' });
  });
});
