/* 事件引擎：什麼時候發生、排好哪幾步。內容在 src/data/events.ts，怎麼演由外面的 act() 決定，這裡完全不碰畫面。 */
import { type P3, TAU, clamp, lerp, mix32, prng, rdir } from './math';
import { HOT, type Hit } from './damage';
import { type Planet, typeOf } from './galaxy';
import type { RGB } from './planet-type';

export interface Step {
  /** 做哪個動作，名字要在動作表裡 */
  do: string;
  /** 事件開始後幾秒 */
  at?: number;
  /** 重複幾次、每次隔幾秒 */
  n?: number;
  gap?: number;
  /** 地點：hit 剛被打中的地方（預設；有要害的事件是要害）、any 星球上隨機一處 */
  on?: 'hit' | 'any';
  /** 給動作的參數。寫成 { from, to } 時，會隨重複次數從 from 變到 to。動作另外會收到 nth：這是第幾次發生（從 0 起） */
  with?: Record<string, unknown>;
}
export interface EventDef {
  /** 不能重複，「看過了」的紀錄靠它 */
  id: string;
  /** damage 受創累積到 need（完整度百分點，預設 8）、low 完整度剩不到 need（這一趟一次，沒演完就離開的，回來會再來）、arrive 抵達星球、stay 停留 need 秒 */
  when: 'damage' | 'low' | 'arrive' | 'stay';
  need?: number;
  /** 觸發後幾秒內不再觸發 */
  cool?: number;
  /** 只發生在這些型態（星球的 id）；不寫就是全部 */
  planets?: string[];
  /** 這顆星球有沒有這個事件的機率，由種子決定，同一顆每次都一樣。預設 1 */
  chance?: number;
  /** 一顆星球只發生一次；離開再回來也不會再發生，重建才會重來 */
  once?: boolean;
  /** 只有打在這一帶才算：離 axis 多遠（弧度）。axis 是地表座標；不寫就是這顆星球的要害，位置由種子決定 */
  zone?: { axis?: [number, number, number]; min?: number; max?: number };
  /** 只有落在還燒紅著的地面才算 */
  hot?: boolean;
  /** 要害看得見的記號：smoke 冒煙、spark 電弧。抵達時說 hint */
  sign?: 'smoke' | 'spark' | 'steam';
  hint?: string;
  /** 發生之後星球變成什麼樣（離開再回來仍然如此）：空氣濃度、空氣顏色、雲量，花幾秒變過去 */
  leaves?: { air?: number; atm?: RGB; cloud?: number; over: number };
  /** 第一次遇到時的提示 */
  tip?: string;
  steps: Step[];
}
interface Live {
  e: EventDef;
  sum: number;
  cd: number;
  t: number;
  done: boolean;
  /** 發生過幾次 */
  n: number;
  /** 要害在哪；沒有要害的事件是 null */
  at: P3 | null;
}
export interface EventPort {
  /** 剛被打中的地方 */
  hit(): P3;
  /** 完整度還剩多少 */
  left(): number;
  /** 要害能不能在這裡（例如要在陸地上）；都不行就用第一個 */
  fits?(e: EventDef, n: P3): boolean;
  act(name: string, n: P3, args: Record<string, unknown>): void;
  /** 事件開始；外面用來記「看過了」與顯示提示 */
  begin(e: EventDef): void;
}
const code = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const mix = (w: Record<string, unknown> = {}, k: number) =>
  Object.fromEntries(
    Object.entries(w).map(([n, v]) => {
      const r = v as { from?: number; to?: number } | null;
      return [n, typeof r?.from === 'number' && typeof r.to === 'number' ? lerp(r.from, r.to, k) : v];
    }),
  );

const far = (a: P3, b: P3) => Math.acos(clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1));

export class EventEngine {
  /** 目前的星球；沒有就什麼都不發生 */
  p: Planet | null = null;
  /** 正在結算事件自己造成的傷害，不再累積，才不會無限連鎖 */
  own = false;
  count = 0;
  q: { t: number; f: () => void }[] = [];
  /** 這顆星球的事件：sum 還沒觸發的受創量、cd 冷卻、t 停留多久 */
  private live: Live[] = [];

