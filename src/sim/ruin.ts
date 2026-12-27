/* ───────────── 核心崩解與重建 ─────────────
   只有時間、狀態與完整度的變化。流程：
   play → critical（警報，倒數）→ dead（炸開）→ reform（碎塊倒帶）→ play；沒炸掉時重建走 heal。 */
import { lerp, sstep } from './math';

export interface World {
  mode: string;
  integrity: number;
  alive: number;
  total: number;
  /** 慢動作 */
  slow: number;
}
export interface RuinPort {
  /** 引爆前快門先關上；引爆；過一會兒宣布結果；重建完成（full 是從碎塊拼回來的） */
  slam(): void;
  nova(): void;
  tell(): void;
  fresh(full: boolean): void;
  /** 動態效果關掉時沒有快門 */
  readonly calm: boolean;
}
/** 炸開的四種聲音，以及爆點在錄音的第幾秒：照這個提早放，爆點才會落在炸開的瞬間 */
export const TOLL = { collapse: 0.1, collapse_antimatter: 0.48, collapse_blackhole: 2.46, collapse_shatter: 0.04 };
export type Toll = keyof typeof TOLL;
/** 最後一擊用什麼武器、星球是哪一種地表 → 用哪一種。冰封與結晶星像玻璃一樣碎 */
export const toll = (arm: string, surface: number): Toll =>
  arm === 'antimatter' || arm === 'blackhole'
    ? `collapse_${arm}`
    : arm === 'lance' || arm === 'blade' || arm === 'rift' || surface === 2 || surface === 6
      ? 'collapse_shatter'
      : 'collapse';
export class Ruin {
  /** 這個階段過了幾秒、警報要響多久、碎塊飛了多久 */
  t = 0;
  dur = 1.8;
  gone = 0;
  /** 這個階段做到幾成 */
  x = 0;
  shut = false;
  told = false;
  private from = 0;
  private i0 = 0;
  private a0 = 0;
  constructor(
    readonly g: World,
    readonly port: RuinPort,
  ) {}
  /** 完整度歸零。rate：警報聲放多快 */
  collapse(rate: number) {
    this.g.mode = 'critical';
    this.t = this.x = 0;
    this.dur = 1.8 / rate;
    this.shut = false;
  }
  rebuild() {
    const g = this.g;
    this.t = this.x = 0;
    g.slow = 1;
    if (g.mode === 'dead') {
      g.mode = 'reform';
      this.from = Math.min(this.gone, 3.2);
      return;
    }
    g.mode = 'heal';
    this.i0 = g.integrity;
    this.a0 = g.alive;
  }
  /** 回到一顆早就炸掉的星球 */
  settle() {
    this.g.mode = 'dead';
    this.told = true;
    this.t = 9;
    this.gone = 60;
  }
  /** rd：真實時間；慢動作只影響 dt */
  step(dt: number, rd: number) {
    const { g, port } = this,
      t = (this.t += rd);
    if (g.mode === 'critical') {
      this.x = Math.min(1, t / this.dur);
      // 快門先關死再引爆：聲音的爆點落在門關上的瞬間，畫面留到開門時才看見
      if (!this.shut && !port.calm && t > this.dur - 0.1) {
        this.shut = true;
        port.slam();
      }
      if (t < this.dur + (port.calm ? 0 : 0.42)) return;
      g.mode = 'dead';
      this.t = this.gone = 0;
      this.shut = this.told = false;
      port.nova();
    } else if (g.mode === 'dead') {
      this.gone += dt;
      g.slow = lerp(0.28, 1, sstep(0.25, 2, t));
      if (t <= 1.9 || this.told) return;
      this.told = true;
      port.tell();
    } else if (g.mode === 'reform') {
      const x = (this.x = Math.min(1, t / 1.05));
      this.gone = this.from * Math.pow(1 - x, 2.4);
      if (x >= 1) this.done(true);
    } else if (g.mode === 'heal') {
      const x = (this.x = Math.min(1, t / 0.85));
      g.integrity = lerp(this.i0, 100, x);
      g.alive = lerp(this.a0, g.total, x);
      if (x >= 1) this.done(false);
    }
  }
  private done(full: boolean) {
    this.g.integrity = 100;
    this.g.alive = this.g.total;
    this.port.fresh(full);
    this.g.mode = 'play';
  }
}
/** 完整度剩多少 → 地表裂開幾成 */
export const cracked = (integrity: number) => sstep(82, 6, integrity);
