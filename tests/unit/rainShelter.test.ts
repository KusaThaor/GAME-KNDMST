/**
 * Mưa môi trường (rain_shower / rain_overcast) không rơi trong lớp học / dưới mái hành lang.
 * Chạy trên bản đồ map_thcs thật. Không liên quan hiệu ứng nhòe ký ức.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { day as paperBoatDay } from '../../src/content/days/d_g07_01';
import { RAIN_SHELTER } from '../../src/config/weather';
import { createAtmosphere } from '../../src/world/atmosphere';
import { placeRain, shelterOf } from '../../src/world/rainShelter';
import { loadWorld, type World } from '../../src/world/world';
import { readAsset } from '../../scripts/world-cli';
import { THCS, Z } from './world/helpers';

const AREA = 17;
let world: World;

beforeAll(async () => {
  world = await loadWorld(THCS, { fetchAsset: readAsset });
});

/** Một điểm bất kỳ nằm trong khu `zone` (tâm khối nhỏ nhất của khu). */
function pointIn(zone: string): { x: number; z: number } {
  const r = world.regions().filter((x) => x.zone === zone).sort((a, b) => a.hx * a.hz - b.hx * b.hz)[0];
  expect(r, `khu ${zone}`).toBeTruthy();
  expect(world.zoneAt(r.cx, r.cz)).toBe(zone);
  return { x: r.cx, z: r.cz };
}

describe('mưa môi trường theo chỗ đứng (map_thcs)', () => {
  it('phân loại khu: lớp = trong nhà, hành lang = mái che, sân/cổng/bãi/căn cứ = ngoài trời', () => {
    expect(shelterOf(Z('classroom'))).toBe('indoor');
    expect(shelterOf(Z('corridor'))).toBe('covered');
    for (const z of ['yard', 'gate', 'field', 'base']) expect(shelterOf(Z(z))).toBe('open');
    expect(shelterOf(null)).toBe('open');
  });

  it('ngoài sân: vùng mưa bám camera như cũ', () => {
    const p = pointIn(Z('yard'));
    const cam = { x: p.x + 3, z: p.z + 4 };
    expect(placeRain(world, p, cam, AREA)).toEqual({ shelter: 'open', active: true, x: cam.x, z: cam.z });
  });

  it('trong lớp học: tắt hạt mưa', () => {
    const p = pointIn(Z('classroom'));
    expect(placeRain(world, p, p, AREA)).toMatchObject({ shelter: 'indoor', active: false });
  });

  it('dưới mái hành lang: cả ô mưa bị dời ra ngoài trời, không chạm vào hành lang', () => {
    const p = pointIn(Z('corridor'));
    const r = placeRain(world, p, p, AREA);
    expect(r).toMatchObject({ shelter: 'covered', active: true });
    const half = AREA / 2;
    // Bốn góc + tâm + trung điểm các cạnh của ô mưa đều ở khu ngoài trời (hoặc ngoài bản đồ), không ở lớp/hành lang.
    for (const dx of [-half, 0, half]) for (const dz of [-half, 0, half]) {
      const zone = world.zoneAt(r.x + dx, r.z + dz);
      expect(zone === null || shelterOf(zone) === 'open', `(${dx},${dz}) → ${zone}`).toBe(true);
    }
    // Vẫn ở sát người chơi (đủ gần để thấy mưa ngoài hiên).
    expect(Math.hypot(r.x - p.x, r.z - p.z)).toBeLessThan(half + 4);
  });
});

describe('atmosphere: hạt mưa + tiếng mưa đổi theo chỗ đứng', () => {
  function setup(player: { x: number; z: number }) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#e6eef0', 45, 140);
    const sun = new THREE.DirectionalLight('#fff1d8', 1.75);
    const hemi = new THREE.HemisphereLight('#e2f0ff', '#d9c7a6', 1.25);
    const root = new THREE.Group();
    const setActive = vi.fn();
    const fx = { addRain: vi.fn(() => ({ root, setRate: vi.fn(), setActive })) } as unknown as Parameters<typeof createAtmosphere>[1]['fx'];
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(player.x, 3, player.z + 4);
    const pos = { ...player };
    const rainAudio = vi.fn();
    const atm = createAtmosphere(scene, {
      sun, hemi, fx, camera, day: paperBoatDay, stepId: 'q_m1_main_02.s01',
      world, playerPos: () => pos, rainAudio,
    });
    return { atm, root, setActive, rainAudio, pos, camera };
  }

  it('đi từ sân vào lớp: hạt mưa tắt, tiếng mưa chuyển lowpass trầm + nhỏ; ra lại sân thì mưa bật lại', () => {
    const yard = pointIn(Z('yard'));
    const { atm, setActive, rainAudio, pos } = setup(yard);
    expect(atm.preset).toBe('rain_shower');
    expect(atm.shelter).toBe('open');
    expect(setActive).toHaveBeenLastCalledWith(true);
    expect(rainAudio).toHaveBeenLastCalledWith(RAIN_SHELTER.audio.open.gain, RAIN_SHELTER.audio.open.lowpass_hz);

    Object.assign(pos, pointIn(Z('classroom')));
    atm.update(1 / 30);
    expect(atm.shelter).toBe('indoor');
    expect(setActive).toHaveBeenLastCalledWith(false);
    const [gain, hz] = rainAudio.mock.lastCall!;
    expect(gain).toBeLessThan(RAIN_SHELTER.audio.open.gain);
    expect(hz).toBeLessThan(RAIN_SHELTER.audio.open.lowpass_hz);

    Object.assign(pos, yard);
    atm.update(1 / 30);
    expect(atm.shelter).toBe('open');
    expect(setActive).toHaveBeenLastCalledWith(true);

    const calls = rainAudio.mock.calls.length;
    atm.update(1 / 30);
    expect(rainAudio.mock.calls.length, 'không gọi lại âm thanh khi chỗ đứng không đổi').toBe(calls);

    atm.dispose();
    expect(rainAudio).toHaveBeenLastCalledWith(0, 0);
  });

  it('đứng dưới mái hành lang: hạt mưa vẫn bật nhưng ô mưa nằm ngoài hành lang', () => {
    const { atm, root, setActive } = setup(pointIn(Z('corridor')));
    expect(atm.shelter).toBe('covered');
    expect(setActive).toHaveBeenLastCalledWith(true);
    const zone = world.zoneAt(root.position.x, root.position.z);
    expect(zone === null || shelterOf(zone) === 'open').toBe(true);
    atm.dispose();
  });

  it('trời tạnh (preset không mưa): tắt tiếng mưa nền', () => {
    const { atm, rainAudio } = setup(pointIn(Z('yard')));
    atm.set('morning_sun');
    expect(rainAudio).toHaveBeenLastCalledWith(0, RAIN_SHELTER.audio.open.lowpass_hz);
    atm.dispose();
  });
});
