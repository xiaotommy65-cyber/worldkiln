/* ───────────── 小行星帶 ─────────────
   兩顆行星之間的一圈岩石。遠看是一條閃著碎光的帶子（固定的光點，位置就在真正的軌道上），
   飛進去換成實體石塊：以雜湊決定每一格有沒有石頭、多大、怎麼轉，不儲存，也不會重複出現同一塊。
   石頭的位置在 JS 這邊就算好，所以撞得到、打得碎，機體不會穿過去。整條帶子跟著恆星公轉，飛在裡面的人也被帶著一起轉。 */
import { emit } from './bus';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { GFX, QUALITY, TAU, V3, clamp, lerp, mix32, prng, rnd, rvec, sstep } from './core';
import { game } from './state';
import { NOISE, RAMP } from './glsl';
import { GLOW, SUN, scene, setStage } from './render';
import { CZ, quadGeo, starU, sunLight, sunT, viewU } from './space';
import { K, fx, parts } from './fx';
import { comp, rig, systemOf, univ } from './universe';
import { laser, ship } from './ship';
import { sfx } from './sound';
import { input, ray } from './input';
import { foes } from './foes';

const ROCKF = `precision highp float;varying vec3 vO,vW;varying float vS,vE;uniform vec3 uSunW,uSunC;uniform float uTime;${NOISE}${RAMP}
float pit(vec3 p){vec3 i=floor(p),f=p-i;float h=0.;for(int a=0;a<=1;a++)for(int b=0;b<=1;b++)for(int c=0;c<=1;c++){vec3 g=vec3(a,b,c),k=h33(i+g+vS);float R=.20+.42*k.y*k.y,d=length(g+(k-.5)*.5-f)/R;h+=d<1.?(d*d-1.)*R*.8+.22*R*smoothstep(.6,1.,d):.22*R*exp((1.-d)*5.);}return h;}
float hgt(vec3 o){vec3 q=o+vS*7.;return pit(q*1.7)*.34+pit(q*4.3)*.13+(fbm(q*2.1,4)-.5)*.22+(vn(q*19.)*.6+vn(q*47.)*.4-.5)*.032;}
void main(){vec3 fx=dFdx(vW),fy=dFdy(vW),n=normalize(cross(fx,fy)),v=normalize(cameraPosition-vW);if(dot(n,v)<0.)n=-n;float gl=dot(n,uSunW);float D=length(cameraPosition-vW);
 vec3 q=vO+vS*7.;float a=fbm(q*2.1,4),b=vn(q*19.)*.6+vn(q*47.)*.4,h=hgt(vO);
 vec3 r1=cross(fy,n),r2=cross(n,fx);float det=dot(fx,r1);vec3 gr=sign(det)*((hgt(vO+dFdx(vO))-h)*r1+(hgt(vO+dFdy(vO))-h)*r2);float ln=length(gr);float lim=abs(det)*1.6;if(ln>lim)gr*=lim/ln;n=normalize(abs(det)*n-gr*vE);
 // 三種石頭：含碳的深灰、含鐵的紅褐、帶冰的灰白
 vec3 c=vS<.5?mix(vec3(.075,.070,.066),vec3(.16,.145,.13),a):vS<.86?mix(vec3(.15,.085,.055),vec3(.27,.18,.125),a):mix(vec3(.17,.185,.20),vec3(.33,.36,.385),smoothstep(.35,.7,a));c*=.62+.75*b;c*=1.+clamp(h*1.5,-.45,.5);
 float nd=max(dot(n,uSunW),0.)*smoothstep(-.12,.38,gl),sp=pow(max(dot(normalize(uSunW+v),n),0.),24.)*(vS<.5?.05:vS<.86?.10:.26);
 vec3 l=c*(uSunC*nd*2.15+vec3(.026,.030,.040)*(1.4+n.y)+uSunC*.030*max(dot(n,v),0.))+uSunC*sp*nd;gl_FragColor=vec4(l,1.);}`;
