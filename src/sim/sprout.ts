/* 哪一格真的長了東西。ground-prop.vert 每個頂點都會判斷「這格是空的」，但沒長東西的格子頂點照樣要算：
   內建顯示卡一格畫面要多花七、八毫秒。所以先在這裡用同樣的公式篩過，只把有東西的格子交出去。
   條件一律比著色器寬一點點，最後仍由著色器決定，所以不會少畫。 */
import { CELL, hash2 } from './ground';
import type { Patch } from './ground';

export type Kind = 'town' | 'pine' | 'leafy' | 'stone' | 'car';
export interface Plot {
  kind: Kind;
  /** 一格幾公尺、亂數種子 */
  L: number;
  seed: number;
  /** 著色器的 uKind */
  k: ArrayLike<number>;
}
/** 這一帶的資料：腳下讀回來的細格、整個地區的粗圖（高度、海、城市、焦黑），和斑駁的雜訊 */
export interface Land {
  patch: Patch | null;
  map: Float32Array | null;
  n: number;
  cell: number;
  /** 一塊地多寬 */
  lot: number;
  noise: Float32Array | null;
}
const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 把一張 n 格見方圖的第 k 個數字縮成 1/4 寬（和貼圖的第二層縮圖一樣） */
export function shrink(d: ArrayLike<number>, n: number, k: number) {
  const m = n / 4,
    o = new Float32Array(m * m);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o[(j >> 2) * m + (i >> 2)] += d[(j * n + i) * 4 + k] / 16;
  return o;
}
function noise(d: Float32Array, u: number, v: number) {
  const m = Math.sqrt(d.length),
    x = u * m - 0.5,
    y = v * m - 0.5,
    i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    at = (a: number, b: number) => d[((j + b) & (m - 1)) * m + ((i + a) & (m - 1))];
  return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g;
}
/** 粗圖上這附近最像城市的程度：細格的城市不會比它高 */
function town(l: Land, x: number, z: number) {
  const u = Math.floor(x / l.cell + l.n / 2),
    v = Math.floor(z / l.cell + l.n / 2);
  let t = 0;
  for (let j = v - 1; j < v + 2; j++)
    for (let i = u - 1; i < u + 2; i++)
      t = i < 0 || j < 0 || i >= l.n || j >= l.n ? 1 : Math.max(t, l.map![(j * l.n + i) * 4 + 2]);
  return t;
}
/** 第 (i, j) 格長不長：0 沒有、1 有、2 還不知道（資料還沒讀到，先當作有） */
export function sprout(p: Plot, l: Land, i: number, j: number): 0 | 1 | 2 {
  const { L, seed, k } = p,
    r = hash2(i, j, seed);
  let x = (i + 0.5) * L,
    z = (j + 0.5) * L;
  if (p.kind === 'town') {
    if (!l.map) return 2;
    return r[0] < step(0.1, 0.75, town(l, x, z) + 0.06) * k[0] ? 1 : 0;
  }
  if (p.kind === 'car') {
    if (!l.map) return 2;
    if (r[0] > 0.62) return 0;
    const q = hash2(i, j, seed + 21),
      side = q[0] < 0.5 ? -2.75 : 2.75,
      up = (i & 1) === 0;
    if (up) {
      x = Math.floor(i * 0.5 + 0.25) * l.lot + side;
      z += (q[1] - 0.5) * 12;
    } else {
      z = Math.floor(j * 0.5 + 0.25) * l.lot + side;
      x += (q[1] - 0.5) * 12;
    }
    const w = (up ? z : x) / l.lot + 0.5;
    if (Math.abs(w - Math.floor(w) - 0.5) * l.lot < 8.4) return 0;
    return town(l, x, z) + 0.06 < 0.42 ? 0 : 1;
  }
  x += (r[0] - 0.5) * L * 0.85;
  z += (r[1] - 0.5) * L * 0.85;
  const t = l.patch;
  if (!t || !l.noise) return 2;
  const a = Math.floor(x / CELL) - t.x,
    b = Math.floor(z / CELL) - t.z;
  if (a < 0 || b < 0 || a > t.n - 2 || b > t.n - 2) return 2;
  const o = (b * t.n + a) * 4,
    h = t.d[o],
    ct = t.d[o + 2],
    luck = hash2(i, j, seed + 9)[0];
  if (h < 0.98) return 0;
  if (p.kind === 'leafy' && ct > 0.415) {
    // 行道樹：只有靠近馬路的才會被挪到人行道上
    const u = Math.abs(x - Math.floor(x / l.lot + 0.5) * l.lot),
      v = Math.abs(z - Math.floor(z / l.lot + 0.5) * l.lot);
    return luck <= 0.56 * k[0] && Math.min(u, v) < 6.05 && Math.max(u, v) > 8.95 ? 1 : 0;
  }
  if (ct > 0.105) return 0;
  const s = Math.hypot(t.d[o + 4] - h, t.d[o + t.n * 4] - h) / CELL;
  if (p.kind === 'stone') return luck > 0.36 * k[0] * (0.3 + s) + 0.004 ? 0 : 1;
  const w = hash2(Math.floor(x / 170), Math.floor(z / 170), 77),
    wood = step(0.25, 0.7, noise(l.noise, x / 1300, z / 1300) * 1.3 - 0.28 + (w[0] - 0.5) * 0.2 + 0.03),
    alt = step(40, 230, h + (w[1] - 0.5) * 160),
    ok = wood * step(0.75, 0.45, s) * step(3, 9, h) * step(k[2], k[2] * 0.6, h) * k[0];
  return luck >
    (p.kind === 'pine'
      ? ok * alt
      : Math.max(ok * (1 - 0.85 * alt), 0.1 * k[0] * step(3, 9, h) * step(1, 0.5, s) * step(k[2] * 1.5, k[2], h))) +
      0.01
    ? 0
    : 1;
}
/** 記住算過的格子：走動時只算新進來的 */
export class Sown {
  private id = new Int32Array(128 * 128).fill(-1);
  private v = new Uint8Array(128 * 128);
  constructor(readonly plot: Plot) {}
  clear() {
    this.id.fill(-1);
  }
  has(l: Land, i: number, j: number) {
    const o = ((j & 127) << 7) | (i & 127),
      k = ((i & 0x7fff) << 16) | (j & 0xffff);
    if (this.id[o] === k) return this.v[o];
    const v = sprout(this.plot, l, i, j);
    if (v < 2) {
      this.id[o] = k;
      this.v[o] = v;
    }
    return v;
  }
}
