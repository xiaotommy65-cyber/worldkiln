/* ───────────── 銀河足跡 ─────────────
   去過、打到一半、已清空的恆星系，從存檔的紀錄反推出來，不另外存任何東西。
   星圖拿它畫標記與版圖。清空與否一律問 course.of()：以後恆星系多了新的衛星，就會照實變回「打到一半」。 */
import * as Sim from '../sim/index';
import { bus } from './bus';
import { HOME, oneStar, univ } from './universe';
import { store } from './store';
import { course } from './course';

export interface Mark {
  s: Sim.Star;
  t: Sim.Trail;
}
export const trace = {
  star: new Map<string, Sim.Star | null>(), // 代號 → 恆星；找不到的記成 null，不再找
  /** 清空後還沒在星圖上看過的：打開星圖時從零長出來 */
  fresh: new Set<string>(),
  all: [] as Mark[],
  clear: [] as Sim.Star[],
  links: [] as [number, number][],
  part: 0,
  wide: 0,
  find(id: string) {
    let s = this.star.get(id);
    if (s === undefined) {
      const f = Sim.readStar(id, null)?.star;
      this.star.set(id, (s = f ? oneStar(f) : null));
    }
    return s;
  },
  /** 重新整理一遍。打開星圖、星球毀滅或重建時才呼叫，不要每幀做 */
  scan() {
    const L = Sim.footprints(store.s.been, store.pl.keys());
    L.add(univ.star.id);
    this.all = [];
    for (const id of L) {
      const s = id === HOME.id ? HOME : this.find(id);
      if (s) this.all.push({ s, t: course.of(s) });
    }
    this.clear = this.all.filter(m => m.t === 'clear').map(m => m.s);
    this.part = this.all.filter(m => m.t === 'part').length;
    Object.assign(this, Sim.realm(this.clear));
    return this;
  },
};
bus.table({
  'planet.dead': () => void (course.left(univ.star) || trace.fresh.add(univ.star.id)),
  'planet.reborn': () => void trace.fresh.delete(univ.star.id),
});
