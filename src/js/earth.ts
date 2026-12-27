/* ───────────── 地面的地形與景物 ─────────────
   太空看到的星球 → 腳下的地，全部在顯示卡上一層一層算：
   1. field（降落時一次）：把星球貼圖攤平成 82 公里見方的底圖，海岸、山、城市、彈坑都和太空看到的同一個位置。
   2. height（邊走邊補）：機甲周圍 16 公里的細高度圖，往底圖上刻溝壑。格子編號除以 1024 的餘數就是它在貼圖裡的位置，
      走動時只畫新露出來的那幾排，不必搬動，也沒有邊界。
   3. shade：坡度、山影、谷底多暗。
   4. grain：近處可重複的凹凸。
   5. stuff：草、土、沙、岩、雪、路面六種材質，一種一張，第一次降落時畫好。
   腳要踩得準，所以把腳下一小塊讀回來給 sim/ground.ts 的 Footing，算法和著色器同一條。
   畫的時候整片地只有一次繪圖；房子、高塔、樹、石頭各一次，長在哪由編號決定，不必存。 */
import * as THREE from './three';
import * as Sim from '../sim/ground'; // 直接拿，不走 index：這一塊用到才下載
import * as Day from '../sim/day';
import { Sown, Vista, shrink } from '../sim/sprout';
import type { Kind, Land } from '../sim/sprout';
import { GFX, QUALITY, V3 } from './core';
import { FSQ_V } from './glsl';
import { blit, fxTex, pass, renderer } from './render';
import { U } from './planet';
import { skyU } from './universe';
import { ship } from './ship';
import { BIG } from '../sim/stride';
import { BONES } from './bones';
import { HOUSE, TOWER } from '../data/ground';
import type { Soil } from '../data/ground';
import CLIFF from '../scan/cliff.webp';
import { assets } from './assets';
import LIB from '../shaders/lib-ground.glsl';
import FIELD from '../shaders/ground-field.frag';
import GRAIN from '../shaders/ground-grain.frag';
import STUFF from '../shaders/ground-mat.frag';
import HEIGHT from '../shaders/ground-height.frag';
import SHADE from '../shaders/ground-shade.frag';
import LAND_V from '../shaders/ground.vert';
import LAND_F from '../shaders/ground.frag';
import IMP from '../shaders/ground-imp.frag';
import CLOUD from '../shaders/ground-cloud.frag';
import SKY from '../shaders/ground-sky.frag';
import PROP_V from '../shaders/ground-prop.vert';
import PROP_F from '../shaders/ground-prop.frag';
import DUST_V from '../shaders/ground-dust.vert';
import DUST_F from '../shaders/ground-dust.frag';

const N = 1024,
  PATCH = 80,
  /** 影子貼圖涵蓋機甲周圍幾公尺 */
  CAST = 270,
  /** 外圈影子涵蓋多遠 */
  WIDE = 1600;
const LOW = GFX === QUALITY.low,
  MID = GFX === QUALITY.mid;
/** 地表材質一張幾格 */
const STUFFS = LOW || MID ? 512 : 1024;
const v3 = () => ({ value: new V3() }),
  v4 = () => ({ value: new THREE.Vector4() });
/** 地面各層共用的輸入 */
export const E = {
  tF: { value: null as any },
  tR: { value: null as any },
  tN: { value: null as any },
  tM: { value: null as any },
  tMc: { value: null as any },
  uGls: { value: 1 },
  tH: { value: null as any },
  tC: { value: null as any },
  tS: { value: null as any },
  tSh: { value: null as any },
  uGr: { value: Sim.GRAIN.map(g => new THREE.Vector4(...g)) },
  uSun: v3(),
  uSunC: v3(),
  uSol: v3(),
  uSunD: v3(),
  uNight: { value: 0 },
  uStar: { value: 0 },
  uTree: v4(),
  uAmb: v3(),
  uHz: v3(),
  uZn: v3(),
  uWarm: v3(),
  uEarth: v3(),
  uAt: { value: new THREE.Vector2() },
  uWin: { value: new THREE.Vector2() },
  uT: { value: 0 },
  uFog: { value: 1e-4 },
  uMe: v3(),
  uBig: { value: BIG },
  uMix: v4(),
  uSkin: v4(),
  uRock: v3(),
  uSand: v3(),
  uDeep: v3(),
  uShoal: v3(),
  uHot: v3(),
  uLeaf: v3(),
  uCityC: v3(),
  uLot: { value: HOUSE.lot[0] },
  uShade: { value: 0 },
  uShM: { value: new THREE.Matrix4() },
  tShB: { value: null as any },
  uShB: { value: new THREE.Matrix4() },
  uShOn: { value: 0 },
  tImp: { value: null as any },
  uS0: { value: 1.5 },
  uNN: { value: 128 },
  // 底圖、高度圖用
  tA: U.tA,
  tB: U.tB,
  tD: U.tD,
  uHurt: U.uHurt,
  uN: v3(),
  uE: v3(),
  uS: v3(),
  uGlobe: { value: Sim.GLOBE },
  uSea: v4(),
  uLift: v4(),
  uMid: { value: new THREE.Vector2() },
  uCarve: v3(),
  // 樹葉、塵土的圖
  tLf: { value: null as any },
  tBl: fxTex.blast,
  // 天空
  uInv: { value: new THREE.Matrix4() },
  tS0: skyU.t0,
  uTo: { value: new THREE.Matrix3() },
  uAirK: { value: 1 },
  uCl: { value: 0.5 },
  tV: { value: null as any },
  tCa: { value: null as any },
  tCb: { value: null as any },
  uCk: { value: 0 },
  uZ: { value: 0 },
  uSky: v4(),
  uEye: v3(),
  uNear: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
  uNearC: { value: [0, 1, 2].map(() => new V3()) },
};
/** 雲的全景圖切成幾塊畫：寬、高 */
const TILE = [16, 8];
const tool = (src: string, defines: any = {}) => pass(LIB + src, E, { defines }),
  half = (w: number, mip = false, h = w) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: mip,
      minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: mip ? Math.min(2, GFX.aniso) : 1,
    }) as RT;

