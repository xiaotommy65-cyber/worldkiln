/* ───────────── 13 蓄力長槍 ─────────────
   按住：側身蓄力；放開：擲出，貫穿敵人後插進星球，一秒後從內部引爆，再飛回手上。
   輕點：短刺。蓄力中噴射（機甲）：連人帶槍突刺，動作在 56-blade.js 的 thrust。
   擲出去的槍不在手上，要等它飛回來才能再用。 */
const LANCE = {
  L: 0.47, // 槍長（艦體座標）
  tap: 0.2, // 比這短就是輕點
  full: 1.05, // 蓄滿要多久
  stick: 1, // 插進星球多久後引爆
  // 蓄力時加在架勢上的姿勢：側身、槍舉到耳邊往後拉、左手指著目標
  wind: {
    tw: -0.34,
    wy: -0.18,
    ry: -0.2,
    rx: 0.16,
    tp: 0.14,
    tr: 0.12,
    hy: 0.4,
    lx: 1.4,
    lz: 0.95,
    le: -0.35,
    gx: 0.012,
    gy: 0.086,
    gz: 0.045,
    gp: 0.42, // 槍尖上揚，從背後也看得到
    gb: 0.3,
    ax: 0.7,
    ak: -0.95,
    bx: -0.45,
    bk: -0.1,
    bf: 0.3,
    py: -0.02,
  },
};
{
  const out = {
    gz: -0.1,
    gy: 0.01,
    tw: 0.62,
    wy: 0.3,
    ry: 0.22,
    rx: -0.46,
    wx: -0.18,
    hy: -0.4,
    lx: -0.7,
    lz: 0.95,
    le: 0.25,
    ax: 1.0,
    ak: -0.9,
    bx: -0.6,
    bk: -0.12,
    bf: 0.9,
  };
  LANCE.hurl = {
    T: 0.8,
    k: 3.6,
    hot: 0.2,
    free: { L: 1, R: 0 },
    keys: [
      [0, 0],
      [0.02, { gz: 0.09 }, 1, 1],
      [0.09, out, 1.12, 1],
      [0.27, out, 0.96],
      [0.52, out, -0.1],
      [0.79, 0],
    ],
  };
  LANCE.jab = {
    T: 0.36,
    k: 3.6,
    hot: 0.09,
    free: { L: 0, R: 0 },
    keys: [
      [0, { gz: 0.03 }],
      [0.05, { gz: -0.105, tw: 0.3, wy: 0.16, rx: -0.26, bx: -0.5, ax: 0.7, ak: -0.8 }, 1.08, 1],
      [0.13, { gz: -0.09, tw: 0.26, wy: 0.14, rx: -0.22, bx: -0.46, ax: 0.65, ak: -0.76 }],
      [0.25, { gz: 0.012 }],
      [0.35, 0],
    ],
  };
}
moves.LIST.lunge = ({ i, w }) => {
  // 整個人拉成一直線，槍在最前面
  const P = {
    ...THRUST.fwd,
    rx: -1.24,
    hx: 1.05,
    wx: -0.1,
    tp: -0.1,
    tw: 0.35,
    lx: -1.1,
    lz: 0.35,
    ax: -0.05,
    ak: -0.3,
    bx: -0.35,
    bk: -0.12,
    gz: -0.105,
    gp: 0,
    gy: 0.02,
  };
  return {
    T: i + w + 0.55,
    k: 3.6,
    hot: i + w,
    free: { L: 1, R: 0 },
    keys: [
      [0, 0],
      [0.05, { gz: 0.1, rx: 0.12, ax: 1.1, ak: -1.6, bx: 0.6, bk: -1.4 }, 1, 1],
      [i * 0.7, P, 1.05, 1],
      [i + w, P, 1],
      [i + w + 0.2, { rx: 0.3, tp: 0.2, lz: 1.1, rz_: 0.9, ax: 0.7, ak: -0.9, bx: 0.4, bk: -0.9 }, 0.9],
      [i + w + 0.54, 0],
    ],
  };
};
HIT.lance = {
  st: { r: 0.16, depth: 1, jag: 0.62, dark: 2.1, rays: 15, rayLen: 1.3 },
  base: 5.6,
  fx: { sparks: 210, fire: 42, smoke: 30, debris: 70, land: 18, v: 1.9, s: 1.5, glow: 0.3, col: [2.8, 1.5, 0.6] },
  waves: [
    { d: 1.5, max: 1.25, w: 0.032, c: [2.2, 1.2, 0.5] },
    { d: 2.2, max: 1.9, w: 0.05, c: [0.7, 0.4, 0.25], delay: 0.14 },
  ],
  light: { h: 0.22, c: [8, 4, 1.5], d: 0.7, f: 6 },
  punch: [1.05, 0.1, 0.14],
};
HIT.stab = {
  st: { r: 0.034, depth: 0.95, jag: 0.45, dark: 2.1 },
  base: 0.85,
  fx: { sparks: 46, fire: 6, smoke: 5, debris: 10, land: 3, v: 1.1, s: 0.6, glow: 0.2, col: [2.4, 1.7, 1] },
  waves: [{ d: 0.7, max: 0.26, w: 0.014, c: [1.8, 1.3, 0.8] }],
  light: { h: 0.12, c: [6, 4, 2], d: 0.25, f: 14 },
  punch: [0.3, 0.03, 0],
};
// 照蓄力程度縮放一筆命中
const lanceHit = k => {
  const h = HIT.lance,
    s = lerp(0.62, 1, k);
  return {
    ...h,
    st: { ...h.st, r: h.st.r * s },
    base: h.base * lerp(0.4, 1, k),
    fx: {
      ...h.fx,
      s: h.fx.s * s,
      sparks: h.fx.sparks * s,
      fire: h.fx.fire * s,
      debris: h.fx.debris * s,
      glow: h.fx.glow * s,
    },
    punch: [h.punch[0] * s, h.punch[1] * s, h.punch[2] * k],
  };
};
/* 飛在外面的那支槍：和機甲手上的同一個造型（雙叉前後相接、背翼當倒鉤），槍尖朝 -Z */
const lances = new Pool(() => {
  const P = [],
    v = new V3(),
    add = (g, f) => {
      g = g.toNonIndexed();
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        f(v.fromBufferAttribute(a, i));
        P.push(v.x, v.y, v.z);
      }
    },
    rod = (z0, z1, r0, r1, n = 8, sq = 1) =>
      add(new THREE.CylinderGeometry(r1, r0, 1, n), p => p.set(p.x, p.z * sq, lerp(z0, z1, p.y + 0.5)));
  rod(0.2, -0.13, 0.0075, 0.0095, 6);
  rod(0.225, 0.2, 0.0015, 0.0075, 6);
  rod(-0.13, -0.245, 0.0125, 0.0004, 4, 0.55);
  rod(-0.115, -0.13, 0.0095, 0.0125, 4, 0.55);
  add(new THREE.TorusGeometry(0.02, 0.0042, 5, 20), p => (p.z -= 0.035));
  for (const s of [-1, 1])
    add(new THREE.BoxGeometry(1, 1, 1), p => {
      const t = p.x + 0.5; // 倒鉤：往外、往後收尖
      p.set(s * (0.006 + t * 0.03), p.y * 0.004 * (1 - t), -0.15 + t * 0.075 + p.z * 0.03 * (1 - t * 0.85));
    });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, metal([0.62, 0.62, 0.58], [1.1, 0.62, 0.26]));
  m.material.side = THREE.DoubleSide;
  m.frustumCulled = false;
  scene.add(m);
  return m;
});

