/* ───────────── 聯邦駐軍與旗艦：流程、血量、主砲 ─────────────
   每個恆星系剛好一顆駐軍星球。抵達時艦隊只是巡邏，你先開火才開戰：兩波敵機之後，旗艦躍遷進場。
   駐軍還在時，行星護盾讓星球只受 25% 傷害；旗艦的主砲核心被打爆才算攻破。
   流程只有一個數字 stage：0 巡邏、1 第一波、2 第二波、3 旗艦、4 已攻破。離開再回來會從同一波接著打。
   旗艦的每個零件都是敵人名單裡的一筆（D.part），所以鎖定、血條、所有武器都不用另外寫；它們的位置由這裡每幀更新。 */
import { FLAG, PARTS } from '../data/flagship';
import type { Foe, Squad, View } from './foes';
import { fortOf, type Planet, type Star } from './galaxy';
import { clamp, lerp, rnd, sstep, TAU, type P3 } from './math';
import { Quat, Vec3 } from './vec';

type PartName = (typeof PARTS)[number][0];
interface Memory {
  stage: number;
  /** 這次攻打有沒有失控過 */
  hurt: boolean;
  dead: Set<string>;
  hp?: Record<string, number>;
}
export interface Flagship {
  p: Vec3;
  fw: Vec3;
  t: number;
  /** 核心爆掉之後過了幾秒；0 表示還活著 */
  die: number;
  roll: number;
  cd: number;
  /** 主砲蓄力的秒數、這次蓄力吃了多少傷害 */
  ch: number;
  took: number;
  aim: Vec3;
  part: Partial<Record<PartName, Foe>>;
  size: number;
  near: number;
  /** 擊沉時炸了幾下、斷開了沒 */
  n: number;
  cut?: boolean;
  shot?: boolean;
  done?: boolean;
  /** 被重力抓鉤拖著走：位置（戰場座標） */
  tow?: Vec3;
  /** 被重拳推開的速度（戰場座標／秒） */
  shove?: Vec3;
}
export interface FortPort {
  /** 玩家有沒有關掉對手 */
  readonly on: boolean;
  /** 已攻破的駐軍（存檔） */
  readonly taken: Record<string, unknown>;
  readonly calm: boolean;
  system(s: Star): Planet[];
  /** 最後一擊的慢動作：遊戲速度變成 k */
  slow(k: number): void;
  /** 抵達或離開駐軍星球 */
  arrive(held: boolean): void;
  enter(s: Flagship, dead: Set<string>): void;
  broke(o: Foe): void;
  /** 主砲被打斷 */
  jam(): void;
  /** 擊沉：連環爆、斷成兩截、餘燼 */
  sink(what: 'chain' | 'split' | 'ember'): void;
  won(): void;
  dropped(): void;
}
const at3 = (a: number[]) => new Vec3(a[0], a[1], a[2]),
  MUZZLE = at3(FLAG.muzzle);

export class Garrison {
  /** 每顆駐軍星球打到第幾波、旗艦已經壞了哪些零件（只留在這次開啟期間） */
  mem = new Map<string, Memory>();
  p: Planet | null = null;
  s: Flagship | null = null;
  /** 旗艦的方向（戰場座標）、兩座砲塔轉到哪裡 */
  q = new Quat();
  yaw = [0, 0];
  wait = 0;
  slow = 0;
  private more = 0;
  private i0 = 0;
  private n0 = 0;
  private x = new Vec3();
  private y = new Vec3();
  private z = new Vec3();
  private r = new Quat();
  declare foes: Squad;
  constructor(readonly port: FortPort) {}
  /** 指揮哪一隊敵人。開打前要先呼叫 */
  join(foes: Squad) {
    this.foes = foes;
    foes.fort = this;
    return this;
  }
  private get rate() {
    return Math.max(0.3, this.foes.port.tune.foe);
  }

