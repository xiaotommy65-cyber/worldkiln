/* ───────────── 攝影無人機的運鏡 ─────────────
   焦段換視角、希區考克變焦、一路退到銀河外的距離曲線。只有計算，不碰畫面。 */
import { LENSES, SHOTS } from '../data/shots';
import { clamp, lerp, PI, sstep } from './math';

const LO = LENSES[0],
  HI = LENSES[LENSES.length - 1];
/** 焦段 → 垂直視角（度）。短邊固定是底片的 24 毫米，所以直拿手機等於把相機轉直 */
export const lensFov = (mm: number, aspect: number) => (Math.atan(12 / mm / Math.min(1, aspect)) * 360) / PI;
/** 滑桿 0～1 ↔ 焦段：用對數，每一格的變化看起來一樣多 */
export const lensAt = (v: number) => LO * Math.pow(HI / LO, clamp(v, 0, 1));
export const lensPos = (mm: number) => Math.log(clamp(mm, LO, HI) / LO) / Math.log(HI / LO);
const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

/** 希區考克變焦：距離跟著焦段等比改變，主角在畫面上的大小就不變。現在偏廣角就推向長焦，反之亦然 */
export class DollyZoom {
  t = 0;
  to: number;
  constructor(
    public f0: number,
    public d0: number,
  ) {
    this.to = f0 < Math.sqrt(LO * HI) ? HI : LO;
  }
  step(dt: number) {
    this.t = Math.min(SHOTS.dolly.time, this.t + dt);
    const f = this.f0 * Math.pow(this.to / this.f0, smooth(this.t / SHOTS.dolly.time));
    return { f, d: (this.d0 * f) / this.f0, done: this.t >= SHOTS.dolly.time };
  }
}

/** 通過每個點、不會倒退也不會急轉的曲線；頭尾速度是 0。x 由小到大 */
function track(P: [number, number][], x: number) {
  const s = P.slice(1).map((p, i) => (p[1] - P[i][1]) / (p[0] - P[i][0])),
    m = P.map((_, i) => (i && i < s.length ? (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i] || 1) : 0));
  let i = 0;
  while (i < P.length - 2 && x > P[i + 1][0]) i++;
  const h = P[i + 1][0] - P[i][0],
    u = clamp((x - P[i][0]) / h, 0, 1),
    v = u * u * (3 - 2 * u);
  return lerp(P[i][1], P[i + 1][1], v) + u * (1 - u) * h * (m[i] * (1 - u) - m[i + 1] * u);
}

/** 一路往後退：距離照對數走，在星球、恆星系、銀河三處放慢，中間空無一物的地方快速帶過。
    out 是方向從「正後方」轉到「銀河上方」的比例，aim 是視線依序移到星球、恆星、銀河中心的比例 */
export class PullOut {
  t = 0;
  /** d0、d1：起點與終點離機體多遠；R：眼前星球的半徑；sys：恆星系的大小；ly：一光年。單位相同 */
  constructor(
    public f0: number,
    public d0: number,
    public d1: number,
    public R: number,
    public sys: number,
    public ly: number,
  ) {
    const L = Math.log10;
    this.path = [
      [0, L(d0)],
      [0.24, L(Math.max(d0 * 2, R * 14))],
      [0.4, L(sys * 0.12)],
      [0.55, L(sys * 1.6)],
      [0.72, L(ly * 90)],
      [1, L(d1)],
    ];
  }
  path: [number, number][];
  step(dt: number) {
    const { time, lens } = SHOTS.pull;
    this.t = Math.min(time, this.t + dt);
    const x = this.t / time,
      l = track(this.path, x),
      d = Math.pow(10, l),
      at = (a: number, b: number) => sstep(Math.log10(a), Math.log10(b), l);
    return {
      d,
      f: lerp(this.f0, lens, sstep(0, 0.3, x)),
      out: at(this.R * 20, this.sys * 4),
      aim: [at(this.d0 * 1.5, this.R * 12), at(this.R * 60, this.sys * 0.1), at(this.ly * 100, this.ly * 3e4)],
      done: this.t >= time,
    };
  }
}
