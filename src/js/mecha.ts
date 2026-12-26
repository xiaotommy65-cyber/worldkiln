/* ───────────── 機甲形態 ─────────────
   和星際艦是同一個網格：每個頂點記住自己屬於哪一根骨頭（aB），變形就是讓每根骨頭從艦上的位置走到機甲上的位置。
   艦的零件全部留用：主梁＝背包、環形窯爐＝背後光環、音叉雙艏＝右手步槍、彈艙＝肩砲、散熱翼＝背翼；
   機甲自己的裝甲平時摺在主梁裡（縮到看不見），變形時依序展開。
   骨頭編號：0 主梁 1 光環 2/3 雙艏 4/5 彈艙 6/7 散熱翼｜8 骨盆 9 胸 10 頭 11/12 上臂 13/14 前臂 15/16 大腿 17/18 小腿 19 光刃
   ｜32–39 裙甲與腳尖 40/41 四指 42/43 四指的前兩節 44/45 拇指（握與張由 hold 決定；轉 0 度＝自然半握）
   ｜20–22 噴口 23/24 彈艙門（跟著主梁與彈艙走）｜25 腰 26/27 肩甲 28/29 手 30/31 腳。左邊在前、右邊在後。 */
import * as THREE from './three';
import { CALM, PI, V3, clamp, lerp, rnd } from './core';
import { spring, sprung } from './spring';
import { BONES } from './bones';
import { rig } from './universe';
import { SIDE, THRUST, moves } from './moves';
import { Plating, armor } from './armor';
import { facet, loft } from './facet';
import { motion } from './motion';
import { flight } from './flight';
import { pike } from './pike';
import { rack } from './rack';
import { grapple } from './grapple';
import { LANCE, lance } from './lance';

