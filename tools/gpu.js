// 在真顯示卡上比較著色器：貼進遊戲網頁裡執行（不是 Node 程式）。做法與陷阱寫在 RENDERING.md 第 7 節。
// 用法：開 ?q=high&start=0&foes=0，載入這支後
//   注意：只換著色器文字，程式裡才做的處理（glsl.ts 的 unroll）不會套用；要比整版請用 gpu-battle.js
//   await gpuBoot('near', '分支的提交編號')   擺好鏡頭（orbit、near、low），載入那個提交的地表與雲著色器
//   gpuBoot('storm')                          連續猛轟到一半停住（亂數固定），接著 await split() 逐一藏起每樣東西，看各佔多少
//   queue([['名字', s => 改過的地表著色器], …]); await step()   每次呼叫最多跑 38 秒，沒跑完就再呼叫一次
// 一定要逐格交替新舊兩版、比成對的差值：顯示卡會自己換時脈，差一成。新著色器要先畫幾秒：驅動程式會先給一版粗略編譯，慢約 2 毫秒。
// 一定要等一格做完才送下一格（pace）：送太快會塞爆佇列，整個瀏覽器的 3D 會被關掉幾分鐘。
(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms)),
    mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  let W, gl, TX, scene;
  const draw = () => {
    W.air.update();
    W.post.render(scene, W.shakeCam, 0);
  };
  const pace = async () => {
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let k = 0;
    while (gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED && k++ < 500) await sleep(1);
    gl.deleteSync(s);
    if (gl.isContextLost()) throw Error('顯示卡中斷');
  };
  const timed = async () => {
    const q = gl.createQuery();
    gl.beginQuery(TX.TIME_ELAPSED_EXT, q);
    draw();
    gl.endQuery(TX.TIME_ELAPSED_EXT);
    await pace();
    let k = 0;
    while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && k++ < 200) await sleep(1);
    const t = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
    gl.deleteQuery(q);
    return t;
  };
  // 換上 A、換上 B 輪流畫 n 次：[A 的中位數, B 的中位數, 每對差值的中位數, 四分位]
  const duel = async (A, B, n = 30) => {
    const o = [[], []];
    for (let i = 0; i < n; i++)
      for (const s of i % 2 ? [1, 0] : [0, 1]) {
        (s ? B : A)();
        o[s].push(await timed());
      }
    A();
    const d = o[0].map((x, i) => x - o[1][i]).sort((a, b) => a - b);
    return [mid(o[0]), mid(o[1]), mid(d), d[n >> 2], d[(3 * n) >> 2]].map(x => +x.toFixed(2));
  };
  const dup = (m, frag, vert = m.vertexShader) => {
    const x = new m.constructor({ uniforms: m.uniforms, defines: m.defines, vertexShader: vert, fragmentShader: frag });
    for (const k of ['transparent', 'depthWrite', 'depthTest', 'side', 'blending', 'blendSrc', 'blendDst']) x[k] = m[k];
    x.uniforms = m.uniforms;
    return x;
  };
  const grain = n => {
    const d = new Uint8Array(n * n * n * 4);
    let s = 1234567;
    for (let i = 0; i < d.length; i++) {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      d[i] = (t ^ (t >>> 14)) >>> 24;
    }
    const t = new W.scars.scar.t.constructor(d, n, n);
    Object.assign(t, {
      isDataTexture: false,
      isData3DTexture: true,
      image: { data: d, width: n, height: n, depth: n },
      wrapS: 1000,
      wrapT: 1000,
      wrapR: 1000,
      minFilter: 1006,
      magFilter: 1006,
      generateMipmaps: false,
      needsUpdate: true,
    });
    return t;
  };
  const source = async (sha, G) => {
    const tx = async f => {
        const r = await fetch(`https://raw.githubusercontent.com/xiaotommy65-cyber/worldkiln/${sha}/src/${f}`);
        if (!r.ok) throw Error(f + ' ' + r.status);
        return r.text();
      },
      env = { GFX: G, NW: 8, NL: 6 },
      ev = s => new Function(...Object.keys(env), 'return `' + s.replaceAll('`', '') + '`')(...Object.values(env));
    const gs = await tx('js/glsl.ts');
    for (const m of gs.matchAll(/import LIB_(\w+)_GLSL from '\.\.\/(.*?)'/g)) env[m[1]] = ev(await tx(m[2]));
    for (const k of ['UNI', 'TRI']) env[k] = ev(gs.match(new RegExp('export const ' + k + ' = `([\\s\\S]*?)`;'))[1]);
    return async f => ev(await tx('shaders/' + f));
  };
  // 每 0.4 秒射一發，落點散在星球正面；每一發之間讓出時間，不會塞住網頁
  const storm = async (adv, n = 16) => {
    let r = 99;
    const old = Math.random;
    Math.random = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const w = innerWidth,
      h = innerHeight,
      m = Math.min(w, h);
    for (let i = 0; i < n; i++) {
      const p = W.pick(w / 2 + (Math.random() - 0.5) * m * 0.55, h / 2 + (Math.random() - 0.5) * m * 0.55);
      W.game.integrity = 100;
      if (p) W.WEAPONS[[3, 1, 2, 7, 5][i % 5]].fire(W.toLocal(p));
      for (let k = 0; k < 8; k++) {
        adv(0.05);
        await sleep(1);
      }
    }
    Math.random = old;
  };
  // 逐一藏起來比成對差值。SP 存進度，一次呼叫沒做完就再呼叫一次
  const naming = o => {
    const f = o.material.fragmentShader || '',
      g = o.material.vertexShader || '';
    return f.includes('void ground()')
      ? '地表'
      : f.includes('push+=')
        ? '雲'
        : g.includes('aA,aB,aC')
          ? '粒子'
          : o === W.swarm?.mesh
            ? '碎屑'
            : o === W.ship.hull
              ? '星艦'
              : (o.name || o.material.type) + ' 順序' + o.renderOrder + ' ' + f.replace(/\s+/g, ' ').slice(-70);
  };
  window.split = async (n = 12, ms = 38000) => {
    const t = performance.now(),
      S = (window.SP ||= { i: 0, res: [], M: null });
    if (!S.M) {
      S.M = [];
      scene.traverseVisible(
        o =>
          (o.isMesh || o.isPoints || o.isLine) &&
          o.material &&
          S.M.push([naming(o), () => (o.visible = true), () => (o.visible = false)]),
      );
      const all = S.M.slice();
      S.M.push(['全部物件（剩下的是後製）', () => all.forEach(x => x[1]()), () => all.forEach(x => x[2]())]);
      for (let i = 0; i < 30; i++) {
        draw();
        await pace();
      }
    }
    while (S.i < S.M.length && performance.now() - t < ms) {
      const [k, a, b] = S.M[S.i++];
      S.res.push([k, ...(await duel(a, b, n))]);
    }
    S.res.sort((a, b) => b[3] - a[3]);
    return JSON.stringify([S.i, S.M.length, S.res.slice(0, 14)]);
  };
  window.gpuBoot = async (view, sha, planet = 1) => {
    for (let i = 0; i < 100 && !(window.WORLDKILN?.post && WORLDKILN.univ?.focus); i++) await sleep(300);
    W = window.W = WORLDKILN;
    gl = window.gl = W.renderer.getContext();
    TX = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    scene = W.world.parent;
    W.hold = true;
    await sleep(300);
    W.store.off = true;
    W.gpu.lost = true;
    W.gpu.tm = null;
    W.perf.tick = () => {}; // 不動玩家的存檔；停掉遊戲自己的迴圈
    const u = W.univ,
      V = W.camera.position.constructor,
      R = W.rig,
      bake = () => {
        for (let i = 0; i < 600 && (u.job || u.low.length); i++) u.step(true);
      },
      adv = s => {
        for (let i = 0; i < s * 60; i++) W.advance(1 / 60);
      },
      q = u.planets[planet];
    W.skins.pick = window.PICK ||= W.skins.pick;
    bake();
    if (u.focus !== q) {
      u.dropFocus();
      u.finish(q);
      u.setFocus(q);
    }
    R.pos.copy(q.pos);
    bake();
    const cam = (a, y, d) => {
      const s = u.focus.pos.clone().negate().setY(0).normalize();
      W.camera.position.copy(
        s
          .applyAxisAngle(new V(0, 1, 0), a)
          .setY(y)
          .setLength(d),
      );
      adv(1);
      W.camera.position.setLength(d);
      adv(1 / 60);
    };
    if (view === 'orbit') cam(-0.55, 0.2, 3.4);
    else if (view === 'storm') {
      cam(-0.55, 0.2, 3.4);
      await storm(adv);
    } else if (view === 'near') cam(-0.55, 0.2, 1.8);
    else {
      cam(-0.6, 0.2, 2.4);
      u.undock();
      const P = u.near.p,
        n = W.camera.position.clone().normalize(),
        t = new V(0, 1, 0).cross(n).normalize();
      R.pos.copy(P.pos).addScaledVector(n, P.R * 1.13);
      W.camera.position.set(0, 0, 0);
      W.camera.up.copy(n);
      W.camera.lookAt(t.addScaledVector(n, -0.35));
      W.camera.up.set(0, 1, 0);
      adv(1);
    }
    W.shakeCam.copy(W.camera);
    W.ship.light();
    W.air.update();
    W.ship.shade();
    const L = [];
    scene.traverseVisible(o => o.isMesh && L.push(o));
    const find = s => L.find(o => (o.material.fragmentShader || '').includes(s)),
      globe = (window.globe = find('void ground()')),
      clouds = (window.clouds = find('push+=')),
      hull = W.ship.hull,
      un = (window.un = globe.material.uniforms);
    // 遊戲每畫一張都會重挑一次地表材質（planet.ts 的 skins）：不鎖住，換上去的會馬上被換回來，量到的永遠一樣快
    W.skins.pick = () => globe.material;
    if (sha) {
      un.uHurt ||= { value: 0 };
      un.tN ||= { value: grain(32) };
      const V3 = un.uCam.value.constructor;
      un.uSkyN ||= { value: new V3() };
      un.uSkyS ||= { value: new V3() };
      const Nn = un.uSkyN.value.copy(un.uCam.value).negate().normalize(),
        Ss = un.uSkyS.value.copy(un.uSun.value);
      Ss.addScaledVector(Nn, -Ss.dot(Nn)).normalize();
      const mapW = un.tA.value.image.width,
        F = (window.src = await source(sha, { air: 12, map: mapW, real: 0, blur: 8, pit: 1 })),
        O = { g: globe.material, c: clouds.material, r: hull.renderOrder, t: hull.material.transparent };
      window.O = O;
      window.N = { g: dup(O.g, await F('planet.frag'), await F('planet.vert')), c: dup(O.c, await F('clouds.frag')) };
      window.neu = n => {
        globe.material = n ? N.g : O.g;
        clouds.material = n ? N.c : O.c;
        hull.renderOrder = n ? -0.5 : O.r;
        hull.material.transparent = n ? false : O.t;
      };
      neu(1);
    }
    return [view, W.post.rt.width, W.post.rt.samples, +W.camera.position.length().toFixed(2)].join(' ');
  };
  window.queue = (list, m = N.g, ob = globe) => {
    window.J = { m, ob, M: [], i: 0, res: {} };
    for (const [k, f] of list) {
      const s = f(m.fragmentShader);
      if (s === m.fragmentShader) J.res[k] = '沒有改到';
      else J.M.push([k, dup(m, s)]);
    }
  };
  window.step = async (ms = 38000, n = 30, warm = 60) => {
    const t = performance.now(),
      { m, ob, M } = J;
    J.w ||= 0;
    while (J.w < warm && performance.now() - t < ms) {
      for (const [, x] of M) {
        ob.material = x;
        draw();
        await pace();
      }
      J.w++;
    }
    while (J.i < M.length && J.w >= warm && performance.now() - t < ms - n * 90) {
      const [k, x] = M[J.i++];
      J.res[k] = await duel(
        () => (ob.material = m),
        () => (ob.material = x),
        n,
      );
    }
    ob.material = m;
    return JSON.stringify([J.w, J.i, M.length, J.res]);
  };
  Object.assign(window, { draw, duel, dup, pace });
})();
