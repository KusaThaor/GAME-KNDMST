/**
 * NPC nền sân trường Trang 1–4 (PROPOSED — chủ dự án xem rồi chỉnh): ai đứng đâu, vào buổi nào, trông ra sao.
 * Dựng hình: src/world/dressing/bgFigure.ts · hành vi: src/world/dressing/sets/m1_background_npcs.ts.
 * Toạ độ: mét, x sang đông, z về nam; facing 0 = nhìn nam (+z), π/2 = nhìn đông.
 * Sửa vị trí xong chạy `tests/unit/backgroundNpcs.test.ts`: test kiểm tường, marker cốt truyện và máy ảnh.
 */
import type { CharacterId, HairStyle } from '../actors/character/presets';

/** class_time = đang giờ học (sân chỉ còn thầy cô) · recess = giờ ra chơi (lớp trống) · after_school = tan trường · rain_recess = mưa, ai cũng ở dưới mái. */
export type BgScene = 'recess' | 'class_time' | 'after_school' | 'rain_recess';

export interface BgLook {
  /** Khung dáng lấy từ bộ nhân vật chính (bề ngang, màu cặp). */
  base: CharacterId;
  hair: HairStyle;
  hairColor: string;
  shirt?: string;
  trousers?: string;
  /** Cô giáo mặc áo dài (thêm hai tà). */
  aodai?: boolean;
}

export interface BgNpcSpec {
  id: string;
  role: 'student' | 'teacher';
  pose: 'stand' | 'sit' | 'walk';
  x: number;
  z: number;
  facing: number;
  look: BgLook;
  /** Học sinh: đeo cặp hoặc cầm vở. Thầy cô luôn cầm giáo án. */
  carry?: 'bag' | 'book';
  /** Cùng `chat` = một nhóm đứng nói chuyện, thay phiên nhau nói. */
  chat?: string;
  /** Lộ trình đi dạo khép kín (pose 'walk'); điểm đầu trùng x/z. */
  path?: readonly { x: number; z: number; pause: number }[];
  speed?: number;
  when: readonly BgScene[];
}

const PI = Math.PI;
const student = (base: CharacterId, hair: HairStyle, hairColor = '#231c1a'): BgLook => ({ base, hair, hairColor });
const maleTeacher = (shirt: string, trousers: string): BgLook => ({ base: 'player1', hair: 'side_part', hairColor: '#1f1a1a', shirt, trousers });
const femaleTeacher = (shirt: string, hair: HairStyle = 'ponytail_low'): BgLook => ({ base: 'player2', hair, hairColor: '#2a1f1d', shirt, trousers: '#f4f1ea', aodai: true });
const walk = (...pts: [number, number, number][]) => pts.map(([x, z, pause]) => ({ x, z, pause }));

