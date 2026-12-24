/* ───────────── 破壞場：兩張獨立動態貼圖 ─────────────
   scar（2048×1024）R=焦化 G=深度 B=停電；heat（1024×512）R=熱度 G=反物質熱度
   以球面角距離寫入像素，極區不變形；人口與完整度由同一批像素的變化量結算。
   像素直接放在陣列裡（第 0 列＝北極，著色器用 fy() 取樣），每次只把變動的矩形送進顯示卡。 */
const DW = 2048,
  DH = 1024,
  HW = 1024,
  HH = 512;
class ScarField {
  declare popK: any;
  declare jobs: any[];
  declare last: V3;
  declare box: any;
  declare sent: number;
  declare scar: any;
  declare heat: any;
  declare H: Float32Array;
  declare X: Float32Array;
  declare hotRow: Uint8Array;
  declare hL: Int32Array;
  declare hR: Int32Array;
  declare J: Float64Array;
  declare acc: number;
  declare gD: any;
  declare gH: any;
  declare wSum: number;
  declare pop: Float32Array;
  declare nA: Uint8Array;
  declare nB: Uint8Array;
  declare rb: RT;
  declare buf: Uint8Array;
  declare stamps: number;
  declare d0: any;
  declare d1: any;
  declare x0: any;
  declare x1: any;
  declare odd: any;
  constructor() {
    // t 是著色器用的貼圖；src 與它共用同一份像素，只當局部上傳的來源，本身不會進顯示卡
    const mk = (w, h) => {
      const d = new Uint8ClampedArray(w * h * 4),
        tex = () => {
          const t = new THREE.DataTexture(new Uint8Array(d.buffer), w, h);
          t.wrapS = THREE.RepeatWrapping;
          t.minFilter = t.magFilter = THREE.LinearFilter;
          return t;
        };
      return { d, u: new Uint32Array(d.buffer), t: tex(), src: tex() };
    };
    this.jobs = [];
    this.last = new V3(0, 0, 1);
    this.box = new THREE.Box2();
    this.sent = 0;
    this.scar = mk(DW, DH);
    this.heat = mk(HW, HH);
    this.H = new Float32Array(HW * HH);
    this.X = new Float32Array(HW * HH);
    this.hotRow = new Uint8Array(HH);
    this.hL = new Int32Array(HH);
    this.hR = new Int32Array(HH).fill(HW);
    /* 每一列還熱著的範圍，冷卻時只走這一段 */ this.J = new Float64Array(256);
    this.acc = 0;
    const trig = (n, f) => [
      Float32Array.from({ length: n }, (_, i) => Math.cos(((i + 0.5) / n) * f)),
      Float32Array.from({ length: n }, (_, i) => Math.sin(((i + 0.5) / n) * f)),
    ];
    this.gD = { w: DW, h: DH, r: trig(DH, PI), c: trig(DW, TAU) };
    this.gH = { w: HW, h: HH, r: trig(HH, PI), c: trig(HW, TAU) };
    this.wSum = 0;
    for (let j = 0; j < DH; j++) this.wSum += this.gD.r[1][j] * DW;
    this.pop = new Float32Array(DW * DH);
    this.nA = new Uint8Array(DW * DH);
    this.nB = new Uint8Array(DW * DH);
    this.clear();
  }
  // 讀回 GPU 烘焙的雜訊與人口密度（分條帶，避免一次卡住）
  loadStrip(p, s, n) {
    const h = DH / n,
      y = s * h;
    if (!this.rb) {
      this.rb = mapRT(DW, DH, false);
      this.buf = new Uint8Array(DW * h * 4);
    }
    bake(this.rb, p, 3, s, n);
    const b = this.buf;
    renderer.readRenderTargetPixels(this.rb, 0, y, DW, h, b);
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
  // 離開星球時存半解析度快照；星球本體可由種子重建，只需記住差異
  snapshot() {
    const S = this.scar.d,
      U4 = this.scar.u,
      w = DW / 2,
      h = DH / 2,
      im = new ImageData(w, h),
      d = im.data,
      o4 = new Uint32Array(d.buffer),
      R = DW * 4;
    for (let y = 0, k = 0; y < h; y++)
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
  // 雙線性放大回原尺寸；s/n 與 bake 一樣，可分條帶攤到多個影格
  restore(im, s = 0, n = 1) {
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
    this.scar.t.needsUpdate = true;
  }
  clear() {
    this.jobs.length = 0;
    for (const L of [this.scar, this.heat]) {
      L.u.fill(0xff000000);
      L.t.needsUpdate = true;
    }
    this.H.fill(0);
    this.X.fill(0);
    this.hotRow.fill(0);
    this._clean();
    this.stamps = 0;
  }
  _clean() {
    this.d0 = DH;
    this.d1 = -1;
    this.x0 = DW;
    this.x1 = -1;
  }
  // 把 [x0,x1]×[y0,y1] 送進顯示卡
  _send(L, x0, x1, y0, y1) {
    const b = this.box;
    b.min.set(x0, y0);
    b.max.set(x1 + 1, y1 + 1);
    renderer.copyTextureToTexture(L.src, L.t, b, b.min);
    this.sent += (x1 - x0 + 1) * (y1 - y0 + 1) * 4;
  }
  _each(g, n, R, fn, part = 0, parts = 1) {
    // 走訪球冠，一次交出一段連續的像素：fn(列的起點, 第幾列, 該列的 sinθ, y 差, 從第幾行, 到第幾行之前)
    const th = Math.acos(clamp(n.y, -1, 1)),
      u = (Math.atan2(n.z, -n.x) / TAU + 1) % 1,
      ci = Math.round(u * g.w),
      s0 = Math.sin(th),
      cR = Math.cos(Math.min(R, PI));
    let j0 = Math.max(0, Math.floor(((th - R) / PI) * g.h)),
      j1 = Math.min(g.h - 1, Math.ceil(((th + R) / PI) * g.h)),
      [ct, st] = g.r,
      [cp, sp] = g.c;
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
  stamp(n, o) {
    const g = this._work(n, o, 1);
    let x;
    do x = g.next();
    while (!x.done);
    return x.value;
  }
  // 大爆炸用：熱度當場寫好，坑洞分幾幀寫完（藏在閃光底下），最後才用 done 回報損傷。小坑還是一次寫完
  blast(n, o, done) {
    const R = o.r * Math.max(o.dark ?? 1.8, 1.4 * (1 + (o.rayLen || 0))) * (o.k || 1),
      N = R > 0.26 ? 4 : R > 0.15 ? 2 : 1;
    if (N < 2) return done(this.stamp(n, o));
    const g = this._work(n.clone(), o, N);
    g.next();
    this.jobs.push({ g, done, wait: true });
  }
  _step(j) {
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
  *_work(n, o, parts) {
    if (!o.drop) this.last.copy(n); // 剛被打中的地方，撤離船會從附近起飛；濺出去的碎石落地（drop）不算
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
      { nA, nB, pop, popK } = this as any,
      S = this.scar.d,
      wt = this.gD.r[1];
    let e1, e2, tab;
    if (rays) {
      e1 = axis || tangent(n);
      e2 = new V3().crossVectors(n, e1);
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
      ny = n.y,
      nz = n.z,
      ax = axis?.x,
      ay = axis?.y,
      az = axis?.z,
      kk = k * k,
      e1x = e1?.x,
      e1y = e1?.y,
      e1z = e1?.z,
      e2x = e2?.x,
      e2y = e2?.y,
      e2z = e2?.z;
    const ray = (x, y, z, d) => {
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
  cool(dt) {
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
      if (b >= 0) this._send(this.heat, lo, hi, a, b);
      else if (this.d1 >= 0) this.flush();
      this.odd = !this.odd;
      if (this.odd) this.flush();
    }
  }
  flush() {
    if (this.d1 < 0) return;
    this._send(this.scar, this.x0, this.x1, this.d0, this.d1);
    this._clean();
  }
  heatAt(n) {
    const u = (Math.atan2(n.z, -n.x) / TAU + 1) % 1,
      j = Math.min(HH - 1, ((Math.acos(clamp(n.y, -1, 1)) / PI) * HH) | 0);
    return this.H[j * HW + ((u * HW) | 0)];
  }
  scarAt(n) {
    const u = (Math.atan2(n.z, -n.x) / TAU + 1) % 1,
      j = Math.min(DH - 1, ((Math.acos(clamp(n.y, -1, 1)) / PI) * DH) | 0),
      q = (j * DW + ((u * DW) | 0)) * 4;
    return [...this.scar.d.slice(q, q + 3)];
  }
}
