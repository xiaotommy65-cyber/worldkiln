// 組裝 index.html：把 src/ 的程式、著色器、樣式拼回單一離線檔案。
// 用法：node tools/build.mjs           組裝一次
//       node tools/build.mjs --watch   存檔就自動重組（重新整理網頁即可看到）
//       node tools/build.mjs --check   只檢查 index.html 是否為最新，不寫檔
//       加 --raw 組出未壓縮的版本到 index.raw.html（除錯用，不進版本庫）
//       node tools/build.mjs --pwa     另外產生 pwa/，整個資料夾放上任何 https 網站，就能安裝成 App 並離線遊玩
// 規則：src/js/*.ts 依檔名順序串接，共用同一個作用域；`/*@glsl 檔名*/` 會換成 src/shaders/ 裡的內容，
//       著色器內可用 ${NOISE}、${RAMP}、${UNI} 等 JS 常數。
// 成品用 esbuild 壓縮 JS 與 CSS，需要先 npm ci。著色器在樣板字串裡，esbuild 不會動它的換行與 #define。
// esbuild 的版本要鎖死：版本不同，壓縮結果可能不同，--check 就會說不一致。
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const LIMIT = 2_000_000; // 單檔體積門檻（位元組），超過就警告
export const esbuild = (() => { try { return createRequire(import.meta.url)('esbuild'); } catch { return null; } })();
const minify = (code, loader) => {
  if (!esbuild) throw new Error('缺少 esbuild，無法壓縮成品。請先在專案資料夾執行 npm ci');
  // target 用 esnext：只壓縮，不改寫語法。charset 用 utf8：中文不要變成 \u 跳脫碼
  const opt = { loader, minify: true, target: 'esnext', charset: 'utf8', legalComments: 'inline', tsconfigRaw: {} };
  return esbuild.transformSync(code, loader === 'ts' ? { ...opt, format: 'esm' } : opt).code.trim();
};
// 著色器瘦身：拿掉註解與多餘空白。# 開頭的行與 ${…} 前後要保留換行；「- -」「+ +」中間的空白不能省
const squeeze = s => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').split(/\n|(\$\{\w+\})/).filter(l => l && l.trim()).map(l => /^\s*#|^\$\{/.test(l) ? '\n' + l.trim() + '\n' : l.trim().replace(/\s+/g, ' ').replace(/ ?([{}()[\];,=*/<>!&|?:]) ?/g, '$1').replace(/([\w.)\]]) ([+-]) (?![+-])/g, '$1$2') + ' ').join('').replace(/ ?\n+/g, '\n').replace(/([;{},(]) /g, '$1');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'index.html');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
// 拿掉 TypeScript 的型別，變回瀏覽器看得懂的 JS；型別對不對由 npm run types 檢查
const plain = code => esbuild ? esbuild.transformSync(code, { loader: 'ts', target: 'esnext', charset: 'utf8', legalComments: 'inline', tsconfigRaw: {} }).code : code;
// 組裝前先檢查語法，直接指出是哪個檔案哪一行；最後再整包檢查一次，抓出不同檔案重複宣告同一個名字
const lint = (code, file) => { try { new vm.Script(`(async()=>{${plain(code)}\n})`, { filename: file }); } catch (e) { throw new Error(`語法錯誤：${e.message}\n${String(e.stack).split('\n').slice(0, 1)[0]}`); } return code; };
// 純邏輯（src/sim 與 src/data）是正規的模組，先打包成一個叫 Sim 的物件，放在最前面
export const engine = () => {
  if (!esbuild) throw new Error('缺少 esbuild。請先在專案資料夾執行 npm ci');
  return esbuild.buildSync({ entryPoints: [path.join(SRC, 'sim/index.ts')], bundle: true, write: false, format: 'iife', globalName: 'Sim', target: 'esnext', charset: 'utf8', legalComments: 'none', tsconfigRaw: {} }).outputFiles[0].text;
};
// raw：不壓縮，給展示間與除錯用；sizes：傳入空物件，會填上各部分的位元組數
export function build(head = '', { raw = false, sizes = null } = {}) {
  const all = new Set(fs.readdirSync(path.join(SRC, 'shaders'))), used = new Set(); let glsl = 0;
  const sim = engine(), js = sim + lint(fs.readdirSync(path.join(SRC, 'js')).filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts')).sort().map(f => lint(read('js/' + f).replace(/^export \{\};.*\n/, ''), 'src/js/' + f).replace(/\/\*@glsl ([\w.-]+)\*\//g, (_, n) => {
    if (!all.has(n)) throw new Error(`src/js/${f} 引用了不存在的著色器 ${n}`);
    used.add(n); const s = read('shaders/' + n); if (s.includes('`')) throw new Error(`src/shaders/${n} 不能含有反引號`); const t = raw ? s : squeeze(s); glsl += Buffer.byteLength(t); return t;
  })).join(''), '整包');
  const spare = [...all].filter(n => !used.has(n)); if (spare.length) throw new Error('沒有用到的著色器：' + spare.join('、'));
  // 介面用到、但內嵌字體沒有的字，會變成系統字體而顯得突兀
  const css = read('vendor/fonts.css'), have = new Set(css.slice(css.lastIndexOf('/*chars:'))), miss = new Set([...(js + read('index.html')).replace(/\/\*[\s\S]*?\*\/|\/\/ .*/g, '')].filter(c => c > '\x7f' && !have.has(c)));
  if (miss.size) console.warn('內嵌字體缺少：' + [...miss].join('') + '。請重跑 tools/bundle-fonts.py');
  const code = raw ? plain(js) : minify(js, 'ts'), part = {}, bytes = s => Buffer.byteLength(s);
  const html = read('index.html').replace('<!--@pwa-->\n', () => head).replace(/<!--@include ([\w./-]+)-->/g, (_, f) => part[f] = !raw && f.endsWith('.css') ? minify(read(f), 'css') : read(f)).replace('<!--@scripts-->', () => code);
  if (sizes) {
    const three = bytes(part['vendor/three.js']), fonts = bytes(part['vendor/fonts.css']);
    const css = Object.entries(part).reduce((n, [f, s]) => n + (f.endsWith('.css') && !f.startsWith('vendor/') ? bytes(s) : 0), 0), game = bytes(code) - glsl;
    Object.assign(sizes, { 'Three.js': three, '遊戲程式': game, '字型': fonts, '著色器': glsl, '樣式': css, '頁面骨架': bytes(html) - three - bytes(code) - fonts - css, '合計': bytes(html) });
  }
  return html;
}
export function report(sizes) {
  const total = sizes['合計'];
  console.log('體積：' + Object.entries(sizes).map(([k, n]) => `${k} ${(n / 1000).toFixed(0)} KB`).join('、'));
  if (total > LIMIT) console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : '警告：'}成品 ${(total / 1e6).toFixed(2)} MB，超過 ${LIMIT / 1e6} MB 門檻`);
}
// 網站版：同一份遊戲，加上安裝資訊與離線快取。快取名稱取自內容雜湊，內容一變使用者就會拿到新版
export function pwa(dir = path.join(ROOT, 'pwa'), S = path.join(ROOT, 'sfx')) {
  const P = path.join(SRC, 'pwa'), html = build(read('pwa/head.html')), pics = fs.readdirSync(P).filter(f => f.endsWith('.png')), man = read('pwa/manifest.webmanifest');
  // 錄音只給網站版：放在專案根目錄的 sfx/，不算進單檔的體積，單檔版照舊用合成音
  const snd = fs.existsSync(S) ? fs.readdirSync(S).filter(f => /^[a-z0-9_]+\.(ogg|m4a)$/.test(f)).sort() : [];
  const h = crypto.createHash('sha256').update(html).update(man); pics.forEach(f => h.update(fs.readFileSync(path.join(P, f)))); snd.forEach(f => h.update(f).update(fs.readFileSync(path.join(S, f))));
  fs.mkdirSync(dir, { recursive: true }); for (const f of pics) fs.copyFileSync(path.join(P, f), path.join(dir, f));
  fs.rmSync(path.join(dir, 'sfx'), { recursive: true, force: true }); if (snd.length) fs.mkdirSync(path.join(dir, 'sfx')); for (const f of snd) fs.copyFileSync(path.join(S, f), path.join(dir, 'sfx', f));
  fs.writeFileSync(path.join(dir, 'index.html'), html); fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), man);
  fs.writeFileSync(path.join(dir, 'sw.js'), read('pwa/sw.js').replace("'@version'", JSON.stringify(h.digest('hex').slice(0, 12))).replace("'@files'", JSON.stringify(['./', 'manifest.webmanifest', ...pics]).slice(1, -1)).replace("'@sounds'", JSON.stringify(snd.map(f => 'sfx/' + f)).slice(1, -1)));
  return dir;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const make = () => { try { const sizes = {}, h = build('', { sizes }), same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === h; if (process.argv.includes('--check')) { console.log(same ? 'index.html 是最新的' : 'index.html 與 src/ 不一致，請執行 node tools/build.mjs'); process.exitCode = same ? 0 : 1; } else if (!same) { fs.writeFileSync(OUT, h); console.log(`${new Date().toLocaleTimeString()} 已組裝 index.html`); } report(sizes); } catch (e) { console.error(e.message); process.exitCode = 1; } };
  make(); if (process.argv.includes('--raw')) { fs.writeFileSync(path.join(ROOT, 'index.raw.html'), build('', { raw: true })); console.log('已產生未壓縮版 index.raw.html'); }
  if (process.argv.includes('--pwa')) console.log('已產生網站版 ' + pwa()); if (process.argv.includes('--watch')) { let t; fs.watch(SRC, { recursive: true }, () => { clearTimeout(t); t = setTimeout(make, 80); }); console.log('監看 src/ 中，Ctrl+C 結束'); }
}
