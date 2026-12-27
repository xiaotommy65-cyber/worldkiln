/* ───────────── 1、9–12 號武器：雷射、機砲、震盪樁、導流錨、獵機群 ───────────── */
import { ARMS } from '../data/arms';
import { HITS } from '../data/hits';
import type { Foe } from './foes';
import { point } from './mark';
import { clamp, lerp, PI, rnd, sstep, TAU, type P3 } from './math';
import { none, Strike, sum, type Aim, type Bore, type Range } from './range';
import { arc, bez, rv, tangent, Vec3 } from './vec';

/* 1 軌道雷射：拖曳燒出溝槽，沿途埋下稍後才炸開的噴發點；停在同一點會聚焦，鑽穿地核 */
export class Laser {
  /** 停在同一點多久、鑽的是哪一點、貫穿孔 */
  drill = 0;
  core: Vec3 | null = null;
  bore: Bore | null = null;
  /** 上一幀打在哪（星球座標）、停留多久 */
  last: Vec3 | null = null;
  held = 0;
  /** 聚焦到幾成 */
  foc = 0;
  /** 拖曳了多遠、離上一次埋下噴發點多久 */
  private ran = 0;
  private vt = 0;
  constructor(
    readonly R: Range,
    private vein: (n: Vec3) => void,
  ) {}
  /** 重新開火 */
  begin() {
    this.last = null;
    this.held = 0;
  }
  /** 放開 */
  stop() {
    this.drill = 0;
    this.core = this.bore = this.last = null;
  }
  /** 照到敵人：正在鑽的洞先停著，敵人閃開後接著鑽 */
  burn(dt: number, o: Foe) {
    this.last = null;
    if (dt > 0) this.R.foes.hurt(o, dt * ARMS.laser.foe.burn);
  }
  /** 準心還在原地嗎。still 由外面看螢幕位置決定，T 是打穿要多久。回傳真正打到的點（渲染座標） */
  aim(dt: number, hit: Vec3, still: boolean, T: number) {
    if (dt <= 0) return hit;
    const { R } = this,
      w = this.core && R.world(this.core);
    // 飛行時機體在前進，鑽點離開準心就放開，改成一路犁出溝槽
    if (w && still && w.dot(R.port.eye) > 1.02 && (!R.port.flying || w.distanceTo(hit) < 0.07)) this.drill += dt;
    else {
      this.core = R.local(hit);
      this.drill = 0;
      this.bore = null;
    }
    this.foc = sstep(0.25, T * 0.85, this.drill);
    return this.drill > 0.25 ? R.world(this.core!) : hit;
  }
  /** tough：星球多耐鑽；rate：手感倍率 */
  need(tough: number, rate: number) {
    return (ARMS.laser.drill * Math.sqrt(tough)) / rate;
  }
  /** 燒 dt 秒。回傳 true 表示這一幀剛好打穿 */
  fire(dt: number, hit: Vec3, T: number) {
    const { R } = this,
      A = ARMS.laser,
      n = R.local(hit),
      base = { r: A.r, depth: 0.15, heat: 1, jag: 0.42, dark: 2.1 },
      h = none(),
      from = this.last,
      ang = from ? from.angleTo(n) : 0;
    if (from && ang > 0.004) {
      const c = Math.min(90, Math.ceil(ang / A.step));
      for (let i = 1; i <= c; i++)
        sum(
          h,
          R.cut(
            from
              .clone()
              .lerp(n, i / c)
              .normalize(),
            base,
            A.step,
          ),
        );
      this.held = Math.max(0, this.held - dt * 2);
      this.ran += ang;
      if (this.ran > A.vein.every && this.vt <= 0) {
        this.ran = 0;
        this.vt = A.vein.gap;
        this.vein(n);
      }
    } else {
      this.held += dt;
      sum(h, R.cut(n, { ...base, r: A.r + Math.min(0.03, this.held * 0.014), depth: dt * 1.5 }));
    }
    this.vt -= dt;
    this.last = n;
    const thru = !!this.bore && this.bore.d >= 1;
    R.harm(h, dt * (thru ? 3.2 : 0.4 + 1.7 * this.foc));
    if (this.drill <= 0.5) return false;
    const b = (this.bore ||= R.port.bore(n, A.bore)),
      k = R.port.size * R.fine;
    b.h = 1;
    if (thru || b.d >= 1) {
      b.r = Math.min(A.wide * k, b.r + dt * 0.007);
      return false;
    }
    b.r = Math.max(b.r, lerp(0.013, 0.027, this.foc) * k);
    b.d = Math.max(b.d, Math.min(1, Math.pow(clamp((this.drill - 0.5) / (T - 0.5), 0, 1), 1.3)));
    if (b.d < 1) return false;
    R.pierce(n);
    return true;
  }
}
/** 雷射拖過的地方：溝槽先發亮，不到一秒後炸開 */
export class Vein extends Strike {
  step(dt: number) {
    if (!this.R.free) return this.end('off');
    if ((this.t += dt) < ARMS.laser.vein.delay) return true;
    this.R.impact(this.n, HITS.vein);
    return this.end('hit');
  }
}

