/* ───────────── 自適應武器鏡頭：每把武器出手時，鏡頭站在哪裡、看哪裡、對焦在哪 ─────────────
   數字都是「和平常的鏡頭差多少」，全部寫 0 與 1 就等於沒有運鏡，所以新武器只要在 CINE 加一筆：
   - 'fire' 是出手後的機位，維持 T 秒；'hold' 是按著不放時的機位。
   - 有好幾個階段的武器（長槍）自己呼叫 shot.to('階段')，階段名稱隨意取。
   沒寫 free 的機位是「邊瞄準邊拍」：不管鏡頭移到哪，準心指著的東西永遠留在準心上，機體也不會跑出畫面，所以打得準不準不受影響。
   free 是「純演出」：只能用在已經出手、玩家不必瞄準的時候。戰鬥中 free 會自動收斂成邊瞄準邊拍。 */
export interface Frame {
  /** 繞機體往右幾度、往上幾度（負的是從低處往上拍） */
  az?: number;
  el?: number;
  /** 離機體多遠：1 是平常，小於 1 是推近 */
  d?: number;
  /** 視角：大於 1 更廣、小於 1 更長焦 */
  fov?: number;
  /** 畫面往左傾幾度 */
  roll?: number;
  /** 0–1：純演出的程度。look 是看向機體（0）還是目標（1），只有 free 用得到 */
  free?: number;
  look?: number;
  /** 景深：blur 有多模糊（0–1），focus 對焦在機體（0）還是遠方（1） */
  blur?: number;
  focus?: number;
  /** 直向手機的左右很窄，這幾項可以另外給；純演出沒給的話會自動少繞一點、退遠一點。
      橫向時機體在畫面右側，往右繞的演出要到 45 度以上，不然機體會擋住命中的地方 */
  tall?: Pick<Frame, 'az' | 'el' | 'd' | 'look' | 'roll' | 'fov'>;
  /** 鏡頭跟過去多快（彈簧頻率，越大越快） */
  f?: number;
  /** 幾秒後自己回去；沒寫就等下一個階段 */
  T?: number;
  /** 進入這個機位時的慢動作：[剩幾成速度, 幾秒（真實時間）]，戰鬥中不放慢 */
  slow?: [number, number];
  /** T 秒到了接哪一個機位；沒寫就回到平常 */
  next?: string;
}
/** 重武器的兩段：貼近機體、焦點在機體 → 往後讓、焦點拉到星球 */
const big = (o: Frame): Frame => ({ free: 1, blur: 0.85, focus: 0, f: 2.3, next: 'fly', ...o }),
  fly = (o: Frame): Frame => ({ free: 1, blur: 0.4, focus: 1, f: 1.2, ...o });
