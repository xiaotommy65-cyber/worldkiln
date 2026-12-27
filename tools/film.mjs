// 連拍：把一整段鏡頭（抵達、躍遷、毀滅、重播…）從頭演到尾，每隔一下拍一張，拼成一排底片。改鏡頭、構圖、過場前後都要跑，自己先看過。
// 用法：node tools/film.mjs [段落…] [--size tall,desktop,wide] [--vs 舊版資料夾] [--mech]
//   不給段落就全拍；段落名稱見下面的 REELS。預設拍手機直向與電腦橫向
//   --vs   資料夾裡要有舊版的 dist/（git worktree add /tmp/old origin/main，再到那裡 npm run build:raw），舊的排在上面、新的在下面
//   --mech 用機甲形態拍
//   --ui   連介面一起拍（預設收起來，只看構圖）
// 每張在 .shots/film/，每段一張總覽：.shots/film/段落.jpg。要兩次拍到一樣的畫面時加 WK_SEED=7。
import { photo, start, ROOT, DIST } from '../tests/harness.mjs';
import { VIEW } from './scenes.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av.splice(i, 2)[1]; }, flag = k => { const i = av.indexOf('--' + k); return i >= 0 && !!av.splice(i, 1); };
const old = opt('vs'), sizes = opt('size', 'tall,desktop').split(','), mech = flag('mech'), ui = flag('ui'), DIR = path.join(ROOT, '.shots', 'film'); fs.mkdirSync(DIR, { recursive: true });
const SIZE = { desktop: { width: 1366, height: 768 }, tall: { width: 393, height: 852, hasTouch: true, isMobile: true }, wide: { width: 844, height: 390, hasTouch: true, isMobile: true } };

/* 一段一個函式。s.run(在網頁裡跑的函式, 參數)、s.go(秒) 往前演、s.till(條件, 最多幾秒)、s.snap(標題) 拍一張 */
const ORBIT = "W.rig.mode==='orbit'";
const warpTo = i => { const W = WORLDKILN; W.univ.jump(typeof i === 'number' ? W.univ.planets[i] : i); };
const arrive = async (s, name = '') => { // 躍遷全程：轉頭、起步、巡航、煞車、入軌、停好
  await s.go(.5); await s.snap(name + '轉頭'); await s.go(.9); await s.snap('起步'); await s.go(1); await s.snap('巡航');
  await s.till('!W.rig.w||W.rig.w.x<W.rig.w.p.R*40&&W.rig.w.half', 20); await s.snap('煞車'); await s.till("W.rig.mode==='dock'", 9); await s.snap('入軌'); await s.go(.6); await s.snap('入軌中'); await s.till(ORBIT, 9); await s.go(1.5); await s.snap('停好');
};
const low = async (s, h = 1.13, down = .35) => { await s.run(([h, down]) => { const W = WORLDKILN, u = W.univ, R = W.rig, V = R.pos.constructor; u.undock(); const P = u.near.p, n = W.camera.position.clone().normalize(), t = new V(0, 1, 0).cross(n).normalize(); R.pos.copy(P.pos).addScaledVector(n, P.R * h); W.camera.position.set(0, 0, 0); W.camera.up.copy(n); W.camera.lookAt(t.addScaledVector(n, -down)); W.camera.up.set(0, 1, 0); }, [h, down]); };
const keys = (s, k) => s.run(k => { const K = WORLDKILN.input.keys; for (const x in K) K[x] = false; for (const x of k) K[x] = true; }, k);
const kill = s => s.run(() => { const W = WORLDKILN, w = W.WEAPONS.find(w => w.id === 'asteroid'); W.game.integrity = .5; W.hud.arm(W.WEAPONS.indexOf(w), true); w.fire(W.toLocal(W.pick(innerWidth * .5, innerHeight * .4))); });
// 停在第 a、b 顆行星之間（k 是走了幾成），看向其中一顆、恆星、外側或側面
const mid = ([a, b, k, to]) => { const W = WORLDKILN, u = W.univ, R = W.rig, V = R.pos.constructor, A = u.planets[a], B = u.planets[b]; if (u.focus) u.dropFocus(); R.mode = 'flight'; const n = B.pos.clone().sub(A.pos), up = new V(0, 1, 0), out = A.pos.clone().normalize();
  R.pos.copy(A.pos).addScaledVector(n, k).addScaledVector(up, n.length() * .02); if (to === 'a') R.pos.copy(A.pos).addScaledVector(out, -A.R * 9).addScaledVector(up, A.R * 1.5).addScaledVector(out.clone().cross(up), A.R * 5); R.vel.set(0, 0, 0); R.thr = 0;
  const f = to === 'a' ? A.pos.clone().sub(R.pos) : to === 'b' ? B.pos.clone().sub(R.pos) : to === 'sun' ? R.pos.clone().negate() : to === 'out' ? R.pos.clone() : R.pos.clone().cross(up); W.camera.position.set(0, 0, 0); W.camera.up.copy(up); W.camera.lookAt(f); };
