/* ───────────── 按鍵的手感 ─────────────
   瀏覽器的 :active 在手機上來得太晚，搖桿按著時更是完全不會出現；click 也要等放開。
   所以遊戲中的按鍵一律在手指碰到的瞬間，由這裡給反應：陷下去（.dn）、一圈光、一聲、一下微震，放開彈回來。
   開火鍵另外有外圈（trigger）：長槍、抓鉤與次元斬的三段蓄力、按住連射的下一發還要多久，以及滑到 ✕ 取消蓄力。 */
import { $, CALM, clamp } from './core';
import { game } from './state';
import { bus } from './bus';
import { buzz, tap } from './haptics';
import { input, pause } from './input';
import { blade } from './blade';
import { lance } from './lance';
import { WEAPONS, charger } from './weapons';
import { sfx } from './sound';
import { chime } from './ui';

const HUD = '#nb button,#pad button,#time button,#worlds button,#arms button,#bFire,#bZero',
  // 扎實靠四件事：一碰就到底、彈回不晃、聲音有低頻、手指外圍看得到亮圈（鍵本身被手指蓋住）。
  // 幅度與時間在 phone.css 的 .dn，放大、拖長或加過衝就會覺得鬆。
  // 越大顆的鍵聲音越低沉：[音量, 播放速度]
  heavy: [number, number] = [0.65, 0.9],
  mid: [number, number] = [0.54, 1.04],
  light: [number, number] = [0.4, 1.2],
  BIG = '#bFire',
  MID = '#pGo,#bSlash,#bMech';

/** 從按鍵往外擴散的一圈光 */
export function wave(b: HTMLElement, c = '', s = b.matches(BIG) ? 1.3 : 1.6) {
  if (CALM) return;
  if (c) b.style.setProperty('--wc', c);
  else b.style.removeProperty('--wc');
  b.animate(
    [
      { opacity: 0.95, transform: 'scale(1)' },
      { opacity: 0, transform: `scale(${s})` },
    ],
    { duration: 190, easing: 'cubic-bezier(.15,.7,.3,1)', pseudoElement: '::after' },
  );
}
export const keys = {
  m: new Map<number, { b: HTMLElement; x: number; y: number; t: number }>(),
  late: new WeakMap<Element, number>(), // 點得太快的，晚一點才彈起來
  heard: new WeakSet<Element>(), // 按下時已經出過聲的，放開時不要再響一次
  init() {
    addEventListener('pointerdown', e => this.down(e), true);
    for (const t of ['pointerup', 'pointercancel'])
      addEventListener(t, e => this.up((e as PointerEvent).pointerId, t === 'pointercancel'), true);
    // 滑動武器轉輪或行星列：不算按那一格
    addEventListener(
      'pointermove',
      e => {
        const o = this.m.get(e.pointerId);
        if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 12 && o.b.matches('.arm,#bArms,.world'))
          this.up(e.pointerId);
      },
      true,
    );
    addEventListener('blur', () => {
      for (const id of [...this.m.keys()]) this.up(id, true);
    });
  },
  down(e: PointerEvent) {
    const b = (e.target as Element).closest?.<HTMLButtonElement>(HUD);
    if (!b || b.disabled || e.button > 0) return;
    this.up(e.pointerId, true);
    this.m.set(e.pointerId, { b, x: e.clientX, y: e.clientY, t: performance.now() });
    clearTimeout(this.late.get(b));
    b.classList.add('dn');
    sfx.unlock();
    this.heard.add(b);
    const [g, r] = b.matches(BIG) ? heavy : b.matches(MID) ? mid : light;
    chime.cue('ui_click', g, r, 0.05, r);
    chime.knock(620 * r, 170 * r, 0.055, g * 0.5);
    tap(b.matches(BIG) ? 18 : b.matches(MID) ? 15 : 12);
    if (b.matches('.pk')) wave(b);
  },
  up(id: number, lost = false) {
    const o = this.m.get(id);
    if (!o) return;
    this.m.delete(id);
    if (lost) this.heard.delete(o.b);
    for (const q of this.m.values()) if (q.b === o.b) return; // 另一根手指還按著
    if (!lost) chime.knock(2300, 1500, 0.014, 0.07); // 彈起來的那一下，很輕
    const rest = lost ? 0 : 70 - (performance.now() - o.t);
    if (rest <= 0) return o.b.classList.remove('dn');
    this.late.set(o.b, +setTimeout(() => o.b.classList.remove('dn'), rest));
  },
};
/** 碰到就動作的鍵。click 只留給鍵盤與輔助工具（detail 是 0） */
export function instant(id: string, fn: () => void) {
  const b = $(id);
  b.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    input.touch = e.pointerType === 'touch';
    fn();
  });
  b.onclick = (e: MouseEvent) => {
    if (!e.detail) fn();
  };
}

