/* ───────────── 第一人稱：星艦駕駛艙與機甲座艙 ─────────────
   座艙是另一個小場景，用自己的鏡頭疊在外面的世界上（post.render 先清掉深度再畫），所以低空時不會被近裁面切掉。
   窗框依畫面比例重新搭建：直向手機的窗下緣剛好在搖桿上方，操控台就是搖桿所在的那一塊。
   機甲有兩種：頭盔（hel，臉前一整片會顯示東西的面罩，線條與數字在 helm.ts）與機械目鏡。
   從窗裡看出去的艦艏、機甲手臂與步槍是同一個機體網格，只留下看得到的骨頭，所以舉槍、後座、揮刀都是真的動作。 */
import { loft } from './facet';
import { BONES } from './bones';
import * as THREE from './three';
import { CALM, PI, TUNE, V3, clamp, lerp, sstep } from './core';
import { game } from './state';
import { spring, sprung } from './spring';
import { SUN, camera, post, renderer } from './render';
import { fx } from './fx';
import { store } from './store';
import { rig, univ } from './universe';
import { motion } from './motion';
import { mecha } from './mecha';
import { ship } from './ship';
import { worldLight } from './space';
import { rack } from './rack';
import { blade } from './blade';
import { sfx } from './sound';
import { hud } from './hud';
import { helm } from './helm';
import { suit } from './suit';
import { WEAPONS, charger } from './weapons';
import { LOW, TALL, ui } from './ui';
import { clock } from './loop';
import COCKPIT_FRAG from '../shaders/cockpit.frag';

