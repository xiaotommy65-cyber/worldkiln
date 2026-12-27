/* ───────────── 星圖 ───────────── */
import { unwind } from './weapons';
import * as Sim from '../sim/index';
import { $, TAU, clamp, lerp, sstep } from './core';
import { HOME, LV, LY, cellStars, galaxy, info, rig, stars, systemOf, tint, univ } from './universe';
import { belt } from './belt';
import { comet } from './comet';
import { fort } from './fort';
import { input } from './input';
import { kit } from './kit';
import { suit } from './suit';
import { hud } from './hud';
import { chime, ui } from './ui';
import { TRAIL, course } from './course';
import { bus } from './bus';
import { trace } from './trace';

/* 奇觀的圖示：星圖與清單共用，畫在 24×24 裡 */
const ODDI: Record<string, string> = {
  // 沒有特殊恆星的地標：一顆恆星帶著幾顆行星
  home: 'M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4M4.500 4.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 1 0 0-3M19 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4M6 16.500a2 2 0 1 0 0 4 2 2 0 1 0 0-4M18 17a1.500 1.500 0 1 0 0 3 1.500 1.500 0 1 0 0-3',
  nebula: 'M4 15c-2-4 2-7 5-6 1-5 8-5 9-1 4 0 4 6 1 7-1 4-6 4-8 2-3 2-6 1-7-2M9 14q3-3 6 0',
  hole: 'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 1 0 0-9M2.500 15.500C5 19.500 19 14 21.500 8.500',
  pulsar:
    'M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 1 0 0-5M14.500 9.500 20 2.500M16.500 11 22 6M9.500 14.500 4 21.500M7.500 13 2 18',
  binary: 'M8.500 6a5 5 0 1 0 0 10 5 5 0 1 0 0-10M18 13a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  giant: 'M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 1 0 0-19M7 9.500q3-3 5 0t5-1M7.500 15q3 2 5 0t4 .5',
  dwarf: 'M12 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2M12 4.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 1 0 0-15',
  magnetar: 'M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4M12 10C8 1 1 7 3 12s7 5 9 2M12 10c4-9 11-3 9 2s-7 5-9 2',
};
const oddP: Record<string, any> = {},
  oddPath = (k: any) => (oddP[k] ||= new Path2D((ODDI as any)[k]));
