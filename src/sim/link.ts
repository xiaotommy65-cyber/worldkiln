/* ───────────── 分享用的星標網址 ───────────── */
import { HOME, starById, type Star } from './galaxy';

/** 星標：網址後面那一段。p 是由內往外第幾顆行星（從 0 起） */
export const starQuery = (star: Star, p = 0) => `?star=${star.id}&p=${Math.max(0, p)}`;
/** 讀網址裡的星標；不存在或被改壞的一律當作沒有 */
export function readStar(star: string | null, p: string | null): { star: Star; i: number } | null {
  const s = star === HOME.id ? HOME : star && /^[0-7](:-?\d{1,6}){3}:\d{1,3}$/.test(star) ? starById(star) : null;
  return s ? { star: s, i: /^\d{1,2}$/.test(p || '') ? Number(p) : 0 } : null;
}
