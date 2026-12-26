/* ───────────── 輸入 ───────────── */
import { range } from './range';
import { emit } from './bus';
import * as THREE from './three';
import { $, PI, TUNE, V3, clamp, lerp } from './core';
import { game } from './state';
import { camera, canvas, scene } from './render';
import { U } from './planet';
import { toLocal } from './fx';
import { rig, univ } from './universe';
import { soon } from './moves';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { flight } from './flight';
import { rack } from './rack';
import { WEAPONS, charger, unwind } from './weapons';
import { blade } from './blade';
import { foes, whereIs } from './foes';
import { fist } from './fist';
import { arcweb } from './arcweb';
import { grapple } from './grapple';
import { rift } from './rift';
import { lance } from './lance';
import { sfx } from './sound';
import { askRebuild } from './ruin';
import { hud } from './hud';
import { ui } from './ui';
import { map } from './map';
import { hand } from './touch';
import { latch } from './latch';
import { gpu } from './gpu';
import { openDrone, openReplay, openTuner } from './late';

interface InputShape {
  x: number;
  y: number;
  nx: number;
  ny: number;
  sx: number;
  sy: number;
  lx: number;
  ly: number;
  down: boolean;
  fresh: boolean;
  look: boolean;
  still: boolean;
  over: boolean;
  touch: boolean;
  cd: number;
  keys: any;
  boost?: any;
  wb?: any;
  aim?: any;
}
export const input: InputShape = {
  x: 0,
  y: 0,
  nx: 0,
  ny: 0,
  sx: 0,
  sy: 0,
  lx: 0,
  ly: 0,
  down: false,
  /** 剛按下、還沒出手的那一下（按住連射的不算） */
  fresh: false,
  look: false,
  still: false,
  over: false,
  touch: false,
  cd: 0,
  keys: {},
};
// 連按、輕點、甩動都用 e.timeStamp 計時：畫面卡一下時，事件會晚點才輪到處理，用當下時間會把按鍵間隔算長
const TAP = 280,
  _tap = { k: '', t: 0 };
const _ray = { o: new V3(), d: new V3() };
// 畫布的位置與大小記下來，變了才重量。每幀去問的話，瀏覽器會被迫當場重排整個介面，按下躍遷那一刻最明顯
let box: DOMRect | null = null;
new ResizeObserver(() => (box = null)).observe(canvas);
addEventListener('resize', () => (box = null));
export function ray(x: number, y?: any) {
  const r = (box ||= canvas.getBoundingClientRect());
  _ray.o.copy(camera.position);
  _ray.d
    .set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, 0.5)
    .unproject(camera)
    .sub(camera.position)
    .normalize();
  return _ray;
}
export function pick(x: number, y: number) {
  if (!univ.focus) return null;
  const { o, d } = ray(x, y),
    b = o.dot(d),
    c = o.lengthSq() - 1,
    D = b * b - c;
  if (b >= 0) return null;
  if (D < 0) {
    const q = o.clone().addScaledVector(d, -b);
    return q.length() < 1.05 ? q.normalize() : null;
  }
  return o
    .clone()
    .addScaledVector(d, -b - Math.sqrt(D))
    .normalize();
}
/* 飛行時的瞄準：低空平飛，畫面中央多半在地平線上方，直射什麼都打不到。
   所以準心落在地平線上方一小段時，改打正前方的地面；越靠近地平線打得越遠。手指比滑鼠不準，容許範圍比較大。 */
