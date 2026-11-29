import type { MinigameDifficulty, SaveState } from '../core/save';

/**
 * Bật/tắt Kho trò chơi (kèm Nhiệm vụ ngày) theo môi trường.
 * Chưa được chủ dự án duyệt vào game chính → mặc định chỉ có ở bản test / Preview.
 * Muốn đưa lên production: đổi `enabled_in_production` thành true (cần chủ dự án đồng ý).
 */
export const VAULT_CONFIG = {
  enabled_in_test: true,
  enabled_in_production: false,
} as const;

export function isVaultEnabled(appEnv: 'test' | 'production'): boolean {
  return appEnv === 'production' ? VAULT_CONFIG.enabled_in_production : VAULT_CONFIG.enabled_in_test;
}

export interface VaultMinigameMeta {
  id: string;
  title: string;
  icon: string;
  description: string;
  unlockHint: string;
  unlockedByDefault?: boolean;
  supportsNpc?: boolean;
  supportsDifficulty?: boolean;
  defaultOpponentId?: string;
}

export interface VaultNpcMeta {
  id: string;
  name: string;
  tagline: string;
  color: string;
}

export const VAULT_NPCS: readonly VaultNpcMeta[] = [
  { id: 'chr_duc', name: 'Đức "Tí Nổ"', tagline: 'Nhanh nhẹn, thích thách đấu', color: '#e67e22' },
  { id: 'chr_quan', name: 'Quân "Bắp"', tagline: 'Điềm tĩnh, tính toán chắc', color: '#2e86de' },
  { id: 'chr_chau', name: 'Minh Châu', tagline: 'Sắc sảo, ít khi nhường', color: '#9b59b6' },
  { id: 'chr_ha', name: 'Hạ "Mây"', tagline: 'Nhẹ nhàng nhưng khó đoán', color: '#16a085' },
] as const;

export const VAULT_DIFFICULTIES: readonly { id: MinigameDifficulty; label: string; desc: string }[] = [
  { id: 'easy', label: 'Dễ', desc: 'Nhẹ nhàng thư giãn' },
  { id: 'normal', label: 'Thường', desc: 'Cân bằng chuẩn' },
  { id: 'hard', label: 'Khó', desc: 'Thử thách cao thủ' },
] as const;

export const MINIGAME_VAULT_ITEMS: readonly VaultMinigameMeta[] = [
  {
    id: 'mg_oan_quan',
    title: 'Ô ăn quan',
    icon: '🪨',
    description: 'Trò chơi dân gian rải sỏi ăn quan, đấu trí trực tiếp cùng nhóm bạn theo 3 mức độ khó.',
    unlockHint: 'Mở sẵn tại Hub 2026',
    unlockedByDefault: true,
    supportsNpc: true,
    supportsDifficulty: true,
    defaultOpponentId: 'chr_chau',
  },
  {
    id: 'mg_footbag',
    title: 'Đá cầu',
    icon: '🪶',
    description: 'Canh nhịp chuyền cầu liên tiếp cùng bạn bè sân trường, tăng tốc theo độ khó.',
    unlockHint: 'Hoàn thành Đá cầu ở Trang 1',
    supportsNpc: true,
    supportsDifficulty: true,
    defaultOpponentId: 'chr_duc',
  },
  {
    id: 'mg_wipe_board',
    title: 'Lau bảng',
    icon: '🧽',
    description: 'Trực nhật cuối buổi lớp 6, lau sạch vết phấn trên bảng đen trước khi hết giờ.',
    unlockHint: 'Hoàn thành Lau bảng ở Trang 1',
  },
  {
    id: 'mg_cipher',
    title: 'Giải mật lệnh',
    icon: '🔐',
    description: 'Giải mã mẩu giấy bí mật để tìm ra điểm hẹn của nhóm bạn.',
    unlockHint: 'Hoàn thành Giải mật lệnh ở Trang 2',
  },
  {
    id: 'mg_fold_boat',
    title: 'Gấp thuyền giấy',
    icon: '📄',
    description: 'Gấp những nếp giấy ô ly gửi gắm điều ước tuổi học trò.',
    unlockHint: 'Hoàn thành Gấp thuyền giấy ở Trang 2',
  },
  {
    id: 'mg_boat',
    title: 'Đua thuyền giấy',
    icon: '⛵',
    description: 'Điều khiển thuyền giấy vượt rãnh nước mưa sau giờ tan trường.',
    unlockHint: 'Hoàn thành Đua thuyền giấy ở Trang 2',
  },
  {
    id: 'mg_base_build',
    title: 'Dựng Căn cứ',
    icon: '🪵',
    description: 'Thu dọn và sắp xếp lại góc Căn cứ bí mật của nhóm bạn.',
    unlockHint: 'Hoàn thành Dựng Căn cứ ở Trang 3',
  },
  {
    id: 'mg_rules',
    title: 'Luật Căn cứ',
    icon: '📘',
    description: 'Cùng cả nhóm thống nhất những quy ước đầu tiên của Căn cứ Z05.',
    unlockHint: 'Hoàn thành Luật Căn cứ ở Trang 3',
  },
  {
    id: 'mg_noodle',
    title: 'Bóp mì gói',
    icon: '🍜',
    description: 'Chia nhau gói mì sống giòn rụm đúng kiểu học trò giờ ra chơi.',
    unlockHint: 'Hoàn thành Bóp mì gói ở Trang 3',
  },
  {
    id: 'mg_lineup',
    title: 'Xếp đội hình',
    icon: '📸',
    description: 'Sắp xếp vị trí cả nhóm trước ống kính cho bức ảnh kỷ niệm.',
    unlockHint: 'Hoàn thành Xếp đội hình ở Trang 4',
  },
] as const;

export function isMinigameUnlocked(save: SaveState, gameId: string): boolean {
  const meta = MINIGAME_VAULT_ITEMS.find((m) => m.id === gameId);
  if (meta?.unlockedByDefault) return true;
  if (save.unlocked_minigames?.includes(gameId)) return true;
  const story = save.minigames_story?.[gameId];
  return !!story && story.result !== 'quit';
}

export function getVaultStats(save: SaveState, gameId: string): { plays: number; wins: number; bestScore: number } {
  let plays = 0;
  let wins = 0;
  let bestScore = 0;
  for (const [key, rec] of Object.entries(save.minigame_records ?? {})) {
    if (!key.startsWith(`${gameId}:`)) continue;
    plays += rec.plays;
    wins += rec.wins;
    bestScore = Math.max(bestScore, rec.bestScore);
  }
  if (plays === 0) {
    for (const [key, st] of Object.entries(save.minigames ?? {})) {
      if (!key.startsWith(`${gameId}.`)) continue;
      plays += st.wins + st.losses + st.draws;
      wins += st.wins;
    }
  }
  return { plays, wins, bestScore };
}
