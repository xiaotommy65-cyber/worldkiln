/* ───────────── 14 號武器：重力抓鉤 ─────────────
   按住：抓鉤飛出去，抓住準心附近的東西拖回來，繞著機體越甩越快；放開：往準心砸出去。越重、甩得越滿，砸得越深。
   抓得到什麼：敵艦與飛彈（甩起來會撞傷沿路的敵人、擋下敵彈）、衛星（扯出軌道往星球砸）、旗艦零件
   （扯掉一大塊血；核心快沒血時整艘拖下去）。沒有敵人就從地面撕起一塊地殼來砸。
   衛星與旗艦太大，不會繞著機體轉：抓著的時候繩子繃緊、它跟著晃，放開那一下才扯過來。
   P 是抓著的東西、H 是抓鉤，都是渲染座標；畫面讀它們來畫。 */
import { ARMS } from '../data/arms';
import { CRUSTS, HITS, STRAY, type Crust, type HitSpec } from '../data/hits';
import type { Foe } from './foes';
import { clamp, lerp, rnd, sstep, TAU, type P3 } from './math';
import type { Moon } from './moon';
import { Strike, type Aim, type Range } from './range';
import { arc, bez, rv, spin, tangent, Quat, Vec3 } from './vec';

export type Catch = 'foe' | 'part' | 'moon' | 'rock' | '';
/** 砸在地面的坑：m 是重量（一塊地殼是 1）、e 是甩了幾段（0–3）、c 是哪一種地殼 */
export function flingHit(m: number, e: number, c?: Crust | null): HitSpec {
  const h = HITS.fling,
    s = Math.cbrt(m),
    k = (n: number) => (h.fx![n as never] as number) || 0,
    F = { ...h.fx } as Record<string, number | number[]>;
  for (const n of ['sparks', 'fire', 'smoke', 'debris', 'land'])
    F[n] = Math.round(k(n as never) * lerp(0.45, 1, Math.min(1, m)));
  return {
    ...h,
    st: { ...h.st, r: h.st.r * s * (1 + 0.15 * e) * (c?.r ?? 1), depth: h.st.depth! * (c?.depth ?? 1) },
    base: h.base * Math.pow(m, 0.8) * (1 + 0.5 * e) * (c?.base ?? 1),
    fx: { ...F, s: k('s' as never) * Math.min(1.3, s) },
    waves: h.waves!.map(w => ({ ...w, max: w.max * s * (1 + 0.12 * e) * (c?.r ?? 1) })),
  };
}
const massOf = (o: Foe) => (ARMS.grapple.mass as Record<string, number>)[o.kind] ?? clamp(o.max / 200, 0.25, 2.5);

