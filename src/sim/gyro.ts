/* ───────────── 陀螺儀微調 ─────────────
   手機轉多少，視角就跟著轉一點。只看「和上一刻比轉了多少」，而且用手機自己的軸來量，
   所以站著、躺著、仰角 90° 都一樣，不會有歐拉角翻面的問題。
   - rate()：主要來源，瀏覽器給的角速度（度／秒）；pose()：沒有角速度的裝置，改由姿態算成四元數再取差。
   - 防抖：停著時要轉超過 1.2° 才開始動；動起來之後一比一，直到手停穩才重新上鎖。
     判斷停不停看的是一小段時間的淨位移，手的細抖會互相抵消。
   - 歸零：退回陀螺儀轉掉的份量，回到拇指上次擺的方向。拇指一拖就是新的基準。 */
import { PI, clamp } from './math';
import { Quat } from './vec';

const RAD = PI / 180;
export const GYRO = {
  /** 防抖範圍（度） */
  dead: 1.2,
  /** 手機轉 1 度，視角轉幾度 */
  gain: 1.4,
};
const HOLD = 1, // 停著時，累積的位移幾秒淡掉：感測器慢慢飄移就衝不破防抖
  WIN = 0.25, // 看多長一段的淨位移（秒）
  CALM = 0.25 * RAD, // 淨位移小於這樣算停住
  REST = 0.3, // 停住多久重新上鎖
  EASE = 0.08; // 解鎖後多久跟到一比一，才不會頓一下

export class Gyro {
  /** 停著（防抖鎖住） */
  rest = true;
  dead = 1;
  private a = [0, 0]; // 停著時離基準多遠
  private w = [0, 0]; // 最近一小段的淨位移
  private p = [0, 0]; // 還沒交出去的角度：右、下為正
  private off = [0, 0]; // 從基準算起，陀螺儀一共轉掉多少
  private bias = [0, 0, 0]; // 感測器的零點誤差（度／秒）
  private calm = 0;
  private run = 0;
  private idle = 0;
  private back = false;
  private last: Quat | null = null;

  /** 角速度：繞手機的右、上、朝臉三軸，度／秒。angle 是螢幕轉了幾度（直拿 0、橫拿 90 或 270） */
  rate(x: number, y: number, z: number, dt: number, angle = 0) {
    const v = [x, y, z],
      b = this.bias;
    if (this.rest && Math.hypot(x, y, z) < 4)
      for (let i = 0; i < 3; i++) b[i] = clamp(b[i] + ((v[i] - b[i]) * dt) / 3, -0.6, 0.6);
    const k = dt * RAD;
    this.turn((x - b[0]) * k, (y - b[1]) * k, dt, angle);
  }
  /** 姿態（deviceorientation 的三個角，度）：換成四元數，取和上一刻的差 */
  pose(alpha: number, beta: number, gamma: number, dt: number, angle = 0) {
    const h = RAD / 2,
      q = new Quat()
        .set(0, 0, Math.sin(alpha * h), Math.cos(alpha * h))
        .multiply({ x: Math.sin(beta * h), y: 0, z: 0, w: Math.cos(beta * h) })
        .multiply({ x: 0, y: Math.sin(gamma * h), z: 0, w: Math.cos(gamma * h) }),
      d = this.last?.invert().multiply(q);
    this.last = q;
    if (!d) return;
    const s = d.w < 0 ? -1 : 1,
      n = Math.hypot(d.x, d.y, d.z),
      k = n > 1e-9 ? (2 * s * Math.atan2(n, Math.abs(d.w))) / n : 2 * s;
    this.turn(d.x * k, d.y * k, dt, angle);
  }
  private turn(dx: number, dy: number, dt: number, angle: number) {
    if (dt <= 0) return;
    const c = Math.cos(angle * RAD),
      s = Math.sin(angle * RAD),
      up = dx * c - dy * s, // 繞螢幕的橫軸：正的是抬頭
      left = dx * s + dy * c, // 繞螢幕的直軸：正的是往左
      { a, w } = this,
      f = Math.exp(-dt / WIN);
    if ((this.idle += dt) > 0.3) this.base(); // 沒有人在用（躍遷、選單）：那段時間的轉動不算
    w[0] = w[0] * f - left;
    w[1] = w[1] * f - up;
    if (this.rest) {
      const g = Math.exp(-dt / HOLD);
      a[0] = a[0] * g - left;
      a[1] = a[1] * g - up;
      if (Math.hypot(a[0], a[1]) <= GYRO.dead * this.dead * RAD) return;
      this.rest = false;
      this.run = this.calm = 0;
    }
    this.run += dt;
    const k = Math.min(1, this.run / EASE);
    this.p[0] -= left * k;
    this.p[1] -= up * k;
    this.calm = Math.hypot(w[0], w[1]) < CALM ? this.calm + dt : 0;
    if (this.calm > REST) this.lock();
  }
  private lock() {
    this.rest = true;
    this.a[0] = this.a[1] = 0;
  }
  /** 這一幀視角要轉多少（弧度，右與下為正）。k：手機轉 1 度，這裡轉幾度 */
  take(k: number, dt: number): [number, number] {
    const { p, off } = this;
    this.idle = 0;
    let x = p[0] * k,
      y = p[1] * k;
    p[0] = p[1] = 0;
    off[0] = Math.atan2(Math.sin(off[0] + x), Math.cos(off[0] + x));
    off[1] += y;
    if (this.back) {
      const r = 1 - Math.exp(-dt * 11);
      x -= off[0] * r;
      y -= off[1] * r;
      off[0] *= 1 - r;
      off[1] *= 1 - r;
      if (Math.hypot(off[0], off[1]) < 1e-3) this.back = false;
    }
    return [x, y];
  }
  /** 拇指剛擺過視角：現在的方向是新的基準。陀螺儀還沒交出去的照算，兩者可以同時用 */
  mark() {
    this.off[0] = this.off[1] = 0;
    this.back = false;
  }
  /** 換了鏡頭或中斷過：沒交出去的也丟掉 */
  base() {
    this.p[0] = this.p[1] = 0;
    this.mark();
  }
  /** 歸零：現在的拿法是新的中心，視角退回基準 */
  zero() {
    this.p[0] = this.p[1] = this.w[0] = this.w[1] = 0;
    this.lock();
    this.back = true;
  }
  /** 重新開始聽感測器 */
  reset() {
    this.base();
    this.lock();
    this.last = null;
    this.bias = [0, 0, 0];
  }
}
