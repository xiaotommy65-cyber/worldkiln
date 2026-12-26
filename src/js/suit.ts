/* ───────────── 頭盔裡的按鍵與選單 ─────────────
   戴著機甲頭盔時，整套介面換成頭盔自己的零件：滾花鈦圈、黑陶瓷鍵帽、骨白與火控橘。
   位置、大小、點擊範圍完全不變，只換材質：和 kit.ts、forge.ts 同名的材質變數在這裡另畫一份，掛在 body.suit 底下，
   打光用的是同一支 forge.paint。顏色有固定意思：橘＝主要行動，骨白＝目前選取，黑陶瓷＝其他。
   變成機甲時先在背景畫好。文字與動畫在 ui.css 的 body.suit。 */
import { $, PI, TAU } from './core';
import { hex, paint } from './forge';
import { kit } from './kit';
import { foes } from './foes';
import { guide } from './guide';
import { input } from './input';
import { charger } from './weapons';
import { game } from './state';
import { univ } from './universe';
import { hud } from './hud';
import { helm } from './helm';
import { ship } from './ship';

type Ctx = CanvasRenderingContext2D;
/* 材料：香檳色的鈦、黑陶瓷、骨白與火控橘。藍只留給真的在發光的東西（護盾、蓄力） */
const TITAN = hex('#b9ad9a'),
  CERAMIC = hex('#1b1e21'),
  BONE = hex('#ebe5d8'),
  FIRE = hex('#ff4f14'),
  LAMP = hex('#1f7fd6'), // 縫裡的光：湛藍
  ETCH = 'rgba(236,228,212,.72)'; // 刻在零件上的線

const arc = (x: number, y: number, r: number, a = 0, b = TAU) => {
  const p = new Path2D();
  p.arc(x, y, r, a, b);
  return p;
};
/** 一圈刻度 */
function ticks(x: number, y: number, r0: number, r1: number, n: number, skip = (_: number) => false) {
  const p = new Path2D();
  for (let i = 0; i < n; i++) {
    if (skip(i)) continue;
    const a = (i / n) * TAU;
    p.moveTo(x + Math.sin(a) * r0, y - Math.cos(a) * r0);
    p.lineTo(x + Math.sin(a) * r1, y - Math.cos(a) * r1);
  }
  return p;
}
/** 刻線：下緣一道暗、上緣一道亮，看起來是銑進去的 */
function etch(c: Ctx, p: Path2D, w: number, col = ETCH) {
  c.save();
  c.lineWidth = w;
  c.translate(0, 0.7);
  c.strokeStyle = 'rgba(0,0,0,.75)';
  c.stroke(p);
  c.translate(0, -0.7);
  c.strokeStyle = col;
  c.stroke(p);
  c.restore();
}
/** 長條鍵：鈦框、切角、裡面嵌一片陶瓷（或骨白、火控橘） */
const plate = (w: number, h: number, c: typeof BONE, cut: number, gloss: number) => () =>
  paint({ w, h, r: 3, ring: 1.7, metal: TITAN, cut, lit: c === CERAMIC ? LAMP : undefined, cap: { c, dish: 0.05, gloss, in: 3.1 } }, 2); // prettier-ignore
const disc = (w: number, ring: number, more: Partial<Parameters<typeof paint>[0]> = {}) =>
  paint({ w, h: w, ring, metal: TITAN, ...more });
