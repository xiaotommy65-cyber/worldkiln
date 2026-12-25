/* ───────────── 電漿光帶 ─────────────
   長槍的光流、音爆環、裂紋、光柱、尾跡都是「一條會發光的帶子」，全部併成一個網格、一次繪圖指令。
   每幀從頭畫一次：advance() 開頭 clear()，誰要畫就呼叫 strip()；沒人畫的那一幀就整個隱藏。
   帶子的寬度方向在頂點著色器才算，所以拍照的無人機從別的角度看也不會變形。 */
import * as THREE from './three';
import { TAU, lerp, sstep } from './core';
import { GLOW, setStage } from './render';
import type { P3 } from '../sim/math';
import PLASMA_FRAG from '../shaders/plasma.frag';
import PLASMA_VERT from '../shaders/plasma.vert';

const A = [0.03, 1.15, 1.6],
  B = [0.62, 0.24, 1.9],
  C = [2.5, 2.7, 3.3];
/** 電漿的顏色：t 是熱度，0 電青、1 電紫、2 白熾；k 是亮度。和 lib-plasma.glsl 同一條 */
export const plasmaC = (t: number, k = 1) => {
  const x = sstep(0.1, 1, t),
    y = sstep(1, 2, t);
  return [0, 1, 2].map(i => lerp(lerp(A[i], B[i], x), C[i], y) * k) as [number, number, number];
};
/** 帶子的種類（plasma.frag 的 vR.x） */
export const P = { FLOW: 0, BEAM: 1, RING: 2, CRACK: 3, STAR: 4, ARC: 5, TRAIL: 6 };
const N = 28,
  SEG = 40,
  _o = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _v = new THREE.Vector3();

export const plasma = new (class {
  /** 這一幀已經用掉幾條 */
  n = 0;
  uT = { value: 0 };
  uR = { value: Array.from({ length: N }, () => new THREE.Vector4()) };
  private p = new Float32Array(N * (SEG + 1) * 8);
  private t = new Float32Array(N * (SEG + 1) * 6);
  mesh: Mesh3;
  constructor() {
    const g = new THREE.BufferGeometry(),
      Q = new Float32Array(N * (SEG + 1) * 6),
      I: number[] = [];
    for (let j = 0, k = 0; j < N; j++)
      for (let i = 0; i <= SEG; i++)
        for (const e of [-1, 1]) {
          Q.set([i / SEG, e, j], k * 3);
          if (i < SEG && e < 0) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
          k++;
        }
    const dyn = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', dyn(this.p, 4));
    g.setAttribute('aT', dyn(this.t, 3));
    g.setAttribute('aQ', new THREE.BufferAttribute(Q, 3));
    g.setIndex(I);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...GLOW,
        side: THREE.DoubleSide,
        uniforms: { uT: this.uT, uR: this.uR },
        vertexShader: PLASMA_VERT,
        fragmentShader: PLASMA_FRAG,
      }),
    );
    setStage(this.mesh, 6, true);
  }
  /** 每幀開頭叫一次；rd 是真實時間，停格時光還在流 */
  clear(rd = 0) {
    this.n = 0;
    this.mesh.visible = false;
    this.uT.value = (this.uT.value + rd) % 300;
  }
  /** 畫一條。a 強度、heat 熱度、w 半寬（可以沿路變）、at(s, o) 把 s（0–1）處的位置寫進 o、h 這一條的號碼 */
  strip(
    kind: number,
    a: number,
    heat: number,
    w: number | ((s: number) => number),
    at: (s: number, o: THREE.Vector3) => void,
    h = this.n,
  ) {
    if (this.n >= N || a < 0.004) return;
    const j = this.n++,
      { p, t } = this,
      p0 = j * (SEG + 1) * 8,
      t0 = j * (SEG + 1) * 6;
    this.uR.value[j].set(kind, a, heat, h);
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG,
        k = p0 + i * 8;
      at(s, _o);
      p[k] = p[k + 4] = _o.x;
      p[k + 1] = p[k + 5] = _o.y;
      p[k + 2] = p[k + 6] = _o.z;
      p[k + 3] = p[k + 7] = typeof w === 'number' ? w : w(s);
    }
    for (let i = 0; i <= SEG; i++) {
      const a = p0 + Math.max(0, i - 1) * 8,
        b = p0 + Math.min(SEG, i + 1) * 8,
        k = t0 + i * 6;
      for (let c = 0; c < 3; c++) t[k + c] = t[k + 3 + c] = (p[b + c] - p[a + c]) * 50;
    }
    const g = this.mesh.geometry;
    for (const [name, size] of [
      ['aP', 8],
      ['aT', 6],
    ] as const) {
      const b = g.attributes[name] as THREE.BufferAttribute;
      b.clearUpdateRanges();
      b.addUpdateRange(0, this.n * (SEG + 1) * size);
      b.needsUpdate = true;
    }
    g.setDrawRange(0, this.n * SEG * 6);
    this.mesh.visible = true;
  }
  /** 以 c 為圓心、垂直於 d 的一圈 */
  ring(c: P3, d: P3, r: number, a: number, heat: number, w: number, h?: number) {
    this.side(d);
    const u = _u.clone(),
      v = _v.clone();
    this.strip(
      P.RING,
      a,
      heat,
      w,
      (s, o) =>
        o
          .copy(c as any)
          .addScaledVector(u, Math.cos(s * TAU) * r)
          .addScaledVector(v, Math.sin(s * TAU) * r),
      h,
    );
  }
  /** 十字閃光：兩道長短不一的光，x、y 是畫面的右與上 */
  star(c: P3, x: P3, y: P3, r: number, a: number, heat = 0) {
    for (const [d, k] of [
      [x, 1],
      [y, 0.62],
    ] as const)
      this.strip(P.STAR, a, heat, r * 0.05, (s, o) => o.copy(c as any).addScaledVector(d as any, (s * 2 - 1) * r * k));
  }
  /** 和 d 垂直的兩個方向，寫進 _u、_v */
  side(d: P3) {
    _u.set(0, Math.abs(d.y) < 0.9 ? 1 : 0, Math.abs(d.y) < 0.9 ? 0 : 1)
      .cross(d as any)
      .normalize();
    _v.crossVectors(d as any, _u);
    return [_u, _v] as const;
  }
})();
