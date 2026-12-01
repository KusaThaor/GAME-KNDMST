/** Nhãn ngày giờ chụp của ảnh trong sổ; ngày hỏng thì để trống. */
export function photoDateLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
