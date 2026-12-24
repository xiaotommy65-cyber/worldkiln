/* ───────────── 聯邦駐軍與旗艦 ─────────────
   每個恆星系剛好一顆駐軍星球。抵達時艦隊只是巡邏，你先開火才開戰：兩波敵機之後，旗艦躍遷進場。
   駐軍還在時，行星護盾讓星球只受 25% 傷害；旗艦的主砲核心被打爆才算攻破。
   流程只有一個數字 stage：0 巡邏、1 第一波、2 第二波、3 旗艦、4 已攻破。離開再回來會從同一波接著打。
   旗艦的每個零件都是 foes.list 裡的一筆（D.part），所以鎖定、血條、所有武器都不用另外寫；它們的位置由這裡每幀更新。 */
const PARTS = [
  // kind、模型上的部位編號、擊毀時的提示
  ['gen', 4, '護盾產生器擊毀，旗艦的裝甲失效了'],
  ['eng', 5, '引擎擊毀，旗艦失去動力'],
  ['turA', 2, '砲塔擊毀'],
  ['turB', 3, '砲塔擊毀'],
  ['core', 6],
];
const fort = new (class {
  declare mem: Map<any, any>;
  declare p: any;
  declare wait: number;
  declare slow: number;
  declare s: any;
  declare far: any[];
  declare tr: any[];
  declare q: Quat;
  declare m: M4;
  declare x: V3;
  declare y: V3;
  declare z: V3;
  declare u: any;
  declare i0: number;
  declare more: number;
  declare n0: number;
  declare mesh: Mesh3;
  declare ray: Mesh3;
  constructor() {
    this.mem = new Map(); // 每顆駐軍星球打到第幾波、旗艦已經壞了哪些零件（只留在這次開啟期間）
    this.p = null;
    this.wait = 0;
    this.slow = 0;
    this.s = null; // 旗艦
    this.far = []; // 遠處交叉飛行的聯邦機，只是背景：不會打你，也打不到
    this.tr = []; // 它們的曳光彈
    this.q = new THREE.Quaternion();
    this.m = new THREE.Matrix4();
    this.x = new V3();
    this.y = new V3();
    this.z = new V3();
    this.u = {
      uPd: { value: [0, 0, 0, 0, 0, 0, 0] },
      uPh: { value: [0, 0, 0, 0, 0, 0, 0] },
      uTy: { value: new THREE.Vector2() },
      uTc: { value: new THREE.Vector2() },
      uChg: { value: 0 },
      uBk: { value: 0 },
    };
  }
  /* ── 哪一顆、還在不在 ── */
  of(s) {
    const L = systemOf(s);
    return s.home ? L[4] : L[mix32(s.seed, 61, 7, 19, 3) % L.length];
  }
  // 這顆星球現在有沒有駐軍
  held(p) {
    return !!p && foes.on && this.of(p.star) === p && !store.s.fort[p.key] && !p.st.dead;
  }
  get on() {
    return !!this.p && this.held(this.p) && game.mode === 'play';
  }
  get st() {
    const k = this.p.key;
    if (!this.mem.has(k)) this.mem.set(k, { stage: 0, hurt: false, dead: new Set() });
    return this.mem.get(k);
  }
  note(p) {
    return this.held(p) ? '聯邦駐軍' : foes.on && store.s.fort[p.key] ? '駐軍已攻破' : '';
  }

  /* ── 流程：由 foes.update 每幀呼叫 ── */
  arrive(p) {
    this.drop();
    this.p = this.held(p) ? p : null;
    if (this.p) {
      foes.clear();
      foes.livery(1);
    }
    this.wait = 1;
    this.i0 = game.integrity;
  }
  tick(dt) {
    const S = this.st,
      n = foes.crew().length;
    if (S.stage && ship.stun > 0) S.hurt = true;
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.launch();
      return;
    }
    if (!S.stage) {
      if (game.integrity < this.i0 - 0.001 || foes.list.some(o => o.hp < o.max) || n < this.n0) this.war();
    } else if (S.stage < 3) {
      if (!n) {
        S.stage++;
        this.wait = 2.4;
        hud.tip(S.stage < 3 ? '第一波清空，第二波要來了' : '第二波清空，聯邦旗艦正在躍遷過來');
        if (S.stage === 3) sfx.play('siren', { gain: 0.7, prio: true });
      }
    } else if (!this.s) this.launch();
    else if (!this.s.die && (this.more -= dt) <= 0) {
      // 旗艦在場時，護衛少了會再放幾架蜂群機出來
      this.more = 16;
      if (n < foes.cap() / 3) foes.deploy({ swarm: 4 });
    }
  }
  // 派出這一波（0 是巡邏隊）
  launch() {
    const n = foes.cap(),
      k = this.st.stage;
    if (k === 0) {
      foes.deploy({ aegis: 1, jet: n > 12 ? 5 : n > 8 ? 4 : 3 });
      for (const o of foes.crew()) {
        o.st = 'patrol';
        o.p.set((o.slot - 2) * 0.4 + 2.4, 0.9 + (o.slot % 2) * 0.1, -4.6);
      }
      this.n0 = foes.crew().length;
      hud.tip('聯邦駐軍星球：開火就會開戰');
    } else if (k === 1) foes.deploy({ swarm: n >> 1, jet: Math.max(0, n - (n >> 1) - foes.crew().length) });
    else if (k === 2)
      foes.deploy({ mech: n > 8 ? 2 : 1, boat: n > 12 ? 2 : 1, aegis: 1, jet: n > 12 ? 7 : n > 8 ? 4 : 3 });
    else {
      foes.deploy({ jet: n >> 2 });
      this.enter();
    }
  }
  war() {
    this.st.stage = 1;
    for (const o of foes.list)
      if (o.st === 'patrol') {
        o.st = 'hold';
        o.t = 0;
        o.cd = rnd(0.8, 2.4);
      }
    this.launch();
    sfx.play('siren', { gain: 0.6, prio: true });
    hud.tip('聯邦駐軍開戰，行星護盾擋下四分之三的傷害');
  }
  // 星球被重建：駐軍從頭來過
  reset(p) {
    this.drop();
    delete store.s.fort[p.key];
    this.mem.delete(p.key);
    this.p = null;
  }
  won() {
    const p = this.p,
      s = store.s;
    s.fort[p.key] = 1;
    s.forts++;
    if (!this.st.hurt) s.clean++;
    this.mem.delete(p.key);
    store.mark = '';
    foes.leave();
    foes.next = 60;
    ship.shield = 1;
    hud.tip('攻破駐軍，行星護盾消失了');
    if (univ.focus) hud.planet();
  }

  /* ── 旗艦 ── */
  build() {
    if (this.mesh) return;
    const mat = foes.jet.material,
      g = foes.shape(flagship);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...mat.uniforms, uLiv: { value: 2 }, ...this.u },
        side: THREE.DoubleSide,
        transparent: true,
        vertexShader: `attribute float aM,aJ;attribute vec3 aN,aG;attribute vec4 aE;uniform float uPd[7],uPh[7],uChg,uBk;uniform vec2 uTy,uTc;varying float vM,vH;varying vec3 vO,vW,vQ,vN,vG;varying vec4 vE;
    mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
    void main(){int j=int(aJ+.5);vM=aM;vO=position;vE=aE;vH=uPh[j];vQ=vec3(j==6?uChg:j==2?uTc.x:j==3?uTc.y:0.,0.,uPd[j]);vec3 p=position;mat3 r=mat3(1.);
    if(j==2||j==3){vec3 c=j==2?vec3(${FLAG.turrets[0]}):vec3(${FLAG.turrets[1]});r=ry(j==2?uTy.x:uTy.y);p=r*(p-c)+c;}
    if(uBk>0.){float f=j==0||j==2||j==6&&p.z<${FLAG.split}?-1.:1.;mat3 b=rx(f*uBk*-.55)*ry(f*uBk*.2);vec3 c=vec3(0.,-.18,${FLAG.split});p=b*(p-c)+c+vec3(0.,-uBk*uBk*.22,f*uBk*.34);r=b*r;if(j==6&&p.z<-.2)p=c;}
    r=mat3(modelMatrix)*r;vN=r*aN;vG=r*aG;vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: mat.fragmentShader,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4.6;
    this.mesh.visible = false;
    // 主砲：蓄力時是一條細瞄準線，發射時脹成光柱
    this.ray = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).rotateX(PI / 2).translate(0, 0, 0.5),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uA: { value: 0 }, uF: { value: 0 }, uTime: U.uTime },
        vertexShader: `varying vec3 vN,vV;varying float vZ;void main(){vZ=position.z;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*vec3(position.xy,0.));vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `varying vec3 vN,vV;varying float vZ;uniform float uA,uF,uTime;void main(){float f=abs(dot(normalize(vN),normalize(vV)));f=mix(.6,f*f*(.8+.2*sin(vZ*90.-uTime*70.)),uF);gl_FragColor=vec4(mix(vec3(1.5,.42,.08),vec3(3.6,2.,.8),f*f*uF)*uA*mix(1.,f,uF)*smoothstep(0.,.02,vZ)*smoothstep(1.,.8,vZ),1.);}`,
      }),
    );
    this.ray.frustumCulled = false;
    this.ray.renderOrder = 6;
    this.ray.visible = false;
    scene.add(this.mesh, this.ray);
  }
  enter() {
    this.build();
    const u = this.u,
      dead = this.st.dead;
    u.uPd.value.fill(0);
    u.uPh.value.fill(0);
    u.uBk.value = u.uChg.value = 0;
    const s = (this.s = {
      p: new V3(-1.2, 1.4, -26),
      v: new V3(),
      fw: new V3(0.6, 0, 0.8),
      t: 0,
      die: 0,
      roll: 0,
      cd: 6,
      ch: 0, // 主砲蓄力的秒數
      took: 0,
      aim: new V3(),
      part: {},
      size: 0.6,
      near: 1,
    });
    for (const [kind, j] of PARTS) {
      if (dead.has(kind)) {
        u.uPd.value[j] = 1;
        continue;
      }
      const o = foes.add(kind, s.p, 0);
      o.hp = this.st.hp?.[kind] || o.hp;
      Object.assign(o, { st: 'hold', j, cd: rnd(2, 4), at: new V3(...FLAG.parts[j].aim) });
      s.part[kind] = o;
    }
    this.more = 14;
    sfx.play('jump', { rate: 0.55, gain: 1, prio: true });
    fx.punch(0.7, 0, 0.12, [1, 0.8, 0.5]);
    hud.tip(dead.has('gen') ? '聯邦旗艦進場' : '聯邦旗艦進場，先打護盾產生器');
  }
  // 部位的模型座標 → 戰場座標
  at(v, o) {
    return o.copy(v).multiplyScalar(this.s.size).applyQuaternion(this.q).add(this.s.p);
  }
  // 核心平時有護盾，只吃兩成；主砲蓄力時砲口大開，反而更痛。
  // sat 是這個零件最近一秒吃到的傷害：越多，後面的越打折。飛彈與黑洞這類範圍武器原本是雷射的五倍，不折就會秒殺
  soak(o, d) {
    const s = this.s,
      k = 1 / (1 + (o.sat || 0) / 250);
    o.sat = (o.sat || 0) + d;
    if (!s || o.kind !== 'core') return k;
    if (s.ch > 0) {
      s.took += d;
      return 1.5 * k;
    }
    return s.part.gen ? 0.2 * k : k;
  }
  // 零件被打爆（foes.kill 轉過來）
  broke(o) {
    const s = this.s,
      w = o.w.clone();
    if (!s) return;
    delete s.part[o.kind];
    this.u.uPd.value[o.j] = 1;
    foes.pop(w, 1.7);
    foes.cook(o, new V3());
    for (let k = 0; k < 14; k++) rocks.emit(w, rvec(rnd(0.3, 1.1) * foes.a), rnd(0.01, 0.03) * foes.a, 1, k < 4);
    ship.shield = Math.min(1, ship.shield + 0.3);
    fx.punch(0.8, 0.1, 0.16, [1, 0.75, 0.5]);
    sfx.play('burst', { gain: 1, prio: true });
    buzz([20, 20, 60]);
    if (o.kind === 'core') {
      for (const k in s.part) foes.list.splice(foes.list.indexOf(s.part[k]), 1);
      s.part = {};
      s.die = 0.001;
      s.ch = 0;
      s.n = 0;
      foes.lock = null;
      return;
    }
    this.st.dead.add(o.kind);
    hud.tip(PARTS.find(p => p[0] === o.kind)[2]);
  }
  // 玩家飛遠或暫時不能打：艦隊撤走，但不算清空這一波。回來時從同一波重新派
  away() {
    if (this.s && !this.s.die) this.drop();
    if (!this.s) this.wait = 1;
  }
  // 旗艦撤走或清掉
  drop() {
    if (this.s) {
      // 核心已經爆了，只是還沒斷成兩截就離開：照樣算攻破
      if (this.p && this.s.die && !this.s.cut) {
        this.s.cut = true;
        this.won();
      }
      // 打到一半離開：記住每個零件剩多少血，回來不會補滿
      if (this.p && !this.s.die)
        this.st.hp = Object.fromEntries(Object.values(this.s.part).map(o => [(o as any).kind, (o as any).hp]));
      foes.list = foes.list.filter(o => !o.D.part);
      this.s = null;
    }
    if (this.mesh) this.mesh.visible = this.ray.visible = false;
    this.tr.length = 0;
    if (this.slow) game.slow = 1;
    this.slow = 0;
  }
  /* 遠處的混戰：幾架敵機來回穿梭，互相射出一串串曳光彈，末端炸成小小的防空煙團。全都不會碰到玩家 */
  scene(dt) {
    const F = foes,
      want = this.on && this.st.stage > 0 && F.allow() ? [2, 4, 6][tier()] : 0,
      L = this.far;
    while (L.length < want)
      L.push({
        kind: 'swarm',
        t: rnd(0, 99),
        s: rnd(0.75, 1.25) * (L.length % 2 ? 1 : -1),
        p: new V3(),
        w: new V3(),
        fw: new V3(0, 0, 1),
        v: new V3(),
        n: 0,
        cd: rnd(0.5, 3),
        st: 'far',
        arm: 0,
        ld: 0,
        hit: 0,
        chg: 0,
        ice: 0,
        stag: 0,
        hp: 1,
        max: 1,
      });
    if (L.length > want) L.length = want;
    if (dt <= 0) return;
    const W = F.hw,
      Z = F.dz,
      A = F.a;
    L.forEach((o, i) => {
      const f = (o.t += dt * 0.5 * o.s) + i * 1.3,
        l = this.x.copy(o.p);
      o.p.set(
        Math.sin(f) * W * 2.1,
        0.55 + 0.5 * Math.sin(f * 1.7 + i) + i * 0.08,
        -Z * 1.7 - 0.5 * Math.cos(f * 0.8 + i),
      );
      const d = this.y.subVectors(o.p, l);
      if (d.lengthSq() > 0 && d.lengthSq() < 1) o.fw.lerp(d.normalize(), 1 - Math.exp(-dt * 6)).normalize();
      o.ld = -0.7 * Math.sin(f) * Math.sign(o.s);
      F.out(o.p, o.w);
      const w = this.y
        .copy(o.fw)
        .multiplyScalar(-0.05 * A)
        .applyQuaternion(F.q)
        .add(o.w);
      if (Math.random() < dt * 40) parts.emit(K.MOTE, w.x, w.y, w.z, 0, 0, 0, rnd(0.2, 0.4), 0.011 * A, 1.5, 0.5, 0.14);
      if ((o.cd -= dt) > 0 || this.tr.length > 44) return;
      // 一次六發，排成一條線
      if (!o.n) o.to = new V3(rnd(-1, 1) * W * 1.7, rnd(0.2, 1.3), -Z * rnd(1.5, 1.9));
      const v = o.to.clone().sub(o.p).normalize().multiplyScalar(3.2);
      this.tr.push({ p: o.p.clone(), v, t: 0, l: o.to.distanceTo(o.p) / 3.2, s: 0.45, end: o.n === 5 });
      o.cd = ++o.n > 5 ? rnd(1.6, 4) : 0.08;
      if (o.n > 5) o.n = 0;
    });
    const T = this.tr;
    for (let i = T.length - 1; i >= 0; i--) {
      const b = T[i];
      b.p.addScaledVector(b.v, dt);
      if ((b.t += dt) < b.l) continue;
      if (b.end && want) F.pop(F.out(b.p, this.y), 0.42);
      T[i] = T[T.length - 1];
      T.pop();
    }
  }
  update(dt, rd) {
    this.scene(dt);
    // 等撤退的都飛走了才換回一般守軍的紅漆，不然會在眼前變色
    if (!this.p && !foes.busy) foes.livery(0);
    if (this.slow > 0) {
      // 最後一擊的慢動作（以真實時間計）
      this.slow = Math.max(0, this.slow - rd);
      if (game.mode === 'play') game.slow = lerp(1, 0.25, sstep(0, 0.5, this.slow));
    }
    const s = this.s;
    if (!s) return;
    const F = foes,
      a = F.a,
      W = F.hw,
      Z = F.dz,
      u = this.u,
      P = s.part;
    s.t += dt;
    const k = n => 1 - Math.exp(-dt * n),
      t = s.t,
      stag = P.core?.stag > 0;
    /* 位置：左上遠側，慢慢左右巡弋；失去引擎就停住、往一邊傾 */
    const T = this.z.set(
      -W * 0.34 + Math.sin(t * 0.13) * W * (P.eng ? 0.3 : 0.05),
      (TALL.matches ? 0.2 : 0.32) + 0.04 * Math.sin(t * 0.4) - (P.eng ? 0 : 0.06),
      -Z * 1.28,
    );
    // 船太大，不能插進星球裡：沿著視線拉近，同時等比縮小，畫面上的大小不變
    const big = clamp(0.3 + W * 0.28, 0.36, 0.74);
    let n = 1;
    if (univ.focus)
      while (n > 0.4 && F.out(this.x.copy(T).multiplyScalar(n), this.y).length() < 1.03 + 0.5 * big * n * a) n -= 0.04;
    s.near += (n - s.near) * (t < 0.1 ? 1 : k(3));
    s.size = big * s.near;
    T.multiplyScalar(s.near);
    if (!s.die) s.p.lerp(T, k(t < 1.6 ? 5 : 0.8));
    else s.p.y -= dt * 0.03 * s.die;
    /* 朝向：平時斜著露出側面；主砲蓄力時整艘轉過來，用艦首對準你 */
    const D = this.y;
    if (s.ch > 0) D.subVectors(s.aim, s.p).normalize();
    else D.set(0.84, -0.1, 0.52).normalize();
    if (!s.die && !stag) s.fw.lerp(D, k(s.ch > 0 ? 1.5 : 0.7)).normalize();
    s.roll += ((P.eng ? 0 : 0.24) + (stag ? 0.12 : 0) + (s.die ? 0.2 : 0) - s.roll) * k(0.8);
    const z = this.z.copy(s.fw).negate(),
      x = this.x.set(0, 1, 0).cross(z).normalize(),
      y = this.y.crossVectors(z, x);
    this.q.setFromRotationMatrix(this.m.makeBasis(x, y, z)).multiply(F.pq.setFromEuler(F.e.set(0, 0, s.roll)));
    const M = this.mesh;
    M.visible = true;
    F.out(s.p, M.position);
    M.quaternion.copy(F.q).multiply(this.q);
    // 躍遷進場：從一條線縮成正常長度
    M.scale.setScalar(a * s.size * (s.die ? 1 - sstep(5, 6.4, s.die) : 1));
    M.scale.z *= 1 + 7 * Math.pow(1 - sstep(0, 0.7, t), 3);
    /* 零件：位置、受擊閃光、冰與黑洞 */
    for (const e in P) {
      const o = P[e];
      this.at(o.kind === 'core' && s.ch > 0.2 ? this.x.set(...(FLAG.muzzle as [number, number, number])) : o.at, o.p);
      F.out(o.p, o.w);
      o.hit = Math.max(0, o.hit - dt * 6);
      o.stag = Math.max(0, o.stag - dt);
      o.ice = Math.max(0, o.ice - dt);
      o.sat = (o.sat || 0) * Math.exp(-dt);
      u.uPh.value[o.j] = o.hit * 0.6;
      u.uPd.value[o.j] = 0.7 * clamp(1 - (o.hp / o.max) * 1.3, 0, 1);
      for (const w of wells) if (w.p.distanceTo(o.w) < Math.max(0.9 * a, 0.3)) F.hurt(o, dt * 260);
    }
    if (dt > 0 && !s.die) this.guns(dt, P, stag);
    this.trail(dt);
    if (s.die) this.sink(dt);
    else this.beam(dt);
  }
  guns(dt, P, stag) {
    const F = foes,
      s = this.s,
      u = this.u;
    ['turA', 'turB'].forEach((e, i) => {
      const o = P[e],
        c = i ? 'y' : 'x';
      if (!o) {
        u.uTc.value[c] = 0;
        return;
      }
      // 砲塔轉向玩家：換到船身座標算角度，再夾在轉得到的範圍裡
      const d = this.x.subVectors(F.ship, o.p).applyQuaternion(F.pq.copy(this.q).invert()).normalize();
      let a = Math.atan2(-d.x, -d.z);
      const [lo, hi] = FLAG.yaw[i];
      if (a < lo) a += TAU;
      a = clamp(a, lo, hi);
      const y = u.uTy.value;
      y[c] += clamp(a - y[c], -dt * 1.6, dt * 1.6);
      o.fw.subVectors(F.ship, o.p).normalize();
      o.cd -= dt;
      if (o.ice > 0 || o.stag > 0 || stag) {
        o.st = 'hold';
        o.cd = Math.max(o.cd, 1);
      } else if (o.st === 'hold' && o.cd <= 0 && s.t > 3 && F.token()) {
        o.st = 'aim';
        o.t = o.n = 0;
        F.gap = 1.1;
        sfx.play('warn', { gain: 0.25, pan: -0.5 });
      }
      if (o.st === 'aim') {
        o.t += dt;
        if (o.t > 0.95 + o.n * 0.2) {
          F.shoot(o, true);
          if (++o.n > 1) {
            o.st = 'hold';
            o.cd = rnd(3, 5) / Math.max(0.3, TUNE.foe as any);
          }
        }
      }
      o.chg = o.st === 'aim' ? sstep(0, 0.9, o.t) : 0;
      u.uTc.value[c] = o.chg;
    });
    /* 主砲：蓄力 3.4 秒，最後 0.6 秒不再跟著你移動；這段時間打掉它夠多血就會打斷 */
    const o = P.core;
    if (!o) return;
    if (stag) s.ch = 0;
    else if (s.ch > 0) {
      const t = (s.ch += dt * (P.eng ? 1 : 0.8));
      if (t < 2.8) s.aim.lerp(F.ship, 1 - Math.exp(-dt * 4));
      if (o.ice > 0 || s.took > 300) {
        s.ch = 0;
        s.cd = 9;
        o.stag = 3.4;
        this.at(this.x.set(...(FLAG.muzzle as [number, number, number])), this.y);
        F.pop(F.out(this.y), 1.3);
        fx.punch(0.6, 0.08, 0.1, [1, 0.75, 0.5]);
        hud.tip('主砲被打斷了，趁現在集中火力');
      } else if (t > 3.4 && !s.shot) {
        s.shot = true;
        sfx.play('laser', { gain: 0.9, rate: 0.5, prio: true });
        sfx.play('missile', { gain: 1, rate: 0.5, prio: true });
        fx.punch(0.5, 0.03, 0.04, [1, 0.7, 0.4]);
      } else if (t > 4.3) {
        s.ch = 0;
        s.cd = rnd(8, 11) / Math.max(0.3, TUNE.foe as any);
      }
    } else if ((s.cd -= dt) <= 0 && s.t > 4 && ship.stun <= 0) {
      s.ch = 0.001;
      s.took = 0;
      s.shot = s.done = false;
      s.aim.copy(F.ship);
      hud.tip('旗艦主砲蓄力，打它的砲口，或在發射前閃開');
      sfx.play('charge', { gain: 0.8, rate: P.eng ? 1 : 0.8, prio: true });
    }
    o.st = s.ch > 0 && !s.shot ? 'aim' : 'hold';
    o.chg = s.ch > 0 ? sstep(0, 3.3, s.ch) : 0;
    this.u.uChg.value = o.chg * (s.shot ? 1 - sstep(3.9, 4.3, s.ch) : 1);
  }
  // 瞄準線與光柱；光柱掃過的線段離玩家夠近才算中
  beam(dt) {
    const s = this.s,
      R = this.ray,
      F = foes,
      t = s.ch;
    R.visible = t > 0.4;
    if (!R.visible) return;
    if (t > 2.8) s.aim.addScaledVector(F.ev, dt); // 鎖定之後就追不上轉向與側移
    const A = this.at(this.x.set(...(FLAG.muzzle as [number, number, number])), this.y),
      d = this.z.subVectors(s.aim, A),
      L = d.length() || 1;
    d.divideScalar(L);
    const hot = s.shot ? 1 - sstep(3.95, 4.3, t) : 0,
      u = R.material.uniforms;
    u.uF.value = s.shot ? 1 : 0;
    u.uA.value = s.shot ? hot : 0.22 + 0.5 * sstep(1, 3.3, t) * (t > 2.8 ? 0.5 + 0.5 * Math.sin(t * 50) : 1);
    F.out(A, R.position);
    R.quaternion.copy(F.q).multiply(F.pq.setFromUnitVectors(F.z.set(0, 0, 1), d));
    const w = F.a * s.near * (s.shot ? 0.036 * (0.4 + 0.6 * hot) : 0.0025);
    R.scale.set(w, w, F.a * L * (s.shot ? 1.3 : 1.1));
    if (s.shot && !s.done && t < 3.7) {
      const q = this.x.subVectors(F.ship, A),
        m = clamp(q.dot(d), 0, 99);
      if (q.addScaledVector(d, -m).length() < 0.15) {
        s.done = true;
        F.strike(0.6, A);
      }
    }
  }
  // 壞掉的零件持續冒煙起火
  trail(dt) {
    const s = this.s,
      F = foes,
      a = F.a * s.size,
      pd = this.u.uPd.value;
    for (const [e, j] of PARTS) {
      if (s.part[e] || (!pd[j] && !s.die) || Math.random() > dt * 26 * (TUNE.parts as any)) continue;
      const w = F.out(this.at(this.x.set(...(FLAG.parts[j].aim as [number, number, number])), this.y)),
        d = rvec(0.12 * a).addScaledVector(this.x.copy(w).normalize(), 0.12 * a);
      parts.emit(K.SMOKE, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.7, 1.6), rnd(0.05, 0.1) * a, 0.06, 0.055, 0.05);
      if (Math.random() < 0.6)
        parts.emit(K.FIRE, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.25, 0.6), rnd(0.04, 0.07) * a, 2.6, 1.1, 0.3);
    }
  }
  // 擊沉：沿著船身連環爆 → 從中間斷開 → 兩截帶火往下掉
  sink(dt) {
    const s = this.s,
      F = foes,
      b = 1.9;
    s.die += dt;
    const t = s.die,
      hull = () => F.out(this.at(this.x.set(rnd(-0.12, 0.12), rnd(-0.25, 0.25), rnd(-0.85, 0.95)), this.y));
    if (t > s.n * 0.2 && t < b) {
      s.n++;
      F.pop(hull(), rnd(0.6, 1.1));
      sfx.play('missile', { gain: 0.6, rate: rnd(0.7, 1.2) });
      if (t > b - 0.5 && !CALM && !this.slow) this.slow = 1.5;
    } else if (t >= b && !s.cut) {
      s.cut = true;
      const w = F.out(this.at(this.x.set(0, -0.05, FLAG.split), this.y));
      F.pop(w, 3);
      F.pop(hull(), 1.6);
      for (let k = 0; k < 40; k++) rocks.emit(w, rvec(rnd(0.2, 1.3) * F.a), rnd(0.012, 0.045) * F.a, 1, k < 10);
      fx.punch(CALM ? 0.4 : 1.2, 0.14, 0.3, [1, 0.8, 0.55]);
      sfx.play('burst', { gain: 1.4, rate: 0.62, prio: true });
      sfx.play('shield', { gain: 0.8, rate: 0.4, prio: true });
      buzz([40, 30, 120]);
      this.won();
    } else if (t > b && t < 5 && Math.random() < dt * 3.2) F.pop(hull(), rnd(0.4, 0.8));
    this.u.uBk.value = Math.max(0, t - b) * 0.42;
    this.u.uPd.value.fill(Math.min(1, 0.4 + t * 0.4));
    if (t > 6.4) this.drop();
  }
})();