/* 曳光彈：機砲與獵機共用。飛得很快，但不是瞬間命中 */
export interface Tracer {
  /** 起點、落點（星球座標）或敵人、粗細 */
  A: Vec3;
  n: Vec3 | null;
  f: Foe | null;
  size: number;
  /** 命中時的規則 */
  hit(w: Vec3, o: Tracer): void;
  /** 命中時的演出 */
  show?(w: Vec3, o: Tracer): void;
  /** 飛了多久、總共要飛多久、飛了幾成 */
  t: number;
  D: number;
  x: number;
  /** 命中的那一刻，目標還在 */
  live: boolean;
  /** 目標現在的位置、彈頭的位置 */
  w: Vec3;
  p: Vec3;
  /** 哪一把武器打的 */
  arm: string;
  /** 打石頭或空中的一點時，偏掉多少 */
  off?: Vec3;
}
export class Tracers {
  static MAX = 90;
  list: Tracer[] = [];
  private home: unknown;
  constructor(readonly R: Range) {}
  add(o: Pick<Tracer, 'A' | 'n' | 'f' | 'size' | 'hit' | 'show' | 'off'>) {
    if (this.list.length >= Tracers.MAX) return;
    this.home = this.R.port.home;
    const w = o.f ? o.f.w.clone() : this.R.world(o.n!);
    this.list.push({
      ...o,
      arm: this.R.arm,
      t: 0,
      x: 0,
      live: true,
      w,
      p: o.A.clone(),
      D: 0.09 + 0.055 * Math.min(2.6, o.A.distanceTo(w)),
    });
  }
  /** 回傳 false 表示沒有東西在飛了 */
  step(dt: number) {
    const { R, list: L } = this;
    if (this.home !== R.port.home) L.length = 0;
    for (let i = L.length - 1; i >= 0 && R.free; i--) {
      const o = L[i];
      o.t += dt;
      if (o.f) {
        if (o.off) o.w.sub(o.off);
        R.foes.chase(o, o.w);
        if (o.off) o.w.add(o.off);
      } else o.w.copy(R.world(o.n!));
      o.x = Math.min(1, o.t / o.D);
      if (o.x < 1) {
        o.p.copy(o.A).lerp(o.w, o.x);
        continue;
      }
      L[i] = L[L.length - 1];
      L.pop();
      o.live = !o.f || R.foes.live(o.f);
      R.by(o.arm, () => o.hit(o.w, o));
      o.show?.(o.w, o);
    }
    if (!R.free) L.length = 0;
    return L.length > 0;
  }
}
const strike = (R: Range, hurt: number) => (_: Vec3, o: Tracer) => R.foes.hurt(o.f!, hurt);

/* 9 旋管機砲：按住掃射。轉速越高打得越準，每六發夾一發熾熱彈 */
export class Gatling {
  n = 0;
  idle = 9;
  spin = 0;
  constructor(readonly T: Tracers) {}
  /** 正在開火 */
  get on() {
    return this.idle < 0.16 && this.T.R.free;
  }
  /** 回傳 false 表示已經停轉 */
  step(dt: number) {
    this.idle += dt;
    this.spin = clamp(this.spin + (this.on ? dt * 0.9 : -dt * 1.6), 0, 1);
    if ((this.on || this.spin > 0) && this.T.R.free) return true;
    this.spin = 0;
    return false;
  }
  /** right：機體右方；左右兩管輪流。回傳這一發的起點、大不大顆 */
  fire(n: Aim, F: Foe | null, right: P3, show: (big: boolean) => (w: Vec3, o: Tracer) => void) {
    const { R } = this.T,
      G = ARMS.gatling,
      A = new Vec3().copy(R.port.gunner.bow()),
      w = F ? F.w.clone() : R.world(n),
      L = A.distanceTo(w),
      big = ++this.n % G.big === 0,
      k = big ? G.hot : G.round;
    this.idle = 0;
    A.addScaledVector(right, (this.n % 2 ? 1 : -1) * 0.007 * R.port.gunner.rs);
    this.T.add({
      A,
      f: F,
      n: F ? null : R.local(w.add(rv(L * G.spread * (1.35 - this.spin))).normalize()),
      off: F?.D.mark ? rv(Math.min(L * G.spread * (1.35 - this.spin), F.rock ? 0.6 * F.rock.R : 9)) : undefined,
      size: big ? 1.7 : 1,
      hit: F
        ? strike(R, big ? G.foe.hot : G.foe.round)
        : (w, o) => {
            const { r, base, ...rest } = k;
            R.nick(o.n!, r, base, rest);
            R.foes.blast(w, HITS.round);
          },
      show: show(big),
    });
    return { A, big };
  }
}

