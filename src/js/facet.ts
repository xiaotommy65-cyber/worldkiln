/* ───────────── 邊線資料：不加面數的倒角 ─────────────
   著色器只看得到一個個三角形，不知道哪裡是板子的邊。這裡替每個角算好三樣東西：
   aN 平滑過的法線（夾角小的相鄰面看成同一個曲面）、aG 跨過銳邊平均的法線、aE 到最近四條銳邊的距離。
   lib-metal.glsl 靠它們畫出邊緣的倒圓反光、磨損，以及沿著板子形狀走的接縫。機體與敵機共用。 */
import * as THREE from './three';
import { V3, clamp, lerp } from './core';

export const facet = {
  /* P：一個零件的三角形座標（頂點不共用）。結果接在 out.N、out.G、out.E 後面。
     k：邊緣效果縮小幾倍。小板子要給大一點，不然整片都落在磨損範圍裡，遠看就成了灰的 */
  add(P: any, out: any, k = 1) {
    const n = P.length / 9,
      CR = 0.79, // 夾角小於 38 度算同一個曲面
      vid = new Int32Array(n * 3),
      ang = new Float32Array(n * 3),
      U: any = [],
      ids = new Map(),
      at: any[] = [],
      edges = new Map(),
      p = (i: number) => new V3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]),
      T: any = [];
    for (let i = 0; i < n * 3; i++) {
      const v = p(i),
        k = Math.round(v.x * 2e5) + ',' + Math.round(v.y * 2e5) + ',' + Math.round(v.z * 2e5);
      if (!ids.has(k)) {
        ids.set(k, at.length);
        at.push([]);
      }
      T.push(v);
      at[(vid[i] = ids.get(k))].push(i);
    }
    const ek = (a: number, b: number) => (a < b ? a * 2 ** 26 + b : b * 2 ** 26 + a);
    for (let t = 0; t < n; t++) {
      const [a, b, c] = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]];
      U.push(b.clone().sub(a).cross(c.clone().sub(a)).normalize());
      for (let j = 0; j < 3; j++) {
        const o = T[t * 3 + j],
          e = T[t * 3 + ((j + 1) % 3)],
          f = T[t * 3 + ((j + 2) % 3)];
        ang[t * 3 + j] = o.distanceTo(e) && o.distanceTo(f) ? e.clone().sub(o).angleTo(f.clone().sub(o)) : 0;
        const A = vid[t * 3 + j],
          B = vid[t * 3 + ((j + 1) % 3)];
        if (A === B) continue;
        const k = ek(A, B);
        if (!edges.has(k)) edges.set(k, []);
        edges.get(k).push(t);
      }
    }
    // 每一面自己的銳邊；另外記下共平面的鄰居，方形板子的兩個三角形才會看到全部四條邊
    const hard: any[] = [],
      flat: any[] = [];
    for (let t = 0; t < n; t++) {
      hard.push([]);
      flat.push([]);
      for (let j = 0; j < 3; j++) {
        const A = vid[t * 3 + j],
          B = vid[t * 3 + ((j + 1) % 3)];
        if (A === B || !U[t].lengthSq()) continue;
        const near = edges.get(ek(A, B)).filter((o: number) => o !== t && U[o].lengthSq());
        if (!near.length || near.some((o: any) => U[o].dot(U[t]) < CR)) hard[t].push([t, j]);
        else flat[t].push(...near.filter((o: any) => U[o].dot(U[t]) > 0.9995));
      }
    }
    const s = new V3(),
      g = new V3();
    for (let t = 0; t < n; t++) {
      const set = new Set([t]);
      for (const o of set) for (const q of flat[o]) set.add(q);
      let L: any[] = [];
      for (const o of set)
        for (const [q, j] of hard[o]) {
          const a = T[q * 3 + j],
            m = T[q * 3 + ((j + 1) % 3)].clone().sub(a).cross(U[t]).normalize();
          if (m.dot(s.copy(T[q * 3 + ((j + 2) % 3)]).sub(a)) < 0) m.negate();
          const d = [0, 1, 2].map(i => m.dot(s.copy(T[t * 3 + i]).sub(a)));
          L.push([Math.min(...d) + (d[0] + d[1] + d[2]) * 0.01, d, q, j]);
        }
      // 凹字形的板子（精緻裝甲才有）：邊的延長線會切過板子中間，三角形不在那一段旁邊的要濾掉，否則中間會被當成邊
      if (k > 1 && L.some(o => Math.min(...o[1]) < -1e-6))
        L = L.filter(([, d, q, j]) => {
          if (Math.min(...d) < -1e-6) return false;
          const a = T[q * 3 + j],
            w = s.copy(T[q * 3 + ((j + 1) % 3)]).sub(a),
            r = [0, 1, 2].map(i =>
              g
                .copy(T[t * 3 + i])
                .sub(a)
                .dot(w),
            );
          return Math.max(...r) > 1e-9 && Math.min(...r) < w.lengthSq() - 1e-9;
        });
      L.sort((a, b) => a[0] - b[0]);
      for (let j = 0; j < 3; j++) {
        s.set(0, 0, 0);
        g.set(0, 0, 0);
        for (const i of at[vid[t * 3 + j]]) {
          const o = (i / 3) | 0;
          g.addScaledVector(U[o], ang[i]);
          if (U[o].dot(U[t]) > CR) s.addScaledVector(U[o], ang[i]);
        }
        if (s.lengthSq() < 1e-9) s.copy(U[t]);
        if (g.lengthSq() < 1e-9) g.copy(U[t]);
        s.normalize();
        g.normalize();
        out.N.push(s.x, s.y, s.z);
        out.G.push(g.x, g.y, g.z);
        for (let q = 0; q < 4; q++) out.E.push(L[q] ? L[q][1][j] * k : 1);
      }
    }
  },
  set(g: any, out: any) {
    for (const [k, a, w] of [
      ['aN', out.N, 3],
      ['aG', out.G, 3],
      ['aE', out.E, 4],
    ])
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, w));
  },
  /* 縫隙陰影：照實際形狀算每個角被周圍擋住多少（1 全開、0 全擋），寫進 aO。
     先把站直的機甲灑進一公釐的格子，再從每個角往外側走十六個方向，一公分內撞到東西就算被擋，越近擋越多。
     P 站姿座標、N 平滑法線、on(i) 第 i 個角要不要算、solid(i) 會不會擋光 */
  *shade(P: any, N: any, on: any, solid: any): Generator<void, Float32Array> {
    const n = P.length / 3,
      A = new Float32Array(n).fill(1),
      h = 0.001,
      FAR = 11,
      lo = [9, 9, 9],
      hi = [-9, -9, -9];
    for (let i = 0; i < n; i++)
      if (solid(i))
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], P[i * 3 + k]);
          hi[k] = Math.max(hi[k], P[i * 3 + k]);
        }
    const [X, Y, Z] = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 3),
      G = new Uint8Array(X * Y * Z);
    for (let i = 0; i < n; i += 3) {
      if (!solid(i)) continue;
      if (i % 1536 === 0) yield;
      const a = i * 3,
        [x, y, z] = [0, 1, 2].map(k => (P[a + k] - lo[k]) / h + 1),
        [ex, ey, ez] = [0, 1, 2].map(k => (P[a + 3 + k] - P[a + k]) / h),
        [fx, fy, fz] = [0, 1, 2].map(k => (P[a + 6 + k] - P[a + k]) / h),
        l = Math.max(Math.hypot(ex, ey, ez), Math.hypot(fx, fy, fz), Math.hypot(ex - fx, ey - fy, ez - fz)),
        s = Math.ceil(l / 0.9) + 1;
      for (let u = 0; u <= s; u++)
        for (let v = 0; v <= s - u; v++) {
          const p = u / s,
            q = v / s;
          G[((x + ex * p + fx * q) | 0) + X * (((y + ey * p + fy * q) | 0) + Y * ((z + ez * p + fz * q) | 0))] = 1;
        }
    }
    // 半球上的十六個方向，越靠近法線的越密
    const D: any[] = [];
    for (let i = 0; i < 16; i++) {
      const r = Math.sqrt((i + 0.5) / 16) * 0.96,
        a = i * 2.39996;
      D.push([Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)]);
    }
    const seen = new Map(); // 同一個位置、同一個朝向的角共用結果，板子上才不會出現三角形的痕跡
    for (let i = 0; i < n; i++) {
      if (!on(i)) continue;
      if (i % 512 === 0) yield;
      const j = i * 3,
        a = N[j],
        b = N[j + 1],
        c = N[j + 2];
      let id = 0;
      for (let k = 0; k < 3; k++) id = id * 6000 + Math.round((P[j + k] - lo[k]) * 1e4);
      for (let k = 0; k < 3; k++) id = id * 19 + Math.round(N[j + k] * 9 + 9);
      let o = seen.get(id);
      if (o === undefined) {
        const g = c < 0 ? -1 : 1,
          w = -1 / (g + c),
          m = a * b * w, // 以法線為軸的座標
          t = (i - (i % 3)) * 3,
          // 往面的中間與外側讓一點，才不會撞到自己
          [x, y, z] = [0, 1, 2].map(
            k => P[j + k] + clamp((P[t + k] + P[t + 3 + k] + P[t + 6 + k]) / 3 - P[j + k], -h, h) + N[j + k] * h * 1.9,
          );
        let hit = 0;
        const X0 = (x - lo[0]) / h + 1,
          Y0 = (y - lo[1]) / h + 1,
          Z0 = (z - lo[2]) / h + 1;
        for (let d = 0; d < 16; d++) {
          const p = D[d][0],
            q = D[d][1],
            r = D[d][2],
            dx = p * (1 + g * a * a * w) + q * m + r * a,
            dy = p * g * m + q * (g + b * b * w) + r * b,
            dz = -p * g * a - q * b + r * c;
          for (let k = 0; k < FAR; k++) {
            const u = (X0 + dx * k) | 0, // 走出格子時會剛好變成 0 或超過邊界
              v = (Y0 + dy * k) | 0,
              e = (Z0 + dz * k) | 0;
            if (u < 1 || v < 1 || e < 1 || u >= X || v >= Y || e >= Z) break;
            if (G[u + X * (v + Y * e)]) {
              hit += 1 - (k / FAR) ** 2;
              break;
            }
          }
        }
        seen.set(id, (o = 1 - hit / 16));
      }
      A[i] = o;
    }
    return A;
  },
  // 剔除三個角都被完全擋住的面（板子疊在一起時的背面），on(i) 決定哪些可以剔。回傳剩下幾個頂點
  prune(g: any, on: any) {
    const A = g.attributes.aO.array,
      keep: any[] = [];
    for (let i = 0; i < A.length; i += 3)
      if (!on(i) || Math.max(A[i], A[i + 1], A[i + 2]) > 14) keep.push(i, i + 1, i + 2);
    for (const k in g.attributes) {
      const a = g.attributes[k],
        w = a.itemSize,
        b = new a.array.constructor(keep.length * w);
      keep.forEach((i, j) => {
        for (let c = 0; c < w; c++) b[j * w + c] = a.array[i * w + c];
      });
      g.setAttribute(k, new THREE.BufferAttribute(b, w, a.normalized));
    }
    return keep.length;
  },
  // 每個零件的深淺略有不同，藏在材質編號的小數裡（著色器取整數還原）
  tone: (i: number) => (((i * 0.618034) % 1) - 0.5) * 0.7,
};
/* 裝甲造型：一段段切角截面往上疊。每一列是 [高, 半寬, 半深, 切角, 偏右, 偏後]。S.b 是上下兩端要倒角多寬（大塊裝甲用） */
export function loft(S: any) {
  const up = S[S.length - 1][0] > S[0][0];
  if (S.b) {
    const cap = (a: any, c: any) => {
      const u = Math.min(0.5, S.b / Math.abs(c[0] - a[0])),
        m = [0, 1, 2, 3, 4, 5].map(i => lerp(a[i] ?? (i === 3 ? 0.35 : 0), c[i] ?? (i === 3 ? 0.35 : 0), u));
      return [[a[0], a[1] - S.b, a[2] - S.b, a[3], a[4], a[5]], m];
    };
    const n = S.length;
    S = [...cap(S[0], S[1]), ...S.slice(1, -1), ...cap(S[n - 1], S[n - 2]).reverse()];
  }
  const P: any = [],
    R = S.map(([y, w, d, c = 0.35, x = 0, z = 0]: any) => {
      const k = Math.min(w, d) * c;
      return [
        [-w, -d + k],
        [-w, d - k],
        [-w + k, d],
        [w - k, d],
        [w, d - k],
        [w, -d + k],
        [w - k, -d],
        [-w + k, -d],
      ].map(([a, b]) => [a + x, y, b + z]);
    }),
    t = (...v: any) => v.forEach((q: any) => P.push(...q));
  for (let i = 1; i < R.length; i++)
    for (let k = 0; k < 8; k++) {
      const a = R[i - 1][k],
        b = R[i - 1][(k + 1) % 8],
        c = R[i][(k + 1) % 8],
        d = R[i][k];
      up ? t(a, b, c, a, c, d) : t(a, c, b, a, d, c); // 面一律朝外
    }
  for (const [r, o] of [
    [R[0], !up],
    [R[R.length - 1], up],
  ])
    for (let k = 1; k < 7; k++) o ? t(r[0], r[k], r[k + 1]) : t(r[0], r[k + 1], r[k]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  return g;
}
