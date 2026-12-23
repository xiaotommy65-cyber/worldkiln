/* ───────────── 敵方小隊：會反擊的對手 ─────────────
   星球受創到 85% 派攔截機，55% 加入敵方機甲，清空後隔一段時間再來一批。離開星球或星球崩解就撤退。
   所有敵人與敵彈都活在「戰場座標」裡：原點是鏡頭，方向慢半拍跟著鏡頭轉，單位長度等於艦身的縮放 a。
   所以在軌道上、貼地高速飛行時用的是同一套動作，敵人永遠在玩家身邊、畫面上的大小也一致。
   敵彈不會自己拐彎；玩家轉向、平移或側閃時，彈道會往反方向錯開（ev），筆直飛才會被打中。 */
const foes = new (class {
  constructor() {
    this.list = [];
    this.bolts = [];
    this.lock = null;
    this.a = 1;
    this.q = new THREE.Quaternion();
    this.o = new V3();
    this.ship = new V3();
    this.ev = new V3();
    this.pc = new V3();
    this.next = 1.5;
    this.wave = 0;
    this.heavy = false;
    this.gap = 0;
    this.warn = 0;
    this.chain = 0;
    this.ct = 0;
    this.mult = 1;
    this.calm = 9;
    this.bub = 0;
    this.id = 0;
    this.lastC = 0.5;
    this.i = new THREE.Quaternion();
    this.x = new V3();
    this.y = new V3();
    this.z = new V3();
    this.m = new THREE.Matrix4();
    this.s = new V3();
    this.r = new THREE.Quaternion();
    this.e = new THREE.Euler();
    ship.shield = 1;
    const mat = (() => {
      const S = ship.u;
      return new THREE.ShaderMaterial({
        uniforms: {
          uSunW: S.uSunW,
          uSunC: S.uSunC,
          uFill: S.uFill,
          uFd: S.uFd,
          uTime: S.uTime,
          tS0: S.tS0,
          tS1: S.tS1,
          uSkyM: S.uSkyM,
          uC0: S.uC0,
          uGnd: S.uGnd,
          uGlow: S.uGlow,
          uAirC: S.uAirC,
          uE: S.uE,
          tSh: { value: null },
          uShOn: { value: 0 },
        },
        side: THREE.DoubleSide,
        transparent: true,
        vertexShader: `attribute float aM,aJ;attribute vec4 aP;attribute vec3 aQ;varying float vM,vH;varying vec3 vO,vW,vQ;vec3 rx(vec3 p,vec3 c,float a){p-=c;float s=sin(a),k=cos(a);return vec3(p.x,p.y*k-p.z*s,p.y*s+p.z*k)+c;}
    void main(){vM=aM;vO=position;vH=aP.w;vQ=aQ;vec3 p=position;if(aJ>.5&&aJ<1.5)p=rx(p,vec3(-.066,.050,0.),aP.x);else if(aJ>1.5&&aJ<2.5)p=rx(p,vec3(.066,.050,0.),aP.y);else if(aJ>2.5)p=rx(p,vec3(aJ<3.5?-.024:.024,-.012,0.),aP.z*(aJ<3.5?1.:.72));
    vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);vW=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `/*@glsl foe.frag*/`,
      });
    })();
    this.jet = this.make(8, mat, (add, L, on) => {
      const H = PI / 2; // 攔截機：前掠的鉤爪翼夾著一根尖喙
      L(
        0,
        [
          [-0.05, 0.011, 0.01],
          [-0.02, 0.018, 0.014],
          [0.028, 0.013, 0.01],
          [0.08, 0.003, 0.003],
        ],
        0,
        0,
        0,
        -H,
      );
      L(
        4,
        [
          [-0.02, 0.008, 0.004],
          [0.04, 0.004, 0.002],
        ],
        0,
        0.012,
        0,
        -H - 0.05,
      );
      L(
        1,
        [
          [-0.058, 0.015, 0.012],
          [-0.03, 0.019, 0.015],
        ],
        0,
        0,
        0,
        -H,
      );
      for (const s of [-1, 1]) {
        L(
          0,
          [
            [0, 0.0045, 0.026, 0.3, 0, 0.012],
            [0.04, 0.0032, 0.021, 0.3, 0, -0.002],
            [0.076, 0.0022, 0.013, 0.3, 0, -0.034],
            [0.092, 0.0008, 0.004, 0.3, 0, -0.078],
          ],
          s * 0.012,
          0.002,
          0.006,
          0,
          0,
          -s * (H + 0.16),
        );
        L(
          4,
          [
            [0.034, 0.005, 0.006, 0.3, 0, -0.024],
            [0.074, 0.0034, 0.004, 0.3, 0, -0.05],
          ],
          s * 0.012,
          0.003,
          0.006,
          0,
          0,
          -s * (H + 0.16),
        );
        L(
          1,
          [
            [0, 0.0022, 0.016, 0.3, 0, 0.006],
            [0.034, 0.001, 0.006, 0.3, 0, 0.026],
          ],
          s * 0.013,
          0.006,
          0.026,
          0,
          0,
          -s * 0.5,
        );
        add(new THREE.CylinderGeometry(0.0062, 0.0078, 0.03, 8), 1, s * 0.022, -0.003, 0.046, H);
        add(new THREE.CircleGeometry(0.0058, 10), 2, s * 0.022, -0.003, 0.0615);
        add(new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 6), 1, s * 0.03, -0.004, -0.036, H);
      }
      add(new THREE.BoxGeometry(0.018, 0.004, 0.01), 3, 0, 0.0085, -0.048, 0.25);
      add(new THREE.OctahedronGeometry(0.0048), 3, 0, -0.004, -0.074);
    });
    this.mech = this.make(3, mat, (add, L, on) => {
      // 敵方機甲：駝背、沒有頭，單眼縫開在胸口，肩上兩片角翼
      on(0);
      L(1, [
        [-0.03, 0.016, 0.013],
        [0.004, 0.022, 0.017],
      ]);
      L(0, [
        [0.0, 0.026, 0.022, 0.4, 0, 0.002],
        [0.04, 0.05, 0.036, 0.4, 0, 0.004],
        [0.078, 0.044, 0.032, 0.4, 0, -0.002],
        [0.094, 0.02, 0.016, 0.4, 0, -0.01],
      ]);
      L(
        4,
        [
          [0.012, 0.012, 0.006],
          [0.04, 0.017, 0.006],
        ],
        0,
        0,
        -0.03,
        -0.12,
      );
      add(new THREE.BoxGeometry(0.052, 0.0068, 0.01), 3, 0, 0.066, -0.0345, -0.1);
      L(
        1,
        [
          [0.052, 0.034, 0.006],
          [0.08, 0.03, 0.006],
        ],
        0,
        0,
        -0.029,
        -0.06,
      );
      for (const s of [-1, 1]) {
        L(
          0,
          [
            [0, 0.005, 0.024, 0.3],
            [0.05, 0.004, 0.016, 0.3, s * 0.006, 0.01],
            [0.1, 0.001, 0.004, 0.3, s * 0.02, 0.034],
          ],
          s * 0.05,
          0.078,
          0.006,
          0,
          0,
          -s * 0.38,
        );
        L(
          1,
          [
            [0, 0.011, 0.012],
            [0.05, 0.008, 0.01],
          ],
          s * 0.022,
          0.036,
          0.036,
          0.5,
        );
        add(new THREE.CylinderGeometry(0.009, 0.012, 0.024, 10), 1, s * 0.022, 0.03, 0.05, 0.9);
        add(new THREE.CircleGeometry(0.0095, 10), 2, s * 0.022, 0.0225, 0.0595, 0.9 + PI / 2 + PI);
      }
      on(1);
      L(
        0,
        [
          [-0.03, 0.022, 0.024, 0.4],
          [0.004, 0.027, 0.029, 0.4],
          [0.024, 0.016, 0.018, 0.4],
        ],
        -0.072,
        0.05,
        0,
      );
      L(
        1,
        [
          [-0.078, 0.009, 0.01],
          [-0.02, 0.011, 0.012],
        ],
        -0.07,
        0.05,
        0,
      );
      L(
        0,
        [
          [-0.13, 0.012, 0.013],
          [-0.066, 0.017, 0.019],
        ],
        -0.07,
        0.05,
        0,
      );
      add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.06, 10), 1, -0.07, -0.106, 0);
      add(new THREE.CylinderGeometry(0.0068, 0.0068, 0.004, 10), 3, -0.07, -0.137, 0); // 左臂整支是砲
      on(2);
      L(
        0,
        [
          [-0.03, 0.022, 0.024, 0.4],
          [0.004, 0.027, 0.029, 0.4],
          [0.024, 0.016, 0.018, 0.4],
        ],
        0.072,
        0.05,
        0,
      );
      L(
        1,
        [
          [-0.078, 0.009, 0.01],
          [-0.02, 0.011, 0.012],
        ],
        0.07,
        0.05,
        0,
      );
      L(
        0,
        [
          [-0.104, 0.013, 0.015],
          [-0.066, 0.016, 0.018],
        ],
        0.07,
        0.05,
        0,
      );
      L(
        4,
        [
          [-0.25, 0.0008, 0.003, 0.3, 0, -0.016],
          [-0.19, 0.0035, 0.014, 0.3, 0, -0.004],
          [-0.1, 0.005, 0.013, 0.3],
        ],
        0.07,
        0.05,
        0,
      );
      L(
        3,
        [
          [-0.246, 0.0012, 0.0016, 0.3, 0, -0.0185],
          [-0.11, 0.0014, 0.0018, 0.3, 0, -0.0145],
        ],
        0.07,
        0.05,
        0,
      ); // 右臂是一把斬刃
      for (const s of [-1, 1]) {
        on(s < 0 ? 3 : 4);
        const x = s * 0.026;
        L(
          0,
          [
            [-0.056, 0.013, 0.016],
            [-0.01, 0.018, 0.021],
            [0.004, 0.012, 0.014],
          ],
          x,
          -0.012,
          0,
          0.42,
        );
        L(
          1,
          [
            [-0.052, 0.008, 0.009],
            [0, 0.009, 0.01],
          ],
          x,
          -0.06,
          -0.022,
          -0.62,
        );
        L(
          0,
          [
            [-0.05, 0.013, 0.013],
            [-0.012, 0.015, 0.018],
          ],
          x,
          -0.06,
          -0.018,
          -0.62,
        );
        L(
          1,
          [
            [-0.012, 0.012, 0.028, 0.4, 0, -0.008],
            [0, 0.009, 0.012],
          ],
          x,
          -0.108,
          0.012,
        );
      }
    });
    // 敵彈：拉長的亮梭
    const bg = new THREE.OctahedronGeometry(1, 1);
    bg.scale(0.009, 0.009, 0.07);
    this.bm = new THREE.InstancedMesh(
      bg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec3 vN,vV;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),vV));gl_FragColor=vec4(mix(vec3(1.6,.34,.06),vec3(4.2,2.6,1.2),f*f),1.);}`,
      }),
      40,
    );
    this.bm.count = 0;
    this.bm.frustumCulled = false;
    this.bm.renderOrder = 6;
    scene.add(this.bm);
    // 護盾：被打中時在艦身外亮一下
    this.shell = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 20),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uA: { value: 0 }, uH: { value: new V3(0, 0, -1) }, uC: { value: new V3(1, 1, 1) }, uTime: U.uTime },
        vertexShader: `varying vec3 vO,vN,vV;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `precision highp float;varying vec3 vO,vN,vV;uniform vec3 uH,uC;uniform float uA,uTime;${NOISE}void main(){float f=1.-abs(dot(normalize(vN),vV)),d=acos(clamp(dot(normalize(vO),uH),-1.,1.)),r=(1.-uA)*2.6,w=exp(-pow((d-r)*4.,2.)),n=vn(vO*9.+uTime);gl_FragColor=vec4(uC*(pow(f,3.2)*.26+w*(.16+.5*n))*uA,1.);}`,
      }),
    );
    this.shell.visible = false;
    this.shell.renderOrder = 7;
    this.shell.scale.set(0.15, 0.12, 0.24);
    ship.g.add(this.shell);
    // 光刃砍中敵人時的刀光
    this.cut = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uH: { value: 0 } },
        vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 q;uniform float uH;void main(){float x=q.x*.5+.5,y=q.y+.42*(1.-q.x*q.x)-.25,w=.16*(1.-q.x*q.x),a=step(x,uH)*exp((x-uH)*2.6)*smoothstep(1.7,1.,uH);float e=exp(-pow(y/(w*.22+.004),2.)),g=smoothstep(w,0.,abs(y-.05))*.35;gl_FragColor=vec4((vec3(2.,3.2,3.)*e+vec3(.2,1.5,1.3)*g)*a*smoothstep(1.,.8,abs(q.x)),1.);}`,
      }),
    );
    this.cut.visible = false;
    this.cut.renderOrder = 7;
    scene.add(this.cut);
    this.cutT = 9;
  }
  make(n, mat, build) {
    const P = [],
      M = [],
      J = [],
      m4 = new THREE.Matrix4(),
      e = new THREE.Euler(),
      q = new THREE.Quaternion(),
      v = new V3(),
      one = new V3(1, 1, 1);
    let j = 0;
    const add = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      if (g.index) g = g.toNonIndexed();
      m4.compose(new V3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one);
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(m4);
        P.push(v.x, v.y, v.z);
        M.push(m);
        J.push(j);
      }
    };
    build(
      add,
      (m, S, ...a) => add(mecha.loft(S), m, ...a),
      i => (j = i),
    );
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 1));
    g.setAttribute('aJ', new THREE.Float32BufferAttribute(J, 1));
    for (const [k, s] of [
      ['aP', 4],
      ['aQ', 3],
    ])
      g.setAttribute(
        k,
        new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage),
      );
    const o = new THREE.InstancedMesh(g, mat, n);
    o.count = 0;
    o.frustumCulled = false;
    o.renderOrder = 4.7;
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(o);
    return o;
  }

  /* ── 座標 ── */
  out(p, o = new V3()) {
    return o.copy(p).multiplyScalar(this.a).applyQuaternion(this.q).add(this.o);
  } // 戰場 → 渲染座標
  into(p, o = new V3()) {
    return o.copy(p).sub(this.o).applyQuaternion(this.i).divideScalar(this.a);
  }

  /* ── 出場與撤退 ── */
  get on() {
    return !!store.s.foes && Q.get('foes') !== '0';
  }
  allow() {
    return (
      this.on &&
      univ.focus &&
      game.mode === 'play' &&
      (rig.mode === 'orbit' || rig.mode === 'flight' || rig.mode === 'dock') &&
      !bench.on &&
      guide.i < 0 &&
      !ui.title
    );
  }

  cap() {
    return GFX === QUALITY.low ? 3 : GFX === QUALITY.mid ? 4 : 5;
  }
  add(kind, pos, slot) {
    const m = kind === 'mech',
      o = {
        id: ++this.id,
        kind,
        hp: m ? 340 : 100,
        max: m ? 340 : 100,
        p: pos.clone(),
        v: new V3(0, 0, 2),
        w: new V3(),
        st: 'enter',
        t: 0,
        cd: rnd(1.2, 3) + slot * 0.7,
        ph: rnd(0, TAU),
        sp: rnd(0.75, 1.1) * (Math.random() < 0.5 ? -1 : 1),
        slot,
        hit: 0,
        chg: 0,
        ice: 0,
        stag: 0,
        dg: 0,
        dc: 1,
        seen: 0,
        n: 0,
        side: slot % 2 ? 1 : -1,
        fw: new V3(0, 0, 1),
        up: new V3(0, 1, 0),
        ld: 0,
        arm: 0,
        sx: 0,
        sy: 0,
        sr: 0,
        vis: false,
        s0: pos.clone(),
      };
    this.out(o.p, o.w);
    this.list.push(o);
    return o;
  }
  call(heavy) {
    const s = Math.random() < 0.5 ? -1 : 1,
      n = heavy === 'only' ? 0 : Math.min(this.cap(), 3 + (this.wave >> 1)),
      S = new V3(s * (1.6 + this.hw * 3), rnd(0.7, 1.5), -7);
    for (let i = 0; i < n; i++)
      this.add(
        'jet',
        S.clone().add(new V3((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.36, i * 0.05, -Math.ceil(i / 2) * 0.36)),
        i,
      );
    if (heavy)
      for (let i = 0; i < (this.wave > 3 && GFX !== QUALITY.low ? 2 : 1); i++)
        this.add('mech', new V3(-s * (1.2 + this.hw * 2) + i * 0.6, 1.4, -6.5), i);
    if (heavy) this.heavy = true;
    this.wave++;
    this.gap = 1.6;
    sfx.play('jump', { offset: 0.86, rate: 1.3, gain: 0.28 });
    hud.tip(
      this.wave === 1 && !store.s.down ? '敵方攔截機來了，對準它們開火' : heavy ? '敵方機甲接近' : '敵方攔截機接近',
    );
  }
  clear() {
    this.list.length = this.bolts.length = 0;
    this.lock = null;
    this.warn = 0;
  }
  leave() {
    for (const o of this.list)
      if (o.st !== 'gone') {
        o.st = 'gone';
        o.t = 0;
        o.chg = 0;
      }
    this.bolts.length = 0;
  }
  set(on) {
    store.s.foes = on ? 1 : 0;
    store.mark = '';
    if (!on) {
      this.clear();
      ship.shield = 1;
      ship.stun = 0;
      this.chain = 0;
      this.mult = 1;
    }
  }

  /* ── 傷害 ── */
  /* 準心附近有沒有敵人：用上一幀算好的螢幕位置。滑鼠最準；手機的開火鍵只能打畫面中央，所以範圍放大，
    軌道上幾乎整個畫面都吸得到（那時轉不了頭）。已經鎖定的那架優先，才不會跳來跳去 */
  find(x, y, k = 1) {
    const btn = !input.down || input.aim,
      R =
        (input.touch
          ? btn
            ? rig.mode === 'flight'
              ? 86
              : Math.max(70, Math.min(innerWidth, innerHeight) * 0.36)
            : 44
          : 28) *
        TUNE.lock *
        k;
    let b = null,
      m = 1e9;
    for (const o of this.list) {
      if (!o.vis || o.st === 'gone') continue;
      const d = Math.hypot(o.sx - x, o.sy - y) - o.sr,
        q = o === this.lock ? d - 30 : d;
      if (d < R && q < m) {
        m = q;
        b = o;
      }
    }
    return b;
  }
  live(o) {
    return o && o.hp > 0 && this.list.includes(o);
  }
  // 追蹤中的目標沒了就換下一架，都沒有就飛往最後的位置
  chase(o, last) {
    if (!this.live(o.f)) {
      const n = this.list
        .filter(f => f.vis && f.st !== 'gone')
        .sort((a, b) => a.w.distanceTo(last) - b.w.distanceTo(last))[0];
      if (n && n.w.distanceTo(last) < this.a * 1.6) o.f = n;
    }
    if (this.live(o.f)) last.copy(o.f.w);
    return last;
  }
  hurt(o, d) {
    if (!this.live(o) || o.st === 'gone') return;
    d *= this.mult * TUNE.damage * (o.ice > 0 ? 1.7 : 1) * (o.stag > 0 ? 1.5 : 1);
    o.hp -= d;
    o.hit = Math.max(o.hit, Math.min(1, 0.16 + d / 60));
    o.stung = 0.5;
    if (o.hp <= 0) this.kill(o);
  }
  boom(w, r, d, vis = 1) {
    for (const o of [...this.list]) {
      const l = o.w.distanceTo(w);
      if (l < r + 0.08 * this.a) this.hurt(o, d * clamp(1.35 - l / r, 0.35, 1));
    }
    if (vis) this.pop(w, vis);
  }
  targets(f) {
    return this.list.filter(o => o.vis && o.st !== 'gone').sort((a, b) => (b === f) - (a === f));
  }
  // 打在地面的爆炸也會掃到低空的敵人
  blast(w, h) {
    if (this.list.length) this.boom(w, h.st.r * 1.5, h.base * 50 + 30, 0);
  }
  // 同上，但線段是戰場座標：飛行中射出的東西要跟著玩家的速度走，才追得上敵人
  cross(A, B, r, d, set) {
    return this.sweep(this.out(A), this.out(B), r * this.a, d, set);
  }
  // 沿線貫穿；set 記住這一發打過誰
  sweep(A, B, r, d, set) {
    const X = this.x.subVectors(B, A),
      L = X.lengthSq() || 1e-9;
    for (const o of [...this.list]) {
      if (set.has(o)) continue;
      const t = clamp(this.y.subVectors(o.w, A).dot(X) / L, 0, 1);
      if (this.y.copy(A).addScaledVector(X, t).distanceTo(o.w) < r) {
        set.add(o);
        const w = o.w.clone();
        this.hurt(o, d);
        this.sparks(w, 14);
      }
    }
  }
  sparks(w, n, c = [4.6, 2.4, 0.8]) {
    const a = this.a;
    for (let i = n * TUNE.parts; i > 0; i--) {
      const d = rvec(rnd(0.4, 2.2) * a);
      parts.emit(K.SPARK, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.2, 0.7), rnd(0.004, 0.009) * a, ...c);
    }
  }
  pop(w, s = 1) {
    const a = this.a * s,
      q = TUNE.parts;
    this.sparks(w, 46 * Math.min(1.6, s));
    for (let i = 0; i < 14 * q; i++) {
      const d = rvec(rnd(0.1, 0.9) * a),
        j = rvec(0.05 * a);
      parts.emit(
        K.FIRE,
        w.x + j.x,
        w.y + j.y,
        w.z + j.z,
        d.x,
        d.y,
        d.z,
        rnd(0.3, 0.8),
        rnd(0.05, 0.12) * a,
        3.2,
        1.5,
        0.5,
      );
    }
    for (let i = 0; i < 7 * q; i++) {
      const d = rvec(rnd(0.05, 0.4) * a);
      parts.emit(K.SMOKE, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.7, 1.7), rnd(0.06, 0.12) * a, 0.07, 0.06, 0.055);
    }
    parts.emit(K.GLOW, w.x, w.y, w.z, 0, 0, 0, 0.18, 0.36 * a, 2, 1, 0.4);
  }
  kill(o) {
    const i = this.list.indexOf(o),
      big = o.kind === 'mech';
    if (i < 0) return;
    this.list.splice(i, 1);
    o.hp = 0;
    if (this.lock === o) this.lock = null;
    const w = o.w,
      a = this.a,
      v = o.v.clone().multiplyScalar(a).applyQuaternion(this.q);
    this.pop(w, big ? 1.7 : 1);
    for (let k = 0; k < (big ? 16 : 9); k++)
      rocks.emit(w, rvec(rnd(0.3, 1.1) * a).addScaledVector(v, 0.5), rnd(0.008, 0.026) * a, 1, k < 3); // 殘骸帶著火掉下去，砸到地面也會留下傷痕
    this.chain = this.ct > 0 ? this.chain + 1 : 1;
    this.ct = 10;
    this.mult = Math.min(2, 1 + 0.15 * this.chain);
    const s = store.s;
    s.down++;
    s.chain = Math.max(s.chain, this.chain);
    ship.shield = Math.min(1, ship.shield + (big ? 0.6 : 0.35));
    this.calm = 9;
    fx.punch(big ? 0.7 : 0.4, big ? 0.11 : 0.06, big ? 0.16 : 0.07, [1, 0.75, 0.5]);
    sfx.play('missile', {
      gain: big ? 1.1 : 0.8,
      rate: big ? 0.75 : 1.25,
      pan: clamp((o.sx / innerWidth) * 2 - 1, -1, 1) * 0.7,
      prio: true,
    });
    buzz(big ? [20, 20, 50] : [12, 14, 24]);
    if (!this.list.some(f => f.st !== 'gone')) {
      ship.shield = 1;
      this.next = rnd(15, 22) / Math.sqrt(Math.max(0.2, TUNE.foe));
      if (this.wave) hud.tip('敵方小隊全滅');
    }
  }

  /* ── 打到玩家 ── */
  strike(d, from) {
    if (flight.inv > 0 || ship.stun > 0 || blade.act?.foe || game.mode !== 'play') return false;
    const l = this.y.copy(from).sub(this.ship),
      s = l.x >= 0 ? 1 : -1,
      S = this.shell.material.uniforms;
    this.calm = 0;
    ship.shield = Math.max(0, ship.shield - d * TUNE.foe);
    this.bub = 1;
    S.uH.value.copy(l).applyQuaternion(this.q).applyQuaternion(this.r.copy(ship.g.quaternion).invert()).normalize();
    motion.play('hit', s);
    fx.punch(0.5, 0.02, cockpit.k > 0.5 ? 0.03 : 0.012, [1, 0.62, 0.4]);
    sfx.play('shield', { gain: 0.7, rate: lerp(0.8, 1.15, ship.shield), pan: s * 0.5, prio: true });
    buzz([26, 20, 14]);
    if (ship.shield <= 0) {
      ship.stun = 3;
      this.bub = 1.6;
      input.down = false;
      input.aim = false;
      fx.punch(0.8, 0.12, 0.2, [1, 0.5, 0.3]);
      sfx.play('shield', { gain: 1, rate: 0.5, prio: true });
      sfx.play('missile', { gain: 0.5, rate: 0.8 });
      buzz([60, 40, 90]);
      hud.tip('護盾耗盡，系統重啟中');
      this.pop(ship.g.position, 0.5);
    }
    return true;
  }
  shoot(o, big) {
    if (this.bolts.length >= 40) return;
    const p = o.p.clone().addScaledVector(o.fw, big ? 0.14 : 0.08),
      v = this.ship
        .clone()
        .add(rvec(big ? 0.03 : 0.055))
        .sub(p)
        .normalize()
        .multiplyScalar(big ? 2.5 : 2.9);
    this.bolts.push({ p, v, t: 0, big, d: big ? 0.18 : 0.09 });
    sfx.play('bolt', { gain: big ? 0.5 : 0.32, rate: big ? 0.7 : 1.1, pan: clamp(o.p.x * 0.6, -1, 1) });
  }

  /* ── 敵人的腦 ── */
  // 同時最多兩架進攻，而且前後錯開，玩家才看得清楚是誰要打自己
  token() {
    return (
      this.gap <= 0 &&
      ship.stun <= 0 &&
      flight.inv <= 0 &&
      this.list.filter(o => o.st === 'attack' || o.st === 'aim' || o.st === 'rush').length < 2
    );
  }
  go(o, t, sp, ac, dt) {
    const d = this.x.subVectors(t, o.p),
      l = d.length() || 1;
    d.multiplyScalar((sp * Math.min(1, l / 0.35)) / l).sub(o.v);
    const m = d.length(),
      k = ac * dt;
    if (m > k) d.multiplyScalar(k / m);
    o.v.add(d);
  }
  think(o, dt) {
    const W = this.hw,
      Z = this.dz,
      t = (o.t += dt),
      T = this.z,
      mech = o.kind === 'mech';
    o.cd -= dt;
    o.dc -= dt;
    o.stung = Math.max(0, (o.stung || 0) - dt);
    o.seen = o === this.lock ? o.seen + dt : Math.max(0, o.seen - dt * 2);
    switch (o.st) {
      case 'enter':
        T.set(
          (o.slot % 2 ? 1 : -1) * Math.ceil(o.slot / 2) * Math.min(0.36, W * 0.55) * (mech ? 1.6 : 1),
          0.3 + o.slot * 0.06 + (mech ? 0.1 : 0),
          -Z - 0.5,
        );
        this.go(o, T, 4.6, 7, dt);
        if (o.p.distanceTo(T) < 0.45 || t > 4) {
          o.st = 'hold';
          o.t = 0;
        }
        break;
      case 'hold':
        if (mech) {
          T.set(
            Math.sin(t * 0.75 + o.ph) * W * 0.75,
            0.1 + 0.16 * Math.sin(t * 1.1 + o.ph),
            -Z * 0.95 - 0.25 * Math.sin(t * 0.4),
          );
          this.go(o, T, 1.3, 3.4, dt);
          // 被瞄準太久就側閃
          if ((o.seen > 0.55 || o.stung > 0) && o.dc <= 0) {
            o.dc = 2.6;
            o.dg = 0.34;
            const s = o.p.x > 0 ? -1 : 1;
            o.v.x += s * 2.5;
            o.v.y += rnd(-0.4, 0.6);
            sfx.play('dash', { gain: 0.22, rate: 1.5 });
          }
        } else {
          const f = o.ph + t * o.sp * 1.15;
          T.set(Math.cos(f) * W * 1.05, 0.14 + Math.sin(f * 1.31 + o.slot) * this.hh, -Z + Math.sin(f) * 0.62);
          this.go(o, T, 1.75, 4.2, dt);
          if (o.stung > 0.4 && o.dc <= 0) {
            o.dc = 1.7;
            o.v.addScaledVector(rvec(1), 1.5);
            o.dg = 0.4;
          }
        }
        if (o.cd <= 0 && this.token()) {
          this.gap = 1.7 / Math.max(0.3, TUNE.foe);
          o.t = 0;
          o.n = 0;
          o.st = mech ? (Math.random() < 0.45 ? 'rush' : 'aim') : 'attack';
          o.side = o.p.x >= 0 ? 1 : -1;
          if (o.st !== 'rush') sfx.play('warn', { gain: 0.3, pan: clamp(o.p.x, -1, 1) });
          else sfx.play('morph', { gain: 0.3, rate: 1.6 });
        }
        break;
      // 攔截機：轉頭對準（機首亮起 0.75 秒）→ 俯衝連發三發 → 從玩家身邊掠過 → 繞回前方
      case 'attack':
        T.set(o.side * W * 0.45, 0.22, -1.15);
        this.go(o, T, t < 0.5 ? 0.6 : 1.9, 4, dt);
        o.chg = sstep(0, 0.75, t);
        if (t > 0.8 + o.n * 0.13 && o.n < 3) {
          this.shoot(o);
          o.n++;
          if (o.n === 3) {
            o.st = 'pass';
            o.t = 0;
            o.chg = 0;
          }
        }
        break;
      case 'pass':
        T.set(o.side * (0.34 + W * 0.25), 0.24, 1.1);
        this.go(o, T, 3.6, 8, dt);
        if (o.p.z > 0.35 || t > 2) {
          o.st = 'loop';
          o.t = 0;
        }
        break;
      case 'loop':
        T.set(o.side * (W * 1.5 + 0.35), 0.55, -1.4);
        this.go(o, T, 3.4, 9, dt);
        if (o.p.z < -1 || t > 2.2) {
          o.st = 'hold';
          o.t = 0;
          o.cd = rnd(2.4, 4.6) / Math.max(0.3, TUNE.foe);
        }
        break;
      // 機甲：舉砲瞄準 1 秒，連開兩發重彈
      case 'aim':
        T.set(o.side * W * 0.5, 0.12, -Z * 0.9);
        this.go(o, T, 0.5, 3, dt);
        o.chg = sstep(0, 0.9, t);
        if (t > 1 + o.n * 0.32 && o.n < 2) {
          this.shoot(o, true);
          o.n++;
          o.v.z -= 0.5;
        }
        if (t > 1.75) {
          o.st = 'hold';
          o.t = 0;
          o.chg = 0;
          o.cd = rnd(2.6, 4.4) / Math.max(0.3, TUNE.foe);
        }
        break;
      // 機甲：往後一沉、亮刃，再衝上來砍。這一刀被閃掉就會露出破綻
      case 'rush':
        if (t < 0.75) {
          T.copy(o.p).setZ(-Z - 0.6);
          this.go(o, T, 1, 4, dt);
          o.chg = sstep(0, 0.7, t);
        } else {
          this.go(o, this.ship, 5, 17, dt);
          const l = o.p.distanceTo(this.ship);
          if (l < 0.3) {
            if (flight.inv > 0 || blade.act) {
              o.stag = 1.7;
              sfx.play('blade', { gain: 0.4, rate: 1.3 });
              hud.tip('閃過了，趁現在反擊');
            } else {
              this.strike(0.3, o.p);
              sfx.play('blade', { gain: 0.8, rate: 0.8 });
            }
            o.st = 'back';
            o.t = 0;
            o.chg = 0;
            o.v.set(o.side * 1.2, 0.7, -2.2);
          } else if (t > 2.3 || o.p.z > 0.1) {
            o.st = 'back';
            o.t = 0;
            o.chg = 0;
          }
        }
        break;
      case 'back':
        if (o.stag <= 0) {
          T.set(o.side * W * 0.7, 0.2, -Z);
          this.go(o, T, 1.7, 5, dt);
        } else o.v.multiplyScalar(Math.exp(-dt * 2.2));
        if (t > 1.2 && o.stag <= 0) {
          o.st = 'hold';
          o.t = 0;
          o.cd = rnd(2.4, 4);
        }
        break;
      case 'gone':
        T.set(o.side * 6, 3.5, -9);
        this.go(o, T, 6, 6, dt);
        if (t > 2.2) o.hp = 0;
    }
  }
  move(o, dt) {
    if (o.ice > 0) {
      o.ice -= dt;
      o.chg = 0;
      o.v.multiplyScalar(Math.exp(-dt * 3));
      if (o.st === 'attack' || o.st === 'aim' || o.st === 'rush') {
        o.st = 'hold';
        o.t = 0;
        o.cd = 2;
      }
    } else {
      const s = o.stag > 0;
      if (s) o.stag -= dt;
      this.think(o, dt);
    }
    // 彼此保持距離
    for (const f of this.list)
      if (f !== o && f.st !== 'gone') {
        const d = this.x.subVectors(o.p, f.p),
          l = d.length(),
          m = 0.4;
        if (l < m && l > 1e-4) o.v.addScaledVector(d, ((m - l) / l) * dt * 7);
      }
    // 黑洞與反物質會把敵人吸進去
    for (const w of wells) {
      const d = this.x.subVectors(w.p, o.w),
        l = d.length(),
        R = Math.max(1.35 * this.a, 0.5);
      if (l < Math.max(0.13 * this.a, 0.05)) {
        this.hurt(o, 900);
        return;
      }
      if (l < R) {
        d.applyQuaternion(this.i).divideScalar(l);
        o.v.multiplyScalar(Math.exp(-dt * 2.5));
        o.v.addScaledVector(d, dt * (9 + 5 * (1 - l / R)));
      }
    }
    o.dg = Math.max(0, o.dg - dt);
    o.p.addScaledVector(o.v, dt);
    this.out(o.p, o.w);
    // 不鑽進地裡，也不擋在鏡頭正前方
    const r = o.w.length(),
      lo = lerp(1.035, 1.13, sstep(0.1, 1, this.a));
    if (r < lo && univ.focus) {
      o.w.multiplyScalar(Math.max(lo - 0.012, lerp(r, lo, 1 - Math.exp(-dt * 14))) / r);
      this.into(o.w, o.p);
    }
    if (o.p.z > -0.75 && o.p.z < 0.3 && o.st !== 'rush') {
      const l = Math.hypot(o.p.x, o.p.y),
        m = 0.3;
      if (l < m) o.p.x += (o.p.x >= 0 ? 1 : -1) * (m - l) * Math.min(1, dt * 9);
    }
  }
  pose(o, dt) {
    const mech = o.kind === 'mech',
      k = n => 1 - Math.exp(-dt * n),
      nf = rig.mode === 'flight' ? clamp(rig.nf || 0, 0, 1.6) : 0,
      f = this.x,
      T = this.y;
    // 朝向：進攻時盯著玩家，其他時候朝自己飛的方向（跟著玩家往前衝時機頭朝前）
    if (mech || o.st === 'attack') {
      f.subVectors(this.ship, o.p).normalize();
      if (o.st === 'gone') f.copy(o.v).normalize();
    } else {
      f.copy(o.v);
      f.z -= nf * 2.4;
      if (f.lengthSq() < 0.01) f.copy(o.fw);
      f.normalize();
    }
    if (o.ice <= 0 && o.stag <= 0) {
      T.copy(o.fw);
      o.fw.lerp(f, k(mech ? 6 : 5)).normalize();
      const lat = T.cross(o.fw).y;
      o.ld += (clamp((-lat / Math.max(dt, 1e-3)) * 0.32 + (mech ? o.v.x * 0.18 : 0), -1.3, 1.3) - o.ld) * k(5);
    } else if (o.stag > 0) {
      o.ld += dt * 1.2;
    }
    o.hit = Math.max(0, o.hit - dt * 6);
    const a1 = mech ? (o.st === 'aim' || (o.st === 'hold' && o.cd < 0.4) ? 1.5 : 0.35) : 0;
    o.arm += (a1 - o.arm) * k(7);
    o.sw =
      (o.sw || 0) +
      ((o.st === 'rush' ? (o.t < 0.75 ? 2.5 : -0.4) : 0.25) - (o.sw || 0)) * k(o.st === 'rush' && o.t > 0.75 ? 22 : 8);
    o.lg =
      (o.lg || 0) +
      (clamp(-o.v.length() * 0.22 - nf * 0.5, -1.1, 0) * (o.v.dot(o.fw) > 0 || nf > 0.2 ? 1 : -0.5) - (o.lg || 0)) *
        k(5);
    if (dt > 0) {
      const w = o.w,
        A = this.a;
      if ((!mech && o.ice <= 0) || (o.st === 'rush' && o.t > 0.75)) {
        const b = this.z
            .copy(o.fw)
            .multiplyScalar(-0.068 * A)
            .applyQuaternion(this.q)
            .add(w),
          l = o.tr || (o.tr = b.clone()),
          d = l.distanceTo(b),
          n = d > 0.6 * A ? 1 : Math.min(5, Math.ceil(d / (0.016 * A)));
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          parts.emit(
            K.MOTE,
            lerp(l.x, b.x, t),
            lerp(l.y, b.y, t),
            lerp(l.z, b.z, t),
            0,
            0,
            0,
            rnd(0.14, 0.26),
            rnd(0.011, 0.015) * A,
            1.5,
            0.5,
            0.14,
          );
        }
        l.copy(b);
      } else o.tr = null;
      if (o.hp < o.max * 0.45 && Math.random() < dt * 20) {
        const j = rvec(0.1 * A);
        parts.emit(K.SMOKE, w.x, w.y, w.z, j.x, j.y, j.z, rnd(0.4, 1), rnd(0.03, 0.05) * A, 0.08, 0.07, 0.065);
      }
      if (o.ice > 0 && Math.random() < dt * 14) {
        const j = rvec(0.1 * A);
        parts.emit(K.MOTE, w.x + j.x, w.y + j.y, w.z + j.z, j.x, j.y, j.z, rnd(0.3, 0.7), 0.006 * A, 0.5, 1.2, 1.7);
      }
      if (o.stag > 0 && Math.random() < dt * 22) this.sparks(w, 2);
    }
  }
  draw() {
    for (const [M, kind, s] of [
      [this.jet, 'jet', 1],
      [this.mech, 'mech', 1.12],
    ]) {
      const P = M.geometry.attributes.aP,
        Q3 = M.geometry.attributes.aQ;
      let n = 0;
      for (const o of this.list) {
        if (o.kind !== kind || n >= P.count) continue;
        const z = this.z.copy(o.fw).negate(),
          x = this.x.set(0, 1, 0).cross(z).normalize(),
          y = this.y.crossVectors(z, x);
        this.m.makeBasis(x, y, z);
        this.r
          .setFromRotationMatrix(this.m)
          .multiply(
            this.pq.setFromEuler(
              this.e.set(
                kind === 'mech' ? -0.1 - 0.25 * clamp(o.v.dot(o.fw), 0, 1) : 0,
                o.stag > 0 ? o.stag * 2.5 : 0,
                -o.ld,
              ),
            ),
          )
          .premultiply(this.q);
        this.m.compose(o.w, this.r, this.s.setScalar(this.a * s * (o.st === 'gone' ? 1 - sstep(1.4, 2.2, o.t) : 1)));
        M.setMatrixAt(n, this.m);
        P.setXYZW(n, o.arm, o.sw || 0, o.lg || 0, o.hit);
        Q3.setXYZ(n, o.chg, clamp(o.ice * 2, 0, 1), 1 - clamp((o.hp / o.max) * 1.4, 0, 1));
        n++;
      }
      M.count = n;
      M.visible = n > 0;
      if (n) {
        M.instanceMatrix.needsUpdate = P.needsUpdate = Q3.needsUpdate = true;
      }
    }
    let n = 0;
    for (const b of this.bolts) {
      this.out(b.p, this.x);
      this.y.copy(b.v).applyQuaternion(this.q).normalize();
      this.r.setFromUnitVectors(this.z.set(0, 0, 1), this.y);
      this.bm.setMatrixAt(n++, this.m.compose(this.x, this.r, this.s.setScalar(this.a * (b.big ? 1.7 : 1))));
    }
    this.bm.count = n;
    this.bm.visible = n > 0;
    if (n) this.bm.instanceMatrix.needsUpdate = true;
  }
  pq = new THREE.Quaternion();

  /* ── 每幀 ── */
  update(dt, rd) {
    const f = univ.focus,
      R = rig;
    if (!f || R.mode === 'warp') {
      if (this.list.length || this.bolts.length) this.clear();
      this.at = null;
    } else if (this.at !== f) {
      this.at = f;
      this.clear();
      this.wave = 0;
      this.heavy = false;
      this.next = game.integrity < 85 ? 4 : 1.2;
    }
    this.a = ship.rs;
    const A = this.a,
      alt = camera.position.length() - 1,
      c = camera,
      ok = this.allow() && alt < 9;
    // 戰場跟著鏡頭走，方向慢半拍
    if (R.mode === 'flight' && f && this.pc.lengthSq() > 0.5)
      this.q.premultiply(
        this.r.setFromUnitVectors(this.y.copy(this.pc).normalize(), this.z.copy(c.position).normalize()),
      ); // 貼地飛時跟著星球弧度一起轉，敵人才不會越落越高
    this.q.slerp(c.quaternion, f && this.list.length ? 1 - Math.exp(-rd * (R.mode === 'flight' ? 1.5 : 2.4)) : 1);
    this.i.copy(this.q).invert();
    const D = this.x.subVectors(c.position, this.pc);
    this.pc.copy(c.position);
    this.o.copy(c.position);
    this.into(ship.g.position, this.ship);
    const e = this.ev;
    if (rd > 0) {
      if (R.mode === 'flight') e.set((R.yaw || 0) * 1.15 - (R.ns || 0) * 1.5, -(R.pit || 0) * 1.0, 0);
      else {
        D.applyQuaternion(this.r.copy(c.quaternion).invert()).multiplyScalar(-0.3 / rd / A);
        e.set(clamp(D.x, -2, 2), clamp(D.y, -2, 2), 0);
      }
    }
    const tV = Math.tan((FOV * PI) / 360);
    this.dz = R.mode === 'flight' ? 2.5 : clamp((alt / A) * 0.62, 1.7, 2.8);
    this.hw = tV * c.aspect * this.dz * 0.86;
    this.hh = Math.min(0.42, tV * this.dz * 0.42);
    // 護盾、失控、連殺倒數
    this.calm += dt;
    if (ship.stun > 0) {
      ship.stun = Math.max(0, ship.stun - dt);
      if (!ship.stun) {
        ship.shield = 0.6;
        flight.inv = 2.2;
        this.bub = 1;
        sfx.play('morph', { gain: 0.4, rate: 1.7, offset: 0.6 });
        buzz(20);
      }
    } else if (this.calm > 4 && ship.shield < 1) ship.shield = Math.min(1, ship.shield + dt * 0.22);
    if (this.ct > 0 && (this.ct -= dt) <= 0) {
      this.chain = 0;
      this.mult = 1;
    }
    // 派兵
    if (f) {
      if (!ok) {
        if (this.list.length) this.leave();
        if (game.mode !== 'play') {
          this.wave = 0;
          this.heavy = false;
          this.next = 1.2;
        }
      } else if (game.integrity <= 85) {
        const n = this.list.filter(o => o.st !== 'gone').length,
          h = game.integrity <= 55;
        if (!n && (this.next -= dt) <= 0) {
          this.next = 1.2;
          this.call(h);
        } else if (n && h && !this.heavy) this.call('only');
      }
    }
    this.gap -= dt;
    if (dt > 0) {
      for (const o of [...this.list]) {
        this.move(o, dt);
        if (o.hp > 0) this.pose(o, dt);
      }
      for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].hp <= 0) this.list.splice(i, 1);
      this.fly(dt);
    } else for (const o of this.list) this.out(o.p, o.w);
    this.warn = this.list.some(o => (o.st === 'attack' || o.st === 'aim' || o.st === 'rush') && o.chg > 0.05)
      ? 1
      : Math.max(0, this.warn - rd * 4);
    cockpit.u.uWarn.value = this.warn;
    // 螢幕位置：鎖定、準心與指示都用這一份
    const W = innerWidth,
      H = innerHeight,
      px = H / 2 / tV;
    for (const o of this.list) {
      const v = this.x.copy(o.w).project(c),
        d = o.w.distanceTo(c.position);
      o.sx = (v.x * 0.5 + 0.5) * W;
      o.sy = (0.5 - v.y * 0.5) * H;
      o.sr = (((o.kind === 'mech' ? 0.15 : 0.09) * A) / d) * px;
      const z = v.z < 1;
      o.back = !z;
      const L = this.y.subVectors(o.w, c.position).divideScalar(d),
        b = c.position.dot(L),
        hid = f && b < 0 && -b < d && c.position.lengthSq() - b * b < 0.98;
      o.vis = z && !hid && o.sx > -20 && o.sx < W + 20 && o.sy > -20 && o.sy < H + 20;
    }
    this.lock =
      game.mode === 'play' && !ui.on && !ui.title && (input.touch || input.over) && this.list.length
        ? this.find(...aimAt())
        : null;
    this.bub = Math.max(0, this.bub - rd * 2.4);
    const S = this.shell;
    S.visible = this.bub > 0 || flight.inv > 1;
    if (S.visible) {
      const u = S.material.uniforms;
      u.uA.value = Math.max(Math.min(1, this.bub), flight.inv > 1 ? 0.25 : 0);
      ship.stun > 0 ? u.uC.value.set(2.2, 0.6, 0.2) : u.uC.value.set(0.75, 1.5, 1.45);
      S.scale.set(...(ship.m > 0.5 ? [0.13, 0.19, 0.13] : [0.125, 0.1, 0.21]));
    }
    if (this.cut.visible) {
      this.cutT += dt;
      this.cut.material.uniforms.uH.value = this.cutT / 0.16;
      if (this.cutT > 0.34) this.cut.visible = false;
    }
    this.draw();
    this.hudTick(rd);
  }
  fly(dt) {
    const B = this.bolts,
      S = this.ship;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      b.t += dt;
      const p = this.x.copy(b.p);
      b.p.addScaledVector(b.v, dt).addScaledVector(this.ev, dt * clamp(b.t * 3, 0, 1));
      const d = this.y.subVectors(b.p, p),
        L = d.lengthSq() || 1e-9,
        t = clamp(this.z.subVectors(S, p).dot(d) / L, 0, 1),
        near = this.z.copy(p).addScaledVector(d, t).distanceTo(S);
      let die = b.t > 3 || b.p.z > 1;
      if (near < (b.big ? 0.17 : 0.14) && !b.miss) {
        if (flight.inv > 0 || ship.stun > 0 || blade.act?.foe) b.miss = true;
        else {
          this.strike(b.d, p);
          die = true;
        }
      }
      if (!die && this.out(b.p, this.y).lengthSq() < 1.02) die = true;
      if (die) {
        B[i] = B[B.length - 1];
        B.pop();
      }
    }
  }

  /* ── 畫面上的標示：鎖定框、畫面外的方向、護盾弧、連殺倍率 ── */
  init() {
    const e = $('#foe');
    e.innerHTML =
      `<svg id="flk" viewBox="-50 -50 100 100"><path class="b" d="M-40 -26V-40H-26M26 -40H40V-26M40 26V40H26M-26 40H-40V26"/><path class="h" d="M-26 47H26" pathLength="1"/><circle r="40" class="w" pathLength="1"/></svg>` +
      '<svg class="far" viewBox="-14 -14 28 28"><path d="M-6 -9 7 0-6 9-2 0z"/></svg>'.repeat(4) +
      `<svg id="shd" viewBox="-60 -60 120 120"><path class="t" d="M-29.700 -29.700A42 42 0 0 0 -29.700 29.700"/><path class="v" d="M-29.700 29.700A42 42 0 0 1 -29.700 -29.700" pathLength="1"/></svg><b id="cmb"></b>`;
    this.el = {
      lk: $('#flk'),
      h: $('#flk .h'),
      w: $('#flk .w'),
      far: [...e.querySelectorAll('.far')],
      sh: $('#shd'),
      v: $('#shd .v'),
      c: $('#cmb'),
    };
    this.kk = 0;
  }
  css(e, k, v) {
    const c = e._c || (e._c = {});
    if (c[k] !== v) {
      c[k] = v;
      e.style[k] = v;
    }
  }
  hudTick(rd) {
    const E = this.el;
    if (!E) return;
    const off = ui.on || ui.title || map.on || document.body.classList.contains('over'),
      L = off ? null : this.lock,
      W = innerWidth,
      H = innerHeight,
      css = this.css;
    // 鎖定框：平時骨白；它要開火時轉橘，外圈收攏的那一刻就是出手的時候
    css(E.lk, 'display', L ? '' : 'none');
    if (L) {
      const s = clamp(L.sr * 2.5, 40, 170),
        hot = L.chg > 0.05;
      E.lk.classList.toggle('hot', hot);
      css(E.lk, 'width', s.toFixed(0) + 'px');
      css(E.lk, 'height', s.toFixed(0) + 'px');
      css(E.lk, 'transform', `translate(${(L.sx - s / 2).toFixed(1)}px,${(L.sy - s / 2).toFixed(1)}px)`);
      css(E.h, 'strokeDasharray', `${clamp(L.hp / L.max, 0, 1).toFixed(2)} 2`);
    }
    // 指示：看不到的敵人，以及正在瞄準玩家、但沒被鎖定的敵人
    let n = 0;
    const [mx, my] = mid(),
      rx = Math.min(W * 0.42, H * 0.62),
      ry = Math.min(H * 0.36, W * 0.62);
    if (!off)
      for (const o of [...this.list].sort((a, b) => b.chg - a.chg)) {
        if (o.st === 'gone' || n >= 4 || o === L) continue;
        const hot = o.chg > 0.05,
          out = !o.vis;
        if (!out && !hot) continue;
        const e = E.far[n++];
        let x = o.sx,
          y = o.sy,
          r;
        if (out) {
          let dx = o.sx - mx,
            dy = o.sy - my;
          if (o.back) {
            dx = -dx;
            dy = -dy;
          }
          const l = Math.hypot(dx / rx, dy / ry) || 1;
          x = mx + dx / l;
          y = my + dy / l;
          r = Math.atan2(dy, dx);
        } else {
          y -= o.sr + 18;
          r = PI / 2;
        }
        e.classList.toggle('hot', hot);
        css(e, 'display', '');
        css(e, 'transform', `translate(${(x - 14).toFixed(1)}px,${(y - 14).toFixed(1)}px) rotate(${r.toFixed(2)}rad)`);
      }
    for (; n < 4; n++) css(E.far[n], 'display', 'none');
    const show = !off && univ.focus && (this.list.length > 0 || ship.shield < 1 || ship.stun > 0);
    this.kk += ((show ? 1 : 0) - this.kk) * (1 - Math.exp(-rd * 8));
    const vis = this.kk > 0.02 && (input.touch || input.over);
    css(E.sh, 'display', vis ? '' : 'none');
    css(E.c, 'display', vis && this.chain > 0 ? '' : 'none');
    if (!vis) return;
    const [x, y] = aimAt(),
      st = ship.stun > 0,
      v = st ? 1 - ship.stun / 3 : ship.shield;
    css(E.sh, 'opacity', (this.kk * 0.9).toFixed(2));
    css(E.sh, 'transform', `translate(${(x - 60).toFixed(1)}px,${(y - 60).toFixed(1)}px)`);
    css(E.v, 'strokeDasharray', `${v.toFixed(3)} 2`);
    E.sh.classList.toggle('hot', st || v < 0.34);
    if (this.chain > 0) {
      css(E.c, 'transform', `translate(${(x + 48).toFixed(1)}px,${(y - 14).toFixed(1)}px)`);
      css(E.c, 'opacity', clamp(this.ct / 2, 0.25, 1).toFixed(2));
      const t = '×' + this.mult.toFixed((this.mult * 10) % 1 > 0.01 ? 2 : 1);
      if (E.c._t !== t) E.c.textContent = E.c._t = t;
    }
  }
})();

