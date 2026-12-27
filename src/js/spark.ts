/* ───────────── 放電的聲音 ─────────────
   電弧網用的一組合成音，第一次拿起來才算（sfx.make）。專屬錄音到了，把同名的檔案放進 sfx/、名字加進 sound.ts 的 EXTRA 就會蓋過這裡。
   作法照真的高壓放電：空氣一次一次被擊穿，每一下是極短的脈衝，間隔不規則；脈衝去敲三樣東西：
   空氣（又乾又尖的爆裂）、線圈（120 Hz 的嗡鳴把它切成一陣一陣）、被打中的鋼板（不成倍數的共鳴）。只有嘶聲的電流聽起來像壞掉的收音機。 */
import { rnd } from './core';
import { SR, synth as S } from './sound';

const HULL = [1, 1.52, 2.31, 2.87, 3.94, 5.21];
/** 一串擊穿：每秒 f0 到 f1 下，g(u) 是各時間的力道，gate 是線圈切得多深 */
const spits = (d: number, f0: number, f1: number, g: (u: number) => number, gate: number, hz = 120) => {
  const n = Math.ceil(d * SR),
    x = new Float32Array(n);
  for (let k = 0; k < n;) {
    const u = k / n,
      cut = 1 - gate * (0.5 + 0.5 * Math.cos((k / SR) * hz * Math.PI * 2)),
      p = g(u) * cut * Math.pow(Math.random(), 1.4) * (Math.random() < 0.5 ? -1 : 1),
      w = rnd(2, 11); // 脈衝多寬：越窄越尖
    for (let i = 0; i < 70 && k + i < n; i++) x[k + i] += p * Math.exp(-i / w) * (1 - i / 9 / w);
    k += Math.ceil((SR / (f0 * Math.pow(f1 / f0, u))) * -Math.log(1 - 0.98 * Math.random())) + 1;
  }
  return x;
};
/** 把一串擊穿接到共鳴上：[頻率, Q, 音量]；頻率 0 是原聲 */
const ring = (c: any, o: any, x: Float32Array, t: number, to: [number, number, number][]) => {
  const b = c.createBuffer(1, x.length, SR),
    s = c.createBufferSource();
  b.copyToChannel(x, 0);
  s.buffer = b;
  for (const [f, q, g] of to) {
    const v = c.createGain(),
      p = c.createStereoPanner();
    v.gain.value = g;
    p.pan.value = rnd(-0.5, 0.5);
    if (f) {
      const r = c.createBiquadFilter();
      r.type = 'bandpass';
      r.frequency.value = f;
      r.Q.value = q;
      s.connect(r).connect(v).connect(p).connect(o);
    } else s.connect(v).connect(p).connect(o);
  }
  s.start(t);
};
const AIR: [number, number, number][] = [
    [0, 0, 0.5],
    [1500, 1.2, 1.1],
    [3300, 1.6, 0.9],
    [6200, 1.4, 0.5],
  ],
  hull = (f: number, g: number) => HULL.map((m, i) => [f * m * rnd(0.98, 1.02), 38 - 4 * i, (g * 7) / (1 + 0.4 * i)] as [number, number, number]); // prettier-ignore
/** 空氣的爆裂，放大 k 倍：連著低沉的雷聲時要大一點才聽得到顆粒 */
const air = (k: number) => AIR.map(([f, q, g]) => [f, q, g * k] as [number, number, number]);
const out = (d: number, k: number, f: (c: any, x: any, o: any) => void) =>
  S.render(d, (c: any, o: any) => f(c, S.drive(c, o, k), o));
/** 雷聲：一聲裂開，後面是好幾段錯開的滾動 */
const roll = (c: any, x: any, t: number, d: number, g: number, n: number) => {
  for (let i = 0; i < n; i++) {
    const u = i / n;
    S.hiss(c, x, { f0: rnd(500, 1300) * (1 - 0.6 * u), f1: rnd(50, 90), t: t + u * d * 0.6 + rnd(0, 0.05), d: d * rnd(0.25, 0.5), g: g * (1 - 0.7 * u), a: rnd(0.005, 0.04) }); // prettier-ignore
  }
};
/** 跳到機體上的一下：空氣裂開、鋼板被電得一震 */
const zap = (f: number) => () =>
  out(0.5, 2, (c, x, o) => {
    S.hiss(c, x, { type: 'highpass', f0: 2200, d: 0.018, g: 1, a: 0.0006 });
    S.tone(c, x, { f0: 340, f1: 70, d: 0.07, g: 0.5, a: 0.001 });
    ring(
      c,
      x,
      spits(0.26, 900, 140, u => Math.pow(1 - u, 1.8), 0.7),
      0.004,
      AIR,
    );
    ring(
      c,
      o,
      spits(0.3, 700, 120, u => Math.pow(1 - u, 1.5), 0.85),
      0.004,
      hull(f, 0.55),
    );
  });

