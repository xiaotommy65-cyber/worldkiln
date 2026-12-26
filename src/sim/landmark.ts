/* 地標星系覆寫層：在雜湊生成完之後，照 src/data/landmarks.ts 改幾個地方。
   這一層不取用任何既有的亂數，所以沒寫到的星系完全不變。 */
import { LANDMARKS } from '../data/landmarks';
import type { Planet, Star, Sun } from './galaxy';
import type { RGB } from './planet-type';

export interface Landmark {
  /** 不要改名 */
  id: string;
  star: string;
  name: string;
  /** 星圖上的一句介紹 */
  note: string;
  /** 恆星的溫度與顏色。大小會連動軌道，不開放改 */
  sun?: Partial<Pick<Sun, 'T' | 'col'>>;
  planets?: Record<number, LandPlanet>;
}
export interface LandPlanet {
  name?: string;
  type?: string;
  /** 指定哪一種文明（src/data/cities.ts 的 CIVS） */
  civ?: string;
  /** 顏色倍率、人口、有沒有環 */
  tint?: RGB;
  pop?: number;
  ring?: boolean;
}
const BY = new Map(LANDMARKS.map(m => [m.star, m]));
export const landmarkOf = (s: Star) => BY.get(s.id);

export function dressSun(s: Star, i: Sun) {
  const m = BY.get(s.id);
  if (m) Object.assign(i, m.sun, { name: m.name });
}
/** retype 把行星換成某一型（galaxy.ts 提供）。keep：玩家打過而且當時是別的型態，就不動 */
export function dressPlanets(
  s: Star,
  y: Planet[],
  retype: (p: Planet, i: number, id: string) => void,
  keep: (i: number, id: string) => boolean,
) {
  const m = BY.get(s.id);
  if (!m?.planets) return;
  y.forEach((p, i) => {
    const o = m.planets![i];
    if (!o) return;
    if (o.type && !keep(i, o.type)) retype(p, i, o.type);
    if (o.civ) p.civ = o.civ;
    if (o.name) p.name = o.name;
    if (o.tint) p.tint = o.tint;
    if (o.ring !== undefined) p.ring = o.ring;
    if (o.pop !== undefined) p.pop = p.st.alive = o.pop;
  });
}
