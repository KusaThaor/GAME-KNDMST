import type { CharacterRig, Expression } from './build';

/**
 * Animation thủ tục (không cần file animation): đứng thở, chớp mắt, đi/chạy theo tốc độ,
 * nói, 3 kiểu tạo dáng, reo mừng. GDD 10.1.
 */
export type Motion = 'idle' | 'walk' | 'run' | 'talk' | 'pose_peace' | 'pose_wave' | 'pose_tada' | 'cheer' | 'sit' | 'sit_ground' | 'think' | 'cool';

/** Cao mặt ghế băng lớp học (m, tính từ sàn) — đo trên map_thcs: mặt ghế y 0,56, sàn y 0,15. */
export const SEAT_HEIGHT_M = 0.41;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

const expressionOf = (m: Motion) =>
  m === 'cheer' || m === 'pose_peace' || m === 'pose_tada' || m === 'pose_wave' || m === 'sit_ground' ? 'happy' as const : m === 'talk' ? 'talk' as const : 'neutral' as const;

export class CharacterAnimator {
  motion: Motion = 'idle';
  /** Tốc độ di chuyển thật (m/s) — dùng để bước chân khớp với quãng đường đi. */
  speed = 0;
  /** Mặt người chơi tự chọn khi chụp ảnh; có thì đổi dáng không ghi đè. null = mặt đi theo dáng. */
  expressionOverride: Expression | null = null;
  t: number;
  private phase = 0;
  private nextBlink: number;
  private blinkT = -1;
  private blend = 0;            // 0 = đứng, 1 = đi/chạy
  private poseFade = 0;         // 1 → 0 khi chuyển sang dáng mới để nối mượt
  private prevPose = { aLx: 0, aLz: 0.1, aRx: 0, aRz: -0.1, headX: 0, headY: 0, headZ: 0, rootY: 0 };

  constructor(public rig: CharacterRig, seed = 0) {
    this.t = seed * 1.7;
    this.nextBlink = 1 + (seed % 3);
  }

  setMotion(m: Motion) {
    if (m !== this.motion) {
      const r = this.rig;
      this.prevPose = {
        aLx: r.armL.rotation.x, aLz: r.armL.rotation.z,
        aRx: r.armR.rotation.x, aRz: r.armR.rotation.z,
        headX: r.head.rotation.x, headY: r.head.rotation.y, headZ: r.head.rotation.z,
        rootY: r.root.position.y,
      };
      this.poseFade = 1;
    }
    this.motion = m;
    this.rig.setExpression(this.expressionOverride ?? expressionOf(m));
    if (m === 'walk' && this.speed === 0) this.speed = 3.2;
    if (m === 'run' && this.speed === 0) this.speed = 5.5;
  }

  setExpressionOverride(e: Expression | null) {
    if (e === this.expressionOverride) return;
    this.expressionOverride = e;
    this.rig.setExpression(e ?? expressionOf(this.motion));
  }

  /**
   * Nhận nguyên trạng thái animation của một animator khác (cùng loại rig) — dùng khi thay model giữa chừng
   * (đổi trang phục): nhân vật mới tiếp tục đúng dáng/nhịp bước, không bật về `idle` rồi chuyển lại.
   */
  copyStateFrom(o: CharacterAnimator) {
    this.motion = o.motion;
    this.speed = o.speed;
    this.t = o.t;
    this.phase = o.phase;
    this.nextBlink = o.nextBlink;
    this.blinkT = o.blinkT;
    this.blend = o.blend;
    this.poseFade = o.poseFade;
    this.prevPose = { ...o.prevPose };
    this.expressionOverride = o.expressionOverride;
    this.rig.setExpression(o.expressionOverride ?? expressionOf(o.motion));
    this.apply();
  }

  /** Đặt trạng thái tại một thời điểm cố định (dùng cho ảnh chụp kiểm thử lặp lại được). */
  pose(t: number) { this.t = t; this.phase = t * this.stepRate(); this.blinkT = -1; this.blend = this.moving ? 1 : 0; this.poseFade = 0; this.apply(); }

  private get moving() { return this.motion === 'walk' || this.motion === 'run'; }
  private stepRate() { return (this.speed || 3.2) / (this.rig.dims.legLen * 1.15); }

