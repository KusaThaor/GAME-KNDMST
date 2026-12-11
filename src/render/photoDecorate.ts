/**
 * Vẽ bản "đã trang trí" của ảnh trong sổ bằng canvas: một tấm có khung, hoặc cả trang sổ.
 * Chỉ vẽ những gì được đưa vào (dữ liệu ĐÃ LƯU), nên sticker/giấy đang "xem thử" không lọt vào ảnh gửi đi.
 * Không dùng thư viện chụp DOM; không gửi gì lên server.
 */
import { FREE_WASHI_PAINT, type FreeFrameId, type FreeNoteStyleId } from '../config/photoMode';
import { cardLayout, CARD, exportScale, wrapText, type Rect } from '../systems/freePageExport';

const FONT = "'Patrick Hand', Nunito, sans-serif";
const PAGE_MARGIN = 20;
const QUALITY = 0.92;

export interface PaperArt { color: string; pattern: string; /** Giấy tối → mực viết đổi sang màu sáng. */ dark: boolean }
export interface CaptionArt { box: Rect; lines: string[]; style: FreeNoteStyleId; size: number; lineHeight: number }
export interface CardArt {
  width: number; height: number; frame: FreeFrameId; washi: string | null;
  image: Rect; photo: HTMLImageElement;
  caption: CaptionArt | null;
  /** `onPhoto`: đóng dấu ngày lên góc ảnh (như trong sổ) hay ghi dưới quote. */
  date: { text: string; x: number; y: number; onPhoto: boolean } | null;
}
/** Vật đặt trên trang: tâm (cx, cy), góc nghiêng theo độ. */
interface Placed { cx: number; cy: number; angle: number }
export interface PageArt {
  width: number; height: number; paper: PaperArt;
  cards: (Placed & { art: CardArt })[];
  notes: (Placed & { w: number; h: number; text: string; style: string })[];
  stickers: (Placed & { size: number; image: HTMLImageElement })[];
}

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Nạp đúng phần chữ cần dùng (bộ chữ tiếng Việt chỉ tải khi có chữ tiếng Việt). */
export async function loadHandFont(text: string): Promise<void> {
  await document.fonts?.load(`400 20px ${FONT}`, text || 'a').catch(() => undefined);
}

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('trình duyệt không vẽ được canvas');
  ctx.imageSmoothingQuality = 'high';
  return [canvas, ctx];
}

const toJpeg = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('không tạo được ảnh'))), 'image/jpeg', QUALITY));

function roundedPath(ctx: CanvasRenderingContext2D, r: Rect, radius: number): void {
  const k = Math.min(radius, r.w / 2, r.h / 2);
  ctx.beginPath();
  ctx.moveTo(r.x + k, r.y);
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, k);
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, k);
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y, k);
  ctx.arcTo(r.x, r.y, r.x + r.w, r.y, k);
  ctx.closePath();
}

function shadow(ctx: CanvasRenderingContext2D, scale: number, blur = 14, offsetY = 6, alpha = 0.26): void {
  ctx.shadowColor = `rgba(58, 44, 38, ${alpha})`;
  ctx.shadowBlur = blur * scale;                              // bóng không đi theo phép phóng của canvas
  ctx.shadowOffsetY = offsetY * scale;
}

function drawPaper(ctx: CanvasRenderingContext2D, w: number, h: number, paper: PaperArt): void {
  ctx.fillStyle = paper.color;
  ctx.fillRect(0, 0, w + 2, h + 2);                           // lấn mép: cỡ canvas làm tròn nên không để hở hàng pixel cuối
  const dots = (step: number, offset: number, radius: number, color: string) => {
    ctx.fillStyle = color;
    for (let y = offset + step / 2; y < h; y += step) for (let x = offset + step / 2; x < w; x += step) {
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }
  };
  if (paper.pattern === 'dots') dots(16, 0, 1, 'rgba(176,144,96,.3)');
  else if (paper.pattern === 'stars') { dots(32, 0, 1.5, 'rgba(242,181,58,.55)'); dots(32, 16, 1, 'rgba(242,181,58,.35)'); }
  else if (paper.pattern === 'floral') { dots(28, 0, 2.5, 'rgba(232,120,134,.28)'); dots(28, 14, 2, 'rgba(126,200,118,.26)'); }
  else if (paper.pattern === 'grid' || paper.pattern === 'lined') {
    const grid = paper.pattern === 'grid';
    ctx.fillStyle = grid ? 'rgba(130,105,75,.16)' : 'rgba(95,140,185,.24)';
    for (let y = grid ? 20 : 26; y < h; y += grid ? 20 : 26) ctx.fillRect(0, y, w, 1);
    if (grid) for (let x = 20; x < w; x += 20) ctx.fillRect(x, 0, 1, h);
  }
}

