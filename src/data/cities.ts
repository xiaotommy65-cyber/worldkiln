/* 城市配方。一座城市＝幾筆資料，三層往上疊，每一層都能重複使用：
   PARTS 建築（用方塊疊出來）→ DISTRICTS 市區（用哪些建築、多高）→ CIVS 文明（整顆星球的地面顏色、燈光、有哪些市區）。
   哪種星球用哪些文明，寫在 planets.ts 的 town。要加新的城市：在這裡加一筆，不必改任何引擎程式。欄位說明在 sim/city.ts。 */
import type { Block, Civ, District } from '../sim/city';

/* 三個小幫手，寫起來才不會是一長串數字。長度單位都是「這棟的大小」，y 是離地高度 */
const { PI, sin, cos } = Math;
/** 八角柱：兩個方塊轉 45 度疊在一起。r 半徑、y 底、h 高 */
const oct = (r: number, y: number, h: number, taper = 1, skin: Block['skin'] = 'wall', x = 0, z = 0): Block[] =>
  [0, PI / 4].map((yaw, i) => ({ x, z, y, w: r * 1.8, d: r * 1.8, h: h * (i ? 0.985 : 1), taper, yaw, skin }));
/** 一圈環，n 段 */
const hoop = (n: number, r: number, y: number, w: number, h: number, skin: Block['skin'] = 'wall'): Block[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * PI * 2;
    return { x: cos(a) * r, z: sin(a) * r, y, w, d: 2.06 * r * Math.tan(PI / n), h, yaw: -a, skin };
  });
/** 一根斜的梁，在 yaw 方向的垂直面裡從 (x0,y0) 到 (x1,y1) */
const beam = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  taper = 1,
  yaw = 0,
  skin: Block['skin'] = 'metal',
) => ({
  x: x0 * cos(yaw),
  z: x0 * -sin(yaw),
  y: y0,
  w,
  d: w,
  to: [x1 - x0, y1 - y0] as [number, number],
  taper,
  yaw,
  skin,
});

