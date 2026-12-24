/* ───────────── 靶場：武器看得到的世界 ─────────────
   每把武器只透過這裡碰到星球與敵人。規則（挖多深、扣多少、掃到誰）在這裡算完，
   再呼叫 port 讓畫面那邊演出來；沒有畫面的地方（tests/sim.mjs）給一個空的 port 就能開火。
   座標：n 是星球座標的方向（跟著星球自轉），w 是渲染座標（星球中心是原點、半徑是 1）。 */
import { HITS, type HitSpec } from '../data/hits';
import type { Crater } from './crater';
import type { Hit } from './damage';
import type { Foe, Squad } from './foes';
import { type P3 } from './math';
import { Quat, Vec3, type P4 } from './vec';

export interface Bore {
  n: P3;
  r: number;
  d: number;
  h: number;
}
export interface Frost {
  r: number;
  max: number;
}
/** 瞄準的東西：foe 有值就是敵人，否則是地面 */
export interface Aim extends P3 {
  foe?: Foe | null;
}
export type Tally = 'iced' | 'pierce' | 'blade';
/** 玩家的機體。姿勢由畫面決定，所以槍口、彈艙的位置要問它 */
export interface Gunner {
  bow(): P3;
  pod(side: number, k: number): P3;
  hand(): P3;
  readonly at: P3;
  readonly q: P4;
  /** 縮放，以及低空時縮小的程度 */
  readonly s: number;
  readonly rs: number;
}
export interface RangePort {
  readonly foes: Squad;
  /** 星球還在；free 是還能繼續打（沒有躍遷走） */
  readonly ok: boolean;
  readonly free: boolean;
  /** 眼前有星球、正在自由飛行 */
  readonly planet: boolean;
  readonly flying: boolean;
  /** 玩家的眼睛 */
  readonly eye: P3;
  readonly look: P4;
  /** 坑洞大小的倍率 */
  readonly size: number;
  readonly gunner: Gunner;
  /** 黑洞與反物質的位置：會吸走碎片，也會拉偏敵人 */
  readonly wells: Well[];
  turn(): P4;
  stamp(n: P3, o: Crater): Hit;
  blast(n: P3, o: Crater, done: (r: Hit) => void): void;
  damage(r: Hit, base: number, iced?: boolean): void;
  bore(n: P3, r: number): Bore;
  freeze(n: P3, r: number): Frost;
  iced(n: P3): boolean;
  scar(n: P3): number;
  count(k: Tally): void;
  /** 過一會兒再做；濺開的裂痕 */
  later(t: number, f: () => void): void;
  dig(n: P3, o: Crater, base: number): void;
  /** 演出：命中、打在冰上、貫穿 */
  hit(n: P3, w: P3, h: HitSpec, axis?: P3): void;
  shatter(n: P3, w: P3, h: HitSpec): void;
  through(n: P3, o: P3): void;
}
export interface Well {
  p: Vec3;
  g: number;
  eat: number;
}
export const none = (): Hit => ({ area: 0, deep: 0, kill: 0 });
export const sum = (R: Hit, q: Hit) => {
  R.area += q.area;
  R.deep += q.deep;
  R.kill += q.kill;
  return R;
};

export class Range {
  private i = new Quat();
  private marks = new WeakMap<Aim, { f?: Foe | null; w: Vec3 }>();
  constructor(readonly port: RangePort) {}
  get foes() {
    return this.port.foes;
  }
  get ok() {
    return this.port.ok;
  }
  get free() {
    return this.port.free;
  }

  /* ── 座標 ── */
  world(n: P3) {
    return new Vec3().copy(n).applyQuaternion(this.port.turn());
  }
  local(w: P3) {
    return new Vec3().copy(w).applyQuaternion(this.i.copy(this.port.turn()).invert()).normalize();
  }
  /** 瞄準的東西現在在哪。敵人被別人打掉時，會改追附近的另一架 */
  spot(n: Aim) {
    if (!n.foe) return this.world(n);
    let m = this.marks.get(n);
    if (!m) this.marks.set(n, (m = { f: n.foe, w: n.foe.w.clone() }));
    return this.foes.chase(m, m.w).clone();
  }
  /** 渲染 ↔ 戰場座標：飛行中射出的東西活在戰場座標，才追得上敵人 */
  into(w: P3) {
    return this.foes.local(w, new Vec3());
  }
  out(p: P3) {
    return this.foes.field(p, new Vec3());
  }

  /* ── 打在地面 ── */
  /** 挖一個小坑，半徑照手感倍率 */
  cut(n: P3, o: Crater) {
    return this.port.stamp(n, { ...o, r: o.r * this.port.size });
  }
  /** 完整的一次命中：坑洞、傷害、掃到附近的敵人。axis 是入射方向的切線（渲染座標） */
  impact(n: P3, h: HitSpec, axis?: P3) {
    const P = this.port,
      w = this.world(n),
      ice = P.iced(n);
    let a: Vec3 | null = null;
    if (axis) {
      a = new Vec3().copy(axis).applyQuaternion(this.i.copy(P.turn()).invert());
      a.addScaledVector(n, -a.dot(n)).normalize();
    }
    P.blast(n, { heat: 1, ...h.st, r: h.st.r * P.size, axis: a, k: a ? h.st.k : 1 }, r => P.damage(r, h.base, ice));
    P.hit(n, w, h, axis);
    this.foes.blast(w, h);
    if (!ice) return;
    P.count('iced');
    P.shatter(n, w, h);
  }
  /** 打穿整顆星球，從背面炸出來；k 是背面的威力 */
  pierce(n: P3, k = 1) {
    const o = new Vec3().copy(n).negate();
    this.port.count('pierce');
    this.impact(o, { ...HITS.exit, base: HITS.exit.base * k });
    if (this.ok) this.port.through(n, o);
  }
  /** 一小發的彈孔：成本要夠低才能每秒打十幾發 */
  nick(n: P3, r: number, base: number, o: Partial<Crater> = {}) {
    this.port.damage(this.cut(n, { depth: 0.42, heat: 1, jag: 0.5, dark: 1.9, ...o, r }), base, this.port.iced(n));
  }
  /** 貫穿孔：至少鑽到 d、寬 r */
  drill(n: P3, r: number, d = 0) {
    const b = this.port.bore(n, r);
    b.r = Math.max(b.r, r * this.port.size);
    b.d = Math.max(b.d, d);
    b.h = 1;
    return b;
  }
}
/** 一次出手。step 回傳 false 表示結束；done 是怎麼結束的 */
export abstract class Strike {
  t = 0;
  /** 命中了，還是中途取消 */
  done: '' | 'hit' | 'off' = '';
  /** 目標現在的位置 */
  w = new Vec3();
  constructor(
    readonly R: Range,
    readonly n: Aim,
  ) {}
  abstract step(dt: number): boolean;
  protected end(how: 'hit' | 'off') {
    this.done = how;
    return false;
  }
}
