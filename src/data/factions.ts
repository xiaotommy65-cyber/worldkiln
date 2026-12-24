import type { Faction } from '../sim/units';

/* 陣營：against 列出會互相開火的對象（單向寫一邊就算數）。玩家是 player。id 會寫進存檔，不要改名。
   livery 是敵機塗裝（foe.frag 的 uLiv）：0 深紅、1 聯邦、2 旗艦。 */
export const FACTIONS: Faction[] = [
  { id: 'player', name: '本艦', against: ['militia', 'fed'], livery: 0 },
  { id: 'militia', name: '邊境民兵', against: [], livery: 0 },
  { id: 'fed', name: '聯邦', against: [], livery: 1 },
];
