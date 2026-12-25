// 繪圖成本與畫面對照：同一個場景交錯畫很多次取中位數，並逐像素比較兩個版本。改著色器或繪圖順序前後都要跑。
// 用法：node tools/cost.mjs [場景…] [--vs 舊版資料夾] [--parts]
//   --vs    資料夾裡要有舊的 index.html或 dist/（例：git worktree add /tmp/old HEAD，再到那裡組裝），會列出省了幾成、畫面差多少，並把兩張圖存到 .shots/cost/
//   --mech  改用機甲形態量（預設是星艦形態）
//   Q=high  環境變數，改用別的畫質量（預設標準；立體雲只有精緻才有）
//   --parts 逐一藏起場景裡的東西，看各佔多少
// 只有軟體渲染，絕對數字沒有意義，只看比例。預設一倍解析度，DPR=2 較慢但接近真機。一次只跑一個，其他工作會干擾結果。
import { start, ROOT, DIST } from '../tests/harness.mjs';
import fs from 'node:fs'; import path from 'node:path';
const av = process.argv.slice(2), at = av.indexOf('--vs'), old = at >= 0 ? path.resolve(av.splice(at, 2)[1]) : null, parts = av.includes('--parts'), mech = av.includes('--mech'), want = av.filter(a => !a.startsWith('--')), N = 7;
const SCENES = { orbit: '軌道', low: '低空', night: '夜面', battle: '轟炸中', pits: '滿地坑洞', pitlow: '坑洞低空', ocean: '海洋星低空', crystal: '結晶星低空', city: '都市星低空', gas: '氣態星低空', dwarf: '白矮星', belt: '小行星帶', foes: '交戰', fort: '旗艦戰', lance: '長槍蓄滿' };
const names = Object.keys(SCENES).filter(n => !want.length || want.includes(n)), DIR = path.join(ROOT, '.shots', 'cost'); fs.mkdirSync(DIR, { recursive: true });
// 亂數與時間都固定，開機後只跑固定的影格數就停住，兩個版本才會停在同一刻
const init = () => { let s = 1234567, vt = 0, n = 0; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(() => { let up = false; try { up = !!WORLDKILN; } catch { /* 還沒載入完 */ } if (up && ++n > 3) { window.parked = true; return; } f(vt += 1000 / 60); }); };
const open = async (root, foes) => { const g = await start({ query: `?q=${process.env.Q || 'mid'}&wear=${process.env.WEAR ?? 2}&foes=${foes ? 1 : 0}`, width: 393, height: 852, deviceScaleFactor: +process.env.DPR || 1, hasTouch: true, isMobile: true, root, init }); await g.page.waitForFunction(() => window.parked, null, { polling: 50 }); await g.page.evaluate(() => { const W = WORLDKILN, u = W.univ; W.hold = true; W.store.s.guide = 99; for (let i = 0; i < 600 && (u.job || u.low.length); i++) u.step(true); W.game.t = 5; }); return g; };
const setup = ([id, mech]) => { const W = WORLDKILN, u = W.univ, V = W.camera.position.constructor, R = W.rig, adv = s => { for (let i = 0; i < s * 60; i++) W.advance(1 / 60); };
  if (mech) W.ship.morph(true, true); let seed = 99; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const go = i => { const q = u.planets[i]; if (u.focus !== q) { u.dropFocus(); u.finish(q); u.setFocus(q); } R.pos.copy(q.pos); }, drain = () => { for (let i = 0; i < 600 && (u.job || u.low.length); i++) u.step(true); }, far = k => { const s = W.stars.near(u.gal, 400).map(x => x.s).find(s => !W.info(s).kind && W.systemOf(s).some(p => p.type === k)); u.dropFocus(); u.enter(s); go(u.planets.findIndex(p => p.type === k)); drain(); };
  const cam = (a, y, d) => { const s = u.focus.pos.clone().negate().setY(0).normalize(); W.camera.position.copy(s.applyAxisAngle(new V(0, 1, 0), a).setY(y).setLength(d)); adv(1); W.camera.position.setLength(d); adv(1 / 60); };
  const low = () => { cam(-.6, .2, 2.4); u.undock(); const P = u.near.p, n = W.camera.position.clone().normalize(), t = new V(0, 1, 0).cross(n).normalize(); R.pos.copy(P.pos).addScaledVector(n, P.R * 1.13); W.camera.position.set(0, 0, 0); W.camera.up.copy(n); W.camera.lookAt(t.addScaledVector(n, -.35)); W.camera.up.set(0, 1, 0); W.input.over = false; adv(1); };
  if (id === 'orbit') cam(-.55, .2, 3.4); else if (id === 'night') cam(-2.4, .15, 2.6); else if (id === 'low') low(); else if (id === 'gas') { go(3); low(); } else if (id === 'ocean' || id === 'crystal' || id === 'city') { far({ ocean: 5, crystal: 6, city: 7 }[id]); low(); }
  else if (id === 'battle') { cam(-.55, .2, 3.4); for (const [w, x, y] of [[3, 160, 330], [2, 240, 400], [1, 200, 300], [7, 150, 420], [5, 230, 330]]) { W.WEAPONS[w].fire(W.toLocal(W.pick(x, y))); adv(.5); } }
  else if (id === 'lance') { cam(-.55, .2, 3.4); W.ship.morph(true, true); W.hud.arm(12); adv(2); Object.assign(W.input, { over: true, x: 196, y: 330, cd: 0, down: true }); adv(3.5); }
  else if (id === 'pits' || id === 'pitlow') { if (id === 'pits') cam(-.8, .2, 2.1); else low(); for (const [x, y, r] of [[195, 330, .13], [95, 470, .075], [320, 470, .062], [70, 390, .047], [330, 370, .038], [190, 680, .05]]) { const p = W.pick(x, y); if (p) W.scars.stamp(W.toLocal(p), { r, depth: .95, heat: 0, dark: 2 }); } adv(1 / 30); }
  else if (id === 'dwarf') { const x = W.stars.wonders(u.gal).find(x => W.info(x.s).kind === 'dwarf'); u.dropFocus(); u.enter(x.s); drain(); u.undock(); R.pos.copy(new V(.8, .35, .6).normalize().multiplyScalar(W.info(x.s).R * 1100)); W.camera.position.set(0, 0, 0); W.camera.lookAt(R.pos.clone().negate()); R.vel.set(0, 0, 0); R.thr = 0; adv(1 / 30); }
  else if (id === 'belt') { u.dropFocus(); u.undock(); const b = W.belt, a = b.ang + .6; R.pos.set(Math.cos(a) * b.def.R, .1 * b.def.h, -Math.sin(a) * b.def.R); W.camera.position.set(0, 0, 0); W.camera.lookAt(new V(Math.sin(a), .04, Math.cos(a))); R.vel.set(0, 0, 0); R.thr = 0; adv(1 / 30); }
  else if (id === 'foes') { cam(-.55, .2, 3.4); W.game.integrity = 50; adv(8); }
  else if (id === 'fort') { go(4); cam(-.55, .2, 3.4); if (W.fort) { W.fort.st.stage = 3; W.foes.clear(); W.fort.wait = .01; adv(6); } else adv(6); } // 舊版沒有駐軍時，等於量「多了一場大戰」要多少
  W.shakeCam.copy(W.camera); W.ship.light?.(); W.air.update(); W.ship.shade?.(); };
