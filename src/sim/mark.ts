/* ───────────── 沒有敵人、也沒有星球時打什麼 ─────────────
   太空裡的武器和打敵人走同一條路，只是目標換成 Mark：看起來像一架敵機，其實是「眼前一段距離外的一點」或一顆太空石頭。
   一點（point）：固定在玩家前方，跟著玩家一起前進，打不壞，武器飛到那裡照樣炸開。
   石頭（stone）：小行星帶的岩石，血量照大小算，歸零時由畫面那邊碎開。球心與大小每次都重新問，因為它一直在往後退。
   Mark 不進敵人名單（Squad.list），所以不會被數成敵人、不會還手，也不會被鎖定。 */
import type { FoeKind } from '../data/foes';
import type { Foe } from './foes';
import type { P3 } from './math';
import { Vec3 } from './vec';

/** 一點：離眼睛幾個機體遠。機砲打得更遠 */
export const AHEAD = 3.2;
const KIND: FoeKind = { hp: 1, size: 1, r: 0.08, gap: 0, back: 0, pop: 0, max: 0, mark: true };
const base = () => ({
  id: 0,
  kind: 'mark',
  D: KIND,
  max: 1,
  v: new Vec3(),
  p: new Vec3(),
  fw: new Vec3(0, 0, 1),
  st: 'mark',
  t: 0,
  cd: 0,
  dc: 0,
  ph: 0,
  sp: 0,
  slot: 0,
  side: 1,
  n: 0,
  hit: 0,
  chg: 0,
  ice: 0,
  stag: 0,
  seen: 0,
  stung: 0,
  ld: 0,
  arm: 0,
  sw: 0,
  lg: 0,
  sx: 0,
  sy: 0,
  sr: 0,
  vis: true,
});

/** 眼前的一點。at 每次重算它現在在哪（渲染座標） */
export function point(at: (o: Vec3) => Vec3): Foe {
  const w = new Vec3();
  return {
    ...base(),
    hp: 1,
    get w() {
      return at(w);
    },
  };
}

/** 太空石頭：c 球心、R 半徑（渲染座標）、hp 還剩多少血 */
export interface Rock {
  c: P3;
  R: number;
  hp: number;
}
/** 一顆石頭當目標：瞄的是面向玩家的那一面，否則爆炸會悶在石頭裡面看不到 */
export function stone(o: Rock, eye: () => P3): Foe {
  const w = new Vec3(),
    d = new Vec3();
  return {
    ...base(),
    rock: o,
    get hp() {
      return o.hp;
    },
    set hp(x) {
      o.hp = x;
    },
    get c() {
      return o.c;
    },
    get R() {
      return o.R;
    },
    get w() {
      d.copy(eye()).sub(o.c);
      return w.copy(o.c).addScaledVector(d, (0.85 * o.R) / Math.max(d.length(), o.R, 1e-6));
    },
  };
}
