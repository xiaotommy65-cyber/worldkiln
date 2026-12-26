/* ───────────── 城市規劃 ─────────────
   把 src/data/cities.ts 的配方變成一份方塊清單：每棟樓、每座地標、每輛飛車都是一筆 12 個數字，畫面端（js/city.ts）一道繪圖指令畫完。
   同一顆星球永遠蓋出同樣的城；用自己的雜湊，不碰宇宙生成的亂數。長度單位是星球半徑。 */
import { CIVS, DISTRICTS, PARTS } from '../data/cities';
import { typeOf } from './galaxy';
import type { RGB } from './planet-type';
import { PI, TAU, clamp, lerp, mix32, prng } from './math';

/** 外牆：wall 開窗的牆、glass 玻璃、metal 沒有窗的金屬、green 屋頂綠地、glow 發光、pad 起降坪、fire 爐火 */
export const SKINS = ['wall', 'glass', 'metal', 'green', 'glow', 'pad', 'fire', 'car'] as const;
export interface Block {
  /** 偏離中心多少、底部離地多高、寬、深、高。x、z、w、d 乘上這棟的大小，y、h 乘上高度 */
  x?: number;
  z?: number;
  y?: number;
  w: number;
  d: number;
  h?: number;
  /** 頂部縮成幾倍 */
  taper?: number;
  yaw?: number;
  /** 往 yaw 的方向傾斜幾弧度 */
  lean?: number;
  /** 斜的梁：頂端比底端多出 [橫、高]，單位同 x、y。寫了就不看 h 與 lean */
  to?: [number, number];
  skin?: (typeof SKINS)[number];
}
export interface District {
  /** 一般樓房：建築 → 比重 */
  mix: Record<string, number>;
  /** 一般樓房的高度：市區邊緣、市中心（千分之一個星球半徑） */
  high: [number, number];
  /** 晚上幾成窗戶亮著 */
  lit: number;
  /** 地標：建築、幾座、大小、高度、離市中心多遠（從～到） */
  crown: [part: string, n: number, size: number, high: number, from: number, to: number][];
}
export interface Civ {
  /** 不能重複 */
  id: string;
  name: string;
  /** 幾個大市區、半徑從～到（弧度） */
  hubs: [number, number, number];
  /** 市區輪流用哪幾種，最大的那個用第一種 */
  core: string[];
  /** 整顆星球的地面（只有都市星那種畫法看得懂）：海平面、綠地多寡、工業區多寡、最暗與最亮的顏色。沒寫就蓋在原本的地形上 */
  ground?: { sea: number; green: number; works: number; tone: [RGB, RGB] };
  light: RGB;
  /** 市區以外的樓房 */
  wild: Record<string, number>;
  /** 空地蓋滿幾成 */
  fill: number;
  /** 幾輛飛車 */
  air: number;
}
export interface Hub {
  n: [number, number, number];
  r: number;
  /** 街道朝向，和烘焙的地面一致 */
  yaw: number;
  d: string;
}
type World = { type: number; seed: number[]; R: number; civ?: string };
const salt = (p: World, k: number) => {
  const [a, b, c] = p.seed.map(v => (v * 1e5) | 0);
  return mix32(a, b, c, k, 7717);
};
const BY = new Map(CIVS.map(c => [c.id, c]));
/** 這顆星球是哪一種文明；沒有人蓋城的星球回傳 undefined */
export function civOf(p: World): Civ | undefined {
  const L = typeOf(p).town;
  if (!L?.length) return;
  return BY.get(p.civ || '') || BY.get(L[Math.floor(prng(salt(p, 1))() * L.length)]);
}
/** 燈火的顏色：有自己地面的文明用自己的 */
export const lampOf = (p: World & { city: number[] }) => {
  const c = civOf(p);
  return (c?.ground ? c.light : p.city) as RGB;
};
/** 建築的比例：星球越大，樓看起來越小 */
export const storey = (R: number) => 1e-3 * clamp(R ** -0.4, 0.4, 1.25);
export const HUBS = 9;

