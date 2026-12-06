/** Họa tiết tem thư cho landing và hộp thoại: SVG nội tuyến, không file ảnh, không đọc được bởi trình đọc màn hình (aria-hidden). */

/** Phong bì (góc vuông). */
export function Envelope({ class: cls = 'lp-ico' }: { class?: string }) {
  return (
    <svg class={cls} viewBox="0 0 28 22" width="28" height="22" aria-hidden="true" focusable="false">
      <rect x="1.5" y="1.5" width="25" height="19" fill="#f6ecd9" stroke="currentColor" stroke-width="2" />
      <path d="M2.5 3.5 14 13 25.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" />
    </svg>
  );
}

/** Dấu bưu điện tròn: hai vòng, ba dòng chữ. */
export function Postmark({ top, middle, bottom, class: cls = 'lp-postmark' }: { top: string; middle: string; bottom: string; class?: string }) {
  return (
    <svg class={cls} viewBox="0 0 100 100" width="96" height="96" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor">
        <circle cx="50" cy="50" r="46" stroke-width="2.4" />
        <circle cx="50" cy="50" r="39" stroke-width="1.1" />
        <path d="M18 50h64" stroke-width="1" />
      </g>
      <g fill="currentColor" font-family="'Segoe UI', Nunito, sans-serif" font-weight="700" text-anchor="middle">
        <text x="50" y="42" font-size="13" letter-spacing="1.2">{top}</text>
        <text x="50" y="66" font-size="12" letter-spacing="1">{middle}</text>
        <text x="50" y="79" font-size="10" letter-spacing="1">{bottom}</text>
      </g>
    </svg>
  );
}

/** Dải sọc phong bì mảnh ở đầu trang. */
export function AirMail() {
  return <div class="lp-airmail" aria-hidden="true" />;
}
