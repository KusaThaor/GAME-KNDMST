import { BOAT_SADNESS } from './rulebook';
/**
 * Cấu hình Cách 1 — Ký ức nhòe cuối mỗi Trang & các mảnh Điều 6 (lời hứa năm nào).
 * Cuối mỗi Trang (1→4), cảnh nhòe lại: người chơi tìm 1 đồ vật chốt trong cảnh 3D
 * để khơi lại giọng Player 23 tuổi và mở dần trang cuối Sổ luật (Điều 6) ở Phòng 2026.
 * Nội dung tự sự & mảnh Điều 6 thay đổi theo kết quả minigame / lựa chọn thật của người chơi.
 */
import type { DialogueLine } from '../content/types';
import type { SaveState } from '../core/save';

/**
 * Bật/tắt Ký ức nhòe cuối Trang (Cách 1) + mục Điều 6 trong Sổ luật.
 * 29/11: chủ dự án cho TẠM ẨN trên bản dev → false. Bật lại: đổi thành true (giữ nguyên toàn bộ logic & nội dung).
 */
export const MEMORY_RECALL_CONFIG = { enabled: false } as const;

export interface MemoryRecallDef {
  dayId: string;
  /** ID điểm tương tác 3D trong khu đang mở của Trang. */
  targetId: string;
  /** Nhãn điểm tương tác khi ký ức nhòe (hiện cạnh nút E). */
  promptLabel: string;
  /** Nhãn hiển thị ngắn ở góc trên khi ký ức nhòe. */
  label: string;
  /** Gợi ý hành động cho người chơi. */
  blurHint: string;
  /** Mục tiêu hiển thị trên HUD. */
  objective: string;
  /** Flag lưu trong SaveState.flags khi đã tìm thấy vật chốt. */
  recallFlag: string;
  /** Câu nghĩ của Player 23 tuổi ngay khi cảnh vừa nhòe đi. */
  blurThought: DialogueLine[];
  /** Câu tự sự mặc định của Player 23 tuổi khi chạm vào vật chốt & cảnh sáng màu trở lại. */
  adultReflection: DialogueLine[];
  /** Mảnh Điều 6 mặc định hiện ra trong Sổ luật ở Phòng 2026. */
  clause6Fragment: string;
}

export const CLAUSE_6_META = {
  title: 'Điều 6 — Lời hứa năm nào (Trang cuối bị nhòe)',
  subtitle: 'Mỗi Trang ký ức tìm lại được sẽ làm rõ dần một mảnh lời hứa của cả nhóm.',
} as const;

