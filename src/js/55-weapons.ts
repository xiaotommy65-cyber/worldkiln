/* 2–5 號：飛彈、小行星、反物質、黑洞 */
const entities = [];
interface HITShape {
  missile: any;
  asteroid: any;
  antimatter: any;
  rod: any;
  exit: any;
  cut: any;
  evaporate: any;
  vein: any;
  round: any;
  vent: any;
  quake: any;
  lash: any;
  sting: any;
  slash?: any;
  lance?: any;
  stab?: any;
  shard?: any;
  moon?: any;
}
const HIT: HITShape = {
  missile: {
    st: { r: 0.047, depth: 0.5, jag: 0.55, dark: 2.1 },
    base: 0.13,
    fx: { sparks: 20, fire: 8, smoke: 5, debris: 4, s: 0.85, glow: 0.3 },
    waves: [{ d: 0.8, max: 0.27, w: 0.016, c: [1.5, 0.8, 0.35] }],
    light: { h: 0.12, c: [8, 4, 1.4], d: 0.45, f: 16 },
    punch: [0.2, 0, 0.035],
  },
  asteroid: {
    st: { r: 0.13, depth: 0.95, jag: 0.5, dark: 2, rays: 13, rayLen: 1.2, k: 1.3 },
    base: 1.7,
    fx: { sparks: 150, fire: 44, smoke: 34, debris: 64, land: 26, v: 1.35, s: 1.9, glow: 0.95 },
    waves: [
      { d: 1.5, max: 1.05, w: 0.034, c: [2.6, 1.5, 0.7] },
      { d: 2.3, max: 1.7, w: 0.05, c: [0.8, 0.5, 0.35], delay: 0.12 },
    ],
    light: { h: 0.25, c: [15, 7.5, 2.6], d: 0.9, f: 6 },
    punch: [0.95, 0.1, 0.34],
  },
  antimatter: {
    st: { r: 0.29, depth: 0.85, exo: 1, jag: 0.6, dark: 1.9, rays: 19, rayLen: 1.15 },
    base: 4,
    fx: { sparks: 230, fire: 46, smoke: 40, debris: 90, land: 22, v: 1.7, s: 2.1, glow: 1.7, col: [1.1, 1.0, 3.2] },
    waves: [
      { d: 1.7, max: 1.7, w: 0.05, c: [1.3, 1.1, 4] },
      { d: 2.6, max: 2.9, w: 0.07, c: [0.5, 0.6, 1.9], delay: 0.15 },
    ],
    light: { h: 0.4, c: [8, 6.5, 22], d: 1.2, f: 3 },
    punch: [1.5, 0.14, 0.5, [0.66, 0.62, 1.2]],
  },
  rod: {
    st: { r: 0.062, depth: 1, jag: 0.5, dark: 2.2, rays: 11, rayLen: 1.1 },
    base: 2,
    fx: { sparks: 120, fire: 16, smoke: 14, debris: 26, land: 8, v: 1.5, s: 1, glow: 0.7, col: [2.2, 1.7, 1.1] },
    waves: [{ d: 1, max: 0.6, w: 0.02, c: [2.2, 1.6, 1] }],
    light: { h: 0.2, c: [12, 8, 5], d: 0.4, f: 9 },
    punch: [0.7, 0.09, 0.1],
  },
  exit: {
    st: { r: 0.115, depth: 1, jag: 0.6, dark: 2, rays: 17, rayLen: 1.4 },
    base: 5.5,
    fx: { sparks: 230, fire: 44, smoke: 30, debris: 70, land: 20, v: 2.1, s: 1.7, glow: 1.5 },
    waves: [
      { d: 3, max: 3.14, w: 0.05, c: [2.2, 1.2, 0.5] },
      { d: 3.8, max: 3.14, w: 0.09, c: [0.7, 0.4, 0.25], delay: 0.25 },
    ],
    light: { h: 0.35, c: [16, 8, 3], d: 1, f: 4 },
    punch: [1.15, 0.11, 0.09],
  },
  cut: {
    st: { r: 0.06, depth: 1, jag: 0.5, dark: 2, rays: 9, rayLen: 1 },
    base: 6,
    fx: { sparks: 160, fire: 20, smoke: 16, debris: 50, v: 1.5, s: 1.1, glow: 1, col: [1.2, 2.4, 2] },
    waves: [{ d: 2.4, max: 3.14, w: 0.05, c: [0.6, 2.2, 1.7] }],
    light: { h: 0.3, c: [6, 15, 11], d: 0.8, f: 5 },
    punch: [1, 0.1, 0.2, [0.6, 1, 0.9]],
  },
  evaporate: {
    st: { r: 0.27, depth: 0.8, exo: 0.45, jag: 0.55, dark: 1.8, rays: 15, rayLen: 0.9 },
    base: 3.4,
    fx: { sparks: 260, fire: 34, smoke: 40, debris: 80, land: 20, v: 1.9, s: 1.8, glow: 1.9, col: [2.2, 1.7, 2.6] },
    waves: [
      { d: 1.6, max: 1.6, w: 0.04, c: [3, 2.2, 2.6] },
      { d: 2.6, max: 3, w: 0.08, c: [1, 0.6, 0.9], delay: 0.1 },
    ],
    light: { h: 0.5, c: [17, 13, 18], d: 1.1, f: 3 },
    punch: [1.6, 0.13, 0.6, [1, 0.86, 1]],
  },
  vein: {
    st: { r: 0.038, depth: 0.6, jag: 0.62, dark: 2 },
    base: 0.55,
    fx: { sparks: 34, fire: 11, smoke: 5, debris: 10, v: 1.35, s: 0.85, glow: 0.3 },
    waves: [{ d: 0.8, max: 0.26, w: 0.014, c: [1.8, 0.85, 0.3] }],
    light: { h: 0.12, c: [9, 4.2, 1.3], d: 0.45, f: 14 },
    punch: [0.16, 0, 0.03],
  },
  round: { st: { r: 0.02 }, base: 0 },
  vent: { st: { r: 0.05 }, base: 0.6 }, // 只給 foes.blast 用：機砲與裂縫噴發掃到低空敵人的範圍
  quake: {
    st: { r: 0.085, depth: 1, jag: 0.6, dark: 2, rays: 13, rayLen: 1.3 },
    base: 1.6,
    fx: { sparks: 170, fire: 34, smoke: 24, debris: 54, land: 14, v: 1.7, s: 1.4, glow: 0.7 },
    waves: [
      { d: 1.8, max: 1.2, w: 0.03, c: [2.4, 1.3, 0.5] },
      { d: 2.6, max: 2.1, w: 0.06, c: [0.7, 0.4, 0.25], delay: 0.15 },
    ],
    light: { h: 0.25, c: [14, 7, 2.4], d: 0.8, f: 6 },
    punch: [1, 0.11, 0.12],
  },
  lash: {
    st: { r: 0.075, depth: 0.6, jag: 0.6, dark: 2, rays: 11, rayLen: 1.1 },
    base: 1.2,
    fx: { sparks: 130, fire: 20, smoke: 10, debris: 22, land: 6, v: 1.4, s: 1.1, glow: 0.45 },
    waves: [{ d: 1.2, max: 0.7, w: 0.022, c: [2.6, 1.3, 0.45] }],
    light: { h: 0.2, c: [12, 5.6, 1.7], d: 0.5, f: 8 },
    punch: [0.55, 0.06, 0.08],
  },
  sting: {
    st: { r: 0.034, depth: 0.7, jag: 0.55, dark: 2, rays: 7, rayLen: 0.8 },
    base: 0.22,
    fx: { sparks: 26, fire: 7, smoke: 4, debris: 6, s: 0.75, glow: 0.2 },
    waves: [{ d: 0.7, max: 0.22, w: 0.012, c: [1.5, 0.8, 0.35] }],
    light: { h: 0.1, c: [6, 3, 1], d: 0.35, f: 18 },
    punch: [0.2, 0, 0.02],
  },
};
function impact(n, h, axis?) {
  // n：星球座標法線；axis：入射方向的切線分量（世界座標）
  const w = toWorld(n),
    la = axis ? axis.clone().applyQuaternion(world.getWorldQuaternion(_q).invert()) : null;
  if (la) {
    la.addScaledVector(n, -la.dot(n)).normalize();
  }
  const ice = surf.iced(n) ? 1.7 : 1;
  scars.blast(n, { heat: 1, ...h.st, r: h.st.r * (TUNE.crater as any), axis: la, k: la ? h.st.k : 1 }, R => {
    R.area *= ice;
    R.deep *= ice;
    damage(R, h.base * ice);
  });
  h.waves.forEach(o => fx.wave(n, o));
  fx.light(n, h.light);
  burst(w, { ...h.fx, axis });
  fx.punch(...(h.punch as [any, any, any]));
  foes.blast(w, h);
  if (ice > 1) {
    store.s.iced++;
    burst(w, { sparks: 60, debris: 16, smoke: 6, v: 1.2, s: 1, col: [0.7, 1.6, 2.4] });
    fx.wave(n, { d: 0.9, max: h.st.r * 5, w: 0.02, c: [0.5, 1.6, 2.4] });
  }
}
class Pool {
  declare make: any;
  declare idle: any[];
  constructor(make) {
    this.make = make;
    this.idle = [];
  }
  get() {
    const o = this.idle.pop() || this.make();
    o.visible = true;
    return o;
  }
  put(o) {
    o.visible = false;
    this.idle.push(o);
  }
}
const camAxes = () => {
  const e = camera.matrixWorld.elements;
  return [new V3(e[0], e[1], e[2]), new V3(e[4], e[5], e[6])];
};
const metal = (c, g) =>
  new THREE.ShaderMaterial({
    uniforms: { uSunW: { value: SUN }, c: { value: new V3(...c) }, g: { value: new V3(...g) } },
    vertexShader: `varying vec3 vN,vW;void main(){mat4 M=modelMatrix;
#ifdef USE_INSTANCING
M=M*instanceMatrix;
#endif
vec4 w=M*vec4(position,1.);vN=mat3(M)*normal;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 vN,vW;uniform vec3 uSunW,c,g;void main(){vec3 n=normalize(vN);float f=pow(1.-abs(dot(n,normalize(cameraPosition-vW))),2.);gl_FragColor=vec4(c*(.08+1.7*max(dot(n,uSunW),0.))+g*(.15+f),1.);}`,
  });

