/* ───────────── 一鍵測這台裝置 ─────────────
   設定裡按一下，遊戲以「訪客」身分重新載入（不讀也不寫存檔），自動跑完 tuner.ts 的固定流程，最後給一份可以複製的報告。
   probe 是顯示卡實測：同一張畫面連畫好幾次，再讀一個像素逼它真的做完。手機瀏覽器不開放計時功能，只有這個辦法量得到，
   也不受螢幕每秒 60 張的上限影響，看得出還剩多少餘裕。 */
import * as THREE from './three';
import { $, GFX, clamp } from './core';
import { post, renderer, scene, shakeCam } from './render';
import { air, atmo, clouds, globe, skins } from './planet';
import { ship } from './ship';
import { resize, scale } from './loop';

const px = new Uint8Array(4);
let full = false; // 連遊戲中每一格另外要準備的（機體影子、大氣表）一起量
// 畫 n 次的平均毫秒數
function shoot(n: number) {
  const gl = renderer.getContext(),
    go = (k: number) => {
      while (k--) {
        if (full) {
          air.update();
          ship.shade();
        }
        post.render(scene, shakeCam, 0);
      }
      renderer.setRenderTarget(null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    };
  go(1);
  const t = performance.now();
  go(n);
  return (performance.now() - t) / n;
}
const time = () => shoot(clamp(Math.round(250 / Math.max(1, shoot(2))), 3, 20));
const hide = (o: { visible: boolean }) => () => {
  const v = o.visible;
  o.visible = false;
  return () => (o.visible = v);
};
// 換抗鋸齒的倍數要重建那張圖
const msaa = (n: number) => () => {
  const r = post.rt as unknown as THREE.WebGLRenderTarget,
    was = r.samples,
    set = (k: number) => {
      r.dispose();
      r.samples = k;
    };
  set(n);
  return () => set(was);
};
const half = () => {
  const s = renderer.getDrawingBufferSize(new THREE.Vector2()),
    { width: w, height: h } = post.rt;
  post.size(Math.round(w * Math.SQRT1_2), Math.round(h * Math.SQRT1_2), s.x, s.y);
  return () => post.size(w, h, s.x, s.y);
};
// 不用拿掉多餘部分的地表著色器，回到什麼都會畫的那一支
const plain = () => {
  const m = globe.material;
  globe.material = skins.all[0];
  return () => (globe.material = m);
};
// 特效之前先合併抗鋸齒（render.ts 的 split）：2 沒有特效也分，0 有特效也不分
const part = (n: number) => () => {
  const was = post.part;
  post.part = n;
  return () => (post.part = was);
};
// 實體的色彩用 4 或 8 位元組：量和現在相反的那一種
const slim = () => {
  post.slim = !post.slim;
  return () => (post.slim = !post.slim);
};
const COLOR = post.slim ? '完整色彩' : '色彩減半';
type Case = [string, () => () => unknown];
const CASES: Case[] = [
  ['全部', () => () => 0],
  ['像素減半', half],
  ['不畫地表', hide(globe)],
  ['不畫雲', hide(clouds)],
  ['不畫天邊大氣', hide(atmo)],
  ['不畫機體', hide(ship.g)],
  ['不抗鋸齒', msaa(0)],
  ['通用地表', plain],
  [COLOR, slim],
  ['分段畫特效', part(2)],
  ['連同影子與大氣表', () => ((full = true), () => (full = false))],
];
/** 特效滿天飛的那一刻只量和特效有關的 */
const FIRE: Case[] = [CASES[0], ['特效不分段', part(0)], [COLOR, slim], ['不抗鋸齒', msaa(0)]];
export const probe = {
  list: CASES,
  i: 0,
  at: '',
  out: [] as [string, string[]][],
  size: '',
  start(at: string) {
    this.at = at;
    this.i = 0;
    this.list = at === '轟炸' ? FIRE : CASES;
    WORLDKILN.hold = true; // 每種情況都畫同一刻
    this.out.push([at, []]);
  },
  /** 每幀量一種情況，全部量完回傳 true。一律用這個畫質的完整解析度量，每台才比得起來 */
  step() {
    const c = this.list[this.i++];
    if (!c) {
      WORLDKILN.hold = false;
      resize();
      return true;
    }
    if (this.i === 1) {
      const s = renderer.getDrawingBufferSize(new THREE.Vector2()),
        k = GFX.scale / scale;
      post.size(Math.round(post.rt.width * k), Math.round(post.rt.height * k), s.x, s.y);
      this.size = `${post.rt.width}×${post.rt.height}`;
      shoot(12); // 顯示卡閒著時會降速，先讓它熱起來
    }
    const back = c[1](),
      ms = time();
    back();
    this.out[this.out.length - 1][1].push(`${c[0]} ${ms.toFixed(1)}`);
    return false;
  },
  lines() {
    return this.out.map(([at, L]) => `顯示卡實測・${at}（${this.size}，每張毫秒）：${L.join('、')}`);
  },
};

/** 測試時蓋在最上面的一層：擋住誤觸，最後放報告 */
export const lab = {
  el: null as HTMLElement | null,
  lock: null as { release(): Promise<void> } | null,
  async open() {
    const e = (this.el = document.createElement('section'));
    e.id = 'lab';
    e.innerHTML =
      '<div><h2>測試這台裝置</h2><p role="status"></p><textarea readonly hidden aria-label="測試報告"></textarea>' +
      '<div class="acts"><button data-a="copy" hidden>複製報告</button><button data-a="quit">結束，回到遊戲</button></div></div>';
    document.body.append(e);
    e.querySelector<HTMLElement>('[data-a=quit]')!.onclick = () => location.reload();
    e.querySelector<HTMLElement>('[data-a=copy]')!.onclick = () => this.copy();
    this.say('準備中…');
    try {
      this.lock = await (navigator as any).wakeLock.request('screen');
    } catch {} // 不能保持螢幕亮著的瀏覽器，畫面上已經請玩家偶爾點一下
  },
  say(s: string) {
    if (this.el) $('#lab p').textContent = s;
  },
  tick(sec: number, what: string) {
    this.say(`正在測試：${what}（第 ${Math.floor(sec)} 秒，全程約兩分鐘）。螢幕快暗掉時點一下就好，不要切到別的程式。`);
  },
  done(report: string, note: string) {
    this.lock?.release().catch(() => {});
    if (!this.el) return;
    this.el.className = 'done';
    this.say(note);
    if (!report) return;
    const t = $('#lab textarea') as HTMLTextAreaElement;
    t.hidden = false;
    t.value = report;
    $('#lab [data-a=copy]').hidden = false;
  },
  copy() {
    const t = $('#lab textarea') as HTMLTextAreaElement,
      no = () => {
        t.focus();
        t.select();
        this.say('瀏覽器不允許自動複製，請長按上面的文字，全選後複製。');
      };
    try {
      navigator.clipboard.writeText(t.value).then(() => this.say('已複製，直接貼給 Claude 就可以。'), no);
    } catch {
      no();
    }
  },
};
