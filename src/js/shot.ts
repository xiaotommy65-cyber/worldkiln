/* ───────────── 自適應武器鏡頭 ─────────────
   每把武器出手時，鏡頭自己站到好看的位置。機位資料在 src/data/cine.ts，這裡只負責把鏡頭帶過去。
   - 和 sway.ts 一樣只動畫圖用的那台（eye.cam），不動真正的鏡頭 camera，所以操作、鎖定、飛行都不受影響。
   - 「邊瞄準邊拍」的機位：鏡頭移開之後，把它轉回來讓準心指著的那一點落在畫面的同一格（pin），打的位置就不會變；
     機體快要跑出畫面時自動少移一點（fit）。
   - 「純演出」的機位（free）只在已經出手之後用。玩家一動手（開火、拖曳視角、換武器、出刀、被打）就收掉。
   - 敵人、導航標記的螢幕位置用 eye.cam 算，畫面上看到在哪就是在哪。
   減弱動態、第一人稱、拍照、重播時整個關掉。 */
import * as THREE from './three';
import { CALM, PI, Q, TUNE, V3, clamp, lerp } from './core';
import { CINE, type Frame } from '../data/cine';
import { bus } from './bus';
import { cockpit } from './cockpit';
import { blade } from './blade';
import { dof } from './dof';
import { fist } from './fist';
import { foes, whereIs } from './foes';
import { aimAt, hitAt, input, ray } from './input';
import { U, world } from './planet';
import { camera, eye, post } from './render';
import { ship } from './ship';
import { spring, sprung } from './spring';
import { game } from './state';
import { store } from './store';
import { TALL } from './ui';
import { rig, univ } from './universe';
import { WEAPONS } from './weapons';

const REST: Required<Omit<Frame, 'tall' | 'T' | 'f' | 'slow' | 'next'>> = {
    az: 0,
    el: 0,
    d: 1,
    fov: 1,
    roll: 0,
    free: 0,
    look: 0.5,
    blur: 0,
    focus: 1,
  },
  KEYS = Object.keys(REST) as (keyof typeof REST)[],
  D = PI / 180,
  REPEAT = 7, // 完整演出至少隔幾秒，連發時才不會頭暈
  FIGHT = 0.45; // 戰鬥中運鏡的幅度
