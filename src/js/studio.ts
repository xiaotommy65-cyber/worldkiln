/* ───────────── 特效工廠的預覽台 ─────────────
   設定 →「特效工廠」（或網址 ?vfx=代號）。不必開火就能把配方（data/vfx.ts）一個一個拿出來播：重播、放慢、關掉某幾層、調大小亮度熱度。
   調好按「複製」，把那行字貼回對話，數字就能寫回配方。這裡改的只在這個頁面有效，不進存檔。 */
import { VFX, type Curve, type Recipe, type VfxId } from '../data/vfx';
import { V3, clamp } from './core';
import { entities } from './range';
import { camera } from './render';
import { univ } from './universe';
import { vfx, type Spot } from './vfx';

const NAME: Record<string, string> = {
  blast: '噴發的雲',
  beam: '光柱',
  dust: '塵環',
  shock: '音爆環',
  disc: '吸積盤',
  mantle: '能量場',
  wisp: '離子氣體',
  flare: '耀斑',
  orb: '小太陽',
  sparks: '火星',
};
const KNOB = { size: '大小', glow: '亮度', heat: '熱度', power: '強度' } as const;
const fresh = () => ({ size: 1, glow: 1, heat: 1, power: 1 }),
  /** 曲線的值全部乘上 k，時間不動 */
  mul = (c: Curve | undefined, k: number): Curve =>
    c === undefined ? 0 : typeof c === 'number' ? c * k : c.map((v, i) => (i % 2 ? v * k : v));

