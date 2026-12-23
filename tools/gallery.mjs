// 自動圖鑑：全部美術的總覽。替每一種武器、特殊恆星、星球與機體實際開火、拍照、檢查，拼成一張圖。
// 用法：node tools/gallery.mjs [代號…]   例：node tools/gallery.mjs rod hole
// 不給代號時全部重拍。每列四格：武器＝出手、命中、冷卻後近拍、背面；恆星＝由遠到近；星球＝正面、晨昏線、低空、受創；機體＝軌道、低空、第一人稱、開火；敵人＝四個瞬間。單張在 .shots/gallery/，總覽圖是 .shots/gallery.png。
// 武器直接讀遊戲內的 WEAPONS 配方表，新增一列就會自動出現在圖鑑裡。
import { start, ROOT } from '../tests/harness.mjs';
import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const DIR = path.join(ROOT, '.shots', 'gallery'); fs.mkdirSync(DIR, { recursive: true });
const SHOT = { // 拍攝時間（模擬秒）：出手、命中、冷卻後（近拍，再拍背面）；沒列的武器用預設值
  default: [.45, 1.3, 7], laser: [2.6, 5, 10], missile: [.7, 1.4, 7], asteroid: [.95, 1.5, 7], antimatter: [1.05, 1.4, 8], blackhole: [2.6, 4.7, 10], rod: [.36, .72, 6], cutter: [.75, 2, 7], freeze: [.6, 1.7, 5],
  gatling: [.8, 2.2, 7], quake: [1.9, 4.4, 9], flare: [1.3, 2.9, 9], drones: [1.6, 6, 14],
};
const STARS = [['sun', '翻騰的太陽', [[9, .25], [5, .1], [2.6, .5], [1.45, .1]]], ['pulsar', '脈衝星', [[90, .3], [45, .2], [20, .5], [8, .1]]], ['hole', '黑洞', [[60, -.3], [34, -.33], [24, .1], [16, -.36]]],
  ['binary', '雙星', [[3.4, .5], [2.6, .25], [1.7, .4], [1.1, .2]]], ['giant', '紅巨星', [[8, .25], [3.4, .1], [2.2, .4], [1.4, .1]]], ['dwarf', '白矮星', [[2200, .3], [1100, .35], [100, .35], [9, .2]]], ['magnetar', '磁星', [[80, .3, 1.6], [28, .25, 7], [26, .2, .16], [8, .2, 4]]],
  ['belt', '小行星帶', [[.72, 5], [1, 0], [1.02, .1], [.99, .2]]]]; // 前兩個數字是距離（恆星半徑的倍數）與高度；磁星第三個是週期裡的秒數；小行星帶是（帶子半徑的倍數，厚度的倍數）

const PLANETS = [['p0', '類地行星', 1], ['p1', '熔岩星', 0], ['p2', '冰封行星', 4], ['p3', '荒岩星', 2], ['p4', '氣態巨行星', 3], ['p5', '海洋星', 5, 1], ['p6', '結晶星', 6, 1], ['p7', '都市星', 7, 1]]; // 代號、名稱、母星系第幾顆；第四欄有值時，第三欄是型態，到最近有這一型的恆星系去拍
const CRAFT = [['ship', '星艦'], ['mech', '機甲'], ['foe', '敵方小隊']];