/** 都市星的大市區：平均撒開再抖一抖。烘焙地面與蓋樓共用同一份，路才會對得上 */
export function hubsOf(p: World): Hub[] {
  const c = civOf(p);
  if (!c?.ground) return [];
  const r = prng(salt(p, 2)),
    n = Math.min(HUBS, c.hubs[0]),
    turn = r() * TAU;
  const L: Hub[] = Array.from({ length: n }, (_, i) => {
    const y = clamp(1 - (2 * (i + 0.5)) / n + (r() - 0.5) * 0.12, -0.93, 0.93),
      a = turn + i * 2.39996 + (r() - 0.5) * 0.35,
      s = Math.sqrt(1 - y * y),
      big = r();
    return { n: [Math.cos(a) * s, y, Math.sin(a) * s], r: lerp(c.hubs[1], c.hubs[2], big * big), yaw: 0, d: '' };
  });
  // 靠近赤道的那個最大：玩家一到就看得到主都
  const main = L.reduce((a, b) => (Math.abs(b.n[1]) < Math.abs(a.n[1]) ? b : a));
  main.r = c.hubs[2];
  [main, ...L.filter(h => h !== main)].forEach((h, i) => (h.d = c.core[i % c.core.length]));
  return L;
}

/** 人住在哪裡、街道朝哪：由烘焙的地圖讀回來。回傳 0～1 與弧度 */
export interface Land {
  pop(x: number, y: number, z: number): number;
  yaw(x: number, y: number, z: number): number;
}
/** 別種星球的市區：挑人最多、彼此離得夠遠的地方 */
function* gather(c: Civ, land: Land, r: () => number): Generator<void, Hub[]> {
  const L: [number, Hub['n']][] = [];
  for (let i = 0; i < 7000; i++) {
    if (i % 1400 === 1399) yield;
    const y = r() * 2 - 1,
      a = r() * TAU,
      s = Math.sqrt(1 - y * y),
      n: Hub['n'] = [Math.cos(a) * s, y, Math.sin(a) * s],
      v = land.pop(...n);
    if (v > 0.12) L.push([v + r() * 0.15, n]);
  }
  L.sort((a, b) => b[0] - a[0]);
  const H: Hub[] = [];
  for (const [, n] of L) {
    if (H.length >= c.hubs[0]) break;
    if (H.some(h => h.n[0] * n[0] + h.n[1] * n[1] + h.n[2] * n[2] > 0.985)) continue;
    H.push({
      n,
      r: lerp(c.hubs[2], c.hubs[1], H.length / c.hubs[0]),
      yaw: r() * PI,
      d: c.core[H.length % c.core.length],
    });
  }
  return H;
}

/** 把球面切成 6×PN×PN 塊，看得到的那幾塊才送去畫 */
export const PN = 10,
  TILES = 6 * PN * PN;
export function tileOf(x: number, y: number, z: number): number {
  const X = Math.abs(x),
    Y = Math.abs(y),
    Z = Math.abs(z);
  let f, u, v;
  if (X >= Y && X >= Z) [f, u, v] = [x > 0 ? 0 : 1, y / X, z / X];
  else if (Y >= Z) [f, u, v] = [y > 0 ? 2 : 3, x / Y, z / Y];
  else [f, u, v] = [z > 0 ? 4 : 5, x / Z, y / Z];
  const q = (t: number) => Math.min(PN - 1, Math.floor((Math.atan(t) / PI + 0.25) * 2 * PN));
  return (f * PN + q(u)) * PN + q(v);
}

/** 每筆 12 個數：方向 xyz、朝向｜寬、深、高、離地｜頂部縮放、外牆＋亂數、傾斜、亮窗比例。
    飛車：起點 xyz、相位｜航向 xyz、弧長｜高度、外牆＋亂數、速度、左右偏移 */
