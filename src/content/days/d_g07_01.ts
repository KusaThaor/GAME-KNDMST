/**
 * TRANG 2 (d.g07.01) — THUYỀN GIẤY DƯỚI MÁI HIÊN (Lớp 7, Đầu năm học 2015)
 * Kịch bản nguồn: KICH_BAN_DEMO_M1_M2_v1.md v1.4 & 01_NARRATIVE_AND_SCENES.md
 * Xưng hô: Đức xưng "mày - tao" với Player & Châu, "cậu - tớ" với Quân & Hạ (mới gặp); Châu xưng "tui - ông/bà"; Quân xưng "cậu - tớ"; Hạ xưng tên ("Hạ").
 * Chuẩn hóa N-01 (C1, C3, G-7).
 */
import type { AlbumEntry, Artifact, DialogueLine, MemoryDay, MemoryFragment, Quest } from '../types';

const meta = { owner: 'NARRATIVE_APPROVED', ownership_label: 'HUMAN_CANON', status: 'SPEC_READY', version: 'v1.4' } as const;

export const day: MemoryDay = {
  id: 'd.g07.01',
  title: 'Trang 2: Thuyền giấy dưới mái hiên',
  school_year_id: 'g07',
  map_id: 'map_thcs',
  map_variant: 'g07_rain',
  weather_by_step: {
    'q_m1_main_02.s08': 'rain_shower',
    'q_m1_main_02.s09': 'rain_shower',
    'q_m1_main_02.s10': 'rain_shower',
    'q_m1_main_02.s11': 'rain_shower',
    'q_m1_main_02.s01': 'rain_shower',
    'q_m1_main_02.s02': 'rain_shower',
    'q_m1_main_02.s06': 'rain_shower',
    'q_m1_main_02.s07': 'rain_shower',
    'q_m1_main_02.s04': 'rain_shower',
    'q_m1_main_02.s05': 'rain_shower',
  },
  open_zones: ['zone.thcs.corridor', 'zone.thcs.yard', 'zone.thcs.classroom'],
  spawn_point: 'spawn.thcs.yard',
  // Chưa giới thiệu thì không lộ tên Hạ (nhãn tương tác, bản đồ, máy ảnh); mở khi qua bước giới thiệu.
  name_masks: [{ actor: 'NPC_C', name: 'Bạn học nữ', until_step: 'q_m1_main_02.s09' }],
  anchor_artifact_id: 'art_m1_02',
  main_chain: ['q_m1_main_02'],
  side_quests: ['q_m1_ai_side_03'],
  daily_pool: [],
  npc_placements: [
    { actor: 'NPC_A', marker: 'spot.thcs.eave_1', motion: 'idle' },
    { actor: 'NPC_B', marker: 'spot.thcs.eave_2', motion: 'idle' },
    { actor: 'NPC_C', marker: 'spot.thcs.eave_3', motion: 'idle' },
    { actor: 'NPC_D', marker: 'spot.thcs.eave_4', motion: 'idle' },
  ],
  interactables: [
    { id: 'itr.thcs.gutter', label: 'Rãnh nước mái hiên', zone_id: 'zone.thcs.corridor', kind: 'marker' },
    { id: 'itr.thcs.gutter_end', label: 'Cuối rãnh nước', zone_id: 'zone.thcs.yard', kind: 'marker' },
    { id: 'itr.thcs.stone_bench', label: 'Ghế đá sân trường', zone_id: 'zone.thcs.yard', kind: 'object' },
    { id: 'itr.thcs.duty_spot', label: 'Chỗ trực nhật', zone_id: 'zone.thcs.yard', kind: 'object' },
  ],
  cameras: [{ id: 'cam.d0701.boats', marker: 'cam.thcs.gutter', fov: 40 }],
  album_page_id: 'page.d.g07.01',
  completion: 'main_chain',
};

