/* ───────────── 光刃與長槍：機甲衝上前去揮刀、突刺，或把槍擲出去 ─────────────
   這裡只有節奏、軌跡與命中；機體怎麼擺姿勢、刀光長怎樣在 blade.ts 與 lance.ts。 */
import { ARMS } from '../data/arms';
import { HITS, type HitSpec } from '../data/hits';
import { ICE, type Hit } from './damage';
import type { Foe } from './foes';
import { clamp, lerp, rnd, sstep, TAU, type P3 } from './math';
import { none, Strike, sum, type Aim, type Bore, type Range } from './range';
import { arc, bez, tangent, Vec3 } from './vec';

const go = (p: Vec3, d: Vec3, a: number) => {
  const x = p.clone();
  p.multiplyScalar(Math.cos(a)).addScaledVector(d, Math.sin(a)).normalize();
  d.multiplyScalar(Math.cos(a)).addScaledVector(x, -Math.sin(a)).normalize();
};
/** 照蓄力程度縮放一筆命中：k 是第一段蓄了幾成，e 是第幾段（0–3） */
export const lanceHit = (k: number, e = 1): HitSpec => {
  const h = HITS.lance,
    x = clamp((e - 1) / 2, 0, 1), // 第二、三段再往上加
    s = lerp(0.62, 1, k) * (1 + 0.2 * x),
    f = h.fx as Record<string, number> & { col: number[] },
    l = h.light!,
    p = h.punch!;
  return {
    ...h,
    st: { ...h.st, r: h.st.r * s, rayLen: h.st.rayLen! + 0.6 * x },
    base: h.base * lerp(0.4, 1, k) * (1 + 0.6 * x),
    fx: {
      ...f,
      s: f.s * s,
      sparks: f.sparks * s,
      fire: f.fire * s * (1 - 0.5 * x),
      debris: f.debris * s,
      glow: f.glow * s * (1 - 0.45 * x),
      col: f.col.map(c => c * (1 - 0.45 * x)), // 火花變多，每一顆就暗一點，中心才不會糊成一片白
    },
    light: { ...l, c: l.c.map(c => c * (1 - 0.35 * x)) },
    punch: [p[0] * s, p[1] * s, p[2] * k, p[3]],
  };
};
/** 蓄滿三段：貫穿星球，裂痕從插入點沿地表往外爬。each：每爬一步 */
export function rend(R: Range, n: Vec3, each: (p: Vec3) => void) {
  R.pierce(n, ARMS.lance.through, HITS.lanceExit, [0.5, 1.2, 2.5]);
  if (!R.ok) return;
  const a0 = rnd(0, TAU);
  for (let j = 0; j < 5; j++) {
    const p = n.clone(),
      d = tangent(n).applyAxisAngle(n, a0 + (j / 5) * TAU + rnd(-0.25, 0.25));
    go(p, d, 0.17 * R.fine);
    for (let i = 0; i < 6; i++)
      R.port.later(0.05 + i * 0.075, () => {
        R.port.dig(
          p,
          { r: (0.024 - i * 0.002) * R.fine, depth: 0.75, jag: 0.8, dark: 1.4, axis: d.clone(), k: 2.6, heat: 0.22 },
          0.03,
        );
        each(p);
        d.applyAxisAngle(p, rnd(-0.35, 0.35));
        go(p, d, 0.07 * R.fine);
      });
  }
}

