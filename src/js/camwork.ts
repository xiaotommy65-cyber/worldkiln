/* ───────────── 鏡頭的演出 ─────────────
   武器以外的運鏡都在這裡：停好後緩緩推近、久沒操作時慢慢繞、毀滅後把主角讓到字的旁邊、躍遷時機體往前竄。
   操作與瞄準照舊由 orbit、flight 決定，這裡只在上面加一點，玩家一動手就讓開。減弱動態時只留下毀滅後的構圖。
   武器出手時的鏡頭不在這裡。 */
import * as THREE from './three';
import { CALM, V3, clamp, sstep } from './core';
import { game } from './state';
import { camera } from './render';
import { rig } from './universe';
import { cockpit } from './cockpit';
import { flight } from './flight';
import { foes } from './foes';
import { input } from './input';
import { entities } from './range';
import { LOW, TALL, ui } from './ui';
import { pace } from './loop';

const REST = 14, // 幾秒沒操作才開始繞
  SLOW = 0.011, // 每秒繞幾弧度：看得出在動，又不會覺得被帶走
  FAR = 0.12, // 停好那一刻多退幾成，再慢慢推近
  WAIT = 1.7; // 毀滅後第幾秒開始讓位：先讓人看完爆炸
const E = new THREE.Euler(0, 0, 0, 'YXZ'),
  Q4 = new THREE.Quaternion();

export const camwork = {
  far: 1,
  idle: 0,
  act: 0,
  was: new V3(),
  /** 毀滅後讓位做到幾成 */
  aside: 0,
  /** 目前畫面平移了多少（畫面寬、高的幾成），正的是往右、往上 */
  x: 0,
  y: 0,
  /** 躍遷抵達時停在平常距離的幾倍 */
  gap: () => (CALM ? 1 : 1 + FAR),
  /** 入軌完成。nice：躍遷抵達，從稍遠處推近 */
  settle(nice: boolean) {
    this.far = nice ? this.gap() : 1;
    this.idle = 0;
  },
  /** 環繞時每幀一次，o 是鏡頭位置（星球半徑為單位） */
  orbit(o: V3, rd: number) {
    if (this.far > 1.0005) {
      // 用倍率慢慢收，玩家同時縮放也不會打架
      const f = 1 + (this.far - 1) * Math.exp(-rd * 1.15);
      o.multiplyScalar(f / this.far);
      this.far = f;
    } else this.far = 1;
    const busy =
      CALM ||
      input.down ||
      entities.length ||
      foes.busy ||
      cockpit.on ||
      flight.mv.lengthSq() > 0 ||
      pace.act !== this.act ||
      Object.values(input.keys).some(Boolean);
    this.act = pace.act;
    this.idle = busy ? 0 : this.idle + rd;
    const k = sstep(REST, REST + 5, this.idle);
    if (k) o.applyAxisAngle(camera.up, SLOW * k * rd);
  },
  /** 毀滅後，星球殘骸讓到標題旁邊。每幀一次，回傳畫面要不要重算 */
  frame(t: number, rd: number) {
    const on = game.mode === 'dead' && rig.mode === 'orbit' && t > WAIT ? 1 : 0;
    this.aside += (on - this.aside) * (1 - Math.exp(-rd * (CALM ? 30 : 1.8)));
    if (Math.abs(on - this.aside) < 0.001) this.aside = on;
    const k = this.aside * (1 - cockpit.k),
      x = TALL.matches ? 0 : k * (LOW.matches ? 0.17 : 0.13),
      y = TALL.matches ? k * 0.075 : 0;
    if (x === this.x && y === this.y) return false;
    this.x = x;
    this.y = y;
    return true;
  },
  /** 躍遷靠近目的地時，鏡頭看偏一點：星球從左上方迎面而來，不會被機體擋住，入軌時才轉到正中央。
      R 是星球半徑、d 是還有多遠 */
  approach(q: THREE.Quaternion, R: number, d: number) {
    if (CALM) return q;
    const k = sstep(0.004, 0.09, R / d),
      a = clamp((R / d) * 0.8, 0.03, 0.17) * k,
      s = TALL.matches ? 0.35 : 1;
    return q.multiply(Q4.setFromEuler(E.set(-a * (TALL.matches ? 0.8 : 0.5), -a * s, 0.1 * k * s)));
  },
  /** 躍遷時機體離鏡頭多遠：衝出去時往前竄、鏡頭再追上；煞車時靠過來 */
  surge() {
    const w = rig.mode === 'warp' && rig.w;
    if (!w || CALM) return 0;
    return w.half
      ? -0.16 * sstep(0.002, 0.05, w.p.R / (w.x + w.p.R))
      : 0.75 * sstep(0, 0.45, w.t) * (1 - sstep(0.55, 2, w.t));
  },
};
/** 畫面平移：直向手機本來就把星球往上讓（ui.lift），毀滅後再疊上 camwork 的量 */
export function reframe() {
  const w = innerWidth,
    h = innerHeight,
    x = -camwork.x * w,
    y = ui.lift + camwork.y * h;
  if (x || y) camera.setViewOffset(w, h, x, y, w, h);
  else {
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
}
