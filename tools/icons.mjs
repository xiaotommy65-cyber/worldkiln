// 重畫 App 圖示：node tools/icons.mjs（需要 Playwright）。圖樣沿用標題的「被光束切開、上下錯位」。
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/pwa');
const b = await chromium.launch(), p = await b.newPage();
const draw = ([S, k]) => {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), T = Math.PI * 2, R = S * .335 * k, a = -.42; x.translate(S / 2, S / 2);
  let g = x.createRadialGradient(-S * .15, -S * .2, 0, 0, 0, S * .8); g.addColorStop(0, '#39444a'); g.addColorStop(1, '#0a0f12'); x.fillStyle = g; x.fillRect(-S / 2, -S / 2, S, S);
  // 舷窗刻度環
  for (let i = 0; i < 60; i++) { const t = i / 60 * T, l = i % 5 ? .028 : .05, q = R * 1.27; x.strokeStyle = i % 5 ? 'rgba(226,235,232,.38)' : 'rgba(238,244,242,.85)'; x.lineWidth = S * .008 * k; x.beginPath(); x.moveTo(Math.cos(t) * (q - S * l * k / 2), Math.sin(t) * (q - S * l * k / 2)); x.lineTo(Math.cos(t) * (q + S * l * k / 2), Math.sin(t) * (q + S * l * k / 2)); x.stroke(); }
  x.rotate(a); const glow = x.createRadialGradient(0, 0, R * .5, 0, 0, R * 1.5); glow.addColorStop(0, 'rgba(255,90,20,.55)'); glow.addColorStop(1, 'rgba(255,70,10,0)'); x.fillStyle = glow; x.fillRect(-S, -S, S * 2, S * 2);
  let n = 7; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
  for (const s of [-1, 1]) {
    x.save(); x.translate(s * R * .13, s * R * .065); x.beginPath(); x.arc(0, 0, R, s < 0 ? Math.PI : 0, s < 0 ? T : Math.PI); x.closePath(); x.clip();
    g = x.createRadialGradient(-R * .45, -R * .5, R * .1, 0, 0, R * 1.15); g.addColorStop(0, '#fbfdfc'); g.addColorStop(.55, '#c3ccca'); g.addColorStop(1, '#4c585b'); x.fillStyle = g; x.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 8; i++) { const r = R * (.05 + rnd() * .13), X = (rnd() - .5) * R * 1.7, Y = s * R * (.24 + rnd() * .6); x.fillStyle = 'rgba(38,48,52,.3)'; x.beginPath(); x.arc(X, Y, r, 0, T); x.fill(); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = S * .005; x.beginPath(); x.arc(X, Y, r, .3, 2.4); x.stroke(); }
    g = x.createLinearGradient(0, 0, 0, s * R * .3); g.addColorStop(0, '#fff2d8'); g.addColorStop(.18, '#ffa64a'); g.addColorStop(.5, 'rgba(255,79,20,.85)'); g.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = g; x.fillRect(-R, s < 0 ? -R * .3 : 0, R * 2, R * .3); x.restore();
  }
  g = x.createLinearGradient(-S * .7, 0, S * .7, 0); g.addColorStop(0, 'rgba(255,79,20,0)'); g.addColorStop(.35, '#ff4f14'); g.addColorStop(.6, '#fff'); g.addColorStop(.8, '#ff4f14'); g.addColorStop(1, 'rgba(255,79,20,.2)'); x.fillStyle = g; x.shadowColor = '#ff4f14'; x.shadowBlur = S * .05; x.fillRect(-S, -R * .035, S * 2, R * .07);
  return c.toDataURL('image/png').split(',')[1];
};
for (const [f, s, k] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-mask', 512, .8], ['icon-apple', 180, 1]]) fs.writeFileSync(path.join(OUT, f + '.png'), Buffer.from(await p.evaluate(draw, [s, k]), 'base64'));
await b.close(); console.log('已重畫 4 個圖示');
