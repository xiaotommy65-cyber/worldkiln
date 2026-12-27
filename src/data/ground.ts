/* 每種星球落到地面是什麼樣子。數字是公尺；顏色是線性的反照率。沒有列在這裡的（氣態星）不能降落 */
export interface Soil {
  /** 海（或熔岩）：太空地圖的高度低於第一個數是海底，高於第二個是陸地。沒有海就只給一個基準高度 */
  sea?: [number, number];
  base?: number;
  /** 地圖高度 1 等於幾公尺；最低只往下挖多少（地圖高度） */
  lift: number;
  floor?: number;
  /** 溝壑刻多深、丘陵多高、近處多粗糙 */
  carve: [number, number, number];
  /** 坡多陡才露出岩石；露多少；草多綠 */
  bare: [number, number, number];
  /** 地表鋪什麼（ground-mat.frag 的編號）：1 碎石土、2 沙、4 雪、5 硬地面。有草的星球會照地圖的顏色自己長草 */
  skin: 1 | 2 | 4 | 5;
  rock: [number, number, number];
  sand?: [number, number, number];
  deep?: [number, number, number];
  shoal?: [number, number, number];
  /** 海是熔岩 */
  hot?: [number, number, number];
  /** 樹：多密、多高、長到海拔幾公尺；葉子顏色 */
  tree?: [number, number, number];
  leaf?: [number, number, number];
  /** 散落的石頭：多密、多大 */
  stone: [number, number];
  /** 城市：人口圖佔多少份量 */
  town: number;
  /** 空氣多濁、雲多少（0 到 1） */
  haze: number;
  cloud: number;
}
const terra: Soil = {
  sea: [0.305, 0.345],
  lift: 2900,
  carve: [1, 150, 1],
  bare: [0.55, 0.85, 1],
  skin: 1,
  rock: [0.19, 0.165, 0.14],
  sand: [0.46, 0.38, 0.26],
  deep: [0.006, 0.045, 0.085],
  shoal: [0.03, 0.2, 0.2],
  tree: [0.9, 11, 620],
  leaf: [0.035, 0.075, 0.022],
  stone: [0.5, 2.4],
  town: 1.1,
  haze: 1,
  cloud: 0.55,
};
export const SOIL: Record<string, Soil> = {
  terra,
  ocean: {
    ...terra,
    sea: [0.314, 0.33],
    lift: 2600,
    bare: [0.6, 0.8, 1],
    rock: [0.12, 0.11, 0.1],
    sand: [0.62, 0.55, 0.42],
    shoal: [0.04, 0.32, 0.32],
    cloud: 0.7,
  },
  lava: {
    ...terra,
    sea: [0.305, 0.345],
    carve: [1.1, 170, 1.2],
    bare: [0.4, 0.8, 0],
    rock: [0.075, 0.06, 0.055],
    sand: [0.06, 0.04, 0.035],
    hot: [5.2, 1.15, 0.12],
    tree: undefined,
    stone: [1, 4],
    haze: 2,
    cloud: 0.8,
  },
  ice: {
    skin: 4,
    lift: 2600,
    base: 0.34,
    carve: [1, 150, 0.9],
    bare: [0.75, 0.75, 0],
    rock: [0.17, 0.18, 0.2],
    stone: [0.6, 3],
    town: 1.1,
    haze: 0.9,
    cloud: 0.45,
  },
  rock: {
    skin: 1,
    lift: 2700,
    base: 0.36,
    carve: [0.45, 130, 1.1],
    bare: [0.5, 0.6, 0],
    rock: [0.23, 0.2, 0.17],
    stone: [1, 3.4],
    town: 1.1,
    haze: 0.04,
    cloud: 0,
  },
  crystal: {
    skin: 1,
    lift: 2600,
    base: 0.34,
    carve: [0.6, 160, 1.4],
    bare: [0.4, 0.5, 0],
    rock: [0.07, 0.11, 0.17],
    stone: [1, 6],
    town: 1.1,
    haze: 0.7,
    cloud: 0.25,
  },
  metro: {
    skin: 5,
    lift: 900,
    base: 0.3,
    carve: [0.1, 25, 0.25],
    bare: [0.8, 0.5, 0],
    rock: [0.12, 0.125, 0.13],
    stone: [0, 2],
    town: 1.3,
    haze: 1.3,
    cloud: 0.4,
  },
  iron: {
    skin: 1,
    lift: 2700,
    base: 0.38,
    carve: [0.5, 150, 1.2],
    bare: [0.45, 0.6, 0],
    rock: [0.12, 0.125, 0.135],
    stone: [1, 4],
    town: 1.1,
    haze: 0.05,
    cloud: 0,
  },
  haze: {
    ...terra,
    sea: [0.296, 0.304],
    lift: 2600,
    bare: [0.6, 0.6, 0],
    rock: [0.17, 0.12, 0.075],
    sand: [0.09, 0.055, 0.03],
    deep: [0.004, 0.005, 0.006],
    shoal: [0.03, 0.022, 0.012],
    tree: undefined,
    haze: 3,
    cloud: 0.6,
  },
  hollow: {
    skin: 1,
    lift: 2200,
    base: 0.34,
    carve: [0.7, 150, 1.2],
    bare: [0.5, 0.7, 0],
    rock: [0.2, 0.18, 0.16],
    stone: [1, 3],
    town: 1,
    haze: 0.3,
    cloud: 0,
  },
  eye: {
    ...terra,
    sea: [0.316, 0.322],
    lift: 2700,
    rock: [0.17, 0.11, 0.08],
    haze: 1.2,
    cloud: 0.4,
  },
};
/** 房子：[一塊地幾公尺, 畫幾塊見方, 亂數, 記錄毀損的表多大]，[多密, 最矮, 最多再高多少, 寬]。sim/ground.ts 的 house() 與 ground-prop.vert 照同一條公式 */
export const HOUSE = { lot: [40, 46, 300, 256], kind: [0.92, 9, 74, 27] } as const;
export const TOWER = { lot: [160, 20, 700, 64], kind: [0.62, 70, 260, 52] } as const;
