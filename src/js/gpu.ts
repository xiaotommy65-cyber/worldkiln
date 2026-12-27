/* ───────────── 顯示卡中斷與復原 ─────────────
   手機把遊戲放到背景、記憶體不足或驅動重開時，瀏覽器可能收走顯示卡資源。
   Three.js 會自己重建模型與著色器，但烤在顯示卡裡的地表、行星與天空要由 univ.regen() 重畫。 */
import * as THREE from './three';
import { $, PLANETS, typeOf } from './core';
import { bakeMat, camera, canvas, post, quad, renderer, scene } from './render';
import { air, detail, skins } from './planet';
import { store } from './store';
import { EXO, far, heaven, rig, skyBake, stars, systemOf, univ } from './universe';
import { ui } from './ui';
import { map } from './map';
import { ship } from './ship';
import { dof } from './dof';
import { cockpit } from './cockpit';
import { helm } from './helm';
import { pike } from './pike';
import { asteroids, bombs, gates, holes, hoops, rods, shells } from './weapons';
import { piles, ropes } from './arms';
import { fort } from './fort';
import { lances } from './lance';
import { sfx } from './sound';
import { input } from './input';
import { late } from './late';
import { bay } from './bay';

export const gpu = {
  lost: false,
  boot: true, // 還在準備第一個畫面：這段時間不收按鍵、不寫存檔
  t: 0,
  // 能不能在背景編譯著色器。不能的裝置用到才編，和以前一樣
  get side() {
    return renderer.extensions.has('KHR_parallel_shader_compile');
  },
  // 把這些物件的著色器送去背景編譯；到齊了沒有用 ready() 問
  send(list: any) {
    const L = { traverse: (f: any) => list.forEach(f), traverseVisible: (f: any) => list.forEach(f) },
      rt = renderer.getRenderTarget();
    renderer.setRenderTarget(post.rt);
    const s = [...renderer.compile(L as any, camera, scene)];
    renderer.setRenderTarget(rt);
    return s;
  },
  ready: (m: any) => (renderer.properties.get(m) as any).currentProgram?.isReady(),
  has: (m: any) => !!(renderer.properties.get(m) as any).currentProgram,
  /* 不能在背景編譯的裝置（手機的 Chrome 常見）沒辦法問「編好了沒」，太早用會整個停住等它：換星系時停過 0.35 秒。
     所以一次只送一支，隔幾幀再送下一支，送出後再隔幾幀才用 */
  late: new WeakMap<object, number>(),
  gap: 0,
  drop(M: any[]) {
    let ok = true;
    this.gap--;
    for (const m of M) {
      if (!this.has(m)) {
        ok = false;
        if (this.gap > 0) continue;
        this.send([new THREE.Mesh(quad.geometry, m)]);
        this.late.set(m, 10);
        this.gap = 4;
        continue;
      }
      const n = this.late.get(m) || 0;
      if (n) {
        this.late.set(m, n - 1);
        ok = false;
      }
    }
    return ok;
  },
  /* 編好不等於能用：手機的驅動到第一次真的拿來畫時才做完最後一步，而且我們會同時去問它有哪些參數，
     問的那一刻要等前面排隊的事全做完。換星系時停 0.2 秒、又沒有新著色器，最像是這個。所以先畫一次極小的 */
  tiny: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }),
  prime(m: any, rt?: any) {
    if (!this.has(m)) return;
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(rt || this.tiny);
    const o = new THREE.Mesh(quad.geometry, m);
    o.frustumCulled = false;
    const S = new THREE.Scene();
    S.add(o);
    renderer.render(S, camera);
    renderer.setRenderTarget(was);
  },
  /** 場景裡的零件不方便單獨畫，只先問好參數 */
  ask(m: any) {
    const p = (renderer.properties.get(m) as any).currentProgram;
    p?.getUniforms();
    p?.getAttributes();
  },
  // 這型星球的這幾層編好了嗎？還沒送出就送出
  baked(p: any, ks: any) {
    if (!this.side) return this.drop(ks.map((k: any) => bakeMat(typeOf(p).surface, k)));
    return ks
      .map((k: any) => {
        const m = bakeMat(typeOf(p).surface, k);
        if (!(renderer.properties.get(m) as any).currentProgram) this.send([new THREE.Mesh(quad.geometry, m)]);
        return this.ready(m);
      })
      .every(Boolean);
  },
  // 啟動：第一個畫面要用的著色器一起送出，邊等邊回報進度。一支一支等的話，時間會加在一起
  async first(p: any) {
    if (!this.side) return;
    const q = (m: any) => new THREE.Mesh(quad.geometry, m),
      L = [
        detail.m,
        air.m,
        air.v,
        air.h,
        air.b,
        skyBake,
        heaven.m,
        post.down,
        post.up,
        post.meter,
        post.comp,
        post.upx,
      ].map(q);
    for (const k of [0, 1, 2, 3]) L.push(q(bakeMat(typeOf(p).surface, k)));
    L.push(far.mesh as any);
    scene.traverseVisible(o => (o as any).material && L.push(o as any));
    // 這一版在這台開過的話，瀏覽器多半記得編好的結果，照原本的方式一支一支拿最快；而且背景編的有時不會被記住，這樣也會補上。
    // 拿第一支就要很久，代表記錄被清掉了，改回同時編
    const id = L.reduce((h, o) => {
      const s = JSON.stringify(o.material.defines || '') + o.material.vertexShader + o.material.fragmentShader;
      for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
      return h;
    }, 7);
    const mem = (v?: any) => {
      try {
        if (v === undefined) return localStorage.getItem('worldkiln.gpu');
        localStorage.setItem('worldkiln.gpu', v);
      } catch {
        return null; // 無痕模式等不能存的情況：每次都同時編
      }
    };
    if (mem() === '' + id) {
      const t = performance.now();
      detail.bake();
      if (performance.now() - t < 800) return;
    }
    const all = this.send(L);
    for (;;) {
      if (this.lost || renderer.getContext().isContextLost()) {
        await new Promise(r => setTimeout(r, 100));
        continue;
      }
      if (all.some(m => !(renderer.properties.get(m) as any).currentProgram)) this.send(L); // 顯示卡中斷過，重送
      const n = all.filter(m => this.ready(m)).length;
      if (n >= all.length) break;
      $('#bootmsg').textContent = `引擎點火，正在準備畫面 ${Math.round((n / all.length) * 100)}%`;
      await new Promise(r => setTimeout(r, 30));
    }
    $('#bootmsg').textContent = '引擎點火，正在生成星球…';
    mem(id);
  },
  // 第一個畫面用不到、另外下載的部分。沒網路就先不管，真的用到時會再試
  async extra() {
    await Promise.allSettled([bay.load(), fort.load(), late.patches.load(), late.tuner.load(), late.drone.load()]);
  },
  // 武器與特效的著色器先在背景編譯好，第一次開火、第一次切視角時才不會頓一下
  async warm(now?: any) {
    if (!now && !this.side) return this.drip();
    for (const p of [asteroids, gates, bombs, shells, holes, rods, hoops, piles, ropes, lances])
      if (!p.idle.length) p.put(p.get());
    await this.extra();
    pike.build();
    const g = new THREE.Group(),
      q = quad.geometry;
    for (const k in EXO) g.add(new THREE.Mesh(q, (EXO as any)[k].m));
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(post.rt);
    const w = [renderer.compileAsync(scene, camera), renderer.compileAsync(g, camera, scene)];
    cockpit.build(ship.mech ? 1 : 0);
    w.push(renderer.compileAsync(cockpit.scene, cockpit.cam), renderer.compileAsync(cockpit.mask, cockpit.cam));
    w.push(dof.warm(camera) as Promise<any>);
    renderer.setRenderTarget(null); // 頭盔的線條直接畫在畫布上
    w.push(helm.warm());
    renderer.setRenderTarget(rt);
    await Promise.all(w);
    if (!now) this.stock();
  },
  /** 效能測試的準備階段：不必等玩家開選單，直接編 */
  eager: false,
  made: 0,
  /** 不能在背景編譯時：趁開始畫面、選單、星圖開著，一次編一支。編的那一下畫面會頓，所以飛行與戰鬥中不做 */
  async drip() {
    const calm = async () => {
        do await new Promise(r => setTimeout(r, this.eager ? 30 : 150));
        while (this.lost || this.leaving || !(this.eager || ui.on || map.on));
      },
      make = async (o: any) => {
        if (!o.material || this.has(o.material)) return;
        await calm();
        old();
        this.send([o]);
        // 下一次輪到時才畫，不在同一刻等它編完
        old = o.name === 'q' ? () => this.prime(o.material, rt) : () => this.ask(o.material);
        this.made++;
      },
      Q = (m: any) => Object.assign(new THREE.Mesh(quad.geometry, m), { name: 'q' });
    let old = () => {},
      rt: any = post.rt;
    for (const m of skins.all) await make(Q(m));
    await calm();
    old();
    old = () => {};
    skins.ok.fill(true);
    rt = this.tiny;
    // 眼前的恆星系、附近幾個，最後才是其他型
    const near = [univ.star, ...stars.near(univ.gal, 6).map((x: any) => x.s)].flatMap((s: any) => systemOf(s)),
      T = new Set([...near, ...PLANETS].map((p: any) => (p.surface ?? typeOf(p).surface) as number));
    for (const t of T) for (const k of [0, 1, 2, 3]) await make(Q(bakeMat(t, k)));
    await calm();
    for (const p of [asteroids, gates, bombs, shells, holes, rods, hoops, piles, ropes, lances])
      if (!p.idle.length) p.put(p.get());
    const L: any[] = [];
    old();
    old = () => {};
    rt = post.rt;
    scene.traverse(o => L.push(o));
    for (const k in EXO) L.push(Q((EXO as any)[k].m));
    for (const o of L) await make(o);
    await calm();
    old();
    this.full = true;
  },
  // 各種星球的烘焙著色器趁空檔一種一種編好，之後躍遷到沒去過的星球種類也不必等。一次只編一種，免得搶走太多時間
  async stock() {
    if (!this.side) return;
    const S = skins.all.slice(1);
    this.send(S.map(m => new THREE.Mesh(quad.geometry, m)));
    while (!S.every(m => this.ready(m))) await new Promise(r => setTimeout(r, 60));
    skins.ok.fill(true);
    const T = [...new Set([...univ.planets, ...PLANETS].map(p => (p.surface ?? typeOf(p).surface) as number))];
    for (const t of T) {
      const L = [0, 1, 2, 3].map(k => bakeMat(t, k)).filter(m => !(renderer.properties.get(m) as any).currentProgram);
      while (this.hush) await new Promise(r => setTimeout(r, 500));
      if (L.length) this.send(L.map(m => new THREE.Mesh(quad.geometry, m)));
      while (this.lost || rig.mode === 'warp' || !L.every(m => this.ready(m))) {
        if (this.lost) return; // 復原後 warm() 會再叫一次
        await new Promise(r => setTimeout(r, 60));
      }
      for (const m of L) {
        while (this.hush) await new Promise(r => setTimeout(r, 500));
        this.prime(m);
        await new Promise(r => setTimeout(r, 30));
      }
    }
    this.full = true;
  },
  full: false, // 全部編好了沒
  /* 正要重新整理或離開：先別再送新的著色器。剛好在換頁那一刻第一次用到一支，舊頁面偶爾會整個卡死、換不過去。
     有些連結會問要不要離開、最後卻沒走，所以只停十秒，不是永遠停 */
  gone: -1e9,
  /** 站在地面上時背後也不編：全部的力氣留給眼前 */
  get hush() {
    return this.leaving || !!late.ground.now?.ground.on;
  },
  get leaving() {
    return performance.now() - this.gone < 10000;
  },
  // 分段計時（效能測試時才開）。多數手機瀏覽器不開放這個功能，報告會寫明量不到
  tm: null as any,
  mark(n?: any) {
    const T = this.tm;
    if (!T) return;
    const gl = renderer.getContext();
    if (T.cur) (gl as any).endQuery(T.x.TIME_ELAPSED_EXT);
    T.cur = null;
    if (n && T.q.length < 60) {
      T.cur = (gl as any).createQuery();
      (gl as any).beginQuery(T.x.TIME_ELAPSED_EXT, T.cur);
      T.q.push([n, T.cur]);
    }
  },
  time(on: boolean) {
    if (on) {
      const x = renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2');
      this.tm = x ? { x, q: [], sum: {}, cur: null } : null;
      return;
    }
    const T = this.tm;
    if (!T) return null;
    this.mark();
    this.tm = null;
    for (const [, q] of T.q) (renderer.getContext() as any).deleteQuery(q);
    return T.sum;
  },
  poll() {
    const T = this.tm;
    if (!T || T.cur) return;
    const gl = renderer.getContext(),
      bad = gl.getParameter(T.x.GPU_DISJOINT_EXT);
    while (T.q.length) {
      const [n, q] = T.q[0];
      if (!(gl as any).getQueryParameter(q, (gl as any).QUERY_RESULT_AVAILABLE)) break;
      const v = (gl as any).getQueryParameter(q, (gl as any).QUERY_RESULT) / 1e6;
      T.q.shift();
      (gl as any).deleteQuery(q);
      if (bad || !(v >= 0 && v < 1e3)) continue;
      const s = (T.sum[n] ||= [0, 0, 0]);
      s[0] += v;
      s[1]++;
      s[2] = Math.max(s[2], v);
    }
  },
  /* 效能測試時才開：哪些呼叫會停下來等顯示卡，各等了多久。手機量不到顯示卡的時間，卡頓只能從這裡找原因 */
  spent: {} as Record<string, number>,
  watch(on: boolean) {
    const gl = renderer.getContext() as any;
    for (const [name, F] of Object.entries({
      問著色器: [
        'getProgramParameter',
        'getActiveUniform',
        'getActiveAttrib',
        'getUniformLocation',
        'getAttribLocation',
      ],
      編著色器: ['compileShader', 'linkProgram', 'getShaderParameter'],
      讀回: ['readPixels', 'getBufferSubData', 'clientWaitSync'],
      上傳: [
        'texImage2D',
        'texSubImage2D',
        'texImage3D',
        'texSubImage3D',
        'texStorage2D',
        'bufferData',
        'bufferSubData',
      ],
      畫: ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'blitFramebuffer', 'clear'],
    }))
      for (const k of F) {
        delete gl[k];
        if (!on) continue;
        const f = gl[k];
        gl[k] = (...a: any[]) => {
          const t = performance.now(),
            r = f.apply(gl, a);
          this.spent[name] = (this.spent[name] || 0) + performance.now() - t;
          return r;
        };
      }
    this.spent = {};
  },
  /** 上次問到現在各等了多久，5 毫秒以上才列 */
  waits() {
    const s = Object.entries(this.spent)
      .filter(e => e[1] >= 5)
      .sort((a, b) => b[1] - a[1])
      .map(([n, v]) => `，${n} ${v.toFixed(0)}`)
      .join('');
    this.spent = {};
    return s;
  },
  say(s: string) {
    $('#bootmsg').textContent = s;
    $('#boot').classList.remove('off');
  },
  init() {
    addEventListener('beforeunload', () => (this.gone = performance.now()));
    canvas.addEventListener('webglcontextlost', (e: any) => {
      e.preventDefault();
      this.lost = true;
      input.down = false;
      sfx.hide(true);
      store.save();
      this.say('畫面停住，正在重新載入…');
      this.t = setTimeout(() => {
        this.say('畫面沒有回來。點一下重新載入，會從剛才的地方繼續。'); // 裝成 App 時沒有重新整理鈕，所以點畫面就好
        $('#boot').onclick = () => location.reload();
      }, 8000);
    });
    // 比 Three.js 晚註冊，所以輪到這裡時它已經重建完成
    canvas.addEventListener('webglcontextrestored', () => {
      clearTimeout(this.t);
      $('#boot').onclick = null;
      univ.regen();
      late.ground.now?.earth.regen();
      this.warm();
      this.lost = false;
      if (!document.hidden) sfx.hide(false);
      if (!this.boot) $('#boot').classList.add('off');
    });
  },
};
gpu.init();
post.mark = n => gpu.mark(n);
