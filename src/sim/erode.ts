/* 地形沖刷：讓雨水在地形上流，刻出河谷、支流與山脊。
   做法是「河流下切模型」：每一格的水往最陡的鄰居流，匯集的水越多、坡越陡，切得越深；同時整塊大陸慢慢抬升，
   所以山脊會自然留在河與河之間。從粗到細算好幾層，粗的那層決定大河走向，每一種解析度的主要水系都相同。

   eroder 整個會轉成文字丟給 Worker：裡面不能用到函式外的東西（型別可以）。
   只准用加減乘除、開根號與取整：這幾種在每台裝置上算出來一個位元都不差。Math 的 sin、exp、pow 不保證，所以不能用。
   noise 的算式和 lib-noise.glsl 相同，海岸線才會和 bake.frag 畫的對得上；改那邊要連這裡一起改。 */

/** 一種星球怎麼被沖刷，寫在 src/data/planets.ts */
export interface Wear {
  /** 下切力道、坡面變緩的速度、雨下多久（倍率） */
  cut: number;
  soft: number;
  age: number;
  /** 沖刷後的山有多高（對應 bake.frag 的高度） */
  high: number;
}
export interface Weather {
  id: string;
  surface: number;
  seed: number[];
  v: number;
  wear: Wear;
  /** 六面體每一面的格數，128 的二的次方倍 */
  size: number;
}
export type Relief = Uint16Array<ArrayBuffer>[];

