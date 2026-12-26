/* ───────────── 頭盔裡的按鍵與選單 ─────────────
   戴著機甲頭盔時，整套介面換成面罩投影出來的樣子。位置、大小、點擊範圍完全不變，只換材質：
   kit.ts 與 forge.ts 的每一個材質變數（--k*、--g*）在這裡都有同名同尺寸的發光線條版，掛在 body.suit 底下。
   規矩和面罩一樣：核心純白、外緣湛藍；實心發亮＝主要行動，實心白＝目前選取，只有線框＝其他。
   第一次戴上時才畫。文字與動畫在 ui.css 的 body.suit。 */
import { $, PI, TAU, clamp } from './core';
import { foes } from './foes';
import { guide } from './guide';
import { input } from './input';
import { charger } from './weapons';
import { game } from './state';
import { univ } from './universe';
import { hud } from './hud';
import { helm } from './helm';

type Ctx = CanvasRenderingContext2D;
const ICE = '#f3faff',
  LINE = 'rgba(176,216,255,.92)',
  THIN = 'rgba(140,195,255,.5)',
  BASE = 'rgba(3,12,28,.66)',
  DP = 2;

/** 先畫一層寬的藍暈，再畫亮的核心 */
function glow(c: Ctx, p: Path2D, w: number, col = LINE, a = 1) {
  c.save();
  c.globalAlpha = a;
  c.strokeStyle = col;
  c.lineWidth = w;
  c.shadowColor = 'rgba(30,110,255,.95)';
  c.shadowBlur = 5 * DP;
  c.stroke(p);
  c.shadowBlur = 0;
  c.stroke(p);
  c.restore();
}
const arc = (x: number, y: number, r: number, a = 0, b = TAU) => {
  const p = new Path2D();
  p.arc(x, y, r, a, b);
  return p;
};
/** 一圈刻度 */
function ticks(x: number, y: number, r0: number, r1: number, n: number, skip = (_: number) => false) {
  const p = new Path2D();
  for (let i = 0; i < n; i++) {
    if (skip(i)) continue;
    const a = (i / n) * TAU;
    p.moveTo(x + Math.sin(a) * r0, y - Math.cos(a) * r0);
    p.lineTo(x + Math.sin(a) * r1, y - Math.cos(a) * r1);
  }
  return p;
}
/** 左上與右下切角的長條 */
function cut(x: number, y: number, w: number, h: number, k: number) {
  const p = new Path2D();
  p.moveTo(x + k, y);
  p.lineTo(x + w, y);
  p.lineTo(x + w, y + h - k);
  p.lineTo(x + w - k, y + h);
  p.lineTo(x, y + h);
  p.lineTo(x, y + k);
  p.closePath();
  return p;
}
type Tone = 'line' | 'pick' | 'main' | 'slot';
function fill(c: Ctx, p: Path2D, tone: Tone, h: number) {
  const g = c.createLinearGradient(0, 0, 0, h);
  if (tone === 'main') {
    g.addColorStop(0, '#8fcbff');
    g.addColorStop(0.5, '#4ea6ff');
    g.addColorStop(1, '#79c0ff');
  } else if (tone === 'pick') {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#d3e9ff');
  }
  c.fillStyle = tone === 'main' || tone === 'pick' ? g : tone === 'slot' ? 'rgba(3,12,28,.5)' : BASE;
  c.fill(p);
}
const bar = (tone: Tone, k: number) => (c: Ctx, w: number, h: number) => {
  const p = cut(2.5, 2.5, w - 5, h - 5, k);
  fill(c, p, tone, h);
  glow(c, p, 1.2, tone === 'line' ? LINE : tone === 'slot' ? THIN : ICE, tone === 'slot' ? 0.8 : 1);
};
const seat =
  (parts: number, gap: number, tick = 0) =>
  (c: Ctx, w: number) => {
    const m = w / 2,
      r = m - 3;
    c.fillStyle = BASE;
    c.fill(arc(m, m, r));
    for (let i = 0; i < parts; i++) {
      const a = (i / parts) * TAU - PI / 2;
      glow(c, arc(m, m, r, a + gap, a + TAU / parts - gap), 1.6);
    }
    if (tick) glow(c, ticks(m, m, r - 5, r - 2, tick), 1, THIN);
  };
