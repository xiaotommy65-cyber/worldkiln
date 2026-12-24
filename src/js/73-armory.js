/* ───────────── 武器庫模型 ─────────────
   十二種武器的原創 3D 模型：幾何、材質、棚燈全部由程式產生，沒有外部檔案。
   armory.get(id) 取得模型（原點置中、半徑約 1、長軸 +X 略朝前）；armory.tick(t) 推動動畫；
   armory.thumb(id,px,renderer) 產生透明背景縮圖。輸出為線性 HDR，亮度大於 1 的部分交給遊戲泛光。
   作法：每件武器的靜態零件合併成一個網格，材質編號寫在頂點裡；另烘一張小型 3D 佔據格，
   片段著色器用它算環境遮蔽、主燈投影與反射遮擋，所以不需要燈光物件或陰影貼圖。 */
const armoryPi = Math.PI,
  armoryTau = Math.PI * 2;
/* 材質表：名稱、反照率 rgb、金屬度、粗糙度、圖樣、發光倍率
   圖樣：0 素面 1 烤漆 2 車削金屬 3 滾花 4 編織管 5 岩石 7 警示斜紋 8 發光 9 線圈 10 鏡片 11 熱變色鈦 12 冰晶 */
const armoryMat = {},
  armoryPal = [];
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
function armoryStrips(pts, b, closed, sm = 0.86) {
  const n = pts.length,
    m = closed ? n : n - 1,
    D = [],
    C = [],
    S = [];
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
    const at = (t, n, E) => ({ x: p[0] + d[0] * (A.k + t), y: p[1] + d[1] * (A.k + t), n, E }),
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
const armoryArea = p => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a;
};
const armoryCW = p => (armoryArea(p) > 0 ? p.slice().reverse() : p);
// 耳切三角化（輸入順時針多邊形，輸出索引為逆時針）
function armoryEars(p) {
  const I = p.map((_, i) => i).reverse(),
    T = [],
    cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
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
          j =>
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
const armoryRR = (w, h, c) => [
  [-w, -h + c],
  [-w, h - c],
  [-w + c, h],
  [w - c, h],
  [w, h - c],
  [w, -h + c],
  [w - c, -h],
  [-w + c, -h],
];
const armoryNg = (n, a = 0) =>
  Array.from({ length: n }, (_, i) => [Math.sin(a - (i / n) * armoryTau) * -1, Math.cos(a - (i / n) * armoryTau)]);
// JS 端雜訊，只供岩石塑形
const armoryHash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const armoryNoise = (x, y, z) => {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    s = t => t * t * (3 - 2 * t),
    u = s(x - X),
    v = s(y - Y),
    w = s(z - Z),
    l = (a, b, t) => a + (b - a) * t,
    h = armoryHash;
  return l(
    l(l(h(X, Y, Z), h(X + 1, Y, Z), u), l(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), v),
    l(l(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), l(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), v),
    w,
  );
};
const armoryRnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// 圖層緩衝：預先配置的型別陣列，不夠時加倍。P 位置 N 法線 L 表面座標 T 切線 K 材質 I 索引
class armoryBuf {
  constructor(c) {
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
  grow(k, n) {
    const a = this[k],
      b = new a.constructor(n);
    b.set(a);
    this[k] = b;
  }
  more() {
    this.c *= 2;
    for (const k of 'PNL') this.grow(k, this.c * 3);
    for (const k of 'TK') this.grow(k, this.c * 4);
  }
  tri(a, b, c) {
    if (this.m + 3 > this.d) this.grow('I', (this.d *= 2));
    const I = this.I;
    I[this.m++] = a;
    I[this.m++] = b;
    I[this.m++] = c;
  }
}
const armoryPool = {};
let armoryTmp = null; // 各件共用的暫存緩衝，省下配置與回收
/* 建模器：所有零件直接寫進「圖層」的陣列。圖層 S＝靜態不透明，E 開頭＝能量（透明），其餘＝會動的不透明零件 */
class armoryKit {
  constructor() {
    this.layers = {};
    this.m = new THREE.Matrix4();
    this.k = 0;
    this.w = 0;
    this.sd = 1;
    this.on('S');
  }
  on(name, fn) {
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
  mat(n, w = 0) {
    this.k = armoryMat[n];
    this.w = w;
    return this;
  }
  at(p, r, fn, s = 1) {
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
  aim(p, d, fn) {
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
  ring(n, R, x, fn, a0 = 0) {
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
  v(x, y, z, a, b, c, l, m, n, t, u, w, E) {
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
  loft(cross, prof, o = {}) {
    this.seed();
    const S = armoryStrips(prof, o.b ?? 0.008, o.closed, o.sm),
      R = o.R ?? Math.max(...prof.map(p => p[1])),
      runs = [],
      I = this.o;
    if (typeof cross === 'number') {
      const a0 = o.a0 ?? 0,
        a1 = o.a1 ?? armoryTau,
        r = [];
      for (let i = 0; i <= cross; i++) {
        const a = a0 + ((a1 - a0) * i) / cross;
        r.push([Math.cos(a), Math.sin(a), Math.cos(a), Math.sin(a), a, 0]);
      }
      runs.push(r);
    } else {
      let u = 0;
      for (const [p, q] of armoryStrips(armoryCW(cross), o.cb ?? 0.05, true, o.csm)) {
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
            f = (g, ss) =>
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
    if (typeof cross === 'number' && o.a1 != null) {
      // 弧形件兩端封口
      const P = [];
      for (const [p] of S) P.push([p.x, p.y]);
      const T = armoryEars(P);
      for (const [a, g] of [
        [o.a0 ?? 0, -1],
        [o.a1, 1],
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
  rev(prof, o = {}) {
    return this.loft(o.s ?? 32, prof, o);
  }
  // 擠出：XY 平面多邊形沿 Z 擠出，四周與端面都倒角
  prism(poly, d, o = {}) {
    this.seed();
    const b = Math.min(o.b ?? 0.008, d * 0.45),
      p = armoryCW(poly),
      n = p.length,
      h = d / 2,
      I = this.o,
      Q = [];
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
    const near = (x, y) => {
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
      const V = (g, zz, nz, uu, E) =>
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
      const V = Q.map(q => this.v(q[0], q[1], h * g, 0, 0, g, q[1] * g, q[0], 0.5, 1, 0, 0, 0.12));
      for (let i = 0; i < T.length; i += 3)
        g > 0 ? I.tri(V[T[i]], V[T[i + 1]], V[T[i + 2]]) : I.tri(V[T[i]], V[T[i + 2]], V[T[i + 1]]);
    }
    return this;
  }
  box(w, h, d, b = 0.008) {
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
  tube(pts, r, o = {}) {
    this.seed();
    const n = o.n ?? pts.length * 5,
      s = o.s ?? 8,
      c = o.closed,
      N = pts.length,
      G = [],
      V = THREE.Vector3,
      I = this.o;
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * (c ? N : N - 1),
        j = Math.min(Math.floor(f), c ? N - 1 : N - 2),
        t = f - j,
        g = k => pts[c ? ((k % N) + N) % N : Math.max(0, Math.min(N - 1, k))],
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
    const T = G.map((_, i) => new V().subVectors(G[Math.min(n, i + 1)], G[Math.max(0, i - 1)]).normalize());
    let U = new V(0, 1, 0);
    if (Math.abs(T[0].y) > 0.9) U.set(0, 0, 1);
    U.addScaledVector(T[0], -U.dot(T[0])).normalize();
    let L = 0,
      pv = null;
    for (let i = 0; i <= n; i++) {
      U.addScaledVector(T[i], -U.dot(T[i])).normalize();
      const W = new V().crossVectors(T[i], U),
        R = r * (o.rf ? o.rf(i / n) : 1);
      if (i) L += G[i].distanceTo(G[i - 1]);
      const row = [];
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
  hose(pts, r, o = {}) {
    const k = this.k,
      w = this.w;
    this.tube(pts, r, o);
    const [a, b, c, d] = this.ends;
    this.mat(o.fit ?? 'STEEL');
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
  bolt(r, h = r * 0.9) {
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
  bolts(n, R, x, r, a0 = 0, dir = 1) {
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
  rock(R, d, f) {
    this.seed();
    const V = [],
      F = [],
      t = (1 + Math.sqrt(5)) / 2,
      o = this.o,
      add = (x, y, z) => {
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
      add(...p);
    let T = [
      0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4,
      2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
    ];
    for (let i = 0; i < d; i++) {
      const M = new Map(),
        mid = (a, b) => {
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
        N = [];
      for (let j = 0; j < T.length; j += 3) {
        const [a, b, c] = [T[j], T[j + 1], T[j + 2]],
          x = mid(a, b),
          y = mid(b, c),
          z = mid(c, a);
        N.push(a, x, z, b, y, x, c, z, y, x, y, z);
      }
      T = N;
    }
    const P = V.map(v => {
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
    P.forEach((p, i) => this.v(...p, ...Nn[i], ...p, 0, 1, 0, 0));
    for (let i = 0; i < T.length; i += 3) o.tri(b0 + T[i], b0 + T[i + 1], b0 + T[i + 2]);
    return this;
  }
}

const armoryBox = (o, lo, hi) => {
  const P = o.P,
    e = o.n * 3;
  for (let k = 0; k < 3; k++) {
    let a = lo[k],
      b = hi[k];
    for (let i = k; i < e; i += 3) {
      const v = P[i];
      if (v < a) a = v;
      if (v > b) b = v;
    }
    lo[k] = a;
    hi[k] = b;
  }
};
/* ── 佔據格：把不透明網格灑點到約 65 格的 3D 貼圖。R＝薄殼密度（投影用），G＝模糊密度（環境遮蔽用）── */
function armoryGrid(o) {
  const P = o.P,
    I = o.I,
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  armoryBox(o, lo, hi);
  const h = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 54,
    g0 = lo.map(v => v - 5.5 * h),
    [X, Y, Z] = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 11),
    M = X * Y * Z,
    ih = 1 / h;
  if (!armoryTmp || armoryTmp[0].length < M) armoryTmp = [0, 1].map(() => new Float32Array(Math.max(M, 2e5)));
  let [A, Q] = armoryTmp;
  A.fill(0, 0, M);
  for (let i = 0; i < o.m; i += 3) {
    let a = I[i] * 3,
      b = I[i + 1] * 3,
      c = I[i + 2] * 3;
    const x0 = P[a],
      y0 = P[a + 1],
      z0 = P[a + 2],
      x1 = P[b],
      y1 = P[b + 1],
      z1 = P[b + 2],
      x2 = P[c],
      y2 = P[c + 1],
      z2 = P[c + 2],
      ab = (x0 - x1) * (x0 - x1) + (y0 - y1) * (y0 - y1) + (z0 - z1) * (z0 - z1),
      bc = (x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2) + (z1 - z2) * (z1 - z2),
      ca = (x2 - x0) * (x2 - x0) + (y2 - y0) * (y2 - y0) + (z2 - z0) * (z2 - z0);
    if (ab > bc && ab >= ca) {
      const t = a;
      a = c;
      c = t;
    } else if (ca > bc) {
      const t = a;
      a = b;
      b = t;
    } // 讓最長邊落在 a 的對面，細長三角形才不會過度取樣
    const ax = (P[a] - g0[0]) * ih,
      ay = (P[a + 1] - g0[1]) * ih,
      az = (P[a + 2] - g0[2]) * ih,
      bx = (P[b] - P[a]) * ih,
      by = (P[b + 1] - P[a + 1]) * ih,
      bz = (P[b + 2] - P[a + 2]) * ih,
      cx = (P[c] - P[a]) * ih,
      cy = (P[c + 1] - P[a + 1]) * ih,
      cz = (P[c + 2] - P[a + 2]) * ih,
      nx = by * cz - bz * cy,
      ny = bz * cx - bx * cz,
      nz = bx * cy - by * cx;
    const m = Math.ceil(Math.sqrt(bx * bx + by * by + bz * bz) * 0.8) || 1,
      n = Math.ceil(Math.sqrt(cx * cx + cy * cy + cz * cz) * 0.8) || 1,
      w = (0.55 * Math.sqrt(nx * nx + ny * ny + nz * nz)) / (m * n);
    for (let u = 0; u < m; u++)
      for (let v = 0; v < n; v++) {
        let s = (u + 0.5) / m,
          t = (v + 0.5) / n;
        if (s + t > 1) {
          s = 1 - s;
          t = 1 - t;
        }
        A[((ax + bx * s + cx * t) | 0) + X * (((ay + by * s + cy * t) | 0) + Y * ((az + bz * s + cz * t) | 0))] += w;
      }
  }
  for (let i = 0; i < M; i++) if (A[i] > 1) A[i] = 1;
  // 可分離模糊；四周留白為零，跨行讀到的也是零，不必判斷邊界
  const D = new Uint8Array(M * 2),
    blur = (a, b, c, d, e) => {
      for (const t of [1, X, X * Y]) {
        Q.fill(0, 0, M);
        const n = M - 4 * t;
        if (c)
          for (let i = 4 * t; i < n; i++)
            Q[i] =
              A[i] * a +
              (A[i - t] + A[i + t]) * b +
              (A[i - 2 * t] + A[i + 2 * t]) * c +
              (A[i - 3 * t] + A[i + 3 * t]) * d +
              (A[i - 4 * t] + A[i + 4 * t]) * e;
        else for (let i = 4 * t; i < n; i++) Q[i] = A[i] * a + (A[i - t] + A[i + t]) * b;
        [A, Q] = [Q, A];
      }
    };
  blur(0.5, 0.25, 0, 0, 0);
  for (let i = 0; i < M; i++) D[i * 2] = A[i] * 255;
  blur(0.2, 0.16, 0.12, 0.08, 0.04);
  for (let i = 0; i < M; i++) D[i * 2 + 1] = Math.min(255, A[i] * 510);
  const t = new THREE.Data3DTexture(D, X, Y, Z);
  t.format = THREE.RGFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return { t, g0: new THREE.Vector3(...g0), g1: new THREE.Vector3(ih / X, ih / Y, ih / Z), h };
}

/* ── 著色器 ── */
const armoryVert = `attribute vec4 aK,aT;attribute vec3 aL;uniform mat4 uV2R;uniform vec4 uPal[AN],uPar[AN];
varying vec3 vN,vT,vP,vG,vL,vE;varying vec4 vC,vR;
void main(){int i=int(aK.x+.5);vC=uPal[i];vR=uPar[i];vE=vec3(aK.y/127.5-1.,aK.z/255.,aK.w);vec4 p=modelViewMatrix*vec4(position,1.);
 vP=p.xyz;vG=(uV2R*p).xyz;vN=normalMatrix*normal;vT=mat3(modelViewMatrix)*aT.xyz;vL=aL;gl_Position=projectionMatrix*p;}`;
// 共用：雜訊與程序攝影棚（鏡頭座標系：左上柔光主燈、右側冷色輪廓燈、頂部長燈、下方暖色反光）
const armoryLib = `precision highp float;precision highp sampler3D;
varying vec3 vN,vT,vP,vG,vL,vE;varying vec4 vC,vR;uniform mat4 uV2R;uniform float uT,uGl;uniform vec3 uLp[2],uLc[2];
const vec3 KD=vec3(-.545,.660,.517),RD=vec3(.905,.190,-.380);
float h1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(h1(i),h1(i+e.yxx),f.x),mix(h1(i+e.xyx),h1(i+e.yyx),f.x),f.y),mix(mix(h1(i+e.xxy),h1(i+e.yxy),f.x),mix(h1(i+e.xyy),h1(i+e.yyy),f.x),f.y),f.z);}
float bx(vec3 d,vec3 z,vec3 x,vec2 s,float r){float w=dot(d,z);x=normalize(x-z*dot(x,z));vec2 p=abs(vec2(dot(d,x),dot(d,cross(z,x))))/max(w,.06),e=vec2(.035+r*1.25);vec2 a=1.-smoothstep(s-e,s+e,p);return a.x*a.y*smoothstep(0.,.25,w);}
vec3 env(vec3 d,float r,float sh){float y=d.y;
 vec3 c=mix(vec3(.050,.034,.024),vec3(.040,.056,.066),smoothstep(-.55,.25,y))+vec3(.050,.062,.070)*smoothstep(.1,1.,y);
 c+=vec3(1.,.955,.88)*3.1*sh*bx(d,KD,vec3(1.,.25,0.),vec2(.62,.40),r);
 c+=vec3(.90,.97,1.)*1.0*bx(d,normalize(vec3(.12,.96,-.24)),vec3(1.,0.,0.),vec2(1.5,.16),r);
 c+=vec3(.42,.74,1.)*2.7*bx(d,normalize(RD),vec3(0.,1.,0.),vec2(1.15,.20),r);
 c+=vec3(.55,.80,1.)*.9*bx(d,normalize(vec3(-.88,.05,-.47)),vec3(0.,1.,0.),vec2(.9,.12),r);
 c+=vec3(1.,.47,.17)*.6*bx(d,normalize(vec3(.25,-.90,.36)),vec3(1.,0.,0.),vec2(1.1,.35),r);
 c+=vec3(.80,.90,1.)*.36*bx(d,normalize(vec3(.42,.10,.90)),vec3(1.,0.,0.),vec2(.30,.55),r);
 return c;}
`;
const armoryFrag =
  armoryLib +
  `uniform sampler3D uGrid;uniform vec3 uG0,uG1;uniform float uH;uniform vec4 uFr;
vec2 gd(vec3 p){return texture(uGrid,(p-uG0)*uG1).rg;}
float lob(float x,float a){float d=x*x*(a*a-1.)+1.;return a*a/max(3.1416*d*d,1e-5);}
// 岩面高度：碎粒＋兩種尺度的撞擊坑
float pit(vec3 p){vec3 i=floor(p-.5),f=p-i;float m=1.;for(int x=0;x<2;x++)for(int y=0;y<2;y++)for(int z=0;z<2;z++){vec3 o=vec3(x,y,z),q=i+o;float s=h1(q+7.);if(s<.45)continue;vec3 c=o+.5+.36*(vec3(h1(q),h1(q+3.),h1(q+5.))*2.-1.);float d=length(f-c)/(.20+.26*(s-.45)/.55);if(d<1.35)m=min(m,d<1.?.25+.95*d*d:1.20-.57*(d-1.));}return m;}
float rk(vec3 p){vec3 q=p+.03*(vec3(vn(p*9.),vn(p*9.+5.),vn(p*9.+11.))-.5);return .52*pit(q*6.5)+.24*pit(q*15.+4.)+.17*vn(p*30.)+.10*vn(p*75.);}
vec3 blue(float t){t=clamp(t,0.,1.);vec3 a=vec3(1.,.86,.66),b=vec3(1.,.66,.26),c=vec3(.70,.32,.52),d=vec3(.26,.40,.95),e=vec3(.55,.78,.92);
 return t<.25?mix(a,b,t*4.):t<.5?mix(b,c,t*4.-1.):t<.75?mix(c,d,t*4.-2.):mix(d,e,t*4.-3.);}
// 邊緣磨損：低頻遮罩決定哪一段被磨，高頻決定破口；邊緣窄於一像素時改用平均值
float wear(float E,float fe,vec3 q,float n1,float n2){float g=smoothstep(.50,.78,vn(q*4.3+11.))*.75+smoothstep(.62,.80,n1)*.35;return mix(smoothstep(0.,.18,E*.9-1.02+g*.72+(n2-.5)*.55),g*.30*step(.3,E),smoothstep(.35,1.,fe))*step(.05,E);}
void main(){vec3 N=normalize(vN),V=normalize(-vP);vec3 T=vT-N*dot(vT,N);T/=max(length(T),1e-4);vec3 B=cross(N,T);
 vec3 al=vC.rgb,em=vec3(0.),q=vL+vE.y*23.;float me=vC.a,ro=vR.x,E=vE.x,w=vE.z,an=0.,cav=1.,sp=1.;int pt=int(vR.y+.5);vec2 bp=vec2(0.),fw=fwidth(vL.xy);
 vec3 Ng=normalize(mat3(uV2R)*N),Lg=normalize(mat3(uV2R)*KD);
 float n1=vn(q*9.),n2=vn(q*42.),n3=vn(vec3(q.x*7.,q.y*130.,q.z*9.));
 float a1=gd(vG+Ng*uH*2.2).g*.5,a2=gd(vG+Ng*uH*5.).g*.5,ao=exp(-max(a1-.10,0.)*4.2-max(a2-.03,0.)*4.2);
 float tr=0.;vec3 s0=vG+Ng*uH*1.9;for(int i=0;i<10;i++)tr+=gd(s0+Lg*uH*(.8+float(i)*1.45)).r;float sh=exp(-max(tr-.12,0.)*2.6);
 cav=1.-.55*max(-E,0.);
 if(pt==1){ // 烤漆：面板色差、分割線、邊緣掉漆露出底金屬、縫隙積垢
  al*=.92+.16*n1;float ln=0.;
  if(w>.5){vec2 g=vL.xy*vec2(.8,1.)*w+vE.y*5.;vec2 id=floor(g),f=fract(g),a=fw*w,lw=vec2(.016)+a*.9;float z=vE.y*31.;
   vec4 on=step(.46,vec4(h1(vec3(id,z)),h1(vec3(id+vec2(1.,0.),z)),h1(vec3(id,z+9.)),h1(vec3(id+vec2(0.,1.),z+9.))));vec4 d=vec4(smoothstep(vec2(0.),lw,f),smoothstep(vec2(0.),lw,1.-f));
   ln=max(max((1.-d.x)*on.x,(1.-d.z)*on.y),max((1.-d.y)*on.z,(1.-d.w)*on.w));float hh=h1(vec3(id,z+4.));vec2 k=abs(f-.5);
   if(hh>.80){float m=max(k.x*1.25,k.y);ln=max(ln,1.-smoothstep(0.,lw.x*1.1,abs(m-.27)));al*=1.-.10*step(m,.27);}
   ln*=clamp(.06/max(max(a.x,a.y),.001),0.,1.);al*=1.+(hh-.5)*.10;}
  float ch=wear(E,fwidth(vE.x),q,n1,n2);
  float gr=clamp((1.-ao)*1.15-.15+(n1-.5)*.5,0.,1.)*.55+max(-E,0.)*.35;al=mix(al,al*vec3(.36,.31,.26),gr);
  al*=1.-.62*ln;al=mix(al,vec3(.40,.395,.385),ch);me=ch*.45;ro=clamp(ro+(n1-.5)*.16+(n3-.5)*.10+gr*.25,.12,.95);ro=mix(ro,.33,ch);cav*=1.-.5*ln;}
 else if(pt==2||pt==3||pt==11){ // 金屬：車削同心紋、滾花、熱變色
  float k=170.,x=q.x*k,fa=1.-smoothstep(.25,.8,fw.x*k);float l=(h1(vec3(floor(x),7.,1.))-.5)*fa;ro=clamp(ro+l*.14+(n1-.5)*.18+(n2-.5)*.07,.08,.9);bp.x+=l*.05;al*=1.+l*.10+(n1-.5)*.14;an=.55;
  if(pt==3){vec2 g=vec2(vL.x+vL.y,vL.x-vL.y)*62.;float f=1.-smoothstep(.2,.6,max(fw.x,fw.y)*62.);vec2 t=abs(fract(g)-.5)*2.;bp+=vec2(sign(fract(g.x)-.5)+sign(fract(g.y)-.5),sign(fract(g.x)-.5)-sign(fract(g.y)-.5))*.30*f;cav*=mix(.75,1.-.55*max(t.x,t.y)*max(t.x,t.y),f);an=0.;}
  if(pt==11){float t=w>.5?vL.x*w*.1:vL.z;al*=blue(w>.5?1.05-t:clamp(.50-vG.x*2.1,0.,1.)*.85+t*.18+(n1-.5)*.22)*1.35;}
  al=mix(al,vec3(.72,.71,.69)*max(al.g,.35)*1.35,smoothstep(.55,1.,E+(n2-.5)*.5)*.55);ro=mix(ro,.22,smoothstep(.5,1.,E)*.5);
  float gr=clamp((1.-ao)*1.1-.1+(n1-.5)*.4,0.,1.)*.6+max(-E,0.)*.3;al*=1.-.62*gr;ro=min(ro+gr*.25,.95);}
 else if(pt==4){vec2 g=vec2(vL.x*85.+vL.y*85.,vL.x*85.-vL.y*85.);float f=1.-smoothstep(.2,.7,max(fw.x,fw.y)*85.);bp+=vec2(cos(g.x*3.1416)+cos(g.y*3.1416),cos(g.x*3.1416)-cos(g.y*3.1416))*.22*f;al*=1.+1.6*f*step(.5,fract((g.x+g.y)*.25));}
 else if(pt==5){ // 岩石：多尺度起伏、礦脈、殘溫裂縫
  vec2 e=vec2(.007,0.);float h0=rk(vG);vec3 g=vec3(rk(vG+e.xyy),rk(vG+e.yxy),rk(vG+e.yyx))-h0;g/=e.x;g-=Ng*dot(g,Ng);vec3 Nr=normalize(Ng-g*.050);N=normalize(transpose(mat3(uV2R))*Nr);Ng=Nr;
  float a=vn(vG*3.4),b=vn(vG*11.+3.),c=vn(vG*90.);al=mix(vec3(.120,.106,.097),vec3(.255,.225,.195),smoothstep(.25,.80,a*.6+b*.4));al=mix(al,vec3(.30,.155,.075),smoothstep(.60,.82,vn(vG*4.+9.))*.45);
  al*=(.62+.55*h0)*(.86+.28*c);al=mix(al,vec3(.36,.335,.30),smoothstep(.72,.98,h0)*.35);ro=.9;cav*=clamp(.30+h0*1.05,0.,1.1);
  vec3 cq=vG+.10*vec3(vn(vG*7.),vn(vG*7.+4.),vn(vG*7.+8.));float r=abs(vn(cq*2.5+31.)-.5)+abs(b-.5)*.05,k=1.-smoothstep(.002,.020,r);k*=smoothstep(.40,.58,vn(vG*2.6+21.));em=mix(vec3(1.,.11,.010),vec3(1.,.42,.08),k)*k*k*2.4*(.75+.25*sin(uT*1.3+a*9.));al*=1.-.75*(1.-smoothstep(.010,.055,r));}
 else if(pt==7){float f=fract((vL.x+vL.y)*w+.25),a=max(fw.x+fw.y,.0001)*w,s=smoothstep(.5-a,.5+a,f)-smoothstep(1.-a,1.+a,f)+1.-smoothstep(-a,a,f);al=mix(al,vec3(.022,.024,.026),clamp(s,0.,1.));al*=.9+.2*n1;float ch=max(wear(E,fwidth(vE.x),q,n1,n2),smoothstep(.70,.78,n1*.7+n2*.3));al=mix(al,vec3(.38),ch);me=ch*.45;ro=mix(ro+(n1-.5)*.2,.35,ch);}
 else if(pt==8){float f=max(dot(N,V),0.);em=mix(al,al*.7+.3,f*f*f*.42)*vR.z*uGl*(.80+.28*vn(vec3(vL.xy*14.,uT*1.7)))*(.55+.45*f);al=vec3(.02);}
 else if(pt==9){float k=w>.5?w:62.,x=(vE.z>99.?vL.y:vL.x)*(vE.z>99.?k*.5:k),fa=1.-smoothstep(.22,.7,(vE.z>99.?fw.y:fw.x)*(vE.z>99.?k*.5:k)),f=fract(x)*2.-1.;if(vE.z>99.)bp.y+=f*.75*fa;else bp.x+=f*.75*fa;cav*=mix(.72,1.-.75*f*f*f*f,fa);al*=.86+.28*mix(.5,h1(vec3(floor(x),2.,3.)),fa);ro+=.08*(n1-.5);an=.35;}
 else if(pt==10){ // 鏡片：深色玻璃、同心鍍膜、內部餘光
  float r=vL.z,nv=clamp(dot(N,V),0.,1.);em=al*vR.z*uGl*(.10+1.5*pow(max(1.-r,0.),1.6)+.55*smoothstep(.035,.0,abs(r-.62))+.30*smoothstep(.02,.0,abs(r-.82)))*(.35+.65*nv);sp=1.6+2.*pow(1.-nv,3.);al=mix(vec3(.018,.010,.022),vec3(.05,.02,.06),nv);}
 else if(pt==12){ // 冰晶：假折射＋內部裂紋＋背光
  float nv=clamp(dot(N,V),0.,1.);vec3 R2=refract(-V,N,.74);float to=.35+1.15*h1(floor(Ng*6.+3.5)),k=vn(vG*vec3(7.,15.,15.)+R2*1.6),c=pow(max(1.-abs(vn(vG*vec3(6.,13.,13.)+R2*2.4+5.)-.5)*2.,0.),14.);vec3 b=env(normalize(R2+vec3(0.,.25,0.)),.06,1.);
  em=mix(vec3(.010,.085,.24),vec3(.07,.44,.80),k*k*1.4)*to*.85*uGl+vec3(.25,.72,1.)*b*.42*to+vec3(.5,.9,1.)*(.38*c*to+.40*pow(1.-nv,3.)+1.05*max(E,0.));al=vec3(.02,.05,.07);sp=2.2;}
 else {al*=.9+.2*n1;ro=clamp(ro+(n1-.5)*.2,.1,.95);}
 if(uFr.w>0.&&pt!=8&&pt!=12&&pt!=10){ // 結霜：離霜心越近越厚，朝上與邊緣先結
  float f=1.-length((vG-uFr.xyz)*vec3(1.,.8,.8))/uFr.w;f=smoothstep(.16,.70,f+(vn(vG*11.)-.5)*.55+(vn(vG*37.)-.5)*.42+Ng.y*.16+max(E,0.)*.12);
  al=mix(al,vec3(.40,.52,.60)*(.80+.35*n2),f*.80);me*=1.-f*.85;ro=mix(ro,.55,f);bp*=1.-.5*f;em+=vec3(.6,.9,1.)*f*step(.985,h1(floor(vG*150.)))*.35;}
 if(pt!=5)N=normalize(N-T*bp.y-B*bp.x+(vec3(n1,n2,vn(q*8.+5.))-.5)*.022);
 {vec3 dx=dFdx(vN),dy=dFdy(vN);float k=min((dot(dx,dx)+dot(dy,dy))*.55/max(dot(vN,vN),1e-6),.20);ro=sqrt(sqrt(clamp(ro*ro*ro*ro+k,0.,1.)));}
 float nv=clamp(dot(N,V),1e-3,1.);vec3 bn=N;if(an>0.){vec3 ax=cross(cross(T,V),T);bn=normalize(mix(N,ax/max(length(ax),1e-4),an*.55));}
 vec3 R=reflect(-V,bn),Rg=normalize(mat3(uV2R)*R);
 float ot=0.;for(int i=0;i<5;i++)ot+=gd(s0+Rg*uH*(1.6+float(i)*2.4)).g*.5;float so=exp(-max(ot-.10,0.)*2.6)*mix(1.,ao,.45);
 vec3 F0=mix(vec3(.045)*sp,al,me);float r2=ro*ro;vec4 c0=vec4(-1.,-.0275,-.572,.022)*ro+vec4(1.,.0425,1.04,-.04);float a4=min(c0.x*c0.x,exp2(-9.28*nv))*c0.x+c0.y;vec2 AB=vec2(-1.04,1.04)*a4+c0.zw;
 vec3 S=env(R,r2,mix(sh,1.,.12))*so*(F0*AB.x+AB.y*sp);
 vec3 D=vec3(1.,.955,.88)*1.12*max(dot(N,KD),0.)*sh+(vec3(.40,.66,.90)*.42*max(dot(N,normalize(RD))*.85+.15,0.)+mix(vec3(.11,.066,.04),vec3(.085,.110,.130),N.y*.5+.5)+vec3(.07,.08,.085)*max(N.z,0.))*ao;
 vec3 c=al*(1.-me)*D+S;
 for(int i=0;i<2;i++){vec3 l=uLp[i]-vG;float d2=dot(l,l),d=sqrt(d2);l/=max(d,1e-4);float nl=dot(Ng,l);vec3 h=normalize(l+normalize(mat3(uV2R)*V));
  c+=uLc[i]*uGl/(d2*6.+.12)*(al*(1.-me)*max(nl*.8+.2,0.)+F0*lob(max(dot(Ng,h),0.),max(r2,.09))*max(nl,0.)*.55)*ao;}
 c=c*cav+em;if(!(c.r+c.g+c.b<1e4))c=vec3(0.);gl_FragColor=vec4(clamp(c,0.,40.),1.);}`;
/* 能量材質（預乘 alpha）：模式寫在頂點 w：0 玻璃 1 光球 2 黑洞 3 切割刃 4 尾焰 5 電弧 6 光束 7 寒霧 */
const armoryGlow =
  armoryLib +
  `
vec4 hole(vec3 ro,vec3 rd){const float rs=.100;ro/=rs;const float RP=6.6;float b=dot(ro,rd),c=dot(ro,ro)-RP*RP,h=b*b-c;if(h<=0.)return vec4(0.);
 vec3 p=ro+rd*max(-b-sqrt(h),0.),v=rd,A=normalize(vec3(-.30,1.,.42)),X=normalize(cross(A,vec3(0.,0.,1.))),Y=cross(A,X);vec3 L=cross(p,v);float h2=dot(L,L),a=0.,mn=9.;vec3 col=vec3(0.);
 for(int i=0;i<64;i++){float r=length(p);mn=min(mn,r);if(r<1.){a=1.;break;}if(r>RP+.1)break;float dt=clamp(.16*(r-.75),.05,.42);v-=1.5*h2*p/(r*r*r*r*r)*dt;vec3 o=p;p+=v*dt;float s0=dot(o,A),s1=dot(p,A);
  if(s0*s1<0.){vec3 x=mix(o,p,s0/(s0-s1));float d=length(x),k=smoothstep(2.1,2.7,d)*(1.-smoothstep(3.6,5.7,d));if(k>0.){float ph=atan(dot(x,Y),dot(x,X)),w=uT*5./pow(max(d,1.),1.5);
    vec2 sw=vec2(cos(ph-w),sin(ph-w));float n=vn(vec3(sw*2.6,d*4.5))*.65+vn(vec3(sw*7.,d*13.))*.5;vec3 tg=normalize(cross(A,x));float dp=1.-.42*dot(tg,normalize(v));dp=dp*dp*dp;float hot=1.-smoothstep(2.1,4.4,d);
    vec3 e=mix(vec3(1.,.26,.035),vec3(1.,.78,.48),hot)*(.30+1.35*hot*hot)*(.35+n)*dp;float t=k*clamp(.35+n*.55,0.,1.);col+=(1.-a)*min(e,vec3(2.3))*k;a+=(1.-a)*t*.8;}}}
 float ring=exp(-abs(mn-1.55)*16.)*step(1.,mn);col+=(1.-a)*vec3(1.,.72,.42)*ring*1.1;a=max(a,(1.-a)*ring*.5+a);return vec4(col*uGl,clamp(a,0.,1.));}
void main(){vec3 N=normalize(vN),V=normalize(-vP);float f=clamp(abs(dot(N,V)),0.,1.);int m=int(vE.z+.5);vec3 C=vC.rgb,c=vec3(0.);float a=0.;
 if(m==0){vec3 R=reflect(-V,N);float F=.05+.95*pow(1.-f,4.);c=env(R,.02,1.)*F*1.25+C*.05*pow(1.-f,2.);a=clamp(F*.55+.03,0.,1.);}
 else if(m==1){float g=pow(max(f,0.),2.2);c=C*g*g*(.80+.35*vn(vG*14.+uT*1.5))*uGl;}
 else if(m==2){vec4 h=hole((uV2R*vec4(0.,0.,0.,1.)).xyz,normalize(mat3(uV2R)*vP));c=h.rgb;a=h.a;}
 else if(m==3){float t=vL.z,n=vn(vec3(vL.y*16.-uT*9.,t*9.,uT*2.)),n2=vn(vec3(vL.y*50.-uT*22.,t*4.,3.));t=clamp((1.-t)/.153,0.,1.);float ed=1.-smoothstep(0.,.09,abs(t-.08)),q=max(1.-t,0.);c=(mix(vec3(1.,.55,.22),C,.35)*ed*2.4+C*q*q*q*(.25+2.2*n*n2)*1.3)*uGl;}
 else if(m==4){float t=vL.z,n=vn(vec3(vL.y*18.,vL.x*14.-uT*16.,2.));c=mix(vec3(.85,.97,1.),C,smoothstep(0.,.45,t))*pow(max(1.-t,0.),2.)*(.4+n)*pow(max(f,0.),1.3)*2.6;}
 else if(m==5){float n=vn(vec3(vL.x*11.-uT*5.,vE.y*30.,uT*3.));c=mix(C,vec3(1.),.45*n)*smoothstep(.30,.75,n)*3.2*uGl*sin(clamp(vL.z,0.,1.)*3.1416);}
 else if(m==6){float t=vL.z;c=C*pow(max(f,0.),2.)*(.35+.65*t)*1.3*uGl*(.8+.3*vn(vec3(vL.x*20.-uT*9.,1.,1.)));}
 else{float n=vn(vG*7.-vec3(uT*.35,0.,0.))*.6+vn(vG*17.-vec3(uT*.6,0.,0.))*.4;c=C*pow(max(f,0.),2.5)*smoothstep(.35,.8,n)*.30;}
 if(!(c.r+c.g+c.b<1e4))c=vec3(0.);c=clamp(c,0.,40.);gl_FragColor=vec4(c,a);}`;

/* ── 十二件武器 ──
   light：發光體位置與顏色（照亮周圍零件）；view：縮圖角度 [偏航,俯仰,側傾]；move：會動的圖層；
   size：細長武器略放大，在圓窗裡份量才相當（預設 1）；turn：靜止偏航（切割環要轉開，不然只看得到側面） */
// 長槍在展示頁的展開程度：0.9 秒卡一段，全開停一會再收
const pikeShow = t => {
  const x = (t + 1.2) % 6.2,
    s = a => {
      const q = clamp((x - a) / 0.22, 0, 1);
      return 1 - Math.pow(1 - q, 3) * Math.cos(q * 7);
    };
  return x > 5.4 ? 3 * (1 - sstep(5.4, 5.8, x)) : s(0.9) + s(1.8) + s(2.7);
};
const armorySpec = {
  /* 軌道雷射：厚重後膛 → 熱變色散熱片 → 外露鏡組 → 聚焦頭，被一對音叉長顎夾住（呼應艦艏） */
  laser: {
    light: [
      [0.86, 0, 0],
      [2.4, 0.75, 0.1],
      [-0.1, 0, 0],
      [2.0, 0.6, 0.08],
    ],
    view: [-0.62, 0.3, 0.56],
    size: 1.14,
    glow: t => 0.92 + 0.1 * Math.sin(t * 2.1),
    build(k) {
      const RR = armoryRR;
      k.mat('GRAPH').loft(
        RR(0.92, 1, 0.34),
        [
          [-0.92, 0],
          [-0.92, 0.165],
          [-0.88, 0.19],
          [-0.4, 0.19],
          [-0.32, 0.135],
          [-0.32, 0],
        ],
        { b: 0.012 },
      );
      // 後膛裝甲：左右側板、散熱柵、銘牌
      for (const s of [-1, 1]) {
        k.mat('HULL', 7).at([-0.64, 0.0, s * 0.18], null, () =>
          k.prism(
            [
              [-0.23, -0.085],
              [-0.23, 0.105],
              [-0.17, 0.145],
              [0.1, 0.145],
              [0.22, 0.065],
              [0.22, -0.085],
              [0.12, -0.135],
              [-0.18, -0.135],
            ],
            0.044,
            { b: 0.01 },
          ),
        );
        k.mat('GUN');
        for (let i = 0; i < 6; i++)
          k.at([-0.81 + i * 0.042, -0.02, s * 0.203], [0, 0, -0.35], () => k.box(0.017, 0.125, 0.014, 0.004));
        k.mat('FIRE').at([-0.705, -0.02, s * 0.2035], null, () => k.box(0.22, 0.016, 0.006, 0.002));
        k.mat('ORANGE').at([-0.505, 0.088, s * 0.203], null, () =>
          k.prism(
            [
              [-0.045, -0.02],
              [-0.025, 0.02],
              [0.045, 0.02],
              [0.025, -0.02],
            ],
            0.006,
            { b: 0.002 },
          ),
        );
        k.mat('GRAPH').at([-0.505, -0.045, s * 0.203], null, () => k.box(0.1, 0.085, 0.008, 0.004));
        k.mat('CYAN').at([-0.525, -0.028, s * 0.208], null, () => k.box(0.034, 0.01, 0.004, 0.001));
        k.mat('STEEL').at([-0.485, -0.028, s * 0.207], [0, (-s * armoryPi) / 2, 0], () => k.bolt(0.011));
        for (const [x, y] of [
          [-0.845, 0.085],
          [-0.845, -0.065],
          [-0.555, -0.112],
          [-0.445, 0.052],
        ])
          k.at([x, y, s * 0.201], [0, (-s * armoryPi) / 2, 0], () => k.bolt(0.012));
      }
      k.mat('HULL', 7).at([-0.66, 0.2, 0], null, () =>
        k.prism(
          [
            [-0.2, -0.02],
            [-0.17, 0.028],
            [0.1, 0.028],
            [0.2, -0.02],
          ],
          0.22,
          { b: 0.01 },
        ),
      );
      // 頂部瞄準儀
      k.mat('GRAPH').at([-0.62, 0.258, 0], null, () => k.box(0.2, 0.04, 0.06, 0.01));
      k.at([-0.6, 0.312, 0], null, () => {
        k.mat('HULL').rev(
          [
            [-0.12, 0],
            [-0.12, 0.036],
            [0.07, 0.036],
            [0.085, 0.046],
            [0.14, 0.046],
            [0.14, 0.034],
            [0.118, 0.034],
          ],
          { b: 0.006, s: 20 },
        );
        k.mat('SCOPE').rev(
          [
            [0.108, 0.035],
            [0.12, 0.022],
            [0.124, 0],
          ],
          { s: 20, b: 0 },
        );
        k.mat('KNURL').rev(
          [
            [-0.06, 0.036],
            [-0.06, 0.044],
            [0.0, 0.044],
            [0.0, 0.036],
          ],
          { b: 0.003, s: 20 },
        );
      });
      // 尾蓋與電纜
      k.mat('STEEL').rev(
        [
          [-0.955, 0],
          [-0.955, 0.105],
          [-0.915, 0.12],
          [-0.915, 0.135],
        ],
        { b: 0.008 },
      );
      k.mat('KNURL').rev(
        [
          [-0.985, 0],
          [-0.985, 0.05],
          [-0.95, 0.05],
        ],
        { b: 0.006, s: 24 },
      );
      k.bolts(8, 0.088, -0.955, 0.01, 0.2, -1);
      k.mat('RUBBER');
      for (const s of [-1, 1])
        k.hose(
          [
            [-0.9, -0.11, s * 0.09],
            [-0.99, -0.19, s * 0.12],
            [-0.88, -0.27, s * 0.1],
            [-0.7, -0.258, s * 0.078],
          ],
          0.018,
          { n: 18 },
        );
      // 下掛電容組
      for (const s of [-1, 1])
        k.at([-0.52, -0.248, s * 0.072], null, () => {
          k.mat('GUN').rev(
            [
              [-0.2, 0],
              [-0.2, 0.05],
              [-0.165, 0.062],
              [-0.14, 0.062],
            ],
            { b: 0.006, s: 24 },
          );
          k.mat('COPPER').rev(
            [
              [-0.14, 0.056],
              [0.1, 0.056],
            ],
            { s: 24 },
          );
          k.mat('GUN').rev(
            [
              [0.1, 0.062],
              [0.13, 0.062],
              [0.165, 0.045],
              [0.165, 0],
            ],
            { b: 0.006, s: 24 },
          );
          k.mat('ORANGE').rev(
            [
              [-0.045, 0.056],
              [-0.045, 0.063],
              [-0.005, 0.063],
              [-0.005, 0.056],
            ],
            { b: 0.003, s: 24 },
          );
        });
      k.mat('GRAPH').at([-0.52, -0.18, 0], null, () => k.box(0.1, 0.06, 0.2, 0.01));
      k.at([-0.38, -0.18, 0], null, () => k.box(0.05, 0.06, 0.18, 0.01));
      // 散熱段：熾熱內管＋熱變色鰭片＋四支拉桿
      k.mat('FIRE').rev(
        [
          [-0.34, 0.074],
          [0.16, 0.074],
        ],
        { s: 24 },
      );
      for (let i = 0; i < 9; i++) {
        const x = -0.28 + i * 0.048,
          q = 0.215 - 0.005 * Math.abs(i - 4);
        k.mat('TITAN').rev(
          [
            [x - 0.008, 0.076],
            [x - 0.008, q],
            [x + 0.008, q],
            [x + 0.008, 0.076],
          ],
          { b: 0.004, s: 40 },
        );
      }
      k.mat('STEEL');
      k.ring(
        4,
        0.168,
        0,
        () =>
          k.at([-0.08, 0, 0], null, () =>
            k.rev(
              [
                [-0.25, 0.014],
                [0.25, 0.014],
              ],
              { s: 10 },
            ),
          ),
        0.785,
      );
      // 中段卡箍
      k.mat('HULL').rev(
        [
          [0.14, 0.1],
          [0.14, 0.18],
          [0.165, 0.198],
          [0.215, 0.198],
          [0.235, 0.18],
          [0.235, 0.1],
        ],
        { b: 0.009, s: 40 },
      );
      k.mat('ORANGE').rev(
        [
          [0.177, 0.198],
          [0.177, 0.202],
          [0.203, 0.202],
          [0.203, 0.198],
        ],
        { b: 0.002, s: 40 },
      );
      k.bolts(12, 0.15, 0.235, 0.0085, 0.13);
      // 外露鏡組：三片光學環
      k.mat('GUN').rev(
        [
          [0.23, 0.078],
          [0.3, 0.078],
          [0.3, 0.06],
          [0.62, 0.06],
        ],
        { b: 0.006, s: 24 },
      );
      for (const [x, q] of [
        [0.3, 0.14],
        [0.365, 0.152],
        [0.43, 0.164],
      ]) {
        k.mat('BRASS').rev(
          [
            [x - 0.013, q - 0.026],
            [x - 0.013, q],
            [x + 0.013, q],
            [x + 0.013, q - 0.026],
          ],
          { b: 0.005, s: 36, closed: 1 },
        );
        k.mat('LENS').rev(
          [
            [x - 0.004, 0.058],
            [x - 0.01, q * 0.5],
            [x - 0.004, q - 0.022],
          ],
          { s: 32, b: 0 },
        );
        k.rev(
          [
            [x + 0.004, q - 0.022],
            [x + 0.01, q * 0.5],
            [x + 0.004, 0.058],
          ],
          { s: 32, b: 0 },
        );
      }
      // 聚焦頭：短喇叭罩、石墨環、鋼唇、主鏡
      k.mat('HULL', 6).rev(
        [
          [0.48, 0.1],
          [0.48, 0.185],
          [0.52, 0.215],
          [0.62, 0.24],
          [0.655, 0.24],
        ],
        { b: 0.01, s: 48 },
      );
      k.mat('GRAPH').rev(
        [
          [0.655, 0.23],
          [0.695, 0.23],
        ],
        { s: 48 },
      );
      k.mat('STEEL').rev(
        [
          [0.695, 0.224],
          [0.695, 0.25],
          [0.75, 0.25],
          [0.762, 0.238],
          [0.762, 0.214],
          [0.728, 0.2],
        ],
        { b: 0.006, s: 48 },
      );
      k.mat('LENS').rev(
        [
          [0.725, 0.204],
          [0.752, 0.165],
          [0.77, 0.105],
          [0.778, 0.045],
          [0.78, 0],
        ],
        { s: 48, b: 0, sm: 0.5 },
      );
      k.bolts(16, 0.227, 0.761, 0.007, 0.1);
      k.mat('GUN').ring(20, 0.23, 0.675, () => k.box(0.032, 0.014, 0.02, 0.003));
      // 音叉長顎：石墨骨架、白色裝甲、熾熱內緣、三枚磁極
      k.ring(
        2,
        0,
        0,
        () => {
          k.mat('GRAPH').prism(
            [
              [0.12, 0.185],
              [0.19, 0.265],
              [0.4, 0.325],
              [0.92, 0.33],
              [1.17, 0.285],
              [1.36, 0.18],
              [1.375, 0.14],
              [1.335, 0.138],
              [1.16, 0.2],
              [0.93, 0.238],
              [0.82, 0.262],
              [0.44, 0.262],
              [0.3, 0.22],
              [0.24, 0.185],
            ],
            0.1,
            { b: 0.012 },
          );
          k.mat('HULL', 5).prism(
            [
              [0.36, 0.3],
              [0.43, 0.35],
              [0.9, 0.356],
              [1.02, 0.336],
              [0.985, 0.292],
              [0.9, 0.3],
              [0.46, 0.3],
            ],
            0.13,
            { b: 0.01 },
          );
          k.mat('HULL').prism(
            [
              [1.045, 0.332],
              [1.17, 0.306],
              [1.3, 0.232],
              [1.27, 0.212],
              [1.15, 0.262],
              [1.02, 0.29],
            ],
            0.118,
            { b: 0.008 },
          );
          for (const s of [-1, 1]) {
            k.mat('ORANGE').at([0.7, 0.328, s * 0.0655], null, () =>
              k.prism(
                [
                  [-0.07, -0.01],
                  [-0.055, 0.01],
                  [0.07, 0.01],
                  [0.055, -0.01],
                ],
                0.006,
                { b: 0.002 },
              ),
            );
            k.mat('STEEL');
            for (const [x, y] of [
              [0.5, 0.326],
              [0.88, 0.33],
            ])
              k.at([x, y, s * 0.065], [0, (-s * armoryPi) / 2, 0], () => k.bolt(0.013));
            k.mat('GUN').at([0.7, 0.284, s * 0.051], null, () => k.box(0.3, 0.02, 0.012, 0.004));
          }
          k.mat('FIRE').prism(
            [
              [0.84, 0.262],
              [0.94, 0.24],
              [1.165, 0.2],
              [1.33, 0.141],
              [1.325, 0.13],
              [1.155, 0.187],
              [0.93, 0.226],
              [0.84, 0.25],
            ],
            0.028,
            { b: 0.003 },
          );
          for (const [x, y, a] of [
            [0.905, 0.222, -0.18],
            [1.035, 0.198, -0.2],
            [1.16, 0.168, -0.3],
          ])
            k.at([x, y, 0], [0, 0, a - armoryPi / 2], () => {
              k.mat('BRASS').rev(
                [
                  [-0.03, 0.03],
                  [0.006, 0.03],
                  [0.012, 0.022],
                  [0.012, 0],
                ],
                { b: 0.004, s: 16 },
              );
              k.mat('COPPER').rev(
                [
                  [-0.024, 0.034],
                  [-0.006, 0.034],
                ],
                { s: 16 },
              );
              k.mat('STEEL').rev(
                [
                  [0.01, 0.014],
                  [0.034, 0.006],
                  [0.036, 0],
                ],
                { b: 0, s: 12 },
              );
            });
        },
        0,
      );
      k.on('E', () => {
        k.mat('FIRE', 1).at([1.1, 0, 0], null, () => k.rev(armoryBall(0.105), { s: 24, b: 0 }));
        k.mat('WHITE', 1).at([1.1, 0, 0], null, () => k.rev(armoryBall(0.042), { s: 16, b: 0 }));
        k.mat('FIRE', 6).rev(
          [
            [0.765, 0.15],
            [0.95, 0.05],
            [1.1, 0.01],
          ],
          { s: 24, sm: -1 },
        );
        for (const [x, y] of [
          [0.918, 0.186],
          [1.045, 0.162],
          [1.172, 0.132],
        ])
          for (const s of [-1, 1])
            k.mat('FIRE', 5).tube(
              [
                [x, s * y, 0],
                [x + 0.05, s * y * 0.55, 0.02 * s],
                [1.1, 0, 0],
              ],
              0.0045,
              { n: 10, s: 5 },
            );
      });
    },
  },

  /* 洲際飛彈齊射：七連裝六角彈架，彼此錯位的彩色彈頭 */
  missile: {
    light: [
      [-1.0, 0, 0],
      [1.2, 0.4, 0.06],
      [-0.9, 0.2, 0.2],
      [0, 0, 0],
    ],
    view: [-0.74, 0.36, 0.4],
    size: 1.08,
    glow: t => 0.95 + 0.08 * Math.sin(t * 3),
    build(k) {
      const one = (noseM, band) => {
        // 單枚飛彈：噴嘴、彈體分段、鴨翼、卵形彈頭
        k.mat('GUN').rev(
          [
            [-0.74, 0.03],
            [-0.84, 0.066],
            [-0.845, 0.072],
            [-0.835, 0.074],
            [-0.74, 0.045],
            [-0.735, 0.085],
          ],
          { b: 0.002, s: 20 },
        );
        k.mat('FIRE').rev(
          [
            [-0.785, 0.046],
            [-0.775, 0],
          ],
          { s: 14, b: 0 },
        );
        k.mat('HULL').rev(
          [
            [-0.735, 0.06],
            [-0.735, 0.094],
            [-0.7, 0.106],
            [-0.46, 0.106],
          ],
          { b: 0.006, s: 28 },
        );
        k.mat('GUN').rev(
          [
            [-0.46, 0.1],
            [-0.44, 0.1],
          ],
          { s: 28 },
        );
        k.mat('HULL', 5).rev(
          [
            [-0.44, 0.106],
            [0.14, 0.106],
          ],
          { b: 0.006, s: 28 },
        );
        k.mat('GRAPH').rev(
          [
            [0.14, 0.106],
            [0.145, 0.109],
            [0.205, 0.109],
            [0.21, 0.106],
          ],
          { b: 0.002, s: 28 },
        );
        k.mat(band).rev(
          [
            [0.225, 0.106],
            [0.225, 0.1085],
            [0.25, 0.1085],
            [0.25, 0.106],
          ],
          { b: 0.001, s: 28 },
        );
        k.mat('HULL').rev(
          [
            [0.21, 0.1055],
            [0.29, 0.1055],
          ],
          { s: 28 },
        );
        k.mat('STEEL').rev(
          [
            [0.29, 0.101],
            [0.302, 0.101],
          ],
          { s: 28 },
        );
        k.mat(noseM).rev(
          [
            [0.302, 0.1055],
            [0.36, 0.102],
            [0.42, 0.092],
            [0.48, 0.075],
            [0.53, 0.054],
            [0.565, 0.034],
            [0.58, 0.022],
          ],
          { b: 0.002, s: 28, sm: 0.6 },
        );
        k.mat('STEEL').rev(
          [
            [0.578, 0.023],
            [0.6, 0.019],
            [0.625, 0.007],
            [0.68, 0.005],
            [0.68, 0],
          ],
          { b: 0.002, s: 12 },
        );
        k.mat('GUN').at([-0.15, 0.108, 0], null, () => k.box(0.52, 0.01, 0.022, 0.003));
      };
      const fin = () => {
        k.mat('GRAPH').prism(
          [
            [-0.72, 0.1],
            [-0.755, 0.205],
            [-0.655, 0.215],
            [-0.44, 0.1],
          ],
          0.016,
          { b: 0.005 },
        );
        k.mat('ORANGE').prism(
          [
            [-0.7515, 0.19],
            [-0.757, 0.209],
            [-0.655, 0.219],
            [-0.622, 0.2],
          ],
          0.019,
          { b: 0.004 },
        );
        k.mat('STEEL').prism(
          [
            [-0.7, 0.1],
            [-0.7, 0.122],
            [-0.5, 0.122],
            [-0.47, 0.1],
          ],
          0.03,
          { b: 0.005 },
        );
      };
      const can = () => {
        k.mat('GUN').prism(
          [
            [0.02, 0.1],
            [0.0, 0.16],
            [0.045, 0.162],
            [0.12, 0.1],
          ],
          0.011,
          { b: 0.003 },
        );
      };
      const N = ['ORANGE', 'YELLOW', 'ORANGE', 'YELLOW', 'ORANGE', 'YELLOW'],
        R = 0.262;
      k.at([0.24, 0, 0], null, () => one('RED', 'RED'));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * armoryTau + armoryPi / 6;
        k.at([0, 0, 0], [a, 0, 0], () =>
          k.at([i % 2 ? 0.1 : -0.02, R, 0], null, () => {
            one(N[i], i % 2 ? 'ORANGE' : 'RED');
            for (const s of [-1, 0, 1])
              k.at([0, 0, 0], [s * 1.12, 0, 0], () => {
                fin();
                if (s) can();
              });
          }),
        );
      }
      // 彈架：兩道六角框、每枚一組抱箍、連接腹板、三根縱樑
      for (const x of [-0.34, 0.06]) {
        const w = 0.04;
        k.mat('GRAPH').loft(
          armoryNg(6, armoryPi / 6),
          [
            [x - w, 0.43],
            [x - w, 0.474],
            [x + w, 0.474],
            [x + w, 0.43],
          ],
          { b: 0.01, closed: 1, cb: 0.03 },
        );
        k.mat('STEEL');
        k.at([x, 0, 0], null, () => {
          const c = () =>
            k.rev(
              [
                [-0.022, 0.108],
                [-0.022, 0.128],
                [0.022, 0.128],
                [0.022, 0.108],
              ],
              { b: 0.005, s: 28, closed: 1 },
            );
          c();
          k.ring(6, R, 0, c, armoryPi / 6);
        });
        k.mat('GUN').ring(6, 0.131, x, () => k.box(0.03, 0.03, 0.052, 0.006), armoryPi / 6);
        k.ring(6, 0.4, x, () => k.box(0.036, 0.05, 0.07, 0.008), armoryPi / 6);
        k.ring(6, 0.262, x, () => k.box(0.026, 0.17, 0.018, 0.004), 0);
        k.mat('HAZ', 11).ring(3, 0.4105, x, () => k.box(0.081, 0.02, 0.2, 0.004), 0);
        k.bolts(6, 0.42, x + w, 0.012, armoryPi / 6);
        k.ring(
          6,
          0.474,
          x,
          () => {
            k.mat('HULL').box(0.1, 0.034, 0.07, 0.01);
            k.mat('STEEL').at([0, 0.016, 0], [0, 0, armoryPi / 2], () => k.bolt(0.014));
          },
          armoryPi / 6,
        );
      }
      k.ring(
        3,
        0.446,
        -0.14,
        i => {
          k.mat('HULL', 6).box(0.62, 0.052, 0.058, 0.012);
          k.mat('GUN').at([0, 0.027, 0], null, () => k.box(0.24, 0.01, 0.036, 0.003));
          k.mat(i ? 'FIRE' : 'CYAN').at([0.0, 0.033, 0], null, () => k.box(0.1, 0.005, 0.01, 0.002));
        },
        armoryPi / 6 + armoryPi / 3,
      );
      // 點火歧管
      k.mat('BRASS').rev(
        [
          [-0.56, 0.12],
          [-0.575, 0.135],
          [-0.56, 0.15],
          [-0.545, 0.135],
        ],
        { closed: 1, b: 0, s: 36, sm: -1 },
      );
      k.mat('RUBBER').ring(
        6,
        0,
        0,
        () =>
          k.hose(
            [
              [-0.56, 0.145, 0.0],
              [-0.6, 0.18, 0.05],
              [-0.66, 0.205, 0.07],
              [-0.7, 0.2, 0.03],
            ],
            0.01,
            { n: 12, s: 6, fit: 'BRASS' },
          ),
        0,
      );
      k.on('E', () => {
        const j = (x, y, a) =>
          k.at([0, 0, 0], [a, 0, 0], () =>
            k.at([x, y, 0], null, () => {
              k.mat('FIRE', 1).at([-0.8, 0, 0], null, () => k.rev(armoryBall(0.062), { s: 14, b: 0 }));
            }),
          );
        j(0.24, 0, 0);
        for (let i = 0; i < 6; i++) j(i % 2 ? 0.1 : -0.02, R, (i / 6) * armoryTau + armoryPi / 6);
      });
    },
  },

  /* 小行星撞擊：巨岩被四支液壓爪扣在推進座上 */
  asteroid: {
    light: [
      [-1.02, 0, 0],
      [0.25, 0.9, 1.2],
      [0.25, 0.1, 0.3],
      [0.5, 0.12, 0.02],
    ],
    view: [-0.62, 0.3, 0.22],
    glow: t => 0.9 + 0.12 * Math.sin(t * 5) * Math.sin(t * 3.1),
    build(k) {
      const cr = [
        [0.35, 0.55, 0.75, 0.42, 0.2],
        [0.75, -0.3, 0.55, 0.3, 0.13],
        [0.1, -0.75, 0.62, 0.26, 0.11],
        [0.62, 0.7, -0.3, 0.36, 0.15],
        [-0.15, 0.3, 0.95, 0.24, 0.1],
        [0.95, 0.2, 0.12, 0.22, 0.1],
        [0.3, -0.2, 0.93, 0.16, 0.07],
        [0.55, 0.15, -0.85, 0.4, 0.16],
        [0.8, 0.42, 0.42, 0.14, 0.06],
      ].map(c => {
        const l = Math.hypot(c[0], c[1], c[2]);
        return [c[0] / l, c[1] / l, c[2] / l, c[3], c[4]];
      });
      k.mat('ROCK').at([0.22, 0, 0], null, () =>
        k.rock(0.565, 5, v => {
          const [x, y, z] = v,
            n = armoryNoise;
          let r = 0.8 + 0.42 * n(x * 1.5 + 7, y * 1.5 + 3, z * 1.5 + 5);
          const f = n(x * 2.6 + 11, y * 2.6, z * 2.6 + 9);
          r +=
            0.14 * (1 - Math.abs(f * 2 - 1)) +
            0.07 * n(x * 6, y * 6 + 4, z * 6) +
            0.03 * n(x * 14 + 3, y * 14, z * 14) +
            0.014 * n(x * 30, y * 30, z * 30 + 7);
          for (const c of cr) {
            const o = x * c[0] + y * c[1] + z * c[2];
            if (o < Math.cos(c[3] * 1.5)) continue;
            const d = Math.acos(Math.min(1, o)) / c[3];
            {
              const b = d < 1 ? (d * d - 1) * c[4] : 0,
                rim = Math.exp(-((d - 1.02) ** 2) * 22) * c[4] * 0.32;
              r += b * 0.9 + rim;
            }
          }
          return r * (1 + 0.1 * x);
        }),
      );
      // 承座：碟形托盤、環樑、推進艙
      k.mat('GRAPH').rev(
        [
          [-0.3, 0.4],
          [-0.4, 0.44],
          [-0.5, 0.44],
          [-0.5, 0.3],
          [-0.44, 0.28],
          [-0.36, 0.24],
          [-0.34, 0.0],
        ],
        { b: 0.012, s: 48 },
      );
      k.mat('HULL', 6).rev(
        [
          [-0.335, 0.432],
          [-0.345, 0.466],
          [-0.475, 0.466],
          [-0.495, 0.435],
        ],
        { b: 0.012, s: 48 },
      );
      k.mat('HAZ', 9).rev(
        [
          [-0.385, 0.467],
          [-0.385, 0.47],
          [-0.435, 0.47],
          [-0.435, 0.467],
        ].reverse(),
        { b: 0.001, s: 48 },
      );
      k.mat('GUN').rev(
        [
          [-0.78, 0],
          [-0.78, 0.23],
          [-0.74, 0.27],
          [-0.62, 0.27],
          [-0.58, 0.31],
          [-0.49, 0.31],
        ],
        { b: 0.01, s: 40 },
      );
      k.mat('HULL', 7).rev(
        [
          [-0.735, 0.268],
          [-0.735, 0.282],
          [-0.625, 0.282],
          [-0.625, 0.268],
        ],
        { b: 0.008, s: 40 },
      );
      k.bolts(16, 0.375, -0.5, 0.012, 0, -1);
      // 噴嘴：一大四小
      const bell = (s, n) =>
        k.at(
          [-0.76, 0, 0],
          null,
          () => {
            k.mat('STEEL').rev(
              [
                [-0.055, 0.062],
                [-0.03, 0.075],
                [-0.03, 0.1],
                [0.02, 0.1],
              ],
              { b: 0.004, s: n },
            );
            k.mat('TITAN').rev(
              [
                [-0.23, 0.118],
                [-0.235, 0.132],
                [-0.225, 0.136],
                [-0.17, 0.118],
                [-0.1, 0.085],
                [-0.05, 0.058],
              ],
              { b: 0, s: n, sm: 0.7 },
            );
            k.mat('GUN').rev(
              [
                [-0.05, 0.045],
                [-0.1, 0.072],
                [-0.17, 0.105],
                [-0.23, 0.12],
              ].reverse(),
              { b: 0, s: n, sm: 0.6 },
            );
            k.mat('CYAN').rev(
              [
                [-0.11, 0.074],
                [-0.095, 0],
              ],
              { s: n, b: 0 },
            );
            k.mat('STEEL');
            for (let i = 0; i < 3; i++)
              k.rev(
                [
                  [-0.108 - i * 0.045, 0.09 + i * 0.0165],
                  [-0.1 - i * 0.045, 0.096 + i * 0.0165],
                  [-0.095 - i * 0.045, 0.082 + i * 0.0165],
                ],
                { b: 0, s: n },
              );
          },
          s,
        );
      bell(1.15, 30);
      k.ring(4, 0.235, 0.045, () => bell(0.62, 16), 0);
      // 液壓爪
      k.ring(
        4,
        0,
        0,
        i => {
          const J = (x, y, r, w) => {
            k.at([x, y, 0], [0, armoryPi / 2, 0], () => {
              k.mat('STEEL').rev(
                [
                  [-w, 0],
                  [-w, r],
                  [w, r],
                  [w, 0],
                ],
                { b: 0.007, s: 16 },
              );
              k.mat('GUN').rev(
                [
                  [-w - 0.012, 0],
                  [-w - 0.012, r * 0.55],
                  [w + 0.012, r * 0.55],
                  [w + 0.012, 0],
                ],
                { b: 0.004, s: 6 },
              );
            });
          };
          k.mat('GRAPH').prism(
            [
              [-0.5, 0.4],
              [-0.52, 0.5],
              [-0.44, 0.545],
              [-0.38, 0.5],
              [-0.36, 0.42],
            ],
            0.115,
            { b: 0.01 },
          );
          for (const s of [-1, 1])
            k.mat('HULL', 7).at([0, 0, s * 0.044], null, () =>
              k.prism(
                [
                  [-0.46, 0.455],
                  [-0.475, 0.505],
                  [-0.18, 0.755],
                  [-0.1, 0.755],
                  [-0.09, 0.7],
                  [-0.14, 0.655],
                  [-0.4, 0.455],
                ],
                0.03,
                { b: 0.008 },
              ),
            );
          k.mat('HAZ', 9).prism(
            [
              [-0.155, 0.665],
              [-0.16, 0.755],
              [-0.08, 0.785],
              [0.32, 0.765],
              [0.385, 0.705],
              [0.36, 0.645],
              [0.28, 0.655],
              [-0.07, 0.67],
            ],
            0.066,
            { b: 0.01 },
          );
          k.mat('GRAPH').at([0.1, 0.778, 0], null, () => k.box(0.26, 0.03, 0.09, 0.01));
          k.mat('GUN').prism(
            [
              [0.3, 0.655],
              [0.31, 0.735],
              [0.39, 0.74],
              [0.56, 0.63],
              [0.66, 0.455],
              [0.655, 0.375],
              [0.6, 0.44],
              [0.5, 0.555],
              [0.4, 0.63],
            ],
            0.08,
            { b: 0.012 },
          );
          k.mat('STEEL').prism(
            [
              [0.545, 0.6],
              [0.575, 0.635],
              [0.685, 0.455],
              [0.675, 0.34],
              [0.64, 0.365],
              [0.635, 0.455],
            ],
            0.046,
            { b: 0.01 },
          );
          k.mat('RUBBER').at([0.1, 0.64, 0], null, () => k.box(0.24, 0.05, 0.1, 0.01));
          J(-0.44, 0.485, 0.05, 0.075);
          J(-0.125, 0.715, 0.052, 0.07);
          J(0.345, 0.7, 0.046, 0.058);
          k.mat('STEEL').tube(
            [
              [-0.3, 0.6, 0],
              [-0.02, 0.812, 0],
            ],
            0.013,
            { n: 1, s: 10 },
          );
          k.mat('GUN').tube(
            [
              [-0.4, 0.56, 0],
              [-0.2, 0.69, 0],
            ],
            0.026,
            { n: 1, s: 12 },
          );
          k.mat('RUBBER');
          for (const s of [-1, 1])
            k.hose(
              [
                [-0.46, 0.5, s * 0.075],
                [-0.34, 0.66, s * 0.085],
                [-0.14, 0.8, s * 0.075],
                [0.02, 0.785, s * 0.048],
              ],
              0.011,
              { n: 10, s: 5 },
            );
        },
        armoryPi / 4,
      );
      k.ring(
        4,
        0.455,
        -0.415,
        i => {
          k.mat('GRAPH').box(0.15, 0.05, 0.15, 0.012);
          k.mat('HULL').at([0, 0.03, 0], null, () => k.box(0.1, 0.03, 0.1, 0.01));
          k.mat('GUN').at([0, 0.046, 0], null, () => k.box(0.06, 0.01, 0.06, 0.004));
          k.mat('CYAN').at([0, 0.052, 0], null, () => k.box(0.034, 0.005, 0.012, 0.001));
          k.mat('STEEL');
          for (const u of [-1, 1])
            for (const z of [-1, 1]) k.at([u * 0.061, 0.024, z * 0.061], [0, 0, armoryPi / 2], () => k.bolt(0.01));
        },
        0,
      );
      k.on('E', () => {
        armoryFlame(k, -0.9, 0.125, 0.34);
        k.ring(4, 0.235, 0, () => armoryFlame(k, -0.83, 0.068, 0.2), 0);
      });
    },
  },

  /* 反物質炸彈：玻璃磁瓶中央懸浮紫藍核心，外彎籠肋把兩端磁極拉在一起 */
  antimatter: {
    light: [
      [0, 0, 0],
      [1.1, 0.52, 3.4],
      [0, 0, 0],
      [0, 0, 0],
    ],
    view: [-0.52, 0.28, 0.55],
    size: 1.08,
    glow: t => 0.92 + 0.1 * Math.sin(t * 2.6) + 0.05 * Math.sin(t * 17),
    move: {
      a: (g, t) => {
        g.rotation.x = t * 0.4;
      },
      Ea: (g, t) => {
        g.rotation.x = -t * 0.9;
      },
    },
    build(k) {
      const end = () => {
        // 端蓋（朝 +X）：磁極、線圈、冷卻環、裝甲
        k.mat('STEEL').rev(
          [
            [0.205, 0],
            [0.205, 0.022],
            [0.25, 0.055],
            [0.36, 0.115],
          ],
          { b: 0.005, s: 32 },
        );
        k.mat('COPPER', 44).rev(
          [
            [0.335, 0.12],
            [0.345, 0.15],
            [0.435, 0.185],
            [0.45, 0.165],
          ],
          { b: 0.01, s: 40 },
        );
        k.mat('GUN').rev(
          [
            [0.445, 0.15],
            [0.445, 0.235],
            [0.47, 0.262],
            [0.485, 0.33],
          ],
          { b: 0.006, s: 40 },
        );
        k.mat('STEEL').rev(
          [
            [0.475, 0.292],
            [0.462, 0.312],
            [0.462, 0.352],
            [0.48, 0.368],
            [0.535, 0.368],
          ],
          { b: 0.007, s: 48 },
        );
        k.mat('VIOLET').rev(
          [
            [0.446, 0.205],
            [0.44, 0.218],
            [0.446, 0.231],
          ],
          { b: 0, s: 40, sm: -1 },
        );
        k.mat('GRAPH').rev(
          [
            [0.535, 0.352],
            [0.565, 0.352],
          ],
          { s: 44 },
        );
        k.mat('HULL', 5).loft(
          armoryNg(8, armoryPi / 8),
          [
            [0.56, 0.3],
            [0.56, 0.378],
            [0.595, 0.4],
            [0.695, 0.4],
            [0.795, 0.3],
            [0.795, 0.2],
          ],
          { b: 0.012, cb: 0.014 },
        );
        k.ring(
          8,
          0.378,
          0.645,
          i => {
            k.mat(i % 2 ? 'GUN' : 'ORANGE').box(0.06, 0.016, i % 2 ? 0.1 : 0.05, 0.005);
          },
          armoryPi / 8 + armoryPi / 8,
        );
      };
      end();
      k.mat('GUN').rev(
        [
          [0.795, 0.225],
          [0.835, 0.215],
          [0.855, 0.17],
        ],
        { b: 0.008, s: 36 },
      );
      k.mat('ORANGE').rev(
        [
          [0.8, 0.185],
          [0.875, 0.176],
          [0.935, 0.135],
          [0.97, 0.08],
          [0.982, 0],
        ],
        { b: 0.006, s: 32, sm: 0.7 },
      );
      k.mat('STEEL').rev(
        [
          [0.97, 0.04],
          [1.015, 0.032],
          [1.015, 0],
        ],
        { b: 0.006, s: 16 },
      );
      k.ring(
        3,
        0.118,
        0.93,
        () =>
          k.at([0, 0, 0], [0, 0, 0.75], () =>
            k.rev(
              [
                [-0.02, 0.018],
                [0.05, 0.014],
                [0.055, 0],
              ],
              { b: 0.003, s: 10 },
            ),
          ),
        0.4,
      );
      k.bolts(8, 0.255, 0.795, 0.015, 0.0);
      k.at([0, 0, 0], [0, armoryPi, 0], () => {
        end();
        k.mat('STEEL').rev(
          [
            [0.795, 0.245],
            [0.855, 0.225],
            [0.855, 0.15],
          ],
          { b: 0.01, s: 36 },
        );
        k.mat('KNURL').rev(
          [
            [0.855, 0.175],
            [0.925, 0.175],
            [0.94, 0.155],
            [0.94, 0.1],
          ],
          { b: 0.008, s: 32 },
        );
        k.mat('GUN').rev(
          [
            [0.94, 0.115],
            [0.99, 0.095],
            [0.99, 0],
          ],
          { b: 0.008, s: 24 },
        );
        k.mat('CYAN').rev(
          [
            [0.9905, 0.05],
            [0.994, 0.04],
            [0.994, 0],
          ],
          { b: 0, s: 16 },
        );
        k.bolts(8, 0.27, 0.795, 0.013, 0.39);
      });
      // 尾翼：骨架＋內嵌面板
      k.ring(
        4,
        0,
        0,
        () => {
          k.mat('GRAPH').prism(
            [
              [-0.6, 0.375],
              [-0.7, 0.56],
              [-0.96, 0.64],
              [-1.04, 0.6],
              [-1.0, 0.36],
              [-0.8, 0.27],
            ],
            0.034,
            { b: 0.009 },
          );
          k.mat('HULL').prism(
            [
              [-0.655, 0.415],
              [-0.715, 0.548],
              [-0.8, 0.578],
              [-0.765, 0.375],
              [-0.72, 0.36],
            ],
            0.048,
            { b: 0.008 },
          );
          k.mat('GUN');
          for (let i = 0; i < 4; i++)
            k.prism(
              [
                [-0.8 - i * 0.038, 0.4 - i * 0.012],
                [-0.825 - i * 0.038, 0.545 + i * 0.01],
                [-0.845 - i * 0.038, 0.55 + i * 0.01],
                [-0.82 - i * 0.038, 0.395 - i * 0.012],
              ],
              0.046,
              { b: 0.005 },
            );
          k.mat('ORANGE').prism(
            [
              [-0.93, 0.632],
              [-0.96, 0.655],
              [-1.055, 0.61],
              [-1.035, 0.48],
              [-1.012, 0.49],
              [-1.012, 0.585],
              [-0.96, 0.612],
            ],
            0.042,
            { b: 0.006 },
          );
          k.mat('STEEL');
          for (const s of [-1, 1]) k.at([-0.735, 0.46, s * 0.024], [0, (-s * armoryPi) / 2, 0], () => k.bolt(0.014));
        },
        0,
      );
      // 外彎籠肋：鋼骨、陶瓷絕緣套、中央卡扣
      k.ring(
        6,
        0,
        0,
        () => {
          const Y = x => 0.335 + 0.165 * Math.cos(((x / 0.47) * armoryPi) / 2);
          const p = [];
          for (let i = 0; i <= 8; i++) {
            const x = -0.47 + (0.94 * i) / 8;
            p.push([x, Y(x), 0]);
          }
          k.mat('STEEL').tube(p, 0.017, { n: 20, s: 9 });
          k.mat('CERAM');
          for (const s of [-1, 1])
            for (let j = 0; j < 4; j++) {
              const x = s * (0.395 - j * 0.034);
              k.at([x, Y(x), 0], [0, 0, -s * (0.62 - j * 0.05)], () =>
                k.rev(
                  [
                    [-0.011, 0.015],
                    [-0.011, 0.033],
                    [0.011, 0.033],
                    [0.011, 0.015],
                  ],
                  { b: 0.005, s: 14 },
                ),
              );
            }
          k.mat('GRAPH').at([0, 0.503, 0], null, () => k.box(0.12, 0.046, 0.062, 0.011));
          k.mat('VIOLET').at([0, 0.527, 0], null, () => k.box(0.058, 0.006, 0.016, 0.002));
        },
        armoryPi / 6,
      );
      k.mat('GUN').rev(
        [
          [-0.014, 0.482],
          [-0.014, 0.504],
          [0.014, 0.504],
          [0.014, 0.482],
        ],
        { closed: 1, b: 0.004, s: 60 },
      );
      // 約束環（緩慢旋轉）
      k.on('a', () => {
        for (const x of [-0.205, 0.205]) {
          k.mat('COPPER', 101).rev(armoryTorus(x, 0.262, 0.03, 12), { closed: 1, b: 0, s: 48, sm: -1 });
          k.mat('GUN').ring(
            5,
            0.262,
            x,
            i => {
              k.box(0.078, 0.08, 0.066, 0.01);
              k.mat('HULL').at([0, 0.042, 0], null, () => k.box(0.038, 0.01, 0.034, 0.003));
              k.mat('GUN');
            },
            0,
          );
        }
      });
      k.on('Ea', () => {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * armoryTau + 0.3,
            q = 0.15 + 0.045 * (i % 3),
            c = Math.cos(a),
            s = Math.sin(a);
          k.mat('VIOLET', 5).tube(
            [
              [-0.21, 0.01 * c, 0.01 * s],
              [-0.13, q * 0.95 * c, q * 0.95 * s],
              [0, q * 1.25 * c, q * 1.25 * s],
              [0.13, q * 0.95 * c, q * 0.95 * s],
              [0.21, 0.01 * c, 0.01 * s],
            ],
            0.0055,
            { n: 22, s: 5 },
          );
        }
      });
      k.on('S', () => {
        k.mat('VIOLET').rev(armoryBall(0.105), { s: 28, b: 0 });
      });
      k.on('E', () => {
        k.mat('VIOLET', 1).rev(armoryBall(0.3), { s: 28, b: 0 });
        const g = [];
        for (let i = 0; i <= 16; i++) {
          const x = -0.455 + (0.91 * i) / 16;
          g.push([x, 0.3 + 0.125 * Math.pow(Math.cos(((x / 0.455) * armoryPi) / 2), 0.8)]);
        }
        k.mat('VIOLET', 0).rev(g, { s: 44, b: 0, sm: -1 });
      });
    },
  },

  /* 微型黑洞：事件視界與細吸積環，懸在三軸環架中央 */
  blackhole: {
    light: [
      [0, 0, 0],
      [2.2, 0.85, 0.22],
      [0, 0, 0],
      [0, 0, 0],
    ],
    view: [-0.46, 0.34, 0.1],
    glow: t => 0.96 + 0.06 * Math.sin(t * 1.7),
    move: {
      a: (g, t) => {
        g.rotation.set(t * 0.32 - 0.02, 0, 0);
      },
      b: (g, t) => {
        g.rotation.set(t * 0.32 - 0.02, t * 0.47 - 0.12, 0, 'XYZ');
      },
    },
    build(k) {
      const hoop = (R, w, h, M, seg, g, o = {}) => {
        const d = armoryTau / seg;
        for (let i = 0; i < seg; i++) {
          k.mat(M[i % M.length], o.w || 0).rev(
            [
              [-w, R - h],
              [-w, R + h * 0.25],
              [-w * 0.55, R + h],
              [w * 0.55, R + h],
              [w, R + h * 0.25],
              [w, R - h],
            ],
            {
              closed: 1,
              b: 0.009,
              s: Math.ceil(72 / seg),
              a0: i * d + g + (o.a || 0),
              a1: (i + 1) * d - g + (o.a || 0),
            },
          );
        }
      };
      // 外環（環面朝 Z，固定）：裝甲弧段、內側導軌、兩端軸承座、上下掛點
      k.at([0, 0, 0], [0, armoryPi / 2, 0], () => {
        hoop(0.915, 0.092, 0.062, ['HULL', 'GRAPH', 'HULL', 'HULL', 'GRAPH', 'HULL'], 12, 0.02, { w: 5 });
        k.mat('GUN').rev(
          [
            [-0.06, 0.838],
            [-0.06, 0.88],
            [0.06, 0.88],
            [0.06, 0.838],
          ],
          { closed: 1, b: 0.007, s: 72 },
        );
        k.mat('FIRE').rev(
          [
            [0.009, 0.8365],
            [-0.009, 0.8365],
          ],
          { b: 0, s: 72 },
        );
        for (const q of [-1, 1]) {
          k.bolts(24, 0.893, q * 0.092, 0.01, 0.065, q);
          k.mat('ORANGE');
          for (let i = 0; i < 4; i++)
            k.rev(
              q > 0
                ? [
                    [0.09, 0.905],
                    [0.09, 0.925],
                    [0.096, 0.925],
                    [0.096, 0.905],
                  ]
                : [
                    [-0.096, 0.905],
                    [-0.096, 0.925],
                    [-0.09, 0.925],
                    [-0.09, 0.905],
                  ],
              { closed: 1, b: 0.002, s: 8, a0: (i * armoryPi) / 2 + 0.62, a1: (i * armoryPi) / 2 + 0.95 },
            );
        }
        k.ring(
          12,
          0.975,
          0,
          i => {
            k.mat('GUN').box(0.11, 0.026, 0.05, 0.007);
          },
          0,
        );
      });
      for (const s of [-1, 1]) {
        k.at([s * 0.88, 0, 0], [0, s < 0 ? armoryPi : 0, 0], () => {
          k.mat('GRAPH').loft(
            armoryRR(1.15, 1, 0.4),
            [
              [-0.04, 0.08],
              [-0.04, 0.125],
              [0.1, 0.125],
              [0.135, 0.09],
              [0.135, 0],
            ],
            { b: 0.012 },
          );
          k.mat('HULL').loft(
            armoryRR(1.15, 1, 0.4),
            [
              [0.005, 0.126],
              [0.012, 0.136],
              [0.062, 0.136],
              [0.069, 0.126],
            ],
            { b: 0.004 },
          );
          k.mat('BRASS').rev(
            [
              [-0.115, 0],
              [-0.115, 0.034],
              [-0.08, 0.04],
              [-0.08, 0.062],
              [-0.035, 0.062],
            ],
            { b: 0.005, s: 24 },
          );
          k.mat('STEEL').rev(
            [
              [0.13, 0.06],
              [0.16, 0.06],
              [0.16, 0],
            ],
            { b: 0.007, s: 6 },
          );
          k.mat('FIRE').rev(
            [
              [0.1605, 0.026],
              [0.163, 0],
            ],
            { b: 0, s: 14 },
          );
        });
        k.at([0, s * 0.965, 0], null, () => {
          k.mat('GRAPH').prism(
            [
              [-0.19, -s * 0.03],
              [-0.12, s * 0.055],
              [0.12, s * 0.055],
              [0.19, -s * 0.03],
            ],
            0.13,
            { b: 0.012 },
          );
          k.mat('ORANGE').at([0, s * 0.056, 0], null, () => k.box(0.13, 0.018, 0.08, 0.006));
          k.mat('STEEL');
          for (const u of [-1, 1]) k.at([u * 0.105, s * 0.046, 0], [0, 0, (s * armoryPi) / 2], () => k.bolt(0.016));
        });
      }
      // 中環：繞 X 軸
      k.on('a', () => {
        k.at([0, 0, 0], [0, armoryPi / 2, 0], () => {
          hoop(0.752, 0.056, 0.03, ['STEEL'], 1, 0);
          hoop(0.778, 0.04, 0.026, ['GRAPH', 'ORANGE', 'GRAPH', 'HULL'], 8, 0.1, { a: armoryPi / 8 });
          for (const q of [-1, 1]) k.bolts(16, 0.752, q * 0.056, 0.0095, armoryPi / 16, q);
        });
        for (const s of [-1, 1]) {
          k.at([s * 0.775, 0, 0], [0, s < 0 ? armoryPi : 0, 0], () =>
            k.mat('STEEL').rev(
              [
                [-0.05, 0],
                [-0.05, 0.062],
                [0.03, 0.062],
                [0.03, 0.03],
                [0.06, 0.03],
              ],
              { b: 0.007, s: 20 },
            ),
          );
          k.at([0, s * 0.745, 0], [0, 0, (s * armoryPi) / 2], () =>
            k.mat('BRASS').rev(
              [
                [-0.1, 0],
                [-0.1, 0.024],
                [-0.045, 0.03],
                [-0.045, 0.06],
                [0.055, 0.06],
                [0.055, 0],
              ],
              { b: 0.007, s: 20 },
            ),
          );
        }
      });
      // 內環：八支聚焦針指向奇點
      k.on('b', () => {
        k.at([0, 0, 0], [0, armoryPi / 2, 0], () => {
          hoop(0.622, 0.04, 0.024, ['TUNG'], 1, 0);
          k.mat('COPPER', 101).rev(armoryTorus(0, 0.65, 0.024, 10), { closed: 1, b: 0, s: 72, sm: -1 });
          k.ring(
            8,
            0.618,
            0,
            i => {
              k.mat('GRAPH').box(0.104, 0.066, 0.07, 0.01);
              k.mat('STEEL').at([0, -0.03, 0], [0, 0, -armoryPi / 2], () =>
                k.rev(
                  [
                    [0, 0.021],
                    [0.022, 0.021],
                    [0.03, 0.012],
                    [0.066, 0.005],
                    [0.066, 0],
                  ],
                  { b: 0.002, s: 12 },
                ),
              );
              k.mat('FIRE').at([0, -0.096, 0], [0, 0, -armoryPi / 2], () =>
                k.rev(
                  [
                    [-0.004, 0.006],
                    [0.014, 0],
                  ],
                  { s: 8, b: 0 },
                ),
              );
            },
            armoryPi / 8,
          );
        });
      });
      k.on('E', () => k.mat('WHITE', 2).rev(armoryBall(0.64), { s: 32, b: 0 }));
    },
  },

  /* 動能穿甲棒：長鎢棒、正在綻開的三瓣彈托、磁軌卡箍、尾翼 */
  rod: {
    light: [
      [-0.16, 0, 0],
      [1.1, 0.34, 0.045],
      [-0.62, 0, 0],
      [0.8, 0.25, 0.03],
    ],
    view: [-0.5, 0.26, 0.74],
    size: 1.18,
    glow: t => 0.9 + 0.12 * Math.sin(t * 4),
    build(k) {
      // 棒身：槍尖、熱變色前段、環形凹槽傳動段
      k.mat('TUNG').rev(
        [
          [0.54, 0.068],
          [0.62, 0.065],
          [0.72, 0.056],
          [0.84, 0.04],
          [0.96, 0.02],
          [1.06, 0],
        ],
        { b: 0, s: 32, sm: 0.4 },
      );
      k.mat('TITAN', 13).rev(
        [
          [0.3, 0.068],
          [0.52, 0.068],
        ],
        { s: 32 },
      );
      k.mat('TUNG').rev(
        [
          [-0.9, 0.06],
          [-0.9, 0.068],
          [-0.52, 0.068],
        ],
        { s: 28, b: 0.004 },
      );
      {
        const p = [[-0.52, 0.068]];
        for (let i = 0; i < 20; i++) {
          const x = -0.51 + i * 0.0405;
          p.push([x, 0.068], [x + 0.006, 0.057], [x + 0.019, 0.057], [x + 0.025, 0.068]);
        }
        p.push([0.3, 0.068]);
        k.mat('TUNG').rev(p, { b: 0.002, s: 28 });
      }
      k.mat('BRASS').rev(
        [
          [0.515, 0.068],
          [0.52, 0.076],
          [0.545, 0.076],
          [0.552, 0.066],
        ],
        { b: 0.003, s: 28 },
      );
      // 彈托三瓣：以後緣為鉸點向外綻開
      const A = armoryPi / 3 - 0.07;
      k.ring(
        3,
        0,
        0,
        () =>
          k.at([-0.42, 0.085, 0], [0, 0, 0.235], () =>
            k.at([0.42, -0.085, 0], null, () => {
              k.mat('HULL', 5).rev(
                [
                  [-0.42, 0.078],
                  [-0.42, 0.12],
                  [-0.385, 0.165],
                  [-0.33, 0.165],
                  [-0.3, 0.142],
                  [-0.05, 0.128],
                  [0.12, 0.15],
                  [0.215, 0.215],
                  [0.265, 0.232],
                  [0.285, 0.218],
                  [0.25, 0.15],
                  [0.2, 0.105],
                  [0.17, 0.078],
                ],
                { closed: 1, b: 0.007, s: 14, a0: -A, a1: A },
              );
              k.mat('ORANGE').rev(
                [
                  [-0.38, 0.164],
                  [-0.38, 0.171],
                  [-0.336, 0.171],
                  [-0.336, 0.164],
                ],
                { b: 0.002, s: 14, a0: -A + 0.02, a1: A - 0.02 },
              );
              k.mat('COPPER').rev(
                [
                  [0.205, 0.212],
                  [0.212, 0.224],
                  [0.262, 0.24],
                  [0.266, 0.23],
                ],
                { b: 0.002, s: 14, a0: -A + 0.02, a1: A - 0.02 },
              );
              k.mat('TUNG');
              for (let i = 0; i < 9; i++) {
                const x = -0.36 + i * 0.055;
                k.rev(
                  [
                    [x + 0.012, 0.074],
                    [x, 0.07],
                    [x - 0.012, 0.074],
                  ]
                    .reverse()
                    .map(p => [p[0], p[1] + 0.004]),
                  { b: 0, s: 10, a0: -A + 0.05, a1: A - 0.05, sm: -1 },
                );
              }
              k.mat('GRAPH');
              for (const s of [-1, 0, 1])
                k.at([0, 0, 0], [s * 0.6, 0, 0], () =>
                  k.prism(
                    [
                      [-0.3, 0.138],
                      [-0.265, 0.172],
                      [-0.03, 0.156],
                      [0.115, 0.182],
                      [0.195, 0.226],
                      [0.205, 0.205],
                      [0.12, 0.14],
                      [-0.05, 0.122],
                    ],
                    0.022,
                    { b: 0.005 },
                  ),
                );
              k.mat('GUN');
              for (const x of [-0.2, -0.1])
                k.rev(
                  [
                    [x - 0.012, 0.128],
                    [x - 0.012, 0.15],
                    [x + 0.012, 0.148],
                    [x + 0.012, 0.126],
                  ],
                  { b: 0.003, s: 12, a0: -A + 0.06, a1: A - 0.06 },
                );
              k.mat('STEEL');
              for (const s of [-1, 1])
                k.at([0, 0, 0], [s * 0.3, 0, 0], () =>
                  k.at([0.02, 0.13, 0], [0, 0, armoryPi / 2], () => k.bolt(0.014)),
                );
            }),
          ),
        armoryPi / 6,
      );
      k.mat('FIRE').rev(
        [
          [-0.41, 0.0705],
          [-0.36, 0.0705],
        ],
        { s: 24 },
      );
      k.rev(
        [
          [0.02, 0.0705],
          [0.05, 0.0705],
        ],
        { s: 24 },
      );
      // 磁軌卡箍：方框、銅導軌靴、鎖栓
      const col = (x, s) =>
        k.at(
          [x, 0, 0],
          null,
          () => {
            k.mat('GRAPH').loft(
              armoryRR(1, 1, 0.38),
              [
                [-0.05, 0.066],
                [-0.05, 0.138],
                [0.05, 0.138],
                [0.05, 0.066],
              ],
              { closed: 1, b: 0.011, cb: 0.06 },
            );
            k.mat('STEEL').rev(
              [
                [-0.07, 0.068],
                [-0.07, 0.098],
                [0.07, 0.098],
                [0.07, 0.068],
              ],
              { closed: 1, b: 0.007, s: 28 },
            );
            for (const q of [-1, 1]) {
              k.mat('COPPER').at([0, 0, q * 0.16], null, () => k.box(0.25, 0.062, 0.046, 0.011));
              k.mat('HULL').at([0, 0, q * 0.19], null, () => k.box(0.165, 0.1, 0.024, 0.008));
              k.mat('FIRE').at([0, q * 0.1395, 0], null, () => k.box(0.06, 0.006, 0.105, 0.002));
              k.mat('GUN').at([0, q * 0.1395, 0], null, () => k.box(0.03, 0.018, 0.125, 0.004));
              k.mat('STEEL');
              for (const u of [-1, 1])
                k.at([u * 0.058, 0, q * 0.201], [0, (-q * armoryPi) / 2, 0], () => k.bolt(0.014));
            }
          },
          s,
        );
      col(-0.6, 1);
      col(0.4, 0.86);
      // 尾翼與曳光
      k.ring(
        6,
        0,
        0,
        i => {
          k.mat('GRAPH').prism(
            [
              [-0.7, 0.06],
              [-0.9, 0.22],
              [-1.04, 0.236],
              [-1.03, 0.06],
            ],
            0.018,
            { b: 0.006 },
          );
          k.mat(i % 2 ? 'HULL' : 'ORANGE').prism(
            [
              [-0.875, 0.196],
              [-0.905, 0.226],
              [-1.045, 0.243],
              [-1.043, 0.205],
            ],
            0.024,
            { b: 0.006 },
          );
        },
        0,
      );
      k.mat('STEEL').rev(
        [
          [-1.035, 0.04],
          [-1.035, 0.076],
          [-0.99, 0.084],
          [-0.8, 0.084],
          [-0.76, 0.07],
        ],
        { b: 0.005, s: 24 },
      );
      k.mat('FIRE').rev(
        [
          [-1.018, 0.042],
          [-1.022, 0],
        ].reverse(),
        { s: 16, b: 0 },
      );
      k.on('E', () => armoryFlame(k, -1.03, 0.044, 0.2, 'FIRE'));
    },
  },

  /* 行星切割環：分段環殼、內側聚能齒、外側旋轉鋸齒與熾熱刃口 */
  cutter: {
    light: [
      [0, 0.93, 0.25],
      [0.9, 0.28, 0.035],
      [0, -0.8, -0.4],
      [0.9, 0.28, 0.035],
    ],
    view: [-0.86, 0.3, 0.1],
    turn: -1.0,
    glow: t => 0.94 + 0.08 * Math.sin(t * 6),
    move: {
      a: (g, t) => {
        g.rotation.x = t * 0.35;
      },
      Ea: (g, t) => {
        g.rotation.x = t * 0.35;
      },
    },
    build(k) {
      const seg = 12,
        d = armoryTau / seg;
      k.mat('GUN').rev(
        [
          [-0.07, 0.59],
          [-0.07, 0.735],
          [0.07, 0.735],
          [0.07, 0.59],
        ],
        { closed: 1, b: 0.008, s: 72 },
      );
      k.mat('COPPER', 101).rev(armoryTorus(0, 0.655, 0.092, 12), { closed: 1, b: 0, s: 72, sm: -1 });
      for (const q of [-1, 1])
        k.mat('FIRE').rev(armoryTorus(q * 0.094, 0.655, 0.01, 6), { closed: 1, b: 0, s: 72, sm: -1 });
      for (let i = 0; i < seg; i++) {
        const pod = i % 3 === 0,
          g = pod ? 0.026 : 0.04,
          a0 = i * d + g,
          a1 = (i + 1) * d - g,
          s = 8;
        if (pod) {
          k.mat('GRAPH').rev(
            [
              [-0.165, 0.59],
              [-0.165, 0.7],
              [-0.115, 0.755],
              [0.115, 0.755],
              [0.165, 0.7],
              [0.165, 0.59],
              [0.12, 0.545],
              [-0.12, 0.545],
            ],
            { closed: 1, b: 0.012, s, a0, a1 },
          );
          for (const q of [-1, 1])
            k.mat('HULL').rev(
              q > 0
                ? [
                    [0.164, 0.6],
                    [0.164, 0.694],
                    [0.182, 0.684],
                    [0.182, 0.61],
                  ]
                : [
                    [-0.182, 0.61],
                    [-0.182, 0.684],
                    [-0.164, 0.694],
                    [-0.164, 0.6],
                  ],
              { closed: 1, b: 0.005, s, a0: a0 + 0.035, a1: a1 - 0.035 },
            );
          k.at([0, 0, 0], [(a0 + a1) / 2, 0, 0], () => {
            k.mat('HAZ', 14).at([0, 0.752, 0], null, () => k.box(0.12, 0.01, 0.2, 0.003));
            for (const q of [-1, 1])
              k.at([q * 0.182, 0.647, 0], [0, q < 0 ? armoryPi : 0, 0], () => {
                k.mat('KNURL').rev(
                  [
                    [0, 0.046],
                    [0.022, 0.046],
                    [0.028, 0.038],
                    [0.028, 0.026],
                  ],
                  { b: 0.004, s: 24 },
                );
                k.mat('CYAN').rev(
                  [
                    [0.02, 0.028],
                    [0.026, 0],
                  ],
                  { b: 0, s: 16 },
                );
                for (const u of [-1, 1])
                  for (const y of [-0.027, 0.027]) k.mat('STEEL').at([0, y, u * 0.108], null, () => k.bolt(0.0105));
              });
          });
        } else {
          k.mat('HULL', 5).rev(
            [
              [-0.112, 0.628],
              [-0.112, 0.7],
              [-0.08, 0.732],
              [-0.04, 0.732],
              [-0.04, 0.628],
            ],
            { closed: 1, b: 0.008, s, a0, a1 },
          );
          k.rev(
            [
              [0.04, 0.628],
              [0.04, 0.732],
              [0.08, 0.732],
              [0.112, 0.7],
              [0.112, 0.628],
            ],
            { closed: 1, b: 0.008, s, a0, a1 },
          );
          if (i % 3 === 1)
            for (const q of [-1, 1])
              k.mat('ORANGE').rev(
                q > 0
                  ? [
                      [0.11, 0.652],
                      [0.11, 0.68],
                      [0.116, 0.68],
                      [0.116, 0.652],
                    ]
                  : [
                      [-0.116, 0.652],
                      [-0.116, 0.68],
                      [-0.11, 0.68],
                      [-0.11, 0.652],
                    ],
                { closed: 1, b: 0.002, s, a0: a0 + 0.07, a1: a1 - 0.07 },
              );
          k.at([0, 0, 0], [(a0 + a1) / 2, 0, 0], () => {
            for (const q of [-1, 1])
              for (const u of [-1, 1])
                k.mat('STEEL').at([q * 0.111, 0.666, u * 0.13], [0, q < 0 ? armoryPi : 0, 0], () => k.bolt(0.011));
          });
        }
      }
      // 內側聚能齒
      k.ring(
        24,
        0,
        0,
        i => {
          k.mat('STEEL').prism(
            [
              [-0.04, 0.605],
              [0.04, 0.605],
              [0.028, 0.555],
              [0.01, 0.505],
              [-0.01, 0.505],
              [-0.028, 0.555],
            ],
            0.044,
            { b: 0.007 },
          );
          k.mat('FIRE').prism(
            [
              [-0.009, 0.507],
              [0.009, 0.507],
              [0.0, 0.48],
            ],
            0.022,
            { b: 0.002 },
          );
        },
        d / 4,
      );
      // 轉子與鋸齒
      k.on('a', () => {
        k.mat('TUNG').rev(
          [
            [-0.036, 0.75],
            [-0.036, 0.786],
            [-0.022, 0.8],
            [0.022, 0.8],
            [0.036, 0.786],
            [0.036, 0.75],
          ],
          { closed: 1, b: 0.004, s: 84 },
        );
        k.ring(16, 0, 0, () => {
          k.at([0, 0, 0], [0, armoryPi / 2, 0], () => {
            k.mat('TUNG').prism(
              [
                [-0.165, 0.775],
                [-0.06, 0.872],
                [0.085, 1.0],
                [0.118, 0.992],
                [0.092, 0.9],
                [0.112, 0.775],
              ],
              0.052,
              { b: 0.011 },
            );
            k.mat('FIRE').prism(
              [
                [0.118, 1.004],
                [0.098, 0.9],
                [0.116, 0.792],
                [0.126, 0.792],
                [0.109, 0.9],
                [0.134, 1.01],
              ],
              0.022,
              { b: 0.003 },
            );
            k.mat('GRAPH').prism(
              [
                [-0.095, 0.8],
                [-0.03, 0.862],
                [0.055, 0.93],
                [0.05, 0.8],
              ],
              0.066,
              { b: 0.007 },
            );
            k.mat('STEEL');
            for (const s of [-1, 1]) k.at([0.012, 0.842, s * 0.033], [0, (-s * armoryPi) / 2, 0], () => k.bolt(0.017));
          });
        });
      });
      k.on('Ea', () => {
        for (const q of [-1, 1])
          k.mat('FIRE', 3).at([0, 0, 0], [0, q < 0 ? armoryPi : 0, 0], () =>
            k.rev(
              [
                [0.002, 0.945],
                [0.002, 0.8],
              ],
              { s: 96, b: 0, R: 0.945 },
            ),
          );
      });
    },
  },

  /* 冰凍射線：隔熱低溫槽、螺旋霜管、花瓣爪與冰晶發射器 */
  freeze: {
    light: [
      [0.66, 0, 0],
      [0.55, 1.35, 1.7],
      [0.1, 0, 0],
      [0.12, 0.3, 0.38],
    ],
    frost: [0.22, 0, 0, 0.72],
    view: [-0.66, 0.32, 0.58],
    size: 1.1,
    glow: t => 0.92 + 0.1 * Math.sin(t * 1.6),
    build(k) {
      // 低溫槽：白陶瓷外殼、鋼箍、檢修蓋
      k.mat('CERAM').rev(
        [
          [-0.9, 0],
          [-0.9, 0.1],
          [-0.885, 0.2],
          [-0.845, 0.275],
          [-0.78, 0.315],
          [-0.7, 0.325],
          [-0.36, 0.325],
          [-0.29, 0.305],
          [-0.235, 0.255],
          [-0.205, 0.18],
          [-0.2, 0.0],
        ],
        { b: 0.004, s: 56, sm: 0.7 },
      );
      for (const x of [-0.72, -0.36]) {
        k.mat('GUN').rev(
          [
            [x - 0.03, 0.32],
            [x - 0.03, 0.342],
            [x + 0.03, 0.342],
            [x + 0.03, 0.32],
          ],
          { b: 0.007, s: 56 },
        );
        k.ring(
          3,
          0.345,
          x,
          () => {
            k.mat('STEEL').box(0.075, 0.034, 0.075, 0.008);
            k.at([0, 0.017, 0], [0, 0, armoryPi / 2], () => k.bolt(0.016));
          },
          0.6,
        );
      }
      k.mat('CYAN').rev(
        [
          [-0.56, 0.3262],
          [-0.52, 0.3262],
        ],
        { b: 0, s: 56 },
      );
      k.mat('GRAPH').rev(
        [
          [-0.6, 0.3245],
          [-0.6, 0.332],
          [-0.565, 0.332],
          [-0.565, 0.3245],
        ],
        { b: 0.003, s: 56 },
      );
      k.rev(
        [
          [-0.515, 0.3245],
          [-0.515, 0.332],
          [-0.48, 0.332],
          [-0.48, 0.3245],
        ],
        { b: 0.003, s: 56 },
      );
      k.mat('STEEL').rev(
        [
          [-0.862, 0.236],
          [-0.878, 0.252],
          [-0.858, 0.282],
          [-0.838, 0.274],
        ],
        { b: 0.004, s: 48 },
      );
      k.ring(16, 0.258, -0.868, () => k.at([0, 0, 0], [0, armoryPi, 0.55], () => k.bolt(0.0105)));
      k.ring(
        6,
        0,
        0,
        () =>
          k.mat('GUN').prism(
            [
              [-0.905, 0.1],
              [-0.915, 0.115],
              [-0.895, 0.215],
              [-0.88, 0.232],
              [-0.87, 0.21],
              [-0.885, 0.1],
            ],
            0.028,
            { b: 0.005 },
          ),
        armoryPi / 6,
      );
      for (const s of [-1, 1])
        k.at([0, 0, 0], [s * 1.35, 0, 0], () =>
          k.at([-0.54, 0.33, 0], null, () => {
            k.mat('GRAPH').box(0.16, 0.03, 0.13, 0.01);
            k.mat('ORANGE').at([0.0, 0.017, 0], null, () => k.box(0.1, 0.006, 0.02, 0.002));
            k.mat('STEEL');
            for (const u of [-1, 1])
              for (const z of [-1, 1]) k.at([u * 0.062, 0.014, z * 0.048], [0, 0, armoryPi / 2], () => k.bolt(0.01));
          }),
        );
      // 尾閥與壓力表
      k.mat('STEEL').rev(
        [
          [-0.985, 0],
          [-0.985, 0.06],
          [-0.955, 0.075],
          [-0.9, 0.075],
          [-0.895, 0.12],
          [-0.88, 0.12],
        ],
        { b: 0.007, s: 28 },
      );
      k.bolts(8, 0.098, -0.895, 0.009, 0, -1);
      k.at([-0.94, 0.13, 0], null, () => {
        k.mat('GUN').at([0, -0.03, 0], [0, 0, armoryPi / 2], () =>
          k.rev(
            [
              [-0.05, 0.018],
              [0.06, 0.018],
            ],
            { s: 12 },
          ),
        );
        k.mat('ORANGE').at([0, 0.04, 0], [0, 0, armoryPi / 2], () => {
          k.rev(
            [
              [-0.01, 0.062],
              [0, 0.074],
              [0.01, 0.062],
              [0, 0.05],
            ],
            { closed: 1, b: 0, s: 28, sm: -1 },
          );
          k.ring(3, 0.03, 0, () => k.box(0.012, 0.06, 0.012, 0.003));
        });
      });
      // 上方雙氣瓶與鞍座
      for (const s of [-1, 1])
        k.at([-0.55, 0.35, s * 0.105], null, () => {
          k.mat('GRAPH').rev(
            [
              [-0.25, 0],
              [-0.25, 0.03],
              [-0.225, 0.058],
              [-0.19, 0.068],
              [0.16, 0.068],
              [0.2, 0.055],
              [0.225, 0.03],
              [0.225, 0.022],
              [0.255, 0.022],
              [0.255, 0],
            ],
            { b: 0.004, s: 26, sm: 0.75 },
          );
          k.mat('CYAN').rev(
            [
              [-0.02, 0.0685],
              [0.015, 0.0685],
            ],
            { b: 0, s: 26 },
          );
          k.mat('STEEL').rev(
            [
              [0.225, 0.03],
              [0.262, 0.03],
              [0.262, 0],
            ],
            { b: 0.004, s: 6 },
          );
        });
      k.mat('HULL').at([-0.66, 0.335, 0], null, () => k.box(0.06, 0.085, 0.19, 0.01));
      k.at([-0.42, 0.335, 0], null, () => k.box(0.06, 0.085, 0.19, 0.01));
      k.mat('BRASS');
      for (const s of [-1, 1])
        k.tube(
          [
            [-0.29, 0.35, s * 0.105],
            [-0.22, 0.35, s * 0.115],
            [-0.16, 0.3, s * 0.12],
            [-0.1, 0.215, s * 0.1],
            [-0.04, 0.17, s * 0.07],
          ],
          0.013,
          { n: 20, s: 8 },
        );
      // 冷鏈：主管＋螺旋霜管＋鰭環
      k.mat('STEEL').rev(
        [
          [-0.21, 0.17],
          [-0.17, 0.17],
          [-0.17, 0.105],
          [0.26, 0.105],
          [0.26, 0.16],
          [0.3, 0.16],
        ],
        { b: 0.008, s: 36 },
      );
      {
        const p = [];
        for (let i = 0; i <= 66; i++) {
          const a = (i / 12) * armoryTau;
          p.push([-0.135 + (i / 66) * 0.36, Math.cos(a) * 0.172, Math.sin(a) * 0.172]);
        }
        k.mat('COPPER', 30).tube(p, 0.029, { n: 132, s: 9 });
        k.mat('STEEL');
        for (const e of [p[0], p[66]]) k.at(e, null, () => k.rev(armoryBall(0.036), { s: 14, b: 0 }));
      }
      k.mat('GRAPH').ring(
        3,
        0,
        0,
        () =>
          k.prism(
            [
              [-0.24, 0.2],
              [-0.2, 0.255],
              [0.24, 0.255],
              [0.32, 0.215],
              [0.32, 0.175],
              [0.22, 0.212],
              [-0.18, 0.212],
            ],
            0.04,
            { b: 0.008 },
          ),
        armoryPi,
      );
      // 發射頭：座環、花瓣爪、冰晶簇
      k.mat('HULL', 5).rev(
        [
          [0.275, 0.12],
          [0.275, 0.215],
          [0.315, 0.262],
          [0.385, 0.275],
          [0.41, 0.262],
          [0.41, 0.2],
          [0.37, 0.13],
        ],
        { b: 0.01, s: 48 },
      );
      k.mat('CYAN').rev(
        [
          [0.4115, 0.232],
          [0.4115, 0.215],
        ],
        { b: 0, s: 48 },
      );
      k.bolts(12, 0.248, 0.41, 0.0085, 0.13);
      k.ring(
        6,
        0,
        0,
        i => {
          k.mat('GRAPH').prism(
            [
              [0.34, 0.262],
              [0.36, 0.312],
              [0.46, 0.345],
              [0.62, 0.335],
              [0.76, 0.27],
              [0.86, 0.17],
              [0.835, 0.165],
              [0.73, 0.238],
              [0.6, 0.285],
              [0.47, 0.29],
              [0.4, 0.255],
            ],
            0.05,
            { b: 0.009 },
          );
          k.mat('STEEL').prism(
            [
              [0.44, 0.338],
              [0.47, 0.358],
              [0.61, 0.349],
              [0.71, 0.306],
              [0.7, 0.292],
              [0.6, 0.325],
              [0.48, 0.332],
            ],
            0.03,
            { b: 0.006 },
          );
          k.mat('CYAN').prism(
            [
              [0.48, 0.292],
              [0.6, 0.287],
              [0.73, 0.24],
              [0.72, 0.232],
              [0.6, 0.276],
              [0.48, 0.281],
            ],
            0.014,
            { b: 0.002 },
          );
          k.mat('BRASS').at([0.395, 0.3, 0], [0, armoryPi / 2, 0], () =>
            k.rev(
              [
                [-0.034, 0],
                [-0.034, 0.02],
                [0.034, 0.02],
                [0.034, 0],
              ],
              { b: 0.004, s: 14 },
            ),
          );
        },
        armoryPi / 6,
      );
      const ice = (p, d, L, r, n = 6) =>
        k.aim(p, d, () =>
          k.loft(
            armoryNg(n, 0.3).map((q, i) => [
              q[0] * (1 + 0.14 * Math.sin(i * 2.3)),
              q[1] * (1 + 0.14 * Math.cos(i * 1.7)),
            ]),
            [
              [-0.02, r * 0.7],
              [L * 0.66, r],
              [L, 0],
            ],
            { b: r * 0.05, cb: 0.07 },
          ),
        );
      k.mat('ICE');
      ice([0.36, 0, 0], [1, 0, 0], 0.68, 0.098);
      k.ring(
        6,
        0.055,
        0.37,
        i =>
          k.at([0, 0, 0], [i * 0.9, 0, 0], () =>
            ice([0, 0, 0], [1, 0.36 + 0.1 * (i % 2), 0.06], 0.34 + 0.09 * (i % 3), 0.05 - 0.006 * (i % 2), 5),
          ),
        0.3,
      );
      k.ring(7, 0.125, 0.375, i => ice([0, 0, 0], [1, 0.85, 0.12], 0.13 + 0.035 * (i % 3), 0.026, 5), 0.1);
      // 冰柱
      {
        const r = armoryRnd(77);
        for (let i = 0; i < 16; i++) {
          const x = -0.33 + 0.55 * r(),
            a = armoryPi + (r() - 0.5) * 0.9,
            y = x < -0.21 ? 0.3 : 0.205;
          k.at([0, 0, 0], [a, 0, 0], () =>
            k.at([x, y, 0], [0, 0, 0], () =>
              k.at([0, 0, 0], [-a + 0, 0, 0], () =>
                ice([0, 0, 0], [0, -1, 0], 0.05 + 0.1 * r(), 0.01 + 0.006 * r(), 5),
              ),
            ),
          );
        }
      }
      k.on('E', () => {
        k.mat('CYAN', 7).at([0.7, 0, 0], null, () => k.rev(armoryBall(0.36), { s: 24, b: 0 }));
        k.mat('CYAN', 1).at([1.02, 0, 0], null, () => k.rev(armoryBall(0.045), { s: 16, b: 0 }));
      });
    },
  },
  /* 旋管機砲：六管轉子、機匣、側掛彈鼓與供彈帶 */
  gatling: {
    light: [
      [1.0, 0, 0],
      [0.75, 0.22, 0.03],
      [-0.2, -0.4, 0.4],
      [0.1, 0.06, 0.03],
    ],
    view: [-0.72, 0.34, 0.52],
    size: 1.1,
    glow: t => 0.9 + 0.1 * Math.sin(t * 5),
    move: {
      a: (g, t) => {
        g.rotation.x = t * 0.9;
      },
      Ea: (g, t) => {
        g.rotation.x = t * 0.9;
      },
    },
    build(k) {
      // 機匣：八角主體、鋼箍、散熱窗
      k.mat('HULL', 5).loft(
        armoryNg(8, armoryPi / 8),
        [
          [-0.72, 0.0],
          [-0.72, 0.2],
          [-0.66, 0.255],
          [-0.2, 0.255],
          [-0.14, 0.225],
          [-0.14, 0],
        ],
        { b: 0.014 },
      );
      k.mat('GUN').rev(
        [
          [-0.15, 0],
          [-0.15, 0.232],
          [-0.08, 0.246],
          [-0.02, 0.236],
          [-0.02, 0.1],
        ],
        { b: 0.01, s: 48 },
      );
      k.bolts(12, 0.205, -0.02, 0.0095);
      for (const x of [-0.6, -0.27]) {
        k.mat('GRAPH').loft(
          armoryNg(8, armoryPi / 8),
          [
            [x - 0.026, 0.252],
            [x - 0.026, 0.276],
            [x + 0.026, 0.276],
            [x + 0.026, 0.252],
          ],
          { b: 0.007 },
        );
        k.ring(8, 0.262, x, () => k.mat('STEEL').at([0, 0, 0], [0, 0, armoryPi / 2], () => k.bolt(0.011)));
      }
      k.ring(
        4,
        0.238,
        -0.435,
        () => {
          k.mat('BLACK').box(0.19, 0.012, 0.085, 0.004);
          k.mat('GRAPH');
          for (let i = 0; i < 5; i++)
            k.at([-0.076 + i * 0.038, 0.007, 0], [0, 0, 0.5], () => k.box(0.007, 0.024, 0.082, 0.002));
        },
        armoryPi / 4,
      );
      // 後方馬達與快拆握環
      k.mat('GRAPH').rev(
        [
          [-0.98, 0],
          [-0.98, 0.095],
          [-0.955, 0.125],
          [-0.8, 0.125],
          [-0.76, 0.17],
          [-0.715, 0.17],
        ],
        { b: 0.009, s: 40 },
      );
      k.mat('COPPER', 30).rev(
        [
          [-0.93, 0.126],
          [-0.93, 0.134],
          [-0.83, 0.134],
          [-0.83, 0.126],
        ],
        { b: 0.003, s: 40 },
      );
      k.mat('ORANGE').rev(
        [
          [-0.795, 0.13],
          [-0.79, 0.15],
          [-0.77, 0.166],
          [-0.765, 0.16],
        ],
        { b: 0.002, s: 40 },
      );
      k.bolts(6, 0.075, -0.98, 0.011, 0, -1);
      // 轉子：六根砲管、三道管箍、炙熱砲口
      k.on('a', () => {
        k.mat('STEEL').rev(
          [
            [-0.05, 0.052],
            [0.8, 0.052],
            [0.84, 0.03],
            [0.84, 0],
          ],
          { b: 0.006, s: 20 },
        );
        k.ring(6, 0.128, 0, () => {
          k.mat('GUN').rev(
            [
              [-0.04, 0.05],
              [0.1, 0.05],
              [0.13, 0.04],
              [0.86, 0.036],
              [0.87, 0.046],
              [0.985, 0.046],
              [0.985, 0.026],
              [0.93, 0.024],
            ],
            { b: 0.004, s: 20 },
          );
          k.mat('TUNG').rev(
            [
              [0.6, 0.0372],
              [0.6, 0.04],
              [0.63, 0.04],
              [0.63, 0.0372],
            ],
            { b: 0.001, s: 20 },
          );
          k.mat('BLACK').rev(
            [
              [0.95, 0.026],
              [0.94, 0],
            ],
            { b: 0, s: 16 },
          );
        });
        for (const [x, w, r] of [
          [0.17, 0.03, 0.196],
          [0.5, 0.02, 0.188],
          [0.83, 0.026, 0.196],
        ]) {
          k.mat(x === 0.5 ? 'STEEL' : 'GRAPH').rev(
            [
              [x - w, 0.09],
              [x - w, r],
              [x + w, r],
              [x + w, 0.09],
            ],
            { closed: 1, b: 0.006, s: 48 },
          );
          k.ring(
            6,
            r - 0.004,
            x,
            () => k.mat('STEEL').at([0, 0, 0], [0, 0, armoryPi / 2], () => k.bolt(0.0105)),
            armoryPi / 6,
          );
        }
      });
      k.on('Ea', () => {
        k.ring(6, 0.128, 0, i =>
          k.mat('FIRE', i % 6 ? 0 : 2).rev(
            [
              [0.955, 0.0255],
              [0.945, 0],
            ],
            { s: 14, b: 0 },
          ),
        );
      });
      // 上方瞄具軌
      k.at([-0.43, 0.285, 0], null, () => {
        k.mat('GRAPH').box(0.36, 0.03, 0.06, 0.006);
        k.mat('GUN');
        for (let i = 0; i < 9; i++) k.at([-0.16 + i * 0.04, 0.02, 0], null, () => k.box(0.018, 0.014, 0.058, 0.002));
        k.at([0.02, 0.062, 0], null, () => {
          k.mat('HULL').box(0.15, 0.07, 0.075, 0.012);
          k.mat('LENS').at([0.077, 0, 0], null, () =>
            k.rev(
              [
                [0, 0.024],
                [0.006, 0],
              ],
              { s: 20, b: 0 },
            ),
          );
        });
      });
      // 側掛彈鼓：軸線橫放，露出一圈彈藥
      k.at([-0.42, -0.36, 0.02], [0, armoryPi / 2, 0], () => {
        k.mat('GRAPH').rev(
          [
            [-0.2, 0],
            [-0.2, 0.185],
            [-0.175, 0.215],
            [-0.13, 0.215],
            [-0.13, 0.165],
            [0.13, 0.165],
            [0.13, 0.215],
            [0.175, 0.215],
            [0.2, 0.185],
            [0.2, 0],
          ],
          { b: 0.01, s: 52 },
        );
        k.mat('BRASS').ring(20, 0.188, 0, () => {
          k.rev(
            [
              [-0.125, 0],
              [-0.125, 0.022],
              [0.055, 0.022],
              [0.075, 0.016],
              [0.095, 0.016],
            ],
            { b: 0.002, s: 12 },
          );
          k.mat('COPPER').rev(
            [
              [0.092, 0.0155],
              [0.118, 0.007],
              [0.124, 0],
            ],
            { b: 0, s: 12 },
          );
          k.mat('BRASS');
        });
        for (const q of [-1, 1]) {
          k.mat('ORANGE').ring(3, 0.115, q * 0.201, () => k.box(0.008, 0.03, 0.085, 0.003));
          k.mat('HULL').rev(
            q > 0
              ? [
                  [0.198, 0.07],
                  [0.222, 0.06],
                  [0.222, 0],
                ]
              : [
                  [-0.222, 0],
                  [-0.222, 0.06],
                  [-0.198, 0.07],
                ],
            { b: 0.005, s: 32 },
          );
          k.bolts(8, 0.16, q * 0.2, 0.009, 0, q);
        }
      });
      // 供彈帶：從彈鼓弧形升進機匣
      for (let i = 0; i < 9; i++) {
        const a = i / 8,
          x = -0.24 + 0.05 * Math.sin(a * armoryPi),
          y = -0.38 + 0.3 * a,
          z = 0.17 + 0.1 * Math.sin(a * armoryPi);
        k.at([x, y, z], [0.5 - a * 1.1, 0, 0], () => {
          k.mat('BRASS').rev(
            [
              [-0.085, 0],
              [-0.085, 0.017],
              [0.03, 0.017],
              [0.044, 0.012],
            ],
            { b: 0.002, s: 10 },
          );
          k.mat('COPPER').rev(
            [
              [0.043, 0.012],
              [0.066, 0],
            ],
            { b: 0, s: 10 },
          );
          k.mat('GUN').box(0.022, 0.04, 0.04, 0.004);
        });
      }
      k.mat('RUBBER').hose(
        [
          [-0.9, 0.1, 0.08],
          [-0.86, 0.24, 0.14],
          [-0.7, 0.29, 0.15],
          [-0.58, 0.25, 0.13],
        ],
        0.02,
        { n: 26, s: 9 },
      );
    },
  },

  /* 地殼震盪樁：鎢鑽頭、四片穩定臂、外露液壓柱與錘頭；鑽頭根部透出地熱的光 */
  quake: {
    light: [
      [0.45, 0, 0],
      [0.75, 0.24, 0.03],
      [-0.75, 0, 0],
      [0.04, 0.14, 0.2],
    ],
    view: [-0.78, 0.34, 0.36],
    size: 1.12,
    glow: t => 0.75 + 0.3 * Math.pow(0.5 + 0.5 * Math.sin(t * 3), 4),
    move: {
      h: (g, t) => {
        const a = t % 2.6;
        g.position.x = -0.07 * Math.max(0, 1 - Math.abs(a - 1.1) / 0.9) * (a < 2 ? 1 : 0);
      },
    },
    build(k) {
      // 鑽頭：錐體上繞兩圈切削刃
      k.mat('TUNG').rev(
        [
          [0.42, 0.165],
          [0.5, 0.165],
          [0.93, 0.03],
          [1.02, 0],
        ],
        { b: 0.004, s: 40 },
      );
      for (const o of [0, armoryPi]) {
        const p = [];
        for (let i = 0; i <= 40; i++) {
          const u = i / 40,
            a = o + u * 7.5,
            r = lerp(0.172, 0.026, u);
          p.push([0.49 + u * 0.46, Math.cos(a) * r, Math.sin(a) * r]);
        }
        k.mat('STEEL').tube(p, 0.017, { n: 90, s: 6 });
      }
      k.ring(6, 0.15, 0.455, () =>
        k.mat('TUNG').prism(
          [
            [-0.045, -0.02],
            [-0.03, 0.055],
            [0.03, 0.06],
            [0.075, -0.02],
          ],
          0.05,
          { b: 0.008 },
        ),
      );
      // 熱核頸環與主體
      k.mat('GUN').rev(
        [
          [0.3, 0.12],
          [0.3, 0.215],
          [0.335, 0.235],
          [0.41, 0.235],
          [0.44, 0.205],
          [0.44, 0.1],
        ],
        { b: 0.01, s: 52 },
      );
      k.bolts(12, 0.212, 0.425, 0.01);
      k.mat('GRAPH').loft(
        armoryNg(8, armoryPi / 8),
        [
          [-0.3, 0.1],
          [-0.3, 0.215],
          [-0.25, 0.255],
          [0.2, 0.255],
          [0.24, 0.225],
          [0.24, 0.1],
        ],
        { b: 0.013 },
      );
      k.ring(
        4,
        0.246,
        -0.02,
        i => {
          k.mat('HULL', 5).prism(
            [
              [-0.235, -0.03],
              [-0.205, 0.04],
              [0.15, 0.04],
              [0.195, -0.03],
            ],
            0.185,
            { b: 0.012 },
          );
          k.mat('ORANGE').at([0.085, 0.042, 0], null, () => k.box(0.04, 0.006, 0.15, 0.002));
          k.mat('HAZ', 14).at([-0.12, 0.042, 0], null, () => k.box(0.1, 0.006, 0.15, 0.002));
          k.mat('STEEL');
          for (const z of [-1, 1])
            for (const x of [-0.165, 0.13]) k.at([x, 0.04, z * 0.07], [0, 0, armoryPi / 2], () => k.bolt(0.011));
        },
        armoryPi / 4,
      );
      k.ring(4, 0.262, -0.02, () => {
        k.mat('BLACK').box(0.3, 0.014, 0.042, 0.003);
        k.mat('STEEL').at([0, 0.014, 0], null, () =>
          k.rev(
            [
              [-0.15, 0],
              [-0.15, 0.016],
              [0.15, 0.016],
              [0.15, 0],
            ],
            { b: 0.003, s: 12 },
          ),
        );
      });
      // 穩定臂：收在鑽頭旁，尖端咬進地面
      k.ring(4, 0.3, 0.15, () => {
        k.mat('GUN').at([-0.02, 0, 0], [0, armoryPi / 2, 0], () =>
          k.rev(
            [
              [-0.055, 0],
              [-0.055, 0.04],
              [0.055, 0.04],
              [0.055, 0],
            ],
            { b: 0.006, s: 20 },
          ),
        );
        k.mat('GRAPH').prism(
          [
            [-0.04, -0.02],
            [-0.03, 0.045],
            [0.22, 0.095],
            [0.4, 0.06],
            [0.5, -0.03],
            [0.475, -0.045],
            [0.37, 0.01],
            [0.21, 0.03],
          ],
          0.058,
          { b: 0.01 },
        );
        k.mat('ORANGE').prism(
          [
            [0.24, 0.094],
            [0.38, 0.066],
            [0.37, 0.055],
            [0.24, 0.08],
          ],
          0.06,
          { b: 0.003 },
        );
        k.mat('STEEL').prism(
          [
            [0.44, 0.012],
            [0.505, -0.028],
            [0.565, -0.115],
            [0.475, -0.045],
          ],
          0.04,
          { b: 0.006 },
        );
      });
      // 液壓柱、軟管與會抬起的錘頭
      k.mat('STEEL').rev(
        [
          [-0.86, 0],
          [-0.86, 0.095],
          [-0.28, 0.095],
        ],
        { b: 0.004, s: 36 },
      );
      k.ring(
        4,
        0.15,
        -0.55,
        () => {
          k.mat('STEEL').rev(
            [
              [-0.27, 0],
              [-0.27, 0.016],
              [0.27, 0.016],
              [0.27, 0],
            ],
            { b: 0.002, s: 12 },
          );
        },
        armoryPi / 4,
      );
      for (const x of [-0.36])
        k.mat('GUN').rev(
          [
            [x - 0.05, 0.095],
            [x - 0.05, 0.185],
            [x + 0.05, 0.195],
            [x + 0.05, 0.095],
          ],
          { b: 0.009, s: 44 },
        );
      k.on('h', () => {
        k.mat('GUN').loft(
          armoryNg(8, armoryPi / 8),
          [
            [-1.02, 0],
            [-1.02, 0.15],
            [-0.97, 0.205],
            [-0.76, 0.205],
            [-0.72, 0.165],
            [-0.72, 0.097],
          ],
          { b: 0.014 },
        );
        k.mat('HULL').loft(
          armoryNg(8, armoryPi / 8),
          [
            [-0.955, 0.203],
            [-0.955, 0.222],
            [-0.8, 0.222],
            [-0.8, 0.203],
          ],
          { b: 0.007 },
        );
        k.mat('ORANGE').loft(
          armoryNg(8, armoryPi / 8),
          [
            [-0.785, 0.2],
            [-0.785, 0.215],
            [-0.765, 0.215],
            [-0.765, 0.2],
          ],
          { b: 0.004 },
        );
        k.bolts(8, 0.115, -1.02, 0.013, 0, -1);
        k.ring(
          4,
          0.15,
          -0.74,
          () =>
            k.mat('BRASS').rev(
              [
                [-0.02, 0.03],
                [0.045, 0.03],
                [0.045, 0.017],
              ],
              { b: 0.004, s: 14 },
            ),
          armoryPi / 4,
        );
      });
      for (const s of [-1, 1])
        k.mat('RUBBER').hose(
          [
            [-0.33, 0.17 * s, 0.1],
            [-0.42, 0.27 * s, 0.15],
            [-0.24, 0.33 * s, 0.14],
            [-0.12, 0.27 * s, 0.1],
          ],
          0.018,
          { n: 26, s: 9 },
        );
      k.on('E', () => {
        k.mat('FIRE', 2).rev(
          [
            [0.243, 0.226],
            [0.297, 0.214],
          ],
          { b: 0, s: 48 },
        );
        k.ring(4, 0.262, -0.02, () => k.mat('FIRE').at([0, 0.008, 0], null, () => k.box(0.28, 0.004, 0.012, 0)));
      });
    },
  },

  /* 日冕導流錨：超導線圈筒、三支彎爪，爪心抓著一小束電漿 */
  flare: {
    light: [
      [0.62, 0, 0],
      [1.5, 0.55, 0.09],
      [0.2, 0, 0],
      [0.35, 0.1, 0.015],
    ],
    view: [-0.7, 0.32, 0.48],
    size: 1.1,
    glow: t => 0.92 + 0.08 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23),
    move: {
      Ea: (g, t) => {
        g.rotation.x = -t * 1.7;
      },
      Eb: (g, t) => {
        g.rotation.x = t * 1.1;
      },
    },
    build(k) {
      // 尾段：配重、錨鏈環
      k.mat('GUN').rev(
        [
          [-0.8, 0],
          [-0.8, 0.14],
          [-0.75, 0.185],
          [-0.62, 0.185],
          [-0.58, 0.15],
          [-0.5, 0.15],
        ],
        { b: 0.01, s: 44 },
      );
      k.mat('ORANGE').rev(
        [
          [-0.72, 0.184],
          [-0.72, 0.192],
          [-0.66, 0.192],
          [-0.66, 0.184],
        ],
        { b: 0.002, s: 44 },
      );
      k.bolts(8, 0.1, -0.8, 0.012, 0, -1);
      k.at([-0.9, 0, 0], null, () => {
        k.at([0, 0, 0], [0, armoryPi / 2, 0], () =>
          k.mat('STEEL').rev(armoryTorus(0, 0.075, 0.022, 12), { closed: 1, b: 0, s: 36, sm: -1 }),
        );
      });
      // 主筒與四圈銅線圈
      k.mat('GRAPH').rev(
        [
          [-0.52, 0.12],
          [-0.52, 0.2],
          [-0.48, 0.225],
          [-0.44, 0.225],
          [-0.4, 0.17],
          [0.14, 0.17],
          [0.18, 0.225],
          [0.24, 0.225],
          [0.28, 0.19],
          [0.28, 0.1],
        ],
        { b: 0.01, s: 52 },
      );
      for (let i = 0; i < 4; i++)
        k.mat('COPPER', 60).rev(armoryTorus(-0.315 + i * 0.123, 0.182, 0.05, 12), { closed: 1, b: 0, s: 52, sm: -1 });
      for (let i = 0; i < 3; i++)
        k.mat('STEEL').rev(
          [
            [-0.262 + i * 0.123, 0.17],
            [-0.262 + i * 0.123, 0.222],
            [-0.245 + i * 0.123, 0.222],
            [-0.245 + i * 0.123, 0.17],
          ],
          { b: 0.003, s: 52 },
        );
      k.ring(
        3,
        0.24,
        -0.12,
        () => {
          k.mat('HULL', 5).prism(
            [
              [-0.41, -0.03],
              [-0.38, 0.03],
              [-0.3, 0.05],
              [0.27, 0.05],
              [0.35, 0.02],
              [0.37, -0.03],
            ],
            0.115,
            { b: 0.012 },
          );
          k.mat('ORANGE').at([0.21, 0.051, 0], null, () => k.box(0.045, 0.006, 0.085, 0.002));
          k.mat('BLACK').at([-0.1, 0.051, 0], null, () => k.box(0.24, 0.006, 0.05, 0.002));
          k.mat('CYAN').at([-0.1, 0.0545, 0], null, () => k.box(0.2, 0.003, 0.01, 0));
          k.mat('STEEL');
          for (const x of [-0.3, 0.13])
            for (const z of [-1, 1]) k.at([x, 0.05, z * 0.036], [0, 0, armoryPi / 2], () => k.bolt(0.0105));
        },
        armoryPi / 3,
      );
      // 爪：根部鉸鏈、兩段彎臂、內側陶瓷導電墊
      k.ring(3, 0.215, 0.24, () => {
        k.mat('GUN').at([0, 0.02, 0], [0, armoryPi / 2, 0], () =>
          k.rev(
            [
              [-0.065, 0],
              [-0.065, 0.048],
              [0.065, 0.048],
              [0.065, 0],
            ],
            { b: 0.007, s: 22 },
          ),
        );
        k.mat('GRAPH').prism(
          [
            [-0.03, -0.02],
            [-0.02, 0.055],
            [0.12, 0.145],
            [0.34, 0.165],
            [0.54, 0.1],
            [0.7, -0.03],
            [0.77, -0.14],
            [0.745, -0.15],
            [0.65, -0.055],
            [0.5, 0.035],
            [0.33, 0.09],
            [0.15, 0.075],
            [0.04, -0.01],
          ],
          0.068,
          { b: 0.011 },
        );
        k.mat('HULL').prism(
          [
            [0.1, 0.14],
            [0.14, 0.168],
            [0.34, 0.184],
            [0.5, 0.128],
            [0.49, 0.105],
            [0.34, 0.15],
            [0.15, 0.138],
          ],
          0.09,
          { b: 0.01 },
        );
        k.mat('ORANGE').prism(
          [
            [0.52, 0.12],
            [0.6, 0.062],
            [0.59, 0.05],
            [0.51, 0.108],
          ],
          0.07,
          { b: 0.003 },
        );
        k.mat('CERAM').prism(
          [
            [0.16, 0.08],
            [0.33, 0.094],
            [0.5, 0.04],
            [0.49, 0.02],
            [0.33, 0.068],
            [0.17, 0.055],
          ],
          0.044,
          { b: 0.005 },
        );
        k.mat('STEEL').prism(
          [
            [0.7, -0.03],
            [0.785, -0.125],
            [0.8, -0.205],
            [0.745, -0.15],
          ],
          0.036,
          { b: 0.006 },
        );
      });
      k.mat('CERAM').rev(
        [
          [0.275, 0.15],
          [0.31, 0.135],
          [0.34, 0.07],
          [0.34, 0],
        ],
        { b: 0.006, s: 36 },
      );
      // 電漿束：兩層反向旋轉的細絲
      const S = (n, R, r, x0, x1, tw, f) => {
        for (let j = 0; j < n; j++) {
          const p = [];
          for (let i = 0; i <= 26; i++) {
            const u = i / 26,
              a = (j / n) * armoryTau + u * tw,
              q = R * (0.35 + Math.sin(u * armoryPi) * (1 + 0.25 * Math.sin(u * 9 + j * 2)));
            p.push([x0 + u * (x1 - x0), Math.cos(a) * q, Math.sin(a) * q]);
          }
          k.mat('FIRE', f).tube(p, r, { n: 70, s: 6 });
        }
      };
      k.on('Ea', () => S(5, 0.075, 0.0085, 0.34, 1.02, 5.2, 1));
      k.on('Eb', () => S(4, 0.115, 0.0045, 0.36, 0.96, -3.6, 0));
      k.on('E', () => {
        k.mat('FIRE', 7).at([0.64, 0, 0], null, () => k.rev(armoryBall(0.24), { s: 24, b: 0 }));
        k.mat('WHITE').rev(
          [
            [0.33, 0.02],
            [0.6, 0.026],
            [0.98, 0.006],
          ],
          { b: 0, s: 14 },
        );
      });
    },
  },

  /* 自律獵機群：三架鷗翼小獵機編隊，機鼻感測器、翼下雙砲、背鰭與渦輪 */
  drones: {
    light: [
      [-0.55, 0.1, 0],
      [0.05, 0.24, 0.34],
      [0.3, -0.6, 0.3],
      [0.18, 0.12, 0.07],
    ],
    view: [-0.66, 0.44, 0.3],
    size: 1.16,
    glow: t => 0.93 + 0.09 * Math.sin(t * 7),
    build(k) {
      const craft = lead => {
        const RR = armoryRR;
        k.mat('HULL', 5).loft(
          RR(1.5, 0.95, 0.34),
          [
            [-0.5, 0.0],
            [-0.5, 0.105],
            [-0.44, 0.135],
            [0.12, 0.15],
            [0.4, 0.085],
            [0.62, 0.022],
            [0.64, 0],
          ],
          { b: 0.01, sm: 0.7 },
        );
        k.mat('GRAPH').at([0.12, 0.085, 0], null, () =>
          k.prism(
            [
              [-0.42, -0.02],
              [-0.36, 0.03],
              [-0.06, 0.045],
              [0.22, -0.012],
              [0.3, -0.05],
            ],
            0.115,
            { b: 0.012 },
          ),
        );
        k.mat('BLACK').at([0.1, 0.126, 0], [0, 0, -0.18], () => k.box(0.2, 0.01, 0.07, 0.004));
        k.mat('ORANGE');
        for (const s of [-1, 1]) k.at([0.26, 0.035, s * 0.15], [0, s * 0.42, 0], () => k.box(0.13, 0.03, 0.012, 0.003));
        // 機鼻感測器
        k.mat('GUN').at([0.5, -0.035, 0], null, () => k.rev(armoryBall(0.052), { s: 20, b: 0 }));
        k.mat('LENS').at([0.545, -0.04, 0], null, () =>
          k.rev(
            [
              [0, 0.024],
              [0.012, 0.016],
              [0.016, 0],
            ],
            { s: 18, b: 0 },
          ),
        );
        for (const s of [-1, 1]) {
          // 鷗翼：內段上揚、外段下彎
          const wing = (y0, z0, y1, z1, c0, c1, sw, m) => {
            const d = Math.hypot(y1 - y0, z1 - z0),
              a = Math.atan2(z1 - z0, y1 - y0);
            k.at([-0.08, y0, z0], [a, 0, 0], () => {
              k.mat(m).prism(
                [
                  [-c0 * 0.55, 0],
                  [-c1 * 0.55 - sw, d],
                  [c1 * 0.45 - sw, d],
                  [c0 * 0.45, 0],
                ],
                0.034,
                { b: 0.012 },
              );
            });
          };
          wing(0.035, s * 0.13, 0.165, s * 0.4, 0.44, 0.3, 0.05, 'HULL');
          wing(0.165, s * 0.395, 0.045, s * 0.76, 0.3, 0.13, 0.16, 'GRAPH');
          k.at([-0.13, 0.16, s * 0.398], null, () => {
            k.mat('GUN').rev(
              [
                [-0.17, 0],
                [-0.17, 0.026],
                [-0.13, 0.036],
                [0.12, 0.036],
                [0.16, 0.024],
                [0.16, 0],
              ],
              { b: 0.005, s: 18 },
            );
          });
          k.at([-0.02, 0.085, s * 0.398], null, () => {
            k.mat('GUN').box(0.24, 0.06, 0.052, 0.01);
            k.mat('STEEL').rev(
              [
                [0.1, 0.02],
                [0.4, 0.017],
                [0.41, 0.024],
                [0.47, 0.024],
                [0.47, 0.012],
              ],
              { b: 0.003, s: 16 },
            );
            k.mat('BLACK').rev(
              [
                [0.468, 0.013],
                [0.46, 0],
              ],
              { b: 0, s: 12 },
            );
          });
          k.at([-0.255, 0.054, s * 0.725], [s * -0.32, 0, 0], () => k.mat('ORANGE').box(0.11, 0.014, 0.04, 0.004));
          // 尾翼與渦輪
          k.at([-0.42, 0.09, s * 0.085], [s * 0.52, 0, 0], () => {
            k.mat('HULL').prism(
              [
                [-0.13, 0],
                [-0.2, 0.2],
                [-0.09, 0.2],
                [0.11, 0],
              ],
              0.02,
              { b: 0.006 },
            );
            k.mat('ORANGE').at([-0.142, 0.172, 0], null, () => k.box(0.1, 0.022, 0.022, 0.003));
          });
          k.at([-0.52, 0.005, s * 0.075], null, () => {
            k.mat('GUN').rev(
              [
                [-0.09, 0.04],
                [-0.09, 0.056],
                [-0.02, 0.066],
                [0.06, 0.066],
              ],
              { b: 0.005, s: 24 },
            );
            k.mat('BLACK').rev(
              [
                [-0.07, 0.046],
                [-0.05, 0],
              ],
              { b: 0, s: 18 },
            );
          });
        }
        k.mat('STEEL');
        for (const s of [-1, 1])
          for (const x of [-0.34, -0.16, 0.04]) k.at([x, 0.128, s * 0.075], [0, 0, armoryPi / 2], () => k.bolt(0.011));
      };
      const T = [
        [[0.2, 0.1, 0], null, 0.86],
        [[-0.46, -0.3, 0.6], [0.12, 0.06, 0], 0.5],
        [[-0.52, 0.34, -0.58], [-0.1, -0.05, 0], 0.46],
      ];
      for (const [p, r, s] of T) k.at(p, r, () => craft(), s);
      k.on('E', () => {
        for (const [p, r, s] of T)
          k.at(
            p,
            r,
            () => {
              for (const q of [-1, 1])
                k.at([0, 0.005, q * 0.075], null, () => {
                  k.mat('CYAN', 2).rev(
                    [
                      [-0.602, 0.04],
                      [-0.598, 0],
                    ],
                    { b: 0, s: 16 },
                  );
                  armoryFlame(k, -0.6, 0.042, 0.34);
                });
            },
            s,
          );
      });
    },
  },
  // 蓄力長槍：會展開的大槍頭、兩片倒鉤、光環護手、滾花握把，尾端是配重錐。遊戲裡拿的也是這一支（52-pike.js）
  lance: {
    light: [
      [0.62, 0, 0],
      [0.95, 0.3, 0.04],
      [-0.5, 0.1, 0.1],
      [0.05, 0.14, 0.2],
    ],
    view: [-0.42, 0.3, 0.8],
    size: 1.2,
    glow: t => 0.7 + 0.16 * pikeShow(t),
    // 展示時自己一段一段張開，停一下再收起來
    move: Object.fromEntries(
      PIKE.parts.map(([n]) => [
        n,
        (m, t) => {
          m.matrixAutoUpdate = false;
          pikePose(n, pikeShow(t), m.matrix);
          m.matrixWorldNeedsUpdate = true;
        },
      ]),
    ),
    build(k) {
      const RR = armoryRR;
      // 槍頭：中間一根發熱的芯，外面兩片主刃、兩片側刃合成一個大槍頭，蓄力時一段一段張開（角度在 52-pike.js 的 pikePose）
      k.on('core', () => {
        k.mat('FIRE').loft(
          armoryNg(4, 0),
          [
            [0.24, 0.02],
            [0.27, 0.044],
            [0.86, 0.036],
            [0.94, 0.02],
          ],
          { b: 0.003 },
        );
        k.mat('TUNG').loft(
          armoryNg(4, 0),
          [
            [0.86, 0.03],
            [0.9, 0.046],
            [0.98, 0.046],
            [PIKE.tip, 0],
          ],
          { b: 0.003, sm: 0.9 },
        );
      });
      for (const [n, r] of [
        ['p0', 0],
        ['p1', armoryPi],
      ])
        k.on(n, () =>
          k.at([0, 0, 0], [r, 0, 0], () => {
            // 主刃：鋼刃包在裝甲外，內側一條發熱的縫
            k.mat('STEEL').prism(
              [
                [0.5, 0.05],
                [0.5, 0.17],
                [0.62, 0.222],
                [1.02, 0.1],
                [1.24, 0.014],
                [1.0, 0.03],
                [0.66, 0.05],
              ],
              0.026,
              { b: 0.01 },
            );
            k.mat('HULL', 5).prism(
              [
                [0.45, 0.04],
                [0.46, 0.125],
                [0.6, 0.178],
                [0.94, 0.09],
                [0.98, 0.046],
                [0.66, 0.05],
              ],
              0.07,
              { b: 0.014 },
            );
            k.mat('ORANGE').prism(
              [
                [0.56, 0.1],
                [0.6, 0.15],
                [0.7, 0.126],
                [0.67, 0.082],
              ],
              0.076,
              { b: 0.004 },
            );
            k.mat('FIRE').prism(
              [
                [0.56, 0.04],
                [0.56, 0.058],
                [1.0, 0.044],
                [1.0, 0.03],
              ],
              0.03,
              { b: 0.002 },
            );
            for (const z of [-1, 1])
              k.mat('GUN').at([0.5, 0.07, z * 0.03], [0, (z * -armoryPi) / 2, 0], () => k.bolt(0.016));
          }),
        );
      for (const [n, r] of [
        ['q0', armoryPi / 2],
        ['q1', -armoryPi / 2],
      ])
        k.on(n, () =>
          k.at([0, 0, 0], [r, 0, 0], () => {
            k.mat('GRAPH').prism(
              [
                [0.45, 0.036],
                [0.47, 0.088],
                [0.6, 0.104],
                [0.86, 0.05],
                [0.92, 0.022],
                [0.64, 0.04],
              ],
              0.062,
              { b: 0.012 },
            );
            k.mat('FIRE').prism(
              [
                [0.56, 0.032],
                [0.56, 0.048],
                [0.84, 0.036],
                [0.84, 0.024],
              ],
              0.026,
              { b: 0.002 },
            );
          }),
        );
      // 倒鉤：平時貼著槍身，第二段翻開
      for (const [n, r] of [
        ['h0', 0],
        ['h1', armoryPi],
      ])
        k.on(n, () =>
          k.at([0, 0, 0], [r, 0, 0], () => {
            k.mat('HULL', 5).prism(
              [
                [0.45, 0.055],
                [0.42, 0.11],
                [0.18, 0.26],
                [0.26, 0.135],
                [0.31, 0.055],
              ],
              0.036,
              { b: 0.008 },
            );
            k.mat('ORANGE').prism(
              [
                [0.35, 0.108],
                [0.23, 0.195],
                [0.28, 0.118],
              ],
              0.042,
              { b: 0.003 },
            );
          }),
        );
      k.mat('GUN').rev(
        [
          [0.29, 0.05],
          [0.29, 0.075],
          [0.33, 0.084],
          [0.41, 0.084],
          [0.45, 0.066],
          [0.45, 0.04],
        ],
        { b: 0.006, s: 28 },
      );
      k.bolts(6, 0.07, 0.442, 0.008);
      // 槍桿：兩支艏叉前後相接
      k.mat('HULL', 5).loft(
        RR(0.9, 1.15, 0.3),
        [
          [-0.12, 0.04],
          [-0.1, 0.05],
          [0.24, 0.056],
          [0.29, 0.046],
        ],
        { b: 0.006 },
      );
      k.mat('GRAPH').loft(
        RR(0.9, 1.15, 0.3),
        [
          [-0.82, 0.03],
          [-0.78, 0.048],
          [-0.46, 0.052],
          [-0.42, 0.042],
        ],
        { b: 0.006 },
      );
      k.mat('ORANGE');
      for (const x of [-0.72, -0.68, 0.18])
        k.loft(
          RR(0.9, 1.15, 0.3),
          [
            [x - 0.011, 0.05],
            [x - 0.011, 0.057],
            [x + 0.011, 0.057],
            [x + 0.011, 0.05],
          ],
          { b: 0.002 },
        );
      // 護手：環形窯爐，外圈的齒和艦上那一個相同
      k.mat('HULL', 5).rev(armoryTorus(-0.14, 0.17, 0.027, 14), { closed: 1, b: 0, s: 52, sm: -1 });
      k.mat('GRAPH').ring(16, 0.196, -0.14, i => i % 4 && k.box(0.05, 0.024, 0.034, 0.005));
      k.mat('FIRE').rev(armoryTorus(-0.14, 0.14, 0.008, 8), { closed: 1, b: 0, s: 44, sm: -1 });
      k.mat('STEEL').ring(4, 0.095, -0.14, () => k.box(0.03, 0.1, 0.02, 0.005), armoryPi / 4);
      // 握把與尾錐
      k.mat('KNURL').rev(
        [
          [-0.42, 0.036],
          [-0.42, 0.041],
          [-0.17, 0.041],
          [-0.17, 0.036],
        ],
        { b: 0.004, s: 24 },
      );
      k.mat('BRASS').rev(
        [
          [-0.45, 0.04],
          [-0.45, 0.056],
          [-0.42, 0.056],
          [-0.42, 0.04],
        ],
        { b: 0.004, s: 24 },
      );
      k.mat('TUNG').rev(
        [
          [-1.02, 0],
          [-0.86, 0.044],
          [-0.81, 0.044],
          [-0.8, 0.03],
        ],
        { b: 0.004, s: 24 },
      );
      k.mat('COPPER').tube(
        [
          [-0.4, 0.05, 0.03],
          [-0.52, 0.075, 0.03],
          [-0.66, 0.07, 0.02],
          [-0.78, 0.05, 0.0],
        ],
        0.009,
        { n: 20, s: 7 },
      );
    },
  },
};
// 常用輪廓：球、圓環截面、尾焰
function armoryBall(r, n = 14) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = armoryPi * (1 - i / n);
    return [Math.cos(a) * r, i === 0 || i === n ? 0 : Math.sin(a) * r];
  });
}
function armoryTorus(x, R, r, n) {
  return Array.from({ length: n }, (_, i) => {
    const a = (-i / n) * armoryTau;
    return [x + Math.cos(a) * r, R + Math.sin(a) * r];
  });
}
function armoryFlame(k, x, r, l, m = 'CYAN') {
  const w = k.w;
  k.mat(m, 4);
  const o = k.o,
    s = o.n * 3;
  k.rev(
    [
      [x - l, 0.001],
      [x - l * 0.7, r * 0.45],
      [x - l * 0.35, r * 0.85],
      [x, r],
    ],
    { s: 18, b: 0, sm: -1 },
  );
  for (let i = s; i < o.n * 3; i += 3) o.L[i + 2] = 1 - o.L[i] / l;
  k.w = w;
}

/* ── 對外介面 ── */
const armory = {
  cache: {},
  thumbs: {},
  u: {
    uT: { value: 0 },
    uPal: { value: armoryPal.map(p => new THREE.Vector4(p[0], p[1], p[2], p[3])) },
    uPar: { value: armoryPal.map(p => new THREE.Vector4(p[4], p[5], p[6], 0)) },
  },
  // 建立（只做一次）：外層群組給遊戲擺放，內層 root 負責置中、縮放與略朝前的姿態
  get(id) {
    if (this.cache[id]) return this.cache[id];
    const S = armorySpec[id],
      k = new armoryKit();
    S.build(k);
    const L = k.layers,
      V3 = THREE.Vector3,
      V4 = THREE.Vector4,
      g = armoryGrid(L.S),
      l = S.light,
      root = new THREE.Group(),
      out = new THREE.Group();
    const u = {
      ...this.u,
      uV2R: { value: new THREE.Matrix4() },
      uGl: { value: 1 },
      uGrid: { value: g.t },
      uG0: { value: g.g0 },
      uG1: { value: g.g1 },
      uH: { value: g.h },
      uFr: { value: new V4(...(S.frost || [0, 0, 0, 0])) },
      uLp: { value: [new V3(...l[0]), new V3(...l[2])] },
      uLc: { value: [new V3(...l[1]), new V3(...l[3])] },
    };
    const d = { defines: { AN: armoryPal.length }, uniforms: u, vertexShader: armoryVert },
      solid = new THREE.ShaderMaterial({ ...d, fragmentShader: armoryFrag }),
      glow = new THREE.ShaderMaterial({
        ...d,
        fragmentShader: armoryGlow,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      });
    const parts = {};
    let R = 0,
      lo = [9, 9, 9],
      hi = [-9, -9, -9],
      tri = 0;
    for (const n in L) {
      const o = L[n];
      if (!o.m) continue;
      const b = new THREE.BufferGeometry(),
        A = THREE.BufferAttribute,
        E = n[0] === 'E',
        P = o.P,
        I = o.I.subarray(0, o.m);
      b.setAttribute('position', new A(P.slice(0, o.n * 3), 3));
      b.setAttribute('normal', new A(o.N.slice(0, o.n * 3), 3));
      b.setAttribute('aL', new A(o.L.slice(0, o.n * 3), 3));
      b.setAttribute('aT', new A(o.T.slice(0, o.n * 4), 4, true));
      b.setAttribute('aK', new A(o.K.slice(0, o.n * 4), 4));
      b.setIndex(new A(o.n > 65535 ? I.slice() : new Uint16Array(I), 1));
      tri += o.m / 3;
      const m = new THREE.Mesh(b, E ? glow : solid);
      m.name = n;
      m.frustumCulled = false;
      m.renderOrder = E ? 1 : 0;
      parts[n] = m;
      root.add(m);
      m.onBeforeRender = (r, s, c) => u.uV2R.value.multiplyMatrices(c.matrixWorldInverse, root.matrixWorld).invert();
      if (!E) armoryBox(o, lo, hi);
    }
    const c = lo.map((v, i) => (v + hi[i]) / 2);
    for (const n in L)
      if (n[0] !== 'E') {
        const o = L[n],
          P = o.P;
        for (let i = 0; i < o.n * 3; i += 3)
          R = Math.max(R, (P[i] - c[0]) ** 2 + (P[i + 1] - c[1]) ** 2 + (P[i + 2] - c[2]) ** 2);
      }
    R = Math.sqrt(R);
    const s = (S.size || 1) / R,
      e = new THREE.Euler(0, S.turn ?? -0.32, 0.07),
      q = new THREE.Quaternion().setFromEuler(e);
    root.scale.setScalar(s);
    root.quaternion.copy(q);
    root.position.set(-c[0] * s, -c[1] * s, -c[2] * s).applyQuaternion(q);
    out.add(root);
    out.name = 'armory-' + id;
    out.userData = { id, root, parts, u, tri, calls: Object.keys(parts).length, c, s };
    this.cache[id] = out;
    if (Object.keys(this.cache).length === Object.keys(armorySpec).length) {
      armoryTmp = null;
      for (const n in armoryPool) delete armoryPool[n];
    }
    this.pose(out, this.u.uT.value);
    return out;
  },
  pose(g, t) {
    const d = g.userData,
      S = armorySpec[d.id];
    d.u.uGl.value = S.glow(t);
    for (const n in S.move) if (d.parts[n]) S.move[n](d.parts[n], t);
  },
  tick(t) {
    this.u.uT.value = t;
    for (const id in this.cache) this.pose(this.cache[id], t);
  },
  // 縮圖：獨立場景、4 倍超取樣＋MSAA，自動取景填滿畫面，再於著色器內縮小、泛光、色調映射
  thumb(id, px, r) {
    const key = id + ':' + px;
    if (this.thumbs[key]) return this.thumbs[key];
    const g = this.get(id),
      d = g.userData,
      root = d.root,
      S = armorySpec[id],
      T = this.u.uT.value,
      ss = px > 160 ? 3 : px > 64 ? 4 : 6,
      W = px * ss;
    const st = (this.stage ??= (() => {
      const scene = new THREE.Scene(),
        hold = new THREE.Group(),
        cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20),
        qs = new THREE.Scene(),
        qg = new THREE.BufferGeometry();
      scene.add(hold);
      cam.position.z = 5.2;
      qg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const mat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { t: { value: null }, uN: { value: 1 }, uP: { value: 1 } },
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `precision highp float;uniform sampler2D t;uniform float uP;uniform int uN;
     vec3 ac(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
     void main(){ivec2 o=ivec2(gl_FragCoord.xy)*uN;vec2 uv=gl_FragCoord.xy/uP;vec3 b=vec3(0.);float L=log2(float(uN));
      for(int i=0;i<16;i++){float a=float(i)*2.4,q=sqrt((float(i)+.5)/16.);vec2 e=vec2(cos(a),sin(a))*q;vec3 s=max(textureLod(t,uv+e*.040,L+1.).rgb-.80,0.);vec3 w=max(textureLod(t,uv+e*.15,log2(uP*float(uN))-5.).rgb-.75,0.);b+=min(s,vec3(5.))*.050+min(w,vec3(4.))*.075;}
      vec4 c=vec4(0.);for(int y=0;y<uN;y++)for(int x=0;x<uN;x++){vec4 s=texelFetch(t,o+ivec2(x,y),0);c+=vec4(min(s.rgb,vec3(5.)),clamp(s.a,0.,1.));}
      c/=float(uN*uN);c.rgb=ac((c.rgb+b*mix(1.,.22,c.a))*1.18);c.a=clamp(max(c.a,max(c.r,max(c.g,c.b))),0.,1.);c.rgb=pow(max(c.rgb/max(c.a,1e-3),vec3(0.)),vec3(1./2.2));gl_FragColor=vec4(clamp(c.rgb,0.,1.),c.a);}`,
      });
      const m = new THREE.Mesh(qg, mat);
      m.frustumCulled = false;
      qs.add(m);
      return { scene, hold, cam, qs, qc: new THREE.Camera(), mat };
    })());
    // 保存渲染器狀態
    const rt = r.getRenderTarget(),
      fc = r.getActiveCubeFace(),
      ml = r.getActiveMipmapLevel(),
      ca = r.getClearAlpha(),
      cc = r.getClearColor(new THREE.Color()),
      ac = r.autoClear;
    const A = new THREE.WebGLRenderTarget(W, W, {
        type: THREE.HalfFloatType,
        samples: 4,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
      }),
      B = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false });
    this.tick(1.6);
    const keep = { p: root.position.clone(), q: root.quaternion.clone() };
    st.hold.add(root);
    root.quaternion.setFromEuler(new THREE.Euler(S.view[1], S.view[0], S.view[2], 'XYZ'));
    root.position.set(-d.c[0] * d.s, -d.c[1] * d.s, -d.c[2] * d.s).applyQuaternion(root.quaternion);
    st.scene.updateMatrixWorld(true);
    const cam = st.cam;
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    {
      // 以投影後的外框重新取景
      const v = new THREE.Vector3();
      let x0 = 9,
        x1 = -9,
        y0 = 9,
        y1 = -9;
      for (const n in d.parts)
        if (n[0] !== 'E') {
          const m = d.parts[n],
            a = m.geometry.attributes.position;
          for (let i = 0; i < a.count; i += 3) {
            v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).project(cam);
            x0 = Math.min(x0, v.x);
            x1 = Math.max(x1, v.x);
            y0 = Math.min(y0, v.y);
            y1 = Math.max(y1, v.y);
          }
        }
      const k = 1.9 / Math.max(x1 - x0, y1 - y0),
        e = cam.projectionMatrix.elements;
      const M = new THREE.Matrix4().set(
        k,
        0,
        0,
        (-(x0 + x1) / 2) * k,
        0,
        k,
        0,
        (-(y0 + y1) / 2) * k,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
      );
      cam.projectionMatrix.premultiply(M);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    r.autoClear = true;
    r.setClearColor(0, 0);
    r.setRenderTarget(A);
    r.clear();
    r.render(st.scene, cam);
    const U = st.mat.uniforms;
    U.t.value = A.texture;
    U.uN.value = ss;
    U.uP.value = px;
    r.setRenderTarget(B);
    r.render(st.qs, st.qc);
    const buf = new Uint8Array(px * px * 4);
    r.readRenderTargetPixels(B, 0, 0, px, px, buf);
    // 還原
    g.add(root);
    root.position.copy(keep.p);
    root.quaternion.copy(keep.q);
    g.updateMatrixWorld(true);
    U.t.value = null;
    A.dispose();
    B.dispose();
    this.tick(T);
    r.setRenderTarget(rt, fc, ml);
    r.setClearColor(cc, ca);
    r.autoClear = ac;
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const x = cv.getContext('2d'),
      im = x.createImageData(px, px);
    for (let y = 0; y < px; y++) im.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4);
    x.putImageData(im, 0, 0);
    return (this.thumbs[key] = cv);
  },
};
