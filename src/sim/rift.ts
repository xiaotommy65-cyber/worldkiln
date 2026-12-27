/* ───────────── 15 次元斬：用一條線決定打到誰 ─────────────
   按住：從準心拉出一條貫穿畫面的細線，時間變慢；放開：收刀，安靜一瞬，線上的東西才一起裂開。
   線其實是一片通過眼睛的平面，所以畫面上被線壓到的，不論遠近都在上面。拉線時完全沒有傷害，只在裂開那一刻結算一次。
   星球只裂看得到的那一面，一道筆直的裂谷，不會打穿也不會繞圈。機體留在原地不動。
   這裡只有規則；線、碎玻璃、機體動作在 src/js/rift.ts。 */
import { ARMS } from '../data/arms';
import { HITS } from '../data/hits';
import type { Foe } from './foes';
import { PI, clamp, lerp, sstep, type P3 } from './math';
import { none, Strike, sum, type Aim, type Range } from './range';
import { Vec3 } from './vec';

/** 一刀的平面，全是渲染座標：eye 眼睛、d 準心的方向、x 線的方向（和 d 垂直） */
export interface Plane {
  eye: Vec3;
  d: Vec3;
  x: Vec3;
}
/** 右、上兩個方向轉 a 弧度，就是線的方向 */
export const plane = (eye: P3, d: P3, up: P3, a: number): Plane => {
  const D = new Vec3().copy(d).normalize(),
    r = new Vec3().crossVectors(D, new Vec3().copy(up)).normalize(),
    u = new Vec3().crossVectors(r, D);
  return { eye: new Vec3().copy(eye), d: D, x: r.multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)) };
};
/** 蓄力幾秒是幾段（0–3） */
export const riftStage = (t: number) => clamp((t - ARMS.rift.tap) / ARMS.rift.stage, 0, 3);
/** 線往兩邊張開多少弧度：第一段就橫過畫面，後面是變深 */
export const riftSpan = (e: number) => lerp(ARMS.rift.span[0], ARMS.rift.span[1], sstep(0, 1, e));

/** 這架看起來多大（弧度）；衛星是一顆大球 */
const wide = (R: Range, o: Foe, l: number) =>
  Math.atan((o.c ? o.R! : ARMS.rift.foe.near * R.foes.a) / Math.max(l, 1e-6));
/** 被星球擋住了嗎 */
const hidden = (R: Range, eye: P3, v: Vec3, l: number) => {
  if (!R.port.planet) return false;
  const b = -(eye.x * v.x + eye.y * v.y + eye.z * v.z) / l; // v 是沒有正規化的方向
  return b > 0 && b < l && eye.x ** 2 + eye.y ** 2 + eye.z ** 2 - b * b < 0.98;
};
const _v = new Vec3(),
  _n = new Vec3();
/** 壓得多正：1 是正中央，剛好擦到是 0，沒壓到是 -1 */
function cross(R: Range, S: Plane, span: number, o: Foe) {
  if (o.hp <= 0 || !o.vis || o.st === 'gone' || o.st === 'tow' || !R.foes.prey(o)) return -1;
  _v.copy(o.c || o.w).sub(S.eye);
  const l = _v.length(),
    r = wide(R, o, l),
    off = Math.abs(Math.asin(clamp(_v.dot(_n.crossVectors(S.d, S.x)) / l, -1, 1)));
  if (off > r || Math.abs(Math.atan2(_v.dot(S.x), _v.dot(S.d))) > span + r || hidden(R, S.eye, _v, l)) return -1;
  return 1 - off / r;
}
/** 線上有誰。span 是線往兩邊各張開多少弧度 */
export const onLine = (R: Range, S: Plane, span: number): Foe[] => R.foes.list.filter(o => cross(R, S, span, o) >= 0);
/** 線上的太空石頭，由近到遠 */
const stones = (R: Range, S: Plane, span: number) =>
  R.foes.rocks
    .filter(o => R.foes.near(o, S.eye) < ARMS.rift.foe.rock && cross(R, S, span, o) >= 0)
    .sort((a, b) => R.foes.near(a, S.eye) - R.foes.near(b, S.eye));
