// 桌機用：開啟遊戲與「展示間」，存檔就自動重組並重新整理網頁。
// 用法：node tools/play.mjs         開遊戲
//       node tools/play.mjs --show  開展示間：逐一看武器、星球、恆星、機體的即時 3D，標「留／改／丟」
//       加 --no-open 只啟動、不開瀏覽器
// 網頁給的是未壓縮版，方便除錯；第一次使用前要在專案資料夾執行 npm ci
// 評語存在 review/評語.md（給人和 Claude 看）與 review/review.json（給展示間讀回）。只接受這台電腦自己的連線。
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { build } from './build.mjs'; import { PLANETS, STARS, CRAFT, VIEW } from './scenes.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, '.cache', 'play'), DIR = path.join(ROOT, 'review'), JSONF = path.join(DIR, 'review.json'), MD = path.join(DIR, '評語.md');
const PORT = +process.env.PORT || 5210, URL0 = `http://localhost:${PORT}/`, first = process.argv.includes('--show') ? 'show' : '', WORD = { keep: '留', fix: '改', drop: '丟' };
const open = u => { if (process.argv.includes('--no-open')) return; const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [u]]; spawn(c, a, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => console.log('請自己打開瀏覽器，輸入 ' + u)).unref(); };

let html = '', bad = ''; const tabs = new Set(), tell = m => { for (const r of tabs) r.write(`data: ${JSON.stringify(m)}\n\n`); };
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.glb': 'model/gltf-binary', '.wkm': 'application/octet-stream', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4' };
// 開發時不要離線快取，否則改了看不到，所以拿掉安裝資訊
let busy = Promise.resolve(); const make = () => busy = busy.then(async () => { try { await build(OUT, { raw: true, sfx: null }); const h = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8').replace(/<link rel="manifest"[^>]*>/, ''); bad = ''; if (h !== html) { html = h; console.log(new Date().toLocaleTimeString() + ' 已重組'); tell({ reload: 1 }); } else tell({ ok: 1 }); } catch (e) { bad = e.message; console.error(bad); tell({ bad }); } });
const page = show => (html || '<!doctype html><meta charset="utf-8"><body>').replace(/<\/body>\s*<\/html>\s*$|$/, m => `<script>window.PANEL=${JSON.stringify({ show, bad, PLANETS, STARS, CRAFT }).replace(/</g, '\\u003c')};PANEL.VIEW={${Object.entries(VIEW).map(([k, f]) => `${k}:${f}`).join(',')}}</script><script src="/panel.js"></script>` + m);
const load = () => { try { return JSON.parse(fs.readFileSync(JSONF, 'utf8')); } catch { return {}; } };
const save = d => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(JSONF, JSON.stringify(d, null, 1) + '\n'); const L = ['# 展示間評語', '', '由 `node tools/play.mjs --show` 自動產生。Claude：先做「改」與「丟」，做完把該項從 `review.json` 刪掉。']; for (const [k, w] of Object.entries(WORD)) { const a = Object.entries(d).filter(e => e[1].v === k); if (a.length) L.push('', `## ${w}`, ...a.map(([id, r]) => `- ${r.group}・${r.name}（\`${id}\`）${r.note ? '：' + r.note : ''}`)); } const n = Object.entries(d).filter(e => !e[1].v && e[1].note); if (n.length) L.push('', '## 只有備註', ...n.map(([id, r]) => `- ${r.group}・${r.name}（\`${id}\`）：${r.note}`)); fs.writeFileSync(MD, L.join('\n') + '\n'); };

const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0], send = (c, t, b) => { r.writeHead(c, { 'content-type': t, 'cache-control': 'no-store' }); r.end(b); };
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(q.headers.host)) return send(403, 'text/plain', '');
  if (p === '/') return send(200, 'text/html; charset=utf-8', page(false));
  if (p === '/show') { if (!q.url.includes('start=0')) { r.writeHead(302, { location: '/show?start=0' }); return r.end(); } return send(200, 'text/html; charset=utf-8', page(true)); }
  if (p === '/panel.js') return send(200, 'text/javascript; charset=utf-8', fs.readFileSync(path.join(ROOT, 'tools/play-panel.js')));
  if (p === '/ping') return send(200, 'text/plain', 'worldkiln');
  if (p === '/live') { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write('\n'); tabs.add(r); return q.on('close', () => tabs.delete(r)); }
  if (p === '/review' && q.method === 'GET') return send(200, 'application/json', JSON.stringify(load()));
  if (p === '/review' && q.method === 'POST') { // 只收自己網頁送來的，別的網站不能偷寫
    if (q.headers.origin !== `http://${q.headers.host}`) return send(403, 'text/plain', ''); let b = ''; q.on('data', d => { b += d; if (b.length > 1e5) q.destroy(); });
    return q.on('end', () => { try { const o = JSON.parse(b), s = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n), d = load(), id = s(o.id, 40); if (!/^[\w:-]+$/.test(id) || id === '__proto__') throw 0; const x = { group: s(o.group, 20), name: s(o.name, 40), v: WORD[o.v] ? o.v : '', note: s(o.note, 500) }; if (x.v || x.note) d[id] = x; else delete d[id]; save(d); send(200, 'application/json', '{}'); } catch { send(400, 'text/plain', ''); } });
  }
  const f = /^\/((?:sfx|fonts|models|music)\/)?([\w.-]+)$/.exec(p), at = f && path.join(f[1] === 'sfx/' ? ROOT : OUT, f[1] || '', f[2]), ty = at && TYPE[path.extname(at)]; if (ty && fs.existsSync(at)) return send(200, ty, fs.readFileSync(at));
  send(p === '/favicon.ico' ? 204 : 404, 'text/plain', '');
});
server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') throw e; const ours = await fetch(URL0 + 'ping').then(r => r.text()).catch(() => '') === 'worldkiln';
  if (ours) { console.log('已經在執行了，直接打開網頁。'); open(URL0 + first); setTimeout(() => process.exit(0), 500); } else { console.error(`連接埠 ${PORT} 被別的程式占用。請關掉它，或設定環境變數 PORT 換一個號碼。`); process.exit(1); }
});
server.listen(PORT, 'localhost', () => {
  make(); let t; fs.watch(SRC, { recursive: true }, () => { clearTimeout(t); t = setTimeout(make, 120); }); fs.watchFile(path.join(ROOT, 'tools/play-panel.js'), { interval: 1000 }, () => tell({ reload: 1 }));
  console.log(`遊戲：${URL0}\n展示間：${URL0}show\n改了 src/ 會自動重新整理。要結束就關掉這個視窗，或按 Ctrl+C。`); open(URL0 + first);
});
