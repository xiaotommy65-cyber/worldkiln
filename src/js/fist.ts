/* ───────────── 15 機甲鐵拳 ─────────────
   輕點敵機＝衝上去抓住，再點＝捏爆；按住＝蓄拳，放開＝衝上去打。規則在 src/sim/fist.ts，這裡接操作、機體怎麼擺、聲音與光。
   第三人稱：機體真的飛到目標面前再回來（place）。第一人稱：眼睛不動，手伸進畫面，敵機被拖到手裡，拳風飛出去打（arms）。
   要用到手，所以星艦形態一按就先變形成機甲。 */
import { emit } from './bus';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { CALM, PI, V3, clamp, lerp, rnd, rvec, sstep } from './core';
import { game } from './state';
import { hud } from './hud';
import { K, fx, parts, toWorld } from './fx';
import { camera, eye } from './render';
import { rig } from './universe';
import { moves, soon } from './moves';
import { entities, nearK, range } from './range';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { blade } from './blade';
import { foes } from './foes';
import { ink } from './ink';
import { plasmaC } from './plasma';
import { METAL } from './metal';
import { sfx } from './sound';
import { tap } from './haptics';
import { WEAPONS } from './weapons';
import { input, ray } from './input';
import { target } from './target';
import { vfx } from './vfx';

/** 這個名字現在播的是錄音，不是合成的頂替音 */
const taped = (n: string) => sfx.source[n] === 'file';
const A = Sim.ARMS.fist,
  ICE: [number, number, number] = [0.5, 1.5, 2.9],
  // 蓄力：右拳收到腰後、左手往前探；出拳：整個人從腰擰出去；抓著：左手舉在前面
  WIND = { tw: -0.8, wy: -0.28, rx: -0.08, wx: -0.14, rX: -0.8, rz_: 0.55, re: 1.95, lx: 1.15, lz: 0.2, le: 0.6, ax: 0.8, ak: -0.95, bx: -0.34, bk: -0.5, az: 0.2, bz: 0.24, py: -0.012 }, // prettier-ignore
  OUT = { tw: 0.9, wy: 0.36, rx: -0.42, wx: -0.16, hy: -0.3, rX: 1.56, rz_: 0.04, re: 0.02, lx: -0.6, lz: 0.5, le: 1.7, ax: 1, ak: -0.9, bx: -0.75, bk: -0.25, az: 0.16, bz: 0.2 }, // prettier-ignore
  REACH = { tw: -0.7, wy: -0.25, rx: -0.45, wx: -0.12, lx: 1.6, lz: 0.05, le: 0.05, rX: -0.7, rz_: 0.5, re: 1.2, ax: 0.6, ak: -0.9, bx: -0.6, bk: -0.4 }, // prettier-ignore
  HOLD = { tw: -0.3, wy: -0.1, tp: 0.08, lx: 1.45, lz: 0.3, le: 0.25, rX: -0.1, rz_: 0.45, re: 1.5, hy: 0.15 };
const PUNCH = {
    T: 0.8,
    k: 3.6,
    hot: 0.4,
    fist: { L: [[0, 0.8]], R: [[0, 1]] },
    keys: [
      [0, WIND],
      [0.09, WIND, 1.1],
      [0.19, OUT, 1.12, 1],
      [0.42, OUT],
      [0.8, 0],
    ],
  },
  GRAB = {
    T: 0.62,
    k: 3.2,
    hot: 0.3,
    keys: [
      [0, REACH, -0.2],
      [0.12, REACH, 1.1, 1],
      [0.3, REACH],
      [0.6, 0],
    ],
  };
const _x = new V3(),
  _y = new V3(),
  _z = new V3(),
  _p = new V3(),
  _t = new V3(),
  _q = new THREE.Quaternion(),
  _qh = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _m = new THREE.Matrix4();

