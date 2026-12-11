import { describe, expect, it } from 'vitest';
import { buyInfo, itemStatus, purchaseAlbum, shortage } from '../../src/ui/game/panels/albumShopStatus';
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
    expect(itemStatus(rule(STICKER_CATALOG, (s) => s.kind === 'crown'), 0, [])).toMatchObject({ kind: 'pack', text: 'Gói Sticker', pack: { price: 350, currency: 'coin' }, retail: { price: 60, currency: 'coin' } });
    expect(itemStatus(rule(PAPER_COLORS, (s) => s.id === 'blush'), 0, [])).toMatchObject({ pack: { price: 65, currency: 'stamp' }, retail: { price: 15, currency: 'stamp' } });
    expect(itemStatus(rule(COVER_THEMES, (s) => s.id === 'gold'), 0, [])).toMatchObject({ pack: { price: 95, currency: 'stamp' }, retail: { price: 40, currency: 'stamp' } });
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

describe('giá lẻ chốt 11/12 (bản demo)', () => {
  const retail = (id: string) => buyInfo({ kind: 'item', itemId: id });
  it('đúng giá từng nhóm', () => {
    expect(retail('sticker:crown')).toMatchObject({ price: 60, currency: 'coin' });
    expect(retail('washiStyle:glitter_gold')).toMatchObject({ price: 50, currency: 'coin' });
    expect(retail('paperColor:midnight')).toMatchObject({ price: 15, currency: 'stamp' });
    expect(retail('paperPattern:stars')).toMatchObject({ price: 12, currency: 'stamp' });
    expect(retail('coverTheme:cherry')).toMatchObject({ price: 25, currency: 'stamp' });
    expect(retail('coverTheme:gold')).toMatchObject({ price: 40, currency: 'stamp' });
  });
  it('món miễn phí / theo mốc không bán', () => {
    expect(retail('sticker:star')).toBeNull();
    expect(retail('sticker:boat')).toBeNull();
  });
});

describe('mua demo', () => {
  const fresh = (coin = 450, stamp = 50) => ({ wallet: { coin, stamp }, packs: [] as string[], items: [] as string[] });
  it('đủ tiền: trừ đúng loại tiền và cấp quyền', () => {
    const st = fresh();
    const r = purchaseAlbum(st, { kind: 'item', itemId: 'sticker:crown' });
    expect(r).toMatchObject({ ok: true, before: 450, after: 390 });
    expect(st.wallet).toEqual({ coin: 390, stamp: 50 });
    expect(st.items).toEqual(['sticker:crown']);
    const g = purchaseAlbum(st, { kind: 'pack', packId: 'pack_papers' });
    expect(g.ok).toBe(false);          // 65 Tem > 50 Tem
    expect(st.wallet.stamp).toBe(50);
  });
  it('thiếu tiền: báo thiếu, không trừ, không cấp', () => {
    const st = fresh(300, 50);
    expect(purchaseAlbum(st, { kind: 'pack', packId: 'pack_stickers' })).toEqual({ ok: false, reason: 'short', shortBy: 50 });
    expect(st).toEqual(fresh(300, 50));
  });
  it('bấm đôi: lần hai là "đã có", chỉ trừ một lần', () => {
    const st = fresh();
    const t = { kind: 'pack', packId: 'pack_stickers' } as const;
    expect(purchaseAlbum(st, t).ok).toBe(true);
    expect(purchaseAlbum(st, t)).toEqual({ ok: false, reason: 'owned' });
    expect(st.wallet.coin).toBe(100);
    expect(st.packs).toEqual(['pack_stickers']);
  });
  it('món đã có trong gói vừa mua thì không bán nữa; combo phủ mọi thứ', () => {
    const st = fresh(1000, 200);
    purchaseAlbum(st, { kind: 'pack', packId: 'pack_stickers' });
    expect(purchaseAlbum(st, { kind: 'item', itemId: 'sticker:cat' })).toEqual({ ok: false, reason: 'owned' });
    expect(purchaseAlbum(st, { kind: 'item', itemId: 'washiStyle:sakura_tape' })).toEqual({ ok: false, reason: 'owned' });
    purchaseAlbum(st, { kind: 'pack', packId: 'pack_vip' });
    expect(purchaseAlbum(st, { kind: 'item', itemId: 'coverTheme:gold' })).toEqual({ ok: false, reason: 'owned' });
  });
  it('mua gói khi đã có vài món lẻ: vẫn giá gói', () => {
    const st = fresh(1000, 200);
    purchaseAlbum(st, { kind: 'item', itemId: 'paperColor:blush' });
    expect(st.wallet.stamp).toBe(185);
    expect(purchaseAlbum(st, { kind: 'pack', packId: 'pack_papers' })).toMatchObject({ ok: true, before: 185, after: 120 });
  });
  it('mã lạ / món không bán', () => {
    expect(purchaseAlbum(fresh(), { kind: 'item', itemId: 'sticker:star' })).toEqual({ ok: false, reason: 'unknown' });
  });
});
