/* ───────────── 用到才載 ─────────────
   第一個畫面用不到的大塊程式放在這裡，組裝時各自成檔。load() 可以重複呼叫，只會下載一次；沒網路而失敗時，下次呼叫會再試。
   now 是已經載好的內容，還沒好是 undefined。第一次連線的裝置由 sw.js 在背景把它們都存起來，之後離線也拿得到。 */
import { emit } from './bus';
let tries = 0;
const lost = new Set<string>();
/** 較舊的 Chrome 會記住某個網址下載失敗過，之後都不再重抓，所以第二次起換個網址再要一次。
    先照原本的網址要過才換：同一塊程式用兩個網址載入會變成兩份 */
const again = (e: any) => {
  const url = String(e?.message).match(/https?:\S+\.js/)?.[0];
  if (!url || !lost.has(url)) {
    if (url) lost.add(url);
    throw e;
  }
  return import(`${url}?r=${++tries}`);
};
const part = <T>(get: () => Promise<T>) => {
  let job: Promise<T> | undefined;
  const p = {
    now: undefined as T | undefined,
    load: () =>
      (job ||= get()
        .catch(again)
        .then(
          m => (p.now = m),
          e => {
            job = undefined;
            throw e;
          },
        )),
  };
  return p;
};
export const late = {
  /** 武器庫的立體模型與縮圖 */
  armory: part(() => import('./armory')),
  /** 成就臂章 */
  patches: part(() => import('./patches')),
  /** 旗艦的造型 */
  flagship: part(() => import('./flagship')),
  /** 讀 .glb 的工具：有登記 .glb 才會下載 */
  gltf: part(() => import('./gltf')),
  /** 調整面板與效能測試 */
  tuner: part(() => import('./tuner')),
  /** 特效工廠的預覽台 */
  studio: part(() => import('./studio')),
  /** 攝影無人機 */
  drone: part(() => import('./drone')),
  /** 降落到地面 */
  ground: part(() => import('./ground')),
  /** 毀滅重播 */
  replay: part(() => import('./replay')),
};
/** 效能測試正在跑 */
export const benching = () => !!late.tuner.now?.bench.on;
export const openTuner = () =>
  late.tuner.load().then(
    m => m.tuner.open(),
    () => emit('part.miss', {}),
  );
export const openStudio = (id?: string) =>
  late.studio.load().then(
    m => m.studio.open(id),
    () => emit('part.miss', {}),
  );
/** 放出攝影無人機（K 或拍照鈕） */
export const openDrone = () =>
  late.drone.load().then(
    m => m.drone.open(),
    () => emit('part.miss', {}),
  );
/** 降落到眼前這顆星球的地面（N 或「降落」） */
export const openGround = () =>
  late.ground.load().then(
    m => m.ground.open(),
    () => emit('part.miss', {}),
  );
/** 重播剛才的毀滅（Y 或「看重播」）。主迴圈從 late.drone 找鏡頭，所以兩塊都要載好 */
export const openReplay = () =>
  Promise.all([late.replay.load(), late.drone.load()]).then(
    ([m]) => m.replay.open(),
    () => emit('part.miss', {}),
  );
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
/** 圖片的 src：做得出來就直接給，否則先留白、記下要什麼，等 lateFill() 補上 */
export const lateSrc = (kind: string, id: string, src: string | undefined) =>
  src ? `src="${src}"` : `src="${EMPTY}" data-late="${kind}:${id}"`;
/** 補上留白的圖片，一格畫面補一張 */
export const lateFill = async (kind: string, make: (id: string) => string) => {
  for (const e of document.querySelectorAll<HTMLImageElement>(`img[data-late^="${kind}:"]`)) {
    if (!e.isConnected || !e.dataset.late) continue;
    e.src = make(e.dataset.late.slice(kind.length + 1));
    delete e.dataset.late;
    await new Promise(r => setTimeout(r));
  }
};
