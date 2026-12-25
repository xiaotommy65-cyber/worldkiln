/* ───────────── MP4 封裝 ─────────────
   瀏覽器的編碼器只給一格一格的壓縮資料，這裡把它們和時間表裝成一個 .mp4。只有位元組，不碰瀏覽器。
   時間表放在檔案前面，傳到聊天軟體時不必整個下載完才能播。影像支援 H.264、VP9，聲音支援 AAC、Opus。 */

export interface Sample {
  data: Uint8Array;
  /** 顯示時間、長度，單位是 1/scale 秒 */
  at: number;
  dur: number;
  key: boolean;
}
export interface Track {
  /** 編碼器回報的代號，例如 avc1.640028、vp09.00.41.08、mp4a.40.2、opus */
  codec: string;
  scale: number;
  /** 影像的寬高；聲音不填 */
  size?: [number, number];
  /** 編碼器另外給的解碼資訊 */
  config?: Uint8Array | null;
  /** 顏色的標準：[原色, 亮度曲線, 矩陣, 是否全範圍] */
  color?: [number, number, number, boolean];
  samples: Sample[];
}
type Bytes = number[] | Uint8Array;
const u16 = (...L: number[]) => L.flatMap(n => [(n >> 8) & 255, n & 255]),
  u32 = (...L: number[]) => L.flatMap(n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]),
  chars = (s: string) => [...s].map(c => c.charCodeAt(0)),
  zero = (n: number): number[] => Array(n).fill(0),
  ONE = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000); // 不旋轉、不縮放
function box(type: string, ...parts: Bytes[]) {
  const n = parts.reduce((s, p) => s + p.length, 8),
    b = new Uint8Array(n);
  b.set([...u32(n), ...chars(type)]);
  let i = 8;
  for (const p of parts) {
    b.set(p, i);
    i += p.length;
  }
  return b;
}
const desc = (tag: number, p: number[]) => [tag, 128, 128, 128, p.length, ...p];

function entry(t: Track) {
  const c = t.codec,
    C = t.config;
  if (t.size) {
    const head = [...zero(6), ...u16(1), ...zero(16), ...u16(...t.size), ...u32(0x480000, 0x480000, 0), ...u16(1)],
      tail = [...zero(32), ...u16(24, 65535)],
      [p, l, m, full] = t.color || [1, 1, 1, false],
      colr = box('colr', chars('nclx'), u16(p, l, m), [full ? 128 : 0]);
    if (c.startsWith('avc1')) return box('avc1', head, tail, box('avcC', C || []), colr);
    const [, profile, level, depth] = c.split('.').map(Number);
    return box(
      'vp09',
      head,
      tail,
      box('vpcC', [1, 0, 0, 0, profile, level, (depth << 4) | 2 | +full, p, l, m, 0, 0]),
      colr,
    );
  }
  const head = [...zero(6), ...u16(1), ...zero(8), ...u16(2, 16, 0, 0), ...u32(t.scale * 65536)];
  if (c.startsWith('mp4a')) {
    const asc = desc(5, [...(C || [0x11, 0x90])]);
    return box(
      'mp4a',
      head,
      box('esds', zero(4), desc(3, [0, 1, 0, ...desc(4, [0x40, 0x15, ...zero(11), ...asc]), ...desc(6, [2])])),
    );
  }
  // 編碼器給的是 OpusHead（低位在前），MP4 要高位在前。沒給就用標準的 312 個前導取樣
  const skip = C && C.length > 11 ? C[10] | (C[11] << 8) : 312;
  return box('Opus', head, box('dOps', [0, 2, ...u16(skip), ...u32(48000), 0, 0, 0]));
}
/** 連續相同的值併成 [次數, 值] */
const runs = (L: number[]) => {
  const out: [number, number][] = [];
  for (const v of L) {
    const e = out.at(-1);
    if (e && e[1] === v) e[0]++;
    else out.push([1, v]);
  }
  return out;
};
const MS = 1000,
  span = (t: Track) => t.samples.reduce((s, x) => s + x.dur, 0);

