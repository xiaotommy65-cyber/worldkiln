/* ───────────── 9–12 號武器：旋管機砲、地殼震盪樁、日冕導流錨、自律獵機群 ─────────────
   共用的小零件：armPart（樁與獵機的外殼）、tracers（曳光彈，機砲與獵機共用同一池）、spit（一小發打在地面的火星）。
   每把武器各有一個持續效果函式；同一把武器連續開火時沿用同一個，不會愈疊愈多。 */
import { loft } from './facet';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { PI, TAU, V3, clamp, lerp, rnd, rvec, sstep, tangent } from './core';
import { RAMP } from './glsl';
import { GLOW, SUN, camera, fxTex, scene, setStage } from './render';
import { U } from './planet';
import { K, _q, burst, fx, parts, rocks, toWorld } from './fx';
import { Crowd, PICK, SKIP } from './crowd';
import { Pool } from './pool';
import { rig } from './universe';
import { mecha } from './mecha';
import { ARMS, deny, entities, hold, nearK, range, run, shrink } from './range';
import { ship } from './ship';
import { _s, dirt, jet, launch } from './weapons';
import { foes, whereIs } from './foes';
import { sfx } from './sound';
import { aimAt, hitAt, input } from './input';
import { ui } from './ui';
import { clock } from './loop';

const ARM_F = `precision highp float;varying vec3 vW;varying float vM;uniform vec3 uSunW,uSunC;${RAMP}
void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),v=normalize(cameraPosition-vW),u=normalize(vW);int m=int(vM+.5);if(m==4){gl_FragColor=vec4(hot(.86)*.55,1.);return;}if(m==5){gl_FragColor=vec4(.55,1.5,1.7,1.);return;}
 vec3 c=m==0?vec3(.56,.555,.525):m==1?vec3(.05,.075,.07):m==2?vec3(.30,.305,.31):m==3?vec3(.70,.165,.018):vec3(.06,.34,.27);float d=max(dot(n,uSunW),0.),b=max(-dot(n,u),0.),h=pow(max(dot(n,normalize(uSunW+v)),0.),m==2?60.:26.),f=pow(1.-max(dot(n,v),0.),3.);
 gl_FragColor=vec4(c*(uSunC*d*1.55+.10+b*vec3(.20,.24,.28)+.10*max(dot(n,v),0.))+uSunC*h*(m==2?1.1:.32)*step(0.,dot(n,uSunW))+f*vec3(.10,.13,.15),1.);}`;
// 外殼：add 收幾何、材質編號（0 石白 1 石墨 2 鋼 3 橘漆 4 熾熱 5 噴口 6 窯綠）與位置
function armPart(build: any) {
  const P: any = [],
    M: any = [],
    m4 = new THREE.Matrix4(),
    e = new THREE.Euler(),
    q = new THREE.Quaternion(),
    v = new V3(),
    one = new V3(1, 1, 1),
    add = (g: any, m: any, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      if (g.index) g = g.toNonIndexed();
      m4.compose(new V3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one);
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(m4);
        P.push(v.x, v.y, v.z);
        M.push(m);
      }
    };
  build(
    add,
    (m: any, S: any, ...a: any) => add(loft(S), m, ...a),
    (a: any, b: any, h: any, n = 12) => new THREE.CylinderGeometry(a, b, h, n),
  );
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 1));
  return g;
}
// 一小發打在地面的火星與煙；r 是彈孔大小
function spit(w: any, r: number) {
  const s = nearK(w);
  for (let i = 0; i < 5; i++) {
    const d = rvec(0.42).addScaledVector(w, rnd(0.3, 1.15)).multiplyScalar(s);
    parts.emit(K.SPARK, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.25, 0.7), rnd(0.003, 0.006), 4.6, 2.4, 0.7);
  }
  const puff = (kind: number, v: number, life: number, size: number, c: any) =>
    parts.emit(
      kind,
      w.x * 1.004,
      w.y * 1.004,
      w.z * 1.004,
      w.x * v * s,
      w.y * v * s,
      w.z * v * s,
      life,
      r * size * s,
      ...(c as [any, any, any]),
    );
  puff(K.FIRE, 0.2, rnd(0.16, 0.3), 2.1, [2.8, 1.25, 0.35]);
  if (Math.random() < 0.35) puff(K.SMOKE, 0.16, rnd(0.6, 1.3), 2.4, [0.055, 0.046, 0.042]);
}

