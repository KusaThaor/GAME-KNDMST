/**
 * TRANG 1 (d.g06.01) — MẬT LỆNH SỐ 01 (Lớp 6, 2014)
 * Kịch bản nguồn: KICH_BAN_DEMO_M1_M2_v1.md v1.4 & 01_NARRATIVE_AND_SCENES.md
 * Xưng hô: Đức mới quen xưng "cậu - tớ", lỡ miệng "mày - tao" lúc trực nhật; Châu xưng "tui - ông/bà".
 * Chuẩn hóa N-01 (B1, B2, B3, C1, G-7).
 */
import type { AlbumEntry, Artifact, MemoryDay, MemoryFragment, Quest } from '../types';

const meta = { owner: 'NARRATIVE_APPROVED', ownership_label: 'HUMAN_CANON', status: 'SPEC_READY', version: 'v1.4' } as const;

export const day: MemoryDay = {
  id: 'd.g06.01',
  title: 'Trang 1: Mật lệnh số 01',
  school_year_id: 'g06',
  map_id: 'map_thcs',
  map_variant: 'g06',
  open_zones: ['zone.thcs.yard', 'zone.thcs.corridor', 'zone.thcs.classroom', 'zone.thcs.gate'],
  spawn_point: 'spawn.thcs.yard',
  anchor_artifact_id: 'art_m1_01',
  main_chain: ['q_m1_main_01'],
  side_quests: ['q_m1_ai_side_01'],
  daily_pool: ['q_m1_ai_daily_01'],
  // BUG-T1-B + mở màn 29/11: đầu Ngày Đức đứng xa phía trước chỗ người chơi xuất hiện, chạy tới sau phần hướng dẫn
  // (Cảnh 1 nhặt vở, config/opening.ts), Châu ở cửa lớp (Cảnh 2).
  // Các bước sau tự dời cả người chơi lẫn hai bạn bằng cue (khuất sau màn tối): s02 trong lớp, s03 sân đá cầu,
  // s04 trước bảng đen, s05 bậc thềm tiệm tạp hóa (khung cam.thcs.grocery, ảnh bộ ba s07). s06/s07 đặt lại chỗ đứng
  // để khi tải lại giữa chừng (tiếp tục Ngày) ảnh bộ ba vẫn đúng.
  npc_placements: [
    { actor: 'NPC_A', marker: 'spot.thcs.duc_start', motion: 'idle' },
    // GDD v0.4: Châu đã ngồi trong lớp (sau cửa 6A1 đang khóa) cho tới giờ học
    { actor: 'NPC_B', marker: 'seat.thcs.d0601_chau', motion: 'sit' },
  ],
  interactables: [
    { id: 'itr.thcs.class_list', label: 'Bảng phân lớp', zone_id: 'zone.thcs.corridor', kind: 'marker' },
    { id: 'itr.thcs.grocery_steps', label: 'Bậc thềm tiệm tạp hóa', zone_id: 'zone.thcs.gate', kind: 'marker' },
    { id: 'itr.thcs.stone_bench', label: 'Ghế đá sân trường', zone_id: 'zone.thcs.yard', kind: 'object' },
    { id: 'itr.thcs.flagpole', label: 'Cột cờ', zone_id: 'zone.thcs.yard', kind: 'marker' },
    { id: 'itr.thcs.duty_spot', label: 'Chỗ trực nhật', zone_id: 'zone.thcs.yard', kind: 'object' },
    { id: 'itr.thcs.blackboard', label: 'Bảng đen lớp học', zone_id: 'zone.thcs.classroom', kind: 'marker' },
    { id: 'itr.thcs.shuttle_ring', label: 'Sân đá cầu', zone_id: 'zone.thcs.yard', kind: 'marker' },
    { id: 'itr.thcs.desk3', label: 'Bàn có mẩu giấy', zone_id: 'zone.thcs.classroom', kind: 'marker' },
  ],
  closed_doors: ['door_6a1'],
  cameras: [
    { id: 'cam.d0601.grocery', marker: 'cam.thcs.grocery', fov: 42 },
    { id: 'cam.d0601.bench', marker: 'cam.thcs.yard_bench', fov: 42 },
    { id: 'cam.d0601.desk3', marker: 'cam.thcs.desk3', fov: 42 },
  ],
  album_page_id: 'page.d.g06.01',
  completion: 'main_chain',
};

