/* ───────────── 特效：粒子池、碎石池、震波、光源、鏡頭 ───────────── */
import * as THREE from './three';
import { CALM, TUNE, V3, lerp, rnd, rvec } from './core';
import { game } from './state';
import { NL, NOISE, NW, PLASMA, RAMP } from './glsl';
import { SUN, fxTex, scene, setStage, post } from './render';
import { U, world } from './planet';
import PARTICLE_FRAG from '../shaders/particle.frag';
import PARTICLE_VERT from '../shaders/particle.vert';

export const phys = { solid: true },
  wells: any[] = []; // 重力井（黑洞／反物質內爆）：{p:V3, g:強度, eat:半徑}
export const K = { SPARK: 0, FIRE: 1, SMOKE: 2, GLOW: 3, MOTE: 4, TRAIL: 5 },
  KP = [
    [0.7, 1.7],
    [2.7, -0.06],
    [1.9, -0.03],
    [0, 0],
    [0.5, 0],
    [0, 0],
  ]; // [阻力, 重力]；TRAIL 是停在原地慢慢冷卻的航跡
export const parts = new (class {
  declare max: any;
  declare n: number;
  declare A: Float32Array;
  declare B: Float32Array;
  declare C: Float32Array;
  declare L: Float32Array<any>;
  declare at: any;
  declare g: any;
  declare mesh: Mesh3;
  constructor(max: number) {
    this.max = max;
    this.n = 0;
    this.A = new Float32Array(max * 4);
    this.B = new Float32Array(max * 4);
    this.C = new Float32Array(max * 4);
    this.L = new Float32Array(max);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['A', 'B', 'C'].map(k => {
      const a = new THREE.InstancedBufferAttribute((this as any)[k], 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('a' + k, a);
      return a;
    });
    g.instanceCount = 0;
    this.g = g;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { tB: fxTex.blast },
        vertexShader: PARTICLE_VERT,
        fragmentShader: PARTICLE_FRAG,
      }),
    );
    setStage(this.mesh, 6);
    post.soft.push(this.mesh);
  }
  emit(
    k: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    r: number,
    g: any,
    b: any,
  ) {
    const i = this.n < this.max ? this.n++ : (Math.random() * this.max) | 0,
      q = i * 4;
    this.A[q] = x;
    this.A[q + 1] = y;
    this.A[q + 2] = z;
    this.A[q + 3] = 0;
    this.B[q] = vx;
    this.B[q + 1] = vy;
    this.B[q + 2] = vz;
    this.B[q + 3] = size;
    this.C[q] = r;
    this.C[q + 1] = g;
    this.C[q + 2] = b;
    this.C[q + 3] = k;
    this.L[i] = 1 / life;
  }
  update(dt: number) {
    const { A, B, C, L } = this;
    for (let i = 0; i < this.n; i++) {
      const q = i * 4;
      A[q + 3] += dt * L[i];
      const k = C[q + 3];
      let x = A[q],
        y = A[q + 1],
        z = A[q + 2],
        r2 = x * x + y * y + z * z,
        kill = A[q + 3] >= 1 || (phys.solid && r2 < 0.985 && k !== K.GLOW);
      if (!kill && k !== K.GLOW) {
        const P = KP[k],
          dr = Math.exp(-P[0] * dt),
          ir = 1 / Math.sqrt(r2),
          g = phys.solid ? -P[1] * ir * ir * ir * dt : 0;
        let vx = B[q] * dr + x * g,
          vy = B[q + 1] * dr + y * g,
          vz = B[q + 2] * dr + z * g;
        for (const w of wells) {
          const X = w.p.x - x,
            Y = w.p.y - y,
            Z = w.p.z - z,
            d = X * X + Y * Y + Z * Z;
          if (d < w.eat * w.eat) {
            kill = true;
            break;
          }
          if (d < 1.6) {
            const f = (w.g * dt) / (d * Math.sqrt(d) + 0.02);
            vx += X * f;
            vy += Y * f;
            vz += Z * f;
          }
        }
        B[q] = vx;
        B[q + 1] = vy;
        B[q + 2] = vz;
        A[q] = x + vx * dt;
        A[q + 1] = y + vy * dt;
        A[q + 2] = z + vz * dt;
      }
      if (kill) {
        const l = --this.n;
        if (l !== i) {
          const p = l * 4;
          for (let c = 0; c < 4; c++) {
            A[q + c] = A[p + c];
            B[q + c] = B[p + c];
            C[q + c] = C[p + c];
          }
          L[i] = L[l];
        }
        i--;
      }
    }
    this.g.instanceCount = this.n;
    for (const a of this.at) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
    this.mesh.visible = this.n > 0;
  }
})(5200);

