/* 腳下的地。地面和太空看到的星球是同一份資料（ground-field.frag 從星球的貼圖取樣，再往下補細溝與凹凸），
   顯示卡算好之後讀回機甲周圍的一小塊放在這裡，走路、落地、碰撞都問它。算法和 ground.vert 一樣，腳才會踩在看得到的地面上。
   單位是公尺，x 往東、z 往南、y 朝上，海面是 0。 */

/** 一顆星球在地面上的半徑（公尺）。刻意縮小：太空看到的海岸到山腳，真的跑得到 */
export const GLOBE = 60000;
/** 高度圖一格幾公尺 */
export const CELL = 16;
/** 近處凹凸疊兩層：[重複一次的長度, 起伏幾公尺, 轉過的角度的餘弦、正弦]。著色器也讀這一份 */
export const GRAIN = [
  [420, 15, 1, 0],
  [1730, 38, 0.8, 0.6],
] as const;
/** 走在水裡最深踩到哪，再深就半浮著 */
const WADE = -6;

/** 從顯示卡讀回來的一小塊：n 格見方，左上角是第 (x, z) 格 */
export interface Patch {
  n: number;
  x: number;
  z: number;
  /** 每格 [高度, 粗糙度, 城市多密, 沒用到] */
  d: Float32Array;
}

export class Footing {
  patch: Patch | null = null;
  /** 近處凹凸，m 格見方，只留高度 */
  grain: Float32Array | null = null;
  m = 512;
  /** 沒有海的星球，低於 0 的地方也是地 */
  sea = true;
  private get(x: number, z: number, k: number) {
    const p = this.patch!,
      lim = p.n - 2.001,
      u = Math.min(lim, Math.max(1, x / CELL - 0.5 - p.x)),
      v = Math.min(lim, Math.max(1, z / CELL - 0.5 - p.z)),
      i = Math.min(p.n - 3, Math.floor(u)),
      j = Math.min(p.n - 3, Math.floor(v)),
      f = u - i,
      g = v - j;
    let s = 0;
    for (let q = -1; q < 3; q++) {
      const b = weight(g, q);
      for (let r = -1; r < 3; r++) s += b * weight(f, r) * p.d[((j + q) * p.n + i + r) * 4 + k];
    }
    return s;
  }
  private bump(x: number, z: number) {
    const m = this.m,
      G = this.grain;
    if (!G) return 0;
    const u = x * m - 0.5,
      v = z * m - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      g = v - j,
      at = (a: number, b: number) => G[((j + b) & (m - 1)) * m + ((i + a) & (m - 1))],
      p = at(0, 0) + (at(1, 0) - at(0, 0)) * f,
      q = at(0, 1) + (at(1, 1) - at(0, 1)) * f;
    return p + (q - p) * g;
  }
  /** 地面高度，水底也算 */
  bed(x: number, z: number) {
    if (!this.patch) return 0;
    const r = this.get(x, z, 1);
    let h = this.get(x, z, 0);
    for (const [L, k, c, s] of GRAIN) h += r * k * this.bump((c * x - s * z) / L, (s * x + c * z) / L);
    return h;
  }
  /** 踩得到的高度 */
  at(x: number, z: number) {
    return this.sea ? Math.max(WADE, this.bed(x, z)) : this.bed(x, z);
  }
  normal(x: number, z: number, e = 1.5): [number, number, number] {
    const a = (this.at(x + e, z) - this.at(x - e, z)) / (2 * e),
      b = (this.at(x, z + e) - this.at(x, z - e)) / (2 * e),
      l = 1 / Math.hypot(a, 1, b);
    return [-a * l, l, -b * l];
  }
  /** 城市多密。房子長不長照最近的一格算，和著色器一樣 */
  town(x: number, z: number) {
    const p = this.patch;
    if (!p) return 0;
    const i = Math.floor(x / CELL) - p.x,
      j = Math.floor(z / CELL) - p.z;
    return i < 0 || j < 0 || i >= p.n || j >= p.n ? 0 : p.d[(j * p.n + i) * 4 + 2];
  }
}
// 三次 B 樣條：四格的權重，曲面平滑、不會看到一格一格的折線
function weight(f: number, k: number) {
  const g = 1 - f;
  return (
    (k === -1
      ? g * g * g
      : k === 0
        ? 4 - 6 * f * f + 3 * f * f * f
        : k === 1
          ? 4 - 6 * g * g + 3 * g * g * g
          : f * f * f) / 6
  );
}

/** 附近值得去的地方：最近的城市、最近的海邊、最高的山。從 (x, z) 出發，單位公尺 */
export interface Sight {
  id: 'town' | 'sea' | 'peak';
  x: number;
  z: number;
}
export function sights(d: Float32Array, n: number, cell: number, x: number, z: number): Sight[] {
  const best: Partial<Record<Sight['id'], [number, number, number]>> = {},
    put = (id: Sight['id'], s: number, a: number, b: number) => {
      if (!best[id] || s > best[id]![0]) best[id] = [s, a, b];
    },
    mid = (n - 1) / 2,
    i0 = Math.round(x / cell + mid),
    j0 = Math.round(z / cell + mid),
    here = d[(j0 * n + i0) * 4],
    R = Math.floor(16000 / cell);
  for (let j = Math.max(0, j0 - R); j <= Math.min(n - 1, j0 + R); j++)
    for (let i = Math.max(0, i0 - R); i <= Math.min(n - 1, i0 + R); i++) {
      const o = (j * n + i) * 4,
        a = (i - mid) * cell,
        b = (j - mid) * cell,
        l = Math.hypot(a - x, b - z);
      if (l < 700 || l > 16000) continue;
      if (d[o + 1] > 0.8) put('sea', -l, a, b);
      if (d[o + 2] > 0.75) put('town', -l, a, b);
      if (d[o] > here + 220 && d[o + 2] < 0.2) put('peak', d[o] - here - l * 0.06, a, b);
    }
  return (['town', 'peak', 'sea'] as const).filter(k => best[k]).map(id => ({ id, x: best[id]![1], z: best[id]![2] }));
}