/* 2 飛彈齊射：左右彈艙輪流離架，三次貝茲曲線先外翻、再從目標正上方俯衝，沿途追著自轉中的目標 */
const missiles = {
  list: [],
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  up: new V3(0, 1, 0),
  sc: new V3(),
  d: new V3(),
  thump: 0,
  mesh: new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.0012, 0.0075, 0.05, 8).translate(0, 0.01, 0),
    metal([0.55, 0.58, 0.56], [0.25, 0.1, 0.02]),
    72,
  ),
  launch(n) {
    const F = foes.targets(n.foe);
    for (let i = 0; i < 7 && this.list.length < 72; i++)
      this.list.push({
        f: F.length ? (n.foe ? (i < 4 ? n.foe : F[i % F.length]) : i % 3 === 2 ? F[i % F.length] : null) : null,
        fw: new V3(),
        t: n
          .clone()
          .addScaledVector(tangent(n), i ? rnd(0.05, 0.2) : 0)
          .normalize(),
        side: i % 2 ? 1 : -1,
        k: ((i >> 1) % 3) - 1,
        p0: null,
        j: rvec(0.22),
        T: -i * 0.085,
        d: rnd(0.95, 1.25),
        p: new V3(),
        l: new V3(),
      });
    whoosh();
  },
  lift(o) {
    const s = ship.g.scale.x,
      Q3 = ship.g.quaternion,
      v = (x, y, z) => new V3(x, y, z).applyQuaternion(Q3);
    o.p0 = ship.pod(o.side, o.k);
    o.p.copy(o.p0);
    o.l.copy(o.p0);
    o.c1 = o.p0.clone().add(v(o.side * rnd(0.25, 0.95), rnd(-0.15, 0.7), -rnd(0.35, 0.8)).multiplyScalar(s));
    if (o.c1.length() < 1.25) o.c1.setLength(1.25);
  },
  update(dt) {
    this.thump -= dt;
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i];
      o.T += dt;
      if (o.T < 0) continue;
      if (!o.p0) this.lift(o);
      const x = (o.x = Math.min(1, o.T / o.d)),
        s = x * x * 0.6 + x * 0.4,
        a = 1 - s,
        w = o.f ? foes.chase(o, o.fw.lengthSq() ? o.fw : o.fw.copy(o.f.w)) : toWorld(o.t);
      o.l.copy(o.p);
      const c2 = o.f ? w.clone().addScaledVector(o.j, foes.a * 2) : w.clone().multiplyScalar(1.5).add(o.j);
      if (o.f && !o.air) {
        o.air = true;
        o.d *= 0.78;
        o.c1.lerp(o.p0, 1 - Math.max(0.12, foes.a));
      }
      o.p
        .copy(o.p0)
        .multiplyScalar(a * a * a)
        .addScaledVector(o.c1, 3 * a * a * s)
        .addScaledVector(c2, 3 * a * s * s)
        .addScaledVector(w, s * s * s);
      const g = lerp(0.4, 1, sstep(0, 0.45, x)),
        c = Math.min(8, Math.ceil(o.p.distanceTo(o.l) / 0.028));
      for (let k = 0; k < c; k++) {
        const f = k / c,
          X = lerp(o.l.x, o.p.x, f),
          Y = lerp(o.l.y, o.p.y, f),
          Z = lerp(o.l.z, o.p.z, f);
        parts.emit(
          K.FIRE,
          X,
          Y,
          Z,
          rnd(-0.03, 0.03),
          rnd(-0.03, 0.03),
          rnd(-0.03, 0.03),
          rnd(0.14, 0.3),
          rnd(0.012, 0.02) * g,
          3.4,
          1.9,
          0.7,
        );
        if (k % 2)
          parts.emit(
            K.SMOKE,
            X,
            Y,
            Z,
            rnd(-0.02, 0.02),
            rnd(-0.02, 0.02),
            rnd(-0.02, 0.02),
            rnd(0.5, 1.1),
            rnd(0.012, 0.02) * g,
            0.12,
            0.115,
            0.11,
          );
      }
      if (x >= 1) {
        L.splice(i, 1);
        if (o.f) foes.boom(w, 0.17 * foes.a, 44, 0.55);
        else impact(o.t, HIT.missile);
        if (!L.length) break; // 這一發打爆星球時，崩解會把清單清空
        if (this.thump <= 0) {
          sfx.play('missile', { gain: rnd(0.55, 0.8), pan: clamp(w.x * 0.6, -1, 1) });
          this.thump = 0.07;
        }
      }
    }
    let k = 0;
    for (const o of L) {
      if (o.T < 0 || !o.p0) continue;
      this.d.subVectors(o.p, o.l);
      if (this.d.lengthSq() < 1e-10) continue;
      this.q.setFromUnitVectors(this.up, this.d.normalize());
      this.m.compose(
        o.p,
        this.q,
        this.sc.setScalar(lerp(0.4, 1, sstep(0, 0.45, o.x)) * clamp(o.p.distanceTo(camera.position) / 1.3, 0.02, 1)),
      );
      this.mesh.setMatrixAt(k++, this.m);
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
  },
};
missiles.mesh.count = 0;
missiles.mesh.frustumCulled = false;
scene.add(missiles.mesh);

