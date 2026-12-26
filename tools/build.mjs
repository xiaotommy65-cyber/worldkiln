// 組裝網站版：把 src/ 打包成 dist/，整個資料夾放上任何 https 網站就能玩、能安裝成 App、能離線。
// 用法：node tools/build.mjs           組裝到 dist/
//       node tools/build.mjs --watch   存檔就自動重組
//       node tools/build.mjs --raw     不壓縮（除錯用）
//       node tools/build.mjs --single  另外產生 worldkiln.html：單一檔案、雙擊即玩，沒有錄音與安裝功能
// 檔名都帶內容雜湊，內容沒變檔名就不變，所以更新時玩家只下載變過的部分。
// 著色器（.frag .vert .glsl）當成模組 import；裡面的 ${名字} 會自動從 src/js/glsl.ts 接進來，GFX 從 core.ts。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { slim } from './slim-three.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIST = path.join(ROOT, 'dist');
const SRC = path.join(ROOT, 'src');
const LIMIT = 800_000; // 第一次開啟要下載的程式（壓縮前，不含 Three.js 與字型），超過就警告
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const list = (d, re) => fs.readdirSync(path.join(SRC, d)).filter(f => re.test(f)).map(f => d + '/' + f);
const bytes = s => Buffer.byteLength(s);
const sha = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 10);

const need = () => {
  try {
    return createRequire(import.meta.url)('esbuild');
  } catch {
    throw new Error('缺少 esbuild。請先在專案資料夾執行 npm ci');
  }
};

