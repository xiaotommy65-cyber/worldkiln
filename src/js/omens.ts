/* ───────────── 星球的徵兆與變天 ─────────────
   兩件會持續看得到的事：還沒引爆的要害在冒煙或漏電（事件的 sign），以及大災變之後空氣變成什麼樣（事件的 leaves）。
   內容都寫在 src/data/events.ts，這裡只畫。沒有用新的網格，只借粒子、光源與大氣原本的輸入。 */
import * as Sim from '../sim/index';
import { V3, lerp, rnd, rvec, sstep, typeOf } from './core';
import { U } from './planet';
import { K, fx, parts, toWorld } from './fx';
import { emit } from './bus';
import { react } from './react';
import { store } from './store';
import { univ } from './universe';

const eye = new V3();
export const omens = {
  p: null as Sim.Planet | null,
  /** 每個留下痕跡的事件，已經變過去幾成 */
  k: new Map<string, number>(),
  on: false,
  cd: 0,
  /** 在這顆星球待了多久；這次遊玩已經說明過哪些型態 */
  t: 0,
  told: new Set<string>(),
  update(dt: number) {
    const f = univ.focus as Sim.Planet | null;
    if (!f || react.p !== f) {
      if (this.on && f && f === this.p) this.air(f, []); // 崩解、重建：恢復原本的空氣
      if (this.p !== f) this.on = false;
      this.p = null;
      return;
    }
    const M: Sim.EventDef[] = react.marks,
      fresh = this.p !== f;
    if (fresh) {
      this.p = f;
      this.t = 0;
      this.k = new Map(M.map(e => [e.id, 1]));
    }
    let move = fresh && M.length > 0;
    for (const e of M) {
      const k = this.k.get(e.id) ?? 0;
      if (k >= 1) continue;
      this.k.set(e.id, Math.min(1, k + dt / e.leaves!.over));
      move = true;
    }
    if (move) this.air(f, M);
    const t0 = this.t;
    this.t += dt;
    if (t0 < 2 && this.t >= 2) this.sense(f);
    this.sign(dt);
  },
  // 剛到的時候說一句：有要害先說要害，不然就說這一型有什麼特別（只說第一次）。自己飛過來的也算發現了
  sense(f: Sim.Planet) {
    const T = typeOf(f),
      s = store.s,
      fresh = (s.seen[T.id] || 0) < 2 && !s.broke[T.id] && !this.told.has(T.id);
    s.seen[T.id] ||= 1;
    this.told.add(T.id);
    emit('planet.sense', {
      hint: (react.spots as { e: Sim.EventDef }[]).find(o => o.e.hint)?.e.hint,
      note: fresh && f.star.id !== Sim.HOME?.id ? T.note : undefined,
    });
  },
  // 大氣的查表要跟著重烤，所以一段一段變，不是每幀都變
  air(f: Sim.Planet, M: Sim.EventDef[]) {
    let air = typeOf(f).look.air,
      cloud = f.cloud;
    const c = [...f.atm];
    for (const e of M) {
      const L = e.leaves!,
        k = Math.round(sstep(0, 1, this.k.get(e.id)!) * 60) / 60;
      air = lerp(air, L.air ?? air, k);
      cloud = lerp(cloud, L.cloud ?? cloud, k);
      L.atm?.forEach((v, i) => (c[i] = lerp(c[i], v, k)));
    }
    this.on = M.length > 0;
    U.uAir.value = air;
    U.uCloud.value = cloud;
    U.uAtm.value.set(c[0], c[1], c[2]);
  },
  sign(dt: number) {
    if ((this.cd -= dt) > 0) return;
    this.cd = 0.1;
    eye.copy(U.uCam.value).normalize();
    for (const { e, at } of react.spots as { e: Sim.EventDef; at: Sim.P3 }[]) {
      if (!e.sign || eye.dot(at as V3) < -0.1) continue; // 在背面，看不到
      const w = toWorld(at),
        put = (k: number, up: number, side: number, life: number, size: number, c: [number, number, number]) => {
          const v = rvec(side).addScaledVector(w, up),
            j = rvec(0.008);
          parts.emit(k, w.x * 1.01 + j.x, w.y * 1.01 + j.y, w.z * 1.01 + j.z, v.x, v.y, v.z, life, size, ...c);
        };
      if (e.sign === 'smoke') {
        put(K.SMOKE, rnd(0.2, 0.34), 0.035, rnd(1.8, 2.8), rnd(0.02, 0.04), [0.09, 0.078, 0.07]);
        if (Math.random() < 0.5) put(K.FIRE, rnd(0.03, 0.12), 0.03, rnd(0.3, 0.6), rnd(0.012, 0.022), [2.2, 0.7, 0.15]);
        if (Math.random() < 0.12) fx.light(at, { h: 0.05, c: [2.2, 0.8, 0.2], d: 0.7, f: 40 });
      } else if (e.sign === 'steam') {
        put(K.SMOKE, rnd(0.3, 0.55), 0.03, rnd(1.2, 2), rnd(0.02, 0.038), [0.3, 0.36, 0.4]);
        for (let i = 0; i < 3; i++)
          put(K.SPARK, rnd(0.4, 0.8), 0.08, rnd(0.4, 0.8), rnd(0.002, 0.004), [0.9, 1.4, 1.7]);
      } else if (Math.random() < 0.3) {
        for (let i = 0; i < 9; i++) put(K.SPARK, rnd(0.1, 0.5), 0.45, rnd(0.15, 0.45), rnd(0.004, 0.008), [3, 4, 6.4]);
        fx.light(at, { h: 0.1, c: [5, 7, 11], d: 0.22, f: 14 });
      }
    }
  },
};
