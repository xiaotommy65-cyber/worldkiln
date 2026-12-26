/* ───────────── 傷害結算 ───────────── */
import { emit } from './bus';
import * as Sim from '../sim/index';
import { TUNE } from './core';
import { game } from './state';
import { scars } from './planet';
import { burst, rocks, toLocal } from './fx';
import { foes } from './foes';
import { fort } from './fort';
import { react } from './react';
import { collapse } from './ruin';

export function damage(r: any, base = 0, iced = false, power = 1) {
  // r：stamp() 回傳的受損面積／深度／死亡人口；power：武器變異的倍率
  if (game.mode !== 'play') return;
  const o = Sim.settle(
    game,
    r,
    base,
    (power * TUNE.damage * foes.mult * Sim.temper(game.planet, r) * (fort.on ? 0.25 : 1)) / game.planet.tough,
    iced,
  );
  react.feel(o.lost, r);
  emit('planet.hurt', { lost: o.lost, killed: o.killed, left: game.integrity, deep: !!o.mass });
  if (o.broken) collapse();
}
// 碎石落地：再砸一個小坑
rocks.fell = (p, s) => {
  const n = toLocal(p);
  damage(scars.stamp(n, { r: 0.008 + s * 0.7, depth: 0.18, heat: 0.9, dark: 1.5, drop: true }), 0.004);
  const w = p.clone().normalize();
  burst(w, { sparks: 3, smoke: 1, s: 0.5, v: 0.5 });
};