function ground(o: any, d: any) {
  const r = o.length(),
    u = o.clone().divideScalar(r),
    s = d.dot(u),
    t = d.clone().addScaledVector(u, -s),
    l = t.length(),
    lim = input.touch ? 0.46 : 0.2;
  if (r <= 1 || r > 1.9 || l < 0.05) return null;
  const H = Math.acos(1 / r),
    e = Math.asin(clamp(s, -1, 1)) + H;
  if (e > lim) return null;
  const a = H * lerp(0.9, 0.55, clamp(e / lim, 0, 1));
  return u.multiplyScalar(Math.cos(a)).addScaledVector(t.divideScalar(l), Math.sin(a)).normalize();
}
export function hitAt(x: number, y?: any) {
  const h = pick(x, y);
  if (h || rig.mode !== 'flight' || !univ.focus) return h;
  const { o, d } = ray(x, y);
  return ground(o, d);
}
export function setPos(e: any) {
  input.x = e.clientX;
  input.y = e.clientY;
  input.nx = (e.clientX / innerWidth) * 2 - 1;
  input.ny = 1 - (e.clientY / innerHeight) * 2;
}
// 自由飛行的轉向：右鍵拖曳。和環繞星球時一樣，景物跟著手走：往右拖，景物往右、機頭往左。觸控在 touch.ts 的 hand
function steer(e: any) {
  if (rig.mode !== 'flight') return;
  input.sx = clamp(input.sx + (e.clientX - input.lx) * 0.02, -3, 3);
  input.sy = clamp(input.sy + (e.clientY - input.ly) * 0.02, -3, 3);
}
// 準心在哪裡：觸控時是星球中央（直向手機的星球比螢幕中央高 ui.lift），滑鼠時是游標
export const mid = () => [innerWidth / 2, innerHeight / 2 - ui.lift],
  aimAt = () => (input.touch && (!input.down || input.aim) ? mid() : [input.x, input.y]);
