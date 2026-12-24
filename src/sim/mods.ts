/* 武器變異登記處：在不改武器本身的前提下，改變它的威力、坑洞、射速，或在命中後追加效果。
   做法：出手時記住是哪一把（Range.by），之後不管隔多久命中，經過 Range 的每一次挖坑與傷害都會套用那把武器裝上的變異。
   加變異：在 src/data/mods.ts 加一列。要存檔或掉落時，存的是 id。 */
import type { HitSpec } from '../data/hits';
import type { P3 } from './math';
import type { Range } from './range';

/** 各項倍率，沒寫就是 1。crater 是坑洞半徑，rate 是射速 */
export interface Scale {
  damage?: number;
  crater?: number;
  foe?: number;
  rate?: number;
}
export interface WeaponMod {
  /** 寫進存檔，不要改名 */
  id: string;
  name: string;
  desc: string;
  /** 能裝在哪幾把武器上；不寫就是全部 */
  weapons?: string[];
  scale?: Scale;
  /** 改寫一次爆炸的規格。要回傳新的物件，不要改原本那份 */
  hit?(h: HitSpec): HitSpec;
  /** 打在地面之後追加的事。這裡造成的傷害不會再觸發變異 */
  after?(n: P3, R: Range): void;
}
const NONE: readonly WeaponMod[] = [],
  ONE: Required<Scale> = { damage: 1, crater: 1, foe: 1, rate: 1 };

export class WeaponModRegistry {
  private defs = new Map<string, WeaponMod>();
  private on = new Map<string, WeaponMod[]>();
  private sums = new Map<string, Required<Scale>>();
  register(...L: WeaponMod[]) {
    for (const m of L) {
      if (this.defs.has(m.id)) throw new Error(`武器變異 ${m.id} 重複登記`);
      this.defs.set(m.id, m);
    }
    return this;
  }
  get(id: string) {
    return this.defs.get(id);
  }
  /** 這把武器能裝的 */
  options(arm: string) {
    return [...this.defs.values()].filter(m => !m.weapons || m.weapons.includes(arm));
  }
  /** 換上這幾個變異。不認得、或不能裝在這把武器上的會略過，回傳實際裝上的 id */
  equip(arm: string, ids: readonly string[]) {
    const L = this.options(arm).filter(m => ids.includes(m.id));
    this.on.set(arm, L);
    const s = { ...ONE };
    for (const m of L) for (const k in m.scale) s[k as keyof Scale] *= m.scale[k as keyof Scale]!;
    this.sums.set(arm, s);
    return L.map(m => m.id);
  }
  /** 這把武器裝了什麼、合計的倍率 */
  of(arm: string) {
    return this.on.get(arm) || NONE;
  }
  scale(arm: string) {
    return this.sums.get(arm) || ONE;
  }
}
