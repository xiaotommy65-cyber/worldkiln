/* ───────────── 手機按鍵的材質 ─────────────
   每顆鍵分兩層：座（金屬圈與凹井，不動）和鍵帽（按下去會陷進座裡）。
   做法是逐像素打光：離邊緣多遠決定高度，高度的斜率就是法線，再拿去照左上的柔光與右下的冷光。
   只在手機版面用到，由 skin() 畫成圖片放進 --g* 變數；電腦版的按鍵仍是 kit.ts。 */
import { FAN } from './ui';

type RGB = [number, number, number];
interface Face {
  w: number;
  h: number;
  /** 圓角半徑；不給就是正圓 */
  r?: number;
  /** 金屬圈寬度，0＝沒有座，只有鍵帽 */
  ring: number;
  /** 鍵帽：顏色、往內凹多深、亮面強度；不給就只畫座 */
  cap?: { c: RGB; dish: number; gloss: number; in: number };
  /** 圈的金屬顏色，不給就是鋼 */
  metal?: RGB;
  /** 圈上滾花的齒數 */
  knurl?: number;
  /** 圈與鍵帽之間的凹縫透出來的光 */
  lit?: RGB;
  /** 左上與右下切角多大 */
  cut?: number;
}
export const hex = (h: string) => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as RGB,
  ss = (a: number, b: number, x: number) => (x = Math.min(1, Math.max(0, (x - a) / (b - a)))) * x * (3 - 2 * x);
const DARK = hex('#2a3236'),
  STEEL = hex('#7d888a'),
  WELL = hex('#07090a'),
  DPR = Math.min(3, Math.max(2, devicePixelRatio || 2)); // 照螢幕的細緻度畫，多的看不出來

export function paint({ w, h, r, ring, cap, metal = STEEL, knurl = 0, lit, cut = 0 }: Face, DP = DPR) {
  const cv = document.createElement('canvas'),
    W = (cv.width = Math.round(w * DP)),
    H = (cv.height = Math.round(h * DP)),
    x = cv.getContext('2d')!,
    im = x.createImageData(W, H),
    D = im.data,
    pad = 2, // 留給外圈的影子
    hx = w / 2 - pad,
    hy = h / 2 - pad,
    R = r ?? Math.min(hx, hy);
  let sd = 7;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const px = (i + 0.5) / DP - w / 2,
        py = (j + 0.5) / DP - h / 2,
        ax = Math.abs(px) - hx + R,
        ay = Math.abs(py) - hy + R,
        l = Math.sqrt(Math.max(ax, 0) ** 2 + Math.max(ay, 0) ** 2),
        bev = cut ? (hx + hy - cut - Math.abs(px + py)) * Math.SQRT1_2 : 1e3; // 離切角的斜邊多遠
      let d = R - l - Math.min(Math.max(ax, ay), 0); // 離邊緣多遠，往內為正
      const diag = bev < d;
      if (diag) d = bev;
      if (d < -0.35) continue;
      let gx = ax > 0 && l ? (Math.sign(px) * ax) / l : 0,
        gy = ay > 0 && l ? (Math.sign(py) * ay) / l : 0;
      if (ax <= 0 && ay <= 0) ax > ay ? (gx = Math.sign(px)) : (gy = Math.sign(py));
      if (diag) gx = gy = Math.sign(px + py) * Math.SQRT1_2;
      sd = (sd * 16807) % 2147483647;
      const grain = 1 + (sd / 2147483647 - 0.5) * 0.05;
      let c = WELL,
        slope = 0, // 正＝朝外傾
        gloss = 0,
        a = ss(-0.35, 0.35, d),
        k = 1,
        brushed = 0;
      if (ring && (!cap || d < cap.in - 0.6)) {
        if (d < ring) {
          c = metal;
          slope = d < 1.3 ? 0.95 : d > ring - 1.1 ? -0.9 : 0.12;
          gloss = 0.5;
          brushed = 1;
          k = 0.42;
          // 滾花：圈的外緣一齒一齒，光打上去才有明暗
          if (knurl && d > 0.9 && d < ring - 1.4) {
            const t = Math.sin(Math.atan2(py, px) * knurl);
            slope += t * 0.55;
            k *= 0.86 + 0.24 * t;
          }
        } else k = 0.5 + 0.5 * ss(ring, ring + 5, d) * (py > 0 ? 1.6 : 0.4);
      } else if (cap) {
        const q = d - cap.in;
        c = cap.c;
        a = ss(-0.35, 0.35, q);
        slope = q < 1.7 ? 1.05 - q * 0.25 : -cap.dish * ss(0, 1, 1 - q / Math.min(hx, hy));
        gloss = cap.gloss * (q < 1.7 ? 1.6 : 1);
      }
      const n = 1 / Math.sqrt(1 + slope * slope),
        nx = gx * slope * n,
        ny = gy * slope * n,
        nz = n,
        dif = Math.max(0, nx * -0.46 + ny * -0.7 + nz * 0.55),
        fx = 2 * nz * nx,
        fy = 2 * nz * ny,
        fz = 2 * nz * nz - 1,
        soft = ss(0.55, 0.99, fx * -0.42 + fy * -0.76 + fz * 0.5) * gloss,
        cold = ss(0.72, 1, fx * 0.5 + fy * 0.72 + fz * 0.48) * gloss * 0.55,
        con = brushed && (Math.cos(2 * (Math.atan2(py, px) + 2.2)) ** 2) ** 3 * 0.5, // 拉絲金屬的放射狀反光
        sky = 0.82 - (0.36 * py) / hy; // 上亮下暗，平的地方才有體積
      // 縫裡的光：細細一條，往兩邊的金屬上漫一點
      const gap = lit && cap ? Math.exp(-(((d - (ring + cap.in) / 2) / 0.75) ** 2)) + 0.13 * Math.exp(-Math.abs(d - (ring + cap.in) / 2) / 2.6) : 0; // prettier-ignore
      for (let q = 0; q < 3; q++) {
        const v =
          (lit ? lit[q] * gap : 0) +
          c[q] * k * (0.2 + 1.35 * dif) * sky * grain +
          soft * [0.5, 0.52, 0.52][q] +
          cold * [0.2, 0.3, 0.36][q] +
          con * c[q];
        D[(j * W + i) * 4 + q] = Math.min(1, v) ** 0.4545 * 255;
      }
      D[(j * W + i) * 4 + 3] = a * 255;
    }
  x.putImageData(im, 0, 0);
  return cv;
}
const disc = (w: number, ring: number, cap?: Face['cap']): Face => ({ w, h: w, ring, cap }),
  slab = (c: RGB, gloss: number): Face => ({ w: 60, h: 44, r: 9, ring: 0, cap: { c, dish: 0.05, gloss, in: 0 } });