/* 10 地殼震盪樁：釘進地殼，錘三下。每一下都讓裂縫往外竄、分岔，最後從中心開始沿線一路噴發 */
interface Crack {
  /** 位置與方向；ax 是大致沿哪個大圓前進 */
  p: Vec3;
  d: Vec3;
  ax: Vec3;
  /** 還能走多遠、走了多遠、彎的程度、離上一個噴發點多遠 */
  L: number;
  s: number;
  c: number;
  k: number;
  on: boolean;
}
export interface Vent {
  n: Vec3;
  s: number;
  x: number;
}
export class Quake extends Strike {
  /** 飛行中：裂縫往前方竄，噴發才會發生在眼前 */
  readonly run: boolean;
  readonly time: number;
  readonly beatT: number;
  readonly long: number;
  P = new Vec3();
  /** 飛行做到幾成、落地後幾秒、錘了幾下 */
  x = 0;
  T = -1;
  beat = -1;
  cracks: Crack[] = [];
  vents: Vent[] = [];
  /** 開始噴發了，噴到第幾個 */
  k = 0;
  private A: Vec3;
  private eye: Vec3;
  private om = 0;
  private grow = 0;
  private acc = 0;
  constructor(
    R: Range,
    n: Aim,
    private show: {
      beat(b: number, w: Vec3): void;
      erupt(w: Vec3): void;
      vent(o: Vent, w: Vec3, k: number): void;
    },
  ) {
    super(R, n);
    const Q = ARMS.quake,
      run = (this.run = R.port.flying),
      i = run ? 1 : 0;
    this.time = Q.time[i];
    this.beatT = Q.beat[i];
    this.long = Q.long[i];
    this.A = new Vec3().copy(R.port.gunner.bow());
    this.eye = new Vec3().copy(R.port.eye);
    const N = new Vec3().copy(n),
      e1 = tangent(n);
    if (run) {
      const f = new Vec3(0, 0, -1).applyQuaternion(R.port.look);
      f.addScaledVector(n, -f.dot(n));
      if (f.lengthSq() > 1e-3) e1.copy(f).normalize();
    }
    const e2 = new Vec3().crossVectors(n, e1),
      a0 = rnd(0, TAU);
    for (let i = 0; i < 6; i++) {
      const a = run ? (i - 2.5) * 0.17 + rnd(-0.06, 0.06) : a0 + ((i + rnd(-0.25, 0.25)) / 6) * TAU,
        d = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
      this.cracks.push({
        p: N.clone(),
        d,
        ax: new Vec3().crossVectors(n, d).normalize(),
        L: rnd(0.34, 0.62),
        s: 0,
        c: rnd(-0.05, 0.05),
        k: 0,
        on: true,
      });
    }
  }
  /** 樁看起來多大：離鏡頭越近越小 */
  get size() {
    return 0.15 * this.R.near * clamp(this.w.distanceTo(this.R.port.eye) / 1.5, 0.06, 1);
  }
  private crawl(b: Crack, h: ReturnType<typeof none>) {
    const { run, R, cracks, vents } = this,
      Q = ARMS.quake,
      i = run ? 1 : 0,
      a = clamp((b.c += rnd(-0.09, 0.09) * (run ? 0.3 : 1)), -0.22, 0.22) + rnd(-0.42, 0.42) * (run ? 0.55 : 1),
      q = new Vec3().crossVectors(b.p, b.d);
    b.c = clamp(b.c, -0.22, 0.22);
    b.d
      .multiplyScalar(Math.cos(a))
      .addScaledVector(q, Math.sin(a))
      .addScaledVector(q.crossVectors(b.ax, b.p), run ? 0.22 : 0.05);
    b.p.addScaledVector(b.d, Q.step).normalize();
    b.d.addScaledVector(b.p, -b.d.dot(b.p)).normalize();
    b.s += Q.step;
    b.L -= Q.step;
    const x = clamp(b.L / 0.4, 0, 1);
    sum(h, R.cut(b.p, { r: lerp(0.0062, 0.0094, x), depth: 0.55, heat: 1, jag: 0.35, dark: 1.7 }, Q.step));
    if ((b.k += Q.step) > Q.gap[i] && vents.length < Q.vents[i]) {
      b.k = 0;
      vents.push({ n: b.p.clone(), s: b.s, x });
    }
    if (cracks.length < Q.cracks[i] && b.L > 0.08 && Math.random() < Q.fork) {
      const s = (Math.random() < 0.5 ? -1 : 1) * rnd(0.5, 1),
        d = b.d.clone().multiplyScalar(Math.cos(s)).addScaledVector(q.crossVectors(b.p, b.d), Math.sin(s));
      cracks.push({
        p: b.p.clone(),
        d,
        ax: run ? b.ax : new Vec3().crossVectors(b.p, d).normalize(),
        L: b.L * rnd(0.5, 0.85),
        s: b.s,
        c: 0,
        k: 0,
        on: true,
      });
    }
    if (b.L <= 0) b.on = false;
  }
  step(dt: number) {
    const { R, n, run, cracks, vents } = this,
      Q = ARMS.quake,
      eye = R.port.eye;
    if (!R.free) return this.end('off');
    this.t += dt;
    const w = (this.w = R.world(n));
    if (run && dt > 0) {
      // 玩家掠過地面的速度
      this.om += (Math.min(3, this.eye.distanceTo(eye) / dt) - this.om) * 0.3;
      this.eye.copy(eye);
    }
    if (this.t < this.time) {
      const x = (this.x = this.t / this.time);
      bez(this.P, this.A, arc(this.A, w, 0.35), w.clone().multiplyScalar(1.02), x * x * (1.4 - 0.4 * x));
      return true;
    }
    const T = (this.T = this.t - this.time),
      b = Math.min(3, Math.floor(T / this.beatT));
    if (b > this.beat) {
      this.beat = b;
      if (run && !b) for (const o of cracks) o.L = (0.45 + this.om * 2) * rnd(0.75, 1.25);
      if (b < 3) {
        this.grow = 1;
        this.show.beat(b, w);
        R.harm(R.cut(n, { r: 0.028 + 0.008 * b, depth: 0.6, heat: 1, jag: 0.5, dark: 2 }), Q.base);
        if (!R.free) return true;
      }
    }
    // 裂縫：剛錘完竄得最快，之後慢慢爬
    this.grow *= Math.exp(-dt * 2.6);
    this.acc += dt * (run ? 90 + this.om * 250 : 23 + 74 * this.grow);
    if (T < this.long) {
      if (this.acc < 1) return true;
      const h = none();
      let m = 0;
      for (; this.acc >= 1; this.acc--)
        for (let i = cracks.length - 1; i >= 0; i--) if (cracks[i].on && m++ < 70) this.crawl(cracks[i], h);
      R.harm(h, dt * 0.5);
      return true;
    }
    // 連鎖噴發：從中心往外，越遠越晚
    if (!this.k) {
      this.k = 1;
      vents.sort((a, b) => a.s - b.s);
      if (run) {
        const s0 = this.om * (this.time + this.long) - 0.05;
        while (vents.length > 8 && vents[0].s < s0) vents.shift();
        for (const o of vents) o.s -= s0;
      }
      R.impact(run && vents[0] ? vents[0].n : n, run ? HITS.sting : HITS.quake);
      this.show.erupt(w);
      if (!R.free) return this.end('hit');
    }
    while (this.k <= vents.length && vents[this.k - 1].s < (T - this.long) * (run ? 0.75 + this.om : 0.42)) {
      const o = vents[this.k - 1],
        c = R.world(o.n);
      R.harm(
        R.cut(o.n, {
          r: lerp(0.018, 0.036, o.x) * rnd(0.8, 1.2),
          depth: 0.75,
          heat: 1,
          jag: 0.6,
          dark: 1.9,
          rays: 7,
          rayLen: 0.9,
        }),
        Q.vent,
      );
      R.foes.blast(c, HITS.vent);
      this.show.vent(o, c, this.k++);
      if (!R.free) return this.end('hit');
    }
    return this.k > vents.length ? this.end('hit') : true;
  }
}
/** 震盪樁打敵人：在敵群裡張開，連送三波震盪，被掃到的會失去平衡 */
export class Shock extends Strike {
  P = new Vec3();
  x = 0;
  /** 送了幾波 */
  b = 0;
  private A: Vec3;
  constructor(
    R: Range,
    n: Aim,
    private wave: (w: Vec3, b: number) => void,
  ) {
    super(R, n);
    this.A = new Vec3().copy(R.port.gunner.bow());
  }
  get from() {
    return this.A;
  }
  step(dt: number) {
    const { foes } = this.R,
      T = ARMS.quake.foe,
      t = (this.t += dt);
    if (!this.R.free) return this.end('off');
    const w = (this.w = this.R.spot(this.n)),
      x = (this.x = Math.min(1, t / T.time));
    this.P.copy(this.A).lerp(w, x * x);
    while (this.b < 3 && t > T.time + this.b * T.beat) {
      this.b++;
      const r = (T.r + T.grow * this.b) * foes.a;
      this.wave(w, this.b);
      for (const o of foes.list) if (o.w.distanceTo(w) < r) o.stag = Math.max(o.stag, T.stag);
      foes.boom(w, r, T.hurt, this.b === 3 ? 1.1 : 0.35);
    }
    return t > T.time + 0.62 ? this.end('hit') : true;
  }
}

