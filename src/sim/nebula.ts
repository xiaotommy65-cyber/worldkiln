/* ───────────── 星雲與超新星殘骸 ─────────────
   放在銀河裡真正的位置上：遠看是天上的一塊雲，飛進去整片天空都是它。
   全部由獨立的座標雜湊決定，不取用恆星與行星的亂數，所以原本的宇宙一顆都不會變。
   超新星殘骸的中心一定是附近本來就有的脈衝星或磁星；其他星雲在靠近中心的地方挑一顆現成的恆星當目的地。
   天空怎麼畫在 src/shaders/lib-nebula.glsl，由 universe.ts 的 skyJob 烤進天空貼圖。 */
import { NEBULAE, SPOTS } from '../data/nebulae';
import { HOME, LV, cellStars, galaxy, info, type Star } from './galaxy';
import { type P3, TAU, mix32, prng, sstep } from './math';
import type { RGB } from './planet-type';

export interface NebulaKind {
  /** 不要改名 */
  id: string;
  name: string;
  /** 星圖上的一句介紹 */
  note: string;
  chance: number;
  /** 半徑（光年）：最小、再加多少 */
  R: [number, number];
  /** 外圍、內部、最亮的細絲 */
  col: [RGB, RGB, RGB];
  /** 0 是蓬鬆的雲、1 是一絲一絲的 */
  fil: number;
  /** 中間被吹空多大（半徑的比例） */
  hole: number;
  /** 1 是薄薄一層外殼（超新星殘骸） */
  shell: number;
  /** 擋住後面星光的黑色塵埃 */
  dust: number;
  /** 發光的氣體有多濃 */
  thick: number;
  /** 紋路的粗細，越大越細 */
  freq: number;
}
export interface NebulaSpot {
  id: string;
  name: string;
  kind: string;
  at: [number, number, number];
  R: number;
}
export interface Nebula extends P3 {
  id: string;
  name: string;
  kind: NebulaKind;
  R: number;
  seed: P3;
  /** 裡面的一顆恆星：要去這片星雲就是飛去那裡 */
  heart: Star;
}
/** 一格多大（光年）；再遠的就看不到了 */
const S = 1100;
export const FAR = 2 * S;
const A = '緋青玄素霽紺墨黛縹茜蒼琥銀霜煙金',
  B = '紗幕帆羽潮簾';
const sum = NEBULAE.reduce((n, k) => n + k.chance, 0);

/** 離 c 最近、ok 說可以的恆星。只看最近三格內的小恆星 */
function nearest(c: P3, l: number, ok: (s: Star) => boolean): Star | undefined {
  const L: Star[] = [],
    I = [c.x, c.y, c.z].map(v => Math.floor(v / LV[l].S));
  for (let x = -1; x < 2; x++)
    for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) cellStars(l, I[0] + x, I[1] + y, I[2] + z, L);
  let b: Star | undefined,
    m = 1e9;
  for (const s of L) {
    const d = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z);
    if (d < m && ok(s)) {
      m = d;
      b = s;
    }
  }
  return b;
}
function make(id: string, name: string, kind: NebulaKind, c: P3, R: number, seed: number): Nebula | null {
  const r = prng(seed),
    dead = (s: Star) => ['pulsar', 'magnetar'].includes(info(s).kind || ''),
    a = r() * TAU,
    // 目的地偏離中心一點，四面的雲才有遠有近
    p = kind.shell
      ? c
      : { x: c.x + Math.cos(a) * R * 0.22, y: c.y + (r() - 0.5) * R * 0.2, z: c.z + Math.sin(a) * R * 0.22 },
    heart = kind.shell ? nearest(c, 1, dead) || nearest(c, 2, dead) : nearest(p, 1, s => !info(s).kind);
  if (!heart) return null;
  const at = kind.shell ? heart : c;
  return {
    id,
    name,
    kind,
    x: at.x,
    y: at.y,
    z: at.z,
    R,
    seed: { x: r() * 60, y: r() * 60, z: r() * 60 },
    heart,
  };
}
const fixed: Nebula[] = [];
const spots = () => {
  if (!fixed.length)
    SPOTS.forEach((s, i) => {
      const n = make(
        s.id,
        s.name,
        NEBULAE.find(k => k.id === s.kind)!,
        { x: HOME.x + s.at[0], y: HOME.y + s.at[1], z: HOME.z + s.at[2] },
        s.R,
        mix32(i, 401, 7, 3, 9),
      );
      if (n) fixed.push(n);
    });
  return fixed;
};
const cells = new Map<string, Nebula | null>();
/** 一格最多一座 */
function cell(ix: number, iz: number): Nebula | null {
  const key = ix + ':' + iz;
  let n = cells.get(key);
  if (n !== undefined) return n;
  if (cells.size > 400) cells.clear();
  const r = prng(mix32(ix, iz, 409, 23, 71)),
    x = (ix + 0.15 + 0.7 * r()) * S,
    z = (iz + 0.15 + 0.7 * r()) * S,
    y = (r() + r() - 1) * 130,
    q = r();
  let w = r() * sum;
  const kind = NEBULAE.find(k => (w -= k.chance) < 0) || NEBULAE[0],
    R = kind.R[0] + r() * kind.R[1],
    name = A[(r() * A.length) | 0] + B[(r() * B.length) | 0] + (kind.shell ? '遺骸' : '星雲');
  n = null;
  // 跟著旋臂走；母星系附近留給 SPOTS
  if (q < 0.25 + galaxy(x, 0, z) * 0.9 && galaxy(x, 0, z) > 0.03 && Math.hypot(x - HOME.x, z - HOME.z) > 900)
    n = make(key, name, kind, { x, y, z }, R, mix32(ix, iz, 419, 5, 13));
  cells.set(key, n);
  return n;
}
/** 天空上看得到的星雲，看起來最大的排前面。k 是有多清楚（0–1） */
export function nebulaeNear(g: P3): { n: Nebula; d: number; k: number }[] {
  const L = [...spots()],
    ix = Math.floor(g.x / S),
    iz = Math.floor(g.z / S);
  for (let i = -2; i < 3; i++)
    for (let j = -2; j < 3; j++) {
      const n = cell(ix + i, iz + j);
      if (n) L.push(n);
    }
  return L.map(n => {
    const d = Math.hypot(n.x - g.x, n.y - g.y, n.z - g.z);
    return { n, d, k: sstep(FAR, FAR * 0.65, d) * sstep(0.02, 0.05, n.R / Math.max(d, 1)) };
  })
    .filter(o => o.k > 0)
    .sort((a, b) => b.n.R / b.d - a.n.R / a.d);
}
/** 站在這裡，人在哪一座星雲裡 */
export const nebulaAt = (g: P3): Nebula | null => nebulaeNear(g).find(o => o.d < o.n.R * 0.9)?.n || null;
/** 這顆恆星是不是某座星雲的目的地 */
export const nebulaOf = (s: Star): Nebula | undefined =>
  nebulaeNear(s).find(o => o.d < o.n.R && o.n.heart.id === s.id)?.n;