const FACES: Record<string, () => HTMLCanvasElement> = {
  // 座
  '--gs': () => paint(disc(58, 3.4)),
  '--gS': () => paint(disc(94, 5)),
  // 鍵帽：石墨、火控橘
  '--gk': () => paint(disc(50, 0, { c: DARK, dish: 0.34, gloss: 0.3, in: 0 })),
  '--gf': () => paint(disc(82, 0, { c: hex('#ff4a10'), dish: 0.3, gloss: 0.42, in: 0 })),
  // 武器座：底色提亮成攝影棚的背景，深色的武器才看得清楚；選到的那一格是骨白
  '--gw': () => paint(disc(56, 2.4, { c: hex('#566469'), dish: 0.5, gloss: 0.16, in: 3 })),
  '--gW': () => paint(disc(64, 3.4, { c: hex('#e6ebe6'), dish: 0.36, gloss: 0.12, in: 4.4 })),
  // 搖桿：底座四個方向各一道刻痕；桿頭中央一圈止滑
  '--gj': () => {
    const c = paint(disc(124, 5)),
      x = c.getContext('2d')!;
    x.scale(DPR, DPR);
    x.translate(62, 62);
    x.fillStyle = 'rgba(241,245,244,.62)';
    for (let i = 0; i < 4; i++) {
      x.rotate(Math.PI / 2);
      x.beginPath();
      x.moveTo(0, -49);
      x.lineTo(5.5, -43.5);
      x.lineTo(-5.5, -43.5);
      x.fill();
    }
    return c;
  },
  '--gn': () => {
    const c = paint(disc(70, 0, { c: hex('#333c40'), dish: 0.55, gloss: 0.34, in: 0 })),
      x = c.getContext('2d')!;
    x.scale(DPR, DPR);
    x.translate(35, 35);
    for (const [r, s] of [
      [13.4, 'rgba(0,0,0,.55)'],
      [14.4, 'rgba(255,255,255,.14)'],
    ] as const) {
      x.strokeStyle = s;
      x.lineWidth = 1;
      x.setLineDash([3, 4.04]);
      x.beginPath();
      x.arc(0, 0, r, 0, 7);
      x.stroke();
    }
    return c;
  },
  // 上方的長方鍵：石墨、骨白、火控橘
  '--gd': () => paint(slab(hex('#242b2e'), 0.26)),
  '--gb': () => paint(slab(hex('#e3e8e3'), 0.12)),
  '--go': () => paint(slab(hex('#ff4a10'), 0.34)),
};
let done = false;
/** 換到手機版面時才畫，只畫一次 */
export function skin() {
  if (done || !FAN.matches) return;
  done = true;
  // 壓成圖片交給瀏覽器在背景做，開場不會為它停下來
  for (const k in FACES)
    FACES[k]().toBlob(b => {
      const r = new FileReader();
      r.onload = () => document.documentElement.style.setProperty(k, `url(${r.result})`);
      r.readAsDataURL(b!);
    });
}
