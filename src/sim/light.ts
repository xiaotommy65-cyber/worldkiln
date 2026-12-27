/* 一份全場共用的光：腳下的星球、地平線的空氣、行星環，整理成「三團柔光加一層底光」。
   機體、敵機、座艙都讀同一份（lib-worldlight.glsl 的 uWL_*），站在同一顆星球旁邊就會染上同一種顏色。
   柔光的總能量是把星球亮面真的取樣加總出來的，所以和 lib-metal.glsl 裡清楚的倒影一樣亮，不會各亮各的。
   座標：原點是星球中心、單位是星球半徑，和渲染座標相同。長度 4 一組的陣列直接送進顯示卡。 */
type V = { x: number; y: number; z: number };
export type Around = {
  /** 鏡頭；沒有星球時 on 是 false */
  at: V;
  on: boolean;
  /** 往太陽的方向與陽光顏色 */
  sun: V;
  sunC: V;
  /** 地面顏色、地面自己發的光、空氣顏色（都和 lib-metal.glsl 的同名輸入相同） */
  gnd: V;
  glow: V;
  air: V;
  /** 岩漿的紅光 */
  emb: V;
  /** 行星環看得到幾成 */
  ring: number;
  /** 沒有星球時的補光：方向與顏色（躍遷通道） */
  fd: V;
  fill: V;
};
/** room：正對星球的面收到多少光。座艙用它當作從窗外灑進來、在艙內來回反彈的光 */
export type Field = { sh: Float32Array; dir: Float32Array; col: Float32Array; base: Float32Array; room: Float32Array };
export const field = (): Field => ({
  sh: new Float32Array(28),
  dir: new Float32Array(12),
  col: new Float32Array(12),
  base: new Float32Array(12),
  room: new Float32Array(3),
});
/** 太空本身的微光：上方（背向星球）與下方。原本寫死在各著色器裡，現在只有這一份 */
const TOP = [0.046, 0.053, 0.063],
  LOW = [0.052, 0.055, 0.061];
const RINGS = 4,
  SPOKES = 8,
  TURN = Array.from({ length: SPOKES }, (_, i) => [
    Math.cos((i * 2 * Math.PI) / SPOKES),
    Math.sin((i * 2 * Math.PI) / SPOKES),
  ]);
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x),
  step = (a: number, b: number, x: number) => ((x = clamp((x - a) / (b - a), 0, 1)), x * x * (3 - 2 * x));
/** 亮度 1、銳利度 k 的一團柔光，整個球面加起來是多少 */
export const lobe = (k: number) => (2 * Math.PI * (1 - Math.exp(-2 * k))) / k;

const A = new Float64Array(3),
  S = new Float64Array(3);
/** 第 i 團光：方向是 A、總量是 S，換算成中心有多亮 */
function put(F: Field, i: number, k: number) {
  const l = Math.hypot(A[0], A[1], A[2]) || 1,
    e = 1 / lobe(k);
  for (let j = 0; j < 3; j++) {
    F.dir[i * 4 + j] = A[j] / l;
    F.col[i * 4 + j] = S[j] * e;
  }
  F.dir[i * 4 + 3] = k;
}
function none(F: Field, i: number) {
  F.dir[i * 4] = F.dir[i * 4 + 2] = 0;
  F.dir[i * 4 + 1] = F.dir[i * 4 + 3] = 1;
  F.col[i * 4] = F.col[i * 4 + 1] = F.col[i * 4 + 2] = 0;
}

