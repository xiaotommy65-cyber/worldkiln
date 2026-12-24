/* ───────────── 讀 .glb ─────────────
   GLTFLoader 與 MeshoptDecoder 只有真的用到 .glb 時才下載。只拿形狀、顏色與一張貼圖，其餘（燈光、動畫、骨架）不看，
   因為機體的光照是自己寫的。讀完轉成和 .wkm 相同的 Solid，邊線資料也在這裡算。 */
import * as THREE from './three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { V3 } from './core';
import { facet } from './facet';
import type { Solid } from './wkm';
import { PAINTS } from '../data/models';

export interface Fit {
  /** 最長那一邊要多長、中心對到哪裡、先轉幾度 */
  size: number;
  at: [number, number, number];
  turn: [number, number, number];
}
interface Part {
  P: number[];
  uv: number[];
  mat: number;
  bone: number;
  rgba: number[];
  /** 用哪一張貼圖 */
  img?: number;
}
const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

/** 材質名字認得就用機體的塗裝，否則用它自己的顏色 */
const paint = (m: any) => {
  const k = String(m.name || '')
    .toLowerCase()
    .replace(/[^a-z].*$/, '');
  if (k in PAINTS.ship) return { k, own: false };
  if (m.emissive && Math.max(...m.emissive.toArray()) * (m.emissiveIntensity ?? 1) > 0.5)
    return { k: 'glow', own: false };
  if (m.metalness > 0.5 && !m.map && !m.metalnessMap) return { k: 'metal', own: false };
  return { k: 'paint', own: true };
};

export async function readGlb(buf: ArrayBuffer, fit: Fit): Promise<Solid> {
  // 貼圖自己拿原始內容，不讓讀檔器先解開
  let json: any = {},
    bin: Uint8Array | undefined;
  const v = new DataView(buf);
  if (buf.byteLength < 20 || v.getUint32(0, true) !== 0x46546c67) throw new Error('不是 .glb');
  for (let o = 12; o + 8 <= buf.byteLength;) {
    const len = v.getUint32(o, true),
      type = v.getUint32(o + 4, true);
    if (o + 8 + len > buf.byteLength) throw new Error('.glb 不完整');
    const b = new Uint8Array(buf, o + 8, len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(b));
    else if (type === 0x004e4942) bin ||= b;
    o += 8 + len;
  }
  const images = json.images || [];
  const lib = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const used = new Map<number, number>(); // 哪張貼圖蓋了幾個面
  lib.register(
    p =>
      ({
        name: 'EXT_texture_webp', // 蓋掉同名的內建處理，三種圖片格式都走這裡
        loadTexture: async (i: number) => {
          const t = new THREE.Texture(),
            d = json.textures[i];
          t.userData.image = d.extensions?.EXT_texture_webp?.source ?? d.source;
          p.associations.set(t, { textures: i });
          return t;
        },
      }) as any,
  );
  const { scene } = await lib.parseAsync(buf, '');
  scene.updateMatrixWorld(true);

  const parts: Part[] = [],
    marks: [string, V3][] = [],
    mats: string[] = [];
  let rigged = false;
  const p = new V3(),
    u = new THREE.Vector2(),
    c = new THREE.Color();
  scene.traverse((o: any) => {
    // 名字結尾的 @3 是關節，往下的節點都跟著（讀檔器會去掉特殊字元，所以要看原本的名字）
    let bone = 0;
    for (let q = o; q; q = q.parent) {
      const m = /@(\d+)$/.exec(q.userData?.name || q.name || '');
      if (m) {
        bone = +m[1];
        rigged = true;
        break;
      }
    }
    if (!o.isMesh) {
      const name = String(o.userData?.name || o.name).toLowerCase();
      if (/^(muzzle|engine[1-3])$/.test(name)) marks.push([name, new V3().setFromMatrixPosition(o.matrixWorld)]);
      return;
    }
    const g = o.geometry,
      A = g.attributes.position,
      I = g.index,
      C = g.attributes.color,
      flip = o.matrixWorld.determinant() < 0,
      total = I ? I.count : A.count;
    const list = Array.isArray(o.material) ? g.groups : [{ start: 0, count: total, materialIndex: 0 }];
    for (const { start, count, materialIndex } of list) {
      const m = Array.isArray(o.material) ? o.material[materialIndex] : o.material,
        { k, own } = paint(m),
        T = own ? m.map : null,
        U = T && g.attributes[T.channel ? 'uv' + T.channel : 'uv'],
        img = U ? (T.userData.image as number | undefined) : undefined;
      T?.updateMatrix();
      let mat = mats.indexOf(k);
      if (mat < 0) mat = mats.push(k) - 1;
      const part: Part = { P: [], uv: [], mat, bone, rgba: [], img };
      if (img !== undefined) used.set(img, (used.get(img) || 0) + count);
      for (let t = start; t + 2 < start + count; t += 3)
        for (const j of flip ? [0, 2, 1] : [0, 1, 2]) {
          const i = I ? I.getX(t + j) : t + j;
          p.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld);
          part.P.push(p.x, p.y, p.z);
          if (U) part.uv.push(...u.fromBufferAttribute(U, i).applyMatrix3(T.matrix).toArray());
          m.color ? c.copy(m.color) : c.setRGB(1, 1, 1);
          if (C) c.multiply(new THREE.Color(C.getX(i), C.getY(i), C.getZ(i)));
          part.rgba.push(byte(Math.sqrt(c.r)), byte(Math.sqrt(c.g)), byte(Math.sqrt(c.b)), own ? 255 : 0);
        }
      if (part.P.length) parts.push(part);
    }
  });
  if (!parts.length) throw new Error('裡面沒有模型');
  if (used.size > 1) console.warn('這個模型用了多張貼圖，只會用最大的一張，請先合成一張圖集');
  const image = [...used].sort((a, b) => b[1] - a[1])[0]?.[0];

  // 轉向、縮放、對齊中心
  const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(...(fit.turn.map(d => (d * Math.PI) / 180) as [number, number, number])),
    ),
    lo = new V3(1e9, 1e9, 1e9),
    hi = lo.clone().negate();
  for (const a of parts)
    for (let i = 0; i < a.P.length; i += 3) {
      p.fromArray(a.P, i).applyQuaternion(q).toArray(a.P, i);
      lo.min(p);
      hi.max(p);
    }
  const mid = lo.clone().add(hi).multiplyScalar(0.5),
    span = hi.clone().sub(lo),
    k = fit.size / Math.max(span.x, span.y, span.z),
    place = (v: V3) =>
      v
        .sub(mid)
        .multiplyScalar(k)
        .add(p.set(...fit.at));
  if (!Number.isFinite(k)) throw new Error('模型沒有大小');
  const w = new V3();
  for (const a of parts) for (let i = 0; i < a.P.length; i += 3) place(w.fromArray(a.P, i)).toArray(a.P, i);

  // 邊線資料一個零件一個零件算，中間讓出時間給畫面
  const F = { N: [] as number[], G: [] as number[], E: [] as number[] };
  for (const a of parts) {
    facet.add(a.P, F);
    await new Promise(r => setTimeout(r));
  }
  return weld(parts, F, {
    mats,
    rigged,
    image: image === undefined ? undefined : picture(images[image], json, bin, image),
    marks: Object.fromEntries(marks.map(([n, m]) => [n, place(m.applyQuaternion(q)).toArray()])),
  });
}