  constructor(
    private defs: EventDef[],
    private port: EventPort,
  ) {}
  get sum() {
    return this.live.reduce((n, l) => Math.max(n, l.sum), 0);
  }
  get cd() {
    return this.live.reduce((n, l) => Math.max(n, l.cd), 0);
  }
  set cd(v: number) {
    for (const l of this.live) l.cd = v;
  }
  /** 這顆星球有哪些事件 */
  of(p: Planet) {
    const id = typeOf(p).id,
      y = mix32(p.star.seed, Math.round(p.a), 71, 13, 5);
    return this.defs.filter(
      e => (!e.planets || e.planets.includes(id)) && (e.chance ?? 1) > prng(mix32(y, code(e.id), 1, 2, 3))(),
    );
  }
  /** 要害的位置：種子給十六個候選，都在中低緯度，挑第一個合適的 */
  private site(p: Planet, e: EventDef): P3 | null {
    if (!e.zone || e.zone.axis) return null;
    const r = prng(mix32(p.star.seed, Math.round(p.a), code(e.id), 29, 7)),
      L = Array.from({ length: 16 }, () => {
        const y = r() * 1.1 - 0.55,
          a = r() * TAU,
          s = Math.sqrt(1 - y * y);
        return { x: s * Math.cos(a), y, z: s * Math.sin(a) };
      });
    return L.find(n => !this.port.fits || this.port.fits(e, n)) || L[0];
  }
  /** 還沒引爆的要害，畫面拿來做記號 */
  get spots() {
    return this.live.flatMap(l => (l.at && !l.done ? [{ e: l.e, at: l.at }] : []));
  }
  /** 這顆星球發生過、留下痕跡的事件 */
  get marks() {
    return this.live.flatMap(l => (l.done && l.e.leaves ? [l.e] : []));
  }
  private counts(l: Live, r?: Hit) {
    const z = l.e.zone;
    if (l.e.hot && !((r?.warm ?? 0) > HOT)) return false;
    if (!z) return true;
    const [x, y, k] = z.axis || [0, 0, 0],
      d = far(l.at || { x, y, z: k }, this.port.hit());
    return d >= (z.min ?? 0) && d <= (z.max ?? 9);
  }
  reset(p: Planet | null) {
    this.p = p;
    this.q.length = 0;
    this.live = p
      ? this.of(p).map(e => ({
          e,
          sum: 0,
          cd: 0,
          t: 0,
          n: 0,
          done: !!e.once && !!p.st.ev?.includes(e.id),
          at: this.site(p, e),
        }))
      : [];
  }
  feel(lost: number, r?: Hit) {
    if (!this.own) for (const l of this.live) if (l.e.when === 'damage' && this.counts(l, r)) l.sum += lost;
  }
  at(t: number, f: () => void) {
    this.q.push({ t, f });
  }
  private fire(l: Live) {
    const { e } = l,
      nth = l.n++;
    l.done = !!e.once || e.when === 'arrive' || e.when === 'low';
    if (e.once && this.p) (this.p.st.ev ||= []).push(e.id);
    this.count++;
    this.port.begin(e);
    for (const s of e.steps) {
      const n = s.n || 1;
      for (let i = 0; i < n; i++) {
        const go = () =>
            this.port.act(s.do, s.on === 'any' ? rdir() : { ...(l.at || this.port.hit()) }, {
              ...mix(s.with, n > 1 ? i / (n - 1) : 0),
              nth,
            }),
          t = (s.at || 0) + i * (s.gap || 0);
        t > 0 ? this.at(t, go) : go();
      }
    }
  }
  /** playing 每次重新問：事件可能把星球打爆 */
  update(dt: number, p: Planet | null, playing: () => boolean) {
    if (p !== this.p || !p || !playing()) {
      // 沒在打（崩解、重建中）就整個放掉，回來時重新認識這顆星球：重建過的，要害與只發生一次的事件都會重來
      const q = p && playing() ? p : null;
      if (this.p !== q || this.q.length) this.reset(q);
      return;
    }
    // 先取出到期的再執行：事件可能把星球打爆或再排新的進來
    const due = this.q.filter(o => (o.t -= dt) <= 0);
    if (due.length) {
      this.q = this.q.filter(o => o.t > 0);
      for (const o of due) if (playing()) o.f();
    }
    for (const l of this.live) {
      if (l.done || !playing()) continue;
      l.cd -= dt;
      l.t += dt;
      const e = l.e,
        need = e.need ?? 8;
      if (
        e.when === 'low'
          ? this.port.left() <= need
          : e.when === 'arrive' || (l.cd <= 0 && (e.when === 'damage' ? l.sum : l.t) >= need)
      ) {
        l.sum = l.t = 0;
        l.cd = e.cool ?? (e.when === 'damage' ? 3.5 : 30);
        this.fire(l);
      }
    }
  }
}
