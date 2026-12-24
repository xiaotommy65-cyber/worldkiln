/* ───────────── 外部 3D 模型 ─────────────
   src/data/models.ts 登記了什麼，這裡就載入什麼，套上機體的著色器（一樣會反射腳下星球的熔岩光），再換進插槽或擺進太空。
   載好、著色器也在背景編好之後才換上，所以不會頓一下；載不到就維持內建造型。只給某些恆星系用的，離開就釋放。
   插槽換的是同一個幾何裡的內容，不是換掉物件，所以影子、座艙等借用同一份形狀的地方不必知道。 */
import * as THREE from './three';
import { V3 } from './core';
import { assets, bytes } from './assets';
import { FILES } from './files';
import { late } from './late';
import { camera, post, renderer, scene } from './render';
import { univ, comp, rig } from './universe';
import { ship } from './ship';
import { foes } from './foes';
import { fort } from './fort';
import { decode, type Solid } from './wkm';
import { MODELS, PAINTS, SLOTS, type ModelDef, type Skin, type SlotName } from '../data/models';
import SHIP_FRAG from '../shaders/ship.frag';
import FOE_FRAG from '../shaders/foe.frag';
import PROP_VERT from '../shaders/prop.vert';

type Attrs = Record<string, THREE.BufferAttribute>;
interface Model {
  solid: Solid;
  tex: THREE.Texture | null;
}
interface Prop {
  mesh: Mesh3;
  /** 位置，和 planet.pos 同一種座標與單位；每幀可以改 */
  pos: V3;
  /** 跟著誰公轉（行星）：有的話 pos 是相對它的 */
  by?: { pos: V3 };
  /** 模型的 1 單位是多大（6371 公里的倍數） */
  R: number;
  /** 每秒自轉幾弧度 */
  spin: number;
  remove(): void;
}
const skinOf = (d: ModelDef): Skin => (d.slot ? SLOTS[d.slot].skin : d.skin || 'foe');

assets.kind<Model>('model', {
  tell: true,
  async open(url, d: ModelDef) {
    const buf = await bytes(url),
      f = d.slot ? SLOTS[d.slot] : { size: 1, at: [0, 0, 0] as [number, number, number] },
      solid = /\.wkm$/.test(url)
        ? decode(buf)
        : await (
            await late.gltf.load()
          ).readGlb(buf, { size: d.size || f.size, at: f.at, turn: d.turn || [0, 180, 0] });
    let tex: THREE.Texture | null = null;
    if (solid.image) {
      const im = await createImageBitmap(new Blob([solid.image.data as BlobPart], { type: solid.image.type }));
      tex = new THREE.Texture(im);
      tex.flipY = false;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      solid.image = undefined;
    }
    return { solid, tex };
  },
  free({ tex }) {
    tex?.dispose();
    (tex?.image as ImageBitmap | undefined)?.close();
  },
});

/** 每個頂點的材質編號（小數是深淺，見 facet.tone）與關節 */
const paintOf = (s: Solid, skin: Skin) => {
  const id = s.mats.map(m => PAINTS[skin][m] ?? 0);
  return Float32Array.from(s.mat, (m, i) => id[m] + s.tone[i] / 127);
};
const jointOf = (s: Solid, max: number) => Float32Array.from(s.bone, b => (b <= max ? b : 0));
const attrs = (s: Solid, skin: Skin): Attrs => ({
  position: new THREE.BufferAttribute(s.pos, 3),
  aM: new THREE.BufferAttribute(paintOf(s, skin), 1),
  aN: new THREE.BufferAttribute(s.N, 4, true),
  aG: new THREE.BufferAttribute(s.G, 4, true),
  aE: new THREE.BufferAttribute(s.E, 4, true),
  ...(s.rgba ? { aC: new THREE.BufferAttribute(s.rgba, 4, true) } : {}),
  ...(s.uv ? { uv: new THREE.BufferAttribute(s.uv, 2) } : {}),
});
/* 換掉幾何的內容。先 dispose：舊內容在顯示卡上的記憶體才會還回去；之後要用會自動再傳一次 */
const put = (g: THREE.BufferGeometry, a: Attrs, index: Uint32Array | null, drop: string[] = []) => {
  g.dispose();
  for (const k of drop) g.deleteAttribute(k);
  for (const k in a) g.setAttribute(k, a[k]);
  g.setIndex(index && new THREE.BufferAttribute(index, 1));
};
/* 帶自己顏色的模型要多讀顏色與貼圖，另外編一支；沒帶的直接用原本的材質 */
const own = (m: ShaderMat, M: Model): ShaderMat =>
  M.solid.rgba
    ? Object.assign(
        new THREE.ShaderMaterial({
          defines: { OWN: '' },
          uniforms: { ...m.uniforms, tMap: { value: M.tex } },
          side: m.side,
          transparent: m.transparent,
          vertexShader: m.vertexShader.replace(
            'void main(){',
            'attribute vec4 aC;varying vec4 vC;varying vec2 vUv;void main(){vC=aC;vUv=uv;',
          ),
          fragmentShader: m.fragmentShader,
        }),
      )
    : m;
