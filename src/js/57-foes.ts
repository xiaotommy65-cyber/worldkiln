/* ───────────── 敵方小隊的畫面 ─────────────
   血量、編隊、動作與出手都在 src/sim/foes.ts，種類與編隊的數值在 src/data/foes.ts。
   這裡只做三件事：把鏡頭與玩家的狀況交給它、把它的狀態畫出來、發生事情時演出爆炸與聲音。 */
const KINDS: Record<string, any> = Sim.KINDS;
/* ── 蜂群機、飛彈艇、護盾艦、飛彈的造型 ──
   機頭朝 -Z、噴口朝 +Z。L 轉 -H 之後，每一列是 [往前, 半寬, 半高, 切角, 偏右, 偏上]。
   材質：0 紅漆、1 裸鋼、2 噴口、3 燈與彈頭、4 骨色 */
const HULLS = {
  // 蜂群機：一長一短兩根往同側彎的鉤爪，像缺了一角的蟹螯；正面看是歪的鐮刀，另一側只有一片骨色短翼
  swarm: (add, L) => {
    const H = PI / 2;
    // 鋼核、紅色引擎罩、噴口、單眼
    L(
      1,
      [
        [-0.018, 0.009, 0.009],
        [0.006, 0.011, 0.01],
        [0.024, 0.004, 0.004],
      ],
      0,
      0,
      0,
      -H,
    );
    add(new THREE.CylinderGeometry(0.0125, 0.0095, 0.018, 6, 1, true), 0, 0, 0, 0.021, -H);
    add(new THREE.CircleGeometry(0.0086, 6), 2, 0, 0, 0.025);
    add(new THREE.OctahedronGeometry(0.0052), 3, 0, 0, -0.025);
    // 上爪（長）與下爪（短）：根部厚，往 +x 彎，尖端往前伸
    L(
      0,
      [
        [0.004, 0.0075, 0.013, 0.3, 0, 0.006],
        [0.024, 0.0088, 0.0135, 0.3, -0.007, 0.003],
        [0.044, 0.007, 0.01, 0.3, -0.007, -0.01],
        [0.062, 0.0008, 0.003, 0.3, 0.014, -0.05],
      ],
      0,
      0,
      0,
      0,
      0,
      0.1,
    );
    L(
      0,
      [
        [0.004, 0.007, 0.012, 0.3, 0, 0.006],
        [0.022, 0.0072, 0.011, 0.3, 0.006, 0.0],
        [0.04, 0.0008, 0.003, 0.3, -0.01, -0.03],
      ],
      0,
      0,
      0,
      0,
      0,
      2.95,
    );
    // 上爪外側的骨色刃條，與 -x 側的短翼
    L(
      4,
      [
        [0.025, 0.003, 0.0085, 0.3, -0.0142, 0.002],
        [0.043, 0.003, 0.0062, 0.3, -0.0126, -0.0095],
      ],
      0,
      0,
      0,
      0,
      0,
      0.1,
    );
    L(
      4,
      [
        [0.006, 0.0058, 0.012, 0.3, 0, 0.007],
        [0.034, 0.002, 0.005, 0.3, 0, 0.018],
      ],
      0,
      0,
      0,
      0,
      0,
      1.75,
    );
  },

  // 飛彈艇：兩座直立的發射箱夾著一條低矮的平底船身；正面看是 U 字加兩排管口
  boat: (add, L) => {
    const H = PI / 2,
      tilt = 0.1;
    // 船身：鋼骨、平底船殼、上甲板、骨色船艏鏟板、艦橋燈縫
    L(
      1,
      [
        [-0.09, 0.024, 0.014],
        [0.06, 0.024, 0.014],
      ],
      0,
      0,
      0,
      -H,
    );
    L(
      0,
      [
        [-0.074, 0.026, 0.01, 0.3, 0, -0.018],
        [-0.01, 0.034, 0.015, 0.3, 0, -0.02],
        [0.07, 0.03, 0.012, 0.3, 0, -0.02],
        [0.112, 0.018, 0.004, 0.3, 0, -0.028],
      ],
      0,
      0,
      0,
      -H,
    );
    L(
      0,
      [
        [-0.066, 0.015, 0.006, 0.35, 0, 0.014],
        [-0.02, 0.021, 0.013, 0.35, 0, 0.016],
        [0.03, 0.017, 0.01, 0.35, 0, 0.013],
      ],
      0,
      0,
      0,
      -H,
    );
    L(
      4,
      [
        [0.064, 0.02, 0.004, 0.3, 0, -0.004],
        [0.1, 0.013, 0.0025, 0.3, 0, -0.019],
      ],
      0,
      0,
      0,
      -H,
    );
    add(new THREE.BoxGeometry(0.024, 0.0045, 0.006), 3, 0, 0.014, -0.031);
    for (const s of [-1, 1]) {
      const x = s * 0.066,
        y = 0.012;
      // 掛臂
      L(
        1,
        [
          [0.012, 0.008, 0.022],
          [0.05, 0.01, 0.026],
        ],
        0,
        0.002,
        -0.004,
        0,
        0,
        -s * H,
      );
      // 發射箱整座微微上仰，以下都用箱子自己的座標：[往前, 半寬, 半高, 切角, 偏右, 偏上]
      const box = (m, S) => L(m, S, x, y, 0, -H + tilt);
      box(0, [
        [-0.05, 0.018, 0.03, 0.25],
        [0.046, 0.02, 0.034, 0.2],
      ]); // 內箱：管口板用紅漆，裸鋼會把太陽整片反射回來
      box(0, [
        [-0.046, 0.017, 0.027, 0.3],
        [-0.032, 0.023, 0.036, 0.22],
        [-0.014, 0.023, 0.037, 0.2],
      ]); // 後段裝甲
      box(0, [
        [-0.006, 0.024, 0.039, 0.2],
        [0.04, 0.024, 0.039, 0.2],
      ]); // 前段裝甲
      box(0, [
        [0.028, 0.022, 0.0035, 0.4, 0, 0.04],
        [0.064, 0.017, 0.0022, 0.4, 0, 0.0385],
      ]); // 管口上方的遮簷
      box(4, [
        [-0.01, 0.0028, 0.022, 0.4, s * 0.025],
        [0.058, 0.0022, 0.03, 0.4, s * 0.0245],
      ]); // 外側長板，蓋過管口
      box(0, [
        [-0.062, 0.011, 0.008, 0.3, 0, -0.012],
        [-0.044, 0.014, 0.011, 0.3, 0, -0.012],
      ]); // 箱尾的排焰口
      // 2×3 發射管：管壁與彈頭
      for (let i = 0; i < 6; i++) {
        const u = ((i % 2) - 0.5) * 0.0205,
          v = ((i >> 1) - 1) * 0.0225;
        const put = (g, m, z) =>
          add(
            g,
            m,
            x + u,
            y + v * Math.cos(tilt) - z * Math.sin(tilt),
            v * Math.sin(tilt) + z * Math.cos(tilt),
            -H + tilt,
          );
        put(new THREE.CylinderGeometry(0.0096, 0.0096, 0.016, 8, 1, true), 1, -0.05);
        put(new THREE.ConeGeometry(0.0058, 0.013, 6, 1, true), 3, -0.049);
      }
      // 短尾翼與引擎
      L(
        0,
        [
          [0.0, 0.004, 0.02, 0.3, 0, 0.05],
          [0.048, 0.0022, 0.012, 0.3, 0, 0.068],
        ],
        s * 0.022,
        -0.016,
        0,
        0,
        0,
        -s * 2.05,
      );
      add(new THREE.CylinderGeometry(0.0165, 0.013, 0.034, 10, 1, true), 1, s * 0.021, 0.001, 0.092, H);
      add(new THREE.CircleGeometry(0.0138, 10), 2, s * 0.021, 0.001, 0.099);
    }
  },

  // 護盾艦：短胖的船身用兩根粗臂撐著一圈開口朝下的裝甲板；板子內側是鋼製發射齒和小燈
  aegis: (add, L) => {
    const H = PI / 2,
      R = 0.108,
      T = -0.16,
      step = 0.68;
    // 環上的點：角度 a 從正上方起算，r 半徑，z 前後；整圈略往後仰
    const at = (a, r, z = 0) => {
      const h = Math.cos(a) * r;
      return [-Math.sin(a) * r, h * Math.cos(T) - z * Math.sin(T), h * Math.sin(T) + z * Math.cos(T)];
    };
    // 底下的鋼環，板縫裡看得到
    const arc = step * 6.2;
    add(new THREE.TorusGeometry(R - 0.003, 0.006, 4, 14, arc), 1, 0, 0, 0, T, 0, H - arc / 2);
    // 七塊裝甲板：頂上一塊最寬，往下漸窄，兩端收成骨色尖爪
    for (let i = -3; i <= 3; i++) {
      const a = i * step,
        n = Math.abs(i),
        k = [1.25, 0.95, 1.08, 0.8][n],
        h = n ? 0.03 : 0.033,
        e = i > 0 ? 1 : -1;
      const near = [-e * h, 0.01 * k, 0.013 * k, 0.35, -0.006],
        mid = [0, 0.015 * k, 0.018 * k, 0.3, 0.003];
      const far = n === 3 ? [e * 0.046, 0.0015, 0.003, 0.3, -0.012] : [e * h, 0.01 * k, 0.013 * k, 0.35, -0.006];
      L(n % 3 ? 0 : 4, [near, mid, far], ...at(a, R, n % 2 ? 0.004 : -0.003), T, 0, a + H);
      // 朝圓心的發射齒與燈
      L(
        1,
        [
          [0.01, 0.013 * k, 0.01],
          [0.026, 0.006, 0.005],
        ],
        ...at(a, R, 0),
        T,
        0,
        a + PI,
      );
      add(new THREE.OctahedronGeometry(0.0066), 3, ...at(a, R - 0.026, 0), T);
    }
    // 兩根主臂（外面包一截紅漆護套）與兩根往上的細撐桿
    for (const s of [-1, 1]) {
      L(
        1,
        [
          [0.02, 0.01, 0.016],
          [R - 0.008, 0.006, 0.01],
        ],
        0,
        0,
        0,
        T,
        0,
        s * 1.7,
      );
      L(
        0,
        [
          [0.036, 0.013, 0.019, 0.3],
          [0.064, 0.01, 0.015, 0.3],
        ],
        0,
        0,
        0,
        T,
        0,
        s * 1.7,
      );
      L(
        1,
        [
          [0.016, 0.0035, 0.0045],
          [R - 0.008, 0.0028, 0.0035],
        ],
        0,
        0,
        0.012,
        T,
        0,
        s * 1.02,
      );
    }
    // 船身：鋼骨、紅殼、骨色背脊、燈縫
    L(
      1,
      [
        [-0.072, 0.02, 0.02],
        [0.05, 0.022, 0.02],
      ],
      0,
      0,
      0,
      -H,
    );
    L(
      0,
      [
        [-0.05, 0.026, 0.02, 0.4],
        [-0.006, 0.034, 0.028, 0.4],
        [0.036, 0.026, 0.022, 0.4],
        [0.09, 0.008, 0.006, 0.4, 0, -0.01],
      ],
      0,
      0,
      0,
      -H,
    );
    L(
      4,
      [
        [-0.04, 0.01, 0.006, 0.35, 0, 0.024],
        [0.03, 0.013, 0.006, 0.35, 0, 0.023],
      ],
      0,
      0,
      0,
      -H,
    );
    add(new THREE.BoxGeometry(0.03, 0.005, 0.008), 3, 0, 0.008, -0.052, 0.3);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.017, 0.013, 0.036, 10, 1, true), 1, s * 0.02, 0, 0.078, H);
      add(new THREE.CircleGeometry(0.0142, 10), 2, s * 0.02, 0, 0.085);
    }
  },

  // 飛彈：骨色彈身、紅色彈頭罩、四片尾翼
  seeker: (add, L) => {
    const H = PI / 2;
    L(
      4,
      [
        [-0.026, 0.0052, 0.0052, 0.3],
        [0.012, 0.0058, 0.0058, 0.3],
      ],
      0,
      0,
      0,
      -H,
    );
    L(
      0,
      [
        [0.01, 0.0062, 0.0062, 0.3],
        [0.022, 0.005, 0.005, 0.3],
        [0.034, 0.001, 0.001, 0.3],
      ],
      0,
      0,
      0,
      -H,
    );
    L(
      1,
      [
        [-0.031, 0.0046, 0.0046, 0.3],
        [-0.024, 0.006, 0.006, 0.3],
      ],
      0,
      0,
      0,
      -H,
    );
    for (let i = 0; i < 4; i++)
      L(
        1,
        [
          [0.004, 0.0009, 0.008, 0.3, 0, 0.018],
          [0.016, 0.0006, 0.004, 0.3, 0, 0.024],
        ],
        0,
        0,
        0,
        0,
        0,
        i * H + H / 2,
      );
    add(new THREE.CircleGeometry(0.005, 6), 2, 0, 0, 0.0315);
    add(new THREE.OctahedronGeometry(0.003), 3, 0, 0.0062, -0.012);
  },
};
const tier = () => (GFX === QUALITY.low ? 0 : GFX === QUALITY.mid ? 1 : 2); // 省電、標準、精緻
const pan = o => clamp((o.sx / innerWidth) * 2 - 1, -1, 1) * 0.7; // 聲音的左右，跟著螢幕位置
const whereIs = o => new V3().copy(o.w); // 敵人現在的渲染座標
const foes = new (class extends Sim.Squad {
  declare jet: any;
  declare mech: any;
  declare bm: any;
  declare shell: Mesh3;
  declare cut: Mesh3;
  declare cutT: number;
  declare el: any;
  declare kk: number;
  declare bs: boolean;
  kinds = KINDS;
  squads = Sim.SQUADS;
  bub = 0; // 護盾泡泡亮著的程度
  frag = 0; // 還在飛的爆炸碎片數
  Q = new THREE.Quaternion(); // 戰場方向，給 Three.js 的運算用
  vx = new V3();
  vy = new V3();
  vz = new V3();
  vs = new V3();
  vr = new THREE.Quaternion();
  vq = new THREE.Quaternion();
  m = new THREE.Matrix4();
  e = new THREE.Euler();
  constructor() {
    super({
      tune: TUNE as any,
      pilot,
      get tier() {
        return tier();
      },
      get playing() {
        return game.mode === 'play';
      },
      get integrity() {
        return game.integrity;
      },
      get downs() {
        return store.s.down;
      },
      get blade() {
        return !!blade.act;
      },
      get duel() {
        return !!blade.act?.foe;
      },
      get wells() {
        return wells;
      },
      sound: (n, o) => sfx.play(n, o),
      tip: s => hud.tip(s),
      sparks: (w, n, c) => foes.sparks(w, n, c),
      pop: (w, s) => foes.pop(w, s),
      died: (o, v, chain) => foes.died(o, v, chain),
      struck: (l, s) => foes.struck(l, s),
      stunned: () => foes.stunned(),
      recovered() {
        foes.bub = 1;
        sfx.play('morph', { gain: 0.4, rate: 1.7, offset: 0.6 });
        buzz(20);
      },
      moved: (o, dt) => foes.trail(o, dt),
      moonHit: (o, d) => moon.hit(o, d),
      moonBroke: o => moon.broke(o),
    });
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
          uLiv: { value: 0 },
        },
        side: THREE.DoubleSide,
        transparent: true,
        vertexShader: `attribute float aM,aJ;attribute vec4 aP,aE;attribute vec3 aQ,aN,aG;varying float vM,vH;varying vec3 vO,vW,vQ,vN,vG;varying vec4 vE;vec3 rx(vec3 p,vec3 c,float a){p-=c;float s=sin(a),k=cos(a);return vec3(p.x,p.y*k-p.z*s,p.y*s+p.z*k)+c;}
    void main(){vM=aM;vO=position;vH=aP.w;vQ=aQ;vE=aE;vec3 p=position,c=vec3(0.);float a=0.;if(aJ>.5&&aJ<1.5){c=vec3(-.066,.050,0.);a=aP.x;}else if(aJ>1.5&&aJ<2.5){c=vec3(.066,.050,0.);a=aP.y;}else if(aJ>2.5){c=vec3(aJ<3.5?-.024:.024,-.012,0.);a=aP.z*(aJ<3.5?1.:.72);}p=rx(p,c,a);mat3 r=mat3(modelMatrix)*mat3(instanceMatrix);vN=r*rx(aN,vec3(0.),a);vG=r*rx(aG,vec3(0.),a);
    vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);vW=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `/*@glsl foe.frag*/`,
      });
    })();
    this.jet = this.make(KINDS.jet.max, mat, (add, L, on) => {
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
    this.mech = this.make(KINDS.mech.max, mat, (add, L, on) => {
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
    for (const k in HULLS) this[k] = this.make(KINDS[k].max, mat, HULLS[k]);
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
      96 + 48, // 敵彈上限加上遠處的曳光彈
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
  // 造型函式 → 幾何（每個角都帶材質、關節與邊線資料）
  shape(build) {
    const P = [],
      M = [],
      J = [],
      FC = { N: [], G: [], E: [] },
      m4 = new THREE.Matrix4(),
      e = new THREE.Euler(),
      q = new THREE.Quaternion(),
      v = new V3(),
      one = new V3(1, 1, 1);
    let j = 0,
      pn = 0;
    const add = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      if (g.index) g = g.toNonIndexed();
      const p0 = P.length,
        tn = facet.tone(++pn);
      m4.compose(new V3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one);
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(m4);
        P.push(v.x, v.y, v.z);
        M.push(m + tn);
        J.push(j);
      }
      facet.add(P.slice(p0), FC);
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
    facet.set(g, FC);
    return g;
  }
  make(n, mat, build) {
    const g = this.shape(build);
    for (const [k, s] of [
      ['aP', 4],
      ['aQ', 3],
    ])
      g.setAttribute(
        k as any,
        new THREE.InstancedBufferAttribute(new Float32Array(n * (s as any)), s as any).setUsage(THREE.DynamicDrawUsage),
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
    return o.copy(this.field(p, this.vt));
  } // 戰場 → 渲染座標
  into(p, o = new V3()) {
    return o.copy(this.local(p, this.vt));
  }
  vt = new Sim.Vec3();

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

  // 塗裝：0 一般守軍的氧化紅，1 聯邦駐軍的深藍灰
  livery(v) {
    this.jet.material.uniforms.uLiv.value = v;
  }
  set(on) {
    store.s.foes = on ? 1 : 0;
    store.mark = '';
    if (univ.focus) hud.planet();
    if (!on) this.off();
  }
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
        (TUNE.lock as any) *
        k;
    let b = null,
      m = 1e9;
    let far = null;
    for (const o of this.list) {
      if (!o.vis || o.st === 'gone') continue;
      const d = Math.hypot(o.sx - x, o.sy - y) - o.sr,
        q = o === this.lock ? d - 30 : d;
      if (o.D.moon) {
        if (d < (input.touch ? 26 : 5)) far = o; // 衛星很大，準心真的壓到才算，而且敵人優先
        continue;
      }
      if (d < R && q < m) {
        m = q;
        b = o;
      }
    }
    return b || far;
  }

  /* ── 爆炸與火花 ── */
  sparks(w, n, c = [4.6, 2.4, 0.8]) {
    const a = this.a;
    for (let i = n * (TUNE.parts as any); i > 0; i--) {
      const d = rvec(rnd(0.4, 2.2) * a),
        k = n > 8 ? rnd(0.02, n > 50 ? 0.2 : 0.1) : 0; // 一次很多顆時先散開，全疊在同一點會變成一大團白光
      parts.emit(
        K.SPARK,
        w.x + d.x * k,
        w.y + d.y * k,
        w.z + d.z * k,
        d.x,
        d.y,
        d.z,
        rnd(0.2, 0.7),
        rnd(0.004, 0.009) * a,
        ...(c as [any, any, any]),
      );
    }
  }
  /* 爆炸分四段：閃光與火花 → 沿一個方向撕開的火球 → 拖著火尾的碎片 → 翻滾之後留下的煙。
     亮的部分都很短、很小，低空時才不會把畫面蓋白 */
  pop(w, s = 1) {
    const a = this.a * s,
      q = TUNE.parts,
      at = w.clone(),
      ax = rvec(1).normalize();
    const puff = (k, n, sp, r, lo, hi, c) => {
      for (let i = n * (q as any); i > 0; i--) {
        const d = rvec(rnd(0.1, 0.8) * sp * a).addScaledVector(ax, rnd(-0.9, 0.9) * sp * a),
          j = rvec(0.7 * r * a);
        parts.emit(
          k,
          at.x + j.x,
          at.y + j.y,
          at.z + j.z,
          d.x,
          d.y,
          d.z,
          rnd(lo, hi),
          rnd(0.6, 1.2) * r * a,
          ...(c as [any, any, any]),
        );
      }
    };
    this.sparks(at, 44 * Math.min(1.25, s), s > 1.2 ? [3, 1.5, 0.5] : undefined);
    parts.emit(K.GLOW, at.x, at.y, at.z, 0, 0, 0, 0.1, 0.3 * this.a * Math.min(1, s), 2, 1.1, 0.5);
    puff(K.FIRE, 12, 1, 0.09, 0.22, 0.55, [2.2, 1.2, 0.5]);
    puff(K.SMOKE, 3, 0.5, 0.09, 0.7, 1.5, [0.07, 0.06, 0.055]);
    if (s < 0.5) return;
    // 碎片：越大的爆炸越多條，遠近都看得出「炸開」的方向
    const F = [];
    for (let i = Math.min(8, (s * 4 * (q as any)) | 0); i > 0 && this.frag < 40; i--, this.frag++)
      F.push({
        p: at.clone(),
        v: rvec(rnd(0.5, 1.5) * a).addScaledVector(ax, rnd(-0.8, 0.8) * a),
        l: rnd(0.45, 1.1),
        d: 0,
      });
    let t = 0,
      k = 0;
    entities.push(dt => {
      t += dt;
      if (k < 1 && t > 0.08) {
        k = 1;
        puff(K.FIRE, 8, 0.6, 0.12, 0.35, 0.8, [1.9, 0.72, 0.18]);
      }
      if (k < 2 && t > 0.2) {
        k = 2;
        puff(K.SMOKE, 6, 0.35, 0.13, 1.1, 2.4, [0.06, 0.052, 0.05]);
      }
      for (let i = F.length - 1; i >= 0; i--) {
        const f = F[i],
          h = 1 - t / f.l;
        if (h <= 0) {
          F.splice(i, 1);
          this.frag--;
          continue;
        }
        f.v.multiplyScalar(Math.exp(-1.6 * dt));
        f.p.addScaledVector(f.v, dt);
        // 依走過的距離留下火與煙，快慢都連得起來
        for (f.d += f.v.length() * dt; f.d > 0.035 * a; f.d -= 0.035 * a) {
          parts.emit(
            K.FIRE,
            f.p.x,
            f.p.y,
            f.p.z,
            0,
            0,
            0,
            0.26 * h + 0.08,
            (0.012 + 0.022 * h) * a,
            2.6,
            0.9 + 0.5 * h,
            0.22,
          );
          if (Math.random() < 0.4)
            parts.emit(K.SMOKE, f.p.x, f.p.y, f.p.z, 0, 0, 0, rnd(0.5, 1), 0.03 * a, 0.06, 0.05, 0.05);
        }
      }
      return F.length > 0 || k < 2;
    });
  }
  // 被擊落
  died(o, v, chain) {
    const w = o.w,
      a = this.a,
      big = o.D.big,
      tiny = o.kind === 'swarm',
      s = store.s;
    this.pop(w, o.D.pop);
    if (o.D.minor) return sfx.play('missile', { gain: 0.35, rate: 1.7, pan: pan(o) });
    if (big) this.cook(o, v);
    for (let k = 0; k < (big ? 16 : tiny ? 4 : 9); k++)
      rocks.emit(w, rvec(rnd(0.3, 1.1) * a).addScaledVector(v, 0.5), rnd(0.008, 0.026) * a, 1, k < 3); // 殘骸帶著火掉下去，砸到地面也會留下傷痕
    s.down++;
    s.chain = Math.max(s.chain, chain);
    fx.punch(big ? 0.7 : tiny ? 0.18 : 0.4, big ? 0.11 : tiny ? 0 : 0.06, big ? 0.07 : tiny ? 0 : 0.03, [1, 0.75, 0.5]);
    sfx.play(big ? 'burst' : 'missile', {
      gain: big ? 1 : tiny ? 0.5 : 0.8,
      rate: big ? 1.1 : 1.25,
      pan: pan(o),
      prio: true,
    });
    buzz(big ? [20, 20, 50] : [12, 14, 24]);
  }

  // 大型機不是一下就沒了：殘骸邊飛邊再炸兩次
  cook(o, v) {
    const p = whereIs(o);
    let t = 0,
      n = 0;
    entities.push(dt => {
      t += dt;
      p.addScaledVector(v, dt * 0.6);
      if (Math.random() < dt * 40) this.sparks(p, 1);
      if (t > 0.16 + n * 0.2) {
        n++;
        this.pop(p.clone().add(rvec(0.09 * this.a)), 0.55 + 0.25 * n);
      }
      return n < 2;
    });
  }

  /* ── 玩家被打中 ── */
  struck(l, s) {
    this.bub = 1;
    this.shell.material.uniforms.uH.value
      .copy(l)
      .applyQuaternion(this.q)
      .applyQuaternion(this.vr.copy(ship.g.quaternion).invert())
      .normalize();
    motion.play('hit', s);
    lance.jolt();
    fx.punch(0.5, 0.02, cockpit.k > 0.5 ? 0.03 : 0.012, [1, 0.62, 0.4]);
    sfx.play('shield', { gain: 0.7, rate: lerp(0.8, 1.15, ship.shield), pan: s * 0.5, prio: true });
    buzz([26, 20, 14]);
  }
  stunned() {
    this.bub = 1.6;
    fx.punch(0.8, 0.12, 0.2, [1, 0.5, 0.3]);
    sfx.play('shield', { gain: 1, rate: 0.5, prio: true });
    sfx.play('missile', { gain: 0.5, rate: 0.8 });
    buzz([60, 40, 90]);
    hud.tip('護盾耗盡，系統重啟中');
    this.pop(ship.g.position, 0.5);
  }
  // 每架敵機身上的光點、尾焰與煙
  trail(o, dt) {
    const w = o.w,
      tail = o.D.tail,
      A = this.a;
    // 護盾艦和被它保護的同伴之間有光點流過去，看得出該先打誰
    if (o.kind !== 'aegis' && Math.random() < dt * 9) {
      const g = this.ward(o);
      if (g) {
        const v = this.vz.subVectors(o.w, g.w);
        parts.emit(K.MOTE, g.w.x, g.w.y, g.w.z, v.x * 2.4, v.y * 2.4, v.z * 2.4, 0.4, 0.011 * A, 0.9, 1.7, 1.5);
      }
    }
    if ((tail && o.ice <= 0) || (o.st === 'rush' && o.t > 0.75)) {
      const [off, step] = tail || KINDS.jet.tail,
        b = this.vz
          .copy(o.fw)
          .multiplyScalar(-off * A)
          .applyQuaternion(this.q)
          .add(w),
        l = o.tr || (o.tr = b.clone()),
        d = l.distanceTo(b),
        n = d > 0.6 * A ? 1 : Math.min(step > 0.03 ? 2 : 5, Math.ceil(d / (step * A)));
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
  draw() {
    for (const kind in HULLS) {
      const M = this[kind],
        s = KINDS[kind].size,
        P = M.geometry.attributes.aP,
        Q3 = M.geometry.attributes.aQ;
      let n = 0;
      for (const o of fort.far.length ? [...this.list, ...fort.far] : this.list) {
        if (o.kind !== kind || n >= P.count) continue;
        const z = this.vz.copy(o.fw).negate(),
          x = this.vx.set(0, 1, 0).cross(z).normalize(),
          y = this.vy.crossVectors(z, x);
        this.m.makeBasis(x, y, z);
        this.vr
          .setFromRotationMatrix(this.m)
          .multiply(
            this.vq.setFromEuler(
              this.e.set(
                kind === 'mech' ? -0.1 - 0.25 * clamp(o.v.dot(o.fw), 0, 1) : 0,
                o.stag > 0 ? o.stag * 2.5 : 0,
                -o.ld,
              ),
            ),
          )
          .premultiply(this.Q);
        this.m.compose(o.w, this.vr, this.vs.setScalar(this.a * s * (o.st === 'gone' ? 1 - sstep(1.4, 2.2, o.t) : 1)));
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
    for (const b of fort.tr.length ? [...this.bolts, ...fort.tr] : this.bolts) {
      this.out(b.p, this.vx);
      this.vy.copy(b.v).applyQuaternion(this.q).normalize();
      this.vr.setFromUnitVectors(this.vz.set(0, 0, 1), this.vy);
      this.bm.setMatrixAt(n++, this.m.compose(this.vx, this.vr, this.vs.setScalar(this.a * b.s)));
    }
    this.bm.count = n;
    this.bm.visible = n > 0;
    if (n) this.bm.instanceMatrix.needsUpdate = true;
  }

  /* ── 每幀 ── */
  update(dt, rd) {
    const f = univ.focus,
      R = rig,
      c = camera,
      A = ship.rs,
      fly = R.mode === 'flight',
      tV = Math.tan((FOV * PI) / 360);
    this.step(dt, rd, {
      focus: f,
      warp: R.mode === 'warp',
      flight: fly,
      ok: this.allow() && c.position.length() < 10,
      cam: c.position,
      look: c.quaternion,
      ship: ship.g.position,
      a: A,
      yaw: R.yaw || 0,
      pit: R.pit || 0,
      strafe: R.ns || 0,
      dive: R.nf || 0,
      tan: tV,
      aspect: c.aspect,
      tall: TALL.matches,
    });
    this.Q.copy(this.q as any);
    fort.show(dt);
    moon.update(dt, rd);
    cockpit.u.uWarn.value = this.warn;
    // 螢幕位置：鎖定、準心與指示都用這一份
    const W = innerWidth,
      H = innerHeight,
      px = H / 2 / tV;
    for (const o of this.list) {
      const w = o.D.moon ? o.c : o.w,
        v = this.vx.copy(w).project(c),
        d = c.position.distanceTo(w);
      o.sx = (v.x * 0.5 + 0.5) * W;
      o.sy = (0.5 - v.y * 0.5) * H;
      o.sr = ((o.D.moon ? o.R : o.D.r * A) / d) * px;
      const z = v.z < 1;
      o.back = !z;
      const L = this.vy.subVectors(o.w, c.position).divideScalar(d),
        b = c.position.dot(L),
        hid = f && b < 0 && -b < d && c.position.lengthSq() - b * b < 0.98;
      o.vis = z && !(o.D.moon ? o.hide : hid) && o.sx > -20 && o.sx < W + 20 && o.sy > -20 && o.sy < H + 20;
    }
    this.lock =
      game.mode === 'play' && !ui.on && !ui.title && (input.touch || input.over) && this.list.length
        ? this.find(...(aimAt() as [any, any, any]))
        : null;
    this.bub = Math.max(0, this.bub - rd * 2.4);
    const S = this.shell;
    S.visible = this.bub > 0 || flight.inv > 1;
    if (S.visible) {
      const u = S.material.uniforms;
      u.uA.value = Math.max(Math.min(1, this.bub), flight.inv > 1 ? 0.25 : 0);
      ship.stun > 0 ? u.uC.value.set(2.2, 0.6, 0.2) : u.uC.value.set(0.75, 1.5, 1.45);
      S.scale.set(...((ship.m > 0.5 ? [0.13, 0.19, 0.13] : [0.125, 0.1, 0.21]) as [number, number, number]));
    }
    if (this.cut.visible) {
      this.cutT += dt;
      this.cut.material.uniforms.uH.value = this.cutT / 0.16;
      if (this.cutT > 0.34) this.cut.visible = false;
    }
    this.draw();
    this.hudTick(rd);
  }

  /* ── 畫面上的標示：鎖定框、畫面外的方向、護盾弧、連殺倍率 ── */
  init() {
    const e = $('#foe');
    e.innerHTML =
      `<svg id="flk" viewBox="-50 -50 100 100"><path class="b" d="M-40 -26V-40H-26M26 -40H40V-26M40 26V40H26M-26 40H-40V26"/><path class="h" d="M-26 47H26" pathLength="1"/><circle r="40" class="w" pathLength="1"/></svg>` +
      '<svg class="far" viewBox="-14 -14 28 28"><path d="M-6 -9 7 0-6 9-2 0z"/></svg>'.repeat(4) +
      `<svg id="shd" viewBox="-60 -60 120 120"><path class="t" d="M-29.700 -29.700A42 42 0 0 0 -29.700 29.700"/><path class="v" d="M-29.700 29.700A42 42 0 0 1 -29.700 -29.700" pathLength="1"/></svg><b id="cmb"></b><div id="boss"><b>聯邦旗艦</b><svg viewBox="0 0 200 4" preserveAspectRatio="none"><path class="t" d="M0 2H200"/><path class="v" d="M0 2H200" pathLength="1"/></svg><span>${'<i></i>'.repeat(4)}</span></div>`;
    this.el = {
      lk: $('#flk'),
      h: $('#flk .h'),
      w: $('#flk .w'),
      far: [...e.querySelectorAll('.far')],
      sh: $('#shd'),
      v: $('#shd .v'),
      c: $('#cmb'),
      b: $('#boss'),
      bv: $('#boss .v'),
      bi: [...e.querySelectorAll('#boss i')],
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
        if (o.st === 'gone' || n >= 4 || o === L || o.D.moon) continue;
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
    // 旗艦：主砲核心的血量，加上四個零件的燈（護盾產生器、引擎、兩座砲塔）
    const F = fort.s,
      boss = !off && F && !F.die;
    css(E.b, 'display', boss ? '' : 'none');
    if (this.bs !== !!boss) document.body.classList.toggle('boss', (this.bs = !!boss));
    if (boss) {
      css(E.bv, 'strokeDasharray', `${clamp(F.part.core ? F.part.core.hp / F.part.core.max : 0, 0, 1).toFixed(3)} 2`);
      E.b.classList.toggle('hot', F.ch > 0);
      Sim.PARTS.slice(0, 4).forEach(([k], i) => E.bi[i].classList.toggle('x', !F.part[k]));
    }
    const show = !off && univ.focus && (this.busy || ship.shield < 1 || ship.stun > 0);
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
  n.foe ? foes.chase(n.f0 || (n.f0 = { f: n.foe }), n.at || (n.at = whereIs(n.foe))).clone() : toWorld(n);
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
    foes.cross(L, P, 0.17, 230, set, true);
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
      far = n.foe?.D.moon, // 打衛星時從星球邊緣旁邊飛過去，不算打到地面
      hit = on && !far && W.lengthSq() < 1;
    if (hit || s > (far ? 40 : 10) || (far && set.has(n.foe)) || !on) {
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
    fast = Math.max(1, foes.into(spot(n)).distanceTo(P) / 3.6), // 衛星很遠，飛快一點才到得了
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
    P.addScaledVector(d, dt * (1.6 + t * 2.6) * fast);
    foes.out(P, W);
    if (W.length() < 1.06) {
      W.setLength(1.06);
      foes.into(W, P);
    }
    m.position.copy(W);
    m.quaternion.setFromUnitVectors(_s.set(0, 0, 1), d).premultiply(foes.Q);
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
  (freeze as any).n = ((freeze as any).n || 0) + 1;
  const id = (freeze as any).n;
  entities.push(dt => {
    t += dt;
    if (t >= D || game.mode !== 'play') {
      if ((freeze as any).n === id) beamIce.visible = false;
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
