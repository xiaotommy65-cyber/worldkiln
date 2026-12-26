/* ───────────── 伴星 ─────────────
   氣態巨行星身邊的大衛星：和一般行星一樣可以飛過去、可以炸，抬頭就是佔滿半邊天的巨行星。
   （moon.ts 的衛星是打得下來的小石頭，兩者不同。）
   全部由獨立的雜湊決定，接在 planetsOf() 的結果後面：原本的行星、順序與存檔代號一個都不變。 */
import { type Saved, at, orbitAt, prefix, retype, spawn, typeOf, type Orbit, type Planet, type Star } from './galaxy';
import { girth } from './size';
import { mix32, prng, TAU, type P3 } from './math';

/** 一個恆星系最多幾顆 */
export const WARDS = 3;
/** 離巨行星多遠（巨行星半徑的倍數）。星環外緣是 2.25 */
const NEAR = [2.75, 0.35],
  WIDE = [4.3, 0.7];
/** 型態與機率 */
const MIX: [string, number][] = [
  ['terra', 0.24],
  ['ocean', 0.14],
  ['ice', 0.24],
  ['lava', 0.2],
  ['crystal', 0.08],
  ['rock', 0.1],
];
/** 母星系固定兩顆 */
const HOME = [
  { name: '小盞', type: 'terra', R: 0.95 },
  { name: '殘燼', type: 'lava', R: 0.62 },
];

/** 這個恆星系的伴星。y 是 planetsOf() 的結果；saved(第幾顆) 是存檔裡的紀錄，編號接在行星後面 */
export function wardsOf(s: Star, y: Planet[], saved: Saved = () => undefined): Planet[] {
  const L: Planet[] = [];
  y.forEach((h, i) => {
    if (typeOf(h).id !== 'gas') return;
    const r = prng(mix32(s.seed, 211, i, 47, 19)),
      n = s.home ? 2 : r() < 0.45 ? 2 : 1;
    for (let k = 0; k < n && L.length < WARDS; k++) {
      let q = r(),
        id = MIX.find(([, w]) => (q -= w) < 0)?.[0] || 'rock';
      if (s.home) id = HOME[k].type;
      const old = saved(y.length + L.length)?.k;
      if (old !== undefined && at(old) >= 0) id = old;
      const [lo, w] = k ? WIDE : NEAR,
        a = h.R * (lo + w * r()),
        p = spawn(s, 'rock', prefix(r), a, r);
      retype(p, at(id), r);
      p.host = h;
      p.kind = h.name + '的衛星';
      p.R = s.home ? HOME[k].R : Math.min(0.5 + 0.5 * r(), (h.R0 || h.R) * 0.14);
      p.tough *= girth(p);
      if (s.home) p.name = HOME[k].name;
      p.ring = false;
      p.pop *= 0.12;
      p.st.alive = p.pop;
      p.e = 0.01 * r();
      // 星環是一片薄盤，軌道面斜一點才看得到環面
      p.inc = (r() < 0.5 ? -1 : 1) * (0.16 + 0.16 * r());
      p.T = 5400 * Math.pow(a / h.R / 2.75, 1.5);
      // 一開始都在向陽的那一側，看得到巨行星亮著的一面
      const o = orbitAt(h, 0);
      p.w = 0;
      p.M0 = (Math.atan2(-o.z, -o.x) + (r() - 0.5) * 1.6 + k * 0.9 + TAU * 2) % TAU;
      L.push(p);
    }
  });
  return L;
}
/** 走訪與排列的順序：伴星緊跟在自己的巨行星後面 */
export const tourOf = <T extends { host?: unknown }>(y: T[]): T[] =>
  y.filter(p => !p.host).flatMap(p => [p, ...y.filter(q => q.host === p)]);
/** 在恆星系裡的位置：伴星要加上巨行星的位置 */
export function placeAt(p: Orbit & { host?: Orbit }, t: number): P3 {
  const o = orbitAt(p, t);
  if (!p.host) return o;
  const h = orbitAt(p.host, t);
  return { x: o.x + h.x, y: o.y + h.y, z: o.z + h.z };
}
/** 同一家：巨行星與它的伴星，或同一顆巨行星的兩顆伴星 */
export const kin = (a: Planet, b: Planet) => a !== b && (a.host || a) === (b.host || b);

/** 抵達伴星時鏡頭站的方向：巨行星要在畫面裡、從伴星後面露出來，伴星又要照得到光。
    g 是往巨行星的方向、sun 是往恆星的方向（單位向量）。兩者湊不起來（日食的位置）就回傳 null */
export function vista(g: P3, sun: P3, tall: boolean): P3 | null {
  const l = Math.hypot(g.x, g.z) || 1,
    side = { x: -g.z / l, z: g.x / l },
    a = tall ? 0.2 : 0.46;
  let best: P3 | null = null,
    m = -0.25;
  for (const k of [-1, 1]) {
    const x = -g.x * Math.cos(a) + side.x * k * Math.sin(a),
      z = -g.z * Math.cos(a) + side.z * k * Math.sin(a),
      y = -g.y - (tall ? 0.24 : 0.1),
      n = Math.hypot(x, y, z),
      lit = (x * sun.x + y * sun.y + z * sun.z) / n;
    if (lit > m) {
      m = lit;
      best = { x: x / n, y: y / n, z: z / n };
    }
  }
  return best;
}
