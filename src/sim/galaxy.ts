/* 銀河、恆星、行星系的生成：種子進、資料出，沒有任何畫面。
   存檔靠固定的亂數順序對得上：改這裡時不能動既有 r() 的取用順序，新東西一律用獨立的雜湊（mix32）。 */
import { type P3, type Rand, TAU, clamp, lerp, mix32, prng, sstep, unit } from './math';
import { dressPlanets, dressSun, landmarkOf } from './landmark';
import { girth, lot, resize } from './size';
import type { PlanetType, RGB } from './planet-type';

export const AU = 23481,
  LY = 1.48496e9;
export interface Star {
  id: string;
  home?: boolean;
  /** 尺度層 0–7，越大越亮 */
  l: number;
  x: number;
  y: number;
  z: number;
  w: number;
  seed: number;
  i?: Sun;
}
export interface Sun {
  T: number;
  col: RGB;
  /** 不能靠近的半徑 */
  R: number;
  cls: string;
  name: string;
  kind?: string;
  /** 原本那顆恆星的半徑，行星軌道由它推算 */
  R0?: number;
  a0?: number;
  sh?: number;
  two?: { sep: number; ra: number; rb: number; ma: number; T: number; col: RGB; P: number; n: P3; w: number };
}
export interface Orbit {
  a: number;
  e: number;
  inc: number;
  w: number;
  M0: number;
  T: number;
}
export interface Planet extends Orbit {
  star: Star;
  /** 伴星繞著哪一顆巨行星；一般行星沒有。它的 a、e、inc 是相對於巨行星 */
  host?: Planet;
  /** 存檔用的代號：恆星／第幾顆 */
  key: string;
  /** 在 PLANETS 裡的位置 */
  type: number;
  name: string;
  kind: string;
  /** 指定哪一種文明；沒寫就照種子挑 */
  civ?: string;
  R: number;
  /** 還沒換成特別大之前的半徑：伴星的大小照它算，才不會跟著變 */
  R0?: number;
  /** 這一型裡特別小或特別大的那幾顆 */
  bulk?: 'small' | 'huge';
  seed: RGB;
  atm: number[];
  city: number[];
  tint: number[];
  cloud: number;
  lava: number;
  ring: boolean;
  pop: number;
  tilt: number;
  spin: number;
  rot: number;
  /** 多耐打：型態的倍率乘上體格 */
  tough: number;
  v: number;
  /** ev：在這顆星球上發生過、不會再來一次的事件 */
  st: { integrity: number; alive: number; dead: boolean; snap: unknown; ev?: string[]; [k: string]: unknown };
}