const _a = new V3(),
  _b = new V3(),
  _c = new V3(),
  _v = new V3(),
  _x = new V3(),
  _y = new V3(),
  _p = new V3(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _m = new THREE.Matrix4();

// 直向手機左右很窄：沒另外寫機位的演出，少繞一點、退遠一點
const narrow = (F: Frame) => ({
  az: (F.az || 0) * 0.55,
  d: (F.d ?? 1) * 1.14,
  look: (F.look ?? 0.5) + 0.08,
  roll: (F.roll || 0) * 0.6,
});
export const shot = new (class {
  /** 現在的機位；空的就是平常的鏡頭 */
  now: Frame | null = null;
  id = '';
  name = '';
  t = 0;
  /** 每一項各一根彈簧 */
  s = Object.fromEntries(KEYS.map(k => [k, spring(1, 0.9)])) as Record<keyof typeof REST, ReturnType<typeof spring>>;
  /** 演出時要看的地方 */
  to3 = new V3();
  deep = 6; // 準心指著的東西多遠
  on = false;
  cam = camera.clone();
  private last = -99; // 上一次完整演出是什麼時候
  private clock = 0;
  private was = false;
  private rush = false; // 玩家要回鏡頭：快一點還
  private hot = 0; // 慢動作剩幾秒
  private pace = 1;
  constructor() {
    for (const k of KEYS) this.s[k].x = REST[k];
  }
  get ok() {
    return (
      !!store.s.cine &&
      Q.get('cine') !== '0' &&
      !CALM &&
      cockpit.k < 0.02 &&
      !cockpit.on &&
      ship.m >= 0.5 &&
      game.mode === 'play' &&
      !ship.stun &&
      !blade.act &&
      !fist.k &&
      ['orbit', 'flight'].includes(rig.mode)
    );
  }
  /** 正在純演出：準心與次要的介面先讓開 */
  get play() {
    return this.on && this.s.free.x > 0.3;
  }
  get fight() {
    return !!foes.lock || foes.busy;
  }
  /** 換到武器 id 的某個機位；at 是要看的地方（渲染座標），沒給就看準心指著的 */
  to(id: string, name: string | number, at?: V3 | null) {
    const F = CINE[id]?.[name];
    if (!F || !this.ok) return;
    if (this.now !== F && F.slow && !this.fight) [this.pace, this.hot] = F.slow;
    this.now = F;
    this.id = id;
    this.name = String(name);
    this.t = 0;
    if (at) this.to3.copy(at);
    else this.aim(this.to3);
  }
  /** 出手了：很久沒演、又沒有敵人就演完整的，不然只讓一步 */
  /** 打向天空或石頭（sky）也只讓一步：完整機位是拍星球用的，貼這麼近會被眼前的爆炸糊滿 */
  fired(id: string, sky = false) {
    const F = CINE[id];
    if (!F || (this.now?.free && this.id === id)) return;
    const full = F.big && !sky && !this.fight && this.clock - this.last > REPEAT;
    if (full) this.last = this.clock;
    this.to(id, full ? 'big' : 'fire');
  }
  /** 回到平常的鏡頭 */
  end() {
    this.now = null;
  }
  /** 慢動作：這一幀的時間要乘多少 */
  slow(rd: number) {
    if (this.hot <= 0 || !this.now) return 1;
    this.hot -= rd;
    return lerp(1, this.pace, clamp(this.hot / 0.12, 0, 1));
  }
  /** 準心指著哪裡（真正的鏡頭） */
  private aim(o: V3) {
    const [x, y] = aimAt() as [number, number],
      h = foes.lock ? whereIs(foes.lock) : hitAt(x, y);
    if (h) return o.copy(h);
    const r = ray(x, y);
    return o.copy(r.o).addScaledVector(r.d, 6 * ship.rs);
  }
  /** 每幀，機體擺好之後 */
  update(rd: number) {
    const s = this.s,
      F = this.now,
      busy = this.fight;
    this.t += rd;
    this.clock += rd;
    const press = input.down && !this.was;
    this.was = input.down;
    if (F) {
      const w = WEAPONS[game.weapon]?.id;
      if (!this.ok || w !== this.id || (F.T && this.t > F.T && !F.next)) this.end();
      // 純演出途中玩家又動手了：馬上還給他
      else if (F.free && this.t > 0.05 && (press || input.look)) {
        this.end();
        this.rush = true;
      } else if (F.next && F.T && this.t > F.T) this.to(this.id, F.next, this.to3);
    }
    if (!this.now && input.down && this.ok) this.to(WEAPONS[game.weapon]?.id, 'hold');
    else if (this.now && this.now === CINE[this.id]?.hold && !input.down) this.end();
    const N = this.now,
      T = (N && TALL.matches ? { ...N, ...(N.tall || (N.free && narrow(N))) } : N) as Frame | null,
      k = (TUNE.cine as number) * (busy ? FIGHT : 1),
      f = T?.f ?? (this.rush || !this.ok ? 3 : 0.8);
    if (N) this.rush = false;
    let live = false;
    for (const key of KEYS) {
      let to = T?.[key] ?? REST[key];
      if (key === 'free' && busy) to = 0;
      if (key === 'blur' && busy) to = 0;
      if (key === 'az' || key === 'el' || key === 'roll') to *= k;
      if (key === 'd' || key === 'fov') to = 1 + (to - 1) * k;
      // 焦點跟得比鏡頭快；look 平常沒有意義，保持不動
      if ((key === 'look' || key === 'focus') && !T) to = s[key].x;
      s[key].f = f * (key === 'focus' ? 2.2 : key === 'blur' ? 1.6 : 1);
      sprung(s[key], to, rd);
      if (
        key !== 'look' &&
        key !== 'focus' &&
        Math.abs(s[key].x - REST[key]) > (key === 'az' || key === 'el' || key === 'roll' ? 0.04 : 2e-3)
      )
        live = true;
    }
    this.on = live || !!N;
    if (this.on) this.place(rd);
    eye.cam = this.on ? this.cam : camera;
    dof.set(this.on ? clamp(s.blur.x, 0, 1) : 0, s.focus.x);
  }
  /** 照現在的數值擺好 this.cam */
  private place(rd: number) {
    const { s, cam } = this;
    cam.copy(camera);
    cam.fov = camera.fov * s.fov.x;
    // 準心指著的方向，在鏡頭座標裡（換了視角之後，同一格對應的方向也跟著變）
    const [x, y] = aimAt() as [number, number],
      R = ray(x, y),
      far = this.aim(_a).distanceTo(camera.position);
    this.deep *= Math.pow(far / this.deep, 1 - Math.exp(-rd * 9));
    const P = _p.copy(R.o).addScaledVector(R.d, this.deep),
      c = _c.copy(R.d).applyQuaternion(_q.copy(camera.quaternion).invert());
    c.multiplyScalar(-1 / c.z);
    const z = Math.tan((cam.fov * PI) / 360) / Math.tan((camera.fov * PI) / 360);
    c.x *= z;
    c.y *= z;
    c.normalize();
    // 機體離開畫面時少移一點。free 的時候鏡頭本來就會去看它
    const free = clamp(s.free.x, 0, 1);
    let k = 1;
    if (free < 0.99) {
      let lo = 0,
        hi = 1;
      const open = Math.min(0.2, this.clear(camera, P)) * 0.9;
      this.stand(cam, 1, P, c);
      if (!this.fits(cam, P, open)) {
        for (let i = 0; i < 7; i++) {
          const m = (lo + hi) / 2;
          this.stand(cam, m, P, c);
          if (this.fits(cam, P, open)) lo = m;
          else hi = m;
        }
        k = lerp(lo, 1, free);
      }
    }
    this.stand(cam, k, P, c);
    if (free > 0) {
      // 看向機體與目標之間的某一點
      const a = _a.copy(ship.g.position).sub(cam.position).normalize(),
        b = _b.copy(this.to3).sub(cam.position).normalize(),
        d = a.lerp(b, s.look.x).normalize();
      _y.set(0, 1, 0).applyQuaternion(camera.quaternion);
      _x.crossVectors(d, _y).normalize();
      _y.crossVectors(_x, d);
      _q.setFromRotationMatrix(_m.makeBasis(_x, _y, d.clone().negate()));
      _q.multiply(_r.setFromAxisAngle(_v.set(0, 0, 1), s.roll.x * D));
      cam.quaternion.slerp(_q, free);
      this.keep(cam, free);
    }
    cam.near = Math.min(
      camera.near,
      Math.max(0.002, (cam.position.distanceTo(ship.g.position) - 0.25 * ship.rs) * 0.4),
    );
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  /** 站到機位的 k 成，並轉回來讓準心的那一點留在原地 */
  private stand(cam: THREE.PerspectiveCamera, k: number, P: V3, c: V3) {
    const { s } = this,
      S = ship.g.position,
      v = _v.copy(camera.position).sub(S);
    _x.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _y.set(0, 1, 0).applyQuaternion(camera.quaternion);
    v.applyQuaternion(_q.setFromAxisAngle(_x, -s.el.x * D * k))
      .applyQuaternion(_q.setFromAxisAngle(_y, s.az.x * D * k))
      .multiplyScalar(1 + (s.d.x - 1) * k);
    cam.position.copy(S).add(v);
    // 不鑽進地面
    if (univ.focus) {
      const r = camera.position.length(),
        low = 1 + (r - 1) * 0.35;
      if (cam.position.length() < low) cam.position.setLength(low);
    }
    const a = _a.subVectors(P, cam.position).normalize(),
      b = _b.copy(c).applyQuaternion(camera.quaternion);
    cam.quaternion.copy(camera.quaternion).premultiply(_q.setFromUnitVectors(b, a));
    cam.quaternion.premultiply(_q.setFromAxisAngle(a, -s.roll.x * D * k));
  }
  /** 演出時機體太靠左右邊緣就轉過去一點，手腳才不會被切掉 */
  private keep(cam: THREE.PerspectiveCamera, k: number) {
    const p = _b.copy(ship.g.position).sub(cam.position).applyQuaternion(_q.copy(cam.quaternion).invert()),
      d = -p.z;
    if (d <= 0) return;
    const w = Math.atan(Math.tan((cam.fov * PI) / 360) * cam.aspect),
      r = Math.atan((0.17 * ship.g.scale.x) / d),
      a = Math.atan(p.x / d),
      out = Math.abs(a) - Math.max(0, w - r);
    if (out > 0) cam.quaternion.multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), -Math.sign(a) * out * k));
  }
  /** 機體離準心幾個「機體大小」遠 */
  private clear(cam: THREE.PerspectiveCamera, P: V3) {
    _a.subVectors(ship.g.position, cam.position);
    return (_a.angleTo(_b.subVectors(P, cam.position)) * _a.length()) / ship.g.scale.x;
  }
  /** 機體（連手腳）是不是大致還在畫面裡，也沒有擋住準心 */
  private fits(cam: THREE.PerspectiveCamera, P: V3, open: number) {
    if (this.clear(cam, P) < open) return false;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const p = _b.copy(ship.g.position).applyMatrix4(cam.matrixWorldInverse),
      r = 0.13 * ship.g.scale.x;
    if (p.z > -0.05 * ship.rs) return false;
    const h = -p.z * Math.tan((cam.fov * PI) / 360),
      lift = cam.view?.enabled ? (2 * cam.view.offsetY) / cam.view.height : 0;
    return Math.abs(p.x) + r < h * cam.aspect && p.y - r * 1.3 > -h * (1 + lift) && p.y + r < h * (1 - lift);
  }
  /** 畫圖前：把畫圖用的鏡頭換過去，照真正的鏡頭算好的東西也跟著換 */
  apply(cam: THREE.PerspectiveCamera) {
    if (!this.on) return;
    cam.copy(this.cam);
    U.uCam.value.copy(cam.position).applyQuaternion(world.getWorldQuaternion(_q).invert());
  }
})();
post.lens = cam => dof.draw(cam);
bus.on('weapon.fire', ({ id, sky }) => shot.fired(id, sky));
bus.on('shield.hit', () => shot.now?.free && shot.end());