  /* ── 哪一顆、還在不在 ── */
  of(s: Star) {
    return fortOf(s, this.port.system(s));
  }
  held(p?: Planet | null): p is Planet {
    return !!p && this.port.on && this.of(p.star) === p && !this.port.taken[p.key] && !p.st.dead;
  }
  get on() {
    return this.held(this.p) && this.foes.port.playing;
  }
  get st() {
    const k = this.p!.key;
    let m = this.mem.get(k);
    if (!m) this.mem.set(k, (m = { stage: 0, hurt: false, dead: new Set() }));
    return m;
  }

  /* ── 流程：由 Squad.step 每幀呼叫 ── */
  /** 抵達、重建、開關對手時重新報到 */
  visit(f: object | null) {
    const p = f as Planet | null,
      g = this.foes.port.playing && this.held(p) ? p : null;
    if (g !== this.p && !this.s?.die) this.arrive(g);
  }
  arrive(p: Planet | null) {
    this.drop();
    this.p = this.held(p) ? p : null;
    if (this.p) {
      this.foes.clear();
      this.port.arrive(true);
    }
    this.wait = 1;
    this.i0 = this.foes.port.integrity;
  }
  tick(dt: number) {
    const S = this.st,
      F = this.foes,
      n = F.crew().length;
    if (S.stage && F.port.pilot.stun > 0) S.hurt = true;
    if (this.wait > 0) {
      if ((this.wait -= dt) <= 0) this.launch();
      return;
    }
    if (!S.stage) {
      if (F.port.integrity < this.i0 - 0.001 || F.list.some(o => o.hp < o.max) || n < this.n0) this.war();
    } else if (S.stage < 3) {
      if (n) return;
      S.stage++;
      this.wait = 2.4;
      F.port.emit('fort.wave', { stage: S.stage });
    } else if (!this.s) this.launch();
    else if (!this.s.die && (this.more -= dt) <= 0) {
      // 旗艦在場時，護衛少了會再放幾架蜂群機出來
      this.more = 16;
      if (n < F.cap() / 3) F.deploy({ swarm: 4 });
    }
  }
  /** 派出這一波（0 是巡邏隊） */
  private launch() {
    const F = this.foes,
      n = F.cap(),
      k = this.st.stage,
      escort = n > 8 ? 4 : 3;
    if (k === 0) {
      F.deploy({ aegis: 1, jet: n > 12 ? 5 : escort });
      for (const o of F.crew()) {
        o.st = 'patrol';
        o.p.set((o.slot - 2) * 0.4 + 2.4, 0.9 + (o.slot % 2) * 0.1, -4.6);
      }
      this.n0 = F.crew().length;
      F.port.emit('fort.seen', {});
    } else if (k === 1) F.deploy({ swarm: n >> 1, jet: Math.max(0, n - (n >> 1) - F.crew().length) });
    else if (k === 2) F.deploy({ mech: n > 8 ? 2 : 1, boat: n > 12 ? 2 : 1, aegis: 1, jet: n > 12 ? 7 : escort });
    else {
      F.deploy({ jet: n >> 2 });
      this.enter();
    }
  }
  private war() {
    const P = this.foes.port;
    this.st.stage = 1;
    for (const o of this.foes.list)
      if (o.st === 'patrol') {
        o.st = 'hold';
        o.t = 0;
        o.cd = rnd(0.8, 2.4);
      }
    this.launch();
    P.emit('fort.war', {});
  }
  /** 星球被重建：駐軍從頭來過 */
  reset(p: Planet) {
    this.drop();
    delete this.port.taken[p.key];
    this.mem.delete(p.key);
    this.p = null;
  }
  private won() {
    const p = this.p!,
      clean = !this.st.hurt;
    this.port.taken[p.key] = 1;
    this.mem.delete(p.key);
    this.foes.leave();
    this.foes.next = 60;
    this.foes.port.pilot.shield = 1;
    this.foes.port.emit('fort.won', { planet: p, clean });
    this.port.won();
  }
  /** 玩家飛遠或暫時不能打：艦隊撤走，但不算清空這一波。回來時從同一波重新派 */
  away() {
    if (this.s && !this.s.die) this.drop();
    if (!this.s) this.wait = 1;
  }
  /** 旗艦撤走或清掉 */
  drop() {
    const s = this.s;
    if (s) {
      if (this.p && s.die && !s.cut) {
        // 核心已經爆了，只是還沒斷成兩截就離開：照樣算攻破
        s.cut = true;
        this.won();
      }
      // 打到一半離開：記住每個零件剩多少血，回來不會補滿
      if (this.p && !s.die) this.st.hp = Object.fromEntries(Object.values(s.part).map(o => [o.kind, o.hp]));
      this.foes.list = this.foes.list.filter(o => !o.D.part);
      this.s = null;
    }
    if (this.slow) this.port.slow(1);
    this.slow = 0;
    this.port.dropped();
  }