/** Băng dính nằm ngang giữa mép trên tấm ảnh. */
function drawTape(ctx: CanvasRenderingContext2D, id: string, centerX: number): void {
  const paint = FREE_WASHI_PAINT[id];
  if (!paint) return;
  ctx.save();
  ctx.translate(centerX, 0);
  ctx.rotate(-2 * Math.PI / 180);
  const r = { x: -34, y: -9, w: 68, h: 18 };
  ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h);
  if (paint.kind === 'gradient') {
    const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
    paint.colors.forEach((c, i) => g.addColorStop(i / Math.max(1, paint.colors.length - 1), c));
    ctx.fillStyle = g;
  } else ctx.fillStyle = paint.colors[0];
  ctx.fill();
  if (paint.kind === 'stripe') {
    ctx.save();
    ctx.clip();
    ctx.rotate((paint.angle ?? 45) * Math.PI / 180);
    ctx.fillStyle = paint.colors[1];
    for (let x = -80; x < 80; x += 10) ctx.fillRect(x, -60, 5, 120);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(58,44,38,.22)'; ctx.lineWidth = 1; ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.restore();
}

/** Khung (không có băng dính) trên một canvas riêng để đổ bóng ôm đúng viền răng cưa của tem. */
function frameLayer(art: CardArt, scale: number): HTMLCanvasElement {
  const [canvas, ctx] = canvasOf(art.width * scale, art.height * scale);
  ctx.scale(scale, scale);
  const all = { x: 0, y: 0, w: art.width, h: art.height };
  ctx.fillStyle = art.frame === 'classic' ? '#fbf1dc' : '#fffdf8';
  roundedPath(ctx, all, art.frame === 'rounded' ? 18 : 0);
  ctx.fill();
  if (art.frame === 'classic') {
    ctx.strokeStyle = '#8a5a32'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, art.width - 6, art.height - 6);
    ctx.strokeStyle = '#e9c987'; ctx.lineWidth = 1.5; ctx.strokeRect(8, 8, art.width - 16, art.height - 16);
  }
  if (art.frame === 'stamp') {
    ctx.strokeStyle = '#c46a4c'; ctx.lineWidth = 1.5; ctx.strokeRect(7, 7, art.width - 14, art.height - 14);
    ctx.globalCompositeOperation = 'destination-out';
    const punch = (x: number, y: number) => { ctx.beginPath(); ctx.arc(x, y, 3.8, 0, Math.PI * 2); ctx.fill(); };
    const cols = Math.max(1, Math.round(art.width / 14)), rows = Math.max(1, Math.round(art.height / 14));
    for (let i = 0; i <= cols; i++) { punch((i / cols) * art.width, 0); punch((i / cols) * art.width, art.height); }
    for (let i = 1; i < rows; i++) { punch(0, (i / rows) * art.height); punch(art.width, (i / rows) * art.height); }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ảnh giữ trọn (contain) trong ô ảnh
  ctx.save();
  roundedPath(ctx, art.image, art.frame === 'rounded' ? 13 : 0);
  ctx.clip();
  ctx.fillStyle = '#efe7d6';
  ctx.fill();
  const fit = Math.min(art.image.w / art.photo.naturalWidth, art.image.h / art.photo.naturalHeight);
  const w = art.photo.naturalWidth * fit, h = art.photo.naturalHeight * fit;
  ctx.drawImage(art.photo, art.image.x + (art.image.w - w) / 2, art.image.y + (art.image.h - h) / 2, w, h);
  ctx.restore();

  const c = art.caption;
  if (c?.lines.length) {
    ctx.font = `400 ${c.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (c.style === 'sticky') { ctx.fillStyle = '#fff3a0'; ctx.fillRect(c.box.x, c.box.y, c.box.w, c.box.h); }
    ctx.fillStyle = c.style === 'ink' ? '#22428c' : '#3a2c26';
    const top = c.box.y + (c.box.h - c.lines.length * c.lineHeight) / 2;
    c.lines.forEach((line, i) => ctx.fillText(line, c.box.x + c.box.w / 2, top + (i + 0.5) * c.lineHeight));
  }
  if (art.date) {
    ctx.font = `400 ${art.date.onPhoto ? 11.5 : 13}px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    if (art.date.onPhoto) { ctx.shadowColor = 'rgba(0,0,0,.9)'; ctx.shadowBlur = 3 * scale; ctx.fillStyle = '#fff6df'; } else ctx.fillStyle = 'rgba(58,44,38,.6)';
    ctx.fillText(art.date.text, art.date.x, art.date.y);
    ctx.shadowColor = 'transparent';
  }
  return canvas;
}

