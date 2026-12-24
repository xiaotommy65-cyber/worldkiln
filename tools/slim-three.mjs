// 把 Three.js 內建材質裡用不到的著色器文字清空（約 115 KB）。遊戲只用 ShaderMaterial 與 MeshBasicMaterial，
// 但 Three.js 會把全部內建材質的著色器一起打包。build.mjs 組裝時自動呼叫。
// 之後若要用其他內建材質（例如 MeshStandardMaterial），把它的著色器名稱加進 KEEP。
const KEEP = ['meshbasic', 'background', 'depth'];
export function slim(js) {
  const at = js.indexOf('const ShaderChunk = {'), end = js.indexOf('};', at);
  if (at < 0) throw new Error('找不到 Three.js 的著色器清單，請檢查 slim-three.mjs 是否要配合新版本調整');
  const vars = Object.fromEntries([...js.slice(at, end).matchAll(/(\w+): ([\w$]+)/g)].map(m => [m[1], m[2]]));
  // 每個變數的字串在檔案裡的位置
  const find = v => {
    const m = new RegExp('^(?:var|const) ' + v.replace(/\$/g, '\\$') + ' = ("(?:[^"\\\\]|\\\\.)*");', 'm').exec(js);
    return m && [m.index + m[0].length - m[1].length - 1, m[1]];
  };
  const used = new Set(), walk = n => {
    if (used.has(n) || !vars[n]) return;
    used.add(n);
    for (const m of (find(vars[n])?.[1] || '').matchAll(/#include <(\w+)>/g)) walk(m[1]);
  };
  for (const n in vars) if (KEEP.some(k => n === k + '_vert' || n === k + '_frag')) walk(n);
  // Three.js 組裝每個著色器時會直接取用的段落（色彩轉換、色調映射），不在 #include 裡
  for (const m of js.matchAll(/ShaderChunk(?:\.(\w+)|\[ '(\w+)' \])/g)) if (!/_(vert|frag)$/.test(m[1] || m[2])) walk(m[1] || m[2]);
  const cut = Object.keys(vars).filter(n => !used.has(n)).map(n => find(vars[n])).filter(Boolean).sort((a, b) => b[0] - a[0]);
  if (cut.length < 40) throw new Error('Three.js 的著色器幾乎沒有清掉，請檢查 slim-three.mjs');
  for (const [i, s] of cut) js = js.slice(0, i) + '""' + js.slice(i + s.length);
  return { js, cut: cut.length, kept: used.size };
}
