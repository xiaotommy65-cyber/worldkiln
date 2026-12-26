/* ───────────── 衛星：公轉、血量、墜落 ─────────────
   位置用星球座標（星球中心是原點、單位是星球半徑）。打碎後裂成十四塊，沿著一條弧線砸在星球上。
   p.st.moon 記哪幾顆已經打掉（第幾顆就是第幾個位元），會存檔；重建星球時一起復原。 */
import type { Foe } from './foes';
import { moonsOf } from './galaxy';
import { clamp, dot, PI, prng, sstep, TAU, type P3 } from './math';
import { Quat, rv, spin, Vec3, type P4 } from './vec';

export type MoonInfo = ReturnType<typeof moonsOf>[number];
/** 碎片的中心：球面上平均散開，再隨機推歪；late 是每塊落後多少，0 是最先撞上的那塊 */
const r77 = prng(77);
export const SHARDS = Array.from({ length: 14 }, (_, i) => {
  const y = 1 - (2 * i + 1) / 14,
    a = i * 2.39996 + r77() * 0.7,
    s = Math.sqrt(1 - y * y);
  return {
    at: new Vec3(Math.cos(a) * s + (r77() - 0.5) * 0.35, y + (r77() - 0.5) * 0.35, Math.sin(a) * s).normalize(),
    late: ((i * 5) % 14) / 13,
  };
});
/** 二次曲線：從 A 經過 M 附近到 B，s 是 0 到 1 */
export const bend = (o: Vec3, A: P3, M: P3, B: P3, s: number) => {
  const a = 1 - s;
  return o
    .copy(A)
    .multiplyScalar(a * a)
    .addScaledVector(M, 2 * a * s)
    .addScaledVector(B, s * s);
};
/** 墜落路線要看的東西：鏡頭在哪、往哪看、飛多快（以星球半徑計） */
export interface Watcher {
  pos: P3;
  look: P4;
  speed: number;
}
export interface FallPort {
  /** 本體撞上去，at 是撞擊點 */
  crash(at: Vec3): void;
  /** 第 i 塊碎片落地 */
  shard(at: Vec3): void;
  /** 碎片還在飛，用來留下火與煙；r 是離星球中心多遠 */
  trail(at: Vec3, r: number): void;
  readonly playing: boolean;
}
const LAG = 0.2;

