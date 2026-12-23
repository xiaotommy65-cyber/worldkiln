// 共用測試工具：啟動靜態伺服器與 Chromium，收集所有 console / page / 網路錯誤。
// 環境變數 THREE_DIR 指向解開的 three@0.188.0 npm 套件時，會用它回應 jsDelivr 的請求
// （檔案與 CDN 相同版本）；沒設定就直接連真正的 CDN。
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.ogg': 'audio/ogg' };

export async function start({ query = '?q=low', width = 960, height = 600, sfxDir = null, file = false, ...ctxOpt } = {}) {
  const server = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/favicon.ico') { r.writeHead(204); return r.end(); }
    const f = p.startsWith('/sfx/') && sfxDir ? path.join(sfxDir, p.slice(5)) : path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('not found'); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(r => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width, height }, ...ctxOpt });
  const page = await ctx.newPage();
  const log = { errors: [], warnings: [], cdn: 0 };
  page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text()); else if (m.type() === 'warning') log.warnings.push(m.text()); });
  page.on('pageerror', e => log.errors.push('pageerror: ' + e.message + '\n' + e.stack));
  if (process.env.THREE_DIR) await page.route('https://cdn.jsdelivr.net/npm/three@0.188.0/**', r => {
    log.cdn++; r.fulfill({ path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.188.0/')[1]), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(file ? 'file://' + path.join(ROOT, 'index.html') + query : `http://localhost:${server.address().port}/${query}`);
  await page.waitForFunction(() => window.WORLDKILN?.game.mode === 'play', null, { timeout: 90000 }).catch(e => { log.errors.push('boot timeout'); });
  const snap = () => page.evaluate(() => { const g = WORLDKILN.game; return { mode: g.mode, integrity: +g.integrity.toFixed(2), alive: Math.round(g.alive), total: g.total, stamps: WORLDKILN.scars.stamps, fps: +WORLDKILN.perf.fps.toFixed(1), jsMs: +(WORLDKILN.perf.ms || 0).toFixed(2) }; });
  return { page, log, snap, stop: async () => { await browser.close(); server.close(); } };
}
