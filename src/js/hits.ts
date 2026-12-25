/* ───────────── 命中標記與準心磁吸 ─────────────
   打中敵人的那一刻，準心上彈出四道斜線：白＝打中、橘紅＝穿甲或破了盾、金＝擊落。
   磁吸只在觸控時有：準心離敵人很近時，手指轉視角變慢一點，比較好停在目標上；永遠不會自己拉動鏡頭，鎖定中與陀螺儀也不受影響。 */
import { CALM, clamp } from './core';
import { bus } from './bus';
import { foes } from './foes';
import { aimAt, input, mid } from './input';
import { latch } from './latch';

const TINT = ['#f4f7f6', '#ff8038', '#ffd25e'],
  LIFE = [0.14, 0.2, 0.34];
/** 離準心幾像素內開始變慢、最慢剩幾倍 */
export const PULL = { near: 24, far: 40, slow: 0.65 };
const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
el.id = 'hitm';
el.setAttribute('class', 'hud');
el.setAttribute('viewBox', '-30 -30 60 60');
el.setAttribute('aria-hidden', 'true');
el.style.display = 'none';
// 底下墊一層粗的深色，打在同色的敵機上也看得清楚
const X = 'd="M-18 -18l9 9M18 -18l-9 9M-18 18l9 -9M18 18l-9 -9"';
el.innerHTML = `<path ${X} stroke="#05080ce0" stroke-width="7"/><path ${X}/>`;
document.body.append(el);

export const mark = {
  el,
  /** 目前顯示哪一種：-1 沒有、0 打中、1 穿甲破盾、2 擊落 */
  kind: -1,
  t: 0,
  show(kind: number) {
    // 金色還亮著時，後面的普通命中不蓋掉它
    if (this.kind > kind && this.t < LIFE[this.kind]) return;
    if (this.kind < 0) el.style.display = '';
    if (kind !== this.kind) el.style.stroke = TINT[kind];
    else if (this.t < 0.05) return; // 連續照射：不必每幀重來
    this.kind = kind;
    this.t = 0;
  },
  tick(rd: number) {
    if (this.kind < 0) return;
    const T = LIFE[this.kind],
      x = (this.t += rd) / T;
    if (x >= 1) {
      this.kind = -1;
      el.style.display = 'none';
      return;
    }
    const [X, Y] = aimAt(),
      big = this.kind === 2 ? 1.35 : this.kind ? 1.12 : 1,
      s = CALM ? big : big * (1 + 0.45 * Math.max(0, 1 - this.t / 0.07));
    el.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) scale(${s.toFixed(3)})`;
    el.style.opacity = (1 - x * x).toFixed(2);
  },
  /** 手指轉視角要乘上幾倍（0.65–1） */
  drag() {
    if (!input.touch || latch.o || !foes.list.length) return 1;
    const [x, y] = mid();
    let d = 1e9;
    for (const o of foes.list)
      if (o.vis && !o.D.moon && o.hp > 0 && foes.prey(o)) d = Math.min(d, Math.hypot(o.sx - x, o.sy - y));
    return 1 - (1 - PULL.slow) * clamp((PULL.far - d) / (PULL.far - PULL.near), 0, 1);
  },
};
bus.table({
  'foe.hit': ({ hard }) => mark.show(hard ? 1 : 0),
  'foe.down': () => mark.show(2),
  'flag.part': () => mark.show(2),
});
