/* ───────────── 自由飛行 ─────────────
   速限和最近天體的距離成正比：靠近自動變慢、遠離自動變快，不必換檔。
   低空時多三樣東西：機頭沿著星球弧度自動下彎（貼地飛）、快撞地時自動拉起、掠過的氣流與風聲。
   長程推進（burn）：按住 Shift 超過 0.3 秒就接上，自動對準準心旁的星球，速度與最近天體的距離成正比，所以兩端都是平順的加減速。
   公轉和飛行是連著的：抬頭看到鄰星會亮框（eye），按住衝刺 0.4 秒就直接飛過去，在軌道上也一樣，不必先離軌；
   鬆手或往後拉就煞停。抵達後放手，會自己接上公轉（nest）。手機推著搖桿按衝刺只加速，不自動導航。
   途中拖曳是轉頭看風景（gaze）：只轉鏡頭，機頭照樣對著目標。「飛往」鍵（pilot）是不必按住的版本。
   運動本身（速限、轉向、貼地、推進）在 src/sim/glide.ts；這裡負責按鍵、目標、聲音與鏡頭。
   衝刺、急煞、側閃的身體動作在 motion.ts。 */
import { emit } from './bus';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { CALM, GFX, QUALITY, TAU, TUNE, V3, clamp, rnd, rvec, sstep } from './core';
import { game, pilot } from './state';
import { spring, sprung } from './spring';
import { GLOW, camera, level, roam, setStage } from './render';
import { quadGeo } from './space';
import { K, fx, parts } from './fx';
import { G2W, LY, W2G, info, rig, stars, univ } from './universe';
import { belt } from './belt';
import { comet } from './comet';
import { moves, soon } from './moves';
import { motion } from './motion';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { blade } from './blade';
import { lance } from './lance';
import { mark } from './hits';
import { moon } from './moon';
import { sfx } from './sound';
import { input, ray } from './input';
import { hud } from './hud';
import { FAN, ui } from './ui';
import { guide } from './guide';
import { map } from './map';
import { hand, stick } from './touch';
import { latch } from './latch';
import { gyro } from './gyro';
import { course } from './course';

const glider = new Sim.Glider(),
  GLIDE = ['yaw', 'pit', 'roll', 'cy', 'thr', 'hold', 'speed', 'nf', 'ns'];
