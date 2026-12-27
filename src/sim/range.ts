/* ───────────── 靶場：武器看得到的世界 ─────────────
   每把武器只透過這裡碰到星球與敵人。規則（挖多深、扣多少、掃到誰）在這裡算完，
   再呼叫 port 讓畫面那邊演出來；沒有畫面的地方（tests/sim.mjs）給一個空的 port 就能開火。
   座標：n 是星球座標的方向（跟著星球自轉），w 是渲染座標（星球中心是原點、半徑是 1）。 */
import type { Emit } from './bus';
import { HITS, type HitSpec } from '../data/hits';
import type { Crater } from './crater';
import type { Hit } from './damage';
import type { Foe, Squad } from './foes';
import { rnd, type P3 } from './math';
import { WeaponModRegistry } from './mods';
import { Quat, Vec3, tangent, type P4 } from './vec';

/** 傷痕圖畫得出來的最小坑（弧度） */
const DOT = 0.0045;
/** 坑洞縮小了，挖掉的比例補回來 */
const whole = (h: Hit, k: number): Hit => (k === 1 ? h : { ...h, area: h.area * k, deep: h.deep * k });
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
  /** 現在能開火：星球還在，或正在太空裡飛；free 是還能繼續打（沒有躍遷走） */
  readonly ok: boolean;
  readonly free: boolean;
  /** 人在哪裡：某顆星球或太空。換了地方，還在飛的東西就作廢 */
  readonly home: unknown;
  /** 腳下有星球（太空裡、星球已經炸掉時是 false）、正在自由飛行 */
  readonly planet: boolean;
  readonly flying: boolean;
  /** 玩家的眼睛 */
  readonly eye: P3;
  readonly look: P4;
  /** 坑洞大小的倍率 */
  readonly size: number;
  /** 這顆星球的體格：地球是 1，越大坑洞越小 */
  readonly girth: number;
  readonly gunner: Gunner;
  /** 黑洞與反物質的位置：會吸走碎片，也會拉偏敵人 */
  readonly wells: Well[];
  turn(): P4;
  stamp(n: P3, o: Crater): Hit;
  blast(n: P3, o: Crater, done: (r: Hit) => void): void;
  /** power 是武器變異的倍率 */
  damage(r: Hit, base: number, iced?: boolean, power?: number): void;
  bore(n: P3, r: number): Bore;
  freeze(n: P3, r: number): Frost;
  iced(n: P3): boolean;
  scar(n: P3): number;
  emit: Emit;
  /** 過一會兒再做；濺開的裂痕 */
  later(t: number, f: () => void): void;
  dig(n: P3, o: Crater, base: number): void;
  /** 演出：命中、打在冰上、貫穿 */
  hit(n: P3, w: P3, h: HitSpec, axis?: P3): void;
  shatter(n: P3, w: P3, h: HitSpec): void;
  through(n: P3, o: P3, c?: number[]): void;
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
  /** 武器變異，以及現在這一下算在哪把武器頭上 */
  readonly mods = new WeaponModRegistry();
  arm = '';
  constructor(readonly port: RangePort) {}
  /** f 裡面造成的傷害都算在 arm 頭上 */
  by<T>(arm: string, f: () => T): T {
    const a = this.arm,
      F = this.foes,
      p = F.power;
    this.arm = arm;
    F.power = this.mods.scale(arm).foe;
    try {
      return f();
    } finally {
      this.arm = a;
      F.power = p;
    }
  }
  get foes() {
    return this.port.foes;
  }
  get ok() {
    return this.port.ok;
  }
  get free() {
    return this.port.free;
  }
  get planet() {
    return this.port.planet;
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
  /** 炮火在這顆星球上看起來多大：地球是 1。星球越大越小 */
  get fine() {
    return 1 / this.port.girth;
  }
  /** 大型武器（黑洞、反物質）看起來多大：縮得比坑洞少一點，才不會失去份量 */
  get near() {
    return Math.pow(this.fine, 0.8);
  }
  /** 坑洞照星球大小縮放。角度縮小、挖掉的比例照補回來，差別只由耐打程度決定；太小的坑傷痕圖畫不出來，所以有下限 */
  private bite(r: number, gap = 0) {
    const q = r > DOT ? Math.max(r * this.fine, Math.min(r, Math.max(DOT, gap * 0.8))) : r;
    return { r: q, k: gap ? r / q : (r / q) ** 2 };
  }
  /** 挖一個小坑，半徑照手感倍率。gap：連成一條線的那種，相鄰兩個離多遠，坑不能小到斷開 */
  cut(n: P3, o: Crater, gap = 0) {
    const b = this.bite(o.r * this.port.size * this.mods.scale(this.arm).crater, gap),
      h = this.port.stamp(n, { ...o, r: b.r });
    return whole(h, b.k);
  }
  /** 挖一個大坑（背景算，分幾幀寫完），最後用 done 回報損傷 */
  blow(n: P3, o: Crater, done: (r: Hit) => void) {
    const b = this.bite(o.r);
    this.port.blast(n, { ...o, r: b.r }, r => done(whole(r, b.k)));
  }
  /** 扣星球的完整度與人口 */
  harm(r: Hit, base: number, iced?: boolean) {
    this.port.damage(r, base, iced, this.mods.scale(this.arm).damage);
  }
  /** 完整的一次命中：坑洞、傷害、掃到附近的敵人。axis 是入射方向的切線（渲染座標） */
  impact(n: P3, h: HitSpec, axis?: P3) {
    const P = this.port,
      w = this.world(n),
      ice = P.iced(n),
      M = this.mods.of(this.arm),
      arm = this.arm,
      { crater, damage } = this.mods.scale(arm);
    for (const m of M) if (m.hit) h = m.hit(h);
    let a: Vec3 | null = null;
    if (axis) {
      a = new Vec3().copy(axis).applyQuaternion(this.i.copy(P.turn()).invert());
      a.addScaledVector(n, -a.dot(n)).normalize();
    }
    this.blow(n, { heat: 1, ...h.st, r: h.st.r * P.size * crater, axis: a, k: a ? h.st.k : 1 }, r =>
      this.by(arm, () => P.damage(r, h.base, ice, damage)),
    );
    P.hit(n, w, h, axis);
    this.foes.blast(w, h);
    for (const m of M) if (m.after) this.by('', () => m.after!(n, this));
    if (!ice) return;
    P.emit('planet.iced', {});
    P.shatter(n, w, h);
  }
  /** 在 n 周圍散落 count 個小坑，離中心大約 far（弧度），一個接一個 */
  scatter(n: P3, count: number, far: number, h: HitSpec) {
    for (let i = 0; i < count; i++)
      this.port.later(0.08 + i * 0.07, () => {
        const c = new Vec3().copy(n);
        this.impact(c.addScaledVector(tangent(c), far * this.fine * rnd(0.6, 1.2)).normalize(), h);
      });
  }
  /** 打穿整顆星球，從背面炸出來；k 是背面的威力，h 是背面怎麼炸，c 是兩頭噴流的顏色 */
  pierce(n: P3, k = 1, h: HitSpec = HITS.exit, c?: number[]) {
    const o = new Vec3().copy(n).negate();
    this.port.emit('planet.pierce', {});
    this.impact(o, { ...h, base: h.base * k });
    if (this.ok) this.port.through(n, o, c);
  }
  /** 一小發的彈孔：成本要夠低才能每秒打十幾發 */
  nick(n: P3, r: number, base: number, o: Partial<Crater> = {}) {
    this.harm(this.cut(n, { depth: 0.42, heat: 1, jag: 0.5, dark: 1.9, ...o, r }), base, this.port.iced(n));
  }
  /** 貫穿孔：至少鑽到 d、寬 r */
  drill(n: P3, r: number, d = 0) {
    const b = this.port.bore(n, r * this.fine);
    b.r = Math.max(b.r, r * this.port.size * this.fine);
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
  /** 是哪一把武器打出去的 */
  readonly arm: string;
  /** 在哪裡出手的 */
  private home: unknown;
  constructor(
    readonly R: Range,
    readonly n: Aim,
  ) {
    this.arm = R.arm;
    this.home = R.port.home;
  }
  abstract step(dt: number, ...rest: never[]): boolean;
  /** 每幀由外面呼叫：step 裡造成的傷害算在這把武器頭上 */
  advance(dt: number, ...rest: Parameters<this['step']> extends [number, ...infer A] ? A : never) {
    // 飛離或飛進星球：座標整個換掉了，不能把打地面的帶進太空，反過來也一樣
    if (this.R.ok && this.home !== this.R.port.home) return this.end('off');
    return this.R.by(this.arm, () => (this.step as (dt: number, ...rest: unknown[]) => boolean)(dt, ...rest));
  }
  protected end(how: 'hit' | 'off') {
    this.done = how;
    return false;
  }
}
