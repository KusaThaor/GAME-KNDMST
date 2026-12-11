/**
 * Gom dữ liệu để xuất ảnh đã trang trí. "Cả trang sổ" lấy VỊ TRÍ và CỠ đúng như trang đang hiện trên máy này
 * (mỗi cỡ màn xếp trang một kiểu), còn nội dung và màu giấy/băng dính lấy từ dữ liệu ĐÃ LƯU.
 */
import { useEffect, useState } from 'preact/hooks';
import { loadImage, loadHandFont, renderCardImage, renderPageImage, type CardArt, type PageArt, type PaperArt } from '../../../render/photoDecorate';
import { freePageId } from '../../../systems/freeAlbumLayout';
import { resolveWashi, wrapText, type Rect } from '../../../systems/freePageExport';
import type { AlbumStyle, FreePhotoView, FreePhotosView } from '../store';
import { PAPER_COLORS } from './albumCatalog';
import { photoDateLabel } from './freePhotoDate';

export type FreeExportKind = 'original' | 'card' | 'page';

export function paperOf(style: AlbumStyle): PaperArt {
  const color = PAPER_COLORS.find((c) => c.id === style.paperColor)?.swatch ?? PAPER_COLORS[0].swatch;
  return { color, pattern: style.paperPattern, dark: style.paperColor === 'midnight' };
}

export function renderCard(photo: FreePhotoView, style: AlbumStyle): Promise<Blob> {
  return renderCardImage({
    photoUrl: photo.url!, frame: photo.frame, washi: resolveWashi(photo.washi, style.washiStyle), caption: photo.caption,
    noteStyle: photo.noteStyle, date: photoDateLabel(photo.taken_at), tilt: photo.tilt, paper: paperOf(style),
  });
}

/** Ô của một phần tử con tính theo góc trong-viền của tấm ảnh (không tính phép xoay). */
function boxIn(card: HTMLElement, el: HTMLElement): Rect {
  let x = 0, y = 0;
  for (let node: HTMLElement | null = el; node && node !== card; node = node.offsetParent as HTMLElement | null) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x: x + card.clientLeft, y: y + card.clientTop, w: el.offsetWidth, h: el.offsetHeight };
}

async function cardFromDom(el: HTMLElement, photo: FreePhotoView, style: AlbumStyle): Promise<CardArt> {
  const image = boxIn(el, el.querySelector<HTMLElement>('.g-snap-img')!);
  const captionEl = el.querySelector<HTMLElement>('.g-snap-caption');
  const dateEl = el.querySelector<HTMLElement>('.g-snap-date');
  let caption: CardArt['caption'] = null;
  if (captionEl && photo.caption) {
    const css = getComputedStyle(captionEl);
    const size = parseFloat(css.fontSize) || 17;
    const lineHeight = size * 1.2;
    const box = boxIn(el, captionEl);
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.font = `400 ${size}px 'Patrick Hand', Nunito, sans-serif`;
    caption = { box, size, lineHeight, style: photo.noteStyle, lines: wrapText(photo.caption, box.w - 10, (s) => probe.measureText(s).width, 2) };
  }
  // dấu ngày chỉ vẽ khi trang trên máy này đang hiện nó (màn thấp thì ẩn)
  const dateShown = !!dateEl && getComputedStyle(dateEl).display !== 'none';
  return {
    width: el.offsetWidth, height: el.offsetHeight, frame: photo.frame, washi: resolveWashi(photo.washi, style.washiStyle),
    image, caption, photo: await loadImage(photo.url!),
    date: dateShown ? { text: photoDateLabel(photo.taken_at), x: image.x + image.w - 5, y: image.y + image.h - 5, onPhoto: true } : null,
  };
}

/** SVG của sticker → ảnh để vẽ lên canvas. */
async function stickerImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', '256');
  copy.setAttribute('height', '256');
  return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`);
}

export async function renderPage(page: number, view: FreePhotosView, style: AlbumStyle): Promise<Blob> {
  const pageId = freePageId(page);
  const section = document.querySelector<HTMLElement>(`.g-album-spread [data-drop-page="${pageId}"]`);
  if (!section) throw new Error('trang chưa hiện trên màn hình');
  const notes = view.notes[pageId] ?? [];
  await loadHandFont([...notes.map((n) => n.text), ...view.items.map((p) => p.caption + photoDateLabel(p.taken_at))].join(' '));
  const origin = section.getBoundingClientRect();
  const width = section.offsetWidth, height = section.offsetHeight;
  /** Tâm trên màn hình không đổi khi phần tử xoay quanh tâm → dùng được cho cả vật nghiêng. */
  const center = (el: Element) => {
    const r = el.getBoundingClientRect();
    const k = origin.width ? width / origin.width : 1;
    return { cx: (r.left + r.width / 2 - origin.left) * k, cy: (r.top + r.height / 2 - origin.top) * k };
  };
  const art: PageArt = { width, height, paper: paperOf(style), cards: [], notes: [], stickers: [] };
  for (const el of section.querySelectorAll<HTMLElement>('.g-snap.is-photo')) {
    const photo = view.items.find((p) => String(p.slot) === el.dataset.slot);
    if (!photo?.url) continue;
    art.cards.push({ ...center(el), angle: photo.tilt, art: await cardFromDom(el, photo, style) });
  }
  for (const note of notes) {
    if (!note.text.trim()) continue;
    const el = section.querySelector<HTMLElement>(`[data-note="${CSS.escape(note.id)}"]`);
    if (!el) continue;
    art.notes.push({ cx: (note.x / 100) * width, cy: (note.y / 100) * height, angle: note.tilt, w: el.offsetWidth, h: el.offsetHeight, text: note.text, style: note.style });
  }
  for (const sticker of view.stickers[pageId] ?? []) {      // chỉ sticker đã lưu — sticker "dán thử" không nằm trong danh sách này
    const svg = section.querySelector<SVGSVGElement>(`[data-sticker="${CSS.escape(sticker.id)}"] svg`);
    if (!svg) continue;
    art.stickers.push({ cx: (sticker.x / 100) * width, cy: (sticker.y / 100) * height, angle: sticker.rotate, size: svg.width.baseVal.value || 44, image: await stickerImage(svg) });
  }
  return renderPageImage(art);
}

export interface DecoratedState { status: 'idle' | 'busy' | 'ready' | 'error'; blob: Blob | null; url: string | null }

/**
 * Dựng SẴN bản trang trí ngay khi người chơi chọn: lúc bấm Chia sẻ ảnh phải có trong tay
 * (trình duyệt chỉ cho chia sẻ ngay trong cú bấm). `key` đổi (đổi trang trí) thì dựng lại; bản cũ không được gửi.
 */
export function useDecoratedExport(kind: FreeExportKind, key: string, render: () => Promise<Blob>): DecoratedState {
  const wanted = kind === 'original' ? '' : `${kind}|${key}`;
  const [done, setDone] = useState<{ key: string; blob: Blob | null; url: string | null } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    let url: string | null = null;
    const timer = window.setTimeout(() => {                    // gom các lần gõ chữ liên tiếp
      render().then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setDone({ key: wanted, blob, url });
      }).catch(() => { if (!cancelled) setDone({ key: wanted, blob: null, url: null }); });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [wanted]);
  if (!wanted) return { status: 'idle', blob: null, url: null };
  if (done?.key !== wanted) return { status: 'busy', blob: null, url: null };
  return done.blob ? { status: 'ready', blob: done.blob, url: done.url } : { status: 'error', blob: null, url: null };
}
