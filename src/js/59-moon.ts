/* ───────────── 衛星 ─────────────
   有些星球旁邊有一到兩顆衛星，看得到，也打得下來：打碎後裂成十四塊，沿著一條弧線砸在星球上。
   每顆衛星是 foes.list 裡的一筆（D.moon），所以鎖定、血條與所有武器都通用；它不算敵人，關掉「敵方小隊」也在。
   位置用星球座標（星球中心是原點、單位是星球半徑）。有沒有衛星由獨立雜湊決定，不影響既有的宇宙。
   p.st.moon 記哪幾顆已經打掉（第幾顆就是第幾個位元），會存檔；重建星球時一起復原。 */
const MW = GFX.scale < 0.8 ? 512 : 1024; // 隕石坑貼圖的寬度
const MOONS = [
  // 顏色：灰白、鐵鏽、冰、硫磺
  [
    [0.33, 0.305, 0.275],
    [0.235, 0.23, 0.232],
  ],
  [
    [0.32, 0.21, 0.145],
    [0.22, 0.155, 0.125],
  ],
  [
    [0.44, 0.49, 0.53],
    [0.29, 0.315, 0.35],
  ],
  [
    [0.45, 0.36, 0.15],
    [0.3, 0.155, 0.08],
  ],
];
Object.assign(HIT, {
  moon: {
    st: { r: 0.33, depth: 1, exo: 0.25, jag: 0.6, dark: 2, rays: 23, rayLen: 1.5, k: 1.25 },
    base: 15,
    fx: { sparks: 300, fire: 80, smoke: 70, debris: 150, land: 46, v: 2.2, s: 2.6, glow: 0.7 },
    waves: [
      { d: 2.4, max: 2.2, w: 0.06, c: [3, 1.7, 0.8] },
      { d: 4.2, max: 3.1, w: 0.12, c: [1, 0.6, 0.4], delay: 0.2 },
      { d: 5, max: 3.1, w: 0.07, c: [0.6, 0.36, 0.25], delay: 0.9 },
    ],
    light: { h: 0.6, c: [11, 5.6, 2.1], d: 1.8, f: 2.6 },
    punch: [1.7, 0.16, 0.16],
  },
  shard: {
    st: { r: 0.085, depth: 0.95, jag: 0.55, dark: 2, rays: 9, rayLen: 1.1, k: 1.3 },
    base: 0.5,
    fx: { sparks: 90, fire: 24, smoke: 16, debris: 26, land: 8, v: 1.3, s: 1.3, glow: 0.5 },
    waves: [{ d: 1.2, max: 0.6, w: 0.025, c: [2, 1.1, 0.5] }],
    light: { h: 0.18, c: [11, 5.4, 1.8], d: 0.6, f: 8 },
    punch: [0.4, 0.03, 0.08],
  },
});
const moon = new (class {
  declare L: any[];
  declare at: any;
  declare job: any[][];
  declare slow: number;
  declare x: V3;
  declare y: V3;
  declare z: V3;
  declare q: Quat;
  declare m: M4;
  declare sd: V3[];
  declare k: number[];
  declare geo: Geo;
  declare pool: Mesh3;
  declare outer: number;
  declare staged: boolean;
  constructor() {
    this.L = []; // 眼前這顆星球的衛星
    this.at = null;
    this.job = null;
    this.slow = 0;
    this.x = new V3();
    this.y = new V3();
    this.z = new V3();
    this.q = new THREE.Quaternion();
    this.m = new THREE.Matrix4();
    // 十四塊碎片的中心：球面上平均散開，再隨機推歪
    const r = prng(77);
    this.sd = Array.from({ length: 14 }, (_, i) => {
      const y = 1 - (2 * i + 1) / 14,
        a = i * 2.39996 + r() * 0.7,
        s = Math.sqrt(1 - y * y);
      return new V3(Math.cos(a) * s + (r() - 0.5) * 0.35, y + (r() - 0.5) * 0.35, Math.sin(a) * s).normalize();
    });
    this.k = this.sd.map((_, i) => ((i * 5) % 14) / 13); // 每塊落後多少：0 是最先撞上的那塊
    this.geo = this.shape();
    this.pool = [0, 1].map(() => this.body()) as any;
  }
  // 模型只有一份：外殼、每塊碎片的內壁，以及中間的熔岩核。高低起伏由貼圖在頂點著色器裡推出來
  shape() {
    const W = 112,
      H = 56,
      P = [],
      T = [],
      S = [],
      Ks = [],
      In = [],
      edge = new Map(),
      c = new V3(),
      q = new V3();
    const at = (i, j) => {
      const u = i / W,
        v = j / H,
        s = Math.sin(v * PI);
      return {
        d: new V3(-Math.cos(u * TAU) * s, Math.cos(v * PI), Math.sin(u * TAU) * s),
        u,
        v: 1 - v,
        k: (i % W) + j * W,
      };
    };
    const put = (o, inner, s) => {
      P.push(o.d.x, o.d.y, o.d.z);
      T.push(o.u, o.v);
      const z = s < 0 ? { x: 0, y: 0, z: 0 } : this.sd[s];
      S.push(z.x, z.y, z.z);
      Ks.push(inner, s < 0 ? 0.5 : this.k[s]);
    };
    const cell = d => {
      const f = (a, b) => Math.sin(a * 9 + b),
        g = a => Math.sin(a * 21);
      q.set(
        d.x + 0.09 * f(d.y, 1) + 0.05 * g(d.z),
        d.y + 0.09 * f(d.z, 2) + 0.05 * g(d.x),
        d.z + 0.09 * f(d.x, 3) + 0.05 * g(d.y),
      );
      let b = 0,
        m = -9;
      this.sd.forEach((s, i) => {
        const v = s.dot(q);
        if (v > m) {
          m = v;
          b = i;
        }
      });
      return b;
    };
    const tri = (a, b, e) => {
      const s = cell(c.copy(a.d).add(b.d).add(e.d).normalize());
      for (const o of [a, b, e]) put(o, 0, s);
      In.push([e, b, a, s]);
      for (const [x, y] of [
        [a, b],
        [b, e],
        [e, a],
      ]) {
        const k = x.k < y.k ? x.k + '_' + y.k : y.k + '_' + x.k,
          o = edge.get(k);
        if (o) o[3] = s;
        else edge.set(k, [x, y, s, s]);
      }
    };
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const a = at(i, j),
          b = at(i, j + 1),
          d = at(i + 1, j + 1),
          e = at(i + 1, j);
        if (j < H - 1) tri(a, b, d);
        if (j) tri(a, d, e);
      }
    this.outer = P.length / 3;
    for (const [a, b, e, s] of In) for (const o of [a, b, e]) put(o, 1, s);
    // 兩塊碎片相鄰的邊各補一面牆，裂開時才是有厚度的石塊
    for (const [x, y, s, t] of edge.values())
      if (s !== t)
        for (const [a, b, k] of [
          [y, x, s],
          [x, y, t],
        ]) {
          put(a, 0.02, k);
          put(b, 0.02, k);
          put(b, 1, k);
          put(a, 0.02, k);
          put(b, 1, k);
          put(a, 1, k);
        }
    for (let j = 0; j < 12; j++)
      for (let i = 0; i < 24; i++) {
        const f = (i, j) => at((i * W) / 24, (j * H) / 12),
          [a, b, d, e] = [f(i, j), f(i, j + 1), f(i + 1, j + 1), f(i + 1, j)];
        for (const o of [a, b, d, a, d, e]) put(o, 1, -1);
      }
    const g = new THREE.BufferGeometry(),
      B = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', B(P, 3));
    g.setAttribute('uv', B(T, 2));
    g.setAttribute('aS', B(S, 3));
    g.setAttribute('aK', B(Ks, 2));
    return g;
  }
  body() {
    const W = MW,
      H = MW / 2,
      t = new THREE.DataTexture(new Uint8Array(W * H * 4).fill(128), W, H);
    t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    const v = () => ({ value: new V3() }),
      f = (x = 0) => ({ value: x }),
      u = {
        tM: { value: t },
        tG: { value: detail.rt[0].texture },
        uSh: v(),
        uB0: v(),
        uB1: v(),
        uB2: v(),
        uV: v(),
        uSunW: { value: SUN },
        uSunC: sunLight,
        uC0: v(),
        uC1: v(),
        uFill: v(),
        uFd: v(),
        uSd: { value: this.sd },
        uHit: { value: vec4s(6) },
        uRot: { value: new THREE.Matrix3() },
        uOpen: f(),
        uRel: f(0.1),
        uT: f(),
        uLag: f(),
        uR: f(0.3),
        uHp: f(),
        uDark: f(1),
        uHeat: f(1),
        uNear: f(),
        uFade: f(1),
      },
      // 每次開啟都用同一份模型，未裂開時只畫外殼
      g = this.geo.clone();
    for (const k in this.geo.attributes) g.setAttribute(k, this.geo.attributes[k]);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: `/*@glsl moon.vert*/`,
        fragmentShader: `/*@glsl moon.frag*/`,
      }),
    );
    m.frustumCulled = false;
    m.visible = false;
    (m as any).t = t;
    (m as any).u = u;
    scene.add(m);
    return m;
  }

  /* ── 哪些星球有、長什麼樣子 ── */
  of(p) {
    const y = systemOf(p.star),
      i = y.indexOf(p),
      r = prng(mix32(p.star.seed, 83, i, 29, 11)),
      q = r();
    let n = p.type === 4 ? (q < 0.25 ? 1 : 2) : q < 0.3 ? 0 : q < 0.82 ? 1 : 2;
    if (p.star.home) n = [0, 1, 1, 2, 1][i];
    return Array.from({ length: n }, (_, k) => {
      const s = r(),
        big = k ? 0 : 1,
        c = r();
      return {
        i: k,
        seed: (r() * 1e9) | 0,
        R: (big ? 0.27 + 0.13 * s : 0.13 + 0.07 * s) * (p.type === 4 ? 0.8 : 1),
        orb: big ? 6.1 + 0.5 * r() : 7.9 + 0.8 * r(),
        col: p.star.home && i === 1 ? 0 : c < 0.5 ? 0 : c < 0.72 ? 1 : c < 0.9 ? 2 : 3,
        lump: big ? 0.03 : 0.3, // 小衛星重力不夠，長得像馬鈴薯
      };
    });
  }
  // 隕石坑貼圖：紅綠是坡度、藍是深淺、透明度是高度。分好幾幀做，畫面不會頓
  *paint(M, m) {
    const W = MW,
      H = MW / 2,
      h = new Float32Array(W * H),
      al = new Float32Array(W * H),
      r = prng(M.seed),
      N = 900;
    for (let n = 0; n < N; n++) {
      const y = r() * 2 - 1,
        a = r() * TAU,
        s = Math.sqrt(1 - y * y),
        cx = -Math.cos(a) * s,
        cz = Math.sin(a) * s,
        R = Math.min(0.36, 0.0125 / Math.pow(r() + 0.0022, 0.6)) * (M.lump > 0.1 ? 1.35 : 1),
        ray = R > 0.045 && R < 0.12 && r() < 0.28,
        ext = ray ? R * 6 : R * 2.1,
        lat = Math.asin(y),
        ph = r() * TAU,
        nr = 9 + ((r() * 7) | 0),
        dep = R * lerp(0.3, 0.1, sstep(0.03, 0.22, R)),
        j0 = Math.max(0, Math.floor((0.5 - (lat + ext) / PI) * H)),
        j1 = Math.min(H - 1, Math.ceil((0.5 - (lat - ext) / PI) * H)),
        ce = Math.cos(Math.min(ext, PI));
      for (let j = j0; j <= j1; j++) {
        const v = ((j + 0.5) / H) * PI,
          sy = Math.cos(v),
          ss = Math.sin(v),
          half = ss < 0.02 ? W / 2 : Math.min(W / 2, Math.ceil((ext / ss / TAU) * W * 1.15) + 1),
          i0 = Math.round((a / TAU) * W);
        for (let d = -half; d < half; d++) {
          const i = (i0 + d + W * 2) % W,
            u = ((i + 0.5) / W) * TAU,
            dt = cx * -Math.cos(u) * ss + y * sy + cz * Math.sin(u) * ss;
          if (dt < ce) continue;
          const x = Math.acos(Math.min(1, dt)) / R,
            k = i + (H - 1 - j) * W;
          if (x < 1) {
            const f = R > 0.09 ? Math.max(x * x, 0.45) : x * x;
            h[k] =
              h[k] * (0.35 + 0.65 * x * x) + dep * (f * 1.25 - 1) + (R > 0.14 ? dep * 0.5 * Math.exp(-x * x * 70) : 0);
            al[k] = al[k] * (0.6 + 0.4 * x) + (R > 0.09 && x < 0.7 ? -0.05 : 0.02);
          } else if (x < 2.1) {
            const e = Math.exp(-(x - 1) * 4.2);
            h[k] += dep * 0.25 * e;
            al[k] += 0.07 * e;
          }
          if (ray && x > 0.7) {
            const g = Math.atan2(sy - y, d * ss + 1e-6),
              w = Math.pow(0.5 + 0.5 * Math.sin(g * nr + ph + Math.sin(g * 3 + ph) * 2), 3);
            al[k] += (0.1 + 0.5 * w) * Math.exp(-x * 0.62) * 0.9;
          }
        }
      }
      if (n % 60 === 59) yield;
    }
    const D = m.t.image.data;
    for (let j = 0; j < H; j++) {
      const c = Math.max(0.06, Math.sin(((j + 0.5) / H) * PI)),
        a = Math.max(0, j - 1) * W,
        b = Math.min(H - 1, j + 1) * W;
      for (let i = 0; i < W; i++) {
        const k = i + j * W,
          e = (((h[((i + 1) % W) + j * W] - h[((i + W - 1) % W) + j * W]) / 2) * W) / TAU / c,
          n = (((h[i + b] - h[i + a]) / 2) * H) / PI;
        D[k * 4] = clamp(127.5 + e * 118, 0, 255);
        D[k * 4 + 1] = clamp(127.5 + n * 118, 0, 255);
        D[k * 4 + 2] = clamp(127.5 + al[k] * 330, 0, 255);
        D[k * 4 + 3] = clamp(127.5 + h[k] * 1500, 0, 255);
      }
      if (j % 64 === 63) yield;
    }
    m.t.needsUpdate = true;
  }

  /* ── 抵達與離開 ── */
  enter(p) {
    this.drop();
    this.at = p;
    if (!p) return;
    this.staged = false;
    const L = this.of(p);
    p.moons = L.length;
    L.forEach(M => {
      if (((p.st.moon || 0) >> M.i) & 1) return;
      const m = this.pool[M.i],
        u = m.u,
        C = MOONS[M.col],
        r = prng(M.seed + 5);
      (M as any).m = m;
      (M as any).st = 'load';
      (M as any).age = 0;
      (M as any).p = new V3();
      (M as any).ax = new V3(0, 1, 0);
      (M as any).sp = (r() - 0.5) * 0.06;
      (M as any).q = new THREE.Quaternion().setFromAxisAngle(rvec().normalize(), r() * TAU);
      (M as any).hot = 0;
      (M as any).o = {
        id: -1 - M.i,
        kind: 'moon',
        D: { hp: 1, r: M.R, part: true, moon: true, back: 0, pop: 0 },
        moon: M,
        max: Math.round(520 + 900 * M.R),
        hp: Math.round(520 + 900 * M.R),
        p: new V3(),
        v: new V3(),
        w: new V3(),
        fw: new V3(0, 0, 1),
        up: new V3(0, 1, 0),
        st: 'moon',
        t: 0,
        chg: 0,
        ice: 0,
        stag: 0,
        hit: 0,
        sx: 0,
        sy: 0,
        sr: 0,
        vis: false,
      };
      u.uC0.value.set(...C[0]);
      u.uC1.value.set(...C[1]);
      u.uSh.value.set(1 + (r() - 0.3) * M.lump, 1 - r() * M.lump, 1 - r() * M.lump);
      u.uRel.value = M.lump > 0.1 ? 0.5 : 0.17;
      u.uR.value = M.R;
      u.uOpen.value = u.uT.value = u.uLag.value = u.uHp.value = 0;
      u.uV.value.set(0, 0, 0);
      u.uHeat.value = 1;
      u.uHit.value.forEach(h => h.set(0, 0, 0, 0));
      m.geometry.setDrawRange(0, this.outer);
      this.L.push(M);
    });
    const G = this.L.map(M => [M, this.paint(M, M.m)]);
    this.job = G.length ? G : null;
    if (rig.mode === 'orbit') this.stage(camera.position);
    else if (rig.mode === 'warp') this.stage(niceDir(p));
    else this.stage(this.x.copy(rig.pos).sub(p.pos), true);
  }
  drop() {
    for (const M of this.L) {
      M.m.visible = false;
      M.snd?.stop(0.4);
      const i = foes.list.indexOf(M.o);
      if (i >= 0) foes.list.splice(i, 1);
    }
    if (this.slow) game.slow = 1;
    this.slow = 0;
    this.L.length = 0;
    this.job = null;
  }
  // 重建星球：衛星一起回來
  reset() {
    this.at = null;
  }
  /* 擺在抵達時看得到的地方：從鏡頭方向 c 看，放在星球圓盤外側、後方的軌道上。
     直向螢幕兩側沒有空間，改放星球下緣、操控台上方；落在星球影子裡就換一邊 */
  stage(c, soft?) {
    if (!this.L.length) return;
    this.staged = !soft;
    const C = this.x.copy(c).normalize().clone(),
      d = fitD,
      F = C.clone().negate(),
      X = new V3().crossVectors(F, new V3(0, 1, 0)).normalize(),
      Y = new V3().crossVectors(X, F),
      rho = 1 / Math.sqrt(d * d - 1);
    for (const M of this.L) {
      if (M.st === 'fall') continue;
      const O = Math.max(M.orb, d + 2.7 + M.i * 1.6);
      let best = null;
      for (const [a, k] of TALL.matches
        ? M.i
          ? [
              [303, 1.45],
              [122, 1.5],
            ]
          : [
              [243, 1.31],
              [298, 1.4],
            ]
        : M.i
          ? [
              [24, 1.42],
              [160, 1.75],
            ]
          : [
              [171, 1.52],
              [12, 1.6],
            ]) {
        const f = (a * PI) / 180,
          v = F.clone()
            .addScaledVector(X, Math.cos(f) * rho * k)
            .addScaledVector(Y, Math.sin(f) * rho * k)
            .normalize(),
          b = v.dot(C) * d,
          s = -b + Math.sqrt(b * b - d * d + O * O),
          p = C.clone().multiplyScalar(d).addScaledVector(v, s),
          t = p.dot(SUN),
          lit = t > 0 || p.lengthSq() - t * t > 1.7;
        if (!best || lit) best = p;
        if (lit) break;
      }
      M.p.copy(best);
      // 軌道面大致水平，往遠離星球圓盤的方向慢慢移動，不會一下就躲到背後
      const n = this.y.copy(best).cross(this.z.copy(X).multiplyScalar(best.dot(X) < 0 ? -1 : 1));
      M.ax.copy(n).normalize();
      M.m.u.uB0.value.copy(M.p);
    }
  }

  /* ── 每幀，由 foes.update 呼叫 ── */
  update(dt, rd) {
    const f = univ.focus;
    if (f !== this.at) this.enter(f);
    if (this.slow > 0) {
      this.slow = Math.max(0, this.slow - rd);
      if (game.mode === 'play') game.slow = lerp(1, 0.3, sstep(0, 0.6, this.slow));
    }
    if (!f || !this.L.length) return;
    if (this.job) {
      const [M, g] = this.job[0];
      if (g.next().done) {
        M.st = 'orbit';
        this.job.shift();
        if (!this.job.length) this.job = null;
      }
    }
    if (!this.staged && rig.mode === 'orbit') this.stage(camera.position);
    const G = GROUND[f.type];
    for (let i = this.L.length - 1; i >= 0; i--) {
      const M = this.L[i],
        u = M.m.u,
        o = M.o;
      if (M.st === 'load') continue;
      M.age += rd;
      M.m.visible = true;
      M.p.applyAxisAngle(M.ax, dt * 0.0032 * (M.i ? 0.7 : 1));
      M.q.premultiply(this.q.setFromAxisAngle(M.ax, dt * (M.sp + (M.st === 'fall' ? 0.25 : 0))));
      if (game.mode === 'dead' && ruin.t < 9) M.p.multiplyScalar(1 + dt * 0.05 * Math.exp(-ruin.t * 0.4)); // 星球沒了：被爆炸推開，慢慢漂遠
      M.hot = Math.max(0, M.hot - dt * 0.4);
      for (const h of u.uHit.value) if (h.w > 0) h.w = Math.max(0.001, h.w - dt * 0.42);
      if (o.ice > 0) o.ice -= dt;
      if (o.stag > 0) o.stag -= dt;
      if (M.st === 'fall') {
        if (this.fall(M, dt)) {
          M.m.visible = false;
          M.snd?.stop(1.2);
          this.L.splice(i, 1);
          continue;
        }
      } else {
        u.uB0.value.copy(M.p);
        u.uHp.value += (1 - o.hp / o.max - u.uHp.value) * (1 - Math.exp(-rd * 9));
        this.sight(M);
        if (game.mode !== 'play' || rig.mode === 'warp') o.hide = true;
        else if (!foes.list.includes(o)) foes.list.push(o);
      }
      this.m.makeRotationFromQuaternion(M.q);
      u.uRot.value.setFromMatrix4(this.m);
      // 光：星球的影子、星球反射的光
      const c = this.x.copy(M.st === 'fall' ? M.w : M.p),
        l = c.length(),
        s = c.dot(SUN),
        r = Math.sqrt(Math.max(0, l * l - s * s));
      u.uDark.value = s > 0 ? 1 : sstep(1 - M.R * 0.8, 1 + M.R, r);
      const k = (0.55 / (l * l)) * (0.25 + 0.75 * Math.max(0, s / l)) * (game.mode === 'dead' ? 0.1 : 1);
      u.uFill.value.set(G[0] * k + G[3] / l / l, G[1] * k + G[4] / l / l, G[2] * k + G[5] / l / l).multiplyScalar(4);
      u.uFd.value
        .copy(c)
        .multiplyScalar(-1 / l)
        .applyQuaternion(this.q.copy(M.q).invert());
      const cd = c.distanceTo(camera.position);
      u.uNear.value = GFX.detail * sstep(M.R * 9, M.R * 2.4, cd);
      u.uFade.value = Math.min(1, M.age * 1.4) * (rig.mode === 'flight' ? 1 : sstep(M.R * 1.15, M.R * 1.7, cd)); // 鏡頭繞到它裡面時化開，不擋畫面
    }
  }
  // 瞄準：準心壓在月面上時，打的就是準心那一點；否則打面向你的那一面
  sight(M) {
    const o = M.o,
      c = camera.position,
      { o: O, d } = ray(...(aimAt() as [number, number])),
      R = M.R * 0.97,
      v = this.x.subVectors(M.p, O),
      b = v.dot(d),
      q = v.lengthSq() - b * b;
    if (b > 0 && q < R * R) o.w.copy(O).addScaledVector(d, b - Math.sqrt(R * R - q));
    else o.w.copy(M.p).addScaledVector(this.y.subVectors(c, M.p).normalize(), R);
    const e = this.y.subVectors(o.w, c),
      l = e.length(),
      t = -c.dot(e) / (l * l);
    o.hide = t > 0 && t < 1 && this.z.copy(c).addScaledVector(e, t).lengthSq() < 1.01;
    o.c = M.p;
    o.R = M.R;
  }

  /* ── 挨打與墜落 ── */
  hit(o, d) {
    const M = o.moon,
      L = M.m.u.uHit.value,
      n = this.z.subVectors(o.w, M.p).applyQuaternion(this.q.copy(M.q).invert()).normalize();
    M.hot = 1;
    // 一下就打碎時不提示，直接由 broke() 說它正在墜落
    if (!store.s.guideMoon && o.hp > d) {
      store.s.guideMoon = 1;
      hud.tip('打碎衛星，它會砸在星球上');
    }
    let b = 0;
    for (let i = 0; i < 6; i++) {
      if (L[i].w > 0 && Math.hypot(L[i].x - n.x, L[i].y - n.y, L[i].z - n.z) < 0.16) {
        L[i].w = Math.min(1.15, L[i].w + d / 60);
        return;
      }
      if (L[i].w < L[b].w) b = i;
    }
    L[b].set(n.x, n.y, n.z, Math.min(1.15, 0.45 + d / 160));
  }
  /* 算出墜落路線。落點選在你看得到的這一面、靠衛星那一側；貼地飛行時改落在前方的地平線後面，並且跟著你修正。
     k 是這次修正多少（1＝直接換成新的） */
  route(M, k) {
    const u = M.m.u,
      m = M.p,
      C = camera.position.clone(),
      l = C.length(),
      low = l < 2.2,
      a = low ? new V3(0, 0, -1).applyQuaternion(camera.quaternion) : m.clone();
    if (k < 1 && !low) return;
    C.divideScalar(l);
    a.addScaledVector(C, -a.dot(C)).normalize();
    // 撞上的那一刻你會飛到哪裡，就再往前多算那麼多
    const th =
        clamp(Math.acos(1 / l) * 1.7, 0.95, 1.25) +
        clamp((rig.vel.length() / univ.focus.R / l) * (1 - (M.x || 0)) * 6.4, 0, 1.5),
      T = low
        ? C.clone().multiplyScalar(Math.cos(th)).addScaledVector(a, Math.sin(th))
        : C.clone().multiplyScalar(0.97).addScaledVector(a, 0.22).normalize(),
      B = low
        ? T.clone().multiplyScalar(2.3).addScaledVector(a, 0.4)
        : C.clone().multiplyScalar(1.4).addScaledVector(a, 1.62),
      at = s => bez(this.y, m, u.uB1.value, u.uB2.value, s).length();
    // 不能穿過星球：太低就把弧線往外推
    for (let i = 0; i < 9; i++) {
      let r = 9;
      for (let s = 0; s < 0.75; s += 0.05) r = Math.min(r, bez(this.y, m, B, T, s).length());
      if (r > 1.25) break;
      B.multiplyScalar(1.2);
    }
    u.uB1.value.lerp(B, k);
    u.uB2.value.lerp(T, k).normalize();
    // 走到哪裡會碰到地面
    M.s1 = 1;
    for (let s = 0.4; s < 1; s += 0.01)
      if (at(s) < 1 + M.R * 0.3) {
        M.s1 = s;
        break;
      }
  }
  broke(o) {
    const M = o.moon,
      p = univ.focus,
      m = M.p;
    p.st.moon = (p.st.moon || 0) | (1 << M.i);
    M.m.u.uB0.value.copy(m);
    this.route(M, 1);
    Object.assign(M, { st: 'fall', t: 0, w: m.clone(), n: 0, big: false, x: 0, T: 6.4 });
    M.m.geometry.setDrawRange(0, Infinity);
    // 裂開的瞬間：碎石往外噴，火光從裂縫透出來
    const R = M.R;
    for (let i = 260 * (TUNE.parts as any); i > 0; i--) {
      const d = rvec(1),
        v = rnd(0.05, 0.9) * R * 3;
      parts.emit(
        i % 5 ? K.SPARK : K.FIRE,
        m.x + d.x * R,
        m.y + d.y * R,
        m.z + d.z * R,
        d.x * v,
        d.y * v,
        d.z * v,
        rnd(0.6, 2),
        rnd(0.006, 0.014) * (i % 5 ? 1 : 3),
        2.6,
        1.3,
        0.45,
      );
    }
    for (let i = 0; i < 26; i++) {
      const d = rvec(1);
      rocks.emit(d.clone().multiplyScalar(R).add(m), d.multiplyScalar(rnd(0.1, 0.5)), rnd(0.012, 0.04), 1);
    }
    fx.punch(0.9, 0.12, 0.12, [1, 0.8, 0.55]);
    sfx.play('burst', { gain: 1.1, rate: 0.55, prio: true });
    sfx.play('quake', { gain: 0.9, rate: 0.6 });
    M.snd = sfx.play('boost', { loop: true, gain: 0.05, rate: 0.5 });
    buzz([40, 30, 80]);
    store.s.guideMoon = 1;
    hud.tip('衛星碎裂，正在墜向星球');
  }
  // 墜落：回傳 true 表示結束
  fall(M, dt) {
    const u = M.m.u;
    M.t += dt;
    const x = Math.max(0, (M.t - 0.9) / M.T);
    M.x = x;
    if (x < 0.8) this.route(M, 1 - Math.exp(-dt * 2.5));
    const s = M.s1 * Math.pow(Math.min(x, 1.6), 2.1),
      LAG = 0.2,
      A = u.uB0.value,
      B = u.uB1.value,
      E = u.uB2.value;
    u.uOpen.value = 0.1 * sstep(0, 0.35, M.t) + 0.55 * sstep(0.5, M.T, M.t);
    u.uLag.value = LAG * sstep(1, M.T * 0.8, M.t);
    u.uT.value = s;
    u.uHp.value = 1;
    u.uHeat.value = lerp(1.25, 0.64, sstep(0, 2, M.t));
    const l = this.y.copy(M.w);
    bez(M.w, A, B, E, Math.min(s, 1));
    u.uV.value.copy(M.w).sub(l);
    if (u.uV.value.lengthSq() > 1e-12) u.uV.value.normalize();
    else u.uV.value.set(0, 0, 0);
    M.snd?.set?.(0.8 + 0.9 * x);
    M.snd?.vol?.(Math.min(0.9, 0.08 + x * x));
    if (game.mode !== 'play') return !['critical', 'dead'].includes(game.mode) || s > M.s1;
    // 本體撞上去的那一下最重；每一塊碎片各自拖著火與煙，也各自撞上地面
    if (!M.big && s >= M.s1) {
      M.big = true;
      this.crash(toLocal(M.w));
      if (game.mode !== 'play') return false;
    }
    const lag = u.uLag.value;
    for (let i = 0; i < 14; i++) {
      const k = this.k[i],
        si = s - lag * k;
      if (si < 0 || (M.n >> i) & 1) continue;
      const c = bez(this.x, A, B, E, Math.min(si, 1)),
        off = this.z
          .copy(this.sd[i])
          .multiplyScalar(0.7 + u.uOpen.value * (0.3 + 0.8 * k))
          .applyQuaternion(M.q)
          .multiplyScalar(M.R);
      c.add(off);
      const r = c.length();
      if (si >= M.s1 * 0.8 && r < 1.02) {
        M.n |= 1 << i;
        impact(toLocal(c), HIT.shard);
        sfx.play('asteroid', { gain: rnd(0.4, 0.7), rate: rnd(0.8, 1.2) });
        if (game.mode !== 'play') return false;
        continue;
      }
      const near = sstep(2.4, 1.2, r);
      for (let j = dt * (TUNE.parts as any) * (5 + 26 * near); j > 0; j--)
        if (Math.random() < j) {
          const d = rvec(M.R * 0.28);
          parts.emit(
            Math.random() < 0.35 + 0.3 * near ? K.FIRE : Math.random() < 0.5 ? K.SMOKE : K.SPARK,
            c.x + d.x,
            c.y + d.y,
            c.z + d.z,
            d.x * 0.3,
            d.y * 0.3,
            d.z * 0.3,
            rnd(0.5, 1.5),
            rnd(0.014, 0.034) * (0.6 + near),
            1.9 * (0.4 + near),
            0.8 * (0.4 + near),
            0.22,
          );
        }
    }
    if (s > M.s1 * 0.72 && !M.big) {
      // 還沒撞上，地面已經被照亮
      const n = toLocal(this.x.copy(E));
      if ((M.gl = (M.gl || 0) - dt) <= 0) {
        M.gl = 0.12;
        const g = sstep(M.s1 * 0.72, M.s1, s);
        fx.light(n, { h: 0.5, c: [7 * g, 3.6 * g, 1.3 * g], d: 0.3, f: 3 });
      }
      fx.shake = Math.max(fx.shake, 0.35 * sstep(M.s1 * 0.72, M.s1, s));
    }
    return s - lag > Math.min(1.25, M.s1 + 0.3); // 最後一塊也落地了
  }
  crash(n) {
    store.s.moons = (store.s.moons || 0) + 1;
    impact(n, HIT.moon);
    const w = toWorld(n);
    // 濺起的一圈岩漿簾幕，往外倒下來
    const e = tangent(w),
      f = new V3().crossVectors(w, e);
    for (let i = 0; i < 220 * (TUNE.parts as any); i++) {
      const a = rnd(0, TAU),
        c = Math.cos(a),
        s = Math.sin(a),
        v = rnd(0.5, 1.5);
      parts.emit(
        i % 4 ? K.SPARK : K.FIRE,
        w.x + (e.x * c + f.x * s) * 0.3,
        w.y + (e.y * c + f.y * s) * 0.3,
        w.z + (e.z * c + f.z * s) * 0.3,
        (e.x * c + f.x * s) * v + w.x * v * 0.9,
        (e.y * c + f.y * s) * v + w.y * v * 0.9,
        (e.z * c + f.z * s) * v + w.z * v * 0.9,
        rnd(0.9, 2.4),
        rnd(0.006, 0.013) * (i % 4 ? 1 : 3),
        2.1,
        0.95,
        0.28,
      );
    }
    for (let i = 0; i < 40; i++)
      rocks.emit(
        w.clone().multiplyScalar(1.02),
        rvec(0.7).addScaledVector(w, rnd(0.5, 1.2)),
        rnd(0.012, 0.045),
        1,
        i < 14,
      );
    if (!CALM && game.mode === 'play' && !fort.slow) this.slow = 1.1;
    sfx.play('asteroid', { gain: 1.3, rate: 0.5, prio: true });
    sfx.play('antimatter', { offset: 0.35, gain: 0.9, rate: 0.55 });
    buzz([80, 30, 140]);
    hud.tip('衛星撞擊');
  }
})();
