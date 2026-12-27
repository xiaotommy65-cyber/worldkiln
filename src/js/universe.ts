/* ═════════════════════ 宇宙 ═════════════════════
   座標：銀河座標（光年，雙精度）＋恆星系座標（u＝6371 km，雙精度）。
   渲染：有焦點星球時，原點＝星球中心、單位＝星球半徑；否則原點＝鏡頭。GPU 永遠只拿到小數字。 */
import { emit } from './bus';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { CALM, GFX, PI, QUALITY, TAU, TUNE, V3, clamp, lerp, prng, sstep, typeOf } from './core';
import { game } from './state';
import { AB, NOISE, STREAK } from './glsl';
import { drift } from './drift';
import { GLOW, SUN, bake, blit, camera, mapOpt, mapRT, orbit, pass, post, renderer, scene, setStage } from './render';
import { U, air, body, detail, ring, ringMat, ringU, scars, surf, land, vec4s, world } from './planet';
import { CZ, quadGeo, starU, sunF, sunLight, sunT, viewU } from './space';
import { fx, parts, phys, rocks } from './fx';
import { wear } from './wear';
import { store, unpackScar } from './store';
import { belt } from './belt';
import { city } from './city';
import { comet } from './comet';
import { entities } from './range';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { flight, lane } from './flight';
import { missiles } from './weapons';
import { lance } from './lance';
import { moon } from './moon';
import { assets } from './assets';
import { models } from './models';
import { ember, novaRing, crack, ruin, ruinT, whole } from './ruin';
import { input } from './input';
import { hud } from './hud';
import { TALL } from './ui';
import { tracks } from './tracks';
import { fit, reach } from './loop';
import { camwork } from './camwork';
import { stick } from './touch';
import { course } from './course';
import { gpu } from './gpu';
import { AU, LY, LV, CLS, ODD, HOME, galaxy, cellStars, tint, info, orbitAt } from '../sim/index';
import BLACKHOLE_FRAG from '../shaders/blackhole.frag';
import DWARF_FRAG from '../shaders/dwarf.frag';
import FAR_PLANET_FRAG from '../shaders/far-planet.frag';
import MAGNETAR_FRAG from '../shaders/magnetar.frag';
import PULSAR_FRAG from '../shaders/pulsar.frag';
import SKY_BAKE_FRAG from '../shaders/sky-bake.frag';
import SKY_DETAIL_FRAG from '../shaders/sky-detail.frag';
import SKY_FRAG from '../shaders/sky.frag';
import STARS_VERT from '../shaders/stars.vert';
import SUN_GLOW_FRAG from '../shaders/sun-glow.frag';
import SUN_FRAG from '../shaders/sun.frag';
export { AU, LY, LV, CLS, ODD, HOME, galaxy, cellStars, tint, info, orbitAt }; // 純邏輯在 src/sim，不碰畫面

export const LIGHT = 47.06,
  FOV = 38;
const GN = new V3(0.35, 0.86, -0.36).normalize(),
  GA = new V3().crossVectors(GN, new V3(0, 0, 1)).normalize(),
  GB = new V3().crossVectors(GA, GN);
export const G2W = new THREE.Matrix3().set(GA.x, GN.x, GB.x, GA.y, GN.y, GB.y, GA.z, GN.z, GB.z),
  W2G = G2W.clone().transpose();

// 恆星清單每次重算都會產生新物件；凡是要記住或互相比對的恆星都先過這裡，同一編號永遠是同一個物件
// 這裡只記得、不佔住：沒有人在用的恆星會被瀏覽器收走，飛再遠記憶體也不會一直長
export const known = {
  m: new Map<string, WeakRef<any>>(),
  max: 512, // 超過就清一次已經被收走的
  sweep() {
    for (const [k, r] of this.m) if (!r.deref()) this.m.delete(k);
    this.max = Math.max(512, this.m.size * 2);
  },
};
export const oneStar = (s: any) => {
  const k = known.m.get(s.id)?.deref();
  if (k) return k;
  known.m.set(s.id, new WeakRef(s));
  if (known.m.size > known.max) known.sweep();
  return s;
};
/* 行星系：最近用過的 64 個一定留著；更舊的，有動過手腳的（打傷、打掉衛星）也留著，其餘放掉，之後照種子重算會一模一樣 */
const touched = (t: any) =>
  t.integrity < 100 || t.dead || t.moon || t.snap || t.run || t.bores?.length || t.frost?.length;
export const systems = {
  y: new WeakMap<any, any>(),
  recent: new Set<any>(), // 由舊到新
  kept: new Set<any>(),
  last: null as any,
  get(s: any) {
    const y = this.y.get(s);
    if (y && s !== this.last) this.use(s);
    return y;
  },
  /** 只看一眼，不算用過；沒生成過就是空的 */
  peek(s: any): any {
    return this.y.get(known.m.get(s.id)?.deref() || s);
  },
  set(s: any, y: any) {
    this.y.set(s, y);
    this.use(s);
  },
  use(s: any) {
    this.last = s;
    this.recent.delete(s);
    this.recent.add(s);
    if (this.recent.size <= 64) return;
    const [o] = this.recent;
    this.recent.delete(o);
    if (this.y.get(o).some((p: any) => touched(p.st))) this.kept.add(o);
    else this.kept.delete(o);
  },
};
export function systemOf(s: any) {
  s = oneStar(s);
  let y = systems.get(s);
  if (y) return y;
  const was = (i: number) => store.rec(s.id + '/' + i);
  y = Sim.planetsOf(s, was);
  y.push(...Sim.wardsOf(s, y, was));
  y.forEach((p: any, i: string) => {
    p.pos = new V3();
    p.prev = new V3();
    store.apply(p, s.id + '/' + i);
  });
  systems.set(s, y);
  return y;
}
export const kepler = (p: any, t: number): V3 => {
  if (p.host) kepler(p.host, t); // 伴星要用到巨行星的位置（還沒進到那個恆星系時也是）
  return p.pos.copy(Sim.placeAt(p, t));
};

