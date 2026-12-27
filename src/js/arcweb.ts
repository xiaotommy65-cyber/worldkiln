/* ───────────── 17 電弧網 ─────────────
   規則在 src/sim/arcweb.ts。這裡接操作、聲音與畫面：慢慢飄的電漿球、一個接一個跳的閃電、沿著地表爬開的分岔。
   閃電全是 plasma 的帶子（種類 BOLT），一條帶子連續穿過三個目標，二十跳只用七條，不另外佔繪圖指令。
   球附近有敵人時會先伸出幾道細電弧碰它們：那就是現在按下去會電到誰。 */
import { emit } from './bus';
import * as Sim from '../sim/index';
import { ARMS } from '../data/arms';
import { CALM, V3, lerp, rnd, rvec, sstep, typeOf } from './core';
import { game } from './state';
import { K, fx, parts, toWorld } from './fx';
import { foes } from './foes';
import { P, plasma } from './plasma';
import { entities, range, run, shrink } from './range';
import { eye } from './render';
import { ship } from './ship';
import { sfx } from './sound';
import { SPARK } from './spark';
import { vfx } from './vfx';
import { WEAPONS } from './weapons';

const T = ARMS.arc,
  PER = 3, // 一條帶子穿過幾段
  BUDGET = 27, // 一幀最多用到第幾條帶子，剩下的留給爆炸
  ICE = [0.8, 1.7, 3] as const,
  a = new V3(),
  b = new V3(),
  u = new V3(),
  v = new V3(),
  m = new V3();
/** 不隨幀跳動的亂數，-1 到 1 */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};
/** 一秒換幾次形狀。「減弱動態」時不抖 */
const beat = () => (CALM ? 0 : Math.floor(plasma.uT.value * 17));
/** 照離鏡頭多遠，至少要多寬才看得到 */
const thin = (q: V3, w: number) => Math.max(w, eye.cam.position.distanceTo(q) * 0.0075);
/** 從 pt(0) 到 pt(n) 的一條閃電，每一段中間自己折來折去；jag 是折多大（這一段長度的幾成） */
function bolt(n: number, pt: (i: number, o: V3) => V3, w: number, k: number, hot: number, seed: number, jag = 0.13) {
  if (plasma.n >= BUDGET) return;
  const N = 40,
    s0 = seed * 17 + beat() * 3.7;
  plasma.strip(
    P.BOLT,
    k,
    hot,
    s => thin(a, w) * (n > 1 ? 1 : 1 - 0.35 * s),
    (s, o) => {
      const f = s * n,
        i = Math.min(n - 1, Math.floor(f + 1e-6)),
        x = f - i,
        j = Math.round(s * N);
      pt(i, a);
      pt(i + 1, b);
      m.subVectors(b, a);
      const L = m.length();
      a.lerp(b, x);
      if (L > 1e-7) {
        // 三種粗細的折：大的決定走勢，越細的偏得越少。兩頭一定接在目標上
        const e = plasma.side(m.divideScalar(L)),
          h = Math.min(1, Math.min(x, 1 - x) * 6) * L * jag,
          q = s0 + i * 41,
          fold = (z: number) => {
            const c = Math.floor(x * z);
            return lerp(hash(q + c * 7.3 + z), hash(q + (c + 1) * 7.3 + z), x * z - c);
          },
          y = (z: number) => fold(5 + z) + 0.42 * fold(13 + z) + 0.16 * hash(q + j * 3.1 + z);
        u.copy(e[0]);
        v.copy(e[1]);
        a.addScaledVector(u, h * y(0)).addScaledVector(v, h * y(0.37));
      }
      return void o.copy(a);
    },
    seed,
  );
}
const glow = (p: { x: number; y: number; z: number }, r: number, life: number) =>
  parts.emit(K.GLOW, p.x, p.y, p.z, 0, 0, 0, life, r, ...ICE);