/** 整數雜湊，和 lib-ground.glsl 的 hs() 一字不差：看得到的房子才撞得到 */
export const hash2 = (x: number, y: number, s: number): [number, number] => {
  let n = Math.imul(Math.imul(x + s, 1597334673) ^ Math.imul(y + s, 3812015801), 1597334673) >>> 0;
  n = (n ^ (n >>> 15)) >>> 0;
  let m = Math.imul(n, 2246822519) >>> 0;
  m = (m ^ (m >>> 13)) >>> 0;
  return [(n >>> 8) / 16777216, (m >>> 8) / 16777216];
};
export interface Lots {
  lot: readonly [number, number, number, number];
  kind: readonly [number, number, number, number];
}
/** 第 (i, j) 塊地上的房子：寬、深、高；沒有就是 null。和 ground-prop.vert 同一條公式 */
/** 每隔四條路有一條寬的大道，兩旁的房子往後退並窄一點，大機甲才走得過去：這一格往哪邊讓（ground-prop.vert 同一條） */
export const yield4 = (i: number) => ((k: number) => (k === 0 ? 1 : k === 3 ? -1 : 0))(((i % 4) + 4) % 4);
export function house(L: Lots, i: number, j: number, town: number) {
  const s = L.lot[2],
    r = hash2(i, j, s),
    q = hash2(i, j, s + 9),
    t = Math.min(1, Math.max(0, (town - 0.1) / 0.65));
  if (r[0] >= t * t * (3 - 2 * t) * L.kind[0]) return null;
  const small = L.lot[0] < 100,
    a = small ? yield4(i) : 0,
    b = small ? yield4(j) : 0;
  return {
    x: (i + 0.5) * L.lot[0] + a * 4,
    z: (j + 0.5) * L.lot[0] + b * 4,
    w: L.kind[3] * (0.68 + 0.32 * q[0]) - 8 * Math.abs(a),
    d: L.kind[3] * (0.68 + 0.32 * q[1]) - 8 * Math.abs(b),
    h: L.kind[1] + L.kind[2] * r[1] * r[1] * (0.35 + town),
  };
}

/** 半精度 → 數字 */
export const half = (v: number) => {
  const e = (v >> 10) & 31,
    f = v & 1023,
    a = e ? 2 ** (e - 15) * (1 + f / 1024) : (f / 1024) * 2 ** -14;
  return v & 0x8000 ? -a : a;
};

/** 縮小的地圖：挑降落點用。每格 [高度, 水, 城市, 坑]，n 格見方，一格 cell 公尺，正中央是玩家瞄的地方 */
export function landing(d: Float32Array, n: number, cell: number, sun: number[]) {
  const at = (i: number, j: number, k = 0) =>
      d[(Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))) * 4 + k],
    mid = (n - 1) / 2,
    wide = Math.floor(30000 / cell),
    l = Math.hypot(sun[0], sun[2]) || 1;
  let best = -1e9,
    r = { x: 0, z: 0, yaw: 0, dry: false };
  for (let j = Math.ceil(mid - wide); j <= mid + wide; j++)
    for (let i = Math.ceil(mid - wide); i <= mid + wide; i++) {
      const h = at(i, j),
        dry = at(i, j, 1) < 0.25 && h > 4,
        flat = Math.max(
          ...[
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].map(([a, b]) => Math.abs(at(i + a, j + b) - h)),
        );
      let top = -1e9,
        yaw = 0,
        sea = 0,
        town = 0;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2,
          x = -Math.sin(a),
          z = -Math.cos(a);
        let v = 0;
        for (const s of [1200, 2000, 3000, 4200, 5600]) {
          const p = Math.round(i + (x * s) / cell),
            q = Math.round(j + (z * s) / cell);
          v = Math.max(v, (at(p, q) - h) / (s + 800));
          if (at(p, q, 1) > 0.5) sea = 1;
          town = Math.max(town, at(p, q, 2));
        }
        v *= 1 - (0.35 * (x * sun[0] + z * sun[2])) / l; // 正對著太陽看，山會變成一片黑
        if (v > top) {
          top = v;
          yaw = a;
        }
      }
      // 平、乾、前面有高山最重要；附近有海、有城市加分；離瞄準的地方越近越好
      const s =
        (dry ? 0 : -4) -
        (at(i, j, 2) > 0.7 ? 0.2 : 0) + // 城市邊緣比正中央好：一邊是街道、一邊看得到山
        top * 4 -
        flat / 90 +
        sea * 0.45 +
        Math.min(1, town * 2) * 0.55 -
        (Math.hypot(i - mid, j - mid) * cell) / 40000;
      if (s > best) {
        best = s;
        r = { x: (i - mid) * cell, z: (j - mid) * cell, yaw, dry };
      }
    }
  return r;
}
