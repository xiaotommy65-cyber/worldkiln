/* ───────────── 聯邦旗艦：分裂龍骨的要塞艦 ─────────────
   寬而扁的上層甲板與窄而深的刀形龍骨上下分開，中間夾著一門貫穿全艦的主砲，用肋骨狀的框架吊住。
   左右不對稱：左舷（-X）是砲塔乙的懸臂平台，右舷（+X）是陀螺儀形狀的護盾產生器。
   成品和攔截機一樣艦首朝 -Z、引擎朝 +Z，全長約 2.3；FLAG 全部是成品座標。作用域裡只需要 THREE 與 PI。
   造型的數字用「艦首朝 +Z」的設計座標寫，比較好讀；put 與 T 放進網格時整艘繞 Y 軸轉 180°（x、z 同時變號，三角形繞向不變）。
   材質：0 塗裝甲板 1 裸金屬／機械 2 引擎火 3 燈與砲口 4 識別帶（全艦只有幾條）
   部位：0 前半艦體 1 後半艦體 2 砲塔甲 3 砲塔乙 4 護盾產生器 5 引擎組 6 主砲核心 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { PI } from './core';

export const FLAG = Sim.FLAG;

export const flagship = (add: any, L: any, on: any) => {
  const H = PI / 2,
    SPLIT = -FLAG.split,
    GAP = 0.052; // GAP：斷口兩側各留這麼寬給鋸齒
  const turn = ([x, y, z]: any) => [-x, y, -z]; // 成品座標 ↔ 設計座標
  const T = (m: number, S: any, x: number, y: number, z: number) => L(m, S, -x, y, -z, 0, PI);
  const V = (x: any, y: any, z: any) => new THREE.Vector3(x, y, z);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;

  // 固定種子的亂數：每次生成的艦都一樣
  let seed = 20571;
  const rnd = (a = 0, b = 1) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return a + (b - a) * (((t ^ (t >>> 14)) >>> 0) / 4294967296);
  };

  /* ── 基本形狀 ── */
  // 三角形清單 → 幾何。cx：凸的零件，讓每一面都朝外（邊緣的反光靠它判斷哪邊是外側）
  const put = (m: number, tris: any, cx?: any) => {
    const g = new THREE.BufferGeometry(),
      P: any[] = [];
    if (cx) {
      const c = tris.reduce((a: any, p: any) => a.add(p), V(0, 0, 0)).divideScalar(tris.length),
        n = V(0, 0, 0),
        e = V(0, 0, 0);
      for (let i = 0; i < tris.length; i += 3) {
        const [p, q, r] = tris.slice(i, i + 3);
        n.subVectors(q, p).cross(e.subVectors(r, p));
        if (n.dot(e.copy(p).add(q).add(r).divideScalar(3).sub(c)) < 0) {
          tris[i + 1] = r;
          tris[i + 2] = q;
        }
      }
    }
    for (const p of tris) P.push(-p.x, p.y, -p.z);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    add(g, m);
  };
  const quad = (o: any, a: any, b?: any, c?: any, d?: any) => o.push(a, b, c, a, c, d);

  // 兩點之間的樑，可以一頭粗一頭細；cap=false 省掉端面
  const beam = (m: number, A: any, B: any, w: number, h = w, k = 1, cap = true) => {
    const a = V(...(A as [any, any, any])),
      b = V(...(B as [any, any, any])),
      d = b.clone().sub(a).normalize();
    const u = Math.abs(d.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0),
      s = d.clone().cross(u).normalize(),
      n = s.clone().cross(d),
      o: any = [];
    const R = [
      [a, 1],
      [b, k],
    ].map(([p, q]) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([i, j]) =>
        (p as any)
          .clone()
          .addScaledVector(s, i * w * (q as any))
          .addScaledVector(n, j * h * (q as any)),
      ),
    );
    for (let i = 0; i < 4; i++) quad(o, R[0][i], R[0][(i + 1) % 4], R[1][(i + 1) % 4], R[1][i]);
    if (cap) {
      quad(o, ...(R[0] as [any, any, any]));
      quad(o, ...(R[1] as [any, any, any]));
    }
    put(m, o, 1);
  };

  // 旋轉體：輪廓 [軸向, 半徑]，半徑 0 會收成一點；ax 是軸向
  const spin = (m: number, prof: any, x = 0, y = 0, z = 0, n = 12, ax = 'z') => {
    const o: any[] = [],
      at = (s: number, r: number, k: number) => {
        const a = ((k + 0.5) / n) * PI * 2,
          c = Math.cos(a) * r,
          d = Math.sin(a) * r;
        return ax === 'z' ? V(x + c, y + d, z + s) : ax === 'y' ? V(x + c, y + s, z + d) : V(x + s, y + c, z + d);
      };
    for (let i = 1; i < prof.length; i++)
      for (let k = 0; k < n; k++) {
        const [s0, r0] = prof[i - 1],
          [s1, r1] = prof[i],
          a = at(s0, r0, k),
          b = at(s0, r0, k + 1),
          c = at(s1, r1, k + 1),
          d = at(s1, r1, k);
        if (r0 > 0) o.push(a, b, r1 > 0 ? c : d);
        if (r1 > 0) o.push(a, c, d);
      }
    put(m, o);
  };

  // 斜邊薄板：多邊形四周磨成刃，鰭與散熱片用
  const slab = (m: number, pts: any, t: number, bevel = 0.82) => {
    const P = pts.map((p: any) => V(...(p as [any, any, any]))),
      c = P.reduce((a: any, p: any) => a.add(p), V(0, 0, 0)).divideScalar(P.length),
      o: any = [];
    const n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize();
    for (const s of [-1, 1]) {
      const Q = P.map((p: any) =>
        c
          .clone()
          .lerp(p, bevel)
          .addScaledVector(n, s * t),
      );
      P.forEach((p: any, i: number) => quad(o, p, P[(i + 1) % P.length], Q[(i + 1) % P.length], Q[i]));
      for (let i = 1; i < P.length - 1; i++) o.push(Q[0], Q[i], Q[i + 1]);
    }
    put(m, o, 1);
  };

  /* ── 艦殼與貼在艦殼上的東西 ──
     殼的每一列是 [軸向位置, 半寬, 半高, 切角, 橫移, 上移]。ax='z' 沿艦身，ax='x' 沿左右懸臂。
     面（設計座標）：l 是 -X＝右舷、r 是 +X＝左舷、t 頂、b 底、tl tr bl br 是四個切角。側面的 v 由下往上，頂底由 -X 往 +X。 */
  const E = { l: [1, 0], r: [4, 5], t: [7, 6], b: [2, 3], tl: [0, 7], tr: [5, 6], bl: [1, 2], br: [4, 3] };
  const shell = (rows: any, ax = 'z') => {
    rows = [...rows].sort((a, b) => a[0] - b[0]);
    const row = (s: number) => {
      let i = 1;
      while (i < rows.length - 1 && rows[i][0] < s) i++;
      const a = rows[i - 1],
        b = rows[i],
        t = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0])));
      return [0, 1, 2, 3, 4, 5].map(k => (k ? mix(a[k] || 0, b[k] || 0, t) : s));
    };
    const at = (s: any, a: any, b: any) => (ax === 'z' ? V(a, b, s) : V(s, b, a));
    const ring = (s: number) => {
      const [, w, h, c, x, y] = row(s),
        k = Math.min(w, h) * c;
      return [
        [-w, h - k],
        [-w, k - h],
        [k - w, -h],
        [w - k, -h],
        [w, k - h],
        [w, h - k],
        [w - k, h],
        [k - w, h],
      ].map(([a, b]) => at(s, a + x, b + y));
    };
    const mid = (s: any) => {
      const r = row(s);
      return at(s, r[4], r[5]);
    };
    // 面上的一點，沿法線抬高 up
    const pt = (f: any, s: number, v: number, up = 0) => {
      const e = 0.002,
        S = Math.min(rows.at(-1)[0] - e, Math.max(rows[0][0] + e, s)),
        R = ring(s),
        A = R[(E as any)[f][0]],
        B = R[(E as any)[f][1]],
        p = A.clone().lerp(B, v);
      const R0 = ring(S - e),
        R1 = ring(S + e),
        d = R1[(E as any)[f][0]]
          .clone()
          .lerp(R1[(E as any)[f][1]], v)
          .sub(R0[(E as any)[f][0]].clone().lerp(R0[(E as any)[f][1]], v));
      const n = d.cross(B.clone().sub(A)).normalize();
      if (n.dot(p.clone().sub(mid(s))) < 0) n.negate();
      return p.addScaledVector(n, up);
    };
    const wide = (f: any, s: number) => {
      const R = ring(s);
      return R[(E as any)[f][0]].distanceTo(R[(E as any)[f][1]]);
    };
    const stops = (a: number, b: number) => [
      a,
      ...rows.map((r: any) => r[0]).filter((s: number) => s > a + 0.004 && s < b - 0.004),
      b,
    ];
    // 殼本體，只畫 a 到 b 這一段
    const body = (m: any, a = rows[0][0], b = rows.at(-1)[0], cap = 3) => {
      const o: any = [],
        R = stops(a, b).map(ring);
      for (let i = 1; i < R.length; i++)
        for (let k = 0; k < 8; k++) quad(o, R[i - 1][k], R[i - 1][(k + 1) % 8], R[i][(k + 1) % 8], R[i][k]);
      if (cap & 1) for (let k = 1; k < 7; k++) o.push(R[0][0], R[0][k], R[0][k + 1]);
      if (cap & 2) for (let k = 1; k < 7; k++) o.push(R.at(-1)![0], R.at(-1)![k], R.at(-1)![k + 1]);
      put(m, o, 1);
    };
    // 一塊貼著殼面的裝甲板：厚 t、斜邊 b、兩端可以斜切 sk
    const plate = (
      m: number,
      f: any,
      a: number,
      b: any,
      v0: number,
      v1: number,
      t: any,
      bv = 0.004,
      sk = 0,
      ends = true,
    ) => {
      const S = stops(a, b),
        o: any = [],
        n = S.length - 1,
        B: any = [],
        T: any = [];
      S.forEach((s, i) => {
        const w = Math.max(0.01, wide(f, s)),
          iv = Math.min(bv / w, (v1 - v0) * 0.3),
          is = i === 0 ? bv : i === n ? -bv : 0;
        B.push([pt(f, s, v0, -0.002), pt(f, s + sk, v1, -0.002)]);
        T.push([pt(f, s + is, v0 + iv, t), pt(f, s + is + sk, v1 - iv, t)]);
      });
      for (let i = 0; i < n; i++) {
        quad(o, T[i][0], T[i + 1][0], T[i + 1][1], T[i][1]);
        if (t < 0.0035 || !ends) continue; // 薄片只畫表面
        quad(o, B[i][0], B[i + 1][0], T[i + 1][0], T[i][0]);
        quad(o, B[i][1], B[i + 1][1], T[i + 1][1], T[i][1]);
      }
      if (t >= 0.0035) quad(o, B[0][0], B[0][1], T[0][1], T[0][0]);
      if (t >= 0.0035) quad(o, B[n][0], B[n][1], T[n][1], T[n][0]);
      put(m, o, 1);
    };
    // 不規則地切成大小、厚薄不同的甲板；縫裡露出底下的殼
    const clad = (f: any, a: number, b: number, v0 = 0.03, v1 = 0.97, big = 0.2, thick = 1) => {
      const w = wide(f, (a + b) / 2) * (v1 - v0),
        len = b - a;
      if (len > big * rnd(0.75, 1.25)) {
        const k = mix(a, b, rnd(0.34, 0.66));
        clad(f, a, k - 0.003, v0, v1, big, thick);
        clad(f, k + 0.003, b, v0, v1, big, thick);
        return;
      }
      if (w > big * rnd(0.5, 0.9)) {
        const k = mix(v0, v1, rnd(0.32, 0.68)),
          g = 0.003 / wide(f, (a + b) / 2);
        clad(f, a, b, v0, k - g, big, thick);
        clad(f, a, b, k + g, v1, big, thick);
        return;
      }
      const q = rnd();
      if (q < 0.1) return;
      plate(0, f, a, b, v0, v1, (q < 0.45 ? 0.0045 : q < 0.8 ? 0.008 : 0.0125) * thick, 0.0045);
    };
    // 百葉散熱口
    const vent = (f: any, a: number, b: number, v0: number, v1: number, n: number, up = 0) => {
      plate(1, f, a, b, v0, v1, 0.003 + up, 0.002);
      for (let i = 0; i < n; i++) {
        const s = mix(a, b, (i + 0.5) / n),
          d = ((b - a) / n) * 0.27;
        plate(1, f, s - d, s + d, v0 + 0.05, v1 - 0.05, 0.01 + up, 0.002, 0, false);
      }
    };
    // 一排亮著的小窗，有幾扇是暗的
    const lit = (f: any, a: any, b: any, v: number, n: number, up = 0.004, r = 0.0028) => {
      const o: any = [],
        w = (r * 0.8) / wide(f, (a + b) / 2);
      for (let i = 0; i < n; i++) {
        if (rnd() < 0.28) continue;
        const s = mix(a, b, (i + 0.5) / n);
        quad(o, pt(f, s - r, v - w, up), pt(f, s + r, v - w, up), pt(f, s + r, v + w, up), pt(f, s - r, v + w, up));
      }
      if (o.length) put(3, o);
    };
    // 艙蓋：一圈框加一塊蓋
    const hatch = (f: any, s: number, v: number, r: number, up = 0.012) => {
      const w = r / wide(f, s);
      plate(1, f, s - r, s + r, v - w, v + w, up, r * 0.3);
      plate(0, f, s - r * 0.62, s + r * 0.62, v - w * 0.62, v + w * 0.62, up + 0.004, r * 0.2);
    };
    // 欄杆
    const rail = (f: any, a: any, b: any, v: any, n: number, up = 0.008) => {
      const P = (s: any, h: number) => {
        const p = pt(f, s, v, up + h);
        return [p.x, p.y, p.z];
      };
      for (let i = 0; i < n; i++) {
        const s = mix(a, b, i / (n - 1));
        beam(1, P(s, 0), P(s, 0.016), 0.0011, 0.0011, 1, false);
      }
      beam(1, P(a, 0.016), P(b, 0.016), 0.0012, 0.0012, 1, false);
    };
    return { ring, mid, pt, wide, body, plate, clad, vent, lit, hatch, rail, row };
  };

  /* ── 斷面 ── 兩半共用同一條鋸齒，合起來時接縫剛好密合；分開後各自往內凹成封閉的破口 */
  const RIP = new Map(); // 每個截面一份：輪廓上的點 [邊, 位置, 裂口偏移]，長邊的齒多、短邊少
  const rip = (sh: any) => {
    if (!RIP.has(sh)) {
      const R = sh.ring(SPLIT),
        o: any[] = [];
      let side = 1,
        run = 1;
      for (let e = 0; e < 8; e++) {
        const n = Math.max(1, Math.round(R[e].distanceTo(R[(e + 1) % 8]) / 0.036));
        for (let k = 0; k < n; k++) {
          o.push([e, (k + (k ? rnd(-0.28, 0.28) : 0)) / n, side * rnd(0.01, 0.048)]);
          if (--run < 1) {
            side = -side;
            run = rnd() < 0.35 ? 2 : 1;
          }
        }
      }
      RIP.set(sh, o);
    }
    return RIP.get(sh);
  };
  const tear = (sh: any, dir: number) => {
    // dir=1 是前半（往艦首凹），-1 是後半
    const z = SPLIT,
      a: any[] = [],
      b: any = [],
      pts = rip(sh),
      RIM = pts.length,
      teeth = pts.map((p: any) => p[2]);
    // 截面輪廓上的第 i 點，往中心縮 k 倍後落在 s 平面
    const rim = (i: any, q: number, k = 1, s = q) => {
      const R = sh.ring(q),
        [e, t] = pts[i],
        p = R[e]
          .clone()
          .lerp(R[(e + 1) % 8], t)
          .lerp(sh.mid(q), 1 - k);
      p.z = s;
      return p;
    };
    const all = (f: any) => Array.from({ length: RIM }, (_, i) => f(i));
    const out = all((i: any) => rim(i, z + dir * GAP)),
      lip = all((i: any) => rim(i, z + teeth[i])),
      wall = all((i: any) => rim(i, z, rnd(0.86, 0.95), z + teeth[i] * 0.5 + dir * rnd(0.034, 0.07)));
    const c = sh.mid(z);
    c.z = z + dir * 0.095;
    for (let i = 0; i < RIM; i++) {
      const j = (i + 1) % RIM;
      quad(a, out[i], out[j], lip[j], lip[i]);
      quad(b, lip[i], lip[j], wall[j], wall[i]);
      a.push(wall[i], wall[j], c);
    }
    put(0, a);
    put(1, b); // 只有撕開的邊緣露出底鋼，裡面是暗的
    // 斷掉的甲板層與管線，長短不一
    const [, w, h, , x, y] = sh.row(z),
      deep = z + dir * 0.1;
    for (const k of h > w ? [-0.5, -0.05, 0.42] : [-0.38, 0.3]) {
      const Y = y + h * k,
        W = w * 0.8,
        N = h > w ? 3 : 5,
        top: any[] = [],
        o: any = [],
        e = 0.0045;
      for (let i = 0; i <= N; i++) top.push(z + dir * rnd(-0.018, 0.046));
      for (let i = 0; i < N; i++) {
        const x0 = x + mix(-W, W, i / N),
          x1 = x + mix(-W, W, (i + 1) / N);
        for (const s of [-e, e])
          quad(o, V(x0, Y + s, deep), V(x1, Y + s, deep), V(x1, Y + s, top[i + 1]), V(x0, Y + s, top[i]));
        quad(o, V(x0, Y - e, top[i]), V(x1, Y - e, top[i + 1]), V(x1, Y + e, top[i + 1]), V(x0, Y + e, top[i]));
      }
      put(1, o);
    }
    {
      const X = x + rnd(-0.6, 0.6) * w,
        Y = y + rnd(-0.7, 0.7) * h;
      beam(
        1,
        [X, Y, deep],
        [X + rnd(-0.014, 0.014), Y + rnd(-0.014, 0.014), z + dir * rnd(-0.018, 0.022)],
        rnd(0.003, 0.006),
        rnd(0.003, 0.005),
        0.8,
      );
    }
  };
  // 斷口兩側的接合環：平常看起來是兩段艦體的對接框
  const collar = (sh: any, dir: number, faces: string[]) => {
    for (const f of faces) {
      const a = SPLIT + dir * (GAP + 0.002),
        b = SPLIT + dir * (GAP + 0.016);
      sh.plate(1, f, Math.min(a, b), Math.max(a, b), 0, 1, 0.011, 0.003);
    }
  };

  /* ── 三個大量體 ── */
  const deck = shell([
    // 上層甲板
    [0.765, 0.04, 0.012, 0.5, 0.01, 0.12],
    [0.66, 0.098, 0.036, 0.5, 0.006, 0.133],
    [0.4, 0.16, 0.062, 0.5, 0, 0.152],
    [0.22, 0.176, 0.072, 0.5, 0, 0.158],
    [-0.32, 0.2, 0.094, 0.5, 0, 0.168],
    [-0.6, 0.172, 0.092, 0.5, 0, 0.165],
    [-0.72, 0.135, 0.074, 0.5, 0, 0.155],
  ]);
  const keel = shell([
    // 刀形龍骨
    [1.1, 0.007, 0.02, 0.5, 0, -0.195],
    [0.98, 0.026, 0.056, 0.5, 0, -0.208],
    [0.72, 0.046, 0.092, 0.5, 0, -0.236],
    [0.4, 0.062, 0.122, 0.5, 0, -0.262],
    [-0.26, 0.082, 0.15, 0.5, 0, -0.282],
    [-0.52, 0.07, 0.118, 0.5, 0, -0.245],
    [-0.72, 0.05, 0.066, 0.5, 0, -0.185],
  ]);
  const waist = shell([
    // 後段把上下兩層接在一起的機艙
    [-0.2, 0.088, 0.1, 0.45, 0, -0.04],
    [-0.3, 0.128, 0.125, 0.45, 0, -0.03],
    [-0.62, 0.134, 0.13, 0.45, 0, -0.028],
    [-0.74, 0.108, 0.11, 0.45, 0, -0.015],
  ]);

  /* ───── 0 前半艦體 ───── */
  on(0);
  deck.body(0, SPLIT + GAP, 0.765, 2);
  tear(deck, 1);
  collar(deck, 1, ['l', 'r', 'tl', 'tr', 't']);
  keel.body(0, SPLIT + GAP, 1.1, 2);
  tear(keel, 1);
  collar(keel, 1, ['l', 'r']);
  // 頂甲板：中線留一條裸金屬溝，兩側是大塊甲板
  deck.plate(1, 't', 0.47, 0.7, 0.4, 0.6, 0.003, 0.002);
  deck.clad('t', 0.455, 0.735, 0.03, 0.36, 0.16);
  deck.clad('t', 0.455, 0.735, 0.64, 0.97, 0.16);
  deck.clad('t', 0.118, 0.225, 0.03, 0.97, 0.16);
  for (const f of ['tl', 'tr']) {
    deck.clad(f, 0.118, 0.655, 0.04, 0.96, 0.28, 1.2);
    deck.clad(f, 0.665, 0.755, 0.06, 0.94, 0.2);
  }
  // 側面：上緣厚甲、下緣一條裸金屬帶配小窗
  for (const f of ['l', 'r']) {
    deck.plate(1, f, 0.118, 0.6, 0.04, 0.34, 0.003, 0.002);
    deck.lit(f, 0.13, 0.36, 0.19, 14, 0.0045);
    deck.clad(f, 0.118, 0.655, 0.42, 0.97, 0.22, 1.3);
  }
  deck.clad('bl', 0.1, 0.64, 0.05, 0.95, 0.36);
  deck.clad('br', 0.1, 0.64, 0.05, 0.95, 0.36);
  deck.plate(1, 'b', 0.11, 0.62, 0.3, 0.7, 0.006, 0.004);
  deck.clad('b', 0.11, 0.62, 0.02, 0.27, 0.34);
  deck.clad('b', 0.11, 0.62, 0.73, 0.98, 0.34);
  // 艦首眉甲：兩片往前壓的厚楔板，不等長
  slab(
    0,
    [
      [-0.12, 0.15, 0.5],
      [-0.03, 0.196, 0.52],
      [-0.012, 0.14, 0.84],
      [-0.06, 0.112, 0.8],
    ],
    0.013,
  );
  slab(
    0,
    [
      [0.12, 0.15, 0.54],
      [0.034, 0.194, 0.54],
      [0.026, 0.138, 0.77],
      [0.07, 0.112, 0.75],
    ],
    0.013,
  );
  // 識別帶（黃）：甲板肩部一條、龍骨艦首一條
  for (const f of ['tl', 'tr']) deck.plate(4, f, 0.236, 0.262, 0.0, 1, 0.0155, 0.002);
  for (const f of ['l', 'r', 'bl', 'br', 'b']) keel.plate(4, f, 0.78, 0.806, 0.0, 1, 0.0105, 0.002);
  // 側裙：左舷整片蓋住主砲上緣，右舷只有短短一片，露出框架
  slab(
    0,
    [
      [0.182, 0.15, 0.12],
      [0.176, 0.142, 0.5],
      [0.15, 0.034, 0.42],
      [0.158, 0.02, 0.14],
    ],
    0.01,
    0.86,
  );
  slab(
    1,
    [
      [0.171, 0.118, 0.16],
      [0.168, 0.112, 0.43],
      [0.146, 0.046, 0.38],
      [0.15, 0.04, 0.18],
    ],
    0.016,
    0.8,
  );
  slab(
    0,
    [
      [-0.17, 0.146, 0.44],
      [-0.128, 0.136, 0.63],
      [-0.118, 0.072, 0.58],
      [-0.15, 0.058, 0.47],
    ],
    0.009,
    0.86,
  );
  // 砲塔甲的座圈
  const [ta, tb] = FLAG.turrets.map(turn);
  spin(
    0,
    [
      [-0.03, 0.102],
      [-0.012, 0.1],
      [-0.006, 0.09],
      [-0.006, 0],
    ],
    ...ta,
    14,
    'y' as any,
  );
  spin(
    1,
    [
      [-0.008, 0.082],
      [-0.001, 0.08],
      [-0.001, 0.066],
    ],
    ...ta,
    14,
    'y' as any,
  );
  // 頂甲板小物：艙蓋、欄杆、散熱口、測距桅
  deck.hatch('t', 0.165, 0.22, 0.017);
  deck.vent('t', 0.52, 0.64, 0.44, 0.56, 7, 0.003);
  deck.rail('tl', 0.285, 0.42, 0.62, 6, 0.014);
  beam(1, [0.055, 0.18, 0.575], [0.055, 0.232, 0.565], 0.0035, 0.0035, 0.5);
  beam(1, [0.04, 0.222, 0.566], [0.07, 0.222, 0.566], 0.0018, 0.0018, 1, false);
  // 龍骨：側面大甲板、裸金屬刃口、底部脊條
  for (const f of ['l', 'r']) {
    keel.clad(f, 0.118, 0.31, 0.36, 0.97, 0.22, 1.1);
    keel.clad(f, 0.64, 0.77, 0.08, 0.97, 0.2, 1.1);
    keel.clad(f, 0.815, 0.985, 0.1, 0.93, 0.2);
    keel.plate(1, f, 0.118, 0.62, 0.04, 0.3, 0.003, 0.002);
    keel.lit(f, 0.16, 0.4, 0.17, 12, 0.0045);
    keel.vent(f, 0.5, 0.6, 0.06, 0.28, 6, 0.002);
    for (const [a, b] of [
      [0.128, 0.152],
      [0.262, 0.28],
      [0.415, 0.47],
    ])
      keel.plate(0, f, a, b, 0.02, 0.33, 0.0095, 0.004);
  }
  // 斜切的腰帶裝甲：左舷一整片，右舷留一個露出桁架的維修口
  const belt = (m: number, sh: any, f: string, P: any, up: number, t: number, k = 0.9) =>
    slab(
      m,
      P.map(([s, v]: any) => {
        const p = sh.pt(f, s, v, up);
        return [p.x, p.y, p.z];
      }),
      t,
      k,
    );
  belt(
    0,
    keel,
    'r',
    [
      [0.3, 0.34],
      [0.335, 0.99],
      [0.66, 0.96],
      [0.605, 0.36],
    ],
    0.004,
    0.013,
  );
  belt(
    0,
    keel,
    'l',
    [
      [0.3, 0.34],
      [0.335, 0.99],
      [0.45, 0.98],
      [0.42, 0.35],
    ],
    0.004,
    0.013,
    0.86,
  );
  keel.plate(1, 'l', 0.45, 0.625, 0.4, 0.95, 0.003, 0.002);
  for (const [a, b] of [
    [0.455, 0.505],
    [0.505, 0.56],
    [0.56, 0.615],
  ]) {
    const P = (s: number, v: number) => {
      const p = keel.pt('l', s, v, 0.009);
      return [p.x, p.y, p.z];
    };
    beam(0, P(a, 0.42), P(b, 0.93), 0.0045, 0.0045, 1, false);
    beam(0, P(b, 0.42), P(b, 0.93), 0.0045, 0.0045, 1, false);
  }
  for (const f of ['bl', 'br']) keel.clad(f, 0.1, 0.77, 0.04, 0.96, 0.34, 1.1);
  slab(
    1,
    [
      [0, -0.158, 1.02],
      [0, -0.17, 1.125],
      [0, -0.222, 1.112],
      [0, -0.33, 0.84],
      [0, -0.3, 0.82],
    ],
    0.0085,
    0.8,
  ); // 衝角刃
  slab(
    0,
    [
      [0, -0.35, 0.62],
      [0, -0.4, 0.16],
      [0, -0.462, 0.13],
      [0, -0.452, 0.3],
      [0, -0.39, 0.56],
    ],
    0.014,
    0.84,
  ); // 腹鰭
  keel.plate(1, 't', 0.12, 0.92, 0.22, 0.78, 0.005, 0.003);
  // 肋骨框架：從甲板兩側彎下來夾住主砲，再接到龍骨
  const rib = (z: number, w = 0.01, lean = 0.03) => {
    for (const s of [-1, 1]) {
      const a = deck.row(z + lean),
        x = a[1] * 0.78,
        y = a[5] - a[2] * 0.7;
      beam(1, [s * x, y, z + lean], [s * 0.108, -0.004, z], w * 0.7, w * 1.5, 1, false);
      beam(
        1,
        [s * 0.108, 0.006, z],
        [s * 0.042, keel.row(z)[5] + keel.row(z)[2] - 0.012, z - lean],
        w * 0.7,
        w * 1.5,
        1,
        false,
      );
      beam(0, [s * 0.108, 0.026, z], [s * 0.108, -0.026, z], w * 1.2, w * 1.9);
      beam(1, [s * 0.106, 0, z], [s * 0.055, 0, z], w * 0.5, w * 0.8, 1, false);
    }
  };
  rib(0.6, 0.009);
  rib(0.42, 0.01);
  rib(0.235, 0.011);
  // 縱樑把肋骨串起來；右舷多兩根斜撐
  for (const s of [-1, 1]) beam(1, [s * 0.11, -0.012, 0.19], [s * 0.108, -0.012, 0.635], 0.0045, 0.0065);
  beam(1, [-0.106, -0.01, 0.42], [-0.128, 0.1, 0.29], 0.005, 0.005);
  beam(1, [-0.106, -0.01, 0.6], [-0.12, 0.1, 0.47], 0.005, 0.005);
  // 龍骨艦首的鰓狀感測片與天線
  for (let i = 0; i < 4; i++)
    for (const f of ['l', 'r'])
      keel.plate(1, f, 0.835 + i * 0.026, 0.848 + i * 0.026, 0.3, 0.8 - i * 0.06, 0.013, 0.003, -0.012, false);
  for (const [x, y, l] of [
    [0.014, -0.176, 0.13],
    [-0.012, -0.19, 0.09],
  ])
    beam(1, [x, y, 1.02], [x * 1.4, y + 0.004, 1.06 + l], 0.0028, 0.0028, 0.3, false);

  /* ───── 1 後半艦體 ───── */
  on(1);
  deck.body(0, -0.72, SPLIT - GAP, 1);
  tear(deck, -1);
  collar(deck, -1, ['l', 'r', 'tl', 'tr', 't']);
  keel.body(0, -0.72, SPLIT - GAP, 1);
  tear(keel, -1);
  collar(keel, -1, ['l', 'r']);
  waist.body(0);
  for (const f of ['tl', 'tr']) {
    deck.clad(f, -0.6, -0.018, 0.04, 0.96, 0.28, 1.2);
    deck.clad(f, -0.715, -0.61, 0.06, 0.94, 0.2);
  }
  for (const f of ['l', 'r']) {
    deck.plate(1, f, -0.59, -0.018, 0.04, 0.32, 0.003, 0.002);
    deck.lit(f, -0.57, -0.27, 0.18, 14, 0.0045);
    waist.clad(f, -0.6, -0.31, 0.05, 0.4, 0.2, 1.4);
    waist.vent(f, -0.57, -0.34, 0.72, 0.94, 7);
    for (const [v, r, b] of [
      [0.47, 0.008, -0.215],
      [0.55, 0.0055, -0.26],
      [0.62, 0.0055, -0.215],
    ]) {
      const p = waist.pt(f, -0.61, v, 0.006),
        q = waist.pt(f, -0.31, v, 0.006),
        e = waist.pt(f, b, v, 0.004);
      beam(1, [p.x, p.y, -0.72], [q.x, q.y, -0.31], r, r, 1, false);
      beam(1, [q.x, q.y, -0.31], [e.x, e.y, b], r, r, 1, false);
    } // 冷卻管
    keel.clad(f, -0.12, -0.018, 0.36, 0.97, 0.2, 1.1);
    keel.clad(f, -0.5, -0.4, 0.36, 0.97, 0.2, 1.1);
    belt(
      0,
      keel,
      f,
      f === 'r'
        ? [
            [-0.395, 0.36],
            [-0.355, 1.0],
            [-0.13, 0.99],
            [-0.17, 0.35],
          ]
        : [
            [-0.3, 0.36],
            [-0.26, 1.0],
            [-0.13, 0.99],
            [-0.17, 0.35],
          ],
      0.004,
      0.014,
    );
    if (f === 'l') keel.vent(f, -0.392, -0.3, 0.42, 0.92, 5, 0.002);
    keel.clad(f, -0.71, -0.53, 0.06, 0.94, 0.2);
    keel.plate(1, f, -0.5, -0.018, 0.04, 0.3, 0.003, 0.002);
    keel.lit(f, -0.3, -0.07, 0.17, 12, 0.0045);
    for (const [a, b] of [
      [-0.056, -0.032],
      [-0.335, -0.312],
      [-0.475, -0.405],
    ])
      keel.plate(0, f, a, b, 0.02, 0.33, 0.0095, 0.004);
  }
  deck.clad('l', -0.13, -0.018, 0.4, 0.97, 0.17, 1.3);
  deck.clad('l', -0.71, -0.5, 0.4, 0.97, 0.22, 1.3);
  deck.clad('r', -0.71, -0.3, 0.4, 0.97, 0.2, 1.3);
  deck.clad('t', -0.715, -0.6, 0.03, 0.97, 0.16);
  deck.clad('t', -0.6, -0.01, 0.02, 0.2, 0.2);
  deck.clad('t', -0.6, -0.01, 0.8, 0.98, 0.2);
  deck.clad('br', -0.68, -0.42, 0.05, 0.95, 0.4);
  deck.clad('bl', -0.3, -0.02, 0.05, 0.95, 0.4);
  for (const f of ['bl', 'br']) {
    keel.clad(f, -0.7, -0.005, 0.04, 0.96, 0.34, 1.1);
    waist.clad(f, -0.6, -0.31, 0.05, 0.95, 0.3, 1.2);
  }
  keel.plate(1, 't', -0.19, -0.01, 0.22, 0.78, 0.005, 0.003);
  slab(
    0,
    [
      [0, -0.408, -0.02],
      [0, -0.33, -0.5],
      [0, -0.395, -0.6],
      [0, -0.505, -0.36],
      [0, -0.482, -0.1],
    ],
    0.015,
    0.84,
  ); // 後腹鰭
  slab(
    1,
    [
      [0, -0.455, -0.18],
      [0, -0.425, -0.45],
      [0, -0.452, -0.5],
      [0, -0.52, -0.37],
      [0, -0.498, -0.2],
    ],
    0.008,
    0.8,
  );
  for (const f of ['l', 'r', 'bl', 'br']) keel.plate(4, f, -0.56, -0.534, 0, 1, 0.0105, 0.002); // 識別帶
  rib(-0.07, 0.012, 0.02);
  for (const s of [-1, 1]) beam(1, [s * 0.112, -0.012, -0.05], [s * 0.11, -0.012, -0.3], 0.0055, 0.0075);

  // 主堡：頂甲板上的階梯狀上層建築
  const fort = shell([
    [-0.02, 0.06, 0.016, 0.5, 0.01, 0.252],
    [-0.1, 0.104, 0.04, 0.5, 0.008, 0.268],
    [-0.46, 0.116, 0.05, 0.5, 0.006, 0.276],
    [-0.62, 0.078, 0.032, 0.5, 0.004, 0.262],
  ]);
  fort.body(0);
  fort.clad('t', -0.24, -0.11, 0.04, 0.96, 0.13);
  fort.clad('t', -0.6, -0.47, 0.06, 0.94, 0.14);
  for (const f of ['l', 'r', 'tl', 'tr']) fort.clad(f, -0.6, -0.11, 0.05, 0.95, 0.24, 1.1);
  fort.vent('t', -0.095, -0.035, 0.22, 0.78, 5);
  // 艦橋塔：略偏左舷，像一片直立的刃，頂著一個前伸的艦橋
  const bx = 0.052,
    bz = -0.345;
  T(
    0,
    [
      [0.3, 0.052, 0.128, 0.5, 0, 0.01],
      [0.375, 0.039, 0.1, 0.5, 0, 0],
      [0.455, 0.029, 0.072, 0.5, 0, -0.012],
      [0.52, 0.022, 0.05, 0.5, 0, -0.024],
    ],
    bx,
    0,
    bz,
  );
  T(
    1,
    [
      [0.31, 0.059, 0.034, 0.4],
      [0.4, 0.043, 0.028, 0.4],
      [0.47, 0.033, 0.022, 0.4],
    ],
    bx,
    0,
    bz - 0.03,
  );
  T(
    0,
    [
      [0.31, 0.017, 0.07, 0.4],
      [0.365, 0.013, 0.052, 0.4],
      [0.385, 0.006, 0.03, 0.4],
    ],
    bx - 0.058,
    0,
    bz + 0.012,
  ); // 副塔
  const nest = shell([
    [bz - 0.075, 0.03, 0.012, 0.5, bx, 0.492],
    [bz - 0.035, 0.058, 0.022, 0.5, bx, 0.494],
    [bz + 0.055, 0.066, 0.024, 0.5, bx, 0.492],
    [bz + 0.098, 0.046, 0.013, 0.5, bx, 0.484],
  ]);
  nest.body(0);
  nest.clad('t', bz - 0.032, bz + 0.052, 0.06, 0.94, 0.1, 0.8);
  nest.plate(1, 'b', bz - 0.03, bz + 0.05, 0.1, 0.9, 0.006, 0.004);
  // 艦橋窗：正面與兩側一條連續的窗帶，用金屬框切開
  for (let i = 0; i < 7; i++) {
    const x = bx + (i - 3) * 0.0118;
    put(3, [
      V(x - 0.0044, 0.4835, bz + 0.099),
      V(x + 0.0044, 0.4835, bz + 0.099),
      V(x + 0.0044, 0.4895, bz + 0.099),
      V(x - 0.0044, 0.4835, bz + 0.099),
      V(x + 0.0044, 0.4895, bz + 0.099),
      V(x - 0.0044, 0.4895, bz + 0.099),
    ]);
  }
  for (const f of ['l', 'r']) {
    nest.plate(1, f, bz - 0.028, bz + 0.092, 0.2, 0.84, 0.002, 0.001);
    nest.lit(f, bz - 0.022, bz + 0.088, 0.52, 10, 0.0032, 0.0036);
  }
  beam(1, [bx - 0.064, 0.503, bz + 0.03], [bx + 0.064, 0.503, bz + 0.03], 0.004, 0.004);
  // 塔頂：桅杆、橫桁、測距儀
  beam(1, [bx, 0.51, bz - 0.03], [bx - 0.002, 0.64, bz - 0.05], 0.0058, 0.0058, 0.35);
  beam(1, [bx - 0.044, 0.574, bz - 0.04], [bx + 0.04, 0.574, bz - 0.04], 0.0026, 0.0026, 1);
  beam(1, [bx - 0.03, 0.6, bz - 0.044], [bx + 0.026, 0.6, bz - 0.044], 0.0018, 0.0018, 1, false);
  beam(1, [bx + 0.034, 0.512, bz], [bx + 0.036, 0.585, bz - 0.006], 0.0028, 0.0028, 0.4, false);
  T(
    1,
    [
      [0.514, 0.014, 0.014],
      [0.53, 0.016, 0.016],
      [0.536, 0.009, 0.009],
    ],
    bx - 0.03,
    0,
    bz + 0.02,
  );
  beam(0, [bx - 0.058, 0.526, bz + 0.022], [bx - 0.002, 0.526, bz + 0.022], 0.0058, 0.0052);
  for (const z of [-0.44, -0.485])
    beam(1, [bx - 0.006, 0.335, z], [bx - 0.012, 0.4 - (z + 0.44) * -0.3, z - 0.03], 0.0125, 0.0125, 0.8); // 煙道
  // 塔身小窗
  for (const [y, n] of [
    [0.405, 4],
    [0.44, 3],
  ])
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++)
        if (rnd() > 0.2) {
          const x = bx + s * (mix(0.039, 0.029, (y - 0.375) / 0.08) + 0.0012),
            z = bz + (i - n / 2) * 0.017;
          put(3, [
            V(x, y, z),
            V(x, y, z + 0.006),
            V(x, y + 0.005, z + 0.006),
            V(x, y, z),
            V(x, y + 0.005, z + 0.006),
            V(x, y + 0.005, z),
          ]);
        }
  fort.hatch('t', -0.175, 0.13, 0.013, 0.013);
  fort.rail('tr', -0.45, -0.12, 0.9, 6, 0.01);
  deck.hatch('t', -0.665, 0.3, 0.017, 0.013);

  // 左舷懸臂：砲塔乙的平台，下面有斜撐
  const wing = shell(
    [
      [0.15, 0.162, 0.056, 0.6, -0.166, 0.122],
      [0.27, 0.15, 0.044, 0.6, -0.138, 0.124],
      [0.4, 0.118, 0.036, 0.6, -0.13, 0.126],
      [0.478, 0.062, 0.016, 0.6, -0.128, 0.126],
    ],
    'x',
  );
  wing.body(0);
  for (const f of ['l', 'r', 'tl', 'tr']) wing.clad(f, 0.205, 0.395, 0.05, 0.95, 0.2, 1.1);
  wing.clad('b', 0.2, 0.395, 0.04, 0.96, 0.3);
  wing.plate(4, 'tr', 0.408, 0.432, 0, 1, 0.009, 0.002);
  wing.plate(4, 'tl', 0.408, 0.432, 0, 1, 0.009, 0.002);
  wing.plate(4, 't', 0.408, 0.432, 0, 1, 0.009, 0.002);
  spin(
    0,
    [
      [-0.03, 0.098],
      [-0.012, 0.096],
      [-0.006, 0.087],
      [-0.006, 0],
    ],
    ...tb,
    14,
    'y' as any,
  );
  spin(
    1,
    [
      [-0.008, 0.08],
      [-0.001, 0.078],
      [-0.001, 0.064],
    ],
    ...tb,
    14,
    'y' as any,
  );
  for (const z of [-0.05, -0.21]) beam(1, [0.35, 0.092, z], [0.118, -0.04, z - 0.11], 0.009, 0.013);
  spin(
    1,
    [
      [-0.05, 0],
      [-0.044, 0.02],
      [-0.012, 0.03],
      [0.01, 0.03],
    ],
    0.375,
    0.08,
    -0.13,
    10,
    'y',
  );
  beam(1, [0.375, 0.046, -0.125], [0.375, 0.04, -0.05], 0.004, 0.004); // 腹面近防砲

  // 右舷：護盾產生器的懸臂根部，加一座機庫門
  const arm = shell(
    [
      [-0.275, 0.052, 0.034, 0.5, -0.36, 0.226],
      [-0.15, 0.11, 0.06, 0.5, -0.36, 0.16],
    ],
    'x',
  );
  arm.body(0);
  for (const f of ['l', 'r', 't', 'b']) arm.clad(f, -0.265, -0.2, 0.06, 0.94, 0.12);
  deck.plate(1, 'l', -0.265, -0.145, 0.36, 0.98, 0.012, 0.006);
  deck.plate(3, 'l', -0.25, -0.16, 0.5, 0.56, 0.0135, 0.001);

  /* ───── 2、3 砲塔 ───── 重心在樞軸上，屋頂前低後高，雙管 */
  const turret = ([x, y, z]: any, long: number) => {
    spin(
      1,
      [
        [0, 0.066],
        [0.012, 0.064],
        [0.016, 0.056],
      ],
      x,
      y,
      z,
      12,
      'y',
    );
    const h = shell([
      [z - 0.092, 0.04, 0.018, 0.5, x, y + 0.04],
      [z - 0.07, 0.058, 0.027, 0.5, x, y + 0.04],
      [z + 0.01, 0.064, 0.029, 0.5, x, y + 0.042],
      [z + 0.062, 0.05, 0.017, 0.5, x, y + 0.033],
    ]);
    h.body(0);
    for (const f of ['l', 'r']) h.clad(f, z - 0.068, z + 0.055, 0.08, 0.92, 0.14);
    h.clad('t', z - 0.068, z + 0.008, 0.05, 0.95, 0.09);
    h.plate(0, 't', z + 0.014, z + 0.058, 0.06, 0.94, 0.009, 0.004);
    h.hatch('t', z - 0.034, 0.28, 0.01, 0.011);
    beam(1, [x - 0.08, y + 0.052, z - 0.04], [x + 0.08, y + 0.052, z - 0.04], 0.0065, 0.0055); // 橫貫的測距儀
    for (const s of [-1, 1]) {
      beam(0, [x + s * 0.078, y + 0.052, z - 0.052], [x + s * 0.078, y + 0.052, z - 0.022], 0.0075, 0.0085);
      {
        const o: any = [],
          X = x + s * 0.078,
          Z = z - 0.0215;
        quad(
          o,
          V(X - 0.004, y + 0.0485, Z),
          V(X + 0.004, y + 0.0485, Z),
          V(X + 0.004, y + 0.0555, Z),
          V(X - 0.004, y + 0.0555, Z),
        );
        put(3, o);
      }
      const bX = x + s * 0.024,
        bY = y + 0.036;
      spin(
        0,
        [
          [0.04, 0.0185],
          [0.082, 0.0165],
          [0.09, 0.0125],
        ],
        bX,
        bY,
        z,
        6,
      ); // 砲盾套
      spin(
        1,
        [
          [0.08, 0.0105],
          [0.15, 0.0085],
          [long - 0.036, 0.0064],
          [long - 0.034, 0.01],
          [long, 0.0092],
          [long, 0.005],
        ],
        bX,
        bY,
        z,
        6,
      );
      spin(
        3,
        [
          [long - 0.001, 0.005],
          [long - 0.008, 0],
        ],
        bX,
        bY,
        z,
        6,
      );
    }
    T(
      1,
      [
        [y + 0.024, 0.03, 0.014, 0.4],
        [y + 0.056, 0.024, 0.01, 0.4],
      ],
      x,
      0,
      z - 0.096,
    ); // 尾部配重
  };
  on(2);
  turret(ta as any, 0.255);
  on(3);
  turret(tb as any, 0.235);

  /* ───── 4 護盾產生器 ───── 陀螺儀：兩圈互相垂直的環夾著多面體核心，從哪個方向看都是圓的 */
  on(4);
  const [gx, gy, gz] = [-0.42, 0.235, -0.36];
  const hoop = (R: number, t: number, w: number, ax: any, n = 24) =>
    spin(
      1,
      [
        [-w, R - t],
        [-w * 0.8, R + t],
        [w * 0.8, R + t],
        [w, R - t],
        [-w, R - t],
      ],
      gx,
      gy,
      gz,
      n,
      ax,
    );
  hoop(0.15, 0.0085, 0.0105, 'z', 18);
  hoop(0.12, 0.006, 0.008, 'x', 14);
  spin(
    0,
    [
      [-0.052, 0.024],
      [-0.034, 0.046],
      [0.034, 0.046],
      [0.052, 0.024],
    ],
    gx,
    gy,
    gz,
    8,
    'y',
  );
  spin(
    1,
    [
      [-0.066, 0],
      [-0.064, 0.02],
      [-0.05, 0.026],
    ],
    gx,
    gy,
    gz,
    8,
    'y',
  );
  spin(
    1,
    [
      [0.05, 0.026],
      [0.064, 0.02],
      [0.066, 0],
    ],
    gx,
    gy,
    gz,
    8,
    'y',
  );
  for (const y of [-0.017, 0.017])
    spin(
      3,
      [
        [y - 0.003, 0.0468],
        [y + 0.003, 0.0468],
      ],
      gx,
      gy,
      gz,
      8,
      'y',
    );
  for (let i = 0; i < 6; i++) {
    // 外環上的發射塊
    const a = ((i + 0.5) / 6) * PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      at = (r: number) => [gx + c * r, gy + s * r, gz];
    beam(0, at(0.134), at(0.176), 0.015, 0.02, 0.72);
    {
      const [X, Y] = at(0.1765),
        o: any = [];
      quad(
        o,
        V(X + s * 0.006, Y - c * 0.006, gz - 0.01),
        V(X - s * 0.006, Y + c * 0.006, gz - 0.01),
        V(X - s * 0.006, Y + c * 0.006, gz + 0.01),
        V(X + s * 0.006, Y - c * 0.006, gz + 0.01),
      );
      put(3, o);
    }
    if (i !== 2 && i !== 3) beam(1, at(0.112), at(0.14), 0.005, 0.006, 1, false);
  }
  for (const s of [-1, 1]) beam(1, [gx, gy + s * 0.055, gz], [gx, gy + s * 0.148, gz], 0.007, 0.007, 0.7);
  // 叉形支架接到艦身
  beam(0, [-0.262, gy, gz], [-0.3, gy, gz], 0.032, 0.046, 0.8);
  beam(1, [-0.25, gy + 0.02, gz - 0.034], [gx + 0.1, gy + 0.1, gz - 0.012], 0.008, 0.009);
  beam(1, [-0.25, gy - 0.02, gz - 0.034], [gx + 0.1, gy - 0.1, gz - 0.012], 0.008, 0.009);

  /* ───── 5 引擎組 ───── */
  on(5);
  const pack = shell([
    [-0.7, 0.128, 0.15, 0.5, 0, 0.02],
    [-0.775, 0.182, 0.206, 0.5, 0, 0.012],
    [-0.895, 0.172, 0.196, 0.5, 0, 0.01],
    [-0.96, 0.12, 0.15, 0.5, 0, 0.01],
  ]);
  pack.body(0);
  for (const f of ['l', 'r', 't', 'b', 'tl', 'tr', 'bl', 'br']) pack.clad(f, -0.89, -0.78, 0.05, 0.95, 0.24, 1.4);
  for (const f of ['l', 'r']) pack.vent(f, -0.77, -0.712, 0.15, 0.85, 4);
  FLAG.engines.map(turn).forEach(([x, y, z], i) => {
    const k = i === 2 ? 1.12 : 1,
      r = 0.078 * k;
    spin(
      0,
      [
        [-0.03, r * 0.8],
        [0.03, r * 1.08],
        [0.075, r * 1.04],
        [0.15, r * 0.82],
      ].map(([s, q]) => [s + 0.06, q]),
      x,
      y,
      z,
      12,
    ); // 外罩
    spin(
      1,
      [
        [0.04, r * 0.82],
        [0, r * 1.0],
        [0.004, r * 0.9],
        [0.046, r * 0.7],
      ],
      x,
      y,
      z,
      12,
    ); // 噴口，內壁往裡收
    spin(
      2,
      [
        [0.046, r * 0.7],
        [0.05, 0],
      ],
      x,
      y,
      z,
      12,
    );
    spin(
      1,
      [
        [0.018, 0],
        [0.05, r * 0.2],
      ],
      x,
      y,
      z,
      6,
    ); // 中央錐
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * PI * 2 + 0.3,
        c = Math.cos(a),
        s = Math.sin(a);
      beam(
        1,
        [x + c * r * 1.05, y + s * r * 1.05, z + 0.01],
        [x + c * r * 1.1, y + s * r * 1.1, z + 0.11],
        0.0055,
        0.0055,
        1,
        false,
      );
    } // 致動桿
  });
  // 四片散熱鰭，長短不一；前緣一根主樑
  for (const [s, y0, y1, X, Y, z1] of [
    [1, 0.08, 0.165, 0.4, 0.275, -1.02],
    [-1, 0.08, 0.165, 0.3, 0.33, -1.0],
    [1, -0.06, -0.14, 0.285, -0.3, -1.01],
    [-1, -0.06, -0.14, 0.365, -0.255, -1.03],
  ]) {
    slab(
      0,
      [
        [s * 0.165, y0, -0.78],
        [s * 0.15, y1, -0.88],
        [s * (X - 0.03), Y, z1 - 0.01],
        [s * X, Y - Math.sign(y0) * 0.03, z1 + 0.05],
        [s * (X - 0.07), mix(y0, Y, 0.55), -0.875],
      ],
      0.01,
      0.84,
    );
    beam(
      1,
      [s * 0.158, mix(y0, y1, 0.3), -0.8],
      [s * mix(0.16, X, 0.62), mix(y0, Y, 0.6), -0.925],
      0.0075,
      0.016,
      0.45,
    ); // 主樑
  }

  /* ───── 6 主砲核心 ───── 砲尾反應爐 → 加速環 → 砲口 */
  on(6);
  spin(
    1,
    [
      [-0.25, 0.05],
      [-0.235, 0.074],
      [-0.2, 0.078],
      [-0.196, 0.06],
      [0.02, 0.06],
    ],
    0,
    0,
    0,
    12,
  );
  spin(
    0,
    [
      [-0.186, 0.064],
      [-0.18, 0.088],
      [-0.13, 0.092],
      [-0.124, 0.066],
    ],
    0,
    0,
    0,
    12,
  );
  spin(
    0,
    [
      [-0.05, 0.066],
      [-0.044, 0.088],
      [-0.004, 0.082],
      [0.004, 0.056],
    ],
    0,
    0,
    0,
    12,
  );
  spin(
    3,
    [
      [-0.11, 0.0665],
      [-0.104, 0.073],
      [-0.07, 0.073],
      [-0.064, 0.0665],
    ],
    0,
    0,
    0,
    12,
  ); // 爐心觀察窗
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * PI * 2,
      c = Math.cos(a) * 0.078,
      s = Math.sin(a) * 0.078;
    beam(1, [c, s, -0.132], [c, s, -0.042], 0.0075, 0.0075, 1, false);
  }
  spin(
    1,
    [
      [0, 0.044],
      [0.78, 0.038],
    ],
    0,
    0,
    0,
    8,
  ); // 砲管
  for (let i = 0; i < 6; i++) {
    const z = 0.072 + i * 0.118,
      r = 0.066 - i * 0.0012,
      m = i % 2;
    spin(
      m,
      [
        [z, 0.042],
        [z + 0.005, r],
        [z + 0.034, r],
        [z + 0.04, 0.042],
      ],
      0,
      0,
      0,
      8,
    );
  } // 加速環
  for (const a of [0.25, 0.75, 1.25, 1.75]) {
    const c = Math.cos(a * PI) * 0.055,
      s = Math.sin(a * PI) * 0.055;
    beam(1, [c, s, 0.02], [c, s, 0.8], 0.0055, 0.0055, 1, false);
  } // 導軌
  // 砲口：厚唇、內壁一圈圈往裡收，最深處是會充能的面
  spin(
    0,
    [
      [0.768, 0.05],
      [0.782, 0.08],
      [0.85, 0.094],
      [0.862, 0.086],
    ],
    0,
    0,
    0,
    14,
  );
  spin(
    1,
    [
      [0.858, 0.08],
      [0.905, 0.082],
      [0.912, 0.098],
      [0.958, 0.098],
      [0.97, 0.088],
      [0.97, 0.07],
      [0.93, 0.056],
    ],
    0,
    0,
    0,
    14,
  );
  spin(
    3,
    [
      [0.93, 0.056],
      [0.9, 0.054],
    ],
    0,
    0,
    0,
    14,
  );
  spin(
    1,
    [
      [0.9, 0.054],
      [0.896, 0.046],
      [0.862, 0.044],
    ],
    0,
    0,
    0,
    14,
  );
  spin(
    3,
    [
      [0.862, 0.044],
      [0.856, 0],
    ],
    0,
    0,
    0,
    14,
  );
  for (let i = 0; i < 4; i++) {
    // 砲口外的四片制退板
    const a = (i + 0.5) * H,
      c = Math.cos(a),
      s = Math.sin(a),
      q = (r: number, z: number, w: number) => [
        [c * r - s * w, s * r + c * w, z],
        [c * r + s * w, s * r - c * w, z],
      ];
    const [p0, p1] = q(0.098, 0.815, 0.034),
      [p2, p3] = q(0.112, 0.985, 0.022);
    slab(0, [p0, p1, p3, p2], 0.008, 0.82);
  }
};
