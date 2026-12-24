/* 破壞場的計算：坑洞、熱度、停電寫在哪些像素，順便算出損傷與死亡人數。
   scar（2048×1024）R=焦化 G=深度 B=停電；heat（1024×512）R=熱度 G=反物質熱度
   以球面角距離寫入像素，極區不變形；第 0 列是北極。這裡只改陣列，送進顯示卡由繼承它的類別負責（send、changed）。 */
import { type P3, PI, TAU, clamp, cross, lerp, rnd, side, sstep } from './math';
import type { Hit } from './damage';

/** 一顆星球最多幾個貫穿孔、幾片冰霜，和 planet.frag 的陣列一樣長 */
export const BORES = 8,
  FROST = 6;
export const DW = 2048,
  DH = 1024,
  HW = 1024,
  HH = 512;
export interface Crater {
  r: number;
  depth?: number;
  scorch?: number;
  heat?: number;
  exo?: number;
  jag?: number;
  rays?: number;
  rayLen?: number;
  dark?: number;
  /** 拉長的方向與倍數 */
  axis?: P3 | null;
  k?: number;
  /** 濺出去的碎石：不算「剛被打中的地方」 */
  drop?: boolean;
}
export interface Shot {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}
export interface Layer {
  d: Uint8ClampedArray;
  u: Uint32Array;
}
interface Grid {
  w: number;
  h: number;
  r: Float32Array[];
  c: Float32Array[];
}
interface Job {
  g: Generator<void, Hit>;
  done: (r: Hit) => void;
  wait: boolean;
}
type Run = (o: number, j: number, s: number, y: number, i: number, e: number) => void;
const NONE: P3 = { x: 0, y: 0, z: 0 },
  FLAT = new Float32Array(128);
const layer = (w: number, h: number): Layer => {
  const d = new Uint8ClampedArray(w * h * 4);
  return { d, u: new Uint32Array(d.buffer).fill(0xff000000) };
};
const grid = (w: number, h: number): Grid => {
  const trig = (n: number, f: number) => [
    Float32Array.from({ length: n }, (_, i) => Math.cos(((i + 0.5) / n) * f)),
    Float32Array.from({ length: n }, (_, i) => Math.sin(((i + 0.5) / n) * f)),
  ];
  return { w, h, r: trig(h, PI), c: trig(w, TAU) };
};

export class CraterField {
  scar = layer(DW, DH);
  heat = layer(HW, HH);
  last: P3 = { x: 0, y: 0, z: 1 };
  H = new Float32Array(HW * HH);
  X = new Float32Array(HW * HH);
  hotRow = new Uint8Array(HH);
  /* 每一列還熱著的範圍，冷卻時只走這一段 */
  hL = new Int32Array(HH);
  hR = new Int32Array(HH).fill(HW);
  gD = grid(DW, DH);
  gH = grid(HW, HH);
  wSum = 0;
  /* 星球的人口分布與兩張雜訊，由 field() 填入 */
  pop = new Float32Array(DW * DH);
  nA = new Uint8Array(DW * DH);
  nB = new Uint8Array(DW * DH);
  /** 一單位人口分布代表幾個人 */
  popK = 0;
  /** 寫過幾次坑洞 */
  stamps = 0;
  jobs: Job[] = [];
  /* 變動的矩形 */
  d0 = DH;
  d1 = -1;
  x0 = DW;
  x1 = -1;
  private J = new Float64Array(256);
  private acc = 0;
  private odd = false;

  constructor() {
    for (let j = 0; j < DH; j++) this.wSum += this.gD.r[1][j] * DW;
  }
  /** 把 [x0,x1]×[y0,y1] 送出去給畫面 */
  protected send(_L: Layer, _x0: number, _x1: number, _y0: number, _y1: number) {}
  /** 整張都變了 */
  protected changed(_L: Layer) {}
  /** 上次清乾淨之後有沒有寫過東西。沒寫過就不必再清、再送一次 */
  used = true;

