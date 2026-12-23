// 三種尺寸一次拍齊：桌機、直向手機、橫向手機，各拍星艦、機甲、武器庫，拼成 .shots/sizes.png。改介面或艦艇外觀後跑，自己先看過再交付。
// 用法：node tools/shots.mjs [desktop|tall|wide …]，不給就全拍（三個平行，約 20 秒）
import { start, ROOT } from '../tests/harness.mjs';
import fs from 'node:fs'; import path from 'node:path';
const DIR = path.join(ROOT, '.shots', 'sizes'), W = 1500; fs.mkdirSync(DIR, { recursive: true });
const SIZE = { desktop: { width: 1366, height: 768 }, tall: { width: 393, height: 852, hasTouch: true, isMobile: true }, wide: { width: 844, height: 390, hasTouch: true, isMobile: true } };
const want = process.argv.slice(2), names = Object.keys(SIZE).filter(n => !want.length || want.includes(n));
async function one(n) {
  const g = await start({ query: '?q=mid', ...SIZE[n] }), p = g.page, adv = s => p.evaluate(s => { for (let i = 0; i < s; i += 1 / 60) WORLDKILN.advance(1 / 60); }, s), out = [];
  const snap = async k => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const f = path.join(DIR, `${n}_${k}.png`); await p.screenshot({ path: f }); out.push(f); };
  try {
    await p.evaluate(() => { WORLDKILN.hold = true; }); await adv(1); await snap('ship'); await p.click('#bMech'); await adv(3); await snap('mech');
    await p.click('#bArms'); await p.waitForTimeout(900); await snap('arms');
  } finally { await g.stop(); }
  if (g.log.errors.length) { console.log(n, '有錯誤：', g.log.errors[0].slice(0, 300)); process.exitCode = 1; } return out;
}
const rows = await Promise.all(names.map(one)), g = await start({ width: W, height: 800 }), img = f => `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">`;
await g.page.setContent(`<style>body{margin:0;background:#111;width:${W}px}div{display:flex;gap:6px;margin-bottom:6px}img{flex:1;min-width:0;max-width:${(W - 12) / 3}px}</style>` + rows.map(r => `<div>${r.map(img).join('')}</div>`).join(''));
await g.page.screenshot({ path: path.join(ROOT, '.shots', 'sizes.png'), fullPage: true }); await g.stop(); console.log('總覽圖：.shots/sizes.png');
