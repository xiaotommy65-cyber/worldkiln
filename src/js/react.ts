/* ───────────── 事件的演出 ─────────────
   何時發生、在哪些星球發生寫在 src/data/events.ts，排程在 src/sim/events.ts；這裡只有「怎麼演」。
   傷害都從 damage() 累積過來，所以每把武器（包括持續照射的）都會觸發。事件自己造成的傷害不再累積，不會無限連鎖。 */
import { emit } from './bus';
import * as Sim from '../sim/index';
import { CALM, PI, TAU, TUNE, V3, rnd, rvec, tangent } from './core';
import { game } from './state';
import { scars, surf } from './planet';
import { K, burst, fx, parts, rocks, toWorld } from './fx';
import { damage } from './damage';
import { store } from './store';
import { exodus } from './exodus';
import { sfx } from './sound';

const ACTS: Record<string, (R: any, n: V3, a?: any) => void> = {
  // 類地：地殼沿斷層一路裂開
  fault(R, n) {
    const p = n.clone(),
      d = tangent(n).applyAxisAngle(n, rnd(0, TAU));
    sfx.play('quake', { gain: 0.5, rate: 0.8, at: toWorld(n) });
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
    sfx.play('erupt', { gain: 0.6, at: toWorld(n) });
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
    sfx.own('ice_crack', { gain: 0.8, at: toWorld(n) }, () => {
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
    sfx.play('quake', { gain: 0.5, rate: 1.1, at: toWorld(n) });
    const w = toWorld(n);
    for (let i = 0; i < 26; i++) R.rock(w, [0.75, 1.05], 0.42, rnd(0.014, 0.034), i % 2 ? 0 : 1, 0.25);
    R.spray(w, K.SMOKE, 16, [0.1, 0.5], 0.4, [1.4, 2.8], [0.05, 0.1], [0.12, 0.1, 0.085]);
    R.spray(w, K.SPARK, 22, [0.4, 1.2], 0.6, [0.5, 1.2], [0.003, 0.006], [2, 1.3, 0.7]);
  },
  // 氣態巨行星：沒有地面可裂，氣層被點燃，雷暴往外擴散
  storm(R, n) {
    const real = sfx.own(
      'storm_thunder',
      { gain: 0.8, at: toWorld(n) },
      () => void sfx.play('flare', { gain: 0.4, rate: 0.7 }),
    );
    for (let i = 0; i < 2; i++) fx.wave(n, { d: 2.4, max: 0.7, w: 0.03, c: [0.5, 0.25, 0.11], delay: i * 0.5 });
    R.dig(n, { r: 0.12, depth: 0.2, jag: 0.8, dark: 1.3, heat: 0.8 }, 0.9);
    for (let i = 0; i < (CALM ? 5 : 13); i++)
      R.at(0.2 + i * (CALM ? 0.4 : 0.16) + rnd(0, 0.08), () => {
        const q = R.near(n, 0.08, 0.16 + i * 0.045);
        fx.light(q, { h: 0.05, c: [3, 4, 6.4], d: 0.22, f: 20 });
        R.spray(toWorld(q), K.SPARK, 12, [0.1, 0.8], 0.7, [0.18, 0.45], [0.004, 0.008], [1.6, 2.4, 4.4]);
        R.dig(q, { r: 0.022, depth: 0.1, jag: 0.9, heat: 0.7, exo: 0.7, dark: 1.3 }, 0.05);
        // 真的雷聲本身就有一長串滾雷，中途再補一記遠的就好
        if (real) i === 7 && sfx.play('storm_thunder', { gain: 0.35, rate: 0.85, at: toWorld(q) });
        else if (i % 3 === 0) sfx.play('missile', { gain: 0.22, rate: rnd(1.3, 1.8), at: toWorld(q) });
      });
  },
  // 海洋：巨浪一圈圈往外推，沿岸城市依序被淹
  surge(R, n) {
    sfx.own('tidal_wave', { gain: 0.8, at: toWorld(n) }, () => sfx.play('wind', { gain: 0.5, rate: 0.7 }));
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
        if (sfx.source.crystal_chime !== 'file') sfx.play('bolt', { gain: 0.3, rate: 0.9 + i * 0.13, at: w });
        else if (i % 2 === 0) sfx.play('crystal_chime', { gain: 0.55, rate: 0.9 + i * 0.07, at: w });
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
        if (sfx.source.city_blackout !== 'file') sfx.play('missile', { gain: 0.24, rate: rnd(1, 1.5), at: w });
        else if (!i) sfx.play('city_blackout', { gain: 0.8 });
      }),
    );
  },
  // 裸核：鐵脈從燒紅的地方往三個方向熔開，噴出白熱的鐵花
  seam(R, n) {
    sfx.play('erupt', { gain: 0.5, rate: 0.75, at: toWorld(n) });
    sfx.play('rack', { gain: 0.6, rate: 0.5, at: toWorld(n) });
    fx.punch(0.3, 0.03);
    for (let b = 0; b < 3; b++) {
      const p = n.clone(),
        d = tangent(n).applyAxisAngle(n, (b + rnd(-0.2, 0.2)) * (TAU / 3));
      for (let i = 0; i < 8; i++)
        R.at(0.05 + i * 0.12, () => {
          d.applyAxisAngle(p, rnd(-0.3, 0.3));
          R.go(p, d, rnd(0.05, 0.075));
          const w = toWorld(p);
          R.dig(p, { r: 0.026 - i * 0.0015, depth: 0.6, jag: 0.35, dark: 1.3, axis: d.clone(), k: 2.8 }, 0.11);
          R.spray(w, K.SPARK, 14, [0.5, 1.5], 0.45, [0.6, 1.5], [0.003, 0.007], [5.5, 2.9, 1.1]);
          if (i % 2) R.spray(w, K.FIRE, 1, [0.1, 0.3], 0.1, [0.3, 0.5], [0.02, 0.035], [2.4, 1, 0.3]);
          if (b === i % 3) fx.light(p, { h: 0.07, c: [6, 2.8, 0.9], d: 0.45, f: 22 });
        });
    }
  },
  // 甲烷：火線從落點出發，繞過整顆星球，在背面合攏；燒過的地方霧就沒了（變成什麼樣寫在事件的 leaves）
  ignite(R, n) {
    const T = 8,
      run = (x: number) => PI * (1 - Math.pow(1 - x, 2.2)), // 和 fx.wave 走得一樣快
      when = (a: number) => T * (1 - Math.pow(1 - Math.min(a / PI, 0.999), 1 / 2.2));
    sfx.play('flare', { gain: 0.7, rate: 0.6, at: toWorld(n), prio: true });
    sfx.play('erupt', { gain: 0.6, rate: 0.55, at: toWorld(n) });
    fx.punch(0.6, 0.06, 0.18, [1.2, 0.7, 0.35]);
    fx.wave(n, { d: T, max: PI, w: 0.05, c: [3.4, 1.25, 0.32] });
    fx.wave(n, { d: T * 1.05, max: PI, w: 0.13, c: [0.9, 0.3, 0.08], delay: 0.2 });
    for (let i = 0; i < 66; i++)
      R.at(0.1 + i * 0.1, () => {
        const a = run((0.1 + i * 0.1) / T);
        for (let k = 0; k < 6; k++) {
          const q = R.near(n, a - 0.03, a + 0.02),
            w = toWorld(q);
          R.spray(w, K.FIRE, 2, [0.12, 0.5], 0.14, [0.5, 1], [0.04, 0.09], [2, 0.74, 0.2]);
          if (k < 2) R.spray(w, K.SMOKE, 1, [0.1, 0.4], 0.12, [1.4, 2.6], [0.06, 0.11], [0.07, 0.05, 0.04]);
          if (k < 2) R.spray(w, K.SPARK, 5, [0.3, 1], 0.4, [0.6, 1.4], [0.003, 0.006], [3.4, 1.5, 0.5]);
          if (!k && i % 3 === 0) fx.light(q, { h: 0.12, c: [5, 2, 0.6], d: 0.7, f: 10 });
          if (!k && i % 2) R.dig(q, { r: 0.045, depth: 0.1, jag: 0.95, scorch: 0.75, heat: 0.7, dark: 2.6 }, 0.22);
        }
        if (i % 12 === 0) fx.punch(0.12);
        if (i % 22 === 11) sfx.play('erupt', { gain: 0.35, rate: rnd(0.5, 0.7), at: toWorld(R.near(n, a, a + 0.01)) });
      });
    const C = R.towns(n, 4, 999),
      m = Math.ceil(C.length / 45);
    C.forEach(([c, a]: any, i: number) => {
      if (i % m) return;
      R.at(when(a), () => R.dig(c, { r: 0.03, depth: 0.12, heat: 0.8, scorch: 0.7, jag: 0.8, dark: 2.4 }, 0.03));
    });
  },
  // 空殼：地面先往下沉、裂成一圈，再整塊掉進去。nth 越大塌得越大
  cave(R, n, { nth = 0 } = {}) {
    const s = Math.min(1, 0.55 + nth * 0.11);
    sfx.play('quake', { gain: 0.6, rate: 0.75 - 0.15 * s, at: toWorld(n) });
    fx.punch(0.2 + 0.2 * s);
    fx.wave(n, { d: 1.6, max: 0.3 * s, w: 0.014, c: [0.4, 0.3, 0.2] });
    R.at(0.5, () => {
      R.dig(n, { r: 0.17 * s, depth: 1, heat: 0.35, scorch: 1, jag: 0.75, dark: 3.2 }, 0.5 + 0.5 * s);
      sfx.own('moon_impact', { gain: 0.45, rate: 0.8, at: toWorld(n) }, () => sfx.play('asteroid', { gain: 0.35 }));
      fx.punch(0.35 * s, 0.04);
      R.spray(toWorld(n), K.SMOKE, 16, [0.15, 0.6], 0.3, [1.6, 3], [0.05, 0.11], [0.13, 0.105, 0.08]);
    });
    const N = 4 + Math.min(5, nth);
    for (let i = 0; i < N; i++)
      R.at(0.75 + i * 0.13, () => {
        const q = R.near(n, 0.14 * s, 0.3 * s),
          w = toWorld(q);
        R.dig(q, { r: rnd(0.04, 0.07) * s, depth: 1, heat: 0.2, scorch: 1, jag: 0.85, dark: 3 }, 0.16);
        R.spray(w, K.SMOKE, 3, [0.15, 0.5], 0.16, [1.2, 2.2], [0.035, 0.07], [0.13, 0.105, 0.08]);
        R.rock(w, [0.4, 0.8], 0.5, 0.018, false, 0);
        fx.punch(0.06);
      });
  },
  // 空殼的最後：從落點一路塌到背面，四秒半後整顆內塌
  implode(R, n) {
    const T = 4.4;
    sfx.play('quake', { gain: 0.9, rate: 0.5, prio: true });
    sfx.play('rise', { gain: 0.6, rate: 0.7, prio: true });
    for (let i = 0; i < 34; i++)
      R.at((i / 34) * T, () => {
        const x = i / 34,
          q = R.near(n, 2.9 * x * x, 0.35 + 2.7 * x),
          w = toWorld(q);
        R.dig(q, { r: rnd(0.07, 0.13), depth: 1, heat: 0.3 + 0.7 * x, scorch: 1, jag: 0.8, dark: 3 }, 0.2);
        R.spray(w, K.SMOKE, 5, [0.1, 0.5], 0.25, [1.4, 2.6], [0.05, 0.1], [0.12, 0.095, 0.075]);
        fx.punch(0.1 + 0.16 * x);
        if (i % 9 === 4) sfx.play('asteroid', { gain: 0.3, rate: rnd(0.6, 0.8), at: w });
      });
    R.at(T, () => R.hurt({ area: 0, deep: 0, kill: 0 }, 1e4));
  },
  // 晨昏：背面的冰蓋崩裂，水牆從背面中央推向晨昏圈，落點那一側的城市被淹
  flood(R, n) {
    const back = new V3(-1, 0, 0),
      T = 5,
      run = (x: number) => 2.15 * (1 - Math.pow(1 - x, 2.2));
    sfx.own('ice_crack', { gain: 0.8, at: toWorld(n) }, () => sfx.play('quake', { gain: 0.5, rate: 1.5 }));
    R.at(0.7, () => sfx.own('tidal_wave', { gain: 0.8 }, () => sfx.play('wind', { gain: 0.5, rate: 0.7 })));
    fx.punch(0.4, 0.04);
    R.dig(n, { r: 0.08, depth: 1, heat: 0, scorch: 0.8, jag: 0.6, dark: 1.3, rays: 9, rayLen: 3 }, 0.8);
    fx.wave(back, { d: T, max: 2.15, w: 0.045, c: [0.75, 1.15, 1.3] });
    fx.wave(back, { d: T, max: 2.15, w: 0.1, c: [0.2, 0.34, 0.4], delay: 0.15 });
    for (let i = 0; i < 40; i++)
      R.at(0.2 + i * 0.1, () => {
        const a = run((0.2 + i * 0.1) / T);
        for (let k = 0; k < 5; k++) {
          const w = toWorld(R.near(back, a - 0.03, a + 0.01));
          R.spray(w, K.SMOKE, 1, [0.12, 0.35], 0.08, [0.8, 1.6], [0.035, 0.07], [0.26, 0.33, 0.37]);
          R.spray(w, K.SPARK, 3, [0.3, 0.8], 0.2, [0.5, 1], [0.003, 0.006], [0.8, 1.3, 1.6]);
        }
      });
    for (const [c, a] of R.towns(n, 2.2, 26))
      R.at(1.3 + a * 0.9, () => {
        R.dig(c, { r: 0.034, depth: 0.14, heat: 0, scorch: 0.2, jag: 0.8, dark: 3 }, 0.07);
        R.spray(toWorld(c), K.SMOKE, 2, [0.1, 0.4], 0.1, [0.8, 1.5], [0.03, 0.06], [0.26, 0.33, 0.37]);
      });
  },
  // 超級火山：噴五秒，火山灰罩住天空，之後冰從兩極長過來（結冰的地面傷害 ×1.7）
  volcano(R, n) {
    const w0 = () => toWorld(n);
    sfx.play('erupt', { gain: 0.9, rate: 0.6, at: w0(), prio: true });
    sfx.play('quake', { gain: 0.8, rate: 0.6, at: w0() });
    fx.punch(0.9, 0.09, 0.2, [1.2, 0.75, 0.45]);
    fx.wave(n, { d: 3, max: 1.5, w: 0.03, c: [1.1, 0.6, 0.3] });
    R.dig(n, { r: 0.1, depth: 1, jag: 0.6, dark: 2.4, rays: 11, rayLen: 1.7 }, 2.4);
    for (let i = 0; i < 56; i++)
      R.at(i * 0.09, () => {
        const w = w0(),
          k = 1 - i / 70;
        R.spray(w, K.SMOKE, 4, [0.9 * k, 2.6 * k], 0.24, [2.2, 4], [0.06, 0.14], [0.05, 0.04, 0.036]);
        R.spray(w, K.FIRE, 3, [0.5 * k, 1.7 * k], 0.2, [0.4, 0.8], [0.03, 0.06], [2.3, 0.75, 0.18]);
        R.spray(w, K.SPARK, 9, [0.9 * k, 2.6 * k], 0.5, [0.9, 2], [0.004, 0.01], [5, 1.9, 0.45]);
        if (i % 3 === 0) R.rock(w, [0.6 * k, 1.1 * k], 0.6, 0.024, i % 2 === 0, 1);
        if (i % 6 === 0) fx.light(n, { h: 0.16, c: [7 * k, 2.6 * k, 0.7 * k], d: 0.6, f: 10 });
        // 灰柱裡的閃電
        if (i % 9 === 5 && !CALM) {
          const q = R.near(n, 0.02, 0.07);
          fx.light(q, { h: 0.3, c: [2.6, 3.2, 4.6], d: 0.16, f: 14 });
          R.spray(toWorld(q, 1.2), K.SPARK, 6, [0, 0.3], 0.6, [0.1, 0.25], [0.003, 0.006], [2, 2.6, 4]);
        }
      });
    const caps = [1, -1].map(y => surf.freeze(new V3(0, y, 0), 0.92));
    for (let i = 0; i < 70; i++)
      R.at(5 + i * 0.18, () => {
        for (const f of caps) f.r = Math.max(f.r, Math.min(f.max, f.r + 0.0135));
        // 沒有陽光也沒有收成
        if (i % 7 === 0) R.hurt({ area: 0, deep: 0, kill: game.total * 0.012 }, 0.25);
      });
  },
  // 反應爐：先是無聲的一道白光，再炸開；停電由後面接的 blackout 做
  meltdown(R, n) {
    const w = toWorld(n);
    sfx.play('charge', { gain: 0.6, rate: 1.4, at: w });
    fx.light(n, { h: 0.12, c: [6, 8, 11], d: 0.9, f: 8 });
    R.at(0.55, () => {
      sfx.play('burst', { gain: 0.9, rate: 0.7, at: toWorld(n), prio: true });
      sfx.play('asteroid', { gain: 0.6, rate: 0.8, at: toWorld(n) });
      fx.punch(0.8, 0.09, 0.4, [0.8, 0.95, 1.2]);
      R.dig(n, { r: 0.12, depth: 1, exo: 0.6, jag: 0.6, dark: 2.6, rays: 9, rayLen: 1 }, 2.6);
      burst(toWorld(n), {
        sparks: 120,
        fire: 24,
        smoke: 26,
        debris: 34,
        v: 1.4,
        s: 1.6,
        col: [1.7, 1.9, 2.4],
        glow: 0.8,
      });
      fx.wave(n, { d: 1.6, max: 1.1, w: 0.03, c: [1.5, 1.8, 2.3] });
      fx.light(n, { h: 0.25, c: [10, 11, 14], d: 1, f: 6 });
    });
  },
  // 以下可以在資料裡自由組合
  crater: (R, n, { base = 0, ...o }) => R.dig(n, { r: 0.04, ...o }, base),
  wave: (_R, n, o) => fx.wave(n, { d: 1, max: 0.4, w: 0.012, c: [1, 0.7, 0.4], ...o }),
  light: (_R, n, o) => fx.light(n, { h: 0.1, c: [4, 2, 0.8], d: 0.5, f: 18, ...o }),
  shake: (_R, _n, { power = 0.2, stop }) => fx.punch(power, stop),
  sound: (_R, n, { name, ...o }) => sfx.play(name, { gain: 0.5, at: toWorld(n), ...o }),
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
    left: () => game.integrity,
    fits: (_e, n) => scars.folk(n) > 0, // 有人住的地方就是陸地
    act: (name, n, a) => ACTS[name](react, new V3().copy(n as V3), a),
    begin(e) {
      emit('planet.disaster', { event: e, first: !store.s.ev[e.id] });
    },
  }),
  {
    ACTS,
    // 反應造成的坑：不算「剛被打中的地方」，免得撤離船與下一次反應跟著跑
    dig(n: any, o: any, base: any) {
      scars.blast(n, { heat: 1, ...o, drop: true, r: o.r * (TUNE.crater as any) }, r => {
        this.hurt(r, base);
      });
    },
    // 事件直接扣的傷害，不算進下一次
    hurt(r: Sim.Hit, base: number) {
      this.own = true;
      damage(r, base);
      this.own = false;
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