/* 讀回顯示卡算好的數字，不讓畫面停下來等 */
async function fetchBack(m: any, n: number) {
  const full = renderer.extensions.has('EXT_color_buffer_float'),
    rt = new THREE.WebGLRenderTarget(n, n, {
      type: full ? THREE.FloatType : THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
  blit(m, rt);
  renderer.setRenderTarget(null);
  const buf = full ? new Float32Array(n * n * 4) : new Uint16Array(n * n * 4);
  try {
    await renderer.readRenderTargetPixelsAsync(rt, 0, 0, n, n, buf);
  } finally {
    rt.dispose();
  }
  return full ? (buf as Float32Array) : Float32Array.from(buf, Sim.half);
}

/* 一圈一圈往外變粗的格子。每圈 n 格見方，中間挖掉裡面那圈蓋住的部分 */
function rings(n: number, levels: number) {
  const pos: number[] = [],
    idx: number[] = [],
    h = n / 2,
    q = n / 4;
  for (let l = 0; l < levels; l++) {
    const o = pos.length / 3;
    for (let j = -h; j <= h; j++) for (let i = -h; i <= h; i++) pos.push(i, j, l);
    for (let j = -h; j < h; j++)
      for (let i = -h; i < h; i++) {
        if (l && i >= -q && i < q && j >= -q && j < q) continue;
        const a = o + (j + h) * (n + 1) + i + h,
          b = a + n + 1;
        if ((i + j) & 1) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  return g;
}
/** 把幾個簡單形狀併成一個，每塊帶編號 aK（樹葉 0、樹幹 1；房子 0 下半截、1 上半截、2 以上是屋頂的東西） */
function merge(parts: [any, number][]) {
  const p: number[] = [],
    n: number[] = [],
    k: number[] = [],
    uv: number[] = [],
    x: number[] = [];
  for (const [g, id] of parts) {
    const o = k.length,
      c = g.attributes.position.count;
    p.push(...g.attributes.position.array);
    n.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    for (let i = 0; i < c; i++) k.push(id);
    if (g.index) for (const i of g.index.array) x.push(o + i);
    else for (let i = 0; i < c; i++) x.push(o + i);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(k), 1));
  g.setIndex(x);
  return g;
}
/** 沒有底面的方塊，底在 y=0 */
const lid = () => {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  g.setIndex([...g.index!.array].filter((_, i) => i < 18 || i >= 24));
  return g;
};
const box = () => merge([0, 1, 2, 3, 4].map(k => [lid(), k] as [any, number]));
const rnd = (n: number) => Sim.hash2(n, n * 7 + 3, 55)[0];
/** 照頂點位置、法線、貼圖座標、索引做一塊 */
const slab = (p: number[], n: number[], uv: number[], x: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(x);
  return g;
};
const trunk = (h: number) => new THREE.CylinderGeometry(0.018, 0.034, h, 5, 1, true).translate(0, h / 2 - 0.02, 0);
/** 針葉樹：一層層裙子似的枝葉，貼上畫好的枝條，邊緣是透空的 */
const pine = () => {
  const p: number[] = [],
    n: number[] = [],
    uv: number[] = [],
    x: number[] = [],
    A = 7,
    L = 6;
  for (let l = 0; l < L; l++) {
    const t = l / (L - 1),
      top = 1.02 - t * 0.68,
      low = top - 0.2 - t * 0.09,
      r = 0.085 + t * 0.2,
      o = p.length / 3;
    for (let i = 0; i <= A; i++) {
      const a = ((i % A) / A) * Math.PI * 2 + l * 1.7,
        w = 0.8 + 0.45 * rnd(l * 9 + (i % A)),
        c = Math.cos(a),
        s = Math.sin(a);
      p.push(c * 0.012, top, s * 0.012, c * r * w, low + 0.05 * (w - 1), s * r * w);
      for (let k = 0; k < 2; k++) n.push(c * 0.75, 0.66, s * 0.75);
      uv.push(i & 1 ? 0.49 : 0.01, 0.99, i & 1 ? 0.49 : 0.01, 0.01);
      if (i < A) x.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3);
    }
  }
  return merge([
    [slab(p, n, uv, x), 0],
    [trunk(0.5), 1],
  ]);
};
/** 闊葉樹與灌木：十幾片貼著葉簇的面圍成一團，法線一律朝外，受光才像一整團樹冠 */
const leafy = () => {
  const p: number[] = [],
    n: number[] = [],
    uv: number[] = [],
    x: number[] = [],
    C = 22;
  for (let i = 0; i < C; i++) {
    const y = 1 - (2 * (i + 0.5)) / C,
      a = i * 2.39996,
      r = Math.sqrt(1 - y * y),
      k = i % 6 === 5 ? 0.1 : 0.2 + 0.1 * rnd(i + 160),
      c = new V3(Math.cos(a) * r * k, 0.62 + y * 0.27, Math.sin(a) * r * k),
      d = new V3(
        Math.cos(a) * r + rnd(i) - 0.5,
        y * 0.7 + rnd(i + 40) * 0.5,
        Math.sin(a) * r + rnd(i + 80) - 0.5,
      ).normalize(),
      u = new V3(d.z, 0, -d.x).normalize(),
      v = new V3().crossVectors(d, u),
      s = 0.14 + rnd(i + 120) * 0.09,
      o = p.length / 3;
    for (const [e, f] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const q = c
        .clone()
        .addScaledVector(u, e * s)
        .addScaledVector(v, f * s);
      p.push(q.x, q.y, q.z);
      const m = q.setY(q.y - 0.48).normalize();
      n.push(m.x, m.y, m.z);
      uv.push(0.755 + e * 0.24, 0.5 + f * 0.49);
    }
    x.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return merge([
    [slab(p, n, uv, x), 0],
    [trunk(0.55), 1],
  ]);
};
/** 遠處的樓：上下兩截，各八個頂點，沒有底面 */
const block = () => {
  const one = (k: number): [any, number] => {
    const p: number[] = [];
    for (let i = 0; i < 8; i++) p.push((i & 1) - 0.5, i >> 2, ((i >> 1) & 1) - 0.5);
    return [
      slab(
        p,
        Array(24).fill(0),
        Array(16).fill(0),
        [4, 6, 5, 5, 6, 7, 0, 4, 1, 1, 4, 5, 2, 3, 6, 6, 3, 7, 0, 2, 4, 4, 2, 6, 1, 5, 3, 3, 5, 7],
      ),
      k,
    ];
  };
  return merge([one(0), one(1)]);
};
/** 遠處的樹：一片板子 */
const board = () =>
  merge([
    [slab([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], Array(12).fill(0), [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3]), 0],
  ]);
/** 停在路邊的車：車身與車艙 */
const car = () => {
  const cab = new THREE.BoxGeometry(1.55, 0.62, 2.3).translate(0, 1.14, 0.15),
    p = cab.attributes.position;
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) > 1.2) p.setXYZ(i, p.getX(i) * 0.84, p.getY(i), 0.15 + (p.getZ(i) - 0.15) * 0.68);
  cab.computeVertexNormals();
  return merge([
    [new THREE.BoxGeometry(1.85, 0.62, 4.5).translate(0, 0.56, 0), 0],
    [cab, 1],
  ]);
};
/** 石頭：把球面敲出稜角。遠處的面數少 */
const stone = () => merge([[pebble(1), 2]]);
const pebble = (d = 0) => {
  const g = new THREE.IcosahedronGeometry(1, d),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new V3(p.getX(i), p.getY(i), p.getZ(i)),
      h = Sim.hash2(Math.round(v.x * 50), Math.round(v.y * 50) * 97 + Math.round(v.z * 50), 8)[0];
    v.multiplyScalar(0.72 + 0.5 * h);
    v.y = Math.min(v.y * 0.75, 0.5);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
};
/** 枝葉的圖：左半是針葉的枝條（上面接樹幹、下面是枝梢），右半是一簇闊葉。紅色是深淺，透明的地方不畫 */
function leaves() {
  const c = document.createElement('canvas'),
    S = 256;
  c.width = S * 2;
  c.height = S;
  const g = c.getContext('2d')!;
  let k = 1;
  const r = () => rnd(k++);
  g.lineCap = 'round';
  const line = (x: number, y: number, a: number, l: number, w: number, v: number) => {
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.sin(a) * l, y + Math.cos(a) * l);
    g.stroke();
  };
  g.save();
  g.beginPath();
  g.rect(0, 0, S, S);
  g.clip();
  g.fillStyle = '#2c2c2c';
  g.fillRect(0, 0, S, S * 0.3);
  for (let b = 0; b < 26; b++) {
    const x0 = r() * S,
      a = (r() - 0.5) * 0.7,
      y0 = r() * S * 0.35,
      len = S * (0.62 + 0.36 * r()) - y0,
      v = 50 + r() * 120;
    for (let i = 0; i < 34; i++) {
      const t = i / 34,
        l = (1 - t * 0.75) * 30 + 5;
      for (const s of [-1, 1])
        line(
          x0 + Math.sin(a) * len * t,
          y0 + len * t,
          a + s * (0.75 + 0.3 * r()),
          l * (0.7 + 0.5 * r()),
          3.4,
          v * (0.6 + 0.8 * r()) * (0.75 + 0.5 * t),
        );
    }
  }
  g.restore();
  g.save();
  g.beginPath();
  g.rect(S, 0, S, S);
  g.clip();
  // 一簇由幾小撮葉子組成，撮與撮之間透空；先畫的在後面、比較暗
  const tuft = Array.from({ length: 15 }, (_, i) => [i * 2.4, Math.sqrt(i / 15) * S * 0.37, S * (0.07 + 0.05 * r())]);
  for (let i = 0; i < 900; i++) {
    const [ta, td, tr] = tuft[(r() * 15) | 0],
      b = r() * 6.283,
      e = Math.sqrt(r()) * tr * 1.25,
      px = Math.cos(ta) * td + Math.cos(b) * e,
      py = Math.sin(ta) * td + Math.sin(b) * e,
      a = Math.atan2(py, px),
      d = Math.min(Math.hypot(px, py), S * 0.47),
      v = 25 + (i / 900) * 120 + r() * 80 + (e / tr) * 20;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    g.ellipse(S * 1.5 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 7 + r() * 4, 3 + r() * 2, r() * 6.283, 0, 6.283);
    g.fill();
  }
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 1;
  return t;
}

