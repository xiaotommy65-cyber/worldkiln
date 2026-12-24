// 純邏輯的測試：在 Node 裡直接跑，沒有瀏覽器、沒有顯示卡，幾秒就好。用法：node tests/sim.mjs
import vm from 'node:vm'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), esbuild = createRequire(import.meta.url)('esbuild');
let pass = 0, fail = 0; const ok = (c, name, info = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  → ' + info : ''}`); };
// 只給 JavaScript 本身的東西：程式一碰到 window、document、THREE 就會當場出錯
const load = () => { const out = esbuild.buildSync({ stdin: { contents: "export * from './src/sim/index';export * from './src/sim/check';", resolveDir: ROOT }, bundle: true, write: false, format: 'iife', globalName: 'Sim', tsconfigRaw: {}, metafile: true }); return { Sim: vm.runInNewContext(out.outputFiles[0].text + ';Sim', {}), files: Object.keys(out.metafile.inputs) }; };
const { Sim, files } = load();
ok(files.every(f => /^(src\/(sim|data)\/|<stdin>)/.test(f)), '純邏輯沒有引用任何外部程式（包括 Three.js）', files.length - 1 + ' 個檔');
{ const code = files.filter(f => f.startsWith('src/')).map(f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')).join('\n'), m = code.match(/\b(THREE|document|window|localStorage|requestAnimationFrame|innerWidth|navigator)\b/); ok(!m, '純邏輯沒有出現任何畫面或瀏覽器的名稱', m?.[0] || ''); }
ok(Sim.checkData(Sim.PLANETS, Sim.EVENTS).length === 0, '星球與事件資料沒有寫錯', Sim.checkData(Sim.PLANETS, Sim.EVENTS).join('、'));

const starsNear = S => { const L = []; for (let l = 0; l < 8; l++) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -1; k <= 1; k++) { const c = S.LV[l].S, H = S.HOME; S.cellStars(l, Math.floor(H.x / c) + i, S.LV[l].flat ? 0 : Math.floor(H.y / c) + k, Math.floor(H.z / c) + j, L); if (S.LV[l].flat) break; } return L; };
const S0 = starsNear(Sim), before = S0.map(s => Sim.planetsOf(s));

{ // 坑洞與傷害：沒有顯示卡，用固定的人口分布就能算
  const F = new Sim.CraterField(), b = new Uint8Array(Sim.DW * Sim.DH * 4).fill(128), total = 8e9; F.popK = total / F.field(b, 0, 1);
  const g = { integrity: 100, alive: total, total }, r = F.stamp({ x: 0, y: 0, z: 1 }, { r: .3 }), o = Sim.settle(g, r, 0, 1);
  ok(r.kill > 0 && r.area > 0 && r.deep > 0, '沒有畫面也能算出坑洞面積、深度與死亡人數', `${(r.kill / 1e6).toFixed(0)} 百萬人`); ok(g.integrity < 100 && g.alive === total - r.kill && Math.abs(o.killed - r.kill) < 1, '傷害結算扣掉完整度與人口', g.integrity.toFixed(1) + '%');
  Sim.settle(g, r, 1e4, 1); ok(g.integrity === 0 && g.alive === 0, '完整度歸零時沒有人生還'); ok(F.scarAt({ x: 0, y: 0, z: 1 })[1] > 0 && F.scarAt({ x: 0, y: 0, z: -1 })[1] === 0, '坑只在被打中的那一面');
  const z = Sim.packScar(F.snapshot()), u = Sim.unpackScar(z), a = F.snapshot(); ok(u.data.every((v, i) => v === a.data[i]), '傷痕圖壓縮再解開完全一樣', `${(z.length / 1024).toFixed(0)} KB`); }

{ // 加 100 種星球、100 個事件：只動資料，引擎一行都不改
  const { Sim: X } = load(), base = ['terra', 'lava', 'ice', 'rock', 'gas'], when = ['damage', 'arrive', 'stay'], acts = ['crater', 'wave', 'light', 'shake', 'spark', 'smoke', 'rocks', 'sound'];
  const P = Array.from({ length: 100 }, (_, i) => ({ ...X.PLANETS[i % 8], id: 'new' + i, name: '新星球' + i, surface: i % 8, from: { [base[i % 5]]: .05 }, tough: 1 + i % 3 })), E = Array.from({ length: 100 }, (_, i) => ({ id: 'ev' + i, when: when[i % 3], planets: ['new' + i], need: when[i % 3] === 'stay' ? 2 : 8, steps: [{ do: acts[i % 8], n: 3, gap: .1, with: { count: { from: 1, to: 9 } } }] }));
  X.TYPES.push(...P); X.PLANETS.push(...P); X.EVENTS.push(...E); const bad = X.checkData(X.PLANETS, X.EVENTS, [...acts, 'fault', 'fountain', 'shell', 'rain', 'storm', 'surge', 'chime', 'blackout']); ok(!bad.length, '100 種新星球、100 個新事件通過資料檢查', bad.slice(0, 3).join('、'));
  const S = starsNear(X), after = S.map(s => X.planetsOf(s)), seen = new Map(); after.flat().forEach(p => p.type >= 8 && seen.set(p.type, p)); ok(seen.size === 100, '100 種新星球都在銀河裡生成得出來', `${S.length} 個恆星系、${after.flat().length} 顆行星`);
  ok(before.every((y, i) => y.every((p, k) => p.type < 5 || after[i][k].type === p.type)), '加了新星球，原本的海洋星、結晶星、都市星一顆都沒變'); ok(S0.every((s, i) => X.planetsOf(S[i], k => before[i][k].type).every((p, k) => p.type === before[i][k].type && p.R === before[i][k].R)), '已經打過的星球（存檔裡有型態）維持原樣');
  let ran = 0; for (const [, p] of seen) { const hit = [], G = new X.EventEngine(X.EVENTS, { hit: () => ({ x: 0, y: 0, z: 1 }), act: (n, at, a) => hit.push([n, a.count]), begin() {} }); G.update(.016, p, () => true); for (let t = 0; t < 3; t += .05) { if (t < .1) G.feel(9); G.update(.05, p, () => true); } if (hit.length === 3 && hit[0][1] === 1 && hit[2][1] === 9) ran++; } ok(ran === 100, '100 個新事件都會觸發，步驟次數與參數變化正確', ran);
}
console.log(`結果：${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
