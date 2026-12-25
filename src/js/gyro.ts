/* ───────────── 陀螺儀：感測器、權限、歸零鍵 ─────────────
   拇指管大轉身，手腕管微調。角度怎麼算在 src/sim/gyro.ts；這裡負責問權限、聽事件、決定現在該不該用。
   用的地方有三個：環繞（stick.orbit）、飛行（flight.step）、攝影無人機（drone.steer 之後），各自呼叫 look()。
   iPhone 規定 requestPermission() 必須在點擊的當下同步呼叫，所以 ask() 前面不能有任何 await；
   而且每次重新載入都要再問一次，已經開著的人會在第一次點擊時補問。新版 Chrome 也有同一個函式。 */
import * as Sim from '../sim/index';
import { $, TUNE, clamp } from './core';
import { camera } from './render';
import { store } from './store';
import { FOV } from './universe';
import { buzz } from './haptics';
import { late } from './late';
import { map } from './map';
import { ui } from './ui';

type State = '' | 'wait' | 'live' | 'no' | 'none';
const NOTE: Record<State, string> = {
  '': '開啟後，微微轉動手機就能修正瞄準，大轉身還是用拇指。',
  wait: '正在找動作感測器…',
  live: '微微轉動手機就能瞄準。按「歸零」，視角會回到拇指上次擺的方向。',
  no: '瀏覽器沒有給「動作感測」的權限。請到這個網站的設定裡允許，再開一次。',
  none: '這裡收不到動作感測器。請用手機的瀏覽器直接打開遊戲網址，不要從別的 App 裡面開。',
};
const NONE: [number, number] = [0, 0];
const angle = () => screen.orientation?.angle ?? (window as any).orientation ?? 0;
const gate = () => {
  const O = (window as any).DeviceOrientationEvent,
    M = (window as any).DeviceMotionEvent;
  return O?.requestPermission ? O : M?.requestPermission ? M : null;
};

export const gyro = {
  core: new Sim.Gyro(),
  state: '' as State,
  at: 0, // 上一筆資料的時刻
  tm: 0,
  init() {
    // 第一行就要問權限，前面不能插任何東西
    $('#bGyro').onclick = () => {
      const ask = this.ask();
      store.s.gyro = store.s.gyro ? 0 : 1;
      store.mark = '';
      if (store.s.gyro) this.allow(ask);
      else this.stop('');
    };
    $('#bZero').onclick = () => {
      this.core.zero();
      buzz(14);
    };
    this.show();
    if (!store.s.gyro) return;
    if (!gate()) return this.listen();
    // 已經允許過的直接開始；沒有的話，要等到第一次點擊才問得成
    const first = (e: Event) => {
      if (!e.isTrusted) return;
      const ask = this.ask();
      removeEventListener('click', first, true);
      if (store.s.gyro && !this.state) this.allow(ask);
    };
    addEventListener('click', first, true);
    this.ask().then(
      r => {
        if (r !== 'granted' || this.state || !store.s.gyro) return;
        removeEventListener('click', first, true);
        this.listen();
      },
      () => {},
    );
  },
  ask(): Promise<string> {
    return gate()?.requestPermission() || Promise.resolve('granted');
  },
  /** granted＝給了，denied＝拒絕，prompt＝沒有回答：有些瀏覽器照樣送資料，先聽聽看 */
  allow(ask: Promise<string>) {
    this.set('wait');
    ask.then(
      r => {
        if (!store.s.gyro) return;
        if (r === 'denied') this.stop('no');
        else this.listen(r === 'granted' ? 'none' : 'no');
      },
      () => this.stop('no'),
    );
  },
  /** quiet：一直沒有資料的話，要說是哪一種原因 */
  listen(quiet: State = 'none') {
    this.stop('wait');
    this.core.reset();
    addEventListener('devicemotion', this.motion);
    // 一秒內沒有角速度：改聽姿態；再沒有就是這裡拿不到
    this.tm = window.setTimeout(() => {
      if (this.state === 'live') return;
      addEventListener('deviceorientation', this.orient);
      this.tm = window.setTimeout(() => this.state === 'live' || this.stop(quiet), 1200);
    }, 1000);
  },
  stop(s: State) {
    clearTimeout(this.tm);
    removeEventListener('devicemotion', this.motion);
    removeEventListener('deviceorientation', this.orient);
    if (s === 'no') store.s.gyro = 0;
    this.at = 0;
    this.set(s);
  },
  /** 距離上一筆幾秒。中斷過（切出去再回來）就從頭算 */
  gap(e: Event) {
    const d = (e.timeStamp - this.at) / 1000;
    this.at = e.timeStamp;
    if (this.state !== 'live') this.set('live');
    return d > 0 && d < 0.12 ? d : 0;
  },
  motion: (e: DeviceMotionEvent) => {
    const r = e.rotationRate;
    if (r?.alpha == null || r.beta == null) return;
    const dt = gyro.gap(e);
    removeEventListener('deviceorientation', gyro.orient);
    if (dt) gyro.core.rate(r.alpha, r.beta, r.gamma || 0, dt, angle());
  },
  orient: (e: DeviceOrientationEvent) => {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    const dt = gyro.gap(e);
    if (!dt) gyro.core.reset();
    gyro.core.pose(e.alpha, e.beta, e.gamma, dt, angle());
  },
  /** 這一幀視角要多轉多少（弧度，右與下為正）。k：這個鏡頭要乘幾倍；cam：是不是無人機在問 */
  look(rd: number, k = 1, cam = false) {
    if (this.state !== 'live' || ui.on || ui.title || map.on || cam !== !!late.drone.now?.drone.on) return NONE;
    this.core.dead = TUNE.still;
    // 視野越窄（長焦、瞄準）轉得越少，畫面移動的快慢才會一樣
    return this.core.take((Sim.GYRO.gain * TUNE.gyro * k * camera.fov) / FOV, rd);
  },
  /** 環繞時鏡頭總是看著球心，改成繞著星球走；離地越近走越少，準心在地面移動的份量才和轉頭一樣 */
  orbit(rd: number, d: number) {
    return this.look(rd, clamp(d - 1, 0.12, 1.6));
  },
  set(s: State) {
    this.state = s;
    this.show();
  },
  show() {
    const on = !!store.s.gyro,
      b = $('#bGyro');
    b.setAttribute('aria-pressed', on);
    b.textContent = '陀螺儀微調' + (on ? '：開' : '：關');
    $('#gmsg').textContent = NOTE[this.state];
    document.body.classList.toggle('gyro', this.state === 'live');
  },
};
