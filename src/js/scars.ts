/* ───────────── 破壞場的畫面端 ─────────────
   計算全在 src/sim/crater.ts；這裡只做三件事：把變動的矩形送進顯示卡、把顯示卡烘焙的人口分布交給它、
   把大坑的形狀交給背景執行緒算（算好的陣列直接移交，不複製）。 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { V3 } from './core';
import { bake, mapRT, renderer } from './render';
import { crew, patience } from './crew';
import { DW, DH, HW, HH } from '../sim/index';
export { DW, DH, HW, HH }; // 純邏輯在 src/sim，不碰畫面

export class ScarField extends Sim.CraterField {
  declare scar: any;
  declare heat: any;
  declare last: V3;
  declare rb: RT;
  declare buf: Uint8Array;
  box = new THREE.Box2();
  sent = 0;
  // 背景執行緒：null 是還沒開，false 是不能用。它自己留一份這顆星球的雜訊圖
  hand = null as Worker | false | null;
  told = 0; // 這顆星球的雜訊圖交給它幾條了，十六條都到齊才能派工
  n = 0;
  out = new Map<number, Sim.Shape>();
  rush = false; // 馬上要用：不等顯示卡慢慢送回來
  torn = false; // 讀人口分布時顯示卡已經中斷，結果不能用
  constructor() {
    super();
    this.last = new V3(0, 0, 1);
    // t 是著色器用的貼圖；src 與它共用同一份像素，只當局部上傳的來源，本身不會進顯示卡
    for (const [L, w, h] of [
      [this.scar, DW, DH],
      [this.heat, HW, HH],
    ]) {
      const tex = () => {
        const t = new THREE.DataTexture(new Uint8Array(L.d.buffer), w, h);
        t.wrapS = THREE.RepeatWrapping;
        t.minFilter = t.magFilter = THREE.LinearFilter;
        return t;
      };
      L.t = tex();
      L.src = tex();
    }
    this.clear();
  }
  // 讀回 GPU 烘焙的雜訊與人口密度，分條帶做。ask 先請顯示卡準備，不停下來等；ok 變成 true 之後用 take 收下
  ask(p: any, s: any, n: any) {
    const h = DH / n;
    this.rb ||= mapRT(DW, DH, false);
    this.buf ||= new Uint8Array(DW * h * 4);
    bake(this.rb, p, 3, s, n);
    const r = { s, n, b: this.buf, ok: false };
    if (!this.rush)
      renderer.readRenderTargetPixelsAsync(this.rb, 0, s * h, DW, h, r.b).then(
        () => (r.ok = true),
        () => {}, // 顯示卡中斷：由 take 當場讀
      );
    return r;
  }
  take(r: any) {
    const h = DH / r.n;
    // 還沒好就當場讀。先前那次之後可能還會寫進舊的緩衝，所以換一塊新的
    if (!r.ok)
      renderer.readRenderTargetPixels(this.rb, 0, r.s * h, DW, h, (r.b = this.buf = new Uint8Array(DW * h * 4)));
    if (renderer.getContext().isContextLost()) this.torn = true;
    const sum = this.field(r.b, r.s, r.n);
    this.tell(r.s, r.n);
    return sum;
  }
  // 把第 s 條雜訊圖交給背景執行緒。field 填的是從下往上數的第 s 條
  tell(s: number, n: number) {
    if (this.hand === null) this.hand = this.hire() || false;
    if (!this.hand) return;
    const a = (DW * DH * (n - 1 - s)) / n,
      b = a + (DW * DH) / n,
      L = [this.nA.slice(a, b), this.nB.slice(a, b)];
    this.told = s ? this.told + 1 / n : 1 / n;
    this.hand.postMessage([0, a, ...L], [L[0].buffer, L[1].buffer]);
  }
  hire() {
    return crew(
      `const K=(${Sim.carver})(${[DW, DH, HW, HH]}),A=new Uint8Array(${DW * DH}),B=new Uint8Array(${DW * DH});
onmessage=({data:[id,a,b,c]})=>{if(!id){A.set(b,a);B.set(c,a);return}
const put=(i,x)=>postMessage([id,i,x],[x.buffer]);if(a.heat>0)put(-1,K.warm(a,A));for(let i=0;i<b;i++)put(i,K.dig(a,A,B,i,b))}`,
      ([id, i, x]) => {
        const s = this.out.get(id);
        if (!s) return;
        if (i < 0) s.heat = x;
        else s.parts[i] = x;
        if (i === s.parts.length - 1) this.out.delete(id);
      },
      () => {
        this.hand = false;
        this.out.clear();
      },
    );
  }
  override shape(c: Sim.Cut, parts: number): Sim.Shape | null {
    if (!this.hand || this.told < 1) return null;
    const s: Sim.Shape = { parts: Array(parts).fill(undefined), late: patience(3) };
    this.out.set(++this.n, s);
    this.hand.postMessage([this.n, c, parts]);
    return s;
  }
  override changed(L: any) {
    L.t.needsUpdate = true;
  }
  override send(L: any, x0: number, x1: number, y0: number, y1: number) {
    const b = this.box;
    b.min.set(x0, y0);
    b.max.set(x1 + 1, y1 + 1);
    renderer.copyTextureToTexture(L.src, L.t, b, b.min);
    this.sent += (x1 - x0 + 1) * (y1 - y0 + 1) * 4;
  }
}