function meetFriends(folding: boolean): DialogueLine[] {
  return [
    { speaker: 'player', text: folding ? 'Hình như hai cậu ấy đang gấp giấy.' : 'Hình như hai cậu ấy đang vẽ tranh.' },
    { speaker: 'NPC_A', text: folding
      ? 'Wow, có ngôi sao, hoa hồng với con hạc luôn nè. Hai cậu gấp hay thế! Xin tự giới thiệu, tớ là Đức.'
      : 'Tranh hai cậu vẽ đẹp ghê. Xin tự giới thiệu, tớ là Đức.' },
    { speaker: 'player', text: 'Mình là {player_name}. Cứ gọi bạn kia là Tí Nổ cũng được.' },
    { speaker: 'NPC_B', text: 'Còn tui là Châu. Hai người tên gì?' },
    { speaker: 'NPC_C', name_override: 'Bạn học nữ', text: 'Mình tên là Hạ.' },
    { speaker: 'NPC_D', name_override: 'Bạn nam', text: folding
      ? 'Còn tớ là Quân. Mà giấy là Hạ gấp, tớ chỉ đứng canh đồ với Hạ thôi.'
      : 'Còn tớ là Quân.' },
    { speaker: 'NPC_C', text: 'Hạ với Quân chung lớp. Hạ muốn đi vẽ cây cối mà mưa quá, không ra ngoài vẽ được.' },
    { speaker: 'NPC_D', text: 'Tớ đang chuẩn bị làm kèo đá bóng, xong giờ kẹt đây luôn.' },
    { speaker: 'NPC_A', text: 'Vậy Quân có chơi đá cầu không? Bữa nào đi chơi với tớ{g: và {player_name}|} đi.' },
    { speaker: 'NPC_D', text: 'Có, tớ cũng có chơi. Vậy bữa nào đi đá cầu đi. Xong {g:hai cậu|cậu} đi đá bóng với tớ.' },
    { speaker: 'NPC_B', text: folding
      ? 'Êi, mà có giấy nè, với trời đang mưa nữa. Bà có muốn đổi qua gấp thuyền giấy không?'
      : 'Êi, mà có giấy nè, với trời đang mưa nữa. Bà có muốn gấp thuyền giấy không?' },
    { speaker: 'NPC_B', text: 'Mưa chán quá, không đi chơi đâu được hết trơn.' },
    { speaker: 'NPC_C', text: folding
      ? 'Được, để Hạ lấy giấy ra. Nãy giờ Hạ gấp một mình cũng hơi chán rồi.'
      : 'Được, để Hạ lấy giấy ra. Nãy giờ Hạ vẽ mưa cũng hơi chán rồi.' },
    { speaker: 'player', text: 'Cho tớ chơi với.' },
    { speaker: 'NPC_C', text: 'Vậy mọi người gấp thuyền giấy rồi ghi nỗi buồn vào đây đi. Nghe nói thuyền trôi sẽ mang nỗi buồn đi xa đó.' },
    { speaker: 'NPC_B', text: 'Nghe lãng mạn thế.' },
    { speaker: 'NPC_A', text: 'Nghe ảo thế, mà cho tớ chơi chung với, chán quá à.' },
    { speaker: 'NPC_D', text: 'Vậy để tớ giữ đồ với giấy cho, không ai mà lấy mất được đồ tớ giữ cả.' },
  ];
}