/* 3 小行星：灼熱迎風面 + 雜訊火焰尾 */
const asteroids = new Pool(() => {
  const g = new THREE.Group(),
    geo = new THREE.IcosahedronGeometry(1, 5),
    p = geo.attributes.position,
    v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const s =
      1 +
      0.2 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.7) +
      0.12 * Math.sin(v.z * 6.3 + v.x * 4) +
      0.06 * Math.sin(v.y * 13 + v.z * 11);
    v.multiplyScalar(s);
    p.setXYZ(i, v.x, v.y * 0.82, v.z);
  }
  const u = { uTime: U.uTime, uSunW: { value: SUN }, uD: { value: new V3() }, uI: { value: 1 } };
  (g as any).rock = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 vW,vO;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vW,vO;uniform vec3 uSunW,uD;${NOISE}${RAMP}void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));float k=fbm(vO*3.,4),f=max(dot(n,uD),0.);gl_FragColor=vec4(vec3(.17,.13,.11)*(.3+k)*(.06+1.8*max(dot(n,uSunW),0.))+hot(f*1.05+(1.-smoothstep(.0,.12,abs(k-.5)))*.38),1.);}`,
    }),
  );
  (g as any).tail = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 40),
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vO;varying float vF;void main(){vO=position;vec3 q=position;float t=max(-q.z,0.);q.xy*=mix(1.32,.12,pow(t,.8));q.z=q.z>0.?q.z*1.25:q.z*8.5;vec4 w=modelMatrix*vec4(q,1.);vec3 n=normalize(mat3(modelMatrix)*vec3(position.xy,position.z*.1+.001));vF=abs(dot(n,normalize(cameraPosition-w.xyz)));gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vO;varying float vF;uniform float uTime,uI;${NOISE}void main(){float t=clamp(-vO.z,0.,1.),n=fbm(vec3(vO.xy*2.6,vO.z*3.4+uTime*7.),4);float a=smoothstep(.12+t*.38,.95,n+(1.-t)*.42)*vF*vF*(1.-t);gl_FragColor=vec4(mix(vec3(1.9,1.1,.4),vec3(1.3,.22,.03),t)*a*1.5*uI,1.);}`,
    }),
  );
  (g as any).tail.renderOrder = 5;
  g.add((g as any).rock, (g as any).tail);
  (g as any).u = u;
  scene.add(g);
  return g;
});
// 窯門：艦艇旁撕開的傳送環，小行星從裡面被拋出來
const gates = new Pool(() => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uA: { value: 0 }, uTime: U.uTime },
      vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `/*@glsl gate.frag*/`,
    }),
  );
  m.renderOrder = 4;
  scene.add(m);
  return m;
});
function asteroid(n) {
  const g = asteroids.get(),
    gate = gates.get(),
    e = camera.quaternion,
    v = (x, y, z) => new V3(x, y, z).applyQuaternion(e),
    side = Math.random() < 0.5 ? -1 : 1,
    s = ship.rs,
    h = Math.tan((camera.fov * PI) / 360) * 2.3,
    F = n.foe,
    size = rnd(0.062, 0.082) * (F ? Math.max(0.4, s) : 1),
    spin = rvec();
  const off = v(side * h * camera.aspect * rnd(0.5, 0.66), h * rnd(0.4, 0.6), -2.3).multiplyScalar(s),
    S = camera.position.clone().add(off);
  if (S.length() < 1.3 && !F) S.setLength(1.3);
  const bend = v(side * 0.35, 0.45, 0.15).multiplyScalar(F ? s : 1),
    OPEN = 0.3,
    D = F ? 0.8 : 1.05,
    P = new V3(),
    dir = new V3();
  let t = -OPEN;
  ship.kick(1);
  whoosh();
  gate.position.copy(S);
  gate.lookAt(
    spot(n)
      .multiplyScalar(F ? 1 : 0.6)
      .add(camera.position.clone().multiplyScalar(F ? 0 : 0.35)),
  );
  g.scale.setScalar(0.001);
  entities.push(dt => {
    t += dt;
    const w = spot(n),
      x = clamp(t / D, 0, 1),
      M = (F ? S.clone().add(w).multiplyScalar(0.5) : arc(S, w, 0.25)).add(bend),
      end = x >= 1;
    if (M.length() < 1.3 && !F) M.setLength(1.3);
    const ga = sstep(-OPEN, -0.05, t) * (1 - sstep(0.25, 0.6, t));
    gate.material.uniforms.uA.value = ga;
    gate.scale.setScalar(0.2 * s * (0.3 + 0.7 * sstep(-OPEN, 0, t)));
    gate.visible = ga > 0;
    if (game.mode !== 'play' || end) {
      asteroids.put(g);
      gates.put(gate);
      if (end && F) {
        foes.boom(w, 0.75 * foes.a, 280, 1.8);
        fx.punch(0.7, 0.09, 0.14);
        sfx.play('asteroid', { gain: 1 });
      } else if (end) {
        dir.subVectors(w, M).normalize();
        impact(n, HIT.asteroid, dir.addScaledVector(w, -dir.dot(w)).normalize());
        sfx.play('asteroid', { gain: 1, pan: clamp(w.x * 0.5, -1, 1) });
      }
      return false;
    }
    const q = x * 0.5 + x * x * 0.5;
    bez(P, S, M, w, q);
    dir
      .subVectors(M, S)
      .multiplyScalar(1 - q)
      .addScaledVector(_s.subVectors(w, M), q)
      .normalize();
    g.position.copy(P);
    g.u.uD.value.copy(dir);
    g.lookAt(P.clone().add(dir));
    g.u.uI.value = lerp(0.22, 1, x * x);
    g.scale.setScalar(size * lerp(0.62 * s, 1, x) * sstep(-0.12, 0.06, t) + 1e-4);
    g.rock.rotateOnAxis(spin, dt * 2.6);
    if (t < 0) return;
    for (let k = dt * 130; k > 0; k--)
      if (Math.random() < k) {
        const j = rvec(size * 0.7),
          b = rnd(0, 0.12);
        parts.emit(
          Math.random() < 0.5 ? K.FIRE : K.SPARK,
          P.x + j.x - dir.x * b,
          P.y + j.y - dir.y * b,
          P.z + j.z - dir.z * b,
          dir.x * 0.7 + j.x * 3,
          dir.y * 0.7 + j.y * 3,
          dir.z * 0.7 + j.z * 3,
          rnd(0.3, 0.7),
          rnd(0.012, 0.034) * lerp(s, 1, x),
          2.8,
          1.2,
          0.3,
        );
      }
    if (Math.random() < dt * 46)
      parts.emit(
        K.SMOKE,
        P.x - dir.x * 0.2,
        P.y - dir.y * 0.2,
        P.z - dir.z * 0.2,
        0,
        0,
        0,
        rnd(0.8, 1.6),
        rnd(0.03, 0.05),
        0.07,
        0.06,
        0.055,
      );
    fx.shake = Math.max(fx.shake, x * x * 0.22);
  });
}