// 畫 n 次，讀一個像素逼顯示卡做完；回傳每次的毫秒數
const draw = ([n, hide]) => { const W = WORLDKILN, R = W.renderer, gl = R.getContext(), b = new Uint8Array(4), s = W.world.parent, a = []; if (hide != null) window.hideAll[hide].visible = false; for (let i = 0; i < n; i++) { const t = performance.now(); if (hide === undefined || hide === null) W.post.render(s, W.shakeCam, 0); else W.post.render(s, W.shakeCam, 0); R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); a.push(performance.now() - t); } if (hide != null) window.hideAll[hide].visible = true; return a; };
const mid = a => a.sort((x, y) => x - y)[a.length >> 1], pic = () => { const W = WORLDKILN, R = W.renderer, gl = R.getContext(); W.post.fresh = true; W.post.render(W.world.parent, W.shakeCam, 0); R.setRenderTarget(null); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0); return c.toDataURL().split(',')[1]; };
for (const id of names) {
  const G = await Promise.all((old ? [DIST, fs.existsSync(path.join(old, 'dist')) ? path.join(old, 'dist') : old] : [DIST]).map(r => open(r, id === 'foes' || id === 'fort'))); for (const g of G) { await g.page.evaluate(setup, [id, mech]); await g.page.evaluate(draw, [2]); }
  const T = G.map(() => []); for (let i = 0; i < N; i++) for (const k of i % 2 ? [...G.keys()].reverse() : G.keys()) T[k].push(...await G[k].page.evaluate(draw, [1])); const m = T.map(mid); let out = `${SCENES[id]}：${m[0].toFixed(0)} ms`;
  if (old) {
    const F = []; for (const [k, g] of G.entries()) { const b = await g.page.evaluate(pic), f = path.join(DIR, `${id}_${k ? 'old' : 'new'}.png`); fs.writeFileSync(f, Buffer.from(b, 'base64')); F.push(b); }
    const d = await G[0].page.evaluate(async F => { const D = await Promise.all(F.map(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; })); let s = 0, n = 0, mx = 0; for (let i = 0; i < D[0].length; i += 4) { const e = Math.max(...[0, 1, 2].map(k => Math.abs(D[0][i + k] - D[1][i + k]))); s += e; if (e > 8) n++; mx = Math.max(mx, e); } const N = D[0].length / 4; return { avg: s / N, big: n / N * 100, mx }; }, F);
    out += `（舊版 ${m[1].toFixed(0)}，省 ${((1 - m[0] / m[1]) * 100).toFixed(0)}%）　畫面差：平均 ${d.avg.toFixed(2)}／255，差超過 8 的像素 ${d.big.toFixed(2)}%，最大 ${d.mx}`;
  }
  if (parts) {
    const L = await G[0].page.evaluate(() => { const W = WORLDKILN, a = []; W.world.parent.traverseVisible(o => { if (o.isMesh || o.isPoints) a.push(o); }); window.hideAll = a; const n = o => { const f = o.material.fragmentShader || ''; return f.includes('uBoreD') && f.includes('lamp') ? '地表' : f.includes('uCloudRot') ? '雲' : f.includes('airUV') && f.includes('discard') ? '大氣' : (o.name || '') + 'ro' + o.renderOrder; }; return a.map(n); });
    const r = []; for (const [i, n] of L.entries()) r.push([n, m[0] - mid(await G[0].page.evaluate(draw, [3, i]))]); out += '　其中 ' + r.sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, t]) => `${n} ${(t / m[0] * 100).toFixed(0)}%`).join('、');
  }
  const err = G.flatMap(g => g.log.errors); console.log(out + (err.length ? '　錯誤：' + err[0].slice(0, 200) : '')); await Promise.all(G.map(g => g.stop()));
}
