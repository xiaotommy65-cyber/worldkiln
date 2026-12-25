/* ───────────── 艙壁材質：用 Canvas 2D 畫出火控艙的金屬件（不用圖片） ─────────────
   做法：每個面依法線算出受光後的顏色（左上主燈＋舷窗透進來的星球光），再疊上漆面顆粒、掉漆與刮痕。
   kit.wall 回傳 {gaugeR,gaugeW,outerR}：遊戲在這圈溝槽裡畫完整度。所有尺寸都是 CSS px。 */
export const kit = (() => {
  const PI2 = Math.PI * 2,
    cl = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
    mix = (a: number, b: number, t: number) => a + (b - a) * t,
    ss = (a: number, b: number, x: number) => (x = cl((x - a) / (b - a))) * x * (3 - 2 * x),
    D = Math.PI / 180;
  /* 固定種子亂數：同樣尺寸永遠畫出同一面牆 */
  let sd = 1;
  const seed = (n: number) => {
      sd = n | 0;
    },
    R = (a = 1, b?: any) => {
      sd = (sd + 0x6d2b79f5) | 0;
      let t = Math.imul(sd ^ (sd >>> 15), 1 | sd);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      return b === undefined ? r * a : a + (b - a) * r;
    };

  /* 材質：反照率（線性）、鏡面強度、銳度 */
  const lin = (h: string) => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2),
    M = (h: string, s: number, g: number) => ({ c: lin(h), s, g });
  const PAINT = M('#3f484a', 0.05, 9),
    DEEP = M('#262c2e', 0.02, 6),
    STEEL = M('#6d7675', 0.34, 14),
    IRON = M('#444c4c', 0.2, 12),
    BONE = M('#c4c9c4', 0.05, 8),
    FIRE = M('#f04a12', 0.05, 9),
    ENAMEL = M('#2a5d57', 0.06, 9),
    KEYE = M('#27544e', 0.06, 9),
    BONE2 = M('#dbe1dd', 0.04, 8),
    KEY = M('#363d3f', 0.06, 9),
    RUB = M('#121516', 0.04, 10),
    HOSE = M('#23282a', 0.12, 8);
  const css = (c: any, a = 1) => `rgba(${c.map((v: any) => (cl(v) ** 0.4545 * 255 + 0.5) | 0)},${a})`;

  /* 燈光環境。K：主燈方向；H：半角向量 */
  let E: any;
  const nrm = (v: any) => {
      const l = Math.hypot(...v);
      return v.map((x: number) => x / l);
    },
    K = nrm([-0.56, -0.66, 0.5]),
    H = nrm([K[0], K[1], K[2] + 1]),
    KA = Math.atan2(K[1], K[0]),
    KL = Math.hypot(K[0], K[1]),
    HL = Math.hypot(H[0], H[1]);
  const env = (w: any, h: number, o = {}) =>
    (E = { w, h, wx: 0, wy: 0, wr: 0, lt: [0.5, 0.7, 1], key: 1, amb: 1, sk: PAINT, ...o });
  const fall = (x: number, y: number) =>
    E.flat ? 1 : 0.36 + 1.2 * Math.exp(-(((x / E.w - 0.1) * 1.1) ** 2 + ((y / E.h) * 1.1) ** 2) * 1.7);
  const glow = (x: number, y: number) => {
    if (!E.wr) return 0;
    const d = Math.max(0, Math.hypot(x - E.wx, y - E.wy) - E.wr) / (E.wr * 0.42);
    return 1 / (1 + d * d);
  };
  const tone = (m: any, kd: number, hd: number, wd: number, x: any, y: any, nz = 1) => {
    const en = m == ENAMEL,
      f = (en && !E.flat ? 0.5 + fall(x, y) * 0.34 : fall(x, y)) * E.key,
      k = Math.max(0, kd) * 1.5 * f,
      s = m.s * Math.max(0, hd) ** (m.g * 4) * f * 1.5,
      a = (0.07 + 0.1 * nz) * E.amb,
      g = Math.max(0, wd) * glow(x, y) * (m == ENAMEL ? 2.1 : E.en ? 1.7 : 0.95);
    return m.c.map(
      (c: number, i: any) =>
        c * (a * (en ? 0.45 + E.lt[i] * 1.15 : [0.86, 1, 1.08][i]) + k * [1.06, 1, 0.9][i] + g * E.lt[i]) +
        s +
        m.s * g * g * 0.35 * E.lt[i],
    );
  };
  const lit = (m: any, x: number, y: number, nx = 0, ny = 0) => {
    const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny)),
      dx = E.wx - x,
      dy = E.wy - y,
      z = E.wr * 0.3 + 1,
      l = Math.hypot(dx, dy, z);
    return tone(
      m,
      nx * K[0] + ny * K[1] + nz * K[2],
      nx * H[0] + ny * H[1] + nz * H[2],
      E.wr ? (nx * dx + ny * dy + nz * z * 0.55) / l : 0,
      x,
      y,
      nz,
    );
  };

  /* 貼圖磚：每個像素比只算一次，之後全部用 pattern 平鋪 */
  const T: Record<string, any> = {};
  const tile = (n: number, f: any) => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d')!,
      d = g.createImageData(n, n);
    f(d.data);
    g.putImageData(d, 0, 0);
    return c;
  };
  const noise = (n: number, cells: number, amp: number, out: any) => {
    const g = new Float32Array(cells * cells).map(() => R()),
      ix = new Int32Array(n),
      fx = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = (i * cells) / n,
        f = u - (u | 0);
      ix[i] = u | 0;
      fx[i] = f * f * (3 - 2 * f);
    }
    for (let y = 0, p = 0; y < n; y++) {
      const a = ix[y] * cells,
        b = ((ix[y] + 1) % cells) * cells,
        t = fx[y];
      for (let x = 0; x < n; x++, p++) {
        const i = ix[x],
          j = (i + 1) % cells,
          s = fx[x],
          l = g[a + i] + (g[b + i] - g[a + i]) * t,
          r = g[a + j] + (g[b + j] - g[a + j]) * t;
        out[p] += (l + (r - l) * s) * amp;
      }
    }
    return out;
  };
  // 內容只看「一倍以下」還是「一倍以上」，所以只有兩套。快門葉片、武器庫、牆面共用同一套，戰鬥中才不會又花 0.1 秒重算
  const tiles = (dp: number) =>
    (T[Math.ceil(dp)] ||= (() => {
      seed(7);
      const n = 256 * Math.ceil(dp),
        f = (...o: any) => {
          const a = new Float32Array(n * n);
          for (const [c, k] of o) noise(n, c, k, a);
          return a;
        },
        w = n - 1;
      // 漆面顆粒：把細噪聲當高度，取左上方向的斜率
      const h = f([n >> 1, 0.5]);
      for (let i = 0; i < h.length; i++) h[i] += R(0.5);
      const grain = tile(n, (d: number[]) => {
        for (let y = 0, i = 0; y < n; y++)
          for (let x = 0; x < n; x++, i += 4) {
            const v = (h[((y + 1) & w) * n + ((x + 1) & w)] - h[y * n + x]) * 26;
            d[i] = d[i + 1] = d[i + 2] = v > 0 ? 235 : 0;
            d[i + 3] = Math.min(40, (v > 0 ? v * 0.55 : -v * 1.3) * (dp > 1 ? 1 : 0.62));
          }
      });
      // 大塊深淺：舊漆、手漬
      const q = f([3, 0.16], [9, 0.24], [27, 0.3], [71, 0.3]),
        cloud = tile(n, (d: any) => {
          for (let i = 0, p = 0; i < q.length; i++, p += 4) {
            const v = (q[i] - 0.5) * 2.2;
            d[p] = d[p + 1] = d[p + 2] = v > 0 ? 190 : 0;
            d[p + 3] = cl(Math.abs(v) * (v > 0 ? 9 : 34), 0, 34);
          }
        });
      // 掉漆：高於門檻露出金屬，邊緣是底漆，左上內緣有漆厚的影子
      const b = f([5, 0.36], [19, 0.22], [43, 0.24], [97, 0.2]),
        chip = (t: number, en?: any) =>
          tile(n, (d: number[]) => {
            for (let y = 0, i = 0, p = 0; y < n; y++)
              for (let x = 0; x < n; x++, i++, p += 4) {
                const v = b[i] - t;
                if (v < 0) continue;
                const e = (b[((y + 1) & w) * n + ((x + 1) & w)] - b[((y - 1) & w) * n + ((x - 1) & w)]) * 2.4,
                  m = en ? ss(0.05, 0.1, v) : ss(0.01, 0.05, v),
                  s = cl(1 - e, 0.55, 1.3) * (0.86 + h[i] * 0.2);
                d[p] = mix(en ? 150 : 26, 104, m) * s;
                d[p + 1] = mix(en ? 160 : 29, 111, m) * s;
                d[p + 2] = mix(en ? 140 : 30, 109, m) * s;
                d[p + 3] = ss(0, 0.014, v) * 215;
              }
          });
      // 髒汙：不規則暗斑，用在焦痕與角落
      const s = f([5, 0.4], [13, 0.3], [31, 0.2], [90, 0.1]),
        soot = tile(n, (d: number[]) => {
          for (let i = 0, p = 0; i < s.length; i++, p += 4) {
            d[p] = 9;
            d[p + 1] = 8;
            d[p + 2] = 7;
            d[p + 3] = ss(0.4, 0.66, s[i]) * 255;
          }
        });
      // 拉絲
      const br = new Float32Array(n * n);
      for (let y = 0; y < n; y++) {
        let v = R();
        for (let x = 0; x < n; x++) {
          if (R() < 0.03) v = R();
          br[y * n + x] = v;
        }
      }
      const brush = tile(n, (d: number[]) => {
        for (let i = 0, p = 0; i < br.length; i++, p += 4) {
          const v = br[i] - 0.5;
          d[p] = d[p + 1] = d[p + 2] = v > 0 ? 255 : 0;
          d[p + 3] = Math.abs(v) * 46;
        }
      });
      return {
        grain,
        cloud,
        brush,
        soot,
        c1: chip(0.545),
        c2: chip(0.615),
        c3: chip(0.675),
        get e1() {
          return (this.a1 ||= chip(0.545, 1));
        },
        get e2() {
          return (this.a2 ||= chip(0.6, 1));
        },
        get e3() {
          return (this.a3 ||= chip(0.665, 1));
        },
      };
    })());
  const pat = (c: any, k: string, s = 1, ox = 0, oy = 0, sy = s) => {
    const p = c.createPattern(tiles(E.dp)[k], 'repeat'),
      d = 1 / E.dp;
    p.setTransform(new DOMMatrix([s * d, 0, 0, sy * d, ox, oy]));
    return p;
  };

  /* 畫布與路徑 */
  const open = (cv: any, w: number, h: number, dp = 1) => {
    dp = Math.min(2, dp || 1);
    cv.width = Math.round(w * dp);
    cv.height = Math.round(h * dp);
    const c = cv.getContext('2d');
    c.setTransform(dp, 0, 0, dp, 0, 0);
    c.clearRect(0, 0, w, h);
    return [c, dp];
  };
  const path = (p: any) => {
    const q = new Path2D();
    p.forEach((v: number[], i: any) => (i ? q.lineTo(v[0], v[1]) : q.moveTo(v[0], v[1])));
    q.closePath();
    return q;
  };
  const box = (x: number, y: number, w: number, h: number, a = 0, b = a, c = a, d = a) => {
    const o: any[] = [];
    o.push([x + a, y]);
    o.push([x + w - b, y]);
    if (b) o.push([x + w, y + b]);
    o.push([x + w, y + h - c]);
    if (c) o.push([x + w - c, y + h]);
    o.push([x + d, y + h]);
    if (d) o.push([x, y + h - d]);
    o.push([x, y + a]);
    if (!a) o.pop();
    return o;
  };
  const circ = (x: number, y: number, r: number) => {
    const q = new Path2D();
    q.arc(x, y, r, 0, PI2);
    return q;
  };
  const disc = (c: any, x: number, y: number, r: number, f: string) => {
    c.fillStyle = f;
    c.beginPath();
    c.arc(x, y, r, 0, PI2);
    c.fill();
  };
  const bounds = (p: any) => {
    let a = 1e9,
      b = 1e9,
      c = -1e9,
      d = -1e9;
    for (const [x, y] of p) {
      a = Math.min(a, x);
      b = Math.min(b, y);
      c = Math.max(c, x);
      d = Math.max(d, y);
    }
    return [a, b, c, d];
  };
  /* 平面：沿主燈方向的漸層，tilt 讓每塊板子略有不同 */
  const face = (c: any, p: any, m: any, tx = 0, ty = 0) => {
    const [a, b, x, y] = bounds(p),
      g = c.createLinearGradient(a, b, x, y),
      wr = E.wr;
    E.wr = 0;
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      g.addColorStop(t, css(lit(m, mix(a, x, t), mix(b, y, t), tx, ty)));
    }
    E.wr = wr;
    return g;
  };
  /* 斜邊：每條邊依法線打光，沿邊長取樣。s>0 凸起，s<0 是凹洞的內壁 */
  const bevel = (c: any, p: any, w: number, m: any, s = 0.72, edge = 0.5) => {
    const n = p.length,
      N = p.map((a: number[], i: number) => {
        const b = p[(i + 1) % n],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
      }),
      q = p.map((a: number[], i: any) => {
        const u = N[(i + n - 1) % n],
          v = N[i],
          k = 1 + u[0] * v[0] + u[1] * v[1];
        return [a[0] - ((u[0] + v[0]) * w) / k, a[1] - ((u[1] + v[1]) * w) / k];
      });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = p[i],
        b = p[j],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.01) continue;
      const g = c.createLinearGradient(a[0], a[1], b[0], b[1]),
        z = c.createLinearGradient(a[0], a[1], b[0], b[1]),
        st = cl((l / 60) | 0, 1, 9);
      for (let k = 0; k <= st; k++) {
        const t = k / st,
          x = mix(a[0], b[0], t),
          y = mix(a[1], b[1], t),
          v = lit(m, x, y, N[i][0] * s, N[i][1] * s);
        g.addColorStop(t, css(v));
        z.addColorStop(
          t,
          css(
            v.map((q: number) => q * 1.7 + 0.004),
            0.9,
          ),
        );
      }
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.lineTo(q[j][0], q[j][1]);
      c.lineTo(q[i][0], q[i][1]);
      c.fill();
      if (edge) {
        const e = edge < 0 ? p : q;
        c.strokeStyle = z;
        c.lineWidth = Math.abs(edge);
        c.beginPath();
        c.moveTo(e[i][0], e[i][1]);
        c.lineTo(e[j][0], e[j][1]);
        c.stroke();
      }
    }
    return q;
  };
  /* 投影：多層半透明描邊，不用模糊濾鏡 */
  const drop = (c: any, q: any, r: number, a = 0.5, dx = 0.45, dy = 0.6) => {
    c.save();
    c.lineJoin = 'round';
    const n = r > 7 ? 11 : 6;
    c.fillStyle = c.strokeStyle = `rgba(0,0,0,${1 - (1 - a) ** (1 / n)})`;
    c.translate(r * dx, r * dy);
    for (let i = 1; i <= n; i++) {
      c.lineWidth = r * 1.5 * (i / n) ** 1.4;
      c.stroke(q);
    }
    c.restore();
  };
  const inner = (c: any, q: any, r: number, a = 0.6, dx = 0.5, dy = 0.7) => {
    c.save();
    c.clip(q);
    drop(c, q, r, a, dx, dy);
    c.restore();
  };
  /* 掉漆：越靠邊越密。直接拿掉漆磚當描邊顏色 */
  /* 分頁名底下把漆面壓暗一點，讓字的對比過 7:1 */
  const calm = (c: any, x: number, y: number, a: number, b: number) => {
    c.save();
    c.translate(x, y);
    c.scale(a, b);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1.3);
    for (const [t, k] of [
      [0, 0.17],
      [0.72, 0.17],
      [1, 0],
    ])
      g.addColorStop(t, `rgba(3,14,14,${k})`);
    c.fillStyle = g;
    c.fillRect(-1.3, -1.3, 2.6, 2.6);
    c.restore();
  };
  /* 琺瑯漆：左上緣曬淡、積灰 */
  const dust = (c: any, q: any, p: any) => {
    const [x, y, X, Y] = bounds(p),
      x0 = Math.max(0, x),
      y0 = Math.max(0, y);
    c.save();
    c.clip(q);
    for (const [u, v] of [
      [1, 0],
      [0, 1],
    ]) {
      const g = c.createLinearGradient(x0, y0, x0 + u * 34, y0 + v * 34);
      for (const [t, a] of [
        [0, 0.2],
        [0.2, 0.11],
        [0.5, 0.04],
        [1, 0],
      ])
        g.addColorStop(t, `rgba(176,206,190,${a * Math.min(1, fall(x0, y0))})`);
      c.fillStyle = g;
      c.fillRect(x, y, u ? x0 - x + 34 : X - x, v ? y0 - y + 34 : Y - y);
    }
    c.restore();
  };
  const shade = (c: any, q: any, p: any, r: number, a: number) => {
    const [x, y, X, Y] = bounds(p);
    c.save();
    c.clip(q);
    for (const [u, v, k] of [
      [1, 0, 0.8],
      [0, 1, 1],
    ]) {
      const g = c.createLinearGradient(x, y, x + u * r, y + v * r);
      for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `rgba(0,0,0,${a * k * (1 - i / 6) ** 1.7})`);
      c.fillStyle = g;
      c.fillRect(x, y, u ? r : X - x, v ? r : Y - y);
    }
    c.restore();
  };
  const wear = (c: any, q: any, k = 1, o = 0, f = 'c') => {
    c.save();
    c.clip(q);
    c.lineJoin = 'miter';
    for (const [t, w] of [
      [f + 1, 1.5],
      [f + 2, 4],
      [f + 3, 9],
    ]) {
      c.strokeStyle = pat(c, t as string, 1, (o as number) * 37, (o as number) * 91);
      c.lineWidth = (w as any) * k;
      c.stroke(q);
    }
    c.restore();
  };
  const plate = (c: any, p: any, o = {}) => {
    const q = path(p),
      m = (o as any).m || E.sk;
    if ((o as any).drop !== 0) drop(c, q, (o as any).drop || 9, (o as any).da || 0.6);
    c.fillStyle = '#050708';
    c.lineWidth = 1.6;
    c.strokeStyle = '#050708';
    c.stroke(q);
    c.fillStyle = face(c, p, m, (o as any).tx || 0, (o as any).ty || 0);
    c.fill(q);
    if ((o as any).b !== 0) bevel(c, p, (o as any).b || 2, m);
    if (m == ENAMEL) dust(c, q, p);
    if ((o as any).wear)
      wear(c, q, (o as any).wear * (m == ENAMEL ? 1.25 : 1), (o as any).o || 0, m == ENAMEL ? 'e' : 'c');
    return q;
  };
  const tray = (c: any, p: any, o = {}) => {
    const w = (o as any).b || 2.5,
      m = (o as any).m || E.sk,
      i = bevel(c, p, w, (o as any).wm || m, -0.8, -0.9),
      q = path(i);
    c.fillStyle = face(c, i, (o as any).fm || DEEP);
    c.fill(q);
    shade(c, q, i, ((o as any).sh || 9) * 1.5, (o as any).a || 0.75);
    c.strokeStyle = 'rgba(0,0,0,.55)';
    c.lineWidth = 1;
    c.stroke(q);
    return q;
  };

  /* 圓環：直線漸層剛好等於圓錐面的受光。s>0 朝外傾，s<0 朝內傾，0 是平面 */
  const ring = (c: any, x: number, y: number, r0: number, r1: number, m: any, s = 0, k = 1) => {
    const r = (r0 + r1) / 2,
      ux = K[0] / KL,
      uy = K[1] / KL,
      nz = Math.sqrt(1 - s * s),
      g = c.createLinearGradient(x - ux * r, y - uy * r, x + ux * r, y + uy * r);
    for (let i = 0; i <= 12; i++) {
      const t = i / 6 - 1,
        wd = E.wr ? (-s * 0.94 + nz * 0.2) * (0.62 + 0.38 * t) : 0;
      g.addColorStop(
        i / 12,
        css(
          tone(m, s * t * KL + nz * K[2], s * t * HL + nz * H[2], wd, x + ux * r * t, y + uy * r * t, nz).map(
            (v: number) => v * k,
          ),
        ),
      );
    }
    c.strokeStyle = g;
    c.lineWidth = r1 - r0 + 0.4;
    c.beginPath();
    c.arc(x, y, r, 0, PI2);
    c.stroke();
  };
  /* 車削金屬的扇形反光 */
  const turned = (c: any, x: number, y: number, r0: any, r1: number, m: any, k = 1) => {
    if (!c.createConicGradient) return ring(c, x, y, r0, r1, m);
    const g = c.createConicGradient(KA, x, y),
      r = (r0 + r1) / 2,
      n = 48,
      b: any[] = [];
    for (let i = 0; i < n; i++) b.push(R(-0.5, 0.5));
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI2,
        l = Math.abs(Math.cos(a)) ** 9 * (Math.cos(a) > 0 ? 1 : 0.55) + 0.35 * Math.abs(Math.cos(a * 1.5 + 0.6)) ** 14,
        px = x + Math.cos(a + KA) * r,
        py = y + Math.sin(a + KA) * r,
        v = tone(m, K[2] * (0.75 + l * 1.1 + b[i % n] * 0.12), 0.9, 0.2, px, py).map(
          (v: number) => v * k + m.s * l * 0.3 * fall(px, py),
        );
      g.addColorStop(i / n, css(v));
    }
    c.strokeStyle = g;
    c.lineWidth = r1 - r0 + 0.4;
    c.beginPath();
    c.arc(x, y, r, 0, PI2);
    c.stroke();
    for (let i = 0; i < (r1 - r0) * 2.2; i++) {
      const a = R(PI2);
      c.strokeStyle = R() < 0.5 ? `rgba(255,255,255,${R(0.02, 0.07)})` : `rgba(0,0,0,${R(0.05, 0.16)})`;
      c.lineWidth = R(0.3, 0.8);
      c.beginPath();
      c.arc(x, y, R(r0, r1), a, a + R(1, 5));
      c.stroke();
    }
  };

  /* 沉頭螺絲與圓柱頭螺栓 */
  const screw = (c: any, x: number, y: number, r = 4, m = STEEL) => {
    const a = R(PI2);
    disc(c, x + r * 0.2, y + r * 0.3, r * 1.5, 'rgba(0,0,0,.35)');
    ring(c, x, y, r * 1.02, r * 1.42, E.sk, -0.8);
    const g = c.createLinearGradient(x - r * 0.7, y - r * 0.8, x + r * 0.7, y + r * 0.8);
    g.addColorStop(0, css(lit(m, x, y, -0.3, -0.35)));
    g.addColorStop(0.5, css(lit(m, x, y, 0.05, 0.05).map((v: number) => v * 0.8)));
    g.addColorStop(1, css(lit(m, x, y, 0.45, 0.5)));
    disc(c, x, y, r * 1.08, '#040606');
    disc(c, x, y, r * 0.95, g);
    c.save();
    c.translate(x, y);
    c.lineCap = 'butt';
    for (const [o, s, w] of [
      [0.32, 'rgba(255,255,255,.22)', 0.36],
      [0, 'rgba(3,5,6,.92)', 0.34],
    ]) {
      c.save();
      c.translate((o as any) * r * 0.35, (o as any) * r * 0.5);
      c.rotate(a);
      c.strokeStyle = s;
      c.lineWidth = r * (w as any);
      c.beginPath();
      c.moveTo(-r * 0.62, 0);
      c.lineTo(r * 0.62, 0);
      c.moveTo(0, -r * 0.62);
      c.lineTo(0, r * 0.62);
      c.stroke();
      c.restore();
    }
    c.restore();
  };
  const bolt = (c: any, x: number, y: number, r: any, m = STEEL) => {
    disc(c, x + r * 0.45, y + r * 0.6, r * 1.18, 'rgba(0,0,0,.4)');
    ring(c, x, y, r, r * 1.32, IRON, 0.25);
    disc(c, x, y, r * 1.04, '#050707');
    ring(c, x, y, r * 0.72, r * 0.98, m, 0.62);
    const g = c.createLinearGradient(x - r * 0.6, y - r * 0.6, x + r * 0.6, y + r * 0.6);
    g.addColorStop(0, css(lit(m, x, y, -0.12, -0.12)));
    g.addColorStop(1, css(lit(m, x, y, 0.2, 0.2)));
    disc(c, x, y, r * 0.74, g);
    disc(c, x, y, r * 0.44, '#040606');
    c.strokeStyle = css(lit(m, x, y, -0.6, -0.6), 0.7);
    c.lineWidth = r * 0.12;
    c.beginPath();
    c.arc(x, y, r * 0.44, KA + Math.PI - 1.1, KA + Math.PI + 1.1);
    c.stroke();
  };

  /* 管線：由寬到窄疊出圓柱明暗。d 是 Path2D */
  const pipe = (c: any, d: any, r: number, m: any, x: any, y: number, ribs?: any) => {
    c.save();
    c.lineCap = 'butt';
    c.lineJoin = 'round';
    c.save();
    c.translate(r * 0.7, r * 0.9);
    c.strokeStyle = 'rgba(0,0,0,.28)';
    for (const w of [3.2, 2.6, 2]) {
      c.lineWidth = r * w;
      c.stroke(d);
    }
    c.restore();
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      c.save();
      c.translate(-r * 0.3 * t, -r * 0.3 * t);
      c.strokeStyle = css(lit(m, x, y, mix(0.62, -0.5, t), mix(0.62, -0.52, t)));
      c.lineWidth = r * 2 * Math.sqrt(1 - t * t * 0.93);
      c.stroke(d);
      c.restore();
    }
    if (ribs) {
      c.setLineDash(ribs);
      c.lineWidth = r * 2;
      c.strokeStyle = 'rgba(0,0,0,.42)';
      c.stroke(d);
    }
    c.restore();
  };
  const line = (...a: number[]) => {
    const p = new Path2D();
    p.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]);
    return p;
  };
  /* 管夾 */
  const clamp = (c: any, x: number, y: number, w: number, h: number, m = IRON, o = {}) => {
    plate(c, box(x - w / 2, y - h / 2, w, h, 1.5), { m, drop: 6, b: 1.4, ...o });
    screw(c, x - w / 2 + h * 0.42, y, h * 0.2);
    screw(c, x + w / 2 - h * 0.42, y, h * 0.2);
  };
  /* 百葉：每一片是上緣受光的彎板，下面留一道黑縫 */
  const louvre = (c: any, x: number, y: number, w: number, n: number, gap: number, h = gap * 0.62) => {
    for (let i = 0; i < n; i++) {
      const Y = y + i * gap,
        g = c.createLinearGradient(0, Y, 0, Y + gap);
      for (let k = 0; k <= 4; k++)
        g.addColorStop(((k / 4) * h) / gap, css(lit(PAINT, x + w * 0.4, Y, -0.12, mix(-0.92, 0.55, k / 4))));
      g.addColorStop(h / gap + 0.02, 'rgba(0,0,0,.96)');
      g.addColorStop(0.82, 'rgba(0,0,0,.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x + h * 0.6, Y);
      c.lineTo(x + w - h * 0.6, Y);
      c.lineTo(x + w, Y + h * 0.6);
      c.lineTo(x + w, Y + gap);
      c.lineTo(x, Y + gap);
      c.lineTo(x, Y + h * 0.6);
      c.fill();
    }
  };
  /* 刻線：暗溝加上右下緣的反光 */
  const groove = (c: any, d: any, x: number, y: number, k = 1) => {
    c.save();
    c.lineWidth = 1.1 * k;
    c.strokeStyle = 'rgba(2,4,5,.85)';
    c.stroke(d);
    c.translate(0.75 * k, 0.8 * k);
    c.lineWidth = 0.6 * k;
    c.strokeStyle = css(lit(PAINT, x, y, -0.6, -0.65), 0.75);
    c.stroke(d);
    c.restore();
  };
  /* 埋頭鉚釘列：沿線等距，航太蒙皮的做法 */
  const rivets = (c: any, P: any, r = 1.25) => {
    const a = new Path2D(),
      b = new Path2D(),
      e = new Path2D();
    for (const [x, y] of P) {
      a.moveTo(x + r + 0.5, y);
      a.arc(x, y, r + 0.5, 0, PI2);
      b.moveTo(x + r, y);
      b.arc(x, y, r, 0, PI2);
      e.moveTo(x - r * 0.7, y + r * 0.3);
      e.arc(x, y, r * 0.75, Math.PI * 0.9, Math.PI * 1.6);
    }
    c.fillStyle = 'rgba(0,0,0,.6)';
    c.fill(a);
    const [x, y] = P[P.length >> 1] || [0, 0];
    c.fillStyle = css(lit(E.sk, x, y, 0.1, 0.12));
    c.fill(b);
    c.strokeStyle = css(lit(E.sk, x, y, -0.65, -0.65), 0.9);
    c.lineWidth = r * 0.45;
    c.stroke(e);
  };
  const along = (x0: number, y0: number, x1: number, y1?: any, s = 13) => {
    const l = Math.hypot(x1 - x0, y1 - y0),
      n = Math.max(1, Math.round(l / s)),
      o: any[] = [];
    for (let i = 0; i <= n; i++) o.push([mix(x0, x1, i / n), mix(y0, y1, i / n)]);
    return o;
  };
  const around = (x: number, y: number, r: number, a0: number, a1: number, s = 13) => {
    const n = Math.max(1, Math.round(((a1 - a0) * D * r) / s)),
      o: any[] = [];
    for (let i = 0; i <= n; i++) {
      const a = mix(a0, a1, i / n) * D;
      o.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    return o;
  };
  /* 圓形多芯接頭 */
  const plug = (c: any, x: number, y: number, r: number, m = IRON) => {
    disc(c, x + r * 0.4, y + r * 0.5, r * 1.25, 'rgba(0,0,0,.45)');
    ring(c, x, y, r * 0.98, r * 1.18, m, 0.4);
    turned(c, x, y, r * 0.74, r, m);
    c.save();
    c.setLineDash([r * 0.09, r * 0.09]);
    c.strokeStyle = 'rgba(0,0,0,.55)';
    c.lineWidth = r * 0.24;
    c.beginPath();
    c.arc(x, y, r * 0.88, 0, PI2);
    c.stroke();
    c.restore();
    ring(c, x, y, r * 0.6, r * 0.74, m, -0.7);
    disc(c, x, y, r * 0.62, '#050708');
    const g = c.createRadialGradient(x + r * 0.2, y + r * 0.25, 0, x, y, r * 0.6);
    g.addColorStop(0, css(lit(RUB, x, y)));
    g.addColorStop(1, '#030404');
    disc(c, x, y, r * 0.55, g);
  };
  /* 刮痕：一組方向相近的細線 */
  const scratch = (c: any, x: number, y: number, s: number, n = 7, al = 0.14) => {
    const a = R(PI2);
    for (let i = 0; i < n; i++) {
      const b = a + R(-0.12, 0.12),
        l = R(0.2, 1) * s,
        X = x + R(-s, s) * 0.4,
        Y = y + R(-s, s) * 0.4;
      c.strokeStyle = `rgba(205,214,212,${R(0.3, 1) * al})`;
      c.lineWidth = R(0.25, 0.7);
      c.beginPath();
      c.moveTo(X, Y);
      c.lineTo(X + Math.cos(b) * l, Y + Math.sin(b) * l);
      c.stroke();
    }
  };
  /* 焦痕、汙漬 */
  const stain = (c: any, x: number, y: number, r: number, a = 0.6) => {
    const n = Math.ceil(r * 2 * E.dp),
      v = document.createElement('canvas');
    v.width = v.height = n;
    const g = v.getContext('2d')!;
    g.scale(E.dp, E.dp);
    const q = g.createRadialGradient(r, r, 0, r, r, r);
    q.addColorStop(0, '#000');
    q.addColorStop(0.35, 'rgba(0,0,0,.75)');
    q.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, r * 2, r * 2);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = pat(g, 'soot', 1.4, R(200), R(200));
    g.fillRect(0, 0, r * 2, r * 2);
    c.globalAlpha = a;
    c.drawImage(v, x - r, y - r, r * 2, r * 2);
    c.globalAlpha = 1;
  };
  /* 漆塊：先塗色，再讓掉漆磚從邊緣咬回來 */
  const patch = (c: any, p: any, m: any, o = {}) => {
    const q = path(p);
    c.fillStyle = face(c, p, m);
    c.fill(q);
    c.save();
    c.clip(q);
    c.fillStyle = pat(c, 'soot', 1, (o as any).x || 0, 40);
    c.globalAlpha = (o as any).dirt || 0.35;
    c.fill(q);
    c.globalAlpha = 1;
    c.restore();
    wear(c, q, (o as any).wear || 2.4, (o as any).o || 3);
    if ((o as any).all) {
      c.fillStyle = pat(c, 'c3', 1, 11, 60);
      c.fill(q);
    }
  };

  function wall(cv: any, o: any) {
    const { w, h } = o;
    if (!(w > 4 && h > 4)) return { gaugeR: 0, gaugeW: 0, outerR: 0 };
    const [c, dp] = open(cv, w, h, o.dp),
      wx = o.wx || 0,
      wy = o.wy || 0,
      wr = o.horizon ? 0 : o.wr || 0,
      X = o.cols || [],
      en = o.paint == 'enamel',
      lt = (o.light || [0.5, 0.7, 1]).map((v: number) => (en ? v * 0.92 + 0.04 : v * 0.72 + 0.2) ** 1.7);
    env(w, h, { wx, wy, wr, lt, dp, en, sk: en ? ENAMEL : PAINT });
    tiles(dp);
    seed(41);
    const low = h < 480,
      u = wr / 240 > 1 ? 1 + (wr / 240 - 1) * 0.2 : (wr / 240) * (low ? 0.72 : 1),
      Rg = wr + 33.5 * u,
      Wg = 12 * u,
      Rf = wr + 55 * u,
      Rc = wr + 60 * u,
      c0 = X[0] || 0,
      c1 = X[1] || 0;
    c.save();
    if (wr) {
      const q = new Path2D();
      q.rect(0, 0, w, h);
      q.arc(wx, wy, o.solid ? wr - 1 : wr + 8 * u, 0, PI2);
      c.clip(q, 'evenodd');
    }
    c.fillStyle = '#050708';
    c.fillRect(0, 0, w, h);
    c.save();
    if (wr) {
      const q = new Path2D();
      q.rect(-50, -50, w + 100, h + 100);
      q.arc(wx, wy, Rc, 0, PI2);
      c.clip(q, 'evenodd');
    }
    if (X.length) {
      /* 左欄：上下兩塊蒙皮，中間是設備艙 */
      const x1 = c0 - 9,
        va = low ? h * 0.42 : Math.min(258, h * 0.36),
        vb = low ? h * 0.8 : h - 92,
        L = low ? 18 : 24;
      plate(c, box(-20, -20, x1 + 20, va + 18), { tx: -0.03, ty: -0.05, wear: 0.8, o: 1 });
      plate(c, box(-20, vb + 2, x1 + 20, h - vb + 30), { tx: 0.03, ty: 0.05, wear: 0.8, o: 2 });
      plate(c, box(-20, va, x1 + 20, vb - va), { tx: 0.02, ty: -0.02, wear: 0.8, o: 3 });
      bay(c, L, va + 22, x1 - L * 2 + 4, vb - va - 44, low);
      if (!low) {
        rivets(c, along(10, va - 9, x1 - 10, va - 9));
        rivets(c, along(10, vb + 10, x1 - 10, vb + 10));
        rivets(c, along(x1 - 8, 12, x1 - 8, va - 22));
        rivets(c, along(x1 - 8, vb + 23, x1 - 8, h - 6));
      }
      for (const Y of [va + 11, vb - 11]) for (const x of [13, x1 - 12]) screw(c, x, Y, low ? 2.6 : 3.4);
    }
    /* 中欄：外框凸起，內容區是一整片下凹的平靜漆面 */
    {
      const x0 = X.length ? c0 + 9 : -20,
        xe = c1 ? c1 - 14 : w + 20;
      plate(c, box(x0, -20, xe - x0, h + 40), { tx: -0.04, ty: -0.04, b: 2.2, wear: 0.9, o: 4 });
      const a = x0 + (X.length ? 7 : o.horizon ? 28 : 32),
        e = c1 ? xe - 8 : w - (o.horizon ? 8 : low ? 0 : 12),
        ty = o.horizon ? o.head || 104 : low ? 10 : 20,
        q = tray(c, box(a, ty, e - a, h - ty - (o.horizon ? o.foot || 10 : ty), 3, c1 ? 20 : 3, 3, 20), {
          b: low ? 4 : 6,
          sh: low ? 16 : 26,
          fm: PAINT,
          a: 0.8,
        });
      c.fillStyle = 'rgba(5,8,9,.42)';
      c.fill(q);
    }
    /* 右欄：舷窗板 */
    if (c1) {
      const l = c1 + 14,
        ys = wy + Rc * 0.72;
      plate(c, box(l, -20, w - l + 20, ys + 19), { tx: -0.02, ty: -0.05, b: 2.2, wear: 0.9, o: 5 });
      c.save();
      c.beginPath();
      c.rect(l + 2, -20, w, ys + 18);
      c.clip();
      const Rd = Rc + 24 * u;
      drop(c, circ(wx, wy, Rd), 9 * u, 0.55);
      ring(c, wx, wy, Rd - 2 * u, Rd, E.sk, 0.7);
      ring(c, wx, wy, Rc - 2, Rd - 2 * u, E.sk, 0);
      rivets(c, around(wx, wy, Rd - 6 * u, 120, 420, 11.5 * u), 1.3 * u);
      for (const [a, b] of [
        [157, 176],
        [180, 203],
      ])
        band(c, wx, wy, Rc + 8 * u, 5.5 * u, a, b, BONE);
      c.restore();
      plate(c, box(l, ys + 1, w - l + 20, h - ys + 20), { tx: 0.03, ty: 0.04, b: 2.2, wear: 0.9, o: 6 });
      corner(c, l, ys, w, h, wx, wy, Rc, u);
    }
    if (en)
      o.horizon ? calm(c, w * 0.45, 82, w * 0.62, 64) : calm(c, c0 * 0.52, low ? 92 : 128, c0 * 0.6, low ? 118 : 138);
    if (X.length) post(c, c0, h, 0);
    if (c1) post(c, c1, h, 1);
    c.restore();
    if (wr) {
      if (en) spill(c, wx, wy, wr, u, 1);
      port(c, wx, wy, wr, u, Rg, Wg, Rf, Rc);
    }
    c.restore();
    if (o.horizon) lip(c, w, h);
    finish(c, w, h, wx, wy, wr, u);
    if (wr && !en) spill(c, wx, wy, wr, u);
    if (wr) glass(c, wx, wy, wr, u);
    return { gaugeR: Rg, gaugeW: Wg, outerR: Rc };
  }

  /* 設備艙：開口裡看得到帶減重孔的隔框、管線與線束；下半是百葉 */
  function bay(c: any, x: number, y: number, w: number, h: number, low: boolean) {
    if (h < 40) return;
    const v = low ? 0 : Math.min(142, h * 0.4),
      m = h > 470 ? Math.min(170, h * 0.26) : 0,
      H = h - v - (v ? 18 : 0) - (m ? m + 18 : 0),
      K0 = E.key;
    if (m) hatch(c, x, y + H + 18, w, m);
    let q = tray(c, box(x, y, w, H, 12, 3, 12, 3), { b: 3.5, sh: 20, a: 0.9, fm: DEEP });
    const S = E.sk;
    E.sk = PAINT;
    c.save();
    c.clip(q);
    E.key = 0.62;
    E.amb = 0.55;
    // 隔框與減重孔
    const f = box(x - 6, y - 9, w * 0.36, H + 18);
    plate(c, f, { m: PAINT, b: 1.6, drop: 9 });
    const r = w * 0.105,
      k = Math.max(1, Math.round(H / (r * 3.1)));
    for (let i = 0; i < k; i++) {
      const X = x + w * 0.165,
        Y = y + (H * (i + 0.5)) / k;
      ring(c, X, Y, r, r + 3, PAINT, -0.75);
      disc(c, X, Y, r + 0.3, '#030405');
      c.save();
      c.clip(circ(X, Y, r));
      pipe(c, line(X - r * 1.5, Y + r * 1.2, X + r * 1.5, Y - r * 0.4), r * 0.24, HOSE, X, Y);
      inner(c, circ(X, Y, r), r * 1.1, 0.85);
      c.restore();
    }
    rivets(c, along(x + w * 0.325, y + 6, x + w * 0.325, y + H - 4, 10), 1.1);
    // 管線
    const T = (k: number, r: number, m: any, rb?: any) =>
      pipe(c, line(x + w * k, y - 9, x + w * k, y + H + 9), r, m, x + w * k, y + H * 0.4, rb);
    T(0.44, 6.2, HOSE, [1.9, 1.5]);
    T(0.55, 4, STEEL);
    T(0.625, 4, STEEL);
    // 線束：各走各的，再用束帶綁起來
    for (let i = 0; i < 6; i++) {
      const X = x + w * 0.79 + (i - 2.5) * 4.1,
        d = new Path2D();
      d.moveTo(X, y - 9);
      let Y = y - 9;
      while (Y < y + H + 9) {
        d.bezierCurveTo(X + R(-2.5, 2.5), Y + 14, X + R(-2.5, 2.5), Y + 28, X + R(-1, 1), (Y += 42));
      }
      pipe(c, d, 1.9, [HOSE, IRON, HOSE, FIRE, RUB, IRON][i], X, y + H * 0.4);
    }
    for (let Y = y + 18; Y < y + H; Y += 37) {
      const p = box(x + w * 0.79 - 13.5, Y, 27, 4, 1.5);
      drop(c, path(p), 4, 0.6);
      c.fillStyle = face(c, p, RUB);
      c.fill(path(p));
      bevel(c, p, 1, HOSE);
    }
    E.key = 0.8;
    for (let Y = y + H * 0.36; Y < y + H - 10; Y += Math.max(84, H * 0.45)) clamp(c, x + w * 0.54, Y, w * 0.31, 14);
    c.restore();
    E.key = K0;
    E.amb = 1;
    E.sk = S;
    inner(c, q, 18, 0.75);
    if (v) {
      const Y = y + h - v;
      q = tray(c, box(x, Y, w, v, 3, 3, 3, 12), { b: 2.5, sh: 10, a: 0.8 });
      c.save();
      c.clip(q);
      louvre(c, x - 2, Y + 4, w + 4, Math.ceil(v / 11.5), 11.5);
      const p = box(x + w * 0.62, Y, 9, v);
      plate(c, p, { m: BONE, b: 1.6, drop: 7, wear: 1.6 });
      inner(c, q, 13, 0.8);
      c.restore();
    }
  }
  /* 檢修蓋：四角快拆扣，中間是凹進去的拉手 */
  function hatch(c: any, x: number, y: number, w: number, h: number) {
    c.fillStyle = '#050708';
    c.fill(path(box(x - 1.5, y - 1.5, w + 3, h + 3, 11, 4, 11, 4)));
    plate(c, box(x + 1, y + 1, w - 2, h - 2, 10, 3, 10, 3), { tx: -0.05, ty: -0.06, b: 2.4, drop: 4, wear: 1, o: 11 });
    for (const [a, b] of [
      [0.1, 0.13],
      [0.9, 0.13],
      [0.1, 0.87],
      [0.9, 0.87],
    ]) {
      const X = mix(x + 4, x + w - 4, a),
        Y = mix(y + 4, y + h - 4, b);
      ring(c, X, Y, 6, 8, E.sk, -0.7);
      bolt(c, X, Y, 5, IRON);
    }
    const W = w * 0.5,
      H = Math.min(40, h * 0.3),
      X = x + (w - W) / 2,
      Y = y + (h - H) / 2,
      q = tray(c, box(X, Y, W, H, 7), { b: 3, sh: 12, a: 0.9 });
    c.save();
    c.clip(q);
    const d = line(X - 4, Y + H * 0.5, X + W + 4, Y + H * 0.5);
    pipe(c, d, H * 0.15, FIRE, X + W / 2, Y);
    c.restore();
    patch(c, box(X, y + h - 24, W, 6), BONE, { o: 4, wear: 1.1 });
  }
  /* 沿圓弧的漆帶 */
  const band = (c: any, x: number, y: number, r: number, t: number, a: number, b: number, m: any) => {
    const q = new Path2D();
    q.arc(x, y, r + t / 2, a * D, b * D);
    q.arc(x, y, r - t / 2, b * D, a * D, true);
    q.closePath();
    c.fillStyle = css(lit(m, x + Math.cos(((a + b) / 2) * D) * r, y + Math.sin(((a + b) / 2) * D) * r), 0.8);
    c.fill(q);
    c.save();
    c.clip(q);
    c.fillStyle = pat(c, 'soot', 0.8);
    c.globalAlpha = 0.5;
    c.fill(q);
    c.globalAlpha = 1;
    c.restore();
    for (const k of ['c2', 'c3']) {
      c.fillStyle = pat(c, k, 1, 9, 21);
      c.fill(q);
    }
  };
  /* 舷窗板四角 */
  function corner(c: any, l: number, ys: number, w: number, h: number, wx: any, wy: any, Rc: any, u: number) {
    for (const [a, b] of [
      [w - 15, h - 14],
      [l + 13, ys + 15],
    ])
      screw(c, a, b, 3.4);
    rivets(c, along(l + 9, 10, l + 9, ys - 8));
    rivets(c, along(l + 12, h - 9, w - 28, h - 9));
    {
      const x = l + 36 * u,
        y = ys + 42 * u,
        d = new Path2D();
      d.moveTo(x, y);
      d.bezierCurveTo(x - 6 * u, y + 26 * u, l + 2, y + 18 * u, l - 9, y + 66 * u);
      plug(c, x, y, 15 * u);
      pipe(c, d, 5 * u, HOSE, x, y, [2, 1.6]);
      disc(c, x, y, 7 * u, css(lit(IRON, x, y, 0.1, 0.1)));
      ring(c, x, y, 5 * u, 7.4 * u, STEEL, 0.7);
    }
  }
  function post(c: any, x: number, h: number, k: number) {
    const S = E.sk;
    E.sk = PAINT;
    if (k) {
      const p = box(x - 14, -20, 28, h + 40);
      c.fillStyle = '#050708';
      c.fill(path(p));
      pipe(c, line(x - 6, -5, x - 6, h + 5), 3.6, STEEL, x, h * 0.4);
      pipe(c, line(x + 4.5, -5, x + 4.5, h + 5), 4.6, HOSE, x, h * 0.4, [1.8, 1.5]);
      inner(c, path(p), 16, 0.85);
      for (let y = 70; y < h; y += 170) clamp(c, x, y, 26, 13);
    } else {
      const p = box(x - 9, -20, 18, h + 40);
      c.fillStyle = '#050708';
      c.fill(path(p));
      plate(c, box(x - 6, -20, 12, h + 40), { m: IRON, b: 2.5, drop: 5, wear: 0.7, o: 7 });
      c.fillStyle = '#040606';
      c.fillRect(x - 1.2, 0, 2.4, h);
      for (let y = 44; y < h; y += 118) screw(c, x, y, 2.6);
    }
    E.sk = S;
  }
  /* 舷窗框：由外而內 */
  function port(c: any, x: number, y: number, r: number, u: number, Rg: any, Wg: number, Rf: number, Rc: number) {
    const at = (a: number, q: number) => [x + Math.cos(a * D) * q, y + Math.sin(a * D) * q];
    // 窗框投在牆上的影子（右下）與接縫
    c.save();
    const q = new Path2D();
    q.rect(0, 0, E.w, E.h);
    q.arc(x, y, Rc, 0, PI2);
    c.clip(q, 'evenodd');
    drop(c, circ(x, y, Rf), 20 * u, 0.62);
    c.restore();
    disc(c, x, y, Rc + 0.5, '#030405');
    ring(c, x, y, Rc - 0.3, Rc + 1.6 * u, E.sk, -0.75);
    // 外法蘭：上漆，刻度刻在內緣（50 格，每 5 格一長）
    ring(c, x, y, Rf - 2.5 * u, Rf, IRON, 0.75);
    ring(c, x, y, r + 40 * u, Rf - 2.4 * u, PAINT, 0, 1.05);
    wear(c, circ(x, y, Rf), 0.8 * u, 8);
    ring(c, x, y, r + 39.4 * u, r + 41 * u, STEEL, -0.7);
    {
      const d = new Path2D();
      for (let i = 0; i < 50; i++) {
        const a = i * 7.2 - 90,
          [X, Y] = at(a, r + 42 * u),
          [U, V] = at(a, r + (i % 5 ? 45 : 48.5) * u);
        d.moveTo(X, Y);
        d.lineTo(U, V);
      }
      groove(c, d, x - r * 0.7, y - r * 0.7, 1.1 * u);
    }
    for (let i = 0; i < 20; i++) {
      const [X, Y] = at(i * 18 + 9 - 90, r + 48 * u);
      bolt(c, X, Y, 2.9 * u);
    }
    // 溝槽：遊戲在這裡畫完整度
    disc(c, x, y, r + 39.6 * u, '#040607');
    {
      const g = c.createLinearGradient(x + K[0] * r, y + K[1] * r, x - K[0] * r, y - K[1] * r);
      g.addColorStop(0, '#040506');
      g.addColorStop(1, '#101517');
      c.strokeStyle = g;
      c.lineWidth = Wg;
      c.beginPath();
      c.arc(x, y, Rg, 0, PI2);
      c.stroke();
    }
    // 主環：剖面是微微隆起的弧，再疊上車削反光
    ring(c, x, y, r + 25.2 * u, r + 27.6 * u, STEEL, 0.8);
    for (let i = 0; i < 9; i++) {
      const a = r + (11.5 + i * 1.55) * u;
      ring(c, x, y, a, a + 1.6 * u, IRON, mix(-0.42, 0.5, i / 8), 1.15);
    }
    sheen(c, x, y, r + 11.5 * u, r + 25.2 * u);
    {
      const d = new Path2D();
      for (const q of [15.2, 21.6]) {
        d.moveTo(x + r + q * u, y);
        d.arc(x, y, r + q * u, 0, PI2);
      }
      groove(c, d, x - r * 0.7, y - r * 0.7, 1 * u);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * 45 + 22.5) * D;
      c.save();
      c.translate(x + Math.cos(a) * (r + 18.4 * u), y + Math.sin(a) * (r + 18.4 * u));
      c.rotate(a + Math.PI / 2);
      c.fillStyle = '#040506';
      c.strokeStyle = css(lit(STEEL, x + Math.cos(a) * r, y + Math.sin(a) * r, -0.4, -0.4), 0.6);
      c.lineWidth = 0.8 * u;
      c.beginPath();
      c.arc(-4 * u, 0, 1.9 * u, Math.PI / 2, Math.PI * 1.5);
      c.arc(4 * u, 0, 1.9 * u, -Math.PI / 2, Math.PI / 2);
      c.closePath();
      c.stroke();
      c.fill();
      c.restore();
    }
    // 內壁：越往玻璃越深
    for (let i = 0; i < 8; i++) {
      const a = r + (3 + i * 1.08) * u;
      ring(
        c,
        x,
        y,
        a,
        a + 1.2 * u,
        i == 4 ? RUB : IRON,
        [-0.9, -0.88, -0.86, -0.4, -0.2, -0.86, -0.8, -0.7][i],
        [0.12, 0.2, 0.34, 0.7, 0.3, 0.5, 0.8, 1.1][i],
      );
    }
    ring(c, x, y, r + 11.2 * u, r + 12 * u, STEEL, -0.3, 1.3);
    ring(c, x, y, r - 0.4, r + 3.1 * u, RUB, -0.2, 0.5);
    ring(c, x, y, r + 1.3 * u, r + 1.9 * u, RUB, -0.5, 1.6);
    // 壓爪
    for (const a of [148, 212, 328, 32])
      lug(c, x + Math.cos(a * D) * (Rf - 1 * u), y + Math.sin(a * D) * (Rf - 1 * u), a * D, u, a == 212 ? FIRE : IRON);
    c.restore();
  }
  /* 環向拉絲的反光：迎光與背光各一道亮瓣，加上同心細紋 */
  const sheen = (c: any, x: any, y: any, r0: any, r1: number, k = 1) => {
    c.lineWidth = r1 - r0;
    if (c.createConicGradient) {
      const g = c.createConicGradient(KA, x, y),
        n = 60;
      for (let i = 0; i <= n; i++) {
        const q = Math.cos((i / n) * PI2),
          l =
            (q > 0 ? 0.66 : 0.34) * Math.abs(q) ** 22 +
            0.2 * Math.abs(Math.cos((i / n) * PI2 * 1.5 + 0.9)) ** 18 +
            (i % n ? R(-0.03, 0.03) : 0) -
            0.05;
        g.addColorStop(i / n, l > 0 ? `rgba(236,240,232,${l * k})` : `rgba(0,0,0,${-l * 2 * k})`);
      }
      c.strokeStyle = g;
      c.beginPath();
      c.arc(x, y, (r0 + r1) / 2, 0, PI2);
      c.stroke();
    }
    for (let i = 0; i < (r1 - r0) * 3; i++) {
      const a = R(PI2);
      c.strokeStyle = R() < 0.45 ? `rgba(255,255,255,${R(0.02, 0.08)})` : `rgba(0,0,0,${R(0.06, 0.22)})`;
      c.lineWidth = R(0.3, 0.8);
      c.beginPath();
      c.arc(x, y, R(r0, r1), a, a + R(1, 5));
      c.stroke();
    }
  };
  /* 壓爪：橫跨窗框與牆板的小金屬塊 */
  const lug = (c: any, x: number, y: number, a: number, u: number, m: any) => {
    const f = (X: number, Y: number) => [
      x + (X * Math.cos(a) - Y * Math.sin(a)) * u,
      y + (X * Math.sin(a) + Y * Math.cos(a)) * u,
    ];
    plate(c, [f(-11, -13), f(10, -13), f(17, -7), f(17, 7), f(10, 13), f(-11, 13)], {
      m,
      b: 2.2 * u,
      drop: 9 * u,
      wear: m == FIRE ? 1.5 : 0.7,
      o: 9,
    });
    for (const Y of [-7, 7]) {
      const [X, V] = f(1, Y);
      bolt(c, X, V, 3.2 * u);
    }
  };
  /* 手機直立：上緣是帶弧度的窗框下唇 */
  function lip(c: any, w: number, h: any) {
    const s = 20,
      r = ((w * w) / 4 + s * s) / 2 / s,
      x = w / 2,
      y = r + 4;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    const q = new Path2D();
    q.rect(0, 0, w, 60);
    q.arc(x, y, r, 0, PI2);
    c.beginPath();
    c.rect(0, 0, w, 60);
    c.clip();
    c.fill(q, 'evenodd');
    c.restore();
    c.save();
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    E.wr = 0;
    ring(c, x, y, r - 3, r, RUB, 0.6);
    ring(c, x, y, r - 9, r - 3, STEEL, 0.7);
    ring(c, x, y, r - 20, r - 9, IRON, 0);
    ring(c, x, y, r - 22, r - 20, STEEL, -0.7);
    c.restore();
  }
  /* 星球光從窗口灑到周圍的牆上 */
  function spill(c: any, wx: number, wy: number, wr: number, u: number, en?: any) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (!en) {
      const q = new Path2D();
      q.rect(0, 0, E.w, E.h);
      q.arc(wx, wy, wr + 57 * u, 0, PI2);
      c.clip(q, 'evenodd');
    }
    const k = en ? (E.h < 480 ? 0.95 : 1.75) : 1,
      R0 = wr + 50 * u,
      R1 = wr * (en ? 2.4 : 2.05),
      g = c.createRadialGradient(wx, wy, R0, wx, wy, R1);
    for (const [t, a] of [
      [0, 0.2],
      [0.12, 0.13],
      [0.3, 0.065],
      [0.6, 0.02],
      [1, 0],
    ])
      g.addColorStop(t, css(E.lt, a * k));
    c.fillStyle = g;
    c.fillRect(wx - R1, wy - R1, R1 * 2, R1 * 2);
    c.restore();
  }
  /* 整面一次處理：燈帶、深淺、顆粒 */
  function finish(c: any, w: number, h: number, wx: any, wy: any, wr: any, u: number) {
    c.save();
    c.globalCompositeOperation = 'source-atop';
    {
      const g = c.createLinearGradient(0, 0, w * 0.62, h * 1.1);
      for (const [t, a] of [
        [0, 0.12],
        [0.1, 0],
        [0.3, 0],
        [0.38, 0.26],
        [0.47, 0.3],
        [0.53, 0.06],
        [0.66, 0.04],
        [0.74, 0.3],
        [1, 0.45],
      ])
        g.addColorStop(t, `rgba(2,4,5,${a})`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.fillStyle = pat(c, 'cloud', 2.3);
    c.fillRect(0, 0, w, h);
    c.fillStyle = pat(c, 'grain');
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  /* 玻璃：邊緣的影子、玻璃厚度的亮線、兩道很淡的反光 */
  function glass(c: any, x: number, y: number, r: number, u: number) {
    c.save();
    c.clip(circ(x, y, r));
    c.clearRect(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4);
    let g = c.createRadialGradient(x + r * 0.015, y + r * 0.02, r * 0.82, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.6, 'rgba(0,0,0,.12)');
    g.addColorStop(0.9, 'rgba(0,0,0,.42)');
    g.addColorStop(1, 'rgba(0,0,0,.7)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    for (const [q, a, b, l, al] of [
      [0.86, 196, 250, 9, 0.05],
      [0.86, 200, 246, 4, 0.07],
      [0.8, 204, 238, 2.4, 0.07],
    ]) {
      g = c.createLinearGradient(
        x + Math.cos(a * D) * r * q,
        y + Math.sin(a * D) * r * q,
        x + Math.cos(b * D) * r * q,
        y + Math.sin(b * D) * r * q,
      );
      g.addColorStop(0, 'rgba(226,238,240,0)');
      g.addColorStop(0.35, `rgba(226,238,240,${al})`);
      g.addColorStop(0.7, `rgba(226,238,240,${al * 0.7})`);
      g.addColorStop(1, 'rgba(226,238,240,0)');
      c.strokeStyle = g;
      c.lineWidth = l * u;
      c.beginPath();
      c.arc(x, y, r * q, a * D, b * D);
      c.stroke();
    }
    c.strokeStyle = css(
      E.lt.map((v: number) => v * 0.6 + 0.3),
      0.3,
    );
    c.lineWidth = 1.1 * u;
    c.beginPath();
    c.arc(x, y, r - 3.5 * u, 0.1, 1.9);
    c.stroke();
    c.restore();
  }

  /* ───── 操作件。左緣咬一口圓弧，和艦上其他介面同一個形狀 ───── */
  const flat = (w: number, h: number, dp: any) => env(w, h, { flat: 1, dp, amb: 1.15 });
  /* 帶缺口的外形：k 是比例（h=54 時圓半徑 40） */
  const bitten = (x: number, y: number, w: number, h: number, k: number, ch = 4 * k) => {
    const R0 = 40 * k,
      cx = x - 20 * k,
      cy = y + h / 2,
      dx = Math.sqrt(R0 * R0 - (h * h) / 4),
      a = Math.asin(h / 2 / R0),
      q = new Path2D();
    q.moveTo(cx + dx, y);
    q.lineTo(x + w - ch, y);
    q.lineTo(x + w, y + ch);
    q.lineTo(x + w, y + h - ch);
    q.lineTo(x + w - ch, y + h);
    q.lineTo(cx + dx, y + h);
    q.arc(cx, cy, R0, a, -a, true);
    q.closePath();
    return {
      q,
      cx,
      cy,
      R0,
      p: [
        [cx + dx - 3 * k, y],
        [x + w - ch, y],
        [x + w, y + ch],
        [x + w, y + h - ch],
        [x + w - ch, y + h],
        [cx + dx - 3 * k, y + h],
      ],
    };
  };
  const edges = (c: any, s: any, b: number, m: any, d = 1) => {
    c.save();
    c.clip(s.q);
    const n = s.p.length,
      z = [
        [s.cx, s.p[n - 1][1]],
        [s.cx, s.p[0][1]],
      ];
    bevel(c, [...s.p, ...z], b, m, 0.72 * d, d > 0 ? 0.5 : -0.8);
    ring(c, s.cx, s.cy, s.R0 - 0.5, s.R0 + b, m, -0.72 * d);
    c.restore();
  };
  function button(cv: any, o: any) {
    const { w, h } = o;
    if (!(w > 4 && h > 4)) return o;
    const [c, dp] = open(cv, w, h, o.dp),
      m = o.tone == 'fire' ? FIRE : o.tone == 'white' ? BONE2 : o.paint == 'enamel' ? KEYE : KEY,
      down = o.state == 'down',
      k = h / 54,
      T = Math.max(2, 3 * k),
      y = down ? 2.2 * k + 0.6 : 0.6,
      H = h - T - 1.8;
    flat(w, h, dp);
    tiles(dp);
    seed(w * 7 + h * 3 + (m == FIRE ? 5 : 9));
    // 座孔與鍵身厚度
    const well = bitten(0, 0, w, h, k),
      f = bitten(1.4 * k, y, w - 3 * k, H, (k * H) / h),
      s = bitten(1.4 * k, y + (down ? 1 * k : T), w - 3 * k, H, (k * H) / h);
    c.fillStyle = 'rgba(2,3,4,.82)';
    c.fill(well.q);
    {
      const g = c.createLinearGradient(0, y + H - 2, 0, y + H + T);
      g.addColorStop(0, css(lit(m, 0, 0, 0.1, 0.75).map((v: number) => v * 0.7)));
      g.addColorStop(1, css(lit(m, 0, 0, 0.3, 0.9).map((v: number) => v * 0.3)));
      c.fillStyle = g;
      c.fill(s.q);
    }
    c.save();
    c.clip(f.q);
    {
      const g = c.createLinearGradient(0, y, 0, y + H);
      for (const [t, n] of [
        [0, -0.16],
        [0.3, -0.05],
        [0.75, 0.04],
        [1, 0.16],
      ])
        g.addColorStop(t, css(lit(m, 0, 0, -0.03, n).map((v: number) => v * (down ? 0.8 : 1))));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    // 斜斜的燈光、髒汙、顆粒
    {
      const g = c.createLinearGradient(0, 0, w, h * 1.6);
      g.addColorStop(0, 'rgba(255,255,255,.1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0)');
      g.addColorStop(0.7, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,.2)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.strokeStyle = pat(c, 'soot', 0.8, 30, 10);
    c.globalAlpha = m == BONE2 ? 0.1 : 0.13;
    for (const v of [3, 6, 10, 15]) ((c.lineWidth = v * k), c.stroke(f.q));
    c.globalAlpha = 1;
    c.restore();
    if (m == FIRE && w > 200) {
      const d = new Path2D();
      for (let i = 0; i < 4; i++) {
        const x = w - (13 + i * 5) * k;
        d.moveTo(x, y + 9 * k);
        d.lineTo(x, y + H - 9 * k);
      }
      c.save();
      c.lineWidth = 1.8 * k;
      c.strokeStyle = 'rgba(40,8,0,.75)';
      c.stroke(d);
      c.translate(1.2 * k, 0);
      c.lineWidth = 0.8 * k;
      c.strokeStyle = 'rgba(255,190,150,.55)';
      c.stroke(d);
      c.restore();
    }
    wear(c, f.q, (m == KEY ? 0.6 : 0.95) * Math.max(0.8, k), (h % 7) + 3, m == KEYE ? 'e' : 'c');
    edges(c, f, 1.7 * k, m);
    c.save();
    c.clip(f.q);
    for (let i = 0; i < w / 70; i++)
      scratch(c, R(w * 0.1, w), y + (R() < 0.5 ? R(5) : H - R(5)), 16 * k, 4, m == BONE2 ? 0.0 : 0.22);
    if (down) {
      const g = c.createLinearGradient(0, y, 0, y + 9 * k);
      g.addColorStop(0, 'rgba(0,0,0,.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.fillStyle = pat(c, 'grain');
    c.fillRect(0, 0, w, h);
    c.restore();
    return o;
  }
  /* 凹槽：清單列與縮圖的底座。bite:false 是直邊 */
  function slot(cv: any, o: any) {
    const { w, h } = o;
    if (!(w > 4 && h > 4)) return o;
    const [c, dp] = open(cv, w, h, o.dp),
      k = Math.min(1.2, h / 54);
    flat(w, h, dp);
    tiles(dp);
    seed(w + h);
    const s =
      (o.bite ?? w > h * 2)
        ? bitten(0.5, 0.5, w - 1, h - 1, h / 54, 4 * k)
        : {
            q: path(box(0.5, 0.5, w - 1, h - 1, 5 * k, 2, 5 * k, 2)),
            p: box(0.5, 0.5, w - 1, h - 1, 5 * k, 2, 5 * k, 2),
          };
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [t, v] of [
      [0, 0.35],
      [0.3, 0.62],
      [1, 0.95],
    ])
      g.addColorStop(t, css(lit(DEEP, 0, 0).map((q: number) => q * v)));
    c.fillStyle = g;
    c.fill(s.q);
    c.save();
    c.clip(s.q);
    for (const [x, y, a] of [
      [0, 1, 0.75],
      [1, 0, 0.5],
    ]) {
      const r = 13 * k,
        g = c.createLinearGradient(0, 0, x * r, y * r);
      for (let i = 0; i <= 5; i++) g.addColorStop(i / 5, `rgba(0,0,0,${a * (1 - i / 5) ** 1.8})`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.restore();
    if ((s as any).R0) {
      edges(c, s, 1.5, PAINT, -1);
    } else bevel(c, s.p, 1.5, PAINT, -0.75, -0.7);
    c.save();
    c.clip(s.q);
    c.fillStyle = pat(c, 'grain');
    c.fillRect(0, 0, w, h);
    c.restore();
    return o;
  }
  /* 滑桿：握把與溝槽 */
  function fader(cv: any, o: any) {
    const { w, h } = o,
      [c, dp] = open(cv, w, h, o.dp);
    flat(w, h, dp);
    tiles(dp);
    seed(5);
    const W = w - 2.5,
      H = h - 3,
      p = box(0.8, 0.6, W, H, 2.4),
      q = path(p);
    c.fillStyle = 'rgba(0,0,0,.5)';
    c.save();
    c.translate(1.5, 2.2);
    c.fill(q);
    c.restore();
    c.fillStyle = '#050607';
    c.lineWidth = 1;
    c.strokeStyle = '#050607';
    c.stroke(q);
    const g = c.createLinearGradient(0.8, 0, 0.8 + W, 0);
    for (const [t, n] of [
      [0, -0.5],
      [0.2, -0.12],
      [0.34, 0.4],
      [0.5, 0.02],
      [0.66, -0.42],
      [0.8, 0.1],
      [1, 0.5],
    ])
      g.addColorStop(t, css(lit(STEEL, 0, 0, n, -0.05).map((v: number) => v * 0.9)));
    c.fillStyle = g;
    c.fill(q);
    for (let y = 5; y < H - 3; y += 2.6) {
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.fillRect(2.4, y, W - 3.2, 0.9);
      c.fillStyle = 'rgba(255,255,255,.13)';
      c.fillRect(2.4, y + 0.9, W - 3.2, 0.6);
    }
    bevel(c, p, 1.3, STEEL, 0.75, 0.5);
    const x = 0.8 + W / 2;
    c.fillStyle = 'rgba(0,0,0,.7)';
    c.fillRect(x - 1.7, 2, 3.4, H - 2.8);
    c.fillStyle = css(lit(FIRE, 0, 0).map((v: number) => v * 1.2));
    c.fillRect(x - 1.1, 2.4, 2.2, H - 3.6);
    c.save();
    c.clip(q);
    c.fillStyle = pat(c, 'grain');
    c.fillRect(0, 0, w, h);
    c.restore();
    return o;
  }
  function rail(cv: any, o: any) {
    const { w, h } = o;
    if (!(w > 20 && h > 4)) return o;
    const [c, dp] = open(cv, w, h, o.dp);
    flat(w, h, dp);
    tiles(dp);
    seed(6);
    const t = Math.min(7, h * 0.3),
      y = h / 2 - t / 2,
      r = t / 2,
      cap = (e: number) => {
        const q = new Path2D();
        q.arc(3 + r, h / 2, r + e, Math.PI / 2, Math.PI * 1.5);
        q.arc(w - 3 - r, h / 2, r + e, -Math.PI / 2, Math.PI / 2);
        q.closePath();
        return q;
      };
    {
      const d = new Path2D(),
        n = 20;
      for (let i = 0; i <= n; i++) {
        const x = mix(8, w - 8, i / n);
        d.moveTo(x, h / 2 + t * 0.5 + 4);
        d.lineTo(x, h / 2 + t * 0.5 + (i % 5 ? 6.5 : 9));
      }
      groove(c, d, 0, 0, 0.9);
    }
    {
      const g = c.createLinearGradient(0, y - 1.5, 0, y + t + 1.5);
      g.addColorStop(0, css(lit(PAINT, 0, 0, 0.1, 0.75).map((v: number) => v * 0.6)));
      g.addColorStop(0.5, css(lit(PAINT, 0, 0)));
      g.addColorStop(1, css(lit(STEEL, 0, 0, -0.1, -0.7)));
      c.fillStyle = g;
      c.fill(cap(1.4));
    }
    {
      const g = c.createLinearGradient(0, y, 0, y + t);
      g.addColorStop(0, '#020303');
      g.addColorStop(0.7, '#0a0d0e');
      g.addColorStop(1, '#1a2022');
      c.fillStyle = g;
      c.fill(cap(0));
    }
    return o;
  }
  /* 指示燈：畫布邊長 r*6，中央是燈 */
  function lamp(cv: any, o: any) {
    const r = o.r,
      S = r * 6,
      [c, dp] = open(cv, S, S, o.dp),
      x = S / 2;
    flat(S, S, dp);
    if (o.on) {
      const g = c.createRadialGradient(x, x, r * 0.8, x, x, S / 2);
      for (const [t, a] of [
        [0, 0.5],
        [0.2, 0.26],
        [0.5, 0.08],
        [1, 0],
      ])
        g.addColorStop(t, `rgba(255,86,24,${a})`);
      c.fillStyle = g;
      c.fillRect(0, 0, S, S);
    } else disc(c, x + r * 0.2, x + r * 0.35, r * 1.5, 'rgba(0,0,0,.3)');
    ring(c, x, x, r * 1.02, r * 1.42, STEEL, 0.6);
    ring(c, x, x, r * 0.92, r * 1.08, IRON, -0.8);
    disc(c, x, x, r * 0.96, '#050404');
    const g = c.createRadialGradient(x - r * 0.1, x - r * 0.15, 0, x, x, r * 0.92);
    for (const [t, v] of o.on
      ? [
          [0, '#fff0dc'],
          [0.28, '#ffb27a'],
          [0.6, '#ff5a1c'],
          [1, '#a82a04'],
        ]
      : [
          [0, '#3a1a10'],
          [0.6, '#22100b'],
          [1, '#0d0706'],
        ])
      g.addColorStop(t, v);
    disc(c, x, x, r * 0.9, g);
    c.strokeStyle = o.on ? 'rgba(255,236,214,.5)' : 'rgba(214,226,226,.4)';
    c.lineWidth = r * 0.14;
    c.beginPath();
    c.arc(x, x, r * 0.66, KA - 0.5, KA + 0.5);
    c.stroke();
    return { size: S };
  }
  /* 圓形旋鈕：base＝搖桿座（凹盤）、fire／dark／white＝按鈕帽 */
  function knob(cv: any, o: any) {
    const S = o.w,
      [c, dp] = open(cv, S, S, o.dp),
      x = S / 2,
      r = S * 0.43,
      m = o.tone == 'fire' ? FIRE : o.tone == 'white' ? BONE : KEY;
    flat(S, S, dp);
    tiles(dp);
    seed(S);
    if (o.tone == 'base') {
      disc(c, x + 1, x + 2, r * 1.12, 'rgba(0,0,0,.35)');
      ring(c, x, x, r * 0.95, r * 1.12, KEY, 0.45);
      ring(c, x, x, r * 0.86, r * 0.95, IRON, -0.7);
      const g = c.createRadialGradient(x, x * 1.1, 0, x, x, r * 0.88);
      g.addColorStop(0, 'rgba(38,46,49,.82)');
      g.addColorStop(0.7, 'rgba(16,21,23,.85)');
      g.addColorStop(1, 'rgba(4,6,7,.92)');
      disc(c, x, x, r * 0.87, g);
      c.save();
      c.strokeStyle = 'rgba(214,224,221,.5)';
      c.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(x, x);
        c.rotate((i * Math.PI) / 2);
        c.beginPath();
        c.moveTo(-4, -r * 0.7);
        c.lineTo(0, -r * 0.78);
        c.lineTo(4, -r * 0.7);
        c.stroke();
        c.restore();
      }
      c.restore();
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) * Math.PI) / 4;
        screw(c, x + Math.cos(a) * r * 1.035, x + Math.sin(a) * r * 1.035, 2.1);
      }
      return;
    }
    disc(c, x + 1.5, x + 3, r * 1.1, 'rgba(0,0,0,.45)');
    ring(c, x, x, r * 0.93, r * 1.09, IRON, 0.5);
    disc(c, x, x, r * 0.95, '#050708');
    const p: any[] = [],
      q = circ(x, x, r * 0.92);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * PI2;
      p.push([x + Math.cos(a) * r * 0.92, x + Math.sin(a) * r * 0.92]);
    }
    c.fillStyle = face(c, p, m);
    c.fill(q);
    wear(c, q, 1.1, 3);
    ring(c, x, x, r * 0.8, r * 0.92, m, 0.62);
    if (o.tone == 'dark' && o.grip) {
      c.save();
      c.clip(circ(x, x, r * 0.72));
      for (let i = 0; i < 4; i++) ring(c, x, x, r * (0.18 + i * 0.15), r * (0.24 + i * 0.15), m, 0.6);
      c.restore();
    }
  }
  /* 防爆葉片：尖端在左上角、夾角 45° 的厚鋼板。斜邊是咬合的前緣，漆一條火控橘 */
  function blade(cv: any, o: any) {
    const L = o.len,
      H = L * Math.SQRT1_2,
      [c, dp] = open(cv, L, H, o.dp),
      s = Math.SQRT1_2;
    env(L, H, { dp, key: 1.15, amb: 1.1 });
    tiles(dp);
    seed(23);
    const P = (u: number, v: number) => [u * s + v * s, u * s - v * s],
      edge = (a: number, b: number, v0: number, v1: number) => [P(a, v0), P(b, v0), P(b, v1), P(a, v1)];
    const body = [
      [3, 1],
      [L, 1],
      [L, H],
      [H - 2.6, H],
    ];
    plate(c, body, { m: PAINT, drop: 0, b: 4, wear: 2.2 });
    c.save();
    c.clip(path(body));
    const st = L * 0.2;
    for (let i = 1; i < 5; i++) {
      const u = st * i * 1.02;
      groove(c, line(u * 1.02, 0, u * 0.72, u * 0.72), u, u * 0.4, 1.6);
    }
    plate(
      c,
      [
        [L * 0.24, L * 0.035],
        [L * 0.62, L * 0.035],
        [L * 0.56, L * 0.17],
        [L * 0.29, L * 0.17],
      ],
      { m: DEEP, drop: 7, b: 2.5, wear: 1.4 },
    );
    louvre(c, L * 0.31, L * 0.055, L * 0.09, 6, L * 0.016);
    c.fillStyle = face(c, edge(L * 0.03, L * 1.4, 9, 20), FIRE);
    c.fill(path(edge(L * 0.03, L * 1.4, 9, 20)));
    wear(c, path(edge(L * 0.03, L * 1.4, 9, 20)), 3.4, 2);
    groove(c, line(...P(0, 28), ...P(L * 1.4, 28)), L * 0.3, L * 0.3, 1.5);
    rivets(c, along(...(P(L * 0.09, 38) as [number, number]), ...(P(L * 1.3, 38) as [number, number]), 24), 2);
    rivets(c, along(L * 0.1, 13, L, 13, 24), 2);
    for (const [u, v] of [
      [0.2, 0.03],
      [0.45, 0.05],
      [0.75, 0.06],
      [1.02, 0.07],
    ])
      bolt(c, ...(P(L * u, L * v + 36) as [any, any, any]), 7 as any);
    for (let i = 0; i < 9; i++) scratch(c, L * R(0.1, 0.95), L * R(0.03, 0.6), L * 0.07, 8, 0.2);
    stain(c, L * 0.1, L * 0.05, L * 0.12, 0.3);
    stain(c, L * 0.6, L * 0.32, L * 0.16, 0.22);
    // 下緣被前一片壓住，留一道陰影；斜邊受光
    {
      const g = c.createLinearGradient(0, 0, 0, L * 0.09);
      g.addColorStop(0, 'rgba(0,0,0,.72)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, L, L * 0.09);
    }
    c.restore();
  }
  return { wall, button, slot, fader, rail, lamp, knob, blade };
})();
