/* ───────────── 會求生的星球 ─────────────
   平時有航班在城市之間來回；一開始轟炸，航班停飛，還沒毀掉的城市一艘一艘把人往外送，傷得越重逃得越急。
   只是畫面：不改人口數字，也打不到。
   每艘船只在出發時寫一次資料（出發點、方向、時間），路線與尾煙都在頂點著色器裡用時間算出來，所以幾乎不花程式時間。 */
import { emit } from './bus';
import * as THREE from './three';
import { GFX, QUALITY, V3, clamp, rnd, sstep, tangent } from './core';
import { game } from './state';
import { DH, DW } from './scars';
import { U, scars, world } from './planet';
import { viewU } from './space';
import { store } from './store';
import { baked, univ } from './universe';
import EXODUS_FRAG from '../shaders/exodus.frag';
import EXODUS_VERT from '../shaders/exodus.vert';

export const exodus = new (class {
  declare max: number;
  declare at: any;
  declare u: any;
  declare mesh: Mesh3;
  declare p: any;
  declare city: any[];
  declare x: V3;
  declare y: V3;
  declare c: V3;
  declare i: any;
  declare t: number;
  declare fear: any;
  declare rest: number;
  declare cd: any;
  declare busy: any;
  declare ships: number;
  declare a0: number;
  constructor() {
    const low = GFX === QUALITY.low,
      K = low ? 12 : 22,
      P: any[] = [],
      I: any[] = [];
    this.max = low ? 40 : 96;
    for (let i = 0; i <= K; i++) P.push(i / K, -1, 0, i / K, 1, 0);
    for (let i = 0; i < K; i++) {
      const a = i * 2;
      I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    // 最後四個頂點是船本身的光點（z＝1）
    const h = P.length / 3;
    P.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1);
    I.push(h, h + 1, h + 2, h, h + 2, h + 3);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    g.setIndex(I);
    this.at = ['aN', 'aT', 'aK'].map(k => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4).fill(-99), 4).setUsage(
        THREE.DynamicDrawUsage,
      );
      g.setAttribute(k, a);
      return a;
    });
    g.instanceCount = this.max;
    this.u = { uT: { value: 0 }, uRes: viewU.uRes, uSun: U.uSun, uSunC: U.uSunC };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: EXODUS_VERT,
        fragmentShader: EXODUS_FRAG,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4.4;
    world.add(this.mesh);
    this.p = null;
    this.city = [];
    this.x = new V3();
    this.y = new V3();
    this.c = new V3();
    this.clear();
  }
  clear() {
    this.i = 0;
    this.t = 0;
    this.fear = 0;
    this.rest = 0;
    this.cd = 0;
    this.busy = 0; // 到什麼時候之前還有船在飛
    this.ships = 0;
    this.at[0].array.fill(-99);
    this.at[0].needsUpdate = true;
  }
  // 依人口密度挑出一批城市。只在換星球時做一次
  enter(p: any) {
    this.p = p;
    this.clear();
    this.city = [];
    this.a0 = game.alive;
    if (p.pop < 1e4) return;
    const L: any[] = [];
    let sum = 0;
    for (let k = 0; k < 9000; k++) {
      const o = (Math.random() * DW * DH) | 0,
        v = scars.pop[o];
      if (v > 0) L.push([o, (sum += v)]);
    }
    for (let k = 0; k < 220 && sum; k++) {
      const r = Math.random() * sum;
      let a = 0,
        b = L.length - 1;
      while (a < b) {
        const m = (a + b) >> 1;
        L[m][1] < r ? (a = m + 1) : (b = m);
      }
      const o = L[a][0],
        i = o % DW,
        j = (o - i) / DW,
        s = scars.gD.r[1][j];
      this.city.push({ o, n: new V3(-scars.gD.c[0][i] * s, scars.gD.r[0][j], scars.gD.c[1][i] * s) });
    }
  }
  up(c: any) {
    return scars.lit(c.o);
  }
  // 挑一座還在的城市：看得到的那一面，靠近剛被打中的地方優先
  pick(near?: any) {
    const C = this.city;
    let best = null,
      bs = -9;
    for (let k = 0; k < 14; k++) {
      const c = C[(Math.random() * C.length) | 0];
      if (!c || !this.up(c)) continue;
      const f = c.n.dot(this.c),
        d = near ? near.dot(c.n) : 0,
        s = Math.random() * 0.8 + sstep(-0.1, 0.35, f) * 1.2 + (near ? sstep(0.2, 0.9, d) * 0.9 : 0);
      if (s > bs) {
        bs = s;
        best = c;
      }
    }
    return best;
  }
  put(n: any, t: any, life: number, arc: number, high: number, kind: number) {
    const i = this.i;
    this.i = (i + 1) % this.max;
    this.at[0].setXYZW(i, n.x, n.y, n.z, this.t);
    this.at[1].setXYZW(i, t.x, t.y, t.z, life);
    this.at[2].setXYZW(i, arc, high, Math.random(), kind);
    for (const a of this.at) a.needsUpdate = true;
    this.busy = Math.max(this.busy, this.t + life * 1.5 + 1.7);
  }
  // 一艘撤離船：先直直往上，再轉彎加速離開
  flee() {
    const c = this.pick(scars.stamps ? scars.last : null);
    if (!c) return false;
    this.put(c.n, tangent(c.n), rnd(8, 12), rnd(0.5, 1.35), rnd(0.13, 0.26), 0);
    this.ships++;
    return true;
  }
  // 一班航班：從一座城市飛到另一座
  hop() {
    const a = this.pick(),
      b = this.pick();
    if (!a || !b || a === b) return;
    const d = clamp(a.n.dot(b.n), -1, 1),
      w = Math.acos(d);
    if (w < 0.12 || w > 1.3) return;
    this.x.copy(b.n).addScaledVector(a.n, -d).normalize();
    this.put(a.n, this.x, 6 + w * 22, w, 0.008 + w * 0.022, 1);
  }
  update(dt: number) {
    const p = univ.focus,
      on = p && baked === p && (game.mode === 'play' || game.mode === 'critical');
    this.mesh.visible = !!on && this.busy > this.t;
    if (!on) {
      if (this.p) {
        this.p = null;
        this.clear();
      }
      return;
    }
    if (this.p !== p) this.enter(p);
    this.u.uT.value = this.t += dt;
    this.c.copy(U.uCam.value).normalize();
    const lost = (this.a0 - game.alive) / game.total;
    this.a0 = game.alive;
    if (!this.city.length || game.mode !== 'play') return;
    if (lost > 2e-5) {
      this.fear = Math.min(28, this.fear + clamp(lost * 260, 1.2, 16));
      this.rest = 25;
      if (!store.s.guideFolk && p.pop > 1e8) {
        store.s.guideFolk = 1;
        emit('planet.flee', {});
      }
    }
    this.rest -= dt;
    if ((this.cd -= dt) > 0) return;
    const hurt = 1 - game.integrity / 100;
    if (this.fear >= 1) {
      this.fear--;
      this.cd = rnd(0.5, 1.4) / (1 + this.fear * 0.35);
      this.flee();
    } else if (hurt > 0.12) {
      // 傷重的星球就算你停手，也還會有人陸續離開
      this.cd = rnd(1.4, 3.4) / (0.6 + hurt * 2);
      this.flee();
    } else {
      this.cd = this.rest > 0 ? 1 : rnd(0.5, 1.6);
      if (this.rest <= 0) this.hop();
    }
  }
})();