/* 銀河星圖：底圖直接計算密度公式；放大到看得見個別恆星時，用同一套雜湊網格列出來 */
export const map = new (class {
  declare el: any;
  declare c: any;
  declare x: any;
  declare bg: HTMLCanvasElement;
  declare on: boolean;
  declare cx: number;
  declare cz: number;
  declare span: number;
  declare hits: any[];
  declare sel: any;
  declare odd: boolean;
  declare k: number;
  /** 版圖的暫存畫布；新清空的那幾塊長到幾成（0–1） */
  ink = document.createElement('canvas');
  grow = 1;
  nums: number[][] = [];
  bgKey = '';
  constructor() {
    this.el = $('#map');
    this.c = this.el.querySelector('canvas');
    this.x = this.c.getContext('2d');
    this.bg = document.createElement('canvas');
    this.on = false;
    this.cx = this.cz = 0;
    this.span = 1.1e5;
    this.hits = [];
    this.sel = null;
    const c = this.c,
      pt = new Map();
    let mv = 0,
      pd = 0;
    c.addEventListener('pointerdown', (e: any) => {
      const g = this.g;
      if (g.r && Math.hypot(e.clientX - g.x, e.clientY - g.y) > g.r) return;
      c.setPointerCapture(e.pointerId);
      pt.set(e.pointerId, [e.clientX, e.clientY]);
      mv = 0;
      pd = 0;
    });
    c.addEventListener('pointermove', (e: any) => {
      const p = pt.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0],
        dy = e.clientY - p[1];
      p[0] = e.clientX;
      p[1] = e.clientY;
      mv += Math.abs(dx) + Math.abs(dy);
      if (pt.size === 2) {
        const [a, b] = [...pt.values()],
          D = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pd) this.zoom(pd / D, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pd = D;
        return;
      }
      if (mv > 5) {
        this.cx -= dx * this.k;
        this.cz -= dy * this.k;
        this.draw();
      }
    });
    const up = (e: any) => {
      if (!pt.delete(e.pointerId)) return;
      if (e.type === 'pointerup' && mv <= 5 && !pt.size) {
        const r = c.getBoundingClientRect();
        this.pick(e.clientX - r.left, e.clientY - r.top);
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener(
      'wheel',
      (e: any) => {
        e.preventDefault();
        this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0022), e.clientX, e.clientY);
      },
      { passive: false },
    );
    this.el.querySelectorAll('[data-z]').forEach((b: any) => (b.onclick = () => this.zoom(+b.dataset.z)));
    $('#mx').onclick = () => this.open(false);
    this.odd = false;
    $('#mflt').onclick = (e: any) => {
      this.odd = !this.odd;
      e.currentTarget.setAttribute('aria-pressed', this.odd);
      if (this.odd) this.span = Math.min(420, 2.7 * Math.max(40, ...stars.wonders(univ.gal).map(w => (w as any).d)));
      this.center(univ.gal);
    };
    $('#mhome').onclick = () => {
      this.span = 90;
      this.center(univ.gal);
    };
    $('#mreach').onclick = () => this.reach();
    const again = () => {
      if (!this.on) return;
      this.tally();
      this.draw();
    };
    bus.on('planet.dead', again);
    bus.on('planet.reborn', again);
    $('#mfull').onclick = () => {
      this.span = 1.1e5;
      this.cx = this.cz = 0;
      this.draw();
    };
  }
  open(v: boolean) {
    if (v === this.on) return;
    if (v && rig.mode === 'warp') return hud.busy();
    this.on = v;
    this.el.hidden = !v;
    v ? chime.cue('ui_map_scan', 0.25, 0) : chime.cue('ui_panel_close', 0.5, 0);
    unwind(); // 開星圖是中斷，不是放手出招
    input.down = false;
    if (v) this.layout();
    input.keys = {};
    if (v) {
      // 一打開就看附近，並且選好建議的下一站；目的地太遠時才拉遠到兩個都看得見
      const T = course.goal(),
        s = !T || T.belt ? univ.star : T.pos ? T.star : T;
      this.span = clamp(Math.hypot(s.x - univ.gal.x, s.z - univ.gal.z) * 3, 40, 1.6e5);
      this.cx = univ.gal.x;
      this.cz = univ.gal.z;
      this.tally();
      this.spread();
      this.select(s);
      $('#mlist').innerHTML = '';
      const near = stars.near(univ.gal, 12).map((n: any) => ({ ...n, trail: course.of(n.s) })),
        open = near.filter((n: any) => n.trail !== 'clear').slice(0, 8);
      for (const n of [...open, ...near.filter((n: any) => n.trail === 'clear')]) {
        const li = document.createElement('li'),
          b = document.createElement('button');
        b.innerHTML = `<b>${info(n.s).name}</b><small>${n.trail === 'new' ? '' : TRAIL[n.trail as Sim.Trail] + '　'}${hud.dist(n.d * LY)}</small>`;
        b.className = n.trail;
        b.onclick = () => {
          this.span = Math.min(this.span, 90);
          this.select(n.s);
          chime.cue('ui_map_select', 0.5, 0);
          this.center(n.s);
        };
        li.append(b);
        $('#mlist').append(li);
      }
      const marks = stars.marks(univ.gal),
        W = [
          ...marks,
          ...univ.clouds.slice(0, 4).map(({ n, d }) => ({ s: n.heart, d, c: n })),
          ...stars.wonders(univ.gal).filter((w: any) => !marks.some(m => m.s.id === w.s.id)),
        ],
        wl = $('#mwon');
      wl.innerHTML = '';
      for (const n of W) {
        const c: Sim.Nebula | undefined = (n as any).c;
        const li = document.createElement('li'),
          b = document.createElement('button');
        b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ODDI[c ? 'nebula' : info((n as any).s).kind || 'home']}"/></svg><b>${c ? c.name : info((n as any).s).cls + ' ' + info((n as any).s).name}</b><small>${hud.dist((n as any).d * LY)}</small>`;
        b.onclick = () => {
          this.span = Math.max(12, Math.min(this.span, (n as any).d * 3));
          this.select((n as any).s);
          chime.cue('ui_map_select', 0.5, 0);
          this.center((n as any).s);
        };
        li.append(b);
        wl.append(li);
      }
    }
  }
  center(s: any) {
    this.cx = s.x;
    this.cz = s.z;
    this.draw();
  }
  // 版面與選單同一面艙壁：左欄是指令，中間凹槽是清單，右邊一扇大舷窗看銀河；直向手機改成下半部是艙壁
  g = { x: 0, y: 0, r: 0 };
  key = '';
  layout() {
    const z = ui.z,
      W = innerWidth / z,
      H = innerHeight / z,
      tall = W <= 760 && H > W,
      low = H <= 480 && !tall,
      s = this.el.style,
      dp = Math.min(devicePixelRatio || 1, 2, 3000 / innerWidth) * z,
      c = $('#mwall'),
      sf = ui.safe();
    let O;
    if (tall) {
      const h = Math.round(H * 0.44 + 58 + sf.b);
      O = { w: W, h, dp, wr: 0, wx: 0, wy: 0, cols: [] as any[], horizon: true, head: 44, light: [0.62, 0.72, 1] };
      this.g = { x: innerWidth / 2, y: ((H - h + 40) * z) / 2, r: 0 };
      s.setProperty('--mh', h + 'px');
    } else {
      const c0 = low ? 150 + Math.round(sf.l) : 200,
        r = low ? H * 0.46 : Math.min(H * 0.385, (W - c0 - 300) * 0.36),
        x = low ? W - r * 0.72 : W - r * 1.25 - 14;
      O = {
        w: W,
        h: H,
        dp,
        wr: r,
        wx: x,
        wy: H / 2,
        cols: low ? [c0] : [c0, Math.round(x - r * 1.25 - 22)],
        light: [0.62, 0.72, 1],
        horizon: false,
      };
      this.g = { x: x * z, y: (H / 2) * z, r: r * z };
      s.setProperty('--ml', c0 + 'px');
      s.setProperty('--mr', W - x + r * 1.25 + (low ? 6 : 26) + 'px');
      s.setProperty('--sx', x + 'px');
      s.setProperty('--sy', H / 2 + r * 0.74 + 'px');
    }
    const k = [W, H, sf.l, sf.b, suit.on].join();
    if (k !== this.key) {
      this.key = k;
      (suit.on ? suit : kit).wall(c, O);
    }
  }
  mid() {
    return [this.g.x, this.g.y];
  }
  zoom(f: number, px = this.mid()[0], py = this.mid()[1]) {
    const [ox, oz] = this.mid(),
      s = clamp(this.span * f, 40, 1.6e5),
      r = s / this.span,
      x = (px - ox) * this.k,
      y = (py - oz) * this.k;
    this.cx += x * (1 - r);
    this.cz += y * (1 - r);
    this.span = s;
    this.draw();
  }
  select(s: any) {
    this.sel = s;
    const S = info(s),
      ps: any[] = Sim.tourOf(systemOf(s)),
      here = s.id === univ.star.id,
      left = course.left(s),
      d = Math.hypot(s.x - univ.gal.x, s.y - univ.gal.y, s.z - univ.gal.z) * LY,
      c = $('#mcard'),
      mark = Sim.landmarkOf(s),
      fog = Sim.nebulaAt(s);
    c.innerHTML = `<b>${S.name}</b><p>${S.cls}　${Math.round(S.T).toLocaleString('zh-TW')} K<br>${here ? '本艦所在星系' : '距離 ' + hud.dist(d) + '　' + TRAIL[course.of(s)]}<br>${left ? (left < ps.length ? `${ps.length} 顆行星還剩 ${left} 顆` : `${left} 顆行星`) : `${ps.length} 顆行星已全部毀滅`}${belt.of(s) ? '　有小行星帶' : ''}${Sim.cometOf(s, systemOf(s)) ? '　有彗星' : ''}</p>${mark ? `<p>${mark.note}</p>` : ''}${fog ? `<p>在${fog.name}裡：${fog.kind.note}</p>` : ''}`;
    const add = (cls: string, html: string, f: () => void) => {
      const b = document.createElement('button');
      b.className = cls;
      b.innerHTML = html;
      b.onclick = f;
      c.append(b);
      return b;
    };
    // 點恆星只是看看；按「躍遷」或「設為目的地」才算數
    if (!here) {
      add('', '躍遷', () => this.go(s)).id = 'mgo';
      const set = add('', '', () => {
        univ.aim(s);
        this.select(s);
      });
      set.id = 'maim';
      set.disabled = univ.picked && univ.target?.id === s.id;
      set.textContent = set.disabled ? '已設為目的地' : '設為目的地';
    }
    // 還沒毀滅的在前面，建議的下一站用橘色標出來
    const next = course.goal(),
      row = (p: any) => {
        const gone = course.gone(p),
          tag = p === univ.focus ? '眼前這顆' : p === next ? '下一站' : '';
        const b = add(
          'pl' + (gone ? ' gone' : '') + (p === next ? ' next' : ''),
          `<b>${p.name}</b><small>${[tag, gone ? '已毀滅' : p.kind, fort.note(p)].filter(Boolean).join('　')}</small>`,
          () => this.go(p),
        );
        b.classList.toggle('fort', fort.held(p));
      };
    ps.filter((p: any) => !course.gone(p)).forEach(row);
    if (here && belt.spot)
      add('pl', '<b>小行星帶</b><small>飛過去看看</small>', () => {
        this.open(false);
        univ.jump(belt.spot);
      });
    if (here && comet.spot)
      add('pl', `<b>${comet.spot.name}</b><small>飛過去看看</small>`, () => {
        this.open(false);
        univ.jump(comet.spot);
      });
    ps.filter((p: any) => course.gone(p)).forEach(row);
    this.draw();
  }
  go(t: any) {
    this.open(false);
    hud.visit(t);
  }
  // J：去正在看的那個恆星系；看的是自己這裡就去下一站
  sail() {
    if (this.sel && this.sel.id !== univ.star.id) this.go(this.sel);
    else hud.jump();
  }
  // 銀河足跡的數字：清空幾個、橫跨多遠
  tally() {
    const { clear, part, wide } = trace.scan(),
      n = clear.length;
    $('#mfoot p').innerHTML = n
      ? `<b>${n}</b> 個星系已清空<small>${[n > 1 && '最遠相隔 ' + hud.dist(wide * LY), part && `${part} 個打到一半`].filter(Boolean).join('<br>')}</small>`
      : `還沒有清空的星系<small>清空一個，這裡就會留下你的版圖${part ? `<br>${part} 個打到一半` : ''}</small>`;
    $('#mreach').hidden = !n;
  }
  // 把整片版圖放進畫面
  reach() {
    const L = trace.clear,
      b = (k: 'x' | 'z') => {
        const v = L.map(s => s[k]);
        return [Math.min(...v), Math.max(...v)];
      },
      [x0, x1] = b('x'),
      [z0, z1] = b('z');
    this.span = clamp(Math.max(x1 - x0, z1 - z0) * (this.g.r ? 1.3 : 1.6) + Sim.REACH * 5, 40, 1.6e5);
    this.cx = (x0 + x1) / 2;
    this.cz = (z0 + z1) / 2 - (this.g.r ? 0 : (this.span / innerWidth) * 28); // 直向時上緣有字，往下讓一點
    chime.cue('ui_map_select', 0.5, 0);
    this.draw();
  }
  // 剛清空的星系第一次出現在星圖上：版圖花一秒長到定位
  spread() {
    this.grow = 1;
    if (!trace.clear.some(s => trace.fresh.has(s.id))) return trace.fresh.clear();
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return trace.fresh.clear();
    const t0 = performance.now() + 250,
      step = (t: number) => {
        const v = clamp((t - t0) / 1000, 0, 1);
        this.grow = this.on ? 1 - (1 - v) ** 3 : 1;
        if (this.grow === 1) trace.fresh.clear();
        this.draw();
        if (this.grow < 1) requestAnimationFrame(step);
      };
    this.grow = 0;
    requestAnimationFrame(step);
  }
  // 版圖：清空的恆星各占一圈，靠得近的連成一片，填窯綠斜線、描一道骨白邊。拉遠後一圈剩不到幾像素，改成一堆一個圓章，越多越大
  realm(x: CanvasRenderingContext2D, X: (v: number) => number, Z: (v: number) => number, dp: number) {
    const L = trace.clear;
    this.nums = [];
    if (!L.length) return;
    const W = innerWidth,
      H = innerHeight,
      full = Sim.REACH / this.k,
      near = full > 9,
      g = (s: Sim.Star) => (trace.fresh.has(s.id) ? this.grow : 1),
      dots = near
        ? L.map(s => [X(s.x), Z(s.z), full * g(s)])
        : Sim.heaps(L, 20 * this.k).map(h => [X(h.x), Z(h.z), Math.min(22, 5.5 + 1.7 * Math.sqrt(h.n)), h.n]),
      c = this.ink,
      y = c.getContext('2d')!;
    c.width = W * dp;
    c.height = H * dp;
    y.setTransform(dp, 0, 0, dp, 0, 0);
    y.lineCap = 'round';
    const lay = (e: number) => {
      y.beginPath();
      for (const [a, b, r] of dots) {
        if (r < 0.5 || a < -r - 9 || b < -r - 9 || a > W + r + 9 || b > H + r + 9) continue;
        y.moveTo(a + r + e, b);
        y.arc(a, b, r + e, 0, TAU);
      }
      y.fill();
      if (near)
        for (const [i, j] of trace.links) {
          const [p, q] = [dots[i], dots[j]],
            r = Math.min(p[2], q[2]);
          if (r < 0.5 || Math.max(p[0], q[0]) < -r || Math.min(p[0], q[0]) > W + r) continue;
          if (Math.max(p[1], q[1]) < -r || Math.min(p[1], q[1]) > H + r) continue;
          y.lineWidth = r * 1.7 + e * 2;
          y.beginPath();
          y.moveTo(p[0], p[1]);
          y.lineTo(q[0], q[1]);
          y.stroke();
        }
    };
    const put = () => x.drawImage(c, 0, 0, W, H);
    // 邊線：先畫大一點的，再挖掉中間
    y.fillStyle = y.strokeStyle = '#cfe0d6';
    lay(1.6);
    y.globalCompositeOperation = 'destination-out';
    lay(0);
    put();
    y.globalCompositeOperation = 'source-over';
    y.clearRect(0, 0, W, H);
    lay(0);
    y.globalCompositeOperation = 'source-in';
    y.fillStyle = near ? 'rgba(66,142,130,.42)' : 'rgba(52,118,108,.92)';
    y.fillRect(0, 0, W, H);
    if (near) {
      // 斜線跟著星圖一起移動
      y.globalCompositeOperation = 'source-atop';
      y.strokeStyle = 'rgba(150,206,190,.34)';
      y.lineWidth = 1.2;
      y.beginPath();
      const w = 8,
        o = (((X(0) + Z(0)) % w) + w) % w;
      for (let i = o; i < W + H; i += w) {
        y.moveTo(i, 0);
        y.lineTo(i - H, H);
      }
      y.stroke();
    }
    put();
    this.nums = near ? [] : dots.filter(d => d[3] > 1);
  }
  // 圓章的顆數：最後才寫，才不會被星點蓋住
  counts(x: CanvasRenderingContext2D) {
    x.font = '15px "WK Num","WK Head",sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#f1f5f4';
    x.shadowColor = '#000';
    x.shadowBlur = 6;
    // 顆數寫在圓章下面，本艦停在上面時才不會疊在一起
    for (const [a, b, r, n] of this.nums) x.fillText(String(n), a, b + r + 11);
    x.shadowBlur = 0;
    x.textAlign = 'start';
  }
  // 去過的恆星系：去過是一圈細線，打到一半是半圈粗線，清空了是打叉
  stamp(x: CanvasRenderingContext2D, a: number, b: number, t: Sim.Trail) {
    if (t === 'new') return;
    const r = 10;
    x.strokeStyle = t === 'clear' ? '#cfe0d6' : '#e9e2d2';
    x.lineWidth = t === 'been' ? 1 : 2.2;
    x.beginPath();
    if (t === 'clear') {
      x.moveTo(a - 6, b - 6);
      x.lineTo(a + 6, b + 6);
      x.moveTo(a + 6, b - 6);
      x.lineTo(a - 6, b + 6);
    } else x.arc(a, b, r, t === 'part' ? Math.PI / 2 : 0, t === 'part' ? Math.PI * 1.5 : TAU);
    x.stroke();
  }
  // 星雲：一團自己顏色的霧，夠大就寫名字
  haze(X: (v: number) => number, Z: (v: number) => number, k: number) {
    const x = this.x;
    for (const { n } of Sim.nebulaeNear({ x: this.cx, y: 0, z: this.cz })) {
      const r = n.R / k,
        a = X(n.x),
        b = Z(n.z);
      if (r < 3 || a < -r || b < -r || a > innerWidth + r || b > innerHeight + r) continue;
      const g = x.createRadialGradient(a, b, 0, a, b, r * 1.15),
        c = (i: number, o: number) => `rgba(${n.kind.col[i].map(v => (40 + 215 * v) | 0)},${o})`;
      g.addColorStop(0, c(1, 0.34));
      g.addColorStop(0.62, c(0, 0.42));
      g.addColorStop(1, c(0, 0));
      x.fillStyle = g;
      x.beginPath();
      x.arc(a, b, r * 1.15, 0, TAU);
      x.fill();
      if (r > 8 && r < 400) this.names.push([n, a, b - Math.max(r * 0.72, 16)]);
    }
  }
  /** 這次要寫名字的星雲。等恆星都畫完才寫，才不會被蓋住 */
  names: [Sim.Nebula, number, number][] = [];
  label() {
    const x = this.x;
    x.textAlign = 'center';
    x.fillStyle = '#e9e2d2';
    x.shadowColor = '#000';
    x.shadowBlur = 6;
    for (const [n, a, b] of this.names) {
      x.fillText(n.name, a, b);
      this.hits.push([n.heart, a, b, 20]);
    }
    x.textAlign = 'left';
    x.shadowBlur = 0;
  }
  pick(x: number, y: number) {
    let b = null,
      bd = 26;
    for (const h of this.hits) {
      const d = Math.hypot(h[1] - x, h[2] - y) - h[3];
      if (d < bd) {
        bd = d;
        b = h[0];
      }
    }
    if (b) {
      this.select(b);
      chime.cue('ui_map_select', 0.5, 0);
    }
  }
  draw() {
    if (!this.on) return;
    this.layout();
    const W = innerWidth,
      H = innerHeight,
      dp = Math.min(devicePixelRatio || 1, 2),
      c = this.c,
      x = this.x,
      k = (this.k = this.span / (this.g.r ? this.g.r * 2.05 : Math.min(W, H))),
      [ox, oz] = this.mid(),
      X = (v: number) => (v - this.cx) / k + ox,
      Z = (v: number) => (v - this.cz) / k + oz;
    c.width = W * dp;
    c.height = H * dp;
    const bw = 300,
      bh = Math.max(1, Math.round((bw * H) / W)),
      bg = this.bg,
      q = bw / W;
    const y = bg.getContext('2d')!,
      key = [this.cx, this.cz, k, W, H, ox, oz].join(),
      dim = 0.35 + 0.65 * sstep(300, 9000, this.span);
    // 視野沒變就沿用上一張底圖
    if (key !== this.bgKey) {
      this.bgKey = key;
      bg.width = bw;
      bg.height = bh;
      const im = y.createImageData(bw, bh);
      for (let j = 0; j < bh; j++)
        for (let i = 0; i < bw; i++) {
          const gx = this.cx + (i / q - ox) * k,
            gz = this.cz + (j / q - oz) * k,
            g = galaxy(gx, 0, gz),
            r = Math.hypot(gx, gz) / 1e3,
            v = Math.pow(1 - Math.exp(-g * 0.42), 0.72) * dim,
            w = Math.exp(-r / 5),
            o = (j * bw + i) * 4;
          im.data[o] = v * lerp(118, 255, w) + 4;
          im.data[o + 1] = v * lerp(150, 206, w) + 7;
          im.data[o + 2] = v * lerp(205, 150, w) + 10;
          im.data[o + 3] = 255;
        }
      y.putImageData(im, 0, 0);
    }
    x.setTransform(dp, 0, 0, dp, 0, 0);
    x.imageSmoothingQuality = 'high';
    x.drawImage(bg, 0, 0, W, H);
    this.realm(x, X, Z, dp);
    this.hits = [];
    this.names = [];
    if (this.span < 9000) this.haze(X, Z, k);
    const L: any = [],
      close = this.span < 260;
    for (const v of LV) {
      const cell = v.S / k,
        l = LV.indexOf(v);
      if (cell < (v.flat ? 24 : 40)) continue;
      const a = [
          Math.floor((this.cx - ox * k) / v.S),
          Math.floor((this.cx + (W - ox) * k) / v.S),
          Math.floor((this.cz - oz * k) / v.S),
          Math.floor((this.cz + (H - oz) * k) / v.S),
        ],
        iy = v.flat ? 0 : Math.floor(univ.gal.y / v.S);
      for (let i = a[0]; i <= a[1]; i++)
        for (let j = a[2]; j <= a[3]; j++)
          for (let h = v.flat ? 0 : -1; h <= (v.flat ? 0 : 1); h++) cellStars(l, i, iy + h, j, L);
    }
    L.push(HOME);
    // 有足跡的恆星一定畫得出來，不管多暗、多高；拉遠時點圓章會選到其中一顆
    const has = new Set(L.map((s: any) => s.id));
    for (const { s, t } of trace.all) {
      if (close && !has.has(s.id)) L.push(s);
      if (s.id === univ.star.id) continue;
      if (close) this.stamp(x, X(s.x), Z(s.z), t);
      else if (t === 'clear') this.hits.push([s, X(s.x), Z(s.z), 6]);
    }
    const O: any[] = [],
      wall: number[][] = []; // 圖示與已經寫好的字，後面的名字要繞開
    for (const s of L) {
      const px = X(s.x),
        pz = Z(s.z);
      if (px < -9 || pz < -9 || px > W + 9 || pz > H + 9) continue;
      const S = info(s),
        K = s.l < 6 && S.kind,
        dim = this.odd && !K,
        r = clamp((LV[s.l].S / k) * 0.02, 1, 1.4 + s.l * 0.45) * (dim ? 0.6 : 1),
        t = tint(S.T);
      if (K && LV[s.l].S / k > (this.odd ? 3 : 60)) {
        x.save();
        x.translate(px - 11, pz - 11);
        x.scale(0.92, 0.92);
        x.lineWidth = 1.9;
        x.lineCap = 'round';
        x.strokeStyle = `rgb(${tint(S.T).map(v => Math.min(255, 120 + v * 135) | 0)})`;
        x.shadowColor = '#000';
        x.shadowBlur = 5;
        x.stroke(oddPath(S.kind));
        x.restore();
        this.hits.push([s, px, pz, 11]);
        wall.push([px - 11, pz - 9, px + 11, pz + 9, 1]);
        if ((this.odd && this.span < 520) || this.span < 130) O.push([px, pz, S]);
        continue;
      }
      if (dim) x.globalAlpha = 0.38;
      x.fillStyle = `rgb(${t.map(v => Math.min(255, 90 + v * 175) | 0)})`;
      x.beginPath();
      x.arc(px, pz, r, 0, TAU);
      x.fill();
      x.globalAlpha = 1;
      if (!dim) this.hits.push([s, px, pz, r]);
    }
    this.counts(x);
    x.font = '15px "WK Head","Microsoft JhengHei",sans-serif';
    x.textBaseline = 'middle';
    this.label();
    /* 寫一個名字：先試圖示右邊，被別的圖示或字擋住就換左邊，兩邊都不行就不寫（must 一定寫）。
       先寫的優先，所以順序是本艦、選到的、母星系、奇觀、附近的恆星 */
    const said: [string, number, number][] = [],
      put = (a: number, b: number, t: string, gap: number, must = false) => {
        const w = x.measureText(t).width,
          free = (l: number) =>
            wall.every(
              // 第五格是 1 的是圖示：自己的圖示不算擋住自己
              r =>
                (r[4] && Math.abs((r[0] + r[2]) / 2 - a) < 3 && Math.abs((r[1] + r[3]) / 2 - b) < 3) ||
                l > r[2] + 4 ||
                l + w < r[0] - 4 ||
                b - 9 > r[3] ||
                b + 9 < r[1],
            ); // prettier-ignore
        // 同一種奇觀擠在一起時只寫一次，圖示已經看得出是同一種
        if (!must && said.some(s => s[0] === t && Math.hypot(s[1] - a, s[2] - b) < 170)) return;
        const l = free(a + gap) ? a + gap : free(a - gap - w) ? a - gap - w : must ? a + gap : NaN;
        if (l !== l) return;
        wall.push([l, b - 9, l + w, b + 9]);
        said.push([t, a, b]);
        x.shadowColor = '#000';
        x.shadowBlur = must ? 6 : 3;
        x.fillText(t, l, b);
        x.shadowBlur = 0;
      },
      lab = (px: number, pz: number, t: string, col: string, r: number) => {
        x.strokeStyle = x.fillStyle = col;
        x.lineWidth = 2;
        x.beginPath();
        x.arc(px, pz, r, 0, TAU);
        x.stroke();
        put(px, pz, t, r + 7, true);
      };
    {
      // 比例尺的位置留給它
      const z = ui.z,
        tall = !this.g.r,
        [a, b] = tall ? [W - 110, this.g.y * 2 - 40] : [this.g.x, this.g.y + this.g.r * 0.8];
      wall.push([a - 95 * z, b - 12, a + 95 * z, b + 40 * z]);
    }
    const sx = X(univ.gal.x),
      sz = Z(univ.gal.z);
    lab(sx, sz, '本艦', '#fff', 8);
    if (this.sel && this.sel.id !== univ.star.id) lab(X(this.sel.x), Z(this.sel.z), info(this.sel).name, '#ff8a5c', 10);
    if (univ.star !== HOME && Math.hypot(HOME.x - univ.gal.x, HOME.z - univ.gal.z) / k > 46)
      lab(X(HOME.x), Z(HOME.z), '爐心（母星系）', '#d9dfdd', 6);
    if (this.span < (this.odd ? 520 : 260)) {
      x.fillStyle = '#e9e2d2';
      for (const [a, b, S] of O) put(a, b, S.cls, 15);
      x.fillStyle = '#a9bdb6';
      for (const n of this.odd ? [] : univ.nearStars) {
        if (info(n.s).kind || n.s === this.sel || n.s.home) continue;
        const t = course.of(n.s);
        put(X(n.s.x), Z(n.s.z), info(n.s).name + (t === 'new' ? '' : '　' + TRAIL[t]), 15);
      }
    }
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(sx, sz - 4);
    x.lineTo(sx + 3.5, sz + 4);
    x.lineTo(sx - 3.5, sz + 4);
    x.fill();
    const u =
      [1, 2, 5]
        .flatMap(a => [1, 2, 3, 4].map(p => a * 10 ** p))
        .sort((a, b) => a - b)
        .filter(v => v / k < (this.g.r || W) * 0.6)
        .pop() || 10;
    $('#mscale').innerHTML =
      `<svg width="${u / k + 2}" height="8" viewBox="0 0 ${u / k + 2} 8"><path d="M1 1v6h${u / k}V1"/></svg><br>${u.toLocaleString('zh-TW')} 光年`;
  }
})();
