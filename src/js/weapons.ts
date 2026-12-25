import * as THREE from './three';
import * as Sim from '../sim/index';
import { PI, TAU, V3, clamp, lerp, rnd, rvec, sstep, tangent } from './core';
import { game } from './state';
import { NOISE, RAMP } from './glsl';
import { GLOW, SUN, camera, post, scene, setStage } from './render';
import { U } from './planet';
import { K, fx, parts, rocks, toLocal, toWorld } from './fx';
import { Pool } from './pool';
import { ARMS, entities, range, run, spot } from './range';
import { arc, beamIce, ship } from './ship';
import { foes } from './foes';
import { drones, flare, gatling, quake } from './arms';
import { lance } from './lance';
import { sfx } from './sound';
import ACCRETION_FRAG from '../shaders/accretion.frag';
import GATE_FRAG from '../shaders/gate.frag';

// 出手那一聲，每把武器不同；命中的聲音另外放。小行星是開門丟進來的，所以是躍遷聲
const LAUNCH: Record<string, [string, any]> = {
  missile: ['boost', { rate: 1.2, gain: 0.5 }],
  asteroid: ['jump', { offset: 0.86, rate: 1.4, gain: 0.3, dur: 1.2 }],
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
/* 一次畫完一群零件：零件在程式裡只是空的 Object3D（位置、大小、要不要顯示照常設定），
   每幀要畫之前才把看得到的收成一份清單，用一道繪圖指令畫完。所以同時有幾顆、每顆幾個零件，都不會多花指令。
   kinds 是各種零件的模型，併成一份；著色器用 aK 挑出這一份要畫哪一種，其餘縮成一點 */
const PICK = `attribute float aP;attribute vec3 aK;varying float vA;`,
  SKIP = `if(abs(aP-aK.x)>.5){gl_Position=vec4(2.,2.,2.,1.);return;}vA=aK.y;`;
class Crowd {
  parts: any[] = [];
  mesh: any;
  k: any;
  sorted: boolean; // 半透明的要由遠到近，而且同一種的先畫完
  constructor(kinds: Geo[], mat: any, N: number, order = 0, sorted = false) {
    const g = fuse(kinds);
    this.sorted = sorted;
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aK', this.k);
    this.mesh = new THREE.InstancedMesh(g, mat, N);
    this.mesh.N = N;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    setStage(this.mesh, order, true);
    crowds.push(this);
  }
  /** 加一個第 kind 種的零件；a 是它自己的數值（著色器裡的 vA），b 留給各材質用（aK.z） */
  part(kind = 0) {
    const o: any = new THREE.Object3D();
    o.kind = kind;
    o.a = 1;
    o.b = 0;
    this.parts.push(o);
    return o;
  }
  gather(cam: any) {
    let L = this.parts.filter(o => o.visible && o.parent?.visible);
    if (this.sorted && L.length > 1) {
      const e = cam.matrixWorldInverse.elements,
        z = (o: any) =>
          e[2] * o.matrixWorld.elements[12] + e[6] * o.matrixWorld.elements[13] + e[10] * o.matrixWorld.elements[14];
      L = L.sort((a, b) => a.kind - b.kind || z(a) - z(b));
    }
    const n = Math.min(L.length, this.mesh.N);
    for (let i = 0; i < n; i++) {
      this.mesh.setMatrixAt(i, L[i].matrixWorld);
      this.k.setXYZ(i, L[i].kind, L[i].a, L[i].b);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = n > 0;
  }
}
const crowds: Crowd[] = [];
// 幾份模型併成一份，aP 記每個頂點屬於第幾份
function fuse(L: Geo[]) {
  const P: number[] = [],
    N: number[] = [],
    T: number[] = [],
    K: number[] = [],
    I: any = [];
  L.forEach((g, k) => {
    const n = K.length,
      c = g.attributes.position.count;
    P.push(...g.attributes.position.array);
    N.push(...g.attributes.normal.array);
    T.push(...g.attributes.uv.array);
    for (let i = 0; i < c; i++) K.push(k);
    if (g.index) for (const i of g.index.array) I.push(n + i);
    else for (let i = 0; i < c; i++) I.push(n + i);
  });
  const g = new THREE.BufferGeometry(),
    f = (a: any, n: number) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f(P, 3));
  g.setAttribute('normal', f(N, 3));
  g.setAttribute('uv', f(T, 2));
  g.setAttribute('aP', f(K, 1));
  g.setIndex(I);
  return g;
}
scene.onBeforeRender = (_r, _s, cam) => {
  for (const c of crowds) c.gather(cam);
};

/* 金屬彈體：飛彈、反物質彈的核與兩圈環、軌道棒 */
const vec3s = (L: any) => L.map((c: any) => new V3(...(c as [number, number, number])));
const metals = new Crowd(
  [
    new THREE.CylinderGeometry(0.0012, 0.0075, 0.05, 8).translate(0, 0.01, 0),
    new THREE.OctahedronGeometry(0.02, 0),
    new THREE.TorusGeometry(0.036, 0.0028, 8, 36),
    new THREE.TorusGeometry(0.046, 0.0028, 8, 36),
    new THREE.CylinderGeometry(0.0035, 0.0075, 0.34, 10),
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
        ]),
      },
      uG: {
        value: vec3s([
          [0.25, 0.1, 0.02],
          [0.9, 0.7, 3.6],
          [0.35, 0.3, 1.3],
          [0.35, 0.3, 1.3],
          [1.6, 1, 0.5],
        ]),
      },
    },
    vertexShader: `${PICK}uniform vec3 uC[5],uG[5];varying vec3 vN,vW;flat varying vec3 c,g;void main(){${SKIP}int k=int(aP+.5);c=uC[k];g=uG[k];vec4 w=instanceMatrix*vec4(position,1.);vN=mat3(instanceMatrix)*normal;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 vN,vW;flat varying vec3 c,g;uniform vec3 uSunW;void main(){vec3 n=normalize(vN);float f=pow(1.-abs(dot(n,normalize(cameraPosition-vW))),2.);gl_FragColor=vec4(c*(.08+1.7*max(dot(n,uSunW),0.))+g*(.15+f),1.);}`,
  }),
  128,
);

