/* ───────────── 軌道弧線與遠方星球的光暈 ─────────────
   每顆行星、每顆伴星的軌道各一條細線，走過的那一段比較亮，光點順著公轉的方向流動；
   遠到只剩一個點的星球，外面加一圈自己顏色的光暈。全部一次畫完，只多一道繪圖指令。
   弧線可以在設定裡關掉（store.s.orbits），光暈一直都在。拍照時不畫弧線。 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { PI, V3, sstep } from './core';
import { GLOW, camera, setStage } from './render';
import { starU, sunLight, viewU } from './space';
import { vec4s } from './planet';
import { store } from './store';
import { flight } from './flight';
import { late } from './late';
import { rig, univ } from './universe';
import TRACKS_FRAG from '../shaders/tracks.frag';
import TRACKS_VERT from '../shaders/tracks.vert';

const N = 12, // 和 tracks.vert 的陣列一樣大
  EVEN = 96;
// 節點：整圈平均分，靠近星球的地方再一直對半切細，貼近時線才會準確穿過星球
const nodes = (() => {
  const a: number[] = [];
  for (let i = -EVEN / 2; i <= EVEN / 2; i++) a.push((i / EVEN) * 2 * PI);
  for (let d = PI / EVEN; d > 4e-6; d /= 2) a.push(d, -d);
  return a.sort((x, y) => x - y);
})();
const _s = new V3(),
  _h = new V3();
export const tracks = new (class {
  /** 現在顯示幾成；開關時慢慢淡入淡出 */
  k = 0;
  u = {
    ...viewU,
    uUn: starU.uUn,
    uEye: starU.uEye,
    uTime: { value: 0 },
    uOn: { value: 0 },
    uP: { value: vec4s(N) }, // 星球離鏡頭多遠、這條線多亮
    uX: { value: vec4s(N) }, // 長軸、現在走到的角度
    uY: { value: vec4s(N) }, // 短軸、星球半徑
    uC: { value: vec4s(N) }, // 顏色、光暈多亮
  };
  mesh: Mesh3;
  /** 一顆星球用掉幾個索引 */
  per: number;
  constructor() {
    const A: number[] = [],
      I: number[] = [],
      quad = (...v: number[][]) => {
        const n = A.length / 4;
        for (const x of v) A.push(...x);
        I.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
      };
    for (let i = 0; i < N; i++) {
      for (let j = 1; j < nodes.length; j++) {
        const a = nodes[j - 1],
          b = nodes[j];
        quad([i, a, b, -1], [i, a, b, 1], [i, b, a, -1], [i, b, a, 1]);
      }
      quad([i, 9, -1, -1], [i, 9, -1, 1], [i, 9, 1, -1], [i, 9, 1, 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((A.length / 4) * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(A), 4));
    g.setIndex(I);
    this.per = I.length / N;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        ...GLOW,
        side: THREE.DoubleSide,
        vertexShader: TRACKS_VERT,
        fragmentShader: TRACKS_FRAG,
      }),
    );
    setStage(this.mesh, 1);
  }
  /** 每幀，由 univ.update 呼叫 */
  tick(rd: number) {
    const on =
      store.s.orbits && !['warp', 'dock'].includes(rig.mode)
        ? rig.mode === 'flight'
          ? 0.66 - 0.4 * flight.low
          : 0.34 // 環繞時從側面看，好幾圈疊成幾條直線，亮了會搶過星球
        : 0;
    this.k += (on - this.k) * (1 - Math.exp(-rd * 4));
    if (this.k < 0.003 && !on) this.k = 0;
    this.u.uTime.value = (this.u.uTime.value + rd) % 1e3;
  }
  /** 每次畫圖前，由 univ.place 呼叫：鏡頭與星球的位置用雙精度相減 */
  place() {
    const { uP, uX, uY, uC, uOn } = this.u,
      L = univ.planets,
      px = innerHeight / (2 * Math.tan((camera.fov * PI) / 360)),
      S = sunLight.value;
    uOn.value = late.drone.now?.drone.on ? 0 : this.k;
    this.mesh.geometry.setDrawRange(0, L.length * this.per);
    L.forEach((p, i) => {
      const o = _s.copy(p.pos).sub(rig.pos),
        h = p.host ? _h.copy(p.host.pos).sub(rig.pos).length() : 0,
        c = Math.cos(p.w),
        s = Math.sin(p.w),
        si = Math.sin(p.inc),
        ci = Math.cos(p.inc),
        b = p.a * Math.sqrt(1 - p.e * p.e);
      // 伴星的軌道縮成一小團時就不畫；飛到裡面時照樣畫
      uP.value[i].set(o.x, o.y, o.z, p.host ? sstep(14, 60, (p.a / h) * px) : 1);
      uX.value[i].set(c * p.a, s * si * p.a, s * ci * p.a, Sim.anomaly(p, univ.t));
      uY.value[i].set(-s * b, c * si * b, c * ci * b, p.R);
      const lit = 0.5 - 0.5 * o.normalize().dot(_h.copy(p.pos).normalize().negate()),
        dead = p.st.dead,
        A = p.atm,
        m = Math.max(A[0], A[1], A[2], 0.01);
      const f = (k: number, sun: number) => (dead ? [0.5, 0.16, 0.05][k] : (0.45 + (0.55 * A[k]) / m) * sun);
      uC.value[i].set(f(0, S.x), f(1, S.y), f(2, S.z), p === univ.focus ? 0 : 0.35 + 0.65 * lit);
    });
  }
})();