export const STRIDE = 12;
export interface Town {
  civ: Civ;
  hubs: Hub[];
  /** 地標（遠看也畫）、一般樓房（靠近才畫）、飛車 */
  tall: Heap;
  low: Heap;
  cars: Float32Array;
}
export interface Heap {
  data: Float32Array;
  /** 第 i 塊從第幾筆開始，共 TILES＋1 個 */
  from: Uint32Array;
}
class Yard {
  L: number[] = [];
  T: number[] = [];
  /** 在 n 蓋一棟：s 大小、h 高度、long 拉長幾倍 */
  put(part: Block[], n: Hub['n'], yaw: number, s: number, h: number, seed: number, lit: number, long = 1) {
    // 和著色器同一組切線：東、北
    const [x, y, z] = n,
      q = Math.max(Math.hypot(x, z), 1e-4),
      E = [z / q, 0, -x / q],
      N = [y * E[2], z * E[0] - x * E[2], -y * E[0]],
      cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      t = tileOf(x, y, z);
    for (const b of part) {
      const bx = (b.x || 0) * s * long,
        bz = ((b.z || 0) * s) / long,
        e = bx * cy + bz * sy,
        o = bz * cy - bx * sy;
      let X = x + E[0] * e + N[0] * o,
        Y = y + N[1] * o,
        Z = z + E[2] * e + N[2] * o;
      const l = 1 / Math.hypot(X, Y, Z);
      X *= l;
      Y *= l;
      Z *= l;
      const [tx, ty] = b.to ? [b.to[0] * s, b.to[1] * h] : [0, 0];
      this.L.push(
        X,
        Y,
        Z,
        yaw + (b.yaw || 0),
        b.w * s * long,
        (b.d * s) / long,
        b.to ? Math.hypot(tx, ty) : b.h! * h,
        (b.y || 0) * h,
      );
      this.L.push(
        b.taper ?? 1,
        SKINS.indexOf(b.skin || 'wall') + seed * 0.98,
        b.to ? Math.atan2(tx, ty) : b.lean || 0,
        lit,
      );
      this.T.push(t);
    }
  }
  /** 依塊排好 */
  *pack(): Generator<void, Heap> {
    const n = this.T.length,
      from = new Uint32Array(TILES + 1),
      data = new Float32Array(n * STRIDE);
    for (const t of this.T) from[t + 1]++;
    yield;
    for (let i = 0; i < TILES; i++) from[i + 1] += from[i];
    const at = from.slice();
    for (let i = 0; i < n; i++) {
      const o = at[this.T[i]]++ * STRIDE;
      for (let k = 0; k < STRIDE; k++) data[o + k] = this.L[i * STRIDE + k];
      if (i % 8000 === 7999) yield;
    }
    return { data, from };
  }
}
const deck = (m: Record<string, number>) => {
  const sum = Object.values(m).reduce((a, b) => a + b);
  return (x: number) => {
    x *= sum;
    for (const k in m) if ((x -= m[k]) < 0) return PARTS[k];
    return PARTS[Object.keys(m)[0]];
  };
};
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 從 a 往 b 的單位切線 */
const toward = (a: Hub['n'], b: Hub['n']): Hub['n'] => {
  const d = dot(a, b),
    v = a.map((x, i) => b[i] - x * d),
    l = 1 / (Math.hypot(...v) || 1);
  return v.map(x => x * l) as Hub['n'];
};

/** 別種星球市區的路面 */
const PAVE: Block[] = [{ w: 1.01, d: 1.01, h: 0.3, skin: 'metal' }];
/** 樓與樓的間距（星球半徑的倍數） */
const SPAN = 0.0105;
/** 蓋城。分很多步做，每步不到一兩毫秒。keep 是樓房留幾成（畫質低就少畫幾棟，留下的仍在原位）；ease 是飛車數量的倍率。
    每一格的亂數只看星球與格子編號，所以單獨一棟樓也能從種子重算出來，和旁邊有沒有蓋、畫質高低都無關 */
