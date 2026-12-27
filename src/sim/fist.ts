/* ───────────── 15 號武器：機甲鐵拳 ─────────────
   和抓鉤、長槍、光刃的分別：抓鉤在遠處甩，這把是衝到面前用手抓；長槍穿過目標，拳頭停在目標身上、把它整個打飛；光刃快、砍很多架，拳頭慢而重、一次一個。
   Grab（輕點敵人）：衝上去一把抓住，帶回身前。抓著的時候它替你擋敵彈；再點一下捏爆，搾出來的能量補護盾、下一拳從第二段開始蓄。
   Punch（按住再放開）：蓄滿幾段打多重。敵人被整個打飛，撞上別架或星球才炸；手上抓著人就是貼臉一拳，那架敵機當砲彈飛出去。
   打地面是又寬又淺的凹陷，地殼一圈圈往外掀；滿三段時拳頭停一瞬，力道透過去，從背面整片噴開；星球中間不留洞（貫穿已經有四把武器會了）。打旗艦也一樣：其他零件跟著震傷，整艘被推開。
   k 是機體靠過去幾成、T 是要衝到的地方，畫面讀它們擺機體。 */
import { ARMS } from '../data/arms';
import { HITS, type HitSpec } from '../data/hits';
import type { Foe } from './foes';
import { clamp, lerp, sstep, TAU, type P3 } from './math';
import type { Moon } from './moon';
import { Strike, type Aim, type Range } from './range';
import { tangent, Vec3 } from './vec';

/** 蓄了 e 段（0–3）的一拳打在地面 */
export function fistHit(e: number): HitSpec {
  const h = HITS.fist,
    s = lerp(0.5, 1.12, e / 3),
    F = { ...h.fx } as Record<string, number | number[]>;
  for (const n of ['sparks', 'fire', 'smoke', 'debris', 'land']) F[n] = Math.round((F[n] as number) * s);
  F.s = (F.s as number) * s;
  return {
    ...h,
    st: { ...h.st, r: h.st.r * s },
    base: h.base * (0.3 + 0.7 * e),
    fx: F as HitSpec['fx'],
    waves: h.waves!.map(w => ({ ...w, max: w.max * s })),
    punch: [h.punch![0] * s, h.punch![1] * s, h.punch![2]],
  };
}

/** 蓄力：三段。seed 是從第幾段開始（捏爆敵機搾到的能量） */
export class Knuckle {
  on = false;
  t = 0;
  e = 0;
  lv = 0;
  private seed = 0;
  begin(seed = 0) {
    this.on = true;
    this.t = 0;
    this.seed = seed;
    this.e = this.lv = 0;
  }
  stop() {
    this.on = false;
    this.t = this.e = this.lv = 0;
  }
  get tap() {
    return this.t < ARMS.fist.tap;
  }
  /** 回傳是不是剛升一段 */
  add(dt: number) {
    this.t += dt;
    if (this.tap) return false;
    this.e = Math.min(3, this.seed + (this.t - ARMS.fist.tap) / ARMS.fist.stage);
    const lv = Math.floor(this.e + 1e-6);
    if (lv <= this.lv) return false;
    this.lv = lv;
    return true;
  }
  /** 蓄力中被打中：掉一段 */
  jolt() {
    if (!this.on || this.e < 0.3) return false;
    this.e = Math.max(0, this.e - 1);
    this.seed = this.e - (this.t - ARMS.fist.tap) / ARMS.fist.stage;
    this.lv = Math.floor(this.e);
    return true;
  }
}

