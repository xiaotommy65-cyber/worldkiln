/* ───────────── 地形沖刷的畫面端 ─────────────
   河谷與山脊由 sim/erode.ts 在背景執行緒算，一選定目的地就送出去；這裡只管排隊、留住最近幾顆的結果，並做成顯示卡能讀的六面圖。
   bake.frag 讀那張圖來畫地表。人口與坑洞用的雜訊（第 3 層）不看它，所以存檔、傷痕與沖刷無關。
   網址 ?wear=0 關掉；?wear=2 在主執行緒當場算完，拍照與比較用，結果和背景算的一模一樣。 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { GFX, Q, typeOf } from './core';
import { crew } from './crew';
import { renderer } from './render';

const sent = new WeakSet<THREE.CubeTexture>();

const MODE = +(Q.get('wear') ?? 1),
  KEEP = 3; // 留幾顆：眼前的、要去的、剛離開的

export const wear = {
  got: new Map<string, THREE.CubeTexture>(),
  line: [] as Sim.Weather[], // 還沒送出去的，最後要的先做
  busy: '',
  ms: 0, // 上一顆算了多久
  hand: null as Worker | false | null,
  sync: null as ((w: Sim.Weather) => Sim.Relief) | null,
  job(p: any): Sim.Weather | null {
    if (!Array.isArray(p?.seed)) return null; // 目標也可能是恆星或小行星帶
    const { wear: w, surface } = typeOf(p);
    return w && MODE && GFX.wear ? { id: p.key, surface, seed: p.seed, v: p.v, wear: w, size: GFX.wear } : null;
  },
  /** 先替這顆算。算過、正在算都不會重來 */
  ask(p: any) {
    const j = this.job(p);
    if (!j || this.hand === false || this.got.has(j.id) || this.busy === j.id) return;
    this.line = this.line.filter(o => o.id !== j.id);
    this.line.push(j);
    if (this.line.length > 2) this.line.shift();
    this.next();
  },
  next() {
    if (this.busy || !this.line.length || MODE > 1) return;
    if (this.hand === null)
      this.hand =
        crew(
          `const run=(${Sim.eroder})();onmessage=({data:w})=>{const t=performance.now(),r=run(w);postMessage([w.id,r,performance.now()-t],r.map(a=>a.buffer))}`,
          ([id, r, ms]) => {
            this.busy = '';
            this.ms = ms;
            this.keep(id, r);
            this.next();
          },
          () => {
            this.hand = false; // 背景不能用：就畫原本的地形，不要讓主執行緒卡住
            this.busy = '';
          },
        ) || false;
    if (!this.hand) return;
    const j = this.line.pop()!;
    this.busy = j.id;
    this.hand.postMessage(j);
  },
  keep(id: string, r: Sim.Relief) {
    const n = GFX.wear,
      t = new THREE.CubeTexture(
        r.map(a => {
          const f = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
          f.needsUpdate = true;
          return f;
        }) as any,
      );
    t.format = THREE.RGBAFormat;
    t.type = THREE.HalfFloatType;
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    this.got.set(id, t);
    for (const [k, o] of this.got) {
      if (this.got.size <= KEEP) break;
      o.dispose();
      this.got.delete(k);
    }
    return t;
  },
  /** 算好了就給，沒有就是 null。拿過的移到最後面，才不會先被丟掉 */
  of(p: any): THREE.CubeTexture | null {
    const j = this.job(p);
    if (!j) return null;
    let t = this.got.get(j.id);
    if (!t && MODE > 1) t = this.keep(j.id, (this.sync ||= Sim.eroder())(j));
    if (!t) return null;
    this.got.delete(j.id);
    this.got.set(j.id, t);
    return t;
  },
  /** 分十二次送進顯示卡：精緻檔整張有 12 MB，一次送完手機會停住 0.2 秒 */
  *send(t: THREE.CubeTexture) {
    if (sent.has(t)) return;
    const gl = renderer.getContext(),
      I = t.image as any[],
      n = I[0].image.width,
      h = n / 2,
      S = renderer.state as any;
    t.source.dataReady = false; // 先只要空位，內容自己一塊一塊送
    renderer.initTexture(t);
    t.source.dataReady = true; // 顯示卡中斷後，引擎會自己整張重送
    for (let i = 0; i < 12; i++) {
      yield;
      const p = (renderer.properties.get(t) as any).__webglTexture;
      if (!p) return;
      const f = i >> 1,
        d = I[f].image.data as Uint16Array;
      S.activeTexture(gl.TEXTURE0);
      S.bindTexture(gl.TEXTURE_CUBE_MAP, p);
      S.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      S.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      S.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texSubImage2D(
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + f,
        0,
        0,
        (i & 1) * h,
        n,
        h,
        gl.RGBA,
        (gl as WebGL2RenderingContext).HALF_FLOAT,
        d.subarray((i & 1) * h * n * 4, ((i & 1) + 1) * h * n * 4),
      );
    }
    sent.add(t);
    yield;
  },
  /** 還值得等嗎：正在算或排隊中 */
  due(p: any) {
    return !!this.busy && (this.busy === p.key || this.line.some(o => o.id === p.key));
  },
};
