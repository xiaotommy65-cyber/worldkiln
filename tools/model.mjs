// 把 .glb 烤成遊戲用的 .wkm：邊線資料先算好、相同的點併掉，檔案小、載入快，遊戲也不必多下載讀檔器。
// 用法：node tools/model.mjs 飛船.glb --slot ship              換掉內建造型：大小與中心自動對齊
//       node tools/model.mjs 太空站.glb --size 1               擺在太空的：最長那一邊多長
//       加 --turn 0,180,0 轉方向（預設就是這個：glTF 朝 +Z，遊戲朝 -Z）；第二個檔名是輸出位置，預設放進 models/
// 轉完在 src/data/models.ts 的 MODELS 加一筆。材質、關節、槍口與噴口的命名規則也寫在那裡。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { ROOT } from './build.mjs';

/** 讀檔與打包的程式和遊戲共用同一份（src/js/gltf.ts、wkm.ts），這裡只是搬到 Node 裡執行 */
export async function reader() {
  const out = path.join(ROOT, '.cache', 'model-reader.mjs');
  await createRequire(import.meta.url)('esbuild').build({
    stdin: { contents: "export * from './src/js/gltf';export * from './src/js/wkm';export * from './src/data/models';", resolveDir: ROOT },
    bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', tsconfigRaw: {},
    // core.ts 一載入就要瀏覽器，這裡只用到幾個數學工具
    plugins: [{ name: 'node', setup(b) { b.onLoad({ filter: /src[\\/]js[\\/]core\.ts$/ }, () => ({ contents: "export {Vector3 as V3} from 'three';export {clamp,lerp} from '../sim/math';", loader: 'ts', resolveDir: path.join(ROOT, 'src/js') })); } }],
  });
  globalThis.self ||= globalThis; // 讀檔器會找 self
  return import(pathToFileURL(out).href);
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const A = process.argv.slice(2), opt = k => { const i = A.indexOf('--' + k); return i < 0 ? undefined : A.splice(i, 2)[1]; };
  const slot = opt('slot'), size = opt('size'), turn = opt('turn'), [from, to] = A;
  const stop = t => { console.error(t); process.exit(1); };
  if (!from) stop('用法：node tools/model.mjs 模型.glb [輸出.wkm] [--slot ship] [--size 1] [--turn 0,180,0]');
  const R = await reader();
  if (slot && !(slot in R.SLOTS)) stop(`沒有 ${slot} 這個插槽。可用的：${Object.keys(R.SLOTS).join('、')}`);
  const S = R.SLOTS[slot] || { size: 1, at: [0, 0, 0], joints: 0 }, T = turn ? turn.split(',').map(Number) : [0, 180, 0];
  if (T.length !== 3 || !T.every(Number.isFinite) || (size && !(+size > 0))) stop('--turn 要三個角度，--size 要大於 0');
  const b = fs.readFileSync(from);
  try {
    const s = await R.readGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), { size: +size || S.size, at: S.at, turn: T }), data = R.encode(s);
    R.decode(data.buffer); // 自己先讀一次，讀得回來才寫出去
    const out = to || path.join(ROOT, 'models', path.basename(from).replace(/\.\w+$/, '').replace(/[^\w-]+/g, '-') + '.wkm');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
    const top = Math.max(...s.bone);
    console.log(`已寫出 ${path.relative(process.cwd(), out)}：${s.index.length / 3} 個三角形、${s.n} 個點、${(data.length / 1024).toFixed(0)} KB（原檔 ${(b.length / 1024).toFixed(0)} KB）`);
    console.log(`材質：${s.mats.join('、')}${s.rgba ? '，部分用自己的顏色' : ''}${s.image ? '與貼圖' : ''}；關節：${s.rigged ? '有' : '沒有'}；標記：${Object.keys(s.marks).join('、') || '沒有'}`);
    if (slot && top > S.joints) console.warn(`警告：${slot} 的關節只到 ${S.joints} 號，超過的會固定在機身上`);
    if (s.index.length > 90000) console.warn('警告：超過三萬個三角形，手機可能會變慢（內建機體約一萬八）');
  } catch (e) { stop('轉檔失敗：' + e.message); }
}
