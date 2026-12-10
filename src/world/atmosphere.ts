import { gsap } from 'gsap';
import * as THREE from 'three';
import type { MemoryDay } from '../content/types';
import type { EventBus } from '../core/eventBus';
import type { Fx, RainFx, WeatherFx } from '../render/fx';
import { RAIN_SHELTER, type RainShelterKind } from '../config/weather';
import { placeRain, type ShelterWorld } from './rainShelter';
import { rainbowArc, starField } from './sky';
import { LIGHTING_PRESETS } from './variants';

export interface AtmosphereDeps {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fx: Fx | null;
  sky?: THREE.Mesh | null;
  sunOffset?: THREE.Vector3;
  day?: MemoryDay | null;
  camera?: THREE.Camera;
  bus?: EventBus;
  stepId?: string | null;
  /** Bản đồ để biết người chơi đang ở trong nhà / dưới mái che (mưa không rơi xuyên trần). */
  world?: ShelterWorld;
  /** Vị trí người chơi (đọc mỗi khung hình). */
  playerPos?: () => { x: number; z: number };
  /** Tiếng mưa nền: gain 0 = tắt. Mặc định không phát (test/Node). */
  rainAudio?: (gain: number, lowpassHz: number) => void;
}

export interface Atmosphere {
  readonly preset: string;
  /** Chỗ người chơi đang đứng so với mưa: ngoài trời / dưới mái che / trong nhà. */
  readonly shelter: RainShelterKind;
  set(presetName: string, tweenSec?: number): boolean;
  update(dt: number): void;
  dispose(): void;
}

export function createAtmosphere(scene: THREE.Scene, deps: AtmosphereDeps, initial?: string | null): Atmosphere {
  const { hemi, sun, sky, fx } = deps;
  const skyRoot = sky?.parent ?? scene;
  const clouds = skyRoot.getObjectByName('clouds');
  let arc: ReturnType<typeof rainbowArc> | undefined;
  let stars: ReturnType<typeof starField> | undefined;
  let rain: RainFx | undefined;
  let fire: WeatherFx | undefined;
  let tween: gsap.core.Timeline | undefined;
  let elapsed = 0, name = '';
  let rainRate = 0, shelter: RainShelterKind = 'open';
  let audioKey = '';
  const RAIN_AREA = 17;
  const camPos = new THREE.Vector3();

  /** Đặt vùng hạt mưa theo chỗ người chơi đứng + chỉnh tiếng mưa nền. */
  function placeRainFx() {
    if (deps.camera) deps.camera.getWorldPosition(camPos);
    else if (sky) sky.getWorldPosition(camPos);
    const raining = rainRate > 0;
    if (deps.world && deps.playerPos) {
      const p = placeRain(deps.world, deps.playerPos(), { x: camPos.x, z: camPos.z }, RAIN_AREA);
      shelter = p.shelter;
      if (rain) {
        rain.root.position.set(p.x, camPos.y, p.z);
        rain.setActive(raining && p.active);
      }
    } else {
      shelter = 'open';
      if (rain) { rain.root.position.copy(camPos); rain.setActive(raining); }
    }
    if (!deps.rainAudio || !RAIN_SHELTER.ambience_enabled) return;
    const level = raining ? (RAIN_SHELTER.preset_level[name] ?? 1) : 0;
    const a = RAIN_SHELTER.audio[shelter];
    const key = `${level}|${shelter}`;
    if (key === audioKey) return;
    audioKey = key;
    deps.rainAudio(a.gain * level, a.lowpass_hz);
  }

  function set(presetName: string, tweenSec = 0) {
    if (!Object.hasOwn(LIGHTING_PRESETS, presetName)) return false;
    const p = LIGHTING_PRESETS[presetName];
    name = presetName;
    tween?.kill();
    tween = gsap.timeline({ paused: true, defaults: { duration: tweenSec, ease: 'sine.inOut' } });
    elapsed = 0;
    const color = (target: THREE.Color, hex: string) => {
      const c = new THREE.Color(hex);
      tween!.to(target, { r: c.r, g: c.g, b: c.b }, 0);
    };
    if (scene.fog) {
      color(scene.fog.color, p.fog);
      if (scene.fog instanceof THREE.Fog) {
        const [near, far] = presetName === 'rain_shower' ? [18, 85] : presetName === 'rain_overcast' ? [28, 110] : [45, 140];
        tween.to(scene.fog, { near, far }, 0);
      }
    }
    const cloudMat = clouds?.userData.cloudMat as THREE.MeshBasicMaterial | undefined;
    if (cloudMat) {
      color(cloudMat.color, presetName === 'rain_shower' ? '#495563' : presetName === 'rain_overcast' ? '#727e8c' : '#ffffff');
    }
    if (sky?.material instanceof THREE.ShaderMaterial) {
      for (const [i, band] of ['zenith', 'middle', 'horizon'].entries()) {
        color(sky.material.uniforms[band].value, p.sky[i]);
      }
    }
    color(hemi.color, p.hemiSky);
    color(hemi.groundColor, p.hemiGround);
    color(sun.color, p.sunColor);
    tween.to(hemi, { intensity: p.hemiIntensity }, 0).to(sun, { intensity: p.sunIntensity }, 0);
    const [x, y, z] = p.sunPos;
    tween.to(deps.sunOffset ?? sun.position, { x, y, z }, 0);
    if (tweenSec <= 0) tween.progress(1);

    const rate = presetName === 'summer_shower' || presetName === 'rain_shower' ? 1000 : presetName === 'rain_overcast' ? 320 : 0;
    rainRate = rate;
    if (rate && fx) {
      rain ??= fx.addRain({ rate, area: RAIN_AREA });
      rain.setRate(rate);
    }
    placeRainFx();
    if (presetName === 'after_rain_rainbow' && !arc) { arc = rainbowArc(); skyRoot.add(arc); }
    if (arc) arc.visible = presetName === 'after_rain_rainbow';
    if (presetName === 'night_campfire') {
      if (!stars) { stars = starField(); skyRoot.add(stars); }
      if (fx && !fire) fire = fx.addCampfire(new THREE.Vector3(0, 0, 0));
    }
    if (clouds) clouds.visible = presetName !== 'night_campfire';
    if (stars) stars.visible = presetName === 'night_campfire';
    fire?.setActive(presetName === 'night_campfire');
    return true;
  }

  if (initial) set(initial);
  const weather = deps.day?.weather_by_step;
  if (deps.stepId && weather?.[deps.stepId]) set(weather[deps.stepId]);
  const unsubscribe = deps.bus?.on('step_activated', ({ step_id }) => {
    const preset = weather?.[step_id];
    if (preset && preset !== name) set(preset, 1.4);
  });

  return {
    get preset() { return name; },
    get shelter() { return shelter; },
    set,
    update(dt) {
      if (tween && elapsed < tween.duration()) {
        elapsed = Math.min(tween.duration(), elapsed + dt);
        tween.time(elapsed);
      }
      if (rainRate > 0) placeRainFx();
    },
    dispose() {
      unsubscribe?.();
      tween?.kill();
      for (const object of [arc, stars]) {
        if (!object) continue;
        object.removeFromParent(); object.geometry.dispose(); object.material.dispose();
      }
      rain?.setActive(false);
      if (audioKey && deps.rainAudio) deps.rainAudio(0, 0);
      fire?.setActive(false);
    },
  };
}
