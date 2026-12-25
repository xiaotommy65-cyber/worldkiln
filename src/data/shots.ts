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