const ORIGIN = new V3(); // 太空裡鏡頭就是原點
export const belt = new (class {
  declare low: boolean;
  declare def: any;
  declare spot: any;
  declare k: number;
  declare list: any[];
  declare gone: Set<any>;
  declare near: any;
  declare c: V3;
  declare v: V3;
  declare e: V3;
  declare w: V3;
  declare u: V3;
  declare q: Quat;
  declare m: M4;
  declare at: V3;
  declare s: V3;
  declare in: boolean;
  declare lod: any;
  declare mesh: any;
  declare fu: any;
  declare far: Mesh3;
  declare key: any;
  declare ang: any;
  declare lx: number;
  declare lz: number;
  declare ly: number;
  constructor() {
    this.low = GFX === QUALITY.low;
    this.def = null;
    this.spot = null;
    this.k = 0;
    this.list = [];
    this.gone = new Set();
    this.near = null;
    this.c = new V3();
    this.v = new V3();
    this.e = new V3();
    this.w = new V3();
    this.u = new V3();
    this.q = new THREE.Quaternion();
    this.m = new THREE.Matrix4();
    this.at = new V3();
    this.s = new V3();
    this.in = false;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSunW: { value: SUN }, uSunC: sunLight, uTime: sunT },
      vertexShader: `attribute float aS;varying vec3 vO,vW;varying float vS,vE;${NOISE}void main(){vec3 p=position,o=vec3(aS*61.,aS*17.,aS*37.);float r=min(1.,.64+.60*fbm(p*1.05+o,3)-.12*smoothstep(.62,.8,vn(p*1.7-o)));p*=r;vO=p;vS=aS;vE=length(mat3(instanceMatrix)[0]);vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: ROCKF,
    });
    // 兩種細緻度：畫面上夠大的用細的網格，其餘用粗的
    this.lod = (
      this.low
        ? [
            [14, 5],
            [110, 2],
          ]
        : [
            [34, 9],
            [420, 3],
          ]
    ).map(([N, k]) => {
      const g = new THREE.IcosahedronGeometry(1, k),
        a = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
      g.setAttribute('aS', a);
      const m = new THREE.InstancedMesh(g, mat, N);
      (m as any).a = a;
      (m as any).N = N;
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.mesh = this.lod[1];
    // 遠看的帶子
    const n = this.low ? 900 : 2600,
      f = quadGeo(n),
      A = new Float32Array(n * 4),
      r = prng(4242);
    for (let i = 0; i < n; i++) A.set([r() * TAU, (r() + r() + r()) / 1.5 - 1, r() + r() - 1, r()], i * 4);
    f.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4));
    this.fu = {
      ...starU,
      uRes: viewU.uRes,
      uPx: viewU.uPx,
      uB: { value: new THREE.Vector4() },
      uC: sunLight,
      uK: { value: 1 },
    };
    this.far = new THREE.Mesh(
      f,
      new THREE.ShaderMaterial({
        uniforms: this.fu,
        ...GLOW,
        vertexShader: `${CZ}attribute vec4 aA;uniform vec4 uB;uniform vec2 uRes;uniform float uPx,uK,uTime;uniform vec3 uC;varying vec2 q;varying vec3 vC;
   void main(){q=position.xy;float a=aA.x+uB.w,R=uB.x*(1.+aA.y*uB.y);vec3 P=vec3(cos(a)*R,aA.z*uB.z,-sin(a)*R),e=P-uEye;float d=length(e),big=aA.w*aA.w*aA.w*aA.w,s=(.95+1.5*big)*uPx;vec4 c=projectionMatrix*viewMatrix*vec4(cz(P),1.);if(c.w<.05){gl_Position=vec4(2.,2.,2.,1.);return;}
    c.xy+=position.xy*s/uRes*2.*c.w*.5;gl_Position=c;float ph=.45+.55*max(dot(normalize(P),e/d),0.),tw=.75+.25*sin(uTime*(.5+aA.w*2.)+aA.x*40.);vC=uC*vec3(.95,.86,.74)*ph*tw*(.34+1.7*big)*uK*smoothstep(30.,400.,d)*clamp(uB.x*.35/d,.42,1.);}`,
        fragmentShader: `varying vec2 q;varying vec3 vC;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vC*(1.-r),1.);}`,
      }),
    );
    setStage(this.far, -1, true);
  }
  // 哪些恆星系有小行星帶：母星系固定有，其他由獨立雜湊決定，只放在夠寬的行星間隙
  of(s: any) {
    return Sim.beltOf(s, systemOf(s));
  }
  enter(s: any) {
    this.def = this.of(s);
    this.gone.clear();
    this.clear();
    this.k = 0;
    this.in = false;
    const b = this.def;
    this.spot = b
      ? {
          belt: true,
          name: '小行星帶',
          kind: '岩石帶',
          star: s,
          R: 5,
          pos: new V3(),
          mesh: { position: new V3() },
          st: {},
        }
      : null;
    if (b) {
      this.ang = b.a0 + (TAU * univ.t) / b.T;
      this.aim();
    }
  }
  aim() {
    const b = this.def,
      a = this.ang + 0.6;
    this.spot.pos.set(Math.cos(a) * b.R, 0, -Math.sin(a) * b.R);
  }
  dens(p: any) {
    const b = this.def;
    if (!b) return 0;
    const x = Math.abs(Math.hypot(p.x, p.z) / b.R - 1) / b.w,
      y = Math.abs(p.y) / b.h;
    return sstep(1, 0.7, x) * sstep(1, 0.55, y);
  }
  // 跟著公轉：帶子轉動，飛在裡面的人一起轉，石頭才不會一直往旁邊流
  drift(dt: number) {
    const b = this.def;
    if (!b) return;
    const da = (TAU * dt) / b.T;
    this.ang += da;
    if (this.k > 0 && rig.mode === 'flight' && dt) {
      const c = Math.cos(da * this.k),
        s = Math.sin(da * this.k);
      for (const p of [rig.pos, this.at]) p.set(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
    }
    this.aim();
    this.k = this.dens(rig.pos);
  }
  // 石頭之間的速限；長程推進時不管
  slow(d: number) {
    return this.k > 0 && d > 15 ? Math.exp(lerp(Math.log(d), Math.log(15), sstep(0, 0.35, this.k))) : d;
  }
  LAY = [
    { S: 7.5, n: 3, lo: 0.12, hi: 1.8, f: 0.9, q: 2.2 },
    { S: 2.6, n: 2, lo: 0.012, hi: 0.17, f: 0.55, q: 2.2 },
    { S: 27, n: 2, lo: 1.4, hi: 7, f: 0.8, q: 1.9 },
  ];
  // 眼前每一格的內容 { i, j, k, o }，o 是石頭，null 是空的。每層的位子數剛好等於看得到的格數，走遠了自然被蓋掉
  slots: any[][] = this.LAY.map(() => []);
  // 每層看得到的格子（相對鏡頭所在那格），由近到遠；一幀最多新算 MAX 格，剛進來時六百格才不會擠在同一幀。遠的晚幾幀出現，反正也是淡入
  near0: number[][][] = this.LAY.map(L => {
    const n = L.n === 3 && this.low ? 2 : L.n,
      r = Array.from({ length: 2 * n + 1 }, (_, i) => i - n);
    return r.flatMap(i => r.flatMap(j => r.map(k => [i, j, k]))).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  });
  MAX = 72;
  todo = false; // 還有格子沒算完
  // 每一格的石頭：格子座標貼在旋轉的帶子上（往外、往上、沿軌道）
  cell(l: any, i: any, j: any, k: any) {
    const L = this.LAY[l],
      id = l + ':' + i + ':' + j + ':' + k;
    if (this.gone.has(id)) return null;
    const r = prng(mix32(this.def.seed, l * 7 + i, j, k, 13)),
      q = r();
    if (q > L.f) return null;
    const u = r(),
      R = L.lo + (L.hi - L.lo) * Math.pow(u, L.q),
      m = R / L.S,
      g = () => m + (1 - 2 * m) * r();
    return {
      id,
      l,
      x: (i + g()) * L.S,
      y: (j + g()) * L.S,
      z: (k + g()) * L.S,
      R,
      s: r(),
      ax: new V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      w: (r() - 0.5) * (0.7 / (0.5 + R)),
      p: r() * TAU,
      sq: [0.74 + r() * 0.26, 0.7 + r() * 0.28, 0.82 + r() * 0.18],
      p0: new V3(),
      h: 0,
      hp: 0.25 + R * 0.5,
    };
  }
  /* 石頭的局部座標：鏡頭所在處的徑向、向上、切線。x 用半徑、z 用弧長，格子很小所以彎曲可以忽略 */
  fill() {
    const p = rig.pos,
      b = this.def,
      rr = Math.hypot(p.x, p.z),
      an = Math.atan2(-p.z, p.x) - this.ang,
      x = rr - b.R,
      z = (((an % TAU) + TAU) % TAU) * b.R;
    this.lx = x;
    this.lz = z;
    this.ly = p.y;
    let same = !!this.key && !this.todo,
      left = this.MAX;
    this.key ||= this.LAY.map(() => [0, 0, 0]);
    this.LAY.forEach((L, l) => {
      const K = this.key[l],
        a = Math.floor(x / L.S),
        c = Math.floor(p.y / L.S),
        d = Math.floor(z / L.S);
      if (K[0] === a && K[1] === c && K[2] === d) return;
      same = false;
      K[0] = a;
      K[1] = c;
      K[2] = d;
    });
    if (same) return;
    this.list.length = 0;
    this.todo = false;
    this.LAY.forEach((L, l) => {
      const n = L.n === 3 && this.low ? 2 : L.n,
        N = 2 * n + 1,
        w = (v: number) => ((v % N) + N) % N,
        [a, c, d] = this.key[l],
        S = this.slots[l];
      for (const g of this.near0[l]) {
        const i = a + g[0],
          j = c + g[1],
          k = d + g[2],
          q = (w(i) * N + w(j)) * N + w(k);
        let e = S[q];
        if (!e || e.i !== i || e.j !== j || e.k !== k) {
          if (left-- <= 0) {
            this.todo = true;
            continue;
          }
          e = S[q] = { i, j, k, o: this.cell(l, i, j, k) };
        }
        if (e.o) this.list.push(e.o);
      }
    });
  }
  // 離開小行星帶：全部忘掉
  clear() {
    this.list.length = 0;
    this.key = null;
    for (const S of this.slots) S.length = 0;
  }
  update(dt: number) {
    const b = this.def,
      on = b && !univ.focus && this.k > 0 && rig.mode === 'flight' && !!game;
    if (on && !this.in && this.k > 0.5) {
      this.in = true;
      emit('belt.enter', {});
    } else if (!on || this.k < 0.05) this.in = false;
    foes.rocks.length = 0;
    this.burst = 0;
    if (!on) {
      for (const m of this.lod) m.visible = false;
      if (this.key) this.clear();
      return;
    }
    this.fill();
    this.at.copy(rig.pos);
    // 石頭相對鏡頭的位置
    const p = rig.pos,
      rr = Math.hypot(p.x, p.z) || 1,
      ex = this.e.set(p.x / rr, 0, p.z / rr),
      ez = this.v.set(ex.z, 0, -ex.x),
      sp = rig.speed,
      fast = 1 - sstep(420, 1500, sp);
    for (const m of this.lod) m.count = 0;
    const hot = laser.on && dt > 0 ? ray(input.x, input.y) : null;
    let hb = null,
      hd = 1e9;
    for (const o of this.list) {
      const L = this.LAY[o.l],
        dx = o.x - this.lx,
        dy = o.y - this.ly,
        dz = o.z - this.lz,
        c = o.p0.set(ex.x * dx + ez.x * dz, dy, ex.z * dx + ez.z * dz),
        d = c.length(),
        far = L.S * (L.n === 3 && this.low ? 2 : L.n);
      o.g = sstep(far * 1.0, far * 0.72, d) * fast * sstep(0, 0.12, this.k);
      if (o.g <= 0.01 || d < o.R * 0.4) continue;
      if (o.g > 0.4 && d < 26) foes.rocks.push(this.mark(o));
      if (hot) {
        const t = c.dot(hot.d);
        if (t > 0 && t < hd && c.lengthSq() - t * t < o.R * o.R * o.g * 1.1) {
          hd = t;
          hb = o;
        }
      }
      let M = this.lod[(o.R * o.g) / d > 0.05 ? 0 : 1];
      if (M.count >= M.N) M = this.lod[1];
      if (M.count >= M.N) continue;
      o.p += o.w * dt;
      o.h = Math.max(0, o.h - dt * 1.5);
      this.m.compose(
        c,
        this.q.setFromAxisAngle(o.ax, o.p),
        this.s.set(o.sq[0], o.sq[1], o.sq[2]).multiplyScalar(o.R * o.g),
      );
      M.setMatrixAt(M.count, this.m);
      M.a.array[M.count++] = o.s;
    }
    if (hb && (hb.hp -= dt) <= 0) this.crack(hb);
    else if (hb) {
      const w = this.w.copy(hot!.d).multiplyScalar(Math.max(0.1, hd - hb.R * 0.8)),
        z = clamp(hd * 0.02, 0.01, 0.12);
      parts.emit(K.GLOW, w.x, w.y, w.z, 0, 0, 0, 0.05, z * 4, 2.4, 1.1, 0.3);
      for (let i = 0; i < 2; i++) {
        const j = rvec(hb.R * 0.9);
        parts.emit(
          K.SPARK,
          w.x,
          w.y,
          w.z,
          j.x - rig.vel.x,
          j.y - rig.vel.y,
          j.z - rig.vel.z,
          rnd(0.3, 0.8),
          z * 0.5,
          3,
          1.5,
          0.5,
        );
      }
    }
    for (const m of this.lod) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = m.a.needsUpdate = true;
    }
  }
  burst = 0; // 這一幀碎了幾顆：一次很多顆時每顆少噴一點
  /** 這顆石頭當成武器的目標 */
  mark(o: any): Sim.Foe {
    return (o.mk ||= Sim.stone(
      {
        get c() {
          return o.p0;
        },
        get R() {
          return o.R * o.g;
        },
        // 石頭的血原本是「雷射照幾秒」，換算成其他武器的傷害
        get hp() {
          return o.hp * Sim.ARMS.laser.foe.burn;
        },
        set hp(x: number) {
          o.hp = x / Sim.ARMS.laser.foe.burn;
        },
      },
      () => ORIGIN,
    ));
  }
  /** 武器打碎的 */
  broke(f: Sim.Foe) {
    const o = this.list.find(o => o.mk === f);
    foes.rocks = foes.rocks.filter(x => x !== f);
    if (o) this.crack(o);
  }
  /** 螢幕上 (x, y) 指著哪顆石頭：最近的優先，太小的不理；手指比滑鼠不準，範圍放寬一點 */
  under(x: number, y: number) {
    if (!foes.rocks.length) return null;
    const { d } = ray(x, y),
      slack = input.touch ? 0.05 : 0.018;
    let best: Sim.Foe | null = null,
      near = 14;
    for (const f of foes.rocks) {
      const c = f.c as V3,
        t = c.dot(d),
        off = Math.sqrt(Math.max(0, c.lengthSq() - t * t));
      if (f.R! < 0.05 || t <= 0 || t - f.R! > near || off > f.R! + slack * t) continue;
      near = t - f.R!;
      best = f;
    }
    return best;
  }
  // 打碎：碎片帶著原本的位置往外飛，速度要扣掉鏡頭自己的速度
  crack(o: any) {
    const c = o.p0,
      V = rig.vel,
      R = o.R;
    this.gone.add(o.id);
    this.list = this.list.filter(x => x !== o);
    for (const e of this.slots[o.l]) if (e?.o === o) e.o = null;
    const few = 1 / (1 + 0.35 * this.burst++);
    const E = (k: number, n: number, v: number, s: number, l: number, col: any) => {
      n *= few;
      for (let i = 0; i < n; i++) {
        const j = rvec(R * 0.7),
          d = rvec(R * rnd(0.3, v));
        parts.emit(
          k,
          c.x + j.x,
          c.y + j.y,
          c.z + j.z,
          d.x - V.x,
          d.y - V.y,
          d.z - V.z,
          rnd(l * 0.4, l),
          R * rnd(s * 0.4, s),
          ...(col as [any, any, any]),
        );
      }
    };
    E(K.SPARK, 60, 3.2, 0.035, 1.4, [3, 1.6, 0.6]);
    E(K.FIRE, 14, 1.2, 0.42, 0.6, [2.4, 1.1, 0.3]);
    E(K.SMOKE, 22, 0.9, 0.6, 2.2, [0.1, 0.088, 0.075]);
    E(K.SMOKE, 30, 2.2, 0.13, 2.4, [0.17, 0.15, 0.13]);
    parts.emit(K.GLOW, c.x, c.y, c.z, 0, 0, 0, 0.2, R * 2.2, 1.8, 1, 0.4);
    const d = c.length();
    fx.shake = Math.max(fx.shake, clamp((R * 3) / d, 0.04, 0.4));
    sfx.play('missile', { gain: clamp((R * 2) / d + 0.25, 0.2, 0.8), rate: clamp(1.3 - R * 0.25, 0.7, 1.4), at: c });
  }
  // 雷射打到石頭時停在石頭上
  stop(r: any) {
    let d = 1e9;
    for (const o of this.list) {
      const t = o.p0.dot(r.d);
      if (t > 0 && t < d && o.p0.lengthSq() - t * t < o.R * o.R * (o.g || 0)) d = t - o.R * 0.7;
    }
    return d < 1e9 ? Math.max(d, 0.1) : 0;
  }
  // 撞到石頭就沿著表面滑開：鏡頭與機體各檢查一次。at 是算石頭位置那一刻鏡頭在哪裡，不能用已經前進過的 rig.pos
  push(f: any) {
    if (!this.k || !this.list.length) return;
    const S = ship.g.position,
      P = this.at,
      q = this.u;
    for (const o of this.list) {
      if (!(o.g > 0.4)) continue;
      const m = o.R * o.g * 0.98;
      f(q.copy(P).add(o.p0), m + 0.16);
      if (S.lengthSq() < 4) f(q.copy(P).add(o.p0).sub(S), m + 0.1);
    }
  }
  place(cam: any, un: number, o: any) {
    const b = this.def,
      F = this.far;
    if (!b) {
      F.visible = false;
      return;
    }
    F.visible = true;
    this.fu.uB.value.set(b.R, b.w, b.h, this.ang);
    this.fu.uK.value =
      0.4 +
      0.6 *
        sstep(1.6, 1, Math.hypot(rig.pos.x, rig.pos.z) / b.R) *
        sstep(0.4, 1, Math.hypot(rig.pos.x, rig.pos.z) / b.R); // 離得遠時只是淡淡一條，不要像一排白點
    const s = this.spot;
    o.copy(s.pos).sub(rig.pos);
    const l = o.length() || 1;
    s.mesh.position.copy(cam).addScaledVector(o, comp(l / un) / l);
  }
})();