function picture(d: any, json: any, bin: Uint8Array | undefined, id: number) {
  const b = d && json.bufferViews?.[d.bufferView];
  if (!b || !bin) throw new Error('貼圖要包在 .glb 裡面');
  return {
    id,
    type: d.mimeType || 'image/png',
    data: bin.slice(b.byteOffset || 0, (b.byteOffset || 0) + b.byteLength),
  };
}

// 完全相同的點併成一個，顯示卡少算、少佔記憶體
function weld(parts: Part[], F: { N: number[]; G: number[]; E: number[] }, o: any): Solid {
  const total = parts.reduce((n, a) => n + a.P.length / 3, 0),
    index = new Uint32Array(total),
    own = parts.some(a => a.rgba[3]),
    id = o.image?.id,
    I8 = (v: number) => Math.round(v * 127),
    seen = new Map<string, number>(),
    R: Record<string, number[]> = { pos: [], mat: [], tone: [], bone: [], N: [], G: [], E: [], rgba: [], uv: [] };
  let j = 0,
    n = 0;
  parts.forEach((a, pi) => {
    const tone = I8(facet.tone(pi + 1)),
      map = id !== undefined && a.img === id; // 貼圖不是留下來的那張就只用顏色
    for (let i = 0; i < a.P.length / 3; i++, j++) {
      const row = {
          pos: a.P.slice(i * 3, i * 3 + 3),
          mat: [a.mat],
          tone: [tone],
          bone: [a.bone],
          N: [...F.N.slice(j * 3, j * 3 + 3).map(I8), 0],
          G: [...F.G.slice(j * 3, j * 3 + 3).map(I8), 0],
          E: F.E.slice(j * 4, j * 4 + 4).map(v => Math.round(Math.min(1, Math.max(0, v)) * 65535)),
          rgba: [...a.rgba.slice(i * 4, i * 4 + 3), a.rgba[i * 4 + 3] ? (map ? 255 : 128) : 0],
          uv: map ? a.uv.slice(i * 2, i * 2 + 2) : [0, 0],
        } as Record<string, number[]>,
        key = Object.values(row).join();
      let k = seen.get(key);
      if (k === undefined) {
        seen.set(key, (k = n++));
        for (const c in R) R[c].push(...row[c]);
      }
      index[j] = k;
    }
  });
  return {
    n,
    index,
    pos: Float32Array.from(R.pos),
    mats: o.mats,
    mat: Uint8Array.from(R.mat),
    tone: Int8Array.from(R.tone),
    bone: Uint8Array.from(R.bone),
    rigged: o.rigged,
    N: Int8Array.from(R.N),
    G: Int8Array.from(R.G),
    E: Uint16Array.from(R.E),
    marks: o.marks,
    ...(own ? { rgba: Uint8Array.from(R.rgba) } : {}),
    ...(o.image ? { uv: Float32Array.from(R.uv), image: { type: o.image.type, data: o.image.data } } : {}),
  };
}