export const fist = new (class extends Sim.Knuckle {
  /** 抓著的那一次、正在打的那一拳 */
  g: Sim.Grab | null = null;
  p: Sim.Punch | null = null;
  cd = 0;
  /** 正在往目標衝：全身拉直 */
  rush = 0;
  /** 蓄力、抓著、伸手的架勢擺出幾成（平滑過的） */
  w = 0;
  h = 0;
  /** 捏爆搾到的能量還留幾秒 */
  juice = 0;
  private r = 0; // 第一人稱：手抬進畫面幾成
  private lit = false;
  private loud = false;
  private snd: any = null;
  private low: any = null;
  private at = new V3();
  /** 機體靠過去幾成 */
  get k() {
    return Math.max(this.g?.k ?? 0, this.p?.k ?? 0) * (1 - cockpit.k);
  }
  get busy() {
    return this.on || !!this.p || (!!this.g && !this.g.held) || this.cd > 0 || !!blade.act;
  }
  aim(): any {
    return target(1, 0);
  }
  override begin() {
    if (!ship.mech || ship.m < 1) {
      if (!ship.mech) {
        ship.morph(true);
        hud.tip('鐵拳要用機甲的手，先變形');
      }
      soon.put(() => ship.m >= 1 && !input.down && this.begin(), 1.2);
      return false;
    }
    if (this.busy) return false;
    super.begin(this.juice > 0 ? A.boost : 0);
    return true;
  }
  /** 取消蓄力；抓著的敵機不放 */
  cancel() {
    super.stop();
    this.snd?.stop(0.12);
    this.low?.stop(0.12);
    this.snd = this.low = null;
  }
  override jolt() {
    if (!super.jolt()) return false;
    foes.sparks(this.knuckle(), 16, ICE);
    return true;
  }
  /** 右拳指節的位置 */
  knuckle() {
    return ship.on(29, 0, -0.022, 0);
  }
  private grab(n: any) {
    emit('weapon.fire', { id: 'fist' });
    moves.play('fire', GRAB);
    ship.kick(0.4);
    sfx.play('boost', { gain: 0.8, rate: 1.05, prio: true });
    this.g = range.by(
      'fist',
      () =>
        new Sim.Grab(range, n, r => this.palm(r), {
          latch: o => {
            emit('fist.grab', { big: !!(o.o.D.part || o.o.D.moon) });
            this.star('fistGrab', o.T, 0.5 * foes.a);
          },
          grip: () => {
            tap([10, 20, 18]);
            fx.punch(0.24, 0.02, 0);
            sfx.play('metal_groan', { gain: 0.7, at: this.g!.P });
          },
          rip: o => {
            this.star('fistHit', o.T, 0.6 * foes.a, -1);
            // 錄音在 0.58 秒才整片扯斷，畫面這時已經扯下來了：從斷開前一點開始放
            sfx.play('fist_tear', { gain: 1, prio: true, exact: true, offset: taped('fist_tear') ? 0.46 : 0 });
          },
          block: w => {
            foes.sparks(w as any, 10, ICE);
            sfx.play('metal_hit_light', { gain: 0.5, at: w });
          },
          bite: (o, n) => {
            if (!n) sfx.play('fist_squeeze', { gain: 1, prio: true, exact: true });
            fx.punch(0.16 + 0.1 * n, 0.02, 0);
            tap([12 + 7 * n, 10, 8 + 4 * n]);
            foes.sparks(o.P as any, 10 + 8 * n, [2.6, 1.9, 1.1]);
          },
          crush: o => {
            emit('fist.crush', {});
            this.juice = A.fresh;
            this.star('fistHit', o.P, (cockpit.k > 0.5 ? 0.16 : 0.4) * foes.a);
            this.cd = 0.15;
          },
        }),
    );
  }
  private punch(e: number) {
    const n = this.aim(),
      r = ray(input.x, input.y),
      sky = r.o.clone().addScaledVector(r.d, 2.4 * foes.a),
      own = this.g?.held ? this.g.pass() : null,
      full = e > 2.999;
    if (own) this.g = null;
    this.juice = 0;
    emit('weapon.fire', { id: 'fist' });
    moves.play('fire', PUNCH);
    ship.kick(0.5);
    sfx.play('boost', { gain: 0.7 + 0.1 * e, rate: 0.95 - 0.08 * e, prio: true });
    launchWhoosh(e);
    const o = (this.p = range.by(
      'fist',
      () =>
        new Sim.Punch(range, n, sky, e, own, {
          touch: o => {
            tap(20 + 10 * e);
            if (o.o) foes.sparks(o.P as any, 14, ICE);
          },
          hit: o => {
            const w = new V3().copy(o.T as any);
            emit('fist.hit', { e, foe: !!(o.o || n?.foe) });
            if (o.o || n?.foe) this.star('fistHit', w, (0.75 + 0.25 * e) * foes.a);
            else this.star('fistHit', w, (0.35 + 0.12 * e) * nearK(w as any), 1, true);
            if (full) ink.fire(w);
          },
          gust: (o, far) => this.gust(o, far, e),
          thru: n => {
            const p = new V3().copy(toWorld(n) as any);
            vfx.play('fistHit', () => ({ p, d: p, s: 0.8 * nearK(p) }));
            // 錄音開頭的靜默，拳頭停住時已經演過了
            sfx.play('fist_blowout', { gain: 1, prio: true, exact: true, offset: taped('fist_blowout') ? 0.07 : 0 });
          },
          crash: (o, ground) => {
            const w = new V3().copy(o.P as any);
            foes.sparks(w, 40 + 14 * e, [2.6, 2.4, 2.4]);
            fx.punch(0.6 + 0.15 * e, 0.06, 0.03, [0.75, 0.9, 1.1]);
            sfx.play('metal_hit_heavy', { gain: 0.9, at: w, prio: true });
            sfx.play('burst', { gain: 0.8, rate: ground ? 0.8 : 1.05, at: w, prio: true });
          },
        }),
    ));
    // 拳風：第一人稱時眼睛不動，看得到力道飛過去
    if (cockpit.k > 0.5 && !own) {
      const from = this.knuckle(),
        d = new V3();
      vfx.play('fistAir', () => ({
        p: _p.clone().lerpVectors(from, o.T as any, o.st === 'rush' ? o.x : 1),
        d: d.subVectors(o.T as any, from).normalize(),
        s: lerp(1, 3, o.x) * foes.a,
      }));
    }
  }
  /** 蓄了力卻沒打到東西：一圈圈拳風往前推出去，越推越開 */
  private gust(o: Sim.Punch, far: number, e: number) {
    const from = new V3().copy(o.T as any),
      d = new V3().copy(o.dir as any);
    emit('fist.hit', { e, foe: true });
    this.star('fistHit', from, (0.45 + 0.15 * e) * foes.a);
    for (let i = 0; i <= Math.floor(e + 1e-6); i++) {
      let t = -0.06 * i;
      entities.push((dt: number) => {
        const was = t;
        t += dt;
        if (was <= 0 && t > 0) {
          const t0 = t;
          vfx.play('fistAir', () => ({
            p: _p
              .clone()
              .copy(from)
              .addScaledVector(d, far * sstep(0, 0.3, t - t0) * (0.85 - 0.12 * i)),
            d,
            s: (1.6 + 1.1 * e + 2.4 * sstep(0, 0.3, t - t0)) * foes.a,
          }));
        }
        return t < 0.4;
      });
    }
    foes.sparks(from, 20 + 16 * e, ICE);
    fx.punch(0.3 + 0.16 * e, 0.03, 0.04);
  }
  /** 在 w 播一次特效，方向是出拳的方向；up 是打在地面，往外噴 */
  private star(id: 'fistHit' | 'fistGrab', w: any, s: number, k = 1, up = false) {
    const p = new V3().copy(w),
      d = up
        ? p.clone().normalize()
        : new V3()
            .copy(this.p ? (this.p.dir as any) : p.clone().sub(camera.position))
            .normalize()
            .multiplyScalar(k);
    vfx.play(id, () => ({ p, d, s }));
  }
  update(dt: number, rd: number) {
    if (!this.loud && WEAPONS[game.weapon].id === 'fist') {
      this.loud = true;
      sfx.ready.then(() => sfx.make(METAL)); // 金屬聲第一次拿起來才算
    }
    this.cd = Math.max(0, this.cd - dt);
    this.juice = Math.max(0, this.juice - dt);
    const have = WEAPONS[game.weapon].id === 'fist',
      ok =
        have &&
        range.ok &&
        !(ship.stun > 0) &&
        !blade.act &&
        ship.mech &&
        ship.m >= 1 &&
        ['orbit', 'flight'].includes(rig.mode);
    // 換武器、揮刀、變回星艦、失控：放手。已經揮出去的拳打完為止
    if (!ok) {
      if (this.on) this.cancel();
      if (this.g) {
        this.g.drop();
        this.g = null;
      }
    }
    if (this.on) {
      if (input.down) {
        ship.ch = Math.max(ship.ch, 0.26);
        if (this.add(dt)) emit('fist.tight', { lv: this.lv });
      } else {
        const quick = this.tap,
          e = this.e;
        this.cancel();
        if (!quick) this.punch(e);
        else if (!this.g?.crush()) {
          const n = this.aim();
          if (n?.foe && !n.foe.D.mark) this.grab(n);
          else this.punch(0);
        }
      }
    }
    const G = this.g,
      P = this.p;
    if (G && !G.advance(dt)) {
      this.g = null;
      this.cd = Math.max(this.cd, 0.12);
    }
    if (P && !P.advance(dt)) {
      this.p = null;
      this.cd = 0.1;
    }
    if (G?.st === 'crush' && dt > 0) {
      // 捏緊：外殼一路迸裂，能量往掌心流
      fx.shake = Math.max(fx.shake, 0.1 + 0.25 * G.x);
      if (Math.random() < 0.4) foes.sparks(G.P as any, 2, ICE);
    }
    this.rush = P?.st === 'rush' && !P.near ? 1 : G?.st === 'dash' ? 1 : 0;
    if (this.rush && dt > 0 && cockpit.k < 0.5) this.lines(dt);
    const to = (v: number, x: number, f: number) => v + (x - v) * (1 - Math.exp(-rd * f));
    this.w = to(this.w, this.on && !this.tap ? 1 : 0, this.on ? 12 : 20);
    this.h = to(this.h, G && G.st !== 'dash' ? 1 : 0, 14);
    this.r = to(this.r, have && ship.m >= 1 ? 1 : 0, 10);
    this.glow(dt);
  }
  /** 衝過去時沿路的細線 */
  private lines(dt: number) {
    const z = ship.g.scale.x,
      v = _x.subVectors(ship.g.position, this.at);
    if (v.length() < 0.6 * Math.max(1, ship.rs) && v.lengthSq() > 1e-8)
      for (let i = 0; i < 5; i++) {
        const j = rvec(0.08 * z).add(ship.g.position);
        j.addScaledVector(v, -Math.random());
        const s = 0.2 / dt;
        parts.emit(K.MOTE, j.x, j.y, j.z, v.x * s, v.y * s, v.z * s, rnd(0.1, 0.24), rnd(0.002, 0.005) * z, ...ICE);
      }
    this.at.copy(ship.g.position);
  }
  /** 指節上的光，也照在機體上 */
  private glow(dt: number) {
    const U = ship.u;
    if (!this.on || this.tap) {
      if (this.lit) U.uTipC.value.multiplyScalar(0.6);
      if (U.uTipC.value.x < 0.002) this.lit = false;
      return;
    }
    this.lit = true;
    const { e } = this,
      p = this.knuckle(),
      z = ship.g.scale.x,
      d = p
        .clone()
        .sub(ship.on(29, 0, 0, 0))
        .normalize(),
      c = eye.cam.position;
    // 第一人稱離眼睛只有一個手臂遠：光縮小，照明往眼睛這邊挪，看得清楚手背
    vfx.draw('fistCharge', e, { p, d, s: z * lerp(1, 0.3, cockpit.k), dt, lv: this.lv });
    p.lerp(c, 0.35 * cockpit.k);
    U.uTipC.value.set(...plasmaC(0.4 + 0.5 * e, 0.4 + 0.3 * e));
    U.uTip.value.set(p.x - c.x, p.y - c.y, p.z - c.z, 0.009 * z * z);
    // 沒載到專屬錄音時拿切割環的嗡聲頂
    const own = taped('fist_charge');
    this.snd = sfx.hold(this.snd, own ? 'fist_charge' : 'cutter', { loop: true, gain: 0.1, rate: own ? 1 : 0.5 });
    this.snd?.set?.(1 + (own ? 0.16 : 0.44) * e);
    this.snd?.vol?.((own ? 0.14 : 0.08) + (own ? 0.13 : 0.1) * e);
    this.low = sfx.hold(this.low, 'blackhole', { loop: true, gain: 0.1, rate: 0.8 });
    this.low?.set?.(1 + 0.17 * e);
    this.low?.vol?.((0.08 + 0.12 * e) * (own ? 0.6 : 1)); // 錄音自己就有低鳴
    if (!CALM) fx.shake = Math.max(fx.shake, 0.02 + 0.04 * e);
  }
  /* ── 機體 ── */
  /** 抓著的敵機放在左手掌心前面，r 是它多大 */
  palm(r: number) {
    const w = ship.on(28, 0, -0.012, -0.008),
      d = ship.on(28, 0, -0.016, -0.03).sub(w).normalize();
    return w.addScaledVector(d, r * (1 + (camera.aspect < 1 ? 2 : 1.2) * cockpit.k)); // 第一人稱離遠一點，才不會整個畫面都是它
  }
  /** 把機體從鏡頭旁拉到目標面前 */
  place(o: any, s: number) {
    const a = this.p || this.g,
      k = this.k;
    if (!a || k <= 0) return;
    const T = _t.copy(a.T as any),
      n: any = a.n,
      foe = n.foe || (a as any).air,
      up = _y.set(0, 1, 0).applyQuaternion(camera.quaternion);
    let S = s;
    if (foe) {
      const r = n.foe ? n.foe.D.r * n.foe.D.size * foes.a : 0;
      _z.subVectors(camera.position, T).normalize();
      _p.copy(T).addScaledVector(_z, 0.13 * o.g.scale.x + 0.55 * r);
    } else {
      // 地面：頭下腳上撲下去
      const alt = Math.max(0.05, camera.position.length() - 1);
      _z.copy(T).normalize();
      S = Math.min(1.1, alt * 0.55);
      _p.copy(_z).multiplyScalar(1 + 0.15 * S);
    }
    _x.crossVectors(up, _z).normalize();
    up.crossVectors(_z, _x);
    _q.setFromRotationMatrix(_m.makeBasis(_x, up, _z));
    o.g.quaternion.slerp(_q, k);
    o.g.position.lerp(_p, k);
    o.g.scale.setScalar(lerp(o.g.scale.x, S, foe ? 0 : k));
  }
  /** 第三人稱的架勢 */
  pose(o: any) {
    const mix = (P: any, w: number) => {
      if (w > 0.01) for (const k in P) o[k] += (P[k] - o[k]) * w;
    };
    mix(HOLD, this.h);
    if (this.w > 0.01) {
      const { lx, lz, le, ...R } = WIND;
      mix(this.h > 0.5 ? R : { ...R, lx, lz, le }, this.w); // 左手抓著人時不動左手
      const s = Math.sin(performance.now() * 0.06) * 0.012 * this.e;
      o.rX += s;
      o.tw += s * 0.5;
    }
  }
  /** 手握多緊；沒意見就回傳 undefined */
  grip(k: string): number | undefined {
    if (this.r < 0.5) return;
    if (k === 'R') return 1;
    const G = this.g;
    if (!G) return moves.cur?.keys === PUNCH.keys ? 0.8 : 0.25;
    return G.st === 'dash' ? -1 : G.st === 'crush' ? 0.3 + 0.75 * (G.o.dent ?? 0) : 0.3;
  }
  /** 手腕要到哪裡：出拳、抓人的那一刻兩種視角都由這裡對準；第一人稱平時也由它把雙手擺進畫面。
      m 是 mecha；qa 是瞄準的朝向、qc 是胸口的朝向（都是艦體座標） */
  arms(m: any, fp: boolean, qa: any, qc: any) {
    // 這兩隻手的拇指平時長在外側，張開手掌對著敵人時會左右相反，拿鐵拳時換到另一邊
    for (const [k, s] of [
      ['L', -1],
      ['R', 1],
    ] as const)
      m.J['tu' + k].position.x = -s * 0.0072 * (this.r > 0.5 ? -1.15 : 1);
    if (this.r < 0.02) return;
    const G = this.g,
      P = this.p,
      out = P ? P.out : 0,
      go = G ? (G.st === 'dash' ? sstep(0.2, 0.9, G.x) : 1) : 0,
      nar = clamp((1 - camera.aspect) * 2, 0, 1),
      sh = Math.sin(performance.now() * 0.055) * 0.0007 * (this.e + (G?.st === 'crush' ? 4 * G.x : 0)),
      base = fp
        ? _p.set(0, 0.016, -0.012).applyMatrix4(m.J.head.matrixWorld)
        : _p.set(0, 0.066, 0).applyMatrix4(m.J.chest.matrixWorld);
    const put = (k: 'L' | 'R', T: number[], R: number[], w: number, side = 0.8) => {
      if (w < 0.01) return;
      _t.set(T[0], T[1], T[2]).applyQuaternion(qa).add(base);
      _qh.copy(qa).multiply(_q.setFromEuler(_e.set(R[0], R[1], R[2])));
      _y.set(k === 'L' ? -side : side, -1, side > 0.5 ? 0.35 : 0)
        .applyQuaternion(qc)
        .normalize();
      m.reach(k, _t, _qh, _y, w);
    };
    const mix = (a: number[], b: number[], x: number) => a.map((v, i) => lerp(v, b[i], x));
    if (fp) {
      const wind = this.w;
      // 直向手機左右窄、視窗下緣高：雙手往中間靠、抬高一點。兩組數字都是拍照調出來的
      const at = (wide: number[], tall: number[]) => mix(wide, tall, nar);
      let R = mix(
          at([0.036, -0.028, -0.098], [0.013, -0.019, -0.1]),
          at([0.029, -0.01, -0.098], [0.0065, -0.007, -0.1]),
          wind,
        ),
        L = mix(
          at([-0.036, -0.03, -0.098], [-0.018, -0.019, -0.1]),
          at([-0.034, -0.034, -0.096], [-0.02, -0.026, -0.098]),
          wind,
        ),
        r = mix([1.95, PI, 0.2], [PI, 0.12, 0], wind); // 蓄力時把握緊的拳頭舉到眼前，手指朝自己；出拳時一路旋出去
      const x = sstep(0, 1, out);
      R[0] += sh * (1 - x);
      R[1] += sh * (1 - x);
      R = mix(R, at([0.011, -0.007, -0.112], [0.002, -0.008, -0.11]), x);
      r = mix(r, [1.9, PI, 0], x);
      L = mix(L, at([-0.022 + sh, -0.018, -0.104], [-0.015 + sh, -0.011, -0.102]), go);
      put('R', R, r, this.r, 0.3);
      put('L', L, mix([1.95, PI, -0.2], [2.6, PI, -0.15], go), this.r, 0.4);
      return;
    }
    put('R', [0.012, -0.004, -0.112], [PI / 2, PI, 0], out);
    put('L', G?.st === 'dash' ? [-0.012, 0, -0.112] : [-0.05 + sh, 0.012, -0.088], [-0.5, 0, PI], go);
  }
})();
const launchWhoosh = (e: number) => sfx.play('dash', { gain: 0.3 + 0.12 * e, rate: 1.2 - 0.12 * e, dur: 0.4 });
