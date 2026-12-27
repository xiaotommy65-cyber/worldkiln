/* ───────────── 金屬聲 ─────────────
   鐵拳用的一組合成音：扣住、擠壓、捏斷、撕裂、重擊。平常用 sfx/ 裡同名的錄音；
   錄音沒載到（例如雙擊開檔）才在第一次拿起鐵拳時算這一組頂替（sfx.make）。
   作法：金屬板受力是「黏住、滑開、黏住」，一下一下不規則地敲在一排互不成倍數的共鳴上，聽起來才像鋼板，不像鈴。 */
import * as Sim from '../sim/index';
import { rnd } from './core';
import { SR, synth as S } from './sound';

const PLATE = [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.37, 6.9];
/** 敲一下鋼板：f 是最低的共鳴，d 是餘音，g 是大小 */
const clang = (c: any, o: any, t: number, f: number, d: number, g: number, n = 7) => {
  for (let i = 0; i < n; i++)
    S.tone(c, o, { f0: f * PLATE[i] * rnd(0.985, 1.015), t, d: d / (1 + i * 0.42), g: (g * 0.34) / (1 + i * 0.3), a: 0.0015 }); // prettier-ignore
  S.hiss(c, o, { type: 'bandpass', f0: f * 9, q: 0.8, t, d: 0.035, g: g * 0.7, a: 0.001 });
};
/** 鋼板被慢慢折彎的呻吟：每秒 f0 到 f1 下的滑脫，力道忽大忽小 */
const groan = (c: any, o: any, t: number, d: number, f0: number, f1: number, body: number, g: number) => {
  const b = c.createBuffer(1, Math.ceil(d * SR), SR),
    x = b.getChannelData(0);
  let k = 0,
    push = 1;
  while (k < x.length) {
    const u = k / x.length;
    for (let i = 0; i < 90 && k + i < x.length; i++) x[k + i] += (Math.random() * 2 - 1) * push * Math.exp(-i / 22);
    push = Math.max(0.15, Math.min(1, push + rnd(-0.35, 0.35)));
    k += Math.ceil((SR / (f0 * Math.pow(f1 / f0, u))) * rnd(0.82, 1.22));
  }
  const s = c.createBufferSource(),
    v = c.createGain(),
    dr = S.drive(c, v, 2.4);
  s.buffer = b;
  v.gain.setValueAtTime(1e-4, 0);
  v.gain.setValueAtTime(1e-4, t);
  v.gain.linearRampToValueAtTime(g, t + d * 0.3);
  v.gain.setValueAtTime(g, t + d * 0.75);
  v.gain.linearRampToValueAtTime(1e-4, t + d);
  v.connect(o);
  PLATE.slice(0, 6).forEach((m, i) => {
    const f = c.createBiquadFilter(),
      w = c.createGain();
    f.type = 'bandpass';
    f.Q.value = 26 - i * 2.5;
    // 折得越彎，板子越緊，共鳴往上爬
    f.frequency.setValueAtTime(body * m, t);
    f.frequency.linearRampToValueAtTime(body * m * rnd(1.12, 1.3), t + d);
    w.gain.value = 5 / (1 + i * 0.35);
    s.connect(f).connect(w).connect(dr);
  });
  s.start(t);
};
/** 外殼塌下去的一口：低悶的一聲加上碎裂 */
const crunch = (c: any, o: any, t: number, g: number) => {
  S.tone(c, o, { f0: 150, f1: 62, t, d: 0.11, g: g * 0.4 });
  S.hiss(c, o, { type: 'bandpass', f0: 900, f1: 300, q: 1.1, t, d: 0.1, g: g * 1.5 });
  for (let i = 0; i < 9; i++)
    S.hiss(c, o, { type: 'bandpass', f0: rnd(700, 4600), q: 5, t: t + Math.random() ** 1.5 * 0.11, d: rnd(0.008, 0.03), g: g * rnd(0.3, 0.9), a: 0.001 }); // prettier-ignore
};
const out = (d: number, k: number, f: (c: any, x: any, o: any) => void) =>
  S.render(d, (c: any, o: any) => f(c, S.drive(c, o, k), o));

