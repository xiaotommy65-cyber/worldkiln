/* ───────────── 黑白閃 ─────────────
   滿三段蓄力的長槍爆開、甩滿三段的抓鉤砸中、蓄滿的次元斬裂開的那一瞬間，像攝影機被恆星等級的閃光照到過曝：第一張只有光源燒白、其餘全黑，第二張天空燒白、景物剩黑色剪影，合計約 50 毫秒，接著才是光柱。
   只給滿蓄力的那一擊用（使用者決定：擊破星球不要閃），其他時候不要叫它，閃太多會累也會傷眼。 */
import { CALM, TUNE, V3 } from './core';
import { fx } from './fx';
import { post } from './render';

const HOLD = [0.012, 0.028], // 兩張各停多久：60 幀時是一格與兩格；跑得慢的裝置也至少各畫一次
  REST = 0.8; // 護眼：兩次之間至少隔幾秒
export const ink = new (class {
  /** 第幾格：0 沒有、1 光源燒白、2 剪影 */
  k = 0;
  private t = 0;
  private n = 0;
  private last = -9;
  private w = new V3();
  get on() {
    return this.k > 0;
  }
  /** w：命中點（渲染座標） */
  fire(w: V3) {
    const now = performance.now() / 1000;
    if (CALM || TUNE.flash < 0.05 || (now - this.last < REST && now >= this.last)) return false;
    this.last = now;
    this.w.copy(w);
    this.k = 1;
    this.t = this.n = 0;
    fx.stop = Math.max(fx.stop, 0.06); // 閃的時候停住，光柱從它後面冒出來才接得上
    return true;
  }
  stop() {
    this.k = 0;
    this.last = -9;
    post.comp.uniforms.uInk.value.z = 0;
  }
  /** 每幀畫圖前：這時鏡頭已經定下來（拍照與重播會換成無人機的） */
  draw(cam: any, rd: number) {
    const u = post.comp.uniforms.uInk.value;
    if (!this.k) return;
    if (this.n && this.t >= HOLD[this.k - 1]) {
      this.k = this.k < 2 ? 2 : 0;
      this.t = this.n = 0;
    }
    u.z = this.k;
    if (!this.k) return;
    this.t += rd;
    this.n++;
    // 命中點被星球擋住時，改指著星球中心
    const p = new V3().copy(this.w);
    if (p.dot(new V3().subVectors(cam.position, p)) < 0) p.set(0, 0, 0);
    const front = new V3().copy(p).applyMatrix4(cam.matrixWorldInverse).z < 0;
    p.project(cam);
    const at = (v: number) => (front ? Math.min(1.05, Math.max(-0.05, v * 0.5 + 0.5)) : 0.5);
    u.set(at(p.x), at(p.y), this.k, (this.last * 7.3) % 50);
  }
})();
