import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { SHOP_DEMO_CONFIG } from '../../../config/shopDemo';
import { playSfx } from '../../../game/sfx';
import type { AlbumStyle, PlacedStickerView } from '../store';
import {
  COVER_THEMES,
  IAP_PACKS,
  PAPER_COLORS,
  PAPER_PATTERNS,
  STICKER_CATALOG,
  WASHI_STYLES,
  type IapPackInfo,
  type StyleOption,
  type UnlockRule,
} from './albumCatalog';
import { AlbumSticker, type StickerKind } from './albumStickers';
import { CoinSvg, ShopBagSvg, StampSvg } from './shopIcons';
import { buyInfo, itemStatus, shortage, type BuyTarget, type PurchaseResult, type ShopItemStatus } from './albumShopStatus';
import './albumShop.css';

type StudioTab = 'packs' | 'stickers' | 'styles';
type Selected = { label: string; rule: UnlockRule } | { packId: IapPackInfo['id'] };
/** Cú chạm thứ hai của một lần chạm đôi không được bấm tiếp hay đóng hộp vừa hiện. */
const DOUBLE_TAP_MS = 400;
type StudioDrag = { kind: StickerKind; pointerId: number; x: number; y: number; startX: number; startY: number; id?: string };

const SAMPLE_PRESET_SPOTS = [
  { x: 18, y: 24, rotate: -11 },
  { x: 82, y: 20, rotate: 10 },
  { x: 22, y: 80, rotate: -7 },
  { x: 78, y: 76, rotate: 9 },
];

