/**
 * Người chơi đang chơi theo cách nào. Chỉ giữ trên máy: cách chơi, mã ô lưu (server băm từ mã tài khoản) và lựa chọn nghiên cứu.
 * KHÔNG giữ tên đăng nhập, mật khẩu hay mã tài khoản. Phiên đăng nhập nằm ở cookie HttpOnly, code trang không đọc được.
 */
export type Identity = { mode: 'guest'; research?: boolean } | { mode: 'account'; slot: string; research: boolean };

export const IDENTITY_KEY = 'vku.identity';
const SLOT_RE = /^[0-9a-f]{16}$/;

export function readIdentity(): Identity | null {
  try {
    const v = JSON.parse(localStorage.getItem(IDENTITY_KEY) ?? 'null') as Record<string, unknown> | null;
    if (v?.mode === 'guest') return v.research === true ? { mode: 'guest', research: true } : { mode: 'guest' };
    if (v?.mode === 'account' && typeof v.slot === 'string' && SLOT_RE.test(v.slot)) return { mode: 'account', slot: v.slot, research: v.research === true };
  } catch { /* bộ nhớ bị chặn hoặc dữ liệu hỏng → coi như chưa chọn */ }
  return null;
}

/** Đổi cách chơi (khách ↔ tài khoản, đổi tài khoản) thì bỏ mã tạm của lần chơi, để số đếm của hai cách không dính vào nhau. */
const sameIdentity = (a: Identity | null, b: Identity | null) => a?.mode === b?.mode && saveSuffix(a) === saveSuffix(b)
  && (a?.research === true) === (b?.research === true);

export function writeIdentity(id: Identity | null): void {
  if (!sameIdentity(readIdentity(), id)) { try { sessionStorage.removeItem('vku.tmp'); } catch { /* bị chặn */ } }
  try {
    if (id) localStorage.setItem(IDENTITY_KEY, JSON.stringify(id));
    else localStorage.removeItem(IDENTITY_KEY);
  } catch { /* bị chặn */ }
}

/** Hậu tố khóa lưu tiến trình và ảnh: khách giữ khóa cũ (`htx.save`), mỗi tài khoản một ô riêng. */
export const saveSuffix = (id: Identity | null): string => (id?.mode === 'account' ? `.${id.slot}` : '');
