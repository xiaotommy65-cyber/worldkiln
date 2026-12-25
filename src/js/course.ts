/* ───────────── 領航 ─────────────
   「接下來去哪」只有這裡能回答：下一站、飛往、星圖、結算、開始畫面都來問。規則在 src/sim/nav.ts。
   玩家自己選的目的地（univ.picked）永遠優先，到了之後才輪到這裡的建議。 */
import * as Sim from '../sim/index';
import { game } from './state';
import { info, stars, systemOf, systems, univ } from './universe';
import { store } from './store';

export const TRAIL: Record<Sim.Trail, string> = { new: '沒去過', been: '去過', part: '打到一半', clear: '已清空' };
const orb = (p: any): Sim.Orb => ({
  gone: course.gone(p),
  hurt: p === univ.focus ? game.integrity < 100 : p.st.integrity < 100,
});
export const course = {
  /** 這顆星球毀滅了沒。眼前這顆要看遊戲狀態：p.st 要離開或存檔時才更新 */
  gone(p: any): boolean {
    return p === univ.focus ? ['dead', 'critical'].includes(game.mode) : !!p.st.dead;
  },
  left: (s: any): number => systemOf(s).filter((p: any) => !course.gone(p)).length,
  /** 恆星系打到哪了。沒有紀錄的不必生成行星，一次問幾百顆也很快 */
  of(s: any): Sim.Trail {
    const been = !!store.s.been[s.id] || s.id === univ.star.id,
      y = systems.peek(s);
    if (y) return Sim.trailOf(y.map(orb), been);
    for (let i = 0; i < 12; i++) if (store.pl.has(s.id + '/' + i)) return Sim.trailOf(systemOf(s).map(orb), been);
    return been ? 'been' : 'new';
  },
  /** 建議的下一站：行星，或整個恆星系都清空時的另一顆恆星 */
  key: '',
  memo: null as any,
  next(): any {
    const L = Sim.tourOf(univ.planets) as any[], // 伴星緊跟在巨行星後面
      k = [univ.star.id, L.indexOf(univ.focus), univ.nearStars[0]?.s.id, L.map(p => +this.gone(p)).join('')].join();
    if (k === this.key) return this.memo;
    const i = Sim.nextOrb(L.map(orb), L.indexOf(univ.focus));
    let t = i < 0 ? null : L[i];
    // 只剩眼前這顆：先把它打完，不催玩家離開，但按了還是能走
    for (let n = 12; !t && n < 2000; n *= 5)
      t = Sim.nextStar(
        stars.near(univ.gal, n).map((x: any) => x.s),
        s => this.of(s),
      );
    this.key = univ.nearStars.length ? k : '';
    return (this.memo = t);
  },
  /** 按下「下一站」或「飛往」會去哪：玩家選的優先，已經在那裡、或不是自己選的又已經毀滅，就用建議 */
  goal(): any {
    const T = univ.target;
    if (!T || T === univ.focus || T.id === univ.star.id || (T.pos && !univ.picked && this.gone(T))) return this.next();
    return T;
  },
  name: (t: any): string => t.name || Sim.nebulaOf(t)?.name || info(t).name,
};
