/* ───────────── 軟鎖定 ─────────────
   按一下就咬住準心附近的敵機、旗艦零件或衛星：鏡頭自己對準它、地平線保持水平，左手推左右就變成繞著它滑步。
   它毀了自動換下一個，沒有了就放開；再按一次、或用力拖曳視角也會放開。
   鎖定時 foes.find 一律回傳它，所以十四種武器與光刃都會打它。附近沒有敵人時，鎖定星球就是回到公轉。
   轉向在 sim/glide.ts 的 track()，戰場跟著滑步轉在 sim/foes.ts 的 frame()。 */
import { $, PI, V3, clamp } from './core';
import { camera } from './render';
import { game } from './state';
import { flight } from './flight';
import { foes, whereIs } from './foes';
import { buzz } from './haptics';
import { hud } from './hud';
import { mid } from './input';
import { ship } from './ship';
import { sfx } from './sound';
import { FOV, rig, univ } from './universe';

const dir = new V3(),
  from = new V3();
export const latch = {
  /** 咬住的那一個，沒有就是 null */
  o: null as any,
  /** 用手拖了多少角度：超過就當成想放開 */
  tug: 0,
  alive: (o: any) =>
    foes.list.includes(o) && o.hp > 0 && o.st !== 'gone' && o.st !== 'tow' && (o.D.moon || foes.prey(o)),
  /** 最適合鎖定的：準心附近的優先，其次是畫面裡最近的，再來才是畫面外的 */
  best(): any {
    const [x, y] = mid(),
      near = foes.find(x, y, 1.8);
    if (near) return near;
    let b = null,
      m = 1e9;
    for (const o of foes.list) {
      if (o.D.moon || !this.alive(o)) continue;
      const d = camera.position.distanceTo(whereIs(o)) * (o.vis ? 1 : 4);
      if (d < m) {
        m = d;
        b = o;
      }
    }
    return b;
  },
  toggle(at?: any) {
    if (!flight.ok() || !['orbit', 'flight'].includes(rig.mode)) return;
    if (this.o && (!at || at === this.o)) return this.free();
    const o = at || this.best();
    if (o) return this.on(o);
    const n = univ.held() || univ.near;
    if (rig.mode === 'orbit') return hud.tip('附近沒有敵人，鏡頭已經對著星球', true);
    if (n && univ.focus === n.p && n.d < 14 * n.p.R) return univ.toggle();
    hud.tip('附近沒有可以鎖定的目標', true);
  },
  on(o: any) {
    if (rig.mode === 'orbit') univ.undock(); // 公轉時鏡頭只能看星球，先離軌才轉得過去
    this.o = o;
    this.tug = 0;
    flight.auto = false;
    flight.stop();
    buzz(14);
    sfx.play('jump', { gain: 0.3, rate: 1.8, offset: 0.5 });
    this.show();
  },
  free() {
    if (!this.o) return;
    this.o = null;
    this.show();
  },
  show() {
    $('#pLock').setAttribute('aria-pressed', !!this.o);
    $('#flk').classList.toggle('on', !!this.o);
  },
  /** 每幀檢查還咬不咬得住 */
  tick(rd: number) {
    if (!this.o) return;
    this.tug *= Math.exp(-rd * 1.5);
    if (rig.mode !== 'flight' || game.mode !== 'play' || flight.goal || this.tug > 0.9) return this.free();
    if (this.alive(this.o)) return;
    const was = this.o;
    this.o = null;
    const n = was.D.moon ? null : this.best();
    if (n && !n.D.moon) this.o = n;
    this.show();
  },
  /** 要對準的方向，以及準心在鏡頭裡的方向（直向手機的準心比畫面中央高） */
  aim() {
    if (!this.o || ship.stun > 0) return null;
    const [x, y] = mid(),
      t = Math.tan((FOV * PI) / 360);
    from
      .set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, -1)
      .multiply(new V3(t * camera.aspect, t, 1))
      .normalize();
    dir
      .copy(this.o.D.moon ? this.o.c : whereIs(this.o))
      .sub(camera.position)
      .normalize();
    return { dir, from };
  },
  /** 滑步時戰場轉多快（弧度／秒） */
  sweep: () => (latch.o && !latch.o.D.part && !latch.o.D.moon ? clamp((rig.ns || 0) * 0.85, -2.2, 2.2) : 0),
};
