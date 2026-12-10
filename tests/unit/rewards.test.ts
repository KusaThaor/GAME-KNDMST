import { describe, expect, it } from 'vitest';
import { migrate, newSave, type SaveState } from '../../src/core/save';
import {
  FAILS_TO_SKIP, RUN_REWARD_COIN, beginDayPlay, canSkip, failCount, grantRun, nextVaultRunKey,
  settleStoryRound, settleVaultRound, skipStoryRound, stepKey, storyRunKey,
} from '../../src/systems/rewards';

const DAY = 'd.g06.01';
const STEP = 'q_m1_main_01.s02';
const reload = (save: SaveState) => migrate(JSON.parse(JSON.stringify(save)));
const withWallet = (coin = 450, stamp = 50) => { const s = newSave('t'); s.wallet = { coin, stamp }; return s; };

describe('grantRun — cộng đúng một lần cho mỗi lượt', () => {
  it('ca 16: ví 450 → +50 = 500; gọi lặp không cộng; tải lại vẫn 500, Tem giữ nguyên', () => {
    let save = withWallet();
    beginDayPlay(save, DAY);
    const key = storyRunKey(save, DAY, STEP);
    expect(grantRun(save, key)).toBe(RUN_REWARD_COIN);
    expect(grantRun(save, key)).toBe(0);
    expect(save.wallet).toEqual({ coin: 500, stamp: 50 });
    save = reload(save);
    expect(save.wallet).toEqual({ coin: 500, stamp: 50 });
    expect(grantRun(save, storyRunKey(save, DAY, STEP))).toBe(0);   // mở lại màn kết quả / callback sau tải lại
    expect(save.wallet?.coin).toBe(500);
  });

  it('chơi lại Trang không thưởng lại bước cốt truyện đã nhận; hai mật lệnh là hai khóa độc lập', () => {
    const save = withWallet(0);
    beginDayPlay(save, DAY);
    expect(storyRunKey(save, DAY, 'a')).not.toBe(storyRunKey(save, DAY, 'b'));
    grantRun(save, storyRunKey(save, DAY, 'a'));
    grantRun(save, storyRunKey(save, DAY, 'b'));
    expect(save.wallet?.coin).toBe(100);
    beginDayPlay(save, DAY);                                             // chơi lại Trang: chỉ thưởng một lần mỗi bước
    expect(grantRun(save, storyRunKey(save, DAY, 'a'))).toBe(0);
    expect(save.wallet?.coin).toBe(100);
  });

  it('save cũ chưa có ví/mg_runs: giữ số dư mặc định và bắt đầu nhận từ lượt sau', () => {
    const save = newSave('old');
    delete (save as Partial<SaveState>).wallet;
    delete (save as Partial<SaveState>).mg_runs;
    const before = grantRun(save, 'story:x#0');
    expect(before).toBe(50);
    expect(save.mg_runs?.rewarded['story:x#0']).toBe(1);
  });
});

describe('settleStoryRound — đạt, thua, bỏ qua (GDD §13)', () => {
  it('thua 2 lần, tải lại, thua lần 3 mới mở Bỏ qua; thua/bỏ qua 0 xu và xóa đếm (ca 21)', () => {
    let save = withWallet();
    beginDayPlay(save, DAY);
    expect(settleStoryRound(save, DAY, STEP, 'lose')).toEqual({ coin: 0, passed: false, fails: 1, canSkip: false });
    expect(settleStoryRound(save, DAY, STEP, 'lose')).toMatchObject({ fails: 2, canSkip: false });
    expect(skipStoryRound(save, DAY, STEP)).toBe(false);               // chưa đủ thua: không bỏ qua được
    save = reload(save);
    expect(failCount(save, stepKey(DAY, STEP))).toBe(2);
    expect(settleStoryRound(save, DAY, STEP, 'lose')).toEqual({ coin: 0, passed: false, fails: FAILS_TO_SKIP, canSkip: true });
    expect(skipStoryRound(save, DAY, STEP)).toBe(true);
    expect(failCount(save, stepKey(DAY, STEP))).toBe(0);
    expect(save.wallet?.coin).toBe(450);
  });

  it('đạt: +50 và xóa đếm thua; đạt lại trong cùng lượt Trang = 0', () => {
    const save = withWallet();
    beginDayPlay(save, DAY);
    settleStoryRound(save, DAY, STEP, 'lose');
    expect(settleStoryRound(save, DAY, STEP, 'win')).toEqual({ coin: 50, passed: true, fails: 0, canSkip: false });
    expect(failCount(save, stepKey(DAY, STEP))).toBe(0);
    expect(settleStoryRound(save, DAY, STEP, 'complete').coin).toBe(0);
    expect(save.wallet?.coin).toBe(500);
  });

  it('đếm thua theo bước; lượt Trang mới xóa đếm của Trang đó, giữ Trang khác', () => {
    const save = withWallet();
    beginDayPlay(save, DAY);
    settleStoryRound(save, DAY, STEP, 'lose');
    settleStoryRound(save, DAY, 'other', 'lose');
    settleStoryRound(save, 'd.g07.01', 'x', 'lose');
    expect(failCount(save, stepKey(DAY, 'other'))).toBe(1);
    beginDayPlay(save, DAY);
    expect(failCount(save, stepKey(DAY, STEP))).toBe(0);
    expect(failCount(save, stepKey(DAY, 'other'))).toBe(0);
    expect(canSkip(save, stepKey('d.g07.01', 'x'))).toBe(false);
    expect(failCount(save, stepKey('d.g07.01', 'x'))).toBe(1);
  });
});

describe('settleVaultRound — Kho Minigame (ca 17)', () => {
  it('mọi ván kết thúc hợp lệ +50; lượt mới thưởng tiếp; callback lặp một lượt chỉ một khoản', () => {
    const save = withWallet();
    const k1 = nextVaultRunKey(save, 'mg_oan_quan');
    expect(settleVaultRound(save, k1)).toEqual({ coin: 50, passed: true, fails: 0, canSkip: false });
    expect(settleVaultRound(save, k1).coin).toBe(0);
    const k2 = nextVaultRunKey(save, 'mg_oan_quan');
    expect(k2).not.toBe(k1);
    expect(settleVaultRound(save, k2).coin).toBe(50);
    expect(save.wallet?.coin).toBe(550);
  });
});
