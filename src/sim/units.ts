/* 艦船與陣營登記處：有哪些艦船、屬於誰、誰打誰、怎麼行動、擊落後掉什麼。
   加一種艦船：在 src/data/foes.ts 的 UNITS 加一列。like 指定以哪一種為底（沿用它的造型與動作），其餘只寫不同的地方。
   要全新的動作：brain(名稱, 函式) 登記一套，艦船的 brain 填那個名稱。 */
import type { FoeKind } from '../data/foes';
import type { Foe, Squad } from './foes';

export interface Faction {
  id: string;
  name: string;
  against: string[];
  livery: number;
}
export interface Drop {
  item: string;
  /** 掉落機率 0–1 */
  chance: number;
}
export interface UnitDef extends FoeKind {
  id: string;
  /** 造型與動作照哪一種（KINDS 裡的名稱） */
  kind: string;
  /** 固定屬於哪個陣營；不寫就跟著派它來的那一方 */
  side?: string;
  brain?: string;
  drops?: Drop[];
}
/** 每幀決定怎麼移動、要不要出手。回傳 false 表示這一幀照原本的動作走 */
export type Brain = (S: Squad, o: Foe, dt: number) => boolean;

export class UnitAndFactionRegistry {
  private units = new Map<string, UnitDef>();
  private sides = new Map<string, Faction>();
  private brains = new Map<string, Brain>();
  private war = new Set<string>();
  /** 登記一種艦船。like 是已經登記過的 id */
  unit(d: { id: string; like?: string } & Partial<Omit<UnitDef, 'id' | 'kind'>>) {
    if (this.units.has(d.id)) throw new Error(`艦船 ${d.id} 重複登記`);
    const { like, ...own } = d,
      base = like === undefined ? null : this.unitOf(like);
    this.units.set(d.id, { kind: d.id, ...base, ...own } as UnitDef);
    return this;
  }
  unitOf(id: string) {
    const u = this.units.get(id);
    if (!u) throw new Error(`沒有登記過艦船 ${id}`);
    return u;
  }
  faction(f: Faction) {
    this.sides.set(f.id, f);
    for (const e of f.against) this.feud(f.id, e, true);
    return this;
  }
  sideOf(id: string) {
    return this.sides.get(id);
  }
  /** 兩方開戰或停火 */
  feud(a: string, b: string, on: boolean) {
    for (const k of [`${a}|${b}`, `${b}|${a}`]) on ? this.war.add(k) : this.war.delete(k);
  }
  hostile(a: string, b: string) {
    return this.war.has(`${a}|${b}`);
  }
  brain(name: string, f: Brain) {
    this.brains.set(name, f);
    return this;
  }
  brainOf(o: Foe) {
    const b = (o.D as UnitDef).brain;
    return b === undefined ? undefined : this.brains.get(b);
  }
  /** 擊落後掉了什麼；沒掉就是空的 */
  loot(o: Foe, roll: () => number = Math.random) {
    return ((o.D as UnitDef).drops || []).filter(d => roll() < d.chance).map(d => d.item);
  }
}