interface Prop {
  /** 一格幾公尺；哪幾格真的長了東西 */
  L: number;
  sown: Sown;
  mesh: Mesh3;
  cast: Mesh3;
  veil: Mesh3;
  n: number;
}
type Lots = Sim.Lots & { hit: Map<string, [number, number]>; tex: THREE.DataTexture; at: string; full: boolean };
const lots = (d: Sim.Lots): Lots => {
  const n = d.lot[3],
    tex = new THREE.DataTexture(new Float32Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return { ...d, hit: new Map(), tex, at: '', full: false };
};

/** 遠處的樹投影子：照著那張小圖的形狀 */
const FAR_D =
  'varying vec2 vU;uniform sampler2D tImp;void main(){if(texture2D(tImp,vec2((vU.x+float(TREE-1))*.5,vU.y)).a<.4)discard;gl_FragColor=vec4(1.);}';
interface Far {
  v: Vista;
  of: Prop;
  mesh: Mesh3;
  cast: Mesh3 | null;
}
const DUST = LOW ? 110 : 190;
export const earth = {
  scene: new THREE.Scene(),
  cast: new THREE.Scene(),
  /** 外圈影子用的場景 */
  wide: new THREE.Scene(),
  vistas: [] as Far[],
  foot: new Sim.Footing(),
  soil: null as Soil | null,
  on: false,
  mid: [0, 0],
  bands: [] as number[],
  reading: false,
  props: [] as Prop[],
  house: lots(HOUSE),
  tower: lots(TOWER),
  rt: null as any,
  t: null as any,
  puffs: Array.from({ length: DUST }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, T: 1, s: 1, g: 1, a: 0 })),
  pi: 0,
  /** 第一次降落才建：貼圖、網格、著色器 */
  build() {
    if (this.rt) return;
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter },
      R = (this.rt = {
        field: half(512),
        map: new THREE.WebGLRenderTarget(1024, 1024, {
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
          anisotropy: Math.min(4, GFX.aniso),
        }),
        height: half(N),
        shade: half(N, true),
        grain: half(512, true),
        env: half(128, false, 64),
        sky: [0, 1, 2].map(() => {
          const r = half(LOW ? 1024 : 2048, false, LOW ? 256 : 512);
          r.texture.wrapT = THREE.ClampToEdgeWrapping;
          return r;
        }),
        puff: new THREE.WebGL3DRenderTarget(64, 64, 64, {
          depthBuffer: false,
          wrapS: THREE.RepeatWrapping,
          wrapT: THREE.RepeatWrapping,
          wrapR: THREE.RepeatWrapping,
        } as any),
        lay: half(STUFFS),
        lay2: half(STUFFS),
        tint: new THREE.WebGLArrayRenderTarget(STUFFS, STUFFS, 6, {
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
          wrapS: THREE.RepeatWrapping,
          wrapT: THREE.RepeatWrapping,
          anisotropy: Math.min(LOW ? 2 : 4, renderer.capabilities.getMaxAnisotropy()),
        }),
        stuff: new THREE.WebGLArrayRenderTarget(STUFFS, STUFFS, 6, {
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
          wrapS: THREE.RepeatWrapping,
          wrapT: THREE.RepeatWrapping,
          anisotropy: Math.min(LOW ? 2 : 8, renderer.capabilities.getMaxAnisotropy()),
        }),
        cast: new THREE.WebGLRenderTarget(LOW ? 1024 : 1536, LOW ? 1024 : 1536, near),
        wide: new THREE.WebGLRenderTarget(LOW ? 768 : 1024, LOW ? 768 : 1024, near),
        imp: new THREE.WebGLRenderTarget(512, 256, {
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
        }),
      });
    Object.assign(R.height.texture, near);
    Object.assign(R.lay.texture, near);
    for (const k of ['cast', 'wide'] as const) {
      const d = (R[k].depthTexture = new THREE.DepthTexture(R[k].width, R[k].height));
      d.type = THREE.UnsignedIntType;
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
    }
    this.t = {
      field: tool(FIELD),
      map: tool(FIELD, { MAP: 1 }),
      grain: tool(GRAIN),
      height: tool(HEIGHT),
      patch: tool(HEIGHT, { PATCH: 1 }),
      shade: tool(SHADE),
      env: tool(SKY, { ENV: 1 }),
      cloud: tool(CLOUD),
      puff: tool(CLOUD, { NOISE: 1 }),
    };
    E.tF.value = R.field.texture;
    E.tV.value = R.puff.texture;
    E.tC.value = R.map.texture;
    E.tR.value = R.height.texture;
    E.tS.value = R.shade.texture;
    E.tSh.value = R.cast.depthTexture;
    E.tShB.value = R.wide.depthTexture;
    E.tImp.value = R.imp.texture;
    const S = this.scene,
      add = (m: any, order: number, sc = S) => {
        m.frustumCulled = false;
        m.renderOrder = order;
        m.matrixAutoUpdate = false;
        sc.add(m);
        return m;
      };
    // 地
    E.uNN.value = LOW ? 72 : 96;
    E.uS0.value = LOW ? 2.5 : 2;
    this.land = add(
      new THREE.Mesh(
        rings(E.uNN.value, 9),
        new THREE.ShaderMaterial({ uniforms: E, vertexShader: LIB + LAND_V, fragmentShader: LIB + LAND_F }),
      ),
      2,
    );
    // 天
    add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          uniforms: E,
          vertexShader: FSQ_V.replace('0.,1.)', '1.,1.)'),
          fragmentShader: LIB + SKY,
          depthWrite: false,
        }),
      ),
      3,
    );
    // 房子、高塔、樹、石頭
    const prop = (
      what: Kind,
      geo: any,
      defines: any,
      lot: readonly number[],
      kind: any,
      near: number,
      tex: any,
      veil: number,
    ) => {
      const mk = (n: number, depth: boolean, veil = false) => {
        const g = geo.clone(),
          k: [number, number][] = [];
        for (let i = 0; i < n * n; i++) k.push([(i % n) - n / 2, ((i / n) | 0) - n / 2]);
        // 由近到遠排，近的先畫，後面被擋住的就不必算顏色
        k.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
        const at = new THREE.InstancedBufferAttribute(new Float32Array(k.flat()), 2);
        at.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aI', at);
        g.instanceCount = n * n;
        return new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            uniforms: {
              ...E,
              uLt: { value: new THREE.Vector4(lot[0], n, lot[2], lot[3]) },
              uKind: { value: kind },
              uFar: { value: (lot[0] * lot[1]) / 2 },
              tK: { value: tex },
            },
            defines: { ...defines, ...(depth && { DEPTH: 1 }), ...(veil && { NEAR: 1 }) },
            vertexShader: LIB + PROP_V,
            fragmentShader: depth ? 'void main(){gl_FragColor=vec4(1.);}' : LIB + PROP_F,
            side: depth || defines.TREE ? THREE.DoubleSide : THREE.FrontSide,
          }),
        );
      };
      const p = {
        mesh: add(mk(lot[1], false), 1),
        cast: add(mk(near, true), 0, this.cast),
        veil: add(mk(veil, false, true), 1),
        n: lot[1],
        L: lot[0],
        sown: new Sown({ kind: what, L: lot[0], seed: lot[2], k: at4(kind) }),
      };
      for (const m of [p.mesh, p.cast, p.veil]) m.userData.all = m.geometry.attributes.aI.array.slice();
      // veil：可能擋住機甲的那幾個
      this.props.push(p);
      return p;
    };
    E.tLf.value = leaves();
    const b = box();
    this.kinds = {
      house: new THREE.Vector4(...HOUSE.kind),
      tower: new THREE.Vector4(...TOWER.kind),
      tree: new THREE.Vector4(),
      stone: new THREE.Vector4(),
    };
    prop('town', b, { TOWN: 1 }, [40, LOW ? 30 : 46, 300, HOUSE.lot[3]], this.kinds.house, 14, this.house.tex, 10);
    prop('town', b, { TOWN: 1 }, TOWER.lot, this.kinds.tower, 6, this.tower.tex, 4);
    prop('pine', pine(), { TREE: 1 }, [13, LOW ? 34 : MID ? 48 : 64, 1100, 1], this.kinds.tree, 38, null, 22);
    prop('leafy', leafy(), { TREE: 2 }, [12, LOW ? 36 : MID ? 52 : 70, 1900, 1], this.kinds.tree, 40, null, 22);
    prop('stone', stone(), {}, [15, LOW ? 24 : 40, 1500, 1], this.kinds.stone, 24, null, 20);
    prop('car', car(), { CAR: 1 }, [HOUSE.lot[0] / 2, LOW ? 24 : 56, 2300, 1], this.kinds.stone, 24, null, 12);
    // 遠景的替身：第幾種景物、形狀、一塊幾格、最小與最大的看得到多遠、最多幾個
    const far = (i: number, geo: any, n: number, a: number, b: number, max: number, wide = true) => {
      const p = this.props[i],
        q = LOW ? 0.55 : MID ? 0.85 : 1,
        v = new Vista(p.sown.plot, n, a * q, b * q),
        mk = (depth: boolean) => {
          const g = geo.clone(),
            at = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
          at.setUsage(THREE.DynamicDrawUsage);
          g.setAttribute('aI', at);
          g.instanceCount = 0;
          const m = p.mesh.material;
          return new THREE.Mesh(
            g,
            new THREE.ShaderMaterial({
              uniforms: { ...m.uniforms, uRg: { value: new THREE.Vector2(v.near, v.far) } },
              defines: { ...m.defines, FAR: 1, ...(depth && { DEPTH: 1 }) },
              vertexShader: LIB + PROP_V,
              fragmentShader:
                depth && !m.defines.TREE ? 'void main(){gl_FragColor=vec4(1.);}' : LIB + (depth ? FAR_D : PROP_F),
              side: depth || m.defines.TREE ? THREE.DoubleSide : THREE.FrontSide,
            }),
          );
        };
      this.vistas.push({ v, of: p, mesh: add(mk(false), 1), cast: wide ? add(mk(true), 0, this.wide) : null });
    };
    const some = LOW ? 0.5 : 1;
    far(0, block(), 8, 1800, 6400, 9000 * some);
    far(1, block(), 4, 4500, 6600, 1200);
    far(2, board(), 16, 1100, 2600, 14000 * some);
    far(3, board(), 16, 900, 2300, 14000 * some);
    far(4, merge([[pebble(), 2]]), 16, 320, 1000, 5000 * some, false);
    // 替身要用的圖：把真的那棵樹從側面拍下來
    this.shoot([this.props[2], this.props[3]]);
    // 機甲的影子也畫進同一張
    const hull = new THREE.Mesh(
      ship.hull.geometry,
      new THREE.ShaderMaterial({
        uniforms: { uB: ship.u.uB, uEdge: ship.u.uEdge, uShM: E.uShM, uG: { value: ship.g.matrixWorld } },
        side: THREE.DoubleSide,
        vertexShader: `attribute float aM,aB;uniform mat4 uB[${BONES}],uShM,uG;uniform float uEdge;void main(){vec3 p=position;if(aM>7.5&&aM<8.5)p=vec3(9.);gl_Position=vec4((uShM*uG*uB[int(aB+.5)]*vec4(p,1.)).xyz*2.-1.,1.);}`,
        fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
      }),
    );
    add(hull, 0, this.cast);
    // 塵土
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    q.setIndex([0, 1, 2, 0, 2, 3]);
    q.instanceCount = DUST;
    for (const [k, n] of [
      ['aP', 4],
      ['aQ', 4],
      ['aC', 3],
    ] as const) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(DUST * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      q.setAttribute(k, a);
    }
    this.dust = add(
      new THREE.Mesh(
        q,
        new THREE.ShaderMaterial({
          uniforms: E,
          vertexShader: LIB + DUST_V,
          fragmentShader: LIB + DUST_F,
          transparent: true,
          depthWrite: false,
        }),
      ),
      8,
    );
  },
  lie: { patch: null, map: null, n: 256, cell: 320, lot: HOUSE.lot[0], noise: null } as Land,
  /** 這一帶的縮小地圖（256 格見方，一格 320 公尺），找附近的城市、山、海用 */
  map: null as Float32Array | null,
  land: null as any,
  dust: null as any,
  kinds: null as any,

  /** 換到這顆星球上的一點。n：星球座標裡的方向；sun：太陽在星球座標裡的方向；cam：星球座標 → 畫太空時的方向 */
  async enter(
    soil: Soil,
    p: any,
    look: any,
    n: V3,
    sun: V3,
    toSpace: THREE.Quaternion,
    near: [V3, THREE.Color][] = [],
  ) {
    this.build();
    this.soil = soil;
    const N = E.uN.value.copy(n).normalize(),
      X = E.uE.value.set(N.z, 0, -N.x);
    if (X.lengthSq() < 1e-6) X.set(1, 0, 0);
    X.normalize();
    const S = E.uS.value.crossVectors(X, N);
    // 太陽：方位照真的，高度夾一下（夜裡降落會落在清晨），之後就在這裡過日子
    const T = [sun.dot(X), sun.dot(N), sun.dot(S)];
    [this.h, this.turn] = Day.clockIn(T, sun.dot(X.clone().cross(N)) < 0);
    this.h0 = this.h;
    this.lapse = 0;
    const M = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(toSpace)),
      B = new THREE.Matrix3().set(X.x, N.x, S.x, X.y, N.y, S.y, X.z, N.z, S.z);
    this.to.multiplyMatrices(M, B);
    this.others(near);
    // 光與空氣
    const air = Math.min(1, look.air * 1.35);
    this.sky = { atm: p.atm, air, c: U.uSunC.value.toArray() };
    E.uAirK.value = air;
    E.uCl.value = soil.cloud * air;
    E.uShade.value = soil.cloud * air;
    E.uFog.value = 7.2e-5 * soil.haze * (0.15 + 0.85 * air);
    // 地
    E.uSea.value.set(...(soil.sea || [0, soil.base || 0.35]), soil.sea ? 1 : 0, 0);
    E.uLift.value.set(soil.lift, 460, soil.town, soil.sea ? 0 : (soil.floor ?? 0.3));
    E.uCarve.value.set(...soil.carve);
    E.uMix.value.set(...soil.bare, soil.carve[2]);
    E.uSkin.value.set(soil.skin, soil.bare[2], 0, 0);
    const K = [0, 0, 0] as [number, number, number];
    for (const [u, v] of [
      [E.uRock, soil.rock],
      [E.uSand, soil.sand || soil.rock],
      [E.uDeep, soil.deep || K],
      [E.uShoal, soil.shoal || K],
      [E.uHot, soil.hot || K],
      [E.uLeaf, soil.leaf || K],
    ] as const)
      u.value.set(...v);
    E.uCityC.value.copy(U.uCity.value).multiplyScalar(1.1);
    this.kinds.tree.set(...(soil.tree || [0, 1, 1]), 0);
    this.kinds.stone.set(...soil.stone, 0, 0);
    E.uTree.value.set(...(soil.tree || [0, 1, 1]), this.vistas[2].v.far);
    E.uSky.value.set(1500, 2300, 0, Math.random());
    this.shine();
    for (const p of this.props.slice(2, 4)) p.mesh.visible = p.cast.visible = p.veil.visible = !!soil.tree;
    for (const f of this.vistas) f.mesh.visible = f.of.mesh.visible;
    const D: any = { ...(soil.sea && { SEA: 1 }), ...(soil.hot && { HOT: 1 }) },
      m = this.land.material;
    if (Object.keys(m.defines || {}).join() !== Object.keys(D).join()) {
      m.defines = D;
      m.needsUpdate = true;
    }
    this.foot.sea = !!soil.sea;
    this.foot.patch = null;
    this.map = null;
    for (const p of this.props) p.sown.clear();
    for (const f of this.vistas) f.v.clear();
    this.old = null;
    for (const L of [this.house, this.tower]) {
      L.hit.clear();
      L.at = '';
    }
    for (const q of this.puffs) q.t = q.T;
    // 近處凹凸只烤一次；其餘每次降落重畫
    const jobs: Promise<any>[] = [];
    if (!this.foot.grain) {
      blit(this.t.grain, this.rt.grain);
      jobs.push(
        fetchBack(this.t.grain, 512).then(d => {
          const g = new Float32Array(512 * 512);
          for (let i = 0; i < g.length; i++) g[i] = d[i * 4];
          this.foot.grain = g;
          this.lie.noise = shrink(d, 512, 3);
        }),
      );
    }
    if (!E.tM.value) {
      this.lay();
      if (!/scan=0/.test(location.search)) jobs.push(this.scan());
    }
    E.tN.value = this.rt.grain.texture;
    if (!this.fluffy) this.fluff();
    E.tN.value = this.rt.grain.texture;
    blit(this.t.field, this.rt.field);
    blit(this.t.map, this.rt.map);
    this.brew(true);
    blit(this.t.env, this.rt.env);
    renderer.setRenderTarget(null);
    const [spot] = await Promise.all([
      fetchBack(this.t.field, 256).then(d => Sim.landing((this.map = d), 256, 320, E.uSun.value.toArray())),
      ...jobs,
    ]);
    this.move(spot.x, spot.z, true);
    await this.read(spot.x, spot.z);
    this.on = true;
    this.rush = true;
    return spot;
  },
  /** 畫六種地表材質：先畫高低與深淺，再從高低算坡度 */
  lay() {
    const R = this.rt;
    for (let i = 0; i < 6; i++) {
      const a = tool(STUFF, { LAY: i, STEP: 0 }),
        b = tool(STUFF, { STEP: 1 });
      blit(a, R.lay);
      E.tH.value = R.lay.texture;
      blit(b, R.stuff, i);
      const c = tool(STUFF, { STEP: 2, RO: ['.9', '.88', '.8', '.8', '.6', '.72'][i] });
      E.tH.value = R.lay.texture;
      // 深淺在成品的 a，先借 lay 放一下
      blit(b, R.lay2);
      E.tH.value = R.lay2.texture;
      blit(c, R.tint, i);
      a.dispose();
      b.dispose();
      c.dispose();
    }
    E.tM.value = R.stuff.texture;
    E.tMc.value = R.tint.texture;
  },
  /** 真實掃描的岩壁：載好了就換掉自己畫的那一種（草地試過，近看還是自己畫的密，沒有換） */
  async scan() {
    for (const [i, id, src] of [[3, 'scan-cliff', CLIFF]] as const) {
      assets.add(id, 'image', [src], { tile: true });
      const t = await assets.load(id, 'ground');
      if (!t) continue;
      E.tH.value = t;
      E.uZ.value = STUFFS;
      for (const [D, to] of [
        [{}, this.rt.stuff],
        [{ TINT: 1 }, this.rt.tint],
      ] as const) {
        const m = tool(STUFF, { STEP: 3, ...D });
        blit(m, to, i);
        m.dispose();
      }
      renderer.setRenderTarget(null);
      assets.drop(id, 'ground');
    }
  },
  leave() {
    this.on = false;
  },

  /* ── 一天 ── */
  /** 現在幾點（sim/day.ts 的 h）、降落時幾點、整條日出日落的路線轉了多少 */
  h: 0,
  h0: 0,
  turn: 0,
  /** 快轉還剩多少 */
  lapse: 0,
  sky: { atm: [0, 0, 0] as number[], air: 1, c: [1, 1, 1] },
  /** 降落那一刻：這裡的方向 → 太空的方向 */
  to: new THREE.Matrix3(),
  near: [] as [V3, THREE.Color][],
  others(list: [V3, THREE.Color][]) {
    const back = this.to.clone().transpose();
    this.near = list.map(([d, c]) => [d.clone().applyMatrix3(back), c]);
  },
  /** 現在幾點就是什麼光 */
  shine() {
    const { atm, air, c } = this.sky,
      g = Day.glow(this.h, this.turn, atm, air, c),
      soil = this.soil!,
      K = g.light[0] * 0.3 + g.light[1] * 0.6 + g.light[2] * 0.1;
    for (const [u, v] of [
      [E.uSun, g.key],
      [E.uSunC, g.light],
      [E.uSol, g.sun],
      [E.uZn, g.zenith],
      [E.uHz, g.horizon],
      [E.uWarm, g.warm],
      [E.uAmb, g.amb],
    ] as const)
      u.value.set(...v);
    E.uSunD.value.copy(E.uSunC.value).multiplyScalar(g.sun[1] > -0.025 ? 1 : 0);
    E.uNight.value = g.lamps;
    E.uStar.value = g.stars;
    const k = 0.35 * K * Math.max(g.key[1], 0.1);
    E.uEarth.value.set(...(soil.rock.map((v, i) => v * (k + g.amb[i])) as Day.RGB));
    // 星空跟著太陽一起轉：繞著同一根軸
    const L = 0.56,
      ax = new V3(0, Math.sin(L), -Math.cos(L)).applyAxisAngle(UP, this.turn),
      spin = new THREE.Matrix3().setFromMatrix4(_m4.makeRotationAxis(ax, this.h0 - this.h));
    E.uTo.value.copy(this.to).multiply(spin.clone().transpose());
    // 月亮與鄰星
    for (let i = 0; i < 3; i++) {
      const o = this.near[i],
        q = E.uNear.value[i];
      q.w = 0;
      if (i && !o) continue;
      if (i) q.set(...(o[0].clone().applyMatrix3(spin).normalize().toArray() as Day.RGB), 0.0065);
      else q.set(...g.moon, 0.0135);
      E.uNearC.value[i].set(0.75, 0.74, 0.7);
      if (o) E.uNearC.value[i].lerp(new V3(o[1].r, o[1].g, o[1].b), 0.5);
    }
  },
  /** 時間往前走；快轉時幾秒走完好幾個小時 */
  days(rd: number) {
    let to = Day.pass(this.h, rd);
    if (this.lapse > 0) {
      const d = Math.min(this.lapse, rd * Math.min(0.42, 0.05 + this.lapse * 1.1));
      this.lapse = this.lapse - d < 0.002 ? 0 : this.lapse - d;
      to = Day.pass(this.h + d, 0);
    }
    this.h = to;
    this.shine();
    const S = E.uSun.value;
    if (this.lit.dot(S) < 0.99999 && !this.bands.length) {
      this.lit.copy(S);
      this.bands = Array.from({ length: 16 }, (_, i) => i);
    }
  },
  lit: new V3(),
  fluffy: false,
  /** 烤一次立體雜訊 */
  fluff() {
    for (let i = 0; i < 64; i++) {
      E.uZ.value = (i + 0.5) / 64;
      blit(this.t.puff, this.rt.puff, i);
    }
    this.fluffy = true;
  },
  tile: 0,
  /** 煮雲：三張全景圖，兩張在淡接、一張在背後慢慢畫。all 是一次畫滿 */
  brew(all = false) {
    if (!E.uCl.value) return;
    const R = this.rt.sky,
      [w, h] = [R[0].width / TILE[0], R[0].height / TILE[1]],
      n = TILE[0] * TILE[1],
      m = this.t.cloud,
      seat = () => {
        E.uSky.value.z = E.uT.value * 9;
        E.uSky.value.w = (E.uSky.value.w + 0.618) % 1;
        E.uEye.value.copy(E.uMe.value);
        E.uSky.value.x = Math.max(1500, E.uMe.value.y + 900);
      };
    if (all) {
      seat();
      blit(m, R[0]);
      blit(m, R[1]);
      E.tCa.value = R[0].texture;
      E.tCb.value = R[1].texture;
      this.tile = 0;
    } else {
      if (!this.tile) seat();
      for (let i = this.lapse ? 3 : 1; i-- && this.tile < n; this.tile++)
        this.part(m, R[2], (this.tile % TILE[0]) * w, ((this.tile / TILE[0]) | 0) * h, w, h);
      if (this.tile >= n) {
        this.tile = 0;
        R.push(R.shift());
        E.tCa.value = R[0].texture;
        E.tCb.value = R[1].texture;
      }
      if (this.tile % 32 === 0) blit(this.t.env, this.rt.env);
    }
    E.uCk.value = this.tile / n;
    renderer.setRenderTarget(null);
  },
  /** 顯示卡資源被收走過：全部重畫（貼圖內容沒了，網格與著色器 Three.js 會自己重建） */
  regen() {
    this.shoot([this.props[2], this.props[3]]);
    this.old = null;
    if (!this.on) return;
    for (const k of ['grain', 'field', 'map']) blit(this.t[k], this.rt[k]);
    this.lay();
    void this.scan();
    this.fluff();
    this.brew(true);
    blit(this.t.env, this.rt.env);
    this.move(this.mid[0] * Sim.CELL, this.mid[1] * Sim.CELL, true);
  },
  /** 細高度圖跟著走：只補新露出來的幾排 */
  move(x: number, z: number, all = false) {
    const H = N / 2,
      a = this.mid,
      b = [Math.round(x / Sim.CELL), Math.round(z / Sim.CELL)],
      far = all || Math.abs(b[0] - a[0]) >= N || Math.abs(b[1] - a[1]) >= N;
    if (!far && Math.abs(b[0] - a[0]) < 8 && Math.abs(b[1] - a[1]) < 8) return this.roll();
    this.mid = b;
    E.uMid.value.set(b[0], b[1]);
    E.uWin.value.set(b[0] * Sim.CELL, b[1] * Sim.CELL);
    const R = this.rt,
      strip = (axis: number, from: number, to: number) => {
        for (let s = from; s < to;) {
          const i = s & (N - 1),
            n = Math.min(to - s, N - i);
          for (const [m, rt] of [
            [this.t.height, R.height],
            [this.t.shade, R.shade],
          ] as const)
            this.part(m, rt, axis ? 0 : i, axis ? i : 0, axis ? N : n, axis ? n : N);
          s += n;
        }
      };
    if (far) {
      this.rush = true;
      blit(this.t.height, R.height);
      blit(this.t.shade, R.shade);
      renderer.setRenderTarget(null);
      this.bands = [];
      return;
    }
    for (const k of [0, 1]) {
      const d = b[k] - a[k];
      if (d > 0) strip(k, a[k] + H, b[k] + H);
      else if (d < 0) strip(k, b[k] - H, a[k] - H);
    }
    renderer.setRenderTarget(null);
    // 新露出來的山會改變旁邊的影子：分十六條慢慢重算
    if (!this.bands.length) this.bands = Array.from({ length: 16 }, (_, i) => i);
  },
  part(m: any, rt: RT, x: number, y: number, w: number, h: number) {
    rt.scissorTest = true;
    rt.scissor.set(x, y, w, h);
    blit(m, rt);
    rt.scissorTest = false;
  },
  roll() {
    const i = this.bands.shift();
    if (i === undefined) return;
    this.part(this.t.shade, this.rt.shade, 0, (i * N) / 16, N, N / 16);
    renderer.setRenderTarget(null);
  },
  /** 把腳下一小塊讀回來 */
  async read(x: number, z: number) {
    if (this.reading) return;
    this.reading = true;
    const i = Math.round(x / Sim.CELL) - PATCH / 2,
      j = Math.round(z / Sim.CELL) - PATCH / 2,
      m = E.uMid.value;
    m.set(i, j);
    try {
      const job = fetchBack(this.t.patch, PATCH);
      m.set(this.mid[0], this.mid[1]);
      this.foot.patch = { n: PATCH, x: i, z: j, d: await job };
    } catch {
      // 顯示卡中斷：下一幀再讀
    } finally {
      m.set(this.mid[0], this.mid[1]);
      this.reading = false;
    }
  },
  /** 每幀：跟著機甲（s）與鏡頭 */
  update(rd: number, x: number, y: number, z: number, vx = 0, vz = 0) {
    E.uT.value += rd;
    this.days(rd);
    E.uAt.value.set(x, z);
    E.uMe.value.set(x, y, z);
    this.move(x, z);
    const p = this.foot.patch;
    if (p) {
      // 往前多讀一點，跑得快也不會踩出讀回來的範圍
      const tx = x + vx * 1.2,
        tz = z + vz * 1.2;
      if (Math.hypot(tx / Sim.CELL - p.x - PATCH / 2, tz / Sim.CELL - p.z - PATCH / 2) > 9) void this.read(tx, tz);
    } else void this.read(x, z);
    for (const L of [this.house, this.tower]) this.wreck(L, x, z);
    this.blow(rd);
  },
  /** 每種景物只留下真的長了東西、而且畫面裡看得到的格子（影子那份只看長了沒）。cam 是這一幀的鏡頭 */
  cull(cam: any) {
    const m = VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements,
      Y = cam.position.y,
      k = Math.hypot(cam.projectionMatrix.elements[0], 1),
      l = this.lie;
    l.patch = this.foot.patch;
    l.map = this.map;
    for (const p of this.props) {
      const ci = Math.floor(E.uAt.value.x / p.L),
        cj = Math.floor(E.uAt.value.y / p.L),
        r = p.L + 14,
        s = r * k;
      for (const q of [p.mesh, p.cast, p.veil]) {
        if (!q.visible) continue;
        const g = q.geometry,
          a = g.attributes.aI,
          d = a.array,
          all = q.userData.all;
        let n = 0;
        for (let i = 0; i < all.length; i += 2) {
          const u = ci + all[i],
            v = cj + all[i + 1];
          if (!p.sown.has(l, u, v)) continue;
          if (q !== p.cast) {
            const x = (u + 0.5) * p.L,
              z = (v + 0.5) * p.L,
              X = m[0] * x + m[8] * z + m[12],
              W = m[3] * x + m[11] * z + m[15],
              // 不知道那裡多高，所以上下各看一點：兩點都在同一邊外面才丟掉
              xa = X + m[4] * (Y - 900),
              xb = X + m[4] * (Y + 700),
              wa = W + m[7] * (Y - 900),
              wb = W + m[7] * (Y + 700);
            if ((wa < -r && wb < -r) || (xa - wa > s && xb - wb > s) || (-xa - wa > s && -xb - wb > s)) continue;
          }
          d[n++] = all[i];
          d[n++] = all[i + 1];
        }
        g.instanceCount = n / 2;
        a.clearUpdateRanges();
        if (!n) continue;
        a.addUpdateRange(0, n);
        a.needsUpdate = true;
      }
    }
    this.spread(m, Y, k);
  },
  /** 遠景：先補沒算完的，再挑出畫面裡的 */
  spread(m: ArrayLike<number>, Y: number, k: number) {
    const x = E.uAt.value.x,
      z = E.uAt.value.y,
      now = performance.now(),
      // 照這一幀多長來分時間：慢的機器一幀很久，每幀只算一毫秒會永遠補不完
      dt = Math.min(250, now - this.seen),
      t = now + (this.rush ? Math.max(5, dt * 0.3) : Math.max(1.2, dt * 0.07)),
      more = () => performance.now() < t,
      see = (a: number, b: number, r: number) => {
        const X = m[0] * a + m[8] * b + m[12],
          W = m[3] * a + m[11] * b + m[15],
          xa = X + m[4] * (Y - 900),
          xb = X + m[4] * (Y + 700),
          wa = W + m[7] * (Y - 900),
          wb = W + m[7] * (Y + 700),
          s = r * k;
        return !((wa < -r && wb < -r) || (xa - wa > s && xb - wb > s) || (-xa - wa > s && -xb - wb > s));
      };
    this.seen = now;
    let busy = false;
    for (const f of this.vistas) {
      if (!f.mesh.visible) continue;
      if (f.v.grow(this.lie, x, z, more)) busy = true;
      this.load(f.mesh, d => f.v.fill(d, x, z, see));
    }
    if (busy) this.fresh = true;
    this.rush = busy && this.rush;
  },
  load(q: Mesh3, f: (d: Float32Array) => number) {
    const g = q.geometry,
      a = g.attributes.aI,
      n = (g.instanceCount = f(a.array));
    a.clearUpdateRanges();
    if (!n) return;
    a.addUpdateRange(0, n * 2);
    a.needsUpdate = true;
  },
  /** 上一次補遠景的時間 */
  seen: 0,
  /** 剛降落，遠景還沒算完：每幀多花一點時間 */
  rush: true,
  /** 遠景有新算好的，外圈影子要重畫 */
  fresh: false,
  /** 外圈影子上次畫的時候：機甲在哪、太陽在哪、什麼時候 */
  old: null as null | { x: number; z: number; s: V3; t: number },
  /** 外圈影子：走遠了、太陽動了、遠景長出來了才重畫 */
  dusk(x: number, y: number, z: number) {
    const o = this.old,
      S = E.uSun.value,
      t = E.uT.value;
    if (o && Math.hypot(o.x - x, o.z - z) < WIDE * 0.07 && o.s.dot(S) > 0.99998 && !(this.fresh && t - o.t > 0.4))
      return;
    this.old = { x, z, s: S.clone(), t };
    this.fresh = false;
    for (const f of this.vistas) {
      if (!f.cast) continue;
      f.cast.visible = f.mesh.visible;
      if (f.cast.visible) this.load(f.cast, d => f.v.fill(d, x, z, () => true, WIDE * 1.05));
    }
    this.sunbox(E.uShB.value, x, y, z, WIDE, this.rt.wide.width, 2600);
    const a = E.tSh.value,
      b = E.tShB.value;
    E.tSh.value = E.tShB.value = null;
    renderer.setRenderTarget(this.rt.wide);
    renderer.clear();
    renderer.render(this.wide, ZERO);
    renderer.setRenderTarget(null);
    E.tSh.value = a;
    E.tShB.value = b;
  },
  beat: false,
  lit0: new V3(),
  /** 影子：太陽方向的正交投影，跟著機甲，對齊到貼圖的格子才不會抖 */
  shadow(x: number, y: number, z: number) {
    this.dusk(x, y, z);
    // 內圈隔一幀畫一次：投影矩陣和貼圖是同一刻的，所以影子不會錯位，只是晚六十分之一秒
    if ((this.beat = !this.beat) && E.uShOn.value && this.lit0.dot(E.uSun.value) > 0.999999) return;
    this.lit0.copy(E.uSun.value);
    this.sunbox(E.uShM.value, x, y, z, CAST, this.rt.cast.width, 900);
    E.uShOn.value = 1;
    const t = E.tSh.value,
      w = E.tShB.value;
    E.tSh.value = E.tShB.value = null;
    renderer.setRenderTarget(this.rt.cast);
    renderer.clear();
    renderer.render(this.cast, ZERO);
    renderer.setRenderTarget(null);
    E.tSh.value = t;
    E.tShB.value = w;
  },
  /** 世界 → 影子貼圖：以 (x, y, z) 為中心、半寬 r、前後共 deep 公尺，對齊到 n 格 */
  sunbox(m: THREE.Matrix4, x: number, y: number, z: number, r: number, n: number, deep: number) {
    const S = E.uSun.value,
      X = new V3(S.z, 0, -S.x).normalize(),
      Y = new V3().crossVectors(S, X),
      q = (2 * r) / n,
      c = new V3(x, y + 12 * BIG, z),
      a = Math.round(c.dot(X) / q) * q,
      b = Math.round(c.dot(Y) / q) * q,
      k = 0.5 / r,
      d = 1 / deep,
      w = c.dot(S);
    m.set(
      X.x * k, X.y * k, X.z * k, 0.5 - a * k,
      Y.x * k, Y.y * k, Y.z * k, 0.5 - b * k,
      -S.x * d, -S.y * d, -S.z * d, 0.5 + w * d,
      0, 0, 0, 1,
    ); // prettier-ignore
  },
  /** 把樹從側面拍成小圖（左半針葉、右半闊葉） */
  shoot(list: Prop[]) {
    const S = new THREE.Scene(),
      C = new THREE.OrthographicCamera(-0.55, 0.55, 1.12, -0.02, -2, 2),
      r = this.rt.imp;
    list.forEach((p, i) => {
      const m = new THREE.Mesh(
        p.mesh.geometry,
        new THREE.ShaderMaterial({
          uniforms: E,
          defines: { TREE: i + 1 },
          vertexShader:
            'attribute float aK;varying vec2 vUv;varying vec3 vN,vL;varying float vT;void main(){vUv=uv;vN=normal;vL=position;vT=aK;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
          fragmentShader: LIB + IMP,
          side: THREE.DoubleSide,
        }),
      );
      const g = (m.geometry = m.geometry.clone());
      g.instanceCount = 1;
      m.frustumCulled = false;
      S.clear();
      S.add(m);
      r.viewport.set(i * 256, 0, 256, 256);
      r.scissor.set(i * 256, 0, 256, 256);
      r.scissorTest = true;
      const c = renderer.getClearColor(new THREE.Color()).clone(),
        a = renderer.getClearAlpha();
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(r);
      renderer.clear();
      renderer.render(S, C);
      renderer.setRenderTarget(null);
      renderer.setClearColor(c, a);
      g.dispose();
      m.material.dispose();
    });
    r.scissorTest = false;
  },

  /* ── 毀損 ── */
  /** 機甲（半徑 r）碰到哪一棟；沒有就是 null */
  touch(L: Lots, x: number, y: number, z: number, r: number) {
    const q = L.lot[0],
      i0 = Math.floor(x / q),
      j0 = Math.floor(z / q);
    for (let j = j0 - 1; j <= j0 + 1; j++)
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        if (L.hit.has(i + ',' + j)) continue;
        const cx = (i + 0.5) * q,
          cz = (j + 0.5) * q;
        if (Math.max(Math.abs(cx - x), Math.abs(cz - z)) > L.kind[3] / 2 + r) continue;
        const h = this.stand(L, i, j);
        if (!h || y > h.y + h.h) continue;
        if (Math.abs(x - h.x) < h.w / 2 + r && Math.abs(z - h.z) < h.d / 2 + r) return h;
      }
    return null;
  },
  /** 這一格現在還站著的樓 */
  stand(L: Lots, i: number, j: number) {
    if (L.hit.has(i + ',' + j)) return null;
    const cx = (i + 0.5) * L.lot[0],
      cz = (j + 0.5) * L.lot[0],
      h = Sim.house(L, i, j, this.foot.town(cx, cz));
    if (!h) return null;
    const y = this.foot.bed(cx, cz);
    return y < 1.5 ? null : { ...h, i, j, y };
  },
  /** 倒下：dir 往哪邊，ago 是幾秒前就倒了 */
  raze(L: Lots, i: number, j: number, dir: number, ago = 0) {
    L.hit.set(i + ',' + j, [Math.max(1e-3, E.uT.value - ago), (((dir / (Math.PI * 2)) % 1) + 1) % 1]);
    L.at = '';
  },
  /** 附近毀掉的房子寫進小表給著色器。表是繞回來用的，走遠了要換成新位置的 */
  wreck(L: Lots, x: number, z: number) {
    const n = L.lot[3],
      ci = Math.floor(x / L.lot[0]),
      cj = Math.floor(z / L.lot[0]),
      at = (ci >> 2) + ',' + (cj >> 2);
    if (at === L.at) return;
    L.at = at;
    if (!L.hit.size && !L.full) return;
    L.full = L.hit.size > 0;
    const d = L.tex.image.data as unknown as Float32Array;
    d.fill(0);
    for (const [k, [t, a]] of L.hit) {
      const [i, j] = k.split(',').map(Number);
      if (Math.abs(i - ci) >= n / 2 - 4 || Math.abs(j - cj) >= n / 2 - 4) continue;
      const o = ((j & (n - 1)) * n + (i & (n - 1))) * 4;
      d[o] = t;
      d[o + 1] = a;
    }
    L.tex.needsUpdate = true;
  },

  /* ── 塵土 ── */
  puff(x: number, y: number, z: number, o: { v?: number[]; s?: number; g?: number; T?: number; a?: number } = {}) {
    const p = this.puffs[(this.pi = (this.pi + 1) % DUST)],
      [vx, vy, vz] = o.v || [0, 2, 0];
    Object.assign(p, { x, y, z, vx, vy, vz, t: 0, T: o.T || 1.6, s: o.s || 4, g: o.g ?? 6, a: o.a ?? 0.5 });
  },
  /** 往四周炸開的一圈 */
  ring(x: number, y: number, z: number, n: number, v: number, s: number) {
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random()) / n) * Math.PI * 2,
        k = v * (0.5 + Math.random() * 0.7);
      this.puff(x + Math.cos(a) * 3, y + 1, z + Math.sin(a) * 3, {
        v: [Math.cos(a) * k, k * (0.1 + Math.random() * 0.25), Math.sin(a) * k],
        s: s * (0.6 + Math.random() * 0.8),
        T: 1.3 + Math.random() * 1.6,
        a: 0.55,
      });
    }
  },
  blow(rd: number) {
    const g = this.dust.geometry.attributes,
      P = g.aP.array,
      Q = g.aQ.array,
      C = g.aC.array,
      s = this.soil!,
      wet = this.foot.sea && !s.hot;
    for (let i = 0; i < DUST; i++) {
      const p = this.puffs[i];
      p.t += rd;
      const u = p.t / p.T;
      if (u >= 1) {
        Q[i * 4 + 3] = 0;
        continue;
      }
      const e = Math.exp(-rd * 2.2);
      p.vx *= e;
      p.vy = p.vy * e + 0.6 * rd;
      p.vz *= e;
      p.x += p.vx * rd;
      p.y += p.vy * rd;
      p.z += p.vz * rd;
      P.set([p.x, p.y, p.z, p.s + p.g * Math.sqrt(p.t)], i * 4);
      Q.set(
        [u, (i * 0.618) % 1, i * 2.4 + p.t * 0.25 * (i & 1 ? 1 : -1), p.a * (1 - u) * Math.min(1, p.t * 14)],
        i * 4,
      );
      const sea = wet && p.y < 6 && this.foot.bed(p.x, p.z) < 0.5,
        c = sea ? [0.62, 0.68, 0.72] : (s.sand || s.rock).map(v => v * 0.75 + 0.1);
      C.set(c, i * 3);
    }
    g.aP.needsUpdate = g.aQ.needsUpdate = g.aC.needsUpdate = true;
  },
};
/** 向量 → 照順序的四個數字（之後改向量會跟著變） */
function at4(v: any): ArrayLike<number> {
  return {
    length: 4,
    get 0() {
      return v.x;
    },
    get 1() {
      return v.y;
    },
    get 2() {
      return v.z;
    },
    get 3() {
      return v.w;
    },
  };
}
const _m4 = new THREE.Matrix4(),
  UP = new V3(0, 1, 0);
const ZERO = new THREE.Camera(),
  VP = new THREE.Matrix4();
