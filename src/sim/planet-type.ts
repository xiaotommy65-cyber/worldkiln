/* 一種星球＝一筆資料。內容在 src/data/planets.ts，引擎只認這裡的欄位。 */
import type { Wear } from './erode';
export type RGB = [number, number, number];
/** 從 a 起，再加 0 到 b */
export type Span = [a: number, b: number];
export interface PlanetType {
  /** 不能重複，也不能改：存檔用它認星球。在清單裡的順序只影響圖鑑怎麼排 */
  id: string;
  name: string;
  /** 有環時改叫這個名字 */
  ringName?: string;
  /** 圖鑑裡的一句話，也是第一次抵達時的提示：這種星球要怎麼打 */
  note: string;
  /** 地表畫法，bake.frag 的 uType：0 類地 1 熔岩 2 冰封 3 荒岩 4 氣態 5 海洋 6 結晶 7 都市 8 裸核 9 甲烷 10 空殼 11 晨昏 */
  surface: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
  /** 近看時照哪一種的規矩（planet.frag 只認得 0 到 7）。surface 是 8 以上的一定要寫 */
  near?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** 大氣濃度、地表亮度、地表對比、近看細節強度、畫面對比、畫面飽和度 */
  look: { air: number; gain: number; gam: number; det: number; con: number; sat: number };
  /** bump 近看凹凸、ice 冷色反光、tex 細節貼圖（0 丘陵 1 稜線 2 街區 3 晶面）、thru 晨昏線透出多少藍光（冰與結晶） */
  surf: { bump: number; ice: number; tex: 0 | 1 | 2 | 3; thru?: number };
  /** 從機體往下看的平均反光色，後三個是自己發的光 */
  ground: [number, number, number, number, number, number];
  /** 配樂：低通頻率、移調半音 */
  music: [number, number];
  atm: RGB;
  city: RGB;
  /** 住在這裡的文明，挑一種蓋城（data/cities.ts 的 CIVS）。沒寫就只有地面的燈火 */
  town?: string[];
  cloud: number;
  lava?: number;
  /** 雨水（或熔岩、冰河）怎麼刻地形，欄位在 sim/erode.ts。沒寫就不沖刷；只有地表畫法 0、1、2、3、5 看得懂 */
  wear?: Wear;
  /** 半徑（地球＝1）、人口 */
  R: Span;
  pop: Span;
  /** 有環的機率 */
  ring?: number;
  /** 幾倍耐打，預設 1 */
  tough?: number;
  /** 趁熱打鐵：打在冷的地面、還燒紅的地面，傷害各乘多少 */
  forge?: [cold: number, hot: number];
  /** 有東西擋著：在事件 by 發生以前，傷害乘 k */
  veil?: { by: string; k: number };
  /** 潮汐鎖定：永遠同一面（地表的 +X）朝著恆星，不自轉 */
  lock?: boolean;
  /** 衛星：[機率門檻…]，抽到的數字小於第 i 個門檻就有 i 顆，都不小於就是門檻的個數。預設 [0.3, 0.82] */
  moons?: number[];
  /** 衛星大小倍率，預設 1 */
  moonSize?: number;
  /** 由哪些原始星球改型而來：原始星球的 id → 機率。五種基本星球沒有這一欄，因為它們直接生成 */
  from?: Record<string, number>;
}
