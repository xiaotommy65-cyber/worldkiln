/* ───────────── 手機震動 ─────────────
   只有支援震動的裝置（多數安卓瀏覽器）會動，iPhone 的瀏覽器不開放。數字是毫秒：震、停、震…… */
import type { GameEvents } from '../sim/bus';
import { CALM, TUNE } from './core';
import { bus } from './bus';
import { store } from './store';

type Beat = number | number[];
// 設定裡關掉、動態效果關掉、或畫面晃動調成 0 時不震；沒碰過畫面前瀏覽器也不允許
export const buzz = (p: Beat) => {
  if (p && store.s.buzz && !CALM && TUNE.shake > 0 && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(p);
};
let end = 0; // 目前這段震動到什麼時候
/** 按鍵的輕震。新的震動會蓋掉舊的，所以爆炸還在震時讓給它 */
export const tap = (p: Beat) => {
  if (performance.now() >= end) buzz(p);
};
// 出手：越重的武器震越久，連發的不震
const SHOT: Record<string, number> = {
    missile: 20,
    freeze: 18,
    cutter: 22,
    drones: 20,
    flare: 26,
    lance: 0,
    grapple: 12,
    rift: 0,
    fist: 16,
    arc: 20,
  },
  LIGHT = ['laser', 'gatling', 'blade'];
const BEAT: { [K in keyof GameEvents]?: Beat | ((e: GameEvents[K]) => Beat) } = {
  // 命中：越重的震越久，飛彈那種小爆炸輕輕一下；連續的小傷不震
  'planet.hit': e => (e.h.punch && e.h.punch[0] >= 0.15 ? Math.round(6 + e.h.punch[0] * 45) : 0),
  'weapon.fire': e => (LIGHT.includes(e.id) ? 0 : (SHOT[e.id] ?? 32)),
  'planet.dead': [80, 40, 60, 40, 240],
  'weapon.swap': [6, 40, 6, 40, 16],
  'blade.hit': e => (e.step === 2 ? [10, 20, 45] : 18),
  'blade.thrust': [10, 20, 45],
  'lance.lock': e => [10, 30, 14 + e.lv * 9],
  'lance.back': [8, 20, 14],
  'grapple.latch': [22, 26, 12],
  'grapple.tight': e => [10, 26, 14 + e.lv * 9],
  'grapple.fling': e => Math.round(16 + 8 * e.e + 6 * e.mass),
  'grapple.hit': e => (e.ground ? 0 : [24, 18, Math.round(30 + 20 * e.e)]),
  // 次元斬：壓到誰輕輕一跳；收刀一聲脆的，安靜，裂開才是重的
  'rift.mark': 7,
  'rift.lock': e => [8, 24, 10 + e.lv * 8],
  'rift.sheathe': 16,
  'rift.split': e => (e.e ? [Math.round(24 + 16 * e.e), 26, Math.round(12 + 10 * e.e)] : 18),
  // 電弧網：跳得越多越密，過載一記重的
  'arc.hop': 6,
  'arc.over': e => [14, 10, 14, 10, Math.min(80, 16 + 7 * e.n)],
  'arc.land': e => (e.sea ? [30, 20, 12, 30, 10, 40, 8] : [26, 14, 12]),
  'fist.grab': [16, 20, 34],
  'fist.crush': [8, 14, 8, 14, 60],
  'fist.tight': e => [10, 24, 16 + e.lv * 10],
  'fist.hit': e => [30, 16, Math.round(36 + 24 * e.e)],
  'foe.down': e => (e.foe.D.big ? [20, 20, 50] : [12, 14, 24]),
  'shield.hit': [26, 20, 14],
  'shield.down': [60, 40, 90],
  'shield.up': 20,
  'flag.part': [20, 20, 60],
  'flag.split': [40, 30, 120],
  'moon.break': [40, 30, 80],
  'moon.crash': [80, 30, 140],
  'ship.morph': [14, 60, 18, 90, 30],
  'ship.lock': [8, 20, 30],
  'ship.dash': e => ({ dash: [18, 30, 12], boost: [10, 14, 8], dodge: 16 })[e.kind],
  'ship.brake': e => (e.hard ? [20, 30, 40] : [10, 20, 24]),
  'auto.end': [20, 30, 40],
};
for (const k in BEAT) {
  const b = BEAT[k as keyof GameEvents] as Beat | ((e: unknown) => Beat);
  bus.on(k as keyof GameEvents, e => {
    const p = typeof b === 'function' ? b(e) : b;
    if (p) end = performance.now() + (typeof p === 'number' ? p : p.reduce((a, v) => a + v, 0));
    buzz(p);
  });
}
