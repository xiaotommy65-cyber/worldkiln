/* 地面上的一天：太陽、月亮走到哪裡，那時候的光與天色是什麼樣子。
   單位：時刻 h 是弧度，0 正午、π/2 黃昏、π 半夜、-π/2 清晨；方向 x 往東、y 往上、z 往南。
   顏色都從太陽的高度算出來，所以快轉時只是把 h 撥快，光、影、窗燈、雲的顏色一起變。不碰畫面。 */
export type RGB = [number, number, number];
/** 站在這裡的緯度：正午太陽有多高。取一個一定會日出日落、正午也不會太直的角度 */
const LAT = 0.56;
export const DAY = {
  /** 白天、夜裡各走多久（秒） */
  day: 560,
  night: 260,
};
/** 太陽的方向；turn 是把整條路線繞著天頂轉幾度，讓降落那一刻的方位和太空看到的一樣 */
export const sunAt = (h: number, turn = 0): RGB => {
  const x = -Math.sin(h),
    y = Math.cos(h) * Math.cos(LAT),
    z = Math.cos(h) * Math.sin(LAT),
    c = Math.cos(turn),
    s = Math.sin(turn);
  return [x * c + z * s, y, z * c - x * s];
};
/** 降落時是幾點：高度照真的，但至少有 12 度，夜裡降落會落在清晨 */
export const clockIn = (sun: ArrayLike<number>, late: boolean): [number, number] => {
  const y = Math.max(0.21, Math.min(0.78, sun[1])),
    h = Math.acos(y / Math.cos(LAT)) * (late ? 1 : -1),
    a = sunAt(h);
  return [h, Math.atan2(sun[0], sun[2]) - Math.atan2(a[0], a[2])];
};
/** 過了 dt 秒是幾點：夜裡走得比較快 */
export const pass = (h: number, dt: number) => wrap(h + (Math.PI * dt) / (Math.cos(h) > 0 ? DAY.day : DAY.night));
const wrap = (a: number) => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));

/** 快轉一次會停在哪些時候 */
export const STOPS: [string, number][] = [
  ['清晨', -1.33],
  ['上午', -0.75],
  ['下午', 0.8],
  ['黃昏', 1.44],
  ['夜裡', 2.35],
];
/** 下一個停靠的時候，至少離現在 0.2 */
export function next(h: number): [string, number] {
  let best = STOPS[0],
    d = 9;
  for (const s of STOPS) {
    const a = (s[1] - h + Math.PI * 4) % (Math.PI * 2);
    if (a > 0.2 && a < d) {
      d = a;
      best = s;
    }
  }
  return [best[0], d];
}
export const named = (h: number) =>
  Math.abs(h) > 1.72
    ? '夜裡'
    : h < -1.05
      ? '清晨'
      : h < -0.25
        ? '上午'
        : h < 0.35
          ? '正午'
          : h < 1.05
            ? '下午'
            : '黃昏';

const step = (a: number, b: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  each = (f: (i: number) => number): RGB => [f(0), f(1), f(2)];
export interface Glow {
  /** 主光（太陽或月亮）從哪裡來、什麼顏色 */
  key: RGB;
  light: RGB;
  /** 太陽、月亮在天上的位置 */
  sun: RGB;
  moon: RGB;
  zenith: RGB;
  horizon: RGB;
  /** 太陽那一側的暖光；影子裡的天光 */
  warm: RGB;
  amb: RGB;
  /** 夜有多深：窗燈與路燈亮幾成、星星看得到幾成 */
  lamps: number;
  stars: number;
}
/** 太陽在 h 時的光與天色。atm：這顆星球空氣的顏色；air：空氣多厚（0 到 1）；c：這顆恆星的顏色 */
export function glow(h: number, turn: number, atm: ArrayLike<number>, air: number, c: ArrayLike<number>): Glow {
  const sun = sunAt(h, turn),
    moon = sunAt(h + Math.PI, turn),
    e = sun[1],
    top = Math.max(atm[0], atm[1], atm[2], 0.2),
    a = each(i => atm[i] / top),
    low = 1 - Math.min(1, Math.max(0, (Math.asin(Math.max(e, 0)) - 0.2) / 0.6)),
    // 貼近地平線：陽光穿過的空氣多好幾倍，藍的先被散掉
    dip = Math.max(0, Math.min(1, (0.2 - e) / 0.22)) * air,
    up = step(-0.02, 0.09, e),
    day = air * step(-0.2, 0.16, e),
    dusk = air * Math.exp(-((e + 0.02) ** 2) / 0.022),
    full = 1 - step(-0.2, -0.03, e),
    zenith = each(
      i => Math.pow(a[i], 1.35) * 0.5 * day + [0.03, 0.045, 0.13][i] * dusk + [0.0035, 0.0065, 0.016][i] * air * full,
    ),
    horizon = each(
      i =>
        (a[i] * 0.5 + 0.42) * 0.78 * day * (1 - low * [0.02, 0.1, 0.2][i]) * (1 - dip * [0, 0.16, 0.2][i]) +
        [0.2, 0.1, 0.11][i] * dusk +
        [0.012, 0.018, 0.034][i] * air * full,
    ),
    warm = each(
      i =>
        c[i] *
        [1, 0.66, 0.36][i] *
        (0.35 + 0.75 * low) *
        air *
        step(-0.26, 0.02, e) *
        [1, 1 - dip * 0.42, 1 - dip * 0.66][i] *
        (1 + dip * 0.9),
    ),
    sunC = each(
      i => c[i] * 3.3 * (1 - air * low * [0.04, 0.2, 0.42][i]) * [1 - dip * 0.1, 1 - dip * 0.5, 1 - dip * 0.82][i] * up,
    ),
    moonC = each(i => [0.17, 0.23, 0.36][i] * full);
  // 天光：照天色，但拉回一半的灰。雲、霧和地面反光都是白的，全用天藍的話影子會變成藍色塑膠
  const raw = each(i => 0.04 * (0.3 + 0.7 * step(-0.1, 0.2, e)) + zenith[i] * 0.8 + horizon[i] * 0.4),
    g = raw[0] * 0.3 + raw[1] * 0.55 + raw[2] * 0.15,
    lit = e > -0.025;
  return {
    key: lit ? floor(sun, 0.035) : floor(moon, 0.12),
    light: lit ? sunC : moonC,
    sun,
    moon,
    zenith,
    horizon,
    warm,
    amb: each(i => raw[i] * 0.45 + g * 0.55),
    lamps: 1 - step(-0.1, 0.14, e),
    stars: Math.max(1 - air, 1 - step(-0.24, -0.02, e)),
  };
}
/** 主光最低只到這個高度，貼地平線的光會讓影子長到沒有盡頭 */
const floor = (v: RGB, y: number): RGB => {
  if (v[1] >= y) return v;
  const l = Math.hypot(v[0], v[2]) || 1,
    k = Math.sqrt(1 - y * y) / l;
  return [v[0] * k, y, v[2] * k];
};
