/* ───────────── 統計 ─────────────
   所有累計數字都在這裡加；成就由 store.tick() 看這些數字判定。 */
import { bus } from './bus';
import { PLANETS } from './core';
import { store } from './store';
import { univ } from './universe';

const add = (o: Record<string, number>, k: string | number) => (o[k] = (o[k] || 0) + 1);
bus.table({
  'weapon.fire'({ id }) {
    store.s.shots++;
    add(store.s.w, id);
    if (univ.focus) add(store.run().w, id);
  },
  'blade.land': () => store.s.blade++,
  'planet.pierce': () => store.s.pierce++,
  'planet.iced': () => store.s.iced++,
  'planet.hurt': e => (store.s.kills += e.killed),
  'planet.disaster': ({ event }) => (store.s.ev[event.id] = 1),
  'planet.critical'({ planet }) {
    const s = store.s,
      r = store.run();
    r.at = Date.now();
    s.dead++;
    if (planet.bulk === 'huge') s.giant++;
    add(s.broke, PLANETS[planet.type].id);
    if (!s.best || r.t < s.best) s.best = r.t;
    if (Object.keys(r.w).length === 1) s.solo++;
  },
  'planet.reborn': () => store.s.reb++,
  'foe.down'({ chain }) {
    store.s.down++;
    store.s.chain = Math.max(store.s.chain, chain);
  },
  'fort.won'({ clean }) {
    store.s.forts++;
    if (clean) store.s.clean++;
    store.mark = '';
  },
  'moon.crash': () => store.s.moons++,
  'warp.start'({ ly }) {
    store.s.warps++;
    store.s.ly += ly;
    store.s.far = Math.max(store.s.far, ly);
  },
  'warp.end': ({ at }) => store.arrive(at),
  'belt.enter': () => store.s.belt++,
});
