/* 事件引擎：什麼時候發生、排好哪幾步。內容在 src/data/events.ts，怎麼演由外面的 act() 決定，這裡完全不碰畫面。 */
import { type P3, lerp, mix32, prng, rdir } from './math';
import { type Planet, typeOf } from './galaxy';

export interface Step {
  /** 做哪個動作，名字要在動作表裡 */
  do: string;
  /** 事件開始後幾秒 */
  at?: number;
  /** 重複幾次、每次隔幾秒 */
  n?: number;
  gap?: number;
  /** 地點：hit 剛被打中的地方（預設）、any 星球上隨機一處 */
  on?: 'hit' | 'any';
  /** 給動作的參數。寫成 { from, to } 時，會隨重複次數從 from 變到 to */
  with?: Record<string, unknown>;
}
export interface EventDef {
  /** 不能重複，「看過了」的紀錄靠它 */
  id: string;
  /** damage 受創累積到 need（完整度百分點，預設 8）、arrive 抵達星球、stay 停留 need 秒 */
  when: 'damage' | 'arrive' | 'stay';
  need?: number;
  /** 觸發後幾秒內不再觸發 */
  cool?: number;
  /** 只發生在這些型態（星球的 id）；不寫就是全部 */
  planets?: string[];
  /** 這顆星球有沒有這個事件的機率，由種子決定，同一顆每次都一樣。預設 1 */
  chance?: number;
  /** 每次抵達只發生一次 */
  once?: boolean;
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
}
export interface EventPort {
  /** 剛被打中的地方 */
  hit(): P3;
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
  reset(p: Planet | null) {
    this.p = p;
    this.q.length = 0;
    this.live = p ? this.of(p).map(e => ({ e, sum: 0, cd: 0, t: 0, done: false })) : [];
  }
  feel(lost: number) {
    if (!this.own) for (const l of this.live) if (l.e.when === 'damage') l.sum += lost;
  }
  at(t: number, f: () => void) {
    this.q.push({ t, f });
  }
  private fire(l: Live) {
    const { e } = l;
    l.done = !!e.once || e.when === 'arrive';
    this.count++;
    this.port.begin(e);
    for (const s of e.steps) {
      const n = s.n || 1;
      for (let i = 0; i < n; i++) {
        const go = () =>
            this.port.act(s.do, s.on === 'any' ? rdir() : { ...this.port.hit() }, mix(s.with, n > 1 ? i / (n - 1) : 0)),
          t = (s.at || 0) + i * (s.gap || 0);
        t > 0 ? this.at(t, go) : go();
      }
    }
  }
  /** playing 每次重新問：事件可能把星球打爆 */
  update(dt: number, p: Planet | null, playing: () => boolean) {
    if (p !== this.p || !p || !playing()) {
      if (this.p !== p || this.q.length || this.sum) this.reset(p);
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
      if (e.when === 'arrive' || (l.cd <= 0 && (e.when === 'damage' ? l.sum : l.t) >= need)) {
        l.sum = l.t = 0;
        l.cd = e.cool ?? (e.when === 'damage' ? 3.5 : 30);
        this.fire(l);
      }
    }
  }
}
