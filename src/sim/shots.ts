/* ───────────── 2–8 號武器：飛彈、小行星、反物質、黑洞、穿甲棒、切割環、冰凍射線 ─────────────
   飛到哪、什麼時候命中、打掉多少。畫面那邊讀 P（位置）、dir（方向）與 x（做到幾成）來畫。 */
import { ARMS } from '../data/arms';
import { HITS } from '../data/hits';
import type { Foe } from './foes';
import { clamp, lerp, PI, rnd, sstep, type P3 } from './math';
import { none, Strike, sum, type Aim, type Frost, type Range, type Well } from './range';
import { arc, bez, rv, tangent, Vec3 } from './vec';

/* 2 飛彈齊射：左右彈艙輪流離架，三次貝茲曲線先外翻、再從目標正上方俯衝，沿途追著自轉中的目標 */
export interface Missile {
  /** 追哪一架；沒有就是打地面的 t */
  f: Foe | null;
  fw: Vec3 | null;
  /** 打石頭或空中的一點時，每一枚散開多少 */
  off: Vec3 | null;
  t: Vec3;
  side: number;
  k: number;
  /** 起點、外翻的控制點、俯衝的偏移 */
  p0: Vec3 | null;
  c1: Vec3;
  j: Vec3;
  /** 飛了多久、總共要飛多久、飛了幾成 */
  T: number;
  d: number;
  x: number;
  /** 現在與上一幀的位置 */
  p: Vec3;
  l: Vec3;
}
export class Volley {
  list: Missile[] = [];
  private home: unknown;
  constructor(
    readonly R: Range,
    /** 每發每幀飛過的那一段、命中 */
    private show: { trail(o: Missile): void; hit(o: Missile, w: Vec3): void },
  ) {}
  launch(n: Aim) {
    const A = ARMS.missile,
      F = this.R.foes.targets(n.foe),
      wide = n.foe?.D.mark ? (n.foe.rock ? 0.35 * n.foe.rock.R : 0.42 * this.R.foes.a) : 0;
    this.home = this.R.port.home;
    for (let i = 0; i < A.count && this.list.length < A.max; i++) {
      const any = F[i % F.length];
      this.list.push({
        f: F.length ? (n.foe ? (i < 4 ? n.foe : any) : i % 3 === 2 ? any : null) : null,
        fw: null,
        off: wide && i ? rv(wide) : null,
        t: new Vec3()
          .copy(n)
          .addScaledVector(tangent(n), i ? rnd(A.spread[0], A.spread[1]) : 0)
          .normalize(),
        side: i % 2 ? 1 : -1,
        k: ((i >> 1) % 3) - 1,
        p0: null,
        c1: new Vec3(),
        j: rv(0.22),
        T: -i * A.gap,
        d: rnd(A.time[0], A.time[1]),
        x: 0,
        p: new Vec3(),
        l: new Vec3(),
      });
    }
  }
  private lift(o: Missile) {
    const G = this.R.port.gunner,
      p = (o.p0 = new Vec3().copy(G.pod(o.side, o.k)));
    o.p.copy(p);
    o.l.copy(p);
    o.c1
      .set(o.side * rnd(0.25, 0.95), rnd(-0.15, 0.7), -rnd(0.35, 0.8))
      .applyQuaternion(G.q)
      .multiplyScalar(G.s)
      .add(p);
    if (this.R.planet && o.c1.length() < 1.25) o.c1.setLength(1.25);
  }
  step(dt: number) {
    const { foes } = this.R,
      A = ARMS.missile,
      L = this.list;
    if (this.home !== this.R.port.home) L.length = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i];
      o.T += dt;
      if (o.T < 0) continue;
      if (!o.p0) this.lift(o);
      const x = (o.x = Math.min(1, o.T / o.d)),
        s = x * x * 0.6 + x * 0.4,
        a = 1 - s,
        p0 = o.p0!;
      if (o.f && !o.fw) {
        o.fw = o.f.w.clone();
        o.d *= A.foe.quick;
        o.c1.lerp(p0, 1 - Math.max(0.12, foes.a));
      }
      const w = o.fw ? foes.chase(o, o.fw).clone() : this.R.world(o.t);
      if (o.off) w.add(o.off);
      const c2 = o.fw ? w.clone().addScaledVector(o.j, foes.a * 2) : w.clone().multiplyScalar(1.5).add(o.j);
      o.l.copy(o.p);
      o.p
        .copy(p0)
        .multiplyScalar(a * a * a)
        .addScaledVector(o.c1, 3 * a * a * s)
        .addScaledVector(c2, 3 * a * s * s)
        .addScaledVector(w, s * s * s);
      this.show.trail(o);
      if (x < 1) continue;
      L.splice(i, 1);
      if (o.fw) foes.boom(w, A.foe.r * foes.a, A.foe.hurt, 0.55);
      else this.R.impact(o.t, HITS.missile);
      if (L.length < i) return; // 這一發打爆星球時，崩解會把清單清空，後面幾枚不用再算
      this.show.hit(o, w);
    }
  }
}

