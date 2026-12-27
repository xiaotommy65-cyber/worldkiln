/* 事件中心：發生了什麼事，只在發生的地方說一次；要跟著反應的（統計、電文、震動、音效、無線電）自己來訂閱。
   規矩：訂閱的人只能演出或記錄，不能回頭改規則；會影響勝負的事照舊直接呼叫。
   加事件：在 GameEvents 加一行，發生的地方 emit，想反應的地方 on。名稱是「對象.發生的事」。 */
import type { Foe } from './foes';
import type { SquadPlan } from '../data/foes';
import type { Planet } from './galaxy';
import type { EventDef } from './events';
import type { HitSpec } from '../data/hits';
import type { P3 } from './math';

type Nothing = Record<string, never>;
export interface GameEvents {
  /** 玩家開火；id 是武器（光刃是 blade） */
  'weapon.fire': { id: string; sky?: boolean };
  /** 換了武器，零件開始重組；rate 是換裝聲的高低 */
  'weapon.swap': { id: string; rate: number };
  /** 光刃砍中：step 是第幾刀（0–2） */
  'blade.hit': { step: number };
  /** 光刃砍在星球上（每一刀算一次） */
  'blade.land': Nothing;
  /** 光刃的收尾突刺 */
  'blade.thrust': Nothing;
  /** 長槍蓄滿第 lv 段（1–3） */
  'lance.lock': { lv: number };
  /** 擲出去的長槍回到手上 */
  'lance.back': Nothing;
  /** 重力抓鉤：抓住了（kind 見 grapple.ts 的 Catch）、甩滿第 lv 段、放手（e 甩了幾段）、砸中 */
  'grapple.latch': { kind: string };
  'grapple.tight': { lv: number };
  'grapple.fling': { e: number; mass: number };
  'grapple.hit': { e: number; ground: boolean };
  /** 次元斬：線又壓到一架（n 是第幾架）、蓄滿第 lv 段、收刀、裂開（n 是線上有幾架） */
  'rift.mark': { n: number };
  'rift.lock': { lv: number };
  'rift.sheathe': { e: number };
  'rift.split': { e: number; n: number; ground: boolean };
  /** 電弧網：跳到第 n 個、整條網過載、落在地面（sea 是會導電的表面） */
  'arc.hop': { n: number; at: P3 };
  'arc.over': { n: number; at: P3 };
  'arc.land': { sea: boolean; at: P3 };
  /** 鐵拳：抓住了（big 是旗艦零件或衛星，只扯下一塊）、捏爆、蓄滿第 lv 段、打中（foe 是打在敵人身上） */
  'fist.grab': { big: boolean };
  'fist.crush': Nothing;
  'fist.tight': { lv: number };
  'fist.hit': { e: number; foe: boolean };
  /** 大爆炸打在地面：n 是球面方向，w 是世界座標 */
  'planet.hit': { n: P3; w: P3; h: HitSpec };
  /** 星球受傷：這次少了多少完整度、死了多少人、還剩多少完整度；deep 是真的削掉了地殼 */
  'planet.hurt': { lost: number; killed: number; left: number; deep: boolean };
  /** 打穿地核、命中結冰的地表 */
  'planet.pierce': Nothing;
  'planet.iced': Nothing;
  /** 發生災變；first 是玩家第一次看到這種 */
  'planet.disaster': { event: EventDef; first: boolean };
  /** 開始崩解、炸開、重建完成 */
  'planet.critical': { planet: Planet };
  'planet.dead': { planet: Planet };
  'planet.reborn': { planet: Planet };
  /** 居民開始撤離 */
  'planet.flee': Nothing;
  /** 敵方來了一隊；squad 是空的代表單獨一台機甲 */
  'foe.wave': { first: boolean; squad: SquadPlan | null };
  /** 打中敵人；hard 是穿甲（穿甲棒、光刃、長槍），或目標正結冰、失去平衡 */
  'foe.hit': { foe: Foe; hard: boolean };
  /** 擊落一架；chain 是連續擊落數 */
  'foe.down': { foe: Foe; chain: number };
  /** 擊落後掉了東西；目前沒有艦船會掉，登記掉落表之後才會有 */
  'foe.drop': { foe: Foe; item: string };
  /** 這一隊全滅 */
  'foe.clear': Nothing;
  /** 閃過敵方機甲的突擊 */
  'foe.whiff': { foe: Foe };
  /** 護盾被打中（side 是左 -1 右 1）、耗盡、恢復 */
  'shield.hit': { side: number; left: number };
  'shield.down': Nothing;
  'shield.up': Nothing;
  /** 駐軍：看見、開戰、下一波要來了、旗艦進場、攻破 */
  'fort.seen': Nothing;
  'fort.war': Nothing;
  'fort.wave': { stage: number };
  'fort.flag': { shielded: boolean };
  'fort.won': { planet: Planet; clean: boolean };
  /** 旗艦：零件爆開（note 是接下來的提示）、主砲蓄力、被打斷、發射、連環爆的一下、斷成兩截 */
  'flag.part': { part: string; note: string };
  'flag.charge': Nothing;
  'flag.jam': Nothing;
  'flag.fire': Nothing;
  'flag.split': Nothing;
  /** 衛星：第一次看見、碎裂、砸在星球上 */
  'moon.seen': Nothing;
  /** at：在哪裡（渲染座標） */
  'moon.break': { at: P3 };
  'moon.crash': { at: P3 };
  /** 到了這顆星球：note 是第一次遇到這一型時的說明，hint 是還沒引爆的要害 */
  'planet.sense': { note?: string; hint?: string };
  /** 躍遷：出發（ly 是距離，光年）、抵達 */
  'warp.start': { to: Planet; ly: number };
  'warp.end': { at: Planet };
  /** 選了小行星帶或彗星當目的地（name 是名字）、飛進小行星帶 */
  'belt.near': { name: string };
  'belt.enter': Nothing;
  /** 飛進一片星雲 */
  'nebula.enter': { name: string; kind: string };
  /** 變形開始、最後一塊卡進去 */
  'ship.morph': { mech: boolean };
  'ship.lock': Nothing;
  /** 衝刺、機甲噴射、側閃、煞車（hard 是甩尾等級的） */
  'ship.dash': { kind: 'dash' | 'boost' | 'dodge' };
  'ship.brake': { hard: boolean };
  /** 自動導航：出發、抵達、玩家接手 */
  'auto.go': { name: string };
  'auto.end': { name: string; belt: boolean };
  'auto.off': Nothing;
  /** 進度寫不進去、開場時沒讀到星球的損傷 */
  'save.fail': Nothing;
  'save.slow': Nothing;
  /** 要用的程式還沒下載到 */
  'part.miss': Nothing;
  /** 達成成就 */
  'feat.done': { id: string; name: string };
}
export type Emit<E = GameEvents> = <K extends keyof E>(name: K, e: E[K]) => void;

