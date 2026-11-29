/**
 * Chỗ đứng có bị che mưa không, và đặt vùng phát hạt mưa ở đâu (logic thuần, không cần Three.js để test).
 * Chỉ dùng cho thời tiết môi trường — không đụng hiệu ứng nhòe ký ức.
 */
import { RAIN_SHELTER, type RainShelterKind } from '../config/weather';
import type { ZoneRegion } from './types';

export interface ShelterWorld {
  zoneAt(x: number, z: number): string | null;
  regions(): readonly ZoneRegion[];
}

export interface ShelterConfig {
  indoor_zones: readonly string[];
  covered_zones: readonly string[];
  edge_margin_m: number;
}

export function shelterOf(zone: string | null, cfg: ShelterConfig = RAIN_SHELTER): RainShelterKind {
  if (!zone) return 'open';
  if (cfg.indoor_zones.includes(zone)) return 'indoor';
  if (cfg.covered_zones.includes(zone)) return 'covered';
  return 'open';
}

export interface RainPlacement {
  shelter: RainShelterKind;
  /** false = tắt hạt mưa. */
  active: boolean;
  /** Tâm vùng mưa (x, z). Ngoài trời = vị trí camera. */
  x: number;
  z: number;
}

/**
 * - Ngoài trời: vùng mưa bám camera như cũ.
 * - Trong nhà: tắt hạt mưa.
 * - Dưới mái che: dời tâm vùng mưa ra phía ngoài trời gần nhất sao cho cả ô mưa (cạnh `area`) nằm ngoài mái;
 *   không tìm được phía ngoài trời nào thì tắt.
 * Mái che giả định là khối thẳng trục (rot ≈ 0) như các khu của map_thcs.
 */
export function placeRain(
  world: ShelterWorld, player: { x: number; z: number }, camera: { x: number; z: number }, area: number,
  cfg: ShelterConfig = RAIN_SHELTER,
): RainPlacement {
  const zone = world.zoneAt(player.x, player.z);
  const shelter = shelterOf(zone, cfg);
  if (shelter === 'open') return { shelter, active: true, x: camera.x, z: camera.z };
  if (shelter === 'indoor') return { shelter, active: false, x: camera.x, z: camera.z };

  let region: ZoneRegion | null = null;
  for (const r of world.regions()) {
    if (r.zone !== zone) continue;
    if (Math.abs(player.x - r.cx) <= r.hx && Math.abs(player.z - r.cz) <= r.hz) {
      if (!region || r.hx * r.hz < region.hx * region.hz) region = r;
    }
  }
  if (!region) return { shelter, active: false, x: camera.x, z: camera.z };

  const half = area / 2 + cfg.edge_margin_m;
  const sides = [
    { x: player.x, z: region.cz + region.hz + half, probeX: player.x, probeZ: region.cz + region.hz + 1, d: region.cz + region.hz - player.z },
    { x: player.x, z: region.cz - region.hz - half, probeX: player.x, probeZ: region.cz - region.hz - 1, d: player.z - (region.cz - region.hz) },
    { x: region.cx + region.hx + half, z: player.z, probeX: region.cx + region.hx + 1, probeZ: player.z, d: region.cx + region.hx - player.x },
    { x: region.cx - region.hx - half, z: player.z, probeX: region.cx - region.hx - 1, probeZ: player.z, d: player.x - (region.cx - region.hx) },
  ].sort((a, b) => a.d - b.d);
  for (const s of sides) {
    const outside = world.zoneAt(s.probeX, s.probeZ);
    if (outside && shelterOf(outside, cfg) === 'open') return { shelter, active: true, x: s.x, z: s.z };
  }
  return { shelter, active: false, x: camera.x, z: camera.z };
}