/** 正在做的一刀或一刺 */
export interface Act {
  /** step 斬地面、chase 斬敵人、thrust 長槍突刺 */
  kind: 'step' | 'chase' | 'thrust';
  /** 第幾刀、揮的方向與刀痕半長 */
  c: number;
  S: { a: number; h: number; base: number; r: number };
  /** 做了幾秒、預備多久、揮多久 */
  t: number;
  in: number;
  sw: number;
  /** 玩家又按了一次、已經命中 */
  more: boolean;
  hit: boolean;
  foe: Foe | null;
  /** 刀痕的平面（星球座標）、畫到哪、累積的損傷 */
  E1: Vec3;
  E2: Vec3;
  f: number;
  R: Hit;
  /** 突刺：蓄了幾成、幾段；對著空中衝；路上掃到過誰 */
  lance: number;
  e: number;
  air: boolean;
  set: Set<unknown>;
}
export interface SabrePort {
  /** 現在能不能繼續（星球斬、斬敵與突刺的條件不同） */
  can(kind: Act['kind']): boolean;
  /** 剛噴射完，帶著衝勁 */
  readonly dashing: boolean;
  /** 畫面的右方與上方：刀往哪揮是照玩家看到的方向 */
  axes(): [P3, P3];
  /** 出刀、出槍的動作 */
  swing(A: Act): void;
  /** 刀開始劃過、刀痕多一格、砍中 */
  slash(A: Act): void;
  scratch(n: Vec3): void;
  land(A: Act): void;
  /** 砍中敵人、突刺命中 */
  clash(A: Act): void;
  thrust(A: Act): void;
  crack(p: Vec3): void;
  /** 收刀 */
  rest(): void;
}
export class Sabre {
  act: Act | null = null;
  /** 機體靠過去幾成、正在突進、刀身發亮 */
  k = 0;
  rush = 0;
  cut = 0;
  /** 砍地面時的落點（星球座標）；砍敵人時的位置（渲染座標） */
  n = new Vec3(0, 0, 1);
  T = new Vec3();
  far = false;
  protected fast = false;
  private p0 = new Vec3();
  constructor(
    readonly R: Range,
    readonly port: SabrePort,
  ) {}
  /** 無敵至少到幾秒後 */
  private guard(t: number) {
    const P = this.R.foes.port.pilot;
    P.inv = Math.max(P.inv, t);
  }
  /** 預備多久。剛噴射完就揮刀：帶著衝勁，更快出手 */
  private lead(c: number) {
    return c ? 0.16 : this.port.dashing ? 0.18 : 0.26;
  }
  private start(kind: Act['kind'], c: number, sw: number, o: Partial<Act> = {}) {
    return (this.act = {
      kind,
      c,
      S: ARMS.blade.steps[c],
      t: 0,
      in: this.lead(c),
      sw,
      more: false,
      hit: false,
      foe: null,
      E1: new Vec3(),
      E2: new Vec3(),
      f: 0,
      R: none(),
      lance: 0,
      e: 0,
      air: false,
      set: new Set(),
      ...o,
    });
  }
  /** 再按一次：接下一刀 */
  chain() {
    const A = this.act;
    if (A && (A.c < 2 || A.foe)) A.more = true;
    return !!A;
  }
  /** 斬地面的第 c 刀 */
  stroke(c: number) {
    const S = ARMS.blade.steps[c],
      w = this.R.world(this.n),
      [x, y] = this.port.axes(),
      e = new Vec3().copy(x).multiplyScalar(Math.cos(S.a)).addScaledVector(y, Math.sin(S.a));
    e.addScaledVector(w, -e.dot(w)).normalize();
    const E1 = this.R.local(e);
    this.port.swing(
      this.start('step', c, c === 2 ? 0.17 : 0.12, {
        E1,
        E2: new Vec3().crossVectors(this.n, E1).normalize(),
        f: -S.h,
      }),
    );
  }
  /** 斬敵：衝到敵人面前揮刀，連按就接著砍下一架；衝刺期間打不到你 */
  hunt(f: Foe, c: number) {
    const A = this.start('chase', c, 0.13, { foe: f });
    this.far = true;
    this.T.copy(f.w);
    this.guard(0.6);
    this.port.swing(A);
  }
  /** 長槍突刺：整台機甲跟在槍後面衝進目標。敵人會被整個穿過去；星球則是一槍刺進地殼。
      n 是空的就往前衝到 to */
  lunge(n: Aim | null, k: number, e: number, reach: boolean, to: P3) {
    const f = n?.foe || null,
      A = this.start('thrust', 0, 0.14, { S: { a: 0, h: 0, base: 0, r: 0 }, in: 0.17, foe: f, lance: k, e });
    if (n && !f && reach) {
      this.n.copy(n);
      A.E1 = new Vec3(0, 1, 0).cross(n).normalize();
      A.E2 = new Vec3().crossVectors(n, A.E1).normalize();
    } else {
      A.air = !f;
      this.far = true;
      this.T.copy(f ? f.w : to);
    }
    this.p0.copy(this.R.port.gunner.at);
    this.guard(0.55);
    this.port.swing(A);
  }
  /** 刀痕上角度 f 的位置：沿 n→E1 掃過去，同時往 E2 鼓出一點，看起來才像揮出來的 */
  at(f: number, A = this.act!) {
    return this.n
      .clone()
      .multiplyScalar(Math.cos(f))
      .addScaledVector(A.E1, Math.sin(f))
      .addScaledVector(A.E2, 0.7 * (1 - Math.cos(f)))
      .normalize();
  }
  /** 已經砍完、正在收勢 */
  get spent() {
    const A = this.act;
    return !!A && A.hit && A.t >= A.in + A.sw + 0.05;
  }
  end() {
    this.act = null;
    this.cut = 0;
    this.port.rest();
    return false;
  }
  /** 噴射或開火打斷：馬上收刀，機體快速回到鏡頭旁 */
  break() {
    this.end();
    this.fast = true;
  }
  step(dt: number): boolean {
    const A = this.act;
    if (!A) return false;
    if (!this.port.can(A.kind)) return this.end();
    A.t += dt;
    return this[A.kind === 'step' ? 'carve' : A.kind](dt, A, A.t - A.in);
  }
  private carve(_: number, A: Act, x: number) {
    const { R, n } = this,
      S = A.S;
    this.k = A.c ? 1 : Math.max(this.k, Math.pow(clamp(A.t / A.in, 0, 1), 2.2));
    this.rush = !A.c && x < -0.08 ? 1 : 0;
    this.cut = x < A.sw + 0.2 ? 1 : 0;
    if (x < 0) return true;
    if (A.f === -S.h) this.port.slash(A);
    const y = clamp(x / A.sw, 0, 1);
    if (A.f < S.h)
      for (const to = lerp(-S.h, S.h, y); A.f <= to; A.f += 0.0165) {
        const p = 1 - 0.75 * Math.pow(Math.abs(A.f) / S.h, 3),
          q = this.at(A.f);
        sum(A.R, R.cut(q, { r: S.r * p, depth: 0.95, heat: 1, jag: 0.42, dark: 2.3 }, 0.0165));
        this.port.scratch(q);
      }
    if (y >= 1 && !A.hit) {
      A.hit = true;
      A.f = S.h;
      R.port.emit('blade.land', {});
      this.port.land(A);
      R.harm(A.R, S.base * (R.port.iced(n) ? ICE : 1));
      if (!R.ok) return this.end();
      if (A.c === 2) {
        R.drill(n, 0.03, 1);
        R.pierce(n);
        if (!R.ok) return this.end();
      }
    }
    if (A.hit && A.more && x > A.sw + 0.06) this.stroke(A.c + 1);
    else if (x > A.sw + 0.36) return this.end();
    return true;
  }
  private chase(_: number, A: Act, x: number) {
    const { foes } = this.R,
      B = ARMS.blade.foe;
    if (foes.live(A.foe)) this.T.copy(A.foe.w);
    this.guard(0.12);
    this.k = A.c ? 1 : Math.max(this.k, Math.pow(clamp(A.t / A.in, 0, 1), 2));
    this.rush = x < -0.08 ? 1 : 0;
    this.cut = x < A.sw + 0.2 ? 1 : 0;
    if (x < 0) return true;
    if (!A.hit) {
      A.hit = true;
      this.port.clash(A);
      foes.boom(this.T, B.r * foes.a, B.hurt[A.c], 0, true);
    }
    if (A.more && x > A.sw + 0.03) {
      const n =
        foes.live(A.foe) && A.foe.st !== 'gone'
          ? A.foe
          : foes.targets().sort((a, b) => a.w.distanceTo(this.T) - b.w.distanceTo(this.T))[0];
      if (n) {
        this.hunt(n, (A.c + 1) % 3);
        return true;
      }
    }
    return x > A.sw + 0.24 ? this.end() : true;
  }
  private thrust(_: number, A: Act, x: number) {
    const { R, n, p0 } = this,
      { foes } = R,
      at = R.port.gunner.at,
      k = A.lance,
      L = ARMS.lance.lunge;
    if (A.foe && x < 0 && foes.live(A.foe)) this.T.copy(A.foe.w);
    this.guard(0.1);
    this.k = Math.pow(clamp(A.t / A.in, 0, 1), 1.8);
    this.rush = x < A.sw ? 1 : 0;
    // 路上碰到的全部掃到
    const hurt = (L.hurt + L.more * k) * (1 + 0.3 * Math.max(0, A.e - 1));
    foes.sweep(p0, at, L.near * foes.a, hurt, A.set, true);
    p0.copy(at);
    if (x < 0) return true;
    if (!A.hit) {
      A.hit = true;
      this.port.thrust(A);
      if (this.far) foes.boom(this.T, L.r * foes.a, L.end + L.endMore * k, A.foe ? 0.7 : 0, true);
      else {
        R.impact(n, lanceHit(0.35 + 0.65 * k, A.e));
        if (A.e > 2.999 && R.ok) rend(R, n, p => this.port.crack(p));
        if (!R.ok) return this.end();
        R.drill(n, 0.022, 0.4 + 0.5 * k);
      }
    }
    return x > A.sw + 0.2 ? this.end() : true;
  }
}