/* 2 飛彈齊射 */
export const missiles = {
  logic: new Sim.Volley(range, {
    trail: o => missiles.trail(o),
    hit(o, w) {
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
    const g = lerp(0.4, 1, sstep(0, 0.45, o.x)),
      c = Math.min(8, Math.ceil(o.p.distanceTo(o.l) / 0.028));
    for (let k = 0; k < c; k++) {
      const f = k / c,
        X = lerp(o.l.x, o.p.x, f),
        Y = lerp(o.l.y, o.p.y, f),
        Z = lerp(o.l.z, o.p.z, f),
        drift = (v: number) => [rnd(-v, v), rnd(-v, v), rnd(-v, v)] as [any, any, any];
      parts.emit(K.FIRE, X, Y, Z, ...drift(0.03), rnd(0.14, 0.3), rnd(0.012, 0.02) * g, 3.4, 1.9, 0.7);
      if (k % 2) parts.emit(K.SMOKE, X, Y, Z, ...drift(0.02), rnd(0.5, 1.1), rnd(0.012, 0.02) * g, 0.12, 0.115, 0.11);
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
  const u = { uTime: U.uTime, uSunW: { value: SUN }, uD: { value: new V3() }, uI: { value: 1 } };
  (g as any).rock = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 vW,vO;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vW,vO;uniform vec3 uSunW,uD;${NOISE}${RAMP}void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));float k=fbm(vO*3.,4),f=max(dot(n,uD),0.);gl_FragColor=vec4(vec3(.17,.13,.11)*(.3+k)*(.06+1.8*max(dot(n,uSunW),0.))+hot(f*1.05+(1.-smoothstep(.0,.12,abs(k-.5)))*.38),1.);}`,
    }),
  );
  (g as any).tail = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 40),
    new THREE.ShaderMaterial({
      uniforms: u,
      ...GLOW,
      vertexShader: `varying vec3 vO;varying float vF;void main(){vO=position;vec3 q=position;float t=max(-q.z,0.);q.xy*=mix(1.32,.12,pow(t,.8));q.z=q.z>0.?q.z*1.25:q.z*8.5;vec4 w=modelMatrix*vec4(q,1.);vec3 n=normalize(mat3(modelMatrix)*vec3(position.xy,position.z*.1+.001));vF=abs(dot(n,normalize(cameraPosition-w.xyz)));gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vO;varying float vF;uniform float uTime,uI;${NOISE}void main(){float t=clamp(-vO.z,0.,1.),n=fbm(vec3(vO.xy*2.6,vO.z*3.4+uTime*7.),4);float a=smoothstep(.12+t*.38,.95,n+(1.-t)*.42)*vF*vF*(1.-t);gl_FragColor=vec4(mix(vec3(1.9,1.1,.4),vec3(1.3,.22,.03),t)*a*1.5*uI,1.);}`,
    }),
  );
  (g as any).tail.renderOrder = 5;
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
    g.u.uI.value = lerp(0.22, 1, x * x);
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

/* 4 反物質：內吸時畫面收縮、壓暗、短暫靜音，炸開是藍紫色的衝擊球 */
export const bombs = new Pool(() => {
  const g = new THREE.Group();
  (g as any).rings = [metals.part(2), metals.part(3)];
  g.add(metals.part(1), ...(g as any).rings);
  scene.add(g);
  return g;
});
// 衝擊球：b 是用哪一格的顏色，a 是進度
const SHELLS = 12,
  shellU = {
    c1: { value: Array.from({ length: SHELLS }, () => new V3()) },
    c2: { value: Array.from({ length: SHELLS }, () => new V3()) },
  },
  blasts = new Crowd(
    [new THREE.SphereGeometry(1, 64, 40)],
    new THREE.ShaderMaterial({
      ...GLOW,
      side: THREE.DoubleSide,
      uniforms: shellU,
      vertexShader: `${PICK}varying vec3 vN,vV,vO;flat varying int vK;void main(){${SKIP}vK=int(aK.z+.5);vO=position;vec4 w=instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vN,vV,vO;varying float vA;flat varying int vK;uniform vec3 c1[${SHELLS}],c2[${SHELLS}];${NOISE}void main(){float uT=vA,f=1.-abs(dot(normalize(vN),normalize(vV))),n=fbm(vO*4.+uT*2.,5),w=smoothstep(.52,.6,n)*smoothstep(.7,.6,n);float a=pow(f,2.4)*1.3+w*.8+.08;float o=pow(1.-uT,1.7);gl_FragColor=vec4(mix(c1[vK],c2[vK],clamp(f+uT*.5,0.,1.))*a*o+vec3(1.)*pow(1.-uT,18.)*.9,1.);}`,
    }),
    SHELLS,
    5,
    true,
  );
export const shells = new Pool(() => {
  const m = blasts.part();
  m.b = (blasts.parts.length - 1) % SHELLS;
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
  const d = p.distanceTo(camera.position);
  _s.copy(p).project(camera);
  return { x: _s.x * 0.5 + 0.5, y: _s.y * 0.5 + 0.5, z: r / (2 * d * Math.tan((camera.fov * PI) / 360)) };
}
function antimatter(n: any) {
  const F = n.foe,
    z = F ? Math.max(0.12, foes.a) : 1,
    g = bombs.get(),
    I = ARMS.antimatter.suck,
    o = new Sim.Antimatter(range, n);
  ship.kick(1);
  launch('antimatter');
  let sucked = false;
  const draw = (dt: number) => {
    const { t, w, P, x, s } = o;
    g.rings[0].rotation.set(t * 7, t * 4, 0);
    g.rings[1].rotation.set(-t * 5, 0, t * 8);
    g.position.copy(P);
    if (o.st === 'fall') {
      g.scale.setScalar(lerp(0.45, 1, s) * z);
      if (Math.random() < dt * 90)
        parts.emit(K.MOTE, P.x, P.y, P.z, w.x * 0.2, w.y * 0.2, w.z * 0.2, 0.4, 0.012, 1, 0.8, 3.4);
      return;
    }
    if (!sucked) {
      sucked = true;
      sfx.duck(I / (game.time || 1));
      sfx.play('antimatter', { exact: true, rate: game.time || 1, gain: 1.1, prio: true, at: P });
    }
    g.scale.setScalar((1 - x * 0.7) * z);
    post.comp.uniforms.uDim.value = 1 - 0.68 * sstep(0, 0.8, x);
    pinch.set(P, 0.42 * x * x, 0.42);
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
          1.2,
          1,
          4,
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
    shell(w, F ? 0.42 * z : 0.78, F ? 0.8 : 1.15, [1.5, 1.1, 4.6], [0.5, 0.8, 3.6]);
    shell(w, F ? 0.72 * z : 1.25, F ? 1.1 : 1.7, [0.2, 0.25, 1.2], [0.35, 0.3, 1.5]);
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
    snd = sfx.play('blackhole', { exact: true, gain: 1, rate: game.time || 1, at: o.w });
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
    sfx.play('antimatter', { offset: 0.35, rate: 0.82, gain: 1.15, at: o.w });
  });
}
/* 6 動能穿甲棒 */
export const jetPuff = (w: any, k: number) => {
  const o = w.clone().normalize(),
    d = rvec(0.16 * k).addScaledVector(o, rnd(0.7, 2.2) * (0.4 + k));
  parts.emit(K.SPARK, o.x, o.y, o.z, d.x, d.y, d.z, rnd(0.5, 1.4), rnd(0.004, 0.009), 4.6, 2.6, 0.95);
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
      2.8,
      1.3,
      0.4,
    );
};
export function jet(n: any, life: number, k: number) {
  let t = 0;
  entities.push((dt: number) => {
    t += dt;
    if (t > life || game.mode !== 'play') return false;
    const w = toWorld(n),
      a = 1 - t / life;
    for (let i = dt * 260 * k * a; i > 0; i--) if (Math.random() < i) jetPuff(w, k * (0.5 + a));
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
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.011, 10, 180),
    new THREE.ShaderMaterial({
      ...GLOW,
      uniforms: { uA: { value: 1 }, uH: { value: 0 }, uTime: U.uTime },
      vertexShader: `varying vec3 vO,vN,vV;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vO,vN,vV;uniform float uA,uH,uTime;${NOISE}void main(){float a=abs(atan(vO.y,vO.x)),f=abs(dot(normalize(vN),normalize(vV))),n=vn(vec3(vO.xy*26.,uTime*9.)),h=exp(-abs(a-uH)*16.);gl_FragColor=vec4((vec3(.25,1.25,.95)*(.35+f*f*1.5)*(.55+.8*n)+vec3(2.6,3.2,2.8)*h*f)*uA,1.);}`,
    }),
  );
  m.renderOrder = 5;
  m.frustumCulled = false;
  scene.add(m);
  return m;
});
function cutter(n: any) {
  if (n.foe) return saw(n);
  const m = hoops.get(),
    u = m.material.uniforms,
    A = ship.bow(),
    [cr, cu] = camAxes(),
    o = new Sim.Cutter(range, n, new Sim.Vec3().copy(cu.multiplyScalar(0.85).addScaledVector(cr, 0.5))),
    bas = new THREE.Matrix4(),
    snd = sfx.play('cutter', { loop: true, gain: 0.55 });
  ship.kick(1);
  launch('cutter');
  u.uH.value = 0;
  const draw = (dt: number) => {
    m.quaternion.setFromRotationMatrix(bas.makeBasis(toWorld(n), toWorld(o.E), toWorld(o.X)));
    if (o.close < 1) {
      const x = o.close;
      // 先飛遠再變大，才不會貼著鏡頭掃過去
      m.position.copy(A).multiplyScalar(1 - sstep(0.02, 0.8, x));
      m.scale.setScalar(lerp(0.05, 1.5, Math.pow(sstep(0.05, 0.8, x), 1.6)) - 0.28 * sstep(0.72, 1, x));
      u.uA.value = sstep(0, 0.2, x) * 0.9;
      return;
    }
    m.position.set(0, 0, 0);
    m.scale.setScalar(lerp(1.22, 1.035, sstep(0, 0.12, o.x)));
    u.uA.value = 1 + 0.25 * Math.sin(o.t * 60);
    u.uH.value = o.to;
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
    u = m.material.uniforms,
    o = new Sim.Saw(range, n),
    snd = sfx.play('cutter', { loop: true, gain: 0.5, rate: 1.25, at: n.foe.w });
  ship.kick(1);
  launch('cutter');
  u.uH.value = 0;
  const draw = () => {
    const t = o.t;
    m.position.copy(o.w);
    snd?.move?.(o.w);
    m.quaternion.setFromUnitVectors(_s.set(0, 0, 1), o.d).premultiply(foes.Q);
    m.rotateZ(t * 16);
    m.scale.setScalar(o.r * foes.a);
    u.uH.value = (t * 9) % PI;
    u.uA.value = 1.4 * (1 - sstep(1.3, 1.6, t));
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
  icy(o, 1.1, (dt: any, B: any, A: any) => {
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
    fx.light(n, { h: 0.2, c: [0.25, 0.8, 1.4], d: 0.2, f: 7 });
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
export const WEAPONS = [
  {
    id: 'laser',
    kind: '光束',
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
    gist: '蓄力後擲出引爆',
    desc: '按住蓄力，最多三段，放開擲出後從星球內部引爆，再飛回手上；蓄滿三段會貫穿整顆星球；輕點是短刺，機甲蓄力中噴射會連人帶槍突刺。',
    name: '蓄力長槍',
    hold: 0,
    ret: 0.12,
    fire: () => lance.begin(),
    icon: '<path d="M28 4 20 7.500 24.500 12z" fill="currentColor"/><path d="M22 10 5 27M19 7.500l-1 5M24.500 13l-5 1"/><path d="M9.500 17.500a7 7 0 0 0 5 5"/><path d="M4 21c-1 3-1 5-.5 7.500C6 29 8 29 11 28"/>',
  },
];