/* 恆星場：每層一段實例緩衝；速度越快，小尺度層淡出（速度 LOD）；光行差與都卜勒在頂點著色器計算 */
export const stars = new (class {
  declare L: any;
  declare A: Float32Array;
  declare C: Float32Array;
  declare n: number;
  declare aA: any;
  declare aC: any;
  declare u: any;
  declare mesh: Mesh3;
  constructor() {
    let n = 1;
    this.L = LV.map((v, l) => {
      const cap = (v.flat ? 49 : 343) * v.m,
        o = {
          l,
          S: v.S,
          flat: v.flat,
          at: n,
          cap,
          key: '',
          c: [0, 0, 0],
          list: [] as any[],
          al: 0,
          cells: [] as any[],
        };
      n += cap;
      return o;
    });
    this.A = new Float32Array(n * 4);
    this.C = new Float32Array(n * 4);
    this.n = n;
    const g = quadGeo(n);
    this.aA = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage);
    this.aC = new THREE.InstancedBufferAttribute(this.C, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.aA);
    g.setAttribute('aC', this.aC);
    this.u = {
      ...viewU,
      uAn: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
      uG: { value: G2W },
      uMv: { value: new V3() },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        ...GLOW,
        vertexShader: STARS_VERT,
        fragmentShader: `varying vec2 q;varying vec3 vC;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vC*(exp(-r*4.)-.018),1.);}`,
      }),
    );
    setStage(this.mesh, -2);
  }
  put(i: number, s: any, c: number[], l: number, k = tint(s.home ? 5750 : info(s).T)) {
    const q = i * 4;
    this.A[q] = s.x - c[0];
    this.A[q + 1] = s.y - c[1];
    this.A[q + 2] = s.z - c[2];
    this.A[q + 3] = s === univ.star || s.id === univ.star?.id ? 0 : LV[s.l].S ** 2 * (1.2 + 11 * s.w ** 6);
    this.C[q] = k[0];
    this.C[q + 1] = k[1];
    this.C[q + 2] = k[2];
    this.C[q + 3] = l;
  }
  // 一格的恆星與顏色。每層只記得眼前這 7×7×7 格：往前一格只要生成新露出來的 49 格，走遠了位子自然被蓋掉
  cell(o: any, x: number, y: number, z: number) {
    const w = (v: number) => ((v % 7) + 7) % 7,
      i = (w(x) * 7 + w(y)) * 7 + w(z);
    let e = o.cells[i];
    if (e?.x === x && e.y === y && e.z === z) return e;
    const s = cellStars(o.l, x, y, z, []);
    return (o.cells[i] = e = { x, y, z, s, k: s.map(s => tint(info(s).T)) });
  }
  fill(o: any, g: any) {
    const { S, flat, l } = o,
      I = [g.x, g.y, g.z].map(v => Math.floor(v / S));
    if (flat) I[1] = 0;
    o.key = I.join();
    o.c = [(I[0] + 0.5) * S, flat ? 0 : (I[1] + 0.5) * S, (I[2] + 0.5) * S];
    const out: any[] = (o.list = []);
    let i = 0;
    for (let x = -3; x < 4; x++)
      for (let y = flat ? 0 : -3; y < (flat ? 1 : 4); y++)
        for (let z = -3; z < 4; z++) {
          const e = this.cell(o, I[0] + x, flat ? 0 : I[1] + y, I[2] + z);
          for (let j = 0; j < e.s.length; j++) {
            this.put(o.at + i++, e.s[j], o.c, l, e.k[j]);
            out.push(e.s[j]);
          }
        }
    for (; i < o.cap; i++) this.A[(o.at + i) * 4 + 3] = 0;
    for (const a of [this.aA, this.aC]) {
      a.addUpdateRange(o.at * 4, o.cap * 4);
      a.needsUpdate = true;
    }
  }
  cells = cellStars;
  dirty() {
    for (const o of this.L) o.key = '';
  }
  update(g: any, v: any) {
    // g：鏡頭銀河座標；v：速度（光年／秒，銀河座標系）
    const sp = v.length() / 40;
    for (const a of [this.aA, this.aC]) a.clearUpdateRanges();
    let budget = 2;
    for (const o of this.L) {
      o.al = 1 - sstep(0.12, 0.55, sp / o.S);
      const k = [g.x, g.y, g.z].map(x => Math.floor(x / o.S));
      if (o.flat) k[1] = 0;
      if (o.al > 0 && k.join() !== o.key && (budget-- > 0 || o.key === '')) this.fill(o, g);
      this.u.uAn.value[o.l].set(o.c[0] - g.x, o.c[1] - g.y, o.c[2] - g.z, o.al);
    }
    const h = this.L[2];
    this.put(0, HOME, h.c, 2);
    this.aA.addUpdateRange(0, 4);
    this.aC.addUpdateRange(0, 4);
    this.aA.needsUpdate = this.aC.needsUpdate = true;
    this.u.uMv.value.copy(v).multiplyScalar((1 + rig.wf * 1.3) / 40);
  }
  wonders(g: any) {
    const b: Record<string, any> = {};
    for (const o of this.L)
      if (o.l < 6)
        for (const s of o.list) {
          const k = info(s).kind;
          if (!k) continue;
          const d = Math.hypot(s.x - g.x, s.y - g.y, s.z - g.z);
          if (s.id !== univ.star.id && (!b[k] || d < b[k].d)) b[k] = { s, d };
        }
    return Object.values(b).sort((x, y) => (x as any).d - (y as any).d);
  } // 每一種奇特恆星各找最近的一顆
  // 有名字的地標星系，由近到遠
  marks(g: any) {
    return Sim.LANDMARKS.map(m => oneStar(Sim.starById(m.star)))
      .filter(s => s.id !== univ.star.id)
      .map(s => ({ s, d: Math.hypot(s.x - g.x, s.y - g.y, s.z - g.z) }))
      .sort((a, b) => a.d - b.d);
  }
  // 往這個方向看，準心壓著哪一顆：天上畫出來的每顆都算，偏得越少、看起來越亮的優先。dir 是銀河座標的單位向量
  along(g: any, dir: any, wide: number) {
    const lim = Math.cos(wide);
    let best: any = null,
      top = 0;
    for (const o of this.L) {
      if (o.al < 0.5) continue;
      for (const s of o.list) {
        const x = s.x - g.x,
          y = s.y - g.y,
          z = s.z - g.z,
          q = x * x + y * y + z * z,
          c = (x * dir.x + y * dir.y + z * dir.z) / Math.sqrt(q);
        if (c < lim || q < 1e-4 || s.id === univ.star.id) continue;
        // 看得見的亮度（和 put 同一條公式），太暗的星點不搶
        const lit = (LV[s.l].S ** 2 * (1.2 + 11 * s.w ** 6)) / q,
          k = Math.sqrt(Math.min(lit, 4)) * ((c - lim) / (1 - lim));
        if (lit > 0.4 && k > top) {
          top = k;
          best = s;
        }
      }
    }
    return best && oneStar(best);
  }
  // 最近的 n 顆，由近到遠。掃一遍，只留目前最近的 n 顆；大多數恆星比一次距離就跳過
  near(g: any, n: number) {
    const a: any = [],
      t = (s: any) => {
        const x = s.x - g.x,
          y = s.y - g.y,
          z = s.z - g.z,
          q = x * x + y * y + z * z;
        if ((a.length === n && q >= a[n - 1].q) || s.id === univ.star.id) return;
        if (a.length === n) a.pop();
        let i = a.length;
        while (i && a[i - 1].q > q) i--;
        a.splice(i, 0, { s, q });
      };
    if (n > 0) {
      t(HOME);
      for (const o of this.L) if (o.l < 6 && o.al > 0.5) for (const s of o.list) t(s);
    }
    return a.map(({ s }: any) => ({ s: oneStar(s), d: Math.hypot(s.x - g.x, s.y - g.y, s.z - g.z) }));
  }
})();
/* 無尺度太空塵：兩層單位方盒依速度的對數接力淡入淡出，任何速度都有掠過感 */
const dust = new (class {
  declare o: V3[];
  declare u: any;
  declare mesh: Mesh3;
  constructor(n = 360) {
    const g = quadGeo(n * 2),
      a = new Float32Array(n * 8);
    for (let i = 0; i < n * 2; i++) a.set([Math.random(), Math.random(), Math.random(), i < n ? 0 : 1], i * 4);
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
    this.o = [new V3(), new V3()];
    this.u = {
      ...viewU,
      uO: { value: [new V3(), new V3()] },
      uS: { value: [new V3(), new V3()] },
      uAl: { value: [0, 0] },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        ...GLOW,
        vertexShader: `attribute vec4 aA;varying vec2 q;varying vec3 vC;uniform vec3 uO[2],uS[2];uniform float uAl[2],uPx;uniform vec2 uRes;${AB}
void main(){int l=int(aA.w+.5);vec3 r=fract(aA.xyz-uO[l])-.5;float D=length(r),k=uAl[l]*smoothstep(.5,.34,D)*smoothstep(.015,.06,D);if(k<.01){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 d0=ab(r/D),d1=ab(normalize(r+uS[l]));float sz=(.55+.05/D)*uPx;${STREAK}vC=vec3(.5,.66,.78)*k*(.55+uB*1.6)*sz/(sz+L*.06);}`,
        fragmentShader: `varying vec2 q;varying vec3 vC;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vC*(1.-r),1.);}`,
      }),
    );
    setStage(this.mesh, -1);
  }
  update(v: any, dt: number) {
    const sp = v.length(),
      s = Math.log(Math.max(sp, 1e-3)) / Math.log(8) + 0.35,
      i = Math.floor(s),
      f = s - i;
    // 貼著星球飛時已經有風的線條，太空塵會變成一根根長針，收掉
    const near = univ.focus ? 0.1 + 0.9 * sstep(0.4, 4, camera.position.length() - 1) : 1;
    for (let k = 0; k < 2; k++) {
      const box = 8 ** (i + k),
        slot = (((i + k) % 2) + 2) % 2,
        o = this.o[slot];
      if ((o as any).box !== box) {
        (o as any).box = box;
        o.set(Math.random(), Math.random(), Math.random());
      }
      o.addScaledVector(v, dt / box);
      o.set(o.x - Math.floor(o.x), o.y - Math.floor(o.y), o.z - Math.floor(o.z));
      this.u.uO.value[slot].copy(o);
      this.u.uS.value[slot].copy(v).multiplyScalar(1 / 40 / box);
      this.u.uAl.value[slot] = (k ? f : 1 - f) * sstep(0.02, 0.4, sp) * near;
    }
  }
})();

/* 天空：從飛船所在位置對銀河密度做體積光線步進，分條帶逐幀更新並交叉淡入 */
const SKYW = GFX.sky,
  skies = [0, 1].map(
    () =>
      new THREE.WebGLRenderTarget(SKYW, SKYW / 2, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        wrapS: THREE.RepeatWrapping,
      }),
  );
export const skyBake = pass(
  SKY_BAKE_FRAG,
  {
    uPos: { value: new V3() },
    uW: { value: W2G },
    uNn: { value: 0 },
    uNt: { value: [0, 0, 0] },
    uNo: { value: vec4s(3) },
    uNs: { value: vec4s(3) },
    uNq: { value: vec4s(3) },
    ...Object.fromEntries(['uNa', 'uNb', 'uNc'].map(k => [k, { value: [0, 1, 2].map(() => new V3()) }])),
  },
  { defines: { BAKE: 1 } },
);
/* 天空的細節圖：六面、方向固定，開場烤一次。底圖跟著飛船的位置重烤，只能做得很粗；細的部分全部放在這裡 */
export const heaven = {
  rt: new THREE.WebGLCubeRenderTarget(GFX.star, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  }),
  m: pass(SKY_DETAIL_FRAG, { uFace: { value: 0 }, uW: { value: W2G } }, { defines: { BAKE: 1 } }),
  bake() {
    const T = this.rt.texture;
    for (let i = 0; i < 6; i++) {
      T.generateMipmaps = i === 5; // 六面都畫完才縮小一次
      this.m.uniforms.uFace.value = i;
      blit(this.m, this.rt, i);
    }
    renderer.setRenderTarget(null);
  },
};
export const skyU = {
  ...viewU,
  tK: { value: heaven.rt.texture },
  uDeep: { value: 1 },
  t0: { value: skies[0].texture },
  t1: { value: skies[1].texture },
  uMix: { value: 0 },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyU,
    vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader: SKY_FRAG,
  }),
);
sky.frustumCulled = false;
sky.renderOrder = 50;
/* 實體都畫完才畫天空（深度在最遠處），被擋住的像素就不用算 */ scene.add(sky);
export const skyJob = {
  cur: 0,
  at: new V3(1e9, 0, 0),
  row: -1,
  to: new V3(),
  /** 分幾條烤：天上有星雲時多分幾條，每一幀的負擔才不會變重 */
  N: 8,
  /** 離上次烤的地方多遠（光年）就要重烤。靠近星雲時要更勤快，才看得出它越來越近 */
  far: 150,
  begin(g: any) {
    this.to.copy(g);
    this.row = 0;
    const L = Sim.nebulaeNear(g).slice(0, 3),
      u = skyBake.uniforms;
    this.N = (L.length ? 16 : 8) * Math.max(1, (SKYW / 1024) ** 2); // 每條的像素數固定，貼圖大就多分幾幀
    this.far = Math.min(
      150 + Math.abs(g.y) * 0.03,
      ...L.map(({ n, d }) => Math.max(n.R * 0.05, Math.abs(d - n.R) * 0.07)),
    );
    u.uNn.value = L.length;
    // 遠的先畫，近的疊在前面
    L.sort((a, b) => b.d - a.d).forEach(({ n, k }, i) => {
      const { kind: K, R, seed: s } = n;
      u.uNo.value[i].set((g.x - n.x) / R, (g.y - n.y) / R, (g.z - n.z) / R, k);
      u.uNs.value[i].set(s.x, s.y, s.z, K.freq);
      u.uNt.value[i] = K.thick;
      u.uNq.value[i].set(K.fil, K.hole, K.shell, K.dust);
      [u.uNa, u.uNb, u.uNc].forEach((c, j) => c.value[i].set(...K.col[j]));
    });
  },
  strip() {
    const rt = skies[1 - this.cur],
      h = rt.height / this.N;
    rt.scissorTest = true;
    rt.scissor.set(0, this.row * h, rt.width, h);
    skyBake.uniforms.uPos.value.copy(this.to).multiplyScalar(1e-3);
    blit(skyBake, rt);
    renderer.setRenderTarget(null);
    if (++this.row >= this.N) {
      this.row = -1;
      this.at.copy(this.to);
      this.cur = 1 - this.cur;
      this.fade = 0;
    }
  },
  update(g: any, rd: number, all?: any) {
    skyU.uDeep.value = TUNE.deep as any;
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + rd * 5);
      skyU.uMix.value = this.cur ? this.fade : 1 - this.fade;
      if (!all) return;
    }
    if (this.row < 0 && g.distanceTo(this.at) > this.far) this.begin(g);
    if (this.row >= 0)
      do this.strip();
      while (all && this.row >= 0);
    if (all) {
      this.fade = 1;
      skyU.uMix.value = this.cur;
    }
  },
  fade: 1,
};

