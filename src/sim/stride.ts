/* 機甲在地面上怎麼動：走、跑、噴射滑行、跳、落地，以及兩隻腳各自踩在哪裡。
   腳踩下去就釘在那一點，直到下一步才抬起來，所以不會在地上滑；下一步的落點先問地面有多高，斜坡、石頭都踩得準。
   機身的高度由兩隻腳決定：低的那隻搆不到地，身體就蹲低一點。
   單位是公尺與秒；yaw 是面向，0 朝 -Z，往左轉為正。不碰畫面，骨頭怎麼彎在 src/js/ground.ts。 */
import type { Footing } from './ground';

/** 機甲站起來多高（公尺）。下面的步幅、落地、速度，還有 ground.ts 的鏡頭、撞得到多寬，全部照它一起變 */
export const TALL = 30;
/** 比起最早的 18 公尺大幾倍。同樣的動作放大 BIG 倍，要慢 √BIG 倍才有那個重量（鐘擺的道理） */
export const BIG = TALL / 18,
  SLOW = Math.sqrt(BIG);
/** 模型一單位是幾公尺 */
export const SIZE = 58 * BIG;
export const LEG = {
  thigh: 0.074 * SIZE,
  shin: 0.084 * SIZE,
  /** 髖關節離骨盆中心多遠、多低；腳踝離腳底多高 */
  hip: 0.021 * SIZE,
  drop: 0.008 * SIZE,
  sole: 0.0235 * SIZE,
};
const REACH = LEG.thigh + LEG.shin;
/** 站著時骨盆離地多高 */
export const STAND = REACH * 0.95 + LEG.drop + LEG.sole;
export const PACE = { run: 36 * SLOW, boost: 170 * Math.sqrt(SLOW), jump: 30 * SLOW, climb: 52 * SLOW, gravity: 30 };

export interface Drive {
  /** 想往哪走（世界座標，長度 0–1） */
  x: number;
  z: number;
  boost: boolean;
  /** 按著跳：離地後繼續往上推 */
  lift: boolean;
}
export interface Foot {
  x: number;
  y: number;
  z: number;
  /** 腳底貼著的地面法線 */
  n: [number, number, number];
  /** 正在抬腳：走了幾成；踩著地是 -1 */
  t: number;
  T: number;
  from: [number, number, number];
}
export interface Tread {
  /** 踩下一步：哪隻腳、多用力 */
  step?(side: number, f: Foot, k: number): void;
  land?(v: number): void;
  jump?(): void;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v),
  ease = (t: number) => t * t * (3 - 2 * t);