export const PARTS: Record<string, Block[]> = {
  // 街區裡的普通大樓
  slab: [{ w: 1, d: 0.62, h: 1 }],
  block: [
    { w: 1, d: 1, h: 0.7 },
    { w: 0.6, d: 0.7, y: 0.7, h: 0.3, x: 0.12 },
  ],
  bar: [{ w: 1.7, d: 0.42, h: 0.8 }],
  annex: [
    { w: 0.6, d: 0.7, h: 1, x: -0.3 },
    { w: 0.8, d: 1.1, h: 0.42, x: 0.25 },
  ],
  court: [
    { w: 0.32, d: 1.2, h: 0.75, x: -0.5 },
    { w: 0.32, d: 1.2, h: 0.6, x: 0.5 },
    { w: 0.8, d: 0.3, h: 0.9, z: 0.45 },
  ],
  step: [
    { w: 1, d: 0.9, h: 0.5 },
    { w: 0.72, d: 0.62, y: 0.5, h: 0.32 },
    { w: 0.4, d: 0.36, y: 0.82, h: 0.18, skin: 'glass' },
  ],
  shaft: [{ w: 0.7, d: 0.7, h: 1, taper: 0.72, skin: 'glass' }],
  // 尖塔：三段收分，頂上一根天線
  spire: [
    { w: 1.5, d: 1.5, h: 0.09, taper: 0.8 },
    { w: 0.92, d: 0.92, y: 0.08, h: 0.5, taper: 0.7, skin: 'glass' },
    { w: 0.92, d: 0.92, y: 0.08, h: 0.42, taper: 0.6, yaw: PI / 4 },
    { w: 0.52, d: 0.52, y: 0.56, h: 0.26, taper: 0.55, skin: 'glass' },
    { w: 0.16, d: 0.16, y: 0.8, h: 0.42, taper: 0.12, skin: 'metal' },
  ],
  // 兩片薄刃互相靠著，中間一道光
  blade: [
    { w: 0.34, d: 1.3, h: 1, taper: 0.42, x: -0.3, lean: 0.045, skin: 'glass' },
    { w: 0.34, d: 1.3, h: 0.82, taper: 0.42, x: 0.3, lean: -0.045, skin: 'glass' },
    { w: 0.12, d: 0.5, h: 0.74, taper: 0.5, skin: 'glow' },
    { w: 1.5, d: 1.7, h: 0.06, taper: 0.9 },
  ],
  twin: [
    { w: 0.55, d: 0.7, h: 1, x: -0.62, taper: 0.8 },
    { w: 0.55, d: 0.7, h: 0.88, x: 0.62, taper: 0.8 },
    { w: 1.3, d: 0.3, y: 0.52, h: 0.045, skin: 'metal' },
    { w: 1.2, d: 0.34, y: 0.7, h: 0.05, skin: 'glass' },
    { w: 2.1, d: 1.2, h: 0.1 },
  ],
  // 空中環：四根柱子撐起一圈住宅
  halo: [
    ...hoop(14, 1.5, 0.62, 0.34, 0.1, 'glass'),
    ...hoop(14, 1.5, 0.58, 0.44, 0.03, 'glow'),
    ...[0, 1, 2, 3].map(i => beam(1.2, 0, 1.5, 0.62, 0.16, 0.7, (i * PI) / 2)),
    { w: 0.5, d: 0.5, h: 1.05, taper: 0.35, skin: 'glass' as const },
    ...oct(0.7, 0, 0.12),
  ],
  // 梯田巨塔：一層一層退縮，每層都有綠地
  terrace: [0, 1, 2, 3, 4, 5].flatMap((i): Block[] => {
    const s = 3 - i * 0.47,
      y = i * 0.13;
    return [
      { w: s, d: s, y, h: 0.12, taper: 0.93, yaw: i * 0.13 },
      { w: s * 0.9, d: s * 0.9, y: y + 0.12, h: 0.012, yaw: i * 0.13, skin: 'green' },
    ];
  }),
  // 穹頂城
  dome: [
    ...oct(1.5, 0, 0.1),
    ...oct(1.4, 0.1, 0.16, 0.9, 'glass'),
    ...oct(1.26, 0.26, 0.14, 0.76, 'glass'),
    ...oct(0.96, 0.4, 0.09, 0.45, 'glass'),
    { w: 0.14, d: 0.14, y: 0.48, h: 0.3, taper: 0.2, skin: 'metal' },
  ],
  // 太空港：圓形起降場、六個停機坪、塔台與吊臂
  port: [
    ...oct(1.7, 0, 0.1, 0.96, 'pad'),
    ...[0, 1, 2, 3, 4, 5].flatMap(i =>
      oct(0.52, 0.05, 0.13, 1, 'pad', cos((i * PI) / 3) * 2.2, sin((i * PI) / 3) * 2.2),
    ),
    ...oct(0.3, 0.1, 0.6, 0.7),
    ...oct(0.5, 0.66, 0.1, 1.15, 'glass'),
    { w: 0.08, d: 0.08, y: 0.76, h: 0.5, taper: 0.2, skin: 'metal' },
    ...[0.5, 2.6, 4.7].map(a => beam(0.9, 0, 2, 0.5, 0.12, 0.5, a)),
  ],
  // 煉爐：矮胖的爐體、三支煙囪，爐口透出火光
  forge: [
    ...oct(0.9, 0, 0.34, 0.8, 'metal'),
    ...oct(0.66, 0.34, 0.03, 0.9, 'fire'),
    { w: 0.26, d: 0.26, h: 1, x: 1.1, z: 0.3, taper: 0.62, skin: 'metal' },
    { w: 0.26, d: 0.26, h: 0.86, x: 1.1, z: -0.4, taper: 0.62, skin: 'metal' },
    { w: 0.22, d: 0.22, h: 0.72, x: -1.1, z: 0.1, taper: 0.62, skin: 'metal' },
    { w: 2.6, d: 0.2, y: 0.2, h: 0.07, skin: 'metal' },
    { w: 2.2, d: 0.9, h: 0.14, z: 1.1 },
  ],
  tank: oct(0.55, 0, 0.42, 0.94, 'metal'),
  // 軌道拱門：兩道拱交叉
  arch: [0, PI / 2].flatMap(yaw =>
    Array.from({ length: 9 }, (_, i) => {
      const a = PI - (i * PI) / 9,
        b = PI - ((i + 1) * PI) / 9;
      return beam(cos(a) * 1.9, sin(a) * 0.9, cos(b) * 1.9, sin(b) * 0.9, 0.17, 1, yaw, i === 4 ? 'glow' : 'metal');
    }),
  ),
};

