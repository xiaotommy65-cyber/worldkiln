// 共用測試工具：啟動靜態伺服器與 Chromium，收集所有 console / page / 網路錯誤。
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from '../tools/build.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.ogg': 'audio/ogg', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// 測的一定要是最新的 src/，避免改了原始碼卻測到舊檔
if (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') !== build()) { console.error('index.html 不是最新的，請先執行 node tools/build.mjs'); process.exit(1); }

export async function start({ query = '?q=low', width = 960, height = 600, sfxDir = null, file = false, root = ROOT, init = null, ...ctxOpt } = {}) {
  if (!query.includes('start=')) query += (query ? '&' : '?') + 'start=0'; // 預設跳過開始畫面與教學
  if (!query.includes('foes=')) query += '&foes=0'; // 預設關掉會反擊的敵人，結果才可重現；測敵人時明寫 foes=1
  const server = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/favicon.ico') { r.writeHead(204); return r.end(); }
    const f = p.startsWith('/sfx/') && sfxDir ? path.join(sfxDir, p.slice(5)) : path.join(root, p === '/' ? 'index.html' : p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('not found'); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  // 系統隨機給的連接埠偶爾是瀏覽器禁用的，換一個再試
  const banned = [1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080];
  do { if (server.listening) await new Promise(r => server.close(r)); await new Promise(r => server.listen(0, r)); } while (banned.includes(server.address().port));
  // 預設用軟體渲染，每台電腦結果一致；設 GPU=1 會打開看得見的視窗、改用真的顯示卡（桌機量效能、拍圖鑑時用）
  const gpu = !!process.env.GPU, browser = await chromium.launch({ headless: !gpu, args: [...gpu ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width, height }, ...ctxOpt });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init); // 需要在遊戲啟動前先動手腳時用（例：固定亂數）
  const log = { errors: [], warnings: [] };
  page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text()); else if (m.type() === 'warning') log.warnings.push(m.text()); });
  page.on('pageerror', e => log.errors.push('pageerror: ' + e.message + '\n' + e.stack));
  // 遊戲必須完全離線可用：擋下所有外部請求，並記成錯誤
  await page.route(u => /^https?:$/.test(u.protocol) && u.hostname !== 'localhost', r => { log.errors.push('外部請求：' + r.request().url()); r.abort(); });
  await page.goto(file ? pathToFileURL(path.join(ROOT, 'index.html')).href + query : `http://localhost:${server.address().port}/${query}`);
  await page.waitForFunction(() => window.WORLDKILN?.game.mode === 'play', null, { timeout: process.env.CI ? 240000 : 90000 }).catch(e => { log.errors.push('boot timeout'); });
  const snap = () => page.evaluate(() => { const g = WORLDKILN.game; return { mode: g.mode, integrity: +g.integrity.toFixed(2), alive: Math.round(g.alive), total: g.total, stamps: WORLDKILN.scars.stamps, fps: +WORLDKILN.perf.fps.toFixed(1), jsMs: +(WORLDKILN.perf.ms || 0).toFixed(2) }; });
  return { page, log, snap, stop: async () => { await browser.close(); server.close(); } };
}
