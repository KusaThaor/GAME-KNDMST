/**
 * Phase 4 (P0): không còn gợi ý phím trên cảm ứng — laptop GIỮ NGUYÊN từng chữ.
 * Mỗi chuỗi đã thay có chuỗi CŨ NGUYÊN VĂN (lấy từ HEAD trước khi sửa) dán ở đây: bản bàn phím phải === chuỗi cũ,
 * bản cảm ứng không được khớp regex nhắc phím và không còn sót `{act:`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { HUB_BOX_HINTS } from '../../src/config/hubRoom';
import { MEMORY_RECALL_ORDER } from '../../src/config/memoryRecall';
import { HUB_CONFIG } from '../../src/config/hub';
import { ACT_TOKENS, formatText, setTextDevice } from '../../src/systems/dialogue';
import { getMinigame } from '../../src/game/minigames/registry';
import { renderedLength } from '../../src/content/validate';
import * as hubContent from '../../src/content/hub';

const KEY_HINT = /\b(WASD|Shift|Space|Esc|Enter)\b|phím|nhấn E|bấm E|\[E\]|chuột|bàn phím/i;
const P = { player_name: 'Tí', gender: 'male' as const };
const kb = (t: string) => formatText(t, { ...P, device: 'keyboard' });
const touch = (t: string) => formatText(t, { ...P, device: 'touch' });

afterEach(() => setTextDevice('keyboard'));

describe('token {act:...}', () => {
  it('bản bàn phím = chữ cũ; bản cảm ứng không nhắc phím', () => {
    expect(ACT_TOKENS.interact.keyboard).toBe('nhấn E');
    expect(ACT_TOKENS.interact_bam.keyboard).toBe('bấm E');
    expect(ACT_TOKENS.close.keyboard).toBe('Esc');
    expect(ACT_TOKENS.photo.keyboard).toBe('phím C');
    expect(ACT_TOKENS.hover.keyboard).toBe('rê chuột');
    expect(touch('{act:interact}')).toBe('chạm nút ✋');
    expect(touch('{act:close}')).toBe('nút Đóng');
    expect(touch('{act:photo}')).toBe('nút Chụp');
    for (const [k, v] of Object.entries(ACT_TOKENS)) expect(v.touch, k).not.toMatch(KEY_HINT);
  });
  it('không truyền device thì theo thiết bị hiện tại (đổi giữa chừng đổi theo)', () => {
    const t = (): string => formatText('{act:interact}', P);
    expect(t()).toBe('nhấn E');
    setTextDevice('touch');
    expect(t()).toBe('chạm nút ✋');
    setTextDevice('keyboard');
    expect(t()).toBe('nhấn E');
  });
  it('token lạ giữ nguyên (để validator/test bắt được)', () => {
    expect(kb('{act:khong_co}')).toBe('{act:khong_co}');
  });
  it('renderedLength tính theo bản dài nhất', () => {
    expect(renderedLength('a {act:interact}')).toBe('a chạm nút ✋'.length);
  });
});

describe('chuỗi đã thay: laptop y nguyên, cảm ứng sạch', () => {
  const cases: { name: string; raw: string; old: string }[] = [
    { name: 'hub.ts mục tiêu sổ đỏ', raw: JSON.stringify(hubContent).match(/Lại bàn học xem cuốn sổ cũ ·[^"]*/)![0], old: 'Lại bàn học xem cuốn sổ cũ · nhấn E khi tới gần sổ đỏ có kim cương vàng' },
    { name: 'hub.ts mục tiêu mở thùng', raw: JSON.stringify(hubContent).match(/Tìm kỷ vật của nhóm trong thùng carton cũ ·[^"]*/)![0], old: 'Tìm kỷ vật của nhóm trong thùng carton cũ · nhấn E để mở thùng' },
    { name: 'hubRoom view', raw: HUB_BOX_HINTS.view, old: 'Mẩu giấy chưa sáng — hãy xem cuốn sổ đỏ trên bàn học trước. Giờ cứ xem thử các món trong thùng · Esc để đóng hộp' },
    { name: 'hubRoom first', raw: HUB_BOX_HINTS.first, old: 'Bấm vào mẩu giấy gấp tư đang sáng · hoặc rê chuột khám phá các đồ vật trong thùng' },
    { name: 'hubRoom normal', raw: HUB_BOX_HINTS.normal, old: 'Bấm vào một món để xem · món đang sáng sẽ đưa bạn về quá khứ · Esc để đóng hộp' },
    ...[
      'Tìm lại quả cầu mắc cạnh bụi cây ở sân trường (bấm E)',
      'Ra cuối rãnh nước tìm lại chiếc thuyền giấy (bấm E)',
      'Chạm vào chiếc bàn gỗ cũ ở Căn cứ (bấm E)',
      'Nhìn lại tường ảnh trong Căn cứ (bấm E)',
    ].map((old, i) => ({ name: `memoryRecall ${i + 1}`, raw: MEMORY_RECALL_ORDER[i].blurHint, old })),
  ];
  for (const c of cases) {
    it(c.name, () => {
      expect(kb(c.raw)).toBe(c.old);
      const t = touch(c.raw);
      expect(t).not.toContain('{act:');
      expect(t).not.toMatch(KEY_HINT);
    });
  }
  it('HUB_CONFIG vẫn nạp được (không vỡ import)', () => { expect(HUB_CONFIG).toBeTruthy(); });
});