export const BG_NPC_ROSTER: readonly BgNpcSpec[] = [
  // ---- giờ ra chơi (ngoài trời) ----
  { id: 'bg_student_phuong_1', role: 'student', pose: 'stand', x: -13.55, z: -8.35, facing: 1.2, look: student('player1', 'short_fringe'), carry: 'bag', chat: 'phuong', when: ['recess'] },
  { id: 'bg_student_phuong_2', role: 'student', pose: 'stand', x: -12.55, z: -8.85, facing: -0.35, look: student('player2', 'two_buns'), carry: 'book', chat: 'phuong', when: ['recess'] },
  { id: 'bg_student_phuong_3', role: 'student', pose: 'stand', x: -12.45, z: -7.9, facing: -2.1, look: student('ha', 'wavy_bob', '#2b211e'), carry: 'bag', chat: 'phuong', when: ['recess'] },
  // ghế đá gốc bàng
  { id: 'bg_student_bang_1', role: 'student', pose: 'stand', x: 15.9, z: -3.85, facing: -1.55, look: student('quan', 'spiky'), carry: 'bag', chat: 'bang', when: ['recess', 'after_school'] },
  { id: 'bg_student_bang_2', role: 'student', pose: 'stand', x: 14.8, z: -3.8, facing: 1.55, look: student('chau', 'ponytail_high'), carry: 'book', chat: 'bang', when: ['recess', 'after_school'] },
  // bảng tin trên hành lang
  { id: 'bg_student_board_1', role: 'student', pose: 'stand', x: 6.65, z: -21.4, facing: 2.55, look: student('player2', 'ponytail_low'), carry: 'bag', chat: 'board', when: ['recess', 'rain_recess'] },
  { id: 'bg_student_board_2', role: 'student', pose: 'stand', x: 9.25, z: -21.4, facing: -2.55, look: student('duc', 'side_part'), carry: 'book', chat: 'board', when: ['recess', 'rain_recess'] },
  // thầy cô nói chuyện với học sinh ở mép sân
  { id: 'bg_teacher_yard', role: 'teacher', pose: 'stand', x: 4.6, z: -16.4, facing: PI / 2, look: femaleTeacher('#c9ddef'), chat: 'yard', when: ['recess', 'class_time'] },
  { id: 'bg_student_yard_1', role: 'student', pose: 'stand', x: 5.65, z: -16.15, facing: -1.8, look: student('duc', 'short_fringe', '#2c2420'), carry: 'book', chat: 'yard', when: ['recess'] },
  // trước cổng
  { id: 'bg_teacher_gate', role: 'teacher', pose: 'stand', x: 3.7, z: 20.5, facing: 1.15, look: maleTeacher('#b9cfe6', '#3b4252'), chat: 'gate', when: ['recess', 'class_time', 'after_school'] },
  { id: 'bg_student_gate_1', role: 'student', pose: 'stand', x: 4.75, z: 20.95, facing: -1.95, look: student('player1', 'spiky', '#1f1a1a'), carry: 'bag', chat: 'gate', when: ['recess', 'after_school'] },
  { id: 'bg_student_gate_2', role: 'student', pose: 'stand', x: 11.6, z: 24.2, facing: 1.1, look: student('player2', 'wavy_bob'), carry: 'bag', chat: 'gate_e', when: ['after_school'] },
  { id: 'bg_student_gate_3', role: 'student', pose: 'stand', x: 12.55, z: 24.65, facing: -2.05, look: student('quan', 'side_part', '#2c2420'), carry: 'bag', chat: 'gate_e', when: ['after_school'] },
  // đi dạo chậm dọc hành lang
  {
    id: 'bg_teacher_walk_corridor', role: 'teacher', pose: 'walk', x: 11, z: -20.55, facing: PI / 2, look: maleTeacher('#e9e4d6', '#454a55'),
    path: walk([11, -20.55, 2.2], [17.5, -20.55, 2.6]), speed: 0.7, when: ['recess', 'class_time'],
  },
  {
    id: 'bg_student_walk_corridor', role: 'student', pose: 'walk', x: -27.5, z: -20.5, facing: PI / 2, look: student('chau', 'ponytail_low'), carry: 'bag',
    path: walk([-27.5, -20.5, 1.8], [-19.5, -20.5, 1.4]), speed: 0.9, when: ['recess'],
  },

  // thêm cho sân đông hơn (chủ dự án yêu cầu 29/11): ghế đá phía bắc, ghế đá phía đông, hàng cây phía tây
  { id: 'bg_student_north_1', role: 'student', pose: 'stand', x: -7.25, z: -10.75, facing: 1.75, look: student('duc', 'short_fringe'), carry: 'book', chat: 'north', when: ['recess', 'after_school'] },
  { id: 'bg_student_north_2', role: 'student', pose: 'stand', x: -6.2, z: -10.95, facing: -1.4, look: student('player2', 'ponytail_high', '#2b211e'), carry: 'bag', chat: 'north', when: ['recess', 'after_school'] },
  { id: 'bg_student_east_1', role: 'student', pose: 'stand', x: 21.85, z: 3.35, facing: -0.7, look: student('chau', 'two_buns'), carry: 'bag', chat: 'east', when: ['recess', 'after_school'] },
  { id: 'bg_student_east_2', role: 'student', pose: 'stand', x: 21.9, z: 4.65, facing: -2.45, look: student('ha', 'wavy_bob'), carry: 'book', chat: 'east', when: ['recess', 'after_school'] },
  { id: 'bg_student_east_3', role: 'student', pose: 'stand', x: 20.85, z: 4.0, facing: PI / 2, look: student('player1', 'spiky'), carry: 'bag', chat: 'east', when: ['recess', 'after_school'] },
  { id: 'bg_student_wtree_1', role: 'student', pose: 'stand', x: -27.3, z: -6.3, facing: 1.25, look: student('quan', 'side_part'), carry: 'bag', chat: 'wtree', when: ['recess', 'after_school'] },
  { id: 'bg_student_wtree_2', role: 'student', pose: 'stand', x: -26.3, z: -5.95, facing: -1.9, look: student('player2', 'ponytail_low', '#2c2420'), carry: 'book', chat: 'wtree', when: ['recess', 'after_school'] },

  // ---- tan trường (ngoài trời) ----
  { id: 'bg_student_west_1', role: 'student', pose: 'stand', x: -19.8, z: 4.2, facing: -0.9, look: student('player1', 'side_part'), carry: 'bag', chat: 'west', when: ['after_school'] },
  { id: 'bg_student_west_2', role: 'student', pose: 'stand', x: -20.75, z: 4.95, facing: 2.25, look: student('ha', 'ponytail_high'), carry: 'book', chat: 'west', when: ['after_school'] },
  {
    id: 'bg_student_walk_yard', role: 'student', pose: 'walk', x: 19.2, z: 8.5, facing: 0, look: student('quan', 'short_fringe'), carry: 'bag',
    path: walk([19.2, 8.5, 1.5], [19.2, 14.2, 1.8], [15.5, 14.2, 1.4], [19.2, 14.2, 0.6]), speed: 0.8, when: ['after_school'],
  },

  // ---- trời mưa: ngoài lớp chỉ còn vài người đứng trong hành lang (2 người ở bảng tin phía trên + 2 người dưới đây),
  //      xa chỗ năm đứa đứng trú: x −16…−11 ----
  { id: 'bg_student_eave_w1', role: 'student', pose: 'stand', x: -24.2, z: -21.35, facing: 0.75, look: student('duc', 'spiky'), carry: 'bag', chat: 'eave_w', when: ['rain_recess'] },
  { id: 'bg_student_eave_w2', role: 'student', pose: 'stand', x: -23.1, z: -21.35, facing: -0.75, look: student('chau', 'two_buns'), carry: 'book', chat: 'eave_w', when: ['rain_recess'] },

  // ---- trong lớp: thầy cô đứng cạnh bảng (+x), học sinh chỉ ngồi hai hàng cuối r1 (x −8,0) và r2 (x −6,3);
  //      chừa hàng đầu và bàn r2c1 cho năm đứa trong cảnh truyện ----
  { id: 'bg_teacher_class', role: 'teacher', pose: 'stand', x: -1.45, z: -27.75, facing: -PI / 2, look: femaleTeacher('#f1d9de', 'wavy_bob'), when: ['after_school', 'rain_recess'] },
  { id: 'bg_student_desk_1', role: 'student', pose: 'sit', x: -6.3, z: -25.7, facing: PI / 2, look: student('player2', 'ponytail_low'), carry: 'bag', when: ['after_school', 'rain_recess'] },
  { id: 'bg_student_desk_2', role: 'student', pose: 'sit', x: -6.3, z: -23.3, facing: PI / 2, look: student('player1', 'short_fringe'), carry: 'bag', when: ['after_school', 'rain_recess'] },
  { id: 'bg_student_desk_3', role: 'student', pose: 'sit', x: -8.0, z: -26.3, facing: PI / 2, look: student('ha', 'two_buns'), carry: 'bag', when: ['after_school', 'rain_recess'] },
  { id: 'bg_student_desk_4', role: 'student', pose: 'sit', x: -8.0, z: -23.9, facing: PI / 2, look: student('duc', 'side_part', '#2c2420'), carry: 'bag', when: ['after_school', 'rain_recess'] },
  { id: 'bg_student_desk_5', role: 'student', pose: 'sit', x: -8.0, z: -23.3, facing: PI / 2, look: student('chau', 'wavy_bob'), carry: 'bag', when: ['rain_recess'] },
];

