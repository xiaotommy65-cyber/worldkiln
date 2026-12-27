/* ───────────── 離體攝影無人機 ─────────────
   從機體背後彈出來的自由鏡頭：不動遊戲自己的鏡頭（camera），只在畫圖前後把視角借走一下，所以關掉就回到原樣。
   - tick()：每幀先跑，回傳這一幀世界要走多少時間（凍結與退到遠處時是 0，整個世界停住）。
   - frame()：遊戲算完、開畫之前，把鏡頭與所有遠方天體換到無人機的位置；done()：畫完還原，要拍照也在這裡多畫一張大的。
   - 位置 at 用恆星系座標（和 rig.pos 相同，雙精度），所以能從機體旁一路退到銀河外。
   離星球 60 個半徑以上時，眼前的星球改由遠方行星那一套來畫，和自由飛行遠離時相同。
   運鏡的數學在 src/sim/drone.ts，焦段與時間在 src/data/shots.ts。 */
import SKY_BAKE_FRAG from '../shaders/sky-bake.frag';
import * as THREE from './three';
import { unwind } from './weapons';
import * as Sim from '../sim/index';
import { $, GFX, QUALITY, V3, clamp, sstep } from './core';
import { game, pilot } from './state';
import { NOLOOK, blit, camera, pass, post, renderer, scene } from './render';
import { U, world } from './planet';
import { viewU } from './space';
import { fx } from './fx';
import { store } from './store';
import { tracks } from './tracks';
import { AU, G2W, LY, W2G, cosmos, far, info, rig, skyJob, stars, univ } from './universe';
import { belt } from './belt';
import { comet } from './comet';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { music } from './music';
import { input, reticle } from './input';
import { ember } from './ruin';
import { hud } from './hud';
import { chime, ui } from './ui';
import { map } from './map';
import { advance } from './loop';
import { hand, stick } from './touch';
import { gyro } from './gyro';

const SITE = 'https://xiaotommy65-cyber.github.io/worldkiln/';
const { LENSES, RATES, SHOTS, WIDE } = Sim;
/** 退到幾個星球半徑以外，改用遠方行星的畫法 */
const FAR = 60;
const ZERO = new V3(),
  FWD = new V3(0, 0, -1);
