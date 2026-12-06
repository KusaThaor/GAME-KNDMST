/** Luật "đọc hết mới được tick": hàm thuần, không đụng DOM. */

/** Cờ đã cuộn tới cuối: chỉ lên, không xuống trong một lần mở. */
export function latchReached(prev: boolean, visible: boolean): boolean {
  return prev || visible;
}

export interface IntroState { reached: boolean; read: boolean; agree: boolean }

export function introReady(s: IntroState): boolean {
  return s.reached && s.read && s.agree;
}

/** Chỉ khi đủ điều kiện mới gọi đếm → ghi → chuyển trang (đúng thứ tự). Trả false và không gọi gì nếu chưa đủ. */
export function confirmIntro(s: IntroState, a: { count: () => void; write: () => void; go: () => void }): boolean {
  if (!introReady(s)) return false;
  a.count();
  a.write();
  a.go();
  return true;
}

/** Các mục còn thiếu khi tạo tài khoản; rỗng = đủ. 'notice' = chưa cuộn hết thông báo. */
export function signupMissing(s: { reached: boolean; age16: boolean; account: boolean }): ('notice' | 'age16' | 'account')[] {
  const out: ('notice' | 'age16' | 'account')[] = [];
  if (!s.reached) out.push('notice');
  if (!s.age16) out.push('age16');
  if (!s.account) out.push('account');
  return out;
}