export const quests: Quest[] = [
  {
    ...meta,
    id: 'q_m1_main_02',
    type: 'main',
    scope: 'm1',
    memory_day_id: 'd.g07.01',
    title: 'Thuyền giấy dưới mái hiên',
    blocks_main: true,
    steps: [
      {
        id: 'q_m1_main_02.s08',
        title_card: { id: 'tc_p2_c1', title: 'Lớp 7. Một chiều mưa.', subtitle: 'Giờ ra chơi, mưa đổ ào xuống sân.', duration_ms: 3000, backdrop: 'assets/backdrops/corridor_rain.jpg' },
        kind: 'cutscene',
        stage: [{ cue: 'motion', actor: 'NPC_A', motion: 'pose_wave', at: 'start' }],
        lines: [{ speaker: 'NPC_A', text: 'Êi mày ơi, chạy vào lẹ đi! Mưa ướt hết rồi.' }],
      },
      {
        id: 'q_m1_main_02.s01',
        kind: 'talk',
        with: 'NPC_A',
        objective: 'Chạy vào mái hiên và nói chuyện với Đức',
        lines: [
          { speaker: 'NPC_A', text: 'Tự nhiên mưa, ướt hết trơn.' },
          { speaker: 'NPC_A', text: 'Nghỉ hè chưa có đã gì hết mà giờ đã đi học rồi! Tao muốn nghỉ nữa cơ. Đi học toàn kiểm tra, không có hiểu gì hết trơn.' },
          { speaker: 'NPC_B', text: 'Ai biểu ông không chịu học bài.' },
          { speaker: 'player', text: 'Đúng, nếu mày mà học bài thì làm bài được rồi.' },
          { speaker: 'NPC_A', text: 'Tao cũng học hành chăm chỉ mà, kiến thức sợ tao nên không chịu vào đầu tao. Chứ có phải do tao đâu.' },
          { speaker: 'player', text: 'Nữa rồi đó. Châu gọi mày là Tí Nổ cũng đúng.' },
          { speaker: 'NPC_A', text: 'Không thèm nói chuyện với hai người nữa.' },
          { speaker: 'NPC_A', text: 'Ê, bên kia có hai bạn đang làm gì kìa, lại coi đi.' },
        ],
      },
      {
        id: 'q_m1_main_02.s02',
        kind: 'talk',
        with: 'NPC_C',
        objective: 'Tới đầu hiên bên kia nói chuyện với hai bạn',
        lines: [
          { speaker: 'NPC_C', name_override: 'Bạn học nữ', text: 'Mọi người làm gì vậy?' },
          { speaker: 'NPC_B', text: 'Cái đó bọn tui phải hỏi bà mới đúng á. Hai người đang lúi húi làm gì vậy?' },
        ],
      },
      {
        id: 'q_m1_main_02.s09',
        kind: 'choice',
        choice_id: 'c_m1_02_activity',
        prompt: { speaker: 'player', text: 'Hình như hai cậu ấy…' },
        options: [
          { id: 'draw', text: 'Vẽ tranh', lines: meetFriends(false) },
          { id: 'fold', text: 'Gấp giấy', lines: meetFriends(true) },
        ],
      },
      {
        id: 'q_m1_main_02.s10',
        kind: 'talk',
        with: 'NPC_D',
        objective: 'Nói chuyện với Quân',
        lines: [
          { speaker: 'NPC_D', text: 'Hay là tụi mình đua thuyền luôn, xem thuyền ai về đích trước.' },
          { speaker: 'NPC_A', text: 'Nghe được đó, chơi luôn không?' },
          { speaker: 'player', text: 'Nếu vậy thì để Châu Tổng ra luật với làm trọng tài đi.' },
          { speaker: 'NPC_B', text: 'Okie, vậy để tui ra luật cho.' },
          { speaker: 'NPC_C', text: 'Giấy đây nè, mọi người xếp thuyền xong ghi nỗi buồn vào nha.' },
        ],
      },
      {
        id: 'q_m1_main_02.s06',
        kind: 'minigame',
        game: 'mg_fold_boat',
        level: 'min',
        objective: 'Gấp thuyền giấy và ghi một nỗi buồn lên cánh buồm',
        choice: {
          choice_id: 'c_m1_02_wish',
          measured: true,
          about: ['NPC_C'],
          options: [
            { id: 'friendship', tone: 'gentle', text: 'Mình sợ mai mốt tụi mình ít gặp nhau.', set_flags: { 'm1.wish': 'friendship', 'm1.boat_sadness': true } },
            { id: 'fun', tone: 'playful', text: 'Mình buồn vì hết hè nhanh quá.', set_flags: { 'm1.wish': 'fun', 'm1.boat_sadness': true } },
            { id: 'secret', tone: 'deep', text: 'Mình buồn vì có lúc thấy mình chẳng giỏi gì.', set_flags: { 'm1.wish': 'secret', 'm1.boat_sadness': true } },
          ],
        },
        stage: [
          { cue: 'sfx', sfx: 'sfx_paper_fold', at: 'start' },
          { cue: 'prop', actor: 'player', prop: 'boat', at: 'end' },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_tada', at: 'end' },
        ],
        lines: [
          { speaker: 'NPC_A', text: 'Nỗi buồn của tớ là sợ không có đối thủ vừa tầm.' },
          { speaker: 'NPC_D', text: 'Haha, cậu còn nhảm nhí hơn cả tớ nữa.' },
          { speaker: 'NPC_B', text: 'Được rồi, vậy giờ bắt đầu đua nha. Tuyệt đối không được lấy tay đẩy đó.' },
          { speaker: 'player', text: 'Từ từ, cho mình chụp tấm ảnh thuyền giấy trước đi.' },
        ],
      },
      {
        id: 'q_m1_main_02.s07',
        kind: 'photo',
        mode: 'handheld',
        camera_id: 'cam.d0701.boats',
        subjects: [],
        require_paper_boats: true,
        album_entry_id: 'alb.d.g07.01.01',
        objective: 'Chụp đủ năm chiếc thuyền giấy trước khi đua',
        prompt: 'Canh đủ năm chiếc thuyền rồi bấm Chụp',
        stage: [
          { cue: 'prop', actor: 'player', prop: 'camera', at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_peace', at: 'end' },
          { cue: 'prop', actor: 'player', prop: null, at: 'end' },
        ],
        after_lines: [
          { speaker: 'NPC_C', text: '{player_name} chụp hình đẹp ghê, bữa nào cho Hạ chụp với nha.' },
          { speaker: 'player', text: 'Lần sau cho Hạ chụp rồi tụi mình cùng chụp chung nha.' },
          { speaker: 'NPC_A', text: 'Tấm này làm bằng chứng thuyền tớ thắng nha!' },
          { speaker: 'NPC_B', text: 'Chưa thả mà ông đòi thắng rồi.' },
          { speaker: 'NPC_B', text: 'Vậy giờ bắt đầu đua nha.' },
        ],
      },
      {
        id: 'q_m1_main_02.s04',
        kind: 'minigame',
        game: 'mg_boat',
        level: 'min',
        objective: 'Đặt thuyền xuống rãnh nước và bắt đầu cuộc đua',
        stage: [
          { cue: 'sfx', sfx: 'sfx_water_splash', at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_peace', at: 'end' },
        ],
        lines: [],
      },
      {
        id: 'q_m1_main_02.s11',
        kind: 'cutscene',
        narrative: {
          before: [{
            id: 'narr_p2_c5_result',
            channel: 'narrator',
            text: 'Thuyền của Đức vừa chạm nước đã nghiêng hẳn sang một bên rồi lật úp. Thuyền của Quân phăng phăng dẫn đầu dòng nước.',
          }],
        },
        lines: [
          { speaker: 'NPC_A', text: 'Sao lật rồi? Ai thấy không? Có người tác động dòng nước!' },
          { speaker: 'player', text: 'Có khi do nỗi buồn của mày ghi xàm quá nên thuyền từ chối đi.' },
          { speaker: 'NPC_B', text: 'Chắc vậy quá. Tui thấy ông thả thuyền rõ lệch.' },
          { speaker: 'NPC_D', text: 'Yayyy, thuyền tớ đi được xa nhất!' },
          { speaker: 'NPC_A', text: 'Hư cấu! Thuyền cậu gắn động cơ hả?' },
          { speaker: 'NPC_B', text: 'Thua thì nhận đi.' },
          { speaker: 'NPC_A', text: 'Ván sau tớ phục thù!' },
        ],
      },
      {
        id: 'q_m1_main_02.s05',
        kind: 'cutscene',
        objective: 'Nghe trống vào lớp và chào các bạn',
        narrative: {
          before: [{
            id: 'narr_p2_c6_bell',
            channel: 'narrator',
            text: '“Tùng… tùng… tùng…” — Hồi trống vào lớp vang lên báo hiệu giờ ra chơi đã hết.',
            sfx: 'sfx_school_drum_3beats',
          }],
        },
        lines: [
          { speaker: 'NPC_B', text: 'Vào học rồi, tranh thủ về lớp nào.' },
          { speaker: 'NPC_C', text: 'Mai mọi người chơi tiếp không? Hạ sẽ vẽ tranh mọi người chơi nha.' },
          { speaker: 'NPC_D', text: 'Hạ vẽ đẹp lắm luôn.' },
          { speaker: 'player', text: 'Ừm, vậy hẹn mai nha. Tớ sẽ mang theo máy ảnh cho Hạ chụp nha.' },
          { speaker: 'NPC_A', text: 'Vậy Quân ơi, mai hai tụi mình chơi đá cầu đi.' },
          { speaker: 'NPC_D', text: 'Được luôn.' },
          { speaker: 'NPC_B', text: 'Hẹn mai nha. Hạ về lớp nha, Quân cũng thế.' },
          { speaker: 'NPC_C', text: 'Ừm, Hạ biết rồi. Bye Châu nha. Hẹn mai gặp lại mọi người.' },
        ],
      },
    ],
  },
];

export const sideQuests: Quest[] = [
  {
    owner: 'DRAFT', ownership_label: 'AI_PROPOSED', status: 'DRAFT', version: 'v0',
    id: 'q_m1_ai_side_03',
    type: 'side',
    scope: 'm1',
    memory_day_id: 'd.g07.01',
    title: '[PLACEHOLDER] Mẹo gấp thuyền của Quân',
    blocks_main: false,
    steps: [
      {
        id: 'q_m1_ai_side_03.s01',
        kind: 'talk',
        with: 'NPC_D',
        objective: '[PLACEHOLDER] Hỏi Quân cách vuốt nếp thuyền cho nhọn',
        lines: [
          { speaker: 'NPC_D', text: '[PLACEHOLDER] Miết nếp hai bên cho thật sát, lúc thả thuyền mới rẽ nước được.' },
        ],
      },
      {
        id: 'q_m1_ai_side_03.s02',
        kind: 'interact',
        target: 'itr.thcs.gutter',
        objective: '[PLACEHOLDER] Thử thả chiếc thuyền giấy miết kỹ xuống rãnh nước',
      },
    ],
  },
];

export const artifact: Artifact = {
  id: 'art_m1_02',
  name: 'Chiếc thuyền giấy phai màu',
  description: 'Chiếc thuyền vớt lên từ rãnh nước mưa, cánh buồm có chữ ký của năm đứa.',
  school_year_id: 'g07',
  hook_2026: 'Trên buồm còn chữ… hồi đó mình đã viết gì vậy ta?',
  appear_when: { day: 'd.g06.01' },
  target_memory_day_id: 'd.g07.01',
  complete_when: 'day_completed',
  reward_fragment_ids: ['frag.d.g07.01.01', 'frag.d.g07.01.02', 'frag.d.g07.01.03'],
  album_entry_ids: ['alb.d.g07.01.01', 'alb.d.g07.01.02', 'alb.d.g07.01.03', 'alb.d.g07.01.04'],
  new_present_action: 'pde_08',
  shape: 'boat',   // thuyền giấy (hình 3D ở phòng 2026; trước ghi 'paper')
};

export const fragments: MemoryFragment[] = [
  { id: 'frag.d.g07.01.01', memory_day_id: 'd.g07.01', kind: 'photo', source_quest_id: 'q_m1_main_02', media_spec: 'B' },
  { id: 'frag.d.g07.01.02', memory_day_id: 'd.g07.01', kind: 'note', source_quest_id: 'q_m1_main_02', text: 'Chiều mưa đầu lớp 7, năm chiếc thuyền giấy xuôi dòng rãnh nước.' },
  { id: 'frag.d.g07.01.03', memory_day_id: 'd.g07.01', kind: 'artifact' },
];

export const sideFragments: MemoryFragment[] = [
  { id: 'frag.d.g07.01.04', memory_day_id: 'd.g07.01', kind: 'sticker', source_quest_id: 'q_m1_ai_side_03', text: 'Mẹo gấp thuyền của Quân' },
];

export const entries: AlbumEntry[] = [
  { id: 'alb.d.g07.01.01', page_id: 'page.d.g07.01', slot_type: 'main_photo', slot_index: 0, fragment_id: 'frag.d.g07.01.01', source: 'gameplay_photo', required_for_restore: true, snapshot: { camera_id: 'cam.d0701.boats', at_step_id: 'q_m1_main_02.s07' }, replayable: true },
  { id: 'alb.d.g07.01.02', page_id: 'page.d.g07.01', slot_type: 'note', slot_index: 1, fragment_id: 'frag.d.g07.01.02', source: 'text', required_for_restore: true },
  { id: 'alb.d.g07.01.03', page_id: 'page.d.g07.01', slot_type: 'artifact', slot_index: 2, fragment_id: 'frag.d.g07.01.03', source: 'sticker_art', required_for_restore: true },
];

export const sideEntries: AlbumEntry[] = [
  { id: 'alb.d.g07.01.04', page_id: 'page.d.g07.01', slot_type: 'sticker', slot_index: 3, fragment_id: 'frag.d.g07.01.04', source: 'sticker_art', required_for_restore: false, unlock_quest_id: 'q_m1_ai_side_03', replayable: true },
];