/* 4 反物質：墜落 → 內吸 0.35 秒（畫面收縮、壓暗、短暫靜音）→ 藍紫衝擊球 */
const bombs = new Pool(() => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), metal([0.05, 0.05, 0.09], [0.9, 0.7, 3.6])));
  (g as any).rings = [0, 1].map(i => {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(0.036 + i * 0.01, 0.0028, 8, 36),
      metal([0.3, 0.32, 0.4], [0.35, 0.3, 1.3]),
    );
    g.add(r);
    return r;
  });
  scene.add(g);
  return g;
});
const shells = new Pool(() => {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 40),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, c1: { value: new V3() }, c2: { value: new V3() } },
      vertexShader: `varying vec3 vN,vV,vO;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vN,vV,vO;uniform float uT;uniform vec3 c1,c2;${NOISE}void main(){float f=1.-abs(dot(normalize(vN),normalize(vV))),n=fbm(vO*4.+uT*2.,5),w=smoothstep(.52,.6,n)*smoothstep(.7,.6,n);float a=pow(f,2.4)*1.3+w*.8+.08;float o=pow(1.-uT,1.7);gl_FragColor=vec4(mix(c1,c2,clamp(f+uT*.5,0.,1.))*a*o+vec3(1.)*pow(1.-uT,18.)*.9,1.);}`,
    }),
  );
  m.renderOrder = 5;
  scene.add(m);
  return m;
});
function shell(w, size, d, c1, c2) {
  const m = shells.get();
  let t = 0;
  m.material.uniforms.c1.value.set(...c1);
  m.material.uniforms.c2.value.set(...c2);
  m.position.copy(w);
  m.scale.setScalar(0.01);
  m.rotation.set(rnd(0, 6), rnd(0, 6), 0);
  entities.push(dt => {
    t += dt;
    if (t >= d) {
      shells.put(m);
      return false;
    }
    const x = t / d;
    m.material.uniforms.uT.value = x;
    m.scale.setScalar(size * (1 - Math.pow(1 - x, 3)) + 0.01);
  });
}
const pinch = {
  w: 0,
  p: new V3(),
  r: 0.3,
  set(p, w, r) {
    this.p.copy(p);
    this.w = w;
    this.r = r;
  },
  update(rd) {
    this.w *= Math.exp(-rd * 9);
    if (Math.abs(this.w) < 0.002) this.w = 0;
    const s = toScreen(this.p, this.r);
    post.comp.uniforms.uPinch.value.set(s.x, s.y, s.z, this.w);
  },
};
const _s = new V3();
function toScreen(p, r) {
  const d = p.distanceTo(camera.position);
  _s.copy(p).project(camera);
  return { x: _s.x * 0.5 + 0.5, y: _s.y * 0.5 + 0.5, z: r / (2 * d * Math.tan((camera.fov * PI) / 360)) };
}
function antimatter(n) {
  const F = n.foe,
    z = F ? Math.max(0.12, foes.a) : 1,
    g = bombs.get(),
    D = F ? 0.55 : 0.8,
    I = 0.35,
    A = ship.bow(),
    P = new V3();
  ship.kick(1);
  whoosh();
  let t = 0,
    sucked = false;
  const well = { p: new V3(), g: 3.2, eat: 0.035 },
    done = () => {
      bombs.put(g);
      const i = wells.indexOf(well);
      if (i >= 0) wells.splice(i, 1);
      post.comp.uniforms.uDim.value = 1;
    };
  entities.push(dt => {
    t += dt;
    const w = spot(n),
      hv = F ? 1 : 1.03;
    if (game.mode !== 'play') {
      done();
      return false;
    }
    g.rings[0].rotation.set(t * 7, t * 4, 0);
    g.rings[1].rotation.set(-t * 5, 0, t * 8);
    if (t < D) {
      const s = Math.pow(t / D, 1.5);
      bez(
        P,
        A,
        F
          ? A.clone().add(w).multiplyScalar(0.5)
          : w.clone().multiplyScalar(1.45).addScaledVector(camera.position, 0.16),
        w.clone().multiplyScalar(hv),
        s,
      );
      g.position.copy(P);
      g.scale.setScalar(lerp(0.45, 1, s) * z);
      if (Math.random() < dt * 90)
        parts.emit(
          K.MOTE,
          g.position.x,
          g.position.y,
          g.position.z,
          w.x * 0.2,
          w.y * 0.2,
          w.z * 0.2,
          0.4,
          0.012,
          1,
          0.8,
          3.4,
        );
      return;
    }
    g.position.copy(w).multiplyScalar(hv);
    const x = Math.min(1, (t - D) / I);
    if (!sucked) {
      sucked = true;
      well.p.copy(g.position);
      wells.push(well);
      sfx.duck(I / (game.time || 1));
      sfx.play('antimatter', { rate: game.time || 1, gain: 1.1, prio: true });
    }
    well.p.copy(g.position);
    g.scale.setScalar((1 - x * 0.7) * z);
    post.comp.uniforms.uDim.value = 1 - 0.68 * sstep(0, 0.8, x);
    pinch.set(g.position, 0.42 * x * x, 0.42);
    for (let k = dt * 620; k > 0; k--)
      if (Math.random() < k) {
        const j = rvec(rnd(0.25, 0.6) * z);
        if (!F && j.dot(w) < -0.05) j.negate();
        const v = -1.9;
        parts.emit(
          K.MOTE,
          g.position.x + j.x,
          g.position.y + j.y,
          g.position.z + j.z,
          j.x * v,
          j.y * v,
          j.z * v,
          0.34,
          rnd(0.005, 0.011),
          1.2,
          1,
          4,
        );
      }
    if (x >= 1) {
      g.scale.setScalar(1);
      done();
      pinch.set(g.position, -0.5, 0.6);
      if (F) {
        shell(w, 0.42 * z, 0.8, [1.5, 1.1, 4.6], [0.5, 0.8, 3.6]);
        shell(w, 0.72 * z, 1.1, [0.2, 0.25, 1.2], [0.35, 0.3, 1.5]);
        foes.boom(w, 1.5 * foes.a, 420, 1.6);
        fx.punch(1.1, 0.12, 0.35, [0.66, 0.62, 1.2]);
        return false;
      }
      shell(w, 0.78, 1.15, [1.5, 1.1, 4.6], [0.5, 0.8, 3.6]);
      shell(w, 1.25, 1.7, [0.2, 0.25, 1.2], [0.35, 0.3, 1.5]);
      impact(n, HIT.antimatter);
      return false;
    }
  });
}

