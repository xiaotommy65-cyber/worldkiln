/* ───────────── 13 蓄力長槍 ─────────────
   按住：側身蓄力，分三段、共約三秒；放開：擲出，貫穿敵人後插進星球，約一秒後從內部引爆，再飛回手上。
   第一段光點從四周被吸過來；第二段光流繞著槍身往前捲；第三段遠處的光也匯進槍尖，擲出去會貫穿整顆星球。
   顏色一律照「窯火升溫」：暗紅 → 橘金 → 白金，由 hotC() 依溫度算，白色只留給槍尖。
   輕點：短刺。蓄力中噴射（機甲）：連人帶槍突刺，動作在 blade.ts 的 thrust。
   擲出去的槍不在手上，要等它飛回來才能再用。 */
import { emit } from './bus';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { CALM, PI, TAU, TUNE, V3, lerp, rnd, rvec, sstep, tangent } from './core';
import { game } from './state';
import { RAMP } from './glsl';
import { GLOW, camera, post, setStage } from './render';
import { K, fx, parts, toLocal, toWorld } from './fx';
import { Pool } from './pool';
import { rig } from './universe';
import { moves } from './moves';
import { motion } from './motion';
import { mecha } from './mecha';
import { ARMS, entities, nearK, range, run } from './range';
import { ship } from './ship';
import { flight } from './flight';
import { pike } from './pike';
import { rack } from './rack';
import { WEAPONS, _s, camAxes, jet, jetPuff, toScreen, launch } from './weapons';
import { blade } from './blade';
import { foes, whereIs } from './foes';
import { sfx } from './sound';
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
// 窯火的顏色：和著色器的 hot() 同一條曲線，t 是溫度（0.3 暗紅、0.6 橘紅、0.85 金黃、1.05 白金）
const hotC = (t: number, k = 1) => {
  const a = sstep(0.02, 0.4, t) * 1.3,
    b = sstep(0.3, 0.75, t) * 2.1,
    c = sstep(0.72, 1.08, t) * 3.4;
  return [(a + 1.15 * b + c) * k, (0.075 * a + 0.42 * b + 0.85 * c) * k, (0.008 * a + 0.05 * b + 0.5 * c) * k];
};
/* 飛在外面的那支槍：和手上的是同一支（pike.ts），槍尖朝 -Z */
export const lances = new Pool(() => pike.loose());

/* 蓄力的光流：幾條連續的光帶，每幀沿曲線重算位置、永遠面向鏡頭，著色器在上面推著一節一節的光往槍尖跑。
   前兩條繞著槍身（第二段），其餘從遠處彎進來（第三段） */
const strands = new (class {
  declare P: Float32Array;
  declare n: number;
  declare seg: number;
  declare u: any;
  declare m: Mesh3;
  declare a: V3;
  declare b: V3;
  declare c: V3;
  declare d: V3;
  constructor(n = 9, seg = 44) {
    const g = new THREE.BufferGeometry(),
      N = n * (seg + 1) * 2,
      Q = new Float32Array(N * 3),
      I: any[] = [];
    this.P = new Float32Array(N * 3);
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i <= seg; i++)
        for (const e of [-1, 1]) {
          Q.set([i / seg, e, j], k * 3);
          if (i < seg && e < 0) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
          k++;
        }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aQ', new THREE.BufferAttribute(Q, 3));
    g.setIndex(I);
    this.n = n;
    this.seg = seg;
    this.u = { uT: { value: 0 }, uA: { value: new THREE.Vector2() } };
    this.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...GLOW,
        side: THREE.DoubleSide,
        uniforms: this.u,
        vertexShader: `attribute vec3 aQ;varying vec3 q;void main(){q=aQ;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float;varying vec3 q;uniform float uT;uniform vec2 uA;${RAMP}void main(){float s=q.x,far=step(1.5,q.z),e=1.-q.y*q.y,h=fract(q.z*.618),
  x=pow(s,mix(1.,2.2,far))*mix(1.6,1.3,far)-uT*mix(2.1,1.7,far)-h,f=fract(x),p=pow(f,3.)*smoothstep(1.,.9,f), // 每一節光：前緣亮、尾巴拖長
  a=mix(uA.x*smoothstep(0.,.25,s),uA.y*smoothstep(0.,.3,s),far)*smoothstep(1.,.93,s);
  gl_FragColor=vec4(hot(mix(mix(.48,.24,far),.88,s*mix(1.,s,far))+p*.12)*a*e*e*(.10+1.15*p)*mix(.62,.8,far),1.);}`,
      }),
    );
    setStage(this.m, 6, true);
    this.a = new V3();
    this.b = new V3();
    this.c = new V3();
    this.d = new V3();
  }
  // at(j, s, out)：第 j 條在 s 處的位置；wd(j, s)：半寬
  draw(from: number, to: number, at: any, wd: any) {
    const { P, seg, a, b, c, d } = this;
    for (let j = 0; j < this.n; j++)
      for (let i = 0; i <= seg; i++) {
        const k = (j * (seg + 1) + i) * 6;
        if (j < from || j >= to) {
          P.fill(0, k, k + 6);
          continue;
        }
        const s = i / seg;
        at(j, s, a);
        at(j, Math.min(1, s + 0.02), b);
        if (i === seg) (at(j, 0.98, c), b.copy(a).multiplyScalar(2).sub(c));
        d.subVectors(b, a).cross(c.subVectors(camera.position, a)).normalize().multiplyScalar(wd(j, s));
        P[k] = a.x - d.x;
        P[k + 1] = a.y - d.y;
        P[k + 2] = a.z - d.z;
        P[k + 3] = a.x + d.x;
        P[k + 4] = a.y + d.y;
        P[k + 5] = a.z + d.z;
      }
    this.m.geometry.attributes.position.needsUpdate = true;
  }
})();