export const mecha = new (class {
  declare N: number;
  declare M: M4[];
  declare J: any;
  declare B: any[];
  declare PA: any;
  declare D: number[];
  declare q: any;
  declare g: any;
  declare E: any;
  declare C: V3;
  declare L: M4;
  declare aim: number;
  loose = 1; // 錯拍跟隨的份量
  bored = 0; // 站著不動多久了
  fidget = 0;
  hold = [0, 0]; // 左右手握得多緊：-1 整個張開、0 自然半握、1 握拳
  wind = 0; // 舉槍前收臂還剩幾秒
  declare muz: V3;
  declare F: any;
  declare wv: any;
  declare _a: V3;
  declare _b: V3;
  declare _s: V3;
  declare _r: Quat;
  declare _i: Quat;
  declare _o: V3;
  declare T: any;
  declare set: boolean;
  declare _o2: any;
  declare edge: any;
  constructor() {
    this.N = BONES;
    this.M = Array.from({ length: BONES }, () => new THREE.Matrix4());
    const G = (p?: any, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        g.rotation.set(rx, ry, rz);
        g.scale.setScalar(s);
        p?.add(g);
        return g;
      },
      hang = (p: any, at: number[], rot: number[], s: any, c: number[]) =>
        G(G(p, ...at, ...rot, s), -c[0], -c[1], -c[2]); // 把艦上以 c 為中心的零件掛到 at
    const J = (this.J = { root: G() });
    (J as any).pel = G(J.root);
    (J as any).waist = G((J as any).pel, 0, 0.006);
    (J as any).chest = G((J as any).waist, 0, 0.008);
    (J as any).head = G((J as any).chest, 0, 0.089, -0.004);
    for (const [s, k] of [
      [-1, 'L'],
      [1, 'R'],
    ]) {
      // 鎖骨：手往前伸、往上舉時，整個肩膀跟著送出去
      const c = ((J as any)['cl' + k] = G((J as any).chest, (s as any) * 0.018, 0.072));
      (J as any)['up' + k] = G(c, (s as any) * 0.032);
      (J as any)['fo' + k] = G((J as any)['up' + k], 0, -0.052);
      (J as any)['pa' + k] = G(c, (s as any) * 0.032);
      (J as any)['ha' + k] = G((J as any)['fo' + k], 0, -0.055);
      (J as any)['fi' + k] = G((J as any)['ha' + k], 0, -0.0138, 0.0004);
      (J as any)['ti' + k] = G((J as any)['fi' + k], 0, -0.0058);
      (J as any)['tu' + k] = G((J as any)['ha' + k], -(s as any) * 0.0072, -0.007, -0.003);
      (J as any)['th' + k] = G((J as any).pel, (s as any) * 0.021, -0.008);
      (J as any)['sh' + k] = G((J as any)['th' + k], 0, -0.074);
      (J as any)['an' + k] = G((J as any)['sh' + k], 0, -0.084);
    }
    (J as any).blade = G((J as any).haL, 0, -0.006, -0.004, 1.05);
    // 1–7 號（光環、雙叉、彈艙、背翼）掛在哪由 rack.ts 決定
    this.B = [
      hang((J as any).chest, [0, 0.046, 0.036], [1.36, 0, 0], 0.66, [0, 0, 0.05]),
      ...Array(7),
      (J as any).pel,
      (J as any).chest,
      (J as any).head,
      (J as any).upL,
      (J as any).upR,
      (J as any).foL,
      (J as any).foR,
      (J as any).thL,
      (J as any).thR,
      (J as any).shL,
      (J as any).shR,
      (J as any).blade,
      ...Array(5),
      (J as any).waist,
      (J as any).paL,
      (J as any).paR,
      (J as any).haL,
      (J as any).haR,
      (J as any).anL,
      (J as any).anR,
      ...Array(8),
      (J as any).fiL,
      (J as any).fiR,
      (J as any).tiL,
      (J as any).tiR,
      (J as any).tuL,
      (J as any).tuR,
    ];
    this.PA = { 20: 0, 21: 0, 22: 0, 23: 4, 24: 5 };
    // 展開順序：軀幹先撐開、腿、手臂，再裝上光環與武器，最後才露出頭
    this.D = [
      0.02, 0.38, 0.4, 0.44, 0.34, 0.36, 0.3, 0.32, 0.05, 0.0, 0.5, 0.2, 0.22, 0.28, 0.3, 0.1, 0.13, 0.18, 0.21, 0.45,
      0, 0, 0, 0, 0, 0.03, 0.26, 0.28, 0.32, 0.34, 0.23, 0.26, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.24, 0.27, 0.32,
      0.34, 0.32, 0.34, 0.32, 0.34,
    ];
    // 每個關節一根彈簧：[頻率, 阻尼]。離身體越遠越慢、越會晃。g* 是武器相對雙手的位置與角度（後座力與投擲用）
    const Z = {
      rx: [3.3, 0.72],
      ry: [3.2, 0.7],
      rz: [3.1, 0.66],
      py: [3.2, 0.6],
      wx: [3.6, 0.7],
      wy: [3.5, 0.68],
      wz: [3.4, 0.66],
      tw: [3.8, 0.66],
      tp: [3.7, 0.66],
      tr: [3.5, 0.62],
      hx: [4.4, 0.78],
      hy: [4.2, 0.76],
      hz: [3.6, 0.66],
      lx: [3.3, 0.6],
      ly: [3.2, 0.62],
      lz: [3.1, 0.58],
      le: [3, 0.54],
      lw: [2.7, 0.46],
      lt: [2.7, 0.46],
      rX: [3.3, 0.6],
      rv: [3.2, 0.62],
      rz_: [3.1, 0.58],
      re: [3, 0.54],
      rw: [2.7, 0.46],
      rt: [2.7, 0.46],
      pl: [2.8, 0.44],
      pr: [2.8, 0.44],
      ax: [2.9, 0.62],
      av: [2.7, 0.6],
      az: [2.7, 0.56],
      ak: [2.6, 0.54],
      af: [2.3, 0.44],
      bx: [2.9, 0.62],
      bv: [2.7, 0.6],
      bz: [2.7, 0.56],
      bk: [2.6, 0.54],
      bf: [2.3, 0.44],
      gx: [4.6, 0.6],
      gy: [4.6, 0.6],
      gz: [5, 0.5],
      gp: [4.6, 0.5],
      gb: [4.4, 0.55],
      gc: [4.4, 0.5],
    };
    this.q = {};
    for (const k in Z) this.q[k] = spring(...(Z as any)[k]);
    this.g = {};
    this.E = new THREE.Euler();
    this.C = new V3();
    this.L = new THREE.Matrix4();
    this.aim = 0;
    this.muz = new V3(0, 0, -0.2); // 槍口（艦體座標）
    this.F = {}; // 掛零件用的座標：W 武器 C 胸 P 骨盆 L/R 手 FL/FR 前臂
    for (const k of 'CPLR') this.F[k] = null;
    this.F.W = new THREE.Matrix4();
    this.wv = {
      a: new V3(),
      c: new V3(),
      L: new V3(),
      R: new V3(),
      ar: new THREE.Quaternion(),
      cr: new THREE.Quaternion(),
      Lq: new THREE.Quaternion(),
      Rq: new THREE.Quaternion(),
    }; // 換武器時平滑移動的握法
    for (const k of ['L', 'R']) {
      (J as any)['up' + k].rotation.order = (J as any)['th' + k].rotation.order = 'XZY'; // 最後才扭轉，扭的是手臂自己的軸
    }
    this._a = new V3();
    this._b = new V3();
    this._s = new V3();
    this._r = new THREE.Quaternion();
    this._i = new THREE.Quaternion();
    this._o = new V3(1, 1, 1);
    this.T = {
      x: new V3(),
      y: new V3(),
      z: new V3(),
      s: new V3(),
      t: new V3(),
      e: new V3(),
      p: new V3(),
      m: new THREE.Matrix4(),
      m2: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      qc: new THREE.Quaternion(),
      qa: new THREE.Quaternion(),
      eu: new THREE.Euler(),
      qw: new THREE.Quaternion(),
      qh: new THREE.Quaternion(),
      one: new V3(1, 1, 1),
    };
  }
  // 站直時每根骨頭的位置，要在開始動之前記下來
  rest(): M4[] {
    this.J.root.updateMatrixWorld(true);
    return this.B.map((b: any) => b?.matrixWorld.clone()); // 19 號骨頭沒有掛在身上
  }
  // 每個角的縫隙陰影：照站直時的樣子，連背包一起算，存成 0–255。own 之前是星艦的零件，不算
  *shade(P: any, N: any, B: any, own: number, rest: M4[]) {
    const Q = new Float32Array(P.length),
      R = new Float32Array(P.length),
      v = this._a,
      mine = (i: number) => i >= own && B[i] !== 19;
    for (let i = 0; i < B.length; i++) {
      if (!mine(i) && B[i]) continue;
      const M = rest[B[i]];
      v.fromArray(P, i * 3)
        .applyMatrix4(M)
        .toArray(Q, i * 3);
      v.fromArray(N, i * 3)
        .transformDirection(M)
        .toArray(R, i * 3);
    }
    yield;
    const A = yield* facet.shade(Q, R, mine, (i: any) => mine(i) || !B[i]);
    return Uint8Array.from(A, x => Math.round(x * 255));
  }
  // 胸、頭、左臂的造型在 armor.ts。材質：0 白漆裝甲 1 青綠 2 窯火 3 噴口 5 骨架金屬 6 橘漆 7 目鏡 8 光刃 9 拋光金屬
  build(add: any, on: any) {
    const L = (m: number, S: any, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => add(loft(S), m, x, y, z, rx, ry, rz),
      B = (S: any, b = 0.0022) => Object.assign(S, { b }), // 大塊裝甲：上下緣倒角
      cy = (a: any, b: any, h: any, n = 12) => new THREE.CylinderGeometry(a, b, h, n),
      H = PI / 2;
    on(8);
    L(5, [
      [-0.024, 0.01, 0.011],
      [-0.008, 0.021, 0.014],
      [0.012, 0.017, 0.012],
    ]);
    L(
      0,
      [
        [-0.034, 0.007, 0.004],
        [-0.004, 0.012, 0.005],
        [0.008, 0.011, 0.004],
      ],
      0,
      0,
      -0.014,
      0.1,
    );
    L(
      1,
      [
        [-0.026, 0.005, 0.003],
        [-0.006, 0.008, 0.004],
      ],
      0,
      0,
      0.015,
    );
    for (const s of [-1, 1]) {
      L(
        0,
        B(
          [
            [-0.036, 0.007, 0.012],
            [-0.006, 0.01, 0.015],
            [0.007, 0.008, 0.012],
          ],
          0.0018,
        ),
        s * 0.031,
        0,
        0.001,
        0,
        0,
        s * 0.26,
      );
      L(
        6,
        [
          [-0.03, 0.0024, 0.006],
          [-0.012, 0.0024, 0.008],
        ],
        s * 0.0412,
        -0.004,
        0.001,
        0,
        0,
        s * 0.26,
      );
      L(
        0,
        [
          [-0.028, 0.006, 0.003],
          [-0.002, 0.009, 0.004],
        ],
        s * 0.013,
        0,
        -0.0165,
        0.16,
        0,
        s * 0.1,
      );
      L(
        0,
        [
          [-0.04, 0.007, 0.003],
          [-0.004, 0.011, 0.004],
        ],
        s * 0.014,
        0,
        0.0185,
        -0.2,
        0,
        s * 0.14,
      );
      L(
        6,
        [
          [-0.04, 0.0072, 0.0032],
          [-0.035, 0.0078, 0.0034],
        ],
        s * 0.014,
        0,
        0.0187,
        -0.2,
        0,
        s * 0.14,
      );
    }
    on(25);
    L(5, [
      [-0.008, 0.0125, 0.0105],
      [0.004, 0.0145, 0.0115],
      [0.016, 0.015, 0.012],
    ]);
    for (let i = 0; i < 2; i++)
      L(
        0,
        [
          [-0.005 + i * 0.009, 0.0115 + i * 0.0015, 0.004],
          [0.002 + i * 0.009, 0.0125 + i * 0.0015, 0.005],
        ],
        0,
        0,
        -0.0105,
      );
    L(
      1,
      [
        [-0.004, 0.004, 0.008],
        [0.01, 0.005, 0.009],
      ],
      -0.0135,
      0,
      0,
    );
    L(
      1,
      [
        [-0.004, 0.004, 0.008],
        [0.01, 0.005, 0.009],
      ],
      0.0135,
      0,
      0,
    );
    const K = new Plating(add);
    on(9);
    armor.chest(K);
    on(10);
    armor.head(K);
    for (const s of [-1, 1]) {
      const k = s > 0 ? 1 : 0;
      if (s < 0) {
        // 左臂先換成新造型，右臂還是舊的（使用者看過再決定要不要全身一起換）
        on(11 + k);
        armor.upper(K, s);
        on(26 + k);
        armor.pauldron(K, s);
        on(13 + k);
        armor.fore(K, s);
        on(28 + k);
        armor.hand(K, s);
      } else {
        on(11 + k);
        add(new THREE.OctahedronGeometry(0.0125, 1), 5, 0, 0, 0);
        L(5, [
          [-0.052, 0.0075, 0.0075],
          [-0.004, 0.0085, 0.0085],
        ]);
        on(26 + k);
        L(
          0,
          B(
            [
              [-0.03, 0.0165, 0.02, 0.4, s * 0.004],
              [-0.008, 0.0205, 0.0245, 0.4, s * 0.003],
              [0.012, 0.017, 0.0205],
              [0.021, 0.009, 0.012],
            ],
            0.0026,
          ),
          s * 0.009,
          0.002,
          0,
          0,
          0,
          s * 0.14,
        );
        L(
          1,
          [
            [-0.027, 0.0035, 0.0215],
            [-0.01, 0.004, 0.0255],
          ],
          s * 0.0265,
          0.002,
          0,
          0,
          0,
          s * 0.14,
        );
        L(
          6,
          [
            [0.0, 0.003, 0.009],
            [0.01, 0.0026, 0.007],
          ],
          s * 0.0285,
          0.0,
          0,
          0,
          0,
          s * 0.14,
        );
        on(13 + k);
        add(cy(0.0088, 0.0088, 0.021), 5, 0, 0, 0, 0, 0, H);
        L(5, [
          [-0.054, 0.0068, 0.0068],
          [0, 0.0075, 0.0075],
        ]);
        L(
          0,
          B(
            [
              [-0.05, 0.01, 0.011],
              [-0.04, 0.0125, 0.014],
              [-0.016, 0.014, 0.0165],
              [-0.006, 0.0095, 0.0115],
            ],
            0.0018,
          ),
          s * 0.001,
          0,
          0.001,
        );
        L(
          1,
          [
            [-0.046, 0.0026, 0.0085],
            [-0.012, 0.0036, 0.012],
            [0.012, 0.0015, 0.004, 0.35, 0, 0.006],
          ],
          s * 0.0155,
          0,
          0.001,
        );
        on(28 + k);
        add(cy(0.0062, 0.0062, 0.014, 10), 5, 0, 0, 0, 0, 0, H);
        L(5, [
          [-0.014, 0.007, 0.0062],
          [-0.002, 0.0074, 0.007],
        ]);
        L(
          0,
          [
            [-0.01, 0.003, 0.0075],
            [0.001, 0.0036, 0.0085],
          ],
          s * 0.0062,
          0,
          0,
        );
        for (let i = 0; i < 3; i++)
          L(
            5,
            [
              [-0.024, 0.0021, 0.0024],
              [-0.012, 0.0023, 0.0028],
            ],
            (i - 1) * 0.0047,
            0,
            -0.0018,
            0.3,
          );
        L(
          5,
          [
            [-0.019, 0.002, 0.0024],
            [-0.008, 0.0024, 0.0028],
          ],
          -s * 0.0072,
          0,
          -0.004,
          0.5,
          0,
          -s * 0.35,
        );
      }
      on(15 + k);
      add(cy(0.0112, 0.0112, 0.026), 5, 0, 0, 0, 0, 0, H);
      L(5, [
        [-0.074, 0.0085, 0.009],
        [0, 0.0105, 0.011],
      ]);
      L(
        0,
        B(
          [
            [-0.064, 0.0125, 0.014],
            [-0.036, 0.016, 0.018],
            [-0.012, 0.015, 0.0165],
            [-0.004, 0.01, 0.012],
          ],
          0.0022,
        ),
        s * 0.002,
        0,
        -0.001,
      );
      L(
        1,
        [
          [-0.058, 0.0028, 0.011],
          [-0.018, 0.0034, 0.0135],
        ],
        s * 0.0175,
        0,
        -0.001,
      );
      on(17 + k);
      add(cy(0.0108, 0.0108, 0.026), 5, 0, 0, 0, 0, 0, H);
      L(
        6,
        [
          [-0.012, 0.0085, 0.004],
          [0.002, 0.011, 0.006],
          [0.015, 0.0065, 0.0035],
        ],
        0,
        0,
        -0.0135,
        -0.08,
      );
      L(5, [
        [-0.086, 0.0085, 0.0095],
        [-0.004, 0.009, 0.0095],
      ]);
      L(
        0,
        B(
          [
            [-0.082, 0.0125, 0.014, 0.4, 0, -0.001],
            [-0.066, 0.0165, 0.0185],
            [-0.03, 0.019, 0.0225, 0.4, 0, 0.003],
            [-0.012, 0.013, 0.016],
          ],
          0.0024,
        ),
        s * 0.001,
        0,
        0.001,
      );
      L(
        1,
        [
          [-0.072, 0.0034, 0.012],
          [-0.03, 0.0046, 0.017],
          [-0.002, 0.002, 0.008, 0.35, 0, 0.007],
        ],
        s * 0.0205,
        0,
        0.004,
      );
      L(
        5,
        [
          [-0.056, 0.0095, 0.006],
          [-0.026, 0.011, 0.008],
        ],
        0,
        0,
        0.026,
      );
      add(cy(0.0062, 0.0082, 0.01, 12), 3, 0, -0.06, 0.026);
      on(30 + k);
      add(cy(0.0085, 0.0085, 0.02), 5, 0, 0, 0, 0, 0, H);
      L(5, [
        [-0.01, 0.0085, 0.011],
        [0.002, 0.0095, 0.011],
      ]);
      L(0, [
        [-0.023, 0.0128, 0.03, 0.45, 0, -0.008],
        [-0.014, 0.012, 0.024, 0.45, 0, -0.005],
        [-0.004, 0.0088, 0.012],
      ]);
      L(
        6,
        [
          [-0.022, 0.011, 0.006],
          [-0.014, 0.0085, 0.005],
        ],
        0,
        0,
        -0.034,
      );
      L(
        5,
        [
          [-0.023, 0.01, 0.005],
          [-0.013, 0.007, 0.004],
        ],
        0,
        0,
        0.02,
      );
    }
    on(19);
    add(cy(0.0038, 0.0038, 0.03, 12), 9, 0, 0.004, 0);
    L(6, [
      [-0.017, 0.0085, 0.006],
      [-0.011, 0.006, 0.005],
    ]);
    L(8, [
      [-0.019, 0.0052, 0.0024, 0.5],
      [-0.2, 0.0062, 0.0022, 0.5],
      [-0.262, 0.0006, 0.0006, 0.5],
    ]);
    K.done();
  }
  /* 姿勢表：只寫和基本站姿不同的角度。軀幹 rx 前後傾 rz 側傾 w* 腰 tw/tp 胸 h* 頭；左臂 lx 前舉 lz 外張 le 肘 lw/lt 腕；右臂 rX rz_ re rw/rt；左腿 ax az ak 膝 af 踝；右腿 b* */
  P = {
    dash: {
      rx: -1.4,
      rz: 0,
      wx: -0.05,
      tw: 0,
      tp: -0.12,
      hx: 1.12,
      hy: 0,
      lx: -0.95,
      lz: 0.24,
      le: 0.1,
      lw: -0.4,
      rX: -0.75,
      rz_: 0.24,
      re: 0.12,
      ax: -0.1,
      ak: -0.12,
      az: 0.05,
      af: 0.95,
      bx: -0.22,
      bk: -0.18,
      bz: 0.05,
      bf: 0.95,
    },
    brake: {
      rx: 0.34,
      wx: -0.28,
      tw: 0,
      tp: -0.24,
      hx: 0.05,
      lx: 0.95,
      lz: 0.95,
      le: 0.62,
      lw: 0.5,
      rX: 0.55,
      rz_: 0.85,
      re: 0.85,
      ax: 1.12,
      ak: -1.05,
      az: 0.26,
      af: -0.42,
      bx: 0.78,
      bk: -0.62,
      bz: 0.28,
      bf: -0.42,
    },
    hit: {
      rx: 0.3,
      wx: 0.26,
      tp: 0.34,
      hx: -0.45,
      lx: -0.25,
      lz: 1.0,
      le: 0.9,
      rX: -0.1,
      rz_: 0.9,
      re: 1.1,
      ax: 0.7,
      ak: -0.9,
      bx: 0.35,
      bk: -1.1,
    },
    stun: {
      rx: 0.15,
      wx: -0.3,
      tp: -0.42,
      hx: -0.75,
      lx: 0.12,
      lz: 0.42,
      le: 0.22,
      lw: 0.5,
      rX: 0.05,
      rz_: 0.38,
      re: 0.18,
      rw: 0.5,
      ax: 0.38,
      ak: -0.75,
      az: 0.2,
      af: 0.7,
      bx: 0.02,
      bk: -0.5,
      bz: 0.22,
      bf: 0.8,
    },
    coil: {
      rx: -0.62,
      wx: -0.42,
      tp: -0.3,
      tw: 0,
      hx: 0.95,
      lx: -0.95,
      lz: 0.42,
      le: 0.95,
      lw: -0.5,
      rX: -0.85,
      rz_: 0.4,
      re: 1.0,
      ax: 1.62,
      ak: -2.15,
      az: 0.18,
      af: 0.55,
      bx: 1.12,
      bk: -1.95,
      bz: 0.18,
      bf: 0.8,
      py: -0.022,
    },
    warp: {
      rx: -1.34,
      wx: 0.04,
      tw: -0.1,
      tp: 0.02,
      hx: 1.14,
      lx: 2.72,
      lz: 0.1,
      le: 0.08,
      lw: 0.1,
      rX: -0.55,
      rz_: 0.2,
      re: 0.12,
      ax: -0.06,
      ak: -0.14,
      az: 0.04,
      af: 1.0,
      bx: 0.34,
      bk: -0.85,
      bz: 0.05,
      bf: 0.9,
    },
    turn: {
      rx: 0.52,
      wx: -0.22,
      tw: 0,
      tp: -0.2,
      hx: -0.28,
      lx: 0.55,
      lz: 1.1,
      le: 0.45,
      lw: 0.4,
      rX: 0.35,
      rz_: 1.0,
      re: 0.6,
      ax: 1.05,
      ak: -0.62,
      az: 0.3,
      af: -0.3,
      bx: 0.92,
      bk: -0.4,
      bz: 0.34,
      bf: -0.3,
    },
    eye: {
      rx: 0,
      rz: 0,
      wx: 0,
      wy: 0,
      wz: 0,
      tp: -0.04,
      tw: -0.1,
      hx: 0,
      hy: 0,
      hz: 0,
      lx: 0.92,
      lz: 0.26,
      le: 1.12,
      lw: -0.25,
      rX: 0.88,
      rz_: 0.2,
      re: 0.7,
      rw: 0,
      rt: 0,
    },
    up: {
      rx: -0.15,
      tw: -0.75,
      tp: 0.15,
      lx: 2.55,
      lz: 0.75,
      le: 0.75,
      rX: 0.2,
      rz_: 0.7,
      re: 0.9,
      ax: 0.95,
      ak: -1.5,
      az: 0.12,
      bx: -0.35,
      bk: -0.5,
      bz: 0.2,
      hy: 0.35,
      hx: 0,
      wy: -0.35,
      lw: 0.3,
    },
    down: {
      rx: -0.45,
      tw: 0.95,
      tp: -0.35,
      lx: 1.05,
      lz: -0.85,
      le: 0.05,
      rX: -0.7,
      rz_: 0.9,
      re: 0.5,
      ax: 0.2,
      ak: -0.7,
      az: 0.3,
      bx: -0.6,
      bk: -0.3,
      bz: 0.3,
      hy: -0.4,
      hx: 0.2,
      wy: 0.35,
      lw: -0.3,
    },
  };
  // 後座力：武器往後退、槍口往上跳，再經過肩膀傳到腰。輕重由武器表決定
  jolt(k: number, hit?: any) {
    const q = this.q,
      R = hit ? { z: 0.5, p: 0.4, b: 1.2, y: Math.sign(k) } : rack.R.k,
      a = Math.abs(k);
    q.gz.v += 0.85 * a * R.z;
    q.gp.v += 7 * a * R.p;
    q.gc.v += rnd(-1.6, 1.6) * a * R.p;
    q.tp.v += 1.9 * a * R.b;
    q.wx.v += 1.1 * a * R.b;
    q.tw.v -= 2.2 * a * R.y;
    q.wy.v -= 1.2 * a * R.y;
    q.hx.v += 0.9 * a * R.b;
    q.rx.v += 0.7 * a * R.b;
    q.pl.v += 3 * a * R.b;
    q.pr.v += 4 * a * R.b;
    q.ax.v += 1.2 * a * R.b;
    q.bx.v -= 0.9 * a * R.b;
    q.ak.v -= 1.5 * a * R.b;
    motion.surge.v -= 1.5 * a * R.b;
  }
  /* 兩段式手臂：手腕要到 T、手掌朝 Q，手肘偏向 pole，反推上臂與前臂的角度；w 是採用多少（0＝照姿勢，1＝完全握住） */
  reach(k: string, T: any, Q: any, pole: any, w: number) {
    const J = this.J,
      U = J['up' + k],
      f = J['fo' + k],
      h = J['ha' + k],
      { x, y, z, s, e, m, q, q2, qc } = this.T,
      a = 0.052,
      b = 0.055;
    s.setFromMatrixPosition(U.matrixWorld);
    y.subVectors(T, s);
    const d = clamp(y.length(), 0.034, 0.1064);
    y.normalize();
    const c = (a * a + d * d - b * b) / (2 * a * d);
    e.copy(pole).addScaledVector(y, -pole.dot(y)).normalize();
    // 上臂方向，再用它建立「y 朝肩膀、z 朝手肘外側」的座標
    const u = e.multiplyScalar(Math.sqrt(Math.max(0, 1 - c * c))).addScaledVector(y, c);
    const fd = this._b.copy(y).multiplyScalar(d).addScaledVector(u, -a).divideScalar(b);
    z.copy(pole).addScaledVector(u, -pole.dot(u));
    const bend = Math.acos(clamp(u.dot(fd), -1, 1));
    y.copy(u).negate();
    z.normalize();
    x.crossVectors(y, z);
    q.setFromRotationMatrix(m.makeBasis(x, y, z));
    // q：上臂的朝向（艦體座標）；qc：胸口的朝向
    U.quaternion.slerp(
      q2
        .copy(qc)
        .multiply(J['cl' + k].quaternion)
        .invert()
        .multiply(q),
      w,
    );
    f.rotation.x = lerp(f.rotation.x, bend, w);
    q.multiply(this._r.setFromAxisAngle(this._s.set(1, 0, 0), bend))
      .invert()
      .multiply(Q);
    h.quaternion.slerp(q, w);
  }
  /* 手指：招式有指定就照招式，握著武器時握緊，空手時半握；揮刀的那隻手握拳 */
  grip(R: any, sm: (n: number) => number) {
    ['L', 'R'].forEach((k, i) => {
      const far = k === 'R' && rack.id === 'lance' ? rack.hide : 0,
        on = R[k] && !(moves.free(k) > 0.5) ? 1 - far : 0,
        to = moves.fist(k) ?? (lance.w > 0.5 && k === 'L' ? -0.8 : lance.r > 0.4 && k === 'R' ? -1 : on * 0.75),
        h = (this.hold[i] += (to - this.hold[i]) * sm(to > this.hold[i] ? 26 : 14)),
        a = h > 0 ? h * 0.62 : h * 0.42,
        J = this.J;
      J['fi' + k].rotation.x = a;
      J['ti' + k].rotation.x = a * 1.25;
      J['tu' + k].rotation.x = a * 0.8;
    });
  }
  /* 每幀：把「站姿＋武器架勢＋正在出的招＋身體的慣性」加成每個關節的目標角度，交給彈簧去追；
     再讓雙手去握武器、把艦上零件掛到武器該在的地方，最後算成骨頭矩陣。
     m 變形進度 0–1，fly 飛行程度，t 時間，tgt 瞄準方向（艦體座標），aim 是否舉槍，cut 揮刀中 */
  pose(rd: number, { eye, m, fly, t, tgt, aim, kick, cut }: any) {
    const q = this.q,
      J = this.J,
      X = motion,
      W = X.w,
      o = this.g,
      F = fly,
      T = this.T,
      sm = (n: number) => 1 - Math.exp(-rd * n),
      b = Math.sin(t * 1.3),
      sh = Math.sin(t * 0.43) * (1 - F),
      fp = eye > 0.5 && !cut,
      L = (a: number, c: number) => a + (c - a) * F;
    rack.step(rd);
    moves.step(rd);
    const R = rack.R;
    // 舉槍：先往回收一下（0.05 秒），再一口氣推出去
    if (!aim || cut) this.wind = 0.05;
    else this.wind = Math.max(0, this.wind - rd);
    const pull = aim && !cut && this.wind > 0 && this.aim < 0.5;
    this.aim += (aim * (1 - W.stun) * (cut ? 0 : 1) - this.aim) * sm(aim && !cut ? (pull ? 6 : 30) : 5);
    const A = this.aim;
    // 基本：懸浮站姿（呼吸、重心慢慢換腳、膝蓋微彎）與巡航俯衝；舉槍時就算在飛也會把上身撐起來
    const lay = F * (1 - A * 0.5);
    Object.assign(o, {
      rx: -lay * 1.16,
      ry: 0,
      rz: sh * 0.05,
      wx: L(0.02 + b * 0.014, -0.06),
      wy: sh * 0.06,
      wz: -sh * 0.06,
      tw: (1 - F) * -0.12,
      tp: -0.05 + b * 0.018,
      tr: sh * 0.03,
      hx: lay * 0.98,
      hy: (0.12 + Math.sin(t * 0.31) * 0.14) * (1 - F),
      hz: 0,
      lx: L(0.22 + b * 0.03, -0.45),
      ly: 0,
      lz: L(0.24 + b * 0.014, 0.3),
      le: L(0.55, 0.25),
      lw: L(0.08, -0.25),
      lt: 0,
      rX: L(0.3 - b * 0.03, -0.25),
      rv: 0,
      rz_: L(0.24, 0.28),
      re: L(0.6, 0.3),
      rw: 0,
      rt: 0,
      ax: L(0.36 + b * 0.024 - sh * 0.1, -0.1),
      av: 0.08,
      az: 0.13,
      ak: L(-0.56 + sh * 0.14, -0.22),
      af: L(0.24, 0.8),
      bx: L(-0.08 - b * 0.024 + sh * 0.1, 0.12),
      bv: -0.1,
      bz: 0.16,
      bk: L(-0.36 - sh * 0.14, -0.62),
      bf: L(0.46, 0.8),
      py: b * 0.002 - Math.abs(sh) * 0.0016,
      gx: 0,
      gy: 0,
      gz: 0,
      gp: 0,
      gb: 0,
      gc: 0,
    });
    const mix = (P: any, w: number) => {
      if (w > 0) for (const k in P) o[k] += (P[k] - o[k]) * w;
    };
    // 武器架勢：沒舉槍時也看得出一點，舉槍時完全擺開
    const sw = (0.45 + 0.55 * A) * (1 - F * (0.75 - 0.4 * A)) * (1 - W.stun);
    for (const k in R.s) o[k] += R.s[k] * sw;
    if (lance.w > 0.01) for (const k in LANCE.wind) o[k] += LANCE.wind[k] * lance.w * (fp ? 0.4 : 1);
    if (lance.open > 0.01) for (const k in LANCE.brace) o[k] += LANCE.brace[k] * lance.open * (fp ? 0.4 : 1);
    if (lance.r > 0.01) for (const k in LANCE.call) o[k] += LANCE.call[k] * lance.r * (fp ? 0.4 : 1);
    grapple.pose(o, fp ? 0.4 : 1);
    // 全身轉向目標：骨盆、腰、胸各分一點，頭完全看過去
    const yw = clamp(Math.atan2(-tgt.x, -tgt.z), -1.25, 1.25),
      pt = Math.asin(clamp(tgt.y, -1, 1));
    o.ry += yw * 0.22 * A;
    o.wy += yw * 0.3 * A;
    o.tw += yw * 0.42 * A;
    o.wx += pt * 0.24 * A;
    o.tp += pt * 0.3 * A;
    // 待機：重心落在一腳、胯與肩往反方向斜成 S 型，胸口起伏；頭先看向準心，身體慢一點跟過去
    const idle =
      clamp((1 - F) / 0.75, 0, 1) *
      (1 - A) *
      (1 - lance.w) *
      (1 - W.stun) *
      (cut || fp ? 0 : 1) *
      (1 - Math.min(1, flight.mv.length()));
    X.air = Math.sin(t * 1.3 - 0.9) * idle;
    if (idle > 0.01) {
      o.rz += 0.12 * idle;
      o.wz -= 0.2 * idle;
      o.tr += 0.13 * idle;
      o.wx -= 0.1 * idle;
      o.tp += (0.09 + b * 0.035) * idle;
      o.ax += 0.24 * idle;
      o.ak -= 0.42 * idle;
      o.bx -= 0.06 * idle;
      o.bk -= 0.04 * idle;
      o.hy += yw * 0.6 * idle;
      o.hx += pt * 0.45 * idle;
      o.tw += yw * 0.14 * idle;
      o.wy += yw * 0.06 * idle;
    }
    // 閒了十秒左右就動一動；一有動作立刻接過去
    this.bored = idle > 0.9 && !moves.cur && !CALM ? this.bored + rd : 0;
    if (this.bored > 9) moves.play('rest', this.fidget++);
    else if (idle < 0.5) moves.stop('rest');
    if (flight.burn > 0.02 && !A) mix(THRUST.fwd, flight.burn * 0.75);
    // 推搖桿移動：全身順著那個方向，衝刺越久姿勢越完整；舉槍時收小，槍口才不會飄
    const mv = flight.mv,
      mk = (0.55 + 0.35 * flight.run) * (1 - A * 0.7);
    if (mv.x) mix(SIDE[mv.x > 0 ? 1 : 0], Math.abs(mv.x) * mk);
    if (mv.y)
      mix(
        rig.mode === 'orbit' ? THRUST[mv.y > 0 ? 'up' : 'down'] : THRUST[mv.y > 0 ? 'fwd' : 'back'],
        Math.abs(mv.y) * mk,
      );
    for (const k of ['warp', 'turn', 'coil', 'stun']) mix((this.P as any)[k], (W as any)[k]);
    moves.at(o);
    if (fp) mix(this.P.eye, 1); // 第一人稱：身體擺正，手臂由武器決定
    // 慣性：軀幹先傾、頭看向彎內、腿和手被甩向外側；加速時手腳往後飄，煞車時往前甩
    const g = fp ? 0.3 : 1,
      y = clamp(X.trail.x, -2.4, 2.4) * g,
      n = clamp(X.lean.x, -2, 2) * g,
      u = clamp(X.surge.x, -1.6, 1.6) * g,
      v = clamp(X.side.x, -1.6, 1.6) * g,
      p = clamp(X.pit.x, -2.2, 2.2) * g; // 第一人稱收小，手臂才不會甩到眼前
    o.wz += n * 0.14;
    o.wy += y * 0.12;
    o.tw += n * 0.12;
    o.tr -= n * 0.08;
    o.hy += n * 0.22;
    o.hx += p * 0.16;
    o.wx += p * 0.09 - u * 0.12;
    o.tp -= u * 0.12;
    o.rz -= v * 0.16;
    o.lx -= u * 0.46 + p * 0.12;
    o.rX -= u * 0.4 + p * 0.12;
    o.le += Math.abs(u) * 0.18;
    o.re += Math.abs(u) * 0.15;
    o.lz += Math.max(0, y) * 0.2 + v * 0.22;
    o.rz_ += Math.max(0, -y) * 0.2 - v * 0.22;
    o.lw -= u * 0.4;
    o.ax -= u * 0.42 + p * 0.16;
    o.bx -= u * 0.36 + p * 0.16;
    o.ak -= Math.abs(u) * 0.26 + Math.abs(y) * 0.1;
    o.bk -= Math.abs(u) * 0.22 + Math.abs(y) * 0.1;
    o.az += y * 0.16 + v * 0.18;
    o.bz -= y * 0.16 + v * 0.18;
    o.af += u * 0.2;
    o.bf += u * 0.2;
    o.lt += y * 0.2;
    o.pl = o.lz * 0.42 + Math.max(0, o.lx) * 0.1;
    o.pr = o.rz_ * 0.42 + Math.max(0, o.rX) * 0.1;
    if (pull) {
      o.gz += 0.03;
      o.tp += 0.14;
      o.re += 0.4;
    }
    if (kick) {
      // 開火的震動從武器傳到肩膀與腰，雙腿撐開頂住
      const s = Math.sin(t * 61) * kick;
      o.gz += kick * 0.006 + s * 0.0012;
      o.tp += kick * 0.05 + s * 0.012;
      o.wx += kick * 0.03 - s * 0.008;
      o.ax += kick * 0.1;
      o.bx -= kick * 0.1;
    }
    if (W.stun) {
      o.hy += Math.sin(t * 7) * 0.25 * W.stun;
      o.tw += Math.sin(t * 5.3) * 0.2 * W.stun;
    }
    const f = moves.tight(),
      r: any = {};
    for (const k in q) r[k] = sprung(q[k], o[k] || 0, rd, f);
    // 錯拍跟隨：每個部位各自慢半拍，寫成相對上一節的角度。舉槍時收小，槍口才穩；第一人稱幾乎不動
    const lk = (this.loose = (fp ? 0.2 : 1) * (1 - A * 0.55) * (CALM ? 0.4 : 1)),
      { head: lh, chest: lc, hip: lp } = X.late,
      ly = (lp[0] - lc[0]) * lk * 0.5,
      lx = (lp[1] - lc[1]) * lk * 0.5;
    J.root.position.y = r.py;
    J.root.rotation.set(r.rx - lp[1] * lk, r.ry - lp[0] * lk + (CALM ? 0 : moves.turn()), r.rz);
    J.waist.rotation.set(r.wx + lx, r.wy + ly, r.wz);
    J.chest.rotation.set(r.tp + lx, r.tw + ly, r.tr);
    J.head.rotation.set(r.hx + (lc[1] - lh[1]) * lk, r.hy - (r.tw + r.wy) * 0.7 + (lc[0] - lh[0]) * lk, r.hz, 'YXZ');
    J.upL.rotation.set(r.lx, r.ly, -r.lz);
    J.foL.rotation.set(r.le, 0, 0);
    J.haL.rotation.set(r.lw, r.lt, 0);
    J.upR.rotation.set(r.rX, r.rv, r.rz_);
    J.foR.rotation.set(r.re, 0, 0);
    J.haR.rotation.set(r.rw, r.rt, 0);
    // 鎖骨：照上臂現在指的方向（上一幀的，差一幀看不出來）把肩膀往前送、往上提
    for (const [k, sx] of [
      ['L', -1],
      ['R', 1],
    ] as const) {
      const d = this._a.set(0, -1, 0).applyQuaternion(J['up' + k].quaternion),
        c = J['cl' + k].rotation;
      c.y += (sx * clamp(-d.z * 0.34, -0.2, 0.34) - c.y) * sm(18);
      c.z += (sx * clamp((d.y + 0.55) * 0.3, 0, 0.42) - c.z) * sm(18);
    }
    this.grip(R, sm);
    J.thL.rotation.set(r.ax, r.av, -r.az);
    J.shL.rotation.set(Math.min(0.04, r.ak), 0, 0);
    J.anL.rotation.set(clamp(-r.af, -1.1, 0.5), 0, r.az * 0.5);
    J.thR.rotation.set(r.bx, r.bv, r.bz);
    J.shR.rotation.set(Math.min(0.04, r.bk), 0, 0);
    J.anR.rotation.set(clamp(-r.bf, -1.1, 0.5), 0, -r.bz * 0.5);
    J.root.updateMatrixWorld(true);
    // ── 武器放在哪 ──
    const C = J.chest.matrixWorld,
      qc = T.qc.copy(J.root.quaternion).multiply(J.waist.quaternion).multiply(J.chest.quaternion),
      wv = this.wv,
      gl = rack.t > 8 || !this.set ? 1 : sm(24),
      E = T.eu,
      eu = (a: any, to: any) => to.setFromEuler(E.set(a[0], a[1], a[2], 'XYZ'));
    this.set = true;
    wv.a.lerp(this._a.set(...(R.a as [number, number, number])), gl);
    wv.c.lerp(this._a.set(...(R.c as [number, number, number])), gl);
    wv.ar.slerp(eu(R.ar, T.q), gl);
    wv.cr.slerp(eu(R.cr, T.q), gl);
    for (const h of ['L', 'R'])
      if (R[h]) {
        wv[h].lerp(this._a.set(...(R[h][0] as [number, number, number])), gl);
        wv[h + 'q'].slerp(eu(R[h][1], T.q), gl);
      }
    // 瞄準座標：-Z 對準目標，上方跟著胸口與機體
    T.z.copy(tgt).negate();
    T.y.set(0, 1, 0).applyQuaternion(qc).multiplyScalar(0.4);
    T.y.y += 0.6;
    T.x.crossVectors(T.y, T.z).normalize();
    T.y.crossVectors(T.z, T.x);
    const qa = T.qa.setFromRotationMatrix(T.m.makeBasis(T.x, T.y, T.z));
    if (A > 0.01) {
      // 頭看向目標（脖子有極限）
      T.q.copy(qc).invert().multiply(qa);
      const a = 2 * Math.acos(Math.min(1, Math.abs(T.q.w)));
      J.head.quaternion.slerp(T.q, A * Math.min(1, 1.1 / Math.max(a, 1e-3)));
    }
    const P = T.p.set(0, 0.066, 0).applyMatrix4(C),
      qw = T.qw;
    // 平時拿在胸前；巡航時沿著身體指向前方
    this._a.copy(wv.c);
    T.q.copy(wv.cr);
    if (F > 0) {
      this._a.lerp(this._b.set(wv.c.x * 0.8 + 0.01, 0.024, -0.054), F * 0.8);
      T.q.slerp(eu([1.02, 0.12, 0], T.q2), F * 0.9);
    }
    this._a.applyMatrix4(C);
    qw.copy(qc).multiply(T.q);
    P.add(this._b.copy(wv.a).applyQuaternion(qa));
    if (fp) {
      // 第一人稱：武器固定在眼睛右下方
      (R.fp
        ? P.set(...R.fp)
        : P.set(wv.a.x * 0.62 + 0.012, Math.min(-0.03, wv.a.y * 0.4 - 0.026), -0.052)
      ).applyQuaternion(qa);
      P.add(this._b.set(0, 0.016, -0.012).applyMatrix4(J.head.matrixWorld));
    }
    const ae = fp ? Math.max(A, 0.75) : A;
    P.lerpVectors(this._a, P, ae);
    qw.slerp(T.q.copy(qa).multiply(wv.ar), ae);
    P.add(this._b.set(r.gx - v * 0.01 - y * 0.004, r.gy - p * 0.006, r.gz + u * 0.012).applyQuaternion(qw));
    qw.multiply(eu([r.gp - p * 0.06, r.gb + y * 0.08, r.gc - v * 0.1], T.q));
    const WM = this.F.W.compose(P, qw, T.one),
      loose = (1 - W.stun) * (1 - W.coil * 0.7) * (1 - W.warp * 0.7),
      hl = R.L ? (1 - moves.free('L')) * loose * (cut ? 0 : 1) * (1 - lance.w) * (1 - rack.hide) : 0, // 蓄力擲槍時左手伸向目標
      hr = R.R ? (1 - moves.free('R')) * loose : 0,
      mn = R.R ? 'R' : 'L',
      hm = R.R ? hr : hl;
    if (R.w && hm < 1) {
      // 手放開多少，武器就跟著那隻手的動作走多少
      T.m2
        .compose(wv[mn], wv[mn + 'q'], T.one)
        .invert()
        .premultiply(J['ha' + mn].matrixWorld);
      T.m2.decompose(T.t, T.q, T.s);
      P.lerp(T.t, 1 - hm);
      qw.slerp(T.q, 1 - hm);
      WM.compose(P, qw, T.one);
    }
    for (const [h, w, sx] of [
      ['L', hl, -1],
      ['R', hr, 1],
    ])
      if ((w as any) > 0.01) {
        T.t.copy(wv[h]).applyMatrix4(WM);
        T.qh.copy(qw).multiply(wv[h + 'q']);
        this._o2 ||= new V3();
        this.reach(
          h as string,
          T.t,
          T.qh,
          this._o2
            .set((sx as any) * 0.75, -1, 0.3)
            .applyQuaternion(qc)
            .normalize(),
          w as number,
        );
      }
    for (const [k, a, sx] of [
      ['L', r.pl, -1],
      ['R', r.pr, 1],
    ]) {
      const e = E.setFromQuaternion(J['up' + k].quaternion, 'XZY');
      J['pa' + k].rotation.set(clamp(e.x, -1.4, 1.6) * 0.32, 0, lerp(sx * a, clamp(e.z, -0.9, 1.2) * 0.42, 0.5));
    }
    const tw = CALM ? 0 : moves.twirl();
    if (tw) WM.multiply(T.m.makeRotationX(tw));
    this.edge = (this.edge || 0) + ((cut ? 1 : 0) - (this.edge || 0)) * sm(cut ? 30 : 9);
    J.root.updateMatrixWorld(true);
    // ── 零件掛上去 ──
    const FR = this.F;
    FR.C = C;
    FR.P = J.pel.matrixWorld;
    FR.L = J.haL.matrixWorld;
    FR.R = J.haR.matrixWorld;
    FR.FL = J.foL.matrixWorld;
    FR.FR = J.foR.matrixWorld;
    for (let i = 1; i < 8; i++) rack.put(i, FR, tgt);
    rack.F = WM;
    if (R.w) this.muz.set(R.m[0], R.m[1], R.m[2] - (rack.id === 'lance' ? pike.ext : 0)).applyMatrix4(WM);
    else this.muz.set(...(R.m as [number, number, number])).applyMatrix4(C);
    for (let i = 0; i < this.N; i++) {
      const M = this.M[i],
        pa = this.PA[i];
      if (pa != null) {
        M.copy(this.M[pa]);
        this.turn(i, M);
        continue;
      }
      if (i > 7 && !this.B[i]) {
        M.makeScale(0, 0, 0);
        continue;
      }
      const w = i > 0 && i < 8 ? rack.now[i] : this.B[i].matrixWorld,
        u = 1 - clamp((m - this.D[i] * 1.36) / 0.3, 0, 1),
        k = 1 - u * u * u; // 一塊一塊飛到定位，到位時是卡住而不是慢慢滑進去
      if (k <= 0) {
        if (i < 8) {
          M.identity();
          this.turn(i, M);
        } else M.makeScale(0, 0, 0);
        continue;
      }
      if (k >= 1) {
        M.copy(w);
        if (i < 8) this.turn(i, M);
        continue;
      }
      w.decompose(this._a, this._r, this._s);
      if (i < 8) {
        this._a.multiplyScalar(k);
        this._r.slerp(this._i, 1 - k);
        this._s.lerp(this._o, 1 - k);
      } else {
        this._a.lerp(this._b.set(0, 0, 0.05), 1 - k);
        this._s.multiplyScalar(k * (1.9 - 0.9 * k));
        this._r.slerp(this._i, (1 - k) * 0.8);
      }
      M.compose(this._a, this._r, this._s);
      if (i < 8) this.turn(i, M);
    }
  }
  // 艦上零件繞著自己的樞紐轉；角度全是 0 時不動矩陣，零件精準回到原位
  turn(i: number, M: any) {
    const E = this.E,
      C = this.C;
    if (!motion.part(i, E, C) || (!E.x && !E.y && !E.z)) return;
    const L = this.L.makeRotationFromEuler(E),
      v = this._b.copy(C).applyMatrix4(L);
    L.setPosition(C.x - v.x, C.y - v.y, C.z - v.z);
    M.multiply(L);
  }
})();