/* 5 微型黑洞：懸浮 4 秒，吸積盤吞噬碎片，最後蒸發引爆 */
const holes = new Pool(() => {
  const g = new THREE.Group(),
    u = { uTime: U.uTime, uA: { value: 1 } };
  (g as any).u = u;
  (g as any).core = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 40, 24),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true }),
  );
  (g as any).core.renderOrder = 6.2;
  (g as any).disk = new THREE.Mesh(
    new THREE.RingGeometry(0.058, 0.215, 96, 1),
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec3 vO;varying float vD;void main(){vO=position;vec4 m=modelViewMatrix*vec4(position,1.);vec3 t=normalize(normalMatrix*vec3(-position.y,position.x,0.));vD=dot(t,normalize(-m.xyz));gl_Position=projectionMatrix*m;}`,
      fragmentShader: `/*@glsl accretion.frag*/`,
    }),
  );
  (g as any).halo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.3),
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 q;uniform float uA;void main(){float r=length(q)*.15;float e=exp(-pow((r-.0535)/.0028,2.))*3.4+exp(-pow((r-.058)/.012,2.))*.5;gl_FragColor=vec4(vec3(1.,.78,.6)*e*.6*uA,1.);}`,
    }),
  );
  (g as any).halo.renderOrder = 6.4;
  (g as any).disk.renderOrder = 6.6;
  g.add((g as any).core, (g as any).disk, (g as any).halo);
  scene.add(g);
  return g;
});
const slots = [0, 0, 0];
function blackhole(n) {
  const s = slots.indexOf(0);
  if (s < 0) return;
  slots[s] = 1;
  const g = holes.get(),
    well = { p: new V3(), g: 0.42, eat: 0.045 },
    tilt = tangent(toWorld(n)).multiplyScalar(0.85),
    LIFE = 4,
    PRE = 0.5,
    A = ship.bow(),
    P = new V3(),
    C = n.foe ? foes.into(n.foe.w) : null,
    zz = () => (C ? clamp(foes.a, 0.16, 1) : 1);
  let H = 1.235;
  /* C：打敵人時，黑洞留在戰場裡的那一點，跟著玩家走 */ const at = () => {
    if (!C) return toWorld(n);
    const w = foes.out(C);
    H = Math.max(1.05, w.length());
    w.normalize();
    n.copy(toLocal(w));
    return w;
  };
  ship.kick(1);
  whoosh();
  let t = -PRE,
    tick = 0,
    snd = null;
  const close = () => {
    holes.put(g);
    g.disk.visible = g.halo.visible = true;
    slots[s] = 0;
    const i = wells.indexOf(well);
    if (i >= 0) wells.splice(i, 1);
    U.uBH.value[s].w = 0;
    post.comp.uniforms.uLens.value[s].w = 0;
    snd?.stop(0.12);
  };
  entities.push((dt, rd) => {
    t += dt;
    if (game.mode !== 'play') {
      close();
      return false;
    }
    if (t < 0) {
      // 奇異點種子：由艦艏射向懸浮點
      const w = at(),
        k = 1 + t / PRE;
      bez(P, A, w.clone().multiplyScalar(C ? H : 1.9), w.multiplyScalar(H), k * k * (1.6 - 0.6 * k));
      g.position.copy(P);
      g.scale.setScalar(lerp(0.12, 0.3, k) * zz());
      g.disk.visible = false;
      g.halo.quaternion.copy(camera.quaternion);
      g.u.uA.value = 2.4;
      for (let i = 0; i < 3; i++) {
        const j = rvec(0.05);
        parts.emit(K.MOTE, P.x + j.x, P.y + j.y, P.z + j.z, -j.x * 3, -j.y * 3, -j.z * 3, 0.3, 0.006, 1.6, 0.8, 1.1);
      }
      return;
    }
    if (!snd) {
      snd = sfx.play('blackhole', { gain: 1, rate: game.time || 1 });
      wells.push(well);
      g.disk.visible = true;
    }
    tick += dt;
    const w = at(),
      x = t / LIFE,
      out = sstep(LIFE - 0.22, LIFE, t),
      z = zz() * sstep(0, 0.5, t) * (0.8 + 0.45 * x + 0.03 * Math.sin(t * 23)) * (1 - out * 0.86);
    g.position.copy(w).multiplyScalar(H + (C ? 0 : 0.012 * Math.sin(t * 3)));
    well.p.copy(g.position);
    g.scale.setScalar(Math.max(0.001, z));
    g.u.uA.value = 1 + out * 5;
    g.disk.up.copy(tilt);
    g.disk.quaternion.setFromUnitVectors(new V3(0, 0, 1), w.clone().add(tilt).normalize());
    g.halo.quaternion.copy(camera.quaternion);
    const L = toLocal(w);
    U.uBH.value[s].set(L.x * H, L.y * H, L.z * H, Math.min(1, z) * (1 - out));
    const c = toScreen(g.position, 0.05 * z);
    post.comp.uniforms.uLens.value[s].set(c.x, c.y, c.z, 1 - out);
    if (tick > 0.075 && dt > 0 && !n.foe?.D.moon) {
      const R = scars.stamp(n, { r: 0.05 + 0.17 * x, depth: 0.035, heat: 0.36 + 0.24 * x, jag: 0.6, dark: 1.7 });
      R.kill *= 1;
      damage(R, tick * 0.55);
      tick = 0;
    }
    fx.shake = Math.max(fx.shake, 0.1 + 0.16 * x);
    const e1 = tangent(w),
      e2 = new V3().crossVectors(w, e1);
    for (let k = dt * (70 + 90 * x); k > 0; k--)
      if (Math.random() < k) {
        const a = rnd(0, TAU),
          r = rnd(0.05, 0.12 + 0.26 * x),
          p = w
            .clone()
            .addScaledVector(e1, Math.cos(a) * r)
            .addScaledVector(e2, Math.sin(a) * r)
            .normalize()
            .multiplyScalar(1.004),
          v = new V3().crossVectors(w, p).multiplyScalar(2.2).addScaledVector(w, rnd(0.25, 0.6));
        if (Math.random() < 0.24) rocks.emit(p, v, rnd(0.003, 0.011), rnd(0.5, 1));
        else
          parts.emit(
            Math.random() < 0.7 ? K.SPARK : K.FIRE,
            p.x,
            p.y,
            p.z,
            v.x,
            v.y,
            v.z,
            rnd(0.7, 1.5),
            rnd(0.004, 0.009) * (Math.random() < 0.2 ? 3 : 1),
            1.05,
            0.4,
            0.1,
          );
      }
    for (let k = dt * 70; k > 0; k--)
      if (Math.random() < k) {
        const f = g.disk.quaternion,
          a = rnd(0, TAU),
          r = rnd(0.18, 0.36) * zz(),
          p = new V3(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(f),
          v = new V3(-Math.sin(a), Math.cos(a), 0).applyQuaternion(f).multiplyScalar(Math.sqrt(0.36 / r));
        p.add(g.position);
        if (p.lengthSq() > 1.03 && p.distanceTo(camera.position) > g.position.distanceTo(camera.position) - 0.06)
          parts.emit(K.MOTE, p.x, p.y, p.z, v.x, v.y, v.z, rnd(0.4, 0.9), rnd(0.0025, 0.005), 1.3, 0.7, 0.8);
      }
    if (t >= LIFE) {
      const p = g.position.clone();
      close();
      pinch.set(p, -0.55, 0.7);
      shell(C ? p : w, 1.05 * zz(), 1.3, [3, 2.3, 3.4], [1.6, 0.6, 2.4]);
      if (C) foes.boom(p, 1.3 * foes.a, 300, 1.4);
      for (let i = 0; i < 150; i++) {
        const v = rvec(rnd(1.2, 3));
        parts.emit(K.MOTE, p.x, p.y, p.z, v.x, v.y, v.z, rnd(0.4, 1.1), rnd(0.004, 0.009), 3, 2.3, 3.4);
      }
      if (!n.foe?.D.moon) impact(n, HIT.evaporate);
      sfx.play('antimatter', { offset: 0.35, rate: 0.82, gain: 1.15 });
      return false;
    }
  });
}
const whoosh = () => sfx.play('jump', { offset: 0.86, rate: 1.9, gain: 0.2 });
/* 6 動能穿甲棒：不帶炸藥，純靠速度，一瞬間貫穿整顆星球 */
const jetPuff = (w, k) => {
  const o = w.clone().normalize(),
    d = rvec(0.16 * k).addScaledVector(o, rnd(0.7, 2.2) * (0.4 + k));
  parts.emit(K.SPARK, o.x, o.y, o.z, d.x, d.y, d.z, rnd(0.5, 1.4), rnd(0.004, 0.009), 4.6, 2.6, 0.95);
  if (Math.random() < 0.35)
    parts.emit(
      K.FIRE,
      o.x,
      o.y,
      o.z,
      d.x * 0.45,
      d.y * 0.45,
      d.z * 0.45,
      rnd(0.3, 0.7),
      rnd(0.03, 0.06) * (0.5 + k),
      2.8,
      1.3,
      0.4,
    );
};
function jet(n, life, k) {
  let t = 0;
  entities.push(dt => {
    t += dt;
    if (t > life || game.mode !== 'play') return false;
    const w = toWorld(n),
      a = 1 - t / life;
    for (let i = dt * 260 * k * a; i > 0; i--) if (Math.random() < i) jetPuff(w, k * (0.5 + a));
  });
}
// 雷射拖過的地方：溝槽先發亮，不到一秒後沿線依序炸開
let veinSnd = 0;
function vein(n) {
  let t = 0.85;
  entities.push(dt => {
    if (deny()) return false;
    if ((t -= dt) > 0) return;
    impact(n, HIT.vein);
    if (game.t - veinSnd > 0.1 || game.t < veinSnd) {
      veinSnd = game.t;
      sfx.play('missile', { gain: rnd(0.4, 0.55), rate: rnd(0.8, 1), pan: clamp(toWorld(n).x * 0.6, -1, 1) });
    }
    return false;
  });
}
// k：背面炸出多少威力
function pierce(n, k = 1) {
  store.s.pierce++;
  const o = n.clone().negate();
  impact(o, k === 1 ? HIT.exit : { ...HIT.exit, base: HIT.exit.base * k });
  if (game.mode !== 'play') return;
  jet(o, 2.6, 1.3);
  jet(n, 1.3, 0.7);
  sfx.play('asteroid', { gain: 1.1, rate: 1.15, prio: true });
}
const rods = new Pool(() => {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0035, 0.0075, 0.34, 10),
    metal([0.5, 0.5, 0.55], [1.6, 1, 0.5]),
  );
  scene.add(m);
  return m;
});
function rod(n) {
  if (n.foe) return rail(n);
  const hs = new Set(),
    g = rods.get(),
    A = ship.bow(),
    D = 0.42,
    P = new V3(),
    L = A.clone(),
    d = new V3(),
    up = new V3(0, -1, 0);
  let t = 0,
    b = null,
    e = 0;
  ship.kick(1);
  whoosh();
  fx.punch(0.16, 0, 0.05);
  entities.push(dt => {
    if (game.mode !== 'play') {
      if (!b) rods.put(g);
      return false;
    }
    t += dt;
    const w = toWorld(n);
    if (!b) {
      const x = Math.min(1, t / D),
        q = x * x * (0.6 + 0.4 * x);
      bez(P, A, arc(A, w), w, q);
      d.subVectors(P, L);
      if (d.lengthSq() > 1e-9) g.quaternion.setFromUnitVectors(up, d.normalize());
      g.position.copy(P);
      g.scale.setScalar(lerp(0.35, 1, x));
      const c = Math.min(14, Math.ceil(P.distanceTo(L) / 0.02));
      for (let i = 0; i < c; i++) {
        _s.lerpVectors(L, P, i / c);
        parts.emit(K.MOTE, _s.x, _s.y, _s.z, 0, 0, 0, rnd(0.12, 0.35), rnd(0.006, 0.011), 2.4, 1.7, 1.1);
      }
      foes.sweep(L, P, 0.13 * foes.a, 230, hs, true);
      L.copy(P);
      if (x >= 1) {
        rods.put(g);
        impact(n, HIT.rod);
        sfx.play('rod', { gain: 1.1, prio: true });
        b = surf.bore(n, 0.02);
        b.r = Math.max(b.r, 0.02 * (TUNE.crater as any));
        e = b.d;
      }
      return;
    }
    b.h = 1;
    b.d = Math.max(b.d, Math.min(1, e + (t - D) / 0.2));
    if (b.d >= 1 && t > D + 0.2) {
      pierce(n, 0.45);
      return false;
    }
  });
}