// 貼地向前飛；sun 是腳下那一點離正午多近（1 正午、0 晨昏、負的是夜裡）
const skim = sun => { const W = WORLDKILN, u = W.univ, R = W.rig, V = R.pos.constructor, P = u.focus; if (R.mode === 'orbit') u.undock(); const s = P.pos.clone().negate().normalize(), e = new V(0, 1, 0).cross(s).normalize(), n = s.clone().multiplyScalar(sun).addScaledVector(e, Math.sqrt(1 - sun * sun)).addScaledVector(new V(0, 1, 0), .3).normalize(), t = s.clone().addScaledVector(n, -s.dot(n)).normalize();
  R.pos.copy(P.pos).addScaledVector(n, P.R * 1.12); R.vel.set(0, 0, 0); W.camera.position.set(0, 0, 0); W.camera.up.copy(n); W.camera.lookAt(t.addScaledVector(n, -.22)); W.camera.up.set(0, 1, 0); };
const REELS = {
  hop: async s => { await s.go(1); await s.run(warpTo, 2); await arrive(s); },
  gas: async s => { await s.go(1); await s.run(warpTo, 3); await arrive(s); },
  ward: async s => { await s.go(1); await s.run(() => { const W = WORLDKILN; W.univ.jump(W.univ.planets.find(p => p.host)); }); await arrive(s); },
  leap: async s => { await s.go(1); await s.run(() => { const W = WORLDKILN; W.univ.jump(W.stars.near(W.univ.gal, 60).map(x => x.s).find(x => !x.home && !W.info(x).kind)); }); await arrive(s); },
  wonders: async s => { for (const k of ['pulsar', 'hole', 'binary', 'giant', 'dwarf', 'magnetar']) { await s.run(k => { const W = WORLDKILN; W.univ.jump(W.stars.wonders(W.univ.gal).find(x => W.info(x.s).kind === k).s); }, k); await s.till(ORBIT, 40); await s.go(1.5); await s.snap(k); } },
  // 每種星球停好時的樣子
  orbit: async s => { for (const [i, far, n] of [[1, 0, '類地'], [0, 0, '熔岩'], [4, 0, '冰封'], [2, 0, '荒岩'], [3, 0, '氣態'], [5, 1, '海洋'], [6, 1, '結晶'], [7, 1, '都市']]) { await s.run(VIEW.planet, [i, far]); await s.run(() => { const W = WORLDKILN, f = W.univ.focus; W.rig.pos.copy(f.pos).addScaledVector(f.pos.clone().normalize(), -f.R * 3.4); W.univ.dock(true); }); await s.till(ORBIT, 9); await s.go(4); await s.snap(n); } },
  // 環繞時拉近、拉遠、轉到夜面
  round: async s => { for (const [n, a, y, d] of [['正面', -.55, .2, 3.4], ['晨昏線', -1.75, .15, 3.4], ['背光', -2.7, .1, 3.4], ['拉近', -1.1, .25, 1.72], ['最遠', -.8, .3, 9], ['極區', -.6, 2.2, 3]]) { await s.run(VIEW.look, [a, y, d]); await s.snap(n); } },
  // 離開軌道 → 前進 → 低空 → 衝刺 → 轉彎 → 拉起 → 回軌道
  low: async s => { await s.go(1); await s.run(() => WORLDKILN.univ.undock()); await s.go(.8); await s.snap('離開軌道'); await keys(s, ['w']); await s.go(2); await s.snap('前進'); await low(s); await s.go(1.2); await s.snap('低空'); await s.go(1.5); await s.snap('掠地'); await keys(s, ['w', 'arrowleft']); await s.go(.8); await s.snap('左轉'); await keys(s, ['w', 'arrowup']); await s.go(1); await s.snap('拉起'); await keys(s, []); await s.run(() => WORLDKILN.univ.dock()); await s.go(.7); await s.snap('回軌道中'); await s.till(ORBIT, 9); await s.go(1); await s.snap('回軌道'); },
  // 毀滅與重建
  doom: async s => { await s.go(1); await kill(s); await s.till("W.game.mode==='critical'", 12); await s.go(.4); await s.snap('警報'); await s.go(1); await s.snap('顫抖'); await s.till("W.game.mode==='dead'", 9); for (const [t, n] of [[.12, '炸開'], [.4, '.5 秒'], [1, '1.5 秒'], [1.5, '3 秒'], [3, '6 秒']]) { await s.go(t); await s.snap(n); } await s.run(() => { WORLDKILN.ruin.rebuild?.(); }); },
  replay: async s => { await s.go(1); await kill(s); await s.till("W.game.mode==='dead'", 14); await s.go(3); await s.page.keyboard.press('y'); await s.page.waitForFunction(() => WORLDKILN.late.replay.now?.replay.on); let act = ''; const D = () => s.run(() => { const d = WORLDKILN.late.replay.now.replay.dir; return [d.act, d.p, d.done]; });
    await s.go(.2); await s.snap('最後一擊'); await s.till("W.late.replay.now.replay.dir.act==='brink'", 6); act = (await D())[0]; await s.go(.1); await s.snap('顫抖' + (act === 'brink' ? '' : act)); await s.go(.8); await s.snap('地面'); await s.go(.6); await s.snap('退開'); await s.till("W.late.replay.now.replay.dir.act==='blast'", 6); for (const [t, n] of [[.15, '炸開'], [1, '慢動作'], [1.3, '2.5 秒'], [1, '機體旁'], [1.8, '5 秒'], [2.5, '片尾']]) { await s.go(t); await s.snap(n); } },
  // 旅途：一般玩家在恆星系裡會停下來看的幾個位置。先飛到兩顆行星中間，再往不同方向看
  cruise: async s => { await s.go(1); await s.run(() => WORLDKILN.univ.undock()); await s.go(1.2); await s.snap('離開軌道'); await keys(s, ['w']); await s.go(2.5); await s.snap('起飛 3 秒'); await keys(s, []);
    for (const [a, b, k, to, n] of [[1, 2, .5, 'b', '往下一顆飛到一半'], [1, 2, .5, 'sun', '看恆星'], [1, 2, .5, 'out', '背對恆星'], [2, 3, .5, 'side', '側看'], [3, 4, .06, 'a', '巨行星旁'], [3, 4, .5, 'b', '往外圍飛']]) { await s.run(mid, [a, b, k, to]); await s.go(1.2); await s.snap(n); } },
  // 深空：離開恆星系，停在星際之間，往幾個方向看；再加速
  deep: async s => { await s.go(1); await s.run(() => WORLDKILN.univ.undock());
    for (const [ly, a, y, n] of [[.02, 0, 0, '剛出恆星系・回頭'], [.02, 2.2, .1, '剛出恆星系・往外'], [1.5, .6, 0, '星際・銀河面'], [1.5, 2.4, .9, '星際・往上'], [1.5, 4.1, -.2, '星際・側']]) { await s.run(([ly, a, y]) => { const W = WORLDKILN, R = W.rig, V = R.pos.constructor; if (W.univ.focus) W.univ.dropFocus(); R.pos.set(ly * 1.4e9, ly * 2e8, ly * 5e8); R.vel.set(0, 0, 0); R.thr = 0; W.camera.position.set(0, 0, 0); W.camera.up.set(0, 1, 0); const f = R.pos.clone().negate().normalize().applyAxisAngle(new V(0, 1, 0), a); f.y += y; W.camera.lookAt(f); }, [ly, a, y]); await s.go(1.5); await s.snap(n); }
    await keys(s, ['w']); await s.go(6); await s.snap('加速前進'); await keys(s, []); },
  // 貼地：四種地表各飛一段，再看晨昏與夜面
  skim: async s => { for (const [i, far, n, sun] of [[1, 0, '類地', .9], [1, 0, '類地・晨昏', .12], [1, 0, '類地・夜面', -.5], [0, 0, '熔岩', .5], [4, 0, '冰封', .5], [2, 0, '荒岩', .4], [5, 1, '海洋', .6], [3, 0, '氣態', .5]]) { await s.run(VIEW.planet, [i, far]); await s.run(skim, sun); await keys(s, ['w']); await s.go(2.2); await s.snap(n); await keys(s, []); } },
  drone: async s => { await s.go(1); await s.page.keyboard.press('k'); await s.page.waitForFunction(() => WORLDKILN.late.drone.now?.drone.on); await s.go(1.3); await s.snap('放出'); await s.run(() => { WORLDKILN.late.drone.now.drone.act('dolly'); }); await s.go(3.2); await s.snap('變焦中'); await s.go(3.6); await s.snap('變焦完'); await s.run(() => { const d = WORLDKILN.late.drone.now.drone; d.act('home'); d.act('pull'); }); for (const t of [3, 4, 4, 5, 5, 6]) { await s.go(t); await s.snap('退遠'); } },
};
const want = av.length ? av : Object.keys(REELS); for (const n of want) if (!REELS[n]) { console.error(`沒有「${n}」，可用：${Object.keys(REELS).join(' ')}`); process.exit(1); }

