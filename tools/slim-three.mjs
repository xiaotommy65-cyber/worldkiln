// 把 Three.js 內建材質裡用不到的著色器文字清空。遊戲只用 ShaderMaterial 與 MeshBasicMaterial，
// 但 Three.js 會把全部內建材質的著色器一起打包（約 115 KB）。bundle-three.mjs 會自動呼叫；也可單獨執行。
// 之後若要用其他內建材質（例如 MeshStandardMaterial），把它的著色器名稱加進 KEEP，再重跑 bundle-three.mjs。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const KEEP = ['meshbasic', 'background', 'depth'];
export function slim(js) {
  const at = js.indexOf('{alphahash_fragment:'); if (at < 0) throw new Error('找不到 Three.js 的著色器清單，請檢查 slim-three.mjs 是否要配合新版本調整');
  const vars = Object.fromEntries([...js.slice(at + 1, js.indexOf('}', at)).matchAll(/(\w+):([\w$]+)/g)].map(m => [m[1], m[2]]));
  // 每個變數的字串在檔案裡的位置：名字=`…` 或 名字="…"
  const find = v => { const m = new RegExp('(?<![\\w$.])' + v.replace(/\$/g, '\\$') + '=(`(?:[^`\\\\]|\\\\[^])*`|"(?:[^"\\\\]|\\\\.)*")').exec(js); return m && [m.index + v.length + 1, m[1]]; };
  const used = new Set(), walk = n => { if (used.has(n) || !vars[n]) return; used.add(n); const f = find(vars[n]); if (f) for (const m of f[1].matchAll(/#include <(\w+)>/g)) walk(m[1]); };
  for (const n in vars) if (KEEP.some(k => n === k + '_vert' || n === k + '_frag')) walk(n);
  // Three.js 組裝每個著色器時會直接取用的段落（色彩轉換、色調映射），不在 #include 裡
  const obj = /([\w$]+)=$/.exec(js.slice(at - 40, at))[1];
  for (const m of js.matchAll(/(?<![\w$.])([\w$]+)\.(\w+)/g)) if (m[1] === obj && !/_(vert|frag)$/.test(m[2])) walk(m[2]);
  const cut = Object.keys(vars).filter(n => !used.has(n)).map(n => find(vars[n])).filter(f => f && f[1].length > 2).sort((a, b) => b[0] - a[0]);
  for (const [i, s] of cut) js = js.slice(0, i) + '""' + js.slice(i + s.length);
  return { js, cut: cut.length, kept: used.size };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const f = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/vendor/three.js'), a = fs.readFileSync(f, 'utf8'), r = slim(a);
  fs.writeFileSync(f, r.js); console.log(`清空 ${r.cut} 段、保留 ${r.kept} 段，${(a.length / 1000).toFixed(0)} → ${(r.js.length / 1000).toFixed(0)} KB`);
}
