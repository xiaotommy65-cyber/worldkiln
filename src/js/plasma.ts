/* ───────────── 電漿光帶 ─────────────
   長槍的光流、音爆環、裂紋、光柱、尾跡都是「一條會發光的帶子」，全部併成一個網格、一次繪圖指令。
   每幀從頭畫一次：advance() 開頭 clear()，誰要畫就呼叫 strip()；沒人畫的那一幀就整個隱藏。
   質感來自 vfx.ts 載進來的兩張貼圖（tools/bake-vfx.py 烤的），還沒載到之前是單純的漸層。
   帶子的寬度方向在頂點著色器才算，所以拍照的無人機從別的角度看也不會變形。 */
import * as THREE from './three';
import { TAU, lerp, sstep } from './core';
import { setStage } from './render';
import type { P3 } from '../sim/math';
import PLASMA_FRAG from '../shaders/plasma.frag';
import PLASMA_VERT from '../shaders/plasma.vert';

const A = [0, 0.33, 1.2],
  B = [0.68, 1.48, 2.05],
  C = [2.9, 3.1, 3.4];
/** 電漿的顏色：t 是熱度，0 深湛藍、1 冰藍白、2 純白；k 是亮度。和 lib-plasma.glsl 同一條 */
export const plasmaC = (t: number, k = 1) => {
  const x = sstep(0, 1, t),
    y = sstep(1, 2, t);
  return [0, 1, 2].map(i => lerp(lerp(A[i], B[i], x), C[i], y) * k) as [number, number, number];
};
/** 帶子的種類（plasma.frag 的 vR.x） */
export const P = {
  FLOW: 0,
  BEAM: 1,
  RING: 2,
  CRACK: 3,
  STAR: 4,
  ARC: 5,
  TRAIL: 6,
  DISC: 7,
  BLAST: 8,
  DUST: 9,
  ORB: 10,
};
const N = 32,
  SEG = 40,
  _o = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _v = new THREE.Vector3();

const grey = (v: number) => {
  const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1);
  t.needsUpdate = true;
  return t as THREE.Texture;
};

export const plasma = new (class {
  /** 這一幀已經用掉幾條 */
  n = 0;
  uT = { value: 0 };
  uR = { value: Array.from({ length: N }, () => new THREE.Vector4()) };
  /** xyz：躺在垂直於它的平面上（全 0 是面向鏡頭）；w：進度。只對下一條 strip() 有效 */
  x = new THREE.Vector4();
  uX = { value: Array.from({ length: N }, () => new THREE.Vector4()) };
  uK = { value: new Float32Array(N) };
  tF = { value: grey(110) };
  tB = { value: grey(0) };
  p = new Float32Array(N * (SEG + 1) * 8);
  t = new Float32Array(N * (SEG + 1) * 6);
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
        transparent: true,
        depthWrite: false,
        // 只發光的零件 alpha 給 0，就是疊加；煙給濃度，會擋住後面
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        side: THREE.DoubleSide,
        uniforms: {
          uT: this.uT,
          uR: this.uR,
          uX: this.uX,
          uK: this.uK,
          tF: this.tF,
          tB: this.tB,
          uSunV: { value: new THREE.Vector3(1, 0, 0) },
        },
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
    if (this.n >= N || a < 0.004) return void this.x.set(0, 0, 0, 0);
    const j = this.n++,
      { p, t } = this,
      p0 = j * (SEG + 1) * 8,
      t0 = j * (SEG + 1) * 6;
    this.uR.value[j].set(kind, a, heat, h);
    this.uX.value[j].copy(this.x);
    this.x.set(0, 0, 0, 0);
    let long = 0,
      fat = 1e-6;
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG,
        k = p0 + i * 8;
      at(s, _o);
      p[k] = p[k + 4] = _o.x;
      p[k + 1] = p[k + 5] = _o.y;
      p[k + 2] = p[k + 6] = _o.z;
      p[k + 3] = p[k + 7] = typeof w === 'number' ? w : w(s);
      fat = Math.max(fat, p[k + 3]);
      if (i) long += Math.hypot(p[k] - p[k - 8], p[k + 1] - p[k - 7], p[k + 2] - p[k - 6]);
    }
    this.uK.value[j] = long / fat;
    // 頭尾接在一起的一圈：走向也要接起來，否則接縫會裂開一個口
    const z = p0 + SEG * 8,
      loop = Math.hypot(p[z] - p[p0], p[z + 1] - p[p0 + 1], p[z + 2] - p[p0 + 2]) < fat * 1e-3;
    for (let i = 0; i <= SEG; i++) {
      const a = p0 + (i ? i - 1 : loop ? SEG - 1 : 0) * 8,
        b = p0 + (i < SEG ? i + 1 : loop ? 1 : SEG) * 8,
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
  /** 以 c 為圓心、垂直於 d 躺平的一圈。r 是帶子中線的半徑，w 是半寬 */
  ring(kind: number, c: P3, d: P3, r: number, a: number, heat: number, w: number, h?: number, ph = 0) {
    this.side(d);
    this.x.set(d.x, d.y, d.z, ph);
    const u = _u.clone(),
      v = _v.clone();
    this.strip(
      kind,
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
  /** 鏡頭耀斑：一條沿著 x（畫面的右）拉開的水平細光 */
  flare(c: P3, x: P3, r: number, a: number) {
    this.strip(P.STAR, a, 2, r * 0.03, (s, o) => o.copy(c as any).addScaledVector(x as any, (s * 2 - 1) * r));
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
