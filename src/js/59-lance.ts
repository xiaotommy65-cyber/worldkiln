/* ───────────── 13 蓄力長槍 ─────────────
   按住：側身蓄力，分三段、共約三秒；放開：擲出，貫穿敵人後插進星球，一秒後從內部引爆，再飛回手上。
   第一段光點從四周被吸過來；第二段光流繞著槍身往前捲；第三段遠處的光也匯進槍尖，擲出去會貫穿整顆星球。
   顏色一律照「窯火升溫」：暗紅 → 橘金 → 白金，由 hotC() 依溫度算，白色只留給槍尖。
   輕點：短刺。蓄力中噴射（機甲）：連人帶槍突刺，動作在 56-blade.js 的 thrust。
   擲出去的槍不在手上，要等它飛回來才能再用。 */
interface LANCEShape {
  L: number;
  tap: number;
  full: number;
  stick: number;
  wind: any;
  brace?: any;
  hurl?: any;
  jab?: any;
}
const LANCE: LANCEShape = {
  L: 0.47, // 槍長（艦體座標）
  tap: 0.2, // 比這短就是輕點
  full: 1.05, // 第一段蓄滿要多久；之後每段一秒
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
// 第二段起加上去：腳踩得更開、胸口挺起、背後的零件張開
LANCE.brace = {
  tp: -0.06,
  lz: 0.12,
  wy: -0.08,
  tw: -0.1,
  ax: 0.18,
  ak: -0.25,
  bx: -0.2,
  bk: -0.12,
  gz: 0.014,
  py: -0.006,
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
(moves.LIST as any).lunge = ({ i, w }) => {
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
const lanceHit = (k, e = 1) => {
  const h = HIT.lance,
    x = clamp((e - 1) / 2, 0, 1), // 第二、三段再往上加
    s = lerp(0.62, 1, k) * (1 + 0.2 * x);
  return {
    ...h,
    st: { ...h.st, r: h.st.r * s, rayLen: h.st.rayLen + 0.6 * x },
    base: h.base * lerp(0.4, 1, k) * (1 + 0.6 * x),
    fx: {
      ...h.fx,
      s: h.fx.s * s,
      sparks: h.fx.sparks * s,
      fire: h.fx.fire * s * (1 - 0.5 * x),
      debris: h.fx.debris * s,
      glow: h.fx.glow * s * (1 - 0.45 * x),
      col: h.fx.col.map(c => c * (1 - 0.45 * x)), // 火花變多，每一顆就暗一點，中心才不會糊成一片白
    },
    light: { ...h.light, c: h.light.c.map(c => c * (1 - 0.35 * x)) },
    punch: [h.punch[0] * s, h.punch[1] * s, h.punch[2] * k],
  };
};
// 窯火的顏色：和著色器的 hot() 同一條曲線，t 是溫度（0.3 暗紅、0.6 橘紅、0.85 金黃、1.05 白金）
const hotC = (t, k = 1) => {
  const a = sstep(0.02, 0.4, t) * 1.3,
    b = sstep(0.3, 0.75, t) * 2.1,
    c = sstep(0.72, 1.08, t) * 3.4;
  return [(a + 1.15 * b + c) * k, (0.075 * a + 0.42 * b + 0.85 * c) * k, (0.008 * a + 0.05 * b + 0.5 * c) * k];
};
/* 飛在外面的那支槍：和手上的是同一支（52-pike.js），槍尖朝 -Z */
const lances = new Pool(() => pike.loose());

/* 蓄力的光流：幾條連續的光帶，每幀沿曲線重算位置、永遠面向鏡頭，著色器在上面推著一節一節的光往槍尖跑。
   前兩條繞著槍身（第二段），其餘從遠處彎進來（第三段） */
const strands = new (class {
  declare P: Float32Array;
  declare n: number;
  declare seg: number;
  declare u: any;
  declare m: Mesh3;
  declare a: V3;
  declare b: V3;
  declare c: V3;
  declare d: V3;
  constructor(n = 9, seg = 44) {
    const g = new THREE.BufferGeometry(),
      N = n * (seg + 1) * 2,
      Q = new Float32Array(N * 3),
      I = [];
    this.P = new Float32Array(N * 3);
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i <= seg; i++)
        for (const e of [-1, 1]) {
          Q.set([i / seg, e, j], k * 3);
          if (i < seg && e < 0) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
          k++;
        }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aQ', new THREE.BufferAttribute(Q, 3));
    g.setIndex(I);
    this.n = n;
    this.seg = seg;
    this.u = { uT: { value: 0 }, uA: { value: new THREE.Vector2() } };
    this.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: `attribute vec3 aQ;varying vec3 q;void main(){q=aQ;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float;varying vec3 q;uniform float uT;uniform vec2 uA;${RAMP}void main(){float s=q.x,far=step(1.5,q.z),e=1.-q.y*q.y,h=fract(q.z*.618),
  x=pow(s,mix(1.,2.2,far))*mix(1.6,1.3,far)-uT*mix(2.1,1.7,far)-h,f=fract(x),p=pow(f,3.)*smoothstep(1.,.9,f), // 每一節光：前緣亮、尾巴拖長
  a=mix(uA.x*smoothstep(0.,.25,s),uA.y*smoothstep(0.,.3,s),far)*smoothstep(1.,.93,s);
  gl_FragColor=vec4(hot(mix(mix(.48,.24,far),.88,s*mix(1.,s,far))+p*.12)*a*e*e*(.10+1.15*p)*mix(.62,.8,far),1.);}`,
      }),
    );
    this.m.frustumCulled = false;
    this.m.renderOrder = 6;
    this.m.visible = false;
    scene.add(this.m);
    this.a = new V3();
    this.b = new V3();
    this.c = new V3();
    this.d = new V3();
  }
  // at(j, s, out)：第 j 條在 s 處的位置；wd(j, s)：半寬
  draw(from, to, at, wd) {
    const { P, seg, a, b, c, d } = this;
    for (let j = 0; j < this.n; j++)
      for (let i = 0; i <= seg; i++) {
        const k = (j * (seg + 1) + i) * 6;
        if (j < from || j >= to) {
          P.fill(0, k, k + 6);
          continue;
        }
        const s = i / seg;
        at(j, s, a);
        at(j, Math.min(1, s + 0.02), b);
        if (i === seg) (at(j, 0.98, c), b.copy(a).multiplyScalar(2).sub(c));
        d.subVectors(b, a).cross(c.subVectors(camera.position, a)).normalize().multiplyScalar(wd(j, s));
        P[k] = a.x - d.x;
        P[k + 1] = a.y - d.y;
        P[k + 2] = a.z - d.z;
        P[k + 3] = a.x + d.x;
        P[k + 4] = a.y + d.y;
        P[k + 5] = a.z + d.z;
      }
    this.m.geometry.attributes.position.needsUpdate = true;
  }
})();

