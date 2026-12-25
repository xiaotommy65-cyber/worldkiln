/* 坑洞的形狀：一個坑會把哪些像素弄成什麼樣子。只看星球的雜訊與坑的參數，不看現在的傷痕，所以能丟到背景執行緒算，
   算完再由 crater.ts 的 merge 疊上去。
   carver 整個會轉成文字丟給 Worker：裡面不能用到函式外的東西（型別可以）。主執行緒也用同一份，兩邊才會一模一樣。 */
import type { P3 } from './math';

/** 一個坑的全部參數。背景執行緒收到的就是它 */
export interface Cut {
  n: P3;
  r: number;
  depth: number;
  scorch: number;
  heat: number;
  exo: number;
  jag: number;
  rayLen: number;
  dark: number;
  axis: P3 | null;
  k: number;
  /** 放射紋：每個方向伸多長，最長多少，角度從哪裡量起 */
  tab: Float32Array | null;
  top: number;
  e1: P3;
  e2: P3;
}
export interface Grid {
  w: number;
  h: number;
  r: Float32Array[];
  c: Float32Array[];
}
/** fn(列的起點, 第幾列, 該列的 sinθ, y 差, 從第幾行, 到第幾行之前) */
type Run = (o: number, j: number, s: number, y: number, i: number, e: number) => void;

