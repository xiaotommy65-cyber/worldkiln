/* ───────────── .wkm：烤好的模型 ─────────────
   檔案＝「WKM1」＋ 說明的長度 ＋ 說明（JSON）＋ 各欄資料。邊線資料（facet.ts）在轉檔時就算好，載入時直接交給顯示卡。
   外部檔案不可信，長度、範圍都先查過；有一點不對就丟錯誤，遊戲會維持內建造型。 */
/** 一個模型的全部頂點。兩種格式讀進來都變成這個樣子 */
export interface Solid {
  /** 頂點數 */
  n: number;
  index: Uint32Array;
  pos: Float32Array;
  /** 材質名字，mat 是第幾個 */
  mats: string[];
  mat: Uint8Array;
  /** 這個零件的深淺，見 facet.tone */
  tone: Int8Array;
  /** 跟著哪個關節動 */
  bone: Uint8Array;
  /** 有沒有標關節 */
  rigged: boolean;
  N: Int8Array;
  G: Int8Array;
  E: Uint16Array;
  /** 自己的顏色，最後一格是要不要用；沒有就用機體的塗裝 */
  rgba?: Uint8Array;
  uv?: Float32Array;
  /** 貼圖（PNG、JPEG 或 WebP 的原始內容） */
  image?: { type: string; data: Uint8Array };
  /** 標記點：槍口 muzzle、噴口 engine1… */
  marks: Record<string, [number, number, number]>;
}
const MAGIC = 0x314d4b57, // 'WKM1'
  MAX = 2e6; // 頂點數上限
type Col = Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Float32Array;
const TYPE = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, f32: Float32Array };
// 每一欄：[一個頂點幾格, 型別]
const COLS: Record<string, [number, keyof typeof TYPE]> = {
  pos: [3, 'i16'],
  mat: [1, 'u8'],
  tone: [1, 'i8'],
  bone: [1, 'u8'],
  N: [4, 'i8'],
  G: [4, 'i8'],
  E: [4, 'u16'],
  rgba: [4, 'u8'],
  uv: [2, 'f32'],
};

export function encode(s: Solid): Uint8Array {
  const box = [0, 1, 2].map(k => {
      let m = 1e-9;
      for (let i = k; i < s.pos.length; i += 3) m = Math.max(m, Math.abs(s.pos[i]));
      return m;
    }),
    cols: Record<string, Col> = {
      ...(s as any),
      pos: Int16Array.from(s.pos, (v, i) => Math.round((v / box[i % 3]) * 32767)),
    },
    big = s.n > 65535,
    at: Record<string, number> = {},
    parts: [number, Uint8Array][] = [];
  let end = 0;
  const put = (k: string, a: Col) => {
    at[k] = end;
    parts.push([end, new Uint8Array(a.buffer, a.byteOffset, a.byteLength)]);
    end = (end + a.byteLength + 3) & ~3;
  };
  put('index', big ? s.index : Uint16Array.from(s.index));
  for (const k in COLS) if (cols[k]) put(k, cols[k]);
  if (s.image) put('image', s.image.data);
  const head = new TextEncoder().encode(
      JSON.stringify({
        n: s.n,
        i: s.index.length,
        box,
        mats: s.mats,
        rigged: s.rigged,
        marks: s.marks,
        image: s.image && { type: s.image.type, size: s.image.data.length },
        at,
      }),
    ),
    base = (8 + head.length + 3) & ~3,
    out = new Uint8Array(base + end).fill(32, 8, base),
    v = new DataView(out.buffer);
  v.setUint32(0, MAGIC, true);
  v.setUint32(4, head.length, true);
  out.set(head, 8);
  for (const [o, b] of parts) out.set(b, base + o);
  return out;
}

export function decode(buf: ArrayBuffer): Solid {
  const bad = (t: string): never => {
      throw new Error('wkm：' + t);
    },
    v = new DataView(buf);
  if (buf.byteLength < 12 || v.getUint32(0, true) !== MAGIC) bad('不是這種檔案');
  const len = v.getUint32(4, true);
  if (len > buf.byteLength - 8) bad('檔案不完整');
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))),
    base = (8 + len + 3) & ~3,
    n = h.n,
    ok = (x: any, hi: number) => Number.isInteger(x) && x >= 0 && x <= hi;
  if (!ok(n, MAX) || !n || !ok(h.i, MAX * 6) || h.i % 3 || !h.at) bad('數量不對');
  if (!Array.isArray(h.box) || h.box.length !== 3 || !h.box.every((x: any) => x > 0 && x < 1e6)) bad('大小不對');
  if (!Array.isArray(h.mats) || !h.mats.length) bad('沒有材質');
  const col = (k: string, count: number, t: keyof typeof TYPE): any => {
    const T = TYPE[t],
      o = h.at[k];
    if (!ok(o, buf.byteLength) || base + o + count * T.BYTES_PER_ELEMENT > buf.byteLength) bad(k + ' 太長');
    return new T(buf, base + o, count);
  };
  const s: any = { n, mats: h.mats.map(String), rigged: !!h.rigged, marks: {} };
  for (const k in COLS) {
    const [w, t] = COLS[k];
    if (h.at[k] !== undefined) s[k] = col(k, n * w, t);
    else if (k !== 'rgba' && k !== 'uv') bad('少了 ' + k);
  }
  s.pos = Float32Array.from(s.pos, (x: number, i: number) => (x / 32767) * h.box[i % 3]);
  s.index = Uint32Array.from(col('index', h.i, n > 65535 ? 'u32' : 'u16'));
  for (const i of s.index) if (i >= n) bad('面指到不存在的點');
  for (const m of s.mat) if (m >= s.mats.length) bad('材質編號不對');
  for (const k in h.marks || {}) {
    const m = h.marks[k];
    if (Array.isArray(m) && m.length === 3 && m.every(Number.isFinite)) s.marks[k] = m;
  }
  if (h.image) {
    if (!ok(h.image.size, buf.byteLength)) bad('貼圖大小不對');
    s.image = { type: String(h.image.type), data: col('image', h.image.size, 'u8') };
  }
  return s;
}
