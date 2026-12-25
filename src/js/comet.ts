/* ───────────── 彗星 ─────────────
   軌道與長相由 src/sim/comet.ts 決定。彗髮、離子尾（筆直、背對恆星）與塵埃尾（彎的）一次畫完；
   靠近了才畫彗核，用的是小行星帶的石頭材質，所以不必多編著色器。
   它是可以直飛的目的地（spot 的格式和小行星帶一樣），飛到旁邊時會被它帶著走。 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { V3, sstep } from './core';
import { GLOW, scene, setStage } from './render';
import { starU, sunT, viewU } from './space';
import { belt } from './belt';
import { comp, rig, univ } from './universe';
import COMET_FRAG from '../shaders/comet.frag';
import COMET_VERT from '../shaders/comet.vert';

const _o = new V3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new V3(),
  _ax = new V3(0.3, 0.9, 0.2).normalize();
export const comet = new (class {
  def: Sim.Comet | null = null;
  spot: any = null;
  /** 上一幀在哪裡 */
  prev = new V3();
  u = {
    ...viewU,
    uUn: starU.uUn,
    uTime: sunT,
    uP: { value: new V3() },
    uD: { value: new V3() },
    uB: { value: new V3() },
    uL: { value: new THREE.Vector4() },
    uIon: { value: new V3() },
    uDust: { value: new V3() },
    uK: { value: 1 },
    uSeed: { value: 0 },
  };
  mesh: Mesh3;
  core: any = null;
  constructor() {
    const A: number[] = [],
      I: number[] = [],
      strip = (k: number, n: number) => {
        const o = A.length / 4;
        for (let i = 0; i <= n; i++) A.push(i / n, -1, k, 0, i / n, 1, k, 0);
        for (let i = 0; i < n; i++) {
          const j = o + i * 2;
          I.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
        }
      };
    strip(2, 64);
    strip(1, 32);
    const o = A.length / 4;
    A.push(-1, -1, 0, 0, 1, -1, 0, 0, -1, 1, 0, 0, 1, 1, 0, 0);
    I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((A.length / 4) * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(A), 4));
    g.setIndex(I);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        ...GLOW,
        side: THREE.DoubleSide,
        vertexShader: COMET_VERT,
        fragmentShader: COMET_FRAG,
      }),
    );
    setStage(this.mesh, 1, true);
    this.mesh.frustumCulled = true;
    g.boundingSphere = new THREE.Sphere();
  }
  enter(s: any, planets: any[]) {
    const d = (this.def = Sim.cometOf(s, planets));
    this.spot = d && {
      belt: true,
      name: d.name,
      kind: '彗星',
      star: s,
      R: 5,
      pos: new V3(),
      mesh: { position: new V3() },
      st: {},
    };
    if (!d) return;
    this.spot.pos.copy(Sim.orbitAt(d, univ.t));
    this.prev.copy(this.spot.pos);
    this.u.uIon.value.set(...d.ion);
    this.u.uDust.value.set(...d.dust);
    this.u.uSeed.value = d.seed;
  }
  /** 沿軌道前進；飛在旁邊的人跟著一起走 */
  drift() {
    const d = this.def;
    if (!d) return;
    const p = this.spot.pos;
    this.prev.copy(p);
    p.copy(Sim.orbitAt(d, univ.t));
    if (rig.mode === 'flight' && !univ.focus && rig.pos.distanceTo(this.prev) < 4000) rig.pos.add(p).sub(this.prev);
  }
  /** 靠近時的速限；d 是照其他天體算出來的 */
  slow(d: number) {
    if (!this.def || univ.focus) return d;
    return Math.min(d, Math.max(4, rig.pos.distanceTo(this.spot.pos) * 1.2));
  }
  /** 撞到彗核就沿著表面滑開 */
  push(f: (c: V3, r: number) => void) {
    if (this.def && rig.pos.distanceTo(this.spot.pos) < 30) f(_o.copy(this.spot.pos), this.def.R + 0.3);
  }
  place(cam: V3, un: number) {
    const d = this.def;
    this.mesh.visible = !!d;
    if (this.core) this.core.visible = false;
    if (!d) return;
    const p = this.spot.pos,
      u = this.u,
      o = u.uP.value.copy(p).sub(rig.pos),
      l = o.length() || 1;
    this.spot.mesh.position.copy(cam).addScaledVector(o, comp(l / un) / l);
    // 離子尾背對恆星；塵埃尾落在後面，往走過的方向彎
    u.uD.value.copy(p).normalize();
    const back = _s.copy(Sim.orbitAt(d, univ.t - 60)).sub(p);
    u.uB.value.copy(back.addScaledVector(u.uD.value, -back.dot(u.uD.value)).normalize());
    u.uL.value.set(26, d.tail, d.tail * 0.62, 0);
    u.uK.value = 0.9;
    this.bound(cam, un, d.tail);
    if (un !== 1 || univ.focus || l > 900) return;
    const M = (this.core ||= this.make());
    M.visible = true;
    M.a.array[0] = 0.93; // 帶冰的灰白石頭
    M.a.needsUpdate = true;
    M.setMatrixAt(
      0,
      _m.compose(
        o,
        _q.setFromAxisAngle(_ax, univ.t * 0.05),
        _s.set(1, 0.72, 0.8).multiplyScalar(d.R * sstep(900, 500, l)),
      ),
    );
    M.instanceMatrix.needsUpdate = true;
  }
  /** 包住整顆彗星的球（照著著色器的壓縮距離算），不在畫面裡就省下那一道繪圖 */
  bound(cam: V3, un: number, tail: number) {
    const u = this.u,
      at = (k: number, dust: boolean) => {
        const L = dust ? tail * 0.62 : tail,
          v = new V3().copy(u.uP.value).addScaledVector(u.uD.value, L * k * (dust ? 1 - 0.18 * k : 1));
        if (dust) v.addScaledVector(u.uB.value, L * 0.34 * k * k);
        const l = v.length() || 1,
          z = comp(l / un) / l,
          w = (dust ? 18 + L * 0.17 : 13 + L * 0.045) * k + 26;
        // 尾巴有寬度，太細時還會補到一兩個像素，所以多留一點
        return { p: v.multiplyScalar(z), w: Math.min(w * z * 1.2, 200) + 0.02 * z * l };
      },
      S = this.mesh.geometry.boundingSphere!,
      A = [0, 0.25, 0.5, 0.75, 1].flatMap(k => [at(k, false), at(k, true)]);
    S.center.set(0, 0, 0);
    for (const a of A) S.center.addScaledVector(a.p, 1 / A.length);
    S.radius = Math.max(...A.map(a => a.p.distanceTo(S.center) + a.w));
    S.center.add(cam);
  }
  make() {
    const g = belt.lod[0].geometry.clone(),
      a = new THREE.InstancedBufferAttribute(new Float32Array(1), 1);
    g.setAttribute('aS', a);
    const m: any = new THREE.InstancedMesh(g, belt.mesh.material, 1);
    m.a = a;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  }
})();
