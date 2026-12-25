/* ───────────── 防爆快門 ─────────────
   星球臨界時，舷窗的八片防爆葉片分三次逼近；引爆瞬間砰然關死，爆光從葉片縫隙透出來，
   半秒後打開，露出正要擴張的整場爆炸。
   幾何：光圈是正八邊形，頂點 V_i=a·(cosθ_i,sinθ_i)。把每條邊延長成射線，光圈外就剛好分成
   八個 45° 的楔形，每片的形狀都一樣，只差平移與旋轉，所以全程共用一張葉片圖。 */
import { $, CALM, PI, TUNE, lerp, rnd, sstep } from './core';
import { game } from './state';
import { fx } from './fx';
import { univ } from './universe';
import { sfx } from './sound';
import { ruin } from './ruin';
import { ink } from './ink';
import { kit } from './kit';
import { ui } from './ui';

export const shutter = {
  vis: undefined as any,
  drop: undefined as any,
  k0: undefined as any,
  len: undefined as any,
  R: undefined as any,
  k: 0,
  mode: '',
  t: 0,
  size: '',
  ropes: [] as any[],
  bits: [] as any[],
  el: null as any,
  blade: null as any,
  nums: null as any,
  get busy() {
    return this.mode !== '';
  },
  // 葉片圖要花點時間畫，星球受創過半時先在背景備好
  ready() {
    const z = ui.z,
      W = innerWidth / z,
      H = innerHeight / z,
      key = W + 'x' + H;
    if (this.size === key) return;
    this.size = key;
    this.R = Math.hypot(W, H) / 2;
    this.len = this.R * 1.5;
    this.blade = document.createElement('canvas');
    kit.blade(this.blade, { len: this.len, dp: Math.min(1.25, Math.max(0.8, 1100 / this.len)) });
    // 葉片編號先畫成圖：每幀在畫布上寫字，瀏覽器都要先把整個介面的樣式重算完，崩解那一刻會頓一下
    const c = (this.nums = document.createElement('canvas'));
    c.width = 192 * 8;
    c.height = 144;
    const x = c.getContext('2d')!;
    x.scale(3, 3);
    x.font = '30px "WK Num",sans-serif';
    x.fillStyle = 'rgba(214,222,219,.55)';
    for (let i = 0; i < 8; i++) x.fillText('0' + (i + 1), i * 64, 32);
  },
  warn() {
    if (CALM) return;
    this.ready();
    this.mode = 'warn';
    this.t = 0;
    this.k = 0;
    this.hang();
  },
  slam() {
    if (CALM) return;
    this.mode = 'slam';
    this.t = 0;
    this.k0 = this.k;
    sfx.play('shutter', { gain: 1.1, prio: true });
  },
  open() {
    if (this.mode) {
      this.mode = 'open';
      this.t = 0;
      this.kick(9);
    }
  },
  cancel() {
    if (this.mode && this.mode !== 'open') {
      this.mode = 'open';
      this.t = 0;
    }
  },
  update(rd: number) {
    if (!this.mode) {
      if (
        game.mode === 'play' &&
        game.integrity < 55 &&
        !CALM &&
        univ.focus &&
        this.size !== innerWidth / ui.z + 'x' + innerHeight / ui.z
      )
        this.ready();
      return;
    }
    this.t += rd;
    const t = this.t;
    if (this.mode === 'warn') {
      const a = [0.35, 0.8, 1.25];
      let k = 0;
      for (const s of a)
        if (t > s) {
          const u = Math.min(1, (t - s) / 0.12);
          k += 0.1 * (u * (2 - u) + Math.sin(u * PI) * 0.25);
        }
      if (a.some(s => t > s && t - rd <= s)) {
        this.kick(2.5);
        sfx.play('shutter', { gain: 0.5, rate: 1.25, offset: 0.07, dur: 0.4, prio: true }); // 門往下頓一格
      }
      this.k = k;
    } else if (this.mode === 'slam') {
      const u = Math.min(1, t / 0.1);
      this.k = lerp(this.k0, 1, u * u);
      if (u >= 1) {
        this.mode = 'shut';
        this.t = 0;
        this.kick(26);
        this.spark();
        if ((TUNE.shake as any) > 0 && navigator.userActivation?.hasBeenActive) navigator.vibrate?.([50, 30, 110]);
      }
    } else if (this.mode === 'shut') this.k = 1;
    else if (this.mode === 'open') {
      const u = Math.min(1, t / 0.62);
      this.k = 1 - u * u * u * (u * (u * 6 - 15) + 10);
      if (this.k0 < 1 && this.k > this.k0 && !ruin.shut) this.k = Math.min(this.k, this.k0);
      if (u >= 1) {
        this.mode = '';
        this.k = 0;
        this.k0 = 1;
        this.bits.length = 0;
      }
    }
    this.swing(Math.min(rd, 1 / 40));
  },
  /* 艙頂垂下的管線：Verlet 繩索，兩端固定，受撞擊時甩動 */
  hang() {
    const z = ui.z,
      W = innerWidth / z,
      H = innerHeight / z;
    this.ropes = [
      [-0.04, 0.3, 0.2, 9, 0],
      [0.02, 0.42, 0.13, 5, 1],
      [0.62, 1.04, 0.22, 10, 0],
      [0.7, 1.02, 0.12, 5, 2],
      [0.55, 0.8, 0.07, 4, 0],
    ].map(([a, b, sag, w, c]) => {
      const n = 15,
        A = a * W,
        B = b * W,
        L = Math.hypot(B - A, 0) + sag * H * 1.5,
        P: any[] = [];
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        P.push({ x: lerp(A, B, u), y: -30 + Math.sin(u * PI) * sag * H, px: 0, py: 0 });
      }
      for (const p of P) {
        p.px = p.x;
        p.py = p.y;
      }
      return { P, l: L / (n - 1), w: w * (H < 480 ? 0.7 : 1), c };
    });
    this.drop = 0;
  },
  kick(v: number) {
    for (const r of this.ropes)
      for (const p of r.P) {
        p.px -= rnd(-v, v);
        p.py -= rnd(-v * 0.3, v);
      }
  },
  swing(h: number) {
    this.drop +=
      ((this.mode === 'open' ? 0 : this.mode === 'warn' ? 0.35 : 1) - this.drop) *
      (1 - Math.exp(-h * (this.mode === 'open' ? 5 : 14)));
    for (const r of this.ropes) {
      const P = r.P,
        n = P.length;
      for (let i = 1; i < n - 1; i++) {
        const p = P[i],
          x = p.x,
          y = p.y;
        p.x += (p.x - p.px) * 0.985;
        p.y += (p.y - p.py) * 0.985 + 1900 * h * h;
        p.px = x;
        p.py = y;
      }
      for (let k = 0; k < 9; k++)
        for (let i = 1; i < n; i++) {
          const a = P[i - 1],
            b = P[i],
            dx = b.x - a.x,
            dy = b.y - a.y,
            d = Math.hypot(dx, dy) || 1,
            f = ((d - r.l) / d) * 0.5;
          if (i > 1) {
            a.x += dx * f;
            a.y += dy * f;
          }
          if (i < n - 1) {
            b.x -= dx * f;
            b.y -= dy * f;
          }
        }
    }
    for (const b of this.bits) {
      b.vy += 700 * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.l -= h;
    }
    this.bits = this.bits.filter(b => b.l > 0);
  },
  spark() {
    for (let i = 0; i < 70; i++) {
      const a = ((i % 8) * PI) / 4 + PI * 0.375,
        r = Math.random() * this.R * 0.8,
        s = rnd(80, 620),
        d = a + ((Math.random() < 0.5 ? 1 : -1) * PI) / 2 + rnd(-0.5, 0.5);
      this.bits.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        vx: Math.cos(d) * s,
        vy: Math.sin(d) * s,
        l: rnd(0.15, 0.6),
      });
    }
  },
  draw() {
    const el = (this.el ||= $('#shut'));
    el.style.visibility = ink.on ? 'hidden' : ''; // 黑白閃的兩格要整個畫面，葉片先讓開
    if (!this.mode || (this.k <= 0 && this.drop < 0.01)) {
      if (this.vis) {
        this.vis = false;
        el.style.display = 'none';
      }
      return;
    }
    const z = ui.z,
      W = innerWidth / z,
      H = innerHeight / z,
      dp = Math.min(devicePixelRatio || 1, 1.5) * z;
    if (!this.vis) {
      this.vis = true;
      el.style.display = 'block';
    }
    if (el.width !== Math.round(W * dp) || el.height !== Math.round(H * dp)) {
      el.width = Math.round(W * dp);
      el.height = Math.round(H * dp);
    }
    if (!this.blade) this.ready();
    const x = el.getContext('2d'),
      k = this.k,
      shut = this.mode === 'shut',
      R = this.R * 1.12,
      a = R * (1 - k),
      tw = -(1 - k) * 0.95 + 0.2,
      hot =
        (shut
          ? Math.exp(-Math.max(0, this.t - 0.1) * 1.5) * (0.9 + 0.1 * Math.sin(this.t * 90))
          : this.mode === 'slam'
            ? 0.7
            : this.mode === 'open'
              ? Math.max(0, 1 - this.t * 2) * 0.6
              : sstep(0, 1.5, this.t) * 0.3) * Math.min(1, TUNE.flash as any),
      j =
        (shut ? Math.exp(-this.t * 7) * 15 : this.mode === 'open' ? 4 * Math.exp(-this.t * 5) : fx.shake * 3) *
        (TUNE.shake as any);
    x.setTransform(dp, 0, 0, dp, 0, 0);
    x.clearRect(0, 0, W, H);
    x.save();
    x.translate(W / 2 + rnd(-j, j), H / 2 + rnd(-j, j));
    if (k > 0.985) {
      const g = x.createRadialGradient(0, 0, 0, 0, 0, this.R);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.35, '#ffd9a0');
      g.addColorStop(1, '#ff6a1e');
      x.fillStyle = g;
      x.fillRect(-W, -H, W * 2, H * 2);
    }
    const L = this.len;
    for (let i = 0; i < 8; i++) {
      const th = (i * PI) / 4 + tw;
      x.save();
      x.rotate(th);
      x.translate(a, 0);
      x.rotate(PI * 0.375);
      x.drawImage(this.blade, -2, 0, L + 2, L * Math.SQRT1_2 + 2);
      x.translate(this.R * 0.42, this.R * 0.13);
      x.rotate(PI / 8);
      x.drawImage(this.nums, i * 192, 0, 192, 144, 0, -32, 64, 48);
      x.restore();
    }
    // 縫隙透光：沿著每條接縫疊亮線
    if (hot > 0.02 && k > 0.2) {
      x.globalCompositeOperation = 'lighter';
      const q = hot * sstep(0.2, 1, k),
        g = x.createLinearGradient(0, -80, 0, 80);
      for (const [s, c, o] of [
        [0, '255,70,10', 0],
        [0.25, '255,76,14', 0.05],
        [0.38, '255,92,22', 0.2],
        [0.46, '255,140,60', 0.55],
        [0.485, '255,214,150', 0.95],
        [0.5, '255,252,242', 1],
      ]) {
        g.addColorStop(s, `rgba(${c},${(o as any) * q})`);
        if ((s as any) < 0.5) g.addColorStop(1 - (s as any), `rgba(${c},${(o as any) * q})`);
      }
      x.fillStyle = g;
      for (let i = 0; i < 8; i++) {
        const th = (i * PI) / 4 + tw;
        x.save();
        x.rotate(th);
        x.translate(a, 0);
        x.rotate(PI * 0.625);
        x.fillRect(0, -80, R * 1.4, 160);
        x.restore();
      }
      if (k > 0.6) {
        const r = this.R * (0.3 + 0.65 * hot),
          g = x.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgba(255,214,150,${0.95 * hot * k})`);
        g.addColorStop(0.3, `rgba(255,120,40,${0.42 * hot * k})`);
        g.addColorStop(1, 'rgba(255,80,10,0)');
        x.fillStyle = g;
        x.fillRect(-r, -r, r * 2, r * 2);
      }
    }
    if (this.bits.length) {
      x.globalCompositeOperation = 'lighter';
      x.lineCap = 'round';
      for (const b of this.bits) {
        x.strokeStyle = `rgba(255,${(150 + b.l * 150) | 0},80,${Math.min(1, b.l * 4)})`;
        x.lineWidth = 1.6;
        x.beginPath();
        x.moveTo(b.x, b.y);
        x.lineTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
        x.stroke();
      }
    }
    x.restore();
    x.save();
    // 管線：橡膠套管與束帶，整組隨 drop 從艙頂落下
    x.translate(0, -(1 - this.drop) * H * 0.5);
    x.lineJoin = x.lineCap = 'round';
    for (const r of this.ropes) {
      const P = r.P,
        go = (dx: number, dy: number) => {
          x.beginPath();
          x.moveTo(P[0].x + dx, P[0].y + dy);
          for (let i = 1; i < P.length - 1; i++)
            x.quadraticCurveTo(
              P[i].x + dx,
              P[i].y + dy,
              (P[i].x + P[i + 1].x) / 2 + dx,
              (P[i].y + P[i + 1].y) / 2 + dy,
            );
          x.stroke();
        },
        c = [
          ['#15191b', '#3b4446', '#7d8886'],
          ['#6d1d06', '#d9430f', '#ff9a68'],
          ['#4d5553', '#a9b1ad', '#eef2ef'],
        ][r.c];
      x.strokeStyle = 'rgba(0,0,0,.4)';
      x.lineWidth = r.w * 1.5;
      go(r.w * 0.7, r.w * 1.1);
      x.strokeStyle = '#050708';
      x.lineWidth = r.w * 1.25;
      go(0, 0);
      x.strokeStyle = c[0];
      x.lineWidth = r.w;
      go(0, 0);
      x.strokeStyle = c[1];
      x.lineWidth = r.w * 0.62;
      go(-r.w * 0.08, -r.w * 0.12);
      x.strokeStyle = c[2];
      x.lineWidth = r.w * 0.16;
      go(-r.w * 0.18, -r.w * 0.24);
      if (r.w > 5)
        for (let i = 2; i < P.length - 1; i += 3) {
          const p = P[i],
            q = P[i + 1];
          x.save();
          x.translate(p.x, p.y);
          x.rotate(Math.atan2(q.y - p.y, q.x - p.x));
          x.fillStyle = '#06090a';
          x.fillRect(-r.w * 0.5, -r.w * 0.78, r.w, r.w * 1.56);
          x.fillStyle = '#8a9492';
          x.fillRect(-r.w * 0.38, -r.w * 0.66, r.w * 0.76, r.w * 0.3);
          x.fillStyle = '#424b4c';
          x.fillRect(-r.w * 0.38, -r.w * 0.36, r.w * 0.76, r.w);
          x.restore();
        }
    }
    x.restore();
  },
};
