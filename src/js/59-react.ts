/* ───────────── 八種星球各有反應：打到一定程度，由最後中彈的地方引發那型星球的招牌反應 ─────────────
   傷害都從 damage() 累積過來，所以每把武器（包括持續照射的）都會觸發。反應自己造成的傷害不再累積，不會無限連鎖。 */
const REACT = [
  // 0 類地：地殼沿斷層一路裂開
  {
    tip: '地殼撐不住了，斷層一路裂開',
    go(R, n) {
      const p = n.clone(),
        d = tangent(n).applyAxisAngle(n, rnd(0, TAU));
      sfx.play('quake', { gain: 0.5, rate: 0.8 });
      for (let i = 0; i < 9; i++)
        R.at(i * 0.1, () => {
          d.applyAxisAngle(p, rnd(-0.45, 0.45));
          const w = d.clone();
          R.dig(p, { r: 0.034 - i * 0.002, depth: 0.7, jag: 0.7, dark: 1.5, axis: w, k: 2.6 }, 0.16);
          burst(toWorld(p), { sparks: 9, fire: 3, smoke: 2, debris: 3, s: 0.6, v: 0.6 });
          fx.light(p, { h: 0.08, c: [4, 1.8, 0.6], d: 0.4, f: 24 });
          fx.punch(0.07);
          R.go(p, d, 0.085);
        });
    },
  },
  // 1 熔岩：岩漿噴泉，落下來的熔岩會再燒一片
  {
    tip: '岩漿庫被打穿，噴泉湧出來了',
    go(R, n) {
      R.dig(n, { r: 0.06, depth: 0.8, jag: 0.6, dark: 1.6 }, 0.5);
      sfx.play('erupt', { gain: 0.6 });
      fx.punch(0.3);
      for (let i = 0; i < 34; i++)
        R.at(i * 0.07, () => {
          const w = toWorld(n),
            k = 1 - i / 40;
          R.spray(w, K.SPARK, 9, [1.1 * k, 2.4 * k], 0.62, [0.9, 1.9], [0.009, 0.02], [5, 1.7, 0.3]);
          if (i % 2) R.spray(w, K.SMOKE, 1, [0.4, 0.9], 0.3, [1.2, 2.2], [0.05, 0.09], [0.05, 0.035, 0.03]);
          R.spray(w, K.FIRE, 2, [0.6 * k, 1.5 * k], 0.3, [0.4, 0.8], [0.03, 0.06], [2.2, 0.6, 0.12]);
          if (i % 2 === 0) R.rock(w, [0.6 * k, 1.05 * k], 0.55, 0.02, i % 4 === 0, 1);
          if (i % 6 === 0) fx.light(n, { h: 0.14, c: [6 * k, 2.1 * k, 0.5 * k], d: 0.6, f: 14 });
        });
    },
  },
  // 2 冰封：冰殼放射狀裂開，裂縫接著噴出冰霧
  {
    tip: '冰殼整片裂開了',
    go(R, n) {
      R.dig(n, { r: 0.075, depth: 1, heat: 0, scorch: 1, jag: 0.6, dark: 1.4, rays: 8, rayLen: 3 }, 0.7);
      fx.wave(n, { d: 1.1, max: 0.5, w: 0.014, c: [0.6, 1.3, 1.7] });
      fx.punch(0.35, 0.03);
      sfx.play('quake', { gain: 0.4, rate: 1.7 });
      sfx.play('rack', { gain: 0.5, rate: 0.6 });
      const w = toWorld(n);
      R.spray(w, K.SPARK, 60, [0.4, 1.4], 0.7, [0.7, 1.8], [0.004, 0.009], [1.1, 2, 2.6]);
      for (let i = 0; i < 12; i++) R.rock(w, [0.4, 0.9], 0.6, 0.02, 0, 0);
      for (let j = 0; j < 4; j++) {
        const q = R.near(n, 0.12, 0.24);
        for (let i = 0; i < 9; i++)
          R.at(0.25 + j * 0.18 + i * 0.07, () => {
            R.spray(toWorld(q), K.SMOKE, 1, [0.5, 0.8], 0.06, [0.9, 1.5], [0.03, 0.05], [0.32, 0.42, 0.5]);
            R.spray(toWorld(q), K.SPARK, 3, [0.6, 1.1], 0.1, [0.5, 0.9], [0.003, 0.006], [1, 1.7, 2.1]);
          });
      }
    },
  },
  // 3 荒岩：重力小，大石塊拋得很高，再像雨一樣砸回來
  {
    tip: '岩塊被拋上天，要砸回來了',
    go(R, n) {
      R.dig(n, { r: 0.065, depth: 0.9, jag: 0.8, dark: 1.7, heat: 0.5 }, 0.5);
      fx.punch(0.35, 0.03);
      sfx.play('quake', { gain: 0.5, rate: 1.1 });
      const w = toWorld(n);
      for (let i = 0; i < 26; i++) R.rock(w, [0.75, 1.05], 0.42, rnd(0.014, 0.034), i % 2 ? 0 : 1, 0.25);
      R.spray(w, K.SMOKE, 16, [0.1, 0.5], 0.4, [1.4, 2.8], [0.05, 0.1], [0.12, 0.1, 0.085]);
      R.spray(w, K.SPARK, 22, [0.4, 1.2], 0.6, [0.5, 1.2], [0.003, 0.006], [2, 1.3, 0.7]);
    },
  },
  // 4 氣態巨行星：沒有地面可裂，氣層被點燃，雷暴往外擴散
  {
    tip: '氣層被點燃，引發巨型雷暴',
    go(R, n) {
      sfx.play('flare', { gain: 0.4, rate: 0.7 });
      for (let i = 0; i < 2; i++) fx.wave(n, { d: 2.4, max: 0.7, w: 0.03, c: [0.5, 0.25, 0.11], delay: i * 0.5 });
      R.dig(n, { r: 0.12, depth: 0.2, jag: 0.8, dark: 1.3, heat: 0.8 }, 0.9);
      for (let i = 0; i < (CALM ? 5 : 13); i++)
        R.at(0.2 + i * (CALM ? 0.4 : 0.16) + rnd(0, 0.08), () => {
          const q = R.near(n, 0.08, 0.16 + i * 0.045);
          fx.light(q, { h: 0.05, c: [3, 4, 6.4], d: 0.22, f: 20 });
          R.spray(toWorld(q), K.SPARK, 12, [0.1, 0.8], 0.7, [0.18, 0.45], [0.004, 0.008], [1.6, 2.4, 4.4]);
          R.dig(q, { r: 0.022, depth: 0.1, jag: 0.9, heat: 0.7, exo: 0.7, dark: 1.3 }, 0.05);
          if (i % 3 === 0) sfx.play('missile', { gain: 0.22, rate: rnd(1.3, 1.8) });
        });
    },
  },
  // 5 海洋：巨浪一圈圈往外推，沿岸城市依序被淹
  {
    tip: '巨浪來了，沿岸城市正被淹沒',
    go(R, n) {
      sfx.play('wind', { gain: 0.5, rate: 0.7 });
      fx.punch(0.25);
      for (let i = 0; i < 3; i++)
        fx.wave(n, { d: 2.8, max: 1, w: 0.03 - i * 0.006, c: [0.55, 1.05, 1.2], delay: i * 0.3 });
      for (let i = 0; i < 16; i++)
        R.at(i * 0.06, () => {
          const w = toWorld(n);
          R.spray(w, K.SMOKE, 1, [0.5, 1], 0.12, [1, 1.8], [0.04, 0.08], [0.3, 0.37, 0.41]);
          R.spray(w, K.SPARK, 7, [0.7, 1.5], 0.3, [0.6, 1.3], [0.004, 0.008], [0.9, 1.5, 1.8]);
        });
      R.dig(n, { r: 0.05, depth: 0.5, heat: 0.12, scorch: 0.5, dark: 1.4 }, 0.6);
      for (const [c, a] of R.towns(n, 0.95, 9))
        R.at(0.12 + a * 1.3, () => {
          R.dig(c, { r: 0.02, depth: 0.15, heat: 0, scorch: 0.25, jag: 0.8, dark: 2.6 }, 0.06);
          R.spray(toWorld(c), K.SPARK, 8, [0.2, 0.7], 0.3, [0.4, 0.8], [0.003, 0.006], [0.9, 1.5, 1.8]);
        });
    },
  },
  // 6 結晶：晶脈共鳴，一處碎就傳到下一處
  {
    tip: '晶脈產生共鳴，連鎖碎裂',
    go(R, n) {
      let p = n.clone();
      const d = tangent(n).applyAxisAngle(n, rnd(0, TAU));
      for (let i = 0; i < 8; i++)
        R.at(i * 0.17, () => {
          const w = toWorld(p),
            c = i % 2 ? [1.9, 1, 2.7] : [0.8, 2, 2.4];
          R.dig(p, { r: 0.036, depth: 0.7, jag: 1, heat: 0.25, scorch: 0.5, dark: 1.4, rays: 5, rayLen: 1.1 }, 0.16);
          R.spray(w, K.SPARK, 26, [0.3, 1.5], 0.65, [0.5, 1.4], [0.004, 0.011], c);
          for (let k = 0; k < 3; k++) R.rock(w, [0.4, 0.9], 0.6, 0.016, 0, 0);
          fx.wave(p, { d: 0.55, max: 0.17, w: 0.01, c: c.map(v => v * 0.5) });
          fx.light(p, { h: 0.08, c: c.map(v => v * 1.6), d: 0.3, f: 24 });
          fx.punch(0.08);
          sfx.play('bolt', { gain: 0.3, rate: 0.9 + i * 0.13 });
          d.applyAxisAngle(p, rnd(-1.1, 1.1));
          R.go(p, d, rnd(0.15, 0.21));
        });
    },
  },
  // 7 都市：電網過載，一座城接一座城爆開
  {
    tip: '電網過載，城市一座接一座爆炸',
    go(R, n) {
      const T = R.towns(n, 0.8, 12);
      while (T.length < 8) T.push([R.near(n, 0.08, 0.5), 0]);
      T.forEach(([c], i) =>
        R.at(i * 0.15, () => {
          const w = toWorld(c);
          R.spray(w, K.SPARK, 14, [0.2, 1.1], 0.6, [0.25, 0.7], [0.003, 0.007], [1.5, 2.3, 3.6]);
          burst(w, { sparks: 8, fire: 4, smoke: 2, debris: 2, s: 0.55, v: 0.6 });
          fx.light(c, { h: 0.07, c: i % 2 ? [5, 2.4, 0.8] : [2.4, 3.2, 5], d: 0.3, f: 26 });
          fx.wave(c, { d: 0.5, max: 0.12, w: 0.008, c: [0.5, 0.8, 1.3] });
          R.dig(c, { r: 0.026, depth: 0.45, jag: 0.7, dark: 2.3 }, 0.1);
          fx.punch(0.07);
          sfx.play('missile', { gain: 0.24, rate: rnd(1, 1.5) });
        }),
      );
    },
  },
];
const react = {
  p: null,
  sum: 0, // 累積的完整度損失
  cd: 0,
  own: false, // 正在結算反應自己的傷害
  q: [],
  count: 0,
  reset(p) {
    this.p = p;
    this.sum = 0;
    this.cd = 0;
    this.q.length = 0;
  },
  feel(lost) {
    if (!this.own) this.sum += lost;
  },
  at(t, f) {
    this.q.push({ t, f });
  },
  // 反應造成的坑：不算「剛被打中的地方」，免得撤離船與下一次反應跟著跑
  dig(n, o, base) {
    scars.blast(n, { heat: 1, ...o, drop: true, r: o.r * (TUNE.crater as any) }, r => {
      this.own = true;
      damage(r, base);
      this.own = false;
    });
  },
  spray(w, k, n, up, side, life, size, c) {
    for (let i = Math.ceil(n * (TUNE.parts as any)); i > 0; i--) {
      const v = rvec(side).addScaledVector(w, rnd(...(up as [number, number])));
      parts.emit(
        k,
        w.x * 1.005,
        w.y * 1.005,
        w.z * 1.005,
        v.x,
        v.y,
        v.z,
        rnd(...(life as [number, number])),
        rnd(...(size as [number, number])),
        ...(c as [any, any, any]),
      );
    }
  },
  rock(w, up, side, s, land, hot = 0.8) {
    const v = rvec(side).addScaledVector(w, rnd(...(up as [number, number])));
    rocks.emit(w.clone().multiplyScalar(1.01), v, s * rnd(0.6, 1.1), hot, !!land);
  },
  // 沿地表把 p 往 d 移動 a 弧度，d 跟著轉
  go(p, d, a) {
    const x = this.x || (this.x = new V3());
    x.copy(p);
    p.multiplyScalar(Math.cos(a)).addScaledVector(d, Math.sin(a)).normalize();
    d.multiplyScalar(Math.cos(a)).addScaledVector(x, -Math.sin(a)).normalize();
  },
  near(n, a, b) {
    const p = n.clone();
    this.go(p, tangent(n).applyAxisAngle(n, rnd(0, TAU)), rnd(a, b));
    return p;
  },
  // 附近還在的城市，由近到遠
  towns(n, a, max) {
    return exodus.p === this.p
      ? exodus.city
          .filter(c => exodus.up(c))
          .map(c => [c.n, n.angleTo(c.n)])
          .filter(c => c[1] < a)
          .sort((x, y) => x[1] - y[1])
          .slice(0, max)
      : [];
  },
  fire(n) {
    const R = REACT[this.p.type],
      b = 1 << this.p.type;
    this.count++;
    R.go(this, n.clone());
    if (!(store.s.react & b)) {
      store.s.react |= b;
      hud.tip(R.tip);
    }
  },
  update(dt) {
    const p = univ.focus;
    if (p !== this.p || !p || game.mode !== 'play') {
      if (this.p !== p || this.q.length || this.sum) this.reset(p);
      return;
    }
    this.cd -= dt;
    // 先取出到期的再執行：反應可能把星球打爆或再排新的進來
    const due = this.q.filter(o => (o.t -= dt) <= 0);
    if (due.length) {
      this.q = this.q.filter(o => o.t > 0);
      for (const o of due) if (game.mode === 'play') o.f();
    }
    if (this.sum >= 8 && this.cd <= 0 && game.mode === 'play') {
      this.sum = 0;
      this.cd = 3.5;
      this.fire(scars.last);
    }
  },
};