/* crown 是地標：[建築, 幾座, 大小, 高度, 離市中心多遠（市區半徑的倍數，從～到）]。
   大小與高度的單位是千分之一個星球半徑 */
export const DISTRICTS: Record<string, District> = {
  // 中央尖塔群：越靠中心越高
  crown: {
    mix: { shaft: 5, step: 3, slab: 2 },
    high: [5, 30],
    lit: 0.62,
    crown: [
      ['spire', 1, 7.5, 62, 0, 0],
      ['spire', 5, 5, 40, 0.12, 0.24],
      ['blade', 6, 5, 34, 0.18, 0.4],
      ['twin', 5, 5, 26, 0.3, 0.6],
      ['spire', 6, 3.4, 25, 0.4, 0.8],
    ],
  },
  halo: {
    mix: { step: 4, slab: 3, shaft: 2 },
    high: [5, 20],
    lit: 0.55,
    crown: [
      ['halo', 1, 15, 40, 0, 0],
      ['halo', 5, 7.5, 24, 0.35, 0.65],
      ['blade', 7, 4, 24, 0.2, 0.7],
    ],
  },
  port: {
    mix: { block: 2, bar: 3, annex: 3, court: 1, slab: 3, tank: 2 },
    high: [4, 12],
    lit: 0.5,
    crown: [
      ['port', 1, 13, 26, 0, 0],
      ['port', 4, 7, 15, 0.5, 0.8],
      ['arch', 1, 17, 38, 0, 0],
      ['twin', 5, 3.6, 17, 0.35, 0.9],
    ],
  },
  terrace: {
    mix: { block: 2, bar: 3, annex: 3, court: 1, step: 4 },
    high: [4, 13],
    lit: 0.42,
    crown: [
      ['terrace', 1, 13, 46, 0, 0],
      ['terrace', 6, 6.5, 24, 0.35, 0.7],
      ['spire', 4, 3, 20, 0.25, 0.9],
    ],
  },
  foundry: {
    mix: { tank: 4, block: 1, bar: 3, annex: 3, court: 1, slab: 2 },
    high: [3, 9],
    lit: 0.28,
    crown: [
      ['forge', 1, 13, 30, 0, 0],
      ['forge', 9, 6.5, 19, 0.25, 0.9],
      ['arch', 2, 8, 16, 0.5, 0.8],
    ],
  },
  bell: {
    mix: { block: 1, bar: 3, annex: 3, court: 1, tank: 2, slab: 2 },
    high: [3, 9],
    lit: 0.5,
    crown: [
      ['dome', 1, 16, 34, 0, 0],
      ['dome', 7, 7.5, 18, 0.35, 0.85],
      ['spire', 3, 2.6, 18, 0.2, 0.5],
    ],
  },
  // 別種星球上的城：小而密
  town: {
    mix: { block: 1, bar: 3, annex: 3, court: 1, step: 3, shaft: 2 },
    high: [2, 8],
    lit: 0.55,
    crown: [
      ['spire', 2, 2.6, 18, 0, 0.3],
      ['twin', 3, 2.4, 11, 0.1, 0.6],
    ],
  },
  base: {
    mix: { tank: 3, block: 1, bar: 3, annex: 3, court: 1 },
    high: [1.6, 4],
    lit: 0.5,
    crown: [
      ['dome', 3, 4, 9, 0, 0.6],
      ['forge', 1, 3, 9, 0.3, 0.7],
    ],
  },
  raft: {
    mix: { block: 1, bar: 3, annex: 3, court: 1, shaft: 3 },
    high: [2, 7],
    lit: 0.6,
    crown: [
      ['port', 1, 5, 12, 0, 0],
      ['blade', 3, 2.2, 13, 0.2, 0.6],
    ],
  },
};

