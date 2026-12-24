/* ───────────── 造型工具 ─────────────
   武器庫、長槍與機甲裝甲共用的建模器：放樣、車削、倒角擠出、管線與螺栓，全部由程式產生。
   零件直接寫進圖層的陣列，材質編號寫在頂點裡；沿 X 軸車削，擠出則是 XY 平面沿 Z。 */
import * as THREE from './three';

export const armoryPi = Math.PI,
  armoryTau = Math.PI * 2;
/* 材質表：名稱、反照率 rgb、金屬度、粗糙度、圖樣、發光倍率
   圖樣：0 素面 1 烤漆 2 車削金屬 3 滾花 4 編織管 5 岩石 7 警示斜紋 8 發光 9 線圈 10 鏡片 11 熱變色鈦 12 冰晶 */
export const armoryMat: Record<string, any> = {},
  armoryPal: any[] = [];
[
  ['HULL', 0.56, 0.555, 0.525, 0, 0.38, 1, 0],
  ['GRAPH', 0.026, 0.066, 0.06, 0, 0.36, 1, 0],
  ['STEEL', 0.56, 0.565, 0.57, 1, 0.3, 2, 0],
  ['GUN', 0.15, 0.155, 0.165, 1, 0.4, 2, 0],
  ['COPPER', 0.9, 0.43, 0.22, 1, 0.3, 9, 0],
  ['BRASS', 0.92, 0.64, 0.28, 1, 0.26, 2, 0],
  ['ORANGE', 0.7, 0.165, 0.018, 0, 0.36, 1, 0],
  ['RUBBER', 0.018, 0.019, 0.021, 0, 0.62, 4, 0],
  ['RED', 0.5, 0.035, 0.018, 0, 0.32, 1, 0],
  ['TUNG', 0.4, 0.385, 0.37, 1, 0.2, 2, 0],
  ['ROCK', 0.23, 0.2, 0.175, 0, 0.88, 5, 0],
  ['CERAM', 0.62, 0.63, 0.62, 0, 0.5, 1, 0],
  ['TITAN', 0.62, 0.58, 0.54, 1, 0.26, 11, 0],
  ['FIRE', 1, 0.27, 0.03, 0, 0.5, 8, 2.3],
  ['VIOLET', 0.36, 0.17, 1, 0, 0.5, 8, 2.4],
  ['CYAN', 0.16, 0.66, 1, 0, 0.5, 8, 1.7],
  ['LENS', 1, 0.27, 0.035, 0, 0.05, 10, 1.15],
  ['HAZ', 0.74, 0.27, 0.016, 0, 0.4, 7, 0],
  ['YELLOW', 0.72, 0.34, 0.022, 0, 0.34, 1, 0],
  ['ICE', 0.45, 0.82, 1, 0, 0.08, 12, 1],
  ['KNURL', 0.3, 0.305, 0.31, 1, 0.36, 3, 0],
  ['BLACK', 0.012, 0.013, 0.015, 0, 0.45, 0, 0],
  ['SCOPE', 0.1, 0.65, 1, 0, 0.05, 10, 0.9],
  ['WHITE', 1, 0.86, 0.62, 0, 0.5, 8, 5],
].forEach(([n, ...v], i) => {
  armoryMat[n] = i;
  armoryPal.push(v);
});

