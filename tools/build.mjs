// 組裝 index.html：把 src/ 的程式、著色器、樣式拼回單一離線檔案。
// 用法：node tools/build.mjs           組裝一次
//       node tools/build.mjs --watch   存檔就自動重組（重新整理網頁即可看到）
//       node tools/build.mjs --check   只檢查 index.html 是否為最新，不寫檔
// 規則：src/js/*.js 依檔名順序串接，共用同一個作用域；`/*@glsl 檔名*/` 會換成 src/shaders/ 裡的內容，
//       著色器內可用 ${NOISE}、${RAMP}、${UNI} 等 JS 常數。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'index.html');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
export function build() {
  const all = new Set(fs.readdirSync(path.join(SRC, 'shaders'))), used = new Set();
  const js = fs.readdirSync(path.join(SRC, 'js')).filter(f => f.endsWith('.js')).sort().map(f => read('js/' + f).replace(/\/\*@glsl ([\w.-]+)\*\//g, (_, n) => {
    if (!all.has(n)) throw new Error(`src/js/${f} 引用了不存在的著色器 ${n}`);
    used.add(n); const s = read('shaders/' + n); if (s.includes('`')) throw new Error(`src/shaders/${n} 不能含有反引號`); return s;
  })).join('');
  const spare = [...all].filter(n => !used.has(n)); if (spare.length) throw new Error('沒有用到的著色器：' + spare.join('、'));
  return read('index.html').replace(/<!--@include ([\w./-]+)-->/g, (_, f) => read(f)).replace('<!--@scripts-->', () => js);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const make = () => { try { const h = build(), same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === h; if (process.argv.includes('--check')) { console.log(same ? 'index.html 是最新的' : 'index.html 與 src/ 不一致，請執行 node tools/build.mjs'); process.exitCode = same ? 0 : 1; } else if (!same) { fs.writeFileSync(OUT, h); console.log(`${new Date().toLocaleTimeString()} 已組裝 index.html，${(h.length / 1024).toFixed(0)} KB`); } } catch (e) { console.error(e.message); process.exitCode = 1; } };
  make(); if (process.argv.includes('--watch')) { let t; fs.watch(SRC, { recursive: true }, () => { clearTimeout(t); t = setTimeout(make, 80); }); console.log('監看 src/ 中，Ctrl+C 結束'); }
}
