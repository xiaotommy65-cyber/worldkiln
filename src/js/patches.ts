/* 任務臂章：29 枚成就標記，全部以程式「繡」出來。
   每塊色面由一排排真的針腳組成（掃描線與輪廓求交點），所以邊緣有線腳、方向可以逐塊指定。
   用法：sewing()(id,on) 取得圖片網址。on 為假時是尚未縫上臂章的絨布底座。
   繡一枚要幾萬個座標，所以平常在背景執行緒繡（ui.ts 的 stitch）。sewing 整個會轉成文字丟過去，裡面不能用到函式外的東西。
   新增一枚：在 patchSet 加一列 {d 輪廓, c 邊線色, g 底布色, a 圖樣, o 壓在邊線上的圖樣}。座標都在 100×100 內。 */
export function sewing() {
  const K = '#0b0f11',
    W = '#f1f5f4',
    F = '#ff4f14',
    T = '#1f4a45',
    S = '#8d9a9b',
    Y = '#e2b878',
    G = '#9cc7d6',
    V = '#6a5bd0',
    N = '#33496b';
  const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
    mix = (a: string, b: any, t: number) => {
      b = rgb(b);
      return (
        '#' +
        rgb(a)
          .map((v, i) =>
            Math.round(v + (b[i] - v) * t)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')
      );
    };
  const n1 = (v: number) => +v.toFixed(1),
    rad = (a: number) => (a * Math.PI) / 180,
    pol = (x: number, y: number, r: number, a: number) => [x + r * Math.cos(rad(a)), y + r * Math.sin(rad(a))];
  const rnd = (i: number) => {
    const v = Math.sin(i * 127.1 + 11.7) * 43758.5;
    return v - Math.floor(v);
  };
  /* 路徑攤平成折線。只認絕對座標的 M L C Q Z */
  const P = (d: string) => {
    if (typeof d !== 'string') return d;
    const out: any[] = [];
    let p: any;
    for (const [, c, s] of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
      const v = (s.match(/-?[\d.]+/g) || []).map(Number);
      if (c === 'M') {
        out.push((p = [[v[0], v[1]]]));
        v.splice(0, 2);
      }
      if (c === 'Z') {
        (p as any)!.z = 1;
        continue;
      }
      if (c === 'M' || c === 'L') for (let i = 0; i < v.length; i += 2) p.push([v[i], v[i + 1]]);
      else
        for (let i = 0, k = c === 'C' ? 6 : 4; i < v.length; i += k) {
          const a = p![p.length - 1],
            q = v.slice(i, i + k);
          for (let j = 1; j <= 14; j++) {
            const t = j / 14,
              u = 1 - t;
            p.push(
              k === 6
                ? [0, 1].map(
                    m => u * u * u * a[m] + 3 * u * u * t * q[m] + 3 * u * t * t * q[2 + m] + t * t * t * q[4 + m],
                  )
                : [0, 1].map(m => u * u * a[m] + 2 * u * t * q[m] + t * t * q[2 + m]),
            );
          }
        }
    }
    return out;
  };
  const D = (s: any) =>
    typeof s === 'string'
      ? s
      : s
          .map((p: any) => 'M' + p.map((q: any) => n1(q[0]) + ' ' + n1(q[1])).join('L') + (p.z === 0 ? '' : 'Z'))
          .join('');
  /* 造形：橢圓（弧）、圓角多邊形、極座標輪廓、變形 */
  const O = (x: number, y: any, rx: any, ry = rx, rot = 0, a = 0, b = 360) => {
    const k = Math.max(6, Math.ceil(Math.abs(b - a) / 8)),
      c = Math.cos(rad(rot)),
      s = Math.sin(rad(rot)),
      full = Math.abs(b - a) >= 360,
      p: any[] = [];
    for (let i = 0; i < k + (full ? 0 : 1); i++) {
      const t = rad(a + ((b - a) * i) / k),
        u = rx * Math.cos(t),
        v = ry * Math.sin(t);
      p.push([x + u * c - v * s, y + u * s + v * c]);
    }
    (p as any).z = full ? 1 : 0;
    return [p];
  };
  const R = (q: any, r: number) =>
    q
      .map((b: any, i: number) => {
        const a = q[(i + q.length - 1) % q.length],
          c = q[(i + 1) % q.length],
          to = (e: number[]) => {
            const l = Math.hypot(e[0] - b[0], e[1] - b[1]),
              k = Math.min(r, l / 2) / l;
            return n1(b[0] + (e[0] - b[0]) * k) + ' ' + n1(b[1] + (e[1] - b[1]) * k);
          };
        return (i ? 'L' : 'M') + to(a) + 'Q' + n1(b[0]) + ' ' + n1(b[1]) + ' ' + to(c);
      })
      .join('') + 'Z';
  const polar = (x: number, y: number, f: any) => {
    const p: any[] = [];
    for (let a = 0; a < 360; a += 3) p.push(pol(x, y, f(a), a));
    (p as any).z = 1;
    return [p];
  };
  const M = (s: any, x: number, y: number, k = 1, rot = 0) => {
    const c = Math.cos(rad(rot)) * k,
      d = Math.sin(rad(rot)) * k;
    return P(s).map((p: any) => {
      const q = p.map(([u, v]: any) => [x + u * c - v * d, y + u * d + v * c]);
      q.z = p.z;
      return q;
    });
  };
  const burst = (x: number, y: number, l: any, v: number) => {
    const p: any = [];
    l.forEach(([a, r]: any, i: number) => {
      const n = l[(i + 1) % l.length][0] + (i === l.length - 1 ? 360 : 0);
      p.push(pol(x, y, r, a), pol(x, y, v, (a + n) / 2));
    });
    (p as any).z = 1;
    return [p];
  };
  const dk = (c: string, t = 0.42) => mix(c, '#000000', c === K ? 0.6 : c === W ? t * 0.65 : t);
  /* 緞面繡：把色面填滿平行的線。w 線向角度；o.p 針距、o.L 太長的線分段（席紋）、o.s 陰影 0 = 平貼底布 */
  const sew = (s: any, col: string, w = 0, o = {}) => {
    w = ((((w + 90) % 180) + 180) % 180) - 90;
    const ps = P(s),
      p = (o as any).p || 1.5,
      L = (o as any).L || 13,
      c = Math.cos(rad(w)),
      d = Math.sin(rad(w)),
      e = ps.map((q: any) => q.map(([x, y]: any) => [x * c + y * d, y * c - x * d])),
      ys = e.flat().map((q: any) => q[1]),
      lo = Math.max(Math.min(...ys), -105),
      hi = Math.min(Math.max(...ys), 145);
    let t = '',
      i = 0;
    const at = (x: number, y: number) => n1(x * c - y * d) + ' ' + n1(x * d + y * c);
    for (let y = lo + p * 0.45; y < hi; y += p, i++) {
      const xs: any[] = [];
      for (const q of e)
        for (let j = 0; j < q.length; j++) {
          const a = q[j],
            b = q[(j + 1) % q.length];
          if (a[1] <= y !== b[1] <= y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      xs.sort((a, b) => a - b);
      for (let j = 0; j + 1 < xs.length; j += 2) {
        let a = xs[j] + p * 0.3 - rnd(i + j) * 0.35,
          b = xs[j + 1] - p * 0.3 + rnd(i + j + 0.5) * 0.35;
        if (b - a < 0.2) {
          if (xs[j + 1] - xs[j] > 0.7) t += 'M' + at((a + b) / 2, y) + 'h0';
          continue;
        }
        t += 'M' + at(a, y);
        for (let k = Math.ceil((a + 2) / L - (i % 3) / 3) * L + ((i % 3) * L) / 3; k < b - 2; k += L)
          t += 'L' + at(k - 0.55, y) + 'M' + at(k + 0.55, y);
        t += 'L' + at(b, y);
      }
    }
    const z = D(ps),
      h = c < 0 ? -1 : 1;
    return (
      ((o as any).s === 0 ? '' : `<path d="${z}" transform="translate(.7 1.1)" fill="#000" opacity=".42"/>`) +
      `<path d="${z}" fill="${dk(col)}"/><path d="${t}" stroke="${col}" stroke-width="${n1(p * 0.84)}"/><path d="${t}" transform="translate(${n1(d * 0.3 * h)} ${n1(-c * 0.3 * h)})" stroke="${col === K ? '#5b6b70' : '#fff'}" stroke-width=".35" opacity=".3"/>`
    );
  };
  /* 沿線取樣：每隔 p 一針，切線用前後各 1.6 平滑，轉角的針腳才會散開成扇形 */
  const walk = (s: any, p: number, m = 1.6) =>
    P(s).flatMap((q: any) => {
      const v = q.z ? [...q, q[0]] : q,
        a = [0];
      for (let i = 1; i < v.length; i++) a.push(a[i - 1] + Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]));
      const len = a[a.length - 1],
        n = Math.max(1, Math.round(len / p));
      const at = (t: number) => {
        t = q.z ? (t + len) % len : Math.min(len, Math.max(0, t));
        let i = 1;
        while (i < a.length - 1 && a[i] < t) i++;
        const k = (t - a[i - 1]) / (a[i] - a[i - 1] || 1);
        return [v[i - 1][0] + (v[i][0] - v[i - 1][0]) * k, v[i - 1][1] + (v[i][1] - v[i - 1][1]) * k];
      };
      return Array.from({ length: q.z ? n : n + 1 }, (_, i) => {
        const t = (i * len) / n,
          b = at(t - m),
          c = at(t + m),
          l = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
        return [...at(t), (c[0] - b[0]) / l, (c[1] - b[1]) / l, i / n];
      });
    });
  /* 斜針繡帶：線條與邊線都用它。w 可給 [頭,尾] 漸細 */
  const rope = (s: any, w: any, col: string, o = {}) => {
    const p = (o as any).p || 1.5,
      sl = (o as any).k ?? 0.8,
      q = (o as any).q || walk(s, p),
      seg = (f: number, g: number) =>
        q
          .map(([x, y, a, b, t]: any) => {
            const h = (w[0] ? w[0] + (w[1] - w[0]) * t : w) / 2,
              m = (k: number) => n1(x + b * h * k + a * sl * k) + ' ' + n1(y - a * h * k + b * sl * k);
            const u = (-0.55 * b + 0.83 * a) * 0.45;
            return 'M' + m(u * g + f) + 'l' + n1(-2 * f * (b * h + a * sl)) + ' ' + n1(2 * f * (a * h - b * sl));
          })
          .join(''),
      t = seg(0.86, 0);
    return (
      ((o as any).s === 0
        ? ''
        : `<path d="${t}" transform="translate(.7 1.1)" stroke="#000" stroke-width="${n1(p * 1.3)}" opacity=".42"/>`) +
      `<path d="${t}" stroke="${dk(col, 0.5)}" stroke-width="${n1(p * 1.35)}"/><path d="${t}" stroke="${col}" stroke-width="${n1(p * 0.84)}"/><path d="${seg(0.42, 1)}" stroke="#fff" stroke-width="${n1(p * 0.28)}" opacity="${(o as any).h || 0.4}"/>`
    );
  };
  /* 法式結粒：一條路徑畫完一整群點 */
  const dots = (l: any, w: number, col: string) => {
    const t = l.map((q: any) => 'M' + n1(q[0]) + ' ' + n1(q[1]) + 'h0').join('');
    return (
      `<path d="${t}" transform="translate(.4 .6)" stroke="#000" stroke-width="${w}" opacity=".5"/><path d="${t}" stroke="${col}" stroke-width="${w}"/>` +
      (w > 2
        ? `<path d="${t}" transform="translate(${n1(-w * 0.12)} ${n1(-w * 0.14)})" stroke="#fff" stroke-width="${n1(w * 0.32)}" opacity=".45"/>`
        : '')
    );
  };
  /* 平針：軌道、虛線 */
  const run = (s: any, w: any, col: any, da = '3 2') => {
    const t = D(s);
    return `<path d="${t}" transform="translate(.4 .6)" stroke="#000" stroke-width="${w}" stroke-dasharray="${da}" opacity=".45"/><path d="${t}" stroke="${col}" stroke-width="${w}" stroke-dasharray="${da}"/>`;
  };
  /* 遠看的船：一枚墨線鑲邊的飛鏢 */
  const dartship = (x: number, y: number, k: any, rot: any, a = W, b = S) => {
    const h = (u: number) => M(`M0 -15L${2.8 * u} -5L${3.4 * u} 0L${10 * u} 8L${3.4 * u} 6L0 9Z`, x, y, k, rot),
      l = h(-1),
      r = h(1),
      t = D(l) + D(r);
    return (
      `<path d="${t}" fill="${K}" stroke="${K}" stroke-width="3"/>` +
      sew(r, b, rot + 90, { p: 1.2, s: 0 }) +
      sew(l, a, rot + 90, { p: 1.2, s: 0 }) +
      dots([M([[[0, 1.5]]], x, y, k, rot)[0][0]], 3.2 * k, F)
    );
  };
  /* 自家的船：兩根軌道砲夾著環形窯爐，船頭朝上 */
  const ship = (x: number, y: number, k: any, rot: any, hull = W, ring = S, glow = F) => {
    const m = (s: string) => M(s, x, y, k, rot),
      p = Math.max(1.1, Math.min(1.5, k * 1.2));
    return (
      sew(m('M-4.5 5L4.5 5L6 15L-6 15Z'), ring, rot, { p }) +
      sew(m('M-7.6 2L-7.6 -21L-5.6 -27L-2.6 -24L-2.6 2ZM7.6 2L7.6 -21L5.6 -27L2.6 -24L2.6 2Z'), hull, rot, { p }) +
      sew(m('M-13 6L-13 -5L-9 -9L-6 -4L-6 6ZM13 6L13 -5L9 -9L6 -4L6 6Z'), hull, rot, { p }) +
      sew(O(x, y, 5.5 * k), K, rot, { p, s: 0 }) +
      rope(O(x, y, 7.2 * k), 4.2 * k, ring, { p }) +
      (k > 0.8 ? rope(O(x, y, 4 * k), 1.6 * k, glow, { p: 1.2, s: 0 }) : dots([[x, y]], 4 * k, glow))
    );
  };
  const rock = (x: number, y: number, k: any, rot: any, a = S) =>
    sew(M('M-9 -3L-4 -9L5 -8L10 -1L7 7L-1 9L-8 6Z', x, y, k, rot), a, rot + 20) +
    (k > 0.4 ? sew(M('M-9 -3L-4 -9L5 -8L1 -3L-4 0Z', x, y, k, rot), mix(a, W, 0.62), rot + 80, { s: 0 }) : '') +
    (k > 0.6 ? sew(M('M10 -1L7 7L-1 9L1 2L5 -1Z', x, y, k, rot), mix(a, K, 0.5), rot - 40, { s: 0 }) : ''); // 亮面朝 rot-115°

  /* ── 輪廓 ── */
  const sec = (x: number, y: number, r: number, q: number, a: any, b: any) => {
    const p = [...O(x, y, q, q, 0, a, b)[0], ...(r ? O(x, y, r, r, 0, b, a)[0] : [[x, y]])];
    (p as any).z = 1;
    return [p];
  };
  const cut = [-48, 82, 190],
    bite = polar(50, 50, (a: number) => {
      let r = 45;
      for (const b of cut) {
        const t = rad(a - b),
          q = 12 * 12 - 45 * 45 * Math.sin(t) ** 2;
        if (q > 0 && Math.cos(t) > 0) r = Math.min(r, 45 * Math.cos(t) - Math.sqrt(q));
      }
      return r;
    });
  /* 裂成兩半的圓：左半往左上、右半往右下錯開，兩端各留一個缺口 */
  const split = (() => {
    const p = [...O(45, 46, 41, 41, 0, 96, 276)[0], [53, 17], ...O(55, 54, 41, 41, 0, -84, 96)[0], [47, 84]];
    (p as any).z = 1;
    return [p];
  })();
  const lens = polar(50, 50, (a: number) => {
    const t = rad(a + 14),
      e = 1 / Math.hypot(Math.cos(t) / 47, Math.sin(t) / 13);
    return Math.max(35, e);
  });
  /* 兩圓相減的弦月 */
  const moon = (x: number, y: number, r: number, X: number, Y: number, q: number) => {
    const d = Math.hypot(X - x, Y - y),
      b = (Math.atan2(Y - y, X - x) * 180) / Math.PI,
      t = (Math.acos((r * r + d * d - q * q) / (2 * r * d)) * 180) / Math.PI,
      u = (Math.acos((q * q + d * d - r * r) / (2 * q * d)) * 180) / Math.PI,
      p = [
        ...O(x, y, r, r, 0, b + t + 4, b + 360 - t - 4)[0],
        ...O(X, Y, q, q, 0, b + 180 + u - 5, b + 180 - u + 5)[0],
      ];
    (p as any).z = 1;
    return [p];
  };
  const J = (s: any) => M(s, 55, 40, 0.93, -38); // 閃擊用的斜向座標：+x 是船頭方向
  const fan = (a: number, r: number) => pol(50, 86, r, -90 + a);

  const patchSet = {
    /* 點火：船頭兩根軌道砲之間爆出第一發，砲彈衝出臂章 */
    spark: {
      d: 'M11 22Q10 8 24 10Q38 11 50 5Q62 11 76 10Q90 8 89 22L89 46C89 70 72 86 56 93Q50 96 44 93C28 86 11 70 11 46Z',
      c: W,
      g: T,
      a: () => {
        const f = [
          [-90, 52],
          [-58, 45],
          [-31, 42],
          [-5, 37],
          [22, 30],
          [158, 30],
          [185, 37],
          [211, 42],
          [238, 45],
        ];
        return (
          sew(burst(50, 48, f, 24), F, 90) +
          sew(
            burst(
              50,
              46,
              f.map(([a, r]) => [a, r * 0.64]),
              15,
            ),
            Y,
            90,
          ) +
          ship(50, 82, 1.75, 0, K)
        );
      },
      o: () =>
        sew('M41.5 48C41.5 34 45.5 12 50 .5C54.5 12 58.5 34 58.5 48Q50 60 41.5 48Z', K, 90) +
        sew('M43.5 47C43.5 34 47 15 50 4C53 15 56.5 34 56.5 47Q50 56 43.5 47Z', W, 90, { s: 0 }),
    },
    /* 穿心：星球被一道光從地核貫穿，切口露出地函與核心 */
    core: {
      d: R(
        [
          [50, 4],
          [90, 27],
          [90, 73],
          [50, 96],
          [10, 73],
          [10, 27],
        ],
        12,
      ),
      c: F,
      g: K,
      a: () =>
        sew(O(54, 45, 31), T, -30) +
        sew('M27 36C32 22 42 15 51 15C54 22 46 25 45 30C42 37 35 35 33 42C29 47 25 45 27 36Z', Y, 20) +
        sew('M66 74C62 66 70 63 75 61C78 55 82 53 85 55C84 64 76 72 66 74Z', Y, 20) +
        sew(M('M-36 -9L31 -9L31 9L-36 9Z', 54, 45, 1, -52), F, 38, { s: 0 }) +
        sew(O(54, 45, 18), F, 38, { s: 0 }) +
        sew(O(54, 45, 11.5), Y, 38, { s: 0 }) +
        rope('M91 -2L26 81', 8, K) +
        rope('M91 -2L30 76', 5.5, W, { s: 0 }) +
        dots(
          [
            [20, 28],
            [27, 20],
            [80, 70],
            [72, 83],
            [62, 86],
          ],
          1.7,
          W,
        ),
      o: () =>
        sew(
          burst(
            26,
            81,
            [
              [52, 16],
              [92, 17],
              [128, 18],
              [166, 21],
              [206, 17],
              [262, 12],
              [355, 12],
            ],
            13,
          ),
          Y,
          -52,
        ) +
        sew(
          burst(
            27,
            80,
            [
              [80, 13],
              [128, 14],
              [176, 13],
              [262, 8],
              [355, 8],
            ],
            8,
          ),
          W,
          -52,
          { s: 0 },
        ) +
        rock(36, 95, 0.4, 30) +
        rock(7, 70, 0.44, 0) +
        rock(12, 94, 0.52, 60),
    },
    /* 千瘡百孔：正好十個洞，三個開在臂章邊緣上 */
    core10: {
      d: bite,
      c: Y,
      g: T,
      a: () =>
        sew(O(50, 50, 50), T, -20, { s: 0 }) +
        rope('M0 34Q40 52 100 26', 7, mix(T, G, 0.45), { s: 0 }) +
        rope('M0 66Q50 88 100 52', 10, mix(T, G, 0.28), { s: 0 }) +
        rope('M20 8Q50 20 80 6', 4, mix(T, G, 0.28), { s: 0 }) +
        [
          [40, 32, 10, 9.5, 0],
          [60, 55, 13.5, 13, 0],
          [27, 58, 6.5, 8.5, -14],
          [60, 20, 5.5, 4, 8],
          [39, 77, 7.5, 6, 16],
          [84, 48, 3.5, 6, -4],
          [73, 79, 5, 4, -46],
        ]
          .map(
            ([x, y, r, q, a]) =>
              sew(O(x, y, r + 2.6, q + 2.6, a), F, 40) +
              rope(O(x, y, r + 1.2, q + 1.2, a, 20, 130), 1.6, Y, { s: 0 }) +
              sew(O(x - 0.3, y - 0.3, r, q, a), K, 40, { s: 0 }),
          )
          .join('') +
        dots(
          [
            [37, 28],
            [44, 35],
            [56, 50],
            [65, 58],
            [58, 62],
            [27, 56],
          ],
          1.8,
          W,
        ),
    },
    /* 首次擊毀：連臂章本身都裂成兩半 */
    break1: {
      d: split,
      c: W,
      g: F,
      a: () =>
        sew(O(50, 50, 50), F, 0, { s: 0 }) +
        sew('M64 0L54 22L64 36L49 51L58 66L38 100L26 100L42 64L34 50L49 34L42 20L46 0Z', W, 0, { s: 0 }) +
        sew('M42 0L38 22L45 33L29 49L38 64L22 100L-5 100L-5 0Z', T, -35) +
        sew(
          'M6 40C12 32 18 34 22 28C28 22 34 20 38 22L45 33L31 47C24 46 24 54 16 54C10 54 6 48 6 40ZM18 66C24 62 30 64 32 70L28 82C22 82 16 74 18 66Z',
          Y,
          30,
          { s: 0 },
        ) +
        sew('M68 0L60 21L70 36L55 51L64 67L42 100L105 100L105 0Z', T, -35) +
        sew(
          'M70 36L58 48C64 52 72 48 78 54C86 58 92 52 91 44C86 42 84 34 76 34ZM62 86C64 76 76 72 82 74C80 84 72 92 62 92Z',
          Y,
          30,
          { s: 0 },
        ),
    },
    /* 王牌：十個戰果漆在船身兩側 */
    break10: {
      d: 'M46 9Q50 1 54 9C64 24 91 40 91 62C91 77 79 83 70 80Q67 80 68 84L69 88Q70 94 64 94L36 94Q30 94 31 88L32 84Q33 80 30 80C21 83 9 77 9 62C9 40 36 24 46 9Z',
      c: F,
      g: W,
      a: () => {
        const l = [
          [32.5, 38],
          [25, 46],
          [33, 50],
          [17.5, 55],
          [25, 59.5],
        ].flatMap(([x, y]) => [
          [x, y],
          [100 - x, y],
        ]);
        return (
          rope('M50 62L50 22', [2.6, 1.4], F, { s: 0 }) +
          ship(50, 69, 1.5, 0, K, S) +
          sew('M44 80L56 80L60 100L40 100Z', F, 90) +
          sew('M47.5 80L52.5 80L54 100L46 100Z', Y, 90, { s: 0 }) +
          l.map(([x, y]) => sew(O(x, y, 3.9), F, -50)).join('') +
          `<path d="${l.map(([x, y]) => `M${x - 2} ${y + 2.6}L${x + 2} ${y - 2.6}`).join('')}" stroke="${K}" stroke-width="1.7"/>`
        );
      },
    },
    /* 小行星帶：碎石繞著恆星成環，近大遠小 */
    break50: {
      d: R(
        [
          [24, 9],
          [54, 4],
          [74, 14],
          [95, 36],
          [90, 64],
          [77, 77],
          [66, 95],
          [34, 92],
          [23, 79],
          [5, 62],
          [11, 35],
        ],
        7,
      ),
      c: S,
      g: K,
      a: () => {
        const at = (a: number, q = 1) =>
            M([[[36 * q * Math.cos(rad(a)), 25 * q * Math.sin(rad(a))]]], 49, 47, 1, -24)[0][0],
          B = mix(Y, F, 0.25),
          one = ([a, k, c = S]: any) => {
            const [x, y] = at(a);
            return rock(x, y, k, (Math.atan2(45 - y, 49 - x) * 180) / Math.PI + 115, c);
          };
        return (
          dots(
            Array.from({ length: 40 }, (_, i) => at(i * 9 + 4, 1.1 + rnd(i) * 0.32)),
            1.6,
            S,
          ) +
          [
            [178, 0.8, B],
            [206, 0.58],
            [230, 0.46, Y],
            [252, 0.4],
            [273, 0.38, B],
            [295, 0.44],
            [319, 0.55, Y],
            [345, 0.72],
          ]
            .map(one)
            .join('') +
          sew(O(49, 45, 12.5), F, -24) +
          sew(O(47.5, 43.5, 7.5), Y, -24, { s: 0 }) +
          [
            [17, 0.95, Y],
            [143, 1.05],
            [56, 1.2],
            [100, 1.4, B],
          ]
            .map(one)
            .join('')
        );
      },
    },
    /* 五種都試過：五型星球各取一瓣，拼成一顆被擊碎的球 */
    five: {
      d: R(
        [0, 1, 2, 3, 4].map(i => pol(50, 53, 49, -90 + 72 * i)),
        11,
      ),
      c: W,
      g: K,
      a: () => {
        const s = { s: 0 },
          w = (i: number, c: string, t: number, ...l: any) => {
            const m = -90 + 72 * i,
              [x, y] = pol(50, 53, 4.5, m);
            return (
              sew(sec(x, y, 2, 33, m - 34, m + 34), c, m + t) +
              l.map(([r, q, a, b, c, t]: any) => sew(sec(x, y, r, q, m + a, m + b), c, m + t, s)).join('')
            );
          };
        return (
          w(0, T, 90) +
          sew(
            'M34 22C40 18 46 20 50 18C54 22 48 26 52 30C52 36 46 38 43 32C40 28 34 30 34 22ZM58 26C62 22 68 24 68 28C64 34 58 32 58 26Z',
            Y,
            0,
            s,
          ) +
          w(1, F, 90) +
          sew('M61 49L64 39L72 31L77 38L72 46ZM79 41L85 49L85 56L75 51L74 47ZM63 53L70 50L79 57L78 61Z', K, 20, s) +
          w(2, G, 0, [2, 33, -34, -14, W, 0], [14, 33, 2, 18, W, 30]) +
          w(3, S, 90) +
          sew('M22 74L46 66L44 84L30 90Z', mix(S, K, 0.35), 30, s) +
          [
            [36, 66, 3.8],
            [29, 76, 2.6],
            [43, 77, 5],
          ]
            .map(q => sew(O(...(q as [any, any, any])), K, 30, s))
            .join('') +
          w(4, Y, 90, [10, 15, -34, 34, '#a9612f', 90], [21, 28, -34, 34, '#a9612f', 90]) +
          sew(O(24, 51, 4, 2.6, -70), F, 0, s)
        );
      },
    },
    /* 十八般武藝：八種武器像兵器架一樣張成扇形 */
    arms: {
      d: R([...[-38, -19, 0, 19, 38].map(a => fan(a, 79)), [66, 80], [65, 94], [35, 94], [34, 80]], 11),
      c: Y,
      g: T,
      a: () => {
        const L = (a: number, p: number, q: number) => {
            const l = [fan(a, p), fan(a, q)];
            (l as any).z = 0;
            return [l];
          },
          h = (a: any, r: number, f: any) => {
            const [x, y] = fan(a, r);
            return rope(L(a, 8, r - 3), 2.2, K) + f((s: any) => M(s, x, y, 1, a), x, y, a);
          };
        return (
          rope(L(12, 10, 73), [3, 8.5], F) +
          rope(L(12, 10, 72), [1, 3], W, { s: 0 }) +
          h(
            -32,
            60,
            (m: any, _x: any, _y: any, a: any) =>
              sew(m('M0 -13L7.5 -4L5.5 8L0 13L-5.5 8L-7.5 -4Z'), G, a) +
              sew(m('M0 -13L7.5 -4L5.5 8L0 13Z'), W, a + 60, { s: 0 }),
          ) +
          h(
            -10,
            59,
            (m: any, _x: any, _y: any, a: any) =>
              sew(m('M-5 6L-5 -4Q-4.5 -11 0 -15Q4.5 -11 5 -4L5 6L9 13L-9 13Z'), W, a) +
              sew(m('M-5 -4Q-4.5 -11 0 -15Q4.5 -11 5 -4Z'), F, a + 90, { s: 0 }),
          ) +
          h(32, 60, (_m: any, x: any, y: any) => rope(O(x, y, 7), 5, F) + sew(O(x, y, 5), K, 0, { s: 0 })) +
          h(-23, 37, (m: any, _x: any, _y: any, a: number) => sew(m('M0 -18L4 -8L4 8L-4 8L-4 -8Z'), S, a + 90)) +
          h(23, 40, (_m: any, x: any, y: any) => rock(x, y, 0.95, 20, Y)) +
          h(
            -1,
            35,
            (_m: any, x: any, y: any, a: any) => rope(O(x, y, 8.5, 4, a + 55), 1.8, W) + sew(O(x, y, 5), V, a),
          ) +
          rope(O(50, 85, 7), 5, W) +
          sew(O(50, 85, 4), K, 0, { s: 0 })
        );
      },
    },
    /* 冷熱交擊：火舌往下、冰稜往上，咬在一起 */
    ice: {
      d: R(
        [
          [50, 3],
          [97, 50],
          [50, 97],
          [3, 50],
        ],
        8,
      ),
      c: F,
      c2: [G, (_x: any, y: number) => y > 50],
      g: K,
      a: () =>
        sew('M-5 -5L105 -5L105 40L92 60L80 40L72 62L58 34L50 58L38 36L27 64L18 42L8 58L-5 40Z', F, 90) +
        sew('M22 -5L78 -5L74 40L66 30L58 20L50 44L42 22L28 48Z', Y, 90, { s: 0 }) +
        sew('M-5 105L-5 70L8 66L17 52L26 74L37 44L49 70L60 42L71 72L81 50L92 68L105 70L105 105Z', G, 60) +
        sew(
          'M17 52L26 74L24 105L16 105ZM37 44L49 70L46 105L36 105ZM60 42L71 72L68 105L60 105ZM81 50L92 68L88 105L82 105Z',
          W,
          -60,
          { s: 0 },
        ),
    },
    /* 閃擊：船已經飛出去了，星球才剛被切開；外圈是秒針刻度 */
    fast: {
      d: R(
        J([
          [
            [54, 0],
            [-38, -42],
            [-29, 0],
            [-38, 42],
          ],
        ])[0],
        9,
      ),
      c: W,
      g: F,
      a: () =>
        [-19, -11, 11, 19].map(v => rope(J(`M-50 ${v * 1.6}L20 ${v * 0.45}`), 2.6, Y, { s: 0 })).join('') +
        sew(J(sec(1, -2.5, 0, 19, 180, 360)), T, -38) +
        sew(J('M-11 -10C-8 -18 0 -20 8 -17C6 -12 0 -13 -2 -8C-5 -6 -11 -6 -11 -10Z'), G, 52, { s: 0 }) +
        sew(J(sec(-7, 2.5, 0, 19, 0, 180)), T, -38) +
        sew(J('M-20 6C-12 6 -8 8 -8 13C-12 17 -20 14 -20 6Z'), G, 52, { s: 0 }) +
        sew(J('M40 0L-50 -5L-50 5Z'), W, -38),
      o: () => dartship(...(J([[[33, 0]]])[0][0] as [number, number]), 1.55, 52, W, S),
    },
    /* 一器之功：就一根棒子 */
    solo: {
      d: 'M45 9Q50 4 55 9C92 34 92 66 55 91Q50 96 45 91C8 66 8 34 45 9Z',
      c: S,
      g: F,
      a: () =>
        sew(
          burst(
            50,
            68,
            [
              [-172, 40],
              [-150, 34],
              [-130, 44],
              [-108, 36],
              [-90, 20],
              [-72, 36],
              [-50, 44],
              [-30, 34],
              [-8, 40],
            ],
            15,
          ),
          Y,
          90,
        ) +
        sew(O(50, 112, 46), K, 0) +
        sew(O(50, 69, 13, 4), W, 0, { s: 0 }) +
        rope('M50 72L50 -4', [8, 13], K) +
        rope('M50 73L50 -4', [3, 8], W, { s: 0 }) +
        rope('M42 74L32 80L27 78M58 74L66 82L75 80M50 77L47 86L51 92', 1.7, F, { s: 0 }),
    },
    /* 重來一次：拿針線把裂開的星球縫回去 */
    again: {
      d: R(M('M-40 -40L40 -40L40 40L-40 40Z', 50, 50, 1, -8)[0], 13),
      c: Y,
      g: G,
      a: () =>
        sew(O(48, 51, 33), T, -25) +
        sew(
          'M20 45C22 30 34 21 45 20C48 26 38 32 38 38C34 46 28 44 26 52C22 54 19 51 20 45ZM56 82C52 72 60 66 68 66C72 60 76 58 79 62C76 72 68 80 56 82Z',
          Y,
          25,
          { s: 0 },
        ) +
        sew('M58 18L54 28L60 38L49 49L50 59L38 71L32 82L35 83L42 74L54 61L54 52L67 40L63 29L70 23Z', K, 0, { s: 0 }) +
        [
          [43, 44, 62, 55],
          [40, 54, 60, 62],
          [35, 64, 54, 72],
          [28, 72, 47, 82],
        ]
          .map(q => rope(`M${q[0]} ${q[1]}L${q[2]} ${q[3]}`, 3.8, F))
          .join(''),
      o: () =>
        rope('M62 55C74 60 70 74 79 70C84 67 84 62 80 57', 2, F) +
        sew(M('M-2.5 -14Q-2.7 -18 0 -18Q2.7 -18 2.5 -14L1.8 16L0 26L-1.8 16Z', 74.5, 43, 1, -20), W, 70, { p: 1.2 }) +
        sew(M('M-.9 -14L.9 -14L.8 -8L-.8 -8Z', 74.5, 43, 1, -20), K, 70, { s: 0 }),
    },
    /* 百億熄燈：城市燈火沿著夜面一路熄滅 */
    lights: {
      d: moon(48, 50, 44, 84, 34, 35),
      c: G,
      g: K,
      a: () => {
        const h: any = [];
        for (let i = 0; i < 14; i++)
          for (let j = 0; j < 3; j++) {
            const p = pol(48, 50, 35 - j * 10.5 + rnd(i * 3 + j) * 5, 290 - i * 18.5 - j * 9 + rnd(i * 5 + j) * 9);
            if (Math.hypot(p[0] - 84, p[1] - 34) > 42) h.push([...p, i]);
          }
        const on = (a: number, b: number) => h.filter((p: any) => p[2] >= a && p[2] < b),
          net = (l: any, c: string, w: number) => {
            const t: any = [];
            l.forEach((p: number[], i: number) =>
              l.forEach((q: number[], j: number) => {
                if (j > i && Math.hypot(p[0] - q[0], p[1] - q[1]) < 14.5) {
                  const s = [p, q];
                  (s as any).z = 0;
                  t.push(s);
                }
              }),
            );
            return run(t, w, c, '0 2.3');
          },
          by = (l: any) => l.flatMap(([x, y]: any, i: number) => [0, 1, 2].map(j => pol(x, y, 3.3, j * 120 + i * 47)));
        return (
          sew(M('M50 -10L100 -10L100 34L52 44L44 52L34 49L24 54L14 50L-10 54L-10 -10Z', 0, 0), mix(Y, K, 0.72), -30, {
            s: 0,
          }) +
          rope(O(48, 50, 40, 40, 0, 60, 310), 3, T, { s: 0 }) +
          net(on(6, 14), mix(S, K, 0.55), 1.3) +
          dots(on(7, 14), 3.2, mix(S, K, 0.68)) +
          net(on(0, 7), F, 1.8) +
          dots(by(on(0, 6)), 2, W) +
          dots(on(6, 7), 4, F) +
          dots(on(0, 6), 5, Y)
        );
      },
    },
    /* 離家：家鄉縮成背後的一顆小球，前方是別人的太陽 */
    star: {
      d: 'M42 9Q50 1 58 9C78 32 90 56 95 78Q97 90 85 91C62 95 38 95 15 91Q3 90 5 78C10 56 22 32 42 9Z',
      c: F,
      g: T,
      a: () =>
        sew(O(52, 26, 50), mix(T, Y, 0.18), 0, { s: 0 }) +
        sew(O(52, 26, 37), mix(T, Y, 0.42), 0, { s: 0 }) +
        sew(O(52, 26, 25), Y, 0) +
        sew(O(52, 26, 18), F, 0, { s: 0 }) +
        rope('M22 80C50 92 80 78 67 56', [1.5, 5], W) +
        dartship(63.5, 47, 1.3, -24) +
        sew(O(22, 79, 10), G, 30) +
        sew('M14 73Q21 66 28 71Q24 78 17 80Z', W, -30, { s: 0 }) +
        dots(
          [
            [84, 83],
            [78, 70],
            [50, 72],
            [36, 64],
            [62, 87],
          ],
          1.8,
          W,
        ),
    },
    /* 橫渡銀河：一道躍遷從這一頭跨到那一頭 */
    far: {
      d: O(50, 50, 46, 31, -14),
      c: W,
      g: K,
      a: () => {
        const arm = (a: number, k: number) => {
          const p: any[] = [];
          for (let i = 0; i <= 24; i++) {
            const t = i / 24,
              q = pol(0, 0, 8 + t * 32 * k, a + t * 230);
            p.push([q[0], q[1] * 0.55]);
          }
          (p as any).z = 0;
          return M([p], 50, 54, 1, -14);
        };
        return (
          sew(O(50, 54, 40, 22, -14), mix(K, T, 0.7), -14, { s: 0 }) +
          rope(arm(20, 1), [7, 3], S) +
          rope(arm(200, 1), [7, 3], S) +
          rope(arm(110, 0.9), [5, 2], Y) +
          rope(arm(290, 0.9), [5, 2], Y) +
          sew(O(50, 54, 12, 8, -14), Y, -14) +
          sew(O(50, 53, 7, 5, -14), W, -14, { s: 0 })
        );
      },
      o: () => rope('M13 62C22 14 64 3 84 32', 4, F) + sew(O(13, 63, 4.5), W, 0) + dartship(84, 35, 1.25, 148),
    },
    /* 深淵邊緣 */
    /* 不夜城：整片高樓的燈一格一格亮著，頭頂一道火線劈下來 */
    city: {
      d: R(
        [
          [8, 30],
          [50, 4],
          [92, 30],
          [92, 84],
          [50, 97],
          [8, 84],
        ],
        9,
      ),
      c: Y,
      g: K,
      a: () =>
        [
          [12, 58, 13],
          [25, 44, 12],
          [37, 62, 10],
          [47, 34, 13],
          [60, 52, 11],
          [71, 42, 11],
          [82, 60, 10],
        ]
          .map(
            ([x, y, w], i) =>
              sew(
                [
                  [
                    [x, y],
                    [x + w, y],
                    [x + w, 100],
                    [x, 100],
                  ],
                ].map(p => (((p as any).z = 1), p)),
                i % 2 ? T : S,
                90,
                { s: i % 2 ? 0.6 : 0.3 },
              ) +
              dots(
                [
                  [x + w * 0.32, y + 7],
                  [x + w * 0.68, y + 7],
                  [x + w * 0.32, y + 15],
                  [x + w * 0.68, y + 23],
                  [x + w * 0.32, y + 31],
                ],
                1.5,
                Y,
              ),
          )
          .join('') +
        rope('M66 4L55 20L61 23L51 36', 5, F) +
        rope('M66 4L55 20L61 23L51 36', 1.6, W, { s: 0 }),
    },
    hole: {
      d: lens,
      c: F,
      g: K,
      a: () => {
        const sp = (a: number, r: number, w: number[], c: string) => {
          const p: any[] = [];
          for (let i = 0; i <= 34; i++) p.push(pol(50, 50, r - (r - 18) * (i / 34) ** 0.7, a + i * 7));
          (p as any).z = 0;
          return rope([p], w, c, { s: 0 });
        };
        return (
          [0, 120, 240]
            .map(a => sp(a, 46, [8, 2.5], F) + sp(a + 45, 46, [5, 2], Y) + sp(a + 85, 46, [2.5, 1.2], W))
            .join('') +
          sew(O(50, 50, 17.5), K, -14, { s: 0 }) +
          rope(O(50, 50, 18), 2.4, W, { s: 0 }) +
          rope(O(50, 45, 45, 13, -14, 6, 174), 7, F) +
          rope(O(50, 43.5, 44, 11.5, -14, 10, 170), 3, W, { s: 0 })
        );
      },
    },
    /* 宇宙燈塔：兩道光柱把脈衝一格一格送出去 */
    pulsar: {
      d: R(
        [
          ...[-29, 0, 29].map(a => pol(50, 50, 47, a - 52)),
          ...[38, 64, 90, 116, 142].map(a => pol(50, 50, 28, a - 52)),
          ...[151, 180, 209].map(a => pol(50, 50, 47, a - 52)),
          ...[218, 244, 270, 296, 322].map(a => pol(50, 50, 28, a - 52)),
        ],
        7,
      ),
      c: V,
      g: K,
      a: () =>
        [
          [10, 16],
          [15, 23],
        ]
          .map(([r, q], i) =>
            [38, 218]
              .map(a => {
                const [x, y] = pol(50, 50, r, a);
                return rope(O(x, y, r + 1, q * 0.62, a), i ? 1.5 : 2.2, i ? mix(V, G, 0.35) : G, { s: 0 });
              })
              .join(''),
          )
          .join('') +
        [-52, 128]
          .map(a =>
            [
              [4, 22, W],
              [25, 31, V],
              [34, 40, W],
              [43, 52, V],
            ]
              .map(([r, q, c]: any) => sew(sec(50, 50, r, q, a - 22, a + 22), c, a + 90))
              .join(''),
          )
          .join('') +
        sew(O(50, 50, 8.5), W, 38) +
        rope(O(50, 50, 8.5), 1.6, V, { s: 0 }),
    },
    /* 光刃出鞘：機甲頭盔居中，一刀斜斜劈開整塊臂章 */
    blade: {
      d: R(
        [
          [20, 12],
          [50, 4],
          [80, 12],
          [93, 46],
          [74, 84],
          [50, 97],
          [26, 84],
          [7, 46],
        ],
        9,
      ),
      c: W,
      g: K,
      a: () =>
        sew(M('M-60 -30L60 -30L60 0L-60 0Z', 50, 50, 1, -36), mix(T, K, 0.45), -36, { s: 0 }) +
        sew('M41 30L36 8L45 24ZM59 30L64 8L55 24Z', F, 90) +
        sew('M33 36L42 25L58 25L67 36L69 56L60 74L50 79L40 74L31 56Z', W, 90) +
        sew('M33 46L49 52L49 58L36 55ZM67 46L51 52L51 58L64 55Z', F, 0, { s: 0 }) +
        sew('M43 64L57 64L54 74L46 74Z', K, 90, { s: 0 }) +
        sew('M46 25L54 25L53 42L47 42Z', T, 90, { s: 0 }),
      o: () => rope('M3 84C34 72 70 46 97 12', [1.5, 8], G) + rope('M6 82C36 70 70 45 95 14', [0.6, 3], W, { s: 0 }),
    },
    /* 空中獵手：展翅俯衝的猛禽側臉，爪下是敵機 */
    ace: {
      d: R(
        [
          [50, 2],
          [96, 24],
          [88, 70],
          [50, 98],
          [12, 70],
          [4, 24],
        ],
        10,
      ),
      c: F,
      g: T,
      a: () =>
        sew(O(50, 46, 37), mix(T, Y, 0.22), 0, { s: 0 }) +
        sew(
          'M52 46C40 30 22 20 5 21C10 26 12 29 13 33C10 33 8 33 6 33C11 38 15 40 18 42C16 43 14 43 12 43C20 50 30 54 42 56Z',
          W,
          28,
        ) +
        sew('M48 44C38 32 26 26 14 26C22 32 30 42 44 52Z', S, 28, { s: 0 }) +
        sew(
          'M50 46C58 28 74 16 95 17C90 23 88 27 87 31C90 31 92 31 94 31C89 37 86 39 83 41C85 42 87 42 89 42C82 50 72 55 58 57Z',
          W,
          -28,
        ) +
        sew('M54 44C62 32 72 24 86 22C78 30 70 42 56 52Z', S, -28, { s: 0 }) +
        sew('M42 44C46 38 58 38 62 45L60 60L52 71L43 60Z', S, 90) +
        sew('M38 46C36 34 44 27 54 28C62 29 66 34 66 41C62 41 58 43 56 49C50 53 42 52 38 46Z', W, 0) +
        sew('M58 33C68 32 75 37 74 49C70 43 65 42 58 43Z', Y, 0) +
        sew('M46 33L61 37L59 40L48 38Z', K, 0, { s: 0 }) +
        dots([[55, 40]], 3, F) +
        sew('M50 72L55 79L74 74L60 86L54 87L50 94L46 87L40 86L26 74L45 79Z', F, 0) +
        rope('M46 64L42 76M55 64L59 76', 3, Y),
    },
    /* 連環擊落：一道彈鏈串起越炸越大的爆點 */
    chain: {
      d: R(
        [
          [6, 40],
          [50, 4],
          [94, 40],
          [84, 90],
          [16, 90],
        ],
        12,
      ),
      c: Y,
      g: K,
      a: () =>
        rope('M20 78C30 74 34 66 43 62C54 57 56 46 66 38', [5, 2.5], T) +
        [
          [23, 77, 8, 5],
          [42, 63, 12, 7],
          [65, 40, 20, 9],
        ]
          .map(
            ([x, y, r, m], i) =>
              sew(
                burst(
                  x,
                  y,
                  Array.from({ length: m }, (_, k) => [(k * 360) / m + i * 23, k % 2 ? r * 0.8 : r]),
                  r * 0.55,
                ),
                F,
                i * 40,
              ) +
              sew(
                burst(
                  x,
                  y,
                  Array.from({ length: m }, (_, k) => [(k * 360) / m + i * 23 + 180 / m, r * 0.62]),
                  r * 0.34,
                ),
                Y,
                i * 40,
                { s: 0 },
              ) +
              sew(O(x, y, r * 0.24), W, 0, { s: 0 }),
          )
          .join('') +
        dots(
          [
            [28, 48],
            [36, 42],
            [74, 70],
            [66, 76],
            [80, 60],
          ],
          2.4,
          Y,
        ),
    },
    /* 攻破防線：長槍從下方刺穿聯邦的艦徽，盾面從中間裂開 */
    fort: {
      d: R(
        [
          [10, 8],
          [90, 8],
          [94, 52],
          [50, 98],
          [6, 52],
        ],
        11,
      ),
      c: Y,
      g: K,
      a: () =>
        sew('M20 20L47 20L41 38L50 50L43 66L45 80L28 64L17 50Z', N, 78) +
        sew('M53 20L80 20L83 50L72 64L55 80L52 66L59 52L50 40Z', N, -78) +
        sew('M22 28L44 28L41 36L23 36ZM56 28L79 28L80 36L52 36Z', W, 0, { s: 0 }) +
        sew('M24 48L42 48L45 54L28 57ZM58 48L77 48L73 57L57 54Z', Y, 0, { s: 0 }),
      o: () =>
        rope('M27 98L64 30', [6, 4], S) +
        sew('M76 6L74 34L66 31L54 32Z', F, 118) +
        sew('M76 6L66 31L54 32Z', W, 118, { s: 0 }) +
        dots(
          [
            [36, 24],
            [84, 42],
            [38, 62],
            [66, 70],
          ],
          2.6,
          F,
        ),
    },
    /* 五星淪陷：五枚駐軍標記排成弧，全部被一刀劃過；下面是斷成兩截的旗艦 */
    fort5: {
      d: R(
        [
          [8, 22],
          [50, 3],
          [92, 22],
          [88, 80],
          [50, 97],
          [12, 80],
        ],
        10,
      ),
      c: F,
      g: N,
      a: () =>
        [
          [20, 40],
          [34, 28],
          [50, 23],
          [66, 28],
          [80, 40],
        ]
          .map(([x, y]) => sew(M('M0 -8.500L8.500 0L0 8.500L-8.500 0Z', x, y), Y, 45))
          .join('') +
        sew('M14 62L30 55L46 57L42 63L48 69L40 74L24 72Z', S, 6) +
        sew('M54 66L51 60L58 55L74 60L88 70L70 75L55 74Z', S, 16) +
        sew('M22 63L40 62L40 65L22 66ZM60 63L78 69L77 71L60 67Z', K, 6, { s: 0 }) +
        sew(
          burst(
            50,
            66,
            [
              [20, 11],
              [80, 8],
              [135, 12],
              [190, 8],
              [245, 13],
              [310, 9],
            ],
            5,
          ),
          F,
          40,
        ),
      o: () => rope('M9 47C30 24 66 15 93 32', [1.2, 4.5], W, { s: 0 }),
    },
    /* 全身而退：護盾完好的船從爆炸中心飛出來 */
    clean: {
      d: R(
        [
          [24, 6],
          [76, 6],
          [96, 50],
          [76, 94],
          [24, 94],
          [4, 50],
        ],
        14,
      ),
      c: G,
      g: K,
      a: () =>
        sew(
          burst(
            30,
            70,
            [
              [10, 24],
              [50, 17],
              [85, 25],
              [130, 18],
              [170, 26],
              [215, 17],
              [255, 24],
              [310, 18],
            ],
            13,
          ),
          F,
          30,
        ) +
        sew(
          burst(
            30,
            70,
            [
              [30, 14],
              [100, 13],
              [175, 15],
              [245, 13],
              [315, 14],
            ],
            8,
          ),
          Y,
          30,
          { s: 0 },
        ) +
        sew(O(59, 41, 27), mix(T, G, 0.12), 0, { s: 0 }) +
        rope(O(59, 41, 28), 3.6, G) +
        rope('M40 24C48 15 62 12 72 18', 1.6, W, { s: 0 }),
      o: () => dartship(59, 41, 1.7, -38),
    },
    /* 亂石穿行：船從兩排石頭中間側身鑽過去 */
    belt: {
      d: R(
        [
          [14, 8],
          [86, 8],
          [96, 50],
          [86, 92],
          [14, 92],
          [4, 50],
        ],
        12,
      ),
      c: Y,
      g: K,
      a: () =>
        rope('M-5 74C30 66 62 48 105 14', [2, 9], mix(T, K, 0.25), { s: 0 }) +
        rope('M-5 74C30 66 62 48 105 14', [0.8, 3], F, { s: 0 }) +
        rock(24, 30, 1.75, 20, S) +
        rock(52, 17, 0.95, 70, Y) +
        rock(8, 52, 0.9, 130, Y) +
        rock(78, 72, 1.95, 200, S) +
        rock(48, 83, 1.15, 40, Y) +
        rock(22, 92, 1.1, 10, S) +
        rock(94, 44, 0.8, 90, Y) +
        dots(
          [
            [38, 48],
            [66, 33],
            [62, 62],
            [30, 70],
            [84, 14],
          ],
          2,
          S,
        ),
      o: () => dartship(60, 47, 1.35, -34),
    },
    /* 月落：缺了一角的月亮拖著火尾，往地平線砸下去 */
    moon: {
      d: polar(50, 50, () => 46),
      c: S,
      g: K,
      a: () =>
        sew('M0 100L0 80C28 64 72 64 100 80L100 100Z', T, 12) +
        rope('M2 81C28 66 72 66 98 81', [2, 5], G, { s: 0 }) +
        sew('M92 2L98 16L60 50L42 34Z', F, 48) +
        sew('M88 4L92 12L58 42L48 34Z', Y, 48, { s: 0 }),
      o: () =>
        sew(
          polar(44, 46, () => 21),
          W,
          24,
        ) +
        sew(
          polar(37, 41, () => 5),
          S,
          24,
          { s: 0 },
        ) +
        sew(
          polar(50, 53, () => 7),
          S,
          24,
          { s: 0 },
        ) +
        sew(
          polar(41, 57, () => 3),
          S,
          24,
          { s: 0 },
        ) +
        rope('M29 32L39 45L34 54L46 66', [1.6, 4], F, { s: 0 }),
    },
    /* 奇星收藏家：六顆奇特的恆星排成一圈，中央是羅盤針 */
    odd: {
      d: polar(50, 50, (a: number) => 43 + 3.5 * Math.cos((a * 6 * Math.PI) / 180)),
      c: F,
      g: T,
      a: () => {
        const at = (i: number) => pol(50, 50, 28, i * 60 - 90),
          h = (i: number, f: any) => f(...at(i));
        return (
          rope(O(50, 50, 28), 1.6, mix(T, Y, 0.45), { s: 0 }) +
          h(0, (x: number, y: number) => sew(O(x, y, 13.5), F, 20) + sew(O(x - 3, y - 3, 6), Y, 50, { s: 0 })) +
          h(
            1,
            (x: any, y: any) =>
              rope(O(x, y, 12, 4.5, -24), 3, Y) +
              sew(O(x, y, 6.5), K, 0, { s: 0 }) +
              rope(O(x, y, 7), 1.3, W, { s: 0 }),
          ) +
          h(
            2,
            (x: any, y: any) =>
              rope(
                [[pol(x, y, 13, -52), pol(x, y, 13, 128)]].map(l => (((l as any).z = 0), l)),
                [4, 4],
                G,
                { s: 0 },
              ) + sew(O(x, y, 4.5), W, 0),
          ) +
          h(3, (x: number, y: number) => sew(O(x - 4, y - 1, 8), Y, 30) + sew(O(x + 8, y + 4, 5), F, 0)) +
          h(
            4,
            (x: any, y: any) =>
              rope(O(x, y, 10), 2.4, mix(F, Y, 0.3)) +
              rope(O(x, y, 6.6), 1.6, G, { s: 0 }) +
              sew(O(x, y, 2.6), W, 0, { s: 0 }),
          ) +
          h(
            5,
            (x: any, y: any) =>
              [0, 60, 120].map(a => rope(O(x, y, 11.5, 4, a), 1.6, mix(T, W, 0.6), { s: 0 })).join('') +
              sew(O(x, y, 4), W, 0),
          ) +
          sew('M50 38L54 50L50 62L46 50Z', W, 0) +
          sew('M50 38L54 50L50 50Z', F, 0, { s: 0 })
        );
      },
    },
    /* 點到要害：冒煙的火山口，正中一道準星 */
    fuse: {
      d: M('M50 6L92 82L78 94L22 94L8 82Z', 0, 0, 1, 0),
      c: F,
      g: N,
      a: () =>
        sew('M34 48C24 40 30 24 42 26C44 14 60 14 61 25C74 24 76 40 66 48Z', S, 8) +
        sew('M42 40C36 34 42 28 48 31C52 25 60 29 58 36L58 44L42 44Z', mix(S, W, 0.5), 30, { s: 0 }) +
        sew('M6 96L38 48L62 48L94 96Z', T, 62) +
        sew('M38 48L62 48L56 58L52 54L47 60Z', F, 90) +
        sew('M47 58L53 55L58 76L50 96L42 96L48 76Z', Y, 80, { s: 0 }) +
        rope(O(50, 50, 13), 2, W, { s: 0 }) +
        sew(
          'M48.6 30L51.4 30L51.4 41L48.6 41ZM48.6 59L51.4 59L51.4 70L48.6 70ZM30 48.6L41 48.6L41 51.4L30 51.4ZM59 48.6L70 48.6L70 51.4L59 51.4Z',
          W,
          0,
          { s: 0 },
        ),
    },
    /* 以小搏大：佔滿整面的星球，一艘小船正對著它打出裂痕 */
    giant: {
      d: 'M8 12L92 12L92 70L50 94L8 70Z',
      c: T,
      g: N,
      a: () =>
        sew('M8 44C24 20 76 20 92 44L92 70L50 94L8 70Z', mix(F, Y, 0.35), 12) +
        sew('M8 56C30 46 70 46 92 56L92 64C70 54 30 54 8 64Z', mix(F, W, 0.35), 4, { s: 0 }) +
        sew('M16 74.500C36 66 64 66 84 74.500L74 80C60 74 40 74 26 80Z', mix(F, W, 0.35), 4, { s: 0 }) +
        sew('M50 27L54 38L63 42L55 46L58 58L50 50L42 58L45 46L37 42L46 38Z', N, 40, { s: 0 }) +
        sew('M50 30L52.500 40L58 42L52.500 45L50 50L47.500 45L42 42L47.500 40Z', Y, 60, { s: 0 }) +
        sew('M50 14L54 23L50 21L46 23Z', W, 90, { s: 0 }) +
        dots(
          [
            [18, 20],
            [30, 17],
            [72, 18],
            [84, 24],
          ],
          1.6,
          W,
        ),
    },
    /* 燒掉天空：火線沿著星球邊緣繞過去，一半的霧已經沒了 */
    sky: {
      d: O(50, 50, 44),
      c: Y,
      g: K,
      a: () =>
        sew(O(50, 52, 29), mix(Y, T, 0.35), 12) +
        sew(moon(50, 52, 29, 66, 44, 30), mix(K, T, 0.6), 40, { s: 0 }) +
        sew(
          'M22 34C24 20 34 22 36 10C44 18 44 24 52 14C56 24 64 22 70 18C70 30 80 34 82 46C74 34 62 28 50 28C38 28 28 32 22 34Z',
          F,
          78,
        ) +
        sew('M32 28C36 24 40 24 42 20C46 26 52 26 56 22C60 28 66 28 72 34C62 28 44 24 32 28Z', Y, 84, { s: 0 }) +
        dots(
          [
            [24, 20],
            [78, 26],
            [86, 58],
            [16, 48],
            [62, 12],
          ],
          2.4,
          F,
        ),
    },
  };

  /* 鎖邊；c2 讓邊線分成兩色 */
  const edge = (r: any) => {
    const q = walk(P(r.d), 2.1, 3),
      o = { p: 2.1, k: 1.3, s: 0, h: 0.5 },
      f = r.c2 && r.c2[1];
    return f
      ? rope(0, 6.6, r.c, { ...o, q: q.filter((v: any) => !f(...v)) }) +
          rope(0, 6.6, r.c2[0], { ...o, q: q.filter((v: any) => f(...v)) })
      : rope(0, 6.6, r.c, { ...o, q });
  };
  /* 成品：投影 → 底布 → 圖樣（裁在輪廓內）→ 邊線投在布面的影 → 光 → 鎖邊 */
  const full = (id: string) => {
    const r = (patchSet as any)[id],
      d = D(P(r.d));
    return `<path d="${d}" transform="translate(.6 1.8)" fill="#000" stroke="#000" stroke-width="8" opacity=".5"/><g clip-path="url(#pt-c-${id})"><path d="${d}" fill="${r.g}"/><path d="${d}" fill="url(#pt-twill)"/>${r.a()}<path d="${d}" stroke="#000" stroke-width="13" opacity=".2"/><path d="${d}" transform="translate(.8 1.4)" stroke="#000" stroke-width="9.5" opacity=".3"/><path d="${d}" fill="url(#pt-lit)"/></g>${edge(r)}<path d="${d}" stroke="url(#pt-rim)" stroke-width="8.4"/>${r.o ? r.o() : ''}`;
  };
  /* 底座：凹下去的絨布，只留輪廓和一圈虛線 */
  const mount = (id: any) => {
    const d = D(P((patchSet as any)[id].d));
    return `<path d="${d}" transform="translate(.5 1)" stroke="#fff" stroke-width="8" opacity=".09"/><path d="${d}" fill="#12181a" stroke="#12181a" stroke-width="7.6"/><path d="${d}" fill="url(#pt-loop)" stroke="url(#pt-loop)" stroke-width="7"/><path d="${d}" stroke="#7d8b8e" stroke-width="1.3" stroke-dasharray="3.6 2.6"/>`;
  };
  const wrap = (s: any) =>
    `<g fill="none" stroke="none" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;
  const art: Record<string, any> = {};
  for (const id in patchSet) {
    let s: string;
    Object.defineProperty(art, id, { enumerable: true, get: () => s || (s = full(id)) });
  } // 第一次用到才繡
  const defs = `<svg width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>
<pattern id="pt-twill" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 .6H2.4" fill="none" stroke="#fff" stroke-width=".5" opacity=".13"/><path d="M0 1.6H2.4" fill="none" stroke="#000" stroke-width=".7" opacity=".2"/></pattern>
<pattern id="pt-loop" width="7" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(12)"><path d="M.5 2c.4-1.9 2.4-1.6 2.1 0M4 1.5c.6-1.5 2.3-.9 1.9.7M2 5c.3-1.9 2.2-1.7 2.2-.1M5.4 5.2c.2-1.6 1.5-1.5 1.5-.2" fill="none" stroke="#46545a" stroke-width=".55" opacity=".75"/><path d="M1 3.2c.8.5 1.5.3 2-.4M4.5 3.5c.8.4 1.5.2 2-.5" fill="none" stroke="#000" stroke-width=".6" opacity=".5"/></pattern>
<linearGradient id="pt-lit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
<linearGradient id="pt-rim" gradientUnits="userSpaceOnUse" x1="15" y1="8" x2="85" y2="95"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>
${Object.keys(patchSet)
  .map(id => `<clipPath id="pt-c-${id}"><path d="${D(P((patchSet as any)[id].d))}"/></clipPath>`)
  .join('')}</defs></svg>`;
  return (id: string, on: boolean) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="208" height="208" class="patch" viewBox="0 0 100 100" aria-hidden="true">${defs}${wrap(on ? art[id] : mount(id))}</svg>`)}`;
}