export const quests: Quest[] = [
  {
    ...meta,
    id: 'q_m1_main_01',
    type: 'main',
    scope: 'm1',
    memory_day_id: 'd.g06.01',
    title: 'Mật lệnh số 01',
    blocks_main: true,
    steps: [
      {
        id: 'q_m1_main_01.s01',
        kind: 'talk',
        with: 'NPC_A',
        objective: 'Nói chuyện với bạn vừa nhặt vở giúp bạn',
        title_card: { id: 'tc_p1_c1', title: 'Ngày đầu lớp 6', subtitle: 'Một buổi sáng tháng Chín, năm 2014', duration_ms: 3000, backdrop: 'assets/backdrops/yard_morning.jpg' },
        narrative: {
          // GDD v0.4 §5 lượt 1 (Dẫn chuyện). Tiếng bước chân huỳnh huỵch lúc Đức lao tới do cảnh mở đầu (openingRunner) phát; tiếng "bịch" ở đây.
          before: [{
            id: 'narr_p1_c1_drop',
            channel: 'narrator',
            text: '“Bịch!” Bỗng có tiếng bước chân huỳnh huỵch lao tới từ phía sau. Cậu bạn suýt ngã nhào, chưa kịp đứng vững đã mở miệng liến thoắng.',
            sfx: 'sfx_book_drop',
            backdrop: 'assets/backdrops/yard_morning.jpg',
            duration_ms: 6000,
          }],
        },
        stage: [
          { cue: 'prop', actor: 'NPC_A', prop: 'notebook', at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_wave', at: { line: 0 } },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_tada', at: { line: 5 } },
          { cue: 'prop', actor: 'NPC_A', prop: null, at: 'end' },
        ],
        // §5 lượt 2–9. Nhãn "Bạn học" cho tới lượt 5 (người chơi nghe tên) rồi đổi thành Đức (tên nhân vật).
        lines: [
          { speaker: 'NPC_A', label: 'Bạn học', text: 'A, xin lỗi cậu, cậu có sao không? Tớ xin lỗi nha! Tớ chạy hơi nhanh tí haha, đây là vở cậu nè.' },
          { speaker: 'NPC_A', label: 'Bạn học', text: 'Tớ thấy nhãn vở cậu ghi lớp 6A1, tớ cũng học lớp đó nè. Cậu có muốn vào lớp chung với tớ không? Được thì hai chúng mình ngồi chung luôn.' },
          { speaker: 'NPC_A', label: 'Bạn học', text: 'À mà quên. Cậu tên gì dợ? Tớ tên là Đức, mà ba mẹ hay gọi tớ là Tí, cậu thích thì gọi Tí cũng được.' },
          { speaker: 'player', thought: true, text: 'À, bạn ấy tên là Đức.' },
          { speaker: 'player', text: 'Ờ… ờ, mình tên là {player_name}. Nếu cậu biết đường thì chỉ mình đi với, mình mới tới trường, chưa có biết phòng học ở đâu hết.' },
          { speaker: 'NPC_A', text: 'Xời… yên tâm, vậy để tớ chỉ cho. Tớ tới sớm, tớ đi lạc 2 vòng nên tớ biết đường rồi. Giờ chỗ nào tớ cũng biết. {player_name}, cứ đi theo tớ đi, chuyện nhỏ ý mà.' },
          { speaker: 'player', text: '… Vậy giờ cậu có chắc cậu biết đường chưa?' },
          { speaker: 'NPC_A', text: 'Cậu cứ yên tâm đi! Cứ đi theo tớ là được!' },
        ],
      },
      // Cờ đánh dấu save đã đi theo luồng GDD v0.4 (reconcileSave dùng để phân biệt save cũ có id s03 = đá cầu cũ).
      { id: 'q_m1_main_01.s01a', kind: 'setFlag', flag: 'm1.t1_flow', value: true },
      {
        id: 'q_m1_main_01.s01b',
        kind: 'follow',
        guide: 'NPC_A',
        route: ['spot.thcs.t1_route_1', 'spot.thcs.t1_route_2', 'spot.thcs.t1_route_3', 'spot.thcs.t1_door_wait'],
        door: 'spot.thcs.class_door',
        objective: 'Đi kiếm lớp chung với Đức',
        // §6 "Lời Đức khi quay lại đón" (chọn ngẫu nhiên, không lặp liền) và "Lời Đức sau 2 phút".
        lost_lines: [
          { speaker: 'NPC_A', text: 'Ui, mới quay qua quay lại mà cậu đi mất tiêu luôn, đi với tớ nè. Mà cậu có biết không, ước mơ sau này của tớ là sẽ trở thành người nổi tiếng á. Cậu có biết ST-MTP không? Chắc chắn sau này tớ sẽ giống ST-MTP.' },
          { speaker: 'NPC_A', text: 'Sao cậu lại ở đây vậy? Cậu thích ở đây hả? Tí nữa ra chơi ra đây chơi đi. À mà cậu thích cái gì vậy? Cậu có thích ăn mì trẻ em không? Tớ thích ăn lắm á, nhà tớ bán tạp hoá quá trời luôn, bữa nào tớ mang lên cho cậu nha.' },
        ],
        remind_line: { speaker: 'NPC_A', text: 'Êi, cậu lại đi nhầm rồi. Bên này nè, sao cậu cứ đi lung tung vậy.' },
        remind_after_s: 120,
        // Trang 11: người chơi tới lớp trước → Đức chạy tới rồi nói đủ bốn câu.
        arrive_lines: [
          { speaker: 'NPC_A', text: 'Đúng rồi đây là lớp của tụi mình. Sao cậu đi nhanh thế!' },
          { speaker: 'NPC_A', text: 'Cậu không có đợi tớ.' },
          { speaker: 'NPC_A', text: 'Mà thôi vào lớp nào' },
          { speaker: 'NPC_A', text: 'Nhớ ngồi cạnh tớ nha' },
        ],
        door_locked_line: { speaker: 'player', thought: true, text: 'Chưa biết đúng lớp mình chưa, đợi Đức tới hỏi thử xem sao.' },
      },
      {
        // Cửa 6A1 đã mở (mốc lưu): người chơi tự đi vào lớp; kích hoạt cảnh kế khi tới bàn phát sáng (§7.1, ca 19).
        id: 'q_m1_main_01.s01c',
        kind: 'goto',
        target: 'itr.thcs.desk3',
        // PROPOSED (GDD §7.1 chỉ nói 'bàn phát sáng'): mục tiêu HUD + vòng sáng trên bàn
        objective: 'Vào lớp 6A1, tới chiếc bàn đang phát sáng',
        stage: [
          // Tải lại ở bước này: Đức đã vào lớp (ở lần chạy thường là cảnh Đức theo vào sau khi mở cửa).
          { cue: 'fade', on: true, at: 'start' },
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.desk3_1', at: 'start' },
          { cue: 'fade', on: false, at: 'start' },
        ],
      },
      {
        id: 'q_m1_main_01.s02',
        kind: 'minigame',
        game: 'mg_cipher',
        level: 'min',
        params: { phrase: 'duc' },
        objective: 'Giải mật lệnh của Đức',
        title_card: { id: 'tc_p1_c3', title: 'Trong giờ học', duration_ms: 2200 },
        stage: [
          // Cảnh 3 — đang giờ học: người chơi + Đức ngồi cạnh nhau, Châu ngồi bàn trên quay xuống.
          // Không chỉnh camera (chủ dự án chốt 29/11) — người chơi giữ góc nhìn tự do. Giữ tại ghế tới cue đứng dậy (s02b, end).
          { cue: 'fade', on: true, at: 'start' },
          { cue: 'teleport', actor: 'player', to: 'seat.thcs.d0601_player', at: 'start' },
          { cue: 'teleport', actor: 'NPC_A', to: 'seat.thcs.d0601_duc', at: 'start' },
          { cue: 'teleport', actor: 'NPC_B', to: 'seat.thcs.d0601_chau', at: 'start' },
          { cue: 'motion', actor: 'player', motion: 'sit', at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'sit', at: 'start' },
          { cue: 'motion', actor: 'NPC_B', motion: 'sit', at: 'start' },
          { cue: 'fade', on: false, at: 'start' },
        ],
        intro_lines: [
          { speaker: 'NPC_A', text: 'Êi, đọc đi, mật lệnh tuyệt mật á.' },
          { speaker: 'NPC_A', text: 'Tớ nghĩ mãi mới ra.' },
          { speaker: 'NPC_A', text: 'Chỉ có người thông minh mới giải được thôi.' },
        ],
        // §7.2 — sau mật lệnh của Đức; nhãn "Bạn học bàn trên" đổi thành Minh Châu ngay sau câu tự giới thiệu.
        lines: [
          { speaker: 'player', text: 'Mật lệnh chỉ có vầy thôi á hả?' },
          { speaker: 'NPC_A', text: 'Sao cậu biết giải vậy. Tớ nghĩ mãi mới ra ngôn ngữ mới mà.' },
          { speaker: 'NPC_B', label: 'Bạn học bàn trên', text: 'Hai bạn đang làm gì mà rì rào vậy?' },
          { speaker: 'NPC_A', text: 'Bọn tớ đang giải mật lệnh cấp cao á, chỉ có người thông minh mới hiểu được thôi. Cậu xem không? Mà cậu tên gì vậy?' },
          { speaker: 'NPC_B', label: 'Bạn học bàn trên', text: 'Tui tên là Minh Châu, còn hai người tên gì? Với lại cho tui xem thử mật lệnh với.' },
          { speaker: 'NPC_A', text: 'Nè cậu xem đi, còn tớ là Đức. Cậu có thể gọi tớ là Tí cũng được, tại ba mẹ hay gọi tớ vậy.' },
          { speaker: 'player', text: 'Tui tên là {player_name}.' },
          { speaker: 'NPC_B', text: 'Đây là mật lệnh cấp cao á hả…? Sao chữ gì mà không đọc nổi vậy.' },
          { speaker: 'NPC_B', text: 'Để tui sửa cho.' },
          { speaker: 'NPC_B', text: 'Đó, hai người giải thử đi.' },
        ],
      },
      {
        id: 'q_m1_main_01.s02b',
        kind: 'minigame',
        game: 'mg_cipher',
        level: 'min',
        params: { phrase: 'chau' },
        objective: 'Giải mật lệnh của Minh Châu',
        stage: [
          // Giữ chỗ ngồi (cùng chỗ đã ngồi ở s02 nên không thấy gì; có tác dụng khi tải lại giữa chừng).
          { cue: 'teleport', actor: 'player', to: 'seat.thcs.d0601_player', at: 'start' },
          { cue: 'teleport', actor: 'NPC_A', to: 'seat.thcs.d0601_duc', at: 'start' },
          { cue: 'teleport', actor: 'NPC_B', to: 'seat.thcs.d0601_chau', at: 'start' },
          { cue: 'motion', actor: 'player', motion: 'sit', at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'sit', at: 'start' },
          { cue: 'motion', actor: 'NPC_B', motion: 'sit', at: 'start' },
          // Hết cảnh: đứng dậy ở chỗ đi được (khuất sau màn tối); hai bạn ra chờ ở vòng đá cầu.
          { cue: 'fade', on: true, at: 'end' },
          { cue: 'teleport', actor: 'player', to: 'itr.thcs.desk3', at: 'end' },
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.shuttle_group_1', at: 'end' },
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.shuttle_group_2', at: 'end' },
          { cue: 'fade', on: false, at: 'end' },
        ],
        // §7.2 — sau mật lệnh của Minh Châu.
        lines: [
          { speaker: 'player', text: 'Cậu xem đi Đức, mật lệnh của Châu khó hơn hẳn luôn.' },
          { speaker: 'NPC_A', text: 'Wow, sao cậu giải ra được hay vậy. Tớ chịu luôn á.' },
          { speaker: 'NPC_A', text: 'Châu ơi, cậu giỏi ghê. Được rồi, tớ sẽ gọi cậu là Châu Tổng.' },
          { speaker: 'NPC_B', text: '… Sao lại là Châu Tổng? Ông mà gọi tùm lum, tui mách cô hai người nói chuyện trong giờ học bây giờ.' },
          { speaker: 'player', text: 'Nhưng mà bà cũng đang nói chuyện mà.' },
          { speaker: 'NPC_B', text: 'Tui nói chuyện thì được.' },
          { speaker: 'NPC_A', text: 'Thì giống trong mấy cái phim mà người ta gọi là đại ca đó. Mà tớ không thích gọi chị đại bình thường nên gọi Châu Tổng cho nó độc lạ.' },
          { speaker: 'NPC_B', text: 'Ông xàm thiệt chứ.' },
          { speaker: 'NPC_A', text: 'Kệ tớ, mà tớ đồng ý cho cậu chơi cùng, còn {player_name}, cậu thấy sao, cho cậu ấy chơi chung không?' },
          { speaker: 'player', thought: true, text: 'Đức dễ làm quen với người khác ghê.' },
          { speaker: 'player', text: 'Được mà, vậy tí nữa mình chơi đá cầu chung nha.' },
        ],
      },
      {
        // §8: hồi trống ra chơi (dẫn chuyện + SFX hiện có) rồi người chơi tự đi từ lớp ra vòng đá cầu.
        id: 'q_m1_main_01.s03a',
        kind: 'goto',
        target: 'itr.thcs.shuttle_ring',
        objective: 'Ra sân đá cầu với Đức và Châu',
        narrative: {
          before: [{
            id: 'narr_p1_c4_bell',
            channel: 'narrator',
            text: 'Tùng... tùng... tùng! Hồi trống ra chơi dồn dập vang lên khắp các dãy hành lang. Cả lớp ùa ra sân.',
            sfx: 'sfx_school_drum_3beats',
          }],
        },
        stage: [
          // hai bạn chờ ở vòng đá cầu (tải lại giữa chừng cũng vậy)
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.shuttle_group_1', at: 'start' },
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.shuttle_group_2', at: 'start' },
        ],
      },
      {
        id: 'q_m1_main_01.s03',
        kind: 'minigame',
        game: 'mg_footbag',
        level: 'min',
        objective: 'Đá cầu giữ nhịp cùng Đức',
        stage: [
          { cue: 'prop', actor: 'NPC_B', prop: 'shuttlecock', at: 'start' },
          { cue: 'sfx', sfx: 'sfx_shuttle_kick', at: 'start' },
          // Hết thoại: hai bạn về lớp ngoài khung nhìn (khuất sau màn tối) trước khi trả điều khiển
          { cue: 'fade', on: true, at: 'end' },
          { cue: 'prop', actor: 'NPC_B', prop: null, at: 'end' },
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.board_group_1', at: 'end' },
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.board_chau', at: 'end' },
          { cue: 'fade', on: false, at: 'end' },
        ],
        intro_lines: [
          { speaker: 'NPC_A', text: 'Sao giờ cậu mới tới vậy, tớ với Châu Tổng chơi nãy giờ.' },
          { speaker: 'NPC_A', text: 'Cậu lại đây chơi lẹ lên lẹ.' },
          { speaker: 'NPC_A', text: 'Cậu cứ nhìn là biết tớ đá siêu cỡ nào!' },
        ],
        lines: [
          { speaker: 'narrator', text: 'Đức vung chân quá đà. Quả cầu lông vịt bay vút một đường cong rồi rớt tọt vào bụi rậm ven sân.' },
          { speaker: 'NPC_B', text: 'Ừ, là giỏi dữ chưa, trái cầu bay vào bụi cây rồi kìa. Tui thấy ông nổ hơi nhiều đó.' },
          { speaker: 'NPC_A', text: 'Đó chỉ là chiến thuật đánh lạc hướng thôi, trình độ thật của tớ thì hai cậu sao mà đỡ được.' },
          { speaker: 'NPC_B', text: 'Thôi thôi, được rồi. Tui sẽ gọi ông là ‘Tí Nổ’.' },
          { speaker: 'NPC_B', text: 'Để tui nhặt cầu, chơi tiếp. Nhanh nhanh không là vào học bây giờ.' },
        ],
      },
      {
        // §8 phạt về lớp trễ: −10 Xu mỗi phút tròn (mốc đầu 60 s) kể từ khi trả điều khiển; qua ngưỡng cửa lớp thì dừng.
        id: 'q_m1_main_01.s03b',
        kind: 'late_return',
        target: 'spot.thcs.class_door_in',
        penalty_per_min: 10,
        grace_s: 0,
        // Câu của chủ dự án; đồng hồ trừ Xu hiện kèm ở LateTimerBadge (HUD)
        objective: 'Về lớp trước khi bị trừ Xu: −10 Xu mỗi phút',
        narrative: {
          before: [{
            id: 'narr_p1_c4_class_bell',
            channel: 'narrator',
            text: 'Tùng.. tùng…tùng… Tiếng trống vào học',
            sfx: 'sfx_school_drum_single',
          }],
        },
        stage: [
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.board_group_1', at: 'start' },
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.board_chau', at: 'start' },
        ],
      },
      {
        id: 'q_m1_main_01.s03c',
        kind: 'talk',
        with: 'NPC_B',
        // PROPOSED: gợi ý thao tác theo thiết bị qua {act:*} (cảm ứng không hiện tên phím)
        objective: 'Tới bảng đen, {act:interact_bam} để nói chuyện với Minh Châu',
        lines: [
          { speaker: 'NPC_B', text: 'Tan học rồi, nay bọn mình trực nhật đó' },
        ],
      },
      {
        id: 'q_m1_main_01.s04',
        kind: 'minigame',
        game: 'mg_wipe_board',
        level: 'min',
        objective: 'Dùng khăn lau sạch bảng phấn cùng Đức',
        stage: [
          // Cảnh 5 — cuối buổi trong lớp: hai bạn trước bảng đen, Châu đứng cạnh bảng
          { cue: 'fade', on: true, at: 'start' },
          { cue: 'teleport', actor: 'player', to: 'spot.thcs.board_group', at: 'start' },
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.board_group_1', at: 'start' },
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.board_chau', at: 'start' },
          { cue: 'fade', on: false, at: 'start' },
          { cue: 'sfx', sfx: 'sfx_chalk_wipe', at: 'start' },
          // Châu hiện diện đến hết lời rủ (§9) rồi mới rời khung hình
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_peace', at: 'end' },
          { cue: 'motion', actor: 'NPC_B', motion: 'pose_wave', at: 'end' },
          { cue: 'visible', actor: 'NPC_B', visible: false, at: 'end' },
        ],
        lines: [
          { speaker: 'NPC_A', text: 'Mai mày nhớ ra chơi xuống sân với tao nha! …Ủa. Cậu. Với tớ.' },
          { speaker: 'NPC_B', text: 'Mới quen một bữa mà ông mày tao rồi hả?' },
          { speaker: 'NPC_A', text: 'Thì quen rồi còn gì!' },
          { speaker: 'player', text: 'Ừ, vậy hẹn hai người vào ngày mai nha.' },
          { speaker: 'NPC_B', text: 'Làm bài tập trước đi rồi tính. Tui về đây.' },
          { speaker: 'NPC_A', text: 'Từ từ, tí đi qua nhà tớ đi, cái tiệm tạp hoá trước cổng trường là nhà tớ á. Để tớ xin mẹ bọc mì trẻ em, với rồng đỏ để kỷ niệm ngày chúng ta kết thành huynh đệ nào.' },
          { speaker: 'NPC_B', text: 'Vậy thì lẹ lên, tui còn phải về phụ mẹ nấu ăn nữa. Tui về trễ nhà tui la tui đó.' },
          { speaker: 'player', thought: true, text: 'Ngày đầu ở trường mới… hình như cũng không tệ như mình nghĩ.' },
          { speaker: 'player', text: 'Lấy của mẹ cậu có được không? Mà tớ có máy chụp hình á, tí nữa tụi mình chụp hình kỷ niệm luôn nha.' },
          { speaker: 'NPC_A', text: 'Đương nhiên là được rồi, cậu khỏi lo. Còn ảnh thì đương nhiên tụi mình phải chụp rồi.' },
        ],
      },
      {
        // §9: cùng ngày, tan học (bỏ thẻ "Mấy tháng sau…"). Ánh sáng hoàng hôn + lời dẫn hiện có; hai bạn chờ ở bậc thềm; người chơi tự đi tới.
        id: 'q_m1_main_01.s05',
        kind: 'goto',
        target: 'itr.thcs.grocery_steps',
        objective: 'Tới tiệm tạp hóa trước cổng trường',
        narrative: {
          before: [{
            id: 'world_p1_c6_sunset',
            channel: 'world_event',
            text: 'Ánh nắng chuyển hẳn sang sắc vàng rực của buổi hoàng hôn tan học. Bóng cây đổ dài trên sân trường.',
            backdrop: 'assets/backdrops/gate_sunset.jpg',
          }],
        },
        stage: [
          { cue: 'fade', on: true, at: 'start' },
          { cue: 'weather', preset: 'golden_sunset', at: 'start' },
          { cue: 'visible', actor: 'NPC_B', visible: true, at: 'start' },
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.grocery_1', at: 'start' },
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.grocery_2', at: 'start' },
          { cue: 'fade', on: false, at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_wave', at: 'start' },
        ],
      },
      {
        id: 'q_m1_main_01.s06',
        kind: 'minigame',
        game: 'mg_noodle',
        level: 'min',
        objective: 'Bóp mì cùng Đức và Minh Châu',
        // Chạy bình thường thì s05 đã đặt sẵn (không thấy gì đổi); chỉ có tác dụng khi tải lại trang giữa chừng ở bước này.
        stage: [
          { cue: 'weather', preset: 'golden_sunset', at: 'start' },
          { cue: 'visible', actor: 'NPC_B', visible: true, at: 'start' },
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.grocery_1', at: 'start' },
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.grocery_2', at: 'start' },
        ],
        intro_lines: [
          { speaker: 'player', text: 'Từ từ đợi mình với' },
          { speaker: 'NPC_B', text: '{player_name}, {g:ông|bà} lẹ lên. Tí nổ tính ăn một mình nè' },
          { speaker: 'player', text: 'Đợi xíu, để tạ lỗi thì đưa mì đây tui bóp cho!' },
        ],
        lines: [
          { speaker: 'NPC_A', text: 'Có mỗi một gói à, chia ba ra còn có chút xíu.' },
          { speaker: 'NPC_B', text: 'Ai bảo ông chọc mẹ ông giận nên xin được có một gói. Còn không có rồng đỏ nữa chứ. Thôi kết nghĩa huynh đệ mà, nên chia đều đi.' },
          { speaker: 'NPC_A', text: 'Thôi kệ, chia đều mỗi người một miếng cho vui. Máy ảnh mày đâu {player_name}, lấy ra chụp hình đi.' },
          { speaker: 'player', text: 'Giờ mình mới nhớ ra máy mình không có màn hình trước. Làm sao chụp đủ ba đứa mình đây?' },
          { speaker: 'NPC_A', text: 'Kệ, không sao. Chụp luôn.' },
          { speaker: 'NPC_B', text: 'Nhưng máy không có màn hình trước, sao {g:ông|bà} canh được hình?' },
          { speaker: 'NPC_A', text: '… Thì đoán!' },
        ],
      },
      {
        id: 'q_m1_main_01.s07',
        kind: 'photo',
        mode: 'handheld',
        camera_id: 'cam.d0601.grocery',
        subjects: ['player', 'NPC_A', 'NPC_B'],
        album_entry_id: 'alb.d.g06.01.01',
        shots: 3,
        // GDD v0.4 §10.2: bấm Chụp → đếm 5 giây (kéo chỉnh hướng + chọn dáng/biểu cảm) → chấm vùng canh / đủ mặt / đúng dáng; ≤ 3 tấm mỗi lượt.
        // `asks` (GDD không chốt dáng cụ thể): lấy từ PHOTO_POSES/PHOTO_FACES — chủ dự án đã duyệt 10/12/2026.
        challenge: {
          timer_s: 5,
          max_shots: 3,
          aim_zone: 'spot.thcs.grocery_aim',
          // Trang 16: cả ba tấm chỉ cần vẫy tay + cười
          asks: [{ pose: 'wave', face: 'happy' }, { pose: 'wave', face: 'happy' }, { pose: 'wave', face: 'happy' }],
          // Trang 15: tấm 2 Đức chạy lên che người chơi, Châu cũng tạo dáng; chụp liền đủ ba tấm rồi mới chọn
          script: {
            block: { shot: 2, actor: 'NPC_A', motion: 'pose_tada', cheer: 'NPC_B', cheer_motion: 'pose_peace' },
            lines: [
              { speaker: 'player', text: 'Đức. Cậu che tớ rồi' },
              { speaker: 'player', text: 'Chụp lại nè, lần cuối nha' },
            ],
          },
        },
        // §11: Album chỉ giữ đúng tấm đã xác nhận (không có tab Ảnh 1/2/3)
        keep: 'selected',
        shot_prompts: [
          'Lần 1: Quay ngược máy, đoán khung rồi bấm chụp',
          'Lần 2: Lệch rồi! Chỉnh hướng máy, bấm lại',
          'Lần 3: Lần cuối: Cố canh đủ ba người',
        ],
        prompt: 'Chọn một tấm ưng ý nhất để lưu vào cuốn Album',
        // TONG_DUYET Trang 1 Cảnh 8, lần bấm 1. Câu này từng nằm cứng trong game.ts (N-14), bị rơi khi R-B3 chuyển sang dữ liệu.
        first_line: { speaker: 'NPC_B', text: 'Ơ từ từ, tui chưa kịp tạo dáng, chụp lại đi!' },
        stage: [
          // Cảnh 8 — người chơi vào giữa hai bạn trên bậc thềm (khuất sau màn tối); như s06 giữ chỗ đứng + ánh sáng khi tải lại giữa chừng
          { cue: 'fade', on: true, at: 'start' },
          { cue: 'weather', preset: 'golden_sunset', at: 'start' },
          { cue: 'teleport', actor: 'player', to: 'spot.thcs.grocery_group', at: 'start' },
          { cue: 'teleport', actor: 'NPC_A', to: 'spot.thcs.grocery_1', at: 'start' },
          { cue: 'teleport', actor: 'NPC_B', to: 'spot.thcs.grocery_2', at: 'start' },
          { cue: 'fade', on: false, at: 'start' },
          { cue: 'prop', actor: 'player', prop: 'camera', at: 'start' },
          { cue: 'motion', actor: 'NPC_A', motion: 'pose_peace', at: 'start' },
          { cue: 'prop', actor: 'player', prop: null, at: 'end' },
          // hạ máy, quay sang Đức (câu đầu s08) — camera góc ba về phía cổng thay vì lọt vào trong tiệm sau lưng
          { cue: 'face', actor: 'player', toward: 'NPC_A', at: 'end' },
        ],
        objective: 'Chụp ảnh tự sướng bộ ba (Chụp 3 lần và chọn tấm đẹp nhất)',
      },
      {
        id: 'q_m1_main_01.s08',
        kind: 'cutscene',
        // Trang 16-17
        lines: [
          { speaker: 'NPC_A', text: 'Tự nhiên nhìn tao thấy xấu quá! Hay chụp lại lần nữa đi' },
          { speaker: 'NPC_B', text: 'Ai biểu ông nhoi quá làm chi' },
          { speaker: 'NPC_B', text: '{player_name} ơi, tui thấy giữ tấm này được nè. Kệ Tí nổ đi' },
          { speaker: 'NPC_A', text: 'Hai người vậy mà không để ý tao' },
        ],
      },
      {
        id: 'q_m1_main_01.s08a',
        kind: 'choice',
        choice_id: 'ch_m1_selfie_keep',
        measured: false,
        options: [
          {
            id: 'ignore',
            text: 'Ừ, kệ cậu',
            lines: [
              { speaker: 'NPC_A', text: 'Lần sau không rủ hai người đi ăn nữa' },
              { speaker: 'NPC_B', text: 'Thì thôi' },
              { speaker: 'NPC_B', text: 'Được rồi về nhà thôi, trễ giờ rồi!' },
            ],
          },
          {
            id: 'next_time',
            text: 'Được rồi, lần sau chụp đẹp hơn.',
            lines: [
              { speaker: 'NPC_A', text: 'Phải vậy chứ' },
              { speaker: 'NPC_B', text: 'Ông chỉ đợi có vậy' },
              { speaker: 'NPC_B', text: 'Được rồi về nhà thôi, trễ giờ rồi!' },
            ],
          },
        ],
      },
      {
        id: 'q_m1_main_01.s08b',
        kind: 'cutscene',
        lines: [
          { speaker: 'player', text: 'Mai mốt nhất định tụi mình phải chụp thêm nhiều tấm nữa nha.' },
          { speaker: 'NPC_A', text: 'Chốt! Sau này chụp đủ một bộ sưu tập luôn!' },
        ],
      },
    ],
  },
];

export const sideQuests: Quest[] = [
  {
    owner: 'DRAFT', ownership_label: 'AI_PROPOSED', status: 'DRAFT', version: 'v0',
    id: 'q_m1_ai_side_01',
    type: 'side',
    scope: 'm1',
    memory_day_id: 'd.g06.01',
    title: '[PLACEHOLDER] Xem bảng phân công trực nhật',
    blocks_main: false,
    steps: [
      {
        id: 'q_m1_ai_side_01.s01',
        kind: 'talk',
        with: 'NPC_B',
        objective: '[PLACEHOLDER] Nghe Châu Tổng nhờ xem bảng phân công trực nhật',
        lines: [
          { speaker: 'NPC_B', text: '[PLACEHOLDER] {g:Ông|Bà} tiện đường qua cột cờ xem bảng phân công trực nhật giúp tui nghen.' },
        ],
      },
      {
        id: 'q_m1_ai_side_01.s02',
        kind: 'goto',
        target: 'itr.thcs.flagpole',
        objective: '[PLACEHOLDER] Đi tới cột cờ xem bảng phân công',
      },
    ],
  },
  {
    owner: 'DRAFT', ownership_label: 'AI_PROPOSED', status: 'DRAFT', version: 'v0',
    id: 'q_m1_ai_daily_01',
    type: 'daily',
    scope: 'm1',
    title: '[PLACEHOLDER] Kiểm tra đồ trực nhật',
    blocks_main: false,
    steps: [
      {
        id: 'q_m1_ai_daily_01.s01',
        kind: 'interact',
        target: 'itr.thcs.duty_spot',
        objective: '[PLACEHOLDER] Sắp xếp lại chổi và giẻ lau ở góc sân',
      },
    ],
  },
];

export const artifact: Artifact = {
  id: 'art_m1_01',
  name: 'Mẩu giấy mật lệnh số 01',
  description: 'Mẩu giấy gấp tư đầy hình vẽ ký hiệu và nét bút bi đỏ sửa lỗi của Châu Tổng.',
  school_year_id: 'g06',
  hook_2026: 'Mật lệnh này… ai viết mà nhìn chẳng hiểu gì hết vậy?',
  appear_when: { quest: 'q_hub_pd_01' },
  target_memory_day_id: 'd.g06.01',
  complete_when: 'day_completed',
  reward_fragment_ids: ['frag.d.g06.01.01', 'frag.d.g06.01.02', 'frag.d.g06.01.03'],
  album_entry_ids: ['alb.d.g06.01.01', 'alb.d.g06.01.02', 'alb.d.g06.01.03', 'alb.d.g06.01.04', 'alb.d.g06.01.05'],
  new_present_action: 'pde_02',
  shape: 'paper',
};

export const fragments: MemoryFragment[] = [
  { id: 'frag.d.g06.01.01', memory_day_id: 'd.g06.01', kind: 'photo', source_quest_id: 'q_m1_main_01', media_spec: 'B' },
  { id: 'frag.d.g06.01.02', memory_day_id: 'd.g06.01', kind: 'note', source_quest_id: 'q_m1_main_01', text: 'Ngày đầu lớp 6, bắt đầu từ một mẩu giấy mật lệnh vẽ linh tinh.' },
  { id: 'frag.d.g06.01.03', memory_day_id: 'd.g06.01', kind: 'artifact' },
];

export const sideFragments: MemoryFragment[] = [
  { id: 'frag.d.g06.01.04', memory_day_id: 'd.g06.01', kind: 'sticker', source_quest_id: 'q_m1_ai_side_01', text: 'Danh sách trực nhật của Châu' },
  { id: 'frag.d.g06.01.05', memory_day_id: 'd.g06.01', kind: 'sticker', source_quest_id: 'q_m1_ai_daily_01', text: 'Dấu trực nhật đầu năm' },
];

export const entries: AlbumEntry[] = [
  { id: 'alb.d.g06.01.01', page_id: 'page.d.g06.01', slot_type: 'main_photo', slot_index: 0, fragment_id: 'frag.d.g06.01.01', source: 'auto_snapshot', required_for_restore: true, snapshot: { camera_id: 'cam.d0601.grocery', at_step_id: 'q_m1_main_01.s07' } },
  { id: 'alb.d.g06.01.02', page_id: 'page.d.g06.01', slot_type: 'note', slot_index: 1, fragment_id: 'frag.d.g06.01.02', source: 'text', required_for_restore: true },
  { id: 'alb.d.g06.01.03', page_id: 'page.d.g06.01', slot_type: 'artifact', slot_index: 2, fragment_id: 'frag.d.g06.01.03', source: 'sticker_art', required_for_restore: true },
];

export const sideEntries: AlbumEntry[] = [
  { id: 'alb.d.g06.01.04', page_id: 'page.d.g06.01', slot_type: 'sticker', slot_index: 3, fragment_id: 'frag.d.g06.01.04', source: 'sticker_art', required_for_restore: false, unlock_quest_id: 'q_m1_ai_side_01', replayable: true },
  { id: 'alb.d.g06.01.05', page_id: 'page.d.g06.01', slot_type: 'quest_record', slot_index: 4, fragment_id: 'frag.d.g06.01.05', source: 'sticker_art', required_for_restore: false, unlock_quest_id: 'q_m1_ai_daily_01', replayable: true },
];