/* 天體：恆星本體、眩光、遠方行星 */
const mkSunU = () => ({
    uC: { value: new V3(1, 1, 1) },
    uTime: sunT,
    uSz: { value: 0.2 },
    uI: { value: 1 },
    uCo: { value: 0.1 },
    uNr: { value: 0 },
    uK: { value: 0 },
    uFl: sunF,
  }),
  sunU = mkSunU(),
  sunU2 = mkSunU();
const KIND_K: Record<string, number> = { giant: 1, dwarf: 2, magnetar: 3 }; // sun.frag 用的編號
const sunBall = new THREE.Mesh(
  new THREE.SphereGeometry(1, 96, 64),
  new THREE.ShaderMaterial({
    uniforms: sunU,
    vertexShader: `uniform int uK;uniform float uTime;varying vec3 vO,vN,vV;${NOISE}void main(){vO=position;vec3 q=position;if(uK==1)q*=1.+.075*(fbm(position*1.7+vec3(0.,uTime*.006,3.),3)-.5);vec4 w=modelMatrix*vec4(q,1.);vN=normalize(mat3(modelMatrix)*position);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: SUN_FRAG,
  }),
);
const sunGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    uniforms: sunU,
    ...GLOW,
    vertexShader: `uniform float uSz;varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=q*uSz;gl_Position=projectionMatrix*m;}`,
    fragmentShader: SUN_GLOW_FRAG,
  }),
);
// 雙星的第二顆：同一套著色器，自己的顏色與大小
const sunBall2 = new THREE.Mesh(sunBall.geometry, sunBall.material.clone()),
  sunGlow2 = new THREE.Mesh(sunGlow.geometry, sunGlow.material.clone());
sunBall2.material.uniforms = sunGlow2.material.uniforms = sunU2;
sunBall2.visible = sunGlow2.visible = false;
/* 特殊恆星：一片面向鏡頭的四邊形，逐像素追蹤光線。單位＝恆星半徑（黑洞為事件視界） */
const exoU = {
  ...skyU,
  uO: { value: new V3() },
  uSz: { value: 1 },
  uTime: sunT,
  uAx: { value: new V3(0.34, 0.9, 0.27).normalize() },
  uX: { value: new THREE.Vector4(1, 0, 0, 0) },
  uPath: { value: null as any },
  uTurn: { value: null as any },
};
/** 黑洞的光線路徑表：第一次到黑洞附近才算（幾毫秒），之後一直留著 */
function bendMaps() {
  if (exoU.uPath.value) return;
  const { path, turn } = Sim.bendTable(),
    P = new THREE.DataTexture(
      Uint16Array.from(path, THREE.DataUtils.toHalfFloat),
      Sim.COLS,
      Sim.ROWS,
      THREE.RGFormat,
      THREE.HalfFloatType,
    ),
    T = new THREE.DataTexture(turn, Sim.ROWS, 1, THREE.RedFormat, THREE.FloatType);
  P.minFilter = P.magFilter = THREE.LinearFilter;
  P.needsUpdate = T.needsUpdate = true;
  exoU.uPath.value = P;
  exoU.uTurn.value = T;
}
const EXV = `uniform float uSz;varying vec3 vR;void main(){vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=position.xy*uSz;vR=transpose(mat3(viewMatrix))*m.xyz;gl_Position=projectionMatrix*m;}`;
const exoMat = (f: string) =>
  new THREE.ShaderMaterial({
    uniforms: exoU,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: EXV,
    fragmentShader: `precision highp float;varying vec3 vR;uniform vec3 uO,uAx;uniform float uTime,uMix;uniform sampler2D t0,t1;${NOISE}${f}`,
  });
export const EXO: Record<string, { r: number; m: ShaderMat }> = {
  // 黑洞：查光線路徑表（sim/bend.ts），穿過盤面時畫吸積盤，背景星空跟著彎曲
  hole: { r: 15, m: exoMat(BLACKHOLE_FRAG) },
  // 脈衝星：兩道傾斜於自轉軸的輻射束，視線與光束中心線的最近距離決定亮度
  pulsar: { r: 64, m: exoMat(PULSAR_FRAG) },
  // 白矮星：殘骸環與拋出去的外殼（外殼的大小寫在 info 的 sh）；磁星：星震的火球與往外推的薄殼
  dwarf: { r: 64, m: exoMat(DWARF_FRAG) },
  magnetar: { r: 46, m: exoMat(MAGNETAR_FRAG) },
};
const exo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), EXO.hole.m);
setStage(exo, -1, true);
for (const m of [sunBall, sunGlow, sunBall2, sunGlow2]) {
  m.frustumCulled = false;
  scene.add(m);
}
sunGlow.renderOrder = sunGlow2.renderOrder = -1;
/* 雙星之間的氣流：大的那顆被扯出一道火，繞著小的那顆轉進去 */
const flow = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1, 120, 14),
  new THREE.ShaderMaterial({
    uniforms: {
      ...starU,
      uP: { value: new V3() },
      uQ: { value: new V3() },
      uN: { value: new V3(0, 1, 0) },
      uRp: { value: 1 },
      uRq: { value: 1 },
      uCp: { value: new V3() },
      uCq: { value: new V3() },
    },
    ...GLOW,
    side: THREE.DoubleSide,
    vertexShader: `${CZ}uniform vec3 uP,uQ,uN;uniform float uRp,uRq;varying vec2 vS;varying float vF;varying vec3 vO;
 vec3 path(float u){vec3 x=normalize(uQ-uP),y=cross(uN,x);vec3 a=uP+x*uRp*.80;float w=2.35+(max(u,.42)-.42)/.58*7.4,r=uRq*mix(1.95,1.03,smoothstep(.42,1.,u));if(u>.42)return uQ+(x*cos(w)-y*sin(w))*r;
  vec3 b=uQ+(x*cos(2.35)-y*sin(2.35))*uRq*1.95,t=normalize(x*-sin(2.35)-y*cos(2.35)),c=b-t*distance(a,b)*.55;float s=clamp(u/.42,0.,1.);return mix(mix(a,c,s),mix(c,b,s),s);}
 void main(){float u=uv.x,g=uv.y*6.2831853;vec3 p=path(u),t=normalize(path(min(u+.004,1.))-path(max(u-.004,0.))),s=normalize(cross(t,uN));float r=mix(uRp*.40,uRq*.13,smoothstep(0.,.36,u));vec2 k=vec2(cos(g),sin(g));vec3 n=s*k.x+uN*k.y;p+=(s*k.x+uN*k.y*mix(1.,.5,smoothstep(.2,.6,u)))*r;
  vS=vec2(u,uv.y);vO=vec3(u*9.,k*1.4);vF=abs(dot(n,normalize(uEye-p)));gl_Position=projectionMatrix*viewMatrix*vec4(cz(p),1.);}`,
    fragmentShader: `precision highp float;varying vec2 vS;varying float vF;varying vec3 vO;uniform float uTime,uA;uniform vec3 uCp,uCq;${NOISE}void main(){float n=fbm(vec3(vO.x*1.3-uTime*.55,vO.yz*1.7),4),z=rdg(vec3(vO.x*.7-uTime*.35,vO.yz*3.6),4);float a=pow(vF,1.6)*smoothstep(.22,.72,n*.55+z*.55)*smoothstep(0.,.05,vS.x)*smoothstep(1.,.84,vS.x);
  gl_FragColor=vec4(mix(pow(uCp,vec3(3.))*1.1,uCq*1.2,smoothstep(.15,.85,vS.x))*a*(1.+.9*vS.x)*uA,1.);}`,
  }),
);
/* 磁星的磁力線：偶極場被越擰越緊，撐不住就斷開、放出耀斑，再從鬆的狀態重新開始 */
const coils = new THREE.Mesh(
  (() => {
    const N = GFX === QUALITY.low ? 24 : 42,
      g = new THREE.InstancedBufferGeometry(),
      b = new THREE.PlaneGeometry(1, 1, 72, 1),
      a = new Float32Array(N * 4);
    g.setIndex(b.index);
    g.setAttribute('position', b.attributes.position);
    g.setAttribute('uv', b.attributes.uv);
    g.instanceCount = N;
    for (let i = 0; i < N; i++) {
      const k = i % 3,
        r = prng(i * 77 + 5);
      a.set(
        [[2.7, 5.2, 9.4][k] * (0.86 + r() * 0.28), ((Math.floor(i / 3) + r() * 0.55) / (N / 3)) * TAU, r(), k],
        i * 4,
      );
    }
    g.setAttribute('aL', new THREE.InstancedBufferAttribute(a, 4));
    return g;
  })(),
  new THREE.ShaderMaterial({
    uniforms: { ...starU, uR: { value: 8 }, uB1: { value: new THREE.Matrix3() }, uPxv: { value: 0.001 } },
    ...GLOW,
    side: THREE.DoubleSide,
    vertexShader: `${CZ}attribute vec4 aL;uniform float uR,uTw,uFl,uTime,uPxv;uniform mat3 uB1;varying vec2 vS;varying float vK,vH;varying vec3 vC;
 vec3 line(float u){float L=aL.x,s0=asin(sqrt(1./L)),th=mix(s0,3.14159265-s0,u),s=sin(th),q=s*s,puff=1.+(.10*uTw+.22*uFl)*q*q,r=L*q*puff,f=aL.y+uTw*(aL.w<.5?1.25:aL.w<1.5?.85:.5)*cos(th)*(.8+.4*aL.z)+uFl*.30*sin(u*17.+aL.z*40.)*q;return uB1*vec3(cos(f)*s*r,cos(th)*r,sin(f)*s*r)*uR;}
 void main(){float u=clamp(uv.x,.001,.999);vec3 P=line(u),a=cz(line(max(u-.006,0.))),b=cz(line(min(u+.006,1.))),c=cz(P);vec4 A=viewMatrix*vec4(a,1.),B=viewMatrix*vec4(b,1.),C=viewMatrix*vec4(c,1.);if(C.z>-.05){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 t=B.xy/-B.z-A.xy/-A.z;t=length(t)>1e-7?normalize(t):vec2(1.,0.);float r0=uR*(.050+.055*aL.z)*(1.+1.2*uFl)/uUn*length(c-cameraPosition)/max(length((P-uEye)/uUn),1e-4),w=max(r0,-C.z*uPxv*1.6);C.xy+=vec2(-t.y,t.x)*(uv.y*2.-1.)*w*2.6;
  vS=vec2(u,uv.y*2.-1.);vH=aL.z;vK=(aL.w<.5?1.:aL.w<1.5?.62:.34)*min(1.,r0/(-C.z*uPxv*1.6)*1.5+.25)*smoothstep(.15,1.2,-C.z)*min(1.,.012/max(w/-C.z,1e-6));vC=mix(vec3(.24,.92,.56),vec3(.75,1.25,.98),aL.z*.6);gl_Position=projectionMatrix*C;}`,
    fragmentShader: `precision highp float;varying vec2 vS;varying float vK,vH;varying vec3 vC;uniform float uTime,uFl,uTw,uA;void main(){float y=vS.y*vS.y,g=exp(-y*26.)*1.25+exp(-y*4.2)*.22-.004,s=vH>.5?1.:-1.,p=fract(vS.x*1.5*s-uTime*(.22+.2*vH)+vH*7.),pl=exp(-p*7.)*smoothstep(0.,.05,p)*1.3+.30,ends=.55+.55*pow(abs(vS.x*2.-1.),4.);
  vec3 c=mix(vC,vec3(2.3,.55,.50),clamp(uFl*.8+smoothstep(1.5,2.6,uTw)*.42,0.,1.));gl_FragColor=vec4(max(c*g*(pl*ends*(.75+.35*uTw)+uFl*.9)*vK*uA,0.),1.);}`,
  }),
);
for (const m of [flow, coils]) {
  setStage(m, -1, true);
}
/* 遠方行星：固定十二個位子重複使用，換恆星系只換內容，所以不必重編著色器，貼圖數量也不會變。
   地表放在多層貼圖裡，一層一顆；全部的行星一次畫完，全部的星環也一次畫完 */
const SEATS = 12; // 最多 8 顆行星加 3 顆伴星；far-planet.frag 的陣列要一樣大
export const far = new (class {
  a = new THREE.WebGLArrayRenderTarget(512, 256, SEATS, mapOpt() as any);
  b = new THREE.WebGLArrayRenderTarget(512, 256, SEATS, mapOpt() as any);
  u = {
    tA: { value: this.a.texture },
    tB: { value: this.b.texture },
    uSun: { value: vec4s(SEATS) }, // 太陽方向、貼圖好了沒
    uAtL: { value: vec4s(SEATS) }, // 空氣顏色、岩漿
    uCiF: { value: vec4s(SEATS) }, // 城市燈火、裂紋
    uDd: { value: new Array(SEATS).fill(0) }, // 已經毀滅
    uSc: sunLight,
    tH: { value: null as any }, // 眼前伴星的巨行星：清楚的大張貼圖
    uHo: { value: new THREE.Vector4(-1, 1, 1, 0) }, // 坐在第幾個位子（-1 是沒有）、明暗、有沒有環
    uTime: U.uTime,
  };
  /** 大張貼圖現在畫的是誰 */
  big: { rt: RT; p: any } = { rt: mapRT(2048, 1024), p: null };
  seat = new THREE.InstancedBufferAttribute(new Float32Array(SEATS), 1);
  sun = new THREE.InstancedBufferAttribute(new Float32Array(SEATS * 3), 3);
  mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 64, 32).setAttribute('aSeat', this.seat),
    new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `attribute float aSeat;uniform vec4 uSun[12];varying vec2 vUv;varying vec3 vN,vV,vO;flat varying vec3 vS;flat varying int vK;void main(){vK=int(aSeat+.5);vUv=uv;vO=position;vN=normalize(mat3(instanceMatrix)*position);vS=normalize(uSun[vK].xyz*mat3(instanceMatrix));vec4 w=instanceMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: FAR_PLANET_FRAG,
    }),
    SEATS,
  );
  ring = new THREE.InstancedMesh(
    ring.geometry.clone().setAttribute('aSun', this.sun),
    ringMat({ uFade: { value: 1 }, uSunC: sunLight }, { FAR: 1 }),
    SEATS,
  );
  flat = new THREE.Matrix4().makeRotationX(-PI / 2);
  m = new THREE.Matrix4();
  constructor() {
    setStage(this.mesh, -1, true);
    setStage(this.ring, 1, true);
    this.ring.boundingSphere = new THREE.Sphere(); // 只用來決定和其他半透明的東西誰先畫
  }
  /** 這顆行星坐第 i 個位子。p.mesh 只記位置、大小與角度，本身不會畫 */
  sit(p: any, i: number) {
    p.seat = i;
    p.mesh = new THREE.Object3D();
    p.mesh.rotation.order = 'ZYX';
    const u = this.u;
    p.on = 0;
    u.uAtL.value[i].set(p.atm[0], p.atm[1], p.atm[2], p.lava);
    u.uCiF.value[i].set(...Sim.lampOf(p), 0);
    u.uDd.value[i] = 0;
  }
  bake(p: any) {
    bake(this.a, p, 0, 0, 1, p.seat);
    bake(this.b, p, 1, 0, 1, p.seat);
    p.on = 1;
  }
  /** 從伴星上看，巨行星佔滿半邊天，小貼圖會糊：另外畫一張大的，分幾幀做完 */
  *close(p: any) {
    if (this.big.p === p) return;
    this.big.p = null;
    for (let s = 0; s < 4; s++) {
      bake(this.big.rt, p, 0, s, 4);
      yield;
    }
    this.big.p = p;
  }
  /** 離開一顆星球時，把它現在的樣子記在位子上 */
  mark(p: any) {
    const s = p.st;
    this.u.uCiF.value[p.seat].w = s.dead ? 0 : Sim.cracked(s.integrity);
    this.u.uDd.value[p.seat] = s.dead ? 1 : 0;
  }
  /** 每幀：L 是看得到的行星，由遠到近（星環半透明，遠的要先畫） */
  put(L: any) {
    let n = 0;
    const H = this.big.p,
      h = this.u.uHo.value.setX(-1);
    if (H && H.star === univ.star && !H.st.dead) {
      const l = typeOf(H).look;
      h.set(H.seat, l.gain, l.gam, H.ring ? 1 : 0);
      this.u.tH.value = this.big.rt.texture;
    }
    L.forEach((p: any, i: number) => {
      const o = p.mesh,
        d = this.u.uSun.value[p.seat];
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
      this.seat.array[i] = p.seat;
      d.set(-p.pos.x, -p.pos.y, -p.pos.z, 0).normalize().setW(p.on);
      if (!p.ring || p.st.dead) return;
      if (!n) this.ring.boundingSphere!.center.copy(o.position);
      this.sun.set([d.x, d.y, d.z], n * 3);
      this.ring.setMatrixAt(n++, this.m.multiplyMatrices(o.matrix, this.flat));
    });
    this.mesh.count = L.length;
    this.ring.count = n;
    this.mesh.visible = L.length > 0;
    this.ring.visible = n > 0;
    for (const a of [this.mesh.instanceMatrix, this.seat, this.ring.instanceMatrix, this.sun]) a.needsUpdate = true;
  }
})();