export const studio = {
  on: false,
  id: 'lanceBurst' as VfxId,
  slow: 1,
  off: new Set<number>(),
  k: fresh(),
  x: 0,
  box: null as HTMLElement | null,
  open(id?: string) {
    if (id && id in VFX) this.id = id as VfxId;
    if (!this.box) this.build();
    this.box!.hidden = false;
    document.body.classList.add('studio');
    this.pick(this.id);
    if (this.on) return;
    this.on = true;
    let was = -1;
    entities.push((_: number, rd: number) => {
      if (!this.on) return false;
      const R = vfx.recipe(this.id),
        hold = R.mode === 'hold',
        dt = rd * this.slow;
      this.x += dt;
      if (!hold && this.x > R.T + 0.7) {
        this.x = 0;
        was = -1;
      }
      // hold 的先蓄上去再停在選定的強度
      const x = hold ? Math.min(R.T * this.k.power, (this.x / 1.2) * R.T) : this.x;
      vfx.draw(this.id, x, { ...this.spot(R), dt, seed: 3 }, hold ? this.x : undefined, was);
      was = this.x;
    });
  },
  close() {
    this.on = false;
    vfx.edit = {};
    document.body.classList.remove('studio');
    if (this.box) this.box.hidden = true;
  },
  /** 在星球上的放在畫面正中央那一點；其他的浮在星球前面 */
  spot(R: Recipe): Spot {
    const c = camera.position,
      up = new V3().setFromMatrixColumn(camera.matrixWorld, 1),
      rt = new V3().setFromMatrixColumn(camera.matrixWorld, 0);
    if (univ.focus && R.ground) {
      // 稍微偏一邊，看得出高度
      const d = c.clone().normalize().addScaledVector(up, 0.45).addScaledVector(rt, 0.25).normalize();
      return { p: d.clone(), d, s: 0.9, ground: true };
    }
    const f = new V3().setFromMatrixColumn(camera.matrixWorld, 2).negate(),
      D = univ.focus ? Math.max(0.4, c.length() - 1.4) : 1.5;
    return {
      p: c
        .clone()
        .addScaledVector(f, D)
        .addScaledVector(up, 0.06 * D),
      d: up.clone().addScaledVector(f, 0.55).addScaledVector(rt, 0.35).normalize(),
      s: 0.62 * D,
    };
  },
  pick(id: VfxId) {
    this.id = id;
    this.off.clear();
    this.k = fresh();
    this.show();
  },
  /** 套用滑桿與開關，從頭播 */
  apply() {
    const R: Recipe = VFX[this.id],
      { size, glow, heat } = this.k;
    vfx.edit = {
      [this.id]: {
        ...R,
        layers: R.layers.map((o, i) => ({
          ...o,
          r: mul(o.r, size),
          ...(o.l === undefined ? {} : { l: mul(o.l, size) }),
          a: this.off.has(i) ? 0 : mul(o.a, glow),
          ...(o.hot === undefined ? {} : { hot: mul(o.hot, heat) }),
          ...(this.off.has(i) ? { n: 0 } : {}),
        })),
      },
    };
  },
  again() {
    this.x = 0;
  },
  build() {
    const b = (this.box = document.createElement('section'));
    b.id = 'studio';
    b.setAttribute('aria-label', '特效工廠');
    b.innerHTML = `<header><b>特效工廠</b><button data-s="slow"></button><button data-s="again">重播</button><button data-s="copy">複製</button><button data-s="x">關閉</button></header>
<div class="vr" data-r="id">${Object.entries(VFX)
      .map(([k, v]) => `<button data-id="${k}">${v.name}</button>`)
      .join('')}</div><div class="vr" data-r="lay"></div><div class="kn">${Object.entries(KNOB)
      .map(
        ([k, n]) =>
          `<label data-k="${k}"><span>${n}</span><input type="range" min="${k === 'power' ? 0.05 : 0.2}" max="${k === 'power' ? 1 : 2}" step=".05"></label>`,
      )
      .join('')}</div><p role="status"></p>`;
    document.body.append(b);
    b.addEventListener('click', e => {
      const t = (e.target as HTMLElement).closest('button');
      if (!t) return;
      const { id, l, s } = t.dataset;
      if (id) this.pick(id as VfxId);
      if (l) {
        const n = +l;
        if (!this.off.delete(n)) this.off.add(n);
        this.show();
      }
      if (s === 'slow') {
        this.slow = this.slow === 1 ? 0.25 : 1;
        this.show();
      }
      if (s === 'again') this.again();
      if (s === 'copy') this.copy();
      if (s === 'x') this.close();
    });
    b.addEventListener('input', e => {
      const i = e.target as HTMLInputElement,
        k = i.closest<HTMLElement>('[data-k]')?.dataset.k as keyof typeof KNOB;
      if (!k) return;
      this.k[k] = clamp(+i.value, 0.05, 2);
      this.apply();
    });
    b.addEventListener('keydown', e => e.stopPropagation());
  },
  show() {
    const R: Recipe = VFX[this.id],
      b = this.box!;
    for (const t of b.querySelectorAll<HTMLElement>('[data-id]')) {
      const me = t.dataset.id === this.id;
      t.setAttribute('aria-pressed', String(me));
      if (me) t.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    b.querySelector('[data-r=lay]')!.innerHTML = R.layers
      .map((o, i) => `<button data-l="${i}" aria-pressed="${!this.off.has(i)}">${NAME[o.k]}</button>`)
      .join('');
    b.querySelector('[data-s=slow]')!.textContent = this.slow === 1 ? '原速' : '慢四倍';
    for (const l of b.querySelectorAll<HTMLElement>('[data-k]')) {
      l.querySelector('input')!.value = String(this.k[l.dataset.k as keyof typeof KNOB]);
      if (l.dataset.k === 'power') l.hidden = R.mode !== 'hold';
    }
    this.say('');
    this.apply();
    this.again();
  },
  say(s: string) {
    this.box!.querySelector('p')!.textContent = s;
  },
  copy() {
    const s =
      '星窯特效 ' + JSON.stringify({ id: this.id, ...this.k, ...(this.off.size ? { off: [...this.off] } : {}) });
    navigator.clipboard?.writeText(s).then(
      () => this.say('已複製，貼回對話就好'),
      () => this.say(s),
    ) ?? this.say(s);
  },
};