// 銀河密度：指數盤 × 對數螺旋臂 ＋ 核球（與天空著色器同一公式）
export const galaxy = (x: number, y: number, z: number) => {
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

/* 恆星：八層尺度網格，每格由座標雜湊決定，不儲存任何星表 */
export const LV = Array.from({ length: 8 }, (_, l) => ({ S: 14 * 3 ** l, flat: l > 3, m: l > 3 ? 24 : 10 }));
export const CLS = ['紅矮星', '橙矮星', '黃矮星', '白色主序星', '藍白亮星', '橙巨星', '藍巨星', '超巨星'];
const N1 = '青赤玄素霽紺緋墨黛縹茜蒼琥銀曜霜煙金',
  N2 = '釉窯瓷陶胎甕盞壺盤坯砂紋燼磬簋罍';
export function cellStars(l: number, ix: number, iy: number, iz: number, out: Star[]) {
  const { S, flat, m } = LV[l],
    r = prng(mix32(l + 1, ix, iy, iz, 77));
  for (let k = 0; k < m; k++) {
    const x = (ix + r()) * S,
      v = r(),
      z = (iz + r()) * S,
      u = r(),
      w = r();
    let y: number;
    if (flat) {
      const q = v * 2 - 1;
      y = -Math.sign(q) * Math.log(1 - Math.abs(q) * 0.98) * 260;
    } else y = (iy + v) * S;
    if (u < galaxy(x, flat ? 0 : y, z) * 0.6)
      out.push({ id: `${l}:${ix}:${iy}:${iz}:${k}`, l, x, y, z, w, seed: mix32(l, ix, iy, iz, k + 991) });
  }
  return out;
}
/** 由編號找回一顆恆星；沒有就是 undefined */
export function starById(id: string): Star | undefined {
  const [l, x, y, z] = id.split(':').map(Number);
  return LV[l] && cellStars(l, x, y, z, []).find(s => s.id === id);
}
export const tint = (T: number): RGB => {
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
  return [1, 2, 3].map(c => lerp(k[i][c], k[i + 1][c], f)) as RGB;
};
/* 奇特的恆星。脈衝星與黑洞沿用舊的抽籤；其餘四種另外用獨立的雜湊決定，不動原本的亂數順序，所以舊存檔的星球與軌道都不變。
   R 是「不能靠近的半徑」（雙星取兩顆都包住的大小），R0 是原本那顆恆星的半徑，行星軌道一律由 R0 推算 */
export const ODD = ['脈衝星', '黑洞', '雙星', '紅巨星', '白矮星', '磁星'];
/** 恆星型態在存檔裡的代號，順序與 CLS、ODD 相同。顯示的名字可以改，代號不能改 */
export const CLASS_IDS = ['red', 'orange', 'yellow', 'white', 'blue', 'orange-giant', 'blue-giant', 'supergiant'];
export const ODD_IDS = ['pulsar', 'hole', 'binary', 'giant', 'dwarf', 'magnetar'];
export const classId = (i: Sun) => i.kind || CLASS_IDS[CLS.indexOf(i.cls)];
export const orbit0 = (S: Sun) => S.a0 || Math.max(0.34 * AU * Math.sqrt((S.R0 || S.R) / 109), (S.R0 || S.R) * 11);
function odd(s: Star, i: Sun) {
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
        n: unit({ x: (r() - 0.5) * 0.5, y: 1, z: (r() - 0.5) * 0.5 }),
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
export function info(s: Star): Sun {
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
  const i: Sun = (s.i = {
    T,
    col: tint(T),
    R: 109 * [0.35, 0.62, 1, 1.6, 3, 9, 16, 38][l] * (0.8 + r() * 0.5),
    cls: CLS[l],
    name: '',
  });
  const q = prng(s.seed ^ 0x3c6ef372)();
  if (!s.home && l < 6 && q < 0.07)
    Object.assign(
      i,
      q < 0.035
        ? { kind: 'pulsar', cls: '脈衝星', T: 28000, col: [0.62, 0.8, 1], R: 8, a0: 560 }
        : { kind: 'hole', cls: '黑洞', T: 9000, col: [1, 0.72, 0.45], R: 50, a0: 820 },
    );
  odd(s, i);
  i.name = s.home
    ? '爐心'
    : l > 3
      ? N1[(r() * 18) | 0] + N1[(r() * 18) | 0] + '宿'
      : N1[(r() * 18) | 0] + '-' + (100 + ((r() * 8900) | 0));
  dressSun(s, i);
  return i;
}
export const HOME: Star = {
  id: 'home',
  home: true,
  l: 2,
  x: 27000 * Math.cos(2.257),
  y: 40,
  z: 27000 * Math.sin(2.257),
  w: 0.6,
  seed: 20261222,
};

/* 星球型態清單。內容從 src/data 送進來，這裡不認得任何一種星球 */
export const TYPES: PlanetType[] = [];
export const typeOf = (p: { type: number }) => TYPES[p.type];
export const at = (id: string) => TYPES.findIndex(t => t.id === id);
/** 直接生成的五種，抽籤時各占一格。這裡的順序是亂數的一部分，不能動；PLANETS 的順序則可以隨意排 */
export const BASES = ['terra', 'lava', 'ice', 'rock', 'gas'];

export { make as spawn, become as retype };
export const prefix = (r: Rand) => N1[(r() * 18) | 0] + N2[(r() * 16) | 0];
function make(star: Star, id: string, name: string, a: number, r: Rand, o: Partial<Planet> = {}): Planet {
  const type = at(id),
    D = TYPES[type],
    j = () => 0.82 + r() * 0.36,
    R = D.R[0] + r() * D.R[1],
    seed: RGB = [r() * 40, r() * 40, r() * 40],
    atm = D.atm.map(c => c * j()),
    tint = id === 'terra' ? [j(), 1, j()] : [j() * 1.05, j(), j()],
    ring = !!D.ring && r() < D.ring,
    crowd = BASES.map(() => r())[BASES.indexOf(id)]; // 每種都抽、只用一個：亂數順序就是這樣
  const p: Planet = {
    star,
    key: '',
    type,
    name,
    a,
    R,
    seed,
    atm,
    city: D.city,
    tint,
    cloud: D.cloud,
    lava: D.lava || 0,
    ring,
    pop: D.pop[0] + crowd * D.pop[1],
    e: r() * r() * 0.22,
    inc: (r() - 0.5) * 0.09,
    w: r() * TAU,
    M0: r() * TAU,
    tilt: 0.05 + r() * 0.4,
    spin: 0.012 + r() * 0.02,
    rot: r() * 6,
    tough: D.tough || 1,
    v: r() * 2 - 1,
    st: { integrity: 100, alive: -1, dead: false, snap: null },
    kind: '',
    T: 43200 * Math.pow(a / AU, 1.5),
    ...o,
  };
  p.kind = p.kind || (p.ring && D.ringName) || D.name;
  p.st.alive = p.pop;
  return p;
}
/* 從 base 型改型的抽籤表。上過線的都列在 OLD，機率固定、照這個順序排在最前面；之後加的分剩下的機會，加再多也不會擠掉它們。新的一批上線後，把它們的 id 補在 OLD 最後面。
   其餘照 id 排序，所以結果和 PLANETS 的順序無關 */
const OLD = ['ocean', 'crystal', 'metro', 'eye', 'haze', 'hollow', 'iron'];
export function odds(base: string): [id: string, chance: number][] {
  const L = TYPES.map((t): [string, number] => [t.id, t.from?.[base] || 0]).filter(x => x[1] > 0),
    old = OLD.flatMap(id => L.filter(x => x[0] === id)),
    rest = L.filter(x => !OLD.includes(x[0])).sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    sum = (l: [string, number][]) => l.reduce((n, x) => n + x[1], 0),
    k = Math.min(1, (1 - sum(old)) / (sum(rest) || 1));
  return [...old, ...rest.map(([id, w]): [string, number] => [id, w * k])];
}
/* 行星照舊生成完，再用獨立的雜湊挑幾顆改型，所以既有亂數順序、其他星球都不受影響。
   old：這顆在存檔裡的型態，沒打過就是 undefined。打過的星球永遠維持當時的型態 */
function turn(p: Planet, s: Star, i: number, old?: string) {
  const base = TYPES[p.type].id,
    r = prng(mix32(s.seed, i, BASES.indexOf(base), 5021, 3));
  let x = r(),
    T = '';
  for (const [t, w] of odds(base)) {
    if (x < w) {
      T = t;
      break;
    }
    x -= w;
  }
  // 存檔裡的型態如果已經從資料裡拿掉，就當作沒存過
  if (old !== undefined && at(old) >= 0) T = BASES.includes(old) ? '' : old;
  if (T) become(p, at(T), r);
}
/** 換成另一型 */
function become(p: Planet, T: number, r: Rand) {
  const D = TYPES[T],
    j = () => 0.88 + r() * 0.24;
  p.type = T;
  p.atm = D.atm.map(c => c * j());
  p.city = D.city;
  p.tint = [j(), j(), j()];
  p.cloud = D.cloud;
  p.lava = D.lava || 0;
  p.R = D.R[0] + r() * D.R[1];
  p.pop = D.pop[0] + r() * D.pop[1];
  p.ring = r() < (D.ring || 0);
  p.kind = (p.ring && D.ringName) || D.name;
  p.tough = D.tough || 1;
  if (D.lock) p.tilt = 0;
  p.st.alive = p.pop;
}
/** 存檔裡記著的樣子。R 是打的時候多大；大小重新分配之前的存檔沒有這一欄，就維持原本的大小 */
export interface Was {
  k: string;
  R?: number;
}
export type Saved = (i: number) => Was | undefined;
/** 一顆恆星的所有行星。saved(第幾顆) 回傳存檔裡的紀錄 */
export function planetsOf(s: Star, saved: Saved = () => undefined): Planet[] {
  const y = raw(s, saved),
    own = landmarkOf(s)?.planets;
  y.forEach((p, i) => {
    const w = saved(i),
      // 打過的、母星系與地標星系裡指定過的都維持原本的大小
      R = w ? w.R : s.home || own?.[i] ? 0 : lot(s, i, p, TYPES[p.type].id);
    p.R0 = p.R;
    if (R && R !== p.R) resize(p, R, TYPES[p.type]);
    p.tough *= girth(p);
  });
  return y;
}
function raw(s: Star, saved: Saved): Planet[] {
  const r = prng(s.seed ^ 0x5bd1e995),
    S = info(s);
  if (s.home) return homeSystem(s, r);
  const y: Planet[] = [],
    n = 3 + ((r() * 6) | 0);
  let a = orbit0(S);
  for (let k = 0; k < n; k++) {
    if (k) a *= 1.42 + r() * 0.7;
    const t = k / (n - 1),
      q = r(),
      id =
        t < 0.28
          ? q < 0.6
            ? 'lava'
            : 'rock'
          : t < 0.62
            ? q < 0.68
              ? 'terra'
              : q < 0.85
                ? 'rock'
                : 'lava'
            : q < 0.52
              ? 'gas'
              : 'ice';
    y.push(make(s, id, N1[(r() * 18) | 0] + N2[(r() * 16) | 0], a, r));
  }
  y.forEach((p, i) => turn(p, s, i, saved(i)?.k));
  dressPlanets(
    s,
    y,
    (p, i, id) => become(p, at(id), prng(mix32(s.seed, i, 5021, 97, 13))),
    (i, id) => saved(i) !== undefined && saved(i)!.k !== id,
  );
  return y;
}
function homeSystem(s: Star, r: Rand): Planet[] {
  return [
    make(s, 'lava', '赤窯', 0.42 * AU, r, {
      R: 0.92,
      v: 0,
      seed: [11.3, 2.4, 8.8],
      pop: 4.73e7,
      atm: [1, 0.36, 0.15],
      tint: [1, 1, 1],
      spin: 0.028,
      ring: false,
    }),
    make(s, 'terra', '青釉', AU, r, {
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
    make(s, 'rock', '灰胎', 1.55 * AU, r),
    make(s, 'gas', '大甕', 4.8 * AU, r, { ring: false, R: 10.4 }),
    make(s, 'ice', '霜環', 9.2 * AU, r, {
      R: 1.3,
      v: 0,
      seed: [5.6, 14.2, 6.1],
      pop: 9.12e8,
      atm: [0.42, 0.8, 1],
      tint: [1, 1, 1],
      ring: true,
      tilt: 0.16,
      spin: 0.016,
    }),
  ];
}
/** 潮汐鎖定的星球：轉到地表的 +X 正對恆星。x、z 是它在軌道上的位置 */
export const faceSun = (x: number, z: number) => Math.atan2(z, -x);
// 克卜勒方程 M=E−e·sinE：Danby 初值 ＋ 牛頓法
export function anomaly(p: Orbit, t: number): number {
  const m = (p.M0 + (TAU * t) / p.T) % TAU;
  let E = m + 0.85 * p.e * Math.sign(Math.sin(m));
  for (let i = 0; i < 6; i++) {
    const d = (E - p.e * Math.sin(E) - m) / (1 - p.e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-10) break;
  }
  return E;
}
export function orbitAt(p: Orbit, t: number): P3 {
  const E = anomaly(p, t);
  const x = p.a * (Math.cos(E) - p.e),
    z = p.a * Math.sqrt(1 - p.e * p.e) * Math.sin(E),
    c = Math.cos(p.w),
    s = Math.sin(p.w),
    X = x * c - z * s,
    Z = x * s + z * c;
  return { x: X, y: Z * Math.sin(p.inc), z: Z * Math.cos(p.inc) };
}

/** 衛星有幾顆、多大、長什麼樣。i 是行星在恆星系裡的順序 */
export function moonsOf(p: Planet, i: number) {
  if (p.host) i = -1; // 伴星身邊不再放衛星
  const r = prng(mix32(p.star.seed, 83, i, 29, 11)),
    q = r(),
    D = typeOf(p),
    cut = D.moons || [0.3, 0.82],
    k = cut.findIndex(m => q < m),
    n = p.star.home ? [0, 1, 1, 2, 1][i] : k < 0 ? cut.length : k;
  return Array.from({ length: i < 0 ? 0 : n }, (_, k) => {
    const s = r(),
      big = k ? 0 : 1,
      c = r();
    return {
      i: k,
      seed: (r() * 1e9) | 0,
      // 特別大的星球，衛星相對小一圈，才襯得出它多大
      R: (big ? 0.27 + 0.13 * s : 0.13 + 0.07 * s) * (D.moonSize || 1) * (p.bulk === 'huge' ? 0.6 : 1),
      orb: big ? 6.1 + 0.5 * r() : 7.9 + 0.8 * r(),
      col: p.star.home && i === 1 ? 0 : c < 0.5 ? 0 : c < 0.72 ? 1 : c < 0.9 ? 2 : 3,
      lump: big ? 0.03 : 0.3, // 小衛星重力不夠，長得像馬鈴薯
    };
  });
}
export interface Belt {
  i: number;
  R: number;
  w: number;
  z: number;
  T: number;
  h: number;
  a0: number;
  seed: number;
}
/** 小行星帶在哪兩顆行星之間；沒有就是 null */
export function beltOf(s: Star, all: Planet[]): Belt | null {
  const y = all.filter(p => !p.host);
  const r = prng(mix32(s.seed, 3, 17, 23, 41));
  if (!s.home && r() > 0.42) return null;
  let b: { i: number; R: number; w: number; z: number } | null = null;
  const at = r();
  for (let i = 0; i < y.length - 1; i++) {
    const p = y[i],
      n = y[i + 1],
      lo = p.a * (1 + p.e) * 1.09,
      hi = n.a * (1 - n.e) * 0.91;
    if (hi / lo < 1.16) continue;
    const z = s.home ? (i === 2 ? 0 : 9) : Math.abs(i / (y.length - 1) - at);
    if (!b || z < b.z) b = { i, R: Math.sqrt(lo * hi), w: Math.min(0.17, ((hi - lo) / (hi + lo)) * 0.92), z };
  }
  if (!b) return null;
  return {
    ...b,
    T: 43200 * Math.pow(b.R / AU, 1.5),
    h: b.R * b.w * 0.13,
    a0: r() * TAU,
    seed: mix32(s.seed, 5, 9, 2, 61),
  };
}
/** 聯邦駐軍守哪一顆 */
export const fortOf = (s: Star, y: Planet[]) => {
  let n = y.length;
  while (n && y[n - 1].host) n--; // 伴星排在最後面，不參加抽籤
  return s.home ? y[4] : y[mix32(s.seed, 61, 7, 19, 3) % n];
};
