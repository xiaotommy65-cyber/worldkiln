/* ───────────── 光刃：機甲衝到星球面前揮刀，再彈回原位 ─────────────
   連按最多接成三刀：右下、左下、橫斬。第三刀最長，會砍穿地核。
   刀痕是彎的：沿著 n→E1 掃過去，同時往 E2 鼓出一點，看起來才像揮出來的。 */
import { emit } from './bus';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { PI, V3, clamp, lerp, rnd, rvec, sstep } from './core';
import { game } from './state';
import { NOISE } from './glsl';
import { GLOW, camera, scene, setStage } from './render';
import { U } from './planet';
import { K, burst, fx, parts, toLocal, toWorld } from './fx';
import { swarm } from './swarm';
import { plasmaC } from './plasma';
import { ink } from './ink';
import { pillar } from './pillar';
import { rig, univ } from './universe';
import { moves } from './moves';
import { HIT, entities, nearK, range, shrink } from './range';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { flight } from './flight';
import { camAxes, jet, jetPuff, launch } from './weapons';
import { foes } from './foes';
import { sfx } from './sound';
import { aimAt, hitAt, input, ray } from './input';

export const crescent = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1, 56, 6).translate(0.5, 0.5, 0),
  new THREE.ShaderMaterial({
    ...GLOW,
    side: THREE.DoubleSide,
    uniforms: {
      W: { value: new V3() },
      E1: { value: new V3() },
      E2: { value: new V3() },
      uH: { value: 0.6 },
      uHead: { value: 0 },
      uA: { value: 0 },
      uTime: U.uTime,
    },
    vertexShader: `uniform vec3 W,E1,E2;uniform float uH;varying vec2 q;void main(){q=position.xy;float f=mix(-uH,uH,q.x),t=pow(max(sin(q.x*3.14159),0.),.7);vec3 p=normalize(W*cos(f)+E1*sin(f)+E2*.7*(1.-cos(f)))*(1.012+q.y*t*.17)-E2*q.y*t*.30*(uH+.35);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `precision highp float;varying vec2 q;uniform float uHead,uA,uTime;${NOISE}void main(){float b=uHead-q.x,a=step(0.,b)*exp(-max(b,0.)*2.6),n=vn(vec3(q.x*9.-uTime*3.,q.y*26.,uTime*2.)),e=exp(-q.y*9.);
  vec3 c=vec3(1.7,2.7,2.5)*e+vec3(.25,1.9,1.6)*pow(1.-q.y,1.6)*(.15+.6*n)+vec3(2.,2.6,2.4)*exp(-abs(b)*42.)*(1.-q.y);gl_FragColor=vec4(c*a*uA*.62,1.);}`,
  }),
);
setStage(crescent, 6, true);
/* 刀光：刀身這一瞬間掃過的面。位置記成「相對鏡頭」，飛行時才不會被甩在後面；兩幀之間用刀的方向補五格，快刀也是圓弧而不是折線 */
export const swoosh = new (class {
  declare n: number;
  declare P: Float32Array;
  declare A: Float32Array;
  declare L: any[];
  declare m: Mesh3;
  declare b: V3;
  declare d: V3;
  constructor(n = 72) {
    const g = new THREE.BufferGeometry(),
      I: any[] = [],
      S = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      S[i * 2 + 1] = 1;
      if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    }
    this.n = n;
    this.P = new Float32Array(n * 6);
    this.A = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.A, 1));
    g.setAttribute('aS', new THREE.BufferAttribute(S, 1));
    g.setIndex(I);
    this.L = [];
    this.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...GLOW,
        side: THREE.DoubleSide,
        uniforms: { uK: { value: 1 } },
        vertexShader: `attribute float aA,aS;varying float a,s;void main(){a=aA;s=aS;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
        fragmentShader: `varying float a,s;uniform float uK;void main(){float k=max(a,0.),e=smoothstep(.86,1.,s)*(1.-smoothstep(.985,1.,s)*.4);gl_FragColor=vec4((vec3(.10,.95,.82)*s*s*.55*k+vec3(1.3,2.3,2.1)*e*k)*k*uK,1.);}`,
      }),
    );
    this.m.frustumCulled = false;
    this.m.renderOrder = 6.5;
    this.m.visible = false;
    this.b = new V3();
    this.d = new V3();
    scene.add(this.m);
  }
  update(rd: number) {
    const L = this.L,
      c = moves.cur,
      T = 0.15;
    for (const o of L) o.t += rd;
    while (L.length && L[0].t > T) L.shift();
    if (
      rd > 0 &&
      (moves.flow() > 0.3 || (c?.id === 'cut' && moves.t > c.i * 0.9 && moves.t < c.i + c.w + 0.1)) &&
      ship.m >= 1 &&
      cockpit.k < 0.5
    ) {
      const b = ship.on(19, 0, -0.035, 0).sub(camera.position),
        d = ship.on(19, 0, -0.258, 0).sub(camera.position).sub(b),
        q = L[L.length - 1];
      if (q && moves.t > rd)
        for (let i = 1; i < 6; i++) {
          const u = i / 6;
          L.push({
            b: q.b.clone().lerp(b, u),
            d: q.d
              .clone()
              .lerp(d, u)
              .setLength(lerp(q.d.length(), d.length(), u)),
            t: rd * (1 - u),
          });
        }
      L.push({ b, d, t: 0 });
      while (L.length > this.n) L.shift();
    }
    this.m.visible = L.length > 2;
    if (!this.m.visible) return;
    L.forEach((o, i) => {
      o.b.toArray(this.P, i * 6);
      this.d
        .copy(o.b)
        .add(o.d)
        .toArray(this.P, i * 6 + 3);
      this.A[i * 2] = this.A[i * 2 + 1] = (1 - o.t / T) * Math.min(1, i / 4);
    });
    const g = this.m.geometry;
    g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = true;
    g.setDrawRange(0, (L.length - 1) * 6);
  }
})();
export const blade = new (class extends Sim.Sabre {
  _w = new V3();
  _m = new THREE.Matrix4();
  _q = new THREE.Quaternion();
  STOP = [0.045, 0.055, 0.11]; // 命中時停頓多久：第三刀最重
  lv = 0; // 長槍突刺時蓄到第幾段
  turn = 0; // 第幾輪：被打斷後馬上又出刀時，舊的那一輪要自己停掉
  dt = 0;
  dz = 0.17;
  f0 = 0;
  swept = null as any;
  p1 = new V3();
  _p = new V3();
  _v = new V3();
  constructor() {
    super(range, {
      can: kind =>
        game.mode === 'play' &&
        (kind === 'chase' ? rig.mode !== 'warp' : ['orbit', 'flight'].includes(rig.mode)) &&
        (kind === 'step' || !(ship.stun > 0)),
      get dashing() {
        return flight.slip > 0;
      },
      axes: () => camAxes() as [V3, V3],
      swing(A) {
        const { c, in: i, sw: w } = A;
        if (A.kind === 'thrust') moves.play('lunge', { i, w });
        else {
          emit('weapon.fire', { id: 'blade' });
          moves.play('cut', { c, i, w });
        }
        if (!c) launch('blade');
      },
      slash(A) {
        crescent.visible = true;
        emit('blade.hit', { step: A.c });
      },
      scratch(n) {
        if (Math.random() < 0.3) jetPuff(toWorld(n), 0.7);
      },
      land(A) {
        const h = HIT.slash,
          n = blade.n;
        h.waves.forEach((o: any) => fx.wave(n, shrink.wave(o)));
        fx.light(n, shrink.light(h.light));
        burst(toWorld(n), { ...shrink.fx(h.fx), axis: toWorld(A.E1) });
        swarm.hit(toWorld(n), 120, 1.6 * range.fine, 1.1 * range.fine, [1.2, 2.5, 2.2]);
        fx.punch([0.6, 0.7, 1.05][A.c], blade.STOP[A.c], ...(h.punch.slice(2) as [any, any]));
        sfx.play('asteroid', { gain: 0.55, rate: 1.35 });
      },
      clash(A) {
        const m = foes.cut,
          a = foes.a,
          T = new V3().copy(blade.T as any);
        m.position.copy(T).addScaledVector(blade._w.subVectors(camera.position, T).normalize(), 0.08 * a);
        m.quaternion.copy(camera.quaternion);
        m.rotateZ(A.S.a + (A.c === 1 ? 0 : PI));
        m.scale.setScalar(0.34 * a);
        m.visible = true;
        foes.cutT = 0;
        emit('blade.hit', { step: A.c });
        fx.punch([0.36, 0.42, 0.7][A.c], blade.STOP[A.c], 0.03, [0.6, 1, 0.95]);
        foes.sparks(T, 40, [1.6, 3.4, 3.1]);
      },
      thrust(A) {
        emit('blade.thrust', {});
        if (!blade.far) {
          pillar(blade.n, blade.lv);
          if (blade.lv > 2) ink.fire(toWorld(blade.n));
          return jet(blade.n, 0.9, 0.7 * nearK(toWorld(blade.n)), plasmaC(0.4));
        }
        fx.punch(0.75, A.foe ? 0.1 : 0, 0.05);
        foes.sparks(blade.T, A.foe ? 60 : 0, plasmaC(0.2, 1.4));
      },
      crack: p => jetPuff(toWorld(p), 0.4, blade.act?.kind === 'thrust' ? plasmaC(0.4) : undefined),
      rest() {
        crescent.visible = false;
      },
    });
  }
  ready() {
    return (
      ship.mech &&
      ship.m >= 1 &&
      game.mode === 'play' &&
      (rig.mode === 'orbit' || (rig.mode === 'flight' && univ.focus && camera.position.length() < 2.2)) &&
      !ship.stun &&
      game.time > 0
    );
  }
  go() {
    if (this.chain()) return true;
    const f = foes.find(...(aimAt() as [number, number]), 1.6);
    if (
      f &&
      ship.mech &&
      ship.m >= 1 &&
      game.mode === 'play' &&
      !ship.stun &&
      game.time > 0 &&
      (rig.mode === 'orbit' || rig.mode === 'flight')
    ) {
      input.down = false;
      this.hunt(f, 0);
      this.begin();
      return true;
    }
    if (!this.ready()) return false;
    const [x, y] = aimAt(),
      h = hitAt(x, y) || camera.position.clone().normalize();
    input.down = false;
    this.n.copy(toLocal(h));
    this.stroke(0);
    this.begin();
    return true;
  }
  begin() {
    const n = ++this.turn;
    entities.push((dt: number) => {
      if (n !== this.turn || !range.by('blade', () => this.step(dt))) return false;
      this.paint();
    });
  }
  // 長槍突刺；n 是空的就往前衝一段
  spear(n: any, k: number, e = 1) {
    this.lv = Math.floor(e + 1e-6);
    const r = ray(input.x, input.y);
    this.lunge(
      n,
      k,
      e,
      rig.mode === 'orbit' || camera.position.length() < 2.2,
      r.o.clone().addScaledVector(r.d, 2.6 * foes.a),
    );
    this.begin();
  }
  override break() {
    super.break();
    moves.stop('cut');
  }
  // 刀光沿著刀痕掃過去
  paint() {
    const A = this.act,
      x = A!.t - A!.in;
    if (A!.kind !== 'step' || x < 0) return;
    const u = crescent.material.uniforms,
      h = A!.S.h,
      y = clamp(x / A!.sw, 0, 1);
    u.W.value.copy(toWorld(this.n));
    u.E1.value.copy(toWorld(A!.E1));
    u.E2.value.copy(toWorld(A!.E2));
    u.uH.value = h;
    u.uHead.value = y + Math.max(0, x - A!.sw) * 0.8;
    u.uA.value = 1 - sstep(A!.sw, A!.sw + 0.34, x);
    if (this.swept === A) return;
    if (y >= 1) this.swept = A; // 刀尖走完了
    const w = toWorld(this.at(lerp(-h, h, y)));
    parts.emit(K.GLOW, w.x * 1.03, w.y * 1.03, w.z * 1.03, 0, 0, 0, 0.05, 0.1, 0.7, 1.5, 1.3);
    fx.shake = Math.max(fx.shake, 0.3);
  }
  // 把艦體從鏡頭旁的位置拉到星球面前；k 是拉過去的程度
  place(o: any, s: number) {
    if (this.act && !this.act.foe && !this.act.air) this.far = false;
    if (this.far) {
      if (!this.act) {
        this.rush = 0;
        this.k = Math.max(0, this.k - this.dt / (this.fast ? 0.18 : 0.38));
        if (!this.k) this.far = this.fast = false;
      }
      if (this.k <= 0) return;
      const k = this.act ? this.k : this.k * this.k * (3 - 2 * this.k),
        a = foes.a,
        w = this._w.subVectors(camera.position, this.T as any).normalize(),
        y = new V3(0, 1, 0).applyQuaternion(camera.quaternion),
        x = y.clone().cross(w).normalize();
      this._q.setFromRotationMatrix(this._m.makeBasis(x, y.crossVectors(w, x), w));
      o.g.quaternion.slerp(this._q, k);
      o.g.position.lerp(
        w
          .multiplyScalar(
            // 突刺時從目標前面一路穿到後面
            (this.dz =
              this.act?.kind === 'thrust'
                ? lerp(0.36, -0.22, sstep(-0.05, 0.13, this.act.t - this.act.in))
                : this.act
                  ? 0.17
                  : this.dz) * a,
          )
          .add(this.T)
          .addScaledVector(x, 0.05 * a),
        k,
      );
      return;
    }
    if (!this.act) {
      this.rush = this.k > 0.12 ? 0.75 : 0;
      this.k = Math.max(0, this.k - this.dt / (this.fast ? 0.2 : 0.44));
      if (!this.k) this.fast = false;
    }
    if (this.k <= 0) return;
    const A = this.act,
      x = A ? A.t - A.in : 0,
      alt = Math.max(0.05, camera.position.length() - 1),
      k = A ? this.k : this.k * this.k * (3 - 2 * this.k),
      f = A ? (x < 0 ? -A.S.h : lerp(-A.S.h, A.S.h, sstep(0, A.sw + 0.12, x))) * 0.55 : this.f0 || 0;
    if (A) this.f0 = f;
    const p = A ? this.at(f) : this.n,
      w = toWorld(p),
      R = 1 + Math.min(0.27, alt * 0.34),
      z = w.clone(),
      cu = new V3(0, 1, 0).applyQuaternion(camera.quaternion),
      X = cu.cross(z).normalize(),
      Y = new V3().crossVectors(z, X);
    this._q.setFromRotationMatrix(this._m.makeBasis(X, Y, z));
    o.g.quaternion.slerp(this._q, k);
    o.g.position.lerp(w.multiplyScalar(R).addScaledVector(Y, -0.02), k);
    const l = o.g.position.length();
    if (l < R * 0.96) o.g.position.setLength(R * 0.96);
    o.g.scale.setScalar(lerp(s, Math.min(1.25, alt * 0.62), k));
    if (this.rush && this.dt > 0)
      // 突進時沿著路徑留下細線：速度方向就是移動方向，畫出來才是線而不是圓點
      for (let i = 0; i < 5; i++) {
        const z = o.g.scale.x,
          g = this._p.copy(rvec(0.07 * z)).add(o.g.position),
          v = this._v
            .copy(o.g.position)
            .sub(this.p1)
            .multiplyScalar(0.22 / this.dt);
        if (v.lengthSq() > 9) break;
        g.addScaledVector(v, -Math.random() * this.dt * 4);
        parts.emit(K.MOTE, g.x, g.y, g.z, v.x, v.y, v.z, rnd(0.1, 0.26), rnd(0.002, 0.005) * z, 0.7, 1.9, 1.8);
      }
    this.p1.copy(o.g.position);
  }
})();
