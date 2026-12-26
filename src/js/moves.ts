/* ───────────── 機甲的招式：時間軸 ─────────────
   一招有好幾個關鍵姿勢：先往反方向縮一下（預備）→ 甩出去（出力）→ 晃過頭再收（收勢）。
   關鍵格是 [秒, 姿勢, 份量, 快慢]：份量 1＝完全照姿勢，負的＝往反方向，大於 1＝做過頭；快慢 1＝一開始就衝、0＝頭尾都柔。姿勢 0＝回到當時該有的站姿。
   LAG 讓力量從骨盆一節一節傳到手腕，不會全身同時到位。算出來的是目標角度，交給 motion.ts 的彈簧去追，
   所以任何時候換招都從當下的角度與速度接下去，不會跳格。
   free：這一招要放開哪隻手（1＝完全不扶武器）；cut：過了這個時間，開火和揮刀可以直接接上。 */
import { TAU, clamp, lerp, sstep } from './core';
import { mecha } from './mecha';

const LAG: Record<string, number> = {
  hx: 0.006,
  hy: 0.006,
  hz: 0.01,
  wx: 0.012,
  wy: 0.012,
  wz: 0.012,
  tw: 0.026,
  tp: 0.026,
  tr: 0.026,
  lx: 0.042,
  ly: 0.042,
  lz: 0.042,
  rX: 0.042,
  rv: 0.042,
  rz_: 0.042,
  le: 0.058,
  re: 0.058,
  lw: 0.076,
  lt: 0.076,
  rw: 0.076,
  rt: 0.076,
  ax: 0.008,
  av: 0.008,
  az: 0.008,
  bx: 0.014,
  bv: 0.014,
  bz: 0.014,
  ak: 0.032,
  bk: 0.038,
  af: 0.06,
  bf: 0.066,
};
// 往四個方向噴射的身體。斜向是兩個姿勢按比例相加
export const THRUST = {
  fwd: {
    rx: -1.32,
    wx: -0.16,
    tp: -0.16,
    tr: 0.1,
    hx: 1.12,
    lx: -1.0,
    lz: 0.42,
    le: 0.35,
    lw: -0.4,
    rX: -0.7,
    rz_: 0.3,
    re: 0.3,
    ax: 0.62,
    ak: -1.35,
    az: 0.08,
    af: 0.7,
    bx: -0.3,
    bk: -0.16,
    bz: 0.06,
    bf: 1.0,
    py: 0.004,
  },
  back: {
    rx: 0.42,
    wx: -0.3,
    tp: -0.32,
    hx: -0.05,
    lx: 1.15,
    lz: 0.7,
    le: 0.5,
    lw: 0.45,
    rX: 0.9,
    rz_: 0.6,
    re: 0.6,
    ax: 1.3,
    ak: -0.75,
    az: 0.2,
    af: -0.35,
    bx: 0.75,
    bk: -1.25,
    bz: 0.24,
    bf: 0.2,
    py: -0.006,
  },
  up: {
    rx: -0.12,
    wx: 0.14,
    tp: 0.2,
    hx: 0.18,
    lx: -0.3,
    lz: 0.55,
    le: 0.25,
    lw: -0.3,
    rX: -0.2,
    rz_: 0.55,
    re: 0.3,
    ax: 0.8,
    ak: -1.7,
    az: 0.1,
    af: 0.75,
    bx: -0.22,
    bk: -0.12,
    bz: 0.08,
    bf: 1.05,
    py: 0.012,
  },
  down: {
    rx: -0.42,
    wx: -0.42,
    tp: -0.3,
    hx: 0.4,
    lx: 0.4,
    lz: 1.45,
    le: 0.5,
    lw: 0.3,
    rX: 0.3,
    rz_: 1.3,
    re: 0.55,
    ax: 1.5,
    ak: -2.0,
    az: 0.3,
    af: 0.2,
    bx: 1.15,
    bk: -1.9,
    bz: 0.32,
    bf: 0.3,
    py: -0.018,
  },
};
// 往側面噴：上身倒向去的方向，腰往回扭，離去的那條腿伸直拖在後面
const lateral = (s: number) => {
  const r = s > 0;
  return {
    rx: -0.34,
    ry: s * 0.12,
    rz: -s * 0.86,
    wx: -0.12,
    wz: s * 0.4,
    wy: s * 0.18,
    tw: -s * 0.42,
    tp: -0.12,
    tr: s * 0.26,
    hx: 0.22,
    hz: s * 0.44,
    hy: -s * 0.2,
    lx: r ? -0.25 : 0.95,
    lz: r ? 1.35 : 0.4,
    ly: r ? 0.3 : -0.3,
    le: r ? 0.2 : 1.35,
    lw: r ? -0.35 : 0.3,
    rX: r ? 0.85 : -0.2,
    rz_: r ? 0.4 : 1.3,
    re: r ? 1.3 : 0.2,
    ax: r ? -0.42 : 1.25,
    ak: r ? -0.18 : -1.75,
    az: r ? 0.5 : 0.08,
    av: r ? 0.2 : 0,
    af: r ? 0.85 : 0.1,
    bx: r ? 1.25 : -0.42,
    bk: r ? -1.75 : -0.18,
    bz: r ? 0.08 : 0.5,
    bv: r ? 0 : -0.2,
    bf: r ? 0.1 : 0.85,
  };
};
export const SIDE = [lateral(-1), lateral(1)];
/* 三刀。每刀先把身體扭緊（up），再把整個人甩過去（dn）。
   第一刀右上往左下劈、第二刀反手由下往上撩、第三刀轉一整圈橫斬 */
