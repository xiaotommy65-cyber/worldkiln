/* ───────────── 13 蓄力長槍 ─────────────
   按住：側身蓄力，分三段、共約三秒；放開：擲出，貫穿敵人後插進星球，約一秒後從內部引爆，再飛回手上。
   第一段電青的光流繞著機體匯進槍尖；第二段整支槍燒成電紫，兩端浮出音爆環；第三段白熾，遠處的光也湧進來，擲出去會貫穿整顆星球。
   插進星球後裂紋往外爬、越閃越快，最後往內一縮，從正面（三段時連背面）噴出光柱。
   顏色一律照「電漿升溫」：電青 → 電紫 → 白熾，由 plasmaC() 算；光流、裂紋、光柱都是 plasma.ts 的光帶。
   輕點：短刺。蓄力中噴射（機甲）：連人帶槍突刺，動作在 blade.ts 的 thrust。
   擲出去的槍不在手上，要等它飛回來才能再用。 */
import { emit } from './bus';
import * as Sim from '../sim/index';
import { CALM, PI, TAU, TUNE, V3, clamp, lerp, rnd, rvec, sstep, tangent } from './core';
import { game } from './state';
import { camera, post } from './render';
import { K, fx, parts, toLocal, toWorld } from './fx';
import { Pool } from './pool';
import { P, plasma, plasmaC } from './plasma';
import { rig } from './universe';
import { moves } from './moves';
import { motion } from './motion';
import { mecha } from './mecha';
import { ARMS, entities, nearK, range, run } from './range';
import { ship } from './ship';
import { flight } from './flight';
import { pike } from './pike';
import { cockpit } from './cockpit';
import { crackle, pillar, shock, side, wake } from './pillar';
import { rack } from './rack';
import { WEAPONS, _s, camAxes, jet, jetPuff, toScreen, launch } from './weapons';
import { blade } from './blade';
import { foes, whereIs } from './foes';
import { sfx } from './sound';
import { tap } from './haptics';
import { ink } from './ink';
import { hitAt, input, ray } from './input';

interface LANCEShape {
  L: number;
  wind: any;
  brace?: any;
  hurl?: any;
  jab?: any;
}
export const LANCE: LANCEShape = {
  L: 0.47, // 槍長（艦體座標）
  // 蓄力時加在架勢上的姿勢：側身、槍舉到耳邊往後拉、左手指著目標
  wind: {
    tw: -0.34,
    wy: -0.18,
    ry: -0.2,
    rx: 0.16,
    tp: 0.14,
    tr: 0.12,
    hy: 0.4,
    lx: 1.4,
    lz: 0.95,
    le: -0.35,
    gx: 0.012,
    gy: 0.086,
    gz: 0.045,
    gp: 0.42, // 槍尖上揚，從背後也看得到
    gb: 0.3,
    ax: 0.7,
    ak: -0.95,
    bx: -0.45,
    bk: -0.1,
    bf: 0.3,
    py: -0.02,
  },
};
// 第二段起加上去：腳踩得更開、胸口挺起、背後的零件張開
LANCE.brace = {
  tp: -0.06,
  lz: 0.12,
  wy: -0.08,
  tw: -0.1,
  ax: 0.18,
  ak: -0.25,
  bx: -0.2,
  bk: -0.12,
  gz: 0.014,
  py: -0.006,
};
{
  const out = {
    gz: -0.1,
    gy: 0.01,
    tw: 0.62,
    wy: 0.3,
    ry: 0.22,
    rx: -0.46,
    wx: -0.18,
    hy: -0.4,
    lx: -0.7,
    lz: 0.95,
    le: 0.25,
    ax: 1.0,
    ak: -0.9,
    bx: -0.6,
    bk: -0.12,
    bf: 0.9,
  };
  LANCE.hurl = {
    T: 0.8,
    k: 3.6,
    hot: 0.2,
    free: { L: 1, R: 0 },
    keys: [
      [0, 0],
      [0.02, { gz: 0.09 }, 1, 1],
      [0.09, out, 1.12, 1],
      [0.27, out, 0.96],
      [0.52, out, -0.1],
      [0.79, 0],
    ],
  };
  LANCE.jab = {
    T: 0.36,
    k: 3.6,
    hot: 0.09,
    free: { L: 0, R: 0 },
    keys: [
      [0, { gz: 0.03 }],
      [0.05, { gz: -0.105, tw: 0.3, wy: 0.16, rx: -0.26, bx: -0.5, ax: 0.7, ak: -0.8 }, 1.08, 1],
      [0.13, { gz: -0.09, tw: 0.26, wy: 0.14, rx: -0.22, bx: -0.46, ax: 0.65, ak: -0.76 }],
      [0.25, { gz: 0.012 }],
      [0.35, 0],
    ],
  };
}
/** 蓄到 e 段時多熱：第一段電青、第二段電紫、第三段白熾 */
const heat = (e: number) => clamp(e - 1, 0, 2);
/** 雜訊用的便宜抖動：-1–1 */
const wob = (x: number, h: number) => Math.sin(x * 2.3 + h * 5.1) * 0.6 + Math.sin(x * 5.7 + h * 2.7) * 0.4;
/* 飛在外面的那支槍：和手上的是同一支（pike.ts），槍尖朝 -Z */
export const lances = new Pool(() => pike.loose());

