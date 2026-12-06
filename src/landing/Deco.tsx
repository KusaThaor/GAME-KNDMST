/** Họa tiết bưu thiếp / tem cổ cho landing và hộp thoại: SVG nội tuyến, không file ảnh, không đọc được bởi trình đọc màn hình (aria-hidden). */

/** Phong bì có dấu niêm. */
export function Envelope({ class: cls = 'lp-ico' }: { class?: string }) {
  return (
    <svg class={cls} viewBox="0 0 28 22" width="28" height="22" aria-hidden="true" focusable="false">
      <rect x="1.5" y="1.5" width="25" height="19" rx="2" fill="#f6ecd9" stroke="currentColor" stroke-width="2" />
      <path d="M2.5 3.5 14 13 25.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <path d="M2.5 19 10 11.2M25.5 19 18 11.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    </svg>
  );
}

/** Dấu bưu điện tròn kèm vài đường lượn sóng. */
export function Postmark({ top, bottom, class: cls = 'lp-postmark' }: { top: string; bottom: string; class?: string }) {
  return (
    <svg class={cls} viewBox="0 0 150 70" width="150" height="70" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
        <circle cx="35" cy="35" r="30" />
        <circle cx="35" cy="35" r="24" stroke-width="1.2" />
        <path d="M72 18q9-7 18 0t18 0 18 0 18 0" />
        <path d="M72 31q9-7 18 0t18 0 18 0 18 0" />
        <path d="M72 44q9-7 18 0t18 0 18 0 18 0" />
        <path d="M72 57q9-7 18 0t18 0 18 0 18 0" />
      </g>
      <g fill="currentColor" font-family="'Patrick Hand', 'Segoe UI', sans-serif" font-size="11" text-anchor="middle">
        <text x="35" y="31">{top}</text>
        <text x="35" y="45">{bottom}</text>
      </g>
    </svg>
  );
}

/** Dải thư hàng không (sọc chéo) làm viền. */
export function AirMail() {
  return <div class="lp-airmail" aria-hidden="true" />;
}
