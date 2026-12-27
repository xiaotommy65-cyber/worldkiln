/* 存檔格式：預設值、版本升級、逐欄驗證。不碰瀏覽器，讀寫由 src/js/store.ts 負責。
   一律用字串 id 當鍵（星球、武器、成就、事件、恆星型態），所以資料的順序可以隨意排，id 不能改。
   - 加新的統計：在 STAT0 加一列就好，舊檔沒有的欄位會補預設值，不必升版本。
   - 改掉既有欄位的意思或形狀：SAVE_V 加一，在 STEPS 加一步。每一筆資料都帶著自己的版本號，讀到時才升級。 */
import type { Star } from './galaxy';
import { scarFits } from './pack';
import { BORES, FROST } from './crater';

export const SAVE_V = 2;
type Raw = Record<string, unknown>;
type Counts = Record<string, number>;
export const isObj = (o: unknown): o is Raw => typeof o === 'object' && o !== null && !Array.isArray(o);
const isBytes = (o: unknown): o is Uint8Array => Object.prototype.toString.call(o) === '[object Uint8Array]';
const copy = <T>(o: T): T => {
  if (isBytes(o)) return o;
  if (Array.isArray(o)) return o.map(copy) as T;
  return isObj(o) ? (Object.fromEntries(Object.entries(o).map(([k, x]) => [k, copy(x)])) as T) : o;
};

export const STAT0 = {
  time: 0,
  ev: {} as Counts, // 看過哪些事件：事件 id → 1
  shots: 0,
  kills: 0,
  dead: 0,
  warps: 0,
  ly: 0,
  far: 0,
  pierce: 0,
  iced: 0,
  reb: 0,
  solo: 0,
  best: 0,
  mech: 0,
  blade: 0,
  w: {} as Counts, // 武器 id → 次數
  broke: {} as Counts, // 毀滅的星球：星球 id → 顆數
  seen: {} as Counts, // 到過的星球：星球 id → 次數
  stars: {} as Counts, // 到過的恆星：型態代號（classId）→ 次數
  been: {} as Counts, // 到過的恆星系：恆星代號 → 1
  feats: {} as Counts, // 成就 id → 達成時刻
  th: {} as Record<string, string>, // 圖鑑縮圖：星球 id → 圖片
  guide: 0,
  guideMoon: 0, // 看過「打碎衛星」的提示
  guideFolk: 0, // 看過「撤離船」的提示
  fpv: 0,
  foes: 1,
  space: 1, // 立體音效
  radio: 1, // 截聽無線電
  cine: 1, // 自適應武器鏡頭
  orbits: 1, // 軌道弧線與鄰星標記
  hush: 1, // 沒操作時收起介面
  buzz: 1, // 手機震動
  poke: 0, // 手機：點畫面空白處也會開火
  gyro: 0, // 手機：陀螺儀微調瞄準
  inv: 0, // 手機拖曳方向：0 景物跟著手指、1 鏡頭跟著手指
  down: 0,
  chain: 0,
  belt: 0,
  moons: 0,
  giant: 0, // 毀滅過幾顆巨型星球
  fort: {} as Counts, // 攻破的駐軍星球：星球代號（恆星／第幾顆）→ 1
  forts: 0,
  clean: 0,
};
export type Stats = typeof STAT0;
export const newStats = (): Stats => copy(STAT0);
export interface Run {
  /** 從第一擊起過了幾秒 */
  t: number;
  /** 武器 id → 次數 */
  w: Counts;
  /** 毀滅的時刻 */
  at?: number;
}
export interface Meta {
  v: number;
  s: Stats;
  /** 宇宙時間 */
  t: number;
  /** 停在哪：母星系的 star 是 null，i 是第幾顆行星 */
  at: { star: Star | null; i: number };
  /** 手上的武器 id；舊存檔沒有 */
  gun?: string;
  /** 寫下的時刻，用來比兩份哪一份新；舊存檔沒有 */
  w?: number;
}
export interface PlanetSave {
  v: number;
  /** 星球 id */
  k: string;
  integrity: number;
  alive: number;
  dead: boolean;
  run: Run | null;
  /** 壓縮過的傷痕圖 */
  snap: Uint8Array | null;
  bores: { n: [number, number, number]; r: number; d: number }[];
  frost: { n: [number, number, number]; r: number; max: number }[];
  /** 打掉了哪幾顆衛星（位元） */
  moon: number;
  /** 發生過、不會再來一次的事件；舊存檔沒有 */
  ev?: string[];
  /** 打的時候這顆星多大；大小重新分配之前的存檔沒有 */
  R?: number;
  /** 存檔時刻 */
  t: number;
}