export function press() {
  input.down = input.fresh = true;
  input.cd = 0;
  // 長槍還沒回到手上、抓鉤還沒收好就先點了：記住 0.12 秒，一好就出手
  if (['lance', 'grapple', 'rift', 'fist'].includes(WEAPONS[game.weapon].id) && charger().busy)
    soon.put(() => !input.down && fire() !== false, 0.12);
  hud.quiet();
}
canvas.addEventListener('pointerdown', (e: any) => {
  sfx.unlock();
  if (e.pointerType === 'touch') return hand.down(e);
  setPos(e);
  input.lx = e.clientX;
  input.ly = e.clientY;
  if (e.button === 0) {
    input.touch = false;
    press();
  } else if (e.button === 1) {
    e.preventDefault();
    latch.toggle();
  } else if (e.button === 2) input.look = true;
});
canvas.addEventListener('pointermove', (e: any) => {
  if (e.pointerType === 'touch') return hand.move(e);
  if (input.look) steer(e);
  else input.still = false;
  input.lx = e.clientX;
  input.ly = e.clientY;
  const c = e.getCoalescedEvents?.();
  setPos(c?.length ? c[c.length - 1] : e);
  input.over = true;
});
const release = (e: any) => {
  if (e.pointerType === 'touch') return hand.up(e);
  if (e.type !== 'pointerup' || e.button === 0) input.down = false;
  if (e.type !== 'pointerup' || e.button === 2) {
    if (input.look) input.still = true;
    input.look = false;
  }
}; // still：拖完放開後，滑鼠再動之前不要跟著游標轉，否則機頭會被拉回去
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
addEventListener('blur', () => {
  unwind(); // 來電、切走不是放手，不要自己出招
  input.down = input.look = input.wb = false;
  input.keys = {};
  hand.m.clear();
  hand.mode = '';
});
canvas.addEventListener('pointerleave', () => (input.over = false));
canvas.addEventListener('contextmenu', (e: any) => e.preventDefault());
canvas.addEventListener(
  'wheel',
  (e: any) => {
    if (rig.mode === 'flight') {
      e.preventDefault();
      rig.hold = clamp(Math.round(rig.hold * 10 - Math.sign(e.deltaY)) / 10, 0, 1);
      flight.rest = !rig.hold;
      hud.nav(true);
    }
  },
  { passive: false },
);
/** 斬擊；早按 0.12 秒內會記住 */
export const slash = () => {
  if (!blade.go()) soon.put(() => blade.go(), 0.12);
};
/* 開火。回傳 false＝現在還不能開（換裝或揮刀到一半），呼叫的人不要開始算冷卻，按鍵也會先記住 */
/** 兩次出手之間隔幾秒 */
export const pause = () => {
  const w = WEAPONS[game.weapon];
  return w.hold / (TUNE.rate * range.mods.scale(w.id).rate);
};
export function fire() {
  if (rig.mode === 'warp' || ship.stun > 0) return;
  if (blade.act) {
    if (!blade.spent) return false; // 刀已經砍完、正在收勢：直接接開火
    blade.break();
  }
  if (!rack.ready()) {
    soon.put(() => !input.down && fire() !== false, 0.3);
    return false;
  }
  const w = WEAPONS[game.weapon],
    { fresh } = input;
  input.fresh = false;
  if (fresh && w.id === 'arc' && arcweb.pop()) return; // 電漿球還在飛：這一下是叫它放電，按住連射的不算
  if (game.mode === 'void' && game.weapon && rig.mode === 'flight') {
    hud.tip('附近沒有星球，這裡只有光束打得到東西');
    return;
  }
  if (game.mode !== 'play' || !game.weapon) return;
  if (w.id === 'lance') return lance.begin(); // 按下只是開始蓄力，放開時才決定怎麼出手
  if (w.id === 'grapple') return grapple.begin();
  if (w.id === 'rift') return rift.begin();
  if (w.id === 'fist') return fist.begin();
  const f = foes.find(input.x, input.y),
    h = f ? whereIs(f) : hitAt(input.x, input.y);
  if (h) {
    const n: any = toLocal(h);
    if (f) n.foe = f;
    emit('weapon.fire', { id: w.id });
    rack.shot();
    range.by(w.id, () => w.fire!(n));
  }
}
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  delete input.keys[k];
  if (k === 'w') input.wb = false;
});
addEventListener('keydown', e => {
  if (gpu.boot || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (ui.on) {
    if (k === 'b' && !e.repeat) ui.close();
    return;
  }
  if (ui.title) return;
  if (map.on) {
    if (k === 'escape' || k === 'g') map.open(false);
    else if (k === 'j') map.sail();
    return;
  }
  input.keys[k] = true;
  if (k.startsWith('arrow')) e.preventDefault();
  if (e.repeat) return;
  sfx.unlock();
  if (ship.mech && ['orbit', 'flight'].includes(rig.mode) && (k === 'shift' || 'wasd'.includes(k))) {
    // 機甲：Shift＋方向，或連按兩下方向鍵，往八個方向瞬間噴射
    const n = e.timeStamp,
      H = input.keys,
      x = (H.d ? 1 : 0) - (H.a ? 1 : 0),
      z = (H.w ? 1 : 0) - (H.s ? 1 : 0),
      two = _tap.k === k && n - _tap.t < TAP,
      orb = rig.mode === 'orbit';
    if (k === 'shift') {
      if (x || z) flight.quick(x, z);
      else if (orb) flight.quick(flight.sd || 1, 0);
      else flight.quick(0, 1);
      if (!orb && (x || z < 0)) flight.gx = true;
    } else if (two || (H.shift && !(k === 'w' && !orb))) {
      if (k === 'w' && !orb) input.wb = true;
      flight.quick(x, z);
    }
    _tap.k = two || k === 'shift' ? '' : k;
    _tap.t = n;
  } else if (k === 'a' || k === 'd') {
    const n = e.timeStamp;
    if (_tap.k === k && n - _tap.t < TAP) {
      flight.dodge(k === 'd' ? 1 : -1);
      _tap.k = '';
    } else {
      _tap.k = k;
      _tap.t = n;
    }
  } else if (k === 'w' && rig.mode === 'flight') {
    const n = e.timeStamp;
    if (_tap.k === k && n - _tap.t < TAP) {
      input.wb = true;
      flight.go();
      _tap.k = '';
    } else {
      _tap.k = k;
      _tap.t = n;
    }
  } else if (k === 'shift') flight.go();
  const slot = k.length === 1 ? hud.keys.indexOf(k) : -1;
  if (slot >= 0) {
    if (slot < hud.slots.length) hud.arm(hud.slots[slot]);
  } else if (k === 'l') latch.toggle();
  else if (k === 'o') hud.time(game.time ? 0 : hud.lastT || 1);
  else if (k === 'r') askRebuild();
  else if (k === 'm') hud.mute();
  else if (k === 'j') hud.jump();
  else if (k === 'f') univ.toggle();
  else if (k === 'g') map.open(true);
  else if (k === ' ') {
    e.preventDefault();
    if (rig.mode !== 'flight') hud.time(game.time ? 0 : hud.lastT || 1); // 飛行中是上升，暫停按 O
  } else if (k === 'p') openTuner();
  else if (k === 'k') openDrone();
  else if (k === 'y') game.mode === 'dead' ? openReplay() : hud.tip('炸毀一顆星球之後，就能看重播');
  else if (k === 'v') ship.morph();
  else if (k === 'c') cockpit.next();
  else if (k === 'x') slash();
  else if (k === 'b') ui.open('arms');
  else if (k === 'escape') {
    e.preventDefault();
    ui.open('codex');
  } else if (k === 'h') document.body.classList.toggle('bare');
});

/* 準星 */
export const reticle = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { uTime: U.uTime, uA: { value: 0 } },
    vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 q;uniform float uA,uTime;void main(){float r=length(q),a=atan(q.y,q.x)+uTime*.5,w=fwidth(r);float c=smoothstep(w*1.6,0.,abs(r-.86))*step(.3,abs(sin(a*1.5)));c+=smoothstep(w*2.2,0.,abs(r-.02))*.9;gl_FragColor=vec4(.75,1.,.9,c*uA*.85);}`,
  }),
);
reticle.renderOrder = 8;
scene.add(reticle);

/* 機甲推進格數：畫在準心下方，只有用掉時才看得到 */
export const thrust = {
  vis: undefined as any,
  g: undefined as any,
  v: undefined as any,
  e: $('#thr'),
  k: 0,
  init() {
    const at = (a: number, r = 47) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    this.e.innerHTML = [2, 1, 0]
      .map(i => {
        const c = PI / 2 + (i - 1) * 0.31,
          d = `M${at(c - 0.12)}A47 47 0 0 1 ${at(c + 0.12)}`;
        return `<path class="t" d="${d}"/><path class="v" pathLength="1" d="${d}"/>`;
      })
      .join('');
    const d = `M${at(-PI / 2 - 0.5)}A47 47 0 0 1 ${at(-PI / 2 + 0.5)}`; // 長槍、抓鉤的蓄力：準心上方一段弧
    this.e.innerHTML += `<g><path class="t" d="${d}"/><path class="v" pathLength="1" d="${d}"/></g>`;
    this.v = [...this.e.querySelectorAll('.v')];
    this.g = this.e.querySelector('g');
  },
  tick(rd: number) {
    const q = flight.qn,
      C = charger(),
      ch = C.on && !C.tap,
      on =
        (ch || (ship.mech && ship.m >= 1 && q < 2.999)) &&
        !ui.on &&
        !ui.title &&
        ['orbit', 'flight'].includes(rig.mode);
    this.k = on ? 1 : Math.max(0, this.k - rd * 3.5);
    const vis = this.k > 0 && (input.touch || input.over);
    if (vis !== this.vis) this.e.style.display = (this.vis = vis) ? '' : 'none';
    if (!vis) return;
    const [x, y] = aimAt();
    this.e.style.transform = `translate(${(x - 60).toFixed(1)}px,${(y - 60).toFixed(1)}px)`;
    this.e.style.opacity = (this.k * 0.85).toFixed(2);
    this.g.style.display = ch ? '' : 'none';
    this.v.forEach((p: any, i: number) => {
      const f = i > 2 ? C.e / 3 : clamp(q - i, 0, 1);
      p.style.strokeDasharray = `${f.toFixed(3)} 2`;
      p.style.opacity = f < 1 ? 0.5 : 1;
    });
  },
};
thrust.init();

/* 飛行準心：畫在螢幕上，不貼在地面，低空掃射時才看得清楚。觸控時固定在畫面中央，滑鼠時跟著游標 */
export const aim = {
  e: $('#sight'),
  on: null as any,
  hot: null as any,
  k: 0,
  tick(rd: number, fly: boolean, h: any) {
    const on = fly && (input.touch || input.over) && !ui.on && !ui.title;
    if (on !== this.on) {
      this.on = on;
      this.e.style.display = on ? '' : 'none';
    }
    if (!on) return;
    const [x, y] = input.touch ? mid() : [input.x, input.y];
    this.k += ((input.down ? 1 : 0) - this.k) * (1 - Math.exp(-rd * 18));
    this.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(1 + this.k * 0.22).toFixed(3)})`;
    const hot = !!h;
    if (hot !== this.hot) {
      this.hot = hot;
      this.e.classList.toggle('hot', hot);
    }
  },
};