export const lance = new (class extends Sim.Charge {
  w = 0; // 側身的程度（平滑過的）
  hush = 0; // 周圍壓暗多少
  open = 0; // 背翼張開多少
  low: any = null; // 第三段的低頻聲
  out: any = null; // 飛在外面的那一支
  mesh: any = null;
  cd = 0;
  snd: any = null;
  get busy() {
    return this.on || !!this.sq || !!this.out || this.cd > 0 || !!blade.act;
  }
  override begin() {
    if (this.busy) return false;
    super.begin();
    return true;
  }
  // 蓄力中被打中
  override jolt() {
    if (!super.jolt()) return false;
    foes.sparks(ship.bow(), 20, hotC(0.6));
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
    if (lit) U.uTipC.value.set(...hotC(0.45 + 0.2 * e, 0.35 + 0.22 * e));
    if (q) U.uTipC.value.set(...hotC(1.05, 0.12));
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
    if (!this.on) strands.m.visible = false;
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
        z = ship.g.scale.x;
      parts.emit(K.GLOW, A.x, A.y, A.z, 0, 0, 0, 0.05, 0.026 * z, ...(hotC(1.1, 0.8) as [any, any, any]));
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
  /* 蓄力的光：每一段多一層，越靠近槍尖越熱。數量照畫質倍率，手機再減半 */
  charge(dt: number) {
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
        ...(hotC(rnd(0.3, 0.42) + 0.08 * e) as [any, any, any]),
      );
    });
    const ax = this.axis(A);
    // 第二段：兩道光流繞著槍身往前捲；第三段：遠處的長光流彎進槍尖，越近越快、越熱
    if (e > 1) {
      const u = tangent(ax),
        w = new V3().crossVectors(ax, u),
        x = Math.min(1, e - 1),
        y = Math.max(0, e - 2),
        [rt, up] = camAxes(),
        J = input.touch ? 4 : 7;
      strands.u.uT.value = this.t * (1 + 0.25 * x);
      strands.u.uA.value.set(sstep(0, 0.35, x), sstep(0, 0.6, y));
      strands.m.visible = true;
      strands.draw(
        0,
        y > 0 ? 2 + J : 2,
        (j: number, s: number, o: any) => {
          if (j < 2) {
            const q = s * 10 - this.t * 7 + j * PI,
              r = (0.05 * (1 - s * 0.75) * sstep(0, 0.12, s) + 0.004) * z;
            return o
              .copy(A)
              .addScaledVector(ax, -0.42 * z * (1 - s))
              .addScaledVector(u, Math.cos(q) * r)
              .addScaledVector(w, Math.sin(q) * r);
          }
          const g = ((j - 2) / J) * TAU + 0.4 + 0.5 * Math.sin(j * 7.3) + this.t * 0.18,
            r = Math.pow(1 - s, 1.35) * (0.95 + 0.3 * Math.sin(j * 4.1)) * z,
            c = Math.sin(s * PI) * (0.16 + 0.07 * Math.sin(j * 5.7)) * z;
          return o
            .copy(A)
            .addScaledVector(rt, Math.cos(g) * r - Math.sin(g) * c)
            .addScaledVector(up, Math.sin(g) * r + Math.cos(g) * c);
        },
        (j: number, s: number) =>
          (j < 2 ? 0.0075 + 0.003 * x : 0.004 + 0.0075 * Math.sin(Math.min(1, s * 1.15) * PI)) * z,
      );
      if (!CALM) fx.shake = Math.max(fx.shake, 0.09 * y);
    }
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
      (0.022 + 0.022 * Math.min(1, e) - 0.006 * Math.max(0, e - 1)) * z,
      ...(hotC(0.5 + 0.19 * e, 0.9) as [any, any, any]),
    );
    fx.shake = Math.max(fx.shake, 0.05 * this.k);
    // 升段：鏘
    if (!this.rise()) return;
    const lv = this.lv;
    if (lv < 2) foes.sparks(A, 12, hotC(0.6, 0.7));
    if (lv > 1) this.ring(A, ax, 34, 1.5, 0, 0.26, hotC(0.5 + 0.05 * lv, 0.6));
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
          2.6,
          1.8,
          1,
        );
      }
      if (!n.foe) return;
      foes.sparks(w, 18);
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
      this.ring(A, d, 26 + 8 * lv, 2.3, 0.8, 0.2, hotC(0.66, 0.6));
      this.ring(A, d, 10 * lv, 1.1, 2, 0.26, hotC(0.5, 0.7));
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
    let spin = 0,
      size = a0;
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
              sfx.own('lance_drill', { gain: 1.1, prio: true, exact: true, at: w }, () =>
                sfx.play('rod', { gain: 0.9, prio: true, at: w }),
              );
            },
            pierce: (w, i) =>
              sfx.own('lance_pierce', { gain: 1, prio: true, rate: Math.min(1.4, 0.96 + 0.06 * (i - 1)), at: w }, null),
            burst(j) {
              boom(1);
              jet(j.hit, 1.1 + 0.7 * k, 0.8 * size);
            },
            crack: p => jetPuff(toWorld(p), 0.4),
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
    // 飛出去：螺旋航跡，剛離手時白金，慢慢冷成橘再轉暗紅；段數越高越粗、留越久
    const fly = () => {
      const P = new V3().copy(o.P as any),
        L = new V3().copy(o.L as any),
        end = F || !n ? Math.max(0.12, foes.a) : nearK(o.w);
      g.scale.setScalar(lerp(a0, end, o.grow));
      if (P.distanceToSquared(L) > 1e-10) face(_s.subVectors(P, L));
      fold(o0, 0.8);
      g.position.copy(P);
      const z = g.scale.x,
        c = Math.min(10 + 8 * lv, Math.ceil((P.distanceTo(L) / 0.03) * (1 + 0.6 * lv))),
        u = tangent(dir),
        w = new V3().crossVectors(dir, u);
      for (let i = 0; i < c; i++) {
        const a = (spin += 0.42) + (i % 2) * PI,
          r = i % 3 ? (0.012 + 0.012 * lv) * z : 0;
        _s.lerpVectors(L, P, i / c)
          .addScaledVector(u, Math.cos(a) * r)
          .addScaledVector(w, Math.sin(a) * r);
        parts.emit(
          K.TRAIL,
          _s.x,
          _s.y,
          _s.z,
          0,
          0,
          0,
          rnd(0.2, 0.4) + 0.22 * lv,
          rnd(0.006, 0.01) * z * (1 + 0.18 * lv),
          ...(hotC(r ? 0.82 : 1, 0.8) as [any, any, any]),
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
      for (let i = dt * (18 + 130 * x * x); i > 0; i--) if (Math.random() < i) jetPuff(w, (0.2 + 0.4 * x) * size);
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
        if (st === 'go') fly();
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