/** 名稱: 畫法。尺寸與 kit.ts、forge.ts 的同名材質一致，九宮格切法才對得上；這裡沒列的（凹槽、推桿、滑軌、燈）沿用原本的 */
const FACES: Record<string, () => HTMLCanvasElement> = {
  '--kd': plate(340, 56, CERAMIC, 14, 0.3),
  '--kw': plate(340, 56, BONE, 14, 0.1),
  '--kf': plate(340, 56, FIRE, 14, 0.36),
  '--kg': plate(120, 44, CERAMIC, 11, 0.3),
  '--kq': plate(120, 44, BONE, 11, 0.1),
  '--gd': plate(60, 44, CERAMIC, 7, 0.3),
  '--gb': plate(60, 44, BONE, 7, 0.1),
  '--go': plate(60, 44, FIRE, 7, 0.36),
  // 圓鍵：滾花鈦圈是座，陶瓷鍵帽陷在裡面，中間一道細縫透光
  '--gs': () => disc(58, 3.6, { knurl: 72, lit: LAMP, cap: { c: hex('#0b0d0f'), dish: 0.1, gloss: 0.1, in: 5.4 } }),
  '--gS': () => disc(94, 6, { knurl: 96, lit: hex('#d8451a'), cap: { c: hex('#0b0d0f'), dish: 0.1, gloss: 0.1, in: 8 } }), // prettier-ignore
  '--gk': () => disc(50, 0, { cap: { c: CERAMIC, dish: 0.4, gloss: 0.42, in: 2 } }),
  '--gf': () => disc(82, 0, { cap: { c: FIRE, dish: 0.34, gloss: 0.5, in: 3 } }),
  '--gw': () => disc(56, 1.8, { cap: { c: hex('#4c5254'), dish: 0.55, gloss: 0.2, in: 2.6 } }),
  '--gW': () => disc(64, 3.6, { knurl: 80, cap: { c: BONE, dish: 0.36, gloss: 0.12, in: 4.8 } }),
  '--gj': () => {
    const cv = disc(124, 5.4, { knurl: 128, lit: LAMP, cap: { c: hex('#101315'), dish: -0.5, gloss: 0.16, in: 7.4 } }),
      c = cv.getContext('2d')!,
      m = 62;
    c.scale(cv.width / 124, cv.width / 124);
    etch(
      c,
      ticks(m, m, m - 14, m - 10.5, 72, i => i % 18 < 3 || i % 18 > 15),
      0.9,
      'rgba(236,228,212,.4)',
    );
    c.lineJoin = 'round';
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2,
        s = Math.sin(a),
        o = Math.cos(a),
        at = (x: number, y: number) => [m + x * o - y * s, m + x * s + y * o] as const,
        p = new Path2D();
      p.moveTo(...at(-5.5, -(m - 17)));
      p.lineTo(...at(0, -(m - 11.5)));
      p.lineTo(...at(5.5, -(m - 17)));
      etch(c, p, 2);
    }
    return cv;
  },
  '--gn': () => {
    const cv = disc(70, 3, { cap: { c: hex('#24282b'), dish: 0.6, gloss: 0.4, in: 3.6 } }),
      c = cv.getContext('2d')!;
    c.scale(cv.width / 70, cv.width / 70);
    // 桿頭車出來的同心溝，拇指才不會滑
    for (const r of [9, 12.5, 16]) etch(c, arc(35, 35, r), 0.9, 'rgba(236,228,212,.26)');
    return cv;
  },
};
/** 收起時只剩選單鍵；碰到這裡面的任何一個都算還在用 */
const DRAWER = '#time,#worlds,#nb,#nav,#pFar',
  STAY = 6; // 展開後幾秒沒碰就收
