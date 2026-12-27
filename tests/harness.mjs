// 共用測試工具：啟動靜態伺服器與 Chromium，收集所有 console / page / 網路錯誤。
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, single, ROOT } from '../tools/build.mjs';
import { BAKES, URL_AT, store } from './bakes.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
export { ROOT };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// 測的一定是最新的 src/：每次執行都重新組裝到暫存資料夾。verify.mjs 一次開很多個行程，由它組裝一次，其餘共用（WK_DIST）
export const DIST = process.env.WK_DIST || path.join(ROOT, '.cache', 'run', String(process.pid));
if (!process.env.WK_DIST) process.on('exit', () => fs.rmSync(DIST, { recursive: true, force: true })); // 每次執行各用各的資料夾，兩個工具同時跑才不會互相蓋掉
if (!process.env.WK_DIST) await build(DIST, { raw: !!process.env.RAW }).catch(e => { console.error(e.message); process.exit(1); });
export const singleFile = async () => { const f = path.join(ROOT, '.cache', 'single.html'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, await single()); return f; };

// 關掉繪圖：遊戲照常計算，只是不把 3D 畫出來，軟體渲染的電腦會快很多。window.DRAW = 1 時恢復，= 'still' 時停在上一張（拍照用）。
// 這時去讀畫面只會讀到空白或舊的內容，結論不可信，所以記成錯誤，讓那一段失敗
const BLIND = () => {
  Object.defineProperty(window, 'WORLDKILN', { configurable: true, set(W) {
    Object.defineProperty(window, 'WORLDKILN', { value: W, writable: true, configurable: true });
    const P = W.post, R = W.renderer, gl = R.getContext(), draw = P.render, rt = R.readRenderTargetPixels, px = gl.readPixels, bad = () => window.DRAW || console.error('關掉繪圖時讀了畫面，這項測試要先開 DRAW');
    // 畫布還是清一次，讓瀏覽器照常更新畫面；完全不更新時，手指放開後的下一個點擊有時會消失
    P.render = function (...a) { if (window.DRAW === 'still') return; if (window.DRAW) return draw.apply(this, a); R.setRenderTarget(null); R.clear(); };
    R.readRenderTargetPixels = function (t, ...a) { if (t === P.rt || t === P.ldr || P.mips.includes(t) || P.eye.includes(t)) bad(); return rt.call(this, t, ...a); };
    gl.readPixels = function (...a) { if (!gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)) bad(); return px.apply(this, a); };
    const D = CanvasRenderingContext2D.prototype, di = D.drawImage, C = HTMLCanvasElement.prototype;
    D.drawImage = function (s, ...a) { if (s === R.domElement) bad(); return di.call(this, s, ...a); };
    for (const n of ['toBlob', 'toDataURL']) { const f = C[n]; C[n] = function (...a) { if (this === R.domElement) bad(); return f.apply(this, a); }; }
  } });
};

// 遊戲裡的亂數每次執行都不同，才碰得到各種情況；但種子會印出來，失敗時用 WK_SEED=種子 就能重來一次同樣的亂數
export const SEED = +process.env.WK_SEED || 1 + Math.floor(Math.random() * 1e6);
const DICE = seed => { let a = seed; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// 記下最後 12 次按下、放開、點擊：時間與按到什麼。測試中斷時印出來
const PAWS = () => { const L = window.PAWS = []; for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'click']) addEventListener(t, e => { L.push(`${Math.round(e.timeStamp)} ${t}${e.isTrusted ? '' : '（補送）'} ${e.target.closest?.('[id]')?.id || e.target.nodeName}`); if (L.length > 12) L.shift(); }, true); };

/** 用 blind 開的網頁拍一張：只畫這一張，其餘時間不畫，所以快很多。拍照用的工具都走這裡 */
export async function photo(p, file) {
  await p.evaluate(() => { window.DRAW = 1; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => { window.DRAW = 'still'; r(); }))); });
  await p.screenshot({ path: file, ...file.endsWith('.jpg') ? { type: 'jpeg', quality: 88 } : {} }); await p.evaluate(() => { window.DRAW = 0; });
}

