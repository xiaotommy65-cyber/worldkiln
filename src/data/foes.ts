import type { UnitDef } from '../sim/units';

/* 敵人種類與編隊。
   hp 血量、size 畫出來的大小、r 鎖定用的半徑、gap 彼此保持的距離、big 大型（爆炸、獎勵都加重）、
   back 擊落後回多少護盾、pop 爆炸大小、face 隨時盯著玩家、tail 尾焰的位置與疏密、max 同時最多畫幾架、
   minor 不算敵機（飛彈：不計擊落數，也不影響下一批何時來）、part 旗艦的零件，位置與動作在 sim/fort.ts。
   加一種新敵人：這裡加一列，sim/foes.ts 的 think 寫動作，js/foes.ts 的 HULLS 做造型。只換數值或編隊不必動程式。 */
export interface FoeKind {
  hp: number;
  size: number;
  r: number;
  gap: number;
  back: number;
  pop: number;
  max: number;
  big?: boolean;
  face?: boolean;
  tail?: [number, number];
  minor?: boolean;
  part?: boolean;
  moon?: boolean;
  /** 不是敵人，只是瞄準的一點或一顆太空石頭（sim/mark.ts） */
  mark?: boolean;
}
const part = (hp: number, r: number, pop: number): FoeKind => ({
  hp,
  size: 1,
  r,
  gap: 0,
  back: 0,
  pop,
  max: 0,
  part: true,
});
export const KINDS = {
  jet: { hp: 100, size: 1, r: 0.09, gap: 0.4, back: 0.35, pop: 1, tail: [0.068, 0.016], max: 16 } as FoeKind,
  mech: { hp: 340, size: 1.12, r: 0.15, gap: 0.4, big: true, back: 0.6, pop: 1.7, face: true, max: 6 } as FoeKind,
  swarm: { hp: 26, size: 1.15, r: 0.06, gap: 0.13, back: 0.08, pop: 0.5, tail: [0.034, 0.034], max: 18 } as FoeKind,
  boat: { hp: 210, size: 1.25, r: 0.15, gap: 0.5, big: true, back: 0.45, pop: 1.5, face: true, max: 4 } as FoeKind,
  aegis: { hp: 240, size: 1.25, r: 0.17, gap: 0.5, big: true, back: 0.5, pop: 1.6, face: true, max: 4 } as FoeKind,
  seeker: {
    hp: 12,
    size: 1,
    r: 0.045,
    gap: 0,
    back: 0.04,
    pop: 0.42,
    tail: [0.03, 0.02],
    max: 12,
    minor: true,
  } as FoeKind,
  gen: part(900, 0.15, 1.6),
  eng: part(700, 0.16, 1.6),
  turA: part(450, 0.1, 1.4),
  turB: part(450, 0.1, 1.4),
  core: part(3000, 0.12, 2),
};
export type KindName = keyof typeof KINDS;
/** 以現有種類為底的艦船：like 是底，其餘寫不同的地方（欄位見 sim/units.ts 的 UnitDef） */
export const VARIANTS: ({ id: string; like: KindName } & Partial<Omit<UnitDef, 'id' | 'kind'>>)[] = [];
/** 每種艦船各幾架，鍵是登記過的 id */
export type Wave = Record<string, number>;
/* 編隊：n 是這一批的架數（5 以上），of 回傳各種各幾架，總數不能超過 n；有大型機時少放幾架攔截機。
   heavy 是完整度 55% 以下才會出現的 */
export interface SquadPlan {
  tip: string;
  heavy?: boolean;
  of(n: number): Wave;
}
export const SQUADS: SquadPlan[] = [
  { tip: '敵方攔截機接近', of: n => ({ jet: n }) },
  { tip: '敵方蜂群機接近', of: n => ({ jet: Math.max(1, n - 6), swarm: Math.min(6, n - 1) }) },
  { tip: '敵方飛彈艇接近，飛彈可以打掉', of: n => ({ boat: n > 6 ? 2 : 1, jet: n - 3 }) },
  { tip: '敵方護盾艦接近，先打它', of: n => ({ aegis: 1, jet: n - 2 }) },
  { heavy: true, tip: '敵方機甲接近', of: n => ({ mech: n > 6 ? 2 : 1, jet: n - 3 }) },
  {
    heavy: true,
    tip: '敵方機甲與蜂群機接近',
    of: n => ({ mech: 1, swarm: Math.min(6, n - 1), jet: Math.max(0, n - 7) }),
  },
  { heavy: true, tip: '敵方機甲與護盾艦接近', of: n => ({ mech: 1, aegis: 1, jet: n - 3 }) },
  { heavy: true, tip: '敵方機甲與飛彈艇接近', of: n => ({ mech: 1, boat: 1, jet: n - 3 }) },
];
