/* ───────────── 星球怎麼裂 ─────────────
   球殼切成碎塊（外殼、斷面、內側）。傷得重的地方切得碎、飛得快，沒炸到的地方留成大板塊；
   最後一擊的落點像玻璃被敲到，一圈一圈往外裂，
   碎塊也從那裡開始飛，裂開的波掃過整顆星球才輪到背面。同樣的傷與種子永遠裂得一樣。
   網格只建一次，之後每次重切只是重新分配三角形，分幾步做完，每步幾毫秒。 */
import { PI, type P3, type Rand, TAU, clamp, cross, dot, lerp, sstep, unit } from './math';

/** 每個頂點：位置（w 沒用到）、碎塊中心、四個亂數、[內側 1 外側 0, 飛散力道, 晚多久才飛] */
export interface Shards {
  pos: Int16Array;
  mid: Int16Array;
  dice: Uint8Array;
  tag: Uint8Array;
  /** 每塊有幾個三角形、中心在哪、傷多重 */
  size: Int32Array;
  seeds: P3[];
  hurt: number[];
  /** 每塊的亂數、飛散力道（1 是原速）與晚多久才飛（0 到 1），和存進網格的數字相同；要跟著碎塊跑的東西用 */
  bits: { s: P3; r: number[]; push: number; wait: number }[];
}
export interface Wounds {
  /** 這個方向傷多重，單位不拘，只看相對高低 */
  at(n: P3): number;
  /** 最後一擊的落點 */
  last: P3;
}
/** 最後一擊外圍的裂圈：離落點多遠（弧度）、幾塊 */
const WEB = [
    [0.1, 5],
    [0.24, 9],
    [0.44, 13],
  ],
  /** 傷最重的地方，碎塊間距縮成幾分之一 */
  FINE = 3.4,
  SPOTS = 1500;

/** 傷勢換算成 0（最輕的地方）到 1（最重的地方）；整顆差不多就全是 0 */
function survey(w: Wounds, spots: P3[]) {
  const v = spots.map(p => w.at(p)),
    s = [...v].sort((a, b) => a - b),
    lo = s[(s.length * 0.1) | 0],
    hi = s[(s.length * 0.97) | 0];
  return v.map(x => (hi - lo < 1e-3 ? 0 : clamp((x - lo) / (hi - lo), 0, 1)));
}
/** 碎塊的中心：先放裂圈，其餘一塊一塊挑離別人最遠的位置，傷重的地方准許擠一點 */
export function plan(cells: number, R: Rand, w?: Wounds | null) {
  const spots: P3[] = [];
  for (let i = 0; i < SPOTS; i++) {
    const y = 1 - (2 * (i + 0.5)) / SPOTS,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996;
    spots.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r });
  }
  const heat = w ? survey(w, spots) : spots.map(() => 0),
    near = new Float32Array(SPOTS).fill(4),
    seeds: P3[] = [],
    hurt: number[] = [],
    put = (p: P3, h: number) => {
      seeds.push(p);
      hurt.push(h);
      for (let i = 0; i < SPOTS; i++) near[i] = Math.min(near[i], Math.acos(clamp(dot(p, spots[i]), -1, 1)));
    };
  if (w) {
    const n = unit(w.last),
      t = unit(cross(n, Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 })),
      b = cross(n, t);
    put(n, 1);
    for (const [r, k] of WEB) {
      const a0 = R() * TAU;
      for (let i = 0; i < k; i++) {
        const a = a0 + ((i + (R() - 0.5) * 0.55) / k) * TAU,
          q = r * (0.85 + R() * 0.3),
          c = Math.cos(q),
          s = Math.sin(q),
          x = Math.cos(a) * s,
          y = Math.sin(a) * s;
        put(
          { x: n.x * c + t.x * x + b.x * y, y: n.y * c + t.y * x + b.y * y, z: n.z * c + t.z * x + b.z * y },
          1 - r * 0.9,
        );
      }
    }
  }
  while (seeds.length < cells) {
    let best = 0,
      top = -1;
    for (let k = 0; k < 40; k++) {
      const i = (R() * SPOTS) | 0,
        d = near[i] * lerp(1, FINE, heat[i]);
      if (d > top) {
        top = d;
        best = i;
      }
    }
    put(spots[best], heat[best]);
  }
  return { seeds, hurt };
}

