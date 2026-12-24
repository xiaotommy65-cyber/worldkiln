/* 接下來去哪：全遊戲只有這一份規則，畫面那邊由 src/js/course.ts 接上現況。
   先把眼前這個恆星系還沒毀滅的走完，全部清空了，才去最近一個還沒清空的恆星系。 */

/** 一個恆星系打到哪了：沒去過、去過沒動手、打到一半、已清空 */
export type Trail = 'new' | 'been' | 'part' | 'clear';
export interface Orb {
  /** 已經毀滅；受過傷 */
  gone: boolean;
  hurt: boolean;
}
export function trailOf(l: Orb[], been: boolean): Trail {
  if (l.length && l.every(p => p.gone)) return 'clear';
  if (l.some(p => p.gone || p.hurt)) return 'part';
  return been ? 'been' : 'new';
}
/** 從第 i 顆往後數（數到底再從頭），下一顆還沒毀滅的；i 是 -1 時從第一顆找起。只剩自己或全毀滅時回傳 -1 */
export function nextOrb(l: Orb[], i: number): number {
  for (let k = 1; k <= l.length; k++) {
    const j = (i + k) % l.length;
    if (j !== i && !l[j].gone) return j;
  }
  return -1;
}
/** 清單由近到遠，回傳第一個還沒清空的 */
export const nextStar = <T>(near: T[], trail: (s: T) => Trail): T | null =>
  near.find(s => trail(s) !== 'clear') ?? null;