export const CINE: Record<string, Record<string, Frame>> = {
  // 持續開火：貼到槍口旁邊，準心不動
  laser: { hold: { az: 10, el: -5, d: 0.84, roll: 1.5, fov: 0.97, f: 0.7 } },
  gatling: { hold: { az: 13, el: -7, d: 0.8, roll: -2, f: 0.8 } },
  freeze: { fire: { az: 8, el: 4, d: 0.86, T: 1.3, f: 0.9 } },
  /* 發射型：平常出手只往旁邊讓一步（fire）；隔一陣子沒看過、又沒有敵人的時候，才演完整的兩段：
     big 貼近機體拍出手，fly 把焦點拉到星球等它命中 */
  missile: {
    fire: { az: -10, el: -10, d: 1.08, fov: 1.05, T: 1, f: 1 },
    big: big({ az: -40, el: -15, d: 0.6, roll: 4, look: 0.2, T: 0.55 }),
    fly: fly({ az: -20, el: -10, d: 0.84, look: 0.55, T: 1.2 }),
  },
  asteroid: {
    fire: { az: 12, el: -7, d: 0.86, roll: 3, T: 1.1, f: 1.1 },
    big: big({ az: 40, el: -17, d: 0.7, roll: 5, look: 0.16, T: 0.5 }),
    fly: fly({ az: 48, el: -13, d: 0.88, fov: 1.12, look: 0.5, T: 1.4, tall: { az: 20, d: 1.12, look: 0.6 } }),
  },
  antimatter: {
    fire: { az: -10, el: -5, d: 0.8, T: 1.2, f: 1.1 },
    big: big({ az: -44, el: -12, d: 0.54, roll: -5, look: 0.12, T: 0.42, slow: [0.4, 0.25] }),
    fly: fly({ az: -24, el: -8, d: 0.82, look: 0.58, T: 1.5, tall: { az: -10, d: 1.12, look: 0.62 } }),
  },
  blackhole: {
    fire: { az: -6, el: -14, d: 0.86, fov: 1.06, T: 1.3, f: 0.9 },
    big: big({ az: 34, el: -26, d: 0.68, roll: 4, look: 0.12, T: 0.6 }),
    fly: fly({ az: 50, el: -10, d: 0.84, look: 0.5, T: 1.4, tall: { az: 14, d: 1.08, look: 0.62 } }),
  },
  rod: {
    fire: { az: 13, el: -4, d: 0.76, roll: -3, T: 0.8, f: 1.5 },
    big: big({ az: 52, el: -6, d: 0.58, roll: -4, look: 0.16, T: 0.4, f: 2.8, slow: [0.35, 0.25] }),
    fly: fly({ az: 50, el: -6, d: 0.78, look: 0.5, T: 1, tall: { az: 14, d: 1.14, look: 0.62 } }),
  },
  cutter: {
    fire: { az: 14, el: 3, d: 0.86, roll: 4, T: 1, f: 1.2 },
    big: big({ az: 46, el: 6, d: 0.66, roll: 7, look: 0.16, T: 0.42 }),
    fly: fly({ az: 50, el: 8, d: 0.84, look: 0.5, T: 1.3, tall: { az: 14, d: 1.08, look: 0.62 } }),
  },
  quake: {
    fire: { az: 12, el: -9, d: 0.84, T: 1.5, f: 1.1 },
    big: big({ az: 40, el: -22, d: 0.68, roll: 3, look: 0.14, T: 0.6 }),
    fly: fly({ az: 50, el: -8, d: 0.9, fov: 1.08, look: 0.52, T: 1.7, tall: { az: 13, d: 1.15, look: 0.66 } }),
  },
  flare: {
    fire: { az: -8, el: -12, d: 0.95, T: 1.4, f: 0.8 },
    big: big({ az: -36, el: -22, d: 0.74, roll: -4, look: 0.14, T: 0.7 }),
    fly: fly({ az: -18, el: -10, d: 1.05, fov: 1.08, look: 0.55, T: 1.8 }),
  },
  drones: { fire: { az: 0, el: -9, d: 1.14, fov: 1.05, T: 1.2, f: 0.9 } },
  // 抓鉤：甩的時候退開看得到整圈；甩滿三段放手才演
  grapple: {
    hold: { az: 6, el: -9, d: 1.12, fov: 1.05, roll: 2, f: 0.7 },
    sling: big({ az: 46, el: -14, d: 0.85, roll: -5, look: 0.3, T: 0.35, slow: [0.4, 0.2] }),
    fly: fly({ az: 48, el: -9, d: 0.9, fov: 1.06, look: 0.52, T: 1.4, tall: { az: 17, d: 1.1, look: 0.64 } }),
  },
  // 次元斬：拉線時站低一點看得到整條線；蓄滿收刀後整個停在側面，裂開時退開看峽谷
  rift: {
    hold: { az: 5, el: -5, d: 0.94, f: 0.7, tall: { az: 9, d: 0.96 } },
    still: { az: 4, el: -4, d: 0.86, fov: 0.95, T: 0.6, f: 2.2 },
    fly: { az: 8, el: -9, d: 1.06, fov: 1.05, T: 1.2, f: 0.9 },
  },
  // 電弧網：讓開一步，看得到球慢慢飄進敵群
  arc: { fire: { az: 11, el: -6, d: 0.9, roll: 2, fov: 1.04, T: 1.5, f: 1 } },
  // 鐵拳：蓄力時貼近拳頭；衝上去之後鏡頭不動，看著機體飛過去
  fist: { hold: { az: 12, el: -7, d: 0.8, roll: 3, fov: 0.97, f: 0.7, tall: { az: 10, d: 0.86 } } },
  /* 長槍：1–3 是蓄力的三段，一段比一段低、比一段近。滿三段放開後是一套完整的分鏡：
     側面拍甩臂（焦點在機體）→ 離手時跟著槍甩過去（焦點拉到星球）→ 越過肩膀等它引爆 → 引爆時往後讓 → 接槍 */
  lance: {
    1: { az: 0, el: -3, d: 0.92, roll: 1, f: 0.6, tall: { az: 7, d: 0.92 } },
    2: { az: 2, el: -6, d: 0.84, roll: 2.5, f: 0.6, tall: { az: 12, d: 0.86 } },
    3: { az: 4, el: -10, d: 0.76, roll: 4, fov: 0.95, f: 0.55, tall: { az: 16, d: 0.8 } },
    // 第一、二段放開
    throw: { az: 6, el: -6, d: 0.84, roll: -2, T: 0.9, f: 1.3 },
    // 滿三段
    wind: {
      az: 58,
      el: -12,
      d: 0.66,
      roll: 6,
      free: 1,
      look: 0.1,
      blur: 1,
      focus: 0,
      f: 2.1,
      tall: { az: 46, d: 0.95, look: 0.16 },
    },
    go: {
      az: 54,
      el: -9,
      d: 0.9,
      roll: -3,
      fov: 1.1,
      free: 1,
      look: 0.42,
      blur: 0.8,
      focus: 1,
      f: 1.5,
      slow: [0.3, 0.3],
      tall: { az: 30, d: 1.1, look: 0.45 },
    },
    in: {
      az: 47,
      el: -10,
      d: 0.68,
      fov: 0.96,
      free: 1,
      look: 0.5,
      blur: 0.22,
      focus: 1,
      f: 0.9,
      tall: { az: 15, el: -18, d: 1.06, look: 0.64, fov: 1.08 },
    },
    burst: {
      T: 0.3,
      next: 'back',
      az: 40,
      el: -9,
      d: 0.95,
      fov: 1.1,
      free: 1,
      look: 0.5,
      f: 1.4,
      tall: { az: 14, el: -19, d: 1.14, look: 0.6 },
    },
    back: {
      az: 38,
      el: -8,
      d: 0.74,
      roll: -2,
      free: 1,
      look: 0.3,
      blur: 0.6,
      focus: 0,
      T: 0.95,
      f: 1.3,
      tall: { az: 19, el: -9, d: 0.86, look: 0.4 },
    },
  },
};
