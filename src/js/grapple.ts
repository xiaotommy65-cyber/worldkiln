/* ───────────── 14 重力抓鉤 ─────────────
   按住：抓住準心附近的東西拖回來甩；放開：往準心砸出去。輕點就是抓了立刻砸。規則全在 src/sim/grapple.ts，
   繩子與爪子的樣子在 tether.ts；這裡接操作、聲音、震動、鏡頭與機體的動作。
   和長槍一樣是「按住蓄力、放開出手」，所以開火鍵外圈、滑到 ✕ 取消、早按 0.12 秒都共用（weapons.ts 的 charger）。 */
import { bus, emit } from './bus';
import * as Sim from '../sim/index';
import { CALM, TAU, TUNE, V3, clamp, lerp, rnd, rvec, sstep, typeOf } from './core';
import { game } from './state';
import { hud } from './hud';
import { K, fx, parts, toLocal } from './fx';
import { rig } from './universe';
import { moves } from './moves';
import { entities, nearK, range } from './range';
import { ship } from './ship';
import { blade } from './blade';
import { foes, whereIs } from './foes';
import { ink } from './ink';
import { sfx } from './sound';
import { tap } from './haptics';
import { Tether } from './tether';
import { WEAPONS, asteroids, camAxes, launch, metal } from './weapons';
import { hitAt, input, ray } from './input';
import { plasma } from './plasma';

const ICE: [number, number, number] = [0.5, 1.5, 2.9];
/** 命中的那一下：十字閃光，很快就收掉 */
const star = (w: any, r: number, k = 1.5) => {
  const c = new V3().copy(w),
    [x, y] = camAxes();
  let t = 0;
  entities.push((_: number, rd: number) => {
    if ((t += rd) > 0.15) return false;
    const q = 1 - t / 0.15;
    plasma.star(c, x, y, r * (0.5 + 0.5 * q), k * q * q, 0.05);
  });
};
/** 放手的動作：整個人往前甩，再拉回來 */
const FLING = (() => {
  const out = { gz: -0.09, gy: -0.03, gp: -0.7, tw: 0.55, wy: 0.3, ry: 0.2, rx: -0.42, wx: -0.16, ax: 0.95, ak: -0.4 };
  return {
    T: 0.62,
    k: 3.4,
    hot: 0.18,
    keys: [
      [0, { gz: 0.03, gp: 0.3 }],
      [0.07, out, 1.12, 1],
      [0.22, out, 0.95],
      [0.42, { gz: 0.012 }],
      [0.6, 0],
    ],
  };
})();