/* 曳光彈：頭亮尾暗的短線。離鏡頭越遠畫得越粗，畫面上才一直看得到 */
const tracers = {
  logic: new Sim.Tracers(range),
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  up: new V3(0, 1, 0),
  s: new V3(),
  d: new V3(),
  tick: 0,
  mesh: new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.55, 0.18, 1, 6, 1, true).translate(0, -0.5, 0),
    new THREE.ShaderMaterial({
      ...GLOW,
      vertexShader: `varying float t;varying vec3 vN,vV;void main(){t=position.y+1.;mat4 M=modelMatrix*instanceMatrix;vec4 w=M*vec4(position,1.);vN=normalize(mat3(M)*vec3(normal.x,0.,normal.z));vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying float t;varying vec3 vN,vV;${RAMP}void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),1.5);gl_FragColor=vec4(hot(.30+.75*t*t)*f*t*t*1.1,1.);}`,
    }),
    Sim.Tracers.MAX,
  ),
  run: (dt: any) => tracers.step(dt),
  step(dt: number) {
    const M = this.mesh,
      on = this.logic.step(dt);
    let k = 0;
    for (const o of this.logic.list) {
      const d = this.d.subVectors(o.w, o.A),
        l = d.length() || 1e-6;
      d.divideScalar(l);
      const c = o.p.distanceTo(camera.position),
        r = o.size * clamp(c * (0.003 + 0.0008 * Math.min(2, c)), 0.0002, 0.012),
        len = Math.min(l * o.x, Math.min(0.34, l * 0.26) * o.size);
      this.m.compose(
        o.p as unknown as V3,
        this.q.setFromUnitVectors(this.up, d),
        this.s.set(r, Math.max(0.001, len), r),
      );
      M.setMatrixAt(k++, this.m);
    }
    M.count = k;
    M.instanceMatrix.needsUpdate = true;
    return on;
  },
};
tracers.mesh.count = 0;
tracers.mesh.frustumCulled = false;
tracers.mesh.renderOrder = 5.5;
scene.add(tracers.mesh);

/* 9 旋管機砲：轉動聲、槍口火光與彈殼 */
const gun = {
  logic: new Sim.Gatling(tracers.logic),
  snd: null as any,
  tk: 0,
  run: (dt: any) => gun.step(dt),
  step(dt: number) {
    const G = this.logic,
      live = G.step(dt);
    if (G.on) {
      this.snd = sfx.hold(this.snd, 'gatling', { loop: true, gain: 0.6 });
      this.snd?.set?.(0.82 + 0.3 * G.spin);
      fx.shake = Math.max(fx.shake, 0.05 + 0.06 * G.spin);
    } else if (this.snd) {
      this.snd.stop(0.12);
      this.snd = null;
    }
    return live;
  },
  // 命中時的演出
  hit: (big: any) => (w: any, o: any) => {
    if (o.f) {
      if (o.live && (o.f.rock || !o.f.D.mark)) foes.sparks(w, big ? 9 : 3);
      return;
    }
    spit(w, big ? ARMS.gatling.hot.r : ARMS.gatling.round.r);
    if (big) {
      fx.light(o.n, shrink.light({ h: 0.08, c: [4.5, 2.1, 0.6], d: 0.25, f: 26 }));
      burst(w, { debris: 2, smoke: 1, s: 0.5 * nearK(w), v: 0.8 * nearK(w) });
    }
    if (clock - gun.tk <= 0.09) return;
    gun.tk = clock;
    dirt(w, big);
  },
};
export function gatling(n: any) {
  const G = gun.logic,
    z = ship.rs,
    e = new V3(1, 0, 0).applyQuaternion(ship.g.quaternion),
    { A, big } = G.fire(n, (!n.foe?.D.mark && n.foe) || foes.find(input.x, input.y, 1.7) || n.foe, e, gun.hit);
  hold(gun.run);
  hold(tracers.run);
  ship.ch = Math.max(ship.ch, 0.3);
  if (ship.m > 0.5) mecha.jolt(big ? 0.16 : 0.07);
  parts.emit(K.GLOW, A.x, A.y, A.z, 0, 0, 0, 0.045, rnd(0.03, 0.045) * z * (big ? 1.5 : 1), 2.8, 1.3, 0.36);
  if (G.n % 2) {
    const d = e.multiplyScalar((G.n % 4 > 1 ? 1 : -1) * 0.5 * z).add(A as any);
    parts.emit(
      K.SPARK,
      A.x,
      A.y,
      A.z,
      d.x + rnd(-0.1, 0.1) * z,
      rnd(0.1, 0.4) * z,
      d.z,
      rnd(0.25, 0.5),
      0.003 * z,
      2.2,
      1.4,
      0.5,
    );
  }
}