const _eu = new THREE.Euler();
interface FlightShape {
  qw?: any;
  bank: number;
  burn: number;
  held: number;
  goal: any;
  mark: any;
  gx: boolean;
  dcd: number;
  scd: number;
  dash: number;
  slip: number;
  slipV: V3;
  inv: number;
  low: number;
  h: number;
  wind: any;
  fov: number;
  shove: number; // 衝刺時多撐開幾度
  k: number;
  up: V3;
  q: Quat;
  a: V3;
  CRUISE: number;
  mv: V2;
  run: number;
  hb: number;
  qd: number[];
  own: number[];
  auto: boolean;
  still(): boolean;
  drive(rd: any): void;
  burst(x?: number, z?: number): any;
  pilot(): any;
  begin(): void;
  cruise(set?: boolean): void;
  mouse(): number[];
  boost(): any;
  seek(f: any, h: any, wide?: number, strict?: boolean): any;
  gaze(f: V3): any;
  away(): boolean;
  lead(): any;
  way(t: any): any;
  eta(t?: any): number;
  arrive(t: any): void;
  ok(): boolean;
  qn: number;
  QT: number;
  quick(x: any, z: any): boolean;
  go(): any;
  dodge(s: any, x?: any, z?: number): any;
  sT: number;
  jet(s: any, y?: number, f?: number): void;
  sX: any;
  sY: any;
  sR: any;
  lane: number;
  rl: number;
  whipS: number;
  whipK: number;
  weave(rd: any): void;
  peek(q: any): any;
  sight(t: any): any;
  whip(): void;
  stop(): void;
  brake(): any;
  tick(rd: any): void;
  step(fd: any): void;
  feel(rd: any): void;
  rest?: any;
  sd?: any;
  ig: number;
  pulse: boolean;
  eye: any;
  et: number;
  nest: number;
  sb: number;
  spent: boolean;
  gy: number;
  gp: number;
  gt: number;
  gz: Quat;
  nose(q: Quat): Quat;
  glance(): any;
  ignite(rd: number): void;
  settle(rd: number): void;
  turnHead(look: number[], fd: number): number[];
}
/** 按住衝刺幾秒就直飛 */
const IGNITE = 0.4;
const _nose = new THREE.Quaternion();
export const flight: FlightShape = {
  bank: 0,
  burn: 0,
  held: 0,
  goal: null,
  mark: null,
  gx: false,
  dcd: 0,
  scd: 0,
  dash: 0,
  slip: 0,
  slipV: new V3(),
  get inv() {
    return pilot.inv;
  },
  set inv(v) {
    pilot.inv = v;
  },
  low: 0,
  h: 9,
  wind: null,
  fov: 0,
  shove: 0,
  k: 0,
  up: new V3(),
  q: new THREE.Quaternion(),
  a: new V3(),
  CRUISE: 0.6,
  /* 手機：左手移動。mv 是想往哪移動（x 右、y 環繞時是上、飛行時是前），run 是按住衝刺加速到幾成。
     環繞與飛行共用，實際位移分別在 stick.orbit() 與 step() */
  mv: new THREE.Vector2(),
  run: 0,
  hb: 0,
  qd: [0, 1],
  own: [0, 0],
  auto: false,
  // 有搖桿的手機放手就停在原地，不自動巡航
  still: () => input.touch && FAN.matches,
  ig: 0,
  pulse: false,
  eye: null,
  et: 0,
  nest: 0,
  sb: 0, // S 按住多久
  spent: false, // 這一次按住已經用完（抵達或煞停了），放開重按才會再加速
  gy: 0,
  gp: 0,
  gt: 0,
  gz: new THREE.Quaternion(),
  // 機頭的方向：鏡頭方向扣掉轉頭看風景的部分
  nose(q) {
    return this.gy || this.gp ? _nose.copy(this.gz).invert().premultiply(q) : q;
  },
  // 抬頭看到的是哪一顆。飛行時是準心附近的；環繞時鏡頭總是對著腳下，改看畫面裡、沒被星球擋住的
  glance() {
    if (!this.ok()) return null;
    const f = this.a.set(0, 0, -1).applyQuaternion(camera.quaternion).clone();
    if (rig.mode === 'flight') return this.goal || this.seek(f, this.h, 0.3, true);
    if (rig.mode !== 'orbit') return null;
    const T = course.goal(),
      o = camera.position,
      seen = (t: any) => {
        const v = this.way(t),
          b = o.dot(v);
        if (b < 0 && o.lengthSq() - b * b < 1.02) return 9;
        if (univ.veiled(t, v)) return 9;
        const s = v.multiplyScalar(150).add(o).project(camera);
        return s.z < 1 && Math.abs(s.x) < 0.86 && Math.abs(s.y) < 0.7 ? Math.hypot(s.x, s.y) : 9;
      };
    if (T && !T.belt && T !== univ.focus && seen(T) < 9) return T;
    let best = null,
      b = 9;
    for (const t of [...univ.planets, ...univ.nearStars.slice(0, 5).map(x => x.s)]) {
      if (t === univ.focus || t.id === univ.star.id || (t.pos && course.gone(t))) continue;
      const s = seen(t) + (t.pos ? 0 : 2); // 行星優先
      if (s < b) {
        b = s;
        best = t;
      }
    }
    return best;
  },
  // 按住衝刺滿 0.4 秒：往亮框的那顆直飛。推著方向時只是加速，不搶操作
  ignite(rd) {
    const R = rig,
      k = input.keys,
      free = ['orbit', 'flight'].includes(R.mode);
    if ((this.et -= rd) <= 0) {
      this.et = 0.1;
      this.eye = this.glance();
    }
    if (!this.boost() || ship.stun > 0) this.ig = 0;
    else if (!free)
      this.ig = -1e9; // 躍遷或入軌時就按著的不算，放開重按才會點火
    else if (input.boost ? Math.hypot(stick.x, stick.y) > 0.25 : R.mode === 'orbit' && (k.w || k.a || k.s || k.d))
      this.ig = Math.min(this.ig, 0);
    else this.ig += rd;
    if (!this.boost()) this.pulse = this.spent = false;
    if (this.ig < IGNITE || !this.ok() || this.goal || this.pulse) return;
    if (R.mode === 'orbit') {
      const t = this.eye || course.goal();
      if (!t) return;
      univ.undock();
      this.mark = t;
      this.held = IGNITE + 0.01;
      this.gx = false;
    } else if (!input.boost || this.gx || !this.eye) return;
    else this.mark = this.eye;
    this.pulse = true;
    fx.punch(0.2, 0, 0.03, [0.7, 0.95, 1]);
  },
  // 直飛抵達後放手，就自己接上公轉；想繼續自己飛，推一下搖桿或按方向鍵就不會被接走
  settle(rd) {
    if (!this.nest) return;
    const k = input.keys,
      n = univ.held() || univ.near;
    if (
      rig.mode !== 'flight' ||
      k.w ||
      k.a ||
      k.s ||
      k.d ||
      Math.hypot(stick.x, stick.y) > 0.25 ||
      !n ||
      n.d > 14 * n.p.R
    )
      this.nest = 0;
    else if (!this.boost() && !input.down && !input.look && hand.mode !== 'look' && this.ok()) this.nest += rd;
    if (this.nest < 0.9 || univ.focus !== n?.p) return;
    this.nest = 0;
    univ.dock();
    hud.nav(true);
  },
  // 直飛途中的拖曳改成轉頭。停手一會兒、或不再直飛，視線就回到正前方
  turnHead(look, fd) {
    const on = this.burn > 0.3 && this.goal && !cockpit.on,
      [x, y] = on ? [look[0] - input.sx * fd, look[1] - input.sy * fd] : [0, 0];
    this.gt = Math.abs(x) + Math.abs(y) > 1e-4 ? 1.6 : on ? Math.max(0, this.gt - fd) : 0;
    const k = this.gt > 0 ? 1 : Math.exp(-fd * (on ? 2 : 5));
    this.gy = clamp(this.gy - x, -2.8, 2.8) * k;
    this.gp = clamp(this.gp - y, -1.2, 1.2) * k;
    if (Math.abs(this.gy) + Math.abs(this.gp) < 1e-4) this.gy = this.gp = 0;
    this.gz.setFromEuler(_eu.set(this.gp, this.gy, 0, 'YXZ'));
    return on ? [0, 0] : look;
  },
  drive(rd) {
    const on = ['orbit', 'flight'].includes(rig.mode) && !ship.stun,
      hb = on && input.boost && !this.spent,
      l = Math.hypot(stick.x, stick.y),
      e = (r: number) => 1 - Math.exp(-rd * r);
    this.hb = hb ? this.hb + rd : 0;
    this.run += ((hb ? sstep(0.1, 1.8, this.hb) : 0) - this.run) * e(hb ? 10 : 3);
    // 按住衝刺：一定全速，途中推搖桿就跟著轉彎；沒推就維持剛才的方向
    if (hb && l > 0.25) this.qd = [stick.x / l, -stick.y / l];
    const [x, y] = hb ? this.qd : on ? [stick.x, -stick.y] : [0, 0],
      m = this.mv;
    m.x += (x - m.x) * e(8);
    m.y += (y - m.y) * e(8);
    if (!x && !y && Math.hypot(m.x, m.y) < 0.004) m.set(0, 0);
    if (rig.mode === 'flight' && l > 0.5 && !hb) {
      if (this.auto) {
        this.auto = false;
        emit('auto.off', {});
        hud.nav(true);
      }
      if (stick.y > 0.5 && rig.hold) {
        rig.hold = 0; // 巡航中往後拉：解除巡航
        this.rest = true;
      }
    }
  },
  // 手機的衝刺鍵：往搖桿的方向噴一下；沒推搖桿時，飛行往前、環繞往剛才的方向
  burst(x: number = stick.x, z: number = -stick.y) {
    const orb = rig.mode === 'orbit',
      l = Math.hypot(x, z);
    if (!['orbit', 'flight'].includes(rig.mode)) return false;
    if (l < 0.25) [x, z] = orb ? [this.sd || 1, 0] : [0, 1];
    else [x, z] = [x / l, z / l];
    this.qd = [x, z];
    this.auto = false;
    if (ship.mech) return this.quick(x, z);
    return !orb && z > Math.abs(x) ? this.go() : this.dodge(Math.sign(x) || this.sd || 1, x, z);
  },
  // 「飛往」鍵：自己飛去準心旁的星球；環繞時先離軌，飛往標示中的目的地（沒選就是下一顆）。再按一次、推搖桿或衝刺就取消
  pilot() {
    if (this.auto) {
      this.auto = false;
      return hud.nav(true);
    }
    if (!this.ok() || !['orbit', 'flight'].includes(rig.mode)) return;
    const U = univ,
      T = course.goal();
    let t = null;
    if (rig.mode === 'orbit') {
      if (!T && !this.eye) return;
      // 自己選的目的地優先；沒選就去畫面上亮框的那顆
      t = (guide.i < 0 && !U.picked && this.eye) || T;
      U.toggle();
    } else {
      // 開場引導時一定去標示中的那一顆，不會被途中的小行星帶拉走
      t = (guide.i >= 0 && T) || this.lead() || this.seek(new V3(0, 0, -1).applyQuaternion(camera.quaternion), 9, 0.7);
      if (!(t ||= T)) return;
    }
    input.boost = false;
    this.auto = true;
    this.held = IGNITE + 0.01;
    this.goal = null;
    this.mark = t;
    emit('auto.go', { name: t.name || info(t).name });
    hud.nav(true);
  },
  begin() {
    const R = rig;
    R.vel.set(0, 0, 0);
    R.yaw = R.pit = R.roll = R.nf = R.ns = this.k = 0;
    R.cy = 0;
    this.cruise(true);
    this.auto = this.pulse = false;
    this.nest = 0;
    this.burn = glider.burn = this.held = 0;
    this.goal = null;
    this.gx = true;
  },
  // 噴射或抵達之後的推力：電腦至少六成推力，有搖桿的手機放手就停
  cruise(set) {
    const s = this.still();
    if (s && !set) return;
    rig.hold = s ? 0 : set ? this.CRUISE : Math.max(rig.hold, this.CRUISE);
    this.rest = s;
  },
  // 滑鼠離畫面中央越遠轉越快；中間留一塊不動的區域，方便瞄準
  mouse() {
    if (input.look || input.still) this.k = 0;
    if (input.touch || !input.over || input.look || input.still || latch.o) return [0, 0];
    const d = (v: number, z: number) => (Math.abs(v) < z ? 0 : ((Math.abs(v) - z) / (1 - z)) * Math.sign(v));
    return [-d(input.nx, 0.16) * this.k, d(input.ny, 0.18) * this.k * 0.8];
  },
  boost() {
    return !!input.keys.shift || input.boost || !!input.wb;
  },
  // 推進要去哪：準心（滑鼠時是游標）附近最近的一顆；附近沒有就去標示中的目的地。貼地時一定要自己指向天空，才不會掃射到一半被帶走
  seek(f, h, wide = 0.3, strict = false) {
    const n = univ.near,
      skip = n && n.d < 4 * n.p.R ? n.p : null,
      cur = !input.touch && input.over ? ray(input.x, input.y).d.clone() : f,
      T = course.goal(),
      // 按「飛往」時不自作主張帶去殘骸；自己選的、或自己對準按住衝刺的不管
      wreck = (t: any) => wide > 0.3 && t !== T && t.pos && course.gone(t),
      ok = (t: any) => t && t !== skip && t !== univ.focus && t.id !== univ.star.id && !wreck(t);
    if (h < 0.35 && cur.dot(this.up) < 0.12) return null;
    let best = null,
      b = wide;
    for (const t of new Set([
      ...univ.planets,
      ...univ.nearStars.slice(0, 5).map(x => x.s),
      ...(belt.spot ? [belt.spot] : []),
      ...(comet.spot ? [comet.spot] : []),
      ...(T ? [T] : []),
    ])) {
      if (!ok(t)) continue;
      const v = this.way(t),
        a =
          Math.min(v.angleTo(cur), v.angleTo(f) + 0.06) -
          (t === T ? 0.08 : 0) +
          (wide > 0.3 && !t.pos && !t.belt ? 0.55 : 0); // 放寬範圍找時以行星優先，恆星要幾乎對準才算
      if (a < b) {
        b = a;
        best = t;
      }
    }
    // 準心沒有貼著哪顆行星，就看壓著天上的哪顆星、哪片星雲：看得到的都飛得過去
    if (!best || this.way(best).angleTo(cur) > 0.16) {
      const s = this.gaze(cur);
      if (ok(s)) return s;
    }
    return best || (!strict && h > 0.35 && ok(T) ? T : null); // strict：沒看著就不算，不拿目的地頂替
  },
  // 這個方向的天上是哪片星雲、哪顆恆星。被眼前的星球擋住就沒有
  gaze(f) {
    const n = univ.near;
    if (n) {
      const l = n.p.pos.clone().sub(rig.pos),
        k = l.dot(f);
      if (k > 0 && l.lengthSq() - k * k < n.p.R * n.p.R) return null;
    }
    const old = this.eye; // 已經框著的那顆多黏一點，手晃一下不會換來換去
    if (old && !old.pos && !old.belt && old.id !== univ.star.id && this.way(old).angleTo(f) < 0.07) return old;
    for (const { n, d } of univ.clouds.slice(0, 3))
      if (d > n.R && this.way(n.heart).angleTo(f) < Math.min(0.12, (n.R / d) * 0.35)) return n.heart;
    return stars.along(univ.gal, f.clone().applyMatrix3(W2G), 0.045);
  },
  // 正在直飛別的恆星系，而且還很遠
  away() {
    const t = this.goal;
    return !!t && !t.belt && (t.pos ? t.star : t).id !== univ.star.id && univ.distTo(t) > 3 * LY;
  },
  // 按下的那一刻已經對準標示中的目的地：記住它，貼得再低也直接拉起來飛過去（不然機頭會被貼地輔助壓下去，永遠認不出目標）
  lead() {
    const T = course.goal(),
      n = univ.near,
      c =
        !input.touch && input.over
          ? ray(input.x, input.y).d.clone()
          : new V3(0, 0, -1).applyQuaternion(camera.quaternion);
    if (!T || (n && n.p === T && n.d < 4 * n.p.R) || T === univ.focus || T.id === univ.star.id) return null;
    const v = this.way(T);
    return v.angleTo(c) < 0.2 && !(n && n.d < n.p.R && v.dot(this.up) < -0.3) ? T : null;
  },
  // 從這裡到某顆行星或恆星的方向
  way(t) {
    if (t.pos && t.star === univ.star) return t.pos.clone().sub(rig.pos).normalize();
    const s = t.pos ? t.star : t;
    return new V3(s.x - univ.gal.x, s.y - univ.gal.y, s.z - univ.gal.z).applyMatrix3(G2W).normalize();
  },
  // 還要幾秒：前半程由起點天體的距離、後半程由終點的距離決定，都是對數
  eta(to) {
    const t = to || this.goal,
      n = univ.near;
    if (!t || !n) return 0;
    const D = univ.distTo(t),
      R = (t.pos ? t.R : info(t).R) * 1.6,
      K = Sim.PUSH * (TUNE.fly as any);
    return Math.max(
      0,
      (n.p === t
        ? Math.log(D / R)
        : Math.log(Math.max(1, D / 2 / Math.max(n.d, 0.3 * n.p.R))) + Math.log(Math.max(1, D / 2 / R))) /
        K +
        0.9,
    );
  },
  arrive(t) {
    this.goal = null;
    this.gx = true;
    this.spent = this.pulse;
    this.auto = this.pulse = false;
    this.nest = t.belt ? 0 : 1e-3;
    this.cruise(true);
    motion.play('brake');
    emit('auto.end', { name: t.name, belt: !!t.belt });
    hud.nav(true);
  },
  ok() {
    return game.time > 0 && !ship.stun && !ui.on && !map.on && !ui.title;
  },
  /* 機甲的瞬間噴射：八個方向，三格推進，每格約一秒回滿。x 右、z 前（環繞星球時是上下）。
     可以打斷揮刀與開火的架勢；按早了會記住 */
  qn: 3,
  QT: 0.36,
  quick(x, z) {
    if (!this.ok() || !['orbit', 'flight'].includes(rig.mode)) return false;
    if (this.scd > 0 || this.qn < 1) {
      soon.put(() => this.quick(x, z), 0.26);
      return false;
    }
    const l = Math.hypot(x, z) || 1,
      orb = rig.mode === 'orbit';
    x /= l;
    z /= l;
    const cut = blade.act && moves.cur?.id === 'cut' ? moves.cur : null; // 揮到一半的刀，噴射時把它甩完
    if (blade.act) blade.break();
    this.qn -= 1;
    if (lance.on && ship.m >= 1) {
      // 長槍蓄力中噴射：連人帶槍突刺
      this.qw = 0.3;
      this.scd = 0.3;
      fx.punch(0.2, 0, 0);
      sfx.play('boost', { gain: 0.8, rate: 0.86, prio: true });
      this.jet(0, 0, 1);
      return lance.rush();
    }
    this.qw = 0.3;
    this.scd = 0.24;
    this.inv = Math.max(this.inv, 0.25);
    this.sd = Math.sign(x) || this.sd || 1;
    this.slip = this.sT = this.QT;
    this.slipV.set(x, orb ? z : 0, orb ? 0 : z);
    motion.play('dodge', this.sd);
    motion.act.dir = [x, orb ? z : 0, orb ? 0 : z];
    moves.play('boost', motion.act.dir, cut);
    motion.leap(x, orb ? z : 0, orb ? 0 : z);
    if (!orb && z > 0.5) {
      this.dash = 0.62;
      this.cruise();
    }
    fx.punch(0.16, 0, 0);
    sfx.play('boost', { gain: 0.75, rate: rnd(0.94, 1.06), pan: x * 0.35, prio: true });
    emit('ship.dash', { kind: 'boost' });
    this.jet(x, orb ? z : 0, orb ? 0 : z);
    if (!orb) hud.nav(true);
    return true;
  },
  go() {
    if (ship.mech) return this.quick(0, 1);
    if (!this.ok() || this.dcd > 0 || rig.mode !== 'flight') return false;
    this.dcd = 1.35;
    this.dash = 0.62;
    this.cruise();
    motion.play('dash');
    ship.ch = Math.max(ship.ch, 0.25);
    fx.punch(0.22, 0, 0.03, [0.7, 0.95, 1]);
    sfx.play('dash', { gain: 0.8, prio: true });
    emit('ship.dash', { kind: 'dash' });
    hud.nav(true);
    return true;
  },
  // 側閃：s=1 往右、−1 往左。閃的那一下打不到你。x、z 是手機衝刺鍵給的實際方向
  dodge(s, x = s, z = 0) {
    if (ship.mech && rig.mode !== 'warp') return this.quick(s, 0);
    if (!this.ok() || !['orbit', 'flight', 'warp'].includes(rig.mode) || blade.act) return false;
    if (this.scd > 0) {
      soon.put(() => this.dodge(s, x, z), 0.12);
      return false;
    }
    if (rig.mode === 'warp') {
      if (this.lane < 0.4) return false;
      this.sX.v += s * 7;
    }
    this.scd = 0.95;
    this.slip = this.sT = motion.LEN.dodge;
    this.slipV.set(x, rig.mode === 'orbit' ? z : 0, rig.mode === 'orbit' ? 0 : z);
    this.sd = s;
    this.inv = 0.5;
    motion.play('dodge', s);
    sfx.play('dash', { gain: 0.5, rate: 1.45 });
    emit('ship.dash', { kind: 'dodge' });
    this.jet(x, this.slipV.y, this.slipV.z);
    return true;
  },
  sT: 0.62,
  // 側閃時從機體另一邊噴出的推進氣流
  jet(s, y = 0, f = 0) {
    const g = ship.g,
      q = g.quaternion,
      k = g.scale.x,
      o = new V3(-s * 0.05, -y * 0.08, 0.02 + f * 0.05).applyQuaternion(q).multiplyScalar(k).add(g.position),
      d = new V3(-s, -y, 0.1 + f).applyQuaternion(q);
    for (let i = 0; i < 18; i++) {
      const j = rvec(0.3);
      parts.emit(
        K.MOTE,
        o.x,
        o.y,
        o.z,
        (d.x + j.x) * k * 1.7,
        (d.y + j.y) * k * 1.7,
        (d.z + j.z) * k * 1.7,
        rnd(0.1, 0.3),
        rnd(0.003, 0.008) * k,
        1,
        1.8,
        2.1,
      );
    }
  },
  /* 躍遷途中可以在航道裡游移、翻滾。只動機體與鏡頭的角度，不動航線，所以終點與時間都不變；
    快到時 lane 降回 0，一切自動回正，入軌才會準 */
  sX: spring(1.05, 0.58),
  sY: spring(1.15, 0.6),
  sR: spring(1.3, 0.7),
  lane: 0,
  rl: 0,
  whipS: 1,
  whipK: 0,
  weave(rd) {
    const R = rig,
      w = R.w,
      on = R.mode === 'warp' && w,
      k = input.keys,
      ax = (...a: string[]) => (a.some(i => k[i]) ? 1 : 0);
    this.lane = on && w.t > 0 ? sstep(0, 0.5, w.t) * sstep(0.35, 1.4, w.T - w.t) : 0;
    const L = this.lane,
      ms = !input.touch && input.over,
      x = clamp(stick.x + ax('d', 'arrowright') - ax('a', 'arrowleft') + (ms ? input.nx * 1.2 : 0), -1, 1) * L,
      y = clamp(-stick.y + ax('w', 'arrowup') - ax('s', 'arrowdown') + (ms ? input.ny : 0), -1, 1) * L;
    R.wx = sprung(this.sX, x, rd);
    R.wy = sprung(this.sY, y, rd);
    this.rl += (ax('q') - ax('e')) * L * rd * 5;
    if (!ax('q', 'e') || L < 0.5) this.rl += (Math.round(this.rl / TAU) * TAU - this.rl) * (1 - Math.exp(-rd * 4));
    if (!on) {
      if (Math.abs(this.rl % TAU) < 0.01) this.rl = 0;
    }
    R.wr = sprung(this.sR, -x * 0.42, rd) + this.rl;
    if (on) {
      R.nf = w.t <= 0 ? 0 : w.t < w.ta ? 1.4 * sstep(0, 0.5, w.t) : 1.4 * sstep(0, w.T - w.ta, w.T - w.t);
      R.ns = this.sX.v * 0.16;
    }
  },
  // 鏡頭跟著往同一邊探頭、傾斜
  peek(q) {
    const R = rig,
      c = CALM ? 0.25 : 1;
    return q.multiply(
      this.q.setFromEuler(
        _eu.set(
          (R.wy || 0) * 0.07 * c,
          -(R.wx || 0) * 0.1 * c,
          -(R.wx || 0) * 0.2 * c + (cockpit.k > 0.5 ? this.rl * c : 0),
          'YXZ',
        ),
      ),
    );
  },
  // 甩身入軌：抵達的瞬間機體往側面甩出去，靠彈簧自己盪回來，鏡頭跟著傾一下
  whip() {
    const s = (this.whipS = Math.abs(rig.wx || 0) > 0.05 ? Math.sign(rig.wx) : Math.random() < 0.5 ? -1 : 1),
      X = motion;
    this.whipK = 1;
    X.yaw.v += s * 7;
    X.lean.v += s * 11;
    X.trail.v += s * 8;
    X.side.v -= s * 6;
    X.surge.v -= 9;
    motion.play('brake');
    emit('ship.brake', { hard: true });
  },
  stop() {
    const R = rig;
    R.hold = 0;
    this.rest = true;
    if ((R.nf || 0) > 0.35 && motion.act?.id !== 'brake') {
      motion.play('brake');
      sfx.play('dash', { gain: 0.42, rate: 0.62 });
      fx.shake = Math.max(fx.shake, 0.35);
      emit('ship.brake', { hard: false });
    }
  },
  // 手機的煞車鍵：按一下停住，再按一下繼續巡航
  brake() {
    if (rig.mode !== 'flight') return;
    if (this.auto) {
      this.auto = false;
      return (this.stop(), hud.nav(true));
    }
    if (this.rest) {
      this.rest = false;
      rig.hold = this.CRUISE;
    } else this.stop();
    hud.nav(true);
  },
  tick(rd) {
    if (rig.mode !== 'orbit') level();
    this.weave(rd);
    this.drive(rd);
    this.ignite(rd);
    this.settle(rd);
    latch.tick(rd);
    if (rig.mode !== 'flight' && (this.gy || this.gp)) this.turnHead([0, 0], rd);
    this.dcd = Math.max(0, this.dcd - rd);
    this.scd = Math.max(0, this.scd - rd);
    this.inv = Math.max(0, this.inv - rd);
    this.dash = Math.max(0, this.dash - rd);
    rig.dash = this.dash;
    if ((this.qw = Math.max(0, (this.qw || 0) - rd)) <= 0) this.qn = Math.min(3, this.qn + rd / 0.95);
    // 軌道上側閃：沿軌道快速滑一段
    if (this.slip > 0) {
      const T = this.sT,
        x = this.slip / T,
        S = this.slipV;
      this.slip = Math.max(0, this.slip - rd);
      if (rig.mode === 'orbit') {
        const v = ship.mech ? Math.pow(x, 1.6) * 2.5 : x * x * 1.15,
          p = camera.position;
        if (this.still()) roam(p, S.x * v * rd, S.y * v * rd);
        else {
          p.applyAxisAngle(camera.up, S.x * v * rd);
          if (S.y && Math.abs(p.y / p.length() + S.y * v * rd) < 0.93)
            p.applyAxisAngle(this.a.set(1, 0, 0).applyQuaternion(camera.quaternion), -S.y * v * rd);
        }
        rig.os = S.x * v;
      }
    } else rig.os = 0;
  },
  // 目標的方向與距離，格式給 Sim.Glider 用
  sight(t) {
    const n = univ.near;
    return (
      t && {
        way: this.way(t),
        D: univ.distTo(t),
        R: t.R,
        local: !!t.pos && t.star === univ.star,
        near: n?.p === t,
        belt: !!t.belt,
      }
    );
  },
  step(fd) {
    const k = input.keys,
      R = rig,
      G = glider,
      U = univ,
      ax = (a: string, b: string) => (k[a] ? 1 : 0) - (k[b] ? 1 : 0),
      n = U.near,
      P = n && n.d < 60 * n.p.R ? n.p : null,
      on = ship.stun <= 0;
    if (n && n.d < 300 * n.p.R) R.pos.add(n.p.pos).sub(n.p.prev); // 先跟著最近的行星公轉，後面的高度與方向才會準
    this.k += (1 - this.k) * (1 - Math.exp(-fd * 2.2));
    if (on && (this.auto || this.boost())) {
      if (!this.held) this.mark = this.lead();
      this.held += fd;
    } else {
      this.held = 0;
      this.goal = this.mark = null;
      this.gx = this.auto = false;
    }
    // 直飛途中往後拉：立刻煞停，放開再按才會重新點火
    if ((this.goal || this.pulse) && !this.auto && !this.gx && (k.s || stick.y > 0.5)) {
      this.goal = this.mark = null;
      this.pulse = false;
      this.gx = this.spent = true;
      this.stop();
    }
    if (this.goal && !this.goal.pos && this.goal.id === U.star.id) U.aim((this.goal = U.best(U.star)));
    if (k.s && on && !this.rest) this.stop();
    if (!k.s && k.w) this.rest = false;
    // S 先煞車，一直按著就往後退
    this.sb = k.s && on ? this.sb + fd : 0;
    if (this.sb > 0.8) this.mv.y = Math.max(-1, this.mv.y - fd * 5);
    G.pos.copy(R.pos);
    G.vel.copy(R.vel);
    G.q.copy(this.nose(camera.quaternion));
    const lock = latch.aim();
    const slow = lock ? 1 : mark.drag();
    let drag = hand.take(fd).map(v => v * slow);
    const tilt = gyro.look(fd);
    if (lock) {
      latch.tug += Math.abs(drag[0]) + Math.abs(drag[1]) + (Math.abs(input.sx) + Math.abs(input.sy)) * fd * 0.5;
      drag = [0, 0]; // 咬著目標時手指不轉視角，用力拖才放開
    } else drag = [drag[0] + tilt[0], drag[1] + tilt[1]];
    const look = this.turnHead(drag, fd),
      ahead = this.gt > 0 || !!lock; // 正在轉頭：右鍵拖曳也不轉機頭
    for (const e of GLIDE) (G as any)[e] = (R as any)[e] || 0;
    const there = G.step(
      fd,
      {
        on,
        yaw: ax('arrowleft', 'arrowright') * 1.15 + (ahead ? 0 : input.sx),
        pit: ax('arrowup', 'arrowdown') * 0.95 + (ahead ? 0 : input.sy),
        roll: ax('q', 'e'),
        mouse: this.mouse() as [number, number],
        look: look as [number, number],
        back: !!k.s,
        fwd: !!k.w,
        side: ax('d', 'a'),
        lift: ax(' ', 'z'),
        lock: !!lock,
        drift: !!k.t && !this.goal,
        move: this.mv,
        run: this.run,
        boost: !input.boost && this.boost(),
        auto: this.auto,
        go: this.auto || (this.held > IGNITE && !this.gx && (!input.boost || this.pulse)), // 手機的衝刺鍵要先亮框、點火才接管方向
        settle: this.gx,
        still: this.still(),
        dash: this.dash,
        slip: this.slip > 0 ? Math.pow(this.slip / this.sT, 1.5) * (ship.mech ? 4.6 : 2.6) : 0,
        slipV: this.slipV,
      },
      {
        near: n && { pos: n.p.pos, R: n.p.R, d: n.d },
        local: P,
        solid: !(U.focus === P && game.mode === 'dead'),
        un: P ? P.R : U.focus ? U.focus.R : 1,
        close: P || U.focus ? Sim.close((P || U.focus)!) : 1,
        suns: U.suns,
        // 名單隔一陣子才更新，距離要當場算，不然全速時會整個衝過頭
        // 直飛別的恆星系時不為路過的恆星減速，只看離目的地多遠，幾萬光年外也是二十幾秒
        far: this.away()
          ? Math.min(4000 * LY, U.distTo(this.goal))
          : Math.min(4000 * LY, ...U.nearStars.map(o => Math.max(U.distTo(o.s), 1e6))),
        goal: this.sight(this.goal),
        loading: !!n && U.focus !== n.p,
        slow: d => comet.slow(belt.slow(d)),
        seek: (f, h) => {
          this.up.copy(G.up);
          this.goal = this.mark || this.seek(this.a.copy(f), h);
          if (!this.goal) return null;
          U.aim(this.goal);
          sfx.play('jump', { gain: 0.35, rate: 1.5, offset: 0.45 });
          return this.sight(this.goal);
        },
        solids: push => {
          if (U.focus)
            for (const m of moon.L)
              if (m.st === 'orbit')
                push(this.a.copy(m.p).multiplyScalar(U.focus.R).add(U.focus.pos), m.R * 1.12 * U.focus.R);
          for (const s of U.suns) push(s.p, s.R * (s.R > 60 ? 1.35 : 1.6));
          if (!P || (U.focus === P && game.mode === 'dead')) {
            belt.push(push);
            comet.push(push);
          }
        },
      },
      {
        fly: TUNE.fly as any,
        heavy: TUNE.heavy as any,
        assist: lock ? 0 : (TUNE.assist as any),
        calm: CALM,
        slow: lance.slow,
        brake: motion.w.brake,
      },
    );
    if (lock) G.track(fd, lock.dir, lock.from, P ? G.up : this.a.copy(camera.up));
    input.sx *= Math.exp(-fd * 9);
    input.sy *= Math.exp(-fd * 9);
    R.pos.copy(G.pos);
    R.vel.copy(G.vel);
    camera.quaternion.copy(G.q as any).multiply(this.gz);
    for (const e of GLIDE) (R as any)[e] = (G as any)[e];
    this.up.copy(G.up);
    this.burn = G.burn;
    this.low = G.low;
    this.h = G.h;
    if (there) this.arrive(this.goal);
  },
  // 畫面感：視野隨速度變寬、近裁面隨高度縮小、低空震動與風
  feel(rd) {
    const R = rig,
      on = R.mode === 'flight',
      v = on ? clamp(R.nf || 0, 0, 2.6) : 0,
      L = on ? this.low : 0;
    this.fov +=
      ((CALM
        ? 0
        : Math.min(
            13,
            (v > 0.6 ? (v - 0.6) * 4 : 0) + L * Math.min(1, v) * 6 + this.burn * 5 + this.run * this.mv.length() * 5,
          )) -
        this.fov) *
      (1 - Math.exp(-rd * 4));
    // 衝刺的推背感：視野瞬間撐開 8 度，再穩在 3 度，停下來才收回
    const push = CALM || !on ? 0 : this.dash > 0 ? 3 + 5 * sstep(0.22, 0.48, this.dash) : 0;
    this.shove += (push - this.shove) * (1 - Math.exp(-rd * (push > this.shove ? 26 : 7)));
    const alt = univ.focus ? camera.position.length() - 1 : 9,
      nr = clamp(alt * 0.13, 0.008, 0.05);
    if (Math.abs(nr - camera.near) > camera.near * 0.04) {
      camera.near = nr;
      camera.updateProjectionMatrix();
    }
    if (L * v > 0.05) fx.shake = Math.max(fx.shake, Math.min(0.24, L * v * 0.15));
    gust.update(rd, on && univ.focus ? L * clamp(v * 1.5, 0, 1.6) : 0, alt);
    const w =
      on && game.time ? Math.max(L * Math.min(1, v) * 0.5, this.burn * 0.42) : R.mode === 'warp' && game.time ? 0.3 : 0; // 躍遷途中也有航行聲
    if (w > 0.02) {
      this.wind = sfx.hold(this.wind, 'wind', { loop: true, gain: 0.5 });
      this.wind.vol?.(w);
      this.wind.set?.(0.75 + v * 0.5);
    } else if (this.wind) {
      this.wind.stop(0.5);
      this.wind = null;
    }
  },
};