export class Strider {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  yaw = 0;
  /** 骨盆離腳底平面多高，以及它的速度（落地時往下沉再彈回來） */
  hip = STAND;
  hv = 0;
  air = true;
  /** 噴射滑行佔幾成 */
  skate = 0;
  /** 身體前傾與側傾（弧度） */
  pitch = 0;
  roll = 0;
  /** 走到一步的哪裡（0–1 是左右各一步） */
  phase = 0;
  /** 推進器出力 0–1 */
  thrust = 0;
  turn = 0;
  feet: Foot[] = [0, 1].map(() => ({ x: 0, y: 0, z: 0, n: [0, 1, 0], t: -1, T: 0.4, from: [0, 0, 0] }));
  constructor(
    readonly foot: Footing,
    readonly on: Tread = {},
  ) {}
  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  /** 擺到某一點，離地 up 公尺 */
  put(x: number, z: number, yaw: number, up = 0) {
    Object.assign(this, { x, z, yaw, vx: 0, vy: 0, vz: 0, hip: STAND, hv: 0, phase: 0, air: up > 0, skate: 0 });
    this.y = this.foot.at(x, z) + up;
    for (const i of [0, 1]) {
      const f = this.feet[i],
        [a, b] = this.rest(i);
      Object.assign(f, { x: a, z: b, y: up ? this.y : this.foot.at(a, b), t: -1, n: [0, 1, 0] });
    }
  }
  /** 這隻腳站著時該在哪（s 秒後的位置） */
  rest(i: number, s = 0): [number, number] {
    const k = (i ? 1 : -1) * LEG.hip * 1.35,
      c = Math.cos(this.yaw),
      n = Math.sin(this.yaw);
    return [this.x + c * k + this.vx * s, this.z - n * k + this.vz * s];
  }
  hop() {
    if (this.air) return false;
    this.vy = PACE.jump;
    this.air = true;
    this.on.jump?.();
    return true;
  }
  step(dt: number, d: Drive) {
    if (dt <= 0) return;
    const want = Math.min(1, Math.hypot(d.x, d.z)),
      go = (r: number) => 1 - Math.exp(-dt * r),
      G = this.foot;
    // 往哪個方向：沒推方向時噴射是往前
    let tx = d.x,
      tz = d.z;
    if (d.boost && want < 0.1) {
      tx = -Math.sin(this.yaw);
      tz = -Math.cos(this.yaw);
    }
    const top = d.boost ? PACE.boost / Math.max(1, want < 0.1 ? 1 : want) : PACE.run,
      e = G.normal(this.x, this.z, 6 * BIG),
      grip = this.air ? (d.boost ? 1.6 : 0.9) : d.boost ? 1.9 : want > 0.05 ? 3.6 : 5.5,
      px = this.vx,
      pz = this.vz;
    // 上坡慢一點，下坡快一點；太陡就爬不上去，往下滑
    const uphill = -(tx * e[0] + tz * e[2]),
      slope = this.air ? 1 : clamp(1 - uphill * (d.boost ? 0.35 : 0.75), 0.12, 1.15);
    this.vx += (tx * top * slope - this.vx) * go(grip);
    this.vz += (tz * top * slope - this.vz) * go(grip);
    if (!this.air && e[1] < 0.62) {
      const k = (0.62 - e[1]) * 160 * dt;
      this.vx += e[0] * k;
      this.vz += e[2] * k;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.skate += ((d.boost && !this.air ? 1 : 0) - this.skate) * go(d.boost ? 9 : 5);

    const g = G.at(this.x, this.z);
    // 垂直
    const push = d.lift && this.air ? 1 : 0;
    this.thrust += (Math.max(push, d.boost ? 0.8 : 0) - this.thrust) * go(8);
    if (this.air) {
      const a = push ? (PACE.climb - this.vy) * 1.7 : -PACE.gravity * (d.boost ? 0.45 : 1);
      this.vy = Math.max(this.vy + a * dt, -260);
      this.y += this.vy * dt;
      if (this.y <= g && this.vy <= 0) {
        const v = -this.vy;
        this.y = g;
        this.air = false;
        this.vy = 0;
        this.hv -= Math.min(24 * SLOW, v * 0.42);
        for (const i of [0, 1]) {
          const f = this.feet[i],
            [a, b] = this.rest(i);
          Object.assign(f, { x: a, z: b, y: G.at(a, b), t: -1, n: G.normal(a, b) });
        }
        this.on.land?.(v);
      }
    } else {
      // 衝過坡頂，地面掉得比重力快：騰空
      const v = (g - this.y) / dt;
      if (this.vy - v > PACE.gravity * dt * 3 + 7 && this.speed > 40) {
        this.air = true;
        this.vy = clamp(this.vy, -20, 40);
      } else {
        this.y = g;
        this.vy += (v - this.vy) * go(20);
      }
    }

    // 轉身：跟著移動的方向
    const s = this.speed;
    if (want > 0.05 || s > 6) {
      const to = want > 0.05 ? Math.atan2(-tx, -tz) : Math.atan2(-this.vx, -this.vz);
      let a = (to - this.yaw) % (Math.PI * 2);
      if (a > Math.PI) a -= Math.PI * 2;
      if (a < -Math.PI) a += Math.PI * 2;
      const r = clamp(a * 6, -3.6 / SLOW, 3.6 / SLOW);
      this.turn += (r - this.turn) * go(12);
    } else this.turn *= Math.exp(-dt * 10);
    this.yaw += this.turn * dt;
    // 加速往前傾、煞車往後仰，轉彎往內側倒
    const ax = (this.vx - px) / dt,
      az = (this.vz - pz) / dt,
      c = Math.cos(this.yaw),
      n = Math.sin(this.yaw),
      fwd = -(ax * n + az * c),
      side = ax * c - az * n,
      f0 = -(this.vx * n + this.vz * c);
    this.pitch += (clamp(-fwd * 0.0035 - f0 * (d.boost ? 0.0021 : 0.004), -0.5, 0.42) - this.pitch) * go(6);
    this.roll += (clamp(-side * 0.0035, -0.4, 0.4) - this.roll) * go(6);
    this.walk(dt, s);

    // 骨盆：搆得到兩隻腳的高度，用彈簧追
    let low = 0;
    if (!this.air) {
      const F = this.feet.map(f => f.y - this.y).sort((a, b) => a - b);
      low = clamp(F[0], -5 * BIG, 0) * 0.85 + clamp(F[1], 0, 5 * BIG) * 0.25;
    }
    const bob =
        this.air || s < 1 ? 0 : Math.cos(this.phase * Math.PI * 4) * Math.min(0.5, s * 0.02) * BIG * (1 - this.skate),
      goal = STAND + low - this.skate * 2.1 * BIG - clamp(s / PACE.run, 0, 1) * 0.35 * BIG * (1 - this.skate) + bob,
      w = 15 / SLOW;
    for (let left = dt; left > 0; left -= 1 / 120) {
      const q = Math.min(left, 1 / 120);
      this.hv += ((goal - this.hip) * w * w - this.hv * 2 * w * 0.62) * q;
      this.hip += this.hv * q;
    }
    this.hip = clamp(this.hip, STAND * 0.52, STAND * 1.02);
  }
  private walk(dt: number, s: number) {
    const G = this.foot,
      F = this.feet;
    if (this.air || this.skate > 0.35) {
      // 騰空時垂在身體下面；滑行時一前一後貼著地
      const k = 1 - Math.exp(-dt * (this.air ? 9 : 16));
      for (const i of [0, 1]) {
        const f = F[i],
          [a, b] = this.rest(i),
          q = (this.air ? (i ? 1.1 : -1.6) : i ? 2.6 : -2.2) * BIG,
          x = a - Math.sin(this.yaw) * -q,
          z = b - Math.cos(this.yaw) * -q,
          y = this.air ? Math.max(this.y + (i ? 0.4 : 1.8) * BIG, G.at(x, z)) : G.at(x, z),
          l = Math.hypot(x - f.x, z - f.z) > 30 * BIG;
        f.x = l ? x : x + (f.x + this.vx * dt - x) * (1 - k);
        f.z = l ? z : z + (f.z + this.vz * dt - z) * (1 - k);
        f.y = this.air ? f.y + (y - f.y) * (l ? 1 : k) + this.vy * dt * (1 - k) : G.at(f.x, f.z);
        f.n = this.air ? [0, 1, 0] : G.normal(f.x, f.z);
        f.t = -1;
      }
      return;
    }
    const run = clamp(s / PACE.run, 0, 1),
      len = (5 + 12 * run) * BIG, // 一步多長
      stance = 0.62 - 0.2 * run; // 一輪裡踩著地的比例
    if (s > 1.2) this.phase = (this.phase + (dt * s) / (2 * len)) % 1;
    for (const i of [0, 1]) {
      const f = F[i],
        ph = (this.phase + i * 0.5) % 1,
        [rx, rz] = this.rest(i),
        off = Math.hypot(f.x - rx, f.z - rz);
      if (f.t < 0) {
        const other = F[1 - i].t >= 0,
          lift = s > 1.2 ? ph >= stance || off > len * 0.95 : !other && off > 1.3 * BIG;
        if (lift) {
          f.t = 0;
          f.T = s > 1.2 ? clamp(((1 - stance) * 2 * len) / s, 0.2 * SLOW, 0.55 * SLOW) : 0.42 * SLOW;
          f.from = [f.x, f.y, f.z];
        }
      }
      if (f.t < 0) continue;
      f.t += dt / f.T;
      // 落點：腳放下時身體會在哪，再往前半個踩地的距離
      const left = Math.max(0, 1 - f.t) * f.T,
        [x, z] = this.rest(i, left + (s > 1.2 ? (stance * len) / Math.max(s, 4) : 0)),
        u = ease(clamp(f.t, 0, 1)),
        gy = G.at(x, z);
      f.x = f.from[0] + (x - f.from[0]) * u;
      f.z = f.from[2] + (z - f.from[2]) * u;
      const up = (1.3 + 2.6 * run) * BIG * Math.sin(Math.PI * clamp(f.t, 0, 1));
      f.y = Math.max(f.from[1] + (gy - f.from[1]) * u + up, G.at(f.x, f.z) + up * 0.4);
      f.n = G.normal(x, z);
      if (f.t >= 1) {
        f.t = -1;
        f.y = G.at(f.x, f.z);
        f.n = G.normal(f.x, f.z);
        this.on.step?.(i ? 1 : -1, f, 0.35 + 0.65 * run);
      }
    }
  }
}
