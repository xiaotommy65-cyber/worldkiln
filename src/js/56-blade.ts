/* ───────────── 光刃：機甲衝到星球面前揮刀，再彈回原位 ─────────────
   連按最多接成三刀：右下、左下、橫斬。第三刀最長，會砍穿地核。
   刀痕是彎的：沿著 n→E1 掃過去，同時往 E2 鼓出一點，看起來才像揮出來的。 */
const crescent = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1, 56, 6).translate(0.5, 0.5, 0),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      W: { value: new V3() },
      E1: { value: new V3() },
      E2: { value: new V3() },
      uH: { value: 0.6 },
      uHead: { value: 0 },
      uA: { value: 0 },
      uTime: U.uTime,
    },
    vertexShader: `uniform vec3 W,E1,E2;uniform float uH;varying vec2 q;void main(){q=position.xy;float f=mix(-uH,uH,q.x),t=pow(max(sin(q.x*3.14159),0.),.7);vec3 p=normalize(W*cos(f)+E1*sin(f)+E2*.7*(1.-cos(f)))*(1.012+q.y*t*.17)-E2*q.y*t*.30*(uH+.35);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `precision highp float;varying vec2 q;uniform float uHead,uA,uTime;${NOISE}void main(){float b=uHead-q.x,a=step(0.,b)*exp(-max(b,0.)*2.6),n=vn(vec3(q.x*9.-uTime*3.,q.y*26.,uTime*2.)),e=exp(-q.y*9.);
  vec3 c=vec3(1.7,2.7,2.5)*e+vec3(.25,1.9,1.6)*pow(1.-q.y,1.6)*(.15+.6*n)+vec3(2.,2.6,2.4)*exp(-abs(b)*42.)*(1.-q.y);gl_FragColor=vec4(c*a*uA*.62,1.);}`,
  }),
);
crescent.frustumCulled = false;
crescent.renderOrder = 6;
crescent.visible = false;
scene.add(crescent);
/* 刀光：刀身這一瞬間掃過的面。位置記成「相對鏡頭」，飛行時才不會被甩在後面；兩幀之間用刀的方向補五格，快刀也是圓弧而不是折線 */
const swoosh = new (class {
  declare n: number;
  declare P: Float32Array;
  declare A: Float32Array;
  declare L: any[];
  declare m: Mesh3;
  declare b: V3;
  declare d: V3;
  constructor(n = 72) {
    const g = new THREE.BufferGeometry(),
      I = [],
      S = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      S[i * 2 + 1] = 1;
      if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    }
    this.n = n;
    this.P = new Float32Array(n * 6);
    this.A = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.A, 1));
    g.setAttribute('aS', new THREE.BufferAttribute(S, 1));
    g.setIndex(I);
    this.L = [];
    this.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uK: { value: 1 } },
        vertexShader: `attribute float aA,aS;varying float a,s;void main(){a=aA;s=aS;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
        fragmentShader: `varying float a,s;uniform float uK;void main(){float k=max(a,0.),e=smoothstep(.86,1.,s)*(1.-smoothstep(.985,1.,s)*.4);gl_FragColor=vec4((vec3(.10,.95,.82)*s*s*.55*k+vec3(1.3,2.3,2.1)*e*k)*k*uK,1.);}`,
      }),
    );
    this.m.frustumCulled = false;
    this.m.renderOrder = 6.5;
    this.m.visible = false;
    this.b = new V3();
    this.d = new V3();
    scene.add(this.m);
  }
  update(rd) {
    const L = this.L,
      c = moves.cur,
      T = 0.15;
    for (const o of L) o.t += rd;
    while (L.length && L[0].t > T) L.shift();
    if (
      rd > 0 &&
      c?.id === 'cut' &&
      moves.t > c.i * 0.9 &&
      moves.t < c.i + c.w + 0.1 &&
      ship.m >= 1 &&
      cockpit.k < 0.5
    ) {
      const b = ship.on(19, 0, -0.035, 0).sub(camera.position),
        d = ship.on(19, 0, -0.258, 0).sub(camera.position).sub(b),
        q = L[L.length - 1];
      if (q && moves.t > rd)
        for (let i = 1; i < 6; i++) {
          const u = i / 6;
          L.push({
            b: q.b.clone().lerp(b, u),
            d: q.d
              .clone()
              .lerp(d, u)
              .setLength(lerp(q.d.length(), d.length(), u)),
            t: rd * (1 - u),
          });
        }
      L.push({ b, d, t: 0 });
      while (L.length > this.n) L.shift();
    }
    this.m.visible = L.length > 2;
    if (!this.m.visible) return;
    L.forEach((o, i) => {
      o.b.toArray(this.P, i * 6);
      this.d
        .copy(o.b)
        .add(o.d)
        .toArray(this.P, i * 6 + 3);
      this.A[i * 2] = this.A[i * 2 + 1] = (1 - o.t / T) * Math.min(1, i / 4);
    });
    const g = this.m.geometry;
    g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = true;
    g.setDrawRange(0, (L.length - 1) * 6);
  }
})();
HIT.slash = {
  fx: { sparks: 120, fire: 22, smoke: 14, debris: 34, land: 10, v: 1.6, s: 1.1, glow: 0.28, col: [1.2, 2.5, 2.2] },
  waves: [{ d: 1.3, max: 0.95, w: 0.028, c: [0.6, 2.2, 1.9] }],
  light: { h: 0.25, c: [1.6, 4.5, 4], d: 0.5, f: 7 },
  punch: [0.75, 0.07, 0.035, [0.6, 1, 0.95]],
};
const blade = {
  act: null,
  k: 0,
  rush: 0,
  cut: 0,
  n: new V3(0, 0, 1),
  _w: new V3(),
  _m: new THREE.Matrix4(),
  _q: new THREE.Quaternion(),
  STEP: [
    { a: -0.62, h: 0.62, base: 2.1, r: 0.026 },
    { a: PI + 0.62, h: 0.62, base: 2.1, r: 0.026 },
    { a: -0.05, h: 0.98, base: 2.8, r: 0.034 },
  ],
  STOP: [0.045, 0.055, 0.11], // 命中時停頓多久：第三刀最重
  ready() {
    return (
      ship.mech &&
      ship.m >= 1 &&
      game.mode === 'play' &&
      (rig.mode === 'orbit' || (rig.mode === 'flight' && univ.focus && camera.position.length() < 2.2)) &&
      !ship.stun &&
      game.time > 0
    );
  },
  go() {
    if (this.act) {
      if (this.act.c < 2 || this.act.foe) this.act.more = true;
      return true;
    }
    const f = foes.find(...(aimAt() as [number, number]), 1.6);
    if (
      f &&
      ship.mech &&
      ship.m >= 1 &&
      game.mode === 'play' &&
      !ship.stun &&
      game.time > 0 &&
      (rig.mode === 'orbit' || rig.mode === 'flight')
    ) {
      input.down = false;
      this.hunt(f, 0);
      this.begin('chase');
      return true;
    }
    if (!this.ready()) return false;
    const [x, y] = aimAt(),
      h = hitAt(x, y) || camera.position.clone().normalize();
    input.down = false;
    this.n = toLocal(h);
    this.stroke(0);
    this.begin('step');
    return true;
  },
  // 被打斷後馬上又出刀時，舊的那一輪要自己停掉
  run: 0,
  begin(f) {
    const n = ++this.run;
    entities.push(dt => (n === this.run && this.act ? this[f](dt) : false));
  },
  // 預備多久。剛噴射完就揮刀：帶著衝勁，更快出手
  lead(c) {
    return c ? 0.16 : flight.slip > 0 ? 0.18 : 0.26;
  },
  stroke(c) {
    const S = this.STEP[c],
      w = toWorld(this.n),
      [cr, cu] = camAxes(),
      e = cr.multiplyScalar(Math.cos(S.a)).addScaledVector(cu, Math.sin(S.a));
    e.addScaledVector(w, -e.dot(w)).normalize();
    const E1 = toLocal(e);
    this.act = {
      c,
      S,
      t: 0,
      E1,
      E2: new V3().crossVectors(this.n, E1).normalize(),
      f: -S.h,
      R: { area: 0, deep: 0, kill: 0 },
      in: this.lead(c),
      sw: c === 2 ? 0.17 : 0.12,
      more: false,
      hit: false,
    };
    store.shot('blade');
    moves.play('cut', { c, i: this.act.in, w: this.act.sw });
    if (!c) whoosh();
  },
  at(f, o = new V3()) {
    const A = this.act;
    return o
      .copy(this.n)
      .multiplyScalar(Math.cos(f))
      .addScaledVector(A.E1, Math.sin(f))
      .addScaledVector(A.E2, 0.7 * (1 - Math.cos(f)))
      .normalize();
  },
  /* 斬敵：衝到敵人面前揮刀，連按就接著砍下一架；衝刺期間打不到你 */
  T: new V3(),
  hunt(f, c) {
    const S = this.STEP[c];
    this.act = { foe: f, c, S, t: 0, in: this.lead(c), sw: 0.13, more: false, hit: false };
    this.far = true;
    this.T.copy(f.w);
    store.shot('blade');
    flight.inv = Math.max(flight.inv, 0.6);
    moves.play('cut', { c, i: this.act.in, w: 0.13 });
    if (!c) whoosh();
  },
  chase(dt) {
    const A = this.act;
    if (!A) return false;
    if (game.mode !== 'play' || rig.mode === 'warp' || ship.stun > 0) return this.end();
    A.t += dt;
    const x = A.t - A.in;
    if (foes.live(A.foe)) this.T.copy(A.foe.w);
    flight.inv = Math.max(flight.inv, 0.12);
    this.k = A.c ? 1 : Math.max(this.k, Math.pow(clamp(A.t / A.in, 0, 1), 2));
    this.rush = x < -0.08 ? 1 : 0;
    this.cut = x < A.sw + 0.2 ? 1 : 0;
    if (x < 0) return;
    if (!A.hit) {
      A.hit = true;
      const m = foes.cut,
        a = foes.a;
      m.position.copy(this.T).addScaledVector(this._w.subVectors(camera.position, this.T).normalize(), 0.08 * a);
      m.quaternion.copy(camera.quaternion);
      m.rotateZ(A.S.a + (A.c === 1 ? 0 : PI));
      m.scale.setScalar(0.34 * a);
      m.visible = true;
      foes.cutT = 0;
      sfx.play('blade', { gain: 1, rate: [1, 1.12, 0.84][A.c], prio: true });
      buzz(A.c === 2 ? [10, 20, 45] : 18);
      fx.punch([0.36, 0.42, 0.7][A.c], this.STOP[A.c], 0.03, [0.6, 1, 0.95]);
      foes.boom(this.T, 0.3 * a, A.c === 2 ? 300 : 180, 0, true);
      foes.sparks(this.T, 40, [1.6, 3.4, 3.1]);
    }
    if (A.more && x > A.sw + 0.03) {
      const n =
        foes.live(A.foe) && A.foe.st !== 'gone'
          ? A.foe
          : foes.targets().sort((a, b) => a.w.distanceTo(this.T) - b.w.distanceTo(this.T))[0];
      if (n) {
        this.hunt(n, (A.c + 1) % 3);
        return;
      }
    }
    if (x > A.sw + 0.24) return this.end();
  },
  /* 長槍突刺：整台機甲跟在槍後面衝進目標。敵人會被整個穿過去；星球則是一槍刺進地殼。n 是空的就往前衝一段 */
  lunge(n, k, e = 1) {
    const f = n?.foe;
    this.act = {
      lance: k,
      e,
      foe: f,
      c: 0,
      S: { a: 0, h: 0 },
      t: 0,
      in: 0.17,
      sw: 0.14,
      more: false,
      hit: false,
      set: new Set(),
    };
    if (n && !f && (rig.mode === 'orbit' || camera.position.length() < 2.2)) {
      this.n = n;
      this.act.E1 = new V3(0, 1, 0).cross(n).normalize();
      this.act.E2 = new V3().crossVectors(n, this.act.E1).normalize();
    } else {
      this.act.air = !f;
      this.far = true;
      if (f) this.T.copy(f.w);
      else {
        const r = ray(input.x, input.y);
        this.T.copy(r.o).addScaledVector(r.d, 2.6 * foes.a);
      }
    }
    this.p0 = ship.g.position.clone();
    flight.inv = Math.max(flight.inv, 0.55);
    moves.play('lunge', { i: this.act.in, w: this.act.sw });
    whoosh();
    this.begin('thrust');
  },
  thrust(dt) {
    const A = this.act,
      k = A.lance;
    if (game.mode !== 'play' || !['orbit', 'flight'].includes(rig.mode) || ship.stun > 0) return this.end();
    A.t += dt;
    const x = A.t - A.in;
    if (A.foe && x < 0 && foes.live(A.foe)) this.T.copy(A.foe.w);
    flight.inv = Math.max(flight.inv, 0.1);
    this.k = Math.pow(clamp(A.t / A.in, 0, 1), 1.8);
    this.rush = x < A.sw ? 1 : 0;
    // 路上碰到的全部掃到
    foes.sweep(this.p0, ship.g.position, 0.3 * foes.a, (200 + 120 * k) * (1 + 0.3 * Math.max(0, A.e - 1)), A.set, true);
    this.p0.copy(ship.g.position);
    if (x < 0) return;
    if (!A.hit) {
      A.hit = true;
      sfx.play('rod', { gain: 1, rate: 0.9, prio: true });
      buzz([10, 20, 45]);
      if (this.far) {
        fx.punch(0.75, A.foe ? 0.1 : 0, 0.05);
        foes.boom(this.T, 0.42 * foes.a, 240 + 220 * k, A.foe ? 0.7 : 0, true);
        foes.sparks(this.T, A.foe ? 60 : 0, [3.4, 2, 0.9]);
      } else {
        impact(this.n, lanceHit(0.35 + 0.65 * k, A.e));
        if (A.e > 2.999 && game.mode === 'play') lance.rend(this.n);
        if (game.mode !== 'play') return this.end();
        const b = surf.bore(this.n, 0.022);
        b.h = 1;
        b.r = Math.max(b.r, 0.022 * (TUNE.crater as any));
        b.d = Math.max(b.d, 0.4 + 0.5 * k);
        jet(this.n, 0.9, 0.7 * nearK(toWorld(this.n)));
      }
    }
    if (x > A.sw + 0.2) return this.end();
  },
  // 噴射或開火打斷：馬上收刀，機體快速回到鏡頭旁
  break() {
    this.end();
    this.fast = true;
    moves.stop('cut');
  },
  end() {
    this.act = null;
    this.cut = 0;
    crescent.visible = false;
    return false;
  },
  step(dt) {
    const A = this.act,
      S = A.S,
      u = crescent.material.uniforms;
    if (game.mode !== 'play' || (rig.mode !== 'orbit' && rig.mode !== 'flight')) return this.end();
    A.t += dt;
    const x = A.t - A.in;
    if (!A.c) this.k = Math.max(this.k, Math.pow(clamp(A.t / A.in, 0, 1), 2.2));
    else this.k = 1;
    this.rush = !A.c && x < -0.08 ? 1 : 0;
    this.cut = x < A.sw + 0.2 ? 1 : 0;
    if (x < 0) return;
    if (!crescent.visible || A.f === -S.h) {
      crescent.visible = true;
      sfx.play('blade', { gain: 1, rate: [1, 1.12, 0.84][A.c], prio: true });
      buzz(A.c === 2 ? [10, 20, 45] : 18);
    }
    u.W.value.copy(toWorld(this.n));
    u.E1.value.copy(toWorld(A.E1));
    u.E2.value.copy(toWorld(A.E2));
    u.uH.value = S.h;
    const y = clamp(x / A.sw, 0, 1),
      to = lerp(-S.h, S.h, y);
    u.uHead.value = y + Math.max(0, x - A.sw) * 0.8;
    u.uA.value = 1 - sstep(A.sw, A.sw + 0.34, x);
    if (A.f < S.h) {
      while (A.f <= to) {
        const p = 1 - 0.75 * Math.pow(Math.abs(A.f) / S.h, 3),
          q = scars.stamp(this.at(A.f), {
            r: S.r * p * (TUNE.crater as any),
            depth: 0.95,
            heat: 1,
            jag: 0.42,
            dark: 2.3,
          });
        A.R.area += q.area;
        A.R.deep += q.deep;
        A.R.kill += q.kill;
        if (Math.random() < 0.3) jetPuff(toWorld(this.at(A.f)), 0.7);
        A.f += 0.0165;
      }
      const w = toWorld(this.at(to));
      parts.emit(K.GLOW, w.x * 1.03, w.y * 1.03, w.z * 1.03, 0, 0, 0, 0.05, 0.1, 0.7, 1.5, 1.3);
      fx.shake = Math.max(fx.shake, 0.3);
    }
    if (y >= 1 && !A.hit) {
      A.hit = true;
      A.f = S.h;
      const h = HIT.slash,
        n = this.n;
      store.s.blade++;
      h.waves.forEach(o => fx.wave(n, o));
      fx.light(n, h.light);
      burst(toWorld(n), { ...h.fx, axis: toWorld(A.E1) });
      fx.punch([0.6, 0.7, 1.05][A.c], this.STOP[A.c], ...h.punch.slice(2));
      sfx.play('asteroid', { gain: 0.55, rate: 1.35 });
      const ice = surf.iced(n) ? 1.7 : 1;
      damage(A.R, S.base * ice);
      if (game.mode !== 'play') return this.end();
      if (A.c === 2) {
        const b = surf.bore(n, 0.03);
        b.r = Math.max(b.r, 0.03 * (TUNE.crater as any));
        b.d = 1;
        b.h = 1;
        pierce(n);
        if (game.mode !== 'play') return this.end();
      }
    }
    if (A.hit && A.more && x > A.sw + 0.06) {
      this.stroke(A.c + 1);
      return;
    }
    if (x > A.sw + 0.36) return this.end();
  },
  // 把艦體從鏡頭旁的位置拉到星球面前；k 是拉過去的程度
  place(o, s) {
    if (this.act && !this.act.foe) this.far = false;
    if (this.far) {
      if (!this.act) {
        this.rush = 0;
        this.k = Math.max(0, this.k - this.dt / (this.fast ? 0.18 : 0.38));
        if (!this.k) this.far = this.fast = false;
      }
      if (this.k <= 0) return;
      const k = this.act ? this.k : this.k * this.k * (3 - 2 * this.k),
        a = foes.a,
        w = this._w.subVectors(camera.position, this.T).normalize(),
        y = new V3(0, 1, 0).applyQuaternion(camera.quaternion),
        x = y.clone().cross(w).normalize();
      this._q.setFromRotationMatrix(this._m.makeBasis(x, y.crossVectors(w, x), w));
      o.g.quaternion.slerp(this._q, k);
      o.g.position.lerp(
        w
          .multiplyScalar(
            // 突刺時從目標前面一路穿到後面
            (this.dz = this.act?.lance
              ? lerp(0.36, -0.22, sstep(-0.05, 0.13, this.act.t - this.act.in))
              : this.act
                ? 0.17
                : this.dz) * a,
          )
          .add(this.T)
          .addScaledVector(x, 0.05 * a),
        k,
      );
      return;
    }
    if (!this.act) {
      this.rush = this.k > 0.12 ? 0.75 : 0;
      this.k = Math.max(0, this.k - this.dt / (this.fast ? 0.2 : 0.44));
      if (!this.k) this.fast = false;
    }
    if (this.k <= 0) return;
    const A = this.act,
      x = A ? A.t - A.in : 0,
      alt = Math.max(0.05, camera.position.length() - 1),
      k = A ? this.k : this.k * this.k * (3 - 2 * this.k),
      f = A ? (x < 0 ? -A.S.h : lerp(-A.S.h, A.S.h, sstep(0, A.sw + 0.12, x))) * 0.55 : this.f0 || 0;
    if (A) this.f0 = f;
    const p = A ? this.at(f, this._w) : this._w.copy(this.n),
      w = toWorld(p),
      R = 1 + Math.min(0.27, alt * 0.34),
      z = w.clone(),
      cu = new V3(0, 1, 0).applyQuaternion(camera.quaternion),
      X = cu.cross(z).normalize(),
      Y = new V3().crossVectors(z, X);
    this._q.setFromRotationMatrix(this._m.makeBasis(X, Y, z));
    o.g.quaternion.slerp(this._q, k);
    o.g.position.lerp(w.multiplyScalar(R).addScaledVector(Y, -0.02), k);
    const l = o.g.position.length();
    if (l < R * 0.96) o.g.position.setLength(R * 0.96);
    o.g.scale.setScalar(lerp(s, Math.min(1.25, alt * 0.62), k));
    if (this.rush && this.dt > 0)
      // 突進時沿著路徑留下細線：速度方向就是移動方向，畫出來才是線而不是圓點
      for (let i = 0; i < 5; i++) {
        const z = o.g.scale.x,
          g = this._p.copy(rvec(0.07 * z)).add(o.g.position),
          v = this._v
            .copy(o.g.position)
            .sub(this.p1)
            .multiplyScalar(0.22 / this.dt);
        if (v.lengthSq() > 9) break;
        g.addScaledVector(v, -Math.random() * this.dt * 4);
        parts.emit(K.MOTE, g.x, g.y, g.z, v.x, v.y, v.z, rnd(0.1, 0.26), rnd(0.002, 0.005) * z, 0.7, 1.9, 1.8);
      }
    this.p1.copy(o.g.position);
  },
  dt: 0,
  dz: 0.17,
  p0: new V3(),
  p1: new V3(),
  _p: new V3(),
  _v: new V3(),
};
