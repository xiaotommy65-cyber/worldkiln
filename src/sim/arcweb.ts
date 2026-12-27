/* ───────────── 17 電弧網：敵人越擠，電得越痛 ─────────────
   射出一顆飛得很慢的電漿球；碰到東西就放電，飛到一半再按一次也會當場放電，所以要挑它鑽進敵群正中間的時機。
   Chain（打敵人）：閃電一個接一個跳，每次跳到最近的下一個，隔太遠就斷。越後面的越痛；跳完之後整條網一起過載，串到幾個就乘幾倍。
   只有一架時很弱，這是故意的：單挑有長槍與鐵拳。追蹤飛彈、旗艦零件也能當踏腳石。跳到護盾艦，它的保護就失效。沒有震暈（震盪樁已經有了）。
   Creep（打地面）：閃電貼著地表分岔。一般星球又短又深；海洋與氣態巨星會導電，沿表面爬滿看得到的半面，坑很淺。
   這裡只有規則；閃電怎麼畫在 src/js/arcweb.ts。 */
import { ARMS } from '../data/arms';
import { HITS } from '../data/hits';
import type { Foe } from './foes';
import { TAU, lerp, rnd, type P3 } from './math';
import { none, Strike, sum, type Aim, type Range } from './range';
import { tangent, Vec3 } from './vec';

const T = ARMS.arc;
/** 會導電的地表：海洋、氣態巨星 */
export const conducts = (surface: number) => surface === 5 || surface === 4;
/** 離 w 最近、閃電跳得過去的下一個。護盾艦會把電吸過去 */
export function nextHop(R: Range, w: P3, reach: number, skip: Set<Foe>): Foe | null {
  let best: Foe | null = null,
    near = reach * R.foes.a;
  for (const o of [...R.foes.targets(), ...R.foes.rocks]) {
    if (skip.has(o) || o.hp <= 0) continue;
    const d = (o.rock ? T.foe.stone * R.foes.near(o, w) : o.w.distanceTo(w)) * (o.kind === 'aegis' ? T.foe.lure : 1);
    if (d < near) {
      near = d;
      best = o;
    }
  }
  return best;
}

/** 電漿球。結束時 done 是 hit，P（渲染座標）就是放電的地方；air 是在半空中放的 */
export class ArcBall extends Strike {
  P: Vec3;
  /** 打地面時飛了幾成 */
  x = 0;
  air = false;
  /** 碰到誰 */
  foe: Foe | null = null;
  private A: Vec3;
  private p: Vec3;
  private d: Vec3;
  constructor(R: Range, n: Aim) {
    super(R, n);
    this.A = new Vec3().copy(R.port.gunner.bow());
    this.P = this.A.clone();
    this.p = R.into(this.A);
    this.d = R.into(R.spot(n)).sub(this.p).normalize();
  }
  /** 再按一次：當場放電。剛離手的那一下不算，免得連點兩下就炸在自己面前 */
  pop() {
    if (this.done || this.t < T.arm) return false;
    this.air = true;
    return true;
  }
  step(dt: number) {
    const { R, n, P, p, d } = this;
    if (!(n.foe ? R.free : R.ok)) return this.end('off');
    this.t += dt;
    if (this.air) return this.end('hit');
    if (!n.foe) {
      const w = R.world(n),
        x = (this.x = Math.min(1, this.t / T.time)),
        q = x * (0.55 + 0.45 * x);
      P.copy(this.A)
        .lerp(w, q)
        .addScaledVector(w, 0.22 * Math.sin(q * Math.PI));
      if (x < 1) return true;
      P.copy(w);
      return this.end('hit');
    }
    // 打敵人的球活在戰場座標，玩家移動時才追得上
    const to = R.into(R.spot(n)).sub(p),
      moon = n.foe.D.moon,
      far = to.length(),
      gap = moon ? n.foe.R! / R.foes.a : 0;
    if (far > 1e-4) d.lerp(to.divideScalar(far), 1 - Math.exp(-dt * 6)).normalize();
    const go = dt * (T.foe.speed + (moon ? far * 1.4 : 2.2 * this.t));
    p.addScaledVector(d, Math.min(go, Math.max(0, far - gap)));
    P.copy(R.out(p));
    if (far - gap - go < T.foe.touch) {
      this.foe = R.foes.live(n.foe) && (n.foe.rock || !n.foe.D.mark) ? n.foe : null;
      return this.end('hit');
    }
    return this.t > T.foe.life ? this.end('hit') : true;
  }
}