export class EventBus<E> {
  private subs = new Map<keyof E, ((e: never) => void)[]>();
  /** oops 收到訂閱者丟出的錯。一個人出錯不影響其他人，也不會打斷正在進行的戰鬥 */
  constructor(private oops: (err: unknown, name: keyof E) => void) {}
  /** 訂閱，回傳取消訂閱的函式 */
  on<K extends keyof E>(name: K, f: (e: E[K]) => void): () => void {
    this.subs.set(name, [...(this.subs.get(name) || []), f]);
    return () => {
      this.subs.set(
        name,
        (this.subs.get(name) || []).filter(x => x !== f),
      );
    };
  }
  /** 照一張表訂閱：{ 事件: 反應 } */
  table(t: { [K in keyof E]?: (e: E[K]) => void }): () => void {
    const off = (Object.keys(t) as (keyof E)[]).map(k => this.on(k, t[k]!));
    return () => off.forEach(f => f());
  }
  /** 當場依訂閱順序通知。過程中有人訂閱或取消，下一次才生效 */
  emit: Emit<E> = (name, e) => {
    const L = this.subs.get(name);
    if (!L) return;
    for (const f of L)
      try {
        (f as (e: unknown) => void)(e);
      } catch (err) {
        this.oops(err, name);
      }
  };
}
