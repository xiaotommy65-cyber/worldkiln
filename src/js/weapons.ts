import * as THREE from './three';
import * as Sim from '../sim/index';
import { PI, TAU, V3, clamp, lerp, rnd, rvec, sstep, tangent } from './core';
import { game } from './state';
import { GRAIN, NOISE, RAMP } from './glsl';
import { GLOW, SUN, camera, eye, post, scene } from './render';
import { link, prong } from './tether';
import { U } from './planet';
import { K, fx, parts, rocks, toLocal, toWorld } from './fx';
import { Crowd, PICK, SKIP } from './crowd';
import { Pool } from './pool';
import { ARMS, entities, range, run, shrink, spot } from './range';
import { arc, beamIce, ship } from './ship';
import { foes } from './foes';
import { drones, flare, gatling, quake } from './arms';
import { fist } from './fist';
import { arcweb } from './arcweb';
import { grapple } from './grapple';
import { rift } from './rift';
import { lance } from './lance';
import { sfx } from './sound';
import { vfx } from './vfx';
import ACCRETION_FRAG from '../shaders/accretion.frag';
import GATE_FRAG from '../shaders/gate.frag';

// 出手那一聲，每把武器不同；命中的聲音另外放。小行星是開門丟進來的，所以是躍遷聲
const LAUNCH: Record<string, [string, any]> = {
  missile: ['boost', { rate: 1.2, gain: 0.5 }],
  asteroid: ['jump', { offset: 0.77, rate: 1.4, gain: 0.3, dur: 1.2 }],
  antimatter: ['boost', { rate: 0.7, gain: 0.7 }],
  blackhole: ['dash', { rate: 0.7, gain: 0.4 }],
  rod: ['dash', { rate: 1.4, gain: 0.5, dur: 0.55 }],
  cutter: ['blade', { rate: 0.8, gain: 0.6 }],
  quake: ['rack', { rate: 0.7, gain: 0.7 }],
  blade: ['dash', { rate: 1.42, gain: 0.2, dur: 0.4 }],
};
// 小子彈打在地面：只取爆炸最前面那一下，不靠加速
export const dirt = (w: V3, big: boolean) =>
  sfx.play('missile', { gain: big ? 0.4 : 0.24, rate: rnd(1.25, 1.42), dur: 0.16, tag: 'dirt', at: w });
export const launch = (id: string) => sfx.play(...LAUNCH[id]);
export const camAxes = () => {
  const e = camera.matrixWorld.elements;
  return [new V3(e[0], e[1], e[2]), new V3(e[4], e[5], e[6])];
};
/* 金屬彈體：飛彈、反物質彈的核與兩圈環、軌道棒、抓鉤的爪與鏈節 */
const vec3s = (L: any) => L.map((c: any) => new V3(...(c as [number, number, number])));
const metals = new Crowd(
  [
    new THREE.CylinderGeometry(0.0012, 0.0075, 0.05, 8).translate(0, 0.01, 0),
    new THREE.OctahedronGeometry(0.02, 0),
    new THREE.TorusGeometry(0.036, 0.0028, 8, 36),
    new THREE.TorusGeometry(0.046, 0.0028, 8, 36),
    new THREE.CylinderGeometry(0.0035, 0.0075, 0.34, 10),
    prong(),
    link(),
  ],
  new THREE.ShaderMaterial({
    uniforms: {
      uSunW: { value: SUN },
      // 本色與邊緣的光
      uC: {
        value: vec3s([
          [0.55, 0.58, 0.56],
          [0.05, 0.05, 0.09],
          [0.3, 0.32, 0.4],
          [0.3, 0.32, 0.4],
          [0.5, 0.5, 0.55],
          [0.34, 0.36, 0.4],
          [0.3, 0.32, 0.36],
        ]),
      },
      uG: {
        value: vec3s([
          [0.25, 0.1, 0.02],
          [0.9, 0.7, 3.6],
          [0.35, 0.3, 1.3],
          [0.35, 0.3, 1.3],
          [1.6, 1, 0.5],
          [0.1, 0.24, 0.42],
          [0.16, 0.42, 0.75],
        ]),
      },
    },
    vertexShader: `${PICK}uniform vec3 uC[7],uG[7];varying vec3 vN,vW;flat varying vec3 c,g;void main(){${SKIP}int k=int(aP+.5);c=uC[k];g=uG[k];vec4 w=instanceMatrix*vec4(position,1.);vN=mat3(instanceMatrix)*normal;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 vN,vW;flat varying vec3 c,g;uniform vec3 uSunW;void main(){vec3 n=normalize(vN);float f=pow(1.-abs(dot(n,normalize(cameraPosition-vW))),2.);gl_FragColor=vec4(c*(.08+1.7*max(dot(n,uSunW),0.))+g*(.15+f),1.);}`,
  }),
  128,
);

export const metal = (kind: number) => metals.part(kind);

/* 2 飛彈齊射 */
export const missiles = {
  logic: new Sim.Volley(range, {
    trail: o => missiles.trail(o),
    hit(_o, w) {
      if (missiles.thump > 0) return;
      sfx.play('missile', { gain: rnd(0.55, 0.8), at: w });
      missiles.thump = 0.07;
    },
  }),
  get list(): any[] {
    return this.logic.list;
  },
  up: new V3(0, 1, 0),
  d: new V3(),
  thump: 0,
  g: new THREE.Group(), // 每枚一個零件，用到幾個就長到幾個
  launch(n: any) {
    this.logic.launch(n);
    launch('missile');
  },
  trail(o: any) {
    // 追空中的目標時都在眼前打轉，尾焰跟著機體縮小，低空才不會糊滿畫面
    const z = o.fw ? clamp(foes.a, 0.08, 1) : 1,
      g = lerp(0.4, 1, sstep(0, 0.45, o.x)) * z,
      c = Math.min(8, Math.ceil(o.p.distanceTo(o.l) / (0.028 * z)));
    for (let k = 0; k < c; k++) {
      const f = k / c,
        X = lerp(o.l.x, o.p.x, f),
        Y = lerp(o.l.y, o.p.y, f),
        Z = lerp(o.l.z, o.p.z, f),
        drift = (v: number) => [rnd(-v, v), rnd(-v, v), rnd(-v, v)] as [any, any, any];
      parts.emit(K.FIRE, X, Y, Z, ...drift(0.03 * z), rnd(0.14, 0.3), rnd(0.012, 0.02) * g, 3.4, 1.9, 0.7);
      if (k % 2)
        parts.emit(K.SMOKE, X, Y, Z, ...drift(0.02 * z), rnd(0.5, 1.1), rnd(0.012, 0.02) * g, 0.12, 0.115, 0.11);
    }
  },
  update(dt: number) {
    this.thump -= dt;
    range.by('missile', () => this.logic.step(dt));
    const L = this.list;
    let k = 0;
    for (const o of L) {
      if (o.T < 0 || !o.p0) continue;
      this.d.subVectors(o.p, o.l);
      if (this.d.lengthSq() < 1e-10) continue;
      if (k === this.g.children.length) this.g.add(metals.part(0));
      const m = this.g.children[k++];
      m.visible = true;
      m.position.copy(o.p as any);
      m.quaternion.setFromUnitVectors(this.up, this.d.normalize());
      m.scale.setScalar(lerp(0.4, 1, sstep(0, 0.45, o.x)) * clamp(o.p.distanceTo(camera.position) / 1.3, 0.02, 1));
    }
    for (; k < this.g.children.length; k++) this.g.children[k].visible = false;
  },
};
scene.add(missiles.g);

