/* ───────────── 顯示卡中斷與復原 ─────────────
   手機把遊戲放到背景、記憶體不足或驅動重開時，瀏覽器可能收走顯示卡資源。
   Three.js 會自己重建模型與著色器，但烤在顯示卡裡的地表、行星與天空要由 univ.regen() 重畫。 */
const gpu = {
  lost: false,
  t: 0,
  // 武器與特效的著色器先在背景編譯好，第一次開火、第一次切視角時才不會頓一下
  async warm(now) {
    if (!now && !renderer.extensions.has('KHR_parallel_shader_compile')) return; // 不支援背景編譯的裝置先編反而會卡住開始畫面
    for (const p of [asteroids, gates, bombs, shells, holes, rods, hoops, piles, ropes, lances])
      if (!p.idle.length) p.put(p.get());
    fort.build();
    const g = new THREE.Group(),
      q = quad.geometry;
    for (const k in EXO) g.add(new THREE.Mesh(q, EXO[k].m));
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(post.rt);
    const w = [renderer.compileAsync(scene, camera), renderer.compileAsync(g, camera, scene)];
    cockpit.build(ship.mech ? 1 : 0);
    w.push(renderer.compileAsync(cockpit.scene, cockpit.cam));
    renderer.setRenderTarget(rt);
    await Promise.all(w);
  },
  // 分段計時（效能測試時才開）。多數手機瀏覽器不開放這個功能，報告會寫明量不到
  tm: null,
  mark(n) {
    const T = this.tm;
    if (!T) return;
    const gl = renderer.getContext();
    if (T.cur) gl.endQuery(T.x.TIME_ELAPSED_EXT);
    T.cur = null;
    if (n && T.q.length < 60) {
      T.cur = gl.createQuery();
      gl.beginQuery(T.x.TIME_ELAPSED_EXT, T.cur);
      T.q.push([n, T.cur]);
    }
  },
  time(on) {
    if (on) {
      const x = renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2');
      this.tm = x ? { x, q: [], sum: {}, cur: null } : null;
      return;
    }
    const T = this.tm;
    if (!T) return null;
    this.mark();
    this.tm = null;
    for (const [, q] of T.q) renderer.getContext().deleteQuery(q);
    return T.sum;
  },
  poll() {
    const T = this.tm;
    if (!T || T.cur) return;
    const gl = renderer.getContext(),
      bad = gl.getParameter(T.x.GPU_DISJOINT_EXT);
    while (T.q.length) {
      const [n, q] = T.q[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      T.q.shift();
      gl.deleteQuery(q);
      if (bad || !(v >= 0 && v < 1e3)) continue;
      const s = (T.sum[n] ||= [0, 0, 0]);
      s[0] += v;
      s[1]++;
      s[2] = Math.max(s[2], v);
    }
  },
  say(s) {
    $('#bootmsg').textContent = s;
    $('#boot').classList.remove('off');
  },
  init() {
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.lost = true;
      input.down = false;
      sfx.hide(true);
      store.save();
      this.say('畫面停住，正在重新載入…');
      this.t = setTimeout(() => this.say('畫面沒有回來，請重新整理。進度已保存。'), 8000);
    });
    // 比 Three.js 晚註冊，所以輪到這裡時它已經重建完成
    canvas.addEventListener('webglcontextrestored', () => {
      clearTimeout(this.t);
      univ.regen();
      this.warm();
      this.lost = false;
      if (!document.hidden) sfx.hide(false);
      $('#boot').classList.add('off');
    });
  },
};
gpu.init();