  /** 填入星球的雜訊與人口分布：b 是第 s 條（共 n 條）的 RGBA，由下往上。回傳這一條的人口總和 */
  field(b: Uint8Array, s: number, n: number) {
    const h = DH / n,
      y = s * h;
    let sum = 0;
    for (let r = 0; r < h; r++) {
      const j = DH - 1 - (y + r),
        wt = this.gD.r[1][j];
      for (let i = 0; i < DW; i++) {
        const k = (r * DW + i) * 4,
          o = j * DW + i;
        this.nA[o] = b[k];
        this.nB[o] = b[k + 1];
        sum += this.pop[o] = b[k + 2] * wt;
      }
    }
    return sum;
  }
  // 離開星球時存半解析度快照；星球本體可由種子重建，只需記住差異。
  // 給 to 與 s、n 就只填第 s 條（共 n 條），可以攤到多個影格；填完之前不能改傷痕
  snapshot(to?: Shot, s = 0, n = 1): Shot {
    const S = this.scar.d,
      U4 = this.scar.u,
      w = DW / 2,
      h = DH / 2,
      im = to || { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) },
      d = im.data,
      o4 = new Uint32Array(d.buffer),
      R = DW * 4;
    for (let y = (h * s) / n, k = y * w; y < (h * (s + 1)) / n; y++)
      for (let x = 0, a = y * 2 * DW; x < w; x++, k++, a += 2) {
        const v = U4[a];
        if (v === U4[a + 1] && v === U4[a + DW] && v === U4[a + DW + 1]) {
          o4[k] = v;
          continue;
        }
        const q = a * 4,
          o = k * 4;
        for (let c = 0; c < 3; c++) d[o + c] = (S[q + c] + S[q + 4 + c] + S[q + R + c] + S[q + R + 4 + c] + 2) >> 2;
        d[o + 3] = 255;
      }
    return im;
  }
  // 雙線性放大回原尺寸；s/n 與 bake 一樣，可分條帶攤到多個影格，每次只送出這一條
  restore(im: Shot, s = 0, n = 1) {
    this.used = true;
    const S = this.scar.d,
      U4 = this.scar.u,
      d = im.data,
      i4 = new Uint32Array(d.buffer),
      w = DW / 2,
      h = DH / 2;
    for (let j = (DH * s) / n; j < (DH * (s + 1)) / n; j++) {
      const y = j >> 1,
        A = y * w,
        B = clamp(j & 1 ? y + 1 : y - 1, 0, h - 1) * w;
      for (let i = 0, k = j * DW; i < DW; i++, k++) {
        const x = i >> 1,
          z = (i & 1 ? x + 1 : x - 1 + w) % w,
          a = A + x,
          b = A + z,
          e = B + x,
          f = B + z,
          v = i4[a];
        if (v === i4[b] && v === i4[e] && v === i4[f]) {
          U4[k] = v;
          continue;
        }
        for (let c = 0; c < 3; c++)
          S[k * 4 + c] = (9 * d[a * 4 + c] + 3 * (d[b * 4 + c] + d[e * 4 + c]) + d[f * 4 + c] + 8) >> 4;
        S[k * 4 + 3] = 255;
      }
    }
    if (n === 1) this.changed(this.scar);
    else this.send(this.scar, 0, DW - 1, (DH * s) / n, (DH * (s + 1)) / n - 1);
  }
  clear() {
    for (const L of [this.scar, this.heat]) {
      L.u.fill(0xff000000);
      this.changed(L);
    }
    this._reset();
  }
  /** 和 clear() 一樣，但分 n 次做，每次只清、只送一條；整張 10 MB 一次送會卡一幀 */
  *wipe(n: number): Generator<void> {
    if (!this.used) return;
    this._reset();
    for (let s = 0; s < n; s++) {
      for (const [L, w, h] of [
        [this.scar, DW, DH],
        [this.heat, HW, HH],
      ] as const) {
        L.u.fill(0xff000000, (w * h * s) / n, (w * h * (s + 1)) / n);
        this.send(L, 0, w - 1, (h * s) / n, (h * (s + 1)) / n - 1);
      }
      yield;
    }
  }
  private _reset() {
    this.jobs.length = 0;
    this.H.fill(0);
    this.X.fill(0);
    this.hotRow.fill(0);
    this._clean();
    this.stamps = 0;
    this.used = false;
  }
  protected _clean() {
    this.d0 = DH;
    this.d1 = -1;
    this.x0 = DW;
    this.x1 = -1;
  }
  private _each(g: Grid, n: P3, R: number, fn: Run, part = 0, parts = 1): [number, number, number, number] {
    // 走訪球冠，一次交出一段連續的像素：fn(列的起點, 第幾列, 該列的 sinθ, y 差, 從第幾行, 到第幾行之前)
    const th = Math.acos(clamp(n.y, -1, 1)),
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
        den = s * s0;
      let c = den < 1e-6 ? -1 : (cR - y * n.y) / den;
      if (c >= 1) continue;
      const hw = c <= -1 ? g.w / 2 : Math.min(g.w / 2, (Math.acos(c) / TAU) * g.w + 1) | 0,
        full = hw >= g.w / 2;
      if (hw > m) m = hw;
      const n0 = full ? 2 * hw : 2 * hw + 1,
        b = (((ci - hw) % g.w) + g.w) % g.w,
        e = b + n0,
        o = j * g.w;
      fn(o, j, s, y - n.y, b, Math.min(e, g.w));
      if (e > g.w) fn(o, j, s, y - n.y, 0, e - g.w);
    }
    return ci - m < 0 || ci + m >= g.w ? [j0, jb, 0, g.w - 1] : [j0, jb, ci - m, ci + m];
  } // 跨過經度接縫就整列上傳
  stamp(n: P3, o: Crater): Hit {
    const g = this._work(n, o, 1);
    let x;
    do x = g.next();
    while (!x.done);
    return x.value;
  }
  // 大爆炸用：熱度當場寫好，坑洞分幾幀寫完（藏在閃光底下），最後才用 done 回報損傷。小坑還是一次寫完
  blast(n: P3, o: Crater, done: (r: Hit) => void) {
    const R = o.r * Math.max(o.dark ?? 1.8, 1.4 * (1 + (o.rayLen || 0))) * (o.k || 1),
      N = R > 0.26 ? 4 : R > 0.15 ? 2 : 1;
    if (N < 2) return done(this.stamp(n, o));
    const g = this._work({ x: n.x, y: n.y, z: n.z }, o, N);
    g.next();
    this.jobs.push({ g, done, wait: true });
  }
  private _step(j: Job) {
    const x = j.g.next();
    if (x.done) {
      this.jobs.splice(this.jobs.indexOf(j), 1);
      j.done(x.value);
    }
  }
  // 存檔、離開星球之前要先把沒寫完的寫完；整顆重來（clear）則直接丟掉
  drain() {
    while (this.jobs.length) this._step(this.jobs[0]);
  }
  private *_work(n: P3, o: Crater, parts: number): Generator<void, Hit> {
    this.used = true;
    if (!o.drop) Object.assign(this.last, { x: n.x, y: n.y, z: n.z }); // 剛被打中的地方，撤離船會從附近起飛；濺出去的碎石落地（drop）不算
    const {
        r,
        depth = 0.6,
        scorch = 1,
        heat = 1,
        exo = 0,
        jag = 0.5,
        rays = 0,
        rayLen = 0,
        dark = 1.8,
        axis = null,
        k = 1,
      } = o,
      { nA, nB, pop, popK } = this,
      S = this.scar.d,
      wt = this.gD.r[1];
    let e1: P3 = NONE,
      e2: P3 = NONE,
      tab = FLAT;
    if (rays) {
      e1 = axis || side(n);
      e2 = cross(n, e1);
      tab = Float32Array.from({ length: 128 }, () => 0);
      for (let i = 0; i < rays; i++) {
        const c = ((i + rnd(-0.35, 0.35)) / rays) * 128,
          w = rnd(1.2, 3.4),
          a = rnd(0.4, 1) * rayLen;
        for (let q = -9; q <= 9; q++) {
          const z = (Math.round(c + q) + 256) % 128;
          tab[z] = Math.max(tab[z], a * Math.exp((-q * q) / (w * w)));
        }
      }
    }
    // 這兩圈每次大爆炸要跑十幾萬個像素，是整個遊戲最重的一段程式：先用最便宜的條件淘汰碰不到的像素，亂度先查表，計算式全部攤平
    let top = 0;
    if (rays) for (const v of tab) if (v > top) top = v;
    const J = parts > 1 ? new Float64Array(256) : this.J;
    for (let i = 0; i < 256; i++) J[i] = 1 + jag * (i / 255 - 0.5) * 1.7;
    const nx = n.x,
      nz = n.z,
      { x: ax, y: ay, z: az } = axis || NONE,
      kk = k * k,
      { x: e1x, y: e1y, z: e1z } = e1,
      { x: e2x, y: e2y, z: e2z } = e2;
    const ray = (x: number, y: number, z: number, d: number) => {
      const u = x * e1x + y * e1y + z * e1z,
        v = x * e2x + y * e2y + z * e2z,
        p = u / (Math.abs(u) + Math.abs(v) + 1e-9),
        a = (v < 0 ? 3 + p : 1 - p) * 32,
        i = a | 0,
        f = a - i;
      return d > 0.35 ? d / (1 + lerp(tab[i & 127], tab[(i + 1) & 127], f) * (d > 1 ? 1 : sstep(0.35, 1, d))) : d;
    };
    let sS = 0,
      sD = 0,
      kill = 0;
    const reach = Math.min(PI * 0.98, r * Math.max(dark, 1.4 * (1 + rayLen)) * k * (1 + jag * 0.22)),
      far = Math.max(dark, 1.45),
      out = far * (1 + top) * 1.000001,
      inner = dark * 0.62;
    if (heat > 0) {
      const { H, X, hotRow } = this,
        hot = 1.12 * (1 + top) * 1.000001;
      this._each(this.gH, n, Math.min(reach, r * 1.3 * (1 + rayLen) * k * (1 + jag * 0.5)), (o, j, s, y, i, e) => {
        const [cp, sp] = this.gH.c,
          yy = y * y,
          row = j * 2 * DW;
        let on = false;
        for (; i < e; i++) {
          const x = -cp[i] * s - nx,
            z = sp[i] * s - nz,
            m = o + i;
          let d = x * x + yy + z * z;
          if (axis) {
            const a = x * ax + y * ay + z * az;
            d = d - a * a + (a * a) / kk;
          }
          d = (Math.sqrt(d) / r) * J[nA[row + i * 2]];
          if (d > hot) continue;
          if (rays) d = ray(x, y, z, d);
          if (d > 1.12) continue;
          const h = heat * sstep(1.12, 0.5, d);
          if (h > H[m]) H[m] = h;
          if (exo) {
            const e = exo * sstep(1.12, 0.4, d);
            if (e > X[m]) X[m] = e;
          }
          on = true;
        }
        if (on) {
          hotRow[j] = 1;
          this.hL[j] = 0;
          this.hR[j] = HW;
        }
      });
    }
    for (let part = 0; part < parts; part++) {
      if (parts > 1) yield;
      const [a, b, x0, x1] = this._each(
        this.gD,
        n,
        reach,
        (o, j, s, y, i, e) => {
          const [cp, sp] = this.gD.c,
            w = wt[j],
            yy = y * y;
          for (; i < e; i++) {
            const x = -cp[i] * s - nx,
              z = sp[i] * s - nz,
              m = o + i;
            let d = x * x + yy + z * z;
            if (axis) {
              const a = x * ax + y * ay + z * az;
              d = d - a * a + (a * a) / kk;
            }
            d = (Math.sqrt(d) / r) * J[nA[m]];
            if (d > out) continue;
            if (rays) d = ray(x, y, z, d);
            if (d > far) continue;
            const q = m * 4;
            if (d < 1.66) {
              const o0 = S[q];
              if (o0 < 255) {
                const s = scorch * sstep(1.42, 0.8, d + (nB[m] / 255 - 0.4) * 0.35) * 255;
                if (s > o0) {
                  S[q] = s;
                  sS += (S[q] - o0) * w;
                }
              }
            }
            if (d < 1.02) {
              const g = depth * sstep(1.02, 0.25, d) * 255;
              if (g > 0) {
                const g0 = S[q + 1];
                S[q + 1] = Math.min(255, g0 + g);
                sD += (S[q + 1] - g0) * w;
              }
            }
            const b0 = S[q + 2];
            if (b0 < 255) {
              const l = d <= inner ? 255 : sstep(dark, inner, d) * 255;
              if (l > b0) {
                S[q + 2] = l;
                kill += ((S[q + 2] - b0) / 255) * pop[m] * popK;
              }
            }
          }
        },
        part,
        parts,
      );
      this.d0 = Math.min(this.d0, a);
      this.d1 = Math.max(this.d1, b);
      this.x0 = Math.min(this.x0, x0);
      this.x1 = Math.max(this.x1, x1);
    }
    this.stamps++;
    const N = this.wSum * 255;
    return { area: sS / N, deep: sD / N, kill };
  }
  // 冷卻：指數衰減 + 線性收尾；30 Hz 更新，只處理還有熱度的列
  cool(dt: number) {
    {
      const Q = this.jobs.filter(j => !j.wait);
      for (const j of this.jobs) j.wait = false;
      for (const j of Q.slice(0, Math.ceil(Q.length / 2))) if (this.jobs.includes(j)) this._step(j);
    }
    this.acc += dt;
    if (this.acc >= 1 / 30) {
      const kH = Math.exp(-this.acc * 0.3),
        kX = Math.exp(-this.acc * 0.55),
        s = this.acc * 0.04,
        { H, X, hotRow } = this,
        d = this.heat.d;
      this.acc = 0;
      let a = HH,
        b = -1,
        lo = HW,
        hi = -1;
      for (let j = 0; j < HH; j++) {
        if (!hotRow[j]) continue;
        let m = 0,
          l = -1,
          r = -1;
        for (let i = j * HW + this.hL[j], e = j * HW + this.hR[j], q = i * 4; i < e; i++, q += 4) {
          let h = H[i];
          if (h > 0) {
            if (l < 0) l = i;
            r = i;
            h = h * kH - s;
            if (h < 0) h = 0;
            H[i] = h;
            d[q] = h * 255;
            if (h > m) m = h;
            const x = h > 0 ? Math.max(0, X[i] * kX - s) : 0;
            X[i] = x;
            d[q + 1] = x * 255;
          }
        }
        if (r < 0) {
          hotRow[j] = 0;
          continue;
        }
        if (m === 0) hotRow[j] = 0;
        l -= j * HW;
        r -= j * HW;
        this.hL[j] = l;
        this.hR[j] = r + 1;
        if (l < lo) lo = l;
        if (r > hi) hi = r;
        if (j < a) a = j;
        b = j;
      }
      if (b >= 0) this.send(this.heat, lo, hi, a, b);
      else if (this.d1 >= 0) this.flush();
      this.odd = !this.odd;
      if (this.odd) this.flush();
    }
  }
  heatAt(n: P3) {
    const u = (Math.atan2(n.z, -n.x) / TAU + 1) % 1,
      j = Math.min(HH - 1, ((Math.acos(clamp(n.y, -1, 1)) / PI) * HH) | 0);
    return this.H[j * HW + ((u * HW) | 0)];
  }
  scarAt(n: P3) {
    const u = (Math.atan2(n.z, -n.x) / TAU + 1) % 1,
      j = Math.min(DH - 1, ((Math.acos(clamp(n.y, -1, 1)) / PI) * DH) | 0),
      q = (j * DW + ((u * DW) | 0)) * 4;
    return [...this.scar.d.slice(q, q + 3)];
  }
  flush() {
    if (this.d1 < 0) return;
    this.send(this.scar, this.x0, this.x1, this.d0, this.d1);
    this._clean();
  }
  /** 第 o 個像素的城市還在嗎 */
  lit(o: number) {
    return this.scar.d[o * 4] < 110 && this.scar.d[o * 4 + 2] < 110;
  }
}
