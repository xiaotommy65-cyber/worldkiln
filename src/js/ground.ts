/* ───────────── 降落到地面 ─────────────
   按 N 或「降落」：俯衝、白霧蓋過、從一千公尺高空落到地面。站在地面時太空那邊整個停住也不畫，
   負擔是換掉而不是疊上去，這是顯示卡撐得住的原因。loop.ts 在 on 時把每一幀交給這裡。
   地形在 earth.ts，走路的規則在 sim/stride.ts；這裡管流程、鏡頭、操作，還有把腳的位置換成骨頭的角度。 */
import * as THREE from './three';
import * as Sim from '../sim/stride'; // 直接拿，不走 index：這一塊用到才下載
import { sights } from '../sim/ground';
import { named, next } from '../sim/day';
import type { Sight } from '../sim/ground';
import { CALM, V3, clamp, lerp, sstep, typeOf } from './core';
import { game } from './state';
import { post, scene } from './render';
import { U, world } from './planet';
import { lightU } from './space';
import { toLocal } from './fx';
import { rig, univ } from './universe';
import { ship } from './ship';
import { mecha } from './mecha';
import { motion } from './motion';
import { cockpit } from './cockpit';
import { unwind } from './weapons';
import { foes } from './foes';
import { grapple } from './grapple';
import { sfx } from './sound';
import { music } from './music';
import { input, mid, pick } from './input';
import { hud } from './hud';
import { ui } from './ui';
import { map } from './map';
import { hand, stick } from './touch';
import { SOIL } from '../data/ground';
import { E, earth } from './earth';
import { uproot } from './uproot';

const { SIZE, LEG, BIG, SLOW } = Sim;
const HTML = `<div id="gpad"></div><div id="gstick" aria-hidden="true"><i></i></div>
<div id="gmarks" aria-hidden="true">${['town', 'peak', 'sea'].map(k => `<p data-m="${k}"><i></i><b></b><span></span></p>`).join('')}</div>
<p id="ginfo"><b></b><span></span></p><p id="gsay" role="status"></p>
<div id="gkeys"><button class="pk k2" data-g="grab" aria-label="抓起前面那棟樓，再按一次丟出去"><i class="cap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21v-5L4 11V6.500h3V11M8 10V3.500h3.200V10M12.200 10V3.500h3.200V10M16.400 11V5.500h3.200V15l-3 3v3" stroke-width="2"/></svg><span>抓樓</span></i></button><button class="pk k2" data-g="lift" aria-label="跳，按住往上飛"><i class="cap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l7-7 7 7M5 20l7-7 7 7" stroke-width="2.600"/></svg><span>跳</span></i></button><button class="pk k2" data-g="boost" aria-label="噴射：按住貼地滑行"><i class="cap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5l7 7-7 7M12 5l7 7-7 7" stroke-width="2.800"/></svg><span>噴射</span></i></button></div>
<button id="gup" aria-label="起飛，回到太空">起飛 <kbd>F</kbd></button>
<button id="gday" aria-label="快轉時間"><b></b><span></span></button>`;
const NAMES = { town: '城市', peak: '高山', sea: '海邊' };
const _a = new V3(),
  _b = new V3(),
  _c = new V3(),
  _x = new V3(),
  _y = new V3(),
  _z = new V3(),
  _m = new THREE.Matrix4(),
  _n = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  UP = new V3(0, 1, 0),
  X = new V3(1, 0, 0);
const say = (n: string, gain: number, rate = 1) => sfx.play(n, { gain, rate });

