/* ───────────── 星際艦「執窯者」─────────────
   原創造型：音叉狀雙艏（光束在兩叉之間聚焦）＋艦身中段的環形窯爐＋兩側彈艙。
   艦艇位置由鏡頭推算（鏡頭座標系內的固定偏移＋慣性延遲），所以切換渲染原點時不會抖動。 */
import { emit } from './bus';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { CALM, GFX, PI, TAU, TUNE, V3, clamp, lerp, rnd, rvec, sstep, typeOf } from './core';
import { game, pilot } from './state';
import { GLOW, SUN, camera, fxTex, renderer, scene, setStage } from './render';
import { U, scars } from './planet';
import { lightU } from './space';
import { K, fx, parts, rocks, toLocal, toWorld } from './fx';
import { store } from './store';
import { FOV, rig, skyU, univ } from './universe';
import { belt } from './belt';
import { moves } from './moves';
import { facet, loft } from './facet';
import { motion } from './motion';
import { mecha } from './mecha';
import { range } from './range';
import { cockpit } from './cockpit';
import { flight } from './flight';
import { pike } from './pike';
import { rack } from './rack';
import { jetPuff, vein } from './weapons';
import { blade, swoosh } from './blade';
import { foes, whereIs } from './foes';
import { lance } from './lance';
import { vfx } from './vfx';
import { sfx } from './sound';
import { aimAt, hitAt, input, ray } from './input';
import { LOW, ui } from './ui';
import { arc, bez } from '../sim/index';
import SHIP_FRAG from '../shaders/ship.frag';
export { arc, bez }; // 純邏輯在 src/sim，不碰畫面

// 靠近邊界時越來越推不動，但不會突然停住
const soft = (v: number, lo: number, hi: number, m = 0.06) =>
  v > hi - m ? hi - m * Math.exp((hi - m - v) / m) : v < lo + m ? lo + m * Math.exp((v - lo - m) / m) : v;