/** 出手時短暫無敵：衝進敵陣不該被自己的動作害死 */
const guard = (R: Range, t: number) => {
  const P = R.foes.port.pilot;
  P.inv = Math.max(P.inv, t);
};
/** 太大、抓不起來的 */
const big = (o?: Foe | null) => !!o && !!(o.D.moon || o.D.part || o.D.mark);
/** 衝到目標的哪裡：衛星是一顆大球，停在表面 */
const face = (R: Range, n: Aim) => {
  const o = n.foe;
  if (!o) return R.world(n);
  if (!o.D.moon) return new Vec3().copy(o.w);
  const M = o.moon as Moon,
    d = new Vec3().copy(R.port.eye).sub(M.p).normalize();
  return d.multiplyScalar(M.R).add(M.p);
};

export class Grab extends Strike {
  /** 衝過去、帶回來、抓在手上、捏 */
  st: 'dash' | 'haul' | 'hold' | 'crush' = 'dash';
  /** 機體靠過去幾成、要去哪、這一段做到幾成 */
  k = 0;
  x = 0;
  T = new Vec3();
  /** 被抓的敵機現在在哪（渲染座標） */
  P = new Vec3();
  readonly o: Foe;
  private from = new Vec3();
  private n1 = 0;
  constructor(
    R: Range,
    n: Aim,
    /** 掌心前面、離手 r 的位置 */
    private palm: (r: number) => P3,
    private show: {
      /** 手扣上去 */
      latch?(o: Grab): void;
      /** 帶回身前 */
      grip?(o: Grab): void;
      /** 太大抓不走：扯下一塊 */
      rip?(o: Grab): void;
      block?(w: Vec3): void;
      /** 捏下去的第 n 口（0 起算） */
      bite?(o: Grab, n: number): void;
      crush?(o: Grab): void;
    } = {},
  ) {
    super(R, n);
    this.o = n.foe!;
    this.T = face(R, n);
    this.P.copy(this.o.w);
  }
  get held() {
    return this.st === 'hold';
  }
  get size() {
    return this.o.D.r * this.o.D.size * this.R.foes.a;
  }
  /** 放手，敵機恢復自由（失去平衡一下） */
  drop() {
    const o = this.o;
    o.tow = o.dent = undefined;
    if (this.R.foes.live(o) && o.st === 'tow') {
      o.st = 'hold';
      o.t = 0;
      o.stag = 1;
      o.cd = Math.max(o.cd, 1.5);
    }
    return this.end('off');
  }
  /** 交給拳頭：不恢復自由，直接打出去 */
  pass() {
    this.end('hit');
    return this.o;
  }
  crush() {
    if (this.st !== 'hold') return false;
    this.st = 'crush';
    this.t = 0;
    return true;
  }
  step(dt: number) {
    const { R, o } = this,
      { foes } = R,
      A = ARMS.fist;
    if (!R.ok || !R.free) return this.drop();
    if (!foes.live(o) || (this.st !== 'dash' && o.st !== 'tow')) return this.drop();
    this.t += dt;
    if (this.st === 'dash') {
      this.x = Math.min(1, this.t / A.rush);
      this.k = this.x * this.x;
      this.T = face(R, this.n);
      this.P.copy(o.w);
      guard(R, 0.25);
      if (this.x < 1) return true;
      this.show.latch?.(this);
      if (big(o)) {
        // 旗艦與衛星抓不走：抓住外殼，狠狠扯下一塊
        this.show.rip?.(this);
        foes.hurt(o, o.D.moon ? o.max * A.moon[0] : A.wrench, true);
        return this.end('hit');
      }
      this.st = 'haul';
      this.t = this.x = 0;
      o.st = 'tow';
      o.tow = o.p.clone();
      o.chg = o.ice = 0;
      this.from.copy(o.w);
      foes.hurt(o, A.nip, true);
      return true;
    }
    if (this.st === 'haul') {
      this.x = Math.min(1, this.t / A.haul);
      this.k = 1 - sstep(0, 1, this.x);
      guard(R, 0.2);
    }
    // 跟著手走
    const at = this.palm(this.size * 0.8),
      y = this.st === 'haul' ? this.x * this.x : 1;
    this.P.copy(this.from).lerp(at, y);
    o.tow!.copy(R.into(this.P));
    o.stag = Math.max(o.stag, 0.2);
    o.fw.subVectors(foes.ship, o.tow!).normalize();
    if (this.st === 'haul') {
      if (this.x >= 1) {
        this.st = 'hold';
        this.t = this.k = 0;
        o.dent = A.dent[0];
        this.show.grip?.(this);
      }
      return true;
    }
    // 抓在身前當盾牌：靠近的敵彈打在它身上
    for (let i = foes.bolts.length - 1; i >= 0; i--) {
      const b = foes.bolts[i];
      if (b.miss || Math.min(b.p.distanceTo(o.tow!), b.p.distanceTo(foes.ship)) > A.guard) continue;
      this.show.block?.(R.out(b.p));
      foes.bolts.splice(i, 1);
      foes.hurt(o, b.big ? A.soak * 3 : A.soak, true);
      if (!foes.live(o)) return this.end('off');
    }
    if (this.st === 'hold') return true;
    // 一口一口捏扁：每一口很快塌下去，再頓住
    this.x = Math.min(1, this.t / A.crush);
    let d = A.dent[0];
    for (const b of A.bite) d += A.dent[1] * sstep(b, b + 0.07, this.t);
    o.dent = Math.min(1, d);
    for (; this.n1 < A.bite.length && this.t >= A.bite[this.n1]; this.n1++) this.show.bite?.(this, this.n1);
    if (this.x < 1) return true;
    this.show.crush?.(this);
    foes.port.pilot.heal(A.heal);
    foes.hurt(o, 1e6, true);
    return this.end('hit');
  }
}