const TINT = ['#3f9dff', '#3f9dff', '#b9e2ff', '#ffffff'];
export const trigger = {
  f: $('#bFire') as HTMLElement,
  x: $('#drop') as HTMLElement,
  seg: [] as SVGPathElement[],
  cyc: null as unknown as SVGPathElement,
  was: '',
  away: false,
  gun: -1, // 鍵面上畫的是哪一把
  fight: false,
  wait: 0,
  hot: false, // 手指正停在 ✕ 上
  init() {
    const at = (a: number) => `${(Math.sin(a) * 48).toFixed(2)} ${(-Math.cos(a) * 48).toFixed(2)}`,
      arc = (a: number, b: number) => `M${at(a)}A48 48 0 0 1 ${at(b)}`,
      T = (Math.PI * 2) / 3,
      d = [0, 1, 2].map(i => arc(i * T + 0.07, (i + 1) * T - 0.07)),
      s = this.f.querySelector('.ring')!;
    s.innerHTML =
      `<g>${d.map(d => `<path class="t" d="${d}"/>`).join('')}${d.map(d => `<path class="v" pathLength="1" d="${d}"/>`).join('')}</g>` +
      `<path class="c" pathLength="1" d="M0 -48A48 48 0 1 1 -.01 -48"/>`;
    this.seg = [...s.querySelectorAll<SVGPathElement>('.v')];
    this.cyc = s.querySelector('.c')!;
    // 每射出一發，按著的鍵跟著頂一下
    bus.on('weapon.fire', ({ id }) => {
      if (CALM || !input.aim || id === 'laser' || id === 'blade' || id === 'gatling') return;
      this.f
        .querySelector('.cap')!
        .animate([{ transform: 'scale(.86)' }, { transform: 'scale(.95)', offset: 0.6 }, {}], 130);
    });
    for (const k of ['lance.lock', 'grapple.tight', 'rift.lock', 'fist.tight'] as const)
      bus.on(k, ({ lv }) => wave(this.f, TINT[lv], 1.5 + lv * 0.12));
  },
  /** 按住開火的手指移動。停在 ✕ 上放開才算取消，只是滑過去不算 */
  over(e: PointerEvent) {
    let on = false;
    const c = charger();
    if (c.on && c.t > 0.3) {
      const r = this.x.getBoundingClientRect();
      on = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width / 2 + 2;
    }
    if (on === this.hot) return;
    this.hot = on;
    this.x.classList.toggle('on', on);
    if (on) buzz(14);
  },
  /** 放開開火鍵；true＝取消了這次蓄力 */
  drop() {
    const c = charger(),
      no = this.hot && c.on;
    if (this.hot) this.x.classList.remove('on');
    this.hot = false;
    if (!no) return false;
    c.cancel();
    chime.cue('ui_cancel', 0.5, 0.5);
    return true;
  },
  /** 鍵面換成目前的武器 */
  face() {
    const w = WEAPONS[(this.gun = game.weapon)];
    const cap = this.f.querySelector('.cap')!;
    cap.classList.toggle('w3', w.short.length > 2);
    cap.innerHTML = `<svg viewBox="0 0 32 32">${w.icon}</svg><span>${w.short}</span>`;
    this.f.setAttribute('aria-label', `用${w.name}朝畫面中央開火`);
  },
  busy: 0, // 還有幾秒算「正在打」
  tick(rd: number) {
    const c = charger();
    this.busy = input.down || c.on || blade.act ? 2 : Math.max(0, this.busy - rd);
    if (this.busy > 0 !== this.fight) document.body.classList.toggle('fight', (this.fight = this.busy > 0));
    if (this.gun !== game.weapon) this.face();
    const ch = c.on && !c.tap,
      w = pause(),
      // 只有按住連射、間隔夠長時才有「下一發還要多久」；點一下本來就立刻射，不必畫
      cy = !ch && input.aim && input.down && game.weapon > 0 && w >= 0.5 && w < 60 && !lance.out && !c.on;
    if (lance.out && !this.away) this.f.classList.toggle('away', (this.away = true));
    else if (this.away && !lance.out) {
      this.f.classList.toggle('away', (this.away = false));
      wave(this.f, TINT[1]);
    }
    if (cy && input.cd > this.wait + 0.1) wave(this.f); // 又射出一發
    this.wait = cy ? input.cd : 1e9;
    const e = ch ? c.e : 0,
      k = cy ? clamp(1 - input.cd / w, 0, 1) : 0,
      key = ch ? 'c' + e.toFixed(2) : cy ? 'r' + k.toFixed(2) : '';
    if (key === this.was) return;
    this.was = key;
    const F = this.f.classList;
    F.toggle('charge', ch);
    F.toggle('full', e >= 3);
    F.toggle('cycle', cy);
    document.body.classList.toggle('charge', ch && c.t > 0.3);
    if (ch) {
      this.f.style.setProperty('--tint', TINT[Math.min(3, Math.floor(e) + 1)]);
      this.seg.forEach((p, i) => (p.style.strokeDasharray = `${clamp(e - i, 0, 1).toFixed(3)} 2`));
    }
    if (cy) this.cyc.style.strokeDasharray = `${k.toFixed(3)} 2`;
  },
};
