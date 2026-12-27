import * as THREE from './three';
import * as Sim from '../sim/index';
import { PI, TAU, clamp, lerp, sstep, rnd, mix32, prng } from '../sim/index';
import { PLANETS, typeOf } from '../sim/index';
export { PI, TAU, clamp, lerp, sstep, rnd, mix32, prng }; // 純邏輯在 src/sim，不碰畫面
export { PLANETS, typeOf }; // 純邏輯在 src/sim，不碰畫面

/* ───────────── 基本工具 ───────────── */
export const $ = (s: string): any => document.querySelector(s),
  V3 = THREE.Vector3;
export const rvec = (s = 1) => new V3().copy(Sim.rdir(s) as V3);
export const tangent = (n: any) => {
  const t = rvec();
  return t.addScaledVector(n, -t.dot(n)).normalize();
};
/* 手感倍率（P 鍵面板可即時調整）。欄位：分組、代號、名稱、預設值、最小、最大。 */
export const KNOBS: [string, string, string, number, number, number][] = [
  ['手感', 'crater', '坑洞大小', 1, 0.3, 3],
  ['手感', 'damage', '傷害', 1, 0.1, 5],
  ['手感', 'rate', '連發速度', 1, 0.3, 4],
  ['手感', 'drill', '光束貫穿速度', 1, 0.3, 4],
  ['手感', 'cool', '岩漿冷卻速度', 1, 0.1, 4],
  ['特效', 'parts', '火花與碎片數量', 1, 0, 3],
  ['特效', 'shake', '鏡頭震動', 1, 0, 3],
  ['特效', 'cine', '武器鏡頭幅度', 1, 0, 2],
  ['特效', 'flash', '爆炸閃光', 1, 0, 2],
  ['特效', 'stop', '命中停格', 1, 0, 3],
  ['特效', 'bloom', '光暈', 1, 0, 3],
  ['特效', 'expo', '畫面亮度', 1, 0.5, 2],
  ['特效', 'deep', '太空有多黑', 1, 0, 2],
  ['特效', 'adapt', '自動曝光', 1, 0, 1.5],
  ['特效', 'blur', '動態模糊', 1, 0, 2],
  ['手感', 'heavy', '機體重量', 1, 0.3, 3],
  ['戰鬥', 'foe', '敵人強度', 1, 0.2, 3],
  ['戰鬥', 'lock', '瞄準吸附', 1, 0, 3],
  ['航行', 'fly', '飛行速度', 1, 0.2, 5],
  ['航行', 'assist', '貼地輔助', 1, 0, 2],
  ['航行', 'warp', '躍遷速度', 1, 0.5, 3],
  ['航行', 'look', '視角靈敏度', 1, 0.3, 3],
  ['航行', 'gyro', '陀螺儀', 1, 0.3, 3],
  ['航行', 'still', '陀螺儀防抖', 1, 0, 2.5],
  ['聲音', 'vol', '音效音量', 1, 0, 2],
  ['聲音', 'music', '配樂音量', 1, 0, 2],
];
export const TUNE: Record<string, number> = Object.fromEntries(KNOBS.map(k => [k[1], k[3]]));
// 跟預設不同的調整值
export const tuneDiff = () => Object.fromEntries(KNOBS.filter(k => TUNE[k[1]] !== k[3]).map(k => [k[1], TUNE[k[1]]]));
export const saveTune = () => {
  try {
    localStorage.setItem('worldkiln.tune', JSON.stringify(tuneDiff()));
  } catch {}
};
try {
  const s = JSON.parse(localStorage.getItem('worldkiln.tune') || '{}');
  for (const k of KNOBS)
    if (Number.isFinite(s[k[1]])) TUNE[k[1]] = Math.min(k[5] as any, Math.max(k[4] as any, s[k[1]]));
} catch {}
/* 畫質分級：scale 解析度、msaa 抗鋸齒、sky 天空貼圖寬、star 天空細節圖一面幾格、air 大氣取樣數、detail 近看地表細節、swarm 爆炸碎屑最多幾顆、
   map 地表貼圖寬、wear 地形沖刷一面幾格（粗的那層決定大河走向，所以每一檔的河都在同樣的地方）。
   town 立體的樓房留幾成、cars 飛車多寡。
   real 實景畫法（薄大氣、立體雲、山影、海面反光、底片色調；著色器裡用 #if 隔開，其他檔位編出來的程式不變）。
   auto＝桌機用 high、手機用 mid，並依流暢度自動調整解析度；網址 ?q=low|mid|high 優先。 */
export const QUALITY = {
  low: {
    name: '省電',
    scale: 0.5,
    msaa: 2,
    blur: 0,
    shadow: 0,
    sky: 512,
    star: 512,
    air: 6,
    detail: 0,
    pit: 0,
    aniso: 2,
    swarm: 0,
    map: 2048,
    wear: 256,
    town: 0.25,
    cars: 2,
    real: 0,
  },
  mid: {
    name: '標準',
    scale: 0.8,
    msaa: 2,
    blur: 5,
    shadow: 512,
    sky: 1024,
    star: 1024,
    air: 8,
    detail: 0.7,
    pit: 1,
    aniso: 4,
    swarm: 0,
    map: 2048,
    wear: 256,
    town: 0.6,
    cars: 6,
    real: 0,
  },
  high: {
    name: '精緻',
    scale: 1,
    msaa: 4,
    blur: 8,
    shadow: 1024,
    sky: 2048,
    star: 1024,
    air: 12,
    detail: 1,
    pit: 1,
    aniso: 8,
    swarm: 32768,
    map: 4096,
    wear: 512,
    town: 1,
    cars: 12,
    real: 0,
  },
  // 只給手動選：自動模式不會用到
  ultra: {
    name: '極致',
    scale: 1,
    msaa: 4,
    blur: 10,
    shadow: 2048,
    sky: 2048,
    star: 1536,
    air: 20,
    detail: 1,
    pit: 1,
    aniso: 16,
    map: 4096,
    wear: 512,
    town: 1,
    cars: 14,
    real: 1,
    swarm: 65536,
  },
};
export const Q = new URLSearchParams(location.search),
  CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const gfxPref = (() => {
  const want = Q.get('q') || '';
  try {
    return want in QUALITY ? want : localStorage.getItem('worldkiln.gfx') || 'auto';
  } catch {
    return want in QUALITY ? want : 'auto';
  }
})();
export const GFX =
  (QUALITY as Record<string, typeof QUALITY.high>)[gfxPref] ||
  (matchMedia('(pointer:coarse)').matches ? QUALITY.mid : QUALITY.high);

/* 星球外觀配方在 src/data/planets.ts，每種星球一筆 */
