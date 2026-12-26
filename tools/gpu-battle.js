// 在真顯示卡上比較兩個提交的「連續轟炸」：貼進遊戲網頁裡執行（不是 Node 程式）。gpu.js 只換著色器，這支連程式一起換。
// 用法：開公開網站任何一頁，貼上這支
//   sessionStorage.gpNew = await gbuild('提交編號')     當場組出那個提交的單檔版，約 20 秒
//   改開 fonts/OFL.txt?q=mid&start=0&foes=0，再貼一次，document.open(); document.write(sessionStorage.gpNew); document.close()
//   heavy(3).then(r => (window.out = r))              連射 6 秒 × 3 組，回傳毫秒：[中位數, 九成, 最高]
// 直接在公開網站上跑 heavy() 就是目前的線上版。兩版至少交錯量兩輪：同一版的靜止畫面會因時脈差到五成。做完記得 sessionStorage.clear()。
window.gbuild = async sha => {
  const RAW = `https://raw.githubusercontent.com/xiaotommy65-cyber/worldkiln/${sha}/`, U = 'https://unpkg.com/', E = U + 'esbuild-wasm@0.28.2/', T3 = U + 'three@0.188.0/';
  if (!window.esbuild) { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = E + 'lib/browser.min.js'; s.integrity = 'sha384-MPDDqsT6vNmgyOK76eC1U1J1u1QaMnKaen8Hh3noGSxknwnxTPfooFCaKtiq14ST'; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = no; document.head.append(s); }); await esbuild.initialize({ wasmURL: E + 'esbuild.wasm' }); }
  const got = async (u, k = 'text') => { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); return r[k](); };
  const plugin = { name: 'web', setup(b) {
    b.onResolve({ filter: /.*/ }, a => {
      if (a.path.startsWith('data:')) return { external: true };
      if (a.path === 'three') return { path: T3 + 'build/three.module.js', namespace: 'web' };
      if (a.path.startsWith('three/addons/')) return { path: T3 + 'examples/jsm/' + a.path.slice(13), namespace: 'web' };
      let p = new URL(a.path, a.kind === 'entry-point' ? RAW : a.importer).href; if (!/\.[a-z0-9]+$/.test(p.split('/').pop())) p += '.ts'; return { path: p, namespace: 'web' };
    });
    b.onLoad({ filter: /.*/, namespace: 'web' }, async a => {
      const x = a.path.split('.').pop();
      if (a.path.endsWith('/js/files.ts')) return { contents: 'export const FILES={};', loader: 'js' };
      if (/^(woff2|webp|png)$/.test(x)) return { contents: new Uint8Array(await got(a.path, 'arrayBuffer')), loader: 'dataurl' };
      const s = await got(a.path);
      if (/^(frag|vert|glsl)$/.test(x)) { const n = [...new Set([...s.matchAll(/\$\{(\w+)/g)].map(m => m[1]))], G = n.filter(k => k !== 'GFX'); return { contents: (G.length ? `import {${G}} from ${JSON.stringify(RAW + 'src/js/glsl.ts')};` : '') + (n.includes('GFX') ? `import {GFX} from ${JSON.stringify(RAW + 'src/js/core.ts')};` : '') + 'export default `' + s.replace(/\\/g, '\\\\') + '`;', loader: 'js' }; }
      return { contents: s, loader: x === 'mjs' ? 'js' : x };
    });
  } };
  const r = await esbuild.build({ entryPoints: { main: 'src/js/main.ts', style: 'src/app.css' }, bundle: true, write: false, outdir: '/o', format: 'esm', target: 'esnext', charset: 'utf8', minify: true, logLevel: 'silent', tsconfigRaw: {}, plugins: [plugin] });
  const f = x => r.outputFiles.find(o => o.path.endsWith(x)).text;
  return (await got(RAW + 'src/index.html')).replace('<!--@head-->', () => `<style>${f('.css')}</style>`).replace('<!--@main-->', () => `<script type="module">${f('.js').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>`);
};
window.heavy = async (seeds = 3, every = 1 / 6, secs = 6, show) => {
  const sleep = ms => new Promise(r => { const t = performance.now() + ms, c = new MessageChannel(); c.port1.onmessage = () => (performance.now() >= t ? (c.port1.close(), r()) : c.port2.postMessage(0)); c.port2.postMessage(0); }); /* 分頁在背景時 setTimeout 會被放慢到一秒一次 */ for (let i = 0; i < 150 && !(window.WORLDKILN?.post && WORLDKILN.univ?.focus); i++) await sleep(200);
  const W = WORLDKILN, gl = W.renderer.getContext(), TX = gl.getExtension('EXT_disjoint_timer_query_webgl2'), u = W.univ, V = W.camera.position.constructor, scene = W.world.parent;
  W.hold = true; await sleep(300); W.store.off = true; W.gpu.lost = true; W.gpu.tm = null; W.perf.tick = () => {};
  const adv = s => { for (let i = 0; i < Math.round(s * 60); i++) W.advance(1 / 60); }, stat = a => { const b = a.slice().sort((x, y) => x - y); return [b[b.length >> 1], b[(b.length * .9) | 0], b[b.length - 1]].map(x => +x.toFixed(1)); };
  const pace = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); let k = 0; while (gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED && k++ < 800) await sleep(1); gl.deleteSync(s); if (gl.isContextLost()) throw Error('顯示卡中斷'); };
  const draw = () => { W.shakeCam.copy(W.camera); W.ship.light?.(); W.air.update(); W.ship.shade?.(); W.post.render(scene, W.shakeCam, 0); };
  const timed = async () => { if (!TX) { const t = performance.now(); draw(); await pace(); return performance.now() - t; } const q = gl.createQuery(); gl.beginQuery(TX.TIME_ELAPSED_EXT, q); draw(); gl.endQuery(TX.TIME_ELAPSED_EXT); await pace(); let k = 0; while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && k++ < 300) await sleep(1); const t = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); return t; };
  if (!window.ready) { for (let i = 0; i < 600 && (u.job || u.low.length); i++) u.step(true); W.rig.pos.copy(u.focus.pos); }
  const cam = () => { const s = u.focus.pos.clone().negate().setY(0).normalize(); W.camera.position.copy(s.applyAxisAngle(new V(0, 1, 0), -.55).setY(.2).setLength(3.4)); adv(1); W.camera.position.setLength(3.4); adv(1 / 60); };
  cam(); const R0 = Math.random, idle = [], all = [], w = innerWidth, h = innerHeight, L = [[3, -.05, -.08], [2, .06, .05], [1, 0, -.02], [7, -.08, .09], [5, .04, 0], [2, -.02, .06], [1, .05, -.06]];
  for (let i = 0; i < 25; i++) { const t = await timed(); if (i > 9) idle.push(t); }
  const by = [];
  for (let s = window.ready ? 0 : -1; s < seeds; s++) { // -1 是暖機，不計
    let r = 99 + s * 7919; Math.random = () => (r = r * 16807 % 2147483647) / 2147483647; const a = []; let k = 0, n = 0;
    try { for (let t = 0; t < secs; t += every) { if (t >= n) { const [q, x, y] = L[k++ % L.length], p = W.pick(w / 2 + x * h * 1.6, h / 2 + y * h * 1.6); if (p) W.WEAPONS[q].fire(W.toLocal(p)); n += .4; } W.game.integrity = 100; adv(every); a.push(await timed()); if (show && s === seeds - 1 && t >= show) break; } } finally { Math.random = R0; }
    if (s >= 0) { by.push(stat(a)); all.push(...a); } if (!show) adv(9);
  }
  window.ready = 1; return JSON.stringify({ px: W.post.rt.width + 'x' + W.post.rt.height, ms: W.post.rt.samples, hw: !!TX, idle: stat(idle), all: stat(all), over: +(all.filter(x => x > 16.7).length / all.length).toFixed(2), by, mode: W.game.mode });
};