export const SPARK: Record<string, () => Promise<AudioBuffer>> = {
  // 線圈充飽、電漿球甩出去
  arc_cast: () =>
    out(0.95, 2, (c, x, o) => {
      ring(
        c,
        x,
        spits(0.16, 90, 900, u => 0.25 + u, 0.8),
        0,
        AIR,
      );
      S.tone(c, x, { type: 'sawtooth', f0: 120, f1: 240, d: 0.17, g: 0.16, a: 0.05 });
      S.hiss(c, x, { type: 'highpass', f0: 1800, t: 0.15, d: 0.03, g: 0.9, a: 0.001 });
      S.tone(c, x, { f0: 260, f1: 46, t: 0.15, d: 0.3, g: 0.95, a: 0.002 });
      ring(
        c,
        o,
        spits(0.6, 500, 60, u => Math.pow(1 - u, 1.6), 0.9),
        0.16,
        hull(211, 0.8),
      );
      ring(
        c,
        x,
        spits(0.65, 420, 50, u => 0.8 * Math.pow(1 - u, 1.4), 0.75),
        0.16,
        AIR,
      );
    }),
  // 電漿球在空中：兩秒的循環，頭尾用同一段接起來
  arc_fly: async () => {
    const b = await S.render(2.25, (c: any, o: any) => {
        const x = S.drive(c, o, 1.8);
        ring(
          c,
          x,
          spits(2.25, 110, 110, () => 0.6 + 0.4 * Math.random(), 0.92),
          0,
          AIR,
        );
        ring(
          c,
          x,
          spits(2.25, 60, 60, () => 0.8, 0.9),
          0,
          hull(180, 0.35),
        );
        S.osc(c, x, 'sawtooth', 120, 0.07);
        S.osc(c, x, 'sawtooth', 240.5, 0.04);
      }),
      N = 2 * SR,
      F = b.length - N,
      r = new AudioBuffer({ numberOfChannels: 2, length: N, sampleRate: SR });
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k),
        y = d.slice(0, N);
      for (let i = 0; i < F; i++) {
        const u = i / F;
        y[i] = d[i] * Math.sqrt(u) + d[N + i] * Math.sqrt(1 - u);
      }
      r.copyToChannel(y, k);
    }
    return r;
  },
  arc_zap_1: zap(330),
  arc_zap_2: zap(418),
  arc_zap_3: zap(263),
  // 整條網過載：全部的外殼一起被擊穿，後面是悶雷
  arc_over: () =>
    out(1.9, 2.4, (c, x, o) => {
      S.hiss(c, x, { type: 'highpass', f0: 1500, d: 0.05, g: 1, a: 0.0006 });
      S.hiss(c, x, { f0: 7000, f1: 200, d: 0.35, g: 0.9, a: 0.001 });
      S.tone(c, x, { f0: 170, f1: 32, d: 0.5, g: 0.6, a: 0.001 });
      [147, 236, 391].forEach((f, i) => ring(c, o, spits(1, 1100, 50, u => Math.pow(1 - u, 1.7), 0.8), i * 0.012, hull(f, 0.8))); // prettier-ignore
      ring(
        c,
        x,
        spits(1.1, 1400, 40, u => Math.pow(1 - u, 1.5), 0.6),
        0,
        air(2),
      );
      roll(c, x, 0.08, 1.5, 0.5, 6);
    }),
  // 劈在岩層：很近的雷，一聲脆裂之後碎石被掀開
  arc_strike: () =>
    out(2.2, 2.6, (c, x, o) => {
      for (const t of [0, 0.045, 0.11])
        S.hiss(c, x, { type: 'highpass', f0: 1300, t, d: 0.035, g: 1 - 4 * t, a: 0.0006 });
      S.hiss(c, x, { f0: 9000, f1: 160, d: 0.5, g: 0.95, a: 0.001 });
      S.tone(c, x, { f0: 140, f1: 28, d: 0.7, g: 0.62, a: 0.002 });
      ring(
        c,
        x,
        spits(0.7, 1500, 60, u => Math.pow(1 - u, 1.4), 0.4),
        0,
        air(1.9),
      );
      roll(c, x, 0.06, 1.9, 0.6, 8);
      S.crackle(c, o, { t: 0.12, d: 1, n: 26, g: 0.3 });
    }),
  // 沿海面爬開：連續的爆裂往遠處跑，底下是水被煮開的低吼
  arc_sea: () =>
    out(2.8, 2.4, (c, x, _o) => {
      S.hiss(c, x, { type: 'highpass', f0: 1300, d: 0.04, g: 1, a: 0.0006 });
      S.hiss(c, x, { f0: 8000, f1: 180, d: 0.45, g: 0.85, a: 0.001 });
      S.tone(c, x, { f0: 120, f1: 30, d: 0.8, g: 0.5, a: 0.002 });
      ring(
        c,
        x,
        spits(1.9, 700, 90, u => 0.9 * Math.pow(1 - u, 0.9) + 0.1, 0.85, 60),
        0.02,
        air(3),
      );
      S.hiss(c, x, { type: 'bandpass', f0: 420, f1: 900, q: 0.8, t: 0.1, d: 1.9, g: 0.5, a: 0.3 });
      roll(c, x, 0.15, 2.4, 0.5, 9);
    }),
};
