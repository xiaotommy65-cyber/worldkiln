/* ───────────── 長槍打出來的電漿 ─────────────
   一圈震波、飛行尾跡、地上的裂紋、炸開的光柱，都是 plasma.ts 的光帶，所以同時出現也只算一次繪圖。
   只有畫面：何時命中、傷多少在 src/sim/melee.ts。重播（replay.ts）也用同一套。 */
import type { P3 } from '../sim/math';
import { CALM, PI, TAU, V3, clamp, lerp, rnd, sstep } from './core';
import { camera } from './render';
import { fx, toWorld } from './fx';
import { entities } from './range';
import { P, plasma } from './plasma';

/** 一圈往外張開的震波：圓心 c、垂直於 d、半徑 r0 → r1，歷時 T 秒 */
export function shock(c: P3, d: P3, r0: number, r1: number, T: number, heat: number, a = 1) {
  const C = new V3().copy(c as V3),
    D = new V3().copy(d as V3).normalize(),
    h = rnd(0, 50);
  let t = 0;
  entities.push((_: number, rd: number) => {
    if ((t += rd) > T) return false;
    const x = 1 - Math.pow(1 - t / T, 2.4);
    plasma.ring(C, D, lerp(r0, r1, x), a * (1 - t / T), heat, r1 * lerp(0.1, 0.025, x), h);
  });
}

/** 從側面看過去是 1，從頭尾看是 0 */
export const side = (p: P3, d: P3) => {
  const v = new V3().subVectors(camera.position, p as V3).normalize();
  return Math.sqrt(Math.max(0, 1 - v.dot(d as V3) ** 2));
};
/** 飛行尾跡：每幀 add() 一次槍的位置，停了之後自己散掉。兩道螺旋繞著一條亮線 */
export function wake(lv: number, z: number) {
  const H: { p: V3; t: number }[] = [],
    LIFE = 0.2 + 0.07 * lv,
    a = new V3(),
    d = new V3(),
    more = lv > 1 ? 3 : 2;
  let now = 0,
    size = z;
  entities.push((dt: number) => {
    now += dt;
    while (H.length && now - H[0].t > LIFE) H.shift();
    if (H.length < 2) return H.length || now < 0.1 ? undefined : false;
    d.subVectors(H[H.length - 1].p, H[0].p);
    if (d.lengthSq() < 1e-9) return;
    const [u, w] = plasma.side(d.normalize()).map(o => o.clone()),
      on = (s: number, o: V3) => {
        const x = s * (H.length - 1),
          i = Math.min(H.length - 2, Math.floor(x));
        return o.lerpVectors(H[i].p, H[i + 1].p, x - i);
      };
    let fade = 1 - sstep(0, LIFE, now - H[H.length - 1].t);
    // 從正後方看去整條疊在一點，要收暗，否則是一大團白
    fade *= lerp(0.3, 1, side(H[H.length - 1].p, d));
    plasma.strip(P.TRAIL, 0.9 * fade, 2, s => (0.006 + 0.004 * lv) * size * (0.3 + s), on, 30);
    for (let j = 1; j < more; j++)
      plasma.strip(
        P.TRAIL,
        0.7 * fade,
        1,
        s => (0.004 + 0.003 * lv) * size * (1.5 - s),
        (s, o) => {
          const q = s * 3.2 * TAU - now * 14 + j * PI,
            r = (0.016 + 0.012 * lv) * size * (1.6 - s) * sstep(1, 0.86, s);
          on(s, a);
          return o
            .copy(a)
            .addScaledVector(u, Math.cos(q) * r)
            .addScaledVector(w, Math.sin(q) * r);
        },
        30 + j,
      );
  });
  return (p: P3, k: number) => {
    size = k;
    H.push({ p: new V3().copy(p as V3), t: now });
  };
}

