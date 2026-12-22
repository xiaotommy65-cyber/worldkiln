// 端對端驗收：真實滑鼠／鍵盤／觸控輸入，逐項斷言 SPEC.md 第 8 節。
// 用法：THREE_DIR=<three@0.170.0 套件資料夾，可省略> node tests/verify.mjs
import { start, ROOT } from './harness.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const SHOTS = path.join(ROOT, '.shots'); fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, name, info = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  → ' + info : ''}`); };
const tools = p => ({
  adv: (s, h = 1 / 60) => p.evaluate(([s, h]) => { for (let i = 0; i < s; i += h) WORLDKILN.advance(h); }, [s, h]),
  shot: async n => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); },
  fire: async (k, x, y) => { await p.keyboard.press(k); await p.mouse.move(x, y); await p.mouse.down(); await p.evaluate(() => WORLDKILN.advance(1 / 60)); await p.mouse.up(); },
  until: (js, max = 20) => p.evaluate(([js, max]) => { const f = new Function('return ' + js); let t = 0; while (!f() && t < max) { WORLDKILN.advance(1 / 60); t += 1 / 60; } return t; }, [js, max]) });

console.log('── A. http 啟動、佈局');
let t = await start({ width: 1000, height: 620 }), p = t.page, { adv, shot, fire, until } = tools(p);
ok((await t.snap()).mode === 'play', '網頁啟動進入可遊玩狀態');
const dia = await p.evaluate(() => { const c = WORLDKILN.camera, d = c.position.length(); return 1 / Math.sqrt(d * d - 1) / Math.tan(c.fov * Math.PI / 360); });
ok(dia >= .8, '星球直徑佔畫面高度 ≥ 80%', (dia * 100).toFixed(1) + '%');
ok(await p.locator('.arm').count() === 5 && await p.locator('.world').count() === 3, '5 個武器鈕、3 個星球鈕');
ok(await p.evaluate(() => WORLDKILN.scars.scar.c !== WORLDKILN.scars.heat.c && WORLDKILN.scars.scar.c instanceof HTMLCanvasElement), '破壞遮罩與熱度圖是兩張獨立 Canvas', '2048×1024 + 1024×512');

console.log('── A2. 真實主迴圈（不凍結、不快轉，只用滑鼠）');
{ const g0 = await p.evaluate(() => WORLDKILN.game.t); await p.keyboard.press('1'); await p.mouse.move(420, 400); await p.mouse.down(); for (let i = 0; i < 12; i++) { await p.mouse.move(420 + i * 12, 400 + i * 3); await p.waitForTimeout(180); } await p.mouse.up(); await p.waitForTimeout(600);
  const r = await t.snap(), g1 = await p.evaluate(() => WORLDKILN.game.t); ok(g1 > g0 && r.stamps > 10 && r.integrity < 100, 'requestAnimationFrame 迴圈下雷射正常燒灼', `模擬前進 ${(g1 - g0).toFixed(2)}s，${r.stamps} 次燒灼，${r.integrity}%`);
  await p.keyboard.press('r'); await p.waitForFunction(() => WORLDKILN.game.mode === 'play' && WORLDKILN.game.integrity === 100, null, { timeout: 60000 }); await p.evaluate(() => { WORLDKILN.hold = true; }); }

console.log('── B. 1 號軌道雷射拖曳燒灼與冷卻');
await p.keyboard.press('1'); await p.mouse.move(400, 250); await p.mouse.down();
const track = []; for (let i = 0; i <= 20; i++) { const x = 400 + i * 11, y = 250 + Math.sin(i / 3) * 60; await p.mouse.move(x, y); track.push(await p.evaluate(([x, y]) => { WORLDKILN.advance(1 / 60); const h = WORLDKILN.pick(x, y); return WORLDKILN.toLocal(h).toArray(); }, [x, y])); }
await shot('v1_laser');
const probe = () => p.evaluate(tr => { const V = WORLDKILN.camera.position.constructor, a = tr.map(q => new V(...q)); return { heat: a.map(n => WORLDKILN.scars.heatAt(n)), scar: a.map(n => WORLDKILN.scars.scarAt(n)) }; }, track);
let q = await probe(), s = await t.snap(); const min = a => Math.min(...a), max = a => Math.max(...a);
ok(min(q.heat) > .5, '拖曳路徑 21 個取樣點全部熾熱（溝槽連續）', '最低熱度 ' + min(q.heat).toFixed(2));
ok(s.integrity < 100 && s.alive < s.total, '完整度與人口即時下降', `${s.integrity}%，死亡 ${(s.total - s.alive).toLocaleString()}`);
ok(await p.evaluate(() => WORLDKILN.parts.n) > 20, '落點冒出火星粒子', await p.evaluate(() => WORLDKILN.parts.n));
await p.mouse.up(); await adv(3); const mid = await probe(); await shot('v2_cooling'); await adv(6); q = await probe(); await shot('v3_crust');
ok(max(mid.heat) < .6 && max(mid.heat) > .05, '3 秒後降溫成暗紅', '最高熱度 ' + max(mid.heat).toFixed(2));
ok(max(q.heat) === 0 && min(q.scar.map(c => c[0])) > 150, '9 秒後熱度歸零、留下焦黑地殼', '焦化最低 ' + min(q.scar.map(c => c[0])) + '/255');
ok(min(q.scar.map(c => c[2])) > 200, '受損區停電遮罩生效（夜面燈火熄滅）');

console.log('── C. 2–5 號武器與時序');
for (const [k, name, x, y] of [['2', '飛彈齊射', 430, 330], ['3', '小行星', 590, 260]]) { const a = await t.snap(); await fire(k, x, y); await adv(2.2); const b = await t.snap(); ok(b.integrity < a.integrity && b.alive < a.alive && b.stamps > a.stamps, name, `完整度 ${a.integrity} → ${b.integrity}，坑洞 +${b.stamps - a.stamps}`); }
let a = await t.snap(); await fire('4', 470, 420); await until('WORLDKILN.post.comp.uniforms.uDim.value<1'); const imp = await until('WORLDKILN.post.comp.uniforms.uDim.value===1'); let b = await t.snap();
ok(Math.abs(imp - .35) < .04, '反物質內吸階段約 0.35 秒', imp.toFixed(3) + 's'); ok(b.integrity < a.integrity - 4, '反物質大範圍撕裂', `完整度 ${a.integrity} → ${b.integrity}`); await adv(.25); await shot('v4_antimatter'); await adv(3);
a = await t.snap(); await fire('5', 560, 260); await adv(2.4); await shot('v5_blackhole'); const life = 2.4 + 1 / 60 + await until('!WORLDKILN.U.uBH.value.some(b=>b.w>0)'); await adv(.3); b = await t.snap();
ok(Math.abs(life - 4) < .08, '黑洞懸浮 4 秒後蒸發', life.toFixed(2) + 's'); ok(b.integrity < a.integrity - 4, '黑洞吞噬與引爆傷害', `完整度 ${a.integrity} → ${b.integrity}`); await adv(11);

console.log('── D. 操作：旋轉、時間、靜音');
a = await t.snap(); const c0 = await p.evaluate(() => WORLDKILN.camera.position.toArray()); await p.mouse.move(500, 300); await p.mouse.down({ button: 'right' }); await p.mouse.move(640, 340, { steps: 5 }); await p.mouse.up({ button: 'right' }); await adv(.5);
const c1 = await p.evaluate(() => WORLDKILN.camera.position.toArray()); b = await t.snap(); ok(Math.hypot(...c0.map((v, i) => v - c1[i])) > .2 && b.stamps === a.stamps, '右鍵旋轉鏡頭且不會開火');
const clock = async () => { const x = await p.evaluate(() => WORLDKILN.game.t); await p.evaluate(() => { for (let i = 0; i < 60; i++) WORLDKILN.advance(1 / 60); }); return (await p.evaluate(() => WORLDKILN.game.t)) - x; };
await p.click('[data-t="2"]'); const x2 = await clock(); await p.click('[data-t="0"]'); const x0 = await clock(); await p.keyboard.press(' '); await p.click('[data-t="1"]'); const x1 = await clock();
ok(x0 === 0 && x1 > .9 && x1 < 1.4 && x2 > 1.9 && x2 < 2.6, '暫停／1x／2x', `${x0} / ${x1.toFixed(2)} / ${x2.toFixed(2)}`);
await p.keyboard.press('m'); const m1 = await p.evaluate(() => WORLDKILN.sfx.muted); await p.keyboard.press('m'); ok(m1 && !await p.evaluate(() => WORLDKILN.sfx.muted), 'M 鍵靜音切換');

console.log('── E. 完整度歸零 → 核心崩解 → 重建（全程真實點擊，不改數值）');
let shots = 0; while ((await t.snap()).mode === 'play' && shots < 60) { await fire('4', 330 + (shots * 97) % 340, 170 + (shots * 61) % 280); await adv(.95); shots++; }
s = await t.snap(); ok(s.mode === 'critical' && s.integrity === 0 && s.alive === 0, '完整度 0% 觸發崩解、人口歸零', `再投 ${shots} 枚反物質炸彈`);
const crit = await until("WORLDKILN.game.mode==='dead'"); await adv(.12); await shot('v6_nova'); await adv(5); await shot('v7_ruin'); ok((await t.snap()).mode === 'dead', '超新星白閃後裂成殘骸', `臨界 ${crit.toFixed(2)}s`);
ok(await p.locator('#end.on').count() === 1 && (await p.textContent('#end button')).includes('R'), '顯示「按 R 重建星球」');
await p.keyboard.press('r'); await adv(1.4); s = await t.snap(); ok(s.mode === 'play' && s.integrity === 100 && s.alive === s.total && s.stamps === 0, 'R 重建後完整復原');
for (const [i, n] of [[2, '赤窯'], [3, '霜環']]) { await p.click(`.world:nth-child(${i})`); await adv(1); await fire('3', 520, 280); await adv(1.5); await shot('v8_planet' + i); s = await t.snap(); ok((await p.textContent('#pname')).includes(n) && s.integrity < 100, `切換到${n}並可轟炸`, `${s.integrity}%`); }

console.log('── F. SoundManager');
const snd = await p.evaluate(() => ({ src: WORLDKILN.sfx.source, log: WORLDKILN.sfx.log, state: WORLDKILN.sfx.ctx.state })); const j = snd.log.map(l => l.jitter);
ok(Object.values(snd.src).length === 6 && Object.values(snd.src).every(v => v === 'synth'), '缺檔時 6 種音效全部降級為合成', JSON.stringify(snd.src));
ok(new Set(snd.log.map(l => l.name)).size === 6, '6 種音效在遊玩過程都有實際觸發', [...new Set(snd.log.map(l => l.name))].join('、'));
ok(min(j) >= .92 && max(j) <= 1.08 && new Set(j).size === j.length && max(j) - min(j) > .08, '每次播放音高隨機且落在 ±8%', `${j.length} 次，${min(j).toFixed(3)}–${max(j).toFixed(3)}`);
const peaks = await p.evaluate(() => Object.fromEntries(Object.entries(WORLDKILN.sfx.buffers).map(([k, b]) => { const d = b.getChannelData(0); let s = 0; for (const x of d) s += x * x; return [k, `${b.duration.toFixed(1)}s rms ${Math.sqrt(s / d.length).toFixed(3)}`]; })));
ok(Object.values(peaks).every(v => +v.split('rms ')[1] > .01), '合成波形皆非靜音', JSON.stringify(peaks));
const cost = await p.evaluate(async () => { const W = WORLDKILN, a = []; for (let i = 0; i < 480; i++) { if (i % 40 === 0) { const c = document.querySelector('#view'), k = i / 40 % 4; document.querySelectorAll('.arm')[1 + k].click(); const o = { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 380 + i % 230, clientY: 200 + i % 190 }; c.dispatchEvent(new PointerEvent('pointerdown', o)); W.advance(1 / 60); dispatchEvent(new PointerEvent('pointerup', o)); } const t0 = performance.now(); W.advance(1 / 60); a.push(performance.now() - t0); } a.sort((x, y) => x - y); return { avg: a.reduce((x, y) => x + y) / a.length, p95: a[a.length * .95 | 0], p99: a[a.length * .99 | 0] }; });
ok(cost.p95 < 8, '四種武器連續轟炸 8 秒的模擬成本（預算 16.7 ms／幀）', `平均 ${cost.avg.toFixed(2)}、p95 ${cost.p95.toFixed(2)}、p99 ${cost.p99.toFixed(2)} ms`);
ok(t.log.errors.length === 0, 'http 全流程 console error 數', t.log.errors.length + (t.log.errors[0] ? ' ' + t.log.errors[0] : '')); await t.stop();

console.log('── G. ./sfx/*.ogg 優先載入');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfx-')); execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=1', '-c:a', 'libvorbis', path.join(dir, 'laser.ogg')]); fs.writeFileSync(path.join(dir, 'missile.ogg'), 'broken');
t = await start({ sfxDir: dir, width: 700, height: 440 }); const src = await t.page.evaluate(async () => { await WORLDKILN.sfx.ready; return WORLDKILN.sfx.source; });
ok(src.laser === 'file' && src.missile === 'synth' && src.collapse === 'synth', '有檔用檔、壞檔與缺檔降級', JSON.stringify(src)); ok(t.log.errors.length === 0, 'console error 數', t.log.errors.length); await t.stop(); fs.rmSync(dir, { recursive: true });

console.log('── H. file:// 直接開啟、手機觸控');
t = await start({ file: true, width: 700, height: 440 }); await t.page.evaluate(() => WORLDKILN.sfx.ready); await tools(t.page).fire('3', 350, 200); await tools(t.page).adv(1.6); s = await t.snap(); ok(s.integrity < 100 && t.log.errors.length === 0, '雙擊開檔可玩、console error 數', t.log.errors.length); await t.stop();
t = await start({ width: 390, height: 780, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); await t.page.evaluate(() => document.querySelectorAll('.arm')[2].click()); await t.page.touchscreen.tap(190, 380); await t.page.waitForTimeout(150); await t.page.evaluate(() => { WORLDKILN.hold = true; }); await tools(t.page).adv(1.6); await tools(t.page).shot('v9_mobile'); s = await t.snap(); ok(s.integrity < 100 && t.log.errors.length === 0, '單指點擊轟炸、console error 數', t.log.errors.length);
const cdp = await t.page.context().newCDPSession(t.page), tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }), z0 = (await tools(t.page).adv(10), await t.page.evaluate(() => WORLDKILN.camera.position.length())); a = await t.snap();
await tp('touchStart', [[150, 380]]); await tp('touchStart', [[150, 380], [240, 380]]); for (let i = 1; i <= 6; i++) await tp('touchMove', [[150 - i * 8, 380 - i * 4], [240 + i * 8, 380 + i * 4]]); await tp('touchEnd', []); await t.page.waitForTimeout(200); await tools(t.page).adv(1.6); b = await t.snap(); const z1 = await t.page.evaluate(() => WORLDKILN.camera.position.length());
ok(z1 < z0 - .1 && b.stamps === a.stamps, '雙指縮放且不會誤開火', `鏡頭距離 ${z0.toFixed(2)} → ${z1.toFixed(2)}`); await t.stop();

console.log(`\n結果：${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