export class Cracker {
  private readonly tris: number;
  /** 每個三角形三個角的位置，與它的重心（稍微擾動，裂縫才不會是直的） */
  private readonly at: Float32Array;
  private readonly mid: Float32Array;
  /** 每條共用的邊：[三角形, 第幾個角, 另一邊的三角形, 第幾個角] */
  private readonly edges: Int32Array;
  /** soup：球面的三角形，每九個數一個。rad 是半徑，deep 是內側離球心多遠（最近、最遠） */
  constructor(
    soup: ArrayLike<number>,
    readonly rad: number,
    readonly deep: [number, number],
  ) {
    const n = (this.tris = soup.length / 9),
      at = (this.at = new Float32Array(n * 9)),
      mid = (this.mid = new Float32Array(n * 3)),
      ids = new Map<string, number>(),
      id = new Int32Array(n * 3),
      open = new Map<number, number>(),
      edges: number[] = [];
    for (let i = 0; i < n * 3; i++) {
      const p = unit({ x: soup[i * 3], y: soup[i * 3 + 1], z: soup[i * 3 + 2] }),
        k = `${Math.round(p.x * 9e3)},${Math.round(p.y * 9e3)},${Math.round(p.z * 9e3)}`;
      at.set([p.x, p.y, p.z], i * 3);
      if (!ids.has(k)) ids.set(k, ids.size);
      id[i] = ids.get(k)!;
    }
    for (let i = 0; i < n; i++) {
      const o = i * 9,
        m = unit({
          x: at[o] + at[o + 3] + at[o + 6],
          y: at[o + 1] + at[o + 4] + at[o + 7],
          z: at[o + 2] + at[o + 5] + at[o + 8],
        });
      m.x += 0.05 * Math.sin(m.y * 17 + m.z * 9);
      m.y += 0.05 * Math.sin(m.z * 15 + m.x * 11);
      m.z += 0.05 * Math.sin(m.x * 19 + m.y * 7);
      mid.set([m.x, m.y, m.z], i * 3);
      for (let k = 0; k < 3; k++) {
        const a = id[i * 3 + k],
          b = id[i * 3 + ((k + 1) % 3)],
          key = Math.min(a, b) * ids.size + Math.max(a, b),
          e = open.get(key);
        if (e == null) open.set(key, i * 3 + k);
        else edges.push((e / 3) | 0, e % 3, i, k);
      }
    }
    this.edges = Int32Array.from(edges);
  }
  /** 一次做完 */
  cut(cells: number, R: Rand, w?: Wounds | null): Shards {
    const it = this.steps(cells, R, w);
    for (;;) {
      const r = it.next();
      if (r.done) return r.value;
    }
  }
  /** 分幾步做，每步之間可以隔一幀 */
  *steps(cells: number, R: Rand, w?: Wounds | null): Generator<void, Shards> {
    const { tris, at, mid, edges, rad } = this,
      { seeds, hurt } = plan(cells, R, w),
      own = new Uint8Array(tris),
      size = new Int32Array(cells),
      S = new Float32Array(cells * 3);
    seeds.forEach((s, i) => S.set([s.x, s.y, s.z], i * 3));
    yield;
    for (let i = 0; i < tris; i++) {
      const x = mid[i * 3],
        y = mid[i * 3 + 1],
        z = mid[i * 3 + 2];
      let b = 0,
        top = -9;
      for (let k = 0; k < cells; k++) {
        const d = S[k * 3] * x + S[k * 3 + 1] * y + S[k * 3 + 2] * z;
        if (d > top) {
          top = d;
          b = k;
        }
      }
      own[i] = b;
      size[b]++;
    }
    yield;
    let walls = 0;
    for (let i = 0; i < edges.length; i += 4) if (own[edges[i]] !== own[edges[i + 2]]) walls++;
    const n = tris * 6 + walls * 12,
      out: Shards = {
        pos: new Int16Array(n * 4),
        mid: new Int16Array(n * 4),
        dice: new Uint8Array(n * 4),
        tag: new Uint8Array(n * 4),
        size,
        seeds,
        hurt,
        bits: [],
      },
      Q = 32767 * rad,
      // 傷重的地方炸得快，沒炸到的大板塊慢慢漂開。著色器裡 1 是原速，存成一半才放得下
      dice = seeds.map(() => [R() * 255, R() * 255, R() * 255, R() * 255]),
      push = hurt.map(h => (w ? lerp(0.45, 1.7, sstep(0, 1, h)) : 1) * 127.5),
      hub = w ? unit(w.last) : null,
      wait = seeds.map(p => (hub ? (Math.acos(clamp(dot(p, hub), -1, 1)) / PI) * 255 : 0)),
      deep = seeds.map(() => lerp(this.deep[0], this.deep[1], R()));
    out.bits = seeds.map((s, c) => ({
      s,
      r: dice[c].map(x => Math.floor(x) / 255),
      push: (Math.floor(push[c]) / 255) * 2,
      wait: Math.floor(wait[c]) / 255,
    }));
    let v = 0;
    const put = (tri: number, k: number, c: number, inner: number) => {
      const o = tri * 9 + (k % 3) * 3,
        l = (inner ? deep[c] : 1) * Q,
        i = v++ * 4;
      for (let a = 0; a < 3; a++) {
        out.pos[i + a] = at[o + a] * l;
        out.mid[i + a] = S[c * 3 + a] * Q;
      }
      out.dice.set(dice[c], i);
      out.tag[i] = inner * 255;
      out.tag[i + 1] = push[c];
      out.tag[i + 2] = wait[c];
    };
    for (let i = 0; i < tris; i++) {
      const c = own[i];
      for (const k of [0, 1, 2]) put(i, k, c, 0);
      for (const k of [0, 2, 1]) put(i, k, c, 1);
    }
    for (let i = 0; i < edges.length; i += 4)
      if (own[edges[i]] !== own[edges[i + 2]])
        for (const e of [i, i + 2]) {
          const t = edges[e],
            p = edges[e + 1],
            c = own[t];
          put(t, p, c, 0);
          put(t, p, c, 1);
          put(t, p + 1, c, 0);
          put(t, p + 1, c, 0);
          put(t, p, c, 1);
          put(t, p + 1, c, 1);
        }
    return out;
  }
}
