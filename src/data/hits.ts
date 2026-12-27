/* 每種命中：坑洞 st、固定傷害 base，以及特效的份量（火花、衝擊波、閃光、震動）。調武器威力改這裡就好。
   st：heat 剛炸開時多燙（預設 1）、r 半徑、depth 深度、jag 邊緣多碎、dark 焦黑、rays 噴濺的條數、rayLen 長度、exo 露出地函的比例、k 方向性拉長 */
export interface Wave {
  d: number;
  max: number;
  w: number;
  c: number[];
  delay?: number;
}
export interface HitSpec {
  st: Partial<Record<'heat' | 'depth' | 'jag' | 'dark' | 'rays' | 'rayLen' | 'exo' | 'k', number>> & { r: number };
  base: number;
  fx?: Record<string, number | number[]>;
  waves?: Wave[];
  light?: { h: number; c: number[]; d: number; f: number };
  punch?: [number, number, number, number[]?];
}
export const HITS: Record<string, HitSpec> = {
  missile: {
    st: { r: 0.047, depth: 0.5, jag: 0.55, dark: 2.1 },
    base: 0.13,
    fx: { sparks: 20, fire: 8, smoke: 5, debris: 4, s: 0.85, glow: 0.3 },
    waves: [{ d: 0.8, max: 0.27, w: 0.016, c: [1.5, 0.8, 0.35] }],
    light: { h: 0.12, c: [8, 4, 1.4], d: 0.45, f: 16 },
    punch: [0.2, 0, 0.035],
  },
  asteroid: {
    st: { r: 0.13, depth: 0.95, jag: 0.5, dark: 2, rays: 13, rayLen: 1.2, k: 1.3 },
    base: 1.7,
    fx: { sparks: 150, fire: 44, smoke: 34, debris: 64, land: 26, v: 1.35, s: 1.9, glow: 0.95 },
    waves: [
      { d: 1.5, max: 1.05, w: 0.034, c: [2.6, 1.5, 0.7] },
      { d: 2.3, max: 1.7, w: 0.05, c: [0.8, 0.5, 0.35], delay: 0.12 },
    ],
    light: { h: 0.25, c: [15, 7.5, 2.6], d: 0.9, f: 6 },
    punch: [0.95, 0.1, 0.34],
  },
  antimatter: {
    st: { r: 0.29, depth: 0.85, exo: 1, jag: 0.6, dark: 1.9, rays: 19, rayLen: 1.15, heat: 0.25 },
    base: 4,
    fx: { sparks: 230, fire: 46, smoke: 40, debris: 90, land: 22, v: 1.7, s: 2.1, glow: 0.9, col: [0.75, 1.25, 2.6] },
    waves: [
      { d: 1.7, max: 1.7, w: 0.05, c: [0.6, 1.2, 2.8] },
      { d: 2.6, max: 2.9, w: 0.07, c: [0.25, 0.55, 1.4], delay: 0.15 },
    ],
    light: { h: 0.4, c: [4, 6, 11], d: 0.9, f: 3.6 },
    punch: [1.5, 0.14, 0.5, [0.66, 0.62, 1.2]],
  },
  rod: {
    st: { r: 0.062, depth: 1, jag: 0.5, dark: 2.2, rays: 11, rayLen: 1.1 },
    base: 2,
    fx: { sparks: 120, fire: 16, smoke: 14, debris: 26, land: 8, v: 1.5, s: 1, glow: 0.7, col: [2.2, 1.7, 1.1] },
    waves: [{ d: 1, max: 0.6, w: 0.02, c: [2.2, 1.6, 1] }],
    light: { h: 0.2, c: [12, 8, 5], d: 0.4, f: 9 },
    punch: [0.7, 0.09, 0.1],
  },
  exit: {
    st: { r: 0.115, depth: 1, jag: 0.6, dark: 2, rays: 17, rayLen: 1.4 },
    base: 5.5,
    fx: { sparks: 230, fire: 44, smoke: 30, debris: 70, land: 20, v: 2.1, s: 1.7, glow: 1.5 },
    waves: [
      { d: 3, max: 3.14, w: 0.05, c: [2.2, 1.2, 0.5] },
      { d: 3.8, max: 3.14, w: 0.09, c: [0.7, 0.4, 0.25], delay: 0.25 },
    ],
    light: { h: 0.35, c: [16, 8, 3], d: 1, f: 4 },
    punch: [1.15, 0.11, 0.09],
  },
  // 長槍從背面穿出：同樣的威力，但噴的是冷藍的高能粒子，火光收斂
  lanceExit: {
    st: { r: 0.115, depth: 1, jag: 0.6, dark: 2, rays: 17, rayLen: 1.4, heat: 0.2 },
    base: 5.5,
    fx: { sparks: 160, fire: 10, smoke: 30, debris: 60, land: 20, v: 2.1, s: 1.5, glow: 0.4, col: [0.5, 1.2, 2.5] },
    waves: [
      { d: 3, max: 3.14, w: 0.03, c: [0.3, 1, 1.9] },
      { d: 3.8, max: 3.14, w: 0.05, c: [0.08, 0.32, 0.9], delay: 0.25 },
    ],
    light: { h: 0.35, c: [3, 6, 12], d: 0.8, f: 4 },
    punch: [1.15, 0.11, 0.09],
  },
  cut: {
    st: { r: 0.06, depth: 1, jag: 0.5, dark: 2, rays: 9, rayLen: 1 },
    base: 6,
    fx: { sparks: 160, fire: 20, smoke: 16, debris: 50, v: 1.5, s: 1.1, glow: 1, col: [1.2, 2.4, 2] },
    waves: [{ d: 2.4, max: 3.14, w: 0.05, c: [0.6, 2.2, 1.7] }],
    light: { h: 0.3, c: [6, 15, 11], d: 0.8, f: 5 },
    punch: [1, 0.1, 0.2, [0.6, 1, 0.9]],
  },
  evaporate: {
    st: { r: 0.27, depth: 0.8, exo: 0.45, jag: 0.55, dark: 1.8, rays: 15, rayLen: 0.9 },
    base: 3.4,
    fx: { sparks: 260, fire: 34, smoke: 40, debris: 80, land: 20, v: 1.9, s: 1.8, glow: 1.9, col: [2.2, 1.7, 2.6] },
    waves: [
      { d: 1.6, max: 1.6, w: 0.04, c: [3, 2.2, 2.6] },
      { d: 2.6, max: 3, w: 0.08, c: [1, 0.6, 0.9], delay: 0.1 },
    ],
    light: { h: 0.5, c: [17, 13, 18], d: 1.1, f: 3 },
    punch: [1.6, 0.13, 0.6, [1, 0.86, 1]],
  },
  vein: {
    st: { r: 0.038, depth: 0.6, jag: 0.62, dark: 2 },
    base: 0.55,
    fx: { sparks: 34, fire: 11, smoke: 5, debris: 10, v: 1.35, s: 0.85, glow: 0.3 },
    waves: [{ d: 0.8, max: 0.26, w: 0.014, c: [1.8, 0.85, 0.3] }],
    light: { h: 0.12, c: [9, 4.2, 1.3], d: 0.45, f: 14 },
    punch: [0.16, 0, 0.03],
  },
  round: { st: { r: 0.02 }, base: 0 },
  vent: { st: { r: 0.05 }, base: 0.6 }, // 只給 foes.blast 用：機砲與裂縫噴發掃到低空敵人的範圍
  quake: {
    st: { r: 0.085, depth: 1, jag: 0.6, dark: 2, rays: 13, rayLen: 1.3 },
    base: 1.6,
    fx: { sparks: 170, fire: 34, smoke: 24, debris: 54, land: 14, v: 1.7, s: 1.4, glow: 0.7 },
    waves: [
      { d: 1.8, max: 1.2, w: 0.03, c: [2.4, 1.3, 0.5] },
      { d: 2.6, max: 2.1, w: 0.06, c: [0.7, 0.4, 0.25], delay: 0.15 },
    ],
    light: { h: 0.25, c: [14, 7, 2.4], d: 0.8, f: 6 },
    punch: [1, 0.11, 0.12],
  },
  lash: {
    st: { r: 0.075, depth: 0.6, jag: 0.6, dark: 2, rays: 11, rayLen: 1.1 },
    base: 1.2,
    fx: { sparks: 130, fire: 20, smoke: 10, debris: 22, land: 6, v: 1.4, s: 1.1, glow: 0.45 },
    waves: [{ d: 1.2, max: 0.7, w: 0.022, c: [2.6, 1.3, 0.45] }],
    light: { h: 0.2, c: [12, 5.6, 1.7], d: 0.5, f: 8 },
    punch: [0.55, 0.06, 0.08],
  },
  sting: {
    st: { r: 0.034, depth: 0.7, jag: 0.55, dark: 2, rays: 7, rayLen: 0.8 },
    base: 0.22,
    fx: { sparks: 26, fire: 7, smoke: 4, debris: 6, s: 0.75, glow: 0.2 },
    waves: [{ d: 0.7, max: 0.22, w: 0.012, c: [1.5, 0.8, 0.35] }],
    light: { h: 0.1, c: [6, 3, 1], d: 0.35, f: 18 },
    punch: [0.2, 0, 0.02],
  },
  // 光刃：坑洞與傷害由每一刀自己算（blade.ts），這裡只有特效
  slash: {
    st: { r: 0 },
    base: 0,
    fx: { sparks: 120, fire: 22, smoke: 14, debris: 34, land: 10, v: 1.6, s: 1.1, glow: 0.28, col: [1.2, 2.5, 2.2] },
    waves: [{ d: 1.3, max: 0.95, w: 0.028, c: [0.6, 2.2, 1.9] }],
    light: { h: 0.25, c: [1.6, 4.5, 4], d: 0.5, f: 7 },
    punch: [0.75, 0.07, 0.035, [0.6, 1, 0.95]],
  },
  lance: {
    st: { r: 0.16, depth: 1, jag: 0.62, dark: 2.1, rays: 15, rayLen: 1.3, heat: 0.2 },
    base: 5.6,
    fx: { sparks: 90, fire: 14, smoke: 30, debris: 34, land: 18, v: 1.9, s: 1.5, glow: 0.3, col: [0.7, 1.4, 2.5] },
    waves: [
      { d: 1.5, max: 1.25, w: 0.022, c: [0.4, 1.0, 1.6] },
      { d: 2.2, max: 1.9, w: 0.04, c: [0.1, 0.3, 0.7], delay: 0.14 },
    ],
    light: { h: 0.22, c: [2.4, 4.6, 9], d: 0.7, f: 6 },
    punch: [1.05, 0.1, 0.14, [0.55, 0.85, 1.1]],
  },
  stab: {
    st: { r: 0.034, depth: 0.95, jag: 0.45, dark: 2.1 },
    base: 0.85,
    fx: { sparks: 46, fire: 6, smoke: 5, debris: 10, land: 3, v: 1.1, s: 0.6, glow: 0.2, col: [0.6, 1.5, 2.3] },
    waves: [{ d: 0.7, max: 0.26, w: 0.016, c: [0.35, 0.8, 1.2] }],
    light: { h: 0.12, c: [1.8, 4, 6], d: 0.25, f: 14 },
    punch: [0.3, 0.03, 0],
  },
  // 次元斬裂開後，裂谷沿線炸開的那幾處：冷光，沒有火球
  rift: {
    st: { r: 0.042, depth: 0.9, jag: 0.6, dark: 2.1, rays: 9, rayLen: 1.2, heat: 0.1 },
    base: 0.35,
    fx: { sparks: 60, fire: 0, smoke: 10, debris: 24, land: 6, v: 1.5, s: 0.9, glow: 0.12, col: [0.7, 1.4, 2.4] },
    waves: [{ d: 0.9, max: 0.42, w: 0.014, c: [0.35, 0.9, 1.5] }],
    light: { h: 0.14, c: [2, 4, 7], d: 0.4, f: 12 },
    punch: [0.22, 0, 0],
  },
  // 電弧網的落點：很亮、很短，沒有火球；傷害多半在 arcweb.ts 沿著閃電算
  arc: {
    st: { r: 0.034, depth: 0.7, jag: 0.7, dark: 2.2, rays: 11, rayLen: 1.5, heat: 0.4 },
    base: 0.5,
    fx: { sparks: 70, fire: 0, smoke: 8, debris: 10, land: 3, v: 1.7, s: 0.8, glow: 0.1, col: [0.8, 1.6, 2.8] },
    waves: [{ d: 0.6, max: 0.3, w: 0.01, c: [0.35, 0.9, 1.6] }],
    light: { h: 0.2, c: [1.2, 2.4, 4.6], d: 0.25, f: 9 },
    punch: [0.4, 0.03, 0.03, [0.7, 0.88, 1.1]],
  },
  // 重力抓鉤砸在地面：這是一塊地殼、完全沒甩的份量，重量與段數由 grapple.ts 的 flingHit() 放大
  fling: {
    st: { r: 0.1, depth: 1, jag: 0.58, dark: 2, rays: 15, rayLen: 1.35, k: 1.35 },
    base: 1.5,
    fx: { sparks: 150, fire: 26, smoke: 40, debris: 84, land: 26, v: 1.6, s: 1.7, glow: 0.45 },
    waves: [{ d: 1.5, max: 0.9, w: 0.03, c: [1.1, 1.2, 1.4] }],
    light: { h: 0.22, c: [9, 7, 5.5], d: 0.7, f: 7 },
    punch: [0.85, 0.08, 0.1],
  },
  // 鐵拳砸在地面：又寬又淺，不發紅（沒有火藥，全是力道）；蓄力的倍率在 fist.ts 的 fistHit()
  fist: {
    st: { r: 0.15, depth: 0.62, jag: 0.4, dark: 1.6, rays: 17, rayLen: 1.25, heat: 0.3 },
    base: 3,
    fx: { sparks: 90, fire: 12, smoke: 46, debris: 96, land: 24, v: 1.7, s: 1.6, glow: 0.2, col: [0.8, 1.5, 2.5] },
    waves: [
      { d: 1.2, max: 1, w: 0.02, c: [0.5, 1, 1.6] },
      { d: 2.4, max: 1.7, w: 0.05, c: [0.14, 0.3, 0.6], delay: 0.1 },
    ],
    light: { h: 0.2, c: [2, 3.8, 7], d: 0.4, f: 7 },
    punch: [1, 0.1, 0.06, [0.6, 0.85, 1.1]],
  },
  // 抓鉤從地面撕起一塊地殼
  rip: {
    st: { r: 0.042, depth: 0.7, jag: 0.8, dark: 1.2, heat: 0.4 },
    base: 0.15,
    fx: { sparks: 8, fire: 0, smoke: 10, debris: 22, land: 5, v: 0.9, s: 0.8, glow: 0.05 },
    waves: [{ d: 0.8, max: 0.2, w: 0.012, c: [0.5, 0.5, 0.5] }],
    light: { h: 0.1, c: [1.2, 1.3, 1.6], d: 0.3, f: 16 },
    punch: [0.16, 0.02, 0],
  },
  moon: {
    st: { r: 0.33, depth: 1, exo: 0.25, jag: 0.6, dark: 2, rays: 23, rayLen: 1.5, k: 1.25 },
    base: 15,
    fx: { sparks: 300, fire: 80, smoke: 70, debris: 150, land: 46, v: 2.2, s: 2.6, glow: 0.7 },
    waves: [
      { d: 2.4, max: 2.2, w: 0.06, c: [3, 1.7, 0.8] },
      { d: 4.2, max: 3.1, w: 0.12, c: [1, 0.6, 0.4], delay: 0.2 },
      { d: 5, max: 3.1, w: 0.07, c: [0.6, 0.36, 0.25], delay: 0.9 },
    ],
    light: { h: 0.6, c: [11, 5.6, 2.1], d: 1.8, f: 2.6 },
    punch: [1.7, 0.16, 0.16],
  },
  shard: {
    st: { r: 0.085, depth: 0.95, jag: 0.55, dark: 2, rays: 9, rayLen: 1.1, k: 1.3 },
    base: 0.5,
    fx: { sparks: 90, fire: 24, smoke: 16, debris: 26, land: 8, v: 1.3, s: 1.3, glow: 0.5 },
    waves: [{ d: 1.2, max: 0.6, w: 0.025, c: [2, 1.1, 0.5] }],
    light: { h: 0.18, c: [11, 5.4, 1.8], d: 0.6, f: 8 },
    punch: [0.4, 0.03, 0.08],
  },
};