export function AlbumStudioModal({
  baseStyle,
  pagesRestored,
  iapPacks,
  wallet: balance,
  onClose,
  onApplyToAlbum,
  onPurchase,
}: {
  baseStyle: AlbumStyle;
  pagesRestored: number;
  iapPacks: readonly string[];
  wallet?: { coin: number; stamp: number };
  onClose: () => void;
  onApplyToAlbum: (style: AlbumStyle, stickers: PlacedStickerView[]) => void;
  /** Giao dịch demo thật (trừ ví + cấp quyền + lưu), chỉ gọi sau hộp xác nhận thứ hai. */
  onPurchase: (target: BuyTarget) => PurchaseResult;
}) {
  const [tab, setTab] = useState<StudioTab>('packs');
  const [studioStyle, setStudioStyle] = useState<AlbumStyle>(baseStyle);
  const [sampleStickers, setSampleStickers] = useState<PlacedStickerView[]>([
    { id: 'smp-1', kind: 'crown', x: 82, y: 18, rotate: 10 },
    { id: 'smp-2', kind: 'polaroid', x: 18, y: 78, rotate: -9 },
  ]);
  const [drag, setDrag] = useState<StudioDrag | null>(null);
  /** Hộp 1 (giá, số dư trước/sau) rồi hộp 2 (xác nhận mua demo). Hủy ở đâu cũng không trừ, không cấp. */
  const [buy, setBuy] = useState<{ target: BuyTarget; stage: 1 | 2 } | null>(null);
  const [payNotice, setPayNotice] = useState<{ title: string; subtitle: string; currency: IapPackInfo['currency'] } | null>(null);
  const [buyError, setBuyError] = useState<string | null>(null);
  const buying = useRef(false);
  const [selected, setSelected] = useState<Selected | null>(null);
  useEffect(() => setBuyError(null), [selected]);
  const openedAt = useRef(0);
  const justOpened = () => performance.now() - openedAt.current < DOUBLE_TAP_MS;

  const dragRef = useRef<StudioDrag | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const wallet = { ...SHOP_DEMO_CONFIG.demo_wallet, coin: balance?.coin ?? SHOP_DEMO_CONFIG.demo_wallet.coin, stamp: balance?.stamp ?? SHOP_DEMO_CONFIG.demo_wallet.stamp };
  const currencyName = (c: IapPackInfo['currency']) => (c === 'coin' ? wallet.coin_label : wallet.stamp_label);
  const currencyShort = (c: IapPackInfo['currency']) => (c === 'coin' ? 'Xu' : 'Tem');
  const currencyIcon = (c: IapPackInfo['currency'], size: number) => (c === 'coin' ? <CoinSvg size={size} /> : <StampSvg size={size} />);

  // useLayoutEffect: gắn ngay khi bắt đầu kéo, chạm nhanh không lỡ pointerup (bóng sticker kẹt, các chạm sau bị bỏ qua)
  useLayoutEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current || e.pointerId !== dragRef.current.pointerId) return;
      const next = { ...dragRef.current, x: e.clientX, y: e.clientY };
      dragRef.current = next;
      setDrag(next);
    };
    const onUp = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (cur && e.pointerId !== cur.pointerId) return;        // ngón khác nhấc lên: không tính là thả sticker
      dragRef.current = null;
      setDrag(null);
      if (!cur || !canvasRef.current || e.type === 'pointercancel') return;   // trình duyệt giành lại để cuộn danh sách: không dán gì
      if (!cur.id) selectSticker(cur.kind);
      const moved = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      const r = canvasRef.current.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) {
        if (moved < 8 && !cur.id) stickOnSample(cur.kind);
        return;
      }
      const px = Math.max(8, Math.min(92, ((e.clientX - r.left) / Math.max(1, r.width)) * 100));
      const py = Math.max(8, Math.min(92, ((e.clientY - r.top) / Math.max(1, r.height)) * 100));
      playSfx('sfx_tick');
      if (cur.id) {
        setSampleStickers((prev) => prev.map((s) => (s.id === cur.id ? { ...s, x: px, y: py } : s)));
      } else {
        setSampleStickers((prev) => [
          ...prev,
          {
            id: `smp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: cur.kind,
            x: px,
            y: py,
            rotate: ((prev.length % 5) - 2) * 5,
          },
        ]);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [!!drag, sampleStickers.length]);

  const selectSticker = (kind: StickerKind) => {
    const cat = STICKER_CATALOG.find((c) => c.kind === kind);
    if (cat) setSelected({ label: `Sticker ${cat.label}`, rule: cat.unlock });
  };

  const stickOnSample = (kind: StickerKind) => {
    playSfx('sfx_tick');
    const spot = SAMPLE_PRESET_SPOTS[sampleStickers.length % SAMPLE_PRESET_SPOTS.length];
    const jitter = (sampleStickers.length % 3) * 4 - 4;
    setSampleStickers((prev) => [
      ...prev,
      {
        id: `smp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        x: Math.max(10, Math.min(90, spot.x + jitter)),
        y: Math.max(12, Math.min(88, spot.y - jitter)),
        rotate: spot.rotate,
      },
    ]);
  };

  const tryPackOnSample = (pack: IapPackInfo) => {
    playSfx('sfx_tick');
    setSelected({ packId: pack.id });
    if (pack.previewStyle) {
      setStudioStyle((prev) => ({ ...prev, ...pack.previewStyle }));
    }
    if (pack.previewStickers && pack.previewStickers.length > 0) {
      const picks = pack.previewStickers.slice(0, 4);
      setSampleStickers(picks.map((kind, idx) => {
        const spot = SAMPLE_PRESET_SPOTS[idx % SAMPLE_PRESET_SPOTS.length];
        return {
          id: `smp-pack-${idx}-${Date.now()}`,
          kind,
          x: spot.x,
          y: spot.y,
          rotate: spot.rotate,
        };
      }));
    }
  };

  const priceTag = (c: { currency: IapPackInfo['currency']; price: number }) => (
    <span class={`g-alb-price is-${c.currency}`}>{currencyIcon(c.currency, 13)} {c.price} {currencyShort(c.currency)}</span>
  );
  const statusTag = (status: ShopItemStatus) => (
    <span class={`g-alb-status is-${status.kind}`}>
      <span>{status.text}</span>
      {status.kind === 'pack' && priceTag(status.retail ? { currency: status.retail.currency, price: status.retail.price } : status.pack)}
    </span>
  );

  const renderStyleSection = (label: string, options: readonly StyleOption[], key: keyof AlbumStyle, isPattern = false) => (
    <div class="g-studio-style-block">
      <span class="g-studio-style-label">{label}</span>
      <div class="g-studio-style-chips">
        {options.map((opt) => {
          const active = studioStyle[key] === opt.id;
          const status = itemStatus(opt.unlock, pagesRestored, iapPacks);
          const unlocked = status.kind === 'free' || status.kind === 'owned';
          return (
            <button
              key={opt.id}
              type="button"
              class={`g-style-chip ${active ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
              onClick={() => {
                playSfx('sfx_tick');
                setStudioStyle((prev) => ({ ...prev, [key]: opt.id }));
                setSelected({ label: `${opt.label} · ${label}`, rule: opt.unlock });
              }}
            >
              <span
                class={`g-style-swatch ${isPattern ? 'pattern' : ''}`}
                style={{ background: opt.swatch, backgroundSize: isPattern ? '10px 10px' : undefined }}
              />
              <span>{opt.label}</span>
              {statusTag(status)}
            </button>
          );
        })}
      </div>
    </div>
  );

  const canvasBookClasses = [
    'g-studio-page-frame',
    'g-album-book',
    `theme-${studioStyle.coverTheme}`,
    `paper-${studioStyle.paperColor}`,
    `pattern-${studioStyle.paperPattern}`,
    `washi-${studioStyle.washiStyle}`,
  ].join(' ');

  const info = buy ? buyInfo(buy.target) : null;
  const shortageAmount = info ? shortage(info, wallet) : 0;
  const isInsufficient = shortageAmount > 0;

  const openBuy = (target: BuyTarget) => {
    playSfx('sfx_tick');
    openedAt.current = performance.now();
    buying.current = false;
    setBuyError(null);
    setBuy({ target, stage: 1 });
  };
  const toStage2 = () => {
    if (justOpened() || !buy || isInsufficient) return;
    playSfx('sfx_tick');
    openedAt.current = performance.now();
    setBuy({ ...buy, stage: 2 });
  };
  const confirmBuy = () => {
    if (justOpened() || !buy || !info || buying.current) return;
    buying.current = true;                       // một lần "Mua" chỉ chạy một giao dịch dù chạm nhiều lần
    const result = onPurchase(buy.target);
    playSfx('sfx_tick');
    openedAt.current = performance.now();
    setBuy(null);
    if (result.ok) setPayNotice({ title: result.name, subtitle: `−${result.price} ${currencyName(result.currency)} · còn ${result.after}`, currency: result.currency });
    else setBuyError(result.reason === 'owned' ? 'Món này bạn đã có rồi, không mua lại.' : result.reason === 'short' ? `Chưa đủ: còn thiếu ${result.shortBy} ${currencyName(info.currency)}.` : 'Món này không bán.');
  };

  const renderSelection = () => {
    if (!selected) return <div class="g-alb-pick" data-testid="album-selection"><span class="g-alb-pick-hint">Chạm một món để thử và xem giá. Chạm thử không tốn Xu hay Tem.</span></div>;
    let name: string;
    let status: ShopItemStatus;
    let target: BuyTarget | null = null;
    if ('packId' in selected) {
      const pack = IAP_PACKS.find((p) => p.id === selected.packId)!;
      name = pack.title;
      status = iapPacks.includes('pack_vip') || iapPacks.includes(pack.id) ? { kind: 'owned', text: 'Đã có' } : { kind: 'pack', text: pack.short, pack, retail: null };
      target = { kind: 'pack', packId: pack.id };
    } else {
      name = selected.label;
      status = itemStatus(selected.rule, pagesRestored, iapPacks);
      if (selected.rule.type === 'iap' && selected.rule.itemId) target = { kind: 'item', itemId: selected.rule.itemId };
    }
    const pack = status.kind === 'pack' ? status.pack : null;
    const cost = status.kind === 'pack' ? (status.retail ?? status.pack) : null;
    return (
      <div class="g-alb-pick" data-testid="album-selection">
        <div class="g-alb-pick-info">
          <strong>{name}</strong>
          {pack && cost ? (
            <span>
              {'packId' in selected ? 'Giá gói: ' : 'Giá món: '}
              <b class={`g-alb-price is-${cost.currency}`}>{currencyIcon(cost.currency, 14)} {cost.price} {currencyName(cost.currency)}</b>
              {!('packId' in selected) && <small> · cả {pack.short}: {pack.price} {currencyShort(pack.currency)}</small>}
            </span>
          ) : (
            <span>{status.kind === 'owned' ? '✓ Đã có' : status.text}</span>
          )}
          {buyError && <span class="g-alb-pick-err" role="status">{buyError}</span>}
        </div>
        {pack && target && (
          <button type="button" class="g-studio-unlock-cta" data-act="studio-unlock-current" data-pack={pack.id} onClick={() => openBuy(target!)}>
            Mở khóa
          </button>
        )}
      </div>
    );
  };

  return (
    <div class="g-iap-backdrop" onClick={() => { if (!justOpened()) onClose(); }}>
      <div class="g-alb-studio-modal" onClick={(e) => e.stopPropagation()} data-testid="iap-shop-modal">
        <header class="g-alb-studio-head">
          <div class="g-alb-studio-title">
            <span class="g-shop-logo" aria-hidden="true"><ShopBagSvg size={19} /></span>
            <div>
              <h3>Cửa Hàng Trang Trí Sổ</h3>
              <p>Phối màu giấy, băng dính và dán thử sticker trực tiếp lên trang mẫu bên trái</p>
            </div>
          </div>
          <div class="g-alb-studio-head-right">
            <div class="g-shop-wallet">
              <span class="g-wallet-pill coin" title={wallet.coin_label}>
                <CoinSvg size={16} />
                <b>{wallet.coin}</b>
              </span>
              <span class="g-wallet-pill stamp" title={wallet.stamp_label}>
                <StampSvg size={16} />
                <b>{wallet.stamp}</b>
              </span>
            </div>
            <button type="button" class="g-iap-close" aria-label="Đóng cửa hàng" onClick={onClose}>✕</button>
          </div>
        </header>

        <div class="g-alb-studio-body">
          {/* BÊN TRÁI: TRANG TRÍ MẪU TRỰC TIẾP */}
          <div class="g-alb-studio-left">
            <div class="g-alb-studio-left-bar">
              <span>Trang mẫu trực tiếp</span>
              <div class="g-alb-studio-left-btns">
                <button
                  type="button"
                  class="g-studio-mini-btn"
                  onClick={() => {
                    setStudioStyle(baseStyle);
                    setSampleStickers([]);
                  }}
                >
                  Đặt lại mẫu
                </button>
                <button
                  type="button"
                  class="g-studio-mini-btn accent"
                  onClick={() => {
                    onApplyToAlbum(studioStyle, sampleStickers);
                    onClose();
                  }}
                >
                  Đưa thử ra Album chính
                </button>
              </div>
            </div>

            <div class={canvasBookClasses}>
              <div
                ref={canvasRef}
                class={`g-album-leaf g-studio-sample-leaf ${drag ? 'drop-ready' : ''}`}
                data-studio-canvas="true"
              >
                <div class="g-page-head">
                  <h3>Trang mẫu: Ngày nắng sân trường</h3>
                  <span class="tag">Xem trước</span>
                </div>

                {sampleStickers.map((stk) => (
                  <div
                    key={stk.id}
                    class="g-placed-sticker is-preview"
                    style={{ left: `${stk.x}%`, top: `${stk.y}%` }}
                    onPointerDown={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      e.preventDefault();
                      e.stopPropagation();
                      if (dragRef.current) return;
                      const next: StudioDrag = { kind: stk.kind as StickerKind, pointerId: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, id: stk.id };
                      dragRef.current = next;
                      setDrag(next);
                    }}
                  >
                    <AlbumSticker kind={stk.kind as StickerKind} rotate={stk.rotate} />
                    <button
                      type="button"
                      class="g-placed-sticker-del"
                      aria-label="Gỡ sticker"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSampleStickers((prev) => prev.filter((item) => item.id !== stk.id));
                      }}
                    >×</button>
                  </div>
                ))}

                <div class="g-scrapbook">
                  <div class="g-scrap-photo" style={{ transform: 'rotate(-1.2deg)' }}>
                    <span class="g-washi" aria-hidden="true" />
                    <div class="g-studio-sample-photo">
                      <svg viewBox="0 0 220 110" width="100%" height="108" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                        <rect width="220" height="110" fill="#dbeafe" />
                        <circle cx="176" cy="28" r="14" fill="#fde047" />
                        <path d="M0 82 Q60 66 125 78 T220 72 V110 H0 Z" fill="#86efac" />
                        <rect x="34" y="44" width="76" height="38" rx="3" fill="#fef3c7" stroke="#78350f" stroke-width="2" />
                        <path d="M30 44l42-14 42 14z" fill="#f87171" stroke="#78350f" stroke-width="2" />
                        <circle cx="152" cy="54" r="16" fill="#ef4444" opacity=".88" />
                        <path d="M152 70v16" stroke="#78350f" stroke-width="3" />
                      </svg>
                    </div>
                  </div>
                  <div class="g-scrap-note" style={{ transform: 'rotate(1deg)' }}>
                    <p class="g-scrap-note-text">“Giờ ra chơi dưới gốc phượng năm lớp 7, nắng rọi qua tán lá...”</p>
                  </div>
                </div>
              </div>
            </div>

            <div class="g-alb-studio-foot">
              <span>Kéo thả hoặc bấm sticker bên phải để dán lên trang mẫu</span>
            </div>
          </div>

          {/* BÊN PHẢI: KHO VẬT PHẨM & GÓI XEM THỬ */}
          <div class="g-alb-studio-right">
            <div class="g-studio-tabs" role="tablist">
              <button
                type="button"
                class={`g-studio-tab ${tab === 'packs' ? 'on' : ''}`}
                onClick={() => setTab('packs')}
              >
                Bộ Sưu Tập
              </button>
              <button
                type="button"
                class={`g-studio-tab ${tab === 'stickers' ? 'on' : ''}`}
                onClick={() => setTab('stickers')}
              >
                Sticker Dán Thử
              </button>
              <button
                type="button"
                class={`g-studio-tab ${tab === 'styles' ? 'on' : ''}`}
                onClick={() => setTab('styles')}
              >
                Giấy, Bìa &amp; Washi
              </button>
            </div>

            <div class="g-studio-scroll">
              {tab === 'packs' && (
                <div class="g-studio-pack-list">
                  {IAP_PACKS.map((pack) => {
                    const owned = iapPacks.includes('pack_vip') || iapPacks.includes(pack.id);
                    const picked = !!selected && 'packId' in selected && selected.packId === pack.id;
                    return (
                      <article
                        key={pack.id}
                        class={`g-studio-pack-card ${pack.id === 'pack_vip' ? 'vip' : ''} ${picked ? 'picked' : ''}`}
                        data-pack={pack.id}
                        onClick={() => setSelected({ packId: pack.id })}
                      >
                        {pack.badge && <span class="g-studio-pack-badge">{pack.badge}</span>}
                        <div class="g-studio-pack-head">
                          <strong>{pack.title}</strong>
                          <small>{pack.subtitle}</small>
                          <span class="g-alb-pack-price">{owned ? '✓ Đã có' : <>{priceTag(pack)} <small>{currencyName(pack.currency)}</small></>}</span>
                        </div>
                        <div class="g-iap-preview-strip">
                          {pack.previewStickers?.map((k) => (
                            <button
                              key={k}
                              type="button"
                              class="g-studio-mini-stick"
                              title="Bấm để dán thử lên trang mẫu"
                              onClick={(e) => { e.stopPropagation(); stickOnSample(k); selectSticker(k); }}
                            >
                              <AlbumSticker kind={k} />
                            </button>
                          ))}
                          {pack.previewSwatches?.map((sw) => (
                            <span key={sw.label} class="g-iap-mini-swatch" style={{ background: sw.bg }} title={sw.label} />
                          ))}
                        </div>
                        <ul class="g-iap-features">
                          {pack.features.map((f, i) => <li key={i}>{f}</li>)}
                        </ul>
                        <div class="g-studio-pack-actions">
                          <button type="button" class="g-iap-try-btn" onClick={() => tryPackOnSample(pack)}>
                            Thử cả bộ lên mẫu
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {tab === 'stickers' && (
                <div class="g-studio-sticker-grid">
                  {STICKER_CATALOG.map((st) => {
                    const status = itemStatus(st.unlock, pagesRestored, iapPacks);
                    const unlocked = status.kind === 'free' || status.kind === 'owned';
                    return (
                      <button
                        key={st.kind}
                        type="button"
                        class={`g-studio-sticker-tile ${!unlocked ? 'locked' : ''}`}
                        data-sticker={st.kind}
                        onClick={(e) => { if (e.detail === 0) { stickOnSample(st.kind); selectSticker(st.kind); } }}
                        title={`Kéo hoặc bấm để dán "${st.label}" lên trang mẫu`}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          if (dragRef.current) return;
                          const next: StudioDrag = { kind: st.kind, pointerId: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY };
                          dragRef.current = next;
                          setDrag(next);
                        }}
                      >
                        <AlbumSticker kind={st.kind} />
                        <span>{st.label}</span>
                        {statusTag(status)}
                      </button>
                    );
                  })}
                </div>
              )}

              {tab === 'styles' && (
                <div class="g-studio-styles-wrap">
                  {renderStyleSection('Màu giấy', PAPER_COLORS, 'paperColor')}
                  {renderStyleSection('Kiểu giấy', PAPER_PATTERNS, 'paperPattern', true)}
                  {renderStyleSection('Bìa sổ', COVER_THEMES, 'coverTheme')}
                  {renderStyleSection('Băng dính Washi', WASHI_STYLES, 'washiStyle')}
                </div>
              )}
            </div>
            {renderSelection()}
          </div>
        </div>
      </div>

      {drag && (
        <div class="g-sticker-ghost" style={{ left: `${drag.x}px`, top: `${drag.y}px` }}>
          <AlbumSticker kind={drag.kind} rotate={-6} />
        </div>
      )}

      {/* HỘP 1: tên món, giá, số dư trước/sau. HỘP 2: xác nhận mua (demo). */}
      {buy && info && (
        <div class="g-shop-soon-backdrop" data-testid={buy.stage === 1 ? 'album-pay-modal' : 'album-confirm-modal'} onClick={(e) => { e.stopPropagation(); if (!justOpened()) setBuy(null); }}>
          <div class="g-alb-pay-modal" onClick={(e) => e.stopPropagation()}>
            <div class="g-alb-pay-head">
              <h3>{buy.stage === 1 ? `Mở khóa ${info.name}` : 'Xác nhận mua?'}</h3>
              <button type="button" class="g-iap-close" aria-label="Đóng" onClick={() => setBuy(null)}>✕</button>
            </div>

            <div class="g-alb-pay-summary">
              <div class="g-alb-pay-cost">
                <span>{buy.stage === 1 ? 'Giá' : info.name}</span>
                <strong class={`is-${info.currency}`}>
                  {currencyIcon(info.currency, 20)}
                  <span>{info.price} {currencyName(info.currency)}</span>
                </strong>
              </div>
              <div class="g-alb-pay-balance">
                <span>Số dư trước:</span>
                <b data-testid="album-balance-before">{wallet[info.currency]} {currencyShort(info.currency)}</b>
              </div>
              {!isInsufficient && (
                <div class="g-alb-pay-balance">
                  <span>Số dư sau:</span>
                  <b data-testid="album-balance-after">{wallet[info.currency] - info.price} {currencyShort(info.currency)}</b>
                </div>
              )}
            </div>

            {isInsufficient ? (
              <div class="g-alb-pay-shortage">
                <p class="g-alb-shortage-msg">
                  Bạn còn thiếu <b>{shortageAmount} {currencyName(info.currency)}</b>. Chơi thêm để kiếm đủ rồi quay lại.
                </p>
                <div class="g-alb-pay-actions"><button type="button" data-act="cancel-album-pay" onClick={() => setBuy(null)}>Hủy</button></div>
              </div>
            ) : buy.stage === 1 ? (
              <div class="g-alb-pay-actions">
                <button type="button" data-act="cancel-album-pay" onClick={() => setBuy(null)}>Hủy</button>
                <button type="button" class="primary" data-act="album-pay-continue" onClick={toStage2}>Tiếp tục</button>
              </div>
            ) : (
              <>
                <p class="g-alb-demo-note">Bản demo, không thanh toán tiền thật.</p>
                <div class="g-alb-pay-actions">
                  <button type="button" data-act="cancel-album-pay" onClick={() => setBuy(null)}>Hủy</button>
                  <button type="button" class="primary" data-act="confirm-album-pay" onClick={confirmBuy}>Mua</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {payNotice && (
        <div class="g-shop-soon-backdrop" data-testid="album-bought" onClick={(e) => { e.stopPropagation(); if (!justOpened()) setPayNotice(null); }}>
          <div class="g-shop-soon-modal" onClick={(e) => e.stopPropagation()}>
            <span class="g-shop-soon-badge">Bản demo</span>
            <div class="g-shop-soon-item">
              {currencyIcon(payNotice.currency, 32)}
              <div>
                <h3>{payNotice.title}</h3>
                <small>{payNotice.subtitle}</small>
              </div>
            </div>
            <h4>Đã mua (bản demo)</h4>
            <p>Món đã vào kho trang trí của bạn. Chưa thu tiền thật.</p>
            <button type="button" class="primary" onClick={() => { if (!justOpened()) setPayNotice(null); }}>Đã hiểu</button>
          </div>
        </div>
      )}
    </div>
  );
}