export function eroder() {
  const fl = Math.floor,
    sq = Math.sqrt,
    step = (a: number, b: number, x: number) => {
      x = (x - a) / (b - a);
      x = x < 0 ? 0 : x > 1 ? 1 : x;
      return x * x * (3 - 2 * x);
    },
    // 只用乘加的 tan（0～π/4 多一點）與 atan，讓每台裝置的格子位置完全相同
    tan = (x: number) => {
      const y = x * x;
      return (
        (x * (1 - (y / 6) * (1 - (y / 20) * (1 - (y / 42) * (1 - y / 72))))) /
        (1 - (y / 2) * (1 - (y / 12) * (1 - (y / 30) * (1 - (y / 56) * (1 - y / 90)))))
      );
    },
    Q = 0.7853981633974483;
  const h31 = (x: number, y: number, z: number) => {
    x *= 0.1031;
    y *= 0.1031;
    z *= 0.1031;
    x -= fl(x);
    y -= fl(y);
    z -= fl(z);
    const d = 2 * x * z + y * y + 31.32 * (x + y + z);
    const r = (x + y + 2 * d) * (z + d);
    return r - fl(r);
  };
  const vn = (x: number, y: number, z: number) => {
    const i = fl(x),
      j = fl(y),
      k = fl(z);
    x -= i;
    y -= j;
    z -= k;
    x = x * x * (3 - 2 * x);
    y = y * y * (3 - 2 * y);
    z = z * z * (3 - 2 * z);
    const a = h31(i, j, k),
      b = h31(i, j + 1, k),
      c = h31(i, j, k + 1),
      d = h31(i, j + 1, k + 1),
      e = a + (h31(i + 1, j, k) - a) * x,
      f = b + (h31(i + 1, j + 1, k) - b) * x,
      g = c + (h31(i + 1, j, k + 1) - c) * x,
      h = d + (h31(i + 1, j + 1, k + 1) - d) * x,
      m = e + (f - e) * y;
    return m + (g + (h - g) * y - m) * z;
  };
  const fbm = (x: number, y: number, z: number, o: number) => {
    let a = 0.5,
      s = 0,
      n = 0;
    for (let i = 0; i < o; i++) {
      s += a * vn(x, y, z);
      n += a;
      a *= 0.5;
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 9.2;
      z = z * 2.03 + 3.7;
    }
    return s / n;
  };
  const rdg = (x: number, y: number, z: number, o: number) => {
    let a = 0.5,
      s = 0,
      n = 0;
    for (let i = 0; i < o; i++) {
      let v = 2 * vn(x, y, z) - 1;
      v = 1 - (v < 0 ? -v : v);
      s += a * v * v;
      n += a;
      a *= 0.5;
      x = x * 2.03 + 7.1;
      y = y * 2.03 + 19.2;
      z = z * 2.03 + 5.7;
    }
    return s / n;
  };

  /* 格子：六面體投到球上，每格角度相等，所以沒有極點。n 是一面的格數 */
  const mesh = (n: number) => {
    const T = new Float64Array(n + 2), // 兩側各多一格，找隔壁面用
      M = n * n;
    for (let i = 0; i < n + 2; i++) T[i] = tan((((i - 0.5) * 2) / n - 1) * Q);
    // 面 f 上的座標 → 方向（未正規化）。順序和顯示卡的立方貼圖一致
    const dir = (f: number, a: number, b: number): [number, number, number] =>
      f === 0
        ? [1, -b, -a]
        : f === 1
          ? [-1, -b, a]
          : f === 2
            ? [a, 1, b]
            : f === 3
              ? [a, -1, -b]
              : f === 4
                ? [a, -b, 1]
                : [-a, -b, -1];
    // 每格的大小（弧度）
    const S = new Float32Array(M);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = 1 + T[i + 1] * T[i + 1],
          b = 1 + T[j + 1] * T[j + 1],
          d = a + b - 1;
        S[i + j * n] = ((2 * Q) / n) * sq((a * b) / (d * sq(d)));
      }
    const near = (t: number) => {
      let a = 0,
        b = n - 1;
      while (a < b) {
        const m = (a + b) >> 1;
        if ((T[m + 1] + T[m + 2]) / 2 < t) a = m + 1;
        else b = m;
      }
      return a;
    };
    const cell = (x: number, y: number, z: number) => {
      const X = x < 0 ? -x : x,
        Y = y < 0 ? -y : y,
        Z = z < 0 ? -z : z;
      let f, a, b;
      if (X >= Y && X >= Z) {
        f = x > 0 ? 0 : 1;
        a = (x > 0 ? -z : z) / X;
        b = -y / X;
      } else if (Y >= Z) {
        f = y > 0 ? 2 : 3;
        a = x / Y;
        b = (y > 0 ? z : -z) / Y;
      } else {
        f = z > 0 ? 4 : 5;
        a = (z > 0 ? x : -x) / Z;
        b = -y / Z;
      }
      return f * M + near(b) * n + near(a);
    };
    // 八個鄰居。面的內側直接加減，邊上的查表
    const DI = [1, 0, -1, 0, 1, -1, -1, 1],
      DJ = [0, 1, 0, -1, 1, 1, -1, -1],
      D = Int32Array.from(DI, (v, k) => v + DJ[k] * n),
      E = new Int32Array(6 * 4 * n * 8),
      slot = (f: number, i: number, j: number) =>
        (f * 4 + (j === 0 ? 0 : j === n - 1 ? 1 : i === 0 ? 2 : 3)) * n + (j === 0 || j === n - 1 ? i : j);
    for (let f = 0; f < 6; f++)
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i += j === 0 || j === n - 1 || i === n - 1 ? 1 : n - 1)
          for (let k = 0; k < 8; k++) {
            const x = i + DI[k],
              y = j + DJ[k];
            E[slot(f, i, j) * 8 + k] =
              x >= 0 && y >= 0 && x < n && y < n ? f * M + y * n + x : cell(...dir(f, T[x + 1], T[y + 1]));
          }
    return { n, M, T, S, D, E, dir, slot };
  };
  type Mesh = ReturnType<typeof mesh>;

  // 走過每一格，交出單位方向
  const each = (g: Mesh, fn: (c: number, x: number, y: number, z: number) => void) => {
    for (let f = 0, c = 0; f < 6; f++)
      for (let j = 0; j < g.n; j++)
        for (let i = 0; i < g.n; i++, c++) {
          const [x, y, z] = g.dir(f, g.T[i + 1], g.T[j + 1]),
            l = 1 / sq(x * x + y * y + z * z);
          fn(c, x * l, y * l, z * l);
        }
  };
  // 放大一倍。邊上那半格借用同一面的值，差異小到看不出來
  const grow = (A: Float32Array, n: number) => {
    const m = n * 2,
      R = new Float32Array(6 * m * m);
    for (let f = 0, c = 0; f < 6; f++)
      for (let j = 0; j < m; j++) {
        const y = (j - 0.5) / 2,
          j0 = y < 0 ? 0 : fl(y),
          j1 = j0 + 1 < n ? j0 + 1 : j0,
          v = y < 0 ? 0 : y - j0,
          a = (f * n + j0) * n,
          b = (f * n + j1) * n;
        for (let i = 0; i < m; i++, c++) {
          const x = (i - 0.5) / 2,
            i0 = x < 0 ? 0 : fl(x),
            i1 = i0 + 1 < n ? i0 + 1 : i0,
            u = x < 0 ? 0 : x - i0,
            p = A[a + i0] + (A[a + i1] - A[a + i0]) * u,
            q = A[b + i0] + (A[b + i1] - A[b + i0]) * u;
          R[c] = p + (q - p) * v;
        }
      }
    return R;
  };

  const half = new DataView(new ArrayBuffer(4)),
    f16 = (v: number) => {
      half.setFloat32(0, v);
      const b = half.getUint32(0),
        e = ((b >> 23) & 255) - 112;
      return ((b >> 16) & 0x8000) | (e <= 0 ? 0 : e > 30 ? 0x7bff : (e << 10) | ((b >> 13) & 1023));
    };

  return (w: Weather): Relief => {
    const [sx, sy, sz] = w.seed,
      t = w.surface,
      K = w.wear,
      BASE = 128;
    /* 決定陸地形狀的雜訊，和 bake.frag 的 c、f、pk 同一條：[頻率, 是否加上種子, 扭曲量, 層數] */
    const [fq, sd, wp, oc] =
      t === 5
        ? [11, 1, 3, 7]
        : t === 2 || t === 3
          ? [t === 2 ? 3.1 : 2.635, t === 2 ? 2 : 1.7, 2, 7]
          : [1.55, 1, 1.5, 8];
    // 水面（熔岩面、乾海床）在哪個值，以及到多高算是內陸
    const sea = t === 0 ? 0.503 : t === 1 ? 0.4425 : t === 2 ? 0.41 : t === 3 ? 0.4 : 0.615,
      top = t === 5 ? 0.05 : t === 0 ? 0.16 : 0.2;
    const at: number[] = []; // 每一層雜訊的頻率：這一級的格子畫得出來才加
    for (let i = 0, f = fq; i < oc; i++, f *= 2.03) at.push(f);
    let sum = 0;
    for (let i = 0, a = 0.5; i < oc; i++, a *= 0.5) sum += a;

    let C!: Float32Array, // 陸地雜訊
      W!: Float32Array[], // 扭曲
      U!: Float32Array, // 抬升
      H!: Float32Array, // 高度，水面是 0
      done = 0,
      A!: Float32Array,
      to!: Int32Array, // 水流到哪一格
      g!: Mesh;
    const nb = (c: number, k: number) => {
      const { n, M, D, E, slot } = g,
        m = c % M,
        i = m % n,
        j = (m / n) | 0;
      return i > 0 && j > 0 && i < n - 1 && j < n - 1 ? c + D[k] : E[slot((c / M) | 0, i, j) * 8 + k];
    };
    for (let n = BASE; n <= w.size; n *= 2) {
      g = mesh(n);
      const T = 6 * n * n,
        first = n === BASE;
      if (first) {
        C = new Float32Array(T).fill(0.5 + (t === 0 ? w.v * 0.05 : 0));
        if (t === 5) C.fill(0.43 - 0.045);
        W = [0, 1, 2].map(() => new Float32Array(T));
        U = new Float32Array(T);
        H = new Float32Array(T);
      } else {
        C = grow(C, n / 2);
        U = grow(U, n / 2);
        H = grow(H, n / 2);
        W = W.map(a => grow(a, n / 2));
      }
      const from = done;
      while (done < oc && at[done] * 1.6 < n * 0.42) done++;
      each(g, (c, x, y, z) => {
        const qx = x * 1.55 + sx,
          qy = y * 1.55 + sy,
          qz = z * 1.55 + sz;
        if (first) {
          const a = qx * 1.3,
            b = qy * 1.3,
            d = qz * 1.3;
          W[0][c] = fbm(a, b, d, 4) - 0.5;
          W[1][c] = fbm(a + 7.7, b + 7.7, d + 7.7, 4) - 0.5;
          W[2][c] = fbm(a - 5.1, b - 5.1, d - 5.1, 4) - 0.5;
        }
        const wx = W[0][c],
          wy = W[1][c],
          wz = W[2][c];
        let X = x * fq + sx * sd + wx * wp,
          Y = y * fq + sy * sd + wy * wp,
          Z = z * fq + sz * sd + wz * wp,
          a = 0.5 / sum,
          s = 0;
        for (let i = 0; i < done; i++) {
          if (i >= from) s += a * (vn(X, Y, Z) - 0.5);
          a *= 0.5;
          X = X * 2.03 + 17.1;
          Y = Y * 2.03 + 9.2;
          Z = Z * 2.03 + 3.7;
        }
        C[c] += t === 5 ? s * 0.86 : s;
        if (!first) return;
        if (t === 5)
          C[c] +=
            0.2 *
            step(0.56, 0.8, rdg(qx * 1.2 + wx * 2, qy * 1.2 + wy * 2, qz * 1.2 + wz * 2, 4)) *
            step(0.4, 0.6, fbm(qx * 0.9 + 5, qy * 0.9 + 5, qz * 0.9 + 5, 3));
        // 山脈在哪裡抬得快：和舊版同一條山脊雜訊，只取粗的幾層，細節交給水去刻
        const k = t === 1 ? 3 : t === 2 ? 2.4 : 2.6,
          m = t === 2 ? 2 : 1;
        U[c] = rdg(qx * k + wx * m, qy * k + wy * m, qz * k + wz * m, 4);
      });

      const { S, D, E, slot, M } = g,
        N1 = n - 1,
        wet = new Uint8Array(T),
        up = new Float32Array(T);
      for (let c = 0; c < T; c++) {
        const e = C[c] - sea;
        if (e <= 0) {
          wet[c] = 1;
          H[c] = 0;
          continue;
        }
        const in_ = step(0, top, e),
          r = step(0.3, 0.72, U[c]);
        up[c] = (0.03 + 0.14 * in_ + 1.9 * in_ * r) * (0.7 + 0.6 * h31(c & 1023, c >> 10, 7)); // 每格一點亂數，水路才不會走成直線
        if (first) H[c] = 0.05 * in_ + 0.02 * h31(c >> 10, c & 1023, 3);
        else if (H[c] <= 0.0005) H[c] = 0.0005 + 0.01 * in_;
      }

      const rec = (to = new Int32Array(T)),
        ds = new Float32Array(T),
        ord = new Int32Array(T),
        nx = new Int32Array(T),
        LV = 1 << 14,
        head = new Int32Array(LV),
        st = new Uint8Array(T);
      A = new Float32Array(T);
      const rounds = fl((first ? 46 : n === 256 ? 16 : n === 512 ? 7 : 3) * (first ? K.age : 1) + 0.5),
        dt = 0.05;
      let cnt = 0;
      for (let q = 0; q < rounds; q++) {
        // 細的那幾層，水路每兩輪重找一次就好，省一半時間
        if (first || !(q & 1)) {
          // 從海岸往內陸淹：水位由低到高，每一格都找得到出海的路，不會有流不出去的窪地
          let hi = 0;
          for (let c = 0; c < T; c++) if (H[c] > hi) hi = H[c];
          const sc = (LV - 2) / (hi || 1);
          head.fill(-1);
          st.fill(0);
          cnt = 0;
          const put = (c: number, l: number) => {
            st[c] = 1;
            nx[c] = head[l];
            head[l] = c;
          };
          for (let c = 0; c < T; c++)
            if (wet[c]) {
              st[c] = 2;
            }
          for (let c = 0; c < T; c++) {
            if (wet[c]) continue;
            for (let k = 0; k < 8; k++)
              if (wet[nb(c, k)]) {
                put(c, (H[c] * sc) | 0);
                rec[c] = nb(c, k);
                break;
              }
          }
          for (let l = 0; l < LV; l++)
            for (let c = head[l]; c >= 0; c = head[l]) {
              head[l] = nx[c];
              ord[cnt++] = c;
              st[c] = 2;
              const m = c % M,
                i = m % n,
                j = (m / n) | 0,
                s = S[m],
                ins = i > 0 && j > 0 && i < N1 && j < N1,
                o = ins ? 0 : slot((c / M) | 0, i, j) * 8,
                h = H[c];
              let best = 0,
                to = rec[c],
                dd = s;
              for (let k = 0; k < 8; k++) {
                const b = ins ? c + D[k] : E[o + k];
                if (st[b] === 0) {
                  rec[b] = c;
                  const v = (H[b] * sc) | 0;
                  put(b, v > l ? v : l);
                } else if (st[b] === 2) {
                  const d = k < 4 ? s : s * 1.41421356,
                    v = (h - H[b]) / d;
                  if (v > best) {
                    best = v;
                    to = b;
                    dd = d;
                  }
                }
              }
              rec[c] = to;
              ds[c] = dd;
            }
          // 雨水往下游匯集
          for (let c = 0; c < T; c++) A[c] = S[c % M] * S[c % M];
          for (let i = cnt - 1; i >= 0; i--) A[rec[ord[i]]] += wet[rec[ord[i]]] ? 0 : A[ord[i]];
        }
        // 下切：由海往上游算，用隱式解，步子再大也不會發散
        const cut = K.cut * dt * 9;
        for (let i = 0; i < cnt; i++) {
          const c = ord[i],
            r = rec[c],
            f = (cut * sq(A[c])) / ds[c],
            b = H[r];
          const h = H[c] + up[c] * dt;
          H[c] = h > b ? (h + f * b) / (1 + f) : h + (b - h) * 0.5;
        }
        // 坡面慢慢變緩：山脊變圓、谷底被填平
        const so = K.soft * (first ? 0.12 : 0.2);
        for (let i = 0; i < cnt; i++) {
          const c = ord[i];
          let s = 0;
          for (let k = 0; k < 4; k++) s += H[nb(c, k)];
          H[c] += (s / 4 - H[c]) * so;
        }
      }
    }

    // 交給顯示卡：高度、河有多大、離谷底多高（正的是山脊）、匯水量
    const n = w.size,
      T = 6 * n * n,
      { D, E, slot, M } = g;
    let B = H.slice();
    for (let q = 0; q < 6; q++) {
      const R = new Float32Array(T);
      for (let c = 0; c < T; c++) {
        const m = c % M,
          i = m % n,
          j = (m / n) | 0,
          ins = i > 0 && j > 0 && i < n - 1 && j < n - 1,
          o = ins ? 0 : slot((c / M) | 0, i, j) * 8;
        let s = 0;
        for (let k = 0; k < 8; k++) s += B[ins ? c + D[k] : E[o + k]];
        R[c] = s / 8;
      }
      B = R;
    }
    // 斜著流的河，兩旁的格子也沾一點，放大後才不會斷成一顆一顆
    const G = A.map(v => sq(sq(v)));
    for (let c = 0; c < T; c++)
      if (C[c] > sea && A[c] > 2e-4) {
        const a = sq(sq(A[c]));
        for (let k = 4; k < 8; k++)
          if (nb(c, k) === to[c])
            for (const b of [nb(c, k === 4 || k === 7 ? 0 : 2), nb(c, k === 4 || k === 5 ? 1 : 3)])
              if (C[b] > sea && G[b] < a * 0.66) G[b] = a * 0.66;
      }
    const out: Relief = [];
    for (let f = 0; f < 6; f++) {
      const P = new Uint16Array(M * 4);
      for (let i = 0; i < M; i++) {
        const c = f * M + i;
        P[i * 4] = f16(H[c] * K.high);
        P[i * 4 + 1] = f16(C[c] - sea > 0 ? G[c] : 0.6);
        P[i * 4 + 2] = f16((H[c] - B[c]) * K.high);
        P[i * 4 + 3] = f16(C[c] - sea);
      }
      out.push(P);
    }
    return out;
  };
}
