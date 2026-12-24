import type { WeaponMod } from '../sim/mods';

/* 武器變異：加一列就能用，不必改武器本身。欄位說明在 src/sim/mods.ts。
   目前還沒有取得的方式，只能用網址試玩：?mods=missile.cluster,rod.heavy（可以疊加）。 */
export const MODS: WeaponMod[] = [
  {
    id: 'missile.cluster',
    name: '子母彈頭',
    desc: '每枚飛彈落地後再撒出三枚小彈。',
    weapons: ['missile'],
    scale: { damage: 0.8 },
    after: (n, R) => R.scatter(n, 3, 0.09, { st: { r: 0.024, depth: 0.45, jag: 0.6, dark: 2 }, base: 0.04 }),
  },
  {
    id: 'rod.heavy',
    name: '貧化核心',
    desc: '穿甲棒更重：坑更大、更痛，但裝填變慢。',
    weapons: ['rod'],
    scale: { damage: 1.4, crater: 1.25, foe: 1.4, rate: 0.6 },
  },
  {
    id: 'overdrive',
    name: '過載電容',
    desc: '所有武器射速提高，單發威力降低。',
    scale: { damage: 0.75, foe: 0.75, rate: 1.6 },
  },
];