/** 長槍蓄力：分三段、共約三秒 */
export class Charge {
  on = false;
  t = 0;
  /** 第一段蓄了幾成；0–3，整數就是滿了幾段；現在滿了幾段 */
  k = 0;
  e = 0;
  lv = 0;
  /** 放開到離手之間：甩手臂，第二段以上光也跟著收縮 */
  sq: { t: number; T: number; n: Aim | null; e: number } | null = null;
  begin() {
    this.on = true;
    this.t = this.k = this.e = this.lv = 0;
  }
  stop() {
    this.on = false;
    this.sq = null;
    this.k = this.e = this.lv = 0;
  }
  /** 蓄滿之後移動變慢，才有「正在拉滿」的重量 */
  get slow() {
    return this.on ? 1 - 0.45 * sstep(1.6, 3, this.e) : 1;
  }
  get tap() {
    return this.t < ARMS.lance.tap;
  }
  add(dt: number) {
    const { tap, full } = ARMS.lance,
      t = (this.t += dt);
    this.k = sstep(tap, full, t);
    this.e = clamp((t - tap) / (full - tap), 0, 1) + clamp(t - full, 0, 1) + clamp(t - full - 1, 0, 1);
  }
  /** 剛升了一段嗎 */
  rise() {
    const lv = Math.floor(this.e + 1e-6);
    if (lv <= this.lv) return false;
    this.lv = lv;
    return true;
  }
  /** 蓄力中被打中：掉一段 */
  jolt() {
    const { tap, full } = ARMS.lance;
    if (!this.on || this.tap) return false;
    this.t = Math.max(tap, Math.min(this.t, full + 2) - 1);
    this.lv = Math.max(0, this.lv - 1);
    return true;
  }
  /** 放開。段數越高，離手前收得越久 */
  release(n: Aim | null) {
    this.on = false;
    const T = ARMS.lance.squeeze[Math.max(0, Math.floor(this.e + 1e-6) - 1)];
    return (this.sq = { t: T, T, n, e: this.e });
  }
}
/** 短刺：一道短促的穿刺，直接命中瞄準的地方 */
export class Jab extends Strike {
  step(dt: number) {
    const { R, n } = this,
      { foes } = R,
      { jab, jabR } = ARMS.lance.foe;
    if (!R.ok) return this.end('off');
    if ((this.t += dt) < 0.06) return true;
    this.w = R.spot(n);
    if (n.foe) foes.boom(this.w, jabR * foes.a, jab, 0.22, true);
    else R.impact(n, HITS.stab);
    return this.end('hit');
  }
}
/** 擲出去的長槍：貫穿敵人後插進星球，過一會兒從內部引爆，再飛回手上 */
export class Javelin extends Strike {
  /** 飛出去、插在地上、飛回來 */
  st: 'go' | 'in' | 'back' = 'go';
  P: Vec3;
  /** 上一幀的位置 */
  L: Vec3;
  /** 這一段做到幾成、插在哪（星球座標） */
  x = 0;
  hit: Vec3 | null = null;
  /** 從哪裡開始飛回來 */
  W = new Vec3();
  /** 飛出去的比例：0 是手上的大小，1 是目標那裡的大小 */
  grow = 0;
  /** 這次出手滿了幾段 */
  readonly lv: number;
  private A: Vec3;
  private set = new Set<unknown>();
  private hurt: number;
  private Q: Vec3 | null = null;
  private free: boolean;
  private d = new Vec3();
  private s = 0;
  private b!: Bore;
  /** n 是空的就沿 way（戰場座標）一直飛 */
  constructor(
    R: Range,
    n: Aim | null,
    way: P3 | null,
    readonly k: number,
    readonly e: number,
    private show: {
      land(o: Javelin, w: Vec3): void;
      burst(o: Javelin, w: Vec3): void;
      crack(p: Vec3): void;
      /** 沒打到東西：飛到遠處在空中引爆 */
      air?(w: Vec3): void;
      /** 穿過第 i 個敵人（從 1 算起） */
      pierce?(w: Vec3, i: number): void;
    },
  ) {
    super(R, n || new Vec3());
    const L = ARMS.lance.foe;
    this.lv = Math.floor(e + 1e-6);
    this.A = new Vec3().copy(R.port.gunner.hand()); // 從手上離開，不是從槍尖
    this.P = this.A.clone();
    this.L = this.A.clone();
    this.hurt = (L.hurt + L.more * k) * (1 + 0.3 * (e > 1 ? e - 1 : 0));
    this.free = !n || !!n.foe?.D.mark;
    if (n && !n.foe) return;
    this.Q = R.into(this.A);
    if (n) this.d = R.into(R.spot(n)).sub(this.Q).normalize();
    else this.d.copy(way!);
  }
  private sweep() {
    const { set, R } = this,
      n = set.size;
    R.foes.sweep(this.L, this.P, ARMS.lance.foe.near * R.foes.a, this.hurt, set, true);
    if (set.size > n) this.show.pierce?.(this.P, set.size);
  }
  private land(w: Vec3) {
    const n = (this.hit = this.R.local(w).normalize());
    this.st = 'in';
    this.t = this.x = 0;
    this.show.land(this, w);
    this.R.impact(n, HITS.stab);
    this.b = this.R.port.bore(n, 0.012 * this.R.fine);
  }
  private back(w: P3) {
    this.st = 'back';
    this.t = this.x = 0;
    this.W.copy(w);
  }
  /** size：槍插在地上的大小，決定飛回來時先彈多高 */
  step(dt: number, size = 0) {
    const { R, P, L } = this,
      T = ARMS.lance;
    if (!R.free) return this.end('off');
    this.t += dt;
    if (this.st === 'go') {
      this.fly(dt);
      return true;
    }
    if (this.st === 'in') {
      const x = (this.x = Math.min(1, this.t / T.stick)),
        w = (this.w = R.world(this.hit!));
      this.b.h = 1;
      this.b.d = Math.max(this.b.d, lerp(0.05, 0.42, x));
      if (x < 1) return true;
      // 從內部引爆
      R.impact(this.hit!, lanceHit(this.k, this.e));
      if (this.lv > 2 && R.ok) rend(R, this.hit!, this.show.crack);
      this.show.burst(this, w);
      if (!R.ok) return this.end('off');
      this.b.r = Math.max(this.b.r, 0.024 * R.port.size * R.fine);
      this.b.d = Math.max(this.b.d, 0.5 + 0.35 * this.k);
      this.back(w.clone().multiplyScalar(1.02));
    }
    // 飛回手上：先往外彈起，再轉著回來
    const x = (this.x = Math.min(1, this.t / T.back)),
      B = R.port.gunner.hand();
    L.copy(P);
    bez(P, this.W, arc(this.W, B, this.hit ? 0.3 * size : 0), B, x * x * (3 - 2 * x));
    return x < 1 ? true : this.end('hit');
  }
  private fly(dt: number) {
    const { R, n, P, L, A, Q, d, set } = this,
      { foes } = R,
      T = ARMS.lance,
      F = n.foe,
      far = F?.D.moon;
    L.copy(P);
    if (!Q) {
      const x = (this.x = this.grow = Math.min(1, this.t / T.fly)),
        w = (this.w = R.world(n));
      bez(P, A, arc(A, w), w, x * (0.45 + 0.55 * x)); // 離手時就有速度
      this.sweep();
      if (x >= 1) this.land(w);
      return;
    }
    // 對敵人：先追著目標，穿過去之後沿直線繼續飛，碰到地面就插進去
    this.grow = Math.min(1, this.t * 4);
    this.s += dt * (3 + 34 * this.t);
    if (F && foes.live(F) && !set.has(F)) d.copy(R.into(F.w).sub(Q)).normalize();
    P.copy(R.out(Q.clone().addScaledVector(d, this.s)));
    this.sweep();
    if (P.lengthSq() < 1 && R.port.planet && !far) this.land(P.clone());
    else if (this.free && this.lv > 0 && this.s > T.air && !(F?.rock && foes.live(F) && !set.has(F))) {
      // 太空裡沒有地面可以插：第一段以上在遠處炸開，槍再自己飛回來
      foes.boom(P, (0.7 + 0.35 * this.lv) * foes.a, this.hurt, 0.8 + 0.3 * this.lv, true);
      this.show.air?.(P);
      this.back(P);
    } else if (this.s > (far ? 40 : F?.D.mark ? 16 : 9) || (far && set.has(F))) this.back(P);
  }
}