const COCKPIT_F = COCKPIT_FRAG;
/** 頭盔裡沒在瞄準時，手臂往上抬幾弧度（沒寫是 0.3）；前臂離眼睛太近的不抬，否則會擋住星球 */
const LIFT: Record<string, number> = { rod: 0, quake: 0 };
export const cockpit = new (class {
  declare scene: any;
  declare cam: any;
  declare rig: Group3;
  declare sun: V3;
  e3 = new THREE.Matrix3();
  declare q: Quat;
  declare eye: V3;
  declare key: string;
  declare sx: any;
  declare sy: any;
  declare sz: any;
  declare u: any;
  declare mat: ShaderMat;
  declare bu: any;
  declare body: Mesh3;
  declare mask: any;
  pm = Array.from({ length: 6 }, () => new THREE.Matrix4()); // 會動的零件各自的位置：0 不動的，1–3 指針，4–5 兩根桿
  declare nd: any;
  declare nm: any[];
  declare lev: any[] | null;
  on = false;
  private wide = 0;
  /** 機甲用哪一種：true 頭盔、false 機械目鏡 */
  hel = true;
  k = 0;
  // 要用到機體的模型，所以等機體建好才呼叫（main.ts）
  init() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.02, 60);
    this.rig = new THREE.Group();
    this.scene.add(this.rig);
    this.sun = new V3();
    this.q = new THREE.Quaternion();
    this.eye = new V3();
    this.key = '';
    this.sx = spring(1.9, 0.5);
    this.sy = spring(2, 0.5);
    this.sz = spring(1.5, 0.36);
    const S = ship.u;
    this.u = {
      uSunV: { value: this.sun },
      uSunC: S.uSunC,
      uE: { value: this.e3 }, // 鏡頭座標 → 世界座標，共用的光是世界座標
      uWL_SH: S.uWL_SH,
      uWL_SGDir: S.uWL_SGDir,
      uWL_SGCol: S.uWL_SGCol,
      uWL_Base: S.uWL_Base,
      uWL_In: { value: worldLight.room },
      uCh: S.uCh,
      uTime: S.uTime,
      uWarn: { value: 0 },
      uLit: { value: 0 }, // 頭盔內緣的細燈
      uPm: { value: this.pm },
      t0: { value: this.face(0) },
      t1: { value: this.face(1) },
      t2: { value: this.face(2) },
      uV: { value: [1, 1, 1] }, // 三個錶的讀數
    };
    const vert = `attribute float aM,aP;attribute vec2 aQ;uniform mat4 uPm[6];varying float vM;varying vec2 vQ;varying vec3 vO,vV;invariant gl_Position;void main(){vM=aM;vQ=aQ;vO=position;vec4 p=modelViewMatrix*(uPm[int(aP+.5)]*vec4(position,1.));vV=p.xyz;gl_Position=projectionMatrix*p;}`;
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      side: THREE.DoubleSide,
      transparent: true, // 只有頭盔最裡面那一圈是半透明的
      vertexShader: vert,
      fragmentShader: COCKPIT_F,
    });
    // 同一個形狀，只寫深度：先畫它，被窗框和操控台擋住的地方就不必畫外面的世界
    this.mask = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.DoubleSide,
        colorWrite: false,
        vertexShader: vert,
        fragmentShader: `void main(){gl_FragColor=vec4(0.);}`,
      }),
    );
    this.mask.frustumCulled = this.mask.matrixAutoUpdate = false;
    // 機體：同一份頂點與骨頭，陽光改用鏡頭座標；看不到的骨頭收到裁切範圍外
    const src = ship.hull.material;
    this.bu = {
      ...S,
      uTipC: { value: new V3() }, // 座艙的座標不同，槍尖的光只用 uCh 表現
      uSunW: { value: this.sun },
      uE: { value: this.e3 },
      uShOn: { value: 0 },
      uKeep: { value: new Float32Array(BONES) },
      uProj: { value: new THREE.Matrix4() },
    };
    this.body = new THREE.Mesh(
      ship.hull.geometry,
      new THREE.ShaderMaterial({
        uniforms: this.bu,
        side: THREE.DoubleSide,
        fragmentShader: src.fragmentShader,
        vertexShader: src.vertexShader
          .replace(
            'void main(){',
            `uniform float uKeep[${BONES}];uniform mat4 uProj;void main(){if(uKeep[int(aB+.5)]<.5){gl_Position=vec4(2.,2.,2.,1.);return;}`,
          )
          .replace('vW=w.xyz-cameraPosition', 'vW=w.xyz')
          .replace('projectionMatrix*viewMatrix*w', 'uProj*w'),
      }),
    );
    this.body.frustumCulled = false;
    this.body.matrixAutoUpdate = false;
    this.scene.add(this.body);
    this.nd = [0, 1, 2].map(() => spring(2.2, 0.42));
  }
  // 錶面：只畫一次，指針是另外的立體零件
  face(i: number) {
    const N = 256,
      c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d')!,
      C = N / 2;
    x.fillStyle = '#0b0f11';
    x.fillRect(0, 0, N, N);
    const g = x.createRadialGradient(C, C * 1.2, 10, C, C, C);
    g.addColorStop(0, '#1d2527');
    g.addColorStop(1, '#080b0c');
    x.fillStyle = g;
    x.fillRect(0, 0, N, N);
    for (let k = 0; k <= 30; k++) {
      const a = (-0.75 + (k / 30) * 1.5) * PI - PI / 2,
        b = k % 5 === 0;
      x.strokeStyle = i === 0 && k >= 20 ? '#ff7a45' : b ? '#f1f5f4' : 'rgba(241,245,244,.5)';
      x.lineWidth = b ? 6 : 3;
      x.beginPath();
      x.moveTo(C + Math.cos(a) * C * (b ? 0.54 : 0.6), C + Math.sin(a) * C * (b ? 0.54 : 0.6));
      x.lineTo(C + Math.cos(a) * C * 0.7, C + Math.sin(a) * C * 0.7);
      x.stroke();
    }
    x.fillStyle = '#f1f5f4';
    x.textAlign = 'center';
    x.font = '900 44px "WK Head",sans-serif';
    x.fillText(['速度', '護盾', '星球'][i], C, N * 0.86);
    const t = new THREE.DataTexture(new Uint8Array(x.getImageData(0, 0, N, N).data.buffer), N, N, THREE.RGBAFormat);
    t.flipY = true;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  /** 存檔裡的數字：0 第三人稱、1 機械目鏡、2 頭盔 */
  set(n: number) {
    this.on = n > 0;
    this.hel = n !== 1;
  }
  /** 下一種視角：機甲是 第三人稱 → 頭盔 → 機械目鏡，星艦只有駕駛艙 */
  next() {
    if (this.on && this.hel && ship.mech && !ui.title) {
      this.hel = false;
      this.k = Math.min(this.k, 0.35); // 換一副框，重新滑進來
      this.save();
    } else this.toggle();
  }
  private save() {
    store.s.fpv = this.on ? (this.hel ? 2 : 1) : 0;
    store.mark = '';
    sfx.play('dash', { gain: 0.22, rate: 1.9 });
    hud.set('#bView span', '視角');
  }
  get kind() {
    return ship.m > 0.5 ? (this.hel ? 2 : 1) : 0;
  }
  toggle(v = !this.on) {
    if (ui.title) return;
    if (v !== this.on) this.hel = helm.fresh = true;
    this.on = v;
    this.save();
  }
  // 第一人稱是否正在顯示：斬擊、選單、星球毀滅時自動退回第三人稱
  want() {
    return this.on && !ui.on && !ui.title && !blade.act && blade.k < 0.05 && game.mode !== 'critical';
  }
  /* 搭建座艙。kind 0 星艦 1 機甲目鏡 2 機甲頭盔 */
  build(kind: number) {
    const asp = camera.aspect,
      lf = ui.lift / innerHeight,
      tall = TALL.matches,
      low = LOW.matches,
      key = [kind, asp.toFixed(3), lf.toFixed(3)].join();
    if (key === this.key) return;
    this.key = key;
    for (const o of [...this.rig.children]) {
      this.rig.remove(o);
      if ((o as any).geometry) (o as any).geometry.dispose();
    }
    const T = Math.tan((PI * 25) / 180),
      W = T * asp,
      at = (y: number) => (0.5 - lf - y) * 2 * T,
      top = at(0),
      bot = at(1),
      rim = at(tall ? 0.626 : low ? 0.86 : 0.815),
      r = tall ? 0.04 : low ? 0.052 : 0.046,
      P: any = [],
      M: any = [],
      A: any = [], // 每個頂點屬於哪個會動的零件
      Q: any = [], // 錶面上的位置，其他零件用不到
      seal = (k: number) => {
        while (A.length < M.length) {
          A.push(k);
          Q.push(0, 0);
        }
      },
      v = new V3(),
      m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    const push = (g: any, mat: number, mx: any) => {
        if (g.index) g = g.toNonIndexed();
        const a = g.attributes.position;
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i).applyMatrix4(mx);
          P.push(v.x, v.y, v.z);
          M.push(mat);
        }
      },
      add = (g: any, mat: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
        push(g, mat, m4.compose(new V3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new V3(sx, sy, sz))),
      // 樑：a 到 b，寬 w 深 d，切角截面；tw 讓兩端粗細不同
      bar = (a: number[], b: number[], w: number, d: number, mat: number, tw = 1) => {
        const A = new V3(...a),
          B = new V3(...b),
          Y = B.clone().sub(A),
          L = Y.length();
        Y.divideScalar(L);
        const Z = A.clone().add(B).multiplyScalar(-0.5);
        Z.addScaledVector(Y, -Z.dot(Y)).normalize();
        const X = new V3().crossVectors(Y, Z);
        push(
          loft([
            [0, w, d, 0.4],
            [L, w * tw, d * tw, 0.4],
          ]),
          mat,
          m4.makeBasis(X, Y, Z).setPosition(A),
        );
      },
      box = new THREE.BoxGeometry(1, 1, 1),
      cy = (a: any, b: any, h: any, n = 14) => new THREE.CylinderGeometry(a, b, h, n),
      quad = (a: any, b: any, c: any, d: any, mat: any) => {
        for (const p of [a, b, c, a, c, d]) {
          P.push(...p);
          M.push(mat);
        }
      };
    const soft = (p: number[], k: number, a: number) => {
      P.push(...p);
      M.push(11);
      A.push(0);
      Q.push(k, a);
    };
    const pw = clamp(W * 0.055, 0.012, 0.03),
      dx = tall ? W * 0.56 : low ? 0.118 : Math.min(0.15, W * 0.3),
      dy = rim + r * (tall || low ? 0.2 : 0.8),
      gx = low ? W * 0.2 : 0,
      dz = -0.9;
    if (!kind) {
      // 星艦：兩根前柱、頂樑、一整面操控台
      for (const s of [-1, 1]) {
        const a = [s * W * 0.6, top * 1.1, -1.18],
          b = [s * W * 1.06, rim - 0.03, -1.0];
        bar(a, b, pw, 0.045, 0, 1.35);
        bar(
          a.map((k, i) => (i ? k + (i > 1 ? 0.05 : 0) : k - s * pw * 1.25)),
          b.map((k, i) => (i ? k + (i > 1 ? 0.05 : 0) : k - s * pw * 1.55)),
          pw * 0.22,
          0.01,
          1,
        );
        bar(
          a.map((k, i) => (i > 1 ? k + 0.06 : k)),
          b.map((k, i) => (i > 1 ? k + 0.06 : k)),
          pw * 0.3,
          0.006,
          2,
        );
        for (let i = 1; i < 7; i++) {
          const t = i / 7,
            p = a.map((k, j) => lerp(k, b[j], t));
          add(cy(pw * 0.2, pw * 0.2, 0.01, 6), 2, p[0] + s * pw * 0.55, p[1], p[2] + 0.052, PI / 2);
        }
        bar([s * W * 1.06, rim - 0.03, -1.0], [s * W * 1.5, rim * 0.55, -0.62], pw * 1.2, 0.04, 0);
      }
      bar(
        [-W * 0.66, top * (tall ? 1.02 : 1.0), -1.18],
        [W * 0.66, top * (tall ? 1.02 : 1.0), -1.18],
        pw * 1.1,
        0.05,
        0,
      );
      const N = 28,
        row = (x: number) => {
          const u = x / W,
            h = 0.03 * Math.exp(-Math.pow(x / (dx * 1.5 + r), 4)) + Math.pow(Math.abs(u), 3) * 0.035;
          return [
            [x, rim - 0.05, -1.12],
            [x, rim - 0.022 + h * 0.6, -1.04],
            [x, rim - 0.018 + h * 0.6, -0.985],
            [x, rim - 0.055 + h * 0.4, -0.955],
            [x, rim - 0.085, -0.945],
            [x, lerp(rim, bot, 0.62), -0.8],
            [x, bot * 1.25, -0.6],
          ];
        };
      for (let i = 0; i < N; i++) {
        const a = row(lerp(-1.5, 1.5, i / N) * W),
          b = row(lerp(-1.5, 1.5, (i + 1) / N) * W);
        for (let k = 0; k < 6; k++) quad(a[k], b[k], b[k + 1], a[k + 1], k === 2 || k === 3 ? 1 : 0);
      }
      for (const s of [-1, 1])
        for (let i = 0; i < (tall ? 2 : 5); i++) {
          const x = s * (dx + r * 2.1 + i * 0.03),
            y = rim - 0.118,
            z = -0.915;
          if (Math.abs(x) > W * 1.05) continue;
          add(box, 1, x, y, z, -0.4, 0, 0, 0.022, 0.03, 0.01);
          add(cy(0.003, 0.0036, 0.02, 8), 2, x, y + 0.004, z + 0.012, 0.9 - ((i * 7) % 3) * 0.5);
          add(box, (i * 5) % 4 === 1 ? 5 : 4, x, y + 0.024, z + 0.002, -0.4, 0, 0, 0.009, 0.004, 0.004);
        }
      if (!tall)
        for (const s of [-1, 1])
          add(box, 3, s * (dx + r * 2.1 + 0.06), rim - 0.045, -0.948, -0.3, 0, 0, 0.16, 0.005, 0.004);
    } else if (kind === 2) this.shell(quad, add, seal, box, soft, { W, top, bot, tall, low });
    else {
      // 機甲：頭盔的窄目鏡框，外厚內薄往眼前收
      const by = rim - 0.012,
        ty = top * (tall ? 0.86 : 0.88),
        sx = W * (tall ? 0.955 : 0.93),
        pts = [
          [-sx, lerp(by, ty, 0.62)],
          [-sx * 0.8, ty],
          [-sx * 0.2, ty * (tall ? 1.0 : 1.0)],
          [0, ty * 0.955],
          [sx * 0.2, ty],
          [sx * 0.8, ty],
          [sx, lerp(by, ty, 0.62)],
          [sx * 0.93, lerp(by, ty, 0.2)],
          [sx * 0.66, by],
          [sx * 0.18, by],
          [0, by + 0.012],
          [-sx * 0.18, by],
          [-sx * 0.66, by],
          [-sx * 0.93, lerp(by, ty, 0.2)],
        ],
        cx = 0,
        cyy = (ty + by) / 2,
        ringP = (k: number, z: number) => pts.map(([x, y]) => [cx + (x - cx) * k, cyy + (y - cyy) * k, z]),
        R = [
          [1.0, -1.06, 0],
          [0.992, -1.03, 1],
          [1.012, -1.015, 2],
          [1.022, -1.01, 1],
          [1.055, -0.985, 0],
          [1.2, -0.93, 1],
          [1.26, -0.9, 0],
          [2.4, -0.62, 0],
        ].map(([k, z, m]) => [ringP(k, z), m]);
      for (let j = 0; j + 1 < R.length; j++)
        for (let i = 0; i < pts.length; i++) {
          const n = (i + 1) % pts.length;
          quad((R[j][0] as any)[i], (R[j][0] as any)[n], (R[j + 1][0] as any)[n], (R[j + 1][0] as any)[i], R[j][1]);
        }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++)
          add(
            box,
            i === 0 ? 5 : 4,
            s * sx * 0.985,
            lerp(by, ty, 0.36 + i * 0.055),
            -0.975,
            0,
            -s * 0.5,
            0,
            0.006,
            0.01,
            0.005,
          );
        for (let i = 0; i < 3; i++)
          add(box, 1, s * sx * (0.4 + i * 0.12), by - 0.03, -0.955, -0.5, 0, s * 0.1, 0.03, 0.008, 0.012);
      }
      add(box, 3, 0, ty * 0.99 + 0.018, -0.985, 0.3, 0, 0, 0.055, 0.01, 0.01);
    }
    this.nm = [];
    if (kind < 2) {
      // 三個實體儀表：速度、護盾、星球完整度
      const bezel = new THREE.TorusGeometry(r * 1.08, r * 0.15, 8, 36),
        X = [gx - dx, gx, gx + dx];
      X.forEach((x, i) => {
        const z = dz,
          y = dy + (i === 1 ? 0 : -r * 0.12);
        add(cy(r * 1.16, r * 1.02, 0.05, 28), 0, x, y, z - 0.026, PI / 2);
        add(bezel, 2, x, y, z);
        for (let k = 0; k < 4; k++) {
          const a = (k * PI) / 2 + 0.785;
          add(
            cy(r * 0.07, r * 0.07, 0.006, 6),
            1,
            x + Math.cos(a) * r * 1.08,
            y + Math.sin(a) * r * 1.08,
            z + r * 0.15,
            PI / 2,
          );
        }
        add(cy(r * 0.13, r * 0.15, 0.01, 14), 1, x, y, z + 0.01, PI / 2);
      });
      seal(0);
      const at0 = (i: number, z: number) => new V3(X[i], dy + (i === 1 ? 0 : -r * 0.12), dz + z);
      this.nm = X.map((_, i) => {
        push(this.needle(r), 6, m4.identity());
        seal(1 + i);
        const n = new THREE.Object3D();
        n.position.copy(at0(i, 0.008));
        return n;
      });
      // 錶面：材質 7–9 是第幾個錶
      X.forEach((_, i) => {
        const d = new THREE.CircleGeometry(r * 1.02, 36).toNonIndexed(),
          p = at0(i, 0.001);
        push(d, 7 + i, m4.makeTranslation(p.x, p.y, p.z));
        seal(0);
        Q.splice(-d.attributes.uv.array.length, Infinity, ...d.attributes.uv.array);
      });
    }
    // 星艦：左手油門桿、右手操縱桿會跟著動
    this.lev = null;
    if (!kind && !tall) {
      const L = (knob: boolean, k: number) => {
          add(cy(0.0065, 0.0085, 0.1, 10), 2, 0, 0.05, 0);
          add(cy(0.02, 0.024, 0.014, 16), 1, 0, 0, 0);
          if (knob) {
            add(box, 3, 0, 0.105, 0, 0, 0, 0, 0.05, 0.022, 0.024);
            add(box, 1, 0, 0.105, 0.013, 0, 0, 0, 0.04, 0.012, 0.004);
          } else {
            add(
              loft([
                [0.055, 0.011, 0.013, 0.4],
                [0.085, 0.014, 0.016, 0.4],
                [0.125, 0.012, 0.014, 0.4],
                [0.14, 0.009, 0.01, 0.4],
              ]),
              1,
            );
            add(cy(0.0045, 0.0045, 0.01, 10), 3, 0, 0.128, -0.015, PI / 2);
          }
          seal(k);
          return new THREE.Object3D();
        },
        lx = Math.min(W * 0.8, dx + 0.27);
      const a = L(true, 4),
        b = L(false, 5);
      a.position.set(-lx, rim - 0.135, -0.8);
      b.position.set(lx, rim - 0.15, -0.8);
      this.lev = [a, b];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 1));
    g.setAttribute('aP', new THREE.Float32BufferAttribute(A, 1));
    g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 2));
    const f = new THREE.Mesh(g, this.mat);
    f.frustumCulled = false;
    this.rig.add(f);
    this.mask.geometry = g;
    this.cam.aspect = asp;
    if (lf) this.cam.setViewOffset(innerWidth, innerHeight, 0, ui.lift, innerWidth, innerHeight);
    else this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();
    const K = this.bu.uKeep.value.fill(0);
    for (const i of kind ? [2, 3, 11, 12, 13, 14, 19, 28, 29, 40, 41, 42, 43, 44, 45] : [0, 2, 3]) K[i] = 1;
  }
  /* 頭盔：貼著臉的面罩內緣，眉心往下壓、兩頰收窄；兩片甲闔上之後就是螢幕。
     材質 10 是細細的冰藍燈，戴上時才亮 */
  shell(
    quad: any,
    add: any,
    seal: any,
    box: any,
    soft: any,
    s: { W: number; top: number; bot: number; tall: boolean; low: boolean },
  ) {
    const { W, top, bot, tall, low } = s,
      N = 112,
      cy = (top + bot) / 2,
      hx = W * (tall ? 1.0 : 0.985),
      hy = ((top - bot) / 2) * (tall ? 1.0 : 0.985),
      p = (i: number, k: number, z: number) => {
        const a = (i / N) * PI * 2,
          c = Math.cos(a),
          n = Math.sin(a),
          f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.34),
          x = hx * f(c),
          brow = n > 0 ? (tall ? 0.016 : 0.03) * Math.exp(-Math.pow(x / (W * 0.2), 2)) : 0,
          jaw = n < 0 ? Math.pow(Math.abs(x) / hx, 3) * (low ? 0.03 : 0.05) : 0;
        return [x * k, cy + (hy * f(n) - brow + jaw) * k, z];
      },
      R: [number, number, number][] = [
        [1.012, -1.035, 1],
        [1.024, -1.03, 1],
        [1.05, -0.99, 0],
        [1.06, -0.985, 1],
        [1.12, -0.93, 0],
        [1.6, -0.7, 0],
        [2.6, -0.6, 0],
      ];
    for (let j = 0; j + 1 < R.length; j++)
      for (let i = 0; i < N; i++)
        quad(
          p(i, R[j][0], R[j][1]),
          p(i + 1, R[j][0], R[j][1]),
          p(i + 1, R[j + 1][0], R[j + 1][1]),
          p(i, R[j + 1][0], R[j + 1][1]),
          R[j][2],
        );
    seal(0);
    // 最裡面那一圈離眼睛太近，對不到焦：由透明漸漸變黑，中間透出一點冰藍的燈光
    for (const [k0, k1, q0, q1] of [
      [0.94, 0.985, 0, 0.5],
      [0.985, 1.013, 0.5, 1],
    ])
      for (let i = 0; i < N; i++) {
        const v = [p(i, k0, -1.05), p(i + 1, k0, -1.05), p(i + 1, k1, -1.04), p(i, k1, -1.04)];
        for (const j of [0, 1, 2, 0, 2, 3]) soft(v[j], j < 2 ? q0 : q1, (i + (j === 1 || j === 2 ? 1 : 0)) / N);
      }
    // 上下兩片甲：接縫中間是一道折線，內側有肋條與一線光
    const M = 24,
      seam = (x: number) => cy + clamp((Math.abs(x) / W - 0.16) * 0.4, 0, 0.06) - 0.02,
      z = (x: number, y: number) =>
        -1.16 + Math.pow(Math.abs(x) / W, 2) * 0.1 + Math.pow((y - cy) / (top - cy), 2) * 0.07;
    for (const d of [1, -1]) {
      const L = [0, 0.012, 0.02, 0.09, 0.1, 0.3, 0.31, 0.62, 0.63, 1.25].map(k => k * (top - bot) * 0.56),
        mat = [10, 1, 0, 1, 0, 1, 0, 1, 0];
      for (let i = 0; i < M; i++) {
        const a = (i / M - 0.5) * 2.5 * W,
          b = ((i + 1) / M - 0.5) * 2.5 * W,
          q = (x: number, l: number, j: number) => [
            x,
            seam(x) + d * l,
            z(x, seam(x) + d * l) + (j % 2 ? -0.004 : 0.004),
          ];
        for (let j = 0; j + 1 < L.length; j++)
          quad(q(a, L[j], j), q(b, L[j], j), q(b, L[j + 1], j), q(a, L[j + 1], j), mat[j]);
      }
      for (const e of [-1, 1])
        for (const k of [0.34, 0.72])
          add(
            box,
            2,
            e * W * k,
            cy + d * (top - bot) * 0.27,
            -1.1,
            0,
            0,
            e * d * 0.18,
            W * 0.05,
            (top - bot) * 0.34,
            0.02,
          );
      seal(d > 0 ? 4 : 5);
    }
  }
  needle(r: number) {
    return loft([
      [-r * 0.18, r * 0.045, 0.0014, 0.3],
      [r * 0.1, r * 0.05, 0.0016, 0.3],
      [r * 0.66, r * 0.016, 0.001, 0.3],
    ]);
  }
  // 眼睛在機體的哪裡（艦體座標）
  at() {
    return ship.m > 0.5 ? this.eye.set(0, 0.016, -0.012).applyMatrix4(mecha.M[10]) : this.eye.set(0, 0.031, -0.034);
  }
  update(rd: number) {
    this.k = clamp(this.k + ((this.want() ? 1 : -1) * rd) / (CALM ? 0.05 : 0.34), 0, 1);
    suit.wear(this.on && this.kind === 2 && !ui.title);
    suit.tick(rd);
    helm.update(rd, this.k > 0.45 && this.kind === 2 && this.want(), [this.sx.x, this.sy.x]);
    if (this.k <= 0) {
      ship.hull.visible = ship.flame.visible = true;
      return;
    }
    const X = motion,
      z = CALM ? 0 : 1;
    sprung(this.sx, z * (X.yaw.x * 0.02 + X.lean.x * 0.012), rd);
    sprung(this.sy, z * (X.pit.x * 0.018 + (rig.wy || 0) * 0.02), rd);
    sprung(this.sz, z * clamp(X.surge.x, -1.6, 1.6), rd);
    this.q.copy(camera.quaternion).invert();
    this.sun.copy(SUN).applyQuaternion(this.q);
    this.e3.setFromMatrix4(camera.matrixWorld);
  }
  // 畫世界之前先擺好座艙，並把它擋住的地方佔起來。視角切換時整個座艙從畫面外滑進來
  ready = false;
  prep(cam: any) {
    this.ready = false;
    const e = sstep(0.35, 1, this.k);
    if (e <= 0 || ship.g.visible === false) return;
    this.build(this.kind);
    const g = this.rig,
      X = motion,
      sh = X.shake.x,
      o = (1 - e) * 1.5,
      a = fx.shake * fx.shake * (CALM ? 0.1 : 1) * (TUNE.shake as any),
      t = clock * 41;
    g.position.set(
      -this.sx.x * 0.55 + a * 0.012 * Math.sin(t),
      this.sy.x * 0.5 - this.sz.x * 0.01 + a * 0.012 * Math.sin(t * 1.3 + 1),
      -this.sz.x * 0.022 + o * 0.62,
    );
    g.rotation.set(
      this.sz.x * 0.016 - this.sy.x * 0.35,
      this.sx.x * 0.6,
      (X.lean.x * 0.028 + sh * 0.1 + (rig.wr || 0) * 0.1) * (CALM ? 0 : 1),
    );
    g.scale.setScalar(1 + o * 0.9);
    const V = [
        clamp((rig.nf || 0) / 2.4 + (rig.mode === 'warp' ? 0.35 + rig.wf * 0.6 : 0), 0, 1),
        ship.shield ?? 1,
        univ.focus ? clamp(game.integrity / 100, 0, 1) : 0,
      ],
      rd = ship.rd || 0.016;
    this.nm.forEach((n, i) => {
      const v = sprung(this.nd[i], V[i], rd);
      n.rotation.z = (0.75 - clamp(v, -0.03, 1.03) * 1.5) * PI;
      this.u.uV.value[i] = v;
    });
    if (this.lev) {
      this.lev[0].rotation.set(0.55 - ship.th * 1.05, 0, 0.05);
      this.lev[1].rotation.set(clamp(-(rig.pit || 0) * 0.24, -0.4, 0.4), 0, clamp((rig.cy || 0) * 0.26, -0.45, 0.45));
    }
    const hel = this.key[0] === '2';
    this.nm.forEach((o, i) => {
      o.updateMatrix();
      this.pm[i + 1].copy(o.matrix);
    });
    this.lev?.forEach((o, i) => {
      o.updateMatrix();
      this.pm[i + 4].copy(o.matrix);
    });
    if (hel) {
      // 兩片甲從上下闔過來；螢幕亮了就收到看不見的地方
      const s = helm.shut;
      for (const [i, d] of [
        [4, 1],
        [5, -1],
      ])
        if (s > 0) this.pm[i].makeTranslation(0, d * (1 - s) * 0.62, 0);
        else this.pm[i].makeScale(0, 0, 0);
      this.u.uLit.value = 0.2 + 1.5 * Math.exp(-Math.max(0, helm.t - 0.4) * 1.6);
    }
    // 機體：從眼睛的位置看出去，用外面世界的視野角，砲口才會和光束接在一起；放大六十倍，讓它落在窗框之外
    this.bu.uProj.value.copy(cam.projectionMatrix);
    {
      const m = this.bu.uProj.value.elements,
        c = this.cam.projectionMatrix.elements;
      m[10] = c[10];
      m[14] = c[14];
      // 頭盔：沒在瞄準時用比較廣的視野畫手臂，垂著的手才看得到；一出手就收回真正的視野，砲口才接得上光束
      this.wide += ((hel && ship.hot <= 0 && !charger().on ? 1 : 0) - this.wide) * (1 - Math.exp(-rd * 9));
      const w = 1 - 0.4 * this.wide;
      m[0] *= w;
      m[5] *= w;
    }
    const K = this.bu.uKeep.value,
      mech = ship.m > 0.5;
    K[19] = mecha.edge > 0.02 ? 1 : 0;
    // 握在手上的零件才畫（光環、背翼平時在背後，看不到）
    for (const i of [1, 6, 7]) K[i] = mech && 'WLRFLFR'.includes(rack.R.p[i][0]) ? 1 : 0;
    const B = this.body.matrix,
      G = ship.g,
      p = this.at();
    // 手臂往上抬進視野：以眼睛為中心轉，出手時 wide 歸零就回到原位
    this._q.copy(this.q).multiply(G.quaternion);
    if (this.wide > 1e-3)
      this._q.premultiply(this._r.setFromAxisAngle(this._x, (LIFT[WEAPONS[game.weapon].id] ?? 0.3) * this.wide));
    B.compose(new V3(), this._q, new V3(60, 60, 60)).multiply(this._t.makeTranslation(-p.x, -p.y, -p.z));
    this.body.matrixWorldNeedsUpdate = true;
    this.body.visible = this.k > 0.9;
    this.ready = true;
    g.updateMatrixWorld();
    this.mask.matrixWorld.copy(g.matrixWorld);
    this.mask.matrixWorldAutoUpdate = false;
    if (hel) return; // 頭盔幾乎不擋視線，不值得先佔深度
    const gl = renderer.getContext();
    gl.depthRange(0, 0); // 全部壓在最前面
    renderer.render(this.mask, this.cam);
    gl.depthRange(0, 1);
  }
  // 疊在主畫面上
  draw() {
    if (!this.ready) return;
    renderer.clearDepth();
    renderer.render(this.scene, this.cam);
  }
  top() {
    helm.draw();
  }
  _q = new THREE.Quaternion();
  _r = new THREE.Quaternion();
  _x = new V3(1, 0, 0);
  _t = new THREE.Matrix4();
})();
post.over = cockpit;