const SLASH = [
  {
    up: {
      rx: 0.1,
      ry: -0.2,
      rz: 0.12,
      wx: 0.16,
      wy: -0.3,
      tw: -0.6,
      tp: 0.22,
      tr: -0.24,
      hx: 0.05,
      hy: 0.62,
      lx: 2.75,
      lz: 0.35,
      ly: 0.5,
      le: 1.15,
      lw: 0.75,
      rX: 0.15,
      rz_: 0.75,
      re: 0.9,
      ax: 1.05,
      ak: -1.6,
      az: 0.1,
      bx: -0.45,
      bk: -0.35,
      bz: 0.25,
      py: 0.008,
    },
    dn: {
      rx: -0.36,
      ry: 0.24,
      rz: -0.1,
      wx: -0.22,
      wy: 0.3,
      tw: 0.62,
      tp: -0.26,
      tr: 0.3,
      hx: 0.35,
      hy: -0.5,
      lx: 0.7,
      lz: -0.95,
      ly: -0.4,
      le: 0.06,
      lw: -0.95,
      rX: -0.95,
      rz_: 0.85,
      re: 0.5,
      ax: 0.1,
      ak: -0.5,
      az: 0.42,
      bx: -0.75,
      bk: -0.2,
      bz: 0.3,
      py: -0.014,
    },
  },
  {
    up: {
      rx: -0.3,
      ry: 0.28,
      rz: -0.2,
      wx: -0.24,
      wy: 0.32,
      tw: 0.62,
      tp: -0.22,
      tr: 0.34,
      hx: 0.3,
      hy: -0.55,
      lx: 0.35,
      lz: -0.95,
      ly: -0.6,
      le: 0.55,
      lw: -0.7,
      rX: -0.5,
      rz_: 0.8,
      re: 1.0,
      ax: 1.2,
      ak: -1.9,
      az: 0.24,
      bx: 0.5,
      bk: -1.5,
      bz: 0.3,
      py: -0.02,
    },
    dn: {
      rx: 0.28,
      ry: -0.24,
      rz: 0.26,
      wx: 0.24,
      wy: -0.28,
      tw: -0.6,
      tp: 0.3,
      tr: -0.36,
      hx: -0.15,
      hy: 0.5,
      lx: 2.5,
      lz: 1.05,
      ly: 0.4,
      le: 0.08,
      lw: -0.7,
      rX: -0.5,
      rz_: 0.55,
      re: 0.4,
      ax: -0.35,
      ak: -0.25,
      az: 0.16,
      af: 0.9,
      bx: 0.7,
      bk: -1.35,
      bz: 0.2,
      py: 0.016,
    },
  },
  {
    up: {
      rx: -0.3,
      ry: -0.75,
      wx: -0.2,
      wy: -0.6,
      tw: -1.0,
      tp: -0.1,
      hx: 0.15,
      hy: 1.1,
      lx: 1.35,
      lz: -0.75,
      ly: 0.2,
      le: 1.2,
      lw: 0.5,
      rX: -0.6,
      rz_: 1.0,
      re: 0.4,
      ax: 1.0,
      ak: -1.7,
      az: 0.3,
      bx: 0.6,
      bk: -1.6,
      bz: 0.36,
      py: -0.02,
    },
    dn: {
      rx: -0.36,
      ry: 0.55,
      wx: -0.16,
      wy: 0.5,
      tw: 0.9,
      tp: -0.12,
      tr: 0.16,
      hx: 0.2,
      hy: -0.8,
      lx: 1.2,
      lz: 1.5,
      ly: 0,
      le: 0.04,
      lw: -1.0,
      rX: -0.75,
      rz_: 1.35,
      re: 0.12,
      ax: 0.45,
      ak: -0.7,
      az: 0.62,
      bx: -0.55,
      bk: -0.2,
      bz: 0.55,
      bf: 0.9,
      py: -0.008,
    },
  },
];

