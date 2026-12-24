/* 純邏輯共用的數學。這個資料夾不能碰畫面：沒有 Three.js、沒有 document，型別檢查（strict、不載入 dom）與測試都會擋。 */
export interface P3 {
  x: number;
  y: number;
  z: number;
}
export const PI = Math.PI,
  TAU = PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x),
  lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, x: number) => {
  x = clamp((x - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const dot = (a: P3, b: P3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const unit = (p: P3): P3 => {
  const k = 1 / (Math.sqrt(dot(p, p)) || 1);
  return { x: p.x * k, y: p.y * k, z: p.z * k };
};
export const cross = (a: P3, b: P3): P3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
// 均勻分布的隨機方向，長度 s
export const rdir = (s = 1): P3 => {
  let x, y, z, l;
  do {
    x = rnd(-1, 1);
    y = rnd(-1, 1);
    z = rnd(-1, 1);
    l = x * x + y * y + z * z;
  } while (l > 1 || l < 1e-4);
  l = s / Math.sqrt(l);
  return { x: x * l, y: y * l, z: z * l };
};
// 與 n 垂直的隨機方向
export const side = (n: P3): P3 => {
  const t = rdir(),
    d = -dot(t, n);
  return unit({ x: t.x + n.x * d, y: t.y + n.y * d, z: t.z + n.z * d });
};
/* 固定結果的亂數：同樣的種子永遠得到同樣的宇宙，舊存檔靠它對得上，不能改 */
export const mix32 = (a: number, b: number, c: number, d: number, e: number) => {
  let h = (0x9e3779b9 ^ Math.imul(a, 0x27d4eb2d)) | 0;
  for (const v of [b, c, d, e]) {
    h = Math.imul(h ^ (v | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h = ((h ^ (h >>> 16)) + 0x6d2b79f5) | 0;
  }
  return h >>> 0;
};
export type Rand = () => number;
export const prng =
  (s: number): Rand =>
  () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