/* 掠地氣流：鏡頭周圍一箱細線，位置固定在星球上，所以速度越快拉得越長。只畫在比鏡頭低的地方：疊在星空上會像刮痕。熔岩星上是火星 */
export const gust = new (class {
  declare o: V3;
  declare p: V3;
  declare v: V3;
  declare d: V3;
  declare a: number;
  declare u: any;
  declare m: Mesh3;
  constructor(n = GFX === QUALITY.low ? 70 : 150) {
    const g = quadGeo(n),
      a = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) a[i] = Math.random();
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
    this.o = new V3();
    this.p = new V3();
    this.v = new V3();
    this.d = new V3();
    this.a = 0;
    this.u = {
      uO: { value: this.o },
      uV: { value: this.v },
      uS: { value: 0.3 },
      uA: { value: 0 },
      uC: { value: new V3(1, 1, 1) },
    };
    this.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        ...GLOW,
        vertexShader: `attribute vec4 aA;uniform vec3 uO,uV;uniform float uS,uA;varying vec2 q;varying float vK;void main(){q=position.xy;vec3 r=(fract(aA.xyz-uO/uS)-.5)*uS;float D=length(r)/uS;vec3 a=(viewMatrix*vec4(cameraPosition+r-uV*.5,1.)).xyz,b=(viewMatrix*vec4(cameraPosition+r+uV*.5,1.)).xyz;
    vK=uA*smoothstep(.5,.30,D)*smoothstep(.12,.28,D)*(.35+.65*aA.w)*smoothstep(.02,-.2,dot(r,normalize(cameraPosition))/uS);if(vK<.004||a.z>-.004*uS||b.z>-.004*uS){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 c=mix(a,b,position.x*.5+.5);vec2 t=b.xy/-b.z-a.xy/-a.z;t=length(t)>1e-5?normalize(t):vec2(1.,0.);c.xy+=vec2(-t.y,t.x)*position.y*uS*D*(.0016+.0026*aA.w*aA.w);gl_Position=projectionMatrix*vec4(c,1.);}`,
        fragmentShader: `varying vec2 q;varying float vK;uniform vec3 uC;void main(){float x=q.x*q.x,y=q.y*q.y;gl_FragColor=vec4(uC*(1.-x)*(1.-y)*vK,1.);}`,
      }),
    );
    setStage(this.m, 5, true);
  }
  update(rd: number, k: number, alt: number) {
    this.a += (k - this.a) * (1 - Math.exp(-rd * 4));
    this.d.copy(camera.position).sub(this.p);
    this.p.copy(camera.position);
    this.m.visible = this.a > 0.02;
    if (!this.m.visible || rd <= 0) return;
    const S = (this.u.uS.value = clamp(alt * 3.2, 0.3, 1.2)),
      l = this.d.length();
    if (l < 0.2) {
      this.o.add(this.d);
      this.v.copy(this.d).multiplyScalar(Math.min(1 / 16 / rd, (S * 0.2) / (l + 1e-6)));
    }
    this.u.uA.value = this.a * 0.3;
    const p = univ.focus;
    if (p)
      p.lava
        ? this.u.uC.value.set(2.2, 0.75, 0.2)
        : this.u.uC.value.set(0.55 + p.atm[0] * 0.5, 0.6 + p.atm[1] * 0.5, 0.65 + p.atm[2] * 0.5);
  }
})();