// 著色器瘦身：拿掉註解與多餘空白。# 開頭的行與 ${…} 前後要保留換行；「- -」「+ +」中間的空白不能省
const squeeze = s =>
  s
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')
    .split(/\n|(\$\{\w+\})/)
    .filter(l => l && l.trim())
    .map(l =>
      /^\s*#|^\$\{/.test(l)
        ? '\n' + l.trim() + '\n'
        : l
            .trim()
            .replace(/\s+/g, ' ')
            .replace(/ ?([{}()[\];,=*/<>!&|?:]) ?/g, '$1')
            .replace(/([\w.)\]]) ([+-]) (?![+-])/g, '$1$2') + ' ',
    )
    .join('')
    .replace(/ ?\n+/g, '\n')
    .replace(/([;{},(]) /g, '$1');

// models/、music/ 裡的檔案：'models/x.glb' → 帶雜湊的實際檔名與內容
const LOAD = { models: /^[\w-]+\.(glb|wkm)$/, music: /^[\w-]+\.(ogg|m4a|mp3)$/ };
const gather = dirs => {
  const out = new Map();
  for (const k in LOAD) {
    const d = dirs[k];
    if (d && fs.existsSync(d)) for (const f of fs.readdirSync(d).sort()) if (LOAD[k].test(f)) {
      const b = fs.readFileSync(path.join(d, f)), { name, ext } = path.parse(f);
      out.set(`${k}/${f}`, { to: `${k}/${name}-${sha(b)}${ext}`, b });
    }
  }
  return out;
};

const plugin = (raw, files) => ({
  name: 'worldkiln',
  setup(b) {
    b.onLoad({ filter: /\.(frag|vert|glsl)$/ }, a => {
      const text = fs.readFileSync(a.path, 'utf8'), names = [...new Set([...text.matchAll(/\$\{(\w+)/g)].map(m => m[1]))];
      if (text.includes('`')) return { errors: [{ text: path.basename(a.path) + ' 不能含有反引號' }] };
      const from = f => JSON.stringify(path.join(SRC, 'js', f)), G = names.filter(n => n !== 'GFX');
      const head = (G.length ? `import {${G}} from ${from('glsl.ts')};` : '') + (names.includes('GFX') ? `import {GFX} from ${from('core.ts')};` : '');
      return { contents: `${head}export default \`${(raw ? text : squeeze(text)).replace(/\\/g, '\\\\')}\`;`, loader: 'js', resolveDir: path.dirname(a.path) };
    });
    b.onLoad({ filter: /src[\\/]js[\\/]files\.ts$/ }, () => ({ contents: `export const FILES=${JSON.stringify(Object.fromEntries([...files].map(([k, v]) => [k, v.to])))};`, loader: 'js' }));
    // GLTFLoader 自己帶一份它要用的 Three.js 零件：併進主要那份的話，每個玩家開場都要多下載，而多半用不到
    b.onResolve({ filter: /^three$/ }, a => (/[\\/]jsm[\\/](loaders|utils)[\\/]/.test(a.importer) ? { path: path.join(ROOT, 'node_modules/three/build/three.core.js'), suffix: '?gltf' } : undefined));
    // Three.js 自成一塊，只含用到的名稱：遊戲更新時玩家不必重新下載它
    b.onLoad({ filter: /src[\\/]js[\\/]three\.ts$/ }, () => {
      const code = list('js', /\.ts$/).map(read).join('\n'), names = [...new Set([...code.matchAll(/\bTHREE\.([A-Z]\w*)/g)].map(m => m[1]))].filter(n => n !== 'OrbitControls').sort();
      return { contents: `export {${names}} from 'three';export {OrbitControls} from 'three/addons/controls/OrbitControls.js';`, loader: 'js', resolveDir: path.join(SRC, 'js') };
    });
    b.onLoad({ filter: /three\.module\.js$/ }, a => ({ contents: slim(fs.readFileSync(a.path, 'utf8')).js, loader: 'js' }));
  },
});

const options = (raw, single, files) => ({
  entryPoints: { main: path.join(SRC, 'js/main.ts'), style: path.join(SRC, 'app.css'), ...(single ? {} : { three: path.join(SRC, 'js/three.ts') }) },
  bundle: true,
  write: false,
  metafile: true,
  outdir: DIST,
  format: 'esm',
  splitting: !single,
  minify: !raw,
  target: 'esnext',
  charset: 'utf8',
  legalComments: 'none',
  tsconfigRaw: {},
  logLevel: 'silent',
  absWorkingDir: ROOT,
  logOverride: { 'import-is-undefined': 'error' },
  entryNames: single ? '[name]' : '[name]-[hash]',
  chunkNames: 'part-[hash]',
  assetNames: '[ext]/[name]-[hash]',
  loader: { '.woff2': single ? 'dataurl' : 'file', '.webp': single ? 'dataurl' : 'file' },
  plugins: [plugin(raw, files)],
});

const pack = async (raw, single, files = new Map()) => {
  try {
    return await need().build(options(raw, single, files));
  } catch (e) {
    if (!e.errors) throw e;
    throw new Error(e.errors.map(x => `${x.location ? `${x.location.file}:${x.location.line}　` : ''}${x.text}`).join('\n'));
  }
};

// 介面用到、但內嵌字體沒有的字（給開發者看的錯誤訊息不算），會變成系統字體而顯得突兀；沒人用的著色器直接擋下
function check(meta) {
  const css = read('fonts/fonts.css'), have = new Set(css.slice(css.lastIndexOf('/*chars:')));
  const text = [...list('js', /\.ts$/), ...list('sim', /\.ts$/), ...list('data', /\.ts$/), 'index.html'].map(read).join('').replace(/\/\*[\s\S]*?\*\/|\/\/ .*/g, '').replace(/\b(Error|warn|bad)\((['`]).*?\2/g, '');
  const miss = new Set([...text].filter(c => c > '\x7f' && !have.has(c)));
  if (miss.size) console.warn('內嵌字體缺少：' + [...miss].join('') + '。請重跑 tools/bundle-fonts.py');
  const spare = fs.readdirSync(path.join(SRC, 'shaders')).filter(f => !meta.inputs['src/shaders/' + f]);
  if (spare.length) throw new Error('沒有用到的著色器：' + spare.join('、'));
}

/** 組裝網站版到 dir。sfx、models、music 是素材資料夾，給 null 就不放。回傳各部分的位元組數 */
export async function build(dir = DIST, { raw = false, sfx = path.join(ROOT, 'sfx'), models = path.join(ROOT, 'models'), music = path.join(ROOT, 'music') } = {}) {
  const extra = gather({ models, music }), r = await pack(raw, false, extra), out = r.metafile.outputs, name = f => path.relative(DIST, path.resolve(ROOT, f)).replaceAll('\\', '/');
  check(r.metafile);
  const files = new Map(r.outputFiles.map(f => [name(f.path), f.contents])), entry = k => Object.keys(out).find(f => out[f].entryPoint === k);
  // 從進入點往下找：first 是一開始就要的，其餘用到才抓
  const first = [], all = new Set(), walk = (f, now) => {
    if (all.has(f) && !(now && !first.includes(f))) return;
    all.add(f);
    if (now) first.push(f);
    for (const i of out[f].imports) if (out[i.path]) walk(i.path, now && i.kind !== 'dynamic-import');
  };
  const main = entry('src/js/main.ts'), css = entry('src/app.css');
  walk(main, true);
  walk(css, true);
  const fonts = first.filter(f => f.endsWith('.woff2')), html = read('index.html')
    .replace('<!--@head-->', () => [
      read('pwa/head.html').trim(),
      ...fonts.map(f => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${name(f)}">`),
      ...first.filter(f => f !== main && f.endsWith('.js')).map(f => `<link rel="modulepreload" href="${name(f)}">`),
      `<link rel="stylesheet" href="${name(css)}">`,
    ].join('\n'))
    .replace('<!--@main-->', () => `<script type="module" src="${name(main)}"></script>`);

  fs.rmSync(dir, { recursive: true, force: true });
  const put = (f, c) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), c);
  };
  for (const f of all) put(name(f), files.get(name(f)));
  const icons = list('pwa', /\.png$/).map(f => path.basename(f));
  for (const f of icons) put(f, fs.readFileSync(path.join(SRC, 'pwa', f)));
  put('fonts/OFL.txt', read('fonts/OFL.txt'));
  put('manifest.webmanifest', read('pwa/manifest.webmanifest'));
  // 錄音帶著內容的雜湊：沒換過的，更新時直接沿用玩家手上那份
  const sounds = [];
  if (sfx && fs.existsSync(sfx)) {
    fs.mkdirSync(path.join(dir, 'sfx'));
    for (const f of fs.readdirSync(sfx).sort()) if (/^[a-z0-9_]+\.(ogg|m4a)$/.test(f)) {
      const b = fs.readFileSync(path.join(sfx, f));
      put('sfx/' + f, b);
      sounds.push(`sfx/${f}?v=${sha(b)}`);
    }
  }
  for (const [k, { to, b }] of extra) {
    fs.mkdirSync(path.join(dir, path.dirname(k)), { recursive: true });
    put(to, b);
  }
  // 沒有 .glb 時不必把讀檔器存進離線快取；配樂太大，也只在播的時候抓
  const glb = [...extra.keys()].some(k => k.endsWith('.glb')), reader = f => Object.keys(out[f].inputs).some(i => /GLTFLoader|three\.core\.js\?gltf/.test(i));
  const shapes = [...extra].filter(([k]) => k.startsWith('models/')).map(([, v]) => v.to);
  const hashed = [...all].filter(f => glb || !reader(f)).map(name), plain = ['./', 'manifest.webmanifest', ...icons];
  const version = sha([html, read('pwa/manifest.webmanifest'), ...hashed, ...shapes, ...sounds, ...icons.map(f => sha(fs.readFileSync(path.join(SRC, 'pwa', f))))].join('\n'));
  put('index.html', html.replace('content="@version"', `content="${version}"`)); // 頁面靠它認出自己是不是最新的那一版
  put('sw.js', read('pwa/sw.js').replace("'@version'", `'${version}'`).replace("['@hashed']", JSON.stringify(hashed)).replace("['@files']", JSON.stringify(plain)).replace("['@models']", JSON.stringify(shapes)).replace("['@sounds']", JSON.stringify(sounds)));

  const size = f => files.get(name(f)).length, sum = L => L.reduce((n, f) => n + size(f), 0), three = [...all].find(f => Object.keys(out[f].inputs).some(i => i.endsWith('three.core.js')));
  return {
    遊戲程式: sum(first.filter(f => f.endsWith('.js') && f !== three)),
    用到才載: sum([...all].filter(f => !first.includes(f))),
    'Three.js': size(three),
    ...(shapes.length ? { 模型: [...extra].filter(([k]) => k.startsWith('models/')).reduce((n, [, v]) => n + v.b.length, 0) } : {}),
    字型: sum(fonts),
    樣式: size(css),
    頁面骨架: bytes(html),
  };
}

/** 精簡的單檔版：全部塞進一個 html，雙擊就能玩 */
export async function single({ raw = false } = {}) {
  const r = await pack(raw, true), get = x => r.outputFiles.find(f => f.path.endsWith(x)).text;
  return read('index.html')
    .replace('<!--@head-->', () => `<style>${get('.css')}</style>`)
    .replace('<!--@main-->', () => `<script type="module">${get('.js').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>`);
}

export function report(s) {
  console.log('體積：' + Object.entries(s).map(([k, n]) => `${k} ${(n / 1000).toFixed(0)} KB`).join('、'));
  if (s.遊戲程式 > LIMIT) console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : '警告：'}一開始要載的遊戲程式 ${(s.遊戲程式 / 1000).toFixed(0)} KB，超過 ${LIMIT / 1000} KB 門檻`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const has = k => process.argv.includes(k), raw = has('--raw');
  const make = async () => {
    try {
      report(await build(DIST, { raw }));
      if (has('--single')) fs.writeFileSync(path.join(ROOT, 'worldkiln.html'), await single({ raw }));
      console.log(`${new Date().toLocaleTimeString()} 已組裝 dist/${has('--single') ? ' 與 worldkiln.html' : ''}`);
    } catch (e) {
      console.error(e.message);
      process.exitCode = 1;
    }
  };
  await make();
  if (has('--watch')) {
    let t;
    fs.watch(SRC, { recursive: true }, () => {
      clearTimeout(t);
      t = setTimeout(make, 80);
    });
    console.log('監看 src/ 中，Ctrl+C 結束');
  }
}
