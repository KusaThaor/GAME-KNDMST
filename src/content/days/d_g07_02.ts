/**
 * TRANG 3 (d.g07.02) — CĂN CỨ BÍ MẬT (Lớp 7, Đầu HK II, 2016)
 * Kịch bản nguồn: GDD Trang 3 đã duyệt theo Trang 3.docx và Phụ lục E của kịch bản gốc.
 * Xưng hô: Đức xưng "mày - tao" với cả nhóm; Châu xưng "tui - ông/bà"; Quân xưng "cậu - tớ"; Hạ xưng tên.
 * Chuẩn hóa N-01 (B5, C1, C2, D2, G-7).
 */
import type { AlbumEntry, Artifact, MemoryDay, MemoryFragment, Quest } from '../types';

const meta = { owner: 'NARRATIVE_APPROVED', ownership_label: 'HUMAN_CANON', status: 'SPEC_READY', version: 'v1.5' } as const;

export const day: MemoryDay = {
  id: 'd.g07.02',
  title: 'Trang 3: Căn cứ bí mật',
  school_year_id: 'g07',
  map_id: 'map_thcs',
  map_variant: 'g07',
  open_zones: ['zone.thcs.corridor', 'zone.thcs.yard', 'zone.thcs.gate', 'zone.thcs.field', 'zone.thcs.base'],
  zone_name_overrides: [
    { zone_id: 'zone.thcs.base', name: 'Góc sân sau', until_step: 'q_m1_main_03.s04' },
  ],
  spawn_point: 'spawn.thcs.yard',
  anchor_artifact_id: 'art_m1_03',
  main_chain: ['q_m1_main_03'],
  side_quests: [],
  daily_pool: [],
  npc_placements: [
    { actor: 'NPC_A', marker: 'spot.thcs.base_duc', motion: 'idle' },
    { actor: 'NPC_B', marker: 'spot.thcs.field_chau', motion: 'idle' },
    { actor: 'NPC_C', marker: 'spot.thcs.yard_group_3', motion: 'idle' },
    { actor: 'NPC_D', marker: 'spot.thcs.yard_group_4', motion: 'idle' },
  ],
  interactables: [
    { id: 'itr.thcs.base_survey_roof', label: 'Mái che Căn cứ', zone_id: 'zone.thcs.base', kind: 'marker' },
    { id: 'itr.thcs.base_survey_stump', label: 'Gốc cây Căn cứ', zone_id: 'zone.thcs.base', kind: 'marker' },
    { id: 'itr.thcs.base_survey_boxes', label: 'Thùng giấy Căn cứ', zone_id: 'zone.thcs.base', kind: 'marker' },
    { id: 'itr.thcs.old_table', label: 'Bàn gỗ cũ ở Căn cứ', zone_id: 'zone.thcs.base', kind: 'marker' },
    { id: 'itr.thcs.base_shelf', label: 'Kệ đồ Căn cứ', zone_id: 'zone.thcs.base', kind: 'marker' },
    { id: 'itr.thcs.marble_spot', label: 'Chỗ chơi bi bãi đất', zone_id: 'zone.thcs.field', kind: 'marker' },
    { id: 'itr.thcs.stone_bench', label: 'Ghế đá sân trường', zone_id: 'zone.thcs.yard', kind: 'object' },
    { id: 'itr.thcs.duty_spot', label: 'Chỗ trực nhật', zone_id: 'zone.thcs.yard', kind: 'object' },
  ],
  cameras: [{ id: 'cam.d0702.base', marker: 'cam.thcs.base_sign', fov: 36 }],
  album_page_id: 'page.d.g07.02',
  completion: 'main_chain',
};

const guideToChau = ['spot.thcs.quan_yard', 'spot.thcs.quan_clear_bench', 'spot.thcs.quan_gate_in', 'spot.thcs.quan_gate_out', 'spot.thcs.quan_chau'] as const;
const guideToBase = [...guideToChau, 'spot.thcs.quan_backyard', 'spot.thcs.quan_base_entry', 'spot.thcs.base_quan'] as const;

