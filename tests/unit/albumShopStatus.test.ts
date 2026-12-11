import { describe, expect, it } from 'vitest';
import { itemStatus, shortage } from '../../src/ui/game/panels/albumShopStatus';
import { COVER_THEMES, PAPER_COLORS, STICKER_CATALOG, WASHI_STYLES } from '../../src/ui/game/panels/albumCatalog';

const rule = <T extends { unlock: unknown }>(list: readonly T[], pick: (x: T) => boolean) => list.find(pick)!.unlock as Parameters<typeof itemStatus>[0];

describe('trạng thái món trong Cửa hàng trang trí sổ', () => {
  it('món miễn phí, món theo mốc chưa tới và đã tới', () => {
    expect(itemStatus(rule(STICKER_CATALOG, (s) => s.kind === 'star'), 0, [])).toMatchObject({ kind: 'free', text: 'Miễn phí' });
    const boat = rule(STICKER_CATALOG, (s) => s.kind === 'boat');
    expect(itemStatus(boat, 1, [])).toMatchObject({ kind: 'milestone', text: 'Mở ở 2 trang' });
    expect(itemStatus(boat, 2, [])).toMatchObject({ kind: 'owned', text: 'Đã có' });
  });

  it('món trong gói: nêu tên gói, giá và loại tiền đọc từ catalog', () => {
    expect(itemStatus(rule(STICKER_CATALOG, (s) => s.kind === 'crown'), 0, [])).toMatchObject({ kind: 'pack', text: 'Gói Sticker', pack: { price: 350, currency: 'coin' } });
    expect(itemStatus(rule(PAPER_COLORS, (s) => s.id === 'blush'), 0, [])).toMatchObject({ pack: { price: 65, currency: 'stamp' } });
    expect(itemStatus(rule(COVER_THEMES, (s) => s.id === 'gold'), 0, [])).toMatchObject({ pack: { price: 95, currency: 'stamp' } });
    expect(itemStatus(rule(WASHI_STYLES, (s) => s.id === 'sakura_tape'), 0, [])).toMatchObject({ pack: { id: 'pack_stickers' } });
  });

  it('đã sở hữu gói (hoặc combo) thì món là Đã có', () => {
    const crown = rule(STICKER_CATALOG, (s) => s.kind === 'crown');
    expect(itemStatus(crown, 0, ['pack_stickers']).kind).toBe('owned');
    expect(itemStatus(crown, 0, ['pack_vip']).kind).toBe('owned');
    expect(itemStatus(crown, 0, ['pack_papers']).kind).toBe('pack');
  });

  it('số tiền còn thiếu theo đúng loại tiền của gói', () => {
    const wallet = { coin: 300, stamp: 50 };
    expect(shortage({ currency: 'coin', price: 350 }, wallet)).toBe(50);
    expect(shortage({ currency: 'stamp', price: 65 }, wallet)).toBe(15);
    expect(shortage({ currency: 'stamp', price: 50 }, wallet)).toBe(0);
  });
});
