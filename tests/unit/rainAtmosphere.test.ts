import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { day as paperBoatDay } from '../../src/content/days/d_g07_01';
import { createAtmosphere } from '../../src/world/atmosphere';
import { clouds, skyDome } from '../../src/world/sky';
import { LIGHTING_PRESETS } from '../../src/world/variants';

describe('trời mưa tối âm u & background scene thuyền giấy (d.g07.01)', () => {
  it('d.g07.01 bật biến thể mưa g07_rain và weather_by_step rain_shower từ s01', () => {
    expect(paperBoatDay.map_variant).toBe('g07_rain');
    expect(paperBoatDay.weather_by_step?.['q_m1_main_02.s01']).toBe('rain_shower');
  });

  it('rain_shower và rain_overcast làm bầu trời, mây, sương mù tối âm u hơn nắng sáng và bật hạt mưa', () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#e6eef0', 45, 140);
    const sky = new THREE.Group();
    const dome = skyDome(LIGHTING_PRESETS.morning_sun.sky);
    const cld = clouds();
    sky.add(dome, cld);
    scene.add(sky);

    const sun = new THREE.DirectionalLight('#fff1d8', 1.75);
    const hemi = new THREE.HemisphereLight('#e2f0ff', '#d9c7a6', 1.25);
    const setRate = vi.fn();
    const setActive = vi.fn();
    const fx = {
      addRain: vi.fn(() => ({ root: new THREE.Group(), setRate, setActive })),
    } as unknown as Parameters<typeof createAtmosphere>[1]['fx'];

    const atm = createAtmosphere(scene, { sun, hemi, fx, sky: dome, day: paperBoatDay, stepId: 'q_m1_main_02.s01' }, 'rain_overcast');

    expect(atm.preset).toBe('rain_shower');
    expect(setRate).toHaveBeenCalledWith(1000);
    expect(setActive).toHaveBeenCalledWith(true);

    // Trời & mây phải tối âm u hơn màu trắng/xanh sáng
    const zenith = (dome.material as THREE.ShaderMaterial).uniforms.zenith.value as THREE.Color;
    expect(zenith.r).toBeLessThan(0.25);
    const cloudMat = cld.userData.cloudMat as THREE.MeshBasicMaterial;
    expect(cloudMat.color.r).toBeLessThan(0.45);
    expect((scene.fog as THREE.Fog).far).toBeLessThan(100);
    expect(hemi.intensity).toBeLessThan(LIGHTING_PRESETS.morning_sun.hemiIntensity);
    expect(sun.intensity).toBeLessThan(LIGHTING_PRESETS.morning_sun.sunIntensity);

    atm.dispose();
  });
});