/** 自動轉到能壓到最多敵人的角度。a 是現在的角度，差不多好的話就不換；一架都壓不到就回傳 null */
export function lean(R: Range, eye: P3, d: P3, up: P3, a: number, span: number): number | null {
  const S = plane(eye, d, up, 0),
    u = new Vec3().crossVectors(S.x, S.d),
    // 壓到越多越好；一樣多時挑壓得正的
    score = (q: number) => {
      const P = plane(eye, d, up, q);
      return R.foes.list.reduce((n, o) => {
        const k = o.D.moon ? -1 : cross(R, P, span, o);
        return k < 0 ? n : n + 1 + 0.6 * k;
      }, 0);
    },
    now = score(a);
  let best = a,
    top = now + 0.15,
    any = now > 0;
  for (const o of R.foes.list) {
    if (o.D.moon || o.hp <= 0 || !o.vis || o.st === 'gone' || o.st === 'tow' || !R.foes.prey(o)) continue;
    _v.copy(o.w).sub(S.eye);
    const x = _v.dot(S.x),
      y = _v.dot(u),
      z = _v.dot(S.d);
    // 太靠近準心的，怎麼轉都壓得到
    if (z <= 0 || Math.hypot(x, y) / z < 0.04) continue;
    let q = Math.atan2(y, x);
    if (q > PI / 2) q -= PI;
    else if (q < -PI / 2) q += PI;
    const n = score(q);
    if (n > top) {
      best = q;
      top = n;
      any = true;
    }
  }
  return any ? best : null;
}