export const suit = {
  on: false,
  want: false,
  pics: [] as HTMLImageElement[], // 留著不放，換上時才不會閃
  made: null as Promise<void> | null,
  make() {
    return (this.made ||= (async () => {
      const L: string[] = [];
      for (const k in FACES) {
        // 一次畫一張、中間讓一下，才不會在面罩闔上時卡住
        await new Promise(r => setTimeout(r));
        const cv = FACES[k](),
          b = await new Promise<Blob | null>(r => cv.toBlob(r)),
          i = new Image();
        i.src = b ? URL.createObjectURL(b) : cv.toDataURL();
        this.pics.push(i);
        await i.decode().catch(() => {});
        L.push(`${k}:url(${i.src})`);
      }
      const s = document.createElement('style');
      s.textContent = `body.suit{${L.join(';')}}`;
      document.head.append(s);
    })());
  },
  /** 每幀都可以叫；只有換形態時才動到網頁 */
  wear(v: boolean) {
    if (v === this.want) return;
    this.want = v;
    if (v) this.make().then(() => this.put());
    else this.put();
  },
  // ── 平常把用不到的都收起來 ──
  // calm：時間、行星列、導航、變形、視角、飛往都收著，只留選單鍵，點一下展開、再點才是選單
  // pick：武器轉輪醒著；foe：附近有敵人，鎖定鍵才出現；hurt：星球剛受傷，完整度與人口亮出來
  calm: false,
  out: 0,
  pick: 0,
  hurt: 0,
  gun: -1,
  was: 100,
  mem: {} as Record<string, boolean>,
  told: false,
  shot: false,
  near: false,
  /** 第一次收起來時說一聲，之後不再說 */
  tell() {
    this.told = true;
    try {
      if (localStorage.getItem('worldkiln.calm')) return;
      localStorage.setItem('worldkiln.calm', '1');
    } catch {}
    hud.tip!('按上方的選單鍵展開其他按鍵，再按一次是選單', true);
  },
  init() {
    addEventListener(
      'pointerdown',
      e => {
        const t = e.target as Element;
        if (!this.on || !t.closest) return;
        if (t.closest('#arms,#rail')) this.pick = 2.6;
        if (this.out > 0 && t.closest(DRAWER)) this.out = STAY;
      },
      true,
    );
  },
  /** 選單鍵：收著就先展開，回傳 true 表示這一下已經用掉 */
  knock() {
    if (!this.on || !this.calm) return false;
    this.out = STAY;
    this.flag('calm', (this.calm = false));
    return true;
  },
  flag(k: string, v: boolean) {
    if (this.mem[k] !== v) document.body.classList.toggle(k, (this.mem[k] = v));
  },
  tick(rd: number) {
    if (ship.mech) this.make();
    const f = univ.focus,
      I = f ? game.integrity : 100;
    if (I < this.was - 0.01) this.hurt = 3;
    else this.hurt = Math.max(0, this.hurt - rd);
    this.was = I;
    if (!this.on) return;
    // 開火或蓄力的那一刻就收，不擋畫面；按著時自己再展開的不算
    const busy = input.down || charger().on;
    if (busy && !this.shot) {
      this.out = Math.min(this.out, 0.2);
      this.pick = Math.min(this.pick, 0.3);
    }
    this.shot = busy;
    this.out = Math.max(0, this.out - rd);
    if (game.weapon !== this.gun) {
      if (this.gun >= 0) this.pick = 2;
      this.gun = game.weapon;
    }
    this.pick = Math.max(0, this.pick - rd);
    // 飛離星球：導航先亮三秒讓人挑下一站，之後照樣收起來，駕駛時畫面才乾淨
    if (!f && this.near) this.out = Math.max(this.out, 3);
    this.near = !!f;
    // 星球毀了要選下一站，一直開著；教學自己管哪些鍵出現，最後那句不必
    this.calm = !(this.out > 0 || game.mode === 'dead' || (guide.i >= 0 && guide.steps[guide.i].id !== 'end'));
    this.flag('calm', this.calm);
    if (this.calm && !this.told && !busy && helm.t > 4) this.tell();
    this.flag('pick', this.pick > 0 || !this.calm);
    this.flag('foe', !!(foes.busy || foes.lock));
    this.flag('hurt', this.hurt > 0);
    this.flag('whole', I > 99.9);
    $('#bMenu').setAttribute('aria-expanded', String(!this.calm));
  },
  put() {
    if (this.on === this.want) return;
    document.body.classList.toggle('suit', (this.on = this.want));
    // 剛戴上先讓人看到鍵都在，再收：按完「視角」馬上消失會找不到
    if (this.on) this.out = Math.max(this.out, 2.5);
  },
  /** 選單與星圖的底：同一面艙壁，換成頭盔的深色陶瓷，窗框鑲一圈鈦、刻上刻度。參數與回傳值和 kit.wall 相同 */
  wall(cv: HTMLCanvasElement, o: any) {
    const r = kit.wall(cv, o),
      { w, h } = o;
    if (!r.outerR && !o.horizon) return r;
    const c = cv.getContext('2d')!,
      dp = cv.width / w;
    c.save();
    c.setTransform(dp, 0, 0, dp, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    const g = c.createLinearGradient(0, 0, w * 0.4, h);
    g.addColorStop(0, 'rgba(16,15,14,.5)');
    g.addColorStop(1, 'rgba(8,8,9,.68)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    if (r.outerR) {
      const { wx, wy } = o,
        R = r.outerR,
        t = c.createLinearGradient(wx - R, wy - R, wx + R, wy + R);
      for (const [k, q] of [
        [0, '#efe4d0'],
        [0.3, '#8c8272'],
        [0.55, '#4b453d'],
        [0.8, '#a89c88'],
        [1, '#d9cdb8'],
      ] as const)
        t.addColorStop(k, q);
      c.lineWidth = 3;
      c.strokeStyle = t;
      c.stroke(arc(wx, wy, R + 2));
      etch(
        c,
        ticks(wx, wy, R + 8, R + 13, 120, i => i % 10 === 0),
        0.8,
        'rgba(236,228,212,.3)',
      );
      etch(c, ticks(wx, wy, R + 7, R + 16, 12), 1.4, 'rgba(236,228,212,.6)');
    }
    c.restore();
    return r;
  },
};
