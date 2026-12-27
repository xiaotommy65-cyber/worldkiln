/* ───────────── 機甲頭盔的內部顯示 ─────────────
   第一人稱的另一種：臉前面是一整片會顯示東西的面罩。線條全部是一個網格、一次繪圖，畫在最後的畫布上，
   所以 3D 降解析度時線條依然銳利；文字是一般網頁文字（#helm），跟著同一組位置走。
   每一組離眼睛遠近不同，轉頭時落後的程度也不同，才有前後層次；準心與鎖定框要準，永遠不落後。
   數字都是真的：速度、離地高度、護盾、推進、星球完整度、目標距離。面罩的外殼與閉合的兩片甲在 cockpit.ts。 */
import * as THREE from './three';
import HELM_VERT from '../shaders/helm.vert';
import HELM_FRAG from '../shaders/helm.frag';
import { $, CALM, PI, TAU, V3, clamp, lerp, sstep } from './core';
import { bus } from './bus';
import { game } from './state';
import { eye, renderer } from './render';
import { rig, univ } from './universe';
import { motion } from './motion';
import { flight } from './flight';
import { foes } from './foes';
import { charger } from './weapons';
import { ship } from './ship';
import { sfx } from './sound';
import { aimAt, input, mid } from './input';
import { LOW, TALL, ui } from './ui';
import { hud } from './hud';
import { suit } from './suit';
import { clock } from './loop';

const KIND: Record<string, string> = {
  jet: '攔截機',
  mech: '敵方機甲',
  swarm: '蜂群機',
  boat: '飛彈艇',
  aegis: '護盾艦',
  seeker: '飛彈',
  gen: '護盾產生器',
  eng: '引擎',
  turA: '砲塔',
  turB: '砲塔',
  core: '主砲核心',
};
/** 組：整片、準心、大環、左尺、右尺、目標、引線、星球、刻度環、護盾、推進、咬住那一刻的波紋 */
const enum G {
  all,
  dot,
  ring,
  left,
  right,
  target,
  lead,
  globe,
  sky,
  shield,
  thrust,
  bite,
}
/** 線條的顏色。全部同一個淺藍白看久會累，所以配比大約六成湛藍、三成骨白與鈦、一成橘：湛藍是主角，骨白與鈦當骨架，橘只點在準心、對準齒與血量 */
const enum C {
  bone,
  ice,
  amber,
  steel,
  fire,
}
/** 會動的數值 */
const enum V {
  iris,
  shield,
  charge,
  t0,
  t1,
  t2,
  whole,
  hp,
  scan,
  turn,
  back,
  speed,
  high,
  spin,
  anti,
}
const N = 12,
  REST = 0.5,
  deg = PI / 180;
/** 啟動：面罩幾秒闔上、全黑到幾秒、螢幕幾秒打開、線條從幾秒開始畫 */
export const SUIT = { shut: 0.34, dark: 0.44, open: 0.5, draw: 0.62, len: 1.05 };

