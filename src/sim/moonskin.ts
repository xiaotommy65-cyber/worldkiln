/* 衛星的隕石坑貼圖：紅綠是坡度、藍是深淺、透明度是高度。
   整個函式會被轉成文字送到背景執行緒，所以裡面用到的東西都要自己帶，不能引用檔案外的變數。 */
import type { Rand } from './math';

/** 分好幾段做完，回傳 W × W/2 的像素。prng 由呼叫的人給 */
export function* moonSkin(
  seed: number,
  lump: number,
  W: number,
  prng: (seed: number) => Rand,
): Generator<undefined, Uint8Array<ArrayBuffer>> {
  const PI = Math.PI,
    TAU = PI * 2,
    clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x),
    lerp = (a: number, b: number, t: number) => a + (b - a) * t,
    sstep = (a: number, b: number, x: number) => {
      x = clamp((x - a) / (b - a), 0, 1);
      return x * x * (3 - 2 * x);
    };
  const H = W / 2,
    h = new Float32Array(W * H),
    al = new Float32Array(W * H),
    r = prng(seed),
    N = 900;
  for (let n = 0; n < N; n++) {
    const y = r() * 2 - 1,
      a = r() * TAU,
      s = Math.sqrt(1 - y * y),
      cx = -Math.cos(a) * s,
      cz = Math.sin(a) * s,
      R = Math.min(0.36, 0.0125 / Math.pow(r() + 0.0022, 0.6)) * (lump > 0.1 ? 1.35 : 1),
      ray = R > 0.045 && R < 0.12 && r() < 0.28,
      ext = ray ? R * 6 : R * 2.1,
      lat = Math.asin(y),
      ph = r() * TAU,
      nr = 9 + ((r() * 7) | 0),
      dep = R * lerp(0.3, 0.1, sstep(0.03, 0.22, R)),
      j0 = Math.max(0, Math.floor((0.5 - (lat + ext) / PI) * H)),
      j1 = Math.min(H - 1, Math.ceil((0.5 - (lat - ext) / PI) * H)),
      ce = Math.cos(Math.min(ext, PI));
    for (let j = j0; j <= j1; j++) {
      const v = ((j + 0.5) / H) * PI,
        sy = Math.cos(v),
        ss = Math.sin(v),
        half = ss < 0.02 ? W / 2 : Math.min(W / 2, Math.ceil((ext / ss / TAU) * W * 1.15) + 1),
        i0 = Math.round((a / TAU) * W);
      for (let d = -half; d < half; d++) {
        const i = (i0 + d + W * 2) % W,
          u = ((i + 0.5) / W) * TAU,
          dt = cx * -Math.cos(u) * ss + y * sy + cz * Math.sin(u) * ss;
        if (dt < ce) continue;
        const x = Math.acos(Math.min(1, dt)) / R,
          k = i + (H - 1 - j) * W;
        if (x < 1) {
          const f = R > 0.09 ? Math.max(x * x, 0.45) : x * x;
          h[k] =
            h[k] * (0.35 + 0.65 * x * x) + dep * (f * 1.25 - 1) + (R > 0.14 ? dep * 0.5 * Math.exp(-x * x * 70) : 0);
          al[k] = al[k] * (0.6 + 0.4 * x) + (R > 0.09 && x < 0.7 ? -0.05 : 0.02);
        } else if (x < 2.1) {
          const e = Math.exp(-(x - 1) * 4.2);
          h[k] += dep * 0.25 * e;
          al[k] += 0.07 * e;
        }
        if (ray && x > 0.7) {
          const g = Math.atan2(sy - y, d * ss + 1e-6),
            w = Math.pow(0.5 + 0.5 * Math.sin(g * nr + ph + Math.sin(g * 3 + ph) * 2), 3);
          al[k] += (0.1 + 0.5 * w) * Math.exp(-x * 0.62) * 0.9;
        }
      }
    }
    if (n % 60 === 59) yield;
  }
  const D = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) {
    const c = Math.max(0.06, Math.sin(((j + 0.5) / H) * PI)),
      a = Math.max(0, j - 1) * W,
      b = Math.min(H - 1, j + 1) * W;
    for (let i = 0; i < W; i++) {
      const k = i + j * W,
        e = (((h[((i + 1) % W) + j * W] - h[((i + W - 1) % W) + j * W]) / 2) * W) / TAU / c,
        n = (((h[i + b] - h[i + a]) / 2) * H) / PI;
      D[k * 4] = clamp(127.5 + e * 118, 0, 255);
      D[k * 4 + 1] = clamp(127.5 + n * 118, 0, 255);
      D[k * 4 + 2] = clamp(127.5 + al[k] * 330, 0, 255);
      D[k * 4 + 3] = clamp(127.5 + h[k] * 1500, 0, 255);
    }
    if (j % 64 === 63) yield;
  }
  return D;
}