/* 3 小行星：從傳送環裡被拋出來，斜斜撞進地表 */
export class Asteroid extends Strike {
  P = new Vec3();
  dir = new Vec3();
  x = 0;
  private M = new Vec3();
  /** S 是傳送環的位置，bend 是路徑往哪邊彎 */
  constructor(
    R: Range,
    n: Aim,
    readonly S: Vec3,
    private bend: P3,
  ) {
    super(R, n);
    this.t = -ARMS.asteroid.open;
  }
  step(dt: number) {
    const { R, n, S, M, P, dir } = this,
      A = ARMS.asteroid,
      F = n.foe;
    this.t += dt;
    const w = (this.w = R.spot(n)),
      x = (this.x = clamp(this.t / (F ? A.foe.time : A.time), 0, 1));
    M.copy(F ? S.clone().add(w).multiplyScalar(0.5) : arc(S, w, 0.25)).add(this.bend);
    if (M.length() < 1.3 && !F) M.setLength(1.3);
    if (!R.ok) return this.end('off');
    if (x >= 1) {
      if (F) R.foes.boom(w, A.foe.r * R.foes.a, A.foe.hurt, 1.8);
      else {
        dir.subVectors(w, M).normalize();
        R.impact(n, HITS.asteroid, dir.addScaledVector(w, -dir.dot(w)).normalize());
      }
      return this.end('hit');
    }
    const q = x * 0.5 + x * x * 0.5;
    bez(P, S, M, w, q);
    dir
      .subVectors(M, S)
      .multiplyScalar(1 - q)
      .addScaledVector(new Vec3().subVectors(w, M), q)
      .normalize();
    return true;
  }
}

/* 4 反物質：墜落 → 內吸 0.35 秒 → 炸開 */
export class Antimatter extends Strike {
  P = new Vec3();
  /** 墜落做到幾成（s 已加速）、內吸做到幾成；st 是現在在哪一段 */
  s = 0;
  x = 0;
  st: 'fall' | 'suck' = 'fall';
  private A: Vec3;
  private well: Well = { p: new Vec3(), g: ARMS.antimatter.pull, eat: ARMS.antimatter.eat };
  constructor(R: Range, n: Aim) {
    super(R, n);
    this.A = new Vec3().copy(R.port.gunner.bow());
  }
  protected override end(how: 'hit' | 'off') {
    drop(this.R.port.wells, this.well);
    return super.end(how);
  }
  step(dt: number) {
    const { R, n, A, P } = this,
      T = ARMS.antimatter,
      F = n.foe,
      D = F ? T.foe.fall : T.fall,
      hv = F ? 1 : 1.03;
    this.t += dt;
    const w = (this.w = R.spot(n)),
      to = w.clone().multiplyScalar(hv);
    if (!R.ok) return this.end('off');
    if (this.t < D) {
      const s = (this.s = Math.pow(this.t / D, 1.5));
      bez(
        P,
        A,
        F ? A.clone().add(w).multiplyScalar(0.5) : w.clone().multiplyScalar(1.45).addScaledVector(R.port.eye, 0.16),
        to,
        s,
      );
      return true;
    }
    P.copy(to);
    this.well.p.copy(P);
    if (this.st === 'fall') {
      this.st = 'suck';
      R.port.wells.push(this.well);
    }
    this.x = Math.min(1, (this.t - D) / T.suck);
    if (this.x < 1) return true;
    this.end('hit');
    if (F) R.foes.boom(w, T.foe.r * R.foes.a, T.foe.hurt, 1.6);
    else R.impact(n, HITS.antimatter);
    return false;
  }
}
const drop = <T>(L: T[], o: T) => {
  const i = L.indexOf(o);
  if (i >= 0) L.splice(i, 1);
};

