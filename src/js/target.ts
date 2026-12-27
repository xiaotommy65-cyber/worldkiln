/* ───────────── 準心指著什麼 ─────────────
   每把武器出手時都問這裡，回傳的 n 是星球座標的方向，n.foe 有值就是要追的東西。
   順序：敵人 → 太空石頭 → 地面 → 眼前的一點（天空、星際空間、已經炸掉的星球）。所以沒有東西可打時，武器照樣開得了火。 */
import { AHEAD } from '../sim/mark';
import { belt } from './belt';
import { foes, whereIs } from './foes';
import { toLocal } from './fx';
import { hitAt, input, ray } from './input';
import { game } from './state';

/** k：吸附敵人的範圍放大幾倍；far：什麼都沒指到時打多遠（以機體為 1），0 就回傳 null；最後是螢幕位置，沒給就是手指或滑鼠那裡 */
export function target(k = 1, far = AHEAD, [x, y] = [input.x, input.y]): any {
  const mark = (w: any, foe: any = null) => {
      const n: any = toLocal(w);
      if (foe) n.foe = foe;
      return n;
    },
    f = foes.find(x, y, k) || belt.under(x, y);
  if (f) return mark(whereIs(f), f);
  const h = game.mode === 'play' && hitAt(x, y);
  if (h) return mark(h);
  if (!far) return null;
  const r = ray(x, y),
    p = r.o.clone().addScaledVector(r.d, far * foes.a);
  return mark(p, foes.point(p as any));
}