export const CIVS: Civ[] = [
  // ── 都市星：整顆都是城 ──
  {
    id: 'crown',
    name: '尖塔之都',
    hubs: [8, 0.17, 0.34],
    core: ['crown', 'crown', 'halo', 'terrace', 'port'],
    ground: {
      sea: 0.44,
      green: 0,
      works: -0.03,
      tone: [
        [0.042, 0.05, 0.062],
        [0.215, 0.24, 0.27],
      ],
    },
    light: [1, 0.76, 0.48],
    wild: { block: 2, bar: 3, annex: 3, court: 1, slab: 4, step: 3, shaft: 2 },
    fill: 0.85,
    air: 900,
  },
  {
    id: 'anvil',
    name: '熔鑄之都',
    hubs: [9, 0.15, 0.27],
    core: ['foundry', 'foundry', 'crown', 'foundry', 'port'],
    ground: {
      sea: 0.33,
      green: -0.2,
      works: 0.09,
      tone: [
        [0.036, 0.032, 0.031],
        [0.165, 0.14, 0.122],
      ],
    },
    light: [1, 0.55, 0.24],
    wild: { tank: 4, block: 2, bar: 3, annex: 3, court: 1, slab: 2 },
    fill: 0.75,
    air: 500,
  },
  {
    id: 'tide',
    name: '海港之都',
    hubs: [9, 0.14, 0.25],
    core: ['port', 'bell', 'halo', 'port', 'crown'],
    ground: {
      sea: 0.525,
      green: 0.02,
      works: -0.08,
      tone: [
        [0.045, 0.062, 0.074],
        [0.33, 0.365, 0.38],
      ],
    },
    light: [0.78, 0.94, 1],
    wild: { block: 2, bar: 3, annex: 3, court: 1, tank: 2, slab: 2 },
    fill: 0.85,
    air: 1000,
  },
  {
    id: 'garden',
    name: '梯田之都',
    hubs: [8, 0.16, 0.28],
    core: ['terrace', 'terrace', 'bell', 'halo', 'terrace'],
    ground: {
      sea: 0.455,
      green: 0.09,
      works: -0.12,
      tone: [
        [0.1, 0.095, 0.082],
        [0.36, 0.34, 0.3],
      ],
    },
    light: [1, 0.79, 0.5],
    wild: { block: 2, bar: 3, annex: 3, court: 1, step: 3 },
    fill: 0.6,
    air: 650,
  },
  // ── 別種星球：只在人多的地方長出城來，地面不動 ──
  {
    id: 'colony',
    name: '海岸城市',
    hubs: [26, 0.035, 0.07],
    core: ['town', 'town', 'raft', 'terrace'],
    wild: { block: 1, bar: 3, annex: 3, court: 1 },
    fill: 0.9,
    air: 260,
    light: [1, 0.8, 0.52],
  },
  {
    id: 'isles',
    name: '浮城',
    hubs: [26, 0.03, 0.05],
    core: ['raft', 'raft', 'bell'],
    wild: { block: 1, bar: 3, annex: 3, court: 1 },
    fill: 0.9,
    air: 300,
    light: [1, 0.88, 0.68],
  },
  {
    id: 'outpost',
    name: '採礦基地',
    hubs: [18, 0.025, 0.045],
    core: ['base', 'foundry', 'base'],
    wild: { tank: 1 },
    fill: 0.7,
    air: 90,
    light: [1, 0.82, 0.58],
  },
];