/** 網上的一段：從上一個跳到這一個 */
export interface Hop {
  o: Foe;
  /** 戰場座標：目標沒了之後，閃電還連著它最後的位置 */
  p: Vec3;
  /** 第幾秒跳到的 */
  t: number;
}
export class ArcChain extends Strike {
  hops: Hop[] = [];
  /** 起點（戰場座標） */
  readonly from: Vec3;
  /** 過載了沒、那是第幾秒 */
  over = 0;
  /** 過載竄到第幾個了 */
  ran = 0;
  private hit = new Set<Foe>();
  private open = false;
  private last = 0;
  /** first 是球碰到的那一架；沒有就從 w 附近找 */
  constructor(
    R: Range,
    w: P3,
    private first: Foe | null,
    private show: { hop?(h: Hop, n: number): void; over?(n: number): void } = {},
  ) {
    super(R, new Vec3());
    this.from = R.into(w);
    this.w.copy(w);
  }
  /** 第 i 段現在的位置（渲染座標） */
  at(i: number) {
    const h = this.hops[i];
    if (this.R.foes.live(h.o)) h.p.copy(this.R.into(h.o.w));
    return this.R.out(h.p);
  }
  step(dt: number) {
    const { R, hops } = this,
      F = T.foe;
    if (!R.free) return this.end('off');
    this.t += dt;
    if (this.over) {
      // 過載從頭竄到尾，一架接一架炸開
      const x = this.t - this.over,
        n = hops.length;
      if (n > 1) while (this.ran < n && x >= this.ran * F.run) this.zap(hops[this.ran++].o, F.over * n);
      return x < T.fade + n * F.run ? true : this.end('hit');
    }
    while (this.t >= this.last && hops.length < F.max) {
      const o = hops.length
        ? nextHop(R, this.at(hops.length - 1), F.reach, this.hit)
        : this.first && R.foes.live(this.first)
          ? this.first
          : nextHop(R, R.out(this.from), F.first, this.hit);
      if (!o) break;
      this.hit.add(o);
      hops.push({ o, p: R.into(o.w), t: this.t });
      this.last = this.t + F.gap;
      this.open ||= o.kind === 'aegis';
      this.show.hop?.(hops[hops.length - 1], hops.length);
      this.zap(o, o.D.moon ? F.moon : F.hurt + F.more * (hops.length - 1));
      if (o.D.moon) break;
    }
    if (!hops.length) return this.end('off');
    if (this.t < hops[hops.length - 1].t + F.wait) return true;
    // 整條網過載
    this.over = this.t;
    this.show.over?.(hops.length);
    return true;
  }
  private zap(o: Foe, d: number) {
    const { foes } = this.R;
    if (foes.live(o)) foes.hurt(o, d * (o.kind === 'aegis' ? T.foe.crack : 1), this.open);
  }
}