export class Punch extends Strike {
  /** 衝過去、停在目標身上、把它打飛、收拳 */
  st: 'rush' | 'stop' | 'fly' | 'rest' = 'rush';
  k = 0;
  x = 0;
  T = new Vec3();
  /** 拳頭往哪打（渲染座標） */
  dir = new Vec3(0, 0, -1);
  /** 被打飛的敵機 */
  o: Foe | null = null;
  P = new Vec3();
  L = new Vec3();
  private v = new Vec3();
  private set = new Set<unknown>();
  private hurt: number;
  readonly near: boolean;
  /** n 是空的就對著 sky（渲染座標的一點）空揮；hostage 是手上抓著的那一架 */
  constructor(
    R: Range,
    n: Aim | null,
    sky: P3,
    readonly e: number,
    hostage: Foe | null = null,
    private show: {
      /** 拳頭碰到：停一瞬 */
      touch?(o: Punch): void;
      /** 力道炸開 */
      hit?(o: Punch): void;
      /** 對著空中揮：拳風推出去多遠 */
      gust?(o: Punch, far: number): void;
      /** 力道從星球背面噴出來 */
      thru?(n: Vec3): void;
      /** 被打飛的撞上東西 */
      crash?(o: Punch, ground: boolean): void;
    } = {},
  ) {
    super(R, n || new Vec3());
    const F = ARMS.fist.foe;
    this.hurt = F.hurt + F.more * e;
    this.near = !!hostage;
    this.o = hostage || (n?.foe && !big(n.foe) ? n.foe : null);
    this.air = !n && !hostage;
    this.T = n ? face(R, n) : new Vec3().copy(sky);
    if (hostage) {
      this.P.copy(hostage.w);
      this.dir.subVectors(this.T, hostage.w).normalize();
      this.T.copy(hostage.w);
    } else this.dir.subVectors(this.T, R.port.gunner.at).normalize();
  }
  /** 對著空中揮：只衝一小段 */
  readonly air: boolean;
  private free() {
    const o = this.o;
    if (!o?.tow) return;
    o.tow = o.dent = undefined;
    if (o.st === 'tow') {
      o.st = 'hold';
      o.t = 0;
      o.cd = Math.max(o.cd, 1.5);
    }
  }
  step(dt: number): boolean {
    const { R, o, n } = this,
      { foes } = R,
      A = ARMS.fist;
    if (!R.ok || !R.free) {
      this.free();
      return this.end('off');
    }
    this.t += dt;
    if (this.st === 'rush') {
      const T = this.near ? A.wind : A.rush;
      this.x = Math.min(1, this.t / T);
      guard(R, 0.3);
      if (!this.near) {
        this.k = this.x * this.x * (this.air ? 0.35 : 1);
        if (o ? foes.live(o) : !this.air && (!n.foe || foes.live(n.foe))) this.T = face(R, n);
        this.dir.subVectors(this.T, R.port.eye).normalize();
      } else if (o) this.T.copy(o.w);
      if (this.x < 1) return true;
      this.st = 'stop';
      this.t = 0;
      if (o && foes.live(o)) {
        o.st = 'tow';
        o.tow = o.p.clone();
        o.chg = 0;
        o.stag = Math.max(o.stag, 1);
        this.P.copy(o.w);
      }
      if (!this.air) this.show.touch?.(this);
      return true;
    }
    if (this.st === 'stop') {
      guard(R, 0.3);
      if (this.t < A.stop[0] + (A.stop[1] * this.e) / 3) return true;
      this.t = 0;
      this.st = 'rest';
      if (this.air) {
        if (this.e > 0) this.gust();
        return true;
      }
      this.land();
      return R.ok ? true : this.end('off');
    }
    this.k = Math.max(0, this.k - dt / A.back);
    if (this.st === 'fly') return this.fly(dt);
    return this.k > 0 ? true : this.end('hit');
  }
  /** 蓄了力卻沒打到東西：拳風照樣往前推出去，錐形裡的都被掃到 */
  private gust() {
    const { R, e, dir, T } = this,
      { foes } = R,
      F = ARMS.fist.foe,
      L = F.gust * foes.a * (0.6 + 0.13 * e);
    this.w.copy(T);
    for (const f of foes.all) {
      const d = new Vec3().copy(f.c || f.w).sub(R.port.gunner.at),
        l = d.dot(dir),
        s = d.addScaledVector(dir, -l).length() - (f.R || 0);
      if (l < 0 || l - (f.R || 0) > L || s > 0.2 * foes.a + 0.3 * l || !foes.prey(f)) continue;
      foes.hurt(f, this.hurt * 0.5 * (1 - (0.6 * Math.min(l, L)) / L), true);
    }
    this.show.gust?.(this, L);
  }
  private land() {
    const { R, o, n, e, T } = this,
      { foes } = R,
      F = ARMS.fist.foe;
    this.w.copy(T);
    this.show.hit?.(this);
    if (o) {
      // 拳風往前掃出一個錐形，離得近的都被推開
      o.dent = ARMS.fist.dent[2] * (0.4 + (0.6 * e) / 3);
      const p = R.into(this.P),
        d = R.into(new Vec3().copy(this.P).add(this.dir)).sub(p).normalize();
      this.set.add(o);
      for (const f of foes.targets()) {
        if (f === o) continue;
        const q = f.p.clone().sub(p),
          l = q.dot(d),
          s = q.addScaledVector(d, -l).length();
        if (l < -0.1 || l > F.reach || s > 0.18 + 0.4 * l) continue;
        const k = 1 - (0.6 * l) / F.reach;
        f.v.addScaledVector(d, F.push * k);
        f.stag = Math.max(f.stag, 1.2);
        foes.hurt(f, this.hurt * 0.4 * k, true);
      }
      if (!foes.live(o) || !o.tow) return;
      this.v.copy(d).multiplyScalar(lerp(F.fly[0], F.fly[1], e / 3));
      this.st = 'fly';
      return;
    }
    if (n.foe) {
      // 旗艦零件、衛星：打不飛，全部變成傷害
      const m = ARMS.fist.moon;
      const t = n.foe;
      if (foes.live(t)) foes.hurt(t, t.D.moon ? t.max * (m[0] + m[1] * e) : this.hurt * F.part, true);
      if (t.D.moon || t.D.mark || e < 1) return;
      // 力道透到另一側：其他零件也震傷，滿三段連整艘旗艦都推得動
      const s = foes.fort.s,
        d = R.into(new Vec3().copy(this.T).add(this.dir)).sub(R.into(this.T)).normalize();
      for (const p of Object.values(s?.part ?? {}))
        if (p !== t && foes.live(p)) foes.hurt(p, this.hurt * F.thru * (e / 3), true);
      foes.fort.shove(d, (F.shove * e) / 3, this.hurt);
      return;
    }
    R.impact(n, fistHit(e));
    if (R.ok) this.ripple(n);
  }
  /** 地殼一圈圈往外掀；滿三段的力道從背面噴開 */
  private ripple(n: P3) {
    const { R, e, arm } = this,
      F = ARMS.fist.crust,
      rings = Math.floor(e + 1e-6);
    for (let i = 1; i <= rings; i++)
      R.port.later(F.wait * i, () => {
        const c = new Vec3().copy(n),
          t = tangent(c),
          m = 6 + 3 * i;
        for (let j = 0; j < m; j++) {
          const a = (F.first + F.gap * i) * R.fine * (0.93 + 0.14 * ((j * 0.618) % 1)),
            u = t.clone().applyAxisAngle(c, (j / m) * TAU + i),
            axis = new Vec3().crossVectors(c, u),
            p = c.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)).normalize();
          R.by(arm, () =>
            R.port.dig(p, { r: F.r * R.fine, depth: 0.45, jag: 0.8, dark: 1.3, heat: 0.18, axis, k: 2.4 }, F.base),
          );
        }
      });
    if (rings < 3) return;
    R.port.later(F.meet, () => {
      if (!R.ok) return;
      const m = new Vec3().copy(n).negate();
      this.show.thru?.(m);
      R.by(arm, () => R.impact(m, { ...fistHit(1.8), base: F.far }));
    });
  }
  /** 敵機被打飛：撞上別架、撞上星球，或飛夠遠 */
  private fly(dt: number): boolean {
    const { R, e } = this,
      o = this.o!,
      { foes } = R,
      F = ARMS.fist.foe;
    if (!foes.live(o) || !o.tow) return this.stay();
    this.L.copy(this.P);
    o.tow.addScaledVector(this.v, dt);
    this.P.copy(R.out(o.tow));
    o.stag = Math.max(o.stag, 0.3);
    o.ld += dt * 14;
    const c = this.set.size;
    foes.sweep(this.L, this.P, 0.13 * foes.a + o.D.r * foes.a, this.hurt * 0.8, this.set, true);
    const foe = this.set.size > c,
      ground = R.port.planet && this.P.length() < 1.03;
    if (!foe && !ground && this.t < F.time) return true;
    this.x = 1;
    const at = this.P.clone();
    if (foe || ground) {
      this.show.crash?.(this, ground);
      foes.hurt(o, 1e6, true);
      foes.boom(at, F.r * foes.a, F.boom * (1 + 0.4 * e), ground ? 0 : 0.8, true);
      if (ground) {
        const n = R.local(at);
        R.impact(n, { ...HITS.shard, base: HITS.shard.base * (1.4 + 0.8 * e) }, this.dir);
        if (!R.ok) return this.end('off');
      }
    } else {
      this.free();
      foes.hurt(o, this.hurt, true);
    }
    return this.stay();
  }
  private stay() {
    this.free();
    this.st = 'rest';
    return this.k > 0 ? true : this.end('hit');
  }
  /** 這一拳打出幾成：0 剛開始、1 完全伸直 */
  get out() {
    return this.st === 'rush'
      ? clamp((this.x - 0.55) / 0.45, 0, 1)
      : this.st === 'rest'
        ? clamp(1 - this.t * 4, 0, 1)
        : 1;
  }
}