export const MEMORY_RECALL_BY_DAY: Record<string, MemoryRecallDef> = {
  'd.g06.01': {
    dayId: 'd.g06.01',
    targetId: 'itr.thcs.shuttle_bush',
    promptLabel: 'Nhặt lại quả cầu ký ức',
    label: 'Ký ức đang nhòe dần…',
    blurHint: 'Tìm lại quả cầu mắc cạnh bụi cây ở sân trường ({act:interact_bam})',
    objective: 'Tìm lại quả cầu mắc cạnh bụi cây để giữ rõ ký ức Trang 1',
    recallFlag: 'm1.recall.d.g06.01',
    blurThought: [
      { speaker: 'player', text: 'Khoan đã… mọi người đứng yên hết rồi, màu sân trường cũng nhạt dần…' },
      { speaker: 'player', text: 'Hình như mình quên mất chi tiết cuối cùng của buổi chiều hôm đó. Quả cầu bữa đó bay vào bụi cây gần vòng đá cầu thì phải.' },
    ],
    adultReflection: [
      { speaker: 'player', text: 'À… nhớ rồi. Bữa đó trễ giờ về mà không ai chịu bỏ cầu lại. Ai trễ hẹn cũng ráng chạy tới.' },
      { speaker: 'narrator', text: 'Một mảnh trang cuối trong Sổ luật Căn cứ vừa rõ nét trở lại.' },
    ],
    clause6Fragment: '6.1 · Trễ hẹn thì chịu phạt, nhưng không ai được bỏ cuộc giữa chừng.',
  },
  'd.g07.01': {
    dayId: 'd.g07.01',
    targetId: 'itr.thcs.gutter_end',
    promptLabel: 'Vớt chiếc thuyền giấy ký ức',
    label: 'Ký ức đang nhòe dần…',
    blurHint: 'Ra cuối rãnh nước tìm lại chiếc thuyền giấy ({act:interact_bam})',
    objective: 'Tìm chiếc thuyền giấy ở cuối rãnh nước để giữ rõ ký ức Trang 2',
    recallFlag: 'm1.recall.d.g07.01',
    blurThought: [
      { speaker: 'player', text: 'Tiếng mưa vừa tạnh mà khung cảnh lại mờ đi… mình suýt quên mất câu tụi mình viết trên cánh buồm.' },
    ],
    adultReflection: [
      { speaker: 'player', text: 'Hồi đó viết đại lên tờ giấy ô ly, vậy mà tưởng chuyện đi xa mấy cũng vẫn kể cho nhau nghe được.' },
      { speaker: 'narrator', text: 'Một mảnh trang cuối trong Sổ luật Căn cứ vừa rõ nét trở lại.' },
    ],
    clause6Fragment: '6.2 · Dù sau này học xa hay bận mấy, gặp lại vẫn phải kể chuyện lạ nhất.',
  },
  'd.g07.02': {
    dayId: 'd.g07.02',
    targetId: 'itr.thcs.old_table',
    promptLabel: 'Chạm lại chiếc bàn gỗ Căn cứ',
    label: 'Ký ức đang nhòe dần…',
    blurHint: 'Chạm vào chiếc bàn gỗ cũ ở Căn cứ ({act:interact_bam})',
    objective: 'Chạm vào bàn gỗ cũ ở Căn cứ để giữ rõ ký ức Trang 3',
    recallFlag: 'm1.recall.d.g07.02',
    blurThought: [
      { speaker: 'player', text: 'Mọi thứ trong Căn cứ lại nhạt màu… có cái bàn gỗ cũ mà tụi mình hì hục khiêng về từ bãi đất.' },
    ],
    adultReflection: [
      { speaker: 'player', text: 'Hồi đó Quân nói câu nghe nhẹ tênh: cần bê gì nặng thì cứ gọi. Giờ lớn rồi lại ngại mở lời.' },
      { speaker: 'narrator', text: 'Một mảnh trang cuối trong Sổ luật Căn cứ vừa rõ nét trở lại.' },
    ],
    clause6Fragment: '6.3 · Cần bê gì nặng thì gọi, không tự gánh một mình.',
  },
  'd.g07.03': {
    dayId: 'd.g07.03',
    targetId: 'itr.thcs.base_photo_wall',
    promptLabel: 'Nhìn lại tường ảnh kỷ niệm',
    label: 'Ký ức đang nhòe dần…',
    blurHint: 'Nhìn lại tường ảnh trong Căn cứ ({act:interact_bam})',
    objective: 'Nhìn lại tường ảnh trong Căn cứ để giữ rõ ký ức Trang 4',
    recallFlag: 'm1.recall.d.g07.03',
    blurThought: [
      { speaker: 'player', text: 'Ánh chiều vừa xuống thì cả nhóm lại mờ đi… bức tường dán ảnh ở góc chòi vẫn còn đó.' },
    ],
    adultReflection: [
      { speaker: 'player', text: 'Chụp ảnh thì phải đủ mặt cả năm đứa. Hóa ra lời hứa hồi lớp 7 vẫn còn nằm ở trang cuối cuốn sổ ngoài phòng 2026…' },
      { speaker: 'narrator', text: 'Một mảnh trang cuối trong Sổ luật Căn cứ vừa rõ nét trở lại.' },
    ],
    clause6Fragment: '6.4 · Chụp ảnh hay họp nhóm thì phải đủ năm đứa — được dời, không được hủy.',
  },
};

export const MEMORY_RECALL_ORDER: readonly MemoryRecallDef[] = [
  MEMORY_RECALL_BY_DAY['d.g06.01'],
  MEMORY_RECALL_BY_DAY['d.g07.01'],
  MEMORY_RECALL_BY_DAY['d.g07.02'],
  MEMORY_RECALL_BY_DAY['d.g07.03'],
];

const WISH_LABELS: Record<string, string> = {
  friendship: '“Mai mốt vẫn chơi chung vầy”',
  fun: '“Lớp 7 vui hơn lớp 6”',
  secret: 'một điều ước bí mật không nói ra',
};

const PHOTO_STYLE_LABELS: Record<string, string> = {
  playful: 'tạo dáng nhí nhố làm mặt hề',
  gentle: 'khoác vai cười tươi tự nhiên',
  deep: 'đứng nghiêm trang như ảnh thẻ',
};

/**
 * Cá nhân hóa câu tự sự Player 23 tuổi & mảnh Điều 6 dựa theo kết quả minigame và lựa chọn trong SaveState.
 */