export async function start({ query = '?q=low', width = 960, height = 600, sfxDir = null, file = '', root = DIST, sw = false, init = null, blind = false, real = false, ...ctxOpt } = {}) {
  if (!query.includes('start=')) query += (query ? '&' : '?') + 'start=0'; // 預設跳過開始畫面與教學
  if (!query.includes('foes=')) query += '&foes=0'; // 預設關掉會反擊的敵人，結果才可重現；測敵人時明寫 foes=1
  if (!query.includes('cine=')) query += '&cine=0'; // 預設不要武器鏡頭：它會移動畫面，量位置的檢查就不準。測它時明寫 cine=1
  if (!query.includes('hush=')) query += '&hush=0'; // 預設不要「沒操作就收起介面」：測試常常快轉很久，按鍵會不見。測它時明寫 hush=1
  if (!query.includes('wear=')) query += '&wear=' + (process.env.WEAR || 0); // 預設不做地形沖刷：背景算好的時間不固定，畫面就不可重現。wear=2 當場算完
  // 預設用軟體渲染，每台電腦結果一致；設 GPU=1 會打開看得見的視窗、改用真的顯示卡（桌機量效能、拍圖鑑時用）
  const gpu = !!process.env.GPU, browser = await chromium.launch({ headless: !gpu, args: [...gpu ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const cache = blind && !real && !file && !gpu && !process.env.NOCACHE && store(path.join(ROOT, '.cache', 'bakes'), browser.version());
  const server = http.createServer((q, r) => {
    if (cache && q.url.startsWith(URL_AT)) return cache(q, r);
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/favicon.ico') { r.writeHead(204); return r.end(); }
    if (p.startsWith('/sfx/') && !sfxDir && root === DIST) { r.writeHead(404); return r.end(); } // 預設不給錄音檔，測的是合成音
    const f = p.startsWith('/sfx/') && sfxDir ? path.join(sfxDir, p.slice(5)) : path.join(root, p === '/' ? 'index.html' : p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('not found'); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  // 系統隨機給的連接埠偶爾是瀏覽器禁用的，換一個再試
  const banned = [1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080];
  do { if (server.listening) await new Promise(r => server.close(r)); await new Promise(r => server.listen(0, r)); } while (banned.includes(server.address().port));
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: sw ? 'allow' : 'block', ...ctxOpt });
  const page = await ctx.newPage();
  await ctx.addInitScript(DICE, SEED);
  if (blind) await ctx.addInitScript(BLIND); // 掛在 ctx：同一段另外開的分頁也適用
  if (cache) await ctx.addInitScript(BAKES, URL_AT);
  await ctx.addInitScript(PAWS);
  if (init) await page.addInitScript(init); // 需要在遊戲啟動前先動手腳時用（例：固定亂數）
  // 只防真的卡死，不是效能門檻：三個瀏覽器一起跑、或 GitHub 的機器慢時，Playwright 內建的 30 秒連一張截圖都可能不夠
  ctx.setDefaultTimeout(120000);
  const log = { errors: [], warnings: [] };
  page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text()); else if (m.type() === 'warning') log.warnings.push(m.text()); });
  page.on('pageerror', e => log.errors.push('pageerror: ' + e.message + '\n' + e.stack));
  // 遊戲必須完全離線可用：擋下所有外部請求，並記成錯誤
  await page.route(u => /^https?:$/.test(u.protocol) && u.hostname !== 'localhost', r => { log.errors.push('外部請求：' + r.request().url()); r.abort(); });
  await page.goto(file ? pathToFileURL(file).href + query : `http://localhost:${server.address().port}/${query}`);
  await page.waitForFunction(() => window.WORLDKILN?.game.mode === 'play', null, { timeout: process.env.CI || process.env.WK_SLOW ? 240000 : 90000 }).catch(e => { log.errors.push('boot timeout'); });
  const snap = () => page.evaluate(() => { const g = WORLDKILN.game; return { mode: g.mode, integrity: +g.integrity.toFixed(2), alive: Math.round(g.alive), total: g.total, stamps: WORLDKILN.scars.stamps, fps: +WORLDKILN.perf.fps.toFixed(1), jsMs: +(WORLDKILN.perf.ms || 0).toFixed(2) }; });
  return { page, log, snap, stop: async () => { await browser.close(); server.close(); } };
}