/* 7 行星切割環：能量環套住星球後收緊，兩個切割頭沿大圓一路切到背面會合 */
const hoops = new Pool(() => {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.011, 10, 180),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uA: { value: 1 }, uH: { value: 0 }, uTime: U.uTime },
      vertexShader: `varying vec3 vO,vN,vV;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec3 vO,vN,vV;uniform float uA,uH,uTime;${NOISE}void main(){float a=abs(atan(vO.y,vO.x)),f=abs(dot(normalize(vN),normalize(vV))),n=vn(vec3(vO.xy*26.,uTime*9.)),h=exp(-abs(a-uH)*16.);gl_FragColor=vec4((vec3(.25,1.25,.95)*(.35+f*f*1.5)*(.55+.8*n)+vec3(2.6,3.2,2.8)*h*f)*uA,1.);}`,
    }),
  );
  m.renderOrder = 5;
  m.frustumCulled = false;
  scene.add(m);
  return m;
});
function cutter(n) {
  if (n.foe) return saw(n);
  const m = hoops.get(),
    u = m.material.uniforms,
    A = ship.bow(),
    IN = 0.9,
    CUT = 2.3,
    [cr, cu] = camAxes(),
    w0 = toWorld(n),
    e = cu.multiplyScalar(0.85).addScaledVector(cr, 0.5);
  e.addScaledVector(w0, -e.dot(w0)).normalize();
  const E = toLocal(e),
    X = new V3().crossVectors(n, E).normalize(),
    bas = new THREE.Matrix4(),
    at = a => n.clone().multiplyScalar(Math.cos(a)).addScaledVector(E, Math.sin(a)).normalize(),
    snd = sfx.play('cutter', { loop: true, gain: 0.55 });
  let t = 0,
    a = 0;
  ship.kick(1);
  whoosh();
  u.uH.value = 0;
  const end = () => {
    hoops.put(m);
    snd?.stop(0.2);
  };
  entities.push(dt => {
    t += dt;
    if (game.mode !== 'play') {
      end();
      return false;
    }
    m.quaternion.setFromRotationMatrix(bas.makeBasis(toWorld(n), toWorld(E), toWorld(X)));
    if (t < IN) {
      const x = t / IN;
      // 先飛遠再變大，才不會貼著鏡頭掃過去
      m.position.copy(A).multiplyScalar(1 - sstep(0.02, 0.8, x));
      m.scale.setScalar(lerp(0.05, 1.5, Math.pow(sstep(0.05, 0.8, x), 1.6)) - 0.28 * sstep(0.72, 1, x));
      u.uA.value = sstep(0, 0.2, x) * 0.9;
      return;
    }
    const x = Math.min(1, (t - IN) / CUT);
    m.position.set(0, 0, 0);
    if (x < 1) {
      m.scale.setScalar(lerp(1.22, 1.035, sstep(0, 0.12, x)));
      u.uA.value = 1 + 0.25 * Math.sin(t * 60);
      const to = x * PI;
      let R = { area: 0, deep: 0, kill: 0 };
      while (a < to) {
        for (const s of [a, -a]) {
          const q = scars.stamp(at(s), { r: 0.02 * (TUNE.crater as any), depth: 0.95, heat: 1, jag: 0.45, dark: 2.3 });
          R.area += q.area;
          R.deep += q.deep;
          R.kill += q.kill;
        }
        a += 0.0165;
      }
      u.uH.value = to;
      damage(R, dt * 1.2);
      fx.shake = Math.max(fx.shake, 0.2);
      for (const s of [to, -to]) {
        const w = toWorld(at(s));
        parts.emit(K.GLOW, w.x * 1.02, w.y * 1.02, w.z * 1.02, 0, 0, 0, 0.06, rnd(0.12, 0.17), 1.2, 2.6, 2);
        for (let i = dt * 150; i > 0; i--) if (Math.random() < i) jetPuff(w, 0.45);
      }
      return;
    }
    impact(n.clone().negate(), HIT.cut);
    end();
    sfx.play('asteroid', { gain: 0.9, rate: 1.3 });
    return false;
  });
}