// 先在背景把著色器編好
const compile = async (o: Obj3) => {
  const rt = renderer.getRenderTarget();
  renderer.setRenderTarget(post.rt);
  const job = renderer.compileAsync(o, camera, scene);
  renderer.setRenderTarget(rt);
  await job;
};

/* ── 插槽 ── */
interface Host {
  mesh(): Mesh3 | undefined;
  /** 換上，回傳怎麼換回來 */
  fit(M: Model, mesh: Mesh3): () => void;
}
const plain = (slot: SlotName, mesh: () => Mesh3 | undefined): Host => ({
  mesh,
  fit({ solid: s }, { geometry: g }) {
    const a: Attrs = {
        ...attrs(s, SLOTS[slot].skin),
        aJ: new THREE.BufferAttribute(jointOf(s, SLOTS[slot].joints), 1),
      },
      was: Attrs = {};
    for (const k in a) if (g.attributes[k]) was[k] = g.attributes[k];
    put(g, a, s.index);
    return () => put(g, was, null, ['aC', 'uv']);
  },
});
const hosts: Record<SlotName, Host> = {
  jet: plain('jet', () => foes.jet),
  mech: plain('mech', () => foes.mech),
  swarm: plain('swarm', () => (foes as any).swarm),
  boat: plain('boat', () => (foes as any).boat),
  aegis: plain('aegis', () => (foes as any).aegis),
  seeker: plain('seeker', () => (foes as any).seeker),
  flagship: plain('flagship', () => fort.mesh),
  /* 玩家的機體：星艦與機甲是同一個網格，機甲的裝甲接在後面。
     標了骨頭的模型整個取代星艦的零件，變形時跟著收合；沒標的只在星艦形態出現，一變形就換回內建零件 */
  ship: {
    mesh: () => ship.hull,
    fit({ solid: s }, { geometry: g }) {
      ship.arm(); // 裝甲還在慢慢算的話，先算完再接上去
      const n = s.index.length,
        from = s.rigged ? ship.cut[0] : 0,
        was = { ...g.attributes } as Attrs,
        span = ship.span,
        nose = ship.nose,
        rest = was.position.count - from;
      const src: Record<string, [ArrayLike<number>, number, number]> = {
        position: [s.pos, 3, 1],
        aM: [paintOf(s, 'ship'), 1, 1],
        aB: [jointOf(s, SLOTS.ship.joints), 1, 1],
        aN: [s.N, 4, 1 / 127],
        aG: [s.G, 4, 1 / 127],
        aE: [s.E, 4, 1 / 65535],
      };
      const a: Attrs = {};
      for (const k in src) {
        const [d, w, m] = src[k],
          b = was[k],
          W = b.itemSize,
          out = new Float32Array((n + rest) * W);
        for (let i = 0; i < n; i++) for (let c = 0; c < W; c++) out[i * W + c] = d[s.index[i] * w + c] * m;
        out.set(b.array.subarray(from * W), n * W);
        a[k] = new THREE.BufferAttribute(out, W);
      }
      const ao = new Uint8Array(n + rest).fill(255, 0, n);
      ao.set(was.aO.array.subarray(from) as Uint8Array, n);
      a.aO = new THREE.BufferAttribute(ao, 1, true);
      if (s.rgba) {
        const C = new Uint8Array((n + rest) * 4),
          V = new Float32Array((n + rest) * 2);
        for (let i = 0; i < n; i++) {
          const j = s.index[i];
          for (let c = 0; c < 4; c++) C[i * 4 + c] = s.rgba[j * 4 + c];
          if (s.uv) for (let c = 0; c < 2; c++) V[i * 2 + c] = s.uv[j * 2 + c];
        }
        a.aC = new THREE.BufferAttribute(C, 4, true);
        a.uv = new THREE.BufferAttribute(V, 2);
      }
      put(g, a, null);
      ship.span = [[0, n], s.rigged ? [0, n + rest] : [n, rest]];
      if (s.marks.muzzle) ship.nose = s.marks.muzzle;
      // 噴口：engine1 上、engine2 左下、engine3 右下，尾焰搬到標記的位置
      const f = ship.flame.geometry,
        P = f.attributes.position as THREE.BufferAttribute,
        B = f.attributes.aB,
        to = [0, 1, 2].map(i => s.marks['engine' + (i + 1)]);
      if (to.some(Boolean)) {
        const E = [
            [0, 0.017, 0.186],
            [-0.019, -0.011, 0.186],
            [0.019, -0.011, 0.186],
          ],
          ext = P.clone();
        for (let i = 0; i < P.count; i++) {
          const e = B.getX(i) - 20,
            m = to[e];
          // 有標記但沒標到的噴口就收起來
          if (e >= 0 && e < 3)
            ext.setXYZ(
              i,
              ...([0, 1, 2].map(c => (m ? P.array[i * 3 + c] - E[e][c] + m[c] : 99)) as [number, number, number]),
            );
        }
        ship.jets = { inn: P, ext };
      }
      return () => {
        put(g, was, null, ['aC', 'uv']);
        ship.span = span;
        ship.nose = nose;
        if (ship.jets) {
          f.dispose();
          f.setAttribute('position', P);
          ship.jets = null;
        }
      };
    },
  },
};

