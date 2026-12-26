/* 星球的大小。每一型平常多大寫在 planets.ts 的 R；這裡是「特別小」與「特別大」的那幾顆。
   大小會連動血量、坑洞、鏡頭、飛行與人口，算法在 src/sim/size.ts。打過的星球永遠維持當時的大小。 */
export interface Bulk {
  /** 哪幾型用；不寫就是其餘全部 */
  only?: string[];
  /** 每顆有多少機會特別小、特別大 */
  small: number;
  huge: number;
  /** 特別小：原本的幾倍（最小，再加多少） */
  shrink: [number, number];
  /** 特別大：半徑（地球是 1；最小，再加多少） */
  R: [number, number];
  /** 名稱前面加的字 */
  tag: [small: string, huge: string];
}
export const BULKS: Bulk[] = [
  { only: ['gas'], small: 0, huge: 0.24, shrink: [1, 0], R: [16, 10], tag: ['', '超級'] },
  { small: 0.1, huge: 0.17, shrink: [0.45, 0.15], R: [2.6, 1.8], tag: ['迷你', '巨型'] },
];