/* ── 幾何工具 ── */
// 折線 → 帶法線的條帶；路徑左側為外側。凸角自動倒角（E=1 供邊緣磨損），凹角 E=-1（積垢），小轉角視為平滑曲線
function armoryStrips(pts: any, b: number, closed: boolean, sm = 0.86) {
  const n = pts.length,
    m = closed ? n : n - 1,
    D: any[] = [],
    C: any[] = [],
    S: any[] = [];
  for (let i = 0; i < m; i++) {
    const p = pts[i],
      q = pts[(i + 1) % n],
      x = q[0] - p[0],
      y = q[1] - p[1],
      l = Math.hypot(x, y) || 1e-9;
    D.push([x / l, y / l, l]);
  }
  for (let i = 0; i < n; i++) {
    const a = i ? D[i - 1] : closed ? D[n - 1] : null,
      c = i < m ? D[i] : null,
      p = pts[i];
    if (!a || !c) {
      C.push({ k: 0, E: 0 });
      continue;
    }
    const cs = a[0] * c[0] + a[1] * c[1],
      cr = a[0] * c[1] - a[1] * c[0];
    if (cs > sm) {
      const x = -a[1] - c[1],
        y = a[0] + c[0],
        l = Math.hypot(x, y) || 1;
      C.push({ k: 0, E: 0, n: [x / l, y / l] });
      continue;
    }
    const bb = p[2] ?? b;
    C.push(
      cr < 0 && bb > 0
        ? {
            k: Math.min(bb * Math.sqrt(Math.max(0, (1 - cs) / (1 + cs + 1e-6))), 0.46 * Math.min(a[2], c[2])),
            E: 0,
            v: 1,
          }
        : { k: 0, E: cr > 0 ? -1 : 0.2 },
    );
  }
  for (let i = 0; i < m; i++) {
    const p = pts[i],
      j = (i + 1) % n,
      q = pts[j],
      d = D[i],
      A = C[i],
      B = C[j],
      N = [-d[1], d[0]],
      na = A.n || N,
      nb = B.n || N,
      l = d[2] - A.k - B.k;
    const at = (t: number, n: number[], E: number) => ({
        x: p[0] + d[0] * (A.k + t),
        y: p[1] + d[1] * (A.k + t),
        n,
        E,
      }),
      row = [at(0, na, A.v ? 0.35 : A.E)];
    const f = Math.min(0.045, l * 0.4);
    if (l > 0.05) {
      if (A.v || A.E < 0) row.push(at(A.v ? Math.min(b * 1.8, f) : f, na, 0));
      if (B.v || B.E < 0) row.push(at(l - (B.v ? Math.min(b * 1.8, f) : f), nb, 0));
    }
    row.push(at(l, nb, B.v ? 0.35 : B.E));
    for (let r = 1; r < row.length; r++) S.push([row[r - 1], row[r]]);
    if (B.v) {
      const e = D[j] || D[0],
        M = [-e[1], e[0]];
      S.push([
        { x: q[0] - d[0] * B.k, y: q[1] - d[1] * B.k, n: N, E: 1 },
        { x: q[0] + e[0] * B.k, y: q[1] + e[1] * B.k, n: M, E: 1 },
      ]);
    }
  }
  return S;
}
const armoryArea = (p: any) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a;
};
const armoryCW = (p: any) => (armoryArea(p) > 0 ? p.slice().reverse() : p);
// 耳切三角化（輸入順時針多邊形，輸出索引為逆時針）
function armoryEars(p: any) {
  const I = p.map((_: any, i: any) => i).reverse(),
    T: any[] = [],
    cr = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let g = 0;
  while (I.length > 3 && g++ < 400) {
    let ok = false;
    for (let i = 0; i < I.length; i++) {
      const n = I.length,
        a = I[(i + n - 1) % n],
        b = I[i],
        c = I[(i + 1) % n];
      if (cr(p[a], p[b], p[c]) <= 1e-9) continue;
      if (
        I.some(
          (j: any) =>
            j !== a &&
            j !== b &&
            j !== c &&
            cr(p[a], p[b], p[j]) > 0 &&
            cr(p[b], p[c], p[j]) > 0 &&
            cr(p[c], p[a], p[j]) > 0,
        )
      )
        continue;
      T.push(a, b, c);
      I.splice(i, 1);
      ok = true;
      break;
    }
    if (!ok) break;
  }
  for (let i = 1; i < I.length - 1; i++) T.push(I[0], I[i], I[i + 1]);
  return T;
}
// 截面：切角矩形（半寬 z、半高 y、切角）與正多邊形，座標為 [z,y]
export const armoryRR = (w: number, h: number, c: number) => [
  [-w, -h + c],
  [-w, h - c],
  [-w + c, h],
  [w - c, h],
  [w, h - c],
  [w, -h + c],
  [w - c, -h],
  [-w + c, -h],
];
export const armoryNg = (n: number, a = 0) =>
  Array.from({ length: n }, (_, i) => [Math.sin(a - (i / n) * armoryTau) * -1, Math.cos(a - (i / n) * armoryTau)]);