/* 3 小行星：灼熱迎風面 + 雜訊火焰尾 */
export const asteroids = new Pool(() => {
  const g = new THREE.Group(),
    geo = new THREE.IcosahedronGeometry(1, 5),
    p = geo.attributes.position,
    v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const s =
      1 +
      0.2 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.7) +
      0.12 * Math.sin(v.z * 6.3 + v.x * 4) +
      0.06 * Math.sin(v.y * 13 + v.z * 11);
    v.multiplyScalar(s);
    p.setXYZ(i, v.x, v.y * 0.82, v.z);
  }
  const u = {
    uTime: U.uTime,
    uSunW: { value: SUN },
    uD: { value: new V3() },
    uK: { value: 1 },
    uC: { value: new V3(0.17, 0.13, 0.11) },
    uG: { value: new V3() },
  };
  (g as any).rock = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 vW,vO;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vW,vO;uniform vec3 uSunW,uD;uniform vec3 uC,uG;uniform float uK;${NOISE}${RAMP}void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));float k=fbm(vO*3.,4),f=max(dot(n,uD),0.);float cr=1.-smoothstep(.0,.12,abs(k-.5));gl_FragColor=vec4(uC*(.3+k)*(.06+1.8*max(dot(n,uSunW),0.))+hot(f*1.05+cr*.38*uK)+uG*cr*cr,1.);}`,
    }),
  );
  (g as any).tail = flames();
  g.add((g as any).rock, (g as any).tail);
  (g as any).u = u;
  scene.add(g);
  return g;
});
// 窯門：艦艇旁撕開的傳送環，小行星從裡面被拋出來
export const gates = new Pool(() => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uA: { value: 0 }, uTime: U.uTime },
      vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: GATE_FRAG,
    }),
  );
  m.renderOrder = 4;
  scene.add(m);
  return m;
});
function asteroid(n: any) {
  const g = asteroids.get(),
    gate = gates.get(),
    e = camera.quaternion,
    v = (x: any, y: any, z: any) => new V3(x, y, z).applyQuaternion(e),
    side = Math.random() < 0.5 ? -1 : 1,
    s = ship.rs,
    h = Math.tan((camera.fov * PI) / 360) * 2.3,
    F = n.foe,
    size = rnd(0.062, 0.082) * (F ? Math.max(0.4, s) : 1),
    spin = rvec();
  const off = v(side * h * camera.aspect * rnd(0.5, 0.66), h * rnd(0.4, 0.6), -2.3).multiplyScalar(s),
    S = camera.position.clone().add(off);
  if (S.length() < 1.3 && !F) S.setLength(1.3);
  ship.kick(1);
  launch('asteroid');
  gate.position.copy(S);
  gate.lookAt(
    spot(n)
      .multiplyScalar(F ? 1 : 0.6)
      .add(camera.position.clone().multiplyScalar(F ? 0 : 0.35)),
  );
  g.scale.setScalar(0.001);
  const o = new Sim.Asteroid(range, n, new Sim.Vec3().copy(S), v(side * 0.35, 0.45, 0.15).multiplyScalar(F ? s : 1)),
    OPEN = ARMS.asteroid.open;
  const draw = (dt: number) => {
    const { P, dir, x, t } = o,
      ga = sstep(-OPEN, -0.05, t) * (1 - sstep(0.25, 0.6, t));
    gate.material.uniforms.uA.value = ga;
    gate.scale.setScalar(0.2 * s * (0.3 + 0.7 * sstep(-OPEN, 0, t)));
    gate.visible = ga > 0;
    g.position.copy(P);
    g.u.uD.value.copy(dir);
    g.lookAt(P.x + dir.x, P.y + dir.y, P.z + dir.z);
    g.tail.a = lerp(0.22, 1, x * x);
    g.scale.setScalar(size * lerp(0.62 * s, 1, x) * sstep(-0.12, 0.06, t) + 1e-4);
    g.rock.rotateOnAxis(spin, dt * 2.6);
    if (t < 0) return;
    for (let k = dt * 130; k > 0; k--)
      if (Math.random() < k) {
        const j = rvec(size * 0.7),
          b = rnd(0, 0.12);
        parts.emit(
          Math.random() < 0.5 ? K.FIRE : K.SPARK,
          P.x + j.x - dir.x * b,
          P.y + j.y - dir.y * b,
          P.z + j.z - dir.z * b,
          dir.x * 0.7 + j.x * 3,
          dir.y * 0.7 + j.y * 3,
          dir.z * 0.7 + j.z * 3,
          rnd(0.3, 0.7),
          rnd(0.012, 0.034) * lerp(s, 1, x),
          2.8,
          1.2,
          0.3,
        );
      }
    if (Math.random() < dt * 46)
      parts.emit(
        K.SMOKE,
        P.x - dir.x * 0.2,
        P.y - dir.y * 0.2,
        P.z - dir.z * 0.2,
        0,
        0,
        0,
        rnd(0.8, 1.6),
        rnd(0.03, 0.05),
        0.07,
        0.06,
        0.055,
      );
    fx.shake = Math.max(fx.shake, x * x * 0.22);
  };
  run(o, draw, () => {
    asteroids.put(g);
    gates.put(gate);
    if (o.done !== 'hit') return;
    if (F) fx.punch(0.7, 0.09, 0.14);
    sfx.play('asteroid', { gain: 1, at: o.w });
  });
}

/* 4 反物質：內吸時畫面收縮、壓暗、短暫靜音，炸開是一顆白光，再把地表掀起來 */
export const bombs = new Pool(() => {
  const g = new THREE.Group();
  (g as any).rings = [metals.part(2), metals.part(3)];
  g.add(metals.part(1), ...(g as any).rings);
  scene.add(g);
  return g;
});
/* 發光的薄殼一次畫完：衝擊球（b 是用哪一格的顏色，a 是進度）、
   行星切割環（a 是亮度，b 是切到哪個角度）、隕石與地殼的火焰尾（a 是強度）。環與尾只畫正面 */
const SHELLS = 12,
  shellU = {
    c1: { value: Array.from({ length: SHELLS }, () => new V3()) },
    c2: { value: Array.from({ length: SHELLS }, () => new V3()) },
    tN: U.tN, // 查地表那張雜訊小貼圖：衝擊球常蓋滿畫面，現場算雜訊時兩顆就要 6 毫秒（UHD 770）
    uTime: U.uTime,
  },
  blasts = new Crowd(
    [
      new THREE.SphereGeometry(1, 64, 40),
      new THREE.TorusGeometry(1, 0.011, 10, 180),
      new THREE.SphereGeometry(1, 32, 40),
    ],
    new THREE.ShaderMaterial({
      ...GLOW,
      side: THREE.DoubleSide,
      uniforms: shellU,
      vertexShader: `${PICK}varying vec3 vN,vV,vO;varying float vB,vF;flat varying int vK;void main(){${SKIP}vK=int(aK.x+.5);vB=aK.z;vF=0.;vO=position;vec3 q=position;
        if(vK==2){float t=max(-q.z,0.);q.xy*=mix(1.32,.12,pow(t,.8));q.z=q.z>0.?q.z*1.25:q.z*8.5;}
        vec4 w=instanceMatrix*vec4(q,1.);vN=normalize(mat3(instanceMatrix)*normal);vV=normalize(cameraPosition-w.xyz);
        if(vK==2)vF=abs(dot(normalize(mat3(instanceMatrix)*vec3(position.xy,position.z*.1+.001)),vV));
        gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vN,vV,vO;varying float vA,vB,vF;flat varying int vK;uniform float uTime;uniform vec3 c1[${SHELLS}],c2[${SHELLS}];${GRAIN}
        void main(){float d=abs(dot(normalize(vN),normalize(vV))),e=fwidth(d);
          if(vK>0&&!gl_FrontFacing)discard;
          if(vK==2){float t=clamp(-vO.z,0.,1.),n=fbm(vec3(vO.xy*2.6,vO.z*3.4+uTime*7.),4),a=smoothstep(.12+t*.38,.95,n+(1.-t)*.42)*vF*vF*(1.-t);gl_FragColor=vec4(mix(vec3(1.9,1.1,.4),vec3(1.3,.22,.03),t)*a*1.5*vA,1.);return;}
          if(vK==1){float a=abs(atan(vO.y,vO.x)),n=vn(vec3(vO.xy*26.,uTime*9.)),h=exp(-abs(a-vB)*16.);gl_FragColor=vec4((vec3(.25,1.25,.95)*(.35+d*d*1.5)*(.55+.8*n)+vec3(2.6,3.2,2.8)*h*d)*vA,1.);return;}
          int k=int(vB+.5);float uT=vA,f=1.-d,n=fbm(vO*4.+uT*2.,5),w=smoothstep(.52,.6,n)*smoothstep(.7,.6,n);float a=pow(f,2.4)*1.3+w*.8+.08;a*=min(1.,d/(e*1.5+1e-5));float o=pow(1.-uT,1.7);gl_FragColor=vec4(mix(c1[k],c2[k],clamp(f+uT*.5,0.,1.))*a*o+vec3(1.)*pow(1.-uT,18.)*.9,1.);}`,
    }),
    SHELLS * 2,
    5,
    true,
  ),
  flames = () => blasts.part(2);
let slot = 0; // 下一顆衝擊球用哪一格顏色
export const shells = new Pool(() => {
  const m = blasts.part();
  m.b = slot++ % SHELLS;
  scene.add(m);
  return m;
});
export function shell(w: any, size: number, d: number, c1: number[], c2: number[]) {
  const m = shells.get();
  let t = 0;
  shellU.c1.value[m.b].set(...(c1 as [number, number, number]));
  shellU.c2.value[m.b].set(...(c2 as [number, number, number]));
  m.position.copy(w);
  m.scale.setScalar(0.01);
  m.rotation.set(rnd(0, 6), rnd(0, 6), 0);
  entities.push((dt: number) => {
    t += dt;
    if (t >= d) {
      shells.put(m);
      return false;
    }
    const x = t / d;
    m.a = x;
    m.scale.setScalar(size * (1 - Math.pow(1 - x, 3)) + 0.01);
  });
}
export const pinch = {
  w: 0,
  p: new V3(),
  r: 0.3,
  set(p: any, w: number, r: number) {
    this.p.copy(p);
    this.w = w;
    this.r = r;
  },
  update(rd: number) {
    this.w *= Math.exp(-rd * 9);
    if (Math.abs(this.w) < 0.002) this.w = 0;
    const s = toScreen(this.p, this.r);
    post.comp.uniforms.uPinch.value.set(s.x, s.y, s.z, this.w);
  },
};
export const _s = new V3();
export function toScreen(p: any, r: number) {
  const cam = eye.cam,
    d = p.distanceTo(cam.position);
  _s.copy(p).project(cam);
  return { x: _s.x * 0.5 + 0.5, y: _s.y * 0.5 + 0.5, z: r / (2 * d * Math.tan((cam.fov * PI) / 360)) };
}
const BANG = 0.16; // antimatter 這顆錄音的爆點在第幾秒
function antimatter(n: any) {
  const F = n.foe,
    z = F ? Math.max(0.12, foes.a) : range.near,
    g = bombs.get(),
    I = ARMS.antimatter.suck,
    o = new Sim.Antimatter(range, n);
  ship.kick(1);
  launch('antimatter');
  let sucked = false,
    rung = false;
  const draw = (dt: number) => {
    const { t, w, P, x, s } = o;
    g.rings[0].rotation.set(t * 7, t * 4, 0);
    g.rings[1].rotation.set(-t * 5, 0, t * 8);
    g.position.copy(P);
    if (o.st === 'fall') {
      g.scale.setScalar(lerp(0.45, 1, s) * z);
      if (Math.random() < dt * 90)
        parts.emit(K.MOTE, P.x, P.y, P.z, w.x * 0.2, w.y * 0.2, w.z * 0.2, 0.4, 0.012, 0.6, 1.1, 2.8);
      return;
    }
    if (!sucked) {
      sucked = true;
      sfx.duck(I / (game.time || 1));
    }
    if (!rung && (1 - x) * I <= BANG) {
      rung = true;
      sfx.play('antimatter', { exact: true, rate: game.time || 1, gain: 1.1, prio: true, at: P });
    }
    g.scale.setScalar((1 - x * 0.7) * z);
    post.comp.uniforms.uDim.value = 1 - 0.68 * sstep(0, 0.8, x);
    pinch.set(P, 0.42 * x * x, 0.42 * (F ? 1 : z));
    vfx.draw('antimatterPull', x, { p: new V3().copy(P as any), d: new V3().copy(P as any).normalize(), s: z, dt });
    for (let k = dt * 620; k > 0; k--)
      if (Math.random() < k) {
        const j = rvec(rnd(0.25, 0.6) * z);
        if (!F && j.dot(w as any) < -0.05) j.negate();
        const v = -1.9;
        parts.emit(
          K.MOTE,
          P.x + j.x,
          P.y + j.y,
          P.z + j.z,
          j.x * v,
          j.y * v,
          j.z * v,
          0.34,
          rnd(0.005, 0.011),
          0.7,
          1.3,
          3,
        );
      }
  };
  run(o, draw, () => {
    const { w, P } = o;
    g.scale.setScalar(1);
    bombs.put(g);
    post.comp.uniforms.uDim.value = 1;
    if (o.done !== 'hit') return;
    pinch.set(P, -0.5, 0.6);
    if (F) {
      const p = new V3().copy(P as any),
        d = p.clone().sub(eye.cam.position).normalize();
      vfx.play('antimatterBurst', () => ({ p, d, s: 0.6 * z }));
    } else vfx.ground('antimatterBurst', n);
    // 最外面只留一層很淡的震波
    shell(w, F ? 0.72 * z : 1.25 * z, F ? 1.1 : 1.7, [0.03, 0.08, 0.2], [0.05, 0.13, 0.3]);
    if (F) fx.punch(1.1, 0.12, 0.35, [0.66, 0.62, 1.2]);
  });
}

/* 5 微型黑洞：懸浮 4 秒，吸積盤吞噬碎片，最後蒸發引爆 */
const HOLES = ARMS.blackhole.max,
  horizons = new Crowd(
    [new THREE.SphereGeometry(0.05, 40, 24)],
    new THREE.ShaderMaterial({
      transparent: true, // 本身不透明，只是要排在煙與火花之後畫
      vertexShader: `${PICK}void main(){${SKIP}gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `void main(){gl_FragColor=vec4(0.,0.,0.,1.);}`,
    }),
    HOLES,
    6.2,
    true,
  ),
  // 零件 0 是光環、1 是吸積盤。光環是純加亮，所以透明度寫 0，就能和吸積盤用同一種混色
  disks = new Crowd(
    [new THREE.PlaneGeometry(0.3, 0.3), new THREE.RingGeometry(0.058, 0.215, 96, 1)],
    new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${PICK}varying vec3 vO;varying float vD;varying vec2 q;flat varying int vK;void main(){${SKIP}vK=int(aP+.5);q=uv*2.-1.;vO=position;mat4 M=viewMatrix*instanceMatrix;vec4 m=M*vec4(position,1.);vec3 t=normalize(mat3(M)*vec3(-position.y,position.x,0.));vD=dot(t,normalize(-m.xyz));gl_Position=projectionMatrix*m;}`,
      fragmentShader: ACCRETION_FRAG,
    }),
    HOLES * 2,
    6.4,
    true,
  );
export const holes = new Pool(() => {
  const g: any = new THREE.Group();
  g.core = horizons.part();
  g.halo = disks.part(0);
  g.disk = disks.part(1);
  g.add(g.core, g.disk, g.halo);
  scene.add(g);
  return g;
});
const slots = Array(ARMS.blackhole.max).fill(0); // 著色器裡的扭曲只有這麼多格
function blackhole(n: any) {
  const s = slots.indexOf(0);
  if (s < 0) return;
  slots[s] = 1;
  const g = holes.get(),
    tilt = tangent(toWorld(n)).multiplyScalar(0.85),
    LIFE = ARMS.blackhole.life;
  let snd: any = null;
  const o = new Sim.BlackHole(range, n, () => {
    snd = sfx.play('blackhole', { loop: true, exact: true, gain: 0.45, rate: 0.9 * (game.time || 1), at: o.w });
    g.disk.visible = true;
  });
  ship.kick(1);
  launch('blackhole');
  const draw = (dt: number) => {
    const { t, x, H, P } = o,
      w = new V3().copy(o.w as any);
    g.position.copy(P);
    g.halo.quaternion.copy(camera.quaternion);
    if (t < 0) {
      g.scale.setScalar(lerp(0.12, 0.3, x) * o.size);
      g.disk.visible = false;
      g.halo.a = g.disk.a = 2.4;
      for (let i = 0; i < 3; i++) {
        const j = rvec(0.05);
        parts.emit(K.MOTE, P.x + j.x, P.y + j.y, P.z + j.z, -j.x * 3, -j.y * 3, -j.z * 3, 0.3, 0.006, 1.6, 0.8, 1.1);
      }
      return;
    }
    // 越吞越響、越轉越快
    snd?.vol?.(lerp(0.45, 1, sstep(0, 0.7, x)));
    snd?.set?.(1 + 0.4 * x);
    const out = sstep(LIFE - 0.22, LIFE, t),
      z = o.size * sstep(0, 0.5, t) * (0.8 + 0.45 * x + 0.03 * Math.sin(t * 23)) * (1 - out * 0.86);
    g.scale.setScalar(Math.max(0.001, z));
    g.halo.a = g.disk.a = 1 + out * 5;
    g.disk.up.copy(tilt);
    g.disk.quaternion.setFromUnitVectors(new V3(0, 0, 1), w.clone().add(tilt).normalize());
    const L = toLocal(w);
    U.uBH.value[s].set(L.x * H, L.y * H, L.z * H, Math.min(1, z) * (1 - out));
    const c = toScreen(g.position, 0.05 * z);
    post.comp.uniforms.uLens.value[s].set(c.x, c.y, c.z, 1 - out);
    fx.shake = Math.max(fx.shake, 0.1 + 0.16 * x);
    const e1 = tangent(w),
      e2 = new V3().crossVectors(w, e1),
      h = o.C ? H : 1.004; // 碎屑從地面捲起；懸在半空吞敵人時，繞著黑洞轉
    for (let k = dt * (70 + 90 * x); k > 0; k--)
      if (Math.random() < k) {
        const a = rnd(0, TAU),
          r = (rnd(0.05, 0.12 + 0.26 * x) * o.size) / h,
          p = w
            .clone()
            .addScaledVector(e1, Math.cos(a) * r)
            .addScaledVector(e2, Math.sin(a) * r)
            .normalize()
            .multiplyScalar(h),
          v = new V3()
            .crossVectors(w, p)
            .multiplyScalar(2.2)
            .addScaledVector(w, rnd(0.25, 0.6) * o.size);
        if (!o.C && Math.random() < 0.24) rocks.emit(p, v, rnd(0.003, 0.011), rnd(0.5, 1));
        else
          parts.emit(
            Math.random() < 0.7 ? K.SPARK : K.FIRE,
            p.x,
            p.y,
            p.z,
            v.x,
            v.y,
            v.z,
            rnd(0.7, 1.5),
            rnd(0.004, 0.009) * (Math.random() < 0.2 ? 3 : 1),
            1.05,
            0.4,
            0.1,
          );
      }
    for (let k = dt * 70; k > 0; k--)
      if (Math.random() < k) {
        const f = g.disk.quaternion,
          a = rnd(0, TAU),
          r = rnd(0.18, 0.36) * o.size,
          p = new V3(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(f),
          v = new V3(-Math.sin(a), Math.cos(a), 0).applyQuaternion(f).multiplyScalar(Math.sqrt(0.36 / r));
        p.add(g.position);
        if (p.lengthSq() > 1.03 && p.distanceTo(camera.position) > g.position.distanceTo(camera.position) - 0.06)
          parts.emit(K.MOTE, p.x, p.y, p.z, v.x, v.y, v.z, rnd(0.4, 0.9), rnd(0.0025, 0.005), 1.3, 0.7, 0.8);
      }
  };
  run(o, draw, () => {
    const p = new V3().copy(o.P as any);
    holes.put(g);
    g.disk.visible = g.halo.visible = true;
    slots[s] = 0;
    U.uBH.value[s].w = 0;
    post.comp.uniforms.uLens.value[s].w = 0;
    snd?.stop(0.12);
    if (o.done !== 'hit') return;
    pinch.set(p, -0.55, 0.7);
    shell(o.C ? p : o.w, 1.05 * o.size, 1.3, [3, 2.3, 3.4], [1.6, 0.6, 2.4]);
    for (let i = 0; i < 150; i++) {
      const v = rvec(rnd(1.2, 3));
      parts.emit(K.MOTE, p.x, p.y, p.z, v.x, v.y, v.z, rnd(0.4, 1.1), rnd(0.004, 0.009), 3, 2.3, 3.4);
    }
    sfx.play('antimatter', { offset: BANG - 0.02, rate: 0.82, gain: 1.15, at: o.w });
  });
}
/* 6 動能穿甲棒 */
// c 給了顏色就用那個（長槍是電漿色），否則是岩漿的橘金
export const jetPuff = (w: any, k: number, c?: number[]) => {
  const o = w.clone().normalize(),
    d = rvec(0.16 * k).addScaledVector(o, rnd(0.7, 2.2) * (0.4 + k));
  parts.emit(
    K.SPARK,
    o.x,
    o.y,
    o.z,
    d.x,
    d.y,
    d.z,
    rnd(0.5, 1.4),
    rnd(0.004, 0.009),
    c ? c[0] * 2 : 4.6,
    c ? c[1] * 2 : 2.6,
    c ? c[2] * 2 : 0.95,
  );
  if (Math.random() < 0.35)
    parts.emit(
      K.FIRE,
      o.x,
      o.y,
      o.z,
      d.x * 0.45,
      d.y * 0.45,
      d.z * 0.45,
      rnd(0.3, 0.7),
      rnd(0.03, 0.06) * (0.5 + k),
      ...((c || [2.8, 1.3, 0.4]) as [number, number, number]),
    );
};
export function jet(n: any, life: number, k: number, c?: number[]) {
  let t = 0;
  entities.push((dt: number) => {
    t += dt;
    if (t > life || game.mode !== 'play') return false;
    const w = toWorld(n),
      a = 1 - t / life;
    for (let i = dt * 260 * k * a; i > 0; i--) if (Math.random() < i) jetPuff(w, k * (0.5 + a), c);
  });
}
// 雷射拖過的地方：溝槽先發亮，不到一秒後沿線依序炸開
let veinSnd = 0;
export function vein(n: any) {
  const o = new Sim.Vein(range, n);
  run(o, null, () => {
    if (o.done !== 'hit' || (game.t - veinSnd <= 0.1 && game.t >= veinSnd)) return;
    veinSnd = game.t;
    sfx.play('missile', { gain: rnd(0.4, 0.55), rate: rnd(0.8, 1), at: toWorld(n) });
  });
}
export const rods = new Pool(() => {
  const m = metals.part(4);
  scene.add(m);
  return m;
});
// 從 a 到 b 留下一排光點
const streak = (a: any, b: any, gap: number, most: number, life: number, size: any) => {
  const c = Math.min(most, Math.ceil(b.distanceTo(a) / gap));
  for (let i = 0; i < c; i++) {
    _s.lerpVectors(a, b, i / c);
    parts.emit(K.MOTE, _s.x, _s.y, _s.z, 0, 0, 0, rnd(0.12, life), rnd(...(size as [any, any])), 2.4, 1.7, 1.1);
  }
};
function rod(n: any) {
  const g = rods.get(),
    o = n.foe ? new Sim.Rail(range, n) : new Sim.Rod(range, n),
    d = new V3(),
    up = new V3(0, -1, 0);
  let put = false;
  const stow = () => {
      if (!put) rods.put(g);
      put = true;
    },
    clang = () => sfx.play('rod', { gain: 1.1, prio: true, at: g.position });
  ship.kick(1);
  launch('rod');
  fx.punch(0.16, 0, 0.05);
  if (o instanceof Sim.Rail) {
    // 打敵人：一直線穿過整排
    const draw = () => {
      const a = foes.a,
        W = new V3().copy(o.w as any);
      g.position.copy(W);
      g.quaternion.setFromUnitVectors(up, d.copy(o.d as any).applyQuaternion(foes.q as any));
      g.scale.setScalar(Math.max(0.12, a) * 0.8);
      streak(foes.out(o.L), W, 0.03, 16, 0.4, [0.008 * a, 0.014 * a]);
    };
    return run(o, draw, () => {
      stow();
      if (o.done === 'hit') clang();
    });
  }
  const draw = () => {
    if (put) return;
    d.subVectors(o.P as any, o.L as any);
    if (d.lengthSq() > 1e-9) g.quaternion.setFromUnitVectors(up, d.normalize());
    g.position.copy(o.P as any);
    g.scale.setScalar(lerp(0.35, 1, o.x));
    streak(o.L, o.P, 0.02, 14, 0.35, [0.006, 0.011]);
    if (!o.in) return;
    stow();
    clang();
  };
  run(o, draw, stow);
}

/* 7 行星切割環 */
export const hoops = new Pool(() => {
  const m = blasts.part(1);
  scene.add(m);
  return m;
});
function cutter(n: any) {
  if (n.foe) return saw(n);
  const m = hoops.get(),
    A = ship.bow(),
    [cr, cu] = camAxes(),
    o = new Sim.Cutter(range, n, new Sim.Vec3().copy(cu.multiplyScalar(0.85).addScaledVector(cr, 0.5))),
    bas = new THREE.Matrix4(),
    snd = sfx.play('cutter', { loop: true, gain: 0.55 });
  ship.kick(1);
  launch('cutter');
  m.b = 0;
  const draw = (dt: number) => {
    m.quaternion.setFromRotationMatrix(bas.makeBasis(toWorld(n), toWorld(o.E), toWorld(o.X)));
    if (o.close < 1) {
      const x = o.close;
      // 先飛遠再變大，才不會貼著鏡頭掃過去
      m.position.copy(A).multiplyScalar(1 - sstep(0.02, 0.8, x));
      m.scale.setScalar(lerp(0.05, 1.5, Math.pow(sstep(0.05, 0.8, x), 1.6)) - 0.28 * sstep(0.72, 1, x));
      m.a = sstep(0, 0.2, x) * 0.9;
      return;
    }
    m.position.set(0, 0, 0);
    m.scale.setScalar(lerp(1.22, 1.035, sstep(0, 0.12, o.x)));
    m.a = 1 + 0.25 * Math.sin(o.t * 60);
    m.b = o.to;
    fx.shake = Math.max(fx.shake, 0.2);
    for (const s of [o.to, -o.to]) {
      const w = toWorld(o.at(s));
      parts.emit(K.GLOW, w.x * 1.02, w.y * 1.02, w.z * 1.02, 0, 0, 0, 0.06, rnd(0.12, 0.17), 1.2, 2.6, 2);
      for (let i = dt * 150; i > 0; i--) if (Math.random() < i) jetPuff(w, 0.45);
    }
  };
  run(o, draw, () => {
    hoops.put(m);
    snd?.stop(0.2);
    if (o.done === 'hit') sfx.play('asteroid', { gain: 0.9, rate: 1.3 });
  });
}
// 打敵人：縮小成一輪飛鋸，沿路切過去
function saw(n: any) {
  const m = hoops.get(),
    o = new Sim.Saw(range, n),
    snd = sfx.play('cutter', { loop: true, gain: 0.5, rate: 1.25, at: n.foe.w });
  ship.kick(1);
  launch('cutter');
  m.b = 0;
  const draw = () => {
    const t = o.t;
    m.position.copy(o.w);
    snd?.move?.(o.w);
    m.quaternion.setFromUnitVectors(_s.set(0, 0, 1), o.d).premultiply(foes.Q);
    m.rotateZ(t * 16);
    m.scale.setScalar(o.r * foes.a);
    m.b = (t * 9) % PI;
    m.a = 1.4 * (1 - sstep(1.3, 1.6, t));
  };
  run(o, draw, () => {
    hoops.put(m);
    snd?.stop(0.2);
  });
}

/* 8 冰凍射線：光束。同時只畫最後射出的那一道 */
let iceRay: any = null;
function icy(o: any, rate: number, draw: any) {
  const B = beamIce.material.uniforms,
    snd = sfx.play('freeze', { loop: true, gain: 0.6, rate, at: o.w });
  ship.kick(1);
  iceRay = o;
  const each = (dt: any) => {
    const A = ship.bow();
    B.A.value.copy(A);
    B.B.value.copy(o.w);
    snd?.move?.(o.w);
    draw(dt, B, A);
    beamIce.visible = true;
  };
  run(o, each, () => {
    if (iceRay === o) beamIce.visible = false;
    snd?.stop(0.25);
  });
}
// 打敵人：凍住目標和旁邊的敵人
function chill(n: any) {
  const o = new Sim.Chill(range, n, e => foes.sparks(e.w, 16, [0.8, 1.7, 2.4]));
  icy(o, 1.1, (_dt: any, B: any, A: any) => {
    const a = foes.a;
    B.M.value.copy(A).add(o.w).multiplyScalar(0.5);
    B.uP.value = sstep(0, 0.1, o.x) * sstep(1, 0.8, o.x);
    B.uW.value = (0.05 * a) / Math.max(0.3 * a, camera.position.distanceTo(o.w as any));
  });
}
function freeze(n: any) {
  if (n.foe) return chill(n);
  const o = new Sim.Freeze(range, n),
    f = o.f;
  fx.wave(n, { d: ARMS.freeze.time * 1.15, max: f.max, w: 0.03, c: [0.35, 1.3, 2] });
  icy(o, 1, (dt: number, B: any, A: any) => {
    const { x, t, w } = o;
    B.M.value.copy(arc(A, w));
    B.uP.value = sstep(0, 0.06, x) * sstep(1, 0.88, x) * (0.85 + 0.15 * Math.sin(t * 50));
    B.uW.value = 0.075 / Math.max(0.4, camera.position.distanceTo(w as any));
    fx.light(n, shrink.light({ h: 0.2, c: [0.25, 0.8, 1.4], d: 0.2, f: 7 }));
    fx.shake = Math.max(fx.shake, 0.07);
    for (let i = dt * 110; i > 0; i--)
      if (Math.random() < i) {
        const q = toWorld(
            n
              .clone()
              .addScaledVector(tangent(n), Math.tan(Math.min(1.2, f.r)) * Math.sqrt(Math.random()))
              .normalize(),
          ),
          v = rvec(0.12).addScaledVector(q, rnd(0.05, 0.4));
        parts.emit(
          K.MOTE,
          q.x * 1.005,
          q.y * 1.005,
          q.z * 1.005,
          v.x,
          v.y,
          v.z,
          rnd(0.5, 1.3),
          rnd(0.003, 0.007),
          0.45,
          1,
          1.4,
        );
      }
    if (Math.random() < dt * 20) {
      const v = rvec(0.1);
      parts.emit(
        K.SMOKE,
        w.x,
        w.y,
        w.z,
        w.x * 0.15 + v.x,
        w.y * 0.15 + v.y,
        w.z * 0.15 + v.z,
        rnd(1, 2),
        rnd(0.05, 0.1),
        0.28,
        0.36,
        0.42,
      );
    }
  });
}

/* 武器配方表：加新武器只要在這裡加一列。hold＝按住時的連發間隔（模擬秒），ret＝準星大小；kind＝武器庫分類，desc＝說明；gist＝手機武器庫卡片上的一句話，最多 8 個字；圖示皆原創 */
/* short 是手機開火鍵上的名字，最多三個字 */
export const WEAPONS = [
  {
    id: 'laser',
    kind: '光束',
    short: '雷射',
    gist: '燒溝、打穿地核',
    desc: '按住拖曳燒出溝槽；停在一點會聚焦，打穿地核。',
    name: '軌道雷射',
    hold: 0,
    ret: 0.045,
    fire: null,
    icon: '<ellipse cx="16" cy="6.500" rx="9" ry="3.300"/><path d="M11.500 9.500 16 27l4.500-17.500M16 11v9"/><path d="M8 27c2-1.600 4-1.600 5.500 0M18.500 27c1.500-1.600 3.500-1.600 5.500 0"/>',
  },
  {
    id: 'missile',
    kind: '投射',
    short: '飛彈',
    gist: '七發連續轟炸',
    desc: '七發飛彈弧線飛入，連續炸出熔岩坑。',
    name: '洲際飛彈齊射',
    hold: 0.34,
    ret: 0.17,
    fire: (n: any) => missiles.launch(n),
    icon: '<path d="M6 19V9.500C6 7 7.500 5 7.500 5S9 7 9 9.500V19zM14.500 24V12c0-3 1.700-5.500 1.700-5.500S18 9 18 12v12zM23 19V9.500C23 7 24.500 5 24.500 5S26 7 26 9.500V19z"/><path d="M7.500 21.500v3M16.200 26.500v2.500M24.500 21.500v3"/>',
  },
  {
    id: 'asteroid',
    kind: '投射',
    short: '小行星',
    gist: '砸出大片岩漿',
    desc: '斜角撞上地表，留下大片岩漿坑與碎石。',
    name: '小行星撞擊',
    hold: 0.6,
    ret: 0.2,
    fire: asteroid,
    icon: '<path d="m9 17 3.500-4 5.500-.5 4 3.500.5 5.500-3.500 4.500-6 .8-4.500-4z"/><path d="m13 18 3 1.500-1 3.500M19 12.500 27 4M22.500 16 29 9.500M14.500 11 21 4"/>',
  },
  {
    id: 'antimatter',
    kind: '特裝',
    short: '反物質',
    gist: '內吸後撕開地表',
    desc: '先向內吸，再撕開一大片地表。',
    name: '反物質炸彈',
    hold: 1.3,
    ret: 0.4,
    fire: antimatter,
    icon: '<circle cx="16" cy="16" r="2.600" fill="currentColor"/><ellipse cx="16" cy="16" rx="12" ry="4.600" transform="rotate(38 16 16)"/><ellipse cx="16" cy="16" rx="12" ry="4.600" transform="rotate(-38 16 16)"/>',
  },
  {
    id: 'blackhole',
    kind: '特裝',
    short: '黑洞',
    gist: '吞噬後引爆',
    desc: '懸浮四秒吞噬地表，最後蒸發引爆。',
    name: '微型黑洞',
    hold: 1.6,
    ret: 0.3,
    fire: blackhole,
    icon: '<circle cx="16" cy="16" r="5" fill="currentColor" stroke="none"/><path d="M10.200 18.200C5 20.500 2.500 22.800 3.300 24.300c1.200 2.200 8.800.3 16-3.700s11.500-8.700 10.300-10.800c-.8-1.500-4.200-1.200-8.800.4"/><path d="M8.500 12a8.500 8.500 0 0 1 9-4.300M23.500 20a8.500 8.500 0 0 1-9 4.300"/>',
  },
  {
    id: 'rod',
    kind: '投射',
    short: '穿甲棒',
    gist: '瞬間貫穿星球',
    desc: '不帶炸藥，一瞬間貫穿整顆星球。',
    name: '動能穿甲棒',
    hold: 0.8,
    ret: 0.1,
    fire: rod,
    icon: '<path d="M27 5 13.500 18.500M24 4l4 4M16 16l-3 3"/><circle cx="11" cy="21" r="7.500"/><path d="m15 17-8.500 8.500M5 27l-2 2M8.500 28.500 7 30M3.500 23.500 2 25"/>',
  },
  {
    id: 'cutter',
    kind: '光束',
    short: '切割環',
    gist: '沿大圓切一圈',
    desc: '光環套住星球，沿大圓切一整圈。',
    name: '行星切割環',
    hold: 3.4,
    ret: 0.24,
    fire: cutter,
    icon: '<circle cx="16" cy="16" r="7"/><ellipse cx="16" cy="16" rx="13.500" ry="4.200" transform="rotate(-24 16 16)"/><path d="m27.500 9 1.500-3M28.500 11.500l2.500-.5M4.500 23 3 26M3.500 20.500 1 21"/>',
  },
  {
    id: 'freeze',
    kind: '光束',
    short: '冰凍',
    gist: '結凍後傷害更高',
    desc: '凍結地表並停電，之後的傷害變成 1.7 倍。',
    name: '冰凍射線',
    hold: 1.8,
    ret: 0.42,
    fire: freeze,
    icon: '<path d="M16 3v26M4.700 9.500l22.600 13M27.300 9.500l-22.600 13M12.500 5 16 8.500 19.500 5M12.500 27l3.500-3.500 3.500 3.500M5 14l4.700-1.300L8.500 8M27 18l-4.700 1.300 1.200 4.700M27 14l-4.700-1.300L23.500 8M5 18l4.700 1.300L8.500 24"/>',
  },
  {
    id: 'gatling',
    kind: '投射',
    short: '機砲',
    gist: '掃射越打越準',
    desc: '按住掃射，越轉越準，還夾雜熾熱彈。',
    name: '旋管機砲',
    hold: 0.045,
    ret: 0.07,
    fire: gatling,
    icon: '<circle cx="16" cy="16" r="11"/><circle cx="16" cy="9.500" r="2.300"/><circle cx="21.600" cy="12.800" r="2.300"/><circle cx="21.600" cy="19.200" r="2.300"/><circle cx="16" cy="22.500" r="2.300"/><circle cx="10.400" cy="19.200" r="2.300"/><circle cx="10.400" cy="12.800" r="2.300"/>',
  },
  {
    id: 'quake',
    kind: '特裝',
    short: '震盪樁',
    gist: '裂縫連鎖噴發',
    desc: '釘進地殼錘三下，裂縫自己分岔，再沿線連鎖噴發。',
    name: '地殼震盪樁',
    hold: 2.4,
    ret: 0.3,
    fire: quake,
    icon: '<path d="M12 3h8v5h-8zM13.500 8v7h5V8M14 15l2 6 2-6"/><path d="M16 21l-4 2-3-1-4 3M16 21l3 3 4-1 4 3M16 21l-1 4 1.500 4M9 22l-1 4M23 23l.5-3"/>',
  },
  {
    id: 'flare',
    kind: '光束',
    short: '導流錨',
    gist: '背光面也打得到',
    desc: '從恆星扯下一股電漿甩過地表，背光面也打得到。',
    name: '日冕導流錨',
    hold: 3.6,
    ret: 0.26,
    fire: flare,
    icon: '<path d="M3 3a9 9 0 0 1 9 0 9 9 0 0 1 0 9"/><path d="M11 10c5 1 3 6 8 7s3 5 7 7M13 7c6 0 5 6 9 8s2 5 5 8M7 12c5 3 5 7 10 8s4 4 8 5"/><path d="M20 29c3-3 7-3 9-1"/>',
  },
  {
    id: 'drones',
    kind: '特裝',
    short: '獵機',
    gist: '自己找敵人打',
    desc: '六架小獵機盤旋十秒，自己找目標，優先打敵人。',
    name: '自律獵機群',
    hold: 2.8,
    ret: 0.34,
    fire: drones,
    icon: '<path d="m16 4 3 6 6 3-6 1.500-3 3.500-3-3.500L7 13l6-3zM7 19l1.800 3.500L12 24l-3.200 1L7 27.500 5.200 25 2 24l3.200-1.500zM25 19l1.800 3.500L30 24l-3.200 1-1.800 2.500-1.800-2.500-3.200-1 3.200-1.500z"/>',
  },
  {
    id: 'lance',
    kind: '特裝',
    short: '長槍',
    gist: '蓄力後擲出引爆',
    desc: '按住蓄力，最多三段，放開擲出後從星球內部引爆，再飛回手上；蓄滿三段會貫穿整顆星球；輕點是短刺，機甲蓄力中噴射會連人帶槍突刺。',
    name: '蓄力長槍',
    hold: 0,
    ret: 0.12,
    fire: () => lance.begin(),
    icon: '<path d="M28 4 20 7.500 24.500 12z" fill="currentColor"/><path d="M22 10 5 27M19 7.500l-1 5M24.500 13l-5 1"/><path d="M9.500 17.500a7 7 0 0 0 5 5"/><path d="M4 21c-1 3-1 5-.5 7.500C6 29 8 29 11 28"/>',
  },
  {
    id: 'grapple',
    kind: '特裝',
    short: '抓鉤',
    gist: '抓住甩開再砸出去',
    desc: '按住抓住敵艦，繞著身邊越甩越快，放開往準心砸出去；越重、甩越滿，砸得越深。甩滿兩段能把衛星扯下來，旗艦核心快沒血時能整艘拖走；附近沒有敵人就撕起一塊地殼來砸。輕點是抓了立刻砸。',
    name: '重力抓鉤',
    hold: 0,
    ret: 0.14,
    fire: () => grapple.begin(),
    icon: '<path d="M4 28 14.500 17.500"/><path d="M5.500 23.500l3 3M9 20l3 3"/><path d="M13 14.500l4.500 4.500"/><path d="M15 12c-1.500-5 2-9 8-9l-1.500 3.500c-2.500.3-3.800 2-3.500 4.500zM20 17c5 1.500 9-2 9-8l-3.500 1.500c-.3 2.500-2 3.800-4.500 3.500z" fill="currentColor"/><circle cx="25" cy="7" r="2"/>',
  },
  {
    id: 'rift',
    kind: '特裝',
    short: '次元斬',
    gist: '畫一條線切開一切',
    desc: '按住拉一條線，時間變慢；放開收刀，線上的敵艦不論遠近一起裂開，星球裂出峽谷。輕點是短短一刀。',
    name: '次元斬',
    hold: 0,
    ret: 0.12,
    fire: () => rift.begin(),
    icon: '<path d="M2.500 23.500 29.500 8.500"/><path d="M8 14.500a9 9 0 0 1 14.500-5.200L8.700 17z" fill="currentColor"/><path d="M24.500 17.500A9 9 0 0 1 10 22.700L23.800 15"/><path d="M5 9l2 1.500M27 23l-2-1.500"/>',
  },
  {
    id: 'fist',
    kind: '特裝',
    short: '鐵拳',
    gist: '抓敵機、蓄能重拳',
    desc: '輕點抓住敵機，替你擋子彈，再點一下捏爆。按住蓄拳，最多三段，放開把敵機整架打飛，連旗艦都推得動。',
    name: '機甲鐵拳',
    hold: 0,
    ret: 0.16,
    fire: () => fist.begin(),
    icon: '<path d="M9 13.500V9a2.200 2.200 0 0 1 4.400 0V7.500a2.200 2.200 0 0 1 4.400 0V9a2.200 2.200 0 0 1 4.400 0v1.500a2 2 0 0 1 4 0V17c0 4-2 6-4.200 7.500V28H12v-3.500C9 22.500 6 20 5 16.500c-.6-2.200 2-3.500 4-3z"/><path d="M13.400 9v4.500M17.800 9v4.500M22.200 10.500v3M9 13.500c2 2 4.500 3 8 3"/><circle cx="16" cy="21" r="1.600" fill="currentColor"/>',
  },
  {
    id: 'arc',
    kind: '投射',
    short: '電弧網',
    gist: '敵人越擠電得越痛',
    desc: '射出慢速電漿球，碰到就放電，一個接一個跳，串到越多越痛；飛到一半再按一次會當場放電。海洋與氣態巨星會讓閃電爬滿半面。',
    name: '電弧網',
    hold: 1.7,
    ret: 0.22,
    fire: (n: any) => arcweb.fire(n),
    icon: '<circle cx="7" cy="24" r="3.500" fill="currentColor"/><path d="M10 21.500 13.500 16l2.500 2 3-7"/><circle cx="20.500" cy="8.500" r="2.500"/><path d="m22.500 10.500 1 5 2.500 1"/><circle cx="27.500" cy="19" r="2"/><path d="m16 18 1.500 6 3 .5"/><circle cx="23" cy="25.500" r="2"/><path d="M18 7 13 4"/>',
  },
];
/** 現在拿的武器如果是「按住蓄力、放開出手」的，是哪一個。開火鍵的外圈、滑到 ✕ 取消、早按都問它 */
export const charger = () =>
  Object.entries({ grapple, rift, fist }).find(([id, c]) => WEAPONS[game.weapon].id === id || c.on)?.[1] || lance;
/** 蓄力被選單、星圖、拍照或切走打斷：取消，不是放手出招 */
export const unwind = () => {
  const c = charger();
  if (c.on) c.cancel();
};
