/* ───────────── 毀滅重播的導演 ─────────────
   三幕：最後一擊（strike）→ 崩解前（brink）→ 炸開（blast）。只管時間、慢動作與鏡頭怎麼走，不碰畫面。
   鏡頭表在 src/data/shots.ts 的 FILM。 */
import { FILM, type FilmPose } from '../data/shots';
import { clamp, lerp, sstep } from './math';

export type Act = 'strike' | 'brink' | 'blast';
const ORDER: Act[] = ['strike', 'brink', 'blast'];
export class Director {
  /** 影片第幾秒、這一幕第幾秒、炸開後故事走了幾秒 */
  t = 0;
  p = 0;
  gone = 0;
  act: Act;
  private hitAt = -1;
  private since = 0; // 這個鏡頭開始幾秒了
  private n = -1;
  constructor(strike: boolean) {
    this.act = strike ? 'strike' : 'brink';
    this.cut();
  }
  /** 最後一擊打中了 */
  hit() {
    if (this.hitAt < 0) this.hitAt = this.p;
  }
  /** 崩解前做到幾成 */
  get x() {
    return this.act === 'brink' ? clamp(this.p / FILM.brink, 0, 1) : 0;
  }
  get done() {
    return this.act === 'blast' && this.p >= FILM.blast.time;
  }
  /** 整部大約幾秒，給進度條用 */
  get length() {
    return this.t + Math.max(0, FILM.blast.time - (this.act === 'blast' ? this.p : -FILM.brink));
  }
  /** 走一步，回傳故事裡過了多久（慢動作時比較短） */
  step(rd: number) {
    this.t += rd;
    this.p += rd;
    this.since += rd;
    const S = FILM.strike,
      B = FILM.blast;
    if (this.act === 'strike' && (this.p > S.max || (this.hitAt >= 0 && this.p > this.hitAt + S.after)))
      this.go('brink');
    else if (this.act === 'brink' && this.p >= FILM.brink) this.go('blast');
    this.cut();
    if (this.act !== 'blast') return rd;
    // 閃光那一下照常，隨即放慢，看夠了再放開
    const v = lerp(lerp(1, B.slow, sstep(0, B.flash, this.p)), 1, sstep(B.hold, B.hold + B.ramp, this.p)),
      dt = rd * v;
    this.gone += dt;
    return dt;
  }
  private go(a: Act) {
    this.act = a;
    this.p = 0;
  }
  /** 換到現在該用的鏡頭 */
  private cut() {
    const now = ORDER.indexOf(this.act);
    let n = 0;
    FILM.shots.forEach((s, i) => {
      const k = ORDER.indexOf(s.act);
      if (k < now || (k === now && this.p >= s.from)) n = i;
    });
    if (n === this.n) return;
    this.n = n;
    this.since = 0;
  }
  /** 現在的鏡頭：從哪裡看、位置、看向命中點的比例、焦段。tall：畫面是直的 */
  view(tall = false): FilmPose & { anchor: string } {
    const s = FILM.shots[this.n],
      { anchor, len } = s,
      [a, b] = (tall && s.tall) || [s.a, s.b],
      x = clamp(this.since / len, 0, 1),
      u = 1 - Math.pow(1 - x, 1.7);
    return {
      anchor,
      p: a.p.map((v, i) => lerp(v, b.p[i], u)) as FilmPose['p'],
      at: a.at && b.at && [lerp(a.at[0], b.at[0], u), lerp(a.at[1], b.at[1], u)],
      hit: lerp(a.hit, b.hit, u),
      mm: lerp(a.mm, b.mm, u),
    };
  }
}
