/** Mã tạm của lần chơi (sessionStorage, mất khi đóng tab). Chưa có thì tạo; KHÔNG bao giờ ghi vào localStorage. */
export function getTmp(): string {
  try {
    const v = sessionStorage.getItem('vku.tmp');
    if (v) return v;
    const id = crypto.randomUUID();
    sessionStorage.setItem('vku.tmp', id);
    return id;
  } catch { return crypto.randomUUID(); }
}
