/* 把一棟樓連根拔起：走到牆邊、扣住、扯起來、舉過頭、丟出去、砸碎。
   樓一開始就切成十幾到幾十塊，拿著的時候是一整塊一起動；砸碎時每一塊帶著自己那幾扇窗各飛各的。
   單位是公尺與秒，y 朝上。不碰畫面：怎麼畫在 src/js/uproot.ts。 */
import { hash2 } from './ground';
import type { Footing, Lots } from './ground';
import { BIG, SLOW } from './stride';

export type Vec = [number, number, number];
export type Quat = [number, number, number, number];
/** 抓得動的最高幾公尺；最多幾塊 */
export const LIFT = 62,
  PIECES = 128;
const G = 30,
  /** 舉在頭上時往旁邊倒多少 */
  ROLL = 1.2;

/** 一塊：屬於哪個部分（0 下半、1 上半、2 以上是屋頂的機房）、那部分的寬深與偏移、從哪到哪（以樓的底面中心為原點）、哪幾面是斷面 */
export interface Piece {
  kind: number;
  s: [number, number];
  o: [number, number];
  lo: Vec;
  hi: Vec;
  cut: number;
  p: Vec;
  q: Quat;
  v: Vec;
  w: Vec;
  idle: number;
}
export interface Lot {
  i: number;
  j: number;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

export const spin = (q: Quat, v: Vec): Vec => {
  const [x, y, z, w] = q,
    a = y * v[2] - z * v[1] + w * v[0],
    b = z * v[0] - x * v[2] + w * v[1],
    c = x * v[1] - y * v[0] + w * v[2];
  return [v[0] + 2 * (y * c - z * b), v[1] + 2 * (z * a - x * c), v[2] + 2 * (x * b - y * a)];
};
export const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** 繞著 w 的方向轉 |w| 弧度 */
export const twist = (w: Vec): Quat => {
  const a = Math.hypot(...w);
  if (a < 1e-6) return [0, 0, 0, 1];
  const s = Math.sin(a / 2) / a;
  return [w[0] * s, w[1] * s, w[2] * s, Math.cos(a / 2)];
};
const norm = (q: Quat): Quat => {
  const l = 1 / Math.hypot(...q);
  return [q[0] * l, q[1] * l, q[2] * l, q[3] * l];
};
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)),
  clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v),
  ease = (t: number) => t * t * (3 - 2 * t);

/** 把一棟樓切成塊。樓的形狀（退縮的上半截、屋頂的機房）和 ground-prop.vert 是同一條公式，換手時才不會變樣 */
export function carve(L: Lots, h: Lot): Piece[] {
  const { i, j, w: W, d: D, h: H } = h,
    s = L.lot[2],
    k = L.kind[3],
    r3 = hash2(i, j, s + 21),
    sh = hash2(i, j, s + 33),
    tier = r3[0] >= 0.42 && H >= 24,
    sp = tier ? 0.42 + 0.38 * r3[1] : 1,
    iw = 0.62 + 0.2 * sh[0],
    id = 0.62 + 0.2 * sh[1],
    ox = tier ? (sh[0] - 0.5) * 0.12 * k : 0,
    oz = tier ? (sh[1] - 0.5) * 0.12 * k : 0,
    out: Piece[] = [];
  let n = 0;
  const rnd = () => hash2(i * 31 + n++, j, 71)[0],
    split = (a: number, b: number, size: number) => {
      const m = Math.max(1, Math.round((b - a) / size)),
        c = [a];
      for (let q = 1; q < m; q++) c.push(a + ((b - a) * (q + (rnd() - 0.5) * 0.45)) / m);
      return [...c, b];
    },
    part = (kind: number, sx: number, sz: number, y0: number, y1: number, px: number, pz: number, size: number) => {
      const X = split(px - sx / 2, px + sx / 2, size),
        Y = split(y0, y1, size),
        Z = split(pz - sz / 2, pz + sz / 2, size);
      for (let c = 0; c < Y.length - 1; c++)
        for (let b = 0; b < Z.length - 1; b++)
          for (let a = 0; a < X.length - 1; a++) {
            if (out.length >= PIECES) return;
            const cut =
              (a ? 1 : 0) +
              (a < X.length - 2 ? 2 : 0) +
              (c || !kind ? 4 : 0) +
              (c < Y.length - 2 ? 8 : 0) +
              (b ? 16 : 0) +
              (b < Z.length - 2 ? 32 : 0);
            out.push({
              kind,
              s: [sx, sz],
              o: [px, pz],
              // 最底下那層連著四公尺深的地基一起拔出來
              lo: [X[a], c || kind ? Y[c] : -4, Z[b]],
              hi: [X[a + 1], Y[c + 1], Z[b + 1]],
              cut,
              p: [0, 0, 0],
              q: [0, 0, 0, 1],
              v: [0, 0, 0],
              w: [0, 0, 0],
              idle: 0,
            });
          }
    };
  part(0, W, D, 0, H * sp, 0, 0, 9);
  if (tier) part(1, W * iw, D * id, H * sp, H, ox, oz, 9);
  if (H >= 14)
    for (const a of [2, 3, 4]) {
      const e = hash2(i * 4 + a * 3, j * 4 + a * 3, 41),
        f = hash2(i * 4 + a * 3, j * 4 + a * 3, 45),
        mast = a > 3;
      if (mast && e[0] > 0.4) continue;
      const sx = mast ? 0.5 : 3 + 5 * e[0],
        sz = mast ? 0.5 : 3 + 4 * e[1],
        sy = mast ? 7 : 1.8 + 2.6 * e[1],
        bx = tier ? W * iw : W,
        bz = tier ? D * id : D;
      part(a, sx, sz, H, H + sy, ox + (f[0] - 0.5) * (bx - sx - 2), oz + (f[1] - 0.5) * (bz - sz - 2), 99);
    }
  return out;
}

