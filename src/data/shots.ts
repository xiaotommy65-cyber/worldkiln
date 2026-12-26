/* 攝影無人機的鏡頭與一鍵運鏡。加一個焦段或改時間只動這裡，怎麼飛在 src/sim/drone.ts */

/** 焦段（毫米，以全片幅計）：滑桿兩端與刻度 */
export const LENSES = [24, 35, 50, 85, 135];
/** 時間流速：凍結、電影慢動作、實時 */
export const RATES: [number, string, string][] = [
  [0, '凍結', '0×'],
  [0.2, '慢動作', '0.2×'],
  [1, '實時', '1×'],
];
/** 電影寬銀幕 */
export const WIDE = 2.39;
export const SHOTS = {
  /** 希區考克變焦：機體大小不變，背景漲大或退遠。秒 */
  dolly: { time: 6.5 },
  /** 從機體一路退到看得見整個銀河。秒、終點在銀河盤面上方幾光年、終點的焦段 */
  pull: { time: 26, end: 64000, lens: 28 },
};

export interface FilmPose {
  /** 位置，意思依 anchor 而定 */
  p: [number, number, number];
  /** 只給 ship：星球中心要在畫面哪裡，和 p 的前兩個一樣的算法 */
  at?: [number, number];
  /** 看向命中點的比例：0 看星球中心，1 看命中點 */
  hit: number;
  mm: number;
}
interface FilmShot {
  act: 'strike' | 'brink' | 'blast';
  /** 這一幕第幾秒切到這個鏡頭、走多久 */
  from: number;
  len: number;
  /** ship：直接說構圖，不必管鏡頭在哪。機體要在畫面的 [左右, 上下]（中央是 0，邊緣是 ±1，寬銀幕的黑邊不算）、離鏡頭多遠（機體大小）。ground：命中點的地面，[旁邊, 離地, 退後]。orbit：繞著星球，[左右角, 仰角, 距離] */
  anchor: 'ship' | 'ground' | 'orbit';
  a: FilmPose;
  b: FilmPose;
  /** 直向手機的構圖；沒寫就用 a、b */
  tall?: [FilmPose, FilmPose];
}
/** 毀滅重播。時間都是秒 */
export const FILM = {
  /** 最後一擊：等一下才出手；打中後再看多久；最久等多久（有些武器飛很慢） */
  strike: { wait: 0.35, after: 0.55, max: 3.2 },
  /** 崩解前的顫抖，要和警報聲一樣長 */
  brink: 1.8,
  /** 炸開：閃光照原速，再放慢到幾倍、撐到第幾秒、花多久恢復，整幕多長；title 是片尾字幕出現的時間 */
  blast: { flash: 0.12, slow: 0.15, hold: 2.4, ramp: 0.9, time: 8, title: 4.6 },
  shots: [
    {
      act: 'strike',
      from: 0,
      len: 3,
      anchor: 'ship',
      a: { p: [0.56, -0.46, 0.92], at: [-0.22, 0.1], hit: 0, mm: 26 },
      b: { p: [0.6, -0.5, 0.7], at: [-0.16, 0.08], hit: 0.2, mm: 31 },
      tall: [
        { p: [0.3, -0.36, 1.35], at: [-0.05, 0.14], hit: 0, mm: 56 },
        { p: [0.34, -0.38, 1.1], at: [-0.03, 0.12], hit: 0.2, mm: 62 },
      ],
    },
    {
      act: 'brink',
      from: 0,
      len: 1.2,
      anchor: 'ground',
      a: { p: [0.2, 0.11, 0.5], hit: 1, mm: 24 },
      b: { p: [0.08, 0.07, 0.36], hit: 1, mm: 26 },
    },
    {
      act: 'brink',
      from: 1.1,
      len: 3.6,
      anchor: 'orbit',
      a: { p: [0.1, 0.1, 3.3], hit: 0, mm: 30 },
      b: { p: [0.75, 0.32, 3.7], hit: 0, mm: 28 },
    },
    {
      act: 'blast',
      from: 2.7,
      len: 5.3,
      anchor: 'ship',
      a: { p: [0.64, -0.5, 0.85], at: [-0.18, 0.04], hit: 0, mm: 26 },
      b: { p: [0.74, -0.58, 1.85], at: [-0.12, 0.04], hit: 0, mm: 23 },
      tall: [
        { p: [0.26, -0.4, 1], at: [0, 0.16], hit: 0, mm: 48 },
        { p: [0.24, -0.4, 1.5], at: [0, 0.18], hit: 0, mm: 42 },
      ],
    },
  ] as FilmShot[],
};