/* ── 版本升級 ── STEPS.meta[2] 把第 2 版的 meta 變成第 3 版，依此類推 */
type Step = (o: Raw) => Raw;
export interface Steps {
  meta: Record<number, Step>;
  planet: Record<number, Step>;
}
export const STEPS: Steps = { meta: {}, planet: {} };
export const versionOf = (o: unknown) => (isObj(o) && Number.isInteger(o.v) ? (o.v as number) : 0);
/** 一版一版升上來。太舊、太新或缺了中間某一步就回傳 null */
export function upgrade(o: unknown, steps: Record<number, Step>, to = SAVE_V): Raw | null {
  let v = versionOf(o);
  if (!v || v > to) return null;
  let r = o as Raw;
  for (; v < to; v++) {
    const f = steps[v];
    if (!f) return null;
    r = { ...f(copy(r)), v: v + 1 };
  }
  return r;
}

/* ── 驗證 ── 每個欄位各自檢查；不合格的換成預設值，並記在 bad。
   平常讀檔用修好的結果；匯入備份時 bad 必須是空的 */
const num = (x: unknown, a = 0, b = Number.MAX_VALUE): x is number => typeof x === 'number' && x >= a && x <= b;
const ID = /^[\w.:/-]{1,80}$/;
const okId = (k: unknown): k is string => typeof k === 'string' && ID.test(k) && k !== '__proto__';
// 縮圖會直接放進網頁，所以只收 PNG
const PNG = /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/;

export interface Read<T> {
  value: T | null;
  bad: string[];
}
function readMap<T>(o: unknown, name: string, fits: (x: unknown) => x is T, bad: string[]) {
  const r: Record<string, T> = {};
  if (!isObj(o)) {
    bad.push(name);
    return r;
  }
  for (const k of Object.keys(o)) {
    const x = o[k];
    if (okId(k) && fits(x)) r[k] = x;
    else bad.push(`${name}.${k.slice(0, 40)}`);
  }
  return r;
}
const count = (x: unknown): x is number => num(x);
const png = (x: unknown): x is string => typeof x === 'string' && PNG.test(x);

function readStats(o: unknown, bad: string[]): Stats {
  const r = newStats() as Raw;
  if (!isObj(o)) bad.push('s');
  else
    for (const k of Object.keys(STAT0)) {
      const x = o[k];
      if (x === undefined) continue; // 舊檔還沒有這一欄
      if (k === 'th') r[k] = readMap(x, k, png, bad);
      else if (isObj(r[k])) r[k] = readMap(x, k, count, bad);
      else if (num(x)) r[k] = x;
      else bad.push(k);
    }
  return r as Stats;
}
function readStar(o: unknown): Star | null | undefined {
  if (o === null) return null;
  if (!isObj(o) || !okId(o.id) || o.id === 'home' || !num(o.l, 0, 7) || !Number.isInteger(o.l)) return;
  const far = (x: unknown): x is number => num(x, -1e6, 1e6);
  if (!far(o.x) || !far(o.y) || !far(o.z) || !far(o.w) || !num(o.seed, -(2 ** 32), 2 ** 32)) return;
  return { id: o.id, l: o.l, x: o.x, y: o.y, z: o.z, w: o.w, seed: o.seed };
}
export function readMeta(raw: unknown, steps = STEPS.meta, to = SAVE_V): Read<Meta> {
  const o = upgrade(raw, steps, to),
    bad: string[] = [];
  if (!o) return { value: null, bad: ['v'] };
  const s = readStats(o.s, bad);
  let t = 0,
    at: Meta['at'] = { star: null, i: 1 };
  if (num(o.t)) t = o.t;
  else bad.push('t');
  const star = isObj(o.at) ? readStar(o.at.star) : undefined;
  if (star !== undefined && isObj(o.at) && num(o.at.i, 0, 31) && Number.isInteger(o.at.i)) at = { star, i: o.at.i };
  else bad.push('at');
  const gun = typeof o.gun === 'string' && /^\w{1,20}$/.test(o.gun) ? { gun: o.gun } : {};
  const w = num(o.w) ? { w: o.w } : {};
  return { value: { v: to, s, t, at, ...gun, ...w }, bad };
}
/** 主要那份和備用那份選一個。主要那份讀不懂、或備用的確定比較新，才用備用的 */
export function pickMeta(main: unknown, spare: unknown): unknown {
  if (!versionOf(spare)) return main;
  if (!versionOf(main)) return spare;
  const at = (o: unknown) => (isObj(o) && num(o.w) ? o.w : 0);
  return at(main) && at(spare) > at(main) ? spare : main;
}

const dir = (n: unknown): n is [number, number, number] =>
  Array.isArray(n) && n.length === 3 && n.every(x => num(x, -1.01, 1.01)) && Math.hypot(...n) > 0.5;
