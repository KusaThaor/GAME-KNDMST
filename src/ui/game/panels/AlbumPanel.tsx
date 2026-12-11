import { useEffect, useRef, useState, useLayoutEffect } from 'preact/hooks';
import { Pop } from '../overlays/NoticeModal';
import { isTouchPrimary } from '../keyboardAvoid';
import type { AlbumStyle, PlacedStickerView, UiActions, UiState } from '../store';
import { AlbumSticker, type StickerKind } from './albumStickers';
import {
  COVER_THEMES,
  isUnlocked,
  PAPER_COLORS,
  PAPER_PATTERNS,
  STICKER_CATALOG,
  WASHI_STYLES,
  type StyleOption,
  type UnlockRule,
} from './albumCatalog';
import { AlbumStudioModal } from './AlbumStudioModal';
import { ShopBagSvg, StampSvg } from './shopIcons';
import { FreeCoverLeaf, FreeEndLeaf, FreeNoteEditor, FreePageLeaf } from './FreePhotoAlbumUI';
import { FreePhotoViewer } from './FreePhotoViewer';
import type { PreviewPlacedSticker } from './PlacedStickers';
import { useMediaQuery } from './useMediaQuery';
import { PHOTO_TEXT } from '../../../config/photoMode';
import { COVER_PAGE_ID, freeLeaves, freePageId, openingLeaf } from '../../../systems/freeAlbumLayout';
import { memoryParts, partDropId } from '../../../systems/albumPages';
import { BackEndPage, CoverLeaf, MemoryLeaf, pageItems, type PageData, type StoryPart } from './AlbumStoryLeaf';
import { AlbumTour } from './AlbumTour';

type PreviewMeta = { label: string; rule: UnlockRule };
type DragState = {
  kind: StickerKind;
  /** Ngón / chuột đang kéo: ngón thứ hai chạm màn không làm rơi sticker. */
  pointerId: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  fromPageId?: string;
  stickerId?: string;
  isPreview?: boolean;
  /** Sticker khóa: nội dung thanh "Đang xem thử", chỉ hiện khi đã dán thật (chạm hoặc kéo thả). */
  meta?: PreviewMeta;
};

type Leaf =
  | { kind: 'cover' } | { kind: 'page'; page: PageData; part: StoryPart; idx: number } | { kind: 'end' }
  | { kind: 'free-cover' } | { kind: 'free-page'; page: number } | { kind: 'free-end' };

