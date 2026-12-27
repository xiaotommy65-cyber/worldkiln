/* ───────────── 介面讓位給風景 ─────────────
   兩件事，都只改淡入淡出，不改位置：
   hush  停在軌道上或自動航行時，一陣子沒碰就把整套介面收掉，只剩太空；碰一下、按一鍵、動滑鼠就全部回來。
         收起時上方的鍵不收點擊：第一下只是叫醒，不會誤按到躍遷；兩手的戰鬥鍵照樣按得到。
   glide 推著搖桿飛的時候，用不到的導航與時間鍵先退到後面（和開火時的 body.fight 同一組樣式）。
   頭盔裡平常就收得很乾淨（suit.ts），它自己的線條不歸這裡管。設定可以關；測試預設 hush=0。 */
import { Q } from './core';
import { game } from './state';
import { rig } from './universe';
import { foes } from './foes';
import { flight } from './flight';
import { guide } from './guide';
import { input } from './input';
import { map } from './map';
import { store } from './store';
import { ui } from './ui';
import { pace } from './loop';
import { benching } from './late';
import { entities } from './range';
import { charger } from './weapons';

const REST = 9, // 幾秒沒碰才收；鏡頭 14 秒開始慢慢繞（camwork），介面要先讓開
  RUN = 2.5; // 連續推著搖桿幾秒才算在飛
export const hush = {
  on: false,
  glide: false,
  t: 0,
  run: 0,
  act: 0,
  woke: false,
  init() {
    // 手指碰到的當下就回來，不等下一幀
    for (const e of ['pointerdown', 'keydown', 'wheel'])
      addEventListener(
        e,
        () => {
          this.woke = this.on && e === 'pointerdown';
          this.put('hush', (this.on = false));
        },
        { passive: true, capture: true },
      );
    // 瀏覽器放開手指時才決定點到誰，那時鍵已經回來了：叫醒的那一下不算按到它們
    addEventListener(
      'click',
      e => {
        if (!this.woke || !(e.target as Element).closest?.('#time,#worlds,#nb,#arms,#marks')) return;
        e.stopImmediatePropagation();
        e.preventDefault();
      },
      true,
    );
  },
  put(k: string, v: boolean) {
    if (document.body.classList.contains(k) !== v) document.body.classList.toggle(k, v);
  },
  tick(rd: number) {
    const go = flight.mv.lengthSq() > 0 || Object.values(input.keys).some(Boolean),
      free = game.mode === 'play' && ['orbit', 'flight'].includes(rig.mode) && !ui.on && !ui.title && guide.i < 0,
      busy =
        !free ||
        go ||
        map.on ||
        input.down ||
        !!entities.length ||
        foes.busy ||
        !!foes.lock ||
        charger().on ||
        benching() ||
        pace.act !== this.act;
    this.act = pace.act;
    this.t = busy ? 0 : this.t + rd;
    const on = this.t > REST && !!store.s.hush && Q.get('hush') !== '0';
    if (on !== this.on) this.put('hush', (this.on = on));
    this.run = go && free ? this.run + rd : 0;
    const glide = this.run > RUN;
    if (glide !== this.glide) this.put('glide', (this.glide = glide));
  },
};