export interface RiftShow {
  /** 裂開的那一刻：hit 是線上的敵人 */
  split?(o: Rift, hit: Foe[]): void;
  /** 裂谷往兩邊多裂了一格 */
  crack?(p: Vec3): void;
}
export class Rift extends Strike {
  /** wait 收刀後的安靜、open 裂谷往兩邊跑 */
  st: 'wait' | 'open' = 'wait';
  /** 這一段做到幾成 */
  x = 0;
  /** 收刀那一刻線上的人：之後飛開也躲不掉 */
  marks: Foe[];
  /** 線上的太空石頭：一起裂開，但不算敵人 */
  rocks: Foe[] = [];
  /** 裂谷（星球座標），從準心往兩邊；沒切到星球就是空的 */
  arms: [Vec3[], Vec3[]] = [[], []];
  /** 等多久才裂開 */
  readonly wait: number;
  readonly lv: number;
  readonly span: number;
  /** 眼睛與方向換到戰場座標：玩家移動時線跟著走 */
  private E: Vec3;
  private D: Vec3;
  private X: Vec3;
  private up = [0, 0];
  private sum = none();
  /** n 只用來對準星球上的那一點；e 是蓄了幾段 */
  constructor(
    R: Range,
    n: Aim | null,
    S: Plane,
    readonly e: number,
    private show: RiftShow = {},
  ) {
    super(R, n || new Vec3());
    const T = ARMS.rift;
    this.lv = Math.floor(e + 1e-6);
    this.span = riftSpan(e);
    this.wait = e > 0 ? T.wait : T.flick;
    this.marks = onLine(R, S, this.span);
    this.E = R.into(S.eye);
    this.D = R.into(new Vec3().copy(S.eye).add(S.d)).sub(this.E).normalize();
    this.X = R.into(new Vec3().copy(S.eye).add(S.x)).sub(this.E).normalize();
    // 瞄著衛星的時候不要順手把後面的星球也切了
    if (R.port.planet && !n?.foe?.D.moon) this.trace(S, n);
  }
  /** 平面現在在哪（渲染座標） */
  plane(): Plane {
    const { R } = this,
      eye = R.out(this.E),
      to = (v: Vec3) => R.out(new Vec3().copy(this.E).add(v)).sub(eye).normalize();
    return { eye, d: to(this.D), x: to(this.X) };
  }
  /** 平面和星球相交成一個圓；只取眼睛看得到的那一段 */
  private trace(S: Plane, n: Aim | null) {
    const { R } = this,
      N = new Vec3().crossVectors(S.d, S.x).normalize(),
      c = S.eye.dot(N);
    if (Math.abs(c) > 0.995) return;
    const C = N.clone().multiplyScalar(c),
      r = Math.sqrt(1 - c * c),
      A = S.eye.clone().sub(C),
      far = A.length();
    if (far <= r) return;
    A.divideScalar(far);
    const B = new Vec3().crossVectors(N, A),
      seen = Math.acos(r / far) * 0.98,
      at = (q: number) =>
        C.clone()
          .addScaledVector(A, r * Math.cos(q))
          .addScaledVector(B, r * Math.sin(q)),
      // 在畫面上離準心幾弧度
      off = (q: number) => {
        const v = at(q).sub(S.eye);
        return Math.atan2(v.dot(S.x), v.dot(S.d));
      };
    // 準心落在圓上的哪裡；瞄著天空時取最靠近準心的一端
    let q0 = 0;
    if (n && !n.foe) {
      const w = R.world(n);
      q0 = clamp(Math.atan2(w.dot(B), w.dot(A)), -seen, seen);
    } else {
      let near = 9;
      for (let i = -40; i <= 40; i++) {
        const q = (i / 40) * seen,
          o = Math.abs(off(q));
        if (o < near) {
          near = o;
          q0 = q;
        }
      }
      if (near > this.span) return;
    }
    const step = ARMS.rift.step / r,
      most = lerp(ARMS.rift.long[0], ARMS.rift.long[1], this.e / 3) * R.fine;
    for (const s of [0, 1])
      for (let i = s; i * ARMS.rift.step < most; i++) {
        const q = q0 + (s ? -1 : 1) * i * step;
        if (Math.abs(q) > seen || Math.abs(off(q)) > this.span) break;
        this.arms[s].push(R.local(at(q)));
      }
  }
  get ground() {
    return this.arms[0].length > 0;
  }
  step(dt: number) {
    const { R } = this,
      T = ARMS.rift;
    if (!R.free || (this.ground && !R.ok)) return this.end('off');
    this.t += dt;
    if (this.st === 'wait') {
      this.x = Math.min(1, this.t / this.wait);
      if (this.x < 1) return true;
      this.st = 'open';
      this.t = this.x = 0;
      this.split();
      if (this.ground && !R.ok) return this.end('off');
    }
    this.x = Math.min(1, this.t / T.open);
    this.carve();
    if (this.x < 1) return true;
    this.fell();
    this.erupt();
    return this.end('hit');
  }
  private split() {
    const { foes } = this.R;
    this.marks = [...new Set([...this.marks, ...onLine(this.R, this.plane(), this.span)])].filter(o => foes.live(o));
    this.rocks = stones(this.R, this.plane(), this.span);
    this.show.split?.(this, this.marks);
  }
  /** 線上的敵人先錯開、再一次全炸，才看得到是被切開的 */
  private fell() {
    const { foes } = this.R,
      T = ARMS.rift.foe;
    for (const o of [...this.marks, ...this.rocks])
      if (foes.live(o)) foes.hurt(o, this.e > 0 ? T.hurt + T.more * this.e : T.flick, true);
  }
  private carve() {
    const { R } = this,
      T = ARMS.rift,
      k = this.e / 3;
    for (const s of [0, 1]) {
      const L = this.arms[s],
        to = Math.ceil(this.x * L.length);
      for (; this.up[s] < to; this.up[s]++) {
        const i = this.up[s],
          p = L[i],
          thin = 1 - 0.7 * Math.pow(i / L.length, 3);
        sum(
          this.sum,
          R.cut(p, { r: lerp(T.r[0], T.r[1], k) * thin, depth: 0.95, heat: 0.12, jag: 0.35, dark: 2.2 }, T.step),
        );
        this.show.crack?.(p);
      }
    }
  }
  /** 裂到底之後結算，裂谷沿線再炸開幾處 */
  private erupt() {
    const { R } = this,
      T = ARMS.rift;
    if (!this.ground) return;
    R.harm(this.sum, lerp(T.base[0], T.base[1], this.e / 3), R.port.iced(this.arms[0][0]));
    for (let i = 0; i < this.lv * 2 + 1 && R.ok; i++) {
      const L = this.arms[i % 2],
        p = L[Math.floor((i / (this.lv * 2 + 1)) * L.length * 0.92)];
      if (p) R.port.later(0.05 + i * 0.06, () => R.by(this.arm, () => R.ok && R.impact(p, HITS.rift)));
    }
  }
}
