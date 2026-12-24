/* ═════════════════════ 宇宙 ═════════════════════
   座標：銀河座標（光年，雙精度）＋恆星系座標（u＝6371 km，雙精度）。
   渲染：有焦點星球時，原點＝星球中心、單位＝星球半徑；否則原點＝鏡頭。GPU 永遠只拿到小數字。 */
const AU = 23481,
  LY = 1.48496e9,
  LIGHT = 47.06,
  FOV = 38;
const mix32 = (a, b, c, d, e) => {
  let h = (0x9e3779b9 ^ Math.imul(a, 0x27d4eb2d)) | 0;
  for (const v of [b, c, d, e]) {
    h = Math.imul(h ^ (v | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h = ((h ^ (h >>> 16)) + 0x6d2b79f5) | 0;
  }
  return h >>> 0;
};
const prng = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// 銀河密度：指數盤 × 對數螺旋臂 ＋ 核球（與天空著色器同一公式）
const galaxy = (x, y, z) => {
  const r = Math.hypot(x, z) / 1e3,
    h = Math.abs(y) / 1e3;
  if (r > 60) return 0;
  const a = Math.atan2(z, x) - Math.log(Math.max(r, 0.6) / 4) / 0.2236;
  return (
    11 *
    (Math.exp(-r / 9.5 - h / (0.3 + 0.008 * r)) *
      sstep(58, 42, r) *
      (0.22 + 0.95 * Math.pow(0.5 + 0.5 * Math.cos(2 * a), 3) + 0.45 * Math.pow(0.5 + 0.5 * Math.cos(4 * a + 1.3), 4)) +
      0.9 * Math.exp(-(r * r + h * h * 2.4) / 6.5))
  );
};
const GN = new V3(0.35, 0.86, -0.36).normalize(),
  GA = new V3().crossVectors(GN, new V3(0, 0, 1)).normalize(),
  GB = new V3().crossVectors(GA, GN);
const G2W = new THREE.Matrix3().set(GA.x, GN.x, GB.x, GA.y, GN.y, GB.y, GA.z, GN.z, GB.z),
  W2G = G2W.clone().transpose();

/* 恆星：八層尺度網格，每格由座標雜湊決定，不儲存任何星表 */
const LV = Array.from({ length: 8 }, (_, l) => ({ S: 14 * 3 ** l, flat: l > 3, m: l > 3 ? 24 : 10 }));
const CLS = ['紅矮星', '橙矮星', '黃矮星', '白色主序星', '藍白亮星', '橙巨星', '藍巨星', '超巨星'];
const N1 = '青赤玄素霽紺緋墨黛縹茜蒼琥銀曜霜煙金',
  N2 = '釉窯瓷陶胎甕盞壺盤坯砂紋燼磬簋罍';
function cellStars(l, ix, iy, iz, out) {
  const { S, flat, m } = LV[l],
    r = prng(mix32(l + 1, ix, iy, iz, 77));
  for (let k = 0; k < m; k++) {
    const x = (ix + r()) * S,
      v = r(),
      z = (iz + r()) * S,
      u = r(),
      w = r();
    let y;
    if (flat) {
      const q = v * 2 - 1;
      y = -Math.sign(q) * Math.log(1 - Math.abs(q) * 0.98) * 260;
    } else y = (iy + v) * S;
    if (u < galaxy(x, flat ? 0 : y, z) * 0.6)
      out.push({ id: `${l}:${ix}:${iy}:${iz}:${k}`, l, x, y, z, w, seed: mix32(l, ix, iy, iz, k + 991) });
  }
  return out;
}
const tint = T => {
  const k = [
    [2600, 1, 0.42, 0.2],
    [4000, 1, 0.62, 0.36],
    [5800, 1, 0.9, 0.74],
    [7600, 0.92, 0.95, 1],
    [12000, 0.68, 0.8, 1],
    [26000, 0.52, 0.68, 1],
  ];
  let i = 0;
  while (i < 4 && T > k[i + 1][0]) i++;
  const f = clamp((T - k[i][0]) / (k[i + 1][0] - k[i][0]), 0, 1);
  return [1, 2, 3].map(c => lerp(k[i][c], k[i + 1][c], f));
};
/* 奇特的恆星。脈衝星與黑洞沿用舊的抽籤；其餘四種另外用獨立的雜湊決定，不動原本的亂數順序，所以舊存檔的星球與軌道都不變。
   R 是「不能靠近的半徑」（雙星取兩顆都包住的大小），R0 是原本那顆恆星的半徑，行星軌道一律由 R0 推算 */
const ODD = ['脈衝星', '黑洞', '雙星', '紅巨星', '白矮星', '磁星'];
const orbit0 = S => S.a0 || Math.max(0.34 * AU * Math.sqrt((S.R0 || S.R) / 109), (S.R0 || S.R) * 11);
function odd(s, i) {
  const l = s.l;
  if (s.home || l > 5 || i.kind) return;
  const r = prng(mix32(s.seed, 7, 31, 5, 9)),
    q = r(),
    v = r(),
    R0 = i.R,
    a = orbit0(i);
  if (q < 0.075 && l > 0) {
    const c = l > 1 && l !== 5,
      T = c ? 3100 + v * 500 : 10500 + v * 5000,
      ra = R0,
      rb = R0 * (c ? 1.15 + v * 0.4 : 0.5 + v * 0.2),
      sep = (ra + rb) * (1.55 + v * 0.3),
      ma = c ? 0.4 : 0.66;
    Object.assign(i, {
      kind: 'binary',
      cls: '雙星',
      R0,
      R: Math.max(sep * (1 - ma) + ra, sep * ma + rb),
      two: {
        sep,
        ra,
        rb,
        ma,
        T,
        col: tint(T),
        P: 28000 * Math.pow(sep / AU, 1.5),
        n: new V3((r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5).normalize(),
        w: r() * TAU,
      },
    });
  } else if (q > 0.075 && q < 0.125 && l > 0 && l < 5)
    Object.assign(i, { kind: 'giant', cls: '紅巨星', R0, R: a * (0.17 + v * 0.05), T: 3200, col: [1, 0.5, 0.24] });
  else if (q > 0.125 && q < 0.17 && l < 4)
    Object.assign(i, {
      kind: 'dwarf',
      cls: '白矮星',
      R0,
      R: 3,
      T: 15000,
      col: [0.7, 0.84, 1],
      sh: (a * (0.3 + v * 0.1)) / 3,
    });
  else if (q > 0.17 && q < 0.2)
    Object.assign(i, { kind: 'magnetar', cls: '磁星', R0, R: 8, T: 11000, col: [0.74, 1, 0.84] });
}
function info(s) {
  if (s.i) return s.i;
  const r = prng(s.seed),
    l = s.l,
    t = r(),
    T = s.home
      ? 5750
      : [
          2700 + t * 900,
          3800 + t * 1100,
          5100 + t * 1000,
          7200 + t * 2400,
          10000 + t * 9000,
          3500 + t * 1000,
          16000 + t * 12000,
          t < 0.5 ? 3400 : 21000,
        ][l];
  s.i = { T, col: tint(T), R: 109 * [0.35, 0.62, 1, 1.6, 3, 9, 16, 38][l] * (0.8 + r() * 0.5), cls: CLS[l] };
  const q = prng(s.seed ^ 0x3c6ef372)();
  if (!s.home && l < 6 && q < 0.07)
    Object.assign(
      s.i,
      q < 0.035
        ? { kind: 'pulsar', cls: '脈衝星', T: 28000, col: [0.62, 0.8, 1], R: 8, a0: 560 }
        : { kind: 'hole', cls: '黑洞', T: 9000, col: [1, 0.72, 0.45], R: 50, a0: 820 },
    );
  odd(s, s.i);
  s.i.name = s.home
    ? '爐心'
    : l > 3
      ? N1[(r() * 18) | 0] + N1[(r() * 18) | 0] + '宿'
      : N1[(r() * 18) | 0] + '-' + (100 + ((r() * 8900) | 0));
  return s.i;
}
const HOME = {
  id: 'home',
  home: true,
  l: 2,
  x: 27000 * Math.cos(2.257),
  y: 40,
  z: 27000 * Math.sin(2.257),
  w: 0.6,
  seed: 20261222,
};

/* 行星系：種子 → 軌道根數、型態、人口。每顆星球的損傷狀態掛在 st 上 */
const KIND = ['類地行星', '熔岩星', '冰封行星', '荒岩星', '氣態巨行星', '海洋星', '結晶星', '都市星'];
function mkPlanet(star, type, name, a, r, o = {}) {
  const j = () => 0.82 + r() * 0.36,
    atm = [
      [0.22, 0.58, 1],
      [1, 0.36, 0.15],
      [0.42, 0.8, 1],
      [0.16, 0.13, 0.11],
      [0.75, 0.6, 0.42],
    ][type];
  interface PShape {
    star: any;
    type: any;
    name: any;
    a: any;
    R: number;
    seed: number[];
    atm: number[];
    city: number[];
    tint: number[];
    cloud: number;
    lava: number;
    ring: boolean;
    pop: number;
    e: number;
    inc: number;
    w: number;
    M0: number;
    tilt: number;
    spin: number;
    rot: number;
    tough: number;
    v: number;
    pos: V3;
    prev: V3;
    st: any;
    kind?: any;
    T?: any;
  }
  const p: PShape = {
    star,
    type,
    name,
    a,
    R: type === 4 ? 6 + r() * 5 : type === 3 ? 0.4 + r() * 0.5 : 0.7 + r() * 0.8,
    seed: [r() * 40, r() * 40, r() * 40],
    atm: atm.map(c => c * j()),
    city: [
      [1, 0.7, 0.34],
      [0.5, 0.92, 1],
      [0.72, 1, 0.9],
      [1, 0.85, 0.6],
      [1, 0.8, 0.5],
    ][type],
    tint: type === 0 ? [j(), 1, j()] : [j() * 1.05, j(), j()],
    cloud: [1, 0.5, 0.55, 0, 0.35][type],
    lava: type === 1 ? 1 : 0,
    ring: type === 4 ? r() < 0.5 : type === 2 && r() < 0.4,
    pop: [1.2e9 + r() * 1.1e10, 2e7 + r() * 9e7, 1e8 + r() * 1.2e9, 1e5 + r() * 4e6, 3e5 + r() * 3e7][type],
    e: r() * r() * 0.22,
    inc: (r() - 0.5) * 0.09,
    w: r() * TAU,
    M0: r() * TAU,
    tilt: 0.05 + r() * 0.4,
    spin: 0.012 + r() * 0.02,
    rot: r() * 6,
    tough: type === 4 ? 2 : 1,
    v: r() * 2 - 1,
    pos: new V3(),
    prev: new V3(),
    st: { integrity: 100, alive: -1, dead: false, snap: null },
    ...o,
  };
  p.kind = p.kind || (type === 2 && p.ring ? '冰環星' : KIND[type]);
  p.T = 43200 * Math.pow(a / AU, 1.5);
  p.st.alive = p.pop;
  return p;
}
/* 後來才加的三種星球：行星照舊生成完，再用獨立的雜湊挑幾顆改型，所以既有亂數順序、其他星球都不受影響。
   玩家已經打過的舊星球（存檔裡沒有型態 k，或 k 是舊型態）維持原樣 */
const TURN = [
    [
      [5, 0.3],
      [7, 0.17],
    ],
    [],
    [[6, 0.3]],
    [
      [6, 0.24],
      [7, 0.1],
    ],
    [],
  ],
  NEW = {
    5: { atm: [0.13, 0.62, 0.95], city: [1, 0.84, 0.56], cloud: 1, R: [1.1, 0.9], pop: [1.4e9, 8e9], ring: 0 },
    6: { atm: [0.44, 0.52, 1], city: [0.42, 0.95, 1], cloud: 0.14, R: [0.7, 0.6], pop: [2e6, 9e7], ring: 0.4 },
    7: { atm: [0.62, 0.6, 0.58], city: [1, 0.71, 0.37], cloud: 0.26, R: [0.95, 0.6], pop: [3e10, 1.1e11], ring: 0.2 },
  };
function turn(p, s, i) {
  const r = prng(mix32(s.seed, i, p.type, 5021, 3));
  let x = r(),
    T = 0;
  for (const [t, w] of TURN[p.type]) {
    if (x < w) {
      T = t;
      break;
    }
    x -= w;
  }
  const old = store.pl.get(s.id + '/' + i);
  if (old && (old.k ?? 0) < 5) return;
  if (!T) return;
  const N = NEW[T],
    j = () => 0.88 + r() * 0.24;
  Object.assign(p, {
    type: T,
    atm: N.atm.map(c => c * j()),
    city: N.city,
    tint: [j(), j(), j()],
    cloud: N.cloud,
    lava: 0,
    R: N.R[0] + r() * N.R[1],
    pop: N.pop[0] + r() * (N.pop[1] - N.pop[0]),
    ring: r() < N.ring,
    kind: KIND[T],
  });
  p.st.alive = p.pop;
}
// 恆星清單每次重算都會產生新物件；凡是要記住或互相比對的恆星都先過這裡，同一編號永遠是同一個物件
const known = new Map(),
  oneStar = s => {
    const k = known.get(s.id);
    if (k) return k;
    known.set(s.id, s);
    return s;
  };
const systems = new Map();
function systemOf(s) {
  s = oneStar(s);
  let y = systems.get(s.id);
  if (y) return y;
  const r = prng(s.seed ^ 0x5bd1e995),
    S = info(s);
  y = [];
  if (s.home)
    y.push(
      mkPlanet(s, 1, '赤窯', 0.42 * AU, r, {
        R: 0.92,
        v: 0,
        seed: [11.3, 2.4, 8.8],
        pop: 4.73e7,
        atm: [1, 0.36, 0.15],
        tint: [1, 1, 1],
        spin: 0.028,
        ring: false,
      }),
      mkPlanet(s, 0, '青釉', AU, r, {
        R: 1,
        v: 0,
        seed: [3.1, 7.7, 1.9],
        pop: 8.264e9,
        atm: [0.22, 0.58, 1],
        tint: [1, 1, 1],
        tilt: 0.16,
        rot: 0,
        spin: 0.02,
        w: 0,
        M0: 2.2,
        e: 0.017,
      }),
      mkPlanet(s, 3, '灰胎', 1.55 * AU, r),
      mkPlanet(s, 4, '大甕', 4.8 * AU, r, { ring: false, R: 10.4 }),
      mkPlanet(s, 2, '霜環', 9.2 * AU, r, {
        R: 1.3,
        v: 0,
        seed: [5.6, 14.2, 6.1],
        pop: 9.12e8,
        atm: [0.42, 0.8, 1],
        tint: [1, 1, 1],
        ring: true,
        kind: '冰環星',
        tilt: 0.16,
        spin: 0.016,
      }),
    );
  else {
    const n = 3 + ((r() * 6) | 0);
    let a = orbit0(S);
    for (let k = 0; k < n; k++) {
      if (k) a *= 1.42 + r() * 0.7;
      const t = k / (n - 1),
        q = r();
      y.push(
        mkPlanet(
          s,
          t < 0.28 ? (q < 0.6 ? 1 : 3) : t < 0.62 ? (q < 0.68 ? 0 : q < 0.85 ? 3 : 1) : q < 0.52 ? 4 : 2,
          N1[(r() * 18) | 0] + N2[(r() * 16) | 0],
          a,
          r,
        ),
      );
    }
  }
  if (!s.home) y.forEach((p, i) => turn(p, s, i));
  y.forEach((p, i) => store.apply(p, s.id + '/' + i));
  systems.set(s.id, y);
  return y;
}
// 克卜勒方程 M=E−e·sinE：Danby 初值 ＋ 牛頓法
function kepler(p, t) {
  const m = (p.M0 + (TAU * t) / p.T) % TAU;
  let E = m + 0.85 * p.e * Math.sign(Math.sin(m));
  for (let i = 0; i < 6; i++) {
    const d = (E - p.e * Math.sin(E) - m) / (1 - p.e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-10) break;
  }
  const x = p.a * (Math.cos(E) - p.e),
    z = p.a * Math.sqrt(1 - p.e * p.e) * Math.sin(E),
    c = Math.cos(p.w),
    s = Math.sin(p.w),
    X = x * c - z * s,
    Z = x * s + z * c;
  p.pos.set(X, Z * Math.sin(p.inc), Z * Math.cos(p.inc));
  return p.pos;
}

/* 恆星場：每層一段實例緩衝；速度越快，小尺度層淡出（速度 LOD）；光行差與都卜勒在頂點著色器計算 */
const AB = `uniform vec3 uV;uniform float uB;vec3 ab(vec3 n){float c=dot(n,uV),k=1.+uB*c;return normalize(uV*((c+uB)/k)+(n-uV*c)*(sqrt(1.-uB*uB)/k));}`;
const STREAK = `vec4 P0=projectionMatrix*vec4(mat3(viewMatrix)*d0,1.),P1=projectionMatrix*vec4(mat3(viewMatrix)*d1,1.);if(P0.w<.05||P1.w<.05){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 a=P0.xy/P0.w*uRes,b=P1.xy/P1.w*uRes,dl=a-b;float L=length(dl);vec2 e=L>.5?dl/L:vec2(1.,0.);q=position.xy;vec2 s=mix(b,a,q.x*.5+.5)+e*q.x*sz+vec2(-e.y,e.x)*q.y*sz;gl_Position=vec4(s/uRes,.99999,1.);`;
const quadGeo = n => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = n;
  return g;
};
const viewU = {
  uV: { value: new V3(0, 0, -1) },
  uB: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uPx: { value: 1 },
};
const stars = new (class {
  declare L: any;
  declare A: Float32Array;
  declare C: Float32Array;
  declare n: number;
  declare aA: any;
  declare aC: any;
  declare u: any;
  declare mesh: Mesh3;
  constructor() {
    let n = 1;
    this.L = LV.map((v, l) => {
      const cap = (v.flat ? 49 : 343) * v.m,
        o = { l, S: v.S, flat: v.flat, at: n, cap, key: '', c: [0, 0, 0], list: [], al: 0 };
      n += cap;
      return o;
    });
    this.A = new Float32Array(n * 4);
    this.C = new Float32Array(n * 4);
    this.n = n;
    const g = quadGeo(n);
    this.aA = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage);
    this.aC = new THREE.InstancedBufferAttribute(this.C, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.aA);
    g.setAttribute('aC', this.aC);
    this.u = {
      ...viewU,
      uAn: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
      uG: { value: G2W },
      uMv: { value: new V3() },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `/*@glsl stars.vert*/`,
        fragmentShader: `varying vec2 q;varying vec3 vC;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vC*(exp(-r*4.)-.018),1.);}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
    scene.add(this.mesh);
  }
  put(i, s, c, l) {
    const k = tint(s.home ? 5750 : info(s).T),
      q = i * 4;
    this.A[q] = s.x - c[0];
    this.A[q + 1] = s.y - c[1];
    this.A[q + 2] = s.z - c[2];
    this.A[q + 3] = s === univ.star || s.id === univ.star?.id ? 0 : LV[s.l].S ** 2 * (1.2 + 11 * s.w ** 6);
    this.C.set([k[0], k[1], k[2], l], q);
  }
  fill(o, g) {
    const { S, flat, l } = o,
      I = [g.x, g.y, g.z].map(v => Math.floor(v / S));
    if (flat) I[1] = 0;
    o.key = I.join();
    o.c = [(I[0] + 0.5) * S, flat ? 0 : (I[1] + 0.5) * S, (I[2] + 0.5) * S];
    const out = (o.list = []);
    for (let x = -3; x < 4; x++)
      for (let y = flat ? 0 : -3; y < (flat ? 1 : 4); y++)
        for (let z = -3; z < 4; z++) cellStars(l, I[0] + x, flat ? 0 : I[1] + y, I[2] + z, out);
    for (let i = 0; i < o.cap; i++)
      if (i < out.length) this.put(o.at + i, out[i], o.c, l);
      else this.A[(o.at + i) * 4 + 3] = 0;
    for (const a of [this.aA, this.aC]) {
      a.addUpdateRange(o.at * 4, o.cap * 4);
      a.needsUpdate = true;
    }
  }
  cells = cellStars;
  dirty() {
    for (const o of this.L) o.key = '';
  }
  update(g, v) {
    // g：鏡頭銀河座標；v：速度（光年／秒，銀河座標系）
    const sp = v.length() / 40;
    for (const a of [this.aA, this.aC]) a.clearUpdateRanges();
    let budget = 2;
    for (const o of this.L) {
      o.al = 1 - sstep(0.12, 0.55, sp / o.S);
      const k = [g.x, g.y, g.z].map(x => Math.floor(x / o.S));
      if (o.flat) k[1] = 0;
      if (o.al > 0 && k.join() !== o.key && (budget-- > 0 || o.key === '')) this.fill(o, g);
      this.u.uAn.value[o.l].set(o.c[0] - g.x, o.c[1] - g.y, o.c[2] - g.z, o.al);
    }
    const h = this.L[2];
    this.put(0, HOME, h.c, 2);
    this.aA.addUpdateRange(0, 4);
    this.aC.addUpdateRange(0, 4);
    this.aA.needsUpdate = this.aC.needsUpdate = true;
    this.u.uMv.value.copy(v).multiplyScalar((1 + rig.wf * 1.3) / 40);
  }
  wonders(g) {
    const b = {};
    for (const o of this.L)
      if (o.l < 6)
        for (const s of o.list) {
          const k = info(s).kind;
          if (!k) continue;
          const d = Math.hypot(s.x - g.x, s.y - g.y, s.z - g.z);
          if (s.id !== univ.star.id && (!b[k] || d < b[k].d)) b[k] = { s, d };
        }
    return Object.values(b).sort((x, y) => (x as any).d - (y as any).d);
  } // 每一種奇特恆星各找最近的一顆
  near(g, n) {
    const a = [];
    const t = s => {
      const d = Math.hypot(s.x - g.x, s.y - g.y, s.z - g.z);
      if (s.id !== univ.star.id) a.push({ s, d });
    };
    t(HOME);
    for (const o of this.L) if (o.l < 6 && o.al > 0.5) for (const s of o.list) t(s);
    a.sort((x, y) => x.d - y.d);
    return a.slice(0, n).map(o => ({ s: oneStar(o.s), d: o.d }));
  }
})();
/* 無尺度太空塵：兩層單位方盒依速度的對數接力淡入淡出，任何速度都有掠過感 */
const dust = new (class {
  declare o: V3[];
  declare u: any;
  declare mesh: Mesh3;
  constructor(n = 360) {
    const g = quadGeo(n * 2),
      a = new Float32Array(n * 8);
    for (let i = 0; i < n * 2; i++) a.set([Math.random(), Math.random(), Math.random(), i < n ? 0 : 1], i * 4);
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
    this.o = [new V3(), new V3()];
    this.u = {
      ...viewU,
      uO: { value: [new V3(), new V3()] },
      uS: { value: [new V3(), new V3()] },
      uAl: { value: [0, 0] },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec4 aA;varying vec2 q;varying vec3 vC;uniform vec3 uO[2],uS[2];uniform float uAl[2],uPx;uniform vec2 uRes;${AB}
void main(){int l=int(aA.w+.5);vec3 r=fract(aA.xyz-uO[l])-.5;float D=length(r),k=uAl[l]*smoothstep(.5,.34,D)*smoothstep(.015,.06,D);if(k<.01){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 d0=ab(r/D),d1=ab(normalize(r+uS[l]));float sz=(.55+.05/D)*uPx;${STREAK}vC=vec3(.5,.66,.78)*k*(.55+uB*1.6)*sz/(sz+L*.06);}`,
        fragmentShader: `varying vec2 q;varying vec3 vC;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vC*(1.-r),1.);}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    scene.add(this.mesh);
  }
  update(v, dt) {
    const sp = v.length(),
      s = Math.log(Math.max(sp, 1e-3)) / Math.log(8) + 0.35,
      i = Math.floor(s),
      f = s - i;
    for (let k = 0; k < 2; k++) {
      const box = 8 ** (i + k),
        slot = (((i + k) % 2) + 2) % 2,
        o = this.o[slot];
      if ((o as any).box !== box) {
        (o as any).box = box;
        o.set(Math.random(), Math.random(), Math.random());
      }
      o.addScaledVector(v, dt / box);
      o.set(o.x - Math.floor(o.x), o.y - Math.floor(o.y), o.z - Math.floor(o.z));
      this.u.uO.value[slot].copy(o);
      this.u.uS.value[slot].copy(v).multiplyScalar(1 / 40 / box);
      this.u.uAl.value[slot] = (k ? f : 1 - f) * sstep(0.02, 0.4, sp);
    }
  }
})();

/* 天空：從飛船所在位置對銀河密度做體積光線步進，分條帶逐幀更新並交叉淡入 */
const SKYW = GFX.sky,
  skies = [0, 1].map(
    () =>
      new THREE.WebGLRenderTarget(SKYW, SKYW / 2, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        wrapS: THREE.RepeatWrapping,
      }),
  );
const skyBake = pass(`/*@glsl sky-bake.frag*/`, { uPos: { value: new V3() }, uW: { value: W2G } });
const skyU = { ...viewU, t0: { value: skies[0].texture }, t1: { value: skies[1].texture }, uMix: { value: 0 } };
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyU,
    vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `/*@glsl sky.frag*/`,
  }),
);
sky.frustumCulled = false;
sky.renderOrder = 50;
/* 實體都畫完才畫天空（深度在最遠處），被擋住的像素就不用算 */ scene.add(sky);
const skyJob = {
  cur: 0,
  at: new V3(1e9, 0, 0),
  row: -1,
  to: new V3(),
  N: 8,
  strip() {
    const rt = skies[1 - this.cur],
      h = rt.height / this.N;
    rt.scissorTest = true;
    rt.scissor.set(0, this.row * h, rt.width, h);
    skyBake.uniforms.uPos.value.copy(this.to).multiplyScalar(1e-3);
    blit(skyBake, rt);
    renderer.setRenderTarget(null);
    if (++this.row >= this.N) {
      this.row = -1;
      this.at.copy(this.to);
      this.cur = 1 - this.cur;
      this.fade = 0;
    }
  },
  update(g, rd, all?) {
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + rd * 5);
      skyU.uMix.value = this.cur ? this.fade : 1 - this.fade;
      if (!all) return;
    }
    if (this.row < 0 && g.distanceTo(this.at) > 150 + Math.abs(g.y) * 0.03) {
      this.to.copy(g);
      this.row = 0;
    }
    if (this.row >= 0)
      do this.strip();
      while (all && this.row >= 0);
    if (all) {
      this.fade = 1;
      skyU.uMix.value = this.cur;
    }
  },
  fade: 1,
};

/* 天體：恆星本體、眩光、遠方行星 */
const mkSunU = () => ({
    uC: { value: new V3(1, 1, 1) },
    uTime: sunT,
    uSz: { value: 0.2 },
    uI: { value: 1 },
    uCo: { value: 0.1 },
    uNr: { value: 0 },
    uK: { value: 0 },
    uFl: sunF,
  }),
  sunT = { value: 0 },
  sunF = { value: 0 },
  sunU = mkSunU(),
  sunU2 = mkSunU();
const KIND_K = { giant: 1, dwarf: 2, magnetar: 3 }; // sun.frag 用的編號
const sunBall = new THREE.Mesh(
  new THREE.SphereGeometry(1, 96, 64),
  new THREE.ShaderMaterial({
    uniforms: sunU,
    vertexShader: `uniform int uK;uniform float uTime;varying vec3 vO,vN,vV;${NOISE}void main(){vO=position;vec3 q=position;if(uK==1)q*=1.+.075*(fbm(position*1.7+vec3(0.,uTime*.006,3.),3)-.5);vec4 w=modelMatrix*vec4(q,1.);vN=normalize(mat3(modelMatrix)*position);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `/*@glsl sun.frag*/`,
  }),
);
const sunGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    uniforms: sunU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uSz;varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=q*uSz;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `/*@glsl sun-glow.frag*/`,
  }),
);
// 雙星的第二顆：同一套著色器，自己的顏色與大小
const sunBall2 = new THREE.Mesh(sunBall.geometry, sunBall.material.clone()),
  sunGlow2 = new THREE.Mesh(sunGlow.geometry, sunGlow.material.clone());
