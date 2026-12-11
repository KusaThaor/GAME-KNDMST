/**
 * Scene một Ngày ký ức: nạp bản đồ (các khu xuất từ Blender) + biến thể theo năm học, đặt NPC và điểm tương tác theo marker,
 * rồi nối 3 hệ dùng chung: PlayerController (đi lại + va chạm), CameraManager (camera thứ ba), ZoneTracker (đổi khu, portal).
 *
 * File này KHÔNG chứa tọa độ, tên mesh hay phím bấm: vị trí đến từ marker trong Blender (qua world/dayBindings.ts),
 * thông số camera/phím đến từ src/config/camera.ts. Xem docs/S2_WORLD_ARCHITECTURE.md.
 */
import * as THREE from 'three';
import { CameraManager, type LookInput } from '../../actors/camera/cameraManager';
import type { Motion } from '../../actors/character/animate';
import type { Expression } from '../../actors/character/build';
import type { CharacterId } from '../../actors/character/presets';
import type { Avatar } from '../../actors/player/avatar';
import { DEFAULT_RIG_ADAPTER, type CharacterRigAdapter } from '../../actors/player/rigAdapter';
import { speedScale } from '../../core/motionSettings';
import { DEFAULT_MOVE, PlayerController, type MoveConfig, type MoveIntent } from '../../actors/player/controller';
import { CAMERA_PRESETS, DEFAULT_CAMERA_PRESET, type CameraPreset } from '../../config/camera';
import type { OutfitStyle } from '../../config/cosmetics';
import { GAME_CONFIG } from '../../config/game';
import type { ContentIndex } from '../../content/indexContent';
import type { CameraPoint, Gender, MemoryDay, PlayerGuide, StandZone } from '../../content/types';
import { toon, flat } from '../../render/materials';
import { canvasTexture } from '../../render/canvasTex';
import { createFx } from '../../render/fx';
import { addDaylight } from '../../render/stage';
import { ART_STYLES, DEFAULT_ART_STYLE, type ArtStyle } from '../../render/style';
import { createAtmosphere, type AtmosphereDeps } from '../../world/atmosphere';
import { bindCamera, bindDay, bindStandZone, type Placed } from '../../world/dayBindings';
import { mountDressing } from '../../world/dressing';
import { WORLD_MANIFESTS } from '../../world/maps';
import { clouds, skyDome } from '../../world/sky';
import { ZoneTracker, type TravelEvent } from '../../world/travel';
import { CollisionWorld } from '../../world/collision';
import type { ColliderShape, ExtraCollider, WorldManifest, WorldProblem } from '../../world/types';
import { DECOR_SETS, DEFAULT_DECOR, DEFAULT_LIGHTING, LIGHTING_PRESETS, assetDecorSet, applySchoolDecor } from '../../world/variants';
import { loadWorld, World, WORLD_EXTRAS, WorldLoadError } from '../../world/world';
import { disposeScene } from '../view';
import { PHOTO_MODE_CONFIG } from '../../config/photoMode';
import { bodyInFrame, headTooClose, keepWithin, type Anchor, type Vec3 } from '../../systems/photoRig';
import { chooseRunSpot, findStandSpot, guideHome } from '../../systems/photoRun';
import { walkField, type WalkField } from '../../systems/walkField';
import { crowdSafeMotion, friendChoiceFor, friendExpression, friendMotion, isFriendNear, nearestGap, nearestToPoint, shortName, spreadApart, type FriendsSetting } from '../../systems/photoFriends';
import { createTripod, type Tripod } from '../../world/props/tripod';
import { faceVisibility, type FaceInfo, type FaceResult } from '../../systems/photoChallenge';

export interface DayTarget { id: string; label: string; position: THREE.Vector3; kind: 'npc' | 'object' | 'marker'; radius: number; zone: string | null }
/** Ý định của người chơi trong một khung hình. `null` = đang khóa (thoại, bảng, ảnh xem trước…). */
export interface DayPose { x: number; y: number; z: number; facing: number; yaw: number; pitch: number; distance: number }
export interface DayControl { move: MoveIntent | null; look: LookInput | null }
export interface StandSpot { center: [number, number]; y: number; radius: number; facing?: number }
export interface MarkerSpot { x: number; y: number; z: number; facing: number }
export interface MoveActorOptions {
  /** Dẫn đường: tạm dừng chờ nếu người chơi tụt lại quá ngưỡng (không khóa điều khiển player, có timeout an toàn). */
  leadPlayer?: boolean;
  /** Khoảng cách tối đa (m) trước khi NPC tạm dừng chờ người chơi (mặc định 6 m). */
  leadDistance?: number;
  /** Thời gian chờ tối đa (s) cho mỗi lượt chờ người chơi (mặc định 6 s) để bot/E2E không kẹt. */
  leadTimeout?: number;
  /** Giới hạn thời gian di chuyển tối đa (s) khi gặp vật cản (mặc định 20 s). */
  maxDuration?: number;
  /** Hệ số tốc độ (1 = đi/chạy thường). */
  speed?: number;
  /** Đường bị chắn thì tìm lối vòng (dẫn đường, chạy tới người chơi). */
  aroundPlayer?: boolean;
}

export interface DaySceneOptions extends Pick<AtmosphereDeps, 'bus' | 'stepId' | 'rainAudio'> {
  /** Phong cách hình ảnh (mặc định: DEFAULT_ART_STYLE trong render/style.ts). */
  style?: ArtStyle;
  /** Tải lại trang giữa Ngày: đứng ở điểm xuất hiện của khu này thay vì điểm xuất hiện của Ngày. */
  startZone?: string | null;
  /** Chỗ cắm model nhân vật (mặc định: nhân vật dựng bằng code). Xem actors/player/rigAdapter.ts. */
  rigAdapter?: CharacterRigAdapter;
  /** Tự cung cấp dữ liệu GLB (test). */
  fetchAsset?: (url: string) => Promise<ArrayBuffer>;
  /** Đọc flag của bản lưu cho đồ trang trí (vd. 'm1.base_decor'). Không truyền → mọi flag là undefined. */
  flag?: (name: string) => unknown;
  /** Trang phục tùy chỉnh của người chơi. */
  playerOutfit?: OutfitStyle;
}

/** Trạng thái camera/nhân vật do máy ảnh tự do đặt mỗi khung hình. */
export interface PhotoRig {
  /** 'lens' = màn hình nhìn qua máy ảnh; 'follow' = camera bám theo như thường (nhìn thấy chân máy). */
  view: 'lens' | 'follow';
  pose: { position: Vec3; look_at: Vec3; fov: number };
  /** Hướng "đi tới" khi nhìn qua máy ảnh; null = theo camera. */
  moveYaw: number | null;
  hidePlayer: boolean;
  motion: Motion | null;
  face: Expression | null;
  friends: FriendsSetting;
  anchor: Anchor | null;
  /** Đứng yên dù người chơi đang bấm đi (đã vào thế). */
  hold: boolean;
}