const lance = {
  on: false, // 正在蓄力
  t: 0,
  k: 0, // 蓄力 0–1
  w: 0, // 側身的程度（平滑過的）
  out: null, // 飛在外面的那一支
  mesh: null,
  cd: 0,
  snd: null,
  F: new V3(0, 0, -1),
  get busy() {
    return this.on || !!this.out || this.cd > 0 || !!blade.act;
  },
  begin() {
    if (this.busy) return false;
    this.on = true;
    this.t = this.k = 0;
    this.rung = false;
    return true;
  },
  // 現在瞄準的東西，格式和其他武器的 n 一樣；沒對準任何東西時是 null
  aim() {
    const f = foes.find(input.x, input.y),
      h = f ? f.w : hitAt(input.x, input.y);
    if (!h) return null;
    const n = toLocal(h);
    if (f) n.foe = f;
    return n;
  },
  cancel() {
    this.on = false;
    this.k = 0;
    this.snd?.stop(0.15);
    this.snd = null;
  },
  home() {
    if (this.mesh) lances.put(this.mesh);
    this.mesh = this.out = null;
  },
  update(dt, rd) {
    this.cd = Math.max(0, this.cd - dt);
    if (this.out && !entities.includes(this.out)) this.home();
    this.w += ((this.on ? sstep(0.06, 0.3, this.t) : 0) - this.w) * (1 - Math.exp(-rd * (this.on ? 16 : 26)));
    if (!this.on) return;
    if (
      WEAPONS[game.weapon].id !== 'lance' ||
      game.mode !== 'play' ||
      ship.stun > 0 ||
      blade.act ||
      !['orbit', 'flight'].includes(rig.mode)
    )
      return this.cancel();
    this.t += dt;
    this.k = sstep(LANCE.tap, LANCE.full, this.t);
    if (dt > 0 && this.t > LANCE.tap) {
      this.snd ||= sfx.play('laser', { loop: true, gain: 0.26, rate: 0.5 });
      this.snd?.set?.(0.5 + this.k * 0.75);
      this.charge(dt);
    }
    if (input.down) return;
    const n = this.aim(),
      k = this.k,
      tap = this.t < LANCE.tap;
    this.cancel();
    if (tap) this.jab(n);
    else this.hurl(n, k);
  },
  // 能量往槍尖聚攏；蓄滿時「鏘」一聲
  charge(dt) {
    const A = ship.bow(),
      z = ship.g.scale.x,
      k = this.k;
    for (let i = dt * (26 + 60 * k); i > 0; i--)
      if (Math.random() < i) {
        const d = rvec(rnd(0.05, 0.11) * z);
        parts.emit(
          K.MOTE,
          A.x + d.x,
          A.y + d.y,
          A.z + d.z,
          -d.x * 4,
          -d.y * 4,
          -d.z * 4,
          0.24,
          rnd(0.004, 0.009) * z,
          2.4,
          1.3,
          0.45,
        );
      }
    parts.emit(K.GLOW, A.x, A.y, A.z, 0, 0, 0, 0.05, (0.018 + 0.03 * k) * z, 2.4, 1.3, 0.45);
    fx.shake = Math.max(fx.shake, 0.05 * k);
    if (k >= 1 && !this.rung) {
      this.rung = true;
      foes.sparks(A, 16, [3.4, 2, 0.8]);
      sfx.play('rack', { gain: 0.6, rate: 1.5 });
      fx.punch(0.18, 0, 0);
      buzz([10, 30, 22]);
    }
  },
  // 短刺：一道短促的穿刺，直接命中瞄準的地方
  jab(n) {
    this.cd = 0.26;
    store.shot('lance');
    if (ship.m >= 1) moves.play('fire', LANCE.jab);
    ship.ch = Math.max(ship.ch, 0.5);
    sfx.play('bolt', { gain: 0.5, rate: 0.7 });
    if (!n) return;
    let t = 0;
    entities.push(dt => {
      if (game.mode !== 'play') return false;
      if ((t += dt) < 0.06) return;
      const A = ship.bow(),
        w = spot(n);
      for (let i = 0; i < 26; i++) {
        _s.lerpVectors(A, w, i / 26);
        parts.emit(
          K.MOTE,
          _s.x,
          _s.y,
          _s.z,
          0,
          0,
          0,
          rnd(0.06, 0.16),
          rnd(0.005, 0.009) * lerp(ship.rs, 1, (i / 26) * (n.foe ? foes.a : 1)),
          2.6,
          1.8,
          1,
        );
      }
      if (n.foe) {
        foes.boom(w, 0.16 * foes.a, 120, 0.22, true);
        foes.sparks(w, 18);
        fx.punch(0.22, 0.03, 0);
      } else impact(n, HIT.stab);
      return false;
    });
  },
  // 擲出
  hurl(n, k) {
    store.shot('lance');
    if (ship.m >= 1) moves.play('fire', LANCE.hurl);
    ship.kick(1);
    whoosh();
    fx.punch(0.24 + 0.2 * k, 0, 0.04);
    const g = (this.mesh = lances.get()),
      F = n?.foe,
      A = ship.bow(),
      a0 = ship.g.scale.x,
      dir = new V3(),
      P = A.clone(),
      L = A.clone(),
      W = new V3(),
      set = new Set(),
      dmg = 140 + 150 * k,
      fw = new V3(0, 0, -1),
      ground = n && !F,
      Q = ground ? null : foes.into(A.clone()),
      q0 = Q?.clone(),
      face = d => g.quaternion.setFromUnitVectors(fw, dir.copy(d).normalize());
    let st = 'go',
      t = 0,
      s = 0,
      b = null,
      hit = null,
      size = a0;
    const D = 0.3,
      aim = n ? null : ray(input.x, input.y).d.clone().applyQuaternion(foes.q.clone().invert()),
      d = Q && (F ? foes.into(spot(n)).sub(Q).normalize() : aim);
    const land = w => {
      hit = toLocal(w).normalize();
      st = 'in';
      t = 0;
      size = nearK(w);
      impact(hit, HIT.stab);
      sfx.play('rod', { gain: 0.9, prio: true });
      b = surf.bore(hit, 0.012);
    };
    const fn = dt => {
      if (game.mode !== 'play' || rig.mode === 'warp') {
        this.home();
        return false;
      }
      t += dt;
      if (st === 'go') {
        L.copy(P);
        if (ground) {
          const x = Math.min(1, t / D),
            w = toWorld(n);
          bez(P, A, arc(A, w), w, x * x * (0.5 + 0.5 * x));
          g.scale.setScalar(lerp(a0, nearK(w), x));
          foes.sweep(L, P, 0.2 * foes.a, dmg, set, true);
          if (x >= 1) land(w);
        } else {
          // 對敵人：先追著目標，穿過去之後沿直線繼續飛，碰到地面就插進去
          s += dt * (3 + 34 * t);
          if (F && foes.live(F) && !set.has(F)) d.copy(foes.into(F.w.clone()).sub(q0)).normalize();
          foes.out(Q.copy(q0).addScaledVector(d, s), P);
          foes.sweep(L, P, 0.2 * foes.a, dmg, set, true);
          g.scale.setScalar(lerp(a0, Math.max(0.12, foes.a), Math.min(1, t * 4)));
          if (P.lengthSq() < 1 && univ.focus && !F?.D.moon) land(P);
          else if (s > (F?.D.moon ? 40 : 9) || (F?.D.moon && set.has(F))) {
            st = 'back';
            t = 0;
            W.copy(P);
            size = g.scale.x;
          }
        }
        if (P.distanceToSquared(L) > 1e-10) face(_s.subVectors(P, L));
        g.position.copy(P);
        const c = Math.min(12, Math.ceil(P.distanceTo(L) / 0.03));
        for (let i = 0; i < c; i++) {
          _s.lerpVectors(L, P, i / c);
          parts.emit(K.MOTE, _s.x, _s.y, _s.z, 0, 0, 0, rnd(0.1, 0.3), rnd(0.006, 0.01) * g.scale.x, 2.4, 1.6, 0.9);
        }
        return;
      }
      if (st === 'in') {
        // 插在地上：越鑽越深、裂縫往外噴火花，最後一瞬間往下一沉
        const x = Math.min(1, t / LANCE.stick),
          w = toWorld(hit),
          j = 0.004 * x * x * size;
        g.quaternion.setFromUnitVectors(fw, dir.copy(w).negate());
        g.scale.setScalar(size);
        g.position
          .copy(w)
          .multiplyScalar(1 + size * lerp(0.14, 0.04, x))
          .add(_s.set(rnd(-j, j), rnd(-j, j), rnd(-j, j)));
        b.h = 1;
        b.d = Math.max(b.d, lerp(0.05, 0.42, x));
        for (let i = dt * (18 + 130 * x * x); i > 0; i--) if (Math.random() < i) jetPuff(w, (0.2 + 0.4 * x) * size);
        fx.shake = Math.max(fx.shake, 0.05 + 0.12 * x * x);
        if (x < 1) return;
        // 從內部引爆
        impact(hit, lanceHit(k));
        sfx.play('erupt', { gain: 1, rate: 1.12, prio: true });
        if (game.mode !== 'play') {
          this.home();
          return false;
        }
        b.r = Math.max(b.r, 0.024 * TUNE.crater);
        b.d = Math.max(b.d, 0.5 + 0.35 * k);
        jet(hit, 1.1 + 0.7 * k, 0.8 * size);
        st = 'back';
        t = 0;
        W.copy(w).multiplyScalar(1.02);
      }
      // 飛回手上：先往外彈起，再轉著回來
      const x = Math.min(1, t / 0.46),
        e = x * x * (3 - 2 * x),
        B = ship.on(ship.m > 0.5 ? 29 : 0, 0, 0, 0),
        M = arc(W, B, hit ? 0.3 * size : 0);
      L.copy(P);
      bez(P, W, M, B, e);
      g.position.copy(P);
      g.scale.setScalar(lerp(size, ship.g.scale.x, e));
      g.quaternion.slerpQuaternions(g.quaternion, ship.g.quaternion, x * x);
      g.rotateX(dt * 26 * (1 - x));
      if (x < 1) return;
      this.home();
      rack.clack(1);
      sfx.play('rack', { gain: 0.45, rate: 1.7 });
      buzz([8, 20, 14]);
      return false;
    };
    this.out = fn;
    entities.push(fn);
  },
  // 蓄力中噴射：整台機甲跟著槍衝出去
  rush() {
    const n = this.aim(),
      k = Math.max(0.25, this.k);
    this.cancel();
    this.cd = 0.3;
    store.shot('lance');
    blade.lunge(n, k);
    return true;
  },
};