export const ship = new (class {
  declare pose: any;
  declare cut: number[];
  span: [number, number][] = []; // 星艦形態、其餘形態各從第幾個頂點畫幾個
  nose = [0, 0, -0.205]; // 星艦形態的槍口
  declare jets: { inn: any; ext: any } | null; // 換上外部造型時，尾焰的兩份位置
  declare u: any;
  declare hull: Mesh3;
  declare flame: Mesh3;
  declare g: Group3;
  declare rs: number;
  declare cen: number;
  declare ch: number;
  declare th: number;
  declare off: V3;
  declare pq: Quat;
  declare dq: Quat;
  declare eu: any;
  declare mech: boolean;
  declare m: number;
  declare fly: number;
  declare hot: number;
  declare tgt: V3;
  declare _t: V3;
  declare _h: V3;
  _t2 = new V3();
  _t3 = new V3();
  declare _q: Quat;
  declare sh: any;
  declare rd: any;
  get shield() {
    return pilot.shield;
  }
  set shield(v) {
    pilot.shield = v;
  }
  get stun() {
    return pilot.stun;
  }
  set stun(v) {
    pilot.stun = v;
  }
  // 組模型。要用到機甲的骨頭，所以由 main.ts 在一開始呼叫
  init() {
    let bn = 0;
    const P: any = [],
      M: any = [],
      BN: any = [],
      FC = { N: [] as any[], G: [] as any[], E: [] as any[] },
      m4 = new THREE.Matrix4(),
      e = new THREE.Euler(),
      q = new THREE.Quaternion(),
      v = new V3(),
      r = (
        s => () =>
          (s = (s * 16807) % 2147483647) / 2147483647
      )(4242);
    let pn = 0,
      later: (() => void)[] | null = null; // 機甲的零件先排隊，由 arm() 慢慢算
    const add = (g: any, mat: number, x: any, y: any, z: any, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      if (g.index) g = g.toNonIndexed();
      const p0 = P.length,
        tn = facet.tone(++pn);
      m4.compose(new V3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new V3(sx, sy, sz));
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(m4);
        P.push(v.x, v.y, v.z);
        M.push(mat + tn);
        BN.push(bn);
      }
      const S = P.slice(p0),
        k = (add as any).fine;
      later ? later.push(() => facet.add(S, FC, k)) : facet.add(S, FC, k);
    };
    const box = new THREE.BoxGeometry(1, 1, 1),
      cyl = (a: any, b: any, h: any, n = 12, o = false) => new THREE.CylinderGeometry(a, b, h, n, 1, o),
      H = PI / 2;
    add(cyl(0.013, 0.021, 0.17, 8), 0, 0, 0, 0.055, H);
    add(cyl(0.021, 0.015, 0.05, 8), 0, 0, 0, 0.155, H);
    add(cyl(0.008, 0.013, 0.05, 8), 1, 0, 0, -0.05, H); // 主梁
    bn = 1;
    add(new THREE.TorusGeometry(0.064, 0.0105, 8, 40), 0, 0, 0, 0.045);
    add(new THREE.TorusGeometry(0.0525, 0.0034, 6, 40), 2, 0, 0, 0.045); // 環形窯爐
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      add(box, i % 4 ? 9 : 1, Math.cos(a) * 0.0755, Math.sin(a) * 0.0755, 0.045, 0, 0, a, 0.007, 0.01, 0.026);
    }
    for (let i = 0; i < 4; i++) {
      const a = i * H + H / 2;
      add(box, 0, Math.cos(a) * 0.037, Math.sin(a) * 0.037, 0.045, 0, 0, a, 0.044, 0.007, 0.016);
    }
    for (const s of [-1, 1]) {
      // 音叉雙艏、彈艙、散熱翼
      const k = s > 0 ? 1 : 0;
      bn = 2 + k;
      add(box, 0, s * 0.021, 0, -0.012, 0, s * 0.1, 0, 0.03, 0.014, 0.05);
      add(box, 9, s * 0.0285, 0, -0.098, 0, -s * 0.03, 0, 0.0095, 0.018, 0.15); // 9 號是拋光金屬
      add(box, 1, s * 0.0285, 0.0105, -0.1, 0, -s * 0.03, 0, 0.0065, 0.004, 0.13);
      add(box, 2, s * 0.0225, 0, -0.11, 0, -s * 0.03, 0, 0.0022, 0.006, 0.11);
      add(new THREE.ConeGeometry(0.0085, 0.04, 6), 9, s * 0.0262, 0, -0.192, -H);
      add(new THREE.OctahedronGeometry(0.0052), 2, s * 0.0225, 0, -0.176);
      bn = 4 + k;
      add(box, 0, s * 0.093, -0.002, 0.055, 0, 0, 0, 0.024, 0.022, 0.082);
      add(box, 1, s * 0.093, 0.0105, 0.058, 0, 0, 0, 0.018, 0.003, 0.066);
      for (let i = 0; i < 3; i++) add(cyl(0.0028, 0.0028, 0.006, 8), 2, s * 0.093 + (i - 1) * 0.0068, -0.002, 0.013, H);
      bn = 23 + k;
      add(box, 0, s * 0.093, -0.0015, 0.0088, 0, 0, 0, 0.0235, 0.0205, 0.0026);
      add(box, 6, s * 0.093, -0.0085, 0.0073, 0, 0, 0, 0.0235, 0.003, 0.001);
      add(cyl(0.0014, 0.0014, 0.024, 6), 5, s * 0.093, 0.0092, 0.0092, 0, 0, H);
      bn = 6 + k;
      const F = (m: number, l: number, d: number, rz: number, z: number) =>
        add(
          loft([
            [0, 0.0022, d, 0.3],
            [l * 0.45, 0.0018, d * 0.86, 0.3, 0, l * 0.12],
            [l, 0.0006, d * 0.16, 0.3, 0, l * 0.42],
          ]),
          m,
          s * 0.024,
          -0.014,
          z,
          0.0,
          0,
          -s * rz,
        );
      F(1, 0.098, 0.021, 1.95, 0.092);
      F(0, 0.074, 0.014, 2.28, 0.112);
      F(6, 0.056, 0.0085, 1.62, 0.12);
      add(cyl(0.008, 0.008, 0.03, 8), 5, s * 0.024, -0.014, 0.105, H);
    }
    bn = 0;
    add(cyl(0.011, 0.016, 0.05, 6), 0, 0, 0.029, 0.085, H);
    add(box, 4, 0, 0.0385, 0.068, 0.25, 0, 0, 0.017, 0.0055, 0.012);
    add(box, 0, 0, 0.05, 0.1, -0.5, 0, 0, 0.0024, 0.03, 0.012); // 艦橋
    [
      [0, 0.017, 1],
      [-0.019, -0.011, 1],
      [0.019, -0.011, 1],
    ].forEach(([x, y, k], i) => {
      bn = 20 + i;
      add(cyl(0.0085, 0.0085, 0.012, 10), 5, x, y, 0.174, H);
      add(cyl(0.01 * k, 0.0155 * k, 0.034, 14, true), 0, x, y, 0.193, H);
      add(new THREE.CircleGeometry(0.0112 * k, 14), 3, x, y, 0.19);
    });
    bn = 0;
    for (let i = 0; i < 90; i++) {
      const a = r() * TAU,
        z = -0.03 + r() * 0.2,
        R = 0.0165 + 0.003 * r();
      add(
        box,
        r() < 0.12 ? 1 : 0,
        Math.cos(a) * R,
        Math.sin(a) * R,
        z,
        0,
        0,
        a,
        0.004 + 0.004 * r(),
        0.003 + 0.008 * r(),
        0.004 + 0.016 * r(),
      );
    }
    const own = P.length / 3; // 到這裡為止是星艦的零件，後面全是機甲的裝甲
    const g = new THREE.BufferGeometry(),
      fill = (O: Uint8Array) => {
        g.setAttribute('aB', new THREE.Float32BufferAttribute(BN, 1));
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 1));
        facet.set(g, FC);
        g.setAttribute('aO', new THREE.BufferAttribute(O, 1, true));
      };
    fill(new Uint8Array(own).fill(255));
    const spans = (n: number) => {
      this.cut = [own, n];
      this.span = this.cut.map(n => [0, n]);
    };
    spans(own);
    this.jets = null;
    const rest = mecha.rest();
    this.arming = (function* () {
      later = [];
      mecha.build(add, (i: number) => (bn = i));
      yield;
      for (const f of later) {
        f();
        yield;
      }
      const O = yield* mecha.shade(P, FC.N, BN, own, rest);
      g.dispose(); // 同一個模型換上完整的資料，舊的先從顯示卡收掉
      fill(O);
      spans(facet.prune(g, (i: any) => (BN[i] === 9 || BN[i] === 26) && (M[i] < 1.5 || M[i] > 3.5))); // 胸口與左肩疊了很多層，蓋住的面不用畫
    })();
    this.u = {
      ...lightU,
      uCh: { value: 0 },
      uTip: { value: new THREE.Vector4(0, 0, 1, 1) }, // 槍尖的光：相對鏡頭的位置、範圍平方
      uTipC: { value: new V3() },
      uTh: { value: 0 },
      tF: fxTex.flow,
      uB: { value: mecha.M },
      uEdge: { value: 0 },
      uFt: { value: 0 },
      uVn: { value: new V3() },
      uFk: { value: new THREE.Vector2(1, 1) },
      tSh: { value: null as any },
      uShOn: { value: 0 },
      uShM: { value: new THREE.Matrix4() },
    };
    this.hull = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.DoubleSide,
        vertexShader: `attribute float aM,aB,aO;attribute vec3 aN,aG;attribute vec4 aE;uniform mat4 uB[32];uniform float uEdge;uniform mat4 uShM;varying float vM,vB,vA;varying vec3 vO,vW,vS,vN,vG;varying vec4 vE;void main(){vM=aM;vB=aB;vA=aO;vO=position;vE=aE;mat3 r=mat3(modelMatrix)*mat3(uB[int(aB+.5)]);vN=r*aN;vG=r*aG;vec3 p=position;if(aM>7.5&&aM<8.5)p.y=-.019+(p.y+.019)*uEdge;vec4 l=uB[int(aB+.5)]*vec4(p,1.);vS=(uShM*l).xyz;vec4 w=modelMatrix*l;vW=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: SHIP_FRAG,
      }),
    );
    // 尾焰：每片記住自己從哪個噴口、往哪個方向噴；aJ 0 主噴口 1 機甲小腿噴口 2 肩與腰的姿態小噴口（只有方向對的那幾個會噴，方向與強度是 uVn）
    const f = { o: [] as any[], d: [] as any[], t: [] as any[], b: [] as any[], j: [] as any[] };
    const vents: number[][] = [];
    for (const s of [-1, 1]) {
      const b = s > 0 ? 27 : 26;
      vents.push([s * 0.03, 0.002, 0, s, 0, 0, 0.42, b, 2], [s * 0.016, 0.004, -0.024, 0, 0, -1, 0.42, b, 2]);
      vents.push([s * 0.016, 0.004, 0.026, 0, 0, 1, 0.42, b, 2], [s * 0.016, 0.026, 0, 0, 1, 0, 0.42, b, 2]);
      vents.push([s * 0.034, 0, 0, s, 0, 0, 0.36, 8, 2], [s * 0.02, 0, -0.024, 0, 0, -1, 0.36, 8, 2]);
      vents.push([s * 0.024, -0.016, 0.012, 0, -1, 0, 0.36, 8, 2]);
    }
    for (const [x, y, z, dx, dy, dz, k, b, j] of [
      ...vents,
      [0, 0.017, 0.186, 0, 0, 1, 1, 20, 0],
      [-0.019, -0.011, 0.186, 0, 0, 1, 1, 21, 0],
      [0.019, -0.011, 0.186, 0, 0, 1, 1, 22, 0],
      [0, -0.0655, 0.026, 0, -0.94, 0.34, 0.62, 17, 1],
      [0, -0.0655, 0.026, 0, -0.94, 0.34, 0.62, 18, 1],
    ]) {
      const D = new V3(dx, dy, dz),
        X = Math.abs(dx) > 0.9 ? new V3(0, 0, 1) : new V3(1, 0, 0),
        Y = new V3().crossVectors(D, X),
        c = new THREE.CylinderGeometry(0.0125 * k, 0.0008, 1, j > 1 ? 7 : 14, j > 1 ? 3 : 10, true).toNonIndexed(),
        a = c.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const u = a.getX(i),
          v = a.getZ(i);
        f.o.push(x + X.x * u + Y.x * v, y + X.y * u + Y.y * v, z + X.z * u + Y.z * v);
        f.d.push(dx, dy, dz);
        f.t.push(0.5 - a.getY(i));
        f.b.push(b);
        f.j.push(j);
      }
    }
    const fg = new THREE.BufferGeometry();
    for (const [n, k, w] of [
      ['position', 'o', 3],
      ['aD', 'd', 3],
      ['aT', 't', 1],
      ['aB', 'b', 1],
      ['aJ', 'j', 1],
    ])
      fg.setAttribute(n as any, new THREE.Float32BufferAttribute((f as any)[k], w as any));
    this.flame = new THREE.Mesh(
      fg,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        ...GLOW,
        side: THREE.DoubleSide,
        vertexShader: `attribute vec3 aD;attribute float aT,aB,aJ;uniform float uTh,uFt;uniform vec3 uVn;uniform mat4 uB[32];varying vec3 vO;varying float vT,vH;void main(){vO=position;vT=aT;float h=mix(uTh,uFt,min(aJ,1.));vH=uTh;if(aJ>1.5){h=max(0.,dot(normalize(mat3(uB[int(aB+.5)])*aD+1e-6),uVn)-.12);vH=min(h*1.6,1.4);}gl_Position=projectionMatrix*modelViewMatrix*uB[int(aB+.5)]*vec4(position+aD*aT*(.012+h*mix(.17,.12,min(aJ,1.))),1.);if(h<.02&&aJ>.5)gl_Position=vec4(2.,2.,2.,1.);}`,
        fragmentShader: `precision highp float;varying vec3 vO;varying float vT,vH;uniform float uTime;uniform sampler2D tF;void main(){float t=clamp(vT,0.,1.),y=(vO.x+vO.y*1.7+vO.z*.6)*9.;vec3 g=texture2D(tF,vec2(t*.16-uTime*.9,y)).rgb,f=texture2D(tF,vec2(t*.3-uTime*1.7,y*2.+(g.g-.5)*.2)).rgb;float v=f.r*(.5+g.g),d=pow(.5+.5*cos(t*30.+.6),4.)*exp(-t*4.5)*min(vH,1.);gl_FragColor=vec4((mix(vec3(1.1,1.6,1.8),vec3(.10,.34,.85),smoothstep(0.,.7,t+(.5-g.g)*.3))*(.10+2.3*v*v)+vec3(1.2,1.5,1.6)*d*.5)*(1.-t)*(1.-t)*(.05+vH*(.6+vH*.2)),1.);}`,
      }),
    );
    this.flame.renderOrder = 7;
    this.hull.renderOrder = -0.5; // 不透明又離鏡頭最近，搶在地表之前畫：被它擋住的地面就不必著色
    this.g = new THREE.Group();
    this.g.add(this.hull, this.flame);
    this.hull.frustumCulled = this.flame.frustumCulled = false;
    scene.add(this.g);
    this.rs = 1;
    this.cen = 1;
    this.ch = 0;
    this.th = 0;
    this.off = new V3();
    this.stun = 0;
    this.pq = new THREE.Quaternion();
    this.dq = new THREE.Quaternion();
    this.eu = new THREE.Euler();
    this.mech = false;
    this.m = 0;
    this.fly = 0;
    this.hot = 0;
    this.tgt = new V3(0, 0, -1);
    this._t = new V3();
    this._h = new V3();
    this._q = new THREE.Quaternion();
  }
  /* 機甲的裝甲：開場只需要星艦，裝甲與它的縫隙陰影約占開場程式時間的一成五，留到進遊戲後趁空檔一點一點算。
     還沒算完就變形的話，arm() 會當場算完 */
  arming: Generator<void, void> | null = null;
  arm(ms = Infinity) {
    const t = performance.now();
    while (this.arming && performance.now() - t < ms) if (this.arming.next().done) this.arming = null;
  }
  idle() {
    const wait = (window as any).requestIdleCallback as typeof requestIdleCallback | undefined,
      go = (d?: IdleDeadline) => {
        this.arm(d ? Math.max(1, Math.min(8, d.timeRemaining() - 1)) : 3);
        if (this.arming) next();
      },
      next = () => (wait ? wait(go, { timeout: 500 }) : setTimeout(go, 30)); // 舊的 Safari 沒有這個功能
    next();
  }
  // 自己的影子：從太陽方向把機體畫進一張小貼圖。座標用艦體自己的，低空縮到很小時也不會失準
  shade() {
    const n = GFX.shadow,
      on = n && this.hull.visible && this.g.visible;
    this.u.uShOn.value = on ? 1 : 0;
    if (!on) return;
    const S = (this.sh ||= (() => {
      const rt = new THREE.WebGLRenderTarget(n, n, {
          type: THREE.HalfFloatType,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
        }),
        sc = new THREE.Scene(),
        m = new THREE.Mesh(
          this.hull.geometry,
          new THREE.ShaderMaterial({
            uniforms: this.u,
            side: THREE.DoubleSide,
            vertexShader: `attribute float aM,aB;uniform mat4 uB[32],uShM;uniform float uEdge;void main(){vec3 p=position;if(aM>7.5&&aM<8.5)p=vec3(9.);gl_Position=uShM*uB[int(aB+.5)]*vec4(p,1.);}`,
            fragmentShader: `void main(){gl_FragColor=vec4(1.-gl_FragCoord.z);}`,
          }),
        );
      m.frustumCulled = false;
      sc.add(m);
      return { rt, sc, m: m.material, cam: new THREE.Camera(), x: new V3(), y: new V3(), z: new V3() };
    })());
    const z = S.z.copy(SUN).applyQuaternion(this._q.copy(this.g.quaternion).invert()).normalize(),
      x = S.x
        .set(Math.abs(z.y) > 0.9 ? 1 : 0, Math.abs(z.y) > 0.9 ? 0 : 1, 0)
        .cross(z)
        .normalize(),
      y = S.y.crossVectors(z, x),
      k = 1 / 0.3,
      e = this.u.uShM.value;
    e.set(x.x * k, x.y * k, x.z * k, 0, y.x * k, y.y * k, y.z * k, 0, -z.x * k, -z.y * k, -z.z * k, 0, 0, 0, 0, 1);
    this.u.tSh.value = null;
    pike.cast(S.sc, S.m);
    renderer.setRenderTarget(S.rt);
    renderer.clear();
    renderer.render(S.sc, S.cam);
    renderer.setRenderTarget(null);
    this.u.tSh.value = S.rt.texture;
  }
  // 機體反射的環境：目前的星空、腳下星球的顏色與發光、空氣
  light() {
    const u = this.u,
      f = univ.focus,
      on = f && game.mode !== 'dead';
    u.tS0.value = skyU.t0.value;
    u.tS1.value = skyU.t1.value;
    u.uSkyM.value = skyU.uMix.value;
    const C = camera.position;
    u.uC0.value.set(C.x, C.y, C.z, on ? 1 : 0);
    if (!on) return;
    const G = typeOf(f).ground,
      t = f.tint || [1, 1, 1],
      s = 1 - U.uFrac.value * 0.5,
      d = U.uFrac.value;
    u.uGnd.value.set(G[0] * t[0] * s, G[1] * t[1] * s, G[2] * t[2] * s);
    u.uGlow.value.set(G[3] + d * 0.22, G[4] + d * 0.055, G[5] + d * 0.008);
    u.uAirC.value.set(...f.atm).multiplyScalar(typeOf(f).look.air * 0.8);
  }
  /* 岩漿的反光：星球裂得越開、腳下的傷痕越燙，艦腹與座艙就映上越亮的暗紅，像呼吸一樣起伏。
     放進 uEmb，著色器把它染在朝向星球的面與輪廓上，不必多畫任何東西 */
  hotK = 0;
  ember(cd: number, rd: number) {
    const n = toLocal(camera.position),
      a = clamp((cd - 1) * 0.5, 0.04, 0.6),
      X = this._h.set(n.y, -n.x, 0.01).normalize(),
      Y = this._t2.crossVectors(n, X);
    let h = scars.heatAt(n);
    for (let i = 0; i < 6; i++) {
      const w = (i * TAU) / 6;
      const q = this._t3
        .copy(n)
        .addScaledVector(X, Math.cos(w) * a)
        .addScaledVector(Y, Math.sin(w) * a);
      h += scars.heatAt(q.normalize());
    }
    this.hotK += (h / 7 - this.hotK) * (1 - Math.exp(-rd * 3));
    const t = U.uTime.value,
      beat = CALM ? 0.8 : 0.68 + 0.26 * Math.sin(t * 2.3) + 0.06 * Math.sin(t * 5.9 + 1),
      k = ((Math.pow(U.uFrac.value, 1.2) * 1.9 + this.hotK * 2.6) * beat) / (1 + (cd - 1) * 0.9);
    this.u.uEmb.value.set(k, k * (0.17 + 0.16 * this.hotK), k * 0.03);
  }
  at(x: any, y: any, z: any) {
    return new V3(x, y, z).applyMatrix4(this.g.matrixWorld);
  } // 艦體座標 → 渲染座標
  bow() {
    return this.m > 0.5
      ? mecha.muz.clone().applyMatrix4(this.g.matrixWorld)
      : this.on(0, ...(this.nose as [number, number, number]));
  } // 光束與彈體的起點：艦艏；機甲形態時是目前這把武器的槍口（位置在 rack.ts）
  on(b: number, x: any, y: any, z: any) {
    return new V3(x, y, z).applyMatrix4(mecha.M[b]).applyMatrix4(this.g.matrixWorld);
  }
  pod(s: number, k: number) {
    motion.open(s);
    return this.on(s > 0 ? 5 : 4, s * 0.093 + k * 0.0068, -0.002, 0.008);
  }
  morph(on = !this.mech, now?: any) {
    if (on === this.mech && !now) return;
    if (on) this.arm();
    this.mech = on;
    store.s.mech = on ? 1 : 0;
    store.mark = '';
    if (now) {
      this.m = on ? 1 : 0;
      return;
    }
    this.kick(0.9);
    emit('ship.morph', { mech: on });
  }
  // 變形最後一塊卡進去：全身撐開、噴一口氣、震一下
  lock() {
    moves.play('wake');
    rack.clack(1);
    emit('ship.lock', {});
    flight.jet(0, 1, 0);
  }
  kick(k: number) {
    this.ch = Math.max(this.ch, k);
    if (this.m > 0.5) mecha.jolt(k);
  }
  // alt：鏡頭離地高度（星球半徑）；同比縮放偏移與艦身 → 螢幕大小不變，低空也不會插進地表
  update(rd: number, alt: any, thr: number, bank: number) {
    const q = camera.quaternion,
      X = motion,
      W = X.w,
      R = rig;
    this.rs = alt == null ? 1 : clamp(alt * 0.42, 0.034, 1);
    this.ch *= Math.exp(-rd * 4);
    this.th += (thr * (1 - W.brake) * (1 - W.stun * 0.8) - this.th) * (1 - Math.exp(-rd * (thr > this.th ? 7 : 4)));
    const nose = flight.nose(q); // 直飛途中轉頭看風景時，機體仍朝著目標
    this.dq.copy(this.pq).invert().multiply(nose);
    this.pq.copy(nose);
    const iv = rd > 0 ? 1 / rd : 0,
      sg = this.dq.w < 0 ? -1 : 1,
      yaw = clamp(this.dq.y * 2 * sg * iv, -2.5, 2.5),
      pit = clamp(this.dq.x * 2 * sg * iv, -2.5, 2.5),
      fl = R.mode === 'flight' || R.mode === 'warp',
      mv = flight.mv,
      own = R.mode === 'orbit' ? flight.own : [0, 0]; // 環繞時自己移動造成的轉動
    X.update(rd, {
      yaw: yaw - own[0],
      pit: pit - own[1],
      roll: bank || 0,
      steer: (R.mode === 'flight' ? clamp(R.cy * 0.62, -1, 1) : clamp((yaw - own[0]) * 0.42, -0.9, 0.9)) - mv.x * 0.6,
      nf: fl ? R.nf || 0 : 0,
      ns: fl ? R.ns || 0 : R.os || 0,
    });
    const m0 = this.m;
    const form = m0 > 0 || this.mech ? 1 : 0;
    this.hull.geometry.setDrawRange(...this.span[form]); // 星艦形態時裝甲縮到看不見，乾脆不送去畫
    if (this.jets) this.flame.geometry.setAttribute('position', form ? this.jets.inn : this.jets.ext);
    this.m = clamp(this.m + ((this.mech ? 1 : -1) * rd) / (CALM ? 0.2 : 0.8), 0, 1);
    if (m0 < 1 && this.m >= 1 && !CALM) this.lock();
    const e = sstep(0.1, 0.95, this.m),
      spin = CALM ? 0 : Math.sin(this.m * PI),
      t = (this.u.uTime.value += rd),
      nar = camera.aspect < 0.8 ? 0.66 : 0.84,
      s = this.rs * nar,
      c = (this.cen += ((R.mode === 'orbit' || R.mode === 'dock' ? 1 : 0) - this.cen) * (1 - Math.exp(-rd * 2.2))),
      sx = c * 0.2 * Math.min(1, camera.aspect / 1.55),
      nx = input.touch ? 0 : input.nx,
      ny = input.touch ? 0 : input.ny;
    const mx = c * (LOW.matches ? 0.17 : 0.27 * Math.pow(Math.min(1, camera.aspect / 1.55), 1.7)),
      I = 1 - c * 0.55;
    this.fly +=
      (clamp(R.mode === 'orbit' ? 0 : R.mode === 'warp' ? 1 : 0.25 + Math.abs(thr) * 1.1, 0, 1) - this.fly) *
      (1 - Math.exp(-rd * 3));
    // 位置：轉彎時被甩向外側、加速時往前衝、煞車時往後靠；躍遷途中跟著搖桿在航道裡游移
    const y = X.yaw.x,
      p = X.pit.x,
      u = clamp(X.surge.x, -1.5, 1.5),
      v = clamp(X.side.x, -1.5, 1.5),
      wx = R.wx || 0,
      wy = R.wy || 0,
      nw = Math.min(1, camera.aspect / 1.2),
      go = CALM ? 0.03 : 0.085 + flight.run * 0.05; // 推搖桿：機體先走，鏡頭跟在後面
    this.off
      .set(
        lerp(sx, mx, e) +
          (y * 0.075 + v * 0.09 + wx * 0.24 + mv.x * go * (mv.x > 0 && LOW.matches ? 0.5 : 1)) * nw +
          Math.sin(t * 0.7) * 0.0025,
        lerp(-0.168 - c * 0.012, lerp(-0.135, -0.215, this.fly), e) -
          p * 0.045 +
          wy * 0.17 +
          mv.y * go * (mv.y < 0 ? c * 1.3 - 0.55 : c * 0.8 + 0.1) -
          W.coil * 0.045 +
          W.turn * 0.05 +
          Math.sin(t * 1.1) * lerp(0.002, 0.004, e) +
          spin * 0.045,
        -1.05 - this.th * 0.05 - u * 0.055 * I - W.dash * 0.05 + W.coil * 0.12 - X.jump[2].x * 1.6,
      )
      .add(this._h.set(X.jump[0].x * nw, X.jump[1].x, 0));
    // 不管往哪裡噴，整台機體都留在畫面裡
    if (e > 0) {
      const o = this.off,
        z = -o.z * 2 * Math.tan((FOV * PI) / 360),
        a = z * camera.aspect,
        lift = 0.5 - ui.lift / innerHeight,
        h = ((s * 0.357) / z) * 0.54,
        w = Math.min(0.42, (h * 1.05) / camera.aspect);
      o.x = lerp(o.x, (soft(0.5 + o.x / a, w, 1 - w) - 0.5) * a, e);
      o.y = lerp(o.y, (lift - soft(lift - o.y / z, h, 1 - h)) * z, e);
    }
    this.off.multiplyScalar(this.rs);
    this.g.position.copy(camera.position).add(this.off.applyQuaternion(q));
    // 姿態：傾身（lean）比實際轉向（yaw）早到；側閃的桶滾與失控的翻滾疊在最外層。機頭一律朝前，切換第一人稱時方向才會一致
    const sh = X.shake.x,
      st = W.stun,
      rol =
        (y * 0.24 + X.lean.x * 0.46 - v * 0.3) * lerp(1, 0.62, e) -
        sx * 0.5 * (1 - e) +
        (this.mech ? 1 : -1) * spin * 0.35 +
        X.roll * (1 - e) * (1 - cockpit.k) +
        (R.wr || 0) +
        sh * 0.25 +
        st * Math.sin(t * 3.1) * 0.7;
    this.g.quaternion
      .copy(nose)
      .multiply(
        this.dq.setFromEuler(
          this.eu.set(
            lerp(0.05 + c * 0.1 + ny * 0.13 * c, 0.03 + ny * 0.05, e) -
              p * 0.2 +
              wy * 0.22 -
              u * 0.1 * (1 - e) +
              st * Math.sin(t * 2.3) * 0.5,
            lerp(sx * 1.9 - nx * 0.2, 0.34 * c + mx * 0.9 - nx * 0.08, e) -
              y * 0.24 -
              wx * 0.3 +
              st * Math.sin(t * 1.7 + 1) * 0.6,
            rol,
            'YXZ',
          ),
        ),
      );
    // 機甲身高約占畫面的四成（電腦、環繞星球時）
    let S = s * lerp(1, lerp(0.965, 0.84, this.fly), e);
    this.rd = rd;
    cockpit.update(rd);
    // 第一人稱：把機體往鏡頭拉，直到眼睛的位置和鏡頭重合；靠近時藏起外殼，改由座艙那一層畫
    if (cockpit.k > 0) {
      const f = sstep(0, 0.7, cockpit.k);
      S = lerp(S, this.rs, f);
      this.g.quaternion.slerp(q, f * 0.72);
      const E = this._h.copy(cockpit.at()).multiplyScalar(S).applyQuaternion(this.g.quaternion);
      this.g.position.lerp(E.negate().add(camera.position), f);
      this.hull.visible = this.flame.visible = cockpit.k < 0.62;
    }
    this.g.scale.setScalar(S);
    if (this.pose) this.pose(this.g); // 展示間的動作台用：換角度、拉近看
    blade.dt = rd;
    blade.place(this, s);
    this.g.updateMatrixWorld(true);
    // 舉槍：開火中與開火後兩秒都對準目標
    this.hot = input.down || this.ch > 0.25 ? 2 : Math.max(0, this.hot - rd);
    if (this.m > 0) {
      let h = null;
      if (rig.mode === 'orbit' || rig.mode === 'flight') {
        const [x, y] = aimAt();
        h = foes.lock ? whereIs(foes.lock) : hitAt(x, y);
        if (!h) {
          const r = ray(x, y);
          h = this._h.copy(r.o).addScaledVector(r.d, 6);
        }
      }
      if (h) this._t.copy(h);
      else this._t.set(0, 0, -6).applyQuaternion(q).add(camera.position);
      this._t
        .sub(this.on(9, 0, 0.066, 0))
        .applyQuaternion(this._q.copy(this.g.quaternion).invert())
        .normalize();
      this.tgt.lerp(this._t, 1 - Math.exp(-rd * 22)).normalize();
    }
    mecha.pose(rd, {
      eye: cockpit.k,
      m: this.m,
      fly: Math.max(this.fly, blade.rush),
      t,
      tgt: this.tgt,
      aim: this.hot > 0 ? 1 : 0,
      kick: Math.max(this.ch, laser.pow * 0.3),
      cut: blade.cut || (moves.flow() > 0.02 ? 1 : 0),
    });
    this.g.updateMatrixWorld(true);
    swoosh.update(rd);
    pike.update(rd);
    this.u.uEdge.value = mecha.edge;
    this.u.uCh.value = Math.max(this.ch, laser.pow, lance.k * 0.8);
    this.u.uFk.value.set(lerp(1, rack.R.hot[0], this.m), lerp(1, rack.R.hot[1], this.m));
    this.u.uTh.value = this.th * (1 + W.dash * 0.5);
    this.u.uVn.value.copy(X.vent).multiplyScalar(this.m >= 1 ? 1 : 0);
    this.u.uFt.value =
      this.m >= 1
        ? Math.max(
            this.th * 0.8 * this.fly,
            mv.length() * (0.55 + 0.5 * flight.run),
            W.dash * 1.2,
            W.turn * 1.1,
            W.dodge * 1.2,
            W.coil * 0.3,
          )
        : 0;
  }
})();

/* 1 號：主砲光束，由艦艏射出；目標在地平線附近時自動繞開地表 */
const mkBeam = () => {
  const beam = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 1, 48).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      ...GLOW,
      side: THREE.DoubleSide,
      uniforms: {
        A: { value: new V3() },
        M: { value: new V3() },
        B: { value: new V3() },
        uW: { value: 0.03 },
        uP: { value: 0 },
        uTime: U.uTime,
        tF: fxTex.flow,
        cA: { value: new V3(1, 0.86, 0.6) },
        cB: { value: new V3(1, 0.36, 0.06) },
      },
      vertexShader: `uniform vec3 A,M,B;uniform float uW;varying vec2 q;varying float vL;void main(){float t=position.y,a=1.-t;vec3 p=A*a*a+M*2.*a*t+B*t*t,T=a*(M-A)+t*(B-M),v=cameraPosition-p;vL=length(B-A);vec3 s=normalize(cross(T,v));q=vec2(position.x*2.,t);gl_Position=projectionMatrix*viewMatrix*vec4(p+s*position.x*uW*1.9*length(v)*mix(1.25,1.,smoothstep(0.,.5,t)),1.);}`,
      fragmentShader: `precision highp float;varying vec2 q;varying float vL;uniform float uP,uTime;uniform vec3 cA,cB;uniform sampler2D tF;void main(){float x=abs(q.x);vec2 u=vec2(q.y*vL*.55-uTime*2.6,q.x*.30);vec3 G=texture2D(tF,u*.45).rgb,F=texture2D(tF,u+vec2(0.,(G.g-.5)*.12)).rgb;float z=x*(1.+.7*(G.g-.5)),n=F.r*(.45+1.1*G.g);
  // 內核是一條參差的白熱，外面一層往前沖的細絲，最外面才是柔光
  float c=smoothstep(.10,.03,z+(F.r-.5)*.05)*(.5+.8*F.r),g=pow(n,2.4)*exp(-z*z*5.)*5.+exp(-z*z*60.)*.5,h=exp(-x*x*4.)*.07*(.3+1.4*G.g);
  gl_FragColor=vec4((cA*c*2.6+cB*g*.9+cB*vec3(1.,.6,.7)*h)*uP*smoothstep(1.,.8,x),1.);}`,
    }),
  );
  setStage(beam, 7, true);
  return beam;
};
export const beam = mkBeam(),
  beamOut = mkBeam(),
  beamIce = mkBeam();
beamIce.material.uniforms.cA.value.set(0.8, 1, 1.1);
beamIce.material.uniforms.cB.value.set(0.12, 0.62, 1.1);
export const laser = {
  logic: new Sim.Laser(range, n => vein(n)),
  get drill() {
    return this.logic.drill;
  },
  beam,
  arc,
  bez,
  on: false,
  pow: 0,
  sx: 0,
  sy: 0,
  snd: null as any,
  end: new V3(),
  boil: 0,
  /** 落點：一顆翻騰的白熱光點，地面隔一下噴起一股。cam 越近畫得越小，低空才不會糊滿畫面 */
  heat(w: V3 | null, foc: number, dt: number) {
    if (!w || dt <= 0) return;
    const s = lerp(0.12, 1, sstep(0.1, 1.6, camera.position.distanceTo(w)));
    vfx.draw('beamHit', foc, { p: w.clone(), d: w.clone().normalize(), s, a: this.pow, dt });
    if ((this.boil -= dt) > 0 || !vfx.room(16)) return;
    this.boil = 0.2;
    vfx.ground('beamBoil', toLocal(w), s * (0.8 + 0.6 * foc + rnd(0, 0.3)));
  },
  update(dt: number, rd: number) {
    const want =
      input.down &&
      game.weapon === 0 &&
      !blade.act &&
      ['play', 'dead', 'void'].includes(game.mode) &&
      rig.mode !== 'warp' &&
      !ship.stun &&
      game.time > 0 &&
      rack.ready();
    if (want && !this.on) {
      emit('weapon.fire', { id: 'laser' });
      this.on = true;
      this.logic.begin();
      this.snd = sfx.play('laser', { loop: true, gain: 0.62 });
    }
    if (!want && this.on) {
      this.on = false;
      this.snd?.stop(0.18);
      this.snd = null;
    }
    const X = this.logic;
    if (!this.on) X.stop();
    this.pow = clamp(this.pow + (this.on ? rd * 9 : -rd * 5), 0, 1);
    beam.visible = this.pow > 0;
    beamOut.visible = false;
    const L = U.uLB.value[0];
    if (!this.pow) {
      L.set(0, 0, 0);
      return;
    }
    const F = this.on && game.mode === 'play' ? foes.find(input.x, input.y, X.drill > 0.25 ? 0.6 : 1) : null;
    // 準心上有敵人就打敵人；正在鑽的洞先停著，敵人閃開後接著鑽
    if (F) {
      const A = ship.bow(),
        B = beam.material.uniforms,
        w = F.w,
        z = foes.a;
      this.end.copy(w);
      B.A.value.copy(A);
      B.B.value.copy(w);
      B.M.value.copy(A).add(w).multiplyScalar(0.5);
      B.cA.value.set(1, 0.9, 0.7);
      B.cB.value.set(1, 0.4, 0.08);
      B.uP.value = this.pow * (1.05 + 0.12 * Math.sin(game.t * 70));
      B.uW.value = ((0.04 * z) / Math.max(0.3 * z, camera.position.distanceTo(w))) * this.pow;
      L.set(0, 0, 0);
      range.by('laser', () => X.burn(dt, F));
      if (dt > 0) {
        foes.sparks(w, Math.random() < dt * 60 ? 3 : 0);
        parts.emit(K.GLOW, w.x, w.y, w.z, 0, 0, 0, 0.05, rnd(0.07, 0.1) * z, 2.6, 1.2, 0.3);
        parts.emit(K.GLOW, A.x, A.y, A.z, 0, 0, 0, 0.05, rnd(0.05, 0.065) * ship.rs, 2.2, 1, 0.28);
      }
      return;
    }
    let hit = this.on && game.mode === 'play' ? hitAt(input.x, input.y) : null;
    const T = X.need(game.planet?.tough || 1, TUNE.drill as any);
    if (hit && dt > 0) {
      const still = Math.hypot(input.x - this.sx, input.y - this.sy) < (X.drill > 0.25 ? 26 : 8);
      hit = new V3().copy(X.aim(dt, hit, still, T) as any);
      if (!X.drill) {
        this.sx = input.x;
        this.sy = input.y;
      }
    }
    const foc = hit ? X.foc : 0,
      A = ship.bow(),
      B = beam.material.uniforms,
      cam = camera.position;
    if (this.on) {
      if (hit) this.end.copy(hit);
      else {
        const r = ray(input.x, input.y);
        this.end.copy(r.o).addScaledVector(r.d, belt.stop(r) || Math.max(cam.length() * 1.6, 60));
      }
    }
    B.A.value.copy(A);
    B.B.value.copy(this.end);
    B.M.value.copy(hit ? arc(A, this.end) : A.clone().add(this.end).multiplyScalar(0.5));
    B.cA.value.set(1, lerp(0.86, 1, foc), lerp(0.6, 1.15, foc));
    B.cB.value.set(1, lerp(0.36, 0.62, foc), lerp(0.06, 0.3, foc));
    this.snd?.set?.(1 + foc * 0.9);
    B.uP.value = this.pow * (1 + foc * 1.3) * (0.88 + 0.12 * Math.sin(game.t * 70));
    this.heat(hit, foc, dt);
    const near = lerp(0.16, 1, sstep(0.04, 0.8, ship.rs));
    B.uW.value =
      this.pow * lerp(1, 0.45, foc) * (hit ? (0.085 * near) / Math.max(0.4 * near, cam.distanceTo(hit)) : 0.022);
    parts.emit(K.GLOW, A.x, A.y, A.z, 0, 0, 0, 0.05, rnd(0.05, 0.065) * ship.rs, 2.2, 1, 0.28);
    if (!hit || dt <= 0) {
      L.set(0, 0, 0);
      X.last = null;
      return;
    }
    const n = toLocal(hit),
      done = range.by('laser', () => X.fire(dt, new Sim.Vec3().copy(hit), T));
    if (X.drill > 0.5) {
      if (X.bore?.d! >= 1 && !done) {
        const O = beamOut.material.uniforms,
          w = toWorld(n);
        beamOut.visible = true;
        O.A.value.copy(w).multiplyScalar(-1);
        O.B.value.copy(w).multiplyScalar(-9);
        O.M.value.copy(w).multiplyScalar(-5);
        O.uP.value = B.uP.value * 0.8;
        O.uW.value = 0.02;
        O.cA.value.copy(B.cA.value);
        O.cB.value.copy(B.cB.value);
        if (Math.random() < dt * 30) jetPuff(w.negate(), 1);
      }
      if (Math.random() < dt * (20 + 90 * foc)) jetPuff(hit, 0.35 + 0.5 * foc);
    }
    const w = hit,
      sp = lerp(0.28, 1, sstep(0.15, 1.2, cam.distanceTo(w))),
      lh = 1 + 0.09 * sp;
    U.uLA.value[0].set(n.x * lh, n.y * lh, n.z * lh, 26 / (sp * sp));
    L.set(5, 2.3, 0.6).multiplyScalar(sp * (0.8 + 0.4 * Math.random()));
    let k = dt * 240;
    while (k > 0) {
      if (Math.random() < k) {
        const d = rvec(0.5).addScaledVector(w, rnd(0.25, 1.5)).multiplyScalar(sp);
        parts.emit(K.SPARK, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.3, 1.2), rnd(0.003, 0.0065), 5, 2.6, 0.8);
      }
      k--;
    }
    if (Math.random() < dt * 34)
      parts.emit(
        K.FIRE,
        w.x,
        w.y,
        w.z,
        w.x * 0.3 + rnd(-0.1, 0.1),
        w.y * 0.3 + rnd(-0.1, 0.1),
        w.z * 0.3,
        rnd(0.25, 0.5),
        rnd(0.03, 0.055) * lerp(0.5, 1, sp),
        2.6,
        1.2,
        0.35,
      );
    if (Math.random() < dt * 16) {
      const d = rvec(0.1);
      parts.emit(
        K.SMOKE,
        w.x,
        w.y,
        w.z,
        w.x * 0.2 + d.x,
        w.y * 0.2 + d.y,
        w.z * 0.2 + d.z,
        rnd(1, 2.2),
        rnd(0.03, 0.06),
        0.05,
        0.042,
        0.04,
      );
    }
    if (Math.random() < dt * 7) rocks.emit(w, rvec(0.4).addScaledVector(w, rnd(0.6, 1.2)), rnd(0.003, 0.007), 1);
    fx.shake = Math.max(fx.shake, 0.13);
  },
};