/** Vẽ một tấm ảnh có khung, tâm tại (cx, cy) theo đơn vị trang. */
function drawCard(ctx: CanvasRenderingContext2D, art: CardArt, at: Placed, scale: number): void {
  const layer = frameLayer(art, scale);
  ctx.save();
  ctx.translate(at.cx, at.cy);
  ctx.rotate(at.angle * Math.PI / 180);
  ctx.translate(-art.width / 2, -art.height / 2);
  ctx.save();
  shadow(ctx, scale);
  ctx.drawImage(layer, 0, 0, art.width, art.height);
  ctx.restore();
  if (art.washi) drawTape(ctx, art.washi, art.width / 2);
  ctx.restore();
}

export interface CardRequest {
  photoUrl: string; frame: FreeFrameId; washi: string | null; caption: string; noteStyle: FreeNoteStyleId; date: string; tilt: number; paper: PaperArt;
}

/** "Ảnh có khung": một tấm ảnh kèm khung, băng dính, quote, ngày chụp, đặt trên nền giấy của quyển sổ. */
export async function renderCardImage(req: CardRequest): Promise<Blob> {
  const photo = await loadImage(req.photoUrl);
  await loadHandFont(req.caption + req.date);
  const size = req.noteStyle === 'caption' ? 19 : 21;
  const [, probe] = canvasOf(1, 1);
  probe.font = `400 ${size}px ${FONT}`;
  const lines = wrapText(req.caption, CARD.imageWidth - 16, (s) => probe.measureText(s).width, 5);
  const layout = cardLayout(req.frame, photo.naturalWidth / photo.naturalHeight, lines.length);
  const art: CardArt = {
    width: layout.width, height: layout.height, frame: req.frame, washi: req.washi, image: layout.image, photo,
    caption: layout.caption ? { box: layout.caption, lines, style: req.noteStyle, size, lineHeight: CARD.line } : null,
    date: { text: req.date, x: layout.image.x + layout.image.w - 2, y: layout.dateY, onPhoto: false },
  };
  const margin = 40;                                          // đủ chỗ cho tấm ảnh nghiêng, băng dính và bóng
  const width = layout.width + margin * 2, height = layout.height + margin * 2;
  const scale = exportScale(width, height, 1600);
  const [canvas, ctx] = canvasOf(width * scale, height * scale);
  ctx.scale(scale, scale);
  drawPaper(ctx, width, height, req.paper);
  drawCard(ctx, art, { cx: width / 2, cy: height / 2, angle: req.tilt }, scale);
  return toJpeg(canvas);
}

function drawNote(ctx: CanvasRenderingContext2D, n: PageArt['notes'][number], paper: PaperArt, scale: number): void {
  ctx.save();
  ctx.translate(n.cx, n.cy);
  ctx.rotate(n.angle * Math.PI / 180);
  const box = { x: -n.w / 2, y: -n.h / 2, w: n.w, h: n.h };
  if (n.style !== 'ink') {
    ctx.save();
    shadow(ctx, scale, 10, 5, 0.24);
    ctx.fillStyle = n.style === 'caption' ? '#fffdf8' : '#fff08e';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.restore();
  }
  const size = n.style === 'ink' ? 21 : n.style === 'caption' ? 16 : 17;
  ctx.font = `400 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = n.style === 'ink' ? (paper.dark ? '#c5d6ff' : '#22428c') : '#3a2c26';
  const lineHeight = size * 1.25;
  const lines = wrapText(n.text, Math.max(20, n.w - 20), (s) => ctx.measureText(s).width, Math.max(1, Math.floor((n.h - 6) / lineHeight)));
  const lift = n.style === 'caption' ? 5 : 0;                 // thẻ Polaroid chừa mép dưới dày hơn
  lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * lineHeight - lift));
  ctx.restore();
}

/** "Cả trang sổ": giấy + các tấm ảnh + ghi chú + sticker, đúng chỗ như đang thấy trên máy. */
export async function renderPageImage(page: PageArt): Promise<Blob> {
  // chừa lề quanh khung trang: tấm ảnh nghiêng, băng dính và bóng thường lấn ra ngoài một chút
  const width = page.width + PAGE_MARGIN * 2, height = page.height + PAGE_MARGIN * 2;
  const scale = exportScale(width, height, 1600);
  const [canvas, ctx] = canvasOf(width * scale, height * scale);
  ctx.scale(scale, scale);
  drawPaper(ctx, width, height, page.paper);
  ctx.translate(PAGE_MARGIN, PAGE_MARGIN);
  for (const c of page.cards) drawCard(ctx, c.art, c, scale);
  for (const n of page.notes) drawNote(ctx, n, page.paper, scale);
  for (const s of page.stickers) {
    ctx.save();
    ctx.translate(s.cx, s.cy);
    ctx.rotate(s.angle * Math.PI / 180);
    shadow(ctx, scale, 0, 2, 0.2);
    ctx.drawImage(s.image, -s.size / 2, -s.size / 2, s.size, s.size);
    ctx.restore();
  }
  return toJpeg(canvas);
}
