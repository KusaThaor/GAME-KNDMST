/** Chữ của landing — lấy nguyên từ bản nháp của chủ dự án (vung-ky-uc.html). Ảnh nằm ở public/landing/. */
export interface Memory { key: string; alt: string; date: string; title: string; story: string }

export const MEMORIES: readonly Memory[] = [
  { key: 'classroom', alt: 'Cảnh chơi trong lớp học khi cả nhóm đứng cạnh những dãy bàn gỗ.', date: 'Lớp 6 · 2014', title: 'Mật lệnh số 01', story: 'Đức chuyền qua một mẩu giấy gấp tư. Minh Châu mới liếc một cái đã rút bút đỏ ra. Mật lệnh còn chưa kịp giải mà đã bị bắt lỗi chính tả!' },
  { key: 'rain', alt: 'Nhóm bạn đứng trú dưới mái hiên trường trong game.', date: 'Lớp 7 · 2015', title: 'Thuyền giấy dưới mái hiên', story: 'Mưa giữ mấy đứa lại dưới mái hiên. Trên chiếc thuyền vừa gấp, còn chỗ cho một chữ ký và một điều ước.' },
  { key: 'base', alt: 'Khu đất sau trường với ghế gỗ và tán cây xanh trong game.', date: 'Lớp 7 · 2016', title: 'Căn cứ bí mật', story: 'Một góc đất sau trường, vài thanh gỗ và cả đám xúm vào. Từ hôm treo tấm biển lên, tụi mình có chỗ hẹn riêng.' },
  { key: 'tree', alt: 'Gốc cây giữa sân trường, nơi nhóm hẹn chụp ảnh trong game.', date: 'Cuối lớp 7 · 2016', title: 'Đủ năm đứa', story: 'Máy ảnh đã đặt dưới gốc phượng. Đứa bấm hẹn giờ phải chạy thật nhanh mới kịp đứng chung vào tấm hình.' },
];
export const MEMORY_BUTTONS = ['Mẩu mật lệnh', 'Thuyền giấy', 'Biển gỗ', 'Tấm ảnh nhóm'] as const;

export const FRIENDS: readonly [name: string, note: string][] = [
  ['Đức', 'Tí Nổ lúc nào cũng có vài viên bi trong túi.'],
  ['Minh Châu', 'Châu Tổng giữ bút đỏ. Mật lệnh cũng phải viết đúng chính tả.'],
  ['Quân', 'Bắp ít nói, hay ôm quả bóng rổ cũ. Cần khiêng gì là có mặt.'],
  ['Hạ', 'Mép vở của Mây đầy hình lá và những cánh phượng ép khô.'],
];

export const TEXT = {
  heroAlt: 'Dưới tán phượng, mấy đứa bạn thả thuyền giấy trên sân trường sau mưa.',
  heroCaption: 'Sau cơn mưa, sân trường còn thơm mùi phượng.',
  yardAlt: 'Sân trường buổi sáng trong game, nắng mới trải trên mặt sân.',
  yardCaption: 'Sân trường buổi sáng.',
  gateAlt: 'Cổng trường lúc hoàng hôn trong game.',
  gateCaption: 'Cổng trường lúc chiều tà.',
  lead: 'Hồi lớp 6, đứa nào đã chuyền cho bạn mẩu giấy gấp tư đầu tiên?',
  cta: 'Chơi ngay',
  login: 'Đã có tài khoản? Đăng nhập',
  resume: 'Chơi tiếp',
  logout: 'Đăng xuất',
  endingTitle: 'Về trường chơi một buổi',
  endingLine: '4 trang ký ức · Chơi ngay trên trình duyệt: máy tính dùng bàn phím và chuột, điện thoại xoay ngang',
  project1: 'Vùng Ký Ức là dự án môn học Khởi nghiệp đổi mới sáng tạo của một nhóm sinh viên Trường Đại học Kinh tế TP. Hồ Chí Minh (UEH).',
  project2: 'Trong game phiêu lưu 3D này, bạn được đi dọc hành lang, ghé lại căn cứ bí mật và đứng vào khung hình cùng cả nhóm.',
} as const;
