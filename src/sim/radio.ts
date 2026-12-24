/* 截聽無線電的規則：同一時間只有一句，說完要安靜一陣子；更要緊的事可以插話。台詞在 src/data/radio.ts。 */
export interface Call {
  /** 誰在說話 */
  who: string;
  /** 有多要緊（1–5）。比正在說的更要緊才能插話 */
  rank: number;
  say: string[];
}
export interface Line {
  id: string;
  who: string;
  text: string;
}
export class Radio {
  /** 一句留在畫面上幾秒、兩句之間至少隔幾秒、同一種時機幾秒內不重複 */
  static readonly SHOW = 3;
  static readonly REST = 4;
  static readonly AGAIN = 25;
  private t = 0;
  private from = -99; // 上一句什麼時候開始
  private rank = 0;
  private heard = new Map<string, { t: number; n: number }>();
  constructor(
    private calls: Record<string, Call>,
    private pick: () => number = Math.random,
  ) {}
  step(dt: number) {
    this.t += dt;
  }
  /** 有事發生。該說話就回傳那一句，不然回傳 null。沒說成的不會補說，過時的消息沒有意義 */
  hear(id: string): Line | null {
    const c = this.calls[id],
      h = this.heard.get(id),
      ago = this.t - this.from;
    if (!c || (h && this.t - h.t < Radio.AGAIN)) return null;
    if (ago < Radio.SHOW + Radio.REST && (c.rank <= this.rank || ago < 1)) return null;
    // 從隨機一句開始輪，聽過的不會馬上重複
    const n = h ? h.n + 1 : Math.floor(this.pick() * c.say.length);
    this.heard.set(id, { t: this.t, n });
    this.from = this.t;
    this.rank = c.rank;
    return { id, who: c.who, text: c.say[n % c.say.length] };
  }
}
