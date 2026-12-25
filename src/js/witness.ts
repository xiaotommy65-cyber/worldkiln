/* ───────────── 毀滅的目擊紀錄 ─────────────
   重播要知道最後一擊打在哪、用什麼打的、當時從哪裡看。平常只記這幾個數字，不錄畫面，所以不花效能；
   真正的重播在 replay.ts，按了才下載。 */
import type { HitSpec } from '../data/hits';
import type { Planet } from '../sim/index';
import { bus } from './bus';
import { $, V3 } from './core';
import { game } from './state';
import { camera } from './render';
import { toLocal } from './fx';
import { rig, univ } from './universe';
import { range } from './range';
import { laser } from './ship';

const last = { n: new V3(), h: null as HitSpec | null, arm: '', t: -9 };
let off = 0;
export const witness = {
  planet: null as Planet | null,
  /** 命中點（星球座標）；沒有明確的一擊時 h 是空的 */
  n: new V3(),
  h: null as HitSpec | null,
  arm: '',
  eye: new V3(),
  rot: 0,
};
/** 在自由飛行中炸掉的，不會跳出結算，改在上方亮一顆按鈕，幾秒後自己收走 */
const reel = (on: boolean) => {
  clearTimeout(off);
  $('#reel').hidden = !on;
  if (on) off = window.setTimeout(() => reel(false), 9000);
};
bus.table({
  'planet.hit'({ n, h }) {
    if (!n) return;
    last.n.copy(n as V3);
    last.h = h;
    last.arm = range.arm;
    last.t = game.t;
  },
  'planet.critical'({ planet }) {
    const W = witness,
      beam = range.arm === 'laser',
      fresh = !beam && game.t - last.t < 1.5;
    W.planet = planet;
    W.h = fresh ? last.h : null;
    W.arm = beam ? 'laser' : fresh ? last.arm : '';
    W.n.copy(beam ? toLocal(laser.end) : fresh ? last.n : toLocal(camera.position));
    W.eye.copy(camera.position);
    W.rot = univ.focus?.rot || 0;
  },
  'planet.dead': () => rig.mode === 'flight' && reel(true),
  'planet.reborn': () => reel(false),
  'warp.start': () => reel(false),
});
