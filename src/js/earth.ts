/* ───────────── 地面的地形與景物 ─────────────
   太空看到的星球 → 腳下的地，全部在顯示卡上一層一層算：
   1. field（降落時一次）：把星球貼圖攤平成 82 公里見方的底圖，海岸、山、城市、彈坑都和太空看到的同一個位置。
   2. height（邊走邊補）：機甲周圍 16 公里的細高度圖，往底圖上刻溝壑。格子編號除以 1024 的餘數就是它在貼圖裡的位置，
      走動時只畫新露出來的那幾排，不必搬動，也沒有邊界。
   3. shade：坡度、山影、谷底多暗。
   4. grain：近處可重複的凹凸。
   腳要踩得準，所以把腳下一小塊讀回來給 sim/ground.ts 的 Footing，算法和著色器同一條。
   畫的時候整片地只有一次繪圖；房子、高塔、樹、石頭各一次，長在哪由編號決定，不必存。 */
import * as THREE from './three';
import * as Sim from '../sim/ground'; // 直接拿，不走 index：這一塊用到才下載
import { GFX, QUALITY, V3 } from './core';
import { FSQ_V } from './glsl';
import { blit, pass, renderer } from './render';
import { U } from './planet';
import { skyU } from './universe';
import { ship } from './ship';
import { BONES } from './bones';
import { HOUSE, TOWER } from '../data/ground';
import type { Soil } from '../data/ground';
import LIB from '../shaders/lib-ground.glsl';
import FIELD from '../shaders/ground-field.frag';
import GRAIN from '../shaders/ground-grain.frag';
import HEIGHT from '../shaders/ground-height.frag';
import SHADE from '../shaders/ground-shade.frag';
import LAND_V from '../shaders/ground.vert';
import LAND_F from '../shaders/ground.frag';
import SKY from '../shaders/ground-sky.frag';
import PROP_V from '../shaders/ground-prop.vert';
import PROP_F from '../shaders/ground-prop.frag';
import DUST_V from '../shaders/ground-dust.vert';
import DUST_F from '../shaders/ground-dust.frag';

const N = 1024,
  PATCH = 80,
  /** 影子貼圖涵蓋機甲周圍幾公尺 */
  CAST = 250;
const LOW = GFX === QUALITY.low,
  MID = GFX === QUALITY.mid;
const v3 = () => ({ value: new V3() }),
  v4 = () => ({ value: new THREE.Vector4() });
/** 地面各層共用的輸入 */
export const E = {
  tF: { value: null as any },
  tR: { value: null as any },
  tN: { value: null as any },
  tC: { value: null as any },
  tS: { value: null as any },
  tSh: { value: null as any },
  uGr: { value: Sim.GRAIN.map(g => new THREE.Vector4(...g)) },
  uSun: v3(),
  uSunC: v3(),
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
  uMix: v4(),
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
  uShOn: { value: 0 },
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
  // 天空
  uInv: { value: new THREE.Matrix4() },
  tS0: skyU.t0,
  uTo: { value: new THREE.Matrix3() },
  uAirK: { value: 1 },
  uCl: { value: 0.5 },
};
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
/** 把幾個簡單形狀併成一個，每塊帶編號 aK（樹葉 0、樹幹 1、石頭 2） */
function merge(parts: [any, number][]) {
  const p: number[] = [],
    n: number[] = [],
    k: number[] = [],
    x: number[] = [];
  for (const [g, id] of parts) {
    const o = k.length,
      c = g.attributes.position.count;
    p.push(...g.attributes.position.array);
    n.push(...g.attributes.normal.array);
    for (let i = 0; i < c; i++) k.push(id);
    if (g.index) for (const i of g.index.array) x.push(o + i);
    else for (let i = 0; i < c; i++) x.push(o + i);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3));
  g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(k), 1));
  g.setIndex(x);
  return g;
}
const box = () => {
  const a = new THREE.BoxGeometry(1, 0.5, 1).translate(0, 0.25, 0),
    b = new THREE.BoxGeometry(1, 0.5, 1).translate(0, 0.75, 0);
  return merge([
    [a, 0],
    [b, 0],
  ]);
};
const tree = () =>
  merge([
    [new THREE.CylinderGeometry(0.03, 0.045, 0.3, 5, 1, true).translate(0, 0.13, 0), 1],
    [new THREE.ConeGeometry(0.3, 0.52, 7).translate(0, 0.46, 0), 0],
    [new THREE.ConeGeometry(0.21, 0.45, 7, 1, true).translate(0, 0.78, 0), 0],
  ]);
const stone = () => merge([[new THREE.IcosahedronGeometry(1, 0).scale(1, 0.72, 1), 2]]);