/* 5 微型黑洞：懸浮 4 秒吞噬地表，最後蒸發引爆 */
export class BlackHole extends Strike {
  P = new Vec3();
  /** 目標方向、離星球中心多遠、存在了幾成 */
  H: number;
  x = 0;
  /** 打敵人時，黑洞留在戰場裡的那一點，跟著玩家走 */
  C: Vec3 | null;
  /** 放在太空裡：不隨視角轉，轉頭時它留在原來的方向 */
  private mark: Foe | null;
  private A: Vec3;
  private tick = 0;
  private on = false;
  private well: Well = { p: new Vec3(), g: ARMS.blackhole.pull, eat: ARMS.blackhole.eat };
  constructor(
    R: Range,
    n: Aim,
    /** 剛張開時叫一次 */
    private open: () => void,
  ) {
    super(R, n);
    this.H = 1 + 0.235 * R.near;
    this.t = -ARMS.blackhole.wind;
    this.A = new Vec3().copy(R.port.gunner.bow());
    this.C = n.foe ? R.into(n.foe.w) : null;
    this.mark = n.foe?.D.mark ? n.foe : null;
  }
  /** 看起來多大 */
  get size() {
    return this.C ? clamp(this.R.foes.a, 0.16, 1) : this.R.near;
  }
  protected override end(how: 'hit' | 'off') {
    drop(this.R.port.wells, this.well);
    return super.end(how);
  }
  private at() {
    if (!this.C) return this.R.world(this.n);
    const w = this.mark ? this.mark.w.clone() : this.R.out(this.C);
    this.H = Math.max(this.R.planet ? 1.05 : 0.05, w.length());
    w.normalize();
    Object.assign(this.n, this.R.local(w));
    return w;
  }
  step(dt: number) {
    const { R, n, A, P, C } = this,
      T = ARMS.blackhole;
    this.t += dt;
    if (!R.ok) return this.end('off');
    const w = (this.w = this.at()),
      H = this.H,
      t = this.t;
    if (t < 0) {
      // 奇異點種子：由艦艏射向懸浮點
      const k = (this.x = 1 + t / T.wind);
      bez(P, A, w.clone().multiplyScalar(C ? H : 1.9), w.clone().multiplyScalar(H), k * k * (1.6 - 0.6 * k));
      return true;
    }
    if (!this.on) {
      this.on = true;
      R.port.wells.push(this.well);
      this.open();
    }
    this.tick += dt;
    const x = (this.x = t / T.life);
    P.copy(w).multiplyScalar(H + (C ? 0 : 0.012 * Math.sin(t * 3)));
    this.well.p.copy(P);
    // 對著敵人或衛星放的懸在半空，只吞它們，不會挖到底下的星球
    if (this.tick > T.tick && dt > 0 && !C) {
      const b = this.tick * T.burn;
      R.blow(n, { r: 0.05 + 0.17 * x, depth: 0.035, heat: 0.36 + 0.24 * x, jag: 0.6, dark: 1.7 }, h =>
        R.by(this.arm, () => R.harm(h, b)),
      );
      this.tick = 0;
    }
    if (t < T.life) return true;
    this.end('hit');
    if (C) R.foes.boom(P, T.foe.r * R.foes.a, T.foe.hurt, 1.4);
    else R.impact(n, HITS.evaporate);
    return false;
  }
}