const _a = new V3(),
  _b = new V3(),
  _c = new V3(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ');

/* 銀河的特寫底片：天空那張全景圖放大來看會糊，所以拉遠運鏡時，趁途中一條一條烤一張只含銀河的高解析度圖，到終點淡入 */
const plate = {
  n: GFX === QUALITY.low ? 768 : GFX === QUALITY.mid ? 1280 : 1792,
  k: 0.9, // 半張圖的視角（正切）
  z: new V3(),
  R: 1,
  B: [new V3(), new V3()],
  row: 0,
  rt: null as RT | null,
  bake: null as ShaderMat | null,
  mesh: null as Mesh3 | null,
  make() {
    if (this.mesh) return;
    const v = () => ({ value: new V3() });
    this.bake = pass(
      SKY_BAKE_FRAG,
      { uPos: v(), uW: { value: W2G }, uX: v(), uY: v(), uZ: v() },
      { defines: { PLATE: 1 } },
    );
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: {
          t: { value: null },
          uA: { value: 0 },
          uS: { value: 1 },
          uG: { value: 1 },
          uX: v(),
          uY: v(),
          uZ: v(),
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `uniform vec3 uX,uY,uZ;uniform float uS;varying vec2 q;void main(){q=position.xy;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*(uZ+(uX*q.x+uY*q.y)*uS),1.);gl_Position=p.xyww;}`,
        fragmentShader: `uniform sampler2D t;uniform float uA,uG;varying vec2 q;void main(){vec2 e=smoothstep(vec2(1.),vec2(.8),abs(q));gl_FragColor=vec4(texture2D(t,q*.5+.5).rgb*uG,uA*e.x*e.y);}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 51; // 緊接在天空之後
  },
  /** from：終點（銀河座標，光年）；up：畫面的上方（世界座標） */
  begin(from: V3, up: V3) {
    this.make();
    const n = this.n;
    this.rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false });
    this.row = 0;
    const z = _a.copy(from).negate().applyMatrix3(G2W).normalize(),
      x = _b.crossVectors(z, up).normalize(),
      y = _c.crossVectors(x, z);
    const u = this.bake!.uniforms;
    this.z.copy(z);
    this.B[0].copy(x).multiplyScalar(this.k);
    this.B[1].copy(y).multiplyScalar(this.k);
    u.uZ.value.copy(z);
    u.uX.value.copy(this.B[0]);
    u.uY.value.copy(this.B[1]);
    this.R = from.length();
    this.bake!.uniforms.uPos.value.copy(from).multiplyScalar(1e-3);
    this.mesh!.material.uniforms.t.value = this.rt.texture;
    this.mesh!.material.uniforms.uA.value = 0;
    scene.add(this.mesh!);
  },
  /** 每幀烤一條，全部 N 條 */
  strip(N = 96) {
    if (!this.rt || this.row >= N) return;
    const n = this.n,
      y = Math.floor((this.row * n) / N);
    this.rt.scissorTest = true;
    this.rt.scissor.set(0, y, n, Math.floor(((this.row + 1) * n) / N) - y);
    blit(this.bake, this.rt);
    renderer.setRenderTarget(null);
    this.row++;
  },
  /** 還沒到終點就先跟著銀河中心的方向與遠近擺，和底下的天空對得起來。core：銀河中心的方向；R：離它幾光年 */
  show(core: V3, R: number) {
    if (!this.rt) return;
    const u = this.mesh!.material.uniforms,
      q = _r.setFromUnitVectors(this.z, core),
      x = Math.max(this.R / R, R / this.R);
    u.uZ.value.copy(core);
    u.uX.value.copy(this.B[0]).applyQuaternion(q);
    u.uY.value.copy(this.B[1]).applyQuaternion(q);
    u.uS.value = this.R / R;
    u.uA.value = this.row >= 96 ? sstep(1.5, 1.12, x) : 0;
    u.uG.value = 1 + 0.7 * u.uA.value; // 眼睛慢慢適應黑暗，懸臂變亮
    this.mesh!.visible = u.uA.value > 0;
  },
  end() {
    if (this.mesh) scene.remove(this.mesh);
    this.rt?.dispose();
    this.rt = null;
  },
};

const HTML = `<i class="bar"></i><i class="bar low"></i><div id="cpad"></div>
<div id="cmark"><p><b></b><span></span></p><em>星窯</em></div><p id="csay" role="status"></p>
<div id="cui"><div id="clens"><label for="cmm"><output>35</output>mm</label><div><input id="cmm" type="range" min="0" max="1" step=".002" aria-label="焦段"><p>${LENSES.map(f => `<button data-f="${f}" style="left:${(Sim.lensPos(f) * 100).toFixed(1)}%" aria-label="${f} 毫米">${f}</button>`).join('')}</p></div></div>
<div id="cset"><button data-c="dolly">希區考克</button><button data-c="pull">拉遠到銀河</button><button data-c="wide" aria-pressed="false">寬銀幕</button><button data-c="mark" aria-pressed="true">浮水印</button><button data-c="link">複製星標</button></div>
<div id="cgo"><div role="group" aria-label="時間流速">${RATES.map(([, n, x], i) => `<button data-r="${i}">${n}<small>${x}</small></button>`).join('')}</div><button data-c="home">歸位</button><button id="csnap" data-c="snap">拍照</button></div></div>
<button id="cx" data-c="close">返回 <kbd>Esc</kbd></button>`;

interface Finger {
  x: number;
  y: number;
  x0: number;
  y0: number;
  move: boolean;
}
export const drone = {
  on: false,
  el: null as HTMLElement | null,
  at: new V3(), // 恆星系座標
  off: new V3(), // 相對於 base() 的位置，單位和畫面相同
  un: 1,
  q: new THREE.Quaternion(),
  b: new THREE.Quaternion(), // 水平的基準：彈出那一刻的遊戲鏡頭
  yaw: 0,
  pit: 0,
  ty: 0,
  tp: 0,
  vel: new V3(),
  mm: 35,
  tm: 35, // 焦段的目標
  r: 0,
  bars: false,
  mark: true,
  shot: null as
    | null
    | { id: 'dolly'; o: Sim.DollyZoom; dir: V3; q0: Quat; v: V3 }
    | { id: 'pull'; o: Sim.PullOut; [k: string]: any },
  out: false, // 退到遠處停著
  pop: 1, // 彈出動作 0～1
  snap: null as null | ((b: Blob | null) => void),
  m: new Map<number, Finger>(),
  gap: 0,
  keys: {} as Record<string, boolean>,
  was: { time: 1, fpv: false },
  keep: { p: new V3(), q: new THREE.Quaternion(), r: new V3(), e: new THREE.Quaternion(), fov: 38, f: null as any },
  hid: [] as Obj3[],
  lock: null as any,
  say_: 0,
  file: null as null | { name: string; blob: Blob },
  /** 正在放毀滅重播（replay.ts）：鏡頭、時間與按鍵都歸它，這裡只幫忙畫 */
  film: null as null | { aspect: number; tick(rd: number): number; end(): void; shot(): void },

  /* ── 開與關 ── */
  open() {
    if (this.on || ui.on || ui.title || map.on) return;
    if (!['orbit', 'flight'].includes(rig.mode)) return hud.tip('抵達之後才能放出無人機');
    this.build();
    this.was = { time: game.time, fpv: cockpit.on };
    unwind(); // 放無人機是中斷，不是放手出招
    input.down = input.look = input.boost = input.wb = false;
    input.keys = {};
    hand.m.clear();
    hand.mode = '';
    stick.x = stick.y = 0;
    // 從第一人稱彈出來時，先把機體放回外面看得到的位置
    cockpit.on = false;
    cockpit.k = 0;
    game.time = 1;
    advance(1e-4);
    this.on = true;
    this.keys = {};
    this.m.clear();
    document.body.classList.add('shoot');
    this.el!.hidden = false;
    this.home();
    this.rate(0);
    this.busy(false);
    this.awake();
    chime.play(1.5, 0.08);
    this.say(
      input.touch || matchMedia('(pointer:coarse)').matches
        ? '左邊拖曳移動，右邊拖曳轉向'
        : 'WASD 移動，Q／E 升降，拖曳轉向，滾輪變焦',
    );
  },
  close() {
    if (!this.on) return;
    if (this.film) return this.film.end();
    this.back();
    this.on = false;
    document.body.classList.remove('shoot');
    this.el!.hidden = true;
    game.time = this.was.time;
    cockpit.on = this.was.fpv;
    this.lock?.release?.().catch(() => {});
    this.lock = null;
    chime.play(1.1, 0.06);
  },
  /** 螢幕不要自己暗掉；切出去再回來要重新要一次 */
  awake() {
    if (!this.on || document.hidden || !('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(
      l => {
        if (!this.on) return void l.release();
        this.lock = l;
      },
      () => {},
    );
  },
  build() {
    if (this.el) return;
    const el = (this.el = document.createElement('section'));
    el.id = 'cam';
    el.setAttribute('aria-label', '攝影無人機');
    el.innerHTML = HTML;
    document.body.append(el);
    el.addEventListener('click', (e: any) => {
      const b = e.target.closest('button');
      if (!b) return;
      const { c, r, f } = b.dataset;
      if (r) this.rate(+r);
      else if (f) this.lens(+f);
      else if (c) this.act(c);
      if (e.detail) b.blur(); // 用點的：之後按空白鍵不要又觸發同一顆按鈕
    });
    $('#cmm').addEventListener('input', (e: any) => this.lens(Sim.lensAt(+e.target.value), true));
    const pad = $('#cpad');
    pad.addEventListener('pointerdown', (e: any) => this.down(e));
    pad.addEventListener('pointermove', (e: any) => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, (e: any) => this.up(e));
    pad.addEventListener('contextmenu', (e: any) => e.preventDefault());
    pad.addEventListener(
      'wheel',
      (e: any) => {
        e.preventDefault();
        this.lens(Sim.lensAt(Sim.lensPos(this.tm) - Math.sign(e.deltaY) * 0.05));
      },
      { passive: false },
    );
    // 拍照中鍵盤全部歸無人機，遊戲收不到
    addEventListener('keydown', e => this.on && this.key(e, true), true);
    addEventListener('keyup', e => this.on && this.key(e, false), true);
    addEventListener('blur', () => {
      this.keys = {};
      this.m.clear();
    });
    document.addEventListener('visibilitychange', () => this.awake());
  },
  key(e: KeyboardEvent, on: boolean) {
    const k = e.key.toLowerCase(),
      t = e.target as HTMLElement;
    if (this.film) return;
    e.stopImmediatePropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!on) return void delete this.keys[k];
    if (t.id === 'cmm' && k.startsWith('arrow')) return;
    if ((k === ' ' || k === 'enter') && t.tagName === 'BUTTON') return;
    if (k === ' ') e.preventDefault();
    this.keys[k] = true;
    if (e.repeat) return;
    if (k === 'escape') this.shot || this.out ? this.act('home') : this.close();
    else if (k === ' ') this.rate(this.r ? 0 : 2);
    else if (RATES[+k - 1]) this.rate(+k - 1);
    else if (k === 'k' || k === 'enter') this.act('snap');
  },
  act(c: string) {
    if (c === 'close') this.close();
    else if (c === 'home') {
      this.back();
      this.home();
    } else if (c === 'dolly') this.dolly();
    else if (c === 'pull') this.pull();
    else if (c === 'snap') this.save();
    else if (c === 'link') this.link();
    else if (c === 'wide') this.bars = !this.bars;
    else if (c === 'mark') this.mark = !this.mark;
    this.show();
  },
  say(s: string, sec = 2.6) {
    const e = $('#csay');
    e.textContent = s;
    e.classList.add('on');
    clearTimeout(this.say_);
    this.say_ = window.setTimeout(() => e.classList.remove('on'), sec * 1000);
  },
  rate(i: number) {
    this.r = i;
    this.show();
  },
  lens(f: number, now = false) {
    this.tm = clamp(f, LENSES[0], LENSES[LENSES.length - 1]);
    if (now) this.mm = this.tm;
  },
  busy(on: boolean) {
    this.el!.classList.toggle('busy', on);
  },
  /** 按鈕、浮水印照現況更新 */
  show() {
    const el = this.el!,
      set = (s: string, v: boolean) => $(s).setAttribute('aria-pressed', v);
    el.querySelectorAll<HTMLElement>('[data-r]').forEach(b =>
      b.setAttribute('aria-pressed', String(+b.dataset.r! === this.r)),
    );
    set('#cam [data-c=wide]', this.bars);
    set('#cam [data-c=mark]', this.mark);
    el.classList.toggle('wide', this.bars);
    el.classList.toggle('plain', !this.mark);
    const [a, b] = this.names();
    $('#cmark b').textContent = a;
    $('#cmark span').textContent = b;
  },
  /** 浮水印的兩行字：星名、銀河座標 */
  names() {
    const p = this.hid.length ? this.keep.f : univ.focus, // 退到遠處畫圖時，焦點暫時是空的
      s = univ.star,
      n = (v: number) => v.toFixed(1).replace('-', '−');
    return [info(s).name + (p ? `　${p.name}` : ''), `銀河座標 ${n(s.x)}, ${n(s.y)}, ${n(s.z)} 光年`];
  },

  /* ── 位置 ── */
  /** 環繞時機體停著，位置跟著星球算；飛行時跟著機體一起走 */
  base: () => (rig.mode === 'orbit' && univ.focus ? ZERO : ship.g.position),
  /** 彈到機體斜後方：機體在前景一側，星球在它後面 */
  home() {
    this.shot = null;
    this.out = false;
    gyro.core.base();
    this.un = univ.focus?.R || 1;
    this.b.copy(camera.quaternion);
    this.yaw = this.ty = innerWidth < innerHeight ? -0.1 : -0.26;
    this.pit = this.tp = -0.1;
    this.vel.set(0, 0, 0);
    this.mm = 24;
    this.tm = 35;
    this.pop = 0;
    this.off.copy(this.spot(0)).add(ship.g.position).sub(this.base());
    this.busy(false);
  },
  /** 彈出途中離機體多遠（遊戲鏡頭的方向） */
  spot(x: number) {
    const k = ship.rs * (0.1 + 0.9 * x);
    return new V3((innerWidth < innerHeight ? -0.2 : -0.42) * k, (0.05 + 0.1 * x) * ship.rs, 0.92 * k).applyQuaternion(
      this.b,
    );
  },
  /** 退到遠處或正在運鏡時，直接切回機體旁 */
  back() {
    if (this.out || this.shot?.id === 'pull') {
      plate.end();
      stars.dirty();
      skyJob.row = -1;
      skyJob.at.set(1e9, 0, 0);
      skyJob.update(univ.gal, 0, true);
      this.out = false;
    }
    this.shot = null;
  },
  dolly() {
    if (this.shot || this.out) return;
    const d = _a.copy(this.off).add(this.base()).sub(ship.g.position),
      l = d.length();
    // 主角在畫面上的位置（正切），運鏡時一直釘在那裡
    const v = d.clone().negate().applyQuaternion(_r.copy(this.q).invert());
    this.pop = 1;
    if (v.z > -0.5 * l) return this.say('先把鏡頭轉向機體，再按希區考克');
    this.shot = {
      id: 'dolly',
      o: new Sim.DollyZoom(this.mm, l),
      dir: d.clone().divideScalar(l),
      q0: this.q.clone(),
      v: v.divideScalar(-v.z),
    };
    this.start();
  },
  pull() {
    if (this.shot || this.out) return;
    const f = univ.focus,
      un = this.un,
      P = _a.copy(this.off).add(this.base()),
      s = ship.g.position,
      d = P.clone().sub(s),
      l = d.length(),
      a = d.clone().divideScalar(l),
      n = G2W.elements,
      // 銀河的北方：從盤面上方往下看，螺旋臂才攤得開。機體偏在哪一側就從哪一側出去
      N = new V3(n[3], n[4], n[5]).normalize();
    if (N.dot(a) < 0) N.negate();
    const S = s
        .clone()
        .multiplyScalar(un)
        .add(f ? f.pos : rig.pos),
      end = SHOTS.pull.end * LY,
      g = univ.gal,
      // 出發的方向若會撞進星球，先往上抬
      up = f ? s.clone().normalize() : a.clone(),
      a1 = f && a.dot(up) < 0.35 ? a.clone().addScaledVector(up, 1.4).normalize() : a;
    // 終點移到銀河中心的正上方，再偏一點，看得出是斜的盤面
    const C = new V3(-g.x, 0, -g.z).applyMatrix3(G2W).multiplyScalar(LY),
      E = C.clone().addScaledVector(N, end).addScaledVector(C, -0.9),
      to = E.clone().normalize(),
      from = new V3().copy(E).applyMatrix3(W2G).divideScalar(LY).add(g);
    this.pop = 1;
    this.shot = {
      id: 'pull',
      o: new Sim.PullOut(this.mm, l * un, E.length(), un, 40 * AU, LY),
      S,
      a,
      a1,
      to,
      q0: this.q.clone(),
      F: FWD.clone().applyQuaternion(this.q),
      t: 0,
      d: l * un,
      v: 0,
    };
    plate.begin(from, new V3(0, 1, 0).applyQuaternion(this.q));
    this.start();
  },
  start() {
    this.busy(true);
    this.say('點一下畫面可以停', 1.8);
  },
  /** 運鏡結束或被點掉 */
  stop(done: boolean) {
    const s = this.shot;
    this.busy(false);
    if (s?.id === 'pull' && !done) {
      this.back();
      return this.home();
    }
    this.shot = null;
    if (s?.id === 'pull') {
      this.out = true;
      this.b.copy(this.q);
      this.ty = this.tp = this.yaw = this.pit = 0;
      this.say('按「歸位」回到機體旁');
    }
    this.tm = this.mm;
  },

  /* ── 每一幀 ── */
  tick(rd: number) {
    // 時間：看的是無人機自己的檔位，拍照中敵人打不到你
    game.time = 1;
    pilot.inv = Math.max(pilot.inv, 1);
    if (this.film) return this.film.tick(rd);
    const S = this.shot,
      e = (r: number) => 1 - Math.exp(-rd * r),
      still = this.out || S?.id === 'pull',
      dt = still ? 0 : rd * RATES[this.r][0];
    const un = univ.focus?.R || 1;
    if (un !== this.un) {
      this.off.multiplyScalar(this.un / un); // 進出星球範圍時，畫面的單位會換
      this.un = un;
    }
    if (S?.id === 'pull') this.recede(S, rd);
    else {
      if (S) {
        const { f, d, done } = S.o.step(rd);
        this.mm = f;
        this.off.copy(S.dir).multiplyScalar(d).add(ship.g.position).sub(this.base());
        // 視角變窄時，同樣的畫面位置對應更小的夾角，所以鏡頭要跟著補轉一點
        const k = S.o.f0 / f;
        this.b
          .copy(S.q0)
          .multiply(_q.setFromUnitVectors(_b.set(S.v.x * k, S.v.y * k, -1).normalize(), _c.copy(S.v).normalize()));
        this.yaw = this.pit = this.ty = this.tp = 0;
        if (done) this.stop(true);
      } else if (!this.out) {
        if (this.pop < 1) {
          this.pop = Math.min(1, this.pop + rd / 1.1);
          const x = 1 - Math.pow(1 - this.pop, 3);
          this.off.copy(this.spot(x)).add(ship.g.position).sub(this.base());
        }
        this.steer(rd);
      }
      if (!S) {
        // 陀螺儀當望遠鏡：直接跟手，不經過拖曳的緩動；焦段越長轉越少，直拿橫拿一樣
        const [x, y] = gyro.look(rd, Sim.lensFov(this.mm, 1) / camera.fov, true),
          p = clamp(this.tp - y, -1.52, 1.52);
        this.ty -= x;
        this.yaw -= x;
        this.pit += p - this.tp;
        this.tp = p;
      }
      if (!S) this.mm *= Math.pow(this.tm / this.mm, e(9));
      this.yaw += (this.ty - this.yaw) * e(11);
      this.pit += (this.tp - this.pit) * e(11);
      this.q.copy(this.b).multiply(_q.setFromEuler(_e.set(this.pit, this.yaw, 0)));
      if (!this.out) {
        this.solid();
        this.place();
      }
    }
    const r = $('#cmm');
    if (document.activeElement !== r || S) r.value = Sim.lensPos(this.mm);
    hud.set('#clens output', String(Math.round(this.mm)));
    if (!dt) music.update(rd);
    return dt;
  },
  place() {
    const f = univ.focus;
    this.at
      .copy(this.off)
      .add(this.base())
      .multiplyScalar(this.un)
      .add(f ? f.pos : rig.pos);
  },
  /** 搖桿與按鍵：離東西越近走越慢 */
  steer(rd: number) {
    const k = this.keys,
      ax = (a: string, b: string) => (k[a] ? 1 : 0) - (k[b] ? 1 : 0),
      v = _a.set(ax('d', 'a'), ax('e', 'q'), ax('s', 'w'));
    for (const o of this.m.values())
      if (o.move) {
        v.x += clamp((o.x - o.x0) / 64, -1, 1);
        v.z += clamp((o.y - o.y0) / 64, -1, 1);
      }
    if (v.lengthSq() > 1) v.normalize();
    if (v.lengthSq() > 0.01) this.pop = 1;
    const P = _b.copy(this.off).add(this.base()),
      near = Math.min(P.distanceTo(ship.g.position), univ.focus ? P.length() - 0.9 : 30);
    v.multiplyScalar(clamp(near, 0.25 * ship.rs, 12) * (k.shift ? 3 : 1.1)).applyQuaternion(this.q);
    this.vel.lerp(v, 1 - Math.exp(-rd * 5));
    this.off.addScaledVector(this.vel, rd);
  },
  /** 不鑽進地面與機體，也不要飛太遠 */
  solid() {
    const B = this.base(),
      P = _b.copy(this.off).add(B),
      s = ship.g.position,
      r = 0.16 * ship.rs,
      d = P.distanceTo(s);
    if (this.pop >= 1 && d < r) P.sub(s).setLength(r).add(s);
    if (univ.focus && game.mode !== 'dead' && P.length() < 1.02) P.setLength(1.02);
    if (P.distanceTo(s) > 45) P.sub(s).setLength(45).add(s);
    this.off.copy(P).sub(B);
  },
  /** 拉遠運鏡的這一幀 */
  recede(S: any, rd: number) {
    const o = S.o as Sim.PullOut,
      { d, f, out, aim, done } = o.step(rd),
      s = univ.focus,
      un = this.un;
    S.t += rd;
    S.v = rd > 0 ? (d - S.d) / rd : 0;
    S.d = d;
    this.mm = f;
    const dir = _a
      .copy(S.a)
      .lerp(S.a1, sstep(o.d0, o.d0 * 2.5, d))
      .normalize()
      .lerp(S.to, out)
      .normalize();
    this.at.copy(S.S).addScaledVector(dir, d);
    if (s) {
      const c = _b.copy(this.at).sub(s.pos);
      if (c.length() < 1.05 * un) this.at.copy(s.pos).add(c.setLength(1.05 * un));
    }
    // 視線：機體 → 星球 → 恆星 → 銀河中心。遠近差太多，不能內插位置，只能內插方向
    const g = univ.star,
      core = _c.set(-g.x, -g.y, -g.z).applyMatrix3(G2W).multiplyScalar(LY).sub(this.at),
      R = core.length() / LY,
      look = new V3().copy(S.S).sub(this.at).normalize();
    core.normalize();
    if (s) look.lerp(_b.copy(s.pos).sub(this.at).normalize(), aim[0]).normalize();
    look.lerp(_b.copy(this.at).negate().normalize(), aim[1]).normalize().lerp(core, aim[2]).normalize();
    // 每幀只轉「剛好夠」的角度，不靠固定的上方，所以翻到銀河上空也不會突然打轉
    S.q0.premultiply(_q.setFromUnitVectors(S.F, look));
    S.F.copy(look);
    if (S.t === rd) S.lag = this.q.clone().multiply(_r.copy(S.q0).invert()); // 一開始鏡頭不一定正對機體，慢慢轉正
    this.q
      .copy(S.q0)
      .premultiply(_r.identity().slerp(S.lag, 1 - sstep(0, 3, S.t)))
      .normalize();
    plate.strip();
    plate.show(core, R);
    $('#csay').textContent = `離本艦 ${hud.dist(d)}`;
    $('#csay').classList.add('on');
    clearTimeout(this.say_);
    if (done) this.stop(true);
  },

  /* ── 畫面 ── */
  frame(cam: THREE.PerspectiveCamera, rd: number) {
    const K = this.keep,
      f = univ.focus,
      un = f ? f.R : 1,
      l = _a.copy(this.at).sub(f ? f.pos : rig.pos),
      away = l.length() > FAR * un;
    K.p.copy(camera.position);
    K.q.copy(camera.quaternion);
    K.r.copy(rig.pos);
    K.fov = camera.fov;
    K.f = f;
    cam.aspect = this.film?.aspect || innerWidth / innerHeight;
    cam.fov = camera.fov = Sim.lensFov(this.mm, cam.aspect);
    camera.quaternion.copy(this.q);
    reticle.visible = false;
    if (away) {
      if (f) far.mark({ seat: f.seat, st: { dead: game.mode === 'dead', integrity: game.integrity } });
      univ.focus = null;
      camera.position.set(0, 0, 0);
      const keep = new Set<Obj3>(cosmos);
      if (plate.mesh) keep.add(plate.mesh);
      keep.add(tracks.mesh);
      if (this.at.length() < 900 * AU) keep.add(belt.far).add(comet.mesh);
      this.hid = scene.children.filter(o => o.visible && !keep.has(o));
      for (const o of this.hid) o.visible = false;
    } else camera.position.copy(l).divideScalar(un);
    rig.pos.copy(this.at);
    univ.place();
    const g = univ.galOf(),
      v = _b.set(0, 0, 0);
    if (this.shot?.id === 'pull')
      v.copy(this.at)
        .normalize()
        .multiplyScalar(this.shot.v / LY)
        .applyMatrix3(W2G);
    viewU.uB.value = 0;
    this.res(post.rt.height);
    stars.update(g, v);
    skyJob.update(g, rd);
    // 鏡頭。近裁面跟著離東西多近縮小，貼著機體拍才不會切掉
    cam.position.copy(camera.position);
    cam.quaternion.copy(this.q);
    cam.view = null;
    cam.near = away
      ? 0.05
      : clamp(
          Math.min(
            (camera.position.distanceTo(ship.g.position) - 0.2 * ship.rs) * 0.4,
            f ? (camera.position.length() - 1) * 0.3 : 1,
          ),
          0.004,
          0.05,
        );
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // 照遊戲鏡頭算好的東西，換成從這裡看
    world.getWorldQuaternion(_q);
    U.uCam.value.copy(camera.position).applyQuaternion(_r.copy(_q).invert());
    K.e.copy(ember.quaternion);
    if (ember.visible) ember.quaternion.copy(this.q);
    const C = post.comp.uniforms,
      live = this.film || this.r;
    C.uFlash.value.copy(fx.flash).multiplyScalar(this.film ? 0.8 : live ? 0.5 : 0);
    C.uCA.value *= live ? 1 : 0;
    C.uHush.value.z = 0;
    C.uPinch.value.w = C.uCut.value.w = C.uGlass.value.y = 0;
    const L = C.uLens.value as V4[];
    U.uBH.value.forEach((h: V4, i: number) => {
      if (h.w <= 0 || away) return void (L[i].w = 0);
      const p = _b.set(h.x, h.y, h.z).applyQuaternion(_q),
        d = p.distanceTo(camera.position);
      p.project(cam);
      L[i].set(
        p.x * 0.5 + 0.5,
        p.y * 0.5 + 0.5,
        (0.05 * h.w) / (2 * d * Math.tan((cam.fov * Math.PI) / 360)),
        p.z < 1 ? 1 : 0,
      );
    });
    if (away) this.grade();
  },
  /** 遠離星球後，調色回到中性 */
  grade() {
    const g = post.comp.uniforms.uGrade.value;
    g.x += (NOLOOK.con - g.x) * 0.12;
    g.y += (NOLOOK.sat - g.y) * 0.12;
  },
  /** 星點的大小照畫面高度算。full：這張圖若涵蓋整個畫面會有多高 */
  res(full: number) {
    viewU.uRes.value.set(post.rt.width, post.rt.height);
    viewU.uPx.value = Math.max(1, full / 850);
  },
  done(cam: THREE.PerspectiveCamera) {
    if (this.snap) this.print(cam);
    this.film?.shot();
    const K = this.keep;
    camera.position.copy(K.p);
    camera.quaternion.copy(K.q);
    camera.fov = K.fov;
    rig.pos.copy(K.r);
    univ.focus = K.f;
    ember.quaternion.copy(K.e);
    for (const o of this.hid) o.visible = true;
    this.hid.length = 0;
  },

  /* ── 拍照 ── */
  /** 畫面上要留下的範圍：開寬銀幕時只取中間那一條 */
  crop(W = innerWidth, H = innerHeight) {
    if (!this.bars) return [0, 0, W, H];
    const h = Math.min(H, W / WIDE),
      w = Math.min(W, h * WIDE);
    return [(W - w) / 2, (H - h) / 2, w, h];
  },
  /** 同一個瞬間用高解析度重畫一次，畫完立刻把畫布換回原本大小，所以螢幕上看不出來 */
  print(cam: THREE.PerspectiveCamera) {
    const cb = this.snap!;
    this.snap = null;
    const [x, y, w, h] = this.crop(),
      long = Math.min(GFX === QUALITY.low ? 1920 : 2560, renderer.capabilities.maxTextureSize),
      k = long / Math.max(w, h),
      W = Math.round(w * k),
      H = Math.round(h * k),
      s0 = renderer.getSize(new THREE.Vector2()),
      r0 = renderer.getPixelRatio(),
      p0 = [post.rt.width, post.rt.height],
      b0 = renderer.getDrawingBufferSize(new THREE.Vector2()),
      C = post.comp.uniforms,
      sharp = C.uSharp.value,
      out = document.createElement('canvas'),
      g = out.getContext('2d');
    out.width = W;
    out.height = H;
    renderer.setDrawingBufferSize(W, H, 1);
    post.size(W, H, W, H);
    this.res(innerHeight * k);
    cam.setViewOffset(innerWidth, innerHeight, x, y, w, h);
    C.uMB.value = 0;
    C.uSharp.value = 0.16;
    post.render(scene, cam, 0);
    g?.drawImage(renderer.domElement, 0, 0);
    // 還原
    renderer.setDrawingBufferSize(s0.x, s0.y, r0);
    post.size(p0[0], p0[1], b0.x, b0.y);
    this.res(post.rt.height);
    cam.view = null;
    cam.updateProjectionMatrix();
    C.uSharp.value = sharp;
    post.render(scene, cam, 0);
    if (!g) return cb(null);
    if (this.mark) this.stamp(g, W, H);
    out.toBlob(cb, 'image/png');
  },
  stamp(g: CanvasRenderingContext2D, W: number, H: number) {
    const u = Math.min(W, H * 1.6) / 60,
      [a, b] = this.names(),
      F = (s: string) => getComputedStyle(document.documentElement).getPropertyValue(s) || 'sans-serif',
      m = u * 1.7;
    g.fillStyle = '#f1f5f4';
    g.shadowColor = 'rgba(0,0,0,.75)';
    g.shadowBlur = u * 0.5;
    g.textBaseline = 'alphabetic';
    g.font = `${u * 1.35}px ${F('--head')}`;
    g.fillText(a, m, H - m - u * 1.15);
    g.textAlign = 'right';
    g.fillText('星窯', W - m, H - m);
    g.textAlign = 'left';
    g.globalAlpha = 0.78;
    g.font = `${u * 0.82}px ${F('--txt')}`;
    g.fillText(b, m, H - m);
    g.globalAlpha = 1;
  },
  async save() {
    if (this.snap) return;
    const flash = $('#cpad');
    flash.classList.remove('click');
    void flash.offsetWidth;
    flash.classList.add('click');
    chime.play(1.9, 0.12);
    const blob = await new Promise<Blob | null>(r => (this.snap = r));
    if (!blob) return this.say('這個瀏覽器存不了圖片');
    const t = new Date(),
      z = (n: number) => String(n).padStart(2, '0'),
      name = `worldkiln-${t.getFullYear()}${z(t.getMonth() + 1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}${z(t.getSeconds())}.png`;
    this.file = { name, blob };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    this.say('照片已存到下載資料夾');
  },
  /** 這顆星的網址。在正式網站上用目前的網址，其他地方（單檔版、試玩頁）一律給正式網站 */
  url() {
    const L = location,
      own = L.protocol === 'https:' && window.top === window.self,
      p = univ.focus || univ.near?.p;
    return (own ? L.origin + L.pathname : SITE) + Sim.starQuery(univ.star, univ.planets.indexOf(p));
  },
  link() {
    const s = this.url(),
      ok = () => this.say('已複製，別人打開就會直接到這顆星'),
      // 不准用剪貼簿時退回舊方法；再不行就把網址攤出來給人自己複製
      old = () => {
        const i = document.createElement('textarea');
        i.value = s;
        this.el!.append(i);
        i.select();
        const y = document.execCommand('copy');
        i.remove();
        y ? ok() : this.say(s, 12);
      };
    if (navigator.clipboard) navigator.clipboard.writeText(s).then(ok, old);
    else old();
  },

  /* ── 手指與滑鼠：左半邊移動、右半邊轉向；滑鼠一律轉向。同一邊兩指開合是變焦 ── */
  down(e: PointerEvent) {
    e.preventDefault();
    (document.activeElement as HTMLElement)?.blur?.();
    if (this.shot) return this.stop(false);
    $('#cpad').setPointerCapture(e.pointerId);
    const t = e.pointerType === 'touch';
    this.m.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      move: t && !this.out && e.clientX < innerWidth * 0.45,
    });
    this.gap = this.span();
    if (this.gap) for (const o of this.m.values()) o.move = false;
  },
  /** 兩指都在同一邊才算開合 */
  span() {
    const L = [...this.m.values()];
    return L.length === 2 && L[0].move === L[1].move ? Math.hypot(L[0].x - L[1].x, L[0].y - L[1].y) : 0;
  },
  move(e: PointerEvent) {
    const o = this.m.get(e.pointerId);
    if (!o) return;
    const x = e.clientX - o.x,
      y = e.clientY - o.y;
    o.x = e.clientX;
    o.y = e.clientY;
    if (Math.hypot(o.x - o.x0, o.y - o.y0) > 6) this.busy(true);
    const g = this.span();
    if (g && this.gap) {
      if (g > 20 && this.gap > 20) this.lens((this.tm * g) / this.gap, true);
      this.gap = g;
      return;
    }
    if (o.move) return;
    // 景物黏著手指走，所以長焦時自動變慢
    const k = ((Sim.lensFov(this.mm, innerWidth / innerHeight) * Math.PI) / 180 / innerHeight) * (store.s.inv ? -1 : 1);
    gyro.core.mark();
    this.ty += x * k;
    this.tp = clamp(this.tp + y * k, -1.52, 1.52);
  },
  up(e: PointerEvent) {
    this.m.delete(e.pointerId);
    this.gap = this.span();
    if (!this.m.size && !this.shot) this.busy(false);
  },
};