/** 名稱: [寬, 高, 畫法]。尺寸與 kit.ts、forge.ts 的同名材質一致，九宮格切法才對得上 */
const FACES: Record<string, [number, number, (c: Ctx, w: number, h: number) => void]> = {
  '--kd': [340, 56, bar('line', 12)],
  '--kw': [340, 56, bar('pick', 12)],
  '--kf': [340, 56, bar('main', 12)],
  '--ks': [340, 56, bar('slot', 12)],
  '--kg': [120, 44, bar('line', 9)],
  '--kq': [120, 44, bar('pick', 9)],
  '--gd': [60, 44, bar('line', 9)],
  '--gb': [60, 44, bar('pick', 9)],
  '--go': [60, 44, bar('main', 9)],
  // 圓鍵：座是斷開的光圈，鍵帽只有一圈淡線，按下去時縮進去
  '--gs': [58, 58, seat(3, 0.16)],
  '--gS': [94, 94, seat(4, 0.1, 60)],
  '--gk': [
    50,
    50,
    (c, w) => {
      const m = w / 2,
        g = c.createRadialGradient(m, m, 0, m, m, m);
      g.addColorStop(0, 'rgba(40,110,220,.05)');
      g.addColorStop(1, 'rgba(60,140,255,.3)');
      c.fillStyle = g;
      c.fill(arc(m, m, m - 3));
    },
  ],
  '--gf': [
    82,
    82,
    (c, w) => {
      const m = w / 2,
        g = c.createRadialGradient(m, m * 0.85, 0, m, m, m);
      g.addColorStop(0, '#f6fbff');
      g.addColorStop(0.55, '#a9d6ff');
      g.addColorStop(1, '#3f9bff');
      c.fillStyle = g;
      c.fill(arc(m, m, m - 6));
      glow(c, arc(m, m, m - 6), 1.6, ICE);
    },
  ],
  '--gw': [
    56,
    56,
    (c, w) => {
      const m = w / 2,
        g = c.createRadialGradient(m, m, 0, m, m, m);
      g.addColorStop(0, 'rgba(48,96,160,.8)');
      g.addColorStop(1, 'rgba(6,20,44,.8)');
      c.fillStyle = g;
      c.fill(arc(m, m, m - 3));
      glow(c, arc(m, m, m - 3), 1, THIN);
    },
  ],
  '--gW': [
    64,
    64,
    (c, w) => {
      const m = w / 2,
        g = c.createRadialGradient(m, m, 0, m, m, m);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#a8d3ff');
      c.fillStyle = g;
      c.fill(arc(m, m, m - 7));
      for (let i = 0; i < 4; i++) glow(c, arc(m, m, m - 3.5, i * (PI / 2) + 0.25, (i + 1) * (PI / 2) - 0.25), 1.8, ICE);
    },
  ],
  '--gj': [
    124,
    124,
    (c, w) => {
      const m = w / 2;
      c.fillStyle = 'rgba(3,12,28,.5)';
      c.fill(arc(m, m, m - 4));
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2;
        glow(c, arc(m, m, m - 4, a + 0.16, a + PI / 2 - 0.16), 1.6);
        const p = new Path2D(),
          s = Math.sin(a),
          o = Math.cos(a),
          at = (x: number, y: number) => [m + x * o - y * s, m + x * s + y * o] as const;
        p.moveTo(...at(-6, -(m - 17)));
        p.lineTo(...at(0, -(m - 11)));
        p.lineTo(...at(6, -(m - 17)));
        glow(c, p, 2, ICE);
      }
      glow(
        c,
        ticks(m, m, m - 11, m - 7.5, 72, i => i % 18 < 3 || i % 18 > 15),
        1,
        THIN,
      );
    },
  ],
  '--gn': [
    70,
    70,
    (c, w) => {
      const m = w / 2,
        g = c.createRadialGradient(m, m, 0, m, m, m);
      g.addColorStop(0, 'rgba(120,190,255,.5)');
      g.addColorStop(1, 'rgba(30,90,200,.28)');
      c.fillStyle = g;
      c.fill(arc(m, m, m - 4));
      glow(c, arc(m, m, m - 4), 1.8, ICE);
      for (let i = 0; i < 3; i++) glow(c, arc(m, m, 13, (i * TAU) / 3 + 0.3, ((i + 1) * TAU) / 3 - 0.3), 1.2);
      c.fillStyle = ICE;
      c.fill(arc(m, m, 2));
    },
  ],
  // 目前分頁前面的光點、滑桿的把手與軌道
  '--kl': [
    30,
    30,
    c => {
      const p = new Path2D('M10 9L18 15L10 21');
      glow(c, p, 2.2, ICE);
    },
  ],
  '--kn': [
    18,
    32,
    c => {
      const p = cut(4, 3, 10, 26, 3);
      fill(c, p, 'pick', 32);
      glow(c, p, 1, ICE);
    },
  ],
  '--kr': [
    300,
    34,
    (c, w) => {
      const p = new Path2D();
      p.moveTo(3, 17);
      p.lineTo(w - 3, 17);
      glow(c, p, 1.4);
      const e = new Path2D();
      for (const x of [3, w - 3]) {
        e.moveTo(x, 11);
        e.lineTo(x, 23);
      }
      glow(c, e, 1.4);
    },
  ],
};
const wrap = (cv: HTMLCanvasElement, w: number, h: number, dp: number) => {
  cv.width = Math.round(w * dp);
  cv.height = Math.round(h * dp);
  const c = cv.getContext('2d')!;
  c.setTransform(dp, 0, 0, dp, 0, 0);
  return c;
};