/** Buổi mặc định theo Ngày, và các bước đổi buổi. */
const SCHEDULE: Record<string, { base: BgScene; steps?: Record<string, BgScene> }> = {
  'd.g06.01': {
    base: 'recess',
    // Vào lớp (sau khi mở cửa) và sau tiếng trống hết đá cầu = giờ học; "Mấy tháng sau…" trở đi là hoàng hôn tan học
    steps: {
      'q_m1_main_01.s01c': 'class_time', 'q_m1_main_01.s02': 'class_time', 'q_m1_main_01.s02b': 'class_time',
      'q_m1_main_01.s03b': 'class_time', 'q_m1_main_01.s03c': 'class_time', 'q_m1_main_01.s04': 'class_time',
      'q_m1_main_01.s05': 'after_school', 'q_m1_main_01.s06': 'after_school', 'q_m1_main_01.s07': 'after_school', 'q_m1_main_01.s08': 'after_school', 'q_m1_main_01.s08a': 'after_school', 'q_m1_main_01.s08b': 'after_school',
    },
  },
  'd.g07.01': { base: 'rain_recess' },
  'd.g07.02': { base: 'after_school' },
  'd.g07.03': { base: 'after_school', steps: { 'q_m1_main_05.s06': 'rain_recess' } },
};

export function bgSceneFor(dayId: string, stepId: string | null | undefined): BgScene {
  const day = SCHEDULE[dayId];
  return (stepId ? day?.steps?.[stepId] : undefined) ?? day?.base ?? 'recess';
}