export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
}
export interface Port {
  /** 扣住了：這棟從此歸我們畫 */
  take(h: Lot): void;
  /** 地基斷開的那一刻 */
  snap(): void;
  toss(): void;
  /** 飛行中的樓（中心、半徑、方向）撞到什麼；撞到就讓它倒，並回傳是哪一種 */
  strike(x: number, y: number, z: number, r: number, dir: number): 'house' | 'tower' | null;
  /** 砸碎 */
  burst(p: Vec, v: number): void;
  /** 一塊落地 */
  thud?(p: Piece, v: number): void;
}
export type Phase = 'none' | 'reach' | 'rip' | 'hold' | 'toss' | 'fly' | 'rest';
export const TIME = { strain: 0.5 * SLOW, lift: 0.95 * SLOW, wind: 0.3 * SLOW, throw: 0.55 * SLOW };

export class Uproot {
  st: Phase = 'none';
  t = 0;
  lot: Lot | null = null;
  list: Piece[] = [];
  /** 整棟的位置（底面中心）與朝向 */
  p: Vec = [0, 0, 0];
  q: Quat = [0, 0, 0, 1];
  v: Vec = [0, 0, 0];
  w: Vec = [0, 0, 0];
  private yaw0 = 0;
  private lean: [number, number] = [0, 0];
  private left = 0;
  private aim: [number, number] = [0, 0];
  constructor(
    readonly L: Lots,
    readonly foot: Footing,
    readonly on: Port,
  ) {}
  /** 手上正忙，不能再抓 */
  get busy() {
    return this.st === 'reach' || this.st === 'rip' || this.st === 'hold' || this.st === 'toss';
  }
  reach(h: Lot) {
    if (this.busy || this.st === 'fly') return false;
    this.lot = h;
    this.go('reach');
    return true;
  }
  /** 往 yaw、pit 的方向丟出去 */
  throw(yaw: number, pit: number) {
    if (this.st !== 'hold') return false;
    this.aim = [yaw, pit];
    this.go('toss');
    return true;
  }
  /** 放手（起飛、離開） */
  drop() {
    if (this.st === 'reach') return this.go('none');
    if (this.st === 'rip' || this.st === 'hold' || this.st === 'toss') {
      this.v = [0, 0, 0];
      this.w = [0.2, 0, 0.1];
      this.left = 0;
      this.go('fly');
    }
  }
  private go(s: Phase) {
    this.st = s;
    this.t = 0;
  }
  /** 離那面牆多遠 */
  gap(m: Body) {
    const h = this.lot!;
    return Math.max(Math.abs(m.x - h.x) - h.w / 2, Math.abs(m.z - h.z) - h.d / 2);
  }
  /** 這一刻機甲該怎麼動：沒意見就回傳 null；[往哪, 多快] */
  steer(m: Body): { x: number; z: number; face: number } | null {
    if (this.st === 'toss') return { x: 0, z: 0, face: this.aim[0] };
    if (this.st !== 'reach' && this.st !== 'rip') return null;
    const h = this.lot!,
      dx = h.x - m.x,
      dz = h.z - m.z,
      l = Math.hypot(dx, dz) || 1,
      g = this.gap(m) - 9 * BIG * 0.6,
      k = this.st === 'reach' && g > 0.5 ? clamp(g / (16 * BIG), 0.16, 1) : 0;
    return { x: (dx / l) * k, z: (dz / l) * k, face: Math.atan2(-dx, -dz) };
  }
  /** palm：兩手掌心的中點（世界座標），樓就擱在那上面 */
  step(dt: number, m: Body, palm: Vec) {
    if (this.st === 'none') return;
    this.t += dt;
    const h = this.lot!;
    if (this.st === 'reach') {
      const face = Math.atan2(m.x - h.x, m.z - h.z);
      if (this.gap(m) < 9 * BIG * 0.6 + 1.5 && Math.abs(wrap(face - m.yaw)) < 0.25) {
        this.list = carve(this.L, h);
        this.p = [h.x, h.y, h.z];
        this.q = [0, 0, 0, 1];
        this.yaw0 = m.yaw;
        this.lean = [0, 0];
        this.on.take(h);
        this.go('rip');
      } else if (this.t > 3.5) this.go('none');
      else return;
    }
    if (this.st === 'rip') {
      const a = this.t - TIME.strain,
        k = clamp(a / TIME.lift, 0, 1);
      if (a >= 0 && a - dt < 0) this.on.snap();
      if (a < 0) {
        // 還連著地基：越扯越晃
        const s = 0.35 * ease(this.t / TIME.strain);
        this.p = [h.x + Math.sin(this.t * 47) * s, h.y + s * 0.8, h.z + Math.sin(this.t * 39 + 1) * s];
        this.q = twist([Math.sin(this.t * 31) * s * 0.02, 0, Math.sin(this.t * 27 + 2) * s * 0.02]);
      } else {
        // 先往上離開地面，再橫過來收到頭頂
        const up = 1 - (1 - k) ** 2.2,
          back = ease(clamp((k - 0.2) / 0.8, 0, 1)),
          c = this.carry(m, palm, ROLL * back, Math.sin(k * Math.PI) * 0.16, back);
        this.p = [h.x, h.y + h.h / 2, h.z].map((v, i) => v + (c[i] - v) * (i === 1 ? up : back)) as Vec;
        this.hang();
      }
      if (k >= 1) this.go('hold');
    } else if (this.st === 'hold' || this.st === 'toss') {
      // 跟著掌心；跑起來往後倒一點、轉彎往外甩
      const go = 1 - Math.exp(-dt * 5),
        u = this.st === 'toss' ? this.t / TIME.throw : 0,
        back = this.st === 'toss' ? ease(clamp(this.t / TIME.wind, 0, 1)) : 0,
        fore = this.st === 'toss' ? ease(clamp((this.t - TIME.wind) / (TIME.throw - TIME.wind), 0, 1)) : 0,
        c = Math.cos(m.yaw),
        n = Math.sin(m.yaw);
      this.lean[0] += (clamp((m.vx * n + m.vz * c) * -0.0022, -0.16, 0.16) - this.lean[0]) * go;
      this.lean[1] += (clamp((m.vx * c - m.vz * n) * 0.0022, -0.16, 0.16) - this.lean[1]) * go;
      // 丟之前先轉成往後倒，像擲標槍一樣過頭甩出去：飛的時候只在前後方向翻，不會一出手就掃到兩旁
      this.p = this.carry(m, palm, (ROLL + this.lean[1]) * (1 - back), this.lean[0] + 1.1 * back - 1.5 * fore, 1);
      this.hang();
      if (u >= 1) {
        const [yaw, pit] = this.aim,
          e = clamp(pit + 0.3, 0.06, 0.95),
          V = 118 * Math.sqrt(SLOW);
        this.v = [
          -Math.sin(yaw) * Math.cos(e) * V + m.vx * 0.5,
          Math.sin(e) * V,
          -Math.cos(yaw) * Math.cos(e) * V + m.vz * 0.5,
        ];
        this.w = [-Math.cos(yaw) * 1.5, 0.35, Math.sin(yaw) * 1.5];
        this.left = 5;
        this.on.toss();
        this.go('fly');
      }
    } else if (this.st === 'fly') this.fly(dt);
    else if (this.st === 'rest') this.settle(dt);
    if (this.st !== 'rest') this.place();
  }
  /** 舉在頭上的樣子：往旁邊倒 roll、往後倒 pit。設好朝向，回傳整棟中心該在哪 */
  private carry(m: Body, palm: Vec, roll: number, pit: number, turn: number): Vec {
    const c = Math.cos(m.yaw),
      n = Math.sin(m.yaw),
      h = this.lot!;
    this.q = mul(
      mul(twist([c * pit, 0, -n * pit]), twist([-n * roll, 0, -c * roll])),
      twist([0, wrap(m.yaw - this.yaw0) * turn, 0]),
    );
    // 越橫躺，中心離手掌越近
    const up = spin(this.q, [0, 1, 0])[1],
      r = Math.min(h.h / 2, (h.w + h.d) / 4 / Math.max(0.25, Math.sqrt(1 - up * up)));
    return [palm[0], palm[1] + r, palm[2]];
  }
  /** p 現在是中心，換回底面 */
  private hang() {
    const a = spin(this.q, [0, this.lot!.h / 2, 0]);
    this.p = [this.p[0] - a[0], this.p[1] - a[1], this.p[2] - a[2]];
  }
  /** 整棟一起動：每一塊跟著算出來 */
  private place() {
    for (const b of this.list) {
      const c = spin(this.q, [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2]);
      b.p = [this.p[0] + c[0], this.p[1] + c[1], this.p[2] + c[2]];
      b.q = this.q;
    }
  }
  private fly(dt: number) {
    const h = this.lot!,
      r = Math.min(h.w, h.d) * 0.55;
    // 一步最多走半棟樓，才不會穿過去
    const n = Math.max(1, Math.ceil((Math.hypot(...this.v) * dt) / r));
    for (let i = 0; i < n; i++) {
      const s = dt / n;
      this.v[1] -= G * s;
      // 繞著中心轉，不是繞著底面
      const a = spin(this.q, [0, h.h / 2, 0]),
        c: Vec = [this.p[0] + a[0] + this.v[0] * s, this.p[1] + a[1] + this.v[1] * s, this.p[2] + a[2] + this.v[2] * s];
      this.q = norm(mul(twist([this.w[0] * s, this.w[1] * s, this.w[2] * s]), this.q));
      const b = spin(this.q, [0, h.h / 2, 0]);
      this.p = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
      // 兩端與中間都會碰到東西
      for (const e of [0, -0.8, 0.8]) {
        const x = c[0] + b[0] * e,
          y = c[1] + b[1] * e,
          z = c[2] + b[2] * e,
          hit = this.t < 0.12 ? null : this.on.strike(x, y - r * 0.6, z, r * 0.8, Math.atan2(this.v[0], this.v[2]));
        if (hit) {
          for (const k of [0, 1, 2]) this.v[k] *= 0.86;
          if (hit === 'tower' || --this.left < 0) return this.shatter(c);
        }
        if (y - r * 0.7 < this.foot.at(x, z)) return this.shatter(c);
      }
    }
  }
  private shatter(c: Vec) {
    this.place();
    const V = this.v,
      sp = Math.hypot(...V);
    this.list.forEach((b, i) => {
      const [r, s] = hash2(i, this.lot!.i, 17),
        [u, v] = hash2(i, this.lot!.j, 23),
        o: Vec = [b.p[0] - c[0], b.p[1] - c[1], b.p[2] - c[2]],
        k = 0.25 + 0.55 * r;
      b.v = [
        V[0] * k + o[0] * (0.5 + s) + (u - 0.5) * 14,
        Math.abs(V[1]) * 0.12 + Math.max(0, o[1]) * 0.5 + s * 16,
        V[2] * k + o[2] * (0.5 + s) + (v - 0.5) * 14,
      ];
      b.w = [(u - 0.5) * 7, (r - 0.5) * 5, (v - 0.5) * 7];
      b.idle = 0;
    });
    this.go('rest');
    this.on.burst(c, sp);
  }
  /** 散落的每一塊：彈一兩下就停住 */
  private settle(dt: number) {
    for (const b of this.list) {
      if (b.idle > 0.4) continue;
      const r = Math.min(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]) * 0.42;
      b.v[1] -= G * dt;
      for (const k of [0, 1, 2]) b.p[k] += b.v[k] * dt;
      b.q = norm(mul(twist([b.w[0] * dt, b.w[1] * dt, b.w[2] * dt]), b.q));
      const g = this.foot.at(b.p[0], b.p[2]) + r;
      if (b.p[1] < g) {
        const v = -b.v[1];
        b.p[1] = g;
        b.v[1] = v > 7 ? v * 0.24 : 0;
        const f = v > 7 ? 0.62 : Math.exp(-dt * 6);
        b.v[0] *= f;
        b.v[2] *= f;
        for (const k of [0, 1, 2]) b.w[k] *= f;
        if (v > 14) this.on.thud?.(b, v);
      }
      b.idle = Math.hypot(...b.v) < 1.2 ? b.idle + dt : 0;
    }
  }
}
