/* ───────────── 大量碎屑：數萬顆火花、亮屑與岩塵 ─────────────
   和 fx.ts 的 parts 並存：火球、濃煙仍由 parts 畫，這裡只加細碎的一層。
   位置全部在 swarm.vert 由「編號＋種子＋時間」算出來，程式每幀只填幾個數字，所以幾萬顆也只有一道繪圖指令、不上傳資料。
   同樣的種子與時間一定得到同樣的畫面：重建時跟著 ruinT 倒帶，重播也不必另外記錄。
   數量由 GFX.swarm 決定，0 就完全不建。 */
import * as THREE from './three';
import type { Shards } from '../sim/crack';
import { GFX, Q, TUNE, V3 } from './core';
import { SUN, setStage, post } from './render';
import { U } from './planet';
import { phys } from './fx';
import { quadGeo, viewU } from './space';
import SWARM_FRAG from '../shaders/swarm.frag';
import SWARM_VERT from '../shaders/swarm.vert';

const SLOTS = 8, // 同時最多幾個命中，每個分到 max / 8 顆
  KS = 26, // 拖著火屑的碎塊有幾塊
  LIFE = 4, // 命中的碎屑最久活幾秒
  DUST = 26; // 星球炸開的碎屑最久活幾秒
const four = () => Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, -1));

export const swarm = {
  max: Math.min(131072, Math.max(0, Math.floor(+(Q.get('swarm') ?? GFX.swarm) || 0))),
  mesh: null as any,
  u: null as any,
  /** 自動解析度降了幾成：跑不動時新的爆炸就少噴一點 */
  ease: 1,
  /** 掉幀時當場再減到幾成；下一次爆炸會試著多放一點回來 */
  cut: 1,
  slow: 0, // 連續幾幀太慢
  free: false, // 一格一格算圖存影片時設 true，慢也不減量
  /** 保險：碎屑在場時連續五幀趕不上目標幀率，就立刻少畫四成，最少留一成 */
  guard(sec: number, fps: number) {
    if (!this.mesh?.visible || this.free) return void (this.slow = 0);
    this.slow = sec > 1.3 / fps ? this.slow + 1 : 0;
    if (this.slow < 5) return;
    this.slow = 0;
    this.cut = Math.max(0.1, this.cut * 0.6);
  },
  next: 0,
  all: 0, // 這次星球爆炸用幾顆
  /** gone：爆炸後經過的時間，和碎塊共用同一個；body：碎塊掛在誰底下；bits：外殼的碎塊 */
  init(gone: { value: number }, body: any, bits: Shards['bits']) {
    if (!this.max) return;
    const e = new THREE.Euler(-1.25, 0.25, 0); // 和 novaRing 同一個平面
    this.u = {
      uO: { value: four() },
      uN: { value: four() },
      uC: { value: four() },
      uNum: { value: new Float32Array(SLOTS) },
      uSeed: { value: 0 },
      uT: gone,
      uNova: { value: 0 },
      uCut: { value: 1 },
      uPer: { value: Math.floor(this.max / SLOTS) },
      uKa: { value: Array.from({ length: KS }, () => new V3()) },
      uKb: { value: four().concat(four(), four(), four()).slice(0, KS) },
      uKc: { value: Array.from({ length: KS }, () => new THREE.Vector2()) },
      uBody: { value: body.matrixWorld },
      uSolid: { value: 1 },
      uR1: { value: new V3(1, 0, 0).applyEuler(e) },
      uR2: { value: new V3(0, 1, 0).applyEuler(e) },
      uSunW: { value: SUN },
      uSunC: U.uSunC,
      uRes: viewU.uRes,
    };
    this.mesh = new THREE.Mesh(
      quadGeo(0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        defines: { SLOTS, KS },
        uniforms: this.u,
        vertexShader: SWARM_VERT,
        fragmentShader: SWARM_FRAG,
      }),
    );
    setStage(this.mesh, 5, true); // 在火球與煙之前畫
    post.soft.push(this.mesh);
    this.follow(bits);
  },
  /** 外殼重新切過：改跟著現在這批碎塊，挑飛得最遠的幾塊 */
  follow(bits: Shards['bits']) {
    if (!this.max) return;
    const far = (o: Shards['bits'][0]) => (0.22 + o.r[1] * 1.25 + o.r[2] ** 5 * 1.7) * o.push;
    [...bits]
      .sort((a, b) => far(b) - far(a))
      .slice(0, KS)
      .forEach((o, i) => {
        this.u.uKa.value[i].copy(o.s);
        this.u.uKb.value[i].fromArray(o.r);
        this.u.uKc.value[i].set(o.push, o.wait);
      });
  },
  /** 大型命中。w：世界座標的法線；n：原本的火花數，越多代表越大的命中 */
  hit(w: V3, n: number, v: number, s: number, col: number[]) {
    if (!this.max || this.u.uNova.value) return;
    this.cut = Math.min(1, this.cut * 1.1);
    const u = this.u,
      j = (this.next = (this.next + 1) % SLOTS);
    u.uO.value[j].set(w.x * 1.004, w.y * 1.004, w.z * 1.004, 0);
    u.uN.value[j].set(w.x, w.y, w.z, Math.random());
    u.uC.value[j].set(col[0], col[1], col[2], (v + s) / 2);
    u.uNum.value[j] = Math.min(1, (n / 200) * TUNE.parts * this.ease) * u.uPer.value;
  },
  /** 星球炸開：全部的粒子都拿來用 */
  nova() {
    if (!this.max) return;
    this.clear();
    this.cut = Math.min(1, this.cut * 1.5);
    this.u.uNova.value = 1;
    this.u.uSeed.value = Math.random();
    this.all = Math.floor(this.max * Math.min(1, TUNE.parts * this.ease));
  },
  clear() {
    if (!this.max) return;
    for (const o of this.u.uO.value) o.w = -1;
    this.u.uNova.value = 0;
  },
  /** 記住現在每一批的起點、種子與年齡；呼叫傳回的函式就放回來（重播前後用） */
  keep() {
    if (!this.max) return () => {};
    const u = this.u,
      { all, next } = this,
      nova = u.uNova.value,
      seed = u.uSeed.value,
      num = u.uNum.value.slice(),
      L = [u.uO, u.uN, u.uC].map(x => x.value.map((v: any) => v.clone()));
    return () => {
      [u.uO, u.uN, u.uC].forEach((x, i) => x.value.forEach((v: any, j: number) => v.copy(L[i][j])));
      u.uNum.value.set(num);
      u.uNova.value = nova;
      u.uSeed.value = seed;
      Object.assign(this, { all, next });
    };
  },
  update(dt: number) {
    if (!this.max) return;
    const u = this.u;
    let n = 0;
    if (u.uNova.value) n = u.uT.value < DUST ? Math.floor(this.all * this.cut) : 0;
    else
      u.uO.value.forEach((o: any, j: number) => {
        if (o.w < 0) return;
        if ((o.w += dt) > LIFE) o.w = -1;
        else n = j * u.uPer.value + Math.ceil(u.uNum.value[j] * this.cut);
      });
    u.uCut.value = this.cut;
    u.uSolid.value = phys.solid ? 1 : 0;
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  },
};