describe('minigame: luật bàn phím giữ nguyên, bản cảm ứng chỉ chạm/kéo', () => {
  const OLD: Record<string, string[]> = {
    mg_lineup: ['Kéo năm người vào năm chỗ đứng trong khung ảnh.', 'Không để ai bị che: người hàng trước không được cao hơn người đứng ngay sau lưng.', 'Bàn phím: ←/→ chọn người, phím 1–5 đặt vào chỗ có số đó.'],
    mg_rules: ['Cả nhóm nói từng điều theo lượt; sổ đã ghi nửa đầu.', 'Chọn mảnh câu ghép đúng nửa sau của điều đang ghi. Đủ 5 điều là xong.', 'Bàn phím: ←/→ chọn mảnh, Enter ghép (hoặc phím 1–5).'],
    mg_base_build: ['Kéo bàn và thùng giấy vào đúng chỗ đánh dấu dưới mái che.', 'Đặt đủ 6 món là xong.', 'Bàn phím: ←/→ chọn món, phím 1–6 đặt vào chỗ có số đó.'],
    // GDD Trang 1 v0.4 §7.1: trò viết lại (ô chữ tiếng Việt + đồng hồ) nên luật đổi theo
    mg_cipher: ['Đọc mật lệnh rồi điền đáp án vào các ô, mỗi ô là một chữ.', 'Gõ phím hoặc bấm chữ bên dưới — gõ không dấu, ô tự hiện đúng dấu. Backspace để xóa.', 'Đồng hồ chạy khi bắt đầu; hết giờ là thua và được chơi lại.'],
    mg_boat: ['Chọn kiểu gấp, rồi giữ chuột (hoặc Space) cho thanh lực chạy; thả lúc kim ở vùng xanh.', 'Lái bằng A/D, ←/→ hoặc giữ chuột kéo trái/phải để tránh rác và xoáy nước.', 'Đụng rác 3 lần là thuyền lật. Về đích không lật là thắng.'],
    mg_wipe_board: ['Giữ chuột trái và di chuột để lau bảng (bàn phím: giữ Space, di bằng phím mũi tên).', 'Lau sạch 90% bảng là xong.', 'Xong trong 10 giây: 3 sao · trong 16 giây: 2 sao.'],
    mg_footbag: ['Quả cầu bay tới, vòng quanh điểm rơi thu nhỏ dần.', 'Bấm Space hoặc click khi vòng trùng vòng đích.', 'Chuyền 10 lượt liên tiếp là thắng; hụt 3 lần là thua.'],
    mg_fold_boat: ['Vuốt dọc theo đường nét đứt (hoặc bấm Space/Enter) để gấp tờ giấy thành chiếc thuyền.', 'Chọn một câu để ghi lên buồm, rồi giữ chuột kéo tô theo nét chữ mờ trên cánh buồm (hoặc giữ Space).', 'Không có thua — tô rõ câu đã chọn lên buồm là thuyền sẵn sàng xuống nước.'],
    mg_noodle: ['Giữ chuột trên gói mì và lắc qua lại tới khi thanh Vụn đầy.', 'Kéo gói gia vị thả vào bịch, rồi giữ chuột lắc bịch tới khi thanh Đều vị đầy.', 'Bàn phím: giữ Space, bấm ←/→ để lắc; Enter thả gia vị. Xong trong 6 giây: 3 sao.'],
  };
  for (const [id, old] of Object.entries(OLD)) {
    it(id, () => {
      const g = getMinigame(id);
      expect(g.rules.lines).toEqual(old);                                        // laptop: nguyên văn
      const tl = g.rules.touch_lines;
      expect(tl, 'thiếu touch_lines').toBeDefined();
      expect(tl!.length).toBeGreaterThan(0);
      expect(tl!.length).toBeLessThanOrEqual(3);
      for (const l of tl!) expect(l, l).not.toMatch(KEY_HINT);
    });
  }
});

describe('mọi {act:...} trong nguồn nội dung đều là token đã khai', () => {
  it('quét src/content, src/config, src/game, src/ui', () => {
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) for (const m of readFileSync(p, 'utf8').matchAll(/\{act:([a-z_]+)\}/g)) found.push(`${p}:${m[1]}`);
      }
    };
    for (const d of ['src/content', 'src/config', 'src/game', 'src/ui']) walk(d);
    expect(found.length).toBeGreaterThan(0);
    for (const f of found) expect(Object.keys(ACT_TOKENS), f).toContain(f.split(':').pop());
  });
});
