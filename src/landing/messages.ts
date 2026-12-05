import type { AuthError } from '../../shared/api';

/** Lỗi của /api/auth bằng tiếng Việt dễ hiểu. `locked` nói còn bao nhiêu phút. */
export function authMessage(error: AuthError, retryAfterS?: number): string {
  switch (error) {
    case 'bad_request': return 'Thông tin chưa hợp lệ. Bạn kiểm tra lại rồi thử nữa nhé.';
    case 'bad_username': return 'Tên đăng nhập gồm 3 đến 20 ký tự: chữ thường không dấu, số hoặc dấu gạch dưới, và không giống số điện thoại.';
    case 'bad_password': return 'Mật khẩu cần từ 8 đến 72 ký tự.';
    case 'consent_required': return 'Bạn cần tích ô xác nhận từ đủ 16 tuổi và ô đồng ý lưu tài khoản mới tạo được tài khoản.';
    case 'consent_outdated': return 'Thông báo vừa được cập nhật. Hãy tải lại trang rồi đọc và thử lại.';
    case 'username_taken': return 'Tên đăng nhập này đã có người dùng. Bạn thử tên khác nhé.';
    case 'wrong_credentials': return 'Tên đăng nhập hoặc mật khẩu chưa đúng.';
    case 'locked': {
      const min = Math.max(1, Math.ceil((retryAfterS ?? 900) / 60));
      return `Bạn đã nhập sai nhiều lần nên tên này tạm khóa. Thử lại sau khoảng ${min} phút.`;
    }
    case 'busy': return 'Máy chủ đang bận. Bạn đợi ít giây rồi thử lại nhé.';
    case 'unavailable': return 'Chưa kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại, hoặc chọn chơi thử không cần tài khoản.';
    case 'origin_not_allowed': return 'Địa chỉ trang này không được phép tạo tài khoản. Hãy mở game bằng đường dẫn chính thức.';
  }
}