/** 真正在遠方的東西：鏡頭離開星球很遠時（攝影無人機的拉遠運鏡），只留這些 */
export const cosmos: Obj3[] = [
  sky,
  stars.mesh,
  sunBall,
  sunGlow,
  sunBall2,
  sunGlow2,
  exo,
  flow,
  coils,
  far.mesh,
  far.ring,
];

/* 導航與躍遷 */
interface RigShape {
  mode: string;
  pos: V3;
  vel: V3;
  thr: number;
  hold: number;
  yaw: number;
  pit: number;
  roll: number;
  w: any;
  t: number;
  wf: number;
  speed: number;
  q0: Quat;
  q1: Quat;
  m: M4;
  dash?: any;
  cy?: any;
  nf?: any;
  ns?: any;
  os?: any;
  wx?: any;
  wy?: any;
  wr?: any;
  in?: InstanceType<typeof Sim.Docking> & { nice: boolean }; // 正在入軌
}
export const rig: RigShape = {
  mode: 'orbit',
  pos: new V3(),
  vel: new V3(),
  thr: 0,
  hold: 0,
  yaw: 0,
  pit: 0,
  roll: 0,
  w: null,
  t: 0,
  wf: 0,
  speed: 0,
  q0: new THREE.Quaternion(),
  q1: new THREE.Quaternion(),
  m: new THREE.Matrix4(),
};
const qLook = (q: any, dir: any) => q.setFromRotationMatrix(rig.m.lookAt(new V3(), dir, camera.up));
const NONE = new THREE.Quaternion();
const _lt = new V3(),
  _mt = new THREE.Matrix4();