export interface DayScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  targets: DayTarget[];
  playerPosition: THREE.Vector3;
  /** Lỗi/nhắc khi nạp bản đồ và khi nối nội dung với marker. Rỗng = mọi thứ khớp. */
  problems: WorldProblem[];
  /** true = không nạp được bản đồ, đang dùng mặt bằng tạm. */
  readonly placeholder: boolean;
  /** Khu người chơi đang đứng. */
  readonly zone: string | null;
  /** Chỗ đứng so với mưa (ngoài trời / dưới mái che / trong nhà) — thời tiết môi trường, không phải nhòe ký ức. */
  readonly rainShelter?: 'open' | 'covered' | 'indoor';
  onZoneChange: ((to: string, from: string | null) => void) | null;
  update(dt: number, t: number, ctl: DayControl): void;
  /** Đặt người chơi tới một điểm (tự bám sàn, tự đẩy ra khỏi vật cản). */
  teleport(x: number, z: number, facing?: number): void;
  /** Đưa người chơi về một điểm xuất hiện (mặc định: điểm xuất hiện của Ngày) — "Về chỗ an toàn", "Chơi lại Ngày". */
  toSpawn(id?: string | null): void;
  /** Portal kiểu "bấm để đi" tại chỗ đang đứng (null = không có). */
  portalPrompt(): { id: string; label: string } | null;
  usePortal(): boolean;
  setHighlights(ids: string[]): void;
  setPrimaryTarget(id: string | null): void;
  mapRegions(): { zone: string; open: boolean; cx: number; cz: number; hx: number; hz: number; rot: number }[];
  /** Chụp / khôi phục tư thế người chơi + camera (Thử điều khiển trong Cài đặt: kết thúc thử về đúng chỗ cũ). */
  poseSnapshot(): DayPose;
  restorePose(p: DayPose): void;
  navState(): { x: number; z: number; facing: number; cameraYaw: number; locked: boolean };
  /** Vào máy ảnh tự do: chỗ đặt mắt ngắm và hướng đang nhìn (quy ước yaw của CameraManager). */
  photoStart(): { yaw: number; eyeHeight: number };
  /** Máy ảnh tự do đang điều khiển camera/dáng đứng. null = trả mọi thứ về như trước. */
  setPhotoRig(rig: PhotoRig | null): void;
  /**
   * Chân máy sắp đặt ngay chỗ đang đứng (ống kính ở `lens`, nhìn theo yaw/pitch): đưa người chơi ra đứng trước ống kính,
   * trong ảnh 4:3 ở fov mặc định, quay mặt về máy. false = không có chỗ đứng nào (không dời ai cả).
   */
  photoStepOut(lens: Vec3, yaw: number, pitch: number): boolean;
  /**
   * Bấm Chụp: nhớ chỗ đứng + hướng mặt hiện tại, đưa người chơi ra cạnh máy (chỗ có đường về ngắn nhất, không chắn ống kính).
   * Trả chỗ đã nhớ để đặt vòng sáng; null = không tìm được chỗ nào, không dời ai.
   */
  photoStartRun(lens: Vec3, yaw: number, pitch: number): Vec3 | null;
  /** Còn cách chỗ đã nhớ bao xa trên mặt đất (m); null = chưa nhớ chỗ nào. */
  photoSpotDistance(): number | null;
  /** Đưa người chơi về đúng vị trí và hướng mặt đã nhớ. */
  photoReturnToSpot(): void;
  /** Bỏ chỗ đã nhớ (gỡ máy, thoát chế độ chụp). Không dời ai. */
  photoForgetSpot(): void;
  /** Camera bám theo ra sau lưng người chơi, nhìn về chỗ đã nhớ (bấm tới là chạy thẳng về đó). */
  photoLookAtSpot(): void;
  /** Vòng sáng chỗ nên đứng khi đang đếm giờ; không lọt vào ảnh chụp bằng chân máy. */
  setPhotoMark(at: Vec3 | null): void;
  setPhotoMarkVisible(visible: boolean): void;
  readonly playerHeight: number;
  /** Số bạn đứng gần đang tạo dáng cùng. */
  photoFriendCount(): number;
  /** Các bạn đứng gần đang tạo dáng cùng (đúng thứ tự cố định), kèm tên ngắn cho nhãn. */
  photoFriendList(): { id: string; name: string }[];
  /** Bạn nào nằm dưới điểm chạm (toạ độ NDC của khung 3D); null = không trúng ai. */
  photoPickFriend(ndcX: number, ndcY: number): string | null;
  /** Người chơi đang bấm đi (kể cả khi đang bị giữ yên). */
  photoPushing(): boolean;
  /** Gọi `draw` khi cảnh đúng như lúc máy `lens` bấm: không chân máy, không vòng đứng, người chơi hiện nếu không sát ống kính. */
  asPhotographed(lens: THREE.Camera, draw: () => void): void;
  /** Xoay người chơi một góc (rad). */
  rotatePlayer(delta: number): void;
  /** Dựng / gỡ chân máy; `y` là độ cao ống kính (tọa độ thế giới). */
  setTripod(at: { x: number; y: number; z: number; yaw: number } | null): void;
  setTripodLed(on: boolean): void;
  setTripodVisible(visible: boolean): void;
  /** Vòng đứng khi chụp ảnh, đã đổi từ ID marker ra tọa độ. */
  standSpot(zone: StandZone | null | undefined): StandSpot | null;
  setStandZone(spot: StandSpot | null): void;
  setPlayerMotion(m: Motion | null): void;
  /** Người chơi đang ngồi theo dàn cảnh (cue `motion: 'sit'`/`'sit_ground'`) — controlGate giữ tại ghế khi có thoại. */
  playerSeated(): boolean;
  setPlayerFacing(facing: number): void;
  /** Máy ảnh ảo đặt sẵn (khai trong nội dung của Ngày). null = bản đồ không có marker máy ảnh đó. */
  cameraFor(point: CameraPoint): THREE.PerspectiveCamera | null;
  /** Giữ camera của người chơi ở khung của một máy ảnh đặt sẵn (khung ngắm, cutscene); null = trả lại camera bám theo. */
  lockCamera(point: CameraPoint | null): void;
  /** Lướt mượt camera tới máy ảnh đặt sẵn trong `durationMs` ms; null = trả về người chơi. */
  dollyCamera(point: CameraPoint | null, durationMs?: number): void;
  lockWeatherCamera(stepId: string): boolean;
  /** Mọi nhân vật trong danh sách có nằm trong khung của máy ảnh không. */
  allInFrame(cam: THREE.PerspectiveCamera, actors: string[]): boolean;
  /** GDD Trang 1 §10.2 (b): mặt từng nhân vật có trong khung, không bị cắt/che quá ngưỡng (lấy mẫu + raycast vật che). */
  faceCheck?(cam: THREE.PerspectiveCamera, actors: string[]): Record<string, FaceResult>;
  /** Khóa biểu cảm của người chơi (thử thách ảnh); null = mặt theo dáng. */
  setPlayerExpression?(face: Expression | null): void;
  /** Ẩn/hiện các thứ không được dính vào ảnh (vòng đánh dấu, mũi tên). */
  setGizmosVisible(v: boolean): void;
  /** Đọc tọa độ marker (`spot.*`, `itr.*`, `spawn.*`, …) theo ID từ bản đồ. */
  markerSpot(id: string): MarkerSpot | null;
  /** Di chuyển actor ('player' hoặc 'NPC_*') mượt tới marker, tránh vật cản đơn giản. */
  moveActor(actor: string, toMarkerId: string, pace?: 'walk' | 'run', opts?: MoveActorOptions): Promise<void>;
  /** Như `moveActor` nhưng tới tọa độ (x, z) — dùng khi dẫn đường theo tuyến (guideRunner). */
  moveActorToPoint(actor: string, x: number, z: number, pace?: 'walk' | 'run', opts?: MoveActorOptions): Promise<void>;
  /** Dừng actor đang tự đi (nếu có) và cho đứng yên (NPC: motion idle, cập nhật vật cản). */
  stopActor(actor: string): void;
  /** Mở/đóng cửa khóa được (`MemoryDay.closed_doors`): bật/tắt vật cản + mô hình cửa. ID không có trong Ngày này → bỏ qua. */
  setDoorOpen(id: string, open: boolean): void;
  /** true = đã mở, false = đang đóng, null = Ngày này không có cửa đó. */
  doorOpen(id: string): boolean | null;
  /** Khu của một điểm trên bản đồ (null = ngoài mọi khu). */
  zoneAt(x: number, z: number): string | null;
  /** Dịch chuyển tức thời actor tới marker, cập nhật collider & hướng mặt. */
  teleportActor(actor: string, toMarkerId: string): boolean;
  /** Quay mặt actor về phía actor khác ('player' / 'NPC_*') hoặc marker ID. Người chơi: camera đặt lại sau lưng nếu không bị khóa. */
  faceActor(actor: string, toward: string): void;
  /** Đặt motion cho actor ('idle' trả player về điều khiển tự do). */
  setActorMotion(actor: string, motion: string): void;
  setPlayerOutfit(outfit?: OutfitStyle): void;
  /** Ẩn/hiện actor; nếu là NPC thì đồng thời vô hiệu hóa/kích hoạt lại tương tác & collider. */
  setActorVisible(actor: string, visible: boolean): void;
  /** Bật/tắt hiệu ứng ký ức nhòe (cuối mỗi Trang trước khi tìm vật chốt). */
  setMemoryBlur(active: boolean, targetId?: string | null): void;
  /** Đổi ánh sáng/thời tiết sang preset có sẵn (LIGHTING_PRESETS), chuyển trong `tweenSec` giây (0 = ngay). BUG-T1-B. */
  setWeather(preset: string, tweenSec?: number): boolean;
  /** Trạng thái camera/điều khiển — cho công cụ test. `weather` = preset ánh sáng đang dùng. */
  debug(): { yaw: number; pitch: number; distance: number; cameraDistance: number; locked: boolean; preset: string; state: string; y: number; facing: number; weather: string };
  setActorProp(actor: string, propId: string | null): void;
  /**
   * Nhân vật chạy tới chỗ người chơi (đuổi theo vị trí hiện tại), dừng trước mặt và quay nhìn. Ở quá xa hoặc bị tường che
   * thì xuất hiện lại gần đó rồi chạy nốt; kẹt dọc đường thì được đặt cạnh người chơi — cốt truyện không kẹt.
   * Trả false khi cảnh bị hủy giữa chừng.
   */
  approachPlayer(actor: string): Promise<boolean>;
  setPlayerFollowers(actors: readonly string[]): void;
  setPlayerGuide(guide: PlayerGuide | undefined, paused?: boolean): void;
  /** Vị trí + hướng mặt hiện tại của một nhân vật; null = không có nhân vật đó. */
  actorPose(actor: string): MarkerSpot | null;
  /** Bong bóng thoại "…" trên đầu các NPC trong danh sách (NPC bị ẩn / đang chạy thì không hiện). Danh sách rỗng = ẩn hết. */
  setTalkBubbles(ids: readonly string[]): void;
  /** Bong bóng đang hiện và chỗ của nó — cho công cụ test. */
  talkBubbles(): { id: string; x: number; y: number; z: number }[];
  /** Đang có actor tự đi theo cảnh dàn sẵn (`moveActor` chưa tới nơi) — Góc khám phá ẩn món khi đó. */
  busy(): boolean;
  /** Đạo diễn đang điều khiển cảnh: có actor đang được dắt đi (kể cả người chơi) hoặc camera đang khóa khung cutscene. */
  directing(): boolean;
  dispose(): void;
}

const VALID_MOTIONS = new Set<Motion>(['idle', 'walk', 'run', 'talk', 'pose_peace', 'pose_wave', 'pose_tada', 'cheer', 'sit', 'sit_ground', 'think', 'cool']);
const turnToward = (cur: number, want: number, k: number) => cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * Math.min(1, k);

const GRADE_FOR_VARIANT = { AGE_G6_7: 6, AGE_G8_9: 9 } as const;
const emptyManifest = (mapId: string, spawn: string): WorldManifest => ({ schema: 1, map_id: mapId, title: '', asset_root: '/', default_spawn: spawn, camera_preset: DEFAULT_CAMERA_PRESET, zones: [] });

