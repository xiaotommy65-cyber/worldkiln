/* ───────────── 完整度儀表 ─────────────
   金屬框、黑色錶面、60 格刻度。星球受損時亮格一路熄滅，低於 50% 轉橘，錶面玻璃也跟著裂。
   外框只在尺寸改變時重畫，錶面只在讀數變動時重畫。 */
import { $, PI, TAU, prng } from './core';

export const gauge = {
  base: undefined as any,
  dp: undefined as any,
  I: -1,
  E: -1,
  S: 0,
  W: -1,
  cr: null as any,
  size() {
    const c = $('#gauge');
    // 每幀去量寬度會逼瀏覽器當場重排整個介面，所以只在它通知尺寸變了才量
    if (this.W < 0) {
      this.W = c.clientWidth;
      new ResizeObserver(() => (this.W = c.clientWidth)).observe(c);
    }
    const s = this.W;
    if (!s || s === this.S) return;
    this.S = s;
    this.I = -1;
    const dp = Math.min(devicePixelRatio || 1, 2);
    c.width = c.height = s * dp;
    this.dp = dp;
    const b = (this.base = document.createElement('canvas'));
    b.width = b.height = s * dp;
    const x = b.getContext('2d')!;
    x.scale((dp * s) / 200, (dp * s) / 200);
    const ring = (r0: number, r1: number, stops: any) => {
      const g = x.createLinearGradient(40, 20, 160, 184);
      stops.forEach(([a, k]: any) => g.addColorStop(a, k));
      x.fillStyle = g;
      x.beginPath();
      x.arc(100, 100, r1, 0, TAU);
      x.arc(100, 100, r0, 0, TAU, true);
      x.fill();
    };
    x.save();
    x.shadowColor = 'rgba(0,0,0,.7)';
    x.shadowBlur = 10;
    x.shadowOffsetY = 4;
    x.fillStyle = '#0a0d0e';
    x.beginPath();
    x.arc(100, 100, 95, 0, TAU);
    x.fill();
    x.restore();
    ring(90, 96, [
      [0, '#aab4b2'],
      [0.3, '#525c5e'],
      [0.62, '#1d2325'],
      [1, '#4d5759'],
    ]);
    ring(84, 90, [
      [0, '#14191b'],
      [0.5, '#2c3436'],
      [1, '#77827f'],
    ]);
    ring(82, 84, [
      [0, '#050708'],
      [1, '#39424a'],
    ]);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU,
        X = 100 + Math.cos(a) * 90.5,
        Y = 100 + Math.sin(a) * 90.5;
      x.fillStyle = '#0b0e0f';
      x.beginPath();
      x.arc(X, Y, 2.6, 0, TAU);
      x.fill();
      x.strokeStyle = '#8b9694';
      x.lineWidth = 0.8;
      x.beginPath();
      x.arc(X, Y, 2.4, 0.4, 2.7);
      x.stroke();
    }
    const f = x.createRadialGradient(100, 112, 8, 100, 100, 82);
    f.addColorStop(0, '#1a2123');
    f.addColorStop(0.75, '#0b0f11');
    f.addColorStop(1, '#040607');
    x.fillStyle = f;
    x.beginPath();
    x.arc(100, 100, 82, 0, TAU);
    x.fill();
    if (!this.cr) {
      const R = prng(31),
        L: any[] = [];
      for (let k = 0; k < 15; k++) {
        let a = R() * TAU,
          X = 118,
          Y = 78;
        const p = [[X, Y]],
          n = (5 + R() * 4) | 0;
        for (let i = 0; i < n; i++) {
          const l = 9 + R() * 13;
          X += Math.cos(a) * l;
          Y += Math.sin(a) * l;
          a += (R() - 0.5) * 0.9;
          p.push([X, Y]);
        }
        L.push(p);
      }
      this.cr = L;
    }
  },
  /** ghost：剛被打掉以前是多少，中間那段用餘光畫 */
  draw(I: number, ghost = I) {
    this.size();
    const v = Math.round(I * 2) / 2;
    const N = 60,
      hot = v < 50,
      on = Math.ceil((v / 100) * N),
      lit = Math.max(on, Math.ceil((Math.min(100, ghost) / 100) * N));
    if ((v === this.I && lit === this.E) || !this.S) return;
    this.I = v;
    this.E = lit;
    const c = $('#gauge'),
      x = c.getContext('2d'),
      k = (this.dp * this.S) / 200;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(this.base, 0, 0);
    x.setTransform(k, 0, 0, k, 0, 0);
    for (let i = 0; i < N; i++) {
      const a = (0.75 + (i / N) * 1.5) * PI + (0.75 / N) * PI,
        L = i < on,
        big = i % 10 === 0 || i === N - 1;
      x.strokeStyle = L ? (hot ? '#ff5a1f' : '#eef4f2') : i < lit ? '#ff9a5c' : 'rgba(190,205,202,.17)';
      x.lineWidth = 2.9;
      x.beginPath();
      x.moveTo(100 + Math.cos(a) * (big ? 62 : 66), 100 + Math.sin(a) * (big ? 62 : 66));
      x.lineTo(100 + Math.cos(a) * 77, 100 + Math.sin(a) * 77);
      if (L) {
        x.save();
        x.shadowColor = hot ? 'rgba(255,80,20,.9)' : 'rgba(200,230,225,.45)';
        x.shadowBlur = hot ? 9 : 5;
        x.stroke();
        x.restore();
      } else x.stroke();
    }
    x.save();
    x.beginPath();
    x.arc(100, 100, 82, 0, TAU);
    x.clip();
    const n = v >= 96 ? 0 : Math.ceil(((96 - v) / 96) * this.cr.length);
    x.lineJoin = 'bevel';
    for (let i = 0; i < n; i++) {
      const p = this.cr[i];
      for (const [o, s, w] of [
        [1.1, 'rgba(0,0,0,.7)', 1.3],
        [0, 'rgba(226,238,236,.62)', 0.8],
      ]) {
        x.strokeStyle = s;
        x.lineWidth = w;
        x.beginPath();
        p.forEach(([X, Y]: any, j: any) => (j ? x.lineTo(X + o, Y + o) : x.moveTo(X + o, Y + o)));
        x.stroke();
      }
    }
    const g = x.createLinearGradient(50, 20, 110, 110);
    g.addColorStop(0, 'rgba(225,240,238,.2)');
    g.addColorStop(0.55, 'rgba(225,240,238,.03)');
    g.addColorStop(0.56, 'rgba(225,240,238,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(100, 100, 80, 0, TAU);
    x.arc(116, 128, 92, 0, TAU, true);
    x.fill('evenodd');
    x.restore();
  },
};