export function AlbumPanel({ s, a }: { s: UiState; a: UiActions }) {
  const al = s.album;
  const [spread, setSpread] = useState(0);
  const [flip, setFlip] = useState<{ dir: 'next' | 'prev'; key: number } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [toolTab, setToolTab] = useState<'stickers' | 'paper'>('stickers');
  /** Bản rút gọn: thanh Sticker / Giấy & Bìa gập lại, chỉ mở khi bấm "Trang trí" (chủ dự án chốt 10/12). */
  const [decorOpen, setDecorOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [previewStyle, setPreviewStyle] = useState<Partial<AlbumStyle> | null>(null);
  const [previewMeta, setPreviewMeta] = useState<PreviewMeta | null>(null);
  const [previewStickers, setPreviewStickers] = useState<Record<string, PlacedStickerView[]>>({});
  /** Sổ "Khoảnh khắc tự do": lá đang mở (null = chưa lật, mở ở ảnh mới nhất), ảnh đang xem lớn, ghi chú đang sửa. */
  const [freeAt, setFreeAt] = useState<number | null>(null);
  const [viewer, setViewer] = useState<{ id: string; decorate: boolean } | null>(null);
  const [editing, setEditing] = useState<{ pageId: string; noteId: string } | null>(null);
  const [freeNotice, setFreeNotice] = useState<string | null>(null);
  /** Điện thoại dọc: sổ ảnh tự chụp xem từng trang một. */
  const narrow = useMediaQuery('(max-width: 680px) and (orientation: portrait)');
  const turnRef = useRef<(dir: 1 | -1) => void>(() => undefined);
  const dragRef = useRef<DragState | null>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const timerRef = useRef<number>(0);
  /** Cảm ứng không rê chuột được nên không thấy góc giấy lật: có thêm hai nút ‹ ›. */
  const [touch] = useState(isTouchPrimary);
  const headRef = useRef<HTMLElement>(null);
  const storyTabRef = useRef<HTMLButtonElement>(null);
  const freeTabRef = useRef<HTMLButtonElement>(null);

  /** Điện thoại ngang thấp: đoạn ghi chú trên mỗi trang ngắn hơn để vừa khung cố định. */
  const compact = useMediaQuery('(max-height: 500px)');
  /** Trang "Kỷ niệm": bìa, rồi mỗi Trang ký ức một hoặc nhiều trang giấy. */
  const storyLeaves: Leaf[] = [{ kind: 'cover' }, ...(al?.pages ?? []).flatMap((page, idx): Leaf[] => {
    const items = pageItems(page);
    return memoryParts(items.photos, items.notes, (n) => n.text ?? '', compact ? 90 : 180).map((part): Leaf => ({ kind: 'page', page, part, idx }));
  })];
  if (storyLeaves.length % 2 === 1) storyLeaves.push({ kind: 'end' });

  /** GDD §11: mở thẳng một trang (vd. Trang 1 khi hồi tưởng / về lại sau hướng dẫn), rồi xóa yêu cầu.
   *  Layout effect: áp ngay khi vẽ, để cú bấm lật trang liền sau đó không bị yêu cầu này kéo ngược về. */
  useLayoutEffect(() => {
    if (!s.albumPage || !al) return;
    const i = storyLeaves.findIndex((l) => l.kind === 'page' && l.page.page_id === s.albumPage);
    if (i >= 0) { setSpread(Math.floor(i / 2)); setFlip(null); }
    a.albumPageShown();
  }, [s.albumPage, !!al]);

  /**
   * Bàn phím trong Album: game chặn Tab/Space ở cửa sổ (input.ts) cho cảnh 3D. Trong bảng này Tab phải chuyển tiêu điểm
   * và Space phải bấm nút đang chọn như chuột (Enter vốn đã được). Esc vẫn đi tiếp tới game (đóng bảng).
   */
  useEffect(() => {
    const root = headRef.current?.closest<HTMLElement>('.g-album');
    if (!root) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') { e.stopPropagation(); return; }
      const t = e.target as HTMLElement | null;
      if ((e.code === 'Space' || e.key === ' ') && t?.tagName === 'BUTTON') {
        e.preventDefault(); e.stopPropagation();
        if (e.type === 'keydown' && !e.repeat) t.click();
      }
    };
    root.addEventListener('keydown', onKey);
    root.addEventListener('keyup', onKey);
    return () => { root.removeEventListener('keydown', onKey); root.removeEventListener('keyup', onKey); };
  }, [!!al]);

  useEffect(() => () => {
    window.clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.tagName === 'TEXTAREA' || el?.tagName === 'INPUT') return;   // đang gõ quote: mũi tên để dời con trỏ
      if (el?.closest?.('[role="tablist"]')) return;                       // ←/→ trong hàng tab: đổi tab, không lật trang
      if (e.key === 'ArrowRight') turnRef.current(1);
      else if (e.key === 'ArrowLeft') turnRef.current(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Nơi ghi sticker của quyển đang mở. */
  const book = s.albumTab === 'free'
    ? { place: a.freeStickerPlace, move: a.freeStickerMove, remove: a.freeStickerRemove }
    : { place: a.albumPlaceSticker, move: a.albumMoveSticker, remove: a.albumRemoveSticker };

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== dragRef.current?.pointerId) return;
      const next = { ...dragRef.current, x: e.clientX, y: e.clientY };
      dragRef.current = next;
      setDrag(next);
    };
    const onUp = (e: PointerEvent) => {
      const curDrag = dragRef.current;
      if (curDrag && e.pointerId !== curDrag.pointerId) return;
      dragRef.current = null;
      setDrag(null);
      if (!curDrag || e.type === 'pointercancel') return;   // trình duyệt giành lại để cuộn thanh sticker: không dán gì
      const moved = Math.hypot(e.clientX - curDrag.startX, e.clientY - curDrag.startY);
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop-page]');
      const pageId = el?.dataset.dropPage;

      if (curDrag.isPreview) {
        if (curDrag.meta && ((el && pageId) || moved < 8)) setPreviewMeta(curDrag.meta);
        if (el && pageId) {
          const r = el.getBoundingClientRect();
          const px = Math.max(8, Math.min(92, ((e.clientX - r.left) / Math.max(1, r.width)) * 100));
          const py = Math.max(8, Math.min(92, ((e.clientY - r.top) / Math.max(1, r.height)) * 100));
          if (curDrag.stickerId && curDrag.fromPageId === pageId) {
            setPreviewStickers((prev) => ({
              ...prev,
              [pageId]: (prev[pageId] ?? []).map((item) => (item.id === curDrag.stickerId ? { ...item, x: px, y: py } : item)),
            }));
          } else {
            setPreviewStickers((prev) => {
              const next = { ...prev };
              if (curDrag.stickerId && curDrag.fromPageId) {
                next[curDrag.fromPageId] = (next[curDrag.fromPageId] ?? []).filter((item) => item.id !== curDrag.stickerId);
              }
              const list = next[pageId] ?? [];
              next[pageId] = [...list, {
                id: `prv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                kind: curDrag.kind,
                x: px,
                y: py,
                rotate: ((list.length % 5) - 2) * 5,
              }];
              return next;
            });
          }
        } else if (moved < 8 && !curDrag.stickerId) {
          // Bấm trực tiếp vào sticker khóa trên thanh: tự dán lên trang đang mở để xem thử luôn
          const targetPageEl = document.querySelector<HTMLElement>('.g-album-leaf.right [data-drop-page]')
            ?? document.querySelector<HTMLElement>('[data-drop-page]');
          const fallbackPageId = targetPageEl?.dataset.dropPage;
          if (fallbackPageId) {
            setPreviewStickers((prev) => {
              const list = prev[fallbackPageId] ?? [];
              // thanh trang trí nổi đè mép trên cuốn sổ: dán thử ở nửa dưới để còn thấy và gỡ được
              const spots = [
                { x: 78, y: 66, rotate: 9 },
                { x: 22, y: 80, rotate: -10 },
                { x: 76, y: 82, rotate: 7 },
                { x: 24, y: 64, rotate: -8 },
              ];
              const spot = spots[list.length % spots.length];
              return {
                ...prev,
                [fallbackPageId]: [...list, {
                  id: `prv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  kind: curDrag.kind,
                  x: spot.x,
                  y: spot.y,
                  rotate: spot.rotate,
                }],
              };
            });
          }
        }
        return;
      }

      if (!el || !pageId) return;
      const r = el.getBoundingClientRect();
      const px = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
      const py = ((e.clientY - r.top) / Math.max(1, r.height)) * 100;
      if (curDrag.stickerId && curDrag.fromPageId === pageId) {
        book.move(pageId, curDrag.stickerId, px, py);
      } else {
        if (curDrag.stickerId && curDrag.fromPageId) book.remove(curDrag.fromPageId, curDrag.stickerId);
        book.place(pageId, curDrag.kind, px, py);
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
  }, [!!drag]);

  if (!al) return null;

  const previewStickerCount = Object.values(previewStickers).reduce((sum, list) => sum + list.length, 0);
  const tab = s.albumTab ?? 'story';
  const isFree = tab === 'free';
  const free = s.freePhotos ?? null;
  const switchTab = (next: 'story' | 'free') => { setViewer(null); setEditing(null); setFreeNotice(null); setFlip(null); if (!previewStyle && previewStickerCount === 0) setPreviewMeta(null); a.albumTab(next); };
  const tour = s.albumTour === 1 || s.albumTour === 2 ? s.albumTour : null;
  /** Hướng dẫn §11.1: nhịp 1 giới thiệu Kỷ niệm (tab cần bấm: Khoảnh khắc tự do); nhịp 2 ngược lại. */
  const tourMark = (id: 'story' | 'free') => (!tour ? '' : (tour === 1) === (id === 'story') ? 'is-tour-target' : 'is-tour-next');
  /** Bàn phím trong hàng tab (WAI-ARIA tabs, tự kích hoạt): ←/→/Home/End đổi tab, Enter/Space chọn tab đang giữ tiêu điểm. */
  const onTabKey = (e: KeyboardEvent) => {
    const k = e.key;
    let next: 'story' | 'free' | null = null;
    if (k === 'ArrowRight' || k === 'ArrowLeft') next = tab === 'story' ? 'free' : 'story';
    else if (k === 'Home') next = 'story';
    else if (k === 'End') next = 'free';
    else if (k === 'Enter' || k === ' ' || e.code === 'Space') next = ((e.target as HTMLElement).closest<HTMLElement>('[role="tab"]')?.dataset.tab as 'story' | 'free' | undefined) ?? null;
    else return;
    e.preventDefault();
    e.stopPropagation();
    if (!next || e.repeat) return;
    if (next !== tab) switchTab(next);
    (next === 'story' ? storyTabRef : freeTabRef).current?.focus();
  };
  const tabs = (
    <div class="g-album-tabs" role="tablist" aria-label="Phần Album" onKeyDown={onTabKey} onKeyUp={(e) => { if (e.code === 'Space') e.stopPropagation(); }}>
      <button ref={storyTabRef} type="button" role="tab" id="album-tab-story" data-tab="story" tabIndex={tab === 'story' ? 0 : -1}
        class={`${tab === 'story' ? 'is-active' : ''} ${tourMark('story')}`} aria-selected={tab === 'story'} data-act="album-tab-story" onClick={() => switchTab('story')}>
        {PHOTO_TEXT.album_tab_story}
      </button>
      <button ref={freeTabRef} type="button" role="tab" id="album-tab-free" data-tab="free" tabIndex={tab === 'free' ? 0 : -1}
        class={`${tab === 'free' ? 'is-active' : ''} ${tourMark('free')}`} aria-selected={tab === 'free'} data-act="album-tab-free" onClick={() => switchTab('free')}>
        📷 {PHOTO_TEXT.album_tab_free}
      </button>
    </div>
  );

  const newestSlot = free?.items.length ? free.items[0].slot : null;        // `items` mới nhất đứng đầu
  const maxSlot = free?.items.length ? Math.max(...free.items.map((p) => p.slot)) : -1;
  const leaves: Leaf[] = !isFree ? storyLeaves : freeLeaves(free?.capacity ?? 0, maxSlot).map((l): Leaf => (
    l.kind === 'cover' ? { kind: 'free-cover' } : l.kind === 'end' ? { kind: 'free-end' } : { kind: 'free-page', page: l.page }
  ));
  const single = isFree && narrow;
  const perView = single ? 1 : 2;
  const wanted = isFree ? freeAt ?? openingLeaf(newestSlot) : spread * 2;
  const at = Math.max(0, Math.min(leaves.length - perView, wanted - (wanted % perView)));
  const left = leaves[at];
  const right = single ? undefined : leaves[at + 1];
  const canPrev = at > 0;
  const canNext = at + perView < leaves.length;

  function turn(dir: 1 | -1) {
    if (viewer || editing || (dir > 0 ? !canNext : !canPrev)) return;
    window.clearTimeout(timerRef.current);
    setFlip({ dir: dir > 0 ? 'next' : 'prev', key: Date.now() });
    setFreeNotice(null);
    if (isFree) setFreeAt(at + dir * perView);
    else setSpread(at / 2 + dir);
    timerRef.current = window.setTimeout(() => setFlip(null), 460);
  }
  turnRef.current = turn;

  const pageIdOf = (leaf: Leaf | undefined): string | null =>
    leaf?.kind === 'page' ? partDropId(leaf.page.page_id, leaf.part.part) : leaf?.kind === 'cover' ? 'cover'
      : leaf?.kind === 'free-page' ? freePageId(leaf.page) : leaf?.kind === 'free-cover' ? COVER_PAGE_ID : null;

  const startNewStickerDrag = (kind: StickerKind, e: PointerEvent, isPreview = false, meta?: PreviewMeta) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragRef.current) return;                              // đang kéo bằng ngón khác
    const next: DragState = { kind, pointerId: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, isPreview, meta };
    dragRef.current = next;
    setDrag(next);
  };

  const startMoveStickerDrag = (pageId: string, sticker: PreviewPlacedSticker, e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragRef.current) return;
    const next: DragState = {
      kind: sticker.kind as StickerKind,
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      fromPageId: pageId,
      stickerId: sticker.id,
      isPreview: sticker.isPreview,
    };
    dragRef.current = next;
    setDrag(next);
  };

  const removeSticker = (pageId: string, sticker: PreviewPlacedSticker) => {
    if (!sticker.isPreview) { book.remove(pageId, sticker.id); return; }
    setPreviewStickers((prev) => ({
      ...prev,
      [pageId]: (prev[pageId] ?? []).filter((item) => item.id !== sticker.id),
    }));
  };

  const FLIP_IGNORE = 'button, textarea, .g-placed-sticker, .g-snap';
  const onLeafClick = (side: 'left' | 'right', e: MouseEvent) => {
    if (dragRef.current || (e.target as HTMLElement).closest(FLIP_IGNORE)) return;
    if (single) return;                                       // xem từng trang: lật bằng vuốt hoặc nút mũi tên
    turn(side === 'right' ? 1 : -1);
  };

  const onSpreadPointerDown = (e: PointerEvent) => {
    if (dragRef.current || (e.target as HTMLElement).closest('button, textarea, .g-placed-sticker')) return;
    dragStart.current = { x: e.clientX, y: e.clientY };
  };

  const onSpreadPointerUp = (e: PointerEvent) => {
    const start = dragStart.current;
    dragStart.current = null;
    if (!start || dragRef.current) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1);
  };

  const placedMap: Record<string, PlacedStickerView[]> = (isFree ? free?.stickers : al.placedStickers) ?? {};
  const mergedForPage = (pageId: string): PreviewPlacedSticker[] => [
    ...(placedMap[pageId] ?? []),
    ...(previewStickers[pageId] ?? []).map((x) => ({ ...x, isPreview: true })),
  ];
  const renderLeaf = (leaf: Leaf | undefined) => {
    if (!leaf) return null;
    const stickerProps = { dragging: !!drag, onStartMoveSticker: startMoveStickerDrag, onRemoveSticker: removeSticker };
    if (leaf.kind === 'cover') return <CoverLeaf al={al} placed={mergedForPage('cover')} {...stickerProps} />;
    if (leaf.kind === 'end') return <BackEndPage al={al} />;
    if (leaf.kind === 'page') {
      return <MemoryLeaf key={pageIdOf(leaf)!} p={leaf.page} part={leaf.part} pageIdx={leaf.idx} placed={mergedForPage(pageIdOf(leaf)!)} a={a} {...stickerProps} />;
    }
    if (!free) return null;
    if (leaf.kind === 'free-end') return <FreeEndLeaf />;
    const freeProps = {
      view: free, a, placed: mergedForPage(pageIdOf(leaf)!), onEditNote: (pageId: string, noteId: string) => setEditing({ pageId, noteId }), ...stickerProps,
    };
    if (leaf.kind === 'free-cover') return <FreeCoverLeaf {...freeProps} message={viewer ? null : s.albumMessage} />;
    return <FreePageLeaf key={leaf.page} {...freeProps} page={leaf.page} onOpen={(id, decorate) => { setEditing(null); setViewer({ id, decorate }); }} />;
  };

  const addNote = () => {
    // đang mở hai trang thì dán lên trang bên phải (nếu có), không thì trang bên trái
    const pageId = pageIdOf(right) ?? pageIdOf(left);
    if (!pageId) return;
    const noteId = a.freeNoteAdd(pageId);
    if (noteId) { setFreeNotice(null); setEditing({ pageId, noteId }); } else setFreeNotice(PHOTO_TEXT.notes_full);
  };
  const viewed = viewer ? free?.items.find((p) => p.id === viewer.id) : undefined;
  const editedNote = editing ? free?.notes[editing.pageId]?.find((n) => n.id === editing.noteId) : undefined;

  const pagesRestored = al.pagesRestored ?? 0;
  const iapPacks = al.iapPacks ?? [];
  const savedStyle: AlbumStyle = al.albumStyle ?? {
    paperColor: 'cream',
    paperPattern: 'dots',
    coverTheme: 'classic',
    washiStyle: 'amber',
  };
  const effectiveStyle: AlbumStyle = previewStyle ? { ...savedStyle, ...previewStyle } : savedStyle;

  const clearPreview = () => {
    setPreviewStyle(null);
    setPreviewMeta(null);
    setPreviewStickers({});
  };

  const renderStyleOptions = (
    title: string,
    options: readonly StyleOption[],
    activeId: string,
    key: keyof AlbumStyle,
    isPattern = false,
  ) => (
    <div class="g-style-group">
      <span class="g-style-group-label">{title}</span>
      <div class="g-style-options">
        {options.map((opt) => {
          const unlocked = isUnlocked(opt.unlock, pagesRestored, iapPacks);
          const active = activeId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              class={`g-style-chip ${active ? 'active' : ''} ${!unlocked ? 'locked' : ''} ${active && !unlocked ? 'previewing' : ''}`}
              title={unlocked ? opt.label : `${opt.label} — Bấm để xem thử`}
              aria-label={opt.label}
              aria-pressed={active}
              onClick={() => {
                if (!unlocked) {
                  setPreviewStyle((prev) => ({ ...(prev ?? {}), [key]: opt.id }));
                  setPreviewMeta({ label: opt.label, rule: opt.unlock });
                  return;
                }
                if (previewStyle && key in previewStyle) {
                  const next = { ...previewStyle };
                  delete next[key];
                  if (Object.keys(next).length === 0) {
                    setPreviewStyle(null);
                    setPreviewMeta(null);
                  } else {
                    setPreviewStyle(next);
                  }
                }
                a.albumSetStyle({ [key]: opt.id });
              }}
            >
              <span
                class={`g-style-swatch ${isPattern ? 'pattern' : ''}`}
                style={{ background: opt.swatch, backgroundSize: isPattern ? '10px 10px' : undefined }}
              />
              <span class="g-style-name">{opt.label}</span>
              {!unlocked && (
                <span class={`g-lock-tag ${opt.unlock.type === 'iap' ? 'iap' : 'milestone'}`}>
                  {opt.unlock.type === 'iap' ? <StampSvg size={11} /> : opt.unlock.type === 'milestone' ? `${opt.unlock.pagesRequired}T` : ''}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  /** Chân trang trên giấy: số trang, kèm nút ‹ › (sổ ảnh tự chụp: mọi máy; Kỷ niệm: máy cảm ứng, máy tính còn góc giấy lật). */
  const arrows = isFree || touch;
  const arrow = (dir: 1 | -1) => (
    <button type="button" class={`g-leaf-arrow ${dir > 0 ? 'next' : 'prev'}`} data-act={isFree ? (dir > 0 ? 'free-next' : 'free-prev') : (dir > 0 ? 'album-turn-next' : 'album-turn-prev')}
      aria-label={dir > 0 ? PHOTO_TEXT.next_page : PHOTO_TEXT.prev_page} disabled={dir > 0 ? !canNext : !canPrev} onClick={(e) => { e.stopPropagation(); turn(dir); }}>
      {dir > 0 ? '›' : '‹'}
    </button>
  );
  const foot = (side: 'left' | 'right') => (
    <div class="g-leaf-foot">
      {side === 'left' && arrows && arrow(-1)}
      <span class="g-folio" data-testid={isFree ? 'free-folio' : 'album-folio'} data-side={side}>{at + (side === 'left' ? 1 : 2)}/{leaves.length}</span>
      {(side === 'right' || single) && arrows && arrow(1)}
    </div>
  );

  const bookClasses = [
    'g-panel g-album g-album-book',
    isFree ? `g-album-free ${single ? 'is-single' : ''}` : '',
    tour ? `has-tour tour-${tour}` : '',
    `theme-${effectiveStyle.coverTheme}`,
    `paper-${effectiveStyle.paperColor}`,
    `pattern-${effectiveStyle.paperPattern}`,
    `washi-${effectiveStyle.washiStyle}`,
  ].join(' ');

  return (
    <>
      <Pop class={bookClasses} testid="panel-album">
        <header class="g-album-head" ref={headRef}>
          <div class="g-album-title-group">{tabs}</div>
          <div class="g-album-header-actions">
            {isFree && (
              <button type="button" class="g-free-add-note" data-act="free-add-note" aria-label={PHOTO_TEXT.add_note} title={PHOTO_TEXT.add_note} disabled={!pageIdOf(left) && !pageIdOf(right)} onClick={addNote}>
                {PHOTO_TEXT.add_note_button}
              </button>
            )}
            <button
              type="button"
              class={`g-decor-toggle ${decorOpen ? 'is-active' : ''}`}
              data-act="album-decor-toggle"
              aria-expanded={decorOpen}
              onClick={() => setDecorOpen((v) => !v)}
            >
              Trang trí {decorOpen ? '▴' : '▾'}
            </button>
            <button type="button" class="g-iap-shop-btn g-album-icon-btn" data-act="open-iap-shop" aria-label="Cửa hàng" title="Cửa hàng" onClick={() => setShopOpen(true)}>
              <ShopBagSvg size={20} />
            </button>
            <button type="button" class="g-album-close-btn g-album-icon-btn" data-act="close" aria-label="Đóng" title="Đóng" onClick={a.closePanel}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </header>
        {tour && <AlbumTour beat={tour} recall={s.albumRecall ?? null} onSkip={a.albumTourSkip} />}
      <div class="g-album-stage">
        <div class="g-album-overlays">
          {decorOpen && (
            <div class="g-decor-bar">
              <div class="g-tool-tabs g-tool-tabs-row">
                <button type="button" aria-pressed={toolTab === 'stickers'} class={`g-tool-tab ${toolTab === 'stickers' ? 'is-active' : ''}`} onClick={() => setToolTab('stickers')}>Sticker</button>
                <button type="button" aria-pressed={toolTab === 'paper'} class={`g-tool-tab ${toolTab === 'paper' ? 'is-active' : ''}`} onClick={() => setToolTab('paper')}>Giấy</button>
              </div>
              {toolTab === 'stickers' ? (
                <div class="g-sticker-bar" data-testid="sticker-tray">
                  <div class="g-sticker-bar-list">
                    {STICKER_CATALOG.map((st) => {
                      const unlocked = isUnlocked(st.unlock, pagesRestored, iapPacks);
                      return (
                        <button
                          key={st.kind}
                          type="button"
                          class={`g-sticker-chip ${!unlocked ? 'locked' : ''}`}
                          title={
                            unlocked
                              ? `Kéo ${st.label} thả vào trang`
                              : `${st.label} — Bấm hoặc kéo thả lên trang để dán thử`
                          }
                          onPointerDown={(e) => {
                            if (!unlocked) {
                              const meta = { label: `Sticker "${st.label}"`, rule: st.unlock };
                              if (e.pointerType !== 'touch') setPreviewMeta(meta);   // ngón tay: có thể chỉ đang vuốt thanh sticker → chờ dán thật
                              startNewStickerDrag(st.kind, e, true, meta);
                              return;
                            }
                            startNewStickerDrag(st.kind, e, false);
                          }}
                        >
                          <AlbumSticker kind={st.kind} />
                          {!unlocked && (
                            <span class={`g-chip-lock ${st.unlock.type === 'iap' ? 'iap' : 'milestone'}`}>
                              {st.unlock.type === 'iap' ? <StampSvg size={10} /> : st.unlock.type === 'milestone' ? `${st.unlock.pagesRequired}T` : ''}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div class="g-paper-bar" data-testid="paper-customizer">
                  {renderStyleOptions('Màu', PAPER_COLORS, effectiveStyle.paperColor, 'paperColor')}
                  {renderStyleOptions('Kiểu', PAPER_PATTERNS, effectiveStyle.paperPattern, 'paperPattern', true)}
                  {renderStyleOptions('Bìa', COVER_THEMES, effectiveStyle.coverTheme, 'coverTheme')}
                  {renderStyleOptions('Băng', WASHI_STYLES, effectiveStyle.washiStyle, 'washiStyle')}
                </div>
              )}
            </div>
          )}
          {(previewMeta || previewStickerCount > 0) && (
            <div class="g-preview-banner" role="status">
              <span class="g-preview-text">
                Đang xem thử trực tiếp trên sổ
                {previewMeta ? <>: <strong>{previewMeta.label}</strong></> : null}
                {previewStickerCount > 0 ? <> · {previewStickerCount} sticker dán thử</> : null}
              </span>
              <div class="g-preview-actions">
                {previewMeta?.rule.type === 'milestone' ? (
                  <span class="g-preview-milestone">
                    Hoàn thành {previewMeta.rule.pagesRequired} trang để mở ({pagesRestored}/{previewMeta.rule.pagesRequired})
                  </span>
                ) : (
                  <button
                    type="button"
                    class="g-preview-buy"
                    onClick={() => setShopOpen(true)}
                  >
                    <StampSvg size={13} /> Mở khóa tại Cửa hàng
                  </button>
                )}
                <button type="button" class="g-preview-exit" onClick={clearPreview}>Xóa đồ thử</button>
              </div>
            </div>
          )}
        </div>
        <div
          class="g-album-spread"
          onPointerDown={onSpreadPointerDown}
          onPointerUp={onSpreadPointerUp}
        >
          <div
            class={`g-album-leaf left ${canPrev && !single ? 'can-flip' : ''}`}
            onClick={(e) => onLeafClick('left', e)}
            title={canPrev ? 'Bấm hoặc kéo sang phải để lật lại' : undefined}
          >
            <div class="g-leaf-body">{renderLeaf(left)}</div>
            {foot('left')}
            {canPrev && !single && <span class="g-page-corner prev" data-act="album-prev" aria-label="Lật lại trang trước" />}
          </div>
          {!single && (
            <>
              <div class="g-album-spine" aria-hidden="true" />
              <div
                class={`g-album-leaf right ${canNext ? 'can-flip' : ''}`}
                onClick={(e) => onLeafClick('right', e)}
                title={canNext ? 'Bấm hoặc kéo sang trái để lật tiếp' : undefined}
              >
                <div class="g-leaf-body">{renderLeaf(right)}</div>
                {foot('right')}
                {canNext && <span class="g-page-corner next" data-act="album-next" aria-label="Lật sang trang sau" />}
              </div>
            </>
          )}
          {flip && (
            <div key={flip.key} class={`g-album-flipper ${flip.dir}`} aria-hidden="true">
              <div class="g-album-flipper-face" />
            </div>
          )}
        </div>
        {freeNotice && <em class="g-free-notice" role="status">{freeNotice}</em>}
      </div>
      {editing && editedNote && <FreeNoteEditor key={editing.noteId} pageId={editing.pageId} note={editedNote} a={a} onClose={() => setEditing(null)} />}
      {viewer && viewed && free && (
        <FreePhotoViewer key={viewed.id} photo={viewed} view={free} albumStyle={al.albumStyle ?? { paperColor: 'cream', paperPattern: 'dots', coverTheme: 'classic', washiStyle: 'amber' }} a={a} message={s.albumMessage} startDecorating={viewer.decorate} pagesRestored={pagesRestored} iapPacks={iapPacks} onClose={() => setViewer(null)} />
      )}
      {drag && (
        <div class="g-sticker-ghost" style={{ left: `${drag.x}px`, top: `${drag.y}px` }}>
          <AlbumSticker kind={drag.kind} rotate={-6} />
        </div>
      )}
    </Pop>
    {shopOpen && (
      <AlbumStudioModal
        baseStyle={effectiveStyle}
        pagesRestored={pagesRestored}
        iapPacks={iapPacks}
        wallet={s.cosmetics?.wallet}
        onPurchase={(t) => a.albumPurchase(t)}
        onClose={() => setShopOpen(false)}
        onApplyToAlbum={(style, stickers) => {
          setPreviewStyle(style);
          const targetPageId = pageIdOf(right) ?? pageIdOf(left) ?? (isFree ? COVER_PAGE_ID : 'cover');
          if (stickers.length > 0) {
            setPreviewStickers((prev) => ({
              ...prev,
              [targetPageId]: stickers.map((stk, i) => ({
                ...stk,
                id: `prv-st-${i}-${Date.now()}`,
              })),
            }));
          }
          setPreviewMeta({ label: 'Bộ trang trí từ Cửa hàng', rule: { type: 'iap', packId: 'pack_vip' } });
        }}
      />
    )}
    </>
  );
}
