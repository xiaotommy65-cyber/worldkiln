/* ───────────── 星球大小 ─────────────
   入軌之後，畫面與坑洞都以星球半徑為 1，所以光改半徑，每顆星看起來、打起來都一樣大。
   「大」要從別的地方來：人造的東西相對縮小、鏡頭相對貼近、打起來更久。這裡是唯一的換算。 */
import { BULKS } from '../data/sizes';
import type { Planet, Star } from './galaxy';
import { clamp, mix32, prng } from './math';
import type { PlanetType } from './planet-type';

/** 體格：地球是 1，巨行星約 3。坑洞的角度除以它，血量乘以它 */
export const girth = (p: { R: number }) => clamp(Math.sqrt(p.R), 0.55, 4.2);
/** 鏡頭相對貼近幾倍：離地高度除以它。比體格緩，否則整個畫面只剩地面 */
export const close = (p: { R: number }) => Math.pow(girth(p), 0.65);
/** 離地高度照體格換算成離球心多遠。d 是在地球大小的星球上離球心多遠 */
export const snug = (p: { R: number } | null | undefined, d: number) => (p ? 1 + (d - 1) / close(p) : d);

const bulkOf = (id: string) => BULKS.find(b => b.only?.includes(id)) || BULKS.find(b => !b.only)!;
/** 用獨立的雜湊挑出特別小、特別大的，回傳新的半徑 */
export function lot(s: Star, i: number, p: Planet, id: string): number {
  const b = bulkOf(id),
    r = prng(mix32(s.seed, i, 6007, 71, 23)),
    q = r(),
    k = r();
  if (q < b.huge) return Math.max(p.R, b.R[0] + k * b.R[1]);
  return q > 1 - b.small ? p.R * (b.shrink[0] + k * b.shrink[1]) : p.R;
}
/** 換成半徑 R：人口照地表面積，自轉變慢，名稱加字 */
export function resize(p: Planet, R: number, D: PlanetType) {
  const k = R / p.R,
    [small, huge] = bulkOf(D.id).tag;
  p.R = R;
  p.pop *= clamp(k * k, 0.15, 12);
  p.st.alive = p.pop;
  if (k > 1) p.spin /= Math.sqrt(k);
  p.bulk = R > (D.R[0] + D.R[1]) * 1.15 ? 'huge' : k < 0.8 ? 'small' : undefined;
  if (p.bulk) p.kind = (p.bulk === 'huge' ? huge : small) + p.kind;
}