// JS 端雜訊，只供岩石塑形
const armoryHash = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const armoryNoise = (x: number, y: number, z: number) => {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    s = (t: number) => t * t * (3 - 2 * t),
    u = s(x - X),
    v = s(y - Y),
    w = s(z - Z),
    l = (a: number, b: number, t: number) => a + (b - a) * t,
    h = armoryHash;
  return l(
    l(l(h(X, Y, Z), h(X + 1, Y, Z), u), l(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), v),
    l(l(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), l(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), v),
    w,
  );
};
export const armoryRnd = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// 圖層緩衝：預先配置的型別陣列，不夠時加倍。P 位置 N 法線 L 表面座標 T 切線 K 材質 I 索引
class armoryBuf {
  declare n: number;
  declare m: number;
  declare c: any;
  declare d: number;
  declare P: Float32Array;
  declare N: Float32Array;
  declare L: Float32Array;
  declare T: any;
  declare K: Uint8Array;
  declare I: any;
  constructor(c: number) {
    this.n = this.m = 0;
    this.c = c;
    this.d = c * 5;
    this.P = new Float32Array(c * 3);
    this.N = new Float32Array(c * 3);
    this.L = new Float32Array(c * 3);
    this.T = new Int8Array(c * 4);
    this.K = new Uint8Array(c * 4);
    this.I = new Uint32Array(this.d);
  }
  grow(k: string, n: number) {
    const a = (this as any)[k],
      b = new a.constructor(n);
    b.set(a);
    (this as any)[k] = b;
  }
  more() {
    this.c *= 2;
    for (const k of 'PNL') this.grow(k, this.c * 3);
    for (const k of 'TK') this.grow(k, this.c * 4);
  }
  tri(a: any, b: any, c: any) {
    if (this.m + 3 > this.d) this.grow('I', (this.d *= 2));
    const I = this.I;
    I[this.m++] = a;
    I[this.m++] = b;
    I[this.m++] = c;
  }
}
// 圓環截面
export function armoryTorus(x: number, R: number, r: number, n: number) {
  return Array.from({ length: n }, (_, i) => {
    const a = (-i / n) * armoryTau;
    return [x + Math.cos(a) * r, R + Math.sin(a) * r];
  });
}
export const armoryPool: Record<string, any> = {};
export const armoryTmp: { a: Float32Array[] | null } = { a: null }; // 各件共用的暫存緩衝，省下配置與回收
/* 建模器：所有零件直接寫進「圖層」的陣列。圖層 S＝靜態不透明，E 開頭＝能量（透明），其餘＝會動的不透明零件 */
export class armoryKit {
  declare layers: any;
  declare m: M4;
  declare k: number;
  declare w: number;
  declare sd: number;
  declare o: any;
  declare s8: number;
  declare ends: V3[];
  constructor() {
    this.layers = {};
    this.m = new THREE.Matrix4();
    this.k = 0;
    this.w = 0;
    this.sd = 1;
    this.on('S');
  }
  on(name: string, fn?: any) {
    const o = this.o;
    let L = this.layers[name];
    if (!L) {
      L = this.layers[name] = armoryPool[name] ??= new armoryBuf(name === 'S' ? 49152 : 4096);
      L.n = L.m = 0;
    }
    this.o = L;
    if (fn) {
      fn();
      this.o = o;
    }
    return this;
  }
  mat(n: string, w = 0) {
    this.k = armoryMat[n];
    this.w = w;
    return this;
  }
  at(p: any, r: any, fn: any, s = 1) {
    const o = this.m;
    this.m = o
      .clone()
      .multiply(
        new THREE.Matrix4().compose(
          new THREE.Vector3(...p),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0]))),
          new THREE.Vector3(s, s, s),
        ),
      );
    fn();
    this.m = o;
    return this;
  }
  aim(p: any, d: any, fn: any) {
    const o = this.m;
    this.m = o
      .clone()
      .multiply(
        new THREE.Matrix4().compose(
          new THREE.Vector3(...p),
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...d).normalize()),
          new THREE.Vector3(1, 1, 1),
        ),
      );
    fn();
    this.m = o;
    return this;
  }
  ring(n: number, R: any, x: any, fn: any, a0 = 0) {
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * armoryTau;
      this.at([0, 0, 0], [a, 0, 0], () => this.at([x, R, 0], null, () => fn(i, a)));
    }
    return this;
  }
  seed() {
    this.sd = (this.sd * 16807) % 2147483647;
    this.s8 = this.sd % 256;
  }
  v(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    l: number,
    m: any,
    n: any,
    t: any,
    u: any,
    w: any,
    E: any,
  ) {
    const o = this.o,
      e = this.m.elements,
      X = e[0] * a + e[4] * b + e[8] * c,
      Y = e[1] * a + e[5] * b + e[9] * c,
      Z = e[2] * a + e[6] * b + e[10] * c,
      s = 1 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1);
    const A = e[0] * t + e[4] * u + e[8] * w,
      B = e[1] * t + e[5] * u + e[9] * w,
      C = e[2] * t + e[6] * u + e[10] * w,
      q = 127 / (Math.sqrt(A * A + B * B + C * C) || 1);
    if (o.n >= o.c) o.more();
    const i = o.n++,
      j = i * 3,
      k = i * 4,
      P = o.P,
      N = o.N,
      L = o.L,
      T = o.T,
      K = o.K;
    P[j] = e[0] * x + e[4] * y + e[8] * z + e[12];
    P[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    P[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    N[j] = X * s;
    N[j + 1] = Y * s;
    N[j + 2] = Z * s;
    L[j] = l;
    L[j + 1] = m;
    L[j + 2] = n;
    T[k] = A * q;
    T[k + 1] = B * q;
    T[k + 2] = C * q;
    K[k] = this.k;
    K[k + 1] = (E * 0.5 + 0.5) * 255;
    K[k + 2] = this.s8;
    K[k + 3] = this.w;
    return i;
  }
  // 放樣：截面 cross（圓、弧或多邊形）沿 X 軸套用輪廓 [x,半徑]；圓截面即車削件
  loft(cross: any, prof: any, o = {}) {
    this.seed();
    const S = armoryStrips(prof, (o as any).b ?? 0.008, (o as any).closed, (o as any).sm),
      R = (o as any).R ?? Math.max(...prof.map((p: any) => p[1])),
      runs: any[] = [],
      I = this.o;
    if (typeof cross === 'number') {
      const a0 = (o as any).a0 ?? 0,
        a1 = (o as any).a1 ?? armoryTau,
        r: any[] = [];
      for (let i = 0; i <= cross; i++) {
        const a = a0 + ((a1 - a0) * i) / cross;
        r.push([Math.cos(a), Math.sin(a), Math.cos(a), Math.sin(a), a, 0]);
      }
      runs.push(r);
    } else {
      let u = 0;
      for (const [p, q] of armoryStrips(armoryCW(cross), (o as any).cb ?? 0.05, true, (o as any).csm)) {
        const l = Math.hypot(q.x - p.x, q.y - p.y);
        runs.push([
          [p.y, p.x, p.n[1], p.n[0], u, p.E > 0.9 || p.E < 0 ? p.E : 0],
          [q.y, q.x, q.n[1], q.n[0], u + l, q.E > 0.9 || q.E < 0 ? q.E : 0],
        ]);
        u += l;
      }
    }
    let s = 0;
    for (const [p, q] of S) {
      const l = Math.hypot(q.x - p.x, q.y - p.y);
      for (const run of runs) {
        let a = -1,
          d = -1;
        for (const c of run) {
          const h = c[0] * c[2] + c[1] * c[3],
            f = (g: any, ss: number) =>
              this.v(
                g.x,
                g.y * c[0],
                g.y * c[1],
                g.n[0] * h,
                g.n[1] * c[2],
                g.n[1] * c[3],
                ss,
                c[4] * R,
                g.y / (R || 1),
                0,
                -c[3],
                c[2],
                Math.abs(g.E) > Math.abs(c[5]) ? g.E : c[5],
              );
          const A = f(p, s),
            B = f(q, s + l);
          if (a >= 0) {
            if (p.y > 1e-6) I.tri(a, A, B);
            if (q.y > 1e-6) I.tri(a, B, d);
          }
          a = A;
          d = B;
        }
      }
      s += l;
    }
    if (typeof cross === 'number' && (o as any).a1 != null) {
      // 弧形件兩端封口
      const P: any[] = [];
      for (const [p] of S) P.push([p.x, p.y]);
      const T = armoryEars(P);
      for (const [a, g] of [
        [(o as any).a0 ?? 0, -1],
        [(o as any).a1, 1],
      ]) {
        const c = Math.cos(a),
          z = Math.sin(a),
          V = P.map(p => this.v(p[0], p[1] * c, p[1] * z, 0, -z * g, c * g, p[0], p[1], 0, 1, 0, 0, 0.3));
        for (let i = 0; i < T.length; i += 3)
          g > 0 ? I.tri(V[T[i]], V[T[i + 2]], V[T[i + 1]]) : I.tri(V[T[i]], V[T[i + 1]], V[T[i + 2]]);
      }
    }
    return this;
  }
  rev(prof: any, o = {}) {
    return this.loft((o as any).s ?? 32, prof, o);
  }
  // 擠出：XY 平面多邊形沿 Z 擠出，四周與端面都倒角
  prism(poly: any, d: number, o = {}) {
    this.seed();
    const b = Math.min((o as any).b ?? 0.008, d * 0.45),
      p = armoryCW(poly),
      n = p.length,
      h = d / 2,
      I = this.o,
      Q: any = [];
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n],
        c = p[i],
        e = p[(i + 1) % n];
      let x = c[0] - a[0],
        y = c[1] - a[1],
        l = Math.hypot(x, y) || 1;
      const A = [-y / l, x / l];
      x = e[0] - c[0];
      y = e[1] - c[1];
      l = Math.hypot(x, y) || 1;
      const B = [-y / l, x / l],
        k = b / Math.max(0.35, 1 + A[0] * B[0] + A[1] * B[1]);
      Q.push([c[0] - (A[0] + B[0]) * k, c[1] - (A[1] + B[1]) * k]);
    }
    const near = (x: number, y: number) => {
      let m = 1e9,
        r = Q[0];
      for (const q of Q) {
        const t = (q[0] - x) ** 2 + (q[1] - y) ** 2;
        if (t < m) {
          m = t;
          r = q;
        }
      }
      return r;
    };
    let u = 0;
    for (const [a, c] of armoryStrips(p, b, true)) {
      const l = Math.hypot(c.x - a.x, c.y - a.y),
        t = [c.x - a.x, c.y - a.y],
        mid = a.E > 0.9 && c.E > 0.9,
        qa = mid ? near((a.x + c.x) / 2, (a.y + c.y) / 2) : [a.x - a.n[0] * b, a.y - a.n[1] * b],
        qc = mid ? qa : [c.x - c.n[0] * b, c.y - c.n[1] * b],
        z = h - b;
      const V = (g: any, zz: number, nz: number, uu: number, E: number) =>
        this.v(g.x, g.y, zz, nz ? 0 : g.n[0], nz ? 0 : g.n[1], nz, -zz, uu, 0.5, t[0], t[1], 0, E);
      if (z > 1e-5) {
        const A = V(a, z, 0, u, a.E),
          B = V(c, z, 0, u + l, c.E),
          C = V(c, -z, 0, u + l, c.E),
          D = V(a, -z, 0, u, a.E);
        I.tri(A, B, C);
        I.tri(A, C, D);
      }
      for (const g of [1, -1]) {
        const A = V(a, z * g, 0, u, 1),
          B = V(c, z * g, 0, u + l, 1),
          C = this.v(qc[0], qc[1], h * g, 0, 0, g, qc[1] * g, qc[0], 0.5, 1, 0, 0, 1),
          D = mid ? C : this.v(qa[0], qa[1], h * g, 0, 0, g, qa[1] * g, qa[0], 0.5, 1, 0, 0, 1);
        if (g > 0) {
          I.tri(D, C, B);
          I.tri(D, B, A);
        } else {
          I.tri(D, B, C);
          I.tri(D, A, B);
        }
      }
      u += l;
    }
    const T = armoryEars(Q);
    for (const g of [1, -1]) {
      const V = Q.map((q: any) => this.v(q[0], q[1], h * g, 0, 0, g, q[1] * g, q[0], 0.5, 1, 0, 0, 0.12));
      for (let i = 0; i < T.length; i += 3)
        g > 0 ? I.tri(V[T[i]], V[T[i + 1]], V[T[i + 2]]) : I.tri(V[T[i]], V[T[i + 2]], V[T[i + 1]]);
    }
    return this;
  }
  box(w: number, h: number, d: any, b = 0.008) {
    return this.prism(
      [
        [-w / 2, -h / 2],
        [-w / 2, h / 2],
        [w / 2, h / 2],
        [w / 2, -h / 2],
      ],
      d,
      { b },
    );
  }
  // 管線：控制點經 Catmull-Rom 平滑，平行移動標架避免扭轉
  tube(pts: any, r: number, o = {}) {
    this.seed();
    const n = (o as any).n ?? pts.length * 5,
      s = (o as any).s ?? 8,
      c = (o as any).closed,
      N = pts.length,
      G: any = [],
      V = THREE.Vector3,
      I = this.o;
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * (c ? N : N - 1),
        j = Math.min(Math.floor(f), c ? N - 1 : N - 2),
        t = f - j,
        g = (k: number) => pts[c ? ((k % N) + N) % N : Math.max(0, Math.min(N - 1, k))],
        a = g(j - 1),
        b = g(j),
        d = g(j + 1),
        e = g(j + 2);
      G.push(
        new V(
          ...[0, 1, 2].map(
            x =>
              0.5 *
              (2 * b[x] +
                (d[x] - a[x]) * t +
                (2 * a[x] - 5 * b[x] + 4 * d[x] - e[x]) * t * t +
                (3 * b[x] - a[x] - 3 * d[x] + e[x]) * t * t * t),
          ),
        ),
      );
    }
    const T = G.map((_: any, i: any) => new V().subVectors(G[Math.min(n, i + 1)], G[Math.max(0, i - 1)]).normalize());
    let U = new V(0, 1, 0);
    if (Math.abs(T[0].y) > 0.9) U.set(0, 0, 1);
    U.addScaledVector(T[0], -U.dot(T[0])).normalize();
    let L = 0,
      pv = null;
    for (let i = 0; i <= n; i++) {
      U.addScaledVector(T[i], -U.dot(T[i])).normalize();
      const W = new V().crossVectors(T[i], U),
        R = r * ((o as any).rf ? (o as any).rf(i / n) : 1);
      if (i) L += G[i].distanceTo(G[i - 1]);
      const row: any[] = [];
      for (let j = 0; j <= s; j++) {
        const a = (j / s) * armoryTau,
          C = Math.cos(a),
          S = Math.sin(a),
          x = U.x * C + W.x * S,
          y = U.y * C + W.y * S,
          z = U.z * C + W.z * S;
        row.push(
          this.v(
            G[i].x + x * R,
            G[i].y + y * R,
            G[i].z + z * R,
            x,
            y,
            z,
            L,
            a * r,
            i / n,
            W.x * C - U.x * S,
            W.y * C - U.y * S,
            W.z * C - U.z * S,
            0,
          ),
        );
      }
      if (pv)
        for (let j = 0; j < s; j++) {
          I.tri(pv[j], pv[j + 1], row[j + 1]);
          I.tri(pv[j], row[j + 1], row[j]);
        }
      pv = row;
    }
    this.ends = [G[0], T[0], G[n], T[n]];
    return this;
  }
  // 軟管＋兩端金屬接頭
  hose(pts: any, r: number, o = {}) {
    const k = this.k,
      w = this.w;
    this.tube(pts, r, o);
    const [a, b, c, d] = this.ends;
    this.mat((o as any).fit ?? 'STEEL');
    for (const [p, t] of [
      [a, b],
      [c, d.clone().negate()],
    ])
      this.aim(p.toArray(), t.toArray(), () =>
        this.loft(
          armoryNg(6),
          [
            [-r * 0.4, 0],
            [-r * 0.4, r * 1.75],
            [r * 1.5, r * 1.75],
            [r * 1.5, r * 1.35],
            [r * 3.4, r * 1.35],
            [r * 3.4, r * 0.9],
          ],
          { b: r * 0.2, cb: 0 },
        ),
      );
    this.k = k;
    this.w = w;
    return this;
  }
  bolt(r: number, h = r * 0.9) {
    return this.loft(
      armoryNg(6),
      [
        [0, r],
        [h, r],
        [h, 0],
      ],
      { b: r * 0.28, cb: 0 },
    );
  }
  // 法蘭面上一圈螺栓（沿 X）或徑向螺栓
  bolts(n: any, R: any, x: any, r: any, a0 = 0, dir = 1) {
    const k = this.k,
      w = this.w;
    this.mat('STEEL');
    this.ring(
      n,
      R,
      x,
      () =>
        this.at([0, 0, 0], dir === 0 ? [0, 0, armoryPi / 2] : dir < 0 ? [0, armoryPi, 0] : null, () => this.bolt(r)),
      a0,
    );
    this.k = k;
    this.w = w;
    return this;
  }
  // 起伏岩體：細分二十面體後位移，附撞擊坑
  rock(R: number, d: number, f: any) {
    this.seed();
    const V: any = [],
      t = (1 + Math.sqrt(5)) / 2,
      o = this.o,
      add = (x: number, y: any, z: any) => {
        const l = Math.sqrt(x * x + y * y + z * z);
        V.push([x / l, y / l, z / l]);
        return V.length - 1;
      };
    for (const p of [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ])
      add(...(p as [any, any, any]));
    let T = [
      0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4,
      2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
    ];
    for (let i = 0; i < d; i++) {
      const M = new Map(),
        mid = (a: number, b: number) => {
          const k = a < b ? a * 1e5 + b : b * 1e5 + a;
          let m = M.get(k);
          if (m == null) {
            const p = V[a],
              q = V[b];
            m = add(p[0] + q[0], p[1] + q[1], p[2] + q[2]);
            M.set(k, m);
          }
          return m;
        },
        N: any[] = [];
      for (let j = 0; j < T.length; j += 3) {
        const [a, b, c] = [T[j], T[j + 1], T[j + 2]],
          x = mid(a, b),
          y = mid(b, c),
          z = mid(c, a);
        N.push(a, x, z, b, y, x, c, z, y, x, y, z);
      }
      T = N;
    }
    const P = V.map((v: any) => {
        const r = R * f(v);
        return [v[0] * r, v[1] * r, v[2] * r];
      }),
      Nn = P.map(() => [0, 0, 0]);
    for (let j = 0; j < T.length; j += 3) {
      const a = P[T[j]],
        b = P[T[j + 1]],
        c = P[T[j + 2]],
        x = b[0] - a[0],
        y = b[1] - a[1],
        z = b[2] - a[2],
        u = c[0] - a[0],
        v = c[1] - a[1],
        w = c[2] - a[2],
        n = [y * w - z * v, z * u - x * w, x * v - y * u];
      for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) Nn[T[j + k]][q] += n[q];
    }
    const b0 = o.n;
    P.forEach((p: any, i: any) =>
      this.v(...(p as [any, any, any]), ...(Nn[i] as [any, any, any]), ...(p as [any, any, any]), 0, 1, 0, 0),
    );
    for (let i = 0; i < T.length; i += 3) o.tri(b0 + T[i], b0 + T[i + 1], b0 + T[i + 2]);
    return this;
  }
}