export const helm = new (class {
  /** 啟動到第幾秒；大於 9 表示已經就緒 */
  t = 99;
  /** 顯示的濃淡 */
  k = 0;
  private m = 0;
  private quick = false;
  /** 下次亮起要不要從闔上面罩開始 */
  fresh = true;
  private away = 99;
  private jolt = 0;
  private was = 1;
  private scan = 9;
  private turn = 0;
  private stir = 0;
  private spin = 0;
  /** 主環多亮：轉頭、開火、蓄力、鎖定時亮起來，放著就退下去 */
  private live = 0;
  private vel = 0;
  private hi = 0;
  private p0 = new V3();
  private q0 = new THREE.Quaternion();
  private key = '';
  private R = 120;
  private X = 180;
  private out = 180;
  private dim = 1;
  /** 用到才全亮：護盾、推進、速度與高度、完整度各亮多少。主環、護盾弧、推進弧平常留著淡淡一圈（REST），那是頭盔的靈魂，不要整個收掉 */
  see = { shield: 0, thrust: 0, move: 0, whole: 0 };
  private hold = { shield: 0, thrust: 0, move: 0 };
  private lock: any = null;
  private got = 0;
  private el: any = null;
  private _v = new V3();
  private _q = new THREE.Quaternion();
  private _m = new THREE.Matrix4();
  private mem = new Map<any, string>();
  private cam = new THREE.Camera();
  private sc = new THREE.Scene();
  private v4 = () => Array.from({ length: N }, () => new THREE.Vector4());
  u = {
    uG: { value: this.v4() },
    uR: { value: this.v4() },
    uH: { value: new Float32Array(N) },
    uV: { value: new Float32Array(16) },
    uJ: { value: 0 },
    uTime: { value: 0 },
    uS: { value: new THREE.Vector2(1, 1) },
    uMid: { value: new THREE.Vector2() },
    uDp: { value: 1 },
    uVP: { value: new THREE.Matrix4() },
    uM: { value: [0, 1, 2].map(() => new THREE.Matrix3()) },
  };
  mesh = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: HELM_VERT,
      fragmentShader: HELM_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  init() {
    this.mesh.frustumCulled = false;
    this.sc.add(this.mesh);
    // 三圈刻度環：星系的水平面、斜躺的一圈、直立的一圈
    const e = new THREE.Euler();
    [
      [0, 0, 0],
      [0.42, 0.5, 0],
      [PI / 2, 0, 0.9],
    ].forEach(([x, y, z], i) =>
      this.u.uM.value[i].setFromMatrix4(this._m.makeRotationFromEuler(e.set(x, y, z, 'YXZ'))),
    );
    const d = document.createElement('div');
    d.id = 'helm';
    d.className = 'hud';
    d.setAttribute('aria-hidden', 'true');
    const row = (id: string, n: string) => `<p id="${id}"><b></b><span>${n}</span></p>`;
    d.innerHTML =
      row('hSpd', '公里/秒') + row('hAlt', '公里高') + row('hShd', '護盾') + '<p id="hTgt"><b></b><span></span></p>';
    $('#foe').before(d);
    this.el = Object.fromEntries(['hSpd', 'hAlt', 'hShd', 'hTgt'].map(k => [k, d.querySelector('#' + k)]));
    this.el.box = d;
    bus.on('warp.end', () => (this.scan = 0));
    bus.on('ship.morph', () => (this.fresh = true));
    bus.on('ship.dash', () => (this.stir = 1));
  }
  /** 戴上：full 是完整的面罩閉合；只是從斬擊、選單回來就快快亮起 */
  don(full: boolean) {
    this.quick = !full || CALM;
    this.t = this.quick ? SUIT.draw : 0;
    this.scan = this.quick ? 9 : -SUIT.draw - 0.35;
    if (full) sfx.play('rack', { gain: 0.5, rate: 0.8, prio: true });
  }
  /** 面罩闔了多少（0 開、1 闔上），畫面全黑後兩片甲就收掉 */
  get shut() {
    return this.t < SUIT.dark ? sstep(0, SUIT.shut, this.t) ** 2 : 0;
  }
  private say(e: any, s: string) {
    if (this.mem.get(e) !== s) e.textContent = s;
    this.mem.set(e, s);
  }
  private put(e: any, x: number, y: number, ry: number, o: number) {
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) perspective(900px) rotateY(${(ry / deg).toFixed(1)}deg)`;
    e.style.opacity = o.toFixed(2);
  }
  /** 每幀：on 是頭盔視角正在顯示，lag 是頭往哪邊晃 */
  update(rd: number, on: boolean, lag: [number, number]) {
    if (on && this.k === 0 && this.away > 0.05) {
      this.don(this.fresh);
      this.fresh = false;
      this.away = 0;
    }
    const e = this.el;
    this.k = clamp(this.k + (on ? rd : -rd) * 6, 0, 1);
    if (document.body.classList.contains('helm') !== on) document.body.classList.toggle('helm', on);
    if (!this.k) {
      this.away += rd;
      e.box.style.display = 'none';
      this.vel = 0;
      this.p0.set(0, 0, 0);
      return;
    }
    e.box.style.display = '';
    if (this.t < SUIT.dark && this.t + rd >= SUIT.dark && !this.quick)
      sfx.play('dash', { gain: 0.3, rate: 1.5, prio: true });
    this.t += rd;
    this.scan += rd;
    const c = this.u,
      U = c.uV.value,
      f = univ.focus,
      cam = eye.cam,
      W = innerWidth,
      H = innerHeight,
      [mx, my] = mid(),
      [ax, ay] = aimAt(),
      see = !ui.on && !ui.title && !document.body.classList.contains('over'),
      fly = rig.mode === 'flight' || rig.mode === 'orbit',
      m = this.k * (see ? 1 : 0),
      boot = clamp((this.t - SUIT.draw) / (this.quick ? 0.4 : SUIT.len), 0, 1),
      count = sstep(0.1, 1, boot);
    this.m = m;
    this.build();
    // 受擊：畫面錯位一下
    const sh = ship.shield ?? 1;
    if (sh < this.was - 0.004) this.jolt = Math.min(1, this.jolt + 0.35 + (this.was - sh) * 2);
    this.was = sh;
    this.jolt = Math.max(0, this.jolt - rd * 2.6);
    c.uJ.value = CALM ? 0 : this.jolt * this.jolt + (ship.stun > 0 ? 0.5 : 0) + (this.t < SUIT.draw + 0.12 ? 0.5 : 0);
    // 轉頭：環與刻度跟著轉，停下來就淡掉
    const dq = Math.min(1, Math.abs(this.q0.dot(cam.quaternion))),
      om = rd > 0 ? (2 * Math.acos(dq)) / rd : 0;
    this.q0.copy(cam.quaternion);
    this.stir += (clamp(om * 1.4, 0, 1) - this.stir) * (1 - Math.exp(-rd * (om * 1.4 > this.stir ? 9 : 1.6)));
    this.turn += (motion.yaw.x * 0.5 + 0.02) * rd;
    this.spin += rd * 0.9;
    // 真的速度與高度：鏡頭在這個星系走了多遠
    if (f) {
      const p = this._v.copy(cam.position).multiplyScalar(f.R);
      if (rd > 0 && this.p0.lengthSq()) {
        const v = (p.distanceTo(this.p0) / rd) * 6371;
        if (v < 6e6) this.vel += (v - this.vel) * (1 - Math.exp(-rd * 5));
      }
      this.p0.copy(p);
      this.hi = Math.max(0, cam.position.length() - 1) * f.R;
    } else {
      this.p0.set(0, 0, 0);
      this.vel = rig.vel.length() * 6371;
    }
    // 數值
    const Q = charger(),
      ch = Q.on && !Q.tap;
    U[V.iris] = this.quick ? 1 : clamp((this.t - SUIT.dark) / SUIT.open, 0, 1);
    U[V.shield] = sh * count;
    U[V.charge] = ch ? Q.e / 3 : 0;
    for (let i = 0; i < 3; i++) U[V.t0 + i] = clamp(flight.qn - i, 0, 1) * count;
    U[V.whole] = (f ? clamp(game.integrity / 100, 0, 1) : 0) * count;
    U[V.scan] = clamp(this.scan / 1.5, 0, 1);
    U[V.turn] = this.turn;
    U[V.back] = -this.turn * 1.7;
    U[V.spin] = this.spin;
    U[V.anti] = -this.spin * 0.6;
    U[V.speed] = -Math.log10(1 + this.vel) * 10;
    U[V.high] = -Math.log10(1 + this.hi * 6371) * 10;
    // 各組的位置：頭往左轉，近的那層往右飄多一點
    const lx = clamp(-lag[0] * 900, -46, 46),
      ly = clamp(lag[1] * 700, -34, 34),
      drift = CALM ? 0 : 1,
      wx = Math.sin(clock * 0.7) * 1.2 * drift,
      wy = Math.sin(clock * 0.93 + 1) * 1.4 * drift,
      tilt = clamp(motion.lean.x * 0.16 + (rig.wr || 0) * 0.3, -0.35, 0.35) * drift,
      grow = 1 + (1 - boot) * 0.18,
      set = (g: G, x: number, y: number, s: number, a: number, rx = 0, ry = 0, rz = 0, b = boot) =>
        this.lay(g, x, y, s, a, rx, ry, rz, b),
      low = sh < 0.34 || ship.stun > 0 ? 1 : 0,
      busy = foes.lock ? 0.75 : 1, // 咬住目標時，大環讓開一點
      show = this.quick ? 0 : 1 - sstep(1.3, 2.3, this.t), // 開機時整套亮一遍，之後收起來
      S = this.see,
      linger = (k: 'shield' | 'thrust' | 'move', on: boolean, s: number) => {
        this.hold[k] = on ? s : Math.max(0, this.hold[k] - rd);
        S[k] += ((this.hold[k] > 0 ? 1 : show) - S[k]) * (1 - Math.exp(-rd * 9));
      };
    linger('shield', sh < 0.995 || this.jolt > 0.02, 1.2);
    linger('thrust', flight.qn < 2.98, 0.6);
    linger('move', rig.mode === 'flight' && this.vel > 60, 1.5);
    S.whole += ((suit.hurt > 0 ? 1 : game.integrity < 99.9 ? 0.45 : show) - S.whole) * (1 - Math.exp(-rd * 6));
    const act = Math.max(this.stir, ch || input.down ? 1 : 0, foes.lock ? 0.8 : 0);
    this.live += (act - this.live) * (1 - Math.exp(-rd * (act > this.live ? 12 : 2.5)));
    set(G.all, mx, my, 1, !this.quick && this.t < SUIT.dark + SUIT.open && this.t > SUIT.shut ? 1 : 0, 0, 0, 0, 1);
    set(G.dot, ax, ay, 1, m * (fly && (input.touch || input.over) ? 0.95 : 0));
    set(
      G.ring,
      mx + lx * 0.45 + wx,
      my + ly * 0.45 + wy,
      grow,
      m * this.dim * lerp(REST, 0.95, Math.max(show, this.live)),
      0,
      lx * 0.003,
      tilt,
    );
    // 星球在畫面上多大：左右的尺往外讓；直向手機沒有地方讓，看得到整顆星球時只留數字
    const D = f && game.mode === 'play' ? cam.position.length() : 0,
      px = H / 2 / Math.tan((cam.fov * PI) / 360),
      limb = D > 1.6 ? px / Math.sqrt(D * D - 1) : 0,
      ga = sstep(1.6, 2.1, D),
      tall = TALL.matches;
    this.out +=
      ((tall ? this.X : clamp(limb + 64, this.X, W * (LOW.matches ? 0.262 : 0.33))) - this.out) *
      (1 - Math.exp(-rd * 6));
    this.dim += (busy - this.dim) * (1 - Math.exp(-rd * 7));
    const X = this.out,
      tx = lx + wx * 1.6,
      ty = ly + wy * 1.6;
    set(G.left, mx - X + tx, my + ty, 1, m * 0.85 * Math.max(show, S.move * 0.8) * (tall ? 1 - ga : 1), 0, 0.5);
    set(G.right, mx + X + tx, my + ty, 1, m * 0.85 * Math.max(show, S.move * 0.8) * (tall ? 1 - ga : 1), 0, -0.5);
    set(G.sky, 0, 0, 1, m * 0.3 * this.stir);
    for (const [g, a] of [
      [G.shield, S.shield],
      [G.thrust, S.thrust],
    ] as const)
      set(g, mx + lx * 0.45 + wx, my + ly * 0.45 + wy, grow, m * lerp(REST, 0.95, a), 0, lx * 0.003, tilt);
    c.uH.value[G.shield] += (low - c.uH.value[G.shield]) * 0.2;
    // 星球：外緣一圈刻度是完整度；剛抵達時掃描一遍
    if (limb) {
      const v = this._v.set(0, 0, 0).project(cam);
      set(
        G.globe,
        (v.x * 0.5 + 0.5) * W,
        (0.5 - v.y * 0.5) * H,
        limb,
        v.z < 1 ? m * ga * 0.62 * (this.scan < 1.5 ? 1 : Math.max(S.whole, 0.3)) : 0,
      );
      c.uH.value[G.globe] = game.integrity < 50 ? 1 : 0;
    } else set(G.globe, 0, 0, 1, 0);
    // 文字
    const o = m * sstep(0.35, 0.7, boot),
      R = this.R,
      ty2 = LOW.matches ? my + ty - 92 : tall ? Math.min(my + ty + lerp(74, 140, ga), H - 350) : my + ty + 118,
      sp = this.vel * count,
      km = this.hi * 6371 * count,
      big = (v: number) =>
        v < 1e4 ? Math.round(v).toLocaleString('zh-TW') : (v / 1e4).toFixed(v < 1e6 ? 1 : 0) + '萬';
    this.say(e.hSpd.firstChild, big(sp));
    this.say(e.hAlt.firstChild, big(km));
    this.say(e.hShd.firstChild, String(Math.round(sh * 100 * count)));
    this.put(e.hSpd, Math.max(38, mx - X + tx), ty2, 28 * deg, o * S.move);
    this.put(e.hAlt, Math.min(W - 38, mx + X + tx), ty2, -28 * deg, f ? o * S.move : 0);
    const rx = mx + lx * 0.45 + wx,
      ry = my + ly * 0.45 + wy,
      ca = Math.cos(48 * deg) * R,
      sa = Math.sin(48 * deg) * R + 12;
    this.put(e.hShd, rx - ca, ry + sa, 0, o * S.shield);
    e.hShd.classList.toggle('hot', !!low);
    $('#tele').style.transform =
      `perspective(700px) translate(${(tx * 0.9).toFixed(1)}px,${(ty * 0.9).toFixed(1)}px) rotateY(13deg)`;
  }
  private lay(g: G, x: number, y: number, s: number, a: number, rx = 0, ry = 0, rz = 0, b = 1) {
    this.u.uG.value[g].set(x, y, s, a);
    this.u.uR.value[g].set(rx, ry, rz, b);
  }
  /** 鎖定框：要等敵人這一幀的螢幕位置算好才擺，否則會慢一格、對不準 */
  track(rd: number) {
    if (!this.k) return;
    const c = this.u,
      U = c.uV.value,
      e = this.el,
      m = this.m,
      W = innerWidth,
      fly = rig.mode === 'flight' || rig.mode === 'orbit';
    // 目標：框先大後小咬上去，引線拉到旁邊的說明
    const L = this.m && fly ? foes.lock : null;
    if (L !== this.lock) {
      this.lock = L;
      this.got = 0;
      if (L && this.t > 2) sfx.play('rack', { gain: 0.16, rate: 2.3 });
    }
    this.got += rd;
    if (L) {
      const s = clamp(L.sr * 1.2, 30, 74),
        g = CALM ? 1 : sstep(0, 0.22, this.got),
        hot = L.chg > 0.05 ? 1 : 0,
        side = L.sx > W * (TALL.matches ? 0.5 : 0.56) ? -1 : 1,
        w = TALL.matches || LOW.matches ? 26 : 46,
        x1 = L.sx + side * s * 0.95,
        y1 = L.sy - s * 0.95;
      this.lay(G.target, L.sx, L.sy, s * (2.6 - 1.6 * g), m * g, 0, 0, (1 - g) * 1.9, 1);
      const b = CALM ? 1 : clamp((this.got - 0.2) / 0.38, 0, 1); // 咬到的那一下往外盪一圈
      this.lay(G.bite, L.sx, L.sy, s * (1 + b * 1.5), b > 0 ? m * (1 - b) : 0);
      this.lay(
        G.lead,
        x1 + (side * w * 0.72) / 2,
        y1 - (w * 0.72) / 2,
        1,
        m * g * 0.9,
        0,
        0,
        -side * PI * 0.25,
        clamp(this.got * 5, 0, 1),
      );
      c.uH.value[G.target] = c.uH.value[G.lead] = hot;
      U[V.hp] = clamp(L.hp / L.max, 0, 1);
      this.say(e.hTgt.firstChild, L.D.moon ? '衛星' : KIND[L.kind] || '敵艦');
      this.say(e.hTgt.lastChild, hot ? '即將開火' : hud.dist!(L.w.distanceTo(eye.cam.position) * (univ.focus?.R || 1)));
      e.hTgt.className = (side < 0 ? 'l' : '') + (hot ? ' hot' : '');
      this.put(e.hTgt, x1 + side * (w * 0.72 + 5), y1 - w * 0.72 - 9, side * -9 * deg, m * sstep(0.1, 0.25, this.got));
    } else {
      this.lay(G.target, 0, 0, 1, 0);
      this.lay(G.lead, 0, 0, 1, 0);
      this.lay(G.bite, 0, 0, 1, 0);
      e.hTgt.style.opacity = '0';
    }
  }
  /** 螢幕大小變了才重建網格 */
  private build() {
    const tall = TALL.matches,
      low = LOW.matches,
      W = innerWidth,
      H = innerHeight,
      key = [W, H, tall, low].join();
    if (key === this.key) return;
    this.key = key;
    const R = (this.R = tall ? W * 0.27 : low ? H * 0.27 : H * 0.235),
      hh = tall ? 60 : low ? 46 : 104,
      tw = tall || low ? 6 : 9;
    this.X = tall ? W / 2 - 42 : low ? R * 1.95 : R * 1.75;
    const P: number[] = [],
      B: number[] = [],
      K: number[] = [],
      A: number[] = [],
      E: number[] = [],
      I: number[] = [];
    let ink = C.bone;
    const put = (g: G, t: number, b: number[], a: number[], v = -1, x: number[] = [0, 0, -1, 0], part = 0) => {
        const n = P.length / 3;
        for (const [i, j] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          P.push(i, j, 0);
          B.push(...b);
          K.push(t + ink / 10, part, v, g);
          A.push(...a);
          E.push(...x);
        }
        I.push(n, n + 1, n + 2, n, n + 2, n + 3);
      },
      // 圓弧只包住自己那一段，不要拿整個圓的方塊去畫：中間那一大片會白算
      box = (r: number, a0: number, sw: number, pad: number) => {
        let x0 = 1e9,
          x1 = -1e9,
          y0 = 1e9,
          y1 = -1e9;
        for (let i = 0; i <= 24; i++) {
          const a = a0 + (sw * i) / 24;
          for (const q of [r, r + pad]) {
            x0 = Math.min(x0, Math.cos(a) * q);
            x1 = Math.max(x1, Math.cos(a) * q);
            y0 = Math.min(y0, Math.sin(a) * q);
            y1 = Math.max(y1, Math.sin(a) * q);
          }
        }
        return [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
      },
      // 一段一段切開，方塊才貼著弧
      arc = (g: G, r: number, w: number, a0: number, sw: number, v = -1, back = 0, wait = 0) =>
        put(g, 0, box(r, a0, sw, 0), [r, w, a0, sw], v, [0, back, -1, wait]),
      ticks = (
        g: G,
        r: number,
        len: number,
        a0: number,
        sw: number,
        n: number,
        duty = 0,
        rot = -1,
        v = -1,
        wait = 0,
      ) => {
        const parts = Math.max(1, Math.round(sw / 0.3));
        for (let i = 0; i < parts; i++)
          put(g, 1, box(r, a0 + (sw * i) / parts, sw / parts, g === G.target || g === G.globe ? 0 : len * 1.9), [r, len, a0, sw], v, [n, duty, rot, wait], i + parts / 100); // prettier-ignore
      };
    put(G.all, 6, [0, 0, W, H], [0, 0, 0, 0], V.iris);
    // 刻度環最底層
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 120; i++) {
        const n = P.length / 3;
        for (const [j, s] of [
          [0, -1],
          [1, -1],
          [1, 1],
          [0, 1],
        ]) {
          P.push(0, s, 0);
          B.push(((i + j) / 120) * TAU, 0, 0, 0.034);
          K.push(7, 0, -1, G.sky);
          A.push(0, 0, 0, 0);
          E.push(r, 0, -1, 0);
        }
        I.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
    // 星球：掃描線與完整度刻度
    put(G.globe, 5, [0, 0, 1, 1], [1, 0, 0, 0], V.scan);
    ink = C.ice;
    ticks(G.globe, 1.045, 4.5, -PI / 2, TAU, 120, 0.09, -1, V.whole, 0.1);
    // 準心：一點、三道短劃、蓄力弧
    ink = C.fire;
    arc(G.dot, 0.6, 1.8, 0, TAU);
    for (const a of [90, 210, 330]) {
      ink = C.bone;
      arc(G.dot, 15, 1.7, (a - 17) * deg, 34 * deg);
      ink = C.amber;
      arc(G.dot, 20, 1, (a - 5) * deg, 10 * deg);
    }
    arc(G.dot, 34, 3, -125 * deg, 70 * deg, V.charge);
    // 大環：左弧護盾、右弧推進三格，外圈跟著轉頭轉
    ink = C.ice;
    arc(G.shield, R, 3, 135 * deg, 90 * deg, V.shield, 0, 0.1);
    for (let i = 0; i < 3; i++) arc(G.thrust, R, 3, (45 - i * 30 - 28) * deg, 26 * deg, V.t0 + i, -1, 0.1 + i * 0.08);
    ink = C.steel;
    ticks(G.shield, R + 7, 4, 135 * deg, 90 * deg, 180, 0, -1, -1, 0.25);
    ticks(G.thrust, R + 7, 4, -45 * deg, 90 * deg, 180, 0, -1, -1, 0.25);
    ink = C.ice;
    ticks(G.ring, R * 1.17, 3.2, -PI, TAU, 7, 0.34, V.turn, -1, 0.35);
    ink = C.bone;
    ticks(G.ring, R * 1.17 + 7, 1.2, -PI, TAU, 3, 0.2, V.back, -1, 0.5);
    ink = C.amber;
    ticks(G.ring, R * 0.9, 6, -PI, TAU, 4, 0.014, -1, -1, 0.4);
    // 左右的尺
    for (const [g, s, v] of [
      [G.left, 1, V.speed],
      [G.right, -1, V.high],
    ] as const) {
      ink = C.ice;
      put(g, 4, [0, 0, tw * 2, hh], [tw, hh, tall || low ? 9 : 11, s], -1, [0, 0, v, 0.2]);
      ink = C.steel;
      put(g, 2, [-s * (tw + 4), 0, 1, hh * 0.72], [0.6, hh * 0.72, -s * (tw + 4), 0]);
      ink = C.amber;
      put(g, 2, [s * (tw * 1.6 + 8), 0, 7, 1.4], [6, 1.2, s * (tw * 1.6 + 8), 0]);
    }
    // 目標框：四段湛藍的弧往內咬，中間一圈鈦刻度，外面兩層反著轉，四個橘齒對準中心，底下是血量
    ink = C.ice;
    ticks(G.target, 1, 2.8, -PI, TAU, 4, 0.36);
    ink = C.steel;
    ticks(G.target, 1.13, 3.4, -PI, TAU, 48, 0.12, V.anti);
    ink = C.bone;
    ticks(G.target, 1.3, 1.8, -PI, TAU, 3, 0.22, V.spin);
    ink = C.fire;
    for (let i = 0; i < 4; i++) arc(G.target, 0.86, 7, (i * 90 - 2.5) * deg, 5 * deg);
    arc(G.target, 1.46, 3, 62 * deg, 56 * deg, V.hp, -1);
    ink = C.ice;
    arc(G.bite, 1, 1.6, 0, TAU);
    ink = C.ice;
    const w = (tall || low ? 26 : 46) * 0.51;
    put(G.lead, 2, [0, 0, w, 1], [w, 0.6, 0, 0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    for (const [n, a] of [
      ['aB', B],
      ['aK', K],
      ['aP', A],
      ['aE', E],
    ] as const)
      g.setAttribute(n, new THREE.Float32BufferAttribute(a, 4));
    g.setIndex(I);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }
  /** 疊在成品上（post.render 的最後） */
  draw() {
    if (!this.k) return;
    const c = this.u,
      cam = eye.cam;
    c.uTime.value = clock % 100;
    c.uS.value.set(innerWidth, innerHeight);
    c.uMid.value.set(...(mid() as [number, number]));
    c.uDp.value = renderer.getPixelRatio();
    c.uVP.value
      .copy(cam.projectionMatrix)
      .multiply(this._m.makeRotationFromQuaternion(this._q.copy(cam.quaternion).invert()));
    renderer.setRenderTarget(null);
    renderer.render(this.sc, this.cam);
  }
  /** 給 gpu.warm() 預先編譯 */
  warm() {
    this.build();
    return renderer.compileAsync(this.sc, this.cam);
  }
})();