export function* raise(p: World, land: Land, keep: number, ease: number): Generator<void, Town | null> {
  const civ = civOf(p);
  if (!civ) return null;
  let r = prng(salt(p, 3));
  const base = salt(p, 4),
    GAP = SPAN * clamp((p.R / 1.8) ** -0.4, 0.72, 1), // 巨型星球的樓比較小，街廓也要跟著小，不然全是矮扁的房子
    fat = keep ** -0.4,
    own = !!civ.ground,
    some = own ? keep : Math.sqrt(keep), // 別種星球的城小，少砍一點
    U = storey(p.R),
    hubs = own ? hubsOf(p) : yield* gather(civ, land, r),
    tall = new Yard(),
    low = new Yard();
  yield;
  // 地標：繞著市中心擺，角度平均分再抖一抖。太靠近的往外推，才不會插在一起
  for (const h of hubs) {
    const D = DISTRICTS[h.d],
      [x, y, z] = h.n,
      q = Math.max(Math.hypot(x, z), 1e-4),
      E = [z / q, 0, -x / q],
      N = [y * E[2], z * E[0] - x * E[2], -y * E[0]],
      taken: [number, number, number][] = [],
      // 別種星球的城小得多，借來的大地標要跟著縮
      k = own ? clamp(h.r / 0.25, 0.75, 1.25) : Math.min(1, 5.5 / D.crown[0][2]);
    for (const [part, n, size, high, a, b] of D.crown) {
      const t0 = prng(mix32(base, hubs.indexOf(h), n, size, 92))() * TAU;
      for (let i = 0; i < n; i++) {
        r = prng(
          mix32(
            base,
            hubs.indexOf(h),
            D.crown.findIndex(c => c[0] === part && c[4] === a),
            i,
            91,
          ),
        );
        const s = size * U * k * (n > 1 ? 0.8 + r() * 0.4 : 1),
          th = t0 + ((i + (r() - 0.5) * 0.5) / n) * TAU;
        let d = lerp(a, b, r()) * h.r;
        const w = s * 1.1;
        if (part !== 'arch') {
          for (
            let m = 0;
            m < 12 && taken.some(o => Math.hypot(o[0] - Math.cos(th) * d, o[1] - Math.sin(th) * d) < o[2] + w);
            m++
          )
            d += h.r * 0.07;
          if (d > h.r * 1.2) continue;
          taken.push([Math.cos(th) * d, Math.sin(th) * d, w]);
        }
        const X = Math.cos(th) * d,
          Y = Math.sin(th) * d,
          v = [x + E[0] * X + N[0] * Y, y + N[1] * Y, z + E[2] * X + N[2] * Y],
          l = 1 / Math.hypot(...v),
          m = v.map(c => c * l) as Hub['n'];
        if (d > 0 && land.pop(...m) < 0.1) continue; // 在水裡
        tall.put(
          PARTS[part],
          m,
          own ? land.yaw(...m) : h.yaw,
          s,
          high * U * k * (n > 1 ? 0.75 + r() * 0.5 : 1),
          r(),
          D.lit,
        );
      }
    }
    yield;
  }
  // 一般樓房：整顆星球一列一列走過去，人越多越密、越高
  const wild = deck(civ.wild),
    decks = Object.fromEntries(hubs.map(h => [h.d, deck(DISTRICTS[h.d].mix)])),
    // 回傳離市中心多近（0 是市區外）
    cell = (n: Hub['n'], s: number) => {
      work++;
      let best: Hub | null = null,
        k = 0;
      for (const h of hubs) {
        const c = dot(h.n, n);
        if (c < Math.cos(h.r * 1.15)) continue;
        const e = 1 - Math.acos(Math.min(1, c)) / (h.r * 1.15);
        if (e > k) {
          k = e;
          best = h;
        }
      }
      if (!own && !best) return 0;
      const v = land.pop(...n);
      if (r() > some || v < 0.1 || r() > civ.fill * Math.min(1, 0.25 + v * 1.4 + k * 0.6)) return k;
      const D = best && DISTRICTS[best.d],
        tip = r(),
        [a, b] = D ? D.high : [1.6, 5],
        high = D ? lerp(a, b, k ** 1.6) * (0.45 + 0.55 * tip) + (tip > 0.93 ? b * 0.3 : 0) : lerp(a, b, v * tip * tip),
        w = s * (0.3 + 0.36 * r() ** 1.6) * fat * (D ? 0.9 : 1.3);
      if (D && k > 0.93 && own) return k; // 市中心留給地標
      low.put(
        (D ? decks[best!.d] : wild)(r()),
        n,
        (own ? land.yaw(...n) : best!.yaw) + (r() < 0.5 ? PI / 2 : 0),
        w,
        Math.max(high, w * 550) * U,
        r(),
        D ? D.lit : 0.4,
        0.75 + 0.6 * r(),
      );
      return k;
    };
  let work = 0; // 算了幾格。滿七百格就讓一幀，慢的手機也不會卡
  if (own) {
    const rows = Math.ceil(PI / GAP);
    for (let j = 0; j < rows; j++) {
      const la = -PI / 2 + ((j + 0.5) / rows) * PI,
        n = Math.max(1, Math.round((TAU * Math.cos(la)) / GAP)),
        t0 = prng(mix32(base, j, n, 0, 93))() * TAU;
      for (let i = 0; i < n; i++) {
        r = prng(mix32(base, j, i, 0, 94));
        const a = t0 + ((i + (r() - 0.5) * 0.5) / n) * TAU,
          b = la + (r() - 0.5) * 0.5 * GAP,
          at = (x: number, y: number): Hub['n'] => [
            Math.cos(a + x) * Math.cos(b + y),
            Math.sin(b + y),
            Math.sin(a + x) * Math.cos(b + y),
          ],
          e = GAP / 2,
          q = e / Math.max(Math.cos(b), 0.1);
        // 市區裡蓋得密：一格四棟
        if (cell(at(0, 0), GAP) > 0)
          for (const [x, y] of [
            [q, 0],
            [0, e],
            [q, e],
          ])
            cell(at(x, y), GAP);
        if (work > 700) {
          work = 0;
          yield;
        }
      }
    }
  } else
    for (const h of hubs) {
      // 街廓順著街道朝向排，底下鋪一塊路面，城才不會像積木撒在草地上
      const g = Math.max(GAP * 0.33, h.r * 0.052),
        n = Math.ceil((h.r * 1.1) / g),
        N = toward(h.n, [0, 1, 0]),
        E = [N[1] * h.n[2] - N[2] * h.n[1], N[2] * h.n[0] - N[0] * h.n[2], N[0] * h.n[1] - N[1] * h.n[0]],
        cy = Math.cos(h.yaw),
        sy = Math.sin(h.yaw),
        T = E.map((e, i) => e * cy - N[i] * sy),
        B = E.map((e, i) => e * sy + N[i] * cy);
      for (let i = -n; i <= n; i++) {
        if (work > 700) {
          work = 0;
          yield;
        }
        for (let j = -n; j <= n; j++) {
          r = prng(mix32(base, hubs.indexOf(h), i, j, 95));
          const spot = (X: number, Y: number) => {
              const v = h.n.map((c, k) => c + T[k] * X * g + B[k] * Y * g),
                l = 1 / Math.hypot(...v);
              return v.map(c => c * l) as Hub['n'];
            },
            m = spot(i, j),
            edge = Math.hypot(i, j) / n + r() * 0.3;
          if (edge < 1 && land.pop(...m) > 0.1) low.put(PAVE, m, h.yaw, g, U, r(), 0);
          cell(spot(i + (r() - 0.5) * 0.2, j + (r() - 0.5) * 0.2), g);
        }
      }
      yield;
    }
  // 飛車：市區之間排成航道
  r = prng(salt(p, 5));
  const cars: number[] = [],
    lanes: [Hub['n'], Hub['n'], number][] = [];
  for (const h of hubs) {
    const near = hubs.filter(o => o !== h).sort((a, b) => dot(b.n, h.n) - dot(a.n, h.n));
    for (const o of near.slice(0, 2)) lanes.push([h.n, o.n, Math.acos(clamp(dot(h.n, o.n), -1, 1))]);
  }
  const total = lanes.reduce((a, l) => a + l[2], 0);
  for (const [a, b, arc] of lanes) {
    const n = Math.round((civ.air * ease * arc) / total),
      t = toward(a, b);
    for (let i = 0; i < n; i++)
      cars.push(
        ...a,
        r(),
        ...t,
        arc,
        (7 + 5 * Math.floor(r() * 4)) * U,
        7 + r() * 0.98,
        (0.02 + 0.012 * r()) / arc,
        (Math.floor(r() * 5) - 2 + (r() - 0.5) * 0.3) * 2.2 * U,
      );
  }
  yield;
  const T = yield* tall.pack(),
    L = yield* low.pack();
  return { civ, hubs, tall: T, low: L, cars: new Float32Array(cars) };
}