// 從地裡噴出來的火花
const SPIT = [0.9, 1.6, 2.8];
// 蓄力時手機的心跳：[隔幾秒, 怎麼震]，一段比一段急、一段比一段重
const PULSE: [number, number | number[]][] = [
  [0.5, 8],
  [0.35, 12],
  [0.26, [10, 25, 16]],
];
/** 命中的那一下：十字閃光，很快就收掉 */
const star = (w: any, r: number) => {
  const c = new V3().copy(w),
    [x, y] = camAxes();
  let t = 0;
  entities.push((_: number, rd: number) => {
    if ((t += rd) > 0.16) return false;
    const k = 1 - t / 0.16;
    plasma.star(c, x, y, r * (0.5 + 0.5 * k), 1.6 * k * k, 0.2);
  });
};

export const lance = new (class extends Sim.Charge {
  w = 0; // 側身的程度（平滑過的）
  hush = 0; // 周圍壓暗多少
  open = 0; // 背翼張開多少
  low: any = null; // 第三段的低頻聲
  out: any = null; // 飛在外面的那一支
  mesh: any = null;
  cd = 0;
  beat = 0; // 下一次心跳還有幾秒
  snd: any = null;
  get busy() {
    return this.on || !!this.sq || !!this.out || this.cd > 0 || !!blade.act;
  }
  override begin() {
    if (this.busy) return false;
    super.begin();
    this.beat = 0.5;
    return true;
  }
  // 蓄力中被打中
  override jolt() {
    if (!super.jolt()) return false;
    foes.sparks(ship.bow(), 20, plasmaC(heat(this.e)));
    return true;
  }
  // 現在瞄準的東西，格式和其他武器的 n 一樣；沒對準任何東西時是 null
  aim() {
    const f = foes.find(input.x, input.y),
      h = f ? whereIs(f) : hitAt(input.x, input.y);
    if (!h) return null;
    const n: any = toLocal(h);
    if (f) n.foe = f;
    return n;
  }
  cancel(f = 0.15) {
    super.stop();
    this.snd?.stop(f);
    this.low?.stop(f);
    this.snd = this.low = null;
  }
  // 每幀更新光：槍尖的光照在機體上、周圍壓暗。沒在蓄力時很快收掉
  glow(rd: number) {
    const U = ship.u,
      e = this.e,
      q = this.sq,
      to = q ? 1 : this.on ? 0.92 * sstep(1.8, 2.8, e) : 0;
    this.hush += (to * (CALM ? 0.5 : 1) - this.hush) * (1 - Math.exp(-rd * (q ? 40 : this.on ? 6 : 16)));
    this.open += ((this.on || q ? sstep(0.9, 1.5, e) : 0) - this.open) * (1 - Math.exp(-rd * 9));
    if (this.hush < 0.004) this.hush = 0;
    const lit = this.on && this.t > ARMS.lance.tap;
    if (!lit && !q) {
      U.uTipC.value.multiplyScalar(Math.exp(-rd * 14));
      if (!this.hush) return;
    }
    const A = ship.bow(),
      z = ship.g.scale.x;
    if (lit) U.uTipC.value.set(...plasmaC(heat(e), 0.5 + 0.35 * e));
    if (q) U.uTipC.value.set(...plasmaC(2, 0.12));
    U.uTip.value.set(A.x - camera.position.x, A.y - camera.position.y, A.z - camera.position.z, 0.012 * z * z);
    const p = toScreen(A, 1);
    post.comp.uniforms.uHush.value.set(p.x, p.y, this.hush);
  }
  home() {
    if (this.mesh) lances.put(this.mesh);
    this.mesh = this.out = null;
  }
  update(dt: number, rd: number) {
    this.cd = Math.max(0, this.cd - dt);
    if (this.out && !entities.includes(this.out)) this.home();
    const held = this.on || this.sq;
    this.w +=
      ((this.sq ? 1 : this.on ? sstep(0.06, 0.3, this.t) : 0) - this.w) * (1 - Math.exp(-rd * (held ? 16 : 26)));
    this.glow(rd);
    post.comp.uniforms.uHush.value.z = this.hush;
    if (!held) return;
    if (
      WEAPONS[game.weapon].id !== 'lance' ||
      game.mode !== 'play' ||
      ship.stun > 0 ||
      blade.act ||
      !['orbit', 'flight'].includes(rig.mode)
    )
      return this.cancel();
    if (this.sq) {
      // 收縮：光全部縮進槍尖，只剩一個白點
      const q = this.sq,
        A = ship.bow(),
        z = ship.g.scale.x,
        x = clamp(1 - q.t / ARMS.lance.squeeze[q.e > 2.999 ? 1 : 0], 0, 1);
      parts.emit(K.GLOW, A.x, A.y, A.z, 0, 0, 0, 0.05, 0.026 * z, ...plasmaC(2, 0.9));
      this.flows(A, this.axis(A), q.e, (1 - x) * (1 - x), 1 + 2 * x);
      if ((q.t -= dt) > 0) return;
      this.cancel(0.03);
      return this.hurl(q.n, 1, q.e);
    }
    this.add(dt);
    if (dt > 0 && this.t > ARMS.lance.tap) {
      const { e } = this,
        own = sfx.source.lance_charge === 'file';
      this.snd = own
        ? sfx.hold(this.snd, 'lance_charge', { loop: true, gain: 0.35, exact: true })
        : sfx.hold(this.snd, 'laser', { loop: true, gain: 0.26, rate: 0.5 });
      this.snd?.set?.(own ? 1 + e * 0.25 : 0.5 + e * 0.42);
      if (own) this.snd?.vol?.(0.35 + e * 0.1);
      // 第三段：底下再疊一層，跟著畫面壓暗的程度變大聲
      if (e > 2 && sfx.source.lance_charge_overdrive === 'file') {
        this.low = sfx.hold(this.low, 'lance_charge_overdrive', { loop: true, gain: 0.02, exact: true });
        this.low.vol?.(0.8 * this.hush);
        this.low.set?.(0.96 + 0.26 * (e - 2));
      } else if (e > 2) this.low = sfx.hold(this.low, 'laser', { loop: true, gain: 0.34, rate: 0.2 });
      else if (this.low) this.low = this.low.stop(0.2) || null;
      this.charge(dt);
    }
    if (input.down) return;
    const n = this.aim(),
      k = this.k,
      e = this.e,
      tap = this.tap;
    if (this.release(n)) {
      this.snd?.stop(0.02);
      this.low?.stop(0.02);
      this.snd = this.low = null;
      if (this.sq!.t > 0.4) sfx.own('lance_squeeze', { gain: 1.1, prio: true, exact: true }, null);
      mecha.q.gz.v += 1.2; // 機體往後拉到底
      return;
    }
    this.cancel();
    if (tap) this.jab(n);
    else this.hurl(n, k, e);
  }
  // 槍尾到槍尖的方向（世界座標）
  axis(A: any) {
    return A.clone()
      .sub(ship.on(ship.m > 0.5 ? 29 : 0, 0, 0, 0))
      .normalize();
  }
  // 以槍尖為中心往外的一圈火花；fwd 大於 0 時往前張開成錐形
  ring(A: any, d: any, n: number, v: number, fwd: number, life: number, c: any) {
    const u = tangent(d),
      w = new V3().crossVectors(d, u),
      z = ship.g.scale.x;
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random()) / n) * TAU,
        q = _s
          .copy(u)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(w, Math.sin(a))
          .addScaledVector(d, fwd)
          .multiplyScalar(v * z);
      parts.emit(
        K.MOTE,
        A.x + q.x * 0.03,
        A.y + q.y * 0.03,
        A.z + q.z * 0.03,
        q.x,
        q.y,
        q.z,
        life * rnd(0.8, 1.1),
        rnd(0.006, 0.01) * z,
        ...(c as [any, any, any]),
      );
    }
  }
  /* 蓄力的光流。r 是收縮到幾成（放手後縮進槍尖）、v 是轉多快 */
  flows(A: any, ax: any, e: number, r: number, v: number) {
    const z = ship.g.scale.x,
      t = this.t * v,
      few = input.touch,
      eye = cockpit.k > 0.4, // 座艙裡：離眼睛太近的不畫
      x = clamp(e - 1, 0, 1),
      y = clamp(e - 2, 0, 1),
      [u, w] = plasma.side(ax).map(o => o.clone()),
      on = sstep(0.12, 0.5, e) * (0.3 + 0.7 * r),
      // 繞著槍身：s=1 是槍尖；back 從槍尖往後多遠、R 半徑、n 轉幾圈
      coil = (back: number, R: number, n: number, h: number, spin: number) => (s: number, o: V3) => {
        const a = s * n * TAU - t * spin + h * TAU,
          q = (R * Math.pow(1 - s, 0.85) * sstep(0, 0.1, s + 0.02) + 0.003) * z * r;
        return o
          .copy(A)
          .addScaledVector(ax, -back * z * (1 - s) * (0.25 + 0.75 * r))
          .addScaledVector(u, Math.cos(a) * q)
          .addScaledVector(w, Math.sin(a) * q);
      };
    // 第一段起：兩道寬的光流從腳邊繞上來
    if (!eye)
      for (let j = 0; j < 2; j++)
        plasma.strip(
          P.FLOW,
          on * (0.62 - 0.2 * y),
          heat(e) * 0.7,
          s => (0.006 + 0.021 * Math.sin(Math.min(1, s * 1.1) * PI)) * z,
          coil(0.62, 0.24 + 0.05 * j, 1.15, j * 0.5 + 0.1, 2.6),
          j,
        );
    if (e <= 1) return;
    // 第二段：兩條細光流緊貼槍身，加上兩端的音爆環與外焰
    for (let j = 0; j < 2; j++)
      plasma.strip(P.FLOW, x, heat(e), (0.006 + 0.003 * x) * z, coil(0.42, 0.045, 1.8, j / 2, 7), 2 + j);
    const c = new V3();
    for (let j = 0; j < (few ? 2 : 4); j++) {
      const q = (t * 0.9 + j / 4) % 1,
        at = [0.1, 0.42, 0.17, 0.5][j];
      c.copy(A).addScaledVector(ax, -(at + 0.03 * q) * z);
      plasma.ring(c, ax, (0.035 + 0.075 * q) * z * r, x * Math.sin(q * PI) * 0.9, heat(e), 0.0035 * z, j);
    }
    this.flames(A, ax, z, few ? 2 : 4, x * (0.55 + 0.45 * y), heat(e), 0.34);
    // 第三段：遠處的長光流彎進槍尖，越近越快、越熱
    if (!y) return;
    const [rt, up] = camAxes(),
      J = few ? 4 : 7;
    for (let j = 0; j < J; j++) {
      const g = (j / J) * TAU + 0.4 + 0.5 * Math.sin(j * 7.3) + t * 0.18;
      plasma.strip(
        P.FLOW,
        sstep(0, 0.6, y) * 0.8,
        0.25 + 0.75 * ((j * 0.618) % 1),
        s => (0.004 + 0.0085 * Math.sin(Math.min(1, s * 1.15) * PI)) * z,
        (s, o) => {
          const R = Math.pow(1 - s, 1.35) * (0.95 + 0.3 * Math.sin(j * 4.1)) * z * r,
            c = Math.sin(s * PI) * (0.16 + 0.07 * Math.sin(j * 5.7)) * z * r;
          return o
            .copy(A)
            .addScaledVector(rt, Math.cos(g) * R - Math.sin(g) * c)
            .addScaledVector(up, Math.sin(g) * R + Math.cos(g) * c);
        },
        j + 9,
      );
    }
  }
  /* 槍身外焰：幾道細電光貼著槍身亂竄。A 槍尖、ax 指向槍尖、z 大小、L 從槍尖往後多長 */
  flames(A: any, ax: any, z: number, n: number, a: number, hot: number, L: number) {
    const [u, w] = plasma.side(ax).map(o => o.clone()),
      t = plasma.uT.value * 9;
    for (let j = 0; j < n; j++)
      plasma.strip(
        P.ARC,
        a,
        j % 2 ? hot : hot * 0.4,
        0.0042 * z,
        (s, o) => {
          const q = j * 2.4 + s * 5 + wob(s * 3 + t * 0.3, j) * 1.2,
            R = (0.012 + 0.016 * Math.sin(s * PI) + 0.008 * wob(s * 7 - t, j + 3)) * z;
          return o
            .copy(A)
            .addScaledVector(ax, -L * z * (1 - s))
            .addScaledVector(u, Math.cos(q) * R)
            .addScaledVector(w, Math.sin(q) * R);
        },
        j + 17,
      );
  }
  /* 蓄力的光：每一段多一層，越靠近槍尖越熱。數量照畫質倍率，手機再減半 */
  charge(dt: number) {
    if ((this.beat -= dt) <= 0) {
      const [T, p] = PULSE[Math.max(1, this.lv) - 1];
      this.beat = T;
      tap(p);
    }
    const A = ship.bow(),
      z = ship.g.scale.x,
      e = this.e,
      N = dt * (TUNE.parts as any) * (input.touch ? 0.5 : 1),
      many = (r: number, f: any) => {
        for (let i = N * r; i > 0; i--) if (Math.random() < i) f();
      };
    // 第一段：光點從機體四周被吸向槍尖
    many(90 + 40 * Math.min(1, e) - 25 * Math.max(0, e - 1), () => {
      const d = rvec(rnd(0.1, 0.26) * z),
        T = rnd(0.22, 0.34),
        v = -1.05 / T;
      parts.emit(
        K.MOTE,
        A.x + d.x,
        A.y + d.y,
        A.z + d.z,
        d.x * v,
        d.y * v,
        d.z * v,
        T,
        rnd(0.0045, 0.009) * z,
        ...plasmaC(Math.min(1, heat(e) + rnd(0, 0.35)), 1.1),
      );
    });
    const ax = this.axis(A);
    this.flows(A, ax, e, 1, 1);
    if (e > 2 && !CALM) fx.shake = Math.max(fx.shake, 0.09 * (e - 2));
    // 槍尖：越熱越小、越銳利
    parts.emit(
      K.GLOW,
      A.x,
      A.y,
      A.z,
      0,
      0,
      0,
      0.05,
      (0.018 + 0.014 * Math.min(1, e) - 0.006 * Math.max(0, e - 1)) * z,
      ...plasmaC(heat(e) + 0.3 * Math.min(1, e), 0.6),
    );
    fx.shake = Math.max(fx.shake, 0.05 * this.k);
    // 升段：鏘
    if (!this.rise()) return;
    const lv = this.lv;
    foes.sparks(A, 12, plasmaC(lv - 1, 0.8));
    if (lv > 1) shock(A, ax, 0.03 * z, 0.26 * z, 0.26, lv - 1, 1.1);
    emit('lance.lock', { lv });
  }
  // 短刺：一道短促的穿刺，直接命中瞄準的地方
  jab(n: any) {
    this.cd = 0.26;
    emit('weapon.fire', { id: 'lance' });
    if (ship.m >= 1) moves.play('fire', LANCE.jab);
    ship.ch = Math.max(ship.ch, 0.5);
    sfx.play('bolt', { gain: 0.3, rate: 0.7 });
    if (!n) return;
    const o = range.by('lance', () => new Sim.Jab(range, n));
    run(o, null, () => {
      if (o.done !== 'hit') return;
      const A = ship.bow(),
        w = new V3().copy(o.w as any);
      for (let i = 0; i < 26; i++) {
        _s.lerpVectors(A, w, i / 26);
        parts.emit(
          K.MOTE,
          _s.x,
          _s.y,
          _s.z,
          0,
          0,
          0,
          rnd(0.06, 0.16),
          rnd(0.005, 0.009) * lerp(ship.rs, 1, (i / 26) * (n.foe ? foes.a : 1)),
          ...plasmaC((i / 26) * 1.2),
        );
      }
      if (!n.foe) return;
      foes.sparks(w, 18, plasmaC(0.2));
      fx.punch(0.22, 0.03, 0);
    });
  }
  // 擲出
  hurl(n: any, k: number, e = 1) {
    const lv = Math.floor(e + 1e-6);
    emit('weapon.fire', { id: 'lance' });
    if (ship.m >= 1) moves.play('fire', LANCE.hurl);
    ship.kick(1);
    // 段數越高越低沉、越響
    const [rate, gain] = [
      [1.12, 0.74],
      [1.12, 0.74],
      [1, 0.9],
      [0.9, 1.08],
    ][lv];
    sfx.own('lance_throw', { gain, rate, prio: lv > 2 }, () => {
      launch('antimatter');
      if (lv > 1) sfx.play('missile', { gain: 0.3 + 0.12 * lv, rate: 1.5 - 0.25 * lv });
    });
    if (lv > 2) sfx.give();
    fx.punch(0.24 + 0.2 * k + 0.16 * Math.max(0, lv - 1), 0, 0.04);
    if (lv > 1) {
      // 爆發：槍尖張開錐形震波，鏡頭一推，機體被後座力往後帶
      const A = ship.bow(),
        d = this.axis(A);
      this.ring(A, d, 10 * lv, 1.6, 1.4, 0.2, plasmaC(0.2, 0.8));
      motion.surge.v -= 1.6 * lv;
      if (!CALM) flight.fov += 3.5 * lv;
    }
    const g = (this.mesh = lances.get()),
      o0 = Math.max(1, pike.o.x), // 飛出去時槍頭維持展開
      F = n?.foe,
      a0 = ship.g.scale.x,
      dir = new V3(),
      fw = new V3(0, 0, -1),
      fold = (o: number, hot: number) => g.userData.set(o, hot),
      face = (d: any) => g.quaternion.setFromUnitVectors(fw, dir.copy(d).normalize());
    // 滿三段的那一擊閃一次黑白：瞄著敵機就在貫穿時，否則在星球上爆開時
    let inked = lv < 3;
    const flash = (w: any) => {
      if (!inked) inked = ink.fire(w) || true;
    };
    const trail = wake(lv, a0);
    let size = a0,
      crack: ReturnType<typeof crackle> | null = null;
    const o = range.by(
      'lance',
      () =>
        new Sim.Javelin(
          range,
          n,
          n
            ? null
            : ray(input.x, input.y)
                .d.clone()
                .applyQuaternion(foes.i as any),
          k,
          e,
          {
            land(_, w) {
              size = nearK(w);
              crack = crackle(o.hit!, lv);
              fx.punch(0.16, 0.035, 0);
              star(w, 0.34 * size);
              sfx.own('lance_drill', { gain: 1.1, prio: true, exact: true, at: w }, () =>
                sfx.play('rod', { gain: 0.9, prio: true, at: w }),
              );
            },
            pierce(w, i) {
              sfx.own('lance_pierce', { gain: 1, prio: true, rate: Math.min(1.4, 0.96 + 0.06 * (i - 1)), at: w }, null);
              star(w, 0.5 * foes.a);
              if (F) flash(w);
              fx.punch(0.2, 0.045, 0);
            },
            burst(j) {
              boom(1);
              flash(toWorld(j.hit));
              jet(j.hit, 1.1 + 0.7 * k, 0.8 * size, SPIT);
              pillar(j.hit!, lv, k);
            },
            crack: p => jetPuff(toWorld(p), 0.4, SPIT),
          },
        ),
    );
    // 這兩顆錄音的爆點不在開頭，要提早放：引爆在第 0.08 秒，接槍的「喀鏘」在第 0.364 秒
    let rung = false,
      caught = false;
    const boom = (x: number) => {
      if (rung || (1 - x) * ARMS.lance.stick > 0.08) return;
      rung = true;
      const at = toWorld(o.hit);
      sfx.own('lance_blast', { gain: 1.1, prio: true, exact: true, at }, () =>
        sfx.play('erupt', { gain: 1, rate: 1.12, prio: true, at }),
      );
      sfx.give();
    };
    // 飛出去：剛離手時整支槍拉長成一道光，後面拖著螺旋光帶；兩側留下音爆環
    let gone = 0,
      rings = 0;
    const fly = (dt: number) => {
      const P = new V3().copy(o.P as any),
        L = new V3().copy(o.L as any),
        end = F || !n ? Math.max(0.12, foes.a) : nearK(o.w),
        z = lerp(a0, end, o.grow);
      gone += dt;
      g.scale.set(z, z, z * (1 + 0.8 * (1 - sstep(0.02, 0.12, gone))));
      if (P.distanceToSquared(L) > 1e-10) face(_s.subVectors(P, L));
      fold(o0, 0.8);
      g.position.copy(P);
      trail(P, z);
      lance.flames(
        _s
          .copy(P)
          .addScaledVector(dir, 0.34 * z)
          .clone(),
        dir,
        z,
        2 + lv,
        0.8 * lerp(0.25, 1, side(P, dir)),
        heat(e),
        0.5,
      );
      if (lv > 1 && rings < lv && gone > 0.025 + 0.045 * rings) {
        rings++;
        shock(P, dir, 0.03 * z, (0.1 + 0.035 * rings) * z, 0.24, rings % 2 ? 0 : 1, 0.6);
      }
      for (let i = dt * 60 * (1 + lv); i > 0; i--)
        if (Math.random() < i) {
          const v = rvec(0.12 * z);
          parts.emit(
            K.MOTE,
            P.x,
            P.y,
            P.z,
            v.x,
            v.y,
            v.z,
            rnd(0.15, 0.4),
            rnd(0.004, 0.008) * z,
            ...plasmaC(rnd(0, 1.2)),
          );
        }
      if (o.st === 'back') size = z;
    };
    // 插在地上：越鑽越深、裂縫往外噴火花，最後一瞬間往下一沉
    const stick = (dt: number) => {
      const x = o.x,
        w = toWorld(o.hit),
        j = 0.004 * x * x * size;
      boom(x);
      fold(lerp(o0, Math.max(o0, 2), x), 0.4 + 0.6 * x * x);
      face(w.clone().negate());
      g.scale.setScalar(size);
      g.position
        .copy(w)
        .multiplyScalar(1 + size * lerp(0.14, 0.04, x))
        .add(_s.set(rnd(-j, j), rnd(-j, j), rnd(-j, j)));
      for (let i = dt * (18 + 130 * x * x); i > 0; i--) if (Math.random() < i) jetPuff(w, (0.2 + 0.4 * x) * size, SPIT);
      crack!(x);
      lance.flames(w.clone().multiplyScalar(1 - 0.05 * size), dir, size, 2 + lv, 0.5 + 0.7 * x, 0.6 + 1.2 * x, 0.5);
      fx.shake = Math.max(fx.shake, 0.05 + 0.12 * x * x);
    };
    // 轉著飛回手上
    const back = (dt: number) => {
      const x = o.x,
        y = x * x * (3 - 2 * x);
      if (!caught && (1 - x) * ARMS.lance.back <= 0.364) {
        caught = true;
        sfx.own('lance_catch', { gain: 0.8, prio: true, exact: true }, null);
      }
      fold(o0 * (1 - y), 0.5 * (1 - x));
      g.position.copy(o.P as any);
      g.scale.setScalar(lerp(size, ship.g.scale.x, y));
      g.quaternion.slerpQuaternions(g.quaternion, ship.g.quaternion, x * x);
      g.rotateX(dt * 26 * (1 - x));
    };
    const fn = (dt: number) => {
      const st = o.st;
      if (o.advance(dt, size)) {
        if (st === 'go') fly(dt);
        else if (o.st === 'in') stick(dt);
        else back(dt);
        return;
      }
      this.home();
      if (o.done === 'hit') {
        rack.clack(1);
        emit('lance.back', {});
      }
      return false;
    };
    this.out = fn;
    entities.push(fn);
  }
  // 蓄力中噴射：整台機甲跟著槍衝出去
  rush() {
    const n = this.aim(),
      k = Math.max(0.25, this.k),
      e = this.e;
    this.cancel();
    this.cd = 0.3;
    emit('weapon.fire', { id: 'lance' });
    blade.spear(n, k, e);
    return true;
  }
})();