/* 6 動能穿甲棒：不帶炸藥，純靠速度，一瞬間貫穿整顆星球 */
export class Rod extends Strike {
  P = new Vec3();
  L = new Vec3();
  x = 0;
  /** 已經鑽進地裡，正在往背面穿 */
  in = false;
  private A: Vec3;
  private hit = new Set<unknown>();
  private b!: { h: number; d: number };
  private e = 0;
  constructor(R: Range, n: Aim) {
    super(R, n);
    this.A = new Vec3().copy(R.port.gunner.bow());
    this.P.copy(this.A);
  }
  step(dt: number) {
    const { R, n, A, P, L } = this,
      T = ARMS.rod;
    if (!R.ok) return this.end('off');
    this.t += dt;
    if (!this.in) {
      const w = (this.w = R.world(n)),
        x = (this.x = Math.min(1, this.t / T.time));
      L.copy(P);
      bez(P, A, arc(A, w), w, x * x * (0.6 + 0.4 * x));
      R.foes.sweep(L, P, T.foe.near * R.foes.a, T.foe.hurt, this.hit, true);
      if (x < 1) return true;
      this.in = true;
      R.impact(n, HITS.rod);
      this.b = R.drill(n, T.bore);
      this.e = this.b.d;
      return true;
    }
    this.b.h = 1;
    this.b.d = Math.max(this.b.d, Math.min(1, this.e + (this.t - T.time) / T.through));
    if (this.b.d < 1 || this.t <= T.time + T.through) return true;
    R.pierce(n, T.exit);
    return this.end('hit');
  }
}
/** 穿甲棒打敵人：一直線穿過整排，前面是星球就照樣貫穿下去。P、L 是戰場座標，w 是渲染座標 */
export class Rail extends Strike {
  P: Vec3;
  L: Vec3;
  d: Vec3;
  private A: Vec3;
  private hit = new Set<unknown>();
  constructor(R: Range, n: Aim) {
    super(R, n);
    this.A = R.into(R.port.gunner.bow());
    this.d = R.into(R.spot(n)).sub(this.A).normalize();
    this.P = this.A.clone();
    this.L = this.A.clone();
  }
  step(dt: number) {
    const { R, n, P, L } = this,
      t = (this.t += dt),
      s = 1.5 * t + 22 * t * t,
      T = ARMS.rod.foe,
      far = n.foe?.D.moon, // 打衛星時從星球邊緣旁邊飛過去，不算打到地面
      end = far ? 40 : n.foe?.D.mark ? 16 : 10;
    L.copy(P);
    P.copy(this.A).addScaledVector(this.d, s);
    R.foes.cross(L, P, T.line, T.hurt, this.hit, true);
    this.w = R.out(P);
    const land = R.ok && R.planet && !far && this.w.lengthSq() < 1;
    if (land) R.impact(R.local(this.w), HITS.rod);
    if (land) return this.end('hit');
    return s > end || (far && this.hit.has(n.foe)) || !R.ok ? this.end('off') : true;
  }
}

