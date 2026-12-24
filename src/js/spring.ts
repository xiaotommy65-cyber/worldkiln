/* ───────────── 彈簧：f 是跟得多快，z 是會不會晃過頭。解析解，幀率不影響結果 ───────────── */
import { TAU, TUNE } from './core';

export const spring = (f = 2, z = 0.6) => ({ x: 0, v: 0, f, z });
export function sprung(s: any, to: number, dt: number, k = 1) {
  if (dt <= 0) return s.x;
  const w = (TAU * s.f * k) / Math.sqrt(TUNE.heavy as any),
    z = Math.min(0.98, s.z + (k - 1) * 0.12),
    r = Math.sqrt(1 - z * z) * w,
    e = Math.exp(-z * w * dt),
    c = Math.cos(r * dt),
    n = Math.sin(r * dt),
    d = s.x - to;
  s.x = to + e * (d * c + ((s.v + z * w * d) / r) * n);
  s.v = e * (s.v * c - ((z * w * s.v + w * w * d) / r) * n);
  if (!to && Math.abs(s.x) < 2e-4 && Math.abs(s.v) < 2e-3) s.x = s.v = 0;
  return s.x;
}