export const arcweb = {
  /** 還在飛的電漿球 */
  balls: [] as Sim.ArcBall[],
  loud: false,
  /** 再按一次：飛著的全部當場放電。沒有球可以放就回傳 false */
  pop(): boolean {
    this.balls = this.balls.filter(o => !o.done && this.live.has(o));
    let any = false;
    for (const o of this.balls) any = o.pop() || any;
    // 剛離手還不能放的，這一下也算用掉，不要又射一顆
    return any || this.balls.some(o => o.t < T.arm);
  },
  /** 還在 entities 裡的（離開星球時會整個清空） */
  live: new Set<Sim.ArcBall>(),
  fire(n: any) {
    const o = new Sim.ArcBall(range, n),
      F = n.foe,
      near: any[] = [];
    let snd: any = null,
      look = 0;
    this.balls = this.balls.filter(q => !q.done).slice(-3);
    this.balls.push(o);
    this.live.add(o);
    ship.kick(1);
    sfx.play(sfx.buffers.arc_cast ? 'arc_cast' : 'bolt', { gain: 0.75, prio: true });
    const draw = (dt: number, rd: number) => {
      const p = new V3().copy(o.P as any),
        s = F ? Math.max(0.1, foes.a) * 0.42 : lerp(ship.rs * 0.3, 0.3 * range.near, sstep(0, 0.5, o.x)),
        reach = T.foe.first * foes.a;
      snd = sfx.hold(snd, 'arc_fly', { loop: true, gain: 0.4, at: p });
      snd?.move?.(p);
      // 按下去會電到誰：最近的三個
      if ((look -= rd) <= 0) {
        look = 0.1;
        near.length = 0;
        for (const f of [...foes.targets(), ...foes.rocks]) if (f.w.distanceTo(o.P) < reach) near.push(f);
        near.sort((x, y) => x.w.distanceTo(o.P) - y.w.distanceTo(o.P)).splice(3);
        snd?.vol?.(0.4 + 0.12 * near.length);
      }
      const wild = Math.min(1, 0.35 + near.length * 0.25);
      vfx.draw('arcBall', wild, { p, d: v.set(0, 1, 0).clone(), s, dt, seed: 5 });
      for (let i = 0; i < 4; i++) {
        const f = near[i];
        if (f && foes.live(f)) bolt(1, (j, q) => q.copy((j ? f.w : p) as any), 0.022 * foes.a, 0.5, 0.4, i + 70, 0.16);
        else {
          // 往旁邊亂竄的短電弧
          const z = beat() * 1.3 + i * 11,
            d = new V3(hash(z), hash(z + 3), hash(z + 7)).normalize().multiplyScalar(s * (0.45 + 0.25 * hash(z + 9)));
          bolt(1, (j, q) => q.copy(p).addScaledVector(d, j), s * 0.07, 0.75, 0.6, i + 74, 0.2);
        }
      }
      if (!F) fx.shake = Math.max(fx.shake, 0.03 * o.x);
    };
    run(o, draw, () => {
      this.live.delete(o);
      snd?.stop(0.05);
      if (o.done === 'hit') this.burst(o);
    });
  },
  /** 放電 */
  burst(o: Sim.ArcBall) {
    const p = new V3().copy(o.P as any),
      z = Math.max(0.1, foes.a),
      w = range.by('arc', () =>
        Sim.discharge(range, o, game.planet ? typeOf(game.planet).surface : 0, {
          hop: (h, n) => {
            emit('arc.hop', { n, at: h.o.w.clone() });
            glow(h.o.w, 0.22 * z, 0.09);
            foes.sparks(h.o.w as any, 8, ICE as any);
          },
          over: n => emit('arc.over', { n, at: (w as Sim.ArcChain).at(0) }),
        }),
      );
    if (w instanceof Sim.ArcCreep) this.creep(w, p);
    else {
      vfx.play('arcBurst', () => ({ p, d: p.clone().normalize(), s: 0.38 * z }));
      if (w) this.chain(w);
      else this.fizz(p, z);
    }
  },
  /** 附近什麼都沒有：往四面八方空放一次 */
  fizz(p: V3, z: number) {
    let t = 0;
    const D = Array.from({ length: 7 }, () =>
      rvec(1)
        .normalize()
        .multiplyScalar(rnd(0.6, 1.25) * z),
    );
    emit('arc.over', { n: 1, at: p as any });
    entities.push((dt: number) => {
      t += dt;
      const x = t / 0.42;
      if (x >= 1) return false;
      D.forEach((d, i) =>
        bolt(
          1,
          (j, q) => q.copy(p).addScaledVector(d, j * sstep(0, 0.2, x)),
          0.026 * z,
          1.5 * (1 - x) ** 1.5,
          0.8,
          i + 60,
          0.2,
        ),
      );
    });
  },
  chain(o: Sim.ArcChain) {
    const at: V3[] = [];
    let lit = 0;
    run(o, () => {
      const n = o.hops.length;
      if (!n) return;
      at.length = 0;
      at.push(new V3().copy(range.out(o.from) as any));
      for (let i = 0; i < n; i++) at.push(new V3().copy(o.at(i) as any));
      const w = 0.03 * z();
      // 過載竄到誰，誰就噴一次火花
      for (; o.over && lit < o.ran; lit++) {
        glow(at[lit + 1], 0.24 * z(), 0.12);
        foes.sparks(at[lit + 1] as any, 14, ICE as any);
      }
      for (let i = 0; i < n; i += PER) {
        const c = Math.min(PER, n - i),
          // 剛跳到的最亮，之後暗下來等著；過載竄過時整段灌滿，再熄掉
          young = Math.exp((o.hops[i + c - 1].t - o.t) * 9),
          x = o.over ? o.t - o.over - i * T.foe.run : -1,
          full = x < 0 ? 0 : Math.pow(Math.max(0, 1 - x / T.fade), 1.5);
        bolt(
          c,
          (j, q) => q.copy(at[i + j]),
          w * (1 + 0.8 * full),
          x < 0 ? 0.55 + 0.8 * young : 1.7 * full,
          0.5 + full,
          i + 3,
        );
        // 灌滿時多一條走不同路的，看起來才像撐不住
        if (full > 0.3) bolt(c, (j, q) => q.copy(at[i + j]), w * 0.8, 0.8 * full, 0.3, i + 40, 0.2);
      }
    });
  },
  /** 沿著地表爬 */
  creep(o: Sim.ArcCreep, from: V3) {
    const w0 = 0.021 * range.fine * (o.sea ? 1.35 : 1),
      n = o.n,
      up = from.clone().normalize();
    let t = 0,
      lit = 0;
    emit('arc.land', { sea: o.sea, at: from });
    // 從半空中劈下來：先看到球散開
    if (o.air) vfx.play('arcBurst', () => ({ p: from, d: up, s: 0.2 * range.near }));
    else vfx.ground('arcBurst', n, 0.24);
    fx.light(n, shrink.light({ h: 0.3, c: [2, 4.2, 8], d: 0.2, f: 5 }));
    run(o, (dt: number, rd: number) => {
      t += rd;
      if ((lit -= dt) <= 0 && o.left === 1) {
        // 閃電經過的地方，地面跟著一明一滅
        lit = rnd(0.07, 0.16);
        const q = o.veins[Math.floor(Math.random() * o.veins.length)],
          i = Math.floor(o.reach(q) * (q.p.length - 1) * rnd(0.5, 1));
        fx.light(q.p[i], shrink.light({ h: 0.12, c: [2, 4.4, 8.5], d: 0.14, f: 12 }));
      }
      const flick = CALM ? 0.8 : 0.72 + 0.28 * hash(beat() * 1.7),
        k = o.left * o.left * (o.sea ? 1.25 : 1.5) * flick;
      o.veins.forEach((q, i) => {
        const x = o.reach(q),
          L = (q.p.length - 1) * x;
        if (L < 1 || plasma.n >= BUDGET) return;
        const s0 = beat() * 2.3 + i * 13;
        plasma.x.set(0, 0, 0, 0.75);
        plasma.strip(
          P.BOLT,
          k * (q.at ? 0.7 : 1),
          0.6 + 0.8 * (1 - x),
          s => thin(b, w0) * (1 - 0.5 * s),
          (s, p) => {
            const f = Math.min(L - 1e-4, s * L),
              j = Math.floor(f);
            b.copy(q.p[j] as any).lerp(q.p[j + 1] as any, f - j).normalize(); // prettier-ignore
            // 每次換形狀，路徑也跟著小小地挪
            const h = 0.007 * range.fine;
            b.x += h * hash(s0 + j);
            b.y += h * hash(s0 + j + 0.4);
            b.z += h * hash(s0 + j + 0.7);
            b.copy(toWorld(b)).setLength(1.006);
            p.copy(b);
          },
          i + 21,
        );
        // 尖端往外彈火星；海面上蒸起水氣
        if (x < 1 && Math.random() < dt * 22) {
          const e = toWorld(m.copy(q.p[Math.floor(L)] as any)),
            d = rvec(0.25 * range.fine).addScaledVector(e, rnd(0.1, 0.45) * range.fine);
          parts.emit(K.SPARK, e.x, e.y, e.z, d.x, d.y, d.z, rnd(0.15, 0.4), rnd(0.002, 0.005) * range.fine, ...ICE);
          if (o.sea && Math.random() < 0.5)
            parts.emit(K.SMOKE, e.x, e.y, e.z, e.x * 0.05, e.y * 0.05, e.z * 0.05, rnd(0.7, 1.4), rnd(0.02, 0.04) * range.fine, 0.3, 0.36, 0.42); // prettier-ignore
        }
      });
      // 半空中放的：球和每一處落點之間連著一道
      if (o.air && t < 0.3)
        o.veins
          .filter(q => !q.at)
          .slice(0, 5)
          .forEach((q, i) => {
            const e = toWorld(new V3().copy(q.p[0] as any));
            bolt(1, (j, c) => c.copy(j ? e : from), 0.03 * range.fine, 1.6 * (1 - t / 0.3), 1.2, i + 90);
          });
    });
  },
  update() {
    if (this.loud || WEAPONS[game.weapon].id !== 'arc') return;
    this.loud = true;
    sfx.ready.then(() => sfx.make(SPARK)); // 放電的聲音第一次拿起來才算
  },
  /** 重播：同一處再劈一次，只有畫面 */
  again(n: any) {
    const p = toWorld(new V3().copy(n)).multiplyScalar(1.02);
    vfx.ground('arcBurst', n, 0.42);
    let t = 0;
    entities.push((dt: number) => {
      t += dt;
      for (let i = 0; i < 5; i++) {
        const d = new V3(hash(i + 1), hash(i + 5), hash(i + 9)).multiplyScalar(0.5);
        bolt(1, (j, q) => q.copy(p).addScaledVector(d, j).setLength(1.02), 0.02, 1.4 * Math.max(0, 1 - t), 1, i + 21);
      }
      return t < 1 ? undefined : false;
    });
  },
};
const z = () => Math.max(0.1, foes.a);
