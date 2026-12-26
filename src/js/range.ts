/* ───────────── 武器與畫面的接口 ─────────────
   武器的飛行、命中與傷害在 src/sim（range、shots、arms、melee），數值在 src/data/arms.ts 與 hits.ts。
   這裡把星球、敵人與機體現在的狀況告訴它，並把命中演出來。55、56、58、59 只負責畫。 */
import * as Sim from '../sim/index';
import { Q, V3 } from './core';

export const entities: any[] = [];
export const HIT: any = Sim.HITS; // 每種命中的坑洞、傷害與特效份量，內容在 src/data/hits.ts
export const ARMS = Sim.ARMS;
// 接口的內容由 wire.ts 填上：它要用到幾乎所有東西，分開寫，武器才不必等它
export const port = {} as ConstructorParameters<typeof Sim.Range>[0];
export const range = new Sim.Range(port);
range.mods.register(...Sim.MODS);
// 試玩用：?mods=missile.cluster,rod.heavy
const trial = (Q.get('mods') || '').split(',');
export const refit = (arm: string) => range.mods.equip(arm, trial);
export const impact = (n: any, h: any, axis?: any) => range.impact(n, h, axis);
// 瞄準的東西現在在哪（渲染座標）；n.foe 有值時是敵人
export const spot = (n: any) => new V3().copy(range.spot(n) as any);
// 離鏡頭多近：低空時火光與模型都要跟著縮小
export const nearK = (w: any, a?: any, b?: any) => Sim.nearK(range, w, a, b);
export const deny = () => !range.free;
// 持續效果只掛一份；星球切換時清單會被清空，所以每次都重新確認
export const hold = (fn: any) => {
  if (!entities.includes(fn)) entities.push(fn);
};
/* 出手：s 是 src/sim 的一次出手；draw 每幀畫它，結束時 end(s) 收拾 */
export const run = (s: any, draw: any, end: any = () => {}) =>
  entities.push((dt: any, rd: any) => {
    if (s.advance(dt)) return draw?.(dt, rd);
    end(s);
    return false;
  });

/** 星球越大，同一發炮火的波紋、火光與碎屑越小 */
export const shrink = {
  wave: (o: any) => ({ ...o, max: (o.max ?? 0.6) * range.fine, w: Math.max(0.006, (o.w ?? 0.05) * range.fine) }),
  light: (o: any) => ({ ...o, h: (o?.h ?? 0.25) * range.fine, f: (o?.f ?? 9) / range.fine ** 2 }),
  fx: (o: any) => ({
    ...o,
    v: (o.v ?? 1) * range.fine,
    s: (o.s ?? 1) * range.fine,
    glow: (o.glow ?? 0) * range.fine,
  }),
};
