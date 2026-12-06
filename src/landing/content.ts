/** Chữ của landing. Chi tiết nhân vật/cảnh lấy từ game (src/actors/character/presets.ts, src/content/days/*). Ảnh kỷ vật nằm ở public/landing/. */
import { CONSENT_FILL } from '../config/consent';

export interface Memory { key: string; alt: string; date: string; title: string; story: string }

export const MEMORIES: readonly Memory[] = [
  { key: 'classroom', alt: 'Cảnh chơi trong lớp học khi cả nhóm đứng cạnh những dãy bàn gỗ.', date: 'Lớp 6 · 2014', title: 'Mật lệnh số 01', story: 'Đức chuyền một mẩu giấy gấp tư đầy ký hiệu. Chưa kịp giải, Châu Tổng đã lấy bút bi đỏ sửa lỗi chính tả trên đó.' },
  { key: 'rain', alt: 'Nhóm bạn đứng trú dưới mái hiên trường trong game.', date: 'Lớp 7 · 2015', title: 'Thuyền giấy', story: 'Mưa rào, cả nhóm trú dưới mái hiên. Mỗi đứa gấp một chiếc thuyền, viết điều ước lên cánh buồm rồi thả xuống rãnh nước.' },
  { key: 'base', alt: 'Khu đất sau trường với ghế gỗ và tán cây xanh trong game.', date: 'Lớp 7 · 2016', title: 'Căn cứ bí mật', story: 'Một góc đất sau trường, một tấm biển gỗ viết bút lông nguệch ngoạc và cuốn sổ bìa xanh ghi năm điều luật của cả nhóm.' },
  { key: 'tree', alt: 'Gốc cây giữa sân trường, nơi nhóm hẹn chụp ảnh trong game.', date: 'Cuối lớp 7 · 2016', title: 'Tấm ảnh dưới gốc phượng', story: 'Mưa vừa tạnh, cầu vồng còn đó. Cả nhóm ra gốc phượng, bấm hẹn giờ rồi chạy vào cho kịp khung hình.' },
];
export const MEMORY_BUTTONS = ['Mật lệnh', 'Thuyền giấy', 'Biển gỗ', 'Ảnh nhóm'] as const;

export const FRIENDS: readonly [name: string, note: string][] = [
  ['Đức', 'Lúc nào cũng có vài viên bi trong túi.'],
  ['Minh Châu', 'Cầm bút bi đỏ, thấy lỗi chính tả là sửa.'],
  ['Quân', 'Đi đâu cũng ôm theo quả bóng.'],
  ['Hạ', 'Hay ngồi vẽ vào cuốn sổ của mình.'],
];

export const TEXT = {
  heroAlt: 'Năm nhân vật mặc đồng phục, quàng khăn đỏ, đứng cạnh nhau dưới cầu vồng trên sân trường.',
  lead: 'Game phiêu lưu 3D về nhóm bạn ở trường, chơi ngay trên trình duyệt.',
  cta: 'Chơi ngay',
  login: 'Đăng nhập',
  resume: 'Chơi tiếp',
  logout: 'Đăng xuất',
  memoryTitle: 'Hộp kỷ vật',
  memoryLine: 'Bốn món đồ, bốn trang ký ức trong game.',
  friendsTitle: 'Lưu bút',
  friendsLine: 'Bốn người bạn bạn sẽ gặp trong game.',
  projectTitle: 'Nhóm làm game',
  project1: `Tụi mình là ${CONSENT_FILL.group}, nhóm sinh viên Đại học Kinh tế TP. Hồ Chí Minh (UEH).`,
  project2: 'Vùng Ký Ức là dự án môn học của nhóm.',
  endingTitle: 'Về lại sân trường',
  endingLine: 'Máy tính dùng bàn phím và chuột. Điện thoại xoay ngang để chơi.',
} as const;