/* 8 冰凍射線：凍結大片地表，城市停電；結凍處變脆，之後的命中傷害 ×1.7 */
function freeze(n) {
  if (n.foe) return chill(n);
  const D = 1.7,
    B = beamIce.material.uniforms,
    f = surf.freeze(n, 0.52),
    r0 = f.r,
    snd = sfx.play('freeze', { loop: true, gain: 0.6 });
  let t = 0,
    tick = 0;
  ship.kick(1);
  fx.wave(n, { d: D * 1.15, max: f.max, w: 0.03, c: [0.35, 1.3, 2] });
  (freeze as any).n = ((freeze as any).n || 0) + 1;
  const id = (freeze as any).n;
  entities.push(dt => {
    t += dt;
    const off = t >= D || game.mode !== 'play';
    if (off) {
      if ((freeze as any).n === id) beamIce.visible = false;
      snd?.stop(0.25);
      return false;
    }
    const x = t / D,
      w = toWorld(n),
      A = ship.bow();
    f.r = Math.max(f.r, lerp(r0, f.max, 1 - Math.pow(1 - x, 2)));
    B.A.value.copy(A);
    B.B.value.copy(w);
    B.M.value.copy(arc(A, w));
    B.uP.value = sstep(0, 0.06, x) * sstep(1, 0.88, x) * (0.85 + 0.15 * Math.sin(t * 50));
    B.uW.value = 0.075 / Math.max(0.4, camera.position.distanceTo(w));
    beamIce.visible = true;
    if ((tick += dt) > 0.17) {
      tick = 0;
      const R = scars.stamp(n, { r: f.r * 0.5, scorch: 0, depth: 0, heat: 0, jag: 0.3, dark: 1.9 });
      damage(R, 0.05);
    }
    fx.light(n, { h: 0.2, c: [0.25, 0.8, 1.4], d: 0.2, f: 7 });
    fx.shake = Math.max(fx.shake, 0.07);
    for (let i = dt * 110; i > 0; i--)
      if (Math.random() < i) {
        const q = toWorld(
            n
              .clone()
              .addScaledVector(tangent(n), Math.tan(Math.min(1.2, f.r)) * Math.sqrt(Math.random()))
              .normalize(),
          ),
          v = rvec(0.12).addScaledVector(q, rnd(0.05, 0.4));
        parts.emit(
          K.MOTE,
          q.x * 1.005,
          q.y * 1.005,
          q.z * 1.005,
          v.x,
          v.y,
          v.z,
          rnd(0.5, 1.3),
          rnd(0.003, 0.007),
          0.45,
          1,
          1.4,
        );
      }
    if (Math.random() < dt * 20) {
      const v = rvec(0.1);
      parts.emit(
        K.SMOKE,
        w.x,
        w.y,
        w.z,
        w.x * 0.15 + v.x,
        w.y * 0.15 + v.y,
        w.z * 0.15 + v.z,
        rnd(1, 2),
        rnd(0.05, 0.1),
        0.28,
        0.36,
        0.42,
      );
    }
  });
}