/* 7 行星切割環：能量環套住星球後收緊，兩個切割頭沿大圓一路切到背面會合 */
export class Cutter extends Strike {
  /** 收緊做到幾成、切了幾成、切割頭走到的角度 */
  close = 0;
  x = 0;
  to = 0;
  /** 大圓的平面：n→E，X 是法線（星球座標） */
  E: Vec3;
  X: Vec3;
  private a = 0;
  /** e：切的方向（渲染座標） */
  constructor(R: Range, n: Aim, e: Vec3) {
    super(R, n);
    const w = R.world(n);
    this.E = R.local(e.addScaledVector(w, -e.dot(w)).normalize());
    this.X = new Vec3().crossVectors(n, this.E).normalize();
  }
  at(a: number) {
    return new Vec3().copy(this.n).multiplyScalar(Math.cos(a)).addScaledVector(this.E, Math.sin(a)).normalize();
  }
  step(dt: number) {
    const { R } = this,
      T = ARMS.cutter,
      t = (this.t += dt);
    if (!R.ok) return this.end('off');
    this.close = Math.min(1, t / T.close);
    if (t < T.close) return true;
    this.x = Math.min(1, (t - T.close) / T.time);
    if (this.x >= 1) {
      R.impact(new Vec3().copy(this.n).negate(), HITS.cut);
      return this.end('hit');
    }
    this.to = this.x * PI;
    const h = none();
    for (; this.a < this.to; this.a += T.step)
      for (const s of [this.a, -this.a])
        sum(h, R.cut(this.at(s), { r: T.r, depth: 0.95, heat: 1, jag: 0.45, dark: 2.3 }, T.step));
    R.harm(h, dt * T.burn);
    return true;
  }
}
/** 切割環打敵人：縮小成一輪飛鋸，沿路切過去 */
export class Saw extends Strike {
  P: Vec3;
  d: Vec3;
  /** 鋸片半徑 */
  r = 0.06;
  private L: Vec3;
  private fast: number;
  private hit = new Set<unknown>();
  constructor(R: Range, n: Aim) {
    super(R, n);
    const w = R.into(R.spot(n));
    this.P = R.into(R.port.gunner.bow());
    this.L = this.P.clone();
    this.fast = Math.max(1, w.distanceTo(this.P) / 3.6); // 衛星很遠，飛快一點才到得了
    this.d = w.sub(this.P).normalize();
  }
  step(dt: number) {
    const { R, P, L, d } = this,
      T = ARMS.cutter.foe,
      t = (this.t += dt),
      w = R.into(R.spot(this.n)).sub(P);
    if (t < 0.7 && w.lengthSq() > 0.02) d.lerp(w.normalize(), 1 - Math.exp(-dt * 5)).normalize();
    P.addScaledVector(d, dt * (1.6 + t * 2.6) * this.fast);
    this.w = R.out(P);
    if (R.planet && this.w.length() < 1.06) P.copy(R.into(this.w.setLength(1.06)));
    this.r = lerp(0.06, 0.34, sstep(0, 0.45, t));
    R.foes.cross(L, P, this.r + 0.07, T.hurt, this.hit);
    L.copy(P);
    return t > T.time || !R.ok ? this.end('off') : true;
  }
}

/* 8 冰凍射線：凍結大片地表；結凍處變脆，之後的命中傷害 ×1.7 */
export class Freeze extends Strike {
  x = 0;
  f: Frost;
  private r0: number;
  private tick = 0;
  constructor(R: Range, n: Aim) {
    super(R, n);
    this.f = R.port.freeze(n, ARMS.freeze.r * R.fine);
    this.r0 = this.f.r;
  }
  step(dt: number) {
    const { R, n, f } = this,
      T = ARMS.freeze;
    this.t += dt;
    if (this.t >= T.time || !R.ok) return this.end('off');
    const x = (this.x = this.t / T.time);
    this.w = R.world(n);
    f.r = Math.max(f.r, lerp(this.r0, f.max, 1 - Math.pow(1 - x, 2)));
    if ((this.tick += dt) > T.tick) {
      this.tick = 0;
      R.port.blast(n, { r: f.r * 0.5, scorch: 0, depth: 0, heat: 0, jag: 0.3, dark: 1.9 }, h => R.harm(h, T.base));
    }
    return true;
  }
}
/** 冰凍射線打敵人：凍住目標和旁邊的，動不了也開不了火，之後受到的傷害變成 1.7 倍 */
export class Chill extends Strike {
  x = 0;
  /** 剛凍住一架時叫一次 */
  constructor(
    R: Range,
    n: Aim,
    private froze: (o: Foe) => void,
  ) {
    super(R, n);
  }
  step(dt: number) {
    const { foes } = this.R,
      T = ARMS.freeze.foe;
    this.t += dt;
    if (this.t >= T.time || !this.R.ok) return this.end('off');
    this.x = this.t / T.time;
    const w = (this.w = this.R.spot(this.n));
    for (const o of foes.all)
      if ((o.rock ? foes.near(o, w) : o.w.distanceTo(w)) < T.near * foes.a) {
        if (o.ice <= 0) this.froze(o);
        o.ice = Math.max(o.ice, T.hold);
        foes.hurt(o, dt * T.burn);
      }
    return true;
  }
}