/* 10 地殼震盪樁 */
const PILE = armPart((add: any, L: any, cy: any) => {
  add(cy(0.1, 0.0, 0.62, 8), 2, 0, -0.62, 0);
  add(cy(0.125, 0.1, 0.1, 8), 4, 0, -0.27, 0);
  for (let i = 0; i < 3; i++) add(cy(0.115, 0.115, 0.05, 12), 2, 0, -0.19 + i * 0.075, 0);
  L(1, [
    [-0.02, 0.17, 0.17, 0.4],
    [0.05, 0.21, 0.21, 0.4],
    [0.34, 0.21, 0.21, 0.4],
    [0.4, 0.17, 0.17, 0.4],
  ]);
  L(0, [
    [0.08, 0.235, 0.13, 0.3],
    [0.3, 0.235, 0.13, 0.3],
  ]);
  L(0, [
    [0.08, 0.13, 0.235, 0.3],
    [0.3, 0.13, 0.235, 0.3],
  ]);
  L(3, [
    [0.31, 0.238, 0.133, 0.3],
    [0.335, 0.238, 0.133, 0.3],
  ]);
  L(3, [
    [0.31, 0.133, 0.238, 0.3],
    [0.335, 0.133, 0.238, 0.3],
  ]);
  add(cy(0.085, 0.085, 0.34, 12), 2, 0, 0.55, 0);
  L(1, [
    [0.7, 0.15, 0.15, 0.4],
    [0.74, 0.19, 0.19, 0.4],
    [0.9, 0.19, 0.19, 0.4],
    [0.95, 0.13, 0.13, 0.4],
  ]);
  add(cy(0.06, 0.06, 0.02, 12), 5, 0, 0.955, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + PI / 4;
    L(
      1,
      [
        [-0.1, 0.028, 0.05, 0.4],
        [0.16, 0.022, 0.032, 0.4],
      ],
      Math.sin(a) * 0.27,
      0.04,
      Math.cos(a) * 0.27,
      0,
      a,
      0,
    );
    L(
      6,
      [
        [-0.02, 0.034, 0.012, 0.3],
        [0.12, 0.028, 0.01, 0.3],
      ],
      Math.sin(a) * 0.315,
      0.04,
      Math.cos(a) * 0.315,
      0,
      a,
      0,
    );
  }
});
export const piles = new Pool(() => {
  const m = hulls.part(0);
  scene.add(m);
  return m;
});
export function quake(n: any) {
  if (n.foe) return shock(n);
  const g = piles.get(),
    up = new V3(0, 1, 0),
    L = ship.bow();
  let last = 0,
    put = false;
  const stow = () => {
    if (!put) piles.put(g);
    put = true;
  };
  const o = new Sim.Quake(range, n, {
    beat(b, w) {
      const s = nearK(w);
      sfx.play('quake', { gain: 0.8 + 0.15 * b, rate: 1.1 - 0.08 * b, prio: true, at: w });
      fx.punch(0.42 + 0.12 * b, 0.03, 0.03);
      fx.wave(n, { d: 1.1, max: (0.45 + 0.25 * b) * range.near, w: 0.018 * range.near, c: [1.9, 0.95, 0.35] });
      fx.light(n, shrink.light({ h: 0.14, c: [7, 3.2, 1], d: 0.4, f: 14 }));
      burst(w, { sparks: 46, smoke: 9, debris: 12, v: 0.95 * s, s: 0.8 * s, glow: 0.22 * s });
    },
    erupt(w) {
      stow();
      sfx.play('erupt', { gain: 1.1, prio: true, at: w });
    },
    vent(v, c, k) {
      const s = nearK(c) * (o.run ? 0.7 : 1);
      burst(c, { sparks: 16, fire: 5, smoke: 3, debris: 3, v: 1.05 * s, s: 0.62 * s, glow: k % 2 ? 0.16 * s : 0 });
      if (k % 2) jet(v.n, rnd(0.5, 1.1), 0.34 * s);
      if (k % 3 === 0) {
        fx.light(v.n, shrink.light({ h: 0.1, c: [7, 3.2, 1], d: 0.5, f: 16 }));
        fx.punch(0.1);
      }
      if (clock - last <= 0.13) return;
      last = clock;
      sfx.play('missile', { gain: 0.34, rate: rnd(0.8, 1.15), at: c });
    },
  });
  ship.kick(1);
  launch('quake');
  const draw = (dt: number) => {
    const { t, T, P, beatT: B, long } = o,
      w = new V3().copy(o.w as any),
      z = o.size;
    g.quaternion.setFromUnitVectors(up, w);
    if (T < 0) {
      g.position.copy(P);
      if (o.x < 0.8) g.rotateY(t * 14);
      g.scale.setScalar(z * lerp(0.35, 1, o.x));
      for (let i = 0; i < 4; i++) {
        _s.lerpVectors(L, P as any, i / 4).addScaledVector(w, z * 0.7);
        parts.emit(K.FIRE, _s.x, _s.y, _s.z, 0, 0, 0, rnd(0.12, 0.3), rnd(0.01, 0.018) * nearK(P), 2.6, 1.3, 0.45);
      }
      L.copy(P as any);
      return;
    }
    const tr = sstep(long * 0.45, long, T);
    fx.shake = Math.max(fx.shake, 0.07 + 0.16 * tr);
    if (put) return;
    // 每錘一下往下沉一截，頂端的錘頭先抬起再砸下
    const b = o.beat,
      sink = b + sstep(0, 0.12, T - b * B) * (b < 3 ? 1 : 0),
      lift = b < 3 ? sstep(0.22, B, T - b * B) * 0.1 : 0;
    g.position.copy(w).multiplyScalar(1 + z * (0.62 - 0.17 * Math.min(3, sink) + lift));
    g.scale.setScalar(z);
    if (tr > 0) g.position.addScaledVector(rvec(1), z * 0.03 * tr);
    for (const b of o.cracks)
      if (b.on && Math.random() < dt * 9) {
        const c = toWorld(b.p),
          d = rvec(0.2).addScaledVector(c, rnd(0.3, 0.9)).multiplyScalar(nearK(c));
        parts.emit(K.SPARK, c.x, c.y, c.z, d.x, d.y, d.z, rnd(0.3, 0.8), rnd(0.003, 0.006), 4.6, 2.4, 0.8);
      }
  };
  run(o, draw, stow);
}
// 打敵人：在敵群裡張開，連送三波震盪
function shock(n: any) {
  const g = piles.get(),
    up = new V3(0, 1, 0);
  let from: any = null,
    step = 0;
  const wave = (w: any, b: number) => {
    // 目標的速度：震波要跟著它走
    const a = foes.a,
      V = foes.live(n.foe) && from ? new V3().subVectors(w, from).divideScalar(Math.max(step, 1e-3)) : new V3(),
      c = new V3().subVectors(w, camera.position).normalize(),
      e = tangent(c),
      f = new V3().crossVectors(c, e);
    for (let i = 0; i < 96; i++) {
      const q = (i / 48) * TAU,
        v = (2 + 0.5 * b) * a * rnd(0.92, 1.04) * (i > 47 ? 0.62 : 1),
        d = _s
          .copy(V)
          .addScaledVector(e, Math.cos(q) * v)
          .addScaledVector(f, Math.sin(q) * v);
      parts.emit(K.MOTE, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.28, 0.42), rnd(0.016, 0.03) * a, 2.4, 1.05, 0.3);
    }
    foes.sparks(w, 12);
    fx.punch(0.25, 0.02, 0.02);
    sfx.play('quake', { gain: 0.65, rate: 1.35 - 0.1 * b });
  };
  const o = new Sim.Shock(range, n, wave);
  ship.kick(1);
  launch('quake');
  entities.push((dt: number) => {
    step = dt;
    if (!o.advance(dt)) {
      piles.put(g);
      return false;
    }
    const w = new V3().copy(o.w as any);
    g.position.copy(o.P as any);
    if (o.x < 1) {
      g.quaternion.setFromUnitVectors(up, _s.subVectors(o.from as any, w).normalize());
      g.rotateY(o.t * 12);
    } else g.rotateY(dt * 9);
    g.scale.setScalar(0.2 * Math.max(0.1, foes.a) * lerp(0.6, 1, o.x));
    from = w;
  });
}