export const moves = {
  cur: null as any,
  t: 0,
  // 每一招回傳 { T 全長, k 出力時關節要追多緊, hot 出力到幾秒, free 放開的手, keys 關鍵格 }
  LIST: {
    // 長槍突刺
    lunge({ i, w }: any) {
      // 整個人拉成一直線，槍在最前面
      const P = {
        ...THRUST.fwd,
        rx: -1.24,
        hx: 1.05,
        wx: -0.1,
        tp: -0.1,
        tw: 0.35,
        lx: -1.1,
        lz: 0.35,
        ax: -0.05,
        ak: -0.3,
        bx: -0.35,
        bk: -0.12,
        gz: -0.105,
        gp: 0,
        gy: 0.02,
      };
      return {
        T: i + w + 0.55,
        k: 3.6,
        hot: i + w,
        free: { L: 1, R: 0 },
        keys: [
          [0, 0],
          [0.05, { gz: 0.1, rx: 0.12, ax: 1.1, ak: -1.6, bx: 0.6, bk: -1.4 }, 1, 1],
          [i * 0.7, P, 1.05, 1],
          [i + w, P, 1],
          [i + w + 0.2, { rx: 0.3, tp: 0.2, lz: 1.1, rz_: 0.9, ax: 0.7, ak: -0.9, bx: 0.4, bk: -0.9 }, 0.9],
          [i + w + 0.54, 0],
        ],
      };
    },
    // d＝方向（右、上、前）
    // from：揮刀揮到一半就噴射時的那一刀，手臂會把刀勢甩完再收回來
    boost(d: number[], from?: any) {
      const P = moves.sum([
        [lateral(Math.sign(d[0]) || 1), Math.abs(d[0])],
        [d[1] > 0 ? THRUST.up : THRUST.down, Math.abs(d[1])],
        [d[2] > 0 ? THRUST.fwd : THRUST.back, Math.abs(d[2])],
      ]);
      return {
        T: 0.62,
        k: 3.3,
        hot: 0.27,
        tail: from ? SLASH[from.c].dn : null,
        free: { L: from ? 1 : 0.85, R: 0.12 },
        keys: [
          [0, 0],
          [0.025, P, -0.1, 1],
          [0.095, P, 1.1, 1],
          [0.25, P, 0.94],
          [0.41, P, -0.17],
          [0.6, 0],
        ],
      };
    },
    brake() {
      const P = mecha.P.brake;
      return {
        T: 0.85,
        k: 2.5,
        hot: 0.22,
        free: { L: 0.8, R: 0.2 },
        keys: [
          [0, 0],
          [0.13, P, 1.12, 1],
          [0.38, P, 0.9],
          [0.6, P, -0.1],
          [0.82, 0],
        ],
      };
    },
    hit(s: number) {
      const P = moves.sum([
        [mecha.P.hit, 1],
        [{ rz: s * 0.4, tw: s * 0.5, tr: -s * 0.3 }, 1],
      ]);
      return {
        T: 0.5,
        k: 3,
        hot: 0.12,
        free: { L: 0.7, R: 0.3 },
        keys: [
          [0, 0],
          [0.05, P, 1.15, 1],
          [0.17, P, 0.7],
          [0.32, P, -0.14],
          [0.48, 0],
        ],
      };
    },
    // 換裝：雙手往後一伸接住零件，再帶到身前
    draw(s: number) {
      const P = {
        rx: 0.08,
        wx: 0.1,
        tp: 0.22,
        tw: -s * 0.32,
        hx: -0.12,
        lx: -0.35,
        lz: 0.85,
        le: 1.0,
        lw: 0.3,
        rX: -0.35,
        rz_: 0.85,
        re: 1.0,
        ax: 0.55,
        ak: -0.95,
        bx: 0.05,
        bk: -0.7,
        py: 0.006,
      };
      return {
        T: 0.42,
        k: 3.2,
        hot: 0.2,
        free: { L: 0.9, R: 0.9 },
        end: 0.12, // 這麼快就要把手放回武器上
        keys: [
          [0, 0],
          [0.07, P, 1, 1],
          [0.14, P, 0.75],
          [0.27, P, -0.22, 1],
          [0.42, 0],
        ],
      };
    },
    // 站著沒事做：0 看著手心握拳再張開、1 轉轉肩膀與脖子、2 左右張望
    rest(i: number) {
      const fist = {
          lx: 0.85,
          ly: 0.2,
          lz: 0.85,
          le: 1.9,
          lw: 0.35,
          lt: 0.6,
          tw: -0.16,
          hx: 0.42,
          hy: 0.42,
          tp: -0.06,
        },
        roll = { tr: 0.2, tw: 0.2, hz: -0.32, lx: -0.45, lz: 0.62, le: 0.9, tp: 0.12 },
        look = { hy: 0.95, tw: 0.32, wy: 0.14, hx: -0.1 },
        K: any[][] = [
          [
            [0, 0],
            [0.55, fist],
            [2.3, fist, 1.04],
            [3, 0],
          ],
          [
            [0, 0],
            [0.5, roll],
            [1, { ...roll, tr: -0.18, tw: -0.12, hz: 0.34, lx: 0.3, lz: 0.4 }],
            [1.5, roll, 0.3],
            [2.1, 0],
          ],
          [
            [0, 0],
            [0.6, look],
            [1.4, look, 1.05],
            [2.1, { hy: -0.8, tw: -0.3, wy: -0.12, hx: 0.12 }],
            [2.9, { hy: -0.85, tw: -0.3, wy: -0.12, hx: 0.06 }],
            [3.5, 0],
          ],
        ],
        keys = K[i % 3],
        T = keys[keys.length - 1][0];
      return {
        T,
        k: 0.75,
        hot: T,
        end: T - 0.6,
        free: { L: i % 3 < 2 ? 1 : 0, R: 0 },
        fist:
          i % 3
            ? undefined
            : {
                L: [
                  [0.5, -1],
                  [1, 1],
                  [1.5, -1],
                  [1.95, 1],
                ],
              },
        keys,
      };
    },
    // 變形完成：縮起來的身體一口氣撐開，再沉回站姿
    wake() {
      const A = {
          rx: -0.3,
          wx: -0.35,
          tp: -0.35,
          hx: 0.5,
          lx: 0.9,
          lz: 0.05,
          le: 1.5,
          rX: 0.9,
          rz_: 0.05,
          re: 1.5,
          ax: 1.2,
          ak: -1.8,
          bx: 1.0,
          bk: -1.7,
          py: -0.01,
        },
        B = {
          rx: 0.12,
          wx: 0.12,
          tp: 0.26,
          hx: -0.18,
          lx: -0.25,
          lz: 0.95,
          le: 0.35,
          lw: 0.3,
          rX: -0.2,
          rz_: 0.9,
          re: 0.4,
          ax: 0.25,
          ak: -0.3,
          az: 0.34,
          bx: -0.15,
          bk: -0.2,
          bz: 0.36,
          py: 0.008,
        };
      return {
        T: 0.95,
        k: 2.6,
        hot: 0.3,
        free: { L: 0.9, R: 0.6 },
        keys: [
          [0, A],
          [0.06, A],
          [0.2, B, 1.12, 1],
          [0.4, B, 0.9],
          [0.66, B, -0.1],
          [0.94, 0],
        ],
      };
    },
    // a：第幾刀、預備多久、揮多久
    cut({ c, i, w }: any) {
      const { up, dn } = SLASH[c];
      return {
        T: i + w + 0.5,
        c,
        i,
        w,
        snap: [i * 0.8, i + w], // 蓄力之後這一段追得特別緊，刀才像閃出去
        k: 3.4,
        hot: i + w + 0.1,
        free: { L: 1, R: 0.55 },
        spin: c === 2 ? [i - 0.05, i + w + 0.05] : null,
        keys: [
          [0, 0],
          [i * 0.62, up, 1, 1],
          [i * 0.95, up, 1.1],
          [i + w * 0.72, dn, 1.1, 1],
          [i + w + 0.16, dn, 0.92],
          [i + w + 0.34, dn, -0.08],
          [i + w + 0.5, 0],
        ],
      };
    },
    // 投擲類武器：keys 寫在 rack.ts 的武器表裡
    fire(f: any) {
      return {
        T: f.T,
        k: f.k || 3.2,
        hot: f.hot || 0.2,
        free: f.free,
        keys: f.keys,
        spin: f.spin,
        twirl: f.twirl,
        fist: f.fist,
      };
    },
  },
  // 把幾個姿勢按比例加起來：回傳「目標＝A－B×站姿」的形式，缺的關節就當作不動
  sum(L: any) {
    const A: Record<string, any> = {},
      B: Record<string, any> = {};
    for (const [P, w] of L)
      if (w)
        for (const k in P) {
          A[k] = (A[k] || 0) + P[k] * w;
          B[k] = (B[k] || 0) + w;
        }
    return { A, B };
  },
  play(id: string, a?: any, b?: any) {
    const m = (this.LIST as any)[id](a, b);
    m.id = id;
    this.cur = m;
    this.t = 0;
    return m;
  },
  stop(id: string) {
    if (!id || this.cur?.id === id) this.cur = null;
  },
  step(rd: number) {
    if (this.cur && (this.t += rd) > this.cur.T + 0.08) this.cur = null;
  },
  // 關節要追多緊：出力時緊，收勢時放鬆
  tight() {
    const m = this.cur;
    if (m?.snap && this.t > m.snap[0] && this.t < m.snap[1]) return m.k * 1.6;
    return m ? lerp(m.k, 1.15, sstep(m.hot, m.hot + 0.22, this.t)) : 1;
  },
  // 噴射接住的刀勢還剩多少
  flow() {
    return this.cur?.tail ? 1 - sstep(0.13, 0.32, this.t) : 0;
  },
  // 這隻手現在有多少不扶武器
  free(h: string) {
    const m = this.cur;
    if (!m?.free) return 0;
    const e = m.end ?? m.hot;
    return m.free[h] * sstep(0, 0.05, this.t) * (1 - sstep(e, e + 0.16, this.t));
  },
  // 整個人繞自己轉的角度（第三刀、甩環）
  turn() {
    const s = this.cur?.spin;
    if (!s) return 0;
    const u = clamp((this.t - s[0]) / (s[1] - s[0]), 0, 1);
    return u >= 1 ? 0 : TAU * u * u * (3 - 2 * u);
  },
  // 招式指定的手勢（-1 張開、1 握拳），沒指定就是 undefined。寫成 { R: [[秒, 手勢], …] }
  fist(h: string): number | undefined {
    let v;
    for (const [t, x] of this.cur?.fist?.[h] || []) if (this.t >= t) v = x;
    return v;
  },
  // 武器在手上轉了幾度（接住長槍時轉一圈）
  twirl() {
    const s = this.cur?.twirl;
    return s ? TAU * sstep(s[0], s[1], this.t) : 0;
  },
  /* 把目前這一招疊到目標角度 o 上 */
  at(o: any) {
    const m = this.cur;
    if (!m) return;
    const K = m.keys;
    this.seen.clear();
    for (const q of K) {
      const P = q[1];
      if (P) for (const k in P.A || P) this.seen.add(k);
    }
    const val = (q: any[], k: string, b: number) => {
      const P = q[1],
        w = q[2] ?? 1;
      if (!P) return b;
      if ((P as any).A) return k in (P as any).A ? b + ((P as any).A[k] - (P as any).B[k] * b) * w : b;
      return k in P ? b + ((P as any)[k] - b) * w : b;
    };
    for (const k of this.seen) {
      const b = o[k] || 0,
        x = this.t - (LAG[k] || 0);
      if (x <= 0) continue;
      let i = 1;
      while (i < K.length && K[i][0] < x) i++;
      if (i >= K.length) {
        o[k] = val(K[K.length - 1], k, b);
        continue;
      }
      const p = K[i - 1],
        n = K[i],
        u = clamp((x - p[0]) / (n[0] - p[0]), 0, 1),
        e = n[3] ? 1 - (1 - u) * (1 - u) * (1 - u) : u * u * (3 - 2 * u);
      o[k] = lerp(val(p, k, b), val(n, k, b), e);
    }
    const w = this.flow();
    if (w) for (const k of ['lx', 'ly', 'lz', 'le', 'lw', 'tw', 'wy']) if (k in m.tail) o[k] = lerp(o[k], m.tail[k], w);
  },
  seen: new Set<string>(),
};

/* 按早了先記住：動作還沒做完時按下的噴射、揮刀、開火，0.2 秒內一旦可以動就立刻執行。只記最後一個 */
export const soon = {
  f: null as any,
  t: 0,
  busy: false,
  put(f: any, T = 0.2) {
    if (this.busy) return;
    this.f = f;
    this.t = T;
  },
  tick(rd: number) {
    if (!this.f) return;
    this.busy = true;
    const ok = this.f();
    this.busy = false;
    if (ok || (this.t -= rd) <= 0) this.f = null;
  },
};