export async function buildDayScene(day: MemoryDay, idx: ContentIndex, gender: Gender, opts: DaySceneOptions = {}): Promise<DayScene> {
  const map = idx.pack.maps.find((m) => m.id === day.map_id);
  const variant = map?.variants.find((v) => v.variant_id === day.map_variant);
  const decor = DECOR_SETS[variant?.decor_set ?? ''] ?? DEFAULT_DECOR;
  const light = LIGHTING_PRESETS[variant?.lighting_preset ?? ''] ?? DEFAULT_LIGHTING;
  const year = idx.pack.school_years.find((y) => y.id === day.school_year_id);
  const grade = GRADE_FOR_VARIANT[(year?.age_variant ?? 'AGE_G6_7') as keyof typeof GRADE_FOR_VARIANT] ?? 6;

  // ---- bản đồ ----
  const manifest = WORLD_MANIFESTS[day.map_id];
  let world: World;
  if (!manifest) {
    world = World.placeholder(emptyManifest(day.map_id, day.spawn_point ?? 'spawn.none'), [{ level: 'error', code: 'map_without_world', ref: day.map_id, message: `Bản đồ ${day.map_id} chưa có manifest (src/world/maps/${day.map_id}.world.json)` }]);
  } else {
    try {
      world = await loadWorld(manifest, { openZones: day.open_zones ?? 'all', decorSet: assetDecorSet(variant?.decor_set), style: opts.style ?? ART_STYLES[DEFAULT_ART_STYLE], fetchAsset: opts.fetchAsset, extras: WORLD_EXTRAS[day.map_id] ?? null });
    } catch (e) {
      world = World.placeholder(manifest, e instanceof WorldLoadError ? e.problems : [{ level: 'error', code: 'asset_load_failed', ref: day.map_id, message: String((e as Error)?.message ?? e) }]);
    }
  }
  applySchoolDecor(world.root, decor);
  const presetName = (zone: string | null) => manifest?.zones.find((z) => z.id === zone)?.camera_preset ?? manifest?.camera_preset ?? DEFAULT_CAMERA_PRESET;
  const presetOf = (zone: string | null): CameraPreset => CAMERA_PRESETS[presetName(zone)] ?? CAMERA_PRESETS[DEFAULT_CAMERA_PRESET];

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(light.fog, 45, 140);
  const sunOffset = new THREE.Vector3(...light.sunPos);
  const { hemi, sun } = addDaylight(scene, { sun: sunOffset.clone(), shadowSize: 24 });
  hemi.color.set(light.hemiSky); hemi.groundColor.set(light.hemiGround); hemi.intensity = light.hemiIntensity;
  sun.color.set(light.sunColor); sun.intensity = light.sunIntensity;
  const hemiBase = hemi.intensity;
  const sunBase = sun.intensity;
  const fogBaseColor = (scene.fog as THREE.Fog).color.clone();
  const fogBlurColor = new THREE.Color('#c8c2b8');
  const fogBaseNear = (scene.fog as THREE.Fog).near;
  const fogBaseFar = (scene.fog as THREE.Fog).far;
  let memoryBlurActive = false;
  let memoryBlurFactor = 0;

  // Cột sáng & vòng nhấp nháy đánh dấu đồ vật chốt khi ký ức nhòe
  const beaconGroup = new THREE.Group();
  beaconGroup.visible = false;
  const beaconBeamMat = new THREE.MeshBasicMaterial({ color: '#ffd984', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const beaconRingMat = new THREE.MeshBasicMaterial({ color: '#ffe599', transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide });
  const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 3.2, 16, 1, true), beaconBeamMat);
  beaconBeam.position.y = 1.6;
  const beaconRing = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.78, 32), beaconRingMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.04;
  beaconGroup.add(beaconBeam, beaconRing);
  scene.add(beaconGroup);

  const sky = new THREE.Group();
  const dome = skyDome(light.sky);
  sky.add(dome, clouds());
  scene.add(sky, world.root);
  // Điểm gắn chung cho N-05/N-06/N-07/N-13: hạt, bầu không khí, đồ trang trí procedural (không sửa file này để thêm đồ).
  const fx = createFx(scene);
  const updaters: ((dt: number, t: number) => void)[] = [];
  const stepOffs: (() => void)[] = [];
  const dressingCamera = new THREE.Vector3();
  let viewCamera: THREE.Camera | null = null;
  const dressing = await mountDressing({
    scene,
    world,
    dayId: day.id,
    decor,
    flag: opts.flag ?? (() => undefined),
    addUpdate: (fn) => { updaters.push(fn); },
    playerPosition: () => player.root.position,
    isMemoryBlurred: () => memoryBlurActive,
    stepId: opts.stepId,
    onStep: (fn) => { const off = opts.bus?.on('step_activated', ({ step_id }) => fn(step_id)); if (off) stepOffs.push(off); },
    cameraPosition: () => (viewCamera ? viewCamera.getWorldPosition(dressingCamera) : null),
  });
  const gizmos = new THREE.Group(); scene.add(gizmos);

  const bound = bindDay(day, map, world);
  const problems: WorldProblem[] = [...world.problems, ...bound.problems,
    ...dressing.failed.map((f): WorldProblem => ({ level: 'warn', code: 'dressing_failed', ref: f.id, message: `Bộ đồ trang trí "${f.id}" lỗi khi dựng: ${f.message}` }))];
  const groundAt = (p: { x: number; y: number; z: number }) => world.ground(p.x, p.z, p.y) ?? p.y;

  // ---- nhân vật ----
  const rigAdapter = opts.rigAdapter ?? DEFAULT_RIG_ADAPTER;
  const rigOf = (ref: string): CharacterId => {
    const chr = idx.resolveActor(ref);
    const rig = chr?.age_variants[year?.age_variant ?? 'AGE_G6_7']?.rig_id ?? chr?.age_variants.AGE_G6_7?.rig_id ?? 'duc';
    return (rig === 'player' ? GAME_CONFIG.player_rig_by_gender[gender] : rig) as CharacterId;
  };
  const actors = new Map<string, Avatar>();
  const targets: DayTarget[] = [];
  const baseColliders = [...world.collision.shapes];
  const npcTargets = new Map<string, DayTarget>();
  const npcCollidersMap = new Map<string, ColliderShape>();
  const npcVisible = new Map<string, boolean>();
  // Cửa khóa được (Ngày khai `closed_doors`): vật cản dựng sẵn ở trạng thái đóng, `setDoorOpen` tắt đi.
  const doorShapes = new Map<string, { shape: ColliderShape; open: boolean; mesh: THREE.Mesh }>();
  for (const c of WORLD_EXTRAS[day.map_id]?.doors ?? []) {
    if (!day.closed_doors?.includes(c.id)) continue;
    const { gate_zone: _g, open_zone: _o, ...shape } = c as ExtraCollider;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(shape.hx * 2, shape.y1, shape.hz * 2), new THREE.MeshStandardMaterial({ color: '#8a5a33', roughness: 0.85 }));
    mesh.position.set(shape.cx, (world.ground(shape.cx, shape.cz, 0.3) ?? 0) + shape.y1 / 2, shape.cz);
    mesh.name = `door:${c.id}`;
    scene.add(mesh);
    doorShapes.set(c.id, { shape, open: false, mesh });
  }
  const syncNpcColliders = () => {
    const active: ColliderShape[] = [];
    for (const [id, col] of npcCollidersMap) if (npcVisible.get(id) !== false) active.push(col);
    for (const d of doorShapes.values()) if (!d.open) active.push(d.shape);
    world.collision = new CollisionWorld([...baseColliders, ...active], world.bodies);
  };
  bound.npcs.forEach((n, i) => {
    const avatar = rigAdapter.create({ id: rigOf(n.actor), grade, scarf: decor.scarf, seed: i + 1 });
    const y = groundAt(n);
    avatar.root.position.set(n.x, y, n.z);
    avatar.root.rotation.y = n.facing;
    avatar.setMotion(n.motion as Motion, 0);
    scene.add(avatar.root);
    actors.set(n.actor, avatar);
    const tgt: DayTarget = { id: n.actor, label: idx.resolveActor(n.actor)?.display_name ?? n.actor, position: avatar.root.position, kind: 'npc', radius: GAME_CONFIG.move.interact_radius, zone: world.zoneAt(n.x, n.z) };
    targets.push(tgt);
    npcTargets.set(n.actor, tgt);
    npcVisible.set(n.actor, true);
    // Nhân vật đứng yên cũng là vật cản (không chắn camera).
    npcCollidersMap.set(n.actor, { id: `npc:${n.actor}`, zone: '', type: 'circle', r: 0.3, cx: n.x, cz: n.z, hx: 0.3, hz: 0.3, rot: 0, y0: y, y1: y + avatar.height, blocksCamera: false });
  });
  syncNpcColliders();

  // ---- điểm tương tác: vòng trên mặt đất + chóp nổi ----
  const marks = new Map<string, { gem: THREE.Mesh; baseY: number }>();
  const fallbackSpots = new Map<string, MarkerSpot>();
  for (const it of bound.targets) {
    const y = groundAt(it);
    const pos = new THREE.Vector3(it.x, y, it.z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 28), flat('#fff3c4', { transparent: true, opacity: 0.75 }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(pos).setY(y + 0.03);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), toon('#f2b53a', { emissive: '#7a5200' }));
    gem.position.copy(pos).setY(y + 1.9); gem.visible = false;
    gizmos.add(ring, gem);
    marks.set(it.id, { gem, baseY: y + 1.9 });
    fallbackSpots.set(it.id, { x: it.x, y, z: it.z, facing: it.facing });
    targets.push({ id: it.id, label: it.label, position: pos, kind: it.kind, zone: it.zone, radius: it.radius ?? (it.kind === 'marker' ? GAME_CONFIG.move.area_radius : GAME_CONFIG.move.interact_radius) });
  }
  const standRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), flat('#ffe27a', { transparent: true, opacity: 0.9 }));
  standRing.rotation.x = -Math.PI / 2; standRing.visible = false; gizmos.add(standRing);
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.28);
  arrowShape.lineTo(0.24, -0.14);
  arrowShape.lineTo(0, -0.04);
  arrowShape.lineTo(-0.24, -0.14);
  arrowShape.closePath();
  const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, { depth: 0.05, bevelEnabled: false });
  arrowGeo.rotateX(Math.PI / 2);
  arrowGeo.translate(0, 0.025, 0);
  const questArrow = new THREE.Mesh(arrowGeo, toon('#f2b53a', { emissive: '#9a6200' }));
  questArrow.visible = false;
  gizmos.add(questArrow);
  let primaryTargetId: string | null = null;

  // ---- Player: hình (Avatar) + điều khiển + camera + theo dõi khu ----
  let player = rigAdapter.create({ id: rigOf('player'), grade, scarf: decor.scarf, seed: 0, outfit: opts.playerOutfit });
  scene.add(player.root);
  actors.set('player', player);
  const move: MoveConfig = { ...DEFAULT_MOVE, walk: GAME_CONFIG.move.walk, run: GAME_CONFIG.move.run };
  const ctl = new PlayerController(world, move);
  const cam = new CameraManager(presetOf(null), world);
  const atmosphere = createAtmosphere(scene, {
    sun, hemi, fx, sky: dome, sunOffset, day, camera: cam.camera, bus: opts.bus, stepId: opts.stepId,
    world, playerPos: () => ({ x: ctl.x, z: ctl.z }), rainAudio: opts.rainAudio,
  }, variant?.lighting_preset);
  viewCamera = cam.camera;
  const tracker = new ZoneTracker(world);
  let forcedMotion: Motion | null = null;
  // ---- máy ảnh tự do (game/runtime/photoModeController.ts) ----
  let photoRig: PhotoRig | null = null;
  let rigHoldsCamera = false;
  let rigVisibleBefore = true;
  let tripod: Tripod | null = null;
  // vòng sáng chỗ nên đứng khi chân máy đang đếm giờ (không nằm trong `gizmos` — chế độ chụp ẩn cả nhóm đó)
  const photoMark = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.52, 36), flat('#ffe27a', { transparent: true, opacity: 0.9 }));
  photoMark.rotation.x = -Math.PI / 2; photoMark.visible = false; scene.add(photoMark);
  // vệt sáng mờ giữa vòng: nhìn từ góc bám theo vẫn thấy "đứng vào đây"
  photoMark.add(new THREE.Mesh(new THREE.CircleGeometry(0.4, 36), flat('#fff3b0', { transparent: true, opacity: 0.35 })));
  let photoMarkAt = false, photoMarkWanted = false;
  let photoPushing = false;
  /** Chỗ đã canh (vị trí + hướng mặt) khi bấm Chụp, để nhân vật chạy về. */
  let photoSpot: { x: number; y: number; z: number; facing: number } | null = null;
  /** Đang chạy về chỗ đã canh: đường đi để dẫn hướng lách bàn ghế; tới nơi là bỏ. */
  let photoGuide: { field: WalkField; isFree: (x: number, z: number) => boolean } | null = null;
  /** Bạn đang tạo dáng cùng: nhớ dáng và hướng cũ để trả lại. */
  const posingFriends = new Map<string, { motion: Motion; facing: number; x: number; z: number }>();
  let friendsNear = 0;
  let friendList: { id: string; name: string }[] = [];
  /** Viền chọn quanh chân bạn đang được chọn để chỉnh; không lọt vào ảnh chụp (xem `asPhotographed`). */
  const friendRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.6, 36), flat('#7be0ff', { transparent: true, opacity: 0.95 }));
  friendRing.rotation.x = -Math.PI / 2; friendRing.visible = false; scene.add(friendRing);
  const friendName = (id: string) => shortName(idx.resolveActor(id)?.display_name ?? id);
  const releaseFriend = (id: string) => {
    const before = posingFriends.get(id), av = actors.get(id);
    if (!before) return;
    posingFriends.delete(id);
    if (!av) return;
    av.setMotion(before.motion, 0);
    av.root.rotation.y = before.facing;
    av.root.position.x = before.x; av.root.position.z = before.z;
    av.setExpression?.(null);
  };
  const applyFriends = () => {
    friendsNear = 0;
    friendList = [];
    friendRing.visible = false;
    let index = 0;
    const near: { id: string; av: Avatar; turn: number }[] = [];
    for (const [id, av] of actors) {
      if (id === 'player') continue;
      const turn = index++;                                  // thứ tự cố định → ai bước ra khỏi tầm thì người khác không đổi dáng theo
      const at = av.root.position;
      const eye = photoRig?.pose.position;
      const isNear = !!eye && npcVisible.get(id) !== false && !activeMoves.has(id)
        && isFriendNear(at.x - eye[0], at.y - ctl.y, at.z - eye[2], photoRig?.friends.group ? 14 : PHOTO_MODE_CONFIG.friends.radius);
      if (!isNear) { releaseFriend(id); continue; }
      let before = posingFriends.get(id);
      if (!before) { before = { motion: av.motion, facing: av.root.rotation.y, x: at.x, z: at.z }; posingFriends.set(id, before); }
      near.push({ id, av, turn });
    }
    friendsNear = near.length;
    friendList = near.map((n) => ({ id: n.id, name: friendName(n.id) }));
    if (!photoRig || !near.length) return;
    const eye = photoRig.pose.position;
    const settings = photoRig.friends;
    // đứng chồng lên nhau thì đẩy ra một chút (chỉ khi chỗ mới còn trống); bỏ tạo dáng thì trả về chỗ cũ
    const posing = near.filter((n) => friendChoiceFor(settings, n.id).pose !== 'keep');
    const origin = (n: { id: string }) => posingFriends.get(n.id)!;
    const shifts = spreadApart(posing.map(origin));
    posing.forEach((n, i) => {
      const o = origin(n), to = { x: o.x + shifts[i].dx, z: o.z + shifts[i].dz };
      const moved = shifts[i].dx !== 0 || shifts[i].dz !== 0;
      const free = !moved || (world.ground(to.x, to.z, n.av.root.position.y) !== null && !world.resolve(to.x, to.z, n.av.root.position.y, move.body).hit);
      n.av.root.position.x = free ? to.x : o.x; n.av.root.position.z = free ? to.z : o.z;
    });
    for (const n of near) if (!posing.includes(n)) { const o = origin(n); n.av.root.position.x = o.x; n.av.root.position.z = o.z; }
    const spots = [...near.map((n) => ({ id: n.id, x: n.av.root.position.x, z: n.av.root.position.z })), ...(player.root.visible ? [{ id: 'player', x: player.root.position.x, z: player.root.position.z }] : [])];
    for (const n of near) {
      const at = n.av.root.position, before = posingFriends.get(n.id)!;
      const { pose, face } = friendChoiceFor(settings, n.id);
      const gap = nearestGap(at, spots.filter((p) => p.id !== n.id));
      const picked = friendMotion(pose, n.turn, before.motion);
      const motion = picked ? crowdSafeMotion(picked, gap) : null;
      n.av.setMotion(motion ?? before.motion, 0);
      n.av.root.rotation.y = pose !== 'keep' ? Math.atan2(eye[0] - at.x, eye[2] - at.z) : before.facing;
      n.av.setExpression?.(pose === 'keep' && face === 'auto' ? null : friendExpression(face, motion ?? before.motion));
      if (settings.selected === n.id) { friendRing.position.set(at.x, at.y + 0.04, at.z); friendRing.visible = true; }
    }
  };
  const applyRigCamera = () => {
    if (photoRig?.view === 'lens') { cam.lock(photoRig.pose); rigHoldsCamera = true; }
    else if (rigHoldsCamera) { cam.release(); rigHoldsCamera = false; }
  };
  /** Đang chụp ảnh: cầm tay thì ẩn người chơi; camera lọt sát đầu (cả hai góc nhìn) cũng tạm ẩn để không cắt xuyên mặt/tóc. */
  const applyRigVisibility = () => {
    if (!photoRig) return;
    const c = cam.camera.position, p = player.root.position;
    const clipped = headTooClose([c.x, c.y, c.z], [p.x, p.y, p.z], player.height, PHOTO_MODE_CONFIG.clip.head_distance);
    player.root.visible = photoRig.hidePlayer || clipped ? false : rigVisibleBefore;
  };
  let onZoneChange: DayScene['onZoneChange'] = null;

  const sync = () => { player.root.position.set(ctl.x, ctl.y, ctl.z); player.root.rotation.y = ctl.facing; };
  const handle = (events: TravelEvent[]): void => {
    for (const e of events) {
      if (e.type === 'zone') {
        world.setViewerZone(e.to === 'zone.thcs.corridor' ? null : e.to);
        cam.setPreset(presetOf(e.to));
        onZoneChange?.(e.to, e.from);
      } else {
        place({ x: e.to.position[0], y: e.to.position[1], z: e.to.position[2], facing: e.to.facing }, true);
        return;
      }
    }
  };
  /** Đặt người chơi tới một chỗ; `behind` = xoay camera ra sau lưng. */
  function place(p: Placed, behind: boolean): void {
    ctl.teleport(p.x, p.z, p.facing, p.y);
    const r = world.resolve(ctl.x, ctl.z, ctl.y, move.body);
    if (r.hit && world.ground(r.x, r.z, ctl.y) !== null) { ctl.x = r.x; ctl.z = r.z; }
    sync();
    handle(tracker.arrive(ctl.x, ctl.z));
    if (behind) cam.snapBehind(ctl.facing, ctl);
  }
  const startMarker = opts.startZone && world.isOpen(opts.startZone) ? world.spawnInZone(opts.startZone) : null;
  place(startMarker ? { x: startMarker.position[0], y: startMarker.position[1], z: startMarker.position[2], facing: startMarker.facing } : bound.spawn, true);

  const followSun = () => {
    // bóng đổ đi theo người chơi; làm tròn để bóng không rung khi đi
    const sx = Math.round(ctl.x * 2) / 2, sz = Math.round(ctl.z * 2) / 2;
    sun.target.position.set(sx, 0, sz);
    sun.position.set(sx + sunOffset.x, sunOffset.y, sz + sunOffset.z);
  };
  followSun();

  // ---- Đạo diễn actor (R-B1): đọc marker, di chuyển mượt tránh vật cản, quay mặt, ẩn/hiện ----
  const markerSpot = (id: string): MarkerSpot | null => {
    const m = world.find(id);
    if (m) return { x: m.position[0], y: groundAt({ x: m.position[0], y: m.position[1], z: m.position[2] }), z: m.position[2], facing: m.facing };
    return fallbackSpots.get(id) ?? null;
  };
  const resolveForActor = (actor: string, tx: number, tz: number, y: number) => {
    const col = actor === 'player' ? undefined : npcCollidersMap.get(actor);
    const prevY1 = col ? col.y1 : 0;
    if (col) col.y1 = -1e9;
    try { return world.resolve(tx, tz, y, move.body); } finally { if (col) col.y1 = prevY1; }
  };
  const updateNpcState = (actor: string, x: number, y: number, z: number, facing: number, syncCol: boolean) => {
    const av = actors.get(actor);
    if (!av) return;
    av.root.position.set(x, y, z);
    av.root.rotation.y = facing;
    const tgt = npcTargets.get(actor);
    if (tgt) tgt.zone = world.zoneAt(x, z);
    const col = npcCollidersMap.get(actor);
    if (col) {
      col.cx = x; col.cz = z; col.y0 = y; col.y1 = y + av.height;
      if (syncCol) syncNpcColliders();
    }
  };

  type GroundPoint = { x: number; z: number };

  /** Vị trí dọc tuyến tính theo đoạn gần nhất, kể cả khi tuyến đổi hướng ở lối mở. */
  const routePosition = (path: readonly GroundPoint[], point: GroundPoint) => {
    let along = 0;
    let lateral = Infinity;
    let walked = 0;
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1], to = path[i];
      const dx = to.x - from.x, dz = to.z - from.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.01) continue;
      const t = THREE.MathUtils.clamp(((point.x - from.x) * dx + (point.z - from.z) * dz) / (length * length), 0, 1);
      const distance = Math.hypot(point.x - (from.x + t * dx), point.z - (from.z + t * dz));
      if (distance < lateral) { lateral = distance; along = walked + t * length; }
      walked += length;
    }
    return { along, lateral };
  };
  interface ActiveMove {
    actor: string;
    to: MarkerSpot;
    pace: 'walk' | 'run';
    opts: MoveActorOptions;
    steerSign: 0 | 1 | -1;
    /** Phía đang vòng qua người chơi. */
    orbitSign?: 1 | -1;
    orbitFlipped?: boolean;
    elapsed: number;
    stuckTime: number;
    waitTime: number;
    waitTimedOut: boolean;
    lastSyncX: number;
    lastSyncZ: number;
    /** Đuổi theo người chơi: đích cập nhật mỗi khung, tới cách ngần này mét thì dừng. */
    follow?: number;
    companion?: { side: number; back: number };
    route?: { goal: GroundPoint; points: GroundPoint[]; next: number };
    progress?: { goal: GroundPoint; from: GroundPoint; distance: number; seconds: number };
    lowProgress?: { from: GroundPoint; seconds: number };
    resolve: () => void;
  }
  const activeMoves = new Map<string, ActiveMove>();
  let playerFollowers: readonly string[] = [];
  let playerGuide: { route: PlayerGuide; path: readonly GroundPoint[]; cursor: number; paused: boolean } | undefined;
  let disposed = false;

  const finishMove = (m: ActiveMove) => {
    if (activeMoves.get(m.actor) !== m) return;
    activeMoves.delete(m.actor);
    const av = actors.get(m.actor);
    if (m.actor === 'player') { ctl.state = 'idle'; ctl.speed = 0; sync(); }
    else if (av) {
      av.setMotion('idle', 0);
      updateNpcState(m.actor, av.root.position.x, av.root.position.y, av.root.position.z, av.root.rotation.y, true);
    }
    m.resolve();
  };

  const routeAroundObstacle = (m: ActiveMove, from: GroundPoint, y: number, distance: number, dt: number): GroundPoint => {
    const goal = m.to;
    // Giữ lối vòng qua đầu ghế khi đích bám chỉ dịch chuyển nhẹ hoặc Player đổi hướng.
    if (m.route && Math.hypot(goal.x - m.route.goal.x, goal.z - m.route.goal.z) > 3.5) m.route = undefined;
    if (m.route) {
      const { points } = m.route;
      let next = m.route.next;
      while (next < points.length && Math.hypot(points[next].x - from.x, points[next].z - from.z) < 0.18) next++;
      if (next < points.length) {
        m.route.next = next;
        return points[next];
      }
      m.route = undefined;
      m.progress = undefined;
    }
    const progress = m.progress;
    if (!progress) {
      m.progress = { goal, from, distance, seconds: 0 };
      return goal;
    }
    progress.seconds += dt;
    if (progress.seconds < 0.65) return goal;
    m.progress = { goal, from, distance, seconds: 0 };
    const goalMoved = Math.hypot(goal.x - progress.goal.x, goal.z - progress.goal.z) > 1;
    const advanced = goalMoved
      ? Math.hypot(from.x - progress.from.x, from.z - progress.from.z) > 0.6
      : progress.distance - distance > 0.24;
    if (advanced || distance > 12) return goal;
    // Lượn qua vật cản theo ô đi được, thay vì thử lại cùng một hướng sát mép ghế.
    const field = walkField(from, {
      radius: Math.min(14.5, distance + 2.5),
      cell: 0.45,
      isFree(x, z) {
        const ground = world.ground(x, z, y);
        if (ground === null || Math.abs(ground - y) > move.max_step_up) return false;
        const resolved = resolveForActor(m.actor, x, z, ground);
        return Math.hypot(resolved.x - x, resolved.z - z) < 0.035;
      },
    });
    const points = field.path(goal.x, goal.z)?.reverse();
    if (!points || points.length < 2) return goal;
    m.route = { goal, points, next: 1 };
    return points[1];
  };

  /** NPC tự đi không xuyên qua người chơi: bước lấn vào thân người chơi thì trượt vòng quanh. */
  const BODY_GAP = 0.7;
  const clearOfPlayer = (m: ActiveMove, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
    const before = Math.hypot(from.x - ctl.x, from.z - ctl.z), after = Math.hypot(to.x - ctl.x, to.z - ctl.z);
    if (after >= BODY_GAP || after >= before || Math.abs(from.y - ctl.y) > 0.8) return to;
    const radius = Math.max(BODY_GAP, before);
    const angle = Math.atan2(from.x - ctl.x, from.z - ctl.z);
    // chọn phía vòng một lần theo đích rồi giữ nguyên, tránh lắc qua lắc lại khi đích nằm thẳng sau lưng người chơi
    m.orbitSign ??= Math.sin(Math.atan2(m.to.x - ctl.x, m.to.z - ctl.z) - angle) >= 0 ? 1 : -1;
    const turn = Math.hypot(to.x - from.x, to.z - from.z) / radius;
    const x = ctl.x + Math.sin(angle + m.orbitSign * turn) * radius, z = ctl.z + Math.cos(angle + m.orbitSign * turn) * radius;
    const y = world.ground(x, z, from.y);
    if (y !== null && y - from.y <= move.max_step_up) {
      const r = resolveForActor(m.actor, x, z, y);
      if (Math.hypot(r.x - x, r.z - z) < 0.1) return { x, y, z };
    }
    // phía này vướng tường: đổi phía đúng một lần (đổi qua lại sẽ lắc tại chỗ); vẫn vướng thì đứng yên cho cơ chế kẹt xử lý
    if (!m.orbitFlipped) { m.orbitFlipped = true; m.orbitSign = -m.orbitSign as 1 | -1; }
    return from;
  };

  const stepActorMoves = (dt: number) => {
    if (disposed || dt <= 0 || activeMoves.size === 0) return;
    const STEER_ANGLES = [0.65, 1.15, 1.65];
    for (const m of [...activeMoves.values()]) {
      const av = actors.get(m.actor);
      if (!av) { finishMove(m); continue; }
      const isPlayer = m.actor === 'player';
      let cx = isPlayer ? ctl.x : av.root.position.x;
      let cy = isPlayer ? ctl.y : av.root.position.y;
      let cz = isPlayer ? ctl.z : av.root.position.z;
      let cf = isPlayer ? ctl.facing : av.root.rotation.y;

      if (playerGuide?.paused && playerGuide.route.actor === m.actor) {
        av.setMotion('idle', 0);
        continue;
      }
      if (m.companion) m.to = companionDestination(m.actor, m.companion);
      else if (m.follow !== undefined) m.to = { x: ctl.x, y: ctl.y, z: ctl.z, facing: 0 };
      const dx = m.to.x - cx, dz = m.to.z - cz;
      const goalDistance = Math.hypot(dx, dz);
      if (m.follow !== undefined && goalDistance <= m.follow) { finishMove(m); continue; }
      // người chơi đứng ngay trên đích: tới sát là xong, không đi vòng quanh mãi
      if (!isPlayer && Math.hypot(m.to.x - ctl.x, m.to.z - ctl.z) < BODY_GAP && Math.hypot(cx - ctl.x, cz - ctl.z) <= BODY_GAP + 0.1) { finishMove(m); continue; }
      if (goalDistance <= 0.25) {
        const r = resolveForActor(m.actor, m.to.x, m.to.z, cy);
        const g = world.ground(r.x, r.z, cy);
        if (g !== null && g - cy <= move.max_step_up && Math.hypot(r.x - m.to.x, r.z - m.to.z) < 0.2) {
          if (isPlayer) { ctl.x = r.x; ctl.y = g; ctl.z = r.z; sync(); }
          else { av.root.position.set(r.x, g, r.z); }
        }
        finishMove(m);
        continue;
      }

      const guide = playerGuide?.route.actor === m.actor ? playerGuide : undefined;
      if (m.opts.leadPlayer && !isPlayer) {
        const leadDist = m.opts.leadDistance ?? 6;
        const leadTimeout = m.opts.leadTimeout ?? 6;
        const pd = Math.hypot(ctl.x - cx, ctl.z - cz);
        if (m.waitTimedOut && pd <= leadDist * 0.8) { m.waitTimedOut = false; m.waitTime = 0; }
        let playerAhead = false;
        if (guide && pd > leadDist) {
          const playerAt = routePosition(guide.path, ctl);
          const guideAt = routePosition(guide.path, { x: cx, z: cz });
          playerAhead = playerAt.lateral <= leadDist + 0.8 && playerAt.along >= guideAt.along - 0.3;
        }
        if (!m.waitTimedOut && pd > leadDist && !playerAhead) {
          m.waitTime += dt;
          if (m.waitTime < leadTimeout) {
            av.setMotion('idle', 0);
            av.root.rotation.y = turnToward(cf, Math.atan2(ctl.x - cx, ctl.z - cz), dt * move.turn_sharpness);
            continue;
          }
          m.waitTimedOut = true;
        }
      }

      const isGuide = !!guide;
      const storyTravel = !!m.companion || isGuide || !!m.opts.aroundPlayer;
      if (storyTravel) {
        const watch = m.lowProgress;
        if (!watch || Math.hypot(cx - watch.from.x, cz - watch.from.z) >= 0.85) {
          m.lowProgress = { from: { x: cx, z: cz }, seconds: 0 };
        } else {
          watch.seconds += dt;
        }
      }
      // Guide chỉ đổi chỗ tới mốc đã dựng sẵn khi Player đã theo kịp mốc ấy.
      if (isGuide && (m.lowProgress?.seconds ?? 0) > 2.5 && Math.hypot(m.to.x - ctl.x, m.to.z - ctl.z) < 3.4) {
        const ground = world.ground(m.to.x, m.to.z, cy);
        if (ground !== null) {
          const resolved = resolveForActor(m.actor, m.to.x, m.to.z, ground);
          if (Math.hypot(resolved.x - m.to.x, resolved.z - m.to.z) < 0.15) {
            updateNpcState(m.actor, m.to.x, ground, m.to.z, cf, true);
            finishMove(m);
            continue;
          }
        }
      }
      const target = storyTravel ? routeAroundObstacle(m, { x: cx, z: cz }, cy, goalDistance, dt) : m.to;
      const dist = Math.hypot(target.x - cx, target.z - cz);
      if (m.companion) m.pace = ctl.state === 'run' || goalDistance > 3 ? 'run' : 'walk';
      const speed = (m.pace === 'run' ? move.run : move.walk) * (m.companion ? speedScale() : m.opts.speed ?? 1);
      m.elapsed += dt;
      if (m.elapsed >= (m.opts.maxDuration ?? 20)) { finishMove(m); continue; }

      const tryStep = (nx: number, ny: number, nz: number, tx: number, tz: number) => {
        const r = resolveForActor(m.actor, tx, tz, ny);
        const g = world.ground(r.x, r.z, ny);
        if (g === null || g - ny > move.max_step_up) return null;
        return { x: r.x, y: g, z: r.z, hit: r.hit, moved: Math.hypot(r.x - nx, r.z - nz) };
      };

      const stepTotal = Math.min(dist, speed * dt);
      const subCount = Math.max(1, Math.ceil(stepTotal / (move.body.radius * 0.5)));
      const subLen = stepTotal / subCount;
      let nx = cx, ny = cy, nz = cz;
      for (let i = 0; i < subCount; i++) {
        const sdx = target.x - nx, sdz = target.z - nz, sdist = Math.hypot(sdx, sdz);
        if (sdist <= 0.05) break;
        const ux = sdx / sdist, uz = sdz / sdist;
        const direct = tryStep(nx, ny, nz, nx + ux * subLen, nz + uz * subLen);
        const forwardProgress = direct ? (direct.x - nx) * ux + (direct.z - nz) * uz : 0;
        if (direct && forwardProgress > subLen * 0.35) {
          nx = direct.x; ny = direct.y; nz = direct.z;
          if (!direct.hit) m.steerSign = 0;
          continue;
        }
        // Tránh vật cản: chọn phía rẽ có khoảng trống tốt hơn và giữ hướng rẽ tới khi thoáng
        if (m.steerSign === 0) {
          const la = Math.max(move.body.radius * 1.5, subLen * 3);
          const score = (sign: 1 | -1) => {
            const a = sign * 0.85, c = Math.cos(a), s = Math.sin(a);
            const rx = ux * c - uz * s, rz = ux * s + uz * c;
            const p = tryStep(nx, ny, nz, nx + rx * la, nz + rz * la);
            return p ? p.moved - (p.hit ? la * 0.25 : 0) : -1;
          };
          m.steerSign = score(1) >= score(-1) ? 1 : -1;
        }
        let stepped = false;
        for (const sign of [m.steerSign, -m.steerSign as 1 | -1]) {
          for (const ang of STEER_ANGLES) {
            const a = sign * ang, c = Math.cos(a), s = Math.sin(a);
            const rx = ux * c - uz * s, rz = ux * s + uz * c;
            const cand = tryStep(nx, ny, nz, nx + rx * subLen, nz + rz * subLen);
            if (cand && cand.moved > subLen * 0.25) {
              nx = cand.x; ny = cand.y; nz = cand.z;
              m.steerSign = sign;
              stepped = true;
              break;
            }
          }
          if (stepped) break;
        }
        if (!stepped && direct && direct.moved > 1e-4) {
          nx = direct.x; ny = direct.y; nz = direct.z;
        }
      }

      if (!isPlayer) ({ x: nx, y: ny, z: nz } = clearOfPlayer(m, { x: cx, y: cy, z: cz }, { x: nx, y: ny, z: nz }));
      const moved = Math.hypot(nx - cx, nz - cz);
      if (moved < speed * dt * 0.12) {
        m.stuckTime += dt;
        if (m.stuckTime >= 1.5) {
          if (!storyTravel) { finishMove(m); continue; }
          m.stuckTime = 0;
          m.route = undefined;
        }
      } else {
        m.stuckTime = 0;
      }

      if (moved > 1e-4) {
        cf = turnToward(cf, Math.atan2(nx - cx, nz - cz), dt * move.turn_sharpness);
      }
      const actualSpeed = dt > 0 ? moved / dt : speed;
      if (isPlayer) {
        ctl.x = nx; ctl.y = ny; ctl.z = nz; ctl.facing = cf;
        ctl.state = m.pace; ctl.speed = actualSpeed;
        sync();
        handle(tracker.update(ctl.x, ctl.z));
      } else {
        av.setMotion(m.pace, actualSpeed);
        const needSync = Math.hypot(nx - m.lastSyncX, nz - m.lastSyncZ) >= 0.35;
        if (needSync) { m.lastSyncX = nx; m.lastSyncZ = nz; }
        updateNpcState(m.actor, nx, ny, nz, cf, needSync);
      }
    }
  };

  const cancelMove = (actor: string) => {
    releaseFriend(actor);
    const prev = activeMoves.get(actor);
    if (!prev) return;
    activeMoves.delete(actor);
    prev.resolve();
  };

  /** Bắt đầu một lượt tự đi của actor tới `to` (đã quy ra tọa độ). */
  const moveActor: DayScene["moveActor"] = (actor, toMarkerId, pace = 'walk', opts = {}) => {
      if (disposed) return Promise.resolve();
      const av = actors.get(actor);
      const to = markerSpot(toMarkerId);
      if (!av || !to) {
        if (!to) console.warn(`[dayScene] moveActor: không thấy marker "${toMarkerId}"`);
        return Promise.resolve();
      }
      return beginMove(actor, av, to, pace, opts);
    };
  const beginMove = (actor: string, av: Avatar, to: MarkerSpot, pace: 'walk' | 'run', opts: MoveActorOptions): Promise<void> => {
    cancelMove(actor);
    if (actor === 'player') forcedMotion = null;
    const cx = actor === 'player' ? ctl.x : av.root.position.x;
    const cz = actor === 'player' ? ctl.z : av.root.position.z;
    if (Math.hypot(to.x - cx, to.z - cz) <= 0.1) {
      if (actor === 'player') { ctl.state = 'idle'; ctl.speed = 0; }
      else av.setMotion('idle', 0);
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      activeMoves.set(actor, {
        actor, to, pace, opts, steerSign: 0, elapsed: 0, stuckTime: 0, waitTime: 0, waitTimedOut: false,
        lastSyncX: cx, lastSyncZ: cz, resolve,
      });
    });
  };

  // ---- Nhân vật chạy tới người chơi (cảnh mở đầu) ----
  const APPROACH = { stop: 1.3, near: 1.9, from: 6, max_run_from: 14, max_seconds: 5 };
  const EYE = 0.9;
  /** Đoạn thẳng ngang tầm ngực từ người chơi tới (x, z) không bị tường che. */
  const clearFromPlayer = (x: number, y: number, z: number) => world.segmentHit([ctl.x, ctl.y + EYE, ctl.z], [x, y + EYE, z], 0.15) === null;
  /** Người chơi đứng ở (x, z) (sàn quanh độ cao y0) có nằm trong ảnh của ống kính `lens` ở fov mặc định, tỉ lệ 4:3 không. */
  const photoBodyInFrame = (lens: Vec3, yaw: number, pitch: number, x: number, z: number, y0: number) => {
    const g = world.ground(x, z, y0);
    return g !== null && bodyInFrame(lens, yaw, pitch, PHOTO_MODE_CONFIG.fov, 4 / 3, [x, g, z], player.height);
  };
  /**
   * Chỗ đứng trống cách người chơi khoảng `radius` mét, cùng mặt sàn, không bị che. Ưu tiên phía camera đang đứng
   * (sau lưng người chơi theo góc nhìn) để nhân vật chạy vào khung hình từ phía sau.
   */
  const spotNearPlayer = (actor: string, radius: number, yaw = cam.yaw): { x: number; y: number; z: number } | null => {
    for (const r of [radius, radius * 0.7, radius * 0.45]) {
      for (const off of [0.5, -0.5, 1.2, -1.2, 0, 2, -2, 2.7, -2.7, Math.PI]) {
        const a = yaw + off;
        const x = ctl.x + Math.sin(a) * r, z = ctl.z + Math.cos(a) * r;
        const g = world.ground(x, z, ctl.y);
        if (g === null || Math.abs(g - ctl.y) > 0.3) continue;
        const res = resolveForActor(actor, x, z, g);
        if (Math.hypot(res.x - x, res.z - z) > 0.15 || !clearFromPlayer(x, g, z)) continue;
        return { x, y: g, z };
      }
    }
    return null;
  };
  const facingPlayer = (x: number, z: number) => Math.atan2(ctl.x - x, ctl.z - z);
  const putActor = (actor: string, p: { x: number; y: number; z: number }) => updateNpcState(actor, p.x, p.y, p.z, facingPlayer(p.x, p.z), true);

  const companionDestination = (actor: string, { side, back }: NonNullable<ActiveMove['companion']>): MarkerSpot => {
    const sin = Math.sin(ctl.facing), cos = Math.cos(ctl.facing);
    // Ưu tiên vị trí đúng bên, sau đó thu hàng hoặc nhích lên nếu đích trùng vật cản.
    for (const [offset, depth] of [[side, back], [0, back], [side * 0.6, back * 0.6]]) {
      const x = ctl.x - depth * sin + offset * cos;
      const z = ctl.z - depth * cos - offset * sin;
      const y = world.ground(x, z, ctl.y);
      if (y === null || Math.abs(ctl.y - y) > 0.5 || !clearFromPlayer(x, y, z)) continue;
      const resolved = resolveForActor(actor, x, z, y);
      if (Math.hypot(resolved.x - x, resolved.z - z) < 0.1) return { x, y, z, facing: ctl.facing };
    }
    const at = actors.get(actor)!.root.position;
    const nearby = spotNearPlayer(actor, Math.hypot(side, back), ctl.facing + Math.atan2(-side, -back));
    return { x: nearby?.x ?? at.x, y: nearby?.y ?? at.y, z: nearby?.z ?? at.z, facing: ctl.facing };
  };

  const advanceFollowers = () => {
    for (const [index, actor] of playerFollowers.entries()) {
      const av = actors.get(actor);
      if (!av?.root.visible) continue;
      const at = av.root.position;
      const spacing = { side: index % 2 === 0 ? -1.35 : 1.35, back: 1.45 + index * 0.75 };
      const current = activeMoves.get(actor);
      const destination = current?.to ?? companionDestination(actor, spacing);
      const distance = Math.hypot(at.x - destination.x, at.z - destination.z);
      // Khi cần bắt kịp, ưu tiên phía đội hình của chính người đó.
      const stalled = (current?.lowProgress?.seconds ?? 0) > 2.1 && distance > 1.15;
      if (stalled || distance > APPROACH.max_run_from || Math.abs(at.y - ctl.y) > 0.7 || (current?.companion && current.elapsed > 3 && distance > 6)) {
        const yaw = Math.atan2(destination.x - ctl.x, destination.z - ctl.z);
        const spot = spotNearPlayer(actor, 2.4, yaw);
        if (spot && Math.hypot(spot.x - at.x, spot.z - at.z) > 0.5) {
          if (current?.companion) finishMove(current);
          putActor(actor, spot);
          continue;
        }
      }
      if (current || distance < 0.9) continue;
      releaseFriend(actor);
      activeMoves.set(actor, {
        actor, to: destination, pace: ctl.state === 'run' || distance > 3 ? 'run' : 'walk', follow: 0.4,
        companion: spacing, opts: { maxDuration: Infinity }, steerSign: 0,
        elapsed: 0, stuckTime: 0, waitTime: 0, waitTimedOut: false,
        lastSyncX: at.x, lastSyncZ: at.z, resolve: () => undefined,
      });
    }
  };

  // ---- Bong bóng thoại trên đầu NPC ----
  let bubbleTexture: THREE.CanvasTexture | null = null;
  let bubbleMaterial: THREE.SpriteMaterial | null = null;
  const bubbles = new Map<string, THREE.Sprite>();
  let wantedBubbles = new Set<string>();
  const makeBubble = (id: string): THREE.Sprite => {
    bubbleTexture ??= canvasTexture(128, 112, (g) => {
      g.lineWidth = 6; g.strokeStyle = '#3a2c26'; g.fillStyle = '#fffaee';
      g.beginPath(); g.moveTo(44, 70); g.lineTo(52, 106); g.lineTo(76, 74); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(64, 46, 58, 40, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(49, 80); g.lineTo(72, 80); g.lineTo(54, 98); g.closePath(); g.fill();
      g.fillStyle = '#3a2c26';
      for (const x of [40, 64, 88]) { g.beginPath(); g.arc(x, 47, 7.5, 0, Math.PI * 2); g.fill(); }
    });
    bubbleMaterial ??= new THREE.SpriteMaterial({ map: bubbleTexture, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const sprite = new THREE.Sprite(bubbleMaterial);
    sprite.name = `talk-bubble:${id}`;
    sprite.scale.set(0.5, 0.44, 1);
    gizmos.add(sprite);                      // chung nhóm với vòng đánh dấu nên tự ẩn khi chụp ảnh
    return sprite;
  };
  const refreshBubbles = (t: number) => {
    for (const id of wantedBubbles) if (!bubbles.has(id) && npcTargets.has(id)) bubbles.set(id, makeBubble(id));
    for (const [id, sprite] of bubbles) {
      const av = actors.get(id);
      sprite.visible = !!av && wantedBubbles.has(id) && npcVisible.get(id) !== false && !activeMoves.has(id);
      if (sprite.visible) sprite.position.set(av!.root.position.x, av!.root.position.y + av!.height + 0.42 + Math.sin(t * 2.6) * 0.04, av!.root.position.z);
    }
  };

  return {
    scene, camera: cam.camera, targets, get playerPosition() { return player.root.position; }, problems,
    get placeholder() { return world.isPlaceholder; },
    get zone() { return tracker.zone; },
    get rainShelter() { return atmosphere.shelter; },
    get onZoneChange() { return onZoneChange; },
    set onZoneChange(fn) { onZoneChange = fn; },
    update(dt, t, c) {
      const playerAuto = activeMoves.has('player');
      if (!playerAuto) {
        // Đang ngồi mà người chơi bấm đi → đứng dậy.
        if (forcedMotion === 'sit' && c.move && (c.move.forward || c.move.strafe)) forcedMotion = null;
        const from = { x: ctl.x, y: ctl.y, z: ctl.z };
        photoPushing = !!c.move && !!(c.move.forward || c.move.strafe);
        const moveYaw = photoRig?.view === 'lens' && photoRig.moveYaw !== null ? photoRig.moveYaw : cam.yaw;
        const homeYaw = photoRig && photoGuide && photoSpot && c.move
          ? guideHome(c.move, moveYaw, ctl, photoSpot, photoGuide.field, photoGuide.isFree, PHOTO_MODE_CONFIG.tripod.run.guide_cone_deg) : null;
        ctl.speedScale = speedScale();
        ctl.update(dt, photoRig?.hold ? null : homeYaw !== null ? { forward: 1, strafe: 0, run: c.move!.run } : c.move, homeYaw ?? moveYaw);
        if (photoRig?.anchor) {
          const kept = keepWithin(from, { x: ctl.x, z: ctl.z }, photoRig.anchor);
          if (kept.x !== ctl.x || kept.z !== ctl.z) {
            // Không có vùng đệm quanh máy nữa (xem photoStages): chỉ còn chặn ở mép bán kính đi lại → ở lại chỗ cũ.
            // Nếu anchor có min_radius thì điểm trượt có thể rơi vào tường/bậc → không đứng được cũng ở lại chỗ cũ.
            const g = world.ground(kept.x, kept.z, from.y);
            const r = g === null ? null : resolveForActor('player', kept.x, kept.z, g);
            const ok = g !== null && r !== null && g - from.y <= move.max_step_up && Math.hypot(r.x - kept.x, r.z - kept.z) <= 0.05;
            if (ok) { ctl.x = kept.x; ctl.y = g; ctl.z = kept.z; } else { ctl.x = from.x; ctl.y = from.y; ctl.z = from.z; }
          }
        }
        if (c.move) handle(tracker.update(ctl.x, ctl.z));
        sync();
      }
      if (dt > 0) {
        advanceFollowers();
        const guide = playerGuide;
        if (guide && !guide.paused && !activeMoves.has(guide.route.actor)) {
          const { actor, waypoints } = guide.route;
          const at = actors.get(actor)?.root.position;
          while (at && guide.cursor < waypoints.length) {
            const to = markerSpot(waypoints[guide.cursor]);
            if (to && Math.hypot(to.x - at.x, to.z - at.z) > 0.45) {
              void moveActor(actor, waypoints[guide.cursor], 'walk', {
                leadPlayer: true, leadDistance: 4.4, leadTimeout: Infinity, maxDuration: Infinity,
              });
              break;
            }
            guide.cursor++;
          }
        }
      }
      stepActorMoves(dt);
      // Đang chụp ảnh tự do: bước đi thì đi/chạy bình thường, đứng lại thì vào tư thế đã chọn.
      const motion: Motion = photoRig ? (ctl.state === 'idle' ? photoRig.motion ?? 'idle' : ctl.state) : forcedMotion ?? ctl.state;
      player.setMotion(motion, motion === 'run' ? move.run : motion === 'walk' ? move.walk : 0);
      for (const a of actors.values()) a.update(dt);
      if (photoRig) applyRigCamera();
      cam.update(dt, ctl, c.look);
      applyRigVisibility();
      sky.position.set(cam.camera.position.x, 0, cam.camera.position.z);
      atmosphere.update(dt);
      followSun();
      const targetBlur = memoryBlurActive ? 1 : 0;
      if (Math.abs(memoryBlurFactor - targetBlur) > 0.001) {
        memoryBlurFactor = targetBlur > memoryBlurFactor
          ? Math.min(1, memoryBlurFactor + dt * 1.35)
          : Math.max(0, memoryBlurFactor - dt * 1.6);
        const fog = scene.fog as THREE.Fog | null;
        if (fog) {
          fog.color.copy(fogBaseColor).lerp(fogBlurColor, memoryBlurFactor);
          fog.near = fogBaseNear + (9 - fogBaseNear) * memoryBlurFactor;
          fog.far = fogBaseFar + (42 - fogBaseFar) * memoryBlurFactor;
        }
        hemi.intensity = hemiBase * (1 - 0.28 * memoryBlurFactor);
        sun.intensity = sunBase * (1 - 0.35 * memoryBlurFactor);
      }
      if (beaconGroup.visible) {
        const pulse = Math.sin(t * 3.2);
        beaconRing.scale.setScalar(1 + 0.16 * pulse);
        beaconRingMat.opacity = 0.56 + 0.24 * pulse;
        beaconBeamMat.opacity = 0.16 + 0.08 * Math.sin(t * 2.4);
        beaconBeam.rotation.y = t * 0.8;
      }
      for (const m of marks.values()) if (m.gem.visible) { m.gem.rotation.y = t * 1.6; m.gem.position.y = m.baseY + Math.sin(t * 2.4) * 0.08; }
      refreshBubbles(t);
      const primaryTgt = primaryTargetId ? targets.find((x) => x.id === primaryTargetId) : null;
      void primaryTgt;
      // Tạm ẩn mũi tên 3D theo yêu cầu
      questArrow.visible = false;
      fx.update(dt);
      for (const fn of updaters) fn(dt, t);
    },
    teleport(x, z, facing) { place({ x, y: ctl.y, z, facing: facing ?? ctl.facing }, facing !== undefined); },
    toSpawn(id) {
      const m = world.marker('spawn', id ?? day.spawn_point ?? '');
      place(m ? { x: m.position[0], y: m.position[1], z: m.position[2], facing: m.facing } : bound.spawn, true);
    },
    portalPrompt() {
      const p = tracker.interactPortal(ctl.x, ctl.z);
      return p ? { id: p.id, label: p.label ?? 'Đi tiếp' } : null;
    },
    usePortal() {
      const p = tracker.interactPortal(ctl.x, ctl.z);
      const to = p && tracker.use(p);
      if (!to) return false;
      place({ x: to.position[0], y: to.position[1], z: to.position[2], facing: to.facing }, true);
      return true;
    },
    setHighlights(ids) { for (const [id, m] of marks) m.gem.visible = ids.includes(id); },
    setPrimaryTarget(id) { primaryTargetId = id; },
    mapRegions() {
      return world.regions().map((r) => ({ zone: r.zone, open: world.isOpen(r.zone), cx: r.cx, cz: r.cz, hx: r.hx, hz: r.hz, rot: r.rot }));
    },
    poseSnapshot() { return { x: ctl.x, y: ctl.y, z: ctl.z, facing: ctl.facing, yaw: cam.yaw, pitch: cam.pitch, distance: cam.distance }; },
    restorePose(p) {
      place({ x: p.x, y: p.y, z: p.z, facing: p.facing }, true);
      cam.yaw = p.yaw; cam.pitch = p.pitch; cam.distance = p.distance;
    },
    navState() {
      return { x: ctl.x, z: ctl.z, facing: ctl.facing, cameraYaw: cam.yaw, locked: cam.isLocked };
    },
    photoStart() { return { yaw: cam.yaw, eyeHeight: player.height * 0.9 }; },
    setPhotoRig(rig) {
      if (rig && !photoRig) rigVisibleBefore = player.root.visible;
      const leaving = !rig && !!photoRig;
      photoRig = rig;
      player.setExpression?.(rig?.face ?? null);
      applyFriends();
      applyRigCamera();
      if (rig) applyRigVisibility();                        // trước lúc chụp: máy chụp đúng thứ đang thấy
      else if (leaving) player.root.visible = rigVisibleBefore;
    },
    photoStepOut(lens, yaw, pitch) {
      const y0 = ctl.y, T = PHOTO_MODE_CONFIG.tripod;
      const spot = findStandSpot({ x: ctl.x, z: ctl.z }, yaw, {
        distances: T.step_out, turns_deg: T.step_out_turn_deg, minDistance: T.min_radius,
        isFree: (x, z) => {
          const g = world.ground(x, z, y0);
          if (g === null || Math.abs(g - y0) > 0.3) return false;
          const r = resolveForActor('player', x, z, g);
          return Math.hypot(r.x - x, r.z - z) <= 0.15 && clearFromPlayer(x, g, z);
        },
        inFrame: (x, z) => photoBodyInFrame(lens, yaw, pitch, x, z, y0),
      });
      if (!spot) return false;
      ctl.teleport(spot.x, spot.z, Math.atan2(lens[0] - spot.x, lens[2] - spot.z), y0);   // quay mặt về ống kính
      forcedMotion = null;                                   // đang ngồi ghế mà sang chỗ khác thì đứng dậy
      sync();
      handle(tracker.arrive(ctl.x, ctl.z));
      return true;
    },
    photoStartRun(lens, yaw, pitch) {
      const y0 = ctl.y, T = PHOTO_MODE_CONFIG.tripod;
      const stand = { x: ctl.x, z: ctl.z };
      const isFree = (x: number, z: number) => {
        const g = world.ground(x, z, y0);
        if (g === null || Math.abs(g - y0) > 0.3) return false;
        const r = resolveForActor('player', x, z, g);
        return Math.hypot(r.x - x, r.z - z) <= 0.15;
      };
      const spot = chooseRunSpot(stand, { x: lens[0], z: lens[2] }, yaw, {
        aside: T.aside, walkRadius: T.walk_radius, margin: T.run.margin, cell: T.run.cell,
        fallbackFromStand: T.run.fallback_from_stand, fallbackFromTripod: T.run.fallback_from_tripod,
        isFree,
        inFrame: (x, z) => photoBodyInFrame(lens, yaw, pitch, x, z, y0),
      });
      if (!spot) return null;
      photoSpot = { x: ctl.x, y: ctl.y, z: ctl.z, facing: ctl.facing };
      photoGuide = { field: spot.field, isFree };
      ctl.teleport(spot.x, spot.z, Math.atan2(stand.x - spot.x, stand.z - spot.z), y0);   // quay về phía chỗ đứng: chạy về luôn
      forcedMotion = null;
      sync();
      handle(tracker.arrive(ctl.x, ctl.z));
      return [photoSpot.x, photoSpot.y, photoSpot.z];
    },
    photoSpotDistance: () => (photoSpot ? Math.hypot(ctl.x - photoSpot.x, ctl.z - photoSpot.z) : null),
    photoReturnToSpot() {
      photoGuide = null;
      if (!photoSpot) return;
      ctl.teleport(photoSpot.x, photoSpot.z, photoSpot.facing, photoSpot.y);
      sync();
      handle(tracker.arrive(ctl.x, ctl.z));
    },
    photoForgetSpot() { photoSpot = null; photoGuide = null; },
    photoLookAtSpot() { if (photoSpot) cam.snapBehind(Math.atan2(photoSpot.x - ctl.x, photoSpot.z - ctl.z), ctl); },
    setPhotoMark(at) {
      photoMarkAt = !!at;
      if (at) photoMark.position.set(at[0], at[1] + 0.035, at[2]);
      else { photoMarkWanted = false; photoMark.visible = false; }
    },
    setPhotoMarkVisible(visible) { photoMarkWanted = visible; photoMark.visible = visible && photoMarkAt; },
    get playerHeight() { return player.height; },
    photoFriendCount: () => friendsNear,
    photoFriendList: () => friendList,
    photoPickFriend(nx, ny) {
      const c = cam.camera;
      c.updateMatrixWorld(true);
      const aspect = c.aspect || 1;
      const hits: { id: string; x: number; y: number }[] = [];
      const R = 0.16;                                        // bán kính chạm (theo chiều cao màn); to hơn ngón tay một chút
      for (const f of friendList) {
        const av = actors.get(f.id);
        if (!av) continue;
        const b = av.root.position;
        const toNdc = (y: number) => new THREE.Vector3(b.x, b.y + y, b.z).project(c);
        const feet = toNdc(0.05), head = toNdc(av.height * 0.9);
        if (feet.z > 1 && head.z > 1) continue;              // sau lưng camera
        // điểm gần nhất trên đoạn chân→đầu (trục x nhân khung hình để khoảng cách tròn)
        const ax = feet.x * aspect, ay = feet.y, bx = head.x * aspect, by = head.y;
        const px = nx * aspect, py = ny, dx = bx - ax, dy = by - ay;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
        hits.push({ id: f.id, x: ax + dx * t, y: ay + dy * t });
      }
      return nearestToPoint({ x: nx * aspect, y: ny }, hits, R);
    },
    photoPushing: () => photoPushing,
    asPhotographed(lens, draw) {
      const p = player.root.position, e = lens.position;
      const shown = player.root.visible, rigged = tripod?.root.visible ?? false, marked = photoMark.visible, ringed = friendRing.visible;
      player.root.visible = rigVisibleBefore && !headTooClose([e.x, e.y, e.z], [p.x, p.y, p.z], player.height, PHOTO_MODE_CONFIG.clip.head_distance);
      if (tripod) tripod.root.visible = false;
      photoMark.visible = false;
      friendRing.visible = false;
      try {
        draw();
      } finally {
        player.root.visible = shown;
        if (tripod) tripod.root.visible = rigged;
        photoMark.visible = marked;
        friendRing.visible = ringed;
      }
    },
    rotatePlayer(delta) { ctl.facing += delta; sync(); },
    setTripod(at) {
      tripod?.dispose();
      tripod = null;
      if (!at) return;
      const floor = world.ground(at.x, at.z, ctl.y) ?? ctl.y;
      tripod = createTripod({ lensHeight: at.y - floor });
      tripod.root.position.set(at.x, floor, at.z);
      tripod.root.rotation.y = at.yaw;
      scene.add(tripod.root);
    },
    setTripodLed(on) { tripod?.setLed(on); },
    setTripodVisible(visible) {                              // gọi quanh lúc bấm máy: chân máy và vòng đứng không vào ảnh
      if (tripod) tripod.root.visible = visible;
      photoMark.visible = visible && photoMarkWanted && photoMarkAt;
    },
    standSpot(zone) { return bindStandZone(zone, world); },
    setStandZone(spot) {
      standRing.visible = !!spot;
      if (spot) { standRing.position.set(spot.center[0], spot.y + 0.035, spot.center[1]); standRing.scale.setScalar(spot.radius); }
    },
    setPlayerMotion(m) { forcedMotion = m; },
    playerSeated: () => forcedMotion === 'sit' || forcedMotion === 'sit_ground',
    setPlayerFacing(facing) { ctl.facing = facing; sync(); },
    cameraFor(point) {
      const b = bindCamera(point, world);
      if (!b) return null;
      const c = new THREE.PerspectiveCamera(b.fov, 4 / 3, 0.1, 400);
      c.position.set(...b.position); c.lookAt(new THREE.Vector3(...b.look_at)); c.updateMatrixWorld(true);
      return c;
    },
    lockWeatherCamera(stepId) {
      const preset = day.weather_by_step?.[stepId];
      const marker = preset && LIGHTING_PRESETS[preset]?.cutsceneMarker;
      if (!marker) return false;
      const shot = bindCamera({ id: marker, marker, fov: 55 }, world);
      if (!shot) return false;
      cam.lock(shot);
      return true;
    },
    lockCamera(point) {
      const b = point ? bindCamera(point, world) : null;
      if (b) cam.lock({ position: b.position, look_at: b.look_at, fov: b.fov }); else cam.release();
    },
    dollyCamera(point, durationMs = 900) {
      const b = point ? bindCamera(point, world) : null;
      if (b) cam.dollyTo({ position: b.position, look_at: b.look_at, fov: b.fov }, durationMs); else cam.release();
    },
    allInFrame(c, refs) {
      c.updateMatrixWorld(true); c.updateProjectionMatrix();
      return refs.every((ref) => {
        const a = actors.get(ref);
        if (!a) return false;
        const base = a.root.position;
        const head = base.clone().setY(base.y + a.height * 0.85).project(c);
        const feet = base.clone().setY(base.y + 0.05).project(c);
        return [head, feet].every((v) => Math.abs(v.x) <= 0.97 && Math.abs(v.y) <= 0.97 && v.z < 1);
      });
    },
    faceCheck(c, refs) {
      c.updateMatrixWorld(true); c.updateProjectionMatrix();
      scene.updateMatrixWorld(true);
      const ray = new THREE.Raycaster();
      ray.camera = c;
      const shown = (o: THREE.Object3D | null): boolean => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
      const out: Record<string, FaceResult> = {};
      for (const ref of refs) {
        const a = actors.get(ref);
        if (!a) continue;
        const rig = a.root.children.find((ch) => ch.userData.rig)?.userData.rig as { face?: THREE.Object3D; dims?: { headR: number } } | undefined;
        let face: FaceInfo;
        if (rig?.face && rig.dims) {
          const ctr = rig.face.getWorldPosition(new THREE.Vector3());
          const fwd = rig.face.getWorldDirection(new THREE.Vector3());
          const scale = rig.face.getWorldScale(new THREE.Vector3()).y;
          face = { center: [ctr.x, ctr.y, ctr.z], radius: rig.dims.headR * scale, forward: [fwd.x, fwd.y, fwd.z] };
        } else {
          const b = a.root.position, f = a.root.rotation.y;
          face = { center: [b.x, b.y + a.height * 0.8, b.z], radius: a.height * 0.2, forward: [Math.sin(f), 0, Math.cos(f)] };
        }
        const self = a.root;
        out[ref] = faceVisibility(c, face, (from, to) => {
          const d = to.clone().sub(from);
          const len = d.length();
          ray.set(from, d.normalize()); ray.near = 0.05; ray.far = Math.max(0, len - 0.02);
          return ray.intersectObject(scene, true).some((h) => {
            const o = h.object as THREE.Mesh;
            if (!o.isMesh || !shown(o)) return false;
            for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x === self || x === gizmos || x === sky) return false;
            const m = o.material as THREE.Material | THREE.Material[];
            const mat = Array.isArray(m) ? m[0] : m;
            return !(mat && mat.transparent && mat.opacity < 0.5);
          });
        });
      }
      return out;
    },
    setPlayerExpression(face) { player.setExpression?.(face); },
    setGizmosVisible(v) { gizmos.visible = v; },
    markerSpot,
    moveActor,
    moveActorToPoint(actor, x, z, pace = 'walk', opts = {}) {
      const av = actors.get(actor);
      if (disposed || !av) return Promise.resolve();
      const y0 = actor === 'player' ? ctl.y : av.root.position.y;
      return beginMove(actor, av, { x, y: world.ground(x, z, y0) ?? y0, z, facing: 0 }, pace, opts);
    },
    stopActor(actor) {
      cancelMove(actor);
      const av = actors.get(actor);
      if (!av || actor === 'player') return;
      av.setMotion('idle', 0);
      updateNpcState(actor, av.root.position.x, av.root.position.y, av.root.position.z, av.root.rotation.y, true);
    },
    setDoorOpen(id, open) {
      const d = doorShapes.get(id);
      if (!d || d.open === open) return;
      d.open = open;
      d.mesh.visible = !open;
      syncNpcColliders();
    },
    doorOpen: (id) => doorShapes.get(id)?.open ?? null,
    zoneAt: (x, z) => world.zoneAt(x, z),
    async approachPlayer(actor) {
      const av = actors.get(actor);
      if (disposed || !av || actor === 'player') return false;
      cancelMove(actor);
      const at = av.root.position;
      // Chạy từ đúng chỗ đang đứng (vòng qua vật cản). Chỉ khi cách quá xa hoặc khác tầng sàn (vd. người chơi đã vào lớp)
      // mới đặt lại gần rồi chạy tiếp — đường đó không tìm lối được.
      if (Math.hypot(at.x - ctl.x, at.z - ctl.z) > APPROACH.max_run_from || Math.abs(at.y - ctl.y) > 0.5) {
        const start = spotNearPlayer(actor, APPROACH.from) ?? spotNearPlayer(actor, APPROACH.stop);
        if (start) putActor(actor, start);
      }
      const seconds = Math.max(APPROACH.max_seconds, (Math.hypot(at.x - ctl.x, at.z - ctl.z) * 1.6) / move.run + 2);
      await new Promise<void>((resolve) => {
        activeMoves.set(actor, {
          actor, to: { x: ctl.x, y: ctl.y, z: ctl.z, facing: 0 }, pace: 'run', follow: APPROACH.stop, opts: { maxDuration: seconds, aroundPlayer: true },
          steerSign: 0, elapsed: 0, stuckTime: 0, waitTime: 0, waitTimedOut: false, lastSyncX: av.root.position.x, lastSyncZ: av.root.position.z, resolve,
        });
      });
      if (disposed) return false;
      if (Math.hypot(av.root.position.x - ctl.x, av.root.position.z - ctl.z) > APPROACH.near) {
        putActor(actor, spotNearPlayer(actor, APPROACH.stop) ?? { x: ctl.x + Math.sin(ctl.facing) * 0.9, y: ctl.y, z: ctl.z + Math.cos(ctl.facing) * 0.9 });
      }
      av.setMotion('idle', 0);
      putActor(actor, av.root.position);
      return true;
    },
    setPlayerFollowers(next) {
      if (playerFollowers === next) return;
      playerFollowers = next;
      for (const move of activeMoves.values()) {
        if (move.companion && !next.includes(move.actor)) finishMove(move);
      }
    },
    setPlayerGuide(route, paused = false) {
      if (playerGuide?.route === route) {
        if (playerGuide) playerGuide.paused = paused;
        return;
      }
      const previous = playerGuide && activeMoves.get(playerGuide.route.actor);
      if (previous) finishMove(previous);
      const at = route && actors.get(route.actor)?.root.position;
      if (!route || !at) { playerGuide = undefined; return; }
      let cursor = 0;
      let nearest = Infinity;
      const spots = route.waypoints.map(markerSpot);
      for (const [index, spot] of spots.entries()) {
        if (!spot) continue;
        const distance = Math.hypot(spot.x - at.x, spot.z - at.z);
        if (distance < nearest) { nearest = distance; cursor = index; }
      }
      const home = day.npc_placements.find(({ actor }) => actor === route.actor)?.marker;
      const origin = (home && markerSpot(home)) || { x: at.x, z: at.z };
      const path = [origin, ...spots.filter((spot) => spot !== null)];
      playerGuide = { route, path, cursor, paused };
    },
    actorPose(actor) {
      const av = actors.get(actor);
      return av ? { x: av.root.position.x, y: av.root.position.y, z: av.root.position.z, facing: actor === 'player' ? ctl.facing : av.root.rotation.y } : null;
    },
    setTalkBubbles(ids) {
      wantedBubbles = new Set(ids);
      refreshBubbles(0);
    },
    talkBubbles: () => [...bubbles].filter(([, s]) => s.visible).map(([id, s]) => ({ id, x: s.position.x, y: s.position.y, z: s.position.z })),
    teleportActor(actor, toMarkerId) {
      const av = actors.get(actor);
      const spot = markerSpot(toMarkerId);
      if (!av || !spot) {
        if (!spot) console.warn(`[dayScene] teleportActor: không thấy marker "${toMarkerId}"`);
        return false;
      }
      cancelMove(actor);
      // Chỗ ngồi (`seat.*`) nằm trong khối va chạm bàn ghế → đặt đúng chỗ, không đẩy ra ngoài.
      const exact = toMarkerId.startsWith('seat.');
      if (actor === 'player') {
        forcedMotion = null;
        if (exact) {
          ctl.teleport(spot.x, spot.z, spot.facing, spot.y);
          sync();
          handle(tracker.arrive(ctl.x, ctl.z));
          cam.snapBehind(ctl.facing, ctl);
        } else {
          place({ x: spot.x, y: spot.y, z: spot.z, facing: spot.facing }, true);
        }
      } else {
        const r = exact ? { x: spot.x, z: spot.z } : resolveForActor(actor, spot.x, spot.z, spot.y);
        const g = world.ground(r.x, r.z, spot.y);
        const rx = g !== null ? r.x : spot.x, rz = g !== null ? r.z : spot.z, ry = g ?? spot.y;
        av.setMotion('idle', 0);
        updateNpcState(actor, rx, ry, rz, spot.facing, true);
      }
      return true;
    },
    faceActor(actor, toward) {
      releaseFriend(actor);                                  // đạo diễn cần diễn viên → thôi tạo dáng trước rồi mới nghe lệnh
      const av = actors.get(actor);
      if (!av) return;
      const other = actors.get(toward);
      const spot = other ? null : markerSpot(toward);
      const tx = other ? (toward === 'player' ? ctl.x : other.root.position.x) : spot?.x;
      const tz = other ? (toward === 'player' ? ctl.z : other.root.position.z) : spot?.z;
      if (tx === undefined || tz === undefined) return;
      const sx = actor === 'player' ? ctl.x : av.root.position.x;
      const sz = actor === 'player' ? ctl.z : av.root.position.z;
      const dx = tx - sx, dz = tz - sz;
      if (Math.hypot(dx, dz) < 1e-4) return;
      const yaw = Math.atan2(dx, dz);
      if (actor === 'player') {
        ctl.facing = yaw; sync();
        // BUG-T1-B: đạo diễn xoay người chơi thì đặt camera ra sau lưng (đang khóa cho cutscene/ảnh thì để nguyên)
        if (!cam.isLocked) cam.snapBehind(ctl.facing, ctl);
      } else av.root.rotation.y = yaw;
    },
    setActorMotion(actor, motion) {
      if (!VALID_MOTIONS.has(motion as Motion)) {
        console.warn(`[dayScene] setActorMotion: motion không hợp lệ "${motion}"`);
        return;
      }
      const m = motion as Motion;
      releaseFriend(actor);
      if (actor === 'player') {
        forcedMotion = m === 'idle' ? null : m;
        player.setMotion(m, 0);
      } else {
        actors.get(actor)?.setMotion(m, 0);
      }
    },
    setActorVisible(actor, visible) {
      const av = actors.get(actor);
      if (!av) return;
      av.root.visible = visible;
      if (actor !== 'player') {
        npcVisible.set(actor, visible);
        const tgt = npcTargets.get(actor);
        if (tgt) {
          const idxInTargets = targets.indexOf(tgt);
          if (visible && idxInTargets < 0) targets.push(tgt);
          else if (!visible && idxInTargets >= 0) targets.splice(idxInTargets, 1);
        }
        syncNpcColliders();
      }
    },
    setWeather(preset, tweenSec = 0) {
      const ok = atmosphere.set(preset, tweenSec);
      if (!ok) console.warn(`[dayScene] setWeather: không có preset "${preset}"`);
      return ok;
    },
    setMemoryBlur(active, targetId) {
      memoryBlurActive = active;
      if (active) {
        for (const [id, av] of actors) {
          if (id !== 'player') av.setMotion('idle', 0);
        }
        const tgt = targetId ? targets.find((x) => x.id === targetId) : null;
        if (tgt) {
          beaconGroup.position.set(tgt.position.x, tgt.position.y, tgt.position.z);
          beaconGroup.visible = true;
        } else {
          beaconGroup.visible = false;
        }
      } else {
        beaconGroup.visible = false;
      }
    },
    debug: () => ({ yaw: cam.yaw, pitch: cam.pitch, distance: cam.distance, cameraDistance: cam.current, locked: cam.isLocked, preset: presetName(tracker.zone), state: ctl.state, y: ctl.y, facing: ctl.facing, weather: atmosphere.preset }),
    setActorProp(actor, propId) { actors.get(actor)?.setProp?.(propId); },
    busy: () => [...activeMoves.values()].some((move) => !move.companion && move.actor !== playerGuide?.route.actor),
    directing: () => cam.isLocked || [...activeMoves.values()].some((move) => !move.companion && move.actor !== playerGuide?.route.actor),
    setPlayerOutfit(outfit) {
      const prev = player;
      scene.remove(prev.root);
      player = rigAdapter.create({ id: rigOf('player'), grade, scarf: decor.scarf, seed: 0, outfit });
      // Giữ dáng/nhịp animation (đang ngồi, tạo dáng, đang bước) và đồ đang cầm của model cũ.
      if (player.adoptStateFrom) player.adoptStateFrom(prev);
      else { player.root.visible = prev.root.visible; player.setMotion(prev.motion); }
      scene.add(player.root);
      actors.set('player', player);
      sync();
    },
    dispose() {
      disposed = true;
      tripod?.dispose();
      tripod = null;
      photoRig = null;
      posingFriends.clear();
      for (const off of stepOffs.splice(0)) off();
      for (const m of [...activeMoves.values()]) { activeMoves.delete(m.actor); m.resolve(); }
      beaconBeam.geometry.dispose(); beaconBeamMat.dispose();
      beaconRing.geometry.dispose(); beaconRingMat.dispose();
      bubbles.clear(); bubbleMaterial?.dispose(); bubbleTexture?.dispose();
      dressing.dispose(); atmosphere.dispose(); dome.material.dispose(); fx.dispose(); updaters.length = 0; disposeScene(scene); world.dispose();
    },
  };
}
