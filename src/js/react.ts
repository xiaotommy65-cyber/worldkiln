/* ───────────── 事件的演出 ─────────────
   何時發生、在哪些星球發生寫在 src/data/events.ts，排程在 src/sim/events.ts；這裡只有「怎麼演」。
   傷害都從 damage() 累積過來，所以每把武器（包括持續照射的）都會觸發。事件自己造成的傷害不再累積，不會無限連鎖。 */
import * as Sim from '../sim/index';
import { CALM, TAU, TUNE, V3, rnd, rvec, tangent } from './core';
import { scars } from './planet';
import { K, burst, fx, parts, rocks, toWorld } from './fx';
import { damage } from './damage';
import { store } from './store';
import { exodus } from './exodus';
import { sfx } from './sound';
import { hud } from './hud';

const ACTS: Record<string, (R: any, n: V3, a?: any) => void> = {
  // 類地：地殼沿斷層一路裂開
  fault(R, n) {
    const p = n.clone(),
      d = tangent(n).applyAxisAngle(n, rnd(0, TAU));
    sfx.play('quake', { gain: 0.5, rate: 0.8 });
    for (let i = 0; i < 9; i++)
      R.at(i * 0.1, () => {
        d.applyAxisAngle(p, rnd(-0.45, 0.45));
        const w = d.clone();
        R.dig(p, { r: 0.034 - i * 0.002, depth: 0.7, jag: 0.7, dark: 1.5, axis: w, k: 2.6 }, 0.16);
        burst(toWorld(p), { sparks: 9, fire: 3, smoke: 2, debris: 3, s: 0.6, v: 0.6 });
        fx.light(p, { h: 0.08, c: [4, 1.8, 0.6], d: 0.4, f: 24 });
        fx.punch(0.07);
        R.go(p, d, 0.085);
      });
  },
  // 熔岩：岩漿噴泉，落下來的熔岩會再燒一片
  fountain(R, n) {
    R.dig(n, { r: 0.06, depth: 0.8, jag: 0.6, dark: 1.6 }, 0.5);
    sfx.play('erupt', { gain: 0.6 });
    fx.punch(0.3);
    for (let i = 0; i < 34; i++)
      R.at(i * 0.07, () => {
        const w = toWorld(n),
          k = 1 - i / 40;
        R.spray(w, K.SPARK, 9, [1.1 * k, 2.4 * k], 0.62, [0.9, 1.9], [0.009, 0.02], [5, 1.7, 0.3]);
        if (i % 2) R.spray(w, K.SMOKE, 1, [0.4, 0.9], 0.3, [1.2, 2.2], [0.05, 0.09], [0.05, 0.035, 0.03]);
        R.spray(w, K.FIRE, 2, [0.6 * k, 1.5 * k], 0.3, [0.4, 0.8], [0.03, 0.06], [2.2, 0.6, 0.12]);
        if (i % 2 === 0) R.rock(w, [0.6 * k, 1.05 * k], 0.55, 0.02, i % 4 === 0, 1);
        if (i % 6 === 0) fx.light(n, { h: 0.14, c: [6 * k, 2.1 * k, 0.5 * k], d: 0.6, f: 14 });
      });
  },
  // 冰封：冰殼放射狀裂開，裂縫接著噴出冰霧
  shell(R, n) {
    R.dig(n, { r: 0.075, depth: 1, heat: 0, scorch: 1, jag: 0.6, dark: 1.4, rays: 8, rayLen: 3 }, 0.7);
    fx.wave(n, { d: 1.1, max: 0.5, w: 0.014, c: [0.6, 1.3, 1.7] });
    fx.punch(0.35, 0.03);
    sfx.own('ice_crack', { gain: 0.8 }, () => {
      sfx.play('quake', { gain: 0.4, rate: 1.7 });
      sfx.play('rack', { gain: 0.5, rate: 0.6 });
    });
    const w = toWorld(n);
    R.spray(w, K.SPARK, 60, [0.4, 1.4], 0.7, [0.7, 1.8], [0.004, 0.009], [1.1, 2, 2.6]);
    for (let i = 0; i < 12; i++) R.rock(w, [0.4, 0.9], 0.6, 0.02, 0, 0);
    for (let j = 0; j < 4; j++) {
      const q = R.near(n, 0.12, 0.24);
      for (let i = 0; i < 9; i++)
        R.at(0.25 + j * 0.18 + i * 0.07, () => {
          R.spray(toWorld(q), K.SMOKE, 1, [0.5, 0.8], 0.06, [0.9, 1.5], [0.03, 0.05], [0.32, 0.42, 0.5]);
          R.spray(toWorld(q), K.SPARK, 3, [0.6, 1.1], 0.1, [0.5, 0.9], [0.003, 0.006], [1, 1.7, 2.1]);
        });
    }
  },
  // 荒岩：重力小，大石塊拋得很高，再像雨一樣砸回來
  rain(R, n) {
    R.dig(n, { r: 0.065, depth: 0.9, jag: 0.8, dark: 1.7, heat: 0.5 }, 0.5);
    fx.punch(0.35, 0.03);
    sfx.play('quake', { gain: 0.5, rate: 1.1 });
    const w = toWorld(n);
    for (let i = 0; i < 26; i++) R.rock(w, [0.75, 1.05], 0.42, rnd(0.014, 0.034), i % 2 ? 0 : 1, 0.25);
    R.spray(w, K.SMOKE, 16, [0.1, 0.5], 0.4, [1.4, 2.8], [0.05, 0.1], [0.12, 0.1, 0.085]);
    R.spray(w, K.SPARK, 22, [0.4, 1.2], 0.6, [0.5, 1.2], [0.003, 0.006], [2, 1.3, 0.7]);
  },
  // 氣態巨行星：沒有地面可裂，氣層被點燃，雷暴往外擴散
  storm(R, n) {
    const real = sfx.own('storm_thunder', { gain: 0.8 }, () => void sfx.play('flare', { gain: 0.4, rate: 0.7 }));
    for (let i = 0; i < 2; i++) fx.wave(n, { d: 2.4, max: 0.7, w: 0.03, c: [0.5, 0.25, 0.11], delay: i * 0.5 });
    R.dig(n, { r: 0.12, depth: 0.2, jag: 0.8, dark: 1.3, heat: 0.8 }, 0.9);
    for (let i = 0; i < (CALM ? 5 : 13); i++)
      R.at(0.2 + i * (CALM ? 0.4 : 0.16) + rnd(0, 0.08), () => {
        const q = R.near(n, 0.08, 0.16 + i * 0.045);
        fx.light(q, { h: 0.05, c: [3, 4, 6.4], d: 0.22, f: 20 });
        R.spray(toWorld(q), K.SPARK, 12, [0.1, 0.8], 0.7, [0.18, 0.45], [0.004, 0.008], [1.6, 2.4, 4.4]);
        R.dig(q, { r: 0.022, depth: 0.1, jag: 0.9, heat: 0.7, exo: 0.7, dark: 1.3 }, 0.05);
        // 真的雷聲本身就有一長串滾雷，中途再補一記遠的就好
        if (real) i === 7 && sfx.play('storm_thunder', { gain: 0.35, rate: 0.85, pan: rnd(-0.6, 0.6) });
        else if (i % 3 === 0) sfx.play('missile', { gain: 0.22, rate: rnd(1.3, 1.8) });
      });
  },
  // 海洋：巨浪一圈圈往外推，沿岸城市依序被淹
  surge(R, n) {
    sfx.own('tidal_wave', { gain: 0.8 }, () => sfx.play('wind', { gain: 0.5, rate: 0.7 }));
    fx.punch(0.25);
    for (let i = 0; i < 3; i++)
      fx.wave(n, { d: 2.8, max: 1, w: 0.03 - i * 0.006, c: [0.55, 1.05, 1.2], delay: i * 0.3 });
    for (let i = 0; i < 16; i++)
      R.at(i * 0.06, () => {
        const w = toWorld(n);
        R.spray(w, K.SMOKE, 1, [0.5, 1], 0.12, [1, 1.8], [0.04, 0.08], [0.3, 0.37, 0.41]);
        R.spray(w, K.SPARK, 7, [0.7, 1.5], 0.3, [0.6, 1.3], [0.004, 0.008], [0.9, 1.5, 1.8]);
      });
    R.dig(n, { r: 0.05, depth: 0.5, heat: 0.12, scorch: 0.5, dark: 1.4 }, 0.6);
    for (const [c, a] of R.towns(n, 0.95, 9))
      R.at(0.12 + a * 1.3, () => {
        R.dig(c, { r: 0.02, depth: 0.15, heat: 0, scorch: 0.25, jag: 0.8, dark: 2.6 }, 0.06);
        R.spray(toWorld(c), K.SPARK, 8, [0.2, 0.7], 0.3, [0.4, 0.8], [0.003, 0.006], [0.9, 1.5, 1.8]);
      });
  },
  // 結晶：晶脈共鳴，一處碎就傳到下一處
  chime(R, n) {
    let p = n.clone();
    const d = tangent(n).applyAxisAngle(n, rnd(0, TAU));
    for (let i = 0; i < 8; i++)
      R.at(i * 0.17, () => {
        const w = toWorld(p),
          c = i % 2 ? [1.9, 1, 2.7] : [0.8, 2, 2.4];
        R.dig(p, { r: 0.036, depth: 0.7, jag: 1, heat: 0.25, scorch: 0.5, dark: 1.4, rays: 5, rayLen: 1.1 }, 0.16);
        R.spray(w, K.SPARK, 26, [0.3, 1.5], 0.65, [0.5, 1.4], [0.004, 0.011], c);
        for (let k = 0; k < 3; k++) R.rock(w, [0.4, 0.9], 0.6, 0.016, 0, 0);
        fx.wave(p, { d: 0.55, max: 0.17, w: 0.01, c: c.map(v => v * 0.5) });
        fx.light(p, { h: 0.08, c: c.map(v => v * 1.6), d: 0.3, f: 24 });
        fx.punch(0.08);
        if (sfx.source.crystal_chime !== 'file') sfx.play('bolt', { gain: 0.3, rate: 0.9 + i * 0.13 });
        else if (i % 2 === 0) sfx.play('crystal_chime', { gain: 0.55, rate: 0.9 + i * 0.07 });
        d.applyAxisAngle(p, rnd(-1.1, 1.1));
        R.go(p, d, rnd(0.15, 0.21));
      });
  },
  // 都市：電網過載，一座城接一座城爆開
  blackout(R, n) {
    const T = R.towns(n, 0.8, 12);
    while (T.length < 8) T.push([R.near(n, 0.08, 0.5), 0]);
    T.forEach(([c]: any, i: number) =>
      R.at(i * 0.15, () => {
        const w = toWorld(c);
        R.spray(w, K.SPARK, 14, [0.2, 1.1], 0.6, [0.25, 0.7], [0.003, 0.007], [1.5, 2.3, 3.6]);
        burst(w, { sparks: 8, fire: 4, smoke: 2, debris: 2, s: 0.55, v: 0.6 });
        fx.light(c, { h: 0.07, c: i % 2 ? [5, 2.4, 0.8] : [2.4, 3.2, 5], d: 0.3, f: 26 });
        fx.wave(c, { d: 0.5, max: 0.12, w: 0.008, c: [0.5, 0.8, 1.3] });
        R.dig(c, { r: 0.026, depth: 0.45, jag: 0.7, dark: 2.3 }, 0.1);
        fx.punch(0.07);
        // 專屬錄音是整串跳電，從頭到尾只播一次
        if (sfx.source.city_blackout !== 'file') sfx.play('missile', { gain: 0.24, rate: rnd(1, 1.5) });
        else if (!i) sfx.play('city_blackout', { gain: 0.8 });
      }),
    );
  },
  // 以下可以在資料裡自由組合
  crater: (R, n, { base = 0, ...o }) => R.dig(n, { r: 0.04, ...o }, base),
  wave: (R, n, o) => fx.wave(n, { d: 1, max: 0.4, w: 0.012, c: [1, 0.7, 0.4], ...o }),
  light: (R, n, o) => fx.light(n, { h: 0.1, c: [4, 2, 0.8], d: 0.5, f: 18, ...o }),
  shake: (R, n, { power = 0.2, stop }) => fx.punch(power, stop),
  sound: (R, n, { name, ...o }) => sfx.play(name, { gain: 0.5, ...o }),
  spark: (R, n, { count = 20, color = [3, 1.6, 0.6] }) =>
    R.spray(toWorld(n), K.SPARK, count, [0.4, 1.2], 0.5, [0.6, 1.4], [0.004, 0.01], color),
  smoke: (R, n, { count = 4, color = [0.2, 0.2, 0.2] }) =>
    R.spray(toWorld(n), K.SMOKE, count, [0.3, 0.7], 0.2, [1, 2], [0.04, 0.08], color),
  rocks(R, n, { count = 6, size = 0.02 }) {
    for (let i = 0; i < count; i++) R.rock(toWorld(n), [0.5, 1], 0.6, size, true);
  },
};
export const react: any = Object.assign(
  new Sim.EventEngine(Sim.EVENTS, {
    hit: () => scars.last,
    act: (name, n, a) => ACTS[name](react, new V3().copy(n as V3), a),
    begin(e) {
      const bit = 1 << Sim.EVENTS.indexOf(e),
        old = bit < 256 && Sim.EVENTS.indexOf(e) < 8 ? bit : 0;
      if (!e.tip || store.s.ev[e.id] || store.s.react & old) return;
      store.s.ev[e.id] = 1;
      store.s.react |= old;
      hud.tip(e.tip);
    },
  }),
  {
    ACTS,
    // 反應造成的坑：不算「剛被打中的地方」，免得撤離船與下一次反應跟著跑
    dig(n: any, o: any, base: any) {
      scars.blast(n, { heat: 1, ...o, drop: true, r: o.r * (TUNE.crater as any) }, r => {
        this.own = true;
        damage(r, base);
        this.own = false;
      });
    },
    spray(w: any, k: any, n: number, up: any, side: any, life: any, size: any, c: any) {
      for (let i = Math.ceil(n * (TUNE.parts as any)); i > 0; i--) {
        const v = rvec(side).addScaledVector(w, rnd(...(up as [number, number])));
        parts.emit(
          k,
          w.x * 1.005,
          w.y * 1.005,
          w.z * 1.005,
          v.x,
          v.y,
          v.z,
          rnd(...(life as [number, number])),
          rnd(...(size as [number, number])),
          ...(c as [any, any, any]),
        );
      }
    },
    rock(w: any, up: any, side: any, s: number, land: any, hot = 0.8) {
      const v = rvec(side).addScaledVector(w, rnd(...(up as [number, number])));
      rocks.emit(w.clone().multiplyScalar(1.01), v, s * rnd(0.6, 1.1), hot, !!land);
    },
    // 沿地表把 p 往 d 移動 a 弧度，d 跟著轉
    go(p: any, d: any, a: number) {
      const x = this.x || (this.x = new V3());
      x.copy(p);
      p.multiplyScalar(Math.cos(a)).addScaledVector(d, Math.sin(a)).normalize();
      d.multiplyScalar(Math.cos(a)).addScaledVector(x, -Math.sin(a)).normalize();
    },
    near(n: any, a: number, b: number) {
      const p = n.clone();
      this.go(p, tangent(n).applyAxisAngle(n, rnd(0, TAU)), rnd(a, b));
      return p;
    },
    // 附近還在的城市，由近到遠
    towns(n: any, a: number, max: any) {
      return exodus.p === this.p
        ? exodus.city
            .filter(c => exodus.up(c))
            .map(c => [c.n, n.angleTo(c.n)])
            .filter(c => c[1] < a)
            .sort((x, y) => x[1] - y[1])
            .slice(0, max)
        : [];
    },
  } as Record<string, any> & ThisType<any>,
);