/* 11 日冕導流錨：扭在一起的電漿。路徑繞著星球彎過去，所以背光面也打得到 */
const FN = 11;
export const ropes = new Pool(() => {
  const g = new THREE.InstancedBufferGeometry(),
    s = new THREE.PlaneGeometry(1, 1, 1, 90).translate(0, 0.5, 0);
  g.index = s.index;
  g.setAttribute('position', s.attributes.position);
  g.setAttribute(
    'aI',
    new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: FN }, (_, i) => i),
      1,
    ),
  );
  g.instanceCount = FN;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      ...GLOW,
      side: THREE.DoubleSide,
      uniforms: {
        uS: { value: new V3(1, 0, 0) },
        uH: { value: new V3(0, 1, 0) },
        uM: { value: new V3(0, 0, 1) },
        uR: { value: 1 },
        uF: { value: 6 },
        uZ: { value: 1 },
        uHead: { value: 0 },
        uTail: { value: 0 },
        uN: { value: 1 },
        uTime: U.uTime,
        tF: fxTex.flow,
      },
      vertexShader: `attribute float aI;uniform vec3 uS,uH,uM;uniform float uR,uF,uZ,uTime;varying vec2 q;varying float vD,vI;
vec3 path(float t){float e=1.-pow(1.-t,2.2),r=uR+(uF-uR)*pow(1.-t,1.9);return normalize(mix(uS,uH,e)+uM*4.*e*(1.-e)*(1.+.12*sin(uTime*1.7+t*6.)))*r;}
void main(){float t=position.y;vec3 p=path(t),n=normalize(path(t+.004)-path(t-.004)),e=normalize(cross(n,vec3(.31,.93,.19))),f=cross(n,e);float k=fract(aI*.618+.13),o=step(7.5,aI),h=aI*2.399+t*mix(15.,7.,o)*(1.+.3*k)-uTime*mix(3.4,1.6,o),fat=pow(sin(3.14159*clamp(t,.02,1.)),.7);
 float R=uZ*(aI<.5?0.:mix(.030+.050*k,.12+.10*k,o))*(fat+.10)*(1.+.35*sin(t*23.+uTime*2.+aI*4.));p+=(e*cos(h)+f*sin(h))*R;vec3 v=cameraPosition-p;vD=length(v);vI=aI;
 float w=uZ*(aI<.5?.30:mix(.034+.030*k,.022,o))*(.30+.70*fat);w=max(w,vD*.0016);q=vec2(position.x*2.,t);gl_Position=projectionMatrix*viewMatrix*vec4(p+normalize(cross(n,v))*position.x*w,1.);}`,
      fragmentShader: `precision highp float;varying vec2 q;varying float vD,vI;uniform float uHead,uTail,uTime,uN;uniform sampler2D tF;${RAMP}
void main(){float x=abs(q.x),t=q.y,n=texture2D(tF,vec2(t*3.4-uTime*.5,q.x*.10+vI*.37)).g,m=texture2D(tF,vec2(t*9.-uTime*1.1,q.x*.16+vI*.61+(n-.5)*.1)).r;float a=smoothstep(uHead,uHead-.05,t+(n-.5)*.05)*smoothstep(uTail-.02,uTail+.06,t+(n-.5)*.08)*smoothstep(.16*uN,.75*uN,vD)*smoothstep(0.,.08,t);if(a<.004)discard;
 if(vI<.5){gl_FragColor=vec4(hot(.30)*exp(-x*x*5.)*smoothstep(1.,.7,x)*.055*(.4+n)*a,1.);return;}
 float gap=smoothstep(.26,.60,n*.65+m*.35),c=exp(-x*x*(4.+5.*m))*gap;float T=.24+.62*c*(.55+.6*m)+.16*smoothstep(.86,1.,t);gl_FragColor=vec4(hot(T)*c*(vI>7.5?.42:.62)*smoothstep(1.,.75,x)*a,1.);}`,
    }),
  );
  setStage(m, 5.2);
  return m;
});
export function flare(n: any) {
  const F = n.foe,
    m = ropes.get(),
    u = m.material.uniforms,
    o = new Sim.Flare(range, n),
    IN = ARMS.flare.rise,
    OUT = ARMS.flare.out,
    A = ship.bow(),
    snd = sfx.play('flare', { gain: F ? 0.8 : 1.05, prio: true, at: F ? F.w : toWorld(n) }),
    end = new V3(),
    bow = Math.random() < 0.5 ? -1 : 1;
  let acc = 0;
  ship.kick(1);
  // 路徑往旁邊鼓出的方向在出手時就定好，落點繞著星球走時整條才不會突然甩到另一側
  const M = new V3();
  {
    const h = (F ? whereIs(F) : toWorld(n)).clone().normalize(),
      d = clamp(h.dot(SUN), -1, 1),
      T = h.clone().addScaledVector(SUN, -d);
    if (T.lengthSq() < 0.02) T.copy(tangent(SUN));
    T.normalize();
    M.copy(T)
      .multiplyScalar(0.12 + (0.62 * (1 - d)) / 2)
      .addScaledVector(new V3().crossVectors(SUN, T), bow * 0.3);
  }
  const lay = (w: any) => {
    const l = w.length();
    u.uS.value.copy(SUN);
    u.uH.value.copy(w).divideScalar(l);
    u.uM.value.copy(M);
    u.uR.value = l;
    u.uF.value = l + 5;
    u.uN.value = clamp(camera.position.distanceTo(w) * 0.8, 0.03, 1);
  };
  end.copy(F ? whereIs(F) : toWorld(n));
  lay(end);
  // 錨：一點亮光拖著尾巴往恆星飛去
  for (let i = 0; i < 34; i++) {
    const d = SUN.clone()
      .multiplyScalar(rnd(1.5, 5) * ship.rs + rnd(0, 0.3))
      .add(rvec(0.08 * ship.rs));
    parts.emit(K.MOTE, A.x, A.y, A.z, d.x, d.y, d.z, rnd(0.3, 0.8), rnd(0.004, 0.009) * ship.rs, 3.4, 1.9, 0.7);
  }
  // 現在準心指著哪；沒有準心可跟時是空的
  const aimed = () => {
    const live = rig.mode === 'flight' || input.down || (input.over && !input.touch);
    return live && !ui.on ? hitAt(...(aimAt() as [number, number])) : null;
  };
  entities.push((dt: number) => {
    if (!o.advance(dt, aimed)) {
      ropes.put(m);
      if (o.done === 'off') snd?.stop(0.2);
      return false;
    }
    const t = o.t,
      x = t / IN,
      w = end.copy(o.w as any);
    snd?.move?.(w);
    lay(end);
    const k = F ? clamp(foes.a, 0.1, 1) * 0.75 : lerp(0.05, 1, sstep(0.05, 1.3, camera.position.distanceTo(end)));
    u.uZ.value = k * (1 + 0.12 * Math.sin(t * 19));
    u.uHead.value = 1.06 * sstep(0, 1, x * x * 0.7 + x * 0.3);
    u.uTail.value = t > IN + o.swing ? sstep(0, 1, (t - IN - o.swing) / OUT) * 1.1 : -0.1;
    if (!o.go || deny()) return;
    const sp = nearK(end),
      a = foes.a;
    if (F) {
      // 電弧跳到旁邊的敵人身上
      for (const e of foes.all)
        if (e !== o.prey && e.w.distanceTo(w) < ARMS.flare.foe.near * a && Math.random() < dt * 30) {
          _s.lerpVectors(w, e.w as any, Math.random()).add(rvec(0.05 * a));
          parts.emit(K.MOTE, _s.x, _s.y, _s.z, 0, 0, 0, rnd(0.1, 0.25), 0.014 * a, 3.6, 1.7, 0.5);
        }
      if (Math.random() < dt * 50) foes.sparks(w, 2);
      parts.emit(K.GLOW, w.x, w.y, w.z, 0, 0, 0, 0.05, rnd(0.1, 0.14) * a, 2.6, 1.15, 0.3);
      return;
    }
    fx.light(o.c, { h: 0.11 * sp + 0.02, c: [7 * sp, 3.1 * sp, 0.9 * sp], d: 0.16, f: 12 / sp });
    fx.shake = Math.max(fx.shake, 0.16);
    // 磁力線：火花沿著弧線跳出去再落回來
    for (let i = dt * 190; i > 0; i--)
      if (Math.random() < i) {
        const d = tangent(w).multiplyScalar(rnd(0.15, 0.75)).addScaledVector(w, rnd(0.35, 1.25)).multiplyScalar(sp);
        parts.emit(K.SPARK, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.4, 1.2), rnd(0.003, 0.007), 4.8, 2.4, 0.75);
      }
    if ((acc += dt) > 0.045) {
      acc = 0;
      const d = tangent(w)
        .multiplyScalar(rnd(0.05, 0.3) * sp)
        .addScaledVector(w, rnd(0.1, 0.45) * sp);
      parts.emit(
        K.FIRE,
        w.x * 1.004,
        w.y * 1.004,
        w.z * 1.004,
        d.x,
        d.y,
        d.z,
        rnd(0.3, 0.7),
        rnd(0.035, 0.06) * sp,
        2.6,
        1.15,
        0.32,
      );
      if (Math.random() < 0.4)
        parts.emit(
          K.SMOKE,
          w.x * 1.004,
          w.y * 1.004,
          w.z * 1.004,
          d.x * 0.6,
          d.y * 0.6,
          d.z * 0.6,
          rnd(1, 2.2),
          rnd(0.04, 0.08) * sp,
          0.05,
          0.04,
          0.036,
        );
      if (Math.random() < 0.3)
        rocks.emit(w, rvec(0.35).addScaledVector(w, rnd(0.6, 1.2)).multiplyScalar(sp), rnd(0.003, 0.008) * sp, 1);
    }
  });
}