/** 收起時只剩選單鍵；碰到這裡面的任何一個都算還在用 */
const DRAWER = '#time,#worlds,#nb,#nav,#pFar',
  STAY = 6; // 展開後幾秒沒碰就收
export const suit = {
  on: false,
  want: false,
  pics: [] as HTMLImageElement[], // 留著不放，換上時才不會閃
  made: null as Promise<void> | null,
  make() {
    return (this.made ||= Promise.all(
      Object.entries(FACES).map(async ([k, [w, h, f]]) => {
        const cv = document.createElement('canvas');
        f(wrap(cv, w, h, DP), w, h);
        const b = await new Promise<Blob | null>(r => cv.toBlob(r)),
          i = new Image();
        i.src = b ? URL.createObjectURL(b) : cv.toDataURL();
        this.pics.push(i);
        await i.decode().catch(() => {});
        return `${k}:url(${i.src})`;
      }),
    ).then(L => {
      const s = document.createElement('style');
      s.textContent = `body.suit{${L.join(';')}}`;
      document.head.append(s);
    }));
  },
  /** 每幀都可以叫；只有換形態時才動到網頁 */
  wear(v: boolean) {
    if (v === this.want) return;
    this.want = v;
    if (v) this.make().then(() => this.put());
    else this.put();
  },
  // ── 平常把用不到的都收起來 ──
  // calm：時間、行星列、導航、變形、視角、飛往都收著，只留選單鍵，點一下展開、再點才是選單
  // pick：武器轉輪醒著；foe：附近有敵人，鎖定鍵才出現；hurt：星球剛受傷，完整度與人口亮出來
  calm: false,
  out: 0,
  pick: 0,
  hurt: 0,
  gun: -1,
  was: 100,
  mem: {} as Record<string, boolean>,
  told: false,
  shot: false,
  /** 第一次收起來時說一聲，之後不再說 */
  tell() {
    this.told = true;
    try {
      if (localStorage.getItem('worldkiln.calm')) return;
      localStorage.setItem('worldkiln.calm', '1');
    } catch {}
    hud.tip!('按上方的選單鍵展開其他按鍵，再按一次是選單', true);
  },
  init() {
    addEventListener(
      'pointerdown',
      e => {
        const t = e.target as Element;
        if (!this.on || !t.closest) return;
        if (t.closest('#arms,#rail')) this.pick = 2.6;
        if (this.out > 0 && t.closest(DRAWER)) this.out = STAY;
      },
      true,
    );
  },
  /** 選單鍵：收著就先展開，回傳 true 表示這一下已經用掉 */
  knock() {
    if (!this.on || !this.calm) return false;
    this.out = STAY;
    this.flag('calm', (this.calm = false));
    return true;
  },
  flag(k: string, v: boolean) {
    if (this.mem[k] !== v) document.body.classList.toggle(k, (this.mem[k] = v));
  },
  tick(rd: number) {
    const f = univ.focus,
      I = f ? game.integrity : 100;
    if (I < this.was - 0.01) this.hurt = 3;
    else this.hurt = Math.max(0, this.hurt - rd);
    this.was = I;
    if (!this.on) return;
    // 開火或蓄力的那一刻就收，不擋畫面；按著時自己再展開的不算
    const busy = input.down || charger().on;
    if (busy && !this.shot) {
      this.out = Math.min(this.out, 0.2);
      this.pick = Math.min(this.pick, 0.3);
    }
    this.shot = busy;
    this.out = Math.max(0, this.out - rd);
    if (game.weapon !== this.gun) {
      if (this.gun >= 0) this.pick = 2;
      this.gun = game.weapon;
    }
    this.pick = Math.max(0, this.pick - rd);
    // 沒有星球、星球毀了、還在教學：要用到導航，一直開著
    this.calm = !(this.out > 0 || !f || game.mode === 'dead' || guide.i >= 0);
    this.flag('calm', this.calm);
    if (this.calm && !this.told && !busy && helm.t > 4) this.tell();
    this.flag('pick', this.pick > 0 || !this.calm);
    this.flag('foe', !!(foes.busy || foes.lock));
    this.flag('hurt', this.hurt > 0);
    this.flag('whole', I > 99.9);
    $('#bMenu').setAttribute('aria-expanded', String(!this.calm));
  },
  put() {
    if (this.on === this.want) return;
    document.body.classList.toggle('suit', (this.on = this.want));
    // 剛戴上先讓人看到鍵都在，再收：按完「視角」馬上消失會找不到
    if (this.on) this.out = Math.max(this.out, 2.5);
  },
  /** 選單與星圖的底：暗色的面罩內側，圍著舷窗畫刻度。參數與回傳值和 kit.wall 相同，版面不必分兩套 */
  wall(cv: HTMLCanvasElement, o: any) {
    const { w, h } = o;
    if (!(w > 4 && h > 4)) return { gaugeR: 0, gaugeW: 0, outerR: 0 };
    const c = wrap(cv, w, h, o.dp || 1),
      wr = o.horizon ? 0 : o.wr || 0,
      low = h < 480,
      u = wr / 240 > 1 ? 1 + (wr / 240 - 1) * 0.2 : (wr / 240) * (low ? 0.72 : 1),
      Rc = wr + 60 * u,
      [c0, c1] = o.cols || [],
      { wx, wy } = o;
    c.clearRect(0, 0, w, h);
    c.save();
    if (wr) {
      const q = new Path2D();
      q.rect(0, 0, w, h);
      q.arc(wx, wy, wr + 8 * u, 0, TAU);
      c.clip(q, 'evenodd');
    }
    const g = c.createLinearGradient(0, 0, w * 0.35, h);
    g.addColorStop(0, '#071529');
    g.addColorStop(0.5, '#040c19');
    g.addColorStop(1, '#030811');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // 窗光灑在旁邊
    const gx = wr ? wx : w / 2,
      gy = wr ? wy : 0,
      s = c.createRadialGradient(gx, gy, wr, gx, gy, (wr || 60) * 2.4);
    s.addColorStop(0, 'rgba(40,120,255,.34)');
    s.addColorStop(1, 'rgba(20,70,200,0)');
    c.fillStyle = s;
    c.fillRect(0, 0, w, h);
    c.restore();
    if (wr) {
      glow(c, arc(wx, wy, wr + 8 * u), 2, ICE);
      for (let i = 0; i < 3; i++) glow(c, arc(wx, wy, Rc, i * 2.09 + 0.5, i * 2.09 + 2.2), 1.2);
      glow(
        c,
        ticks(wx, wy, Rc + 6 * u, Rc + 11 * u, 180, i => i % 60 > 44),
        1,
        THIN,
      );
    }
    // 內容區只框四個角，不畫整圈外框
    const x0 = c0 ? c0 + 14 : 10,
      x1 = c1 ? c1 - 8 : wr ? Math.min(w - 10, wx - Rc - 10) : w - 10,
      y0 = o.horizon ? (o.head || 104) - 4 : low ? 8 : 20,
      y1 = h - (o.horizon ? o.foot || 10 : low ? 8 : 20),
      k = clamp((x1 - x0) * 0.06, 12, 26),
      p = new Path2D();
    for (const [x, y, a, b] of [
      [x0, y0, 1, 1],
      [x1, y0, -1, 1],
      [x0, y1, 1, -1],
      [x1, y1, -1, -1],
    ]) {
      p.moveTo(x + a * k, y);
      p.lineTo(x, y);
      p.lineTo(x, y + b * k);
    }
    glow(c, p, 1.4);
    if (o.horizon) {
      const e = new Path2D();
      e.moveTo(0, 1);
      e.lineTo(w, 1);
      glow(c, e, 2, ICE);
    }
    return { gaugeR: wr && wr + 33.5 * u, gaugeW: 12 * u, outerR: wr && Rc };
  },
};