// 這個恆星系有哪些恆星：位置 p、半徑 R、顏色 c、照明強度 w。雙星每幀沿軌道移動
function sunsOf(s: any, t: number, o?: any) {
  const S = info(s),
    D = S.two;
  if (!D) return o && o.id === s.id ? o : Object.assign([{ p: new V3(), R: S.R, c: S.col, w: 1 }], { id: s.id });
  if (!o || o.id !== s.id)
    o = Object.assign(
      [0, 1].map(i => ({ p: new V3(), R: i ? D.rb : D.ra, c: i ? D.col : S.col, w: 0 })),
      { id: s.id },
    );
  const lum = (R: number, T: number) => R * R * Math.pow(T / 5800, 2.4);
  o[0].w = lum(D.ra, S.T);
  o[1].w = lum(D.rb, D.T);
  const a = D.w + (TAU * t) / D.P,
    e = _lt.set(1, 0, 0).cross(D.n).normalize(),
    x = o[0].p.copy(e).applyAxisAngle(D.n, a);
  o[1].p.copy(x).multiplyScalar(D.sep * D.ma);
  x.multiplyScalar(-D.sep * (1 - D.ma));
  return o;
}
export const comp = (d: number) => (d < 100 ? d : 200 - 1e4 / d); // 距離壓縮：單調遞增、上限 200，遮擋順序不變
interface UnivShape {
  star: any;
  planets: any[];
  suns: any;
  focus: any;
  near: any;
  target: any;
  /** 目的地是玩家自己選的；到了就作廢 */
  picked: boolean;
  t: number;
  job: any;
  low: any[];
  gal: V3;
  scan: number;
  nearStars: any[];
  /** 天上看得到的星雲，看起來最大的在前面 */
  clouds: ReturnType<typeof Sim.nebulaeNear>;
  /** 人在哪一座星雲裡；還沒算過是 undefined */
  fog: Sim.Nebula | null | undefined;
  want: any;
  galOf(): V3;
  enter(s: any): void;
  load(p: any): Generator<any, void, unknown>;
  paint(p: any, L: RT[]): Generator<any, void, unknown>;
  wash(p: any): Generator<any, void, unknown>;
  relief(): void;
  census(p: any): Generator<any, void, unknown>;
  small(p: any): Generator<any, void, unknown>;
  hang: number;
  rush: boolean;
  hp: any;
  wait(p: any, ks: any, now: any): boolean;
  step(now?: any): void;
  regen(): void;
  finish(p: any): void;
  tidy: { p: any; im: Sim.Shot; s: number } | null;
  settle(all?: boolean): void;
  setFocus(p: any): void;
  dropFocus(): void;
  best(s: any): any;
  distTo(t: any): any;
  aim(t: any): void;
  jump(t?: any): boolean;
  warp(fd: any): void;
  dock(nice?: any): void;
  toggle(): void;
  /** 站在伴星旁，往 dir 看 t 時，被巨行星擋住了沒 */
  veiled(t: any, dir: V3): boolean;
  /** 腳下這顆（14 個半徑以內），附近有別的天體更近也算它 */
  held(): { p: any; d: number } | null;
  update(dt: any, rd: any): void;
  place(): void;
  fly?: any;
  undock(): void;
}
export const univ: UnivShape = {
  star: HOME,
  planets: [],
  suns: [{ p: new V3(), R: 109, c: [1, 0.9, 0.74], w: 1 }],
  focus: null,
  near: null,
  target: null,
  picked: false,
  t: 0,
  job: null,
  low: [],
  gal: new V3(),
  scan: 0,
  nearStars: [],
  clouds: [],
  fog: undefined,
  want: null,
  galOf() {
    return new V3()
      .copy(rig.pos)
      .applyMatrix3(W2G)
      .multiplyScalar(1 / LY)
      .add(new V3(this.star.x, this.star.y, this.star.z));
  },
  enter(s) {
    if (this.job && !this.job.big) this.job = null;
    systemOf(this.star); // 剛離開的算「最近用過」
    s = this.star = oneStar(s);
    this.planets = systemOf(s);
    this.suns = sunsOf(s, this.t);
    belt.enter(s);
    comet.enter(s, this.planets);
    models.arrive(s.id);
    assets.stay(s.id);
    this.low = [...this.planets];
    const c = info(s).col;
    sunLight.value.set(...(c.map(v => lerp(v, 1, 0.45)) as [number, number, number]));
    sunU.uC.value.set(...(c as [number, number, number]));
    this.planets.forEach((p, i) => {
      kepler(p, this.t);
      p.prev.copy(p.pos);
      far.sit(p, i);
    });
    stars.dirty();
    hud.system();
    const fog = Sim.nebulaAt(s);
    if (fog && this.fog !== undefined && fog !== this.fog)
      emit('nebula.enter', { name: fog.name, kind: fog.kind.name });
    this.fog = fog;
  },
  // 分時載入：地表烘焙 12 步、CPU 查表 16 步、清傷痕 8 步，每幀一步，避免躍遷途中卡頓
  *load(p) {
    wear.ask(p);
    while (this.focus && this.focus !== p) yield;
    moon.ahead(p);
    baked = null;
    // 沖刷還沒算好就等，但要留時間給後面的步驟；來不及就先畫原本的地形，算好了再由 wash 換上
    for (let i = 0; i < 300 && !wear.of(p) && wear.due(p) && !scars.rush; i++) {
      const w = rig.mode === 'warp' && rig.w;
      if (w && w.t > w.T - (GFX.map > 2048 ? 3.4 : 2.5)) break;
      yield;
    }
    yield* this.paint(p, land.on);
    yield* this.census(p);
    if (p.host) yield* far.close(p.host);
    yield* scars.wipe(8);
    if (p.st.snap) {
      const im = p.st.snap.z ? unpackScar(p.st.snap.z) : p.st.snap;
      for (let s = 0; s < 8; s++) {
        yield;
        scars.restore(im, s, 8);
      }
    }
    baked = p;
  },
  // 分幾條畫，每條的像素數固定，貼圖大就多畫幾幀
  *paint(p, L) {
    const er = wear.of(p),
      n = GFX.real ? 32 : GFX.map / 512;
    washed = er ? p : null;
    if (er) yield* wear.send(er);
    for (let k = 0; k < 3; k++) {
      const c = n * (er ? [2, 1, 4][k] : 1); // 坡度要把高度算三次，切細一點，每一幀的工作量才和以前差不多
      for (let s = 0; s < c; s++) {
        bake(L[k], p, k, s, c, 0, er);
        yield;
      }
    }
  },
  // 人已經到了，沖刷才算好：畫在備用的一組，畫完一次換上
  *wash(p) {
    yield* this.paint(p, land.spare());
    if (baked === p) {
      land.flip();
      this.relief();
    }
    land.trim();
  },
  relief() {
    U.uWear.value = washed ? RELIEF : 0;
  },
  // 人口分布：從顯示卡讀回來，再換算成每一格住多少人
  *census(p) {
    let sum = 0,
      left = 190; // 十六條一共最多等幾幀，再久就會拖到抵達
    scars.torn = false;
    for (let s = 0; s < 16; s++) {
      const r = scars.ask(p, s, 16);
      for (let i = 0; i < 40 && left > 0 && !r.ok && !scars.rush; i++, left--) yield; // 通常一兩幀就好；真的沒回音才當場讀，那會停下來等顯示卡做完手上所有的事
      sum += scars.take(r);
      yield;
    }
    scars.popK = p.pop / sum;
  },
  *small(p) {
    far.bake(p);
    hud.thumb(p);
    yield;
  },
  // 烘焙用的著色器還在背景編譯時先等著，畫面才不會停住；同一顆等超過 4 秒就直接做。now：馬上要，不等。
  // 用遊戲的幀時間算，不用時鐘：測試會連續呼叫 advance()，時鐘幾乎不動
  hang: 0,
  hp: null,
  wait(p, ks, now) {
    if (this.hp !== p) {
      this.hp = p;
      this.hang = 0;
    }
    if (!now && !gpu.baked(p, ks) && this.hang < 4) return true;
    this.hp = null;
    return false;
  },
  rush: false,
  step(now) {
    scars.rush = !!now; // 馬上要：不等顯示卡慢慢送回來
    if (this.tidy) return this.settle(!!now);
    // 城市在星球載完之後才蓋，不拖慢抵達；蓋到一半又要去別顆，就先放下
    if (this.job?.town && this.want && baked !== this.want) this.job = null;
    if (!this.job) {
      if (this.want && baked !== this.want && !(this.focus && this.focus !== this.want)) {
        if (this.wait(this.want, [0, 1, 2, 3], now)) return;
        this.job = this.load(this.want);
        this.job.big = true;
      } else if (baked && city.due(baked)) {
        this.job = city.build(baked);
        this.job.town = true;
      } else if (this.low.length) {
        const i = Math.max(0, this.low.indexOf(this.want));
        if (this.wait(this.low[i], [0, 1], now)) return;
        const p = this.low.splice(i, 1)[0];
        if (p.star === this.star) this.job = this.small(p);
      } else if (this.focus && baked === this.focus && washed !== baked && wear.of(baked)) this.job = this.wash(baked);
      else wear.ask(this.want !== baked ? this.want : this.target);
    }
    if (this.job && this.job.next().done) this.job = null;
  },
  // 顯示卡中斷後，畫在顯示卡裡的貼圖全沒了：眼前的星球立刻重烤，沒載完的重新載入，遠方行星與天空排隊補上。傷痕在記憶體裡，不受影響
  regen() {
    this.job = null;
    detail.bake();
    air.k = '';
    this.low = [...this.planets];
    far.big.p = null;
    const B: any = baked;
    if (B?.host) for (const _ of far.close(B.host));
    if (baked) for (let k = 0; k < 3; k++) bake(land.on[k], baked, k, 0, 1, 0, washed ? wear.of(baked) : null);
    // 讀人口分布時顯示卡剛好不在，讀到的是空的，要重讀
    if (baked && scars.torn) {
      scars.rush = true;
      for (const _ of this.census(baked));
      city.p = null;
    }
    heaven.bake();
    skyJob.row = -1;
    skyJob.at.set(1e9, 0, 0);
    skyJob.update(this.gal, 0, true);
  },
  finish(p) {
    this.want = p;
    let n = 0;
    while (baked !== p && n++ < 400) this.step(true);
  },
  setFocus(p) {
    this.settle();
    this.focus = p;
    if (this.target === p) this.picked = false;
    store.s.been[p.star.id] = 1;
    game.planet = p;
    reach();
    surf.load(p.st);
    parts.n = 0;
    rocks.clear();
    const g = game,
      s = p.st;
    U.uAtm.value.set(...(p.atm as [number, number, number]));
    {
      const { look: L, surf, surface, near = surface } = typeOf(p);
      U.uAir.value = L.air;
      U.uLook.value.set(L.gain, L.gam, L.det * GFX.detail, near);
      U.uDet.value = surf.bump;
      detail.pick(surf.tex);
    }
    this.relief();
    U.uCity.value.set(...Sim.lampOf(p));
    U.uLava.value = p.lava;
    U.uCloud.value = p.cloud;
    U.uIce.value = typeOf(p).surf.ice;
    U.uThru.value = typeOf(p).surf.thru || 0;
    U.uHeal.value = 2;
    U.uCrit.value = 0;
    ring.visible = p.ring;
    ringU.uFade.value = 1;
    ring.scale.setScalar(1);
    world.rotation.z = p.tilt;
    world.visible = true;
    g.total = p.pop;
    g.integrity = s.integrity;
    g.alive = g.shown = s.alive;
    g.slow = 1;
    U.uFrac.value = Sim.cracked(g.integrity);
    if (s.dead) {
      crack();
      whole(false);
      ruin.settle();
      ruinT.value = ruin.gone;
      ember.quaternion.copy(camera.quaternion);
      ring.visible = false;
      hud.end(rig.mode === 'orbit');
    } else {
      whole(true);
      g.mode = 'play';
    }
    hud.planet();
  },
  dropFocus() {
    const p = this.focus,
      g = game;
    if (!p) return;
    scars.drain();
    p.st.dead = g.mode === 'dead' || g.mode === 'critical';
    p.st.integrity = g.integrity;
    p.st.alive = g.alive;
    if (p.st.dead) p.st.snap = null;
    else if (scars.stamps) this.tidy = { p, im: (p.st.snap = scars.snapshot(undefined, 0, 8)), s: 1 };
    far.mark(p);
    g.mode = 'void';
    g.slow = 1;
    for (let i = entities.length - 1; i >= 0; i--) if (entities[i](0, 0) === false) entities.splice(i, 1);
    missiles.list.length = 0;
    rocks.clear();
    parts.n = 0;
    whole(true);
    phys.solid = false;
    U.uCrit.value = 0;
    body.scale.setScalar(1);
    ruin.bell.stop();
    world.visible = false;
    ring.visible = false;
    ember.visible = novaRing.visible = false;
    this.focus = null;
    hud.end(false);
    hud.planet();
    if (!this.tidy) store.later(p);
  },
  // 剛離開的星球，傷痕快照分 8 幀拍完再存檔。有人馬上要用（存檔、又飛回來）就先 settle() 一次拍完
  tidy: null,
  settle(all = true) {
    const T = this.tidy;
    if (!T) return;
    do scars.snapshot(T.im, T.s++, 8);
    while (all && T.s < 8);
    if (T.s < 8) return;
    this.tidy = null;
    store.later(T.p);
  },
  best(s) {
    const y = systemOf(s);
    // 已經毀滅的排最後；全毀滅時還是回傳一顆，玩家自己要去看殘骸也行
    return y.reduce((a: any, b: any) => (b.pop * +!course.gone(b) > a.pop * +!course.gone(a) ? b : a));
  },
  distTo(t) {
    if (!t) return 0;
    if (t.pos)
      return t.star === this.star
        ? t.pos.distanceTo(rig.pos)
        : Math.hypot(t.star.x - this.gal.x, t.star.y - this.gal.y, t.star.z - this.gal.z) * LY;
    return Math.hypot(t.x - this.gal.x, t.y - this.gal.y, t.z - this.gal.z) * LY;
  },
  aim(t) {
    this.target = t && !t.pos && !t.belt ? oneStar(t) : t;
    this.picked = !!t;
    hud.nav(true);
  },
  /* 躍遷：路線、時間與閃避天體在 src/sim/voyage.ts */
  jump(this: UnivShape, t = this.target) {
    if (t?.belt) {
      if (rig.mode === 'orbit') this.undock();
      this.aim(t);
      emit('belt.near', { name: t.name });
      return false;
    }
    if (!t || !['play', 'dead', 'void'].includes(game.mode) || rig.mode === 'warp') return false;
    const p = t.pos ? t : this.best(t);
    if (!game.time) hud.time(hud.lastT);
    if (p === this.focus) {
      if (rig.mode === 'flight') this.dock();
      return false;
    }
    kepler(p, this.t);
    const o0 = rig.pos.clone().sub(p.pos);
    if (p.star !== this.star)
      o0.add(
        new V3(this.star.x - p.star.x, this.star.y - p.star.y, this.star.z - p.star.z)
          .applyMatrix3(G2W)
          .multiplyScalar(LY),
      );
    const w = new Sim.Warp({
      from: o0,
      end: niceDir(p),
      fit: fit(p) * camwork.gap(),
      r0: this.focus?.R || 1,
      r1: p.R,
      rate: TUNE.warp as any,
    });
    const O = new V3();
    if (this.focus) w.avoid(this.focus.pos, this.focus.R * 2.1, rig.pos, true);
    // 巨行星與伴星之間：別從巨行星身上穿過去
    if (this.focus?.host) w.avoid(this.focus.host.pos, this.focus.host.R * 1.25, rig.pos, true);
    if (p.host) w.avoid(p.host.pos, p.host.R * 1.25, p.pos.clone().add(w.o1), false);
    w.avoid(O, info(this.star).R * 3, rig.pos, true);
    w.avoid(O, info(p.star).R * 3, p.pos.clone().add(w.o1), false);
    rig.w = Object.assign(w, {
      p,
      f: this.focus,
      p0: this.focus ? rig.pos.clone().sub(this.focus.pos) : rig.pos.clone(),
    });
    rig.mode = 'warp';
    rig.t = 0;
    rig.q0.copy(camera.quaternion);
    orbit.enabled = false;
    input.down = false;
    this.want = p;
    wear.ask(p);
    gpu.baked(p, [0, 1, 2, 3]); // 目的地的著色器趁飛行途中先編
    this.target = p;
    this.picked = false;
    ship.kick(1);
    emit('warp.start', { to: p, ly: w.D / LY });
    hud.end(false);
    hud.planet();
    return true;
  },
  warp(fd) {
    const w = rig.w,
      W = rig,
      first = !w.t,
      from = () => (w.f ? w.p0.clone().add(w.f.pos) : w.p0);
    W.t += fd;
    const st = w.step(fd);
    if (st === 'turn') {
      W.pos.copy(from());
      camera.quaternion.slerpQuaternions(W.q0, qLook(W.q1, w.dir), w.turn);
      W.speed = 0;
      return;
    }
    if (first) {
      fx.punch(0.4, 0, 0.18, [0.6, 1, 0.95]);
      ship.kick(1);
    }
    // 巨行星與伴星離得太近，不會自己放掉；早點放，貼圖才來得及在途中準備好
    if (w.t > w.T * 0.25 && this.focus && this.focus !== w.p && Sim.kin(this.focus, w.p)) this.dropFocus();
    W.speed = w.speed;
    if (st === 'go') {
      W.pos.copy(w.at(from()));
      camera.quaternion.slerp(flight.peek(qLook(W.q1, w.dir)), 1 - Math.exp(-fd * 6));
      return;
    }
    if (w.p.star !== this.star) {
      // 過了中點，換到目的地的恆星系
      if (this.focus) this.dropFocus();
      this.enter(w.p.star);
    }
    W.pos.copy(w.at(w.p.pos));
    camera.quaternion.slerp(
      flight.peek(camwork.approach(qLook(W.q1, w.p.pos.clone().sub(W.pos)), w.p.R, w.p.pos.distanceTo(W.pos))),
      1 - Math.exp(-fd * (w.x < w.p.R * 30 ? 7 : 4)),
    );
    if (st !== 'end') return;
    if (baked !== w.p) this.finish(w.p);
    if (this.focus !== w.p) {
      this.dropFocus();
      this.setFocus(w.p);
    }
    W.w = null;
    W.vel.set(0, 0, 0);
    this.dock(true);
    flight.whip();
    emit('warp.end', { at: w.p });
  },
  dock(nice?) {
    const F = this.focus,
      a = rig.pos.clone().sub(F.pos).divideScalar(F.R),
      n = a.clone().normalize(),
      d = nice ? niceDir(F) : n.clone();
    if (!nice && Math.abs(d.y) > 0.9) d.setY(0.8 * Math.sign(d.y)).normalize();
    if (!moon.staged) moon.stage(d);
    rig.in = Object.assign(new Sim.Docking(a, d, fit(F) * (nice ? camwork.gap() : 1)), { nice: !!nice });
    rig.mode = 'dock';
    rig.t = 0;
    rig.vel.set(0, 0, 0);
    rig.q0.copy(camera.quaternion);
    if (nice) rig.q0.premultiply(qLook(rig.q1, a.clone().negate()).invert());
    orbit.enabled = false;
  },
  veiled(t, dir) {
    const h = this.focus?.host;
    if (!h || t === h || h.st.dead) return false;
    const l = h.pos.clone().sub(rig.pos),
      k = l.dot(dir);
    return k > 0 && l.lengthSq() - k * k < h.R * h.R && k < this.distTo(t);
  },
  held() {
    const p = this.focus,
      d = p ? p.pos.distanceTo(rig.pos) - p.R : 0;
    return p && d < 14 * p.R ? { p, d } : null;
  },
  toggle() {
    if (!game.time) hud.time(hud.lastT);
    if (rig.mode === 'orbit') this.undock();
    else if (rig.mode === 'flight') {
      const n = this.held() || this.near;
      if (!n) return;
      if (this.focus === n.p && n.d < 14 * n.p.R) this.dock();
      else this.jump(n.p);
    }
    hud.nav(true);
  },
  // 離開軌道，開始自由飛行（怎麼飛在 flight.ts）
  undock() {
    rig.mode = 'flight';
    orbit.enabled = false;
    flight.begin();
    hud.end(false);
    hud.nav(true);
  },
  update(dt, rd) {
    const fd = game.time ? rd : 0,
      R = rig;
    this.t += dt;
    flight.tick(fd);
    for (const p of this.planets) {
      p.prev.copy(p.pos);
      kepler(p, this.t);
      p.rot = typeOf(p).lock ? Sim.faceSun(p.pos.x, p.pos.z) : p.rot + dt * p.spin;
    }
    this.suns = sunsOf(this.star, this.t, this.suns);
    belt.drift(dt);
    comet.drift();
    if (R.mode === 'orbit') {
      const k = input.keys,
        o = camera.position,
        a = ((k.a || k.arrowleft ? 1 : 0) - (k.d || k.arrowright ? 1 : 0)) * fd * 0.9 * lance.slow,
        z = (k.w ? 1 : 0) - (k.s ? 1 : 0);
      if (a) o.applyAxisAngle(camera.up, -a);
      if (z) o.setLength(clamp(o.length() * Math.exp(-z * fd * 0.8), orbit.minDistance, orbit.maxDistance));
      stick.orbit(o, fd);
      camwork.orbit(o, fd);
      orbit.update();
      R.pos.copy(this.focus.pos).addScaledVector(o, this.focus.R);
      R.speed = 0;
      R.thr = 0;
    } else if (R.mode === 'warp') this.warp(fd);
    else if (R.mode === 'flight') flight.step(fd);
    else {
      const F = this.focus,
        o = new V3().copy(R.in!.step(fd)),
        x = R.in!.x;
      R.t += fd;
      R.pos.copy(F.pos).addScaledVector(o, F.R);
      qLook(R.q1, o.clone().negate());
      // 躍遷抵達：一邊繞一邊轉時，盯住星球不放，只有當初偏開的角度慢慢收掉；否則繞得遠時星球會跑出畫面
      if (R.in!.nice) camera.quaternion.slerpQuaternions(R.q0, NONE, x).premultiply(R.q1);
      else camera.quaternion.slerpQuaternions(R.q0, R.q1, x);
      if (flight.whipK && !CALM)
        camera.quaternion.multiply(
          R.q1.setFromAxisAngle(new V3(0, 0, 1), -flight.whipS * 0.24 * Math.sin(x * PI) * (1 - x)),
        );
      if (x >= 1) flight.whipK = 0;
      R.speed = 0;
      R.thr = 0;
      if (x >= 1) {
        R.mode = 'orbit';
        orbit.enabled = true;
        camera.position.copy(o);
        camwork.settle(R.in!.nice);
        if (game.mode === 'dead') hud.end(true);
        hud.nav(true);
      }
    }
    // 最近天體、焦點切換、恆星系切換
    let n = null;
    for (const p of this.planets) {
      const d = p.pos.distanceTo(R.pos) - p.R;
      if (!n || d < n.d) n = { p, d };
    }
    this.near = n;
    const F = this.focus;
    if (F && F.pos.distanceTo(R.pos) > 70 * F.R && ['play', 'dead'].includes(game.mode)) this.dropFocus();
    // 在巨行星與伴星之間飛：離哪一顆比較近（大小也算進去）就換成那一顆
    if (R.mode === 'flight' && ['play', 'dead'].includes(game.mode) && F && n && Sim.kin(F, n.p)) {
      const d = F.pos.distanceTo(R.pos) - F.R;
      // 直飛的目標就是它：馬上換，才來得及在路上準備
      if (flight.goal ? flight.goal === n.p : n.d / Math.sqrt(n.p.R) < (0.8 * d) / Math.sqrt(F.R)) this.dropFocus();
    }
    // 直飛巨行星（或伴星）的路上會先靠近它的家人：只準備真正要去的那顆
    const T = R.mode === 'warp' ? R.w.p : flight.goal,
      c = R.mode === 'warp' || (T?.pos && n && T.star === this.star && !T.belt && Sim.kin(T, n.p)) ? T : n?.p,
      cd = c?.star === this.star ? c.pos.distanceTo(R.pos) / c.R - 1 : 1e9;
    if (!this.focus && cd < 900 && R.mode === 'flight') this.want = c;
    if (!this.focus && cd < 58 && baked === c) this.setFocus(c);
    this.hang += rd;
    this.step();
    const f = this.focus;
    if (f) camera.position.copy(R.pos).sub(f.pos).divideScalar(f.R);
    else camera.position.set(0, 0, 0);
    const g = this.galOf();
    if ((this.scan -= rd) < 0) {
      this.scan = 0.4;
      this.nearStars = stars.near(g, 7);
      this.clouds = Sim.nebulaeNear(g);
      // 正要飛去的恆星一進到三光年內就接上，不等它變成最近的（最亮的那幾層不在 near 的名單裡）
      const o = R.mode === 'flight' && !flight.away() ? flight.goal : null,
        to = o && !o.belt && (o.pos ? o.star : o),
        c = to && to.id !== this.star.id ? { s: to, d: this.distTo(to) / LY } : this.nearStars[0],
        ds = R.pos.length() / LY;
      if (R.mode === 'flight' && !f && c && !flight.away() && c.d < ds * 0.8 && ds > 0.05) {
        const o = new V3(g.x - c.s.x, g.y - c.s.y, g.z - c.s.z).applyMatrix3(G2W).multiplyScalar(LY);
        this.enter(c.s);
        R.pos.copy(o);
      }
    }
    this.gal.copy(g);
    const vd = new V3();
    if (R.mode === 'warp' && R.speed) vd.copy(R.w.dir).multiplyScalar(R.speed);
    else if (R.mode === 'flight') vd.copy(R.vel);
    const sp = vd.length();
    R.wf += (sstep(3.1, 8.6, Math.log10(sp + 1)) - R.wf) * (1 - Math.exp(-rd * 5));
    flight.feel(rd);
    const fov =
      FOV +
      (CALM ? 10 : 34) * R.wf +
      flight.fov +
      flight.shove +
      (R.mode === 'orbit' || R.mode === 'dock' ? 0 : cockpit.k * 12);
    if (Math.abs(fov - camera.fov) > 0.02) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (sp > 1e-6) viewU.uV.value.copy(vd).divideScalar(sp);
    viewU.uB.value = R.wf * 0.62;
    const s = viewU.uRes.value.set(post.rt.width, post.rt.height);
    viewU.uPx.value = Math.max(1, s.y / 850);
    stars.update(
      g,
      vd
        .clone()
        .applyMatrix3(W2G)
        .multiplyScalar(1 / LY),
    );
    dust.update(vd, fd);
    tracks.tick(rd);
    skyJob.update(g, rd);
    camera.updateMatrixWorld(true);
    if (R.wf > 0.02) fx.shake = Math.max(fx.shake, R.wf * 0.16);
    this.place();
    ship.update(
      rd,
      f ? camera.position.length() - 1 : null,
      R.mode === 'warp'
        ? R.w && R.w.t < R.w.ta && R.t > 0.85
          ? 1
          : 0.35
        : R.mode === 'orbit'
          ? 0.12 + flight.mv.length() * (0.6 + 0.4 * flight.run)
          : Math.max(Math.abs(R.thr) * (flight.boost() ? 1 : 0.7), flight.mv.length() * (0.7 + 0.4 * flight.run)),
      R.roll * 0.12,
    );
    const su = ship.u;
    su.uSunC.value.copy(sunLight.value);
    if (f && game.mode !== 'dead') {
      const cd = camera.position.length();
      su.uFd.value.copy(camera.position).divideScalar(-cd);
      const G = typeOf(f).ground,
        k = 1 / Math.max(1, (cd - 0.6) * (cd - 0.6) * 1.4),
        dy = Math.max(0.04, 0.5 - 0.5 * su.uFd.value.dot(SUN)),
        S = su.uSunC.value,
        a = typeOf(f).look.air * 0.42;
      su.uFill.value
        .set(
          (f.atm[0] * a + G[0] * 1.5) * S.x * dy + G[3] * 1.3,
          (f.atm[1] * a + G[1] * 1.5) * S.y * dy + G[4] * 1.3,
          (f.atm[2] * a + G[2] * 1.5) * S.z * dy + G[5] * 1.3,
        )
        .multiplyScalar(k);
      ship.ember(cd, rd);
    } else {
      su.uFill.value.set(0.02, 0.03, 0.04);
      su.uEmb.value.set(0, 0, 0);
      ship.hotK = 0;
    }
    belt.update(dt);
    drift.update(rd, dt);
    lane.update(rd);
    if (lane.a > 0.01 && !f) {
      su.uFd.value.set(0, 1, -0.3).applyQuaternion(camera.quaternion).normalize();
      su.uFill.value.set(0.55, 0.62, 0.62).multiplyScalar(lane.a);
    }
  },
  place() {
    const f = this.focus,
      un = f ? f.R : 1,
      o = new V3(),
      cam = camera.position,
      px = (2 * Math.tan((camera.fov * PI) / 360)) / innerHeight;
    const put = (m: any, pos: any, R: number, min: number) => {
      o.copy(pos).sub(rig.pos);
      const d = o.length(),
        D = comp(d / un),
        r = Math.max((R / d) * D, min * px * D);
      m.position.copy(cam).addScaledVector(o, D / d);
      m.scale.setScalar(r);
      return d;
    };
    const S = info(this.star),
      K = S.kind,
      k0 = KIND_K[K!] || 0,
      nk = K === 'pulsar' || K === 'hole',
      G2 = this.suns,
      ref = f ? f.pos : rig.pos;
    sunT.value = this.t;
    let d = 0,
      D = 0;
    // 主光：每顆恆星依亮度與距離加權；母星系只有一顆，結果和以前完全一樣
    SUN.set(0, 0, 0);
    const L = _lt.set(0, 0, 0);
    let W = 0;
    for (const g of G2) {
      const v = o.copy(g.p).sub(ref),
        l = v.length() || 1,
        w = g.w / (l * l);
      SUN.addScaledVector(v, w / l);
      L.x += lerp(g.c[0], 1, 0.45) * w;
      L.y += lerp(g.c[1], 1, 0.45) * w;
      L.z += lerp(g.c[2], 1, 0.45) * w;
      W += w;
    }
    SUN.normalize();
    sunLight.value.copy(L).divideScalar(W);
    // 磁星：11 秒一輪，磁力線越擰越緊，最後斷開閃一次
    const cy = 11,
      ag = this.t % cy,
      mg = K === 'magnetar';
    sunF.value = mg ? Math.exp(-ag * 1.5) * sstep(0, 0.05, ag) * (CALM ? 0.35 : 1) : 0;
    starU.uTw.value = mg
      ? ag < 0.6
        ? lerp(2.9, 0.35, sstep(0, 0.6, ag))
        : lerp(0.35, 2.9, Math.pow((ag - 0.6) / (cy - 0.6), 1.4))
      : 0;
    if (mg) sunLight.value.multiplyScalar(1 + sunF.value * 0.9);
    exoU.uX.value.set(S.sh || 0, ag, sunF.value, 0);
    G2.forEach((g: any, i: any) => {
      const ball = i ? sunBall2 : sunBall,
        glow = i ? sunGlow2 : sunGlow,
        u = i ? sunU2 : sunU,
        di = put(ball, g.p, g.R, 0.5),
        Di = ball.position.distanceTo(cam);
      if (!i) {
        d = di;
        D = Di;
      }
      glow.position.copy(ball.position);
      const an = Math.asin(Math.min(0.99, g.R / di)),
        sz = Math.max(
          an * (k0 === 1 ? 3.2 : 4.6),
          (0.2 * (K === 'binary' ? 0.72 : 1)) / (1 + Math.pow(di / (900 * AU), 0.7)),
          px * 7,
        );
      u.uC.value.set(...(g.c as [number, number, number]));
      u.uK.value = k0;
      u.uSz.value = Di * Math.tan(Math.min(sz, 1.35));
      u.uCo.value = an > 0.012 ? Math.min(0.98, Math.tan(an) / Math.tan(Math.min(sz, 1.35))) : Math.max(an / sz, 0.045);
      u.uI.value =
        clamp(0.35 + 1 / (1 + di / (3000 * AU)), 0.3, 1) *
        (an > 0.3 && k0 !== 1 ? 0.45 : 1) *
        (K === 'pulsar'
          ? lerp(1, 0.16, sstep(0.012, 0.09, an))
          : k0 > 1
            ? lerp(1, k0 > 2 ? 0.22 : 0.13, sstep(0.012, 0.09, an))
            : 1);
      ball.visible = an > 0.0012 && K !== 'hole';
      glow.visible = true;
      u.uNr.value = nk ? 0 : sstep(0.012, 0.03, an);
    });
    sunBall2.visible = sunBall2.visible && G2.length > 1;
    sunGlow2.visible = G2.length > 1;
    starU.uEye.value.copy(rig.pos);
    starU.uUn.value = un;
    {
      const two = S.two;
      flow.visible = !!two && d < S.R * 160;
      if (flow.visible) {
        const [a, b] = two!.rb > two!.ra ? [G2[1], G2[0]] : G2,
          u = flow.material.uniforms;
        u.uP.value.copy(a.p);
        u.uQ.value.copy(b.p);
        u.uRp.value = a.R;
        u.uRq.value = b.R;
        u.uCp.value.set(...a.c);
        u.uCq.value.set(...b.c);
        u.uN.value.copy(two!.n);
        starU.uA.value = sstep(S.R * 160, S.R * 70, d);
      }
    }
    coils.visible = mg && d < S.R * 700;
    if (coils.visible) {
      const u = coils.material.uniforms;
      u.uR.value = S.R;
      u.uPxv.value = px;
      starU.uA.value = sstep(S.R * 700, S.R * 260, d);
      u.uB1.value.setFromMatrix4(rig.m.makeRotationY(this.t * 0.33).multiply(_mt.makeRotationZ(0.42)));
    }
    if (mg)
      sunBall.quaternion.setFromRotationMatrix(rig.m.makeRotationY(this.t * 0.33).multiply(_mt.makeRotationZ(0.42)));
    else sunBall.quaternion.identity();
    const X = EXO[K!],
      ea = X ? Math.asin(Math.min(0.97, (S.R * Math.max(X.r, (S.sh || 0) * 1.02)) / d)) : 0;
    exo.visible = !!X && ea > 0.004;
    if (K === 'hole' && ea > 0.02) sunGlow.visible = false;
    if (exo.visible) {
      if (K === 'hole') bendMaps();
      exo.material = X.m;
      exo.position.copy(sunBall.position);
      exo.quaternion.identity();
      exoU.uO.value.copy(rig.pos).divideScalar(S.R);
      exoU.uSz.value = D * Math.tan(Math.min(1.36, ea * 1.03)) * 1.25;
    }
    belt.place(cam, un, o);
    comet.place(cam, un);
    const seen: any[] = [];
    for (const p of this.planets) {
      if (p === f) continue;
      p.far = put(p.mesh, p.pos, p.R * (p.st.dead ? 0.45 : 1), 0.9);
      p.mesh.rotation.set(0, p.rot, p.tilt, 'ZYX');
      if (p.far <= 2000 * AU) seen.push(p);
    }
    far.put(seen.sort((a, b) => b.far - a.far));
    tracks.place();
  },
};
// 進場視角：太陽在右前方，明暗交界線落在畫面偏左
export function niceDir(p: any) {
  const s = p.pos.clone().normalize().negate();
  if (p.host) {
    const v = Sim.vista(p.host.pos.clone().sub(p.pos).normalize(), s, TALL.matches);
    if (v) return new V3().copy(v);
  }
  s.y = 0;
  return s
    .normalize()
    .applyAxisAngle(new V3(0, 1, 0), info(p.star).kind && !TALL.matches ? -2.68 : -1.29) // 特殊恆星：寬螢幕背光停靠，恆星與星球同框；直向放不下恆星，改看亮面
    .setY(0.17)
    .normalize();
}
export let baked = null;
// 眼前這張地表是照誰的沖刷結果畫的；沒有就是 null
export let washed: any = null;
const RELIEF = 0.7; // 坡度在光影裡放大多少