/* 躍遷航道：機體四周往後飛的光條，越快拉得越長。航道的中心會跟著搖桿反向錯開，
   近的光條錯得多、遠的錯得少，所以游移時真的感覺得到自己在移動 */
export const lane = new (class {
  declare a: number;
  declare z: number;
  declare sp: number;
  declare vd: V3;
  declare u: any;
  declare m: Mesh3;
  constructor(n = GFX === QUALITY.low ? 90 : 200) {
    const g = quadGeo(n),
      a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      a[i * 4] = Math.random() * TAU;
      a[i * 4 + 1] = Math.sqrt(Math.random());
      a[i * 4 + 2] = Math.random();
      a[i * 4 + 3] = Math.random();
    }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
    this.a = 0;
    this.z = 0;
    this.sp = 0;
    this.vd = new V3();
    this.u = {
      uX: { value: new V3() },
      uY: { value: new V3() },
      uZ: { value: new V3() },
      uO: { value: new THREE.Vector2() },
      uT: { value: 0 },
      uLen: { value: 1 },
      uA: { value: 0 },
    };
    this.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        ...GLOW,
        vertexShader: `attribute vec4 aA;uniform vec3 uX,uY,uZ;uniform vec2 uO;uniform float uT,uLen,uA;varying vec2 q;varying vec3 vC;void main(){q=position.xy;float r=.55+aA.y*2.6,z=(fract(aA.z-uT*(.6+.8*aA.w))-.12)*26.,l=uLen*(.5+aA.w);vec2 o=vec2(cos(aA.x),sin(aA.x))*r-uO;
    vec3 b=uX*o.x+uY*o.y,p0=b+uZ*(z-l*.5),p1=b+uZ*(z+l*.5);vec3 A=(viewMatrix*vec4(cameraPosition+p0,1.)).xyz,B=(viewMatrix*vec4(cameraPosition+p1,1.)).xyz;if(B.z>-.15){gl_Position=vec4(2.,2.,2.,1.);return;}if(A.z>-.15)A=mix(B,A,(B.z+.15)/(B.z-A.z));
    vec3 c=mix(A,B,position.x*.5+.5);vec2 t=B.xy/-B.z-A.xy/-A.z;t=length(t)>1e-5?normalize(t):vec2(1.,0.);c.xy+=vec2(-t.y,t.x)*position.y*(.0035+.0016*-c.z)*(.5+aA.w);
    float f=smoothstep(22.,9.,-c.z)*smoothstep(.1,1.2,-c.z);vC=mix(vec3(.62,.85,.9),aA.w>.8?vec3(1.5,.62,.2):vec3(1.,.95,.86),step(.45,aA.w))*uA*f*(.4+aA.w);gl_Position=projectionMatrix*vec4(c,1.);}`,
        fragmentShader: `varying vec2 q;varying vec3 vC;void main(){float x=q.x*q.x,y=q.y*q.y;gl_FragColor=vec4(vC*(1.-x)*(1.-y)*(1.-y),1.);}`,
      }),
    );
    setStage(this.m, 5, true);
  }
  update(rd: number) {
    const R = rig,
      fl = R.mode === 'flight' ? Math.max(flight.burn, flight.dash > 0 ? 0.45 : 0) * sstep(0.12, 0.6, flight.h) : 0,
      w = fl > 0.02 ? null : R.w,
      on = fl > 0.02 || (R.mode === 'warp' && w && w.t > 0),
      x = fl > 0.02 ? fl * 0.55 : on ? (w.t < w.ta ? sstep(0, w.ta * 0.8, w.t) : sstep(0, w.T - w.ta, w.T - w.t)) : 0;
    this.a += ((on ? 0.25 + 0.75 * x : 0) - this.a) * (1 - Math.exp(-rd * (on ? 5 : 9)));
    this.m.visible = this.a > 0.01;
    if (!this.m.visible) return;
    const u = this.u;
    const dir = w ? w.dir : fl > 0.02 && R.vel.lengthSq() > 1e-9 ? this.vd.copy(R.vel).normalize() : null;
    if (dir) {
      u.uZ.value.copy(dir);
      u.uX.value.set(1, 0, 0).applyQuaternion(camera.quaternion).addScaledVector(dir, -u.uX.value.dot(dir)).normalize();
      u.uY.value.crossVectors(u.uX.value, dir);
    }
    this.sp += (0.12 + x * 1.5 - this.sp) * (1 - Math.exp(-rd * 4));
    u.uT.value = this.z = (this.z + this.sp * rd) % 1e3;
    u.uLen.value = (CALM ? 0.4 : 1) * (0.35 + x * 4.2);
    u.uA.value = this.a * (CALM ? 0.35 : 0.8);
    u.uO.value.set((R.wx || 0) * 0.85, (R.wy || 0) * 0.6);
  }
})();