function readList<T>(o: unknown, max: number, name: string, one: (x: Raw) => T | null, bad: string[]) {
  const r: T[] = [];
  if (!Array.isArray(o)) {
    bad.push(name);
    return r;
  }
  for (const x of o) {
    const y = isObj(x) ? one(x) : null;
    if (y && r.length < max) r.push(y);
    else bad.push(name);
  }
  return r;
}
function readRun(o: unknown, bad: string[]): Run | null {
  if (o === null || o === undefined) return null;
  if (!isObj(o) || !num(o.t)) {
    bad.push('run');
    return null;
  }
  const r: Run = { t: o.t, w: readMap(o.w, 'run.w', count, bad) };
  if (num(o.at)) r.at = o.at;
  else if (o.at !== undefined) bad.push('run.at');
  return r;
}
/** 完整度、人口、型態壞掉就整筆不要（星球恢復原樣）；其他欄位壞掉只丟那一欄 */
export function readPlanet(raw: unknown, steps = STEPS.planet, to = SAVE_V): Read<PlanetSave> {
  const o = upgrade(raw, steps, to),
    bad: string[] = [];
  if (!o) return { value: null, bad: ['v'] };
  if (!okId(o.k)) bad.push('k');
  if (!num(o.integrity, 0, 100)) bad.push('integrity');
  if (!num(o.alive)) bad.push('alive');
  if (typeof o.dead !== 'boolean') bad.push('dead');
  if (bad.length) return { value: null, bad };
  const dead = o.dead as boolean;
  let snap: Uint8Array | null = null,
    moon = 0;
  if (isBytes(o.snap) && scarFits(o.snap)) snap = dead ? null : o.snap;
  else if (o.snap !== null && o.snap !== undefined) bad.push('snap');
  if (num(o.moon, 0, 0xffff) && Number.isInteger(o.moon)) moon = o.moon;
  else if (o.moon !== undefined) bad.push('moon');
  let ev: string[] = [];
  if (Array.isArray(o.ev) && o.ev.length <= 16 && o.ev.every(okId)) ev = o.ev;
  else if (o.ev !== undefined) bad.push('ev');
  const R = num(o.R, 0.05, 60) ? o.R : undefined;
  if (o.R !== undefined && !R) bad.push('R');
  const value: PlanetSave = {
    v: to,
    k: o.k as string,
    integrity: dead ? 0 : (o.integrity as number),
    alive: dead ? 0 : (o.alive as number),
    dead,
    run: readRun(o.run, bad),
    snap,
    bores: readList(
      o.bores,
      BORES,
      'bores',
      b => (dir(b.n) && num(b.r, 0, 4) && num(b.d, 0, 4) ? { n: b.n, r: b.r, d: b.d } : null),
      bad,
    ),
    frost: readList(
      o.frost,
      FROST,
      'frost',
      f => (dir(f.n) && num(f.r, 0, 4) && num(f.max, 0, 4) ? { n: f.n, r: f.r, max: f.max } : null),
      bad,
    ),
    moon,
    ...(ev.length && { ev }),
    ...(R && { R }),
    t: num(o.t) ? o.t : 0,
  };
  return { value, bad };
}

/* ── 備份檔 ── 一份 JSON：傷痕圖是 base64，其餘和存檔一樣 */
export const BACKUP = 'worldkiln.backup';
export interface Backup {
  meta: Meta;
  planets: [key: string, record: PlanetSave][];
}
export type Opened = { ok: true; data: Backup } | { ok: false; why: string };
/** 整份檢查，有一處不對就整份不收。bytes 把 base64 變回位元組，不合法時丟出例外或回傳 null */
export function openBackup(text: string, bytes: (s: string) => Uint8Array | null, steps = STEPS, to = SAVE_V): Opened {
  const no = (why: string): Opened => ({ ok: false, why });
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    return no('這不是完整的備份檔，可能沒有下載完');
  }
  if (!isObj(o) || o.kind !== BACKUP) return no('這不是星窯的備份檔');
  if (versionOf(o) > to) return no('這份備份來自較新的版本，請先重新整理更新遊戲');
  const meta = readMeta(o.meta, steps.meta, to);
  if (!meta.value || meta.bad.length || !isObj(o.planets)) return no('備份檔的內容有損壞');
  const planets: Backup['planets'] = [];
  for (const key of Object.keys(o.planets)) {
    let r = o.planets[key];
    if (isObj(r) && typeof r.snap === 'string')
      try {
        r = { ...r, snap: bytes(r.snap) ?? 0 };
      } catch {
        return no('備份檔的內容有損壞');
      }
    const p = readPlanet(r, steps.planet, to);
    if (!okId(key) || !p.value || p.bad.length) return no('備份檔的內容有損壞');
    planets.push([key, p.value]);
  }
  return { ok: true, data: { meta: meta.value, planets } };
}
