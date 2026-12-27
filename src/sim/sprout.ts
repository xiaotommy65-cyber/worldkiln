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
      wide = (n: number) => (n & 3 ? 1 : 8.75 / 2.75),
      up = (i & 1) === 0;
    if (up) {
      x = Math.floor(i * 0.5 + 0.25) * l.lot + side * wide(Math.floor(i * 0.5 + 0.25));
      z += (q[1] - 0.5) * 12;
    } else {
      z = Math.floor(j * 0.5 + 0.25) * l.lot + side * wide(Math.floor(j * 0.5 + 0.25));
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

/* ── 遠景 ──
   近處的樹與房子是精細的模型，只鋪到幾百公尺；再遠用便宜的替身，鋪到好幾公里，世界才不會在眼前長出來。
   一大塊一大塊地算（每塊 16×16 或 8×8 格），走到哪算到哪；每塊裡大的排前面，越遠只取前面幾個，小的先消失。 */
export interface Chunk {
  /** 中心，公尺 */
  x: number;
  z: number;
  /** 每個 [第幾格, 第幾格]，照大小由大到小 */
  at: Float32Array;
  /** 對應的大小 0–1 */
  size: Float32Array;
}
/** 粗圖上的高度 */
function high(l: Land, x: number, z: number) {
  const u = Math.min(l.n - 1.01, Math.max(0, x / l.cell + l.n / 2 - 0.5)),
    v = Math.min(l.n - 1.01, Math.max(0, z / l.cell + l.n / 2 - 0.5)),
    i = Math.floor(u),
    j = Math.floor(v),
    f = u - i,
    g = v - j,
    d = l.map!,
    o = (j * l.n + i) * 4,
    p = o + l.n * 4;
  return (d[o] * (1 - f) + d[o + 4] * f) * (1 - g) + (d[p] * (1 - f) + d[p + 4] * f) * g;
}
/** 遠處的一塊：條件比著色器寬，最後由著色器決定 */
export function chunk(p: Plot, l: Land, ci: number, cj: number, n: number): Chunk {
  const { L, seed, k } = p,
    W = n * L,
    x0 = (ci + 0.5) * W,
    z0 = (cj + 0.5) * W,
    out: [number, number, number][] = [],
    done = (): Chunk => {
      out.sort((a, b) => b[2] - a[2]);
      return {
        x: x0,
        z: z0,
        at: Float32Array.from(out.flatMap(o => [o[0], o[1]])),
        size: Float32Array.from(out, o => o[2]),
      };
    };
  let hot = 0,
    cold = 1;
  for (const a of [-0.5, 0, 0.5])
    for (const b of [-0.5, 0, 0.5]) {
      const t = town(l, x0 + a * W, z0 + b * W);
      hot = Math.max(hot, t);
      cold = Math.min(cold, t);
    }
  const h = high(l, x0, z0),
    city = step(0.1, 0.75, hot + 0.06) * k[0];
  if (p.kind === 'town' ? city <= 0 : h < -90) return done();
  const alt = (w: number, d: number) => step(40, 230, h + d + (w - 0.5) * 160),
    top = step(k[2], k[2] * 0.6, h - 90),
    shrub = 0.1 * k[0] * step(k[2] * 1.5, k[2], h - 90);
  for (let j = cj * n; j < (cj + 1) * n; j++)
    for (let i = ci * n; i < (ci + 1) * n; i++) {
      const r = hash2(i, j, seed);
      if (p.kind === 'town') {
        if (r[0] < city) out.push([i, j, r[1]]);
        continue;
      }
      const q = hash2(i, j, seed + 9);
      if (p.kind === 'stone') {
        if (q[0] < 0.4 * k[0]) out.push([i, j, q[1]]);
        continue;
      }
      if (q[0] > k[0] + 0.01) continue;
      const x = (i + 0.5 + (r[0] - 0.5) * 0.85) * L,
        z = (j + 0.5 + (r[1] - 0.5) * 0.85) * L;
      if (p.kind === 'leafy' && hot > 0.3 && q[0] <= 0.56 * k[0]) {
        const u = Math.abs(x - Math.floor(x / l.lot + 0.5) * l.lot),
          v = Math.abs(z - Math.floor(z / l.lot + 0.5) * l.lot);
        if (Math.min(u, v) < 6.05 && Math.max(u, v) > 8.95) {
          out.push([i, j, q[1]]);
          continue;
        }
      }
      if (cold > 0.4) continue;
      const w = hash2(Math.floor(x / 170), Math.floor(z / 170), 77),
        wood =
          step(0.25, 0.7, noise(l.noise!, x / 1300, z / 1300) * 1.3 - 0.28 + (w[0] - 0.5) * 0.2 + 0.03) * k[0] * top;
      if (
        q[0] <=
        (p.kind === 'pine' ? wood * alt(w[1], 90) : Math.max(wood * (1 - 0.85 * alt(w[1], -90)), shrub)) + 0.01
      )
        out.push([i, j, q[1]]);
    }
  return done();
}
/** 大小 s 的東西看得到多遠：大的遠、小的近。著色器用同一條 */
export const reach = (s: number, near: number, far: number) => near + (far - near) * s;

/** 一種遠景：記住附近算好的每一塊，走動時由近到遠補 */
export class Vista {
  live = new Map<string, Chunk>();
  private todo: [number, number][] = [];
  private at = '';
  constructor(
    readonly plot: Plot,
    /** 一塊幾格、最小的看得到多遠、最大的看得到多遠 */
    readonly n: number,
    readonly near: number,
    readonly far: number,
  ) {}
  clear() {
    this.live.clear();
    this.todo = [];
    this.at = '';
  }
  /** 補算，做到 more() 說停為止。回傳還有沒有沒算完的 */
  grow(l: Land, x: number, z: number, more: () => boolean) {
    if (!l.map || !l.noise) return true;
    const W = this.n * this.plot.L,
      i0 = Math.floor(x / W),
      j0 = Math.floor(z / W),
      R = Math.ceil(this.far / W) + 1,
      key = i0 + ',' + j0;
    if (key !== this.at) {
      this.at = key;
      this.todo = [];
      for (const [k, c] of this.live) if (Math.hypot(c.x - x, c.z - z) > this.far + W * 4) this.live.delete(k);
      for (let j = -R; j <= R; j++)
        for (let i = -R; i <= R; i++)
          if (Math.hypot(i, j) <= R && !this.live.has(i0 + i + ',' + (j0 + j))) this.todo.push([i, j]);
      this.todo.sort((a, b) => Math.hypot(b[0], b[1]) - Math.hypot(a[0], a[1]));
      this.todo = this.todo.map(([i, j]) => [i0 + i, j0 + j]);
    }
    while (this.todo.length && more()) {
      const [i, j] = this.todo.pop()!;
      this.live.set(i + ',' + j, chunk(this.plot, l, i, j, this.n));
    }
    return this.todo.length > 0;
  }
  /** 把看得到的格子寫進 out，回傳幾個。see 說這一塊（中心、半徑）在不在畫面裡 */
  fill(out: Float32Array, x: number, z: number, see: (x: number, z: number, r: number) => boolean, max = Infinity) {
    const r = this.n * this.plot.L * 0.71;
    let n = 0;
    for (const c of this.live.values()) {
      if (!c.size.length) continue;
      const d = Math.max(0, Math.hypot(c.x - x, c.z - z) - r);
      if (d > Math.min(this.far, max) || !see(c.x, c.z, r)) continue;
      const s = (d - this.near) / (this.far - this.near);
      let m = c.size.length;
      if (s > 0) {
        let a = 0;
        while (a < m) {
          const b = (a + m) >> 1;
          if (c.size[b] >= s) a = b + 1;
          else m = b;
        }
      }
      m = Math.min(m, (out.length - n) >> 1);
      if (m <= 0) continue;
      out.set(m === c.size.length ? c.at : c.at.subarray(0, m * 2), n);
      n += m * 2;
    }
    return n / 2;
  }
}