export function carver(DW: number, DH: number, HW: number, HH: number) {
  const PI = Math.PI,
    TAU = PI * 2,
    J = new Float64Array(256),
    trig = (n: number, f: number) => [
      Float32Array.from({ length: n }, (_, i) => Math.cos(((i + 0.5) / n) * f)),
      Float32Array.from({ length: n }, (_, i) => Math.sin(((i + 0.5) / n) * f)),
    ],
    grid = (w: number, h: number): Grid => ({ w, h, r: trig(h, PI), c: trig(w, TAU) }),
    gD = grid(DW, DH),
    gH = grid(HW, HH),
    ss = (a: number, b: number, x: number) => {
      x = (x - a) / (b - a);
      x = x < 0 ? 0 : x > 1 ? 1 : x;
      return x * x * (3 - 2 * x);
    };
  // 走訪球冠，一次交出一段連續的像素。回傳 [第一列, 最後一列, 最左, 最右]；跨過經度接縫就整列都算
  const each = (g: Grid, n: P3, R: number, fn: Run, part = 0, parts = 1): [number, number, number, number] => {
    const ny = n.y < -1 ? -1 : n.y > 1 ? 1 : n.y,
      th = Math.acos(ny),
      u = (Math.atan2(n.z, -n.x) / TAU + 1) % 1,
      ci = Math.round(u * g.w),
      s0 = Math.sin(th),
      cR = Math.cos(Math.min(R, PI));
    let j0 = Math.max(0, Math.floor(((th - R) / PI) * g.h));
    const j1 = Math.min(g.h - 1, Math.ceil(((th + R) / PI) * g.h)),
      [ct, st] = g.r;
    let m = 0;
    const N = j1 - j0 + 1,
      jb = j0 + (((N * (part + 1)) / parts) | 0) - 1;
    j0 += ((N * part) / parts) | 0;
    for (let j = j0; j <= jb; j++) {
      const y = ct[j],
        s = st[j],
        den = s * s0,
        c = den < 1e-6 ? -1 : (cR - y * n.y) / den;
      if (c >= 1) continue;
      const hw = c <= -1 ? g.w / 2 : Math.min(g.w / 2, (Math.acos(c) / TAU) * g.w + 1) | 0,
        full = hw >= g.w / 2;
      if (hw > m) m = hw;
      const b = (((ci - hw) % g.w) + g.w) % g.w,
        e = b + (full ? 2 * hw : 2 * hw + 1),
        o = j * g.w;
      fn(o, j, s, y - n.y, b, Math.min(e, g.w));
      if (e > g.w) fn(o, j, s, y - n.y, 0, e - g.w);
    }
    return ci - m < 0 || ci + m >= g.w ? [j0, jb, 0, g.w - 1] : [j0, jb, ci - m, ci + m];
  };
  /** 坑洞、熱度各要走多遠（弧度） */
  const reach = (c: Cut) =>
      Math.min(PI * 0.98, c.r * Math.max(c.dark, 1.4 * (1 + c.rayLen)) * c.k * (1 + c.jag * 0.22)),
    glow = (c: Cut) => Math.min(reach(c), c.r * 1.3 * (1 + c.rayLen) * c.k * (1 + c.jag * 0.5)),
    size = (g: Grid, n: P3, R: number, part = 0, parts = 1) => {
      let p = 0;
      each(g, n, R, (_o, _j, _s, _y, i, e) => (p += e - i), part, parts);
      return p;
    };
  // 這兩圈每次大爆炸要跑十幾萬個像素：先用最便宜的條件淘汰碰不到的像素，亂度先查表，計算式全部攤平。
  // hue：每個像素到坑心的距離（坑半徑的倍數，含亂度與放射紋）交給 put；sh 是雜訊圖比這張網格細幾倍
  const walk = (
    c: Cut,
    g: Grid,
    R: number,
    nA: Uint8Array,
    sh: number,
    lim: number,
    put: (p: number, m: number, d: number) => void,
    part: number,
    parts: number,
  ) => {
    for (let i = 0; i < 256; i++) J[i] = 1 + c.jag * (i / 255 - 0.5) * 1.7;
    const [cp, sp] = g.c,
      { r, k, tab, axis, e1, e2 } = c,
      { x: nx, z: nz } = c.n,
      { x: e1x, y: e1y, z: e1z } = e1,
      { x: e2x, y: e2y, z: e2z } = e2,
      ax = axis ? axis.x : 0,
      ay = axis ? axis.y : 0,
      az = axis ? axis.z : 0,
      kk = k * k,
      out = lim * (1 + c.top) * 1.000001;
    let p = 0;
    each(
      g,
      c.n,
      R,
      (o, j, s, y, i, e) => {
        const yy = y * y,
          row = j * sh * DW;
        for (; i < e; i++, p++) {
          const x = -cp[i] * s - nx,
            z = sp[i] * s - nz;
          let d = x * x + yy + z * z;
          if (axis) {
            const a = x * ax + y * ay + z * az;
            d = d - a * a + (a * a) / kk;
          }
          d = (Math.sqrt(d) / r) * J[nA[row + i * sh]];
          if (d > out) continue;
          if (tab && d > 0.35) {
            const u = x * e1x + y * e1y + z * e1z,
              v = x * e2x + y * e2y + z * e2z,
              q = u / (Math.abs(u) + Math.abs(v) + 1e-9),
              a = (v < 0 ? 3 + q : 1 - q) * 32,
              f = a | 0,
              t = tab[f & 127];
            d = d / (1 + (t + (tab[(f + 1) & 127] - t) * (a - f)) * (d > 1 ? 1 : ss(0.35, 1, d)));
          }
          if (d <= lim) put(p, o + i, d);
        }
      },
      part,
      parts,
    );
  };
  return {
    gD,
    gH,
    each,
    reach,
    glow,
    size,
    /** 熱度：依 each 的順序，每個像素一個數。有反物質時後半段接著放它的熱度 */
    warm(c: Cut, nA: Uint8Array, out?: Float32Array) {
      const R = glow(c),
        n = size(gH, c.n, R),
        a = out && out.length >= n * 2 ? out.fill(0, 0, n * 2) : new Float32Array(n * (c.exo || out ? 2 : 1)),
        { heat, exo } = c;
      walk(
        c,
        gH,
        R,
        nA,
        DW / HW,
        1.12,
        (p, _m, d) => {
          a[p] = heat * ss(1.12, 0.5, d);
          if (exo) a[n + p] = exo * ss(1.12, 0.4, d);
        },
        0,
        1,
      );
      return a;
    },
    /** 坑洞的第 part 條：每個像素四格 [焦化, 深度, 停電, 深度剛好差半格時是 1] */
    dig(c: Cut, nA: Uint8Array, nB: Uint8Array, part: number, parts: number, out?: Uint8ClampedArray) {
      const R = reach(c),
        n = size(gD, c.n, R, part, parts) * 4,
        a = out && out.length >= n ? out.fill(0, 0, n) : new Uint8ClampedArray(n),
        { scorch, depth, dark } = c,
        inner = dark * 0.62;
      walk(
        c,
        gD,
        R,
        nA,
        1,
        Math.max(dark, 1.45),
        (p, m, d) => {
          const q = p * 4;
          if (d < 1.66) a[q] = scorch * ss(1.42, 0.8, d + (nB[m] / 255 - 0.4) * 0.35) * 255;
          if (d < 1.02) {
            const g = depth * ss(1.02, 0.25, d) * 255,
              f = Math.floor(g);
            // 深度是往上加的，先四捨五入再加會差一格，所以把剛好一半的另外記著
            if (g - f === 0.5) {
              a[q + 1] = f;
              a[q + 3] = 1;
            } else a[q + 1] = g;
          }
          a[q + 2] = d <= inner ? 255 : ss(dark, inner, d) * 255;
        },
        part,
        parts,
      );
      return a;
    },
  };
}
