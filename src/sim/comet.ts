/* ───────────── 彗星 ─────────────
   約三分之一的恆星系有一顆，走很扁的橢圓軌道，永遠在靠近恆星、尾巴最長的那一段登場。
   由獨立的雜湊決定，不算行星、不進存檔。怎麼畫在 src/js/comet.ts。 */
import { orbit0, info, type Orbit, type Planet, type Star } from './galaxy';
import { TAU, mix32, prng } from './math';
import type { RGB } from './planet-type';

export interface Comet extends Orbit {
  name: string;
  /** 彗核半徑 */
  R: number;
  /** 尾巴多長 */
  tail: number;
  /** 塵埃尾與離子尾的顏色 */
  dust: RGB;
  ion: RGB;
  seed: number;
}
const A = '白青赤玄銀霜煙金',
  B = '羽鬚帚鳶狐練';
/** 這個恆星系的彗星；沒有就是 null。y 是 planetsOf() 的結果 */
export function cometOf(s: Star, y: Planet[]): Comet | null {
  const r = prng(mix32(s.seed, 431, 17, 5, 67));
  if (r() > 0.36 && !s.home) return null;
  const L = y.filter(p => !p.host),
    p = L[Math.min(1, L.length - 1)],
    // 近日點落在第二顆行星的軌道附近：從適合看的距離經過，又不會撞進恆星
    q = Math.max((p?.a || orbit0(info(s))) * (0.55 + 0.35 * r()), info(s).R * 6),
    e = 0.93 + 0.04 * r(),
    a = q / (1 - e),
    // 現在走到離近日點多遠：真近點角換成平近點角
    f = (r() < 0.5 ? -1 : 1) * (0.25 + 0.75 * r()),
    E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(f / 2)),
    c = r();
  return {
    a,
    e,
    inc: (r() < 0.5 ? -1 : 1) * (0.25 + 0.3 * r()),
    w: r() * TAU,
    M0: E - e * Math.sin(E),
    T: 2e6 + 2e6 * r(),
    name: s.home ? '白羽彗星' : A[(r() * A.length) | 0] + B[(r() * B.length) | 0] + '彗星',
    R: 0.55 + 0.5 * r(),
    tail: q * (0.55 + 0.5 * r()),
    dust: c < 0.6 ? [1, 0.86, 0.66] : c < 0.85 ? [1, 0.72, 0.5] : [0.86, 0.94, 0.8],
    ion: c < 0.5 ? [0.3, 0.62, 1] : c < 0.8 ? [0.24, 0.95, 0.85] : [0.62, 0.5, 1],
    seed: r() * 100,
  };
}