/** 地面上的一條閃電：點是星球座標，at 是離落點多遠才開始長（0–1） */
export interface ArcVein {
  p: Vec3[];
  at: number;
}
export class ArcCreep extends Strike {
  veins: ArcVein[] = [];
  /** 爬了幾成；爬完之後 left 是還亮著幾成 */
  x = 0;
  left = 1;
  readonly sea: boolean;
  /** 一般地面照星球大小縮放；會導電的不管多大都爬滿半面 */
  private f = 1;
  private cut = new Map<ArcVein, number>();
  /** air：從半空中劈下來，分成好幾處落點，範圍大、坑淺 */
  constructor(
    R: Range,
    n: Aim,
    surface: number,
    readonly air: boolean,
  ) {
    super(R, n);
    const sea = (this.sea = conducts(surface)),
      G = sea ? T.sea : T.land,
      c = new Vec3().copy(n).normalize(),
      f = (this.f = sea ? 1 : Math.min(1.2, R.fine)),
      off = rnd(0, TAU);
    for (let i = 0; i < G.arms; i++) {
      const a = off + ((i + rnd(-0.3, 0.3)) / G.arms) * TAU,
        s = c.clone();
      // 半空中放的，每一道各有自己的落點
      if (air) s.addScaledVector(this.way(c, a), T.air * f * rnd(0.5, 1)).normalize();
      this.grow(s, a, G.long * f * rnd(0.6, 1), 0, G, surface === 4);
    }
  }
  /** c 點上，朝 a 弧度的切線方向 */
  private way(c: Vec3, a: number) {
    const e = new Vec3(-c.z, 0, c.x);
    if (e.lengthSq() < 1e-6) e.copy(tangent(c));
    e.normalize();
    return new Vec3().copy(e).multiplyScalar(Math.cos(a)).addScaledVector(new Vec3().crossVectors(c, e), Math.sin(a));
  }
  private grow(s: Vec3, a: number, long: number, at: number, G: typeof T.land, bands: boolean) {
    const p = [s.clone()],
      n = Math.max(3, Math.round(long / G.step)),
      full = G.long * this.f;
    let q = a;
    for (let i = 1; i < n; i++) {
      // 閃電的走向一直偏，但不會回頭；氣態巨星順著雲帶拉長
      q = lerp(q, a, 0.3) + rnd(-0.75, 0.75);
      const c = p[p.length - 1],
        d = this.way(c, q),
        o = c.clone().addScaledVector(d, G.step);
      if (bands) o.y = lerp(o.y, c.y, 0.55);
      p.push(o.normalize());
      if (at < 0.5 && i > 2 && i < n - 4 && this.veins.length < G.most - G.arms / 2 && Math.random() < G.fork) {
        const k = at + (i * G.step) / full;
        if (k < 0.8)
          this.grow(o, q + (Math.random() < 0.5 ? -1 : 1) * rnd(0.5, 1), (long - i * G.step) * 0.6, k, G, bands);
      }
    }
    if (this.veins.length < G.most) this.veins.push({ p, at });
  }
  /** 這一條現在長到幾成 */
  reach(v: ArcVein) {
    const G = this.sea ? T.sea : T.land,
      long = ((v.p.length - 1) * G.step) / (G.long * this.f);
    return Math.max(0, Math.min(1, (this.x - v.at) / Math.max(0.02, Math.min(long, 1 - v.at))));
  }
  step(dt: number) {
    const { R } = this,
      G = this.sea ? T.sea : T.land;
    if (!R.ok) return this.end('off');
    this.t += dt;
    if (this.x >= 1) {
      this.left = Math.max(0, 1 - (this.t - G.time) / T.fade);
      return this.left > 0 ? true : this.end('hit');
    }
    this.x = Math.min(1, this.t / G.time);
    const h = none();
    for (const v of this.veins) {
      const to = this.reach(v) * v.p.length;
      let i = this.cut.get(v) || 0;
      for (; i < to; i++)
        sum(h, R.cut(v.p[i], { r: G.r * (1 - (0.6 * i) / v.p.length), depth: G.depth, heat: G.heat, jag: 0.7, dark: G.dark }, G.step)); // prettier-ignore
      this.cut.set(v, i);
    }
    R.harm(h, (G.base * dt) / G.time, R.port.iced(this.n));
    return true;
  }
}
/** 電漿球在 w 放電：附近有敵人就串上去，否則劈在地面。回傳這次出手的下一段 */
export function discharge(R: Range, b: ArcBall, surface: number, show: ConstructorParameters<typeof ArcChain>[3]) {
  const c = new ArcChain(R, b.P, b.foe, show),
    hit = !!b.foe || !!nextHop(R, b.P, T.foe.first, new Set());
  if (hit) return c;
  // 對著天空放的不劈地：低空時球就在眼前，劈下去整片發白
  if (!R.ok || !R.planet || b.n.foe?.D.moon || b.n.foe?.D.mark) return null;
  const air = b.air;
  const n: Aim = b.n.foe || b.air ? R.local(b.P) : b.n;
  if (!air) R.impact(n, HITS.arc);
  return R.ok ? new ArcCreep(R, n, surface, air) : null;
}