async function shoot(reel, size, root, tag) {
  const g = await start({ query: `?q=${process.env.Q || 'mid'}`, ...SIZE[size], root, blind: true }), p = g.page, out = [];
  const s = { page: p, run: (f, a) => p.evaluate(f, a), go: t => p.evaluate(t => { for (let i = 0; i < t - 1e-6; i += 1 / 60) WORLDKILN.advance(1 / 60); }, t),
    till: (js, max) => p.evaluate(([js, max]) => { const f = new Function('W', 'return ' + js); let t = 0; while (!f(WORLDKILN) && t < max) { WORLDKILN.advance(1 / 60); t += 1 / 60; } return t; }, [js, max]),
    snap: async n => { const f = path.join(DIR, `${reel}_${size}_${tag}_${out.length}.jpg`); await photo(p, f); out.push([f, n]); } };
  try {
    await p.evaluate(([mech, ui]) => { const W = WORLDKILN, u = W.univ; W.hold = true; W.store.s.guide = 99; if (!ui) document.body.classList.add('bare'); if (mech) W.ship.morph(true, true); for (let i = 0; i < 600 && (u.job || u.low.length); i++) u.step(true); u.t = 0; W.game.t = 5; }, [mech, ui]);
    await REELS[reel](s);
  } catch (e) { g.log.errors.push(e.message); }
  if (g.log.errors.length) { console.log(reel, size, tag, '有錯誤：', g.log.errors[0].slice(0, 400)); process.exitCode = 1; }
  await g.stop(); return { reel, size, tag, out };
}
const vers = [...old ? [['舊', path.join(path.resolve(old), 'dist')]] : [], ['新', DIST]], jobs = want.flatMap(r => sizes.flatMap(z => vers.map(([t, d]) => [r, z, d, t]))), res = [];
console.log(`${jobs.length} 段，同時拍 ${Math.max(1, Math.min(3, os.cpus().length - 1))} 段`);
await Promise.all(Array.from({ length: Math.max(1, Math.min(3, os.cpus().length - 1)) }, async () => { while (jobs.length) { const t = performance.now(), r = await shoot(...jobs.shift()); res.push(r); console.log(`${r.reel} ${r.size} ${r.tag}：${r.out.length} 張，${((performance.now() - t) / 1000).toFixed(0)} 秒`); } }));
// 拼底片：直向一排放得下，橫向四張一排
const g = await start({ width: 1800, height: 600, blind: true }), img = f => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
for (const r of want) for (const z of sizes) {
  const L = vers.map(([t]) => res.find(x => x.reel === r && x.size === z && x.tag === t)), n = z === 'tall' ? 8 : 4;
  await g.page.setContent(`<style>body{margin:0;background:#0b0f0e;color:#dfe8e2;font:15px sans-serif;width:1800px}div{display:grid;grid-template-columns:repeat(${n},1fr);gap:5px;padding:4px}figure{margin:0}img{width:100%;display:block}</style>` + L.map(o => `<div>${o.out.map(([f, t]) => `<figure><img src="${img(f)}">${old ? o.tag + '｜' : ''}${t}</figure>`).join('')}</div>`).join(''));
  await g.page.screenshot({ path: path.join(DIR, `${r}-${z}.jpg`), type: 'jpeg', quality: 88, fullPage: true });
}
await g.stop(); console.log('總覽圖：.shots/film/段落-尺寸.jpg');