export const rocks = new (class {
  declare max: any;
  declare list: any[];
  declare ah: any;
  declare mesh: any;
  declare free: any;
  fell: (p: V3, s: number) => void = () => {}; // 落地時叫誰：由 damage 接上
  declare m: M4;
  declare sc: V3;
  declare dq: Quat;
  constructor(max: number) {
    this.max = max;
    this.list = [];
    const g = new THREE.IcosahedronGeometry(1, 1),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = 0.72 + 0.5 * Math.abs(Math.sin(p.getX(i) * 9.1 + p.getY(i) * 5.3 + p.getZ(i) * 7.7));
      p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.8, p.getZ(i) * s);
    }
    this.ah = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aH', this.ah);
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uSunW: { value: SUN } },
        vertexShader: `attribute float aH;varying float vH;varying vec3 vW,vO;void main(){vH=aH;vO=position;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `precision highp float;varying float vH;varying vec3 vW,vO;uniform vec3 uSunW;${NOISE}${RAMP}${PLASMA}void main(){float H=abs(vH);vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));float k=vn(vO*4.);gl_FragColor=vec4(vec3(.11,.09,.08)*(.06+1.7*max(dot(n,uSunW),0.))+(vH<0.?plasma(H*1.5-k*.8)*smoothstep(.25,.9,H-k*.45)*1.1:hot(H*.82-k*(1.-H*.6)*.6)),1.);}`,
      }),
      max,
    );
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.free = Array.from({ length: max }, () => ({
      p: new V3(),
      v: new V3(),
      q: new THREE.Quaternion(),
      w: new V3(),
      s: 0,
      h: 0,
      t: 0,
      land: false,
      cold: false,
    }));
    this.m = new THREE.Matrix4();
    this.sc = new V3();
    this.dq = new THREE.Quaternion();
  }
  clear() {
    this.free.push(...this.list);
    this.list.length = 0;
  }
  // cold：被長槍打碎的，燒的是青紫色的電漿而不是岩漿
  emit(p: any, v: any, s: number, h = 1, land = false, cold = false) {
    const o = this.free.pop();
    if (!o) return;
    o.p.copy(p);
    o.v.copy(v);
    o.s = s;
    o.h = h;
    o.t = 0;
    o.land = land;
    o.cold = cold;
    o.w.copy(rvec(rnd(2, 9)));
    this.list.push(o);
  }
  update(dt: number) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i];
      o.t += dt;
      const r2 = o.p.lengthSq();
      if (phys.solid) o.v.addScaledVector(o.p, (-1.35 * dt) / (r2 * Math.sqrt(r2)));
      else o.v.multiplyScalar(Math.exp(-dt * 0.45));
      let die = o.t > (phys.solid ? 9 : 40) || r2 > 60;
      for (const w of wells) {
        this.sc.subVectors(w.p, o.p);
        const d = this.sc.length();
        if (d < w.eat * 1.2) {
          die = true;
          break;
        }
        if (d < 1.5) o.v.addScaledVector(this.sc, (w.g * 1.1 * dt) / (d * d * d + 0.02));
      }
      o.p.addScaledVector(o.v, dt);
      o.h = Math.max(0, o.h - dt * 0.32);
      const a = o.w.length() * dt;
      if (a > 0) o.q.multiply(this.dq.setFromAxisAngle(this.sc.copy(o.w).normalize(), a));
      if (o.h > 0.25 && Math.random() < dt * 24 * o.h)
        parts.emit(
          K.FIRE,
          o.p.x,
          o.p.y,
          o.p.z,
          o.v.x * 0.35,
          o.v.y * 0.35,
          o.v.z * 0.35,
          rnd(0.18, 0.4),
          o.s * 1.25,
          ...((o.cold ? [0.2, 0.42, 0.85] : [0.8, 0.32, 0.08]) as [number, number, number]),
        );
      if (!die && r2 < 0.99 && game.mode === 'play') {
        die = true;
        if (o.land) this.fell(o.p, o.s);
      } else if (!die && phys.solid && r2 < 0.9) die = true;
      if (die) {
        this.free.push(o);
        L[i] = L[L.length - 1];
        L.pop();
      }
    }
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      this.m.compose(o.p, o.q, this.sc.setScalar(o.s));
      this.mesh.setMatrixAt(i, this.m);
      this.ah.array[i] = o.cold ? -o.h : o.h;
    }
    this.mesh.count = L.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.ah.needsUpdate = true;
  }
})(340);

interface FxShape {
  shake: number;
  stop: number;
  /** 還要幾秒才能再停頓一次、上次停多久 */
  rest: number;
  held: number;
  flash: V3;
  expo: number;
  ca: number;
  waves: any;
  lights: any;
  wi: number;
  li: number;
  wave(n: any, a1: any): void;
  light(n: any, a1: any): void;
  /** 大爆炸時鏡頭往後讓一下（0–1）：pull 是目標，far 是現在 */
  pull: number;
  far: number;
  /** 出手那一刻的後座（0–1）：一下就到，很快收回 */
  jab: number;
  punch(shake: any, stop?: number, flash?: number, c?: number[]): void;
  update(dt: any, rd: any): void;
  nova?: any;
}
export const fx: FxShape = {
  shake: 0,
  stop: 0,
  rest: 0,
  held: 0,
  pull: 0,
  far: 0,
  jab: 0,
  flash: new V3(),
  expo: 0,
  ca: 0,
  waves: Array.from({ length: NW }, () => ({ t: 9, d: 1 })),
  lights: Array.from({ length: NL }, () => ({ t: 9, d: 1 })),
  wi: 0,
  li: 1,
  wave(n, { d = 1.2, max = 0.6, w = 0.05, c = [2, 1.2, 0.6], delay = 0 }) {
    const o = this.waves[(this.wi = (this.wi + 1) % NW)];
    Object.assign(o, { t: -delay, d, max, w, c });
    U.uWA.value[this.wi].set(n.x, n.y, n.z, 0);
  },
  light(n, { h = 0.25, c = [6, 3.4, 1.4], d = 0.5, f = 9 }) {
    this.li = (this.li % (NL - 1)) + 1;
    Object.assign(this.lights[this.li], { t: 0, d, c });
    U.uLA.value[this.li].set(n.x * (1 + h), n.y * (1 + h), n.z * (1 + h), f);
  },
  punch(shake, stop = 0, flash = 0, c = [1, 0.85, 0.65]) {
    this.shake = Math.min(1.7, this.shake + shake);
    // 連續命中時，0.25 秒內不再重複停頓，除非這一下明顯更重，否則會變成卡頓
    if (stop && (this.rest <= 0 || stop > this.held * 1.4)) {
      this.stop = Math.max(this.stop, stop * (TUNE.stop as any));
      this.held = stop;
      this.rest = 0.25;
    }
    const k = flash * (CALM ? 0.25 : 1) * (TUNE.flash as any);
    this.flash.x += c[0] * k;
    this.flash.y += c[1] * k;
    this.flash.z += c[2] * k;
    this.ca = Math.min(0.05, this.ca + shake * 0.012);
  },
  update(dt, rd) {
    for (let i = 0; i < NW; i++) {
      const o = this.waves[i],
        b = U.uWB.value[i];
      o.t += dt;
      if (o.t < 0 || o.t >= o.d) {
        b.w = 0;
        continue;
      }
      const x = o.t / o.d,
        e = 1 - Math.pow(1 - x, 2.2),
        f = Math.pow(1 - x, 1.5);
      U.uWA.value[i].w = e * o.max;
      b.set(o.c[0] * f, o.c[1] * f, o.c[2] * f, o.w * (0.5 + x));
    }
    for (let i = 1; i < NL; i++) {
      const o = this.lights[i],
        b = U.uLB.value[i];
      o.t += dt;
      if (o.t >= o.d) {
        b.set(0, 0, 0);
        continue;
      }
      const f = Math.pow(1 - o.t / o.d, 2);
      b.set(o.c[0] * f, o.c[1] * f, o.c[2] * f);
    }
    this.nova = Math.max(0, (this.nova || 0) - rd * 0.55);
    this.flash.multiplyScalar(Math.exp(-rd * lerp(8.5, 2.2, this.nova)));
    this.shake = Math.max(0, this.shake - rd * (1.1 + this.shake * 0.9));
    this.rest = Math.max(0, this.rest - rd);
    this.ca *= Math.exp(-rd * 7);
    this.jab *= Math.exp(-rd * 15);
    // 很快讓開，慢慢靠回來
    this.pull *= Math.exp(-rd * 2.4);
    this.far += (this.pull - this.far) * (1 - Math.exp(-rd * (this.pull > this.far ? 16 : 5)));
  },
};

export const toWorld = (n: any, r = 1) =>
    new V3().copy(n).applyQuaternion(world.getWorldQuaternion(_q)).multiplyScalar(r),
  _q = new THREE.Quaternion();
export const toLocal = (p: any) => new V3().copy(p).applyQuaternion(world.getWorldQuaternion(_q).invert()).normalize();
export function burst(
  n: any,
  {
    sparks = 0,
    fire = 0,
    smoke = 0,
    debris = 0,
    v = 1,
    s = 1,
    col = [2.4, 1.3, 0.45],
    glow = 0,
    axis = null,
    land = 0,
  }: any,
) {
  // n：世界座標法線
  const q = TUNE.parts;
  sparks *= q as any;
  fire *= q as any;
  smoke *= q as any;
  debris *= q as any;
  const p = n.clone().multiplyScalar(1.005),
    o = (a: number, b: number, sp: any) => {
      const d = rvec(sp).addScaledVector(n, rnd(a, b));
      if (axis) d.addScaledVector(axis, rnd(0, 0.9) * b * 0.6);
      return d.multiplyScalar(v);
    };
  for (let i = 0; i < sparks; i++) {
    const d = o(0.35, 1.7, 0.75);
    parts.emit(
      K.SPARK,
      p.x,
      p.y,
      p.z,
      d.x,
      d.y,
      d.z,
      rnd(0.5, 1.7),
      rnd(0.0035, 0.0085) * s,
      col[0] * 1.7,
      col[1] * 1.6,
      col[2] * 1.5,
    );
  }
  for (let i = 0; i < fire; i++) {
    const d = o(0.1, 0.8, 0.45),
      j = rvec(0.03 * s);
    parts.emit(
      K.FIRE,
      p.x + j.x,
      p.y + j.y,
      p.z + j.z,
      d.x,
      d.y,
      d.z,
      rnd(0.35, 0.95),
      rnd(0.04, 0.1) * s,
      col[0] * 1.3,
      col[1] * 1.2,
      col[2] * 1.1,
    );
  }
  for (let i = 0; i < smoke; i++) {
    const d = o(0.05, 0.45, 0.28);
    parts.emit(K.SMOKE, p.x, p.y, p.z, d.x, d.y, d.z, rnd(1.2, 3), rnd(0.05, 0.11) * s, 0.045, 0.038, 0.036);
  }
  const cold = col[2] > col[0] * 2 && col[1] > col[0] * 1.2;
  for (let i = 0; i < debris; i++) {
    const d = o(0.55, 1.35, 0.55);
    rocks.emit(p, d, Math.pow(Math.random(), 2) * 0.02 * s + 0.004, rnd(0.6, 1) * (cold ? 0.5 : 1), i < land, cold);
  }
  if (glow)
    parts.emit(
      K.GLOW,
      n.x * 1.03,
      n.y * 1.03,
      n.z * 1.03,
      0,
      0,
      0,
      0.26,
      glow,
      col[0] * 1.15,
      col[1] * 1.15,
      col[2] * 1.15,
    );
}