export const grapple = new (class {
  /** 手上這一次；飛出去之後就不歸這裡管 */
  o: Sim.Grapple | null = null;
  /** 按了幾秒 */
  t = 0;
  cd = 0;
  /** 架勢擺出幾成（平滑過的） */
  w = 0;
  snd: any = null;
  low: any = null;
  /** 衛星被甩滿扯下來，撞上時要閃 */
  due = false;
  private ropes: Tether[] = [];
  private told = new Set<string>();
  get on() {
    return !!this.o;
  }
  get e() {
    return this.o?.e ?? 0;
  }
  get lv() {
    return this.o?.lv ?? 0;
  }
  /** 還沒甩起來：這時放開就是抓了立刻砸 */
  get tap() {
    return this.o?.st !== 'swing';
  }
  get busy() {
    return this.on || this.cd > 0 || !!blade.act;
  }
  /** 準心瞄著什麼；抓著衛星或旗艦時只看地面 */
  aim(grab = false): any {
    const o = this.o,
      f = o?.big ? null : foes.find(input.x, input.y, grab ? 1.25 : 1),
      h = f && f !== o?.o ? whereIs(f) : hitAt(input.x, input.y);
    if (!h) return null;
    const n: any = toLocal(h);
    if (f && f !== o?.o) n.foe = f;
    return n;
  }
  sky() {
    return ray(input.x, input.y)
      .d.clone()
      .applyQuaternion(foes.i as any);
  }
  begin() {
    if (this.busy) return false;
    this.t = 0;
    const n = this.aim(true),
      rope = this.ropes.pop() || new Tether(metal);
    emit('weapon.fire', { id: 'grapple' });
    sfx.play('dash', { gain: 0.35, rate: 1.7, dur: 0.3 });
    const o = range.by(
      'grapple',
      () =>
        new Sim.Grapple(
          range,
          n,
          n ? null : this.sky(),
          {
            latch: o => this.latch(o),
            fling: o => this.fling(o),
            clip: w => {
              star(w, 0.3 * foes.a);
              fx.punch(0.2, 0.03, 0);
              sfx.play('missile', { gain: 0.35, rate: 1.4, dur: 0.2, at: w });
            },
            block: w => foes.sparks(w as any, 8, ICE),
          },
          typeOf(game.planet).surface,
        ),
    );
    this.o = o;
    this.show(o, rope);
    return true;
  }
  /** 取消：放掉抓著的東西 */
  cancel() {
    this.o?.drop();
    this.let();
  }
  private let() {
    this.o = null;
    this.snd?.stop(0.08);
    this.low?.stop(0.08);
    this.snd = this.low = null;
  }
  /** 被打中：慢下來 */
  jolt() {
    if (this.o?.jolt()) foes.sparks(this.o.H as any, 16, ICE);
  }
  private latch(o: Sim.Grapple) {
    const at = o.H;
    emit('grapple.latch', { kind: o.kind });
    sfx.own('grapple_latch', { gain: 0.9, prio: true, at }, () =>
      sfx.own('lance_lock_2', { gain: 0.75, prio: true }, () => sfx.play('rack', { gain: 0.8, rate: 0.8 })),
    );
    star(at, 0.12 * nearK(at as any) + 0.2 * foes.a);
    if (o.kind !== 'rock') foes.sparks(at as any, 16, ICE);
    // 每種地殼第一次抓到時說一次
    if (o.crust && !this.told.has(o.crust.name)) {
      this.told.add(o.crust.name);
      hud.tip(`${o.crust.name}：${o.crust.tip}`, true);
    }
  }
  private fling(o: Sim.Grapple) {
    const e = o.e;
    emit('grapple.fling', { e, mass: o.big ? 3 : o.mass });
    sfx.own('grapple_fling', { gain: 0.8 + 0.12 * e, rate: 1.06 - 0.05 * e, prio: true }, () =>
      sfx.own('lance_throw', { gain: 0.7 + 0.12 * e, rate: 1.12 - 0.08 * e, prio: true }, () => launch('cutter')),
    );
    if (e > 2) sfx.give();
    if (ship.m >= 1) moves.play('fire', FLING);
    ship.kick(1);
    if (o.kind === 'moon' && e > 2.99) this.due = true;
    if (o.big) sfx.play('quake', { gain: 0.3 + 0.2 * e, rate: 0.7, prio: true });
  }
  update(dt: number, rd: number) {
    this.cd = Math.max(0, this.cd - dt);
    for (const [fn, tidy] of this.live)
      if (!entities.includes(fn)) {
        tidy();
        this.live.delete(fn);
      }
    const o = this.o;
    this.w += ((o && !this.tap ? 1 : o ? 0.5 : 0) - this.w) * (1 - Math.exp(-rd * (o ? 13 : 18)));
    if (!o) return;
    if (!o.held) return this.end();
    if (
      WEAPONS[game.weapon].id !== 'grapple' ||
      game.mode !== 'play' ||
      ship.stun > 0 ||
      blade.act ||
      !['orbit', 'flight'].includes(rig.mode)
    ) {
      this.end();
      o.drop();
      return;
    }
    this.t += dt;
    ship.ch = Math.max(ship.ch, 0.3);
    if (this.tap || dt <= 0) return;
    const { e, lv } = o;
    // 繩子越繃越緊的金屬聲：越甩越高、越響
    const own = sfx.source.grapple_strain === 'file';
    this.snd = own
      ? sfx.hold(this.snd, 'grapple_strain', { loop: true, gain: 0.3, exact: true })
      : sfx.hold(this.snd, 'cutter', { loop: true, gain: 0.12, rate: 0.6 });
    this.snd?.set?.(own ? 1 + 0.16 * e : 0.6 + 0.2 * e);
    this.snd?.vol?.(own ? 0.3 + 0.18 * e : 0.12 + 0.1 * e);
    if (!own) {
      this.low = sfx.hold(this.low, 'blackhole', { loop: true, gain: 0.12, rate: 0.7 });
      this.low?.set?.(0.7 + 0.12 * e);
      this.low?.vol?.(0.12 + 0.12 * e);
    }
    if (!CALM) {
      fx.pull = Math.max(fx.pull, 0.2 + 0.09 * e); // 鏡頭往後讓，看得到整圈
      fx.shake = Math.max(fx.shake, 0.02 + 0.035 * e);
    }
    if (lv > this.was) emit('grapple.tight', { lv });
    this.was = lv;
    // 每甩過一圈手上一頓；抓著大傢伙時是一下一下的拉扯
    const beat = Math.floor((o.ang * (o.big ? 1.6 : 1)) / TAU + 100);
    if (beat !== this.beat) {
      this.beat = beat;
      tap(o.big ? [14 + 4 * lv, 30, 10] : 9 + 5 * lv);
      if (!o.big) sfx.play('dash', { gain: 0.1 + 0.07 * e, rate: 1 + 0.18 * e, dur: 0.22, tag: 'whip', at: o.P });
    }
  }
  private was = 0;
  private beat = 0;
  private end() {
    this.let();
    this.cd = 0.3;
    this.was = 0;
  }
  /** 甩的時候身體往反方向讓，像在丟鏈球 */
  pose(o: any, k: number) {
    const s = this.o,
      w = this.w * k;
    if (w < 0.01) return;
    const spin = s && s.st === 'swing' ? (s.big ? 0.35 : 1) : 0,
      a = s?.ang ?? 0,
      c = Math.cos(a) * spin,
      i = Math.sin(a) * spin,
      e = 0.6 + 0.2 * this.e;
    o.gx += (0.02 + 0.035 * c) * w;
    o.gy += (0.05 - 0.03 * i) * w;
    o.gz += 0.04 * i * w;
    o.gc += -0.5 * c * w;
    o.gp += (0.35 + 0.3 * i) * w;
    o.tw += (-0.2 + 0.34 * c) * e * w;
    o.wy += 0.14 * c * e * w;
    o.rz += -0.13 * c * e * w;
    o.rx += (0.14 + 0.12 * i) * e * w;
    o.lx += (0.7 - 0.5 * i) * w;
    o.lz += (0.75 + 0.3 * c) * w;
    o.ax += 0.5 * w;
    o.ak -= 0.8 * w;
    o.bx -= 0.35 * w;
    o.az += 0.14 * w;
    o.bz += 0.14 * w;
    o.py -= 0.012 * w;
  }
  /* ── 畫面 ── */
  private show(o: Sim.Grapple, rope: Tether) {
    const rock = o.kind === 'rock' ? asteroids.get() : null,
      spin = rvec(),
      lag = new V3(),
      dir = new V3();
    if (rock) {
      rock.visible = rock.tail.visible = false;
      rock.u.uD.value.set(0, 0, 0);
      rock.u.uI.value = 0.7;
      // 剛撕下來的地殼，顏色跟著星球
      const c = o.crust!;
      rock.u.uK.value = c.ember;
      rock.u.uC.value.set(...c.col);
      rock.u.uG.value.set(...c.glow);
    }
    let cut = 0,
      thrown = 0;
    const seen = () => (this.o === o ? input.down : false);
    const tidy = () => {
      rope.hide();
      this.ropes.push(rope);
      if (!rock) return;
      rock.tail.visible = true;
      rock.u.uK.value = 1;
      rock.u.uC.value.set(0.17, 0.13, 0.11);
      rock.u.uG.value.set(0, 0, 0);
      asteroids.put(rock);
    };
    const fn = (dt: number, rd: number) => {
      const go =
          !o.done &&
          o.advance(
            dt,
            seen(),
            () => this.aim(),
            o.st === 'swing' && !input.down ? (this.sky() as unknown as Sim.P3) : null,
          ),
        z = ship.g.scale.x,
        A = ship.bow();
      if (o.st === 'throw' || o.done) {
        cut += rd / 0.16;
        thrown += dt;
      }
      if (dt > 0) lag.subVectors(o.P as any, o.L as any).multiplyScalar(1 / 60 / dt);
      if (go || o.done === 'hit' || cut < 1) {
        const carry = o.kind === 'foe' || o.kind === 'rock';
        if (cut < 1)
          rope.draw(rd, A, o.H, z, {
            tight: o.st === 'swing' ? 0.55 + 0.15 * o.e : o.st === 'haul' ? 0.8 : 0.25,
            open:
              o.st === 'cast'
                ? 1 - 0.3 * o.x
                : o.st === 'back'
                  ? 0.2
                  : cut
                    ? 0.9
                    : 0.28 + 0.2 * (o.kind === 'moon' ? 1 : 0),
            e: o.e,
            lag: carry && o.st === 'swing' ? lag : undefined,
            cut: sstep(0, 1, cut),
          });
        else rope.hide();
        if (go && carry && (o.st === 'swing' || o.st === 'throw'))
          rope.swoosh(rd, o.P, o.st === 'throw' ? 1 : 0.3 + 0.2 * o.e, Math.max(0.012 * z, o.size * 0.7));
      }
      if (rock) this.rock(rock, o, dt, spin, dir, thrown);
      if (go && o.st === 'throw') this.streak(o, dt);
      if (go) return;
      if (rock?.visible && o.done) rock.visible = false;
      if (o.done === 'hit' && !this.shown.has(o)) {
        this.shown.add(o);
        this.hit(o);
      }
      if (cut < 1) return;
      tidy();
      this.live.delete(fn);
      return false;
    };
    this.live.set(fn, tidy);
    entities.push(fn);
  }
  /** 正在畫的那幾次：離開星球時 entities 會被清空，剩下的在 update 收 */
  private live = new Map<any, () => void>();
  private shown = new WeakSet<object>();
  /** 抓起來的那塊地殼：剛撕下來會掉碎石，砸出去時迎風面燒起來 */
  private rock(g: any, o: Sim.Grapple, dt: number, spin: V3, dir: V3, thrown: number) {
    if (o.done || o.st === 'cast' || o.st === 'back') return void (g.visible = false);
    g.visible = true;
    const P = o.P,
      fly = o.st === 'throw',
      far = fly ? lerp(1, clamp(nearK(o.at || P) / Math.max(0.17, ship.rs), 1, 2.4), o.x) : 1;
    g.position.copy(P);
    g.scale.setScalar(o.size * 0.62 * far * (o.st === 'haul' ? sstep(0, 0.35, o.x) * 0.7 + 0.3 : 1));
    dir.subVectors(P as any, o.L as any);
    if (fly && dir.lengthSq() > 1e-12) {
      dir.normalize();
      g.u.uD.value.copy(dir);
      g.lookAt(P.x + dir.x, P.y + dir.y, P.z + dir.z);
      g.u.uI.value = sstep(0, 0.12, thrown);
    }
    g.tail.visible = fly;
    g.rock.rotateOnAxis(spin, dt * 3);
    if (!fly && Math.random() < dt * (o.st === 'haul' ? 70 : 16) * TUNE.parts!) {
      const v = rvec(0.12 * ship.rs);
      parts.emit(K.SMOKE, P.x, P.y, P.z, v.x, v.y, v.z, rnd(0.4, 0.9), rnd(0.012, 0.03) * ship.rs, 0.13, 0.12, 0.115);
    }
  }
  /** 砸出去時一路留下的火與碎光 */
  private streak(o: Sim.Grapple, dt: number) {
    if (o.big && !o.hulk) return;
    const z = Math.max(o.size, 0.03 * ship.rs) * (o.hulk ? 6 : 1);
    // 剛離手時就在鏡頭前，火只能一點點，飛遠了才燒起來
    const near = sstep(0.12, 0.6, o.x);
    for (let i = dt * (60 + 120 * near) * (o.mass + 0.4); i > 0; i--)
      if (Math.random() < i) {
        const f = Math.random(),
          v = rvec(0.6 * z),
          X = lerp(o.L.x, o.P.x, f) + v.x,
          Y = lerp(o.L.y, o.P.y, f) + v.y,
          Z = lerp(o.L.z, o.P.z, f) + v.z;
        if (Math.random() < 0.6 * near)
          parts.emit(K.FIRE, X, Y, Z, v.x, v.y, v.z, rnd(0.15, 0.32), rnd(0.16, 0.36) * z, 2.2, 1, 0.3);
        else
          parts.emit(
            K.MOTE,
            X,
            Y,
            Z,
            v.x,
            v.y,
            v.z,
            rnd(0.12, 0.3),
            rnd(0.004, 0.009) * ship.rs + 0.02 * z * near,
            ...ICE,
          );
      }
  }
  private hit(o: Sim.Grapple) {
    const w = o.at;
    if (o.big && !o.hulk) return;
    if (!w) return;
    const full = o.lv > 2;
    emit('grapple.hit', { e: o.e, ground: o.ground });
    if (full) ink.fire(new V3().copy(w as any));
    if (o.ground) {
      star(w, 0.3 * nearK(w as any) * (0.7 + 0.2 * o.e));
      sfx.play('asteroid', { gain: 0.85 + 0.12 * o.e, rate: 1.15 - 0.1 * o.e, at: w, prio: true });
      return;
    }
    star(w, (0.7 + 0.25 * o.e) * foes.a, 1.8);
    foes.sparks(w as any, 40 + 16 * o.lv);
    fx.punch(0.5 + 0.18 * o.e, 0.06 + 0.02 * o.lv, CALM ? 0 : 0.05, [0.75, 0.9, 1.1]);
    sfx.play('burst', { gain: 1, rate: 1 - 0.07 * o.e, at: w, prio: true });
    // 一道往前噴的碎片錐
    const d = new V3().subVectors(w as any, o.L as any).normalize();
    for (let i = (26 + 14 * o.lv) * TUNE.parts!; i > 0; i--) {
      const v = rvec(0.8).addScaledVector(d, rnd(0.8, 2.6)).multiplyScalar(foes.a);
      parts.emit(K.SPARK, w.x, w.y, w.z, v.x, v.y, v.z, rnd(0.25, 0.7), rnd(0.006, 0.013) * foes.a, 3.4, 2.6, 1.9);
    }
  }
})();
bus.on('moon.crash', ({ at }) => {
  if (!grapple.due) return;
  grapple.due = false;
  ink.fire(new V3().copy(at as any));
});
