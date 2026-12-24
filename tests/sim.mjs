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

const quiet = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : () => {} }), CAM = { x: 0, y: 0, z: 3.4 }, LOOK = { x: 0, y: 0, z: 0, w: 1 }, view = (focus, o) => ({ focus, warp: false, flight: false, ok: true, cam: CAM, look: LOOK, ship: { x: 0, y: -.12, z: 2.7 }, a: 1, yaw: 0, pit: 0, strafe: 0, dive: 0, tan: .47, aspect: 1.6, tall: false, ...o });
const battle = (p, integrity, on, tick, sec) => { const pilot = new Sim.Pilot(), log = { down: 0, tips: [], won: 0 }, taken = {}, F = new Sim.Squad(quiet({ tune: { damage: 1, foe: 1 }, pilot, tier: 2, playing: true, blade: false, duel: false, wells: [], get integrity() { return integrity; }, get downs() { return log.down; }, tip: s => log.tips.push(s), died: o => { if (!o.D.minor) log.down++; } }));
  const G = new Sim.Garrison(F, quiet({ on, taken, calm: true, system: () => p.star.y, won: () => log.won++ })); let t = 0; for (; t < sec && !log.won; t += 1 / 60) { F.step(1 / 60, 1 / 60, view(p)); tick(F, G, t, pilot); if (t > 5 && G.p) integrity = Math.min(integrity, 84); } return { F, G, log, pilot, t }; };
{ // 不開遊戲也能打完一場仗
  const s = S0.find(s => !s.home), y = s.y = Sim.planetsOf(s), held = Sim.fortOf(s, y), other = y.find(p => p !== held); let low = 1, bad = 0;
  const a = battle(other, 80, true, (F, G, t, P) => { low = Math.min(low, P.shield); if (F.list.some(o => !Number.isFinite(o.p.x + o.v.x + o.hp))) bad++; }, 60); ok(a.F.crew().length >= 3 && low < 1 && !bad, '敵人會出場、會打中玩家，數值不會壞掉', `場上 ${a.F.crew().length} 架，護盾最低 ${(low * 100).toFixed(0)}%`);
  const b = battle(held, 100, true, (F, G, t, P) => { P.shield = 1; P.stun = 0; if (t > 6 && F.list.length) F.hurt(F.list[(t * 7 | 0) % F.list.length], 12); }, 400); ok(b.log.won === 1 && b.G.port.taken[held.key] === 1, '駐軍三波加旗艦可以從頭打到攻破', `${b.t.toFixed(0)} 秒，擊落 ${b.log.down} 架`);
  const c = battle(other, 100, true, () => {}, 20); ok(!c.F.list.length, '星球沒受傷時不會派兵'); }
{ // 飛行：貼地不穿地、放手會停、自動導航到得了
  const mk = () => { const G = new Sim.Glider(); G.pos.set(0, 0, 3); return G; }, C = o => ({ on: true, yaw: 0, pit: 0, roll: 0, mouse: [0, 0], look: [0, 0], back: false, fwd: false, side: 0, move: { x: 0, y: 0 }, run: 0, boost: false, auto: false, go: false, settle: false, still: false, dash: 0, slip: 0, slipV: { x: 0, y: 0, z: 0 }, ...o }), feel = { fly: 1, heavy: 1, assist: 1, calm: false, slow: 1, brake: 0 };
  const home = { pos: { x: 0, y: 0, z: 0 }, R: 1 }, far = { pos: { x: 60, y: 5, z: -40 }, R: 1.5 }, sky = (G, goal) => { const L = [home, far].map(b => ({ ...b, d: G.pos.distanceTo(b.pos) - b.R })).sort((a, b) => a.d - b.d), n = L[0], D = G.pos.distanceTo(far.pos); return { near: n, local: n.d < 60 * n.R ? n : null, solid: true, un: n.R, suns: [], far: 1e9, goal: goal && { way: new Sim.Vec3().subVectors(far.pos, G.pos).normalize(), D, R: far.R, local: true, near: n.R === far.R, belt: false }, loading: false, slow: d => d, seek: () => null, solids() {} }; };
  const G = mk(); let lo = 9; for (let i = 0; i < 3600; i++) { G.step(1 / 60, C({ fwd: true }), sky(G), feel); lo = Math.min(lo, G.pos.length()); } ok(lo >= Sim.FLOOR - 1e-9 && G.pos.length() < 2 && G.low > .5, '對著星球一直飛：自動貼地繞行，不會穿進地面', `最低 ${lo.toFixed(3)}`);
  for (let i = 0; i < 300; i++) G.step(1 / 60, C({ back: true }), sky(G), feel); ok(G.speed < .01, '煞車會停下來', G.speed.toFixed(4));
  const H = mk(); let t = 0, there = false; for (; t < 60 && !there; t += 1 / 60) there = H.step(1 / 60, C({ auto: true, go: true }), sky(H, true), feel); ok(there, '自動導航會繞過星球抵達目的地', t.toFixed(1) + ' 秒'); }
{ // 衛星：打碎之後一定砸得到星球（十四塊裡朝外的那幾塊會擦過去，不留坑）
  const p = S0.flatMap(s => Sim.planetsOf(s).map((p, i) => [p, Sim.moonsOf(p, i)])).find(x => x[1].length)[1], M = new Sim.Moon(p[0]); M.place(CAM, 3.4, false, { x: .9, y: .36, z: .24 }); const far = M.p.length(); M.st = 'orbit'; for (let i = 0; i < 600; i++) M.orbit(1 / 60); const W = { pos: CAM, look: LOOK, speed: 0 }; M.shatter(W); let hit = 0, n = 0, t = 0, end = false, r = 0;
  for (; t < 20 && !end; t += 1 / 60) { M.fall(1 / 60, W); end = M.land({ playing: true, crash: w => { hit++; r = w.length(); }, shard: () => n++, trail() {} }); } ok(far > 3 && hit === 1 && n > 3 && r < 1.2 && end, '衛星打碎後沿弧線砸在地面，碎片各自落地', `${t.toFixed(1)} 秒，${n} 塊，撞擊 ${hit} 次，高度 ${r.toFixed(2)}`); }
console.log(`結果：${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