  /* ── 旗艦 ── */
  private enter() {
    const { dead, hp } = this.st,
      s: Flagship = (this.s = {
        p: new Vec3(-1.2, 1.4, -26),
        fw: new Vec3(0.6, 0, 0.8),
        t: 0,
        die: 0,
        roll: 0,
        cd: 6,
        ch: 0,
        took: 0,
        aim: new Vec3(),
        part: {},
        size: 0.6,
        near: 1,
        n: 0,
      });
    for (const [kind, j] of PARTS) {
      if (dead.has(kind)) continue;
      const o = this.foes.add(kind, s.p, 0);
      o.hp = hp?.[kind] || o.hp;
      Object.assign(o, { st: 'hold', j, cd: rnd(2, 4), at: at3(FLAG.parts[j].aim) });
      s.part[kind] = o;
    }
    this.more = 14;
    this.port.enter(s, dead);
    this.foes.port.emit('fort.flag', { shielded: !dead.has('gen') });
  }
  /** 船身上的一點 → 戰場座標 */
  at(v: P3, o: Vec3) {
    return o.copy(v).multiplyScalar(this.s!.size).applyQuaternion(this.q).add(this.s!.p);
  }
  /** 主砲砲口（戰場座標） */
  muzzle(o: Vec3) {
    return this.at(MUZZLE, o);
  }
  /* 核心平時有護盾，只吃兩成；主砲蓄力時砲口大開，反而更痛。
     sat 是這個零件最近一秒吃到的傷害：越多，後面的越打折。飛彈與黑洞這類範圍武器原本是雷射的五倍，不折就會秒殺 */
  soak(o: Foe, d: number) {
    const s = this.s,
      k = 1 / (1 + (o.sat || 0) / 250);
    o.sat = (o.sat || 0) + d;
    if (!s || o.kind !== 'core') return k;
    if (s.ch > 0) {
      s.took += d;
      return 1.5 * k;
    }
    return s.part.gen ? 0.2 * k : k;
  }
  /** 重拳：整艘往 d 的方向推開、歪向一邊；蓄力中的主砲當作吃了 hit 的傷害 */
  shove(d: Vec3, k: number, hit: number) {
    const s = this.s;
    if (!s || s.die || s.tow) return;
    (s.shove ??= new Vec3()).addScaledVector(d, k);
    s.roll += 0.12 * k;
    if (s.ch > 0) s.took += hit;
    else if (s.part.core) s.part.core.stag = Math.max(s.part.core.stag, 0.5 * k);
  }
  /** 零件被打爆（Squad.kill 轉過來） */
  broke(o: Foe) {
    const s = this.s,
      F = this.foes;
    if (!s) return;
    delete s.part[o.kind as PartName];
    F.port.pilot.heal(0.3);
    this.port.broke(o);
    F.port.emit('flag.part', { part: o.kind, note: PARTS.find(p => p[0] === o.kind)![2] || '' });
    if (o.kind === 'core') {
      for (const e of Object.values(s.part)) F.list.splice(F.list.indexOf(e), 1);
      s.part = {};
      s.die = 0.001;
      s.ch = 0;
      F.lock = null;
      return;
    }
    this.st.dead.add(o.kind);
  }
  update(dt: number, rd: number, V: View) {
    if (this.slow > 0) {
      // 最後一擊的慢動作（以真實時間計）
      this.slow = Math.max(0, this.slow - rd);
      if (this.foes.port.playing) this.port.slow(lerp(1, 0.25, sstep(0, 0.5, this.slow)));
    }
    const s = this.s;
    if (!s) return;
    const F = this.foes,
      P = s.part,
      stag = P.core ? P.core.stag > 0 : false;
    s.t += dt;
    this.sail(s, dt, stag, V);
    /* 零件：位置、受擊閃光、冰與黑洞 */
    for (const o of Object.values(P)) {
      this.at(o.kind === 'core' && s.ch > 0.2 ? MUZZLE : o.at!, o.p);
      F.field(o.p, o.w);
      o.hit = Math.max(0, o.hit - dt * 6);
      o.stag = Math.max(0, o.stag - dt);
      o.ice = Math.max(0, o.ice - dt);
      o.sat = (o.sat || 0) * Math.exp(-dt);
      for (const w of F.port.wells) if (o.w.distanceTo(w.p) < Math.max(0.9 * F.a, 0.3)) F.hurt(o, dt * 260);
    }
    if (dt > 0 && !s.die) this.guns(s, dt, stag);
    if (s.die) this.sink(s, dt);
    else this.beam(s, dt);
  }
  /** 位置與朝向 */
  private sail(s: Flagship, dt: number, stag: boolean, V: View) {
    const F = this.foes,
      W = F.hw,
      Z = F.dz,
      t = s.t,
      eng = !!s.part.eng,
      k = (n: number) => 1 - Math.exp(-dt * n);
    /* 左上遠側，慢慢左右巡弋；失去引擎就停住、往一邊傾 */
    const T = this.z.set(
      -W * 0.34 + Math.sin(t * 0.13) * W * (eng ? 0.3 : 0.05),
      (V.tall ? 0.2 : 0.32) + 0.04 * Math.sin(t * 0.4) - (eng ? 0 : 0.06),
      -Z * 1.28,
    );
    // 船太大，不能插進星球裡：沿著視線拉近，同時等比縮小，畫面上的大小不變
    const big = clamp(0.3 + W * 0.28, 0.36, 0.74);
    let n = 1;
    if (V.focus)
      while (n > 0.4 && F.field(this.x.copy(T).multiplyScalar(n), this.y).length() < 1.03 + 0.5 * big * n * F.a)
        n -= 0.04;
    s.near += (n - s.near) * (t < 0.1 ? 1 : k(3));
    s.size = big * s.near;
    T.multiplyScalar(s.near);
    if (s.tow) s.p.copy(s.tow);
    else if (!s.die) s.p.lerp(T, k(t < 1.6 ? 5 : 0.8));
    else s.p.y -= dt * 0.03 * s.die;
    if (s.shove) {
      s.p.addScaledVector(s.shove, dt);
      s.shove.multiplyScalar(Math.exp(-dt * 3));
    }
    /* 平時斜著露出側面；主砲蓄力時整艘轉過來，用艦首對準你 */
    const D = this.y;
    if (s.ch > 0) D.subVectors(s.aim, s.p).normalize();
    else D.set(0.84, -0.1, 0.52).normalize();
    if (!s.die && !stag) s.fw.lerp(D, k(s.ch > 0 ? 1.5 : 0.7)).normalize();
    s.roll += ((eng ? 0 : 0.24) + (stag ? 0.12 : 0) + (s.die ? 0.2 : 0) - s.roll) * k(0.8);
    const z = this.z.copy(s.fw).multiplyScalar(-1),
      x = this.x.set(0, 1, 0).cross(z).normalize(),
      y = this.y.crossVectors(z, x);
    this.q.setFromBasis(x, y, z).multiply(this.r.set(0, 0, Math.sin(s.roll / 2), Math.cos(s.roll / 2)));
  }
  private guns(s: Flagship, dt: number, stag: boolean) {
    const F = this.foes,
      P = s.part;
    (['turA', 'turB'] as const).forEach((e, i) => {
      const o = P[e];
      if (!o) return;
      // 砲塔轉向玩家：換到船身座標算角度，再夾在轉得到的範圍裡
      const d = this.x.subVectors(F.ship, o.p).applyQuaternion(this.r.copy(this.q).invert()).normalize(),
        [lo, hi] = FLAG.yaw[i];
      let a = Math.atan2(-d.x, -d.z);
      if (a < lo) a += TAU;
      a = clamp(a, lo, hi);
      this.yaw[i] += clamp(a - this.yaw[i], -dt * 1.6, dt * 1.6);
      o.fw.subVectors(F.ship, o.p).normalize();
      o.cd -= dt;
      if (o.ice > 0 || o.stag > 0 || stag) {
        o.st = 'hold';
        o.cd = Math.max(o.cd, 1);
      } else if (o.st === 'hold' && o.cd <= 0 && s.t > 3 && F.token()) {
        o.st = 'aim';
        o.t = o.n = 0;
        F.gap = 1.1;
        F.port.sound('warn', { gain: 0.25, pan: -0.5 });
      }
      if (o.st === 'aim' && (o.t += dt) > 0.95 + o.n * 0.2) {
        F.shoot(o, true);
        if (++o.n > 1) {
          o.st = 'hold';
          o.cd = rnd(3, 5) / this.rate;
        }
      }
      o.chg = o.st === 'aim' ? sstep(0, 0.9, o.t) : 0;
    });
    /* 主砲：蓄力 3.4 秒，最後 0.6 秒不再跟著你移動；這段時間打掉它夠多血就會打斷 */
    const o = P.core;
    if (!o) return;
    if (stag) s.ch = 0;
    else if (s.ch > 0) {
      const t = (s.ch += dt * (P.eng ? 1 : 0.8));
      if (t < 2.8) s.aim.lerp(F.ship, 1 - Math.exp(-dt * 4));
      if (o.ice > 0 || s.took > 300) {
        s.ch = 0;
        s.cd = 9;
        o.stag = 3.4;
        this.port.jam();
        F.port.emit('flag.jam', {});
      } else if (t > 3.4 && !s.shot) {
        s.shot = true;
        F.port.emit('flag.fire', {});
      } else if (t > 4.3) {
        s.ch = 0;
        s.cd = rnd(8, 11) / this.rate;
      }
    } else if ((s.cd -= dt) <= 0 && s.t > 4 && F.port.pilot.stun <= 0) {
      s.ch = 0.001;
      s.took = 0;
      s.shot = s.done = false;
      s.aim.copy(F.ship);
      F.port.emit('flag.charge', {});
      F.port.sound('charge', { gain: 0.8, rate: P.eng ? 1 : 0.8, prio: true });
    }
    o.st = s.ch > 0 && !s.shot ? 'aim' : 'hold';
    o.chg = s.ch > 0 ? sstep(0, 3.3, s.ch) : 0;
  }
  /** 主砲光柱：掃過的線段離玩家夠近才算中 */
  private beam(s: Flagship, dt: number) {
    const F = this.foes,
      t = s.ch;
    if (t <= 0.4) return;
    if (t > 2.8) s.aim.addScaledVector(F.ev, dt); // 鎖定之後就追不上轉向與側移
    if (!s.shot || s.done || t >= 3.7) return;
    const A = this.muzzle(this.y),
      d = this.z.subVectors(s.aim, A).normalize(),
      q = this.x.subVectors(F.ship, A);
    if (q.addScaledVector(d, -clamp(q.dot(d), 0, 99)).length() < 0.15) {
      s.done = true;
      F.strike(0.6, A);
    }
  }
  /** 擊沉：沿著船身連環爆 → 從中間斷開 → 兩截帶火往下掉 */
  private sink(s: Flagship, dt: number) {
    const b = 1.9,
      t = (s.die += dt);
    if (t > s.n * 0.2 && t < b) {
      s.n++;
      this.port.sink('chain');
      if (t > b - 0.5 && !this.port.calm && !this.slow) this.slow = 1.5;
    } else if (t >= b && !s.cut) {
      s.cut = true;
      this.port.sink('split');
      this.foes.port.emit('flag.split', {});
      this.won();
    } else if (t > b && t < 5 && Math.random() < dt * 3.2) this.port.sink('ember');
    if (t > 6.4) this.drop();
  }
}