/* 11 日冕導流錨：從恆星扯下一股電漿，拖著重量慢慢甩過地表；沒人管它時自己蛇行 */
export class Flare extends Strike {
  /** 落點（星球座標）；w 是它的渲染座標 */
  c: Vec3;
  readonly swing: number;
  /** 電漿到達了、正在掃 */
  go = false;
  /** 這一幀剛碰到 */
  first = false;
  private f: { f?: Foe | null };
  private dir: Vec3;
  private go2: Vec3;
  private pr: Vec3;
  private hit = false;
  constructor(R: Range, n: Aim) {
    super(R, n);
    this.swing = n.foe ? ARMS.flare.foe.time : ARMS.flare.time;
    this.f = { f: n.foe };
    this.c = new Vec3().copy(n);
    this.pr = this.c.clone();
    this.dir = tangent(n);
    this.go2 = this.dir.clone();
    this.w = n.foe ? n.foe.w.clone() : R.world(n);
  }
  /** 準心移到 h 就甩過去；h 是空的就沿原方向蛇行 */
  private drag(dt: number, h: P3 | null) {
    const { c, go2, R, n } = this,
      v = this.t - ARMS.flare.rise,
      q = new Vec3();
    if (!h) {
      q.crossVectors(c, go2);
      go2
        .addScaledVector(q, Math.sin(v * 5.2) * dt * 3.6)
        .addScaledVector(c, -go2.dot(c))
        .normalize();
      c.addScaledVector(go2, 0.36 * dt).normalize();
      go2.addScaledVector(c, -go2.dot(c)).normalize();
      return;
    }
    // 在準心周圍畫不規則的 8 字
    const fly = R.port.flying,
      m = Math.min(1, (new Vec3().copy(R.port.eye).length() - 1) * 1.1),
      g = R.local(h)
        .addScaledVector(this.dir, 0.17 * m * Math.sin(v * 2.9))
        .addScaledVector(q.crossVectors(n, this.dir), 0.12 * m * Math.sin(v * 4.7))
        .normalize(),
      a = g.angleTo(c);
    if (a <= 1e-4) return;
    q.copy(g).addScaledVector(c, -g.dot(c)).normalize();
    c.addScaledVector(q, Math.min(a * (fly ? 10 : 4.5), fly ? 3 : 1.15) * dt).normalize();
  }
  /** aim：現在準心指著哪（渲染座標） */
  step(dt: number, aim?: () => P3 | null) {
    const { R, c, pr } = this,
      { foes } = R,
      T = ARMS.flare,
      F = this.n.foe,
      t = (this.t += dt);
    this.first = false;
    if (!R.free) return this.end('off');
    if (t > T.rise + this.swing + T.out) return this.end('hit');
    this.go = t >= T.rise && t < T.rise + this.swing;
    if (F) foes.chase(this.f, this.w);
    else {
      if (this.go) this.drag(dt, aim?.() || null);
      this.w.copy(R.world(c));
    }
    if (!this.go) return true;
    const w = this.w;
    if (!this.hit) {
      this.hit = this.first = true;
      pr.copy(c);
      if (F) foes.boom(w, T.foe.r * foes.a, T.foe.hurt, 0.9);
      else R.impact(c, HITS.lash);
      if (!F && !R.free) return true;
    }
    if (F) {
      const f = this.f.f;
      if (f?.D.mark) foes.hurt(f, dt * T.foe.burn);
      for (const e of foes.all)
        if (e === f) {
          if (!e.D.mark) foes.hurt(e, dt * T.foe.burn);
        } else if (e.w.distanceTo(w) < T.foe.near * foes.a) foes.hurt(e, dt * T.foe.side);
      return true;
    }
    const h = none(),
      N = Math.min(6, Math.ceil(pr.angleTo(c) / 0.017));
    for (let i = 1; i <= N; i++)
      sum(
        h,
        R.cut(
          pr
            .clone()
            .lerp(c, i / N)
            .normalize(),
          { r: T.r, depth: 0.3, heat: 1, jag: 0.62, dark: 2, rays: 5, rayLen: 0.5 },
          0.017,
        ),
      );
    pr.copy(c);
    R.harm(h, dt * T.burn);
    if (R.port.iced(c)) {
      R.port.emit('planet.iced', {});
      R.harm(none(), dt * T.ice);
    }
    if (R.free && foes.list.length) foes.boom(w, 0.22 * Math.max(0.3, this.near), dt * T.foe.low, 0);
    return true;
  }
  /** 正在燒哪一架 */
  get prey() {
    return this.f.f;
  }
  /** 離鏡頭多近：低空時火光與模型都要跟著縮小 */
  get near() {
    return nearK(this.R, this.w);
  }
}
export const nearK = (R: Range, w: P3, a = 0.12, b = 1.2) =>
  Math.max(0.1, R.fine * lerp(0.17, 1, sstep(a * R.fine, b * R.fine, new Vec3().copy(R.port.eye).distanceTo(w))));

