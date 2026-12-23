// 組裝 index.html：把 src/ 的程式、著色器、樣式拼回單一離線檔案。
// 用法：node tools/build.mjs           組裝一次
//       node tools/build.mjs --watch   存檔就自動重組（重新整理網頁即可看到）
//       node tools/build.mjs --check   只檢查 index.html 是否為最新，不寫檔
//       node tools/build.mjs --pwa     另外產生 pwa/，整個資料夾放上任何 https 網站，就能安裝成 App 並離線遊玩
// 規則：src/js/*.js 依檔名順序串接，共用同一個作用域；`/*@glsl 檔名*/` 會換成 src/shaders/ 裡的內容，
//       著色器內可用 ${NOISE}、${RAMP}、${UNI} 等 JS 常數。
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'index.html');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
// 組裝前先檢查語法，直接指出是哪個檔案哪一行；最後再整包檢查一次，抓出不同檔案重複宣告同一個名字
const lint = (code, file) => { try { new vm.Script(`(async()=>{${code}\n})`, { filename: file }); } catch (e) { throw new Error(`語法錯誤：${e.message}\n${String(e.stack).split('\n').slice(0, 1)[0]}`); } return code; };
export function build(head = '') {
  const all = new Set(fs.readdirSync(path.join(SRC, 'shaders'))), used = new Set();
  const js = lint(fs.readdirSync(path.join(SRC, 'js')).filter(f => f.endsWith('.js')).sort().map(f => lint(read('js/' + f), 'src/js/' + f).replace(/\/\*@glsl ([\w.-]+)\*\//g, (_, n) => {
    if (!all.has(n)) throw new Error(`src/js/${f} 引用了不存在的著色器 ${n}`);
    used.add(n); const s = read('shaders/' + n); if (s.includes('`')) throw new Error(`src/shaders/${n} 不能含有反引號`); return s;
  })).join(''), '整包');
  const spare = [...all].filter(n => !used.has(n)); if (spare.length) throw new Error('沒有用到的著色器：' + spare.join('、'));
  // 介面用到、但內嵌字體沒有的字，會變成系統字體而顯得突兀
  const css = read('vendor/fonts.css'), have = new Set(css.slice(css.lastIndexOf('/*chars:'))), miss = new Set([...(js + read('index.html')).replace(/\/\*[\s\S]*?\*\/|\/\/ .*/g, '')].filter(c => c > '\x7f' && !have.has(c)));
  if (miss.size) console.warn('內嵌字體缺少：' + [...miss].join('') + '。請重跑 tools/bundle-fonts.py');
  return read('index.html').replace('<!--@pwa-->\n', () => head).replace(/<!--@include ([\w./-]+)-->/g, (_, f) => read(f)).replace('<!--@scripts-->', () => js);
}
// 網站版：同一份遊戲，加上安裝資訊與離線快取。快取名稱取自內容雜湊，內容一變使用者就會拿到新版
export function pwa(dir = path.join(ROOT, 'pwa')) {
  const P = path.join(SRC, 'pwa'), html = build(read('pwa/head.html')), pics = fs.readdirSync(P).filter(f => f.endsWith('.png')), man = read('pwa/manifest.webmanifest');
  const h = crypto.createHash('sha256').update(html).update(man); pics.forEach(f => h.update(fs.readFileSync(path.join(P, f))));
  fs.mkdirSync(dir, { recursive: true }); for (const f of pics) fs.copyFileSync(path.join(P, f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, 'index.html'), html); fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), man);
  fs.writeFileSync(path.join(dir, 'sw.js'), read('pwa/sw.js').replace("'@version'", JSON.stringify(h.digest('hex').slice(0, 12))).replace("'@files'", JSON.stringify(['./', 'manifest.webmanifest', ...pics]).slice(1, -1)));
  return dir;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const make = () => { try { const h = build(), same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === h; if (process.argv.includes('--check')) { console.log(same ? 'index.html 是最新的' : 'index.html 與 src/ 不一致，請執行 node tools/build.mjs'); process.exitCode = same ? 0 : 1; } else if (!same) { fs.writeFileSync(OUT, h); console.log(`${new Date().toLocaleTimeString()} 已組裝 index.html，${(h.length / 1024).toFixed(0)} KB`); } } catch (e) { console.error(e.message); process.exitCode = 1; } };
  make(); if (process.argv.includes('--pwa')) console.log('已產生網站版 ' + pwa()); if (process.argv.includes('--watch')) { let t; fs.watch(SRC, { recursive: true }, () => { clearTimeout(t); t = setTimeout(make, 80); }); console.log('監看 src/ 中，Ctrl+C 結束'); }
}