export class Moon {
  readonly i: number;
  readonly R: number;
  readonly o: Foe;
  st: 'load' | 'orbit' | 'fall' = 'load';
  p = new Vec3();
  q = new Quat();
  ax = new Vec3(0, 1, 0);
  /** 剛被打中的熱度 */
  hot = 0;
  /** 墜落：現在位置、路線的三個控制點、走到哪裡（0 到 1）、碰到地面的位置 */
  w = new Vec3();
  A = new Vec3();
  B = new Vec3();
  C = new Vec3();
  t = 0;
  T = 6.4;
  x = 0;
  s = 0;
  s1 = 1;
  /** 被重力抓鉤扯下來：砸向哪裡（空的就照平常選落點）、幾秒落地 */
  sling?: { to: Vec3 | null; T: number };
  /** 裂開多少、碎片拉開多長 */
  open = 0;
  lag = 0;
  /** 本體撞上去了沒、哪幾塊已經落地 */
  big = false;
  n = 0;
  private sp: number;
  private r = new Quat();
  constructor(readonly info: MoonInfo) {
    const r = prng(info.seed + 5),
      hp = Math.round(520 + 900 * info.R);
    this.i = info.i;
    this.R = info.R;
    this.sp = (r() - 0.5) * 0.06;
    this.turn(rv().normalize(), r() * TAU);
    this.o = {
      id: -1 - info.i,
      kind: 'moon',
      D: { hp: 1, size: 1, r: info.R, gap: 0, max: 0, part: true, moon: true, back: 0, pop: 0 },
      moon: this,
      c: this.p,
      R: info.R,
      hp,
      max: hp,
      p: new Vec3(),
      v: new Vec3(),
      w: new Vec3(),
      fw: new Vec3(0, 0, 1),
      st: 'moon',
      t: 0,
      cd: 0,
      dc: 0,
      ph: 0,
      sp: 0,
      slot: 0,
      side: 1,
      n: 0,
      hit: 0,
      chg: 0,
      ice: 0,
      stag: 0,
      seen: 0,
      stung: 0,
      ld: 0,
      arm: 0,
      sw: 0,
      lg: 0,
      sx: 0,
      sy: 0,
      sr: 0,
      vis: false,
    };
  }
  private turn(axis: P3, a: number) {
    this.q.premultiply(this.r.setFromAxisAngle(axis, a));
  }
  /** 擺在抵達時看得到的地方：從 c 的方向、距離 d 看，放在星球圓盤外側、後方的軌道上。
      直向螢幕兩側沒有空間，改放星球下緣、操控台上方；落在星球影子裡就換一邊 */
  place(c: P3, d: number, tall: boolean, sun: P3) {
    if (this.st === 'fall') return;
    const C = new Vec3().copy(c).normalize(),
      F = C.clone().multiplyScalar(-1),
      X = new Vec3().crossVectors(F, { x: 0, y: 1, z: 0 }).normalize(),
      Y = new Vec3().crossVectors(X, F),
      rho = 1 / Math.sqrt(d * d - 1),
      O = Math.max(this.info.orb, d + 2.7 + this.i * 1.6),
      // 角度與離圓盤中心多遠，兩個候選
      spots = tall
        ? [
            [243, 1.31, 298, 1.4],
            [303, 1.45, 122, 1.5],
          ]
        : [
            [171, 1.52, 12, 1.6],
            [24, 1.42, 160, 1.75],
          ],
      L = spots[this.i ? 1 : 0];
    let best = this.p;
    for (let k = 0; k < 4; k += 2) {
      const f = (L[k] * PI) / 180,
        v = F.clone()
          .addScaledVector(X, Math.cos(f) * rho * L[k + 1])
          .addScaledVector(Y, Math.sin(f) * rho * L[k + 1])
          .normalize(),
        b = v.dot(C) * d,
        p = C.clone()
          .multiplyScalar(d)
          .addScaledVector(v, -b + Math.sqrt(b * b - d * d + O * O)),
        t = p.dot(sun),
        lit = t > 0 || p.lengthSq() - t * t > 1.7;
      if (!k || lit) best = p;
      if (lit) break;
    }
    this.p.copy(best);
    // 軌道面大致水平，往遠離星球圓盤的方向慢慢移動，不會一下就躲到背後
    this.ax
      .copy(best)
      .cross(X.multiplyScalar(best.dot(X) < 0 ? -1 : 1))
      .normalize();
  }
  /** 公轉與自轉。push 是星球爆炸後把它推開的速度 */
  orbit(dt: number, push = 0) {
    spin(this.p, this.r.setFromAxisAngle(this.ax, dt * 0.0032 * (this.i ? 0.7 : 1)));
    this.turn(this.ax, dt * (this.sp + (this.st === 'fall' ? 0.25 : 0)));
    if (push) this.p.multiplyScalar(1 + dt * push);
    this.hot = Math.max(0, this.hot - dt * 0.4);
    const o = this.o;
    if (o.ice > 0) o.ice -= dt;
    if (o.stag > 0) o.stag -= dt;
  }
  /** 瞄準：準心（從 O 往 d）壓在月面上時，打的就是準心那一點；否則打面向你的那一面 */
  sight(O: P3, d: P3, cam: P3) {
    const o = this.o,
      R = this.R * 0.97,
      v = new Vec3().subVectors(this.p, O),
      b = v.dot(d),
      q = v.lengthSq() - b * b;
    if (b > 0 && q < R * R) o.w.copy(O).addScaledVector(d, b - Math.sqrt(R * R - q));
    else o.w.copy(this.p).addScaledVector(v.subVectors(cam, this.p).normalize(), R);
    const e = v.subVectors(o.w, cam),
      l = e.length(),
      t = -dot(cam, e) / (l * l);
    o.hide = t > 0 && t < 1 && new Vec3().copy(cam).addScaledVector(e, t).lengthSq() < 1.01;
  }
  /** 打碎了，開始墜落 */
  shatter(W: Watcher) {
    this.A.copy(this.p);
    this.w.copy(this.p);
    this.st = 'fall';
    this.t = this.x = this.s = this.n = 0;
    this.big = false;
    if (this.sling) this.T = this.sling.T;
    this.route(W, 1);
  }
  /** 算出墜落路線。落點選在你看得到的這一面、靠衛星那一側；貼地飛行時改落在前方的地平線後面，並且跟著你修正。
      k 是這次修正多少（1＝直接換成新的） */
  private route(W: Watcher, k: number) {
    const m = this.p,
      C = new Vec3().copy(W.pos),
      l = C.length(),
      low = l < 2.2,
      a = low ? new Vec3(0, 0, -1).applyQuaternion(W.look) : m.clone(),
      y = new Vec3();
    if (k < 1 && !low) return;
    C.divideScalar(l);
    a.addScaledVector(C, -a.dot(C)).normalize();
    // 撞上的那一刻你會飛到哪裡，就再往前多算那麼多
    const th = clamp(Math.acos(1 / l) * 1.7, 0.95, 1.25) + clamp((W.speed / l) * (1 - this.x) * this.T, 0, 1.5),
      T = low
        ? C.clone().multiplyScalar(Math.cos(th)).addScaledVector(a, Math.sin(th))
        : C.clone().multiplyScalar(0.97).addScaledVector(a, 0.22).normalize();
    if (this.sling?.to) T.copy(this.sling.to).normalize();
    const B = low
      ? T.clone().multiplyScalar(2.3).addScaledVector(a, 0.4)
      : C.clone().multiplyScalar(1.4).addScaledVector(a, 1.62);
    // 不能穿過星球：太低就把弧線往外推
    for (let i = 0; i < 9; i++) {
      let r = 9;
      for (let s = 0; s < 0.75; s += 0.05) r = Math.min(r, bend(y, m, B, T, s).length());
      if (r > 1.25) break;
      B.multiplyScalar(1.2);
    }
    this.B.lerp(B, k);
    this.C.lerp(T, k).normalize();
    // 走到哪裡會碰到地面
    this.s1 = 1;
    for (let s = 0.4; s < 1; s += 0.01)
      if (bend(y, m, this.B, this.C, s).length() < 1 + this.R * 0.3) {
        this.s1 = s;
        break;
      }
  }
  /** 往前走一步 */
  fall(dt: number, W: Watcher) {
    this.t += dt;
    const x = (this.x = Math.max(0, (this.t - (this.sling ? 0.3 : 0.9)) / this.T));
    if (x < 0.8) this.route(W, 1 - Math.exp(-dt * 2.5));
    this.s = this.s1 * Math.pow(Math.min(x, 1.6), 2.1);
    this.open = 0.1 * sstep(0, 0.35, this.t) + 0.55 * sstep(0.5, this.T, this.t);
    this.lag = LAG * sstep(1, this.T * 0.8, this.t);
    bend(this.w, this.A, this.B, this.C, Math.min(this.s, 1));
  }
  /** 本體撞上去的那一下最重；每一塊碎片各自拖著火與煙，也各自撞上地面。回傳 true 表示最後一塊也落地了 */
  land(P: FallPort) {
    const s = this.s;
    if (!this.big && s >= this.s1) {
      this.big = true;
      P.crash(this.w);
      if (!P.playing) return false;
    }
    for (let i = 0; i < SHARDS.length; i++) {
      const { at, late } = SHARDS[i],
        si = s - this.lag * late;
      if (si < 0 || (this.n >> i) & 1) continue;
      const c = bend(new Vec3(), this.A, this.B, this.C, Math.min(si, 1)).add(
          at
            .clone()
            .multiplyScalar(0.7 + this.open * (0.3 + 0.8 * late))
            .applyQuaternion(this.q)
            .multiplyScalar(this.R),
        ),
        r = c.length();
      if (si >= this.s1 * 0.8 && r < 1.02) {
        this.n |= 1 << i;
        P.shard(c);
        if (!P.playing) return false;
      } else P.trail(c, r);
    }
    return s - LAG > Math.min(1.25, this.s1 + 0.3);
  }
}