/* ── 擺進太空 ── */
const propMat = (skin: Skin, d: ModelDef) => {
  const base = (skin === 'ship' ? ship.hull : foes.jet).material as ShaderMat;
  return new THREE.ShaderMaterial({
    uniforms: {
      ...base.uniforms,
      uShOn: { value: 0 }, // 那張影子貼圖只有玩家的機體
      ...(skin === 'ship'
        ? {
            uCh: { value: 0 },
            uTh: { value: 0.5 },
            uTipC: { value: new V3() },
            uFk: { value: new THREE.Vector2(1, 1) },
          }
        : { uLiv: { value: d.livery || 0 } }),
    },
    side: THREE.DoubleSide,
    transparent: true, // 和機體一樣排在大氣之後畫
    vertexShader: PROP_VERT,
    fragmentShader: skin === 'ship' ? SHIP_FRAG : FOE_FRAG,
  });
};

export const models = {
  defs: new Map<string, ModelDef>(),
  on: false,
  worn: new Map<SlotName, string>(), // 每個插槽現在換上了誰
  props: new Set<Prop>(),
  v: new V3(),
  add(d: ModelDef) {
    const url = FILES['models/' + d.file];
    this.defs.set(d.id, d);
    assets.add('model:' + d.id, 'model', url ? [url] : [], d);
    if (this.on) this.arrive(univ.star.id);
  },
  /** 第一個畫面出來之後才開始載 */
  start() {
    if (this.on) return;
    for (const d of MODELS) this.add(d);
    this.on = true;
    this.arrive(univ.star.id);
  },
  /** 換恆星系：只屬於別處的放手，這裡要用的開始載 */
  arrive(star: string) {
    if (!this.on) return;
    // 先指名這裡專用的，再輪到到處都用的
    const L = [...this.defs.values()].filter(d => d.slot && (!d.stars || d.stars.includes(star)));
    for (const slot in SLOTS) {
      const d = L.find(d => d.slot === slot && d.stars) || L.find(d => d.slot === slot);
      if (d) this.wear(d, d.stars ? 'star:' + star : 'app');
    }
  },
  /** 換上插槽 */
  async wear(d: ModelDef, owner: string) {
    const slot = d.slot!,
      id = 'model:' + d.id;
    const M = await assets.load<Model>(id, owner), // 已經換上也要叫：記下這個恆星系也在用
      host = hosts[slot];
    if (slot === 'flagship') await fort.load().catch(() => {});
    const mesh = host.mesh();
    if (!M || !mesh || this.worn.get(slot) === id) return;
    const was = mesh.material,
      mat = own(was, M);
    if (mat !== was) {
      const like = (mesh as any).isInstancedMesh
        ? new THREE.InstancedMesh(mesh.geometry, mat, 1)
        : new THREE.Mesh(mesh.geometry, mat);
      await compile(like);
      if ((like as any).isInstancedMesh) (like as any).dispose();
    }
    // 編譯途中可能已經離開，或有更適合這裡的先換上了
    if (assets.peek(id) !== M || this.pick(slot) !== d || this.worn.get(slot) === id) {
      if (mat !== was) mat.dispose();
      return;
    }
    const old = this.worn.get(slot);
    if (old) this.bare.get(old)?.();
    const back = host.fit(M, mesh);
    mesh.material = mat;
    this.worn.set(slot, id);
    const off = () => {
      if (this.worn.get(slot) !== id) return;
      back();
      mesh.material = was;
      if (mat !== was) mat.dispose();
      this.worn.delete(slot);
      this.bare.delete(id);
      // 專用的脫下來後，換回到處都用的那個
      const next = this.pick(slot);
      if (next && next !== d) this.wear(next, 'app');
    };
    this.bare.set(id, off);
    assets.onFree(id, off);
  },
  bare: new Map<string, () => void>(),
  /** 這個插槽在目前的恆星系該用誰 */
  pick(slot: SlotName) {
    const s = univ.star.id,
      L = [...this.defs.values()].filter(d => d.slot === slot);
    return L.find(d => d.stars?.includes(s)) || L.find(d => !d.stars);
  },
  /** 把模型擺進目前的恆星系。離開時自動拿掉；載不到、或載到一半就走了，回傳 undefined */
  async place(
    id: string,
    { pos, by, R = 1, spin = 0, turn }: { pos: V3; by?: Prop['by']; R?: number; spin?: number; turn?: Quat },
  ) {
    const d = this.defs.get(id),
      key = 'model:' + id,
      star = 'star:' + univ.star.id,
      M = d && (await assets.load<Model>(key, star));
    if (!M) return;
    const s = M.solid,
      base = propMat(skinOf(d), d),
      mat = own(base, M),
      g = new THREE.BufferGeometry();
    put(g, attrs(s, skinOf(d)), s.index);
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4.5;
    if (turn) mesh.quaternion.copy(turn);
    await compile(mesh);
    const p: Prop = {
      mesh,
      pos: new V3().copy(pos),
      by,
      R,
      spin,
      remove: () => {
        if (!this.props.delete(p)) return;
        scene.remove(mesh);
        g.dispose();
        mat.dispose();
      },
    };
    if (assets.peek(key) !== M || 'star:' + univ.star.id !== star) {
      g.dispose();
      mat.dispose();
      return;
    }
    this.props.add(p);
    scene.add(mesh);
    assets.onFree(key, p.remove);
    return p;
  },
  /** 每幀：照距離壓縮擺好位置，和行星同一套算法，前後遮擋才會對 */
  update(rd: number) {
    if (!this.props.size) return;
    const un = univ.focus ? univ.focus.R : 1;
    for (const p of this.props) {
      const o = this.v.copy(p.pos).sub(rig.pos);
      if (p.by) o.add(p.by.pos);
      const d = o.length() || 1e-9,
        D = comp(d / un);
      p.mesh.position.copy(camera.position).addScaledVector(o, D / d);
      p.mesh.scale.setScalar((p.R / d) * D);
      if (p.spin) p.mesh.rotateY(p.spin * rd);
      p.mesh.visible = (p.R / d) * innerHeight > 0.5; // 小到看不見就不畫
    }
  },
};
