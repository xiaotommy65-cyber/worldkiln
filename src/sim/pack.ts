/* 傷痕圖的壓縮（PackBits）：0–127＝接下來 n+1 個原始位元組，128–255＝下一個位元組重複 n−125 次 */
import { DH, DW, type Shot } from './crater';

export function packScar(im: Shot) {
  const d = im.data,
    N = im.width * im.height,
    o = new Uint8Array(N * 3 + ((N * 3) >> 6) + 64);
  let k = 0;
  for (let c = 0; c < 3; c++) {
    let i = 0;
    while (i < N) {
      const v = d[i * 4 + c];
      let n = 1;
      while (n < 130 && i + n < N && d[(i + n) * 4 + c] === v) n++;
      if (n > 2) {
        o[k++] = n + 125;
        o[k++] = v;
        i += n;
        continue;
      }
      const s = k++;
      let m = 0;
      while (m < 128 && i < N) {
        const a = d[i * 4 + c];
        if (i + 2 < N && d[i * 4 + 4 + c] === a && d[i * 4 + 8 + c] === a) break;
        o[k++] = a;
        m++;
        i++;
      }
      o[s] = m - 1;
    }
  }
  return o.slice(0, k);
}
export function unpackScar(z: Uint8Array, w = DW / 2, h = DH / 2): Shot {
  const im = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) },
    d = im.data,
    N = w * h;
  d.fill(255);
  let k = 0;
  for (let c = 0; c < 3; c++) {
    let i = 0;
    while (i < N) {
      const t = z[k++];
      if (t > 127) {
        const v = z[k++];
        for (let n = t - 125; n--;) d[i++ * 4 + c] = v;
      } else for (let n = t + 1; n--;) d[i++ * 4 + c] = z[k++];
    }
  }
  return im;
}
/** 這份壓縮資料解開後是不是剛好一張圖。壞掉的資料直接解會跑出界，甚至停不下來 */
export function scarFits(z: Uint8Array, w = DW / 2, h = DH / 2) {
  let k = 0;
  for (let c = 0; c < 3; c++) {
    let i = 0;
    while (i < w * h) {
      if (k >= z.length) return false;
      const t = z[k++];
      if (t > 127) {
        i += t - 125;
        k++;
      } else {
        i += t + 1;
        k += t + 1;
      }
    }
    if (i !== w * h) return false;
  }
  return k === z.length;
}