/* 12 自律獵機群：六架小獵機的外型、側傾與尾焰 */
const DRONE = armPart((add: any, L: any, cy: any) => {
  const H = PI / 2;
  L(
    0,
    [
      [-0.5, 0.035, 0.03, 0.4],
      [-0.3, 0.1, 0.065, 0.4],
      [0.05, 0.15, 0.085, 0.4],
      [0.3, 0.12, 0.075, 0.4],
    ],
    0,
    0,
    0,
    H,
  );
  L(
    1,
    [
      [0.28, 0.1, 0.06, 0.4],
      [0.4, 0.085, 0.055, 0.4],
    ],
    0,
    0,
    0,
    H,
  );
  L(
    3,
    [
      [-0.16, 0.128, 0.074, 0.4],
      [-0.09, 0.139, 0.08, 0.4],
    ],
    0,
    0.004,
    0,
    H,
  );
  L(
    1,
    [
      [-0.42, 0.03, 0.018, 0.4],
      [-0.05, 0.05, 0.02, 0.4],
    ],
    0,
    0.075,
    0,
    H,
  );
  for (const s of [-1, 1]) {
    L(
      6,
      [
        [0, 0.13, 0.02, 0.4, 0, 0],
        [0.26, 0.07, 0.012, 0.4, 0.16, 0],
      ],
      s * 0.1,
      0.0,
      0.02,
      0,
      s > 0 ? 0 : PI,
      -H * 0.86,
    );
    L(
      1,
      [
        [0, 0.03, 0.03, 0.4],
        [0.42, 0.024, 0.024, 0.4],
      ],
      s * 0.34,
      -0.02,
      0.2,
      -H,
    );
    add(cy(0.012, 0.012, 0.16, 6), 2, s * 0.34, -0.02, -0.28, H);
    L(
      0,
      [
        [0, 0.012, 0.075, 0.4],
        [0.19, 0.01, 0.045, 0.4, 0, 0.05],
      ],
      s * 0.075,
      0.06,
      0.24,
      0,
      0,
      -s * 0.45,
    );
    add(cy(0.04, 0.034, 0.03, 10), 5, s * 0.055, 0, 0.405, H);
  }
  add(cy(0.026, 0.03, 0.03, 8), 4, 0, -0.035, -0.4, H);
});
/* 樁與獵機的外殼一次畫完 */
const hulls = new Crowd(
  [PILE, DRONE],
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uSunW: { value: SUN }, uSunC: U.uSunC },
    vertexShader: `${PICK}attribute float aM;varying vec3 vW;varying float vM;void main(){${SKIP}vM=aM;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: ARM_F,
  }),
  ARMS.drones.max + 12,
);
const wing = Array.from({ length: ARMS.drones.max }, () => {
  const o = hulls.part(1);
  o.visible = false;
  scene.add(o);
  return o;
});
const hive = {
  logic: new Sim.Hive(tracers.logic, {
    leave: o => sfx.play('drone', { gain: 0.34, rate: rnd(0.92, 1.12), pan: o.side * 0.4 }),
    dive: () => sfx.play('drone', { gain: 0.3, rate: 1.6 }),
    shot(o) {
      hold(tracers.run);
      if (clock - hive.snd <= 0.1) return;
      hive.snd = clock;
      sfx.play('bolt', { gain: 0.08, rate: rnd(1.7, 2.1), pan: clamp(o.p.x * 0.5, -1, 1) });
    },
    crash: (_, w) => sfx.play('missile', { gain: 0.5, rate: rnd(1.1, 1.4), at: w }),
    hit: w => spit(w, ARMS.drones.round.r),
    hitFoe(w, o) {
      if (o.live) foes.sparks(w, 2);
    },
  }),
  // 每架的側傾，以及慢半拍的速度（算側傾用）
  tilt: new WeakMap(),
  m: new THREE.Matrix4(),
  x: new V3(),
  y: new V3(),
  z: new V3(),
  d: new V3(),
  q: new THREE.Quaternion(),
  snd: 0,
  run: (dt: any) => hive.step(dt),
  step(dt: number) {
    const C = camera.position,
      on = range.by('drones', () => this.logic.step(dt));
    let k = 0;
    if (on)
      for (const o of this.logic.list) {
        if (!o.go) continue;
        let T: any = this.tilt.get(o);
        if (!T) this.tilt.set(o, (T = { bk: 0, v: new V3() }));
        const s = 0.105 * clamp(C.distanceTo(o.p as any) / 1.35, 0.035, 1) * sstep(0, 0.35, o.t + 0.05),
          z = this.z.copy(o.fw as any).negate(),
          u = this.y.copy(o.p as any).normalize(),
          x = this.x.crossVectors(u, z).normalize(),
          turn = this.d.subVectors(o.v as any, T.v).dot(x),
          bank = clamp((-turn * 3.2) / Math.max(0.2, this.logic.scale), -1, 1);
        T.bk += (bank - T.bk) * (1 - Math.exp(-dt * 6));
        T.v.lerp(o.v, 1 - Math.exp(-dt * 5));
        u.crossVectors(z, x);
        this.m.makeBasis(x, u, z);
        this.q.setFromRotationMatrix(this.m).multiply(_q.setFromAxisAngle(_s.set(0, 0, 1), T.bk));
        const h = wing[k++];
        h.position.copy(o.p as any);
        h.quaternion.copy(this.q);
        h.scale.setScalar(s);
        h.visible = true;
        if (dt > 0) {
          const b = this.d.copy(o.p as any).addScaledVector(o.fw as any, -0.42 * s);
          parts.emit(K.MOTE, b.x, b.y, b.z, 0, 0, 0, rnd(0.16, 0.34), s * rnd(0.07, 0.11), 0.7, 1.7, 2);
        }
      }
    for (; k < wing.length; k++) wing[k].visible = false;
    return on;
  },
};
export function drones(n: any) {
  hive.logic.launch(n);
  ship.kick(0.8);
  hold(hive.run);
}
