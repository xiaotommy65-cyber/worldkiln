/* ───────────── 手機的返回鍵 ─────────────
   瀏覽器的返回本來會直接離開遊戲。所以進遊戲後先墊一層紀錄：按返回只會退掉這一層，我們關掉星圖、選單或攝影無人機，再墊回去。
   什麼都沒開時先提醒一句，兩秒半內再按一次才真的離開。開始畫面不攔。 */
import { hud } from './hud';
import { late } from './late';
import { map } from './map';
import { ui } from './ui';

const LAYER = 'worldkiln';
let on = false;
const push = () => {
  try {
    if (history.state !== LAYER) history.pushState(LAYER, '');
  } catch {} // 有些內嵌的頁面不准動紀錄
};
export const back = {
  /** 進遊戲時呼叫一次 */
  arm() {
    if (!on)
      addEventListener('popstate', () => {
        if (history.state === LAYER) return;
        const D = late.drone.now?.drone;
        if (D?.on) {
          D.close();
          return push();
        }
        const F = late.studio.now?.studio;
        if (F?.on) {
          F.close();
          return push();
        }
        if (map.on || ui.on) {
          map.open(false);
          ui.close();
          return push();
        }
        if (ui.title) return;
        hud.tip('再按一次返回就離開遊戲', true);
        setTimeout(push, 2500);
      });
    on = true;
    push();
  },
};
