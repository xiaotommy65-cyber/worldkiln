/* ───────────── 邊線資料：不加面數的倒角 ─────────────
   著色器只看得到一個個三角形，不知道哪裡是板子的邊。這裡替每個角算好三樣東西：
   aN 平滑過的法線（夾角小的相鄰面看成同一個曲面）、aG 跨過銳邊平均的法線、aE 到最近四條銳邊的距離。
   lib-metal.glsl 靠它們畫出邊緣的倒圓反光、磨損，以及沿著板子形狀走的接縫。機體與敵機共用。 */
const facet = {
  // P：一個零件的三角形座標（頂點不共用）。結果接在 out.N、out.G、out.E 後面
  add(P, out) {
    const n = P.length / 9,
      CR = 0.79, // 夾角小於 38 度算同一個曲面
      vid = new Int32Array(n * 3),
      ang = new Float32Array(n * 3),
      U = [],
      ids = new Map(),
      at = [],
      edges = new Map(),
      p = i => new V3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]),
      T = [];
    for (let i = 0; i < n * 3; i++) {
      const v = p(i),
        k = v
          .toArray()
          .map(x => Math.round(x * 2e5))
          .join();
      if (!ids.has(k)) {
        ids.set(k, at.length);
        at.push([]);
      }
      T.push(v);
      at[(vid[i] = ids.get(k))].push(i);
    }
    const ek = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);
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
    const hard = [],
      flat = [];
    for (let t = 0; t < n; t++) {
      hard.push([]);
      flat.push([]);
      for (let j = 0; j < 3; j++) {
        const A = vid[t * 3 + j],
          B = vid[t * 3 + ((j + 1) % 3)];
        if (A === B || !U[t].lengthSq()) continue;
        const near = edges.get(ek(A, B)).filter(o => o !== t && U[o].lengthSq());
        if (!near.length || near.some(o => U[o].dot(U[t]) < CR)) hard[t].push([t, j]);
        else flat[t].push(...near.filter(o => U[o].dot(U[t]) > 0.9995));
      }
    }
    const s = new V3(),
      g = new V3();
    for (let t = 0; t < n; t++) {
      const set = new Set([t]);
      for (const o of set) for (const q of flat[o]) set.add(q);
      const L = [];
      for (const o of set)
        for (const [q, j] of hard[o]) {
          const a = T[q * 3 + j],
            m = T[q * 3 + ((j + 1) % 3)].clone().sub(a).cross(U[t]).normalize();
          if (m.dot(s.copy(T[q * 3 + ((j + 2) % 3)]).sub(a)) < 0) m.negate();
          const d = [0, 1, 2].map(i => m.dot(s.copy(T[t * 3 + i]).sub(a)));
          L.push([Math.min(...d) + (d[0] + d[1] + d[2]) * 0.01, d]);
        }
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
        for (let k = 0; k < 4; k++) out.E.push(L[k] ? L[k][1][j] : 1);
      }
    }
  },
  set(g, out) {
    for (const [k, a, w] of [
      ['aN', out.N, 3],
      ['aG', out.G, 3],
      ['aE', out.E, 4],
    ])
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, w));
  },
  // 每個零件的深淺略有不同，藏在材質編號的小數裡（著色器取整數還原）
  tone: i => (((i * 0.618034) % 1) - 0.5) * 0.7,
};
