/* ───────────── 把星球、敵人、機體的現況接給靶場 ───────────── */
import { emit } from './bus';
import * as Sim from '../sim/index';
import { HITS } from '../data/hits';
import { TUNE, V3 } from './core';
import { game } from './state';
import { camera } from './render';
import { scars, surf, world } from './planet';
import { _q, burst, fx, wells } from './fx';
import { swarm } from './swarm';
import { vfx } from './vfx';
import { damage } from './damage';
import { rig, univ } from './universe';
import { port, range, shrink } from './range';
import { ship } from './ship';
import { jet } from './weapons';
import { foes } from './foes';
import { react } from './react';
import { sfx } from './sound';

// 夠大的命中才加上大量碎屑，連發的小武器不加
const big = (w: any, o: any) =>
  o?.sparks >= 90 && swarm.hit(w, o.sparks, o.v ?? 1, o.s ?? 1, o.col ?? [2.4, 1.3, 0.45]);

/** 特效工廠的爆炸雲：看坑多大選大小、看火花的顏色選冷熱。長槍有自己的配方，光刃沒有爆炸 */
const cloud = (n: any, h: Parameters<(typeof live)['hit']>[2]) => {
  const r = h.st.r,
    f = h.fx as any;
  if (!f?.fire || r < 0.03 || h === HITS.lance || h === HITS.stab) return false;
  if (h === HITS.antimatter) return true; // 自己的配方在 weapons.ts
  // 同時疊太多片會白成一整塊，也最花時間，所以早一點停手，改由粒子接
  const small = r < 0.055;
  if (!vfx.ready || !vfx.room(small ? 20 : 14)) return false;
  const c = f.col;
  vfx.ground(
    small ? 'hitSmall' : c && c[2] > c[0] ? 'hitCold' : 'hitFire',
    n,
    small ? r * 6 : Math.min(1.5, 0.25 + r * 4.4),
  );
  return true;
};
/** 打在地面的那一下，只有畫面 */
export const strike: (typeof live)['hit'] = (n, w, h, axis) => {
  const f = shrink.fx(h.fx);
  h.waves!.forEach(o => fx.wave(n, shrink.wave(o)));
  fx.light(n, shrink.light(h.light));
  // 有了雲，火團與煙的粒子只留少許點綴
  burst(w, cloud(n, h) ? { ...f, axis, fire: f.fire * 0.35, smoke: (f.smoke || 0) * 0.3 } : ({ ...f, axis } as any));
  big(w, f);
  fx.punch(...(h.punch as [any, any, any]));
};
const live: ConstructorParameters<typeof Sim.Range>[0] = {
  get foes() {
    return foes;
  },
  get ok() {
    // 星際空間、炸掉的星球旁邊：飛行中一樣能開火，只是沒有地面可以打
    return game.mode === 'play' || (['void', 'dead'].includes(game.mode) && rig.mode === 'flight');
  },
  get free() {
    return range.ok && rig.mode !== 'warp';
  },
  get home() {
    return game.mode === 'play' ? univ.focus : game.mode;
  },
  get planet() {
    return !!univ.focus && game.mode !== 'void' && game.mode !== 'dead';
  },
  get flying() {
    return rig.mode === 'flight';
  },
  get eye() {
    return camera.position;
  },
  get look() {
    return camera.quaternion;
  },
  get size() {
    return TUNE.crater as any;
  },
  get girth() {
    return univ.focus ? Sim.girth(univ.focus) : 1;
  },
  gunner: {
    bow: () => ship.bow(),
    pod: (s, k) => ship.pod(s, k),
    hand: () => ship.on(ship.m > 0.5 ? 29 : 0, 0, 0, 0),
    get at() {
      return ship.g.position;
    },
    get q() {
      return ship.g.quaternion;
    },
    get s() {
      return ship.g.scale.x;
    },
    get rs() {
      return ship.rs;
    },
  },
  wells,
  turn: () => world.getWorldQuaternion(_q),
  stamp: (n, o) => scars.stamp(n, o),
  blast: (n, o, done) => scars.blast(n, o, done),
  damage,
  bore: (n, r) => surf.bore(new V3().copy(n as V3), r),
  freeze: (n, r) => surf.freeze(new V3().copy(n as V3), r),
  iced: n => surf.iced(n),
  scar: n => scars.scarAt(n)[0],
  emit,
  later: (t, f) => react.at(t, f),
  dig: (n, o, base) => react.dig(n, o, base),
  hit(n, w, h, axis) {
    emit('planet.hit', { n, w, h });
    strike(n, w, h, axis);
  },
  shatter(n, w, h) {
    const k = range.fine;
    burst(w, { sparks: 60, debris: 16, smoke: 6, v: 1.2 * k, s: k, col: [0.7, 1.6, 2.4] });
    big(w, { sparks: 110, v: 1.2 * k, s: k, col: [0.7, 1.6, 2.4] });
    fx.wave(n, shrink.wave({ d: 0.9, max: h.st.r * 5, w: 0.02, c: [0.5, 1.6, 2.4] }));
  },
  through(n, o, c) {
    jet(o, 2.6, 1.3, c);
    jet(n, 1.3, 0.7, c);
    sfx.play('asteroid', { gain: 1.1, rate: 1.15, prio: true });
  },
};
// getter 要原樣搬過去，不能用 Object.assign（那會當場取值）
Object.defineProperties(port, Object.getOwnPropertyDescriptors(live));