async function one(id) {
  const g = await start({ query: '?q=mid' + (id === 'foe' ? '&foes=1' : ''), width: 960, height: 600 }), p = g.page, adv = s => p.evaluate(s => { for (let i = 0; i < s - 1e-6; i += 1 / 60) WORLDKILN.advance(1 / 60); }, s);
  const snap = async n => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.screenshot({ path: path.join(DIR, `${id}_${n}.png`) }); };
  await p.evaluate(() => { WORLDKILN.hold = true; document.body.classList.add('bare'); WORLDKILN.world.parent.children.find(o => o.renderOrder === 8).material.visible = false; }); await adv(.5);
  const w = await p.evaluate(id => { const i = WORLDKILN.WEAPONS.findIndex(w => w.id === id); return i < 0 ? null : { i, name: WORLDKILN.WEAPONS[i].name }; }, id), out = { id, name: w?.name };
  if (w) {
    const T = SHOT[id] || SHOT.default; const held = id === 'laser' || id === 'gatling'; await p.evaluate(i => WORLDKILN.hud.equip(i), w.i); await p.mouse.move(430, 270); await p.evaluate(() => { WORLDKILN.shotN = WORLDKILN.toLocal(WORLDKILN.pick(430, 270)); }); await p.mouse.down(); await adv(1 / 60); if (!held) await p.mouse.up();
    let t = 0; out.worst = 0; for (let k = 0; k < 3; k++) { out.worst = Math.max(out.worst, await p.evaluate(s => { let m = 0; for (let i = 0; i < s; i += 1 / 60) { const a = performance.now(); WORLDKILN.advance(1 / 60); m = Math.max(m, performance.now() - a); } return m; }, T[k] - t)); t = T[k]; if (k === 1 && held) { await snap(k); await p.mouse.up(); } else if (k < 2) await snap(k); }
    const look = (s, d) => p.evaluate(([s, d]) => { const W = WORLDKILN, n = W.toWorld(W.shotN); W.camera.position.copy(n).multiplyScalar(s).applyAxisAngle(new n.constructor(0, 1, 0), .32).setLength(d); W.advance(1 / 60); W.advance(1 / 60); }, [s, d]);
    await look(1, 1.75); await snap(2); await look(-1, 2.3); await snap(3);
    out.integrity = await p.evaluate(() => WORLDKILN.game.integrity); out.ok = out.integrity < 100;
  } else if (CRAFT.some(x => x[0] === id)) {
    out.name = CRAFT.find(x => x[0] === id)[1]; const run = s => p.evaluate(s => { const W = WORLDKILN; for (let i = 0; i < s; i += 1 / 60) { W.input.down = !!W.shooting; W.advance(1 / 60); } }, s);
    await p.evaluate(id => { const W = WORLDKILN; W.store.s.guide = 1; if (id !== 'ship') W.ship.morph(true, true); W.input.touch = true; W.input.x = innerWidth / 2; W.input.y = innerHeight / 2; if (id === 'foe') { W.univ.undock(); W.game.integrity = 50; } }, id); await run(id === 'foe' ? 8 : 1); await snap(0);
    if (id === 'foe') { for (let k = 1; k < 4; k++) { await p.evaluate(k => { WORLDKILN.shooting = k > 1; }, k); await run(1.4); await snap(k); } out.ok = await p.evaluate(() => WORLDKILN.foes.list.length > 0); }
    else { await p.evaluate(() => WORLDKILN.univ.undock()); await run(6); await snap(1); await p.evaluate(() => WORLDKILN.cockpit.toggle(true)); await run(1); await snap(2); await p.evaluate(() => { WORLDKILN.cockpit.toggle(false); WORLDKILN.shooting = true; }); await run(1.5); await snap(3); out.ok = true; }
  } else if (PLANETS.some(x => x[0] === id)) { // 正面、晨昏線、低空、受創
    const s = PLANETS.find(x => x[0] === id); out.name = s[1]; out.ok = true;
    await p.evaluate(([i, far]) => { const W = WORLDKILN, u = W.univ; if (far) { const s = W.stars.near(u.gal, 400).map(x => x.s).find(s => !W.info(s).kind && W.systemOf(s).some(p => p.type === i)); u.dropFocus(); u.enter(s); i = u.planets.findIndex(p => p.type === i); } const q = u.planets[i]; if (u.focus !== q) { u.dropFocus(); u.finish(q); u.setFocus(q); } W.rig.pos.copy(q.pos); }, [s[2], s[3]]);
    const cam = (a, y, d) => p.evaluate(([a, y, d]) => { const W = WORLDKILN, f = W.univ.focus, V = W.camera.position.constructor, s = f.pos.clone().negate().setY(0).normalize(); W.camera.position.copy(s.applyAxisAngle(new V(0, 1, 0), a).setY(y).setLength(d)); for (let i = 0; i < 90; i++) W.advance(1 / 60); W.camera.position.setLength(d); W.advance(1 / 60); }, [a, y, d]);
    await cam(-.55, .2, 3.4); await snap(0); await cam(-1.75, .15, 3.4); await snap(1); await cam(-1.1, .25, 1.72); await snap(2);
    await cam(-.55, .2, 3.4); for (const [k, x, y] of [['3', 430, 230], ['1', 520, 330], ['3', 560, 380]]) { await p.keyboard.press(k); await p.mouse.move(x, y); await p.mouse.down(); if (k === '1') for (let i = 0; i < 20; i++) { await p.mouse.move(x - i * 9, y - i * 5); await adv(1 / 60); } else await adv(1 / 60); await p.mouse.up(); await adv(.5); } await adv(2.4); await snap(3);
  } else {
    const s = STARS.find(s => s[0] === id); out.name = s[1];
    out.ok = await p.evaluate(id => { const W = WORLDKILN, u = W.univ; if (id === 'sun' || id === 'belt') { u.dropFocus(); u.undock(); return true; } const x = W.stars.wonders(u.gal).find(x => W.info(x.s).kind === id); if (!x) return false; u.dropFocus(); u.enter(x.s); u.undock(); return true; }, id);
    if (out.ok) for (let k = 0; k < 4; k++) { await p.evaluate(([d, y, t, k]) => { const W = WORLDKILN, R = W.info(W.univ.star).R, V = W.rig.pos.constructor; if (t) W.univ.t = Math.floor(W.univ.t / 11 + 1) * 11 + t; W.rig.pos.copy(new V(.8, y, .6).normalize().multiplyScalar(R * d)); const f = W.rig.pos.clone().negate();
      if (k) { const b = W.belt, a = b.ang + .6; W.rig.pos.set(Math.cos(a) * d * b.def.R, y * b.def.h, -Math.sin(a) * d * b.def.R); f.copy(W.rig.pos).negate(); if (d > .9) f.set(Math.sin(a), .02 * k, Math.cos(a)); }
      W.camera.up.set(0, 1, 0); W.camera.position.set(0, 0, 0); W.camera.lookAt(f); W.rig.vel.set(0, 0, 0); W.rig.thr = 0; for (let i = 0; i < 2; i++) W.advance(1 / 60); }, [...s[2][k].slice(0, 2), s[2][k][2] || 0, id === 'belt' ? k + 1 : 0]); await snap(k); }
  }
  out.errors = g.log.errors; out.ok = out.ok && !out.errors.length; await g.stop(); return out;
}
const self = fileURLToPath(import.meta.url), args = process.argv.slice(2);
if (args[0] === '--one') { console.log('@@' + JSON.stringify(await one(args[1]))); process.exit(0); }
const g = await start(), all = [...await g.page.evaluate(() => WORLDKILN.WEAPONS.map(w => w.id)), ...STARS.map(s => s[0]), ...PLANETS.map(s => s[0]), ...CRAFT.map(s => s[0])]; await g.stop();
const ids = args.length ? args : all, res = {}; for (const i of ids) if (!all.includes(i)) { console.error(`沒有「${i}」，可用：${all.join(' ')}`); process.exit(1); }
const q = [...ids]; await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => { while (q.length) { const id = q.shift(); res[id] = await new Promise(r => execFile(process.execPath, [self, '--one', id], { timeout: 240000 }, (e, so, se) => { const m = /@@(.*)/.exec(so); r(m ? JSON.parse(m[1]) : { id, name: id, ok: false, errors: [String(se || e).slice(0, 400)] }); })); const o = res[id]; console.log(`${o.ok ? 'PASS' : 'FAIL'}  ${o.name}${o.integrity != null ? `  完整度 ${o.integrity.toFixed(1)}%，最慢一幀 ${o.worst.toFixed(0)} ms` : ''}${o.errors.length ? '  ' + o.errors[0].slice(0, 400) : ''}`); } }));
const s = await start({ width: 1900, height: 600 }), img = f => fs.existsSync(f) ? `data:image/png;base64,${fs.readFileSync(f).toString('base64')}` : '';
await s.page.setContent(`<style>body{margin:0;background:#0b0f0e;color:#dfe8e2;font:20px sans-serif;width:1900px}div{display:grid;grid-template-columns:120px repeat(4,1fr);gap:6px;align-items:center;padding:3px 6px}img{width:100%;display:block}</style>` + ids.map(id => `<div><b>${res[id].name}</b>${[0, 1, 2, 3].map(k => `<img src="${img(path.join(DIR, `${id}_${k}.png`))}">`).join('')}</div>`).join(''));
const out = path.join(ROOT, '.shots', args.length ? 'gallery_part.png' : 'gallery.png'); await s.page.screenshot({ path: out, fullPage: true }); await s.stop(); console.log(out);
process.exitCode = Object.values(res).every(r => r.ok) ? 0 : 1;