sunBall2.material.uniforms = sunGlow2.material.uniforms = sunU2;
sunBall2.visible = sunGlow2.visible = false;
/* 特殊恆星：一片面向鏡頭的四邊形，逐像素追蹤光線。單位＝恆星半徑（黑洞為事件視界） */
const exoU = {
  ...skyU,
  uO: { value: new V3() },
  uSz: { value: 1 },
  uTime: sunT,
  uAx: { value: new V3(0.34, 0.9, 0.27).normalize() },
  uX: { value: new THREE.Vector4(1, 0, 0, 0) },
};
const EXV = `uniform float uSz;varying vec3 vR;void main(){vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=position.xy*uSz;vR=transpose(mat3(viewMatrix))*m.xyz;gl_Position=projectionMatrix*m;}`;
const exoMat = f =>
  new THREE.ShaderMaterial({
    uniforms: exoU,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: EXV,
    fragmentShader: `precision highp float;varying vec3 vR;uniform vec3 uO,uAx;uniform float uTime,uMix;uniform sampler2D t0,t1;${NOISE}${f}`,
  });
const EXO = {
  // 黑洞：數值積分史瓦西時空的光子路徑（a=−1.5h²r/r⁵），吸積盤穿越平面時取樣，背景星空跟著彎曲
  hole: { r: 15, m: exoMat(`/*@glsl blackhole.frag*/`) },
  // 脈衝星：兩道傾斜於自轉軸的輻射束，視線與光束中心線的最近距離決定亮度
  pulsar: { r: 64, m: exoMat(`/*@glsl pulsar.frag*/`) },
  // 白矮星：殘骸環與拋出去的外殼（外殼的大小寫在 info 的 sh）；磁星：星震的火球與往外推的薄殼
  dwarf: { r: 64, m: exoMat(`/*@glsl dwarf.frag*/`) },
  magnetar: { r: 46, m: exoMat(`/*@glsl magnetar.frag*/`) },
};
const exo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), EXO.hole.m);
exo.frustumCulled = false;
exo.renderOrder = -1;
exo.visible = false;
scene.add(exo);
for (const m of [sunBall, sunGlow, sunBall2, sunGlow2]) {
  m.frustumCulled = false;
  scene.add(m);
}
sunGlow.renderOrder = sunGlow2.renderOrder = -1;
// 頂點著色器裡用的「先算離鏡頭多遠，再照同一條公式壓縮」，和 comp() 一致
const CZ = `uniform vec3 uEye;uniform float uUn;vec3 cz(vec3 p){p=(p-uEye)/uUn;float d=max(length(p),1e-4);return cameraPosition+p*((d<100.?d:200.-1e4/d)/d);}`;
const starU = {
  uEye: { value: new V3() },
  uUn: { value: 1 },
  uTime: sunT,
  uFl: sunF,
  uTw: { value: 0 },
  uA: { value: 0 },
};
/* 雙星之間的氣流：大的那顆被扯出一道火，繞著小的那顆轉進去 */
const flow = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1, 120, 14),
  new THREE.ShaderMaterial({
    uniforms: {
      ...starU,
      uP: { value: new V3() },
      uQ: { value: new V3() },
      uN: { value: new V3(0, 1, 0) },
      uRp: { value: 1 },
      uRq: { value: 1 },
      uCp: { value: new V3() },
      uCq: { value: new V3() },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `${CZ}uniform vec3 uP,uQ,uN;uniform float uRp,uRq;varying vec2 vS;varying float vF;varying vec3 vO;
 vec3 path(float u){vec3 x=normalize(uQ-uP),y=cross(uN,x);vec3 a=uP+x*uRp*.80;float w=2.35+(max(u,.42)-.42)/.58*7.4,r=uRq*mix(1.95,1.03,smoothstep(.42,1.,u));if(u>.42)return uQ+(x*cos(w)-y*sin(w))*r;
  vec3 b=uQ+(x*cos(2.35)-y*sin(2.35))*uRq*1.95,t=normalize(x*-sin(2.35)-y*cos(2.35)),c=b-t*distance(a,b)*.55;float s=clamp(u/.42,0.,1.);return mix(mix(a,c,s),mix(c,b,s),s);}
 void main(){float u=uv.x,g=uv.y*6.2831853;vec3 p=path(u),t=normalize(path(min(u+.004,1.))-path(max(u-.004,0.))),s=normalize(cross(t,uN));float r=mix(uRp*.40,uRq*.13,smoothstep(0.,.36,u));vec2 k=vec2(cos(g),sin(g));vec3 n=s*k.x+uN*k.y;p+=(s*k.x+uN*k.y*mix(1.,.5,smoothstep(.2,.6,u)))*r;
  vS=vec2(u,uv.y);vO=vec3(u*9.,k*1.4);vF=abs(dot(n,normalize(uEye-p)));gl_Position=projectionMatrix*viewMatrix*vec4(cz(p),1.);}`,
    fragmentShader: `precision highp float;varying vec2 vS;varying float vF;varying vec3 vO;uniform float uTime,uA;uniform vec3 uCp,uCq;${NOISE}void main(){float n=fbm(vec3(vO.x*1.3-uTime*.55,vO.yz*1.7),4),z=rdg(vec3(vO.x*.7-uTime*.35,vO.yz*3.6),4);float a=pow(vF,1.6)*smoothstep(.22,.72,n*.55+z*.55)*smoothstep(0.,.05,vS.x)*smoothstep(1.,.84,vS.x);
  gl_FragColor=vec4(mix(pow(uCp,vec3(3.))*1.1,uCq*1.2,smoothstep(.15,.85,vS.x))*a*(1.+.9*vS.x)*uA,1.);}`,
  }),
);
/* 磁星的磁力線：偶極場被越擰越緊，撐不住就斷開、放出耀斑，再從鬆的狀態重新開始 */
const coils = new THREE.Mesh(
  (() => {
    const N = GFX === QUALITY.low ? 24 : 42,
      g = new THREE.InstancedBufferGeometry(),
      b = new THREE.PlaneGeometry(1, 1, 72, 1),
      a = new Float32Array(N * 4);
    g.setIndex(b.index);
    g.setAttribute('position', b.attributes.position);
    g.setAttribute('uv', b.attributes.uv);
    g.instanceCount = N;
    for (let i = 0; i < N; i++) {
      const k = i % 3,
        r = prng(i * 77 + 5);
      a.set(
        [[2.7, 5.2, 9.4][k] * (0.86 + r() * 0.28), ((Math.floor(i / 3) + r() * 0.55) / (N / 3)) * TAU, r(), k],
        i * 4,
      );
    }
    g.setAttribute('aL', new THREE.InstancedBufferAttribute(a, 4));
    return g;
  })(),
  new THREE.ShaderMaterial({
    uniforms: { ...starU, uR: { value: 8 }, uB1: { value: new THREE.Matrix3() }, uPxv: { value: 0.001 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `${CZ}attribute vec4 aL;uniform float uR,uTw,uFl,uTime,uPxv;uniform mat3 uB1;varying vec2 vS;varying float vK,vH;varying vec3 vC;
 vec3 line(float u){float L=aL.x,s0=asin(sqrt(1./L)),th=mix(s0,3.14159265-s0,u),s=sin(th),q=s*s,puff=1.+(.10*uTw+.22*uFl)*q*q,r=L*q*puff,f=aL.y+uTw*(aL.w<.5?1.25:aL.w<1.5?.85:.5)*cos(th)*(.8+.4*aL.z)+uFl*.30*sin(u*17.+aL.z*40.)*q;return uB1*vec3(cos(f)*s*r,cos(th)*r,sin(f)*s*r)*uR;}
 void main(){float u=clamp(uv.x,.001,.999);vec3 P=line(u),a=cz(line(max(u-.006,0.))),b=cz(line(min(u+.006,1.))),c=cz(P);vec4 A=viewMatrix*vec4(a,1.),B=viewMatrix*vec4(b,1.),C=viewMatrix*vec4(c,1.);if(C.z>-.05){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 t=B.xy/-B.z-A.xy/-A.z;t=length(t)>1e-7?normalize(t):vec2(1.,0.);float r0=uR*(.050+.055*aL.z)*(1.+1.2*uFl)/uUn*length(c-cameraPosition)/max(length((P-uEye)/uUn),1e-4),w=max(r0,-C.z*uPxv*1.6);C.xy+=vec2(-t.y,t.x)*(uv.y*2.-1.)*w*2.6;
  vS=vec2(u,uv.y*2.-1.);vH=aL.z;vK=(aL.w<.5?1.:aL.w<1.5?.62:.34)*min(1.,r0/(-C.z*uPxv*1.6)*1.5+.25)*smoothstep(.15,1.2,-C.z)*min(1.,.012/max(w/-C.z,1e-6));vC=mix(vec3(.24,.92,.56),vec3(.75,1.25,.98),aL.z*.6);gl_Position=projectionMatrix*C;}`,
    fragmentShader: `precision highp float;varying vec2 vS;varying float vK,vH;varying vec3 vC;uniform float uTime,uFl,uTw,uA;void main(){float y=vS.y*vS.y,g=exp(-y*26.)*1.25+exp(-y*4.2)*.22-.004,s=vH>.5?1.:-1.,p=fract(vS.x*1.5*s-uTime*(.22+.2*vH)+vH*7.),pl=exp(-p*7.)*smoothstep(0.,.05,p)*1.3+.30,ends=.55+.55*pow(abs(vS.x*2.-1.),4.);
  vec3 c=mix(vC,vec3(2.3,.55,.50),clamp(uFl*.8+smoothstep(1.5,2.6,uTw)*.42,0.,1.));gl_FragColor=vec4(max(c*g*(pl*ends*(.75+.35*uTw)+uFl*.9)*vK*uA,0.),1.);}`,
  }),
);
for (const m of [flow, coils]) {
  m.frustumCulled = false;
  m.renderOrder = -1;
  m.visible = false;
  scene.add(m);
}
const farGeo = new THREE.SphereGeometry(1, 64, 32);
const farMat = p =>
  new THREE.ShaderMaterial({
    uniforms: {
      tA: { value: null },
      tB: { value: null },
      uS: { value: new V3() },
      uAt: { value: new V3(...p.atm) },
      uCi: { value: new V3(...p.city) },
      uSc: sunLight,
      uLava: { value: p.lava },
      uFr: { value: 0 },
      uDead: { value: 0 },
      uOn: { value: 0 },
    },
    vertexShader: `varying vec2 vUv;varying vec3 vN,vV,vO;void main(){vUv=uv;vO=position;vN=normalize(mat3(modelMatrix)*position);vec4 w=modelMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `/*@glsl far-planet.frag*/`,
  });
const sunLight = U.uSunC;

/* 導航與躍遷 */
interface RigShape {
  mode: string;
  pos: V3;
  vel: V3;
  thr: number;
  hold: number;
  yaw: number;
  pit: number;
  roll: number;
  w: any;
  t: number;
  wf: number;
  speed: number;
  q0: Quat;
  q1: Quat;
  m: M4;
  d0?: any;
  dq?: any;
  dT?: any;
  dash?: any;
  cy?: any;
  nf?: any;
  ns?: any;
  os?: any;
  wx?: any;
  wy?: any;
  wr?: any;
}
const rig: RigShape = {
  mode: 'orbit',
  pos: new V3(),
  vel: new V3(),
  thr: 0,
  hold: 0,
  yaw: 0,
  pit: 0,
  roll: 0,
  w: null,
  t: 0,
  wf: 0,
  speed: 0,
  q0: new THREE.Quaternion(),
  q1: new THREE.Quaternion(),
  m: new THREE.Matrix4(),
};
const qLook = (q, dir) => q.setFromRotationMatrix(rig.m.lookAt(new V3(), dir, camera.up));
const _lt = new V3(),
  _mt = new THREE.Matrix4();
// 這個恆星系有哪些恆星：位置 p、半徑 R、顏色 c、照明強度 w。雙星每幀沿軌道移動
function sunsOf(s, t, o?) {
  const S = info(s),
    D = S.two;
  if (!D) return o && o.id === s.id ? o : Object.assign([{ p: new V3(), R: S.R, c: S.col, w: 1 }], { id: s.id });
  if (!o || o.id !== s.id)
    o = Object.assign(
      [0, 1].map(i => ({ p: new V3(), R: i ? D.rb : D.ra, c: i ? D.col : S.col, w: 0 })),
      { id: s.id },
    );
  const lum = (R, T) => R * R * Math.pow(T / 5800, 2.4);
  o[0].w = lum(D.ra, S.T);
  o[1].w = lum(D.rb, D.T);
  const a = D.w + (TAU * t) / D.P,
    e = _lt.set(1, 0, 0).cross(D.n).normalize(),
    x = o[0].p.copy(e).applyAxisAngle(D.n, a);
  o[1].p.copy(x).multiplyScalar(D.sep * D.ma);
  x.multiplyScalar(-D.sep * (1 - D.ma));
  return o;
}
const comp = d => (d < 100 ? d : 200 - 1e4 / d); // 距離壓縮：單調遞增、上限 200，遮擋順序不變
interface UnivShape {
  star: any;
  planets: any[];
  suns: any;
  focus: any;
  near: any;
  target: any;
  t: number;
  job: any;
  low: any[];
  gal: V3;
  pg: V3;
  vg: V3;
  scan: number;
  nearStars: any[];
  want: any;
  galOf(): V3;
  enter(s: any): void;
  load(p: any): Generator<any, void, unknown>;
  small(p: any): Generator<any, void, unknown>;
  hang: number;
  hp: any;
  wait(p: any, ks: any, now: any): boolean;
  step(now: any): void;
  regen(): void;
  finish(p: any): void;
  setFocus(p: any): void;
  dropFocus(): void;
  best(s: any): any;
  distTo(t: any): any;
  aim(t: any): void;
  jump(t?: any): boolean;
  warp(fd: any): void;
  dock(nice?: any): void;
  toggle(): void;
  update(dt: any, rd: any): void;
  place(): void;
  fly?: any;
  undock?: any;
}
const univ: UnivShape = {
  star: HOME,
  planets: [],
  suns: [{ p: new V3(), R: 109, c: [1, 0.9, 0.74], w: 1 }],
  focus: null,
  near: null,
  target: null,
  t: 0,
  job: null,
  low: [],
  gal: new V3(),
  pg: new V3(),
  vg: new V3(),
  scan: 0,
  nearStars: [],
  want: null,
  galOf() {
    return new V3()
      .copy(rig.pos)
      .applyMatrix3(W2G)
      .multiplyScalar(1 / LY)
      .add(new V3(this.star.x, this.star.y, this.star.z));
  },
  enter(s) {
    if (this.job && !this.job.big) this.job = null;
    for (const p of this.planets) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      p.rg?.material.dispose();
      p.la?.dispose();
      p.lb?.dispose();
      p.la = p.lb = null;
    }
    s = this.star = oneStar(s);
    this.planets = systemOf(s);
    this.suns = sunsOf(s, this.t);
    belt.enter(s);
    this.low = [...this.planets];
    const c = info(s).col;
    sunLight.value.set(...(c.map(v => lerp(v, 1, 0.45)) as [number, number, number]));
    sunU.uC.value.set(...(c as [number, number, number]));
    for (const p of this.planets) {
      kepler(p, this.t);
      p.prev.copy(p.pos);
      p.mesh = new THREE.Mesh(farGeo, farMat(p));
      p.mesh.frustumCulled = false;
      p.mesh.rotation.order = 'ZYX';
      p.mesh.renderOrder = -1;
      scene.add(p.mesh);
      if (p.ring) {
        const u = { uSunW: p.mesh.material.uniforms.uS, uFade: { value: 1 } };
        p.rg = new THREE.Mesh(ring.geometry, ringMat({ ...u, uSunC: sunLight }));
        p.rg.rotation.x = -PI / 2;
        p.rg.frustumCulled = false;
        p.rg.renderOrder = 1;
        p.mesh.add(p.rg);
      }
    }
    stars.dirty();
    hud.system();
  },
  // 分時載入：地表烘焙 12 步、CPU 查表 8 步，每幀一步，避免躍遷途中卡頓
  *load(p) {
    while (this.focus && this.focus !== p) yield;
    baked = null;
    for (const [rt, k] of [
      [texA, 0],
      [texB, 1],
      [texC, 2],
    ])
      for (let s = 0; s < 4; s++) {
        bake(rt, p, k, s, 4);
        yield;
      }
    let sum = 0;
    for (let s = 0; s < 8; s++) {
      sum += scars.loadStrip(p, s, 8);
      yield;
    }
    scars.popK = p.pop / sum;
    scars.clear();
    if (p.st.snap) {
      const im = p.st.snap.z ? unpackScar(p.st.snap.z) : p.st.snap;
      for (let s = 0; s < 4; s++) {
        yield;
        scars.restore(im, s, 4);
      }
    }
    baked = p;
  },
  *small(p) {
    p.la ||= mapRT(512, 256);
    p.lb ||= mapRT(512, 256);
    bake(p.la, p, 0);
    bake(p.lb, p, 1);
    yield;
    const u = p.mesh.material.uniforms;
    u.tA.value = p.la.texture;
    u.tB.value = p.lb.texture;
    u.uOn.value = 1;
    hud.thumb(p);
    yield;
  },
  // 烘焙用的著色器還在背景編譯時先等著，畫面才不會停住；同一顆等超過 4 秒就直接做。now：馬上要，不等。
  // 用遊戲的幀時間算，不用時鐘：測試會連續呼叫 advance()，時鐘幾乎不動
  hang: 0,
  hp: null,
  wait(p, ks, now) {
    if (this.hp !== p) {
      this.hp = p;
      this.hang = 0;
    }
    if (!now && !gpu.baked(p.type, ks) && this.hang < 4) return true;
    this.hp = null;
    return false;
  },
  step(now) {
    if (!this.job) {
      if (this.want && baked !== this.want && !(this.focus && this.focus !== this.want)) {
        if (this.wait(this.want, [0, 1, 2, 3], now)) return;
        this.job = this.load(this.want);
        this.job.big = true;
      } else if (this.low.length) {
        const i = Math.max(0, this.low.indexOf(this.want));
        if (this.wait(this.low[i], [0, 1], now)) return;
        const p = this.low.splice(i, 1)[0];
        if (p.star === this.star) this.job = this.small(p);
      }
    }
    if (this.job && this.job.next().done) this.job = null;
  },
  // 顯示卡中斷後，畫在顯示卡裡的貼圖全沒了：眼前的星球立刻重烤，沒載完的重新載入，遠方行星與天空排隊補上。傷痕在記憶體裡，不受影響
  regen() {
    this.job = null;
    detail.bake();
    air.k = '';
    this.low = [...this.planets];
    if (baked)
      for (const [rt, k] of [
        [texA, 0],
        [texB, 1],
        [texC, 2],
      ])
        bake(rt, baked, k);
    skyJob.row = -1;
    skyJob.at.set(1e9, 0, 0);
    skyJob.update(this.gal, 0, true);
  },
  finish(p) {
    this.want = p;
    let n = 0;
    while (baked !== p && n++ < 400) this.step(true);
  },
  setFocus(p) {
    this.focus = p;
    game.planet = p;
    surf.load(p.st);
    parts.n = 0;
    rocks.clear();
    const g = game,
      s = p.st;
    U.uAtm.value.set(...(p.atm as [number, number, number]));
    {
      const L = LOOKS[p.type];
      U.uAir.value = L.air;
      U.uLook.value.set(L.gain, L.gam, L.det * GFX.detail, p.type);
      U.uDet.value = SURF[p.type].bump;
      detail.pick(p.type);
    }
    U.uCity.value.set(...(p.city as [number, number, number]));
    U.uLava.value = p.lava;
    U.uCloud.value = p.cloud;
    U.uIce.value = SURF[p.type].ice;
    U.uHeal.value = 2;
    U.uCrit.value = 0;
    ring.visible = p.ring;
    ringU.uFade.value = 1;
    ring.scale.setScalar(1);
    world.rotation.z = p.tilt;
    world.visible = true;
    g.total = p.pop;
    g.integrity = s.integrity;
    g.alive = g.shown = s.alive;
    g.slow = 1;
    U.uFrac.value = sstep(82, 6, g.integrity);
    if (s.dead) {
      whole(false);
      ruinT.value = 60;
      ember.quaternion.copy(camera.quaternion);
      ring.visible = false;
      ruin.told = true;
      ruin.t = 9;
      g.mode = 'dead';
      hud.end(rig.mode === 'orbit');
    } else {
      whole(true);
      g.mode = 'play';
    }
    hud.planet();
  },
  dropFocus() {
    const p = this.focus,
      g = game;
    if (!p) return;
    scars.drain();
    p.st.dead = g.mode === 'dead' || g.mode === 'critical';
    p.st.integrity = g.integrity;
    p.st.alive = g.alive;
    p.st.snap = p.st.dead || !scars.stamps ? (p.st.dead ? null : p.st.snap) : scars.snapshot();
    const u = p.mesh.material.uniforms;
    u.uFr.value = p.st.dead ? 0 : sstep(82, 6, p.st.integrity);
    u.uDead.value = p.st.dead ? 1 : 0;
    g.mode = 'void';
    g.slow = 1;
    for (let i = entities.length - 1; i >= 0; i--) if (entities[i](0, 0) === false) entities.splice(i, 1);
    missiles.list.length = 0;
    rocks.clear();
    parts.n = 0;
    whole(true);
    phys.solid = false;
    U.uCrit.value = 0;
    body.scale.setScalar(1);
    ruin.snd?.stop(0.4);
    ruin.snd = null;
    world.visible = false;
    ring.visible = false;
    ember.visible = novaRing.visible = false;
    this.focus = null;
    hud.end(false);
    hud.planet();
    store.later(p);
  },
  best(s) {
    const y = systemOf(s);
    return y.reduce((a, b) => (b.pop * (b.st.dead ? 0 : 1) > a.pop * (a.st.dead ? 0 : 1) ? b : a));
  },
  distTo(t) {
    if (!t) return 0;
    if (t.pos)
      return t.star === this.star
        ? t.pos.distanceTo(rig.pos)
        : Math.hypot(t.star.x - this.gal.x, t.star.y - this.gal.y, t.star.z - this.gal.z) * LY;
    return Math.hypot(t.x - this.gal.x, t.y - this.gal.y, t.z - this.gal.z) * LY;
  },
  aim(t) {
    this.target = t && !t.pos && !t.belt ? oneStar(t) : t;
    hud.nav(true);
  },
  /* 對數躍遷：前半程 x=a(e^{kt}−1)，後半程鏡像；時間只隨距離的對數成長。
    前半用起點座標、後半用終點座標計算，兩端都有完整精度。 */
  jump(t = this.target) {
    if (t?.belt) {
      if (rig.mode === 'orbit') this.undock();
      this.aim(t);
      hud.tip(input.touch ? '按「飛往」就會自動飛過去' : '對準小行星帶，按住 Shift 飛過去');
      return false;
    }
    if (!t || !['play', 'dead', 'void'].includes(game.mode) || rig.mode === 'warp') return false;
    const p = t.pos ? t : this.best(t);
    if (!game.time) hud.time(hud.lastT);
    if (p === this.focus) {
      if (rig.mode === 'flight') this.dock();
      return false;
    }
    kepler(p, this.t);
    const o0 = rig.pos.clone().sub(p.pos);
    if (p.star !== this.star)
      o0.add(
        new V3(this.star.x - p.star.x, this.star.y - p.star.y, this.star.z - p.star.z)
          .applyMatrix3(G2W)
          .multiplyScalar(LY),
      );
    const od = o0.clone().normalize(),
      end = niceDir(p);
    for (let i = 0; i < 20 && end.dot(od) < 0.3; i++) end.addScaledVector(od, 0.25).normalize();
    const o1 = end.multiplyScalar(fitD * p.R),
      dir = o1.clone().sub(o0),
      D = dir.length();
    dir.divideScalar(D);
    const a0 = 0.5 * (this.focus?.R || 1),
      a1 = 0.45 * p.R,
      La = Math.log(D / 2 / a0 + 1),
      Lb = Math.log(D / 2 / a1 + 1),
      T = clamp(1.9 + 0.36 * Math.log(D), 3.2, 14) / (TUNE.warp as any),
      k = (La + Lb) / T;
    rig.w = {
      p,
      dir,
      D,
      o1,
      a0,
      a1,
      k,
      ta: La / k,
      T,
      t: 0,
      f: this.focus,
      p0: this.focus ? rig.pos.clone().sub(this.focus.pos) : rig.pos.clone(),
      half: false,
      b0: [],
      b1: [],
    };
    const dodge = (c, o, r, rel) => {
      const d = dir.clone().multiplyScalar(rel),
        x = c.clone().sub(o).dot(d),
        n = o.clone().addScaledVector(d, x).sub(c),
        l = n.length();
      if (x > 0 && x < D / 2 && l < r) {
        if (l < r * 0.05) n.copy(tangent(d));
        n.normalize();
        return [{ x, v: n.multiplyScalar(r - l) }];
      }
      return [];
    };
    const O = new V3();
    if (this.focus) rig.w.b0.push(...dodge(this.focus.pos, rig.pos, this.focus.R * 2.1, 1));
    rig.w.b0.push(...dodge(O, rig.pos, info(this.star).R * 3, 1));
    rig.w.b1.push(...dodge(O, p.pos.clone().add(o1), info(p.star).R * 3, -1));
    rig.mode = 'warp';
    rig.t = 0;
    rig.q0.copy(camera.quaternion);
    orbit.enabled = false;
    input.down = false;
    this.want = p;
    gpu.baked(p.type, [0, 1, 2, 3]); // 目的地的著色器趁飛行途中先編
    this.target = p;
    ship.kick(1);
    {
      const s = store.s,
        l = D / LY;
      s.warps++;
      s.ly += l;
      s.far = Math.max(s.far, l);
    }
    sfx.play('jump', { gain: 0.9, prio: true });
    hud.end(false);
    hud.planet();
    return true;
  },
  warp(fd) {
    const w = rig.w,
      W = rig;
    if ((W.t += fd) < 0.85) {
      W.pos.copy(w.p0);
      if (w.f) W.pos.add(w.f.pos);
      camera.quaternion.slerpQuaternions(W.q0, qLook(W.q1, w.dir), sstep(0, 0.85, W.t));
      W.speed = 0;
      return;
    }
    const bump = (l, x) => {
      for (const b of l) W.pos.addScaledVector(b.v, sstep(0, 1, 1 - Math.abs(x - b.x) / b.x));
    };
    if (!w.t) {
      fx.punch(0.4, 0, 0.18, [0.6, 1, 0.95]);
      ship.kick(1);
    }
    w.t += fd;
    if (w.t < w.ta) {
      const x = w.a0 * (Math.exp(w.k * w.t) - 1);
      W.pos.copy(w.p0).addScaledVector(w.dir, x);
      if (w.f) W.pos.add(w.f.pos);
      bump(w.b0, x);
      W.speed = w.k * (x + w.a0);
      camera.quaternion.slerp(flight.peek(qLook(W.q1, w.dir)), 1 - Math.exp(-fd * 6));
    } else {
      if (!w.half) {
        w.half = true;
        if (w.p.star !== this.star) {
          if (this.focus) this.dropFocus();
          this.enter(w.p.star);
        }
      }
      const r = Math.max(0, w.a1 * (Math.exp(w.k * Math.max(0, w.T - w.t)) - 1));
      W.pos.copy(w.p.pos).add(w.o1).addScaledVector(w.dir, -r);
      bump(w.b1, r);
      W.speed = w.k * (r + w.a1);
      camera.quaternion.slerp(
        flight.peek(qLook(W.q1, w.p.pos.clone().sub(W.pos))),
        1 - Math.exp(-fd * (r < w.p.R * 30 ? 7 : 4)),
      );
      if (w.t >= w.T) {
        if (baked !== w.p) this.finish(w.p);
        if (this.focus !== w.p) {
          this.dropFocus();
          this.setFocus(w.p);
        }
        store.arrive(w.p);
        W.w = null;
        W.vel.set(0, 0, 0);
        this.dock(true);
        flight.whip();
        sfx.play('jump', { gain: 0.5, rate: 0.62, offset: 0.8 });
        fx.punch(0.3, 0, 0.1, [0.6, 1, 0.95]);
      }
    }
  },
  dock(nice?) {
    const F = this.focus,
      a = (rig.d0 = rig.pos.clone().sub(F.pos).divideScalar(F.R)),
      n = a.clone().normalize(),
      d = nice ? niceDir(F) : n.clone();
    if (!nice && Math.abs(d.y) > 0.9) d.setY(0.8 * Math.sign(d.y)).normalize();
    if (!moon.staged) moon.stage(d);
    rig.dq = new THREE.Quaternion().setFromUnitVectors(n, d);
    rig.dT = 0.95 + n.angleTo(d) * 0.6;
    rig.mode = 'dock';
    rig.t = 0;
    rig.vel.set(0, 0, 0);
    rig.q0.copy(camera.quaternion);
    orbit.enabled = false;
  },
  toggle() {
    if (!game.time) hud.time(hud.lastT);
    if (rig.mode === 'orbit') this.undock();
    else if (rig.mode === 'flight') {
      const n = this.near;
      if (!n) return;
      if (this.focus === n.p && n.d < 14 * n.p.R) this.dock();
      else this.jump(n.p);
    }
    hud.nav(true);
  },
  // 自由飛行（fly、undock）在 52-flight.js
  update(dt, rd) {
    const fd = game.time ? rd : 0,
      R = rig;
    this.t += dt;
    flight.tick(fd);
    for (const p of this.planets) {
      p.prev.copy(p.pos);
      kepler(p, this.t);
      p.rot += dt * p.spin;
    }
    this.suns = sunsOf(this.star, this.t, this.suns);
    belt.drift(dt);
    if (R.mode === 'orbit') {
      const k = input.keys,
        o = camera.position,
        a = ((k.a || k.arrowleft ? 1 : 0) - (k.d || k.arrowright ? 1 : 0)) * fd * 0.9 * lance.slow,
        z = (k.w ? 1 : 0) - (k.s ? 1 : 0);
      if (a) o.applyAxisAngle(camera.up, -a);
      if (z) o.setLength(clamp(o.length() * Math.exp(-z * fd * 0.8), orbit.minDistance, orbit.maxDistance));
      stick.orbit(o, fd);
      orbit.update();
      R.pos.copy(this.focus.pos).addScaledVector(o, this.focus.R);
      R.speed = 0;
      R.thr = 0;
    } else if (R.mode === 'warp') this.warp(fd);
    else if (R.mode === 'flight') this.fly(fd);
    else {
      const F = this.focus,
        o = R.d0.clone(),
        l = o.length();
      R.t += fd;
      const x = sstep(0, R.dT, R.t);
      o.applyQuaternion(R.q1.identity().slerp(R.dq, x)).setLength(lerp(l, fitD, sstep(0, 0.95, R.t)));
      R.pos.copy(F.pos).addScaledVector(o, F.R);
      camera.quaternion.slerpQuaternions(R.q0, qLook(R.q1, o.clone().negate()), x);
      if (flight.whipK && !CALM)
        camera.quaternion.multiply(
          R.q1.setFromAxisAngle(R.d0.clone().set(0, 0, 1), -flight.whipS * 0.24 * Math.sin(x * PI) * (1 - x)),
        );
      if (x >= 1) flight.whipK = 0;
      R.speed = 0;
      R.thr = 0;
      if (x >= 1) {
        R.mode = 'orbit';
        orbit.enabled = true;
        camera.position.copy(o);
        if (game.mode === 'dead') hud.end(true);
        hud.nav(true);
      }
    }
    // 最近天體、焦點切換、恆星系切換
    let n = null;
    for (const p of this.planets) {
      const d = p.pos.distanceTo(R.pos) - p.R;
      if (!n || d < n.d) n = { p, d };
    }
    this.near = n;
    const F = this.focus;
    if (F && F.pos.distanceTo(R.pos) > 70 * F.R && ['play', 'dead'].includes(game.mode)) this.dropFocus();
    if (!this.focus && n && n.d < 900 * n.p.R && R.mode === 'flight') this.want = n.p;
    if (!this.focus && n && n.d < 58 * n.p.R && baked === n.p && !(R.mode === 'warp' && R.w.p !== n.p))
      this.setFocus(n.p);
    this.hang += rd;
    this.step();
    const f = this.focus;
    if (f) camera.position.copy(R.pos).sub(f.pos).divideScalar(f.R);
    else camera.position.set(0, 0, 0);
    const g = this.galOf();
    if ((this.scan -= rd) < 0) {
      this.scan = 0.4;
      this.nearStars = stars.near(g, 7);
      const c = this.nearStars[0],
        ds = R.pos.length() / LY;
      if (R.mode === 'flight' && !f && c && c.d < ds * 0.8 && ds > 0.05) {
        const o = new V3(g.x - c.s.x, g.y - c.s.y, g.z - c.s.z).applyMatrix3(G2W).multiplyScalar(LY);
        this.enter(c.s);
        R.pos.copy(o);
      }
    }
    this.gal.copy(g);
    const vd = new V3();
    if (R.mode === 'warp' && R.speed) vd.copy(R.w.dir).multiplyScalar(R.speed);
    else if (R.mode === 'flight') vd.copy(R.vel);
    const sp = vd.length();
    R.wf += (sstep(3.1, 8.6, Math.log10(sp + 1)) - R.wf) * (1 - Math.exp(-rd * 5));
    flight.feel(rd);
    const fov =
      FOV + (CALM ? 10 : 34) * R.wf + flight.fov + (R.mode === 'orbit' || R.mode === 'dock' ? 0 : cockpit.k * 12);
    if (Math.abs(fov - camera.fov) > 0.02) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (sp > 1e-6) viewU.uV.value.copy(vd).divideScalar(sp);
    viewU.uB.value = R.wf * 0.62;
    const s = viewU.uRes.value.set(post.rt.width, post.rt.height);
    viewU.uPx.value = Math.max(1, s.y / 850);
    stars.update(
      g,
      vd
        .clone()
        .applyMatrix3(W2G)
        .multiplyScalar(1 / LY),
    );
    dust.update(vd, fd);
    skyJob.update(g, rd);
    camera.updateMatrixWorld(true);
    if (R.wf > 0.02) fx.shake = Math.max(fx.shake, R.wf * 0.16);
    this.place();
    ship.update(
      rd,
      f ? camera.position.length() - 1 : null,
      R.mode === 'warp'
        ? R.w && R.w.t < R.w.ta && R.t > 0.85
          ? 1
          : 0.35
        : R.mode === 'orbit'
          ? 0.12 + flight.mv.length() * (0.6 + 0.4 * flight.run)
          : Math.max(Math.abs(R.thr) * (flight.boost() ? 1 : 0.7), flight.mv.length() * (0.7 + 0.4 * flight.run)),
      R.roll * 0.12,
    );
    const su = ship.u;
    su.uSunC.value.copy(sunLight.value);
    if (f && game.mode !== 'dead') {
      const cd = camera.position.length();
      su.uFd.value.copy(camera.position).divideScalar(-cd);
      const G = GROUND[f.type],
        k = 1 / Math.max(1, (cd - 0.6) * (cd - 0.6) * 1.4),
        dy = Math.max(0.04, 0.5 - 0.5 * su.uFd.value.dot(SUN)),
        S = su.uSunC.value,
        a = LOOKS[f.type].air * 0.42;
      su.uFill.value
        .set(
          (f.atm[0] * a + G[0] * 1.5) * S.x * dy + G[3] * 1.3,
          (f.atm[1] * a + G[1] * 1.5) * S.y * dy + G[4] * 1.3,
          (f.atm[2] * a + G[2] * 1.5) * S.z * dy + G[5] * 1.3,
        )
        .multiplyScalar(k);
    } else su.uFill.value.set(0.02, 0.03, 0.04);
    belt.update(dt, rd);
    lane.update(rd);
    if (lane.a > 0.01 && !f) {
      su.uFd.value.set(0, 1, -0.3).applyQuaternion(camera.quaternion).normalize();
      su.uFill.value.set(0.55, 0.62, 0.62).multiplyScalar(lane.a);
    }
  },
  place() {
    const f = this.focus,
      un = f ? f.R : 1,
      o = new V3(),
      cam = camera.position,
      px = (2 * Math.tan((camera.fov * PI) / 360)) / innerHeight;
    const put = (m, pos, R, min) => {
      o.copy(pos).sub(rig.pos);
      const d = o.length(),
        D = comp(d / un),
        r = Math.max((R / d) * D, min * px * D);
      m.position.copy(cam).addScaledVector(o, D / d);
      m.scale.setScalar(r);
      return d;
    };
    const S = info(this.star),
      K = S.kind,
      k0 = KIND_K[K] || 0,
      nk = K === 'pulsar' || K === 'hole',
      G2 = this.suns,
      ref = f ? f.pos : rig.pos;
    sunT.value = this.t;
    let d = 0,
      D = 0;
    // 主光：每顆恆星依亮度與距離加權；母星系只有一顆，結果和以前完全一樣
    SUN.set(0, 0, 0);
    const L = _lt.set(0, 0, 0);
    let W = 0;
    for (const g of G2) {
      const v = o.copy(g.p).sub(ref),
        l = v.length() || 1,
        w = g.w / (l * l);
      SUN.addScaledVector(v, w / l);
      L.x += lerp(g.c[0], 1, 0.45) * w;
      L.y += lerp(g.c[1], 1, 0.45) * w;
      L.z += lerp(g.c[2], 1, 0.45) * w;
      W += w;
    }
    SUN.normalize();
    sunLight.value.copy(L).divideScalar(W);
    // 磁星：11 秒一輪，磁力線越擰越緊，最後斷開閃一次
    const cy = 11,
      ag = this.t % cy,
      mg = K === 'magnetar';
    sunF.value = mg ? Math.exp(-ag * 1.5) * sstep(0, 0.05, ag) * (CALM ? 0.35 : 1) : 0;
    starU.uTw.value = mg
      ? ag < 0.6
        ? lerp(2.9, 0.35, sstep(0, 0.6, ag))
        : lerp(0.35, 2.9, Math.pow((ag - 0.6) / (cy - 0.6), 1.4))
      : 0;
    if (mg) sunLight.value.multiplyScalar(1 + sunF.value * 0.9);
    exoU.uX.value.set(S.sh || 0, ag, sunF.value, 0);
    G2.forEach((g, i) => {
      const ball = i ? sunBall2 : sunBall,
        glow = i ? sunGlow2 : sunGlow,
        u = i ? sunU2 : sunU,
        di = put(ball, g.p, g.R, 0.5),
        Di = ball.position.distanceTo(cam);
      if (!i) {
        d = di;
        D = Di;
      }
      glow.position.copy(ball.position);
      const an = Math.asin(Math.min(0.99, g.R / di)),
        sz = Math.max(
          an * (k0 === 1 ? 3.2 : 4.6),
          (0.2 * (K === 'binary' ? 0.72 : 1)) / (1 + Math.pow(di / (900 * AU), 0.7)),
          px * 7,
        );
      u.uC.value.set(...(g.c as [number, number, number]));
      u.uK.value = k0;
      u.uSz.value = Di * Math.tan(Math.min(sz, 1.35));
      u.uCo.value = an > 0.012 ? Math.min(0.98, Math.tan(an) / Math.tan(Math.min(sz, 1.35))) : Math.max(an / sz, 0.045);
      u.uI.value =
        clamp(0.35 + 1 / (1 + di / (3000 * AU)), 0.3, 1) *
        (an > 0.3 && k0 !== 1 ? 0.45 : 1) *
        (K === 'pulsar'
          ? lerp(1, 0.16, sstep(0.012, 0.09, an))
          : k0 > 1
            ? lerp(1, k0 > 2 ? 0.22 : 0.13, sstep(0.012, 0.09, an))
            : 1);
      ball.visible = an > 0.0012 && K !== 'hole';
      glow.visible = true;
      u.uNr.value = nk ? 0 : sstep(0.012, 0.03, an);
    });
    sunBall2.visible = sunBall2.visible && G2.length > 1;
    sunGlow2.visible = G2.length > 1;
    starU.uEye.value.copy(rig.pos);
    starU.uUn.value = un;
    {
      const two = S.two;
      flow.visible = !!two && d < S.R * 160;
      if (flow.visible) {
        const [a, b] = two.rb > two.ra ? [G2[1], G2[0]] : G2,
          u = flow.material.uniforms;
        u.uP.value.copy(a.p);
        u.uQ.value.copy(b.p);
        u.uRp.value = a.R;
        u.uRq.value = b.R;
        u.uCp.value.set(...a.c);
        u.uCq.value.set(...b.c);
        u.uN.value.copy(two.n);
        starU.uA.value = sstep(S.R * 160, S.R * 70, d);
      }
    }
    coils.visible = mg && d < S.R * 700;
    if (coils.visible) {
      const u = coils.material.uniforms;
      u.uR.value = S.R;
      u.uPxv.value = px;
      starU.uA.value = sstep(S.R * 700, S.R * 260, d);
      u.uB1.value.setFromMatrix4(rig.m.makeRotationY(this.t * 0.33).multiply(_mt.makeRotationZ(0.42)));
    }
    if (mg)
      sunBall.quaternion.setFromRotationMatrix(rig.m.makeRotationY(this.t * 0.33).multiply(_mt.makeRotationZ(0.42)));
    else sunBall.quaternion.identity();
    const X = EXO[K],
      ea = X ? Math.asin(Math.min(0.97, (S.R * Math.max(X.r, (S.sh || 0) * 1.02)) / d)) : 0;
    exo.visible = !!X && ea > 0.004;
    if (K === 'hole' && ea > 0.02) sunGlow.visible = false;
    if (exo.visible) {
      exo.material = X.m;
      exo.position.copy(sunBall.position);
      exo.quaternion.identity();
      exoU.uO.value.copy(rig.pos).divideScalar(S.R);
      exoU.uSz.value = D * Math.tan(Math.min(1.36, ea * 1.03)) * 1.25;
    }
    belt.place(cam, un, o, !!f);
    for (const p of this.planets) {
      const m = p.mesh;
      m.visible = p !== f;
      if (!m.visible) continue;
      const q = put(m, p.pos, p.R * (p.st.dead ? 0.45 : 1), 0.9);
      if (q > 2000 * AU) m.visible = false;
      m.rotation.set(0, p.rot, p.tilt, 'ZYX');
      m.material.uniforms.uS.value.copy(p.pos).normalize().negate();
      if (p.rg) p.rg.visible = !p.st.dead;
    }
  },
};
// 進場視角：太陽在右前方，明暗交界線落在畫面偏左
function niceDir(p) {
  const s = p.pos.clone().normalize().negate();
  s.y = 0;
  return s
    .normalize()
    .applyAxisAngle(new V3(0, 1, 0), info(p.star).kind ? -2.68 : -1.29)
    .setY(0.17)
    .normalize();
}
let baked = null;