/** 插在地上時往外爬的裂紋。n 是命中點（星球座標）；回傳每幀要呼叫的畫法，x 是蓄壓到幾成 */
export function crackle(n: P3, lv: number) {
  const NODE = 9,
    c = new V3().copy(n as V3).normalize(),
    [u, w] = plasma.side(c).map(o => o.clone()),
    main = 5 + lv,
    lines: { p: V3[]; from: number; w: number }[] = [],
    // 在切平面上走，再推回球面上
    at = (x: number, y: number) =>
      c.clone().addScaledVector(u, x).addScaledVector(w, y).normalize().multiplyScalar(1.0035),
    walk = (x: number, y: number, a: number, L: number) => {
      const p = [at(x, y)];
      for (let i = 1; i < NODE; i++) {
        a += rnd(-0.62, 0.62);
        x += (Math.cos(a) * L) / NODE;
        y += (Math.sin(a) * L) / NODE;
        p.push(at(x, y));
      }
      return p;
    };
  for (let i = 0; i < main; i++) {
    const a = ((i + rnd(-0.3, 0.3)) / main) * TAU,
      L = (0.17 + 0.07 * lv) * rnd(0.7, 1.25),
      p = walk(0, 0, a, L);
    lines.push({ p, from: 0, w: 1 });
    if (i % 2) continue;
    // 分枝：從主幹中段岔出去
    const k = 3 + (i % 3),
      q = p[k];
    lines.push({
      p: walk(q.dot(u), q.dot(w), a + (i % 4 ? 0.9 : -0.9), L * 0.55),
      from: k / NODE,
      w: 0.6,
    });
  }
  const Q: V3[] = Array.from({ length: NODE }, () => new V3());
  return (x: number, a = 1) => {
    const grow = 1 - Math.pow(1 - Math.min(1, x / 0.8), 2),
      // 越接近爆發閃得越快；最後一小段光往內縮、變暗，讓炸開更亮
      beat = CALM ? 0.8 : 0.72 + 0.28 * Math.sin(TAU * (2.5 * x + 7 * x * x * x)),
      suck = sstep(0.88, 1, x),
      k = a * lerp(0.6, 1.6, x) * beat * (1 - 0.7 * suck);
    lines.forEach((l, j) => {
      const g = clamp((grow - l.from) / (1 - l.from), 0, 1) * (1 - 0.45 * suck);
      if (g < 0.02) return;
      l.p.forEach((p, i) => Q[i].copy(toWorld(p)));
      plasma.strip(
        P.CRACK,
        k * (0.5 + 0.5 * l.w),
        lerp(0.3, 1.1, x),
        s => (0.011 + 0.009 * x) * l.w * (1.12 - s),
        (s, o) => {
          const y = s * g * (NODE - 1),
            i = Math.min(NODE - 2, Math.floor(y));
          return o.lerpVectors(Q[i], Q[i + 1], y - i);
        },
        j,
      );
    });
  };
}

/** 光柱：從命中點往外噴，外面繞著光流、地面推開兩圈震波。滿三段時背面也噴一道 */
export function pillar(n: P3, lv: number, k = 1) {
  const c = new V3().copy(n as V3).normalize(),
    T = 0.62 + 0.16 * lv,
    W = (0.02 + 0.011 * lv) * (0.6 + 0.4 * k),
    L = 1.1 + 0.6 * lv,
    crack = crackle(n, lv);
  let t = 0;
  if (!CALM) fx.pull = Math.max(fx.pull, 0.2 * lv);
  entities.push((_: number, rd: number) => {
    if ((t += rd) > T + 0.18) return false;
    const d = toWorld(c),
      [u, w] = plasma.side(d).map(o => o.clone()),
      // 一道光柱：a 強度、x 過了幾成、o 方向（1 正面、-1 背面）、b 粗細
      beam = (x: number, o: number, b: number, coils: number) => {
        if (x <= 0 || x >= 1) return;
        const rise = 1 - Math.pow(1 - Math.min(1, x / 0.16), 3),
          a = 1 - sstep(0.45, 1, x),
          fat = W * b * (0.35 + 0.65 * rise) * (1 - 0.82 * sstep(0.35, 1, x)),
          len = L * rise;
        plasma.strip(
          P.BEAM,
          a,
          2,
          s => fat * (1 + 0.9 * Math.pow(1 - s, 14)),
          (s, p) => p.copy(d).multiplyScalar(o * (0.99 + len * s)),
          o + 5,
        );
        for (let j = 0; j < coils; j++)
          plasma.strip(
            P.FLOW,
            0.6 * a,
            j % 2 ? 1 : 0.1,
            fat * 0.3,
            (s, p) => {
              const q = s * 2.6 * TAU - t * 9 + (j * TAU) / coils,
                r = fat * (1.0 + 0.45 * Math.sin(s * 9 + j * 2 - t * 5)) + W * 0.5 * x;
              return p
                .copy(d)
                .multiplyScalar(o * (0.995 + len * 0.8 * s))
                .addScaledVector(u, Math.cos(q) * r)
                .addScaledVector(w, Math.sin(q) * r);
            },
            j + 40,
          );
        // 貼著球面推開的震波：半徑用角度算，才會沿著星球彎
        for (let j = 0; j < (o > 0 ? 2 : 1); j++) {
          const y = clamp((x - j * 0.1) / 0.62, 0, 1),
            th = lerp(0.04, o > 0 ? 0.42 + 0.1 * lv : 1.25, 1 - Math.pow(1 - y, 2)),
            R = 1.012 + 0.05 * j * y + (o < 0 ? 0.1 * y : 0);
          plasma.strip(
            P.RING,
            (1 - y) * (1.1 - 0.4 * j),
            j ? 1 : 0,
            lerp(0.012, 0.03, y),
            (s, p) =>
              p
                .copy(d)
                .multiplyScalar(o * Math.cos(th) * R)
                .addScaledVector(u, Math.cos(s * TAU) * Math.sin(th) * R)
                .addScaledVector(w, Math.sin(s * TAU) * Math.sin(th) * R),
            j + 60,
          );
        }
      };
    beam(t / T, 1, 1, 1 + lv);
    if (lv > 2) beam((t - 0.16) / T, -1, 0.7, 1);
    crack(0.8, 1.3 * (1 - sstep(0, 0.5, t / T)));
  });
}