/* 重力抓鉤從地面撕起來的那一塊，順序同 planets.ts 的 surface。
   mass 重量（類地的岩層是 1）；r、depth、base 是坑的寬、深與傷害倍率；wide 是砸中敵人時波及多遠的倍率。
   after 砸中之後多做的事：splash 濺出 n 小塊再砸 n 個小坑、frost 把落點（與沒死的敵人）凍住、again 過一會兒再炸一次。
   col 石頭的顏色；ember 裂縫多紅（0–1）；glow 裂縫另外透出的光 */
export interface Crust {
  name: string;
  tip: string;
  mass: number;
  r?: number;
  depth?: number;
  base?: number;
  wide?: number;
  after?: { do: 'splash'; n: number } | { do: 'frost' } | { do: 'again'; wait: number };
  col: [number, number, number];
  ember: number;
  glow: [number, number, number];
}
/** 太空裡抓到的石頭 */
export const STRAY: Crust = {
  name: '流浪隕石',
  tip: '太空裡到處都是，甩滿再砸出去',
  mass: 1,
  col: [0.15, 0.14, 0.13],
  ember: 0.12,
  glow: [0, 0, 0],
};
export const CRUSTS: Crust[] = [
  { name: '岩層', tip: '砸得扎實', mass: 1, col: [0.17, 0.13, 0.11], ember: 0.25, glow: [0, 0, 0] },
  {
    name: '熔岩塊',
    tip: '砸下去會濺開',
    mass: 1.15,
    after: { do: 'splash', n: 4 },
    col: [0.09, 0.06, 0.05],
    ember: 1,
    glow: [0.5, 0.1, 0],
  },
  {
    name: '冰層',
    tip: '砸中的地方會結凍，再打更痛',
    mass: 0.85,
    after: { do: 'frost' },
    col: [0.4, 0.5, 0.6],
    ember: 0,
    glow: [0.05, 0.22, 0.45],
  },
  { name: '荒岩', tip: '特別重，坑特別深', mass: 1.6, col: [0.2, 0.16, 0.12], ember: 0.1, glow: [0, 0, 0] },
  {
    name: '金屬氫',
    tip: '炸得又寬又淺，波及很遠',
    mass: 0.75,
    r: 1.6,
    depth: 0.5,
    base: 1.45,
    wide: 1.6,
    col: [0.3, 0.32, 0.35],
    ember: 0,
    glow: [0.5, 0.42, 0.3],
  },
  {
    name: '海床',
    tip: '帶著海水，震得很遠',
    mass: 1.1,
    r: 1.2,
    wide: 1.3,
    col: [0.07, 0.1, 0.11],
    ember: 0,
    glow: [0, 0.06, 0.1],
  },
  {
    name: '晶簇',
    tip: '碎成一片尖晶',
    mass: 0.9,
    wide: 1.2,
    after: { do: 'splash', n: 7 },
    col: [0.3, 0.42, 0.5],
    ember: 0,
    glow: [0.12, 0.5, 0.8],
  },
  {
    name: '整個街區',
    tip: '過一會兒反應爐會再炸一次',
    mass: 1.2,
    after: { do: 'again', wait: 0.7 },
    col: [0.12, 0.13, 0.15],
    ember: 0,
    glow: [0.9, 0.6, 0.28],
  },
];