/** 照順序給回要寫進檔案的每一段 */
export function mp4(tracks: Track[]): Uint8Array[] {
  // 影像與聲音每半秒交錯放一段，邊下載邊播才不會卡
  const L = tracks.flatMap((t, k) => {
    const out: { k: number; at: number; s: Sample[] }[] = [];
    let at = 0;
    for (const s of t.samples) {
      const half = Math.floor((at / t.scale) * 2);
      if (out.at(-1)?.at !== half) out.push({ k, at: half, s: [] });
      out.at(-1)!.s.push(s);
      at += s.dur;
    }
    return out;
  });
  L.sort((a, b) => a.at - b.at || a.k - b.k);
  const ftyp = box('ftyp', chars('isom'), u32(512), chars('isomiso2mp41')),
    long = Math.max(...tracks.map(t => (span(t) / t.scale) * MS));
  const moov = (base: number) => {
    const where: number[][] = tracks.map(() => []);
    for (const c of L) {
      where[c.k].push(base);
      base += c.s.reduce((n, s) => n + s.data.length, 0);
    }
    return box(
      'moov',
      box('mvhd', zero(12), u32(MS, long, 0x10000), u16(256), zero(10), ONE, zero(24), u32(tracks.length + 1)),
      ...tracks.map((t, k) => {
        const S = t.samples,
          V = t.size,
          D = span(t),
          mine = L.filter(c => c.k === k),
          stsc: number[] = [];
        mine.forEach((c, i) => c.s.length !== mine[i - 1]?.s.length && stsc.push(...u32(i + 1, c.s.length, 1)));
        // 解碼順序和顯示順序不同時，補上每格差多少
        let at = 0;
        const shift = runs(S.map(s => s.at - (at += s.dur) + s.dur)),
          time = runs(S.map(s => s.dur)),
          keys = S.flatMap((s, i) => (s.key ? u32(i + 1) : [])),
          pairs = (R: [number, number][]) => [...u32(R.length), ...R.flatMap(r => u32(...r))];
        return box(
          'trak',
          box(
            'tkhd',
            [0, 0, 0, 3],
            zero(8),
            u32(k + 1, 0, (D / t.scale) * MS),
            zero(12),
            u16(V ? 0 : 256, 0),
            ONE,
            u32(...(V || [0, 0]).map(v => v * 65536)),
          ),
          box(
            'mdia',
            box('mdhd', zero(12), u32(t.scale, D), u16(0x55c4, 0)),
            box('hdlr', zero(8), chars(V ? 'vide' : 'soun'), zero(13)),
            box(
              'minf',
              V ? box('vmhd', [0, 0, 0, 1], zero(8)) : box('smhd', zero(8)),
              box('dinf', box('dref', zero(4), u32(1), box('url ', [0, 0, 0, 1]))),
              box(
                'stbl',
                box('stsd', zero(4), u32(1), entry(t)),
                box('stts', zero(4), pairs(time)),
                ...(shift.some(r => r[1]) ? [box('ctts', [1, 0, 0, 0], pairs(shift))] : []),
                ...(V ? [box('stss', zero(4), u32(keys.length / 4), keys)] : []),
                box('stsc', zero(4), u32(stsc.length / 12), stsc),
                box('stsz', zero(4), u32(0, S.length), u32(...S.map(s => s.data.length))),
                box('stco', zero(4), u32(where[k].length), u32(...where[k])),
              ),
            ),
          ),
        );
      }),
    );
  };
  const body = L.flatMap(c => c.s.map(s => s.data)),
    size = body.reduce((n, d) => n + d.length, 8),
    head = moov(0).length; // 位置的欄位寬度固定，所以大小不會變
  return [ftyp, moov(ftyp.length + head + 8), new Uint8Array([...u32(size), ...chars('mdat')]), ...body];
}