  update(dt: number) {
    this.t += dt;
    if (this.moving) this.phase += dt * this.stepRate();
    this.blend = lerp(this.blend, this.moving ? 1 : 0, Math.min(1, dt * 10));
    if (this.poseFade > 0) this.poseFade = Math.max(0, this.poseFade - dt / 0.14);
    // chớp mắt ngẫu nhiên 2,5–5 giây/lần
    if (this.blinkT < 0 && this.t > this.nextBlink) this.blinkT = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      if (this.blinkT > 0.14) { this.blinkT = -1; this.nextBlink = this.t + 2.5 + Math.random() * 2.5; }
    }
    this.apply();
  }

  private apply() {
    const r = this.rig, d = r.dims, t = this.t, idle = r.def.idle;
    const run = this.motion === 'run';
    const amp = (run ? 0.85 : 0.55) * this.blend;
    const s = Math.sin(this.phase);

    // --- chân & hông
    r.legL.rotation.x = s * amp;
    r.legR.rotation.x = -s * amp;
    r.legL.rotation.z = 0;
    r.legR.rotation.z = 0;
    const breathe = Math.sin(t * 2.2 * idle.bounce) * 0.012;
    r.hips.position.y = d.legLen + Math.abs(Math.cos(this.phase)) * (run ? 0.06 : 0.03) * this.blend;
    r.torso.scale.y = 1 + breathe * (1 - this.blend);
    r.torso.rotation.x = (run ? 0.16 : 0.04) * this.blend;
    r.torso.rotation.y = s * 0.1 * this.blend;
    let rootY = 0;

    // --- tay (mặc định buông thả, đánh tay ngược chân khi đi)
    const holdL = (r.armL.userData.holdIn as number | undefined) ?? 0;
    const holdR = (r.armR.userData.holdIn as number | undefined) ?? 0;
    const outL = (r.armL.userData.holdOut as number | undefined) ?? 0;
    const swing = (run ? 0.9 : 0.6) * this.blend;
    let aLx = -s * swing - holdL * (1 - this.blend * 0.5), aRx = s * swing - holdR * (1 - this.blend * 0.5);
    let aLz = 0.1 + outL + Math.sin(t * 1.9) * 0.02 + holdL * -0.15, aRz = -0.1 - Math.sin(t * 1.9) * 0.02 + holdR * 0.15;

    // --- đầu
    let headX = -idle.lookUp + Math.sin(t * 1.3) * 0.02, headZ = idle.tilt * (1 - this.blend), headY = Math.sin(t * 0.7) * 0.05 * (1 - this.blend);

    switch (this.motion) {
      case 'talk':
        headX += Math.sin(t * 5) * 0.04;
        if (!this.expressionOverride) r.setMouthOpen(0.5 + 0.5 * Math.sin(t * 16) * Math.sin(t * 5.3));
        aRx = -0.35 + Math.sin(t * 3) * 0.12; aRz = -0.25;
        break;
      case 'pose_peace':     // một tay giơ chữ V (nghiêng đầu nhẹ, tay hướng nhẹ ra trước)
        aRz = -2.75; aRx = 0.35; headZ = 0.12; headX = -0.05;
        break;
      case 'pose_wave':      // vẫy tay (giơ cao qua vai, vẫy nhịp rõ)
        aLz = 2.45 + Math.sin(t * 9) * 0.38; aLx = 0.25; headZ = -0.08;
        break;
      case 'pose_tada':      // dang rộng hai tay "ta-da" ngang trên vai
        aLz = 1.85; aRz = -1.85; aLx = aRx = 0.28; headX = -0.08;
        break;
      case 'sit': {          // ngồi ghế băng: đùi duỗi ra trước dưới gầm bàn, hai tay đặt lên mặt bàn
        rootY = SEAT_HEIGHT_M + d.legR * 0.8 - d.legLen;
        r.legL.rotation.x = r.legR.rotation.x = -1.35;
        r.hips.position.y = d.legLen;
        r.torso.rotation.x = 0.06; r.torso.rotation.y = 0;
        aLx = aRx = -0.95; aLz = 0.18; aRz = -0.18;
        headX += 0.06;
        break;
      }
      case 'sit_ground': {   // ngồi bệt (tạo dáng chụp ảnh): hông sát đất, chân duỗi ra trước, tay chống ra sau
        rootY = d.legR * 1.1 - d.legLen;
        r.legL.rotation.x = -1.48; r.legR.rotation.x = -1.36;
        r.legL.rotation.z = 0.5; r.legR.rotation.z = -0.5;     // dạng hai chân: nhìn từ trước vẫn nhận ra là đang ngồi
        r.hips.position.y = d.legLen;
        r.torso.rotation.x = -0.14; r.torso.rotation.y = 0;
        aLx = aRx = 0.62; aLz = 0.42; aRz = -0.42;
        headX += 0.1; headZ = 0.08;
        break;
      }
      case 'think':          // trầm ngâm: cúi nghiêng đầu, một tay đưa lên phía cằm (rig không có khuỷu tay)
        aRx = -2.15; aRz = 0.42; aLx = -0.25; aLz = 0.04;
        headX = 0.2; headZ = 0.17; headY = -0.12;
        break;
      case 'cool':           // ngầu: đứng dạng chân, một tay chống hông, tay kia đưa chéo lên cao, người xoay nghiêng, hất cằm
        r.legL.rotation.z = 0.2; r.legR.rotation.z = -0.2;
        r.torso.rotation.y = 0.3;
        aLz = 0.72; aLx = 0.28; aRz = -2.15; aRx = -0.25;
        headX = -0.17; headY = 0.2; headZ = -0.13;
        break;
      case 'cheer': {        // nhảy reo, hai tay giơ cao
        const j = Math.abs(Math.sin(t * 5.5));
        rootY = j * 0.16;
        aLz = 2.75 + j * 0.2; aRz = -2.75 - j * 0.2; aLx = aRx = 0.3;
        r.legL.rotation.x = -j * 0.25; r.legR.rotation.x = -j * 0.1;
        headX = -0.12;
        break;
      }
    }
    if (this.poseFade > 0) {
      const k = 1 - this.poseFade, p = this.prevPose;
      aLx = lerp(p.aLx, aLx, k); aLz = lerp(p.aLz, aLz, k);
      aRx = lerp(p.aRx, aRx, k); aRz = lerp(p.aRz, aRz, k);
      headX = lerp(p.headX, headX, k); headY = lerp(p.headY, headY, k); headZ = lerp(p.headZ, headZ, k);
      rootY = lerp(p.rootY, rootY, k);
    }
    r.root.position.y = rootY;
    r.armL.rotation.set(aLx, 0, aLz);
    r.armR.rotation.set(aRx, 0, aRz);
    r.head.rotation.set(headX, headY, headZ);

    if (r.ponytail) {
      r.ponytail.rotation.z = Math.sin(t * 2.4) * 0.06 + s * 0.15 * this.blend;
      r.ponytail.rotation.x = -0.12 * this.blend * (run ? 2 : 1);
    }
    r.setBlink(this.blinkT >= 0 ? Math.sin((this.blinkT / 0.14) * Math.PI) : 0);
  }
}