/* 武器配方表：加新武器只要在這裡加一列。hold＝按住時的連發間隔（模擬秒），ret＝準星大小；kind＝武器庫分類，desc＝說明；圖示皆原創 */
const WEAPONS = [
  {
    id: 'laser',
    kind: '光束',
    desc: '按住拖曳燒出溝槽；停在一點會聚焦，打穿地核。',
    name: '軌道雷射',
    hold: 0,
    ret: 0.045,
    fire: null,
    icon: '<ellipse cx="16" cy="6.500" rx="9" ry="3.300"/><path d="M11.500 9.500 16 27l4.500-17.500M16 11v9"/><path d="M8 27c2-1.600 4-1.600 5.500 0M18.500 27c1.500-1.600 3.500-1.600 5.500 0"/>',
  },
  {
    id: 'missile',
    kind: '投射',
    desc: '七發飛彈弧線飛入，連續炸出熔岩坑。',
    name: '洲際飛彈齊射',
    hold: 0.34,
    ret: 0.17,
    fire: n => missiles.launch(n),
    icon: '<path d="M6 19V9.500C6 7 7.500 5 7.500 5S9 7 9 9.500V19zM14.500 24V12c0-3 1.700-5.500 1.700-5.500S18 9 18 12v12zM23 19V9.500C23 7 24.500 5 24.500 5S26 7 26 9.500V19z"/><path d="M7.500 21.500v3M16.200 26.500v2.500M24.500 21.500v3"/>',
  },
  {
    id: 'asteroid',
    kind: '投射',
    desc: '斜角撞上地表，留下大片岩漿坑與碎石。',
    name: '小行星撞擊',
    hold: 0.6,
    ret: 0.2,
    fire: asteroid,
    icon: '<path d="m9 17 3.500-4 5.500-.5 4 3.500.5 5.500-3.500 4.500-6 .8-4.500-4z"/><path d="m13 18 3 1.500-1 3.500M19 12.500 27 4M22.500 16 29 9.500M14.500 11 21 4"/>',
  },
  {
    id: 'antimatter',
    kind: '特裝',
    desc: '先向內吸，再撕開一大片地表。',
    name: '反物質炸彈',
    hold: 1.3,
    ret: 0.4,
    fire: antimatter,
    icon: '<circle cx="16" cy="16" r="2.600" fill="currentColor"/><ellipse cx="16" cy="16" rx="12" ry="4.600" transform="rotate(38 16 16)"/><ellipse cx="16" cy="16" rx="12" ry="4.600" transform="rotate(-38 16 16)"/>',
  },
  {
    id: 'blackhole',
    kind: '特裝',
    desc: '懸浮四秒吞噬地表，最後蒸發引爆。',
    name: '微型黑洞',
    hold: 1.6,
    ret: 0.3,
    fire: blackhole,
    icon: '<circle cx="16" cy="16" r="5" fill="currentColor" stroke="none"/><path d="M10.200 18.200C5 20.500 2.500 22.800 3.300 24.300c1.200 2.200 8.800.3 16-3.700s11.500-8.700 10.300-10.800c-.8-1.500-4.200-1.200-8.800.4"/><path d="M8.500 12a8.500 8.500 0 0 1 9-4.300M23.500 20a8.500 8.500 0 0 1-9 4.300"/>',
  },
  {
    id: 'rod',
    kind: '投射',
    desc: '不帶炸藥，一瞬間貫穿整顆星球。',
    name: '動能穿甲棒',
    hold: 0.8,
    ret: 0.1,
    fire: rod,
    icon: '<path d="M27 5 13.500 18.500M24 4l4 4M16 16l-3 3"/><circle cx="11" cy="21" r="7.500"/><path d="m15 17-8.500 8.500M5 27l-2 2M8.500 28.500 7 30M3.500 23.500 2 25"/>',
  },
  {
    id: 'cutter',
    kind: '光束',
    desc: '光環套住星球，沿大圓切一整圈。',
    name: '行星切割環',
    hold: 3.4,
    ret: 0.24,
    fire: cutter,
    icon: '<circle cx="16" cy="16" r="7"/><ellipse cx="16" cy="16" rx="13.500" ry="4.200" transform="rotate(-24 16 16)"/><path d="m27.500 9 1.500-3M28.500 11.500l2.500-.5M4.500 23 3 26M3.500 20.500 1 21"/>',
  },
  {
    id: 'freeze',
    kind: '光束',
    desc: '凍結地表並停電，之後的傷害變成 1.7 倍。',
    name: '冰凍射線',
    hold: 1.8,
    ret: 0.42,
    fire: freeze,
    icon: '<path d="M16 3v26M4.700 9.500l22.600 13M27.300 9.500l-22.600 13M12.500 5 16 8.500 19.500 5M12.500 27l3.500-3.500 3.500 3.500M5 14l4.700-1.300L8.500 8M27 18l-4.700 1.300 1.200 4.700M27 14l-4.700-1.300L23.500 8M5 18l4.700 1.300L8.500 24"/>',
  },
  {
    id: 'gatling',
    kind: '投射',
    desc: '按住掃射，越轉越準，還夾雜熾熱彈。',
    name: '旋管機砲',
    hold: 0.045,
    ret: 0.07,
    fire: gatling,
    icon: '<circle cx="16" cy="16" r="11"/><circle cx="16" cy="9.500" r="2.300"/><circle cx="21.600" cy="12.800" r="2.300"/><circle cx="21.600" cy="19.200" r="2.300"/><circle cx="16" cy="22.500" r="2.300"/><circle cx="10.400" cy="19.200" r="2.300"/><circle cx="10.400" cy="12.800" r="2.300"/>',
  },
  {
    id: 'quake',
    kind: '特裝',
    desc: '釘進地殼錘三下，裂縫自己分岔，再沿線連鎖噴發。',
    name: '地殼震盪樁',
    hold: 2.4,
    ret: 0.3,
    fire: quake,
    icon: '<path d="M12 3h8v5h-8zM13.500 8v7h5V8M14 15l2 6 2-6"/><path d="M16 21l-4 2-3-1-4 3M16 21l3 3 4-1 4 3M16 21l-1 4 1.500 4M9 22l-1 4M23 23l.5-3"/>',
  },
  {
    id: 'flare',
    kind: '光束',
    desc: '從恆星扯下一股電漿甩過地表，背光面也打得到。',
    name: '日冕導流錨',
    hold: 3.6,
    ret: 0.26,
    fire: flare,
    icon: '<path d="M3 3a9 9 0 0 1 9 0 9 9 0 0 1 0 9"/><path d="M11 10c5 1 3 6 8 7s3 5 7 7M13 7c6 0 5 6 9 8s2 5 5 8M7 12c5 3 5 7 10 8s4 4 8 5"/><path d="M20 29c3-3 7-3 9-1"/>',
  },
  {
    id: 'drones',
    kind: '特裝',
    desc: '六架小獵機盤旋十秒，自己找目標，優先打敵人。',
    name: '自律獵機群',
    hold: 2.8,
    ret: 0.34,
    fire: drones,
    icon: '<path d="m16 4 3 6 6 3-6 1.500-3 3.500-3-3.500L7 13l6-3zM7 19l1.800 3.500L12 24l-3.200 1L7 27.500 5.200 25 2 24l3.200-1.500zM25 19l1.800 3.500L30 24l-3.200 1-1.800 2.500-1.800-2.500-3.200-1 3.200-1.500z"/>',
  },
  {
    id: 'lance',
    kind: '特裝',
    desc: '按住蓄力，最多三段，放開擲出後從星球內部引爆，再飛回手上；蓄滿三段會貫穿整顆星球；輕點是短刺，機甲蓄力中噴射會連人帶槍突刺。',
    name: '蓄力長槍',
    hold: 0,
    ret: 0.12,
    fire: () => lance.begin(),
    icon: '<path d="M28 4 20 7.500 24.500 12z" fill="currentColor"/><path d="M22 10 5 27M19 7.500l-1 5M24.500 13l-5 1"/><path d="M9.500 17.500a7 7 0 0 0 5 5"/><path d="M4 21c-1 3-1 5-.5 7.500C6 29 8 29 11 28"/>',
  },
];