export class Grapple extends Strike {
  /** 鉤子飛出去、拖回來、甩、砸出去、沒抓到收回來 */
  st: 'cast' | 'haul' | 'swing' | 'throw' | 'back' = 'cast';
  kind: Catch = '';
  /** 抓著的東西、上一幀的位置、鉤子 */
  P = new Vec3();
  L = new Vec3();
  H = new Vec3();
  /** 抓著誰 */
  o: Foe | null = null;
  mass = 1;
  /** 撕起來的是哪一種地殼 */
  crust: Crust | null = null;
  /** 抓著的東西多大（渲染座標） */
  size = 0;
  /** 這一段做到幾成；甩了幾段（0–3）、滿了幾段、轉到哪裡、轉多快、一共轉了幾圈 */
  x = 0;
  e = 0;
  lv = 0;
  ang = 0;
  spin = 0;
  laps = 0;
  /** 砸中的位置（渲染座標）；ground 是砸在地面 */
  at: Vec3 | null = null;
  ground = false;
  /** 砸死或波及了幾架 */
  chain = 0;
  /** 丟出去的方向（戰場座標） */
  way = new Vec3();
  /** 旗艦被整艘拖下去 */
  hulk = false;
  /** 從哪裡抓來的太空石頭；空的點就憑空抓來一顆 */
  private src: Foe | null = null;
  private A: Vec3;
  private M = new Vec3();
  private W = new Vec3();
  private T = 0;
  private to: Aim | null = null;
  private set = new Set<unknown>();
  private from = new Vec3();
  private turn = 1;
  private q = new Quat();
  /** n 是空的就往 sky（戰場座標）空揮一下 */
  constructor(
    R: Range,
    n: Aim | null,
    sky: P3 | null,
    private show: {
      /** 抓住了 */
      latch?(o: Grapple): void;
      /** 放手、甩出去 */
      fling?(o: Grapple): void;
      /** 甩的時候撞到人 */
      clip?(w: Vec3): void;
      /** 擋下一發敵彈 */
      block?(w: Vec3): void;
    } = {},
    /** 腳下這顆星球的地表（planets.ts 的 surface） */
    ground = 0,
  ) {
    super(R, n || new Vec3());
    this.A = new Vec3().copy(R.port.gunner.bow());
    this.H.copy(this.A);
    if (n) this.w = R.spot(n);
    else this.w = R.out(new Vec3().copy(R.foes.ship).addScaledVector(sky || { x: 0, y: 0, z: -1 }, 3));
    this.kind = n ? (n.foe ? (n.foe.D.moon ? 'moon' : n.foe.D.part ? 'part' : 'foe') : 'rock') : '';
    if (n?.foe?.D.mark) {
      this.kind = 'rock';
      this.src = n.foe;
    }
    this.o = this.src ? null : n?.foe || null;
    if (this.o && this.kind === 'foe') this.mass = massOf(this.o);
    if (this.kind === 'rock') this.mass = (this.crust = this.src ? STRAY : CRUSTS[ground] || CRUSTS[0]).mass;
  }
  /** 太大、甩不動的 */
  get big() {
    return this.kind === 'moon' || this.kind === 'part';
  }
  /** 還抓著、還沒放手 */
  get held() {
    return this.st === 'cast' || this.st === 'haul' || this.st === 'swing';
  }
  /** 被打中：慢下來，掉一段 */
  jolt() {
    if (this.st !== 'swing' || this.e < 0.2) return false;
    this.e = Math.max(0, this.e - 1);
    this.lv = Math.floor(this.e);
    return true;
  }
  /** 放掉，不砸 */
  drop() {
    const o = this.o;
    if (o?.tow) {
      o.tow = undefined;
      if (this.R.foes.live(o) && o.st === 'tow') {
        o.st = 'hold';
        o.t = 0;
        o.stag = 1;
        o.cd = Math.max(o.cd, 1.5);
      }
    }
    return this.end('off');
  }
  /** held：還按著嗎；aim：放手那一刻瞄著什麼（空的就往 sky 丟） */
  step(dt: number, held = false, aim: () => Aim | null = () => null, sky: P3 | null = null) {
    const { R, o } = this,
      { foes } = R,
      T = ARMS.grapple;
    if (!R.ok || !R.free) return this.drop();
    // 抓著的東西沒了：被別人打掉、撤退、旗艦走了
    if (o && this.st !== 'back' && !foes.live(o) && !(this.st === 'throw' && (this.hulk || this.big))) {
      if (this.st === 'cast' && !this.big) {
        this.st = 'back';
        this.t = 0;
        this.from.copy(this.H);
      } else return this.drop();
    }
    if (o && (this.st === 'haul' || this.st === 'swing') && this.kind === 'foe' && o.st !== 'tow') return this.drop();
    this.t += dt;
    this.L.copy(this.P);
    if (this.st === 'cast') return this.cast();
    if (this.st === 'back') {
      this.x = Math.min(1, this.t / T.back);
      this.H.copy(this.from).lerp(R.port.gunner.bow(), this.x * this.x);
      return this.x < 1 ? true : this.end('off');
    }
    if (this.st === 'haul') return this.haul();
    if (this.st === 'swing') {
      this.charge(dt);
      if (this.big) this.strain(dt);
      else this.whirl(dt);
      if (!held) this.release(aim(), sky);
      return true;
    }
    return this.fly();
  }
  private cast() {
    const { R, n, o } = this,
      T = ARMS.grapple;
    this.x = Math.min(1, this.t / T.cast);
    if (o) this.w.copy(o.w);
    else if (this.src) this.w.copy(this.src.w);
    else if (this.kind) this.w = R.world(n);
    this.H.copy(R.port.gunner.bow()).lerp(this.w, 1 - (1 - this.x) * (1 - this.x));
    if (this.x < 1) return true;
    this.t = this.x = 0;
    if (!this.kind) {
      this.st = 'back';
      this.from.copy(this.H);
      return true;
    }
    this.st = this.big ? 'swing' : 'haul';
    this.P.copy(this.w);
    this.L.copy(this.w);
    this.from.copy(this.w);
    this.set.add(o);
    if (this.kind === 'rock') {
      if (this.src) this.stray(this.src);
      this.size = 0.12 * Math.cbrt(this.mass) * R.foes.a;
      if (!this.src) R.impact(n, HITS.rip);
    } else if (this.kind === 'foe') {
      this.size = o!.D.r * o!.D.size * R.foes.a;
      o!.st = 'tow';
      o!.tow = o!.p.clone();
      o!.chg = 0;
      o!.ice = 0;
      this.turn = o!.p.x >= 0 ? 1 : -1;
    } else if (this.kind === 'moon') this.from.copy((o!.moon as Moon).p);
    this.show.latch?.(this);
    return true;
  }
  /** 抓到太空石頭：小的整顆拖走，大的扯下一塊。石頭越大越重 */
  private stray(f: Foe) {
    const { foes } = this.R,
      r = f.rock ? f.rock.R / foes.a : 0.12,
      [lo, hi] = ARMS.grapple.stray;
    this.mass = clamp((r / lo) ** 1.5, 0.5, 2.4);
    if (f.rock) foes.hurt(f, r < hi ? 1e6 : ARMS.grapple.wrench[0], true);
  }
  /** 甩的軌道上、角度 a 的位置（戰場座標）：一個斜斜的橢圓，靠近鏡頭時從腳下過、遠端從頭上過，不會擋住視線。
      直向手機的畫面窄，左右半徑跟著縮 */
  private ring(a: number, r = 1) {
    const { foes } = this.R,
      S = foes.ship,
      half = (foes.hw / (0.86 * (foes.dz || 1))) * Math.abs(S.z),
      rx = clamp(half * 0.8, 0.2, 0.48) * r,
      room = Math.max(0, half * 0.9 - rx), // 機體飛到畫面邊上時，圈子往中間讓
      s = Math.sin(a);
    return new Vec3(clamp(S.x, -room, room) + Math.cos(a) * rx, S.y + 0.02 - 0.22 * s * r, S.z - 0.13 + s * 0.27 * r);
  }
  /** 戰場座標 → 渲染座標，不鑽進地面 */
  private put(p: Vec3) {
    const w = this.R.out(p),
      l = w.length(),
      lo = 1.01 + this.size;
    if (l < lo && this.R.port.planet) w.multiplyScalar(lo / l);
    this.P.copy(w);
    this.H.copy(w);
    if (this.o?.tow) this.o.tow.copy(this.R.into(w));
  }
  private haul() {
    const { R } = this,
      T = ARMS.grapple,
      x = (this.x = Math.min(1, this.t / T.haul)),
      B = R.out(this.ring(-TAU / 4, 1));
    bez(
      this.P,
      this.from,
      arc(this.from, B, this.kind === 'rock' && R.planet ? 0.12 * R.foes.a : 0),
      B,
      x * x * (1.4 - 0.4 * x),
    );
    this.put(R.into(this.P));
    if (x < 1) return true;
    this.st = 'swing';
    this.ang = -TAU / 4;
    this.t = 0;
    return true;
  }
  private charge(dt: number) {
    this.e = Math.min(3, this.e + dt / ARMS.grapple.stage);
    this.lv = Math.floor(this.e + 1e-6);
  }
  private whirl(dt: number) {
    const { foes } = this.R,
      T = ARMS.grapple,
      o = this.o;
    this.spin = lerp(T.spin[0], T.spin[1], sstep(0, 3, this.e));
    this.ang += this.spin * dt * this.turn;
    const laps = Math.floor(Math.abs(this.ang + TAU / 4) / TAU);
    if (laps > this.laps) {
      // 每轉一圈，同一架敵人又可以再被撞一次
      this.laps = laps;
      this.set.clear();
      this.set.add(o);
    }
    this.put(this.ring(this.ang, 1 + 0.12 * Math.min(1, this.e / 3)));
    if (o) {
      o.stag = Math.max(o.stag, 0.2);
      o.ld += dt * 5;
      o.fw.subVectors(o.p, foes.ship).normalize();
    }
    const n = this.set.size;
    foes.sweep(this.L, this.P, (0.1 + 0.05 * this.mass) * foes.a + this.size, T.clip * this.mass, this.set);
    if (this.set.size > n) this.show.clip?.(this.P);
    // 甩動的東西會擋下敵彈
    const p = this.R.into(this.P),
      B = foes.bolts;
    for (let i = B.length - 1; i >= 0; i--)
      if (B[i].p.distanceTo(p) < T.guard) {
        this.show.block?.(this.R.out(B[i].p));
        B.splice(i, 1);
      }
  }
  /** 衛星與旗艦零件：繩子繃著，衛星在軌道上越晃越大 */
  private strain(dt: number) {
    const o = this.o!;
    this.spin = 2.2 + 1.6 * this.e;
    this.ang += this.spin * dt;
    if (this.kind === 'moon') {
      const M = o.moon as Moon,
        a = (0.005 + 0.007 * this.e) * Math.sin(this.t * (1.6 + 0.5 * this.e));
      M.p.copy(this.from);
      spin(M.p, this.q.setFromAxisAngle(M.ax, a));
      this.size = M.R;
      this.H.copy(R3(M.p, this.R.port.gunner.bow(), M.R * 0.96));
      this.P.copy(M.p);
    } else {
      this.H.copy(o.w);
      this.P.copy(o.w);
    }
  }
  private release(n: Aim | null, sky: P3 | null) {
    const { R, o, e } = this,
      { foes } = R,
      T = ARMS.grapple;
    if (n?.foe && n.foe === o) n = null;
    this.to = n;
    this.st = 'throw';
    this.t = this.x = 0;
    this.A.copy(this.P);
    this.from.copy(this.P);
    if (this.big) {
      const moon = this.kind === 'moon',
        ripe = !moon && o!.kind === 'core' && foes.fort.s && o!.hp <= o!.max * T.reap * e;
      if (moon) {
        // 甩滿兩段就扯得下來；不到就只是狠狠扯一下
        const M = o!.moon as Moon,
          at = n && !n.foe ? R.world(n) : null;
        M.sling = { to: at, T: lerp(T.moon[0], T.moon[1], clamp(e - 2, 0, 1)) };
        foes.hurt(o!, o!.max * (0.25 + 0.38 * e), true);
        if (foes.live(o)) M.sling = undefined;
      } else if (ripe) {
        this.hulk = true;
        this.to = n && !n.foe ? n : R.local(R.port.eye);
        foes.hurt(o!, 1e6, true);
        this.from.copy(foes.fort.s!.p);
        foes.fort.s!.tow = this.from.clone();
      } else foes.hurt(o!, T.wrench[0] + T.wrench[1] * e, true);
      this.show.fling?.(this);
      return;
    }
    // 沿著切線甩出去，再彎向目標
    const S = foes.ship,
      p = R.into(this.P),
      d = p.clone().sub(this.ring(this.ang - 0.12 * this.turn)),
      far = n?.foe?.D.moon;
    this.way.copy(sky || { x: 0, y: 0, z: -1 });
    this.W = n ? R.spot(n) : R.out(p.clone().addScaledVector(this.way, 9));
    this.M.copy(p).addScaledVector(d.normalize(), 0.35).lerp(S, 0.1);
    this.T = lerp(T.fly[0], T.fly[1], e / 3) * (n?.foe && !far ? 0.6 : 1);
    this.set.clear();
    this.set.add(o);
    if (n?.foe) this.set.add(n.foe);
    this.show.fling?.(this);
  }
  private fly(): boolean {
    const { R, o, e, mass } = this,
      { foes } = R,
      T = ARMS.grapple;
    if (this.big) return this.hulk ? this.sink() : this.t > 0.25 ? this.end('hit') : true;
    const n = this.to,
      x = (this.x = Math.min(1, this.t / this.T)),
      s = x * (0.45 + 0.55 * x);
    if (n) this.W = n.foe ? R.spot(n) : R.world(n);
    const M = R.out(this.M);
    bez(this.P, this.A, M, this.W, s);
    this.H.copy(this.P);
    if (o?.tow) {
      o.tow.copy(R.into(this.P));
      o.stag = Math.max(o.stag, 0.2);
    }
    const c = this.set.size;
    foes.sweep(this.L, this.P, (0.12 + 0.05 * mass) * foes.a + this.size, T.foe.pass * (1 + 0.4 * e), this.set, true);
    this.chain += this.set.size - c;
    if (x < 1) return true;
    this.at = this.W.clone();
    if (o) {
      o.w.copy(this.W);
      foes.hurt(o, 1e6, true); // 不管砸中什麼，被丟的那一架一定報廢
    }
    if (n?.foe) this.smash(this.W);
    else if (n) {
      this.ground = true;
      const d = this.W.clone().sub(this.A);
      R.impact(n, flingHit(mass, e, this.crust), d);
      this.after(n);
      if (!R.ok) return this.end('off');
    }
    return this.end('hit');
  }
  /** 不同的地殼砸在地面之後多做的事 */
  private after(n: Aim) {
    const { R, e, arm } = this,
      a = this.crust?.after,
      k = 0.7 + 0.2 * e;
    if (!a) return;
    const h = HITS.shard,
      hit = (p: P3, s: number, base: number) =>
        R.ok && R.by(arm, () => R.impact(p, { ...h, st: { ...h.st, r: h.st.r * s }, base }));
    if (a.do === 'frost') {
      const f = R.port.freeze(n, ARMS.grapple.frost * k);
      f.r = Math.max(f.r, ARMS.grapple.frost * k);
    } else if (a.do === 'again') R.port.later(a.wait, () => hit(n, 1.25 * k, 1.5 * k));
    else
      for (let i = 0; i < a.n; i++) {
        const c = new Vec3().copy(n);
        c.addScaledVector(tangent(c), rnd(0.16, 0.34) * k).normalize();
        R.port.later(0.12 + 0.06 * i, () => hit(c, rnd(0.4, 0.6), (1.4 / a.n) * k));
      }
  }
  /** 砸中敵人：炸開、把旁邊的推開；被炸死的再各自炸一次 */
  private smash(w: Vec3) {
    const { R, mass, e } = this,
      { foes } = R,
      F = ARMS.grapple.foe,
      m = Math.sqrt(mass),
      r = F.r * (0.8 + 0.4 * m) * (this.crust?.wide ?? 1) * foes.a,
      near: Foe[] = foes.rivals.filter(f => !f.D.part && f.w.distanceTo(w) < r * 1.6),
      p = R.into(w),
      go = p.clone().sub(R.into(this.A)).normalize();
    foes.boom(w, r, (F.hurt + F.more * e) * (0.55 + 0.45 * m), 1.2, true);
    let i = 0;
    for (const f of near) {
      if (f.hp <= 0) {
        this.chain++;
        const at = f.w.clone(),
          arm = this.arm;
        R.port.later(0.09 + 0.08 * i++, () => R.by(arm, () => foes.boom(at, F.r * foes.a, F.chain, 0.9)));
        continue;
      }
      const d = f.p.clone().sub(p),
        l = d.length();
      f.v.addScaledVector(go, F.push).addScaledVector(l > 0.02 ? d.divideScalar(l) : rv(1), F.push * 0.7);
      f.stag = Math.max(f.stag, 1.4);
      if (this.crust?.after?.do === 'frost') f.ice = Math.max(f.ice, ARMS.freeze.foe.hold);
    }
  }
  /** 旗艦被整艘拖下去，斷開之後砸在地面 */
  private sink(): boolean {
    const { R } = this,
      F = R.foes.fort,
      s = F.s,
      n = this.to!;
    if (!s?.tow) return this.end('off');
    const x = (this.x = Math.min(1, this.t / ARMS.grapple.hulk));
    this.W = R.world(n);
    const A = R.out(this.from);
    bez(this.P, A, arc(A, this.W, 0.3), this.W, x * x * x);
    s.tow.copy(R.into(this.P));
    this.H.copy(this.P);
    if (x < 1) return true;
    this.at = this.W.clone();
    this.ground = true;
    F.drop();
    const h = HITS.moon;
    R.impact(n, { ...h, st: { ...h.st, r: h.st.r * 0.9 }, base: h.base * 0.8 }, this.W.clone().sub(A));
    return R.ok ? this.end('hit') : this.end('off');
  }
}
/** 從球心 c 朝 e 的方向、離球心 r 的一點 */
const R3 = (c: P3, e: P3, r: number) => {
  const d = new Vec3().copy(e).sub(c).normalize();
  return d.multiplyScalar(r).add(c);
};