export const METAL: Record<string, () => Promise<AudioBuffer>> = {
  // 五指扣上外殼：先一聲重的，手指再依序咬進去
  fist_grab: () =>
    out(0.9, 1.8, (c, x, o) => {
      clang(c, x, 0, 168, 0.55, 1);
      S.tone(c, x, { f0: 150, f1: 44, d: 0.18, g: 0.9 });
      [0.05, 0.085, 0.115, 0.15].forEach((t, i) => clang(c, o, t, 420 + i * 70, 0.16, 0.4, 4));
      groan(c, o, 0.16, 0.45, 60, 38, 230, 0.4);
    }),
  // 擠壓：四口一口比一口深，時間對上 ARMS.fist.bite；中間是鋼板的呻吟
  fist_squeeze: () =>
    out(0.95, 2, (c, x, o) => {
      groan(c, o, 0, 0.42, 34, 70, 236, 2);
      groan(c, o, 0.3, 0.5, 55, 150, 372, 2.4);
      Sim.ARMS.fist.bite.forEach((t, i) => {
        crunch(c, x, t, 0.5 + 0.16 * i);
        clang(c, o, t + 0.01, 236 + 41 * i, 0.26, 0.5, 6);
      });
    }),
  // 捏斷：骨架「啪」地斷開，壓力往內一收再爆出來，碎片叮叮噹噹
  fist_crush: () =>
    out(1.8, 2.4, (c, x, o) => {
      S.hiss(c, x, { type: 'highpass', f0: 2600, d: 0.03, g: 1, a: 0.001 });
      clang(c, x, 0, 131, 1.1, 0.9, 8);
      clang(c, x, 0.02, 287, 0.8, 1.3, 8);
      S.tone(c, x, { f0: 190, f1: 30, t: 0.01, d: 0.55, g: 0.6 });
      S.hiss(c, x, { f0: 5200, f1: 110, t: 0.02, d: 0.6, g: 0.8 });
      for (let i = 0; i < 16; i++) clang(c, o, 0.08 + Math.random() ** 1.6 * 1.1, rnd(700, 2300), rnd(0.08, 0.3), rnd(0.12, 0.4), 4); // prettier-ignore
    }),
  // 重拳打中機體：實心、短、很低
  fist_hit: () =>
    out(1.1, 2.6, (c, x, o) => {
      S.tone(c, x, { f0: 210, f1: 34, d: 0.36, g: 0.75, a: 0.001 });
      clang(c, x, 0, 117, 0.7, 1, 8);
      clang(c, x, 0.006, 263, 0.4, 0.9);
      crunch(c, x, 0.004, 1.1);
      groan(c, o, 0.08, 0.5, 90, 34, 270, 1.2);
    }),
  // 力道從另一側噴開
  fist_blowout: () =>
    out(1.9, 2.2, (c, x, o) => {
      S.hiss(c, x, { f0: 500, f1: 5200, d: 0.12, g: 0.5, a: 0.09 });
      S.tone(c, x, { f0: 120, f1: 30, t: 0.1, d: 0.8, g: 0.7 });
      S.hiss(c, x, { f0: 4200, f1: 160, t: 0.1, d: 1.3, g: 1.3 });
      S.crackle(c, o, { t: 0.2, d: 1.3, n: 26, g: 0.35 });
    }),
  // 從旗艦上扯下外殼：越扯越尖，最後崩斷
  fist_tear: () =>
    out(1.3, 2.2, (c, x, o) => {
      groan(c, o, 0, 0.62, 48, 210, 290, 2.4);
      for (let i = 0; i < 20; i++) S.hiss(c, x, { type: 'bandpass', f0: rnd(1200, 4200), q: 2, t: i * 0.029 + rnd(0, 0.012), d: 0.024, g: 0.2 + 0.022 * i, a: 0.001 }); // prettier-ignore
      clang(c, x, 0.6, 207, 0.6, 1.1, 8);
      S.tone(c, x, { f0: 160, f1: 40, t: 0.6, d: 0.3, g: 0.5 });
    }),
  metal_hit_light: () => out(0.45, 1.4, (c, x) => clang(c, x, 0, 560, 0.35, 1, 6)),
  metal_hit_heavy: () =>
    out(1, 2, (c, x) => {
      clang(c, x, 0, 173, 0.8, 1.1, 8);
      crunch(c, x, 0, 0.6);
    }),
  metal_groan: () => out(1.1, 1.6, (c, _x, o) => groan(c, o, 0, 1, 26, 44, 122, 1)),
};
