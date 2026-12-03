import { RENDER_QUALITY } from '../config/mobile';

/**
 * Hồ sơ độ nét hiện hành. Điện thoại = pointer chính là ngón tay và không rê chuột được.
 * `?quality=mobile|desktop` ép hồ sơ — CHỈ ở bản test (`__DEV_TOOLS__`), bản production bỏ hẳn.
 */
export function renderQuality(): { phone: boolean; maxPixelRatio: number; sunShadowSize: number; particleScale: number } {
  let phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;
  if (__DEV_TOOLS__ && typeof location !== 'undefined') {
    const q = new URLSearchParams(location.search).get('quality');
    if (q === 'mobile') phone = true;
    else if (q === 'desktop') phone = false;
  }
  const p = phone ? RENDER_QUALITY.phone : RENDER_QUALITY.desktop;
  return { phone, ...p };
}

/** Độ nét cho renderer: min(dpr, trần theo hồ sơ, trần riêng của chỗ gọi nếu có). Mọi `setPixelRatio` phải đi qua đây. */
export function clampedPixelRatio(extraMax = Infinity): number {
  const dpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1;
  return Math.min(dpr, renderQuality().maxPixelRatio, extraMax);
}