const lance = {
  on: false, // 正在蓄力
  t: 0,
  k: 0, // 蓄力 0–1
  e: 0, // 蓄力 0–3，整數就是滿了幾段
  lv: 0, // 現在滿了幾段
  w: 0, // 側身的程度（平滑過的）
  sq: null, // 第二段以上：擲出前收縮的那 0.1 秒
  hush: 0, // 周圍壓暗多少
  open: 0, // 背翼張開多少
  low: null, // 第三段的低頻聲
  out: null, // 飛在外面的那一支
  mesh: null,
  cd: 0,
  snd: null,
  F: new V3(0, 0, -1),
  get busy() {
    return this.on || !!this.sq || !!this.out || this.cd > 0 || !!blade.act;
  },
  begin() {
    if (this.busy) return false;
    this.on = true;
    this.t = this.k = this.e = this.lv = 0;
    return true;
  },
  // 蓄滿之後移動變慢，才有「正在拉滿」的重量
  get slow() {
    return this.on ? 1 - 0.45 * sstep(1.6, 3, this.e) : 1;
  },
  // 蓄力中被打中：掉一段
  jolt() {
    if (!this.on || this.t < LANCE.tap) return;
    this.t = Math.max(LANCE.tap, Math.min(this.t, LANCE.full + 2) - 1);
    this.lv = Math.max(0, this.lv - 1);
    foes.sparks(ship.bow(), 20, hotC(0.6));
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
  cancel(f = 0.15) {
    this.on = false;
    this.sq = null;
    this.k = this.e = this.lv = 0;
    this.snd?.stop(f);
    this.low?.stop(f);
    this.snd = this.low = null;
  },
  // 每幀更新光：槍尖的光照在機體上、周圍壓暗。沒在蓄力時很快收掉
  glow(rd) {
    const U = ship.u,
      e = this.e,
      q = this.sq,
      to = q ? 1 : this.on ? 0.92 * sstep(1.8, 2.8, e) : 0;
    this.hush += (to * (CALM ? 0.5 : 1) - this.hush) * (1 - Math.exp(-rd * (q ? 40 : this.on ? 6 : 16)));
    this.open += ((this.on || q ? sstep(0.9, 1.5, e) : 0) - this.open) * (1 - Math.exp(-rd * 9));
    if (this.hush < 0.004) this.hush = 0;
    const lit = this.on && this.t > LANCE.tap;
    if (!lit && !q) {
      U.uTipC.value.multiplyScalar(Math.exp(-rd * 14));
      if (!this.hush) return;
    }
    const A = ship.bow(),
      z = ship.g.scale.x;
    if (lit) U.uTipC.value.set(...hotC(0.45 + 0.2 * e, 0.35 + 0.22 * e));
    if (q) U.uTipC.value.set(...hotC(1.05, 0.12));
    U.uTip.value.set(A.x - camera.position.x, A.y - camera.position.y, A.z - camera.position.z, 0.012 * z * z);
    const p = toScreen(A, 1);
    post.comp.uniforms.uHush.value.set(p.x, p.y, this.hush);
  },
  home() {
    if (this.mesh) lances.put(this.mesh);
    this.mesh = this.out = null;
  },
  update(dt, rd) {
    this.cd = Math.max(0, this.cd - dt);
    if (this.out && !entities.includes(this.out)) this.home();
    const held = this.on || this.sq;
    if (!this.on) strands.m.visible = false;
    this.w +=
      ((this.sq ? 1 : this.on ? sstep(0.06, 0.3, this.t) : 0) - this.w) * (1 - Math.exp(-rd * (held ? 16 : 26)));
    this.glow(rd);
    post.comp.uniforms.uHush.value.z = this.hush;
    if (!held) return;
    if (
      WEAPONS[game.weapon].id !== 'lance' ||
      game.mode !== 'play' ||
      ship.stun > 0 ||
      blade.act ||
      !['orbit', 'flight'].includes(rig.mode)
    )
      return this.cancel();
    if (this.sq) {
      // 收縮：光全部縮進槍尖，只剩一個白點
      const q = this.sq,
        A = ship.bow(),
        z = ship.g.scale.x;
      parts.emit(K.GLOW, A.x, A.y, A.z, 0, 0, 0, 0.05, 0.026 * z, ...(hotC(1.1, 0.8) as [any, any, any]));
      if ((q.t -= dt) > 0) return;
      this.cancel(0.03);
      return this.hurl(q.n, 1, q.e);
    }
    this.t += dt;
    this.k = sstep(LANCE.tap, LANCE.full, this.t);
    this.e =
      clamp((this.t - LANCE.tap) / (LANCE.full - LANCE.tap), 0, 1) +
      clamp(this.t - LANCE.full, 0, 1) +
      clamp(this.t - LANCE.full - 1, 0, 1);
    if (dt > 0 && this.t > LANCE.tap) {
      this.snd ||= sfx.play('laser', { loop: true, gain: 0.26, rate: 0.5 });
      this.snd?.set?.(0.5 + this.e * 0.42);
      if (this.e > 2) this.low ||= sfx.play('laser', { loop: true, gain: 0.34, rate: 0.2 });
      else if (this.low) this.low = this.low.stop(0.2) || null;
      this.charge(dt);
    }
    if (input.down) return;
    const n = this.aim(),
      k = this.k,
      e = this.e,
      tap = this.t < LANCE.tap;
    if (e >= 2) {
      this.on = false;
      this.sq = { t: 0.1, n, e };
      this.snd?.stop(0.03);
      this.low?.stop(0.03);
      this.snd = this.low = null;
      mecha.q.gz.v += 1.2; // 機體往後拉到底
      return;
    }
    this.cancel();
    if (tap) this.jab(n);
    else this.hurl(n, k, e);
  },
  // 槍尾到槍尖的方向（世界座標）
  axis(A) {
    return A.clone()
      .sub(ship.on(ship.m > 0.5 ? 29 : 0, 0, 0, 0))
      .normalize();
  },
  // 以槍尖為中心往外的一圈火花；fwd 大於 0 時往前張開成錐形
  ring(A, d, n, v, fwd, life, c) {
    const u = tangent(d),
      w = new V3().crossVectors(d, u),
      z = ship.g.scale.x;
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random()) / n) * TAU,
        q = _s
          .copy(u)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(w, Math.sin(a))
          .addScaledVector(d, fwd)
          .multiplyScalar(v * z);
      parts.emit(
        K.MOTE,
        A.x + q.x * 0.03,
        A.y + q.y * 0.03,
        A.z + q.z * 0.03,
        q.x,
        q.y,
        q.z,
        life * rnd(0.8, 1.1),
        rnd(0.006, 0.01) * z,
        ...(c as [any, any, any]),
      );
    }
  },
  /* 蓄力的光：每一段多一層，越靠近槍尖越熱。數量照畫質倍率，手機再減半 */
  charge(dt) {
    const A = ship.bow(),
      z = ship.g.scale.x,
      e = this.e,
      N = dt * (TUNE.parts as any) * (input.touch ? 0.5 : 1),
      many = (r, f) => {
        for (let i = N * r; i > 0; i--) if (Math.random() < i) f();
      };
    // 第一段：光點從機體四周被吸向槍尖
    many(90 + 40 * Math.min(1, e) - 25 * Math.max(0, e - 1), () => {
      const d = rvec(rnd(0.1, 0.26) * z),
        T = rnd(0.22, 0.34),
        v = -1.05 / T;
      parts.emit(
        K.MOTE,
        A.x + d.x,
        A.y + d.y,
        A.z + d.z,
        d.x * v,
        d.y * v,
        d.z * v,
        T,
        rnd(0.0045, 0.009) * z,
        ...(hotC(rnd(0.3, 0.42) + 0.08 * e) as [any, any, any]),
      );
    });
    const ax = this.axis(A);
    // 第二段：兩道光流繞著槍身往前捲；第三段：遠處的長光流彎進槍尖，越近越快、越熱
    if (e > 1) {
      const u = tangent(ax),
        w = new V3().crossVectors(ax, u),
        x = Math.min(1, e - 1),
        y = Math.max(0, e - 2),
        [rt, up] = camAxes(),
        J = input.touch ? 4 : 7;
      strands.u.uT.value = this.t * (1 + 0.25 * x);
      strands.u.uA.value.set(sstep(0, 0.35, x), sstep(0, 0.6, y));
      strands.m.visible = true;
      strands.draw(
        0,
        y > 0 ? 2 + J : 2,
        (j, s, o) => {
          if (j < 2) {
            const q = s * 10 - this.t * 7 + j * PI,
              r = (0.05 * (1 - s * 0.75) * sstep(0, 0.12, s) + 0.004) * z;
            return o
              .copy(A)
              .addScaledVector(ax, -0.42 * z * (1 - s))
              .addScaledVector(u, Math.cos(q) * r)
              .addScaledVector(w, Math.sin(q) * r);
          }
          const g = ((j - 2) / J) * TAU + 0.4 + 0.5 * Math.sin(j * 7.3) + this.t * 0.18,
            r = Math.pow(1 - s, 1.35) * (0.95 + 0.3 * Math.sin(j * 4.1)) * z,
            c = Math.sin(s * PI) * (0.16 + 0.07 * Math.sin(j * 5.7)) * z;
          return o
            .copy(A)
            .addScaledVector(rt, Math.cos(g) * r - Math.sin(g) * c)
            .addScaledVector(up, Math.sin(g) * r + Math.cos(g) * c);
        },
        (j, s) => (j < 2 ? 0.0075 + 0.003 * x : 0.004 + 0.0075 * Math.sin(Math.min(1, s * 1.15) * PI)) * z,
      );
      if (!CALM) fx.shake = Math.max(fx.shake, 0.09 * y);
    }
    // 槍尖：越熱越小、越銳利
    parts.emit(
      K.GLOW,
      A.x,
      A.y,
      A.z,
      0,
      0,
      0,
      0.05,
      (0.022 + 0.022 * Math.min(1, e) - 0.006 * Math.max(0, e - 1)) * z,
      ...(hotC(0.5 + 0.19 * e, 0.9) as [any, any, any]),
    );
    fx.shake = Math.max(fx.shake, 0.05 * this.k);
    // 升段：鏘
    const lv = Math.floor(e + 1e-6);
    if (lv <= this.lv) return;
    this.lv = lv;
    if (lv < 2) foes.sparks(A, 12, hotC(0.6, 0.7));
    sfx.play('rack', { gain: 0.5 + 0.12 * lv, rate: [1.5, 1.5, 1.2, 0.72][lv] });
    if (lv > 1) this.ring(A, ax, 34, 1.5, 0, 0.26, hotC(0.5 + 0.05 * lv, 0.6));
    if (lv === 3) sfx.play('quake', { gain: 0.3, rate: 0.7 });
    fx.punch(0.14 + 0.08 * lv, lv > 1 ? 0.035 : 0, 0);
    buzz([10, 30, 14 + lv * 9]);
  },
  // 第三段：貫穿星球，裂痕從插入點沿地表往外爬
  rend(n) {
    pierce(n, 0.5);
    if (game.mode !== 'play') return;
    const a0 = rnd(0, TAU);
    for (let j = 0; j < 5; j++) {
      const p = n.clone(),
        d = tangent(n).applyAxisAngle(n, a0 + (j / 5) * TAU + rnd(-0.25, 0.25));
      react.go(p, d, 0.17);
      for (let i = 0; i < 6; i++)
        react.at(0.05 + i * 0.075, () => {
          react.dig(p, { r: 0.024 - i * 0.002, depth: 0.75, jag: 0.8, dark: 1.4, axis: d.clone(), k: 2.6 }, 0.03);
          jetPuff(toWorld(p), 0.4);
          d.applyAxisAngle(p, rnd(-0.35, 0.35));
          react.go(p, d, 0.07);
        });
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
  hurl(n, k, e = 1) {
    const lv = Math.floor(e + 1e-6);
    store.shot('lance');
    if (ship.m >= 1) moves.play('fire', LANCE.hurl);
    ship.kick(1);
    whoosh();
    fx.punch(0.24 + 0.2 * k + 0.16 * Math.max(0, lv - 1), 0, 0.04);
    if (lv > 1) {
      // 爆發：槍尖張開錐形震波，鏡頭一推，機體被後座力往後帶
      const A = ship.bow(),
        d = this.axis(A);
      this.ring(A, d, 26 + 8 * lv, 2.3, 0.8, 0.2, hotC(0.66, 0.6));
      this.ring(A, d, 10 * lv, 1.1, 2, 0.26, hotC(0.5, 0.7));
      motion.surge.v -= 1.6 * lv;
      if (!CALM) flight.fov += 3.5 * lv;
      sfx.play('missile', { gain: 0.3 + 0.12 * lv, rate: 1.5 - 0.25 * lv });
    }
    const g = (this.mesh = lances.get()),
      o0 = Math.max(1, pike.o.x), // 飛出去時槍頭維持展開
      F = n?.foe,
      A = ship.bow(),
      a0 = ship.g.scale.x,
      dir = new V3(),
      P = A.clone(),
      L = A.clone(),
      W = new V3(),
      set = new Set(),
      dmg = (140 + 150 * k) * (1 + 0.3 * (e > 1 ? e - 1 : 0)),
      fw = new V3(0, 0, -1),
      ground = n && !F,
      Q = ground ? null : foes.into(A.clone()),
      q0 = Q?.clone(),
      fold = (o, hot) => g.userData.set(o, hot),
      face = d => g.quaternion.setFromUnitVectors(fw, dir.copy(d).normalize());
    let st = 'go',
      spin = 0,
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
        fold(o0, 0.8);
        g.position.copy(P);
        // 螺旋航跡：剛離手時白金，慢慢冷成橘再轉暗紅；段數越高越粗、留越久
        const z = g.scale.x,
          c = Math.min(10 + 8 * lv, Math.ceil((P.distanceTo(L) / 0.03) * (1 + 0.6 * lv))),
          u = tangent(dir),
          w = new V3().crossVectors(dir, u);
        for (let i = 0; i < c; i++) {
          const a = (spin += 0.42) + (i % 2) * PI,
            r = i % 3 ? (0.012 + 0.012 * lv) * z : 0;
          _s.lerpVectors(L, P, i / c)
            .addScaledVector(u, Math.cos(a) * r)
            .addScaledVector(w, Math.sin(a) * r);
          parts.emit(
            K.TRAIL,
            _s.x,
            _s.y,
            _s.z,
            0,
            0,
            0,
            rnd(0.2, 0.4) + 0.22 * lv,
            rnd(0.006, 0.01) * z * (1 + 0.18 * lv),
            ...(hotC(r ? 0.82 : 1, 0.8) as [any, any, any]),
          );
        }
        return;
      }
      if (st === 'in') {
        // 插在地上：越鑽越深、裂縫往外噴火花，最後一瞬間往下一沉
        const x = Math.min(1, t / LANCE.stick),
          w = toWorld(hit),
          j = 0.004 * x * x * size;
        fold(lerp(o0, Math.max(o0, 2), x), 0.4 + 0.6 * x * x);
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
        impact(hit, lanceHit(k, e));
        if (lv > 2 && game.mode === 'play') this.rend(hit);
        sfx.play('erupt', { gain: 1, rate: 1.12, prio: true });
        if (game.mode !== 'play') {
          this.home();
          return false;
        }
        b.r = Math.max(b.r, 0.024 * (TUNE.crater as any));
        b.d = Math.max(b.d, 0.5 + 0.35 * k);
        jet(hit, 1.1 + 0.7 * k, 0.8 * size);
        st = 'back';
        t = 0;
        W.copy(w).multiplyScalar(1.02);
      }
      // 飛回手上：先往外彈起，再轉著回來
      const x = Math.min(1, t / 0.46),
        y = x * x * (3 - 2 * x),
        B = ship.on(ship.m > 0.5 ? 29 : 0, 0, 0, 0),
        M = arc(W, B, hit ? 0.3 * size : 0);
      L.copy(P);
      fold(o0 * (1 - y), 0.5 * (1 - x));
      bez(P, W, M, B, y);
      g.position.copy(P);
      g.scale.setScalar(lerp(size, ship.g.scale.x, y));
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
      k = Math.max(0.25, this.k),
      e = this.e;
    this.cancel();
    this.cd = 0.3;
    store.shot('lance');
    blade.lunge(n, k, e);
    return true;
  },
};
