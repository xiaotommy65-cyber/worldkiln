/* 傷害結算：收到「挖掉多少」，算出完整度與人口剩多少。聲音、畫面、崩解都由呼叫的人依結果處理。 */
import { clamp } from './math';

export interface Hit {
  /** 新增的受損面積、深度（占整顆星球的比例）、死亡人數 */
  area: number;
  deep: number;
  kill: number;
}
export interface Health {
  integrity: number;
  alive: number;
  total: number;
}
/** 打在凍住的地面，坑更大、更痛 */
export const ICE = 1.7;
/** scale：武器倍率 × 連殺加成 × 護盾 ÷ 星球耐打程度。base 是不看面積的固定傷害。iced：地面凍住了 */
export function settle(g: Health, r: Hit, base: number, scale: number, iced = false) {
  if (iced) scale *= ICE;
  const i0 = g.integrity,
    a0 = g.alive;
  g.integrity = Math.max(0, i0 - ((r.area + r.deep) * 62 + base) * scale);
  // 完整度低於 24% 之後，再多人也撐不住
  g.alive = Math.max(0, Math.min(a0 - r.kill, g.total * clamp(g.integrity / 24, 0, 1)));
  if (g.integrity <= 0) g.alive = 0;
  return { lost: i0 - g.integrity, killed: a0 - g.alive, mass: r.kill > g.total * 2e-5, broken: g.integrity <= 0 };
}
