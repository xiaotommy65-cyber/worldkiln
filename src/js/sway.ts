/* ───────────── 鏡頭被打、被拉的感覺 ─────────────
   只動 shakeCam，不動真正的鏡頭，所以瞄準不會跑。每個方向一根彈簧：被踢一下、晃過頭一點、自己回正。
   亂晃（fx.shake）告訴你「很大力」，這裡告訴你「從哪邊來、往哪邊去」。減弱動態時全部不動。 */
import { CALM, TAU, TUNE, V3, clamp, sstep } from './core';
import { bus } from './bus';
import { spring, sprung } from './spring';
import { cockpit } from './cockpit';
import { ship } from './ship';
import { ARMS, entities } from './range';
import { camera } from './render';
import { flight } from './flight';
import { fx } from './fx';
import { input } from './input';
import { P, plasma } from './plasma';

const MOST = 0.05; // 最多歪幾弧度（約 3 度），怎麼連續被打都不會超過
export const sway = {
  /** 低頭、往左轉、往左倒、往後退 */
  pit: spring(3.4, 0.42),
  yaw: spring(3.4, 0.42),
  roll: spring(2.8, 0.4),
  back: spring(2.2, 0.55),
  /** 踢一下：x 右、y 上是鏡頭被推去的方向，roll 往左倒，back 往後退 */
  kick(x: number, y: number, roll = 0, back = 0) {
    if (CALM) return;
    this.yaw.v -= x;
    this.pit.v += y;
    this.roll.v += roll;
    this.back.v += back;
  },
  /** 每幀疊在 shakeCam 上 */
  apply(cam: any, rd: number) {
    const S = [this.pit, this.yaw, this.roll, this.back];
    for (const s of S) sprung(s, 0, rd);
    if (CALM || !S.some(s => s.x)) return;
    const k = TUNE.shake * (1 - 0.35 * cockpit.k),
      at = (s: { x: number }) => clamp(s.x * k, -MOST, MOST);
    cam.rotateX(at(this.pit));
    cam.rotateY(at(this.yaw));
    cam.rotateZ(at(this.roll));
    cam.translateZ(clamp(this.back.x * k, -0.2, 0.2) * Math.min(1, ship.rs));
  },
};
/** 衝刺的速度線：沿著衝的方向往後飛掠的細光。d 是鏡頭座標的方向 */
export function rush(x: number, y: number, z: number, k = 1) {
  if (CALM) return;
  const T = 0.42,
    n = input.touch ? 7 : 12,
    d = new V3(x, y, -z).normalize(),
    L = Array.from({ length: n }, (_, i) => ({
      a: ((i + Math.random()) / n) * TAU,
      r: 0.5 + Math.random() * 0.7,
      p: Math.random() * 0.45,
    })),
    D = new V3(),
    q = new V3();
  let t = 0;
  fx.pull = Math.max(fx.pull, 0.3 * k);
  entities.push((_: number, rd: number) => {
    if ((t += rd) > T) return false;
    const S = Math.max(0.05, ship.g.position.distanceTo(camera.position)),
      a = 0.4 * k * sstep(0, 0.05, t) * (1 - sstep(0.16, T, t));
    D.copy(d).applyQuaternion(camera.quaternion);
    const [u, w] = plasma.side(D).map(o => o.clone());
    for (const l of L) {
      const h = 3.2 - (t / T + l.p) * 5;
      q.copy(camera.position)
        .addScaledVector(u, Math.cos(l.a) * l.r * S)
        .addScaledVector(w, Math.sin(l.a) * l.r * S);
      plasma.strip(P.STAR, a, 0.1, 0.006 * S, (s, o) => o.copy(q).addScaledVector(D, (h + s * 1.5) * S), l.a);
    }
  });
}
bus.table({
  'ship.dash'({ kind }) {
    const v = flight.slipV;
    if (kind === 'dash') rush(0, 0, 1);
    else rush(v.x, v.y, v.z, kind === 'boost' ? 0.8 : 0.5);
  },
  // 左邊被打就往右甩
  'shield.hit': ({ side }) => sway.kick(-side * 0.42, 0.1, side * 0.3),
  'shield.down': () => sway.kick(0, 0.4, 0, 0.6),
  // 三刀各往揮刀的方向帶
  'blade.hit'({ step }) {
    const a = ARMS.blade.steps[step].a,
      k = [0.16, 0.18, 0.34][step];
    sway.kick(Math.cos(a) * k, Math.sin(a) * k, -Math.cos(a) * k * 0.5);
  },
  'blade.thrust': () => sway.kick(0, 0.12, 0, -0.9),
  // 長槍離手：先往後一頓；插進去引爆時往上抬
  'weapon.fire': ({ id }) => id === 'lance' && sway.kick(-0.08, 0.1, 0.1),
  'planet.hit': ({ h }) => h.punch && h.punch[0] >= 0.7 && sway.kick(0, 0.16 + 0.08 * h.punch[0]),
  // 衝刺往後一沉、往旁邊閃就往那邊倒；急煞點頭
  'ship.brake': ({ hard }) => sway.kick(0, hard ? -0.5 : -0.3, 0, -0.7),
});
