import type { NebulaKind, NebulaSpot } from '../sim/nebula';

/* 星雲與超新星殘骸。加一種外觀就在 NEBULAE 加一筆，加一座固定位置的就在 SPOTS 加一筆，不必改引擎。
   chance 是抽籤的份量（只和同一張表裡的其他筆比）。顏色依序是外圍、內部、最亮的細絲。欄位說明在 src/sim/nebula.ts。
   改 chance、R 或增減筆數會讓銀河其他地方的星雲換樣子（恆星與行星不受影響）。 */
export const NEBULAE: NebulaKind[] = [
  {
    id: 'rose',
    name: '發射星雲',
    note: '年輕恆星把周圍的氣體照得發亮，中間被星風吹空了。',
    chance: 0.28,
    R: [70, 95],
    col: [
      [1, 0.19, 0.26],
      [0.9, 0.24, 0.42],
      [1, 0.6, 0.3],
    ],
    fil: 0.35,
    hole: 0.22,
    shell: 0,
    dust: 1.5,
    thick: 1.3,
    freq: 1.8,
  },
  {
    id: 'amber',
    name: '塵柱星雲',
    note: '濃得化不開的塵埃柱，新的恆星正在裡面成形。',
    chance: 0.2,
    R: [60, 90],
    col: [
      [0.95, 0.42, 0.1],
      [0.06, 0.5, 0.62],
      [1, 0.85, 0.5],
    ],
    fil: 0.2,
    hole: 0.2,
    shell: 0,
    dust: 1.7,
    thick: 1.15,
    freq: 1.7,
  },
  {
    id: 'veil',
    name: '反射星雲',
    note: '自己不發光的冷塵埃，映著附近藍色恆星的光。',
    chance: 0.18,
    R: [45, 60],
    col: [
      [0.1, 0.24, 0.95],
      [0.2, 0.72, 0.85],
      [0.8, 0.92, 1],
    ],
    fil: 0.55,
    hole: 0.14,
    shell: 0,
    dust: 2,
    thick: 0.65,
    freq: 1.8,
  },
  {
    id: 'orchid',
    name: '電離星雲',
    note: '強烈的紫外線把氣體打散成紫色的潮水。',
    chance: 0.14,
    R: [60, 80],
    col: [
      [0.5, 0.14, 0.95],
      [1, 0.3, 0.55],
      [0.7, 0.8, 1],
    ],
    fil: 0.7,
    hole: 0.24,
    shell: 0,
    dust: 1.6,
    thick: 1.2,
    freq: 2.3,
  },
  {
    id: 'remnant',
    name: '超新星殘骸',
    note: '一顆恆星爆炸後往外飛的外殼，中心還留著它的核。',
    chance: 0.2,
    R: [34, 40],
    col: [
      [1, 0.2, 0.12],
      [0.1, 0.62, 0.85],
      [1, 0.8, 0.55],
    ],
    fil: 1,
    hole: 0,
    shell: 1,
    dust: 0,
    thick: 1,
    freq: 2.6,
  },
];

/** 固定位置的星雲。at 是離母星系多遠（光年） */
export const SPOTS: NebulaSpot[] = [
  { id: 'curtain', name: '緋帳星雲', kind: 'rose', at: [-520, -60, -330], R: 135 },
  { id: 'sail', name: '青帆星雲', kind: 'veil', at: [420, -60, -160], R: 80 },
  { id: 'pillars', name: '沉金柱', kind: 'amber', at: [-190, 90, 520], R: 130 },
  { id: 'husk', name: '碎冠遺骸', kind: 'remnant', at: [210, 70, 190], R: 52 },
];