export const ground = {
  on: false,
  /** 俯衝與回程：0 沒有，往 1 走 */
  k: 0,
  busy: false,
  state: 'walk' as 'fall' | 'walk' | 'rise',
  t: 0,
  look: { con: 1.04, sat: 1.06 },
  el: null as HTMLElement | null,
  veil: null as HTMLElement | null,
  cam: new THREE.PerspectiveCamera(56, 1, 0.8, 70000),
  me: null as unknown as Sim.Strider,
  yaw: 0,
  pit: -0.1,
  still: 9, // 多久沒有自己轉鏡頭
  at: new V3(),
  shake: 0,
  dist: 60 * BIG,
  count: 0,
  keys: {} as Record<string, boolean>,
  fingers: new Map<number, { x: number; y: number; x0: number; y0: number; move: boolean }>(),
  hold: { lift: false, boost: false },
  jet: 0,
  was: null as any,

  /** 現在這顆星球能不能降落 */
  can() {
    return rig.mode === 'orbit' && game.mode === 'play' && !!univ.focus && !!SOIL[typeOf(univ.focus).id];
  },
  async open() {
    if (this.on || this.busy || ui.on || ui.title || map.on) return;
    if (!univ.focus || rig.mode !== 'orbit') return hud.tip('先進入行星軌道，才能降落', true);
    if (game.mode !== 'play') return hud.tip('這顆星球已經沒有地面了', true);
    const f = univ.focus,
      T = typeOf(f),
      soil = SOIL[T.id];
    if (!soil) return hud.tip('氣態星沒有地面，不能降落', true);
    if (foes.busy) return hud.tip('敵機還在附近，先擊退再降落', true);
    this.busy = true;
    this.build();
    unwind();
    grapple.cancel();
    input.down = input.look = input.boost = input.wb = false;
    input.keys = {};
    hand.m.clear();
    hand.mode = '';
    stick.x = stick.y = 0;
    this.was = { mech: ship.mech, weapon: game.weapon, fpv: cockpit.on, m: ship.m };
    cockpit.on = false;
    this.k = 1e-4;
    this.fog(1);
    say('dash', 0.8, 0.8);
    say('wind', 0.6);
    await new Promise(r => setTimeout(r, CALM ? 250 : 950));
    try {
      const p = pick(...(mid() as [number, number])) || _a.copy(ship.g.position).normalize(),
        spot = await earth.enter(
          soil,
          f,
          T.look,
          toLocal(p),
          U.uSun.value,
          world.getWorldQuaternion(new THREE.Quaternion()),
          // 同一個星系裡離得最近的三顆：第一顆當月亮，其他掛在天上真的方向
          univ.planets
            .filter((q: any) => q !== f)
            .sort((a: any, b: any) => a.pos.distanceTo(f.pos) - b.pos.distanceTo(f.pos))
            .slice(0, 3)
            .map((q: any) => [
              q.pos.clone().sub(f.pos).normalize(),
              new THREE.Color(...(q.atm as [number, number, number])),
            ]),
        );
      if (univ.focus !== f || game.mode !== 'play') throw 0;
      this.start(spot, T);
    } catch (e) {
      this.k = 0;
      this.fog(0);
      cockpit.on = this.was.fpv;
      if (e) hud.tip('降落失敗，請再試一次', true);
    }
    this.busy = false;
  },
  start(spot: { x: number; z: number; yaw: number }, T: any) {
    ship.arm();
    ship.mech = true;
    ship.m = 1;
    game.weapon = 0;
    this.look = T.look;
    ship.hull.geometry.setDrawRange(...ship.span[1]);
    if (ship.jets) ship.flame.geometry.setAttribute('position', ship.jets.inn);
    ship.hull.visible = ship.flame.visible = true;
    earth.scene.add(ship.g);
    ship.g.scale.setScalar(SIZE);
    // 機體的光：換成這裡的太陽與天空
    this.was.light = Object.fromEntries(Object.entries(lightU).map(([k, u]) => [k, u.value]));
    Object.assign(lightU.uSunW, { value: E.uSun.value });
    lightU.uSunC.value = new V3();
    lightU.tS0.value = lightU.tS1.value = earth.rt.env.texture;
    lightU.uC0.value = new THREE.Vector4();
    lightU.uE.value = new THREE.Matrix3();
    lightU.uEmb.value = new V3();
    lightU.uFill.value = new V3();
    lightU.uFd.value = new V3(0, 1, 0);
    this.me = new Sim.Strider(earth.foot, {
      step: (_s, f, k) => this.step(f, k),
      land: v => this.land(v),
      jump: () => {
        say('boost', 0.5, 0.9);
        earth.ring(this.me.x, this.me.y, this.me.z, 10, 12 * SLOW, 3 * BIG);
      },
    });
    uproot.start();
    this.me.put(spot.x, spot.z, spot.yaw, 1050);
    this.yaw = spot.yaw;
    this.pit = -0.32;
    this.still = 9;
    this.state = 'fall';
    this.t = 0;
    this.count = 0;
    this.scan = 0;
    this.jet = 0;
    this.keys = {};
    this.fingers.clear();
    this.hold = { lift: false, boost: false };
    this.at.set(spot.x, this.me.y, spot.z);
    mecha.legs = this;
    this.on = true;
    this.k = 0;
    post.fresh = true;
    document.body.classList.add('shoot');
    this.el!.hidden = false;
    this.tick(1 / 60);
    this.fog(0);
    this.tell(
      input.touch || matchMedia('(pointer:coarse)').matches
        ? '左邊拖曳走路，右邊拖曳轉視角'
        : 'WASD 走路，空白鍵跳，Shift 噴射，E 抓樓，拖曳轉視角',
    );
  },
  /** 快轉到下一個時候：清晨、上午、下午、黃昏、夜裡 */
  wait() {
    if (!this.on || this.state !== 'walk' || earth.lapse) return;
    earth.lapse = next(earth.h)[1];
    say('wind', 0.35, 1.3);
  },
  /** 抓樓；手上有就丟出去 */
  grab() {
    if (!this.on || this.state !== 'walk') return;
    const s = uproot.press(this.me, this.yaw, this.pit);
    if (s) this.tell(s, 2.5);
  },
  grip: () => uproot.grip(),
  /** 起飛 */
  rise() {
    if (!this.on || this.state !== 'walk') return;
    this.state = 'rise';
    uproot.end();
    this.t = 0;
    this.me.air = true;
    this.me.vy = 20;
    say('dash', 1, 0.7);
    say('boost', 0.9, 0.7);
    earth.ring(this.me.x, this.me.y, this.me.z, 26, 34 * SLOW, 6 * BIG);
    this.shake = 1;
  },
  close() {
    const w = this.was;
    this.on = false;
    earth.leave();
    mecha.legs = null;
    scene.add(ship.g);
    for (const k in w.light) lightU[k].value = w.light[k];
    ship.mech = w.mech;
    ship.m = w.mech ? 1 : 0;
    game.weapon = w.weapon;
    cockpit.on = w.fpv;
    document.body.classList.remove('shoot');
    this.el!.hidden = true;
    post.fresh = true;
    motion.back = null;
    this.fog(0);
  },
  /** 白霧：蓋住換場景的那一刻。顏色照天邊的空氣 */
  fog(k: number) {
    const v = this.veil!,
      a = univ.focus ? univ.focus.atm : [0.5, 0.6, 0.7],
      air = univ.focus ? Math.min(1, typeOf(univ.focus).look.air) : 1;
    v.style.background = `rgb(${a.map((c: number) => Math.round(255 * Math.pow((c * 0.45 + 0.5) * (0.12 + 0.88 * air), 0.6))).join()})`;
    v.style.opacity = String(k);
    v.style.visibility = 'visible';
    if (!k) setTimeout(() => v.style.opacity === '0' && (v.style.visibility = 'hidden'), 1000);
  },
  tell(s: string, sec = 5) {
    const e = this.el!.querySelector<HTMLElement>('#gsay')!;
    e.textContent = s;
    e.classList.add('on');
    clearTimeout(this.tq);
    this.tq = window.setTimeout(() => e.classList.remove('on'), sec * 1000);
  },
  tq: 0,

  /* ── 介面與操作 ── */
  build() {
    if (this.el) return;
    const el = (this.el = document.createElement('section'));
    el.id = 'gnd';
    el.hidden = true;
    el.setAttribute('aria-label', '地面');
    el.innerHTML = HTML;
    const v = (this.veil = document.createElement('div'));
    v.id = 'gveil';
    v.style.opacity = '0';
    document.body.append(el, v);
    void v.offsetWidth; // 先排版一次，淡入才會有過程
    const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
    $('#gup').onclick = () => this.rise();
    $('#gday').onclick = () => this.wait();
    for (const b of el.querySelectorAll<HTMLElement>('[data-g]')) {
      const k = b.dataset.g as 'lift' | 'boost' | 'grab',
        set = (on: boolean) => {
          if (on && k === 'lift') this.me.hop();
          if (on) sfx.unlock();
          if (k === 'grab') on && this.grab();
          else this.hold[k] = on;
          b.classList.toggle('dn', on);
        };
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        set(true);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(false));
      b.addEventListener('contextmenu', e => e.preventDefault());
    }
    const pad = $('#gpad'),
      st = $('#gstick');
    pad.addEventListener('pointerdown', e => {
      pad.setPointerCapture(e.pointerId);
      input.touch = e.pointerType !== 'mouse';
      const move =
        e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.5 && ![...this.fingers.values()].some(f => f.move);
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, move });
      if (move) {
        st.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
        st.classList.add('on');
      }
    });
    pad.addEventListener('pointermove', e => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      if (!f.move) {
        const k = input.touch ? 0.0062 : 0.0042;
        this.yaw -= (e.clientX - f.x) * k;
        this.pit = clamp(this.pit - (e.clientY - f.y) * k * 0.8, -1.2, 0.62);
        this.still = 0;
      }
      f.x = e.clientX;
      f.y = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel'])
      pad.addEventListener(t, (e: any) => {
        if (this.fingers.get(e.pointerId)?.move) st.classList.remove('on');
        this.fingers.delete(e.pointerId);
      });
    pad.addEventListener('contextmenu', e => e.preventDefault());
    pad.addEventListener('wheel', e => {
      this.dist = clamp(this.dist * (1 + Math.sign(e.deltaY) * 0.1), 34 * BIG, 150 * BIG);
    });
    // 站在地面時鍵盤全部歸這裡，太空那邊收不到
    const key = (e: KeyboardEvent, on: boolean) => {
      if (!this.on) return;
      e.stopImmediatePropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (!on) return void delete this.keys[k];
      if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
      if (!e.repeat) {
        if (k === ' ') this.me.hop();
        if (k === 'f' || k === 'n' || k === 'escape') this.rise();
        if (k === 'e') this.grab();
        if (k === 'm') hud.mute();
        if (k === 't') this.wait();
      }
      this.keys[k] = true;
    };
    addEventListener('keydown', e => key(e, true), true);
    addEventListener('keyup', e => key(e, false), true);
    addEventListener('blur', () => {
      this.keys = {};
      this.fingers.clear();
      this.hold = { lift: false, boost: false };
      st.classList.remove('on');
    });
  },
  drive(): Sim.Drive {
    const K = this.keys,
      ax = (a: string, b: string, c: string, d: string) => (K[a] || K[b] ? 1 : 0) - (K[c] || K[d] ? 1 : 0);
    let x = ax('d', 'arrowright', 'a', 'arrowleft'),
      y = ax('s', 'arrowdown', 'w', 'arrowup');
    for (const f of this.fingers.values())
      if (f.move) {
        x += (f.x - f.x0) / 56;
        y += (f.y - f.y0) / 56;
        const i = this.el!.querySelector<HTMLElement>('#gstick i')!,
          l = Math.max(1, Math.hypot(f.x - f.x0, f.y - f.y0) / 48);
        i.style.transform = `translate(${(f.x - f.x0) / l}px,${(f.y - f.y0) / l}px)`;
      }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    } else if (l < 0.12) x = y = 0;
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw);
    return {
      x: x * c + y * s,
      z: y * c - x * s,
      boost: this.hold.boost || !!K.shift,
      lift: this.hold.lift || !!K[' '],
    };
  },

  /* ── 每一幀 ── */
  tick(rd: number) {
    if (rd <= 0) return;
    const m = this.me,
      d = this.drive();
    this.t += rd;
    if (this.state === 'fall') {
      const h = m.y - earth.foot.at(m.x, m.z);
      m.vy = -Math.min(215, Math.sqrt(2 * 34 * Math.max(0, h - 2)) + 9);
      d.boost = d.lift = false;
      d.x *= 1.6;
      d.z *= 1.6;
      this.jet = sstep(520, 200, h);
      if (h < 90)
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * 6.28,
            v = 20 + Math.random() * 26;
          earth.puff(m.x + Math.cos(a) * 6 * BIG, m.y - h + 1, m.z + Math.sin(a) * 6 * BIG, {
            v: [Math.cos(a) * v, 3, Math.sin(a) * v],
            s: 5 * BIG,
            g: 10 * BIG,
            T: 1.5,
          });
        }
    } else if (this.state === 'rise') {
      d.lift = false;
      m.vy = Math.min(330, m.vy + (90 + this.t * 60) * rd);
      m.air = true;
      this.jet = 1;
      if (this.t > (CALM ? 0.8 : 2.1)) this.fog(1);
      if (this.t > (CALM ? 1.2 : 3)) return this.close();
    } else {
      const j = d.boost || (d.lift && m.air) ? 1 : 0;
      if (j && this.jet < 0.1) say('dash', 0.45, 1.1);
      this.jet += (j - this.jet) * (1 - Math.exp(-rd * 9));
    }
    const go = this.state === 'walk' ? uproot.s.steer(m) : null;
    if (go) {
      Object.assign(d, { x: go.x, z: go.z, boost: false, lift: false });
      // 站在原地也要轉過去面對它
      if (Math.hypot(go.x, go.z) < 0.05) m.yaw += wrap(go.face - m.yaw) * (1 - Math.exp(-rd * 5));
    } else if (uproot.s.st === 'hold' && !d.boost) {
      d.x *= 0.62;
      d.z *= 0.62;
    }
    m.step(rd, d);
    if (this.state === 'fall' && !m.air) this.state = 'walk';
    this.smash();
    if (m.skate > 0.4 && !CALM) {
      const back = [Math.sin(m.yaw), Math.cos(m.yaw)];
      for (const f of m.feet)
        if (Math.random() < rd * 26)
          earth.puff(f.x, f.y + 1, f.z, {
            v: [
              back[0] * 14 + (Math.random() - 0.5) * 12 + m.vx * 0.25,
              3 + Math.random() * 5,
              back[1] * 14 + (Math.random() - 0.5) * 12 + m.vz * 0.25,
            ],
            s: 3 * BIG,
            g: 7 * BIG,
            T: 1.4,
            a: 0.42,
          });
    }
    earth.update(rd, m.x, m.y, m.z, m.vx, m.vz);
    this.body(rd);
    uproot.tick(rd, m, this.yaw);
    this.shake = Math.max(this.shake, uproot.shake);
    this.count += uproot.tally;
    uproot.shake = uproot.tally = 0;
    this.eye(rd);
    music.update(rd);
    this.show();
    this.signs(rd);
  },
  /** 撞毀：速度夠就撞穿，太慢就被擋住 */
  smash() {
    const m = this.me;
    if (this.state === 'rise') return;
    for (const L of [earth.house, earth.tower]) {
      const big = L === earth.tower,
        h = earth.touch(L, m.x, m.y, m.z, 4.5 * BIG);
      if (!h) continue;
      const mine = uproot.s.st === 'reach' && !big && uproot.s.lot!.i === h.i && uproot.s.lot!.j === h.j;
      const v = Math.hypot(m.vx, m.vz) + Math.max(0, -m.vy) * 0.8;
      if (v < 11 || mine) {
        // 推出去：往離得最近的那面牆外
        const dx = m.x - h.x,
          dz = m.z - h.z,
          px = h.w / 2 + 4.6 * BIG - Math.abs(dx),
          pz = h.d / 2 + 4.6 * BIG - Math.abs(dz);
        if (px < pz) {
          m.x += Math.sign(dx) * px;
          m.vx = 0;
        } else {
          m.z += Math.sign(dz) * pz;
          m.vz = 0;
        }
        continue;
      }
      const dir = v > 1 ? Math.atan2(m.vx, m.vz) : m.yaw;
      earth.raze(L, h.i, h.j, dir);
      const keep = big ? 0.6 : 0.9;
      m.vx *= keep;
      m.vz *= keep;
      this.count++;
      this.shake = Math.min(1.4, this.shake + (big ? 1.1 : 0.55));
      say('collapse', big ? 0.8 : 0.4, big ? 0.8 : 1.15 + Math.random() * 0.3);
      if (!big) say('rack', 0.5, 0.55);
      earth.ring(h.x, h.y + 2, h.z, big ? 34 : 13, big ? 30 : 17, big ? 14 : 7);
      for (let i = 0; i < (big ? 12 : 4); i++)
        earth.puff(
          h.x + (Math.random() - 0.5) * h.w,
          h.y + Math.random() * h.h * 0.8,
          h.z + (Math.random() - 0.5) * h.d,
          {
            v: [m.vx * 0.3, 2, m.vz * 0.3],
            s: h.w * 0.3,
            g: 9,
            T: 2.4,
            a: 0.6,
          },
        );
    }
  },
  step(f: Sim.Foot, k: number) {
    const near = clamp(1.4 - this.cam.position.distanceTo(_a.set(f.x, f.y, f.z)) / (130 * BIG), 0.2, 1);
    say('quake', 0.3 * k * near + 0.1, 1.5 / SLOW + Math.random() * 0.15);
    say('rack', 0.2 * k * near, 0.62 / Math.sqrt(SLOW) + Math.random() * 0.08);
    this.shake = Math.max(this.shake, 0.2 * k);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * 6.28;
      earth.puff(f.x + Math.cos(a) * 2 * BIG, f.y + 0.6, f.z + Math.sin(a) * 2 * BIG, {
        v: [Math.cos(a) * 7 * k * BIG, 1.5 + Math.random() * 2, Math.sin(a) * 7 * k * BIG],
        s: 1.6 * BIG,
        g: 4 * BIG,
        T: 1.1 * SLOW,
        a: 0.34 * k + 0.08,
      });
    }
  },
  land(v: number) {
    const m = this.me,
      k = this.state === 'fall' ? 1 : clamp(v / 60, 0.15, 1);
    if (this.state === 'fall') m.hv = -21 * SLOW;
    say('moon_impact', 0.25 + 0.6 * k, 1.2);
    say('quake', 0.2 + 0.7 * k, 0.9);
    this.shake = Math.max(this.shake, 0.35 + k);
    earth.ring(m.x, m.y, m.z, Math.round(8 + 34 * k), (12 + 34 * k) * SLOW, (3 + 5 * k) * BIG);
  },
  /* ── 機體 ── */
  body(rd: number) {
    const m = this.me,
      g = ship.g,
      s = m.speed,
      t = (ship.u.uTime.value += rd);
    motion.update(rd, { yaw: m.turn * 0.35, pit: 0, steer: clamp(-m.turn * 0.25, -0.6, 0.6), roll: 0, nf: 0, ns: 0 });
    g.position.set(m.x, m.y + m.hip, m.z);
    g.quaternion.setFromAxisAngle(UP, m.yaw);
    g.scale.setScalar(SIZE);
    g.updateMatrixWorld(true);
    // 頭看向鏡頭面對的方向
    const a = clamp(wrap(this.yaw - m.yaw), -1.1, 1.1),
      p = clamp(this.pit, -0.5, 0.5);
    ship.tgt.lerp(_a.set(-Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)), 1 - Math.exp(-rd * 8));
    ship.tgt.normalize();
    mecha.pose(rd, { eye: 0, m: 1, fly: 0, t, tgt: ship.tgt, aim: 0, kick: 0, cut: 0 });
    const u = ship.u;
    u.uEdge.value = mecha.edge;
    u.uCh.value = 0;
    u.uTh.value = this.jet;
    u.uFt.value = this.jet * (this.state === 'walk' ? 1.1 : 1.7);
    u.uVn.value.set(0, 0, 0);
    this.stride = clamp(s / Sim.PACE.run, 0, 1) * (1 - m.skate) * (m.air ? 0 : 1);
  },
  stride: 0,
  /** 舉著樓：鏡頭退開幾成 */
  big: 0,
  /** 上身（mecha.pose 呼叫）：照步伐擺動，滑行時壓低前傾 */
  pose(o: any) {
    const m = this.me,
      w = Math.cos(m.phase * Math.PI * 2),
      k = this.stride,
      f = m.skate,
      a = m.air ? 1 : 0,
      g = 1 - Math.max(k, f, a);
    o.rx = o.rx * g + m.pitch;
    o.rz = o.rz * g + m.roll;
    o.ry *= g;
    o.wx = o.wx * g - m.pitch * 0.15;
    o.tw = o.tw * g + w * 0.16 * k;
    o.wy = o.wy * g - w * 0.1 * k;
    o.wz = o.wz * g;
    o.hx = o.hx * g - m.pitch * 0.75;
    // 手臂和同側的腿反著擺
    o.lx = lerp(o.lx, -w * 0.75, k) - f * 0.85 - a * 0.25;
    o.rX = lerp(o.rX, w * 0.75, k) - f * 0.7 - a * 0.25;
    o.le = lerp(o.le, 0.95 - w * 0.25, k) + a * 0.3;
    o.re = lerp(o.re, 0.95 + w * 0.25, k) + a * 0.3;
    o.lz += f * 0.35 + a * 0.3;
    o.rz_ += f * 0.35 + a * 0.3;
    o.py *= g;
    uproot.pose(o);
  },
  /** 兩段式的腿（mecha.pose 呼叫）：腳踝要在哪已經知道，倒推膝蓋與大腿 */
  bend(J: any) {
    const m = this.me;
    J.root.updateMatrixWorld(true);
    for (const i of [0, 1]) {
      const k = i ? 'R' : 'L',
        f = m.feet[i],
        T = J['th' + k],
        S = J['sh' + k],
        A = J['an' + k],
        up = _z
          .set(...f.n)
          .applyQuaternion(_q.copy(ship.g.quaternion).invert())
          .normalize();
      // 腳踝在骨盆座標裡的位置（模型單位）
      _a.set(f.x, f.y, f.z)
        .sub(ship.g.position)
        .divideScalar(SIZE)
        .applyQuaternion(_q)
        .addScaledVector(up, LEG.sole / SIZE)
        .applyMatrix4(_m.copy(J.pel.matrixWorld).invert())
        .sub(T.position);
      const a = LEG.thigh / SIZE,
        b = LEG.shin / SIZE,
        d = clamp(_a.length(), 0.045, (a + b) * 0.998),
        bend = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
      _a.normalize();
      // 大腿：把「彎好的腿」整條轉過去，膝蓋朝前、兩膝微微外開
      _b.set(1, 0, i ? 0.16 : -0.16);
      _x.copy(_b).addScaledVector(_a, -_b.dot(_a)).normalize();
      _m.makeBasis(_x, _a, _y.crossVectors(_x, _a));
      _c.set(0, -a - b * Math.cos(bend), b * Math.sin(bend)).normalize();
      _n.makeBasis(X, _c, _y.crossVectors(X, _c)).invert();
      T.quaternion.setFromRotationMatrix(_m.multiply(_n));
      S.rotation.set(-bend, 0, 0);
      // 腳掌：貼著地面的斜度；抬腳時腳尖先往下、快落地時勾起來
      const toe = f.t >= 0 ? Math.cos(Math.min(1, f.t) * Math.PI) * -0.55 : m.air ? -0.5 : 0;
      _r.setFromUnitVectors(UP, up).multiply(_q.setFromAxisAngle(X, toe));
      T.updateMatrixWorld(true);
      A.quaternion.copy(S.getWorldQuaternion(_q).invert().multiply(_r));
    }
  },

  /* ── 鏡頭 ── */
  eye(rd: number) {
    const m = this.me,
      c = this.cam,
      asp = innerWidth / innerHeight,
      tall = asp < 0.8,
      e = (r: number) => 1 - Math.exp(-rd * r),
      s = m.speed;
    this.still += rd;
    // 一陣子沒自己轉鏡頭，就慢慢跟到前進方向後面
    if (this.still > 1.4 && s > 12 * SLOW && this.state === 'walk') {
      const a = wrap(Math.atan2(-m.vx, -m.vz) - this.yaw);
      if (Math.abs(a) < 2.4) this.yaw += a * e(1.1);
      this.pit += (-0.06 - this.pit) * e(0.6);
    }
    if (this.state === 'fall')
      this.pit += (lerp(-0.1, -0.42, sstep(60, 700, m.y - earth.foot.at(m.x, m.z))) - this.pit) * e(1.6);
    if (this.state === 'rise') this.pit += (-0.5 - this.pit) * e(1.2);
    // 看的點：慢半拍跟上，起伏的地面才不會一直晃
    this.at.x += (m.x + m.vx * 0.12 - this.at.x) * e(9);
    this.at.z += (m.z + m.vz * 0.12 - this.at.z) * e(9);
    this.at.y += (m.y + 13 * BIG - this.at.y) * e(m.air ? 14 : 5);
    // 舉著樓時退遠一點、抬高一點，整棟都在畫面裡
    this.big += ((uproot.s.busy && uproot.s.st !== 'reach' ? 1 : 0) - this.big) * e(2.2);
    const far = this.dist * (tall ? 1.12 : 1) * (1 + 0.28 * sstep(40, 170, s)) * (1 + 0.3 * this.big),
      p = this.pit,
      dir = _a.set(Math.sin(this.yaw) * Math.cos(p), -Math.sin(p), Math.cos(this.yaw) * Math.cos(p));
    c.position.copy(this.at).addScaledVector(dir, far);
    c.position.addScaledVector(_b.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), tall ? 0 : far * 0.1);
    const low = earth.foot.at(c.position.x, c.position.z) + 3.2;
    if (c.position.y < low) c.position.y = low;
    c.position.y = Math.max(c.position.y, earth.foot.sea ? 2.5 : -1e9);
    c.aspect = asp;
    const fov = (tall ? 66 : 54) + (CALM ? 0 : 9 * sstep(40, 170, s));
    c.fov += (fov - c.fov) * e(4);
    c.updateProjectionMatrix();
    // 往上抬一點看，天空與山佔得多，機甲落在畫面下半
    c.lookAt(_c.copy(this.at).addScaledVector(UP, far * ((tall ? 0.16 : 0.11) + 0.08 * this.big)));
    this.shake *= Math.exp(-rd * 4.5);
    if (!CALM && this.shake > 0.004) {
      const k = this.shake,
        t = this.t * 40;
      c.position.y += Math.sin(t * 1.3) * k * 1.1 * SLOW;
      c.position.x += Math.sin(t * 1.1 + 2) * k * 0.8 * SLOW;
      c.rotateZ(Math.sin(t * 0.9) * k * 0.008);
    }
    c.updateMatrixWorld();
  },
  /** 俯衝：太空的鏡頭往星球衝過去（每幀從 loop.ts 呼叫） */
  dive(c: THREE.PerspectiveCamera) {
    if (!this.k) return;
    this.k = Math.min(1, this.k + 0.016);
    const d = c.position.length() - 1.02;
    if (!CALM && d > 0) c.position.addScaledVector(_a.copy(c.position).normalize(), -d * 0.82 * this.k ** 3);
  },
  draw(rd: number) {
    const m = this.me,
      C = post.comp.uniforms,
      cam = this.cam;
    C.uFlash.value.set(0, 0, 0);
    C.uCA.value = 0;
    C.uHush.value.z = 0;
    C.uPinch.value.w = 0;
    for (const l of C.uLens.value) l.w = 0;
    C.uRush.value.set(0.5, 0.4, 0.12, CALM ? 0 : 0.045 * sstep(60, 170, m.speed));
    post.motion(cam, rd, C.uRush.value.w);
    E.uInv.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert();
    lightU.uSunC.value.copy(E.uSunC.value).multiplyScalar(0.36);
    lightU.uFill.value.copy(E.uAmb.value).multiplyScalar(0.35);
    earth.brew();
    ship.shade();
    cam.updateMatrixWorld();
    earth.cull(cam);
    earth.shadow(m.x, m.y, m.z);
    post.render(earth.scene, cam, rd);
  },
  sights: [] as Sight[],
  scan: 0,
  /** 附近的城市、高山、海邊：標出方向與距離，看不到的靠在畫面邊上 */
  signs(rd: number) {
    const m = this.me,
      c = this.cam;
    if ((this.scan -= rd) < 0 && earth.map) {
      this.scan = 1.5;
      this.sights = sights(earth.map, 256, 320, m.x, m.z);
    }
    const town = earth.foot.town(m.x, m.z); // 已經在城裡就不必再指城市
    for (const [i, e] of this.el!.querySelectorAll<HTMLElement>('#gmarks p').entries()) {
      const s =
        this.state === 'rise'
          ? undefined
          : this.sights.find(q => q.id === e.dataset.m && !(q.id === 'town' && town > 0.4));
      e.hidden = !s;
      if (!s) continue;
      const l = Math.hypot(s.x - m.x, s.z - m.z),
        v = _a.set(s.x - m.x, 0, s.z - m.z).multiplyScalar(3000 / l),
        a = wrap(Math.atan2(-v.x, -v.z) - this.yaw),
        w = Math.atan(Math.tan((c.fov * Math.PI) / 360) * c.aspect) * 0.86,
        side = Math.abs(a) > w;
      let x = side ? (a > 0 ? 0 : 1) : 0.5;
      if (!side) x = _b.set(m.x + v.x, m.y + 260, m.z + v.z).project(c).x * 0.5 + 0.5;
      e.classList.toggle('off', side);
      e.style.transform = `translate(${clamp(x * innerWidth, 46, innerWidth - 46)}px,${innerHeight * (side ? 0.31 + 0.07 * i : 0.24)}px)`;
      e.children[1].textContent = s.id === 'sea' && earth.soil?.hot ? '熔岩海' : NAMES[s.id];
      e.children[2].textContent = l < 950 ? `${Math.round(l / 50) * 50} 公尺` : `${(l / 1000).toFixed(1)} 公里`;
    }
  },
  show() {
    const m = this.me,
      f = (n: number) => Math.round(n).toLocaleString('zh-TW'),
      h = earth.foot.at(m.x, m.z);
    hud.set('#gday b', named(earth.h));
    hud.set('#gday span', earth.lapse ? '時光流逝' : `等到${next(earth.h)[0]}`);
    hud.set('#ginfo b', `海拔 ${f(m.y)} 公尺`);
    hud.set(
      '#ginfo span',
      (m.y - h > 30 ? `離地 ${f(m.y - h)} 公尺　` : '') +
        `時速 ${f(Math.hypot(m.speed, m.air ? m.vy : 0) * 3.6)} 公里` +
        (this.count ? `　撞毀 ${this.count} 棟` : ''),
    );
    const b = this.el!.querySelector('[data-g="grab"]')!,
      st = uproot.s.st;
    hud.set('[data-g="grab"] span', st === 'hold' ? '丟出' : '抓樓');
    b.classList.toggle('dim', st !== 'hold' && !uproot.seen);
  },
};
const wrap = (a: number) => {
  a %= Math.PI * 2;
  return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a;
};
export { earth, uproot };
