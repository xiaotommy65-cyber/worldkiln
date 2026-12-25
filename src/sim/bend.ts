/* 光線繞過黑洞的路徑表（史瓦西時空，長度單位＝事件視界半徑）。
   整條路徑只由「瞄準點離中心多遠」B 決定，所以開場前一次算好，著色器直接查，不必每個像素自己一步一步走。
   做法參考 Bruneton 2020（arXiv 2010.08735）的查表，程式是自己寫的。
   路徑方程式 u″＝−u＋1.5u²，u＝1/r，φ 是繞過的角度；離中心 15 以外當成直線。 */
import { clamp } from './math';

export const FAR = 15,
  /** 瞄得比這更近就會掉進去 */
  EDGE = 1.5 * Math.sqrt(3),
  ROWS = 256,
  COLS = 256,
  /** 剛好擦過 15 那一圈的 B */
  WIDE_B = FAR / Math.sqrt(1 - 1 / FAR);
const LAP = 14; // 貼著臨界繞圈的光，最多算繞過這麼多（弧度）

/** 第 s 列（0–1）代表的 B。臨界附近變化最劇烈，列排得最密 */
export const rowB = (s: number) => {
  const x = s * 2 - 1;
  return clamp(EDGE + (x < 0 ? EDGE : WIDE_B - EDGE) * x * x * x, 1e-3, WIDE_B - 1e-6);
};
/** 在 r＝15 進場時，速度偏離切線的角度 */
export const enterT = (B: number) => {
  const u = 1 / FAR;
  return Math.atan2(Math.sqrt(Math.max(0, 1 / (B * B) - u * u + u * u * u)), u);
};
const S = new Float64Array(2);
function rk4(d: number) {
  const [u, w] = S,
    f = (x: number) => -x + 1.5 * x * x,
    a = f(u),
    w1 = w + (a * d) / 2,
    b = f(u + (w * d) / 2),
    w2 = w + (b * d) / 2,
    c = f(u + (w1 * d) / 2),
    w3 = w + c * d,
    e = f(u + w2 * d);
  S[0] = u + ((w + 2 * w1 + 2 * w2 + w3) * d) / 6;
  S[1] = w + ((a + 2 * b + 2 * c + e) * d) / 6;
}
const start = (B: number) => {
  S[0] = 1 / FAR;
  S[1] = S[0] * Math.tan(enterT(B));
};
/** 從進場到離場（或掉進去）總共繞過幾弧度 */
export function sweep(B: number) {
  const h = Math.min(0.02, B * 0.02);
  start(B);
  for (let p = 0; p < LAP; p += h) {
    const u = S[0];
    rk4(h);
    if (S[0] >= 1) return p + (h * (1 - u)) / (S[0] - u);
    if (S[1] < 0 && S[0] <= 1 / FAR) return p + (h * (u - 1 / FAR)) / (u - S[0]);
  }
  return LAP;
}
/** path：每列是一條光線從頭到尾等分 COLS 格，存 [u, 速度偏離切線的角度]。
    turn：掉進去的列存總角度；逃得掉的列存「比直線多彎了多少」，這樣相鄰兩列之間才接得平順 */
export function bendTable() {
  const path = new Float32Array(ROWS * COLS * 2),
    turn = new Float32Array(ROWS);
  for (let j = 0; j < ROWS; j++) {
    const B = rowB(j / (ROWS - 1)),
      E = sweep(B),
      d = E / (COLS - 1);
    turn[j] = B < EDGE ? E : E - 2 * enterT(B);
    start(B);
    for (let i = 0; i < COLS; i++) {
      const k = (j * COLS + i) * 2;
      path[k] = Math.min(1, S[0]);
      path[k + 1] = Math.atan2(S[1], S[0]);
      rk4(d);
    }
  }
  return { path, turn };
}