export function light(F: Field, o: Around) {
  const { at: C, sun, sunC, gnd, glow, air, emb } = o,
    d = Math.max(Math.hypot(C.x, C.y, C.z), 1e-6);
  let ux = 0,
    uy = 1,
    uz = 0;
  none(F, 1);
  none(F, 2);
  if (o.on) {
    ux = C.x / d;
    uy = C.y / d;
    uz = C.z / d;
    // 往星球看，星球佔一個圓盤：sT 是圓盤邊緣的夾角。X、Y 和「往上」互相垂直
    const D = Math.max(d, 1.02),
      sT = 1 / D,
      cT = Math.sqrt(1 - sT * sT),
      m = Math.abs(uy) > 0.9,
      il = 1 / Math.hypot(m ? 0 : uz, m ? uz : 0, m ? uy : ux),
      Xx = (m ? 0 : uz) * il,
      Xy = (m ? uz : 0) * il,
      Xz = -(m ? uy : ux) * il,
      Yx = uy * Xz - uz * Xy,
      Yy = uz * Xx - ux * Xz,
      Yz = ux * Xy - uy * Xx;
    // 圓盤切成一樣大的小塊，每塊算出打到地面哪裡、那裡有多亮
    let day = 0;
    A.fill(0);
    for (let i = 0; i < RINGS; i++) {
      const c = 1 - ((i + 0.5) / RINGS) * (1 - cT),
        s = Math.sqrt(1 - c * c),
        t = D * c - Math.sqrt(Math.max(1 - D * D * s * s, 0));
      for (const [p, q] of TURN) {
        const x = -ux * c + (Xx * p + Yx * q) * s,
          y = -uy * c + (Xy * p + Yy * q) * s,
          z = -uz * c + (Xz * p + Yz * q) * s,
          w =
            0.03 +
            1.25 * step(-0.12, 0.6, (ux * D + x * t) * sun.x + (uy * D + y * t) * sun.y + (uz * D + z * t) * sun.z);
        day += w;
        A[0] += x * w;
        A[1] += y * w;
        A[2] += z * w;
      }
    }
    day /= RINGS * SPOKES;
    const all = 2 * Math.PI * (1 - cT);
    S[0] = (gnd.x * day * sunC.x + glow.x + emb.x) * all;
    S[1] = (gnd.y * day * sunC.y + glow.y + emb.y) * all;
    S[2] = (gnd.z * day * sunC.z + glow.z + emb.z) * all;
    put(F, 0, clamp(Math.LN2 / (1 - cT), 1.2, 40));
    // 地平線那一圈空氣：只有照得到太陽的那半邊亮
    let rim = 0;
    A.fill(0);
    for (const [p, q] of TURN) {
      const x = -ux * cT + (Xx * p + Yx * q) * sT,
        y = -uy * cT + (Xy * p + Yy * q) * sT,
        z = -uz * cT + (Xz * p + Yz * q) * sT,
        t = D * cT,
        w =
          0.03 + 0.9 * step(-0.12, 0.6, (ux * D + x * t) * sun.x + (uy * D + y * t) * sun.y + (uz * D + z * t) * sun.z);
      rim += w;
      A[0] += x * w;
      A[1] += y * w;
      A[2] += z * w;
    }
    const thin = ((rim / SPOKES) * 2 * Math.PI * sT) / (18 * Math.max(D * cT, 0.3));
    S[0] = air.x * sunC.x * thin;
    S[1] = air.y * sunC.y * thin;
    S[2] = air.z * sunC.z * thin;
    put(F, 1, clamp(3 / (sT * sT), 3, 40));
    // 行星環：水平的一片，取離鏡頭最近的那一段
    if (o.ring > 0.01) {
      const h = Math.max(Math.hypot(C.x, C.z), 1e-6),
        r = clamp(h, 1.34, 2.25) / h;
      A[0] = C.x * (r - 1);
      A[1] = -C.y;
      A[2] = C.z * (r - 1);
      const l = Math.max(Math.hypot(A[0], A[1], A[2]), 0.12),
        w = o.ring * Math.min((0.9 * Math.abs(C.y)) / (l * l * l), 1.6) * 0.3;
      S[0] = 0.66 * sunC.x * w;
      S[1] = 0.73 * sunC.y * w;
      S[2] = 0.75 * sunC.z * w;
      put(F, 2, 3);
    }
  } else {
    // 沒有星球：一大片柔和的補光
    A[0] = o.fd.x;
    A[1] = o.fd.y;
    A[2] = o.fd.z;
    S[0] = o.fill.x * 4;
    S[1] = o.fill.y * 4;
    S[2] = o.fill.z * 4;
    put(F, 0, 1.2);
  }
  for (let j = 0; j < 3; j++) {
    F.base[j] = TOP[j];
    F.base[4 + j] = LOW[j];
  }
  F.base[8] = ux;
  F.base[9] = uy;
  F.base[10] = uz;
  // 粗糙面收到的光：同一份光對半球加總，整理成二次式（Sloan 的排法），著色器用十幾個乘加就能還原
  const H = F.sh.fill(0);
  for (let j = 0; j < 3; j++) {
    const v = (TOP[j] - LOW[j]) / 3;
    H[j * 4] = v * ux;
    H[j * 4 + 1] = v * uy;
    H[j * 4 + 2] = v * uz;
    H[j * 4 + 3] = (TOP[j] + LOW[j]) / 2;
  }
  for (let i = 0; i < 3; i++) {
    const x = F.dir[i * 4],
      y = F.dir[i * 4 + 1],
      z = F.dir[i * 4 + 2],
      k = F.dir[i * 4 + 3],
      e = Math.exp(-2 * k),
      I0 = (1 - e) / k,
      I1 = (1 + e) / k - (1 - e) / (k * k),
      I2 = (1 - e) / k - (3 * (1 + e)) / (k * k) + (3 * (1 - e)) / (k * k * k),
      q = (15 / 16) * I2,
      p = q * (x * x + y * y) * 0.5;
    for (let j = 0; j < 3; j++) {
      const c = F.col[i * 4 + j],
        b = 12 + j * 4;
      H[j * 4] += c * I1 * x;
      H[j * 4 + 1] += c * I1 * y;
      H[j * 4 + 2] += c * I1 * z;
      H[j * 4 + 3] += c * (I0 / 2 - q / 3 + p);
      H[b] += c * 2 * q * x * y;
      H[b + 1] += c * 2 * q * y * z;
      H[b + 2] += c * (q * z * z - p);
      H[b + 3] += c * 2 * q * x * z;
      H[24 + j] += c * q * (x * x - y * y) * 0.5;
    }
  }
  const x = -ux,
    y = -uy,
    z = -uz;
  for (let j = 0; j < 3; j++) {
    const a = j * 4,
      b = 12 + a,
      e = H[a] * x + H[a + 1] * y + H[a + 2] * z + H[a + 3];
    F.room[j] = Math.max(
      e + H[b] * x * y + H[b + 1] * y * z + H[b + 2] * z * z + H[b + 3] * z * x + H[24 + j] * (x * x - y * y),
      0,
    );
  }
}