/* 武器打敵人：n.foe 有值時，目標是敵人而不是地面 */
const spot = n =>
  n.foe ? foes.chase(n.f0 || (n.f0 = { f: n.foe }), n.at || (n.at = n.foe.w.clone())).clone() : toWorld(n);
// 穿甲棒：一直線穿過整排敵人，前面是星球就照樣貫穿下去
function rail(n) {
  const g = rods.get(),
    A = foes.into(ship.bow()),
    d = foes.into(spot(n)).sub(A).normalize(),
    P = A.clone(),
    L = A.clone(),
    D = new V3(),
    W = new V3(),
    V = new V3(),
    up = new V3(0, -1, 0),
    set = new Set();
  let t = 0;
  ship.kick(1);
  whoosh();
  fx.punch(0.16, 0, 0.05);
  entities.push(dt => {
    t += dt;
    const a = foes.a,
      s = 1.5 * t + 22 * t * t;
    P.copy(A).addScaledVector(d, s);
    foes.cross(L, P, 0.17, 230, set);
    foes.out(L, V);
    foes.out(P, W);
    g.position.copy(W);
    g.quaternion.setFromUnitVectors(up, D.copy(d).applyQuaternion(foes.q));
    g.scale.setScalar(Math.max(0.12, a) * 0.8);
    const k = Math.min(16, Math.ceil(P.distanceTo(L) / 0.03));
    for (let i = 0; i < k; i++) {
      _s.lerpVectors(V, W, i / k);
      parts.emit(K.MOTE, _s.x, _s.y, _s.z, 0, 0, 0, rnd(0.12, 0.4), rnd(0.008, 0.014) * a, 2.4, 1.7, 1.1);
    }
    L.copy(P);
    const on = game.mode === 'play',
      hit = on && W.lengthSq() < 1;
    if (hit || s > 10 || !on) {
      rods.put(g);
      if (hit) {
        impact(toLocal(W), HIT.rod);
        sfx.play('rod', { gain: 1.1, prio: true });
      }
      return false;
    }
  });
}
// 切割環：縮小成一輪飛鋸，沿路切過去
function saw(n) {
  const m = hoops.get(),
    u = m.material.uniforms,
    P = foes.into(ship.bow()),
    d = foes.into(spot(n)).sub(P).normalize(),
    L = P.clone(),
    W = new V3(),
    set = new Set(),
    snd = sfx.play('cutter', { loop: true, gain: 0.5, rate: 1.25 });
  let t = 0;
  ship.kick(1);
  whoosh();
  u.uH.value = 0;
  entities.push(dt => {
    t += dt;
    const a = foes.a,
      w = foes.into(spot(n)).sub(P);
    if (t < 0.7 && w.lengthSq() > 0.02) d.lerp(w.normalize(), 1 - Math.exp(-dt * 5)).normalize();
    P.addScaledVector(d, dt * (1.6 + t * 2.6));
    foes.out(P, W);
    if (W.length() < 1.06) {
      W.setLength(1.06);
      foes.into(W, P);
    }
    m.position.copy(W);
    m.quaternion.setFromUnitVectors(_s.set(0, 0, 1), d).premultiply(foes.q);
    m.rotateZ(t * 16);
    const R = lerp(0.06, 0.34, sstep(0, 0.45, t));
    m.scale.setScalar(R * a);
    u.uH.value = (t * 9) % PI;
    u.uA.value = 1.4 * (1 - sstep(1.3, 1.6, t));
    foes.cross(L, P, R + 0.07, 250, set);
    L.copy(P);
    if (t > 1.6 || game.mode !== 'play') {
      hoops.put(m);
      snd?.stop(0.2);
      return false;
    }
  });
}
// 冰凍射線：凍住目標和旁邊的敵人，動不了也開不了火，之後受到的傷害變成 1.7 倍
function chill(n) {
  const D = 1.1,
    B = beamIce.material.uniforms,
    snd = sfx.play('freeze', { loop: true, gain: 0.6, rate: 1.1 });
  let t = 0;
  ship.kick(1);
  freeze.n = (freeze.n || 0) + 1;
  const id = freeze.n;
  entities.push(dt => {
    t += dt;
    if (t >= D || game.mode !== 'play') {
      if (freeze.n === id) beamIce.visible = false;
      snd?.stop(0.25);
      return false;
    }
    const w = spot(n),
      A = ship.bow(),
      x = t / D,
      a = foes.a;
    B.A.value.copy(A);
    B.B.value.copy(w);
    B.M.value.copy(A).add(w).multiplyScalar(0.5);
    B.uP.value = sstep(0, 0.1, x) * sstep(1, 0.8, x);
    B.uW.value = (0.05 * a) / Math.max(0.3 * a, camera.position.distanceTo(w));
    beamIce.visible = true;
    for (const o of foes.list)
      if (o.w.distanceTo(w) < 0.5 * a) {
        if (o.ice <= 0) foes.sparks(o.w, 16, [0.8, 1.7, 2.4]);
        o.ice = Math.max(o.ice, 4.5);
        foes.hurt(o, dt * 26);
      }
  });
}