interface Prop {
  mesh: Mesh3;
  cast: Mesh3;
  veil: Mesh3;
  n: number;
}
type Lots = Sim.Lots & { hit: Map<string, [number, number]>; tex: THREE.DataTexture; at: string };
const lots = (d: Sim.Lots): Lots => {
  const n = d.lot[3],
    tex = new THREE.DataTexture(new Float32Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return { ...d, hit: new Map(), tex, at: '' };
};

const DUST = LOW ? 110 : 190;
export const earth = {
  scene: new THREE.Scene(),
  cast: new THREE.Scene(),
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
        cast: new THREE.WebGLRenderTarget(LOW ? 1024 : 1536, LOW ? 1024 : 1536, near),
      });
    Object.assign(R.height.texture, near);
    const d = (R.cast.depthTexture = new THREE.DepthTexture(R.cast.width, R.cast.height));
    d.type = THREE.UnsignedIntType;
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    this.t = {
      field: tool(FIELD),
      map: tool(FIELD, { MAP: 1 }),
      grain: tool(GRAIN),
      height: tool(HEIGHT),
      patch: tool(HEIGHT, { PATCH: 1 }),
      shade: tool(SHADE),
      env: tool(SKY, { ENV: 1 }),
    };
    E.tF.value = R.field.texture;
    E.tC.value = R.map.texture;
    E.tR.value = R.height.texture;
    E.tS.value = R.shade.texture;
    E.tSh.value = d;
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
    const prop = (geo: any, defines: any, lot: readonly number[], kind: any, near: number, tex: any, veil: number) => {
      const mk = (n: number, depth: boolean, veil = false) => {
        const g = geo.clone(),
          k: [number, number][] = [];
        for (let i = 0; i < n * n; i++) k.push([(i % n) - n / 2, ((i / n) | 0) - n / 2]);
        // 由近到遠排，近的先畫，後面被擋住的就不必算顏色
        k.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
        g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(k.flat()), 2));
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
            side: depth ? THREE.DoubleSide : THREE.FrontSide,
          }),
        );
      };
      const p = {
        mesh: add(mk(lot[1], false), 1),
        cast: add(mk(near, true), 0, this.cast),
        veil: add(mk(veil, false, true), 1),
        n: lot[1],
      }; // veil：可能擋住機甲的那幾個
      this.props.push(p);
      return p;
    };
    const b = box();
    this.kinds = {
      house: new THREE.Vector4(...HOUSE.kind),
      tower: new THREE.Vector4(...TOWER.kind),
      tree: new THREE.Vector4(),
      stone: new THREE.Vector4(),
    };
    prop(b, { TOWN: 1 }, LOW ? [40, 30, 300, 64] : HOUSE.lot, this.kinds.house, 14, this.house.tex, 10);
    prop(b, { TOWN: 1 }, TOWER.lot, this.kinds.tower, 6, this.tower.tex, 4);
    prop(tree(), { TREE: 1 }, [13, LOW ? 40 : MID ? 60 : 84, 1100, 1], this.kinds.tree, 38, null, 22);
    prop(stone(), {}, [15, LOW ? 30 : 48, 1500, 1], this.kinds.stone, 24, null, 20);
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
  /** 這一帶的縮小地圖（256 格見方，一格 320 公尺），找附近的城市、山、海用 */
  map: null as Float32Array | null,
  land: null as any,
  dust: null as any,
  kinds: null as any,

  /** 換到這顆星球上的一點。n：星球座標裡的方向；sun：太陽在星球座標裡的方向；cam：星球座標 → 畫太空時的方向 */
  async enter(soil: Soil, p: any, look: any, n: V3, sun: V3, toSpace: THREE.Quaternion) {
    this.build();
    this.soil = soil;
    const N = E.uN.value.copy(n).normalize(),
      X = E.uE.value.set(N.z, 0, -N.x);
    if (X.lengthSq() < 1e-6) X.set(1, 0, 0);
    X.normalize();
    const S = E.uS.value.crossVectors(X, N);
    // 太陽：方位照真的，高度夾在 14 到 50 度之間（夜裡降落也看得到路）
    const s = E.uSun.value.set(sun.dot(X), sun.dot(N), sun.dot(S)),
      el = Math.min(0.87, Math.max(0.25, Math.asin(Math.max(-1, Math.min(1, s.y))))),
      l = Math.hypot(s.x, s.z);
    if (l < 0.02) s.set(0.8, 0, 0.6);
    else s.set(s.x / l, 0, s.z / l);
    s.multiplyScalar(Math.cos(el));
    s.y = Math.sin(el);
    const M = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(toSpace)),
      B = new THREE.Matrix3().set(X.x, N.x, S.x, X.y, N.y, S.y, X.z, N.z, S.z);
    E.uTo.value.multiplyMatrices(M, B);
    // 光與空氣
    const air = Math.min(1, look.air * 1.35),
      top = Math.max(...p.atm, 0.2),
      a = p.atm.map((v: number) => v / top),
      low = 1 - Math.min(1, (el - 0.2) / 0.6),
      c = U.uSunC.value,
      set = (u: any, f: (i: number) => number) => u.value.set(f(0), f(1), f(2));
    set(E.uSunC, i => c.getComponent(i) * 3.3 * (1 - air * low * [0.04, 0.2, 0.42][i]));
    set(E.uZn, i => Math.pow(a[i], 1.35) * 0.5 * air);
    set(E.uHz, i => (a[i] * 0.5 + 0.42) * 0.78 * air * (1 - low * [0.02, 0.1, 0.2][i]));
    set(E.uWarm, i => c.getComponent(i) * [1, 0.66, 0.36][i] * (0.35 + 0.75 * low) * air);
    set(E.uAmb, i => 0.045 + E.uZn.value.getComponent(i) * 0.95 + E.uHz.value.getComponent(i) * 0.36);
    E.uAirK.value = air;
    E.uCl.value = soil.cloud * air;
    E.uShade.value = soil.cloud * air;
    E.uFog.value = 7.2e-5 * soil.haze * (0.15 + 0.85 * air);
    // 地
    E.uSea.value.set(...(soil.sea || [0, soil.base || 0.35]), soil.sea ? 1 : 0, 0);
    E.uLift.value.set(soil.lift, 460, soil.town, soil.sea ? 0 : (soil.floor ?? 0.3));
    E.uCarve.value.set(...soil.carve);
    E.uMix.value.set(...soil.bare, soil.carve[2]);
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
    E.uEarth.value.set(...soil.rock).multiplyScalar(0.8 + el);
    this.kinds.tree.set(...(soil.tree || [0, 1, 1]), 0);
    this.kinds.stone.set(...soil.stone, 0, 0);
    this.props[2].mesh.visible = this.props[2].cast.visible = this.props[2].veil.visible = !!soil.tree;
    const D: any = { ...(soil.sea && { SEA: 1 }), ...(soil.hot && { HOT: 1 }) },
      m = this.land.material;
    if (Object.keys(m.defines || {}).join() !== Object.keys(D).join()) {
      m.defines = D;
      m.needsUpdate = true;
    }
    this.foot.sea = !!soil.sea;
    this.foot.patch = null;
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
        }),
      );
    }
    E.tN.value = this.rt.grain.texture;
    blit(this.t.field, this.rt.field);
    blit(this.t.map, this.rt.map);
    blit(this.t.env, this.rt.env);
    renderer.setRenderTarget(null);
    const [spot] = await Promise.all([
      fetchBack(this.t.field, 256).then(d => Sim.landing((this.map = d), 256, 320, s.toArray())),
      ...jobs,
    ]);
    this.move(spot.x, spot.z, true);
    await this.read(spot.x, spot.z);
    this.on = true;
    return spot;
  },
  leave() {
    this.on = false;
  },
  /** 顯示卡資源被收走過：全部重畫（貼圖內容沒了，網格與著色器 Three.js 會自己重建） */
  regen() {
    if (!this.on) return;
    for (const k of ['grain', 'field', 'map', 'env']) blit(this.t[k], this.rt[k]);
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
  /** 影子：太陽方向的正交投影，跟著機甲，對齊到貼圖的格子才不會抖 */
  shadow(x: number, y: number, z: number) {
    const S = E.uSun.value,
      X = new V3(S.z, 0, -S.x).normalize(),
      Y = new V3().crossVectors(S, X),
      n = this.rt.cast.width,
      q = (2 * CAST) / n,
      c = new V3(x, y + 12, z),
      a = Math.round(c.dot(X) / q) * q,
      b = Math.round(c.dot(Y) / q) * q,
      k = 0.5 / CAST,
      d = 0.5 / 900,
      w = c.dot(S);
    E.uShM.value.set(
      X.x * k, X.y * k, X.z * k, 0.5 - a * k,
      Y.x * k, Y.y * k, Y.z * k, 0.5 - b * k,
      -S.x * d, -S.y * d, -S.z * d, 0.5 + w * d,
      0, 0, 0, 1,
    ); // prettier-ignore
    E.uShOn.value = 1;
    const t = E.tSh.value;
    E.tSh.value = null;
    renderer.setRenderTarget(this.rt.cast);
    renderer.clear();
    renderer.render(this.cast, ZERO);
    renderer.setRenderTarget(null);
    E.tSh.value = t;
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
        const h = Sim.house(L, i, j, this.foot.town(cx, cz)),
          base = this.foot.bed(cx, cz);
        if (!h || base < 1.5 || y > base + h.h) continue;
        if (Math.abs(x - h.x) < h.w / 2 + r && Math.abs(z - h.z) < h.d / 2 + r) return { ...h, i, j, y: base };
      }
    return null;
  },
  raze(L: Lots, i: number, j: number, dir: number) {
    L.hit.set(i + ',' + j, [E.uT.value, (((dir / (Math.PI * 2)) % 1) + 1) % 1]);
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
const ZERO = new THREE.Camera();
