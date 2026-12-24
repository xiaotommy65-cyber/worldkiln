/* ───────────── 破壞場的畫面端 ─────────────
   計算全在 src/sim/crater.ts；這裡只做兩件事：把變動的矩形送進顯示卡、把顯示卡烘焙的人口分布交給它。 */
const { DW, DH, HW, HH } = Sim;
class ScarField extends Sim.CraterField {
  declare scar: any;
  declare heat: any;
  declare last: V3;
  declare rb: RT;
  declare buf: Uint8Array;
  box = new THREE.Box2();
  sent = 0;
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
  // 讀回 GPU 烘焙的雜訊與人口密度（分條帶，避免一次卡住）
  loadStrip(p, s, n) {
    const h = DH / n;
    if (!this.rb) {
      this.rb = mapRT(DW, DH, false);
      this.buf = new Uint8Array(DW * h * 4);
    }
    bake(this.rb, p, 3, s, n);
    renderer.readRenderTargetPixels(this.rb, 0, s * h, DW, h, this.buf);
    return this.field(this.buf, s, n);
  }
  changed(L) {
    L.t.needsUpdate = true;
  }
  send(L, x0, x1, y0, y1) {
    const b = this.box;
    b.min.set(x0, y0);
    b.max.set(x1 + 1, y1 + 1);
    renderer.copyTextureToTexture(L.src, L.t, b, b.min);
    this.sent += (x1 - x0 + 1) * (y1 - y0 + 1) * 4;
  }
}