export function resolveMemoryRecall(
  dayId: string,
  save?: Pick<SaveState, 'flags' | 'minigames_story' | 'story' | 'caro'>,
): { def: MemoryRecallDef; adultReflection: DialogueLine[]; clause6Fragment: string } | null {
  const def = MEMORY_RECALL_BY_DAY[dayId];
  if (!def) return null;

  const flags = save?.flags ?? {};
  const mg = save?.minigames_story ?? {};

  if (dayId === 'd.g06.01') {
    const footbag = mg['mg_footbag'];
    const line1 =
      footbag?.result === 'win'
        ? 'À… nhớ rồi. Bữa đó đá cầu ăn ý tới tận lúc trống vào lớp, trễ giờ về mà không ai chịu bỏ cầu lại.'
        : footbag?.result === 'lose'
          ? 'À… nhớ rồi. Quả cầu bay thẳng vô bụi cây làm cả đám cười bò đi mò, vậy mà trễ giờ vẫn ráng đứng chung.'
          : def.adultReflection[0].text;
    const frag =
      footbag?.result === 'win'
        ? '6.1 · Trễ hẹn thì chịu phạt, đá cầu hay họp nhóm cũng không bỏ cuộc giữa chừng.'
        : def.clause6Fragment;
    return {
      def,
      adultReflection: [{ speaker: 'player', text: line1 }, def.adultReflection[1]],
      clause6Fragment: frag,
    };
  }

  if (dayId === 'd.g07.01') {
    const boat = mg['mg_boat'];
    const wishRaw = typeof flags['m1.wish'] === 'string' ? flags['m1.wish'] : '';
    const wishText = (flags['m1.boat_sadness'] ? BOAT_SADNESS : WISH_LABELS)[wishRaw] ?? 'câu ước nhỏ xíu trên cánh buồm';
    const boatNote =
      boat?.result === 'win'
        ? 'Chiếc thuyền giấy bữa đó về đích đầu tiên giữa rãnh nước mưa,'
        : boat?.result === 'lose'
          ? 'Chiếc thuyền giấy bữa đó lật nhào ngay khúc cua cuối rãnh,'
          : 'Chiếc thuyền giấy ô ly bữa đó trôi theo rãnh nước mưa,';
    const line1 = `${boatNote} trên buồm còn ghi ${wishText}. Tưởng đi xa mấy cũng vẫn kể cho nhau nghe được.`;
    const frag = `6.2 · Nhớ lời ước ${wishText}: đi xa hay bận mấy, gặp lại vẫn kể chuyện cho nhau nghe.`;
    return {
      def,
      adultReflection: [{ speaker: 'player', text: line1 }, def.adultReflection[1]],
      clause6Fragment: frag,
    };
  }

  if (dayId === 'd.g07.02') {
    const baseName =
      typeof save?.story?.rulebook?.base_name === 'string' && save.story.rulebook.base_name.trim()
        ? save.story.rulebook.base_name.trim()
        : typeof flags['m1.base_name'] === 'string' && flags['m1.base_name'].trim()
          ? flags['m1.base_name'].trim()
          : 'Căn cứ';
    const line1 = `Hồi dựng "${baseName}", Quân nói câu nghe nhẹ tênh: cần bê gì nặng thì cứ gọi. Giờ lớn rồi lại hay tự gánh một mình.`;
    const frag = `6.3 · Ở "${baseName}" đã giao kèo: cần bê gì nặng thì gọi, không tự gánh một mình.`;
    return {
      def,
      adultReflection: [{ speaker: 'player', text: line1 }, def.adultReflection[1]],
      clause6Fragment: frag,
    };
  }

  if (dayId === 'd.g07.03') {
    const styleRaw = typeof flags['m1.group_photo_style'] === 'string' ? flags['m1.group_photo_style'] : '';
    const styleLabel = PHOTO_STYLE_LABELS[styleRaw];
    const line1 = styleLabel
      ? `Tấm hình cả năm đứa ${styleLabel} vẫn nằm đó. Hóa ra lời hứa hồi lớp 7 còn nguyên ở trang cuối cuốn sổ ngoài phòng 2026…`
      : def.adultReflection[0].text;
    const frag = styleLabel
      ? `6.4 · Chụp ảnh phải đủ năm đứa (như kiểu ${styleLabel} bữa đó) — được dời, không được hủy.`
      : def.clause6Fragment;
    return {
      def,
      adultReflection: [{ speaker: 'player', text: line1 }, def.adultReflection[1]],
      clause6Fragment: frag,
    };
  }

  return { def, adultReflection: def.adultReflection, clause6Fragment: def.clause6Fragment };
}
