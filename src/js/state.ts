/* ───────────── 遊戲狀態 ─────────────
   只放資料，不引用任何畫面，所以誰都可以讀 */
import * as Sim from '../sim/index';

export const game = {
  mode: 'boot',
  planet: null as any,
  weapon: 0,
  time: 1,
  integrity: 100,
  total: 1,
  alive: 1,
  shown: 1,
  dead: 0,
  slow: 1,
  t: 0,
};
export const pilot = new Sim.Pilot(); // 護盾、失控、無敵時間
