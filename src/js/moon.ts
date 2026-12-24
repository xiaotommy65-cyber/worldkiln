/* ───────────── 衛星 ─────────────
   有些星球旁邊有一到兩顆衛星，看得到，也打得下來。公轉、血量、墜落路線與落地時間都在 src/sim/moon.ts，這裡只負責畫面與聲音。
   每顆衛星是 foes.list 裡的一筆（D.moon），所以鎖定、血條與所有武器都通用；它不算敵人，關掉「敵方小隊」也在。
   位置用星球座標（星球中心是原點、單位是星球半徑）。有沒有衛星由獨立雜湊決定，不影響既有的宇宙。
   p.st.moon 記哪幾顆已經打掉（第幾顆就是第幾個位元），會存檔；重建星球時一起復原。 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { CALM, GFX, PI, TAU, TUNE, V3, lerp, prng, rnd, rvec, sstep, tangent, typeOf } from './core';
import { game } from './state';
import { SUN, camera, scene } from './render';
import { detail, vec4s } from './planet';
import { sunLight } from './space';
import { K, fx, parts, rocks, toLocal, toWorld } from './fx';
import { store } from './store';
import { niceDir, rig, systemOf, univ } from './universe';
import { HIT, impact } from './range';
import { foes } from './foes';
import { fort } from './fort';
import { sfx } from './sound';
import { ruin } from './ruin';
import { aimAt, buzz, ray } from './input';
import { hud } from './hud';
import { TALL } from './ui';
import { fitD } from './loop';
import MOON_FRAG from '../shaders/moon.frag';
import MOON_VERT from '../shaders/moon.vert';

const MW = GFX.scale < 0.8 ? 512 : 1024; // 隕石坑貼圖的寬度
const MOONS = [
  // 顏色：灰白、鐵鏽、冰、硫磺
  [
    [0.33, 0.305, 0.275],
    [0.235, 0.23, 0.232],
  ],
  [
    [0.32, 0.21, 0.145],
    [0.22, 0.155, 0.125],
  ],
  [
    [0.44, 0.49, 0.53],
    [0.29, 0.315, 0.35],
  ],
  [
    [0.45, 0.36, 0.15],
    [0.3, 0.155, 0.08],
  ],
];
export const moon = new (class {
  declare L: any[];
  declare at: any;
  declare job: any[][] | null;
  declare slow: number;
  declare x: V3;
  declare y: V3;
  declare z: V3;
  declare q: Quat;
  declare m: M4;
  sd = Sim.SHARDS.map(s => new V3().copy(s.at)); // 十四塊碎片的中心
  k = Sim.SHARDS.map(s => s.late);
  declare geo: Geo;
  declare pool: Mesh3;
  declare outer: number;
  declare staged: boolean;
  constructor() {
    this.L = []; // 眼前這顆星球的衛星
    this.at = null;
    this.job = null;
    this.slow = 0;
    this.x = new V3();
    this.y = new V3();
    this.z = new V3();
    this.q = new THREE.Quaternion();
    this.m = new THREE.Matrix4();
    this.geo = this.shape();
    this.pool = [0, 1].map(() => this.body()) as any;
  }
  // 模型只有一份：外殼、每塊碎片的內壁，以及中間的熔岩核。高低起伏由貼圖在頂點著色器裡推出來
  shape() {
    const W = 112,
      H = 56,
      P: any = [],
      T: any = [],
      S: number[] = [],
      Ks: any = [],
      In: any = [],
      edge = new Map(),
      c = new V3(),
      q = new V3();
    const at = (i: number, j: number) => {
      const u = i / W,
        v = j / H,
        s = Math.sin(v * PI);
      return {
        d: new V3(-Math.cos(u * TAU) * s, Math.cos(v * PI), Math.sin(u * TAU) * s),
        u,
        v: 1 - v,
        k: (i % W) + j * W,
      };
    };
    const put = (o: any, inner: number, s: number) => {
      P.push(o.d.x, o.d.y, o.d.z);
      T.push(o.u, o.v);
      const z = s < 0 ? { x: 0, y: 0, z: 0 } : this.sd[s];
      S.push(z.x, z.y, z.z);
      Ks.push(inner, s < 0 ? 0.5 : this.k[s]);
    };
    const cell = (d: any) => {
      const f = (a: number, b: number) => Math.sin(a * 9 + b),
        g = (a: number) => Math.sin(a * 21);
      q.set(
        d.x + 0.09 * f(d.y, 1) + 0.05 * g(d.z),
        d.y + 0.09 * f(d.z, 2) + 0.05 * g(d.x),
        d.z + 0.09 * f(d.x, 3) + 0.05 * g(d.y),
      );
      let b = 0,
        m = -9;
      this.sd.forEach((s, i) => {
        const v = s.dot(q);
        if (v > m) {
          m = v;
          b = i;
        }
      });
      return b;
    };
    const tri = (a: any, b: any, e: any) => {
      const s = cell(c.copy(a.d).add(b.d).add(e.d).normalize());
      for (const o of [a, b, e]) put(o, 0, s);
      In.push([e, b, a, s]);
      for (const [x, y] of [
        [a, b],
        [b, e],
        [e, a],
      ]) {
        const k = x.k < y.k ? x.k + '_' + y.k : y.k + '_' + x.k,
          o = edge.get(k);
        if (o) o[3] = s;
        else edge.set(k, [x, y, s, s]);
      }
    };
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const a = at(i, j),
          b = at(i, j + 1),
          d = at(i + 1, j + 1),
          e = at(i + 1, j);
        if (j < H - 1) tri(a, b, d);
        if (j) tri(a, d, e);
      }
    this.outer = P.length / 3;
    for (const [a, b, e, s] of In) for (const o of [a, b, e]) put(o, 1, s);
    // 兩塊碎片相鄰的邊各補一面牆，裂開時才是有厚度的石塊
    for (const [x, y, s, t] of edge.values())
      if (s !== t)
        for (const [a, b, k] of [
          [y, x, s],
          [x, y, t],
        ]) {
          put(a, 0.02, k);
          put(b, 0.02, k);
          put(b, 1, k);
          put(a, 0.02, k);
          put(b, 1, k);
          put(a, 1, k);
        }
    for (let j = 0; j < 12; j++)
      for (let i = 0; i < 24; i++) {
        const f = (i: number, j: number) => at((i * W) / 24, (j * H) / 12),
          [a, b, d, e] = [f(i, j), f(i, j + 1), f(i + 1, j + 1), f(i + 1, j)];
        for (const o of [a, b, d, a, d, e]) put(o, 1, -1);
      }
    const g = new THREE.BufferGeometry(),
      B = (a: any, n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', B(P, 3));
    g.setAttribute('uv', B(T, 2));
    g.setAttribute('aS', B(S, 3));
    g.setAttribute('aK', B(Ks, 2));
    return g;
  }
  body() {
    const W = MW,
      H = MW / 2,
      t = new THREE.DataTexture(new Uint8Array(W * H * 4).fill(128), W, H);
    t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    const v = () => ({ value: new V3() }),
      f = (x = 0) => ({ value: x }),
      u = {
        tM: { value: t },
        tG: { value: detail.rt[0].texture },
        uSh: v(),
        uB0: v(),
        uB1: v(),
        uB2: v(),
        uV: v(),
        uSunW: { value: SUN },
        uSunC: sunLight,
        uC0: v(),
        uC1: v(),
        uFill: v(),
        uFd: v(),
        uSd: { value: this.sd },
        uHit: { value: vec4s(6) },
        uRot: { value: new THREE.Matrix3() },
        uOpen: f(),
        uRel: f(0.1),
        uT: f(),
        uLag: f(),
        uR: f(0.3),
        uHp: f(),
        uDark: f(1),
        uHeat: f(1),
        uNear: f(),
        uFade: f(1),
      },
      // 每次開啟都用同一份模型，未裂開時只畫外殼
      g = this.geo.clone();
    for (const k in this.geo.attributes) g.setAttribute(k, this.geo.attributes[k]);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: MOON_VERT,
        fragmentShader: MOON_FRAG,
      }),
    );
    m.frustumCulled = false;
    m.visible = false;
    (m as any).t = t;
    (m as any).u = u;
    scene.add(m);
    return m;
  }

  /* ── 哪些星球有、長什麼樣子 ── */
  of(p: any) {
    return Sim.moonsOf(p, systemOf(p.star).indexOf(p));
  }
  /* 隕石坑貼圖由 Sim.moonSkin 算。平常在背景執行緒做，而且行星一開始準備就先送出去，抵達時多半已經好了；
     背景不能用、或等了兩秒還沒回來，就在這裡分好幾幀做 */
  w = null as any; // 背景執行緒；false 是不能用
  skins = new Map<number, any>(); // 種子 → 算好的像素，null 是還在算
  ask({ seed, lump }: any) {
    if (this.w === null)
      try {
        const u = URL.createObjectURL(
          new Blob(
            [
              // 成品壓縮後函式會改名，所以自己補上名字
              `const skin=${Sim.moonSkin},prng=${Sim.prng};onmessage=e=>{const[s,l,W]=e.data,g=skin(s,l,W,prng);let r;do r=g.next();while(!r.done);postMessage([s,r.value],[r.value.buffer])}`,
            ],
            { type: 'text/javascript' },
          ),
        );
        this.w = new Worker(u);
        this.w.onmessage = (e: any) => this.skins.has(e.data[0]) && this.skins.set(e.data[0], e.data[1]);
        this.w.onerror = () => ((this.w = false), this.skins.clear());
      } catch {
        this.w = false;
      }
    if (!this.w || this.skins.has(seed)) return;
    this.skins.set(seed, null);
    this.w.postMessage([seed, lump, MW]);
  }
  // 先替 p 的衛星算貼圖，留著的只有 p 的
  ahead(p: any) {
    const L = this.of(p);
    for (const k of this.skins.keys()) if (!L.some(o => o.seed === k)) this.skins.delete(k);
    for (const o of L) if (!(((p.st.moon || 0) >> o.i) & 1)) this.ask(o);
  }
  *paint(info: any, m: any) {
    for (let n = 0, idle = true; idle && n < 120 && this.skins.get(info.seed) === null; n++) {
      // 測試與拍照會一口氣跑很多幀、中間不讓瀏覽器喘氣，那樣永遠等不到背景的結果：發現沒喘氣就不等了
      idle = false;
      Promise.resolve().then(() => (idle = true));
      yield;
    }
    const D = this.skins.get(info.seed) || (yield* Sim.moonSkin(info.seed, info.lump, MW, Sim.prng));
    this.skins.delete(info.seed);
    m.t.image.data.set(D);
    m.t.needsUpdate = true;
  }

  /* ── 抵達與離開 ── */
  enter(p: any) {
    this.drop();
    this.at = p;
    if (!p) return;
    this.staged = false;
    const L = this.of(p);
    p.moons = L.length;
    L.forEach(info => {
      if (((p.st.moon || 0) >> info.i) & 1) return;
      const m = (this.pool as any)[info.i],
        u = m.u,
        C = MOONS[info.col],
        r = prng(info.seed + 5),
        { R, lump } = info,
        M: any = new Sim.Moon(info);
      M.m = m;
      M.age = 0;
      r(); // 前兩個數是自轉速度與角度，由 Sim.Moon 用掉
      r();
      u.uC0.value.set(...C[0]);
      u.uC1.value.set(...C[1]);
      u.uSh.value.set(1 + (r() - 0.3) * lump, 1 - r() * lump, 1 - r() * lump);
      u.uRel.value = lump > 0.1 ? 0.5 : 0.17;
      u.uR.value = R;
      u.uOpen.value = u.uT.value = u.uLag.value = u.uHp.value = 0;
      u.uV.value.set(0, 0, 0);
      u.uHeat.value = 1;
      u.uHit.value.forEach((h: any) => h.set(0, 0, 0, 0));
      m.geometry.setDrawRange(0, this.outer);
      this.L.push(M);
    });
    this.ahead(p);
    const G = this.L.map(M => [M, this.paint(M.info, M.m)]);
    this.job = G.length ? G : null;
    if (rig.mode === 'orbit') this.stage(camera.position);
    else if (rig.mode === 'warp') this.stage(niceDir(p));
    else this.stage(this.x.copy(rig.pos).sub(p.pos), true);
  }
  drop() {
    for (const M of this.L) {
      M.m.visible = false;
      M.snd?.stop(0.4);
      const i = foes.list.indexOf(M.o);
      if (i >= 0) foes.list.splice(i, 1);
    }
    if (this.slow) game.slow = 1;
    this.slow = 0;
    this.L.length = 0;
    this.job = null;
  }
  // 重建星球：衛星一起回來
  reset() {
    this.at = null;
  }
  // 擺在抵達時看得到的地方
  stage(c: any, soft?: any) {
    if (!this.L.length) return;
    this.staged = !soft;
    for (const M of this.L) {
      M.place(c, fitD, TALL.matches, SUN);
      if (M.st !== 'fall') M.m.u.uB0.value.copy(M.p);
    }
  }
  // 墜落路線要看的東西
  eye() {
    return {
      pos: camera.position,
      look: camera.quaternion,
      speed: univ.focus ? rig.vel.length() / univ.focus.R : 0,
    };
  }

  /* ── 每幀，由 foes.update 呼叫 ── */
  update(dt: number, rd: number) {
    const f = univ.focus;
    if (f !== this.at) this.enter(f);
    if (this.slow > 0) {
      this.slow = Math.max(0, this.slow - rd);
      if (game.mode === 'play') game.slow = lerp(1, 0.3, sstep(0, 0.6, this.slow));
    }
    if (!f || !this.L.length) return;
    if (this.job) {
      const [M, g] = this.job[0];
      if (g.next().done) {
        M.st = 'orbit';
        this.job.shift();
        if (!this.job.length) this.job = null;
      }
    }
    if (!this.staged && rig.mode === 'orbit') this.stage(camera.position);
    const G = typeOf(f).ground;
    for (let i = this.L.length - 1; i >= 0; i--) {
      const M = this.L[i],
        u = M.m.u,
        o = M.o;
      if (M.st === 'load') continue;
      M.age += rd;
      M.m.visible = true;
      M.orbit(dt, game.mode === 'dead' && ruin.t < 9 ? 0.05 * Math.exp(-ruin.t * 0.4) : 0); // 星球沒了：被爆炸推開，慢慢漂遠
      for (const h of u.uHit.value) if (h.w > 0) h.w = Math.max(0.001, h.w - dt * 0.42);
      if (M.st === 'fall') {
        if (this.fall(M, dt)) {
          M.m.visible = false;
          M.snd?.stop(1.2);
          this.L.splice(i, 1);
          continue;
        }
      } else {
        u.uB0.value.copy(M.p);
        u.uHp.value += (1 - o.hp / o.max - u.uHp.value) * (1 - Math.exp(-rd * 9));
        const { o: O, d } = ray(...(aimAt() as [number, number]));
        M.sight(O, d, camera.position);
        if (game.mode !== 'play' || rig.mode === 'warp') o.hide = true;
        else if (!foes.list.includes(o)) foes.list.push(o);
      }
      this.m.makeRotationFromQuaternion(this.q.copy(M.q));
      u.uRot.value.setFromMatrix4(this.m);
      // 光：星球的影子、星球反射的光
      const c = this.x.copy(M.st === 'fall' ? M.w : M.p),
        l = c.length(),
        s = c.dot(SUN),
        r = Math.sqrt(Math.max(0, l * l - s * s));
      u.uDark.value = s > 0 ? 1 : sstep(1 - M.R * 0.8, 1 + M.R, r);
      const k = (0.55 / (l * l)) * (0.25 + 0.75 * Math.max(0, s / l)) * (game.mode === 'dead' ? 0.1 : 1);
      u.uFill.value.set(G[0] * k + G[3] / l / l, G[1] * k + G[4] / l / l, G[2] * k + G[5] / l / l).multiplyScalar(4);
      u.uFd.value
        .copy(c)
        .multiplyScalar(-1 / l)
        .applyQuaternion(this.q.copy(M.q).invert());
      const cd = c.distanceTo(camera.position);
      u.uNear.value = GFX.detail * sstep(M.R * 9, M.R * 2.4, cd);
      u.uFade.value = Math.min(1, M.age * 1.4) * (rig.mode === 'flight' ? 1 : sstep(M.R * 1.15, M.R * 1.7, cd)); // 鏡頭繞到它裡面時化開，不擋畫面
    }
  }
  /* ── 挨打與墜落 ── */
  hit(o: any, d: number) {
    const M = o.moon,
      L = M.m.u.uHit.value,
      n = this.z.copy(o.w).sub(M.p).applyQuaternion(this.q.copy(M.q).invert()).normalize();
    M.hot = 1;
    // 一下就打碎時不提示，直接由 broke() 說它正在墜落
    if (!store.s.guideMoon && o.hp > d) {
      store.s.guideMoon = 1;
      hud.tip('打碎衛星，它會砸在星球上');
    }
    let b = 0;
    for (let i = 0; i < 6; i++) {
      if (L[i].w > 0 && Math.hypot(L[i].x - n.x, L[i].y - n.y, L[i].z - n.z) < 0.16) {
        L[i].w = Math.min(1.15, L[i].w + d / 60);
        return;
      }
      if (L[i].w < L[b].w) b = i;
    }
    L[b].set(n.x, n.y, n.z, Math.min(1.15, 0.45 + d / 160));
  }
  broke(o: any) {
    const M = o.moon,
      p = univ.focus,
      m = M.p;
    p.st.moon = (p.st.moon || 0) | (1 << M.i);
    M.shatter(this.eye());
    M.m.u.uB0.value.copy(m);
    M.m.geometry.setDrawRange(0, Infinity);
    // 裂開的瞬間：碎石往外噴，火光從裂縫透出來
    const R = M.R;
    for (let i = 260 * (TUNE.parts as any); i > 0; i--) {
      const d = rvec(1),
        v = rnd(0.05, 0.9) * R * 3;
      parts.emit(
        i % 5 ? K.SPARK : K.FIRE,
        m.x + d.x * R,
        m.y + d.y * R,
        m.z + d.z * R,
        d.x * v,
        d.y * v,
        d.z * v,
        rnd(0.6, 2),
        rnd(0.006, 0.014) * (i % 5 ? 1 : 3),
        2.6,
        1.3,
        0.45,
      );
    }
    for (let i = 0; i < 26; i++) {
      const d = rvec(1);
      rocks.emit(d.clone().multiplyScalar(R).add(m), d.multiplyScalar(rnd(0.1, 0.5)), rnd(0.012, 0.04), 1);
    }
    fx.punch(0.9, 0.12, 0.12, [1, 0.8, 0.55]);
    sfx.own('moon_break', { gain: 1.2, prio: true }, () => {
      sfx.play('burst', { gain: 1.1, rate: 0.55, prio: true });
      sfx.play('quake', { gain: 0.9, rate: 0.6 });
    });
    M.snd = sfx.play('boost', { loop: true, gain: 0.05, rate: 0.5 });
    buzz([40, 30, 80]);
    store.s.guideMoon = 1;
    hud.tip('衛星碎裂，正在墜向星球');
  }
  // 墜落：回傳 true 表示結束
  fall(M: any, dt: number) {
    const u = M.m.u,
      l = this.y.copy(M.w);
    M.fall(dt, this.eye());
    const { x, s } = M;
    u.uB1.value.copy(M.B);
    u.uB2.value.copy(M.C);
    u.uOpen.value = M.open;
    u.uLag.value = M.lag;
    u.uT.value = s;
    u.uHp.value = 1;
    u.uHeat.value = lerp(1.25, 0.64, sstep(0, 2, M.t));
    u.uV.value.copy(M.w).sub(l);
    if (u.uV.value.lengthSq() > 1e-12) u.uV.value.normalize();
    else u.uV.value.set(0, 0, 0);
    M.snd?.set?.(0.8 + 0.9 * x);
    M.snd?.vol?.(Math.min(0.9, 0.08 + x * x));
    if (game.mode !== 'play') return !['critical', 'dead'].includes(game.mode) || s > M.s1;
    const end = M.land({
      get playing() {
        return game.mode === 'play';
      },
      crash: (w: any) => this.crash(toLocal(this.x.copy(w))),
      shard: (c: any) => {
        impact(toLocal(this.x.copy(c)), HIT.shard);
        sfx.play('asteroid', { gain: rnd(0.4, 0.7), rate: rnd(0.8, 1.2) });
      },
      trail: (c: any, r: any) => this.trail(M, c, r, dt),
    });
    if (game.mode !== 'play') return false;
    if (s > M.s1 * 0.72 && !M.big) {
      // 還沒撞上，地面已經被照亮
      const n = toLocal(this.x.copy(M.C));
      if ((M.gl = (M.gl || 0) - dt) <= 0) {
        M.gl = 0.12;
        const g = sstep(M.s1 * 0.72, M.s1, s);
        fx.light(n, { h: 0.5, c: [7 * g, 3.6 * g, 1.3 * g], d: 0.3, f: 3 });
      }
      fx.shake = Math.max(fx.shake, 0.35 * sstep(M.s1 * 0.72, M.s1, s));
    }
    return end;
  }
  // 碎片拖著的火與煙，越接近地面越亮
  trail(M: any, c: any, r: number, dt: number) {
    const near = sstep(2.4, 1.2, r);
    for (let j = dt * (TUNE.parts as any) * (5 + 26 * near); j > 0; j--)
      if (Math.random() < j) {
        const d = rvec(M.R * 0.28);
        parts.emit(
          Math.random() < 0.35 + 0.3 * near ? K.FIRE : Math.random() < 0.5 ? K.SMOKE : K.SPARK,
          c.x + d.x,
          c.y + d.y,
          c.z + d.z,
          d.x * 0.3,
          d.y * 0.3,
          d.z * 0.3,
          rnd(0.5, 1.5),
          rnd(0.014, 0.034) * (0.6 + near),
          1.9 * (0.4 + near),
          0.8 * (0.4 + near),
          0.22,
        );
      }
  }
  crash(n: any) {
    store.s.moons = (store.s.moons || 0) + 1;
    impact(n, HIT.moon);
    const w = toWorld(n);
    // 濺起的一圈岩漿簾幕，往外倒下來
    const e = tangent(w),
      f = new V3().crossVectors(w, e);
    for (let i = 0; i < 220 * (TUNE.parts as any); i++) {
      const a = rnd(0, TAU),
        c = Math.cos(a),
        s = Math.sin(a),
        v = rnd(0.5, 1.5);
      parts.emit(
        i % 4 ? K.SPARK : K.FIRE,
        w.x + (e.x * c + f.x * s) * 0.3,
        w.y + (e.y * c + f.y * s) * 0.3,
        w.z + (e.z * c + f.z * s) * 0.3,
        (e.x * c + f.x * s) * v + w.x * v * 0.9,
        (e.y * c + f.y * s) * v + w.y * v * 0.9,
        (e.z * c + f.z * s) * v + w.z * v * 0.9,
        rnd(0.9, 2.4),
        rnd(0.006, 0.013) * (i % 4 ? 1 : 3),
        2.1,
        0.95,
        0.28,
      );
    }
    for (let i = 0; i < 40; i++)
      rocks.emit(
        w.clone().multiplyScalar(1.02),
        rvec(0.7).addScaledVector(w, rnd(0.5, 1.2)),
        rnd(0.012, 0.045),
        1,
        i < 14,
      );
    if (!CALM && game.mode === 'play' && !fort.slow) this.slow = 1.1;
    sfx.own('moon_impact', { gain: 1.4, prio: true }, () => {
      sfx.play('asteroid', { gain: 1.3, rate: 0.5, prio: true });
      sfx.play('antimatter', { offset: 0.35, gain: 0.9, rate: 0.55 });
    });
    buzz([80, 30, 140]);
    hud.tip('衛星撞擊');
  }
})();
