// 端對端驗收：真實滑鼠／鍵盤／觸控輸入，逐項斷言 SPEC.md 的驗收條件。
// 用法：node tests/verify.mjs [分段名稱…]
// 不給分段名稱時，各段開獨立瀏覽器平行執行，最後單獨量測效能。
import { start, ROOT } from './harness.mjs'; import { pwa } from '../tools/build.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync, spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const SHOTS = path.join(ROOT, '.shots'); fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, name, info = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  → ' + info : ''}`); };
const min = a => Math.min(...a), max = a => Math.max(...a);
async function open(opt = {}) {
  const t = await start({ width: 1000, height: 620, ...opt }), p = t.page;
  return { t, p, snap: t.snap, ev: (f, a) => p.evaluate(f, a), hold: () => p.evaluate(() => { WORLDKILN.hold = true; }),
    adv: (s, h = 1 / 60) => p.evaluate(([s, h]) => { for (let i = 0; i < s; i += h) WORLDKILN.advance(h); }, [s, h]),
    shot: async n => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); },
    fire: async (k, x, y) => { await p.keyboard.press(k); await p.mouse.move(x, y); await p.mouse.down(); await p.evaluate(() => WORLDKILN.advance(1 / 60)); await p.mouse.up(); },
    until: (js, max = 25) => p.evaluate(([js, max]) => { const f = new Function('W', 'return ' + js); let t = 0; while (!f(WORLDKILN) && t < max) { WORLDKILN.advance(1 / 60); t += 1 / 60; } return t; }, [js, max]),
    close: async n => { ok(t.log.errors.length === 0, `${n}：console error 數`, t.log.errors.length + (t.log.errors[0] ? ' ' + t.log.errors[0].slice(0, 300) : '')); await t.stop(); } };
}
const ORBIT = "W.rig.mode==='orbit'";

const PARTS = {
  async weapons() {
    const g = await open(), { p, ev, adv, shot, fire, until, snap } = g;
    ok((await snap()).mode === 'play', '網頁啟動進入可遊玩狀態');
    const dia = await ev(() => { const c = WORLDKILN.camera, d = c.position.length(); return 1 / Math.sqrt(d * d - 1) / Math.tan(c.fov * Math.PI / 360); });
    ok(dia >= .8, '星球直徑佔畫面高度 ≥ 80%', (dia * 100).toFixed(1) + '%');
    ok(await p.locator('.arm').count() === 8 && await ev(() => WORLDKILN.WEAPONS.length) === 8 && await p.locator('.world').count() === 5, '8 個武器鈕、母星系 5 顆行星');
    ok(await ev(() => { const { scar: a, heat: b } = WORLDKILN.scars; return a.t !== b.t && a.d.length === 2048 * 1024 * 4 && b.d.length === 1024 * 512 * 4; }), '破壞遮罩與熱度圖是兩張獨立貼圖');
    { const g0 = await ev(() => WORLDKILN.game.t); await p.keyboard.press('1'); await p.mouse.move(420, 300); await p.mouse.down(); for (let i = 0; i < 10; i++) { await p.mouse.move(420 + i * 12, 300 + i * 3); await p.waitForTimeout(150); } await p.mouse.up(); await p.waitForTimeout(500);
      const r = await snap(), g1 = await ev(() => WORLDKILN.game.t); ok(g1 > g0 && r.stamps > 8 && r.integrity < 100, '真實主迴圈（不凍結、不快轉）下光束正常燒灼', `模擬前進 ${(g1 - g0).toFixed(2)}s，${r.stamps} 次燒灼，${r.integrity}%`);
      await p.keyboard.press('r'); await p.waitForFunction(() => WORLDKILN.game.mode === 'play' && WORLDKILN.game.integrity === 100, null, { timeout: 60000 }); await g.hold(); }
    await p.keyboard.press('1'); await p.mouse.move(400, 250); await p.mouse.down();
    const track = []; for (let i = 0; i <= 20; i++) { const x = 400 + i * 11, y = 250 + Math.sin(i / 3) * 60; await p.mouse.move(x, y); track.push(await ev(([x, y]) => { WORLDKILN.advance(1 / 60); return WORLDKILN.toLocal(WORLDKILN.pick(x, y)).toArray(); }, [x, y])); }
    await shot('v1_laser'); const probe = () => ev(tr => { const V = WORLDKILN.camera.position.constructor, a = tr.map(q => new V(...q)); return { heat: a.map(n => WORLDKILN.scars.heatAt(n)), scar: a.map(n => WORLDKILN.scars.scarAt(n)) }; }, track);
    let q = await probe(), s = await snap(); ok(min(q.heat) > .5, '拖曳路徑 21 個取樣點全部熾熱（溝槽連續）', '最低熱度 ' + min(q.heat).toFixed(2));
    ok(s.integrity < 100 && s.alive < s.total, '完整度與人口即時下降', `${s.integrity}%，死亡 ${(s.total - s.alive).toLocaleString()}`);
    await p.mouse.up(); await adv(3); const mid = await probe(); await adv(6); q = await probe();
    ok(max(mid.heat) < .6 && max(mid.heat) > .05, '3 秒後降溫成暗紅', '最高熱度 ' + max(mid.heat).toFixed(2));
    ok(max(q.heat) === 0 && min(q.scar.map(c => c[0])) > 150 && min(q.scar.map(c => c[2])) > 200, '9 秒後熱度歸零、焦黑且停電', '焦化最低 ' + min(q.scar.map(c => c[0])) + '/255');
    for (const [k, name, x, y] of [['2', '飛彈齊射', 430, 330], ['3', '小行星', 590, 260]]) { const a = await snap(); await fire(k, x, y); await adv(2.6); const b = await snap(); ok(b.integrity < a.integrity && b.alive < a.alive && b.stamps > a.stamps, name, `完整度 ${a.integrity} → ${b.integrity}，坑洞 +${b.stamps - a.stamps}`); }
    let a = await snap(); await fire('4', 470, 380); await until('W.post.comp.uniforms.uDim.value<1'); const imp = await until('W.post.comp.uniforms.uDim.value===1'); let b = await snap();
    ok(Math.abs(imp - .35) < .04, '反物質內吸階段約 0.35 秒', imp.toFixed(3) + 's'); ok(b.integrity < a.integrity - 4, '反物質大範圍撕裂', `完整度 ${a.integrity} → ${b.integrity}`); await adv(3);
    a = await snap(); await fire('5', 560, 260); await until('W.U.uBH.value.some(b=>b.w>0)'); const life = await until('!W.U.uBH.value.some(b=>b.w>0)'); await adv(.3); b = await snap();
    ok(Math.abs(life - 4) < .08, '黑洞懸浮 4 秒後蒸發', life.toFixed(2) + 's'); ok(b.integrity < a.integrity - 4, '黑洞吞噬與引爆傷害', `完整度 ${a.integrity} → ${b.integrity}`); await adv(11);
    a = await snap(); const c0 = await ev(() => WORLDKILN.camera.position.toArray()); await p.mouse.move(500, 300); await p.mouse.down({ button: 'right' }); await p.mouse.move(640, 340, { steps: 5 }); await p.mouse.up({ button: 'right' }); await adv(.5);
    const c1 = await ev(() => WORLDKILN.camera.position.toArray()); b = await snap(); ok(Math.hypot(...c0.map((v, i) => v - c1[i])) > .2 && b.stamps === a.stamps, '右鍵環繞且不會開火');
    const clock = async () => { const x = await ev(() => WORLDKILN.game.t); await adv(1); return (await ev(() => WORLDKILN.game.t)) - x; };
    await p.click('[data-t="2"]'); const x2 = await clock(); await p.click('[data-t="0"]'); const x0 = await clock(); await p.keyboard.press(' '); await p.click('[data-t="1"]'); const x1 = await clock();
    ok(x0 === 0 && x1 > .9 && x1 < 1.4 && x2 > 1.9 && x2 < 2.6, '暫停／1x／2x', `${x0} / ${x1.toFixed(2)} / ${x2.toFixed(2)}`);
    await p.keyboard.press('m'); const m1 = await ev(() => WORLDKILN.sfx.muted); await p.keyboard.press('m'); ok(m1 && !await ev(() => WORLDKILN.sfx.muted), 'M 鍵靜音切換'); await g.close('武器段');
  },

  /* 內容工廠：光束貫穿，以及配方表裡每一種武器 */
  async arsenal() {
    const g = await open(), { p, ev, adv, shot, fire, until, snap } = g; await g.hold();
    const bore = () => ev(() => { const b = WORLDKILN.surf.bores[0]; return b ? { d: b.d, n: WORLDKILN.surf.bores.length } : { d: 0, n: 0 }; }), width = () => ev(() => WORLDKILN.laser.beam.material.uniforms.uW.value);
    await p.keyboard.press('1'); await p.mouse.move(430, 270); await p.mouse.down(); await adv(.2); const w0 = await width(); await adv(2.2); const w1 = await width(), b1 = await bore(); await adv(1); const b2 = await bore();
    ok(w1 < w0 * .8, '光束停在同一點會聚焦變細', `${w0.toFixed(4)} → ${w1.toFixed(4)}`); ok(b1.d > .05 && b2.d > b1.d && b2.d < 1, '孔洞越鑽越深、尚未打穿', `${b1.d.toFixed(2)} → ${b2.d.toFixed(2)}`);
    const back = () => ev(() => { const W = WORLDKILN, n = W.surf.bores[0].n; return W.scars.scarAt(n.clone().negate())[0]; }), k0 = await back(), i0 = (await snap()).integrity, t = await until('W.surf.bores[0].d>=1', 6); await adv(.4); const k1 = await back(), i1 = (await snap()).integrity;
    ok(t < 6 && k0 === 0 && k1 > 100 && i1 < i0 - 4, '打穿地核後從背面噴出', `再 ${t.toFixed(2)}s 打穿；背面焦化 ${k0} → ${k1}，完整度 ${i0} → ${i1}`); await shot('v11_pierce');
    await p.mouse.move(620, 330, { steps: 4 }); await adv(.3); ok(await ev(() => WORLDKILN.laser.drill < .35) && (await bore()).n === 1, '移開準心就重新聚焦，不會留下新孔'); await p.mouse.up(); await adv(1);
    const keep = await ev(() => { const W = WORLDKILN, u = W.univ, f = u.focus; u.dropFocus(); u.setFocus(f); return W.surf.bores.length; }); ok(keep === 1, '離開星球再回來，貫穿孔仍在');
    await p.keyboard.press('r'); await until("W.game.mode==='play'&&W.game.integrity===100", 6); ok((await bore()).n === 0, '重建後貫穿孔消失');
    // 每張配方都要能開火、造成傷害、收尾乾淨
    for (const [i, w] of (await ev(() => WORLDKILN.WEAPONS.map(w => w.name))).entries()) { if (!i) continue; const a = await snap(), e0 = await ev(() => WORLDKILN.entities.length); await fire(String(i + 1), 470, 290); await adv(6.6); const b = await snap(); ok(b.integrity < a.integrity && await ev(() => WORLDKILN.entities.length) <= e0, `配方「${w}」開火、造成傷害、特效回收`, `完整度 ${a.integrity} → ${b.integrity}`); if (b.integrity < 45) { await p.keyboard.press('r'); await until("W.game.mode==='play'&&W.game.integrity===100", 6); } }
    await p.keyboard.press('r'); await until("W.game.mode==='play'&&W.game.integrity===100", 6);
    const hit = async () => { const a = (await snap()).integrity; await fire('3', 470, 290); await adv(3); return a - (await snap()).integrity; }, dry = await hit(); await p.keyboard.press('r'); await until("W.game.mode==='play'&&W.game.integrity===100", 6); await fire('8', 470, 290); await adv(3); const ice = await hit(); ok(ice > dry * 1.4, '結凍後再命中，傷害更高', `${dry.toFixed(2)} → ${ice.toFixed(2)}`);
    await g.close('武器配方段');
  },

  /* 特殊恆星：太陽、脈衝星、黑洞 */
  async exotic() {
    const g = await open(), { p, ev, adv, shot, until } = g; await g.hold(); await adv(.1);
    const list = await ev(() => WORLDKILN.stars.wonders(WORLDKILN.univ.gal).map(x => ({ k: WORLDKILN.info(x.s).kind, c: WORLDKILN.info(x.s).cls, d: x.d, id: x.s.id }))); ok(list.length === 2 && new Set(list.map(x => x.k)).size === 2 && list.every(x => x.d < 300), '母星附近找得到黑洞與脈衝星', list.map(x => `${x.c} ${x.d.toFixed(0)} 光年`).join('、'));
    await p.keyboard.press('g'); ok(await p.locator('#mwon button').count() === 2, '星圖列出附近的奇觀'); await p.click('#mwon li:has-text("黑洞") button'); ok((await p.textContent('#mcard')).includes('黑洞'), '點選後顯示黑洞資料卡'); await p.keyboard.press('Escape');
    const lum = () => ev(async () => { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const c = document.createElement('canvas'); c.width = 80; c.height = 50; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(WORLDKILN.renderer.domElement, 0, 0, 80, 50); const d = x.getImageData(0, 0, 80, 50).data, at = (i, j) => (d[(j * 80 + i) * 4] + d[(j * 80 + i) * 4 + 1] + d[(j * 80 + i) * 4 + 2]) / 3; let s = 0, m = 0; for (let j = 0; j < 50; j++) for (let i = 0; i < 80; i++) { s += at(i, j); m = Math.max(m, at(i, j)); } return { avg: s / 4000, max: m, mid: at(40, 25) }; });
    const go = (k, d, y) => ev(([k, d, y]) => { const W = WORLDKILN, u = W.univ, V = W.rig.pos.constructor; if (u.focus) u.dropFocus(); const x = k === 'sun' ? null : W.stars.wonders(u.gal).find(x => W.info(x.s).kind === k); if (x) u.enter(x.s); if (W.rig.mode !== 'flight') u.undock(); W.rig.pos.copy(new V(.8, y, .6).normalize().multiplyScalar(W.info(u.star).R * d)); W.camera.position.set(0, 0, 0); W.camera.up.set(0, 1, 0); W.camera.lookAt(W.rig.pos.clone().negate()); W.rig.vel.set(0, 0, 0); W.advance(1 / 60); }, [k, d, y]);
    await go('sun', 3, .1); let q = await lum(); await shot('v12_sun'); ok(q.avg > 20 && q.avg < 200 && q.mid > 60 && q.mid < 250, '近看太陽不過曝', JSON.stringify(q));
    const h = []; for (const [d, y] of [[14, .1], [18, -.33], [24, .1], [40, 0]]) { await go('hole', d, y); h.push(await lum()); } await go('hole', 18, .5); q = await lum(); await shot('v13_hole'); ok(h.every(x => x.avg > 4 && x.max > 120), '黑洞從各角度都有畫面（無整片變黑）', h.map(x => x.avg.toFixed(0)).join('/')); ok(q.mid < 40 && q.max > 150, '黑洞中心全黑、吸積盤明亮', JSON.stringify(q));
    await ev(() => { const W = WORLDKILN, x = W.stars.wonders(W.univ.gal).find(x => W.info(x.s).kind === 'pulsar'); W.univ.aim(x.s); }); await p.keyboard.press('j'); await until("W.rig.mode==='orbit'", 40); const n = await ev(() => [WORLDKILN.game.mode, WORLDKILN.info(WORLDKILN.univ.star).cls]); await adv(.5); await shot('v14_arrive'); ok(n[0] === 'play' && n[1] === '脈衝星', '能躍遷到脈衝星旁的行星', n.join(' ')); await go('pulsar', 40, .3); q = await lum(); ok(q.max > 150 && q.avg < 150, '脈衝星正常顯示', JSON.stringify(q));
    await g.close('特殊恆星段');
  },

  async collapse() {
    const g = await open(), { p, ev, adv, shot, fire, until, snap } = g; await g.hold();
    let n = 0; while ((await snap()).mode === 'play' && n < 60) { await fire('4', 330 + (n * 97) % 340, 170 + (n * 61) % 280); await adv(1.2); n++; }
    let s = await snap(); ok(s.mode === 'critical' && s.integrity === 0 && s.alive === 0, '全程真實點擊打到 0% 觸發崩解', `${n} 枚反物質炸彈`);
    const dr = await ev(() => { const W = WORLDKILN, o = []; for (let i = 0; i < 240; i++) { W.advance(1 / 60); o.push([W.shutter.k, W.game.mode, W.ruin.t]); if (W.game.mode === 'dead') break; } return { o, dur: W.ruin.dur }; }), shutAt = dr.o.find(v => v[0] >= 1); ok(shutAt && Math.abs(shutAt[2] - dr.dur) < .06 && dr.o.at(-2)[0] >= .99 && dr.o.at(-1)[1] === 'dead', '防爆快門在爆點關死，引爆時才打開', `關死 ${shutAt?.[2].toFixed(2)}s，爆點 ${dr.dur.toFixed(2)}s`);
    const crit = dr.o.length / 60; await adv(.12); await shot('v6_nova'); await adv(5); ok(await ev(() => WORLDKILN.shutter.k === 0 && !WORLDKILN.shutter.busy), '快門完全收回'); await shot('v7_ruin'); ok((await snap()).mode === 'dead', '超新星白閃後裂成殘骸', `臨界 ${crit.toFixed(2)}s`);
    ok(await p.locator('#end.on').count() === 1 && (await p.textContent('#end button')).includes('R'), '顯示「按 R 重建星球」');
    await p.keyboard.press('j'); await until(ORBIT); const other = await snap(); ok(other.mode === 'play' && other.integrity === 100 && await p.locator('#end.on').count() === 0, '從殘骸躍遷離開，下一顆星球完好', await p.textContent('#pname'));
    await p.click('.world:nth-child(2)'); await until(ORBIT); await adv(.5); s = await snap(); await shot('v8_ruin_back'); ok(s.mode === 'dead' && await p.locator('#end.on').count() === 1, '回到毀滅過的星球，仍是殘骸');
    await p.keyboard.press('r'); await adv(1.6); s = await snap(); ok(s.mode === 'play' && s.integrity === 100 && s.alive === s.total && s.stamps === 0, 'R 重建後完整復原');
    for (const k of ['2', '3', '5']) await fire(k, 520, 280), await adv(1); await p.keyboard.press('1'); await p.mouse.down(); await adv(.1); await p.mouse.up(); await adv(5);
    const snd = await ev(() => ({ src: WORLDKILN.sfx.source, log: WORLDKILN.sfx.log, pk: Object.fromEntries(Object.entries(WORLDKILN.sfx.buffers).map(([k, b]) => { const d = b.getChannelData(0); let s = 0; for (const x of d) s += x * x; return [k, +Math.sqrt(s / d.length).toFixed(3)]; })) })), j = snd.log.map(l => l.jitter);
    ok(Object.values(snd.src).length === 10 && Object.values(snd.src).every(v => v === 'synth'), '缺檔時 10 種音效全部降級為合成'); ok(new Set(snd.log.map(l => l.name)).size >= 8, "轟炸與崩解的 8 種音效都有實際觸發");
    ok(min(j) >= .92 && max(j) <= 1.08 && new Set(j).size === j.length && max(j) - min(j) > .08, '每次播放音高隨機且落在 ±8%', `${j.length} 次，${min(j).toFixed(3)}–${max(j).toFixed(3)}`); ok(Object.values(snd.pk).every(v => v > .01), '合成波形皆非靜音', JSON.stringify(snd.pk)); await g.close('崩解段');
  },

  async ship() {
    const g = await open(), { p, ev, adv, fire, until, snap } = g; await g.hold(); await adv(.5);
    // 用雷射光束與彈體的實際起點，確認武器由艦艇射出
    await p.keyboard.press('1'); await p.mouse.move(450, 280); await p.mouse.down(); await adv(.3); const d = await ev(() => WORLDKILN.ship.bow().distanceTo(WORLDKILN.laser.beam.material.uniforms.A.value)); await p.mouse.up(); ok(d < 1e-6, '光束起點＝艦艏', d.toExponential(1)); await adv(.5);
    await fire('2', 450, 280); const m = await ev(() => { const W = WORLDKILN, o = W.missiles.list.find(o => o.p0); return o.p0.distanceTo(W.ship.g.position) / W.ship.g.scale.x; }); ok(m < .13, '飛彈由彈艙離架', `離艦體中心 ${m.toFixed(3)} 艦長單位`); await adv(3);
    // 目標靠近地平線：光束必須繞過地表
    const arc = await ev(() => { const W = WORLDKILN; let low = 9, bent = 0, n = 0; for (let i = 0; i < 48; i++) for (let k = .2; k <= 1; k += .1) { const a = i / 48 * Math.PI * 2, d = W.camera.position.length(), r = Math.sqrt(1 - 1 / d / d) * k * .999, e = W.camera.matrixWorld.elements, V = W.camera.position.constructor, u = new V(e[0], e[1], e[2]), v = new V(e[4], e[5], e[6]), f = W.camera.position.clone().normalize(), B = u.multiplyScalar(Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).addScaledVector(f, Math.sqrt(1 - r * r)), A = W.ship.bow(), M = W.laser.arc(A, B), o = new V(); n++; if (M.distanceTo(A.clone().add(B).multiplyScalar(.5)) > 1e-6) bent++; for (let s = 0; s <= .96; s += .02) low = Math.min(low, W.laser.bez(o, A, M, B, s).length()); } return { low, bent, n }; });
    ok(arc.low > .985, '從艦艏射向可見半球 432 個落點，彈道不穿過地表', `最低半徑 ${arc.low.toFixed(3)}，其中 ${arc.bent} 條自動繞彎`);
    // 自由飛行：真實按鍵
    await p.keyboard.press('f'); await adv(.2); ok(await ev(() => WORLDKILN.rig.mode) === 'flight', 'F 離軌'); await p.mouse.move(500, 300); await p.mouse.down({ button: 'right' }); await p.mouse.move(980, 300, { steps: 12 }); await p.mouse.up({ button: 'right' });
    await p.keyboard.down('w'); await p.keyboard.down('Shift'); const v = []; for (let i = 0; i < 12; i++) { await adv(1); v.push(await ev(() => WORLDKILN.rig.speed / 47.06)); } await p.keyboard.up('w'); await p.keyboard.up('Shift'); ok(v.at(-1) > 1000 && v.every(isFinite), '推進後離星球越遠越快', v.filter((_, i) => i % 3 === 2).map(x => x.toFixed(1)).join(' → ') + ' 倍光速'); await p.waitForTimeout(600);
    ok(await ev(() => !WORLDKILN.univ.focus && WORLDKILN.game.mode === 'void') && await p.locator('#marks button').count() > 5 && await p.locator('#marks .mk:visible').count() > 0, '離開星球後進入星際空間，出現天體標記', `${await p.locator('#marks button').count()} 個，畫面內 ${await p.locator('#marks .mk:visible').count()} 個`);
    await p.keyboard.down('s'); await adv(3); await p.keyboard.up('s'); ok(await ev(() => WORLDKILN.rig.thr) <= .01, 'S 煞車'); await p.keyboard.press('f'); await until(ORBIT); ok((await snap()).mode === 'play', 'F 返回最近行星的軌道', await p.textContent('#pname'));
    // 往星球直衝不會穿進地表
    await p.keyboard.press('f'); await p.keyboard.down('w'); await p.keyboard.down('Shift'); await adv(6); const r = await ev(() => WORLDKILN.camera.position.length()); await p.keyboard.up('w'); await p.keyboard.up('Shift'); ok(r >= 1.2 && r < 1.4, '全速衝向星球會停在低空', '離中心 ' + r.toFixed(2) + ' 半徑'); await g.close('艦艇段');
  },

  async universe() {
    const g = await open(), { p, ev, adv, shot, fire, until, snap } = g; await g.hold();
    const kep = await ev(() => { const W = WORLDKILN; let w = 0; for (const p of W.univ.planets) for (const e of [p.e, .6, .95]) for (let i = 0; i < 40; i++) { const q = { ...p, e, pos: p.pos.clone() }, t = i * p.T / 40 + .37, M = (q.M0 + 2 * Math.PI * t / q.T) % (2 * Math.PI), r = W.kepler(q, t).length(); let a = 0, b = 2 * Math.PI; for (let k = 0; k < 60; k++) { const m = (a + b) / 2; m - e * Math.sin(m) < M ? a = m : b = m; } w = Math.max(w, Math.abs(r - q.a * (1 - e * Math.cos(a))) / q.a); } return w; }); ok(kep < 1e-8, '克卜勒解與二分法獨立求解一致（離心率到 0.95）', '最大相對誤差 ' + kep.toExponential(1));
    const cp = await ev(() => { let m = true, l = -1; for (let i = -3; i < 16; i += .01) { const D = WORLDKILN.comp(10 ** i); if (D < l) m = false; l = D; } return { m, l, j: Math.abs(WORLDKILN.comp(100.0001) - WORLDKILN.comp(99.9999)) }; }); ok(cp.m && cp.l <= 200 && cp.j < 1e-3, '距離壓縮單調、連續、有上限', '10¹⁶ 單位 → ' + cp.l.toFixed(3));
    const ids = () => ev(() => { const W = WORLDKILN, s = W.univ.nearStars.map(n => n.s); return JSON.stringify(s.map(x => [x.id, W.info(x).name, W.systemOf(x).map(p => [p.name, p.type, p.a, p.R, p.pop])])); }); await adv(.5); const id0 = await ids();
    // 在青釉留下傷痕
    await fire('3', 500, 300); await adv(12); const A = await snap(), hit = await ev(() => { const S = WORLDKILN.scars.scar.d, a = []; for (let i = 0; i < S.length && a.length < 400; i += 4 * 97) if (S[i] > 200) a.push(i); return a; });
    // 同星系：真實按 J
    await p.keyboard.press('j'); let T = await until(ORBIT); let s = await snap(); ok(await ev(() => WORLDKILN.univ.focus.name) === '赤窯' && s.integrity === 100 && T < 9, 'J 躍遷到同星系的赤窯', T.toFixed(1) + ' 秒');
    const fit = await ev(() => { const W = WORLDKILN, f = W.univ.focus; return Math.abs(W.rig.pos.distanceTo(f.pos) / f.R / W.camera.position.length() - 1); }); ok(fit < 1e-9, '抵達後雙精度座標與渲染座標一致', fit.toExponential(1));
    await p.click('.world:nth-child(2)'); await until(ORBIT); s = await snap(); const keep = await ev(a => { const S = WORLDKILN.scars.scar.d; return a.filter(i => S[i] > 120).length / a.length; }, hit); ok(Math.abs(s.integrity - A.integrity) < .01 && Math.abs(s.alive - A.alive) < 2 && keep > .95, '回到青釉，完整度、人口與傷痕都還在', `${s.integrity}%，傷痕保留 ${(keep * 100).toFixed(1)}%`);
    // 星圖：點清單、按躍遷
    await p.keyboard.press('g'); ok(await p.locator('#map').isVisible(), 'G 開啟星圖'); await p.click('#mlist button >> nth=0'); const star = await p.textContent('#mcard b'); await p.click('#mgo'); T = await until(ORBIT); ok(await ev(() => WORLDKILN.info(WORLDKILN.univ.star).name) === star, '從星圖躍遷到鄰近恆星 ' + star, `${T.toFixed(1)} 秒，${await p.locator('.world').count()} 顆行星`);
    await fire('3', 500, 280); await adv(3); ok((await snap()).integrity < 100, '其他恆星系的星球一樣能轟炸');
    // 橫越銀河
    const far = await ev(() => { const W = WORLDKILN; let b = null; for (let i = -12; i < 12 && !b; i++) { const o = []; W.stars.cells(5, Math.floor(26000 / 3402) + (i & 3), 0, -7 + (i >> 2), o); b = o.find(s => Math.hypot(s.x - W.univ.gal.x, s.z - W.univ.gal.z) > 40000); } W.univ.aim(b); return Math.hypot(b.x - W.univ.gal.x, b.y - W.univ.gal.y, b.z - W.univ.gal.z); });
    await p.keyboard.press('j'); await adv(8); await shot('v9_warp'); T = 8 + await until(ORBIT); s = await snap(); const f2 = await ev(() => { const W = WORLDKILN, f = W.univ.focus; return { e: Math.abs(W.rig.pos.distanceTo(f.pos) / f.R / W.camera.position.length() - 1), sky: W.skyJob.at.distanceTo(W.univ.gal), px: 2 ** Math.floor(Math.log2(Math.abs(W.univ.gal.x))) * 2 ** -52 * W.LY * 6371 }; }); ok(s.mode === 'play' && T < 18 && f2.e < 1e-9, `橫越銀河 ${Math.round(far).toLocaleString()} 光年`, `${T.toFixed(1)} 秒，座標誤差 ${f2.e.toExponential(1)}`);
    await adv(1); ok(await ev(() => WORLDKILN.skyJob.at.distanceTo(WORLDKILN.univ.gal)) < 400, '天空已依新位置重算'); await shot('v9_far');
    await ev(() => WORLDKILN.univ.jump(WORLDKILN.systemOf(WORLDKILN.HOME)[1])); await until(ORBIT); await adv(.5); s = await snap(); ok(Math.abs(s.integrity - A.integrity) < .01, '回到母星系，青釉的損傷仍保留', s.integrity + '%'); ok(await ids() === id0, '離開再回來，鄰近恆星與行星系完全相同');
    const g2 = await open(); await g2.hold(); await g2.adv(.5); const id1 = await g2.ev(() => { const W = WORLDKILN, s = W.univ.nearStars.map(n => n.s); return JSON.stringify(s.map(x => [x.id, W.info(x).name, W.systemOf(x).map(p => [p.name, p.type, p.a, p.R, p.pop])])); }); ok(id1 === id0, '重新開啟網頁，生成的宇宙完全相同'); await g2.t.stop(); await g.close('宇宙段');
  },

  async files() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfx-')); execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=1', '-c:a', 'libvorbis', path.join(dir, 'laser.ogg')]); fs.writeFileSync(path.join(dir, 'missile.ogg'), 'broken');
    let g = await open({ sfxDir: dir, width: 700, height: 440 }); const src = await g.ev(async () => { await WORLDKILN.sfx.ready; return WORLDKILN.sfx.source; }); ok(src.laser === 'file' && src.missile === 'synth' && src.collapse === 'synth', '有 ogg 用檔、壞檔與缺檔降級', JSON.stringify(src)); await g.close('ogg 段'); fs.rmSync(dir, { recursive: true });
    g = await open({ file: true, width: 700, height: 440 }); await g.ev(() => WORLDKILN.sfx.ready); await g.hold(); await g.fire('3', 350, 180); await g.adv(1.8); ok((await g.snap()).integrity < 100, '雙擊開檔（file://）可玩'); await g.p.keyboard.press('j'); await g.until(ORBIT); ok(await g.ev(() => WORLDKILN.univ.focus?.name) === '赤窯', 'file:// 可躍遷'); await g.close('file:// 段');
  },

  async touch() {
    const g = await open({ width: 390, height: 780, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), { p, ev, adv, until, snap } = g; await p.tap('.arm >> nth=2'); await p.touchscreen.tap(170, 380); await p.waitForTimeout(150); await g.hold(); await adv(1.8); let a = await snap(); ok(a.integrity < 100, '單指點擊轟炸');
    const cdp = await p.context().newCDPSession(p), tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); await adv(10); const z0 = await ev(() => WORLDKILN.camera.position.length()); a = await snap();
    await tp('touchStart', [[130, 380]]); await tp('touchStart', [[130, 380], [220, 380]]); for (let i = 1; i <= 6; i++) await tp('touchMove', [[130 - i * 8, 380 - i * 4], [220 + i * 8, 380 + i * 4]]); await tp('touchEnd', []); await p.waitForTimeout(200); await adv(1.6); let b = await snap(); const z1 = await ev(() => WORLDKILN.camera.position.length()); ok(z1 < z0 - .1 && b.stamps === a.stamps, '雙指縮放且不會誤開火', `${z0.toFixed(2)} → ${z1.toFixed(2)}`);
    await p.tap('#bFly'); await adv(.3); const q0 = await ev(() => WORLDKILN.camera.quaternion.toArray()); await tp('touchStart', [[130, 380]]); await tp('touchStart', [[130, 380], [220, 380]]); for (let i = 1; i <= 8; i++) await tp('touchMove', [[130 + i * 9, 380], [220 + i * 9, 380]]); await adv(.4); await tp('touchEnd', []); const q1 = await ev(() => WORLDKILN.camera.quaternion.toArray()); ok(Math.abs(q0.reduce((s, v, i) => s + v * q1[i], 0)) < .9995, '自由飛行時雙指拖曳轉向');
    const bb = await p.locator('#pGo').boundingBox(), d0 = await ev(() => WORLDKILN.univ.near.d); await tp('touchStart', [[bb.x + 20, bb.y + 20]]); await adv(2); const sp = await ev(() => WORLDKILN.rig.speed); await tp('touchEnd', []); await p.waitForTimeout(100); await adv(1.5); ok(sp > .1 && await ev(() => WORLDKILN.rig.speed) < sp, '「推進」按住加速、放開減速', `速度 ${sp.toFixed(2)}`);
    await p.tap('#bMap'); await p.locator('#mlist button').first().scrollIntoViewIfNeeded(); await p.tap('#mlist button >> nth=0'); await p.locator('#mgo').scrollIntoViewIfNeeded(); await p.tap('#mgo'); await until(ORBIT); ok(await ev(() => WORLDKILN.univ.star.id) !== 'home', '手機星圖點選並躍遷到其他恆星'); await g.shot('v10_mobile'); ok(await p.locator('.arm:visible').count() === 5, '手機武器轉輪同時露出 5 把'); await p.tap('#bArms'); await p.locator('.card:has-text("冰凍射線")').scrollIntoViewIfNeeded(); await p.tap('.card:has-text("冰凍射線")'); ok(await ev(() => WORLDKILN.game.weapon) === 7 && await p.locator('.arm[data-w="7"][aria-pressed=true]').count() === 1, '手機從武器庫換裝，轉輪轉到那一把'); await p.waitForTimeout(900);
    const lay = await ev(() => { const r = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').filter(e => getComputedStyle(e).visibility !== 'hidden').map(e => [s, e.getBoundingClientRect()]).filter(([, b]) => b.width > 0), a = [...r('.arm'), ...r('#bArms'), ...r('.world'), ...r('#nb button'), ...r('#time button'), ...r('#again'), ...r('#stick'), ...r('#bFire')], o = [], round = i => /arm|Arms|stick|Fire/.test(a[i][0]) || a[i][0] === '#nb button' && a[i][1].width === 58, set = document.querySelector('#worlds').getBoundingClientRect(); for (let i = 0; i < a.length; i++) { const x = a[i][1]; if (x.left < 0 || x.top < 0 || x.right > innerWidth || x.bottom > innerHeight) o.push(a[i][0] + ' 出界'); for (let j = i + 1; j < a.length; j++) { const y = a[j][1]; if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1 && !(round(i) && round(j) && Math.hypot((x.left + x.right - y.left - y.right) / 2, (x.top + x.bottom - y.top - y.bottom) / 2) >= (x.width + y.width) / 2 - 3)) o.push(a[i][0] + '×' + a[j][0]); } } return o; }); ok(lay.length === 0, '手機版按鈕不重疊、不出界', lay.join('、')); await ev(() => WORLDKILN.ui.enter()); await p.tap('#go'); await p.waitForTimeout(400); ok(await ev(() => !!document.fullscreenElement), '手機按下開始就進全螢幕'); await g.close('觸控段');
  },

  /* 開始畫面、教學、武器庫、成就、存檔 */
  // 橫向手機：真實觸控事件，左右拇指同時操作
  async phone() {
    const g = await open({ width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), { p, ev, adv, until, snap } = g; await p.addStyleTag({ content: ':root{--sl:47px!important;--sr:47px!important;--sb:21px!important}' }); await ev(() => dispatchEvent(new Event('resize'))); await g.hold();
    const cdp = await p.context().newCDPSession(p), tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) }), mid = async s => { const b = await p.locator(s).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const over = () => ev(() => { const vis = e => { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && e.getBoundingClientRect().width > 0; }, a = ['.arm', '#bArms', '.world', '#again', '#nb button', '#time button', '#stick', '#bFire', '#pad button'].flatMap(s => [...document.querySelectorAll(s)].filter(vis).map(e => [s, e.getBoundingClientRect()])), o = [], round = s => /arm|Arms|stick|Fire|world|pad/.test(s); a.forEach(([s, x], i) => { if (x.left < 47 || x.right > 844 - 47 || x.top < 0 || x.bottom > 390 - 20) o.push(s + ' 超出安全區'); if (Math.min(x.width, x.height) < 36) o.push(s + ' 太小'); for (const [t, y] of a.slice(i + 1)) { const hit = round(s) && round(t) ? Math.hypot((x.left + x.right - y.left - y.right) / 2, (x.top + x.bottom - y.top - y.bottom) / 2) < (x.width + y.width) / 2 - 3 : x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1; if (hit) o.push(s + '×' + t); } }); return o; });
    let o = await over(); ok(o.length === 0, '橫向：按鍵全在安全區內、不重疊、至少 36 px', o.join('、'));
    const [sx, sy] = await mid('#stick'), [fx, fy] = await mid('#bFire'), c0 = await ev(() => WORLDKILN.camera.position.toArray()); let a = await snap();
    await tp('touchStart', [[sx, sy, 1]]); await tp('touchMove', [[sx + 40, sy, 1]]); await adv(.8); const c1 = await ev(() => WORLDKILN.camera.position.toArray()), ang = Math.acos(c0.reduce((s, v, i) => s + v * c1[i], 0) / Math.hypot(...c0) / Math.hypot(...c1)); ok(ang > .5 && (await snap()).stamps === a.stamps, '左搖桿繞行星球，不會誤開火', `${(ang * 57.3).toFixed(0)}°`);
    await tp('touchStart', [[sx + 40, sy, 1], [fx, fy, 2]]); await adv(1); let b = await snap(); ok(b.stamps > a.stamps + 5, '搖桿不放、右拇指同時開火', `${b.stamps - a.stamps} 次燒灼`);
    /* CDP 無法只放開一指，改對搖桿送出同一個指標的放開事件 */ await ev(() => document.querySelector('#stick').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: WORLDKILN.stick.id, pointerType: 'touch' }))); await adv(.1); a = await snap(); await adv(.6); b = await snap(); ok(await ev(() => WORLDKILN.stick.x) === 0 && b.stamps > a.stamps, '放開搖桿，火力不中斷'); await tp('touchEnd', []); await adv(.3); a = await snap(); await adv(.6); ok((await snap()).stamps === a.stamps, '放開開火鍵就停火');
    await p.tap('.arm >> nth=2'); const n0 = await ev(() => WORLDKILN.store.s.w.asteroid || 0); await p.tap('#bFire'); ok(await ev(() => WORLDKILN.store.s.w.asteroid || 0) === n0 + 1, '點一下開火鍵只射一發'); await adv(4);
    await p.tap('#bArms'); const fit = await ev(() => { const B = document.querySelector('#sbody').getBoundingClientRect(); return [...document.querySelectorAll('.card')].every(c => { const r = c.getBoundingClientRect(); return r.top >= B.top - 1 && r.bottom <= B.bottom + 1; }); }); ok(fit, '8 種武器一頁看完，不用捲動'); await p.tap('.card:has-text("微型黑洞")'); ok(await p.locator('#sheet').isVisible() && (await p.textContent('#side p')).length > 5, '點武器先看說明'); await p.tap('#side button'); ok(await ev(() => WORLDKILN.WEAPONS[WORLDKILN.game.weapon].name) === '微型黑洞' && !await p.locator('#sheet').isVisible(), '按「裝備」換裝');
    await p.tap('#bFly'); await adv(.4); o = await over(); ok(o.length === 0, '自由飛行時按鍵同樣不重疊', o.join('、')); const q0 = await ev(() => WORLDKILN.camera.quaternion.toArray()), [gx, gy] = await mid('#pGo'); await tp('touchStart', [[sx, sy, 1]]); await tp('touchMove', [[sx - 40, sy, 1]]); await tp('touchStart', [[sx - 40, sy, 1], [gx, gy, 2]]); await adv(1); const q1 = await ev(() => WORLDKILN.camera.quaternion.toArray()), sp = await ev(() => WORLDKILN.rig.speed); await tp('touchEnd', []); ok(Math.abs(q0.reduce((s, v, i) => s + v * q1[i], 0)) < .97 && sp > .05, '飛行時左手轉向、右手推進', `速度 ${sp.toFixed(2)}`);
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400); await p.tap('#bFly'); await until(ORBIT); await p.waitForTimeout(200); ok(await ev(() => { const r = s => document.querySelector(s).getBoundingClientRect(), H = innerHeight; return ['#stick', '#bFire', '#bArms'].every(s => r(s).width > 0 && r(s).top > H * .7) && WORLDKILN.ui.lift > 40; }), '轉成直向：搖桿、開火、武器庫都在下緣拇指區，星球往上讓位');
    // 轉輪：手指沿弧線滑，武器跟著換，不會誤開火；放開後停在格子上
    a = await snap(); const w0 = await ev(() => WORLDKILN.game.weapon), pt = d => { const t = d * Math.PI / 180; return [390 - 47 - 36 - Math.cos(t) * 174, 844 - 21 - 36 - Math.sin(t) * 174, 1]; }; await tp('touchStart', [pt(36)]); for (let d = 36; d <= 80; d += 4) { await tp('touchMove', [pt(d)]); await p.waitForTimeout(16); } await p.waitForTimeout(150); await tp('touchEnd', []); await p.waitForFunction(() => !WORLDKILN.wheel.spin && !WORLDKILN.wheel.drag, null, { timeout: 15000 }); const wh = await ev(() => { const W = WORLDKILN; return { w: W.game.weapon, p: W.wheel.p, k: W.hud.slots[((Math.round(W.wheel.p) % 8) + 8) % 8] }; }); ok(wh.w !== w0 && wh.w === wh.k && Math.abs(wh.p - Math.round(wh.p)) < .01 && (await snap()).stamps === a.stamps, '滑動轉輪換武器，停在格子上，不會誤開火', `第 ${w0 + 1} 把 → 第 ${wh.w + 1} 把，停在 ${wh.p.toFixed(3)} 格`);
    await p.tap('#bMech'); await adv(1.4); const b0 = await ev(() => WORLDKILN.store.s.blade); await p.tap('#bSlash'); await adv(2); ok(await ev(() => WORLDKILN.store.s.blade) === b0 + 1, '手機上按「變形」再按「斬擊」砍中星球'); await g.close('橫向手機段');
  },

  /* 機甲形態 */
  async mecha() {
    const g = await open(), { p, ev, adv, fire, until, snap } = g; await g.hold(); await adv(.3); await p.keyboard.press('x'); await adv(1); ok(await ev(() => WORLDKILN.store.s.blade) === 0 && !await p.locator('#bSlash').isVisible(), '星艦形態不能斬擊');
    const still = () => ev(() => WORLDKILN.mecha.M.slice(0, 8).every(m => m.elements.every((v, i) => v === (i % 5 ? 0 : 1)))); ok(await still(), '星艦形態的零件都在原位'); await p.mouse.move(420, 260); await p.keyboard.press('v'); let bad = 0; for (let i = 0; i < 80; i++) bad += await ev(() => { WORLDKILN.advance(1 / 60); return WORLDKILN.mecha.M.some(m => m.elements.some(v => !Number.isFinite(v))) ? 1 : 0; }); ok(!bad && await ev(() => WORLDKILN.ship.m) === 1, 'V 變形成機甲，過程沒有壞掉的零件'); await adv(1);
    await p.keyboard.press('1'); await p.mouse.down(); await adv(.8); const gun = await ev(() => { const W = WORLDKILN, A = W.laser.beam.material.uniforms.A.value, H = W.ship.on(14, 0, -.06, 0), T = W.toWorld(W.toLocal(W.pick(420, 260))), a = A.clone().sub(H).normalize(), b = T.sub(H).normalize(); return { d: W.ship.bow().distanceTo(A), c: a.dot(b) }; }); await p.mouse.up(); ok(gun.d < 1e-6 && gun.c > .97, '光束從步槍口射出，槍口指著目標', `偏差 ${(Math.acos(Math.min(1, gun.c)) * 57.3).toFixed(1)}°`); await adv(.5);
    await fire('2', 450, 280); const m = await ev(() => { const W = WORLDKILN, o = W.missiles.list.find(o => o.p0), h = W.ship.on(10, 0, 0, 0); return o.p0.distanceTo(h) / W.ship.g.scale.x; }); ok(m < .12, '飛彈從肩上彈艙離架', `離頭部 ${m.toFixed(3)}`); await adv(3);
    let a = await snap(); await p.mouse.move(430, 270); await p.keyboard.press('x'); await adv(.5); const near = await ev(() => WORLDKILN.ship.g.position.length()), s0 = await ev(() => WORLDKILN.store.s.shots); await p.mouse.down(); await adv(.05); await p.mouse.up(); ok(near < 1.45 && await ev(() => WORLDKILN.store.s.shots) === s0, '斬擊時衝到地表前，途中不會誤開火', `離中心 ${near.toFixed(2)} 半徑`); await p.keyboard.press('x'); await adv(.65); await p.keyboard.press('x'); await adv(3); let b = await snap();
    ok(await ev(() => WORLDKILN.store.s.blade === 3 && WORLDKILN.store.s.pierce === 1 && WORLDKILN.blade.k === 0 && !WORLDKILN.blade.act) && b.integrity < a.integrity - 8 && b.stamps > a.stamps + 100, '連按三次接成三刀，第三刀貫穿地核，然後回到原位', `完整度 ${a.integrity} → ${b.integrity}`);
    await p.keyboard.press('f'); await p.keyboard.down('w'); await adv(1.5); ok(await ev(() => WORLDKILN.ship.fly) > .7, '自由飛行時改成俯衝姿勢'); await p.keyboard.up('w'); await p.keyboard.press('x'); await adv(.2); ok(await ev(() => !WORLDKILN.blade.act), '自由飛行時不能斬擊'); await p.keyboard.press('f'); await until(ORBIT); await adv(.5);
    await ev(() => WORLDKILN.store.save()); await p.reload(); await p.waitForFunction(() => window.WORLDKILN?.game.mode === 'play', null, { timeout: 60000 }); await g.hold(); await adv(.2); ok(await ev(() => WORLDKILN.ship.mech && WORLDKILN.ship.m === 1), '重開後保持機甲形態');
    await ev(() => { WORLDKILN.game.integrity = .5; }); await p.mouse.move(430, 270); await p.keyboard.press('x'); await until("W.game.mode==='dead'", 14); await adv(2); ok((await snap()).mode === 'dead' && await ev(() => !WORLDKILN.blade.act && !WORLDKILN.crescent.visible) && (await p.textContent('.used')).includes('光刃'), '一刀毀滅星球，結算列出光刃'); await p.keyboard.press('r'); await adv(2); await p.keyboard.press('v'); await adv(1.5); ok(await still(), '再按 V 變回星艦，零件全部歸位'); await g.close('機甲段');
  },

  async pwa() {
    const dir = pwa(fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-'))), man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.webmanifest'), 'utf8')), size = f => { const b = fs.readFileSync(path.join(dir, f)); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); }; ok(man.icons.length === 3 && man.icons.every(i => size(i.src) === i.sizes) && man.icons.some(i => i.purpose === 'maskable'), '安裝資訊與圖示尺寸相符');
    ok(!fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('rel="manifest"'), '單檔版不含安裝資訊'); const g = await open({ root: dir, width: 700, height: 440 }), { p, ev } = g;
    await p.waitForFunction(() => WORLDKILN.pwa.state === 'ready' && navigator.serviceWorker.controller, null, { timeout: 20000 }); const c = await p.context().newCDPSession(p), err = (await c.send('Page.getInstallabilityErrors')).installabilityErrors.map(e => e.errorId).filter(e => e !== 'in-incognito'); ok(err.length === 0, '瀏覽器判定可以安裝', err.join('、'));
    await p.context().setOffline(true); await p.reload(); await p.waitForFunction(() => window.WORLDKILN?.game.mode === 'play', null, { timeout: 60000 }); ok(true, '斷網後重新開啟，遊戲照常啟動'); await p.context().setOffline(false);
    // 換一個版本：下次開啟要拿到新內容，舊快取要清掉
    const f = path.join(dir, 'index.html'), s = path.join(dir, 'sw.js'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<body>', '<body data-v="2">')); fs.writeFileSync(s, fs.readFileSync(s, 'utf8').replace(/'worldkiln-' \+ "\w+"/, `'worldkiln-' + "v2"`)); await ev(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await p.waitForFunction(() => WORLDKILN.pwa.state === 'new', null, { timeout: 20000 }); await p.reload(); await p.waitForFunction(() => window.WORLDKILN, null, { timeout: 60000 });
    ok(await ev(async () => document.body.dataset.v === '2' && (await caches.keys()).join() === 'worldkiln-v2'), '有新版時，下次開啟就會換上並清掉舊快取'); g.t.log.errors = g.t.log.errors.filter(e => !/sfx|ERR_INTERNET_DISCONNECTED/.test(e)); await g.close('PWA 段'); fs.rmSync(dir, { recursive: true });
  },

  async menu() {
    const g = await open({ query: '?q=low&start=1' }), { p, ev, adv, fire, until, snap } = g, wait = js => p.waitForFunction(js, null, { timeout: 20000 });
    ok(await p.locator('#title').isVisible() && (await p.textContent('#go b')) === '開始' && !await p.locator('#gNew').isVisible(), '第一次開啟顯示開始畫面'); await p.mouse.click(480, 300); await p.keyboard.press('3'); ok(await ev(() => WORLDKILN.store.s.shots) === 0 && await ev(() => WORLDKILN.game.weapon) === 0, '開始畫面不會誤開火');
    await p.click('#gSet'); ok(await p.locator('#t-set-p').isVisible(), '開始畫面可開設定'); await p.keyboard.press('Escape'); ok(!await p.locator('#sheet').isVisible() && await p.locator('#title').isVisible(), 'Esc 關閉選單');
    await p.click('#go'); await g.hold(); const step = n => wait(`document.querySelector('#gn').textContent.startsWith('${n}')`);
    await step(1); await p.mouse.move(420, 280); await p.mouse.down(); for (let i = 0; i < 20; i++) { await p.mouse.move(420 + i * 7, 280 + i * 2); await adv(1 / 60); } await p.mouse.up(); await step(2); await p.mouse.move(470, 330); await p.mouse.down(); await adv(5); await p.mouse.up(); await step(3);
    await p.mouse.move(300, 300); await p.mouse.down({ button: 'right' }); for (let i = 1; i <= 12; i++) { await p.mouse.move(300 + i * 40, 300); await adv(1 / 20); } await p.mouse.up({ button: 'right' }); await adv(1); await step(4);
    const t0 = await ev(() => WORLDKILN.game.t); await p.keyboard.press('b'); ok(await p.locator('.card').count() === 8, 'B 開啟武器庫，列出全部武器'); await adv(1); ok(await ev(() => WORLDKILN.game.t) === t0, '開選單時遊戲暫停'); await p.click('.card:has-text("小行星")'); ok(await ev(() => WORLDKILN.game.weapon) === 2 && await ev(() => WORLDKILN.game.time) === 1, '點卡片裝備武器並恢復遊戲');
    await p.mouse.move(500, 300); await p.mouse.down(); await adv(1 / 60); await p.mouse.up(); await adv(3); await step(5); await p.keyboard.press('j'); await until(ORBIT); await wait(`document.querySelector('#guide').hidden`); ok(await ev(() => WORLDKILN.store.s.guide) === 1, '照著做完五步教學');
    await wait(`Object.keys(WORLDKILN.store.s.feats).length>=2`); ok(await ev(() => ['spark', 'core'].every(k => WORLDKILN.store.s.feats[k])), '成就「點火」「穿心」達成'); await p.keyboard.press('Escape'); await p.click('[data-tab=codex]'); ok(await p.locator('.feat.done').count() >= 2 && await p.locator('.orbs .no').count() > 5, '圖鑑列出成就與未發現的天體'); await p.click('#sx');
    // 毀滅與結算
    await ev(() => { WORLDKILN.game.integrity = 1; }); await fire('3', 500, 300); await until("W.game.mode==='dead'", 12); await adv(3); const e = await p.textContent('#end'); ok(e.includes('用時') && e.includes('累計毀滅1 顆') && await p.locator('.used span').count() === 1, '結算顯示用時、累計與使用的武器'); ok(await p.locator('.toast').count() <= 1, '結算時不會被成就提示蓋住'); await g.close('選單段');
  },

  async save() {
    const g = await open(), { p, ev, adv, fire, until, snap } = g; await g.hold(); const again = async (q = '?q=low&start=0') => { await ev(() => WORLDKILN.store.save()); await p.waitForTimeout(400); await p.goto(new URL(p.url()).origin + '/' + q); await p.waitForFunction(() => window.WORLDKILN, null, { timeout: 60000 }); await g.hold(); };
    await fire('3', 480, 300); await adv(2); await fire('6', 560, 260); await adv(2); await fire('8', 420, 360); await adv(12);
    const rt = await ev(() => { const im = WORLDKILN.scars.snapshot(), z = WORLDKILN.packScar(im), b = WORLDKILN.unpackScar(z).data; let bad = 0; for (let i = 0; i < b.length; i++) if (b[i] !== im.data[i]) bad++; return { bad, kb: z.length / 1024 }; }); ok(rt.bad === 0 && rt.kb < 700, '傷痕壓縮後可完整還原', `${rt.kb.toFixed(0)} KB（原始 2048 KB）`);
    const look = () => ev(() => { const W = WORLDKILN, S = W.scars.scar.d, a = []; for (let i = 0; i < S.length; i += 4 * 211) a.push(S[i]); return { i: W.game.integrity, al: W.game.alive, b: W.surf.bores.map(b => b.d), f: W.surf.frost.length, n: W.univ.focus?.name, s: W.univ.star.id, a, m: W.game.mode }; }), A = await look(); await again(); let B = await look();
    const same = A.a.filter((v, i) => Math.abs(v - B.a[i]) < 40).length / A.a.length; ok(Math.abs(A.i - B.i) < 1e-6 && Math.abs(A.al - B.al) < 1 && same > .98 && A.b.length === B.b.length && B.b[0] === 1 && B.f === A.f, '關掉再開：完整度、人口、傷痕、貫穿孔、冰霜都在', `${B.i.toFixed(1)}%，傷痕相符 ${(same * 100).toFixed(1)}%`);
    await ev(() => WORLDKILN.univ.jump(WORLDKILN.stars.near(WORLDKILN.univ.gal, 1)[0].s)); await until(ORBIT); await ev(() => { WORLDKILN.game.integrity = .5; }); await fire('3', 480, 300); await until("W.game.mode==='dead'", 12); await adv(2); const C = await look(); await again(); B = await look(); ok(B.n === C.n && B.s === C.s && B.m === 'dead' && await ev(() => WORLDKILN.store.s.dead) === 1, '重開後停在同一個恆星系，毀滅的星球仍是殘骸', B.n);
    await ev(() => WORLDKILN.univ.jump(WORLDKILN.systemOf(WORLDKILN.HOME)[1])); await until(ORBIT); ok(Math.abs((await snap()).integrity - A.i) < .01, '再躍遷回青釉，先前的損傷也還在'); await p.keyboard.press('r'); await adv(2); await again(); ok((await snap()).integrity === 100 && await ev(() => !WORLDKILN.store.pl.has('home/1')), '重建後存檔同步清除');
    await again('?q=low&start=1'); ok((await p.textContent('#go b')) === '繼續' && (await p.textContent('#go small')).includes('青釉'), '開始畫面顯示「繼續」與目前星球'); await p.click('#gSet'); await p.click('#bWipe'); ok(await ev(() => WORLDKILN.store.s.dead) === 1, '清除進度需要按兩次'); await Promise.all([p.waitForNavigation(), p.click('#bWipe')]); await p.waitForFunction(() => window.WORLDKILN, null, { timeout: 60000 }); ok(await ev(() => WORLDKILN.store.s.dead === 0 && WORLDKILN.store.pl.size === 0) && (await p.textContent('#go b')) === '開始', '清除後回到全新狀態'); await g.close('存檔段');
    // 瀏覽器禁止儲存時照常可玩
    const b = await start({ width: 700, height: 440 }); await b.page.addInitScript(() => { for (const k of ['localStorage', 'indexedDB']) Object.defineProperty(window, k, { get() { throw new DOMException('blocked', 'SecurityError'); } }); }); await b.page.reload(); await b.page.waitForFunction(() => window.WORLDKILN?.game.mode === 'play', null, { timeout: 60000 }); await b.page.evaluate(() => WORLDKILN.store.save()); await b.page.click('#bMenu'); await b.page.click('[data-tab=set]'); ok((await b.page.textContent('#sstat')).includes('不會保留') && !b.log.errors.length, '瀏覽器禁止儲存時照常可玩，並如實告知', b.log.errors[0] || ''); await b.stop();
  },

  async tuner() {
    const g = await open(), { p, ev, adv, fire, until, snap } = g; await g.hold();
    await fire('3', 500, 300); await adv(3); const a = 100 - (await snap()).integrity; await p.keyboard.press('r'); await adv(1.6);
    await p.keyboard.press('p'); ok(await p.locator('#tune').isVisible(), 'P 開啟調整面板'); await p.focus('#t-crater'); for (let i = 0; i < 10; i++) await p.keyboard.press('ArrowRight');
    ok(await ev(() => WORLDKILN.TUNE.crater) === 1.5 && await ev(() => WORLDKILN.game.weapon) === 2, '方向鍵可拉滑桿，且不會觸發遊戲按鍵'); await p.click('#tcopy'); ok(await p.inputValue('#tout') === '星窯設定 {"crater":1.5}', '複製設定只含改過的項目'); await p.click('#tx');
    await fire('3', 500, 300); await adv(3); const b = 100 - (await snap()).integrity; ok(b > a * 1.25, '坑洞調大 1.5 倍後傷害明顯增加（基礎傷害與落石不隨之放大）', `${a.toFixed(2)}% → ${b.toFixed(2)}%`);
    await p.reload(); await p.waitForFunction(() => window.WORLDKILN?.game.mode === 'play', null, { timeout: 60000 }); ok(await ev(() => WORLDKILN.TUNE.crater) === 1.5, '重新整理後設定還在');
    await p.click('#bMenu'); await p.click('[data-tab=set]'); await p.click('#bTune'); await p.click('#treset'); ok(await ev(() => WORLDKILN.TUNE.crater) === 1, '全部還原');
    await p.click('#tbench'); await p.waitForFunction(() => !WORLDKILN.bench.on, null, { timeout: 100000 }); const rep = await ev(() => WORLDKILN.bench.report || document.querySelector('#tmsg').textContent); ok(['靜止：', '轟炸：', '躍遷：', '抵達：', '顯示卡：'].every(s => rep.includes(s)), '效能測試產生完整報告', '\n' + rep); await g.close('調整面板段');
  },

  async perf() {
    const g = await open(), { ev } = g; await g.hold(); const st = a => { a.sort((x, y) => x - y); return { avg: a.reduce((x, y) => x + y) / a.length, p95: a[a.length * .95 | 0], p99: a[a.length * .99 | 0] }; };
    await ev(() => { const u = WORLDKILN.univ; for (let i = 0; i < 400 && (u.job || u.low.length); i++) u.step(); });
    const a = await ev(() => { const W = WORLDKILN, a = []; for (let i = 0; i < 480; i++) { if (i % 40 === 0) { const c = document.querySelector('#view'), k = i / 40 % 4; document.querySelectorAll('.arm')[1 + k].click(); const o = { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 380 + i % 230, clientY: 200 + i % 190 }; c.dispatchEvent(new PointerEvent('pointerdown', o)); W.advance(1 / 60); dispatchEvent(new PointerEvent('pointerup', o)); } const t0 = performance.now(); W.advance(1 / 60); a.push(performance.now() - t0); } return a; }).then(st); ok(a.p95 < 8, '連續轟炸 8 秒的模擬成本（預算 16.7 ms／幀，不含 GPU）', `平均 ${a.avg.toFixed(2)}、p95 ${a.p95.toFixed(2)}、p99 ${a.p99.toFixed(2)} ms`);
    // 躍遷：扣掉星球烘焙的 GPU 回讀（軟體渲染下無代表性），只量星場、天空與導航
    const b = await ev(() => { const W = WORLDKILN, u = W.univ, step = u.step, a = []; W.advance(3); for (let i = 0; i < 400 && (u.job || u.low.length); i++) u.step(); u.aim(W.stars.L[5].list[8]); u.jump(); for (let i = 0; i < 60; i++) W.advance(1 / 60); u.step = () => { }; for (let i = 0; i < 420 && W.rig.mode === 'warp'; i++) { const t0 = performance.now(); W.advance(1 / 60); a.push(performance.now() - t0); } u.step = step; return a; }).then(st); ok(b.p95 < 8, '躍遷中的模擬成本（同上，不含星球載入）', `平均 ${b.avg.toFixed(2)}、p95 ${b.p95.toFixed(2)}、p99 ${b.p99.toFixed(2)} ms`); await g.close('效能段');
  }
};

const want = process.argv.slice(2), me = fileURLToPath(import.meta.url);
if (want.length) { for (const n of want) { try { await PARTS[n](); } catch (e) { ok(false, n + ' 中斷', e.message.split('\n')[0]); } } console.log(`#${pass},${fail}`); process.exit(fail ? 1 : 0); }
const run = n => new Promise(r => { let o = ''; const c = spawn(process.execPath, [me, n]); c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('close', () => { const m = o.match(/#(\d+),(\d+)/); pass += m ? +m[1] : 0; fail += m ? +m[2] : 1; console.log(`── ${n}\n` + o.replace(/#\d+,\d+\s*$/, '')); r(); }); });
const queue = Object.keys(PARTS).filter(n => n !== 'perf'); await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length)) }, async () => { while (queue.length) await run(queue.shift()); })); await run('perf');
console.log(`結果：${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