/* 12 自律獵機群：平時在落點上空盤旋、輪流俯衝掃射；有敵人就全部撲過去。十秒後最後一次俯衝直接撞上去 */
export interface Drone {
  i: number;
  side: number;
  /** 出擊幾秒（負的還沒離艦）、離艦了、最後一衝做到幾成 */
  t: number;
  go: boolean;
  x: number;
  p1: Vec3 | null;
  /** 位置、速度、朝向；tv 是目標的速度，阻力以它為準才咬得住 */
  p: Vec3;
  v: Vec3;
  fw: Vec3;
  tv: Vec3;
  /** 現在咬著誰、上一幀咬著誰與它的位置 */
  f: Foe | null;
  of: Foe | null;
  fp: Vec3;
  /** 掃射的落點與還要打多久、俯衝做到幾成 */
  n: Vec3 | null;
  nt: number;
  dv: number;
  /** 盤旋的相位與轉速、下一發的倒數、打了幾發、槍口火光 */
  ph: number;
  w: number;
  cd: number;
  sh: number;
  fl: number;
}
export class Hive {
  list: Drone[] = [];
  site = new Vec3(0, 1, 0);
  private eye = new Vec3();
  private ev = new Vec3();
  private seen = false;
  private home: unknown;
  /** 太空裡沒有東西打時，整隊護在玩家前方的這一點 */
  private post: Foe | null = null;
  constructor(
    readonly T: Tracers,
    private show: {
      leave(o: Drone): void;
      dive(o: Drone): void;
      shot(o: Drone): void;
      crash(o: Drone, w: Vec3): void;
      hit: Tracer['hit'];
      hitFoe: Tracer['hit'];
    },
  ) {}
  launch(n: Aim) {
    const { R } = this.T,
      D = ARMS.drones,
      L = this.list;
    if (this.home !== R.port.home) L.length = 0;
    this.home = R.port.home;
    this.post = R.planet
      ? null
      : point(o => o.set(0, 0.12, -1.9).multiplyScalar(R.foes.a).applyQuaternion(R.port.look).add(R.port.eye));
    this.site.copy(n.foe ? R.local(n.foe.w) : n);
    // 同時最多兩隊；再放就把舊的補滿時間
    const add = Math.min(D.team, D.max - L.length);
    for (let i = 0; i < add; i++)
      L.push({
        i,
        side: i % 2 ? 1 : -1,
        t: -i * 0.09,
        go: false,
        x: 0,
        p1: null,
        p: new Vec3(),
        v: new Vec3(),
        fw: new Vec3(0, 0, -1),
        tv: new Vec3(),
        f: null,
        of: null,
        fp: new Vec3(),
        n: null,
        nt: 0,
        dv: 0,
        ph: (i / 6) * TAU,
        w: rnd(1.7, 2.3) * (i % 2 ? 1 : -1),
        cd: rnd(0, 0.5),
        sh: 0,
        fl: 0,
      });
    if (add < D.team) for (const o of L) if (o.t > 1 && !o.p1) o.t = 1;
  }
  private end() {
    this.seen = false;
    this.list.length = 0;
    return false;
  }
  /** 咬誰：最近的優先，稍微偏好原本那架；一半的獵機偏好玩家鎖定的 */
  private pick(o: Drone) {
    const { foes } = this.T.R;
    let b: Foe | null = null,
      m = 1e9;
    // 石頭要在玩家附近才去打，不然會越追越遠
    const { all } = foes;
    for (const f of all) {
      if (f.rock && (f.rock.R < 0.1 || foes.near(f, this.eye) > 7 * foes.a)) continue;
      if (f.st === 'gone' || (f.D.moon && f !== foes.lock)) continue;
      const d = foes.near(f, o.p) + (f === o.f ? -0.4 : 0) * foes.a + (o.i % 2 && f === foes.lock ? -0.6 * foes.a : 0);
      if (d < m) {
        m = d;
        b = f;
      }
    }
    return b || this.post;
  }
  /** 掃射落點：三個候選裡挑傷痕最少的 */
  private patch(Z: number) {
    const { R } = this.T;
    let b!: Vec3,
      m = 1e9;
    for (let k = 0; k < 3; k++) {
      const n = this.site
          .clone()
          .addScaledVector(tangent(this.site), rnd(0.02, 0.3) * Z)
          .normalize(),
        s = R.port.scar(n);
      if (s < m) {
        m = s;
        b = n;
      }
    }
    return b;
  }
  /** 遠近的比例：低空時整隊縮小 */
  get scale() {
    if (!this.T.R.planet) return clamp(this.T.R.foes.a, 0.17, 1);
    return clamp((new Vec3().copy(this.T.R.port.eye).length() - 1) * 0.95, 0.17, 1);
  }
  step(dt: number) {
    const { R } = this.T,
      L = this.list,
      D = ARMS.drones;
    if (!R.free || this.home !== R.port.home || !L.length) return this.end();
    const C = new Vec3().copy(R.port.eye),
      alt = R.planet ? C.length() - 1 : 1,
      Z = this.scale,
      a = R.foes.a,
      fly = R.port.flying;
    // 飛行中隊形跟著玩家走：盤旋中心永遠在前方不遠處，阻力也以玩家的速度為準
    if (dt > 0 && this.seen) {
      this.ev.subVectors(C, this.eye).divideScalar(dt);
      if (this.ev.length() > 6) this.ev.set(0, 0, 0);
    }
    this.eye.copy(C);
    this.seen = true;
    if (fly) {
      const f = new Vec3(0, 0, -1).applyQuaternion(R.port.look);
      this.site.copy(
        R.local(
          C.clone()
            .addScaledVector(f, 1.15 * Z)
            .normalize(),
        ),
      );
    }
    const c = R.world(this.site),
      E1 = new Vec3(0, 1, 0).cross(c);
    if (E1.lengthSq() < 0.01) E1.set(1, 0, 0).cross(c);
    E1.normalize();
    const E2 = new Vec3().crossVectors(c, E1);
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i];
      o.t += dt;
      if (o.t < 0) continue;
      if (!o.go) this.leave(o);
      const f = (o.f = this.pick(o)),
        die = o.t > D.life + o.i * 0.16;
      if (f) {
        if (f === o.of && dt > 0) o.tv.subVectors(f.w, o.fp).divideScalar(dt);
        o.fp.copy(f.w);
      } else if (fly) o.tv.copy(this.ev);
      else o.tv.multiplyScalar(Math.exp(-dt * 4));
      o.of = f;
      let T = f?.w.clone();
      if (!T) {
        if (!o.n || o.nt <= 0) {
          o.n = this.patch(Z);
          o.nt = rnd(1.1, 1.9) * (fly ? 0.45 : 1);
        }
        o.nt -= dt;
        T = R.world(o.n);
      }
      if (die) {
        if (this.crash(dt, o, T, c, Z)) {
          L[i] = L[L.length - 1];
          L.pop();
          if (f) R.foes.boom(T, D.foe.r * a, D.foe.hurt, 0.7);
          else R.impact(o.n!, HITS.sting);
          this.show.crash(o, T);
          if (!R.free) return this.end();
          continue;
        }
      } else {
        const l = this.move(dt, o, f, T, c, E1, E2, Z, alt, C);
        o.cd -= dt;
        if (o.cd <= 0 && o.t > 0.7 && f !== this.post && l < (f ? 1.2 * a : 0.9 * Z)) this.shoot(o, f, Z);
      }
      // 朝向：看著目標，轉彎時往內側傾
      const y = T.clone().sub(o.p).normalize(),
        sp = o.v.length(),
        z = o.v
          .clone()
          .multiplyScalar(sp > 1e-4 ? 1 / sp : 0)
          .lerp(y, die ? 1 : o.fl > 0.05 ? 0.8 : 0.35)
          .normalize();
      if (z.lengthSq() < 0.5) z.copy(y);
      o.fl = Math.max(0, o.fl - dt * 2.5);
      o.fw.lerp(z, 1 - Math.exp(-dt * 11)).normalize();
    }
    return true;
  }
  private leave(o: Drone) {
    const G = this.T.R.port.gunner;
    o.go = true;
    o.p.copy(G.pod(o.side, (o.i % 3) - 1));
    o.v
      .set(o.side * rnd(1.1, 1.6), rnd(0.3, 0.9), -rnd(0.5, 1.2))
      .applyQuaternion(G.q)
      .multiplyScalar(G.rs * 1.3);
    this.show.leave(o);
  }
  /** 最後一衝。回傳 true 表示撞上了 */
  private crash(dt: number, o: Drone, T: Vec3, c: Vec3, Z: number) {
    o.x += dt / 0.62;
    if (!o.p1) {
      o.p1 = o.p.clone();
      this.show.dive(o);
    }
    const x = Math.min(1, o.x),
      l = o.p.clone();
    o.p.copy(o.p1).lerp(T, x * x);
    if (!o.f) o.p.addScaledVector(c, Math.sin(x * PI) * 0.06 * Z);
    if (dt > 0) o.v.subVectors(o.p, l).divideScalar(dt);
    return x >= 1;
  }
  /** 盤旋與俯衝。回傳離該在的位置多遠 */
  private move(
    dt: number,
    o: Drone,
    f: Foe | null,
    T: Vec3,
    c: Vec3,
    E1: Vec3,
    E2: Vec3,
    Z: number,
    alt: number,
    C: Vec3,
  ) {
    const { foes, port } = this.T.R,
      ang = o.ph + o.t * o.w,
      P = new Vec3(),
      y = new Vec3();
    if (f) {
      const r = (f === this.post ? 0.62 : f.D.big ? 0.36 : 0.3) * foes.a + (f.rock ? 1.1 * f.rock.R : 0);
      P.copy(f.w)
        .addScaledVector(y.set(1, 0, 0).applyQuaternion(foes.q), Math.cos(ang) * r)
        .addScaledVector(y.set(0, 1, 0).applyQuaternion(foes.q), (0.5 + 0.35 * Math.sin(ang * 1.3)) * r)
        .addScaledVector(y.set(0, 0, 1).applyQuaternion(foes.q), Math.sin(ang) * r);
    } else {
      const r = (0.17 + 0.05 * (o.i % 3)) * Z;
      o.dv += ((o.nt < 0.75 ? 1 : 0) - o.dv) * (1 - Math.exp(-dt * 4));
      P.copy(c)
        .multiplyScalar(1 + (port.flying ? 0.42 + 0.09 * (o.i % 3) : 0.17 + 0.03 * (o.i % 3)) * Z)
        .addScaledVector(E1, Math.cos(ang) * r)
        .addScaledVector(E2, Math.sin(ang) * r)
        .lerp(y.copy(T).multiplyScalar(1 + 0.055 * Z), o.dv * 0.6);
    }
    // 彈簧追位置：越遠拉得越用力，所以玩家加速時也跟得上
    y.subVectors(P, o.p);
    const l = y.length();
    o.v
      .sub(o.tv)
      .addScaledVector(y, dt * (f ? 30 : 22))
      .multiplyScalar(Math.exp(-dt * 5.2))
      .add(o.tv);
    o.p.addScaledVector(o.v, dt);
    const r = o.p.length();
    if (this.T.R.planet && r < 1.02) o.p.multiplyScalar(1.02 / r);
    // 不貼到鏡頭前面
    y.subVectors(o.p, C);
    const n = y.length(),
      mn = Math.min(0.3, alt * 0.75);
    if (n < mn && o.t > 0.6) o.p.addScaledVector(y, ((mn - n) / Math.max(n, 1e-4)) * Math.min(1, dt * 7));
    return l;
  }
  private shoot(o: Drone, f: Foe | null, Z: number) {
    const { R } = this.T,
      { round, foe } = ARMS.drones;
    o.cd = ++o.sh % 4 ? 0.085 : rnd(0.5, 0.85);
    this.T.add({
      A: o.p.clone(),
      f,
      n: f
        ? null
        : o
            .n!.clone()
            .addScaledVector(tangent(o.n!), rnd(0, 0.028) * Z)
            .normalize(),
      size: 0.7,
      hit: f ? strike(R, foe.round) : (_, q) => R.nick(q.n!, round.r, round.base),
      show: f ? this.show.hitFoe : this.show.hit,
    });
    o.fl = 1;
    this.show.shot(o);
  }
}
