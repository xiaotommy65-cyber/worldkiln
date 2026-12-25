// 確認公開網站真的換新了：npm run live -- [網址]
// 在本機組裝同一份程式，逐檔比對網站上的內容（含錄音），全部一樣才算。還沒換好就等，超過時限就列出哪些檔案不同並回傳失敗。
// 本機的程式要和 main 相同；GitHub 上線流程的最後一步也跑這支。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, build } from './build.mjs';

const SITE = (process.argv[2] || 'https://xiaotommy65-cyber.github.io/worldkiln/').replace(/\/?$/, '/'), LIMIT = +(process.env.LIVE_WAIT || 600) * 1000, t0 = Date.now();
const dir = path.join(ROOT, '.cache', 'live');
await build(dir);
const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(dir, path.join(e.parentPath, e.name)).replaceAll('\\', '/'));
// 網址加上時間，避開快取（網站前面有一層會留十分鐘的快取）
const same = async f => {
  try {
    const r = await fetch(`${SITE}${f}?live=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(30000) });
    return r.ok && Buffer.from(await r.arrayBuffer()).equals(fs.readFileSync(path.join(dir, f)));
  } catch {
    return false;
  }
};
const secs = () => Math.round((Date.now() - t0) / 1000);
// sw.js 裡有整版的雜湊，它換了才值得比其他檔案
while (!(await same('sw.js'))) {
  if (Date.now() - t0 > LIMIT) { console.error(`等了 ${secs()} 秒，網站還是舊版：${SITE}`); process.exit(1); }
  await new Promise(r => setTimeout(r, 10000));
}
let bad = files;
for (let i = 0; i < 4 && bad.length; i++) {
  if (i) await new Promise(r => setTimeout(r, 5000));
  const q = [...bad], left = [];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let f; (f = q.pop()); ) if (!(await same(f))) left.push(f); }));
  bad = left;
}
if (bad.length) { console.error(`網站有 ${bad.length} 個檔案和本機不同：${bad.slice(0, 8).join('、')}`); process.exit(1); }
console.log(`網站已換新，${files.length} 個檔案全部相同（等了 ${secs()} 秒）：${SITE}`);