export const quests: Quest[] = [
  {
    ...meta,
    id: 'q_m1_main_03',
    type: 'main',
    scope: 'm1',
    memory_day_id: 'd.g07.02',
    title: 'Căn cứ bí mật',
    blocks_main: true,
    steps: [
      {
        id: 'q_m1_main_03.s01',
        kind: 'talk',
        with: 'NPC_D',
        objective: 'Tới gặp Quân và Hạ để hỏi tin Đức và Châu',
        title_card: { id: 'tc_p3_c1', title: 'Đầu học kỳ II', subtitle: 'Lớp 7 · Giờ về', duration_ms: 3000, backdrop: 'assets/backdrops/yard_afternoon.jpg' },
        lines: [
          { speaker: 'player', text: 'Êi, cậu có thấy thằng Tí Nổ và Châu ở đâu không?' },
          { speaker: 'NPC_D', text: 'Tớ cũng không biết nữa. Tớ với Hạ cũng đang đi kiếm nè.' },
          { speaker: 'NPC_C', text: 'Hình như nãy Hạ nghe Châu nói gì với Đức mà đi kiếm chỗ bí mật gì đó.' },
          { speaker: 'NPC_D', text: 'Êi, căn cứ bí mật hả?! Vậy thì tớ nghĩ tớ biết hai người đó đi đâu rồi!' },
          { speaker: 'player', text: 'Sao mà cậu biết?' },
          { speaker: 'NPC_D', text: 'Thì tại tớ cũng mới biết ngay hôm qua mà.' },
          { speaker: 'NPC_C', text: 'Vậy mọi người cùng đi kiếm Đức và Châu đi.' },
          { speaker: 'NPC_D', text: 'Đi theo tớ đi. Mà chỗ đó hơi khó đi. Cậu với Hạ đi cẩn thận nha.' },
        ],
      },
      {
        id: 'q_m1_main_03.s08',
        kind: 'talk',
        with: 'NPC_B',
        playerGuide: { actor: 'NPC_D', waypoints: guideToChau },
        followers: ['NPC_C'],
        objective: 'Đi theo Quân ra sân sau tìm Châu',
        lines: [
          { speaker: 'player', text: 'Sao bà chui ra tít tận đây vậy? Tí Nổ đâu?' },
          { speaker: 'NPC_B', text: 'Tui cũng không biết. Ông Đức rủ tui đi kiếm căn cứ bí mật. Mà tới đây cái ổng mất tiêu. Chắc ổng ở đâu đó quanh đây thôi, tui cũng đang ngó nè.' },
        ],
      },
      {
        id: 'q_m1_main_03.s09',
        kind: 'talk',
        with: 'NPC_A',
        playerGuide: { actor: 'NPC_D', waypoints: guideToBase },
        followers: ['NPC_C', 'NPC_B'],
        objective: 'Đi theo Quân tới chỗ Đức ở căn cứ',
        stage: [
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.base_chau' },
          { cue: 'teleport', actor: 'NPC_C', to: 'spot.thcs.base_ha' },
          { cue: 'teleport', actor: 'NPC_D', to: 'spot.thcs.base_quan' },
          { cue: 'face', actor: 'NPC_A', toward: 'player' },
          { cue: 'face', actor: 'NPC_B', toward: 'NPC_A' },
          { cue: 'face', actor: 'NPC_C', toward: 'NPC_A' },
          { cue: 'face', actor: 'NPC_D', toward: 'NPC_A' },
        ],
        lines: [{ speaker: 'NPC_A', text: 'Êi, sao mày ra đây rồi! Tao chuẩn bị quay lại rủ tụi mày nè. Đây sẽ là căn cứ bí mật để tụi mình bàn chuyện trọng đại.' }],
      },
      {
        id: 'q_m1_main_03.s10',
        kind: 'choice',
        choice_id: 'c_m1_03_find_base',
        objective: 'Nghe Đức kể về căn cứ',
        options: [
          {
            id: 'ask_where',
            text: 'Là sao…? Mà đây là đâu?',
            lines: [
              { speaker: 'NPC_D', text: 'Đây là góc sân cũ của trường đó, mà tớ với Đức nghe đồn trường đang bỏ trống để bàn giao lại cho xã để xây công viên.' },
              { speaker: 'NPC_A', text: 'Tao nghe Quân nói vậy thôi, chứ tao cũng không biết. Nhưng đây sẽ là căn cứ bí mật của tụi mình.' },
              { speaker: 'NPC_B', text: 'Sao mà được, chỗ này ở trong trường mà. Chơi ở đây rồi cổng trường đóng sao ra?' },
              { speaker: 'NPC_C', text: 'Châu nói đúng rồi. Ở đây thì khi tan trường mọi người không chơi với nhau được…' },
              { speaker: 'NPC_D', text: 'Yên tâm, có một mảng tường đổ để ra ngoài luôn. Hôm qua tớ với Tí Nổ đã đi thám thính rồi.' },
            ],
          },
          {
            id: 'ask_how',
            text: 'Được đó, mà sao mày kiếm ra được chỗ này?',
            lines: [
              { speaker: 'NPC_A', text: 'Tuyệt vời, vậy đây sẽ là căn cứ bí mật của tụi mình.' },
              { speaker: 'NPC_B', text: 'Nhưng đây là đâu? Với lại đây trong trường mà. Chơi ở đây rồi cổng trường đóng sao ra?' },
              { speaker: 'NPC_C', text: 'Châu nói đúng rồi. Ở đây thì khi tan trường mọi người không chơi với nhau được…' },
              { speaker: 'NPC_D', text: 'Đây là góc sân cũ của trường đó, mà tớ với Đức nghe đồn trường đang bỏ trống để bàn giao lại cho xã để xây công viên.' },
              { speaker: 'NPC_A', text: 'Còn chỗ ra thì hãy tin tao. Nhà chiến lược gia đại tài. Hôm qua tao với Quân đã đi thám thính khắp chỗ này rồi.' },
            ],
          },
        ],
      },
      {
        id: 'q_m1_main_03.s16',
        kind: 'cutscene',
        objective: 'Khảo sát góc sân cũ',
        lines: [
          { speaker: 'NPC_A', text: 'Vậy chốt đây sẽ là căn cứ của tụi mình, mau đi khai phá địa bàn thôi.' },
          { speaker: 'player', text: 'Bây giờ mình phải đi kiếm vị trí để tụ họp. Bên kia thấy có mái che, bàn để họp và mấy cái thùng giấy. Đi kiếm thử xem sao.', thought: true },
        ],
      },
      {
        id: 'q_m1_main_03.s02',
        kind: 'collect',
        item: 'survey_spot',
        targets: ['itr.thcs.base_survey_roof', 'itr.thcs.base_survey_stump', 'itr.thcs.base_survey_boxes'],
        count: 3,
        show_counter: true,
        objective: 'Khảo sát 3 vị trí quanh khu vực: Mái che · Gốc cây · Thùng giấy',
        lines_by_target: {
          'itr.thcs.base_survey_roof': [{ speaker: 'NPC_A', text: 'Có mái che nè, mưa xuống cũng khỏi sợ ướt!' }],
          'itr.thcs.base_survey_stump': [{ speaker: 'NPC_B', text: 'Gốc cây này ngồi mát thiệt. Hạ nói đúng.' }],
          'itr.thcs.base_survey_boxes': [{ speaker: 'NPC_A', text: 'Mấy thùng giấy này xếp lại làm ghế ngồi được nè!' }],
        },
      },
      {
        id: 'q_m1_main_03.s04',
        kind: 'minigame',
        game: 'mg_base_build',
        level: 'min',
        objective: 'Dọn dẹp bụi bặm và kê bàn ghế dưới mái che',
        intro_lines: [
          { speaker: 'NPC_B', text: 'Cũng đủ đồ rồi, mấy người dọn dẹp với tui nha. Dơ quá, Hạ sẽ không thích đâu.' },
          { speaker: 'NPC_C', text: 'Hì hì, cảm ơn Châu. Để Hạ giúp Châu dọn đồ nha.' },
          { speaker: 'player', text: 'Để mình phụ sắp xếp bàn ghế cho.' },
        ],
        stage: [
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_tada', at: 'end' },
        ],
        lines: [
          { speaker: 'NPC_B', text: 'Sạch sẽ gọn gàng, được rồi đó.' },
          { speaker: 'NPC_D', text: 'Vậy từ hôm nay, đây chính là căn cứ của tụi mình.' },
        ],
      },
      {
        id: 'q_m1_main_03.s11',
        kind: 'talk',
        with: 'NPC_C',
        objective: 'Tới gặp Hạ để chọn cách trang trí căn cứ',
        lines: [],
      },
      {
        id: 'q_m1_main_03.s03',
        kind: 'choice',
        choice_id: 'c_m1_03_decor',
        measured: true,
        about: ['NPC_A', 'NPC_B', 'NPC_C', 'NPC_D'],
        objective: 'Chọn 1 trong 3 phong cách trang trí: Giấy màu · Hoa dại · Dây ảnh',
        title_card: { id: 'zone_p3_c4_new_name', title: 'Căn cứ Bí mật', subtitle: 'Địa bàn chính thức của nhóm năm đứa', duration_ms: 3500, backdrop: 'assets/backdrops/base_secret.jpg' },
        prompt: {
          speaker: 'NPC_C',
          text: 'Căn cứ còn trống quá, {player_name} chọn kiểu trang trí giùm Hạ nha.',
        },
        options: [
          {
            id: 'paper',
            tone: 'playful',
            text: 'Giấy màu',
            set_flags: { 'm1.base_decor': 'paper' },
            lines: [{ speaker: 'NPC_A', text: 'Cờ giấy với hạc giấy nè! Treo lên nhìn như sắp mở tiệc vậy!' }],
          },
          {
            id: 'flowers',
            tone: 'gentle',
            text: 'Hoa',
            set_flags: { 'm1.base_decor': 'flowers' },
            lines: [{ speaker: 'NPC_C', text: 'Thêm lọ hoa dại vô nhìn chỗ này dịu hẳn lên nè.' }],
          },
          {
            id: 'photos',
            tone: 'deep',
            text: 'Ảnh',
            set_flags: { 'm1.base_decor': 'photos' },
            lines: [{ speaker: 'NPC_B', text: 'Dây kẹp ảnh nhìn hay đó. Mà chưa có tấm nào đủ năm đứa.' }],
          },
        ],
      },
      {
        id: 'q_m1_main_03.s12',
        kind: 'talk',
        with: 'NPC_B',
        objective: 'Tới gặp Châu để đặt luật căn cứ',
        stage: [{ cue: 'motion', actor: 'NPC_A', motion: 'pose_tada', at: { line: 2 } }],
        lines: [
          { speaker: 'NPC_B', text: 'Được rồi, đã là căn cứ thì phải có luật.' },
          { speaker: 'NPC_B', text: 'Điều 1: Không tự lấy đồ của người khác.' },
          { speaker: 'NPC_A', text: 'Điều 2: Đứa nào ăn hết đồ ăn thì tự giác mua thêm!' },
        ],
      },
      {
        id: 'q_m1_main_03.s13',
        kind: 'choice',
        choice_id: 'c_m1_03_tease_duc',
        single_response: true,
        objective: 'Đáp lời Đức',
        options: [
          {
            id: 'tease',
            text: 'Sao lúc nào mày cũng nghĩ đến chuyện ăn vậy?',
            lines: [
              { speaker: 'NPC_D', text: '...Ai tới trước thì dọn chỗ ngồi.' },
              { speaker: 'NPC_C', text: 'Và ở căn cứ, mọi người không được cãi nhau nha.' },
              { speaker: 'player', text: 'Điều 5: Chụp ảnh phải có đủ người.' },
            ],
          },
        ],
      },
      {
        id: 'q_m1_main_03.s05',
        kind: 'minigame',
        game: 'mg_rules',
        level: 'min',
        objective: 'Mở cuốn sổ bìa xanh và ghép 5 điều luật Căn cứ',
        stage: [
          { cue: 'prop', actor: 'player', prop: 'rulebook', at: 'start' },
          { cue: 'prop', actor: 'player', prop: null, at: 'end' },
        ],
        lines: [
          { speaker: 'NPC_A', text: 'Chốt! Sổ luật viết xong rồi, ai vô Căn cứ cũng phải tuân thủ!' },
          { speaker: 'NPC_B', text: 'Ông nói như có cả trăm người muốn vô vậy.' },
          { speaker: 'NPC_A', text: 'Biết đâu sau này tụi mình nổi tiếng thiệt!' },
        ],
      },
      {
        id: 'q_m1_main_03.s06',
        kind: 'talk',
        with: 'NPC_A',
        objective: 'Tới gặp Đức để treo biển tên Căn cứ Bí mật',
        stage: [
          { cue: 'prop', actor: 'NPC_A', prop: 'base_sign', at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_tada', at: { line: 5 } },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_wave', at: { line: 7 } },
          { cue: 'prop', actor: 'NPC_A', prop: null, at: 'end' },
        ],
        lines: [
          { speaker: 'NPC_A', text: 'Tên tao trên biển phải viết to nhất!' },
          { speaker: 'NPC_B', text: 'Không có chuyện đó. Ai cũng bằng nhau.' },
          { speaker: 'NPC_C', text: 'Đức mà viết to nhất là tên Quân bị chen mất đó.' },
          { speaker: 'NPC_A', text: 'Mới thành lập đã bị cắt quyền lợi rồi!' },
          { speaker: 'NPC_D', text: 'Vậy từ nay có chỗ gặp nhau rồi.' },
          { speaker: 'NPC_A', text: 'Đây là địa bàn của tụi mình!' },
          { speaker: 'NPC_B', text: 'Đừng gọi là địa bàn. Nghe ghê quá.' },
          { speaker: 'NPC_A', text: '{player_name} ơi, chụp tấm biển khai trương giùm tao nha!' },
        ],
      },
      {
        id: 'q_m1_main_03.s07',
        kind: 'photo',
        mode: 'handheld',
        camera_id: 'cam.d0702.base',
        subjects: [],
        require_base_sign: true,
        album_entry_id: 'alb.d.g07.02.01',
        objective: 'Căn góc máy chụp tấm biển Căn cứ sao cho rõ từng nét chữ',
        prompt: 'Chụp tấm biển cho rõ chữ',
        stage: [
          { cue: 'prop', actor: 'player', prop: 'camera', at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_peace', at: 'end' },
          { cue: 'prop', actor: 'player', prop: null, at: 'end' },
        ],
        after_lines: [
          { speaker: 'NPC_C', text: 'Đẹp ghê, vậy sau này Hạ sẽ ra đây vẽ tranh.' },
          { speaker: 'NPC_B', text: 'Tui sẽ chơi ô ăn quan.' },
          { speaker: 'NPC_D', text: 'Tớ với Đức đá cầu.' },
        ],
      },
      {
        id: 'q_m1_main_03.s14',
        kind: 'choice',
        choice_id: 'c_m1_03_base_activity',
        prompt: { speaker: 'player', text: 'Mình sẽ chơi…' },
        objective: 'Chọn một việc muốn làm ở căn cứ',
        options: [
          { id: 'o_an_quan', text: 'Ô ăn quan với Châu.' },
          { id: 'shuttlecock', text: 'Đá cầu chung với Quân và Đức.' },
          { id: 'photo', text: 'Mình sẽ chụp ảnh mọi người lại.' },
        ],
      },
      {
        id: 'q_m1_main_03.s15',
        kind: 'cutscene',
        lines: [
          { speaker: 'player', text: 'Vậy là hôm nay tụi mình có căn cứ bí mật rồi.', thought: true },
        ],
      },
    ],
  },
];

export const sideQuests: Quest[] = [
  {
    owner: 'DRAFT', ownership_label: 'AI_PROPOSED', status: 'DRAFT', version: 'v0',
    id: 'q_m1_ai_side_04',
    type: 'side',
    scope: 'm1',
    memory_day_id: 'd.g07.02',
    title: '[PLACEHOLDER] Bắn bi mắt mèo cùng Quân',
    blocks_main: false,
    steps: [
      {
        id: 'q_m1_ai_side_04.s01',
        kind: 'talk',
        with: 'NPC_D',
        objective: '[PLACEHOLDER] Hỏi Quân về trò chơi bi ở bãi đất',
        lines: [
          { speaker: 'NPC_D', text: '[PLACEHOLDER] Bãi đất này phẳng lắm, lát ra chơi bắn bi mắt mèo với tớ nha.' },
        ],
      },
      {
        id: 'q_m1_ai_side_04.s02',
        kind: 'interact',
        target: 'itr.thcs.marble_spot',
        objective: '[PLACEHOLDER] Thử búng bi trên nền đất mịn',
      },
    ],
  },
];

export const artifact: Artifact = {
  id: 'art_m1_03',
  name: 'Biển tên Căn cứ Bí mật và Sổ luật',
  description: 'Tấm biển viết chữ bút lông nguệch ngoạc và cuốn sổ bìa xanh ghi 5 điều luật.',
  school_year_id: 'g07',
  hook_2026: 'Tụi mình còn ra luật nữa hả trời.',
  appear_when: { day: 'd.g07.01' },
  target_memory_day_id: 'd.g07.02',
  complete_when: 'day_completed',
  reward_fragment_ids: ['frag.d.g07.02.01', 'frag.d.g07.02.02', 'frag.d.g07.02.03'],
  album_entry_ids: ['alb.d.g07.02.01', 'alb.d.g07.02.02', 'alb.d.g07.02.03', 'alb.d.g07.02.04'],
  new_present_action: 'pde_10',
  shape: 'sign',   // biển tên + sổ luật (hình 3D ở phòng 2026; trước ghi 'paper')
};

export const fragments: MemoryFragment[] = [
  { id: 'frag.d.g07.02.01', memory_day_id: 'd.g07.02', kind: 'photo', source_quest_id: 'q_m1_main_03', media_spec: 'B' },
  { id: 'frag.d.g07.02.02', memory_day_id: 'd.g07.02', kind: 'note', source_quest_id: 'q_m1_main_03', text: 'Góc sân sau trở thành Căn cứ Bí mật của năm đứa.' },
  { id: 'frag.d.g07.02.03', memory_day_id: 'd.g07.02', kind: 'artifact' },
];

export const sideFragments: MemoryFragment[] = [
  { id: 'frag.d.g07.02.04', memory_day_id: 'd.g07.02', kind: 'sticker', source_quest_id: 'q_m1_ai_side_04', text: 'Viên bi mắt mèo' },
];

export const entries: AlbumEntry[] = [
  { id: 'alb.d.g07.02.01', page_id: 'page.d.g07.02', slot_type: 'main_photo', slot_index: 0, fragment_id: 'frag.d.g07.02.01', source: 'gameplay_photo', required_for_restore: true, snapshot: { camera_id: 'cam.d0702.base', at_step_id: 'q_m1_main_03.s07' }, replayable: true },
  { id: 'alb.d.g07.02.02', page_id: 'page.d.g07.02', slot_type: 'note', slot_index: 1, fragment_id: 'frag.d.g07.02.02', source: 'text', required_for_restore: true },
  { id: 'alb.d.g07.02.03', page_id: 'page.d.g07.02', slot_type: 'artifact', slot_index: 2, fragment_id: 'frag.d.g07.02.03', source: 'sticker_art', required_for_restore: true },
];

export const sideEntries: AlbumEntry[] = [
  { id: 'alb.d.g07.02.04', page_id: 'page.d.g07.02', slot_type: 'sticker', slot_index: 3, fragment_id: 'frag.d.g07.02.04', source: 'sticker_art', required_for_restore: false, unlock_quest_id: 'q_m1_ai_side_04', replayable: true },
];
