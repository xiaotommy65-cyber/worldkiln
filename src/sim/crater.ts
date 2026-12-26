/* 破壞場的計算：坑洞、熱度、停電寫在哪些像素，順便算出損傷與死亡人數。
   scar（2048×1024）R=焦化 G=深度 B=停電；heat（1024×512）R=熱度 G=反物質熱度
   以球面角距離寫入像素，極區不變形；第 0 列是北極。這裡只改陣列，送進顯示卡由繼承它的類別負責（send、changed）。
   一個坑分兩步：carve.ts 算出形狀（可以在背景執行緒），這裡的 merge 把形狀疊上去、算出損傷。 */
import { type P3, PI, TAU, clamp, cross, rnd, side, unit } from './math';
import { type Cut, carver } from './carve';
import type { Hit } from './damage';
import type { Wounds } from './crack';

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
/** 背景執行緒算好的形狀：parts[i] 是坑洞的第 i 條。沒回來的是 undefined */
export interface Shape {
  heat?: Float32Array;
  parts: (Uint8ClampedArray | undefined)[];
  /** 還值得再等一幀嗎 */
  late(): boolean;
}
interface Job {
  c: Cut;
  parts: number;
  i: number;
  hit: Hit;
  shape: Shape | null;
  done: (r: Hit) => void;
  wait: boolean;
}
const NONE: P3 = { x: 0, y: 0, z: 0 };
const layer = (w: number, h: number): Layer => {
  const d = new Uint8ClampedArray(w * h * 4);
  return { d, u: new Uint32Array(d.buffer).fill(0xff000000) };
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
  K = carver(DW, DH, HW, HH);
  gD = this.K.gD;
  gH = this.K.gH;
  wSum = 0;
  /* 星球的人口分布與兩張雜訊，由 field() 填入 */
  pop = new Float32Array(DW * DH);
  nA = new Uint8Array(DW * DH);
  nB = new Uint8Array(DW * DH);
  /** 街道朝向（0～255 是四分之一圈），四格存一格。只有都市星有意義 */
  turn = new Uint8Array((DW * DH) / 16);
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
  /* 在主執行緒算形狀時重複使用的空間，不夠大才換 */
  private pad = new Uint8ClampedArray(0);
  private hot = new Float32Array(0);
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
        if (!((i | j) & 3)) this.turn[(j * DW) / 16 + i / 4] = b[k + 3];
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
  /** 把形狀送去背景算；不能的時候回傳 null，由這裡自己算 */
  shape(_c: Cut, _parts: number): Shape | null {
    return null;
  }
  stamp(n: P3, o: Crater): Hit {
    const c = this._plan(n, o),
      hit: Hit = { area: 0, deep: 0, kill: 0 };
    this._heat(c);
    this._merge(c, 0, 1, hit);
    return hit;
  }
  // 大爆炸用：坑洞分幾幀寫完（藏在閃光底下），最後才用 done 回報損傷。小坑還是一次寫完。
  // 形狀在背景算，這裡每幀只疊一條；背景不能用時，熱度當場寫好，其餘照樣分幀算
  blast(n: P3, o: Crater, done: (r: Hit) => void) {
    const R = o.r * Math.max(o.dark ?? 1.8, 1.4 * (1 + (o.rayLen || 0))) * (o.k || 1),
      N = R > 0.26 ? 4 : R > 0.15 ? 2 : 1,
      warm = this.heatAt(n);
    if (N < 2) return done(Object.assign(this.stamp(n, o), { warm }));
    const c = this._plan(n, o),
      shape = this.shape(c, N);
    if (!shape) this._heat(c);
    this.jobs.push({ c, parts: N, i: 0, hit: { area: 0, deep: 0, kill: 0, warm }, shape, done, wait: true });
  }
  private _step(j: Job, now?: boolean) {
    const s = j.shape;
    if (s) {
      if (!now && !(s.parts[j.i] && (s.heat || j.i || !j.c.heat)) && s.late()) return;
      if (!j.i) this._heat(j.c, s.heat);
    }
    this._merge(j.c, j.i, j.parts, j.hit, s?.parts[j.i]);
    if (s) s.parts[j.i] = undefined;
    if (++j.i < j.parts) return;
    this.jobs.splice(this.jobs.indexOf(j), 1);
    j.done(j.hit);
  }
  // 存檔、離開星球之前要先把沒寫完的寫完；整顆重來（clear）則直接丟掉
  drain() {
    while (this.jobs.length) this._step(this.jobs[0], true);
  }
  /** 決定這個坑的樣子：亂數都在這裡用掉，之後怎麼算結果都一樣 */
  private _plan(n: P3, o: Crater): Cut {
    this.used = true;
    n = { x: n.x, y: n.y, z: n.z };
    if (!o.drop) Object.assign(this.last, n); // 剛被打中的地方，撤離船會從附近起飛；濺出去的碎石落地（drop）不算
    const { r, depth = 0.6, scorch = 1, heat = 1, exo = 0, jag = 0.5, rays = 0, rayLen = 0, dark = 1.8, k = 1 } = o,
      axis = o.axis ? { x: o.axis.x, y: o.axis.y, z: o.axis.z } : null;
    let e1 = NONE,
      e2 = NONE,
      tab = null,
      top = 0;
    if (rays) {
      e1 = axis || side(n);
      e2 = cross(n, e1);
      tab = new Float32Array(128);
      for (let i = 0; i < rays; i++) {
        const c = ((i + rnd(-0.35, 0.35)) / rays) * 128,
          w = rnd(1.2, 3.4),
          a = rnd(0.4, 1) * rayLen;
        for (let q = -9; q <= 9; q++) {
          const z = (Math.round(c + q) + 256) % 128;
          tab[z] = Math.max(tab[z], a * Math.exp((-q * q) / (w * w)));
        }
      }
      for (const v of tab) if (v > top) top = v;
    }
    return { n, r, depth, scorch, heat, exo, jag, rayLen, dark, axis, k, tab, top, e1, e2 };
  }
  private _heat(c: Cut, a?: Float32Array) {
    if (!(c.heat > 0)) return;
    const { H, X, hotRow, K } = this,
      R = K.glow(c),
      n = K.size(this.gH, c.n, R);
    if (!a) {
      if (this.hot.length < n * 2) this.hot = new Float32Array(n * 2);
      a = K.warm(c, this.nA, this.hot);
    }
    const h = a;
    let p = 0;
    K.each(this.gH, c.n, R, (o, j, _s, _y, i, e) => {
      let on = false;
      for (; i < e; i++, p++) {
        const v = h[p];
        if (!v) continue;
        on = true;
        if (v > H[o + i]) H[o + i] = v;
        if (c.exo && h[n + p] > X[o + i]) X[o + i] = h[n + p];
      }
      if (on) {
        hotRow[j] = 1;
        this.hL[j] = 0;
        this.hR[j] = HW;
      }
    });
  }
  /** 把第 part 條的形狀疊到傷痕上，損傷加進 hit */
  private _merge(c: Cut, part: number, parts: number, hit: Hit, a?: Uint8ClampedArray) {
    const { K, pop, popK } = this,
      S = this.scar.d,
      wt = this.gD.r[1],
      R = K.reach(c);
    if (!a) {
      const n = K.size(this.gD, c.n, R, part, parts) * 4;
      if (this.pad.length < n) this.pad = new Uint8ClampedArray(n);
      a = K.dig(c, this.nA, this.nB, part, parts, this.pad);
    }
    const A = a,
      A4 = new Uint32Array(A.buffer);
    let sS = 0,
      sD = 0,
      kill = 0,
      p = 0;
    const [j0, j1, x0, x1] = K.each(
      this.gD,
      c.n,
      R,
      (o, j, _s, _y, i, e) => {
        let s = 0,
          g = 0;
        for (; i < e; i++, p++) {
          if (!A4[p]) continue;
          const q = (o + i) * 4,
            b = p * 4,
            s0 = S[q],
            b0 = S[q + 2],
            d = A[b + 1];
          if (A[b] > s0) {
            S[q] = A[b];
            s += A[b] - s0;
          }
          if (d || A[b + 3]) {
            const g0 = S[q + 1];
            S[q + 1] = g0 + d + A[b + 3] * 0.5;
            g += S[q + 1] - g0;
          }
          if (A[b + 2] > b0) {
            S[q + 2] = A[b + 2];
            kill += (A[b + 2] - b0) * pop[o + i];
          }
        }
        sS += s * wt[j];
        sD += g * wt[j];
      },
      part,
      parts,
    );
    this.d0 = Math.min(this.d0, j0);
    this.d1 = Math.max(this.d1, j1);
    this.x0 = Math.min(this.x0, x0);
    this.x1 = Math.max(this.x1, x1);
    if (part === parts - 1) this.stamps++;
    const N = this.wSum * 255;
    hit.area += sS / N;
    hit.deep += sD / N;
    hit.kill += (kill / 255) * popK;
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
  /** 那裡的人口密度；0 是海、冰原或還沒讀到 */
  folk(n: P3) {
    const u = (Math.atan2(n.z, -n.x) / TAU + 1) % 1,
      j = Math.min(DH - 1, ((Math.acos(clamp(n.y, -1, 1)) / PI) * DH) | 0);
    return this.pop[j * DW + ((u * DW) | 0)];
  }
  /** 那裡的街道朝向（弧度） */
  street(n: P3) {
    const u = (Math.atan2(n.z, -n.x) / TAU + 1) % 1,
      j = Math.min(DH / 4 - 1, ((Math.acos(clamp(n.y, -1, 1)) / PI) * DH) >> 2);
    return (this.turn[(j * DW) / 4 + ((u * DW) >> 2)] / 255) * (PI / 2);
  }
  /** 給 crack.ts 看的傷勢：坑的深度加上焦黑，取附近五點平均 */
  wounds(): Wounds {
    const at = (n: P3) => {
      let s = 0;
      for (const [x, y] of [
        [0, 0],
        [0.05, 0.05],
        [-0.05, 0.05],
        [0.05, -0.05],
        [-0.05, -0.05],
      ]) {
        const d = this.scarAt(unit({ x: n.x + x, y: n.y + y, z: n.z + x * y * 20 }));
        s += d[1] + d[0] * 0.3;
      }
      return s;
    };
    return { at, last: this.last };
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
