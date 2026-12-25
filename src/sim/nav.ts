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

/* ── 銀河足跡 ── 去過、動過手的恆星系，與清空後連成的版圖。只是紀錄，不影響任何規則 */
export interface Spot {
  x: number;
  y: number;
  z: number;
}
/** 版圖從一顆清空的恆星往外多遠；兩顆相距多近就連成一片（光年） */
export const REACH = 3.4,
  JOIN = 15;
/** 有紀錄的恆星系代號：到過的，加上星球紀錄裡有的（代號是「恆星／第幾顆」） */
export function footprints(been: Record<string, number>, planets: Iterable<string>): Set<string> {
  const L = new Set(Object.keys(been));
  for (const k of planets) L.add(k.slice(0, k.lastIndexOf('/')));
  return L;
}
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** 哪幾對連在一起，以及最遠的兩顆相距多少光年 */
export function realm(l: Spot[]): { links: [number, number][]; wide: number } {
  const links: [number, number][] = [];
  let wide = 0;
  // 每顆只連排在它前面、最近的兩顆：看起來一樣是一片，要畫的線少很多
  for (let i = 0; i < l.length; i++) {
    const near: [number, number][] = [];
    for (let j = 0; j < i; j++) {
      const d = apart(l[i], l[j]);
      if (d < JOIN) near.push([d, j]);
      if (d > wide) wide = d;
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, j] of near.slice(0, 2)) links.push([j, i]);
  }
  return { links, wide };
}
/** 拉遠時擠在一起的併成一堆：俯瞰相距 r 光年以內算同一堆，回傳每堆的重心與顆數 */
export function heaps(l: Spot[], r: number): { x: number; z: number; n: number }[] {
  const H: { x: number; z: number; n: number }[] = [];
  for (const s of l) {
    const h = H.find(h => Math.hypot(h.x - s.x, h.z - s.z) < r);
    if (!h) H.push({ x: s.x, z: s.z, n: 1 });
    else {
      h.n++;
      h.x += (s.x - h.x) / h.n;
      h.z += (s.z - h.z) / h.n;
    }
  }
  return H;
}
